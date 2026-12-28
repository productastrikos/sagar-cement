// Smart-factory API: plant command centre, digital twin, facility & utilities
// (BMS), yard & logistics, security & access, and the self-service workspace
// catalogue. Read-only views over the simulation; actions only acknowledge and
// log to the audit trail — nothing writes back to plant systems.

const express = require('express');
const { PLANTS, byId } = require('../domain/plants');
const { PLANT_SITE, ESTIMATED } = require('../domain/site');
const I = require('../kpi/insight');
const { KPIS, byKpi } = require('../kpi/registry');
const FAC = require('../sim/facility');
const YARD = require('../sim/yard');
const SEC = require('../sim/security');
const TWIN = require('../twin');
const IMPACT = require('../sim/impact');
const ASSETS = require('../sim/assets');
const { logAudit } = require('../sim/store');

const router = express.Router();
const plantOf = (q, dflt = 'MTP') => (q.plant && byId[q.plant] ? q.plant : dflt);
const cards = (ids, f) => ids.map((id) => {
  const def = byKpi[id];
  if (!def) return null;
  if (f.plant && def.plants && !def.plants.includes(f.plant)) return null;
  if (f.plant && def.scope === 'integrated' && byId[f.plant].type !== 'integrated') return null;
  return I.card(id, f);
}).filter(Boolean);
const series = (id, p, tf = '24H') => I.insight(id, { tf, filters: { plant: p } })?.series;
const ASSET_NOTE = `Asset condition, days to failure and breakdown costs are simulated; costs are estimates (₹${ASSETS.CONTRIB_RS_PER_T}/t contribution assumed) — not Sagar maintenance data.`;
const head = (p) => ({ plant: p, plantName: byId[p].name, type: byId[p].type, estimated: ESTIMATED });

/* ── Command centre & twin ─────────────────────────────────────────────── */
router.get('/command', (req, res) => {
  const p = plantOf(req.query);
  const c = TWIN.command(p);
  res.json({
    ...head(p),
    cards: cards(['o.output', 'q.bis28', 'e.sec', 'b.zonesInBand', 'y.tat', 'x.camOnline'], { plant: p }),
    ehs: cards(['m.assetHealth', 'm.openWo', 'h.ltiFree', 's.hotWork'], { plant: p }),
    assets: ASSETS.top(p, 5),
    assetNote: ASSET_NOTE,
    ...c,
  });
});

router.get('/twin', (req, res) => res.json(TWIN.view(plantOf(req.query))));

/* ── AI impact ledger ──────────────────────────────────────────────────── */
router.get('/impact', (req, res) => res.json({ ...IMPACT.ledger(), cards: cards(['a.open', 'a.critical', 'a.confidence'], {}) }));

/* ── Facility & utilities ──────────────────────────────────────────────── */
const AREAS = {
  hvac: { title: 'Buildings & HVAC', kpis: ['b.zonesInBand', 'b.labTemp', 'b.labRh', 'b.mccTemp', 'b.hvacKw', 'b.cop'], trend: 'b.labTemp' },
  air: { title: 'Compressed air', kpis: ['u.airP', 'u.airSpec', 'u.airLeak', 'u.airKw'], trend: 'u.airP' },
  cooling: { title: 'Cooling water', kpis: ['u.ctApproach', 'u.cwSupply', 'u.cwCoc', 'u.cwPumpKw'], trend: 'u.ctApproach' },
  power: { title: 'Power quality & DG', kpis: ['u.dgReady', 'u.dgFuel', 'u.upsMin', 'u.voltUnbal', 'pw.pf', 'pw.thd'], trend: 'u.voltUnbal' },
  water: { title: 'Water & emissions', kpis: ['u.waterUse', 'u.reuse', 'u.stpBod', 'u.stackPm', 'u.nox'], trend: 'u.stackPm' },
  fire: { title: 'Fire & life safety', kpis: ['s.hydrantP', 's.detHealth', 's.impairments', 's.hotWork'], trend: 's.hydrantP' },
};
const DETAIL = { hvac: FAC.buildings, air: FAC.air, cooling: FAC.cooling, power: FAC.emergency, water: FAC.water, fire: FAC.fire };

router.get('/utilities', (req, res) => {
  const p = plantOf(req.query);
  const alarms = FAC.alarms(p);
  res.json({
    ...head(p),
    cards: cards(['b.zonesInBand', 'u.airP', 'u.ctApproach', 'u.dgReady', 'u.stackPm', 's.hydrantP'], { plant: p }),
    areas: Object.entries(AREAS).map(([key, a]) => {
      const cs = cards(a.kpis.slice(0, 3), { plant: p });
      const al = alarms.filter((x) => x.area === key);
      return { key, title: a.title, route: `/utilities/${key}`, cards: cs, alarms: al.length, rag: al.some((x) => x.sev === 'critical') ? 'critical' : al.length || cs.some((c) => c.rag === 'warning') ? 'warning' : cs.some((c) => c.rag === 'critical') ? 'critical' : 'normal' };
    }),
    alarms,
    assets: { buildings: PLANT_SITE[p].buildings.length, compressors: PLANT_SITE[p].compressors.length, towers: PLANT_SITE[p].coolingTowers.length, dg: PLANT_SITE[p].dgSets.length, stacks: PLANT_SITE[p].stacks.length, detectors: PLANT_SITE[p].fireZones.reduce((a, z) => a + z.detectors, 0) },
  });
});

