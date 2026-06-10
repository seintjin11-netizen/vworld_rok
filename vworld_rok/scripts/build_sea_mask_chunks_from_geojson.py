# -*- coding: utf-8 -*-
"""chunks 폴더의 *.geojson 에서 좌표 bbox를 구해 sea_mask_chunks.json 생성."""
import json
from pathlib import Path


def walk_coords(o, acc):
    if isinstance(o, (list, tuple)):
        if (
            len(o) >= 2
            and isinstance(o[0], (int, float))
            and isinstance(o[1], (int, float))
        ):
            if len(o) == 2:
                lon, lat = float(o[0]), float(o[1])
                acc[0] = min(acc[0], lon)
                acc[1] = min(acc[1], lat)
                acc[2] = max(acc[2], lon)
                acc[3] = max(acc[3], lat)
                return
        for x in o:
            walk_coords(x, acc)


def main():
    root = Path(__file__).resolve().parents[1]
    chunk_dir = root / "src/main/resources/static/data/coast/chunks"
    out_path = root / "src/main/resources/static/data/coast/sea_mask_chunks.json"
    chunks = []
    for fp in sorted(chunk_dir.glob("*.geojson"), key=lambda p: p.name):
        try:
            with open(fp, "r", encoding="utf-8") as f:
                data = json.load(f)
        except Exception as e:
            print("SKIP", fp, e)
            continue
        acc = [1e9, 1e9, -1e9, -1e9]
        for feat in data.get("features") or []:
            g = feat.get("geometry")
            if g:
                walk_coords(g.get("coordinates"), acc)
        if acc[0] > 1e8:
            print("NOGEOM", fp)
            continue
        stem = fp.stem
        chunks.append(
            {
                "id": stem,
                "url": "/data/coast/chunks/" + fp.name,
                "west": round(acc[0], 8),
                "south": round(acc[1], 8),
                "east": round(acc[2], 8),
                "north": round(acc[3], 8),
            }
        )
    out = {"crs": "EPSG:4326", "chunks": chunks}
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    print("chunks:", len(chunks), "->", out_path)


if __name__ == "__main__":
    main()
