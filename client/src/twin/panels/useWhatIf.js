// State of the what-if: the start point (frozen, so live updates do not move
// the results under the user), the disturbance, the levers and the run.
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { findPlan, newValue, prepare, run, sensitivity, stepsFor, zoneRags } from '../model/whatif';
import { playbooksFor } from '../model/playbooks';

const START = { levers: {}, shocks: {}, hours: 24, book: null, normal: false, grade: null, locked: {}, weights: { money: 1, quality: 1, output: 1, co2: 1 }, found: null };

export function useWhatIf(data, on) {
  const [base, setBase] = useState(null); const [w, setW] = useState(START); const [saved, setSaved] = useState([]); const [out, setOut] = useState(null); const [step, setStep] = useState(null);
  // Freeze the start point the first time the what-if is opened.
  if (on && data && (!base || base.plant !== data.plant)) { setBase({ plant: data.plant, raw: data.whatif, incidents: data.incidents, at: Date.now() }); setW(START); setSaved([]); setStep(null); setOut(null); }
  const live = base && data && base.plant === data.plant;
  const B = useMemo(() => (live ? prepare(base.raw, base.incidents, w.grade, w.normal) : null), [live, base, w.grade, w.normal]);
  const books = useMemo(() => (live ? playbooksFor(prepare(base.raw, base.incidents, w.grade, false)) : []), [live, base, w.grade]);
  const lv = useDeferredValue(w.levers); const sh = useDeferredValue(w.shocks);
  const res = useMemo(() => (B && on ? run(B, lv, sh, w.hours) : null), [B, on, lv, sh, w.hours]);
  const main = out && res?.results.some((r) => r.id === out) ? out : res ? (B.type === 'integrated' ? 'fcao' : 's28') : null;
  const tornado = useMemo(() => (B && res && main ? sensitivity(B, lv, sh, w.hours, main).slice(0, 7) : []), [B, res, main, lv, sh, w.hours]);
  const steps = useMemo(() => (B ? stepsFor(B, lv) : []), [B, lv]);
  const patch = useCallback((p) => setW((x) => ({ ...x, ...(typeof p === 'function' ? p(x) : p) })), []);

  const openBook = useCallback((id) => {
    const p = books.find((b) => b.id === id); if (!p) return false;
    // A prepared case starts from normal running, so today's open incident does not blur its result.
    const normal = p.id !== 'live' && base.incidents.some((i) => i.actions.some((a) => !a.applied)); const s = base.raw.strengths; const grade = p.blend ? (s.find((x) => x.scmCap > 10) || s[0]).grade : null;
    setW((x) => ({ ...x, levers: p.moves, shocks: p.shocks, hours: p.hours, book: p.id, normal, grade: grade || x.grade, locked: Object.fromEntries((p.lock || []).map((k) => [k, true])), found: null })); setStep(null);
    setOut(p.id === 'nurse' ? 'fail' : p.id === 'coke' ? 'block' : p.id === 'chain' ? 'fan' : p.id === 'hot' ? 'shell' : p.id === 'kiln' || p.id === 'late' ? 'cstock' : p.id === 'whrs' || p.id === 'peak' ? 'md' : p.id === 'surge' ? 'silo' : p.id === 'cf' || p.id === 'slag' ? 's28' : p.id === 'push' ? 'clinker' : p.id === 'heat' || p.id === 'rain' ? 'shc' : p.id === 'grind' ? 'sec' : null);
    return true;
  }, [books, base]);
  const find = useCallback(() => { const r = findPlan(B, w.shocks, w.hours, w.weights, w.locked, w.levers); patch({ levers: r.levers, found: { tried: r.tried, worth: r.worth } }); }, [B, w, patch]);
  const reset = useCallback(() => { setW((x) => ({ ...START, grade: x.grade })); setStep(null); }, []);
  /** Start from the same readings as another mode did, so both give the same answer. */
  const startFrom = useCallback((b) => setBase(b), []);
  const refresh = useCallback(() => { setBase({ plant: data.plant, raw: data.whatif, incidents: data.incidents, at: Date.now() }); }, [data]);
  const save = useCallback(() => setSaved((s) => (res ? [...s, { id: Date.now(), name: 'ABCDEF'[s.length], book: books.find((b) => b.id === w.book)?.title || 'Own scenario', w, results: res.results, safe: res.safe }].slice(0, 4) : s)), [res, w, books]);

  const at = step ?? 48;
  // What the model shows at the chosen moment of the run.
  const scene = useMemo(() => {
    if (!res || !B) return null; const p = res.plan; const g = (id) => p[id]?.[at];
    return { rags: zoneRags(B, res, at, 'plan'), line: B.line, st: { bzt: g('bzt'), fcao: g('fcao'), c3s: g('c3s'), shell: g('shell'), falseAir: g('falseAir') }, cement: g('silo'), clinker: g('cstock'), kiln: B.type === 'integrated' ? (g('clinker') || 0) / Math.max(1, B.clinkerTpd) : 1, mill: (g('cement') || 0) / Math.max(1, B.cementTpd), blaine: B.levers.find((l) => l.id === 'blaine') ? newValue(B.levers.find((l) => l.id === 'blaine'), lv.blaine || 0) : undefined };
  }, [res, B, at, lv]);
  return { ...w, B, base, books, res, main, setOut, tornado, steps, patch, openBook, find, reset, refresh, startFrom, save, saved, setSaved, step, setStep, at, scene };
}
