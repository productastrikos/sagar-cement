// Fleet checks, called from sim/selftest.js once the engine is up. They use the
// shared `check(ok, message)` so they count in the same pass / fail totals.

const S = require('./sim');
const V = require('./views');
const D = require('./data');
const I = require('../kpi/insight');
const KPI_IDS = require('./kpis').IDS;

module.exports = function fleetSelftest(check) {
  console.log('Fleet management');

  // The fleet is deterministic: two worlds built independently are identical, down to the last order and the stock.
  const a = S.createWorld(); const b = S.createWorld();
  check(S.signature(a) === S.signature(b), 'fleet: two fresh worlds differ (not deterministic)');
  for (let i = 0; i < 40; i++) { S.step(a, false); S.step(b, false); }
  check(S.signature(a) === S.signature(b), 'fleet: worlds diverge after 40 ticks');

  const w = S.createWorld();
  const sig0 = S.signature(w);
  const types = {}; w.vehicles.forEach((v) => { types[v.type] = (types[v.type] || 0) + 1; });
  check(w.vehicles.length === 40 && types.bulk === 16 && types.bag === 16 && types.tipper === 8, `fleet: expected 40 vehicles (16 bulk, 16 bag, 8 tipper), got ${w.vehicles.length} ${JSON.stringify(types)}`);
  check(new Set(w.vehicles.map((v) => v.plate)).size === w.vehicles.length, 'fleet: duplicate plates');
  check(new Set(w.vehicles.map((v) => v.plant)).size === 6, 'fleet: vehicles not spread over the six plants');
  check(w.vehicles.every((v) => v.plate && v.ratedT > 0 && v.odometer > 0 && v.docs.fitness && v.docs.insurance && v.docs.permit && ['Own', 'Contracted'].includes(v.ownership)), 'fleet: a vehicle lacks plate, payload, odometer, documents or ownership');
  check(w.drivers.length === 40 && w.drivers.every((d) => /^\+91 \d\d••• ••\d{3}$/.test(d.phone) && d.name && d.licence && d.safetyScore > 0), 'fleet: drivers need a name, licence, safety score and a masked phone');
  check(w.vehicles.every((v) => /^(TS|AP|MP|OD) 9\d /.test(v.plate)), 'fleet: plates must use the unallocated 90–99 district codes (fictional)');

  // Destinations: about twelve, across the six states.
  const states = new Set(D.DESTINATIONS.map((d) => d.state));
  check(D.DESTINATIONS.length === 12 && ['TG', 'AP', 'KA', 'MH', 'OD', 'MP'].every((s) => states.has(s)), 'fleet: destinations are not 12 cities across TG, AP, KA, MH, OD and MP');

  // "Cement is ready" comes from the plants' output: every grade at every plant has stock, and orders match plant grades.
  const grades = Object.entries(w.stock).every(([p, gs]) => Object.keys(gs).length === require('../domain/plants').byId[p].grades.length && Object.values(gs).every((s) => s.t > 0));
  check(grades, 'fleet: ready cement missing for a plant grade');
  check(w.orders.every((o) => require('../domain/plants').byId[o.plant].grades.includes(o.grade)), 'fleet: an order has a grade the plant does not make');
  const before = Object.values(w.stock.MTP).map((s) => s.t);
  for (let i = 0; i < 12; i++) S.step(w, false);
  check(Object.values(w.stock.MTP).some((s, i) => s.t !== before[i]), 'fleet: ready cement does not move with output');

  // Lifecycle: stages run in order, with non-decreasing times, and never above the rated payload.
  const keys = D.STAGES.map((s) => s.key);
  let inOrder = true; let timesOk = true; let payloadOk = true; let loadedNever = true;
  for (let i = 0; i < 600; i++) S.step(w, false);
  const done = w.trips.filter((t) => t.done);
  check(done.length >= 15, `fleet: only ${done.length} trips completed in the warm-up window`);
  for (const t of w.trips) {
    if (JSON.stringify(t.stages.map((s) => s.key)) !== JSON.stringify(keys)) inOrder = false;
    const started = t.stages.filter((s) => s.startedAt != null);
    for (let i = 0; i < started.length; i++) {
      if (i && started[i].startedAt < started[i - 1].endedAt - 1e-6) timesOk = false;
      if (started[i].endedAt != null && started[i].endedAt < started[i].startedAt) timesOk = false;
    }
    const v = S.vehicleOf(w, t.vehicleId);
    if (t.targetT > v.ratedT || (t.netT != null && t.netT > v.ratedT + 1e-9)) payloadOk = false;
    if (t.loadedT > v.ratedT + 1e-9) loadedNever = false;
  }
  check(inOrder, 'fleet: a trip’s lifecycle stages are not in the specified order');
  check(timesOk, 'fleet: stage timestamps go backwards or overlap');
  check(payloadOk && loadedNever, 'fleet: loaded tonnes exceed the vehicle’s rated payload');
  check(done.every((t) => t.stages.every((s) => s.startedAt != null && s.endedAt != null)), 'fleet: a completed trip has a stage without a start or end time');

  // ETA falls as a trip progresses.
  const w2 = S.createWorld();
  const moving = w2.trips.filter((t) => !t.done && S.stageKey(t) === 'in_transit');
  const eta0 = Object.fromEntries(moving.map((t) => [t.id, S.eta(w2, t).min]));
  const p0 = Object.fromEntries(moving.map((t) => [t.id, t.distDone]));
  for (let i = 0; i < 20; i++) S.step(w2, false);
  const compared = moving.filter((t) => !t.done && S.stageKey(t) === 'in_transit');
  check(compared.length >= 3, `fleet: expected at least 3 trucks still on the road after 20 ticks, got ${compared.length}`);
  check(compared.every((t) => S.eta(w2, t).min < eta0[t.id]), `fleet: ETA did not fall for ${compared.filter((t) => !(S.eta(w2, t).min < eta0[t.id])).map((t) => t.id).join(', ')}`);
  check(compared.every((t) => t.distDone > p0[t.id]), 'fleet: a truck on the road did not move along its route');
  const pt = compared[0]; const pos = S.position(w2, pt);
  check(Number.isFinite(pos.lat) && Number.isFinite(pos.lng), 'fleet: truck position is not a coordinate');
  const ver = V.tripBrief(w2, pt);
  check(ver.etaLoMin < ver.etaMin && ver.etaMin < ver.etaHiMin && ['low', 'medium', 'high'].includes(ver.delayRisk), 'fleet: ETA range does not bracket the ETA, or the delay risk is missing');

  // Bays: one truck at a time, and a loading truck holds exactly its bay.
  const bayTrips = Object.values(w2.bays).flat().filter((x) => x.tripId).map((x) => x.tripId);
  check(new Set(bayTrips).size === bayTrips.length, 'fleet: a truck occupies two bays');

  // Maintenance fields.
  const mt = V.maintenance(w2, {});
  check(mt.vehicles.every((v) => v.tyrePct >= 0 && v.brakePct >= 0 && v.risk && v.docs && v.nextServiceKm != null) && mt.workOrders.some((o) => o.status === 'open' || o.status === 'scheduled') && mt.workOrders.some((o) => o.status === 'done'), 'fleet: maintenance view lacks tyre/brake health, risk, documents or work orders in each state');

  // Reset restores the start state, both directly and through Reset demo.
  const live = S.world();
  const bootSig = S.signature(live);
  for (let i = 0; i < 25; i++) S.tick();
  check(S.signature(S.world()) !== bootSig, 'fleet: the live fleet does not move on engine ticks');
  S.reset();
  check(S.signature(S.world()) === bootSig, 'fleet: reset did not restore the start state');
  check(sig0 === S.signature(S.createWorld()), 'fleet: start state differs from a freshly built world');
  for (let i = 0; i < 10; i++) S.tick();
  require('../sim/demo').reset();
  check(S.signature(S.world()) === bootSig, 'fleet: Reset demo did not restore the fleet start state');

  // KPIs: the card equals the drawer hero, and the registry contract holds.
  for (const id of KPI_IDS) {
    const card = I.card(id); const hero = I.insight(id, { tf: '24H' }).hero.display;
    check(card && card.value === hero, `fleet KPI ${id}: card ${card?.value} ≠ drawer ${hero}`);
  }
  check(KPI_IDS.length === 9, `fleet: expected 9 KPIs, got ${KPI_IDS.length}`);
  const { byKpi } = require('../kpi/registry');
  check(KPI_IDS.every((id) => byKpi[id] && Array.isArray(byKpi[id].th) === ['f.dispatched', 'f.tonnes', 'f.inTransit'].every((x) => x !== id)), 'fleet: KPI thresholds missing where they are meaningful');

  // Read API shapes.
  check(V.overview(S.world(), {}).trips.length > 0 && V.overview(S.world(), {}).routes.length > 0 && V.overview(S.world(), {}).simulated === true, 'fleet: overview lacks trips, routes or the simulated flag');
  check(V.ordersList(S.world(), {}).note.includes('Simulated'), 'fleet: orders payload does not say it is simulated');

  // The supervisor chat and consistency checks are asynchronous (they call a throw-away API), so the caller waits for them.
  return Promise.resolve(require('./selftest-supervisor')(check)).then(() => require('./selftest-consistency')(check));
};
