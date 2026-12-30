// What surfaces look like close up. Nothing is downloaded: each surface (profiled
// sheet, welded plate, formwork concrete, brick, crushed stone …) is worked out
// here once as a small height field and packed into one texture array:
//   r, g  surface slope     b  lighter / darker     a  where rust and dirt start
// All machines share the array and one shader, so detail costs no extra draw calls.
import * as THREE from 'three';
import { IR, infrared } from './materials';

const N = 512;
/** Layer order. `t` is how many metres one tile covers (along u, v); `bump`, `tone` how strong it reads. */
export const LAYERS = {
  paint: { i: 0, t: [2.4, 2.4], bump: 0.35, tone: 0.55 }, steel: { i: 1, t: [1.2, 1.2], bump: 0.25, tone: 0.8 }, plate: { i: 2, t: [7.2, 4.8], bump: 0.8, tone: 0.95 }, corr: { i: 3, t: [1, 4], bump: 1.25, tone: 0.9 },
  jacket: { i: 4, t: [3, 3], bump: 0.7, tone: 0.8 }, conc: { i: 5, t: [4.8, 4.8], bump: 0.7, tone: 1 }, panel: { i: 6, t: [2, 2], bump: 0.8, tone: 0.8 }, brick: { i: 7, t: [1, 1], bump: 1.2, tone: 1.1 },
  gran: { i: 8, t: [2.6, 2.6], bump: 1.7, tone: 1.3 }, asph: { i: 9, t: [5, 5], bump: 0.5, tone: 1 }, tread: { i: 10, t: [0.5, 0.5], bump: 0.9, tone: 0.8 }, soil: { i: 11, t: [9, 9], bump: 1.1, tone: 1.2 },
  slip: { i: 12, t: [6, 6], bump: 0.6, tone: 1 }, plaster: { i: 13, t: [5, 5], bump: 0.35, tone: 0.8 }, slab: { i: 14, t: [12, 12], bump: 0.6, tone: 1.1 }, noise: { i: 15, t: [1, 1], bump: 0, tone: 0 }, rain: { i: 16, t: [12, 24], bump: 0, tone: 0 },
};
const COUNT = 17;
/**
 * How a layer is kept from repeating. Loose surfaces (soil, stone, paint) slide to a new place every couple of
 * metres and blend. Built ones (boards, sheets, slabs) take each piece from a random place in the tile instead:
 *   [pieces per tile along u, v]  and  [steps a piece may move by along u, v; 0 = any distance].
 */
const PIECES = { plate: [0, 2, 0, 2], corr: [1, 1, 4, 1], jacket: [0, 3, 0, 3], conc: [4, 2, 4, 2], panel: [1, 1, 1, 1], brick: [0, 10, 4, 5], tread: [0, 0, 1, 1], slab: [3, 2, 3, 2] };
const SNAP = { slip: [0, 5] };

