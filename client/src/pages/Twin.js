// Digital twin — the plant as one live model. A procedural 3D scene (lazy
// loaded, orbit with mouse or touch) or a 2D plan, coloured by an overlay:
// health, process, quality, energy, utilities or security. Selecting a zone
// shows its live KPIs and open advisories and links to the page that owns it.
import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Box, CheckCircle2, ChevronLeft, ChevronRight, Download, Factory, Map as MapIcon, Pause, Play, RotateCcw, Route, Sparkles, X } from 'lucide-react';
import { usePoll } from '../lib/live';
import { get, post } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { useStudio } from '../lib/studio';
import { useTokens } from '../lib/tokens';
import { tableSection, textSection } from '../lib/doc';
import { PageAdvisoryStrip, ProofBlock } from '../components/Advisory';
import TwinPlan from '../components/TwinPlan';
import { PageHeader, Panel, PageState, Segmented, StatusChip, RAG_TONE, SEV_TONE, usePlantParam } from '../components/ui';
import { PlantBar, SimNote } from '../components/factory';
import { AssetAI } from '../components/Assets';

const Twin3D = lazy(() => import('../components/Twin3D'));

const webgl = (() => {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch { return false; }
})();
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function Twin() {
  const t = useTokens();
  const navigate = useNavigate();
  const studio = useStudio();
  const [plant, setPlant, sp, setSp] = usePlantParam('MTP');
  const [overlay, setOverlay] = useState('health');
  const [view, setView] = useState(webgl ? '3d' : 'plan');
  const zone = sp.get('zone') || null;
  const setZone = (id) => { const n = new URLSearchParams(sp); if (id) n.set('zone', id); else n.delete('zone'); setSp(n, { replace: true }); };
  const { data, error, reload } = usePoll('/twin', { plant });
  const motion = useMemo(() => !reduceMotion(), []);
  const sel = data?.zones.find((z) => z.id === zone);
  // Guided process walk: steps through the plant in material order.
  const [walk, setWalk] = useState(null); // { i, playing }
  const stages = data?.stages || [];
  const goStep = (i) => { const st = stages[i]; if (!st) return; setWalk((w) => ({ i, playing: w ? w.playing : true })); setZone(st.zone); };
  useEffect(() => { setWalk(null); }, [plant]);
  useEffect(() => {
    if (!walk?.playing || !stages.length) return undefined;
    const t = setTimeout(() => { if (walk.i + 1 < stages.length) goStep(walk.i + 1); else setWalk({ ...walk, playing: false }); }, 8000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walk, stages.length]);
  const startWalk = () => { setInc(null); setOverlay('ai'); setWalk({ i: 0, playing: true }); if (stages[0]) setZone(stages[0].zone); };
  const stopWalk = () => { setWalk(null); setZone(null); };
  const stage = walk ? stages[walk.i] : null;

  // "Play the incident": replays one existing scenario (admin only) and narrates it in the walkthrough card —
  // 0 incident starts · 1 AI advisory appears · 2 a person approves each action · 3 the zone recovers.
  // Everything shown is read live from the simulation; nothing is scripted, and "recovered" only appears when the KPI is back in band.
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'plant_admin';
  const [inc, setInc] = useState(null); // { i, info, adv, proof, seen, applied, busy }
  const incInfo = inc?.info;
  const incRef = useRef(null);
  incRef.current = inc;
  const incSteps = 4;
  const startIncident = async () => {
    try {
      const info = await post('/demo/incident', { plant, key: data.type === 'integrated' ? 'S1' : 'S6' });
      setWalk(null); setOverlay('ai'); setZone(info.zone);
      setInc({ i: 0, info, adv: null, proof: null, seen: false, applied: 0, busy: false });
      reload();
    } catch (e) { toast('danger', 'Could not play the incident', e.message); }
  };
  const resetDemo = async () => {
    try {
      await post('/demo/reset');
      setInc(null); setWalk(null); setOverlay('health'); setZone(null); reload();
      toast('success', 'Demo reset', 'The simulation is back to its start state.');
    } catch (e) { toast('danger', 'Could not reset the demo', e.message); }
  };
  const goInc = useCallback((i) => setInc((c) => (c ? { ...c, i } : c)), []);
  const applyNext = useCallback(async () => {
    const c = incRef.current;
    if (!c || c.busy || c.applied >= c.info.actions.length) return;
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
        const adv = advs.list.find((a) => a.id === incInfo.advisoryId);
        const row = imp.applied.find((r) => r.id === incInfo.advisoryId);
        setInc((c) => (c && c.info === incInfo ? { ...c, adv: adv || c.adv, proof: row?.proof || adv?.proof || c.proof, seen: c.seen || adv?.status === 'open' } : c));
        reload();
      } catch { /* keep the last reading */ }
    };
    poll();
    const timer = setInterval(poll, 2500);
    return () => { alive = false; clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incInfo]);
  // Auto-advance. With reduced motion the presenter steps through by hand instead. Keyed on the step state only,
  // so the 2.5 s poll (which replaces the object) does not restart the timers.
  const incStep = inc?.i; const incSeen = inc?.seen; const incApplied = inc?.applied; const incBusy = inc?.busy; const incTotal = inc?.info.actions.length;
  useEffect(() => {
    if (incStep == null || !motion) return undefined;
    let timer;
    if (incStep === 0 && incSeen) timer = setTimeout(() => goInc(1), 2500);
    else if (incStep === 1) timer = setTimeout(() => goInc(2), 7000);
    else if (incStep === 2 && incApplied < incTotal && !incBusy) timer = setTimeout(applyNext, 3500);
    else if (incStep === 2 && incApplied >= incTotal) timer = setTimeout(() => goInc(3), 2500);
    return () => clearTimeout(timer);
  }, [incStep, incSeen, incApplied, incBusy, incTotal, motion, goInc, applyNext]);
  // Keep the incident card in view as each step arrives (the canvas can be taller than the screen).
  const incCard = useRef(null);
  useEffect(() => { if (incStep != null) incCard.current?.scrollIntoView({ block: 'nearest', behavior: motion ? 'smooth' : 'auto' }); }, [incStep, motion]);
  useEffect(() => { setInc(null); }, [plant]);
  const incZone = incInfo ? data?.zones.find((z) => z.id === incInfo.zone) : null;
  const incNext = () => {
    if (!inc) return;
    if (inc.i === 0 && inc.seen) goInc(1);
    else if (inc.i === 1) goInc(2);
    else if (inc.i === 2) { if (inc.applied < inc.info.actions.length) applyNext(); else goInc(3); }
  };
  // "Recovered" only when the live signal is back in band AND the zone's own health has cleared — never earlier.
  const zoneHealth = incZone?.overlays?.health?.rag;
  const sigBack = inc?.proof?.status === 'recovered' || inc?.proof?.status === 'steady';
  const recoveryTitle = sigBack && zoneHealth === 'normal' ? 'Zone recovered' : sigBack ? 'Signal recovered · zone still clearing' : 'Zone recovers';
  const incCanNext = inc && !inc.busy && ((inc.i === 0 && inc.seen) || inc.i === 1 || inc.i === 2);
  const TYPE_TONE = { Predict: 'ai', Optimise: 'success', Detect: 'warning', Vision: 'info', GenAI: 'ai' };
  const counts = data ? data.zones.reduce((a, z) => { const r = z.overlays?.[overlay]?.rag; if (r) a[r] = (a[r] || 0) + 1; return a; }, {}) : {};
  const download = () => studio.open({
    title: 'Digital twin', subtitle: `${data.plantName} · zone status by overlay`, filters: [{ k: 'Plant', v: data.plantName }, { k: 'Overlay', v: overlay }],
    sections: [
      tableSection('zones', 'Zones', ['Zone', ...data.overlays.map((o) => o.label), 'Open advisories'], data.zones.map((z) => [z.name, ...data.overlays.map((o) => z.overlays[o.key]?.rag || '—'), z.advisories.length])),
      tableSection('ai', 'AI models by zone', ['Zone', 'Model', 'Type', 'Live output'], data.zones.flatMap((z) => (z.ai || []).map((m) => [z.name, m.name, m.type, m.output]))),
      textSection('note', 'About this model', `${data.note} The 3D view is procedural (simple shapes laid out from the site model), not a CAD or laser-scan model.`),
    ],
  });
  return (
    <div className="page">
      <PageHeader title="Digital twin" subtitle="The plant as one live model — every zone coloured by its live KPIs, with open advisories pinned where they happen"
        actions={data && <button type="button" className="app-control-btn btn-md" onClick={download}><Download size={14} /> Download page</button>} />
      <PageAdvisoryStrip pageId="twin" match={(a) => a.plant === plant} />
      {data?.story && (
        <div className="twin-story">
          <Factory size={15} /><span><b>{data.plantName}</b> · {data.story}</span>
          {data.aiSummary && <span className="twin-story-ai"><Sparkles size={13} /> {data.aiSummary.models} AI models live{data.aiSummary.impactLakhMonth ? ` · ₹${data.aiSummary.impactLakhMonth} lakh/month at stake in open advisories` : ''}</span>}
          {!walk && <button type="button" className="app-primary-btn btn-sm" onClick={startWalk}><Route size={13} /> Walk the process</button>}
          {isAdmin && !inc && <button type="button" className="app-ai-btn btn-sm" onClick={startIncident}><Play size={13} /> Play the incident</button>}
          {isAdmin && <button type="button" className="app-ghost-btn btn-sm" onClick={resetDemo}><RotateCcw size={13} /> Reset demo</button>}
        </div>
      )}
      <PlantBar plant={plant} setPlant={(v) => { setZone(null); setPlant(v); }}>
        <label className="fb-field fb-wide"><span className="app-label">Overlay</span>
          <Segmented label="Overlay" options={(data?.overlays || [{ key: 'health', label: 'Health' }]).map((o) => ({ value: o.key, label: o.label }))} value={overlay} onChange={setOverlay} /></label>
        <label className="fb-field"><span className="app-label">View</span>
          <Segmented label="View" options={[{ value: '3d', label: '3D', disabled: !webgl }, { value: 'plan', label: 'Plan' }]} value={view} onChange={setView} /></label>
      </PlantBar>
      <PageState data={data} error={error} reload={reload}>
        {data && (
          <div className="twin-split">
            <section className="astk-panel is-flush">
              <div className="twin-wrap">
                {view === '3d' ? (
                  <Suspense fallback={<div className="app-skeleton" style={{ height: '100%' }} />}>
                    <Twin3D zones={data.zones} flow={data.flow} overlay={overlay} selected={zone} onSelect={setZone} tokens={t} motion={motion} />
                  </Suspense>
                ) : <TwinPlan zones={data.zones} flow={data.flow} overlay={overlay} selected={zone} onSelect={setZone} />}
                <div className="twin-float tl twin-legend">
                  <span className="lg-row"><b>{data.plantName}</b>&nbsp;· {data.overlays.find((o) => o.key === overlay)?.label}</span>
                  <span className="lg-row"><i style={{ background: t['app-success'] }} /> Normal · {counts.normal || 0}</span>
                  <span className="lg-row"><i style={{ background: t['app-warning'] }} /> Warning · {counts.warning || 0}</span>
                  <span className="lg-row"><i style={{ background: t['app-danger'] }} /> Critical · {counts.critical || 0}</span>
                  <span className="lg-row"><i style={{ background: t['app-text-faint'] }} /> No data for this overlay</span>
                  <span className="lg-row"><i style={{ background: t['app-advisory'], borderRadius: 999 }} /> Open advisory</span>
                  <span className="lg-row"><i style={{ background: t['app-violet'], transform: 'rotate(45deg) scale(.8)' }} /> AI model running</span>
                  <span className="lg-row"><i style={{ background: t['app-teal'], height: 4 }} /> Material flow</span>
                </div>
                {stage && (
                  <div className="twin-float bc twin-walk" role="region" aria-label="Process walkthrough">
                    <div className="tw-head"><span className="tw-step">Step {walk.i + 1} of {stages.length}</span><b>{stage.title}</b>
                      <button type="button" className="icon-btn" aria-label="Exit walkthrough" onClick={stopWalk}><X size={14} /></button></div>
                    <p>{stage.text}</p>
                    {sel?.ai?.length > 0 && <p className="tw-ai"><Sparkles size={12} /> <b>AI here:</b> {sel.ai.map((m) => m.name).join(' · ')}</p>}
                    <div className="tw-ctl">
                      <button type="button" className="app-ghost-btn btn-sm" disabled={walk.i === 0} onClick={() => goStep(walk.i - 1)}><ChevronLeft size={13} /> Back</button>
                      <button type="button" className="app-ghost-btn btn-sm" onClick={() => setWalk({ ...walk, playing: !walk.playing })}>{walk.playing ? <><Pause size={13} /> Pause</> : <><Play size={13} /> Play</>}</button>
                      <button type="button" className="app-primary-btn btn-sm" disabled={walk.i + 1 >= stages.length} onClick={() => goStep(walk.i + 1)}>Next <ChevronRight size={13} /></button>
                    </div>
                    <div className="tw-bar"><i style={{ width: `${((walk.i + 1) / stages.length) * 100}%` }} /></div>
                  </div>
                )}
                {inc && (
                  <div ref={incCard} className="twin-float bc twin-walk tw-inc" role="region" aria-label="Incident replay" aria-live="polite">
                    <div className="tw-head"><span className="tw-step">Step {inc.i + 1} of {incSteps}</span>
                      <b>{['Incident starts', 'AI advisory appears', 'A person approves', recoveryTitle][inc.i]}</b>
                      <button type="button" className="icon-btn" aria-label="Close the incident replay" onClick={() => setInc(null)}><X size={14} /></button></div>
                    {inc.i === 0 && <p>{inc.info.title} at {inc.info.plantName}. Signals at the <b>{incZone?.name || 'plant'}</b> start to drift — the simulation is escalating this incident from a clean start. {inc.seen ? 'The AI has caught it.' : 'Watching for the AI to catch it — in the simulation this takes about 20 seconds.'}</p>}
                    {inc.i === 1 && (
                      <p><b>{inc.adv?.title || inc.info.title}</b>. The <b>{incZone?.name}</b> zone {incZone?.overlays?.ai?.rag === 'critical' ? 'turns red' : 'is flagged'} on the AI forecast. Confidence <b>{inc.adv?.confidence ?? inc.info.confidence}%</b> · ≈ <b>₹{inc.adv?.impactLakh ?? inc.info.impactLakh} lakh/month</b> at stake (simulated / estimated) · {inc.adv?.engine || inc.info.engine}.{' '}
                        {incZone?.overlays?.ai?.rag && <StatusChip tone={RAG_TONE[incZone.overlays.ai.rag]}>{incZone.name}: {incZone.overlays.ai.rag}</StatusChip>}</p>
                    )}
                    {inc.i === 2 && (
                      <>
                        <p className="small">Recommend, a person approves — nothing writes back to the DCS. In this demo the presenter approves each action:</p>
                        <ul className="tw-actions">{inc.info.actions.map((a) => (
                          <li key={a.idx} className={inc.applied > a.idx ? 'is-done' : inc.applied === a.idx ? 'is-next' : ''}>
                            {inc.applied > a.idx ? <CheckCircle2 size={12} aria-label="Applied" /> : <span className="tw-dot" aria-hidden="true" />} <b>{a.role}:</b> {a.text}
                          </li>))}
                        </ul>
                      </>
                    )}
                    {inc.i === 3 && (
                      <>
                        {inc.proof ? <ProofBlock p={inc.proof} /> : <p className="small">Waiting for the first reading after the actions…</p>}
                        <p className="small">{recoveryTitle === 'Zone recovered' ? 'The signal is back in its band and the zone has cleared.' : sigBack ? 'The signal is back in its band. The zone stays coloured while its slower, windowed KPIs clear — it is not painted green early.' : 'The simulation is easing the incident down as the actions take effect — this is live, not scripted.'}{' '}
                          {incZone?.overlays?.ai?.rag && <StatusChip tone={RAG_TONE[incZone.overlays.ai.rag]}>AI forecast: {incZone.overlays.ai.rag}</StatusChip>}{' '}
                          {zoneHealth && <StatusChip tone={RAG_TONE[zoneHealth]}>{incZone.name} health: {zoneHealth}</StatusChip>}</p>
                      </>
                    )}
                    <div className="tw-ctl">
                      {!motion && <button type="button" className="app-primary-btn btn-sm" disabled={!incCanNext} onClick={incNext}>{inc.i === 2 && inc.applied < inc.info.actions.length ? 'Approve next action' : 'Next'} <ChevronRight size={13} /></button>}
                      <button type="button" className="app-ghost-btn btn-sm" onClick={resetDemo}><RotateCcw size={13} /> Reset demo</button>
                    </div>
                    <div className="tw-bar"><i style={{ width: `${((inc.i + 1) / incSteps) * 100}%` }} /></div>
                  </div>
                )}
                <div className="twin-float tr"><StatusChip tone="neutral">{view === '3d' ? <><Box size={11} /> Drag to orbit · scroll to zoom</> : <><MapIcon size={11} /> Plan view</>}</StatusChip></div>
              </div>
            </section>
            <div className="section-gap">
              {sel ? (
                <Panel eyebrow="Selected zone" title={sel.name} actions={<button type="button" className="app-ghost-btn btn-sm" onClick={() => setZone(null)}>Clear</button>}>
                  <div className="section-gap">
                    {(sel.ai?.length > 0 || sel.assets?.length > 0) && (
                      <div className="twin-ai">
                        <div className="adv-why"><Sparkles size={12} /> AI at work here</div>
                        {(sel.ai || []).map((m) => (
                          <div key={m.name} className="twin-ai-row">
                            <div className="row"><StatusChip tone={TYPE_TONE[m.type] || 'ai'}>{m.type}</StatusChip><b className="small">{m.name}</b></div>
                            <div className={`small rag-text-${m.rag}`}>{m.output}</div>
                            <div className="small faint">{m.what}</div>
                          </div>
                        ))}
                        <AssetAI assets={sel.assets} />
                        {sel.overlays.ai && <div className="twin-ai-fc"><span className="adv-why">AI forecast · next 2 h</span><span className={`small rag-text-${sel.overlays.ai.rag}`}>{sel.overlays.ai.kpis[0].value}</span>{sel.overlays.ai.kpis[1] && <span className="small faint">{sel.overlays.ai.kpis[1].label} {sel.overlays.ai.kpis[1].value}</span>}</div>}
                      </div>
                    )}
                    {data.overlays.filter((o) => o.key !== 'health' && o.key !== 'ai' && sel.overlays[o.key]).map((o) => (
                      <div key={o.key}>
                        <div className="adv-why">{o.label}</div>
                        {sel.overlays[o.key].kpis.map((k) => (
                          <div key={k.id} className="domain-kpi"><span className="dk-label">{k.label}</span><span className={`dk-value rag-text-${k.rag}`}>{k.value}<small>{k.unit ? ` ${k.unit}` : ''}</small></span></div>
                        ))}
                      </div>
                    ))}
                    {sel.advisories.length > 0 && <div><div className="adv-why">Open advisories</div>{sel.advisories.map((a) => <div key={a.id} className="row" style={{ marginTop: 4 }}><StatusChip tone={SEV_TONE[a.severity]}>{a.severity}</StatusChip><span className="small">{a.title}</span></div>)}</div>}
                    <button type="button" className="app-primary-btn btn-md" onClick={() => navigate(`${sel.route}?plant=${plant}`)}>Open {sel.name.split(' (')[0].toLowerCase()} page <ArrowRight size={13} /></button>
                  </div>
                </Panel>
              ) : data.aiSummary && (
                <Panel eyebrow="S!aP intelligence layer" title={`AI across ${data.plantName}`}>
                  <div className="section-gap">
                    <div className="twin-ai-stats">
                      <div><b>{data.aiSummary.models}</b><span>models live</span></div>
                      <div><b>{data.aiSummary.open}</b><span>open advisories</span></div>
                      <div><b>₹{data.aiSummary.impactLakhMonth}L</b><span>at stake / month</span></div>
                    </div>
                    <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{Object.entries(data.aiSummary.types).map(([k, n]) => <StatusChip key={k} tone={TYPE_TONE[k] || 'ai'}>{n} {k}</StatusChip>)}</div>
                    <p className="small faint" style={{ margin: 0 }}>Violet chips on the model mark where each model runs. Switch the overlay to <b>AI forecast</b> to see where the plant is heading in the next two hours, or walk the process step by step.</p>
                    <button type="button" className="app-primary-btn btn-md" onClick={startWalk}><Route size={13} /> Walk the process</button>
                  </div>
                </Panel>
              )}
              <Panel eyebrow={`${data.zones.length} zones · keyboard friendly`} title="Zones">
                <ul className="zone-list">
                  {data.zones.map((z) => {
                    const r = z.overlays?.[overlay]?.rag;
                    return (
                      <li key={z.id}><button type="button" className={`zone-btn ${zone === z.id ? 'is-on' : ''}`} onClick={() => setZone(z.id === zone ? null : z.id)} aria-pressed={zone === z.id}>
                        <span className={`kpi-rag-dot rag-${r || 'none'}`} /><span className="grow">{z.name}</span>{z.ai?.length > 0 && <Sparkles size={11} className="twin-ai-ico" aria-label={`${z.ai.length} AI models`} />}{z.advisories.length > 0 && <StatusChip tone="ai">{z.advisories.length}</StatusChip>}
                      </button></li>
                    );
                  })}
                </ul>
              </Panel>
              <SimNote text={data.note} />
            </div>
          </div>
        )}
      </PageState>
    </div>
  );
}
