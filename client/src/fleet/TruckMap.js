// The live map: simulated routes and moving trucks, on the same Leaflet setup as
// the Multisite overview (same basemap, region bounds, zoom limits and English-only
// labels). If the tiles cannot be fetched it falls back to a schematic SVG of the
// same routes and trucks. This is the only map in the app with moving trucks.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { AttributionControl, MapContainer, Marker, Polyline, ZoomControl } from 'react-leaflet';
import { Basemap, MapBehaviour, REGION, CITIES, STATES } from '../components/FleetMapGeo';
import { useTheme } from '../lib/theme';
import { RIVERS, STATE_BORDERS } from '../data/regionLines';
import { STATUS } from './lib';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
const ll = (o) => [o.lat, o.lng];
const textIcon = (cls, html) => L.divIcon({ className: cls, html, iconSize: [0, 0], iconAnchor: [0, 0] });
const TRUCK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 6h11v9H2zM13 9h4.5L21 12.5V15h-8z"/><circle cx="6.5" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg>';
// Markers: the trucks the server marks `onMap` (gate-out until back). Trucks still at a plant (waiting, gate, weighbridge, loading) are counted on the plant label instead.
const onRoad = (t) => t.onMap;

function truckIcon(status, selected) {
  return L.divIcon({ className: `tm-truck s-${status}${selected ? ' is-sel' : ''}`, iconSize: [26, 26], iconAnchor: [13, 13], html: `<i>${TRUCK_SVG}</i>` });
}
// Label side and nudge per plant, as on the Multisite overview, so Mattampally and Dachepalli (15 px apart) do not cover each other.
const PLACE = { MTP: ['r', 0, -10], DCP: ['l', 0, 12], GDP: ['r', 0, 0], JRB: ['r', 0, 0], BYV: ['t', 0, 0], JJP: ['r', 0, 0] };
function plantIcon(p, sub) {
  const [side, dx, dy] = PLACE[p.id] || ['r', 0, 0];
  return L.divIcon({
    className: `fmg-plant tone-normal ${p.type === 'grinding' ? 'is-grinding' : 'is-integrated'}`, iconSize: [28, 28], iconAnchor: [14, 14],
    html: `<i class="fmg-halo"></i><i class="fmg-pin"></i><span class="fmg-lbl side-${side}" style="--dx:${dx}px;--dy:${dy}px"><b>${esc(p.name)}</b><em>${esc(sub)}</em></span>`,
  });
}

function TruckMarker({ t, selected, onPick }) {
  const ref = useRef(null);
  const icon = useMemo(() => truckIcon(t.status, selected), [t.status, selected]);
  const label = `${t.plate}, ${t.cargo} to ${t.dest.name}, ${STATUS[t.status]?.label || t.status}. Open details`;
  useEffect(() => { ref.current?.getElement()?.setAttribute('aria-label', label); }, [icon, label]);
  const handlers = useMemo(() => ({
    click: () => onPick(t.id),
    keydown: (e) => { const k = e.originalEvent; if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); onPick(t.id); } },
  }), [t.id, onPick]);
  return <Marker ref={ref} position={ll(t.position)} icon={icon} keyboard eventHandlers={handlers} zIndexOffset={selected ? 900 : t.status === 'late' ? 600 : t.status === 'at_risk' ? 500 : 400} />;
}

// Tiles off the air: the same routes and trucks on a plain projected canvas.
function Schematic({ data, selectedId, onPick, roadTrips, routeIds }) {
  const W = 760; const H = 520;
  const lat0 = 12; const lat1 = 24; const lng0 = 72.5; const lng1 = 87.5;
  const X = (lng) => ((lng - lng0) / (lng1 - lng0)) * W;
  const Y = (lat) => H - ((lat - lat0) / (lat1 - lat0)) * H;
  const pts = (arr) => arr.map(([la, lo]) => `${X(lo).toFixed(1)},${Y(la).toFixed(1)}`).join(' ');
  return (
    <svg className="tm-schematic" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Schematic map of simulated truck routes (basemap unavailable)">
      <rect width={W} height={H} className="tm-sch-bg" />
      {data.routes.filter((r) => routeIds.has(r.id)).map((r) => <polyline key={r.id} points={pts(r.pts)} className="tm-sch-route" />)}
      {data.destinations.map((d) => <g key={d.id}><circle cx={X(d.lng)} cy={Y(d.lat)} r="3.5" className="tm-sch-city" /><text x={X(d.lng) + 6} y={Y(d.lat) + 3} className="tm-sch-label">{d.name}</text></g>)}
      {data.plants.map((p) => <g key={p.id}><rect x={X(p.lng) - 6} y={Y(p.lat) - 6} width="12" height="12" rx="2" className="tm-sch-plant" /><text x={X(p.lng) + 9} y={Y(p.lat) - 6} className="tm-sch-plant-label">{p.name}</text></g>)}
      {roadTrips.map((t) => (
        <g key={t.id} className={`tm-sch-truck s-${t.status}${t.id === selectedId ? ' is-sel' : ''}`} role="button" tabIndex={0} aria-label={`${t.plate} to ${t.dest.name}. Open details`}
          onClick={() => onPick(t.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(t.id); } }}>
          <circle cx={X(t.position.lng)} cy={Y(t.position.lat)} r="8" />
        </g>
      ))}
    </svg>
  );
}

