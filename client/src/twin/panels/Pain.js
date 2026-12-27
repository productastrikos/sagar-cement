// What costs money now: the plant's losses by pain, not by AI model. The list
// first; one pain opened shows the sum, where it goes, which models work on it
// and the next step. Every figure comes from data.pain (server/twin/painView.js).
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { num } from '../model/signals';
import Watch from './Watch';

const lakh = (v) => `−${num(v, 1)}`; const n1 = (v) => (v == null ? '' : num(v, Math.abs(v) >= 100 ? 0 : 1)); const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const Loss = ({ v }) => <span className="dt-pain-loss" aria-label={`loses ${num(v, 1)} lakh rupees`}>{lakh(v)}</span>;
const WORKS = [['sense', 'Sees it'], ['predict', 'Expects it'], ['advise', 'Advises']];
/** A live reading behind [machine, part, signal]. */
const live = (data, [eq, cmp, sig]) => { const e = data.equipment.find((q) => q.id === eq); const s = e?.comps.find((q) => q.id === cmp)?.signals.find((q) => q.id === sig); return s && { s, to: { zone: e.zone, eq, cmp, sig } }; };
const limit = (s) => (s.lo != null && s.hi != null ? `${num(s.lo, s.dp)} to ${num(s.hi, s.dp)}` : s.hi != null ? `≤ ${num(s.hi, s.dp)}` : s.lo != null ? `≥ ${num(s.lo, s.dp)}` : '');

/** Title that takes the focus when the card opens. */
function Title({ children }) { const ref = useRef(null); useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []); return <h2 className="panel-title" tabIndex={-1} ref={ref}>{children}</h2>; }
const Back = ({ onClick }) => <button type="button" className="app-ghost-btn btn-sm dt-pain-back" onClick={onClick}><ArrowLeft size={12} /> All losses</button>;

/** Live readings and the money rows, in one table each. */
function Table({ data, p, go }) {
  const refs = p.table.filter((r) => r.ref).map((r) => live(data, r.ref)).filter(Boolean); const rows = p.table.filter((r) => !r.ref); const money = rows.some((r) => r.lakh != null);
  return <>
    {refs.length > 0 && <table className="dt-pain-proof"><thead><tr><th scope="col">Reading</th><th scope="col">Now</th><th scope="col">Limit</th></tr></thead><tbody>{refs.map(({ s, to }) => <tr key={`${to.eq}${s.id}`}><td><button type="button" className="dt-gate-more" onClick={() => go(to)}>{s.label}</button></td><td className={s.rag === 'critical' ? 'is-loss' : s.rag === 'warning' ? 'is-near' : ''}>{s.v == null ? 'none' : num(s.v, s.dp)} <small>{s.unit}</small></td><td className="lim">{limit(s)}</td></tr>)}</tbody></table>}
    {rows.length > 0 && <table className="dt-pain-proof"><thead><tr><th scope="col">Where</th><th scope="col">Now</th>{rows.some((r) => r.aim != null) && <th scope="col">Aim</th>}{money && <th scope="col">₹ lakh</th>}</tr></thead><tbody>{rows.map((r) => <tr key={r.name} className={r.rest ? 'is-rest' : ''}><td>{r.name}{(r.wait || r.raised) && <small>{r.raised ? 'In an open advisory' : 'Waits for another fix first'}</small>}</td><td>{n1(r.now)}{r.unit && <small>{r.unit}</small>}</td>{rows.some((q) => q.aim != null) && <td className="lim">{n1(r.aim)}</td>}{money && <td className="is-loss">{r.lakh != null ? lakh(r.lakh) : ''}</td>}</tr>)}</tbody></table>}
    {p.aside && <p className="dt-gate-note">{p.aside}</p>}</>;
}

