// The referee between departments. Each department checks its own change and sees
// it turn green; nobody adds the changes up. Here every plan is run alone, then all
// of them at once, on the same what-if engine (whatif.js), from the plant as it
// reads now. It answers four questions:
//   which limits are passed only when the plans run together, and whose plans do it
//   how much of the saving counted plan by plan is really there
//   how much upset the plant can still absorb with the plans in place
//   what is the smallest change that makes them fit
// All of it describes the model. Figures marked "(assumed)" in COEF are tested here:
// where a verdict turns on one of them, it is named, so an engineer can check it first.
import { COEF, K0, outsFor, ragOf, simulate, vary } from './whatif';
import { clamp, rng } from './signals';
import { chainOf, roomLeft, timeLeft } from './chain';

/* Who asks for what. A lever belongs to one department. `dem` is a disturbance in the engine and a plan here. */
export const DEPTS = [
  { id: 'prod', name: 'Production', wants: 'more tonnes', keys: ['feed', 'mill'] },
  { id: 'kiln', name: 'Kiln operator', wants: 'a steadier, cheaper fire', keys: ['bzt', 'o2', 'cool'] },
  { id: 'qual', name: 'Quality', wants: 'strength at the least clinker', keys: ['lsf', 'blaine', 'scm'] },
  { id: 'sust', name: 'Sustainability', wants: 'less coal burnt', keys: ['tsr'] },
  { id: 'buy', name: 'Purchase', wants: 'cheaper fuel', keys: ['pet'] },
  { id: 'power', name: 'Energy', wants: 'power at the cheap hours', keys: ['shift'] },
  { id: 'maint', name: 'Maintenance', wants: 'a planned stop, not a breakdown', keys: ['fa', 'repair'] },
  { id: 'sales', name: 'Dispatch', wants: 'more cement out', keys: ['dem'] },
];
/* Why two moves cost more together than apart. */
const WHY = { 'o2+pet': 'Less oxygen boils off more sulphur, and petcoke brings more sulphur in. Together they raise the chance of a blocked cyclone much faster than either does alone.', 'feed+pet': 'More feed and more sulphur both load the bottom cyclone, so the chance of a blockage grows faster than the two added up.', 'feed+o2': 'More feed with less air loads the bottom cyclone from both sides.', 'pet+tsr': 'Sulphur from petcoke and chlorine from alternative fuel make the same sticky meal.', 'o2+tsr': 'Alternative fuel needs more air to burn out, not less.', 'feed+tsr': 'Both ask the ID fan for more gas.' };
export const whyPair = (a, b) => { for (const x of Object.keys(a)) for (const y of Object.keys(b)) { const w = WHY[[x, y].sort().join('+')]; if (w) return w; } return null; };
const N = 48; const RANK = { normal: 0, warning: 1, critical: 2 };
/** Departments with something to change at this plant, each with its levers. */
export const deptsFor = (B) => DEPTS.map((d) => ({ ...d, levers: d.keys.map((k) => B.levers.find((l) => l.id === k) || (k === 'dem' ? B.shocks.find((x) => x.id === k) : null)).filter(Boolean) })).filter((d) => d.levers.length);
export const split = (moves) => { const { dem, ...levers } = moves; return { levers, shocks: dem ? { dem } : {} }; };
const deptOf = (key) => DEPTS.find((d) => d.keys.includes(key)).id;
const clean = (moves) => Object.fromEntries(Object.entries(moves).filter(([, v]) => v));

/** One run of a set of moves, read the way a limit is read: at its worst point in the window. */
function reader(B, hours, n = N, k = K0) {
  const outs = outsFor(B); const guards = outs.filter((o) => o.guard); const base = simulate(B, {}, {}, hours, n, k); const end = (s) => s.S.net[s.S.net.length - 1];
  const worst = (s, o) => s.S[o.id].reduce((a, v) => (o.good < 0 ? Math.max(a, v) : Math.min(a, v)));
  const look = (s) => ({ net: end(s) - end(base), v: Object.fromEntries(guards.map((o) => [o.id, worst(s, o)])), chain: s.chain, trips: s.trips });
  const zero = look(base); const start = Object.fromEntries(guards.map((o) => [o.id, RANK[ragOf(o, B, zero.v[o.id])]]));
  const at = (moves) => { const { levers, shocks } = split(moves); return look(simulate(B, levers, shocks, hours, n, k)); };
  const depth = (o, v) => { const [w, c] = o.lim(B); return (o.good < 0 ? v - w : w - v) / Math.abs(c - w); };
  /** A limit already passed today that these moves push further, by more than a twentieth of its band. */
  const deeper = (o, x) => start[o.id] > 0 && depth(o, x.v[o.id]) > depth(o, zero.v[o.id]) + 0.05;
  /** Limits a run is worse on than the plant is today. */
  const hits = (x) => guards.filter((o) => RANK[ragOf(o, B, x.v[o.id])] > start[o.id] || deeper(o, x));
  /** How far inside every warning line a run stays, in band widths; below 0 it is over one. Limits already passed today only have to get no worse. */
  const spare = (x) => Math.min(...guards.map((o) => (start[o.id] ? depth(o, zero.v[o.id]) + 0.05 : 0) - depth(o, x.v[o.id])));
  return { at, hits, spare, guards, zero, start, deeper };
}

