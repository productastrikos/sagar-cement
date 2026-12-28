// The parts a cement plant is made of: walkways, stairs, motors, gearboxes, fans,
// filters, conveyors, cyclones, lorries. Every machine is put together from these,
// so a motor is a motor wherever it stands. Sizes are in metres.
import * as THREE from 'three';
import { route } from './kit';

const TAU = Math.PI * 2; const HP = Math.PI / 2;
const F = { fine: 1 };

/** Ring of bolt heads round an axis. */
export function bolts(K, n, r, x, y, z, axis = 'y', s = 0.05, c = 'zinc') {
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * TAU; const p = Math.cos(a) * r; const q = Math.sin(a) * r; if (axis === 'y') K.cyl(s, s, s * 1.4, x + p, y, z + q, c, { ...F, seg: 6 }); else K.lie(s, s * 2.6, axis === 'x' ? x : x + p, y + (axis === 'x' ? p : q), axis === 'x' ? z + q : z, c, { ...F, seg: 6, axis }); }
  return K;
}
/** Bolted flange pair on a pipe or duct of radius r. */
export function flange(K, r, x, y, z, axis = 'y', o = {}) { const t = o.t || Math.max(0.05, r * 0.07); const w = o.out || Math.max(0.08, r * 0.14); const c = o.c || 'steelDark'; K.band(r, w, t, x, y, z, c, { axis }); bolts(K, o.n || Math.round(Math.max(6, Math.min(28, r * 16))), r + w * 0.55, x, y - (axis === 'y' ? t * 0.9 : 0), z, axis, Math.max(0.02, t * 0.3)); return K; }

/** Handrail along points: posts, top and knee rail, toe board. */
export function rail(K, pts, o = {}) {
  const P = pts.map((p) => new THREE.Vector3(...p)); const c = o.c || 'rail';
  for (let i = 0; i < P.length - 1; i++) {
    const [a, b] = [P[i], P[i + 1]]; const L = a.distanceTo(b); if (L < 0.2) continue; const n = Math.max(1, Math.round(L / 1.7)); const at = (u, h) => [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u + h, a.z + (b.z - a.z) * u];
    K.rod(at(0, 1.1), at(1, 1.1), 0.032, c).rod(at(0, 0.58), at(1, 0.58), 0.024, c, { seg: 5 }); for (let k = i ? 1 : 0; k <= n; k++) K.rod(at(k / n, 0), at(k / n, 1.1), 0.03, c, { seg: 5 }); if (o.toe !== false) K.beam(at(0, 0.09), at(1, 0.09), 0.16, c, { t2: 0.02 });
  }
  return K;
}
/** Handrail round a rectangle centred on (x, z); `open` leaves out sides ('n' −z, 's' +z, 'e' +x, 'w' −x). */
export function railRect(K, w, d, x, y, z, open = '') { const [a, b] = [w / 2 - 0.06, d / 2 - 0.06]; const S = { n: [[-a, -b], [a, -b]], e: [[a, -b], [a, b]], s: [[a, b], [-a, b]], w: [[-a, b], [-a, -b]] }; for (const k of 'nesw') if (!open.includes(k)) rail(K, S[k].map(([p, q]) => [x + p, y, z + q])); return K; }
/** Grating floor with edge channels, joists and handrail. */
export function deck(K, w, d, x, y, z, open = '', o = {}) {
  K.box(w, 0.045, d, x, y - 0.045, z, o.c || 'grating', { m: 'grate' }); const c = o.frame || 'steelDark'; const [a, b] = [w / 2, d / 2]; for (const s of [-1, 1]) K.sec([x - a, y - 0.16, z + s * b], [x + a, y - 0.16, z + s * b], 0.22, c, { kind: 'c' }).sec([x + s * a, y - 0.16, z - b], [x + s * a, y - 0.16, z + b], 0.22, c, { kind: 'c' });
  const n = Math.floor(w / 1.5); for (let i = 1; i < n; i++) K.beam([x - a + (i * w) / n, y - 0.13, z - b], [x - a + (i * w) / n, y - 0.13, z + b], 0.09, c, { ...F, t2: 0.12 }); if (o.rail !== false) railRect(K, w, d, x, y, z, open); return K;
}
/** Industrial stair from a to b with open treads and handrails. */
export function stair(K, a, b, w = 0.9, o = {}) {
  const A = new THREE.Vector3(...a); const B = new THREE.Vector3(...b); const run = new THREE.Vector3(B.x - A.x, 0, B.z - A.z); const L = run.length(); run.normalize(); const S = new THREE.Vector3(-run.z, 0, run.x).multiplyScalar(w / 2); const n = Math.max(2, Math.round((B.y - A.y) / 0.21)); const ry = -Math.atan2(run.z, run.x);
  for (const s of [-1, 1]) { const p = A.clone().addScaledVector(S, s); const q = B.clone().addScaledVector(S, s); K.sec([p.x, p.y, p.z], [q.x, q.y, q.z], 0.26, o.c || 'steelDark', { kind: 'c' }); rail(K, [[p.x, p.y + 0.05, p.z], [q.x, q.y + 0.05, q.z]], { toe: false }); }
  for (let i = 1; i <= n; i++) { const u = (i - 0.4) / n; K.box((L / n) * 0.95, 0.04, w - 0.08, A.x + (B.x - A.x) * u, A.y + ((B.y - A.y) * i) / n - 0.05, A.z + (B.z - A.z) * u, 'grating', { m: 'grate', ry }); } return K;
}
/** Zig-zag stair tower on its own posts, landings at every level in `ys`. */
export function stairTower(K, x, z, w, ys, o = {}) {
  const d = 2.1; const e = 1.05; for (const i of [-1, 1]) for (const j of [-1, 1]) K.sec([x + (i * w) / 2, 0, z + (j * d) / 2], [x + (i * w) / 2, ys[ys.length - 1] + 1.1, z + (j * d) / 2], 0.18, 'steelDark'); let y0 = o.y0 || 0;
  ys.forEach((y, k) => { const ym = (y0 + y) / 2; stair(K, [x - w / 2 + e, y0, z + 0.52], [x + w / 2 - e, ym, z + 0.52]); stair(K, [x + w / 2 - e, ym, z - 0.52], [x - w / 2 + e, y, z - 0.52]); K.box(e, 0.045, d, x + w / 2 - e / 2, ym - 0.045, z, 'grating', { m: 'grate' }).box(e, 0.045, d, x - w / 2 + e / 2, y - 0.045, z, 'grating', { m: 'grate' }); rail(K, [[x + w / 2 - e, ym, z + d / 2], [x + w / 2, ym, z + d / 2], [x + w / 2, ym, z - d / 2], [x + w / 2 - e, ym, z - d / 2]]); if (k % 2) K.beam([x - w / 2, y0, z + d / 2], [x + w / 2, y, z + d / 2], 0.07, 'steelDark'); y0 = y; });
  return K;
}
/** Vertical ladder facing `ry` (0 = towards +z) with safety cage. */
export function ladder(K, x, y0, y1, z, ry = 0, o = {}) {
  return K.at(x, y0, z, ry, () => { const h = y1 - y0; const c = o.c || 'rail'; for (const s of [-0.23, 0.23]) { K.rod([s, 0, 0.18], [s, h + 1, 0.18], 0.03, c, { seg: 5 }); for (let y = 1; y < h; y += 3) K.rod([s, y, 0], [s, y, 0.18], 0.025, c, { ...F, seg: 4 }); } for (let y = 0.3; y < h; y += 0.3) K.rod([-0.23, y, 0.18], [0.23, y, 0.18], 0.016, c, { ...F, seg: 4 });
    if (o.cage === false || h < 4) return; const arc = [[-0.33, 0.24], [-0.36, 0.6], [-0.2, 0.86], [0, 0.93], [0.2, 0.86], [0.36, 0.6], [0.33, 0.24]]; for (let y = 2.4; y <= h + 1; y += 0.95) for (let i = 0; i < 6; i++) K.beam([arc[i][0], y, arc[i][1]], [arc[i + 1][0], y, arc[i + 1][1]], 0.05, c, { ...F, t2: 0.012 }); for (const i of [1, 2, 3, 4, 5]) K.beam([arc[i][0], 2.4, arc[i][1]], [arc[i][0], h + 1, arc[i][1]], 0.035, c, { t2: 0.014 }); });
}
/** Braced steel frame. `floors` are heights; grating decks with rails unless told otherwise. */
export function frame(K, w, h, d, x, z, floors, o = {}) {
  const c = o.c || 'steelDark'; const s = o.s || 0.42; const y0 = o.y0 || 0; const [a, b] = [w / 2, d / 2]; const nx = o.nx || Math.max(1, Math.round(w / 7)); const nz = o.nz || Math.max(1, Math.round(d / 7)); const X = (i) => x - a + (i * w) / nx; const Z = (j) => z - b + (j * d) / nz; const edge = (i, j) => i === 0 || j === 0 || i === nx || j === nz;
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) if (edge(i, j) || o.inner) { K.sec([X(i), y0, Z(j)], [X(i), y0 + h, Z(j)], s, c, { w: s * 0.95 }); if (!y0) { K.box(s * 2.4, 0.5, s * 2.4, X(i), 0, Z(j), 'concrete').box(s * 1.8, 0.05, s * 1.8, X(i), 0.5, Z(j), c); bolts(K, 4, s * 1.05, X(i), 0.55, Z(j), 'y', 0.045); } }
  let p = y0; floors.forEach((y, f) => {
    for (const j of [0, nz]) K.sec([x - a, y - s * 0.4, Z(j)], [x + a, y - s * 0.4, Z(j)], s * 0.8, c); for (const i of [0, nx]) K.sec([X(i), y - s * 0.4, z - b], [X(i), y - s * 0.4, z + b], s * 0.8, c); for (let i = 1; i < nx; i++) K.sec([X(i), y - s * 0.4, z - b], [X(i), y - s * 0.4, z + b], s * 0.6, c);
    if (o.brace !== false) { const L = s * 0.36; for (const j of [0, nz]) { const i = f % nx; const m = [(X(i) + X(i + 1)) / 2, y - s * 0.7, Z(j)]; K.beam([X(i), p + 0.2, Z(j)], m, L, c).beam([X(i + 1), p + 0.2, Z(j)], m, L, c).box(s * 1.7, s * 1.1, 0.04, m[0], m[1] - s * 0.8, m[2], c); } for (const i of [0, nx]) { const j = f % nz; const m = [X(i), y - s * 0.7, (Z(j) + Z(j + 1)) / 2]; K.beam([X(i), p + 0.2, Z(j)], m, L, c).beam([X(i), p + 0.2, Z(j + 1)], m, L, c).box(0.04, s * 1.1, s * 1.7, m[0], m[1] - s * 0.8, m[2], c); } }
    if (o.deck !== false) deck(K, w + 1.4, d + 1.4, x, y, z, o.open || '', { frame: c, rail: o.rail }); p = y;
  }); return K;
}

