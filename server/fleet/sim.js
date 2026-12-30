// Fleet simulation: vehicles, drivers, dispatch orders, trips and maintenance.
//
// SIMULATED end to end. One engine tick (5 s) advances the fleet clock by
// SIM_MIN simulated minutes, so a 6-hour drive takes about 5 minutes on screen.
// Everything is a pure function of the world state and hashed keys (hrand), never
// of Date.now() or the shared random stream, so a fresh boot, a rebuilt world and
// "Reset demo" all land on exactly the same start state.

const { PLANTS, byId, cementTph } = require('../domain/plants');
const { PLANT_SITE } = require('../domain/site');
const { hrand, clamp, round } = require('../sim/util');
const G = require('./geo');
const D = require('./data');

const SIM_MIN = 6; // simulated minutes per 5-second engine tick
const DAY = 1440;
const PREWARM_FROM = -DAY; // the world is run forward from the start of "yesterday"…
const PREWARM_TO = 2040; // …to 10:00 on day 1, which is the start state a demo opens on (chosen for a lively picture: a few late trips, trucks loading)
const WORKSHOP_SLOTS = 1; // vehicles one plant workshop can take at a time
const REST_AFTER_H = 8; // a driver who has driven this many hours today rests before the next trip…
const REST_MIN = 420; // …for this long (minutes) after getting back
// Planned average speed of a loaded truck on Indian national highways, km/h, INCLUDING toll queues, junctions and short stops: what a dispatcher would
// plan with. A vehicle's own base speed is around it (36–43). Distances are ROAD distances (geo.js), so a 200 km lane is about five hours, not four.
const PLAN_KMH = 38;
const TARGET_UTIL = 0.72; // orders arrive at the pace that keeps the plant's trucks about this busy

const plantNode = (pid) => ({ id: pid, name: byId[pid].name, lat: byId[pid].lat, lng: byId[pid].lng, kind: 'plant' });
const cityNode = (d) => ({ id: d.id, name: d.name, state: d.state, stateName: d.stateName, lat: d.lat, lng: d.lng, kind: 'city' });
const sourceNode = (s) => ({ id: s.id, name: s.name, material: s.material, lat: s.lat, lng: s.lng, kind: 'source' });
const nodeById = (id) => (byId[id] ? plantNode(id) : D.destById[id] ? cityNode(D.destById[id]) : Object.values(D.SOURCES).flat().map(sourceNode).find((n) => n.id === id));

const hod = (clock) => (((clock % DAY) + DAY) % DAY) / 60;
const pick = (key, lo, hi) => lo + hrand(key) * (hi - lo);
const gradeShares = (pid) => {
  const gs = byId[pid].grades; const tot = gs.reduce((s, g) => s + D.GRADE_SHARE[g], 0);
  return Object.fromEntries(gs.map((g) => [g, D.GRADE_SHARE[g] / tot]));
};

/* ── Seeding ────────────────────────────────────────────────────────────── */
function plate(pid, n) {
  const reg = D.STATE_REG[byId[pid].state];
  const r = (k) => hrand(`plate|${pid}|${n}|${k}`);
  // District codes 90–99 are not allocated, so these plates cannot belong to a real vehicle.
  return `${reg} ${90 + Math.floor(r('d') * 10)} ${'TUVWXYZ'[Math.floor(r('a') * 7)]}${'ABCDEFGH'[Math.floor(r('b') * 8)]} ${String(1000 + ((Math.floor(r('n') * 8000) + n * 113) % 8999))}`;
}

function seedFleet(w) {
  let n = 0;
  for (const p of PLANTS) {
    const plan = D.FLEET_PLAN[p.id];
    for (const type of ['bulk', 'bag', 'tipper']) {
      for (let i = 1; i <= plan[type]; i++) {
        n += 1;
        const T = D.TYPES[type];
        const id = `${p.id}-${T.code}${i}`;
        const r = (k) => hrand(`veh|${id}|${k}`);
        const odometer = Math.round(90000 + r('odo') * 330000);
        const src = type === 'tipper' ? D.SOURCES[p.id][(i - 1) % D.SOURCES[p.id].length] : null;
        const v = {
          id, plant: p.id, type, typeLabel: T.label, plate: plate(p.id, n), ratedT: T.payload[Math.floor(r('pay') * 3)],
          ownership: r('own') < 0.55 ? 'Own' : 'Contracted', odometer, lastServiceKm: odometer - Math.round(2500 + r('svc') * 11000), serviceEveryKm: 15000,
          fuelPct: round(45 + r('fuel') * 50, 0), tyrePct: round(58 + r('tyre') * 38, 0), brakePct: round(62 + r('brake') * 34, 0),
          wearT: 0.8 + r('wt') * 0.5, wearB: 0.8 + r('wb') * 0.5, baseSpeed: round(36 + r('spd') * 7, 1),
          docs: { fitness: { expiryDay: Math.round(40 + r('fit') * 330) }, insurance: { expiryDay: Math.round(30 + r('ins') * 320) }, permit: { expiryDay: Math.round(35 + r('per') * 260) } },
          status: 'idle', tripId: null, maintUntil: null, idleSince: PREWARM_FROM - Math.round(r('idle') * 90), tripSeq: 0, nodeId: src ? src.id : p.id,
        };
        v.transporter = v.ownership === 'Own' ? 'Sagar fleet (simulated)' : `${D.TRANSPORTERS[Math.floor(r('tr') * D.TRANSPORTERS.length)]} (simulated)`;
        w.vehicles.push(v);
        const dr = {
          id: `DRV-${id}`, vehicleId: id, plant: p.id,
          name: `${D.FIRST[Math.floor(hrand(`drf|${id}`) * D.FIRST.length)]} ${D.LAST[Math.floor(hrand(`drl|${id}`) * D.LAST.length)]}`,
          licence: type === 'tipper' ? 'HGMV' : 'HMV', years: Math.round(3 + hrand(`dry|${id}`) * 21),
          phone: `+91 ${['98', '97', '99', '90', '88', '79'][Math.floor(hrand(`dpp|${id}`) * 6)]}••• ••${String(100 + Math.floor(hrand(`dpn|${id}`) * 899))}`,
          hoursToday: 0, restUntil: null, safetyScore: Math.round(72 + hrand(`dss|${id}`) * 26),
        };
        w.drivers.push(dr);
      }
    }
  }
}

