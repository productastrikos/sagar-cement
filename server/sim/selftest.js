// Plausibility self-test: `node server/sim/selftest.js`
// Boots the simulation in-process (no HTTP) and asserts the guarantees the UI
// relies on: card == drawer hero, honest forecasts, determinism, and that every
// scenario's evidence actually shows up in the data it claims.
const E = require('./engine');
const SC = require('./scenarios');
const LAB = require('./lab');
const PW = require('./power');
const CN = require('./connectivity');
const I = require('../kpi/insight');
const { KPIS } = require('../kpi/registry');
const { byId } = require('../domain/plants');

let failed = 0; let passed = 0;
const check = (ok, msg) => { if (ok) passed += 1; else { failed += 1; console.log(`  ✗ ${msg}`); } };

const timer = E.start(); clearInterval(timer);
for (let i = 0; i < 6; i++) E.tick(true);

console.log('KPI contract');
for (const k of KPIS) {
  const horizons = k.grain === 'rec' ? ['30D', '90D', '180D', '1Y'] : ['12H', '24H', '7D', '30D'];
  for (const tf of horizons) {
    const a = I.insight(k.id, { tf }); const s = a.series; const n = s.nowIndex;
    check(I.card(k.id).value === a.hero.display, `${k.id} ${tf}: card ${I.card(k.id).value} ≠ hero ${a.hero.display}`);
    if (s.canForecast) check(Math.abs(s.forecast[n] - s.actual[n]) < 1e-9, `${k.id} ${tf}: forecast does not start at NOW`);
    for (let i = n; i < s.forecast.length; i++) if (s.lower[i] != null && !(s.lower[i] <= s.forecast[i] + 1e-9 && s.forecast[i] <= s.upper[i] + 1e-9)) { check(false, `${k.id} ${tf}: band does not bracket forecast at ${i}`); break; }
    check(JSON.stringify(I.insight(k.id, { tf }).series) === JSON.stringify(s), `${k.id} ${tf}: not deterministic`);
  }
}

console.log('Scenario evidence');
const run = (key, plant) => { const s = SC.start(key, plant); s.startedAt -= 60000; for (let i = 0; i < 40; i++) E.tick(true); return s; };
run('S3', 'JRB'); run('S5', 'MTP');
for (let i = 0; i < 400; i++) LAB.tick(() => false);
const samples = LAB.lab.samples;
check(samples.some((x) => x.plant === 'MTP' && x.instrument === 'xrd' && x.stage === 'Cement' && x.line === 'CM1' && x.params['Gypsum dehydration'] > 65), 'S5: no cement XRD sample above 65% gypsum dehydration on CM1');
check(samples.some((x) => x.plant === 'JRB' && x.stage === 'Hot meal' && x.params.SO3 > 3.5), 'S3: no hot-meal SO3 above 3.5%');
check(samples.some((x) => x.plant === 'JRB' && x.instrument === 'cal' && String(x.params.Basis).startsWith('ADB')), 'S3: no preliminary ADB calorimeter record');
check(samples.some((x) => x.plant === 'JJP' && x.instrument === 'mic' && x.params['Glass content'] < 85), 'S6: no slag glass below 85%');
const cba = samples.filter((x) => x.plant === 'MTP' && x.instrument === 'cba').slice(0, 5).map((x) => x.params['Predicted raw-meal CaO']);
const xrf = samples.filter((x) => x.plant === 'MTP' && x.instrument === 'xrf' && x.stage === 'Raw meal').slice(0, 5).map((x) => x.params.CaO);
const avg = (a) => a.reduce((p, c) => p + c, 0) / (a.length || 1);
check(cba.length && xrf.length && avg(cba) - avg(xrf) > 0.3, `S1: cross-belt vs XRF residual ${(avg(cba) - avg(xrf)).toFixed(2)} not above 0.3`);
check(Number(I.card('q.fcaoInSpec', { plant: 'MTP' }).raw) < 80, 'S1: Mattampally free lime in spec not depressed');
/* every KPI card carries one short plain line, and there is no stray line for a KPI that does not exist */
{
  const BL = require('../kpi/blurbs');
  const ids = new Set(KPIS.map((k) => k.id));
  const missing = KPIS.filter((k) => !BL[k.id] || !String(BL[k.id]).trim()).map((k) => k.id);
  check(!missing.length, `KPI descriptions: no line for ${missing.join(', ')}`);
  check(Object.keys(BL).every((id) => ids.has(id)), `KPI descriptions: a line for a KPI that does not exist: ${Object.keys(BL).filter((id) => !ids.has(id)).join(', ')}`);
  check(Object.values(BL).every((t) => String(t).length <= 64), `KPI descriptions: a line over 64 characters: ${Object.entries(BL).filter(([, t]) => String(t).length > 64).map(([i]) => i).join(', ')}`);
  check(KPIS.every((k) => { const c = I.card(k.id); return !c || c.blurb === BL[k.id]; }), 'KPI descriptions: a card does not carry its line');
}

