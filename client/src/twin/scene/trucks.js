// The lorries of a works, drawn. Where each one is and what it does is decided in
// model/trucks.js; this file only blends the last two steps of that simulation
// and writes matrices, once a frame, without React. Every kind of body, wheel,
// lamp and load is one instanced mesh, so thirty lorries cost a few dozen draw calls.
// Bolts and treads are drawn on the lorries near the camera only.
import * as THREE from 'three';
import { Kit } from './kit';
import { detailed } from './detail';
import { colorOf, cssOf, hsl } from './materials';
import { AXLES, BODY, DECK, PLATES, WHEEL, bulker, lamps, rigid, tipBody, tipGate, tipper, tractor, wheel } from './lorry';
import { Bags, bagMatrix, brick, gradeIndex } from './bags';
import { Paving, roadMaterial } from './land';
import { drape, solids } from './level';
import { TIP, siteFor } from '../model/lanes';
import { MODELS, Traffic } from '../model/trucks';
import { rng } from '../model/signals';

const V3 = THREE.Vector3; const M4 = THREE.Matrix4; const CAP = 48; const NEAR = 62; const HP = Math.PI / 2;
/** Cab and body paint, by the lorry's `coat`. The last one is the mine's own yellow. */
const COATS = [[38, 0.1, 0.8], [212, 0.62, 0.33], [6, 0.66, 0.36], [24, 0.72, 0.42], [150, 0.4, 0.26], [44, 0.42, 0.7], [205, 0.12, 0.56], [40, 0.8, 0.48]];
const TARPS = [[212, 0.5, 0.3], [24, 0.66, 0.42], [150, 0.34, 0.24], [40, 0.1, 0.2], [205, 0.4, 0.42]];
const LOADS = { limestone: 'limestone', gypsum: [38, 0.07, 0.74], coal: 'coal', petcoke: 'coal', slag: 'slag', laterite: 'laterite', iron: 'laterite', 'fly ash': 'ash' };
const loadColor = (name = '') => { const k = Object.keys(LOADS).find((q) => name.toLowerCase().includes(q)); return colorOf(LOADS[k] || 'limestone'); };
const code = (c) => [Math.sqrt(c.r), Math.sqrt(c.g), Math.sqrt(c.b)];

/** What the packing hall and the gate need to know before they are built: which bays there are, and which way the gate faces. */
export function prepare(eqs, yard) {
  const site = siteFor(eqs, yard?.bays?.length || 3); if (!site) return eqs;
  return eqs.map((e) => (e.zone === 'gate' ? { ...e, real: site.real, at: { ...e.at, ry: site.real ? Math.PI : e.at.ry || 0 } } : e.zone === 'packing' ? { ...e, bays: site.packing.bays.map((x, i) => ({ x: x - e.at.x, id: yard?.bays?.[i]?.id || `BAY-${i + 1}`, bulk: yard?.bays?.[i] ? yard.bays[i].kind === 'Bulk' : i === site.packing.bays.length - 1, on: false, to: new V3() })) } : e));
}

/* ── Materials ──────────────────────────────────────────────────────────── */
/** Dirt that belongs to the lorry instead of the ground it drives over; `coat` parts take the lorry's own colour. */
function mine(m, coat) {
  const make = m.onBeforeCompile; const key = m.customProgramCacheKey(); m.onBeforeCompile = (s) => { make(s); s.vertexShader = s.vertexShader.replace('attribute vec2 uvm;', 'attribute vec4 aTk; attribute vec2 uvm;').replace('vWp=(modelMatrix*wq).xyz;', `vWp=transformed+vec3(aTk.w*613.0,0.0,aTk.w*377.0);${coat ? ' vTn.rgb*=aTk.rgb;' : ''}`); };
  m.customProgramCacheKey = () => `lorry${coat ? 'C' : ''}|${key}`; return m;
}
const std = () => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, emissiveIntensity: 0 });
function paints() {
  const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.5, depthWrite: false, envMapIntensity: 1.5 });
  return { std: mine(detailed(std())), coat: mine(detailed(std()), true), grate: mine(detailed(std(), { grate: true })), glass, glow: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }) };
}

/** One shape and every place it is drawn. Bolts and other fine pieces are a second set that only near lorries join. */
class Batch {
  constructor(group, mats, fn, cap = CAP) {
    const K = new Kit(); fn(K); const all = Object.values(K.finish(mats).parts).flatMap((p) => p.meshes);
    this.sets = [false, true].map((fine) => { const list = all.filter((m) => !!m.userData.fine === fine); if (!list.length) return null; const im = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16).setUsage(THREE.DynamicDrawUsage); const tk = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); const meshes = list.map((m) => { m.geometry.setAttribute('aTk', tk); const x = new THREE.InstancedMesh(m.geometry, m.material, cap); x.instanceMatrix = im; x.frustumCulled = false; x.receiveShadow = m.receiveShadow; x.castShadow = false; x.count = 0; group.add(x); return x; }); return { im, tk, meshes, n: 0 }; }); this.cap = cap;
  }
  begin() { for (const s of this.sets) if (s) s.n = 0; }
  add(m, near, tk) { for (let i = 0; i < 2; i++) { const s = this.sets[i]; if (!s || (i && !near) || s.n >= this.cap) continue; m.toArray(s.im.array, s.n * 16); s.tk.array.set(tk, s.n * 4); s.n++; } }
  end() { for (const s of this.sets) if (s) { for (const x of s.meshes) { x.count = s.n; x.visible = s.n > 0; } if (s.n) { s.im.needsUpdate = true; s.tk.needsUpdate = true; } } }
}
/** Lamps: the same shape, each with its own brightness. */
class Glow {
  constructor(group, mat, k, kind) { const K = new Kit(); lamps(K, k, kind); const m = Object.values(K.finish({ glow: mat }).parts)[0].meshes[0]; this.x = new THREE.InstancedMesh(m.geometry, mat, CAP); this.x.setColorAt(0, new THREE.Color()); this.x.frustumCulled = false; this.x.count = 0; group.add(this.x); this.c = new THREE.Color(); }
  begin() { this.x.count = 0; } add(m, b) { const i = this.x.count; if (b <= 0 || i >= CAP) return; this.x.count = i + 1; this.x.setMatrixAt(i, m); this.x.setColorAt(i, this.c.setScalar(b)); } end() { this.x.visible = this.x.count > 0; this.x.instanceMatrix.needsUpdate = true; this.x.instanceColor.needsUpdate = true; }
}

