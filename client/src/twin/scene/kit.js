// Geometry kit. Builders add shapes to named parts; finish() turns each part into
// one mesh per material, so a machine costs a handful of draw calls however
// detailed it is. Shapes are written straight into packed buffers with
//   position, normal, uvm (position on the surface in metres),
//   tint (colour + worn-edge flag) and srf (surface layer, roughness, metal, dust)
// which the shader in detail.js turns into cladding, weld seams, rust and dust.
import * as THREE from 'three';
import { colorOf, cssOf, surfaceOf } from './materials';
import { LAYERS, detailed, hotWall } from './detail';

const V = (a) => (a.isVector3 ? a.clone() : new THREE.Vector3(...a));
const UP = new THREE.Vector3(0, 1, 0); const TAU = Math.PI * 2;

/** Materials of one machine. Own copies, so it can fade, tint or be cut open alone. The `…In` set is for what is inside: it stays whole when the outside is cut. */
export function surfaces() {
  const out = base(); const inn = base(); inn.glow = hotWall(); out.base = detailed(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, emissiveIntensity: 0 })); for (const k of Object.keys(inn)) out[`${k}In`] = inn[k]; return out;
}
function base() {
  return {
    std: detailed(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, emissiveIntensity: 0 })),
    grate: detailed(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, emissiveIntensity: 0 }), { grate: true }),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.35, transparent: true, opacity: 0.55, depthWrite: false, envMapIntensity: 1.6 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  };
}

/* ── Scratch space for the shape being made ─────────────────────────────── */
let P = new Float32Array(12288); let Q = new Float32Array(12288); let U = new Float32Array(8192); let W = new Uint8Array(4096); let I = new Uint32Array(24576); let nv = 0; let ni = 0;
const grow = (A, n) => { const B = new A.constructor(Math.max(n, A.length * 2)); B.set(A); return B; };
const start = () => { nv = 0; ni = 0; };
function vt(x, y, z, a, b, c, u, v, w = 0) {
  if (nv * 3 + 3 > P.length) { P = grow(P, nv * 3 + 3); Q = grow(Q, nv * 3 + 3); } if (nv * 2 + 2 > U.length) U = grow(U, nv * 2 + 2); if (nv + 1 > W.length) W = grow(W, nv + 1);
  P[nv * 3] = x; P[nv * 3 + 1] = y; P[nv * 3 + 2] = z; Q[nv * 3] = a; Q[nv * 3 + 1] = b; Q[nv * 3 + 2] = c; U[nv * 2] = u; U[nv * 2 + 1] = v; W[nv] = w; return nv++;
}
function tr(a, b, c) { if (ni + 3 > I.length) I = grow(I, ni + 3); I[ni++] = a; I[ni++] = b; I[ni++] = c; }
/** Triangle whose front faces the way its corner normals point. */
function tn(a, b, c) {
  const [ax, ay, az] = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]]; const ux = P[b * 3] - ax; const uy = P[b * 3 + 1] - ay; const uz = P[b * 3 + 2] - az; const vx = P[c * 3] - ax; const vy = P[c * 3 + 1] - ay; const vz = P[c * 3 + 2] - az;
  const nx = uy * vz - uz * vy; const ny = uz * vx - ux * vz; const nz = ux * vy - uy * vx; const d = nx * (Q[a * 3] + Q[b * 3] + Q[c * 3]) + ny * (Q[a * 3 + 1] + Q[b * 3 + 1] + Q[c * 3 + 1]) + nz * (Q[a * 3 + 2] + Q[b * 3 + 2] + Q[c * 3 + 2]); if (d < 0) tr(a, c, b); else tr(a, b, c);
}
const quad = (a, b, c, d) => { tn(a, b, c); tn(a, c, d); };