/** Electric motor on its base, shaft towards +axis (or − when dir = −1). s ≈ frame radius. */
export function motor(K, x, y, z, s, axis = 'x', o = {}) {
  const c = o.c || 'motor'; const r = s * 0.85; const L = s * 2.5; const fin = []; const n = Math.round(26 + s * 8); for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const da = TAU / n; for (const [k, q] of [[0, r * 0.9], [0.36, r * 0.9], [0.42, r], [0.92, r]]) fin.push([Math.cos(a + k * da) * q, Math.sin(a + k * da) * q]); }
  return K.at(x, y, z, (axis === 'z' ? -HP : 0) + (o.dir === -1 ? Math.PI : 0), () => { const d = 1; K.ext(fin, L * 0.62, 0, 0, 0, 'x', c, { caps: false }).lie(r * 1.03, L * 0.08, d * L * 0.34, 0, 0, c).lie(r * 1.03, L * 0.07, -d * L * 0.33, 0, 0, c).turn([[r * 0.1, -L * 0.21], [r * 0.86, -L * 0.2], [r * 1.02, -L * 0.14], [r * 1.02, 0]], -L * 0.35, 0, 0, c, { axis: 'x' });
    K.lie(r * 0.42, L * 0.08, d * L * 0.41, 0, 0, c).lie(r * 0.17, L * 0.24, d * L * 0.52, 0, 0, 'polished').lie(r * 0.36, L * 0.09, d * L * 0.62, 0, 0, 'cast').box(L * 0.24, r * 0.55, r * 0.75, 0, r * 0.88, 0, c).box(L * 0.27, r * 0.07, r * 0.82, 0, r * 1.42, 0, c); for (const i of [-1, 1]) K.box(L * 0.13, r * 0.32, r * 2.1, i * L * 0.2, -r * 1.14, 0, c); K.box(L * 1.02, r * 0.16, r * 2.3, d * L * 0.06, -r * 1.3, 0, 'steelDark');
    K.with(F, () => { K.band(r * 0.09, r * 0.05, r * 0.05, 0, r * 1.6, 0, c, { axis: 'z', seg: 10 }).box(L * 0.1, r * 0.2, 0.01, 0, r * 0.1, r * 1.0, 'white').pipe([[0, r * 1.1, r * 0.38], [0, r * 1.05, r * 0.95], [L * 0.1, -r * 1.2, r * 1.2]], r * 0.045, 'black', { bend: r * 0.3 }); for (const i of [-1, 1]) for (const j of [-1, 1]) K.cyl(r * 0.05, r * 0.05, r * 0.08, i * L * 0.2, -r * 0.82, j * r * 0.92, 'zinc', { seg: 6 }); for (const q of [0.3, 0.5, 0.7]) K.band(r * q, r * 0.02, 0.012, -d * L * 0.563, 0, 0, 'black', { axis: 'x' }); }); });
}
/** Gearbox: split casing, ribs, shaft covers. Centred on (x, z), standing on y. */
export function gearbox(K, x, y, z, w, h, d, o = {}) {
  const c = o.c || 'green'; const n = Math.max(2, Math.round(w / 0.55)); K.box(w, h * 0.5, d, x, y, z, c, { bev: 0.05 }).box(w * 1.07, h * 0.055, d * 1.1, x, y + h * 0.49, z, c).funnel(w, d, w * 0.8, d * 0.74, h * 0.4, x, y + h * 0.54, z, c).box(w * 0.8, 0.05, d * 0.74, x, y + h * 0.94, z, c).box(w * 1.12, h * 0.08, d * 1.14, x, y, z, c);
  for (let i = 0; i <= n; i++) for (const s of [-1, 1]) K.box(0.05, h * 0.42, d * 0.05, x - w / 2 + 0.06 + (i * (w - 0.12)) / n, y + h * 0.07, z + s * d * 0.52, c); K.with(F, () => { for (let i = 0; i < n * 2; i++) for (const s of [-1, 1]) K.cyl(0.03, 0.03, h * 0.09, x - w / 2 + ((i + 0.5) * w) / (n * 2), y + h * 0.475, z + s * d * 0.53, 'zinc', { seg: 6 }); K.cyl(0.05, 0.05, 0.22, x + w * 0.2, y + h * 0.98, z, 'zinc').box(w * 0.26, 0.04, d * 0.3, x - w * 0.12, y + h * 0.98, z, c).box(0.06, h * 0.18, 0.05, x - w * 0.3, y + h * 0.2, z + d * 0.56, 'glass'); });
  for (const s of [-1, 1]) K.lie(h * 0.2, w * 1.1, x, y + h * 0.5, z + s * d * 0.22, c, { seg: 22 }); return K;
}
/** Split bearing housing on its sole plate, for a shaft of radius r at height y. */
export function bearing(K, x, y, z, r, axis = 'x', o = {}) { const c = o.c || 'motor'; return K.at(x, y, z, axis === 'z' ? HP : 0, () => { K.lie(r * 1.9, r * 2, 0, 0, 0, c, { seg: 24 }).box(r * 1.9, r * 1.95, r * 4.2, 0, -r * 2, 0, c).box(r * 2.2, r * 0.3, r * 5.4, 0, -r * 2.2, 0, c).box(r * 2.05, r * 0.24, r * 4.7, 0, -r * 0.12, 0, c).lie(r * 1.35, r * 2.35, 0, 0, 0, 'cast', { seg: 20 }); K.with(F, () => { for (const j of [-1, 1]) for (const i of [-1, 1]) K.cyl(r * 0.17, r * 0.17, r * 0.4, i * r * 0.55, r * 0.05, j * r * 2.1, 'zinc', { seg: 6 }).cyl(r * 0.17, r * 0.17, r * 0.3, i * r * 0.7, -r * 1.95, j * r * 2.45, 'zinc', { seg: 6 }); K.rod([0, r * 1.8, 0], [0, r * 2.5, 0], r * 0.1, 'copper').cyl(r * 0.2, r * 0.2, r * 0.3, 0, r * 2.5, 0, 'copper'); }); }); }
/** Mesh guard over a coupling. */
export const guard = (K, x, y, z, r, len, axis = 'x') => K.lie(r, len, x, y, z, 'guard', { axis, m: 'grate', open: 1 }).band(r, 0.03, 0.05, x - (axis === 'x' ? len / 2 : 0), y, z - (axis === 'z' ? len / 2 : 0), 'guard', { axis }).band(r, 0.03, 0.05, x + (axis === 'x' ? len / 2 : 0), y, z + (axis === 'z' ? len / 2 : 0), 'guard', { axis });

