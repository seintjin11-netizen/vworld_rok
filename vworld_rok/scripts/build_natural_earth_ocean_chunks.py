import json
import math
import shutil
import zipfile
from pathlib import Path

import shapefile
from shapely.geometry import box, mapping, shape
from shapely.ops import unary_union


ROOT = Path(__file__).resolve().parents[1]
ZIP_PATH = ROOT / "scripts" / "ne_10m_ocean.zip"
EXTRACT_DIR = ROOT / "scripts" / "ne_10m_ocean"
OUT_DIR = ROOT.parent / "vworld_data" / "global-ocean"
CHUNK_DIR = OUT_DIR / "chunks"
MANIFEST_PATH = OUT_DIR / "natural_earth_ocean_10deg_manifest.json"

GRID_DEGREES = 10.0
MIN_AREA_DEG2 = 0.000001


def extract_zip():
    if EXTRACT_DIR.exists():
        shutil.rmtree(EXTRACT_DIR)
    EXTRACT_DIR.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(ZIP_PATH) as zf:
        zf.extractall(EXTRACT_DIR)


def load_ocean_geometry():
    shp_files = list(EXTRACT_DIR.glob("*.shp"))
    if not shp_files:
        raise RuntimeError(f"No shapefile found in {EXTRACT_DIR}")

    reader = shapefile.Reader(str(shp_files[0]))
    geometries = []
    for sr in reader.iterShapeRecords():
        geom = shape(sr.shape.__geo_interface__)
        if not geom.is_empty:
            geometries.append(geom)

    if not geometries:
        raise RuntimeError("Natural Earth ocean shapefile contained no geometries")

    ocean = unary_union(geometries)
    if not ocean.is_valid:
        ocean = ocean.buffer(0)
    return ocean


def feature_collection(geom, chunk_id):
    return {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {
                    "source": "Natural Earth 10m ocean",
                    "chunk_id": chunk_id,
                },
                "geometry": mapping(geom),
            }
        ],
    }


def clean_output():
    CHUNK_DIR.mkdir(parents=True, exist_ok=True)
    for path in CHUNK_DIR.glob("*.geojson"):
        path.unlink()


def main():
    if not ZIP_PATH.is_file():
        raise RuntimeError(f"Missing Natural Earth zip: {ZIP_PATH}")

    extract_zip()
    ocean = load_ocean_geometry()
    clean_output()

    chunks = []
    chunk_no = 1

    lon_values = range(-180, 180, int(GRID_DEGREES))
    lat_values = range(-90, 90, int(GRID_DEGREES))

    for west in lon_values:
        east = west + GRID_DEGREES
        for south in lat_values:
            north = south + GRID_DEGREES
            cell = box(west, south, east, north)
            if not ocean.intersects(cell):
                continue

            clipped = ocean.intersection(cell)
            if clipped.is_empty or clipped.area < MIN_AREA_DEG2:
                continue
            if not clipped.is_valid:
                clipped = clipped.buffer(0)
            if clipped.is_empty:
                continue

            chunk_id = f"ne_ocean_{chunk_no:04d}"
            file_name = f"{chunk_id}.geojson"
            out_path = CHUNK_DIR / file_name
            with out_path.open("w", encoding="utf-8") as f:
                json.dump(feature_collection(clipped, chunk_id), f, ensure_ascii=False, separators=(",", ":"))

            chunks.append(
                {
                    "id": chunk_id,
                    "url": out_path.as_uri(),
                    "west": float(west),
                    "south": float(south),
                    "east": float(east),
                    "north": float(north),
                }
            )
            chunk_no += 1

    manifest = {
        "source": "Natural Earth 10m ocean",
        "sourceUrl": "https://www.naturalearthdata.com/downloads/10m-physical-vectors/",
        "crs": "EPSG:4326",
        "gridDegrees": GRID_DEGREES,
        "chunks": chunks,
    }
    with MANIFEST_PATH.open("w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    total_bytes = sum(p.stat().st_size for p in CHUNK_DIR.glob("*.geojson"))
    print(f"chunks={len(chunks)}")
    print(f"manifest={MANIFEST_PATH}")
    print(f"chunk_dir={CHUNK_DIR}")
    print(f"chunk_geojson_mb={total_bytes / (1024 * 1024):.2f}")


if __name__ == "__main__":
    main()
