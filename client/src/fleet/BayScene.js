// A stylised camera view of a loading bay: a drawn scene, not video (the same
// approach as the camera tiles on Field & vision). Bulk bays show a silo spout and
// a tanker filling; packer bays show a conveyor and bags stacking on a flatbed.
import React from 'react';

const BAG_COLS = 7; const BAG_ROWS = 3;

function Wheels({ x }) {
  return <>{[x, x + 34].map((cx) => <g key={cx}><circle cx={cx} cy="104" r="7" fill="var(--app-text-faint)" /><circle cx={cx} cy="104" r="2.6" fill="var(--app-surface-soft)" /></g>)}</>;
}

function Bulk({ pct, hot, uid }) {
  const level = Math.max(0, Math.min(1, pct));
  return (
    <>
      <rect x="18" y="14" width="34" height="52" rx="5" fill="var(--app-surface-raised)" stroke="var(--app-border-strong)" />
      <path d="M18 66 L35 80 L52 66 Z" fill="var(--app-surface-raised)" stroke="var(--app-border-strong)" />
      <rect x="31" y="80" width="8" height="10" fill="var(--app-text-faint)" />
      <line x1="35" y1="90" x2="92" y2="84" stroke="var(--app-text-faint)" strokeWidth="3" strokeLinecap="round" />
      <rect x="64" y="64" width="128" height="30" rx="14" fill="var(--app-surface-raised)" stroke="var(--app-border-strong)" />
      <clipPath id={`tank-${uid}`}><rect x="66" y="66" width="124" height="26" rx="13" /></clipPath>
      <g clipPath={`url(#tank-${uid})`}><rect x="66" y={92 - 26 * level} width="124" height={26 * level} fill={hot} opacity="0.55" /></g>
      <rect x="192" y="72" width="26" height="22" rx="3" fill="var(--app-surface-raised)" stroke="var(--app-border-strong)" />
      <rect x="202" y="75" width="13" height="8" rx="1.5" fill="var(--app-bg)" opacity="0.7" />
      <rect x="58" y="94" width="164" height="5" rx="2" fill="var(--app-text-faint)" opacity="0.55" />
      <Wheels x={84} /><Wheels x={168} />
    </>
  );
}

function Bag({ pct, hot }) {
  const total = BAG_COLS * BAG_ROWS;
  const n = Math.round(Math.max(0, Math.min(1, pct)) * total);
  return (
    <>
      <rect x="14" y="30" width="46" height="50" rx="5" fill="var(--app-surface-raised)" stroke="var(--app-border-strong)" />
      <rect x="22" y="38" width="30" height="10" rx="2" fill="var(--app-bg)" opacity="0.6" />
      <rect x="60" y="78" width="46" height="6" rx="3" fill="var(--app-text-faint)" opacity="0.7" />
      <rect x="78" y="94" width="144" height="6" rx="2" fill="var(--app-text-faint)" opacity="0.55" />
      <rect x="82" y="86" width="136" height="8" rx="2" fill="var(--app-surface-raised)" stroke="var(--app-border-strong)" />
      {Array.from({ length: total }, (_, i) => {
        const r = Math.floor(i / BAG_COLS); const c = i % BAG_COLS;
        return <rect key={i} x={86 + c * 19} y={78 - r * 11} width="17" height="9" rx="2.5" fill={i < n ? hot : 'none'} stroke={i < n ? 'none' : 'var(--app-border)'} strokeDasharray={i < n ? undefined : '2 3'} opacity={i < n ? 0.75 : 0.9} />;
      })}
      <rect x="222" y="72" width="0" height="0" />
      <Wheels x={96} /><Wheels x={176} />
    </>
  );
}

export default function BayScene({ kind, trip, pct }) {
  const uid = React.useId().replace(/:/g, '');
  const hot = trip?.delayed ? 'var(--app-warning)' : 'var(--app-accent)';
  return (
    <svg viewBox="0 0 240 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="240" height="170" fill="var(--app-surface-soft)" />
      <rect y="98" width="240" height="72" fill="var(--app-surface-raised)" />
      {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={10 + i * 40} y="108" width="22" height="2" fill="var(--app-border-strong)" />)}
      {trip ? (kind === 'bulk' ? <Bulk pct={pct} hot={hot} uid={uid} /> : <Bag pct={pct} hot={hot} />)
        : <>
          <rect x="40" y="62" width="160" height="34" rx="6" fill="none" stroke="var(--app-border-strong)" strokeDasharray="5 5" />
          <text x="120" y="83" textAnchor="middle" className="sld-faint">{kind === 'bulk' ? 'Bulk bay · no truck' : 'Packer bay · no truck'}</text>
        </>}
    </svg>
  );
}
