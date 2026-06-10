import json
import shutil
from pathlib import Path
from urllib.parse import unquote, urlparse

import shapefile
from shapely.geometry import box, mapping, shape
from shapely.ops import unary_union


ROOT = Path(__file__).resolve().parents[1]
DATA_ROOT = ROOT.parent / "vworld_data"
SOURCE_DIR = DATA_ROOT / "sources"

V2_ROOT = DATA_ROOT / "global-ocean-hybrid-v2"
V4_ROOT = DATA_ROOT / "global-ocean-hybrid-v4"
V4_NATURAL_CHUNKS = V4_ROOT / "natural-earth-v2-copy"
V4_PRECISE_CHUNKS = V4_ROOT / "index4-precise-korea-japan-restored"
V4_MANIFEST = V4_ROOT / "hybrid_ocean_v2_plus_index4_korea_japan_manifest.json"

V2_MANIFEST = V2_ROOT / "hybrid_ocean_korea_japan_precise_manifest.json"
INDEX4_MANIFEST = ROOT / "src" / "main" / "resources" / "static" / "data" / "coast" / "sea_mask_chunks2_manifest.json"
STATIC_ROOT = ROOT / "src" / "main" / "resources" / "static"

ADMIN_EXTRACT_DIR = SOURCE_DIR / "ne_10m_admin_0_countries"

TARGET_COUNTRIES = {"South Korea", "Japan"}
NON_TARGET_LAND_GUARD_COUNTRIES = {"North Korea", "China", "Taiwan"}
TARGET_BUFFER_DEGREES = 1.0
MIN_AREA_DEG2 = 0.0000001


def read_json(path):
    with Path(path).open("r", encoding="utf-8") as f:
        return json.load(f)


def write_json(path, data):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    with Path(path).open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def write_compact_json(path, data):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    with Path(path).open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))


def path_from_url(url):
    if url.startswith("file:"):
        parsed = urlparse(url)
        return Path(unquote(parsed.path.lstrip("/")))
    if url.startswith("/"):
        return STATIC_ROOT / url.lstrip("/")
    return STATIC_ROOT / url


def safe_reset_v4_output():
    resolved_root = V4_ROOT.resolve()
    resolved_data = DATA_ROOT.resolve()
    if resolved_data not in resolved_root.parents:
        raise RuntimeError(f"Refusing to reset path outside data root: {resolved_root}")
    if V4_ROOT.exists():
        shutil.rmtree(V4_ROOT)
    V4_NATURAL_CHUNKS.mkdir(parents=True, exist_ok=True)
    V4_PRECISE_CHUNKS.mkdir(parents=True, exist_ok=True)


def shapefile_path(extract_dir):
    files = list(extract_dir.glob("*.shp"))
    if not files:
        raise RuntimeError(f"No shapefile found in {extract_dir}")
    return files[0]


def load_country_union(country_names):
    shp = shapefile_path(ADMIN_EXTRACT_DIR)
    reader = shapefile.Reader(str(shp), encoding="latin1")
    fields = [f[0] for f in reader.fields[1:]]
    geometries = []
    found = set()
    try:
        for item in reader.iterShapeRecords():
            attrs = dict(zip(fields, item.record))
            admin = attrs.get("ADMIN")
            if admin in country_names:
                geom = shape(item.shape.__geo_interface__)
                if not geom.is_empty:
                    geometries.append(geom)
                    found.add(admin)
    finally:
        reader.close()

    missing = set(country_names) - found
    if missing:
        raise RuntimeError(f"Missing country geometries: {sorted(missing)}")
    union = unary_union(geometries)
    if not union.is_valid:
        union = union.buffer(0)
    return union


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
        return unary_union(geoms)
    if data.get("type") == "Feature":
        return shape(data["geometry"])
    return shape(data)


def copy_v2_natural_chunks(v2_chunks):
    copied = []
    skipped_precise = 0
    missing = 0

    for ch in v2_chunks:
        if str(ch.get("id", "")).startswith("index4"):
            skipped_precise += 1
            continue

        source_path = path_from_url(ch["url"])
        if not source_path.is_file():
            missing += 1
            continue

        out_path = V4_NATURAL_CHUNKS / source_path.name
        shutil.copy2(source_path, out_path)
        copied.append(dict(ch, url=out_path.as_uri()))

    return copied, skipped_precise, missing


