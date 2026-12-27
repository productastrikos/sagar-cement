// The gate as one reading of the simulation. The lamps, the light boards, the
// lane pictures and the gate card all use it, so they can never disagree.
import { CAMS } from './gateplan';

const cam = (n) => CAMS.find((c) => c.name === n);
/** The three lanes. `at` is the lens of the number-plate camera and `to` the point it looks at, gate frame, metres. */
export const LANES = [['in', 'Cement in', 'CAM-GATE-1', 19], ['mid', 'Materials in', 'CAM-GATE-2', 19], ['out', 'Out', 'CAM-GATE-3', 19]].map(([id, name, c, fov]) => ({ id, name, cam: c, at: cam(c).at, to: cam(c).to, fov }));

const LINE = { in: (t) => t.plan === 'dispatch' && t.leg === 1, mid: (t) => t.plan === 'material' && t.leg === 1, out: (t) => t.plan === 'dispatch' && t.leg === 14 && t.via === 'WB-3' };
/** The lorry that stands at the line of a lane now. */
export const atLine = (sim, lane) => sim.trucks.find((t) => t.v === 0 && LINE[lane](t)) || null;

const COMES = { in: 'I0', mid: 'I1', out: 'G3' }; const PAST = { in: ['T'], mid: ['M', 'E1'], out: ['E3'] }; // the lane before the arm and those behind it
/** The lorry that may go, from the moment it is cleared until its tail is 6 m past the arm. `armed` alone will not do: it stays on a lorry until it is far away. */
const through = (sim, lane) => sim.trucks.find((t) => { if (t.armed !== lane) return false; const e = t.route.find((q) => PAST[lane].includes(q.lane.id)); return !!e && t.d - e.off < 6 + t.L; }) || null;
const OPEN = 0.9; const SHUT = 0.02; // how far an arm is up, 0 to 1
/** The last lane on a lorry's way. */
const last = (t) => t.route[t.route.length - 1]?.lane.id;
/** The first lorry on its last 40 m to a line. */
const coming = (sim, lane) => sim.trucks.filter((t) => last(t) === COMES[lane] && t.end - t.d < 40).sort((a, b) => b.d - a.d)[0] || null;

/**
 * What the gate is doing now.
 *   lanes    in, mid, out: { truck, atLine, arm 0..1, go (green lamp), shut (arm down), outward, hold, state }
 *            state: 'free' nobody, 'coming' on its last 40 m, 'reading' at the line, 'held' at the line and must wait, 'go' cleared and passing
 *   calls    newest first, at most three: { token, plate, id }
 *   waiting  parked in the holding yard and not called: { Bag, Bulk }
 *   rows     holding yard, front first: { id, kind, places, ids }
 */
export function gateView(sim) {
  const lanes = Object.fromEntries(LANES.map(({ id }) => {
    const arm = sim.arm[id]; const free = through(sim, id); const line = atLine(sim, id); const truck = free || line || coming(sim, id); const outward = id === 'out' || !!(free && free.route.some((e) => e.lane.id === 'E1')); // lane 2 works both ways
    return [id, { id, truck, atLine: line, arm, go: !!free && arm > OPEN, shut: arm < SHUT, outward, hold: line?.hold || null, state: free ? 'go' : line ? (line.hold ? 'held' : 'reading') : truck ? 'coming' : 'free' }];
  }));
  const parked = sim.trucks.filter((t) => t.leg === -1);
  return { lanes, calls: (sim.calls || []).slice(0, 3), waiting: { Bag: parked.filter((t) => t.kind === 'Bag').length, Bulk: parked.filter((t) => t.kind === 'Bulk').length }, rows: (sim.rows || []).map((r) => ({ id: r.id, kind: r.kind, places: r.at.length, ids: r.line.map((t) => t.id) })) };
}

/* ── The line, run forward on paper ─────────────────────────────────────
   Minutes are those a waiting lorry counts: standing time at the works.
   Figures marked M were measured in this simulation. */
