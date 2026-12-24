// Gudipadu's own machines. Shapes and heights were read off Sagar's drone film
// of the plant and public satellite imagery: the concrete preheater tower with
// its forked down-comer, the stack strapped to the tower, the tan blending silo
// under a steel head frame, the red-brown raw-mill structure, the clinker dome.
// What cannot be seen from outside is typical for a 3,000 t/day line.
// Same conventions as pyro.js: origin at the centre on the ground, +x east.
import { colorOf } from './materials';
import { preheater, cooler } from './pyro';
import { ballmill, glazing, packer, shed, silo, stock, vrm } from './machines';
import { block, boilerHouse, ccr, turbineSet } from './utilities';
import { bagHouse, cyclone, deck, duct, fan, flange, frame, ladder, lamp, motor, panel, rail, railRect, ringDeck, screw, sensor, stairTower, tray } from './parts';

const TAU = Math.PI * 2; const HP = Math.PI / 2;
/** Floors of the preheater tower. The first carries the kiln's feed end. */
export const LEVELS = [10.4, 23.3, 36.2, 49.2, 62.1, 75.1, 88];
export const TOWER = { fx: -17, f: 0.76 };

/** Concrete portal frame: corner columns, a deep beam at every floor. */
function rccFrame(K, w, d, x, z, ys, o = {}) {
  const c = o.c || 'rcc'; const [cw, cd] = o.col || [2.2, 2.8]; const bh = o.beam || 1.9; const top = ys[ys.length - 1]; const nx = o.nx || 1; const nz = o.nz || 1;
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) if (i === 0 || j === 0 || i === nx || j === nz) { const X = x + (i / nx - 0.5) * (w - cw); const Z = z + (j / nz - 0.5) * (d - cd); K.box(cw, top, cd, X, 0, Z, c, { bev: 0.06 }).box(cw + 1.4, 0.9, cd + 1.4, X, 0, Z, 'concreteDark', { bev: 0.05 }); }
  for (const y of ys) { for (const s of [-1, 1]) K.box(w - cw * 1.2, bh, cw * 0.5, x, y - bh, z + s * (d / 2 - cw * 0.28), c, { bev: 0.04 }).box(cw * 0.5, bh, d - cd * 1.2, x + s * (w / 2 - cw * 0.28), y - bh, z, c, { bev: 0.04 }); } return K;
}

/* ── Preheater tower ────────────────────────────────────────────────────── */
export function gdpTower(K, eq) {
  const { h, w, kf, xk } = eq.dims; const L = LEVELS; const Y = (i) => (i ? L[6 - i] + 5 : L[6] + 3.6); const X = (i) => (i % 2 ? -4.1 : -0.1);
  const tower = () => {
    K.part('body').box(w + 7, 0.5, w + 7, 0, 0, 0, 'concreteDark'); rccFrame(K, w, w, 0, 0, L);
    /* Floors leave a well for the stair along the north side. */
    for (const y of L) { deck(K, w - 0.6, 12.3, 0, y, 2.1, 'n'); deck(K, 6, 4.4, -5.6, y, -6.25, 's', { rail: false }); deck(K, 4, 4.4, 6.6, y, -6.25, 's', { rail: false }); rail(K, [[-8.5, y, -8.6], [8.5, y, -8.6]]); for (const x of [-6, 5.2]) { lamp(K, x, y - 2.2, 8.9); lamp(K, x, y - 2.2, -8.9, Math.PI); } }
    stairTower(K, 1.05, -6.2, 7, L); for (let i = 1; i < 7; i++) K.sec([-6.4, L[i] - 0.4, 0], [6.4, L[i] - 0.4, 0], 0.7, 'teal').sec([0.8, L[i] - 0.4, -4], [0.8, L[i] - 0.4, 7.4], 0.6, 'teal');
    /* Steel head frame over the concrete, for the twin top cyclones. */
    frame(K, w - 1, 12.4, w - 1, 0, 0, [L[6] + 6.2, L[6] + 12.4], { y0: L[6], c: 'teal', s: 0.36, nx: 3, nz: 3 }); K.box(5.4, 4, 6.4, 4.6, h + 12.4, 3.4, 'cladDark').box(6.2, 0.16, 7.2, 4.6, h + 16.4, 3.4, 'steelDark', { rz: 0.06 }).box(2.6, 3.2, 2.4, 0.6, h + 12.4, 6.2, 'steelDark'); K.pipe([[3, h + 16.4, 5.6], [3, h + 19.4, 5.6], [-1.4, h + 17.4, 6.4], [-1.4, h + 13, 6.4]], 0.24, 'frameRed', { bend: 0.7 }); K.box(1.7, 2.3, 1.7, 8.2, h + 0.1, -8, 'guard', { bev: 0.05 }); K.sec([5, h + 10.6, -8.4], [5, h + 10.6, -12.2], 0.4, 'guard', { caps: true });
    for (const x of [-7, -3.4]) K.rod([x, h + 12.4, -7.6], [x, h + 17.6, -7.6], 0.06, 'zinc'); K.box(0.4, 0.5, 0.4, -7, h + 17.4, -7.6, 'red', { m: 'glow', k: 0.9 });
    /* Kiln-feed elevator up the south face, with its slide to the top stage; service mains. */
    K.at(2.6, 0, w / 2 + 1.5, 0, () => { K.box(1.7, h + 9, 1.1, 0, 1.6, 0, 'teal').box(2.6, 1.7, 1.5, 0, 0.2, 0, 'steelDark').box(2.8, 2, 1.7, 0, h + 10.4, 0, 'steelDark').lie(1.4, 1.7, 0, h + 12.4, 0, 'steelDark', { axis: 'z', seg: 28 }); for (let y = 3; y < h + 10; y += 2.4) K.box(1.9, 0.12, 1.3, 0, y, 0, 'steelDark'); for (const y of L) for (const s of [-0.8, 0.8]) K.sec([s, y - 0.8, -0.5], [s, y - 0.8, -1.6], 0.24, 'teal'); motor(K, 2.2, h + 11.3, 0, 0.42, 'x', { dir: -1 }); }); K.beam([2, h + 11.6, w / 2 + 0.9], [-0.1, h + 8, 3.1], 0.7, 'casing');
    tray(K, [[w / 2 + 0.5, 1, -4], [w / 2 + 0.5, h, -4]], 0.7); for (const [z, c] of [[-5.4, 'motor'], [-5.9, 'pump'], [-6.4, 'zinc']]) K.rod([w / 2 + 0.4, 0.5, z], [w / 2 + 0.4, h, z], 0.09, c); K.sign('PREHEATER', 6, 1, 0, L[1] - 1.45, w / 2 + 0.06, { bg: 'motor' });
  };
  /* Two goosenecks off the top cyclones join in a Y on the west face; one down-comer runs to the fan. */
  const outlet = (Q, { fx, f, rt, yt }) => {
    const x = -10.5; for (const s of [-1, 1]) duct(K, [[X(0), yt, s * 3.1], [X(0), h + 14, s * 3.1], [x, h + 14, s * 3.1], [x, h - 1, s * 2.9], [x, h - 8.4, s * 0.55]], rt * 0.55, 'duct', { bend: 2.6, step: 2.6, bellows: false });
    K.turn([[1.42, h - 12.4], [1.42, h - 9.4], [1.9, h - 7.6]], x, 0, 0, 'duct', { seg: 40 }); duct(K, [[x, h - 9.6, 0], [x, 22, 0], [fx, 14.5, -2], [fx, 12, -6.4 * f - 2], [fx, 5.4 * f, -6.4 * f - 2], [fx, 5.4 * f, -2.6 * f]], 1.4, 'duct', { bend: 3, step: 4.3 });
    for (const y of L.slice(1, 6)) { K.band(1.4, 0.34, 0.5, x, y - 0.6, 0, 'steelDark').box(2.2, 0.7, 4.4, x + 0.6, y - 1.1, 0, 'steelDark'); for (const s of [-1, 1]) K.sec([x, y - 0.7, s * 1.7], [-w / 2 + 0.6, y - 0.7, s * 1.7], 0.4, 'steelDark'); }
  };
  const api = preheater(K, eq, { tower, outlet, kf, xk, f: TOWER.f, fx: TOWER.fx, d: w, r: 2.7, Y, X, tops: [-3.1, 3.1], cx: 5, top: 47, topY: h + 20 });
  return { ...api, view: { dir: [0.62, 0.24, 1], fit: 58 }, cutZ: 0 };
}

