// Plans, answer side. First a table: each plan alone against every limit it moves,
// all green. Put together, one more row appears, and the table says which limit is
// passed, whose plans do it, what the saving really is, how to make them fit, what
// upset the plant can still take, and how far the answer can be trusted.
import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Download, FlaskConical, Pause, Play } from 'lucide-react';
import { Segmented, StatusChip } from '../../components/ui';
import { ragOf } from '../model/whatif';
import { split } from '../model/together';
import { RAG_VAR } from './charts';
import { moveText } from './Plans';
import { clamp, hoursText, num, rupees, signed, soft } from '../model/signals';

export const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const cash = (v) => `${v < -0.05 ? '−' : ''}₹${num(Math.abs(v), 1)}`; const lakh = (v) => `₹${num(Math.abs(v), 1)} lakh`;
const nameOf = (chk, id) => chk.plans.find((p) => p.id === id)?.name; const levOf = (B, k) => B.levers.find((l) => l.id === k) || B.shocks.find((l) => l.id === k);
const movesText = (B, m) => Object.entries(m).map(([k, v]) => moveText(levOf(B, k), v)).join(', ');
const upText = (up) => list([up.leak && `a preheater flap leaks (${num(up.leak)} points of false air)`, up.sul && `the fuel carries ${num(up.sul, 1)} points more sulphur`].filter(Boolean));
/** As many decimals as it takes to tell the value from its limit: 55.96 against 56, not 56.0. */
const sharp = (h) => { const l = h.rag === 'critical' ? h.crit : h.warn; let d = h.dp; while (d < 3 && num(h.v, d) === num(l, d)) d += 1; return d; };
/** What passes a limit, in a sentence: "ID-fan load reaches 95.2%, past its 95% line". */
const hitText = (h) => `${soft(h.label)} ${h.v > h.now ? 'rises' : 'falls'} to ${num(h.v, sharp(h))}${h.unit === '%' ? '%' : ` ${h.unit}`}, ${h.deeper ? 'further past a limit it is already over' : `past its ${h.rag === 'critical' ? 'hard limit' : 'warning line'} of ${num(h.rag === 'critical' ? h.crit : h.warn, h.warn % 1 ? 1 : 0)}${h.unit === '%' ? '%' : ''}`}`;

/** The answer in two sentences. */
export function plansVerdict(pl) {
  const { chk, both } = pl; const n = chk.plans.length; const over = hoursText(chk.hours); if (!n) return 'No plans yet. Open a department and set what it wants to change.';
  const bad = chk.plans.filter((p) => !p.ok); const promise = `Counted one by one they are worth ${cash(chk.sum)} lakh over ${over}.`;
  if (!both) return bad.length ? `${list(bad.map((p) => p.name))} ${bad.length > 1 ? 'do' : 'does'} not pass alone.${n > bad.length ? ' The rest do.' : ''} ${promise}` : `${n === 1 ? 'This plan passes' : `Each of the ${n} plans passes`} every limit on its own. ${promise}`;
  const gap = Math.abs(chk.gap) >= Math.max(0.1, Math.abs(chk.sum) * 0.03); const real = gap ? `The saving is ${cash(chk.net)} lakh, not the ${cash(chk.sum)} lakh counted plan by plan.` : `The saving holds: ${cash(chk.net)} lakh over ${over}.`;
  if (!chk.hits.length && !chk.chain) return `They fit. Every limit still holds with all ${n} plans running. ${gap ? `But the money does not add up. ${real}` : real}`;
  const only = chk.hits.length > 0 && chk.hits.every((h) => h.only); return `They do not fit together. ${chk.hits.map((h, i) => { const t = hitText(h); return i ? t : t[0].toUpperCase() + t.slice(1); }).join('; ')}.${only ? ' No single plan does this.' : ''}${chk.chain ? ' A failure chain starts.' : ''} ${real}`;
}

