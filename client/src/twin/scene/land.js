// Open ground and what grows on it. A site map, drawn once from the plant's real
// roads, yards and planting, tells the ground shader (detail.js) where earth is
// driven on, dusty, black with coal or left to grow, and tells the planting where
// a tree may stand. Plants are instances, but the shader shapes every one of them
// from its own seed, so no two crowns are alike.
import * as THREE from 'three';
import { LAYERS, detailed } from './detail';
import { colorOf, hsl, surfaceOf } from './materials';
import { rng } from '../model/signals';

const TAU = Math.PI * 2;

/* ── Site map ───────────────────────────────────────────────────────────── */
/**
 * Draws the map in site metres. `paint(name, c)` is called once per layer with a
 * 2D canvas already scaled to metres: wear, veg, dust, coal, taken (places no plant
 * may stand) and tone (colour of made ground). Returns the two textures and `at(x, z)`.
 */
export function siteMap({ x0, z0, w, d, res = 1.2 }, paint) {
  const W = Math.round(w / res); const H = Math.round(d / res); const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d', { willReadFrequently: true }); const data = new Uint8Array(W * H * 4); const taken = new Uint8Array(W * H); const tone = new Uint8Array(W * H * 4);
  const layer = (name, base) => { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, W, H); if (base != null) { c.fillStyle = `rgb(${base},${base},${base})`; c.fillRect(0, 0, W, H); } c.setTransform(1 / res, 0, 0, 1 / res, -x0 / res, -z0 / res); c.lineCap = 'round'; c.lineJoin = 'round'; paint(name, c); return c.getImageData(0, 0, W, H)?.data; };
  ['wear', 'veg', 'dust', 'coal'].forEach((name, k) => { const q = layer(name, name === 'veg' ? 150 : 0); if (q) for (let i = 0; i < W * H; i++) data[i * 4 + k] = q[i * 4]; }); { const q = layer('taken', 0); if (q) for (let i = 0; i < W * H; i++) taken[i] = q[i * 4]; } { const q = layer('tone', null); if (q) for (let i = 0; i < W * H * 4; i += 4) { const a = q[i + 3] / 255; const L = (v) => Math.round(255 * a * (((v / 255 + 0.055) / 1.055) ** 2.4)); tone[i] = L(q[i]); tone[i + 1] = L(q[i + 1]); tone[i + 2] = L(q[i + 2]); tone[i + 3] = q[i + 3]; } }
  const tex = (a) => { const t = new THREE.DataTexture(a, W, H, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
  const ix = (x, z) => { const i = Math.floor((x - x0) / res); const j = Math.floor((z - z0) / res); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; };
  return { mask: tex(data), tone: tex(tone), box: new THREE.Vector4(x0, z0, w, d), at(x, z) { const i = ix(x, z); return i < 0 ? { wear: 0, veg: 0.55, dust: 0, coal: 0, taken: false } : { wear: data[i * 4] / 255, veg: data[i * 4 + 1] / 255, dust: data[i * 4 + 2] / 255, coal: data[i * 4 + 3] / 255, taken: taken[i] > 90 }; } };
}
/** Colours the ground shader mixes: dry grass, green grass, red-brown brush, low scrub, worn earth, dust, coal. */
const inks = (k) => ({ value: ['hay', 'weed', 'brush', 'shrubs', 'wornEarth', 'dustPale', 'coal', 'thicket', 'soil'].map((c) => { const q = colorOf(c, k); return new THREE.Vector3(q.r, q.g, q.b); }) });
const std = () => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, emissiveIntensity: 0 });
/** Ground surface. Without a map everything is open scrub. */
export function landMaterial(map, k = 1, plain = 0.6) {
  const none = map ? null : new THREE.DataTexture(new Uint8Array(4), 1, 1); if (none) none.needsUpdate = true; const m = detailed(std(), { land: { uMask: { value: map ? map.mask : none }, uTone: { value: map ? map.tone : none }, uBox: { value: map ? map.box : new THREE.Vector4(1e6, 1e6, 1, 1) }, uCol: inks(k), uPlain: { value: plain } } });
  m.addEventListener('dispose', () => { none?.dispose(); map?.mask.dispose(); map?.tone.dispose(); }); return m;
}
export const roadMaterial = (k = 1) => detailed(std(), { road: { uCol: inks(k) } });
/** Give a ready-made geometry the packed attributes the shader reads. A `color` attribute wins over the named colour. */
export function dress(g, color, k = 1) {
  const n = g.attributes.position.count; const own = g.attributes.color; const sf = surfaceOf(color); const c = colorOf(color, k); const t = new Uint8Array(n * 4); const s = new Uint8Array(n * 4); const q = (x) => Math.min(255, Math.round(Math.sqrt(Math.max(0, x)) * 255)); const S = [LAYERS[sf.s].i, Math.round(sf.r * 255), Math.round(sf.mt * 255), Math.round(sf.d * 255)];
  for (let i = 0; i < n; i++) { t.set([q(own ? own.getX(i) : c.r), q(own ? own.getY(i) : c.g), q(own ? own.getZ(i) : c.b), 0], i * 4); s.set(S, i * 4); } g.setAttribute('tint', new THREE.BufferAttribute(t, 4, true)); g.setAttribute('srf', new THREE.BufferAttribute(s, 4, true)); g.deleteAttribute('color'); return g;
}
/** Paved ground from a list of strips and pads, as one mesh. Edges are worn away by the shader. */
export class Paving {
  constructor() { this.p = []; this.u = []; this.e = []; this.t = []; this.s = []; this.i = []; }
  add(pos, uvm, edge, idx, color, k = 1) { const b = this.p.length / 3; const n = pos.length / 3; const sf = surfaceOf(color); const c = colorOf(color, k); const q = (x) => Math.min(255, Math.round(Math.sqrt(Math.max(0, x)) * 255)); this.p.push(...pos); this.u.push(...uvm); this.e.push(...edge); for (let i = 0; i < n; i++) { this.t.push(q(c.r), q(c.g), q(c.b), 0); this.s.push(LAYERS[sf.s].i, Math.round(sf.r * 255), 0, Math.round(sf.d * 255)); } idx.forEach((x) => this.i.push(b + x)); }
  /** A strip along `P` (points on the ground), w metres wide, y(x, z) high. */
  strip(P, w, y, color, k) { const pos = []; const uvm = []; const edge = []; const idx = []; let L = 0; const h = w / 2 + 0.9; P.forEach((p, i) => { const a = P[Math.max(0, i - 1)]; const b = P[Math.min(P.length - 1, i + 1)]; const l = Math.hypot(b.x - a.x, b.z - a.z) || 1; const nx = -(b.z - a.z) / l; const nz = (b.x - a.x) / l; if (i) L += p.distanceTo(P[i - 1]); for (const s of [-1, 0, 1]) { const x = p.x + nx * s * h; const z = p.z + nz * s * h; pos.push(x, y(p.x, p.z), z); uvm.push(L, s * h); edge.push(s ? 0 : h, s * h); } if (i) { const q = i * 3; for (const j of [0, 1]) idx.push(q - 3 + j, q - 2 + j, q + j, q + j, q - 2 + j, q + 1 + j); } }); this.add(pos, uvm, edge, idx, color, k); return this; }
  /** A yard with straight sides given as corners; falls away to nothing at its edge. */
  pad(x0, x1, z0, z1, y, color, k, ry = 0) { const w = x1 - x0; const d = z1 - z0; const m = Math.min(w, d) / 2; const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2; const rx = w / 2 - m; const rz = d / 2 - m; const at = [[-w / 2, -d / 2, 0], [w / 2, -d / 2, 0], [w / 2, d / 2, 0], [-w / 2, d / 2, 0], [-rx, -rz, m], [rx, -rz, m], [rx, rz, m], [-rx, rz, m]]; const c = Math.cos(ry); const s = Math.sin(ry); this.add(at.flatMap(([a, b]) => [cx + a * c + b * s, y, cz - a * s + b * c]), at.flatMap(([a, b]) => [a, b]), at.flatMap(([, , e]) => [e, 99]), [0, 5, 1, 0, 4, 5, 1, 6, 2, 1, 5, 6, 2, 7, 3, 2, 6, 7, 3, 4, 0, 3, 7, 4, 4, 6, 5, 4, 7, 6], color, k); return this; }
  mesh(mat) { const g = new THREE.BufferGeometry(); const A = (n, a, k, T, norm) => g.setAttribute(n, new THREE.BufferAttribute(new T(a), k, norm)); A('position', this.p, 3, Float32Array); A('uvm', this.u, 2, Float32Array); A('edge', this.e, 2, Float32Array); A('tint', this.t, 4, Uint8Array, true); A('srf', this.s, 4, Uint8Array, true); g.setIndex(this.i); const n = new Float32Array(this.p.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; return m; }
}

/* ── Leaves ─────────────────────────────────────────────────────────────── */
const TILE = 256; const COLS = 4; const ROWS = 2;
/** Eight sprays of foliage drawn leaf by leaf: broad, feathered, long, fine, bare twig, grass, drooping, round. */
function foliage() {
  const w = TILE * COLS; const h = TILE * ROWS; const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d', { willReadFrequently: true }); const r = rng('leaves'); const g = (l) => { const v = Math.round(255 * Math.min(1, l)); return `rgb(${v},${v},${v})`; };
  const leaf = (px, py, a, l, b, v, tip = 1) => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = g(v); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.42, -b, l, 0); x.quadraticCurveTo(l * 0.42, b, 0, 0); x.fill(); if (tip && b > 3) { x.strokeStyle = g(v * 1.22); x.lineWidth = 0.9; x.beginPath(); x.moveTo(1, 0); x.lineTo(l * 0.92, 0); x.stroke(); x.fillStyle = g(v * 0.84); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.42, b, l, 0); x.lineTo(0, 0); x.fill(); } x.restore(); };
  const twig = (px, py, a, len, bend, wide, each) => { let q = a; let cx = px; let cy = py; const n = Math.round(len / 6); x.strokeStyle = g(0.3); for (let i = 0; i < n; i++) { const nx = cx + Math.cos(q) * 6; const ny = cy + Math.sin(q) * 6; x.lineWidth = Math.max(0.8, wide * (1 - i / n)); x.beginPath(); x.moveTo(cx, cy); x.lineTo(nx, ny); x.stroke(); cx = nx; cy = ny; q += bend + (r() - 0.5) * 0.16; each?.(cx, cy, q, i / n, i); } };
  const tile = (i, fn) => { x.save(); x.beginPath(); x.rect((i % COLS) * TILE + 3, Math.floor(i / COLS) * TILE + 3, TILE - 6, TILE - 6); x.clip(); x.translate((i % COLS) * TILE, Math.floor(i / COLS) * TILE); fn(); x.restore(); };
  /** A bough growing up the tile from its foot: a few stems, side twigs either way, leaves on all of them. */
  const bough = (stems, every, f, o = {}) => { for (let i = 0; i < stems; i++) { const k = i - (stems - 1) / 2; twig(128 + k * 12, 250, -1.571 + k * (o.open || 0.42) + (r() - 0.5) * 0.24, (o.len || 212) - Math.abs(k) * 34, -k * 0.006 + (r() - 0.5) * 0.012, 3.6, (a, b, q, t, n) => { if (t > 0.12) f(a, b, q, t); if (n % every === every - 1) for (const s of [-1, 1]) if (r() < 0.88) twig(a, b, q + s * (0.6 + r() * 0.55), (o.side || 84) * (1 - t * 0.66) * (0.6 + r() * 0.6), -s * 0.02 * r(), 1.5, f); }); } }; const shade = (t) => 0.4 + 0.42 * r() + 0.16 * t;
  tile(0, () => bough(3, 4, (a, b, q, t) => { for (const s of [-1, 1]) if (r() < 0.8) leaf(a, b, q + s * (0.6 + r() * 0.6), 19 + r() * 9, 6.5 + r() * 3, shade(t)); }));
  tile(1, () => bough(4, 3, (a, b, q, t) => { for (const s of [-1, 1]) for (let k = 0; k < 2; k++) leaf(a + r() * 3, b + r() * 3, q + s * (0.8 + r() * 0.5), 13 + r() * 7, 2.5 + r(), shade(t), 0); }));
  tile(2, () => bough(4, 3, (a, b, q, t) => { for (let k = 0; k < 2; k++) if (r() < 0.8) leaf(a + r() * 4, b, 1.571 + (r() - 0.5) * 1.7, 22 + r() * 13, 2.2 + r(), shade(t), 0); }, { open: 0.4 }));
  tile(3, () => bough(4, 3, (a, b, q, t) => { for (const s of [-1, 1]) for (let k = 0; k < 3; k++) if (r() < 0.8) leaf(a + Math.cos(q + s * 1.2) * k * 3.4, b + Math.sin(q + s * 1.2) * k * 3.4, q + s * (0.5 + r()), 6.5 + r() * 3.4, 2.4, shade(t), 0); }, { open: 0.6 }));
  tile(4, () => bough(6, 5, (a, b, q, t) => { if (r() < 0.3) leaf(a, b, q + r() * 3 - 1.5, 9, 3, 0.5 + r() * 0.4, 0); }, { open: 0.34 }));
  tile(5, () => { for (let i = 0; i < 90; i++) { const a = -1.571 + (r() - 0.5) * 1.15; const px = 128 + (r() - 0.5) * 96; const l = 60 + r() * 160; const bx = px + Math.cos(a) * l + (r() - 0.5) * 30; const by = 252 + Math.sin(a) * l; x.strokeStyle = g(0.3 + r() * 0.6); x.lineWidth = 1.2 + r() * 1.5; x.beginPath(); x.moveTo(px, 254); x.quadraticCurveTo(px + (bx - px) * 0.25, 252 - l * 0.7, bx, by); x.stroke(); if (r() < 0.24) { x.lineWidth = 3.6; x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + (r() - 0.5) * 8, by - 12); x.stroke(); } } });
  tile(6, () => bough(3, 4, (a, b, q, t) => { for (const s of [-1, 1]) if (r() < 0.7) leaf(a, b, 1.571 + s * (0.2 + r() * 0.6), 26 + r() * 12, 4.6 + r() * 2, shade(1 - t)); }, { open: 0.3 }));
  tile(7, () => bough(4, 3, (a, b, q, t) => { for (const s of [-1, 1]) if (r() < 0.85) leaf(a, b, q + s * (0.7 + r() * 0.8), 11 + r() * 6, 5 + r() * 2, shade(t)); }));
  // Smaller sizes are worked out here: transparent texels take their neighbours' tone, and each size keeps the same share of leaf, so far crowns stay full.
  const src = x.getImageData(0, 0, w, h)?.data || new Uint8ClampedArray(w * h * 4).fill(200); const mips = [{ data: new Uint8Array(src), width: w, height: h }]; const lvl0 = mips[0].data; for (let i = 0; i < lvl0.length; i += 4) if (lvl0[i + 3] < 8) lvl0[i] = lvl0[i + 1] = lvl0[i + 2] = 130; const share = (d, k) => { let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] * k > 118) n += 1; return n / (d.length / 4); }; const goal = share(lvl0, 1);
  while (mips[mips.length - 1].width > 1 || mips[mips.length - 1].height > 1) { const a = mips[mips.length - 1]; const W = Math.max(1, a.width >> 1); const H = Math.max(1, a.height >> 1); const d = new Float32Array(W * H * 4); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let q = 0; const o = (j * W + i) * 4; for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = (Math.min(a.height - 1, j * 2 + v) * a.width + Math.min(a.width - 1, i * 2 + u)) * 4; const al = (a.raw || a.data)[k + 3] + 1; q += al; d[o] += a.data[k] * al; d[o + 3] += (a.raw || a.data)[k + 3] / 4; } d[o] /= q; d[o + 1] = d[o]; d[o + 2] = d[o]; } let lo = 1; let hi = 6; for (let k = 0; k < 8; k++) { const m = (lo + hi) / 2; if (share(d, m) < goal) lo = m; else hi = m; } mips.push({ data: Uint8Array.from(d, (v, i) => Math.min(255, i % 4 === 3 ? v * lo : v)), raw: d, width: W, height: H }); }
  const t = new THREE.DataTexture(lvl0, w, h, THREE.RGBAFormat); t.mipmaps = mips.map(({ data, width, height }) => ({ data, width, height })); t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/* ── Kinds of plant ─────────────────────────────────────────────────────── */
