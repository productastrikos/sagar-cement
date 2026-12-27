// The drill-down: plant → zone → machine → component → signal → where the
// number comes from. Every level answers what it is, how it is, why, and what
// to do next, and every step moves the camera with it.
import React, { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronRight, FlaskConical, Search, Sparkles, Wrench, Flame, OctagonPause } from 'lucide-react';
import { KV, SEV_TONE, StatusChip } from '../../components/ui';
import { AssetAI } from '../../components/Assets';
import { Lines, Mini, RAG_VAR, RangeBar } from './charts';
import { deepOf } from '../model/deep';
import { band, kpiAt, num, trendOf } from '../model/signals';
import { RUN, canStop } from '../model/stops';
import { skins } from '../model/thermal';
import { Causes, Piece, Pieces, Suspects } from './Parts';
import Watch from './Watch';

export const TYPE_TONE = { Predict: 'ai', Optimise: 'success', Detect: 'warning', Vision: 'info', GenAI: 'ai' };
export const SRC = { tag: ['Measured', 'success'], soft: ['AI soft sensor', 'ai'], calc: ['Calculated', 'info'] };
const RAG_TONE = { normal: 'success', warning: 'warning', critical: 'danger' }; const RAGS = { normal: 'Normal', warning: 'Warning', critical: 'Critical' };
export const Dot = ({ rag }) => <span className={`kpi-rag-dot rag-${rag || 'none'}`} role="img" aria-label={RAGS[rag] || 'No data'} />;
const short = (n) => n.split(' (')[0]; const no = (i) => String(i + 1).padStart(2, '0');
const val = (s) => (s.v == null ? '—' : num(s.v, s.dp));

export function Crumbs({ data, sel, go, causes }) {
  const z = data.zones.find((x) => x.id === sel.zone); const e = data.equipment.find((x) => x.id === sel.eq); const c = e?.comps.find((x) => x.id === sel.cmp); const s = c?.signals.find((x) => x.id === sel.sig); const p = sel.pc && causes?.by[sel.pc]?.p;
  const items = [['Plant', {}], z && [short(z.name), { zone: z.id }], e && [e.name, { zone: e.zone, eq: e.id }], c && [c.name, { zone: e.zone, eq: e.id, cmp: c.id }], s && [s.label, sel], p && [p.name, sel]].filter(Boolean);
  if (items.length < 2) return null;
  return <nav className="dt-crumbs" aria-label="Drill-down path">{items.map(([t, to], i) => <React.Fragment key={t + i}>{i > 0 && <ChevronRight size={11} aria-hidden="true" />}{i === items.length - 1 ? <b aria-current="true">{t}</b> : <button type="button" onClick={() => go(to)}>{t}</button>}</React.Fragment>)}</nav>;
}