function seedStock(w) {
  for (const p of PLANTS) {
    w.stock[p.id] = {};
    const tpd = cementTph(p) * 24;
    for (const [g, s] of Object.entries(gradeShares(p.id))) {
      const target = Math.round(tpd * s * 0.35);
      w.stock[p.id][g] = { target, t: Math.round(target * (0.85 + hrand(`stk|${p.id}|${g}`) * 0.3)) };
    }
  }
}

function seedBays(w) {
  for (const p of PLANTS) w.bays[p.id] = PLANT_SITE[p.id].yard.bays.map((b) => ({ id: b.id, name: b.name, kind: b.kind, tph: b.tph, tripId: null }));
}

/* ── Helpers ────────────────────────────────────────────────────────────── */
const vehicleOf = (w, id) => w.vehicles.find((v) => v.id === id);
const driverOf = (w, vid) => w.drivers.find((d) => d.vehicleId === vid);
const clockDay = (w) => Math.floor(w.clock / DAY);
const docDays = (w, v, k) => v.docs[k].expiryDay - clockDay(w);
const docsBlocked = (w, v) => Object.keys(v.docs).some((k) => docDays(w, v, k) < 0);
const kmToService = (v) => v.lastServiceKm + v.serviceEveryKm - v.odometer;
const activeWo = (w, v, type) => w.wos.find((o) => o.vehicleId === v.id && o.type === type && o.status !== 'done');
const hasOpenWo = (w, v) => w.wos.some((o) => o.vehicleId === v.id && o.status !== 'done' && o.type !== 'Document renewal');

function eligible(w, v) {
  if (v.status !== 'idle' || docsBlocked(w, v)) return false;
  if (w.clock < (driverOf(w, v.id).restUntil ?? -Infinity)) return false;
  return v.tyrePct >= 25 && v.brakePct >= 25 && kmToService(v) > -500;
}
const score = (w, v) => v.tyrePct * 0.3 + v.brakePct * 0.3 + (100 - driverOf(w, v.id).hoursToday * 8) * 0.2 + (v.ownership === 'Own' ? 5 : 0) - (hasOpenWo(w, v) ? 12 : 0);
function candidates(w, order, n) {
  const want = order.pack === 'Bulk' ? 'bulk' : 'bag';
  return w.vehicles.filter((v) => v.plant === order.plant && v.type === want && eligible(w, v))
    .sort((a, b) => score(w, b) - score(w, a) || a.id.localeCompare(b.id)).slice(0, n);
}

/* ── Orders ─────────────────────────────────────────────────────────────── */
const outboundCount = (pid) => D.FLEET_PLAN[pid].bulk + D.FLEET_PLAN[pid].bag;

const cycleMemo = {};
/** Mean minutes a truck is away for one trip from this plant: load, drive out, unload, drive back. */
function cycleMin(pid) {
  if (cycleMemo[pid]) return cycleMemo[pid];
  const p = byId[pid];
  const near = D.DESTINATIONS.filter((d) => G.haversine(p, d) <= 600); // the destinations pickDestination can choose, weighted the same way
  const wts = near.map((d) => Math.exp(-G.haversine(p, d) / 260)); const tot = wts.reduce((a, b) => a + b, 0);
  const road = near.reduce((a, d, i) => a + (wts[i] / tot) * G.route(plantNode(pid), cityNode(d)).km, 0); // mean ROAD km of a trip from this plant
  cycleMemo[pid] = Math.round(130 + ((2 * road) / PLAN_KMH) * 60 * 1.05);
  return cycleMemo[pid];
}

function pickDestination(pid, key) {
  const p = byId[pid];
  const opts = D.DESTINATIONS.map((d) => ({ d, km: G.haversine(p, d) })).filter((o) => o.km <= 600).map((o) => ({ ...o, wt: Math.exp(-o.km / 260) }));
  const tot = opts.reduce((s, o) => s + o.wt, 0);
  let x = hrand(key) * tot;
  for (const o of opts) { x -= o.wt; if (x <= 0) return o.d; }
  return opts[opts.length - 1].d;
}