console.log('Power & data');
run('E1', 'DCP').startedAt -= 90000;
for (let i = 0; i < 40; i++) E.tick(true);
check(PW.power.DCP.projected > 95, `E1: Dachepalli projected MD ${PW.power.DCP.projected}% not above 95%`);
check(PW.mdExposure(byId.JRB, 115).rs === 0, 'MP: 100–120% CMD should carry no penalty');
check(PW.mdExposure(byId.DCP, 125).rs > 0, 'AP: 125% CMD should carry a penalty');
CN.wanOutage('MTP', 30);
for (let i = 0; i < 4; i++) E.tick(true);
check(CN.conn.gateways.MTP.buffer > 20, 'WAN outage: Mattampally buffer did not grow');
check(CN.conn.gateways.MTP.lostTotal === 0, 'WAN outage: records lost');

console.log('Smart factory');
{
  const FX = require('./factory');
  const PR = require('./process');
  const FAC = require('./facility');
  const YARD = require('./yard');
  const SEC = require('./security');
  const TWIN = require('../twin');
  const ADV = require('./advisory');
  const base = { mtpTph: PR.state.JJP.cementTph };
  for (const [k, pl] of [['F1', 'MTP'], ['F2', 'JJP'], ['F3', 'MTP'], ['F4', 'GDP'], ['F5', 'DCP'], ['F6', 'MTP'], ['F7', 'MTP'], ['F8', 'MTP']]) run(k, pl);
  for (let i = 0; i < 20; i++) E.tick(true);
  const adv = ADV.list();
  const has = (id) => adv.find((a) => a.id === id);
  check(FX.get('MTP', 'labTemp') > 23.5, `F1: XRF room ${FX.get('MTP', 'labTemp').toFixed(1)} °C not above 23.5`);
  check(FAC.buildings('MTP').find((b) => b.id === 'LAB').ahus.some((a) => a.state === 'tripped'), 'F1: lab AHU-2 not shown tripped');
  check(I.card('b.labTemp', { plant: 'MTP' }).rag !== 'normal', 'F1: XRF room KPI still normal');
  check(has('ADV-F1-MTP')?.evidence[0].text.includes(String(Math.round(FX.get('MTP', 'labTemp') * 10) / 10)), 'F1: advisory FACT does not quote the live room temperature');
  check(FX.get('JJP', 'mccTemp') > 34, `F2: MCC room ${FX.get('JJP', 'mccTemp').toFixed(1)} °C not above 34`);
  check(PR.state.JJP.cementTph < base.mtpTph * 0.97, 'F2: Jajpur mill output not derated');
  check(FAC.air('MTP').headerBar < 6.0, `F3: air header ${FAC.air('MTP').headerBar} bar not below 6.0`);
  check(FAC.alarms('MTP').some((x) => x.area === 'air'), 'F3: no compressed-air alarm');
  check(FAC.cooling('GDP').towers[0].approach > 6.5, 'F4: CT-1 approach not above 6.5 °C');
  check(FAC.emergency('DCP').dg.some((d) => d.state === 'failed test'), 'F5: no DG shown failing its test');
  const y = YARD.view('MTP');
  check(y.queue > 20 && y.trucks.some((t) => t.overDetention), `F6: queue ${y.queue} without detention trucks`);
  check(y.weighbridges.find((w) => w.id === 'WB-3').state === 'calibration', 'F6: WB-3 not shown in calibration');
  const sv = SEC.view('MTP');
  check(sv.camOnline < 92 && sv.cameras.filter((c) => c.zoneId === 'PER' && c.state === 'offline').length >= 3, 'F7: perimeter cameras not offline');
  check(sv.events.some((e) => e.ruleKey === 'intrusion' && e.state === 'open'), 'F7: no open intrusion event');
  const fz = FAC.fire('MTP').zones.find((z) => z.id === 'FZ-COAL');
  check(fz.fault >= 3 && FAC.fire('MTP').hydrantBar < 6, 'F8: coal-mill detectors or hydrant pressure not impaired');
  const tw = TWIN.view('MTP');
  check(tw.zones.find((z) => z.id === 'coalmill').advisories.some((a) => a.id === 'ADV-F8-MTP'), 'F8: twin coal-mill zone has no advisory marker');
  check(TWIN.command('MTP').domains.find((d) => d.key === 'safety').rag === 'critical', 'F8: command centre safety tile not critical');
  // Applying both F6 actions clears the queue.
  ADV.apply('ADV-F6-MTP', 0, { username: 'selftest' }); ADV.apply('ADV-F6-MTP', 1, { username: 'selftest' });
  for (let i = 0; i < 60; i++) E.tick(true);
  check(FX.get('MTP', 'queue') < 15, `F6: queue ${FX.get('MTP', 'queue')} did not recover after actions`);
  // Every site entity stays consistent with its KPI card.
  for (const pid of Object.keys(byId)) {
    check(Math.abs(Number(I.card('y.queue', { plant: pid }).raw) - YARD.view(pid).queue) < 1e-9, `${pid}: yard queue card ≠ page`);
    check(Math.abs(Number(I.card('s.hydrantP', { plant: pid }).raw) - FAC.fire(pid).hydrantBar) < 0.01, `${pid}: hydrant card ≠ page`);
  }
}

