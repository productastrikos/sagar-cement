// State of the plans mode: what each department asks for, whether the plans are
// looked at one by one or put together, and which part of the answer is open.
// The start point is frozen when the mode opens, as in the what-if.
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { openIncident, prepare, simulate, zoneRags } from '../model/whatif';
import { breaker, checkPlans, findClash, howSure, makeFit, roomFor, split, usualAsks, worstRags, zonesOf } from '../model/together';

const HOURS = 168; const START = { moves: {}, hours: HOURS, grade: null, view: 'alone', tab: 'clash', example: null, from: null };
/** The plans in the address, so a set can be shared: feed.4~bzt.-10 */
export const packAsks = (m) => Object.entries(m).filter(([, v]) => v).map(([k, v]) => `${k}.${String(v).replace('.', 'p')}`).join('~');
const readAsks = (t, B) => { const m = {}; for (const part of (t || '').split('~')) { const [k, v] = part.split('.'); const n = Number(String(v || '').replace('p', '.')); const l = B.levers.find((x) => x.id === k && k !== 'fix') || (k === 'dem' && B.shocks.find((x) => x.id === k)); if (l && n) m[k] = Math.max(l.min, Math.min(l.max, n)); } return m; };

/** Where the plans start: the mean of the last quarter of an hour, so that one jumpy reading does not decide the answer. With an incident open, the plant as it is this minute. */
const from = (data) => { const s = data.whatif.steady; const mean = s && !openIncident(data.incidents) ? s : null; return { plant: data.plant, raw: mean ? { ...data.whatif, ...mean.v } : data.whatif, incidents: data.incidents, at: Date.now(), mean: mean?.minutes || 0 }; };

export function usePlans(data, on, shared) {
  const [base, setBase] = useState(null); const [w, setW] = useState(START); const [step, setStep] = useState(null);
  const example = (B, hours) => { const m = findClash(B, hours); return { moves: m || usualAsks(B, hours), example: m ? 'clash' : 'fits' }; };
  if (on && data && (!base || base.plant !== data.plant)) {
    const start = from(data); const B0 = prepare(start.raw, start.incidents); const given = base ? {} : readAsks(shared, B0);
    setBase(start); setW({ ...START, ...(Object.keys(given).length ? { moves: given } : example(B0, HOURS)) }); setStep(null);
  }
  const live = base && data && base.plant === data.plant;
  const B = useMemo(() => (live ? prepare(base.raw, base.incidents, w.grade) : null), [live, base, w.grade]); const moves = useDeferredValue(w.moves);
  const chk = useMemo(() => (B && on ? checkPlans(B, moves, w.hours) : null), [B, on, moves, w.hours]); const both = w.view === 'both' && chk?.plans.length > 1; const tab = both ? w.tab : null;
  const sure = useMemo(() => (both ? howSure(B, chk) : null), [B, chk, both]);
  const fits = useMemo(() => (tab === 'fit' ? makeFit(B, chk) : null), [B, chk, tab]);
  const upset = useMemo(() => (tab === 'upset' ? { room: roomFor(B, chk), brk: breaker(B, chk) } : null), [B, chk, tab]);
  const patch = useCallback((p) => { setStep(null); setW((x) => ({ ...x, ...(typeof p === 'function' ? p(x) : p) })); }, []);
  const set = useCallback((id, v) => patch((x) => ({ moves: Object.fromEntries(Object.entries({ ...x.moves, [id]: v }).filter(([, n]) => n)), example: null, from: null })), [patch]);
  const use = useCallback((o) => patch((x) => ({ moves: o.moves, example: null, from: { moves: x.moves, title: o.title }, tab: 'clash' })), [patch]);
  const reset = useCallback(() => { if (B) patch((x) => ({ ...START, grade: x.grade, ...example(B, HOURS) })); }, [B, patch]);
  const refresh = useCallback(() => { setBase(from(data)); setStep(null); }, [data]);

  /* The plant the stage shows: today, all plans at the end of the window, or the chain at the step being looked at. */
  const chain = upset?.brk?.chain.list; const k = chain ? Math.min(step ?? chain.length - 1, chain.length - 1) : null;
  const scene = useMemo(() => {
    if (!B || !chk) return null; const { levers, shocks } = split(chk.moves); const up = chain ? upset.brk.up : null; const s = both ? simulate(B, levers, { ...shocks, ...up }, chk.hours) : simulate(B, {}, {}, chk.hours); let i = both ? 48 : 0;
    if (chain) { i = s.t.findIndex((h) => h >= chain[k].t); if (i < 0) i = 48; }
    const seen = chain ? chain.slice(0, k + 1) : []; const g = (id) => s.S[id]?.[i]; const down = seen.some((c) => c.id === 'trip');
    const rags = chain ? worstRags([zoneRags(B, { plan: s.S }, i), Object.fromEntries(seen.map((c) => [c.zone, 'warning'])), down ? { kiln: 'critical', preheater: 'critical' } : {}]) : both ? zonesOf(B, chk.v) : worstRags(chk.plans.length ? chk.plans.map((p) => zonesOf(B, p.v)) : [zonesOf(B, chk.now)]);
    return { rags, line: B.line, seen, st: { bzt: g('bzt'), fcao: g('fcao'), c3s: g('c3s'), shell: g('shell'), falseAir: g('falseAir') }, cement: g('silo'), clinker: g('cstock'), kiln: down ? 0 : B.type === 'integrated' ? (g('clinker') || 0) / Math.max(1, B.clinkerTpd) : 1, mill: (g('cement') || 0) / Math.max(1, B.cementTpd) };
  }, [B, chk, both, upset, chain, k]);
  return { ...w, B, base, chk, both, tab, sure, fits, upset, scene, step: k, setStep, patch, set, use, reset, refresh };
}