function newOrder(w, pid) {
  const seq = (w.orderSeq[pid] = (w.orderSeq[pid] || 0) + 1);
  const k = `ord|${pid}|${seq}`;
  const shares = gradeShares(pid);
  let x = hrand(`${k}|g`); let grade = Object.keys(shares)[0];
  for (const [g, s] of Object.entries(shares)) { x -= s; if (x <= 0) { grade = g; break; } }
  // Packing follows the fleet mix, nudged toward the kind of truck that is actually free (dealers book against what can ship).
  const free = (type) => w.vehicles.filter((v) => v.plant === pid && v.type === type && v.status === 'idle').length;
  const pBulk = 0.5 * (D.FLEET_PLAN[pid].bulk / outboundCount(pid)) + 0.5 * ((free('bulk') + 0.5) / (free('bulk') + free('bag') + 1));
  const bulkOrBag = hrand(`${k}|p`) < pBulk ? 'Bulk' : 'Bag';
  const trucks = hrand(`${k}|t`) < 0.62 ? 1 : 2;
  const dest = pickDestination(pid, `${k}|d`);
  const tonnes = trucks * (bulkOrBag === 'Bulk' ? 30 : 25);
  const km = G.route(plantNode(pid), cityNode(dest)).km;
  const holdMin = Math.round(25 + hrand(`${k}|h`) * 55);
  const o = {
    id: `DO-${w.seq.order++}`, plant: pid, grade, pack: bulkOrBag, trucks, tonnes, destId: dest.id,
    customer: `Stockist ${dest.id}-${String(10 + Math.floor(hrand(`${k}|c`) * 89))} (simulated)`,
    createdAt: w.clock, holdMin, status: 'ready', releasedAt: null, tripIds: [], waitReason: null, trucksLeft: trucks,
    dueAt: Math.round(w.clock + (holdMin + 120 + (km / PLAN_KMH) * 60 + 50) * (1.3 + hrand(`${k}|s`) * 0.4)),
  };
  w.orders.push(o);
}

function generateOrders(w) {
  for (const p of PLANTS) {
    if (w.nextOrderAt[p.id] == null) w.nextOrderAt[p.id] = PREWARM_FROM + Math.round(hrand(`o0|${p.id}`) * 120);
    let guard = 0;
    while (w.clock >= w.nextOrderAt[p.id] && guard++ < 4) {
      const seq = (w.orderSeq[p.id] || 0) + 1;
      const h = hod(w.nextOrderAt[p.id]);
      const night = h < 5 ? 1.9 : h < 6 || h >= 22 ? 1.4 : 1;
      const stock = w.stock[p.id];
      const before = w.orders.length;
      newOrder(w, p.id);
      const o = w.orders[before];
      if (stock[o.grade] && stock[o.grade].t < o.tonnes) { o.waitReason = `Only ${Math.round(stock[o.grade].t)} t of ${o.grade} ready`; }
      w.nextOrderAt[p.id] += Math.round(((1.4 * cycleMin(p.id)) / (outboundCount(p.id) * TARGET_UTIL)) * night * (0.6 + 0.8 * hrand(`oi|${p.id}|${seq}`)));
    }
  }
}

/* ── Trips ──────────────────────────────────────────────────────────────── */
function planStages(t, v) {
  const T = D.TYPES[v.type];
  const r = (k) => hrand(`stg|${t.id}|${k}`);
  const rate = T.rate[0] + r('rate') * (T.rate[1] - T.rate[0]); // t/h at the loading point
  const plan = {
    ordered: 5 + r('o') * 9, assigned: 8 + r('a') * 14, gate_in: 6 + r('gi') * 8, tare: 5 + r('t') * 6,
    loading: (t.targetT / rate) * 60 + 6, gross: 5 + r('g') * 4, invoice: 10 + r('i') * 12, gate_out: 4 + r('go') * 4,
    in_transit: (t.km / (v.baseSpeed * 0.97)) * 60, delivered: 35 + r('d') * 35, return: (t.km / (v.baseSpeed * 1.1)) * 60,
  };
  return D.STAGES.map((s) => {
    const planned = Math.round(plan[s.key]);
    const slow = r(`slow|${s.key}`) < 0.075 && !['in_transit', 'return'].includes(s.key);
    const f = slow ? 1.7 + r(`sf|${s.key}`) * 0.8 : 1 + (r(`j|${s.key}`) - 0.5) * 0.24;
    return { key: s.key, plannedMin: planned, actualMin: ['in_transit', 'return'].includes(s.key) ? null : Math.max(2, Math.round(planned * f)), startedAt: null, endedAt: null };
  });
}