def build_restored_precise_chunks(index4_chunks, target_aoi, non_target_land_guard):
    restored = []
    skipped_no_aoi = 0
    skipped_empty = 0
    failed = 0

    for ch in index4_chunks:
        entry_box = box(float(ch["west"]), float(ch["south"]), float(ch["east"]), float(ch["north"]))
        if not entry_box.intersects(target_aoi):
            skipped_no_aoi += 1
            continue

        source_path = path_from_url(ch["url"])
        if not source_path.is_file():
            failed += 1
            continue

        try:
            geom = load_union_from_geojson(source_path)
        except Exception:
            failed += 1
            continue

        if geom is None or geom.is_empty:
            skipped_empty += 1
            continue

        clipped = geom.intersection(target_aoi).difference(non_target_land_guard)
        if not clipped.is_valid:
            clipped = clipped.buffer(0)
        if clipped.is_empty or clipped.area < MIN_AREA_DEG2:
            skipped_empty += 1
            continue

        original_id = str(ch.get("id", source_path.stem))
        out_path = V4_PRECISE_CHUNKS / f"index4_{original_id}.geojson"
        write_compact_json(
            out_path,
            feature_collection(
                clipped,
                {
                    "source": "index4 precise sea mask restored inside South Korea/Japan AOI",
                    "original_id": original_id,
                    "target_buffer_degrees": TARGET_BUFFER_DEGREES,
                    "non_target_land_guard": sorted(NON_TARGET_LAND_GUARD_COUNTRIES),
                },
            ),
        )
        bounds = clipped.bounds
        restored.append(
            {
                "id": "index4_v4_" + original_id,
                "url": out_path.as_uri(),
                "west": float(bounds[0]),
                "south": float(bounds[1]),
                "east": float(bounds[2]),
                "north": float(bounds[3]),
            }
        )

    return restored, skipped_no_aoi, skipped_empty, failed


def main():
    safe_reset_v4_output()

    v2_manifest = read_json(V2_MANIFEST)
    index4_manifest = read_json(INDEX4_MANIFEST)

    target_aoi = load_country_union(TARGET_COUNTRIES).buffer(TARGET_BUFFER_DEGREES)
    if not target_aoi.is_valid:
        target_aoi = target_aoi.buffer(0)
    non_target_land_guard = load_country_union(NON_TARGET_LAND_GUARD_COUNTRIES)

    natural_chunks, skipped_v2_precise, missing_natural = copy_v2_natural_chunks(v2_manifest["chunks"])
    precise_chunks, precise_skipped_aoi, precise_skipped_empty, precise_failed = build_restored_precise_chunks(
        index4_manifest["chunks"], target_aoi, non_target_land_guard
    )

    manifest = {
        "source": "V2 Natural Earth ocean with restored index4 Korea/Japan precise chunks",
        "crs": "EPSG:4326",
        "strategy": (
            "Copy only the V2 Natural Earth chunks, drop V2 clipped precise chunks, then restore index4 source "
            "precision inside the same South Korea/Japan AOI without subtracting South Korea/Japan land. "
            "North Korea/China/Taiwan country polygons are used only as a guard against reintroducing mainland land masks."
        ),
        "aoi": {
            "countries": sorted(TARGET_COUNTRIES),
            "bufferDegrees": TARGET_BUFFER_DEGREES,
            "west": float(target_aoi.bounds[0]),
            "south": float(target_aoi.bounds[1]),
            "east": float(target_aoi.bounds[2]),
            "north": float(target_aoi.bounds[3]),
        },
        "nonTargetLandGuardCountries": sorted(NON_TARGET_LAND_GUARD_COUNTRIES),
        "baseV2Manifest": str(V2_MANIFEST),
        "originalIndex4Manifest": str(INDEX4_MANIFEST),
        "chunks": natural_chunks + precise_chunks,
    }
    write_json(V4_MANIFEST, manifest)

    total_bytes = sum(p.stat().st_size for p in V4_ROOT.rglob("*") if p.is_file())
    print(f"v2_chunks_in={len(v2_manifest['chunks'])}")
    print(f"v2_natural_chunks_copied={len(natural_chunks)}")
    print(f"v2_precise_chunks_dropped={skipped_v2_precise}")
    print(f"v2_natural_chunks_missing={missing_natural}")
    print(f"index4_chunks_in={len(index4_manifest['chunks'])}")
    print(f"index4_precise_restored={len(precise_chunks)}")
    print(f"index4_skipped_no_aoi={precise_skipped_aoi}")
    print(f"index4_skipped_empty={precise_skipped_empty}")
    print(f"index4_failed={precise_failed}")
    print(f"v4_chunks={len(manifest['chunks'])}")
    print(f"v4_manifest={V4_MANIFEST}")
    print(f"v4_total_mb={total_bytes / (1024 * 1024):.2f}")


if __name__ == "__main__":
    main()