/* ── Stack ──────────────────────────────────────────────────────────────── */
export function gdpStack(K, eq) {
  const { h } = eq.dims; const r = 1.9; K.part('body').cyl(3.6, 3.8, 0.8, 0, 0, 0, 'concrete', { seg: 44 }); const p = []; for (let i = 0; i <= 36; i++) p.push([r, 0.8 + ((h - 0.8) * i) / 36]); K.turn([...p, [r - 0.12, h], [r - 0.12, h - 4]], 0, 0, 0, 'jacket', { seg: 56 }); for (let y = 4; y < h; y += 4.3) K.band(r, 0.09, 0.1, 0, y, 0, 'zinc', { seg: 48 });
  // Strapped to the tower at each floor, with a platform; wind skirts near the top.
  LEVELS.forEach((y, i) => { K.band(r, 0.4, 0.7, 0, y - 0.7, 0, 'frameRed', { seg: 40 }); ringDeck(K, r + 0.1, r + 1.5, 0, y, 0); K.sec([1.2, y - 0.6, -1.4], [3.2, y - 0.6, -2.4], 0.4, 'frameRed').sec([1.8, y - 0.6, 0], [3.2, y - 0.6, -0.4], 0.4, 'frameRed'); const a = i % 2 ? 2.3 : 2.9; const y0 = i ? LEVELS[i - 1] : 0.8; K.at(0, 0, 0, a, () => ladder(K, 0, y0, y, r + 0.12)); }); for (let i = 0; i < 4; i++) K.turn([[r + 0.7, 0], [r + 0.02, 2.4]], 0, h - 21 + i * 2.7, 0, 'jacket', { seg: 48 });
  duct(K, [[0, 6.4, 0], [-4.8, 6.4, 1.2]], 1.25, 'jacket', { bellows: false }); flange(K, 1.25, -4.9, 6.4, 1.2, 'x');
  K.part('cems', [-8, 0, 8]); const yp = LEVELS[2]; for (const a of [-0.9, -0.2, 0.5]) K.at(0, yp + 1.2, 0, a, () => { K.lie(0.16, 0.8, 0, 0, r + 0.35, 'steel', { axis: 'z' }).box(0.5, 0.7, 0.4, 0, -0.35, r + 0.9, 'white', { bev: 0.03 }); }); K.pipe([[-1.2, yp + 0.8, r + 0.6], [-1.2, yp - 1, r + 0.25], [-1.2, 4.6, r + 0.25], [-2.4, 3.4, r + 2.4]], 0.06, 'black', { bend: 0.6 });
  K.box(4.4, 0.3, 3.2, -3.4, 0, r + 4, 'concrete').box(4, 2.9, 2.8, -3.4, 0.3, r + 4, 'white', { s: 'panel' }).box(4.3, 0.14, 3.1, -3.4, 3.2, r + 4, 'grey').box(0.95, 2.1, 0.07, -4.6, 0.35, r + 5.42, 'motor').box(1.2, 0.8, 0.06, -2.7, 1.5, r + 5.42, 'glass', { r: 0.05, mt: 0.5 }); K.sign('CEMS', 1.2, 0.36, -2.7, 2.6, r + 5.44, { bg: 'motor' }); lamp(K, -3.4, 3, r + 5.4);
  return { top: h, view: { dir: [-0.45, 0.24, 1], fit: h * 0.56 }, anchors: { cems: [-3.4, 4.6, r + 5] }, plume: [[0, h + 1, 0, 0.9]] };
}