/* ── Loads ──────────────────────────────────────────────────────────────── */
/** Stones heaped in a tipping body, floor at y = 0, one metre of fill at full load. */
function heapOf(seed) {
  const r = rng(seed); const nx = 46; const nz = 18; const L = 6.7; const W = 2.22; const pos = []; const idx = []; const bump = Array.from({ length: 5 }, () => [0.6 + r() * 5.4, (r() - 0.5) * 1.2, 0.25 + r() * 0.35, 0.7 + r() * 0.8]); const n = (x, z) => 0.5 + 0.5 * Math.sin(x * 9.1 + Math.sin(z * 13) * 2.2) * Math.sin(z * 11.3 + Math.sin(x * 7.7) * 1.9);
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const x = (i / nx) * L - 0.5; const z = (j / nz - 0.5) * W; const e = Math.min(1, Math.min(i, nx - i) / 5) * Math.min(1, Math.min(j, nz - j) / 3); let y = 0.92 + 0.3 * e; for (const [a, b, h, w] of bump) y += h * Math.exp(-((x - a) ** 2 + (z - b) ** 2 * 1.4) / (w * w)) * e; pos.push(x, y + (n(x, z) - 0.5) * 0.11 * e, z); }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = i * (nz + 1) + j; idx.push(a, a + 1, a + nz + 1, a + 1, a + nz + 2, a + nz + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Tarpaulin over a load of bags, with its ropes: runs back from the headboard, x 0 to −1 (stretched to the sheeted length), floor at y = 0, 1.35 m of bags. */
function tarpOf() {
  const nx = 84; const H = 1.4; const L = DECK.len + 0.3; const half = DECK.w / 2; const fold = (x, s) => 0.045 * Math.sin(x * 5.1 + s * 3) + 0.03 * Math.sin(x * 11.7 + s) + 0.016 * Math.sin(x * 23 + 2 * s);
  const sec = (x) => { const bag = 0.035 * Math.sin(x * 8.7) + 0.022 * Math.sin(x * 13.3 + 1.7); const out = []; for (const s of [-1, 1]) { const q = [[1.36, 0.2 + fold(x, s) * 1.6], [1.345, 0.42 + fold(x, s) * 0.6], [1.33 + fold(x, s) * 0.5, 0.6], [1.29, 0.72], [half + 0.05 + fold(x, s) * 0.5, 0.95], [half + 0.03 + fold(x + 2, s) * 0.5, H - 0.12], [half - 0.1, H + 0.02 + bag], [half - 0.42, H + 0.05 + 0.03 * Math.sin(x * 6.3 + s) + bag], [half - 0.8, H + 0.075 + 0.03 * Math.sin(x * 7.9 + 2 * s)]].map(([z, y]) => [s * z, y]); if (s < 0) out.push(...q, [0, H + 0.085 + 0.03 * Math.sin(x * 9.1)]); else out.push(...q.reverse()); } return out; };
  const pos = []; const uvm = []; const idx = []; let m = 0; for (let i = 0; i <= nx; i++) { const x = (i / nx) * L; const end = Math.min(1, (nx - i) / 3); const S = sec(x); m = S.length; let v = 0; S.forEach(([z, y], j) => { if (j) v += Math.hypot(z - S[j - 1][0], y - S[j - 1][1]); pos.push(-x / L, end < 1 ? 0.25 + (y - 0.25) * (0.35 + 0.65 * Math.sqrt(end)) : y, z); uvm.push(x, v); }); } for (let i = 0; i < nx; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j; idx.push(a, a + 1, a + m, a + 1, a + m + 1, a + m); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uvm', new THREE.Float32BufferAttribute(uvm, 2)); g.setIndex(idx); g.scale(L, 1, 1); g.computeVertexNormals(); return { g, sec, L };
}

/* ── Number plates ──────────────────────────────────────────────────────── */
class Plates {
  constructor(group) {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; this.x = cv.getContext('2d'); this.tex = new THREE.CanvasTexture(cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8; this.at = new Map(); this.free = Array.from({ length: 32 }, (_, i) => i); const m = new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.5, metalness: 0 });
    m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCell;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=vec2((mod(aCell,4.0)+uv.x)*0.25,1.0-(floor(aCell*0.25)+1.0-uv.y)*0.125);'); }; m.customProgramCacheKey = () => 'plates';
    const g = new THREE.PlaneGeometry(0.52, 0.115).rotateY(HP); this.cell = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 2), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aCell', this.cell); this.mesh = new THREE.InstancedMesh(g, m, CAP * 2); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; group.add(this.mesh);
  }
  of(t) { let c = this.at.get(t.id); if (c != null) return c; c = this.free.pop(); if (c == null) return -1; this.at.set(t.id, c); const x = this.x; const px = (c % 4) * 256; const py = Math.floor(c / 4) * 64; x.fillStyle = cssOf([47, 0.88, 0.52]); x.fillRect(px, py, 256, 64); x.strokeStyle = cssOf([0, 0, 0.1]); x.lineWidth = 3; x.strokeRect(px + 4, py + 4, 248, 56); x.fillStyle = cssOf([0, 0, 0.08]); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 40px "Barlow Condensed", "Arial Narrow", Arial, sans-serif'; const s = t.plate.startsWith('Mine') ? `SC MINE ${String(t.id).padStart(2, '0')}` : t.plate; x.fillText(s, px + 128, py + 34, 232); this.tex.needsUpdate = true; return c; }
  keep(ids) { for (const [id, c] of this.at) if (!ids.has(id)) { this.at.delete(id); this.free.push(c); } }
}

const m1 = new M4(); const m2 = new M4(); const m3 = new M4(); const m4 = new M4(); const mb = new M4(); const ms = new M4(); const mt = new M4(); const E = new THREE.Euler(0, 0, 0, 'YZX'); const Q = new THREE.Quaternion(); const P = new V3(); const S = new V3(1, 1, 1);
/** Matrix from place, heading and pitch, without making new objects. */
const pose = (m, x, y, z, h, p = 0, sx = 1, sy = 1, sz = 1) => m.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, h, p)), S.set(sx, sy, sz));
const ONES = [1, 1, 1, 0.5];