/** Change-over at a bay, minutes. std: `off` last bag to bay empty (ropes and tarpaulin are done in the bay), `way` call to first bag. real (Gudipadu, long drive): `gap` last bag to next first bag, `way` call to first bag, `early` the share of a load that is still to go when the next lorry is called. `up` = minutes until the lorry behind stands at the head. */
export const BAY = { std: { off: { Bag: 6.2, Bulk: 2.6 }, way: { Bag: 7.3, Bulk: 8 }, up: 1 }, real: { gap: { Bag: 14.5, Bulk: 11.7 }, way: { Bag: 19, Bulk: 15 }, early: 0.45, up: 0.7 } }; // M
/** From the call in the holding yard to the head of the line inside, and the least time between two calls (lane 1 takes one lorry at a time). */
export const LET = { std: { way: 6, gap: 3 }, real: { way: 7, gap: 3 } }; // M
export const RATED = { Bag: 120, Bulk: 200 }; // t/h, server/domain/site.js yard.bays[].tph
export const LOAD_T = { Bag: 28.75, Bulk: 29 }; // mean order in model/trucks.js
/** After the last bag, minutes on the lorry's own clock: ropes, drive, full weighing, invoice and seal. */
export const TAIL = { std: { Bag: 12, Bulk: 9 }, real: { Bag: 14, Bulk: 11 } }; // M
export const FREE = 120; export const RATE = 1500; // minutes, rupees per lorry-hour (server/kpi/factoryKpis.js y.detention)

/**
 * Run the line forward on paper. state: { real, bays: [{id, kind, open, tph, end, full}], file: [{id, kind, order, min, at, yard}] }
 *   end   minutes until the last bag of the lorry in the bay (null = empty), full = minutes a whole load takes there
 *   at    minutes until this lorry could stand at the head if nobody were ahead; yard = still in the holding yard (called by kind, two inside for each open bay)
 * opt: { by: 'file' | 'kind', off, gap, open: [ids], rate: {id: tph}, start: {id: min} }
 * Returns the lorries with bay, call, load, end, out (minutes from now) and total (own minutes at the way out).
 */
export function paper(state, opt = {}) {
  const real = !!state.real; const K = real ? BAY.real : BAY.std; const off = { ...(K.off || {}), ...(opt.off || {}) }; const by = opt.by || 'file'; const J = real ? LET.real : LET.std;
  const B = state.bays.map((b) => { const open = b.open || (opt.open || []).includes(b.id); const tph = opt.rate?.[b.id] || b.tph || RATED[b.kind] * 0.88; const wait = opt.start?.[b.id] || 0; const end = b.end == null ? null : b.end > 0 ? b.end * (b.tph / tph || 1) : b.end; return { ...b, open, tph, busyTo: end == null ? wait : real ? end : Math.max(0, end + off[b.kind]), early: end == null ? wait : Math.max(0, end - K.early * (b.full || 15)), end }; });
  const head = {}; const out = []; const inside = { Bag: [], Bulk: [] }; for (const b of B) if (b.end > 0) inside[b.kind].push(b.end);
  const place = (q, at) => { const mine = B.filter((b) => b.kind === q.kind); const work = mine.filter((b) => b.open); const L = work.length ? work : mine; const lane = by === 'kind' ? q.kind : 'all'; const t = Math.max(head[lane] || 0, at || 0); let best = null;
    for (const b of L) { const ready = real ? b.early : b.busyTo; const call = Math.max(t, ready); const load = real ? Math.max(call + K.way[q.kind], b.end == null ? 0 : b.busyTo + (opt.gap?.[q.kind] ?? K.gap[q.kind])) : call + K.way[q.kind]; if (!best || call < best.call - 1e-6 || (Math.abs(call - best.call) < 1e-6 && load < best.load)) best = { b, call, load }; }
    const { b, call, load } = best; const full = (q.order / b.tph) * 60; const end = load + full; b.end = end; b.full = full; b.busyTo = real ? end : end + off[b.kind]; b.early = end - (K.early || 0) * full; head[lane] = call + K.up; inside[q.kind].push(end); const tail = (real ? TAIL.real : TAIL.std)[q.kind];
    out.push({ ...q, bay: b.id, call, load, end, out: end + tail, total: q.min + call + 4 - (q.drive || 0) + full + tail }); }; // driving counts at true speed on the lorry's own clock: 4 of the minutes to the bay, `drive` less for one that is not inside yet (M)
  for (const q of state.file) if (!q.yard) place(q, q.at);
  // The holding yard: rows by kind. The next of a kind comes in when fewer than two of that kind are inside for each open bay; first come, first served between rows that both have room.
  const rows = { Bag: state.file.filter((q) => q.yard && q.kind === 'Bag'), Bulk: state.file.filter((q) => q.yard && q.kind === 'Bulk') }; let last = state.busy || 0;
  while (rows.Bag.length + rows.Bulk.length) { let pick = null; for (const k of ['Bag', 'Bulk']) { const q = rows[k][0]; if (!q) continue; const mine = B.filter((b) => b.kind === k); const cap = 2 * (mine.filter((b) => b.open).length || mine.length); const e = [...inside[k]].sort((a, b) => a - b); const room = e.length < cap ? 0 : e[e.length - cap]; const t = Math.max(last, room, q.at || 0); if (!pick || t < pick.t - 1e-6 || (Math.abs(t - pick.t) < 1e-6 && q.id < pick.q.id)) pick = { q, t, k }; } rows[pick.k].shift(); last = pick.t + J.gap; pick.q.come = pick.t; place(pick.q, pick.t + J.way); }
  out.sort((a, b) => a.id - b.id); out.bays = B.map((b) => ({ id: b.id, kind: b.kind, open: b.open, free: real ? b.early : b.busyTo })); return out; // `come` = minutes to the call at the gate, `call` = to the call to the bay; `bays` = when each could take one more
}
/** The kind of lorry the bays will need next: the open bay that is free first once everybody already here has been placed. */
export function wanted(state) { const B = paper(state).bays.filter((b) => b.open); return [...B].sort((a, b) => a.free - b.free)[0] || null; }