/* ── Raw mill in its red-brown structure ────────────────────────────────── */
export function gdpRawmill(K, eq) {
  const c = 'frameRed'; const api = vrm(K, eq, { bare: 1 }); const W = 23; const D = 31; const s = eq.dims.r / 5.2; const yT = 6.2 * s;
  K.part('body').box(W + 3, 0.5, D + 3, 0, 0, 0, 'concreteDark'); frame(K, W, 27, D, 0, 0, [9.2, 17.6, 26.4], { c, s: 0.55, nx: 3, nz: 4, deck: false });
  // Floors go round the mill, not through it.
  for (const y of [9.2, 17.6]) { const e = (W - 11) / 2; const n = (D - 12) / 2; deck(K, W, n, 0, y, -D / 2 + n / 2, 's'); deck(K, W, n, 0, y, D / 2 - n / 2, 'n'); for (const s of [-1, 1]) deck(K, e, 12, s * (W / 2 - e / 2), y, 0, 'ns'); } deck(K, W, D, 0, 26.4, 0); K.box(W * 0.62, 0.14, 11, -W * 0.18, 30.6, D * 0.2, 'rustRoof', { rz: 0.08 }); for (const x of [-10.6, 2.8]) for (const z of [1.4, 11.2]) K.sec([x, 26.4, z], [x, 30.6, z], 0.34, c); stairTower(K, -W / 2 - 1.8, -4, 5, [9.2, 17.6, 26.4]);
  K.box(6.4, 7, 5.4, -7.6, 26.4, 9, 'brownClad').box(7, 0.14, 6, -7.6, 33.4, 9, 'rustRoof', { rz: 0.05 });
  /* Product cyclones along the north side: gas goes up in looped ducts and back into one collecting main. */
  const zc = -D / 2 + 4.6; const xs = [-8.4, -2.9, 2.6, 8.1]; duct(K, [[0, yT + 18.4 * s, 0], [0, 24.5, 0], [0, 24.5, zc + 5.4]], 1.5, 'jacket', { bend: 2.2, bellows: false }); K.lie(1.15, 19, 0, 24.5, zc + 5.4, 'jacket', { seg: 36 });
  for (const x of xs) { cyclone(K, x, 21.8, zc, 1.75, { c: 'jacket', face: HP }); duct(K, [[x + 1.6, 24.5, zc + 5], [x + 1.6, 24.2, zc + 1.6]], 0.75, 'jacket', { bellows: false }); duct(K, [[x, 25, zc], [x, 34.6, zc], [x, 34.6, zc + 5.2], [x, 30.4, zc + 5.2]], 0.92, 'jacket', { bend: 2.5, step: 2 }); K.box(0.9, 6, 0.7, x, 15.4, zc, 'casing'); } K.lie(1.45, 21, 0.6, 29.6, zc + 5.2, 'jacket', { seg: 40 }); for (const x of [-9, -3, 3, 9]) { K.band(1.45, 0.16, 0.2, x, 29.6, zc + 5.2, 'steelDark', { axis: 'x' }); K.sec([x, 26.4, zc + 5.2], [x, 28.2, zc + 5.2], 0.5, c); } screw(K, [-9.4, 15, zc], [9.4, 15, zc], 0.36);
  K.sign('RAW MILL', 5, 0.9, 0, 8.05, D / 2 + 0.34, { bg: 'motor' }); lamp(K, -8, 8, D / 2 + 0.3); lamp(K, 8, 8, D / 2 + 0.3);
  return { ...api, top: 36, view: { dir: [0.5, 0.34, 1], fit: 20 } };
}

