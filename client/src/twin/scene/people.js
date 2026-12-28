// People at work, drawn as jointed figures. Every limb is one instanced mesh, so
// a whole shift costs a few dozen draw calls. A figure stands 1.7 m tall, faces
// +x and is posed by angles at the joints. Nobody has a name or a number: they
// show where people work and where the rules say nobody should stand.
import * as THREE from 'three';
import { Kit } from './kit';
import { detailed } from './detail';
import { colorOf, hsl } from './materials';

const TAU = Math.PI * 2; const V3 = THREE.Vector3; const M4 = THREE.Matrix4; const CAP = 64;
/** Skin of ellipses along a limb. Rows are [along, x, z, half depth, half width]; `n` squares the section off; `fold` creases cloth. */
function loft(rows, { seg = 14, axis = 'y', n = 2, fold = 0, seed = 0, open = false } = {}) {
  const shut = (r) => [r[0], r[1], r[2], 1e-4, 1e-4]; if (!open) rows = [shut(rows[0]), ...rows, shut(rows[rows.length - 1])]; const pos = []; const idx = []; const uvm = []; const m = rows.length;
  rows.forEach(([a, cx, cz, rx, rz], i) => { for (let k = 0; k <= seg; k++) { const w = ((k % seg) / seg) * TAU; const c = Math.cos(w); const s = Math.sin(w); const e = 2 / n; const f = 1 + (fold ? fold * (Math.sin(w * 3 + a * 31 + seed) * 0.6 + Math.sin(w * 2 - a * 47 + seed * 2) * 0.4) : 0); const p = cx + Math.sign(c) * Math.abs(c) ** e * rx * f; const q = cz + Math.sign(s) * Math.abs(s) ** e * rz * f; if (axis === 'y') pos.push(p, a, q); else pos.push(a, p, q); uvm.push((k / seg) * (rx + rz) * 3.1, a); } });
  for (let i = 0; i < m - 1; i++) for (let k = 0; k < seg; k++) { const a = i * (seg + 1) + k; const b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  // The skin faces out whichever way the rows run.
  if ((rows[m - 1 - !open][0] < rows[+!open][0]) !== (axis === 'x')) for (let i = 0; i < idx.length; i += 3) { const q = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = q; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uvm', new THREE.Float32BufferAttribute(uvm, 2)); g.setIndex(idx); g.computeVertexNormals();
  // The seam's two edges share a normal.
  const N = g.attributes.normal; for (let i = 0; i < m; i++) { const a = i * (seg + 1); const b = a + seg; const x = N.getX(a) + N.getX(b); const y = N.getY(a) + N.getY(b); const z = N.getZ(a) + N.getZ(b); const l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
const CLOTH = { s: 'plaster', r: 0.96, mt: 0, d: 0.25 }; const SKIN = { s: 'paint', r: 0.62, mt: 0, d: 0 };
const cut = (r0, r1, f) => r0.map((v, i) => v + (r1[i] - v) * f);
/** Rows of a skin between two heights, a little larger: bands, hems and vests over it. */
const over = (rows, a, b, grow) => { const at = (y) => { for (let i = 0; i < rows.length - 1; i++) { const p = rows[i]; const q = rows[i + 1]; if ((y >= p[0] && y <= q[0]) || (y <= p[0] && y >= q[0])) return cut(p, q, (y - p[0]) / (q[0] - p[0] || 1)); } return [...rows[(y > rows[0][0]) === (rows[rows.length - 1][0] > rows[0][0]) ? rows.length - 1 : 0]]; }; const lo = Math.min(a, b); const hi = Math.max(a, b); const out = [at(lo), ...rows.filter((r) => r[0] > lo + 0.004 && r[0] < hi - 0.004).sort((p, q) => p[0] - q[0]), at(hi)]; return out.map(([y, x, z, rx, rz]) => [y, x, z, rx + grow, rz + grow]); };

/* Lengths of the body, metres. */
const B = { hip: 0.9, hipZ: 0.092, thigh: 0.43, shin: 0.39, sho: 0.485, shoZ: 0.17, arm: 0.285, fore: 0.255, neck: 0.6 };
const TORSO = [[-0.1, 0, 0, 0.06, 0.1], [-0.07, 0, 0, 0.1, 0.15], [0, 0, 0, 0.118, 0.17], [0.06, 0.002, 0, 0.114, 0.165], [0.13, 0.006, 0, 0.106, 0.153], [0.2, 0.01, 0, 0.108, 0.155], [0.3, 0.012, 0, 0.118, 0.17], [0.39, 0.006, 0, 0.121, 0.186], [0.45, 0, 0, 0.112, 0.196], [0.49, -0.005, 0, 0.096, 0.186], [0.52, -0.008, 0, 0.079, 0.15], [0.545, -0.008, 0, 0.066, 0.1], [0.56, -0.006, 0, 0.058, 0.066]];
const THIGH = [[0.06, 0, 0, 0.06, 0.05], [0.02, 0, 0, 0.09, 0.082], [-0.05, 0.004, 0, 0.096, 0.088], [-0.16, 0.006, 0, 0.088, 0.08], [-0.3, 0.004, 0, 0.074, 0.068], [-0.41, 0.004, 0, 0.066, 0.061], [-0.45, 0.004, 0, 0.062, 0.058], [-0.475, 0.004, 0, 0.03, 0.03]];
const SHIN = [[0.045, 0.002, 0, 0.03, 0.03], [0.025, 0.004, 0, 0.06, 0.057], [-0.05, -0.002, 0, 0.067, 0.061], [-0.14, -0.01, 0, 0.067, 0.061], [-0.25, -0.008, 0, 0.061, 0.056], [-0.335, 0, 0, 0.064, 0.058], [-0.352, 0.002, 0, 0.066, 0.06]];
const ARM = [[0.052, 0, -0.004, 0.028, 0.026], [0.036, 0, 0, 0.052, 0.046], [0, 0, 0.002, 0.063, 0.055], [-0.06, 0, 0, 0.061, 0.053], [-0.16, 0, 0, 0.054, 0.048], [-0.26, 0, 0, 0.049, 0.045], [-0.3, 0, 0, 0.044, 0.042], [-0.32, 0, 0, 0.02, 0.02]];
const FORE = [[0.03, 0, 0, 0.02, 0.02], [0.012, 0, 0, 0.044, 0.041], [-0.06, 0, 0, 0.047, 0.042], [-0.15, 0.002, 0, 0.041, 0.036], [-0.225, 0.004, 0, 0.034, 0.031], [-0.238, 0.004, 0, 0.034, 0.031]];
const HEAD = [[-0.118, 0.03, 0, 0.012, 0.01], [-0.112, 0.03, 0, 0.04, 0.034], [-0.09, 0.022, 0, 0.066, 0.05], [-0.055, 0.012, 0, 0.082, 0.063], [-0.01, 0.004, 0, 0.092, 0.072], [0.035, 0, 0, 0.096, 0.076], [0.075, -0.004, 0, 0.092, 0.073], [0.105, -0.008, 0, 0.076, 0.06], [0.124, -0.01, 0, 0.046, 0.036], [0.13, -0.01, 0, 0.012, 0.01]];

/** One set of clothes: what each limb looks like. `coat` colours come from the person wearing them: 0 upper, 1 legs, 2 helmet or cap, 3 skin. */
function dress(kind) {
  const w = kind; const vest = w === 'worker' || w === 'officer'; const S = { ...CLOTH, m: 'coat' };
  const P = {};
  P.torso = (K, c) => {
    if (c === 0) K.geo(loft(over(TORSO, 0.02, 0.56, 0), { seg: 20, n: 2.3, fold: 0.025 }), 'white', S);
    if (c === 1) K.geo(loft(over(TORSO, -0.1, 0.05, 0.002), { seg: 20, n: 2.3 }), 'white', S);
    if (c === 3) K.geo(loft([[0.5, -0.004, 0, 0.056, 0.056], [0.56, 0.002, 0, 0.053, 0.053], [0.63, 0.012, 0, 0.052, 0.05]], { seg: 14 }), 'white', { ...SKIN, m: 'coat' });
    if (c !== 'own') return; K.geo(loft(over(TORSO, 0.035, 0.07, 0.006), { seg: 20, n: 2.3, open: true }), w === 'guard' ? [18, 0.4, 0.13] : 'black', { s: 'paint', r: 0.6, d: 0.08 }).box(0.012, 0.034, 0.05, 0.125, 0.036, 0, 'zinc', { bev: 0.004 });
    // Collar, and the vest with its bright bands, open down the front.
    K.geo(loft([[0.53, -0.006, 0, 0.074, 0.084], [0.572, 0.002, 0, 0.064, 0.066]], { seg: 16 }), w === 'guard' ? [38, 0.3, 0.4] : [212, 0.1, 0.5], CLOTH);
    if (vest) { const hi = w === 'officer' ? [84, 0.9, 0.46] : [18, 0.96, 0.52]; const V = over(TORSO, 0.03, 0.535, 0.013); K.geo(loft(V, { seg: 22, n: 2.35, fold: 0.03, seed: 2, open: true }), hi, { ...CLOTH, d: 0.15 }); for (const [a, b] of [[0.11, 0.162], [0.27, 0.322]]) K.geo(loft(over(TORSO, a, b, 0.0165), { seg: 22, n: 2.35, fold: 0.03, seed: 2, open: true }), [70, 0.12, 0.86], { s: 'paint', r: 0.35, mt: 0.2, d: 0.1 }); for (const s of [-1, 1]) for (const f of [-1, 1]) K.geo(loft([[0.32, f * 0.124, s * 0.094, 0.004, 0.022], [0.42, f * 0.128, s * 0.098, 0.004, 0.022], [0.49, f * 0.112, s * 0.1, 0.006, 0.022], [0.535, f * 0.07, s * 0.1, 0.012, 0.022]], { seg: 8 }), [70, 0.12, 0.86], { s: 'paint', r: 0.35, mt: 0.2, d: 0.1 }); K.box(0.004, 0.42, 0.01, 0.139, 0.05, 0, 'black', { bev: 0, d: 0.05 }); }
    if (w === 'guard') { for (const s of [-1, 1]) K.box(0.05, 0.01, 0.1, -0.006, 0.517, s * 0.12, 'black', { rx: s * 0.5, bev: 0.004, d: 0.05 }).box(0.008, 0.066, 0.076, 0.123, 0.31, s * 0.078, [38, 0.3, 0.4], CLOTH); K.box(0.004, 0.016, 0.06, 0.128, 0.4, -0.078, 'white', { bev: 0 }).pipe([[0.05, 0.53, 0.06], [0.122, 0.42, 0.1], [0.124, 0.35, 0.09]], 0.005, 'white', { seg: 5 }).box(0.03, 0.11, 0.05, 0.075, 0, 0.158, 'black', { bev: 0.008, d: 0.05 }).rod([0.075, 0.11, 0.17], [0.075, 0.2, 0.17], 0.004, 'black', { d: 0 }); }
    if (w === 'officer') K.pipe([[0.05, 0.54, -0.05], [0.13, 0.36, -0.03], [0.142, 0.25, 0]], 0.004, 'motor', { seg: 5 }).box(0.004, 0.086, 0.056, 0.143, 0.165, 0, 'white', { bev: 0.002 });
  };
  P.head = (K, c) => {
    if (c === 3) { K.geo(loft(HEAD, { seg: 18 }), 'white', { ...SKIN, m: 'coat' }); K.geo(loft([[0.02, 0.092, 0, 0.004, 0.008], [-0.015, 0.103, 0, 0.012, 0.011], [-0.03, 0.1, 0, 0.012, 0.016], [-0.038, 0.09, 0, 0.004, 0.008]], { seg: 8 }), 'white', { ...SKIN, m: 'coat' }); for (const s of [-1, 1]) K.geo(loft([[0.026, -0.006, s * 0.077, 0.006, 0.003], [0.015, -0.008, s * 0.08, 0.018, 0.007], [-0.012, -0.004, s * 0.079, 0.014, 0.006], [-0.032, 0, s * 0.074, 0.005, 0.003]], { seg: 8 }), 'white', { ...SKIN, m: 'coat' }); }
    if (c === 2 && w !== 'driver') { if (w === 'guard') { K.geo(loft([[0.052, -0.002, 0, 0.104, 0.084], [0.084, -0.002, 0, 0.105, 0.085], [0.1, 0, 0, 0.13, 0.112], [0.124, -0.004, 0, 0.124, 0.106], [0.136, -0.012, 0, 0.07, 0.06], [0.138, -0.012, 0, 0.01, 0.01]], { seg: 22 }), 'white', S); } else { K.geo(loft([[0.05, -0.004, 0, 0.126, 0.102], [0.085, -0.006, 0, 0.123, 0.1], [0.12, -0.008, 0, 0.106, 0.087], [0.148, -0.01, 0, 0.076, 0.064], [0.164, -0.012, 0, 0.036, 0.032], [0.167, -0.012, 0, 0.006, 0.006]], { seg: 22 }), 'white', { s: 'paint', r: 0.3, mt: 0, d: 0.35, m: 'coat' }); K.geo(loft([[0.046, 0.012, 0, 0.15, 0.114], [0.054, 0.01, 0, 0.142, 0.108]], { seg: 24 }), 'white', { s: 'paint', r: 0.3, mt: 0, d: 0.35, m: 'coat' }); for (const s of [-1, 0, 1]) K.pipe([[0.085, 0.112, s * 0.024], [0.02, 0.163, s * 0.028], [-0.05, 0.164, s * 0.028], [-0.105, 0.112, s * 0.024]], 0.007, 'white', { seg: 6, bend: 0.05, s: 'paint', r: 0.3, m: 'coat' }); } }
    if (c !== 'own') return; const hair = [22, 0.2, 0.05]; const H = { ...CLOTH, d: 0 };
    for (const s of [-1, 1]) { K.geo(loft([[0.011, 0.079, s * 0.031, 0.005, 0.009], [0.004, 0.083, s * 0.031, 0.006, 0.014], [-0.003, 0.08, s * 0.031, 0.005, 0.009]], { seg: 8 }), [20, 0.3, 0.07], { s: 'paint', r: 0.25, d: 0 }); if (w !== 'worker') K.geo(loft([[0.026, 0.083, s * 0.034, 0.005, 0.014], [0.032, 0.084, s * 0.034, 0.005, 0.017], [0.037, 0.082, s * 0.035, 0.004, 0.012]], { seg: 8 }), hair, H); }
    if (w === 'guard' || w === 'driver') K.geo(loft([[-0.056, 0.082, 0, 0.007, 0.026], [-0.05, 0.088, 0, 0.007, 0.025], [-0.043, 0.088, 0, 0.005, 0.018]], { seg: 12 }), hair, H); else if (w === 'officer') K.geo(loft([[-0.061, 0.079, 0, 0.004, 0.018], [-0.057, 0.081, 0, 0.004, 0.02]], { seg: 10 }), [10, 0.3, 0.2], H);
    K.geo(loft(over(HEAD, w === 'driver' ? 0.02 : 0, w === 'driver' ? 0.13 : 0.06, 0.005).map(([y, x, z, a, b]) => [y, x - 0.012, z, a, b]), { seg: 16 }), hair, { ...CLOTH, d: 0 });
    if (w === 'guard') K.geo(loft([[0.05, 0.1, 0, 0.055, 0.066], [0.058, 0.094, 0, 0.056, 0.068]], { seg: 14 }), 'black', { s: 'paint', r: 0.25 }).geo(loft([[0.054, -0.002, 0, 0.1055, 0.0855], [0.072, -0.002, 0, 0.1055, 0.0855]], { seg: 22 }), 'black', CLOTH).ball(0.012, 0.106, 0.083, 0, [46, 0.7, 0.5], { seg: 8 });
    if (w === 'worker') { K.geo(loft([[-0.112, 0.036, 0, 0.034, 0.032], [-0.1, 0.034, 0, 0.056, 0.05], [-0.07, 0.03, 0, 0.074, 0.062], [-0.042, 0.03, 0, 0.082, 0.063], [-0.022, 0.034, 0, 0.078, 0.052], [-0.008, 0.04, 0, 0.064, 0.03]], { seg: 16, n: 2.2 }), [200, 0.08, 0.8], { ...CLOTH, d: 0.1 }); for (const s of [-1, 1]) K.pipe([[0.03, -0.03, s * 0.06], [-0.05, 0.005, s * 0.076], [-0.09, 0.01, s * 0.03]], 0.0025, 'white', { seg: 4 }); K.geo(loft([[-0.004, 0.02, 0, 0.081, 0.072], [0.014, 0.02, 0, 0.083, 0.074], [0.03, 0.018, 0, 0.08, 0.073]], { seg: 18 }), 'black', { s: 'paint', r: 0.12, d: 0 }); for (const s of [-1, 1]) K.pipe([[0.0, 0.05, s * 0.09], [0.012, -0.03, s * 0.083], [0.03, -0.112, s * 0.03]], 0.0035, 'black', { seg: 5 }); }
  };
  P.thigh = (K, c) => { if (c === 1) K.geo(loft(THIGH, { seg: 14, fold: 0.05 }), 'white', S); };
  P.shin = (K, c) => {
    if (c === 1) K.geo(loft(SHIN, { seg: 14, fold: 0.07, seed: 1 }), 'white', S); if (c !== 'own') return; const boot = w === 'driver' ? [24, 0.3, 0.16] : 'black';
    K.geo(loft([[-0.27, -0.002, 0, 0.05, 0.045], [-0.33, 0, 0, 0.053, 0.046], [-0.385, 0.004, 0, 0.056, 0.047]], { seg: 14 }), boot, { s: 'paint', r: 0.55, d: 0.12 }).geo(loft([[-0.075, -0.445, 0, 0.018, 0.02], [-0.068, -0.432, 0, 0.044, 0.04], [-0.02, -0.418, 0, 0.056, 0.045], [0.05, -0.422, 0, 0.05, 0.044], [0.11, -0.436, 0, 0.038, 0.049], [0.165, -0.444, 0, 0.032, 0.046], [0.195, -0.45, 0, 0.022, 0.034], [0.204, -0.454, 0, 0.008, 0.012]], { axis: 'x', seg: 14, n: 2.3 }), boot, { s: 'paint', r: 0.5, d: 0.12 }).ext([[-0.078, -0.036], [-0.02, -0.044], [0.05, -0.043], [0.12, -0.05], [0.18, -0.044], [0.208, -0.02], [0.208, 0.02], [0.18, 0.044], [0.12, 0.05], [0.05, 0.043], [-0.02, 0.044], [-0.078, 0.036]], 0.026, 0, -0.477, 0, 'y', 'rubber', { d: 0.1 });
  };
  P.arm = (K, c) => { if (c === 0) K.geo(loft(ARM, { seg: 12, fold: 0.05 }), 'white', S); };
  P.fore = (K, c) => {
    const bare = w === 'driver' || w === 'officer'; if (c === (bare ? 3 : 0)) K.geo(loft(bare ? FORE.map(([y, x, z, a, b]) => [y, x, z, a * 0.86, b * 0.86]) : FORE, { seg: 12, fold: bare ? 0 : 0.05 }), 'white', bare ? { ...SKIN, m: 'coat' } : S);
    const hand = (o) => { K.geo(loft([[-0.225, 0.004, 0, 0.026, 0.019], [-0.25, 0.006, 0, 0.031, 0.018], [-0.285, 0.008, 0, 0.041, 0.019], [-0.32, 0.01, 0, 0.041, 0.017], [-0.36, 0.014, 0.002, 0.036, 0.015], [-0.395, 0.018, 0.006, 0.028, 0.012], [-0.41, 0.02, 0.008, 0.01, 0.006]], { seg: 12, n: 2.6 }), o.c, o).geo(loft([[-0.255, 0.034, -0.004, 0.006, 0.006], [-0.275, 0.044, -0.008, 0.013, 0.011], [-0.31, 0.055, -0.014, 0.012, 0.01], [-0.338, 0.058, -0.018, 0.009, 0.008], [-0.346, 0.058, -0.019, 0.003, 0.003]], { seg: 8 }), o.c, o); };
    if (w === 'worker') { if (c === 'own') hand({ c: [38, 0.3, 0.42], ...CLOTH }); } else if (c === 3) hand({ c: 'white', ...SKIN, m: 'coat' });
  };
  return P;
}
/** What can be carried, in the right hand's frame. */
const HELD = { board: (K) => K.box(0.012, 0.32, 0.23, 0.075, -0.5, -0.03, [28, 0.36, 0.3], { bev: 0.004 }).box(0.006, 0.28, 0.2, 0.086, -0.49, -0.03, 'white', { bev: 0 }).box(0.014, 0.02, 0.08, 0.086, -0.21, -0.03, 'zinc'), radio: (K) => K.box(0.034, 0.12, 0.056, 0.02, -0.42, -0.02, 'black', { bev: 0.008 }).rod([0.02, -0.3, 0], [0.02, -0.17, 0], 0.005, 'black') };

/* ── Drawing them ───────────────────────────────────────────────────────── */
const code = (c) => { const q = hsl(...c); return [Math.sqrt(q.r), Math.sqrt(q.g), Math.sqrt(q.b), 1]; };
const KINDS = ['worker', 'guard', 'officer', 'driver']; const LIMBS = ['torso', 'head', 'thigh', 'shin', 'arm', 'fore']; const TINTS = ['aA', 'aB', 'aC', 'aD'];
/** One mesh per limb. The pieces that take the wearer's colours carry a region number; 0 keeps its own. */
function weld(fn) {
  const geos = []; for (const [c, r] of [['own', 0], [0, 1], [1, 2], [2, 3], [3, 4]]) { const K = new Kit(); fn(K, c); for (const p of K.parts.values()) for (const [key, bin] of p.bins) geos.push([bin.geometry(key.split('|')[0]), r]); }
  const n = geos.reduce((a, [g]) => a + g.attributes.position.count, 0); const out = new THREE.BufferGeometry(); const A = { position: [3, Float32Array], normal: [4, Int16Array], uvm: [2, Float32Array], tint: [4, Uint8Array], srf: [4, Uint8Array] };
  for (const [k, [w, T]] of Object.entries(A)) { const a = new T(n * w); let o = 0; for (const [g] of geos) { const q = g.attributes[k]; a.set(q.array.subarray(0, q.count * w), o); o += q.count * w; } out.setAttribute(k, new THREE.BufferAttribute(a, w, k !== 'position' && k !== 'uvm')); }
  const rg = new Float32Array(n); const idx = []; let o = 0; for (const [g, r] of geos) { const m = g.attributes.position.count; rg.fill(r, o, o + m); for (const i of g.index.array) idx.push(i + o); o += m; g.dispose(); } out.setAttribute('rg', new THREE.BufferAttribute(rg, 1)); out.setIndex(idx); return out;
}
/** Cloth and skin in the wearer's own colours; the dust belongs to the person, not to the ground walked over. */
function cloth() {
  const m = detailed(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, emissiveIntensity: 0 })); const make = m.onBeforeCompile; const key = m.customProgramCacheKey();
  m.onBeforeCompile = (s) => { make(s); s.vertexShader = s.vertexShader.replace('attribute vec2 uvm;', 'attribute vec4 aA; attribute vec4 aB; attribute vec4 aC; attribute vec4 aD; attribute float rg; attribute vec2 uvm;').replace('vWp=(modelMatrix*wq).xyz;', 'vWp=transformed+vec3(aA.w*613.0,0.0,aA.w*377.0); vTn.rgb*=rg<0.5?vec3(1.0):rg<1.5?aA.rgb:rg<2.5?aB.rgb:rg<3.5?aC.rgb:aD.rgb;'); };
  m.customProgramCacheKey = () => `people|${key}`; return m;
}
const E = new THREE.Euler(0, 0, 0, 'YZX'); const Q = new THREE.Quaternion(); const P = new V3(); const S = new V3(1, 1, 1); const mb = new M4(); const mt = new M4(); const ma = new M4(); const mc = new M4();
const mx = (m, x, y, z, ry = 0, rz = 0, rx = 0, s = 1) => m.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.setScalar(s));

/** Joint angles in radians. L is [thigh, knee, spread] for each leg, A is [shoulder, elbow, out, twist] for each arm. */
export const POSES = {
  stand: { L: [[0.03, 0.05, 0.05], [-0.04, 0.03, 0.06]], A: [[0.04, 0.18, 0.1, 0], [-0.03, 0.22, 0.1, 0]], lean: 0.01, look: [0.15, 0] },
  easy: { L: [[-0.05, 0.02, 0.04], [0.14, 0.24, 0.14]], A: [[0.3, 1.75, 0.18, -1.15], [0.3, 1.7, 0.18, 1.15]], lean: 0.02, look: [-0.3, -0.05] },
  board: { L: [[0.02, 0.04, 0.06], [0.03, 0.05, 0.08]], A: [[0.42, 1.35, 0.06, -0.35], [0.3, 1.5, 0.08, 0.5]], lean: 0.05, look: [0, -0.42], hold: 'board' },
  radio: { L: [[0, 0.03, 0.07], [0.02, 0.04, 0.07]], A: [[0.02, 0.2, 0.1, 0], [0.75, 2.25, 0.25, 0.35]], lean: 0.02, look: [-0.2, -0.06], hold: 'radio' },
  point: { L: [[0.05, 0.04, 0.05], [-0.1, 0.02, 0.08]], A: [[0.02, 0.16, 0.1, 0], [1.38, 0.1, 0.12, 0]], lean: 0.03, look: [0.05, 0.02] },
  halt: { L: [[0.05, 0.04, 0.07], [-0.08, 0.04, 0.09]], A: [[0.02, 0.2, 0.1, 0], [1.7, 1.15, 0.1, 0.1]], lean: 0, look: [0.02, 0.02] },
  hips: { L: [[0, 0.02, 0.09], [0.02, 0.03, 0.1]], A: [[-0.42, 1.35, 0.72, -0.9], [-0.42, 1.35, 0.72, 0.9]], lean: 0, look: [0.3, 0] },
  sit: { L: [[1.5, 1.42, 0.1], [1.46, 1.36, 0.12]], A: [[0.5, 0.75, 0.1, -0.2], [0.45, 0.8, 0.1, 0.2]], lean: 0.12, look: [0.1, -0.12], hip: 0.5 },
  type: { L: [[1.5, 1.45, 0.08], [1.48, 1.42, 0.1]], A: [[0.62, 0.98, 0.06, -0.25], [0.6, 1, 0.06, 0.25]], lean: 0.1, look: [0.02, -0.1], hip: 0.56 },
  squat: { L: [[2.2, 2.55, 0.22], [2.15, 2.5, 0.22]], A: [[1.15, 0.5, 0.05, -0.2], [1.1, 0.55, 0.05, 0.2]], lean: 0.42, look: [0.1, 0.3], hip: 0.2 },
};
const WALK = { L: [[0, 0, 0], [0, 0, 0]], A: [[0, 0, 0, 0], [0, 0, 0, 0]], lean: 0.05, look: [0, -0.03], hip: 0.9, sway: 0 };
/** One stride at phase `f`, written over and over into the same pose. */
export function stride(f, o = WALK) { const s = Math.sin(f); const c = Math.cos(f); const k = (q) => Math.max(0, Math.sin(q)) ** 1.5; const set = (a, ...v) => { for (let i = 0; i < v.length; i++) a[i] = v[i]; }; set(o.L[0], 0.42 * s, 0.12 + 0.75 * k(f + 1.1), 0.02); set(o.L[1], -0.42 * s, 0.12 + 0.75 * k(f + Math.PI + 1.1), 0.02); set(o.A[0], -0.4 * s, 0.32 - 0.12 * s, 0.08, 0); set(o.A[1], 0.4 * s, 0.32 + 0.12 * s, 0.08, 0); o.hip = 0.885 - 0.02 * c * c; o.sway = 0.05 * s; return o; }
const STRIDE = 1.42; // metres covered in one full cycle of both legs

/** Skin tones, from light to dark brown. */
const SKINS = [[24, 0.42, 0.34], [22, 0.44, 0.27], [26, 0.4, 0.4], [20, 0.4, 0.22]];
/** A person: place, heading, kind of clothes and colours [hue, saturation, lightness]. */
export const person = (o) => ({ x: 0, y: 0, z: 0, h: 0, kind: 'worker', pose: POSES.stand, size: 1, go: 0, ...o, cols: [code(o.top || [212, 0.36, 0.28]), code(o.legs || [214, 0.3, 0.2]), code(o.hat || [48, 0.9, 0.5]), code(SKINS[(o.skin || 0) % SKINS.length])] });

/** Everyone on the site, in one set of instanced limbs. begin(), add() each person, end(). */
export class Crowd {
  constructor(group, sun, dark) {
    this.mat = cloth(); this.sets = {}; const make = (g, n, m = this.mat) => { const x = new THREE.InstancedMesh(g, m, n); x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); x.count = 0; x.frustumCulled = false; x.receiveShadow = true; x.castShadow = false; group.add(x); return x; };
    for (const kind of KINDS) { const D = dress(kind); const S1 = this.sets[kind] = {}; for (const l of LIMBS) { const n = l === 'torso' || l === 'head' ? CAP : CAP * 2; const g = weld(D[l]); const A = TINTS.map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); S1[l] = { m: make(g, n), A }; } }
    this.held = Object.fromEntries(Object.entries(HELD).map(([k, fn]) => { const g = weld((K, c) => { if (c === 'own') fn(K); }); const A = TINTS.map((q) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); g.setAttribute(q, a); return a; }); return [k, { m: make(g, CAP), A }]; }));
    // The sun's shadow map is only redrawn when the plant changes, so people throw their own: a rough outline laid on the ground along the light.
    { const g = new THREE.LatheGeometry([[0.13, 0], [0.15, 0.5], [0.19, 0.95], [0.19, 1.15], [0.23, 1.38], [0.1, 1.48], [0.1, 1.68], [0.001, 1.74]].map(([a, b]) => new THREE.Vector2(a, b)), 10).scale(0.72, 1, 1); g.setAttribute('aY', new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 1).setUsage(THREE.DynamicDrawUsage)); this.shade = make(g, CAP * 4, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { d: { value: sun.clone().multiplyScalar(-1) }, k: { value: dark ? 0.42 : 0.5 }, c: { value: colorOf('black', 0.3) } }, vertexShader: 'attribute float aY; uniform vec3 d; varying float s; void main(){ vec4 p=modelMatrix*instanceMatrix*vec4(position,1.0); vec3 n=normalize(mat3(instanceMatrix)*normal); float h=max(p.y-aY,0.0); p.xyz+=d*(h/-d.y); p.y=aY+0.02; s=h; gl_Position=projectionMatrix*viewMatrix*p; if(dot(n,-d)<=0.0) gl_Position=vec4(2.0,2.0,2.0,1.0); gl_Position.z-=0.00006*gl_Position.w; }', fragmentShader: 'uniform vec3 c; uniform float k; varying float s; void main(){ gl_FragColor=vec4(c,k*(1.0-smoothstep(0.5,1.8,s)*0.45)); }' })); this.shade.renderOrder = 1; this.shade.userData.far = true; }
  }
  each(fn) { for (const k of KINDS) for (const l of LIMBS) fn(this.sets[k][l]); for (const k in this.held) fn(this.held[k]); }
  begin() { this.each((q) => { q.m.count = 0; }); this.shade.count = 0; }
  put(q, m, cols) { const i = q.m.count; if (i >= q.m.instanceMatrix.count) return; q.m.count = i + 1; q.m.setMatrixAt(i, m); for (let k = 0; k < 4; k++) q.A[k].array.set(cols[k], i * 4); }
  /** `far` leaves out the hands and what they hold. `lit` is false for someone indoors, who throws no shadow. */
  add(w, lit = true) {
    const S1 = this.sets[w.kind]; const p = w.walking ? stride((w.go / STRIDE) * TAU) : w.pose; mx(mb, w.x, w.y, w.z, w.h, 0, 0, w.size); const hip = p.hip ?? B.hip - 0.004;
    mt.multiplyMatrices(mb, mx(mc, 0, hip, 0, p.sway || 0, -p.lean)); this.put(S1.torso, mt, w.cols); ma.multiplyMatrices(mt, mx(mc, 0, B.neck, 0)); this.put(S1.head, ma.multiply(mx(mc, 0.012, 0.118, 0, p.look[0] + (w.turn || 0), p.look[1])), w.cols);
    for (let i = 0; i < 2; i++) { const z = i ? 1 : -1; const [th, kn, sp] = p.L[i]; ma.multiplyMatrices(mb, mx(mc, 0, hip - 0.005, z * B.hipZ, 0, th, -z * sp)); this.put(S1.thigh, ma, w.cols); this.put(S1.shin, ma.multiply(mx(mc, 0, -B.thigh, 0, 0, -kn)), w.cols); }
    for (let i = 0; i < 2; i++) { const z = i ? 1 : -1; const [sh, el, out, tw] = p.A[i]; ma.multiplyMatrices(mt, mx(mc, 0, B.sho, z * B.shoZ, 0, sh, -z * out)); this.put(S1.arm, ma, w.cols); this.put(S1.fore, ma.multiply(mx(mc, 0, -B.arm, 0, tw, el)), w.cols); if (i && p.hold) this.put(this.held[p.hold], ma, w.cols); }
    if (lit) { const n = this.shade.count; this.shade.count = n + 1; this.shade.setMatrixAt(n, mb.scale(S.set(1, Math.min(1, (hip + 0.8) / 1.7), 1))); this.shade.geometry.attributes.aY.array[n] = w.y; }
  }
  end() { this.each((q) => { q.m.visible = q.m.count > 0; if (!q.m.count) return; q.m.instanceMatrix.needsUpdate = true; for (const a of q.A) a.needsUpdate = true; }); this.shade.visible = this.shade.count > 0; this.shade.instanceMatrix.needsUpdate = true; this.shade.geometry.attributes.aY.needsUpdate = true; }
}

