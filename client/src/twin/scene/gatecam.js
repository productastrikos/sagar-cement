// What a camera at the gate sees. The picture is the twin's own scene drawn from
// the place on the pole where the camera hangs, so it always agrees with what
// stands in the lane. A still is taken when a number plate is read; it costs
// about as much as one more frame, once.
import * as THREE from 'three';
import { gradePass } from './grade';
import { PLATES } from './lorry';
import { MODELS } from '../model/trucks';

const V3 = THREE.Vector3; const UP = new V3(0, 1, 0); const M = new THREE.Matrix4(); const Q = new THREE.Quaternion(); const E = new THREE.Euler(0, 0, 0, 'YZX'); const ONE = new V3(1, 1, 1); const P = new V3();

/** Where a lorry's cab (or trailer) stands, as a matrix. */
const cab = (o, m) => m.compose(P.set(o.x, o.y, o.z), Q.setFromEuler(E.set(0, o.h, o.pitch)), ONE);
/** The four corners of its front or back number plate, in the world. `grow` leaves a margin round it. */
export function plateOf(o, front = true, grow = 1) {
  const p = PLATES[o.t.model]; const [x, y] = front ? p.front : p.back; const semi = !front && o.t.model === 'trailer'; if (semi) M.compose(P.set(o.kx, o.ky, o.kz), Q.setFromEuler(E.set(0, o.kh, o.kp)), ONE); else cab(o, M);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => new V3(x + (front ? 0.012 : -0.012), y + 0.065 + b * 0.0575 * grow, a * 0.26 * grow).applyMatrix4(M));
}
/** The corners of its body, in the world: cab and deck, or cab and trailer. */
export function bodyOf(o) {
  const m = MODELS[o.t.model]; const out = []; const box = (mx, x0, x1, top) => { for (const x of [x0, x1]) for (const y of [0.25, top]) for (const z of [-1.24, 1.24]) out.push(new V3(x, y, z).applyMatrix4(mx)); };
  box(cab(o, M), m.pin ? m.front - 2.6 : m.front - m.L, m.front, 3.05); if (m.pin) box(M.compose(P.set(o.kx, o.ky, o.kz), Q.setFromEuler(E.set(0, o.kh, o.kp)), ONE), -10.6, 0.9, 3.7); return out;
}
/** Smallest upright rectangle round some points as a camera sees them: [left, top, right, bottom] from 0 to 1, or null when they are behind it or out of the picture. */
export function rectOf(pts, camera) {
  let a = 1e9; let b = 1e9; let c = -1e9; let d = -1e9; for (const p of pts) { P.copy(p).project(camera); if (P.z > 1) return null; a = Math.min(a, P.x); c = Math.max(c, P.x); b = Math.min(b, -P.y); d = Math.max(d, -P.y); } if (a > 1 || c < -1 || b > 1 || d < -1) return null; const f = (v) => Math.min(1, Math.max(0, v * 0.5 + 0.5)); return [f(a), f(b), f(c), f(d)];
}

/** Where the stage's own camera goes to look through one of the gate's cameras. */
export function lensOf(world, { at, to }) { const g = world.posts[0]; const f = (p) => new V3(...p).applyAxisAngle(UP, g.ry).add(g.root.position); return { pos: f(at), target: f(to) }; }

