// The gate in one card: is it fine, why not, what comes next, what the plate
// camera read and who stands in the line. It reads the lorry simulation and the
// yard data; the sums are in model/gate.js. The camera advises, the guard lifts the arm.
import React, { Fragment, useEffect, useRef, useState } from 'react';
import { LANES, atLine, gateCard } from '../model/gate';
import { num } from '../model/signals';
import useBeat from './useBeat';

const rs = (v) => `₹${Math.round(v).toLocaleString('en-IN')}`; const about = (v) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 1); return rs(Math.round(v / p) * p); };
const five = (m) => (m < 10 ? Math.max(1, Math.round(m)) : Math.round(m / 5) * 5); const clock = (t) => new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }); const lorries = (n) => `${n} ${n === 1 ? 'lorry' : 'lorries'}`;
const LAST = { 'CAM-GATE-1': 'in', 'CAM-GATE-2': 'mid', 'CAM-GATE-3': 'out' };

/** A picture kept by the album, copied into the page. */
function Shot({ of, w, h }) { const ref = useRef(null); useEffect(() => { const c = ref.current?.getContext('2d'); if (c && of) c.drawImage(of, 0, 0, w, h); }, [of, w, h]); return <canvas ref={ref} width={w} height={h} aria-hidden="true" />; }
/** A plate as read, the doubtful letter underlined. */
const Read = ({ s }) => (s.weak == null || s.by ? <b>{s.weak == null ? s.text : s.plate}</b> : <b>{s.text.slice(0, s.weak)}<u>{s.text[s.weak]}</u>{s.text.slice(s.weak + 1)}</b>);

/** Where a lorry of the line is, in two words. */
function where(t) {
  if (t.hold === 'wb3') return ['For WB-3', '']; if (t.hold === 'plate') return ['Plate not sure', 'is-hold']; if (t.hold) return ['Held at the arm', 'is-hold']; if (t.fixing || t.leg === 12.5) return ['Load put right', 'is-hold'];
  if (t.leg < 0) return ['Holding yard', '']; if (t.leg === 0) return ['Called', '']; if (t.leg === 1) return ['At the arm', '']; if (t.leg < 4) return ['On WB-2', '']; if (t.leg === 4) return ['Waiting', '']; if (t.leg < 7) return [`To ${t.bayId}`, '']; if (t.leg < 8) return [`At ${t.bayId}`, '']; if (t.leg < 10) return ['Tarpaulin', '']; if (t.leg < 13) return ['Full weighing', '']; return ['Invoice', ''];
}
/** The checks for the lorry at a camera: [label, text, tone, small text], and the advice. */
function checks(sim, lane, t) {
  const inside = sim.trucks.filter((q) => q.plan === 'dispatch' && q.leg > 1 && q.leg < 6).length; const room = sim.bays.length + 3; const wb = (id) => (!sim.wb[id].up ? [`${id} is down`, 'is-stop'] : sim.trucks.some((q) => q !== t && q.on === id) ? [`${id} busy`, ''] : [`${id} free`, '']); const s = t?.scan; const unsure = s && s.weak != null && !s.by;
  if (lane === 'in') {
    const full = t?.hold === 'full'; const rows = t ? [unsure ? ['Booking', 'None for this plate', 'is-hold', `Nearest: ${t.plate}, ${t.order} t ${t.grade}${t.kind === 'Bag' ? `, ${t.order * 20} bags` : ', bulk'}. Its tag agrees.`] : ['Booking', `${t.ask || t.order} t ${t.grade}, ${t.kind === 'Bag' ? `${(t.ask || t.order) * 20} bags` : 'bulk'}`, '', t.ask && t.ask !== t.order && t.leg > 2 ? `Cut to ${t.order} t: the lorry may weigh ${t.model === 'trailer' ? 45.5 : 47.5} t in all` : s?.by ? `Read as ${s.text}, put right by ${s.by === 'you' ? 'you' : 'the guard'}` : null], ['Papers', 'In date', '']] : [];
    return { rows: [...rows, ['Weighbridge', ...wb('WB-2')], ['Yard', full ? 'Full' : `${Math.min(inside, room)} of ${room} places taken`, full ? 'is-hold' : '']], advice: !t ? null : unsure || (t.leg === 1 && t.hold) ? ['Hold', 'is-hold'] : ['Let in', ''] };
  }
  if (lane === 'mid') return { rows: [...(t ? [['Order', unsure ? 'None for this plate' : t.grade, unsure ? 'is-hold' : '', unsure ? `Nearest: ${t.plate}, ${t.grade}` : null], ['Papers', 'Supplier invoice and e-way bill', '']] : []), ['Weighbridge', ...wb('WB-1')]], advice: !t ? null : unsure ? ['Hold', 'is-hold'] : ['Let in', ''] };
  const net = t && t.gross != null ? Math.round((t.gross - t.tare) * 1000) : null; const off = net == null ? 0 : net - t.order * 1000;
  return { rows: t ? [['Order', `${t.order} t ${t.grade}, ${t.kind === 'Bag' ? `${t.order * 20} bags` : 'bulk'}`, ''], ['Weighed', net == null ? '' : `${net.toLocaleString('en-IN')} kg net, ${off >= 0 ? '+' : '−'}${Math.abs(off)} kg`, '', t.again ? (t.fault?.bags ? `First time the counter showed ${t.order * 20 + t.fault.bags} bags. Put right.` : `First time ${Math.abs(Math.round(t.again * 1000))} kg ${t.again > 0 ? 'over' : 'under'}. Put right.`) : `Right is 0 to ${t.order * 5} kg over`], ['Seal', 'Checked', ''], ['Invoice', 'Printed, e-way bill valid', '']] : [['Weighbridge', ...wb('WB-3')]], advice: t ? ['Let out', ''] : null };
}

