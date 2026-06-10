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

ORIGINAL_GLOBAL = DATA_ROOT / "global-ocean"
HYBRID_ROOT = DATA_ROOT / "global-ocean-hybrid-v2"
HYBRID_NATURAL_CHUNKS = HYBRID_ROOT / "natural-earth-minus-korea-japan"
HYBRID_PRECISE_CHUNKS = HYBRID_ROOT / "index4-precise-korea-japan-only"
HYBRID_MANIFEST = HYBRID_ROOT / "hybrid_ocean_korea_japan_precise_manifest.json"

GLOBAL_MANIFEST = ORIGINAL_GLOBAL / "natural_earth_ocean_10deg_manifest.json"
INDEX4_MANIFEST = ROOT / "src" / "main" / "resources" / "static" / "data" / "coast" / "sea_mask_chunks2_manifest.json"
STATIC_ROOT = ROOT / "src" / "main" / "resources" / "static"

ADMIN_ZIP = SOURCE_DIR / "ne_10m_admin_0_countries.zip"
LAND_ZIP = SOURCE_DIR / "ne_10m_land.zip"
ADMIN_EXTRACT_DIR = SOURCE_DIR / "ne_10m_admin_0_countries"
LAND_EXTRACT_DIR = SOURCE_DIR / "ne_10m_land"

COUNTRIES = {"South Korea", "Japan"}
COUNTRY_BUFFER_DEGREES = 1.0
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


def path_from_url(url):
    if url.startswith("file:"):
        parsed = urlparse(url)
        return Path(unquote(parsed.path.lstrip("/")))
    if url.startswith("/"):
        return STATIC_ROOT / url.lstrip("/")
    return STATIC_ROOT / url


def reset_hybrid_output():
    if HYBRID_ROOT.exists():
        shutil.rmtree(HYBRID_ROOT)
    HYBRID_NATURAL_CHUNKS.mkdir(parents=True, exist_ok=True)
    HYBRID_PRECISE_CHUNKS.mkdir(parents=True, exist_ok=True)


def shapefile_path(extract_dir):
    files = list(extract_dir.glob("*.shp"))
    if not files:
        raise RuntimeError(f"No shapefile found in {extract_dir}")
    return files[0]


def load_country_aoi():
    ensure_extracted(ADMIN_ZIP, ADMIN_EXTRACT_DIR)
    shp = shapefile_path(ADMIN_EXTRACT_DIR)
    reader = shapefile.Reader(str(shp), encoding="latin1")
    fields = [f[0] for f in reader.fields[1:]]
    geometries = []
    try:
        for item in reader.iterShapeRecords():
            attrs = dict(zip(fields, item.record))
            if attrs.get("ADMIN") in COUNTRIES:
                geom = shape(item.shape.__geo_interface__)
                if not geom.is_empty:
                    geometries.append(geom)
    finally:
        reader.close()

    if len(geometries) != len(COUNTRIES):
        raise RuntimeError(f"Expected {len(COUNTRIES)} country geometries, found {len(geometries)}")

    aoi = unary_union(geometries).buffer(COUNTRY_BUFFER_DEGREES)
    if not aoi.is_valid:
        aoi = aoi.buffer(0)
    return aoi


def load_land_near_aoi(aoi):
    ensure_extracted(LAND_ZIP, LAND_EXTRACT_DIR)
    shp = shapefile_path(LAND_EXTRACT_DIR)
    aoi_env = box(*aoi.bounds).buffer(2.0)
    reader = shapefile.Reader(str(shp), encoding="latin1")
    geometries = []
    try:
        for item in reader.iterShapeRecords():
            geom = shape(item.shape.__geo_interface__)
            if geom.is_empty or not geom.intersects(aoi_env):
                continue
            geometries.append(geom.intersection(aoi_env))
    finally:
        reader.close()

    if not geometries:
        raise RuntimeError("No Natural Earth land geometry intersected Korea/Japan AOI")

    land = unary_union(geometries)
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
        geom = unary_union(geoms)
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
        if diff.is_empty or diff.area < MIN_AREA_DEG2:
            removed += 1
            continue
        if not diff.is_valid:
            diff = diff.buffer(0)
        if diff.is_empty:
            removed += 1
            continue

        write_compact_json(
            out_path,
            feature_collection(
                diff,
                {
                    "source": "Natural Earth 10m ocean minus Korea/Japan precise AOI",
                    "original_id": ch["id"],
                },
            ),
        )
        bounds = diff.bounds
        hybrid_chunks.append(
            {
                "id": "ne_minus_kj_" + ch["id"],
                "url": out_path.as_uri(),
                "west": float(bounds[0]),
                "south": float(bounds[1]),
                "east": float(bounds[2]),
                "north": float(bounds[3]),
            }
        )
        clipped += 1

    return hybrid_chunks, removed, clipped