/* ── Kiln and raw-mill bag house ────────────────────────────────────────── */
export function gdpBags(K, eq) {
  const { w, d, h } = eq.dims; const n = 8; const p = w / n; const y0 = 7.4; const yb = h - 6; const X = (i) => -w / 2 + (i + 0.5) * p;
  K.part('body').box(w + 4, 0.4, d + 4, 0, 0, 0, 'concreteDark'); for (let i = 0; i <= n; i++) for (const s of [-1, 1]) K.box(0.8, y0, 0.9, -w / 2 + i * p, 0, s * (d / 2 - 0.4), 'rcc', { bev: 0.04 }); for (const s of [-1, 1]) K.box(w + 0.8, 1, 0.8, 0, y0 - 1, s * (d / 2 - 0.4), 'rcc', { bev: 0.04 });
  for (let i = 0; i < n; i++) K.funnel(0.8, 0.8, p * 0.96, d - 1.8, y0 - 2.6, X(i), 1.8, 0, 'casing', { s: 'plate' }).box(1, 0.12, 1, X(i), 1.74, 0, 'steelDark'); screw(K, [-w / 2 + 0.6, 1.3, 0], [w / 2 - 0.6, 1.3, 0], 0.34);
  // Walls: brown sheet on ribs, a louvred strip under the eaves, one long pale roof.
  for (const s of [-1, 1]) { K.box(w, yb - y0, 0.16, 0, y0, s * (d / 2), 'brownClad').box(0.16, yb - y0, d, s * (w / 2), y0, 0, 'brownClad').box(w + 0.3, 0.5, 0.4, 0, yb, s * (d / 2), 'rcc').box(0.4, 0.5, d + 0.3, s * (w / 2), yb, 0, 'rcc'); for (let i = 0; i <= n; i++) K.box(0.44, yb - y0, 0.36, -w / 2 + i * p, y0, s * (d / 2 + 0.14), 'rcc').box(0.36, h - yb, 0.36, -w / 2 + i * p, yb, s * (d / 2), 'rcc'); for (let k = 0; k < 3; k++) K.box(w, 0.7, 0.08, 0, yb + 0.9 + k * 1.1, s * (d / 2), 'grey', { rx: s * 0.6 }); }
  { const rise = 1.5; const a = Math.atan2(rise, d / 2); const l = Math.hypot(d / 2 + 0.7, rise); for (const q of [-1, 1]) K.box(w + 1.6, 0.14, l, 0, h - 1.4 + rise / 2, (q * d) / 4, 'paleRoof', { rx: q * a }); K.box(w * 0.9, 1, 1.6, 0, h + 0.2, 0, 'paleRoof').box(w * 0.92, 0.12, 2.4, 0, h + 1.2, 0, 'paleRoof'); } K.box(w, 0.3, d, 0, yb - 0.5, 0, 'concrete', { inner: 1 }); stairTower(K, -w / 2 - 3.2, 1, 5, [y0, yb + 0.6]); K.sign('KILN & RAW MILL BAG HOUSE', 11, 1, 0, yb - 2, d / 2 + 0.36, { fg: 'motor' });
  K.part('bags', [0, 0, 14]); for (let i = 0; i < n; i++) { K.box(p - 0.5, 0.16, d - 0.8, X(i), y0 + 1, 0, 'cast', { inner: 1 }); for (let a = 0; a < 6; a++) for (let b = 0; b < 12; b++) K.cyl(0.17, 0.17, yb - y0 - 3, X(i) + (a - 2.5) * 0.66, y0 + 1.2, (b - 5.5) * 0.88, 'bag', { inner: 1, seg: 10, k: 0.8 + ((a * 3 + b * 5 + i) % 5) * 0.06 }); if (i) K.box(0.14, yb - y0 - 0.6, d - 0.4, X(i) - p / 2, y0, 0, 'casing', { inner: 1 }); }
  // Inlet main along the north wall, a gate and branch to each chamber.
  K.part('body'); K.funnel(w, 2.6, w, 1.5, 0.1, 0, 0, 0, 'casing', { inner: 1 }); K.lie(1.5, w + 1, 0, 9.4, -d / 2 - 2, 'jacket', { seg: 40 }); for (let i = 0; i < n; i++) K.lie(0.6, 1.8, X(i), 8.6, -d / 2 - 0.6, 'jacket', { axis: 'z', seg: 22 }).box(0.5, 0.9, 0.5, X(i), 9.4, -d / 2 - 0.6, 'motor').sec([X(i), 0.4, -d / 2 - 2], [X(i), 7.9, -d / 2 - 2], 0.3, 'steelDark');
  K.part('fan', [10, 0, 0]); const fx = w / 2 + 6; const r = 2.1; K.box(9, 0.5, 10, fx, 0, 0, 'concreteDark'); fan(K, fx, 3.6, -0.6, r, 0, { c: 'grey', w: 1.9, ducted: 1 }); duct(K, [[w / 2 - 0.4, 15.4, 0], [w / 2 + 3, 15.4, 0], [fx - 1.4, 11, 4.4], [fx, 3.6, 4.4], [fx, 3.6, 1.2]], 1.3, 'jacket', { bend: 2.6 }); { const ox = fx + 1.165 * r; const oy = 3.6 + 1.75 * r; duct(K, [[ox, oy, -0.6], [ox, oy + 2.4, -0.6], [ox + 1.4, oy + 2.4, -4], [28.2, 6.4, -6.4]], 1.25, 'jacket', { bend: 1.8, bellows: false }); } sensor(K, fx - 2, 0.5, 3.4); panel(K, fx + 3, 0.5, 3.8, 0);
  return { top: h + 1.4, view: { dir: [0.5, 0.36, 1], fit: 21 }, cutZ: 0, anchors: { bags: [0, 14, d / 2], fan: [fx, 8.6, 0] }, streams: [{ kind: 'gas', n: 150, spread: 2.4, speed: 0.1, pts: [[-w / 2 + 3, 9, 0], [-8, 12, 0], [8, 14, 0], [w / 2, 15.4, 0]], color: () => colorOf('ash', 1.1) }] };
}