/** From today's value to the joint one, plan by plan, with the limit drawn through. */
function Steps({ h }) {
  const rows = [{ id: 'now', name: 'Today', a: h.now, b: h.now, total: true }]; let at = h.now; for (const p of h.parts) { if (Math.abs(p.add) < 0.5 * 10 ** -h.dp) continue; rows.push({ id: p.id, name: p.name, a: at, b: at + p.add, add: p.add, bad: p.bad }); at += p.add; } rows.push({ id: 'all', name: 'All together', a: h.v, b: h.v, total: true, rag: h.rag });
  const all = [...rows.flatMap((r) => [r.a, r.b]), h.warn]; const lo0 = Math.min(...all); const hi0 = Math.max(...all); const pad = (hi0 - lo0 || 1) * 0.12; const X = (v) => clamp(((v - lo0 + pad) / (hi0 - lo0 + 2 * pad)) * 100, 0, 100);
  return <div className="dt-wf" role="img" aria-label={`${h.label}: ${rows.map((r) => `${r.name} ${r.total ? num(r.b, r.id === 'all' ? sharp(h) : h.dp) : signed(r.add, h.dp)}`).join(', ')}. Warning line ${num(h.warn, h.dp)}`}>
    {rows.map((r) => <div key={r.id} className={r.total ? 'is-total' : ''}><span>{r.name}</span><div style={{ '--w': `${X(h.warn)}%` }}>{r.total ? <i className="dot" style={{ left: `${X(r.b)}%`, background: r.rag ? RAG_VAR[r.rag] : 'var(--app-text)' }} /> : <i style={{ left: `${Math.min(X(r.a), X(r.b))}%`, width: `${Math.max(0.8, Math.abs(X(r.b) - X(r.a)))}%`, background: r.bad ? 'var(--app-warning)' : 'var(--app-success)' }} />}</div><b>{r.total ? num(r.b, r.id === 'all' ? sharp(h) : h.dp) : signed(r.add, h.dp)}</b></div>)}
    <div className="dt-wf-x"><span /><div><em style={{ left: `${X(h.warn)}%` }}>{num(h.warn, h.warn % 1 ? 1 : 0)} {h.unit} warning</em></div><b /></div></div>;
}
function Clash({ pl }) {
  const { chk } = pl; if (!chk.hits.length) return <p className="dt-note">No limit is passed with all the plans running.</p>;
  return <div className="dt-clash">{chk.hits.map((h) => { const pick = h.by[0]; return <section key={h.id}><h4>{h.label}</h4><Steps h={h} /><p>{h.only && pick ? (pick.length === chk.plans.length && pick.length > 2 ? 'It takes all the plans to do this. Take any one away and the limit holds.' : <>It takes <b>{h.by.slice(0, 2).map((g) => list(g.map((id) => nameOf(chk, id)))).join(', or ')}</b>. {pick.length === 2 ? 'Take either one away and the limit holds.' : 'Take one of them away and the limit holds.'}</>) : 'At least one of these plans passes this limit on its own.'}</p></section>; })}</div>;
}
function Money({ pl }) {
  const { chk } = pl; const top = Math.max(...chk.plans.flatMap((p) => [Math.abs(p.net), Math.abs(p.real)]), 0.01); const w = (v) => ({ width: `${Math.max(1, (Math.abs(v) / top) * 100)}%` }); const pairs = chk.pairs.filter((q) => q.lost >= Math.max(0.1, Math.abs(chk.sum) * 0.02)).slice(0, 2);
  return <div className="dt-share"><div className="dt-share-h"><span /><span>Counted on its own</span><span>Its fair part when all run</span></div>{chk.plans.map((p) => <div key={p.id}><b>{p.name}</b><span><s><i style={w(p.net)} className={p.net < 0 ? 'neg' : ''} /></s><em>{rupees(p.net)}</em></span><span><s><i style={w(p.real)} className={p.real < 0 ? 'neg' : ''} /></s><em>{rupees(p.real)}</em></span></div>)}
    <div className="is-sum"><b>All plans</b><span><em>{rupees(chk.sum)} lakh</em></span><span><em>{rupees(chk.net)} lakh</em></span></div>
    {pairs.length ? pairs.map((q) => <p key={`${q.a}${q.b}`}><b>{q.a} and {q.b}</b> cost each other {lakh(q.lost)}. {q.why || 'Each one is worth less once the other is in place.'}</p>) : <p>{Math.abs(chk.gap) < Math.max(0.1, Math.abs(chk.sum) * 0.03) ? 'The plans do not take money from each other. The figures add up.' : `No pair of plans explains the difference alone. Together it is ${lakh(chk.gap)}.`}</p>}
    <p className="dt-note">The fair part is what a plan adds on average, over every order in which the plans could be made.</p></div>;
}
const FIT_WHY = { trim: 'Keeps as much of every request as the limits allow.', money: 'Keeps what earns, and drops what does not.', hold: 'The other plans run in full.', help: 'Nobody gives anything up.' };
function Fit({ pl }) {
  const { fits, B, chk } = pl; if (!fits) return null; if (!fits.length) return <p className="dt-note">{chk.hits.length ? 'No mix of these plans stays inside every limit in enough of the test runs. Start with smaller requests.' : 'Nothing to change. The plans fit, and no smaller set earns more.'}</p>;
  return <ul className="dt-fits">{fits.map((o) => { const ch = [...new Set([...Object.keys(chk.moves), ...Object.keys(o.moves)])].filter((k) => (chk.moves[k] || 0) !== (o.moves[k] || 0)); return (
    <li key={o.key}><h4>{o.title}</h4><p>{FIT_WHY[o.kind]}</p><ul>{ch.map((k) => { const l = levOf(B, k); const a = chk.moves[k]; const b = o.moves[k]; return <li key={k}><span>{l.label}</span><b>{a ? signed(a, l.step < 1 ? 1 : 0) : 'new'} <ArrowRight size={11} aria-label="becomes" /> {b ? signed(b, l.step < 1 ? 1 : 0) : 'left out'} {b ? (l.kind === 'pct' ? '%' : l.unit) : ''}</b></li>; })}</ul>
      <div><b>{rupees(o.net)} lakh</b><small>green in {Math.round(o.sure * 24)} of 24 test runs</small><button type="button" className="app-control-btn btn-sm" onClick={() => pl.use(o)}><Check size={12} /> Use this</button></div></li>); })}</ul>;
}
function Upset({ pl, go, toWhatIf }) {
  const { upset, chk, step, setStep } = pl; const [play, setPlay] = useState(false); const c = upset?.brk?.chain.list; const last = c ? c.length - 1 : 0;
  useEffect(() => { if (!play || !c) return undefined; const id = setTimeout(() => { if (step >= last) { setPlay(false); return; } setStep(step + 1); go({ zone: c[step + 1].zone }); }, 2600); return () => clearTimeout(id); }, [play, step, c, last, setStep, go]);
  if (!upset) return null; const { room, brk } = upset; const start = () => { if (play) { setPlay(false); return; } setStep(0); go({ zone: c[0].zone }); setPlay(true); };
  return (
    <div className="dt-upset">
      <div><section><h4>What the plant can still take</h4>{room.length > 0 ? <><p>The largest upset it rides out with no hard limit passed.</p>{room.map((r) => <div key={r.id} className="dt-room"><span>{r.label} <small>{r.unit}</small></span><div><s><i style={{ width: `${(r.today / r.max) * 100}%` }} /></s><em>{num(r.today, r.dp)} today</em></div><div className="is-plan"><s><i style={{ width: `${(r.plan / r.max) * 100}%` }} /></s><em>{num(r.plan, r.dp)} with the plans</em></div></div>)}</> : <p>These plans do not reduce how much upset it can absorb.</p>}</section>
        {brk ? <section><h4>The upset that tells the two apart</h4><p>Suppose {upText(brk.up)}. As the plant runs today, the kiln keeps running. With the plans in place it stops after {hoursText(brk.chain.trips[0])}.</p>
          <p>{brk.undoBy != null && brk.undoBy >= 1 ? <><b>Time to act: {hoursText(brk.undoBy)}.</b> Undo the plans before then and the kiln keeps running.</> : <b>Once this starts, undoing the plans is too late.</b>}</p>
          <p>In {brk.odds.runs} test runs the kiln stops {brk.odds.plan} times with the plans and {brk.odds.today} times without.</p>
          <button type="button" className="app-control-btn btn-sm" onClick={() => toWhatIf(split(chk.moves).levers, { ...split(chk.moves).shocks, ...brk.up }, chk.hours)}><FlaskConical size={12} /> Try this upset in What-if</button></section> : pl.B.type === 'integrated' && <section><h4>Failure chain</h4><p>No upset in range stops the kiln with these plans and spares it without them.</p></section>}</div>
      {brk && <section><h4>What sets off what <button type="button" className="app-ghost-btn btn-sm" onClick={start}>{play ? <><Pause size={12} /> Pause</> : <><Play size={12} /> Play on the model</>}</button></h4><Chain c={brk.chain} step={step} pick={(i) => { setPlay(false); setStep(i); go({ zone: c[i].zone }); }} /></section>}
    </div>
  );
}
/** A failure chain, step by step. Shared with the what-if. */
export function Chain({ c, step, pick }) {
  return <><ol className="dt-chain dt-fc">{c.list.map((s, i) => <li key={s.id} className={`${step == null || i <= step ? 'is-on' : ''} ${i === step ? 'is-now' : ''}`}><button type="button" onClick={() => pick(i)}><i>{i + 1}</i><span className="grow"><b>{s.name}</b><small>{s.text}{s.from != null && s.from !== i - 1 ? ` Set off by step ${s.from + 1}.` : ''}</small></span><em>{s.val}<small>{hoursText(s.t)}</small></em></button></li>)}</ol>{c.loop && <p className="dt-note">{c.loop}</p>}</>;
}
function Sure({ pl }) {
  const { sure, chk } = pl; if (!sure) return null; const bad = chk.hits.length > 0;
  return <div className="dt-upset"><section><h4>Test runs</h4><p>{bad ? `Every relation in the model was varied by about ±20%, ${sure.runs} times. The plans clash in ${sure.clash} of them.` : `Every relation in the model was varied by about ±20%, ${sure.runs} times. ${sure.clash ? `The plans clash in ${sure.clash} of them.` : 'The plans fit in all of them.'}`} Each plan is green on its own in {sure.calm}. The saving lands between {cash(sure.lo)} and {cash(sure.hi)} lakh in 8 of 10.</p>{bad && <ul className="dt-odds">{chk.hits.map((h) => <li key={h.id}><span>{h.label}</span><i><b style={{ width: `${(sure.count[h.id] / sure.runs) * 100}%` }} /></i><em>{sure.count[h.id]} of {sure.runs}</em></li>)}</ul>}</section>
    <section><h4>Check these first</h4>{sure.rests.length ? <><p>The answer turns on a figure nobody has measured at this plant. A process engineer should settle it before anyone acts.</p><ul className="dt-checks">{sure.rests.map((r) => <li key={`${r.key}${r.id}`}><b>{num(r.now, 3)}</b><span>{r.text}. The {soft(chk.hits.find((h) => h.id === r.id).label)} warning goes away if the true figure is {r.below ? 'below' : 'above'} {num(r.at, 3)}.</span></li>)}</ul></> : <p>{bad ? 'Halving any one assumed figure, or raising it by half, does not remove a warning.' : 'No warning rests on an assumed figure.'} The published figures are typical ones, so they still need checking against this plant.</p>}<p className="dt-note">All of this describes the model. It has not been fitted to Sagar’s own data.</p></section></div>;
}