/** One pain opened. */
function One({ data, p, x }) {
  const by = new Map(data.pain.watch.map((m) => [m.name, m])); const inc = p.next?.incident; const books = data.whatif?.books || null;
  return (
    <>
      <section className="dt-sec dt-pain"><Back onClick={() => x.open(null)} /><Title>{p.short}</Title><p className="dt-pain-say">{p.say}</p>
        {p.loss ? <p className="dt-pain-big"><span className="dt-pain-loss">−₹{num(p.loss.v, 1)}</span><span>{p.loss.per === 'once' ? 'lakh once, if it breaks down' : 'lakh a month'}</span><small>{p.sum}</small></p> : <p className="dt-gate-cap">{p.sum || 'No rupee figure: what is missing for one is named below.'}</p>}
        <dl className="dt-gate-rows">{p.found?.text && <><dt>Found</dt><dd>{p.found.text}</dd></>}{p.reach && <><dt>In reach</dt><dd>{p.reach.text}<small>Typical for this kind of work, not proved here</small></dd></>}{!p.found?.text && <><dt>Now</dt><dd>{p.line}</dd></>}</dl></section>
      {p.table?.length > 0 && <section className="dt-sec dt-pain"><h3>{p.table.some((r) => r.lakh != null) ? 'Where it goes' : 'Proof'}</h3><Table data={data} p={p} go={x.go} /></section>}
      {p.next && <section className="dt-sec dt-pain"><h3>Next step</h3><dl className="dt-gate-rows"><dt>Do now</dt><dd>{p.next.text}<small>{p.next.who}</small></dd></dl>
        <div className="dt-row">{inc ? <button type="button" className="app-primary-btn btn-sm" onClick={() => x.setMode('why', inc)}>Review and approve</button> : p.book && (!books || p.book) && <button type="button" className="app-primary-btn btn-sm" onClick={() => x.setMode('whatif', p.book)}>Test it in What-if</button>}{p.spot && <button type="button" className="app-control-btn btn-sm" onClick={() => x.show(p.spot)}>{p.spot.zone === 'gate' ? 'Open the gate' : 'Open the machine'}</button>}{['P1', 'P4'].includes(p.id) && x.weak && <button type="button" className="app-control-btn btn-sm" onClick={() => x.openLot(x.weak)}>Follow the weakest lot</button>}</div></section>}
      {WORKS.some(([k]) => p.works?.[k]?.length) && <section className="dt-sec"><h3>AI at work on it</h3>{WORKS.map(([k, name]) => { const rows = (p.works?.[k] || []).map((w) => by.get(typeof w === 'string' ? w : w.name)).filter(Boolean); return rows.length ? <div key={k} className="dt-pain-works"><small>{name}</small><Watch data={data} rows={rows} go={x.go} setMode={x.setMode} /></div> : null; })}</section>}
      <p className="dt-gate-note dt-pain-foot">Readings are simulated in this demo. Rupees are demo figures.</p>
    </>
  );
}

const STATE = { hold: 'Waits for another fix first', estimate: 'Estimate, not counted until proved', doubt: 'The readings do not agree yet', need: 'Needs data we do not have' };
/** What nobody has raised: every loss found that no advisory carries, what one point is worth, and the best sister plant. */
function Hidden({ data, x }) {
  const P = data.pain; const [open, setOpen] = useState(null); const L = P.losses.filter((l) => l.state === 'count' && l.lakh > 0).sort((a, b) => b.lakh - a.lakh); const other = P.losses.filter((l) => STATE[l.state]);
  return (
    <>
      <section className="dt-sec dt-pain"><Back onClick={() => x.open(null)} /><Title>Nobody has raised this</Title><p className="dt-pain-big"><span className="dt-pain-loss">−₹{num(P.top.notRaised, 1)}</span><span>lakh a month</span><small>{plural(L.length, 'loss', 'losses')} the models found that no alarm and no advisory carries</small></p>
        <ol className="dt-pain-list">{L.map((l) => <li key={l.id}><button type="button" aria-expanded={open === l.id} onClick={() => setOpen(open === l.id ? null : l.id)}><b>{l.name}</b><Loss v={l.lakh} /><small>{data.equipment.find((e) => e.id === l.eq)?.name}</small></button>{open === l.id && <dl className="dt-gate-rows dt-pain-in"><dt>Sum</dt><dd>{l.sum}</dd><dt>Assumes</dt><dd>{l.assume}</dd><dt>Prove it</dt><dd>{l.prove}</dd><dt>Do</dt><dd>{l.next}<small>{l.who}</small><button type="button" className="dt-gate-more" onClick={() => x.show({ zone: l.zone, eq: l.eq, cmp: l.cmp })}>Open the machine</button></dd></dl>}</li>)}</ol>
        {other.length > 0 && <dl className="dt-gate-rows dt-pain-other">{other.map((l) => <React.Fragment key={l.id}><dt>Not counted</dt><dd>{l.name}<small>{STATE[l.state]}{l.lakh > 0 ? `, about ₹${num(l.lakh, 1)} lakh a month` : ''}</small></dd></React.Fragment>)}</dl>}</section>
      <section className="dt-sec dt-pain"><h3>What one point is worth</h3><table className="dt-pain-proof"><thead><tr><th scope="col">Gain</th><th scope="col">₹ lakh a month</th></tr></thead><tbody>{P.worth.steps.map((s) => <tr key={s.id}><td>{s.name}</td><td>{num(s.lakh, 1)}</td></tr>)}<tr><td>1% of the power and fuel bill, to compare</td><td className="lim">{num(P.worth.onePct, 1)}</td></tr></tbody></table></section>
      {P.compare?.length > 0 && <section className="dt-sec dt-pain"><h3>Against the best sister plant</h3><table className="dt-pain-proof"><thead><tr><th scope="col">30-day average</th><th scope="col">Here</th><th scope="col">Best</th></tr></thead><tbody>{P.compare.map((c) => <tr key={c.key}><td>{c.title}<small>{c.at}{c.lakh > 0.05 ? `. The gap is worth ₹${num(c.lakh, 1)} lakh a month` : ''}</small></td><td>{n1(c.here)}<small>{c.unit}</small></td><td className="lim">{n1(c.best)}</td></tr>)}</tbody></table></section>}
      <p className="dt-gate-note dt-pain-foot">Worked out from 30-day averages and demo prices, low end only.</p>
    </>
  );
}

