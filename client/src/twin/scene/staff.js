// Who stands where at the gate: guards, the weight slip clerk, the load checker,
// the yard marshal and drivers waiting for their token to be called. Places come
// from model/gateplan.js. Roles only: nobody has a name, a face or a number.
// People elsewhere in the plant (crew.js) are drawn with them.
import * as THREE from 'three';
import { PEOPLE } from '../model/gateplan';
import { Crowd, POSES, Routine, person } from './people';

const HP = Math.PI / 2; const FAR = 260; const SEEN = 190;
const SHIRT = { worker: [212, 0.36, 0.28], guard: [36, 0.28, 0.4], officer: [206, 0.24, 0.6] }; const HAT = { worker: [48, 0.9, 0.5], guard: [36, 0.28, 0.3], officer: [44, 0.06, 0.88], driver: [0, 0, 0.3] }; const OWN = [[350, 0.3, 0.42], [205, 0.25, 0.5], [30, 0.2, 0.55], [150, 0.2, 0.45]];
/** Height of the floor somebody stands on: booth floor, checking platform, kerb of an island, step of the rest shed, ground. */
const floor = (id, x, z) => { const isle = Math.abs(x) < 16.7 && z > -6.6 && z < 10.6; return /window|clerk/.test(id) && isle ? 0.5 : /platform/.test(id) ? 1.97 : isle ? 0.38 : /bench/.test(id) ? 0.19 : 0.1; };

export class Staff {
  /** h = the gate as drawn. Everyone hangs in one group on `root`, one instanced mesh for each limb. */
  constructor(root, h, { sunDir, dark }) {
    this.group = new THREE.Group(); root.add(this.group); this.crowd = new Crowd(this.group, sunDir, dark); this.at = h.root.position.clone(); this.moves = []; this.crew = []; const ry = h.ry; const o = new THREE.Vector3(); const place = (x, z) => o.set(x, 0, z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, ry).add(this.at) && [o.x, o.z];
    this.list = [...PEOPLE.both, ...PEOPLE[h.eq.real ? 'real' : 'std']].map(([id, x, z, face, pose, kind], i) => {
      const [px, pz] = place(x, z); const w = person({ x: px, y: this.at.y + floor(id, x, z), z: pz, h: face + ry, kind, pose: POSES[pose], top: SHIRT[kind] || OWN[i % 4], legs: kind === 'guard' ? [36, 0.26, 0.32] : [214, 0.2, 0.22], hat: HAT[kind], skin: i, size: 0.97 + ((i * 7) % 5) * 0.015 }); w.lit = !/window|clerk/.test(id) || Math.abs(x) > 16.7;
      const walk = (steps) => this.moves.push(new Routine(w, steps.map(([a, b, f, p, s]) => ({ to: place(a, b), face: f + ry, pose: POSES[p], wait: s })), () => ((i * 37) % 10) / 10));
      // Two of them walk, always on their own island or path, never over a lane.
      if (id === 'Load checker on the platform') walk([[x, z, 0, 'board', 9], [x, z + 1.5, 0, 'point', 4], [x, z - 1.2, 0, 'board', 7]]); if (id === 'Guard at the turnstile') walk([[x, z, -HP, 'easy', 14], [x, z + 1.3, HP, 'hips', 8]]);
      return w;
    });
  }
  /** Once a frame, after the traffic. Nobody is drawn from far away. */
  tick(dt, camera, motion, show) {
    const c = camera.position; const gate = c.distanceTo(this.at) < FAR; const out = this.crew.filter(({ w }) => Math.hypot(w.x - c.x, w.y - c.y, w.z - c.z) < SEEN); const on = show && (gate || out.length > 0); if (this.group.visible !== on) this.group.visible = on; if (!on) return;
    const step = Math.min(dt, 0.1); if (motion) { if (gate) for (const m of this.moves) m.tick(step); for (const q of out) q.move?.tick(step); } else if (this.still === out.length) return;
    this.still = motion ? -1 : out.length; this.crowd.begin(); if (gate) for (const w of this.list) this.crowd.add(w, w.lit); for (const q of out) this.crowd.add(q.w, true); this.crowd.end();
  }
}
