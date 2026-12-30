// Fleet management API. Mounted at /api/fleet behind requireAuth. The data routes are
// read only and every role can read them; the supervisor chat is the one place that
// writes (a question, and a supervisor's decision). All data is simulated — see README.md.

const express = require('express');
const { byId } = require('../domain/plants');
const I = require('../kpi/insight');
const { byKpi } = require('../kpi/registry');
const S = require('./sim');
const V = require('./views');
const KPI_IDS = require('./kpis').IDS;

const router = express.Router();

const cards = (plant) => KPI_IDS.map((id) => (byKpi[id] ? I.card(id, plant ? { plant } : {}) : null)).filter(Boolean);
const scope = (req, res) => {
  const plant = req.query.plant || '';
  if (plant && !byId[plant]) { res.status(400).json({ error: 'Unknown plant' }); return null; }
  return { ...req.query, plant };
};

// The fleet clock alone: the browser watches it so every fleet panel refreshes on the same tick.
router.get('/clock', (req, res) => res.json(V.clockInfo(S.world())));
router.get('/', (req, res) => {
  const q = scope(req, res); if (!q) return;
  res.json({ ...V.overview(S.world(), q), cards: cards(q.plant) });
});
// Road geometry for every lane: static, so the map fetches it once. Read from the committed roadRoutes.json; no routing service is called.
router.get('/routes', (req, res) => { res.set('Cache-Control', 'private, max-age=3600'); res.json(V.routeGeometry()); });
router.get('/trips', (req, res) => { const q = scope(req, res); if (q) res.json(V.tripsList(S.world(), q)); });
router.get('/trips/:id', (req, res) => {
  const w = S.world();
  const t = w.trips.find((x) => x.id === req.params.id);
  if (!t) return res.status(404).json({ error: 'No such trip' });
  return res.json(V.tripDetail(w, t));
});
router.get('/vehicles', (req, res) => { const q = scope(req, res); if (q) res.json(V.vehiclesList(S.world(), q)); });
router.get('/vehicles/:id', (req, res) => {
  const w = S.world();
  const v = S.vehicleOf(w, req.params.id);
  if (!v) return res.status(404).json({ error: 'No such vehicle' });
  return res.json(V.vehicleDetail(w, v));
});
router.get('/orders', (req, res) => { const q = scope(req, res); if (q) res.json({ ...V.ordersList(S.world(), q), cards: cards(q.plant).slice(0, 4) }); });
router.get('/loading', (req, res) => { const q = scope(req, res); if (q) res.json({ ...V.loading(S.world(), q), cards: cards(q.plant).filter((c) => ['f.loadMin', 'f.turnaround', 'f.dispatched', 'f.tonnes'].includes(c.id)) }); });
router.get('/maintenance', (req, res) => { const q = scope(req, res); if (q) res.json(V.maintenance(S.world(), q)); });

/* ── Fleet supervisor chat ─────────────────────────────────────────────────
 * Routes come from the module-agnostic engine (../supervisor), configured for Fleet in ./supervisorConfig.js:
 * POST/GET /chat, GET /supervisor/inbox, POST /supervisor/:id/{approve,edit-approve,reply,reject}.
 * A question is answered by a DRAFT only a supervisor sees; the requester receives the reply once a
 * supervisor has decided. Nothing in a requester's responses comes from the draft. */
require('./supervisor'); // registers the Fleet config with the engine
router.use(require('../supervisor/routes')('fleet'));

module.exports = router;