/** Centrifugal fan: scroll casing with ribs, inlet cone and damper, shaft, bearings, motor. r = impeller radius. Returns the outlet centre in fan coordinates. */
export function fan(K, x, y, z, r, ry = 0, o = {}) {
  const w = o.w || r * 0.9; const c = o.c || 'grey'; const H = r * (o.rise || 1.75); const rho = (a) => r * (1.12 + 0.52 * ((a - 1.05) / 5.23)); const pl = []; for (let i = 0; i <= 30; i++) { const a = 1.05 + (5.23 * i) / 30; pl.push([Math.cos(a) * rho(a), Math.sin(a) * rho(a)]); } const xo = rho(6.283); const ow = r * 0.95; pl.push([xo, H], [xo - ow, H]);
  K.at(x, y, z, ry, () => {
    K.ext(pl, w, 0, 0, 0, 'z', c); for (const s of [-1, 1]) { K.ext(pl.map(([a, b]) => [a * 1.035, b > H - 0.01 ? b : b * 1.035]), 0.06, 0, 0, s * w * 0.5, 'z', c); for (let i = 0; i < 7; i++) { const a = 1.5 + (i * 4.9) / 7; const q = rho(a) * 0.98; K.beam([Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, s * (w * 0.5 + 0.05)], [Math.cos(a) * q, Math.sin(a) * q, s * (w * 0.5 + 0.05)], 0.07, c, { t2: 0.09 }); } }
    K.box(ow + 0.24, 0.09, w + 0.24, xo - ow / 2, H - 0.09, 0, 'steelDark'); if (o.up) K.box(ow, o.up, w, xo - ow / 2, H, 0, c, { s: 'plate' });
    K.turn([[r * 0.62, 0], [r * 0.6, r * 0.12], [r * 0.74, r * 0.42], [r * 0.74, r * 0.62]], 0, 0, w / 2, c, { axis: 'z' }).band(r * 0.74, 0.09, 0.07, 0, 0, w / 2 + r * 0.62, 'steelDark', { axis: 'z' }); if (!o.ducted) { for (let i = 0; i < 6; i++) K.box(r * 1.36, 0.03, r * 0.16, 0, -r * 0.6 + i * r * 0.24, w / 2 + r * 0.56, 'zinc', { rx: 0.7 }); K.lie(r * 0.12, r * 0.1, 0, 0, w / 2 + r * 0.64, 'cast', { axis: 'z' }).box(r * 1.5, r * 1.5, 0.03, 0, -r * 0.75, w / 2 + r * 0.72, 'zinc', { m: 'grate' }); }
    const b = -w / 2; const rs = r * 0.085; K.lie(rs, r * 1.9, 0, 0, b - r * 0.95, 'polished', { axis: 'z' }); bearing(K, 0, 0, b - r * 0.55, rs * 1.3, 'z'); bearing(K, 0, 0, b - r * 1.35, rs * 1.3, 'z'); guard(K, 0, 0, b - r * 1.75, r * 0.2, r * 0.5, 'z'); motor(K, 0, 0, b - r * 1.95 - r * 0.62, r * 0.44, 'z', { dir: 1, c: o.mc });
    const pb = -y + 0.1; for (const s of [-1, 1]) K.sec([s * r * 0.45, -rs * 3.1, b - r * 3.4], [s * r * 0.45, -rs * 3.1, b - r * 0.1], 0.3 * Math.max(0.6, r * 0.6), 'steelDark'); K.box(r * 1.4, Math.max(0.2, y - rs * 3.1 - 0.1 - 0.16), r * 3.5, 0, pb, b - r * 1.75, 'concrete'); for (const s of [-1, 1]) K.box(r * 0.3, Math.max(0.1, y - r * 1.1), w * 1.1, s * r * 1, pb, 0, 'concrete'); K.box(r * 3.3, 0.22, w + r * 4.4, 0, -y, -r * 1.5, 'concreteDark');
  }); return K;
}

