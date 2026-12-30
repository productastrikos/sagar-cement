// The ground the plant stands on and everything between the machines: conveyors
// with their transfer towers, ducts, pipe racks, roads, sheds, planting and the
// quarry. The routes also carry the moving material, so flow follows real paths.
import * as THREE from 'three';
import { Kit, route } from './kit';
import { detailed, irGroup } from './detail';
import { Paving, dress, landMaterial, roadMaterial, siteMap, tufts, vegetation } from './land';
import { colorOf, heat } from './materials';
import { idOut, kilnHeight, scaleOf, tadStart } from './pyro';
import { glazing, shed, shutter } from './machines';
import { block, fence } from './utilities';
import { conveyor, duct, elevator, lamp, lorry, transfer, tray, trestle } from './parts';
import { rng } from '../model/signals';

const V = (a) => new THREE.Vector3(...a);

/** Routes between machines: { from, to (zones), kind belt | pipe | duct | road, mat, pts }. Site metres. */
export function connectors(eqs, type) {
  const by = Object.fromEntries(eqs.map((e) => [e.id, e])); const out = []; let mark = {}; const add = (from, to, kind, mat, pts, o = {}) => out.push({ from, to, kind, mat, pts, r: 0.2, ...mark, ...o }); // mark: the kiln line or the mill a route belongs to
  const cem = eqs.filter((e) => e.zone === 'cementsilo'); const clk = by.clksilo; const pk = by.packing; const st = by.stack; const int = type === 'integrated';
  /** Where a mill takes its feed, gives its product and lets its gas out. */
  const mill = (m) => { const { x, z } = m.at; if (m.model === 'ballmill') { const l = m.dims.len / 2; return { feed: [x - l - 4.6, 11.4, z - 0.6], out: [x + l + 6.4, 1.6, z - 13.2] }; } const r = m.dims.r; const s = r / 5.2; const y = Math.min(m.dims.h * 0.9, 19.2 * s); return { feed: [x + r * 1.6 + 0.9 * s, y + 2.4 * s, z - r * 0.5 - 0.4 * s], out: [x - r * 3.9 - 5.4 * s, 1.5, z - r * 1.1], gas: [x - r * 3.9 + 5.6 * s, 5.4 * s, z - r * 1.1 - 8.8 * s], hot: [x - r * 2.4, 3.4 * s, z + r * 0.8] }; };
  const mills = eqs.filter((e) => e.zone === 'cementmill').sort((a, b) => Math.abs(a.at.x - (clk?.at.x || 0)) - Math.abs(b.at.x - (clk?.at.x || 0)));
  if (int) {
    const cr = by.crusher; const sk = by.stacker; const rm = by.rawmill; const cf = by.cfsilo;
    if (cr && sk) { const rz = sk.at.z - sk.dims.w / 2 - 2.6; const mx = sk.at.x + sk.dims.len * 0.2; const e = sk.at.x + sk.dims.len / 2 + 8; add('crusher', 'rawmill', 'belt', 'limestone', [[cr.at.x + 27.6, 3.7, cr.at.z], [cr.at.x + 32, 4.4, cr.at.z], [e, 10, rz - 12], [e, 6, rz], [e - 6, 2.6, rz], [mx + 4, 2.6, rz], [mx + 0.4, 8, rz]], { towers: [1, 3] }); }
    if (sk && rm) { const f = mill(rm).feed; const z = sk.at.z + sk.dims.w / 2 + 4; add('crusher', 'rawmill', 'belt', 'limestone', [[sk.at.x + sk.dims.len / 2 - 8, 3, z], [sk.at.x + sk.dims.len / 2 + 3, 4.4, z], [f[0], f[1] + 0.8, z], [f[0], f[1] + 1.4, f[2]]], { towers: [1, 2] }); }
    if (rm && cf) { const o = mill(rm).out; const z = rm.at.z - 21; const ex = cf.at.x - cf.dims.r - 3; const ez = cf.at.z - 5; const h = cf.dims.h; add('rawmill', 'cfsilo', 'pipe', 'meal', [o, [o[0] - 3, 2.4, o[2]], [o[0] - 3, 2.4, z], [ex, 2.4, z], [ex, 2.4, ez], [ex, h + 7, ez], [cf.at.x, h + 4.4, cf.at.z]], { r: 0.32, elev: [ex, ez, h + 6] }); }
    const pres = eqs.filter((e) => e.model === 'preheater'); pres.forEach((pre, i) => {
      mark = { line: pre.line };
      const w = pre.dims.w; const f = w / 19; const kl = by[`kiln-${pre.line}`]; const co = by[`cooler-${pre.line}`]; const { x, z } = pre.at; const ez = z + 17 * f * 0.32; const ex = x - w / 2 - 1.6;
      if (cf) add('cfsilo', 'preheater', 'pipe', 'meal', [[cf.at.x + 9, 3, cf.at.z + 8], [cf.at.x + 9, 13, cf.at.z + 8], [cf.at.x + 9, 13, ez], [ex, 13, ez], [ex, 4, ez]], { r: 0.28 });
      if (kl && co) {
        const g = co.dims.len / 32; const [tx, ty, tz] = tadStart(g, co.dims.w); const A = [co.at.x + tx, ty, co.at.z + tz]; const yk = kilnHeight(f) + 4.1 * f; const cx = x + w * 0.36; const yc = yk + 6.4 * f; const legs = []; for (let q = 0; q < 4; q++) { const u = (q + 0.6) / 4; legs.push([A[0] + (cx + 8 * f - A[0]) * u, A[1] + (yc - A[1]) * u, A[2]]); }
        add('cooler', 'preheater', 'duct', 'air', [A, [cx, yc, A[2]], [cx, yc, z - 2.2 * f]], { r: 1.5 * g, hot: 880, legs });
        const cm = by.coalmill; if (cm) { const fk = scaleOf(kl.dims.dia); const bx = kl.at.x + kl.dims.len / 2 + 6.4 * fk; const by0 = kilnHeight(fk) - (kl.dims.len / 2) * 0.035 - 0.9 * fk; const bz = kl.at.z + 1.9 * fk; const x0 = cm.at.x + cm.dims.r * 2.6; const xr = i ? kl.at.x + kl.dims.len / 2 + 14 * fk : Math.max(bx, 86); add('coalmill', 'kiln', 'pipe', 'coal', [[x0, 3, cm.at.z - cm.dims.r * 1.7], [x0, 8.6, cm.at.z - cm.dims.r * 1.7], [x0, 8.6, -62 - i * 0.6], [xr, 8.6, -62 - i * 0.6], [xr, by0 + 3, bz + 9 * fk], [bx + 2.4 * fk, by0, bz]], { r: 0.17 }); }
        const D = [co.at.x + co.dims.len / 2 + 2.6 * g, 2.2, co.at.z]; if (clk) { const T = [138, 5, -66]; const pts = Math.abs(D[0] - T[0]) < 14 ? [D, [T[0], 3, D[2]], [T[0], T[1], T[2]]] : [D, [D[0] + 8, 2.8, D[2]], T]; add('cooler', 'clksilo', 'belt', 'clinker', i ? pts : [...pts, [clk.at.x - 4, clk.dims.h + 5.4, clk.at.z + 4]], { w: 1, towers: i ? [1] : [1, 2], head: !i }); }
      }
      if (rm) { const [ix, iy] = idOut(f, w); const S = [x + ix, iy, z]; const hot = mill(rm).hot; const M = [-46, 17, -98]; add('preheater', 'rawmill', 'duct', 'gas', i ? [S, [S[0], 17, S[2]], [M[0] + 8, 17, S[2] - 6], M] : [S, [S[0], 17, S[2]], M, [hot[0] - 4, 17, M[2]], [hot[0] - 4, hot[1] + 1, M[2]], hot], { r: i ? 1 : 1.4, hot: 560, legs: i ? [] : [[-60, 17, M[2]], [-78, 17, M[2]], [-94, 17, M[2]], [hot[0] + 4, 17, M[2]]] }); }
    }); mark = {};
    if (st && rm) { const g = mill(rm).gas; add('rawmill', 'water', 'duct', 'gas', [g, [g[0], 12, g[2]], [g[0], 12, st.at.z - 11], [st.at.x, 11, st.at.z - 11], [st.at.x, 11, st.at.z - 5]], { r: 1.35, legs: [-106, -88, -70, -52].map((q) => [q, 11.4, st.at.z - 11]) }); }
  } else {
    const y = by.clkyard; const g = by.gate; if (g && y) add('gate', 'clkyard', 'road', 'slag', [[190, 1.4, 150], [150, 1.4, 118], [150, 1.4, 12], [-150, 1.4, 12], [-150, 1.4, -84]]);
    if (y && clk) add('clkyard', 'clksilo', 'belt', 'clinker', [[y.at.x + 51, 2.6, y.at.z - 32.6], [y.at.x + 58, 4, y.at.z - 32.6], [clk.at.x - 4, clk.dims.h + 5.4, clk.at.z - 3]], { towers: [1], head: true });
    const m = mills.find((q) => q.model === 'vrm'); if (m && st) { const q = mill(m).gas; add('cementmill', 'water', 'duct', 'gas', [q, [q[0], 12, q[2]], [q[0], 12, st.at.z - 6], [st.at.x, 7, st.at.z - 6], [st.at.x, 6, st.at.z - 2.8]], { r: 0.9, legs: [[q[0] + 14, 11, st.at.z - 6], [q[0] + 32, 9.4, st.at.z - 6]] }); }
  }
  if (clk) { let last = null; mills.forEach((m, i) => { mark = { mill: m.id }; const f = mill(m).feed; const s = int ? 1 : -1; const z = -56; const J = [f[0], 8.4, z]; const head = i ? [last] : [[clk.at.x - s * 8, 3.4, clk.at.z + clk.dims.r + 2.4], [clk.at.x - s * 8, 5, z]]; add('clksilo', 'cementmill', 'belt', 'clinker', [...head, J, [f[0], f[1] + 0.6, f[2]]], { w: 1, towers: i ? [1] : [1, 2] }); last = J; }); }
  if (cem.length) { const s0 = cem[0]; const ex = s0.at.x - s0.dims.r - 2.4; const ez = s0.at.z - 7; const h = s0.dims.h; mills.forEach((m, i) => { mark = { mill: m.id }; const o = mill(m).out; const z = -38 - i * 0.7; const pts = [o, [o[0], 6.4, o[2]], [o[0], 6.4, z], [ex, 6.4, z], [ex, 3, ez]]; add('cementmill', 'cementsilo', 'pipe', 'cement', i ? pts : [...pts, [ex, h + 6.6, ez], [s0.at.x, h + 3.6, s0.at.z], ...cem.slice(1).map((c) => [c.at.x, h + 3.4, c.at.z])], { r: 0.24, elev: i ? null : [ex, ez, h + 5.6] }); }); }
  mark = {}; if (cem.length && pk) { const s1 = cem[cem.length - 1]; const ex = pk.at.x - pk.dims.w * 0.42; const ez = pk.at.z - pk.dims.d / 2 - 1.4; add('cementsilo', 'packing', 'belt', 'cement', [[s1.at.x + 4, 3.8, s1.at.z + s1.dims.r + 1.6], [ex, 8.6, ez - 11], [ex, 7.4, ez - 1.6]], { towers: [1] }); }
  add('packing', 'gate', 'road', 'bag', [[190, 1.4, 54], [240, 1.4, 70], [240, 1.4, 120], [209, 1.4, 128], [209, 1.4, 150]]); return out;
}