let shared = null;
/** The texture array, built on first use and kept for the life of the page. */
export function detailTexture() {
  if (shared) return shared;
  let seed = 20261224; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const lat = (p) => Float32Array.from({ length: p * p }, rnd);
  /** Tileable value noise with `oct` octaves, first one `p` cells wide (px, py may differ for streaks). */
  const fbm = (px, py, oct, gain = 0.5) => {
    const out = new Float32Array(N * N); let amp = 1; let sum = 0;
    for (let o = 0; o < oct; o++) {
      const ax = px << o; const ay = py << o; if (ax > N / 2 || ay > N / 2) break; const g = lat(Math.max(ax, ay)); const W = Math.max(ax, ay); sum += amp;
      const X = new Uint16Array(N * 2); const F = new Float32Array(N); for (let x = 0; x < N; x++) { const q = (x / N) * ax; const i = Math.floor(q); const f = q - i; X[x * 2] = i % ax; X[x * 2 + 1] = (i + 1) % ax; F[x] = f * f * (3 - 2 * f); }
      for (let y = 0; y < N; y++) { const q = (y / N) * ay; const j = Math.floor(q); const f0 = q - j; const f = f0 * f0 * (3 - 2 * f0); const r0 = (j % ay) * W; const r1 = ((j + 1) % ay) * W; const row = y * N; for (let x = 0; x < N; x++) { const a = X[x * 2]; const b = X[x * 2 + 1]; const k = F[x]; const t = g[r0 + a] + (g[r0 + b] - g[r0 + a]) * k; const u = g[r1 + a] + (g[r1 + b] - g[r1 + a]) * k; out[row + x] += amp * (t + (u - t) * f); } }
      amp *= gain;
    }
    for (let i = 0; i < out.length; i++) out[i] /= sum; return out;
  };
  /** Distance to the nearest and second nearest of c×c scattered points: stones, aggregate, cracks. */
  const cells = (c) => {
    const px = lat(c); const py = lat(c); const tone = lat(c); const d1 = new Float32Array(N * N); const d2 = new Float32Array(N * N); const id = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (x / N) * c; const v = (y / N) * c; const i = Math.floor(u); const j = Math.floor(v); let a = 9; let b = 9; let t = 0; for (let m = -1; m <= 1; m++) for (let n = -1; n <= 1; n++) { const k = ((j + m + c) % c) * c + ((i + n + c) % c); const dx = i + n + px[k] - u; const dy = j + m + py[k] - v; const d = dx * dx + dy * dy; if (d < a) { b = a; a = d; t = tone[k]; } else if (d < b) b = d; } const q = y * N + x; d1[q] = Math.sqrt(a); d2[q] = Math.sqrt(b); id[q] = t; }
    return { d1, d2, id };
  };
  const soft = fbm(4, 4, 6); const mid = fbm(12, 12, 5); const fine = fbm(48, 48, 3, 0.7); const grain = fbm(128, 128, 2, 0.8); const vert = fbm(40, 2, 3); const hori = fbm(2, 64, 3); const blot = fbm(3, 3, 5, 0.6); const stone = cells(26); const agg = cells(64); const crack = cells(5); const lump = cells(12);
  const data = new Uint8Array(N * N * 4 * COUNT); const h = new Float32Array(N * N); const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  /** 1 on a line at a multiple of `p` (tile units 0–1), falling to 0 over w. */
  const line = (x, p, w) => { const m = Math.abs(x / p - Math.round(x / p)) * p; return 1 - sm(0, w, m); };
  const dot = (x, y, r) => 1 - sm(r * 0.7, r, Math.hypot(x, y)); const wrap = (x, p) => x - Math.round(x / p) * p;

  const make = {
    paint: (u, v, i) => [mid[i] * 0.25 + grain[i] * 0.12, 0.5 + (soft[i] - 0.5) * 0.34 + (fine[i] - 0.5) * 0.12, mid[i] * 0.6 + blot[i] * 0.4],
    steel: (u, v, i) => [hori[i] * 0.16 + grain[i] * 0.05, 0.5 + (hori[i] - 0.5) * 0.42 + (soft[i] - 0.5) * 0.25, mid[i] * 0.5 + blot[i] * 0.5],
    // Rolled plate, 2.4 m courses: a girth weld on every course, long seams staggered.
    plate: (u, v, i) => { const c = Math.floor(v * 2); const w = Math.max(line(v, 0.5, 0.0055), line(u + c * 0.37, 1, 0.004) * (v % 0.5 > 0.004 ? 1 : 0)); return [w * (1.1 + 0.6 * Math.sin((line(v, 0.5, 0.0055) > 0.1 ? u : v) * 900)) + blot[i] * 1.6 + mid[i] * 0.28, 0.5 + (blot[i] - 0.5) * 0.5 + (mid[i] - 0.5) * 0.3 - w * 0.12 - (line(v, 0.5, 0.02)) * 0.05, Math.min(1, mid[i] * 0.5 + blot[i] * 0.55 + w * 0.3)]; },
    // Trapezoidal sheet: ribs run up the wall at 250 mm, screws in rows, a lap every 4 m.
    corr: (u, v, i) => { const p = (u * 4) % 1; const r = sm(0.08, 0.2, p) * (1 - sm(0.42, 0.54, p)); const lap = line(v, 1, 0.004); const scr = r > 0.9 ? dot(wrap(p - 0.31, 1) * 0.25, wrap(v - 0.25, 0.5) * 4, 0.012) : 0; return [r * 3.2 + lap * 1.5 + scr * 2 + soft[i] * 0.5, 0.5 + (soft[i] - 0.5) * 0.3 + r * 0.05 - (1 - r) * 0.04 - lap * 0.22 - scr * 0.25 + (vert[i] - 0.5) * 0.22, Math.min(1, mid[i] * 0.55 + vert[i] * 0.35 + lap * 0.4 + scr * 0.4)]; },
    // Insulation jacket: swaged sheet every metre, riveted laps, small dents.
    jacket: (u, v, i) => { const s = line(v, 1 / 3, 0.007); const l = line(u, 1, 0.004); const riv = l > 0 || Math.abs(wrap(u, 1)) < 0.012 ? dot(wrap(u - 0.008, 1) * 3, wrap(v, 1 / 24) * 3, 0.012) : 0; return [s * 1.2 + l * 0.9 + riv + soft[i] * 1.9, 0.5 + (soft[i] - 0.5) * 0.22 + (vert[i] - 0.5) * 0.26 - (s + l) * 0.12, mid[i] * 0.5 + vert[i] * 0.4 + s * 0.2]; },
    // Shuttered concrete: 1.2 × 2.4 m boards, tie holes, blow holes, damp stains.
    conc: (u, v, i) => { const j = Math.max(line(u, 0.25, 0.0022), line(v, 0.5, 0.0022)); const tie = dot(wrap(u - 0.125, 0.25), wrap(v - 0.125, 0.25), 0.0052); const pore = fine[i] > 0.71 ? (fine[i] - 0.71) * 6 : 0; const board = ((Math.floor(u * 4) * 7 + Math.floor(v * 2) * 13) % 5) / 5; return [-j * 0.9 - tie * 2.2 - pore * 1.1 + mid[i] * 0.4 + grain[i] * 0.2, 0.5 + (board - 0.4) * 0.09 + (soft[i] - 0.5) * 0.24 + (vert[i] - 0.5) * 0.07 + (grain[i] - 0.5) * 0.16 - j * 0.12 - tie * 0.3 - pore * 0.12, Math.min(1, vert[i] * 0.25 + soft[i] * 0.75 + j * 0.2)]; },
    // Bolted casing plates.
    panel: (u, v, i) => { const e = Math.max(line(u, 1, 0.012), line(v, 1, 0.012)); const gap = Math.max(line(u, 1, 0.0025), line(v, 1, 0.0025)); const nearU = Math.abs(wrap(u, 1)) < 0.034; const nearV = Math.abs(wrap(v, 1)) < 0.034; const b = Math.max(nearU ? dot((Math.abs(wrap(u, 1)) - 0.024) * 2, wrap(v - 0.05, 0.1) * 2, 0.013) : 0, nearV ? dot((Math.abs(wrap(v, 1)) - 0.024) * 2, wrap(u - 0.05, 0.1) * 2, 0.013) : 0); return [e * 0.5 - gap * 1.8 + b * 1.6 + soft[i] * 1.2 + grain[i] * 0.05, 0.5 + (soft[i] - 0.5) * 0.3 + (vert[i] - 0.5) * 0.2 - gap * 0.3 - b * 0.08, Math.min(1, mid[i] * 0.55 + vert[i] * 0.3 + gap * 0.5 + b * 0.3)]; },
    brick: (u, v, i) => { const r = Math.floor(v * 10); const x = u * 4 + (r % 2) * 0.5; const j = Math.max(line(x, 1, 0.035), line(v * 10, 1, 0.07)); const t = ((Math.floor(x) * 31 + r * 17) % 7) / 7; return [-j * 1.8 + mid[i] * 0.8 + grain[i] * 0.3, 0.42 + t * 0.2 + (mid[i] - 0.5) * 0.4 - j * 0.24, mid[i]]; },
// Broken stone: a few lumps and many smaller pieces lying in their own fines, no two sizes in a row.
    gran: (u, v, i) => { const dome = (d, q) => Math.sqrt(Math.max(0, 1 - (d / q) ** 2)); const own = (id, k) => (id * k) % 1; const a = lump.id[i] > 0.62 ? dome(lump.d1[i] + (mid[i] - 0.5) * 0.3, 0.26 + 0.24 * own(lump.id[i], 37)) : 0; const b = stone.id[i] > 0.3 ? dome(stone.d1[i] + (fine[i] - 0.5) * 0.3, 0.26 + 0.3 * own(stone.id[i], 53)) : 0; const c = dome(agg.d1[i], 0.3 + 0.4 * own(agg.id[i], 19)); const A = a > 0 ? 1.2 + a * 3.6 : 0; const B = b > 0 ? 0.8 + b * 2.2 : 0; const C = c * 1.3; const h = Math.max(A, B, C); const id = h === A && A ? lump.id[i] : h === B && B ? stone.id[i] : agg.id[i]; return [h + mid[i] * 1.6, 0.34 + Math.min(1, h * 0.4) * 0.12 + own(id, 71) * 0.15 + (soft[i] - 0.5) * 0.22 + (fine[i] - 0.5) * 0.12, 0.2]; },
    asph: (u, v, i) => { const e = crack.d2[i] - crack.d1[i]; const cr = (1 - sm(0, 0.016, e + (mid[i] - 0.5) * 0.05)) * sm(0.5, 0.62, blot[i]); return [(1 - agg.d1[i]) * 0.55 - cr * 1.4, 0.44 + agg.id[i] * 0.1 + (soft[i] - 0.5) * 0.36 + (hori[i] - 0.5) * 0.12 - cr * 0.28, soft[i]]; },
    tread: (u, v, i) => { const a = (Math.floor(u * 8) + Math.floor(v * 8)) % 2; const x = wrap(u - 0.0625, 0.125); const y = wrap(v - 0.0625, 0.125); const [p, q] = a ? [x + y, x - y] : [x - y, x + y]; const l = (1 - sm(0.012, 0.02, Math.abs(p))) * (1 - sm(0.06, 0.075, Math.abs(q))); return [l * 1.4 + mid[i] * 0.2, 0.46 + l * 0.12 + (soft[i] - 0.5) * 0.35, mid[i]]; },
    soil: (u, v, i) => { const peb = agg.id[i] > 0.72 ? 1 - sm(0.12, 0.4, agg.d1[i]) : 0; return [peb * 1.2 + mid[i] * 2.4 + grain[i] * 0.6, 0.42 + peb * 0.16 + (soft[i] - 0.5) * 0.55 + (fine[i] - 0.5) * 0.35, blot[i]]; },
    // Slip-formed concrete: lift lines and pores, with only a trace of vertical drag (more of it reads as wood). Bands and rain runs are added by the shader.
    slip: (u, v, i) => { const l = line(v, 0.2, 0.0035); const f = line(v + 0.013, 0.05, 0.0016); return [l * 0.7 + f * 0.25 + vert[i] * 0.16 + mid[i] * 0.55 + grain[i] * 0.3 + (fine[i] > 0.7 ? -(fine[i] - 0.7) * 6 : 0), 0.5 + (vert[i] - 0.5) * 0.07 + (soft[i] - 0.5) * 0.1 + (mid[i] - 0.5) * 0.13 + (grain[i] - 0.5) * 0.14 - l * 0.1 + (((Math.floor(v * 5) * 7) % 5) / 5 - 0.4) * 0.06, Math.min(1, vert[i] * 0.35 + soft[i] * 0.65)]; },
    plaster: (u, v, i) => [grain[i] * 0.35 + mid[i] * 0.4, 0.5 + (vert[i] - 0.5) * 0.06 + (soft[i] - 0.5) * 0.13 + (mid[i] - 0.5) * 0.12, vert[i] * 0.4 + soft[i] * 0.6],
    // Yard slab: 4 × 6 m bays, sealed joints, tyre lines and oil spots.
    slab: (u, v, i) => { const j = Math.max(line(u, 1 / 3, 0.0018), line(v, 0.5, 0.0018)); const bay = ((Math.floor(u * 3) * 5 + Math.floor(v * 2) * 11) % 7) / 7; const e = crack.d2[i] - crack.d1[i]; const cr = (1 - sm(0, 0.008, e + (mid[i] - 0.5) * 0.04)) * sm(0.52, 0.6, soft[i]); return [-j * 1.2 - cr * 0.8 + grain[i] * 0.4 + mid[i] * 0.4, 0.5 + (bay - 0.45) * 0.09 + (soft[i] - 0.5) * 0.36 + (hori[i] - 0.5) * 0.14 - j * 0.24 - cr * 0.2 - sm(0.66, 0.78, blot[i]) * 0.16, soft[i]]; },
  };
  /** Rain on a wall, 12 m wide and 24 m tall: r dark runs, each from its own starting point, thinner and paler as it goes down; g runs white with lime; b broad falls, metres wide. */
  const rain = (at) => {
    const wide = fbm(8, 2, 4, 0.6); const runs = [[20, 0], [44, 1]].map(([n, k]) => ({ n, k, c: Array.from({ length: n }, (_, i) => ({ len: 2 + Math.floor(rnd() * 3), at: rnd(), on: i > 0 && i < n - 1 && rnd() > 0.5, lime: rnd() > 0.86 })) }));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x; let dark = 0; let lime = 0;
      for (const { n, k, c } of runs) { const u = (x / N) * n + (soft[i] - 0.5) * 0.7; const j = Math.min(n - 1, Math.max(0, Math.floor(u))); const q = c[j]; if (!q.on) continue; const t = ((y / N) * q.len + q.at) % 1; const w = 0.1 + 0.36 * t; const a = t * Math.sqrt(t) * (1 - sm(0.9, 1, t)) * (1 - sm(w * 0.45, w, Math.abs(u - j - 0.5))); if (q.lime) lime += a * 0.42; else dark += a * (k ? 0.66 : 0.78); }
      data[at + i * 4] = Math.min(1, dark) * 255; data[at + i * 4 + 1] = Math.min(1, lime) * 255; data[at + i * 4 + 2] = wide[i] * 255; data[at + i * 4 + 3] = 255;
    }
  };
  for (const [name, L] of Object.entries(LAYERS)) {
    const at = L.i * N * N * 4; if (name === 'rain') { rain(at); continue; }
    if (name === 'noise') { for (let i = 0; i < N * N; i++) { data[at + i * 4] = soft[i] * 255; data[at + i * 4 + 1] = mid[i] * 255; data[at + i * 4 + 2] = vert[i] * 255; data[at + i * 4 + 3] = blot[i] * 255; } continue; }
    const f = make[name]; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; const r = f(x / N, y / N, i); h[i] = r[0]; data[at + i * 4 + 2] = Math.min(255, Math.max(0, r[1] * 255)); data[at + i * 4 + 3] = Math.min(255, Math.max(0, r[2] * 255)); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; const dx = h[y * N + ((x + N - 1) % N)] - h[y * N + ((x + 1) % N)]; const dy = h[((y + N - 1) % N) * N + x] - h[((y + 1) % N) * N + x]; const l = 1 / Math.sqrt(dx * dx + dy * dy + 1); data[at + i * 4] = (dx * l * 0.5 + 0.5) * 255; data[at + i * 4 + 1] = (dy * l * 0.5 + 0.5) * 255; }
  }
  const tex = new THREE.DataArrayTexture(data, N, N, COUNT); tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType; tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8; tex.needsUpdate = true;
  shared = tex; return tex;
}

