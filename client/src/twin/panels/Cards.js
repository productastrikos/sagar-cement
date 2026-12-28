// Cards over the stage: the guided process walk, the AI patrol and the incident replay.
import React, { useEffect, useRef } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Sparkles, X } from 'lucide-react';
import { ProofBlock } from '../../components/Advisory';
import { RAG_TONE, StatusChip } from '../../components/ui';

/** Step card shared by the process walk and the AI patrol. steps: [{ title, text, ai }]. */
export function TourCard({ steps, state, go, setState, stop, name }) {
  const s = steps[state.i]; if (!s) return null;
  return (
    <div className="twin-float bc twin-walk" role="region" aria-label={name}>
      <div className="tw-head"><span className="tw-step">Step {state.i + 1} of {steps.length}</span><b>{s.title}</b><button type="button" className="icon-btn sm" aria-label={`Exit the ${name.toLowerCase()}`} onClick={stop}><X size={14} /></button></div>
      <p>{s.text}</p>{s.ai && <p className="tw-ai"><Sparkles size={12} /><span>{s.ai}</span></p>}
      <div className="tw-ctl"><button type="button" className="app-ghost-btn btn-sm" disabled={state.i === 0} onClick={() => go(state.i - 1)}><ChevronLeft size={13} /> Back</button><button type="button" className="app-ghost-btn btn-sm" onClick={() => setState({ ...state, playing: !state.playing })}>{state.playing ? <><Pause size={13} /> Pause</> : <><Play size={13} /> Play</>}</button><button type="button" className="app-primary-btn btn-sm" disabled={state.i + 1 >= steps.length} onClick={() => go(state.i + 1)}>Next <ChevronRight size={13} /></button></div>
      <div className="tw-bar"><i style={{ width: `${((state.i + 1) / steps.length) * 100}%` }} /></div>
    </div>
  );
}

export function IncidentCard({ x, zone, motion }) {
  const { inc, setInc, reset, next, canNext } = x; const card = useRef(null); const step = inc?.i;
  // Keep the card in view as each step arrives (the stage can be taller than the screen).
  useEffect(() => { if (step != null) card.current?.scrollIntoView({ block: 'nearest', behavior: motion ? 'smooth' : 'auto' }); }, [step, motion]);
  if (!inc) return null;
  // "Recovered" only when the live signal is back in band AND the zone's own health has cleared — never earlier.
  const health = zone?.overlays?.health?.rag; const ai = zone?.overlays?.ai?.rag; const back = inc.proof?.status === 'recovered' || inc.proof?.status === 'steady'; const title = back && health === 'normal' ? 'Zone recovered' : back ? 'Signal recovered · zone still clearing' : 'Zone recovers'; const n = 4;
  return (
    <div ref={card} className="twin-float bc twin-walk tw-inc" role="region" aria-label="Incident replay" aria-live="polite">
      <div className="tw-head"><span className="tw-step">Step {inc.i + 1} of {n}</span><b>{['Incident starts', 'AI advisory appears', 'A person approves', title][inc.i]}</b><button type="button" className="icon-btn sm" aria-label="Close the incident replay" onClick={() => setInc(null)}><X size={14} /></button></div>
      {inc.i === 0 && <p>{inc.info.title} at {inc.info.plantName}. Signals at the <b>{zone?.name || 'plant'}</b> start to drift: the simulation is escalating this incident from a clean start. {inc.seen ? 'The AI has caught it.' : 'Watching for the AI to catch it. In the simulation this takes about 20 seconds.'}</p>}
      {inc.i === 1 && <p><b>{inc.adv?.title || inc.info.title}</b>. The <b>{zone?.name}</b> zone {ai === 'critical' ? 'turns red' : 'is flagged'} on the AI forecast. Confidence <b>{inc.adv?.confidence ?? inc.info.confidence}%</b> · ≈ <b>₹{inc.adv?.impactLakh ?? inc.info.impactLakh} lakh/month</b> at stake (simulated / estimated) · {inc.adv?.engine || inc.info.engine}. {ai && <StatusChip tone={RAG_TONE[ai]}>{zone.name}: {ai}</StatusChip>}</p>}
      {inc.i === 2 && <><p className="small">Recommend, a person approves. Nothing writes back to the DCS. In this demo the presenter approves each action:</p><ul className="tw-actions">{inc.info.actions.map((a) => <li key={a.idx} className={inc.applied > a.idx ? 'is-done' : inc.applied === a.idx ? 'is-next' : ''}>{inc.applied > a.idx ? <CheckCircle2 size={12} aria-label="Applied" /> : <span className="tw-dot" aria-hidden="true" />} <span><b>{a.role}:</b> {a.text}</span></li>)}</ul></>}
      {inc.i === 3 && <>{inc.proof ? <ProofBlock p={inc.proof} /> : <p className="small">Waiting for the first reading after the actions…</p>}<p className="small">{title === 'Zone recovered' ? 'The signal is back in its band and the zone has cleared.' : back ? 'The signal is back in its band. The zone stays coloured while its slower, windowed KPIs clear; it is not painted green early.' : 'The simulation is easing the incident down as the actions take effect. This is live, not scripted.'} {ai && <StatusChip tone={RAG_TONE[ai]}>AI forecast: {ai}</StatusChip>} {health && <StatusChip tone={RAG_TONE[health]}>{zone.name} health: {health}</StatusChip>}</p></>}
      <div className="tw-ctl">{!motion && <button type="button" className="app-primary-btn btn-sm" disabled={!canNext} onClick={next}>{inc.i === 2 && inc.applied < inc.info.actions.length ? 'Approve next action' : 'Next'} <ChevronRight size={13} /></button>}<button type="button" className="app-ghost-btn btn-sm" onClick={reset}><RotateCcw size={13} /> Reset demo</button></div>
      <div className="tw-bar"><i style={{ width: `${((inc.i + 1) / n) * 100}%` }} /></div>
    </div>
  );
}
