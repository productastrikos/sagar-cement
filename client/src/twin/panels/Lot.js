// Where this cement came from: one lot followed back through the plant. The
// stage keeps colour only on the machines that made it; this card shows what
// its strength was lost to, and how early that could have been known.
import React, { useEffect, useRef } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { num } from '../model/signals';
import { burntOn, kilnName, lotDay, millName } from '../model/lot';

const signedMpa = (v) => `${v < -0.04 ? '−' : v > 0.04 ? '+' : ''}${num(Math.abs(v), 1)}`; const NAME = { tested: 'Latest result', weak: 'Weakest lot' };

/** `x`: { set(id), close(), open(plant, id), record(id) } */
export default function Lot({ data, lot, x }) {
  const ref = useRef(null); useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []); const lots = data.passport; const own = lot.from === data.plant; const short = lot.value < lot.needs; const known = lot.forecast < lot.needs; const worst = [...lot.parts].sort((a, b) => a.d - b.d)[0]; const dark = lot.rest < -1 && lot.rest < worst.d;
  const late = [[burntOn(lot), `Clinker burnt in ${own ? kilnName(lot) : `${lot.fromName}, ${kilnName(lot)}`}. Free lime ${num(lot.parts.find((p) => p.k === 'fcao').v, 2)}%, limit 1.5%.`], [lotDay(lot.ground), `Ground in ${millName(lot)}. Strength forecast the same day: ${num(lot.forecast, 1)} MPa.`], ...(lot.s7 != null ? [[lotDay(new Date(lot.ground).getTime() + 7 * 864e5), `7-day cubes: ${num(lot.s7, 1)} MPa.`]] : []), lot.tested ? [lotDay(lot.due), `28-day cubes: ${num(lot.s28, 1)} MPa.${known ? ' The forecast had said it 28 days before.' : ''}`] : [lotDay(lot.due), '28-day cubes are due.']];
  return (
    <>
      <section className="dt-sec dt-pain"><div className="dt-pain-h"><h2 className="panel-title" tabIndex={-1} ref={ref}>Where this cement came from</h2><button type="button" className="icon-btn sm" aria-label="Leave this view" onClick={x.close}><X size={13} /></button></div>
        <label className="dt-lot-pick"><span className="app-label">Lot</span><select className="app-select" value={lot.id} onChange={(e) => x.set(e.target.value)}>{lots.map((l) => <option key={`${l.key}${l.id}`} value={l.id}>{NAME[l.key] || 'Loading now'}: {l.grade}, ground {lotDay(l.ground)}</option>)}</select></label>
        <p className="dt-pain-big"><span className={short ? 'dt-pain-loss' : ''}>{num(lot.value, 1)}</span><span>MPa at 28 days, {lot.tested ? `tested ${lotDay(lot.due)}` : `forecast. Result due ${lotDay(lot.due)}`}</span><small>{lot.grade}, ground {lotDay(lot.ground)} in {millName(lot)}. Usual for this grade {num(lot.usual, 1)}, needed for release {num(lot.needs, 0)} (BIS {num(lot.bis, 0)} plus 3).</small></p></section>
      <section className="dt-sec dt-pain"><h3>{lot.gap < -1 ? 'Where the strength was lost' : 'Compared with the usual lot'}</h3>
        <table className="dt-pain-proof"><thead><tr><th scope="col">Cause</th><th scope="col">This lot</th><th scope="col">Usual</th><th scope="col">MPa</th></tr></thead><tbody>{lot.parts.map((p) => <tr key={p.k}><td>{p.label}<small>{p.at === 'kiln' ? (own ? kilnName(lot) : `${lot.fromName}, ${kilnName(lot)}`) : millName(lot)}</small></td><td>{num(p.v, p.dp)}<small>{p.unit}</small></td><td className="lim">{num(p.usual, p.dp)}</td><td className={p.d < -1 ? 'is-loss' : ''}>{signedMpa(p.d)}</td></tr>)}<tr className="is-rest"><td>Not explained</td><td /><td /><td>{signedMpa(lot.rest)}</td></tr></tbody></table>
        <p className="dt-gate-note">{dark ? `The three figures we track do not explain this. ${lot.grade === 'PPC' ? 'Check the fly ash' : /PSC|CC/.test(lot.grade) ? 'Check the slag' : 'Check the additions'}, ${num(lot.scm, 1)}% of this lot. ` : ''}One lot can differ by about {num(lot.fit.err, 1)} MPa either way for no known reason.</p></section>
      <section className="dt-sec dt-pain"><h3>When it could be known</h3><dl className="dt-gate-rows">{late.map(([d, t]) => <React.Fragment key={t}><dt>{d}</dt><dd>{t}</dd></React.Fragment>)}{short && !lot.tested && <><dt>Do now</dt><dd>Hold this lot until the 28-day cubes are read.<small>Quality head</small></dd></>}</dl></section>
      {lot.also.length > 0 && <section className="dt-sec dt-pain"><h3>The same clinker went into</h3><ul className="dt-pain-list">{lot.also.map((a) => <li key={a.id}><button type="button" disabled={!a.open} onClick={() => x.open(a.plant, a.id)}><b>{a.name} {a.grade}</b><span className={a.value < a.usual - 2 ? 'dt-pain-loss' : 'dt-lot-v'}>{num(a.value, 1)} MPa</span><small>Usual {num(a.usual, 1)}{a.open ? `. Open at ${a.name}` : ''}</small></button></li>)}</ul></section>}
      <section className="dt-sec dt-pain"><p className="dt-gate-note">Worked out from this plant’s own tested lots of the same grade ({lot.fit.n}). 28-day strength belongs to the day the cement was ground, not the day it was tested. Lots and results are demo data.</p><div className="dt-gate-foot"><button type="button" className="app-ghost-btn btn-sm" onClick={() => x.record(lot.id)}>Open the full lot record <ArrowRight size={12} /></button></div></section>
    </>
  );
}
