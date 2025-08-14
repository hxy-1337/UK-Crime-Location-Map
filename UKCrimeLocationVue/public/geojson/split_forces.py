# split_forces.py
# 作用：把包含所有警区的 GeoJSON（FeatureCollection）按 PFA23NM 拆成多个文件
# 依赖：只用到 Python 标准库（json、os、re）——无需安装第三方包

import json, os, re

# ==== 配置 ====
INPUT = "forces_all.geojson"      # 你的“大 GeoJSON”文件名
OUTDIR = "forces_split"           # 输出文件夹
NAME_FIELD = "PFA23NM"            # 警区名称字段（根据你的字段改）
# ==============

def slugify(s: str) -> str:
    s = s.lower().strip()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return re.sub(r"-+", "-", s).strip("-")

def feature_centroid(coords):
    # 仅用于给前端 flyTo 的近似中心（多边形外环平均值）
    # coords: Polygon 外环或 MultiPolygon 外环集合
    xs, ys, n = 0.0, 0.0, 0
    def add_ring(ring):
        nonlocal xs, ys, n
        for x, y in ring:
            xs += x; ys += y; n += 1
    if isinstance(coords[0][0][0], (int, float)):   # Polygon: [[[x,y],...], [hole]...]
        add_ring(coords[0])
    else:  # MultiPolygon: [ [ [[x,y],...], ...], ... ]
        for poly in coords:
            add_ring(poly[0])
    if n == 0: 
        return None
    cx, cy = xs / n, ys / n
    # GeoJSON 是 [lon, lat]，返回 [lat, lon] 方便前端
    return [round(cy,6), round(cx,6)]

def main():
    os.makedirs(OUTDIR, exist_ok=True)
    with open(INPUT, "r", encoding="utf-8") as f:
        fc = json.load(f)

    if fc.get("type") != "FeatureCollection":
        raise RuntimeError("输入必须是 FeatureCollection")

    buckets = {}  # name -> list[Feature]
    centers = {}  # name -> [lat, lon]
    for feat in fc["features"]:
        props = feat.get("properties") or {}
        name = props.get(NAME_FIELD)
        if not name:
            # 跳过没有名称的
            continue
        buckets.setdefault(name, []).append(feat)

    # 逐警区输出
    index = []  # 给前端的 forces.json 索引
    for name, feats in buckets.items():
        slug = slugify(name)
        out_path = os.path.join(OUTDIR, f"{slug}.json")

        # 构造 FeatureCollection
        out_fc = {"type": "FeatureCollection", "features": feats}

        # 近似中心（取第一条要素的中心）
        center = None
        geom = feats[0].get("geometry")
        if geom and geom.get("type") in ("Polygon", "MultiPolygon"):
            center = feature_centroid(geom["coordinates"])

        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(out_fc, f, ensure_ascii=False)

        index.append({
            "name": name,
            "file": f"{slug}.json",
            "center": center  # 可能为 None，前端可 fallback
        })
        print(f"Wrote {out_path}  ({len(feats)} feature(s))")

    # 生成索引
    with open(os.path.join(OUTDIR, "forces.json"), "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=2)

    print(f"\nDone. Exported {len(buckets)} forces to: {OUTDIR}")
    print("Index file:", os.path.join(OUTDIR, "forces.json"))

if __name__ == "__main__":
    main()
