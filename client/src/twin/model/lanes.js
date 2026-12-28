// The lorry roads of each works as one-way lanes, in metres on the plant grid
// (x east, z south, y up). No three.js here: the drawing, the traffic and the
// test all read the same lines. A lane is a run of corners eased into arcs,
// sampled every half metre with the speed a loaded lorry can hold there.
export const STEP = 0.5;
const KMH = 1 / 3.6;
/** Speed limits, m/s: public road, works road, weighbridge and gate, apron, reversing. */
export const LIMIT = { public: 35 * KMH, road: 20 * KMH, slow: 8 * KMH, apron: 14 * KMH, reverse: 6 * KMH };

/** Corners [x, z, y?] eased with radius R, then sampled at an even step. */
function sample(pts, R) {
  const p = pts.map(([x, z, y = 0.2, r]) => ({ x, z, y, r: r ?? R, t: 0 })); const raw = [{ ...p[0], k: 0 }]; const len2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  // How much of each run its corners take; two corners that want more than the run has share it.
  for (let i = 1; i < p.length - 1; i++) { const [a, b, c] = [p[i - 1], p[i], p[i + 1]]; const q = ((a.x - b.x) * (c.x - b.x) + (a.z - b.z) * (c.z - b.z)) / (len2(a, b) * len2(c, b)); b.t = b.r * Math.tan((Math.PI - Math.acos(Math.max(-1, Math.min(1, q)))) / 2); }
  for (let i = 1; i < p.length; i++) { const l = len2(p[i - 1], p[i]) * 0.985; const w = p[i - 1].t + p[i].t; if (w > l) { p[i - 1].t *= l / w; p[i].t *= l / w; } }
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i - 1]; const b = p[i]; const c = p[i + 1]; const la = Math.hypot(a.x - b.x, a.z - b.z); const lb = Math.hypot(c.x - b.x, c.z - b.z); const ux = (a.x - b.x) / la; const uz = (a.z - b.z) / la; const vx = (c.x - b.x) / lb; const vz = (c.z - b.z) / lb; const ang = Math.PI - Math.acos(Math.max(-1, Math.min(1, ux * vx + uz * vz)));
    if (ang < 0.02) { raw.push({ ...b, k: 0 }); continue; }
    const t = b.t; const r = t / Math.tan(ang / 2); const mx = ux + vx; const mz = uz + vz; const ml = Math.hypot(mx, mz) || 1; const h = Math.hypot(r, t); const cx = b.x + (mx / ml) * h; const cz = b.z + (mz / ml) * h; const s = Math.sign(ux * vz - uz * vx) || 1; const a0 = Math.atan2(b.z + uz * t - cz, b.x + ux * t - cx); const n = Math.max(4, Math.ceil(ang / 0.06)); const ya = b.y + ((a.y - b.y) * t) / la; const yb = b.y + ((c.y - b.y) * t) / lb;
    for (let q = 0; q <= n; q++) { const f = q / n; const w = a0 - s * ang * f; raw.push({ x: cx + Math.cos(w) * r, z: cz + Math.sin(w) * r, y: ya + (yb - ya) * f, k: q === 0 || q === n ? 0 : (-s) / r }); }
  }
  raw.push({ ...p[p.length - 1], k: 0 });
  const S = [0]; for (let i = 1; i < raw.length; i++) S.push(S[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z)); const len = S[S.length - 1]; const n = Math.max(2, Math.ceil(len / STEP)); const out = { len, n, ds: len / n, x: new Float64Array(n + 1), y: new Float64Array(n + 1), z: new Float64Array(n + 1), k: new Float64Array(n + 1), v: new Float64Array(n + 1) };
  for (let i = 0, j = 0; i <= n; i++) { const s = Math.min(len, i * out.ds); while (j < S.length - 2 && S[j + 1] < s) j++; const f = S[j + 1] > S[j] ? (s - S[j]) / (S[j + 1] - S[j]) : 0; const a = raw[j]; const b = raw[j + 1]; out.x[i] = a.x + (b.x - a.x) * f; out.y[i] = a.y + (b.y - a.y) * f; out.z[i] = a.z + (b.z - a.z) * f; out.k[i] = Math.abs(a.k) > Math.abs(b.k) ? a.k : b.k; }
  return out;
}

