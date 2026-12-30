// The Live tracking map. A road-network map (MapLibre, loaded on demand) shows estimated road routes and simulated trucks on them. If WebGL,
// the map library, the style or the tiles are not available it falls back to the schematic SVG of the same routes and trucks, with no error shown.
// Nothing here is real: trucks are simulated and the routes are estimates from a routing engine. There is no GPS feed.
import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { get } from '../lib/api';
import { STATUS } from './lib';

const RoadMap = React.lazy(() => import('./RoadMap'));

/** The road geometry for every lane: static, so fetched once for the whole session. */
let geomPromise = null;
function loadGeometry() {
  if (!geomPromise) geomPromise = get('/fleet/routes').catch((e) => { geomPromise = null; throw e; });
  return geomPromise;
}
function useRoadGeometry() {
  const [state, setState] = useState({ geom: null, failed: false });
  useEffect(() => { let live = true; loadGeometry().then((g) => { if (live) setState({ geom: g, failed: false }); }).catch(() => { if (live) setState({ geom: null, failed: true }); }); return () => { live = false; }; }, []);
  return state;
}

/** Catches the map chunk failing to load or the map crashing, and hands over to the schematic. */
class Guard extends React.Component {
  constructor(p) { super(p); this.state = { bad: false }; }
  static getDerivedStateFromError() { return { bad: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.bad ? null : this.props.children; }
}

// Tiles off the air, or no WebGL: the same routes and trucks on a plain projected canvas.
function Schematic({ data, geom, laneId, truckId, onPickTruck, onPickLane }) {
  const W = 760; const H = 520;
  const lat0 = 12; const lat1 = 24; const lng0 = 72.5; const lng1 = 87.5;
  const X = (lng) => ((lng - lng0) / (lng1 - lng0)) * W;
  const Y = (lat) => H - ((lat - lat0) / (lat1 - lat0)) * H;
  const pts = (arr) => arr.map(([la, lo]) => `${X(lo).toFixed(1)},${Y(la).toFixed(1)}`).join(' ');
  const shown = new Map(data.routes.filter((r) => r.trips24h > 0).map((r) => [r.id, r]));
  const lanes = (geom ? geom.routes : []).filter((r) => shown.has(r.id));
  const road = data.trips.filter((t) => t.status !== 'closed' && t.onMap);
  return (
    <svg className="tm-schematic" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Schematic map of simulated truck routes (basemap unavailable)">
      <rect width={W} height={H} className="tm-sch-bg" />
      {lanes.map((r) => <polyline key={r.id} points={pts(r.pts)} className={`tm-sch-route${r.id === laneId ? ' is-sel' : ''}`} style={r.id === laneId ? undefined : { strokeWidth: 1.5 + Math.min(shown.get(r.id).trips24h, 8) * 0.55 }} onClick={() => onPickLane(r.id)} />)}
      {data.destinations.map((d) => <g key={d.id}><circle cx={X(d.lng)} cy={Y(d.lat)} r="3.5" className="tm-sch-city" /><text x={X(d.lng) + 6} y={Y(d.lat) + 3} className="tm-sch-label">{d.name}</text></g>)}
      {data.plants.map((p) => <g key={p.id}><rect x={X(p.lng) - 6} y={Y(p.lat) - 6} width="12" height="12" rx="2" className="tm-sch-plant" /><text x={X(p.lng) + 9} y={Y(p.lat) - 6} className="tm-sch-plant-label">{p.name}</text></g>)}
      {road.map((t) => (
        <g key={t.id} className={`tm-sch-truck s-${t.status}${t.id === truckId ? ' is-sel' : ''}`} role="button" tabIndex={0} aria-label={`${t.plate} to ${t.dest.name}, ${STATUS[t.status]?.label || t.status}. Show its route`}
          onClick={() => onPickTruck(t.id, t.lane)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPickTruck(t.id, t.lane); } }}>
          <circle cx={X(t.position.lng)} cy={Y(t.position.lat)} r="8" />
        </g>
      ))}
    </svg>
  );
}

export default function TruckMap({ data, laneId, truckId, onPickTruck, onPickLane }) {
  const { geom, failed: noGeom } = useRoadGeometry();
  const [failed, setFailed] = useState(false);
  const fail = useMemo(() => () => setFailed(true), []);
  if (failed || noGeom) return <Schematic data={data} geom={geom} laneId={laneId} truckId={truckId} onPickTruck={onPickTruck} onPickLane={onPickLane} />;
  if (!geom) return <div className="app-skeleton" style={{ height: '100%', borderRadius: 12 }} />;
  return (
    <Guard onFail={fail}>
      <Suspense fallback={<div className="app-skeleton" style={{ height: '100%', borderRadius: 12 }} />}>
        <RoadMap data={data} geom={geom} laneId={laneId} truckId={truckId} onPickTruck={onPickTruck} onPickLane={onPickLane} onFail={fail} />
      </Suspense>
    </Guard>
  );
}
