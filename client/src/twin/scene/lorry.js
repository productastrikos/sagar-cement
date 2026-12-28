// Lorries as they stand on an Indian cement yard: a 16-wheel drop-side lorry, a
// tractor with a three-axle cement bulker, and an eight-wheel tipper. Own design,
// no maker's badge. Every piece is built in the frame of its front axle (x = 0,
// nose towards +x, road at y = 0), so the same pieces serve the parked ones
// (lorry() in parts.js) and the ones that drive (trucks.js), where wheels, tipping
// body, tailboard and ram are nodes of their own. Shapes marked {fine} are only
// drawn close up. Paint that differs per lorry is put on the `coat` material.
import { colorOf } from './materials';

const TAU = Math.PI * 2; const F = { fine: 1 };
const PANE = [204, 0.24, 0.13]; const GLASS = { r: 0.07, mt: 0.5, d: 0.12, s: 'noise', bev: 0 };
const C = { m: 'coat' }; // own paint; a parked lorry has its colour mixed in instead

/** Where the wheels are: [x, steers, twin tyres]. For the bulker the second list hangs on the trailer, measured from the king pin. */
export const AXLES = { rigid: [[0, 1, 0], [-1.85, 1, 0], [-5.55, 0, 1], [-6.9, 0, 1], [-8.25, 0, 1]], trailer: [[0, 1, 0], [-3.6, 0, 1]], semi: [[-6.9, 0, 1], [-8.2, 0, 1], [-9.5, 0, 1]], tipper: [[0, 1, 0], [-1.75, 1, 0], [-4.87, 0, 1], [-6.22, 0, 1]] };
export const WHEEL = { r: 0.51, single: 1.05, twin: 0.93, w: 0.27 };
/** Floor the bags stand on: front end, length, width, height above the road. */
export const DECK = { x0: -1.02, len: 9.38, w: 2.42, y: 1.37 };
/** Tipping body: hinge, length ahead of the hinge, where the ram pushes, how far it lifts. */
export const BODY = { hinge: [-7.55, 1.2], len: 6.5, over: 0.62, ramFoot: [-1.52, 0.95], ramHead: [6.18, 0.42], up: 0.84 };

const bolt = (K, x, y, z, r = 0.016, ax = 'z') => K.lie(r, 0.02, x, y, z, 'zinc', { axis: ax, seg: 6, ...F });

/** One wheel on the z axis, centred on the hub, outer face towards +z. Twin tyres sit inboard of it. */
export function wheel(K, twin) {
  const r = WHEEL.r; const w = WHEEL.w; const tyre = (z) => {
    K.turn([[0.29, -w / 2 + 0.03], [0.34, -w / 2], [0.44, -w / 2 - 0.004], [0.485, -w / 2 + 0.03], [r - 0.012, -w / 2 + 0.055], [r - 0.006, 0], [r - 0.012, w / 2 - 0.055], [0.485, w / 2 - 0.03], [0.44, w / 2 + 0.004], [0.34, w / 2], [0.29, w / 2 - 0.03]], 0, 0, z, 'rubber', { axis: 'z', seg: 44, smooth: true });
    // Tread: three ribs with lugs cut into the shoulders.
    for (const q of [-0.052, 0, 0.052]) K.turn([[r - 0.012, -0.018], [r + 0.004, -0.016], [r + 0.004, 0.016], [r - 0.012, 0.018]], 0, 0, z + q, 'rubber', { axis: 'z', seg: 44, k: 0.8, ...F }); for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; for (const s of [-1, 1]) K.at(0, 0, z, 0, () => K.box(0.05, 0.022, 0.05, 0, r - 0.017, s * 0.098, 'rubber', { bev: 0, k: 0.75, ...F }), 0, a + (s > 0 ? 0.04 : 0)); }
    K.turn([[0.405, w / 2 - 0.004], [0.41, w / 2 + 0.008], [0.425, w / 2 + 0.008], [0.43, w / 2 - 0.002]], 0, 0, z, 'rubber', { axis: 'z', seg: 40, k: 1.6, ...F });
  };
  tyre(0); if (twin) tyre(-0.33); const o = { axis: 'z', seg: 32 };
  if (twin) K.turn([[0.12, 0.02], [0.17, 0.02], [0.19, -0.1], [0.27, -0.12], [0.3, -0.02], [0.315, w / 2 - 0.02], [0.285, w / 2 - 0.02]], 0, 0, 0, 'zinc', o).lie(0.13, 0.3, 0, 0, 0.02, 'cast', { axis: 'z', seg: 18 }).lie(0.09, 0.04, 0, 0, 0.18, 'black', { axis: 'z', seg: 14 });
  else K.turn([[0.1, 0.11], [0.18, 0.11], [0.2, 0.07], [0.26, 0.05], [0.3, 0.1], [0.315, w / 2 - 0.02], [0.285, w / 2 - 0.02]], 0, 0, 0, 'zinc', o).lie(0.095, 0.2, 0, 0, 0.09, 'cast', { axis: 'z', seg: 18 });
  const nz = twin ? 0.028 : 0.118; for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; K.lie(0.017, 0.045, Math.cos(a) * 0.148, Math.sin(a) * 0.148, nz + 0.012, 'steel', { axis: 'z', seg: 6, ...F }); const b = a + 0.31; if (i % 2 === 0) K.lie(0.03, 0.012, Math.cos(b) * 0.232, Math.sin(b) * 0.232, twin ? -0.112 : 0.062, 'black', { axis: 'z', seg: 12, ...F }); }
  K.lie(0.006, 0.09, 0.27, 0.03, w / 2 - 0.05, 'zinc', { axis: 'z', seg: 6, ...F }); return K;
}