/* ── Blending silo ──────────────────────────────────────────────────────── */
export function gdpBlend(K, eq) {
  const { r, h } = eq.dims; const api = silo(K, eq, { c: 'siloTan', plain: 1 }); const y = h + 1.4; const c = 'teal'; K.part('body'); K.band(r, 0.3, 0.7, 0, h - 0.4, 0, 'rcc', { seg: 72 });
  /* Head frame: elevator tower to the west, a sheltered hoist bay to the east, the feed launders between them. */
  frame(K, 6.4, 14, 7.6, -3.4, -0.6, [7, 14], { y0: y, c, s: 0.32, nx: 2, nz: 2 }); frame(K, 5, 10.6, 5, 4.6, -0.4, [5.4], { y0: y, c, s: 0.3, nx: 1, nz: 1 }); for (const q of [-1, 1]) K.box(6.4, 0.12, 3.6, 4.6, y + 11.2, -0.4 + q * 1.65, 'paleRoof', { rx: q * 0.32 }); K.box(2.6, 3.4, 2.4, 4.8, y + 5.5, -0.4, 'cladDark').box(5, 2.8, 4, 0.8, y, 3.8, 'cladDark').box(5.8, 0.12, 4.8, 0.8, y + 2.9, 3.8, 'rustRoof', { rx: 0.12 }); K.pipe([[r - 0.6, y + 0.4, 0.6], [r - 0.6, y + 5.6, 0.6], [r + 0.9, y + 5.6, 0.6], [r + 0.9, y - 1, 0.6], [r - 0.1, y - 1, 0.6]], 0.3, 'white', { bend: 0.8 });
  K.at(-r - 1.3, 0, -1.6, 0, () => { K.box(1.5, h + 14, 1.3, 0, 1.4, 0, c).box(2.4, 1.7, 1.7, 0, 0.1, 0, 'steelDark').box(2.6, 1.9, 1.9, 0, h + 15.4, 0, 'steelDark').lie(1.3, 1.9, 0, h + 17.3, 0, 'steelDark', { axis: 'z', seg: 26 }); for (let q = 3; q < h + 15; q += 2.4) K.box(1.7, 0.12, 1.5, 0, q, 0, 'steelDark'); for (let q = 6; q < h; q += 8) K.sec([0.6, q, 0], [2.2, q, 0], 0.26, c); K.pipe([[0.4, h + 15.6, 0.6], [3.4, h + 11, 0.8], [5.6, h + 4, 1.2]], 0.36, 'casing', { bend: 1 }); });
  K.pipe([[-1.2, y + 0.4, -2.4], [-1.2, y + 16, -2.4], [-4.8, y + 14.4, -2.4], [-4.8, y + 10, -2.4]], 0.24, 'frameRed', { bend: 0.7 }); railRect(K, 9, 9, 0, y, 0, 'ew'); const m = 7; for (let i = 0; i < m; i++) { const y1 = 0.6 + (i * (h + 0.4)) / m; const y2 = 0.6 + ((i + 1) * (h + 0.4)) / m; K.at(0, 0, 0, 2.5, () => { ladder(K, i % 2 ? 0.7 : -0.7, y1, y2, r + 0.1); if (i < m - 1) deck(K, 3, 1.3, 0, y2, r + 0.75, 'n'); }); } K.sign('BLENDING SILO', 7, 1.1, 0, 9.6, 0, { wrap: r + 0.06, fg: 'motor' });
  return { ...api, top: h + 20, view: { dir: [0.5, 0.3, 1], fit: h * 0.68 } };
}

