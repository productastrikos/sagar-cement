// The works gate as it stands on site: three lanes between kerbed islands, plate
// cameras on poles, booms, signals, booths and the weighbridges behind. Where
// things stand is in model/gateplan.js; the forecourt outside is in yard.js.
import * as THREE from 'three';
import { GATE } from '../model/lanes';
import { ARMS, CAMS, COMMON, ISLES, LOCAL, poleOf } from '../model/gateplan';
import { Lamps, Leds, Paint, Signs, text } from './boards';
import { booth, callBoard, checkDeck, helpPoint, horns, hump, laneSign, loop, plateCam, pole, signalHead, turnstile } from './gear';
import { Paving, roadMaterial } from './land';
import { cssOf } from './materials';
import { GATE_VIEWS } from './shots';
import { gateView } from '../model/gate';
import * as plates from './gatesigns';

const HP = Math.PI / 2; const FINE = { fine: 1 }; const LX = [-9.6, 0, 9.6]; const KERB = 0.38; const ROAD = 0.12;
const ON = { green: [140, 1, 0.5], red: [2, 1, 0.5], amber: [36, 1, 0.52], white: [44, 0.25, 0.86] };

/** Road under and before the gate: tar, with cement slabs where lorries stand. */
function road(real) {
  const P = new Paving(); P.pad(-37, 37, -24, 16, ROAD - 0.03, 'asphalt', 1); const V = (x, z) => new THREE.Vector3(x, 0, z); for (const x of LX) P.strip([V(x, -9.6), V(x, 0), V(x, 10.5)], 4.4, () => ROAD, 'pave', 0.86); P.pad(-39, -17.5, -15.6, -10.4, ROAD - 0.004, 'pave', 0.8).pad(17.5, 39, -15.6, -10.4, ROAD - 0.004, 'pave', 0.8).pad(-22, -16.7, -1.4, 4.4, ROAD + 0.01, 'slip', 0.9);
  const m = P.mesh(roadMaterial(1)); m.userData.flat = true; return m;
}
/** Islands: kerb stones painted yellow and black by turns, cement floor inside. */
function isles(K) {
  for (const poly of Object.values(ISLES)) {
    const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length; const cz = poly.reduce((a, p) => a + p[1], 0) / poly.length; const side = poly.map((p, i) => [p, poly[(i + 1) % poly.length]]);
    K.ext(poly.map(([x, z]) => [x + Math.sign(cx - x) * 0.1, z + Math.sign(cz - z) * 0.1]), 0.3, 0, KERB - 0.17, 0, 'y', 'concrete', { m: 'std', k: 0.94 }); let q = 0;
    for (const [a, b] of side) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.max(1, Math.round(l / 0.5)); const ux = (b[0] - a[0]) / l; const uz = (b[1] - a[1]) / l; const s = Math.sign((cx - a[0]) * -uz + (cz - a[1]) * ux); for (let i = 0; i < n; i++) { const u = ((i + 0.5) * l) / n; K.box(l / n - 0.012, 0.36, 0.15, a[0] + ux * u - uz * s * 0.075, KERB - 0.36, a[1] + uz * u + ux * s * 0.075, q++ % 2 ? 'black' : 'guard', { ry: -Math.atan2(uz, ux), bev: 0.016, d: 0.5, k: 0.86 + ((q * 7) % 5) * 0.05 }); } }
  }
}
/** Barrier: drive cabinet on its foot, boom in a clamp, tape, lamp strip, rubber edge; the fork that catches the tip. trucks.js turns the boom. */
function barrier(K, a, i, lamps) {
  const id = `arm${i}`; const o = { sub: id }; const z = a.z - 0.3; const y = KERB; K.sub(id, a.x, 1.24, a.z);
  K.box(0.56, 0.12, 0.52, a.x, y - 0.02, z, 'concrete', { m: 'std' }).box(0.38, 0.92, 0.34, a.x, y + 0.1, z, 'guard', { bev: 0.022, d: 0.45 }).box(0.45, 0.045, 0.41, a.x, y + 1.02, z, 'black', { bev: 0.012 }).box(0.385, 0.14, 0.345, a.x, y + 0.1, z, 'black', { bev: 0.01 }).lie(0.055, 0.16, a.x, 1.24, a.z - 0.1, 'steel', { axis: 'z', seg: 22 }).lie(0.11, 0.02, a.x, 1.24, a.z - 0.12, 'cast', { axis: 'z', seg: 26 });
  K.box(0.3, 0.7, 0.006, a.x, y + 0.26, z - 0.173, 'guard', { bev: 0, ...FINE }).box(0.02, 0.07, 0.014, a.x + 0.11, y + 0.58, z - 0.18, 'zinc', FINE).box(0.16, 0.12, 0.004, a.x, y + 0.76, z - 0.178, 'white', { bev: 0, ...FINE }); for (let k = 0; k < 5; k++) K.box(0.006, 0.01, 0.2, a.x - 0.194, y + 0.68 + k * 0.03, z, 'black', { bev: 0, ...FINE }); for (const p of [-0.22, 0.22]) for (const q of [-0.2, 0.2]) K.cyl(0.013, 0.013, 0.03, a.x + p, y + 0.1, z + q, 'zinc', { seg: 6, ...FINE });
  // Flashing lamp on the lid.
  K.cyl(0.045, 0.05, 0.03, a.x, y + 1.065, z, 'black', { seg: 18 }).cyl(0.036, 0.042, 0.075, a.x, y + 1.095, z, [28, 0.95, 0.42], { seg: 18, r: 0.15, d: 0.1 });
  // The boom itself, flat oval tube in two lengths.
  const L = a.len; K.box(L + 0.42, 0.1, 0.05, L / 2 - 0.21, -0.05, 0.05, 'white', { ...o, bev: 0.016, d: 0.35 }); for (let k = 0; k * 0.9 + 0.75 < L - 0.2; k++) K.box(0.45, 0.103, 0.053, k * 0.9 + 0.95, -0.0515, 0.05, 'red', { ...o, bev: 0.016, d: 0.3 });
  K.box(L - 0.5, 0.022, 0.03, L / 2 + 0.2, -0.074, 0.05, 'rubber', { ...o, bev: 0 }).box(L - 0.5, 0.012, 0.022, L / 2 + 0.2, 0.051, 0.05, [4, 0.85, 0.45], { ...o, m: 'glow', k: 1.1, bev: 0 }).box(0.03, 0.108, 0.058, L, -0.054, 0.05, 'black', { ...o, bev: 0.008 }).box(0.34, 0.2, 0.014, 0.02, -0.1, 0.02, 'zinc', { ...o, bev: 0.004 }).box(0.34, 0.2, 0.014, 0.02, -0.1, 0.082, 'zinc', { ...o, bev: 0.004 }).box(0.26, 0.17, 0.12, -0.36, -0.085, 0.05, 'cast', { ...o, bev: 0.02 }).lie(0.075, 0.03, 0, 0, 0.095, 'cast', { ...o, axis: 'z', seg: 22 }); for (const p of [-0.11, 0.15]) for (const q of [-0.065, 0.065]) K.lie(0.013, 0.012, p, q, 0.094, 'zinc', { ...o, axis: 'z', seg: 6, ...FINE });
  // No-entry disc in the middle of the lane.
  const m = L * 0.55; K.lie(0.19, 0.012, m, 0, 0.088, 'red', { ...o, axis: 'z', seg: 32, d: 0.2 }).lie(0.196, 0.008, m, 0, 0.085, 'white', { ...o, axis: 'z', seg: 32, d: 0.2 }).box(0.26, 0.06, 0.006, m, -0.03, 0.096, 'white', { ...o, bev: 0, d: 0.2 });
  // Fork: post with rubber jaws, magnet plate and a reflector ring.
  K.box(0.2, 0.012, 0.2, a.rest, y, a.z + 0.05, 'steelDark', { bev: 0 }).cyl(0.045, 0.045, 0.74, a.rest, y + 0.01, a.z + 0.05, 'guard', { seg: 18 }).cyl(0.047, 0.047, 0.09, a.rest, y + 0.5, a.z + 0.05, 'red', { seg: 18, d: 0.2 }).box(0.12, 0.03, 0.17, a.rest, y + 0.75, a.z + 0.05, 'black', { bev: 0.008 }); for (const s of [-1, 1]) K.box(0.1, 0.13, 0.03, a.rest, y + 0.77, a.z + 0.05 + s * 0.07, 'rubber', { bev: 0.01 }); lamps.add(K, `${id}.shut`, [a.rest, y + 0.68, a.z + 0.1], 0, 0.02, 'red');
}
/** Columns with painted steel guards, and the roof: sheets on ribs, a gutter with its pipes, lamps over each lane. */
function canopy(K) {
  const w = 34; for (const x of [-15, 15]) { K.box(1.8, 8.4, 1.8, x, 0.1, 0, 'plaster', { bev: 0.05 }); for (let i = 0; i < 5; i++) K.box(1.9, 0.3, 1.9, x, KERB + i * 0.3, 0, i % 2 ? 'black' : 'guard', { bev: 0.012, d: 0.5 }); for (const a of [-1, 1]) for (const b of [-1, 1]) K.box(0.09, 1.52, 0.09, x + a * 0.93, KERB, b * 0.93, 'zinc', { bev: 0.01 }); K.rod([x + 0.6, KERB, -0.99], [x + 0.6, 8.6, -0.99], 0.055, 'polymer', { seg: 14 }); for (const y of [1.6, 4.4, 7.2]) K.box(0.18, 0.04, 0.05, x + 0.6, y, -0.94, 'zinc', FINE); }
  K.box(w, 1.7, 2.4, 0, 8.4, 0, 'motor', { s: 'panel', bev: 0.05 }).box(w + 0.6, 0.14, 7, 0, 10.1, 0, 'roof', { s: 'panel' }).box(w + 0.7, 1.7, 0.16, 0, 8.75, 3.5, 'motor', { s: 'panel', bev: 0.03 }).box(w + 0.7, 1.7, 0.16, 0, 8.75, -3.5, 'motor', { s: 'panel', bev: 0.03 }); for (const q of [-1, 1]) K.box(0.16, 1.7, 7, q * (w / 2 + 0.27), 8.75, 0, 'motor', { s: 'panel', bev: 0.03 }).box(w + 0.8, 0.07, 0.05, 0, 8.72, q * 3.6, 'guard', { bev: 0 });
  K.sign('SAGAR CEMENTS LIMITED', 15, 1.24, 0, 8.98, 3.6, {}).sign('SAGAR CEMENTS LIMITED', 15, 1.24, 0, 8.98, -3.6, { ry: Math.PI });
  for (let i = 0; i < 6; i++) K.box(1, 0.03, 6.8, -14 + i * 5.6, 10.225, 0, [44, 0.14, 0.74], { s: 'corr', d: 0.7, bev: 0 }); for (const q of [-1, 1]) K.box(w + 0.3, 0.05, 2.15, 0, 9.3, q * 2.3, 'paleRoof', { bev: 0 }); for (let i = 0; i <= 10; i++) for (const q of [-1, 1]) K.sec([-w / 2 + 0.4 + (i * (w - 0.8)) / 10, 9.2, q * 1.2], [-w / 2 + 0.4 + (i * (w - 0.8)) / 10, 9.2, q * 3.4], 0.2, 'steelDark');
  for (const x of LX) for (const q of [-1, 1]) for (const e of [-1.5, 1.5]) K.box(0.52, 0.11, 0.4, x + e, 8.86, q * 2.3, 'grey', { bev: 0.02 }).box(0.44, 0.012, 0.32, x + e, 8.848, q * 2.3, [44, 0.45, 0.82], { m: 'glow', k: 2.2, bev: 0 }).rod([x + e, 8.96, q * 2.3], [x + e, 9.25, q * 2.3], 0.014, 'zinc', FINE);
}
/** Laced beam under the roof that carries the message signs, the tag readers and the overview camera. */
function beam(K, leds, signs) {
  const y = 6.1; const z = 3.15; for (const q of [0, 0.5]) for (const s of [-0.16, 0.16]) K.sec([-14.05, y + q, z + s], [14.05, y + q, z + s], 0.08, 'grey', { kind: 'l' }); for (let i = 0; i < 28; i++) { const a = -14 + i; for (const s of [-0.16, 0.16]) K.beam([a, y + (i % 2 ? 0.5 : 0), z + s], [a + 1, y + (i % 2 ? 0 : 0.5), z + s], 0.035, 'grey'); if (i % 2) K.beam([a, y, z - 0.16], [a, y, z + 0.16], 0.035, 'grey', FINE); }
  for (const x of [-13.2, -4.8, 4.8, 13.2]) { K.sec([x, y + 0.5, z], [x, 8.75, z], 0.12, 'grey').beam([x, y + 0.6, z - 0.1], [x, 8.5, 1.15], 0.07, 'grey'); }
  K.pipe([[-14, y + 0.6, z - 0.2], [14, y + 0.6, z - 0.2]], 0.02, 'black', { seg: 7, d: 0.2 });
  const S = (n, x, f) => laneSign(K, leds, n, x, 5.2, z + f * 0.24, f > 0 ? 0 : Math.PI, 0.08, 0.016); S('L1', -9.6, 1); S('L2', 0, 1); S('L2b', 0, -1); S('L3', 9.6, -1); signs.put(K, signs.at.noentry, 3.7, 0.68, 9.6, 5.24, z - 0.24 + 0.14, 0);
  // Tag readers: flat aerials tipped towards the windscreen, with their cable.
  for (const [x, f] of [[-6.95, 1], [2.75, 1], [6.95, -1]]) K.at(x, y - 0.1, z + f * 0.36, f > 0 ? 0 : Math.PI, () => { K.box(0.46, 0.46, 0.05, 0, -0.46, 0, 'white', { rx: 0.42, bev: 0.012, d: 0.3 }).box(0.3, 0.3, 0.05, 0, -0.38, -0.05, 'grey', { rx: 0.42, bev: 0.01 }).rod([0, -0.1, -0.1], [0, 0.12, -0.16], 0.022, 'zinc', { seg: 10 }).pipe([[0.1, -0.24, -0.1], [0.16, -0.1, -0.16], [0.16, 0.1, -0.2]], 0.008, 'black', { seg: 6, ...FINE }); });
  // Overview camera: a dome on a swan neck at the left end.
  K.pipe([[-13.2, 6.55, z + 0.16], [-13.2, 6.62, z + 0.75], [-13.2, 6.1, z + 0.8]], 0.024, 'grey', { bend: 0.16, seg: 12 }).cyl(0.105, 0.12, 0.14, -13.2, 5.98, z + 0.8, 'white', { seg: 28, d: 0.3 }).cyl(0.13, 0.13, 0.022, -13.2, 5.965, z + 0.8, 'white', { seg: 28, d: 0.3 }); K.geo(new THREE.SphereGeometry(0.1, 28, 12, 0, Math.PI * 2, HP, HP), 'black', { r: 0.06, d: 0, mt: 0.2, mx: new THREE.Matrix4().makeTranslation(-13.2, 5.968, z + 0.8) });
  // Plates for drivers past the arm.
  const P = (c, x, zz, ry) => { K.box(2.46, 0.5, 0.02, x, 5.5, zz, 'grey', { bev: 0 }); for (const s of [-1, 1]) K.rod([x + s, 6, zz], [x + s, 8.75, zz], 0.014, 'zinc'); signs.put(K, c, 2.4, 0.44, x, 5.53, zz + Math.cos(ry) * 0.012, ry); }; P(signs.at.wb2, -9.6, -3.1, 0); P(signs.at.wb1, 0, -3.1, 0); P(signs.at.seal, 9.6, -3.1, Math.PI);
}
/** Markings: stop lines, lane arrows and names, the crossing, hatching at the arms. */
function paint(K, P, real) {
  const y = ROAD + 0.022; const c = P.at; const lay = (k, w, h, x, z, ry = 0) => P.lay(K, c[k], w, h, x, y, z, ry);
  lay('bar', 4.4, 0.4, -9.6, 5.75); lay('bar', 4.4, 0.4, 0, 5.75); lay('bar', 4.4, 0.4, 9.6, 3.35); lay('bar', 4.4, 0.4, 0, 3.35); lay('stop', 2.2, 1.1, -9.6, 7.1); lay('stop', 2.2, 1.1, 0, 7.1); lay('stop', 2.2, 1.1, 9.6, 1.9, Math.PI); for (const [x, z, r] of [[-9.6, 13.6, 0], [0, 13.6, 0], [9.6, 13.2, Math.PI], [-9.6, -5.4, 0], [0, -5.4, 0], [9.6, -5.6, Math.PI]]) lay('arrow', 0.9, 2.7, x, z, r); for (const [k, x, z, r] of [['l1', -9.6, 9.2, 0], ['l2', 0, 9.2, 0], ['l3', 9.6, -1.2, Math.PI]]) lay(k, 3.2, 0.9, x, z, r);
  lay('zebra', 4.9, 2.1, -9.55, 0.4); for (const x of [-11.85, -7.25, -2.85, 2.85, 7.35, 11.85]) for (const [a, b] of [[-3.6, 9]]) lay('edge', 0.12, b - a, x, (a + b) / 2); lay('walk', 1.3, 7.6, -19.3, -4.6); if (!real) lay('walk', 1.3, 24, -31.5, -4, HP);
}
/** Everything on the islands and by the gate posts, from the plan. */
function things(K, list, A) {
  const { lamps, signs } = A; const S = signs.at; const post = (x, z, h, c = 'zinc') => K.cyl(0.032, 0.032, h, x, KERB, z, c, { seg: 14 });
  const on = {
    signal: (o) => { post(o.x, o.z - Math.cos(o.ry) * 0.13, 2.62, 'grey'); K.box(0.16, 0.012, 0.16, o.x, KERB, o.z - Math.cos(o.ry) * 0.13, 'steelDark', { bev: 0 }); signalHead(K, o.x, 2.16, o.z, o.ry, lamps, o.lamp); },
    booth: (o) => { booth(K, o.x, o.z, o.ry, o.sign, signs); K.at(o.x, KERB, o.z, o.ry, () => { if (o.ry) { K.box(0.36, 0.42, 0.14, -0.55, 1.25, -1.57, 'white', { bev: 0.012, d: 0.3 }); signs.put(K, S.aid, 0.3, 0.3, -0.55, 1.31, -1.645, Math.PI); } }); },
    help: (o) => helpPoint(K, o.x, KERB, o.z, o.ry), deck: (o) => checkDeck(K, o.x, o.z, o.ry, o.len, 1.95), turnstile: (o) => turnstile(K, o.x, o.z, o.ry, lamps, 'turn'),
    fire: (o) => K.at(o.x, KERB, o.z, o.ry, () => { for (const s of [-1, 1]) K.sec([s * 0.76, 0, 0], [s * 0.76, 1.86, 0], 0.06, 'red', { kind: 'l' }); K.box(1.62, 0.05, 0.36, 0, 1.0, 0, 'red', { bev: 0.004 }).box(1.62, 0.6, 0.012, 0, 1.06, -0.17, 'red', { bev: 0 }).box(1.7, 0.03, 0.5, 0, 1.86, 0, 'red', { bev: 0, rx: 0.06 }); signs.put(K, S.fire, 1.5, 0.22, 0, 1.6, 0.03, 0); for (const x of [-0.52, -0.17]) K.turn([[0.001, 0], [0.085, 0], [0.125, 0.26], [0.13, 0.265], [0.12, 0.262], [0.082, 0.01]], x, 0.66, 0.05, 'red', { seg: 22, d: 0.3 }).pipe([[x - 0.12, 0.92, 0.05], [x - 0.09, 1.0, 0.05], [x + 0.09, 1.0, 0.05], [x + 0.12, 0.92, 0.05]], 0.005, 'zinc', { seg: 5, bend: 0.05, ...FINE }); for (const x of [0.25, 0.56]) K.cyl(0.075, 0.08, 0.46, x, 1.06, 0, 'red', { seg: 20, d: 0.2 }).ball(0.075, x, 1.52, 0, 'red', { seg: 20, d: 0.2 }).cyl(0.02, 0.026, 0.07, x, 1.58, 0, 'black', { seg: 10 }).pipe([[x + 0.03, 1.6, 0.02], [x + 0.11, 1.52, 0.03], [x + 0.1, 1.2, 0.04]], 0.01, 'black', { seg: 7, ...FINE }); }),
    mirror: (o) => K.at(o.x, KERB, o.z, o.ry, () => { K.cyl(0.03, 0.035, 2.9, 0, 0, 0, 'guard', { seg: 14 }); K.at(0, 2.55, -0.12, Math.PI, () => { K.geo(new THREE.SphereGeometry(0.9, 26, 8, 0, Math.PI * 2, 0, 0.42), 'polished', { r: 0.05, mt: 1, d: 0.05, mx: new THREE.Matrix4().makeRotationX(HP).setPosition(0, 0, -0.75) }).band(0.365, 0.03, 0.05, 0, 0, 0.06, 'red', { axis: 'z', seg: 32 }).lie(0.36, 0.02, 0, 0, 0.02, 'grey', { axis: 'z', seg: 30 }); }, 0.12); }),
    hazard: (o) => { K.box(0.05, 1.5, 0.04, o.x, KERB, o.z, 'zinc', { bev: 0 }); K.at(o.x, KERB, o.z, o.ry, () => { K.box(0.32, 0.92, 0.012, 0, 0.55, 0.03, 'grey', { bev: 0 }); signs.put(K, S.hazard, 0.3, 0.9, 0, 0.56, 0.038, 0); }); },
    bollard: (o) => { K.cyl(0.075, 0.08, 0.95, o.x, KERB, o.z, 'guard', { seg: 22, d: 0.5 }).ball(0.075, o.x, KERB + 0.95, o.z, 'guard', { seg: 22 }); for (const y of [0.3, 0.66]) K.cyl(0.0765, 0.0785, 0.14, o.x, KERB + y, o.z, 'black', { seg: 22 }); },
    board: (o) => K.at(o.x, 0, o.z, o.ry, () => { for (const s of [-1, 1]) K.cyl(0.036, 0.036, 2.4, s * 1.05, KERB, -0.05, 'zinc', { seg: 14 }); K.box(2.48, 1.68, 0.025, 0, KERB + 0.72, 0, 'grey', { bev: 0 }); signs.put(K, S[o.cell], 2.4, 1.6, 0, KERB + 0.76, 0.0135, 0); }),
    wicket: (o) => K.at(o.x, 0.12, o.z, o.ry, () => { for (const s of [-1, 1]) K.box(0.12, 2.5, 0.12, s * 1.22, 0, 0, 'motor', { bev: 0.01 }); for (const y of [0.12, 1.1, 2.02]) K.box(2.2, 0.05, 0.04, 0, y, 0, 'grey', { bev: 0 }); for (let i = 0; i <= 14; i++) K.rod([-1.08 + i * 0.154, 0.12, 0], [-1.08 + i * 0.154, 2.05, 0], 0.012, 'grey'); K.box(0.05, 0.14, 0.09, 1.02, 1.02, 0, 'cast', FINE); }),
  };
  for (const o of list) on[o.kind]?.(o);
  // Roof over the way in on foot, with its name.
  K.at(-19.3, 0, 0.4, 0, () => { for (const [a, b] of [[-2.7, -1.1], [2.2, -1.1], [-2.7, 1.1], [2.2, 1.1]]) K.sec([a, 0.12, b], [a, 2.95, b], 0.1, 'motor', { kind: 'h' }); K.box(5.4, 0.06, 2.9, -0.25, 3.0, 0, 'paleRoof', { rx: 0.05, bev: 0 }).box(5.4, 0.36, 0.05, -0.25, 2.8, 1.45, 'motor', { bev: 0.01 }); signs.put(K, S.foot, 3.2, 0.3, -0.25, 2.83, 1.478, 0); });
}
/** Cameras on their poles, each with a small white lamp for the plate, and the cable box at the foot. */
function cameras(K, signs) {
  for (const c of CAMS) {
    const [px, pz] = poleOf(c); const dx = c.to[0] - c.at[0]; const dz = c.to[2] - c.at[2]; const l = Math.hypot(dx, dz); const tip = Math.atan2(c.at[1] - c.to[1], l); const ry = Math.atan2(-dz, dx); const out = Math.abs(c.at[0]) > 17 || c.at[2] < -7; const y = out ? 0.1 : KERB; const ux = dx / l; const uz = dz / l;
    plateCam(K, c.at[0] - ux * 0.18 * Math.cos(tip), c.at[1] + 0.18 * Math.sin(tip), c.at[2] - uz * 0.18 * Math.cos(tip), ry, tip);
    if (!c.pole) { if (out) K.box(0.9, 0.14, 0.9, px, 0.02, pz, 'concrete', { m: 'std' }); pole(K, px, pz, 4.55 - y - 0.12, 0.057, { y, jb: 1.05 }); }
    if (c.zone === 'GATE') { const f = Math.sign(dz); K.box(0.62, 0.35, 0.014, px, 1.98, pz + f * 0.075, 'grey', { bev: 0 }); signs.put(K, signs.at.cam, 0.6, 0.333, px, 1.99, pz + f * 0.084, f > 0 ? 0 : Math.PI); }
    // Lamp above the housing.
    K.at(px + ux * 0.16, 4.28, pz + uz * 0.16, ry, () => { K.box(0.05, 0.17, 0.24, 0.02, -0.08, 0, 'cast', { rz: -0.5, bev: 0.01, d: 0.2 }).box(0.006, 0.13, 0.2, 0.052, -0.075, 0, [48, 0.3, 0.86], { rz: -0.5, m: 'glow', k: 2.4, bev: 0 }).box(0.12, 0.03, 0.05, -0.06, 0.02, 0, 'zinc', { bev: 0 }); });
  }
}
/** Steel deck on load cells between ramps, wheel guides, position beams, cabin, displays. As before, with the displays on the shared board. */
function bridges(K, leds) {
  const wl = GATE.deck; ['WB-1', 'WB-2', 'WB-3'].forEach((id) => {
    const { x, z, turn } = GATE.wb[id]; const side = turn ? 1 : -1; K.at(x, 0, z, turn ? HP : 0, () => {
      K.box(wl + 0.5, 0.42, 4.4, 0, 0.1, 0, 'concrete', { bev: 0.04 }); for (const s of [-1, 1]) { K.ext([[0, 0.02], [GATE.ramp, 0.02], [GATE.ramp, GATE.y - 0.02], [GATE.ramp - 0.1, GATE.y - 0.02], [0, 0.2]].map(([a, b]) => [s * (wl / 2 + GATE.ramp - a), b]), 3.8, 0, 0, 0, 'z', 'concrete'); for (let i = 0; i < 6; i++) K.box(0.5, 0.012, 0.3, s * (wl / 2 + 0.75), 0.6, -1.5 + i * 0.6, i % 2 ? 'black' : 'guard', { bev: 0, rz: -s * 0.35 }); }
      for (let i = 0; i < 3; i++) K.box(wl / 3 - 0.03, 0.1, 3.2, (i - 1) * (wl / 3), GATE.y - 0.1, 0, 'steelDark', { s: 'tread', mt: 0.4, bev: 0.01 }); for (const s of [-1, 1]) { K.sec([-wl / 2, GATE.y - 0.22, s * 1.4], [wl / 2, GATE.y - 0.22, s * 1.4], 0.24, 'motor', { kind: 'h' }).sec([-wl / 2, GATE.y - 0.22, s * 0.5], [wl / 2, GATE.y - 0.22, s * 0.5], 0.24, 'motor', { kind: 'h' }); K.box(wl, 0.16, 0.12, 0, GATE.y, s * 1.56, 'guard', { bev: 0.02 }); for (let i = 0; i < 4; i++) { const a = (i / 3 - 0.5) * (wl - 1.2); K.cyl(0.09, 0.11, 0.2, a, 0.46, s * 1.4, 'steel', { seg: 18 }).box(0.34, 0.04, 0.3, a, 0.5, s * 1.4, 'zinc').box(0.16, 0.12, 0.1, a + 0.34, 0.52, s * 1.72, 'zinc', FINE); } for (const e of [-1, 1]) K.box(0.14, 1, 0.14, e * (wl / 2 + 0.2), 0.5, s * 2.05, 'grey').lie(0.045, 0.03, e * (wl / 2 + 0.2), 1.36, s * 1.97, 'red', { axis: 'z', seg: 14 }); for (let i = 0; i < 7; i++) K.rod([-wl / 2 + 0.4 + (i * (wl - 0.8)) / 6, 0.5, s * 2.05], [-wl / 2 + 0.4 + (i * (wl - 0.8)) / 6, 1.42, s * 2.05], 0.035, 'guard'); K.rod([-wl / 2 + 0.4, 1.42, s * 2.05], [wl / 2 - 0.4, 1.42, s * 2.05], 0.035, 'guard').rod([-wl / 2 + 0.4, 0.98, s * 2.05], [wl / 2 - 0.4, 0.98, s * 2.05], 0.028, 'guard'); }
      const cx = turn ? 1.5 : x < 0 ? -2 : 2; const cz = side * 4.9; K.box(3.8, 0.3, 3, cx, 0.1, cz, 'concrete').box(3.4, 2.5, 2.6, cx, 0.4, cz, 'white', { s: 'panel' }).box(3.9, 0.14, 3.1, cx, 2.9, cz, 'grey').box(2.3, 1.05, 0.06, cx, 1.45, cz - side * 1.31, 'glass', { r: 0.05, mt: 0.5 }).box(2.5, 0.05, 0.4, cx, 1.36, cz - side * 1.45, 'zinc').box(0.9, 0.62, 0.34, cx + 1.1, 2, cz + side * 1.46, 'white').lie(0.22, 0.02, cx + 1.1, 2.31, cz + side * 1.64, 'black', { axis: 'z', seg: 20 }).box(0.06, 2, 0.8, cx + 1.73, 0.42, cz, 'motor'); K.sign(`WEIGHBRIDGE ${id}`, 2.7, 0.34, cx, 2.52, cz - side * 1.33, { bg: 'motor', ry: side > 0 ? Math.PI : 0 });
      for (const e of [-1, 1]) { const px = e * (wl / 2 - 0.6); K.rod([px, 0.1, side * 2.6], [px, 3.3, side * 2.6], 0.055, 'zinc').box(0.2, 0.66, 1.86, px, 2.7, side * 2.6, 'black', { bev: 0.02 }); for (const f of [-1, 1]) leds.put(K, id, px + f * 0.103, 2.78, side * 2.6, f * HP); }
    });
  });
}

