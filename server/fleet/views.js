// Read-only API shapes over the fleet world. Times are SIMULATED clock minutes
// (`*At` fields); the client turns them into HH:mm with the `clock` it is sent.

const { byId } = require('../domain/plants');
const S = require('./sim');
const G = require('./geo');
const D = require('./data');
const { round, clamp, hrand } = require('../sim/util');

const NOTE = 'Simulated: vehicles, drivers, plates, routes and positions are fictional demo data. The clock runs faster than real time.';
const BAG_KG = 50;

const pad = (n) => String(n).padStart(2, '0');
function clockInfo(w) {
  const m = ((w.clock % S.DAY) + S.DAY) % S.DAY;
  return { min: w.clock, day: Math.floor(w.clock / S.DAY), hhmm: `${pad(Math.floor(m / 60))}:${pad(m % 60)}`, simMinPerTick: S.SIM_MIN, tickSeconds: 5 };
}

const driverBrief = (d) => ({ id: d.id, name: d.name, licence: d.licence, years: d.years, phone: d.phone, hoursToday: round(d.hoursToday, 1), safetyScore: d.safetyScore });

function breakdownRisk(w, v) {
  const ks = S.kmToService(v);
  const r = ((100 - v.tyrePct) / 100) * 0.35 + ((100 - v.brakePct) / 100) * 0.4 + (ks < 0 ? 0.25 : ks < 900 ? 0.1 : 0) + (S.docsBlocked(w, v) ? 0.05 : 0) + (v.odometer > 380000 ? 0.05 : 0);
  const p = clamp(r, 0, 1);
  return { p: round(p, 2), level: p >= 0.45 ? 'high' : p >= 0.25 ? 'medium' : 'low' };
}

/** What a truck is doing, as one status the UI colours by. */
function tripStatus(w, t) {
  const k = S.stageKey(t);
  if (t.done) return 'closed';
  if (k === 'return') return 'returning';
  if (k === 'delivered') return 'delivered';
  if (S.isLate(w, t)) return 'late';
  return S.eta(w, t).risk === 'medium' ? 'at_risk' : 'on_time';
}

/** The lane a trip drives: the plant and the other end, whichever way it runs (outbound cement, inbound materials, or the way back). It keys roadRoutes.json. */
const laneOf = (t) => `${t.plant}>${t.kind === 'inbound' ? t.origin.id : t.dest.id}`;

function tripBrief(w, t) {
  const v = S.vehicleOf(w, t.vehicleId); const d = S.driverOf(w, t.vehicleId);
  const e = S.eta(w, t); const st = S.tripStage(t); const pos = S.position(w, t);
  const inTransit = st.key === 'in_transit';
  const stageDef = D.STAGES[t.stageIdx];
  const bags = t.pack === 'Bag' ? Math.round((t.loadedT * 1000) / BAG_KG) : null;
  return {
    id: t.id, kind: t.kind, plant: t.plant, plantName: byId[t.plant].name, vehicleId: v.id, plate: v.plate, vehicleType: v.type, vehicleTypeLabel: v.typeLabel,
    driver: { id: d.id, name: d.name }, orderId: t.orderId, ref: t.ref, cargo: t.grade, pack: t.pack,
    targetT: t.targetT, loadedT: round(t.loadedT, 1), netT: t.netT, ratedT: v.ratedT, bags, targetBags: t.pack === 'Bag' ? Math.round((t.targetT * 1000) / BAG_KG) : null,
    origin: { id: t.origin.id, name: t.origin.name }, dest: { id: t.dest.id, name: t.dest.name, state: t.dest.state || byId[t.dest.id]?.state || null },
    routeId: t.routeId, lane: laneOf(t), km: t.km, kmDone: round(t.distDone, 1), progressPct: t.stageIdx >= 9 ? 100 : inTransit ? Math.round((t.distDone / t.km) * 100) : t.stageIdx === 10 ? 100 - Math.round((t.distDone / t.km) * 100) : 0,
    onMap: S.onMap(t), // the one rule for "is a marker on the map"; the rest of the active trips are at a plant
    stage: { key: t.done ? 'completed' : st.key, label: t.done ? 'Completed' : stageDef.label, idx: t.stageIdx, of: D.STAGES.length, elapsedMin: Math.round(S.stageElapsed(w, t)), plannedMin: st.plannedMin, delayed: S.stageDelayed(w, t, t.stageIdx), waitingForBay: !!st.waiting && st.key === 'tare' },
    bayId: t.bayId, position: { lat: round(pos.lat, 4), lng: round(pos.lng, 4) },
    etaMin: e.min, etaLoMin: e.lo, etaHiMin: e.hi, etaAt: e.at, dueAt: t.dueAt, delayRisk: e.risk, late: e.late, status: tripStatus(w, t), onTime: t.onTime,
    trafficFactor: round(t.tfEma, 2), createdAt: t.createdAt, departedAt: t.departedAt, arrivedAt: t.arrivedAt,
  };
}

