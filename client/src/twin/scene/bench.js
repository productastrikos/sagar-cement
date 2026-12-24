// The workbench: one component taken apart, piece by piece, on a clean floor
// under the plant's own evening light. The world hides the plant while it is
// open. Pieces move along their own direction as the slider opens, and a thin
// line ties each one to the place it came from.
import * as THREE from 'three';
import { surfaces, Kit } from './kit';
import { BENCH, BenchKit } from './assemblies';
import { bagMaterial } from './bags';
import { ASSEMBLIES } from '../model/anatomy';

const V3 = THREE.Vector3; const ease = (a, b, dt, k = 5) => a + (b - a) * (1 - Math.exp(-k * dt));

export class Bench {
  constructor(colours) {
    this.c = colours; this.root = new THREE.Group(); this.root.visible = false; this.id = null; this.k = 0; this.pieces = new Map(); this.sel = null; this.hover = null;
    this.floorMats = surfaces(); const K = new Kit(); K.box(320, 0.1, 320, 0, -0.12, 0, 'pave', { bev: 0, k: 0.66, s: 'asph', r: 0.6, d: 0 }); this.floor = K.finish(this.floorMats).root; const R = new Kit(); for (const r of [0.955, 1]) R.turn([[r, 0], [r + (r < 1 ? 0.004 : 0.013), 0]], 0, 0, 0, r < 1 ? 'line' : 'guard', { seg: 120, k: 0.72, d: 0 }); this.ring = R.finish(this.floorMats).root; this.ring.position.y = -0.012; this.root.add(this.floor, this.ring);
    this.skin = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { c: { value: this.c.accent }, k: { value: 1 } }, vertexShader: 'varying vec3 n; varying vec3 e; void main(){ n=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.0); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec3 n; varying vec3 e; uniform vec3 c; uniform float k; void main(){ float f=1.0-abs(dot(normalize(n),normalize(e))); gl_FragColor=vec4(c,(0.03+0.8*f*f*f*f)*k); }' });
    this.lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: this.c.accent, transparent: true, opacity: 0.55, dashSize: 0.12, gapSize: 0.08, depthWrite: false })); this.lines.frustumCulled = false; this.root.add(this.lines);
  }
  get on() { return this.root.visible; }

  open(id) {
    if (this.id === id && this.on) return false; this.clear(); const def = BENCH[id]; if (!def) { this.close(); return false; }
    this.def = def; this.id = id; this.known = new Set(ASSEMBLIES[id].pieces.map((p) => p.id)); this.k = 0; this.t = 0; const K = new BenchKit(); def.make(K); this.mats = surfaces(); this.ghost = surfaces(); for (const m of Object.values(this.ghost)) { m.transparent = true; m.opacity = 0.16; m.depthWrite = false; } const b = K.finish(this.mats); this.model = b.root; this.root.add(b.root); b.root.updateMatrixWorld(true); const box0 = new THREE.Box3(); const box1 = new THREE.Box3();
    if (this.mats.sign) { this.ghost.sign = this.mats.sign.clone(); this.ghost.sign.alphaTest = 0.02; this.ghost.sign.opacity = 0.16; } const swap = new Map(Object.entries(this.mats).map(([k, m]) => [m, this.ghost[k]]));
    for (const [key, p] of Object.entries(b.parts)) {
      const box = new THREE.Box3(); for (const m of p.meshes) { if (m.userData.bag) { this.cloth(); m.material = this.mats.bag; m.updateMatrix(); box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrix)); } else { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); } m.userData.solid = m.material; m.userData.ghost = m.userData.bag ? this.ghost.bag : swap.get(m.material) || m.material; }
      const turn = def.turns?.[key] || null; const c = box.getCenter(new V3()); this.pieces.set(key, { key, p, out: p.out, box, c, turn, at: turn ? new V3(...turn.at) : null, axis: turn ? new V3(turn.axis === 'x' ? 1 : 0, turn.axis === 'y' ? 1 : 0, turn.axis === 'z' ? 1 : 0) : null }); box0.union(box); box1.union(box.clone().translate(p.out));
    }
    this.box0 = box0; this.box1 = box1; this.ring.scale.setScalar(Math.max(...[box0, box1].map((b) => Math.hypot(Math.max(-b.min.x, b.max.x), Math.max(-b.min.z, b.max.z)))) * 1.04); this.ring.scale.y = 1; this.root.visible = true; this.pose(); this.paint(); return true;
  }
  /** Bags have their own cloth, made only when an assembly has one. */
  cloth() { if (this.mats.bag) return; this.mats.bag = bagMaterial(true); const g = bagMaterial(true); g.transparent = true; g.opacity = 0.16; g.depthWrite = false; this.ghost.bag = g; }
  clear() { if (this.model) { this.root.remove(this.model); this.model.traverse((o) => { o.geometry?.dispose?.(); }); for (const set of [this.mats, this.ghost]) for (const m of Object.values(set)) { m.map?.dispose?.(); m.dispose(); } this.model = null; } this.hi = null; this.pieces.clear(); this.id = null; }
  close() { this.clear(); this.root.visible = false; }

  /** How far the whole model is lifted, so that nothing sinks through the floor. */
  lift(k) { return -Math.min(this.box0.min.y, THREE.MathUtils.lerp(this.box0.min.y, this.box1.min.y, k)) + 0.02; }
  pose() {
    const k = this.k; this.model.position.y = this.lift(k); const pts = []; const q = new THREE.Quaternion();
    for (const e of this.pieces.values()) { const g = e.p.group; g.position.copy(e.out).multiplyScalar(k); if (e.turn) { q.setFromAxisAngle(e.axis, this.t * (e.turn.w ?? 1) * 0.5); g.quaternion.copy(q); g.position.add(e.at).sub(e.at.clone().applyQuaternion(q)); } if (k > 0.03 && e.out.lengthSq() > 0.05) { const a = e.c.clone(); a.y += this.model.position.y; pts.push(a, a.clone().addScaledVector(e.out, k)); } }
    this.lines.geometry.setFromPoints(pts.length ? pts : [new V3(), new V3()]); this.lines.computeLineDistances(); this.lines.visible = pts.length > 0;
  }
  /** The chosen piece keeps its surface and gets a bright rim; the rest turn to glass. */
  paint() {
    if (this.hi) this.hi.forEach((o) => o.parent?.remove(o)); this.hi = []; const sel = this.pieces.get(this.sel); for (const e of this.pieces.values()) for (const m of e.p.meshes) { const ghost = sel && e !== sel; m.material = ghost ? m.userData.ghost : m.userData.solid; m.castShadow = !ghost && !m.userData.solid.isMeshBasicMaterial && m.userData.solid !== this.mats.glass; m.renderOrder = ghost ? 1 : 0; }
    const lit = sel || this.pieces.get(this.hover); if (lit) { this.skin.uniforms.k.value = sel ? 0.45 : 0.5; for (const m of lit.p.meshes) { if (m.userData.solid === this.mats.sign || m.userData.bag) continue; const a = new THREE.Mesh(m.geometry, this.skin); a.position.copy(m.position); a.quaternion.copy(m.quaternion); a.scale.copy(m.scale); a.renderOrder = 8; a.userData.hi = true; m.parent.add(a); this.hi.push(a); } }
  }
  set({ pc, hover }) { const s = pc && this.pieces.has(pc) ? pc : null; const h = hover && this.pieces.has(hover) ? hover : null; if (s !== this.sel || h !== this.hover) { this.sel = s; this.hover = h; if (this.on) this.paint(); } }
  /** Returns true when something moved, so the shadow is drawn again. */
  tick(dt, k, motion) {
    if (!this.on) return false; const was = this.k; this.k = motion ? ease(this.k, k, dt, 3.6) : k; if (Math.abs(this.k - k) < 0.002) this.k = k; const spins = motion && !this.sel && this.def.turns; if (spins) this.t += dt; if (this.k !== was || spins || !this.posed) { this.posed = true; this.pose(); return true; } return false;
  }
  pick(ray) { const list = []; for (const e of this.pieces.values()) for (const m of e.p.meshes) if (!m.userData.hi) list.push(m); const hit = ray.intersectObjects(list, false)[0]; const key = hit?.object.userData.part; return key && this.known.has(key) ? key : null; }
  /** Label point: the top of the piece, on its own middle line. */
  anchor(key, out) { const e = this.pieces.get(key); if (!e) return null; return out.set(e.c.x, THREE.MathUtils.lerp(e.c.y, e.box.max.y, 0.7), e.c.z).addScaledVector(e.out, this.k).add(this.model.position); }
  frame(aspect, fov, k) {
    const t = Math.tan((fov * Math.PI) / 360); const e = this.pieces.get(this.sel); const b = new THREE.Box3(this.box0.min.clone().lerp(this.box1.min, k), this.box0.max.clone().lerp(this.box1.max, k)); const dir = new V3(...(this.def.dir || [0.62, 0.36, 1])).normalize(); const q = e ? e.box.clone().translate(e.out.clone().multiplyScalar(k)) : b; q.translate(new V3(0, this.lift(k), 0)); const c = q.getCenter(new V3());
    // Fit the pieces as this camera sees them: how far back must it stand for every corner to be inside the frame, and where is the middle of that picture?
    const right = new V3().crossVectors(new V3(0, 1, 0), dir).normalize(); const up = new V3().crossVectors(dir, right); const T = [t * aspect * (e ? 0.52 : 0.86), t * (e ? 0.52 : 0.76)]; const pts = []; const y = this.lift(k);
    for (const o of e ? [e] : this.pieces.values()) for (let i = 0; i < 8; i++) pts.push(new V3(i & 1 ? o.box.max.x : o.box.min.x, i & 2 ? o.box.max.y : o.box.min.y, i & 4 ? o.box.max.z : o.box.min.z).addScaledVector(o.out, k).add(new V3(0, y, 0))); let dist = 2;
    const need = (p) => { const q2 = p.clone().sub(c); return q2.dot(dir) + Math.max(Math.abs(q2.dot(right)) / T[0], Math.abs(q2.dot(up)) / T[1]); };
    const mid = (ax, d) => { let lo = 9; let hi = -9; for (const p of pts) { const q2 = p.clone().sub(c); const v = q2.dot(ax) / (d - q2.dot(dir)); lo = Math.min(lo, v); hi = Math.max(hi, v); } return ((lo + hi) / 2) * d; };
    for (let n = 0; n < 4; n++) { dist = Math.max(e ? 1.1 : 2, ...pts.map(need)); const dx = mid(right, dist); const dy = mid(up, dist); c.addScaledVector(right, dx).addScaledVector(up, dy); }
    return { target: c, pos: c.clone().addScaledVector(dir, dist) };
  }
  dispose() { this.clear(); this.skin.dispose(); this.lines.geometry.dispose(); this.lines.material.dispose(); }
}