/** Rotary airlock with its small drive. */
export function airlock(K, x, y, z, s = 0.5) { K.box(s * 1.6, s * 0.12, s * 1.6, x, y + s * 1.3, z, 'steelDark').lie(s * 0.66, s * 1.4, x, y + s * 0.7, z, 'grey', { axis: 'z' }).box(s * 1.2, s * 1.3, s * 1.3, x, y + s * 0.05, z, 'grey').box(s * 1.6, s * 0.12, s * 1.6, x, y - s * 0.05, z, 'steelDark').lie(s * 0.74, s * 0.1, x, y + s * 0.7, z + s * 0.72, 'grey', { axis: 'z' }).lie(s * 0.74, s * 0.1, x, y + s * 0.7, z - s * 0.72, 'grey', { axis: 'z' }).lie(s * 0.12, s * 0.6, x, y + s * 0.7, z + s, 'polished', { axis: 'z' }).box(s * 0.6, s * 0.7, s * 0.5, x, y + s * 0.35, z + s * 1.35, 'motor').lie(s * 0.26, s * 0.9, x + s * 0.7, y + s * 0.7, z + s * 1.35, 'motor', { axis: 'x' }); return K; }
/** Trough screw conveyor between two points on one level. */
export function screw(K, a, b, r = 0.3) { return K.between(a, b, (L) => { K.box(L, r * 1.3, r * 2, L / 2, -r * 0.6, 0, 'grey').lie(r, L, L / 2, -r * 0.6, 0, 'grey').box(L, 0.04, r * 2.4, L / 2, r * 0.72, 0, 'grey'); for (let x = 0; x <= L; x += 2.5) K.box(0.08, r * 2.4, r * 2.5, Math.min(L, x), -r * 1.6, 0, 'steelDark'); for (let x = 0.4; x < L; x += 0.5) K.box(0.05, 0.05, r * 2.6, x, r * 0.72, 0, 'zinc', F); gearbox(K, L + r * 1.2, -r * 1.1, 0, r * 1.6, r * 2, r * 1.8, { c: 'motor' }); motor(K, L + r * 3.6, 0, 0, r * 0.75, 'x', { dir: -1 }); }); }
/** Double flap valve in a meal pipe, with counterweight arms. */
export function flap(K, x, y, z, s) { K.box(s * 1.5, s * 1.5, s * 1.4, x, y, z, 'vessel').box(s * 1.75, s * 0.1, s * 1.7, x, y + s * 1.5, z, 'steelDark').box(s * 1.75, s * 0.1, s * 1.7, x, y - s * 0.1, z, 'steelDark').lie(s * 0.1, s * 2.1, x, y + s, z, 'polished', { axis: 'z' }).beam([x, y + s, z + s * 0.98], [x + s * 1.7, y + s * 0.7, z + s * 0.98], s * 0.12, 'steelDark').lie(s * 0.42, s * 0.24, x + s * 1.6, y + s * 0.7, z + s * 0.98, 'cast', { axis: 'z' }).box(s * 0.6, s * 0.7, 0.05, x - s * 0.1, y + s * 0.3, z + s * 0.73, 'grey'); return K; }
/** Air cannon: a small pressure vessel with a blast pipe pointing along ry. */
export function cannon(K, x, y, z, ry, s = 0.45) { return K.at(x, y, z, ry, () => { K.turn([[0, 0], [s * 0.7, s * 0.12], [s, s * 0.45], [s, s * 2.4], [s * 0.7, s * 2.75], [0, s * 2.85]], 0, 0, 0, 'red', { smooth: true, seg: 18 }).pipe([[0, s * 0.5, -s * 0.8], [0, s * 0.3, -s * 2.4]], s * 0.24, 'steel').band(s * 0.24, 0.07, 0.06, 0, s * 0.42, -s * 1.5, 'steelDark', { axis: 'z' }).rod([s * 0.9, s * 1.2, 0], [s * 1.6, s * 1.2, 0], 0.03, 'copper', F); }); }