/** Each player's fair part of a joint result: its average addition over every order the plans could be made in. */
function fair(n, val) {
  const f = [1]; for (let i = 1; i <= n; i++) f[i] = f[i - 1] * i; const out = Array(n).fill(0); const bits = (m) => { let c = 0; for (let q = m; q; q &= q - 1) c += 1; return c; };
  for (let m = 0; m < 1 << n; m++) for (let i = 0; i < n; i++) if (!(m & (1 << i))) { const s = bits(m); out[i] += ((f[s] * f[n - s - 1]) / f[n]) * (val(m | (1 << i)) - val(m)); } return out;
}

/** Zone colours for a set of results read at their worst: only the limits a plan has to stay inside. */
export function zonesOf(B, v) { const out = {}; for (const o of outsFor(B)) if (o.guard && v[o.id] != null) { const g = ragOf(o, B, v[o.id]); if (!out[o.zone] || RANK[g] > RANK[out[o.zone]]) out[o.zone] = g; } return out; }
/** The worse of several colourings, zone by zone. */
export const worstRags = (list) => list.reduce((a, r) => { for (const z in r) if (!a[z] || RANK[r[z]] > RANK[a[z]]) a[z] = r[z]; return a; }, {});

/** Run every plan alone and all of them together, and say what the difference is. */
export function checkPlans(B, moves, hours) {
  const mv = clean(moves); const R = reader(B, hours); const outs = R.guards;
  const plans = deptsFor(B).map((d) => ({ id: d.id, name: d.name, moves: Object.fromEntries(Object.entries(mv).filter(([k]) => deptOf(k) === d.id)) })).filter((d) => Object.keys(d.moves).length); const n = plans.length;
  const memo = new Map(); const run = (mask) => { if (!memo.has(mask)) memo.set(mask, R.at(Object.assign({}, ...plans.filter((_, i) => mask & (1 << i)).map((p) => p.moves)))); return memo.get(mask); };
  const full = (1 << n) - 1; const all = run(full); const rank = (o, x) => RANK[ragOf(o, B, x.v[o.id])];
  plans.forEach((p, i) => { const x = run(1 << i); p.net = x.net; p.v = x.v; p.hits = R.hits(x).map((o) => ({ id: o.id, label: o.label, rag: ragOf(o, B, x.v[o.id]), deeper: R.deeper(o, x) })); p.chain = x.chain.length > 0; p.ok = !p.hits.length && !p.chain; });
  const alone = (o) => plans.some((p) => p.hits.some((h) => h.id === o.id)); const isBad = (o, m) => R.hits(run(m)).some((q) => q.id === o.id);
  const hits = n < 2 ? [] : R.hits(all).map((o) => {
    const mine = rank(o, all); const only = !alone(o); const groups = [];
    if (only) for (let size = 2; size <= n && !groups.length; size++) for (let m = 1; m <= full; m++) { let c = 0; for (let q = m; q; q &= q - 1) c += 1; if (c === size && isBad(o, m) && rank(o, run(m)) >= mine) groups.push(m); }
    const part = fair(n, (m) => run(m).v[o.id]); const [w, c] = o.lim(B); const dir = o.good < 0 ? 1 : -1;
    return { id: o.id, label: o.label, unit: o.unit, dp: Math.max(o.dp, 1), zone: o.zone, basis: o.basis, rag: ragOf(o, B, all.v[o.id]), deeper: R.deeper(o, all), v: all.v[o.id], now: R.zero.v[o.id], warn: w, crit: c, only, by: groups.map((m) => plans.filter((_, i) => m & (1 << i)).map((p) => p.id)), parts: plans.map((p, i) => ({ id: p.id, name: p.name, add: part[i], bad: part[i] * dir > 0 })).sort((a, b) => (b.add - a.add) * dir) };
  });
  const sum = plans.reduce((a, p) => a + p.net, 0); const money = n ? fair(n, (m) => run(m).net) : []; plans.forEach((p, i) => { p.real = money[i]; });
  const pairs = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push({ a: plans[i].name, b: plans[j].name, why: whyPair(plans[i].moves, plans[j].moves), lost: run(1 << i).net + run(1 << j).net - run((1 << i) | (1 << j)).net }); pairs.sort((a, b) => b.lost - a.lost);
  const { levers, shocks } = split(mv);
  return { hours, moves: mv, plans, hits, now: R.zero.v, v: all.v, guards: outs, sum, net: all.net, gap: sum - all.net, pairs, chain: n ? chainOf(B, levers, shocks, hours) : null, trips: all.trips, ok: n > 0 && !hits.length && !all.chain.length && plans.every((p) => p.ok) };
}