function startTrip(w, v, spec) {
  const id = `TRP-${w.seq.trip++}`;
  const inbound = v.type === 'tipper';
  const origin = inbound ? nodeById(v.nodeId) : plantNode(v.plant);
  const dest = inbound ? plantNode(v.plant) : cityNode(D.destById[spec.order.destId]);
  const route = G.route(origin, dest);
  const T = D.TYPES[v.type];
  const targetT = spec.targetT ?? round(v.ratedT * (0.93 + hrand(`tgt|${id}`) * 0.065), 1);
  const t = {
    id, kind: inbound ? 'inbound' : 'outbound', vehicleId: v.id, plant: v.plant, orderId: spec.order ? spec.order.id : null,
    ref: spec.order ? spec.order.id : `MR-${w.seq.mr++}`, grade: spec.order ? spec.order.grade : origin.material, pack: T.pack,
    material: inbound ? origin.material : null, origin, dest, routeId: route.id, km: round(route.km, 1), targetT, loadedT: 0, netT: null,
    stageIdx: 0, stages: null, distDone: 0, lastMoveAt: null, tfEma: 1, phase: hrand(`ph|${id}`) * 6.28,
    incident: hrand(`inc|${id}`) < 0.25 ? { from: round(0.15 + hrand(`incf|${id}`) * 0.5, 2), to: 0 } : null,
    bayId: null, createdAt: w.clock, dueAt: spec.dueAt, gateInAt: null, loadStartAt: null, loadEndAt: null, departedAt: null, arrivedAt: null, completedAt: null, onTime: null, done: false,
  };
  if (t.incident) t.incident.to = round(t.incident.from + 0.08 + hrand(`inct|${id}`) * 0.12, 2);
  t.stages = planStages(t, v);
  v.status = 'on_trip'; v.tripId = id; v.tripSeq += 1;
  enterStage(w, t, 0, w.clock);
  w.trips.push(t);
  return t;
}

const stageKey = (t) => t.stages[t.stageIdx]?.key;

function freeBay(w, t) {
  const kind = t.pack === 'Bulk' ? 'bulk' : 'bag';
  return w.bays[t.plant].find((b) => b.kind === kind && !b.tripId);
}

function enterStage(w, t, idx, at) {
  t.stageIdx = idx;
  const st = t.stages[idx];
  st.startedAt = at;
  const v = vehicleOf(w, t.vehicleId);
  switch (st.key) {
    case 'gate_in': t.gateInAt = at; break;
    case 'loading':
      t.loadStartAt = at;
      if (t.kind === 'outbound') { const s = w.stock[t.plant][t.grade]; if (s) s.t = Math.max(0, s.t - t.targetT); }
      break;
    case 'gross':
      t.loadEndAt = at; t.loadedT = t.targetT;
      t.netT = round(Math.min(v.ratedT, t.targetT * (0.996 + hrand(`net|${t.id}`) * 0.008)), 2); // weighbridge net, never above rated payload
      if (t.bayId) { const b = w.bays[t.plant].find((x) => x.id === t.bayId); if (b) b.tripId = null; }
      break;
    case 'in_transit': t.departedAt = at; t.lastMoveAt = at; t.distDone = 0; break;
    case 'delivered': t.arrivedAt = at; t.onTime = at <= t.dueAt; break;
    case 'return': t.lastMoveAt = at; t.distDone = 0; break;
    default: break;
  }
}

function finishStage(w, t, at) {
  t.stages[t.stageIdx].endedAt = at;
  if (t.stageIdx + 1 >= t.stages.length) {
    t.done = true; t.completedAt = at;
    const v = vehicleOf(w, t.vehicleId);
    v.status = 'idle'; v.tripId = null; v.idleSince = at; v.nodeId = t.kind === 'inbound' ? t.origin.id : v.plant;
    if (v.fuelPct < 35) v.fuelPct = 90; // refuelled at the depot
    const d = driverOf(w, v.id);
    if (d.hoursToday >= REST_AFTER_H) d.restUntil = at + REST_MIN;
    return;
  }
  enterStage(w, t, t.stageIdx + 1, at);
}

function trafficFactor(t, clock, frac) {
  const h = hod(clock);
  let f = 0.96 + 0.07 * Math.cos(((h - 3) / 24) * 2 * Math.PI) + 0.04 * Math.sin(clock / 97 + t.phase);
  if (t.incident && frac >= t.incident.from && frac <= t.incident.to) f *= 0.55; // a breakdown ahead, a diversion or a long jam
  return clamp(f, 0.3, 1.12);
}

function account(w, v, km, min) {
  v.odometer += km;
  v.fuelPct = Math.max(2, v.fuelPct - km * 0.085);
  v.tyrePct = Math.max(2, v.tyrePct - km * 0.0032 * v.wearT);
  v.brakePct = Math.max(2, v.brakePct - km * 0.0022 * v.wearB);
  driverOf(w, v.id).hoursToday += min / 60;
}

