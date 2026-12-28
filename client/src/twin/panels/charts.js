// Small SVG charts for the twin's panels. Colours are design tokens read as CSS
// variables, so both themes work without passing colours around.
import React, { useEffect, useId, useRef, useState } from 'react';
import { clamp, num } from '../model/signals';
import { at } from '../model/deep';

export const TONE = { accent: 'var(--app-accent)', danger: 'var(--app-danger)', warning: 'var(--app-warning)', success: 'var(--app-success)', info: 'var(--app-info)', teal: 'var(--app-teal)', violet: 'var(--app-violet)', faint: 'var(--app-text-faint)', muted: 'var(--app-text-muted)', text: 'var(--app-text)' };
export const RAG_VAR = { normal: TONE.success, warning: TONE.warning, critical: TONE.danger };

export function useWidth(start = 320) {
  const ref = useRef(null); const [w, setW] = useState(start);
  useEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const read = () => setW((p) => { const n = Math.round(el.clientWidth); return n && n !== p ? n : p; });
    read(); const ro = new ResizeObserver(read); ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, w];
}
function niceTicks(lo, hi, n = 4) {
  const span = hi - lo || 1; const raw = span / n; const mag = 10 ** Math.floor(Math.log10(raw)); const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n + 0.5) || raw;
  const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toFixed(8)); return out;
}

/**
 * Line chart. series: [{ name, tone, pts:[[x,y]], dash, band:[[x,lo,hi]], faint }]; x: { label, unit, min, max, ticks, fmt, zones:[[f0,f1,label]] };
 * refs: [{ y, tone, label }]; marks: [{ x, tone, label }]. The pointer moves a cursor; onCursor gets x (or null), onPick gets x on press and drag.
 */
export function Lines({ series, x, unit = '', dp = 1, height = 150, refs = [], marks = [], cursor, onCursor, onPick, yPad = 0.08, legend = true, label, compact }) {
  const [box, W] = useWidth(); const [hov, setHov] = useState(null); const id = useId();
  const m = compact ? { l: 6, r: 6, t: 8, b: 16 } : { l: 40, r: 10, t: 10, b: 24 }; const x0 = x.min ?? 0; const x1 = x.max; const iw = Math.max(10, W - m.l - m.r); const ih = height - m.t - m.b;
  const ys = series.flatMap((s) => [...s.pts.map((p) => p[1]), ...(s.band || []).flatMap((b) => [b[1], b[2]])]).filter(Number.isFinite); const lo0 = Math.min(...ys); const hi0 = Math.max(...ys); const span0 = hi0 - lo0 || Math.abs(hi0) * 0.1 || 1;
  const near = refs.map((r) => r.y).filter((y) => y > lo0 - span0 * 0.8 && y < hi0 + span0 * 0.8); let lo = Math.min(lo0, ...near); let hi = Math.max(hi0, ...near); const pad = (hi - lo || 1) * yPad; lo -= pad; hi += pad; if (lo0 >= 0 && lo < 0) lo = 0;
  const X = (v) => m.l + ((v - x0) / (x1 - x0 || 1)) * iw; const Y = (v) => m.t + (1 - (v - lo) / (hi - lo || 1)) * ih; const path = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('');
  const fx = x.fmt || x.show || ((v) => `${num(v, x1 - x0 < 12 ? 1 : 0)}${x.unit ? ` ${x.unit}` : ''}`); const cur = hov ?? cursor; const main = series.filter((s) => !s.faint);
  const toX = (e) => { const b = e.currentTarget.getBoundingClientRect(); return clamp(x0 + ((e.clientX - b.left - m.l) / iw) * (x1 - x0), x0, x1); };
  const move = (e) => { const v = toX(e); if (e.buttons && onPick) onPick(v); const s = x.int ? Math.round(v) : v; setHov(s); onCursor?.(s); }; const leave = () => { setHov(null); onCursor?.(null); };
  const xt = (x.ticks || niceTicks(x0, x1, W < 260 ? 3 : 5)).filter((v) => v >= x0 && v <= x1 + 1e-6);
  return (
    <div className="dt-chart" ref={box}>
      {legend && series.length > 1 && <div className="dt-legend">{main.map((s) => <span key={s.name}><i style={{ background: TONE[s.tone], opacity: s.dash ? 0.6 : 1 }} />{s.name}{cur != null && s.pts.length > 1 && <b>{num(at(s.pts, cur), dp)}</b>}</span>)}</div>}
      <svg width={W} height={height} role="img" aria-label={label || `${main.map((s) => s.name).join(', ')} against ${x.label}`} onPointerMove={move} onPointerLeave={leave} onPointerDown={(e) => { if (onPick) { e.currentTarget.setPointerCapture(e.pointerId); onPick(toX(e)); } }} style={{ cursor: onPick ? 'ew-resize' : 'crosshair', touchAction: onPick ? 'none' : 'auto' }}>
        <defs><clipPath id={id}><rect x={m.l} y={m.t} width={iw} height={ih} /></clipPath></defs>
        {(x.zones || []).map(([a, b, t], i) => <g key={t}><rect x={X(x0 + a * (x1 - x0))} width={Math.max(0, (b - a) * iw)} y={m.t} height={ih} className={`dt-zone ${i % 2 ? 'odd' : ''}`} />{(b - a) * iw > t.length * 5 && <text x={X(x0 + ((a + b) / 2) * (x1 - x0))} y={m.t + 9} className="dt-zt">{t}</text>}</g>)}
        {!compact && niceTicks(lo, hi, 3).map((v) => <g key={v}><line x1={m.l} x2={W - m.r} y1={Y(v)} y2={Y(v)} className="dt-gl" /><text x={m.l - 5} y={Y(v) + 3} className="dt-ax end">{num(v, hi - lo < 2 ? 2 : hi - lo < 12 ? 1 : 0)}</text></g>)}
        {xt.map((v) => <text key={v} x={X(v)} y={height - (compact ? 4 : 9)} className={`dt-ax ${X(v) < m.l + 14 ? '' : X(v) > W - m.r - 18 ? 'end' : 'mid'}`}>{(x.tick || x.fmt || ((q) => num(q, x1 - x0 < 8 && !Number.isInteger(q) ? 1 : 0)))(v)}</text>)}
        <g clipPath={`url(#${id})`}>
          {series.map((s) => s.band && <path key={`${s.name}b`} d={`${path(s.band.map((b) => [b[0], b[2]]))}${path([...s.band].reverse().map((b) => [b[0], b[1]])).replace('M', 'L')}Z`} fill={TONE[s.tone]} opacity="0.16" />)}
          {refs.map((r) => <line key={`${r.label}${r.y}`} x1={m.l} x2={W - m.r} y1={Y(r.y)} y2={Y(r.y)} stroke={TONE[r.tone] || TONE.faint} strokeDasharray="4 4" strokeWidth="1" opacity="0.8" />)}
          {series.map((s) => <path key={s.name} d={path(s.pts)} fill="none" stroke={TONE[s.tone]} strokeWidth={s.faint ? 1.2 : 2} strokeDasharray={s.dash ? '5 4' : undefined} strokeLinejoin="round" opacity={s.faint ? 0.6 : 1} />)}
        </g>
        {refs.map((r) => r.label && Y(r.y) > m.t && Y(r.y) < m.t + ih && <text key={`t${r.label}${r.y}`} x={W - m.r - 2} y={Y(r.y) - 3} className="dt-ax end" style={{ fill: TONE[r.tone] }}>{r.label}</text>)}
        {marks.map((k, i) => <g key={i}><line x1={X(k.x)} x2={X(k.x)} y1={m.t} y2={m.t + ih} stroke={TONE[k.tone] || TONE.muted} strokeWidth="1.2" strokeDasharray={k.dash ? '2 3' : undefined} />{k.label && <text x={X(k.x) + (X(k.x) > W * 0.8 ? -4 : 4)} y={m.t + 9} className={`dt-ax ${X(k.x) > W * 0.8 ? 'end' : ''}`} style={{ fill: TONE[k.tone] }}>{k.label}</text>}</g>)}
        {cur != null && cur >= x0 && cur <= x1 && <g pointerEvents="none"><line x1={X(cur)} x2={X(cur)} y1={m.t} y2={m.t + ih} className="dt-cur" />{main.map((s) => s.pts.length > 1 && <circle key={s.name} cx={X(cur)} cy={Y(at(s.pts, cur))} r="3.2" fill={TONE[s.tone]} className="dt-dot" />)}</g>}
      </svg>
      {!compact && <div className="dt-xl"><span>{x.label}{x.unit ? ` (${x.unit})` : ''}</span><b>{cur != null ? `${fx(cur)}${series.length === 1 && series[0].pts.length > 1 ? ` · ${num(at(series[0].pts, cur), dp)} ${unit}` : ''}` : unit && `in ${unit}`}</b></div>}
    </div>
  );
}

