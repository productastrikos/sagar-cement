// Fleet supervisor chat checks. Called (and awaited) from fleet/selftest.js. They use a throw-away
// API on an ephemeral port (never 3000, 4000 or 4100) so roles, status codes and what each user is
// sent are tested for real, over HTTP.

const http = require('http');
const express = require('express');
const jwt = require('jsonwebtoken');
const { requireAuth, JWT_SECRET } = require('../middleware/auth');
const { audit, notifications } = require('../sim/store');
const { findUserByIdentifier, verifyPassword, DEMO_PASSWORD, findUserById } = require('../data/users');
const S = require('./sim');
const V = require('./views');
const SUP = require('./supervisor');
const ENG = require('../supervisor/engine');
const makeRoutes = require('../supervisor/routes');

module.exports = async function supervisorChecks(check) {
  console.log('Fleet supervisor chat');
  const app = express();
  app.use(express.json());
  app.use('/api/fleet', requireAuth, require('./index'));
  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const api = (method, path, who, body) => new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request({ host: '127.0.0.1', port: srv.address().port, path: `/api${path}`, method, headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${jwt.sign({ sub: who }, JWT_SECRET)}` } : {}), ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}) } }, (res) => {
      let b = ''; res.on('data', (c) => { b += c; });
      res.on('end', () => { let json = null; try { json = JSON.parse(b); } catch { /* not json */ } resolve({ status: res.statusCode, json, raw: b }); });
    });
    req.on('error', reject); if (data) req.write(data); req.end();
  });
  const Q = 'usr-quality'; const A = 'usr-admin'; const F = 'usr-fleet'; const E = 'usr-energy';
  const noticesFor = (id) => notifications.filter((n) => !n.target || n.target.userIds.includes(id));
  try {
    SUP.reset(); S.reset();
    const w = S.world();

    /* The demo user */
    const fleetUser = findUserByIdentifier('fleet');
    check(fleetUser && fleetUser.role === 'fleet_manager' && verifyPassword(fleetUser, DEMO_PASSWORD) && SUP.isSupervisor(fleetUser) && SUP.isSupervisor(findUserById(A)) && !SUP.isSupervisor(findUserById(Q)), 'supervisor: demo user `fleet` (fleet_manager) missing, wrong password, or the supervisor roles are wrong');

    /* Drafts for each suggested question are right, from the fleet data */
    const sugg = SUP.suggestions();
    check(sugg.length === 5 && sugg[0].startsWith('Where is '), `supervisor: expected 5 suggestions starting with a plate question, got ${JSON.stringify(sugg)}`);
    const plate = (sugg[0].match(/Where is (.+)\?/) || [])[1];
    const veh = w.vehicles.find((v) => v.plate === plate);
    const trip = veh && w.trips.find((t) => t.id === veh.tripId);
    check(veh && trip && S.stageKey(trip) === 'in_transit', 'supervisor: the suggested plate is not a real vehicle currently in transit');
    check(!sugg.join(' ').includes('TRK-1042'), 'supervisor: a made-up plate is in the suggestions');
    const b = V.tripBrief(w, trip);
    const d1 = SUP.buildDraft(w, sugg[0]);
    check(d1.answerable && d1.text.includes(plate) && d1.text.includes(trip.id) && d1.text.includes(b.origin.name) && d1.text.includes(b.dest.name) && d1.text.includes(`${b.progressPct}%`) && d1.text.includes('in transit'), `supervisor: "where is" draft lacks the plate, trip, route, progress or stage: ${d1.text}`);
    check(d1.text.includes(`${b.loadedT.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} t of ${b.targetT.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} t`), 'supervisor: draft tonnes loaded do not match the trip');
    check(d1.text.includes(`ETA ${SUP.fmtAt(w, b.etaAt)}`) && d1.text.includes(`delay risk ${b.delayRisk}`) && d1.text.includes(b.driver.name), 'supervisor: draft ETA, delay risk or driver do not match the trip');
    check(d1.used.some((c) => c.title === `Vehicle ${plate}`) && d1.used.some((c) => c.title === `Trip ${trip.id}`) && d1.used.every((c) => c.fields.every((f) => !/\d{10}/.test(f[1]))), 'supervisor: data used lacks the vehicle or trip, or shows an unmasked phone number');
    check(/\+91 \d\d••• ••\d{3}/.test(JSON.stringify(d1.used)), 'supervisor: the driver phone is not masked in the data used');
    // The same by vehicle id, with spaces and case changed in the plate
    check(SUP.buildDraft(w, `where is ${veh.id.toLowerCase()}`).text.includes(plate) && SUP.buildDraft(w, `track ${plate.replace(/ /g, '').toLowerCase()} please`).text.includes(trip.id), 'supervisor: a vehicle is not found by id or by a plate written without spaces');

    const inT = w.trips.filter((t) => !t.done && S.stageKey(t) === 'in_transit');
    const d2 = SUP.buildDraft(w, 'Which vehicles are in transit?');
    const inTs = [...inT].sort((a, b) => S.eta(w, a).at - S.eta(w, b).at);
    check(d2.text.startsWith(`${inT.length} vehicles are in transit`) && inTs.slice(0, 12).every((t) => d2.text.includes(S.vehicleOf(w, t.vehicleId).plate)), `supervisor: in-transit draft count or plates wrong: ${d2.text.split('\n')[0]}`);

    const act = w.trips.filter((t) => !t.done && t.stageIdx >= 2 && t.stageIdx < 9).map((t) => ({ t, e: S.eta(w, t) }));
    const late = act.filter((x) => x.e.risk === 'high').sort((a, b) => (b.e.at - b.t.dueAt) - (a.e.at - a.t.dueAt)); const risky = act.filter((x) => x.e.risk === 'medium');
    const d3 = SUP.buildDraft(w, 'Which deliveries may be late?');
    check(d3.answerable && (late.length ? d3.text.startsWith(`${late.length} ${late.length === 1 ? 'delivery is' : 'deliveries are'} predicted to be late`) : d3.text.startsWith('No delivery is predicted to be late')) && late.slice(0, 8).every((x) => d3.text.includes(S.vehicleOf(w, x.t.vehicleId).plate)) && (!risky.length || d3.text.includes(`${risky.length} ${risky.length === 1 ? 'is' : 'are'} at risk`)), `supervisor: late-delivery draft does not match the ETA risk (${late.length} late, ${risky.length} at risk): ${d3.text.split('\n')[0]}`);

    const free = w.vehicles.filter((v) => S.eligible(w, v));
    const d4 = SUP.buildDraft(w, 'Which trucks are free for the next dispatch?');
    check(d4.answerable && d4.text.startsWith(`${free.length} ${free.length === 1 ? 'truck is' : 'trucks are'} free for the next dispatch`), `supervisor: free-trucks draft count wrong (expected ${free.length}): ${d4.text.split('\n')[0]}`);
    const d4b = SUP.buildDraft(w, 'Which trucks are free for the next dispatch at Mattampally?');
    const freeMtp = free.filter((v) => v.plant === 'MTP');
    check(d4b.text.startsWith(`${freeMtp.length} ${freeMtp.length === 1 ? 'truck is' : 'trucks are'} free`) && d4b.text.includes('at Mattampally'), 'supervisor: a plant named in the question does not scope the draft');

    const m = V.maintenance(w, {});
    const due = V.vehiclesDue(w, {}); // "due for maintenance" = an open work order: the Maintenance page, the supervisor's panel and the chat all use it
    const d5 = SUP.buildDraft(w, 'Which vehicles need maintenance?');
    check(d5.answerable && d5.text.startsWith(`${due.length} ${due.length === 1 ? 'vehicle is' : 'vehicles are'} due for maintenance`) && due.slice(0, 10).every((r) => d5.text.includes(r.plate)) && d5.text.includes(`${m.summary.openWorkOrders} open work ${m.summary.openWorkOrders === 1 ? 'order' : 'orders'}`) && m.summary.vehiclesDue === due.length, `supervisor: maintenance draft does not list the vehicles with open work orders (expected ${due.length}): ${d5.text.split('\n')[0]}`);
    const wo0 = m.workOrders.find((o) => o.status !== 'done');
    check(!wo0 || d5.text.includes(wo0.type.toLowerCase()), 'supervisor: maintenance draft omits the work order reason');

    // Honest when it cannot answer
    const dx = SUP.buildDraft(w, 'What is the weather in Mattampally tomorrow?');
    check(!dx.answerable && /cannot answer that from the fleet data/.test(dx.text) && dx.used.length === 0, 'supervisor: an unanswerable question is not said to be unanswerable');
    const dy = SUP.buildDraft(w, 'Where is TRK-1042?');
    check(!dy.answerable && /could not find/.test(dy.text) && /TRK-1042/.test(dy.text), 'supervisor: an unknown vehicle is not reported as not found');
    check(['vehicle', 'trip', 'driver', 'in_transit', 'late', 'free', 'maintenance', 'orders', 'bays', 'kpi'].every((k) => { const t = SUP.buildDraft(w, 'x', k); return typeof t.text === 'string' && t.asOf && t.via === 'rules'; }), 'supervisor: a forced intent did not produce a draft');
    check(SUP.buildDraft(w, 'How many tonnes were dispatched?').intent === 'kpi' && SUP.buildDraft(w, `Who drives ${plate}`).intent === 'vehicle' && SUP.buildDraft(w, `Show ${S.driverOf(w, veh.id).name}`).intent === 'driver' && SUP.buildDraft(w, `status of ${trip.id}`).intent === 'trip', 'supervisor: questions are routed to the wrong intent');

    // The language model may only add words: a rewrite with a number the draft did not contain is refused
    check(SUP.numbersFromDraft('Truck AP 97 is 33% done, ETA 14:20.', 'AP 97 ... 33% ... ETA 14:20') && !SUP.numbersFromDraft('Truck is 34% done', 'Truck is 33% done'), 'supervisor: the language-model number guard is wrong');

    /* HTTP: roles and validation */
    check((await api('POST', '/fleet/chat', null, { question: 'hi' })).status === 401 && (await api('GET', '/fleet/supervisor/inbox')).status === 401, 'supervisor: anonymous calls were not rejected');
    for (const who of [Q, E]) check((await api('GET', '/fleet/supervisor/inbox', who)).status === 403, `supervisor: ${who} could open the inbox`);
    check((await api('POST', '/fleet/chat', Q, { question: '   ' })).status === 400 && (await api('POST', '/fleet/chat', Q, { question: 'x'.repeat(SUP.MAX_Q + 1) })).status === 400, 'supervisor: empty or oversized questions were not rejected');
    for (const how of ['approve', 'edit-approve', 'reply', 'reject']) check((await api('POST', `/fleet/supervisor/FR-1/${how}`, Q, { text: 'x', reason: 'x' })).status === 403, `supervisor: ${how} was open to a non-supervisor`);

    /* Nothing reaches the requester before a decision */
    const asked = await api('POST', '/fleet/chat', Q, { question: sugg[0] });
    check(asked.status === 201 && asked.json.request.status === 'awaiting' && /waiting for approval/.test(asked.json.message), 'supervisor: a question was not accepted as awaiting approval');
    const id1 = asked.json.request.id;
    const draftText = SUP.find(id1).draft.text;
    const snippets = [plate, trip.id, b.dest.name, 'ETA', 'delay risk', draftText.slice(0, 40), b.driver.name];
    const leaks = (raw) => snippets.filter((s) => raw.includes(s));
    check(leaks(asked.raw.replace(sugg[0], '')).length === 0, `supervisor: the create response leaks draft data: ${leaks(asked.raw)}`);
    const mine = await api('GET', '/fleet/chat', Q);
    const mineMsgs = JSON.stringify(mine.json.messages);
    check(mine.status === 200 && mine.json.messages.length === 1 && mine.json.messages[0].status === 'awaiting' && leaks(mineMsgs.replace(sugg[0], '')).length === 0 && !('draft' in mine.json.messages[0]) && !('text' in mine.json.messages[0]) && !('used' in mine.json.messages[0]), `supervisor: the requester's chat shows more than the question while awaiting: ${mineMsgs}`);
    check(!/"draft"|"used"/.test(mine.raw), 'supervisor: the requester response carries draft or data-used fields');
    check(noticesFor(Q).every((n) => leaks(JSON.stringify(n)).length === 0) && !noticesFor(Q).some((n) => /Fleet (supervisor|request)/.test(n.title)), 'supervisor: the requester was notified or sent data before a decision');
    check(noticesFor(F).some((n) => n.title === `Fleet request ${id1} needs a decision`) && noticesFor(A).some((n) => n.title === `Fleet request ${id1} needs a decision`) && !noticesFor(E).some((n) => /Fleet request/.test(n.title)), 'supervisor: supervisors (and only they) were not told about the new request');
    check((await api('GET', '/fleet/chat', E)).json.messages.length === 0, "supervisor: another user can see someone else's chat");
    const inbox0 = await api('GET', '/fleet/supervisor/inbox', F);
    check(inbox0.status === 200 && inbox0.json.counters.awaiting === 1 && inbox0.json.awaiting[0].draft.text === draftText && inbox0.json.awaiting[0].used.length >= 2 && inbox0.json.awaiting[0].requester.name === findUserById(Q).fullName && inbox0.json.awaiting[0].question === sugg[0], 'supervisor: the inbox lacks the question, requester, draft or data used');

    /* A requester can never approve their own request */
    const own = await api('POST', '/fleet/chat', A, { question: 'Which vehicles are in transit?' });
    const idOwn = own.json.request.id;
    for (const how of ['approve', 'edit-approve', 'reply', 'reject']) {
      const r = await api('POST', `/fleet/supervisor/${idOwn}/${how}`, A, { text: 'my own reply', reason: 'because' });
      check(r.status === 403 && /own request/.test(r.json.error), `supervisor: admin could ${how} their own request (${r.status})`);
    }
    check(SUP.find(idOwn).status === 'awaiting' && (await api('GET', '/fleet/supervisor/inbox', A)).json.awaiting.find((x) => x.id === idOwn).own === true, "supervisor: own request not flagged in the admin's inbox, or it changed state");

    /* Approve as is: the user then receives the draft, labelled */
    const ap = await api('POST', `/fleet/supervisor/${id1}/approve`, F, {});
    check(ap.status === 200 && ap.json.request.status === 'approved' && ap.json.request.decision.by === 'Kavitha Rao', 'supervisor: approve failed');
    const after = (await api('GET', '/fleet/chat', Q)).json.messages[0];
    check(after.status === 'answered' && after.text === draftText && after.how === 'approve' && after.by === 'Kavitha Rao' && after.at && after.badge === 'Approved by', `supervisor: the approved reply is not what the user receives: ${JSON.stringify(after)}`);
    check(noticesFor(Q).some((n) => n.title === `Fleet supervisor replied to ${id1}` && n.route === '/fleet?chat=1' && leaks(JSON.stringify(n)).length === 0) && !noticesFor(E).some((n) => n.title.includes(id1)), 'supervisor: the requester notification is missing, leaks data, or went to someone else');
    check((await api('POST', `/fleet/supervisor/${id1}/approve`, F, {})).status === 409, 'supervisor: a decided request could be decided again');
    // Admin decides another person's request
    const q2 = await api('POST', '/fleet/chat', Q, { question: 'Which vehicles need maintenance?' });
    check((await api('POST', `/fleet/supervisor/${q2.json.request.id}/approve`, A, {})).status === 200, 'supervisor: the admin could not approve someone else’s request');
    check((await api('POST', '/fleet/supervisor/FR-9999/approve', F, {})).status === 404, 'supervisor: a missing request was not a 404');

    /* Edit and approve, reply myself, reject */
    const q3 = (await api('POST', '/fleet/chat', Q, { question: 'Which deliveries may be late?' })).json.request.id;
    check((await api('POST', `/fleet/supervisor/${q3}/edit-approve`, F, { text: '  ' })).status === 400, 'supervisor: an empty edit was accepted');
    const ed = await api('POST', `/fleet/supervisor/${q3}/edit-approve`, F, { text: 'Two trucks may be late; I am checking with the plant.' });
    const m3 = (await api('GET', '/fleet/chat', Q)).json.messages.find((x) => x.id === q3);
    check(ed.status === 200 && m3.text === 'Two trucks may be late; I am checking with the plant.' && m3.text !== SUP.find(q3).draft.text && m3.how === 'edit-approve' && m3.badge === 'Approved by' && m3.by === 'Kavitha Rao', 'supervisor: edit and approve did not send the edited text');
    const q4 = (await api('POST', '/fleet/chat', Q, { question: 'What is the weather?' })).json.request.id;
    check((await api('POST', `/fleet/supervisor/${q4}/reply`, F, {})).status === 400, 'supervisor: an empty reply was accepted');
    const rp = await api('POST', `/fleet/supervisor/${q4}/reply`, F, { text: 'Not a fleet question, but it is dry today.' });
    const m4 = (await api('GET', '/fleet/chat', Q)).json.messages.find((x) => x.id === q4);
    check(rp.status === 200 && m4.how === 'reply' && m4.badge === 'Reply from supervisor' && m4.text === 'Not a fleet question, but it is dry today.', 'supervisor: reply myself did not send the supervisor’s own text');
    const q5 = (await api('POST', '/fleet/chat', Q, { question: 'Where is TRK-1042?' })).json.request.id;
    check((await api('POST', `/fleet/supervisor/${q5}/reject`, F, {})).status === 400 && (await api('POST', `/fleet/supervisor/${q5}/reject`, F, { reason: '   ' })).status === 400 && SUP.find(q5).status === 'awaiting', 'supervisor: a rejection without a reason was accepted');
    const rj = await api('POST', `/fleet/supervisor/${q5}/reject`, F, { reason: 'No such vehicle in our fleet.' });
    const m5 = (await api('GET', '/fleet/chat', Q)).json.messages.find((x) => x.id === q5);
    check(rj.status === 200 && m5.status === 'rejected' && m5.reason === 'No such vehicle in our fleet.' && m5.by === 'Kavitha Rao' && !('text' in m5) && !/TRK-1042 in the fleet data/.test(JSON.stringify(m5)), `supervisor: rejection not shown with its reason (and no draft): ${JSON.stringify(m5)}`);
    check(noticesFor(Q).some((n) => n.title === `Fleet supervisor: request ${q5} was not approved`), 'supervisor: the requester was not told about the rejection');
    const inb = (await api('GET', '/fleet/supervisor/inbox', F)).json;
    check(inb.counters.approved === 4 && inb.counters.rejected === 1 && inb.counters.awaiting === 1 && inb.history.length === 5 && inb.history[0].decision.at >= inb.history[4].decision.at, `supervisor: inbox counters or history wrong ${JSON.stringify(inb.counters)}`);

    // Notifications are private and read per user
    const { markRead, viewFor } = require('../sim/store');
    const nq = noticesFor(Q).find((n) => n.title === `Fleet supervisor replied to ${id1}`);
    const before = viewFor(nq, findUserById(Q)).read;
    markRead(findUserById(Q), nq.id);
    check(before === false && viewFor(nq, findUserById(Q)).read === true && !('target' in viewFor(nq, findUserById(Q))) && !('readBy' in viewFor(nq, findUserById(Q))), 'supervisor: private notifications are not read per user, or expose their targeting');

    /* Audit trail */
    const acts = audit.map((x) => `${x.action}|${x.target}`);
    const has = (a, id) => acts.some((x) => x.startsWith(`${a}|${id}`));
    check(has('Fleet supervisor request raised', id1) && has('Approved fleet supervisor reply', id1) && has('Edited and approved fleet supervisor reply', q3) && has('Replied to fleet supervisor request', q4) && has('Rejected fleet supervisor request', q5) && has('Approved fleet supervisor reply', q2.json.request.id), 'supervisor: an action is missing from the audit log');
    const approveEntry = audit.find((x) => x.action === 'Approved fleet supervisor reply' && x.target.startsWith(id1));
    check(approveEntry && approveEntry.user === 'Kavitha Rao' && approveEntry.role === 'Fleet supervisor', 'supervisor: audit entry does not name who approved');

    /* More than a handful of waiting questions is refused */
    SUP.reset();
    for (let i = 0; i < SUP.MAX_OPEN_PER_USER; i++) await api('POST', '/fleet/chat', Q, { question: `question ${i}` });
    check((await api('POST', '/fleet/chat', Q, { question: 'one too many' })).status === 429, 'supervisor: unlimited waiting questions were accepted');

    /* Delayed requests: flagged once, supervisors reminded */
    SUP.reset();
    const nowT = Date.now();
    SUP.setDelayMs(1000);
    const rq = SUP.createRequest(findUserById(Q), 'Where is it?', SUP.buildDraft(S.world(), 'Where is it?'), nowT);
    check(SUP.tick(nowT + 500) === 0 && !rq.delayed, 'supervisor: a request was flagged delayed too early');
    check(SUP.tick(nowT + 1500) === 1 && rq.delayed && rq.delayedAt, 'supervisor: a request nobody handled was not flagged delayed');
    check(SUP.tick(nowT + 9000) === 0 && notifications.filter((n) => n.title === `Fleet request ${rq.id} is waiting`).length === 1, 'supervisor: the reminder was repeated');
    check(noticesFor(F).some((n) => n.title === `Fleet request ${rq.id} is waiting` && n.kind === 'urgent') && !noticesFor(Q).some((n) => n.title === `Fleet request ${rq.id} is waiting`), 'supervisor: the reminder did not reach the supervisors, or reached the requester');
    check(SUP.inbox(findUserById(F), nowT + 9000).counters.delayed === 1 && audit.some((x) => x.action === 'Fleet supervisor request delayed' && x.target.startsWith(rq.id)), 'supervisor: delayed counter or audit entry missing');
    check((await api('GET', '/fleet/chat', Q)).json.messages[0].delayed === true, 'supervisor: the requester is not told the request is taking longer');
    SUP.setDelayMs(3 * 60000);
    check(SUP.getDelayMs() === 180000, 'supervisor: the default delay is not 3 minutes');

    /* Reset demo clears the chat */
    await api('POST', '/fleet/chat', Q, { question: 'Which vehicles are in transit?' });
    check(SUP.all().length === 2 && notifications.some((n) => n.target?.source === 'fleet-chat'), 'supervisor: test set-up for reset failed');
    require('../sim/demo').reset();
    check(SUP.all().length === 0 && !notifications.some((n) => n.target?.source === 'fleet-chat') && (await api('GET', '/fleet/chat', Q)).json.messages.length === 0 && (await api('GET', '/fleet/supervisor/inbox', F)).json.counters.awaiting === 0, 'supervisor: Reset demo did not clear the chat and requests');
    check((await api('POST', '/fleet/chat', Q, { question: 'again' })).json.request.id === 'FR-1001', 'supervisor: request numbers do not restart after a reset');
    SUP.reset();

    /* The engine is module-agnostic: every request has a module, Fleet is one plain config, and a second module works beside it */
    SUP.reset();
    const cfgF = ENG.config('fleet');
    check(cfgF && cfgF.id === 'fleet' && cfgF.title === 'Fleet management' && cfgF.idPrefix === 'FR' && JSON.stringify(cfgF.supervisorRoles) === JSON.stringify(['fleet_manager', 'plant_admin']) && typeof cfgF.draft === 'function' && typeof cfgF.buildDraft === 'function' && typeof cfgF.suggestions === 'function' && typeof cfgF.needsApproval === 'function' && cfgF.needsApproval('anything', {}) === true && cfgF.routes.inbox && cfgF.routes.chat, 'supervisor module: the Fleet config lacks id, roles, draft builder, suggestions or needsApproval');
    check(ENG.moduleIds().includes('fleet') && (() => { try { ENG.register({ id: 'broken' }); return false; } catch (e) { return /missing/.test(e.message) && !ENG.config('broken'); } })(), 'supervisor module: a config without the required fields was accepted');
    const fq = await api('POST', '/fleet/chat', Q, { question: 'Which vehicles are in transit?' });
    check(fq.json.request.module === 'fleet' && SUP.find(fq.json.request.id).module === 'fleet' && (await api('GET', '/fleet/chat', Q)).json.messages[0].module === 'fleet' && (await api('GET', '/fleet/chat', Q)).json.module === 'fleet', 'supervisor module: a fleet request does not carry module "fleet"');
    const ibF = (await api('GET', '/fleet/supervisor/inbox', F)).json;
    check(ibF.awaiting[0].module === 'fleet' && ibF.awaiting[0].moduleLabel === 'Fleet management' && JSON.stringify(ibF.modules) === JSON.stringify([{ id: 'fleet', label: 'Fleet management' }]) && ibF.module === 'fleet', 'supervisor module: the inbox items lack module/moduleLabel, or the module list is wrong');
    check((await api('GET', '/fleet/supervisor/inbox?module=fleet', F)).json.counters.awaiting === 1 && (await api('GET', '/fleet/supervisor/inbox?module=all', F)).json.counters.awaiting === 1 && (await api('GET', '/fleet/supervisor/inbox?module=nope', F)).status === 400, 'supervisor module: the inbox module filter does not accept fleet/all or reject an unknown module');

    // A second module, with another supervisor role and a rule that some questions need no approval
    const cfgT = ENG.register({
      id: 'selftest', label: 'Selftest', title: 'Self-test module', idPrefix: 'TS', simulated: true, note: 'selftest module', supervisorRoles: ['energy_manager', 'plant_admin'],
      routes: { inbox: '/selftest/inbox', chat: '/selftest?chat=1' }, limits: { maxQuestion: 40, maxOpenPerUser: 2 },
      suggestions: () => ['hello?'], needsApproval: (q) => !q.startsWith('auto:'),
      draft: async (q) => ({ text: `echo: ${q}`, answerable: true, intent: 'echo', used: [{ title: 'Echo', fields: [['q', q]] }], asOf: { min: 0, hhmm: '00:00', label: 'now' }, via: 'test' }),
    });
    app.use('/api/selftest', requireAuth, makeRoutes('selftest'));
    const tq = await api('POST', '/selftest/chat', Q, { question: 'hello there' });
    const tId = tq.json.request.id;
    check(tq.status === 201 && tId === 'TS-1001' && tq.json.request.module === 'selftest' && /selftest supervisor/.test(tq.json.message) && SUP.find(tId) === undefined && ENG.find(tId).module === 'selftest', `supervisor module: a second module's request is not its own (${JSON.stringify(tq.json)})`);
    check((await api('POST', '/selftest/chat', Q, { question: 'x'.repeat(41) })).status === 400 && (await api('POST', '/selftest/chat', Q, { question: 'second' })).status === 201 && (await api('POST', '/selftest/chat', Q, { question: 'third' })).status === 429, "supervisor module: a module's own limits were not applied");
    check(!(await api('GET', '/fleet/chat', Q)).json.messages.some((m) => m.id === tId) && (await api('GET', '/selftest/chat', Q)).json.messages.length === 2 && (await api('GET', '/selftest/chat', Q)).json.suggestions[0] === 'hello?', 'supervisor module: conversations are not kept apart per module');
    // Roles are per module
    check((await api('GET', '/selftest/supervisor/inbox', F)).status === 403 && (await api('GET', '/fleet/supervisor/inbox', E)).status === 403 && (await api('GET', '/selftest/supervisor/inbox', E)).status === 200, 'supervisor module: supervisor roles are not per module');
    check((await api('GET', '/fleet/supervisor/inbox', F)).json.awaiting.every((r) => r.module === 'fleet') && (await api('GET', '/fleet/supervisor/inbox?module=selftest', F)).status === 403, "supervisor module: a fleet supervisor can see another module's requests");
    // The admin supervises both: filter and "all"
    const adm = (m) => api('GET', `/fleet/supervisor/inbox${m ? `?module=${m}` : ''}`, A);
    const admAll = (await adm('all')).json; const admF = (await adm()).json; const admT = (await adm('selftest')).json;
    check(admAll.modules.length === 2 && admAll.awaiting.some((r) => r.module === 'selftest') && admAll.awaiting.some((r) => r.module === 'fleet') && admF.awaiting.every((r) => r.module === 'fleet') && admT.awaiting.length === 2 && admT.awaiting.every((r) => r.module === 'selftest' && r.moduleLabel === 'Self-test module') && admT.counters.awaiting === 2, 'supervisor module: the inbox module filter does not narrow or widen');
    // Decisions respect the request's own module
    check((await api('POST', `/fleet/supervisor/${tId}/approve`, A, {})).status === 404 && (await api('POST', `/selftest/supervisor/${fq.json.request.id}/approve`, A, {})).status === 404 && ENG.find(tId).status === 'awaiting', 'supervisor module: a request was decided through another module’s API');
    check((await api('POST', `/selftest/supervisor/${tId}/approve`, F, {})).status === 403 && (await api('POST', `/selftest/supervisor/${tId}/approve`, Q, {})).status === 403, 'supervisor module: a non-supervisor of the module could decide');
    const mineT = await api('POST', '/selftest/chat', E, { question: 'mine' });
    check(mineT.status === 201 && (await api('POST', `/selftest/supervisor/${mineT.json.request.id}/approve`, E, {})).status === 403 && ENG.find(mineT.json.request.id).status === 'awaiting', 'supervisor module: the requester could decide their own request in another module');
    const apT = await api('POST', `/selftest/supervisor/${tId}/approve`, A, {});
    const tm = (await api('GET', '/selftest/chat', Q)).json.messages.find((m) => m.id === tId);
    check(apT.status === 200 && tm.status === 'answered' && tm.text === 'echo: hello there' && tm.by === 'Arjun Mehta' && tm.module === 'selftest', 'supervisor module: approving in the second module did not send its draft');
    check(noticesFor(Q).some((n) => n.title === `Selftest supervisor replied to ${tId}` && n.route === '/selftest?chat=1') && notifications.some((n) => n.title === `Selftest request ${tId} needs a decision` && n.route === '/selftest/inbox' && n.target.source === 'selftest-chat') && audit.some((x) => x.action === 'Approved selftest supervisor reply' && x.target.startsWith(tId)), "supervisor module: the second module's notifications or audit entries do not use its own config");
    // Questions that need no approval are answered at once, with a record that says so
    SUP.setDelayMs(1000);
    ENG.reset();
    const au = await api('POST', '/selftest/chat', Q, { question: 'auto: hi' });
    const am = (await api('GET', '/selftest/chat', Q)).json.messages[0];
    check(au.status === 201 && au.json.request.status === 'answered' && am.status === 'answered' && am.how === 'auto' && am.text === 'echo: auto: hi' && am.badge === 'Answered automatically' && ENG.tick(Date.now() + 99999) === 0, 'supervisor module: a question that needs no approval was not answered automatically');
    check(!notifications.some((n) => n.target?.source === 'selftest-chat' && /needs a decision/.test(n.title)) && audit.some((x) => x.action === 'Answered selftest supervisor question automatically') && (await api('GET', '/selftest/supervisor/inbox', A)).json.counters.awaiting === 0 && (await api('GET', '/selftest/supervisor/inbox', A)).json.history[0].decision.how === 'auto', 'supervisor module: an automatic answer woke a supervisor, or is missing from the audit or history');
    // Reset demo clears every module; ids restart; then the module is removed again
    await api('POST', '/selftest/chat', Q, { question: 'one' }); await api('POST', '/fleet/chat', Q, { question: 'two' });
    check(ENG.all().length === 3, 'supervisor module: test set-up for reset failed');
    require('../sim/demo').reset();
    check(ENG.all().length === 0 && !notifications.some((n) => /-chat$/.test(n.target?.source || '')) && (await api('POST', '/selftest/chat', Q, { question: 'again' })).json.request.id === 'TS-1001', 'supervisor module: Reset demo did not clear every module, or ids did not restart');
    ENG.unregister('selftest');
    check(!ENG.config('selftest') && ENG.all().every((r) => r.module === 'fleet'), 'supervisor module: the test module could not be removed');
    void cfgT;
    SUP.reset();
  } finally {
    SUP.setDelayMs(3 * 60000);
    await new Promise((r) => srv.close(r));
  }
};