const list = Object.values(LAYERS); const f1 = (x) => x.toFixed(4);
const TABLES = `const vec2 dT[${COUNT}]=vec2[${COUNT}](${list.map((l) => `vec2(${f1(1 / l.t[0])},${f1(1 / l.t[1])})`).join(',')});
const vec2 dK[${COUNT}]=vec2[${COUNT}](${list.map((l) => `vec2(${f1(l.bump)},${f1(l.tone)})`).join(',')});
const vec4 dP[${COUNT}]=vec4[${COUNT}](${Object.keys(LAYERS).map((k) => `vec4(${(PIECES[k] || [-1, -1, ...(SNAP[k] || [0, 0])]).map(f1).join(',')})`).join(',')});`;
/** Noise that never repeats, and texture reads that never line up. */
const NOISE = `
float hN(vec2 p){ uvec2 q=uvec2(ivec2(p))*uvec2(1597334673u,3812015801u); uint n=(q.x^q.y)*1597334673u; n^=n>>15; n*=2246822519u; return float(n>>8)*(1.0/16777215.0); }
float nz(vec2 p){ vec2 i=floor(p); vec2 f=p-i; f=f*f*(3.0-2.0*f); return mix(mix(hN(i),hN(i+vec2(1,0)),f.x),mix(hN(i+vec2(0,1)),hN(i+vec2(1,1)),f.x),f.y); }
vec2 snap(vec2 h, vec2 s){ return vec2(s.x>0.5?floor(h.x*s.x)/s.x:h.x,s.y>0.5?floor(h.y*s.y)/s.y:h.y); }
vec4 dFree(sampler2DArray T, float L, vec2 q, vec2 s, vec2 a, vec2 b){ float k=nz(q*0.61+L*7.3)*7.0; float i=floor(k); float f=k-i; vec2 oa=snap(vec2(hN(vec2(i,L)),hN(vec2(i+31.0,L))),s); vec2 ob=snap(vec2(hN(vec2(i+1.0,L)),hN(vec2(i+32.0,L))),s); vec4 A=textureGrad(T,vec3(q+oa,L),a,b); vec4 B=textureGrad(T,vec3(q+ob,L),a,b); return mix(A,B,smoothstep(0.2,0.8,f+(B.b-A.b)*0.3)); }
/** The same for a surface made of pieces. id is this piece's own shade. */
vec4 dPiece(sampler2DArray T, float L, vec2 q, vec4 p, vec2 a, vec2 b, out float id){ vec2 c=floor(q*p.xy); vec2 h=vec2(hN(c+L*17.0),hN(c*vec2(3.0,5.0)+L*29.0+7.0)); id=hN(c*vec2(7.0,3.0)+L*11.0+3.0); return textureGrad(T,vec3(q+snap(h,p.zw),L),a,b); }
vec4 dRead(sampler2DArray T, int l, vec2 q, out float id){ vec2 a=dFdx(q); vec2 b=dFdy(q); vec4 p=dP[l]; id=0.5; if(p.x<0.0) return dFree(T,float(l),q,p.zw,a,b); return dPiece(T,float(l),q,p,a,b,id); }`;

