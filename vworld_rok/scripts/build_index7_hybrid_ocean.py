import json
import shutil
from pathlib import Path
from urllib.parse import unquote, urlparse

from shapely.geometry import box, mapping, shape


ROOT = Path(__file__).resolve().parents[1]
ORIGINAL_GLOBAL = ROOT.parent / "vworld_data" / "global-ocean"
ORIGINAL_BACKUP = ROOT.parent / "vworld_data" / "global-ocean-original-backup"
HYBRID_ROOT = ROOT.parent / "vworld_data" / "global-ocean-hybrid"
HYBRID_NATURAL_CHUNKS = HYBRID_ROOT / "natural-earth-minus-index4"
HYBRID_PRECISE_CHUNKS = HYBRID_ROOT / "index4-precise-copy"
HYBRID_MANIFEST = HYBRID_ROOT / "hybrid_ocean_index4_precise_manifest.json"

GLOBAL_MANIFEST = ORIGINAL_GLOBAL / "natural_earth_ocean_10deg_manifest.json"
INDEX4_MANIFEST = ROOT / "src" / "main" / "resources" / "static" / "data" / "coast" / "sea_mask_chunks2_manifest.json"
STATIC_ROOT = ROOT / "src" / "main" / "resources" / "static"

AOI_MARGIN_DEGREES = 0.0


def read_json(path):
    with Path(path).open("r", encoding="utf-8") as f:
        return json.load(f)


def write_json(path, data):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    with Path(path).open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def path_from_url(url):
    if url.startswith("file:"):
        parsed = urlparse(url)
        return Path(unquote(parsed.path.lstrip("/")))
    if url.startswith("/"):
        return STATIC_ROOT / url.lstrip("/")
    return STATIC_ROOT / url


def copy_original_backup():
    if ORIGINAL_BACKUP.exists():
        return
    shutil.copytree(ORIGINAL_GLOBAL, ORIGINAL_BACKUP)


def reset_hybrid_output():
    if HYBRID_ROOT.exists():
        shutil.rmtree(HYBRID_ROOT)
    HYBRID_NATURAL_CHUNKS.mkdir(parents=True, exist_ok=True)
    HYBRID_PRECISE_CHUNKS.mkdir(parents=True, exist_ok=True)


def precise_bounds(precise_chunks):
    west = min(float(ch["west"]) for ch in precise_chunks)
    south = min(float(ch["south"]) for ch in precise_chunks)
    east = max(float(ch["east"]) for ch in precise_chunks)
    north = max(float(ch["north"]) for ch in precise_chunks)
    return (
        west - AOI_MARGIN_DEGREES,
        south - AOI_MARGIN_DEGREES,
        east + AOI_MARGIN_DEGREES,
        north + AOI_MARGIN_DEGREES,
    )


def feature_collection(geometry, props):
    return {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": props,
                "geometry": mapping(geometry),
            }
        ],
    }


def load_union_from_geojson(path):
    data = read_json(path)
    if data.get("type") == "FeatureCollection":
        geoms = [shape(feature["geometry"]) for feature in data.get("features", []) if feature.get("geometry")]
        if not geoms:
            return None
        geom = geoms[0]
        for other in geoms[1:]:
            geom = geom.union(other)
        return geom
    if data.get("type") == "Feature":
        return shape(data["geometry"])
    return shape(data)


def build_natural_earth_minus_aoi(global_chunks, aoi):
    hybrid_chunks = []
    removed = 0
    clipped = 0

    for ch in global_chunks:
        entry_box = box(float(ch["west"]), float(ch["south"]), float(ch["east"]), float(ch["north"]))
        source_path = path_from_url(ch["url"])
        out_name = Path(source_path).name
        out_path = HYBRID_NATURAL_CHUNKS / out_name

        if not entry_box.intersects(aoi):
            shutil.copy2(source_path, out_path)
            hybrid_chunks.append(dict(ch, url=out_path.as_uri()))
            continue

        geom = load_union_from_geojson(source_path)
        if geom is None or geom.is_empty:
            removed += 1
            continue

        diff = geom.difference(aoi)
        if diff.is_empty:
            removed += 1
            continue
        if not diff.is_valid:
            diff = diff.buffer(0)
        if diff.is_empty:
            removed += 1
            continue

        write_json(
            out_path,
            feature_collection(
                diff,
                {
                    "source": "Natural Earth 10m ocean minus index4 precise AOI",
                    "original_id": ch["id"],
                },
            ),
        )
        env = diff.envelope.bounds
        hybrid_chunks.append(
            {
                "id": "ne_minus_" + ch["id"],
                "url": out_path.as_uri(),
                "west": float(env[0]),
                "south": float(env[1]),
                "east": float(env[2]),
                "north": float(env[3]),
            }
        )
        clipped += 1

    return hybrid_chunks, removed, clipped


def copy_precise_chunks(precise_chunks):
    hybrid_chunks = []
    missing = 0

    for ch in precise_chunks:
        src = path_from_url(ch["url"])
        if not src.is_file():
            missing += 1
            continue
        out_path = HYBRID_PRECISE_CHUNKS / src.name
        shutil.copy2(src, out_path)
        hybrid_chunks.append(
            {
                "id": "index4_" + str(ch.get("id", src.stem)),
                "url": out_path.as_uri(),
                "west": float(ch["west"]),
                "south": float(ch["south"]),
                "east": float(ch["east"]),
                "north": float(ch["north"]),
            }
        )

    return hybrid_chunks, missing


def main():
    copy_original_backup()
    reset_hybrid_output()

    global_manifest = read_json(GLOBAL_MANIFEST)
    precise_manifest = read_json(INDEX4_MANIFEST)
    global_chunks = global_manifest["chunks"]
    precise_chunks = precise_manifest["chunks"]

    bounds = precise_bounds(precise_chunks)
    aoi = box(*bounds)

    natural_chunks, removed, clipped = build_natural_earth_minus_aoi(global_chunks, aoi)
    copied_precise, missing_precise = copy_precise_chunks(precise_chunks)

    manifest = {
        "source": "Natural Earth 10m ocean with index4 precise sea-mask replacement",
        "crs": "EPSG:4326",
        "strategy": "Natural Earth chunks are differenced by the index4 precise manifest bbox, then index4 chunks are added as copies.",
        "aoi": {
            "west": bounds[0],
            "south": bounds[1],
            "east": bounds[2],
            "north": bounds[3],
            "marginDegrees": AOI_MARGIN_DEGREES,
        },
        "originalNaturalEarthManifest": str(GLOBAL_MANIFEST),
        "originalIndex4Manifest": str(INDEX4_MANIFEST),
        "chunks": natural_chunks + copied_precise,
    }
    write_json(HYBRID_MANIFEST, manifest)

    total_bytes = sum(p.stat().st_size for p in HYBRID_ROOT.rglob("*") if p.is_file())
    print(f"natural_chunks_in={len(global_chunks)}")
    print(f"natural_chunks_out={len(natural_chunks)}")
    print(f"natural_chunks_removed={removed}")
    print(f"natural_chunks_clipped={clipped}")
    print(f"precise_chunks_in={len(precise_chunks)}")
    print(f"precise_chunks_copied={len(copied_precise)}")
    print(f"precise_chunks_missing={missing_precise}")
    print(f"hybrid_chunks={len(manifest['chunks'])}")
    print(f"hybrid_manifest={HYBRID_MANIFEST}")
    print(f"hybrid_total_mb={total_bytes / (1024 * 1024):.2f}")


if __name__ == "__main__":
    main()