/** Move a trip along its route; returns true when it arrived this tick (and the stage was finished). */
function move(w, t, dir) {
  const v = vehicleOf(w, t.vehicleId);
  const dt = w.clock - t.lastMoveAt;
  if (dt <= 0) return false;
  const frac = t.distDone / t.km;
  const tf = dir === 'out' ? trafficFactor(t, w.clock, frac) : clamp(trafficFactor({ ...t, incident: null }, w.clock, frac), 0.6, 1.1);
  const speed = v.baseSpeed * tf * (dir === 'out' ? 1 : 1.12);
  if (dir === 'out') t.tfEma += 0.3 * (tf - t.tfEma);
  const d = (speed * dt) / 60;
  if (t.distDone + d >= t.km) {
    const need = t.km - t.distDone; const used = (need / speed) * 60;
    account(w, v, need, used);
    t.distDone = t.km; t.lastMoveAt += used;
    finishStage(w, t, t.lastMoveAt);
    return true;
  }
  account(w, v, d, dt);
  t.distDone += d; t.lastMoveAt = w.clock;
  return false;
}

function stepTrip(w, t) {
  for (let guard = 0; guard < 14 && !t.done; guard++) {
    const st = t.stages[t.stageIdx];
    if (st.key === 'in_transit') { if (!move(w, t, 'out')) break; continue; }
    if (st.key === 'return') { if (!move(w, t, 'back')) break; continue; }
    const endAt = st.startedAt + st.actualMin;
    if (st.key === 'loading') t.loadedT = round(Math.min(vehicleOf(w, t.vehicleId).ratedT, t.targetT * clamp((w.clock - st.startedAt) / st.actualMin, 0, 1)), 1);
    if (w.clock < endAt) break;
    if (st.key === 'tare' && t.kind === 'outbound') {
      // Loading needs a free bay of the right kind; until then the truck waits on the weighbridge side.
      const b = freeBay(w, t);
      if (!b) { st.waiting = true; break; }
      b.tripId = t.id; t.bayId = b.id;
      finishStage(w, t, st.waiting ? w.clock : endAt); // the wait is counted inside the tare stage
      continue;
    }
    finishStage(w, t, endAt);
  }
}

function releaseOrders(w) {
  for (const o of w.orders) {
    if (o.status !== 'ready' || w.clock - o.createdAt < o.holdMin) continue;
    const c = candidates(w, o, o.trucksLeft);
    if (!c.length) { o.waitReason = 'No eligible truck free at the plant'; continue; }
    const s = w.stock[o.plant][o.grade];
    if (s && s.t < o.tonnes) { o.waitReason = `Only ${Math.round(s.t)} t of ${o.grade} ready`; continue; }
    // Trucks are assigned as they come free; the order is released once every truck has one.
    c.forEach((v) => { const t = startTrip(w, v, { order: o, dueAt: o.dueAt, targetT: round(Math.min(v.ratedT * 0.995, o.tonnes / o.trucks), 1) }); o.tripIds.push(t.id); });
    o.trucksLeft -= c.length;
    o.waitReason = o.trucksLeft ? `${o.trucks - o.trucksLeft} of ${o.trucks} trucks assigned, waiting for the next free truck` : null;
    if (!o.trucksLeft) { o.status = 'released'; o.releasedAt = w.clock; }
  }
}

function inboundDesk(w) {
  for (const v of w.vehicles) {
    if (v.type !== 'tipper' || !eligible(w, v)) continue;
    if (w.clock - v.idleSince < 30 + hrand(`tg|${v.id}|${v.tripSeq}`) * 80) continue;
    const o = nodeById(v.nodeId); const km = G.route(o, plantNode(v.plant)).km;
    startTrip(w, v, { order: null, dueAt: Math.round(w.clock + (60 + (km / PLAN_KMH) * 60 + 60) * (1.2 + hrand(`td|${v.id}|${v.tripSeq}`) * 0.3)) });
  }
}

/* ── Maintenance ────────────────────────────────────────────────────────── */
const WO_TYPES = {
  'Tyre replacement': { dur: [210, 300], hours: 4 },
  'Brake pad replacement': { dur: [240, 330], hours: 5 },
  'Periodic service': { dur: [420, 540], hours: 8 },
  'Document renewal': { dur: [0, 0], hours: 0 },
};
function addWo(w, v, type, status, priority, reason, scheduledFor = null) {
  const o = { id: `WO-${w.seq.wo++}`, vehicleId: v.id, plant: v.plant, type, status, priority, reason, createdAt: w.clock, scheduledFor, startedAt: null, doneAt: null, inWorkshop: false };
  w.wos.push(o);
  return o;
}

