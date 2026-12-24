// A machine has stopped: the card over the stage (what, how long, what it costs,
// the next step) and the side panel (the cause, the repair request, who waits).
import React, { useState } from 'react';
import { AlertOctagon, CheckCircle2, Clock, Pause, Play, Send, Wrench, X } from 'lucide-react';
import { KV, StatusChip } from '../../components/ui';
import { STEPS, now, span, waiting } from '../model/stops';
import { num } from '../model/signals';
import { SPEEDS } from './useStop';

const val = (S, v) => `${num(v, S.sig.dp)} ${S.sig.unit}`;
const HEAD = { stopped: ['Stopped', 'danger'], sent: ['Repair requested', 'warning'], accepted: ['Repair accepted', 'warning'], working: ['Repair under way', 'info'], proving: ['Repaired, not yet proven', 'warning'], failed: ['Not proven', 'danger'], closed: ['Repaired and proven', 'success'] };
/** Words prefilled in the request, from the root cause. A person can change them before sending. */
const draft = (S) => `${S.name} (${S.code}) stopped. ${S.cmpName}: ${S.sig.label.toLowerCase()} reached ${val(S, S.sig.trip)}, limit ${val(S, S.sig.lim)}.${S.piece ? ` Check first: ${S.piece.name.toLowerCase()} (${S.piece.fail.toLowerCase()}). To confirm: ${S.piece.check}. Then: ${S.piece.fix}.` : ''}`;
export const defaults = (S) => ({ pr: 'Urgent', text: draft(S), notes: '' });

function line(S, n) {
  const lim = `${S.sig.dir > 0 ? 'limit' : 'minimum'} ${val(S, S.sig.lim)}`; const sig = S.sig.label.toLowerCase();
  if (n.stage === 'stopped') return <>{S.cmpName}: {sig} was <b>{val(S, S.sig.trip)}</b> at the trip, {lim}.{S.piece && <> Most likely cause: <b>{S.piece.name.toLowerCase()}</b>.</>}</>;
  if (n.stage === 'sent') return <>Request {S.no} is with maintenance. In this demo you answer for them.</>;
  if (n.stage === 'accepted') return <>Maintenance has taken request {S.no}. The usual repair takes about {S.repairH} h.</>;
  if (n.stage === 'working') return n.done ? <>The work is finished. Restart the machine to see if the repair holds.</> : <>About <b>{span(n.left)}</b> of work left. Restarting before that shows what a rushed repair looks like.</>;
  if (n.stage === 'proving') return <>{S.sig.label} is <b>{val(S, n.v)}</b>, {lim}. The request closes only after it stays inside for {span(n.hold)}{n.ok ? <>: {span(n.held)} so far</> : null}.</>;
  if (n.stage === 'failed') return <>{S.sig.label} settled at <b>{val(S, n.v)}</b>, still outside its {lim}. The request stays open.</>;
  return <>{S.sig.label} is back to <b>{val(S, n.v)}</b> and stayed inside its limit for {span(n.hold)}. Request {S.no} is closed.</>;
}
const NEXT = { sent: ['accepted', 'Maintenance accepts'], accepted: ['working', 'Start the work'], proving: null, failed: ['again', 'Back to repair'] };

export function StopCard({ x, onShow }) {
  const { stop: S, step, set, end } = x; const n = now(S); const [h, tone] = HEAD[n.stage]; const next = NEXT[n.stage]; const idx = STEPS.reduce((a, [k], i) => (S.req?.[k] != null ? i : a), -1);
  return (
    <div className={`twin-float bc twin-walk dt-stop is-${tone}`} role="region" aria-label="Machine stop">
      <div className="tw-head"><StatusChip tone={tone}>{h}</StatusChip><button type="button" className="dt-stop-n" onClick={onShow} title="Show the machine">{S.name} <small>{S.code}</small></button><button type="button" className="icon-btn sm" aria-label="End the replay" onClick={end}><X size={14} /></button></div>
      <div className="dt-stop-c"><div><span>{n.up ? 'Was down for' : 'Down for'}</span><b>{span(n.down)}</b></div><div className={n.lostT > 0 ? 'is-bad' : ''}><span>{S.loss.what === 'cement not sent out' ? 'Cement not sent out' : `${S.loss.what[0].toUpperCase()}${S.loss.what.slice(1)} not made`}</span><b>{num(n.lostT)} t</b></div><div className={n.lostL >= 0.05 ? 'is-bad' : ''}><span>Lost so far</span><b>₹{num(n.lostL, 1)} lakh</b></div></div>
      <p aria-live="polite">{line(S, n)}</p>
      <ol className="dt-hsteps">{STEPS.map(([k, l], i) => <li key={k} className={i <= idx ? 'is-done' : i === idx + 1 ? 'is-next' : ''}><i />{l}</li>)}</ol>
      <div className="tw-ctl"><div className="dt-clock"><Clock size={12} /><button type="button" className="icon-btn sm" aria-label={S.running ? 'Pause the clock' : 'Run the clock'} disabled={n.stage === 'closed' || n.stage === 'failed'} onClick={() => set({ running: !S.running })}>{S.running ? <Pause size={12} /> : <Play size={12} />}</button>{SPEEDS.map(([v, l]) => <button key={l} type="button" aria-pressed={S.speed === v} className={S.speed === v ? 'is-on' : ''} onClick={() => set({ speed: v })} title={`${l} of plant time each second`}>{l}</button>)}<small>each second</small></div>
        {n.stage === 'stopped' && <button type="button" className="app-primary-btn btn-sm" onClick={() => step('sent', defaults(S))}><Send size={12} /> Request the repair</button>}
        {next && <button type="button" className="app-primary-btn btn-sm" onClick={() => step(next[0])}><Wrench size={12} /> {next[1]}</button>}
        {n.stage === 'working' && <button type="button" className={n.done ? 'app-primary-btn btn-sm' : 'app-ghost-btn btn-sm'} onClick={() => step('restart')}><Play size={12} /> {n.done ? 'Restart the machine' : 'Restart early'}</button>}
        {n.stage === 'closed' && <button type="button" className="app-primary-btn btn-sm" onClick={end}><CheckCircle2 size={12} /> Finish</button>}</div>
      {n.stage === 'working' && <div className="tw-bar"><i style={{ width: `${Math.min(100, (n.worked / S.repairH) * 100)}%` }} /></div>}{n.stage === 'proving' && <div className="tw-bar"><i style={{ width: `${(n.held / n.hold) * 100}%` }} /></div>}
    </div>
  );
}

