// Geographic fleet map: a real basemap of the plant region with our own English
// labels only. The tiles are a plain gray canvas with no local-script place names;
// every name on the map is drawn here, themed from tokens.
// Same props and behaviour as the schematic FleetMap, which stays as the
// automatic fallback when the tiles cannot be fetched (offline, blocked, slow).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { AttributionControl, MapContainer, Marker, Polyline, TileLayer, ZoomControl, useMap } from 'react-leaflet';
import FleetMap from './FleetMap';
import { useTheme } from '../lib/theme';
import { RIVERS, STATE_BORDERS } from '../data/regionLines';

const REGION = L.latLngBounds([11, 70], [26.5, 90]);
// Basemaps, one per theme, with no place names in any non-English script. Esri's
// gray canvas is the default. CARTO's keyless *_nolabels tiles now answer with an
// "API KEY REQUIRED" watermark, so that source is kept only as an opt-in
// (REACT_APP_BASEMAP=carto at build time) for when a keyed URL is available.
const BASEMAPS = {
  carto: {
    url: (theme) => `https://{s}.basemaps.cartocdn.com/${theme === 'light' ? 'light' : 'dark'}_nolabels/{z}/{x}/{y}{r}.png`,
    subdomains: 'abcd',
    attribution: '© OpenStreetMap contributors © CARTO',
    credit: '© OpenStreetMap contributors © CARTO',
    minNativeZoom: 5,
    maxNativeZoom: 8,
  },
  esri: {
    url: (theme) => `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_${theme === 'light' ? 'Light' : 'Dark'}_Gray_Base/MapServer/tile/{z}/{y}/{x}`,
    subdomains: 'abc',
    attribution: 'Tiles © Esri, HERE, Garmin, © OpenStreetMap contributors, and the GIS user community',
    credit: '© Esri, HERE, Garmin, OpenStreetMap contributors',
    // Esri's canvas draws country, sea, state and city names at every other level, so every zoom is served
    // from the z6 tiles (coast and land only). Borders, rivers and cities are drawn by us on top.
    minNativeZoom: 6,
    maxNativeZoom: 6,
  },
};
const BASEMAP = BASEMAPS[process.env.REACT_APP_BASEMAP] || BASEMAPS.esri;
export const BASEMAP_CREDIT = BASEMAP.credit; // for the footnote under the map
const TILE_TIMEOUT_MS = 8000;