/** Bands of light that run along a pipe or duct: which way it flows, how fast, and its status colour. */
export function flowMaterial(color) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: color.clone() }, t: { value: 0 }, a: { value: 0.3 } }, vertexShader: 'attribute vec2 uvm; varying float s; varying vec3 n; varying vec3 e; void main(){ s=uvm.y; n=normalize(normalMatrix*normal); vec4 q=modelViewMatrix*vec4(position,1.0); e=normalize(-q.xyz); gl_Position=projectionMatrix*q; }', fragmentShader: 'varying float s; varying vec3 n; varying vec3 e; uniform vec3 c; uniform float t; uniform float a; void main(){ float f=fract(s/9.0-t); float w=max(fwidth(s/9.0),0.004); float d=pow(smoothstep(0.0,0.42,f),2.0)*(1.0-smoothstep(0.42,0.52+w,f)); float r=pow(max(0.0,1.0-abs(dot(n,e))),1.5); float k=mix(0.45+0.55*r,0.16+0.84*r,smoothstep(0.4,0.2,a)); gl_FragColor=vec4(c,d*k*a); }' });
}
/** Conveyors, ducts and pipes as built. Returns { root, lanes }; a lane is a route with the material that shows it moving. */
export function buildConnectors(list, mats) {
  const K = new Kit(); K.earth = true; K.part('links'); const lanes = [];
  list.forEach((c, i) => K.with({ slot: i + 1 }, () => {
    if (c.kind === 'road') return; const P = c.pts; const lane = { c, move: { value: 0 }, belt: c.kind === 'belt' }; lanes.push(lane);
    if (c.elev) elevator(K, c.elev[0], c.elev[1], c.elev[2], 2, 1.2);
    if (c.kind === 'belt') {
      const m = `belt${i}`; lane.mat = mats[m] = detailed(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, emissiveIntensity: 0 }), { move: lane.move });
      for (let k = 0; k < P.length - 1; k++) {
        const a = V(P[k]); const b = V(P[k + 1]); const flat = Math.hypot(b.x - a.x, b.z - a.z); if (flat < 1.5) continue; const L = a.distanceTo(b); conveyor(K, P[k], P[k + 1], { w: c.w || 1.2, load: { c: c.mat, m } }); const q = [-(b.z - a.z) / flat, (b.x - a.x) / flat]; const n = Math.floor(L / 22); for (let j = 1; j <= n; j++) { const u = (j - (n > 1 ? 0.5 : 0.35)) / n; const p = a.clone().lerp(b, u); trestle(K, [p.x, p.y, p.z], q); }
      }
      (c.towers || []).forEach((k) => transfer(K, ...P[k], 5)); if (c.head) { const [x, y, z] = P[P.length - 1]; K.box(6, 5.4, 6, x, y - 2, z, 'clad').box(6.6, 0.14, 6.6, x, y + 3.4, z, 'roof', { rz: 0.03 }); for (const s of [-1, 1]) K.box(1.3, 1, 0.08, x + s * 1.4, y + 0.6, z + 3.02, 'glass', { r: 0.06, mt: 0.5 }); }
      return;
    }
    const m = `flow${i}`; lane.mat = mats[m] = flowMaterial(colorOf('steel')); const bend = c.kind === 'duct' ? c.r * 2.2 : Math.max(0.8, c.r * 5);
    // Ducts have their own surface, so the thermal view can show each at the temperature of its skin.
    if (c.kind === 'duct') { const d = mats[`duct${i}`] = detailed(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, emissiveIntensity: 0 })); d.userData.duct = true; d.userData.ir = irGroup(c.hot ? 32 + (c.hot - 32) * 0.075 : 45); K.with({ m: `duct${i}` }, () => duct(K, P, c.r, c.hot > 800 ? 'duct' : 'jacket', { bend, legs: c.legs, step: Math.max(3, c.r * 2.4) })); } else { K.pipe(P, c.r, c.mat === 'coal' ? 'steelDark' : 'zinc', { bend, seg: 14 }); const R = route(P, bend); for (let k = 1; k < R.length; k++) { const L = R[k].distanceTo(R[k - 1]); if (L > 6) for (let q = 3; q < L; q += 6) { const p = R[k - 1].clone().lerp(R[k], q / L); const d = R[k].clone().sub(R[k - 1]); if (Math.abs(d.y) > L * 0.3) K.band(c.r, 0.05, 0.08, p.x, p.y, p.z, 'steelDark'); else K.between([p.x, p.y, p.z], R[k].toArray(), () => K.band(c.r, 0.05, 0.08, 0, 0, 0, 'steelDark', { axis: 'x' })); } if (L > 8 && Math.abs(R[k].y - R[k - 1].y) < 0.5 && R[k].y < 16) { const d = R[k].clone().sub(R[k - 1]).normalize(); for (let q = 4; q < L; q += 8) { const p = R[k - 1].clone().lerp(R[k], q / L); K.sec([p.x, 0, p.z], [p.x, p.y - c.r - 0.1, p.z], 0.2, 'steelDark').box(0.6, 0.3, 0.6, p.x, 0, p.z, 'concrete').box(Math.abs(d.z) > 0.5 ? 1.2 : 0.16, 0.14, Math.abs(d.z) > 0.5 ? 0.16 : 1.2, p.x, p.y - c.r - 0.16, p.z, 'steelDark'); } } } }
    K.pipe(P, c.r * 1.02 + 0.03, 'steel', { bend, seg: c.kind === 'duct' ? 26 : 12, m });
  }));
  const built = K.finish(mats); built.root.traverse((o) => { if (o.isMesh && o.material.isShaderMaterial) o.renderOrder = 4; }); return { root: built.root, lanes };
}

