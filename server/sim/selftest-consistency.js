// Whole-app drift guard (the fleet has its own in fleet/selftest-consistency.js). Runs the real engine tick for 31 ticks and, at
// every tick, asks the real app (server/app.js, ephemeral port, never 3000, 4000 or 4100) the same question in every place it is
// answered, as every role, and fails on any difference:
//   • the same KPI cards for every role, the Executive summary against the Multisite overview, the AI impact ledger, the advisory
//     page, the header and the bell; the "Assigned to you" panels against the pages they link to (and how they print rupees)
//   • the Plant command centre, Yard and Security against the KPI cards and against each other, and against cement output
//   • fleet totals (idle + on a trip + in the workshop = the fleet)
//   • floor alerts through their whole life: the log, the advisory chips, the "waiting for you" count and the bell, per role
//   • Plant benchmark, Sustainability and the what-if against Energy, Overview and the KPI cards
//   • Reset demo: one fingerprint of every screen's state, identical after any amount of use followed by a reset
// Two differences are intentional and are asserted as what they are (see the "by definition" rules).

const http = require('http');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../middleware/auth');
const { PLANTS, byId } = require('../domain/plants');
const I = require('../kpi/insight');
const B = require('./benchmark');
const ENGINE = require('./engine');
const DEMO = require('./demo');
const ADV = require('./advisory');
const CN = require('./connectivity');
const FA = require('./floorAlerts');
const SEC = require('./security');
const { notifications } = require('./store');

const TICKS = 30;
const USERS = { admin: 'usr-admin', quality: 'usr-quality', process: 'usr-process', energy: 'usr-energy', cxo: 'usr-cxo', plant: 'usr-plant', fleet: 'usr-fleet' };
const KP = ['o.output', 'o.util', 'e.sec', 'e.shc', 'e.green', 'e.pfCostT', 'e.co2', 'e.tsr', 'q.bis28', 'q.fcaoInSpec', 'q.giveaway', 'd.completeness', 'a.open', 'a.critical', 'a.impact', 's.co2t', 's.afShare', 'y.queue', 'y.tat', 'x.camOnline', 'f.inTransit', 'f.delayed', 'f.onTime', 'f.idle', 'f.utilisation', 'f.dispatched', 'f.tonnes'];
const num = (s) => Number(String(s).replace(/[^0-9.\-]/g, ''));