/** The lane camera: its last picture, what it read, what it checked it against. */
function Lane({ sim, yard, x }) {
  const A = sim.album; const [mine, setMine] = useState(null); const newest = [...(A?.pics.values() || [])].pop(); const held = LANES.find((l) => atLine(sim, l.id)?.hold === 'plate'); const lane = mine || held?.id || (newest && LAST[newest.cam.id]) || 'in'; const L = LANES.find((l) => l.id === lane); const off = yard?.cams?.find((c) => c.id === L.cam)?.state === 'offline';
  const p = A?.last(L.cam); const empty = A?.lanes.get(L.cam); const t = p && sim.trucks.find((q) => q.id === p.truck); const old = p && !t; const { rows, advice } = checks(sim, lane, t); const s = t?.scan ? { ...t.scan, plate: t.plate } : t && { text: t.plate, sure: 98, weak: null }; const unsure = s && s.weak != null && !s.by; const next = lane === 'in' && sim.trucks.filter((q) => q.leg === -1).sort((a, b) => a.token - b.token)[0];
  const [typing, setTyping] = useState(null); const [wrong, setWrong] = useState(false); const clean = (v) => v.replace(/[^a-z0-9]/gi, '').toUpperCase(); const enter = (e) => { e.preventDefault(); if (clean(typing) === clean(t.plate)) { sim.confirm(t.id); setTyping(null); } else setWrong(true); };
  return (
    <section className="dt-sec dt-gate" aria-label="At the gate">
      <div className="dt-gate-h is-tabs"><h3>At the gate</h3><div className="dt-seg" role="group" aria-label="Lane">{LANES.map((l) => <button key={l.id} type="button" aria-pressed={lane === l.id} className={lane === l.id ? 'is-on' : ''} onClick={() => setMine(l.id)}>{l.name}</button>)}</div></div>
      {off ? <p className="dt-gate-pic is-off">{L.cam} is off. The guard reads the plate.</p> : <button type="button" className="dt-gate-pic" aria-label={`Look through ${L.cam}`} title="Look through this camera" onClick={() => x.look(L.cam)}>{(t ? p.pic : empty) && <Shot key={t ? t.id : L.cam} of={t ? p.pic : empty} w={640} h={360} />}{t && p.box && <i style={{ left: `${p.box[0] * 100}%`, top: `${p.box[1] * 100}%`, width: `${(p.box[2] - p.box[0]) * 100}%`, height: `${(p.box[3] - p.box[1]) * 100}%` }} />}</button>}
      <p className="dt-gate-cap">{L.cam}{t ? `, ${clock(p.at)}` : ''}. Drawn from the model, not video.</p>
      {t && s ? <div className="dt-gate-read">{off ? <span /> : <Shot of={p.plate} w={320} h={80} />}<div><Read s={s} /><small title="Demo figure">{s.by ? `Confirmed by ${s.by === 'you' ? 'you' : 'the guard'}` : `${s.sure}% sure`}</small></div><div><small>Advice</small><strong className={advice[1]}>{advice[0]}</strong></div></div>
        : <div className="dt-gate-read is-clear"><div><b>Lane clear</b><small>{next ? `Next: No. ${next.token}, ${next.plate}` : old ? 'The last lorry has gone through' : 'No lorry on its way'}</small></div></div>}
      <dl className="dt-gate-rows">{unsure && <><dt>Do now</dt><dd>Look at the plate. Which lorry is it?
        {typing == null ? <div className="dt-row"><button type="button" className="app-primary-btn btn-sm" onClick={() => sim.confirm(t.id)}>It is {t.plate}</button><button type="button" className="app-control-btn btn-sm" onClick={() => { setTyping(''); setWrong(false); }}>Type the plate</button></div>
          : <form className="dt-row" onSubmit={enter}><input className="app-input" autoFocus aria-label="Number plate" placeholder="AP 31 UE 3145" value={typing} onChange={(e) => { setTyping(e.target.value); setWrong(false); }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setTyping(null); } }} /><button type="submit" className="app-primary-btn btn-sm">Save</button></form>}{wrong && <small className="is-hold">No booking has that plate either.</small>}</dd></>}
        {rows.map(([k, v, tone, small]) => <Fragment key={k}><dt>{k}</dt><dd className={tone}>{v}{small && <small>{small}</small>}</dd></Fragment>)}</dl>
    </section>
  );
}