/** How sure the verdict is: 48 runs with every relation off by about ±20%, and each assumed figure halved and raised by half on its own. */
export function howSure(B, chk) {
  const r = rng('twin-together'); const count = Object.fromEntries(chk.hits.map((h) => [h.id, 0])); let clash = 0; let calm = 0; const runs = 48; let lo = Infinity; let hi = -Infinity; const nets = [];
  for (let j = 0; j < runs; j++) { const R = reader(B, chk.hours, 24, vary(r)); const x = R.at(chk.moves); const h = R.hits(x); h.forEach((o) => { if (o.id in count) count[o.id] += 1; }); if (h.length || x.chain.length) clash += 1; if (chk.plans.every((p) => !R.hits(R.at(p.moves)).length)) calm += 1; nets.push(x.net); }
  nets.sort((a, b) => a - b); lo = nets[4]; hi = nets[runs - 5];
  // Which assumed figure would change the verdict, and at what size.
  const was = chk.hits.map((h) => h.id); const rests = [];
  const bad = (k, id) => { const R = reader(B, chk.hours, 24, k); return R.hits(R.at(chk.moves)).some((o) => o.id === id); };
  for (const key of Object.keys(COEF).filter((k) => /assumed/.test(COEF[k][1]))) for (const id of was) {
    const on = (f) => bad({ ...K0, [key]: K0[key] * f }, id); if (!on(1)) continue; const f1 = !on(0.5) ? 0.5 : !on(1.5) ? 1.5 : null; if (!f1) continue; let a = 1; let b = f1; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (on(m)) a = m; else b = m; }
    rests.push({ key, id, now: K0[key], at: K0[key] * b, below: f1 < 1, text: COEF[key][1].replace(/\s*\((assumed[^)]*|[^)]*assumed)\)/, '') });
  }
  return { runs, clash, calm, count, lo, hi, rests };
}

/* ── Making them fit ────────────────────────────────────────────────────── */
const levOf = (B, k) => B.levers.find((l) => l.id === k) || B.shocks.find((l) => l.id === k);
const onStep = (l, v) => +(Math.round(v / l.step) * l.step).toFixed(2);
/** Share of test runs in which these moves stay inside every warning line. */
function sureOf(B, moves, hours) { const r = rng('twin-fit'); let ok = 0; for (let j = 0; j < 24; j++) { const R = reader(B, hours, 12, vary(r)); const x = R.at(moves); if (!R.hits(x).length && !x.chain.length) ok += 1; } return ok / 24; }
/**
 * Ways to make the plans fit, best first: trim as little as possible, keep the most money, hold one plan back, or
 * keep them all and add one helping move. Each stays inside every warning line, with some room to spare.
 */