def build_precise_korea_japan_chunks(precise_chunks, aoi, land):
    hybrid_chunks = []
    skipped_no_intersection = 0
    skipped_empty = 0
    failed = 0
    aoi_env = box(*aoi.bounds)

    for ch in precise_chunks:
        entry_box = box(float(ch["west"]), float(ch["south"]), float(ch["east"]), float(ch["north"]))
        if not entry_box.intersects(aoi_env):
            skipped_no_intersection += 1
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

        clipped = geom.intersection(aoi).difference(land)
        if clipped.is_empty or clipped.area < MIN_AREA_DEG2:
            skipped_empty += 1
            continue
        if not clipped.is_valid:
            clipped = clipped.buffer(0)
        if clipped.is_empty:
            skipped_empty += 1
            continue

        out_name = f"index4_{ch.get('id', source_path.stem)}.geojson"
        out_path = HYBRID_PRECISE_CHUNKS / out_name
        write_compact_json(
            out_path,
            feature_collection(
                clipped,
                {
                    "source": "index4 precise sea mask clipped to South Korea/Japan AOI and land-subtracted",
                    "original_id": ch.get("id", source_path.stem),
                },
            ),
        )
        bounds = clipped.bounds
        hybrid_chunks.append(
            {
                "id": "index4_kj_" + str(ch.get("id", source_path.stem)),
                "url": out_path.as_uri(),
                "west": float(bounds[0]),
                "south": float(bounds[1]),
                "east": float(bounds[2]),
                "north": float(bounds[3]),
            }
        )

    return hybrid_chunks, skipped_no_intersection, skipped_empty, failed


def main():
    reset_hybrid_output()

    global_manifest = read_json(GLOBAL_MANIFEST)
    precise_manifest = read_json(INDEX4_MANIFEST)
    global_chunks = global_manifest["chunks"]
    precise_chunks = precise_manifest["chunks"]

    aoi = load_country_aoi()
    land = load_land_near_aoi(aoi)

    natural_chunks, natural_removed, natural_clipped = build_natural_earth_minus_aoi(global_chunks, aoi)
    precise_kj_chunks, precise_skipped_bbox, precise_skipped_empty, precise_failed = build_precise_korea_japan_chunks(
        precise_chunks, aoi, land
    )

    manifest = {
        "source": "Natural Earth 10m ocean with Korea/Japan-only index4 precise replacement",
        "crs": "EPSG:4326",
        "strategy": (
            "Natural Earth ocean is removed only inside a buffered South Korea/Japan country AOI. "
            "Index4 precise chunks are clipped to the same AOI and Natural Earth land is subtracted."
        ),
        "aoi": {
            "countries": sorted(COUNTRIES),
            "bufferDegrees": COUNTRY_BUFFER_DEGREES,
            "west": float(aoi.bounds[0]),
            "south": float(aoi.bounds[1]),
            "east": float(aoi.bounds[2]),
            "north": float(aoi.bounds[3]),
        },
        "originalNaturalEarthManifest": str(GLOBAL_MANIFEST),
        "originalIndex4Manifest": str(INDEX4_MANIFEST),
        "chunks": natural_chunks + precise_kj_chunks,
    }
    write_json(HYBRID_MANIFEST, manifest)

    total_bytes = sum(p.stat().st_size for p in HYBRID_ROOT.rglob("*") if p.is_file())
    print(f"natural_chunks_in={len(global_chunks)}")
    print(f"natural_chunks_out={len(natural_chunks)}")
    print(f"natural_chunks_removed={natural_removed}")
    print(f"natural_chunks_clipped={natural_clipped}")
    print(f"precise_chunks_in={len(precise_chunks)}")
    print(f"precise_chunks_out={len(precise_kj_chunks)}")
    print(f"precise_skipped_bbox={precise_skipped_bbox}")
    print(f"precise_skipped_empty={precise_skipped_empty}")
    print(f"precise_failed={precise_failed}")
    print(f"hybrid_chunks={len(manifest['chunks'])}")
    print(f"aoi_bounds={manifest['aoi']}")
    print(f"hybrid_manifest={HYBRID_MANIFEST}")
    print(f"hybrid_total_mb={total_bytes / (1024 * 1024):.2f}")


if __name__ == "__main__":
    main()