/* Open ground. The site map (land.js) says where things are; the shader decides what they look like down to a hand's breadth:
   map r = driven on, g = how much grows, b = cement and limestone dust, a = coal. uTone is the colour of made ground. */
const LAND_HEAD = 'uniform sampler2D uMask; uniform sampler2D uTone; uniform vec4 uBox; uniform vec3 uCol[9]; uniform float uPlain;';
const LAND_BODY = `{
      vec4 n1=texture(uDet,vec3(mat2(0.8,0.6,-0.6,0.8)*dW*0.071+vec2(dw2,dw1)*0.9,15.0)); vec4 n2=dFree(uDet,15.0,dW*0.39,vec2(0.0),dFdx(dW)*0.39,dFdy(dW)*0.39); vec2 wv=vec2(n1.r-0.5,n1.g-0.5)*9.0+vec2(dB.r-0.5,dB.g-0.5)*9.0;
      vec2 lq=(vWp.xz+wv-uBox.xy)/uBox.zw; vec2 le=smoothstep(vec2(0.0),vec2(0.02),lq)*smoothstep(vec2(0.0),vec2(0.02),1.0-lq); float li=le.x*le.y; vec4 mk=mix(vec4(0.0,uPlain,0.0,0.0),texture(uMask,lq),li); vec4 tn=texture(uTone,lq)*li;
      float d1=(n1.r-0.5); float d2=(n1.g-0.5); float d3=(n2.r-0.5); float d4=(n2.g-0.5); float far=smoothstep(0.25,1.1,max(fwidth(vWp.x),fwidth(vWp.z)));
      float grain=1.0+(dX.b-0.5)*0.9*(1.0-far*0.6)+d4*0.5; vec3 c=vTn.rgb*vTn.rgb*(0.8+0.4*dG.r)*grain; c=c*(1.0-tn.a)+tn.rgb*(0.78+0.44*dB.r)*grain;
      // Dry grass over earth: thick in hollows, thin on rises, cut to nothing where nothing grows.
      float gr=smoothstep(0.34,0.66,mk.g*0.62+dB.g*0.34+d1*0.5+d3*0.42+(dG.r-0.5)*0.5); vec3 gc=mix(uCol[0],uCol[1],smoothstep(0.3,0.62,dB.a+d2*0.7)); gc=mix(gc,uCol[2],smoothstep(0.5,0.72,dG.r*0.6+dB.b*0.4+d3*0.4)*0.8); gc*=0.62+0.76*smoothstep(0.2,0.8,n2.b*0.55+dX.b*0.45); c=mix(c,gc,gr*0.82);
      // Low scrub: dark tufts and cushions, too small or too far to be plants of their own.
      float sh=smoothstep(0.53,0.7,n1.g*0.42+n2.r*0.3+dB.r*0.28+(mk.g-0.55)*0.42); c=mix(c,uCol[3]*(0.6+0.9*n2.g),sh*(0.62+0.2*far)*step(0.02,mk.g));
      // Groves and dark brush too far off to stand as trees of their own.
      float gv=smoothstep(0.5,0.62,nz(dg*0.0085+17.0)*0.5+nz(dg*0.027+4.0)*0.3+n1.g*0.3-0.04)*(1.0-li)*0.72; c=mix(c,uCol[7]*(0.55+0.9*n2.g),gv);
      // Wheel-worn earth, then what blows and spills over it.
      float wr=smoothstep(0.36,0.66,mk.r+d1*0.42+d3*0.34); c=mix(c,mix(c,uCol[4],0.72*(1.0-0.85*tn.a))*(0.86+0.34*dX.b),wr); vec2 rq=vec2(dot(dW,vec2(0.55,0.835)),dot(dW,vec2(-0.835,0.55))+(nz(dW*0.011+5.0)-0.5)*110.0); float rt=smoothstep(0.6,0.9,nz(vec2(rq.x*0.03,rq.y*1.3)))*smoothstep(0.4,0.62,nz(dW*0.043+60.0))*wr; c*=1.0-0.24*rt; wr*=1.0-0.4*far;
      vec2 pa=dFdx(dW)*0.31; vec2 pb=dFdy(dW)*0.31; if(far<0.6){ vec4 pe=dFree(uDet,8.0,dW*0.31,vec2(0.0),pa,pb); float pk=smoothstep(0.5,0.62,pe.b)*smoothstep(0.38,0.72,n1.b*0.5+n2.b*0.5)*(1.0-far/0.6)*(1.0-0.7*gr); c=mix(c,c*1.3+0.012,pk); dX.rg=mix(dX.rg,pe.rg,pk*0.8); }
      float du=smoothstep(0.24,0.78,mk.b+d1*0.6+(dB.r-0.5)*0.55+d3*0.25); c=mix(c,uCol[5]*(0.72+0.5*n1.b)*(0.82+0.36*dX.b),du*0.86); float cl=smoothstep(0.3,0.8,mk.a+d1*0.55+(dB.g-0.5)*0.5+d3*0.3); c=mix(c,uCol[6]*(0.5+1.0*dX.b),cl*0.9);
      dA=c; dR=1.0; dk.x*=0.55+0.6*gr+0.3*sh-0.25*wr; vSf_w=0.12*(1.0-gr); }`;
