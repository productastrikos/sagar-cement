// "Play the incident": replays one existing scenario (admin only) and narrates it —
// 0 incident starts · 1 AI advisory appears · 2 a person approves each action · 3 the zone recovers.
// Everything shown is read live from the simulation; nothing is scripted, and "recovered" only
// appears when the KPI is back in band.
import { useCallback, useEffect, useRef, useState } from 'react';
import { get, post } from '../../lib/api';

export function useIncident({ plant, type, motion, reload, toast, onStart, onReset }) {
  const [inc, setInc] = useState(null); // { i, info, adv, proof, seen, applied, busy }
  const incInfo = inc?.info; const incRef = useRef(null); incRef.current = inc;
  const start = async () => {
    try {
      const info = await post('/demo/incident', { plant, key: type === 'integrated' ? 'S1' : 'S6' });
      onStart(info); setInc({ i: 0, info, adv: null, proof: null, seen: false, applied: 0, busy: false }); reload();
    } catch (e) { toast('danger', 'Could not play the incident', e.message); }
  };
  const reset = async () => {
    try { await post('/demo/reset'); setInc(null); onReset(); reload(); toast('success', 'Demo reset', 'The simulation is back to its start state.'); } catch (e) { toast('danger', 'Could not reset the demo', e.message); }
  };
  const goInc = useCallback((i) => setInc((c) => (c ? { ...c, i } : c)), []);
  const applyNext = useCallback(async () => {
    const c = incRef.current; if (!c || c.busy || c.applied >= c.info.actions.length) return;
    setInc((x) => (x ? { ...x, busy: true } : x));
    try { await post(`/advisories/${c.info.advisoryId}/apply`, { idx: c.applied }); setInc((x) => (x ? { ...x, applied: x.applied + 1, busy: false } : x)); } catch (e) { toast('danger', 'Could not apply', e.message); setInc((x) => (x ? { ...x, busy: false } : x)); }
  }, [toast]);
  // Read the live advisory and its Before → Now proof while the incident plays.
  useEffect(() => {
    if (!incInfo) return undefined;
    let alive = true;
    const poll = async () => {
      try {
        const [advs, imp] = await Promise.all([get('/advisories', { plant: incInfo.plant }), get('/impact')]);
        if (!alive) return;
        const adv = advs.list.find((a) => a.id === incInfo.advisoryId); const row = imp.applied.find((r) => r.id === incInfo.advisoryId);
        setInc((c) => (c && c.info === incInfo ? { ...c, adv: adv || c.adv, proof: row?.proof || adv?.proof || c.proof, seen: c.seen || adv?.status === 'open' } : c));
        reload();
      } catch { /* keep the last reading */ }
    };
    poll(); const timer = setInterval(poll, 2500);
    return () => { alive = false; clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incInfo]);
  // Auto-advance. With reduced motion the presenter steps through by hand instead. Keyed on the step state only,
  // so the 2.5 s poll (which replaces the object) does not restart the timers.
  const step = inc?.i; const seen = inc?.seen; const applied = inc?.applied; const busy = inc?.busy; const total = inc?.info.actions.length;
  useEffect(() => {
    if (step == null || !motion) return undefined;
    let timer;
    if (step === 0 && seen) timer = setTimeout(() => goInc(1), 2500);
    else if (step === 1) timer = setTimeout(() => goInc(2), 7000);
    else if (step === 2 && applied < total && !busy) timer = setTimeout(applyNext, 3500);
    else if (step === 2 && applied >= total) timer = setTimeout(() => goInc(3), 2500);
    return () => clearTimeout(timer);
  }, [step, seen, applied, busy, total, motion, goInc, applyNext]);
  useEffect(() => { setInc(null); }, [plant]);
  const next = () => {
    if (!inc) return;
    if (inc.i === 0 && inc.seen) goInc(1); else if (inc.i === 1) goInc(2); else if (inc.i === 2) { if (inc.applied < inc.info.actions.length) applyNext(); else goInc(3); }
  };
  return { inc, setInc, start, reset, next, canNext: inc && !inc.busy && ((inc.i === 0 && inc.seen) || inc.i === 1 || inc.i === 2) };
}
