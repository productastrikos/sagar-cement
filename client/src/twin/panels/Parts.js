// The level below a component: the pieces it is built from, how each one fails,
// and which of them best explains what the live signals show. The ranking comes
// from model/rootcause.js; the pieces and their failure modes from model/anatomy.js.
import React, { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronRight, CircleHelp, Sparkles, Wrench } from 'lucide-react';
import { KV, StatusChip } from '../../components/ui';
import { causesOf } from '../model/rootcause';
import { num } from '../model/signals';

const no = (i) => String(i + 1).padStart(2, '0'); const arrow = (d) => (d > 0 ? '↑' : '↓'); const TONE = { normal: 'success', warning: 'warning', critical: 'danger' };
const reading = (s) => `${s.label} ${s.v == null ? '—' : num(s.v, s.dp)}${s.unit ? ` ${s.unit}` : ''}`;
const NOTE = 'Ranked by S!aP from live signals and the usual failure modes of this machine type. It says what to check first; a person confirms the cause.';

/** Signals that speak for a piece, each with the way it would move if the piece were failing. */
function Evidence({ r, all }) {
  const list = all ? r.ev : r.ev.filter((e) => e.x >= 0.45); if (!list.length) return <p className="dt-ev-none">{r.ev.length ? 'The signals that would show it are all normal.' : 'No live signal shows this. It needs the check below.'}</p>;
  return <ul className="dt-evs">{list.map((e) => <li key={e.s.id} className={e.x >= 1.05 ? 'is-out' : e.x >= 0.45 ? 'is-near' : ''}><b>{arrow(e.dir)}</b><span>{reading(e.s)}</span><em>{e.word}</em></li>)}</ul>;
}

/** Symptom → failure → why → why → root cause, then how to confirm and what to do. */
function Ladder({ r, failing }) {
  const p = r.p; const top = r.ev.find((e) => e.x >= 0.45);
  const rows = [top ? ['Seen', `${reading(top.s)}, ${top.word}`] : ['Would show as', p.sigs.length && r.ev.length ? `${r.ev[0].s.label} ${r.ev[0].dir > 0 ? 'rising' : 'falling'}` : 'Found on inspection only'], ['Failure', p.fail], ['Why', p.why[0]], ['Why', p.why[1]], ['Root cause', p.why[2]]];
  return <><ol className={`dt-why ${failing ? '' : 'is-calm'}`}>{rows.map(([k, t], i) => <li key={i} className={k === 'Root cause' ? 'is-root' : ''}><small>{k}</small><span>{t}</span></li>)}</ol><dl className="dt-do"><dt>Confirm it</dt><dd>{p.check}</dd><dt>Fix it</dt><dd>{p.fix}</dd></dl></>;
}

/** The root cause tree of a component. */
export function Causes({ x, e, c }) {
  const { causes: R, go, show, ask } = x; const [open, setOpen] = useState(R.list[0].p.id); const [all, setAll] = useState(false); const max = R.list[0].share || 1; const rows = all ? R.list : R.list.slice(0, 4);
  return (
    <section className="dt-sec dt-causes"><h3><CircleHelp size={13} /> {R.failing ? 'What is behind it' : 'What would fail first'} <StatusChip tone="ai">Root cause</StatusChip></h3>
      <p className="dt-read-line">{R.failing ? <>{R.bad.slice(0, 2).map(reading).join(' and ')} {R.bad.length > 1 ? 'are' : 'is'} outside limits. The best match is <b>{R.list[0].p.name.toLowerCase()}</b>: {R.list[0].p.fail.toLowerCase()}.</> : R.watch ? <>Every signal is inside its limits. {R.watch.label} is the closest to one.</> : <>Every signal is well inside its limits. These are the pieces that usually go first.</>}</p>
      <ol className="dt-cz">{rows.map((r) => { const on = open === r.p.id; return <li key={r.p.id} className={on ? 'is-open' : ''}><button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : r.p.id)}>{on ? <ChevronDown size={12} /> : <ChevronRight size={12} />}<span className="grow"><b>{r.p.name}</b><small>{r.p.fail}</small></span><em>{r.share}%</em><i style={{ width: `${(r.share / max) * 100}%` }} className={R.failing && r.ev.some((v) => v.x >= 1.05) ? 'is-hot' : ''} /></button>
        {on && <div><Evidence r={r} /><Ladder r={r} failing={R.failing} /><button type="button" className="app-control-btn btn-sm" onClick={() => { go({ zone: e.zone, eq: e.id, cmp: c.id, pc: r.p.id }); show('parts'); }}><Wrench size={12} /> Show this piece</button></div>}</li>; })}</ol>
      <div className="dt-row">{R.list.length > 4 && <button type="button" className="app-ghost-btn btn-sm" onClick={() => setAll(!all)}>{all ? 'Show the top four' : `All ${R.list.length} pieces`}</button>}{!x.bench && <button type="button" className="app-primary-btn btn-sm" onClick={() => show('parts')}><Wrench size={12} /> Take it apart</button>}<button type="button" className="app-control-btn btn-sm" onClick={() => ask(`What is the root cause on ${c.name.toLowerCase()} and what should we check first?`)}><Sparkles size={12} /> Ask S!a</button></div>
      <p className="dt-note">{NOTE}</p>
    </section>
  );
}