/* ── What the boards say ────────────────────────────────────────────────── */
const lane = (c, W, H, go, a, b) => { c.strokeStyle = c.fillStyle = cssOf(go ? ON.green : ON.red); c.lineWidth = 6; c.beginPath(); if (go) { c.moveTo(24, 7); c.lineTo(24, 40); c.moveTo(10, 26); c.lineTo(24, 41); c.lineTo(38, 26); } else { c.moveTo(9, 9); c.lineTo(39, 39); c.moveTo(39, 9); c.lineTo(9, 39); } c.stroke(); text(c, a, 52, 14, 21, ON.amber, { a: 'left', max: W - 56 }); text(c, b, 52, 36, 22, ON.white, { a: 'left', max: W - 56 }); };
const plateText = (p) => String(p || '').toUpperCase();

export function gate(K, eq) {
  const real = !!eq.real; const lamps = new Lamps(); const leds = new Leds(); const signs = new Signs(); const mark = new Paint(); signs.at = plates.cells(signs); mark.at = plates.paint(mark); leds.cell('call', 480, 256); for (const n of ['L1', 'L2', 'L2b', 'L3']) leds.cell(n, 240, 48); for (const n of ['WB-1', 'WB-2', 'WB-3']) leds.cell(n, 170, 50);
  const list = [...COMMON, ...LOCAL[real ? 'real' : 'std'].filter((o) => o.kind === 'call')];
  K.part('body').mesh(road(real), {}); isles(K); canopy(K); ARMS.forEach((a, i) => barrier(K, a, i, lamps)); things(K, list, { lamps, leds, signs });
  for (const x of LX) { hump(K, x, 12.5, 4.8, ROAD); K.box(4.9, 0.02, 0.42, x, ROAD - 0.02, 10.8, 'black', { bev: 0 }); for (const s of [-1, 1]) K.box(4.9, 0.035, 0.07, x, ROAD - 0.02, 10.8 + s * 0.22, 'cast', { bev: 0 }); for (let i = 0; i < 82; i++) K.box(0.018, 0.022, 0.4, x - 2.42 + i * 0.06, ROAD - 0.006, 10.8, 'grating', { bev: 0, ...FINE }); }
  K.with(FINE, () => { for (const [x, zs, t] of [[-9.6, [7.7, 4.6], -2.45], [0, [7.7, 4.6, 1.4], 2.9], [9.6, [1.4, 4.6], -2.45]]) for (const z of zs) loop(K, x, z, 2, 1.1, ROAD + 0.026, t); });
  K.part('anpr', [0, 6, 10]); beam(K, leds, signs); cameras(K, signs); horns(K, 4.8, 7.3, 3.4, -HP);
  { const c = list.find((o) => o.kind === 'call'); K.part('call', [0, 0, 12]); callBoard(K, leds, 'call', c.x, c.z, c.ry); }
  K.part('wb', [0, 0, -14]); bridges(K, leds);
  paint(K, mark, real); const flat = (m) => { m.userData.flat = true; return m; }; K.part('body').mesh(flat(signs.build()), {}).mesh(flat(mark.build()), {}).mesh(flat(leds.build()), {}).mesh(flat(lamps.build()), {});
  let last = ''; const kg = (r, up) => ['WB-1', 'WB-2', 'WB-3'].forEach((id) => { const on = up[id]?.up !== false; const v = on ? `${Math.floor(((r[id] || 0) * 1000) / 20) * 20} kg` : 'CALIBRATION'; leds.draw(id, v, (c, W, H) => text(c, v, W / 2, H / 2 + 2, on ? 42 : 30, on ? [8, 0.95, 0.56] : ON.amber, { max: W - 8 })); }); kg({}, {});
  /** Lamps, message signs and call board from the simulation, five times a second. */
  const state = (sim) => {
    const v = gateView(sim); const { in: a, mid: b, out: c } = v.lanes; const go = { s1: a.go, s2in: b.go && !b.outward, s2out: b.go && b.outward, s3: c.go };
    for (const k in go) { lamps.set(`${k}.green`, go[k] ? 1 : 0); lamps.set(`${k}.red`, go[k] ? 0 : 1); } [a, b, c].forEach((q, i) => lamps.set(`arm${i}.shut`, q.shut ? 1 : 0)); lamps.set('turn', 1);
    const say = (n, g, a, t, rest) => { const b = t ? plateText(t.plate) : rest; leds.draw(n, `${g}${b}`, (c, W, H) => lane(c, W, H, g, a, b)); }; say('L1', go.s1, 'LANE 1  CEMENT IN', a.truck, 'WAIT FOR CALL'); say('L2', go.s2in, 'LANE 2  RAW MATERIAL IN', b.outward ? null : b.truck, 'STOP AT LINE'); say('L2b', go.s2out, 'LANE 2  OUT', b.outward ? b.truck : null, 'STOP AT LINE'); say('L3', go.s3, 'LANE 3  OUT', c.truck, 'SHOW WEIGHT SLIP');
    const { calls } = v; const wait = (k) => v.waiting[k]; const key = JSON.stringify([calls, v.waiting]); leds.draw('call', key, (c, W) => { text(c, 'NOW CALLING', 14, 26, 34, ON.green, { a: 'left' }); text(c, 'LANE 1', W - 14, 26, 34, ON.green, { a: 'right' }); const q = calls[0]; if (q) { text(c, `No. ${q.token}`, 14, 84, 66, ON.amber, { a: 'left', max: 180 }); text(c, plateText(q.plate), W - 14, 84, 54, ON.white, { a: 'right', max: 260 }); } else text(c, 'PLEASE WAIT', W / 2, 84, 54, ON.amber); calls.slice(1, 3).forEach((e, i) => { text(c, `No. ${e.token}`, 14, 144 + i * 38, 34, ON.amber, { a: 'left' }); text(c, plateText(e.plate), W - 14, 144 + i * 38, 34, ON.white, { a: 'right' }); }); text(c, `WAITING   BAG ${wait('Bag')}   BULK ${wait('Bulk')}`, W / 2, 234, 30, ON.red); });
  };
  return { top: 10.4, plot: [-37.4, 37.4, -24.4, 16.4], view: { ...GATE_VIEWS[real ? 'real' : 'std'].first, fit: 24 }, anchors: { anpr: [0, 11, 2], wb: [-28, 5.4, -13] }, own: [], state, lamps, leds, signs, mark, on: mark.at, read: (r, up) => { const k = ['WB-1', 'WB-2', 'WB-3'].map((id) => `${Math.round((r[id] || 0) * 50)}${up[id]?.up !== false}`).join(); if (k !== last) { last = k; kg(r, up); } } };
}
