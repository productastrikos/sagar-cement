// What each AI model sees now, in one sentence. Opened: what it reads, whether that sensor can be trusted, how early it
// warns, what would make it wrong, how often it was right, who acts and what it may do. All of it comes from data.pain
// (server/twin/watch.js), which reads live values only.
import React, { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronRight } from 'lucide-react';
import { StatusChip } from '../../components/ui';
import { num } from '../model/signals';

const STATE = { caught: ['Found', 'danger'], near: ['Close to a limit', 'warning'], hold: ['Waiting', 'info'], quiet: ['Nothing now', 'neutral'], off: ['Not used here', 'neutral'] };
const DRIFT = { Stable: 'holding steady', Watch: 'slipping, being watched', Drifting: 'needs training again' };
const day = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
/** The live reading behind one [machine, part, signal] of the model's input. */
const read = (data, [eq, cmp, sig]) => { const e = data.equipment.find((q) => q.id === eq); const s = e?.comps.find((q) => q.id === cmp)?.signals.find((q) => q.id === sig); return s ? { s, to: { zone: e.zone, eq, cmp, sig } } : null; };

/** One model opened: the proof behind its sentence. */
function Proof({ data, m, go, setMode }) {
  const t = data.pain.trust[m.trust]; const list = (m.in || []).map((r) => read(data, r)).filter(Boolean); const place = m.eq && data.equipment.find((q) => q.id === m.eq);
  return (
    <div className="dt-fm dt-watch"><dl>
      <dt>Reads</dt><dd>{list.map(({ s, to }) => <button key={`${to.eq}${s.id}`} type="button" onClick={() => go(to)}>{s.label} {s.v == null ? 'no reading' : `${num(s.v, s.dp)} ${s.unit || ''}`}</button>)}</dd>
      <dt>Sensor</dt><dd>{t ? <>{t.name}: {t.score} of 100. {t.word}.{t.checks.map(([label, score, text]) => <small key={label}>{label}{score == null ? '' : ` ${score}`}: {text}</small>)}</> : 'No second reading to check it with.'}</dd>
      <dt>Gives</dt><dd>{m.out}</dd>
      <dt>Warns</dt><dd>{m.early}<small>Typical, not measured here.</small></dd>
      <dt>Wrong when</dt><dd>{m.wrong}</dd>
      <dt>Right so far</dt><dd>{m.proof || 'No result to compare with yet.'}{m.proof && <small>From the simulated lab history of this demo.</small>}</dd>
      {m.health && <><dt>Trained</dt><dd>{day(m.health.trained)}, {DRIFT[m.health.drift]}<small>Version {m.health.version.slice(1)}, simulated record.</small></dd></>}
      <dt>Who acts</dt><dd>{m.who}</dd>
      <dt>It may</dt><dd>{m.may}</dd></dl>
      <div className="dt-row">{place && <button type="button" className="app-control-btn btn-sm" onClick={() => go({ zone: place.zone, eq: m.eq, cmp: m.cmp })}>Show on the plant</button>}{m.advisory && <button type="button" className="app-control-btn btn-sm" onClick={() => setMode('why', m.advisory)}>See the cause and the evidence <ArrowRight size={12} /></button>}</div>
    </div>
  );
}

/** A list of models. rows = entries of data.pain.watch, already picked by zone or by pain. */
export default function Watch({ data, rows, go, setMode }) {
  const [open, setOpen] = useState(null); if (!rows.length) return null;
  return <ul className="dt-list">{rows.map((m) => { const on = open === m.name; const [word, tone] = STATE[m.state]; return (
    <li key={m.name}><button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : m.name)}><span className="grow"><b>{m.name}</b><small>{m.text}</small></span><StatusChip tone={tone}>{word}</StatusChip>{on ? <ChevronDown size={13} /> : <ChevronRight size={13} />}</button>
      {on && <Proof data={data} m={m} go={go} setMode={setMode} />}</li>); })}</ul>;
}
