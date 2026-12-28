// Fleet KPIs, in the registry's contract (see kpi/registry.js and kpi/factoryKpis.js).
// Each reads its live value per plant from the fleet simulation; its baseline is
// the same simulation's start state, so history meets the live value at NOW and a
// card always equals its drawer. All of it is simulated.

const { PLANTS } = require('../domain/plants');
const F = require('./sim');

const START = F.startKpiValues();
const DEFAULTS = { loadMin: 40, turnaround: 90, onTime: 90 }; // used for a plant with no completed trips in the start window

const POOLED = { loadMin: 1, turnaround: 1, onTime: 1, utilisation: 1 };
const NOTE = ' Simulated fleet: vehicles, drivers and positions are fictional demo data.';
const ROUTE = '/fleet';

// [id, metric, label, unit, dp, goodUp, kind, th, icon, tone, def, recs, extra]
const T = [
  ['f.dispatched', 'dispatched', 'Trucks dispatched (24 h)', '', 0, true, 'sum', null, 'Truck', 'accent',
    'Outbound cement trucks that cleared the gate in the last 24 simulated hours.', ['Check {top} loading bays and open orders against its dispatch plan']],
  ['f.tonnes', 'tonnes', 'Tonnes dispatched (24 h)', 't', 0, true, 'sum', null, 'Boxes', 'accent',
    'Net cement weight on the gross weighbridge of trucks dispatched in the last 24 simulated hours. Only the tracked fleet; the rest of each plant’s dispatch is not in this number.', ['Release ready orders at {top} while trucks are free']],
  ['f.loadMin', 'loadMin', 'Average loading time', 'min', 0, false, 'rate', [45, 60], 'Timer', 'warning',
    'Time from the start to the end of loading, averaged over trucks loaded in the last 24 simulated hours.', ['Review packer and bulk-loader availability at {top}']],
  ['f.turnaround', 'turnaround', 'Fleet truck turnaround', 'min', 0, false, 'rate', [110, 150], 'Clock', 'warning',
    'Gate-in to gate-out for the tracked trucks (outbound, last 24 simulated hours). Yard turnaround for all trucks is on the Yard & logistics page.', ['Look at weighbridge and bay waits at {top}']],
  ['f.onTime', 'onTime', 'On-time delivery', '%', 1, true, 'rate', [90, 80], 'CheckCircle2', 'success',
    'Share of deliveries in the last 24 simulated hours that reached the customer by the promised due time.', ['Re-plan {top} routes that run late, starting with the longest legs'], { hi: 100 }],
  ['f.inTransit', 'inTransit', 'Trucks in transit', '', 0, true, 'sum', null, 'Truck', 'info',
    'Trucks currently on the road between gate-out and delivery, outbound and inbound.', ['Track {top} trucks on the live map before the evening peak']],
  ['f.delayed', 'delayed', 'Delayed trips', '', 0, false, 'sum', [3, 6], 'AlertTriangle', 'danger',
    'Active trips (before delivery) whose predicted arrival is later than their promised due time.', ['Call the drivers of {top}’s late trips and warn the customer']],
  ['f.idle', 'idle', 'Idle vehicles', '', 0, false, 'sum', [22, 28], 'Gauge', 'warning',
    'Vehicles parked at a plant or supplier with no trip, and not in the workshop.', ['Match {top}’s idle trucks to waiting orders']],
  ['f.utilisation', 'utilisation', 'Fleet utilisation', '%', 1, true, 'rate', [45, 35], 'Gauge', 'accent',
    'Share of vehicles on a trip (loading, on the road or returning). Vehicles in the workshop count as not utilised.', ['Move spare trucks to {top}, where orders wait'], { hi: 100 }],
];

module.exports = T.map(([id, key, label, unit, dp, goodUp, kind, th, icon, tone, def, recs, extra = {}]) => {
  const base = Object.fromEntries(PLANTS.map((p) => [p.id, START[p.id][key] ?? DEFAULTS[key] ?? 0]));
  const mean = Object.values(base).reduce((a, b) => a + b, 0) / PLANTS.length || 1;
  const sd = Math.max(Math.abs(mean) * (kind === 'sum' ? 0.18 : 0.08), 0.5);
  return {
    id, label, unit, dp, goodUp, kind, grain: 'op', scope: 'all', dims: ['plant'], base, sd, hsd: sd * 0.5, lo: 0, hi: extra.hi, th,
    live: (pid) => F.metrics(F.world(), pid)[key],
    // Pooled rates: the all-plants value weights each plant by its own row count (deliveries, loads, vehicles), so it equals the fleet-wide figure.
    ...(kind === 'rate' && POOLED[key] ? { weightOf: (pid) => Math.max(F.metrics(F.world(), pid).n[key], 1e-6) } : {}),
    icon, tone, route: ROUTE, cta: 'Open fleet management', def: def + NOTE,
    source: 'S!aP fleet simulation (GPS, weighbridge and gate events)', recs, domainGroup: 'fleet', estimated: NOTE.trim(),
  };
});
module.exports.IDS = T.map((t) => t[0]);
