// Places to stand in the plant, at a person's height, and one long flight over it.
// Both are worked out from what is drawn, so they fit every plant: a place is open
// ground beside the machine with nothing in the way, and the flight keeps clear of
// every roof, silo and belt below it.
import * as THREE from 'three';
import { PLACES } from '../model/places';
import { solids, tops } from './level';

const V3 = THREE.Vector3; const UP = new V3(0, 1, 0);
const LENS = 50;
const front = (h) => new V3(0, 0, 1).applyAxisAngle(UP, h.ry + (h.api.cutRy || 0)); const first = (W, model) => [...W.handles.values()].find((h) => h.eq.model === model && h.eq.id !== 'coalmill');

/** Where to stand and what to look at: { pos, target, fov }, or null. */
export function place(W, id) {
  const q = PLACES.find((p) => p[0] === id); const h = q && first(W, q[1]); if (!h) return null; W.stands = W.stands || {}; if (W.stands[id]) return W.stands[id]; const B = h.box; const mid = B.getCenter(new V3()); const f = front(h);
  if (id === 'above') { // from an upper floor, along the line of the kiln
    const k = first(W, 'kiln'); const to = k ? k.box.getCenter(new V3()) : mid; const along = to.clone().sub(mid).setY(0).normalize(); const y = Math.min(B.max.y, h.api.top || 1e3) * 0.55; const target = to.clone().setY(8).addScaledVector(along, 26); const half = Math.max(B.max.x - B.min.x, B.max.z - B.min.z) / 2; const sideways = along.clone().cross(UP); if (sideways.dot(f) < 0) sideways.negate();
    // A silo may stand on one side of the tower: take the first side from which the kiln is in plain view.
    const line = new THREE.Ray(); const hit = new V3(); const clear = (p) => ![...W.handles.values()].some((o) => { if (o === h || o === k) return false; const b = o.box.clone().expandByScalar(3); if (b.containsPoint(p)) return true; line.origin.copy(p); line.direction.copy(target).sub(p).normalize(); return !!line.intersectBox(b, hit) && hit.distanceTo(p) < p.distanceTo(target) * 0.8; });
    const tries = [[1, 8, 0], [-1, 8, 0], [1, 5, 0.9], [-1, 5, 0.9], [0, 0, 1.3]].map(([s, off, on]) => mid.clone().setY(y).addScaledVector(sideways, s * (half + off)).addScaledVector(along, on * half)); return (W.stands[id] = { pos: tries.find(clear) || tries[4], target, fov: LENS });
  }
  const part = typeof q[3] === 'string' ? W.anchor(h.eq.id, h.eq.comps.find((c) => c.part === q[3])?.id) : null; const aim = part ? part.clone() : mid.clone().setY(Math.min(B.max.y, h.api.top || 1e3) * (typeof q[3] === 'number' ? q[3] : 0.4));
  const S = W.open?.get(h.eq.id) || []; const sun = W.sunDir.clone().setY(0).normalize(); const d = new V3(); const people = W.staff?.crew || [];
  const ray = new THREE.Raycaster(); const B2 = new THREE.Box3(); const all = solids(W.root, (o) => o === W.sky || o === W.bench.root || o === W.staff?.group); const eye = new V3();
  // The first spot that really sees it: nothing else in the way, and at least the share `open` of the line of sight free of its own walls.
  const find = (to, ahead, way, n, open) => { let best = null; // one spot for each direction, `way` of them to a radian
    const rank = S.map((s) => { d.set(s.x - to.x, 0, s.z - to.z); const l = d.length() || 1; d.divideScalar(l); const crowd = people.some(({ w }) => Math.hypot(w.x - s.x, w.z - s.z) < 2.6) ? 1 : 0; return { s, v: ahead * d.dot(f) + 0.55 * d.dot(sun) - Math.abs(l - (q[4] > 5 ? 30 : 17)) * 0.05 - crowd }; }).sort((x, y) => y.v - x.v).filter((c, i, l) => l.findIndex((o) => Math.round(Math.atan2(o.s.x - to.x, o.s.z - to.z) * way) === Math.round(Math.atan2(c.s.x - to.x, c.s.z - to.z) * way)) === i).slice(0, n);
    for (const { s } of rank) { eye.set(s.x, s.y + q[4], s.z); d.copy(to).sub(eye); const far = d.length(); ray.set(eye, d.divideScalar(far)); ray.near = 0; ray.far = far; const near = all.filter((m) => { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); return ray.ray.intersectsBox(B2.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)); }); const hit = ray.intersectObjects(near, false)[0]; const seen = !hit ? 1 : B.distanceToPoint(hit.point) < 0.5 ? hit.distance / far : -1; if (!best || seen > best.seen) best = { eye: eye.clone(), seen }; if (seen > open) break; } return best; };
  // A yard with a building in front of it: look low at the part from whichever side is open, or else at the middle of the yard.
  let best = null; if (q[5]) { aim.y = q[5]; best = find(aim, 0.2, 1.6, 8, 0.5); if (!(best?.seen > 0.5)) { aim.copy(mid).setY(q[5] + 2); best = null; } } best = best || find(aim, 1, 5, 7, 0);
  const pos = best ? best.eye : mid.clone().addScaledVector(f, 24).setY(2); return (W.stands[id] = { pos, target: aim, fov: LENS });
}