/* ── Shapes ─────────────────────────────────────────────────────────────── */
const sg = (k) => (k ? 1 : -1);
/** Box with eased edges: the bevel catches light and wears first. */
function boxS(w, h, d, bev) {
  start(); const H = [w / 2, h / 2, d / 2]; const b = bev; const id = (k, s, i, j, e) => e * 24 + k * 8 + s * 4 + i * 2 + j;
  for (let e = 0; e < (b ? 2 : 1); e++) for (let k = 0; k < 3; k++) { const a = k === 0 ? 2 : 0; const c = k === 1 ? 2 : 1; for (let s = 0; s < 2; s++) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const p = [0, 0, 0]; p[k] = sg(s) * H[k]; p[a] = sg(i) * (H[a] - b); p[c] = sg(j) * (H[c] - b); vt(p[0], p[1], p[2], k === 0 ? sg(s) : 0, k === 1 ? sg(s) : 0, k === 2 ? sg(s) : 0, p[a], p[c] + (c === 1 ? H[1] : 0), e ? 255 : 0); } }
  for (let k = 0; k < 3; k++) for (let s = 0; s < 2; s++) quad(id(k, s, 0, 0, 0), id(k, s, 1, 0, 0), id(k, s, 1, 1, 0), id(k, s, 0, 1, 0));
  if (!b) return;
  // On face k, the corner whose signs are g[0..2].
  const at = (k, g) => id(k, g[k], g[k === 0 ? 2 : 0], g[k === 1 ? 2 : 1], 1);
  for (let e = 0; e < 3; e++) { const p = (e + 1) % 3; const q = (e + 2) % 3; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const g0 = [0, 0, 0]; g0[p] = i; g0[q] = j; const g1 = [...g0]; g1[e] = 1; quad(at(p, g0), at(p, g1), at(q, g1), at(q, g0)); } }
  for (let i = 0; i < 8; i++) { const g = [i & 1, (i >> 1) & 1, (i >> 2) & 1]; tn(at(0, g), at(1, g), at(2, g)); }
}
/** Turned shape: profile points [radius, height] going up the outside. */
function turnS(prof, seg, { smooth = false, from = 0, arc = TAU, u0 = 0 } = {}) {
  start(); const n = prof.length; const nm = []; let len = 0; const L = [0]; for (let i = 0; i < n - 1; i++) { const dr = prof[i + 1][0] - prof[i][0]; const dy = prof[i + 1][1] - prof[i][1]; const l = Math.hypot(dr, dy) || 1e-9; nm.push([dy / l, -dr / l]); len += l; L.push(len); }
  let rm = 0; for (const p of prof) rm = Math.max(rm, p[0]); const cs = []; for (let i = 0; i <= seg; i++) { const a = from + (arc * i) / seg; cs.push([Math.sin(a), Math.cos(a), a]); }
  const row = (r, y, m, v, w) => { const b = nv; for (const [s, c, a] of cs) vt(s * r, y, c * r, s * m[0], m[1], c * m[0], u0 + a * rm, v, w); return b; };
  const join = (a, b) => { for (let i = 0; i < seg; i++) { quad(a + i, a + i + 1, b + i + 1, b + i); } };
  if (smooth) { let prev = -1; for (let i = 0; i < n; i++) { const a = nm[Math.max(0, i - 1)]; const b = nm[Math.min(n - 2, i)]; const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1; const r = row(prof[i][0], prof[i][1], [(a[0] + b[0]) / l, (a[1] + b[1]) / l], L[i], 0); if (prev >= 0) join(prev, r); prev = r; } return; }
  for (let i = 0; i < n - 1; i++) { const w = prof[i][2] ? 255 : 0; join(row(prof[i][0], prof[i][1], nm[i], L[i], w), row(prof[i + 1][0], prof[i + 1][1], nm[i], L[i + 1], w)); }
}
/** Flat-sided bar: outline [x, z] pushed up by `len`. */
function barS(poly, len, caps = true) {
  start(); let area = 0; const n = poly.length; for (let i = 0; i < n; i++) { const a = poly[i]; const b = poly[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; } const o = area > 0 ? 1 : -1; let u = 0;
  for (let i = 0; i < n; i++) { const a = poly[i]; const b = poly[(i + 1) % n]; const dx = b[0] - a[0]; const dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1e-9; const nx = (dz / l) * o; const nz = (-dx / l) * o; const q = [vt(a[0], 0, a[1], nx, 0, nz, u, 0), vt(b[0], 0, b[1], nx, 0, nz, u + l, 0), vt(b[0], len, b[1], nx, 0, nz, u + l, len), vt(a[0], len, a[1], nx, 0, nz, u, len)]; quad(...q); u += l; }
  if (!caps) return; const tri = THREE.ShapeUtils.triangulateShape(poly.map((p) => new THREE.Vector2(p[0], p[1])), []);
  for (const [y, s] of [[0, -1], [len, 1]]) { const b0 = nv; for (const p of poly) vt(p[0], y, p[1], 0, s, 0, p[0], p[1]); for (const t of tri) tn(b0 + t[0], b0 + t[1], b0 + t[2]); }
}
/** Ease the corners of a route with true bends of radius R. */
export function route(pts, R) {
  const p = pts.map(V); if (p.length < 3 || !R) return p; const out = [p[0]];
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i - 1].clone().sub(p[i]); const b = p[i + 1].clone().sub(p[i]); const la = a.length(); const lb = b.length(); a.divideScalar(la || 1); b.divideScalar(lb || 1); const ang = Math.PI - a.angleTo(b); if (ang < 0.03) { out.push(p[i]); continue; }
    const t = Math.min(R * Math.tan(ang / 2), la * 0.48, lb * 0.48); const r = t / Math.tan(ang / 2); const mid = a.clone().add(b).normalize(); const c = p[i].clone().addScaledVector(mid, Math.hypot(r, t)); const s = p[i].clone().addScaledVector(a, t).sub(c); const e = p[i].clone().addScaledVector(b, t).sub(c); const n = Math.max(2, Math.ceil(ang / 0.22)); const sw = s.angleTo(e) || 1e-6;
    for (let k = 0; k <= n; k++) { const f = k / n; out.push(c.clone().addScaledVector(s, Math.sin((1 - f) * sw) / Math.sin(sw)).addScaledVector(e, Math.sin(f * sw) / Math.sin(sw))); }
  }
  out.push(p[p.length - 1]); return out;
}
/** Round pipe along points; the ring is carried along without twisting. `rad` may vary along the length (0–1). */
function pipeS(p, rad, seg, caps) {
  start(); const n = p.length; const T = []; for (let i = 0; i < n; i++) T.push(p[Math.min(n - 1, i + 1)].clone().sub(p[Math.max(0, i - 1)]).normalize()); let N1 = Math.abs(T[0].y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP.clone(); N1.addScaledVector(T[0], -N1.dot(T[0])).normalize(); let s = 0; let total = 0; for (let i = 1; i < n; i++) total += p[i].distanceTo(p[i - 1]); let prev = -1; const B = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    if (i) { s += p[i].distanceTo(p[i - 1]); N1 = N1.clone().addScaledVector(T[i], -N1.dot(T[i])).normalize(); } B.crossVectors(T[i], N1); const r = typeof rad === 'function' ? rad(s / total) : rad; const b = nv; for (let k = 0; k <= seg; k++) { const a = (k / seg) * TAU; const c = Math.cos(a); const q = Math.sin(a); const x = N1.x * c + B.x * q; const y = N1.y * c + B.y * q; const z = N1.z * c + B.z * q; vt(p[i].x + x * r, p[i].y + y * r, p[i].z + z * r, x, y, z, a * r, s); } if (prev >= 0) for (let k = 0; k < seg; k++) quad(prev + k, prev + k + 1, b + k + 1, b + k); prev = b;
    if (caps && (i === 0 || i === n - 1)) { const g = i ? 1 : -1; const c0 = vt(p[i].x, p[i].y, p[i].z, T[i].x * g, T[i].y * g, T[i].z * g, 0, 0); const b1 = nv; for (let k = 0; k <= seg; k++) { const j = (b + k) * 3; vt(P[j], P[j + 1], P[j + 2], T[i].x * g, T[i].y * g, T[i].z * g, Math.cos((k / seg) * TAU) * r, Math.sin((k / seg) * TAU) * r); } for (let k = 0; k < seg; k++) tn(c0, b1 + k, b1 + k + 1); }
  }
}
/** Four-sided hopper or transition between two level rectangles. */
function funnelS(w0, d0, w1, d1, h, ox, oz) {
  start(); const c = (w, d, y, x, z) => [[-w / 2 + x, y, -d / 2 + z], [w / 2 + x, y, -d / 2 + z], [w / 2 + x, y, d / 2 + z], [-w / 2 + x, y, d / 2 + z]]; const lo = c(w0, d0, 0, ox, oz); const hi = c(w1, d1, h, 0, 0); const mid = new THREE.Vector3(ox / 2, h / 2, oz / 2);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; const [a, b, e, f] = [lo[i], lo[j], hi[j], hi[i]].map((q) => new THREE.Vector3(...q)); const n = new THREE.Vector3().crossVectors(b.clone().add(e).sub(a).sub(f), e.clone().add(f).sub(a).sub(b)).normalize(); if (n.dot(a.clone().add(e).multiplyScalar(0.5).sub(mid)) < 0) n.negate(); const l0 = a.distanceTo(b); const l1 = f.distanceTo(e); const s = a.clone().add(b).distanceTo(e.clone().add(f)) / 2; quad(vt(a.x, a.y, a.z, n.x, n.y, n.z, -l0 / 2, 0), vt(b.x, b.y, b.z, n.x, n.y, n.z, l0 / 2, 0), vt(e.x, e.y, e.z, n.x, n.y, n.z, l1 / 2, s), vt(f.x, f.y, f.z, n.x, n.y, n.z, -l1 / 2, s)); }
}