/** Pulse-jet bag filter on legs: hoppers, ribs, inlet plenum, roof doors, pulse valves, discharge screw. */
export function bagHouse(K, x, z, w, h, d, o = {}) {
  const y0 = o.y0 ?? 5; const c = o.c === 'cladDark' ? 'cladDark' : 'casing'; const n = Math.max(1, Math.round(w / 3.6)); const p = w / n; const top = y0 + h;
  for (let i = 0; i <= n; i++) for (const j of [-1, 1]) { const X = x - w / 2 + i * p; K.sec([X, 0, z + (j * d) / 2], [X, y0 + 0.3, z + (j * d) / 2], 0.34, 'steelDark').box(0.8, 0.4, 0.8, X, 0, z + (j * d) / 2, 'concrete'); if (i < n) K.beam([X, i % 2 ? 0.5 : y0, z + (j * d) / 2], [X + p, i % 2 ? y0 : 0.5, z + (j * d) / 2], 0.12, 'steelDark'); }
  for (let i = 0; i < n; i++) { const X = x - w / 2 + (i + 0.5) * p; K.funnel(0.7, 0.7, p, d, y0 - 1.8, X, 1.9, z, c, { s: 'plate' }).box(0.95, 0.09, 0.95, X, 1.84, z, 'steelDark'); for (const s of [-1, 1]) K.beam([X - p * 0.33, y0 - 1, z + s * d * 0.36], [X + p * 0.33, y0 - 1, z + s * d * 0.36], 0.1, 'steelDark'); K.box(0.5, 0.6, 0.08, X, y0 - 1.6, z + d * 0.31, 'grey', { rx: -0.5 }); }
  screw(K, [x - w / 2, 1.45, z], [x + w / 2 - 0.4, 1.45, z], 0.3); airlock(K, x - w / 2 + 0.5, 0.15, z, 0.42);
  K.box(w, h, d, x, y0, z, c); const m = Math.max(3, Math.round(w / 1.05)); for (let i = 0; i <= m; i++) for (const s of [-1, 1]) K.sec([x - w / 2 + (i * w) / m, y0, z + s * (d / 2 + 0.06)], [x - w / 2 + (i * w) / m, top, z + s * (d / 2 + 0.06)], 0.13, c, { kind: 'c', s: 'paint' }); const q = Math.max(2, Math.round(d / 1.05)); for (let i = 0; i <= q; i++) for (const s of [-1, 1]) K.box(0.12, h, 0.1, x + s * (w / 2 + 0.05), y0, z - d / 2 + (i * d) / q, c, { s: 'paint' }); for (const f of [0.34, 0.68]) for (const s of [-1, 1]) K.box(w + 0.2, 0.12, 0.13, x, y0 + h * f, z + s * (d / 2 + 0.1), c, { s: 'paint' });
  // Clean-air side: roof, lift-off doors, pulse header and valves.
  K.box(w + 0.3, 0.12, d + 0.3, x, top, z, 'grey'); const [a, b] = [Math.max(1, Math.round((w - 1) / 1.5)), Math.max(1, Math.round((d - 1.4) / 1.5))]; for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const X = x - (w - 0.8) / 2 + ((i + 0.5) * (w - 0.8)) / a; const Z = z - (d - 1.6) / 2 + 0.2 + ((j + 0.5) * (d - 1.6)) / b; K.box(((w - 0.8) / a) * 0.88, 0.16, ((d - 1.6) / b) * 0.88, X, top + 0.12, Z, c, { s: 'paint' }).rod([X - 0.2, top + 0.36, Z], [X + 0.2, top + 0.36, Z], 0.02, 'zinc', F); }
  K.lie(0.17, w - 0.6, x, top + 0.42, z - d / 2 + 0.36, 'motor'); for (let i = 0; i < w * 2 - 2; i++) K.cyl(0.09, 0.09, 0.14, x - w / 2 + 0.7 + i * 0.5, top + 0.62, z - d / 2 + 0.36, 'cast', { ...F, seg: 10 }).rod([x - w / 2 + 0.7 + i * 0.5, top + 0.6, z - d / 2 + 0.36], [x - w / 2 + 0.7 + i * 0.5, top + 0.1, z - d / 2 + 0.62], 0.04, 'grey', F);
  railRect(K, w + 0.3, d + 0.3, x, top + 0.12, z); ladder(K, x + w / 2 + 0.12, 0.2, top + 0.1, z + d * 0.2, HP);
  if (o.inlet !== false) K.funnel(w * 0.9, 0.3, w * 0.9, 1.5, h * 0.5, x, y0 + 0.2, z + d / 2 + 0.85, c, { s: 'plate', oz: -0.6 }).box(w * 0.92, 0.1, 1.7, x, y0 + 0.2 + h * 0.5, z + d / 2 + 0.85, 'steelDark'); if (o.tag) K.sign(o.tag, Math.min(w * 0.5, 4), 0.6, x, top - 1.1, z + d / 2 + 0.2); return K;
}

