export class CrimesApi {
  constructor(baseUrl = "http://localhost:1337") {
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  async fetchCrimes({ category, poly, date, signal }) {
    const res = await fetch(`${this.baseUrl}/proxy/crimes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category, poly, date }),
      signal,
    });
    if (res.status === 404) return { status: 404, data: [] };
    if (res.status === 503) return { status: 503, data: [] };
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { status: 200, data: Array.isArray(data) ? data : [] };
  }
}