function stagesOf(w, t) {
  return t.stages.map((s, i) => {
    const state = i < t.stageIdx || t.done ? 'done' : i === t.stageIdx ? 'active' : 'pending';
    const end = s.endedAt ?? (state === 'active' ? w.clock : null);
    return {
      key: s.key, label: D.STAGES[i].label, state, startedAt: s.startedAt, endedAt: s.endedAt, plannedMin: s.plannedMin,
      // What the delay rule compares the time so far with: a drive in progress is judged against the plan for the distance covered, not the whole leg.
      expectedMin: s.key === 'in_transit' && state === 'active' ? Math.round(s.plannedMin * (t.distDone / t.km)) : s.plannedMin,
      durationMin: s.startedAt != null && end != null ? Math.round(end - s.startedAt) : null, delayed: S.stageDelayed(w, t, i),
      note: s.key === 'tare' && s.waiting ? 'Waited for a free loading bay' : null,
    };
  });
}

function tripDetail(w, t) {
  const v = S.vehicleOf(w, t.vehicleId); const d = S.driverOf(w, t.vehicleId);
  const r = G.route(t.origin, t.dest);
  const stages = stagesOf(w, t);
  return { ...tripBrief(w, t), stages, driverFull: driverBrief(d), vehicle: vehicleRow(w, v), route: { id: r.id, km: round(r.km, 1), pts: r.pts }, clock: clockInfo(w), simulated: true, note: NOTE };
}

function vehicleRow(w, v) {
  const d = S.driverOf(w, v.id);
  const t = v.tripId ? w.trips.find((x) => x.id === v.tripId) : null;
  const risk = breakdownRisk(w, v);
  const ks = S.kmToService(v);
  const docs = Object.fromEntries(Object.keys(v.docs).map((k) => [k, S.docDays(w, v, k)]));
  const worst = Math.min(...Object.values(docs));
  return {
    id: v.id, plate: v.plate, type: v.type, typeLabel: v.typeLabel, typeShort: D.TYPES[v.type].short, plant: v.plant, plantName: byId[v.plant].name, ratedT: v.ratedT, ownership: v.ownership, transporter: v.transporter,
    odometerKm: Math.round(v.odometer), fuelPct: Math.round(v.fuelPct), tyrePct: Math.round(v.tyrePct), brakePct: Math.round(v.brakePct),
    status: v.status, tripId: v.tripId, stage: t ? D.STAGES[t.stageIdx].label : null, location: t ? null : (S.nodeById(v.nodeId)?.name || v.plant),
    driver: driverBrief(d), nextServiceKm: Math.round(ks), nextServiceInDays: ks < 0 ? 0 : Math.max(1, Math.round(ks / 280)), serviceTone: ks < 0 ? 'critical' : ks < 900 ? 'warning' : 'normal',
    risk, docs, docsWorstDays: worst, docsTone: worst < 0 ? 'critical' : worst < 30 ? 'warning' : 'normal', blocked: S.docsBlocked(w, v),
    healthPct: Math.round(100 - risk.p * 100),
  };
}

