// The loss view explained: every machine that turns red on the plant, under the
// same number as its tag, with the reason and the fix. One loss opened says what
// we see, why it happens, what it costs, how to stop it and how to be sure first.
// The words are in model/reasons.js, the figures in data.pain.
import React, { useEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronRight } from 'lucide-react';
import { num } from '../model/signals';
import { explainLoss } from '../model/reasons';

const no = (i) => String(i + 1).padStart(2, '0');
const first = (t) => (t ? t.match(/^.*?[.!?](?=\s|$)/)?.[0] || t : '');
const Money = ({ v }) => <span className="dt-pain-loss" aria-label={`loses ${num(v, 1)} lakh rupees a month`}>−{num(v, 1)}</span>;

/** Every loss in the order of the tags: [{ ...row, n (tag number or null), name, zone }]. */
export const lossRows = (lost) => [...lost.machines.flatMap((m, i) => m.rows.map((r) => ({ ...r, n: i, name: m.name, zone: m.zone }))), ...lost.small.map((r) => ({ ...r, n: null }))];

function One({ data, row, rows, x }) {
  const e = explainLoss(row, data); const ref = useRef(null); useEffect(() => { ref.current?.focus({ preventScroll: true }); }, [row.id]); if (!e) return null;
  const i = rows.findIndex((r) => r.id === row.id); const next = rows[(i + 1) % rows.length]; const people = [...new Set(e.fix.map((f) => f.who).filter(Boolean))];
  return (
    <>
      <section className="dt-sec dt-pain"><button type="button" className="app-ghost-btn btn-sm dt-pain-back" onClick={() => x.open(null)}><ArrowLeft size={12} /> All losses on the plant</button>
        <div className="dt-loss-at">{row.n != null && <i>{no(row.n)}</i>}{row.name}</div><h2 className="panel-title" tabIndex={-1} ref={ref}>{e.name || row.what}</h2>
        <p className="dt-pain-big"><span className="dt-pain-loss">−₹{num(row.lakh, 1)}</span><span>lakh a month</span><small>{row.raised ? (e.open ? 'In an open advisory, waiting for approval' : 'In an advisory. Every step is approved') : 'Found by the twin. Nobody has raised it yet'}{e.title && <><br />Advisory: {e.title}</>}</small></p></section>
      <section className="dt-sec dt-pain"><h3>What is behind it</h3>
        <ol className="dt-loss-why"><li><b>What we see</b><p>{e.what}{e.proof && <small>{e.proof}</small>}</p></li><li className="is-root"><b>Why it happens</b><p>{e.why}{!row.raised && <small>The usual reason for this loss. The check below proves it here.</small>}</p></li>{e.cost && <li><b>What it costs</b><p>{e.cost}</p></li>}</ol></section>
      <section className="dt-sec dt-pain"><h3>How to fix it</h3>{row.raised && e.short && <p className="dt-loss-short">{e.short}</p>}
        <ol className="dt-loss-fix">{e.fix.map((f, k) => <li key={f.text} className={f.done ? 'is-done' : ''}><i>{f.done ? <Check size={12} aria-label="Approved" /> : k + 1}</i><span>{f.text}{people.length > 0 && <small>{f.who}</small>}</span></li>)}</ol>
        <dl className="dt-gate-rows">{e.who && <><dt>Who</dt><dd>{e.who}</dd></>}{e.check && <><dt>Be sure first</dt><dd>{e.check}</dd></>}<dt>You get back</dt><dd>{row.raised ? `About ₹${num(row.lakh, 1)} lakh a month, as the advisory estimates.` : `At least ₹${num(row.lakh, 1)} lakh a month${e.most ? `. In the best case ₹${num(e.most, 1)} lakh` : ''}.`}</dd></dl>
        <div className="dt-row">{e.incident && e.open && <button type="button" className="app-primary-btn btn-sm" onClick={() => x.setMode('why', e.incident)}>Review and approve</button>}{e.book && <button type="button" className="app-primary-btn btn-sm" onClick={() => x.setMode('whatif', e.book)}>Test the fix in What-if</button>}<button type="button" className="app-control-btn btn-sm" onClick={() => x.show({ zone: row.zone, eq: row.eq, cmp: row.cmp })}>Open the machine</button></div></section>
      {e.sum && <details className="dt-sec dt-loss-sum"><summary>How the figure is worked out</summary><p>{e.sum}</p>{e.assume && <p>Assumed: {e.assume}</p>}</details>}
      {next && next.id !== row.id && <button type="button" className="dt-loss-next" onClick={() => x.open(next)}><small>Next loss</small><b>{next.n != null && <i>{no(next.n)}</i>}{next.name}</b><Money v={next.lakh} /><ArrowRight size={13} aria-hidden="true" /></button>}
    </>
  );
}

/** What the bills say above the limits that no machine explains yet: the last row of a pain's table. */
const unplaced = (data) => data.pain.list.map((p) => ({ id: p.id, name: p.short, lakh: p.table?.find((r) => r.rest)?.lakh || 0 })).filter((p) => p.lakh >= 1);

/** `x`: { id, open(row), openPain(id), show(place), setMode, close() } */
export default function Loss({ data, lost, x }) {
  const rows = lossRows(lost); const one = rows.find((r) => r.id === x.id); if (one) return <One data={data} row={one} rows={rows} x={x} />;
  const big = rows.filter((r) => r.n != null); const small = rows.filter((r) => r.n == null); const open = unplaced(data);
  return (
    <section className="dt-sec dt-pain" aria-label="Where the money is lost"><div className="dt-pain-h"><h2 className="panel-title">Where the money is lost</h2><small>₹ lakh a month</small></div>
      <p className="dt-pain-say">{big.length ? 'The numbers match the red tags on the plant. Select a loss for the full reason and the steps to fix it.' : 'No machine loses enough to turn red now.'}</p>
      <ol className="dt-loss-list">{big.map((r) => { const e = explainLoss(r, data); return e && (
        <li key={r.id}><button type="button" onClick={() => x.open(r)}><i>{no(r.n)}</i><b>{r.name}</b><Money v={r.lakh} />
          <span className="dt-loss-line">{e.name || r.what}</span><span className="dt-loss-line"><em>Reason</em>{first(e.why)}</span><span className="dt-loss-line"><em>Fix</em>{e.short}</span><ChevronRight size={13} aria-hidden="true" /></button></li>); })}</ol>
      {small.length > 0 && <><h3>Too small for a tag</h3><ul className="dt-pain-list">{small.map((r) => <li key={r.id}><button type="button" onClick={() => x.open(r)}><b>{explainLoss(r, data)?.name || r.what}</b><Money v={r.lakh} /><small>{r.name}</small></button></li>)}</ul></>}
      {open.length > 0 && <><h3>Over the limit, but no machine explains it yet</h3><ul className="dt-pain-list">{open.map((p) => <li key={p.id}><button type="button" onClick={() => x.openPain(p.id)}><b>{p.name}</b><Money v={p.lakh} /><small>See what is known and what to measure next</small></button></li>)}</ul></>}
      <p className="dt-gate-note">30-day averages and demo prices, counted at the low end. Some losses overlap, so they are not added up.</p>
      <div className="dt-gate-foot"><button type="button" className="app-ghost-btn btn-sm" onClick={x.close}>Back to the normal view</button></div>
    </section>
  );
}