/** Two-tier pipe rack on portal frames. */
function rack(K, x0, x1, z, y = 6) {
  const L = x1 - x0; const n = Math.round(L / 7); for (let i = 0; i <= n; i++) { const x = x0 + (i * L) / n; for (const s of [-1.5, 1.5]) K.sec([x, 0, z + s], [x, y + 2, z + s], 0.3, 'steelDark').box(0.8, 0.4, 0.8, x, 0, z + s, 'concrete'); for (const q of [0, 1.7]) K.sec([x, y + q, z - 1.7], [x, y + q, z + 1.7], 0.26, 'steelDark'); if (i % 5 === 2) for (const s of [-1.5, 1.5]) K.beam([x, 0.4, z + s], [x + L / n, y, z + s], 0.12, 'steelDark').beam([x + L / n, 0.4, z + s], [x, y, z + s], 0.12, 'steelDark'); } for (const s of [-1.5, 1.5]) K.sec([x0, y - 0.1, z + s], [x1, y - 0.1, z + s], 0.24, 'steelDark');
  for (const [q, r, c] of [[-1.15, 0.2, 'jacket'], [-0.6, 0.14, 'motor'], [-0.15, 0.1, 'zinc'], [0.4, 0.24, 'jacket'], [1, 0.12, 'red']]) K.lie(r, L, (x0 + x1) / 2, y + 0.14 + r, z + q, c, { seg: 14, open: 1 }); for (const q of [-0.9, -0.1, 0.8]) tray(K, [[x0, y + 1.92, z + q], [x1, y + 1.92, z + q]], 0.6);
}