const woRow = (w, o) => ({
  id: o.id, vehicleId: o.vehicleId, plate: S.vehicleOf(w, o.vehicleId).plate, plant: o.plant, plantName: byId[o.plant].name, type: o.type, status: o.status, priority: o.priority,
  reason: o.reason, createdAt: o.createdAt, scheduledFor: o.scheduledFor, doneAt: o.doneAt, inWorkshop: o.inWorkshop,
});

const matchPlant = (q) => (x) => !q.plant || x.plant === q.plant;
const RISK_ORDER = { high: 0, medium: 1, low: 2 };

/* ── Endpoints ──────────────────────────────────────────────────────────── */
/** Place names for the far end of a lane: a destination city or an inbound material source. */
const FAR_END = (() => {
  const m = {};
  for (const d of D.DESTINATIONS) m[d.id] = { name: d.name, kind: 'city', lat: d.lat, lng: d.lng };
  for (const list of Object.values(D.SOURCES)) for (const s of list) m[s.id] = { name: s.name, kind: 'source', lat: s.lat, lng: s.lng };
  return m;
})();
const DAY_MIN = 1440;

/**
 * One row per lane (plant ↔ destination or inbound source) with what the Live tracking map draws and the lane panel quotes. Geometry is not in it (it is
 * static: GET /fleet/routes). Counts and averages are over the last 24 fleet hours, from the same trips the table lists.
 */
function laneStats(w, q) {
  const own = matchPlant(q);
  const since = w.clock - DAY_MIN;
  const trips = w.trips.filter(own);
  return G.ROAD_KEYS.filter((k) => !q.plant || k.startsWith(`${q.plant}>`)).map((lane) => {
    const [pid, far] = lane.split('>');
    const r = G.route({ id: pid, lat: byId[pid].lat, lng: byId[pid].lng }, { id: far, lat: FAR_END[far].lat, lng: FAR_END[far].lng });
    const here = trips.filter((t) => laneOf(t) === lane);
    const recent = here.filter((t) => t.departedAt != null && t.departedAt >= since);
    const done = recent.filter((t) => t.arrivedAt != null);
    const recorded = done.length ? Math.round(done.reduce((s, t) => s + (t.arrivedAt - t.departedAt), 0) / done.length) : null;
    return {
      id: lane, plant: pid, plantName: byId[pid].name, to: far, toName: FAR_END[far].name, toKind: FAR_END[far].kind, km: round(r.km, 1),
      trips24h: recent.length, delivered24h: done.length,
      avgMin: recorded ?? Math.round((r.km / S.PLAN_KMH) * 60), avgBasis: recorded != null ? 'recorded' : 'planned',
      onRoad: here.filter((t) => !t.done && S.onMap(t)).length,
    };
  });
}

/** Static road geometry for every lane (the one-off OSRM build in roadRoutes.json), fetched once by the map. Never changes while the server runs. */
let geometry = null;
function routeGeometry() {
  if (geometry) return geometry;
  geometry = {
    simulated: true, note: 'Estimated road routes from a routing engine, built once offline. Trucks are simulated; there is no GPS feed.', source: G.ROAD_META.source, generatedAt: G.ROAD_META.generatedAt,
    routes: G.ROAD_KEYS.map((lane) => {
      const [pid, far] = lane.split('>');
      const r = G.route({ id: pid, lat: byId[pid].lat, lng: byId[pid].lng }, { id: far, lat: FAR_END[far].lat, lng: FAR_END[far].lng });
      return { id: lane, plant: pid, to: far, km: round(r.km, 1), pts: r.pts };
    }),
  };
  return geometry;
}

/** Active trips per lifecycle stage (index = stage), the one source of the stage counters. */
const stageCounts = (list) => D.STAGES.map((_, i) => list.filter((t) => !t.done && t.stageIdx === i).length);

