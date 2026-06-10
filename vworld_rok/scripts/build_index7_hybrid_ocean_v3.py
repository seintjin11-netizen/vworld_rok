import json
import shutil
import zipfile
from pathlib import Path
from urllib.parse import unquote, urlparse

import shapefile
from shapely.geometry import box, mapping, shape
from shapely.ops import unary_union


ROOT = Path(__file__).resolve().parents[1]
DATA_ROOT = ROOT.parent / "vworld_data"
SOURCE_DIR = DATA_ROOT / "sources"

V1_ROOT = DATA_ROOT / "global-ocean-hybrid"
V1_MANIFEST = V1_ROOT / "hybrid_ocean_index4_precise_manifest.json"
HYBRID_ROOT = DATA_ROOT / "global-ocean-hybrid-v3"
HYBRID_NATURAL_CHUNKS = HYBRID_ROOT / "natural-earth-v1-copy"
HYBRID_PRECISE_CHUNKS = HYBRID_ROOT / "index4-precise-land-clean"
HYBRID_MANIFEST = HYBRID_ROOT / "hybrid_ocean_v1_precise_landclean_manifest.json"

LAND_ZIP = SOURCE_DIR / "ne_10m_land.zip"
LAND_EXTRACT_DIR = SOURCE_DIR / "ne_10m_land"

LAND_BUFFER_DEGREES = 0.0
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


def ensure_extracted(zip_path, extract_dir):
    extract_dir.mkdir(parents=True, exist_ok=True)
    if list(extract_dir.glob("*.shp")):
        return
    with zipfile.ZipFile(zip_path) as zf:
        zf.extractall(extract_dir)


def shapefile_path(extract_dir):
    files = list(extract_dir.glob("*.shp"))
    if not files:
        raise RuntimeError(f"No shapefile found in {extract_dir}")
    return files[0]


def path_from_url(url):
    if url.startswith("file:"):
        parsed = urlparse(url)
        return Path(unquote(parsed.path.lstrip("/")))
    raise ValueError(f"v3 expects v1 file URLs, got: {url}")


def reset_hybrid_output():
    if HYBRID_ROOT.exists():
        shutil.rmtree(HYBRID_ROOT)
    HYBRID_NATURAL_CHUNKS.mkdir(parents=True, exist_ok=True)
    HYBRID_PRECISE_CHUNKS.mkdir(parents=True, exist_ok=True)


def load_land_for_bounds(bounds):
    ensure_extracted(LAND_ZIP, LAND_EXTRACT_DIR)
    shp = shapefile_path(LAND_EXTRACT_DIR)
    query = box(*bounds).buffer(1.0)

    reader = shapefile.Reader(str(shp), encoding="latin1")
    geometries = []
    try:
        for item in reader.iterShapeRecords():
            geom = shape(item.shape.__geo_interface__)
            if geom.is_empty or not geom.intersects(query):
                continue
            part = geom.intersection(query)
            if not part.is_empty:
                geometries.append(part)
    finally:
        reader.close()

    if not geometries:
        raise RuntimeError("No Natural Earth land geometry found for v1 precise bounds")

    land = unary_union(geometries)
    if LAND_BUFFER_DEGREES:
        land = land.buffer(LAND_BUFFER_DEGREES)
    if not land.is_valid:
        land = land.buffer(0)
    return land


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


def precise_bounds(precise_chunks):
    return (
        min(float(ch["west"]) for ch in precise_chunks),
        min(float(ch["south"]) for ch in precise_chunks),
        max(float(ch["east"]) for ch in precise_chunks),
        max(float(ch["north"]) for ch in precise_chunks),
    )


def copy_natural_chunks(natural_chunks):
    copied = []
    missing = 0
    for ch in natural_chunks:
        src = path_from_url(ch["url"])
        if not src.is_file():
            missing += 1
            continue
        dst = HYBRID_NATURAL_CHUNKS / src.name
        shutil.copy2(src, dst)
        copied.append(dict(ch, url=dst.as_uri()))
    return copied, missing