/** Leaf spring pack with shackles and U-bolts, along x. */
function spring(K, x, z, len = 1.25, y = 0.72) {
  for (let i = 0; i < 7; i++) { const l = len * (1 - i * 0.115); const sag = 0.05 * (l / len) ** 2; for (const s of [-1, 1]) K.beam([x, y - 0.075 - i * 0.017, z], [x + (s * l) / 2, y - 0.075 - i * 0.017 + sag, z], 0.013, 'cast', { t2: 0.08, ...(i ? F : {}) }); } K.box(0.2, 0.15, 0.11, x, y - 0.21, z, 'cast'); for (const q of [-0.075, 0.075]) K.box(0.018, 0.26, 0.12, x + q, y - 0.24, z, 'zinc', F); for (const s of [-1, 1]) K.box(0.09, 0.14, 0.12, x + (s * len) / 2, y - 0.05, z, 'cast');
}
/** Axle beams, differential, hubs' brake drums and springs for a list of axles. */
function running(K, axles, o = {}) {
  for (const [x, steer, twin] of axles) { const y = WHEEL.r; K.lie(steer ? 0.055 : 0.085, 1.7, x, y - (steer ? 0.05 : 0), 0, 'cast', { axis: 'z', seg: 12 }); if (!steer && !o.dead) K.ball(0.21, x, y, 0, 'cast', { seg: 16 }).lie(0.15, 0.16, x + 0.18, y, 0, 'cast', { axis: 'x', seg: 14 }); for (const s of [-1, 1]) { K.lie(0.2, 0.16, x, y, s * (twin ? 0.62 : 0.84), 'cast', { axis: 'z', seg: 20 }); spring(K, x, s * 0.5, steer ? 1.3 : 1.15, 0.78); K.lie(0.055, 0.2, x - 0.24, y + 0.16, s * 0.68, 'black', { axis: 'z', seg: 10, ...F }); } }
  const d = axles.filter((a) => !a[1]); if (!o.dead && d.length) { K.rod([-0.35, 0.78, 0], [d[0][0] + 0.3, 0.55, 0], 0.055, 'cast', { seg: 10 }); for (let i = 1; i < d.length; i++) K.rod([d[i - 1][0] - 0.1, 0.56, 0], [d[i][0] + 0.26, 0.54, 0], 0.05, 'cast', { seg: 8 }); }
}
/** Chassis: two channel rails, cross members with their bolts. */
function rails(K, x0, x1, y = 0.93) { for (const s of [-1, 1]) { K.sec([x1, y, s * 0.42], [x0, y, s * 0.42], 0.27, 'black', { kind: 'c' }); for (let x = x1 + 0.4; x < x0; x += 0.62) for (const q of [-0.07, 0.07]) bolt(K, x, y + q, s * 0.5); } for (let x = x1 + 0.25; x < x0; x += 1.15) K.box(0.07, 0.2, 0.8, x, y - 0.1, 0, 'black'); K.rod([x1 + 0.2, y + 0.09, 0.3], [x0, y + 0.09, 0.3], 0.013, 'copper', F).rod([x1 + 0.2, y + 0.06, 0.26], [x0, y + 0.06, 0.26], 0.018, 'rubber', F).rod([x1 + 0.2, y + 0.06, -0.28], [x0, y + 0.06, -0.28], 0.022, 'black', F); }
/** Curved mudguard over a wheel, with its flap. */
function guard(K, x, z, w, r = 0.63, a0 = 0.25, a1 = 2.9, flap = true) { const n = 12; for (let i = 0; i < n; i++) { const a = a0 + ((a1 - a0) * i) / n; const b = a0 + ((a1 - a0) * (i + 1)) / n; K.at(0, 0, z, 0, () => K.beam([x + Math.cos(a) * r, WHEEL.r + Math.sin(a) * r, 0], [x + Math.cos(b) * r, WHEEL.r + Math.sin(b) * r, 0], 0.014, 'rubber', { t2: w, k: 1.5 })); } if (flap) K.box(0.014, 0.42, w, x - r - 0.02, 0.2, z, 'rubber', { bev: 0, k: 1.2 }).box(0.02, 0.05, w * 0.96, x - r - 0.024, 0.6, z, 'zinc', F).box(0.006, 0.07, w * 0.5, x - r - 0.03, 0.36, z, 'white', { bev: 0, ...F }); }
function sideGuard(K, x0, x1) { for (const s of [-1, 1]) { for (const y of [0.52, 0.78]) K.box(x0 - x1, 0.1, 0.03, (x0 + x1) / 2, y, s * 1.17, 'zinc'); for (let x = x1 + 0.15; x <= x0; x += (x0 - x1 - 0.3) / 2) { K.box(0.05, 0.5, 0.05, x, 0.48, s * 1.13, 'black'); for (const y of [0.57, 0.83]) bolt(K, x, y, s * 1.19); } } }
/** Fuel tank on straps, battery box, air reservoirs, urea tank. */
function services(K, x, o = {}) {
  K.lie(0.31, 1.15, x, 0.74, -0.88, 'zinc', { seg: 28 }).lie(0.315, 0.02, x - 0.575, 0.74, -0.88, 'steel', { seg: 28 }).lie(0.315, 0.02, x + 0.575, 0.74, -0.88, 'steel', { seg: 28 }).cyl(0.055, 0.055, 0.06, x + 0.3, 1.02, -0.98, 'black', { seg: 14 }); for (const q of [-0.34, 0.34]) K.band(0.312, 0.05, 0.012, x + q, 0.74, -0.88, 'black', { axis: 'x', seg: 28 }).box(0.05, 0.36, 0.1, x + q, 0.62, -0.53, 'black');
  K.box(0.62, 0.42, 0.5, x + 0.1, 0.54, 0.88, 'black', { bev: 0.015 }).box(0.6, 0.02, 0.48, x + 0.1, 0.965, 0.88, 'rubber', { s: 'tread', ...F }); for (const q of [-0.2, 0.4]) K.box(0.03, 0.12, 0.02, x + q, 0.74, 1.14, 'zinc', F); if (o.air !== false) for (const q of [0, 0.27]) K.lie(0.115, 0.7, x - 0.75, 0.62 + q, 0.86, 'black', { seg: 16, k: 1.8 }).ball(0.115, x - 0.4, 0.62 + q, 0.86, 'black', { seg: 12, k: 1.8 }).ball(0.115, x - 1.1, 0.62 + q, 0.86, 'black', { seg: 12, k: 1.8 });
}