/** Bucket elevator: flanged casing, boot, head with drive and service deck. */
export function elevator(K, x, z, h, w = 1.3, d = 0.85) {
  K.box(w, h - 1.6, d, x, 1.6, z, 'casing').box(w + 0.7, 1.7, d + 0.2, x, 0.2, z, 'grey').box(w + 0.9, 0.25, d + 0.7, x, 0, z, 'concrete'); for (let y = 1.6; y < h; y += 2.4) K.box(w + 0.18, 0.1, d + 0.18, x, y, z, 'steelDark'); K.box(0.7, 0.9, 0.06, x, 2.2, z + d / 2 + 0.03, 'grey').box(0.5, 0.5, 0.06, x, 0.7, z + d / 2 + 0.14, 'steelDark'); K.box(w + 0.8, 1.5, d + 0.3, x, h, z, 'grey').lie((w + 0.8) / 2, d + 0.3, x, h + 1.5, z, 'grey', { axis: 'z', seg: 28 });
  deck(K, w + 3.4, d + 3, x + 0.4, h - 0.1, z - 0.3, ''); gearbox(K, x - 0.2, h + 0.35, z - d / 2 - 0.75, 1, 1, 0.8, { c: 'motor' }); motor(K, x + 1.5, h + 0.85, z - d / 2 - 0.75, 0.42, 'x', { dir: -1 }); ladder(K, x + w / 2 + 0.05, 0.3, h - 0.1, z, HP); return K;
}
/** Gas duct: plate pipe with stiffener rings, a bellows and, on request, trestle legs. */
export function duct(K, pts, r, c = 'duct', o = {}) {
  K.pipe(pts, r, c, { bend: o.bend ?? r * 2.2, caps: o.caps, s: o.s }); const P = route(pts, o.bend ?? r * 2.2); let next = o.first ?? 1.2; let run = 0; const step = o.step || Math.max(2, r * 1.6); let bel = o.bellows === false;
  for (let i = 1; i < P.length; i++) { const L = P[i].distanceTo(P[i - 1]); while (next < run + L) { const u = (next - run) / L; const p = P[i - 1].clone().lerp(P[i], u); const q = P[i]; const straight = L > step * 0.8; const joint = !bel && straight && L > r * 6; bel = bel || joint; if (straight || next % (step * 2) < step) K.between([p.x, p.y, p.z], [q.x, q.y, q.z], () => { K.band(r, r * 0.07 + 0.05, 0.05, 0, 0, 0, 'steelDark', { axis: 'x' }); if (joint) K.with({ s: 'paint' }, () => { for (let k = 0; k < 4; k++) K.band(r, r * 0.12, 0.09, 0.3 + k * 0.2, 0, 0, 'cast', { axis: 'x' }); }); }); next += step; } run += L; }
  if (o.legs) for (const [x, y, z] of o.legs) { const t = y - r; for (const s of [-1, 1]) K.sec([x + s * (r * 0.8 + 0.4), 0, z], [x + s * r * 0.75, t + r * 0.3, z], 0.36, 'steelDark').box(0.9, 0.5, 0.9, x + s * (r * 0.8 + 0.4), 0, z, 'concrete'); for (let y1 = 1; y1 < t - 2; y1 += 5) { const y2 = Math.min(t, y1 + 5); K.beam([x - r * 0.8 - 0.3, y1, z], [x + r * 0.78, y2, z], 0.13, 'steelDark').beam([x - r * 0.76, y2, z], [x + r * 0.76, y2, z], 0.16, 'steelDark'); } K.box(r * 2, 0.3, 0.5, x, t - 0.2, z, 'steelDark'); } return K;
}
/** Gate valve with handwheel in a pipe of radius r running along `axis`. */
export function valve(K, x, y, z, r, axis = 'x', c = 'motor') { K.ball(r * 1.35, x, y, z, c, { seg: 14 }); for (const s of [-1, 1]) K.band(r, r * 0.6, r * 0.3, x + (axis === 'x' ? s * r * 1.6 : 0), y, z + (axis === 'z' ? s * r * 1.6 : 0), c, { axis }); K.cyl(r * 0.5, r * 0.8, r * 1.6, x, y + r * 0.8, z, c).band(r * 0.8, r * 0.3, r * 0.2, x, y + r * 1.5, z, c).cyl(r * 0.16, r * 0.16, r * 1.7, x, y + r * 2.2, z, 'polished').band(r * 1.1, r * 0.16, r * 0.16, x, y + r * 3.7, z, 'red').box(r * 2.2, r * 0.12, r * 0.14, x, y + r * 3.65, z, 'red'); return K; }
/** Upright pressure vessel with dished ends, manhole and nozzles. */
export function vessel(K, x, y, z, r, h, c = 'white', o = {}) { const e = r * 0.42; const pr = [[0, -e]]; for (let i = 1; i <= 5; i++) { const a = (i / 5) * HP; pr.push([Math.sin(a) * r, -Math.cos(a) * e]); } for (let i = 0; i <= 5; i++) { const a = (i / 5) * HP; pr.push([Math.max(0, Math.cos(a) * r), h + Math.sin(a) * e]); } K.turn(pr, x, y, z, c, { smooth: true }); K.band(r, 0.012, 0.05, x, y + 0.05, z, c).band(r, 0.012, 0.05, x, y + h - 0.05, z, c); if (o.legs !== false) for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.785; K.sec([x + Math.cos(a) * r * 0.92, 0.1, z + Math.sin(a) * r * 0.92], [x + Math.cos(a) * r * 0.92, y + h * 0.16, z + Math.sin(a) * r * 0.92], 0.16, 'steelDark', { kind: 'l' }); } K.lie(r * 0.3, r * 0.3, x, y + h * 0.3, z + r * 1.05, c, { axis: 'z' }).band(r * 0.3, 0.05, 0.07, x, y + h * 0.3, z + r * 1.18, 'steelDark', { axis: 'z' }); bolts(K, 10, r * 0.35, x, y + h * 0.3, z + r * 1.23, 'z', 0.02); K.cyl(0.07, 0.07, 0.4, x, y + h + e - 0.05, z, 'steelDark'); return K; }
/** Local control panel on a stand. */
export function panel(K, x, y, z, ry = 0, w = 0.8, h = 1.2) { return K.at(x, y, z, ry, () => { for (const s of [-1, 1]) K.sec([s * w * 0.4, 0, -0.1], [s * w * 0.4, 0.7 + h, -0.1], 0.08, 'steelDark', { kind: 'c' }); K.box(w, h, 0.3, 0, 0.7, 0.05, 'grey', { bev: 0.02 }).box(w + 0.1, 0.05, 0.45, 0, 0.7 + h, 0.05, 'grey'); K.with(F, () => { K.box(w * 0.5, h * 0.22, 0.01, 0, 0.7 + h * 0.66, 0.205, [196, 0.5, 0.35], { m: 'glow', k: 0.8 }); for (let i = 0; i < 4; i++) K.lie(0.025, 0.04, -w * 0.3 + i * w * 0.2, 0.7 + h * 0.48, 0.21, ['red', 'green', 'guard', 'black'][i], { axis: 'z', seg: 10 }); K.box(0.02, 0.14, 0.04, w * 0.42, 0.7 + h * 0.4, 0.21, 'black'); }); }); }
/** Field transmitter on a pipe stand. */
export function sensor(K, x, y, z, h = 1.3) { return K.with(F, () => { K.rod([x, y, z], [x, y + h, z], 0.03, 'zinc').lie(0.09, 0.2, x, y + h, z, 'motor', { axis: 'z', seg: 14 }).lie(0.1, 0.03, x, y + h, z + 0.11, 'zinc', { axis: 'z', seg: 14 }).cyl(0.05, 0.05, 0.14, x, y + h - 0.2, z, 'steel').box(0.18, 0.01, 0.18, x, y, z, 'steelDark'); }); }
/** Ladder-type cable tray with cables. */
export function tray(K, pts, w = 0.5) { for (let i = 0; i < pts.length - 1; i++) K.between(pts[i], pts[i + 1], (L) => { for (const s of [-1, 1]) K.box(L, 0.1, 0.025, L / 2, 0, (s * w) / 2, 'zinc'); K.with(F, () => { for (let x = 0.15; x < L; x += 0.35) K.box(0.04, 0.02, w, x, 0.01, 0, 'zinc'); }); for (let k = 0; k < 4; k++) K.rod([0, 0.06, -w * 0.34 + k * w * 0.2], [L, 0.06, -w * 0.34 + k * w * 0.2], 0.03, k % 3 ? 'black' : 'cast', { seg: 5 }); }); return K; }
/** Working light on a bracket. */
export const lamp = (K, x, y, z, ry = 0) => K.at(x, y, z, ry, () => { K.rod([0, 0, 0], [0, 0.1, 0.4], 0.02, 'zinc', F).box(0.34, 0.2, 0.12, 0, 0, 0.45, 'black', { rx: 0.5 }).box(0.28, 0.14, 0.02, 0, 0.01, 0.53, [40, 0.6, 0.78], { m: 'glow', k: 1.5, rx: 0.5 }); });