/* Paved ground: `edge` is metres to the edge, then metres from the centre line (99 where there is no lane). */
const ROAD_HEAD = 'varying vec2 vEd; uniform vec3 uCol[9];';
const ROAD_BODY = `{
      vec4 n1=texture(uDet,vec3(mat2(0.8,0.6,-0.6,0.8)*dW*0.093+vec2(dw2,dw1)*1.1,15.0)); vec4 n2=dFree(uDet,15.0,dW*0.43,vec2(0.0),dFdx(dW)*0.43,dFdy(dW)*0.43); float eb=vEd.x+(n1.g-0.5)*2.4+(n2.r-0.5)*1.5+(dB.r-0.5)*1.6; if(eb<0.35) discard; bool dirt=dL==11;
      // Dust drifts in from the sides and lies between the wheel paths.
      float ln=abs(vEd.y); float wh=vEd.y>50.0?0.0:max(1.0-smoothstep(0.25,0.75,abs(ln-0.95)),1.0-smoothstep(0.25,0.75,abs(ln-2.75))); float side=1.0-smoothstep(0.3,2.6,eb+(n1.r-0.5)*2.0); float drift=smoothstep(0.42,0.75,n1.r*0.45+dB.g*0.35+n2.g*0.3)*(1.0-0.75*wh);
      vec3 du=mix(uCol[4],uCol[5],dirt?0.0:0.6)*(0.8+0.4*dX.b); dA=mix(dA,du,clamp(side*0.85+drift*(dirt?0.2:0.55),0.0,0.92)); dA*=0.8+0.4*smoothstep(0.25,0.75,dB.g*0.6+n1.b*0.4); dA*=1.0-wh*(dirt?-0.1:0.16)*(0.5+n1.g);
      // Oil, rubber and water marks.
      float oil=dirt?0.0:smoothstep(0.7,0.8,n2.r*0.5+n1.g*0.3+dB.a*0.24)*(1.0-side); dA*=1.0-0.5*oil; float wet=dirt?0.0:smoothstep(0.62,0.74,dB.r*0.6+n1.a*0.42); dA*=1.0-0.26*wet; vec2 tq=vec2(dot(dW,vec2(0.8,0.6))+n1.r*7.0,dot(dW,vec2(-0.6,0.8))+(nz(dW*0.012+5.0)-0.5)*90.0); float ty=smoothstep(0.6,0.85,nz(vec2(tq.x*0.035,tq.y*1.15)))*smoothstep(0.42,0.66,nz(dW*0.05+60.0)); dA*=1.0-(dirt?0.0:vEd.y>50.0?0.07:0.13)*ty; dR=mix(dR,0.7,oil*0.6); }`;

