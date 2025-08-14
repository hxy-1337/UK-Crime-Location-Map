export class MapRenderer {
  constructor(map, L, { chunkSize = 800, getDateText = () => "" } = {}) {
    this.map = map;
    this.L = L;
    this.chunkSize = chunkSize;
    this.getDateText = getDateText;
    this.canvas = L.canvas({ padding: 0.2 });
    this.layer = L.layerGroup().addTo(map);
  }

  clear() {
    this.layer.clearLayers();
  }

  async addLayersInChunks(layers) {
    return new Promise((resolve) => {
      let i = 0;
      const step = () => {
        const end = Math.min(i + this.chunkSize, layers.length);
        for (; i < end; i++) this.layer.addLayer(layers[i]);
        if (i < layers.length) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
  }

  cellDegForZoom(z) {
    if (z <= 9) return 0.25;
    if (z <= 11) return 0.12;
    if (z <= 12) return 0.08;
    if (z <= 13) return 0.04;
    return 0.02;
  }

  aggregateToGrid(list, cellDeg) {
    const cells = new Map();
    for (const c of list) {
      const lat = parseFloat(c?.location?.latitude);
      const lng = parseFloat(c?.location?.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const i = Math.floor(lat / cellDeg);
      const j = Math.floor(lng / cellDeg);
      const key = `${i},${j}`;
      let cell = cells.get(key);
      if (!cell) cells.set(key, (cell = { count: 0, sumLat: 0, sumLng: 0 }));
      cell.count++;
      cell.sumLat += lat;
      cell.sumLng += lng;
    }
    return Array.from(cells.values()).map((c) => ({
      lat: c.sumLat / c.count,
      lng: c.sumLng / c.count,
      count: c.count,
    }));
  }

  async renderHotspots(list, zoom) {
    const L = this.L;
    const cellDeg = this.cellDegForZoom(zoom);
    const aggs = this.aggregateToGrid(list, cellDeg);
    const layers = [];
    for (const a of aggs) {
      const r = Math.min(24, Math.max(4, Math.sqrt(a.count)));
      layers.push(
        L.circleMarker([a.lat, a.lng], {
          renderer: this.canvas,
          radius: r,
          weight: 1,
          opacity: 0.9,
          fillOpacity: 0.35,
          color: "red",
        }).bindTooltip(`≈ ${a.count} cases`)
      );
    }
    await this.addLayersInChunks(layers);
  }

  async renderPoints(list) {
    const L = this.L;
    const layers = [];
    const dt = this.getDateText();
    for (const c of list) {
      const lat = parseFloat(c?.location?.latitude);
      const lng = parseFloat(c?.location?.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      layers.push(
        L.circleMarker([lat, lng], {
          renderer: this.canvas,
          radius: 3,
          weight: 1,
          opacity: 0.8,
          fillOpacity: 0.6,
          color: "black",
        }).bindPopup(
          `<strong>${c.category || "unknown"}</strong><br/>` +
            `${c.location?.street?.name || ""}<br/>${dt}`
        )
      );
    }
    await this.addLayersInChunks(layers);
  }

  async renderByZoom(allCrimes) {
    if (!this.map || !this.layer) return;
    this.clear();
    if (!Array.isArray(allCrimes) || allCrimes.length === 0) return;
    const z = this.map.getZoom();
    if (z >= 14) await this.renderPoints(allCrimes);
    else await this.renderHotspots(allCrimes, z);
  }
  getBounds() {
    const latlngs = [];
    this.layer.eachLayer((layer) => {
      if (layer.getLatLng) latlngs.push(layer.getLatLng());
    });
    return latlngs.length > 0 ? this.L.latLngBounds(latlngs) : null;
  }

  destroy() {
    if (!this.layer) return;
    if (this.layer) {
      this.layer.remove();
      this.layer = null;
    }
    this.map = null;
  }

  ///////////////
}
