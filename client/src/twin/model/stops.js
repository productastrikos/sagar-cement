// A machine stop, played forward in the browser.
//
// The plant simulation has no breakdown of its own, so the twin plays one from
// the plant exactly as it runs now: which machine stopped, who has to wait and
// when, what is not made meanwhile, and what the repair must show before it can
// be called closed. Nothing is sent to the server.
//
// How the waiting is worked out
//   The plant is a chain of units with a stock between each pair. When a unit
//   stops, the stock after it runs down at the rate the next unit uses it, and
//   the stock before it fills at the rate the unit before makes it. A unit waits
//   once its stock is empty (or full). With two mills or two kilns, only the
//   share that stopped counts, so the stock lasts longer.
//   Clinker and cement stocks are the live ones. The blending silo and the
//   limestone pile have no tonnes in the data, so a usual size is used.
import { causesOf } from './rootcause';
import { clamp, num } from './signals';

const UNITS = [{ id: 'quarry', zones: ['crusher'], name: 'crusher' }, { id: 'raw', zones: ['rawmill'], name: 'raw mill' }, { id: 'pyro', zones: ['preheater', 'kiln', 'cooler'], name: 'kiln' }, { id: 'grind', zones: ['cementmill'], name: 'cement mill' }, { id: 'pack', zones: ['packing'], name: 'packing plant' }];
/** Machines whose stop is worth playing: part and signal that trip, how far past the limit, and the usual hours of repair (the same as in predictive maintenance where it has them). */
const TRIP = {
  kiln: { part: 'drive', sig: 'VIB', h: 96 }, preheater: { part: 'idfan', sig: 'VIB', h: 40 }, cooler: { part: 'fans', sig: 'VIB', h: 18 }, ballmill: { part: 'drive', sig: 'VIB', h: 48 },
  vrm: { part: 'gearbox', sig: 'VIB', h: 72 }, crusher: { part: 'rotor', sig: 'CR_KW', h: 12, k: 1.34 }, packer: { part: 'packers', sig: 'PK_BAGS_HR', h: 6, dir: -1, k: 0.22 },
};
const MEAL_H = 20; const PILE_H = 120; const FAR = 24 * 45; const SOON = 96; // hours: full blending silo, usual pile, "too far away to matter", and near enough to show on the model
const SETTLE = 1.5; const HOLD = 1; // hours for a reading to settle after a restart, and to stay inside before it counts as proof
const STILL = new Set(['tph', 't/h', 'TPD', 'rpm', 'bags/h', 'kW', 'l/h', 'm/s']); // things that read zero on a machine that stands still

const unitOf = (zone) => UNITS.findIndex((u) => u.zones.includes(zone));
const find = (e) => { const t = TRIP[e?.model]; const c = t && e.comps.find((x) => x.part === t.part); const s = c?.signals.find((x) => x.id === t.sig); return s?.v != null && (t.dir < 0 ? s.lo : s.hi) != null ? { t, c, s } : null; };
export const canStop = (e) => !!e && unitOf(e.zone) >= 0 && !!find(e);
/** The machine to stop when nothing is selected: the one the model expects to fail first, else the kiln or a mill. */
export function likely(data) {
  const all = data.equipment.filter(canStop); return all.filter((e) => e.daysToFailure && e.daysToFailure < 60).sort((a, b) => a.daysToFailure - b.daysToFailure)[0] || all.find((e) => e.model === 'kiln') || all.find((e) => e.zone === 'cementmill') || all[0] || null;
}

