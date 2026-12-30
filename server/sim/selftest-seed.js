// The seeded demo start state (sim/demoSeed.js): earlier approvals, a few Fleet supervisor requests and their audit rows. Everything here is
// SIMULATED history, so it must be marked as such wherever it shows, must not touch the bell, must survive "Reset demo" exactly once (never
// stacking), and must be fully off when seeding is off (DEMO_SEED=0 / the default of every other self-test section).

const http = require('http');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../middleware/auth');
const { audit, notifications } = require('./store');
const DEMO = require('./demo');
const ADV = require('./advisory');
const IMPACT = require('./impact');
const SUP = require('../fleet/supervisor');
const SEED = require('./demoSeed');

module.exports = async function seedChecks(check) {
  console.log('Seeded demo start state');
  const app = require('../app');
  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const api = (p, who) => new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: srv.address().port, path: `/api${p}`, headers: { Authorization: `Bearer ${jwt.sign({ sub: who }, JWT_SECRET)}` } }, (res) => {
      let b = ''; res.on('data', (c) => { b += c; });
      res.on('end', () => { let json = null; try { json = JSON.parse(b); } catch { /* not json */ } resolve({ status: res.statusCode, json }); });
    }).on('error', reject);
  });
  const seededAudit = () => audit.filter((a) => a.seeded);
  try {
    /* Off: nothing seeded anywhere */
    DEMO.enableSeed(false); DEMO.reset();
    check(Object.keys(ADV.ledger).length === 0 && SUP.all().length === 0 && seededAudit().length === 0 && IMPACT.ledger().fleet.approvedLakh === 0 && IMPACT.ledger().fleet.earlierActions === 0, 'seed: with seeding off the ledger, inbox and audit log are not empty');

    /* On */
    DEMO.enableSeed(true); // seeds at once
    const L = IMPACT.ledger();
    check(L.fleet.earlierActions === SEED.EARLIER.reduce((s, e) => s + e.actions, 0) && L.fleet.earlierLakh > 0 && Math.abs(L.fleet.earlierLakh - SEED.EARLIER.reduce((s, e) => s + e.lakh, 0)) < 0.2 && L.fleet.approvedLakh >= L.fleet.earlierLakh, 'seed: the earlier approvals are not in the AI impact ledger');
    check(L.plants.every((p) => p.approvedLakh > 0), 'seed: a plant shows no approved ₹ although every plant has an earlier approval');
    check(L.applied.filter((r) => r.earlier).length === SEED.EARLIER.length && L.applied.every((r) => r.earlier === !!ADV.ledger[r.id]?.earlier), 'seed: the approved-actions rows are not marked as earlier history');
    check(Math.abs(L.fleet.totalLakh - (L.fleet.openLakh + L.fleet.approvedLakh)) < 0.15, 'seed: found is not open + approved with the history in');
    const sa = seededAudit();
    check(sa.length >= SEED.EARLIER.length + 4 && sa.every((a) => a.seeded === true && /^AUD-SEED-|^AUD-/.test(a.id)) && sa.filter((a) => a.action === 'Applied AI recommendation').length === SEED.EARLIER.length, 'seed: the seeded audit rows are missing or not marked seeded');
    check(audit.every((a, i) => i === 0 || String(audit[i - 1].ts) >= String(a.ts)), 'seed: the audit log is not in time order, newest first, with the seeded rows in it');
    check(!notifications.some((n) => /-chat$/.test(n.target?.source || '')), 'seed: seeding put a supervisor notice in the bell');
    check(SUP.all().length === 6 && SUP.all().every((r) => r.seeded === true) && SUP.all().filter((r) => r.status === 'awaiting').length === 2, 'seed: the Fleet inbox is not 4 decided and 2 waiting requests, all marked seeded');

    /* What the screens are given */
    const inbox = await api('/fleet/supervisor/inbox', 'usr-fleet');
    check(inbox.status === 200 && inbox.json.awaiting.length === 2 && inbox.json.history.length === 4 && [...inbox.json.awaiting, ...inbox.json.history].every((r) => r.seeded === true), 'seed: the inbox does not tell the screen which requests are seeded');
    check(inbox.json.counters.approved === 3 && inbox.json.counters.rejected === 1 && inbox.json.counters.awaiting === 2, 'seed: inbox counters do not match 3 approved, 1 rejected, 2 waiting');
    const ex = await api('/executive', 'usr-cxo');
    check(ex.status === 200 && ex.json.impact.earlierLakh === L.fleet.earlierLakh && ex.json.impact.approvedLakh === L.fleet.approvedLakh && ex.json.impact.plants.length === 6, 'seed: the Executive summary does not carry the earlier figure');
    const asCxo = await api('/assigned', 'usr-cxo');
    check(asCxo.status === 200 && asCxo.json.items.find((i) => i.id === 'impact')?.seeded === true, 'seed: the Group head’s Assigned item with the approved figure is not marked as including history');
    const asFleet = await api('/assigned', 'usr-fleet');
    check(asFleet.status === 200 && asFleet.json.items.find((i) => i.id === 'inbox')?.seeded === true, 'seed: the Fleet supervisor’s Assigned inbox item is not marked as seeded');
    const au = await api('/audit', 'usr-admin');
    check(au.status === 200 && au.json.audit.filter((a) => a.seeded).length === seededAudit().length, 'seed: /audit does not return the seeded marker');

    /* Reset puts it back once, never on top */
    const before = { audit: seededAudit().length, reqs: SUP.all().length, lakh: IMPACT.ledger().fleet.approvedLakh, ids: Object.keys(ADV.ledger).sort().join() };
    DEMO.reset(); DEMO.reset();
    check(seededAudit().length === before.audit && SUP.all().length === before.reqs && IMPACT.ledger().fleet.approvedLakh === before.lakh && Object.keys(ADV.ledger).sort().join() === before.ids, 'seed: Reset demo stacked the seeded history instead of restoring it');
    check(SUP.all()[0].id === 'FR-1001' && notifications.length === 0, 'seed: after Reset the request numbers or the bell are not at the start state');

    /* A real decision made on top of the history stays real */
    const open = ADV.list().find((a) => a.status === 'open' && a.actions.length);
    ADV.apply(open.id, 0, { id: 'usr-admin', fullName: 'Arjun Mehta', roleLabel: 'Group digital lead' });
    check(audit.some((a) => a.action === 'Applied AI recommendation' && !a.seeded && a.advisory === open.id) && IMPACT.ledger().fleet.approvedLakh > before.lakh && IMPACT.ledger().fleet.earlierLakh === L.fleet.earlierLakh, 'seed: a real apply is not kept apart from the simulated history');
  } finally {
    srv.close();
    DEMO.enableSeed(false); DEMO.reset(); // the sections after this one expect the empty start
  }
};