/** Takes stills. One per world; it keeps its two targets for the next picture. */
export class Stills {
  constructor(world) { this.world = world; this.size = null; this.cam = new THREE.PerspectiveCamera(30, 1, 0.25, 900); }
  /** A camera's place, looking point and lens in the gate's own frame, set on `cam`. */
  aim(cam, { at, to, fov }, aspect) { const g = this.world.posts[0]; const f = (p) => new V3(...p).applyAxisAngle(UP, g.ry).add(g.root.position); cam.position.copy(f(at)); cam.up.set(0, 1, 0); cam.fov = fov; cam.aspect = aspect; cam.lookAt(f(to)); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); return cam; }
  /**
   * Draw what `cam` sees and copy it to a canvas of w × h. `graded` says how the stage is drawn at the moment: through its passes,
   * or straight to the canvas. The still goes the same way, because the other way would make the browser build every shader again.
   * `mono` gives the grey picture of an infrared camera with its own lamps: bright close by, dark towards the edge.
   */
  take(gl, scene, cam, w, h, { graded = true, mono = false, reach = 60, into } = {}) {
    const W = this.world; const F = W.traffic; const cv = into || document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d', { willReadFrequently: mono });
    // Lorries are drawn for one camera at a time: this one now, the stage's again on the next frame.
    F.tick(0, cam, { motion: false, truck: null, routes: false }, ...W.posts); const g = W.posts[0]; const hid = []; const hide = (o) => { if (o?.visible) { o.visible = false; hid.push(o); } }; hide(W.plume); hide(W.streams.mesh); hide(F.path); hide(F.ring); hide(W.alarm); hide(W.alarm2); for (const q of W.handles.values()) { hide(q.ring); hide(q.beam); } const shown = g.fines.filter((o) => !o.visible); for (const o of shown) o.visible = true;
    const sky = W.sky.position.clone(); W.sky.position.copy(cam.position); const fog = scene.fog; const was = [fog.near, fog.far, gl.shadowMap.needsUpdate]; fog.near = reach; fog.far = reach + 620; gl.shadowMap.needsUpdate = false;
    if (graded) this.graded(gl, scene, cam, w, h, x); else this.straight(gl, scene, cam, w, h, x);
    [fog.near, fog.far, gl.shadowMap.needsUpdate] = was; W.sky.position.copy(sky); for (const o of hid) o.visible = true; for (const o of shown) o.visible = false; if (mono) this.grey(x, w, h); return cv;
  }
  /** Through a target and the stage's own last pass. */
  graded(gl, scene, cam, w, h, x) {
    const T = this.size === `${w}|${h}` ? this.t : (this.t?.forEach((q) => q.dispose()), this.size = `${w}|${h}`, this.t = [new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }), new THREE.WebGLRenderTarget(w, h)]); const pass = this.pass || (this.pass = gradePass({ width: w, height: h })); pass.setSize(w, h); pass.renderToScreen = false;
    gl.setRenderTarget(T[0]); gl.clear(); gl.render(scene, cam); pass.render(gl, T[1], T[0]); gl.setRenderTarget(null); const n = w * h * 4; const px = this.px?.length === n ? this.px : (this.px = new Uint8Array(n)); gl.readRenderTargetPixels(T[1], 0, 0, w, h, px); const im = x.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); x.putImageData(im, 0, 0);
  }
  /** Into a corner of the stage's canvas, copied out at once; the stage draws over it in the same frame. */
  straight(gl, scene, cam, w, h, x) {
    const el = gl.domElement; const s = Math.min(1, el.width / w, el.height / h); const a = Math.round(w * s); const b = Math.round(h * s); const r = gl.getPixelRatio(); const all = gl.getSize(new THREE.Vector2()); gl.setRenderTarget(null); gl.setViewport(0, 0, a / r, b / r); gl.setScissor(0, 0, a / r, b / r); gl.setScissorTest(true); gl.clear(); gl.render(scene, cam); gl.setScissorTest(false); gl.setViewport(0, 0, all.x, all.y); gl.setScissor(0, 0, all.x, all.y); x.drawImage(el, 0, el.height - b, a, b, 0, 0, w, h);
  }
  grey(x, w, h) {
    const im = x.getImageData(0, 0, w, h); const D = im.data; let lo = 255; let hi = 0; for (let i = 0; i < D.length; i += 4) { const v = D[i] = D[i] * 0.5 + D[i + 1] * 0.42 + D[i + 2] * 0.08; if (v < lo) lo = v; if (v > hi) hi = v; } const k = 235 / Math.max(40, hi - lo);
    for (let y = 0, i = 0; y < h; y++) for (let q = 0; q < w; q++, i += 4) { const e = 1 - 0.55 * Math.min(1, ((q / w - 0.5) ** 2 + (y / h - 0.5) ** 2) * 2.4); D[i] = D[i + 1] = D[i + 2] = ((D[i] - lo) * k + 8) * e; } x.putImageData(im, 0, 0);
  }
  /** Close-up of a number plate from where the camera hangs: the part of the picture the reader works on. */
  plate(gl, scene, spec, o, w = 320, h = 80, opts = {}) { const c = plateOf(o); const m = c[0].clone().add(c[2]).multiplyScalar(0.5); const cam = this.close || (this.close = new THREE.PerspectiveCamera(3, 4, 0.25, 60)); this.aim(cam, spec, w / h); cam.lookAt(m); const d = cam.position.distanceTo(m); cam.fov = (2 * Math.atan((0.26 * 1.16 * h) / w / d) * 180) / Math.PI; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); const long = c[0].distanceTo(c[1]) > c[1].distanceTo(c[2]) ? [c[0], c[1]] : [c[1], c[2]]; const [l, r] = long.map((q) => q.clone().project(cam)).sort((a, b) => a.x - b.x); cam.rotateZ(Math.atan2(r.y - l.y, (r.x - l.x) * (w / h))); cam.updateMatrixWorld(true); /* level, like a straightened cut-out */ return this.take(gl, scene, cam, w, h, { reach: 20, ...opts }); }
  dispose() { this.t?.forEach((q) => q.dispose()); this.pass?.dispose(); this.t = this.pass = this.px = null; this.size = null; }
}