/* ── Packed buffers ─────────────────────────────────────────────────────── */
class Bin {
  constructor(plain) { this.plain = plain; this.n = 0; this.m = 0; this.p = new Float32Array(3072); this.q = new Int16Array(4096); this.u = new Float32Array(2048); this.t = plain ? new Float32Array(3072) : new Uint8Array(4096); this.s = plain ? null : new Uint8Array(4096); this.i = new Uint32Array(6144); this.l = null; }
  room(v, k) { if ((this.n + v) * 3 > this.p.length) { const c = Math.max(this.n + v, (this.p.length / 3) * 2); this.p = grow(this.p, c * 3); this.q = grow(this.q, c * 4); this.u = grow(this.u, c * 2); this.t = grow(this.t, c * (this.plain ? 3 : 4)); if (this.s) this.s = grow(this.s, c * 4); if (this.l) this.l = grow(this.l, c); } if (this.m + k > this.i.length) this.i = grow(this.i, this.m + k); }
  geometry(name) {
    const g = new THREE.BufferGeometry(); const n = this.n; const A = (a, k, norm) => new THREE.BufferAttribute(a.slice(0, n * k), k, norm);
    g.setAttribute('position', A(this.p, 3)); g.setAttribute('normal', A(this.q, 4, true));
    if (name === 'sign') g.setAttribute('uv', A(this.u, 2)); else if (this.plain) g.setAttribute('color', A(this.t, 3)); else { g.setAttribute('uvm', A(this.u, 2)); g.setAttribute('tint', A(this.t, 4, true)); g.setAttribute('srf', A(this.s, 4, true)); } if (this.l) { g.userData.slots = this.l.slice(0, n); g.setAttribute('lit', new THREE.BufferAttribute(new Uint8Array(n), 1)); }
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(this.i.subarray(0, this.m)) : this.i.slice(0, this.m), 1)); return g;
  }
}
const q3 = new THREE.Vector3(); const M0 = new THREE.Matrix4(); const nm3 = new THREE.Matrix3();