function overview(w, q) {
  const own = matchPlant(q);
  const active = w.trips.filter((t) => !t.done && own(t));
  const recent = w.trips.filter((t) => t.done && own(t)).sort((a, b) => b.completedAt - a.completedAt).slice(0, 6);
  const trips = [...active, ...recent].map((t) => tripBrief(w, t));
  const routes = laneStats(w, q);
  const vs = w.vehicles.filter(own);
  const sorted = trips.sort((a, b) => (a.status === 'closed') - (b.status === 'closed') || RISK_ORDER[a.delayRisk] - RISK_ORDER[b.delayRisk] || a.etaMin - b.etaMin);
  return {
    simulated: true, note: NOTE, clock: clockInfo(w), scope: q.plant || null,
    counts: { vehicles: vs.length, onTrip: vs.filter((v) => v.status === 'on_trip').length, idle: vs.filter((v) => v.status === 'idle').length, maintenance: vs.filter((v) => v.status === 'maintenance').length, activeTrips: active.length, onMap: active.filter(S.onMap).length, atPlant: active.filter(S.atPlant).length, byStage: stageCounts(active) },
    atPlantByPlant: Object.fromEntries(Object.keys(byId).map((pid) => [pid, active.filter((t) => S.atPlant(t) && t.plant === pid).length]).filter(([, n]) => n)),
    plants: Object.values(byId).map((p) => ({ id: p.id, name: p.name, lat: p.lat, lng: p.lng, type: p.type })),
    destinations: D.DESTINATIONS.map((d) => ({ id: d.id, name: d.name, state: d.state, lat: d.lat, lng: d.lng })),
    routes, trips: sorted,
  };
}

function tripsList(w, q) {
  const own = matchPlant(q);
  const state = q.state || 'all';
  let list = w.trips.filter(own).filter((t) => (state === 'active' ? !t.done : state === 'done' ? t.done : true));
  list = list.sort((a, b) => (a.done - b.done) || (b.createdAt - a.createdAt));
  const limit = Math.max(Math.min(300, Number(q.limit) || 120), Math.min(300, list.filter((t) => !t.done).length)); // a row limit never cuts off an active trip, so counters and rows agree
  return { simulated: true, note: NOTE, clock: clockInfo(w), total: list.length, stageCounts: stageCounts(w.trips.filter(own)), trips: list.slice(0, limit).map((t) => (q.stages ? { ...tripBrief(w, t), stages: stagesOf(w, t) } : tripBrief(w, t))) };
}

function vehiclesList(w, q) {
  const rows = w.vehicles.filter(matchPlant(q)).filter((v) => !q.status || v.status === q.status).filter((v) => !q.type || v.type === q.type).map((v) => vehicleRow(w, v));
  return { simulated: true, note: NOTE, clock: clockInfo(w), total: rows.length, vehicles: rows };
}

function vehicleDetail(w, v) {
  return {
    ...vehicleRow(w, v), simulated: true, note: NOTE, clock: clockInfo(w),
    trips: w.trips.filter((t) => t.vehicleId === v.id).sort((a, b) => b.createdAt - a.createdAt).slice(0, 8).map((t) => tripBrief(w, t)),
    workOrders: w.wos.filter((o) => o.vehicleId === v.id).sort((a, b) => b.createdAt - a.createdAt).map((o) => woRow(w, o)),
  };
}