/** `x`: { id, open(id), go, show(place), setMode, loss, setLoss } */
export default function Pain({ data, x }) {
  const P = data.pain; const T = P.top; if (x.id === 'P7') return <Hidden data={data} x={x} />; const one = P.list.find((p) => p.id === x.id); if (one) return <One key={one.id} data={data} p={one} x={x} />;
  const list = P.list.filter((p) => p.show).sort((a, b) => (b.loss?.v || 0) - (a.loss?.v || 0)); const f = T.first;
  return (
    <section className="dt-sec dt-pain" aria-label="What costs money now"><div className="dt-pain-h"><h2 className="panel-title">What costs money now</h2><small>₹ lakh a month</small></div>
      <div className="dt-gate-figs dt-pain-figs">{[['Raised', T.raised, plural(T.raisedCount, 'advisory', 'advisories'), () => x.setMode('why', T.first?.incident), !T.raisedCount], ['Nobody raised', T.notRaised, plural(T.notRaisedCount, 'loss', 'losses'), () => x.open('P7'), !T.notRaisedCount], ['Once, if it breaks', T.once, T.once ? T.onceFor.join(', ') : 'nothing close', () => x.open('P5'), !T.once]].map(([k, v, s, on, dead]) => <button key={k} type="button" className={v ? 'is-loss' : ''} disabled={dead} onClick={on}><span>{k}</span><b>{num(v || 0, 1)}</b><small>{s}</small></button>)}</div>
      {f && <dl className="dt-gate-rows"><dt>Do first</dt><dd><b>{f.title}</b><br />{f.text}<small>{f.who}</small><div className="dt-row">{f.incident && <button type="button" className="app-primary-btn btn-sm" onClick={() => x.setMode('why', f.incident)}>Review and approve <ArrowRight size={12} /></button>}</div></dd>{(T.today || []).map((t) => <React.Fragment key={t.id}><dt>Also today</dt><dd>{t.title}<small>{t.text} {t.who}.</small></dd></React.Fragment>)}</dl>}
      <ol className="dt-pain-list">{list.map((p) => <li key={p.id}><button type="button" onClick={() => x.open(p.id)}><b>{p.short}</b>{p.loss ? <Loss v={p.loss.v} /> : <span />}<small>{p.loss?.per === 'once' ? `${p.line.replace(/\.$/, '')}. One time.` : p.line}</small></button></li>)}</ol>
      <p className="dt-gate-note">Worked out from 30-day averages and demo prices. The sum is inside each line. Some losses overlap, so they are not added up.</p>
      {x.setLoss && <div className="dt-gate-foot"><button type="button" className="app-ghost-btn btn-sm" aria-pressed={x.loss} onClick={() => x.setLoss(!x.loss)}>{x.loss ? 'Back to the normal view' : 'Show the losses on the plant'}</button>{x.weak && <button type="button" className="app-ghost-btn btn-sm" onClick={() => x.openLot(x.weak)}>Follow one lot of cement</button>}</div>}
    </section>
  );
}
