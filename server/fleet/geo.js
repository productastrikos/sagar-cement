// Simulated road geometry. A route is a smooth, deterministic polyline between
// two places — NOT a real road. Distance is the polyline length with a small
// allowance for road wiggle. Positions along it come from the simulated clock.

const { hrand } = require('../sim/util');

const R_EARTH = 6371;
const rad = (d) => (d * Math.PI) / 180;
function haversine(a, b) {
  const dLat = rad(b.lat - a.lat); const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.sqrt(h));
}

const cache = new Map();

/** Deterministic polyline a → b with cumulative distance (km) at every vertex. */
function route(a, b) {
  const id = `${a.id}>${b.id}`;
  if (cache.has(id)) return cache.get(id);
  const straight = haversine(a, b);
  const n = Math.max(16, Math.min(40, Math.round(straight / 16)));
  const dLat = b.lat - a.lat; const dLng = b.lng - a.lng;
  const len = Math.hypot(dLat, dLng) || 1;
  const pLat = -dLng / len; const pLng = dLat / len; // perpendicular, in degree space
  const amp1 = len * (0.03 + 0.05 * hrand(`rt1|${id}`)) * (hrand(`rts|${id}`) < 0.5 ? -1 : 1);
  const amp2 = len * 0.02 * (hrand(`rt2|${id}`) - 0.5) * 2;
  const ph = hrand(`rtp|${id}`) * Math.PI * 2;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const env = Math.sin(Math.PI * t);
    const jitter = (hrand(`rtj|${id}|${i}`) - 0.5) * len * 0.006 * env;
    const off = amp1 * env + amp2 * Math.sin(2 * Math.PI * t + ph) * env + jitter;
    pts.push([a.lat + dLat * t + pLat * off, a.lng + dLng * t + pLng * off]);
  }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + haversine({ lat: pts[i - 1][0], lng: pts[i - 1][1] }, { lat: pts[i][0], lng: pts[i][1] }));
  const k = 1.06; // road wiggle allowance
  const r = { id, from: a.id, to: b.id, pts: pts.map(([x, y]) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4]), cum: cum.map((c) => c * k), km: cum[cum.length - 1] * k };
  cache.set(id, r);
  return r;
}

/** Point `d` km along the route (0 = start). */
function pointAt(r, d) {
  const x = Math.max(0, Math.min(r.km, d));
  let lo = 0; let hi = r.cum.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (r.cum[mid] <= x) lo = mid; else hi = mid; }
  const span = r.cum[hi] - r.cum[lo] || 1;
  const f = (x - r.cum[lo]) / span;
  return { lat: r.pts[lo][0] + (r.pts[hi][0] - r.pts[lo][0]) * f, lng: r.pts[lo][1] + (r.pts[hi][1] - r.pts[lo][1]) * f };
}

module.exports = { haversine, route, pointAt };
