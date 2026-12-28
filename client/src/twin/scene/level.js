// How high the drawn ground is. Roads, slabs, decks and aprons are laid at
// different heights, a hand's breadth apart, so whatever stands or drives on
// them asks here instead of assuming one level.
import * as THREE from 'three';

const CELL = 8;
/**
 * Top of what is drawn under each point. `pts` is a flat list x, z, x, z …; faces steeper
 * than a ramp and anything above `max` do not count. Points over nothing get `none`.
 */
export function tops(meshes, pts, { max = 0.95, min = -20, none = NaN } = {}) {
  const n = pts.length / 2; const out = new Float32Array(n).fill(-1e9); const cells = new Map(); const key = (i, j) => i * 100003 + j; let x0 = 1e9; let x1 = -1e9; let z0 = 1e9; let z1 = -1e9;
  for (let i = 0; i < n; i++) { const x = pts[i * 2]; const z = pts[i * 2 + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); const k = key(Math.floor(x / CELL), Math.floor(z / CELL)); const c = cells.get(k); if (c) c.push(i); else cells.set(k, [i]); }
  const B = new THREE.Box3(); const all = Array.from({ length: n }, (_, i) => i); const V = new Float32Array(9);
  for (const m of meshes) {
    const g = m.geometry; const p = g.attributes.position; if (!p) continue; if (!g.boundingBox) g.computeBoundingBox(); m.updateWorldMatrix(true, false); B.copy(g.boundingBox).applyMatrix4(m.matrixWorld); if (B.min.y > max || B.max.y < min || B.max.x < x0 || B.min.x > x1 || B.max.z < z0 || B.min.z > z1) continue;
    const e = m.matrixWorld.elements; const A = p.array; const st = p.isInterleavedBufferAttribute ? p.data.stride : p.itemSize; const o0 = p.offset || 0; const I = g.index?.array; const cnt = I ? g.index.count : p.count;
    for (let t = 0; t < cnt; t += 3) {
      let hi = -1e9; let lo = 1e9; for (let c = 0; c < 3; c++) { const q = (I ? I[t + c] : t + c) * st + o0; const a = A[q]; const b = A[q + 1]; const d = A[q + 2]; const y = e[1] * a + e[5] * b + e[9] * d + e[13]; V[c * 3 + 1] = y; if (y > hi) hi = y; if (y < lo) lo = y; if (hi > max) break; V[c * 3] = e[0] * a + e[4] * b + e[8] * d + e[12]; V[c * 3 + 2] = e[2] * a + e[6] * b + e[10] * d + e[14]; }
      if (hi > max || lo < min) continue; const ux = V[3] - V[0]; const uy = V[4] - V[1]; const uz = V[5] - V[2]; const vx = V[6] - V[0]; const vy = V[7] - V[1]; const vz = V[8] - V[2]; const ny = uz * vx - ux * vz; if (Math.abs(ny) < 1e-7) continue; const nx = uy * vz - uz * vy; const nz = ux * vy - uy * vx; if (ny * ny < 0.8 * (nx * nx + ny * ny + nz * nz)) continue;
      const a0 = Math.min(V[0], V[3], V[6]); const a1 = Math.max(V[0], V[3], V[6]); const b0 = Math.min(V[2], V[5], V[8]); const b1 = Math.max(V[2], V[5], V[8]); if (a1 < x0 || a0 > x1 || b1 < z0 || b0 > z1) continue;
      const i0 = Math.floor(a0 / CELL); const i1 = Math.floor(a1 / CELL); const j0 = Math.floor(b0 / CELL); const j1 = Math.floor(b1 / CELL); const test = (list) => { for (const i of list) { const px = pts[i * 2] - V[0]; const pz = pts[i * 2 + 1] - V[2]; const v = (uz * px - ux * pz) / ny; const u = (vx * pz - vz * px) / ny; if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue; const y = V[1] + u * uy + v * vy; if (y > out[i]) out[i] = y; } };
      if ((i1 - i0 + 1) * (j1 - j0 + 1) > cells.size) { test(all); continue; } for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = cells.get(key(i, j)); if (c) test(c); }
    }
  }
  for (let i = 0; i < n; i++) if (out[i] < -1e8) out[i] = none; return out;
}

/** Everything solid below `root` a wheel could stand on: no water, glass, lamps, instanced plants or things lying in wait. */
export function solids(root, skip) {
  const out = []; const walk = (o) => { if (skip?.(o)) return; if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh) { const m = o.material; if (!Array.isArray(m) && !m.isShaderMaterial && !m.transparent && !o.userData.inner) out.push(o); } for (const c of o.children) walk(c); }; walk(root); return out;
}

/** Lay lanes on what is drawn: `y` of each sample becomes the road's own height, eased over about a metre so a kerb is a bump and not a jump. Stretches with a height of their own (decks, ramps, the haul road) keep it. */
export function drape(lanes, meshes, { base = 0.2, floor = -0.03, keep = () => false } = {}) {
  const list = Object.values(lanes).filter((L) => !keep(L)); const pts = []; const at = []; for (const L of list) for (let i = 0; i <= L.n; i++) if (Math.abs(L.y[i] - base) < 0.012) { pts.push(L.x[i], L.z[i]); at.push([L, i]); }
  // Below the ground's own level there is no road drawn (a lane that runs on past the end of it): carry the last height on.
  const y = tops(meshes, pts); let last = null; let of = null; at.forEach(([L, i], k) => { if (L !== of) { of = L; last = null; } if (y[k] > floor) last = y[k]; if (last != null) L.y[i] = last; });
  for (const L of list) { const a = Float64Array.from(L.y); for (let i = 0; i <= L.n; i++) { let s = 0; let c = 0; for (let j = Math.max(0, i - 2); j <= Math.min(L.n, i + 2); j++) { s += a[j]; c++; } L.y[i] = s / c; } } return at.length;
}