/** Day figures, the same as on the Yard page. */
function Today({ yard, meta, x }) {
  const g = (kind) => (yard.gates || []).find((q) => q.kind === kind); const top = meta?.th?.[0] || yard.freeMin; const read = g('outbound')?.anprRead; const held = yard.held || []; const [open, setOpen] = useState(false);
  return <section className="dt-sec dt-gate" aria-label="Today"><h3>Today</h3><dl className="dt-gate-rows">
    <dt>Let in</dt><dd>{g('outbound')?.inToday} cement, {g('inbound')?.inToday} materials</dd><dt>Turnaround</dt><dd className={yard.tat > top ? 'is-loss' : ''}>{Math.round(yard.tat)} min, limit {top}</dd>
    {read != null && <><dt>Plates read</dt><dd title="Plates read right at the first try, without help. Demo figure; the first weeks at a new gate are lower.">{num(read, 1)}% at the first try</dd></>}
    {yard.detentionLakh > 0 && <><dt>Detention</dt><dd className="is-loss">−₹{num(yard.detentionLakh, 2)} lakh a day<small>{held.length ? `${lorries(held.length)} held for papers or repair make most of it` : `Demo rate, ${rs(yard.detentionRsH || 1500)} an hour`}</small></dd></>}
    {held.length > 0 && <><dt>Held</dt><dd><button type="button" className="dt-gate-more" aria-expanded={open} onClick={() => setOpen(!open)}>{lorries(held.length)}{open ? '' : ', show why'}</button>{open && held.map((h) => <span key={h.plate} className="dt-gate-held"><b>{h.plate}</b> <em>{Math.round(h.min)} min</em><small>{h.why}. {h.who}.</small></span>)}</dd></>}
  </dl><p className="dt-gate-note">Lorries are simulated from the yard figures. Plates, bookings, papers and reasons are made up. Rupees are demo figures at {rs(yard.detentionRsH || 1500)} an hour.</p>
    <div className="dt-gate-foot"><button type="button" className="app-ghost-btn btn-sm" aria-pressed={x.more} onClick={() => x.setMore(!x.more)}>{x.more ? 'Hide gate machines' : 'Gate machines'}</button>{x.setRoutes && <button type="button" className="app-ghost-btn btn-sm" aria-pressed={x.routes} onClick={() => x.setRoutes(!x.routes)}>{x.routes ? 'Hide routes' : 'Show routes'}</button>}</div></section>;
}

/** Without the 3D model there is no simulation: the yard list alone. */
function Plain({ yard, name, meta, x }) {
  const L = [...(yard.trucks || [])].sort((a, b) => b.waitMin - a.waitMin); return <><section className="dt-sec dt-gate" aria-label="Gate"><div className="dt-gate-h"><h2 className="panel-title">Gate</h2><small>{name}</small></div><p className="dt-gate-cap">{yard.queue} waiting. Open the 3D view for the cameras and the moving line.</p>
    <table className="dt-gate-line"><thead><tr><th scope="col">Lorry</th><th scope="col">Load</th><th scope="col" className="num">Stay</th></tr></thead><tbody>{L.map((q) => <tr key={q.plate}><td><b>{q.plate}</b></td><td className="at">{q.kind}, {q.grade}</td><td className={`num ${q.waitMin > yard.freeMin ? 'is-loss' : ''}`}>{Math.round(q.waitMin)}</td></tr>)}</tbody></table></section><Today yard={yard} meta={meta} x={x} /></>;
}

