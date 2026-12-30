// Failure chains: what the what-if engine's feedback loops did, told as a story a
// shift can follow. One effect sets off the next: the fan runs out of room, air
// falls short at the kiln inlet, sulphur and CO rise, meal turns sticky, the riser
// narrows, and the fan has still less room. The physics is in whatif.js; nothing
// here changes a result.
import { EDGE, OUTS, outsFor, ragOf, simulate } from './whatif';

/* Each stage: where it shows, its name and its short name for a tag on the model, what it means in plain words, which earlier stages can set it off. */
const STAGE = {
  fan: { tag: 'ID fan full', zone: 'preheater', name: 'The ID fan runs out of room', text: 'The kiln asks for more gas than the fan can draw.', val: (v) => `up to ${v.toFixed(0)}% asked for`, by: ['riser', 'cool'] },
  o2: { tag: 'Air runs short', zone: 'preheater', name: 'Air runs short at the kiln inlet', text: 'The gas the fan cannot draw is air the fire does not get.', val: (v) => `O₂ down to ${v.toFixed(1)}%`, by: ['fan'] },
  co: { tag: 'Fuel unburnt', zone: 'kiln', name: 'Fuel leaves the kiln unburnt', text: 'Without enough air part of the fuel turns to CO, and its heat is lost.', val: (v) => `CO up to ${v.toFixed(2)}%`, by: ['o2'] },
  cold: { tag: 'Burning zone cools', zone: 'kiln', name: 'The burning zone cools', text: 'The lost heat cannot be replaced while the fan is full.', val: (v) => `down to ${v.toFixed(0)} °C`, by: ['co', 'o2'] },
  lime: { tag: 'Free lime high', zone: 'kiln', name: 'Free lime goes over target', text: 'A cooler, shorter fire leaves lime unburnt.', val: (v) => `up to ${v.toFixed(2)}%`, by: ['cold', 'o2'] },
  dust: { tag: 'Dusty clinker', zone: 'cooler', name: 'The clinker turns dusty', text: 'Under-burnt clinker falls to powder instead of nodules.', val: (v) => `${v.toFixed(0)} points more dust`, by: ['cold'] },
  cool: { tag: 'Cooler loses heat', zone: 'cooler', name: 'The cooler gives back less heat', text: 'Dust lets the air through in one place, so the kiln needs more fuel and more gas.', val: (v) => `down to ${v.toFixed(1)}%`, by: ['dust'] },
  so3: { tag: 'Hot meal sticky', zone: 'preheater', name: 'The hot meal turns sticky', text: 'Sulphur boils off in the kiln and comes back in the meal, more of it when air is short.', val: (v) => `SO₃ up to ${v.toFixed(1)}%`, by: ['o2'] },
  riser: { tag: 'Riser narrows', zone: 'preheater', name: 'Build-up narrows the riser', text: 'Sticky meal sets on the walls. A narrower duct needs more draft, so the fan has still less room.', val: (v) => `up to ${v.toFixed(0)}% closed`, by: ['so3'] },
  block: { tag: 'Cyclone at risk', zone: 'preheater', name: 'A cyclone is likely to block', text: 'The chance for the day passes one in three.', val: (v) => `up to ${v.toFixed(0)}% a day`, by: ['riser', 'so3'] },
  trip: { tag: 'Kiln stopped', zone: 'kiln', name: 'The bottom cyclone blocks and the kiln stops', text: 'Hot meal has to be cleared by hand before the kiln can start again.', val: (v) => `about ${v.toFixed(0)} h down`, by: ['riser', 'block'] },
};
const AFTER = [['cstock', 'clksilo', 'Clinker stock runs low', 'The cement mills live on stock while the kiln is down.', 15], ['silo', 'cementsilo', 'Cement stock runs low', 'Lorries start to wait.', 20]];

/** What the model does with these moves and upsets, as a chain. Null when nothing sets one off. */
export function chainOf(B, levers, shocks, hours) {
  const s = simulate(B, levers, shocks, hours); if (!s.chain.length) return null;
  const raw = s.chain.map((c) => ({ ...STAGE[c.id], id: c.id, t: c.t, val: STAGE[c.id].val(c.v) }));
  if (s.trips.length) for (const [id, zone, name, text, lim] of AFTER) { const i = s.S[id].findIndex((v, k) => s.t[k] >= s.trips[0] && v < lim); if (i >= 0 && s.S[id][0] >= lim) raw.push({ id, tag: name, zone, name, text, t: s.t[i], val: `${s.S[id][i].toFixed(0)}% full`, by: ['trip'] }); }
  const list = raw.map((c, i) => ({ c, i })).sort((a, b) => a.c.t - b.c.t || a.i - b.i).map((x) => x.c);
  // Each stage names the latest earlier stage that can have set it off; the first of a kind comes from outside.
  list.forEach((c, i) => { c.from = [...c.by].map((id) => list.findIndex((q, j) => j < i && q.id === id)).filter((j) => j >= 0).sort((a, b) => b - a)[0] ?? null; });
  const loop = list.some((c) => c.id === 'riser') && list.some((c) => c.id === 'fan') ? 'Build-up takes draft, less draft means less air, and less air means more build-up. Left alone it speeds up.' : list.some((c) => c.id === 'cool') ? 'A cooler fire makes dust, dust costs heat, and lost heat cools the fire again.' : null;
  return { list, loop, trips: s.trips, first: list[0].t, last: list[list.length - 1].t };
}

/** The latest hour at which `move` still keeps the kiln running to the end of the window. Null when it is not needed or never enough. */
export function timeLeft(B, levers, shocks, hours, move) {
  const s = simulate(B, levers, shocks, hours); if (!s.trips.length) return null;
  const ok = (at) => !simulate(B, levers, shocks, hours, 48, undefined, { at, levers: move }).trips.length;
  if (!ok(0)) return null; let lo = 0; let hi = s.trips[0]; for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; } return lo;
}

/* ── How much upset the plant can take ──────────────────────────────────── */
const UPSETS = ['leak', 'sul', 'coat', 'moist', 'late', 'dem', 'glass'];
const RANK = { normal: 0, warning: 1, critical: 2 };
/** True when no chain starts and no hard limit is passed that the plant is not already past today. */
function holds(B, levers, shocks, hours, was) {
  const s = simulate(B, levers, shocks, hours, 24); if (s.chain.length) return false;
  return outsFor(B).every((o) => !o.guard || was[o.id] || s.S[o.id].every((v) => ragOf(o, B, v) !== 'critical'));
}
/** For each upset, the largest one the plant absorbs: as it runs today, and with the moves in place. */
export function roomLeft(B, levers, hours, extra = {}) {
  const base = simulate(B, {}, {}, hours, 24); const was = Object.fromEntries(OUTS.filter((o) => o.guard && base.S[o.id]).map((o) => [o.id, base.S[o.id].some((v) => RANK[ragOf(o, B, v)] > 1)]));
  const top = (x, lev, sh) => { const n = Math.round((x.max - x.min) / x.step); let lo = 0; let hi = n + 1; if (!holds(B, lev, sh, hours, was)) return 0; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (holds(B, lev, { ...sh, [x.id]: (sh[x.id] || 0) + m * x.step }, hours, was)) lo = m; else hi = m; } return +(lo * x.step).toFixed(2); };
  return B.shocks.filter((x) => UPSETS.includes(x.id) && !extra[x.id]).map((x) => ({ id: x.id, label: x.label, unit: x.unit, dp: x.step < 1 ? 1 : 0, max: x.max, today: top(x, {}, {}), plan: top(x, levers, extra) }));
}
export { EDGE };