/** Everything about the stop that does not change while it is played. Frozen at the start, so the counters never jump. */
export function newStop(data, e) {
  const f = find(e); const { t, c, s } = f; const dir = t.dir || 1; const lim = dir > 0 ? s.hi : s.lo; const trip = lim * (t.k || 1.9); const inside = dir > 0 ? s.v <= lim : s.v >= lim; const W = data.whatif; const u = unitOf(e.zone); const have = UNITS.map((q) => data.equipment.some((x) => q.zones.includes(x.zone)));
  // Share of its unit that stopped.
  const mills = data.equipment.filter((x) => x.zone === 'cementmill'); const tphOf = (x) => x.comps.flatMap((q) => q.signals).find((q) => q.id === 'TPH')?.v || 1; const lines = new Set(data.equipment.filter((x) => x.model === 'kiln').map((x) => x.line)).size;
  const share = u === 2 && lines > 1 ? (e.line === W.line ? W.lineShare : 1 - W.lineShare) : u === 3 && mills.length > 1 ? tphOf(e) / mills.reduce((a, x) => a + tphOf(x), 0) : 1;
  const cem = W.cementTpd / 24; const clk = W.clinkerTpd / 24; const lvl = (data.equipment.find((x) => x.id === 'cfsilo')?.dims.level ?? 60) / 100; const S = W.silo;
  const B = [{ eq: ['stacker'], what: 'limestone', out: PILE_H, room: PILE_H * 0.4, guess: `a usual pile of ${PILE_H / 24} days` }, { eq: ['cfsilo'], what: 'blended meal', out: lvl * MEAL_H, room: (1 - lvl) * MEAL_H, level: lvl * 100, guess: `a full silo holding ${MEAL_H} h of kiln feed` },
    { eq: ['clksilo'], what: 'clinker', out: S.clinkerT / Math.max(1, cem * W.cf), room: clk ? (S.clinkerCapT - S.clinkerT) / clk : FAR, level: (S.clinkerT / S.clinkerCapT) * 100 }, { eq: data.equipment.filter((x) => x.zone === 'cementsilo').map((x) => x.id), what: 'cement', out: S.cementT / Math.max(1, cem), room: (S.cementCapT - S.cementT) / Math.max(1, cem), level: (S.cementT / S.cementCapT) * 100 }];
  /* Who waits, from which hour. Walk away from the stopped unit both ways. */
  const wait = []; let at = 0; for (let i = u + 1; i < UNITS.length && have[i]; i++) { const b = B[i - 1]; at += b.out / share; wait.push({ u: i, at, why: 'feed', b, from: at - b.out / share }); if (at > FAR) break; }
  at = 0; for (let i = u - 1; i >= 0 && have[i]; i--) { const b = B[i]; at += b.room / share; wait.push({ u: i, at, why: 'room', b, from: at - b.room / share }); if (at > FAR) break; }
  /* What is not made: counted once, at the first unit that makes something to sell or store. */
  const made = [null, null, { t: clk, rs: W.money.clinkerPerT, what: 'clinker' }, { t: cem, rs: W.money.contribPerT, what: 'cement' }, { t: cem, rs: W.money.contribPerT, what: 'cement not sent out' }]; const lossU = u >= 2 ? u : 2; const w = wait.find((q) => q.u === lossU);
  const ill = { ...e, comps: e.comps.map((q) => (q.id === c.id ? { ...q, signals: q.signals.map((x) => (x.id === s.id ? { ...x, v: trip, rag: 'critical' } : x)) } : q)) }; const R = causesOf(ill, ill.comps.find((q) => q.id === c.id), data.plant); const p = R?.list[0].p || null;
  return {
    id: `${data.plant}-${e.id}`, no: `${data.plant}-${String(1000 + (e.code || '').split('').reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 9000, 7))}`, plant: data.plant, eq: e.id, name: e.name.split(' (')[0], code: e.code, zone: e.zone, line: e.line || null, u, share, startedAt: Date.now(),
    cmp: c.id, cmpName: c.name, sig: { id: s.id, label: s.label, unit: s.unit, dp: s.dp, lim, dir, trip, back: inside ? s.v : lim * (dir > 0 ? 0.6 : 1.2) }, piece: p && { id: p.id, name: p.name, fail: p.fail, why: p.why.join(' → '), check: p.check, fix: p.fix, share: R.list[0].share },
    repairH: t.h, wait, loss: { t: made[lossU].t * share * (u < 2 ? 1 / share : 1), rs: made[lossU].rs, what: made[lossU].what, from: u >= 2 ? 0 : w ? w.at : FAR }, unit: UNITS[u].name,
    t: 0, running: true, speed: 1, req: null,
  };
}

/* ── The request ────────────────────────────────────────────────────────── */
export const STEPS = [['sent', 'Requested'], ['accepted', 'Accepted'], ['working', 'Working'], ['restart', 'Running again'], ['closed', 'Proven']];
/** Reading of the signal that tripped, once the machine runs again. A repair that was cut short does not settle. */
export function readingAt(S, t) {
  const q = S.sig; const r = S.req; if (r?.restart == null || t < r.restart) return q.trip; const h = t - r.restart; const good = r.restart - r.working >= S.repairH * 0.98; const start = q.lim * (q.dir > 0 ? 1.25 : 0.8); const end = good ? q.back : q.lim * (q.dir > 0 ? 1.16 : 0.86);
  return start + (end - start) * (1 - Math.exp((-3.2 * h) / SETTLE));
}
const within = (S, v) => (S.sig.dir > 0 ? v <= S.sig.lim : v >= S.sig.lim);