function ordersList(w, q) {
  const own = matchPlant(q);
  const row = (o) => {
    const c = o.status === 'ready' ? S.candidates(w, o, o.trucksLeft) : [];
    // No truck free right now: name the ones that will be, and when.
    const want = o.pack === 'Bulk' ? 'bulk' : 'bag';
    const next = o.status === 'ready' && c.length < o.trucksLeft
      ? w.vehicles.filter((v) => v.plant === o.plant && v.type === want && v.status !== 'idle' && !S.docsBlocked(w, v))
        .map((v) => ({ v, min: S.freeIn(w, v) })).sort((a, b) => a.min - b.min).slice(0, o.trucksLeft - c.length)
      : [];
    const stock = Math.round(w.stock[o.plant][o.grade]?.t || 0);
    const dest = D.destById[o.destId];
    return {
      id: o.id, plant: o.plant, plantName: byId[o.plant].name, grade: o.grade, pack: o.pack, trucks: o.trucks, trucksLeft: o.trucksLeft, tonnes: o.tonnes,
      dest: { id: dest.id, name: dest.name, state: dest.state }, customer: o.customer, createdAt: o.createdAt, dueAt: o.dueAt, holdMin: o.holdMin, status: o.status,
      readyT: stock, matched: stock >= o.tonnes, waitReason: o.status === 'ready' ? o.waitReason : null, releasedAt: o.releasedAt, tripIds: o.tripIds,
      nextFree: next.map(({ v, min }) => ({ vehicleId: v.id, plate: v.plate, ratedT: v.ratedT, driver: S.driverOf(w, v.id).name, freeAt: Math.round(w.clock + min), state: v.status === 'maintenance' ? 'in the workshop' : 'on a trip' })),
      suggested: c.map((v) => ({ vehicleId: v.id, plate: v.plate, ratedT: v.ratedT, driver: S.driverOf(w, v.id).name, ownership: v.ownership, hoursToday: round(S.driverOf(w, v.id).hoursToday, 1) })),
    };
  };
  const ready = w.orders.filter((o) => o.status === 'ready' && own(o)).sort((a, b) => a.dueAt - b.dueAt).map(row);
  const released = w.orders.filter((o) => o.status === 'released' && own(o)).sort((a, b) => b.releasedAt - a.releasedAt).slice(0, 10).map(row);
  const stock = Object.entries(w.stock).filter(([p]) => !q.plant || p === q.plant).flatMap(([p, gs]) => Object.entries(gs).map(([g, s]) => ({ plant: p, plantName: byId[p].name, grade: g, readyT: Math.round(s.t), targetT: s.target })));
  return { simulated: true, note: NOTE, clock: clockInfo(w), release: 'Orders are released automatically in the simulation. A dispatcher releasing them by hand (the Group digital lead) is the next step.', ready, released, stock };
}

/**
 * A bay with no tracked truck is usually still loading someone else's: the rest of a plant's dispatch is not in the
 * tracked fleet. Those trucks are derived from the simulated clock (so they are stable between polls) and flagged as such.
 */
function otherCarrier(w, pid, b) {
  const len = Math.round(38 + hrand(`bgl|${pid}|${b.id}`) * 30);
  const slot = Math.floor(w.clock / len);
  const k = `bg|${pid}|${b.id}|${slot}`;
  const into = w.clock - slot * len;
  if (hrand(k) > 0.72 || into > len * 0.9) return null;
  const done = clamp(into / (len * 0.9), 0, 1);
  const bulk = b.kind === 'bulk';
  const targetT = round((bulk ? 28 : 24) + hrand(`${k}|t`) * 4, 1);
  const grades = byId[pid].grades;
  const reg = D.STATE_REG[byId[pid].state];
  return {
    id: null, vehicleId: null, tracked: false, plate: `${reg} ${90 + Math.floor(hrand(`${k}|d`) * 10)} ${'TUVWXYZ'[Math.floor(hrand(`${k}|a`) * 7)]}${'ABCDEFGH'[Math.floor(hrand(`${k}|b`) * 8)]} ${String(1000 + Math.floor(hrand(`${k}|n`) * 8999))}`,
    driver: null, grade: grades[Math.floor(hrand(`${k}|g`) * grades.length)], pack: bulk ? 'Bulk' : 'Bag', targetT, loadedT: round(targetT * done, 1), ratedT: round(targetT / 0.97, 1),
    bags: bulk ? null : Math.round((targetT * done * 1000) / BAG_KG), targetBags: bulk ? null : Math.round((targetT * 1000) / BAG_KG),
    elapsedMin: Math.round(into), plannedMin: Math.round(len * 0.9), ratePerHour: Math.round((targetT * done) / Math.max(1, into) * 60), delayed: false,
  };
}

