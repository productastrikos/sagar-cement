// 2D plan of the plant twin: the same zones as the 3D view, drawn top-down as
// an SVG. Used as the twin's accessible/no-WebGL fallback and as the command
// centre's mini map. Colours are tokens only.
import React from 'react';
import './twin.css'; // also used by the command centre's mini map, so the plan styles travel with the component

export const RAG_VAR = { normal: 'var(--app-success)', warning: 'var(--app-warning)', critical: 'var(--app-danger)' };
const BOUNDS = { x0: -280, x1: 260, z0: -160, z1: 175 };

export default function TwinPlan({ zones, flow = [], overlay = 'health', selected, onSelect, compact }) {
  const byZ = Object.fromEntries(zones.map((z) => [z.id, z]));
  const W = BOUNDS.x1 - BOUNDS.x0; const H = BOUNDS.z1 - BOUNDS.z0;
  return (
    <svg className="twin-plan" viewBox={`${BOUNDS.x0} ${BOUNDS.z0} ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="group" aria-label="Plant plan view">
      <defs>
        <marker id="tp-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--app-teal)" /></marker>
        <pattern id="tp-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M 20 0 L 0 0 0 20" fill="none" stroke="var(--app-border)" strokeWidth="0.5" /></pattern>
      </defs>
      <rect x={BOUNDS.x0} y={BOUNDS.z0} width={W} height={H} fill="url(#tp-grid)" />
      {/* Plant roads */}
      <path d={`M ${BOUNDS.x0 + 10} 10 H ${BOUNDS.x1 - 10} M 150 10 V ${BOUNDS.z1 - 10} M -60 10 V 100`} stroke="var(--app-border-strong)" strokeWidth="6" strokeLinecap="round" fill="none" opacity="0.5" />
      {/* Material flow */}
      {flow.filter((f) => byZ[f.from] && byZ[f.to]).map((f) => {
        const a = byZ[f.from]; const b = byZ[f.to];
        return <line key={`${f.from}-${f.to}`} className="tp-flow" x1={a.x} y1={a.z} x2={b.x} y2={b.z} stroke={f.state === 'normal' ? 'var(--app-teal)' : RAG_VAR[f.state]} strokeWidth="1.6" strokeDasharray="5 4" markerEnd="url(#tp-arrow)" opacity="0.8"><title>{f.material}</title></line>;
      })}
      {zones.map((z) => {
        const o = z.overlays?.[overlay];
        const rag = o?.rag;
        const fill = rag ? RAG_VAR[rag] : 'var(--app-text-faint)';
        const on = selected === z.id;
        const sel = () => onSelect && onSelect(z.id);
        return (
          <g key={z.id} className={`tp-zone ${on ? 'is-on' : ''}`} role="button" tabIndex={onSelect ? 0 : -1} aria-label={`${z.name}${rag ? `, ${rag}` : ', no data for this overlay'}`}
            onClick={sel} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), sel())}>
            {z.kind === 'silo' || z.kind === 'pond'
              ? <ellipse cx={z.x} cy={z.z} rx={z.w / 2} ry={z.d / 2} fill={fill} fillOpacity={rag ? 0.32 : 0.12} stroke={on ? 'var(--app-accent)' : fill} strokeWidth={on ? 2.5 : 1} />
              : <rect x={z.x - z.w / 2} y={z.z - z.d / 2} width={z.w} height={Math.max(z.d, 6)} rx="3" fill={fill} fillOpacity={rag ? 0.32 : 0.12} stroke={on ? 'var(--app-accent)' : fill} strokeWidth={on ? 2.5 : 1} />}
            {z.advisories?.length > 0 && <circle cx={z.x + z.w / 2 - 2} cy={z.z - z.d / 2 - 2} r="4.5" fill="var(--app-advisory)" stroke="var(--app-bg-elevated)" strokeWidth="1.5" />}
            {!compact && <text x={z.x} y={z.z + z.d / 2 + 10} textAnchor="middle" className="tp-label">{z.name.split(' (')[0].split(' & ')[0]}</text>}
          </g>
        );
      })}
    </svg>
  );
}
