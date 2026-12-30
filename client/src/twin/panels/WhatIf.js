// What-if, input side: pick a playbook or describe a change, set the
// disturbance and the levers, choose what matters and let the finder propose
// a plan. The results sit under the stage (WhatIfDock).
import React, { useState } from 'react';
import { Check, ChevronDown, ChevronRight, Lock, LockOpen, RefreshCw, RotateCcw, Sparkles, Wand2 } from 'lucide-react';
import { Segmented, StatusChip, Toggle } from '../../components/ui';
import { COEF, GOALS, newValue } from '../model/whatif';
import { HORIZONS } from '../model/playbooks';
import { say } from '../model/say';
import { num, signed, stamp } from '../model/signals';

const u = (x) => (x.kind === 'pct' ? '%' : x.unit);
export function Slider({ x, v, set, locked, lock, target }) {
  const p = ((v - x.min) / (x.max - x.min || 1)) * 100; const z = ((0 - x.min) / (x.max - x.min || 1)) * 100;
  if (x.kind === 'sw') return <div className={`dt-lever ${v ? 'is-on' : ''}`}><div className="dt-lh"><span className="grow">{x.label}</span><Toggle on={!!v} onChange={(on) => set(on ? 1 : 0)} label={x.label} /></div></div>;
  return (
    <div className={`dt-lever ${v ? 'is-on' : ''}`}>
      <div className="dt-lh"><span className="grow">{x.label}</span><b>{v ? (x.min < 0 ? signed(v, x.dp || (x.step < 1 ? 1 : 0)) : num(v, x.step < 1 ? 1 : 0)) : '0'} {u(x)}</b>{lock && <button type="button" className={`dt-lock ${locked ? 'is-on' : ''}`} aria-label={locked ? `Unlock ${x.label}` : `Keep ${x.label} as set`} title={locked ? 'The plan finder keeps this value' : 'The plan finder may change this'} onClick={lock}>{locked ? <Lock size={11} /> : <LockOpen size={11} />}</button>}</div>
      <input type="range" min={x.min} max={x.max} step={x.step} value={v} aria-label={`${x.label}, ${u(x)}`} onChange={(e) => set(Number(e.target.value))} style={{ '--a': `${Math.min(p, z)}%`, '--b': `${Math.max(p, z)}%`, '--z': `${z}%` }} />
      {target && x.base != null && x.base !== 0 && <small>{v ? `${num(newValue(x, 0), x.dp)} → ${num(newValue(x, v), x.dp)}` : `now ${num(newValue(x, 0), x.dp)}`} {x.unit}</small>}
    </div>
  );
}
const Fold = ({ title, note, open, onToggle, children }) => <section className="dt-sec dt-fold"><button type="button" className="dt-fh" aria-expanded={open} onClick={onToggle}>{open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}<h3>{title}</h3><small>{note}</small></button>{open && children}</section>;

