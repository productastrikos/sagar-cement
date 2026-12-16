// Shared building blocks for the smart-factory pages (command centre, twin,
// facility & utilities, yard, security, workspace).
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CheckCircle2, Info, XOctagon } from 'lucide-react';
import { FilterBar, PlantSelect, StatusChip } from './ui';
import { TrendChart, fmtNum } from './charts';

export const STATE_TONE = {
  normal: 'success', running: 'success', online: 'success', ready: 'success', loaded: 'success', loading: 'success', auto: 'success',
  warning: 'warning', degraded: 'warning', 'full load': 'warning', standby: 'neutral', idle: 'neutral', calibration: 'warning', 'short-cycling': 'warning', acknowledged: 'info', closed: 'neutral',
  alarm: 'danger', critical: 'danger', tripped: 'danger', offline: 'danger', 'failed test': 'danger', open: 'danger',
};
export const StateChip = ({ s }) => <StatusChip tone={STATE_TONE[s] || 'neutral'}>{s}</StatusChip>;

/** Plant filter for single-plant pages (a site view needs one plant). */
export function PlantBar({ plant, setPlant, only, children }) {
  return (
    <FilterBar>
      <PlantSelect value={plant} onChange={setPlant} includeAll={false} only={only} />
      {children}
    </FilterBar>
  );
}

/** Honest data note: every smart-factory number is simulated from a typical layout. */
export function SimNote({ text }) {
  return <p className="sim-note"><Info size={12} /> Simulated for the proof of concept. {text}</p>;
}

const ALARM_ICON = { critical: XOctagon, warning: AlertTriangle };
export function AlarmList({ alarms, empty = 'No active alarms. Every monitored point is inside its band.', limit, routeFor }) {
  const navigate = useNavigate();
  const items = limit ? alarms.slice(0, limit) : alarms;
  if (!items.length) return <div className="alarm-empty"><CheckCircle2 size={14} /> {empty}</div>;
  return (
    <ul className="alarm-list">
      {items.map((a, i) => {
        const I = ALARM_ICON[a.sev] || AlertTriangle;
        const route = routeFor ? routeFor(a) : null;
        return (
          <li key={`${a.text}-${i}`} className={`alarm-row sev-${a.sev}`}>
            <I size={14} />
            <span className="grow">{a.text}</span>
            {route && <button type="button" className="icon-btn sm" aria-label="Open" onClick={() => navigate(route)}><ArrowRight size={13} /></button>}
          </li>
        );
      })}
    </ul>
  );
}

/** Simple data table. cols: [{h, k, num, render}] */
export function Table({ cols, rows, compact = true, rowKey = 'id', onRow, rowClass }) {
  return (
    <div className="table-wrap">
      <table className={`app-table ${compact ? 'compact' : ''}`}>
        <thead><tr>{cols.map((c) => <th key={c.h} className={c.num ? 'numeric' : ''}>{c.h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r[rowKey] ?? i} className={`${onRow ? 'is-clickable' : ''} ${rowClass ? rowClass(r) : ''}`} onClick={onRow ? () => onRow(r) : undefined}>
              {cols.map((c) => <td key={c.h} className={c.num ? 'numeric' : ''}>{c.render ? c.render(r) : r[c.k] ?? '—'}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Horizontal level bar with a label (tanks, silos, stock cover). */
export function LevelBar({ pct, tone }) {
  const p = Math.max(0, Math.min(100, pct || 0));
  return <div className="level-bar" role="img" aria-label={`${Math.round(p)}%`}><div className={`level-fill tone-${tone || 'accent'}`} style={{ width: `${p}%` }} /></div>;
}

/** A KPI trend from the drawer engine, shown inline on a page. */
export function KpiTrend({ series, label, unit, dp = 1, t, height = 200 }) {
  if (!series) return null;
  return <TrendChart s={series} showF showC={false} fmt={fmtNum(dp)} label={`${label}${unit ? ` (${unit})` : ''}`} yLabel={`${label}${unit ? ` (${unit})` : ''}`} t={t} height={height} />;
}

/** Domain tile used by the command centre and the utilities hub. */
export function DomainTile({ title, rag, cards, footer, onOpen, icon: Icon }) {
  return (
    <button type="button" className={`domain-tile rag-${rag}`} onClick={onOpen}>
      <div className="domain-top">
        {Icon && <span className="domain-icon"><Icon size={15} /></span>}
        <span className="domain-title">{title}</span>
        <span className={`kpi-rag-dot rag-${rag}`} aria-label={rag} />
      </div>
      <div className="domain-kpis">
        {(cards || []).map((c) => (
          <div key={c.id} className="domain-kpi">
            <span className="dk-label">{c.label}</span>
            <span className={`dk-value rag-text-${c.rag}`}>{c.value}<small>{c.unit ? ` ${c.unit}` : ''}</small></span>
          </div>
        ))}
      </div>
      {footer && <div className="domain-foot">{footer}</div>}
    </button>
  );
}
