// The Live tracking road map (MapLibre GL, OpenFreeMap vector tiles): estimated road routes between the plants and their destinations,
// simulated trucks moving along them, the selected lane in orange, plant and destination labels, zoom controls and a scale bar.
// Loaded on demand (React.lazy in TruckMap.js). If WebGL, the style or the tiles are not available it calls `onFail`, and TruckMap shows the
// schematic map instead, as it always did.
import React, { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl/dist/maplibre-gl-csp';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useTheme } from '../lib/theme';
import { mapColors } from './mapColors';

const { AttributionControl, LngLatBounds, Map: MapLibreMap, NavigationControl, ScaleControl } = maplibregl;
// The map's worker runs from its own file, copied unchanged from node_modules/maplibre-gl/dist/maplibre-gl-csp-worker.js into public/. (Create React App's
// build would rewrite a worker bundled inline and break it; this build keeps the worker separate.) Update the copy whenever maplibre-gl is updated.
maplibregl.setWorkerUrl(`${process.env.PUBLIC_URL || ''}/maplibre-gl-csp-worker.js`);
const STYLE = { dark: 'https://tiles.openfreemap.org/styles/fiord', light: 'https://tiles.openfreemap.org/styles/positron' };
const FONT = ['Noto Sans Regular']; const FONT_BOLD = ['Noto Sans Bold']; // the glyph sets the OpenFreeMap styles ship
const TWEEN_MS = 4500; // a truck glides to its next position over about one 5-second tick
// Label side and nudge per plant: anchor, then [x, y] offset in ems.
const PLACE = { MTP: ['bottom-left', [0.6, -0.5]], DCP: ['top-right', [-0.6, 0.7]], GDP: ['top-left', [0.6, 0.6]], JRB: ['bottom-left', [0.6, -0.5]], BYV: ['bottom-left', [0.6, -0.5]], JJP: ['bottom-left', [0.6, -0.5]], default: ['bottom-left', [0.6, -0.5]] };
const EMPTY = { type: 'FeatureCollection', features: [] };
const point = (lng, lat, props) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties: props });
const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Every label in English: the OpenFreeMap styles show a local-script name beside the Latin one; keep the Latin name only. */
function englishLabels(map) {
  for (const l of map.getStyle().layers) {
    if (l.type !== 'symbol') continue;
    const f = l.layout && l.layout['text-field'];
    if (f && JSON.stringify(f).includes('name:nonlatin')) map.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']]);
  }
}