/**
 * Someone with a routine: a list of steps walked through again and again.
 * A step is { to:[x, z, y?], pose, wait, face, when }: walk there, turn to `face`, hold the pose for `wait` seconds;
 * `when()` keeps them waiting at the start of the step until it says yes (a lorry passing, nobody to serve).
 */
export class Routine {
  constructor(who, steps, r = Math.random) { this.w = who; this.s = steps; this.i = 0; this.t = 0; this.v = 1.05 + r() * 0.3; this.hold = false; const a = steps[0].to; if (a) { who.x = a[0]; who.z = a[1]; who.y = a[2] ?? who.y; } }
  tick(dt) {
    const w = this.w; const q = this.s[this.i]; const [x, z, y] = q.to || [w.x, w.z]; const dx = x - w.x; const dz = z - w.z; const d = Math.hypot(dx, dz); const turn = (h, k) => { const e = Math.atan2(Math.sin(h - w.h), Math.cos(h - w.h)); w.h += e * Math.min(1, dt * k); return Math.abs(e); };
    if (d > 0.04 && !this.there) { if (!this.off) { if (q.when && !q.when()) { w.walking = false; w.pose = q.idle || POSES.stand; return; } this.off = true; } const e = turn(Math.atan2(-dz, dx), 7); const s = Math.min(d, this.v * dt * (e > 0.9 ? 0.15 : 1)); w.x += (dx / d) * s; w.z += (dz / d) * s; if (y != null) w.y += (y - w.y) * Math.min(1, s / Math.max(d, 0.01)); w.go += s; w.walking = true; return; }
    this.there = true; w.walking = false; w.pose = typeof q.pose === 'function' ? q.pose() : q.pose || POSES.stand; if (q.face != null) turn(q.face, 5); this.t += dt; const wait = typeof q.wait === 'function' ? !q.wait() : this.t < (q.wait ?? 2); if (wait) return; this.t = 0; this.there = false; this.off = false; this.i = (this.i + 1) % this.s.length;
  }
}
