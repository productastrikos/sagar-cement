// "Assigned to you": what each role's home page lists as the person's own items. Built only from data the
// app already has (advisories and their actions, the dead-letter queue, the AI impact ledger, the fleet
// simulation, the Fleet supervisor inbox). Nothing here is a new assignment: each role is mapped to
// existing data as described next to it.

const express = require('express');
const ADV = require('../sim/advisory');
const CN = require('../sim/connectivity');
const IMPACT = require('../sim/impact');
const { fleetFacts } = require('../fleet/facts');
const SUP = require('../supervisor/engine');
require('../fleet/supervisor'); // registers the Fleet module with the supervisor engine

const router = express.Router();

// The advisory actions name these roles (Electrical engineer, Energy manager, Production planner, Quality manager,
// Process engineer, Electrical maintenance, IT network, Maintenance planner, Reliability engineer, Lab chemist).
// None is the Group head. The management-level ones are the two "manager" roles, so they are what the Group head follows.
const MANAGEMENT_ACTION_ROLES = ['Energy manager', 'Quality manager'];

const lakh = (n) => `₹${(Math.round(n * 10) / 10).toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} lakh`; // always one decimal, as the Executive summary and AI impact pages print it
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const openAdvisories = () => ADV.list().filter((a) => a.status === 'open');
const cap = (items, n, more) => (items.length > n ? [...items.slice(0, n), more(items.length - n)] : items);

function forAdmin() {
  const crit = openAdvisories().filter((a) => a.severity === 'critical');
  const dlq = CN.conn.quarantine.filter((q) => q.status === 'quarantined');
  return {
    note: 'Critical advisories across all plants, and records waiting in the dead-letter queue.',
    items: [
      ...cap(crit.map((a) => ({ id: a.id, tone: 'danger', title: a.short || a.title, detail: `${a.plantName} · ${a.engine} · ${a.confidence}% confidence`, route: a.route, plant: a.plant })),
        4, (n) => ({ id: 'more-critical', tone: 'danger', title: `${n} more critical ${n === 1 ? 'advisory' : 'advisories'}`, detail: 'See the full list', route: '/advisory' })),
      ...(dlq.length ? [{ id: 'dlq', tone: 'warning', title: `${plural(dlq.length, 'record', 'records')} in the dead-letter queue`, detail: 'Held for review; nothing reached the quality models', route: '/connectivity' }] : []),
    ],
  };
}

function forCxo() {
  const rows = openAdvisories().flatMap((a) => a.actions.filter((x) => !x.applied && MANAGEMENT_ACTION_ROLES.includes(x.role)).map((x) => ({ a, x })));
  const L = IMPACT.ledger().fleet;
  return {
    title: 'For your attention', // the Group head follows these; the action owners apply them
    note: 'View only: you follow these; the action owners apply them. Management roles here: Energy manager and Quality manager (the roles named in the advisory actions).',
    items: [
      { id: 'impact', tone: 'info', title: `AI impact: ${lakh(L.totalLakh)} a month found, ${lakh(L.approvedLakh)} approved`, detail: `${plural(L.appliedActions, 'action', 'actions')} applied · estimated, before verification`, route: '/impact', seeded: L.earlierActions > 0 },
      ...cap(rows.map(({ a, x }) => ({ id: x.id, tone: a.severity === 'critical' ? 'danger' : 'warning', title: x.text, detail: `${x.role} · ${a.plantName} · ${a.short || a.title}`, route: '/advisory', plant: a.plant })),
        5, (n) => ({ id: 'more-actions', tone: 'warning', title: `${n} more management ${n === 1 ? 'action' : 'actions'}`, detail: 'See AI advisory', route: '/advisory' })),
    ],
  };
}

function forPlant(user) {
  const pid = user.plantId;
  const mine = openAdvisories().filter((a) => a.plant === pid);
  return {
    note: `Open advisories at ${mine[0]?.plantName || 'your plant'} and the actions they ask for.`,
    items: mine.map((a) => {
      const todo = a.actions.filter((x) => !x.applied);
      return { id: a.id, tone: a.severity === 'critical' ? 'danger' : a.severity === 'high' ? 'warning' : 'info', title: a.short || a.title, detail: todo.length ? todo.slice(0, 2).map((x) => `${x.role}: ${x.text}`).join(' · ') + (todo.length > 2 ? ` · +${todo.length - 2} more` : '') : 'All actions applied', route: a.route, plant: a.plant, severity: a.severity };
    }),
  };
}

function forFleet(user) {
  const facts = fleetFacts(); // the fleet KPI cards' values and the shared maintenance selector, not a recount
  const inbox = SUP.inbox(user, { module: 'fleet' });
  const awaiting = inbox.awaiting.filter((r) => !r.own); // a supervisor cannot decide their own question, so it is not theirs to handle
  const delayedReq = awaiting.filter((r) => r.delayed).length;
  const items = [];
  if (awaiting.length) items.push({ id: 'inbox', tone: delayedReq ? 'danger' : 'warning', title: `${plural(awaiting.length, 'request', 'requests')} awaiting your decision`, detail: delayedReq ? `${delayedReq} delayed: nobody has handled ${delayedReq === 1 ? 'it' : 'them'} in ${inbox.delayMin} min` : 'In the Supervisor inbox', route: '/fleet/supervisor', seeded: awaiting.some((r) => r.seeded) });
  if (facts.delayed) items.push({ id: 'trips', tone: 'danger', title: `${plural(facts.delayed, 'delayed trip', 'delayed trips')}`, detail: 'Predicted to arrive after the promised time', route: '/fleet' });
  if (facts.vehiclesDue) items.push({ id: 'maint', tone: 'warning', title: `${plural(facts.vehiclesDue, 'vehicle', 'vehicles')} due for maintenance`, detail: `${plural(facts.openWorkOrders, 'open work order', 'open work orders')}: service, tyres, brakes or documents`, route: '/fleet/maintenance' });
  return { note: 'Simulated fleet data.', items };
}

const BUILDERS = { plant_admin: forAdmin, cxo: forCxo, plant_manager: forPlant, fleet_manager: forFleet };

router.get('/assigned', (req, res) => {
  const build = BUILDERS[req.user.role];
  if (!build) return res.json({ enabled: false, items: [] }); // other roles have no "Assigned to you" panel
  const out = build(req.user);
  return res.json({ enabled: true, role: req.user.role, roleLabel: req.user.roleLabel, title: 'Assigned to you', ...out });
});

module.exports = router;
module.exports.MANAGEMENT_ACTION_ROLES = MANAGEMENT_ACTION_ROLES;