/** Belt conveyor between two points: truss, troughed belt on idlers, walkway, roof. `load` = { c, m } material on the belt. */
export function conveyor(K, a, b, o = {}) {
  const w = o.w || 1.2; const H = 2.5; const sd = w / 2 + 0.35; const wk = 0.85;
  return K.between(a, b, (L) => {
    const n = Math.max(1, Math.round(L / 3)); const st = L / n; for (const s of [-1, 1]) { const z = s > 0 ? sd + wk : -sd; K.sec([0, -0.75, z], [L, -0.75, z], 0.2, 'steelDark', { kind: 'c' }).sec([0, H - 0.75, z], [L, H - 0.75, z], 0.14, 'steelDark', { kind: 'l' }); for (let i = 0; i <= n; i++) { K.beam([i * st, -0.75, z], [i * st, H - 0.75, z], 0.1, 'steelDark'); if (i < n) K.beam([i * st, i % 2 ? H - 0.75 : -0.75, z], [(i + 1) * st, i % 2 ? -0.75 : H - 0.75, z], 0.07, 'steelDark'); } }
    for (let i = 0; i <= n; i++) K.sec([i * st, -0.78, -sd], [i * st, -0.78, sd + wk], 0.16, 'steelDark').beam([i * st, H - 0.72, -sd], [i * st, H - 0.72, sd + wk], 0.08, 'steelDark');
    // Troughed belt, its return run, and the load.
    const t = w * 0.2; const tw = w * 0.34; const sec = [[-t - tw * 0.82, tw * 0.57], [-t, 0], [t, 0], [t + tw * 0.82, tw * 0.57]]; K.sheet(sec, L, 0, 0, 0, 'rubber', {}).box(L, 0.025, w * 0.9, L / 2, -0.55, 0, 'rubber'); if (o.load) K.sheet([[-w * 0.36, 0.13 * w], [-w * 0.2, 0.25 * w], [0, 0.31 * w], [w * 0.2, 0.25 * w], [w * 0.36, 0.13 * w]], L, 0, 0, 0, o.load.c, { m: o.load.m });
    for (const s of [-1, 1]) K.sec([0, -0.2, s * (w / 2 + 0.12)], [L, -0.2, s * (w / 2 + 0.12)], 0.14, 'grey', { kind: 'c' });
    K.with(F, () => { for (let x = 0.6; x < L; x += 1.2) { K.lie(0.07, t * 2, x, -0.09, 0, 'cast', { axis: 'z', seg: 10 }); for (const s of [-1, 1]) K.at(x, 0.12, s * (t + tw * 0.42), 0, () => K.lie(0.07, tw, 0, 0, 0, 'cast', { axis: 'z', seg: 10 }), -s * 0.61).beam([x, -0.2, s * (w / 2 + 0.1)], [x, 0.36, s * (w / 2 + 0.1)], 0.05, 'zinc'); K.box(0.07, 0.05, w + 0.2, x, -0.24, 0, 'zinc'); } for (let x = 1.6; x < L; x += 3) K.lie(0.07, w, x, -0.66, 0, 'cast', { axis: 'z', seg: 10 }); for (let x = 0; x < L; x += 2.4) K.rod([x, 0.34, sd - 0.05], [Math.min(L, x + 2.4), 0.34, sd - 0.05], 0.01, 'red', { seg: 4 }); });
    K.box(L, 0.04, wk, L / 2, -0.62, sd + wk / 2, 'grating', { m: 'grate' }); rail(K, [[0, -0.6, sd + wk - 0.05], [L, -0.6, sd + wk - 0.05]]); K.box(L, 0.05, w + wk + 1.1, L / 2, H - 0.66, wk / 2, 'roof', { rx: 0.05 }).box(L, 0.6, 0.04, L / 2, H - 1.35, -sd - 0.06, 'clad'); tray(K, [[0, 0.7, sd + wk + 0.14], [L, 0.7, sd + wk + 0.14]], 0.28);
  });
}
/** Trestle under a conveyor at a point; `across` is the horizontal direction of its width. */
export function trestle(K, p, across, w = 2.6) { const [x, y, z] = p; const [ax, az] = across; const t = y - 0.95; if (t < 1.5) return K; const f = 1 + t * 0.035; const A = (s, u) => [x + ax * s * (w / 2) * (f + (1 - f) * u), t * u, z + az * s * (w / 2) * (f + (1 - f) * u)]; for (const s of [-1, 1]) K.sec(A(s, 0), A(s, 1), 0.34, 'steelDark').box(1, 0.5, 1, A(s, 0)[0], 0, A(s, 0)[2], 'concrete'); const n = Math.max(1, Math.round(t / 4)); for (let i = 0; i < n; i++) K.beam(A(-1, i / n), A(1, (i + 1) / n), 0.12, 'steelDark').beam(A(1, i / n), A(-1, (i + 1) / n), 0.12, 'steelDark').beam(A(-1, (i + 1) / n), A(1, (i + 1) / n), 0.16, 'steelDark'); return K; }
/** Transfer tower: a clad house on steel legs where one belt drops to the next. */
export function transfer(K, x, y, z, s = 5) { const b = Math.max(0, y - 3); const h = 6.4; frame(K, s, b + 0.4, s, x, z, b > 4 ? [b] : [], { s: 0.32, nx: 1, nz: 1, deck: false }); K.box(s + 0.3, h, s + 0.3, x, b, z, 'clad').box(s + 0.8, 0.14, s + 0.8, x, b + h, z, 'roof', { rz: 0.03 }).box(s + 0.4, 0.2, s + 0.4, x, b - 0.1, z, 'steelDark'); for (const q of [-1, 1]) K.box(1.5, 1, 0.06, x + q * 1.1, b + 3.6, z + s / 2 + 0.18, 'glass', { m: 'glass' }).box(1.6, 0.06, 0.1, x + q * 1.1, b + 3.54, z + s / 2 + 0.18, 'steelDark'); K.box(0.95, 2.1, 0.08, x - s * 0.3, b, z + s / 2 + 0.18, 'grey'); if (b > 1) { deck(K, s + 0.4, 1.3, x, b, z + s / 2 + 0.8, 'n'); stair(K, [x + s / 2 + b * 1.05, 0, z + s / 2 + 0.8], [x + s / 2, b, z + s / 2 + 0.8]); } lamp(K, x + s * 0.3, b + 2.8, z + s / 2 + 0.16); return K; }

