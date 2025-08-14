import * as turf from "@turf/turf";

// export function fastHullPolyString(geojson, maxPts = 200) {
//   const exploded = turf.explode(geojson);
//   const hull = turf.convex(exploded);
//   const hullOrBbox = hull || turf.bboxPolygon(turf.bbox(geojson));
//   let simplified = turf.simplify(hullOrBbox, {
//     tolerance: 0.0,
//     highQuality: false,
//   });

//   let ring = simplified.geometry.coordinates[0];
//   if (ring.length > maxPts) {
//     const step = Math.ceil(ring.length / maxPts);
//     ring = ring.filter((_, i) => i % step === 0);
//     if (ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1]) {
//       ring.push(ring[0]);
//     }
//   }
//   return ring.map(([lng, lat]) => `${lat},${lng}`).join(":");
// }

// export function fastHullPolyString(geojson, maxPts = 200, tolerance = 0.01) {
//   // 简化形状
//   let simplified = turf.simplify(geojson, {
//     tolerance,
//     highQuality: false,
//   });

//   // 取第一个环（假设是主轮廓）
//   let ring = simplified.geometry.coordinates[0];

//   // 如果点太多就采样
//   if (ring.length > maxPts) {
//     const step = Math.ceil(ring.length / maxPts);
//     ring = ring.filter((_, i) => i % step === 0);

//     // 确保闭合
//     if (ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1]) {
//       ring.push(ring[0]);
//     }
//   }

//   // 转成 lat,lng:lat,lng 形式
//   return ring.map(([lng, lat]) => `${lat},${lng}`).join(":");
// }
export function fastHullPolyString(geojson, maxPts = 200, tolerance = 0.01) {
  let simplified =
    tolerance > 0
      ? turf.simplify(geojson, { tolerance, highQuality: false })
      : geojson;

  let rings = []; // 存放所有岛的外环

  function collectRings(g) {
    if (!g) return;
    if (g.type === "Feature") return collectRings(g.geometry);
    if (g.type === "FeatureCollection") {
      g.features.forEach((f) => collectRings(f));
      return;
    }
    if (g.type === "Polygon") {
      rings.push(g.coordinates[0]);
    }
    if (g.type === "MultiPolygon") {
      g.coordinates.forEach((poly) => {
        if (poly[0]) rings.push(poly[0]);
      });
    }
  }

  collectRings(simplified);

  if (!rings.length) {
    throw new Error("No polygon rings found");
  }

  // 对每个岛的外环做采样
  let allRings = rings.map((ring) => {
    if (ring.length > maxPts) {
      const step = Math.ceil(ring.length / maxPts);
      ring = ring.filter((_, i) => i % step === 0);
      // 闭合
      if (ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1]) {
        ring.push(ring[0]);
      }
    }
    return ring.map(([lng, lat]) => `${lat},${lng}`).join(":");
  });

  // 多岛之间用 `|` 分隔（假设后端支持这种格式）
  return allRings.join("|");
}