function install(map, col) {
  const trips = ['coalesce', ['feature-state', 'trips'], 0];
  const vis = ['coalesce', ['feature-state', 'vis'], 0];
  const width = ['interpolate', ['linear'], trips, 0, 1, 1, 2.4, 4, 3.8, 8, 5.6, 14, 8];
  const scaled = (k) => ['*', k, width];
  map.addSource('lanes', { type: 'geojson', data: EMPTY, promoteId: 'id' });
  map.addSource('sel', { type: 'geojson', data: EMPTY });
  map.addSource('places', { type: 'geojson', data: EMPTY });
  map.addSource('trucks', { type: 'geojson', data: EMPTY });
  map.addLayer({ id: 'lane-base', type: 'line', source: 'lanes', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: {
    'line-color': ['case', ['>', trips, 0], col.lane, col.laneIdle],
    'line-opacity': ['case', ['==', vis, 0], 0, ['>', trips, 0], 0.78, 0.4],
    'line-width': ['interpolate', ['linear'], ['zoom'], 4, scaled(0.7), 8, scaled(1), 13, scaled(1.8)],
  } });
  map.addLayer({ id: 'lane-hit', type: 'line', source: 'lanes', layout: { 'line-cap': 'round' }, paint: { 'line-color': col.lane, 'line-opacity': ['case', ['==', vis, 0], 0, 0.01], 'line-width': 16 } });
  map.addLayer({ id: 'sel-casing', type: 'line', source: 'sel', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': col.select, 'line-opacity': 0.28, 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 9, 12, 16] } });
  map.addLayer({ id: 'sel-line', type: 'line', source: 'sel', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': col.select, 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 3.4, 12, 6] } });
  map.addLayer({ id: 'places-dot', type: 'circle', source: 'places', paint: {
    'circle-radius': ['match', ['get', 'kind'], 'plant', 7, 'city', 4.5, 3],
    'circle-color': ['match', ['get', 'kind'], 'plant', col.plant, col.halo],
    'circle-stroke-color': ['match', ['get', 'kind'], 'plant', col.halo, col.muted],
    'circle-stroke-width': ['match', ['get', 'kind'], 'plant', 2.5, 1.8],
  } });
  map.addLayer({ id: 'places-label', type: 'symbol', source: 'places', filter: ['!=', ['get', 'kind'], 'plant'], minzoom: 4, layout: {
    'text-field': ['get', 'label'], 'text-font': ['literal', FONT], 'text-size': 11.5, 'text-anchor': 'left', 'text-offset': [0.8, 0], 'text-optional': true, 'text-justify': 'left',
  }, paint: { 'text-color': col.ink, 'text-halo-color': col.halo, 'text-halo-width': 1.8, 'text-halo-blur': 0.4 } });
  // Plant names always show (they are what the map is about); each sits on the side that keeps Mattampally and Dachepalli, 15 px apart, from covering each other.
  const side = (fn) => ['match', ['get', 'pid'], ...Object.entries(PLACE).flatMap(([id, v]) => [id, fn(v)]), fn(PLACE.default)];
  map.addLayer({ id: 'plants-label', type: 'symbol', source: 'places', filter: ['==', ['get', 'kind'], 'plant'], layout: {
    'text-field': ['get', 'label'], 'text-font': ['literal', FONT_BOLD], 'text-size': 12.5, 'text-anchor': side((v) => v[0]), 'text-offset': side((v) => ['literal', v[1]]), 'text-justify': 'auto',
    'text-allow-overlap': true, 'text-ignore-placement': true,
  }, paint: { 'text-color': col.ink, 'text-halo-color': col.halo, 'text-halo-width': 2, 'text-halo-blur': 0.4 } });
  map.addLayer({ id: 'trucks-halo', type: 'circle', source: 'trucks', filter: ['==', ['get', 'sel'], 1], paint: { 'circle-radius': 15, 'circle-color': col.select, 'circle-opacity': 0.3, 'circle-stroke-color': col.select, 'circle-stroke-width': 2 } });
  map.addLayer({ id: 'trucks', type: 'circle', source: 'trucks', paint: {
    'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 6, 10, 8.5, 14, 11],
    'circle-color': ['match', ['get', 'status'], 'at_risk', col.at_risk, 'late', col.late, 'returning', col.returning, 'delivered', col.delivered, col.on_time],
    'circle-stroke-color': col.halo, 'circle-stroke-width': 2.2,
  } });
}

export default function RoadMap({ data, geom, laneId, truckId, onPickTruck, onPickLane, onFail }) {
  const box = useRef(null);
  const st = useRef({ map: null, ready: false, theme: null, cur: {}, raf: 0, tweenFrom: {}, tweenTo: {}, tweenAt: 0, lastVis: new Set(), failed: false });
  const latest = useRef({}); latest.current = { data, geom, laneId, truckId, onPickTruck, onPickLane, onFail };
  const theme = useTheme();

  const fail = () => { const s = st.current; if (s.failed) return; s.failed = true; latest.current.onFail(); };

  /** Push the latest data into the map's sources and feature states. */
  const apply = () => {
    const s = st.current; const map = s.map; const { data: d, geom: g, laneId: lane, truckId: tid } = latest.current;
    if (!map || !s.ready || !d || !g) return;
    const lanes = map.getSource('lanes');
    if (!lanes) return;
    if (!s.lanesData || s.lanesData !== g) { // the geometry is static: hand it over once
      lanes.setData({ type: 'FeatureCollection', features: g.routes.map((r) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: r.pts.map(([la, lo]) => [lo, la]) }, properties: { id: r.id } })) });
      s.lanesData = g; s.lastVis = new Set();
    }
    const stats = new Map(d.routes.map((r) => [r.id, r]));
    for (const r of g.routes) {
      const row = stats.get(r.id);
      map.setFeatureState({ source: 'lanes', id: r.id }, { trips: row ? row.trips24h : 0, vis: row ? 1 : 0 });
    }
    // The selected lane, drawn on top in orange.
    const sel = lane ? g.routes.find((r) => r.id === lane) : null;
    map.getSource('sel').setData(sel ? { type: 'Feature', geometry: { type: 'LineString', coordinates: sel.pts.map(([la, lo]) => [lo, la]) }, properties: {} } : EMPTY);
    // Frame the selected route, or the whole region again when the selection is cleared.
    if (lane !== s.lastLane) {
      const first = s.lastLane === undefined;
      s.lastLane = lane;
      if (!first) {
        if (sel) { const b = new LngLatBounds(); sel.pts.forEach(([la, lo]) => b.extend([lo, la])); map.fitBounds(b, { padding: { top: 60, bottom: 60, left: 50, right: 70 }, maxZoom: 9, duration: reduceMotion() ? 0 : 700 }); }
        else if (s.home) map.fitBounds(s.home.bounds, { ...s.home.options, duration: reduceMotion() ? 0 : 700 });
      }
    }
    // Plants, destinations and inbound sources, with how many trucks wait at each plant.
    const places = [];
    for (const p of d.plants) { const n = (d.atPlantByPlant || {})[p.id]; places.push(point(p.lng, p.lat, { kind: 'plant', pid: p.id, label: `${p.name}\n${n ? `${n} at plant` : 'Plant'}` })); }
    for (const c of d.destinations) places.push(point(c.lng, c.lat, { kind: 'city', label: c.name }));
    const seen = new Set();
    for (const r of d.routes) {
      if (r.toKind !== 'source' || seen.has(r.to)) continue;
      seen.add(r.to);
      const geo = g.routes.find((x) => x.id === r.id); const end = geo && geo.pts[geo.pts.length - 1];
      if (end) places.push(point(end[1], end[0], { kind: 'source', label: r.toName }));
    }
    map.getSource('places').setData({ type: 'FeatureCollection', features: places });
    // Trucks: glide from where each one was to where it is now.
    const to = {};
    for (const t of d.trips) if (t.status !== 'closed' && t.onMap) to[t.id] = { lng: t.position.lng, lat: t.position.lat, status: t.status, plate: t.plate, lane: t.lane };
    s.tweenFrom = Object.fromEntries(Object.keys(to).map((id) => [id, s.cur[id] || to[id]]));
    s.tweenTo = to; s.tweenAt = performance.now(); s.selTruck = tid;
    if (reduceMotion()) { s.tweenFrom = to; }
    if (!s.raf) s.raf = requestAnimationFrame(frame);
  };

  function frame(now) {
    const s = st.current; const map = s.map;
    s.raf = 0;
    if (!map || !s.ready) return;
    const k = Math.min(1, (now - s.tweenAt) / TWEEN_MS);
    const feats = []; const cur = {};
    for (const [id, to] of Object.entries(s.tweenTo)) {
      const from = s.tweenFrom[id] || to;
      const lng = from.lng + (to.lng - from.lng) * k; const lat = from.lat + (to.lat - from.lat) * k;
      cur[id] = { lng, lat, status: to.status, plate: to.plate, lane: to.lane };
      feats.push(point(lng, lat, { id, status: to.status, plate: to.plate, lane: to.lane, sel: id === s.selTruck ? 1 : 0 }));
    }
    s.cur = cur;
    const src = map.getSource('trucks');
    if (src) src.setData({ type: 'FeatureCollection', features: feats });
    if (k < 1 && !reduceMotion()) s.raf = requestAnimationFrame(frame);
  }

  // Create the map once.
  useEffect(() => {
    const s = st.current; const node = box.current;
    const { data: d } = latest.current;
    let map;
    try {
      const b = new LngLatBounds();
      [...d.plants, ...d.destinations].forEach((p) => b.extend([p.lng, p.lat]));
      const wide = window.innerWidth > 768;
      const options = { padding: { top: 40, left: wide ? 30 : 10, right: wide ? 50 : 10, bottom: wide ? 30 : 24 }, maxZoom: 7 };
      s.home = { bounds: b, options };
      map = new MapLibreMap({
        container: node, style: STYLE[theme], bounds: b, fitBoundsOptions: options,
        minZoom: 4, maxZoom: 14, attributionControl: false, cooperativeGestures: true, dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: false,
      });
    } catch (e) { fail(); return undefined; }
    s.map = map; s.theme = theme;
    node.__map = map; // a handle for tests and screenshots (the browser console can reach it too)
    map.touchZoomRotate.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(new ScaleControl({ unit: 'metric', maxWidth: 110 }), 'bottom-left');
    map.addControl(new AttributionControl({ compact: false }), 'bottom-right');

    let sawTile = false; let errors = 0; let loaded = false;
    const startTimer = setTimeout(() => { if (!loaded) fail(); }, 15000); // no style in 15 seconds: treat the basemap as unavailable
    map.on('style.load', () => {
      try { englishLabels(map); install(map, mapColors()); } catch { fail(); return; }
      s.ready = true; s.lanesData = null; loaded = true; apply();
    });
    map.on('sourcedata', (e) => { if (e.sourceId === 'openmaptiles' && e.isSourceLoaded) sawTile = true; });
    map.on('error', (e) => {
      if (!loaded) { fail(); return; }
      if (e && e.sourceId === 'openmaptiles' && !sawTile && ++errors >= 6) fail();
    });
    map.on('click', 'trucks', (e) => { const f = e.features && e.features[0]; if (f) { e.originalEvent.__truck = true; latest.current.onPickTruck(f.properties.id, f.properties.lane); } });
    map.on('click', 'lane-hit', (e) => {
      if (e.originalEvent.__truck || map.queryRenderedFeatures(e.point, { layers: ['trucks'] }).length) return;
      const f = e.features && e.features[0]; if (f) latest.current.onPickLane(f.properties.id);
    });
    for (const layer of ['trucks', 'lane-hit']) {
      map.on('mouseenter', layer, () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; });
    }
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => map.resize()) : null;
    if (ro) ro.observe(node);
    return () => { clearTimeout(startTimer); if (ro) ro.disconnect(); cancelAnimationFrame(s.raf); s.raf = 0; s.ready = false; map.remove(); s.map = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Light or dark: swap the basemap, then draw our layers again in the new theme's colours.
  useEffect(() => {
    const s = st.current;
    if (!s.map || s.theme === theme) return;
    s.theme = theme; s.ready = false; s.lanesData = null;
    s.map.setStyle(STYLE[theme]);
  }, [theme]);

  useEffect(() => { apply(); }, [data, geom, laneId, truckId]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={box} className="tm-gl" />;
}
