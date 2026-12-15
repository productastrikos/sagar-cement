// Predictive-maintenance views: the top-risk assets table (plant command centre)
// and the "AI at work here" block for a selected twin zone. Simulated figures;
// breakdown costs are estimates.
import React from 'react';
import { Activity } from 'lucide-react';
import { StatusChip } from './ui';
import { Table } from './factory';

export const daysText = (a) => (a.beyondYear ? 'over a year' : `${a.daysToFailure} days (${a.daysLow}–${a.daysHigh})`);

/** Vibration trend over the last 14 days, as a tiny line. */
export function Spark({ values, label }) {
  const w = 84; const h = 22;
  const lo = Math.min(...values); const hi = Math.max(...values, lo + 0.2);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - 2 - ((v - lo) / (hi - lo)) * (h - 4)}`).join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} style={{ color: 'var(--app-accent)', flex: 'none' }}>
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** Top assets by risk for a plant. */
export function AssetTable({ assets, onRow }) {
  if (!assets?.length) return <div className="alarm-empty">No monitored assets for this plant.</div>;
  return (
    <Table rowKey="id" onRow={onRow}
      cols={[
        { h: 'Asset', render: (a) => <>{a.name}{a.plannedStop && <> <StatusChip tone="success">Stop booked</StatusChip></>}</> },
        { h: 'Health', num: true, render: (a) => a.health },
        { h: 'Vibration', num: true, render: (a) => `${a.vibMmS} mm/s` },
        { h: 'Days to likely failure', render: (a) => daysText(a) },
        { h: 'Risk', render: (a) => <StatusChip tone={a.riskTone}>{a.risk}</StatusChip> },
      ]}
      rows={assets} />
  );
}

/** What the predictive-maintenance model says about the assets in a twin zone. */
export function AssetAI({ assets }) {
  if (!assets?.length) return null;
  return (
    <div>
      <div className="adv-why"><Activity size={11} aria-hidden="true" /> AI at work here · predictive maintenance</div>
      <ul className="stack" style={{ gap: 8, listStyle: 'none', padding: 0, margin: 0 }}>
        {assets.map((a) => (
          <li key={a.id} className="adv-proof">
            <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
              <b>{a.name}</b><StatusChip tone={a.riskTone}>{a.risk}</StatusChip>
            </div>
            <div className="row" style={{ gap: 10, margin: '4px 0' }}>
              <Spark values={a.vibTrend} label={`${a.name} vibration, last 14 days`} />
              <span className="small">Health {a.health} · {a.vibMmS} mm/s · {a.bearingC} °C bearing</span>
            </div>
            <div className="small"><b>Likely failure in {daysText(a)}</b></div>
            <div className="faint small">Unplanned breakdown ≈ ₹{a.unplannedLakh} lakh vs planned stop ≈ ₹{a.plannedLakh} lakh (simulated / estimated)</div>
          </li>
        ))}
      </ul>
      <div className="faint small" style={{ marginTop: 4 }}>S!aP predictive-maintenance model · a person decides; nothing writes back to the DCS.</div>
    </div>
  );
}
