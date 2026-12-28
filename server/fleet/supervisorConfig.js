// The Fleet management module's configuration for the supervisor chat engine
// (server/supervisor/engine.js). ONE plain object: everything fleet-specific lives here —
// the draft builder, the suggested questions, which questions need a supervisor's approval,
// and who the supervisors are. The engine itself knows nothing about vehicles.
//
// The draft is built by deterministic rules over the fleet simulation (every number comes
// from server code). With LLM_API_KEY set, a model may only classify a question the rules did
// not understand and re-phrase the text (see ../supervisor/llm.js).

const { PLANTS, byId } = require('../domain/plants');
const S = require('./sim');
const V = require('./views');
const { fleetFacts } = require('./facts');
const { llm, numbersFromDraft } = require('../supervisor/llm');

const NOTE = 'Simulated fleet data: vehicles, drivers, plates, routes and positions are fictional.';

/* ── Draft builder ─────────────────────────────────────────────────────────── */
const pad = (n) => String(n).padStart(2, '0');
function at(w, min) {
  if (min == null) return '—';
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  const d = Math.floor(min / 1440) - Math.floor(w.clock / 1440);
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}${d > 0 ? ` +${d}d` : d < 0 ? ` −${-d}d` : ''}`;
}
const norm = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
const num = (n, d = 0) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: d });
const STAGE_NOW = { ordered: 'waiting to be assigned', assigned: 'assigned and on the way to the gate', gate_in: 'at the gate', tare: 'on the weighbridge (tare)', loading: 'loading', gross: 'on the weighbridge (gross)', invoice: 'having the invoice and e-way bill prepared', gate_out: 'at the exit gate', in_transit: 'in transit', delivered: 'at the destination, unloading', return: 'returning to the plant' };
const STATUS_LABEL = { on_trip: 'On a trip', idle: 'Idle', maintenance: 'In the workshop' };

const INTENTS = ['vehicle', 'trip', 'driver', 'in_transit', 'late', 'free', 'maintenance', 'orders', 'bays', 'kpi', 'unknown'];

function plantIn(q) {
  const l = q.toLowerCase();
  return PLANTS.find((p) => l.includes(p.name.toLowerCase()) || new RegExp(`\\b${p.id.toLowerCase()}\\b`).test(l)) || null;
}

function findVehicles(w, q) {
  const nq = norm(q);
  return w.vehicles.filter((v) => nq.includes(norm(v.plate)) || nq.includes(norm(v.id)));
}
function findDrivers(w, q) {
  const l = q.toLowerCase();
  return w.drivers.filter((d) => l.includes(d.name.toLowerCase()));
}
const PLATE_SHAPE = /\b[A-Za-z]{2}[ -]?\d{2}[ -]?[A-Za-z]{1,3}[ -]?\d{4}\b/g;
const OTHER_ID = /\b(?:TRK|VEH|TRUCK)[- ]?\d{2,6}\b/gi;
const unknownIds = (q) => [...(q.match(PLATE_SHAPE) || []), ...(q.match(OTHER_ID) || [])].map((s) => s.toUpperCase());

function intentOf(w, q) {
  if (/\bTRP-\d+/i.test(q) || /\bDO-\d+/i.test(q)) return /\bDO-\d+/i.test(q) ? 'orders' : 'trip';
  if (findVehicles(w, q).length) return 'vehicle';
  if (findDrivers(w, q).length) return 'driver';
  if (unknownIds(q).length) return 'vehicle'; // names a vehicle we do not have: answered honestly
  const l = q.toLowerCase();
  if (/(mainten|service|tyre|tire|brake|workshop|repair|breakdown|insurance|fitness|permit|work order|health)/.test(l)) return 'maintenance';
  if (/(\blate\b|delay|behind|overdue|at risk)/.test(l) && !/(dispatched|turnaround|utili[sz]ation|kpi)/.test(l)) return 'late';
  if (/(in transit|on the road|on road|moving|running|en route|on trip)/.test(l)) return 'in_transit';
  if (/(\bfree\b|available|idle|spare|next dispatch|ready to go)/.test(l)) return 'free';
  if (/(dispatched|tonnes dispatched|turnaround|utili[sz]ation|kpi|on[- ]time|average loading|how many trucks|fleet size|how many vehicles)/.test(l)) return 'kpi';
  if (/(loading bay|bays|weighbridge|loading)/.test(l)) return 'bays';
  if (/(order|ready to release|release)/.test(l)) return 'orders';
  return 'unknown';
}

const kv = (label, value) => [label, String(value)];

function vehicleCard(w, v) {
  const row = V.vehicleRow(w, v);
  const t = v.tripId ? w.trips.find((x) => x.id === v.tripId) : null;
  const fields = [
    kv('Vehicle', `${v.id} · ${v.typeLabel}`), kv('Plant', row.plantName), kv('Status', STATUS_LABEL[row.status] || row.status),
    kv('Driver', `${row.driver.name} (fictional)`), kv('Driver phone', row.driver.phone), kv('Driver hours today', `${row.driver.hoursToday} h`),
    kv('Rated payload', `${v.ratedT} t`), kv('Tyres / brakes / fuel', `${row.tyrePct}% / ${row.brakePct}% / ${row.fuelPct}%`),
    kv('Next service', row.nextServiceKm < 0 ? `overdue by ${num(-row.nextServiceKm)} km` : `in ${num(row.nextServiceKm)} km`),
    kv('Breakdown risk', `${row.risk.level} (${Math.round(row.risk.p * 100)}%)`),
    kv('Documents', row.docsWorstDays < 0 ? 'one has expired' : `soonest expiry in ${row.docsWorstDays} days`),
  ];
  if (t) fields.push(kv('Trip', t.id));
  return { title: `Vehicle ${v.plate}`, fields };
}
function tripCard(w, t) {
  const b = V.tripBrief(w, t);
  const fields = [
    kv('Trip', `${b.id} · ${b.kind}`), kv('Route', `${b.origin.name} → ${b.dest.name}`), kv('Stage', b.stage.label),
    kv('Load', `${b.loadedT} of ${b.targetT} t · ${b.cargo} · ${b.pack.toLowerCase()}`),
    kv('Distance', `${b.kmDone} of ${b.km} km (${b.progressPct}%)`),
  ];
  if (b.stage.idx < 9) fields.push(kv('ETA', `${at(w, b.etaAt)} (±${Math.round((b.etaHiMin - b.etaLoMin) / 2)} min)`), kv('Promised by', at(w, b.dueAt)), kv('Delay risk', b.delayRisk));
  else fields.push(kv('Arrived', at(w, b.arrivedAt)));
  fields.push(kv('Position', `${b.position.lat}, ${b.position.lng} (simulated)`));
  return { title: `Trip ${t.id}`, fields };
}

function describeTrip(w, t) {
  const b = V.tripBrief(w, t);
  const stage = b.stage.key;
  const parts = [];
  let head = `${b.plate} (${b.vehicleId}) is on trip ${b.id}, ${b.origin.name} to ${b.dest.name}`;
  if (stage === 'completed') head += ', completed: delivered and back at the plant.';
  else if (stage === 'in_transit') head += `: ${num(b.kmDone, 1)} of ${num(b.km, 1)} km done (${b.progressPct}%), in transit.`;
  else if (stage === 'return') head += `, back from delivery and returning to the plant (${num(b.km - b.kmDone, 1)} km to go).`;
  else if (stage === 'delivered') head += `, at the destination and unloading.`;
  else head += `, currently ${STAGE_NOW[stage] || b.stage.label.toLowerCase()}${b.stage.waitingForBay ? ' (waiting for a free loading bay)' : ''}.`;
  parts.push(head);
  parts.push(`Load: ${num(b.loadedT, 1)} t of ${num(b.targetT, 1)} t target, ${b.cargo}, ${b.pack.toLowerCase()}${b.kind === 'inbound' ? ' (inbound material)' : ''}.`);
  if (b.stage.idx < 9) parts.push(`ETA ${at(w, b.etaAt)} (±${Math.round((b.etaHiMin - b.etaLoMin) / 2)} min) against ${at(w, b.dueAt)} promised, delay risk ${b.delayRisk}.`);
  else parts.push(`Arrived ${at(w, b.arrivedAt)}.`);
  parts.push(`Driver ${b.driver.name} (fictional).`);
  return parts.join(' ');
}

function describeVehicle(w, v) {
  const row = V.vehicleRow(w, v);
  const t = v.tripId ? w.trips.find((x) => x.id === v.tripId) : null;
  const parts = [];
  if (t) parts.push(describeTrip(w, t));
  else if (v.status === 'maintenance') parts.push(`${v.plate} (${v.id}) is in the ${row.plantName} workshop until about ${at(w, v.maintUntil)}. Driver ${row.driver.name} (fictional).`);
  else {
    const d = S.driverOf(w, v.id);
    const why = S.eligible(w, v) ? 'It is available for the next dispatch.'
      : S.docsBlocked(w, v) ? 'It is blocked from dispatch: a document has expired.'
        : w.clock < (d.restUntil ?? -Infinity) ? `It cannot be dispatched yet: the driver rests until about ${at(w, d.restUntil)}.`
          : 'It is not dispatchable right now: tyre, brake or service limits.';
    parts.push(`${v.plate} (${v.id}) is idle at ${row.location}. Driver ${row.driver.name} (fictional), ${row.driver.hoursToday} h driven today. ${why}`);
  }
  parts.push(`Tyres ${row.tyrePct}%, brakes ${row.brakePct}%, ${row.nextServiceKm < 0 ? `service overdue by ${num(-row.nextServiceKm)} km` : `next service in ${num(row.nextServiceKm)} km`}, breakdown risk ${row.risk.level}.`);
  return parts.join(' ');
}

const cap = (list, n) => ({ shown: list.slice(0, n), more: Math.max(0, list.length - n) });
const lines = (rows, more) => rows.join('\n') + (more ? `\n…and ${more} more.` : '');

/** The draft for one question. `force` is an intent chosen by the language model for a question the rules did not understand. */
function buildDraft(w, question, force) {
  const q = String(question || '').trim();
  const intent = force && INTENTS.includes(force) ? force : intentOf(w, q);
  const plant = plantIn(q);
  const scope = plant ? ` at ${plant.name}` : '';
  const own = (x) => !plant || x.plant === plant.id;
  const asOf = { min: w.clock, hhmm: V.clockInfo(w).hhmm, label: `Fleet clock ${V.clockInfo(w).hhmm}` };
  const out = (text, used, extra = {}) => ({ intent, answerable: true, text, used, asOf, via: 'rules', ...extra });
  const none = (text) => ({ intent, answerable: false, text, used: [], asOf, via: 'rules' });
  const HELP = 'I can answer from the fleet data about a vehicle or trip (by plate, vehicle id, trip id or driver), which vehicles are in transit, which deliveries may be late, which trucks are free for the next dispatch, which vehicles need maintenance, orders waiting for a truck, loading bays and the fleet KPIs.';

  if (intent === 'vehicle') {
    const vs = findVehicles(w, q);
    if (!vs.length) {
      const ids = unknownIds(q);
      return none(`I could not find ${ids.length ? `a vehicle with the plate or id ${ids[0]}` : 'that vehicle'} in the fleet data (${w.vehicles.length} vehicles are tracked). Please check the plate. A supervisor can still answer by hand.`);
    }
    const list = vs.slice(0, 3);
    return out(list.map((v) => describeVehicle(w, v)).join('\n\n'), list.flatMap((v) => { const t = v.tripId ? w.trips.find((x) => x.id === v.tripId) : null; return [vehicleCard(w, v), ...(t ? [tripCard(w, t)] : [])]; }));
  }
  if (intent === 'driver') {
    const ds = findDrivers(w, q);
    if (!ds.length) return none(`I could not find that driver in the fleet data. ${HELP}`);
    const list = ds.slice(0, 3).map((d) => S.vehicleOf(w, d.vehicleId));
    return out(list.map((v) => `Driver ${S.driverOf(w, v.id).name} (fictional) is assigned to ${v.plate}. ${describeVehicle(w, v)}`).join('\n\n'), list.flatMap((v) => { const t = v.tripId ? w.trips.find((x) => x.id === v.tripId) : null; return [vehicleCard(w, v), ...(t ? [tripCard(w, t)] : [])]; }));
  }
  if (intent === 'trip') {
    const id = (q.match(/\bTRP-\d+/i) || [''])[0].toUpperCase();
    const t = w.trips.find((x) => x.id === id);
    if (!t) return none(`I could not find a trip ${id || ''} in the fleet data. A supervisor can still answer by hand.`);
    return out(describeTrip(w, t), [tripCard(w, t), vehicleCard(w, S.vehicleOf(w, t.vehicleId))]);
  }
  if (intent === 'in_transit') {
    const ts = w.trips.filter((t) => !t.done && S.stageKey(t) === 'in_transit' && own(t)).sort((a, b) => S.eta(w, a).at - S.eta(w, b).at);
    if (!ts.length) return out(`No vehicles are in transit${scope} right now.`, [{ title: 'In transit', fields: [kv('Vehicles', 0)] }]);
    const { shown, more } = cap(ts, 12);
    const rows = shown.map((t) => { const b = V.tripBrief(w, t); return `${b.plate}: ${b.origin.name} to ${b.dest.name}, ${num(b.loadedT, 1)} t ${b.cargo}, ${b.progressPct}% done, ETA ${at(w, b.etaAt)}`; });
    return out(`${ts.length} ${ts.length === 1 ? 'vehicle is' : 'vehicles are'} in transit${scope}:\n${lines(rows, more)}`, [{ title: `In transit (${ts.length})`, fields: ts.slice(0, 20).map((t) => { const b = V.tripBrief(w, t); return kv(b.plate, `${b.id} · ${b.origin.name} → ${b.dest.name} · ETA ${at(w, b.etaAt)} · risk ${b.delayRisk}`); }) }]);
  }
  if (intent === 'late') {
    const act = w.trips.filter((t) => !t.done && t.stageIdx < 9 && own(t)).map((t) => ({ t, e: S.eta(w, t) }));
    const late = act.filter((x) => S.isLate(w, x.t)).sort((a, b) => (b.e.at - b.t.dueAt) - (a.e.at - a.t.dueAt)); // S.isLate: the same rule as the status, the KPI and the panels
    const risk = act.filter((x) => !S.isLate(w, x.t) && x.e.risk === 'medium');
    const row = ({ t, e }) => { const b = V.tripBrief(w, t); return `${b.plate}: ${b.origin.name} to ${b.dest.name}, ETA ${at(w, e.at)} against ${at(w, t.dueAt)} promised${e.at > t.dueAt ? ` (${Math.round(e.at - t.dueAt)} min late)` : ''}, now ${b.stage.label.toLowerCase()}`; };
    const head = late.length ? `${late.length} ${late.length === 1 ? 'delivery is' : 'deliveries are'} predicted to be late${scope}` : `No delivery is predicted to be late${scope}`;
    const tail = risk.length ? `${late.length ? '. ' : ', but '}${risk.length} ${risk.length === 1 ? 'is' : 'are'} at risk of being late` : '';
    const l1 = cap(late, 8); const l2 = cap(risk, 6);
    let text = `${head}${tail}.`;
    if (late.length) text += `\nPredicted late:\n${lines(l1.shown.map(row), l1.more)}`;
    if (risk.length) text += `\nAt risk:\n${lines(l2.shown.map(row), l2.more)}`;
    return out(text, [{ title: 'Delivery outlook', fields: [kv('Active trips checked', act.length), kv('Predicted late', late.length), kv('At risk', risk.length), ...late.slice(0, 8).map(({ t, e }) => kv(S.vehicleOf(w, t.vehicleId).plate, `${t.id} · ETA ${at(w, e.at)} vs ${at(w, t.dueAt)}`))] }]);
  }
  if (intent === 'free') {
    const vs = w.vehicles.filter((v) => own(v) && S.eligible(w, v));
    const idle = w.vehicles.filter((v) => own(v) && v.status === 'idle');
    if (!vs.length) return out(`No truck is free for the next dispatch${scope}: ${idle.length} ${idle.length === 1 ? 'is' : 'are'} idle but resting, blocked by a document, or outside tyre, brake or service limits.`, [{ title: 'Free trucks', fields: [kv('Idle vehicles', idle.length), kv('Dispatchable', 0)] }]);
    const byPlant = {};
    vs.forEach((v) => { (byPlant[v.plant] ||= []).push(v); });
    const rows = Object.entries(byPlant).map(([p, list]) => `${byId[p].name}: ${list.length} (${cap(list, 6).shown.map((v) => `${v.plate} ${v.type}`).join(', ')}${list.length > 6 ? `, +${list.length - 6} more` : ''})`);
    const ready = w.orders.filter((o) => o.status === 'ready' && own(o)).length;
    return out(`${vs.length} ${vs.length === 1 ? 'truck is' : 'trucks are'} free for the next dispatch${scope} (${idle.length - vs.length} more idle but not dispatchable). ${ready} ${ready === 1 ? 'order is' : 'orders are'} waiting for a truck.\n${rows.join('\n')}`,
      [{ title: `Free trucks (${vs.length})`, fields: vs.slice(0, 24).map((v) => kv(v.plate, `${v.id} · ${v.typeLabel} · ${v.ratedT} t · ${byId[v.plant].name}`)) }]);
  }
  if (intent === 'maintenance') {
    const m = V.maintenance(w, { plant: plant ? plant.id : '' });
    const openWo = m.workOrders.filter((o) => o.status !== 'done');
    const due = V.vehiclesDue(w, { plant: plant ? plant.id : '' }); // the same selector as the Maintenance page and the supervisor's panel
    if (!due.length) return out(`No vehicle is due for maintenance${scope} right now: there are no open work orders.`, [{ title: 'Maintenance', fields: [kv('Vehicles checked', m.vehicles.length), kv('Open work orders', 0)] }]);
    const woOf = (v) => openWo.filter((o) => o.vehicleId === v.id);
    const reason = (v) => woOf(v).map((o) => `${o.type.toLowerCase()} (${o.priority}${o.inWorkshop ? ', in the workshop' : ''}): ${o.reason}`).join('; ');
    const { shown, more } = cap(due, 10);
    return out(`${due.length} ${due.length === 1 ? 'vehicle is' : 'vehicles are'} due for maintenance${scope}, with ${openWo.length} open work ${openWo.length === 1 ? 'order' : 'orders'}; ${m.summary.inWorkshop} in the workshop.\n${lines(shown.map((v) => `${v.plate} (${v.id}): ${reason(v)}`), more)}`,
      [{ title: 'Maintenance summary', fields: [kv('Vehicles', m.summary.vehicles), kv('Vehicles due (open work orders)', m.summary.vehiclesDue), kv('Open work orders', m.summary.openWorkOrders), kv('In the workshop', m.summary.inWorkshop), kv('Service due or overdue', m.summary.serviceDue), kv('High breakdown risk', m.summary.highRisk), kv('Documents expiring', m.summary.docsExpiring), ...due.slice(0, 12).map((v) => kv(v.plate, `${v.id} · ${reason(v)}`))] }]);
  }
  if (intent === 'orders') {
    const o = V.ordersList(w, { plant: plant ? plant.id : '' });
    const id = (q.match(/\bDO-\d+/i) || [''])[0].toUpperCase();
    if (id) {
      const row = [...o.ready, ...o.released].find((x) => x.id === id);
      if (!row) return none(`I could not find order ${id} in the recent orders. A supervisor can still answer by hand.`);
      const t = row.status === 'ready' ? `${row.id} (${row.plantName}) is ready to release: ${row.tonnes} t of ${row.grade} ${row.pack.toLowerCase()} to ${row.dest.name}, due ${at(w, row.dueAt)}, ${row.trucksLeft} of ${row.trucks} ${row.trucks === 1 ? 'truck' : 'trucks'} still to assign.` : `${row.id} (${row.plantName}) was released at ${at(w, row.releasedAt)}: ${row.tonnes} t of ${row.grade} to ${row.dest.name}, trips ${row.tripIds.join(', ')}.`;
      return out(t, [{ title: `Order ${row.id}`, fields: [kv('Plant', row.plantName), kv('Grade', `${row.grade} · ${row.pack}`), kv('Tonnes', row.tonnes), kv('Destination', row.dest.name), kv('Due', at(w, row.dueAt)), kv('Status', row.status)] }]);
    }
    const { shown, more } = cap(o.ready, 8);
    const t = o.ready.reduce((s, x) => s + x.tonnes, 0);
    if (!o.ready.length) return out(`No order is waiting for a truck${scope}; ${o.released.length} were released recently.`, [{ title: 'Orders', fields: [kv('Ready to release', 0)] }]);
    return out(`${o.ready.length} ${o.ready.length === 1 ? 'order is' : 'orders are'} ready to release${scope}, ${num(t)} t in all:\n${lines(shown.map((x) => `${x.id}: ${x.tonnes} t ${x.grade} to ${x.dest.name}, due ${at(w, x.dueAt)}, ${x.suggested.length ? `suggested ${x.suggested.map((s) => s.plate).join(', ')}` : 'no truck free yet'}`), more)}`,
      [{ title: `Orders ready (${o.ready.length})`, fields: o.ready.slice(0, 12).map((x) => kv(x.id, `${x.plantName} · ${x.tonnes} t ${x.grade} → ${x.dest.name} · due ${at(w, x.dueAt)}`)) }]);
  }
  if (intent === 'bays') {
    const l = V.loading(w, { plant: plant ? plant.id : '' });
    const rows = l.plants.map((p) => `${p.plantName}: ${p.bays.filter((b) => b.trip).length} of ${p.bays.length} bays loading, ${p.queue.length} ${p.queue.length === 1 ? 'truck' : 'trucks'} waiting at the gate or weighbridge`);
    return out(`Loading bays${scope}:\n${rows.join('\n')}`, [{ title: 'Loading bays', fields: l.plants.map((p) => kv(p.plantName, `${p.bays.filter((b) => b.trip).length}/${p.bays.length} loading · ${p.queue.length} waiting`)) }]);
  }
  if (intent === 'kpi') {
    const F = fleetFacts(plant ? plant.id : ''); const c = F.cards; // the KPI cards' own values, as printed on Live tracking
    const v = (id) => `${c[id].value}${c[id].unit === '%' ? '%' : c[id].unit ? ` ${c[id].unit}` : ''}`;
    const text = `Over the last 24 fleet hours${scope}: ${v('f.dispatched')} trucks dispatched, ${v('f.tonnes')}; average loading ${v('f.loadMin')}; truck turnaround ${v('f.turnaround')}; on-time delivery ${v('f.onTime')}. Now: ${v('f.inTransit')} in transit, ${v('f.delayed')} delayed trips, ${v('f.idle')} idle vehicles, fleet utilisation ${v('f.utilisation')}.`;
    return out(text, [{ title: 'Fleet KPIs (last 24 fleet hours)', fields: ['f.dispatched', 'f.tonnes', 'f.loadMin', 'f.turnaround', 'f.onTime', 'f.inTransit', 'f.delayed', 'f.idle', 'f.utilisation'].map((id) => kv(c[id].label, v(id))) }]);
  }
  return none(`I cannot answer that from the fleet data. ${HELP} A supervisor can still reply by hand.`);
}


async function draftFor(question) {
  const w = S.world();
  let d = buildDraft(w, question);
  if (!process.env.LLM_API_KEY) return d;
  try {
    if (d.intent === 'unknown') {
      const k = (await llm(`Classify a fleet question into exactly one word from: ${INTENTS.filter((x) => x !== 'unknown').join(', ')}, unknown. Reply with the word only.`, question) || '').toLowerCase().replace(/[^a-z_]/g, '');
      if (INTENTS.includes(k) && k !== 'unknown') d = buildDraft(w, question, k);
    }
    if (d.answerable) {
      const p = await llm('Re-phrase this fleet answer as short, clear plain sentences for a dispatcher. Keep every figure, plate and time exactly as given; add no new facts or numbers. No markdown.', d.text);
      if (p && numbersFromDraft(p, d.text)) d = { ...d, text: p, via: 'rules + language model' };
    }
  } catch { /* the rules draft stands */ }
  return d;
}

/** Suggested questions. The plate is a real in-transit vehicle from the live fleet; with none in transit that suggestion is left out. */
function suggestions() {
  const w = S.world();
  const t = w.trips.filter((x) => !x.done && S.stageKey(x) === 'in_transit').sort((a, b) => a.id.localeCompare(b.id))[0];
  const plate = t ? S.vehicleOf(w, t.vehicleId).plate : null;
  return [
    ...(plate ? [`Where is ${plate}?`] : []),
    'Which vehicles are in transit?', 'Which deliveries may be late?', 'Which trucks are free for the next dispatch?', 'Which vehicles need maintenance?',
  ];
}

/** Which questions need a supervisor's approval before the requester sees the answer. Today: every fleet question does. */
const needsApproval = () => true;

module.exports = {
  id: 'fleet',                              // the `module` field on every request
  label: 'Fleet',                            // "Fleet request FR-1001…", "Fleet supervisor replied…", audit wording
  title: 'Fleet management',                 // the module's name in the inbox filter
  idPrefix: 'FR',                            // request ids: FR-1001…
  simulated: true,
  note: NOTE,
  supervisorRoles: ['fleet_manager', 'plant_admin'], // the demo user `fleet`, and the admin
  routes: { inbox: '/fleet/supervisor', chat: '/fleet?chat=1' }, // where notifications send supervisors and requesters
  limits: { maxQuestion: 500, maxOpenPerUser: 5 },
  // delayMin: 3,                            // optional: minutes before an unhandled request is "delayed" (default: engine setting, 3)
  suggestions,
  needsApproval,
  buildDraft,                                // (world, question, forcedIntent?) → draft   (synchronous; used by the tests)
  draft: draftFor,                           // (question) → Promise<draft>               (what the engine calls)
  fmtAt: at,
  numbersFromDraft,
};
