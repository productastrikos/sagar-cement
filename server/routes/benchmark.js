// Plant benchmark API. Read only: the what-if is a GET that computes from current state and writes nothing,
// so it works for view-only roles too. All figures are SIMULATED and every effect is an ESTIMATE (see sim/benchmark.js).

const express = require('express');
const { byId } = require('../domain/plants');
const B = require('../sim/benchmark');

const router = express.Router();

router.get('/benchmark', (req, res) => res.json(B.benchmark()));

router.get('/benchmark/whatif', (req, res) => {
  const pid = byId[req.query.plant] ? req.query.plant : 'MTP';
  const { tsr, falseAir, pf, cf } = req.query;
  res.json(B.whatIf(pid, { tsr, falseAir, pf, cf }));
});

module.exports = router;
