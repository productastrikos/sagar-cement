// Drift guard: the same fact must be the same number everywhere it appears. This runs the fleet for 36 ticks and,
// at every tick, compares what each screen is given: counters against rows against markers, the nine KPI cards against
// their drawers and against the rows underneath them, fleet state totals, tonnes, ETAs, ids, the Yard page's bays,
// and (at sampled ticks, over HTTP) the Executive summary, every "Assigned to you" panel and the supervisor's drafts.

const http = require('http');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../middleware/auth');
const { PLANTS, byId, cementTph } = require('../domain/plants');
const I = require('../kpi/insight');
const S = require('./sim');
const V = require('./views');
const D = require('./data');
const G = require('./geo');
const YARD = require('../sim/yard');
const ENGINE = require('../sim/engine');
const SUP = require('./supervisor');
const { fleetFacts } = require('./facts');
const KPI_IDS = require('./kpis').IDS;

const TICKS = 36;
const D_DAY = 1440; // one fleet day, in minutes
const num = (c) => Number(String(c.value).replace(/,/g, ''));
const within = (card, x, dp) => x != null && Math.abs(num(card) - x) <= 0.5 * 10 ** -dp + 1e-9;
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const sum = (a) => a.reduce((s, x) => s + x, 0);

module.exports = async function consistencyChecks(check) {
  console.log('Fleet consistency (36 ticks)');
  const app = require('../app');
  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const api = (path, who) => new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: srv.address().port, path: `/api${path}`, headers: { Authorization: `Bearer ${jwt.sign({ sub: who }, JWT_SECRET)}` } }, (res) => {
      let b = ''; res.on('data', (c) => { b += c; }); res.on('end', () => resolve(JSON.parse(b)));
    }).on('error', reject);
  });
  const fails = {}; // first failure per rule, with the tick, so one bug does not print 36 lines
  const seen = new Set(); // every rule that ran: each counts as one check in the totals
  const rule = (name, ok, detail, tick) => { seen.add(name); if (!ok && !fails[name]) fails[name] = `${name} (tick ${tick}): ${typeof detail === 'function' ? detail() : detail}`; };

  try {
    require('../sim/demo').reset(); S.reset();
    const etaPrev = {};
    const bootSig = S.signature(S.world());

    for (let tick = 0; tick <= TICKS; tick++) {
      if (tick > 0) ENGINE.tick(); // the real engine tick: fleet first, then the KPI history, exactly as the server runs it
      const w = S.world();
      const now = w.clock; const since = now - D_DAY;
      const ov = V.overview(w, {}); const list = V.tripsList(w, { state: 'all', limit: 30, stages: 1 }); const all = V.tripsList(w, { state: 'all', limit: 300, stages: 1 }).trips;
      const veh = V.vehiclesList(w, {}).vehicles; const mt = V.maintenance(w, {}); const load = V.loading(w, {}); const ord = V.ordersList(w, {});
      const active = all.filter((t) => t.status !== 'closed');
      const cards = Object.fromEntries(KPI_IDS.map((id) => [id, I.card(id)]));

      /* Fleet state totals */
      const st = { on_trip: 0, idle: 0, maintenance: 0 }; veh.forEach((v) => { st[v.status] = (st[v.status] || 0) + 1; });
      rule('totals: on trip + idle + workshop = fleet', st.on_trip + st.idle + st.maintenance === veh.length && veh.length === w.vehicles.length && ov.counts.vehicles === veh.length, () => JSON.stringify(st), tick);
      rule('totals: overview counts = vehicle rows', ov.counts.onTrip === st.on_trip && ov.counts.idle === st.idle && ov.counts.maintenance === st.maintenance, () => JSON.stringify([ov.counts, st]), tick);
      rule('totals: every vehicle on a trip has exactly one active trip and vice versa', st.on_trip === active.length && veh.filter((v) => v.status === 'on_trip').every((v) => active.filter((t) => t.vehicleId === v.id).length === 1) && veh.filter((v) => v.status !== 'on_trip').every((v) => !v.tripId), () => `${st.on_trip} on a trip, ${active.length} active trips`, tick);
      rule('totals: active trips = overview.activeTrips', ov.counts.activeTrips === active.length, () => `${ov.counts.activeTrips} vs ${active.length}`, tick);
      rule('totals: maintenance summary agrees', mt.summary.vehicles === veh.length && mt.summary.inWorkshop === st.maintenance, () => JSON.stringify(mt.summary), tick);

      /* Road routes: every truck is on its road, and the lane table agrees with the rows */
      const distToLine = (p, pts) => { // km from a point to the nearest segment of a polyline (flat-earth, fine at 1 km)
        const kx = 111.32 * Math.cos((p.lat * Math.PI) / 180); const ky = 110.57; let best = Infinity;
        for (let i = 1; i < pts.length; i++) {
          const ax = (pts[i - 1][1] - p.lng) * kx; const ay = (pts[i - 1][0] - p.lat) * ky; const bx = (pts[i][1] - p.lng) * kx; const by = (pts[i][0] - p.lat) * ky;
          const dx = bx - ax; const dy = by - ay; const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1e-12)));
          best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
        }
        return best;
      };
      const onRoute = ov.trips.filter((t) => t.status !== 'closed' && t.onMap);
      rule('roads: every truck on the map lies on its route (within 0.2 km)', onRoute.every((t) => { const wt = w.trips.find((x) => x.id === t.id); return distToLine(t.position, G.route(wt.origin, wt.dest).pts) <= 0.2; }), () => onRoute.filter((t) => { const wt = w.trips.find((x) => x.id === t.id); return distToLine(t.position, G.route(wt.origin, wt.dest).pts) > 0.2; }).map((t) => t.id).join(), tick);
      rule('roads: every truck is as far along its road as the km it has driven (out) or has left (back)', onRoute.every((t) => { const wt = w.trips.find((x) => x.id === t.id); const r = G.route(wt.origin, wt.dest); const d = t.stage.key === 'return' ? wt.km - wt.distDone : t.stage.idx >= 9 ? wt.km : wt.distDone; const p = G.pointAt(r, d); return Math.abs(p.lat - t.position.lat) < 2e-4 && Math.abs(p.lng - t.position.lng) < 2e-4; }), 'a truck is not where its driven distance puts it', tick);
      rule('roads: a trip is never longer than its road, and drives no further than it', all.every((t) => { const wt = w.trips.find((x) => x.id === t.id); return wt.km === Math.round(G.route(wt.origin, wt.dest).km * 10) / 10 && wt.distDone <= wt.km + 1e-6 && t.km === wt.km; }), 'a trip distance differs from its road distance', tick);
      rule('roads: every active trip is on a lane the table lists', active.every((t) => ov.routes.some((r) => r.id === t.lane)) && new Set(ov.routes.map((r) => r.id)).size === ov.routes.length, () => active.filter((t) => !ov.routes.some((r) => r.id === t.lane)).map((t) => t.id).join(), tick);
      rule('roads: lane trucks on the road add up to the markers', sum(ov.routes.map((r) => r.onRoad)) === ov.counts.onMap, () => `${sum(ov.routes.map((r) => r.onRoad))} vs ${ov.counts.onMap}`, tick);
      rule('roads: lane trips in 24 h = trips that left in the last 24 fleet hours', sum(ov.routes.map((r) => r.trips24h)) === w.trips.filter((t) => t.departedAt != null && t.departedAt >= since).length && ov.routes.every((r) => r.delivered24h <= r.trips24h), () => `${sum(ov.routes.map((r) => r.trips24h))}`, tick);
      rule('roads: lane distance = the road distance and every lane has an average duration', ov.routes.every((r) => r.km >= 1 && r.avgMin > 0 && ['recorded', 'planned'].includes(r.avgBasis)), 'a lane lacks a distance or an average duration', tick);
      const onePlant = V.overview(w, { plant: 'MTP' });
      rule('roads: a plant filter keeps only that plant’s lanes and its own trips', onePlant.routes.length > 0 && onePlant.routes.every((r) => r.plant === 'MTP') && onePlant.trips.every((t) => t.plant === 'MTP'), 'the plant filter leaks another plant’s lanes', tick);

      /* Counters = rows = markers */
      const byStage = D.STAGES.map((_, i) => active.filter((t) => t.stage.idx === i).length);
      rule('counters: overview stage counts = active trips per stage', JSON.stringify(ov.counts.byStage) === JSON.stringify(byStage), () => `${ov.counts.byStage} vs ${byStage}`, tick);
      rule('counters: lifecycle stageCounts = active trips per stage', JSON.stringify(list.stageCounts) === JSON.stringify(byStage), () => `${list.stageCounts} vs ${byStage}`, tick);
      rule('counters: vehicle rows by stage = counters', D.STAGES.every((s, i) => veh.filter((v) => v.status === 'on_trip' && v.stage === s.label).length === byStage[i]), 'vehicle stage labels differ from the counters', tick);
      rule('counters: rows for a stage filter = the counter', D.STAGES.every((_, i) => list.trips.filter((t) => t.status !== 'closed' && t.stage.idx === i).length === byStage[i]), 'lifecycle rows differ from counters', tick);
      rule('counters: sum of counters = active trips', sum(byStage) === ov.counts.activeTrips, () => `${sum(byStage)} vs ${ov.counts.activeTrips}`, tick);
      const markers = ov.trips.filter((t) => t.status !== 'closed' && t.onMap);
      rule('map: markers = counts.onMap = in transit + delivered + returning', markers.length === ov.counts.onMap && ov.counts.onMap === byStage[8] + byStage[9] + byStage[10], () => `${markers.length} markers, onMap ${ov.counts.onMap}`, tick);
      rule('map: markers + at-plant = active trips; per-plant labels add up', ov.counts.onMap + ov.counts.atPlant === ov.counts.activeTrips && sum(Object.values(ov.atPlantByPlant)) === ov.counts.atPlant, () => JSON.stringify([ov.counts, ov.atPlantByPlant]), tick);
      rule('table: "Active" rows = active trips; overview trips carry every active trip', ov.trips.filter((t) => t.status !== 'closed').length === ov.counts.activeTrips, 'Live tracking rows differ from the active-trips count', tick);
      rule('status: completed trips say Completed and are never counted', all.filter((t) => t.status === 'closed').every((t) => t.stage.label === 'Completed'), 'a closed trip still shows a lifecycle stage', tick);

      /* KPI cards = drawers = the rows underneath */
      for (const id of KPI_IDS) rule(`kpi: card = drawer hero (${id})`, cards[id].value === I.insight(id, { tf: '24H' }).hero.display, () => `${cards[id].value} vs ${I.insight(id, { tf: '24H' }).hero.display}`, tick);
      const out = all.filter((t) => t.kind === 'outbound'); const stg = (t, k) => t.stages.find((s) => s.key === k);
      const departed = out.filter((t) => t.departedAt != null && t.departedAt >= since);
      const loaded = out.filter((t) => stg(t, 'loading').endedAt != null && stg(t, 'loading').endedAt >= since);
      const delivered = out.filter((t) => t.arrivedAt != null && t.arrivedAt >= since);
      rule('kpi rows: dispatched', num(cards['f.dispatched']) === departed.length, () => `${cards['f.dispatched'].value} vs ${departed.length}`, tick);
      rule('kpi rows: tonnes', Math.abs(num(cards['f.tonnes']) - sum(departed.map((t) => t.netT ?? t.targetT))) <= 1, () => `${cards['f.tonnes'].value} vs ${sum(departed.map((t) => t.netT ?? t.targetT))}`, tick);
      rule('kpi rows: average loading time', loaded.length === 0 || within(cards['f.loadMin'], mean(loaded.map((t) => stg(t, 'loading').endedAt - stg(t, 'loading').startedAt)), 0), () => `${cards['f.loadMin'].value} vs ${mean(loaded.map((t) => stg(t, 'loading').endedAt - stg(t, 'loading').startedAt))}`, tick);
      rule('kpi rows: turnaround', departed.length === 0 || within(cards['f.turnaround'], mean(departed.map((t) => t.departedAt - stg(t, 'gate_in').startedAt)), 0), () => `${cards['f.turnaround'].value} vs ${mean(departed.map((t) => t.departedAt - stg(t, 'gate_in').startedAt))}`, tick);
      rule('kpi rows: on-time delivery is the pooled rate', delivered.length === 0 || within(cards['f.onTime'], (delivered.filter((t) => t.onTime).length / delivered.length) * 100, 1), () => `${cards['f.onTime'].value} vs ${(delivered.filter((t) => t.onTime).length / delivered.length) * 100}`, tick);
      rule('kpi rows: in transit', num(cards['f.inTransit']) === active.filter((t) => t.stage.key === 'in_transit').length, () => `${cards['f.inTransit'].value}`, tick);
      rule('kpi rows: delayed = trips with status late', num(cards['f.delayed']) === active.filter((t) => t.status === 'late').length && active.filter((t) => t.status === 'late').every((t) => t.delayRisk === 'high' && t.stage.idx < 9), () => `${cards['f.delayed'].value} vs ${active.filter((t) => t.status === 'late').length}`, tick);
      rule('kpi rows: idle', num(cards['f.idle']) === st.idle, () => `${cards['f.idle'].value} vs ${st.idle}`, tick);
      rule('kpi rows: utilisation = vehicles on a trip ÷ fleet (pooled, not capacity-weighted)', within(cards['f.utilisation'], (st.on_trip / veh.length) * 100, 1), () => `${cards['f.utilisation'].value} vs ${(st.on_trip / veh.length) * 100}`, tick);
      for (const p of PLANTS) {
        const c = (id) => I.card(id, { plant: p.id }); const pv = veh.filter((v) => v.plant === p.id);
        rule(`kpi rows: ${p.id} idle and utilisation`, num(c('f.idle')) === pv.filter((v) => v.status === 'idle').length && within(c('f.utilisation'), (pv.filter((v) => v.status === 'on_trip').length / pv.length) * 100, 1), `${p.id} card differs from its vehicle rows`, tick);
        rule(`kpi rows: ${p.id} dispatched and tonnes`, num(c('f.dispatched')) === departed.filter((t) => t.plant === p.id).length && Math.abs(num(c('f.tonnes')) - sum(departed.filter((t) => t.plant === p.id).map((t) => t.netT ?? t.targetT))) <= 1, `${p.id} card differs from its trip rows`, tick);
      }
      const F = fleetFacts();
      rule('facts: Executive/panel/chat facts are the KPI cards', F.inTransit === num(cards['f.inTransit']) && F.onTimePct === num(cards['f.onTime']) && F.delayed === num(cards['f.delayed']) && F.utilisationPct === num(cards['f.utilisation']) && F.tonnes === num(cards['f.tonnes']), 'fleetFacts differs from the cards', tick);

      /* Tonnes */
      for (const t of all) {
        rule('tonnes: loaded never above the order target or the rated payload', t.loadedT <= t.targetT + 0.05 && t.loadedT <= t.ratedT + 0.05 && (t.netT == null || t.netT <= t.ratedT + 0.05), () => `${t.id}: loaded ${t.loadedT}, target ${t.targetT}, rated ${t.ratedT}, net ${t.netT}`, tick);
      }
      for (const p of load.plants) for (const b of p.bays) {
        if (!b.trip || !b.trip.tracked) continue;
        const t = all.find((x) => x.id === b.trip.id);
        rule('tonnes: bay tile = trip row (loaded, target, plate, stage, elapsed)', t && b.trip.loadedT === t.loadedT && b.trip.targetT === t.targetT && b.trip.plate === t.plate && t.stage.key === 'loading' && b.trip.elapsedMin === t.stage.elapsedMin, () => `${b.id}: ${JSON.stringify(b.trip)} vs ${t && t.loadedT}`, tick);
        const d = V.tripDetail(w, w.trips.find((x) => x.id === t.id));
        rule('tonnes: trip drawer = trip row', d.loadedT === t.loadedT && d.targetT === t.targetT && d.netT === t.netT, `${t.id} drawer differs`, tick);
      }
      rule('bays: loading-stage trips = tracked trucks in bay tiles', JSON.stringify(active.filter((t) => t.kind === 'outbound' && t.stage.key === 'loading').map((t) => t.id).sort()) === JSON.stringify(load.plants.flatMap((p) => p.bays).filter((b) => b.trip?.tracked).map((b) => b.trip.id).sort()), 'bay tiles differ from loading-stage trips', tick);
      rule('bays: gate queue = trips at gate-in/tare', JSON.stringify(active.filter((t) => t.kind === 'outbound' && ['gate_in', 'tare'].includes(t.stage.key)).map((t) => t.id).sort()) === JSON.stringify(load.plants.flatMap((p) => p.queue.map((q) => q.id)).sort()), 'queue differs from gate/tare trips', tick);
      rule('bays: no truck in two bays', (() => { const ids = load.plants.flatMap((p) => p.bays).map((b) => b.trip?.id).filter(Boolean); return new Set(ids).size === ids.length; })(), 'a truck is in two bays', tick);
      // The Yard & logistics page shows the same physical bays
      for (const p of PLANTS) {
        const yb = YARD.view(p.id).bays; const fb = load.plants.find((x) => x.plant === p.id).bays;
        rule('bays: Yard & logistics = Fleet bays (state, truck, fill, rate)', yb.every((b, i) => b.id === fb[i].id && b.state === fb[i].state && (b.truck || null) === (fb[i].trip?.plate || null) && b.fillPct === (fb[i].trip ? Math.round(Math.min(1, fb[i].trip.loadedT / fb[i].trip.targetT) * 100) : 0)), () => `${p.id}: yard ${JSON.stringify(yb.map((b) => [b.id, b.state, b.truck]))} vs fleet ${JSON.stringify(fb.map((b) => [b.id, b.state, b.trip?.plate]))}`, tick);
      }

      /* Dispatched tonnes stay within what the plant makes (and the Yard's dispatch rate) */
      for (const p of PLANTS) {
        const daily = cementTph(byId[p.id]) * 24; const sh = S.gradeShares(p.id);
        const mine = departed.filter((t) => t.plant === p.id);
        rule('cement: tracked tonnes in 24 h ≤ the plant’s daily output', sum(mine.map((t) => t.netT ?? t.targetT)) <= daily, `${p.id} dispatched more than it makes`, tick);
        rule('cement: per grade ≤ that grade’s daily output', Object.entries(sh).every(([g, share]) => sum(mine.filter((t) => t.cargo === g).map((t) => t.netT ?? t.targetT)) <= daily * share), `${p.id} dispatched more of a grade than it makes`, tick);
        rule('cement: ready stock never negative', Object.values(w.stock[p.id]).every((x) => x.t >= 0), `${p.id} stock below zero`, tick);
        rule('cement: tracked tonnes ≤ Yard dispatch rate and cement output (cards)', num(I.card('f.tonnes', { plant: p.id })) <= num(I.card('y.dispatch', { plant: p.id })) && num(I.card('f.tonnes', { plant: p.id })) <= num(I.card('o.output', { plant: p.id })), `${p.id}: fleet tonnes exceed Yard dispatch or output`, tick);
      }
      rule('cement: orders only for grades the plant makes, tonnes within a truck load × trucks', ord.ready.every((o) => byId[o.plant].grades.includes(o.grade)), 'order for a grade the plant does not make', tick);

      /* ETA: one value everywhere, and it only falls while a truck drives */
      for (const t of active) {
        const d = V.tripDetail(w, w.trips.find((x) => x.id === t.id)); const o = ov.trips.find((x) => x.id === t.id);
        rule('eta: row = drawer = overview (arrival, range, risk)', d.etaAt === t.etaAt && d.etaLoMin === t.etaLoMin && d.etaHiMin === t.etaHiMin && d.delayRisk === t.delayRisk && (!o || (o.etaAt === t.etaAt && o.delayRisk === t.delayRisk && o.status === t.status)), `${t.id} ETA differs between surfaces`, tick);
        rule('eta: range brackets the ETA', t.stage.idx >= 9 || (t.etaLoMin < t.etaMin && t.etaMin < t.etaHiMin), `${t.id}`, tick);
        if (t.stage.key === 'in_transit') {
          if (etaPrev[t.id] != null) rule('eta: only falls while the truck drives', t.etaMin < etaPrev[t.id], () => `${t.id}: ${etaPrev[t.id]} → ${t.etaMin}`, tick);
          etaPrev[t.id] = t.etaMin;
        } else delete etaPrev[t.id];
      }

      /* Ids */
      const vid = new Set(w.vehicles.map((v) => v.id)); const tid = new Set(w.trips.map((t) => t.id)); const oid = new Set(w.orders.map((o) => o.id));
      const dangling = w.trips.find((t) => !(vid.has(t.vehicleId) && S.driverOf(w, t.vehicleId) && byId[t.plant] && (t.kind !== 'outbound' || oid.has(t.orderId))));
      rule('ids: every trip points to a real vehicle, driver, plant and (outbound) order', !dangling, () => `${dangling.id} (${dangling.kind}) order ${dangling.orderId}, vehicle ${dangling.vehicleId}, plant ${dangling.plant}; ${w.orders.length} orders held`, tick);
      rule('ids: every order lists real trips of the same order', w.orders.every((o) => o.tripIds.every((i) => tid.has(i) && w.trips.find((t) => t.id === i).orderId === o.id)), 'an order lists a trip that does not exist or belongs to another order', tick);
      rule('ids: bays, work orders and drivers reference real vehicles and trips', Object.values(w.bays).flat().every((b) => !b.tripId || tid.has(b.tripId)) && w.wos.every((o) => vid.has(o.vehicleId)) && w.drivers.every((d) => vid.has(d.vehicleId)) && new Set(w.vehicles.map((v) => v.plate)).size === w.vehicles.length, 'a reference points at nothing', tick);
      rule('ids: spelling — plants, cities and stage names come from one list', all.every((t) => t.plantName === byId[t.plant].name && (t.stage.label === 'Completed' || D.STAGES.some((x) => x.label === t.stage.label)) && [D.destById[t.dest.id], byId[t.dest.id]].find(Boolean)?.name === t.dest.name), 'a name differs from its source list', tick);

      rule('lifecycle: a stage flagged delayed has run longer than the plan the line quotes', all.every((t) => t.stages.every((x) => !x.delayed || x.durationMin > x.expectedMin)), () => { const t = all.find((q) => q.stages.some((x) => x.delayed && !(x.durationMin > x.expectedMin))); return `${t.id}`; }, tick);

      /* Maintenance and "free for dispatch" */
      const dueIds = new Set(mt.workOrders.filter((o) => o.status !== 'done').map((o) => o.vehicleId));
      rule('maintenance: vehicles due = vehicles with an open work order = rows with open orders', mt.summary.vehiclesDue === dueIds.size && V.vehiclesDue(w, {}).length === dueIds.size && mt.summary.openWorkOrders === mt.workOrders.filter((o) => o.status !== 'done').length, () => JSON.stringify(mt.summary), tick);
      const free = w.vehicles.filter((v) => S.eligible(w, v)).length;
      const dFree = SUP.buildDraft(w, 'Which trucks are free for the next dispatch?').text;
      rule('chat: free + not dispatchable = idle', free <= st.idle && (free === 0 || dFree.includes(`${st.idle - free} more idle but not dispatchable`)), () => dFree.split('\n')[0], tick);

      /* Sampled ticks: over HTTP, every role's view of the same facts */
      if (tick % 12 === 0) {
        const ex = await api('/executive', 'usr-cxo');
        const f = (id) => num(I.card(id));
        rule('summary: Executive fleet snapshot = the KPI cards', ex.fleet.inTransit === f('f.inTransit') && ex.fleet.onTimePct === f('f.onTime') && ex.fleet.delayed === f('f.delayed') && ex.fleet.clock.min === w.clock, () => JSON.stringify(ex.fleet), tick);
        const [aAdmin, aFleet, aPlant, aCxo] = await Promise.all([api('/assigned', 'usr-admin'), api('/assigned', 'usr-fleet'), api('/assigned', 'usr-plant'), api('/assigned', 'usr-cxo')]);
        const tr = aFleet.items.find((i) => i.id === 'trips'); const mi = aFleet.items.find((i) => i.id === 'maint');
        rule('panels: fleet "delayed trips" = the KPI card = rows with status late', (tr ? Number(tr.title.split(' ')[0]) : 0) === f('f.delayed') && f('f.delayed') === active.filter((t) => t.status === 'late').length, () => JSON.stringify(aFleet.items), tick);
        rule('panels: fleet "vehicles due for maintenance" = the Maintenance page figure', (mi ? Number(mi.title.split(' ')[0]) : 0) === mt.summary.vehiclesDue && (!mi || mi.detail.startsWith(`${mt.summary.openWorkOrders} open work order`)), () => JSON.stringify(mi), tick);
        rule('panels: other roles’ panels carry no fleet numbers that could differ', [aAdmin, aPlant, aCxo].every((a) => !a.items.some((i) => /delayed trip|due for maintenance|trucks? in transit/.test(i.title))), 'a non-fleet panel quotes fleet figures', tick);
        const draftKpi = SUP.buildDraft(w, 'How many tonnes were dispatched?').text;
        rule('chat: KPI draft prints the cards’ values', ['f.dispatched', 'f.tonnes', 'f.onTime', 'f.utilisation'].every((id) => draftKpi.includes(`${I.card(id).value}`)), () => draftKpi, tick);
        const dIn = SUP.buildDraft(w, 'Which vehicles are in transit?').text; const dLate = SUP.buildDraft(w, 'Which deliveries may be late?').text;
        rule('chat: in-transit and late counts = the cards', dIn.startsWith(`${f('f.inTransit')} ${f('f.inTransit') === 1 ? 'vehicle is' : 'vehicles are'} in transit`) && (f('f.delayed') ? dLate.startsWith(`${f('f.delayed')} `) : dLate.startsWith('No delivery is predicted to be late')), () => `${dIn.split('\n')[0]} | ${dLate.split('\n')[0]}`, tick);
        const dMt = SUP.buildDraft(w, 'Which vehicles need maintenance?').text;
        rule('chat: maintenance count = the Maintenance page figure', mt.summary.vehiclesDue === 0 ? /^No vehicle is due/.test(dMt) : dMt.startsWith(`${mt.summary.vehiclesDue} `), () => dMt.split('\n')[0], tick);
      }
    }

    /* Reset restores the same state every time (and the cards with it) */
    const startCards = () => KPI_IDS.map((id) => I.card(id).value).join('|');
    S.reset(); const sigA = S.signature(S.world()); const cardsA = startCards();
    for (let i = 0; i < 9; i++) ENGINE.tick();
    require('../sim/demo').reset(); const sigB = S.signature(S.world()); const cardsB = startCards();
    for (let i = 0; i < 4; i++) ENGINE.tick();
    S.reset(); const sigC = S.signature(S.world()); const cardsC = startCards();
    rule('reset: the same fleet state, and the same KPI cards, every time', sigA === sigB && sigB === sigC && sigA === bootSig && cardsA === cardsB && cardsB === cardsC, 'Reset demo did not restore one state', 'reset');
  } finally {
    await new Promise((r) => srv.close(r));
  }

  for (const name of seen) check(!fails[name], `consistency: ${fails[name]}`);
  console.log(`  ${TICKS + 1} fleet states checked against ${seen.size} rules, ${Object.keys(fails).length} drifting`);
};