/* ── Clinker cooler with its own precipitator and stack ─────────────────── */
/** Electrostatic precipitator along x: legs, hoppers, ribbed casing, funnels at both ends, rectifiers on the roof. */
export function precipitator(K, x, z, w, h, d, o = {}) {
  const y0 = o.y0 || 5.4; const c = o.c || 'cladBlue'; const n = Math.max(2, Math.round(w / 5)); for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const X = x - w / 2 + (i * w) / n; K.sec([X, 0, z + (s * d) / 2], [X, y0, z + (s * d) / 2], 0.44, 'steelDark').box(1, 0.5, 1, X, 0, z + (s * d) / 2, 'concrete'); if (i < n) K.beam([X, 0.5, z + (s * d) / 2], [X + w / n, y0 - 0.4, z + (s * d) / 2], 0.14, 'steelDark'); }
  for (let i = 0; i < n; i++) K.funnel(0.7, 0.7, (w / n) * 0.96, d * 0.94, y0 - 2, x - w / 2 + ((i + 0.5) * w) / n, 2, z, 'casing', { s: 'plate' }); screw(K, [x - w / 2, 1.5, z], [x + w / 2, 1.5, z], 0.3); K.box(w, h, d, x, y0, z, c); for (let i = 0; i <= n * 3; i++) for (const s of [-1, 1]) K.sec([x - w / 2 + (i * w) / n / 3, y0, z + s * (d / 2 + 0.08)], [x - w / 2 + (i * w) / n / 3, y0 + h, z + s * (d / 2 + 0.08)], 0.18, c, { kind: 'c', s: 'paint' });
  const top = y0 + h; K.box(w + 0.8, 0.3, d + 0.8, x, top, z, o.roof || 'steelDark'); railRect(K, w + 0.8, d + 0.8, x, top + 0.3, z); for (let i = 0; i < n; i++) for (const s of o.sets || [-1, 1]) { const X = x - w / 2 + ((i + 0.5) * w) / n; K.box(1.5, 1.2, 1.3, X, top + 0.3, z + s * d * 0.24, 'grey', { bev: 0.04 }).cyl(0.14, 0.14, 0.6, X + 0.3, top + 1.5, z + s * d * 0.24, 'porcelain').lie(0.24, 1.6, X, top + 0.7, z + s * d * 0.24 - 1.4, 'zinc'); } ladder(K, x + w * 0.3, 0.3, top + 0.2, z + d / 2 + 0.14);
  // Gas funnels: rings narrowing from the casing to a round duct.
  for (const s of [-1, 1]) K.at(x + s * (w / 2), y0 + h * 0.5, z, 0, () => K.funnel(1.9, 1.9, d * 0.96, h * 0.92, 4.4, 0, -4.4, 0, 'casing', { s: 'plate' }), 0, -s * HP); return K;
}
export function gdpCooler(K, eq) {
  const vent = (Q, { X, roof, f }) => {
    const ex = 27; const ez = 1.5; const ey = 5.4 + 6; duct(K, [[X(0.8), roof, 0], [X(0.8), roof + 3.6 * f, 0], [X(1) + 3, ey + 1, 0.6], [ex - 14.4, ey, ez]], 1.5, 'jacket', { bend: 2.6 }); precipitator(K, ex, ez, 17, 12.4, 12, { c: 'cladBlue' }); K.sign('COOLER ESP', 5, 0.9, ex, 13.4, ez + 6.2, { fg: 'white', bg: 'motor' });
    const fx = 43; duct(K, [[ex + 12.6, ey, ez], [fx, ey, ez], [fx, 8, ez + 6], [fx, 3.4, ez + 6], [fx, 3.4, ez + 9.6]], 1.4, 'jacket', { bend: 2.4 }); fan(K, fx, 3.4, ez + 11.4, 1.7, Math.PI, { c: 'grey', ducted: 1 }); const sx = 30; const sz = 13; duct(K, [[fx - 2, 6.4, ez + 11.4], [fx - 2, 8, ez + 11.4], [sx + 1.4, 7, sz]], 1.05, 'jacket', { bend: 1.4, bellows: false });
    K.cyl(2.6, 2.8, 0.7, sx, 0, sz, 'concrete', { seg: 36 }).turn([[1.35, 0.7], [1.35, 34], [1.2, 34], [1.2, 31]], sx, 0, sz, 'white', { seg: 44 }); for (let y = 4; y < 34; y += 3.6) K.band(1.35, 0.07, 0.1, sx, y, sz, 'zinc'); for (const y of [20, 30.5]) ringDeck(K, 1.4, 2.6, sx, y, sz); K.at(sx, 0, sz, 0.4, () => ladder(K, 0, 0.8, 30.5, 1.5));
  };
  const api = cooler(K, eq, { vent }); return { ...api, plume: [[30, 34.6, 13, 0.45]] };
}

/* ── Clinker dome ───────────────────────────────────────────────────────── */
export function gdpDome(K, eq) {
  const { r, h } = eq.dims; const rise = 13.4; const base = 1; const N = 44; const rs = r - 0.8; const slope = 0.62;
  K.part('body').turn([[r + 2, 0], [r + 2, 0.4], [r + 0.02, 0.5]], 0, 0, 0, 'concreteDark', { seg: 72 }).cyl(r, r, h, 0, 0.4, 0, 'slip', { seg: 96, open: 1 }).cyl(r - 0.5, r - 0.5, h - 0.6, 0, 0.6, 0, 'concreteDark', { inner: 1, open: 1, seg: 72 }).turn([[r, 0], [r + 0.55, 0.05], [r + 0.55, 1], [r - 0.1, 1.05]], 0, h - 0.7, 0, 'slip', { seg: 96 }); for (let i = 0; i < 16; i++) K.at(0, 0, 0, (i / 16) * TAU, () => K.box(1, h - 0.8, 0.5, 0, 0.5, r + 0.1, 'slip'));
  // Sheeted cone on radial rafters, purlins between them, a ring deck where the feed house stands.
  K.turn([[r + 0.7, 0], [2.6, rise], [2.6, rise + 0.1], [r + 0.7, 0.14]].reverse(), 0, h + 0.3, 0, 'paleRoof', { seg: N }); for (let i = 0; i < N; i++) { const a = (i / N) * TAU; K.beam([Math.sin(a) * (r + 0.7), h + 0.52, Math.cos(a) * (r + 0.7)], [Math.sin(a) * 2.7, h + rise + 0.5, Math.cos(a) * 2.7], 0.2, 'grey', { t2: 0.1 }); } for (const u of [0.25, 0.5, 0.75]) K.band((r + 0.7) * (1 - u) + 2.6 * u, 0.1, 0.12, 0, h + 0.4 + rise * u, 0, 'grey', { seg: N });
  ringDeck(K, 2.6, 4.6, 0, h + rise + 0.3, 0); K.box(5.6, 7.2, 5.6, 0, h + rise + 0.4, 0, 'cladDark').box(6.4, 0.16, 6.4, 0, h + rise + 7.6, 0, 'steelDark', { rz: 0.04 }); for (const s of [-1, 1]) K.box(1.5, 1.2, 0.08, s * 1.4, h + rise + 4, 2.84, 'glass', { r: 0.06, mt: 0.5 }); fan(K, 3.8, h + rise + 1.1, 3.2, 0.36, 0, {});
  K.at(0, 0, 0, 0.5, () => { const m = Math.round(h / 5); for (let i = 0; i < m; i++) ladder(K, i % 2 ? 0.6 : -0.6, 0.5 + (i * h) / m, 0.5 + ((i + 1) * h) / m, r + 0.62); }); for (const a of [0, 2.2, 4.4]) K.at(0, 0, 0, a, () => { K.box(4.4, 4.6, 0.5, 0, 0.4, r, 'concrete').box(3.8, 4, 0.14, 0, 0.5, r + 0.26, 'grey', { s: 'corr' }); lamp(K, 0, 5.4, r + 0.3); }); K.sign('CLINKER STORAGE', 11, 1.6, 0, h * 0.62, 0, { wrap: r + 0.66, fg: 'motor' });
  // Draw-off tunnel to the east.
  K.box(r + 6, 3, 3.4, r * 0.5 + 3, 0, 5, 'concreteDark', { inner: 1 }).box(6, 3.4, 4.4, r + 3, 0, 5, 'concrete', { bev: 0.06 }).box(0.3, 2.4, 3, r + 6.1, 0.3, 5, 'black');
  K.part('stock', [0, 0, 34]); const { fill, cap } = stock(rs, slope, 'clinker'); fill.position.y = base; K.mesh(fill, { inner: 1 }).mesh(cap, { inner: 1 }); const setLevel = (pct) => { const hh = Math.max(0.4, (h - base - 0.6) * (pct / 100)); fill.scale.y = hh; cap.position.y = base + hh; }; setLevel(eq.dims.level ?? 60);
  K.part('aeration', [0, 0, 12]); for (let i = 0; i < 5; i++) { const x = -10 + i * 5.4; K.funnel(1, 1, 3, 3, 1.4, x, 2.2, 5, 'castable', { inner: 1 }).box(1.4, 0.7, 1.4, x, 1.5, 5, 'motor', { inner: 1 }); } K.box(r + 14, 0.1, 1.1, 3, 1, 5, 'rubber', { inner: 1 }); for (const z of [3.6, 6.4]) K.box(1.6, 2, 1, r + 3, 3.4, z, 'motor', { s: 'panel' }); motor(K, r + 4.4, 4, 5, 0.5, 'x');
  return {
    top: h + rise + 8, view: { dir: [0.45, 0.36, 1], fit: r * 1.12 }, cutZ: 0.1, setLevel, anchors: { stock: [0, h + 2, r * 0.6], aeration: [r + 3, 5.6, 6] },
    streams: [{ kind: 'solid', n: 90, spread: 0.9, speed: 0.11, pts: [[0, h + rise, 0], [0, base + h * 0.8 + slope * rs, 0]], color: () => colorOf('clinker', 1.8) }], recolor: (st) => setLevel(st.level ?? eq.dims.level ?? 60),
  };
}

