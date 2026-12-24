// Lorries in the works: the list for the gate and the packing plant, and the
// card of the one selected. It reads the simulation about once a second; the
// 3D drawing runs on its own and never waits for React.
import React, { useEffect, useReducer } from 'react';
import { ArrowRight, Route, Sparkles, Truck, Video, X } from 'lucide-react';
import { KV, StatusChip } from '../../components/ui';
import { PACE, STEPS, doing, read } from '../model/trucks';
import { num } from '../model/signals';

const KIND = { Bag: 'Bags', Bulk: 'Bulk', Material: 'Raw material', Limestone: 'Limestone' };
const ragOf = (t, free) => (t.min > free ? 'critical' : t.min > free * 0.75 || t.hold === 'wb3' ? 'warning' : 'normal');
const kg = (v) => (v == null ? '—' : `${num(v, 2)} t`);

/** Redraw the panel at a steady, slow beat. */
function useBeat(ms) { const [, beat] = useReducer((n) => n + 1, 0); useEffect(() => { const id = setInterval(beat, ms); return () => clearInterval(id); }, [ms]); }

function Card({ sim, t, free, x }) {
  const steps = STEPS[t.plan]; const by = {}; for (const e of t.log) by[e.key] = by[e.key] ? { ...e, t0: by[e.key].t0 } : e; const r = read(sim, t); const at = steps.findIndex(([k]) => k === t.state); const cement = t.plan === 'dispatch'; const weighed = t.gross != null; const over = weighed && cement ? Math.round((t.gross - t.tare - t.order) * 1000) : null;
  return (
    <section className="dt-sec dt-truck" aria-label={`Lorry ${t.plate}`}>
      <div className="dt-truck-h"><span className="dt-plate">{t.plate}</span><StatusChip tone={t.min > free ? 'danger' : t.hold ? 'warning' : 'info'}>{doing(t)}</StatusChip><button type="button" className="icon-btn sm" aria-label="Close the lorry card" onClick={() => x.setTruck(null)}><X size={13} /></button></div>
      <KV items={[['Load', cement ? `${KIND[t.kind]}, ${t.grade}` : t.grade], ...(cement ? [['Order', `${t.order} t${t.kind === 'Bag' ? ` (${t.order * 20} bags)` : ''}`]] : []), ...(cement && t.bayId ? [['Bay', t.bayId]] : [])]} />
      <div className="dt-facts"><div><b>{cement ? (t.leg >= 3 ? num(t.tare, 2) : '—') : weighed ? num(t.gross, 2) : '—'}</b><span>{cement ? 'Empty, t' : 'Full, t'}</span></div><div><b>{cement ? (weighed ? num(t.gross, 2) : '—') : t.sealed || t.leg >= 9 ? num(t.tare, 2) : '—'}</b><span>{cement ? 'Full, t' : 'Empty, t'}</span></div><div><b>{num(cement && weighed ? t.gross - t.tare : t.load, 2)}</b><span>{cement && !weighed ? 'On board, t' : 'Net, t'}</span></div></div>
      {over != null && <p className="dt-read-line">Net against the order: <b>{over > 0 ? '+' : ''}{over} kg</b>{t.again ? `. First weighing was ${kg(Math.abs(t.again))} ${t.again > 0 ? 'over' : 'under'}, so it was sent back.` : ', within tolerance.'}</p>}
      {t.plan !== 'limestone' && <div className="dt-wait" role="img" aria-label={`${Math.round(t.min)} of ${free} free minutes used`}><span><b>{Math.round(t.min)} min</b> in the works</span><span>detention after {free} min</span><i><u className={`rag-${ragOf(t, free)}`} style={{ width: `${Math.min(100, (t.min / free) * 100)}%` }} /></i></div>}
      {r && <div className="dt-ai-read"><h3><Sparkles size={12} /> What the yard data says</h3>
        <p><b>Out in about {Math.max(1, Math.round(r.left))} min</b>, {Math.round(r.total)} min in all{x.tat ? ` against a site average of ${x.tat}` : ''}.</p>{r.bay && <p><b>{t.leg < 4.5 ? 'Best bay' : 'Bay'}:</b> {r.bay.text}</p>}{r.why && <p><b>{r.cause ? `${r.cause}:` : 'Waiting:'}</b> {r.why}</p>}{r.act && <p className="dt-act"><ArrowRight size={12} /> {r.act}</p>}</div>}
      <ol className="dt-steps">{steps.map(([k, label], i) => { const e = by[k]; const now = i === at; return <li key={k} className={now ? 'is-now' : e ? 'is-done' : ''} aria-current={now ? 'step' : undefined}><span className="grow">{label}</span>{e && <em>{now ? `${Math.max(0, Math.round(t.min - e.t0))} min so far` : `${Math.max(0, Math.round((e.t1 ?? t.min) - e.t0))} min`}</em>}</li>; })}</ol>
      <div className="dt-row"><button type="button" className={x.follow ? 'app-primary-btn btn-sm' : 'app-control-btn btn-sm'} aria-pressed={x.follow} onClick={() => x.setFollow(!x.follow)}><Video size={12} /> {x.follow ? 'Stop following' : 'Follow'}</button></div>
    </section>
  );
}

/** `zone` shows the list; a selected lorry shows its card above it. */
export default function Trucks({ sim, yard, zone, x }) {
  useBeat(800); const list = zone === 'gate' || zone === 'packing'; const free = yard?.freeMin || 120; const t = x.truck ? sim.trucks.find((q) => q.id === x.truck) : null; const { truck, setTruck } = x; const gone = truck && !t;
  useEffect(() => { if (!gone) return undefined; const id = setTimeout(() => setTruck(null), 4000); return () => clearTimeout(id); }, [gone, setTruck]);
  if (!list && !truck) return null; const all = sim.trucks.filter((q) => (zone === 'packing' ? q.plan === 'dispatch' && q.leg >= 3 && q.leg < 11 : q.plan !== 'limestone')).sort((a, b) => b.min - a.min); const wb = Object.entries(sim.wb).filter(([, w]) => !w.up).map(([id]) => id);
  return (
    <>
      {gone && <p className="dt-read-line">That lorry has left the works.</p>}
      {t && <Card sim={sim} t={t} free={free} x={{ ...x, tat: yard?.tat }} />}
      {list && <section className="dt-sec"><h3><Truck size={13} /> Trucks <small>{all.length} {zone === 'packing' ? 'at the packing plant' : 'in the works'}{wb.length ? `, ${wb.join(', ')} down` : ''}</small><button type="button" className="app-ghost-btn btn-sm" aria-pressed={x.routes} onClick={() => x.setRoutes(!x.routes)}><Route size={12} /> {x.routes ? 'Hide routes' : 'Show routes'}</button></h3>
        <ul className="dt-list">{all.slice(0, 14).map((q) => <li key={q.id}><button type="button" className={q.id === truck ? 'is-on' : ''} onClick={() => setTruck(q.id)}><span className={`kpi-rag-dot rag-${ragOf(q, free)}`} role="img" aria-label={q.min > free ? 'Past the free time' : 'Within the free time'} /><span className="grow"><b>{q.plate}</b><small>{doing(q)}</small></span><em>{Math.round(q.min)}<small> min</small></em></button></li>)}</ul>
        <p className="dt-note">Simulated lorries, driven by the yard data: line, bays, loading rates and weighbridges. Standing times run {PACE} times faster than at the works; driving is at true speed. Minutes are works minutes.</p></section>}
    </>
  );
}