console.log('AI impact ledger');
{
  const ADV = require('./advisory');
  const IM = require('./impact');
  const near = (x, y, tol = 0.2) => Math.abs(x - y) <= tol;
  const live = ADV.list();
  const monthly = (a) => !(a.impactOnce || a.key === 'PM');
  const expected = live.filter((a) => a.status !== 'dismissed' && monthly(a)).reduce((t, a) => t + (a.impactLakh || 0), 0)
    + Object.values(ADV.ledger).filter((l) => !live.some((a) => a.id === l.id) && monthly(l)).reduce((t, l) => t + l.impactLakh, 0);
  const expectedOnce = live.filter((a) => a.status !== 'dismissed' && !monthly(a)).reduce((t, a) => t + (a.impactLakh || 0), 0)
    + Object.values(ADV.ledger).filter((l) => !live.some((a) => a.id === l.id) && !monthly(l)).reduce((t, l) => t + l.impactLakh, 0);
  const L = IM.ledger();
  check(near(L.fleet.totalLakh, expected), `impact: fleet total ${L.fleet.totalLakh} ≠ sum of advisory impacts ${expected.toFixed(1)}`);
  check(near(L.fleet.openLakh + L.fleet.approvedLakh, L.fleet.totalLakh), 'impact: open + approved ≠ total');
  check(near(L.oneOff.totalLakh, expectedOnce), `impact: one-off total ${L.oneOff.totalLakh} ≠ sum of PM advisory impacts ${expectedOnce.toFixed(1)}`);
  check(near(L.plants.reduce((t, p) => t + p.totalLakh, 0), L.fleet.totalLakh), 'impact: plant rows do not add to the fleet');
  check(near(L.engines.reduce((t, e) => t + e.totalLakh, 0), L.fleet.totalLakh), 'impact: engine rows do not add to the fleet');
  check(near(L.domains.reduce((t, d) => t + d.totalLakh, 0), L.fleet.totalLakh), 'impact: domain rows do not add to the fleet');
  check(L.fleet.perTFound > 0 && L.plants.every((p) => p.cementTpd > 0), 'impact: ₹ per tonne not computed from cement output');
  check(L.estimated.includes('simulated') && L.estimated.includes('estimated'), 'impact: ₹ figures not labelled simulated / estimated');
  const target = live.find((a) => a.status === 'open' && a.impactLakh > 0 && monthly(a) && !ADV.ledger[a.id]);
  const before = L.fleet.approvedLakh;
  ADV.apply(target.id, 0, { username: 'selftest' });
  const L2 = IM.ledger();
  check(L2.fleet.approvedLakh > before, 'impact: applying an action did not raise approved ₹');
  check(near(L2.fleet.totalLakh, L.fleet.totalLakh, 0.3), 'impact: applying an action changed the total found');
  check(L2.applied.some((r) => r.id === target.id), 'impact: applied advisory missing from the approved list');
}