/**
 * The pictures behind the plate readings. While the gate is open on the stage (and once before, so its card never opens empty), the lane camera takes one when a lorry stops at the
 * barrier: the whole view, and the grey close-up the reader works on. One lorry at a time, and only the last dozen are kept.
 */
export class Album {
  constructor(world, cameras) { this.world = world; this.cams = cameras; this.stills = new Stills(world); this.pics = new Map(); this.lanes = new Map(); this.rest = 0; }
  /** The lane camera that should be looking at this lorry now, if it stands still in front of one. */
  camOf(t) { if (t.v > 0.05) return null; const o = this.world.traffic.place.get(t.id); const lane = this.world.traffic.laneOf(t); return o && lane != null ? this.cams.find((c) => c.lane === lane) : null; }
  tick(gl, scene, graded, on) {
    this.rest = Math.max(0, this.rest - 1); if ((!on && this.pics.size) || this.rest || this.world.ir || this.world.asked || this.world.bench.on || !this.world.traffic.on) return false;
    // Each lane's empty picture first, so the card always has something to show.
    if (on) for (const c of this.cams) if (c.lane != null && !this.lanes.has(c.id)) { this.lanes.set(c.id, this.stills.take(gl, scene, this.stills.aim(this.stills.cam, c, 16 / 9), 640, 360, { graded })); this.rest = 24; return true; }
    for (const t of this.world.traffic.sim.trucks) { const c = this.camOf(t); const key = c && `${t.id}|${c.id}`; if (!c || this.pics.has(key)) continue; const o = this.world.traffic.place.get(t.id); const cam = this.stills.aim(this.stills.cam, c, 16 / 9); const pic = this.stills.take(gl, scene, cam, 640, 360, { graded }); const box = rectOf(plateOf(o, true, 1.3), cam); const plate = this.stills.plate(gl, scene, c, o, 320, 80, { graded, mono: true }); this.pics.set(key, { truck: t.id, cam: c, pic, box, plate, at: Date.now() }); if (this.pics.size > 12) this.pics.delete(this.pics.keys().next().value); this.rest = 24; return true; }
    return false;
  }
  /** The last lorry read by a camera, or null. */
  last(cam) { let r = null; for (const p of this.pics.values()) if (p.cam.id === cam) r = p; return r; }
  of(id) { let r = null; for (const p of this.pics.values()) if (p.truck === id) r = p; return r; }
  dispose() { this.stills.dispose(); this.pics.clear(); }
}