export default function WhatIf({ wi }) {
  const { B, books, levers, shocks, hours, book, patch, locked, weights, found } = wi; const [open, setOpen] = useState({ books: true, shock: false, levers: true }); const [q, setQ] = useState(''); const [heard, setHeard] = useState(null); if (!B) return null;
  const tog = (k) => setOpen((o) => ({ ...o, [k]: !o[k] })); const cur = books.find((b) => b.id === book); const setL = (id, v) => patch((x) => ({ levers: Object.fromEntries(Object.entries({ ...x.levers, [id]: v }).filter(([, n]) => n)), found: null })); const setS = (id, v) => patch((x) => ({ shocks: Object.fromEntries(Object.entries({ ...x.shocks, [id]: v }).filter(([, n]) => n)), found: null }));
  const groups = [...new Set(B.levers.map((l) => l.group))]; const nL = Object.keys(levers).length; const nS = Object.keys(shocks).length; const hasInc = wi.base.incidents.some((i) => i.actions.some((a) => !a.applied));
  const hear = (e) => { e.preventDefault(); const r = say(q, B); setHeard(r); if (r.got.length) { patch((x) => ({ levers: r.levers, shocks: r.shocks, hours: r.hours || x.hours, book: null, found: null, locked: Object.fromEntries(Object.keys(r.levers).map((k) => [k, true])) })); wi.setStep(null); setOpen({ books: false, shock: Object.keys(r.shocks).length > 0, levers: true }); } };
  return (
    <>
      <form className="dt-say" onSubmit={hear}><Wand2 size={14} aria-hidden="true" /><input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Describe a what-if" placeholder={B.type === 'integrated' ? 'What if we cut feed 5% and raise TSR to 10%?' : 'What if slag is wet and we grind 10 finer?'} /><button type="submit" className="app-control-btn btn-sm" disabled={!q.trim()}>Set up</button></form>
      {heard && <p className="dt-note">{heard.got.length ? <>Set: {heard.got.join(', ')}.{heard.missed.length ? <> <b>Not modelled:</b> “{heard.missed.join('”, “')}”.</> : ' Adjust anything below.'}</> : <>No lever found in that. Try “cut feed 5% for 2 days” or “kiln stops for 24 hours”.</>}</p>}
      <div className="dt-row"><label className="dt-f"><span>Start from</span><Segmented size="sm" label="Start from" options={[{ value: 'now', label: `Now (${stamp(wi.base.at)})` }, { value: 'normal', label: 'Normal running', disabled: !hasInc }]} value={wi.normal ? 'normal' : 'now'} onChange={(v) => patch({ normal: v === 'normal', found: null })} /></label><button type="button" className="icon-btn sm" title="Take the latest live values" aria-label="Take the latest live values" onClick={wi.refresh}><RefreshCw size={12} /></button><button type="button" className="icon-btn sm" title="Clear the scenario" aria-label="Clear the scenario" onClick={wi.reset}><RotateCcw size={12} /></button></div>
      <div className="dt-row"><label className="dt-f"><span>Look ahead</span><Segmented size="sm" label="Look ahead" options={HORIZONS.map((h) => ({ value: h.h, label: h.label }))} value={HORIZONS.some((h) => h.h === hours) ? hours : null} onChange={(h) => { patch({ hours: h, found: null }); wi.setStep(null); }} /></label><label className="dt-f"><span>Cement grade</span><select className="dt-select" value={B.S.grade} onChange={(e) => patch({ grade: e.target.value, found: null })}>{wi.base.raw.strengths.map((s) => <option key={s.grade}>{s.grade}</option>)}</select></label></div>
      <Fold title="Playbooks" note={cur ? cur.title : `${books.length} ready-made cases`} open={open.books} onToggle={() => tog('books')}>
        <ul className="dt-books">{books.map((b) => <li key={b.id}><button type="button" className={book === b.id ? 'is-on' : ''} onClick={() => { wi.openBook(b.id); setHeard(null); setOpen({ books: false, shock: Object.keys(b.shocks).length > 0, levers: true }); }}><span className="dt-bt">{b.live ? <StatusChip tone="danger">Live now</StatusChip> : <StatusChip>{b.tag}</StatusChip>}</span><b>{b.title}</b><small>{b.why}</small></button></li>)}</ul>
      </Fold>
      {cur && <p className="dt-read-line">{cur.why}{wi.normal && ' This case starts from normal running, without today’s incident.'}</p>}
      <Fold title="What goes wrong" note={nS ? `${nS} set` : 'nothing set'} open={open.shock} onToggle={() => tog('shock')}>{B.shocks.map((x) => <Slider key={x.id} x={x} v={shocks[x.id] || 0} set={(v) => setS(x.id, v)} />)}</Fold>
      <Fold title="What we do" note={nL ? `${nL} move${nL > 1 ? 's' : ''}` : 'no moves yet'} open={open.levers} onToggle={() => tog('levers')}>{groups.map((g) => <div key={g} className="dt-lg"><h4>{g}</h4>{B.levers.filter((l) => l.group === g).map((x) => <Slider key={x.id} x={x} v={levers[x.id] || 0} set={(v) => setL(x.id, v)} target locked={!!locked[x.id]} lock={() => patch((s) => ({ locked: { ...s.locked, [x.id]: !s.locked[x.id] } }))} />)}</div>)}</Fold>
      <section className="dt-sec dt-goal"><h3><Sparkles size={13} /> Let the AI find a plan</h3><div className="dt-goals">{GOALS.map((g) => <label key={g.id}><span>{g.label}</span><input type="range" min={0} max={3} step={1} value={weights[g.id]} aria-label={`Weight on ${g.label}`} onChange={(e) => patch((x) => ({ weights: { ...x.weights, [g.id]: Number(e.target.value) } }))} style={{ '--a': '0%', '--b': `${(weights[g.id] / 3) * 100}%`, '--z': '0%' }} /><b>{['off', 'low', 'medium', 'high'][weights[g.id]]}</b></label>)}</div>
        <button type="button" className="app-ai-btn btn-md" onClick={wi.find}><Sparkles size={13} /> Find the best plan</button>
        {found && <div className="dt-found"><p><Check size={12} /> Tried {num(found.tried)} combinations inside every limit. {found.worth.length ? 'What each move adds:' : 'No move beats leaving things as they are.'}</p>{found.worth.map((q) => <div key={q.id}><span>{B.levers.find((l) => l.id === q.id)?.label}</span><i style={{ width: `${Math.max(4, (q.gain / found.worth[0].gain) * 100)}%` }} /></div>)}</div>}
        <p className="dt-note">Locked moves stay as you set them. Limits on strength, free lime, NOx, fan load and stock always apply.</p></section>
      <Fold title="How the model works" note={`${Object.keys(COEF).length} relations`} open={!!open.how} onToggle={() => tog('how')}><p className="dt-note">A small cement process model starts from the plant’s live values. Each move acts after its real delay. The sizes below are typical published values, not yet fitted to Sagar’s own data; a pilot would calibrate them.</p><ul className="dt-coef">{Object.values(COEF).map(([v, t]) => <li key={t}><b>{v}</b>{t}</li>)}</ul></Fold>
    </>
  );
}