/** Tilt cab over the front axle. n = nose x. */
export function cabin(K, n, { sleeper = 0, deco = 1 } = {}) {
  const W = 2.36; const h = W / 2; const b = n - 2.02 - sleeper; const f0 = 1.02; // floor
  const side = [[b, f0], [n - 0.03, f0], [n, 1.2], [n - 0.03, 1.78], [n - 0.3, 2.66], [n - 0.46, 2.84], [n - 0.8, 2.93], [b + 0.16, 2.93], [b, 2.8]];
  // Shell in slices, so the shoulders and the roof edges are eased in towards the sides.
  K.ext(side, W - 0.16, 0, 0, 0, 'z', 'white', C); for (const s of [-1, 1]) K.ext(side.map(([x, y]) => [x + (x > n - 1 ? -0.035 : 0.02), y > 2.6 ? y - 0.05 : y]), 0.09, 0, 0, s * (h - 0.05), 'z', 'white', C);
  // Windscreen with its rubber, set just proud of the rake.
  const lean = Math.atan2(0.27, 0.88); K.at(n - 0.165, 2.2, 0, 0, () => { K.box(0.03, 0.94, W - 0.14, 0.012, -0.47, 0, 'rubber', { bev: 0.01 }).box(0.03, 0.84, W - 0.26, 0.022, -0.42, 0, PANE, GLASS); K.box(0.012, 0.09, W - 0.28, 0.036, 0.31, 0, 'black', { r: 0.2, ...F }); for (const s of [-1, 1]) { K.rod([0.05, -0.47, s * 0.12], [0.056, -0.16, s * 0.42], 0.008, 'black', { seg: 5, ...F }).beam([0.05, -0.4, s * 0.16], [0.05, 0.12, s * 0.62], 0.014, 'black', F).ball(0.022, 0.045, -0.47, s * 0.12, 'black', { seg: 8, ...F }); } }, 0, lean);
  // Grille, name panel left blank, bumper with lamps, steps.
  K.box(0.03, 0.4, 1.62, n - 0.005, 1.24, 0, 'black', { bev: 0.01 }); for (let i = 0; i < 6; i++) K.box(0.03, 0.022, 1.56, n + 0.014, 1.285 + i * 0.062, 0, 'zinc', { bev: 0.006 }); for (const z of [-0.5, 0, 0.5]) K.box(0.012, 0.36, 0.02, n + 0.02, 1.26, z, 'black', F); K.box(0.02, 0.055, 1.66, n - 0.002, 1.68, 0, 'zinc', { bev: 0.006 });
  K.ext([[n - 0.36, 0.42], [n - 0.02, 0.42], [n + 0.045, 0.5], [n + 0.045, 0.86], [n, 1.0], [n - 0.36, 1.0]], 2.42, 0, 0, 0, 'z', deco ? 'white' : 'black', deco ? C : {}).box(0.02, 0.1, 1.5, n + 0.046, 0.46, 0, 'black').box(0.05, 0.12, 0.12, n + 0.05, 0.62, 0.42, 'cast').box(0.05, 0.12, 0.12, n + 0.05, 0.62, -0.42, 'cast');
  for (const s of [-1, 1]) {
    K.box(0.05, 0.25, 0.46, n + 0.03, 0.66, s * 0.94, 'black', { bev: 0.02 }); for (const [q, r] of [[0.86, 0.085], [1.05, 0.07]]) K.lie(r + 0.012, 0.03, n + 0.055, 0.79, s * q, 'zinc', { seg: 24 }).turn([[r, 0], [r * 0.93, 0.014], [r * 0.6, 0.026], [0, 0.031]], n + 0.068, 0.79, s * q, [205, 0.06, 0.62], { axis: 'x', seg: 24, r: 0.06, mt: 0.55, d: 0.2, s: 'noise' }).lie(r * 0.42, 0.008, n + 0.064, 0.79, s * q, 'white', { seg: 14, ...F }); K.lie(0.055, 0.03, n + 0.055, 0.55, s * 0.72, 'zinc', { seg: 18 });
    // Door: seam all round, window with frame, handle, hinges, grab rail, steps.
    const z = s * (h + 0.003); const d0 = n - 1.42; const d1 = n - 0.42; const seam = (x0, y0, x1, y1) => K.beam([x0, y0, z], [x1, y1, z], 0.012, 'black', { t2: 0.008, ...F }); seam(d0, 1.1, d0, 2.72); seam(d0, 2.72, d1 - 0.02, 2.72); seam(d1 - 0.02, 2.72, d1 + 0.2, 1.9); seam(d1 + 0.2, 1.9, d1 + 0.2, 1.1); seam(d1 + 0.2, 1.1, d0, 1.1);
    const win = [[d0 + 0.07, 1.86], [d1 + 0.14, 1.86], [d1 - 0.05, 2.63], [d0 + 0.07, 2.63]]; K.plate(win.map(([x, y]) => [x + (x < d0 + 0.2 ? -0.035 : 0.035), y + (y < 2 ? -0.035 : 0.035)]), 0.012, 0, 0, z, 'rubber').plate(win, 0.02, 0, 0, z, PANE, GLASS).box(0.016, 0.74, 0.012, d1 - 0.12, 1.87, z + s * 0.008, 'rubber', F).box(0.15, 0.035, 0.03, d0 + 0.14, 1.62, z + s * 0.015, 'black').box(0.19, 0.075, 0.008, d0 + 0.14, 1.6, z, 'black', F); for (const y of [1.3, 1.72, 2.3]) K.box(0.05, 0.09, 0.03, d1 + (y > 2 ? 0.1 : 0.21), y, z + s * 0.01, 'white', { ...C, ...F });
    K.pipe([[d0 - 0.09, 1.35, z + s * 0.01], [d0 - 0.09, 1.35, z + s * 0.07], [d0 - 0.09, 2.3, z + s * 0.07], [d0 - 0.09, 2.3, z + s * 0.01]], 0.014, 'black', { bend: 0.04, seg: 7 }).box(0.5, 0.56, 0.16, n - 0.62, 0.44, s * 1.08, 'black', { bev: 0.02 }); for (const y of [0.5, 0.78]) K.box(0.42, 0.03, 0.2, n - 0.62, y, s * 1.1, 'zinc', { s: 'tread' }).box(0.42, 0.18, 0.012, n - 0.62, y + 0.06, s * 1.163, 'rubber', { bev: 0, ...F });
    // Corner panel, side repeater, wheel arch lip.
    K.box(0.16, 0.52, 0.02, n - 0.1, 1.22, s * (h + 0.004), 'white', { ...C, bev: 0.004 }).box(0.1, 0.05, 0.02, n - 0.12, 1.5, s * (h + 0.016), [28, 0.9, 0.42]); K.box(1.1, 0.05, 0.1, -0.02, 1.0, s * (h - 0.02), 'rubber', { k: 1.5 });
    // Mirrors: main and wide-angle on a tube arm, kerb mirror over the door.
    K.pipe([[n - 0.3, 2.52, s * (h - 0.03)], [n - 0.08, 2.56, s * (h + 0.26)], [n - 0.08, 1.86, s * (h + 0.26)], [n - 0.22, 1.8, s * (h - 0.02)]], 0.013, 'black', { bend: 0.07, seg: 7 }).box(0.09, 0.4, 0.2, n - 0.1, 2.1, s * (h + 0.27), 'black', { bev: 0.03 }).box(0.006, 0.34, 0.165, n - 0.148, 2.13, s * (h + 0.27), 'polished', { r: 0.03 }).box(0.09, 0.19, 0.2, n - 0.1, 1.88, s * (h + 0.27), 'black', { bev: 0.03 }).box(0.006, 0.15, 0.165, n - 0.148, 1.9, s * (h + 0.27), 'polished', { r: 0.03 });
    // Painted bands along the cab, two colours.
    if (deco) K.box(1.98 + sleeper, 0.07, 0.004, b + 1 + sleeper / 2, 1.5, s * (h + 0.0035), [44, 0.75, 0.55], { bev: 0 }).box(1.98 + sleeper, 0.03, 0.004, b + 1 + sleeper / 2, 1.44, s * (h + 0.0035), 'white', { bev: 0 });
  }
  // Sun visor, marker lamps, horns, roof carrier.
  K.ext([[n - 0.32, 2.66], [n - 0.06, 2.52], [n - 0.05, 2.545], [n - 0.31, 2.7]], W - 0.18, 0, 0, 0, 'z', deco ? 'white' : 'black', deco ? { ...C, k: 0.8 } : {}); for (const z of [-0.9, 0, 0.9]) K.box(0.22, 0.02, 0.02, n - 0.24, 2.68, z, 'black', F); for (const z of [-1, -0.5, 0, 0.5, 1]) K.box(0.05, 0.04, 0.09, n - 0.53, 2.86, z * 0.95, 'black', { bev: 0.01 }); for (const z of [-0.3, -0.12]) K.turn([[0.018, 0], [0.022, 0.24], [0.06, 0.4], [0.075, 0.42]], n - 1, 2.99, z, 'zinc', { axis: 'x', seg: 14, ...F });
  for (const s of [-1, 1]) K.rod([b + 0.2, 3.09, s * 0.92], [n - 0.8, 3.09, s * 0.92], 0.017, 'zinc'); for (let i = 0; i < 5; i++) K.rod([b + 0.2 + i * 0.27, 3.09, -0.92], [b + 0.2 + i * 0.27, 3.09, 0.92], 0.014, 'zinc'); for (const x of [b + 0.2, n - 0.8]) for (const z of [-0.92, 0.92]) K.rod([x, 2.92, z], [x, 3.09, z], 0.017, 'zinc');
  // Behind and under: rear window, air intake, exhaust, engine, tilt lock, front guards.
  K.box(0.02, 0.4, 1.1, b - 0.005, 2.15, 0, PANE, GLASS).box(0.24, 1.5, 0.3, b - 0.17, 1.3, 0.94, 'black', { bev: 0.03 }).box(0.26, 0.3, 0.34, b - 0.17, 2.7, 0.94, 'black', { bev: 0.03 }); for (let i = 0; i < 6; i++) K.box(0.01, 0.015, 0.28, b - 0.3, 2.74 + i * 0.04, 0.94, 'zinc', F); K.cyl(0.055, 0.055, 1.9, b - 0.15, 1.2, -0.98, 'zinc', { seg: 14 }).cyl(0.075, 0.075, 0.9, b - 0.15, 1.5, -0.98, 'steel', { seg: 16 }); K.box(1.3, 0.62, 0.8, n - 1.05, 0.62, 0, 'cast', { bev: 0.04 }).lie(0.28, 0.1, n - 0.34, 0.95, 0, 'black', { seg: 18 }); for (const s of [-1, 1]) guard(K, 0, s * WHEEL.single, 0.34, 0.62, 0.35, 2.85); K.box(0.07, 0.06, 2.4, n - 0.45, 0.42, 0, 'black');
}