/** half-width, half-height, clear stem, taper (+ narrows upward, − spreads), leaf tile, spray size, gaps 0–1, hue, saturation, lightness, lean. */
export const KIND = {
  neem: [3.1, 2.3, 2.1, 0.12, 1, 1.15, 0.08, 86, 0.25, 0.21, 0.06], pongamia: [2.7, 2.1, 1.5, 0.08, 0, 1.1, 0.04, 92, 0.27, 0.18, 0.05], tamarind: [4.4, 2.9, 1.9, 0.05, 3, 1.35, 0.1, 80, 0.23, 0.2, 0.04], eucalyptus: [1.8, 4.1, 3.4, 0.3, 2, 1.35, 0.12, 92, 0.16, 0.22, 0.07], prosopis: [3.4, 1.35, 1.3, -0.3, 3, 1.1, 0.26, 68, 0.23, 0.23, 0.14], babul: [2.6, 1.7, 1.9, -0.18, 1, 0.95, 0.34, 62, 0.19, 0.25, 0.12], hedge: [1.55, 3.0, 0.5, 0.52, 7, 0.95, 0.02, 98, 0.24, 0.16, 0.03], ashoka: [1.05, 3.6, 0.6, 0.6, 6, 1.1, 0.02, 96, 0.28, 0.18, 0.02], sapling: [1.15, 1.15, 0.7, 0.2, 0, 0.8, 0.12, 84, 0.28, 0.22, 0.08],
  bush: [1.15, 0.62, -0.25, 0.1, 7, 0.75, 0.04, 78, 0.22, 0.2, 0.05], thorn: [1.35, 0.85, -0.2, -0.2, 3, 0.8, 0.22, 62, 0.19, 0.24, 0.1], brush: [1.0, 0.6, -0.2, -0.1, 4, 0.85, 0.1, 30, 0.22, 0.24, 0.1], clump: [0.6, 0.5, -0.15, -0.3, 5, 0.95, 0.05, 44, 0.24, 0.32, 0.05],
};
const LOW = new Set(['bush', 'thorn', 'brush', 'clump']);
const eye = { uEye: { value: new THREE.Vector3(1e6, 0, 0) }, uT: { value: 0 } };
const HASH = 'float qh(float n){ return fract(sin(n*12.9898)*43758.5453); }';
/** One spray of leaves placed on its own tree. Shared by the picture and the shadow. */
const PLACE = `attribute vec3 mid; attribute float card; attribute vec4 aS; attribute vec4 aK; uniform vec3 uEye; uniform float uT; uniform vec2 uSpan; varying float vAo; ${HASH}
  vec3 spray(vec3 corner){ vec3 at=instanceMatrix[3].xyz; float d=distance(at,uEye)+qh(aK.x*7.0)*14.0; float show=step(uSpan.x,d)*step(d,uSpan.y); float a=qh(card*1.71+aK.x*91.3); float b=qh(card*3.17+aK.x*17.7); float e=qh(card*5.31+aK.x*53.1); show*=step(aK.w,e*0.999);
    vec3 c=mid; float th=atan(c.z,c.x); float lobe=1.0+0.24*sin(th*2.0+aK.x*40.0)+0.18*sin(th*5.0+aK.x*77.0+c.y*3.0); float wy=max(0.1,1.0-aS.w*c.y)*lobe; vec3 p=vec3(c.x*aS.x*wy,aS.z+aS.y*(1.0+c.y*(0.86+0.28*a)),c.z*aS.x*wy); p+=(vec3(a,b,e)-0.5)*vec3(aS.x,aS.y,aS.x)*0.42; if(aK.y>4.5&&aK.y<5.5){ p=vec3(c.x*aS.x*0.75,aK.z*0.42,c.z*aS.x*0.75); float an=card*2.4+aK.x*6.0; corner=vec3(cos(an)*(uv.x-0.5),uv.y-0.5,sin(an)*(uv.x-0.5)); } p.xz+=vec2(sin(uT*1.1+at.x*0.13+p.y*0.4),cos(uT*0.9+at.z*0.11+p.y*0.5))*0.018*p.y;
    vAo=mix(0.5,1.0,smoothstep(-1.0,0.75,c.y)*0.62+0.38*length(c)); float face=1.0;
    #ifdef LEAF_LIT
      // A spray seen on its edge is only a sliver. In a real crown its leaves point every way, so there is no such sliver: fold it away.
      if(aK.y<4.5||aK.y>5.5){ vec3 to=uEye-(instanceMatrix*vec4(p,1.0)).xyz; face=smoothstep(0.05,0.3,abs(dot(normalize(mat3(instanceMatrix)*normal),normalize(to)))); }
    #endif
    return (p+corner*aK.z*(0.72+0.56*b)*face)*show; }`;