export class Fleet {
  constructor({ equipment, yard, plant, ground, sunDir, dark, c }) {
    this.sim = new Traffic(equipment, yard, { plant, ground }); this.group = new THREE.Group(); this.c = c; this.sun = sunDir; this.dark = dark; this.place = new Map(); this.time = 0; this.sel = null; this.box = new THREE.Box3(); this.on = this.sim.ok; if (!this.on) return;
    const g = this.group; const A = this.mats = paints(); const B = (fn, cap) => new Batch(g, A, fn, cap);
    this.b = { rigid: B(rigid), tractor: B(tractor), bulker: B((K) => bulker(K)), tipper: B(tipper), body: B((K) => tipBody(K)), gate: B((K) => tipGate(K)), one: B((K) => wheel(K, false), CAP * 4), two: B((K) => wheel(K, true), CAP * 6), heap: B((K) => K.geo(heapOf('h'), 'white', { m: 'coat', s: 'gran', r: 0.95, d: 0.3 })), ram: B((K) => K.cyl(1, 1, 1, 0, 0, 0, 'polished', { seg: 20 }), CAP * 4), stone: B((K) => K.geo(new THREE.DodecahedronGeometry(1, 0), 'white', { m: 'coat', s: 'gran', r: 0.95, d: 0.2 }), 240) };
    { const T = tarpOf(); this.b.tarp = B((K) => { K.geo(T.g.clone(), 'white', { m: 'coat', s: 'plaster', r: 0.6, d: 0.9 }); for (let i = 0; i < 9; i++) { const x = 0.35 + i * 1.12; const y = (a, o = 0.012) => T.sec(a).map(([z, h]) => [-a, h + o, z * 1.012]); K.pipe(y(x), 0.013, 'bag', { bend: 0, seg: 5, k: 0.8 }); if (i < 8) { const a = T.sec(x); const b = T.sec(x + 1.12); const cross = (p, q) => p.map(([z, h], j) => { const f = j / (p.length - 1); return [-(x + 1.12 * f), h * (1 - f) + q[j][1] * f + 0.018, (z * (1 - f) + q[j][0] * f) * 1.014]; }); K.pipe(cross(a, b), 0.011, 'bag', { bend: 0, seg: 5, k: 0.7 }); } } K.lie(0.001, 0.001, 0, 0, 0, 'bag'); }); T.g.dispose(); }
    this.g = {}; for (const [k, kinds] of [['tail', ['rigid', 'semi', 'tipper']], ['left', ['rigid', 'trailer', 'semi', 'tipper']], ['right', ['rigid', 'trailer', 'semi', 'tipper']], ['head', ['rigid', 'trailer', 'tipper']]]) for (const q of kinds) this.g[`${k}|${q}`] = new Glow(g, A.glow, k, q);
    this.plates = new Plates(g); this.loads = [0, 1, 2].map(() => { const b = new Bags(700, { hero: 14, close: 90, shadow: false }); g.add(b.group); b.group.matrixAutoUpdate = false; return { b, id: null, n: 0 }; }); this.shadow(); this.mark(); this.works(dark ? 0.5 : 1); this.frustum = new THREE.Frustum(); this.ball = new THREE.Sphere(new V3(), 11);
  }
  feed(y) { if (this.on) this.sim.feed(y); }
  /** Once the plant is drawn: every lane takes the height of the road, slab or deck under it, so wheels stand on the ground. */
  settle(root, skip) { if (!this.on) return; drape(this.sim.lanes, solids(root, (o) => o === this.built || skip?.(o)), { keep: (L) => L.kind === 'haul' }); this.routes(); }