router.get('/utilities/:area', (req, res) => {
  const a = AREAS[req.params.area];
  if (!a) return res.status(404).json({ error: `Unknown utility area ${req.params.area}` });
  const p = plantOf(req.query);
  res.json({
    ...head(p), area: req.params.area, title: a.title,
    cards: cards(a.kpis, { plant: p }), detail: DETAIL[req.params.area](p), alarms: FAC.alarms(p).filter((x) => x.area === req.params.area),
    trend: series(a.trend, p), trendLabel: byKpi[a.trend].label, trendUnit: byKpi[a.trend].unit, trendDp: byKpi[a.trend].dp,
  });
});

/* ── Yard & logistics ──────────────────────────────────────────────────── */
router.get('/yard', (req, res) => {
  const p = plantOf(req.query);
  res.json({ ...head(p), cards: cards(['y.queue', 'y.tat', 'y.trucksIn', 'y.wbUtil', 'y.detention', 'y.cover'], { plant: p }), ...YARD.view(p), trendTat: series('y.tat', p) });
});

/* ── Security & access ─────────────────────────────────────────────────── */
const acked = SEC.acked; // lives in sim/security.js so Reset demo can clear it
router.get('/security', (req, res) => {
  const p = plantOf(req.query);
  const v = SEC.view(p);
  v.events.forEach((e) => { if (acked.has(`${p}:${e.id}`) && e.state === 'open') e.state = 'acknowledged'; });
  res.json({ ...head(p), cards: cards(['x.camOnline', 'x.aiEvents', 'x.ppe', 'x.intrusions', 'x.patrol'], { plant: p }), ...v });
});
router.post('/security/events/:id/ack', (req, res) => {
  const p = plantOf(req.body || {});
  acked.add(`${p}:${req.params.id}`);
  logAudit(req.user, 'Acknowledged security event', `${byId[p].name} · ${req.params.id}`);
  res.json({ ok: true });
});

/* ── Workspace catalogue (self-service dashboards) ─────────────────────── */
const GROUP = (route) => ({ '/': 'Production', '/quality': 'Quality', '/prediction': 'Quality', '/genealogy': 'Quality', '/lab': 'Lab & data', '/connectivity': 'Lab & data', '/field': 'Process', '/efficiency': 'Process', '/energy': 'Energy', '/power': 'Energy', '/dispatch': 'Energy', '/advisory': 'Advisory', '/yard': 'Yard & logistics', '/security': 'Security', '/command': 'Maintenance & EHS' }[route] || (route.startsWith('/utilities') ? 'Facility & utilities' : 'Other'));
router.get('/workspace/catalog', (req, res) => {
  res.json({
    kpis: KPIS.map((k) => ({ id: k.id, label: k.label, unit: k.unit, group: GROUP(k.route), route: k.route, icon: k.icon, integratedOnly: k.scope === 'integrated' || (k.plants && k.plants.length < PLANTS.length) })),
    sources: [
      { key: 'bacnet', name: 'BMS controllers', protocol: 'BACnet/IP', example: 'AHU, chiller and room sensors', points: 640 },
      { key: 'modbus', name: 'Utility panels', protocol: 'Modbus TCP', example: 'Compressors, DG sets, fire panel gateway', points: 410 },
      { key: 'opcua', name: 'DCS / PLC', protocol: 'OPC UA', example: 'Kiln, mills, packers', points: 5200 },
      { key: 'mqtt', name: 'IoT sensors', protocol: 'MQTT / Sparkplug B', example: 'Vibration, energy sub-meters, tank levels', points: 380 },
      { key: 'iec61850', name: 'Substation', protocol: 'IEC 61850', example: 'Relays, power-quality analysers', points: 220 },
      { key: 'sap', name: 'SAP S/4HANA', protocol: 'OData', example: 'PM work orders, SD dispatch, MM stock', points: 0 },
      { key: 'vms', name: 'Video management', protocol: 'ONVIF + event API', example: 'Camera health, edge-AI events', points: 0 },
      { key: 'csv', name: 'File upload', protocol: 'CSV / Excel', example: 'Lab registers, survey data', points: 0 },
    ],
  });
});
router.post('/workspace/connect', (req, res) => {
  const { source, name } = req.body || {};
  logAudit(req.user, 'Simulated data-source connection', `${name || source || 'source'} (demo — no live connection made)`);
  res.json({ ok: true, simulated: true });
});

module.exports = router;