/** Tiny trend with its normal band shaded. */
export function Mini({ pts, lo, hi, rag, w = 84, h = 24 }) {
  if (!pts?.length) return <span className="dt-mini" style={{ width: w }} />;
  const a = Math.min(...pts, ...(lo != null ? [lo] : [])); const b = Math.max(...pts, ...(hi != null ? [hi] : [])); const near = (v) => v != null && v >= Math.min(...pts) - (b - a) && v <= Math.max(...pts) + (b - a); const s = b - a || 1; const Y = (v) => 2 + (1 - (v - a) / s) * (h - 4);
  return <svg className="dt-mini" width={w} height={h} aria-hidden="true">{near(lo) && near(hi) && <rect x="0" width={w} y={Y(hi)} height={Math.max(1, Y(lo) - Y(hi))} fill="var(--app-success-bg)" />}<path d={pts.map((v, i) => `${i ? 'L' : 'M'}${((i / (pts.length - 1)) * (w - 4) + 1).toFixed(1)} ${Y(v).toFixed(1)}`).join('')} fill="none" stroke={RAG_VAR[rag] || TONE.accent} strokeWidth="1.5" /><circle cx={w - 3} cy={Y(pts[pts.length - 1])} r="2" fill={RAG_VAR[rag] || TONE.accent} /></svg>;
}

/** Position of a value inside its limits. */
export function RangeBar({ s }) {
  if (s.v == null || (s.lo == null && s.hi == null)) return null;
  const lo = s.lo ?? Math.min(0, s.v); const hi = s.hi ?? Math.max(s.v, (s.lo ?? 0) * 1.4 || s.v * 1.3); const pad = (hi - lo || 1) * 0.35; const a = lo - pad; const b = hi + pad; const p = (v) => clamp(((v - a) / (b - a)) * 100, 1, 99);
  return <div className="dt-range" aria-hidden="true"><div className="ok" style={{ left: `${s.lo == null ? 0 : p(lo)}%`, right: `${s.hi == null ? 0 : 100 - p(hi)}%` }} /><i style={{ left: `${p(s.v)}%`, background: RAG_VAR[s.rag] }} />{s.lo != null && <span style={{ left: `${p(lo)}%` }}>{num(s.lo, s.dp)}</span>}{s.hi != null && <span style={{ left: `${p(hi)}%` }}>{num(s.hi, s.dp)}</span>}</div>;
}