export function makeFit(B, chk) {
  const hours = chk.hours; const keys = Object.keys(chk.moves); if (keys.length < 2) return []; const R = reader(B, hours, 24); const out = []; const asked = chk.moves;
  const fits = (x, room) => !x.chain.length && R.spare(x) >= room; const kept = (m) => keys.reduce((a, k) => a + (m[k] || 0) / asked[k], 0) / keys.length;
  // Every mix of the asked-for moves at full, three quarters, half, a quarter and none.
  const grid = keys.map((k) => { const l = levOf(B, k); return l.kind === 'sw' ? [1, 0] : [...new Set([1, 0.75, 0.5, 0.25, 0].slice(0, keys.length > 5 ? 3 : 5).map((f) => onStep(l, asked[k] * f)))]; }); const mixes = []; const walk = (i, m) => { if (i === keys.length) { mixes.push(clean(m)); return; } for (const v of grid[i]) walk(i + 1, { ...m, [keys[i]]: v }); }; walk(0, {});
  const seen = mixes.map((m) => ({ m, x: R.at(m), keep: kept(m) })).filter((q) => q.keep > 0); const full = seen[0]; const clash = !fits(full.x, 0);
  const add = (kind, title, m, x, sure = sureOf(B, m, hours)) => { const key = JSON.stringify(clean(m)); if (sure >= 0.6 && !out.some((o) => o.key === key)) out.push({ kind, title, key, moves: clean(m), net: x.net, spare: R.spare(x), sure }); };
  /** The first in the list that stays green in at least 20 of 24 varied runs, or failing that the surest of the first few. */
  const firstSure = (list) => { let best = null; for (const q of list.slice(0, 40)) { const sure = sureOf(B, q.m, hours); if (sure >= 0.83) return { ...q, sure }; if (!best || sure > best.sure) best = { ...q, sure }; } return best; };
  const ok = seen.filter((q) => fits(q.x, 0));
  if (clash) { const q = firstSure([...ok].sort((a, b) => b.keep - a.keep || b.x.net - a.x.net)); if (q) add('trim', 'Trim the least', q.m, q.x, q.sure); }
  { const q = firstSure([...ok].sort((a, b) => b.x.net - a.x.net || b.keep - a.keep)); if (q && (clash || q.x.net > full.x.net + 0.05)) add('money', 'Keep the most money', q.m, q.x, q.sure); }
  if (clash) {
    const drop = chk.plans.map((p) => { const m = Object.fromEntries(Object.entries(asked).filter(([k]) => !(k in p.moves))); return { p, m, x: R.at(m) }; }).filter((q) => Object.keys(q.m).length && fits(q.x, 0)).sort((a, b) => b.x.net - a.x.net)[0]; if (drop) add('hold', `Hold ${drop.p.name} back for now`, drop.m, drop.x);
    // One more move, from a lever nobody has asked for, that makes room for all of them.
    const tries = []; for (const l of B.levers) { if (l.id in asked || l.kind === 'sw' || l.lag + l.tau > hours / 2) continue; for (const f of [-0.8, -0.6, -0.4, -0.2, 0.2, 0.4, 0.6, 0.8]) { const v = onStep(l, f < 0 ? -f * l.min : f * l.max); if (!v) continue; const m = { ...asked, [l.id]: v }; const x = R.at(m); if (fits(x, 0)) tries.push({ m, x, l, cost: Math.abs(f) * 4 - x.net * 0.1 }); } }
    const q = firstSure(tries.sort((a, b) => a.cost - b.cost)); if (q) { const n = out.length; add('help', 'Keep them all and add one move', q.m, q.x, q.sure); if (out.length > n) out[n].extra = q.l.id; }
  }
  return out;
}

/** How much upset the plant absorbs today and with every plan in place. Only the ones the plans change. */
export const roomFor = (B, chk) => { const { levers, shocks } = split(chk.moves); return roomLeft(B, levers, chk.hours, shocks).filter((x) => x.plan < x.today - 1e-9).sort((a, b) => a.plan / a.today - b.plan / b.today); };

/**
 * The upset where these plans matter most: a leaking flap, a high-sulphur cargo or both at once, which the plant
 * rides out as it runs today but not with the plans in place. Null when no upset in range tells the two apart.
 */