console.log('Before → Now proof');
{
  const ADV = require('./advisory');
  const SC2 = require('./scenarios');
  const open = ADV.list().filter((a) => a.status === 'open' && !ADV.ledger[a.id]);
  const a = open.find((x) => x.source === 'scenario') || open[0];
  const cardBefore = a ? I.card(ADV.PRIMARY_KPI[a.key], { plant: a.plant }) : null;
  ADV.apply(a.id, 0, { username: 'selftest' });
  const rec = ADV.ledger[a.id];
  check(rec && rec.before && Number.isFinite(Number(rec.before.raw)) && rec.before.kpi, `proof: ${a.id} stored no before-snapshot`);
  check(cardBefore && rec.before.kpi && Math.abs(Number(rec.before.raw) - Number(cardBefore.raw)) < 1e-9, 'proof: before-snapshot is not the KPI value at the moment of apply');
  const p = ADV.proofOf(a.id);
  check(p && p.before.display === rec.before.display && p.actionsApplied === 1, 'proof: Before → Now not built from the stored snapshot');
  check(p.status !== 'recovered' || rec.before.rag === 'normal', 'proof: reported recovered at the moment of apply');
  check(ADV.list().find((x) => x.id === a.id)?.proof?.kpi === rec.before.kpi, 'proof: advisory list item carries no proof');
  if (a.source === 'scenario') check(SC2.active.find((s) => s.key === a.key && s.plant === a.plant)?.applied.has(0), 'proof: applying no longer feeds the scenario');
}

console.log('Predictive maintenance');
{
  const AS = require('./assets');
  const ADV = require('./advisory');
  const TWIN2 = require('../twin');
  for (const pid of Object.keys(byId)) {
    const a1 = AS.list(pid); const a2 = AS.list(pid);
    check(JSON.stringify(a1) === JSON.stringify(a2), `${pid}: asset list not deterministic`);
    const idx = Number(I.card('m.assetHealth', { plant: pid }).raw);
    const mean = a1.reduce((s, x) => s + x.health, 0) / a1.length;
    check(Math.abs(mean - idx) < 0.1, `${pid}: mean asset health ${mean.toFixed(2)} ≠ m.assetHealth ${idx.toFixed(2)}`);
    check(a1.every((x) => x.health <= 100 && x.health > 50 && x.daysLow <= x.daysToFailure && x.daysToFailure <= x.daysHigh && x.vibTrend.length === 14 && x.unplannedLakh > x.plannedLakh), `${pid}: asset fields out of range`);
    check(AS.top(pid, 5).length === Math.min(5, a1.length) && AS.top(pid, 5).every((x, i, arr) => !i || arr[i - 1].daysToFailure <= x.daysToFailure || arr[i - 1].risk !== x.risk), `${pid}: top assets not ranked by risk`);
  }
  const pm = ADV.list().filter((a) => a.key === 'PM');
  const urgent = AS.urgent();
  check(pm.length <= 1, 'PM: more than one predictive-maintenance advisory');
  check(!urgent || (pm.length === 1 && pm[0].assetId === urgent.id && urgent.daysToFailure < 14), 'PM: urgent asset has no advisory');
  const under = Object.keys(byId).flatMap((pid) => AS.list(pid)).filter((x) => x.daysToFailure < 14 && !x.plannedStop);
  check(!pm.length || under.some((x) => x.id === pm[0].assetId), 'PM: advisory raised for an asset not under 14 days');
  if (pm[0]) {
    const z = TWIN2.view(pm[0].plant).zones;
    check(z.find((x) => x.id === pm[0].zone).advisories.some((x) => x.id === pm[0].id), 'PM: advisory not routed to the asset twin zone');
    check(z.filter((x) => x.advisories.some((y) => y.id === pm[0].id)).length === 1, 'PM: advisory marks more than one twin zone');
    check(z.find((x) => x.id === pm[0].zone).assets.some((x) => x.id === pm[0].assetId), 'PM: twin zone does not list the asset');
    ADV.apply(pm[0].id, 0, { username: 'selftest' });
    check(AS.byAssetId(pm[0].assetId).plannedStop && !ADV.list().some((a) => a.key === 'PM'), 'PM: applying did not book the planned stop');
  }
}


