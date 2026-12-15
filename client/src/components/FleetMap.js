// Stylised fleet map (handoff 11 #1): no raster tiles, so no international
// borders or mixed-script labels; a schematic of the six plants and the
// Hyderabad HQ, positioned by latitude/longitude and themed from tokens.
import React from 'react';

const BOX = { w: 1000, h: 540, lng0: 72, lng1: 89, lat0: 13.2, lat1: 24.2 };
const px = (lat, lng) => [((lng - BOX.lng0) / (BOX.lng1 - BOX.lng0)) * BOX.w, ((BOX.lat1 - lat) / (BOX.lat1 - BOX.lat0)) * BOX.h];
// Label placement so the two Andhra/Telangana neighbours never overlap.
const LABEL = { MTP: [14, -8, 'start'], DCP: [-14, 18, 'end'], GDP: [14, 4, 'start'], JRB: [14, 4, 'start'], BYV: [14, 4, 'start'], JJP: [14, 4, 'start'] };
const STATES = [
  { name: 'MADHYA PRADESH', lat: 23.4, lng: 76.2 },
  { name: 'TELANGANA', lat: 18.6, lng: 79.4 },
  { name: 'ANDHRA PRADESH', lat: 15.2, lng: 81.2 },
  { name: 'ODISHA', lat: 21.9, lng: 85.2 },
];
const TONE = { normal: 'var(--app-success)', warning: 'var(--app-warning)', critical: 'var(--app-danger)' };

export default function FleetMap({ plants, hq, ragOf, label, onPick }) {
  const [hx, hy] = px(hq.lat, hq.lng);
  return (
    <svg className="fleet-map" viewBox={`0 0 ${BOX.w} ${BOX.h}`} preserveAspectRatio="xMidYMid meet" role="group" aria-label="Six Sagar Cements plants and the Hyderabad head office">
      <defs>
        <pattern id="fm-dots" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="9" cy="9" r="1.1" fill="var(--app-border-strong)" />
        </pattern>
        <radialGradient id="fm-glow">
          <stop offset="0%" stopColor="var(--app-accent)" stopOpacity="0.16" />
          <stop offset="100%" stopColor="var(--app-accent)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={BOX.w} height={BOX.h} fill="var(--app-surface-soft)" />
      <rect width={BOX.w} height={BOX.h} fill="url(#fm-dots)" />
      {STATES.map((s) => { const [x, y] = px(s.lat, s.lng); return <text key={s.name} x={x} y={y} className="fm-state" textAnchor="middle">{s.name}</text>; })}
      <circle cx={hx} cy={hy} r="150" fill="url(#fm-glow)" />
      {plants.map((p) => { const [x, y] = px(p.lat, p.lng); return <line key={p.id} x1={hx} y1={hy} x2={x} y2={y} className="fm-link" />; })}
      <g aria-hidden="true">
        <rect x={hx - 6} y={hy - 6} width="12" height="12" rx="3" fill="var(--app-accent)" stroke="var(--app-bg-elevated)" strokeWidth="2" />
        <text x={hx - 12} y={hy - 12} className="fm-hq" textAnchor="end">HQ Hyderabad</text>
      </g>
      {plants.map((p) => {
        const [x, y] = px(p.lat, p.lng);
        const rag = ragOf(p);
        const [dx, dy, anchor] = LABEL[p.id] || [14, 4, 'start'];
        const pick = () => onPick(p);
        return (
          <g key={p.id} className="fm-plant" role="button" tabIndex={0} aria-label={`${p.name}: ${label(p)}. Open plant`}
            onClick={pick} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pick())}>
            <circle cx={x} cy={y} r="20" fill={TONE[rag]} opacity="0.16" className={rag === 'critical' ? 'fm-pulse' : ''} />
            {p.type === 'grinding'
              ? <rect x={x - 8} y={y - 8} width="16" height="16" rx="3" transform={`rotate(45 ${x} ${y})`} fill={TONE[rag]} stroke="var(--app-bg-elevated)" strokeWidth="3" />
              : <circle cx={x} cy={y} r="9" fill={TONE[rag]} stroke="var(--app-bg-elevated)" strokeWidth="3" />}
            <text x={x + dx} y={y + dy} textAnchor={anchor} className="fm-name">{p.name}</text>
            <text x={x + dx} y={y + dy + 15} textAnchor={anchor} className="fm-sub">{label(p)}</text>
          </g>
        );
      })}
    </svg>
  );
}