function maintenance(w) {
  for (const v of w.vehicles) {
    // Raise work orders from condition, once per cause.
    if (v.tyrePct < 35 && !activeWo(w, v, 'Tyre replacement')) addWo(w, v, 'Tyre replacement', 'open', v.tyrePct < 28 ? 'high' : 'medium', `Tyre health ${Math.round(v.tyrePct)}%`);
    if (v.brakePct < 35 && !activeWo(w, v, 'Brake pad replacement')) addWo(w, v, 'Brake pad replacement', 'open', v.brakePct < 28 ? 'high' : 'medium', `Brake health ${Math.round(v.brakePct)}%`);
    const ks = kmToService(v);
    if (ks < 900 && !activeWo(w, v, 'Periodic service')) addWo(w, v, 'Periodic service', 'scheduled', ks < 0 ? 'high' : 'low', ks < 0 ? `Service overdue by ${Math.round(-ks)} km` : `Service due in ${Math.round(ks)} km`, w.clock + clamp(Math.round((ks / 280) * DAY), 120, 2 * DAY));
    for (const k of Object.keys(v.docs)) {
      const left = docDays(w, v, k);
      if (left < 15 && !w.wos.some((o) => o.vehicleId === v.id && o.type === 'Document renewal' && o.reason.startsWith(k) && o.status !== 'done')) {
        addWo(w, v, 'Document renewal', 'scheduled', left < 0 ? 'high' : 'medium', `${k} ${left < 0 ? `expired ${-left} d ago` : `expires in ${left} d`}`, w.clock + (left < 0 ? 2 * DAY : Math.max(1, left - 3) * DAY));
      }
    }
  }
  for (const o of w.wos) {
    if (o.status === 'done') continue;
    const v = vehicleOf(w, o.vehicleId);
    if (o.type === 'Document renewal') {
      if (o.scheduledFor <= w.clock) { const k = o.reason.split(' ')[0]; v.docs[k].expiryDay = clockDay(w) + 365; o.status = 'done'; o.doneAt = w.clock; }
      continue;
    }
    if (o.inWorkshop) {
      if (w.clock >= v.maintUntil) {
        if (o.type === 'Tyre replacement') v.tyrePct = 96;
        else if (o.type === 'Brake pad replacement') v.brakePct = 97;
        else { v.lastServiceKm = v.odometer; v.tyrePct = Math.min(100, v.tyrePct + 4); }
        o.status = 'done'; o.doneAt = v.maintUntil; o.inWorkshop = false;
        v.status = 'idle'; v.idleSince = v.maintUntil; v.maintUntil = null;
      }
      continue;
    }
    if (v.status === 'on_trip') {
      if (o.status === 'open') { o.status = 'scheduled'; o.scheduledFor = w.clock + 360; } // planned for when the truck is back
      continue;
    }
    const busy = w.vehicles.filter((x) => x.plant === v.plant && x.status === 'maintenance').length;
    const lead = o.priority === 'high' ? 300 : 600;
    const due = o.status === 'open' ? w.clock - o.createdAt >= lead : o.scheduledFor <= w.clock;
    if (v.status === 'idle' && due && busy < WORKSHOP_SLOTS) {
      const [lo, hi] = WO_TYPES[o.type].dur;
      v.status = 'maintenance'; v.maintUntil = w.clock + Math.round(lo + hrand(`wod|${o.id}`) * (hi - lo));
      o.inWorkshop = true; o.startedAt = w.clock; o.status = 'scheduled';
    }
  }
}

/* ── Stock (ready-to-dispatch cement) ───────────────────────────────────── */
function production(w, live) {
  const PR = live ? require('../sim/process') : null;
  for (const p of PLANTS) {
    const nom = cementTph(p);
    const tph = live && PR.state[p.id] ? PR.state[p.id].cementTph : nom;
    const shares = gradeShares(p.id);
    for (const [g, s] of Object.entries(w.stock[p.id])) {
      const dt = SIM_MIN / 60;
      // Output adds to the silo; everything that leaves untracked (the rest of the plant's dispatch) draws it back toward its target.
      s.t = clamp(s.t + tph * shares[g] * dt - ((nom * shares[g]) / s.target) * s.t * dt, 0, 8000);
    }
  }
}

/* ── World ──────────────────────────────────────────────────────────────── */
function step(w, live = false) {
  w.clock += SIM_MIN; w.ticks += 1;
  if (clockDay(w) !== w.day) { w.day = clockDay(w); w.drivers.forEach((d) => { d.hoursToday = 0; }); }
  production(w, live);
  generateOrders(w);
  for (const t of w.trips) if (!t.done) stepTrip(w, t);
  releaseOrders(w);
  inboundDesk(w);
  maintenance(w);
  // Keep memory bounded: finished trips and orders older than two days drop out.
  if (w.ticks % 50 === 0) {
    w.trips = w.trips.filter((t) => !t.done || w.clock - t.completedAt < 2 * DAY);
    const used = new Set(w.trips.map((t) => t.orderId).filter(Boolean)); // an order stays as long as a trip still names it, so no trip points at an order that is gone
    w.orders = w.orders.filter((o) => o.status === 'ready' || used.has(o.id) || w.clock - (o.releasedAt ?? o.createdAt) < 2 * DAY);
    w.wos = w.wos.filter((o) => o.status !== 'done' || w.clock - o.doneAt < 7 * DAY);
  }
}

