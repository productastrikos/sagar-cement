#!/usr/bin/env node
/**
 * One-off, build-time script: road geometry for the Fleet management map.
 *
 * It asks the PUBLIC OSRM demo server (https://router.project-osrm.org) for the driving route between every pair the fleet simulation uses
 *   · each plant and each of the 12 destination cities   (outbound cement, and the trucks' way back)
 *   · each plant and its own inbound material sources     (tippers)
 * simplifies each line to a few hundred points, and saves the result as server/fleet/roadRoutes.json (committed).
 * The running app NEVER calls a routing service: server/fleet/geo.js reads that file and nothing else.
 *
 * Usage (Node 18 or newer, from the repository root):
 *   node scripts/buildFleetRoutes.js            fetch only the routes missing from the file (safe to re-run; it resumes)
 *   node scripts/buildFleetRoutes.js --force    fetch every route again
 *   node scripts/buildFleetRoutes.js --only MTP>HYD,DCP>VSP    fetch just these pairs
 *   node scripts/buildFleetRoutes.js --list     print the pairs and exit
 *
 * It is polite to the public server: one request per second, a clear User-Agent, a pause and at most two gentle retries on a
 * failure, and it stops at once on HTTP 429 (rate limited) or 403. About 82 requests, so roughly two minutes.
 * OSRM data is © OpenStreetMap contributors (ODbL); the route file says so.
 */
const fs = require('fs');
const path = require('path');
const { PLANTS } = require('../server/domain/plants');
const D = require('../server/fleet/data');