const DRIVE = { 4: 0, 3: 2, 2: 2.8, 1: 3.7, 0: 4.5, '-1': 5.5, '-2': 9 }; // M
/** The state of the running simulation, with or without the holding yard (legs -2 on the road, -1 in the yard, 0 called or in line, 1 at the arm, 2 and 3 on WB-2, 4 inside). */
export function fromSim(sim) {
  const T = sim.trucks.filter((t) => t.plan === 'dispatch'); const real = !!sim.net.real; const F = 0.1; const hold = !!sim.rows; // page seconds to standing minutes: PACE / 60
  const bays = sim.bays.map((b) => { const t = b.truck; let end = null; const full = t ? (t.order / b.tph) * 60 : 15; if (t) end = t.leg <= 6 ? (t.leg <= 5 ? 5 : 2) + full : t.loading ? (Math.max(0, t.goal - t.load) / b.tph) * 60 : -(real ? 0 : t.leg === 8 || t.leg === 9 ? (t.sheeting ? t.sheeting - t.dwell * F : 0) : 5.5); if (b.next && real) { const n = b.next; const f2 = (n.order / b.tph) * 60; end = Math.max((end ?? 0) + BAY.real.gap[b.kind], 6) + f2; return { id: b.id, kind: b.kind, open: b.open, tph: b.tph, end, full: f2 }; } return { id: b.id, kind: b.kind, open: b.open, tph: b.tph, end, full }; });
  const file = T.filter((t) => t.leg <= 4).sort((a, b) => (hold ? (a.leg < 0) - (b.leg < 0) : 0) || a.id - b.id).map((t) => { const yard = t.leg < 0; const at = yard ? (t.leg === -1 ? 0 : 1.5 + Math.max(0, (t.stop - t.d) / 5) * F) : t.leg >= 4 ? Math.max(0, (t.stop - t.d) / 3.5) * F : t.leg >= 2 ? 3 : t.leg === 1 ? 5 : 7 + Math.max(0, (t.stop - t.d) / 5) * F * (hold ? 0.3 : 1); return { id: t.id, no: t.token, kind: t.kind, order: t.order, min: t.min, at, yard, plate: t.plate, grade: t.grade, leg: t.leg, drive: DRIVE[t.leg] || 0 }; });
  if (hold) { const seen = T.filter((t) => t.leg > 1 && t.leg <= 4).map((t) => t.id); file.sort((a, b) => a.yard - b.yard || (seen.includes(b.id) - seen.includes(a.id)) || (a.leg !== b.leg && !a.yard ? b.leg - a.leg : a.id - b.id)); }
  return { real, bays, file, busy: T.some((t) => t.leg === 0) ? 3 : T.some((t) => t.leg === 1) ? 1.5 : 0 };
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
export const over = (rows) => rows.reduce((a, r) => a + Math.max(0, r.total - FREE), 0);
/**
 * Why the line stands. Put one thing right on paper, run the line again, see how many minutes each waiting lorry gets back.
 * Faults (weighbridge, no cement of the grade, idle bay, slow bay) are named when they cost 3 minutes a lorry or more; habits (single file, tarpaulin tied in the bay) are shown apart, because they cost the same every day and nobody raises an alarm for them.
 */
export function why(state, { silos = {}, wb = { tare: true, gross: true }, need = 3 } = {}) {
  const base = paper(state); const W = mean(base.map((r) => r.load)); const O = over(base); const kinds = new Set(state.file.map((q) => q.kind)); const S = state.real ? BAY.real : BAY.std; const tries = [];
  for (const b of state.bays.filter((q) => !q.open && kinds.has(q.kind))) tries.push({ key: 'idle', fault: true, ids: [b.id], opt: { open: [b.id], rate: { [b.id]: RATED[b.kind] * 0.88 }, start: { [b.id]: 10 } } });
  const slow = state.bays.filter((b) => b.open && kinds.has(b.kind) && b.tph < RATED[b.kind]); if (slow.length) tries.push({ key: 'slow', fault: true, ids: slow.map((b) => b.id), opt: { rate: Object.fromEntries(slow.map((b) => [b.id, RATED[b.kind]])) } });
  if (!state.file.some((q) => q.yard)) tries.push({ key: 'order', ids: [], opt: { by: 'kind' } });
  tries.push({ key: 'sheet', ids: [], opt: state.real ? { gap: { Bag: S.gap.Bag - 4.5, Bulk: S.gap.Bulk - 1 } } : { off: { Bag: S.off.Bag - 4.5, Bulk: S.off.Bulk - 1 } } });
  const checked = tries.map(({ key, fault, ids, opt }) => { const r = paper(state, opt); return { key, fault: !!fault, ids, opt, saved: +(W - mean(r.map((x) => x.load))).toFixed(1), rupees: Math.round(((O - over(r)) / 60) * RATE) }; });
  const dry = [...new Set(state.file.map((q) => q.grade))].filter((g) => silos[g] != null && silos[g] < 5); if (dry.length) checked.unshift({ key: 'grade', fault: true, ids: dry, saved: Infinity, rupees: 0 }); if (!wb.gross) checked.unshift({ key: 'bridge', fault: true, ids: ['WB-3'], saved: Infinity, rupees: 0 }); if (!wb.tare) checked.unshift({ key: 'bridge', fault: true, ids: ['WB-2'], saved: Infinity, rupees: 0 });
  const top = (f) => checked.filter((c) => c.fault === f && c.saved >= need).sort((a, b) => b.saved - a.saved)[0] || null; return { rows: base, wait: W, cause: top(true), habit: top(false), checked, next: wanted(state) };
}

/* ── What the gate card says ───────────────────────────────────────────── */
const list = (a) => a.join(' and ');
/** The cause in words: { key, name, kind, text, act, opt }, or null when nothing is broken. */
export function causeOf(sim) {
  const y = sim.yard || {}; const silos = Object.fromEntries((y.silos || []).map((s) => [s.grade, s.pct])); const down = !sim.wb['WB-3'].up && !sim.reroute; const c = why(fromSim(sim), { silos, wb: { tare: sim.wb['WB-2'].up, gross: !down } }).cause; if (!c) return null; const b = sim.bays.find((q) => q.id === c.ids[0]); const word = b?.kind === 'Bulk' ? 'bulk' : 'bag'; const n = sim.trucks.filter((t) => t.plan === 'dispatch' && t.leg <= 4 && t.leg >= -1 && (b ? t.kind === b.kind : c.ids.includes(t.grade))).length; const open = sim.bays.filter((q) => q.kind === b?.kind && q.open).length;
  if (c.key === 'bridge') return c.ids[0] === 'WB-3' ? { ...c, name: 'Weighbridge down', text: 'WB-3 is down. Loaded lorries cannot be weighed out, so the bays stay full.', act: 'Weigh loaded lorries on WB-1 until WB-3 is back.' } : { ...c, name: 'Weighbridge down', text: 'WB-2 is down. No lorry can be let in.', act: 'Weigh empty lorries on WB-1.' };
  if (c.key === 'grade') return { ...c, name: 'No cement of the grade', text: `No ${list(c.ids)} in the silo. ${n} ${n === 1 ? 'lorry waits' : 'lorries wait'} for it.`, act: 'Offer another grade or a later slot.' };
  if (c.key === 'idle') return { ...c, name: 'Bay idle', kind: b.kind, text: `${b.id} is idle. ${n} ${word} ${n === 1 ? 'lorry waits' : 'lorries wait'} for ${open ? `${open} ${b.kind === 'Bulk' ? 'spout' : open === 1 ? 'packer' : 'packers'}` : 'it'}.`, act: `Open ${b.id}. Loading starts about ${Math.round(c.saved)} min sooner.` };
  return { ...c, name: b.kind === 'Bulk' ? 'Bulk spout slow' : 'Packer slow', kind: b.kind, text: `${b.id} loads ${Math.round(b.tph)} of ${RATED[b.kind]} t/h.`, act: b.kind === 'Bulk' ? 'Check the silo aeration and the spout filter.' : 'Check the packer spouts and the empty-bag supply.' };
}
/** Minutes until each cement lorry is out, from now. `opt` puts something right on paper; `jam` = no loaded lorry can leave. */
function leaving(sim, opt, jam) {
  const S = fromSim(sim); const tail = S.real ? TAIL.real : TAIL.std; const out = new Map(paper(S, opt).map((r) => [r.id, { out: jam ? Infinity : r.out, load: r.load, bay: r.bay }]));
  for (const t of sim.trucks) if (t.plan === 'dispatch' && t.leg > 4 && t.leg < 15) { const rest = t.leg >= 8 ? 0 : ((t.loading ? Math.max(0, t.goal - t.load) : t.order) / (t.bay?.tph || 100)) * 60; out.set(t.id, { out: jam && t.leg < 12 ? Infinity : t.leg >= 12 ? 2 : rest + tail[t.kind] * (t.leg >= 10 ? 0.5 : 1), load: t.leg < 7 ? 5 : 0, bay: t.bayId, loaded: t.leg >= 8 }); } return out;
}
/**
 * Everything on the card but the camera part. Rupees at the demo rate of 1,500 an hour after `free` minutes.
 *   waiting, longest, now (rupees so far), late, over (minutes), cause, next { n, rupees, saves }, rows
 */
export function gateCard(sim) {
  const free = sim.yard?.freeMin || FREE; const T = sim.trucks.filter((t) => t.plan === 'dispatch' && t.leg < 15 && t.leg > -2); const jam = !sim.wb['WB-3'].up && !sim.reroute; const cause = causeOf(sim); const go = leaving(sim, {}, jam); const past = (m) => Math.max(0, m - free);
  const sum = (G) => T.reduce((a, t) => { const o = G.get(t.id); if (!o) return a; const end = t.min + Math.min(120, o.out); return { n: a.n + (t.min <= free && end > free), min: a.min + past(end) - past(t.min) }; }, { n: 0, min: 0 }); const as = sum(go); const fix = cause && (cause.key === 'bridge' ? sum(leaving(sim, {}, false)) : cause.opt ? sum(leaving(sim, cause.opt, jam)) : null); const rs = (m) => Math.round((m / 60) * RATE);
  const late = T.filter((t) => t.min > free); const over1 = late.reduce((a, t) => a + past(t.min), 0);
  const rows = [...T].sort((a, b) => (b.min > free) - (a.min > free) || (b.leg >= 8) - (a.leg >= 8) || (a.token || 0) - (b.token || 0)).map((t) => { const o = go.get(t.id) || {}; return { t, load: o.loaded ? 'loaded' : t.loading ? 'now' : t.leg > 4 && t.leg < 8 ? 'soon' : o.load, out: o.out, total: t.min + (o.out ?? 0) }; });
  return { free, waiting: T.filter((t) => t.leg <= 5).length, longest: Math.round(Math.max(0, ...T.map((t) => t.min))), now: rs(over1), late: late.length, over: Math.round(over1), cause, next: { n: as.n, rupees: rs(as.min), saves: fix ? Math.max(0, rs(as.min - fix.min)) : 0 }, rows };
}