export default function Gate({ sim, yard, name, meta, inc, x }) {
  useBeat(800); const [all, setAll] = useState(false); const [sent, setSent] = useState(null); if (!sim?.album) return <Plain yard={yard} name={name} meta={meta} x={x} />;
  const c = gateCard(sim); const n = c.next; const rows = all ? c.rows : c.rows.slice(0, 7); const out = sim.trucks.filter((t) => t.plan === 'dispatch' && t.leg === -1).length; const loaded = c.rows.filter((r) => r.load === 'loaded').length; const key = c.cause ? `${c.cause.key}${c.cause.ids}` : null;
  return (
    <>
      <section className="dt-sec dt-gate" aria-label="Gate">
        <div className="dt-gate-h"><h2 className="panel-title">Gate</h2><small>{name}, {clock(Date.now())}</small></div>
        <dl className="dt-gate-figs"><div><dt>Waiting</dt><dd>{c.waiting}</dd></div><div className={c.longest > c.free ? 'is-loss' : ''}><dt>Longest stay</dt><dd>{c.longest}<small>min</small></dd></div><div className={c.now ? 'is-loss' : ''}><dt>Detention now</dt><dd>{rs(c.now)}</dd></div></dl>
        <dl className="dt-gate-rows">
          <dt>{c.cause ? 'Why' : 'State'}</dt><dd>{c.cause ? c.cause.text : 'Nothing is broken. All bays are loading.'}</dd>
          {c.now > 0 && <><dt>So far</dt><dd>{lorries(c.late)}, {c.over} min past {c.free}, at ₹1,500 an hour</dd></>}
          <dt>Next 2 h</dt><dd className={n.n || n.rupees ? 'is-loss' : ''} title="Every lorry run forward on paper at the loading rates of now">{n.n ? `${n.n} more ${n.n === 1 ? 'passes' : 'pass'} ${c.free} min, about ${about(n.rupees)}` : n.rupees ? `About ${about(n.rupees)} more for those already late` : `No lorry passes ${c.free} min`}</dd>
          {c.cause && <><dt>Do now</dt><dd>{c.cause.act}{n.saves >= 100 && <small>Saves about {about(n.saves)} in the next 2 h</small>}
            <div className="dt-row">{inc ? <button type="button" className="app-primary-btn btn-sm" onClick={() => x.setMode('why', inc.id)}>Review and approve</button> : <button type="button" className="app-primary-btn btn-sm" disabled={sent === key} onClick={() => { setSent(key); x.tell(c.cause); }}>{sent === key ? 'Drafted for the packing shift' : 'Draft a note to the packing shift'}</button>}</div></dd></>}
        </dl>
        <p className="sr-only" aria-live="polite">{c.cause ? c.cause.text : ''}</p>
      </section>
      <Lane sim={sim} yard={yard} x={x} />
      <section className="dt-sec dt-gate" aria-label="The line"><h3>The line <small>{out} in the holding yard, {c.rows.length - out - loaded} inside, {loaded} loaded</small></h3>
        <table className="dt-gate-line"><thead><tr><th scope="col" className="no">No.</th><th scope="col">Lorry</th><th scope="col">Now</th><th scope="col" className="num">Stay</th><th scope="col" className="num">Loads in</th></tr></thead>
          <tbody>{rows.map(({ t, load }) => { const [w, tone] = where(t); return <tr key={t.id}><td className="no">{t.token}</td><td><button type="button" onClick={() => x.setTruck(t.id)}>{t.plate}</button></td><td className={`at ${tone}`}>{w}</td><td className={`num ${t.min > c.free ? 'is-loss' : ''}`}>{Math.round(t.min)}</td><td className={`num ${typeof load === 'number' ? '' : 'is-text'}`}>{typeof load === 'number' ? five(load) : load}</td></tr>; })}</tbody></table>
        <p className="dt-gate-cap">Minutes. Detention starts after {c.free}.</p>
        <div className="dt-gate-foot">{c.rows.length > 7 && <button type="button" className="app-ghost-btn btn-sm" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show ${c.rows.length - 7} more`}</button>}<button type="button" className="app-ghost-btn btn-sm" title="The next lorry called is read wrongly, so you can see what happens" onClick={() => sim.play()}>Play a misread plate</button></div>
      </section>
      <Today yard={yard} meta={meta} x={x} />
    </>
  );
}