/**
 * One lane. `zones` are stretches only one lorry may be on: [name, from, to] in metres, negative counted from the end.
 * `rev` lanes are driven backwards. `kind` is for the drawing: queue, in, bay, out, haul, material.
 */
function lane(id, pts, { r = 9, v = 'road', slow = [], zones = [], rev = false, kind = 'in' } = {}) {
  const L = sample(pts, r); const at = (s) => (s < 0 ? L.len + s : s); const top = LIMIT[rev ? 'reverse' : v];
  for (let i = 0; i <= L.n; i++) { const s = i * L.ds; let q = top; if (L.k[i]) q = Math.min(q, Math.sqrt(1.15 / Math.abs(L.k[i]))); for (const [a, b] of slow) if (s >= at(a) - 1 && s <= at(b) + 1) q = Math.min(q, LIMIT.slow); L.v[i] = q; }
  for (let i = L.n - 1; i >= 0; i--) L.v[i] = Math.min(L.v[i], Math.sqrt(L.v[i + 1] ** 2 + 2 * 1.1 * L.ds)); // slow down before the bend, not in it
  return { id, ...L, rev, kind, zones: zones.map(([z, a = 0, b = L.len]) => ({ z, a: at(a), b: b === L.len ? L.len : at(b) })), pts };
}
/** Distance along a lane of the point nearest to (x, z). */
export function along(L, x, z) { let b = 1e9; let s = 0; for (let i = 0; i <= L.n; i++) { const d = (L.x[i] - x) ** 2 + (L.z[i] - z) ** 2; if (d < b) { b = d; s = i * L.ds; } } return s; }

/* ── The gate complex, the same at every works ────────────────────────────
   Gate frame: +z is outside, lorries keep left. Lane 1 (x −9.6) comes in over WB-2,
   lane 2 (x 0) serves WB-1 both ways, lane 3 (x 9.6) goes out from WB-3.        */
export const GATE = { lane: [-9.6, 0, 9.6], arm: 4.6, stopIn: 6.4, stopOut: 3, wb: { 'WB-2': { x: -28, z: -13, turn: 0 }, 'WB-1': { x: 0, z: -18, turn: 1 }, 'WB-3': { x: 28, z: -13, turn: 0 } }, deck: 17.4, ramp: 1.9, y: 0.86, lay: [9.6, -23] };
const D = GATE.deck / 2; const Dr = D + GATE.ramp;
/** The holding yard beside the gate, in the gate frame: rows that run with the road, each with places one behind the other. `from` is where the slip lane leaves the road, `at` where the noses stand. */
export const YARD = {"std":{"from":-96,"slip":[60,60,60,60],"z":[46,42,38,34],"kind":["Bag","Bag","Bag","Bulk"],"at":[[-25.5,-43.5],[-25.5,-43.5],[-25.5,-43.5],[-25.5,-43.5]]},"real":{"from":-105.8,"slip":[34,48,60],"z":[23.4,19.4,15.4],"kind":["Bag","Bag","Bulk"],"at":[[-41.5,-59.5],[-46.5,-64.5],[-49.5,-67.5]]}};
/** Metres two lanes share from their start before they are 3 m apart. */
const shared = (a, b) => { const n = Math.min(a.n, b.n); for (let i = 0; i <= n; i++) if (Math.hypot(a.x[i] - b.x[i], a.z[i] - b.z[i]) > 3) return i * a.ds; return n * a.ds; };

/** Where the tipping platform and its ramp stand, in the crusher's own frame (hopper towards +x). */
export const TIP = { y: 8.5, x0: -63, x1: -30.5, z0: -15.8, z1: 9, ramp: 82, half: 5.8, hold: -72, nose: -57, tail: -14.9 };