/** The demo's maintenance and compliance story, applied to the finished warm-up so it is there at the start state. */
function applyStory(w) {
  const set = (id, fn) => { const v = vehicleOf(w, id); if (v) fn(v); };
  set('MTP-B2', (v) => { v.tyrePct = 29; });
  set('DCP-F1', (v) => { v.brakePct = 27; v.tyrePct = 44; }); // high breakdown risk
  set('GDP-B1', (v) => { v.lastServiceKm = v.odometer - v.serviceEveryKm - 380; }); // service overdue
  set('JJP-B1', (v) => { v.docs.insurance.expiryDay = clockDay(w) + 6; });
  set('JRB-T1', (v) => { v.docs.fitness.expiryDay = clockDay(w) + 11; });
  // Permit expired: blocked from dispatch. Applied to a Bayyavaram flatbed that is parked, so it reads as blocked, not as a truck mid-trip.
  const parked = ['BYV-F2', 'BYV-F1', 'BYV-F3'].map((id) => vehicleOf(w, id)).find((v) => v.status === 'idle') || vehicleOf(w, 'BYV-F2');
  parked.docs.permit.expiryDay = clockDay(w) - 2;
  set('MTP-F3', (v) => { v.tyrePct = 41; });
  // History: a few jobs finished in the last week.
  [['DCP-B2', 'Tyre replacement', 'Tyre health 31%', 1], ['MTP-F1', 'Periodic service', 'Service due in 520 km', 2], ['GDP-F2', 'Brake pad replacement', 'Brake health 33%', 3], ['JJP-F3', 'Periodic service', 'Service due in 300 km', 5], ['BYV-B1', 'Tyre replacement', 'Tyre health 27%', 6]]
    .forEach(([id, type, reason, daysAgo]) => {
      const v = vehicleOf(w, id); if (!v) return;
      const o = addWo(w, v, type, 'done', 'medium', reason); o.createdAt = w.clock - (daysAgo + 1) * DAY; o.doneAt = w.clock - daysAgo * DAY + 300;
    });
  maintenance(w);
}

function createWorld() {
  const w = { clock: PREWARM_FROM, ticks: 0, day: Math.floor(PREWARM_FROM / DAY), vehicles: [], drivers: [], trips: [], orders: [], wos: [], stock: {}, bays: {}, nextOrderAt: {}, orderSeq: {}, seq: { trip: 8100, order: 4400, wo: 5100, mr: 2100 } };
  seedFleet(w); seedStock(w); seedBays(w);
  while (w.clock < PREWARM_TO) step(w, false);
  applyStory(w);
  w.ticks = 0; // ticks since the start state
  return w;
}

/* ── Derived values ─────────────────────────────────────────────────────── */
const tripStage = (t) => t.stages[t.stageIdx];
const stageElapsed = (w, t) => w.clock - tripStage(t).startedAt;

/** ETA to the destination (or 0 once arrived), with a confidence range and delay risk. */
function eta(w, t) {
  if (t.done || t.stageIdx >= 9) return { min: 0, lo: 0, hi: 0, at: t.arrivedAt, risk: 'low', late: !!(t.onTime === false) };
  const v = vehicleOf(w, t.vehicleId);
  let rest = 0;
  const cur = tripStage(t);
  if (cur.key !== 'in_transit') {
    const left = cur.key === 'tare' && w.clock >= cur.startedAt + cur.actualMin ? 10 : Math.max(3, cur.startedAt + cur.actualMin - w.clock);
    rest += left;
    for (let i = t.stageIdx + 1; i < 8; i++) rest += t.stages[i].plannedMin;
  }
  const kmLeft = t.km - (cur.key === 'in_transit' ? t.distDone : 0);
  const sp = v.baseSpeed; // planned speed, not the live traffic: a jam shows up as slower progress (the countdown falls more slowly, the arrival drifts later), but the remaining time itself only ever falls as the truck drives on
  const min = Math.round(rest + (kmLeft / sp) * 60);
  const spread = Math.round(6 + 0.1 * min);
  const at = w.clock + min;
  const risk = at > t.dueAt ? 'high' : at + spread > t.dueAt || t.tfEma < 0.7 ? 'medium' : 'low';
  return { min, lo: min - spread, hi: min + spread, at, risk, late: at > t.dueAt };
}

/** Minutes until a busy vehicle is back at its plant and free (a rough planning figure, not a promise). */
function freeIn(w, v) {
  if (v.status === 'maintenance') return Math.max(0, v.maintUntil - w.clock);
  const t = w.trips.find((x) => x.id === v.tripId);
  if (!t) return 0;
  const back = t.stages[10].plannedMin;
  const k = stageKey(t);
  if (k === 'return') return Math.max(3, ((t.km - t.distDone) / (v.baseSpeed * 1.1)) * 60);
  if (k === 'delivered') { const st = tripStage(t); return Math.max(3, st.startedAt + st.actualMin - w.clock) + back; }
  return eta(w, t).min + 50 + back;
}

function stageDelayed(w, t, i) {
  const st = t.stages[i];
  if (st.startedAt == null) return false;
  const end = st.endedAt ?? w.clock;
  const el = end - st.startedAt;
  if (st.key === 'in_transit') {
    const frac = st.endedAt ? 1 : t.distDone / t.km;
    return el > st.plannedMin * frac * 1.2 + 12;
  }
  if (st.key === 'return') return false;
  return el > st.plannedMin * 1.25 + 2;
}

function position(w, t) {
  const r = G.route(t.origin, t.dest);
  const k = stageKey(t);
  if (k === 'in_transit') return G.pointAt(r, t.distDone);
  if (k === 'return') return G.pointAt(r, t.km - t.distDone);
  if (t.stageIdx >= 9) return G.pointAt(r, t.km);
  return G.pointAt(r, 0);
}