module.exports = async function wholeAppChecks(check) {
  console.log(`Whole-app consistency (${TICKS + 1} ticks)`);
  const app = require('../app');
  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const call = (method, p, who, body) => new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request({ host: '127.0.0.1', port: srv.address().port, path: `/api${p}`, method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt.sign({ sub: USERS[who] || who }, JWT_SECRET)}` } }, (res) => {
      let b = ''; res.on('data', (c) => { b += c; });
      res.on('end', () => { let j = null; try { j = JSON.parse(b); } catch { /* not json */ } resolve(res.statusCode === 200 ? j : { __status: res.statusCode, ...(j || {}) }); });
    });
    req.on('error', reject); if (data) req.write(data); req.end();
  });
  const get = (p, who = 'admin') => call('GET', p, who);
  const fails = {}; const seen = new Set();
  const rule = (name, ok, detail, tick) => { seen.add(name); if (!ok && !fails[name]) fails[name] = `${name} (tick ${tick}): ${typeof detail === 'function' ? detail() : detail}`; };

  try {
    DEMO.reset();
    const fingerprint = async () => {
      const adv = (await get('/advisories')).list.map((a) => [a.id, a.status, a.actions.map((x) => x.applied)]);
      const im = (await get('/impact')).fleet;
      const live = await get('/live', 'plant');
      const cn = (await get('/connectivity')).quarantine.map((q) => [q.id, q.status]);
      const sec = (await get('/security?plant=MTP')).events.filter((e) => e.state === 'acknowledged').length;
      const recs = (await get('/kpi/e.sec')).advisory.recommendations.map((r) => r.applied);
      return JSON.stringify({ adv, im: [im.approvedLakh, im.appliedActions, im.appliedEntries], notices: live.notifications.length, unread: live.unread, floor: [(await get('/floor-alerts')).alerts.length, live.floor.waiting, Object.keys(live.floor.byAdvisory).length], cn, recs, inbox: (await get('/fleet/supervisor/inbox', 'fleet')).awaiting.length, secEvents: sec, scen: (await get('/scenarios')).library.map((s) => s.active.length) });
    };

    /* One floor alert in each state, raised at the first tick and followed to the end */
    ENGINE.tick();
    const advs = (await get('/advisories')).list.filter(FA.eligibleAdvisory);
    const a1 = advs.find((a) => a.plant === 'MTP');
    const mk = (who, extra = {}) => call('POST', '/floor-alerts', who, { advisoryId: a1.id, area: 'plant', channel: 'pa', severity: 'warning', message: 'A calm test message for the floor.', ...extra });
    const f1 = await mk('process', { submit: true }); const f2 = await mk('process', { submit: true, channel: 'vms' }); const f3 = await mk('process'); const f4 = await mk('plant', { submit: true });
    const planted = [f1, f2, f3, f4].every((x) => x.id);
    check(planted, 'consistency: could not raise the four floor alerts used to follow the log across ticks');

    let impId = null; let acted = 0;
    for (let tick = 0; tick <= TICKS; tick++) {
      if (tick > 0) ENGINE.tick();
      if (tick === 1) await call('POST', `/floor-alerts/${f1.id}/approve`, 'admin', {});
      if (tick === 2) await call('POST', `/floor-alerts/${f2.id}/reject`, 'plant', { reason: 'Not needed now' });
      /* People act on advisories while the clock runs, so the ₹ figures are checked part-approved, fully approved, dismissed and one-off too */
      if ([3, 6, 9, 12, 15].includes(tick)) {
        const open0 = (await get('/advisories')).list.filter((a) => a.status === 'open' && a.id !== a1.id); // a1 carries the floor alerts followed below; leave it alone
        const monthlyAdv = open0.filter((a) => !a.impactOnce && a.actions.length >= 3);
        if (tick === 3) impId = (monthlyAdv[0] || {}).id;
        const target = tick === 12 ? open0.find((a) => !a.impactOnce && a.id !== impId) : tick === 15 ? open0.find((a) => a.impactOnce) : open0.find((a) => a.id === impId);
        if (target) {
          const r = tick === 12 ? await call('POST', `/advisories/${target.id}/dismiss`, 'admin', {}) : await call('POST', `/advisories/${target.id}/apply`, 'admin', { idx: tick === 3 ? 0 : tick === 6 ? 1 : tick === 9 ? 2 : 0 });
          if (!r.__status) acted += 1;
          // The same instant, before the next tick: the card must already agree with the ledger (applying and dismissing refresh the advisory cards)
          const cardNow = ((await get('/kpis?ids=a.impact')).cards || [])[0]; const lNow = (await get('/impact')).fleet;
          rule('monthly ₹: straight after an advisory is applied or dismissed, the card already equals the ledger', cardNow && Math.abs(num(cardNow.value) - lNow.openLakh) < 0.051, () => `${cardNow && cardNow.value} vs ${lNow.openLakh}`, tick);
        }
      }

      /* Every role sees the same facts */
      const per = {};
      for (const u of Object.keys(USERS)) per[u] = { k: (await get(`/kpis?ids=${KP.join(',')}`, u)).cards, kp: (await get(`/kpis?ids=${KP.join(',')}&plant=MTP`, u)).cards, live: await get('/live', u), ov: (await get('/overview', u)).cards };
      for (const u of Object.keys(USERS).slice(1)) {
        rule('roles: every role sees the same all-plant KPI cards', JSON.stringify(per.admin.k.map((c) => [c.id, c.value, c.rag, c.foot])) === JSON.stringify(per[u].k.map((c) => [c.id, c.value, c.rag, c.foot])), () => u, tick);
        rule('roles: every role sees the same Mattampally KPI cards', JSON.stringify(per.admin.kp.map((c) => [c.id, c.value])) === JSON.stringify(per[u].kp.map((c) => [c.id, c.value])), () => u, tick);
        rule('roles: every role sees the same Overview cards', JSON.stringify(per.admin.ov.map((c) => [c.id, c.value])) === JSON.stringify(per[u].ov.map((c) => [c.id, c.value])), () => u, tick);
        rule('roles: every role gets the same advisory counts and summary in the header and bell', JSON.stringify([per.admin.live.advisory.counts, per.admin.live.advisory.summary]) === JSON.stringify([per[u].live.advisory.counts, per[u].live.advisory.summary]), () => u, tick);
      }
      const kp = Object.fromEntries(per.admin.k.map((c) => [c.id, c]));

      /* Executive, ledger, advisories, header, bell */
      const ex = await get('/executive', 'cxo'); const ov = await get('/overview'); const im = await get('/impact'); const adv = await get('/advisories'); const fl = await get('/fleet');
      const open = adv.list.filter((a) => a.status === 'open'); const L = im.fleet;
      for (const c of ex.cards) rule('executive: group cards = Multisite overview', ov.cards.find((x) => x.id === c.id)?.value === c.value, () => c.id, tick);
      rule('executive: AI impact = the ledger', ex.impact.foundLakh === L.totalLakh && ex.impact.approvedLakh === L.approvedLakh && ex.impact.openLakh === L.openLakh && ex.impact.appliedActions === L.appliedActions, () => JSON.stringify([ex.impact, L]), tick);
      rule('executive: open and critical advisories = the advisory page = header = KPI cards', ex.advisories.open === open.length && ex.advisories.open === per.admin.live.advisory.counts.open && ex.advisories.open === num(kp['a.open'].value) && ex.advisories.critical === per.admin.live.advisory.counts.critical && per.admin.live.advisory.counts.critical + per.admin.live.advisory.counts.high === num(kp['a.critical'].value), () => JSON.stringify([ex.advisories.open, open.length, per.admin.live.advisory.counts, kp['a.open'].value]), tick);
      // The ledger worked out again from the advisory list: each advisory's own estimate, less the part already approved (applied ÷ total actions).
      const stillOpen = (once) => adv.list.filter((a) => a.status !== 'dismissed' && !!a.impactOnce === once).reduce((s, a) => s + (a.impactLakh || 0) * (1 - (a.actions.length ? a.actions.filter((x) => x.applied).length / a.actions.length : 0)), 0);
      rule('impact: ledger monthly ₹ = the advisory list, less what is approved; one-off kept apart', Math.abs(L.openLakh - stillOpen(false)) < 0.2 && Math.abs(im.oneOff.openLakh - stillOpen(true)) < 0.2, () => `${L.openLakh} vs ${stillOpen(false)}; ${im.oneOff.openLakh} vs ${stillOpen(true)}`, tick);
      rule('impact: the bell quotes the ledger (monthly and one-off, one decimal)', per.admin.live.advisory.summary[2].startsWith(`₹${L.openLakh.toFixed(1)} lakh a month`) && (im.oneOff.openLakh > 0 ? per.admin.live.advisory.summary[2].includes(`plus ₹${im.oneOff.openLakh.toFixed(1)} lakh one-off`) : !/one-off/.test(per.admin.live.advisory.summary[2])), () => `${per.admin.live.advisory.summary[2]} vs ${L.openLakh}/${im.oneOff.openLakh}`, tick);
      /* ONE monthly ₹ figure. The AI impact ledger owns it; the bell, the header, the Advisory page's "Impact still open" card (all plants and each
         plant, card and drawer), the Executive summary and the Group head's panel must all quote it, in the same tick, applied actions or not.
         "Still open" (what is left to approve) and "Found" (open + approved) are two labelled figures of the same ledger, and they add up. */
      const live0 = per.admin.live; const line = live0.advisory.summary[2]; const impCxo = (await get('/assigned', 'cxo')).items.find((i) => i.id === 'impact');
      const bellOpen = Number((line.match(/^₹([\d,.]+) lakh a month/) || [])[1]);
      const cardOpen = num(kp['a.impact'].value);
      rule('monthly ₹: the bell, the header, the Advisory card and the Executive summary all quote the ledger’s "Still open"', [bellOpen, cardOpen, ex.impact.openLakh].every((v) => Math.abs(v - L.openLakh) < 0.051), () => `bell/header ${bellOpen}, card ${cardOpen}, Executive ${ex.impact.openLakh}, ledger ${L.openLakh}`, tick);
      rule('monthly ₹: the Executive summary and the Group head’s panel quote the ledger’s "Found" and "Approved"', ex.impact.foundLakh === L.totalLakh && ex.impact.approvedLakh === L.approvedLakh && impCxo.title === `AI impact: ₹${L.totalLakh.toFixed(1)} lakh a month found, ₹${L.approvedLakh.toFixed(1)} lakh approved`, () => `${impCxo.title} vs ${L.totalLakh}/${L.approvedLakh}`, tick);
      rule('monthly ₹: found = approved + still open, on the ledger, the Executive summary and the plants', Math.abs(L.totalLakh - (L.approvedLakh + L.openLakh)) < 0.15 && Math.abs(ex.impact.foundLakh - (ex.impact.approvedLakh + ex.impact.openLakh)) < 0.15 && Math.abs(im.plants.reduce((s, p) => s + p.openLakh, 0) - L.openLakh) < 0.35, () => `${L.totalLakh} vs ${L.approvedLakh} + ${L.openLakh}`, tick);
      rule('monthly ₹: the card is the monthly figure only (the one-off amount is not in it); its footer states the one-off amount the ledger keeps apart', Math.abs(cardOpen - (L.openLakh + im.oneOff.openLakh)) > 0.05 || im.oneOff.openLakh < 0.05, () => `${cardOpen} vs ${L.openLakh} + ${im.oneOff.openLakh}`, tick);
      rule('monthly ₹: the card footer shows the one-off ₹ exactly as the AI impact page does', im.oneOff.openLakh > 0 ? kp['a.impact'].foot === `₹${im.oneOff.openLakh.toFixed(1)} lakh one-off` : !/one-off/.test(kp['a.impact'].foot || ''), () => `${kp['a.impact'].foot} vs ${im.oneOff.openLakh}`, tick);
      const drawer = await get('/kpi/a.impact');
      rule('monthly ₹: the Advisory card’s drawer shows the card’s value and footer', drawer.hero.display === kp['a.impact'].value && drawer.hero.sub === kp['a.impact'].foot, () => `${drawer.hero.display}/${drawer.hero.sub} vs ${kp['a.impact'].value}/${kp['a.impact'].foot}`, tick);
      rule('monthly ₹: the card is titled "Impact still open" (it is what is left to approve), on the card, in every role’s cards and in its drawer’s definition', ['admin', 'cxo', 'plant'].every((u) => per[u].k.find((x) => x.id === 'a.impact').label === 'Impact still open') && kp['a.impact'].label === 'Impact still open' && /^Impact still open:/.test(drawer.definition) && !/Impact found/i.test(JSON.stringify([kp['a.impact'], drawer.definition])), () => `${kp['a.impact'].label} / ${drawer.definition.slice(0, 40)}`, tick);
      const pcards = await Promise.all(im.plants.map(async (p) => ({ p, c: ((await get(`/kpis?ids=a.impact&plant=${p.plant}`)).cards || [])[0] })));
      for (const { p, c } of pcards) {
        rule('monthly ₹: each plant’s card = that plant’s "Still open" on the AI impact page', c && Math.abs(num(c.value) - p.openLakh) < 0.051, () => `${p.plant}: ${c && c.value} vs ${p.openLakh}`, tick);
        const onceHere = im.oneOff.items.filter((i) => i.plantName === p.plantName && i.status !== 'approved').reduce((s, i) => s + i.impactLakh - i.approvedLakh, 0);
        rule('monthly ₹: a plant’s card footer names its one-off ₹ only where that plant has one open', c && /one-off/.test(c.foot || '') === onceHere > 0.05, () => `${p.plant}: "${c && c.foot}" vs one-off ${onceHere}`, tick);
      }
      const outSum = ov.plants.reduce((s, p) => s + p.output, 0);
      rule('cement: fleet output card = sum of the plants; AI impact tonnes = the card', Math.abs(num(kp['o.output'].value) - outSum) <= 6 && Math.abs(L.cementTpd - num(kp['o.output'].value)) <= 6, () => `${kp['o.output'].value} / ${outSum} / ${L.cementTpd}`, tick);
      const c = fl.counts;
      rule('fleet: idle + on a trip + in the workshop = the fleet; the idle card = idle vehicles', c.idle + c.onTrip + c.maintenance === c.vehicles && num(kp['f.idle'].value) === c.idle, () => JSON.stringify(c), tick);
      rule('executive: fleet snapshot = the Live tracking cards', ex.fleet.inTransit === num(kp['f.inTransit'].value) && ex.fleet.delayed === num(kp['f.delayed'].value) && ex.fleet.onTimePct === num(kp['f.onTime'].value), () => JSON.stringify(ex.fleet), tick);

      /* "Assigned to you" panels */
      const as = {}; for (const u of ['admin', 'cxo', 'plant', 'fleet', 'process']) as[u] = await get('/assigned', u);
      const crit = open.filter((a) => a.severity === 'critical'); const more = as.admin.items.find((i) => i.id === 'more-critical');
      rule('assigned: administrator’s critical advisories = the advisory page', as.admin.items.filter((i) => i.tone === 'danger' && i.id !== 'more-critical').length + (more ? Number(more.title.match(/\d+/)[0]) : 0) === crit.length, () => '', tick);
      const dlq = (await get('/connectivity')).quarantine.filter((q) => q.status === 'quarantined').length; const dlqItem = as.admin.items.find((i) => i.id === 'dlq');
      rule('assigned: administrator’s dead-letter count = Connectivity', (dlqItem ? Number(dlqItem.title.match(/\d+/)[0]) : 0) === dlq, () => `${dlqItem && dlqItem.title} vs ${dlq}`, tick);
      const imp = as.cxo.items.find((i) => i.id === 'impact'); const f1d = (n) => n.toFixed(1);
      rule('assigned: Group head’s AI impact line = the ledger, printed with one decimal like the Executive page', imp.title === `AI impact: ₹${f1d(L.totalLakh)} lakh a month found, ₹${f1d(L.approvedLakh)} lakh approved` && imp.detail.startsWith(`${L.appliedActions} action`), () => imp.title, tick);
      const mine = open.filter((a) => a.plant === 'MTP');
      rule('assigned: plant manager’s items = the open advisories at Mattampally', as.plant.items.length === mine.length && as.plant.items.every((i) => mine.some((a) => a.id === i.id)), () => '', tick);
      const fi = (id) => as.fleet.items.find((i) => i.id === id); const mt = await get('/fleet/maintenance');
      rule('assigned: fleet supervisor’s delayed trips and vehicles due = the Live tracking card and the Maintenance page', (fi('trips') ? Number(fi('trips').title.match(/\d+/)[0]) : 0) === num(kp['f.delayed'].value) && (fi('maint') ? Number(fi('maint').title.match(/\d+/)[0]) : 0) === mt.summary.vehiclesDue, () => '', tick);
      rule('assigned: roles without a panel get none', as.process.enabled === false, () => '', tick);

      /* Command centre, Yard, Security */
      for (const pid of ['MTP', 'DCP', 'JJP']) {
        const cm = await get(`/command?plant=${pid}`); const yd = await get(`/yard?plant=${pid}`); const sc = await get(`/security?plant=${pid}`); const kk = Object.fromEntries((await get(`/kpis?ids=${KP.join(',')}&plant=${pid}`)).cards.map((x) => [x.id, x])); const adp = (await get(`/advisories?plant=${pid}`)).list.filter((a) => a.status === 'open');
        for (const x of cm.cards) rule('command: header cards = the KPI cards', !kk[x.id] || kk[x.id].value === x.value, () => `${pid} ${x.id}`, tick);
        for (const d of cm.domains) for (const x of d.cards) rule('command: domain tiles = the KPI cards', !kk[x.id] || kk[x.id].value === x.value, () => `${pid} ${x.id}`, tick);
        rule('command: "Deal with first" and the domain tiles’ advisory counts = the open advisories', cm.advisories.length === adp.length && cm.domains.reduce((s, d) => s + d.advisories, 0) === adp.length, () => `${pid} ${cm.advisories.length}/${cm.domains.reduce((s, d) => s + d.advisories, 0)}/${adp.length}`, tick);
        const yc = Object.fromEntries(yd.cards.map((x) => [x.id, x]));
        rule('yard: cards = the numbers on the page', num(yc['y.queue'].value) === yd.queue && num(yc['y.tat'].value) === Math.round(yd.tat) && num(yc['y.trucksIn'].value) === yd.trucksIn && num(yc['y.detention'].value) === yd.detentionLakh, () => pid, tick);
        // BY DEFINITION: the queue card counts the DISPATCH gate only; the page also lists the inbound-materials gate's own queue.
        rule('yard (by definition): the dispatch gate’s waiting trucks = the queue card = the queue list', yd.gates.find((g) => g.kind === 'outbound').waiting === yd.queue && yd.trucks.length === Math.min(yd.queue, 40), () => `${pid} ${yd.gates.map((g) => g.kind + g.waiting)} vs ${yd.queue}`, tick);
        rule('security: the cards = the KPI cards and the page figure', sc.cards.find((x) => x.id === 'x.camOnline').value === kk['x.camOnline'].value && Math.abs(sc.camOnline - num(kk['x.camOnline'].value)) < 0.06, () => pid, tick);
        // BY DEFINITION: the card is a percentage; the list holds whole cameras, so it can only be as close as one camera in the estate.
        const off = sc.cameras.filter((x) => x.state === 'offline').length;
        rule('security (by definition): offline cameras = the card’s share to within half a camera; zone table adds up to the list', Math.abs(off - ((100 - sc.camOnline) / 100) * sc.cameras.length) <= 0.55 && // within half a camera (the card is printed to one decimal)
           sc.zones.reduce((s, z) => s + z.cams, 0) === sc.cameras.length && sc.zones.reduce((s, z) => s + z.online, 0) === sc.cameras.length - off, () => pid, tick);
        const ovp = ov.plants.find((p) => p.id === pid);
        rule('cement: command output card = Overview; yard dispatch is of the same order (dispatch is not production)', num(cm.cards.find((x) => x.id === 'o.output').value) === ovp.output && Math.abs(yd.dispatchTpd - ovp.output) / ovp.output < 0.08, () => `${pid} ${yd.dispatchTpd} vs ${ovp.output}`, tick);
      }

      /* Plant benchmark, Sustainability, what-if (the detail is in selftest-benchmark.js; here, against the pages that quote them) */
      const bm = await get('/benchmark'); const en = await get('/energy'); const em = await get('/sustainability/emissions'); const wi = await get('/benchmark/whatif?plant=MTP');
      for (const pl of ov.plants) {
        rule('benchmark: SEC and green share = Overview = Energy', bm.measures.find((m) => m.id === 'e.sec').cells[pl.id].display === pl.sec && bm.measures.find((m) => m.id === 'e.green').cells[pl.id].display === pl.green && num(pl.sec) === en.plants.find((p) => p.id === pl.id).sec, () => pl.id, tick);
        rule('sustainability: reported Scope 1+2 shown beside the estimate = Energy', em.plants.find((p) => p.id === pl.id).reported === en.plants.find((p) => p.id === pl.id).co2, () => pl.id, tick);
        rule('sustainability: CO₂ per tonne = its KPI card; alternative fuel share = the Energy TSR card', String(em.plants.find((p) => p.id === pl.id).co2) === I.card('s.co2t', { plant: pl.id }).value.replace(/,/g, '') && (byId[pl.id].type !== 'integrated' || I.card('s.afShare', { plant: pl.id }).value === I.card('e.tsr', { plant: pl.id }).value), () => pl.id, tick);
      }
      rule('what-if: the baseline = the Energy page cost and the CO₂ card', Math.round(wi.current.cost) === en.plants.find((p) => p.id === 'MTP').pfCost && String(Math.round(wi.current.co2)) === I.card('s.co2t', { plant: 'MTP' }).value.replace(/,/g, ''), () => JSON.stringify(wi.current), tick);

      /* Floor alerts through their life: log, chips, waiting count, bell */
      const log = {}; const lv = {};
      for (const u of ['admin', 'cxo', 'plant', 'process', 'quality', 'energy']) { log[u] = (await get('/floor-alerts', u)).alerts; lv[u] = await get('/live', u); }
      const adm = log.admin;
      rule('floor: the four alerts keep their ids, plant, area, channel, message and requester for as long as they live', adm.length === 4 && [f1, f2, f3, f4].every((f) => adm.find((a) => a.id === f.id && a.plant === 'MTP' && a.requestedBy.id === f.requestedBy.id && a.message === f.message)), () => JSON.stringify(adm.map((a) => a.id)), tick);
      const st = (id) => adm.find((a) => a.id === id)?.status;
      rule('floor: each alert is in the state its history says (before approval nothing is sent)', (tick === 0 ? st(f1.id) === 'awaiting_approval' : tick === 1 ? ['sent'].includes(st(f1.id)) : tick >= 1 + FA.ACK_TICKS ? st(f1.id) === 'acknowledged' : ['sent', 'acknowledged'].includes(st(f1.id))) && (tick < 2 ? st(f2.id) === 'awaiting_approval' : st(f2.id) === 'rejected') && st(f3.id) === 'draft' && st(f4.id) === 'awaiting_approval', () => `${tick}: ${adm.map((a) => a.id + ':' + a.status)}`, tick);
      for (const u of ['admin', 'cxo', 'process', 'quality', 'energy']) rule('floor: every role that may see the log sees the same alerts and statuses', JSON.stringify(log[u].map((a) => [a.id, a.status])) === JSON.stringify(adm.map((a) => [a.id, a.status])), () => u, tick);
      for (const u of ['admin', 'cxo', 'plant', 'process']) {
        const chips = Object.values(lv[u].floor.byAdvisory).flat();
        rule('floor: the advisory chips = the log rows, same ids and statuses', chips.length === log[u].length && chips.every((x) => log[u].find((a) => a.id === x.id)?.status === x.status), () => u, tick);
        rule('floor: "waiting for you" = the rows with an Approve button', lv[u].floor.waiting === log[u].filter((a) => a.can.approve).length, () => `${u} ${lv[u].floor.waiting}`, tick);
        const sent = adm.filter((a) => a.sentAt).length;
        rule('floor: the bell holds one "sent" notice per alert that was sent, and the unread count = the unread notices', lv[u].notifications.filter((n) => /^Floor alert sent/.test(n.title)).length === sent && lv[u].unread === lv[u].notifications.filter((n) => !n.read).length, () => `${u} ${sent}`, tick);
      }
      rule('floor: the fleet supervisor has no floor alerts in the log, chips, count or bell', (await get('/floor-alerts', 'fleet')).__status === 403 && (await get('/live', 'fleet')).notifications.every((n) => !/Floor alert/.test(n.title)), () => '', tick);
      const advNow = Object.fromEntries(adv.list.map((a) => [a.id, a]));
      rule('floor: an alert’s plant, severity and title = its advisory', adm.every((a) => { const d = advNow[a.advisoryId]; return !d || (a.plantName === d.plantName && a.advisorySeverity === d.severity && a.advisoryTitle === d.title); }), () => '', tick);
      const panel = await get(`/floor-alerts/draft?advisory=${a1.id}`, 'process');
      rule('floor: the request panel’s plant, severity and wording come from the advisory', panel.__status ? !advNow[a1.id] || !FA.eligibleAdvisory(advNow[a1.id]) : panel.advisory.plantName === a1.plantName && panel.advisory.title === a1.title && panel.message.includes(a1.plantName), () => '', tick);
    }
    check(acted >= 4, `whole-app consistency: only ${acted} of the 5 advisory actions (part-apply, apply, finish, dismiss, one-off) could be made, so the ₹ rules did not see an approved state`);
    for (const msg of Object.values(fails)) check(false, `whole-app consistency: ${msg}`);
    for (const name of seen) if (!fails[name]) check(true, name);
    console.log(`  ${TICKS + 1} states checked against ${seen.size} rules, ${Object.keys(fails).length} drifting`);

    /* Reset demo: use everything, reset, and the whole app is back at one start state */
    DEMO.reset(); ENGINE.tick(); ENGINE.tick();
    const start = await fingerprint(); const epoch0 = (await get('/live')).epoch;
    const advs2 = (await get('/advisories')).list;
    const s1 = advs2.find((a) => a.id === 'ADV-S1-MTP');
    await call('POST', `/advisories/${s1.id}/apply`, 'admin', { idx: 0 });
    await call('POST', `/advisories/${advs2.find((a) => a.status === 'open' && a.id !== s1.id).id}/dismiss`, 'admin', {});
    await call('POST', '/kpi/e.sec/apply', 'admin', { recId: (await get('/kpi/e.sec')).advisory.recommendations[0].id, text: 'x' });
    const q = (await get('/connectivity')).quarantine.find((x) => x.status === 'quarantined'); if (q) await call('POST', `/connectivity/quarantine/${q.id}`, 'admin', { action: 'release' });
    CN.malformed('MTP');
    const ev = (await get('/security?plant=MTP')).events.find((e) => e.state === 'open'); if (ev) await call('POST', `/security/events/${ev.id}/ack`, 'admin', { plant: 'MTP' });
    await call('POST', '/director/reset', 'admin', {}); // blank plant: no scenario at all
    await call('POST', '/scenarios/S2/start', 'admin', { plant: 'GDP' });
    ENGINE.tick(); ENGINE.tick();
    const adv3 = (await get('/advisories')).list.find((a) => a.status === 'open' && ['critical', 'high'].includes(a.severity));
    if (adv3) { const al = await call('POST', '/floor-alerts', 'process', { advisoryId: adv3.id, area: 'plant', channel: 'pa', severity: 'warning', message: 'A calm test message for the floor.', submit: true }); if (al.id) await call('POST', `/floor-alerts/${al.id}/approve`, 'admin', {}); }
    await call('POST', '/fleet/chat', 'fleet', { text: 'Which trucks are late?' }).catch(() => null);
    const dirty = await fingerprint();
    check(dirty !== start, 'whole-app consistency: the test did not change anything before the reset, so it proves nothing');
    await call('POST', '/demo/reset', 'admin', {}); ENGINE.tick(); ENGINE.tick();
    const after = await fingerprint();
    check(after === start, `whole-app consistency: Reset demo did not return every screen to the same start state:\n      start ${start.slice(0, 260)}\n      after ${after.slice(0, 260)}`);
    check((await get('/live')).epoch === epoch0 + 2, 'whole-app consistency: the reset counter should have moved once for the Director reset and once for the full reset'); // lets a screen drop its own what-if state
    const w = B.whatIf('MTP', {});
    check(w.changed.length === 0 && w.delta.cost === 0 && Math.round(w.current.cost) === (await get('/energy')).plants.find((p) => p.id === 'MTP').pfCost, 'whole-app consistency: after a reset the what-if should sit exactly on today’s Energy figures');
    check(SEC.acked.size === 0 && ADV.list().every((a) => !a.actions.some((x) => x.applied)) && notifications.length === 0, 'whole-app consistency: acknowledgements, applied actions and the bell must all be empty after a reset');
  } finally {
    srv.close();
    DEMO.reset();
  }
  void PLANTS;
};