/** Frame turned by ry and moved to (x, z). */
const place = ({ x, z, ry = 0 }) => { const c = Math.cos(ry); const s = Math.sin(ry); return (a, b, y) => [x + a * c + b * s, z - a * s + b * c, y]; };

/**
 * All lanes of a works.
 *   site.real      the surveyed Gudipadu roads; otherwise the standard layout
 *   site.gate, site.packing {x, z, d, bays:[x…]}, site.crusher (optional), site.ground(x, z) height of the haul road
 */
export function network(site) {
  const G = place(site.gate); const P = site.packing; const y0 = site.y ?? 0.2; const Y = GATE.y; const N = {}; const add = (id, pts, o) => { N[id] = lane(id, pts.map((p) => [p[0], p[1], p[2] ?? y0, p[3]]), o); return N[id]; }; const g = (l) => l.map(([a, b, y, r]) => [...G(a, b, y), r]);
  const real = site.real; const out = { lanes: N, bays: [], real, fork: {} }; const fork = (a, b, m) => { (out.fork[a] = out.fork[a] || []).push([b, m]); (out.fork[b] = out.fork[b] || []).push([a, m]); }; // lanes that leave the same point are one road for the first `m` metres
  if (real) fork('I0', 'I1', 22); fork('G3', 'V1', 14); if (real) fork('C', 'MU', 24); const pz = P.z + P.d / 2 + 0.65; // where a docked lorry's tail stands
  const over = (x, z, turn) => (turn ? [[x, z - Dr], [x, z - D, Y], [x, z + D, Y], [x, z + Dr]] : [[x - Dr, z], [x - D, z, Y], [x + D, z, Y], [x + Dr, z]]);
  const W1 = over(0, GATE.wb['WB-1'].z, 1); const W2 = over(GATE.wb['WB-2'].x, -13); const W3 = over(GATE.wb['WB-3'].x, -13); const B = (l) => [...l].reverse();
  const deck = (L, k) => { const w = GATE.wb[k]; const [x, z] = G(w.x, w.z); L.deck = along(L, x, z); return L; }; // where the middle of the deck comes on this lane

  /* Coming in: the line on the road, the gate, the empty weighing. */
  const h = real ? 27.6 : 63; const dv = real ? -21 : -20.5; // the road's distance from the gate and where the inbound lanes part
  const Y1 = YARD[real ? 'real' : 'std']; const zi = GATE.stopIn; if (real) add('Q', [[368.2, 330], [368.8, 200], [372.8, -200], [371.3, -482.6], G(Y1.from, h)], { r: 12, v: 'public', kind: 'queue' }); else add('Q', [[-335, 203], G(Y1.from, h)], { v: 'public', kind: 'queue' });
  // Past the holding yard: raw materials go straight on. Then the yard's rows and the last stretch to the arm.
  add('Q2', [G(Y1.from, h), G(dv, h)], { v: 'public', kind: 'material', zones: real ? [['yo', -24]] : [] }); add('I0', g(real ? [[dv, h], [-9.6, h], [-9.6, zi - 0.4]] : [[-9.6, 22], [-9.6, zi - 0.4]]), { kind: 'queue', slow: [[-16, -0.1]] });
  out.rows = Y1.z.map((z, i) => { const a = (Y1.slip[i] * Math.PI) / 180; const R = 12; const T1 = R * Math.tan(a / 2) + 0.3; const dx = (h - z) / Math.tan(a); const x = Y1.from + T1; const L = add(`Y${i + 1}`, g([[Y1.from, h], [x, h, , R], [x + dx, z, , R], ...(real ? [[dv - T1 - dx, z, , R], [dv - T1, h, , R], [dv, h]] : [[-9.6, z, , 11], [-9.6, 22]])]), { v: 'apron', kind: 'hold' }); const at = Y1.at[i].map((q) => along(L, ...G(q, z))); L.zones.push({ z: 'yo', a: at[0] + 0.6, b: L.len }); return { id: L.id, kind: Y1.kind[i], at }; }); // eslint-disable-line no-sparse-arrays
  { const ids = ['Q2', ...out.rows.map((r) => r.id)]; ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => fork(a, b, shared(N[a], N[b])))); }
  add('I1', g([[dv, h], [0, h], [0, zi - 0.4]]), { kind: 'material', slow: [[-16, -0.1]], zones: [['wb1', real ? 0 : -26]] });
  const tIn = real ? [[-51, -13, , 10], [-51, -33, , 10], [-18, -33]] : [[-52.4, -13], [-52.4, -56]]; // eslint-disable-line no-sparse-arrays
  add('T', g([[-9.6, zi - 0.4], [-9.6, -13, , 8.4], ...B(W2), ...tIn]), { zones: [['wb2']], slow: [[0, 40]], kind: 'in' }); // eslint-disable-line no-sparse-arrays
  { const T = deck(N.T, 'WB-2'); T.zones[0].b = T.deck + Dr + 1; }

  /* Going out: the full weighing, the seal booth, the road. */
  const near = real ? [[2.4, -43]] : [[47, -58]]; const loop = real ? [[2.4, -33, , 10], [51, -33, , 10], [51, -13, , 10]] : [[47, -13, , 8.4]]; // eslint-disable-line no-sparse-arrays
  add('G3', g([...near, ...loop, ...B(W3), [9.6, -13, , 8.4], [9.6, GATE.stopOut]]), { zones: [['wb3', 0]], slow: [[-32, -0.1]], kind: 'out' }); // eslint-disable-line no-sparse-arrays
  { const L = deck(N.G3, 'WB-3'); L.zones[0].b = L.deck + Dr + 1; }
  add('X3', g([[28 + D - 0.5, -13, Y], [28 - D, -13, Y], [28 - Dr, -13], [9.6, -13, , 8.4], [9.6, -34, , 8.4], ...(real ? [[51, -34, , 10], [51, -13, , 10]] : [[47, -34, , 8.4], [47, -13, , 8.4]]), ...B(W3), [9.6, -13, , 8.4], [9.6, GATE.stopOut]]), { zones: [['wb3', 0]], slow: [[-32, -0.1]], kind: 'out' }); // eslint-disable-line no-sparse-arrays
  { const L = N.X3; const [x, z] = G(28, -13); let b = 1e9; for (let i = Math.round(L.n / 2); i <= L.n; i++) { const d = Math.hypot(L.x[i] - x, L.z[i] - z); if (d < b) { b = d; L.deck = i * L.ds; } } L.zones[0].b = L.deck + Dr + 1; const [a, c] = G(...GATE.lay); L.lay = along(L, a, c); }
  const go = real ? [G(9.6, 32.2), [375.9, -487.2], [377.2, -200], [373.2, 200], [372.6, 330]] : [G(9.6, 63), [312, 203]];
  add('E3', [G(9.6, GATE.stopOut), ...go], { v: 'public', slow: [[0, 12]], zones: [['om', 2, 26]], kind: 'out' });
  add('E1', [G(0, GATE.stopOut), G(0, 8), G(9.6, 23.5), ...go], { v: 'public', slow: [[0, 12]], zones: [['om', 2, 28], ['wb1', 0, 20]], kind: 'out' });
  // Over WB-1 outwards: empties always, full lorries when WB-3 is down.
  const v1 = real ? [[2.4, -43], [0, -33]] : [[47, -58], [47, -46], [0, -46]]; add('V1', g([...v1, ...W1, [0, GATE.stopOut]]), { zones: [['wb1', real ? 0 : 14]], slow: [[-34, -0.1]], kind: 'out' }); deck(N.V1, 'WB-1');

  /* Inside. */
  const hx = P.bays; const R = 10;
  if (real) {
    add('S', [G(-18, -33), G(-2.4, -33), G(-2.4, -52)], { r: 10, zones: [['sj', 0]], kind: 'in' }); add('AV', [G(-2.4, -52), [254.4, -82]], { zones: [['sj', 0, 3]], kind: 'in' }); // called forward: down the avenue to the packing yard
    add('C', [[254.4, -82], [254.4, -54.5], [319, -54.5], [319, -23]], { kind: 'in' });
    { const L = add('N', [[311.5, -23], [311.5, -50], [249.6, -50], [249.6, -120]], { kind: 'out' }); L.zones.push({ z: 'j', a: along(L, 264, -50), b: L.len }); } add('AN', [[249.6, -120], G(2.4, -43)], { zones: [['j', 0, 3]], kind: 'out' });
    // Raw materials: over WB-1, down the same avenue, west to the receiving hopper and back.
    add('M', g([[0, zi - 0.4], ...B(W1), [0, -31], [-2.4, -42], [-2.4, -52]]), { slow: [[0, 34]], zones: [['wb1', 0, 44], ['sj', 33.5]], kind: 'material' }); deck(N.M, 'WB-1');
    out.hopper = { x: 150.5, z: -40, dir: [-1, 0] };
    add('MU', [[254.4, -82], [254.4, -57.4], [226, -57.4], [198, -50], [172, -40], [140, -40]], { zones: [['j', 0, 44]], kind: 'material' });
    add('MR', [[140, -40], [111, -40, , 8.5], [111, -57, , 8.5], [205, -57], [226, -61.6], [249.6, -61.6], [249.6, -120]], { kind: 'material' }); N.MR.zones.push({ z: 'j', a: along(N.MR, 232, -61.6), b: N.MR.len }); // eslint-disable-line no-sparse-arrays
  } else {
    const c = 147.6; const e = 68.8;
    add('E', [[238, e], [247, e], G(47, -58)], { kind: 'out' });
    add('M', g([[0, zi - 0.4], ...B(W1), [0, -31], [-4, -44], [-4, -66.8], [-20, -66.8]]), { slow: [[0, 34]], zones: [['wb1', 0, 48]], kind: 'material' }); deck(N.M, 'WB-1');
    out.hopper = { x: -128, z: -39.5, dir: [0, 1] };
    add('MU', [G(-20, -66.8), [c, 73.2], [c, 12.2], [-152, 12.2], [-152, -50, , 11], [-128, -50, , 11], [-128, -29]], { zones: [['j', 0, 46]], kind: 'material' }); // eslint-disable-line no-sparse-arrays
    add('MR', [[-128, -29], [-128, -12], [-148, -12], [-148, 7.8], [152.4, 7.8], [152.4, 52]], { kind: 'material' });
    add('MN', [[152.4, 52], [152.4, e], G(3.5, -71.2), G(3.5, -52)], { zones: [['apron', 1, 56]], kind: 'material' });
    add('MV', g([[3.5, -52], [3.5, -44], [0, -33], ...W1, [0, GATE.stopOut]]), { zones: [['wb1', 0.5]], slow: [[-34, -0.1]], kind: 'material' }); deck(N.MV, 'WB-1');
  }
  /* Bays: past the bay, back in on the turn, then out nose first. */
  hx.forEach((x, i) => {
    const b = { i, x, tail: pz, ways: {} }; const id = `B${i}`; // `ways`: the two lanes into the bay for each length of lorry
    if (real) {
      const z = 15; for (const L of [12, 15.5]) { const px = x - R - L; const A = add(`${id}A${L}`, [[319, -23], [319, -8], [300, 0], [283, z], [px, z]], { r: 9, v: 'apron', zones: [['apron', 0.5]], kind: 'bay' }); const Rv = add(`${id}R${L}`, [[px, z], [x, z], [x, pz]], { r: R, rev: true, zones: [['apron', 0, -L - 2]], kind: 'bay' }); b.ways[L] = [A.id, Rv.id]; }
      add(`${id}O`, [[x, pz], [x, 16], [291.5, 16], [303.5, -4], [311.5, -17], [311.5, -23]], { r: 9, v: 'apron', zones: [['apron', 17]], kind: 'bay' }); b.out = [`${id}O`, 'N', 'AN'];
    } else {
      const c = 147.6; const e = 68.8; for (const L of [12, 15.5]) { const px = x + R + L; const A = add(`${id}A${L}`, [G(-52.4, -56), [c, e], [px, e]], { v: 'apron', zones: [['j', 0.5, 22], ['apron', 0.5]], kind: 'bay' }); const Rv = add(`${id}R${L}`, [[px, e], [x, e], [x, pz]], { r: R, rev: true, zones: [['apron', 0, -L - 2]], kind: 'bay' }); b.ways[L] = [A.id, Rv.id]; }
      add(`${id}O`, [[x, pz], [x, e], [238, e]], { r: R, v: 'apron', zones: [['apron', 17]], kind: 'bay' }); b.out = [`${id}O`, 'E'];
    }
    out.bays.push(b);
  });
  if (real) N.N.zones.push({ z: 'apron', a: 0, b: 2 }); else N.E.zones.push({ z: 'apron', a: 0, b: 2 });

  /* Limestone: quarry face, haul road, ramp, tipping platform, back. */
  if (site.crusher) {
    const C = place(site.crusher); const q = site.quarry; const gy = site.ground || (() => y0); const at = (a, b, y) => { const [x, z] = C(a, b); return [x, z, y ?? gy(x, z)]; }; const foot = TIP.x0 - TIP.ramp; const T = TIP; const run = (a0, a1, b) => { const n = Math.max(1, Math.round(Math.abs(a1 - a0) / 24)); return Array.from({ length: n + 1 }, (_, i) => at(a0 + ((a1 - a0) * i) / n, b)); };
    add('H0', [at(q + 14, -17.5), at(q + 20, -17.5), at(q + 44, -2.6), ...(q + 60 < foot - 12 ? run(q + 60, foot - 10, -2.6) : []), at(foot, -2.6), at(T.x0 - 1, -2.6, T.y)], { r: 14, kind: 'haul' });
    const HZ = along(N.H0, ...C(T.hold, -2.6)); out.tipHold = HZ;
    add('H1', [at(T.x0 - 1, -2.6, T.y), at(-58, -2.6, T.y), at(-44, -10.5, T.y), at(-27, -10.5, T.y), at(-27, 5.5, T.y), at(-38, 5.5, T.y), at(-50, 0, T.y), at(T.nose, 0, T.y)], { r: 8, v: 'apron', zones: [['tip', 0]], kind: 'haul' });
    add('H2', [at(T.nose, 0, T.y), at(T.tail, 0, T.y)], { rev: true, zones: [['tip', 0]], kind: 'haul' });
    add('H3', [at(T.tail, 0, T.y), at(-40, 0, T.y), at(T.x0 - 1, 2.6, T.y), at(foot, 2.6), ...run(foot - 8, q, 2.6)], { v: 'road', slow: [[0, 34]], zones: [['tip', 0, 66]], kind: 'haul' });
    add('H4', [at(q, 2.6), at(q - 20, 2.6), at(q - 20, -17.5), at(q + 14, -17.5)], { r: 10, slow: [[-20, -0.1]], kind: 'haul' }); out.haul = ['H0', 'H1', 'H2', 'H3', 'H4'];
  }
  return out;
}

/** The six works in the plain numbers the network needs. `bays` is how many loading bays the yard data lists. */
export function siteFor(eqs, bays = 3, ground) {
  const by = (z) => eqs.find((e) => e.zone === z || e.id === z); const g = by('gate'); const p = by('packing'); const c = eqs.find((e) => e.model === 'crusher'); if (!g || !p) return null; const real = eqs.some((e) => e.look === 'gdpTower'); const w = p.dims.w; const span = Math.min(w - 14, (bays - 1) * 20); const at = (e) => ({ x: e.at.x, z: e.at.z, ry: e.at.ry || 0 });
  return { real, newGate: true, y: 0.2, gate: { ...at(g), ry: real ? Math.PI : g.at.ry || 0 }, packing: { x: p.at.x, z: p.at.z, d: p.dims.d, bays: Array.from({ length: bays }, (_, i) => p.at.x + (bays > 1 ? (i / (bays - 1) - 0.5) * span : 0)) }, crusher: c ? at(c) : null, quarry: real ? -262 : -200, ground };
}