const MATT = '#include <lights_physical_fragment>\nmaterial.specularColor=vec3(0.0); material.specularF90=0.0;';
/** Light that finds its way through a crown, so its shaded side is dark green and not black. */
const THROUGH = '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(0.13,0.135,0.12);';
const patch = (s, span, lit) => {
  Object.assign(s.uniforms, eye, { uSpan: { value: span } });
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${lit ? '#define LEAF_LIT\n' : ''}${PLACE}`).replace('#include <uv_vertex>', `#include <uv_vertex>\nvec2 tq=vec2(mod(aK.y,${COLS}.0),floor(aK.y/${COLS}.0)); vMapUv=(tq+vec2(uv.x,1.0-uv.y))/vec2(${COLS}.0,${ROWS}.0);`).replace('#include <begin_vertex>', 'vec3 transformed=spray(position);');
  if (lit) { s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(vec3(mid.x,mid.y*0.75+0.62,mid.z)+normal*0.35);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAo;').replace('#include <normal_fragment_begin>', 'float faceDirection=1.0; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=vAo*3.1;').replace('#include <lights_physical_fragment>', MATT).replace('#include <lights_fragment_end>', THROUGH); }
};
let leaves = null; const leafMap = () => leaves || (leaves = foliage());
function leafMats(span, cut) {
  const lit = new THREE.MeshStandardMaterial({ map: leafMap(), alphaTest: cut, side: THREE.DoubleSide, roughness: 0.9, metalness: 0, envMapIntensity: 1 }); lit.onBeforeCompile = (s) => patch(s, span, true); lit.customProgramCacheKey = () => 'spray'; const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafMap(), alphaTest: cut, side: THREE.DoubleSide }); depth.onBeforeCompile = (s) => patch(s, span, false); depth.customProgramCacheKey = () => 'sprayD'; return [lit, depth];
}
/** n sprays spread through a unit ball, more of them near its skin; each is a square turned at random. */
function crown(n, size, seed) {
  const r = rng(seed); const P = []; const N = []; const U = []; const C = []; const D = []; const I = []; const q = new THREE.Quaternion(); const v = new THREE.Vector3(); const c = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n; const a = i * 2.39996 + r(); const h = Math.sqrt(1 - y * y); const k = i % 4 === 3 ? 0.35 + 0.35 * r() : 0.74 + 0.26 * r(); c.set(Math.cos(a) * h * k, y * k, Math.sin(a) * h * k); const up = c.clone().add(v.set((r() - 0.5) * 0.9, 0.3 + (r() - 0.5) * 0.9, (r() - 0.5) * 0.9)).normalize(); const side = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).cross(up).normalize(); q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, up, side.clone().cross(up))); const nn = v.set(0, 0, 1).applyQuaternion(q).clone(); if (nn.dot(c) < 0) nn.negate(); const b = P.length / 3; const s = size * (0.8 + 0.4 * r()); for (const [px, py] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { v.set(px * s * 0.5, py * s * 0.5, 0).applyQuaternion(q); P.push(v.x, v.y, v.z); N.push(nn.x, nn.y, nn.z); U.push(px * 0.49 + 0.5, py * 0.49 + 0.5); C.push(c.x, c.y, c.z); D.push(i + 1); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.BufferGeometry(); for (const [k, a, m] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['mid', C, 3], ['card', D, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, m)); g.setIndex(I); return g;
}
/** How large the sprays of a crown must be to close it: they grow with its skin, so a tall narrow crown is as full as a round one. */
const fill = (w, h) => THREE.MathUtils.clamp(Math.sqrt(12.566 * ((2 * (w * h) ** 1.6 + (w * w) ** 1.6) / 3) ** 0.625) / 8.7, 0.62, 1.7);
/** A stem with forks reaching into the crown, 1 unit tall. */
function stem(forks, seg) {
  const r = rng('stem'); const P = []; const N = []; const I = []; const limb = (a, b, r0, r1) => { const A = new THREE.Vector3(...a); const B = new THREE.Vector3(...b); const d = B.clone().sub(A).normalize(); const u = new THREE.Vector3(0, 0, 1).cross(d).normalize(); if (u.lengthSq() < 0.1) u.set(1, 0, 0); const w = d.clone().cross(u); const o = P.length / 3; for (const [c, q] of [[A, r0], [B, r1]]) for (let i = 0; i < seg; i++) { const t = (i / seg) * TAU; const n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t)); P.push(c.x + n.x * q, c.y + n.y * q, c.z + n.z * q); N.push(n.x, n.y, n.z); } for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; I.push(o + i, o + j, o + seg + i, o + seg + i, o + j, o + seg + j); } };
  if (!forks) limb([0, 0, 0], [0.02, 0.8, 0.01], 0.05, 0.024); else { limb([0, 0, 0], [0.03, 0.26, 0.01], 0.058, 0.04); limb([0.03, 0.26, 0.01], [-0.02, 0.5, 0.03], 0.04, 0.03); for (let i = 0; i < forks; i++) { const a = (i / forks) * TAU + r(); const y0 = 0.3 + 0.2 * (i / forks); const l = 0.2 + r() * 0.16; const m = [Math.cos(a) * l * 0.5, y0 + 0.16, Math.sin(a) * l * 0.5]; limb([0, y0, 0.02], m, 0.024, 0.016); limb(m, [Math.cos(a + 0.3) * l, y0 + 0.36 + r() * 0.1, Math.sin(a + 0.3) * l], 0.016, 0.006); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
}

/**
 * Plants as instances. Each is [x, y, z, size, kind, seed 0–1]. Near the camera a crown is drawn
 * with many small sprays and a forked stem, further out with fewer and larger ones. Returns a group
 * with `userData.tick(camera, time)`, which answers true when what throws a shadow has changed.
 */
export function vegetation(m, list, { cell = 260 } = {}) {
  const g = new THREE.Group(); const dark = m.soil < 1; const r = rng('veg');
  /* Pictures of each plant, by distance; a tree right beside the camera has a fourth, with leaves of their real size: [sprays, spray size, from, to, how much of a leaf's edge is cut]. */
  const TIER = { tree: [[22, 2.4, 160, 1e9, 0.24], [64, 1.5, 62, 160, 0.32], [215, 1, 27, 62, 0.42], [430, 0.64, -1, 27, 0.42]], low: [[7, 2, 105, 1e9, 0.24], [18, 1.3, 38, 105, 0.32], [44, 0.9, -1, 38, 0.42]] };
  const make = {}; for (const k of ['tree', 'low']) make[k] = TIER[k].map(([n, size, from, to, cut], i) => ({ geo: crown(n, size, `${k}${i}`), mat: leafMats(new THREE.Vector2(from, to), cut), reach: i ? to + 16 : 0 }));
  const bark = new THREE.MeshStandardMaterial({ color: colorOf('trunk'), roughness: 1 }); const forked = stem(5, 7); const plain = stem(0, 4);
  // Each plant is worked out once, then goes into a wide block for the far picture and a small one for the near.
  const M = new THREE.Matrix4(); const Q = new THREE.Quaternion(); const E = new THREE.Euler(); const S = new THREE.Vector3(); const T = new THREE.Vector3(); const col = new THREE.Color(); const wide = new Map(); const tight = new Map(); const near = [];
  const file = (map, key, q) => { if (!map.has(key)) map.set(key, []); map.get(key).push(q); };
  for (const [x, y, z, s, kind, u] of list) {
    const [w, h, b, tp, tile, size, gap, hue, sat, lit, lean] = KIND[kind]; const type = LOW.has(kind) ? 'low' : 'tree'; const a = r(); const c = r(); const k = 0.84 + 0.32 * a; const q = { p: [x, y, z], s: [w * (0.8 + 0.4 * c), h * k, b, tp + (c - 0.5) * 0.16], k: [u, tile, size * (type === 'tree' ? fill(w, h) : 1), gap * (0.5 + a)] };
    q.m = M.compose(T.set(x, y, z), Q.setFromEuler(E.set((r() - 0.5) * lean * 2, u * TAU, (r() - 0.5) * lean * 2)), S.setScalar(s)).toArray(); if (type === 'tree') q.t = M.compose(T, Q, S.set(s * (0.7 + 0.32 * w), s * (b + h * 1.7), s * (0.7 + 0.32 * w))).toArray();
    q.c = col.copy(hsl(hue + (c - 0.5) * 26 + (r() - 0.5) * 8, sat * (0.75 + 0.5 * r()), lit * (0.78 + 0.5 * a))).multiplyScalar(dark ? 0.95 : 1.2).toArray(); const out = Math.max(Math.abs(x), Math.abs(z + 100)) > 560 ? 2.5 : 1; file(wide, `${type}|${out}|${Math.floor(x / (cell * out))}|${Math.floor(z / (cell * out))}`, q); file(tight, `${type}|${Math.floor(x / 56)}|${Math.floor(z / 56)}`, q);
  }
  const block = (L, src, mat, trunk, reach) => {
    const n = L.length; const A = (k, d) => new THREE.InstancedBufferAttribute(Float32Array.from(L.flatMap((q) => q[k])), d); const box = new THREE.Box3(); L.forEach((q) => box.expandByPoint(T.fromArray(q.p))); const bound = new THREE.Sphere(box.getCenter(new THREE.Vector3()), box.getSize(T).length() / 2 + 10); box.expandByScalar(4);
    for (const [geo, mm, mtx, leafy] of [[src, mat, A('m', 16), true], ...(trunk ? [[trunk, [bark], A('t', 16), false]] : [])]) { const q = new THREE.BufferGeometry(); for (const k of Object.keys(geo.attributes)) q.setAttribute(k, geo.attributes[k]); q.setIndex(geo.index); if (leafy) { q.setAttribute('aS', A('s', 4)); q.setAttribute('aK', A('k', 4)); } q.boundingSphere = bound; const o = new THREE.InstancedMesh(q, mm[0], 0); o.instanceMatrix = mtx; o.count = reach ? 0 : n; if (leafy) { o.instanceColor = A('c', 3); o.customDepthMaterial = mm[1]; } o.boundingSphere = bound; o.castShadow = leafy || !!reach; o.receiveShadow = true; o.matrixAutoUpdate = false; o.userData.leaf = leafy; if (reach) { o.visible = false; near.push([o, box, reach, n]); } g.add(o); }
  };
  for (const [map, tiers] of [[wide, [0]], [tight, [1, 2, 3]]]) for (const [k, L] of map) { const t = k.split('|')[0]; for (const i of tiers) { if (!make[t][i]) continue; const q = make[t][i]; block(L, q.geo, q.mat, t === 'tree' && (i ? i === 2 && forked : plain), q.reach); } }
  const p = new THREE.Vector3(); const last = new THREE.Vector3(1e6, 0, 0);
  g.userData.tick = (camera, time) => { p.setFromMatrixPosition(camera.matrixWorld); eye.uEye.value.copy(p); eye.uT.value = time; let some = false; for (const [o, box, R, n] of near) { const v = box.distanceToPoint(p) < R; if (o.visible !== v) { o.visible = v; o.count = v ? n : 0; } some = some || v; } if (some && last.distanceTo(p) > 9) { last.copy(p); return true; } return false; };
  // Nothing here ever moves, so its thousands of blocks are placed once and not looked at again each frame.
  g.userData.leaves = true; let set = false; const place = g.updateMatrixWorld; g.updateMatrixWorld = function once(force) { if (set) return; place.call(g, force); set = true; };
  g.userData.count = list.length; return g;
}

/* ── Grass at the feet ──────────────────────────────────────────────────── */
/** Tufts that follow the camera's target. They keep to fixed places in the world and stand only where the map lets things grow. */
export function tufts(m, map, y = -0.1, n = 13000, L = 124) {
  const r = rng('tuft'); const P = []; const U = []; const I = []; for (const a of [0.2, 1.3, 2.4]) { const b = P.length / 3; for (const [s, t] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { P.push(Math.cos(a) * s, t, Math.sin(a) * s); U.push((1 + 0.02 + (s + 0.5) * 0.96) / COLS, (1 + 0.99 - t * 0.97) / ROWS); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.setAttribute('at', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, () => r()), 4)); g.instanceCount = n;
  const ink = (c) => { const q = colorOf(c, m.soil < 1 ? 1 : 1.2); return new THREE.Vector3(q.r, q.g, q.b); }; const near = { value: new THREE.Vector3(1e6, 0, 0) }; const mat = new THREE.MeshStandardMaterial({ map: leafMap(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1, metalness: 0, envMapIntensity: 0.5 });
  mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uNearP: near, uMask: { value: map.mask }, uBox: { value: map.box }, uA: { value: ink('hay') }, uB: { value: ink('weed') }, uC: { value: ink('scrub') } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 at; uniform vec3 uNearP; uniform sampler2D uMask; uniform vec4 uBox; uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; varying vec3 vInk; float qn(vec2 p){ return 0.5+0.25*sin(p.x*0.21+sin(p.y*0.13)*2.0)+0.25*sin(p.y*0.27+sin(p.x*0.17+1.0)*2.0); }`)
      .replace('#include <begin_vertex>', `vec2 w=mod(at.xy*${L}.0-uNearP.xz+${L / 2}.0,${L}.0)-${L / 2}.0+uNearP.xz; vec2 q=(w-uBox.xy)/uBox.zw; vec4 mk=texture2D(uMask,q); float ok=step(0.0,min(min(q.x,q.y),min(1.0-q.x,1.0-q.y))); float g=mk.g*0.9-mk.r*0.9-mk.b*0.5-mk.a+(qn(w)-0.5)*0.7; float fade=1.0-smoothstep(${(L * 0.3).toFixed(1)},${(L * 0.49).toFixed(1)},distance(w,uNearP.xz)); float s=smoothstep(0.24,0.6,g+at.z*0.22)*smoothstep(0.12,0.34,mk.g)*fade*ok*(0.3+0.9*at.w*at.w); float an=at.z*6.283; vec3 b=vec3(position.x*cos(an)-position.z*sin(an),position.y,position.x*sin(an)+position.z*cos(an)); vec3 transformed=vec3(b.x*0.62*s+w.x,b.y*0.6*s*(0.7+0.6*at.z)+${y.toFixed(2)},b.z*0.62*s+w.y); vInk=mix(mix(uA,uB,smoothstep(0.3,0.75,qn(w*1.7+3.0)*0.6+at.w*0.4)),uC,step(0.83,at.z))*(0.55+0.75*position.y);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vInk;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb=vInk*(0.55+0.8*diffuseColor.r);').replace('#include <normal_fragment_begin>', 'float faceDirection=1.0; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;').replace('#include <lights_physical_fragment>', MATT).replace('#include <lights_fragment_end>', THROUGH); };
  mat.customProgramCacheKey = () => 'tuft'; const o = new THREE.Mesh(g, mat); o.frustumCulled = false; o.receiveShadow = true; o.visible = false; o.userData.leaf = true; o.userData.tick = (camera, _, focus) => { const v = focus.d < 170; if (o.visible !== v) o.visible = v; if (v) { const low = 1 - THREE.MathUtils.smoothstep(camera.position.y - focus.p.y, 6, 34); const t = THREE.MathUtils.lerp(1, Math.min(1, 40 / focus.d), low); near.value.lerpVectors(camera.position, focus.p, t); } return false; }; return o;
}
