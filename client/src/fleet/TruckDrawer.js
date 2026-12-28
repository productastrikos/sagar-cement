// A truck's drawer: driver, vehicle, load, ETA and where the trip is in its
// lifecycle. Opens from a marker on the map or a row in the trip table.
import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Truck, X } from 'lucide-react';
import { useFleetPoll } from './useFleetPoll';
import { Callout, KV, Loading, LossTag, Progress, StatusChip } from '../components/ui';
import { RISK, SimChip, TripStatus, VEHICLE_STATUS, etaText, fmtDur, fmtSim } from './lib';

function useDrawerA11y(ref, onClose) {
  useEffect(() => {
    const prev = document.activeElement;
    ref.current?.querySelector('#truck-drawer-title')?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape' && !document.querySelector('.app-modal-backdrop')) { onClose(); return; }
      if (e.key !== 'Tab' || !ref.current) return;
      const f = [...ref.current.querySelectorAll('button:not(:disabled), select, [href], [tabindex]:not([tabindex="-1"])')];
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { f[f.length - 1].focus(); e.preventDefault(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { f[0].focus(); e.preventDefault(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [ref, onClose]);
}

export function StageDots({ stages, now }) {
  return (
    <ol className="stage-dots" aria-label="Trip lifecycle">
      {stages.map((s) => (
        <li key={s.key} className={`sd-${s.state}${s.delayed ? ' is-delayed' : ''}`}>
          <i aria-hidden="true" />
          <span className="sd-name">{s.label}</span>
          <span className="sd-time faint small">{s.state === 'pending' ? 'Planned ' + s.plannedMin + ' min' : s.state === 'active' ? `Now · ${fmtDur(s.durationMin)}` : fmtDur(s.durationMin)}{s.delayed ? ' · delayed' : ''}</span>
          {s.note && <span className="sd-note small is-loss">{s.note}<LossTag title="A truck waiting for a loading bay" /></span>}
          {s.startedAt != null && <span className="sd-at faint small mono">{fmtSim(s.startedAt, now)}</span>}
        </li>
      ))}
    </ol>
  );
}

export default function TruckDrawer({ tripId, onClose }) {
  const ref = useRef(null);
  const { data: t, error } = useFleetPoll(`/fleet/trips/${tripId}`, null);
  useDrawerA11y(ref, onClose);
  const now = t?.clock.min;
  const v = t?.vehicle;
  const loadPct = t ? Math.round((t.loadedT / t.ratedT) * 100) : 0;

  return createPortal(
    <>
      <div className="app-drawer-catcher" onClick={onClose} />
      <aside ref={ref} className="app-drawer" role="dialog" aria-modal="true" aria-labelledby="truck-drawer-title" tabIndex={-1}>
        <header className="app-drawer-head">
          <span className="kpi-icon tone-accent"><Truck size={16} strokeWidth={1.75} /></span>
          <div className="app-drawer-titles">
            <h2 className="app-drawer-title" id="truck-drawer-title" tabIndex={-1}>{t ? t.plate : 'Truck'}</h2>
            <div className="app-drawer-sub">{t ? `${t.id} · ${t.vehicleTypeLabel}` : 'Loading trip…'}</div>
          </div>
          <SimChip />
          <button type="button" className="icon-btn sm" aria-label="Close" onClick={onClose}><X size={15} /></button>
        </header>
        {error && !t ? (
          <div className="app-drawer-body"><Callout tone="danger" title="Could not load this trip">{error}. The trip may have been cleared by Reset demo.</Callout></div>
        ) : !t ? (
          <div className="app-drawer-body"><Loading text="Loading trip…" /></div>
        ) : (
          <div className="app-drawer-body">
            <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
              <TripStatus status={t.status} />
              <StatusChip tone={RISK[t.delayRisk].tone}>{`Delay risk ${RISK[t.delayRisk].label.toLowerCase()}`}</StatusChip>
              <StatusChip tone="neutral">{t.stage.label}{t.stage.delayed ? ' · delayed' : ''}</StatusChip>
            </div>

            <section className="td-sec">
              <h3 className="td-h">Trip</h3>
              <KV items={[
                ['Route', `${t.origin.name} → ${t.dest.name}`],
                ['Distance', `${Math.round(t.km)} km · ${Math.round(t.kmDone)} km done`],
                ['ETA', etaText(t, now)],
                ['Promised by', fmtSim(t.dueAt, now)],
                ['Traffic', t.stage.key === 'in_transit' ? `${Math.round(t.trafficFactor * 100)}% of free-flow speed` : '—'],
              ]} />
              {t.stage.idx >= 8 && t.stage.idx < 10 && <div style={{ marginTop: 8 }}><Progress pct={t.progressPct} goodUp /><div className="faint small" style={{ marginTop: 4 }}>{t.progressPct}% of the route</div></div>}
            </section>

            <section className="td-sec">
              <h3 className="td-h">Load</h3>
              <KV items={[
                [t.kind === 'inbound' ? 'Material' : 'Cement grade', `${t.cargo}${t.pack === 'Inbound' ? '' : ` · ${t.pack.toLowerCase()}`}`],
                ['Loaded', `${t.loadedT.toFixed(1)} t of ${t.targetT.toFixed(1)} t target`],
                ['Rated payload', `${t.ratedT} t (${loadPct}% used)`],
                ...(t.netT != null ? [['Net weight', `${t.netT.toFixed(2)} t (gross weighbridge)`]] : []),
                ...(t.bags != null ? [['Bags', `${t.bags.toLocaleString('en-IN')} of ${t.targetBags.toLocaleString('en-IN')} (50 kg)`]] : []),
                ...(t.orderId ? [['Dispatch order', t.orderId]] : [['Material request', t.ref]]),
              ]} />
            </section>

            <section className="td-sec">
              <h3 className="td-h">Driver</h3>
              <KV items={[
                ['Name', `${t.driverFull.name} (fictional)`],
                ['Licence', `${t.driverFull.licence} · ${t.driverFull.years} years`],
                ['Phone', t.driverFull.phone],
                ['Driven today', `${t.driverFull.hoursToday} h`],
                ['Safety score', `${t.driverFull.safetyScore} / 100`],
              ]} />
            </section>

            <section className="td-sec">
              <h3 className="td-h">Vehicle</h3>
              <KV items={[
                ['Vehicle', `${v.id} · ${v.ownership}${v.ownership === 'Contracted' ? ` · ${v.transporter}` : ''}`],
                ['Status', VEHICLE_STATUS[v.status]?.label || v.status],
                ['Odometer', `${v.odometerKm.toLocaleString('en-IN')} km`],
                ['Fuel · tyres · brakes', `${v.fuelPct}% · ${v.tyrePct}% · ${v.brakePct}%`],
                ['Breakdown risk', `${v.risk.level} (${Math.round(v.risk.p * 100)}%)`],
              ]} />
            </section>

            <section className="td-sec">
              <h3 className="td-h">Lifecycle</h3>
              <StageDots stages={t.stages} now={now} />
            </section>
            <p className="sim-note">Simulated: fictional driver, plate and phone; the route and position are not real roads or GPS.</p>
          </div>
        )}
      </aside>
    </>,
    document.body,
  );
}
