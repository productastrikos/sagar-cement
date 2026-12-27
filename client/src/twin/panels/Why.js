// Why it happened and what it will touch next: the incident's chain of cause
// and effect walked through the plant, the evidence, the actions a person can
// approve, and a tracer that follows a tonne up or down the line.
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, FlaskConical, Pause, Play } from 'lucide-react';
import { Callout, SEV_TONE, Segmented, StatusChip } from '../../components/ui';
import { minutesText, num, stamp } from '../model/signals';
import { Behind } from './Parts';

const NAME = (data, id) => data.zones.find((z) => z.id === id)?.name.split(' (')[0] || id;
const KIND = { FACT: ['Fact', 'success'], INFERENCE: ['Inference', 'ai'], ASSUMPTION: ['Assumption', 'warning'] };

export function trace(flow, from, dir) {
  const out = [{ zone: from, lag: 0, via: null }]; const seen = new Set([from]);
  for (let i = 0; i < out.length; i++) for (const f of flow) { const [a, b] = dir === 'down' ? [f.from, f.to] : [f.to, f.from]; if (a === out[i].zone && !seen.has(b)) { seen.add(b); out.push({ zone: b, lag: out[i].lag + (f.lagMin || 0), via: f.material }); } }
  return out.sort((a, b) => a.lag - b.lag);
}

export default function Why({ data, incId, setInc, step, setStep, go, setMode, approve, busy, motion, tr, setTr }) {
  const inc = data.incidents.find((i) => i.id === incId) || data.incidents[0]; const [playing, setPlaying] = useState(false); const [tab, setTab] = useState('cause');
  useEffect(() => { if (!playing || !inc) return undefined; const t = setTimeout(() => { if (step + 1 < inc.chain.length) setStep(step + 1); else setPlaying(false); }, motion ? 3600 : 5200); return () => clearTimeout(t); }, [playing, step, inc, setStep, motion]);
  useEffect(() => { setTr(tab === 'trace' ? (p) => p || { from: 'cfsilo', dir: 'down' } : null); return () => setTr(null); }, [tab, setTr]);
  const ids = useMemo(() => new Set(data.flow.flatMap((f) => [f.from, f.to])), [data.flow]); const from = tr && ids.has(tr.from) ? tr.from : [...ids][0]; const path = useMemo(() => (tr ? trace(data.flow, from, tr.dir) : []), [data.flow, tr, from]);
  return (
    <>
      <Segmented size="sm" label="Why" options={[{ value: 'cause', label: 'Cause and effect' }, { value: 'trace', label: 'Follow a tonne' }]} value={tab} onChange={setTab} />
      {tab === 'trace' ? (
        <section className="dt-sec"><h2 className="panel-title">Follow a tonne</h2><p className="dt-read-line">{tr?.dir === 'up' ? 'Where did the material that is here now come from, and when did it pass?' : 'If something changes here now, where does it arrive, and when?'}</p>
          <div className="dt-row"><select className="dt-select" aria-label="Start zone" value={from} onChange={(e) => setTr({ ...tr, from: e.target.value })}>{[...ids].map((id) => <option key={id} value={id}>{NAME(data, id)}</option>)}</select><Segmented size="sm" label="Direction" options={[{ value: 'down', label: 'Downstream' }, { value: 'up', label: 'Upstream' }]} value={tr?.dir || 'down'} onChange={(dir) => setTr({ from, dir })} /></div>
          <ol className="dt-chain">{path.map((p, i) => <li key={p.zone} className="is-on"><button type="button" onClick={() => go({ zone: p.zone })}><i>{i === 0 ? '●' : tr.dir === 'up' ? <ArrowUp size={11} /> : <ArrowDown size={11} />}</i><span className="grow"><b>{NAME(data, p.zone)}</b><small>{p.via || 'Start'}</small></span><em>{i === 0 ? 'now' : tr.dir === 'up' ? `${minutesText(p.lag)} ago` : `in ${minutesText(p.lag)}`}<small>{stamp(Date.now() + (tr.dir === 'up' ? -1 : 1) * p.lag * 6e4, true)}</small></em></button></li>)}</ol>
          <p className="dt-note">Uses typical residence times for each silo, mill and kiln, not a tracked batch. Strength results follow 28 days after grinding.</p></section>
      ) : !inc ? <Callout tone="success" title="No open advisories">Every monitored zone is inside its limits. “Play the incident” above starts one from a clean plant.</Callout> : (
        <>
          {data.incidents.length > 1 && <div className="dt-pills">{data.incidents.map((i) => <button key={i.id} type="button" className={i.id === inc.id ? 'is-on' : ''} onClick={() => { setInc(i.id); setStep(0); setPlaying(false); }}><span className={`status-chip status-chip-${SEV_TONE[i.severity]}`}>{i.severity}</span>{i.title}</button>)}</div>}
          <section className="dt-sec"><h2 className="panel-title">{inc.full || inc.title}</h2><p className="dt-read-line">{inc.cause}</p>
            <div className="dt-facts"><div><b>{inc.confidence}%</b><span>confidence</span></div><div><b>₹{num(inc.impactLakh, 0)} L</b><span>{inc.key === 'PM' ? 'once, if it breaks down (estimate)' : 'a month at stake (demo figure)'}</span></div><div><b>{stamp(new Date(inc.since).getTime())}</b><span>first seen</span></div></div></section>
          {inc.chain.length > 0 && <section className="dt-sec"><h3>What led to what <button type="button" className="app-ghost-btn btn-sm" onClick={() => { if (!playing && step + 1 >= inc.chain.length) setStep(0); setPlaying(!playing); }}>{playing ? <><Pause size={12} /> Pause</> : <><Play size={12} /> Play on the model</>}</button></h3>
            <ol className="dt-chain">{inc.chain.map((c, i) => <li key={i} className={`${i <= step ? 'is-on' : ''} ${i === step ? 'is-now' : ''} is-${c.known}`}><button type="button" onClick={() => { setStep(i); setPlaying(false); }}><i>{i + 1}</i><span className="grow"><b>{NAME(data, c.zone)}</b><small>{c.text}</small></span><em>{c.known === 'measured' ? 'Measured' : 'Expected'}{c.lag && <small>then {c.lag}</small>}</em></button></li>)}</ol></section>}
          <section className="dt-sec"><h3>Evidence</h3><ul className="dt-ev">{inc.evidence.map((v, i) => { const [t, tone] = KIND[v.kind] || [v.kind, 'info']; return <li key={i}><StatusChip tone={tone}>{t}</StatusChip><span>{v.text}</span></li>; })}</ul><p className="dt-note">Found by {inc.engine}.</p></section>
          <Behind data={data} inc={inc} open={(sel) => { setMode('operate'); go(sel); }} />
          <section className="dt-sec"><h3>Actions <small>a person approves; nothing writes to the DCS</small></h3><ul className="dt-acts">{inc.actions.map((a, i) => <li key={a.id} className={a.applied ? 'is-done' : ''}><span className="grow"><b>{a.role}</b>{a.text}</span>{a.applied ? <CheckCircle2 size={16} aria-label="Approved" /> : <button type="button" className="app-control-btn btn-sm" disabled={busy} onClick={() => approve(inc, i)}>Approve</button>}</li>)}</ul>
            <button type="button" className="app-primary-btn btn-md" onClick={() => setMode('whatif', 'live')}><FlaskConical size={13} /> Test the fix before approving</button></section>
        </>
      )}
    </>
  );
}