export function breaker(B, chk) {
  if (B.type !== 'integrated' || !chk.plans.length) return null; const { levers, shocks } = split(chk.moves); const L = B.shocks.find((x) => x.id === 'leak'); const S = B.shocks.find((x) => x.id === 'sul');
  const stops = (lev, sh, k) => simulate(B, lev, sh, chk.hours, 24, k).trips.length > 0; const both = (up) => ({ ...shocks, ...up });
  const odds = (up, runs) => { const r = rng('twin-breaker'); const o = { runs, plan: 0, today: 0 }; for (let j = 0; j < runs; j++) { const k = vary(r); if (stops(levers, both(up), k)) o.plan += 1; if (stops({}, up, k)) o.today += 1; } return o; };
  let best = null;
  for (let a = 0; a <= L.max; a += 1) for (let b = 0; b <= S.max + 1e-9; b += 0.2) {
    const up = clean({ leak: a, sul: +b.toFixed(1) }); if (!stops(levers, both(up)) || stops({}, up)) continue;
    const o = odds(up, 12); const s = (o.plan - 2 * o.today) / 12 - 0.15 * (a / L.max + b / S.max); if (!best || s > best.s) best = { s, up };
  }
  if (!best) return null; const { up } = best; const chain = chainOf(B, levers, both(up), chk.hours); if (!chain) return null;
  return { up, chain, today: chainOf(B, {}, up, chk.hours), odds: odds(up, 48), undoBy: timeLeft(B, levers, both(up), chk.hours, Object.fromEntries(Object.entries(levers).map(([k, v]) => [k, -v]))) };
}

/* ── An example from today's readings ───────────────────────────────────── */
/* What each department usually asks for: moves small enough to pass on their own. */
const ASKS = { feed: [4, 5, 3], mill: [8, 5, 12], bzt: [-10, -14, -8], o2: [-0.5, -0.3], cool: [1.5], lsf: [1, -1], blaine: [-10, -15, 10], scm: [3, 2, 4], tsr: [5, 4, 6], pet: [15, 10], shift: [4], dem: [15, 10, 20] };
/* Four departments that all want something in the same week, in the sizes to try first. */
const FIRST = [4, 3, 5, 2].flatMap((feed) => [-10, -14].flatMap((bzt) => [5, 4, 6].flatMap((tsr) => [15, 10].map((pet) => ({ feed, bzt, tsr, pet })))));
const CAST = [0, 0, 0.1, 0.6, 0.8, 0.5]; // an example with three or four departments shows more than one with two
/** A set of plans, each fine alone, that clash together today. Null when the usual asks all fit. */
export function findClash(B, hours) {
  const D = deptsFor(B); const R = reader(B, hours, 12); const memo = new Map();
  const alone = (k, v) => { const id = `${k}${v}`; if (!memo.has(id)) { const x = R.at({ [k]: v }); memo.set(id, { ok: !R.hits(x).length && !x.chain.length && R.spare(x) >= 0, net: x.net }); } return memo.get(id); };
  const has = (k) => D.some((d) => d.levers.some((l) => l.id === k)); const inRange = (k, v) => { const l = levOf(B, k); return clamp(v, l.min, l.max) === v; };
  const fair1 = (m) => Object.entries(m).every(([k, v]) => has(k) && inRange(k, v) && alone(k, v).ok); const rate = (m) => { const x = R.at(m); const h = R.hits(x); return h.length || x.chain.length ? h.length + (x.net > 0 ? 0.6 : 0) + (CAST[Object.keys(m).length] || 0) + Object.entries(m).reduce((a, [k, v]) => a + (alone(k, v).net > 0 ? 0.05 : 0), 0) : 0; };
  let best = null; const take = (m, plus = 0) => { if (!fair1(m)) return; const s = rate(m); if (s > 0 && (!best || s + plus > best.s)) best = { s: s + plus, m }; };
  FIRST.forEach((m, i) => take(m, 1 - i * 0.01)); if (!best) { const r = rng(`clash|${B.type}|${B.S.grade}`); const opts = D.map((d) => d.levers.flatMap((l) => (ASKS[l.id] || []).map((v) => [l.id, v])).filter(([k, v]) => inRange(k, v) && alone(k, v).ok)); for (let i = 0; i < 700; i++) { const m = {}; for (const o of opts) if (o.length && r() < 0.55) { const [k, v] = o[Math.floor(r() * o.length)]; m[k] = v; } if (Object.keys(m).length >= 2 && Object.keys(m).length <= 5) take(m); } }
  return best ? best.m : null;
}
/** The usual asks that pass alone, for a plant where nothing clashes today. */
export function usualAsks(B, hours) { const R = reader(B, hours, 12); const m = {}; for (const d of deptsFor(B)) for (const l of d.levers) { if (d.levers.some((q) => q.id in m)) break; const v = (ASKS[l.id] || []).find((q) => { if (clamp(q, l.min, l.max) !== q) return false; const x = R.at({ [l.id]: q }); return !R.hits(x).length && !x.chain.length && x.net > 0; }); if (v && Object.keys(m).length < 4) m[l.id] = v; } return m; }