/** Number plate blank at x, facing ±x. The characters are drawn on it by trucks.js. */
export const PLATES = { rigid: { front: [1.52, 0.6], back: [-10.57, 0.62] }, trailer: { front: [1.47, 0.6], back: [-10.83, 0.66] }, tipper: { front: [1.42, 0.6], back: [-8.13, 0.64] } };
const plateAt = (K, x, y, s) => K.box(0.012, 0.13, 0.54, x, y, 0, [47, 0.88, 0.5], { bev: 0.003 }).box(0.008, 0.15, 0.56, x - s * 0.006, y - 0.01, 0, 'black', { bev: 0 });

/** Tail: under-run bar, lamp clusters, reflectors, red and white tape. */
function tail(K, x, w = 2.4, y = 0.9) { K.box(0.1, 0.12, w, x + 0.06, 0.47, 0, 'zinc'); for (const s of [-1, 1]) K.box(0.08, 0.42, 0.08, x + 0.1, 0.55, s * 0.55, 'black').box(0.05, 0.16, 0.42, x + 0.02, y - 0.24, s * 0.9, 'black', { bev: 0.015 }).lie(0.035, 0.012, x - 0.008, 0.53, s * 1.05, 'red', { seg: 16 }); for (let i = 0; i < 8; i++) K.box(0.006, 0.05, w / 8 - 0.02, x - 0.002, 0.505, -w / 2 + (w / 8) * (i + 0.5), i % 2 ? 'white' : 'red', { bev: 0 }); }
/** Lamps that switch: tail lamps, indicators, headlamps. `k` picks which. */
export function lamps(K, k, kind) {
  const g = (c, x, y, z, sx) => K.box(0.014, 0.085, 0.11, x + sx * 0.006, y, z, c, { m: 'glow', bev: 0 }); const nose = { rigid: 1.45, trailer: 1.4, tipper: 1.35 }[kind]; const back = { rigid: [-10.53, 0.695], semi: [-10.78, 0.695], tipper: [-8.09, 0.695] }[kind];
  if (k === 'tail' && back) for (const s of [-1, 1]) { g([2, 0.92, 0.42], back[0], back[1], s * 1.02, -1); K.box(0.014, 0.085, 0.07, back[0] - 0.006, back[1], s * 0.9, [2, 0.92, 0.36], { m: 'glow', bev: 0 }); }
  if (k === 'left' || k === 'right') { const s = k === 'left' ? -1 : 1; if (back) g([28, 0.95, 0.45], back[0], back[1], s * 0.78, -1); if (nose) { K.box(0.014, 0.07, 0.12, nose + 0.052, 0.92, s * 1.06, [28, 0.95, 0.45], { m: 'glow', bev: 0 }); K.box(0.07, 0.04, 0.012, nose - 0.12, 1.505, s * 1.208, [28, 0.95, 0.45], { m: 'glow', bev: 0 }); } }
  if (k === 'head' && nose) for (const s of [-1, 1]) { K.lie(0.06, 0.006, nose + 0.102, 0.79, s * 0.86, [44, 0.5, 0.82], { m: 'glow', seg: 18 }).lie(0.045, 0.006, nose + 0.1, 0.79, s * 1.05, [44, 0.5, 0.7], { m: 'glow', seg: 18 }); for (const z of [-1, -0.5, 0, 0.5, 1]) if (s > 0) K.box(0.012, 0.028, 0.07, nose - 0.5, 2.866, z * 0.95, [26, 0.95, 0.5], { m: 'glow', bev: 0 }); }
}