export class Kit {
  constructor() { this.parts = new Map(); this.cur = null; this.stack = []; this.top = null; this.defs = {}; this.signs = []; this.part('body'); }

  /** Start (or return to) a part. `out` is where it moves in the exploded view; `pivot` gives it its own origin and tilt. */
  part(key, out, pivot) {
    if (!this.parts.has(key)) this.parts.set(key, { key, out: out || null, pivot: pivot || null, bins: new Map(), extra: [], subs: {} });
    const p = this.parts.get(key); if (out) p.out = out; if (pivot) p.pivot = pivot; this.cur = p; return this;
  }
  /** A piece of the current part that turns on its own. Shapes given {sub: name} are placed around its centre. */
  sub(name, x, y, z, rot) { this.cur.subs[name] = { at: [x, y, z], rot }; return this; }
  /** Build inside a moved and turned frame. */
  at(x, y, z, ry, fn, rx = 0, rz = 0) { const m = Kit.mx(x, y, z, rx, ry || 0, rz); const old = this.top; this.top = old ? old.clone().multiply(m) : m; fn(this); this.top = old; return this; }
  /** Run `fn` with options every shape inside inherits (fine, inner, spin …). */
  with(o, fn) { const old = this.defs; this.defs = { ...old, ...o }; fn(this); this.defs = old; return this; }

