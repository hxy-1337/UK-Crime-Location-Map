// server.js  — 稳定版：并发 + 重试 + 网格兜底

import express from "express";
import fetch from "node-fetch";

const app = express();
const PORT = 1337;

// -------- 中间件 --------
app.use(express.json({ limit: "5mb" })); // 允许较大的 JSON
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  if (req.method === "OPTIONS") return res.sendStatus(200);
  next();
});

// -------- 工具函数 --------

// 按最大字节长度拆分 poly（避免“Request line too large”）
function splitPoly(poly, maxLength = 2000) {
  const points = poly.split(":");
  const chunks = [];
  let current = [];

  for (const point of points) {
    const temp = [...current, point].join(":");
    if (Buffer.byteLength(temp, "utf8") > maxLength) {
      if (current.length) chunks.push(current.join(":"));
      current = [point];
    } else {
      current.push(point);
    }
  }
  if (current.length) chunks.push(current.join(":"));
  return chunks;
}

// 根据 crime.id 去重（上游偶尔会重复）
function deduplicateCrimes(crimes) {
  const seen = new Set();
  return crimes.filter((c) => {
    const key =
      c?.id ??
      `${c?.category}|${c?.month}|${c?.location?.latitude},${c?.location?.longitude}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// 解析 "lat,lng:..." 为数组
function parsePolyString(poly) {
  const lats = [],
    lngs = [];
  for (const pair of poly.split(":")) {
    const [lat, lng] = pair.split(",").map(Number);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      lats.push(lat);
      lngs.push(lng);
    }
  }
  return { lats, lngs };
}

// 由 poly 求 bbox
function bboxFromPolyString(poly) {
  const { lats, lngs } = parsePolyString(poly);
  return {
    minLat: Math.min(...lats),
    maxLat: Math.max(...lats),
    minLng: Math.min(...lngs),
    maxLng: Math.max(...lngs),
  };
}

// 生成一个矩形 polyString（闭合）
function rectPolyString(minLat, minLng, maxLat, maxLng) {
  const pts = [
    [minLat, minLng],
    [minLat, maxLng],
    [maxLat, maxLng],
    [maxLat, minLng],
    [minLat, minLng],
  ];
  return pts.map(([la, ln]) => `${la},${ln}`).join(":");
}

// 把 bbox 切成网格，返回每格 polyString（cellDeg 度数越小越细）
function gridCellsPolyStrings(poly, cellDeg = 0.2) {
  const { minLat, maxLat, minLng, maxLng } = bboxFromPolyString(poly);
  const polys = [];
  for (let la = minLat; la < maxLat; la = Math.min(maxLat, la + cellDeg)) {
    for (let ln = minLng; ln < maxLng; ln = Math.min(maxLng, ln + cellDeg)) {
      const la2 = Math.min(maxLat, la + cellDeg);
      const ln2 = Math.min(maxLng, ln + cellDeg);
      polys.push(rectPolyString(la, ln, la2, ln2));
    }
  }
  return polys;
}

// 简单并发控制的 map
async function pMap(arr, mapper, concurrency = 6) {
  const ret = new Array(arr.length);
  let i = 0;
  async function worker() {
    while (i < arr.length) {
      const idx = i++;
      ret[idx] = await mapper(arr[idx], idx);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, arr.length) }, worker)
  );
  return ret;
}

// 带指数退避的重试（针对 5xx）
async function fetchWithRetry(url, retries = 2) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return r.json();
      const text = await r.text().catch(() => "");
      // 5xx：重试；其余：直接抛错
      if (r.status >= 500 && r.status < 600) {
        lastErr = new Error(`Upstream ${r.status}: ${text.slice(0, 150)}`);
      } else {
        throw new Error(`Upstream ${r.status}: ${text.slice(0, 150)}`);
      }
    } catch (e) {
      lastErr = e;
    }
    // 退避 + 抖动
    const base = 300 * Math.pow(2, i);
    const jitter = Math.floor(Math.random() * 150);
    await new Promise((r) => setTimeout(r, base + jitter));
  }
  throw lastErr;
}

// -------- 代理路由 --------
app.post("/proxy/crimes", async (req, res) => {
  const { category, poly, date } = req.body;
  // console.log("body debug", {
  //   hasCategory: !!category,
  //   hasPoly: !!poly,
  //   polyLen: poly?.length,
  //   hasDate: !!date,
  //   date,
  // });
  if (!category || !poly || !date) {
    return res.status(400).json({ error: "Missing parameters" });
  }

  try {
    // Step 0：先做一次“全范围探测”(存在性判断)
    // 如果这里就 404 或返回空数组，直接返回，不再做后续拆分/网格
    const probeUrl = `https://data.police.uk/api/crimes-street/${category}?poly=${encodeURIComponent(
      poly
    )}&date=${date}`;
    console.log("[proxy] probe url:", probeUrl);

    const probeRes = await fetch(probeUrl);
    if (probeRes.status === 404) {
      console.warn("🚫 probe 404 -> 直接返回 404");
      return res.status(404).json({ error: "No data for this date/category" });
    }
    if (!probeRes.ok) {
      // 其他错误（5xx/429等）还是继续走后续兜底逻辑
      console.warn(`probe 非 2xx: ${probeRes.status}，继续后续流程`);
    } else {
      const probeData = await probeRes.json().catch(() => []);
      if (!Array.isArray(probeData) || probeData.length === 0) {
        console.warn("🚫 probe 返回空数组 -> 直接返回 404");
        return res
          .status(404)
          .json({ error: "No data for this date/category" });
      }
    }

    // Step 1: 直接查（先按 2000 字节切段，避免 URL 过长）
    const chunks = splitPoly(poly, 2000);
    console.log(
      `[proxy] direct: chunks=${chunks.length} cat=${category} date=${date}`
    );

    let allCrimes = [];
    let hadServerError = false; // 直查阶段是否出现过 5xx

    const directResults = await pMap(
      chunks,
      async (p) => {
        const url = `https://data.police.uk/api/crimes-street/${category}?poly=${encodeURIComponent(
          p
        )}&date=${date}`;
        console.log("请求 API:", url);
        try {
          return await fetchWithRetry(url, 2); // 带重试
        } catch (e) {
          if (/Upstream 5\d{2}/.test(e.message)) hadServerError = true;
          console.warn("direct fetch failed:", e.message);
          return [];
        }
      },
      6 // 并发数
    );

    allCrimes = directResults.flat();

    // Step 2: 若仍然为 0，根据是否出现过 5xx 区分 503/404（不做网格兜底）
    if (allCrimes.length === 0) {
      if (hadServerError) {
        console.warn("no data but had server error -> return 503");
        return res.status(503).json({ error: "Upstream busy, try later" });
      }
      console.warn("no data after direct chunks -> return 404");
      return res.status(404).json({ error: "No data for this date/category" });
    }

    const uniqueCrimes = deduplicateCrimes(allCrimes);
    console.log(`[proxy] total=${uniqueCrimes.length}`);

    // 禁用缓存，避免浏览器/中间层缓存“空结果”
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");

    res.json(uniqueCrimes);
  } catch (err) {
    console.error("后端异常:", err.stack || err.message);
    res.status(500).json({ error: err.message });
  }
});

// -------- 启动 --------
app.listen(PORT, () => {
  console.log(`✅ Backend running on http://localhost:${PORT}`);
});