/** 16-wheel chassis with its drop-side body. */
export function rigid(K) {
  const n = 1.45; const x1 = -10.5; cabin(K, n); rails(K, 0.9, x1 + 0.1); running(K, AXLES.rigid); services(K, -3.75); sideGuard(K, -4.5, -4.95); for (const s of [-1, 1]) { guard(K, -1.85, s * WHEEL.single, 0.34); for (const x of [-5.55, -6.9, -8.25]) K.box(1.1, 0.02, 0.62, x, 1.115, s * WHEEL.twin, 'rubber', { bev: 0, k: 1.5 }); K.box(0.014, 0.5, 0.62, -9.02, 0.2, s * WHEEL.twin, 'rubber', { bev: 0, k: 1.2 }).box(0.006, 0.09, 0.4, -9.03, 0.36, s * WHEEL.twin, 'white', { bev: 0, ...F }); }
  K.at(-2.9, 0.75, 0.62, 0, () => wheel(K, false)); // spare, on its carrier
  // Floor: cross bearers, plank deck with worn steel strips, side rave.
  const L = 9.62; const cx = -0.86 - L / 2; for (let i = 0; i < 15; i++) K.sec([cx - L / 2 + 0.2 + i * ((L - 0.4) / 14), 1.17, -1.2], [cx - L / 2 + 0.2 + i * ((L - 0.4) / 14), 1.17, 1.2], 0.1, 'black', { kind: 'c' }); for (let i = 0; i < 9; i++) K.box(L, 0.045, 0.262, cx, 1.225, -1.074 + i * 0.2685, 'wood', { bev: 0.006, k: 0.72 + ((i * 7) % 5) * 0.09 }); for (let i = 0; i < 5; i++) K.box(L, 0.006, 0.05, cx, 1.268, -0.94 + i * 0.47, 'steel', { bev: 0 });
  // Headboard with ladder frame, tie rail.
  K.box(0.06, 1.75, 2.44, -0.88, 1.27, 0, 'white', C); for (let i = 0; i < 6; i++) K.box(0.05, 1.75, 0.06, -0.83, 1.27, -1.1 + i * 0.44, 'white', { ...C, k: 0.8 }); K.box(0.09, 0.07, 2.5, -0.87, 3.0, 0, 'white', { ...C, k: 0.8 }).box(0.02, 0.24, 1.9, -0.842, 2.55, 0, [44, 0.75, 0.55]);
  for (const s of [-1, 1]) {
    const z = s * 1.235; K.sec([cx - L / 2, 1.2, z], [cx + L / 2, 1.2, z], 0.13, 'white', { kind: 'c', ...C, k: 0.7 });
    // Four drop boards a side on hinges, posts between, a latch at each end.
    for (let i = 0; i < 4; i++) { const w = L / 4 - 0.08; const x = cx - L / 2 + (L / 4) * (i + 0.5); K.box(w, 0.6, 0.035, x, 1.29, z, 'white', C); for (const y of [1.32, 1.48, 1.64, 1.8]) K.box(w - 0.04, 0.05, 0.02, x, y, z + s * 0.024, 'white', { ...C, k: 0.86 }); K.box(w - 0.3, 0.1, 0.004, x, 1.535, z + s * 0.021, [44, 0.75, 0.55], { bev: 0 }).box(w - 0.02, 0.045, 0.06, x, 1.885, z, 'white', { ...C, k: 0.8 }); for (const q of [-0.36, 0, 0.36]) K.lie(0.022, 0.11, x + q * w, 1.285, z + s * 0.03, 'zinc', { seg: 10, ...F }).box(0.05, 0.2, 0.012, x + q * w, 1.29, z + s * 0.03, 'zinc', F); for (const q of [-1, 1]) K.box(0.035, 0.18, 0.03, x + q * (w / 2 - 0.05), 1.69, z + s * 0.045, 'zinc', F).rod([x + q * (w / 2 - 0.05), 1.7, z + s * 0.07], [x + q * (w / 2 - 0.05), 1.83, z + s * 0.09], 0.01, 'steel', { seg: 6, ...F }); }
    for (let i = 0; i <= 4; i++) { const x = cx - L / 2 + (L / 4) * i; K.box(0.08, 0.78, 0.07, Math.min(-0.92, Math.max(x1 + 0.02, x)), 1.2, z, 'white', { ...C, k: 0.72 }); } for (let i = 0; i < 12; i++) K.pipe([[cx - L / 2 + 0.5 + i * 0.78, 1.14, z], [cx - L / 2 + 0.5 + i * 0.78, 1.03, z + s * 0.03], [cx - L / 2 + 0.6 + i * 0.78, 1.03, z + s * 0.03], [cx - L / 2 + 0.6 + i * 0.78, 1.14, z]], 0.008, 'zinc', { bend: 0.03, seg: 5, ...F });
    for (let i = 0; i < 9; i++) K.box(0.28, 0.045, 0.004, cx - L / 2 + 0.6 + i * 1.05, 1.17, z + s * 0.058, i % 2 ? 'white' : 'red', { bev: 0 });
  }
  K.box(0.035, 0.6, 2.4, x1 + 0.02, 1.29, 0, 'white', C); for (const y of [1.36, 1.56, 1.76]) K.box(0.02, 0.05, 2.34, x1 - 0.004, y, 0, 'white', { ...C, k: 0.86 }); for (const z of [-0.8, 0, 0.8]) K.box(0.012, 0.22, 0.05, x1 - 0.008, 1.28, z, 'zinc', F); tail(K, x1); K.box(0.05, 0.13, 2.4, x1 + 0.03, 1.1, 0, 'black'); plateAt(K, n + 0.055, 0.6, 1); plateAt(K, x1 - 0.045, 0.62, -1); K.box(0.04, 0.2, 0.62, x1 - 0.015, 0.59, 0, 'black');
}

