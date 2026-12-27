// Where everything at the gate stands, in the gate's own frame: +z outside, lorries keep left, metres. The checker (design/g3d/placecheck.mjs) and the drawing read the same numbers.
const HP = Math.PI / 2;
/** Islands, clockwise from the inner left corner. Kerb top 0.38. */
export const ISLES = {
  I1: [[-16.6, -5], [-16.6, 9.5], [-12.0, 9.5], [-12.0, -4], [-12.25, -5]],
  I2: [[-7.1, 0.5], [-7.1, 9.2], [-6.5, 10], [-3.6, 10], [-3.0, 9.2], [-3.0, -1.5], [-3.9, -6.5], [-5.7, -6.5], [-6.4, -2.5]],
  I3: [[3.0, -6.5], [3.0, 7], [3.35, 8.2], [4.25, 10.5], [6.7, 10.5], [7.2, 9.8], [7.2, -6.5]],
  I4: [[12.0, -4], [12.0, 9.5], [16.6, 9.5], [16.6, -4]],
};
/** Barriers: pivot, boom length towards +x, rest post. Pivot height 1.24 as today. */
export const ARMS = [{ x: -12.45, z: 4.6, len: 5.6, rest: -6.9 }, { x: -3.35, z: 4.6, len: 6.65, rest: 3.25 }, { x: 6.85, z: 4.6, len: 5.55, rest: 12.35 }];
/** Number-plate cameras: lens, the point it looks at, name in the security list. */
export const CAMS = [
  { id: 1, zone: 'GATE', name: 'CAM-GATE-1', at: [-12.9, 3.7, 0.4], to: [-9.75, 1.25, 6.6] }, { id: 2, zone: 'GATE', name: 'CAM-GATE-2', at: [-3.3, 3.7, 0.4], to: [-0.15, 1.25, 6.6] }, { id: 3, zone: 'GATE', name: 'CAM-GATE-3', at: [6.1, 3.7, 9.4], to: [9.45, 1.25, 3.2] },
  { id: 5, zone: 'WB', name: 'CAM-WB-1', at: [-3.3, 3.7, -0.5], to: [0, 1.5, -12], pole: 2 }, { id: 6, zone: 'WB', name: 'CAM-WB-2', at: [-15.3, 3.7, -8.8], to: [-22, 1.5, -13] }, { id: 7, zone: 'WB', name: 'CAM-WB-3', at: [43.6, 3.7, -8.6], to: [35, 1.5, -13] },
];
/** Pole a camera hangs on: 0.49 m behind the lens. */
export const poleOf = ({ at, to }) => { const l = Math.hypot(to[0] - at[0], to[2] - at[2]); return [at[0] - ((to[0] - at[0]) / l) * 0.486, at[2] - ((to[2] - at[2]) / l) * 0.486]; };
const T = (id, kind, x, z, ry, w, d, h, o = {}) => ({ id, kind, x, z, ry, w, d, h, y: 0.38, ...o });
/** Things on the ground, the same at both kinds of site. Footprint w × d is in the thing's own frame, `off` shifts it. */
export const COMMON = [
  T('Column left', 'col', -15, 0, 0, 2.2, 2.2, 8.4, { y: 0 }), T('Column right', 'col', 15, 0, 0, 2.2, 2.2, 8.4, { y: 0 }),
  ...ARMS.flatMap((a, i) => [T(`Barrier cabinet ${i + 1}`, 'cab', a.x, a.z, 0, 0.42, 0.36, 1.1), T(`Boom rest ${i + 1}`, 'rest', a.rest, a.z, 0, 0.2, 0.2, 1.2)]),
  ...CAMS.filter((c) => !c.pole).map((c) => { const [x, z] = poleOf(c); const out = Math.abs(x) > 17 || z < -7; return T(`Camera pole ${c.name}`, 'campole', x, z, 0, 0.34, 0.34, 3.9, { cam: c.id, y: out ? 0.1 : 0.38 }); }),
  T('Signal 1 in', 'signal', -6.9, 3.8, 0, 0.42, 0.34, 2.95, { lamp: 's1' }), T('Signal 2 in', 'signal', 3.45, 3.8, 0, 0.42, 0.34, 2.95, { lamp: 's2in' }), T('Signal 2 out', 'signal', -3.4, 5.08, Math.PI, 0.42, 0.34, 2.95, { lamp: 's2out' }), T('Signal 3 out', 'signal', 6.8, 5.4, Math.PI, 0.42, 0.34, 2.95, { lamp: 's3' }),
  T('Booth A, way in', 'booth', -5.25, 7.3, Math.PI, 3.39, 3.7, 2.95, { off: [-0.125, 0], sign: 'ENTRY - SHOW ORDER SLIP' }), T('Booth B, way out', 'booth', 4.9, 1.6, 0, 3.39, 3.7, 2.95, { off: [-0.125, 0], sign: 'EXIT - WEIGHT SLIP AND SEAL' }),
  T('Help point, lane 2 in', 'help', 3.45, 6.75, -HP, 0.5, 0.5, 1.62), T('Help point, lane 2 out', 'help', -3.45, 2.0, HP, 0.5, 0.5, 1.62),
  T('Checking platform', 'deck', 6.55, -4.95, HP, 4.9, 1.15, 3.1, { len: 3, off: [-0.95, 0] }),
  T('Fire point', 'fire', -14.1, -3.7, 0, 1.6, 0.5, 1.9), T('Convex mirror', 'mirror', 13.1, -3.4, 0.5, 0.3, 0.3, 3.2),
  T('Hazard plate I1', 'hazard', -12.85, 9.2, 0, 0.35, 0.1, 1.5), T('Hazard plate I2', 'hazard', -5.05, 9.75, 0, 0.35, 0.1, 1.5), T('Hazard plate I3', 'hazard', 4.7, 10.1, 0, 0.35, 0.1, 1.5), T('Hazard plate I4', 'hazard', 12.85, 9.2, 0, 0.35, 0.1, 1.5), T('Hazard plate I3 inner', 'hazard', 4.2, -6.2, Math.PI, 0.35, 0.1, 1.5), T('Hazard plate I2 inner', 'hazard', -4.8, -6.2, Math.PI, 0.35, 0.1, 1.5),
  ...[[-12.4, 9.2], [-6.4, 9.6], [-3.75, 9.6], [6.6, 10.1], [12.4, 9.2], [16.2, 9.2], [-16.2, 9.2]].map(([x, z], i) => T(`Bollard ${i + 1}`, 'bollard', x, z, 0, 0.17, 0.17, 1.0)),
  T('Safety board', 'board', -14.4, 8.7, 0, 2.6, 0.2, 2.75, { cell: 'ppe' }), T('Rates and rules board', 'board', 14.4, 8.7, 0, 2.6, 0.2, 2.75, { cell: 'rules' }),
  T('Turnstile', 'turnstile', -18.35, 0.4, 0, 1.9, 1.7, 2.6, { y: 0.1 }), T('Wicket gate', 'wicket', -20.6, 0.4, 0, 2.1, 0.12, 2.1, { y: 0.1 }),
];
/** What differs: the holding yard side, walls, rest area. */
export const LOCAL = {
  std: [
    T('Call board', 'call', -18.3, 26.8, -Math.PI / 4, 5.1, 0.6, 5.3, { y: 0 }), T('Light mast 1', 'mast', -20.5, 49.6, 0, 1.1, 1.1, 12.4, { y: 0, turn: 0.5 }), T('Light mast 2', 'mast', -63.5, 30.9, 0, 1.1, 1.1, 12.4, { y: 0, turn: Math.PI }), T('Light mast 3', 'mast', 17.4, 27, 0, 1.1, 1.1, 12.4, { y: 0, turn: HP }),
    T("Drivers' rest shed", 'shed', -40, 23.4, 0, 10.2, 5.2, 3.4, { y: 0, off: [0, 0.2] }), T('Toilet block', 'toilet', -42.5, 14, 0, 6, 4, 3, { y: 0 }), T('Token window', 'kiosk', -32.6, 24.6, 0, 0.6, 0.5, 1.7, { y: 0.1 }), T('Notice board', 'notice', -29.5, 24.4, 0, 2.4, 0.3, 2.3, { y: 0.1 }),
    T('Motorcycle stand', 'bikes', -31.5, 5.6, 0, 9.4, 2.9, 2.6, { y: 0.1, n: 7 }), T('Height gauge, yard way in', 'gauge', -82.45, 53.2, 0, 8.6, 0.5, 5.6, { y: 0, span: 8.1, h: 4.5, over: 1 }), T('Height gauge, main mouth', 'gauge', 0.6, 50.4, 0, 8.6, 0.5, 5.6, { y: 0, span: 8.1, h: 4.5, over: 1 }),
    T('Planter right', 'planter', 21.2, 5.4, 0, 6.4, 1.4, 0.5, { y: 0 }), T('Flag post 1', 'flag', 19.4, 7.4, 0, 0.5, 0.5, 9, { y: 0 }), T('Flag post 2', 'flag', 23, 7.4, 0, 0.5, 0.5, 9, { y: 0 }), T('Yard board', 'post', -89.4, 54.4, 0, 2.6, 0.2, 3.4, { y: 0, cell: 'yard' }), T('Speed plate', 'speed', 13.2, 48.6, 0, 0.7, 0.12, 2.6, { y: 0 }),
  ],
  real: [
    T('Call board', 'call', -25.5, 11.9, -Math.PI / 4, 5.1, 0.6, 5.3, { y: 0 }), T('Light mast 1', 'mast', -31.5, 12.6, 0, 1.1, 1.1, 12.4, { y: 0, turn: 0 }), T('Light mast 2', 'mast', -78, 11.6, 0, 1.1, 1.1, 12.4, { y: 0, turn: 0 }), T('Light mast 3', 'mast', 19.5, 21, 0, 1.1, 1.1, 12.4, { y: 0, turn: HP }),
    T("Drivers' rest shed", 'shed', -43, 6.2, 0, 10.2, 5.2, 3.4, { y: 0, off: [0, 0.2] }), T('Toilet block', 'toilet', -54, 5.4, 0, 6, 4, 3, { y: 0 }), T('Token window', 'kiosk', -35.7, 7.4, 0, 0.6, 0.5, 1.7, { y: 0.1 }), T('Notice board', 'notice', -33, 7.2, 0, 2.4, 0.3, 2.3, { y: 0.1 }),
    T('Motorcycle stand', 'bikes', -27.4, 4.4, 0, 6.8, 2.9, 2.6, { y: 0.1, n: 5 }), T('Height gauge, approach', 'gauge', -106.9, 30, -HP, 10.6, 0.5, 5.6, { y: 0, span: 10.1, h: 4.5, over: 1 }),
    T('Planter right', 'planter', 20.2, 3.2, 0, 5.4, 1.4, 0.5, { y: 0 }), T('Flag post 1', 'flag', 18.6, 5.4, 0, 0.5, 0.5, 9, { y: 0 }), T('Flag post 2', 'flag', 21.8, 5.4, 0, 0.5, 0.5, 9, { y: 0 }), T('Yard board', 'post', -109.8, 22.2, -HP, 2.6, 0.2, 3.4, { y: 0, cell: 'yard' }), T('Speed plate', 'speed', -103.5, 35.6, -HP, 0.7, 0.12, 2.6, { y: 0 }),
  ],
};
/** Walls ('wall' precast, 2.4 high) and fences ('mesh', 2.2 high) as runs of points; `gate` is a pair of closed swing leaves. */
export const EDGES = {
  std: [['mesh', [[-86.6, 51.9], [-86.6, 30.2], [-46.6, 30.2], [-46.6, 0.4], [-21.9, 0.4]]], ['mesh', [[14.6, 51.9], [14.6, 9.6]]], ['wall', [[-14, 52], [-4.6, 52]]], ['mesh', [[-17.35, 0.4], [-16.65, 0.4]]], ['wall', [[16.65, 0.4], [87, 0.4]]]],
  real: [['wall', [[-108, 0.4], [-21.9, 0.4]]], ['mesh', [[-17.35, 0.4], [-16.65, 0.4]]], ['wall', [[16.65, 0.4], [24, 0.4], [24, 24.6]]], ['gate', [[24, 25], [24, 35]]], ['wall', [[24, 35.4], [30, 38]]]],
};
/** Places in the holding yard. */
export const YARD = { std: { z: [46, 42, 38, 34], at: [[-25.5, -43.5], [-25.5, -43.5], [-25.5, -43.5], [-25.5, -43.5]], bulk: 3 }, real: { z: [23.4, 19.4, 15.4], at: [[-41.5, -59.5], [-46.5, -64.5], [-49.5, -67.5]], bulk: 2 } };
export const things = (real) => [...COMMON, ...LOCAL[real ? 'real' : 'std']];
/** Where people stand: [id, x, z, facing (0 = +x), pose, kind]. */
export const PEOPLE = {
  both: [['Guard at the way-in window', -5.4, 7.2, Math.PI, 'type', 'guard', 'sit'], ['Guard at the first arm', -11.6 - 0.75, 6.4, 0, 'halt', 'guard'], ['Weight slip clerk', 4.95, 1.65, 0, 'type', 'officer', 'sit'], ['Load checker on the platform', 6.6, -4.6, 0, 'board', 'worker'], ['Yard marshal', -4.1, 3.4, 0.3, 'radio', 'worker'], ['Guard at the turnstile', -17.1, 2.2, HP * -1, 'easy', 'guard']],
  std: [['Driver at the token window', -32.6, 25.5, HP, 'stand', 'driver'], ['Driver on the bench 1', -43.2, 22.05, -HP, 'sit', 'driver'], ['Driver on the bench 2', -40.4, 22.05, -HP, 'sit', 'driver'], ['Driver squatting by his lorry', -50.4, 31.5, 0.4, 'squat', 'driver'], ['Driver reading the board', -27.4, 31.2, 0.8, 'hips', 'driver'], ['Yard marshal 2', -22.6, 31.6, 2.4, 'point', 'worker']],
  real: [['Driver at the token window', -35.7, 8.3, HP, 'stand', 'driver'], ['Driver on the bench 1', -46.2, 4.85, -HP, 'sit', 'driver'], ['Driver on the bench 2', -43.4, 4.85, -HP, 'sit', 'driver'], ['Driver squatting by his lorry', -60.4, 12.6, 0.4, 'squat', 'driver'], ['Driver reading the board', -36, 11.8, 0.2, 'hips', 'driver'], ['Yard marshal 2', -34.4, 13.2, 2.4, 'point', 'worker']],
};
