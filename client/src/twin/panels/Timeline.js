// The time machine under the stage. Past, now and the AI forecast on one line:
// drag anywhere to move the whole twin to that moment, pin a moment to compare
// it with another, or press play. In a what-if it shows the run instead.
import React, { useMemo } from 'react';
import { ArrowRight, Pause, Pin, PinOff, Play, Radio, SkipBack } from 'lucide-react';
import { Segmented } from '../../components/ui';
import { Lines, RAG_VAR } from './charts';
import { KINDS, onLine } from '../model/events';
import { band, hoursText, kpiAt, num, signed, stamp, zoneRagAt } from '../model/signals';

const TF = [{ value: '24H', label: '24 h' }, { value: '7D', label: '7 days' }, { value: '30D', label: '30 days' }];

export function Timeline({ data, overlay, tm, set, play, events, onEvent }) {
  const { tf, i, kpi, pin, playing } = tm; const T = data.time[tf]; const n = T.now + T.steps; const at = i ?? T.now; const M = data.kpiMeta[kpi]; const K = T.kpis[kpi]; const ms = (k) => T.at + (k - T.now) * T.stepMs; const long = tf !== '24H';
  const pts = useMemo(() => K.v.map((v, k) => [k, v]).filter((p) => p[1] != null), [K]); const past = pts.filter((p) => p[0] <= T.now); const fut = pts.filter((p) => p[0] >= T.now); const bnd = K.lo ? fut.map(([k, v]) => [k, K.lo[k] ?? v, K.hi[k] ?? v]) : null;
  const strip = useMemo(() => Array.from({ length: n + 1 }, (_, k) => { const r = data.zones.map((z) => zoneRagAt(data, tf, k, z.id, overlay)).filter(Boolean); return { c: r.filter((q) => q === 'critical').length, w: r.filter((q) => q === 'warning').length, n: r.length }; }), [data, tf, overlay, n]);
  const v = kpiAt(data, tf, kpi, at); const vNow = kpiAt(data, tf, kpi, T.now); const vPin = pin != null ? kpiAt(data, tf, kpi, pin) : null; const good = (d) => (M.goodUp ? d >= 0 : d <= 0);
  const refs = M.th ? [{ y: M.th[0], tone: 'warning', label: 'Warning' }, { y: M.th[1], tone: 'danger', label: 'Critical' }] : [];
  const dots = useMemo(() => onLine(events, T, n), [events, T, n]); const kinds = Object.keys(KINDS).filter((k) => dots.some((d) => d.kind === k));
  /** The model goes to that hour and that machine. An event of the last hour, or of a played stop, belongs to the live view. */
  const open = (d) => { const e = d.list[d.list.length - 1]; const k = Math.round(d.x); set({ i: e.played || k >= T.now ? null : k, playing: false }); onEvent(e); };
  const opts = Object.entries(data.kpiMeta).filter(([id]) => T.kpis[id]).sort((a, b) => a[1].label.localeCompare(b[1].label));
  return (
    <section className="dt-dock" aria-label="Time machine">
      <div className="dt-dock-bar">
        <button type="button" className={`dt-live ${i == null ? 'is-on' : ''}`} onClick={() => set({ i: null, playing: false })}><Radio size={12} /> {i == null ? 'Live' : 'Back to live'}</button>
        <button type="button" className="icon-btn sm" aria-label="Go to the start" onClick={() => set({ i: 0, playing: false })}><SkipBack size={13} /></button>
        <button type="button" className="icon-btn sm" aria-label={playing ? 'Pause' : 'Play through time'} onClick={play}>{playing ? <Pause size={13} /> : <Play size={13} />}</button>
        <Segmented size="sm" label="Time range" options={TF} value={tf} onChange={(x) => set({ tf: x, i: null, pin: null, playing: false })} />
        <select className="dt-select" aria-label="KPI on the timeline" value={kpi} onChange={(e) => set({ kpi: e.target.value })}>{opts.map(([id, m]) => <option key={id} value={id}>{m.label}{m.unit ? ` (${m.unit})` : ''}</option>)}</select>
        <span className="dt-when"><b>{i == null ? 'Now' : stamp(ms(at), true)}</b>{at > T.now ? <em className="is-ai">AI forecast, {hoursText(((at - T.now) * T.stepMs) / 36e5)} ahead</em> : at < T.now ? <em>{hoursText(((T.now - at) * T.stepMs) / 36e5)} ago</em> : <em>updates every 5 s</em>}</span>
        <span className="dt-read"><b style={{ color: RAG_VAR[band(M, v)] }}>{num(v, M.dp)}</b> {M.unit}{at !== T.now && v != null && vNow != null && <em className={good(vNow - v) ? 'up' : 'dn'}>now {signed(vNow - v, M.dp)}</em>}{vPin != null && pin !== at && <em className={good(v - vPin) ? 'up' : 'dn'}><ArrowRight size={10} /> {signed(v - vPin, M.dp)} since pin</em>}</span>
        <button type="button" className="app-ghost-btn btn-sm" onClick={() => set({ pin: pin == null ? at : null })}>{pin == null ? <><Pin size={12} /> Pin this time</> : <><PinOff size={12} /> Unpin</>}</button>
      </div>
      <Lines height={112} legend={false} dp={M.dp} unit={M.unit} label={`${M.label} over ${T.label.toLowerCase()} with ${T.ahead} forecast`} x={{ label: '', min: 0, max: n, int: true, ticks: Array.from({ length: 7 }, (_, k) => Math.round((k * n) / 6)), fmt: (k) => (k === T.now ? 'now' : stamp(ms(k), long)) }}
        series={[{ name: M.label, tone: 'accent', pts: past }, { name: 'AI forecast', tone: 'violet', pts: fut, dash: true, band: bnd }]} refs={refs} cursor={at} onPick={(q) => set({ i: Math.round(q) === T.now ? null : Math.round(q), playing: false })}
        marks={[{ x: T.now, tone: 'muted', label: 'now' }, ...(pin != null ? [{ x: pin, tone: 'teal', label: 'pinned' }] : [])]} compact />
      <div className="dt-evt" role="group" aria-label="Events">{dots.map((d) => <button key={d.kind + d.list[0].id} type="button" className={`ev-${d.kind}`} style={{ left: `calc(6px + (100% - 12px) * ${(d.x / n).toFixed(4)})` }} title={d.list.slice(-4).map((e) => `${stamp(new Date(e.at).getTime(), true)}  ${e.title}. ${e.text}`).join('\n') + (d.list.length > 4 ? `\nand ${d.list.length - 4} earlier` : '')} aria-label={`${KINDS[d.kind]}: ${d.list[d.list.length - 1].title}`} onClick={() => open(d)}><i>{d.list.length > 1 ? d.list.length : ''}</i></button>)}</div>
      <input type="range" className="sr-only" min={0} max={n} value={at} aria-label="Move through time" onChange={(e) => set({ i: Number(e.target.value) === T.now ? null : Number(e.target.value), playing: false })} />
      <div className="dt-strip" role="img" aria-label="Share of zones outside limits at each step">{strip.map((s, k) => <button key={k} type="button" tabIndex={-1} className={k === at ? 'is-on' : ''} style={{ opacity: k > T.now ? 0.5 : 1 }} title={`${stamp(ms(k), long)}: ${s.c} critical, ${s.w} warning, ${s.n - s.c - s.w} normal`} onClick={() => set({ i: k === T.now ? null : k, playing: false })}><i style={{ flexGrow: s.n - s.c - s.w }} /><i className="w" style={{ flexGrow: s.w }} /><i className="c" style={{ flexGrow: s.c }} /></button>)}</div>
      {kinds.length > 0 && <div className="dt-evt-key">{kinds.map((k) => <span key={k}><i className={`ev-${k}`} /> {KINDS[k]}</span>)}<span className="hint">Select a mark to go to that moment and machine</span></div>}
      <p className="dt-note">Zone colours on the model follow the chosen moment. The strip shows how many zones were normal, warning or critical at each step; the faded steps are the forecast.</p>
    </section>
  );
}