/** Terrain, roads, sheds, planting and lamps as a few static meshes. */
/** Lawns and tree belts inside the fence: [x, z, width, depth]. */
const BEDS = [[-226, 150, 150, 64], [44, 148.5, 220, 39], [-110, 180, 420, 18], [249, 180, 66, 18], [-20, -184, 600, 12], [252, -6, 56, 60], [-255, 40, 100, 66]];
/** What stands on them, as [x0, x1, z0, z1], so nothing is planted there. */
const HELD = [[156, 228, -2, 70], [66, 134, 90, 134], [-158, -82, 96, 144], [-66, -14, 114, 146], [176, 226, 100, 260], [194, 246, 100, 210], [96, 200, 168, 214], [152, 188, 138, 172]];
function survey(int, inside, quarry) {
  const g8 = (v) => `rgb(${v},${v},${v})`; return siteMap({ x0: -620, z0: -520, w: 1240, d: 1040, res: 1.5 }, (name, c) => {
    const soft = (px) => { c.filter = px ? `blur(${px}px)` : 'none'; }; const box = (x0, x1, z0, z1, v) => { c.fillStyle = g8(v); c.fillRect(x0, z0, x1 - x0, z1 - z0); }; const pit = (k, v) => { if (!int) return; c.fillStyle = g8(v); c.beginPath(); c.ellipse(-452, -250, 130 * k, 110 * k, 0, 0, Math.PI * 2); c.fill(); }; const line = (pts, w, v) => { c.strokeStyle = g8(v); c.lineWidth = w; c.beginPath(); pts.forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z))); c.stroke(); };
    const lawn = () => BEDS.forEach(([x, z, w, d]) => box(x - w / 2, x + w / 2, z - d / 2, z + d / 2, 235)); const trails = [[[-330, 198], [-420, 240], [-520, 230], [-600, 270]], [[286, 60], [360, 90], [430, 70], [610, 130]], [[-330, -120], [-300, -230], [-180, -270], [0, -262], [160, -300], [340, -270]], [[200, 214], [210, 300], [160, 400], [180, 510]]];
    if (name === 'wear') { soft(5); if (int) { pit(1.6, 200); line([[-470, -160], [-320, -160]], 26, 230); } soft(2); trails.forEach((t) => line(t, 4, 200)); line([[-340, 205], [300, 205]], 15, 200); }
    if (name === 'veg') { soft(6); pit(1.7, 20); soft(1.6); box(-328, 288, -194, 194, 0); lawn(); trails.forEach((t) => line(t, 3, 40)); line([[-340, 205], [300, 205]], 12, 0); if (int) line([[-470, -160], [-320, -160]], 18, 0); }
    if (name === 'dust') { soft(9); pit(1.9, 170); box(-326, 286, -205, -192, 90); }
    if (name === 'taken') { box(-328, 288, -194, 194, 255); BEDS.forEach(([x, z, w, d]) => box(x - w / 2 + 1, x + w / 2 - 1, z - d / 2 + 1, z + d / 2 - 1, 0)); HELD.forEach((q) => box(...q, 255)); line([[-340, 205], [340, 205]], 14, 255); trails.forEach((t) => line(t, 5, 255)); pit(1.62, 255); if (int) line([[-480, -160], [-290, -160]], 26, 255); }
  });
}
export function buildSite(m, mats, type) {
  const g = new THREE.Group(); const r = rng('sagar-site'); const int = type === 'integrated'; const nt = m.soil < 1; const gk = nt ? 0.8 : 1; const K = new Kit(); K.earth = true; K.part('site');
  /* Ground: level inside the fence, rolling scrub outside. */
  const inside = (x, z) => Math.max(Math.abs(x + 20) / 330, Math.abs(z) / 215); const Q0 = [-452, -250]; const quarry = (x, z) => Math.hypot((x - Q0[0]) / 130, (z - Q0[1]) / 110);
  const height = (x, z) => { const e = Math.max(0, inside(x, z) - 1); const n = Math.sin(x * 0.011) * Math.cos(z * 0.013) + 0.5 * Math.sin(x * 0.027 + z * 0.019); let y = -0.12 + Math.min(1, e * 0.9) * (5 + 17 * Math.max(0, n) + e * 7); if (int) y -= Math.max(0, 1 - quarry(x, z) / 1.7) * 60; if (int && Math.abs(z + 160) < 14 && x < -300 && x > -470) y = Math.min(y, -0.12); return y; };
  const map = survey(int, inside, quarry); { const gg = new THREE.PlaneGeometry(1900, 1900, 150, 150).rotateX(-Math.PI / 2); const p = gg.attributes.position; const uvm = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const x = p.getX(i); const z = p.getZ(i); p.setY(i, height(x, z)); uvm.set([x, z], i * 2); } gg.setAttribute('uvm', new THREE.BufferAttribute(uvm, 2)); gg.computeVertexNormals(); const land = new THREE.Mesh(dress(gg, 'soil', gk), landMaterial(map, gk, 0.6)); land.receiveShadow = true; land.matrixAutoUpdate = false; g.add(land);
    // Planted beds take the same ground, a hand's breadth higher.
    const beds = new Paving(); BEDS.forEach(([x, z, w, d]) => beds.pad(x - w / 2, x + w / 2, z - d / 2, z + d / 2, 0.085, 'soil', gk)); const bed = beds.mesh(land.material); g.add(bed); }
  if (int) { // Quarry: 9 m benches climbing away from the plant, spoil at the foot.
    const na = 110; const Rs = []; for (let b = 0; b < 6; b++) { const q = 0.42 + b * 0.15; Rs.push([q, b], [q + 0.012, b + 1]); } Rs.unshift([0.002, 0], [0.2, 0]); Rs.push([1.4, 6], [1.95, 1]); const pos = []; const uvm = []; const col = []; const idx = []; for (const [q, b] of Rs) for (let i = 0; i <= na; i++) { const a = (i / na) * Math.PI * 2; const away = THREE.MathUtils.smoothstep(Math.cos(a - 3.75), -0.35, 0.35); const qq = q + (q > 0.3 && q < 1.3 ? 0.035 * Math.sin(a * 13 + b) + 0.02 * Math.sin(a * 31 + b * 3) : 0); const x = Q0[0] + Math.cos(a) * qq * 130; const z = Q0[1] + Math.sin(a) * qq * 110; const y = 0.1 + b * 9 * away + (q > 1.3 ? -4 * (q > 1.5 ? 4 : 0) : 0); pos.push(x, y, z); uvm.push(a * 110 * qq, y + q * 120); const c = colorOf('rock', gk * (0.84 + 0.22 * ((b * 5) % 3) * 0.4 + 0.1 * Math.sin(a * 9))); col.push(c.r, c.g, c.b); } for (let j = 0; j < Rs.length - 1; j++) for (let i = 0; i < na; i++) { const a = j * (na + 1) + i; const b = a + na + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uvm', new THREE.Float32BufferAttribute(uvm, 2)); q.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); q.setIndex(idx); const flat = q.toNonIndexed(); flat.computeVertexNormals(); K.geo(flat, 'rock'); q.dispose();
    K.at(-436, 0.3, -196, 0.7, () => { K.box(5, 0.9, 1, 0, 0, 1.5, 'black').box(5, 0.9, 1, 0, 0, -1.5, 'black').box(4.4, 1.5, 3, -0.6, 1.2, 0, 'guard', { bev: 0.1 }).box(1.7, 1.9, 1.4, 1, 1.5, 0.9, 'guard').box(1.72, 0.9, 1.42, 1, 2.3, 0.9, 'glass', { r: 0.06 }).beam([1.4, 1.9, -0.3], [6, 5.6, -0.3], 0.7, 'guard').beam([6, 5.6, -0.3], [8.4, 2, -0.3], 0.5, 'guard').box(1.4, 1.2, 1.6, 8.4, 0.7, -0.3, 'cast', { rz: 0.4 }); }); }
  /* Yard, aprons and planted beds. */
  const flags = new Paving(); flags.pad(-327, 287, -193, 193, 0.012, 'yard', gk); let lift = 0.012; const pave = (x, z, w, d, c = 'pave', k = 1) => { lift += 0.007; flags.pad(x - w / 2, x + w / 2, z - d / 2, z + d / 2, lift, c, gk * k); }; pave(-20, -92, 340, 146, 'pave', 0.94); pave(236, 88, 70, 50); pave(-226, -120, 118, 120, 'soil', 0.9); pave(-50, -168, 320, 34, 'gravel', 0.86);
  for (const [x, z, w, d] of BEDS) { K.box(w + 0.4, 0.16, 0.25, x, 0, z - d / 2, 'concrete').box(w + 0.4, 0.16, 0.25, x, 0, z + d / 2, 'concrete').box(0.25, 0.16, d, x - w / 2, 0, z, 'concrete').box(0.25, 0.16, d, x + w / 2, 0, z, 'concrete'); }
  const road = (x, z, w, d, o = {}) => { K.box(w, 0.09, d, x, 0.08, z, 'asphalt', { k: gk, bev: 0 }); const h = w > d; const L = Math.max(w, d); const t = Math.min(w, d); const mark = (u, v, a, b, c = 'line') => (h ? K.box(a, 0.012, b, x + u, 0.17, z + v, c, { bev: 0, k: gk }) : K.box(b, 0.012, a, x + v, 0.17, z + u, c, { bev: 0, k: gk })); if (o.mark !== false) { for (let u = -L / 2 + 4; u < L / 2 - 3; u += 8) mark(u + 1.5, 0, 3, 0.14); for (const s of [-1, 1]) mark(0, s * (t / 2 - 0.35), L, 0.12); } if (o.kerb !== false) for (const s of [-1, 1]) for (let u = -L / 2; u < L / 2; u += o.gaps ? 4 : 24) { const l = Math.min(o.gaps ? 4 : 24, L / 2 - u); if (o.gaps && s < 0 && o.gaps.some(([a, b]) => x + u + l > a && x + u < b)) continue; if (h) K.box(l, 0.24, 0.22, x + u + l / 2, 0, z + s * (t / 2 + 0.11), 'concrete'); else K.box(0.22, 0.24, l, x + s * (t / 2 + 0.11), 0, z + u + l / 2, 'concrete'); } };
  road(-72.5, 10, 455, 10, { kerb: false }); road(150, 66, 10, 122, { kerb: false }); road(198, 71, 96, 9, { kerb: false }); road(240, 96, 10, 58, { kerb: false });  road(-20, 205, 640, 9, { gaps: [[101, 127], [186, 214.5]] }); road(-60, 58, 8, 86); road(6, 98, 132, 7); road(-140, 96, 152, 7); road(-150, -36, 8, 82); road(200, 126.5, 96, 11, { mark: false, kerb: false }); if (int) road(-384, -160, 184, 11, { kerb: false });
  // Precast boundary wall with a gap at each gate.
  const wall = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0); const n = Math.max(1, Math.round(L / 6)); const h = x0 !== x1; K.box(h ? L : 0.1, 2.4, h ? 0.1 : L, (x0 + x1) / 2, 0, (z0 + z1) / 2, 'concrete', { k: gk, bev: 0 }).box(h ? L : 0.22, 0.12, h ? 0.22 : L, (x0 + x1) / 2, 2.4, (z0 + z1) / 2, 'concrete', { k: gk, bev: 0 }); for (let i = 0; i <= n; i++) K.box(0.28, 2.7, 0.28, x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n, 'concreteDark', { k: gk, bev: 0 }); };
  wall(-326, -192, 286, -192); wall(-326, 192, 113.4, 192); wall(121.6, 192, 186, 192); wall(214, 192, 286, 192); wall(286, -192, 286, 192); if (int) { wall(-326, -192, -326, -168); wall(-326, -152, -326, 192); } else wall(-326, -192, -326, 192);
  /* Services and support buildings that every works has. */
  // Racks are parts of their own, so one standing in front of an opened machine can step aside.
  K.part('rackA'); rack(K, int ? -130 : -40, 108, -2); if (int) { K.part('rackB'); rack(K, 4, 100, -62, 7.4); } K.part('site'); K.at(0, 0, 0, 0, () => { for (const s of [-1.2, 1.2]) K.sec([-85 + s, 0, 18], [-85 + s, 7.4, 18], 0.3, 'steelDark').sec([-85 + s, 7.3, -2], [-85 + s, 7.3, 32], 0.4, 'steelDark'); for (const [q, w] of [[-0.8, 0.2], [-0.3, 0.14], [0.2, 0.1], [0.7, 0.16]]) K.pipe([[-85 + q, 7.7, -2], [-85 + q, 7.7, 32], [-85 + q, 1, 32]], w, q < 0 ? 'zinc' : 'motor', { bend: 0.6 }); });
  if (int) block(K, -106, -58, 26, 5, 10, { floors: 1, bays: 8, lit: 3 }); K.sign('LOAD CENTRE 1', 5, 0.6, -106, 5.5, -52.8, { fg: 'motor' }); const W = [222, -64]; shed(K, W[0], W[1], 62, 9, 22, { vents: 8 }); K.at(W[0], 0, W[1] + 11.12, 0, () => { for (const x of [-22, -6, 10]) shutter(K, x, 0, 0, 5, 5.4); glazing(K, 6, 2.6, 1.3, -26, 6.8, 0.02, 10.4, 3); K.sign('CENTRAL WORKSHOP', 9, 0.9, 22, 5.6, 0.16, { fg: 'motor' }); for (const x of [-14, 2, 18]) lamp(K, x, 6.4, 0.1); }); shed(K, 238, -112, 40, 8, 20, { c: 'cladBlue', vents: 5 }); K.at(238, 0, -101.9, 0, () => { shutter(K, -8, 0, 0, 5, 5); shutter(K, 8, 0, 0, 5, 5); K.sign('STORES', 4, 0.9, 0, 5.8, 0.16, {}); }); pave(228, -80, 88, 88, 'pave', 0.9); g.add(flags.mesh(roadMaterial(gk)));
  // Spares laid out in the workshop yard: tyre segments, pipes, a gearbox crate.
  for (let i = 0; i < 6; i++) K.lie(0.4, 9, 204 + (i % 3) * 0.1, 0.45 + Math.floor(i / 3) * 0.75, -42 + (i % 3) * 0.86, 'vessel', { seg: 18 }); for (let i = 0; i < 4; i++) K.box(2.6, 1.9, 2, 226 + i * 3.4, 0.06, -42, i % 2 ? 'bag' : 'soil', { bev: 0.03 }); K.turn([[2.2, 0], [2.7, 0], [2.7, 0.8], [2.2, 0.8]], 246, 0.1, -42, 'cast', { seg: 48 }).turn([[2.2, 0.9], [2.7, 0.9], [2.7, 1.7], [2.2, 1.7]], 246, 0.1, -42, 'cast', { seg: 48 });
  // Lorry park.
  for (let i = 0; i < 6; i++) { K.at(268, 0.15, 74 + i * 6, 0, () => lorry(K, 0, 0, -1, i % 3 === 1 ? 'bulk' : i % 2 ? 'bag' : null, { cab: ['cab', 'motor', 'white', 'red'][i % 4] })); K.box(18, 0.012, 0.14, 268, 0.17, 77 + i * 6, 'line', { bev: 0 }); } fence(K, [[250, 66], [284, 66]], 2);
  /* Street lights. */
  const lamps = []; for (let x = -280; x <= 140; x += 35) lamps.push([x, 16, 0]); for (let z = 30; z <= 112; z += 27) lamps.push([156.2, z, 1]); for (let x = -40; x <= 70; x += 36) lamps.push([x, 102.6, 0]); for (let x = 60; x <= 280; x += 44) if (x < 180 || x > 220) lamps.push([x, 199, 2]);
  streetLights(K, g, m, lamps.map(([x, z, t]) => [x, z, t === 1 ? -Math.PI / 2 : t === 2 ? 0 : Math.PI]));
  const built = K.finish(mats); built.root.traverse((o) => { if (o.isMesh) { o.matrixAutoUpdate = false; o.updateMatrix(); } }); g.add(built.root); g.userData.racks = [['rackA', int ? -130 : -40, 108, -2], ['rackB', 4, 100, -62]].filter(([k]) => built.parts[k]).map(([k, x0, x1, z]) => ({ group: built.parts[k].group, x0, x1, z })); g.add(trees(m, r, map, height, inside), tufts(m, map, 0.06)); return g;
}