  /**
   * Store the scratch shape. Options:
   *   m std | grate | glass | glow | base (never cut open: foundations)     s, r, mt, d  override layer, roughness, metal, dust     k colour gain
   *   inner seen only when opened      cut inner, but cut with the outside      spin turns with the part
   *   slot which belt or pipe this is, so one route can keep its colour (World.answer)
   *   sub  piece that turns alone      fine drawn only near the camera          tint(position) → colour
   */
  put(color, o0 = {}, mx = null) {
    const o = Object.keys(this.defs).length ? { ...this.defs, ...o0 } : o0; const m = o.m === 'steel' || o.m === 'paint' || !o.m ? 'std' : o.m; const plain = m === 'glow' || m === 'glass' || m === 'sign'; const key = `${m}|${o.inner ? 1 : 0}|${o.cut ? 1 : 0}|${o.fine ? 1 : 0}|${o.sub ? `s:${o.sub}` : o.spin ? 'r' : ''}`;
    let b = this.cur.bins.get(key); if (!b) this.cur.bins.set(key, b = new Bin(plain)); b.room(nv, ni); if (o.slot && !plain) { if (!b.l) b.l = new Uint8Array(b.p.length / 3); b.l.fill(o.slot, b.n, b.n + nv); }
    const T = this.top && !o.sub ? (mx ? M0.multiplyMatrices(this.top, mx) : this.top) : mx; const e = T ? T.elements : null; if (T) nm3.getNormalMatrix(T); const f = nm3.elements;
    const c = colorOf(color, o.k ?? 1); const sf = surfaceOf(color); const L = LAYERS[o.s || sf.s].i; const R = Math.round((o.r ?? sf.r) * 255); const Me = Math.round((o.mt ?? sf.mt) * 255); const D = Math.round((o.inner && !o.cut ? 0 : o.d ?? sf.d) * 255); const at = b.n; const s8 = (x) => Math.min(255, Math.round(Math.sqrt(Math.max(0, x)) * 255)); let cr = s8(c.r); let cg = s8(c.g); let cb = s8(c.b);
    for (let i = 0; i < nv; i++) {
      let x = P[i * 3]; let y = P[i * 3 + 1]; let z = P[i * 3 + 2]; let a = Q[i * 3]; let g = Q[i * 3 + 1]; let h = Q[i * 3 + 2];
      if (e) { const X = e[0] * x + e[4] * y + e[8] * z + e[12]; const Y = e[1] * x + e[5] * y + e[9] * z + e[13]; z = e[2] * x + e[6] * y + e[10] * z + e[14]; x = X; y = Y; const A = f[0] * a + f[3] * g + f[6] * h; const G = f[1] * a + f[4] * g + f[7] * h; h = f[2] * a + f[5] * g + f[8] * h; a = A; g = G; const l = Math.hypot(a, g, h) || 1; a /= l; g /= l; h /= l; }
      const j = at + i; b.p[j * 3] = x; b.p[j * 3 + 1] = y; b.p[j * 3 + 2] = z; b.q[j * 4] = a * 32767; b.q[j * 4 + 1] = g * 32767; b.q[j * 4 + 2] = h * 32767; b.u[j * 2] = U[i * 2]; b.u[j * 2 + 1] = U[i * 2 + 1];
      let cc = c; if (o.tint) { cc = o.tint(q3.set(x, y, z), i); if (!plain) { cr = s8(cc.r); cg = s8(cc.g); cb = s8(cc.b); } }
      if (plain) { b.t[j * 3] = cc.r; b.t[j * 3 + 1] = cc.g; b.t[j * 3 + 2] = cc.b; } else { b.t[j * 4] = cr; b.t[j * 4 + 1] = cg; b.t[j * 4 + 2] = cb; b.t[j * 4 + 3] = W[i]; b.s[j * 4] = L; b.s[j * 4 + 1] = R; b.s[j * 4 + 2] = Me; b.s[j * 4 + 3] = D; }
    }
    const flip = T && T.determinant() < 0; for (let i = 0; i < ni; i += 3) { b.i[b.m + i] = at + I[i]; b.i[b.m + i + 1] = at + I[i + (flip ? 2 : 1)]; b.i[b.m + i + 2] = at + I[i + (flip ? 1 : 2)]; } b.n += nv; b.m += ni; return this;
  }
  /** A ready-made geometry. A `color` attribute, if present, wins over the given colour. */
  geo(g, color, o = {}) {
    start(); const p = g.attributes.position; if (!g.attributes.normal) g.computeVertexNormals(); const n = g.attributes.normal; const u = g.attributes.uvm; const own = !o.tint && g.attributes.color; for (let i = 0; i < p.count; i++) vt(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), u ? u.getX(i) : p.getX(i), u ? u.getY(i) : p.getZ(i));
    if (g.index) for (let i = 0; i < g.index.count; i += 3) tr(g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2)); else for (let i = 0; i < p.count; i += 3) tr(i, i + 1, i + 2);
    const c = new THREE.Color(); this.put(color, own ? { ...o, tint: (_, i) => c.setRGB(own.getX(i), own.getY(i), own.getZ(i)) } : o, o.mx || null); g.dispose(); return this;
  }

  static mx(x, y, z, rx = 0, ry = 0, rz = 0) { return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)); }

  /** What stands on the ground goes a little way into it: open earth lies a hand's breadth lower than a paved yard, and nothing may hover. */
  sunk(y, o) { return this.earth && y === 0 && !o.sub && !o.rx && !o.rz && !(this.top && Math.abs(this.top.elements[13]) + Math.abs(this.top.elements[5] - 1) > 0.02) ? 0.16 : 0; }
  /** Box standing on y. */
  box(w, h, d, x, y, z, c, o = {}) { const dig = this.sunk(y, o); if (dig) { h += dig; y -= dig; } const t = Math.min(w, h, d); if (!o.m && !o.inner && !this.defs.inner && !this.top && t > 0.9 && w > 1.2 && d > 1.2 && y < 0.7 && typeof c === 'string' && c.startsWith('concrete')) o = { ...o, m: 'base' }; boxS(w, h, d, o.bev ?? (t > 0.22 ? Math.min(0.06, t * 0.07) : 0)); return this.put(c, o, Kit.mx(x, y + h / 2, z, o.rx, o.ry, o.rz)); }
  /** Upright cylinder or cone standing on y. */
  cyl(rt, rb, h, x, y, z, c, o = {}) { const dig = rt === rb ? this.sunk(y, o) : 0; if (dig) { h += dig; y -= dig; } const seg = o.seg || Math.round(THREE.MathUtils.clamp(14 + Math.max(rt, rb) * 7, 10, 64)); const f = Math.min(0.05, h * 0.2, Math.max(rt, rb) * 0.08); turnS(o.open ? [[rb, 0], [rt, h]] : [[0, 0], [Math.max(0, rb - f), 0], [rb, f, 0], [rt, h - f], [Math.max(0, rt - f), h], [0, h]].map((p, i) => (i === 1 || i === 3 ? [p[0], p[1], 1] : p)), seg, { from: o.from, arc: o.arc }); return this.put(c, o, Kit.mx(x, y, z, o.rx, o.ry, o.rz)); }
  /** Lying cylinder centred on (x, y, z), along 'x' or 'z'. */
  lie(r, len, x, y, z, c, o = {}) { const r2 = o.r2 ?? r; const seg = o.seg || Math.round(THREE.MathUtils.clamp(14 + Math.max(r, r2) * 7, 10, 64)); const f = Math.min(0.05, len * 0.2, Math.max(r, r2) * 0.08); turnS(o.open ? [[r2, -len / 2], [r, len / 2]] : [[0, -len / 2], [Math.max(0, r2 - f), -len / 2, 1], [r2, -len / 2 + f], [r, len / 2 - f, 1], [Math.max(0, r - f), len / 2], [0, len / 2]], seg); return this.put(c, o, o.axis === 'z' ? Kit.mx(x, y, z, Math.PI / 2) : Kit.mx(x, y, z, 0, 0, Math.PI / 2)); }
  /** Turned shape from a profile [[r, y], …]; axis 'y' (default), 'x' or 'z'. */
  turn(prof, x, y, z, c, o = {}) { let rm = 0; for (const p of prof) rm = Math.max(rm, p[0]); turnS(prof, o.seg || Math.round(THREE.MathUtils.clamp(14 + rm * 7, 10, 72)), o); return this.put(c, o, o.axis === 'x' ? Kit.mx(x, y, z, 0, 0, -Math.PI / 2) : o.axis === 'z' ? Kit.mx(x, y, z, Math.PI / 2) : Kit.mx(x, y, z, o.rx, o.ry, o.rz)); }
  /** Flat-bar ring round a cylinder of radius r: stiffeners, girders, flanges. `t` out, `w` along the axis. */
  band(r, t, w, x, y, z, c, o = {}) { return this.turn([[r - 0.02, -w / 2], [r + t, -w / 2], [r + t, w / 2], [r - 0.02, w / 2]], x, y, z, c, o); }
  ring(r, tube, x, y, z, c, o = {}) { return this.band(r - tube * 0.4, tube * 1.6, tube * 1.7, x, y, z, c, { ...o, axis: o.axis === 'y' ? 'y' : o.axis === 'z' ? 'z' : 'x' }); }
  ball(r, x, y, z, c, o = {}) { const n = o.seg2 || 9; const prof = []; for (let i = o.half ? n / 2 : 0; i <= n; i++) { const a = -Math.PI / 2 + (Math.PI * i) / n; prof.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r]); } turnS(prof, o.seg || Math.round(THREE.MathUtils.clamp(12 + r * 8, 10, 48)), { smooth: true }); return this.put(c, o, Kit.mx(x, y, z)); }
  /** Pipe or duct with real bends. o.bend radius, o.caps. */
  pipe(pts, r, c, o = {}) { const rm = typeof r === 'function' ? r(0) : r; pipeS(route(pts, o.bend ?? rm * 2.4), r, o.seg || Math.round(THREE.MathUtils.clamp(10 + rm * 12, 7, 36)), o.caps); return this.put(c, o); }
  /** Four-sided hopper: bottom w0×d0 at y, top w1×d1 at y + h. */
  funnel(w0, d0, w1, d1, h, x, y, z, c, o = {}) { funnelS(w0, d0, w1, d1, h, o.ox || 0, o.oz || 0); return this.put(c, o, Kit.mx(x, y, z, 0, o.ry)); }
  /** Square member between two points. */
  beam(a, b, t, c, o = {}) { const A = V(a); const B = V(b); const d = B.clone().sub(A); const L = d.length(); if (L < 1e-4) return this; const q = new THREE.Quaternion().setFromUnitVectors(UP, d.divideScalar(L)); boxS(t, L, o.t2 || t, 0); return this.put(c, o, new THREE.Matrix4().compose(A.lerp(B, 0.5), q, new THREE.Vector3(1, 1, 1))); }
  /** Round bar between two points. */
  rod(a, b, r, c, o = {}) { pipeS([V(a), V(b)], r, o.seg || 6, false); return this.put(c, o); }
  /** Rolled section between two points: 'h' column or beam, 'l' angle, 'c' channel. Depth `h` stands upright on level members. */
  sec(a, b, h, c = 'steelDark', o = {}) {
    const A = V(a); const B = V(b); const d = B.clone().sub(A); const L = d.length(); if (L < 1e-4) return this; d.divideScalar(L); const w = o.w || h * 0.55; const f = Math.max(0.018, h * 0.075); const g = Math.max(0.014, h * 0.05); const x = w / 2; const y = h / 2; const kind = o.kind || 'h';
    const poly = kind === 'l' ? [[-x, -x], [x, -x], [x, -x + g * 1.6], [-x + g * 1.6, -x + g * 1.6], [-x + g * 1.6, x], [-x, x]] : kind === 'c' ? [[-x, -y], [x, -y], [x, -y + f], [-x + g, -y + f], [-x + g, y - f], [x, y - f], [x, y], [-x, y]] : [[-x, -y], [x, -y], [x, -y + f], [g / 2, -y + f], [g / 2, y - f], [x, y - f], [x, y], [-x, y], [-x, y - f], [-g / 2, y - f], [-g / 2, -y + f], [-x, -y + f]];
    barS(poly, L, o.caps ?? false); const up = Math.abs(d.y) > 0.98 ? new THREE.Vector3(o.turn ? 1 : 0, 0, o.turn ? 0 : 1) : UP.clone(); const X = new THREE.Vector3().crossVectors(d, up).normalize(); const Z = new THREE.Vector3().crossVectors(X, d).normalize(); return this.put(c, o, new THREE.Matrix4().makeBasis(X, d, Z).setPosition(A));
  }
  /** Plate cut to an outline [x, y], standing upright, `t` thick along z. */
  plate(poly, t, x, y, z, c, o = {}) { barS(poly.map(([a, b]) => [a, -b]), t, true); return this.put(c, o, Kit.mx(x, y, z, 0, o.ry || 0).multiply(Kit.mx(0, 0, -t / 2, Math.PI / 2))); }
  /** Flat-sided bar: outline [a, b] pushed `len` along the axis, centred. 'x': a = z, b = y. 'z': a = x, b = y. 'y': a = x, b = z. */
  ext(poly, len, x, y, z, axis, c, o = {}) { const q = axis === 'y' ? poly : poly.map(([a, b]) => [a, -b]); barS(q, len, o.caps ?? true); const m = axis === 'y' ? Kit.mx(x, y - len / 2, z) : axis === 'z' ? Kit.mx(x, y, z).multiply(Kit.mx(0, 0, -len / 2, Math.PI / 2)) : Kit.mx(x, y, z, 0, Math.PI / 2).multiply(Kit.mx(0, 0, -len / 2, Math.PI / 2)); return this.put(c, o, m); }
  /** Open sheet: a cross-section [z, y] carried along x from 0 to len. u runs along, v across. */
  sheet(sec, len, x, y, z, c, o = {}) { start(); let v = 0; for (let i = 0; i < sec.length - 1; i++) { const [a, b] = [sec[i], sec[i + 1]]; const dz = b[0] - a[0]; const dy = b[1] - a[1]; const l = Math.hypot(dz, dy) || 1e-9; const ny = dz / l; const nz = -dy / l; quad(vt(0, a[1], a[0], 0, ny, nz, 0, v), vt(len, a[1], a[0], 0, ny, nz, len, v), vt(len, b[1], b[0], 0, ny, nz, len, v + l), vt(0, b[1], b[0], 0, ny, nz, 0, v + l)); v += l; } return this.put(c, o, Kit.mx(x, y, z, 0, o.ry || 0)); }
  /** Build in a frame that starts at A with x pointing at B and y as near upright as it can be. */
  between(a, b, fn) { const A = V(a); const d = V(b).sub(A); const L = d.length(); d.normalize(); const Z = new THREE.Vector3().crossVectors(d, UP); if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1); Z.normalize(); const Y = new THREE.Vector3().crossVectors(Z, d); const m = new THREE.Matrix4().makeBasis(d, Y, Z).setPosition(A); const old = this.top; this.top = old ? old.clone().multiply(m) : m; fn(L, this); this.top = old; return this; }
  /** Lit window or screen. */
  windows(n, w, h, x0, y, z, step, o = {}) { for (let i = 0; i < n; i++) this.box(w, h, 0.12, x0 + i * step, y, z, [42, 0.55, 0.6], { m: 'glow', k: o.k ?? 1, ry: o.ry }); return this; }
  /** Printed plate. `wrap` bends it round an upright cylinder of that radius centred on (x, z). */
  sign(text, w, h, x, y, z, o = {}) {
    const n = this.signs.length; this.signs.push({ text, w, h, bg: o.bg, fg: o.fg || 'white' }); const v0 = 1 - (n + 1) / 8; const v1 = 1 - n / 8; const use = Math.min(1, (w / h) * (64 / 512)); start();
    const m = o.wrap ? 14 : 1; for (let i = 0; i <= m; i++) { const f = i / m; const a = ((f - 0.5) * w) / (o.wrap || 1); const px = o.wrap ? Math.sin(a) * o.wrap : (f - 0.5) * w; const pz = o.wrap ? Math.cos(a) * o.wrap : 0; for (const [q, v] of [[0, v0], [h, v1]]) vt(px, q, pz, o.wrap ? Math.sin(a) : 0, 0, o.wrap ? Math.cos(a) : 1, f * use, v); } for (let i = 0; i < m; i++) quad(i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1);
    return this.put('white', { m: 'sign', ...(o.fine ? { fine: 1 } : {}) }, Kit.mx(x, y, z, 0, o.ry || 0));
  }
  /** A pile or fill as its own mesh, so it can be moved or scaled. The surface comes from the named material. */
  static loose(g, color) {
    const p = g.attributes.position; const n = p.count; const sf = surfaceOf(color); const c = colorOf(color); const t = new Uint8Array(n * 4); const s = new Uint8Array(n * 4); const own = g.attributes.color; const q = (x) => Math.min(255, Math.round(Math.sqrt(Math.max(0, x)) * 255));
    for (let i = 0; i < n; i++) { t.set([q(own ? own.getX(i) : c.r), q(own ? own.getY(i) : c.g), q(own ? own.getZ(i) : c.b), 0], i * 4); s.set([LAYERS[sf.s].i, Math.round(sf.r * 255), 0, 0], i * 4); }
    g.setAttribute('tint', new THREE.BufferAttribute(t, 4, true)); g.setAttribute('srf', new THREE.BufferAttribute(s, 4, true)); return new THREE.Mesh(g, detailed(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, emissiveIntensity: 0 })));
  }
  /** Add a ready-made mesh (own material) to the current part. */
  mesh(mesh, o = {}) { this.cur.extra.push([mesh, { ...this.defs, ...o }]); return this; }

  signMaterial() {
    if (!this.signs.length) return null; const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512; const x = cv.getContext('2d'); x.clearRect(0, 0, 512, 512);
    this.signs.slice(0, 8).forEach((s, i) => { const W2 = Math.min(512, (s.w / s.h) * 64); if (s.bg) { x.fillStyle = cssOf(s.bg); x.fillRect(0, i * 64, W2, 64); } x.fillStyle = cssOf(s.fg); x.textAlign = 'center'; x.textBaseline = 'middle'; let f = 46; do { x.font = `700 ${f}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; f -= 2; } while (x.measureText(s.text).width > W2 - 12 && f > 10); x.fillText(s.text, W2 / 2, i * 64 + 34); });
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.35, roughness: 0.75, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  }
  finish(mats) {
    const root = new THREE.Group(); const parts = {}; const signMat = this.signMaterial(); if (signMat) mats.sign = signMat;
    for (const p of this.parts.values()) {
      if (!p.bins.size && !p.extra.length) continue;
      const g = new THREE.Group(); const hold = new THREE.Group(); const rotor = new THREE.Group(); rotor.rotation.order = 'ZYX'; const subs = {};
      if (p.pivot) { hold.position.set(...p.pivot.at); hold.rotation.z = p.pivot.tilt || 0; }
      hold.add(rotor); g.add(hold); for (const [k, s] of Object.entries(p.subs)) { const q = new THREE.Group(); q.position.set(...s.at); if (s.rot) q.rotation.set(...s.rot); const r = new THREE.Group(); q.add(r); hold.add(q); subs[k] = r; }
      const list = [];
      for (const [key, bin] of p.bins) {
        const [m, inner, cut, fine, where] = key.split('|'); const mat = mats[inner === '1' && cut !== '1' ? `${m}In` : m] || mats[m]; const mesh = new THREE.Mesh(bin.geometry(m), mat); const solid = m === 'std' || m === 'grate' || m === 'base' || m.startsWith('duct');
        mesh.castShadow = solid && inner === '0'; mesh.receiveShadow = m !== 'glow'; mesh.userData = { part: p.key, inner: inner === '1', fine: fine === '1' }; (where === 'r' ? rotor : where ? subs[where.slice(2)] : hold).add(mesh); list.push(mesh);
      }
      for (const [mesh, o] of p.extra) { mesh.userData = { ...mesh.userData, part: p.key, inner: !!o.inner, own: true }; (o.sub ? subs[o.sub] : o.spin ? rotor : hold).add(mesh); list.push(mesh); }
      g.userData = { part: p.key }; root.add(g); parts[p.key] = { key: p.key, group: g, rotor, subs, meshes: list, out: p.out ? new THREE.Vector3(...p.out) : new THREE.Vector3() };
      p.bins.clear();
    }
    return { root, parts };
  }
}