/** Search every zone, machine, component and signal. */
export function Finder({ data, go }) {
  const [q, setQ] = useState(''); const all = useMemo(() => data.equipment.flatMap((e) => [{ t: e.name, k: `${e.code} · Machine`, rag: e.rag, to: { zone: e.zone, eq: e.id } }, ...e.comps.flatMap((c) => [{ t: c.name, k: e.name, rag: c.rag, to: { zone: e.zone, eq: e.id, cmp: c.id } }, ...c.signals.map((s) => ({ t: s.label, k: `${e.name} · ${s.tag || SRC[s.src]?.[0] || ''}`, rag: s.rag, v: `${val(s)} ${s.unit || ''}`, to: { zone: e.zone, eq: e.id, cmp: c.id, sig: s.id } }))])]), [data]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean); const hits = words.length ? all.filter((x) => words.every((w) => `${x.t} ${x.k}`.toLowerCase().includes(w))).slice(0, 9) : [];
  return (
    <div className="dt-find"><Search size={13} aria-hidden="true" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Find any of ${all.length} machines, parts and signals`} aria-label="Find a machine, part or signal" onKeyDown={(e) => { if (e.key === 'Enter' && hits[0]) { go(hits[0].to); setQ(''); } if (e.key === 'Escape') setQ(''); }} />
      {hits.length > 0 && <ul>{hits.map((h, i) => <li key={i}><button type="button" onClick={() => { go(h.to); setQ(''); }}><Dot rag={h.rag} /><span className="grow"><b>{h.t}</b><small>{h.k}</small></span>{h.v && <em>{h.v}</em>}</button></li>)}</ul>}
      {words.length > 0 && !hits.length && <ul><li className="dt-none">Nothing matches “{q}”.</li></ul>}
    </div>
  );
}

/** Why not 100%: every open loss in red, largest first, and what closing them one by one would bring back. */
function Losses({ x }) {
  const { data, setMode } = x; const list = data.incidents.filter((i) => i.impactLakh > 0).sort((a, b) => b.impactLakh - a.impactLakh); if (!list.length) return null; const top = list[0].impactLakh; let sum = 0;
  return <section className="dt-sec dt-loss"><h3>Why not 100%? <small>open losses, ₹ lakh a month</small></h3>
    <ol>{list.slice(0, 6).map((i, k) => { sum += i.impactLakh; return <li key={i.id}><button type="button" onClick={() => setMode('why', i.id)} title="See the cause and the evidence"><span className="grow">{i.title}</span><b>−{num(i.impactLakh, 1)}</b><i style={{ width: `${(i.impactLakh / top) * 100}%` }} />{k > 0 && <em>fix this and those above: +{num(sum, 1)}</em>}</button></li>; })}</ol>
    <button type="button" className="app-control-btn btn-sm" onClick={() => setMode('whatif', 'live')}><FlaskConical size={12} /> Test the fix before making it</button></section>;
}

/* ── Plant ──────────────────────────────────────────────────────────────── */
function Plant({ x }) {
  const { data, sel, go, rags, overlay, startWalk } = x; const [open, setOpen] = useState({}); const worstFirst = [...data.equipment].filter((e) => e.rag !== 'normal' || (e.daysToFailure && e.daysToFailure < 21)).sort((a, b) => (b.rag === 'critical') - (a.rag === 'critical') || (a.daysToFailure || 999) - (b.daysToFailure || 999)).slice(0, 4);
  return (
    <>
      {data.aiSummary && (
        <section className="dt-sec"><div className="astk-eyebrow">S!aP intelligence layer</div><h2 className="panel-title">AI across {data.plantName}</h2>
          <div className="twin-ai-stats"><div><b>{data.aiSummary.models}</b><span>models live</span></div><div><b>{data.aiSummary.open}</b><span>open advisories</span></div><div><b>₹{num(data.pain ? data.pain.top.raised : data.aiSummary.impactLakhMonth, 0)}L</b><span>raised / month</span></div></div>
          <div className="dt-chips">{Object.entries(data.aiSummary.types).map(([k, n]) => <StatusChip key={k} tone={TYPE_TONE[k] || 'ai'}>{n} {k}</StatusChip>)}</div>
          {x.run && <p className="dt-runs">{Object.keys(RUN).map((k) => [k, Object.values(x.run).filter((q) => q.s === k).length]).filter(([, q]) => q).map(([k, q]) => <span key={k}><i className={`run-${k}`} /> {q} {RUN[k][0].toLowerCase()}</span>)}</p>}
          <button type="button" className="app-control-btn btn-sm" onClick={startWalk}>Take the process tour <ArrowRight size={12} /></button>
        </section>
      )}
      {!data.pain && <Losses x={x} />}
      {worstFirst.length > 0 && <section className="dt-sec"><h3>Needs attention first</h3><ul className="dt-list">{worstFirst.map((e) => { const c = e.comps.find((q) => q.rag === e.rag) || e.comps[0]; const s = c.signals.find((q) => q.rag === c.rag) || c.signals[0]; return <li key={e.id}><button type="button" onClick={() => go({ zone: e.zone, eq: e.id, cmp: c.id })}><Dot rag={e.rag} /><span className="grow"><b>{e.name}</b><small>{e.daysToFailure && e.daysToFailure < 21 ? `Predicted to fail in about ${e.daysToFailure} days` : `${s.label} ${val(s)} ${s.unit || ''}`}</small></span><ChevronRight size={13} /></button></li>; })}</ul></section>}
      <section className="dt-sec"><h3>Zones <small>{data.zones.length} zones, {data.equipment.length} machines</small></h3>
        <ul className="zone-list dt-tree">{data.zones.map((z) => { const eqs = data.equipment.filter((e) => e.zone === z.id); const on = open[z.id]; return (
          <li key={z.id}><div className={`zone-btn ${sel.zone === z.id ? 'is-on' : ''}`}><button type="button" className="dt-tw" aria-label={on ? 'Close' : `Show machines in ${z.name}`} aria-expanded={!!on} disabled={!eqs.length} onClick={() => setOpen({ ...open, [z.id]: !on })}>{on ? <ChevronDown size={12} /> : <ChevronRight size={12} />}</button><button type="button" className="dt-zn" onClick={() => go({ zone: z.id })}><Dot rag={rags[z.id]} /><span className="grow">{z.name}</span>{z.ai?.length > 0 && <Sparkles size={11} className="twin-ai-ico" aria-label={`${z.ai.length} AI models`} />}{z.advisories.length > 0 && <StatusChip tone="ai">{z.advisories.length}</StatusChip>}</button></div>
            {on && <ul>{eqs.map((e) => <li key={e.id}><button type="button" className="zone-btn" onClick={() => go({ zone: z.id, eq: e.id })}><Dot rag={e.rag} /><span className="grow">{e.name}</span><small>{e.comps.length} parts</small></button></li>)}</ul>}</li>); })}</ul>
        <p className="dt-note">Coloured by {data.overlays.find((o) => o.key === overlay)?.label.toLowerCase()}.</p>
      </section>
    </>
  );
}

/* ── Zone ───────────────────────────────────────────────────────────────── */
function Zone({ x, z }) {
  const { data, go, tm, open, setMode, openKpi, plant } = x; const eqs = data.equipment.filter((e) => e.zone === z.id); const T = data.time[tm.tf]; const past = tm.i != null;
  return (
    <>
      <section className="dt-sec"><div className="astk-eyebrow">Zone</div><h2 className="panel-title">{z.name}</h2>
        {data.overlays.filter((o) => !['health', 'ai'].includes(o.key) && z.overlays[o.key]).map((o) => <div key={o.key} className="dt-kgroup"><h4>{o.label}</h4>{z.overlays[o.key].kpis.map((k) => { const v = past ? kpiAt(data, tm.tf, k.id, tm.i) : null; const m = data.kpiMeta[k.id]; const has = past && v != null && m; return <button key={k.id} type="button" className="domain-kpi" title="Open this KPI" onClick={() => openKpi({ id: k.id, label: k.label, value: k.value, unit: k.unit, filters: { plant } })}><span className="dk-label">{k.label}</span>{T.kpis[k.id] && <Mini pts={T.kpis[k.id].v.slice(0, T.now + 1).filter((q) => q != null)} rag={has ? band(m, v) : k.rag} w={64} h={20} />}<span className={`dk-value rag-text-${has ? band(m, v) : k.rag}`}>{has ? num(v, m.dp) : k.value}<small>{k.unit ? ` ${k.unit}` : ''}</small></span></button>; })}</div>)}
      </section>
      {eqs.length > 0 && <section className="dt-sec"><h3>Machines</h3><ul className="dt-list">{eqs.map((e) => <li key={e.id}><button type="button" onClick={() => go({ zone: z.id, eq: e.id })}><Dot rag={e.rag} /><span className="grow"><b>{e.name}</b><small><span className="dt-code">{e.code}</span> {e.comps.length} parts, {e.comps.reduce((a, c) => a + c.signals.length, 0)} signals{e.health != null ? ` · health ${num(e.health, 0)}` : ''}</small></span><ChevronRight size={13} /></button></li>)}</ul></section>}
      {(z.ai?.length > 0 || z.assets?.length > 0) && <section className="dt-sec twin-ai"><div className="adv-why"><Sparkles size={12} /> AI at work here</div>{data.pain ? <Watch data={data} go={go} setMode={setMode} rows={data.pain.watch.filter((m) => m.zone === z.id)} /> : (z.ai || []).map((m) => <div key={m.name} className="twin-ai-row"><div className="row"><StatusChip tone={TYPE_TONE[m.type] || 'ai'}>{m.type}</StatusChip><b className="small">{m.name}</b></div><div className={`small rag-text-${m.rag}`}>{m.output}</div><div className="small faint">{m.what}</div></div>)}<AssetAI assets={z.assets} />
        {z.overlays.ai && <div className="twin-ai-fc"><span className="adv-why">AI forecast, next 2 h</span><span className={`small rag-text-${z.overlays.ai.rag}`}>{z.overlays.ai.kpis[0].value}</span></div>}</section>}
      {z.advisories.length > 0 && <section className="dt-sec"><h3>Open advisories</h3><ul className="dt-list">{z.advisories.map((a) => <li key={a.id}><button type="button" onClick={() => setMode('why', a.id)}><StatusChip tone={SEV_TONE[a.severity]}>{a.severity}</StatusChip><span className="grow">{a.title}</span><ChevronRight size={13} /></button></li>)}</ul></section>}
      <button type="button" className="app-control-btn btn-sm" onClick={() => open(z.route)}>Open the {short(z.name).toLowerCase()} page <ArrowRight size={12} /></button>
    </>
  );
}

/* ── Machine ────────────────────────────────────────────────────────────── */
export function Deep({ e, st, onProbe, note }) {
  const d = useMemo(() => deepOf(e, st), [e, st]); const [cur, setCur] = useState(null); if (!d) return null;
  const probe = (v) => { setCur(v); onProbe?.(v == null ? null : (v - (d.x.min || 0)) / (d.x.max - (d.x.min || 0))); };
  return <section className="dt-sec"><h3>{d.title} <StatusChip tone="info">Calculated</StatusChip></h3>{d.charts.map((c) => <div key={c.title}><h4>{c.title}</h4><Lines series={c.series} x={d.x} unit={c.unit} dp={c.dp} height={148} cursor={cur} onCursor={probe} /></div>)}<p className="dt-read-line">{d.read}</p><p className="dt-note">{note || `Move along the chart to see the place on the model. The curve is a process model fixed to live readings: ${d.pins[0].toLowerCase()}${d.pins.slice(1)}.`}</p></section>;
}
const HOW = { measured: 'live sensor', calculated: 'worked out', typical: 'typical value' };
/** Thermal view: how hot the outside of each part is, and where the figure comes from. */
function Skins({ e, st }) {
  const rows = [...skins(e, st.downH)].sort((a, b) => b.t - a.t); const top = Math.max(120, rows[0].t);
  return <section className="dt-sec"><h3><Flame size={13} /> Surface temperature</h3><ul className="dt-skins">{rows.map((r) => <li key={r.id} className={r.hi && r.t > r.hi ? 'is-bad' : ''}><span>{r.name}</span><b>{num(r.t, 0)} °C</b><small>{HOW[r.how]}{r.hi ? `, limit ${r.hi} °C` : ''}</small><i style={{ width: `${(r.t / top) * 100}%` }} /></li>)}</ul><p className="dt-note">The outside of the machine, as an infrared camera would see it. Figures marked “worked out” use the live temperature inside and the usual heat loss through the lining.</p></section>;
}
function Machine({ x, e }) {
  const { data, go, st, onProbe, setMode, plant } = x; const a = data.whatif.assets.find((q) => q.id === e.assetId) || null; const soon = a && !a.beyond;
  return (
    <>
      <section className="dt-sec"><div className="dt-plate"><div><span className="dt-code">{e.code}</span><StatusChip tone={RAG_TONE[e.rag] || 'neutral'}>{RAGS[e.rag] || 'No data'}</StatusChip></div>{x.run?.[e.id] && <div className="dt-run"><i className={`run-${x.run[e.id].s}`} /><b>{RUN[x.run[e.id].s][0]}</b><span>{x.run[e.id].buf || (x.run[e.id].s === 'run' && !x.run[e.id].text ? '' : x.run[e.id].text)}</span>{x.onStop && canStop(e) && <button type="button" className="app-control-btn btn-sm" onClick={() => x.onStop(e)}><OctagonPause size={12} /> Play a stop</button>}</div>}<h2 className="panel-title">{e.name}</h2><KV items={e.spec} /></div></section>
      <section className="dt-sec"><h3>Parts <small>select one to go inside</small></h3><ul className="dt-list">{e.comps.map((c, i) => { const s = c.signals.find((q) => q.rag === c.rag && q.rag !== 'normal') || c.signals[0]; return <li key={c.id}><button type="button" onClick={() => go({ zone: e.zone, eq: e.id, cmp: c.id })}><span className="dt-no">{no(i)}</span><Dot rag={c.rag} /><span className="grow"><b>{c.name}</b><small>{s ? `${s.label} ${val(s)} ${s.unit || ''}` : ''}</small></span>{s && <Mini pts={trendOf(s, `${plant}|${e.id}`)} lo={s.lo} hi={s.hi} rag={s.rag} w={56} h={20} />}<ChevronRight size={13} /></button></li>; })}</ul></section>
      {x.heat && <Skins e={e} st={st} />}
      <Suspects x={x} e={e} />
      <Deep e={e} st={st} onProbe={onProbe} />
      {a && <section className="dt-sec"><h3>Remaining life <StatusChip tone="ai">Predict</StatusChip></h3><p className="dt-read-line">{soon ? <>The model expects <b>{a.name.toLowerCase()}</b> to fail in about <b>{a.days} days</b> (between {a.low} and {a.high}).</> : <>No failure expected for <b>{a.name.toLowerCase()}</b> within a year.</>} Health is {num(a.health, 0)} out of 100.</p>
        {soon && <div className="dt-cost"><div><span>Planned repair</span><b>₹{num(a.planned, 0)} lakh</b><i style={{ width: `${(a.planned / a.unplanned) * 100}%` }} /></div><div className="is-bad"><span>Breakdown</span><b>₹{num(a.unplanned, 0)} lakh</b><i style={{ width: '100%' }} /></div></div>}
        {soon && <button type="button" className="app-control-btn btn-sm" onClick={() => setMode('whatif', 'nurse')}><FlaskConical size={12} /> Test running it to a planned stop</button>}</section>}
    </>
  );
}

/* ── Component ──────────────────────────────────────────────────────────── */
function Component({ x, e, c }) {
  const { go, plant, setMode, bench, causes } = x; const f = c.fm;
  return (
    <>
      {bench && causes && <Pieces x={x} e={e} c={c} />}
      <section className="dt-sec"><div className="dt-codeline"><span className="dt-code">{e.code}/{no(e.comps.indexOf(c))}</span> {e.name}</div><h2 className="panel-title"><Dot rag={c.rag} /> {c.name}</h2>
        <ul className="dt-list dt-sigs">{c.signals.map((s) => <li key={s.id}><button type="button" onClick={() => go({ zone: e.zone, eq: e.id, cmp: c.id, sig: s.id })}><Dot rag={s.rag} /><span className="grow"><b>{s.label}</b><small>{SRC[s.src]?.[0]}{s.tag ? ` · ${s.tag}` : ''}</small></span><Mini pts={trendOf(s, `${plant}|${e.id}`)} lo={s.lo} hi={s.hi} rag={s.rag} w={64} h={22} /><em className={`rag-text-${s.rag}`}>{val(s)} <small>{s.unit}</small></em></button></li>)}</ul></section>
      {causes && <Causes x={x} e={e} c={c} />}
      {f && <section className="dt-sec dt-fm"><h3><Wrench size={13} /> How this part usually fails</h3><dl><dt>Failure</dt><dd><b>{f.mode}</b></dd><dt>Cause</dt><dd>{f.cause}</dd><dt>Effect</dt><dd>{f.effect}</dd><dt>Warning time</dt><dd>{f.lead}</dd><dt>What to do</dt><dd>{f.action}</dd></dl>{c.rag !== 'normal' && <button type="button" className="app-control-btn btn-sm" onClick={() => setMode('why')}>See why it is outside limits <ArrowRight size={12} /></button>}</section>}
    </>
  );
}

/* ── Signal ─────────────────────────────────────────────────────────────── */
function Signal({ x, e, c, s }) {
  const { data, plant, openKpi, ask } = x; const pts = useMemo(() => trendOf(s, `${plant}|${e.id}`).map((v, i) => [(i - 47) / 6, v]), [s, plant, e.id]); const path = data.paths[s.path] || s.path || ''; const steps = path.split(/\s*→\s*/).filter(Boolean); const [label, tone] = SRC[s.src] || ['Calculated', 'info'];
  const gap = s.rag === 'normal' || s.v == null ? null : s.hi != null && s.v > s.hi ? `${num(s.v - s.hi, s.dp)} ${s.unit || ''} above its upper limit` : s.lo != null && s.v < s.lo ? `${num(s.lo - s.v, s.dp)} ${s.unit || ''} below its lower limit` : null;
  return (
    <>
      <section className="dt-sec"><div className="dt-codeline"><span className="dt-code">{s.tag || `${e.code}/${no(e.comps.indexOf(c))}`}</span> {c.name}</div><h2 className="panel-title">{s.label}</h2>
        <div className="dt-big"><b style={{ color: RAG_VAR[s.rag] }}>{val(s)}</b><span>{s.unit}</span><StatusChip tone={tone}>{label}</StatusChip></div>
        {gap && <p className="dt-read-line">{gap[0].toUpperCase() + gap.slice(1)}.</p>}<RangeBar s={s} /></section>
      {pts.length > 0 && <section className="dt-sec"><h3>Last 8 hours</h3><Lines legend={false} height={140} dp={s.dp} unit={s.unit} x={{ label: 'Hours from now', unit: 'h', min: -47 / 6, max: 0, ticks: [-6, -4, -2, 0] }} series={[{ name: s.label, tone: s.rag === 'critical' ? 'danger' : s.rag === 'warning' ? 'warning' : 'accent', pts }]} refs={[...(s.hi != null ? [{ y: s.hi, tone: 'warning', label: 'Upper limit' }] : []), ...(s.lo != null ? [{ y: s.lo, tone: 'warning', label: 'Lower limit' }] : [])]} /><p className="dt-note">Illustrative trace that ends on the live value; signal history is not stored in this demo.</p></section>}
      <section className="dt-sec"><h3>Where this number comes from</h3><ol className="dt-path">{steps.map((p, i) => <li key={p + i}>{p}</li>)}</ol><KV items={[...(s.tag ? [['Tag', s.tag]] : []), ['Type', label], ...(s.basis ? [['Basis', s.basis]] : []), ['Limits', s.lo == null && s.hi == null ? 'None set' : `${s.lo == null ? 'any' : num(s.lo, s.dp)} to ${s.hi == null ? 'any' : num(s.hi, s.dp)} ${s.unit || ''}`]]} /></section>
      <div className="dt-row">{s.kpi && <button type="button" className="app-control-btn btn-sm" onClick={() => openKpi({ id: s.kpi, label: s.label, value: val(s), unit: s.unit, filters: { plant } })}>Open the KPI <ArrowRight size={12} /></button>}<button type="button" className="app-control-btn btn-sm" onClick={() => ask(`What moves ${s.label.toLowerCase()} and what should I do if it is out of limits?`)}><Sparkles size={12} /> Ask S!a about it</button></div>
    </>
  );
}

export default function Inspector(x) {
  const { data, sel, go, causes } = x; const z = data.zones.find((q) => q.id === sel.zone); const e = data.equipment.find((q) => q.id === sel.eq); const c = e?.comps.find((q) => q.id === sel.cmp); const s = c?.signals.find((q) => q.id === sel.sig);
  return <><Finder data={data} go={go} /><Crumbs data={data} sel={sel} go={go} causes={causes} />{sel.pc && causes?.by[sel.pc] ? <Piece x={x} e={e} c={c} /> : s ? <Signal x={x} e={e} c={c} s={s} /> : c ? <Component x={x} e={e} c={c} /> : e ? <Machine x={x} e={e} /> : z ? <Zone x={x} z={z} /> : <Plant x={x} />}</>;
}