/** The stop at its present hour. */
export function now(S) {
  const r = S.req || {}; const t = S.t; const up = r.restart != null; const end = up ? r.restart : t; const v = readingAt(S, t); const ok = up && within(S, v); const worked = r.working != null ? end - r.working : 0;
  // Hours the reading has stayed inside its limit without a break.
  let held = 0; if (ok) { for (let h = 0; h <= HOLD + 0.05; h += 0.05) { if (t - h < r.restart || !within(S, readingAt(S, t - h))) break; held = h; } }
  const stage = r.closed != null ? 'closed' : up ? (t - r.restart > SETTLE * 2 && !ok ? 'failed' : 'proving') : r.working != null ? 'working' : r.accepted != null ? 'accepted' : r.sent != null ? 'sent' : 'stopped'; const down = end - (r.upH || 0); const lostT = Math.max(0, down - S.loss.from) * S.loss.t;
  return { stage, up, end, v, ok, held: Math.min(HOLD, held), hold: HOLD, proven: held >= HOLD - 0.03, worked, left: Math.max(0, S.repairH - worked), done: worked >= S.repairH * 0.98, lostT, lostL: (lostT * S.loss.rs) / 1e5, down };
}
/** One tick of the replay clock. It holds at the moments that need a person, and closes the request itself only on proof. */
export function advance(S, dh) {
  const n = now(S); if (n.stage === 'closed') return { ...S, running: false }; let t = S.t + dh;
  if (n.stage === 'working' && !n.done && S.req.working + S.repairH <= t) return { ...S, t: S.req.working + S.repairH, running: false };
  if (n.stage === 'proving') { t = S.t + Math.min(dh, 0.2); const q = { ...S, t, running: true }; const m = now(q); if (m.proven) return { ...q, running: false, req: { ...S.req, closed: t } }; if (m.stage === 'failed') return { ...q, running: false }; return q; }
  return { ...S, t };
}
/** Move the request on. Every step is a person's. */
export function press(S, step, form) {
  if (step === 'sent') return { ...S, running: true, req: { ...form, sent: S.t } }; if (step === 'again') { const { restart, ...r } = S.req; return { ...S, running: true, req: { ...r, working: S.t - Math.min(S.repairH * 0.5, restart - r.working), tries: (r.tries || 1) + 1, upH: (r.upH || 0) + S.t - restart } }; }
  return { ...S, running: true, req: { ...S.req, [step]: S.t } };
}

/* ── What the rest of the twin shows ────────────────────────────────────── */
export const span = (h) => { const m = Math.max(0, Math.round(h * 60)); if (m < 60) return `${m} min`; if (m < 2880) return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; const H = Math.round(m / 60); return `${Math.floor(H / 24)} days${H % 24 ? ` ${H % 24} h` : ''}`; };
const about = (h) => (h < 48 ? `${h < 10 ? num(h, h % 1 >= 0.05 ? 1 : 0) : Math.round(h)} h` : `${num(h / 24, h < 240 ? 1 : 0)} days`);
export const RUN = { run: ['Running', 'normal'], stop: ['Stopped', 'critical'], wait: ['Waiting', 'warning'], standby: ['Standby', 'none'], nosig: ['No signal', 'none'] };

/** Run state of every machine, apart from its health: a healthy machine can stand still, and a worn one can run. */
export function runStates(data, S) {
  const out = {}; const n = S && now(S); const root = S && data.equipment.find((e) => e.id === S.eq);
  for (const e of data.equipment) { const seen = e.comps.some((c) => c.signals.some((s) => s.v != null)); out[e.id] = !seen ? { s: 'nosig', text: 'No signal from this machine' } : e.model === 'pumps' ? { s: 'standby', text: 'Ready, starts on demand' } : { s: 'run' }; }
  if (!S || !root) return out;
  if (n.up) { out[S.eq] = { s: 'run', text: n.stage === 'closed' ? 'Repaired and proven' : n.stage === 'failed' ? 'Running, repair not proven' : 'Repaired, not yet proven', soft: n.stage !== 'closed' }; return out; }
  out[S.eq] = { s: 'stop', text: `Stopped ${span(S.t)}`, since: 0 };
  // The preheater, kiln and cooler of one line are one unit: gas and clinker cannot pass a machine that stands.
  if (S.u === 2) for (const e of data.equipment) if (e.id !== S.eq && ['preheater', 'kiln', 'cooler'].includes(e.zone) && e.line === S.line) out[e.id] = { s: 'wait', since: 0, text: `Waiting for the ${S.name.toLowerCase().replace(/^rotary /, '').replace(/ · .*$/, '').replace(' & calciner', '')}` };
  for (const w of S.wait) {
    const left = w.at - S.t; const U = UNITS[w.u]; const some = S.share < 0.999; // the other line or mill still keeps part of it going
    for (const e of data.equipment) if (U.zones.includes(e.zone) && left <= 0) out[e.id] = { s: 'wait', since: w.at, part: some ? 1 - S.share : 0, text: w.why === 'feed' ? (some ? 'Short of feed' : 'Waiting for feed') : some ? 'Must slow down' : 'Nowhere to send' };
    if (S.t >= w.from && w.at < FAR) for (const id of w.b.eq) if (out[id]) out[id] = { ...out[id], buf: left > SOON ? undefined : left > 0 ? `${U.name[0].toUpperCase()}${U.name.slice(1)} can run ${about(left)} more` : w.why === 'feed' ? 'Empty' : 'Full', low: left < 6 };
  }
  return out;
}
/** Neighbours in the order they are hit, for the side panel. */
export const waiting = (S) => { const n = now(S); return [...S.wait].sort((a, b) => a.at - b.at).map((w) => ({ name: UNITS[w.u].name, why: w.why, what: w.b.what, guess: w.b.guess, left: w.at - n.end, at: w.at, far: w.at >= FAR, zone: UNITS[w.u].zones.find((z) => z === 'kiln') || UNITS[w.u].zones[0], part: S.share < 0.999 })); };