/** Parts list of the assembly on the workbench, numbered like the labels on the model. */
export function Pieces({ x, e, c }) {
  const { causes: R, go } = x;
  return <section className="dt-sec"><div className="dt-codeline"><span className="dt-code">{e.code}</span> {c.name}</div><h2 className="panel-title">{R.A.name}</h2><ul className="dt-list dt-pcs">{R.A.pieces.map((p, i) => { const r = R.by[p.id]; return <li key={p.id}><button type="button" onClick={() => go({ zone: e.zone, eq: e.id, cmp: c.id, pc: p.id })}><span className="dt-no">{no(i)}</span><span className={`kpi-rag-dot rag-${r.state}`} role="img" aria-label={r.state} /><span className="grow"><b>{p.name}</b><small>{p.spec}</small></span><em>{p.qty}</em><ChevronRight size={13} /></button></li>; })}</ul><p className="dt-note">Typical build for this machine type. Sizes, makes and bolt torques are to be replaced with Sagar’s own parts list.</p></section>;
}

/** One piece: what it is, what state it is likely in, how it fails and how to be sure. */
export function Piece({ x, e, c }) {
  const { causes: R, sel, go } = x; const r = R.by[sel.pc]; const p = r.p; const i = R.A.pieces.indexOf(p); const rank = R.list.indexOf(r) + 1; const at = (d) => R.A.pieces[(i + d + R.A.pieces.length) % R.A.pieces.length];
  return (
    <>
      <section className="dt-sec"><div className="dt-codeline"><span className="dt-code">{e.code}/{no(e.comps.indexOf(c))}/{no(i)}</span> {R.A.name}</div><h2 className="panel-title">{p.name}</h2>
        <div className="dt-big"><b>{r.cond}</b><span>of 100, likely condition</span><StatusChip tone={TONE[r.state]}>{r.state === 'normal' ? 'Good' : r.state === 'warning' ? 'Watch' : 'Act'}</StatusChip></div>
        <KV items={[['Quantity', p.qty], ['Build', p.spec], ['Likely cause rank', `${rank} of ${R.list.length} (${r.share}%)`]]} />
        <div className="dt-row"><button type="button" className="app-ghost-btn btn-sm" onClick={() => go({ ...sel, pc: at(-1).id })}>Previous piece</button><button type="button" className="app-ghost-btn btn-sm" onClick={() => go({ ...sel, pc: at(1).id })}>Next piece <ArrowRight size={12} /></button></div></section>
      <section className="dt-sec dt-causes"><h3>How it fails, and why</h3><Ladder r={r} failing={r.top >= 1.05} /></section>
      <section className="dt-sec dt-causes"><h3>What the signals say</h3><Evidence r={r} all /><p className="dt-note">Condition is an estimate from the component’s signals and health score, not a measurement of this piece. {NOTE}</p></section>
    </>
  );
}

/** Machine level: the piece behind each component that needs a look, worst first. */
export function Suspects({ x, e }) {
  const { go, plant } = x; const rows = useMemo(() => e.comps.map((c) => ({ c, R: causesOf(e, c, plant) })).filter((q) => q.R).map((q) => ({ ...q, r: q.R.list[0] })).sort((a, b) => b.r.top + (b.R.failing ? 1 : 0) - a.r.top - (a.R.failing ? 1 : 0)).slice(0, 5), [e, plant]); if (!rows.length) return null; const bad = rows.some((q) => q.R.failing);
  return <section className="dt-sec dt-causes"><h3><CircleHelp size={13} /> {bad ? 'Root causes to check first' : 'What usually goes first'}</h3><ul className="dt-list">{rows.map(({ c, R, r }) => <li key={c.id}><button type="button" onClick={() => go({ zone: e.zone, eq: e.id, cmp: c.id })}><span className={`kpi-rag-dot rag-${R.failing ? c.rag : 'normal'}`} role="img" aria-label={R.failing ? c.rag : 'normal'} /><span className="grow"><b>{r.p.fail}</b><small>{c.name} › {r.p.name} › {r.p.why[2]}</small></span><em>{r.share}%</em><ChevronRight size={13} /></button></li>)}</ul></section>;
}

const COMMON = new Set(['plant', 'house', 'main', 'line', 'field', 'room', 'cement', 'power', 'heat', 'material', 'system', 'pumps']);
/** Why mode: the pieces behind an advisory, found on the machines in its zones that are outside limits. */
export function Behind({ data, inc, open }) {
  const rows = useMemo(() => {
    const all = data.equipment.filter((e) => inc.zones.includes(e.zone) || (inc.assetId && e.comps.some((c) => c.assetId === inc.assetId))).flatMap((e) => e.comps.map((c) => ({ e, c, R: causesOf(e, c, data.plant) }))).filter((q) => q.R?.failing).map((q) => ({ ...q, r: q.R.list[0] })).sort((a, b) => b.r.top - a.r.top);
    // The machines the advisory speaks of, if it names any; otherwise everything in its zones that is outside limits.
    const says = `${inc.title} ${inc.full || ''} ${inc.cause}`.toLowerCase(); const named = all.filter(({ e, c }) => (inc.assetId && c.assetId === inc.assetId) || `${e.name} ${c.name}`.toLowerCase().split(/[^a-z]+/).some((w) => w.length > 3 && !COMMON.has(w) && says.includes(w))); return (named.length ? named : all).slice(0, 4);
  }, [data, inc]);
  if (!rows.length) return null;
  return <section className="dt-sec dt-causes"><h3>Down to the piece <small>select one to take it apart</small></h3><ul className="dt-list">{rows.map(({ e, c, r }) => <li key={e.id + c.id}><button type="button" onClick={() => open({ zone: e.zone, eq: e.id, cmp: c.id, pc: r.p.id })}><span className={`kpi-rag-dot rag-${c.rag}`} role="img" aria-label={c.rag} /><span className="grow"><b>{r.p.name}: {r.p.fail.toLowerCase()}</b><small>{c.name === e.name ? '' : `${e.name} › `}{c.name} › {r.p.why[2]}</small></span><em>{r.share}%</em><ChevronRight size={13} /></button></li>)}</ul></section>;
}