const TABS = [['clash', 'The clash'], ['money', 'The money'], ['fit', 'Make it fit'], ['upset', 'If something breaks'], ['sure', 'How sure']];
export default function PlansDock({ pl, go, onDownload, toWhatIf }) {
  const { chk, both, B, tab } = pl; if (!chk) return null;
  // The limits the plans move most, measured in how much of the room up to the warning line they use.
  const used = (o, v) => { const [w] = o.lim(B); return Math.abs(v - chk.now[o.id]) / (Math.abs(w - chk.now[o.id]) || 1); }; const cols = chk.guards.filter((o) => used(o, chk.v[o.id]) > 0.02 || chk.hits.some((h) => h.id === o.id)).sort((a, b) => used(b, chk.v[b.id]) - used(a, chk.v[a.id])).slice(0, 5);
  const cell = (o, v) => { const rag = ragOf(o, B, v); const [warn, crit] = o.lim(B); return <td key={o.id}><i style={{ background: RAG_VAR[rag] }} />{num(v, rag === 'normal' ? Math.max(1, o.dp) : sharp({ v, warn, crit, rag, dp: Math.max(1, o.dp) }))}</td>; };
  return (
    <section className="dt-dock is-wi" aria-label="Plans checked">
      <div className="dt-dock-bar"><Segmented size="sm" label="Look at the plans" options={[{ value: 'alone', label: 'One by one' }, { value: 'both', label: 'All together', disabled: chk.plans.length < 2 }]} value={both ? 'both' : 'alone'} onChange={(view) => pl.patch({ view })} /><span className="dt-when"><em>worst point in the next</em> <b>{hoursText(chk.hours)}</b></span><span className="grow" /><button type="button" className="app-ghost-btn btn-sm" disabled={!chk.plans.length} onClick={() => toWhatIf(split(chk.moves).levers, split(chk.moves).shocks, chk.hours)}><FlaskConical size={12} /> Open in What-if</button><button type="button" className="app-ghost-btn btn-sm" disabled={!chk.plans.length} onClick={onDownload}><Download size={12} /> Report</button></div>
      <p className="dt-verdict" aria-live="polite">{plansVerdict(pl)}</p>
      {chk.plans.length > 0 && <div className="dt-cmp dt-ptab"><table><thead><tr><th>Plan</th>{cols.map((o) => <th key={o.id}>{o.label}<small>{o.good < 0 ? 'under' : 'over'} {num(o.lim(B)[0], o.lim(B)[0] % 1 ? 1 : 0)} {o.unit}</small></th>)}<th>Worth<small>₹ lakh, {hoursText(chk.hours)}</small></th></tr></thead><tbody>
        <tr className="is-now"><td>Today</td>{cols.map((o) => cell(o, chk.now[o.id]))}<td>0</td></tr>
        {chk.plans.map((p) => <tr key={p.id}><td><b>{p.name}</b><small>{movesText(B, p.moves)}</small></td>{cols.map((o) => cell(o, p.v[o.id]))}<td>{rupees(p.net)}</td></tr>)}
        {both && <tr className="is-all"><td><b>All together</b><small>{chk.hits.length ? 'does not fit' : 'fits'}</small></td>{cols.map((o) => cell(o, chk.v[o.id]))}<td>{rupees(chk.net)}</td></tr>}</tbody></table></div>}
      {both && <><div className="dt-dock-bar dt-ptabs"><Segmented size="sm" label="Part of the answer" options={TABS.map(([value, label]) => ({ value, label }))} value={tab} onChange={(t) => { pl.patch({ tab: t }); if (tab === 'upset') go({}); }} /></div>
        {tab === 'clash' && <Clash pl={pl} />}{tab === 'money' && <Money pl={pl} />}{tab === 'fit' && <Fit pl={pl} />}{tab === 'upset' && <Upset pl={pl} go={go} toWhatIf={toWhatIf} />}{tab === 'sure' && <Sure pl={pl} />}</>}
      <p className="dt-note"><StatusChip tone="info">Model estimate</StatusChip> Limits are read at their worst point in the window. Demo data and typical relations. Nothing here writes to the control system.</p>
    </section>
  );
}