console.log('Impact ledger: applied actions');
const pending = [];
const http = require('http');
const jwt = require('jsonwebtoken');
const express = require('express');
const { requireAuth, JWT_SECRET } = require('../middleware/auth');
// A throw-away API on an ephemeral port (never 3000/4000) so route behaviour and roles are tested for real.
const testApp = express();
testApp.use(express.json());
for (const r of ['core', 'factory', 'platform']) testApp.use('/api', requireAuth, require(`../routes/${r}`));
const testSrv = http.createServer(testApp);
const listening = new Promise((resolve) => testSrv.listen(0, '127.0.0.1', resolve));
const api = (method, path, who, body) => listening.then(() => new Promise((resolve, reject) => {
  const data = body ? JSON.stringify(body) : null;
  const req = http.request({ host: '127.0.0.1', port: testSrv.address().port, path: `/api${path}`, method, headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${jwt.sign({ sub: who }, JWT_SECRET)}` } : {}), ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}) } }, (res) => {
    let b = ''; res.on('data', (c) => { b += c; });
    res.on('end', () => { let json = null; try { json = JSON.parse(b); } catch { /* not json */ } resolve({ status: res.statusCode, json }); });
  });
  req.on('error', reject); if (data) req.write(data); req.end();
}));
{
  const ADV = require('./advisory');
  const IM = require('./impact');
  const monthly = Object.values(ADV.ledger).filter((l) => l.key !== 'PM');
  const L = IM.ledger();
  check(L.fleet.appliedEntries === monthly.filter((l) => l.applied.size > 0).length, `impact: ${L.fleet.appliedEntries} ledger entries ≠ ${monthly.length} recorded`);
  check(L.fleet.appliedActions === monthly.reduce((s, l) => s + l.applied.size, 0), 'impact: applied-actions count ≠ actions recorded on the ledger entries');
  check((L.fleet.approvedLakh > 0) === (L.fleet.appliedActions > 0), 'impact: approved ₹ and applied-actions count disagree about whether anything is applied');
  pending.push(api('GET', '/impact', 'usr-admin').then((r) => {
    const live = IM.ledger();
    check(r.status === 200 && r.json.fleet.appliedActions === live.fleet.appliedActions && r.json.fleet.appliedEntries === live.fleet.appliedEntries, 'impact: /api/impact applied-actions count ≠ the ledger');
    check(!r.json.cards.some((c) => c.id === 'a.applied'), 'impact: the old Actions applied KPI tile is still on the impact payload');
  }));
}

console.log('Demo incident: replay and reset');
{
  const ADV = require('./advisory');
  const IM = require('./impact');
  const AS = require('./assets');
  const DEMO = require('./demo');
  const s1 = () => SC.active.find((s) => s.key === 'S1' && s.plant === 'MTP');
  const settle = (n = 8) => { for (let i = 0; i < n; i++) E.tick(true); };
  DEMO.reset(); settle(4);
  check(s1() && s1().level > 0.8, 'demo: boot incident not at full level after reset');

  // Replay restarts the scenario from its start, and it escalates again from a clean point.
  const out = DEMO.replay('S1', 'MTP');
  check(s1().level === 0 && s1().applied.size === 0 && Date.now() - s1().startedAt < 2000, 'replay: scenario timeline not restarted');
  check(out.advisoryId === 'ADV-S1-MTP' && out.zone === 'kiln' && out.confidence === SC.DEFS.S1.confidence && out.impactLakh === SC.DEFS.S1.impact && out.actions.length === SC.DEFS.S1.actions.length, 'replay: response does not match the scenario definition');
  settle(3);
  check(s1().level < 0.12 && !ADV.list().some((a) => a.id === 'ADV-S1-MTP'), 'replay: advisory present before the incident has escalated');
  s1().startedAt -= 16000; settle(6);
  const mid = s1().level;
  check(mid > 0.12 && mid < 0.9, `replay: level ${mid.toFixed(2)} not mid-escalation`);
  s1().startedAt -= 60000; settle(14);
  check(s1().level > 0.9 && ADV.list().find((a) => a.id === 'ADV-S1-MTP')?.status === 'open', 'replay: incident did not escalate back to an open advisory');

  // A replay must not double-count the impact ledger.
  const others = IM.ledger().fleet.approvedLakh;
  ADV.apply('ADV-S1-MTP', 0, { username: 'selftest' });
  const first = IM.ledger();
  check(first.fleet.appliedActions >= 1 && ADV.ledger['ADV-S1-MTP'], 'replay: apply did not reach the ledger');
  DEMO.replay('S1', 'MTP');
  const cleared = IM.ledger();
  check(!ADV.ledger['ADV-S1-MTP'] && !cleared.applied.some((r) => r.id === 'ADV-S1-MTP'), 'replay: previous applied record not removed');
  check(Math.abs(cleared.fleet.approvedLakh - others) < 0.2 && cleared.fleet.appliedActions === first.fleet.appliedActions - 1, 'replay: ledger totals not rolled back for the replayed advisory');
  s1().startedAt -= 80000; settle(14);
  ADV.apply('ADV-S1-MTP', 0, { username: 'selftest' });
  const again = IM.ledger();
  check(Math.abs(again.fleet.approvedLakh - first.fleet.approvedLakh) < 0.2 && again.fleet.appliedActions === first.fleet.appliedActions && again.applied.filter((r) => r.id === 'ADV-S1-MTP').length === 1, 'replay: replayed incident inflated the AI impact ledger');
  check(ADV.list().find((a) => a.id === 'ADV-S1-MTP').actions.filter((x) => x.applied).length === 1, 'replay: stale applied actions survived the replay');
  let threw = 0;
  for (const [k, p] of [['NOPE', 'MTP'], ['S1', 'BYV'], ['S1', 'XXX']]) { try { DEMO.replay(k, p); } catch (e) { threw += e.status >= 400 ? 1 : 0; } }
  check(threw === 3, 'replay: bad scenario / plant / plant type not rejected');

  // Reset returns the simulation to its start state.
  PW.power.DCP.pf = 0.99; PW.power.GDP.solarPr = 0.9; CN.wanOutage('MTP', 30);
  ADV.effects.pfFix.DCP = true; ADV.effects.todAdopted.MTP = true;
  const pm = AS.urgent(); if (pm) AS.schedule(pm.id);
  ADV.apply('ADV-S6-JJP', 0, { username: 'selftest' });
  DEMO.reset();
  const keys = SC.active.map((s) => `${s.key}@${s.plant}`).sort();
  check(JSON.stringify(keys) === JSON.stringify(['S1@MTP', 'S6@JJP']) && SC.active.every((s) => s.level === 1 && s.applied.size === 0), `reset: scenarios not back to the boot pair (${keys})`);
  check(Object.keys(ADV.ledger).length === 0 && Object.values(ADV.effects).every((m) => Object.keys(m).length === 0), 'reset: ledger or advisory effects not cleared');
  const Z = IM.ledger();
  check(Z.fleet.approvedLakh === 0 && Z.fleet.appliedActions === 0 && Z.fleet.appliedEntries === 0 && Z.applied.length === 0, 'reset: impact ledger not back to zero applied');
  check(PW.power.DCP.pf === 0.972 && PW.power.GDP.solarPr === 0.74 && PW.power.MTP.pf === 0.982, 'reset: power factor / solar PR not restored');
  check(Object.values(CN.conn.gateways).every((g) => !g.downUntil), 'reset: edge outage not cleared');
  check(!pm || !AS.byAssetId(pm.id).plannedStop, 'reset: booked asset stop not cleared');
  settle(3);
  check(ADV.list().filter((a) => a.status !== 'open').length === 0, 'reset: advisories not all open again');
  for (const id of ['o.output', 'q.fcaoInSpec', 'e.sec', 'a.open']) check(JSON.stringify(I.insight(id, { tf: '24H' }).series) === JSON.stringify(I.insight(id, { tf: '24H' }).series), `reset: ${id} not deterministic afterwards`);
  check(I.card('o.output').value === I.insight('o.output', { tf: '24H' }).hero.display, 'reset: card ≠ drawer hero afterwards');

  // Endpoints are admin-only; rejected calls change nothing.
  // (No start time in the snapshot: later sections of this script call DEMO.reset() before these HTTP calls return, which restamps it and made this check race the clock.)
  const snap = () => JSON.stringify(SC.active.map((s) => [s.key, s.plant, s.applied.size]));
  const stateBefore = snap();
  pending.push((async () => {
    for (const who of ['usr-quality', 'usr-process', 'usr-energy']) {
      const a = await api('POST', '/demo/incident', who, { key: 'S1', plant: 'MTP' });
      const b = await api('POST', '/demo/reset', who, {});
      check(a.status === 403 && b.status === 403, `demo endpoints: ${who} got ${a.status}/${b.status}, expected 403`);
    }
    check((await api('POST', '/demo/incident', null, {})).status === 401 && (await api('POST', '/demo/reset', null, {})).status === 401, 'demo endpoints: anonymous call not rejected');
    check(snap() === stateBefore, 'demo endpoints: a rejected call still changed the simulation');
    const ok = await api('POST', '/demo/incident', 'usr-admin', { key: 'S1', plant: 'MTP' });
    check(ok.status === 200 && ok.json.zone === 'kiln' && ok.json.advisoryId === 'ADV-S1-MTP' && s1().level < 0.5, 'demo endpoints: admin replay failed');
    check((await api('POST', '/demo/incident', 'usr-admin', { key: 'NOPE' })).status === 404 && (await api('POST', '/demo/incident', 'usr-admin', { key: 'S1', plant: 'BYV' })).status === 400, 'demo endpoints: bad input not rejected');
    const rs = await api('POST', '/demo/reset', 'usr-admin', {});
    check(rs.status === 200 && Object.keys(ADV.ledger).length === 0 && s1().level === 1, 'demo endpoints: admin reset failed');
  })());
}

console.log('Trust & governance');
{
  const fs = require('fs');
  const path = require('path');
  const ADV = require('./advisory');
  const TRUST = require('./trust');
  const { AI_MODELS } = require('../twin/aiTwin');
  const DEMO = require('./demo');
  const advSource = fs.readFileSync(path.join(__dirname, 'advisory.js'), 'utf8');
  const twinNames = new Set(Object.values(AI_MODELS).flat().map((m) => m.name));
  const scenarioEngines = new Set(Object.values(SC.DEFS).map((d) => d.engine));
  const rows = TRUST.models();
  const names = rows.map((r) => r.name);
  check(rows.length > 0 && new Set(names).size === names.length, 'trust: empty table or duplicate model names');
  for (const r of rows) {
    const ok = r.source === 'twin' ? twinNames.has(r.name)
      : r.source === 'scenario' ? scenarioEngines.has(r.name)
        : advSource.includes(`'${r.name}'`) || advSource.includes(`${r.name} +`) || advSource.includes(`'${r.name} + `);
    check(ok, `trust: "${r.name}" (${r.source}) is in neither the twin nor the advisory catalogues`);
    check(r.version && r.lastRetrain && r.metric && ['Stable', 'Watch', 'Drifting'].includes(r.drift) && r.approval, `trust: "${r.name}" is missing a governance field`);
    const named = r.name.match(/\bv(\d+(?:\.\d+)?)/);
    check(!named || r.version === `v${named[1]}`, `trust: "${r.name}" version ${r.version} contradicts its own label`);
  }
  for (const n of twinNames) check(names.includes(n), `trust: twin model "${n}" missing from the table`);
  for (const e of scenarioEngines) check(names.includes(e), `trust: advisory engine "${e}" missing from the table`);
  for (const a of ADV.list()) check(names.some((n) => a.engine === n || a.engine.startsWith(`${n} +`) || a.engine.startsWith(`${n} (`)), `trust: live advisory engine "${a.engine}" not in the table`);
  const fc = rows.filter((r) => /28-day strength forecaster/i.test(r.name) && versionOf(r.name));
  function versionOf(n) { return /\bv\d/.test(n); }
  check(new Set(rows.filter((r) => /28-day strength forecaster/i.test(r.name)).map((r) => r.version)).size === 1 && fc.length > 0, 'trust: the 28-day forecaster shows more than one version');
  check(JSON.stringify(TRUST.models()) === JSON.stringify(rows), 'trust: table not deterministic');
  check(/person approves/.test(TRUST.STATEMENT) && /DCS/.test(TRUST.STATEMENT) && /simulated/.test(TRUST.NOTE), 'trust: governance statement or simulated label missing');
  DEMO.reset();
  for (let i = 0; i < 12; i++) E.tick(true);
  ADV.apply('ADV-S6-JJP', 1, { fullName: 'Selftest User', roleLabel: 'QA' });
  const ds = TRUST.decisions(10);
  check(ds.length >= 1 && ds.length <= 10 && ds[0].who === 'Selftest User' && ds[0].what === 'Applied AI recommendation' && /Jajpur/.test(ds[0].target) && ds[0].at, 'trust: latest advisory decision not read from the audit log');
  check(ds.every((d) => TRUST.decisions(100).some((x) => x.id === d.id)), 'trust: decisions are not from the audit log');
  DEMO.reset();
  pending.push(api('GET', '/platform/trust', 'usr-quality').then((r) => {
    check(r.status === 200 && r.json.models.length === rows.length && r.json.decisions.length <= 10 && /person approves/.test(r.json.statement), 'trust: /api/platform/trust payload wrong');
  }));
}

console.log('Display formats');
{
  const pm = require('./advisory').list().find((x) => x.key === 'PM');
  check(!pm || /Vibration \d+\.\d{2} mm\/s/.test(pm.evidence[0].text), 'display: PM evidence does not show vibration to two decimals');
}

console.log('AI shift report');
{
  const SIA = require('../routes/sia');
  const SECTIONS = ['summary', 'advisories', 'applied', 'alarms', 'power', 'data', 'data-notes', 'note'];
  const keyWas = process.env.LLM_API_KEY; const fetchWas = global.fetch;
  delete process.env.LLM_API_KEY;
  global.fetch = () => { throw new Error('shift report must not call a model without a key'); };
  const earlier = pending.slice();
  pending.push((async () => {
    await Promise.all(earlier);
    const fleet = await SIA.shiftReport(null);
    const one = await SIA.shiftReport('MTP');
    check(!fleet.llm && fleet.engine === 'templated', 'shift report: no-key report not templated');
    check(JSON.stringify(fleet.sections.map((s) => s.id)) === JSON.stringify(SECTIONS), 'shift report: sections differ from the contract');
    check(fleet.sections[0].body.length > 80 && /simulated|Simulated/.test(fleet.sections.at(-1).body), 'shift report: summary empty or note missing the simulated label');
    check(one.scope === 'MTP' && one.sections.find((s) => s.id === 'power').rows.length === 1, 'shift report: plant scope not applied');
    check(JSON.stringify((await SIA.shiftReport(null)).sections.map((s) => s.id)) === JSON.stringify(SECTIONS) && (await SIA.shiftReport(null)).sections[0].body === fleet.sections[0].body, 'shift report: templated summary not deterministic');
    // With a key, a model writes only the summary; the sections stay the same. A failing model falls back to the template.
    process.env.LLM_API_KEY = 'selftest-key';
    global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'Model-written summary.' } }] }) });
    const llm = await SIA.shiftReport(null);
    check(llm.llm && llm.sections[0].body === 'Model-written summary.' && JSON.stringify(llm.sections.slice(1)) === JSON.stringify(fleet.sections.slice(1)), 'shift report: model summary should replace only the summary section');
    global.fetch = async () => { throw new Error('network down'); };
    const origErr = console.error; console.error = () => {};
    const fb = await SIA.shiftReport(null);
    console.error = origErr;
    check(!fb.llm && fb.sections[0].body === fleet.sections[0].body, 'shift report: failing model did not fall back to the template');
    if (keyWas === undefined) delete process.env.LLM_API_KEY; else process.env.LLM_API_KEY = keyWas;
    global.fetch = fetchWas;
  })());
}

Promise.all(pending).then(() => require('../fleet/selftest')(check)).then(() => require('./selftest-roles')(check)).then(() => require('./selftest-benchmark')(check)).then(() => require('./selftest-floor')(check)).then(() => require('./selftest-seed')(check)).then(() => require('./selftest-consistency')(check)).then(() => { // fleet management; runs last because it resets the demo
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
});