/** Tractor unit with fifth wheel, air lines and the blower that empties the bulker. */
export function tractor(K) {
  const n = 1.4; cabin(K, n, { sleeper: 0.28 }); rails(K, 0.9, -4.5); running(K, AXLES.trailer); services(K, -1.95, { air: false }); for (const s of [-1, 1]) guard(K, -3.6, s * WHEEL.twin, 0.62, 0.64, 0.5, 2.64);
  K.box(1.1, 0.05, 0.9, -3.3, 1.07, 0, 'black').turn([[0.09, 0], [0.46, 0], [0.46, 0.05], [0.09, 0.05]], -3.3, 1.16, 0, 'greased', { seg: 36 }).box(0.3, 0.1, 1, -3.3, 1.08, 0, 'cast'); for (const s of [-1, 1]) K.pipe([[-1.05, 1.7, s * 0.2], [-1.35, 1.25, s * 0.2], [-1.9, 1.75, s * 0.14], [-2.42, 1.62, s * 0.2]], 0.016, s > 0 ? 'red' : 'motor', { bend: 0.24, seg: 7 }); K.pipe([[-1.05, 1.62, 0], [-1.5, 1.2, 0.05], [-2.1, 1.66, 0], [-2.42, 1.62, 0]], 0.02, 'black', { bend: 0.24, seg: 7 });
  K.box(0.6, 0.45, 0.6, -2.55, 0.5, 0.86, 'cast', { bev: 0.03 }).lie(0.17, 0.44, -2.55, 0.72, 1.2, 'cast', { seg: 18 }).box(0.9, 0.03, 2, -1.5, 1.1, 0, 'tread'); plateAt(K, n + 0.055, 0.6, 1); K.box(0.06, 0.1, 2.3, -4.5, 0.86, 0, 'black');
}
/** Three-axle cement bulker, from its king pin: barrel with ring stiffeners, three aerated cones, walkway with manholes, discharge line. */
export function bulker(K) {
  const x0 = 0.86; const x1 = -10.62; const L = x0 - x1; const cy = 2.5; const r = 1.17; const c = 'white'; const cx = (x0 + x1) / 2;
  K.turn([[r, 0], [r, L - 0.9]], x1 + 0.45, cy, 0, c, { axis: 'x', seg: 56, r: 0.36 }); K.turn([[r, 0], [r * 0.94, 0.2], [r * 0.72, 0.36], [r * 0.36, 0.44], [0, 0.46]], x0 - 0.45, cy, 0, c, { axis: 'x', seg: 48, smooth: true, r: 0.36 }).turn([[0, -0.46], [r * 0.36, -0.44], [r * 0.72, -0.36], [r * 0.94, -0.2], [r, 0]], x1 + 0.45, cy, 0, c, { axis: 'x', seg: 48, smooth: true, r: 0.36 });
  for (let i = 0; i < 11; i++) { const x = x1 + 0.45 + ((L - 0.9) * i) / 10; K.band(r, i % 5 === 0 ? 0.1 : 0.055, i % 5 === 0 ? 0.05 : 0.035, x, cy, 0, c, { axis: 'x', seg: 56, k: 0.9 }); }
  for (const s of [-1, 1]) K.box(L - 1.6, 0.34, 0.006, cx, cy - 0.1, s * (r + 0.004), 'motor', { bev: 0 }).box(L - 1.6, 0.07, 0.006, cx, cy - 0.24, s * (r + 0.005), [44, 0.75, 0.55], { bev: 0 }); K.sign('BULK CEMENT', 3.4, 0.3, cx + 1.2, cy - 0.08, r + 0.012, { fg: 'white' }); K.sign('BULK CEMENT', 3.4, 0.3, cx + 1.2, cy - 0.08, -r - 0.012, { fg: 'white', ry: Math.PI });
  for (const x of [-1.9, -5.15, -8.4]) { const q = x > -7 ? 1 : 0.72; K.funnel(0.34, 0.34, 2.5, 1.75, 1.02 * q, x, cy - 0.72 - 1.02 * q, 0, c, { r: 0.4 }).cyl(0.2, 0.2, 0.16, x, cy - 0.86 - 1.02 * q, 0, 'zinc', { seg: 20 }).cyl(0.15, 0.17, 0.12, x, cy - 0.98 - 1.02 * q, 0, 'cast', { seg: 16 }); for (let i = 0; i < 8; i++) bolt(K, x + Math.cos((i * TAU) / 8) * 0.185, cy - 0.7 - 1.02 * q, Math.sin((i * TAU) / 8) * 0.185, 0.013, 'x'); K.lie(0.05, 0.3, x, cy - 0.78 - 1.02 * q, 0.34, 'red', { axis: 'z', seg: 10 }); }
  // Discharge line along the left side to the coupling at the back, air line above it, hose tubes.
  K.pipe([[0.2, 0.86, 0.3], [-1.9, 0.72, 0.3], [-9.7, 0.72, 0.3], [-10.55, 0.72, 0.62]], 0.075, 'zinc', { bend: 0.4, seg: 14 }).turn([[0.09, 0], [0.12, 0], [0.12, 0.05], [0.09, 0.05]], -10.7, 0.72, 0.66, 'steel', { axis: 'x', seg: 20 }).lie(0.03, 0.26, -10.4, 0.86, 0.6, 'red', { axis: 'z', seg: 8 }).pipe([[0.4, 1.5, 0.95], [-0.8, 1.42, 1.02], [-9.8, 1.42, 1.02], [-10.1, 1.0, 0.8]], 0.045, 'zinc', { bend: 0.3, seg: 10 }); for (const s of [-1, 1]) K.lie(0.12, 4.4, -3.6, 1.18, s * 1.06, 'zinc', { seg: 18 }).lie(0.125, 0.03, -5.8, 1.18, s * 1.06, 'black', { seg: 18 });
  // Walkway, manholes, folding rail, ladder at the back.
  K.box(L - 1.8, 0.03, 0.46, cx, cy + r + 0.03, 0.3, 'grating', { m: 'grate', bev: 0 }).box(L - 1.8, 0.05, 0.03, cx, cy + r + 0.02, 0.54, 'zinc').box(L - 1.8, 0.05, 0.03, cx, cy + r + 0.02, 0.07, 'zinc'); for (const x of [-1.9, -5.15, -8.4]) { K.cyl(0.29, 0.31, 0.16, x, cy + r - 0.05, -0.16, c, { seg: 28 }).turn([[0, 0.05], [0.2, 0.045], [0.32, 0.01], [0.32, -0.02], [0, -0.02]], x, cy + r + 0.13, -0.16, 'steel', { seg: 28 }).box(0.09, 0.05, 0.74, x, cy + r + 0.15, -0.16, 'zinc').cyl(0.035, 0.035, 0.12, x, cy + r + 0.17, -0.16, 'cast', { seg: 10 }); for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6 + 0.5; K.cyl(0.02, 0.02, 0.1, x + Math.cos(a) * 0.33, cy + r + 0.08, -0.16 + Math.sin(a) * 0.33, 'zinc', { seg: 6, ...F }); } } K.cyl(0.05, 0.05, 0.2, -3.6, cy + r, -0.2, 'copper', { seg: 12 });
  for (let i = 0; i < 8; i++) { const x = x1 + 1 + i * 1.33; K.rod([x, cy + r + 0.04, 0.54], [x, cy + r + 0.62, 0.54], 0.016, 'zinc', { seg: 6 }); } K.rod([x1 + 1, cy + r + 0.62, 0.54], [x1 + 1 + 7 * 1.33, cy + r + 0.62, 0.54], 0.018, 'zinc'); for (const s of [-1, 1]) K.pipe([[x1 - 0.12, 0.62, 0.3 + s * 0.2], [x1 - 0.12, 3.4, 0.3 + s * 0.2], [x1 + 0.3, 3.95, 0.3 + s * 0.2], [x1 + 0.9, 3.7, 0.3 + s * 0.2]], 0.018, 'zinc', { bend: 0.3, seg: 7 }); for (let i = 0; i < 10; i++) K.rod([x1 - 0.12, 0.75 + i * 0.29, 0.1], [x1 - 0.12, 0.75 + i * 0.29, 0.5], 0.013, 'zinc', { seg: 6 });
  // Bed frame, landing legs, running gear, tail.
  for (const s of [-1, 1]) { K.sec([x1 + 0.3, 1.3, s * 0.5], [x0 - 0.2, 1.42, s * 0.5], 0.26, 'motor', { kind: 'h' }); for (const x of [-0.6, -3.5, -6.8, -9.6]) K.plate([[x - 0.3, 1.4], [x + 0.3, 1.4], [x + 0.18, 2], [x - 0.18, 2]], 0.02, 0, 0, s * 0.62, 'motor'); K.box(0.13, 0.95, 0.13, -2.9, 0.42, s * 0.72, 'black').box(0.3, 0.04, 0.26, -2.9, 0.38, s * 0.72, 'black'); for (const x of [-6.9, -8.2, -9.5]) guard(K, x, s * WHEEL.twin, 0.62, 0.62, 0.42, 2.72, x < -9); } K.rod([-2.9, 1.1, -0.8], [-2.9, 1.1, 1.16], 0.02, 'zinc').box(0.9, 0.05, 1, 0, 1.24, 0, 'greased'); running(K, AXLES.semi, { dead: 1 }); sideGuard(K, -3.6, -6.1); tail(K, x1 - 0.14); K.box(0.06, 0.14, 2.4, x1 - 0.1, 1.0, 0, 'black'); plateAt(K, x1 - 0.19, 0.66, -1); K.box(0.04, 0.2, 0.62, x1 - 0.165, 0.63, 0, 'black'); return K;
}