/** Site-wide values every surface reads: dust colour and amount, wetness of the light. */
export const weather = { uDet: { value: null }, uDust: { value: 1 }, uDustC: { value: new THREE.Color(1, 1, 1) }, uRust: { value: new THREE.Color(1, 1, 1) }, uBare: { value: new THREE.Color(1, 1, 1) } };

/**
 * Teach a MeshStandardMaterial to read the packed surface attributes.
 *   uvm   position on the surface in metres        tint  colour (square-root coded), a = worn edge
 *   srf   layer, roughness, metalness, how much dust settles on it
 * `grate` cuts real openings when the camera is near; `move` slides the pattern (belts).
 * `land` paints open ground from the site map (land.js); `road` wears a paved surface and breaks its edge.
 */
const SPOTS = 8; const vecs = () => Array.from({ length: SPOTS }, () => new THREE.Vector3(0, -1e4, 0));
/** Thermal view on (1) or off (0), for every surface at once. */
export const infra = { value: 0 };
/** Loss view, 0 to 1: everything grey, the parts that lose money red. Uses the same boxes; the value of a box is then its share, 0 to 1. */
export const losing = { value: 0 };
/** What keeps its colour while the rest is grey: x 0 = losses in red, 1 = the way of one lot. y 1 = mark those pixels for the last step of the picture (grade.js), below zero in the alpha channel. */
export const showing = { value: new THREE.Vector2() };
/** Thermal uniforms of a group of surfaces: the base temperature, and boxes that are hotter. */
export const irGroup = (base = 30) => ({ uIR: infra, uLoss: losing, uShow: showing, uLB: { value: 0 }, uBase: { value: base }, uHC: { value: vecs() }, uHE: { value: vecs().map((v) => v.set(1, 1, 1)) }, uHT: { value: new Float32Array(SPOTS).fill(base) } });
const IR_AIR = irGroup(); const IR_HEAD = `uniform float uIR; uniform float uLoss; uniform vec2 uShow; uniform float uLB; uniform float uBase; uniform vec3 uHC[${SPOTS}]; uniform vec3 uHE[${SPOTS}]; uniform float uHT[${SPOTS}];
      vec3 irPal(float t){ ${IR.slice(1).map((q, i) => { const c = (r) => { const x = infrared(r[0]); return `vec3(${x.r.toFixed(4)},${x.g.toFixed(4)},${x.b.toFixed(4)})`; }; return `if(t<${q[0].toFixed(1)}) return mix(${c(IR[i])},${c(q)},clamp((t-${IR[i][0].toFixed(1)})/${(q[0] - IR[i][0]).toFixed(1)},0.0,1.0));`; }).join(' ')} return vec3(1.0); }`;
/* Weather on walls. Concrete is poured in lifts, each a little different; rain comes down in strands from joints and ledges and leaves dark runs, some pale with lime
   (the `rain` layer, one read); the foot of a wall is damp and splashed. */
const RAIN = `
      if(wall>0.35){ bool pour=dL==5||dL==12||dL==13; float k=(pour?1.0:0.42)*vSf_w*smoothstep(0.35,0.8,wall);
        if(dL==12&&!lie){ float l=floor(vM.y/1.2+0.01); dA*=1.0+((hN(vec2(l,71.0))-0.5)*0.11+(hN(vec2(floor(l/5.0),19.0))-0.5)*0.13)*smoothstep(0.5,0.95,wall); }
        vec2 rs=vec2(1.0/12.0,1.0/24.0); vec2 rt=rq*rs; rt.y+=hN(vec2(floor(rt.x),lie?5.0:1.0)); vec4 rn=textureGrad(uDet,vec3(rt,16.0),vec2(rx.x,hy.x)*rs,vec2(rx.y,hy.y)*rs); float st=0.35+1.1*dS.b;
        float sum=smoothstep(0.42,0.72,rn.b*0.62+dS.g*0.4)*0.42+rn.r*st; dA*=mix(vec3(1.0),vec3(0.56,0.55,0.54),min(sum*k,0.9)); dA=mix(dA,dA*0.55+vec3(0.2,0.195,0.18),min(rn.g*st*k,0.6)*(pour?1.0:0.4)); if(pour) dA*=1.09;
        dA*=1.0-0.34*exp(-max(vWp.y,0.0)*3.4)*smoothstep(0.7,0.95,wall); }`;