def clean_precise_chunks(precise_chunks, land):
    cleaned = []
    missing = 0
    empty = 0
    failed = 0
    changed = 0

    for ch in precise_chunks:
        src = path_from_url(ch["url"])
        if not src.is_file():
            missing += 1
            continue

        try:
            geom = load_union_from_geojson(src)
        except Exception:
            failed += 1
            continue

        if geom is None or geom.is_empty:
            empty += 1
            continue

        original_area = geom.area
        if geom.intersects(land):
            geom = geom.difference(land)
            changed += 1

        if geom.is_empty or geom.area < MIN_AREA_DEG2:
            empty += 1
            continue
        if not geom.is_valid:
            geom = geom.buffer(0)
        if geom.is_empty:
            empty += 1
            continue

        dst = HYBRID_PRECISE_CHUNKS / src.name
        write_compact_json(
            dst,
            feature_collection(
                geom,
                {
                    "source": "index4 precise sea mask copied from v1 with Natural Earth land difference",
                    "original_id": ch["id"],
                    "original_area_deg2": original_area,
                    "clean_area_deg2": geom.area,
                },
            ),
        )
        bounds = geom.bounds
        cleaned.append(
            {
                "id": ch["id"],
                "url": dst.as_uri(),
                "west": float(bounds[0]),
                "south": float(bounds[1]),
                "east": float(bounds[2]),
                "north": float(bounds[3]),
            }
        )

    return cleaned, missing, empty, failed, changed


def main():
    reset_hybrid_output()

    v1 = read_json(V1_MANIFEST)
    chunks = v1["chunks"]
    natural_chunks = [ch for ch in chunks if not ch["id"].startswith("index4_")]
    precise_chunks = [ch for ch in chunks if ch["id"].startswith("index4_")]

    bounds = precise_bounds(precise_chunks)
    land = load_land_for_bounds(bounds)

    copied_natural, missing_natural = copy_natural_chunks(natural_chunks)
    cleaned_precise, missing_precise, empty_precise, failed_precise, changed_precise = clean_precise_chunks(
        precise_chunks, land
    )

    manifest = {
        "source": "v1 Natural Earth ocean plus index4 precise chunks with land intrusion removed",
        "crs": "EPSG:4326",
        "strategy": (
            "Keep v1 Natural Earth chunks unchanged. Keep index4 precise chunks broadly intact, "
            "but subtract Natural Earth 10m land inside the precise chunk bounds to remove mainland/North Korea/Taiwan land coverage."
        ),
        "landDifference": {
            "source": "Natural Earth 10m land",
            "bufferDegrees": LAND_BUFFER_DEGREES,
            "bounds": {
                "west": bounds[0],
                "south": bounds[1],
                "east": bounds[2],
                "north": bounds[3],
            },
        },
        "originalV1Manifest": str(V1_MANIFEST),
        "chunks": copied_natural + cleaned_precise,
    }
    write_json(HYBRID_MANIFEST, manifest)

    total_bytes = sum(p.stat().st_size for p in HYBRID_ROOT.rglob("*") if p.is_file())
    print(f"v1_chunks={len(chunks)}")
    print(f"natural_chunks_in={len(natural_chunks)}")
    print(f"natural_chunks_copied={len(copied_natural)}")
    print(f"natural_missing={missing_natural}")
    print(f"precise_chunks_in={len(precise_chunks)}")
    print(f"precise_chunks_out={len(cleaned_precise)}")
    print(f"precise_changed_by_land_difference={changed_precise}")
    print(f"precise_missing={missing_precise}")
    print(f"precise_empty={empty_precise}")
    print(f"precise_failed={failed_precise}")
    print(f"hybrid_chunks={len(manifest['chunks'])}")
    print(f"precise_bounds={manifest['landDifference']['bounds']}")
    print(f"hybrid_manifest={HYBRID_MANIFEST}")
    print(f"hybrid_total_mb={total_bytes / (1024 * 1024):.2f}")


if __name__ == "__main__":
    main()