/** Eight-wheel tipper chassis: sub-frame, pump, hinge brackets. */
export function tipper(K) {
  const n = 1.35; cabin(K, n, { deco: 0 }); rails(K, 0.85, -7.9); running(K, AXLES.tipper); services(K, -3.4, { air: false }); for (const s of [-1, 1]) { guard(K, -1.75, s * WHEEL.single, 0.34); K.box(0.014, 0.5, 0.62, -7.0, 0.22, s * WHEEL.twin, 'rubber', { bev: 0, k: 1.2 }); K.sec([-7.8, 1.12, s * 0.42], [-1.3, 1.12, s * 0.42], 0.1, 'black', { kind: 'c' }).plate([[-7.75, 0.95], [-7.35, 0.95], [-7.45, 1.28], [-7.65, 1.28]], 0.04, 0, 0, s * 0.5, 'black'); } K.lie(0.06, 1.2, BODY.hinge[0], BODY.hinge[1], 0, 'steel', { axis: 'z', seg: 14 }); K.box(0.34, 0.5, 0.36, BODY.ramFoot[0], 0.74, 0, 'black').box(0.5, 0.5, 0.36, -1.35, 1.25, -0.9, 'black', { bev: 0.02 }); tail(K, -8.06, 2.3); plateAt(K, n + 0.055, 0.6, 1); K.box(0.04, 0.2, 0.62, -8.075, 0.61, 0, 'black'); plateAt(K, -8.105, 0.64, -1);
}
/** Tipping body in the frame of its hinge: floor, ribbed sides, canopy over the cab. */
export function tipBody(K) {
  const { len, over } = BODY; const cx = (len - over) / 2; const L = len + over; K.box(L, 0.07, 2.3, cx, 0.12, 0, 'guard', { s: 'plate' }); for (const s of [-1, 1]) K.sec([-over, 0.06, s * 0.42], [len, 0.06, s * 0.42], 0.14, 'black', { kind: 'c' }); for (let i = 0; i < 9; i++) K.box(0.08, 0.12, 2.3, -over + 0.2 + i * 0.84, 0.02, 0, 'black');
  for (const s of [-1, 1]) { K.box(L, 1.42, 0.05, cx, 0.18, s * 1.16, 'guard', { s: 'plate' }).box(L + 0.04, 0.12, 0.14, cx, 1.56, s * 1.17, 'guard', { k: 0.85 }); for (let i = 0; i < 10; i++) K.plate([[-0.05, 0], [0.05, 0], [0.05, 1.4], [-0.05, 1.4]], 0.1, -over + 0.12 + i * 0.755, 0.16, s * 1.22, 'guard', { k: 0.9 }); K.box(L, 0.1, 0.1, cx, 0.16, s * 1.2, 'guard', { k: 0.8 }); }
  K.box(0.06, 1.9, 2.3, len, 0.18, 0, 'guard', { s: 'plate' }).box(1.25, 0.06, 2.36, len + 0.56, 2.02, 0, 'guard', { s: 'tread', rz: 0.07 }); for (let i = 0; i < 5; i++) K.box(0.07, 1.85, 0.08, len + 0.05, 0.2, -1 + i * 0.5, 'guard', { k: 0.85 }); K.box(0.16, 0.3, 0.36, len - 0.28, 0.3, 0, 'black').lie(0.05, 0.34, BODY.ramHead[0], BODY.ramHead[1], 0, 'steel', { axis: 'z' });
}
/** Tailboard, hung from its top edge at the back of the body. Frame: the top hinge. */
export function tipGate(K) { K.box(0.06, 1.36, 2.24, 0, -1.4, 0, 'guard', { s: 'plate' }); for (let i = 0; i < 5; i++) K.box(0.07, 1.36, 0.08, -0.05, -1.4, -1 + i * 0.5, 'guard', { k: 0.85 }); for (const y of [-1.38, -0.75, -0.08]) K.box(0.08, 0.09, 2.24, -0.05, y, 0, 'guard', { k: 0.85 }); for (const s of [-1, 1]) K.lie(0.04, 0.16, 0, 0, s * 1.16, 'zinc', { axis: 'z' }).box(0.05, 0.16, 0.05, -0.05, -1.46, s * 1.02, 'zinc'); }

