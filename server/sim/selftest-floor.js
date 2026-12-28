// "Notify the floor" checks. They go through the REAL app wiring (server/app.js) on an ephemeral port (never 3000, 4000 or 4100),
// so what is tested is what index.js serves: who may request and approve, that nobody approves their own alert, that nothing is
// "sent" before approval, that delivery and acknowledgement arrive after their delay, that Reset clears everything, that every
// step is audited, and that a drafted message holds no figure the advisory does not.

const http = require('http');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../middleware/auth');
const { ROLE_ACCESS } = require('../data/roles');
const { USERS } = require('../data/users');
const { notifications, visibleTo, audit } = require('./store');
const FA = require('./floorAlerts');
const ADV = require('./advisory');
const SC = require('./scenarios');
const DEMO = require('./demo');
const ENGINE = require('./engine');

const nums = (s) => (String(s).match(/\d+(?:\.\d+)?/g) || []);

module.exports = async function floorChecks(check) {
  console.log('Notify the floor');
  const app = require('../app');
  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const api = (method, p, who, body) => new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request({ host: '127.0.0.1', port: srv.address().port, path: `/api${p}`, method, headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${jwt.sign({ sub: who }, JWT_SECRET)}` } : {}) } }, (res) => {
      let b = ''; res.on('data', (c) => { b += c; });
      res.on('end', () => { let json = null; try { json = JSON.parse(b); } catch { /* not json */ } resolve({ status: res.statusCode, json }); });
    });
    req.on('error', reject); if (data) req.write(data); req.end();
  });
  const ADMIN = 'usr-admin'; const CXO = 'usr-cxo'; const PLANT = 'usr-plant'; const FLEET = 'usr-fleet'; const PROCESS = 'usr-process'; const QUALITY = 'usr-quality'; const ENERGY = 'usr-energy';
  const tick = (n = 1) => { for (let i = 0; i < n; i++) ENGINE.tick(); };
  const auditOf = (id) => audit.filter((a) => a.alertId === id).map((a) => a.action);

  try {
    DEMO.reset();
    tick(2);
    const open = ADV.list().filter(FA.eligibleAdvisory);
    const mtp = open.find((a) => a.plant === 'MTP'); const jjp = open.find((a) => a.plant === 'JJP');
    check(!!mtp && !!jjp, 'floor: the demo should open with a critical advisory at Mattampally and at Jajpur');

    /* Role config */
    check(ROLE_ACCESS.plant_admin.floorAlerts === 'approve' && ROLE_ACCESS.plant_manager.floorAlerts === 'approve' && ROLE_ACCESS.process_engineer.floorAlerts === 'request'
      && ['cxo', 'fleet_manager', 'quality_manager', 'energy_manager'].every((r) => ROLE_ACCESS[r].floorAlerts === null), 'floor: role config does not match the brief (admin and plant approve, process requests, nobody else)');

    /* Which advisories qualify */
    const medium = ADV.list().find((a) => a.status === 'open' && !['critical', 'high'].includes(a.severity));
    if (medium) { const r = await api('POST', '/floor-alerts', ADMIN, { advisoryId: medium.id, area: 'plant', channel: 'pa', severity: 'warning', message: 'A calm test message.' }); check(r.status === 409, `floor: a ${medium.severity} advisory should not allow an alert (got ${r.status})`); }

    /* Server-enforced roles */
    const body = (adv, extra = {}) => ({ advisoryId: adv.id, area: 'plant', channel: 'pa', severity: 'warning', message: 'A calm test message for the floor.', ...extra });
    const denied = {};
    for (const [who, label] of [[CXO, 'Group head'], [FLEET, 'fleet supervisor'], [QUALITY, 'quality manager'], [ENERGY, 'energy manager']]) denied[label] = await api('POST', '/floor-alerts', who, body(mtp));
    check(denied['Group head'].status === 403 && denied['Group head'].json.code === 'view_only', 'floor: the Group head must be refused (view only)');
    check(['fleet supervisor', 'quality manager', 'energy manager'].every((l) => denied[l].status === 403 && denied[l].json.code === 'floor_role'), 'floor: fleet, quality and energy roles must be refused');
    check((await api('POST', '/floor-alerts', PLANT, body(jjp))).status === 403, 'floor: the plant manager must not raise an alert for another plant');
    check(FA.alerts.length === 0, 'floor: a refused request left an alert behind');
    check((await api('GET', '/floor-alerts', CXO)).status === 200, 'floor: the log should be readable by the Group head');
    check((await api('GET', '/floor-alerts', FLEET)).status === 403 && (await api('GET', '/live', FLEET)).json.floor.waiting === 0, 'floor: the fleet supervisor has no part in floor alerts, not even to read the log');

    /* A process engineer raises one; it must not move without approval */
    const dr = await api('GET', `/floor-alerts/draft?advisory=${mtp.id}`, PROCESS);
    check(dr.status === 200 && dr.json.canRequest && dr.json.areas.length >= 2 && dr.json.channels.length === 3 && dr.json.message.length > 20 && /Simulated broadcast/.test(dr.json.simulated), 'floor: the draft panel data is incomplete');
    const made = await api('POST', '/floor-alerts', PROCESS, { ...body(mtp, { area: dr.json.defaults.area, severity: dr.json.defaults.severity, message: dr.json.message }), submit: true });
    const id = made.json && made.json.id;
    check(made.status === 200 && made.json.status === 'awaiting_approval' && !made.json.sentAt && made.json.delivery.length === 0, 'floor: a submitted alert must wait for approval');
    tick(6);
    check(FA.find(id).status === 'awaiting_approval' && !FA.find(id).sentAt && FA.find(id).delivery.length === 0 && !FA.find(id).ackAt, 'floor: nothing may be sent, delivered or acknowledged before approval, however many ticks pass');
    check((await api('POST', `/floor-alerts/${id}/approve`, PROCESS, {})).status === 403, 'floor: a requester must not approve their own alert');
    check((await api('POST', `/floor-alerts/${id}/approve`, QUALITY, {})).status === 403 && (await api('POST', `/floor-alerts/${id}/approve`, FLEET, {})).status === 403, 'floor: roles without approval rights must be refused');
    check((await api('POST', `/floor-alerts/${id}/approve`, CXO, {})).status === 403, 'floor: the Group head must not approve');
    check(FA.find(id).status === 'awaiting_approval', 'floor: a refused approval changed the alert');
    check((await api('POST', `/floor-alerts/${id}/reject`, ADMIN, { reason: '' })).status === 400, 'floor: a rejection needs a reason');

    /* Notifications so far: the approvers were told, nobody else */
    const asked = notifications.filter((n) => n.title === 'Floor alert awaiting your approval');
    check(asked.length === 1 && asked[0].target.userIds.sort().join() === [ADMIN, PLANT].sort().join(), 'floor: the approvers (admin and the Mattampally plant manager) should be notified of a new request');

    /* Approve: only now is it sent */
    const ap = await api('POST', `/floor-alerts/${id}/approve`, ADMIN, {});
    check(ap.status === 200 && ap.json.status === 'sent' && ap.json.sentAt && ap.json.delivery.length === 1 && ap.json.delivery[0].state === 'delivering' && !ap.json.ackAt && ap.json.approver.id === ADMIN, 'floor: approval should mark the alert sent, with delivery still in progress and no acknowledgement yet');
    const sentTitle = notifications.filter((n) => /^Floor alert sent/.test(n.title));
    const who = (u) => visibleTo(sentTitle[0], u);
    check(sentTitle.length === 1 && USERS.filter((u) => who(u)).map((u) => u.role).sort().join() === ['cxo', 'energy_manager', 'plant_admin', 'plant_manager', 'process_engineer', 'quality_manager'].sort().join() && !who(USERS.find((u) => u.role === 'fleet_manager')), 'floor: the sent alert should reach the bell of every role that can see the plant (not the fleet supervisor)');
    check(notifications.some((n) => n.title === 'Floor alert approved' && n.target.userIds.join() === PROCESS), 'floor: the requester should be told of the decision');
    check((await api('POST', `/floor-alerts/${id}/approve`, PLANT, {})).status === 409, 'floor: a sent alert cannot be decided again');

    /* Delivery after DELIVER_TICKS, acknowledgement after ACK_TICKS, and not a tick sooner */
    check(FA.ACK_TICKS > FA.DELIVER_TICKS && FA.ACK_TICKS >= 2, 'floor: the acknowledgement must come a few ticks after sending');
    for (let i = 1; i <= FA.ACK_TICKS; i++) {
      tick();
      const al = FA.find(id);
      if (i < FA.DELIVER_TICKS) check(al.delivery[0].state === 'delivering', `floor: delivered too early at tick ${i}`);
      if (i >= FA.DELIVER_TICKS) check(al.delivery[0].state === 'delivered' && !!al.delivery[0].at, `floor: not delivered after ${i} tick(s)`);
      if (i < FA.ACK_TICKS) check(al.status === 'sent' && !al.ackAt, `floor: acknowledged too early at tick ${i}`);
      else check(al.status === 'acknowledged' && !!al.ackAt && /^[A-Z]/.test(al.ackBy) && al.ackBy.length > 8, 'floor: the simulated acknowledgement did not arrive after the delay');
    }
    check(notifications.some((n) => n.title === 'Floor alert acknowledged' && n.target.userIds.includes(PROCESS) && n.target.userIds.includes(ADMIN)), 'floor: the requester and approver should be told of the acknowledgement');
    const steps = auditOf(id);
    check(['Floor alert: draft saved', 'Floor alert: submitted for approval', 'Floor alert: approved and sent (simulated)', 'Floor alert: delivered (simulated)', 'Floor alert: acknowledged (simulated)'].every((s) => steps.includes(s)), `floor: an audit entry is missing (${steps.join(' | ')})`);
    check(FA.find(id).history.length >= 5 && /Simulated broadcast/.test(FA.find(id).simulated || FA.view(FA.find(id), USERS[0]).simulated), 'floor: the alert should carry its own timeline and the simulated label');

    /* An admin cannot approve their own alert, and at a plant with no other approver it cannot even be submitted */
    const own = await api('POST', '/floor-alerts', ADMIN, { ...body(mtp), submit: true });
    check(own.status === 200 && own.json.status === 'awaiting_approval' && own.json.can.approve === false, 'floor: an admin raising an alert at Mattampally should wait for the plant manager');
    check((await api('POST', `/floor-alerts/${own.json.id}/approve`, ADMIN, {})).json.code === 'own_alert', 'floor: an admin must not approve the alert they raised');
    const stuck = await api('POST', '/floor-alerts', ADMIN, { ...body(jjp), submit: true });
    check(stuck.status === 409 && stuck.json.code === 'no_approver', 'floor: an admin raising an alert at a plant with no other approver must be told, not left waiting');
    check(FA.alerts.filter((a) => a.plant === 'JJP').length === 0, 'floor: a refused submit should leave nothing behind');
    check((await api('POST', '/floor-alerts', ADMIN, body(jjp))).json.status === 'draft', 'floor: saving a draft without approvers should still work');
    // The plant manager (another person) decides the admin's alert: reject with a reason.
    const rj = await api('POST', `/floor-alerts/${own.json.id}/reject`, PLANT, { reason: 'Shift lead is already on site' });
    check(rj.status === 200 && rj.json.status === 'rejected' && rj.json.reason === 'Shift lead is already on site' && !rj.json.sentAt, 'floor: the plant manager should be able to reject with a reason');
    tick(FA.ACK_TICKS + 2);
    check(FA.find(own.json.id).status === 'rejected' && !FA.find(own.json.id).sentAt && FA.find(own.json.id).delivery.length === 0, 'floor: a rejected alert must never be sent');
    check(auditOf(own.json.id).includes('Floor alert: rejected') && notifications.some((n) => n.title === 'Floor alert rejected' && n.target.userIds.join() === ADMIN), 'floor: the rejection should be audited and the requester told');
    // The plant manager can raise one for their own plant, and the admin approves it; the plant manager cannot approve it.
    const pm = await api('POST', '/floor-alerts', PLANT, { ...body(mtp), submit: true });
    check(pm.status === 200 && (await api('POST', `/floor-alerts/${pm.json.id}/approve`, PLANT, {})).json.code === 'own_alert', 'floor: the plant manager must not approve their own alert');
    check((await api('POST', `/floor-alerts/${pm.json.id}/approve`, ADMIN, {})).json.status === 'sent', 'floor: the admin should be able to approve the plant manager’s alert');

    /* Drafts: only the requester edits or submits, and only while it is a draft */
    const d1 = await api('POST', '/floor-alerts', PROCESS, body(mtp));
    check(d1.json.status === 'draft' && (await api('PATCH', `/floor-alerts/${d1.json.id}`, ADMIN, body(mtp))).status === 403 && (await api('POST', `/floor-alerts/${d1.json.id}/submit`, ADMIN, {})).status === 403, 'floor: only the requester may edit or submit a draft');
    const ed = await api('PATCH', `/floor-alerts/${d1.json.id}`, PROCESS, body(mtp, { message: 'Edited calm message for the kiln crew.', submit: true }));
    check(ed.json.status === 'awaiting_approval' && ed.json.message === 'Edited calm message for the kiln crew.' && (await api('PATCH', `/floor-alerts/${d1.json.id}`, PROCESS, body(mtp))).status === 409, 'floor: a draft should be editable and submittable by its requester, and locked afterwards');
    check((await api('POST', '/floor-alerts', PROCESS, body(mtp, { area: 'packing-nonsense' }))).status === 400 && (await api('POST', '/floor-alerts', PROCESS, body(mtp, { channel: 'siren' }))).status === 400 && (await api('POST', '/floor-alerts', PROCESS, body(mtp, { message: 'x' }))).status === 400, 'floor: a bad area, channel or message must be refused');

    /* The plant manager sees only their own plant's log; /live carries the alerts per advisory */
    await api('POST', '/floor-alerts', PROCESS, { ...body(jjp), submit: true });
    const logPm = (await api('GET', '/floor-alerts', PLANT)).json.alerts; const logCxo = (await api('GET', '/floor-alerts', CXO)).json.alerts;
    check(logPm.length > 0 && logPm.every((a) => a.plant === 'MTP') && logCxo.some((a) => a.plant === 'JJP'), 'floor: a plant manager should see only their own plant in the log; the Group head sees every plant');
    const live = (await api('GET', '/live', ADMIN)).json.floor;
    check(live && live.byAdvisory[mtp.id] && live.byAdvisory[mtp.id].length >= 3 && typeof live.waiting === 'number', 'floor: /live should carry the alerts per advisory');

    /* Messages hold no figure the advisory does not */
    ['S2', 'S3', 'S4', 'S5', 'S7', 'E1'].forEach((k) => { const d = SC.DEFS[k]; if (d) { const sc = SC.start(k, d.plant); sc.level = 1; } }); // fully developed, so each raises its advisory at once
    tick(3);
    let msgs = 0; let badMsg = null; let offered = 0;
    for (const a of ADV.list().filter(FA.eligibleAdvisory)) {
      const corpus = new Set(nums(FA.textOf(a)));
      const areas = FA.areasFor(a);
      check(areas.length >= 2 && areas[areas.length - 1].key === 'plant', `floor: ${a.id} should offer the equipment it names plus the whole plant`);
      offered += 1;
      for (const ar of areas) for (const ch of FA.CHANNELS) for (const sv of FA.SEVERITIES) {
        const m = FA.draftMessage(a, { area: ar.key, channel: ch.key, severity: sv.key });
        msgs += 1;
        const extra = nums(m).filter((n) => !corpus.has(n));
        if (extra.length && !badMsg) badMsg = `${a.id} ${ar.key}/${ch.key}: ${extra.join(',')} in "${m}"`;
        if (m.length < 20 || m.length > 700) badMsg = badMsg || `${a.id} message length ${m.length}`;
      }
    }
    check(msgs > 50 && !badMsg, `floor: a drafted message holds a figure the advisory does not, or is the wrong length (${badMsg})`);
    check(offered >= 4, `floor: expected several critical or high advisories to test messages on (${offered})`);

    /* Reset clears every alert (both reset routes), and ids start again */
    check(FA.alerts.length > 3, 'floor: expected alerts to exist before the reset');
    check((await api('POST', '/demo/reset', ADMIN, {})).status === 200 && FA.alerts.length === 0, 'floor: Reset demo must clear every floor alert');
    tick(1);
    const again = await api('POST', '/floor-alerts', ADMIN, body(ADV.list().find(FA.eligibleAdvisory)));
    check(again.json.id === 'FA-1001', 'floor: after a reset, alert numbering should start again');
    check((await api('POST', '/director/reset', ADMIN, {})).status === 200 && FA.alerts.length === 0, 'floor: the director reset must also clear the floor alerts');
  } finally {
    srv.close();
    DEMO.reset();
  }
};
