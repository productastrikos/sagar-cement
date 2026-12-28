// "Notify the floor" API. Every rule (who may request, who may approve, never your own alert, nothing sent before approval)
// is enforced in sim/floorAlerts.js on the server. Everything is SIMULATED: no PA system, sign or device is connected.

const express = require('express');
const FA = require('../sim/floorAlerts');
const ADV = require('../sim/advisory');
const { byId } = require('../domain/plants');

const router = express.Router();
const advisory = (id) => ADV.list().find((a) => a.id === id);
const run = (fn) => (req, res) => {
  try { res.json(fn(req)); } catch (e) { res.status(e.status || 500).json({ error: e.status ? e.message : 'Something went wrong on the server. Try again in a moment.', code: e.code }); if (!e.status) console.error(e); }
};
const alertOf = (id) => { const al = FA.find(id); if (!al) throw FA.fail(404, 'Alert not found.', 'not_found'); return al; };

// The log (any signed-in role may read it; a plant manager sees their own plant).
router.get('/floor-alerts', run((req) => ({
  alerts: FA.listFor(req.user, byId[req.query.plant] ? req.query.plant : undefined),
  channels: FA.CHANNELS.map(({ key, label }) => ({ key, label })), simulated: FA.SIMULATED, ackTicks: FA.ACK_TICKS,
  me: { floorRole: FA.floorRole(req.user) },
})));

// What the panel needs for one advisory: areas it names, channels, severities, and the drafted message for a choice.
router.get('/floor-alerts/draft', run((req) => {
  const adv = advisory(req.query.advisory);
  if (!adv) throw FA.fail(404, 'Advisory not found.', 'not_found');
  return FA.draftFor(adv, req.user, req.query);
}));

router.post('/floor-alerts', run((req) => {
  const adv = advisory(req.body?.advisoryId);
  if (!adv) throw FA.fail(404, 'Advisory not found.', 'not_found');
  return FA.view(FA.create(adv, req.user, req.body || {}), req.user);
}));

router.patch('/floor-alerts/:id', run((req) => {
  const al = alertOf(req.params.id);
  return FA.view(FA.update(al, req.user, advisory(al.advisoryId), req.body || {}), req.user);
}));

router.post('/floor-alerts/:id/submit', run((req) => FA.view(FA.submit(alertOf(req.params.id), req.user), req.user)));
router.post('/floor-alerts/:id/approve', run((req) => FA.view(FA.decide(alertOf(req.params.id), req.user, true, req.body?.note), req.user)));
router.post('/floor-alerts/:id/reject', run((req) => FA.view(FA.decide(alertOf(req.params.id), req.user, false, req.body?.reason), req.user)));

module.exports = router;
