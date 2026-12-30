// Plans, input side: one card for each department with the changes it is allowed
// to ask for and the answer it would get on its own. One button puts them all
// together. The answer sits under the stage (PlansDock).
import React, { useState } from 'react';
import { Check, ChevronDown, ChevronRight, Combine, RefreshCw, RotateCcw, TriangleAlert, Ungroup } from 'lucide-react';
import { Segmented } from '../../components/ui';
import { deptsFor } from '../model/together';
import { Slider } from './WhatIf';
import { rupees, signed, stamp } from '../model/signals';

const LOOK = [{ value: 72, label: '3 days' }, { value: 168, label: '7 days' }, { value: 720, label: '30 days' }];
/** A move in a few words: "Kiln feed +4%". */
export const moveText = (l, v) => (l.kind === 'sw' ? l.label : `${l.label} ${signed(v, l.step < 1 ? 1 : 0)}${l.kind === 'pct' || l.unit === '%' ? '%' : ` ${l.unit}`}`);

export default function Plans({ pl }) {
  const { B, chk, moves, both } = pl; const [open, setOpen] = useState(null); if (!B || !chk) return null; const depts = deptsFor(B); const n = chk.plans.length;
  return (
    <>
      <section className="dt-sec"><h2 className="panel-title">Put the plans together</h2><p className="dt-read-line">Every department checks its own change. Here all of them run at once, from the plant as it reads now.</p></section>
      <div className="dt-row"><label className="dt-f"><span>Look ahead</span><Segmented size="sm" label="Look ahead" options={LOOK} value={pl.hours} onChange={(h) => pl.patch({ hours: h })} /></label><label className="dt-f"><span>Cement grade</span><select className="dt-select" value={B.S.grade} onChange={(e) => pl.patch({ grade: e.target.value })}>{pl.base.raw.strengths.map((s) => <option key={s.grade}>{s.grade}</option>)}</select></label><button type="button" className="icon-btn sm" title={`Readings taken at ${stamp(pl.base.at)}. Take the latest`} aria-label="Take the latest live readings" onClick={pl.refresh}><RefreshCw size={12} /></button><button type="button" className="icon-btn sm" title="Start again with an example from these readings" aria-label="Start again with an example" onClick={pl.reset}><RotateCcw size={12} /></button></div>
      {pl.example && <p className="dt-note">{pl.example === 'clash' ? 'An example' : 'The usual requests'}, worked out from {pl.base.mean > 1 ? `the mean of the ${pl.base.mean} minutes up to` : 'the readings at'} {stamp(pl.base.at)}. Open a department to change its plan.</p>}
      {pl.from && <p className="dt-note">Set to “{pl.from.title}”. <button type="button" className="dt-link" onClick={() => pl.patch({ moves: pl.from.moves, from: null })}>Go back to what was asked</button></p>}
      <ul className="dt-plans">{depts.map((d) => { const p = chk.plans.find((q) => q.id === d.id); const on = open === d.id; const set = d.levers.filter((l) => moves[l.id]); return (
        <li key={d.id} className={p ? 'is-on' : ''}><button type="button" className="dt-plan-h" aria-expanded={on} onClick={() => setOpen(on ? null : d.id)}>{on ? <ChevronDown size={13} /> : <ChevronRight size={13} />}<b>{d.name}</b>
          {p ? <span className={p.ok ? 'ok' : 'no'}>{p.ok ? <Check size={12} /> : <TriangleAlert size={12} />}{p.ok ? 'Fits alone' : 'Over a limit'}</span> : <span>No plan</span>}
          <small>{set.length ? set.map((l) => moveText(l, moves[l.id])).join(', ') : `Wants ${d.wants}`}</small>{p && <em>{rupees(p.net)} lakh</em>}</button>
          {on && <div className="dt-plan-b">{d.levers.map((l) => <Slider key={l.id} x={l} v={moves[l.id] || 0} set={(v) => pl.set(l.id, v)} target />)}{p && !p.ok && <p className="dt-note">{p.hits.length ? p.hits.map((h) => `${h.label} ${h.deeper ? 'is already over its limit today, and this makes it worse' : 'leaves its target band'}`).join('. ') : 'This plan alone starts a failure chain'}.</p>}</div>}</li>); })}</ul>
      <div className="dt-plan-go"><button type="button" className={both ? 'app-control-btn btn-lg' : 'app-primary-btn btn-lg'} disabled={n < 2} onClick={() => pl.patch({ view: both ? 'alone' : 'both', tab: 'clash' })}>{both ? <><Ungroup size={15} /> Take them apart</> : <><Combine size={15} /> Put them together</>}</button>{n < 2 && <small>Give at least two departments a plan.</small>}</div>
      <p className="dt-note">A model estimate from published relations and some assumed ones, on demo data. A process engineer should check it before anyone acts on it. Nothing here is sent to a control system.</p>
    </>
  );
}
