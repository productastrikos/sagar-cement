// Executive summary: one page for the Group head, built only from numbers the app already computes
// (KPI cards, the AI impact ledger, the ranked advisories, per-plant KPI values, the fleet simulation).

const express = require('express');
const { PLANTS } = require('../domain/plants');
const I = require('../kpi/insight');
const { byKpi } = require('../kpi/registry');
const ADV = require('../sim/advisory');
const IMPACT = require('../sim/impact');
const { fleetFacts } = require('../fleet/facts');

const router = express.Router();
const GROUP_KPIS = ['o.output', 'o.util', 'e.sec', 'e.green', 'q.bis28', 'd.completeness']; // six KPIs, all from the Multisite overview
const COMPARE = ['e.sec', 'o.util']; // the two measures for best and worst plant

function rank(id) {
  const def = byKpi[id];
  const rows = PLANTS.map((p) => ({ plant: p.id, name: p.name, value: I.currentValue(def, { plant: p.id }) })).filter((r) => Number.isFinite(r.value));
  rows.sort((a, b) => (def.goodUp ? b.value - a.value : a.value - b.value));
  return { id, label: def.label, unit: def.unit, dp: def.dp, goodUp: !!def.goodUp, best: rows[0] || null, worst: rows[rows.length - 1] || null };
}

router.get('/executive', (req, res) => {
  const LG = IMPACT.ledger();
  const L = LG.fleet;
  const open = ADV.list().filter((a) => a.status === 'open');
  const fm = fleetFacts(); // the Live tracking cards' own values
  res.json({
    simulated: true,
    cards: GROUP_KPIS.map((id) => I.card(id, {})).filter(Boolean),
    impact: { foundLakh: L.totalLakh, approvedLakh: L.approvedLakh, openLakh: L.openLakh, appliedActions: L.appliedActions, earlierActions: L.earlierActions, earlierLakh: L.earlierLakh, plants: LG.plants.map((p) => ({ plant: p.plant, plantName: p.plantName, openLakh: p.openLakh, approvedLakh: p.approvedLakh, totalLakh: p.totalLakh })), basis: 'Estimated monthly impact, before verification' },
    advisories: { open: open.length, critical: open.filter((a) => a.severity === 'critical').length, top: open.slice(0, 3).map((a) => ({ id: a.id, title: a.short || a.title, severity: a.severity, plant: a.plant, plantName: a.plantName, engine: a.engine, confidence: a.confidence, impactLakh: a.impactLakh, route: a.route })) },
    plants: COMPARE.map(rank),
    fleet: { inTransit: fm.inTransit, onTimePct: fm.onTimePct, delayed: fm.delayed, clock: fm.clock },
  });
});

module.exports = router;
