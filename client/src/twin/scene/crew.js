// People at work in the plant, so that a machine can be read against a person.
// Nobody is placed by hand: each machine asks for a few people, and they get
// open ground beside it, clear of walls, belts and lorry lanes, found from what is
// drawn. Roles only: no names, no faces, no numbers, and nobody is counted.
import { rng } from '../model/signals';
import { solids, tops } from './level';
import { POSES, Routine, person } from './people';

/** People beside each kind of machine: [how many stand, how many walk a round, pairs in talk]. */
const NEED = { crusher: [1, 0, 0], vrm: [1, 1, 0], preheater: [1, 0, 1], kiln: [1, 2, 0], cooler: [1, 1, 0], ballmill: [1, 1, 1], baghouse: [1, 0, 0], silo: [0, 1, 0], compressors: [1, 0, 0], coolingtower: [1, 0, 0], power: [1, 1, 0], substation: [1, 0, 0], ccr: [0, 2, 1], office: [0, 2, 1], water: [1, 0, 0], stack: [1, 0, 0], pumps: [1, 0, 0], solar: [0, 1, 0], stockpile: [1, 0, 0], packer: [0, 1, 0], gate: [0, 0, 0] };
const LOOK = [{ top: [212, 0.36, 0.28], hat: [48, 0.9, 0.5] }, { top: [24, 0.6, 0.42], hat: [48, 0.9, 0.5] }, { top: [212, 0.3, 0.34], hat: [214, 0.6, 0.42] }, { top: [205, 0.14, 0.55], hat: [44, 0.06, 0.88], kind: 'officer' }]; const STILL = ['board', 'radio', 'hips', 'board', 'easy', 'point'];
const ROOM = 0.7; const LANE = 3.4;

/** Places round a machine, 2 and 4 metres off its outline, and further out for whoever wants to see all of it: [x, z, way the machine lies, side, metres off]. */
function round(box) {
  const out = []; for (const off of [2, 4, 9, 15]) { const x0 = box.min.x - off; const x1 = box.max.x + off; const z0 = box.min.z - off; const z1 = box.max.z + off; const nx = Math.min(14, Math.max(3, Math.round((x1 - x0) / 5))); const nz = Math.min(14, Math.max(3, Math.round((z1 - z0) / 5)));
    for (let i = 1; i < nx; i++) { const x = x0 + ((x1 - x0) * i) / nx; out.push([x, z1, Math.PI / 2, `s${off}`, off], [x, z0, -Math.PI / 2, `n${off}`, off]); } for (let i = 1; i < nz; i++) { const z = z0 + ((z1 - z0) * i) / nz; out.push([x1, z, Math.PI, `e${off}`, off], [x0, z, 0, `w${off}`, off]); } } return out;
}

/** Everyone in the plant, list: [{ w: person, move: Routine or null }], and `open`: the clear ground found beside each machine, by its id. `hs` the machines as built, `lanes` the lorry lanes, `root` what is drawn. */
export function crew(hs, lanes, root, skip) {
  const list = []; const open = new Map(); const spots = hs.map((h) => (NEED[h.eq.model] ? round(h.box) : [])); const pts = []; const D = [[0, 0], [ROOM, 0], [-ROOM, 0], [0, ROOM], [0, -ROOM]]; for (const S of spots) for (const [x, z] of S) for (const [a, b] of D) pts.push(x + a, z + b); if (!pts.length) return { list, open };
  const y = tops(solids(root, skip), pts, { max: 1e6, min: -1 }); const near = new Map(); const key = (x, z) => `${Math.round(x / 8)}|${Math.round(z / 8)}`; for (const L of Object.values(lanes || {})) for (let i = 0; i <= L.n; i += 2) { const k = key(L.x[i], L.z[i]); (near.get(k) || near.set(k, []).get(k)).push(L.x[i], L.z[i]); }
  const busy = (x, z) => { for (const a of [-8, 0, 8]) for (const b of [-8, 0, 8]) { const q = near.get(key(x + a, z + b)); if (q) for (let i = 0; i < q.length; i += 2) if (Math.hypot(q[i] - x, q[i + 1] - z) < LANE) return true; } return false; }; let k = 0; const used = [];
  hs.forEach((h, n) => {
    const all = spots[n].map(([x, z, face, side, off]) => { let lo = 1e9; let hi = -1e9; for (let j = 0; j < 5; j++) { const v = y[k * 5 + j]; if (!(v > -0.4 && v < 0.6)) hi = 1e9; lo = Math.min(lo, v); hi = Math.max(hi, v); } const at = { x, z, y: y[k * 5], face, side, off, ok: hi - lo < 0.14 }; k += 1; return at; }).filter((q) => q.ok && !busy(q.x, q.z));
    open.set(h.eq.id, all); const S = all.filter((q) => q.off < 5); const need = NEED[h.eq.model]; if (!need || !S.length) return; const r = rng(`crew${h.eq.id}`); const free = () => { const F = S.filter((q) => !used.some((u) => Math.hypot(u.x - q.x, u.z - q.z) < 2.6)); const q = F[Math.floor(r() * F.length)]; if (q) used.push(q); return q; };
    const who = (q, o = {}) => { const L = LOOK[o.look ?? (/ccr|office/.test(h.eq.model) ? (r() < 0.6 ? 3 : 0) : Math.floor(r() * 3))]; const w = person({ x: q.x, y: q.y, z: q.z, h: q.face, kind: 'worker', legs: [214, 0.2, 0.22], skin: Math.floor(r() * 4), size: 0.96 + r() * 0.07, ...L, ...o }); w.lit = true; return w; };
    for (let i = 0; i < need[0]; i++) { const q = free(); if (!q) return; const p = STILL[Math.floor(r() * STILL.length)]; const w = who(q, { pose: POSES[p] }); list.push({ w, move: new Routine(w, [{ pose: POSES[p], wait: 9 + r() * 9, face: q.face }, { pose: POSES.stand, wait: 4 + r() * 4, face: q.face + 0.7 }], r) }); }
    // A round: up and down one side of the machine, looking at it at each end.
    for (let i = 0; i < need[1]; i++) { const a = free(); if (!a) return; const line = S.filter((q) => q.side === a.side && q !== a); let b = null; for (const q of line.sort((u, v) => Math.hypot(u.x - a.x, u.z - a.z) - Math.hypot(v.x - a.x, v.z - a.z))) { const step = Math.hypot(q.x - (b || a).x, q.z - (b || a).z); if (step > 7.5) break; b = q; if (Math.hypot(b.x - a.x, b.z - a.z) > 22) break; } const w = who(a, { pose: POSES.board }); list.push({ w, move: b ? new Routine(w, [{ to: [a.x, a.z, a.y], pose: POSES.board, wait: 5 + r() * 6, face: a.face }, { to: [b.x, b.z, b.y], pose: r() < 0.5 ? POSES.radio : POSES.point, wait: 4 + r() * 6, face: b.face }], r) : null }); }
    for (let i = 0; i < need[2]; i++) { const q = free(); if (!q) return; const ux = Math.cos(q.face + Math.PI / 2) * 0.58; const uz = -Math.sin(q.face + Math.PI / 2) * 0.58; for (const s of [-1, 1]) { const w = who({ ...q, x: q.x + ux * s, z: q.z + uz * s }, { pose: POSES[s > 0 ? 'hips' : 'easy'] }); w.h = Math.atan2(uz * s, -ux * s); list.push({ w, move: null }); } }
  });
  return { list, open };
}
