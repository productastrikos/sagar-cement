// Role-based experience checks. They run against the REAL app wiring (server/app.js) on an ephemeral port
// (never 3000, 4000 or 4100), so what is tested is what index.js serves: the view-only guard, the
// supervisor restrictions, the demo-users flag, and what "Assigned to you" and the Executive summary return.

const http = require('http');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../middleware/auth');
const { USERS, FEATURED, DEMO_PASSWORD, demoUsernames, toPublicUser, findUserByIdentifier, verifyPassword } = require('../data/users');
const { ROLE_ACCESS } = require('../data/roles');
const { audit } = require('./store');
const ADV = require('./advisory');
const SC = require('./scenarios');
const CN = require('./connectivity');
const IMPACT = require('./impact');
const DEMO = require('./demo');
const FS = require('../fleet/sim');
const SUP = require('../supervisor/engine');
const { MANAGEMENT_ACTION_ROLES } = require('../routes/assigned');

module.exports = async function roleChecks(check) {
  console.log('Role-based experience');
  const app = require('../app');
  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const flagWas = process.env.SHOW_DEMO_LOGINS;
  const api = (method, p, who, body) => new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request({ host: '127.0.0.1', port: srv.address().port, path: `/api${p}`, method, headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${jwt.sign({ sub: who }, JWT_SECRET)}` } : {}), ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}) } }, (res) => {
      let b = ''; res.on('data', (c) => { b += c; });
      res.on('end', () => { let json = null; try { json = JSON.parse(b); } catch { /* not json */ } resolve({ status: res.statusCode, json, raw: b }); });
    });
    req.on('error', reject); if (data) req.write(data); req.end();
  });
  const ADMIN = 'usr-admin'; const CXO = 'usr-cxo'; const PLANT = 'usr-plant'; const FLEET = 'usr-fleet'; const QUALITY = 'usr-quality'; const PROCESS = 'usr-process'; const ENERGY = 'usr-energy';
  try {
    DEMO.reset(); SUP.reset();

    /* People and sign-in (authentication itself is unchanged) */
    const byName = Object.fromEntries(USERS.map((u) => [u.username, u]));
    check(['admin', 'quality', 'process', 'energy', 'fleet', 'cxo', 'plant'].every((n) => byName[n] && verifyPassword(byName[n], DEMO_PASSWORD)), 'roles: a demo user is missing or does not use the demo password');
    check(byName.cxo.role === 'cxo' && byName.cxo.roleLabel === 'Group head' && byName.plant.role === 'plant_manager' && byName.plant.plantId === 'MTP' && /Mattampally/.test(byName.plant.roleLabel), 'roles: cxo (Group head) or plant (Plant manager, MTP) is wrong');
    check(byName.plant.fullName === 'Naveen Kulkarni' && !JSON.stringify(USERS).includes('Suresh') && ['Arjun Mehta', 'Lakshmi Iyer', 'Ravi Teja', 'Farhan Siddiqui', 'Kavitha Rao', 'Rohan Malhotra'].every((n) => USERS.some((u) => u.fullName === n)), 'roles: the plant manager is not Naveen Kulkarni, or the old name is still in the users');
    check(USERS.every((u) => u.fullName && !/\d/.test(u.fullName)) && new Set(USERS.map((u) => u.id)).size === USERS.length, 'roles: user names or ids are not clean and unique');
    let loginsOk = true; let hashSeen = false;
    for (const u of USERS) {
      const r = await api('POST', '/auth/login', null, { username: u.username, password: DEMO_PASSWORD });
      const claims = r.json && r.json.token ? jwt.verify(r.json.token, JWT_SECRET) : {};
      loginsOk = loginsOk && r.status === 200 && claims.sub === u.id && claims.role === u.role && r.json.user.username === u.username;
      hashSeen = hashSeen || /passwordHash|\$2[aby]\$/.test(r.raw);
      const me = await api('GET', '/auth/me', u.id);
      hashSeen = hashSeen || /passwordHash|\$2[aby]\$/.test(me.raw);
      loginsOk = loginsOk && me.status === 200 && me.json.user.role === u.role;
    }
    check(loginsOk, 'roles: signing in or /auth/me changed for one of the users (same /auth/login, same JWT claims expected)');
    check(!hashSeen && !JSON.stringify(USERS.map(toPublicUser)).match(/passwordHash|\$2[aby]\$/), 'roles: a password hash is exposed by login, /auth/me or toPublicUser');
    check((await api('POST', '/auth/login', null, { username: 'cxo', password: 'wrong' })).status === 401 && findUserByIdentifier('plant@clinkeriq.demo').username === 'plant', 'roles: a wrong password was accepted or users cannot be found by e-mail');

    /* The demo switcher flag: off means nothing is exposed */
    delete process.env.SHOW_DEMO_LOGINS;
    const off1 = await api('GET', '/auth/demo-users');
    process.env.SHOW_DEMO_LOGINS = 'false';
    const off2 = await api('GET', '/auth/demo-users');
    process.env.SHOW_DEMO_LOGINS = '1';
    const off3 = await api('GET', '/auth/demo-users');
    check([off1, off2, off3].every((r) => r.status === 404 && !/Astrikos2026|password|username/.test(r.raw)), 'roles: demo-users is not a plain 404 when SHOW_DEMO_LOGINS is unset, "false" or not exactly "true"');
    check(fs.readFileSync(path.join(__dirname, '..', '.env.example'), 'utf8').includes('SHOW_DEMO_LOGINS=false'), 'roles: .env.example does not document SHOW_DEMO_LOGINS (off by default)');
    process.env.SHOW_DEMO_LOGINS = 'true';
    const on = await api('GET', '/auth/demo-users');
    check(on.status === 200 && on.json.users.length === 4 && on.json.users.map((u) => u.username).join() === FEATURED.map((id) => USERS.find((u) => u.id === id).username).join() && on.json.users.map((u) => u.username).join() === 'admin,cxo,plant,fleet', 'roles: demo-users does not list the four featured people in order');
    check(on.json.users.every((u) => Object.keys(u).sort().join() === 'fullName,password,role,roleLabel,username' && u.password === DEMO_PASSWORD), 'roles: demo-users returns fields other than username, name, role label, role and the demo password');
    check(!/passwordHash|\$2[aby]\$/.test(on.raw) && !on.raw.includes('quality') && !on.raw.includes('energy'), 'roles: demo-users exposes a hash or a person who is not featured');
    process.env.SHOW_DEMO_LOGINS = 'false';
    check((await api('GET', '/auth/demo-users')).status === 404, 'roles: demo-users stays on after the flag is turned off');
    /* The sign-in hint box: all seven usernames, usernames only, whatever the flag says */
    for (const flag of [undefined, 'false', 'true']) {
      if (flag === undefined) delete process.env.SHOW_DEMO_LOGINS; else process.env.SHOW_DEMO_LOGINS = flag;
      const hint = await api('GET', '/auth/demo-usernames');
      check(hint.status === 200 && Object.keys(hint.json).join() === 'usernames' && hint.json.usernames.join() === 'admin,cxo,plant,fleet,quality,process,energy' && hint.json.usernames.join() === demoUsernames().join() && [...hint.json.usernames].sort().join() === USERS.map((u) => u.username).sort().join(), `roles: the sign-in hint does not list the seven usernames in order (flag ${flag})`);
      check(!USERS.some((u) => hint.raw.includes(u.fullName) || hint.raw.includes(u.roleLabel) || hint.raw.includes(u.email)) && !/passwordHash|\$2[aby]\$|Astrikos2026|password/.test(hint.raw), `roles: the sign-in hint exposes a name, role, e-mail, hash or password (flag ${flag})`);
    }
    process.env.SHOW_DEMO_LOGINS = 'false';

    /* Role config: server and client agree */
    const clientSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'client', 'src', 'lib', 'roles.js'), 'utf8').replace('export default ROLE_ACCESS;', 'return ROLE_ACCESS;');
    const clientCfg = new Function(clientSrc)(); // eslint-disable-line no-new-func
    check(JSON.stringify(clientCfg) === JSON.stringify(ROLE_ACCESS), 'roles: client/src/lib/roles.js and server/data/roles.js have drifted apart');
    check(USERS.every((u) => ROLE_ACCESS[u.role]) && Object.entries(ROLE_ACCESS).every(([, c]) => c.nav.length && c.home), 'roles: a user role has no config, or a config has no menu or home');
    const KEY = { '/': 'overview', '/executive': 'executive', '/command': 'command', '/fleet': 'fleet' };
    check(Object.values(ROLE_ACCESS).every((c) => c.nav.includes(KEY[c.home])), 'roles: a role’s home page is not in its own menu');
    check(ROLE_ACCESS.cxo.viewOnly && ROLE_ACCESS.cxo.home === '/executive' && ROLE_ACCESS.plant_manager.lockedPlant === 'MTP' && byName.plant.plantId === ROLE_ACCESS.plant_manager.lockedPlant && ROLE_ACCESS.fleet_manager.home === '/fleet' && ROLE_ACCESS.plant_admin.home === '/' && !ROLE_ACCESS.plant_admin.viewOnly, 'roles: homes, view-only flag or locked plant differ from the brief');
    check(Object.entries(ROLE_ACCESS).every(([r, c]) => c.director === !['cxo', 'plant_manager'].includes(r)), 'roles: the Demo director should be hidden for the plant manager and the Group head only');
    const NAV = (r) => ROLE_ACCESS[r].nav.slice().sort().join();
    check(NAV('cxo') === ['executive', 'overview', 'benchmark', 'advisory', 'impact', 'twin', 'sustainability', 'fleet'].sort().join() && NAV('plant_manager') === ['command', 'benchmark', 'twin', 'quality', 'energy', 'sustainability', 'site', 'fleet'].sort().join() && NAV('fleet_manager') === ['fleet', 'overview', 'advisory'].sort().join(), 'roles: a role’s menu differs from the brief');
    // Plant benchmark and Sustainability: the administrator, the Group head (view only) and the plant manager see both; the fleet supervisor sees neither.
    check(['plant_admin', 'cxo', 'plant_manager'].every((r) => ROLE_ACCESS[r].nav.includes('benchmark') && ROLE_ACCESS[r].nav.includes('sustainability')) && !ROLE_ACCESS.fleet_manager.nav.some((k) => ['benchmark', 'sustainability'].includes(k)), 'roles: Plant benchmark and Sustainability are not shown to admin, Group head and plant manager only (never to the fleet supervisor)');
    check(['quality_manager', 'process_engineer', 'energy_manager'].every((r) => !ROLE_ACCESS[r].viewOnly && !ROLE_ACCESS[r].lockedPlant && ROLE_ACCESS[r].home === '/' && !ROLE_ACCESS[r].nav.includes('executive') && ROLE_ACCESS[r].nav.length === 10), 'roles: quality, process or energy no longer keep today’s behaviour');

    /* The Group head (view only) cannot change anything — enforced on the server */
    const adv = ADV.list().find((a) => a.status === 'open' && a.plant === 'MTP');
    const snap = () => JSON.stringify([IMPACT.ledger().fleet, SC.active.map((s) => [s.key, s.plant, s.applied.size]), FS.signature(FS.world()), CN.conn.quarantine.map((q) => [q.id, q.status]), ADV.list().map((a) => [a.id, a.status, a.actions.map((x) => x.applied)])]);
    const before = snap();
    const MUTATIONS = [
      ['POST', `/advisories/${adv.id}/apply`, { idx: 0 }], ['POST', `/advisories/${adv.id}/dismiss`, {}], ['POST', '/kpi/o.output/apply', { recId: 'x' }],
      ['POST', '/director/reset', {}], ['POST', '/demo/reset', {}], ['POST', '/demo/incident', { key: 'S1', plant: 'MTP' }],
      ['POST', '/scenarios/S1/start', { plant: 'MTP' }], ['POST', '/scenarios/S1/stop', { plant: 'MTP' }],
      ['POST', '/connectivity/simulate', { action: 'wan', plant: 'MTP' }], ['POST', `/connectivity/quarantine/${(CN.conn.quarantine[0] || { id: 'Q-1' }).id}`, { action: 'release' }],
      ['POST', '/power/ramp', { plant: 'MTP' }], ['POST', '/dispatch/adopt', { plant: 'MTP' }], ['POST', '/security/events/x/ack', {}], ['POST', '/workspace/connect', { name: 'x' }], ['POST', '/platform/template', { name: 'x', template: 'y' }],
      ['POST', '/fleet/supervisor/FR-1001/approve', {}], ['POST', '/fleet/supervisor/FR-1001/reject', { reason: 'x' }],
    ];
    const refused = [];
    for (const [m, p, b] of MUTATIONS) { const r = await api(m, p, CXO, b); if (!(r.status === 403 && r.json.code === 'view_only' && /View only/.test(r.json.error))) refused.push(`${m} ${p} → ${r.status}`); }
    check(refused.length === 0, `roles: the Group head was not refused on: ${refused.join('; ')}`);
    check(snap() === before, 'roles: a refused view-only call still changed the simulation');
    check(audit.filter((a) => a.action === 'Change refused: view-only role' && a.user === 'Rohan Malhotra').length >= MUTATIONS.length, 'roles: refused changes are not in the audit log');
    for (const p of ['/overview', '/advisories', '/impact', '/executive', '/assigned', '/fleet', '/fleet/trips', '/kpis?ids=o.output', '/live', '/fleet/chat']) check((await api('GET', p, CXO)).status === 200, `roles: the Group head cannot read ${p}`);
    check((await api('POST', '/notifications/read', CXO, {})).status === 200 && (await api('POST', '/audit/export', CXO, { title: 'x', format: 'pdf' })).status === 200, 'roles: the Group head cannot mark notifications read or log a download');
    const ask = await api('POST', '/fleet/chat', CXO, { question: 'Which vehicles are in transit?' });
    check(ask.status === 201 && ask.json.request.status === 'awaiting', 'roles: the Group head cannot ask the Fleet supervisor a question (a question is not a change)');
    SUP.reset();
    // The refusal is about the role, not the route: others can still do what they could (a plant manager apply for their own plant, the admin anything)
    const ap = await api('POST', `/advisories/${adv.id}/apply`, PLANT, { idx: 0 });
    check(ap.status === 200 && ap.json && !('code' in ap.json), `roles: the plant manager can no longer apply an action at their plant (${ap.status})`);
    check(JSON.stringify(ADV.list().find((a) => a.id === adv.id).actions[0].applied) === 'true', 'roles: the plant manager’s apply did not take effect');
    check((await api('POST', '/demo/reset', PLANT, {})).status === 403 && (await api('POST', '/demo/reset', FLEET, {})).status === 403 && (await api('POST', '/demo/reset', ADMIN, {})).status === 200, 'roles: Reset demo is not still limited to the admin by the existing check');
    DEMO.reset(); SUP.reset();

    /* Fleet supervisor decisions: only fleet_manager and admin */
    const mk = async (who, q) => (await api('POST', '/fleet/chat', who, { question: q })).json.request.id;
    const rid = await mk(QUALITY, 'Which vehicles are in transit?');
    let bad = [];
    for (const who of [CXO, PLANT, PROCESS, ENERGY, QUALITY]) {
      for (const how of ['approve', 'edit-approve', 'reply', 'reject']) { const r = await api('POST', `/fleet/supervisor/${rid}/${how}`, who, { text: 'x', reason: 'x' }); if (r.status !== 403) bad.push(`${who} ${how} ${r.status}`); }
      if ((await api('GET', '/fleet/supervisor/inbox', who)).status !== 403) bad.push(`${who} inbox`);
    }
    check(bad.length === 0 && SUP.find(rid).status === 'awaiting', `roles: a non-supervisor could open the fleet inbox or decide: ${bad.join('; ')}`);
    check((await api('POST', `/fleet/supervisor/${rid}/approve`, FLEET, {})).status === 200, 'roles: the fleet supervisor (fleet_manager) cannot decide');
    const rid2 = await mk(PLANT, 'Which deliveries may be late?');
    check((await api('POST', `/fleet/supervisor/${rid2}/approve`, ADMIN, {})).status === 200, 'roles: the admin cannot decide another person’s fleet request');
    const rid3 = await mk(ADMIN, 'Which trucks are free for the next dispatch?');
    check((await api('POST', `/fleet/supervisor/${rid3}/approve`, ADMIN, {})).status === 403 && (await api('POST', `/fleet/supervisor/${rid3}/approve`, FLEET, {})).status === 200, 'roles: the admin could decide their own request, or the fleet supervisor could not');
    SUP.reset();

    /* "Assigned to you" */
    CN.malformed('MTP'); // puts one record in the dead-letter queue
    const open = ADV.list().filter((a) => a.status === 'open');
    const aAdmin = (await api('GET', '/assigned', ADMIN)).json;
    const crit = open.filter((a) => a.severity === 'critical');
    const dlq = CN.conn.quarantine.filter((q) => q.status === 'quarantined').length;
    check(aAdmin.enabled && aAdmin.items.filter((i) => i.tone === 'danger' && i.id !== 'more-critical').length === Math.min(4, crit.length) && crit.slice(0, 4).every((a) => aAdmin.items.some((i) => i.id === a.id && i.route === a.route)), 'assigned: the admin’s critical advisories are not the open critical ones, each linking to its own page');
    check(dlq > 0 && aAdmin.items.some((i) => i.id === 'dlq' && i.route === '/connectivity' && i.title.startsWith(`${dlq} record`)), 'assigned: the admin’s dead-letter queue item is missing or wrong');

    check(aAdmin.title === 'Assigned to you', 'assigned: the admin’s panel title changed');
    const aCxo = (await api('GET', '/assigned', CXO)).json;
    check(aCxo.title === 'For your attention', 'assigned: the Group head’s panel is not titled "For your attention"');
    const mgmtActions = open.flatMap((a) => a.actions.filter((x) => !x.applied && MANAGEMENT_ACTION_ROLES.includes(x.role)));
    const actionItems = aCxo.items.filter((i) => i.id !== 'impact' && i.id !== 'more-actions');
    const L = IMPACT.ledger().fleet;
    check(JSON.stringify(MANAGEMENT_ACTION_ROLES) === JSON.stringify(['Energy manager', 'Quality manager']) && mgmtActions.length > 0 && actionItems.length === Math.min(5, mgmtActions.length) && actionItems.every((i) => MANAGEMENT_ACTION_ROLES.some((r) => i.detail.startsWith(`${r} · `)) && mgmtActions.some((x) => x.text === i.title)), 'assigned: the Group head’s actions are not the advisory actions that name a management role');
    const impItem = aCxo.items.find((i) => i.id === 'impact');
    check(impItem && impItem.route === '/impact' && impItem.title.includes(`₹${L.totalLakh.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} lakh`) && impItem.title.includes(`₹${L.approvedLakh.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} lakh`) && /estimated/.test(impItem.detail) && /View only/.test(aCxo.note), 'assigned: the Group head’s AI impact totals do not match the ledger, or are not labelled as estimates');

    const aPlant = (await api('GET', '/assigned', PLANT)).json;
    check(aPlant.title === 'Assigned to you' && aPlant.roleLabel === 'Plant manager · Mattampally', 'assigned: the plant manager’s panel title or role label is wrong');
    const mtp = open.filter((a) => a.plant === 'MTP');
    check(aPlant.enabled && aPlant.items.length === mtp.length && aPlant.items.every((i) => i.plant === 'MTP' && mtp.some((a) => a.id === i.id && a.route === i.route)) && !aPlant.items.some((i) => open.some((a) => a.plant !== 'MTP' && a.id === i.id)), 'assigned: the plant manager’s list is not exactly the open advisories at Mattampally');
    check(mtp.length === 0 || mtp.every((a) => { const todo = a.actions.filter((x) => !x.applied); const i = aPlant.items.find((x) => x.id === a.id); return todo.length === 0 || i.detail.includes(`${todo[0].role}: ${todo[0].text}`); }), 'assigned: the plant manager’s items do not carry their actions');

    // Fleet: supervisor inbox, delayed trips, vehicles due for maintenance
    SUP.reset();
    const own = await mk(FLEET, 'Which vehicles need maintenance?');
    const other = await mk(QUALITY, 'Which vehicles are in transit?');
    const fm = FS.metrics(FS.world()); const maint = require('../fleet/views').maintenance(FS.world(), {});
    const dueVeh = new Set(maint.workOrders.filter((o) => o.status !== 'done').map((o) => o.vehicleId)).size;
    let aFleet = (await api('GET', '/assigned', FLEET)).json;
    check(aFleet.title === 'Assigned to you', 'assigned: the fleet supervisor’s panel title changed');
    const inboxItem = aFleet.items.find((i) => i.id === 'inbox');
    check(inboxItem && inboxItem.title.startsWith('1 request ') && inboxItem.route === '/fleet/supervisor' && !!other && !!own, 'assigned: the fleet supervisor’s inbox item should count requests awaiting, excluding their own question');
    check((fm.delayed === 0) === !aFleet.items.some((i) => i.id === 'trips') && (!fm.delayed || aFleet.items.find((i) => i.id === 'trips').title.startsWith(`${fm.delayed} delayed trip`)) && (dueVeh === 0 ? !aFleet.items.some((i) => i.id === 'maint') : aFleet.items.find((i) => i.id === 'maint').title.startsWith(`${dueVeh} vehicle`)) && aFleet.items.every((i) => i.route.startsWith('/fleet')), 'assigned: the fleet supervisor’s delayed trips or vehicles due for maintenance do not match the fleet data');
    SUP.setDelayMs(1); SUP.tick(Date.now() + 5000);
    aFleet = (await api('GET', '/assigned', FLEET)).json;
    SUP.resetDelay();
    check(/1 delayed/.test(aFleet.items.find((i) => i.id === 'inbox').detail) && aFleet.items.find((i) => i.id === 'inbox').tone === 'danger', 'assigned: a delayed request is not flagged in the fleet supervisor’s panel');
    SUP.reset();
    const none = (await api('GET', '/assigned', FLEET)).json;
    check(!none.items.some((i) => i.id === 'inbox'), 'assigned: the inbox item should be absent when nothing is waiting');
    for (const who of [QUALITY, PROCESS, ENERGY]) { const r = (await api('GET', '/assigned', who)).json; check(r.enabled === false && r.items.length === 0, `assigned: ${who} should have no panel`); }
    check(['usr-admin', 'usr-cxo', 'usr-plant', 'usr-fleet'].every((id) => ROLE_ACCESS[USERS.find((u) => u.id === id).role].assigned === true) && (await api('GET', '/assigned')).status === 401, 'assigned: panels are not limited to the four roles, or the route is open without sign-in');

    /* Executive summary */
    const ex = (await api('GET', '/executive', CXO)).json;
    const impact = IMPACT.ledger().fleet;
    check(ex.simulated === true && ex.cards.length === 6 && ex.cards.every((c) => c.id && c.value != null) && ex.cards.map((c) => c.id).join() === 'o.output,o.util,e.sec,e.green,q.bis28,d.completeness', 'executive: not six group KPI cards');
    check(ex.impact.foundLakh === impact.totalLakh && ex.impact.approvedLakh === impact.approvedLakh && ex.impact.appliedActions === impact.appliedActions && /Estimated/.test(ex.impact.basis), 'executive: AI impact headline differs from the ledger, or is not labelled as an estimate');
    const top = ADV.list().filter((a) => a.status === 'open').slice(0, 3).map((a) => a.id);
    check(ex.advisories.top.map((a) => a.id).join() === top.join() && ex.advisories.top.length <= 3, 'executive: the top three advisories are not the first three open ones');
    check(ex.plants.length === 2 && ex.plants.every((m) => m.best && m.worst && (m.goodUp ? m.best.value >= m.worst.value : m.best.value <= m.worst.value)), 'executive: best and worst plant are not ordered by the measure’s direction');
    check(ex.fleet.inTransit === FS.metrics(FS.world()).inTransit && ex.fleet.delayed === FS.metrics(FS.world()).delayed, 'executive: the fleet snapshot differs from the fleet data');
    check((await api('GET', '/executive')).status === 401, 'executive: open without signing in');
  } finally {
    if (flagWas === undefined) delete process.env.SHOW_DEMO_LOGINS; else process.env.SHOW_DEMO_LOGINS = flagWas;
    SUP.resetDelay();
    DEMO.reset(); SUP.reset();
    await new Promise((r) => srv.close(r));
  }
};