export default function TruckMap({ data, selectedId, onPick }) {
  const theme = useTheme();
  const [failed, setFailed] = useState(false);
  const fail = useMemo(() => () => setFailed(true), []);
  const trips = useMemo(() => data.trips.filter((t) => t.status !== 'closed'), [data.trips]);
  const roadTrips = useMemo(() => trips.filter(onRoad), [trips]);
  const atPlant = data.atPlantByPlant || {}; // counted by the server with the same rule as the footnote
  const routeIds = useMemo(() => new Set(roadTrips.map((t) => t.routeId)), [roadTrips]);
  const selected = trips.find((t) => t.id === selectedId);
  const bounds = useMemo(() => L.latLngBounds([...data.plants.map(ll), ...data.destinations.map(ll)]), [data.plants, data.destinations]);
  const fit = useMemo(() => {
    const wide = typeof window === 'undefined' || window.innerWidth > 768;
    return { paddingTopLeft: [wide ? 30 : 10, 40], paddingBottomRight: [wide ? 40 : 10, 30], maxZoom: 7 };
  }, []);
  const destNames = useMemo(() => new Set(data.destinations.map((d) => d.name)), [data.destinations]);

  if (failed) return <Schematic data={data} selectedId={selectedId} onPick={onPick} roadTrips={roadTrips} routeIds={routeIds} />;

  return (
    <div className="fleet-geo tm-geo" role="group" aria-label="Simulated trucks on their routes between the six plants and twelve destination cities">
      <MapContainer bounds={bounds} boundsOptions={fit} minZoom={5} maxZoom={8} maxBounds={REGION} maxBoundsViscosity={1}
        zoomSnap={0.5} zoomDelta={0.5} scrollWheelZoom={false} zoomControl={false} attributionControl={false}>
        <Basemap theme={theme} onFail={fail} />
        <ZoomControl position="bottomright" />
        <AttributionControl position="bottomright" prefix={false} />
        <MapBehaviour />

        <Polyline positions={STATE_BORDERS} interactive={false} className="fmg-border" />
        <Polyline positions={RIVERS} interactive={false} className="fmg-river" />
        {STATES.map((s) => <Marker key={s.name} position={ll(s)} interactive={false} keyboard={false} icon={textIcon('fmg-state', `<span>${esc(s.name)}</span>`)} />)}
        {CITIES.filter((c) => !destNames.has(c.name)).map((c) => <Marker key={c.name} position={ll(c)} interactive={false} keyboard={false} icon={textIcon('fmg-city', `<i></i><span class="side-${c.side}">${esc(c.name)}</span>`)} />)}

        {data.routes.filter((r) => routeIds.has(r.id)).map((r) => <Polyline key={r.id} positions={r.pts} interactive={false} className={`tm-route${selected?.routeId === r.id ? ' is-sel' : ''}`} />)}
        {data.destinations.map((d) => <Marker key={d.id} position={ll(d)} interactive={false} keyboard={false} zIndexOffset={20} icon={textIcon('tm-dest', `<i></i><span>${esc(d.name)}</span>`)} />)}
        {data.plants.map((p) => <Marker key={p.id} position={ll(p)} interactive={false} keyboard={false} zIndexOffset={100}
          icon={plantIcon(p, atPlant[p.id] ? `${atPlant[p.id]} at plant` : 'Plant')} />)}
        {roadTrips.map((t) => <TruckMarker key={t.id} t={t} selected={t.id === selectedId} onPick={onPick} />)}
      </MapContainer>
    </div>
  );
}