  /* ── What moves ──────────────────────────────────────────────────────── */
  /** `s`: {motion, truck, routes}. `gate`, `pack` are the machines whose arms, displays and booms follow the lorries. */
  tick(dt, camera, s, gate, pack) {
    if (!this.on) return; const sim = this.sim; this.time += dt; const u = s.motion ? sim.tick(dt) : 1; const B = Object.values(this.b); const G = Object.values(this.g); for (const b of B) b.begin(); for (const q of G) q.begin(); this.frustum.setFromProjectionMatrix(m1.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); this.pn = 0; let sn = 0; const ids = new Set(); const cp = camera.position; const blink = Math.sin(this.time * 9) > 0 ? 1 : 0; const lit = this.dark ? 1 : 0.35;
    const wheels = (list, base, w, o, tk, near) => { list.forEach(([ax, st, tw], i) => { const y = WHEEL.r; const z = tw ? WHEEL.twin + 0.12 : WHEEL.single; const a = (st ? o.steer * (i ? 0.72 : 1) : 0); for (const q of [1, -1]) { m2.multiplyMatrices(base, pose(m4, ax, y, q * z, q > 0 ? a : Math.PI + a, -q * w)); (tw ? this.b.two : this.b.one).add(m2, near, tk); } }); };
    for (const t of sim.trucks) {
      ids.add(t.id); let o = this.place.get(t.id); if (!o) this.place.set(t.id, o = {}); sim.pose(t, u, o); o.t = t; const semi = t.model === 'trailer'; const M = MODELS[t.model]; const cx = o.x - Math.cos(o.h) * (M.L / 2 - M.front); const cz = o.z + Math.sin(o.h) * (M.L / 2 - M.front); o.cx = cx; o.cz = cz; o.dist = Math.hypot(cx - cp.x, o.y - cp.y, cz - cp.z);
      this.ball.center.set(cx, o.y + 1.5, cz); o.seen = this.frustum.intersectsSphere(this.ball); if (!o.seen) continue; const near = o.dist < NEAR; const coat = o.coat || (o.coat = [...code(hsl(...COATS[t.coat % 8])), t.seed]); const nod = o.nod = (o.nod || 0) + ((t.a || 0) * 0.006 - (o.nod || 0)) * Math.min(1, dt * 3); const w = o.roll / WHEEL.r;
      pose(mb, o.x, o.y, o.z, o.h, o.pitch); m1.multiplyMatrices(mb, pose(m4, 0, 0, 0, 0, nod)); const kind = t.model; const turn = t.v > 0.2 || t.state === 'dock' ? sim.turning(t) : 0; const L = this.g; const back = (m, k) => { L[`tail|${k}`].add(m, t.brake ? 1.5 : 0.3 * lit); if (turn && blink) L[`${turn < 0 ? 'left' : 'right'}|${k}`].add(m, 1.2); };
      if (kind !== 'tipper') L[`head|${kind}`].add(m1, (t.loading || t.unloading ? 0.25 : 1.1) * lit); else L['head|tipper'].add(m1, 1.1 * lit); const cell = near || o.dist < 130 ? this.plates.of(t) : -1; this.plate(cell, m1, PLATES[kind].front, 1);
      if (semi) { this.b.tractor.add(m1, near, coat); if (turn && blink) L[`${turn < 0 ? 'left' : 'right'}|trailer`].add(m1, 1.2); pose(ms, o.kx, o.ky, o.kz, o.kh, o.kp); this.b.bulker.add(ms, near, coat); wheels(AXLES.trailer, mb, w, o, coat, near); wheels(AXLES.semi, ms, w, o, coat, near); back(ms, 'semi'); this.plate(cell, ms, PLATES.trailer.back, -1); } else { this.b[kind].add(m1, near, coat); wheels(AXLES[kind], mb, w, o, coat, near); back(m1, kind); this.plate(cell, m1, PLATES[kind].back, -1); }
      if (kind === 'tipper') this.tipper(t, o, coat, near); else if (kind === 'rigid') this.bagged(t, o, near, camera);
      if (sn < CAP * 2) sn = this.cast(sn, t, o, semi);
    }
    for (const [id] of this.place) if (!ids.has(id)) this.place.delete(id); this.plates.keep(ids); for (const l of this.loads) if (l.id != null && !(ids.has(l.id) && l.used)) { l.id = null; l.b.group.visible = false; } for (const l of this.loads) l.used = false;
    for (const b of B) b.end(); for (const q of G) q.end(); this.plates.mesh.count = this.pn; this.plates.mesh.instanceMatrix.needsUpdate = true; this.plates.cell.needsUpdate = true; this.shade.count = sn; this.shade.visible = sn > 0; this.shade.instanceMatrix.needsUpdate = true; this.shade.geometry.attributes.aH.needsUpdate = true;
    this.atGate(gate, dt); this.atBays(pack, dt); this.flow(dt, s, camera);
  }
  /** Number plate on the front (f 1) or back (f −1) of a lorry. */
  plate(cell, m, [x, y], f) { if (cell < 0) return; this.plates.cell.array[this.pn] = cell; this.plates.mesh.setMatrixAt(this.pn++, m2.multiplyMatrices(m, pose(m4, x + f * 0.012, y + 0.065, 0, f > 0 ? 0 : Math.PI))); }
  /** Tipping body, tailboard, ram, load and what falls out. */
  tipper(t, o, coat, near) {
    const a = BODY.up * (o.tip < 0.5 ? 2 * o.tip * o.tip : 1 - 2 * (1 - o.tip) ** 2); const [hx, hy] = BODY.hinge; m2.multiplyMatrices(m1, pose(m4, hx, hy, 0, 0, a)); mt.copy(m2); const mineOwn = t.plan === 'limestone' ? coat : o.steel || (o.steel = [...code(hsl(...COATS[7])), t.seed]); this.b.body.add(mt, near, mineOwn); const pour = t.tip > 0.4 && t.load > 0 ? 1 : 0; this.b.gate.add(m2.multiplyMatrices(mt, pose(m4, -BODY.over + 0.02, 1.6, 0, 0, -a - pour * 0.34 - (o.tip > 0.02 ? 0.05 : 0))), near, mineOwn);
    if (t.load > 0.3) { const f = Math.min(1, t.load / 22); const k = 0.45 + 0.55 * Math.min(1, f * 1.4); this.b.heap.add(m2.multiplyMatrices(mt, pose(m4, -0.06 - (1 - k) * 0.5, 0.16, 0, 0, 0, k, Math.max(0.12, f * 1.02), 1)), near, o.load || (o.load = [...code(loadColor(t.grade)), t.seed])); }
    // Ram: four sleeves between its foot on the chassis and its head under the body.
    { const c = Math.cos(a); const s = Math.sin(a); const [px, py] = BODY.ramHead; const ex = hx + px * c - py * s; const ey = hy + px * s + py * c; const [fx, fy] = BODY.ramFoot; const l = Math.hypot(ex - fx, ey - fy); const an = Math.atan2(ey - fy, ex - fx) - HP; for (let i = 0; i < (o.tip > 0.01 ? 4 : 1); i++) { const q = (i * l) / 4; m2.multiplyMatrices(m1, pose(m4, fx - Math.sin(an) * q, fy + Math.cos(an) * q, 0, 0, an, 0.105 - i * 0.016, l / 4 + 0.06, 0.105 - i * 0.016)); this.b.ram.add(m2, near, ONES); } }
    if (pour && o.dist < 260) { const z0 = P.set(-BODY.over, 0.2, 0).applyMatrix4(mt); const ox = z0.x; const oy = z0.y; const oz = z0.z; const bx = -Math.cos(o.h); const bz = Math.sin(o.h); for (let i = 0; i < 70; i++) { const h1 = Math.abs(Math.sin(i * 78.233 + 1.3)) % 1; const h2 = Math.abs(Math.sin(i * 39.425 + 2.1) * 7.3) % 1; const f = (this.time * (0.9 + h1 * 0.3) + h2) % 1; const T = f * 1.05; const v = 2.3 + h1 * 1.5; const z = (h2 - 0.5) * 1.9; const r = 0.05 + 0.13 * h1 * h1; m2.compose(P.set(ox + bx * v * T - bz * z, oy - 0.2 * T - 4.9 * T * T + (h2 - 0.2) * 0.5, oz + bz * v * T + bx * z), Q.setFromEuler(E.set(i + T * 7, i * 2 + T * 5, T * 4)), S.set(r * 1.2, r, r * 0.9)); this.b.stone.add(m2, true, o.load || ONES); } }
  }
  /** Bags going on, layer by layer; then the tarpaulin rolled back over them. */
  bagged(t, o, near, camera) {
    if (t.load <= 0) return; const n = Math.min(690, Math.floor(t.load / 0.05 + 0.001)); const tall = Math.ceil(n / 61) * 0.128;
    if (t.sheet < 1 && o.dist < 420) { let l = this.loads.find((q) => q.id === t.id); if (!l) { l = this.loads.find((q) => q.id == null && !q.used); if (l) { l.id = t.id; l.n = 0; l.b.clear(); l.at = o.spots || (o.spots = brick(DECK.len - 0.12, DECK.w - 0.04, 700, `load${t.id}`)); l.b.group.visible = true; } } if (l) { l.used = true; if (n < l.n) { l.n = 0; l.b.clear(); } const g = gradeIndex(t.grade); for (let i = l.n; i < n; i++) { const [x, y, z, ry, rx, rz] = l.at[i]; const s = (t.seed * 7.3 + i * 0.6180339) % 1; l.b.put(i, bagMatrix(m3, DECK.x0 - 0.06 + x, DECK.y + y, z, ry, rx, rz), s, g, 0.25 + 0.5 * ((s * 13) % 1), 0.95 + 0.1 * ((s * 29) % 1)); } l.n = n; l.b.group.matrix.copy(m1); l.b.group.matrixWorldNeedsUpdate = true; if (o.dist < 60) l.b.look(camera); else if (l.b.dirty || l.b.key) { l.b.key = ''; l.b.focus(null); } } }
    if (t.sheet > 0) { const k = Math.min(1, t.sheet); this.b.tarp.add(m2.multiplyMatrices(m1, pose(m4, DECK.x0 + 0.1, DECK.y - 0.02, 0, 0, 0, Math.max(0.02, k), Math.max(0.7, (tall + 0.04) / 1.4), 1)), near, o.tarp || (o.tarp = [...code(hsl(...TARPS[Math.floor(t.seed * 5)])), t.seed])); }
  }
  /** The next place on the deck of the lorry in a bay, in the world: the boom follows it. */
  spot(t, out) { const o = this.place.get(t.id); if (!o?.t) return null; const at = o.spots || (o.spots = brick(DECK.len - 0.12, DECK.w - 0.04, 700, `load${t.id}`)); const i = Math.min(at.length - 1, Math.floor(t.load / 0.05)); pose(m3, o.x, o.y, o.z, o.h, o.pitch); return out.set(DECK.x0 + at[i][0], DECK.y + at[i][1] + 0.1, at[i][2]).applyMatrix4(m3); }