export function detailed(mat, { grate = false, move = null, land = null, road = null } = {}) {
  weather.uDet.value = detailTexture(); mat.userData.detailed = true;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, weather, mat.userData.ir || IR_AIR, move ? { uMove: move } : {}, land || {}, road || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 uvm; attribute vec4 tint; attribute vec4 srf; attribute float lit; varying float vLit; varying vec2 vM; varying vec4 vTn; varying vec4 vSf; varying vec3 vWp;${road ? ' attribute vec2 edge; varying vec2 vEd;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      vM=uvm; vLit=lit; vTn=tint; vSf=srf; ${road ? 'vEd=edge; ' : ''}vec4 wq=vec4(transformed,1.0);
      #ifdef USE_INSTANCING
        wq=instanceMatrix*wq;
      #endif
      vWp=(modelMatrix*wq).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2DArray uDet; uniform float uDust; uniform vec3 uDustC; uniform vec3 uRust; uniform vec3 uBare; ${move ? 'uniform float uMove;' : ''}
      varying float vLit; varying vec2 vM; varying vec4 vTn; varying vec4 vSf; varying vec3 vWp;
      ${TABLES}${NOISE}
      ${IR_HEAD}
      ${land ? LAND_HEAD : ''}${road ? ROAD_HEAD : ''}
      mat3 dFrame(vec3 e, vec3 n, vec2 q){ vec3 a=dFdx(e); vec3 b=dFdy(e); vec2 s=dFdx(q); vec2 t=dFdy(q); vec3 p=cross(b,n); vec3 r=cross(n,a); vec3 T=p*s.x+r*t.x; vec3 B=p*s.y+r*t.y; float d=max(dot(T,T),dot(B,B)); float k=d==0.0?0.0:inversesqrt(d); return mat3(T*k,B*k,n); }`)
      .replace('#include <normal_fragment_maps>', `
      int dL=int(vSf.x*255.0+0.5); vec2 dM=vM; ${move ? 'dM.x-=uMove;' : ''}
      ${grate ? `{ vec2 g=dM/vec2(0.045,0.11); vec2 w=fwidth(g); float bx=smoothstep(0.62,0.62+max(w.x,0.02),abs(fract(g.x)-0.5)*2.0); float by=smoothstep(0.8,0.8+max(w.y,0.02),abs(fract(g.y)-0.5)*2.0); if(max(w.x,w.y)<0.62 && max(bx,by)<0.5) discard; }` : ''}
      float dId; vec4 dX=dRead(uDet,dL,dM*dT[dL],dId); vec2 dW=vWp.xz+vWp.y*0.65;
      // Broad stains: two sizes of noise bend the coordinates, so the pattern never comes round again.
      float dw1=nz(dW*0.019+3.0); float dw2=nz(dW.yx*0.023+41.0); vec4 dB=texture(uDet,vec3(dW*0.017+vec2(dw1,dw2)*0.4,15.0)); ${land ? 'vec4 dS=dB;' : `
      // Which way is down the surface: water and dirt run that way, on a wall, a silo and a pipe alike. rq = metres across, metres up.
      vec2 mx=dFdx(vM); vec2 my=dFdy(vM); vec2 hy=vec2(dFdx(vWp.y),dFdy(vWp.y)); bool lie=abs(hy.x*my.y-hy.y*mx.y)>abs(hy.y*mx.x-hy.x*my.x); vec2 rq=vec2(lie?vM.y:vM.x,vWp.y); vec2 rx=lie?vec2(mx.y,my.y):vec2(mx.x,my.x); vec4 dS=dFree(uDet,15.0,rq*vec2(0.11,0.028),vec2(0.0),vec2(rx.x*0.11,hy.x*0.028),vec2(rx.y*0.11,hy.y*0.028));`}
      // Far away the tile fades and broad noise takes over, so no repeat shows.
      vec2 dg=vec2(vWp.x*0.8+vWp.z*0.6,vWp.z*0.8-vWp.x*0.6); vec4 dG=vec4(nz(dg*0.012)*0.5+nz(dg*0.034+9.0)*0.3+nz(dg*0.11+5.0)*0.2); vec2 dq=fwidth(dM*dT[dL]); float dFar=smoothstep(0.004,0.022,max(dq.x,dq.y));
      vec3 dN=inverseTransformDirection(normal,viewMatrix); vec3 dA=vTn.rgb*vTn.rgb; float dR=vSf.y; float dMt=vSf.z; float vSf_w=vSf.w; vec2 dk=dK[dL];
      float flat_=smoothstep(0.7,0.95,abs(dN.y)); dA*=1.0+(dX.b-0.5)*2.0*dk.y*(1.0-0.72*dFar*flat_); dA*=1.0+(dId-0.5)*(dL==3?0.1:dL==14?0.16:0.12); dA*=mix(0.88+0.24*dB.r,(0.9+0.2*dB.r)*(0.72+0.56*dG.r),flat_); dR=clamp(dR+(dX.b-0.5)*-0.35+(dB.g-0.5)*0.16,0.05,1.0);
      // Broken stone comes in every size, and runs down the slope it lies on.
      vec2 gx=dFdx(dM); vec2 gy=dFdy(dM); if(dL==8){ vec4 dY=dFree(uDet,8.0,dM*0.13+3.7,vec2(0.0),gx*0.13,gy*0.13); vec4 dZ=dFree(uDet,15.0,dM*vec2(0.19,0.03),vec2(0.0),gx*vec2(0.19,0.03),gy*vec2(0.19,0.03)); float cs=smoothstep(0.42,0.8,nz(dW*0.33+8.0)*0.6+nz(dW*0.9)*0.4)*(1.0-dFar*0.5); dA*=(1.0+(max(dY.b,0.3)-0.5)*0.9*cs)*(0.72+0.56*dZ.g)*(0.9+0.2*nz(dW*1.7+3.0)); dX.rg=mix(dX.rg,dY.rg,0.3*cs); }
      ${land ? LAND_BODY : ''}${road ? ROAD_BODY : ''}
      float painted=dL==0||dL==2||dL==3||dL==4||dL==6||dL==10?1.0:0.0; float wall=1.0-abs(dN.y);
      // Rust runs and dirt streaks down walls, starting where the surface is weak.
      float run=smoothstep(0.52,0.78,dS.b*0.62+dX.a*0.38+(dB.a-0.5)*0.5)*wall; float spot=smoothstep(0.66,0.86,dX.a*0.7+dB.a*0.42);
      dA=mix(dA,uRust*(0.55+0.7*dX.b),painted*(spot*0.55+run*0.26)*vSf_w); dA*=1.0-run*0.24*(1.0-painted)*vSf_w;${land || road ? '' : RAIN} float rusty=painted*max(spot*0.6,run*0.3)*vSf_w;
      // Paint worn off edges.
      float worn=vTn.a*smoothstep(0.34,0.6,dX.a*0.5+dB.g*0.5); dA=mix(dA,painted>0.5?mix(uBare,uRust,0.35+0.4*dB.a):dA*1.22,worn*0.72); dR=mix(dR,0.92,rusty); dMt=mix(dMt,0.0,rusty);
      // Cement dust: settles on anything facing up and is splashed up from the ground.
      float up=smoothstep(0.25,0.92,dN.y)*(0.42+0.75*dB.g)+0.2*smoothstep(0.35,0.7,dB.a)*wall; float low=exp(-max(vWp.y,0.0)*0.55)*wall*(0.35+0.65*dS.g); float dust=clamp((up*0.62+low*0.6)*uDust*vSf_w,0.0,0.86);
      dA=mix(dA,uDustC*(0.86+0.28*dX.b),dust); dR=mix(dR,0.97,dust); dMt*=1.0-dust;
      diffuseColor.rgb*=dA; roughnessFactor=dR; metalnessFactor=dMt;
      { vec2 b=(dX.rg*2.0-1.0)*dk.x*(1.0-dust*0.45); normal=normalize(dFrame(-vViewPosition,normal,dM)*vec3(b*faceDirection,1.0)); }`)
      // Earth, stone and old concrete do not shine, even seen almost edge-on.
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n{ float mt=dL==8||dL==9||dL==11||dL==14?smoothstep(0.004,0.05,dot(diffuseColor.rgb,vec3(0.33))):0.0; material.specularColor*=1.0-0.8*mt; material.specularF90=1.0-0.9*mt; }')
      // One invalid pixel would spread through the glow pass and black out the picture.
      .replace('#include <opaque_fragment>', `if(!(dot(outgoingLight,vec3(1.0))<1e6)) outgoingLight=vec3(0.0);
      // Thermal view: the surface shows its own temperature. Concrete and stone in a hot box warm up less than its steel.
      if(uIR>0.001){ float bare=(dL==8||dL==9||dL==11||dL==14)?0.4:1.0; float T=uBase; for(int i=0;i<8;i++){ vec3 e=abs(vWp-uHC[i])/uHE[i]; float d=max(e.x,max(e.y,e.z)); T=max(T,mix(uBase,uHT[i],(1.0-smoothstep(0.96,1.22,d))*(1.0-0.16*min(1.0,dot(e,e)/3.0))*bare)); }
        float lit=dot(outgoingLight,vec3(0.3,0.6,0.1)); T+=(dX.b-0.5)*3.0+clamp(lit*16.0,0.0,9.0)-4.0; float f=abs(dot(normalize(normal),normalize(vViewPosition))); outgoingLight=mix(outgoingLight,irPal(T)*(0.5+0.3*f+0.6*min(lit*2.2,0.8)),uIR); }
      // Loss view: the light stays as it is, the colour goes. A part that loses money is red, stronger with more money.
      float kept=max(uLB,step(0.5,vLit)); if(uLoss>0.001&&uShow.x>0.5){ outgoingLight=mix(outgoingLight,mix(dot(outgoingLight,vec3(0.3,0.59,0.11))*vec3(0.95,0.98,1.02)*0.85,outgoingLight*1.06,kept),uLoss); }
      else if(uLoss>0.001){ float s=uLB; for(int i=0;i<8;i++){ vec3 e=abs(vWp-uHC[i])/uHE[i]; float d=max(e.x,max(e.y,e.z)); s=max(s,uHT[i]*(1.0-smoothstep(1.0,1.05,d))); }
        float g=dot(outgoingLight,vec3(0.3,0.59,0.11)); vec3 grey=g*vec3(0.95,0.98,1.02); outgoingLight=mix(outgoingLight,s>0.01?mix(grey,vec3(0.72,0.036,0.03)*(0.03+1.32*g/(1.0+0.7*g))*1.35,0.38+0.6*s):grey,uLoss); kept=step(0.01,s); }
#include <opaque_fragment>
#ifdef OPAQUE
      if(uLoss>0.001&&uShow.y>0.5&&kept>0.5) gl_FragColor.a=-8.0;
#endif`);
  };
  mat.customProgramCacheKey = () => `detail${grate ? 'G' : ''}${move ? 'M' : ''}${land ? 'L' : ''}${road ? 'R' : ''}`;
  return mat;
}