const OUT = path.join(__dirname, '..', 'server', 'fleet', 'roadRoutes.json');
const BASE = 'https://router.project-osrm.org/route/v1/driving';
const UA = 'ClinkerIQ-FleetRouteBuilder/1.0 (one-off offline build script; not used at runtime)';
const MAX_POINTS = 300; // "a few hundred points" per route
const GAP_MS = 1100; // one request per second, with a little margin
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const rad = (d) => (d * Math.PI) / 180;
function haversine(a, b) {
  const h = Math.sin(rad(b[0] - a[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Every pair the simulation drives, as { key: 'PLANT>NODE', from: plant, to: node }. A route is stored plant → node; the other way is its reverse. */
function pairs() {
  const out = [];
  for (const p of PLANTS) {
    for (const d of D.DESTINATIONS) out.push({ key: `${p.id}>${d.id}`, from: { lat: p.lat, lng: p.lng, name: p.name }, to: { lat: d.lat, lng: d.lng, name: d.name } });
    for (const s of D.SOURCES[p.id] || []) out.push({ key: `${p.id}>${s.id}`, from: { lat: p.lat, lng: p.lng, name: p.name }, to: { lat: s.lat, lng: s.lng, name: s.name } });
  }
  return out;
}

/** Douglas–Peucker on [lat, lng] points (planar, degrees: fine at this scale). Keeps the first and last point. */
function simplify(pts, tol) {
  const keep = new Uint8Array(pts.length); keep[0] = 1; keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let worst = -1; let at = -1;
    const [ay, ax] = pts[a]; const [by, bx] = pts[b];
    const dy = by - ay; const dx = bx - ax; const len2 = dy * dy + dx * dx || 1e-18;
    for (let i = a + 1; i < b; i++) {
      const t = Math.max(0, Math.min(1, ((pts[i][0] - ay) * dy + (pts[i][1] - ax) * dx) / len2));
      const d = Math.hypot(pts[i][0] - (ay + t * dy), pts[i][1] - (ax + t * dx));
      if (d > worst) { worst = d; at = i; }
    }
    if (worst > tol) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
function simplifyTo(pts, max) {
  let tol = 0.0004; let out = pts;
  while (out.length > max) { out = simplify(pts, tol); tol *= 1.35; }
  return out;
}

async function fetchRoute(p, attempt = 0) {
  const url = `${BASE}/${p.from.lng},${p.from.lat};${p.to.lng},${p.to.lat}?overview=full&geometries=geojson&steps=false`;
  let res;
  try { res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } }); }
  catch (e) { if (attempt < 2) { await sleep(5000 * (attempt + 1)); return fetchRoute(p, attempt + 1); } throw e; }
  if (res.status === 429 || res.status === 403) throw Object.assign(new Error(`The routing server answered HTTP ${res.status} (rate limited or refused). Stopping; wait a while and run the script again, it resumes.`), { fatal: true });
  if (!res.ok) { if (attempt < 2) { await sleep(5000 * (attempt + 1)); return fetchRoute(p, attempt + 1); } throw new Error(`HTTP ${res.status} for ${p.key}`); }
  const j = await res.json();
  if (j.code !== 'Ok' || !j.routes?.[0]) throw new Error(`No route for ${p.key}: ${j.code}`);
  const r = j.routes[0];
  const full = r.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
  const pts = simplifyTo(full, MAX_POINTS).map(([la, lo]) => [Math.round(la * 1e4) / 1e4, Math.round(lo * 1e4) / 1e4]);
  const km = Math.round((r.distance / 1000) * 10) / 10;
  const straight = haversine([p.from.lat, p.from.lng], [p.to.lat, p.to.lng]);
  if (km < straight) throw new Error(`${p.key}: road distance ${km} km is shorter than the straight line ${straight.toFixed(1)} km`);
  return { km, durationH: Math.round((r.duration / 3600) * 10) / 10, pts };
}

function load() { try { return JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch { return null; } }
function save(routes) {
  const keys = Object.keys(routes).sort();
  const meta = {
    source: 'OSRM public demo server (router.project-osrm.org), driving profile; geometry © OpenStreetMap contributors (ODbL)',
    generatedAt: new Date().toISOString(), generator: 'scripts/buildFleetRoutes.js', note: 'Road distance and shape are estimates from a routing engine. No GPS feed.', routes: keys.length, maxPointsPerRoute: MAX_POINTS,
  };
  const body = keys.map((k) => `    ${JSON.stringify(k)}: ${JSON.stringify(routes[k])}`).join(',\n');
  fs.writeFileSync(OUT, `{\n  "meta": ${JSON.stringify(meta)},\n  "routes": {\n${body}\n  }\n}\n`);
}

(async () => {
  const args = process.argv.slice(2);
  const all = pairs();
  if (args.includes('--list')) { all.forEach((p) => console.log(`${p.key}  ${p.from.name} -> ${p.to.name}`)); console.log(`${all.length} pairs`); return; }
  const only = args.includes('--only') ? new Set(String(args[args.indexOf('--only') + 1] || '').split(',').filter(Boolean)) : null;
  const force = args.includes('--force');
  const routes = (load() || {}).routes || {};
  const todo = all.filter((p) => (only ? only.has(p.key) : force || !routes[p.key]));
  console.log(`${all.length} pairs in total, ${todo.length} to fetch (one per second, about ${Math.ceil((todo.length * GAP_MS) / 60000)} min).`);
  let n = 0;
  for (const p of todo) {
    try {
      routes[p.key] = await fetchRoute(p);
      n += 1;
      console.log(`[${n}/${todo.length}] ${p.key}  ${p.from.name} -> ${p.to.name}  ${routes[p.key].km} km  ${routes[p.key].pts.length} points`);
      if (n % 10 === 0) save(routes); // keep what we have, so a stop part-way loses nothing
    } catch (e) {
      save(routes);
      console.error(`\n${e.message}\nSaved ${Object.keys(routes).length} routes so far to ${path.relative(process.cwd(), OUT)}.`);
      process.exit(e.fatal ? 2 : 1);
    }
    await sleep(GAP_MS);
  }
  save(routes);
  const missing = all.filter((p) => !routes[p.key]);
  console.log(`\nSaved ${Object.keys(routes).length} routes to ${path.relative(process.cwd(), OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB).${missing.length ? ` Still missing: ${missing.map((p) => p.key).join(', ')}` : ' Every pair is present.'}`);
})();