/** Belts along the fence, trees and shrubs on the lawns, and thorn scrub outside. */
function trees(m, r, map, height, inside) {
  const list = []; const put = (kind, x, z, s) => { if (map.at(x, z).taken) return false; list.push([x, inside(x, z) < 1 ? 0.06 : height(x, z) - 0.25, z, s, kind, r()]); return true; }; const pick = (L) => L[Math.floor(r() * L.length)]; const BROAD = ['neem', 'pongamia', 'neem', 'tamarind', 'pongamia', 'eucalyptus']; const near = (x, z, k) => list.some((p) => Math.abs(p[0] - x) < k && Math.abs(p[2] - z) < k); const under = (x, z, n, d) => { for (let i = 0; i < n; i++) put(pick(['bush', 'bush', 'thorn', 'clump']), x + (r() - 0.5) * 2 * d, z + (r() - 0.5) * 2 * d, 0.5 + r() * 0.8); };
  const belt = (x0, x1, z, rows, gap) => { for (let q = 0; q < rows; q++) for (let x = x0; x < x1; x += gap) { if (r() < 0.12) continue; const a = x + (r() - 0.5) * gap * 0.7; const b = z + q * 4 + (r() - 0.5) * 1.6; if (put(pick(['hedge', 'hedge', 'pongamia', 'neem', 'ashoka', 'eucalyptus']), a, b, 0.72 + r() * 0.5) && r() < 0.5) under(a, b, 1, 1.8); } }; belt(-316, 282, 174, 4, 4.2); belt(-316, 282, -188, 2, 4);
  for (const [x, z, w, d] of BEDS.slice(0, 2).concat(BEDS.slice(5))) for (let i = 0; i < (w * d) / 60; i++) { const a = x + (r() - 0.5) * (w - 4); const b = z + (r() - 0.5) * (d - 4); if (r() < 0.45 && !near(a, b, 3.2)) put(pick(BROAD), a, b, 0.6 + r() * 0.5); else under(a, b, 1, 0.4); }
  const n = (x, z) => 0.5 + 0.25 * Math.sin(x * 0.031 + 1.7 * Math.sin(z * 0.019)) + 0.25 * Math.sin(z * 0.037 + 1.9 * Math.sin(x * 0.023 + 2)); for (let i = 0; i < 9000; i++) { const x = -20 + (r() - 0.5) * 1500; const z = (r() - 0.5) * 1400; if (inside(x, z) < 1.02) continue; const q = map.at(x, z); const d = n(x, z) + (r() - 0.5) * 0.5 - q.wear - q.dust * 0.7; if (d > 0.72 && r() < 0.42) put(pick(['prosopis', 'babul', 'prosopis', 'neem', 'tamarind']), x, z, 0.7 + r() * 0.9); else if (d > 0.42) put(pick(['thorn', 'bush', 'thorn', 'brush', 'clump']), x, z, 0.6 + r() ** 2 * 1.6); }
  return vegetation(m, list);
}