/** Cyclone: barrel with volute inlet, cone, roof and gas outlet. (x, y, z) is the foot of the barrel. */
export function cyclone(K, x, y, z, r, o = {}) {
  const c = o.c || 'vessel'; const hb = r * 1.35; const hc = r * 1.75; const f = o.face ?? 0;
  K.turn([[r * 0.24, -hc], [r, 0], [r, hb]], x, y, z, c, { seg: 48 }).cyl(r * 1.05, r * 1.05, 0.18, x, y + hb, z, 'steelDark', { seg: 48 }).turn([[r * 1.0, 0], [r * 0.56, r * 0.12], [r * 0.56, r * 0.72]], x, y + hb + 0.15, z, c, { seg: 40 });
  // Volute: the inlet wraps three quarters of the way round, closing in on the barrel.
  const v = []; for (let i = 0; i <= 26; i++) { const a = f + (i / 26) * 4.3; const q = r * (1.42 - 0.41 * (i / 26)); v.push([Math.cos(a) * q, Math.sin(a) * q]); } for (let i = 26; i >= 0; i--) { const a = f + (i / 26) * 4.3; v.push([Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9]); } K.ext(v, r * 0.86, x, y + hb - r * 0.45, z, 'y', c); K.ext(v.map(([p, q]) => [p * 1.02, q * 1.02]), 0.09, x, y + hb - r * 0.03, z, 'y', 'steelDark').ext(v.map(([p, q]) => [p * 1.02, q * 1.02]), 0.09, x, y + hb - r * 0.88, z, 'y', 'steelDark');
  for (const u of [0.02, 0.5]) K.band(r, 0.13, 0.09, x, y + hb * u, z, 'steelDark'); for (const u of [0.35, 0.7]) K.band(r * (1 - 0.76 * u), 0.11, 0.08, x, y - hc * u, z, 'steelDark'); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; K.box(r * 0.42, r * 0.09, 0.06, x + Math.cos(a) * r * 0.8, y + hb + 0.17, z + Math.sin(a) * r * 0.8, 'steelDark', { ry: -a }); }
  flange(K, r * 0.56, x, y + hb + r * 0.84, z); flange(K, r * 0.24, x, y - hc, z); for (const a of [f + 5, f + 5.8]) K.box(r * 0.34, r * 0.42, 0.14, x + Math.cos(a) * r * 1.02, y + r * 0.3, z + Math.sin(a) * r * 1.02, 'grey', { ry: HP - a }); K.with(F, () => { for (let i = 0; i < 3; i++) { const a = f + 4.7 + i * 0.7; K.rod([x + Math.cos(a) * r, y - r * 0.16, z + Math.sin(a) * r], [x + Math.cos(a) * r * 1.3, y - r * 0.1, z + Math.sin(a) * r * 1.3], 0.04, 'zinc').cyl(0.09, 0.09, 0.14, x + Math.cos(a) * r * 1.3, y - r * 0.12, z + Math.sin(a) * r * 1.3, 'motor'); } }); return K;
}

/** A lorry that stands still. load: 'tip' tipper, 'bulk' cement bulker, 'bag' sheeted load of bags, null empty. Nose towards dir·x. */
export { parked as lorry } from './lorry';
/** Round service platform between radii r1 and r2, with rail. `from`, `arc` leave a gap. */
export function ringDeck(K, r1, r2, x, y, z, o = {}) {
  const from = o.from || 0; const arc = o.arc || TAU; K.turn([[r2, -0.045], [r2, 0], [r1, 0], [r1, -0.045]], x, y, z, 'grating', { m: 'grate', from, arc }).turn([[r2 - 0.02, -0.2], [r2 + 0.02, -0.2], [r2 + 0.02, 0.1], [r2 - 0.02, 0.1]], x, y, z, 'steelDark', { from, arc });
  const n = Math.max(8, Math.round((arc * r2) / 1.5)); const at = (i, r, h) => { const a = from + (arc * i) / n; return [x + Math.sin(a) * r, y + h, z + Math.cos(a) * r]; }; for (let i = 0; i <= n; i++) { if (i < n || arc < TAU) K.rod(at(i, r2 - 0.05, 0), at(i, r2 - 0.05, 1.1), 0.03, 'rail', { seg: 5 }); if (i % 2 === 0) K.beam(at(i, r2, -0.12), at(i, r1, -0.6), 0.1, 'steelDark'); if (i < n) for (const [h, q] of [[1.1, 0.032], [0.58, 0.024]]) K.rod(at(i, r2 - 0.05, h), at(i + 1, r2 - 0.05, h), q, 'rail', { seg: 5 }); } return K;
}
/** Spur gear or girth gear as a ring, made in two halves like the real one. Axis 'x'. */
export function gear(K, r, r1, w, teeth, h, c, o = {}) {
  const half = Math.floor(teeth / 2); for (const q of [0, 1]) { const p = []; for (let i = 0; i < half; i++) for (const [k, e] of [[0, r - h], [0.12, r - h], [0.3, r], [0.62, r], [0.8, r - h]]) { const a = q * Math.PI + ((i + k) / half) * Math.PI; p.push([Math.cos(a) * e, Math.sin(a) * e]); } p.push([Math.cos((q + 1) * Math.PI) * (r - h), Math.sin((q + 1) * Math.PI) * (r - h)]); for (let i = 30; i >= 0; i--) { const a = q * Math.PI + (i / 30) * Math.PI; p.push([Math.cos(a) * r1, Math.sin(a) * r1]); } K.ext(p, w, o.x || 0, 0, 0, 'x', c, o); } return K;
}