// [side of the pin, nudge x, nudge y]; keeps the Dachepalli / Mattampally pair apart.
const PLACE = { MTP: ['r', 0, -10], DCP: ['l', 0, 12], GDP: ['r', 0, 0], JRB: ['r', 0, 0], BYV: ['t', 0, 0], JJP: ['r', 0, 0] };
const STATES = [
  { name: 'Madhya Pradesh', lat: 23.5, lng: 75.2 },
  { name: 'Telangana', lat: 18.9, lng: 79.3 },
  { name: 'Andhra Pradesh', lat: 14.2, lng: 80.3 },
  { name: 'Odisha', lat: 21.9, lng: 85.2 },
];
const CITIES = [
  { name: 'Hyderabad', lat: 17.385, lng: 78.487, side: 'bl' },
  { name: 'Visakhapatnam', lat: 17.687, lng: 83.219, side: 'r' },
  { name: 'Bhopal', lat: 23.259, lng: 77.412, side: 'r' },
  { name: 'Nagpur', lat: 21.146, lng: 79.088, side: 'r' },
  { name: 'Bhubaneswar', lat: 20.296, lng: 85.825, side: 'r' },
  { name: 'Chennai', lat: 13.083, lng: 80.27, side: 'r' },
  { name: 'Bengaluru', lat: 12.972, lng: 77.594, side: 'l' },
  // Extra context so the map reads as a real one; chosen to stay clear of the plant labels.
  { name: 'Mumbai', lat: 19.076, lng: 72.878, side: 'r' },
  { name: 'Surat', lat: 21.17, lng: 72.83, side: 'r' },
  { name: 'Nashik', lat: 19.998, lng: 73.79, side: 'r' },
  { name: 'Pune', lat: 18.52, lng: 73.856, side: 'r' },
  { name: 'Aurangabad', lat: 19.877, lng: 75.343, side: 'r' },
  { name: 'Solapur', lat: 17.659, lng: 75.906, side: 'l' },
  { name: 'Kolhapur', lat: 16.705, lng: 74.243, side: 'r' },
  { name: 'Hubballi', lat: 15.364, lng: 75.124, side: 'r' },
  { name: 'Ballari', lat: 15.139, lng: 76.921, side: 'l' },
  { name: 'Kurnool', lat: 15.829, lng: 78.037, side: 'r' },
  { name: 'Tirupati', lat: 13.628, lng: 79.419, side: 'r' },
  { name: 'Jabalpur', lat: 23.181, lng: 79.987, side: 'r' },
  { name: 'Raipur', lat: 21.251, lng: 81.63, side: 'r' },
  { name: 'Warangal', lat: 17.969, lng: 79.594, side: 'r' },
  { name: 'Sambalpur', lat: 21.47, lng: 83.97, side: 'l' },
  { name: 'Berhampur', lat: 19.314, lng: 84.794, side: 'r' },
  { name: 'Ranchi', lat: 23.344, lng: 85.31, side: 'r' },
  { name: 'Kolkata', lat: 22.573, lng: 88.364, side: 'l' },
  { name: 'Puducherry', lat: 11.934, lng: 79.83, side: 'r' },
];

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
const ll = (o) => [o.lat, o.lng];
const textIcon = (cls, html) => L.divIcon({ className: cls, html, iconSize: [0, 0], iconAnchor: [0, 0] });

