// Small helpers shared by the fleet pages. Times from the server are SIMULATED
// clock minutes; `now` is the simulated clock (data.clock.min) they are read against.
import React from 'react';
import { LossChip, StatusChip } from '../components/ui';
import './fleet.css';

export const STATUS = {
  on_time: { label: 'On time', tone: 'success' },
  at_risk: { label: 'At risk', tone: 'warning' },
  late: { label: 'Late', tone: 'danger' },
  delivered: { label: 'Delivered', tone: 'info' },
  returning: { label: 'Returning', tone: 'neutral' },
  closed: { label: 'Closed', tone: 'neutral' },
};
/** A trip's status chip, the same everywhere. A late trip is a delayed trip, which is a loss, so it carries the LOSS marker. */
export function TripStatus({ status }) {
  const st = STATUS[status] || STATUS.on_time;
  return status === 'late' ? <LossChip title="Predicted to arrive after the promised time: a delayed trip">{st.label}</LossChip> : <StatusChip tone={st.tone}>{st.label}</StatusChip>;
}
export const RISK = { low: { label: 'Low', tone: 'success' }, medium: { label: 'Medium', tone: 'warning' }, high: { label: 'High', tone: 'danger' } };
export const VEHICLE_STATUS = { on_trip: { label: 'On a trip', tone: 'info' }, idle: { label: 'Idle', tone: 'neutral' }, maintenance: { label: 'In workshop', tone: 'warning' } };

const pad = (n) => String(n).padStart(2, '0');

/** HH:mm on the simulated clock, with +1d / −1d when it is not the same simulated day as `now`. */
export function fmtSim(min, now) {
  if (min == null) return '—';
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  const d = Math.floor(min / 1440) - Math.floor(now / 1440);
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}${d > 0 ? ` +${d}d` : d < 0 ? ` −${-d}d` : ''}`;
}

export function fmtDur(min) {
  if (min == null || !Number.isFinite(min)) return '—';
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${pad(m % 60)} min`;
}

/** The "this is simulated" marker used on every fleet surface. */
export const SimChip = ({ children, className = '' }) => <span className={`sim-chip ${className}`}>{children || 'Simulated'}</span>;

export const dueText = (t, now) => `${fmtSim(t.dueAt, now)}`;

/** ETA text: arrival clock time and the ± range in minutes. */
export function etaText(t, now) {
  if (t.stage.idx >= 9) return t.arrivedAt != null ? `Arrived ${fmtSim(t.arrivedAt, now)}` : 'Arrived';
  return `${fmtSim(t.etaAt, now)} ±${Math.round((t.etaHiMin - t.etaLoMin) / 2)} min`;
}