  /* ── Shadow, route lines, selection ──────────────────────────────────── */
  /** The sun's shadow map is only redrawn when the plant changes, so a moving lorry throws its own: its box, laid on the ground along the light. */
  shadow() {
    const g = new THREE.BoxGeometry(1, 1, 1); g.setAttribute('aH', new THREE.InstancedBufferAttribute(new Float32Array(CAP * 8), 4).setUsage(THREE.DynamicDrawUsage)); const d = this.sun.clone().multiplyScalar(-1);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { d: { value: d }, k: { value: this.dark ? 0.42 : 0.5 }, c: { value: colorOf('black', 0.3) } }, vertexShader: 'attribute vec4 aH; uniform vec3 d; varying float a; varying float s; void main(){ vec4 p=modelMatrix*instanceMatrix*vec4(position,1.0); vec3 n=normalize(mat3(instanceMatrix)*normal/vec3(1.0)); float lit=dot(n,-d); float h=max(p.y-aH.x,0.0); p.xyz+=d*(h/-d.y); p.y=aH.x+0.045; a=aH.y; s=h; gl_Position=projectionMatrix*viewMatrix*p; if(lit<=0.0) gl_Position=vec4(2.0,2.0,2.0,1.0); gl_Position.z-=0.00006*gl_Position.w; }', fragmentShader: 'uniform vec3 c; uniform float k; varying float a; varying float s; void main(){ gl_FragColor=vec4(c,k*a*(1.0-smoothstep(1.2,4.5,s)*0.35)); }' });
    this.shade = new THREE.InstancedMesh(g, m, CAP * 2); this.shade.frustumCulled = false; this.shade.renderOrder = 1; this.shade.userData.far = true; this.group.add(this.shade);
  }
  cast(n, t, o, semi) {
    const A = this.shade.geometry.attributes.aH.array; const f = t.state === 'load' || t.state === 'sheet' || (t.state === 'dock' && t.leg >= 5) ? 0.35 : 1; const put = (x, y, z, h, p, x0, x1, top, w) => { pose(m3, x, y, z, h, p); m2.multiplyMatrices(m3, m4.compose(P.set((x0 + x1) / 2, 0.5 + (top - 0.5) / 2, 0), Q.identity(), S.set(x1 - x0, top - 0.5, w))); this.shade.setMatrixAt(n, m2); A[n * 4] = y; A[n * 4 + 1] = f; n++; };
    if (semi) { put(o.x, o.y, o.z, o.h, o.pitch, -1.2, 1.4, 2.9, 2.3); put(o.kx, o.ky, o.kz, o.kh, o.kp, -10.6, 0.75, 3.6, 2.2); } else { const L = MODELS[t.model]; put(o.x, o.y, o.z, o.h, o.pitch, -(L.L - L.front), L.front, t.model === 'rigid' && t.sheet > 0.5 ? 2.85 : 2.55, 2.4); } return n;
  }
  /** Lines along the lanes that run with the traffic: calm, slow, standing. */
  routes() {
    const L = this.sim.lanes; const C = { v: [], s: [], w: [], l: [], i: [] }; this.lines = []; for (const [id, q] of Object.entries(L)) { if (q.kind === 'hold' || (q.kind === 'bay' && /A15|R15/.test(id))) continue; const b0 = C.v.length / 3; for (let i = 0; i <= q.n; i += 2) { const j = Math.min(q.n - 1, i); const dx = q.x[j + 1] - q.x[j]; const dz = q.z[j + 1] - q.z[j]; const l = Math.hypot(dx, dz) || 1; for (const e of [-1, 1]) { C.v.push(q.x[i] - (dz / l) * e * 0.55, q.y[i] + 0.14, q.z[i] + (dx / l) * e * 0.55); C.s.push(i * q.ds); C.w.push(e); C.l.push(0, 0); } } const n = C.v.length / 3 - b0; for (let i = 0; i < n - 2; i += 2) C.i.push(b0 + i, b0 + i + 1, b0 + i + 2, b0 + i + 1, b0 + i + 3, b0 + i + 2); this.lines.push({ id, b0, n: n / 2, len: q.len, step: q.ds * 2, heat: new Float32Array(n / 2) }); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(C.v, 3)); g.setAttribute('s', new THREE.Float32BufferAttribute(C.s, 1)); g.setAttribute('w', new THREE.Float32BufferAttribute(C.w, 1)); this.heat = new THREE.Float32BufferAttribute(C.l, 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('l', this.heat); g.setIndex(C.i);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, uniforms: { t: { value: 0 }, a: { value: 0 }, one: { value: 0 }, c0: { value: this.c.teal }, c1: { value: this.c.warning }, c2: { value: this.c.critical }, c3: { value: this.c.accent } }, vertexShader: 'attribute float s; attribute float w; attribute vec2 l; varying float vs; varying float vw; varying vec2 vl; void main(){ vs=s; vw=w; vl=l; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: 'uniform float t; uniform float a; uniform float one; uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; uniform vec3 c3; varying float vs; varying float vw; varying vec2 vl; void main(){ float h=clamp(vl.x,0.0,1.0); vec3 c=h<0.5?mix(c0,c1,h*2.0):mix(c1,c2,h*2.0-1.0); float mine=vl.y; float f=fract((vs-t*3.2)/5.0+abs(vw)*0.16); float d=smoothstep(0.0,0.08,f)*(1.0-smoothstep(0.38,0.5,f)); float e=1.0-smoothstep(0.72,1.0,abs(vw)); float base=0.16+0.3*h; float k=max(a*(base+d*0.75),mine*one*(0.22+d)); if(k<0.01) discard; gl_FragColor=vec4(mix(c,c3,mine*one),k*e); }' });
    this.path = new THREE.Mesh(g, m); this.path.renderOrder = 3; this.path.userData.far = true; this.path.frustumCulled = false; this.path.visible = false; this.group.add(this.path); this.beat = 0;
  }
  flow(dt, s) {
    const U = this.path.material.uniforms; const t = this.sim.trucks.find((q) => q.id === s.truck); U.a.value += ((s.routes ? 1 : 0) - U.a.value) * Math.min(1, dt * 5); U.one.value += ((t ? 1 : 0) - U.one.value) * Math.min(1, dt * 5); this.path.visible = U.a.value > 0.02 || U.one.value > 0.02; if (s.motion) U.t.value += dt; this.sel = t || null;
    const o = t && this.place.get(t.id); this.ring.visible = !!o; if (o) { const L = MODELS[t.model].L; this.ring.position.set(o.cx, o.y + 0.09, o.cz); this.ring.rotation.y = o.h; this.ring.scale.set(L + 1.6, 1, 4.2); this.ring.material.uniforms.t.value = this.time; this.ring.material.uniforms.z.value.set(L + 1.6, 4.2); }
    if (!this.path.visible || (this.beat -= dt) > 0) return; this.beat = 0.25; const a = this.heat.array; const on = t ? new Map(t.route.map((e) => [e.lane.id, t.d - e.off])) : null; for (const l of this.lines) l.want = null; const by = new Map(this.lines.map((l) => [l.id, l]));
    for (const q of this.sim.trucks) { if (q.v > 1.2 || q.loading || q.sheeting || q.unloading) continue; const bad = q.hold === 'wb3' || (q.stuck || 0) > 40 ? 1 : q.hold || (q.stuck || 0) > 8 || q.state === 'queue' ? 0.62 : 0.25; for (const e of q.route) { const l = by.get(e.lane.id); if (!l) continue; const p = q.d - e.off; if (p < -2 || p - q.L > l.len) continue; l.want = l.want || new Float32Array(l.n); for (let i = Math.max(0, Math.floor((p - q.L - 9) / l.step)); i <= Math.min(l.n - 1, Math.ceil((p + 4) / l.step)); i++) l.want[i] = Math.max(l.want[i], bad); } }
    for (const l of this.lines) { const p = on?.get(l.id); for (let i = 0; i < l.n; i++) { l.heat[i] += ((l.want ? l.want[i] : 0) - l.heat[i]) * 0.35; const j = (l.b0 + i * 2) * 2; a[j] = a[j + 2] = l.heat[i]; a[j + 1] = a[j + 3] = p != null && i * l.step > p - 1 ? 1 : 0; } } this.heat.needsUpdate = true;
  }
  mark() {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: this.c.accent }, t: { value: 0 }, z: { value: new THREE.Vector2(13, 4) } }, vertexShader: 'varying vec2 u; void main(){ u=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: 'varying vec2 u; uniform vec3 c; uniform float t; uniform vec2 z; void main(){ vec2 p=(0.5-abs(u))*z; float e=min(p.x,p.y); if(e>0.2) discard; float k=max(p.x,p.y); float a=k<2.6?1.0:0.28; gl_FragColor=vec4(c*1.3,a*(0.75+0.25*sin(t*4.0))); }' });
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-HP), m); this.ring.visible = false; this.ring.renderOrder = 4; this.ring.userData.far = true; this.group.add(this.ring);
  }

  /* ── The gate and the bays follow the lorries ─────────────────────────── */
  atGate(h, dt) {
    const S1 = h?.built.parts.wb; if (!h) return; const arms = h.built.parts.body.subs; const A = this.sim.arm; ['in', 'mid', 'out'].forEach((k, i) => { const s = arms[`arm${i}`]; if (s) s.rotation.z = 1.36 * (A[k] * A[k] * (3 - 2 * A[k])); }); this.clock = (this.clock || 0) - dt; if (!S1 || this.clock > 0) return; this.clock = 0.2; h.api.read?.(this.sim.scale, this.sim.wb); h.api.state?.(this.sim);
  }
  atBays(h, dt) {
    const bays = h?.eq.bays; if (!bays) return; bays.forEach((b, i) => { const t = this.sim.bays[i]?.truck; b.on = !!t?.loading && t.leg === 7; b.here = !!t && (t.leg >= 6 && t.leg <= 9); b.tph = this.sim.bays[i]?.tph || 100; b.grade = t ? gradeIndex(t.grade) : 0; if (b.on && !b.bulk && this.spot(t, P)) b.to.copy(P).sub(h.root.position); b.count = t ? Math.floor(t.load / 0.05) : 0; }); this.last = dt;
  }

  /* ── Ground works the lorries need ────────────────────────────────────── */
  works(k) {
    const { net, site } = this.sim; const K = new Kit(); K.part('works'); const g = this.group; const pv = new Paving(); const lane = (id, w = 5.4, a = 0, b = 1e9) => { const L = net.lanes[id]; if (!L) return; const P1 = []; const i0 = Math.max(0, Math.round(a / L.ds)); const i1 = Math.min(L.n, Math.round(b / L.ds)); for (let i = i0; i <= i1; i += 4) P1.push(new V3(L.x[i], 0, L.z[i])); P1.push(new V3(L.x[i1], 0, L.z[i1])); this.lift = (this.lift || 0.03) + 0.004; const y = this.lift; pv.strip(P1, w, (x, z) => (site.ground ? Math.max(y, site.ground(x, z) + 0.12 + y) : y), 'pave', k); };
    if (net.real) { lane('T', 6.4, 14); lane('G3', 6.4); lane('X3', 6); lane('S', 6.4); lane('V1', 6); lane('Q', 6.4, 798, 826); lane('MR', 5.6, 142, 214); lane('MU', 5.6, 20, 76); } else { lane('E', 6.4, 6, net.lanes.E.len); lane('T', 6.2, 16); lane('G3', 6.2); lane('X3', 6); lane('M', 5.6, 26, 60); } net.rows?.forEach((r) => lane(r.id, 5));
    if (site.crusher) this.tipping(K, site);
    // Receiving hopper for gypsum, slag and coal: grizzly over a pit, kerbs, feeder hood.
    if (net.hopper) { const e = net.lanes.MU; const n = e.n; const hx = e.x[n] - e.x[n - 4]; const hz = e.z[n] - e.z[n - 4]; const l = Math.hypot(hx, hz) || 1; const bx = e.x[n] - (hx / l) * 12.4; const bz = e.z[n] - (hz / l) * 12.4; K.at(bx, 0, bz, Math.atan2(-hz, hx), () => { K.box(6.4, 0.3, 7, -1.2, 0, 0, 'concrete').box(5, 0.1, 5.6, -1.2, 0.26, 0, 'black', { bev: 0 }); for (let i = 0; i < 12; i++) K.box(0.09, 0.14, 5.6, -3.5 + i * 0.42, 0.3, 0, 'cast'); for (const q of [-1, 1]) { K.box(6.8, 0.5, 0.3, -1.2, 0.05, q * 3.5, 'concrete'); for (let i = 0; i < 6; i++) K.box(0.56, 0.12, 0.32, -4 + i * 1.12, 0.52, q * 3.5, i % 2 ? 'black' : 'guard', { bev: 0 }); } K.box(0.4, 0.4, 5.2, 2.3, 0.05, 0, 'guard'); }); }
    const road = pv.mesh(roadMaterial(k)); g.add(road); const mats = { std: detailed(std()), coat: detailed(std()), grate: detailed(std(), { grate: true }), glass: this.mats.glass, glow: this.mats.glow, base: detailed(std()) }; const b = K.finish(mats); b.root.traverse((o) => { if (o.isMesh) o.castShadow = !!o.userData.part; }); this.built = b.root; g.add(b.root);
  }
  /** The bank the tippers climb, the platform they turn on and the edge they back up to. */
  tipping(K, site) {
    const C = site.crusher; const T = TIP; const foot = T.x0 - T.ramp; const gy = site.ground; const c = Math.cos(C.ry); const s = Math.sin(C.ry); const low = (a, b) => (gy ? gy(C.x + a * c + b * s, C.z - a * s + b * c) - 0.35 : -0.3);
    K.at(C.x, 0, C.z, C.ry, () => {
      // Bank: a sheet over the ramp and platform with sloping sides, uneven where it was tipped.
      const pos = []; const col = []; const idx = []; const nx = 96; const nz = 26; const n = (x, z) => 0.5 + 0.25 * Math.sin(x * 0.71 + Math.sin(z * 0.53) * 1.7) + 0.25 * Math.sin(z * 0.93 + Math.sin(x * 0.37) * 2.1); const x0 = foot - 1; const x1 = -26; const road = colorOf('soil', 0.95); const side = colorOf('rock', 0.9); const q = new THREE.Color();
      for (let i = 0; i <= nx; i++) { const x = x0 + ((x1 - x0) * i) / nx; const top = x > T.x0 ? T.y : T.y * Math.max(0, (x - foot) / T.ramp) + (1 - Math.max(0, (x - foot) / T.ramp)) * ((gy ? low(foot, 0) + 0.35 : 0.2)); const w = THREE.MathUtils.smoothstep(x, T.x0 - 12, T.x0 + 1); const za = THREE.MathUtils.lerp(-T.half, T.z0, w); const zb = THREE.MathUtils.lerp(T.half, T.z1, w); for (let j = 0; j <= nz; j++) { const f = j / nz; let z; let y; let e = 0; if (f < 0.27 || f > 0.73) { e = f < 0.27 ? 1 - f / 0.27 : (f - 0.73) / 0.27; const run = (top - low(x, f < 0.5 ? za - 8 : zb + 8)) * 1.35 + 0.6; z = f < 0.5 ? za - e * run : zb + e * run; y = top - (top - low(x, z)) * e + (n(x * 1.3, z * 1.2) - 0.5) * 0.9 * Math.sin(e * Math.PI); } else { z = za + ((zb - za) * (f - 0.27)) / 0.46; y = top - 0.03 + (n(x * 0.8, z * 0.9) - 0.5) * 0.05; } pos.push(x, y, z); const k = 0.72 + 0.56 * n(x * 1.7 + 3, z * 1.9); q.copy(road).lerp(side, Math.min(1, e * 3)).multiplyScalar(k); col.push(q.r, q.g, q.b); } }
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = i * (nz + 1) + j; idx.push(a, a + 1, a + nz + 1, a + 1, a + nz + 2, a + nz + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); K.geo(g, 'soil', { s: 'gran' });
      // Concrete slab at the edge, stop block, safety banks of boulders, retaining wall, marker posts.
      K.box(11.4, 8.2, 0.5, -20.6, 0, -6.4, 'concrete', { bev: 0.05 }).box(11.4, 8.2, 0.5, -20.6, 0, 6.4, 'concrete', { bev: 0.05 }).box(0.5, 9, 12, -26, -0.6, -12.2, 'concrete', { bev: 0.05 }).box(0.5, 9, 5.4, -26, -0.6, 9, 'concrete', { bev: 0.05 }); const r = rng('bund'); const rock = (x, y, z, q2) => K.at(x, y, z, r() * 6, () => K.geo(new THREE.DodecahedronGeometry(q2, 0).scale(1, 0.75, 1.15), 'limestone', { s: 'gran', k: 0.75 + r() * 0.4 }), r() * 2, r() * 2);
      for (let x = foot + 8; x < T.x0 - 3; x += 1.1) { const y = T.y * ((x - foot) / T.ramp); for (const q2 of [-1, 1]) if (r() < 0.92) rock(x + r() * 0.4, y + 0.18, q2 * (T.half - 0.35 + r() * 0.3), 0.36 + r() * 0.26); } for (let x = T.x0; x < -27; x += 1.05) for (const z of [T.z0 + 0.5, T.z1 - 0.5]) rock(x, T.y + 0.2, z + (r() - 0.5) * 0.4, 0.4 + r() * 0.28);
      for (let x = foot + 6; x < -27; x += 9) for (const q2 of [-1, 1]) { const y = x > T.x0 ? T.y : T.y * ((x - foot) / T.ramp); const z = x > T.x0 ? (q2 < 0 ? T.z0 + 0.4 : T.z1 - 0.4) : q2 * (T.half - 0.2); K.cyl(0.05, 0.05, 1.5, x, y, z, 'white', { seg: 8 }).cyl(0.055, 0.055, 0.24, x, y + 1.16, z, 'red', { seg: 8 }); }
    });
  }

  /* ── For the page ────────────────────────────────────────────────────── */
  /** Lorry under the pointer: {id, d}. */
  pick(ray) {
    if (!this.on || !this.group.visible) return null; let best = null; const r = new THREE.Ray(); for (const o of this.place.values()) { if (!o.seen) continue; const M = MODELS[o.t.model]; pose(m3, o.x, o.y, o.z, o.h, o.pitch); r.copy(ray.ray).applyMatrix4(m2.copy(m3).invert()); this.box.min.set(-(M.L - M.front), 0, -1.35); this.box.max.set(M.front, 3.4, 1.35); const hit = r.intersectBox(this.box, P); if (hit) { const d = hit.distanceTo(r.origin); if (!best || d < best.d) best = { id: o.t.id, d }; } } return best;
  }
  /** Point above a lorry for its label. */
  /** The gate lane where this lorry's plate is being read just now: 0 cement in, 1 raw material in, 2 out. */
  laneOf(t) { return t.plan === 'dispatch' ? (t.leg === 1 ? 0 : t.leg === 14 && t.via === 'WB-3' ? 2 : null) : t.plan === 'material' && t.leg === 1 ? 1 : null; }
  anchor(id, out) { const o = this.place.get(id); return o?.t ? out.set(o.cx, o.y + 3.9, o.cz) : null; }
  /** The lorries that deserve a label: the selected one, then the nearest in view. */
  named(max, reach, out = []) { out.length = 0; for (const o of this.place.values()) if (o.seen && (o.dist < reach || o.t === this.sel) && o.t.plan !== 'limestone') out.push(o); out.sort((a, b) => (b.t === this.sel) - (a.t === this.sel) || a.dist - b.dist); out.length = Math.min(max, out.length); return out; }
  /** Every lorry in the light of where the camera is, for tests. */
  get stats() { return { trucks: this.sim.trucks?.length, seen: [...this.place.values()].filter((o) => o.seen).length }; }
}