/** Values the 3D machines follow: who stands still, since when, and how full the stocks are. */
export function liveOf(S, states, e, st) {
  if (!S) return st; const n = now(S); const q = states[e.id]; const out = { ...st }; if (q && !n.up && (q.s === 'stop' || (q.s === 'wait' && !q.part))) { out.stopped = true; out.downH = S.t - (q.since || 0); out.rate = 0; }
  if (!n.up || n.stage !== 'closed') for (const w of S.wait) if (w.b.eq.includes(e.id) && st.level != null && w.at < FAR && w.b.level != null) { const k = clamp((n.end - w.from) / Math.max(0.01, w.at - w.from), 0, 1); out.level = w.why === 'feed' ? st.level * (1 - k) : st.level + (100 - st.level) * k; }
  return out;
}
/** Speed of the material lines into each zone. */
export function ratesOf(S, data) {
  if (!S || now(S).up) return null; const r = {}; const cut = (u, k) => { for (const z of UNITS[u].zones) r[z] = Math.max(0, (r[z] ?? 1) - k); }; cut(S.u, S.share); for (const w of S.wait) if (S.t >= w.at) cut(w.u, S.share);
  if (data.type !== 'grinding') r.clksilo = r.cooler ?? 1; r.cementsilo = r.cementmill ?? 1; r.cfsilo = r.rawmill ?? 1; return r;
}

/** The equipment tree as it reads during the stop: the trip value stays on the part that failed, and things that turn read zero. */
export function patch(data, S) {
  if (!S) return data; const n = now(S); if (n.stage === 'closed') return data; const v = readingAt(S, S.t); const bad = !n.up || !within(S, v);
  return { ...data, equipment: data.equipment.map((e) => {
    if (e.id !== S.eq) return e; const comps = e.comps.map((c) => { const signals = c.signals.map((s) => (c.id === S.cmp && s.id === S.sig.id ? { ...s, v, rag: bad ? (n.up ? 'warning' : 'critical') : 'normal', label: n.up ? s.label : `${s.label} at the trip` } : !n.up && STILL.has(s.unit) ? { ...s, v: 0, rag: 'normal', lo: null, hi: null } : s)); return { ...c, signals, rag: c.id === S.cmp ? (bad ? (n.up ? 'warning' : 'critical') : 'normal') : c.rag }; });
    return { ...e, comps, rag: n.up ? (bad ? 'warning' : comps.some((c) => c.rag === 'critical') ? 'critical' : comps.some((c) => c.rag === 'warning') ? 'warning' : 'normal') : 'critical' };
  }) };
}
/** Dots for the time machine. The replay's present is "now", so what happened in it lies in the hours before. */
export function stopEvents(S) {
  if (!S) return []; const at = (h) => new Date(Date.now() - (S.t - h) * 36e5).toISOString(); const to = { zone: S.zone, eq: S.eq }; const r = S.req; const out = [{ id: 'st', kind: 'stop', at: at(0), title: `${S.name} stopped`, text: `${S.cmpName}: ${S.sig.label.toLowerCase()} ${num(S.sig.trip, S.sig.dp)} ${S.sig.unit}`, to, played: true }]; if (!r) return out;
  const T = { sent: 'Repair requested', accepted: 'Repair accepted', working: 'Repair started', restart: 'Running again', closed: 'Repair proven, request closed' }; for (const [k, t] of Object.entries(T)) if (r[k] != null) out.push({ id: `st-${k}`, kind: 'request', at: at(r[k]), title: t, text: `${S.name}, request ${S.no}`, to, played: true }); return out;
}