const PAINT = { cab: [24, 0.72, 0.4], motor: [212, 0.6, 0.33], red: [6, 0.64, 0.35], white: [38, 0.1, 0.78], guard: [40, 0.8, 0.46] };
/** A lorry that stands still, for parks and yards: load 'bag', 'bulk', 'tip' or null. Nose towards dir·x, middle near (x, z). */
export function parked(K, x, z, dir, load, o = {}) {
  const M = K; const col = colorOf(PAINT[o.cab] || o.cab || 'white'); C.m = 'std'; C.tint = () => col; M.at(x, 0, z, dir > 0 ? 0 : Math.PI, () => {
    const kind = load === 'bulk' ? 'trailer' : load === 'tip' ? 'tipper' : 'rigid'; const off = kind === 'rigid' ? 4.6 : kind === 'trailer' ? 6.2 : 3.4; const axles = (l) => { for (const [ax, , tw] of l) for (const s of [-1, 1]) M.at(ax, WHEEL.r, s * (tw ? WHEEL.twin + 0.12 : WHEEL.single), s > 0 ? 0 : Math.PI, () => wheel(M, tw)); };
    M.at(off, 0, 0, 0, () => { if (kind === 'rigid') { rigid(M); axles(AXLES.rigid); if (load) { const t = [[212, 0.4, 0.3], [24, 0.5, 0.4], [150, 0.3, 0.24]][Math.abs(Math.round(x + z)) % 3]; const e = [[-1.33, 0.25], [1.33, 0.25], [1.31, 0.68], [1.24, 0.95], [1.22, 1.3], [1.02, 1.42], [0.5, 1.46], [-0.1, 1.43], [-0.6, 1.47], [-1.02, 1.42], [-1.22, 1.3], [-1.24, 0.95], [-1.31, 0.68]]; M.ext(e, 9.5, DECK.x0 - 4.7, DECK.y, 0, 'x', t, { s: 'plaster', d: 0.8 }); for (let i = 0; i < 8; i++) M.pipe(e.slice(1).concat([e[0]]).map(([q, y]) => [DECK.x0 - 0.7 - i * 1.15, DECK.y + y + 0.01, q * 1.01]), 0.014, 'bag', { bend: 0, seg: 5, k: 0.7 }); } } else if (kind === 'tipper') { tipper(M); axles(AXLES.tipper); M.at(BODY.hinge[0], BODY.hinge[1], 0, 0, () => { tipBody(M); M.at(-BODY.over + 0.02, 1.6, 0, 0, () => tipGate(M)); if (o.fill) M.sheet([[-1.1, 0], [-0.55, 0.3], [0.05, 0.42], [0.6, 0.26], [1.1, 0]], BODY.len + 0.3, -0.4, 1.25, 0, o.fill); }); } else { tractor(M); axles(AXLES.trailer); M.at(-3.3, 0, 0, 0, () => { bulker(M); axles(AXLES.semi); }); } });
  }); C.m = 'coat'; delete C.tint; return K;
}