/** Street lights with their pools of light at dusk. Each is [x, z, ry]: the arm reaches towards local +z. */
export function streetLights(K, g, m, list) {
  for (const [x, z, ry] of list) K.at(x, 0, z, ry, () => { K.box(0.6, 0.5, 0.6, 0, 0, 0, 'concrete').cyl(0.06, 0.11, 8.6, 0, 0.5, 0, 'zinc', { seg: 8 }).pipe([[0, 9, 0], [0, 9.5, 0.3], [0, 9.6, 1.8]], 0.045, 'zinc', { bend: 0.4, seg: 6 }).box(0.32, 0.1, 0.8, 0, 9.54, 2, 'grey').box(0.26, 0.02, 0.7, 0, 9.52, 2, [38, 0.7, 0.72], { m: 'glow', k: m.lamps ? 2.4 : 0.6 }); }); if (!m.lamps) return;
  const lg = new THREE.InstancedMesh(new THREE.CircleGeometry(10, 28).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: heat(1500, 0.1) } }, vertexShader: 'varying vec2 u; void main(){ u=position.xz/10.0; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0); }', fragmentShader: 'varying vec2 u; uniform vec3 c; void main(){ float d=max(1.0-length(u),0.0); gl_FragColor=vec4(c*0.34,d*d*0.6); }' }), list.length); list.forEach(([x, z, ry], i) => lg.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x + Math.sin(ry) * 2, 0.24, z + Math.cos(ry) * 2))); lg.renderOrder = 1; g.add(lg);
}