/** What the flight passes, in the order the material goes. `side` metres off the outline, `up` and `aim` as a share of the height. */
const PASS = [['stockpile', 26, 1.1, 0.4], ['vrm', 24, 0.9, 0.4], ['preheater', 30, 0.5, 0.42], ['kiln', 20, 1.25, 0.6], ['cooler', 22, 0.75, 0.3], ['clksilo', 26, 0.8, 0.4], ['ballmill', 22, 0.8, 0.35], ['silo', 26, 0.8, 0.5], ['packer', 26, 0.85, 0.3], ['gate', 24, 1.6, 0.2]];
/** Smooth in speed as well as in place: a Hermite curve through [time, point], with slopes from the neighbours. */
function curve(K) {
  const m = K.map((k, i) => { const a = K[Math.max(0, i - 1)]; const b = K[Math.min(K.length - 1, i + 1)]; return i === 0 || i === K.length - 1 ? new V3() : b[1].clone().sub(a[1]).divideScalar(b[0] - a[0]); });
  return (t, out) => { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i += 1; const [t0, p0] = K[i]; const [t1, p1] = K[i + 1]; const h = t1 - t0; const u = THREE.MathUtils.clamp((t - t0) / h, 0, 1); const u2 = u * u; const u3 = u2 * u; return out.copy(p0).multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(m[i], (u3 - 2 * u2 + u) * h).addScaledVector(p1, -2 * u3 + 3 * u2).addScaledVector(m[i + 1], (u3 - u2) * h); };
}
/** One flight from where the camera is, past every step of the process, and back to the view of the whole plant: { end, at(t, pos, target) }. */
export function flight(W, from, home) {
  const P = []; const push = (p, a) => P.push([p, a]); push(from.pos.clone(), from.target.clone());
  // Where there is no kiln the roller mill grinds clinker: it comes after the clinker silo.
  const mill = PASS.find((q) => q[0] === 'vrm'); const order = first(W, 'kiln') ? PASS : PASS.filter((q) => q !== mill).flatMap((q) => (q[0] === 'clksilo' ? [q, mill] : [q]));
  for (const [model, side, up, aim] of order) {
    const h = model === 'clksilo' ? W.handles.get('clksilo') : model === 'silo' ? [...W.handles.values()].find((q) => q.eq.zone === 'cementsilo') : first(W, model); if (!h) continue; const B = h.box; const c = B.getCenter(new V3()); const f = front(h); const half = Math.abs(f.x) * (B.max.x - B.min.x) / 2 + Math.abs(f.z) * (B.max.z - B.min.z) / 2; const H = Math.min(B.max.y, h.api.top || 1e3); const at = (u) => { const x = f.clone().cross(UP).multiplyScalar(-1); const w = (Math.abs(x.x) * (B.max.x - B.min.x) + Math.abs(x.z) * (B.max.z - B.min.z)) / 2; return c.clone().addScaledVector(x, u * w); };
    const stand = (u, v) => push(at(u).addScaledVector(f, half + side).setY(THREE.MathUtils.clamp(H * up, 13, 62)), at(v).setY(H * aim)); if (model === 'kiln') { stand(-0.75, -0.1); stand(0.7, 0.9); } else stand(0, 0);
  }
  push(home.pos.clone(), home.target.clone());
  let t = 0; const T = P.map(([p], i) => { if (i) t += THREE.MathUtils.clamp(p.distanceTo(P[i - 1][0]) / 21, 4.2, 9); return t; }); const way = curve(P.map(([p], i) => [T[i], p])); const eye = curve(P.map(([, a], i) => [T[i], a]));
  // Lift the path over whatever stands below it, early and gently.
  const n = Math.ceil(t * 6); const pts = []; const p = new V3(); const own = []; for (let i = 0; i <= n; i++) { way((i / n) * t, p); own.push(p.y); for (const [a, b] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]]) pts.push(p.x + a, p.z + b); }
  const y = tops(solids(W.root, (o) => o === W.sky || o === W.bench.root || o === W.staff?.group), pts, { max: 1e6, min: -30, none: 0 }); const need = own.map((v, i) => { let q = 0; for (let j = 0; j < 5; j++) q = Math.max(q, y[i * 5 + j]); return Math.max(0, q + 5 - v, 15 - v); }); const soften = (a) => a.map((_, i) => { let s = 0; let c = 0; for (let j = -9; j <= 9; j++) if (a[i + j] != null) { s += a[i + j]; c += 1; } return s / c; }); const up = soften(soften(soften(need.map((_, i) => { let q = 0; for (let j = -14; j <= 14; j++) q = Math.max(q, need[i + j] || 0); return q; }))));
  return { end: t, lift: Math.max(...up), at(s, pos, target) { way(s, pos); eye(s, target); const u = (s / t) * n; const i = Math.min(n - 1, Math.floor(u)); pos.y += up[i] + (up[i + 1] - up[i]) * (u - i); return s >= t; } };
}