function signature(w) {
  return JSON.stringify({
    v: w.vehicles.map((v) => [v.id, v.plate, v.type, v.ratedT, v.ownership, v.odometer, v.fuelPct, v.tyrePct, v.brakePct, v.status, v.tripId, JSON.stringify(v.docs)]),
    d: w.drivers.map((d) => [d.id, d.name, d.phone, d.hoursToday, d.safetyScore]),
    t: w.trips.map((t) => [t.id, t.stageIdx, round(t.distDone, 2), t.targetT, t.loadedT]),
    o: w.orders.map((o) => [o.id, o.status, o.grade, o.tonnes, o.destId, o.dueAt]),
    s: Object.entries(w.stock).map(([p, g]) => [p, Object.entries(g).map(([k, x]) => [k, round(x.t, 3)])]),
    w: w.wos.map((o) => [o.id, o.status, o.type]),
    c: w.clock,
  });
}

/* ── KPI inputs ─────────────────────────────────────────────────────────── */
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
function metrics(w, pid) {
  if (!w.memo || w.memo.clock !== w.clock) w.memo = { clock: w.clock, by: {} };
  const key = pid || '*';
  if (!w.memo.by[key]) w.memo.by[key] = computeMetrics(w, pid);
  return w.memo.by[key];
}
/** One rule for "late": an active trip (before delivery) whose predicted arrival is after its promised time. Status, KPI, chat, summary and panels all use it. */
const isLate = (w, t) => !t.done && t.stageIdx < 9 && eta(w, t).risk === 'high';
/** One rule for the map: a truck is a marker from gate-out until it is back (in transit, unloading, returning). Everything earlier is "at a plant". */
const onMap = (t) => !t.done && t.stageIdx >= 8;
const atPlant = (t) => !t.done && t.stageIdx < 8;

function computeMetrics(w, pid) {
  const own = (x) => !pid || x.plant === pid;
  const since = w.clock - DAY;
  const trips = w.trips.filter(own);
  const out = trips.filter((t) => t.kind === 'outbound');
  const departed = out.filter((t) => t.departedAt != null && t.departedAt >= since);
  const loaded = out.filter((t) => t.loadEndAt != null && t.loadEndAt >= since);
  const delivered = out.filter((t) => t.arrivedAt != null && t.arrivedAt >= since);
  const vs = w.vehicles.filter(own);
  return {
    dispatched: departed.length,
    tonnes: round(departed.reduce((s, t) => s + (t.netT ?? t.targetT), 0), 1),
    loadMin: mean(loaded.map((t) => t.loadEndAt - t.loadStartAt)),
    turnaround: mean(departed.map((t) => t.departedAt - t.gateInAt)),
    onTime: delivered.length ? (delivered.filter((t) => t.onTime).length / delivered.length) * 100 : null,
    inTransit: trips.filter((t) => !t.done && stageKey(t) === 'in_transit').length,
    delayed: trips.filter((t) => isLate(w, t)).length,
    idle: vs.filter((v) => v.status === 'idle').length,
    utilisation: vs.length ? (vs.filter((v) => v.status === 'on_trip').length / vs.length) * 100 : null,
    // How many rows each pooled rate is the mean of, so the all-plants value is the true fleet-wide rate.
    n: { loadMin: loaded.length, turnaround: departed.length, onTime: delivered.length, utilisation: vs.length },
  };
}

/* ── Live singleton ─────────────────────────────────────────────────────── */
let current = null;
const world = () => current || (current = createWorld());
function init() { current = createWorld(); return current; }
function tick() { step(world(), true); require('../supervisor/engine').tick(); } // the supervisor chat flags requests nobody has handled
function reset() {
  current = createWorld();
  require('../supervisor/engine').reset(); // Reset demo clears the chat and its requests too
  // The KPI cards read the KPI history's "now" point, which is refreshed on the engine tick. Refresh the fleet KPIs now, so right after a
  // reset the cards already show the start state the rows show (not the previous state for up to one tick).
  const { KPIS } = require('../kpi/registry');
  require('../kpi/history').tick(KPIS.filter((k) => k.domainGroup === 'fleet'));
  return current;
}
let startMetrics = null;
/** KPI baselines: the start-state values, from a throwaway world, so history meets the live value at NOW. */
function startKpiValues() {
  if (!startMetrics) { const w = createWorld(); startMetrics = Object.fromEntries(PLANTS.map((p) => [p.id, metrics(w, p.id)])); }
  return startMetrics;
}

module.exports = {
  SIM_MIN, DAY, createWorld, init, tick, reset, step, world, signature, metrics, startKpiValues,
  PLAN_KMH, eta, isLate, onMap, atPlant, freeIn, stageDelayed, stageElapsed, stageKey, tripStage, position, vehicleOf, driverOf, docDays, kmToService, candidates, eligible, docsBlocked, nodeById, plantNode, cityNode,
  hod, gradeShares, WO_TYPES,
};