function loading(w, q) {
  const plants = Object.keys(byId).filter((p) => !q.plant || p === q.plant).map((pid) => {
    const trips = w.trips.filter((t) => t.plant === pid && !t.done && t.kind === 'outbound');
    const bays = w.bays[pid].map((b) => {
      const t = b.tripId ? trips.find((x) => x.id === b.tripId) : null;
      let trip = null;
      if (t && S.stageKey(t) === 'loading') {
        const st = S.tripStage(t); const v = S.vehicleOf(w, t.vehicleId);
        trip = {
          id: t.id, vehicleId: v.id, tracked: true, plate: v.plate, driver: S.driverOf(w, v.id).name, grade: t.grade, pack: t.pack, targetT: t.targetT, loadedT: round(t.loadedT, 1), ratedT: v.ratedT,
          bags: t.pack === 'Bag' ? Math.round((t.loadedT * 1000) / BAG_KG) : null, targetBags: t.pack === 'Bag' ? Math.round((t.targetT * 1000) / BAG_KG) : null,
          elapsedMin: Math.round(S.stageElapsed(w, t)), plannedMin: st.plannedMin, ratePerHour: round((t.loadedT / Math.max(1, S.stageElapsed(w, t))) * 60, 0), delayed: S.stageDelayed(w, t, t.stageIdx),
        };
      }
      if (!trip) trip = otherCarrier(w, pid, b);
      return { id: b.id, name: b.name, kind: b.kind, ratedTph: b.tph, state: trip ? 'loading' : 'idle', trip };
    });
    const queue = trips.filter((t) => ['gate_in', 'tare'].includes(S.stageKey(t))).map((t) => {
      const v = S.vehicleOf(w, t.vehicleId);
      return { id: t.id, plate: v.plate, pack: t.pack, grade: t.grade, stage: D.STAGES[t.stageIdx].label, waitingForBay: !!S.tripStage(t).waiting, elapsedMin: Math.round(S.stageElapsed(w, t)) };
    });
    const after = trips.filter((t) => ['gross', 'invoice', 'gate_out'].includes(S.stageKey(t))).length;
    return { plant: pid, plantName: byId[pid].name, bays, queue, afterLoading: after };
  });
  return { simulated: true, note: NOTE, clock: clockInfo(w), plants };
}

/** Vehicles due for maintenance = vehicles with an open or scheduled work order. The page, the chat and the supervisor's panel all use this. */
function vehiclesDue(w, q = {}) {
  const ids = new Set(w.wos.filter((o) => o.status !== 'done' && matchPlant(q)(o)).map((o) => o.vehicleId));
  return w.vehicles.filter((v) => ids.has(v.id));
}

function maintenance(w, q) {
  const vs = w.vehicles.filter(matchPlant(q)).map((v) => vehicleRow(w, v));
  const wos = w.wos.filter(matchPlant(q)).map((o) => woRow(w, o));
  const open = wos.filter((o) => o.status !== 'done');
  const docs = vs.flatMap((v) => Object.entries(v.docs).map(([k, days]) => ({ vehicleId: v.id, plate: v.plate, plant: v.plant, doc: k, days }))).filter((d) => d.days < 30).sort((a, b) => a.days - b.days);
  return {
    simulated: true, note: NOTE, clock: clockInfo(w),
    summary: {
      vehicles: vs.length, vehiclesDue: vehiclesDue(w, q).length, inWorkshop: vs.filter((v) => v.status === 'maintenance').length, serviceDue: vs.filter((v) => v.serviceTone !== 'normal').length,
      highRisk: vs.filter((v) => v.risk.level === 'high').length, openWorkOrders: open.length, docsExpiring: docs.length, blocked: vs.filter((v) => v.blocked).length,
    },
    vehicles: vs.sort((a, b) => b.risk.p - a.risk.p || a.id.localeCompare(b.id)),
    workOrders: wos.sort((a, b) => (a.status === 'done') - (b.status === 'done') || (a.priority === 'high' ? 0 : 1) - (b.priority === 'high' ? 0 : 1) || b.createdAt - a.createdAt),
    documents: docs,
  };
}

module.exports = { NOTE, laneOf, laneStats, routeGeometry, clockInfo, vehiclesDue, stageCounts, overview, tripsList, tripDetail, tripBrief, vehiclesList, vehicleDetail, vehicleRow, ordersList, loading, maintenance, breakdownRisk };