/* ── Cement silos and packing ───────────────────────────────────────────── */
export function gdpSilo(K, eq) {
  const { r, h } = eq.dims; const api = silo(K, eq, { plain: 1 }); const y = h + 1.4; const n = eq.id.slice(-1); K.part('body'); K.band(r, 0.2, 0.9, 0, h - 0.5, 0, 'concrete', { seg: 72 }); const m = Math.round(r * 2.2); for (let i = 0; i < m; i++) { const P = (k, q) => [Math.sin((k / m) * TAU) * (r - 0.1), y - 0.4 + q, Math.cos((k / m) * TAU) * (r - 0.1)]; K.rod(P(i, 0), P(i, 1.1), 0.03, 'rail', { seg: 5 }).rod(P(i, 1.1), P(i + 1, 1.1), 0.032, 'rail', { seg: 5 }).rod(P(i, 0.55), P(i + 1, 0.55), 0.024, 'rail', { seg: 5 }); }
  bagHouse(K, -1.6, 0.6, 4.4, 4, 3.4, { y0: y + 1.2, inlet: false }); K.box(3, 2.6, 2.6, 3.4, y - 0.3, 1.6, 'casing').box(3.3, 0.12, 2.9, 3.4, y + 2.3, 1.6, 'grey'); K.at(0, 0, 0, 0.9, () => { const q = Math.round(h / 9); for (let i = 0; i < q; i++) { ladder(K, i % 2 ? 0.7 : -0.7, 0.6 + (i * h) / q, 0.6 + ((i + 1) * h) / q, r + 0.1); if (i < q - 1) deck(K, 3, 1.3, 0, 0.6 + ((i + 1) * h) / q, r + 0.75, 'n'); } }); K.sign(`CEMENT SILO ${n}`, 7, 1.2, 0, h * 0.7, 0, { wrap: r + 0.06, fg: 'motor' });
  return { ...api, top: h + 9 };
}
/** Cement mill: the usual hall, with the separator hung in the tall open concrete frame seen beside the silos. */
export function gdpMill(K, eq) {
  const api = ballmill(K, eq); const x = eq.dims.len / 2 + 13; K.part('body'); rccFrame(K, 17, 17.5, x, -5, [7.6, 15.2, 22.8, 30.6], { c: 'slip', col: [1.3, 1.3], beam: 1.2, nx: 2, nz: 2 }); K.box(17.4, 0.5, 17.9, x, 30.6, -5, 'slip', { bev: 0.04 }).box(6, 3.4, 5, x + 3, 31.1, -7, 'slip', { bev: 0.04 }).box(6.6, 0.3, 5.6, x + 3, 34.5, -7, 'concrete'); railRect(K, 17.2, 17.7, x, 31.1, -5); return { ...api, top: 35 };
}
export function gdpPacking(K, eq) {
  const { w, d } = eq.dims; const api = packer(K, eq, { c: 'slip' });
  // Low loading wing on the east side, open concrete bays under a flat roof.
  K.part('body'); K.at(w / 2 + 12, 0, -2, 0, () => { K.box(16, 0.5, d - 2, 0, 0, 0, 'concreteDark').box(16.8, 0.6, d - 1, 0, 8.6, 0, 'slip', { bev: 0.05 }).box(16, 4, 0.3, 0, 4.6, -d / 2 + 1.2, 'slip').box(0.3, 4, d - 3, 7.9, 4.6, 0, 'slip'); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) K.box(0.8, 8.2, 0.8, -7.4 + i * 4.95, 0.4, s * (d / 2 - 1.6), 'slip', { bev: 0.04 }); railRect(K, 16.4, d - 1.4, 0, 9.2, 0); }); return api;
}