function Request({ S, step }) {
  const [f, setF] = useState(() => defaults(S)); const r = S.req;
  if (r) return <section className="dt-sec"><h3><Wrench size={13} /> Repair request {S.no}</h3><KV items={[['Priority', r.pr], ['Piece', S.piece?.name || S.cmpName], ...STEPS.filter(([k]) => r[k] != null).map(([k, l]) => [l, `${span(r[k])} after the stop`]), ...(r.tries > 1 ? [['Repairs tried', String(r.tries)]] : [])]} /><p className="dt-read-line">{r.text}</p>{r.notes && <p className="dt-read-line">Note: {r.notes}</p>}</section>;
  return (
    <section className="dt-sec dt-form"><h3><Wrench size={13} /> Repair request <StatusChip tone="ai">Drafted</StatusChip></h3>
      <label><span>Priority</span><select className="dt-select" value={f.pr} onChange={(e) => setF({ ...f, pr: e.target.value })}>{['Urgent', 'High', 'Normal'].map((o) => <option key={o}>{o}</option>)}</select></label>
      <label><span>What to do</span><textarea rows={7} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} /></label>
      <label><span>Note for the crew</span><input type="text" value={f.notes} placeholder="Optional" onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
      <button type="button" className="app-primary-btn btn-sm" disabled={!f.text.trim()} onClick={() => step('sent', f)}><Send size={12} /> Send the request</button>
      <p className="dt-note">Drafted from the root cause; you decide what is sent. In this version it stays inside the twin and is not yet passed to a maintenance system.</p></section>
  );
}

export function StopPanel({ x, go }) {
  const { stop: S, step } = x; const n = now(S); const W = waiting(S);
  return (
    <>
      <section className="dt-sec"><h3><AlertOctagon size={13} /> Why it stopped</h3><p className="dt-read-line">{S.cmpName}: {S.sig.label.toLowerCase()} was {val(S, S.sig.trip)} at the trip, {S.sig.dir > 0 ? 'limit' : 'minimum'} {val(S, S.sig.lim)}.</p>
        {S.piece && <><KV items={[['Check first', S.piece.name], ['Failure', S.piece.fail], ['Why', S.piece.why], ['Likely share', `${S.piece.share}%`]]} /><button type="button" className="app-control-btn btn-sm" onClick={() => go({ zone: S.zone, eq: S.eq, cmp: S.cmp, pc: S.piece.id })}><Wrench size={12} /> Show this piece</button></>}</section>
      <Request key={S.id + S.startedAt} S={S} step={step} />
      <section className="dt-sec"><h3><Clock size={13} /> Who waits, and when</h3>{W.length ? <ul className="dt-hwait">{W.map((w) => <li key={w.name} className={!n.up && w.left <= 0 ? 'is-bad' : !n.up && w.left < 6 ? 'is-warn' : ''}><button type="button" onClick={() => go({ zone: w.zone })}><span><b>{w.name[0].toUpperCase() + w.name.slice(1)}</b><small>{w.why === 'feed' ? `runs on ${w.what} in stock` : `runs until the ${w.what} stock is full`}</small></span><em>{n.up ? 'not affected now' : w.far ? 'not affected' : w.left > 0 ? `${span(w.left)} left` : w.why === 'feed' ? (w.part ? 'short of feed' : 'waiting for feed') : w.part ? 'must slow down' : 'nowhere to send'}</em></button></li>)}</ul> : <p className="dt-read-line">No other unit depends on it.</p>}
        <p className="dt-note">{S.loss.from > 0 && !n.up && n.end < S.loss.from ? `Nothing is lost yet: stock keeps the kiln running for another ${span(S.loss.from - n.end)}. ` : ''}Clinker and cement stocks are the live values.{W.some((w) => w.guess) ? ` No tonnes are recorded for ${[...new Set(W.filter((w) => w.guess).map((w) => w.what))].join(' and ')}, so the twin assumes ${[...new Set(W.filter((w) => w.guess).map((w) => w.guess))].join(' and ')}.` : ''} Losses use ₹{num(S.loss.rs)} a tonne of {S.loss.what.split(' ')[0]}, a demo figure.</p></section>
      <p className="dt-note">This stop is a replay in your browser. It starts from the live plant and changes nothing in it.</p>
    </>
  );
}