/** Hot lining: glows in the given colour, darker where it is seen edge-on and where build-up sticks to it. */
export function hotWall() {
  weather.uDet.value = detailTexture(); const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { s.uniforms.uDet = weather.uDet; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGn; varying vec3 vGp; varying vec3 vGo;').replace('#include <project_vertex>', '#include <project_vertex>\nvGn=normalMatrix*normal; vGp=mvPosition.xyz; vGo=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2DArray uDet; varying vec3 vGn; varying vec3 vGp; varying vec3 vGo;').replace('#include <color_fragment>', '#include <color_fragment>\n{ float f=abs(dot(normalize(vGn),normalize(vGp))); float a=texture(uDet,vec3((vGo.x+vGo.z)*0.23,vGo.y*0.16,15.0)).r; float b=texture(uDet,vec3((vGo.x-vGo.z)*0.9,vGo.y*0.6,8.0)).b; diffuseColor.rgb*=(0.2+0.8*f)*(0.35+0.9*smoothstep(0.28,0.72,a))*(0.6+0.8*b); }'); };
  m.customProgramCacheKey = () => 'hotwall'; return m;
}
/** Glowing granular bed: vertex colours broken up by the crushed-stone layer. Needs `uvm`. */
export function hotBed() {
  weather.uDet.value = detailTexture(); const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { s.uniforms.uDet = weather.uDet; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uvm; varying vec2 vM;').replace('#include <project_vertex>', '#include <project_vertex>\nvM=uvm;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2DArray uDet; varying vec2 vM;').replace('#include <color_fragment>', '#include <color_fragment>\n{ vec4 a=texture(uDet,vec3(vM*0.55,8.0)); vec4 b=texture(uDet,vec3(vM*0.13,8.0)); float q=smoothstep(0.28,0.72,a.b*0.7+b.b*0.3); diffuseColor.rgb*=0.18+1.5*q*q; }'); };
  m.customProgramCacheKey = () => 'hotbed'; return m;
}