/* ── Power plant: turbine hall; the boiler, precipitator and condenser stand in the grounds ── */
export function gdpPower(K, eq) {
  const W = 17; const D = 40; K.part('body').box(W + 6, 0.35, D + 6, 0, 0, 0, 'concreteDark').box(W, 6, D, 0, 0.3, 0, 'yellow', { bev: 0.04 }).box(W - 1, 0.2, D - 1, 0, 6.3, 0, 'concrete'); K.at(0, 0, 0, HP, () => shed(K, 0, 0, D, 8.6, W, { y: 6.3, c: 'skyClad', roof: 'skyClad', vents: 7 })); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) K.at(0, 0, 0, s * HP, () => glazing(K, 1, 3.2, 1.8, -16 + i * 6.4, 10.4, W / 2 + 0.2, 1, 2));
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) K.box(2.4, 0.06, 1.3, s * W * 0.24, 15.76, -17.5 + i * 5, 'white', { rz: -s * 0.178 });
  K.box(9, 9.6, D - 6, W / 2 + 4.8, 0.3, 1, 'yellow', { bev: 0.04 }).box(9.4, 0.8, D - 5.6, W / 2 + 4.8, 9.9, 1, 'white').box(8.6, 0.84, D - 6.4, W / 2 + 4.8, 9.94, 1, 'concrete'); K.at(W / 2 + 4.8, 0, 1, 0, () => { glazing(K, 2, 2.4, 1.5, -2, 5.6, (D - 6) / 2 + 0.03, 4, 1); glazing(K, 2, 2.4, 1.5, -2, 1.6, (D - 6) / 2 + 0.03, 4, 0); }); K.sign('CAPTIVE POWER PLANT  25 MW', 11, 1, 0, 12.6, D / 2 + 0.3, { fg: 'motor' });
  K.part('turbine', [0, 9, 0]); K.at(-30, 2.2, 17, -HP, () => turbineSet(K));
  return { top: 17, view: { dir: [0.35, 0.8, 1], fit: 24 }, cutZ: D / 2 + 6, openTop: 13.2, anchors: { turbine: [0, 11, 0] } };
}

/* ── Waste-heat boilers ─────────────────────────────────────────────────── */
export function gdpHeat(K) {
  K.part('body').box(26, 0.4, 17, 0, 0, 0, 'concreteDark'); K.part('boiler', [0, 6, 0]); boilerHouse(K, -4, 0, 21, 'WHR BOILER'); const c = 'jacket'; duct(K, [[-13, 17.4, -1], [-9, 17.4, -1], [-5.2, 15, -1]], 1.2, c, { bend: 1.8, bellows: false }); K.part('body'); return { top: 24, view: { dir: [0.45, 0.32, 1], fit: 16 }, cutZ: 0.6, anchors: { boiler: [-4, 23, 1] } };
}
/* ── Solar field ────────────────────────────────────────────────────────── */
export function gdpSolar(K) {
  const rows = 13; const cols = 9; const px = 17.6; const pz = 7.6; const tilt = 0.27; K.part('solar', [0, 6, 0]); for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x = (c - (cols - 1) / 2) * px + (c > 4 ? 3 : 0); const z = (r - (rows - 1) / 2) * pz; K.at(x, 1.75, z, 0, () => { for (const j of [-1, 1]) K.box(16.2, 0.04, 2.02, 0, 0.1, j * 1.04, 'panel'); for (let i = 0; i <= 14; i++) K.box(0.04, 0.05, 4.14, -8.1 + i * 1.157, 0.1, 0, 'zinc'); for (const j of [-1.3, 1.3]) K.box(16, 0.1, 0.07, 0, 0, j, 'zinc'); }, tilt); for (let k = 0; k < 4; k++) { const q = x - 6.3 + k * 4.2; K.sec([q, 0, z - 0.8], [q, 1.95, z - 0.8], 0.13, 'zinc', { kind: 'c' }).sec([q, 0, z + 0.9], [q, 1.5, z + 0.9], 0.13, 'zinc', { kind: 'c' }); } }
  K.part('body').box(cols * px + 12, 0.1, rows * pz + 10, 1.4, 0, 0, 'scrub', { bev: 0 }); for (let i = 0; i < 4; i++) block(K, 10.4, -36 + i * 22, 2.2, 2.6, 5, { floors: 1, bays: 1, lit: 0, c: 'white' }); return { top: 6, view: { dir: [0.35, 0.46, 1], fit: 44 }, anchors: { solar: [0, 4, 0] } };
}
/** Control room and laboratory: the yellow three-storey block facing the garden. */
export const gdpCcr = (K, eq) => ccr(K, eq, { c: 'yellow', band: 'white', up: 3.4 });