/** The same answer as report sections: rows for tableSection(id, title, head, rows) and plain text. */
export function plansReport(pl) {
  const { chk, B, sure } = pl; const G = chk.guards;
  return {
    plans: [['Department', 'Plan', 'Passes alone', 'Worth alone, ₹ lakh', 'Fair part together, ₹ lakh'], chk.plans.map((p) => [p.name, movesText(B, p.moves), p.ok ? 'yes' : 'no', signed(p.net, 1), signed(p.real, 1)])],
    limits: [['Limit', 'Unit', 'Today', ...chk.plans.map((p) => p.name), 'All together', 'Warning', 'Status'], G.map((o) => [o.label, o.unit, num(chk.now[o.id], o.dp), ...chk.plans.map((p) => num(p.v[o.id], o.dp)), num(chk.v[o.id], Math.max(1, o.dp)), num(o.lim(B)[0], 1), ragOf(o, B, chk.v[o.id])])],
    clash: chk.hits.map((h) => [h.label, `${num(h.now, h.dp)} → ${num(h.v, h.dp)} ${h.unit}`, h.only ? (h.by.map((g) => list(g.map((id) => nameOf(chk, id)))).join(' or ')) : 'one plan alone', h.parts.map((p) => `${p.name} ${signed(p.add, h.dp)}`).join(', ')]),
    checks: sure?.rests.map((r) => [chk.hits.find((h) => h.id === r.id).label, r.text, String(r.now), `${r.below ? 'below' : 'above'} ${num(r.at, 3)}`]) || [],
  };
}