function plantIcon(p, rag, sub) {
  const [side, dx, dy] = PLACE[p.id] || ['r', 0, 0];
  return L.divIcon({
    className: `fmg-plant tone-${rag} ${p.type === 'grinding' ? 'is-grinding' : 'is-integrated'}${rag === 'critical' ? ' is-critical' : ''}`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<i class="fmg-halo"></i><i class="fmg-pin"></i><span class="fmg-lbl side-${side}" style="--dx:${dx}px;--dy:${dy}px"><b>${esc(p.name)}</b><em>${esc(sub)}</em></span>`,
  });
}

function PlantMarker({ p, rag, sub, onPick }) {
  const ref = useRef(null);
  const icon = useMemo(() => plantIcon(p, rag, sub), [p.id, p.name, p.type, rag, sub]); // eslint-disable-line react-hooks/exhaustive-deps
  // Leaflet makes the icon focusable (tabindex 0, role button); give it a real name.
  useEffect(() => {
    ref.current?.getElement()?.setAttribute('aria-label', `${p.name}: ${sub}. Open plant`);
  }, [icon, p.name, sub]);
  const handlers = useMemo(() => ({
    click: () => onPick(p),
    keydown: (e) => {
      const k = e.originalEvent;
      if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); onPick(p); }
    },
  }), [p, onPick]);
  return <Marker ref={ref} position={ll(p)} icon={icon} keyboard eventHandlers={handlers} zIndexOffset={rag === 'critical' ? 300 : rag === 'warning' ? 200 : 100} />;
}

// Basemap, with a health check: the fallback fires when every tile of the first
// view failed, or when nothing arrived within the timeout. A single failed tile
// later on is ignored.
function Basemap({ theme, onFail }) {
  const seen = useRef({ ok: 0, err: 0 });
  useEffect(() => {
    seen.current = { ok: 0, err: 0 };
    const timer = setTimeout(() => { if (!seen.current.ok) onFail(); }, TILE_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [theme, onFail]);
  const handlers = useMemo(() => ({
    tileload: () => { seen.current.ok += 1; },
    tileerror: () => { seen.current.err += 1; },
    load: () => { if (!seen.current.ok && seen.current.err) onFail(); },
  }), [onFail]);
  return (
    <TileLayer key={theme} url={BASEMAP.url(theme)} subdomains={BASEMAP.subdomains} attribution={BASEMAP.attribution}
      minZoom={5} maxZoom={8} minNativeZoom={BASEMAP.minNativeZoom} maxNativeZoom={BASEMAP.maxNativeZoom} eventHandlers={handlers} />
  );
}

// Scroll-wheel zoom only after the map has been clicked, so the page still scrolls;
// the container is also re-measured when its box changes (sidebar, window).
function MapBehaviour() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const arm = () => map.scrollWheelZoom.enable();
    const disarm = () => map.scrollWheelZoom.disable();
    map.on('click', arm);
    el.addEventListener('mouseleave', disarm);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => map.invalidateSize()) : null;
    ro?.observe(el);
    return () => { map.off('click', arm); el.removeEventListener('mouseleave', disarm); ro?.disconnect(); };
  }, [map]);
  return null;
}

// Shared with the fleet-management live map (fleet/TruckMap.js), so both maps use one basemap, one bounds and one set of labels.
export { Basemap, MapBehaviour, REGION, CITIES, STATES };

export default function FleetMapGeo(props) {
  const { plants, hq, ragOf, label, onPick } = props;
  const theme = useTheme();
  const [failed, setFailed] = useState(false);
  const fail = useMemo(() => () => setFailed(true), []);
  const fit = useMemo(() => {
    const wide = typeof window === 'undefined' || window.innerWidth > 768; // the legend card sits bottom-left on wide screens
    return {
      bounds: L.latLngBounds([...plants.map(ll), ll(hq)]),
      options: { paddingTopLeft: [wide ? 270 : 30, 80], paddingBottomRight: [40, 50], maxZoom: 7 },
    };
  }, [plants, hq]);

  if (failed) return <FleetMap {...props} />;

  return (
    <div className="fleet-geo" role="group" aria-label="Six Sagar Cements plants and the Hyderabad head office">
      <MapContainer bounds={fit.bounds} boundsOptions={fit.options}
        minZoom={5} maxZoom={8} maxBounds={REGION} maxBoundsViscosity={1}
        zoomSnap={0.5} zoomDelta={0.5} scrollWheelZoom={false} zoomControl={false} attributionControl={false}>
        <Basemap theme={theme} onFail={fail} />
        <ZoomControl position="bottomright" />
        <AttributionControl position="bottomright" prefix={false} />
        <MapBehaviour />

        <Polyline positions={STATE_BORDERS} interactive={false} className="fmg-border" />
        <Polyline positions={RIVERS} interactive={false} className="fmg-river" />
        {STATES.map((s) => <Marker key={s.name} position={ll(s)} interactive={false} keyboard={false} icon={textIcon('fmg-state', `<span>${esc(s.name)}</span>`)} />)}
        {CITIES.map((c) => <Marker key={c.name} position={ll(c)} interactive={false} keyboard={false}
          icon={textIcon('fmg-city', `<i></i><span class="side-${c.side}">${esc(c.name)}</span>`)} />)}

        {plants.map((p) => <Polyline key={p.id} positions={[ll(hq), ll(p)]} interactive={false} className="fmg-link" />)}
        <Marker position={ll(hq)} interactive={false} keyboard={false} zIndexOffset={50}
          icon={L.divIcon({ className: 'fmg-hq', iconSize: [14, 14], iconAnchor: [7, 7], html: '<i></i><span>HQ Hyderabad</span>' })} />

        {plants.map((p) => <PlantMarker key={p.id} p={p} rag={ragOf(p)} sub={label(p)} onPick={onPick} />)}
      </MapContainer>
    </div>
  );
}
