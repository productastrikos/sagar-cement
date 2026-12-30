// The drill-down beside the Live tracking map: what one lane (a plant and a destination, or an inbound material source) looks like.
// Every figure is from the same overview the map and the trip table are drawn from, so the three cannot disagree.
import React from 'react';
import { ArrowRight, X } from 'lucide-react';
import { StatusChip } from '../components/ui';
import { STATUS, etaText, fmtDur } from './lib';

const num = (n) => n.toLocaleString('en-IN');

function Stat({ label, value, sub }) {
  return <div className="lp-stat"><span className="lp-k">{label}</span><b className="lp-v">{value}</b>{sub && <span className="lp-s">{sub}</span>}</div>;
}

export default function LanePanel({ data, laneId, truckId, onPickLane, onOpenTrip, onViewTrips, onClear }) {
  const now = data.clock.min;
  const lane = data.routes.find((r) => r.id === laneId) || null;
  const inbound = lane && lane.toKind === 'source';
  const onLane = lane ? data.trips.filter((t) => t.status !== 'closed' && t.onMap && t.lane === lane.id) : [];

  if (!lane) {
    const busiest = [...data.routes].filter((r) => r.trips24h > 0).sort((a, b) => b.trips24h - a.trips24h || b.onRoad - a.onRoad).slice(0, 6);
    return (
      <aside className="lane-panel" aria-label="Route details">
        <div className="lp-head"><div className="astk-eyebrow">Route details</div><h3 className="lp-title">Select a truck or a route</h3></div>
        <p className="faint small">Click a truck or a line on the map to see its route: recorded trips, road distance, average duration and the trucks on it now.</p>
        <div className="lp-sec">
          <div className="lp-sec-h">Busiest routes · last 24 fleet hours</div>
          {busiest.length === 0 ? <div className="faint small">No trips have left in the last 24 fleet hours.</div> : (
            <ul className="lp-lanes">{busiest.map((r) => (
              <li key={r.id}><button type="button" className="lp-lane" onClick={() => onPickLane(r.id)}>
                <span className="lp-lane-name">{r.plantName} <ArrowRight size={11} aria-hidden="true" /> {r.toName}</span>
                <span className="faint small">{r.trips24h} trip{r.trips24h === 1 ? '' : 's'} · {Math.round(r.km)} km{r.onRoad ? ` · ${r.onRoad} on the road` : ''}</span>
              </button></li>
            ))}</ul>
          )}
        </div>
      </aside>
    );
  }

  return (
    <aside className="lane-panel is-sel" aria-label={`Route details: ${lane.plantName} to ${lane.toName}`}>
      <div className="lp-head">
        <div className="astk-eyebrow">{inbound ? 'Inbound materials' : 'Outbound cement'} · selected route</div>
        <h3 className="lp-title">{inbound ? <>{lane.toName} <ArrowRight size={14} aria-hidden="true" /> {lane.plantName}</> : <>{lane.plantName} <ArrowRight size={14} aria-hidden="true" /> {lane.toName}</>}</h3>
      </div>
      <dl className="lp-od">
        <div><dt>Origin</dt><dd>{inbound ? lane.toName : lane.plantName}</dd></div>
        <div><dt>Destination</dt><dd>{inbound ? lane.plantName : lane.toName}</dd></div>
      </dl>
      <div className="lp-stats">
        <Stat label="Recorded trips" value={num(lane.trips24h)} sub={`last 24 fleet hours · ${lane.delivered24h} delivered`} />
        <Stat label="Road distance" value={`≈ ${num(Math.round(lane.km))} km`} sub="estimated, from a routing engine" />
        <Stat label="Average duration" value={fmtDur(lane.avgMin)} sub={lane.avgBasis === 'recorded' ? 'on the road, recorded trips' : 'on the road, planned (no trip yet)'} />
        <Stat label="On the road now" value={onLane.length} sub={onLane.length === 1 ? 'truck' : 'trucks'} />
      </div>
      <div className="lp-sec">
        <div className="lp-sec-h">Trucks on this route now</div>
        {onLane.length === 0 ? <div className="faint small">No truck is on this route at the moment.</div> : (
          <ul className="lp-trucks">{onLane.map((t) => (
            <li key={t.id}><button type="button" className={`lp-truck${t.id === truckId ? ' is-sel' : ''}`} onClick={() => onOpenTrip(t.id)} aria-label={`Open details of ${t.plate}`}>
              <span className="lp-truck-top"><b className="mono">{t.plate}</b><StatusChip tone={(STATUS[t.status] || STATUS.on_time).tone}>{(STATUS[t.status] || STATUS.on_time).label}</StatusChip></span>
              <span className="faint small">{t.driver.name} · {t.cargo} · {t.loadedT.toFixed(1)} t</span>
              <span className="small">{t.stage.key === 'return' ? 'Returning' : `ETA ${etaText(t, now)}`} · {t.progressPct}% of the way</span>
            </button></li>
          ))}</ul>
        )}
      </div>
      <div className="lp-actions">
        <button type="button" className="app-primary-btn btn-md" onClick={() => onViewTrips(lane.id)}>View trips</button>
        <button type="button" className="app-ghost-btn btn-md" onClick={onClear}><X size={13} aria-hidden="true" /> Clear selection</button>
      </div>
    </aside>
  );
}
