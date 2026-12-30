// Plant benchmark and Sustainability checks. Runs the real engine tick for 31 ticks and, at every tick, compares what the
// two new pages are given with the same facts everywhere else (Multisite overview, Energy page, KPI drawers), plus the
// best/worst marks, the what-if identity and purity, the roles and the planning constants that must match existing code.
// It goes through the REAL app wiring (server/app.js) on an ephemeral port (never 3000, 4000 or 4100).

const http = require('http');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../middleware/auth');
const { PLANTS, byId } = require('../domain/plants');
const F = require('../domain/planningFactors');
const I = require('../kpi/insight');
const { KPIS, byKpi } = require('../kpi/registry');
const { ROLE_ACCESS } = require('../data/roles');
const B = require('./benchmark');
const S = require('./sustain');
const PW = require('./power');
const ADV = require('./advisory');
const ENGINE = require('./engine');
const DEMO = require('./demo');
const { audit } = require('./store');

const TICKS = 30; // ticks 0..30 = 31 checked states
const near = (a, b, tol = 1e-6) => a != null && b != null && Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
const strNum = (s) => Number(String(s).replace(/,/g, ''));

module.exports = async function benchmarkChecks(check) {
  console.log(`Plant benchmark and Sustainability (${TICKS + 1} ticks)`);
  const app = require('../app');
  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const api = (method, p, who) => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: srv.address().port, path: `/api${p}`, method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt.sign({ sub: who }, JWT_SECRET)}` } }, (res) => {
      let b = ''; res.on('data', (c) => { b += c; });
      res.on('end', () => { let json = null; try { json = JSON.parse(b); } catch { /* not json */ } resolve({ status: res.statusCode, json }); });
    });
    req.on('error', reject); req.end();
  });
  const fails = {}; const seen = new Set();
  const rule = (name, ok, detail, tick) => { seen.add(name); if (!ok && !fails[name]) fails[name] = `${name} (tick ${tick}): ${typeof detail === 'function' ? detail() : detail}`; };
  const ADMIN = 'usr-admin'; const CXO = 'usr-cxo'; const PLANT = 'usr-plant'; const FLEET = 'usr-fleet';

  try {
    DEMO.reset();
    const peerKey = (m, pid) => (m.peer === 'type' ? byId[pid].type : 'all');
    const registered = ['s.co2t', 's.afShare'].every((id) => KPIS.some((k) => k.id === id && k.th && k.th.length === 2));
    check(registered, 'benchmark: the CO₂ per tonne and alternative fuel share KPIs are not registered with thresholds');

    for (let tick = 0; tick <= TICKS; tick++) {
      if (tick > 0) ENGINE.tick();
      const bm = B.benchmark();
      const bm2 = B.benchmark();
      rule('determinism: two calls in one tick give the same benchmark', JSON.stringify(bm) === JSON.stringify(bm2), 'differs', tick);
      rule('six plants in the table', bm.plants.length === 6, `${bm.plants.length}`, tick);

      /* Values equal the cards, the Multisite overview and the Energy page */
      const ov = (await api('GET', '/overview', ADMIN)).json;
      const en = (await api('GET', '/energy', ADMIN)).json;
      for (const m of bm.measures) {
        const mdef = B.MEASURES.find((x) => x.id === m.id);
        const rows = [];
        for (const pid of PLANTS.map((p) => p.id)) {
          const card = I.card(m.id, { plant: pid });
          const cell = m.cells[pid];
          rule(`cell: ${m.id} equals its card`, (!card || card.raw == null) ? cell == null : cell && cell.raw === card.raw && cell.display === card.value, () => `${pid} ${JSON.stringify(cell)} vs ${card && card.value}`, tick);
          if (cell) rows.push({ pid, raw: cell.raw });
          const o = ov.plants.find((x) => x.id === pid); const e = en.plants.find((x) => x.id === pid);
          if (m.id === 'e.sec' && cell) { rule('benchmark SEC = Multisite overview SEC', cell.display === o.sec, () => `${pid} ${cell.display} vs ${o.sec}`, tick); rule('benchmark SEC = Energy page SEC', near(strNum(cell.display), e.sec, 1e-9), () => `${pid} ${cell.display} vs ${e.sec}`, tick); }
          if (m.id === 'e.green' && cell) { rule('benchmark green share = Multisite overview', cell.display === o.green, () => `${pid} ${cell.display} vs ${o.green}`, tick); rule('benchmark green share = Energy page', near(strNum(cell.display), e.green, 1e-9), () => `${pid}`, tick); }
          if (m.id === 'e.shc' && cell) rule('benchmark SHC = Energy page SHC', e.shc === Math.round(cell.raw), () => `${pid} ${cell.display} vs ${e.shc}`, tick);
          if (m.id === 'e.powerCost' && cell) rule('benchmark power cost = Energy page', near(strNum(cell.display), e.powerCost, 1e-9), () => `${pid}`, tick);
          if (m.id === 'e.pfCostT' && cell) rule('benchmark power & fuel cost = Energy page', e.pfCost === Math.round(cell.raw), () => `${pid} ${cell.display} vs ${e.pfCost}`, tick);
        }
        /* Best and worst per peer group match the underlying rows */
        const keys = [...new Set(rows.map((r) => peerKey(mdef, r.pid)))];
        rule(`groups: ${m.id} has one group per peer set`, JSON.stringify(Object.keys(m.groups).sort()) === JSON.stringify(keys.sort()), () => `${Object.keys(m.groups)} vs ${keys}`, tick);
        for (const k of keys) {
          const g = rows.filter((r) => peerKey(mdef, r.pid) === k).sort((a, b) => (m.goodUp ? b.raw - a.raw : a.raw - b.raw));
          const best = g[0]; const worst = g[g.length - 1];
          const spread = Math.abs(best.raw - worst.raw);
          const marked = g.length > 1 && spread >= mdef.minGap;
          rule(`best/worst: ${m.id} ${k} group matches the rows`, m.groups[k].best === best.pid && m.groups[k].worst === worst.pid && m.groups[k].marked === marked, () => `${JSON.stringify(m.groups[k])} vs ${best.pid}/${worst.pid}/${marked}`, tick);
          const flagged = Object.entries(m.cells).filter(([pid, c]) => c && peerKey(mdef, pid) === k);
          const tied = (x) => g.filter((r) => Math.abs(r.raw - x.raw) < 1e-9).map((r) => r.pid).sort().join(); // plants that tie with the best (or worst) are all marked
          rule(`flags: ${m.id} ${k} marks the best and the worst, and anything tied with them`, flagged.filter(([, c]) => c.best).map(([p]) => p).sort().join() === (marked ? tied(best) : '') && flagged.filter(([, c]) => c.worst).map(([p]) => p).sort().join() === (marked ? tied(worst) : ''), () => `${k}`, tick);
          for (const [pid, c] of flagged) rule(`gap: ${m.id} equals the distance to the best`, near(c.gap, Math.abs(c.raw - best.raw), 1e-9) && c.gap >= 0, () => `${pid} ${c.gap}`, tick);
        }
      }

      /* "What good looks like": rules only fire when the best plant is really better, and every effect is positive */
      for (const e of bm.goodLooksLike) {
        rule('good looks like: the best plant is better than the worst on the measure', byKpi[e.measure].goodUp ? bm.measures.find((x) => x.id === e.measure).cells[e.best.id].raw > bm.measures.find((x) => x.id === e.measure).cells[e.worst.id].raw : bm.measures.find((x) => x.id === e.measure).cells[e.best.id].raw < bm.measures.find((x) => x.id === e.measure).cells[e.worst.id].raw, () => e.label, tick);
        rule('good looks like: an entry with no recommendation says why', e.recommendations.length > 0 || (e.unexplained && e.unexplained.length > 20), () => e.label, tick);
        for (const r of e.recommendations) {
          const pv = B.P[r.param];
          const vw = pv.get(e.worst.id); const vb = pv.get(e.best.id);
          rule('good looks like: the practice comes from a plant that is better on that parameter', vw != null && vb != null && (pv.better === 'lower' ? vb < vw : vb > vw), () => `${e.label} ${r.param}`, tick);
          rule('good looks like: effect is estimated, positive and carries a confidence', (r.effect === null && !!r.effectNote) || (r.effect && r.effect.estimated === true && r.effect.value > 0), () => `${e.label} ${r.param}`, tick);
          rule('good looks like: confidence is a percentage', Number.isInteger(r.confidence) && r.confidence >= 50 && r.confidence <= 86, () => `${r.confidence}`, tick);
        }
      }

      /* What-if: unchanged inputs return the current values; it moves in the right direction; it writes nothing */
      const before = JSON.stringify({ pf: PLANTS.map((p) => PW.power[p.id].pf), eff: ADV.effects, aud: audit.length, k: ['e.pfCostT', 'e.sec', 's.co2t'].map((id) => PLANTS.map((p) => I.currentValue(byKpi[id], { plant: p.id }))) });
      for (const pl of PLANTS) {
        const pid = pl.id;
        const w0 = B.whatIf(pid, {});
        const cardCost = I.card('e.pfCostT', { plant: pid }).raw; const cardSec = I.card('e.sec', { plant: pid }).raw; const cardCo2 = I.card('s.co2t', { plant: pid }).raw;
        rule('what-if: current cost = the Energy page power & fuel cost', near(w0.current.cost, cardCost, 1e-9), () => `${pid} ${w0.current.cost} vs ${cardCost}`, tick);
        rule('what-if: current SEC = the Energy page SEC', near(w0.current.sec, cardSec, 1e-9), () => `${pid}`, tick);
        rule('what-if: current CO₂ = the CO₂ per tonne card', near(w0.current.co2, cardCo2, 1e-9), () => `${pid} ${w0.current.co2} vs ${cardCo2}`, tick);
        rule('what-if: unchanged inputs give the current values', w0.changed.length === 0 && w0.delta.cost === 0 && w0.delta.sec === 0 && w0.delta.co2 === 0 && w0.scenario.cost === w0.current.cost && w0.scenario.co2 === w0.current.co2, () => `${pid} ${JSON.stringify(w0.delta)}`, tick);
        const same = {}; for (const inp of w0.inputs) if (inp.applicable && inp.current != null) same[inp.key] = inp.current;
        const w1 = B.whatIf(pid, same);
        rule('what-if: inputs set to their current values give the current values', w1.changed.length === 0 && w1.delta.cost === 0 && w1.delta.co2 === 0 && w1.delta.sec === 0, () => `${pid} ${JSON.stringify(w1.delta)}`, tick);
        const cur = Object.fromEntries(w0.inputs.map((i) => [i.key, i]));
        if (cur.tsr.applicable) { const w = B.whatIf(pid, { tsr: cur.tsr.current + 5 }); rule('what-if: more alternative fuel lowers cost and CO₂ and leaves SEC alone', w.delta.cost < 0 && w.delta.co2 < 0 && w.delta.sec === 0, () => `${pid} ${JSON.stringify(w.delta)}`, tick); }
        if (cur.falseAir.applicable) { const w = B.whatIf(pid, { falseAir: Math.max(0, cur.falseAir.current - 2) }); rule('what-if: less false air lowers cost and CO₂', w.delta.cost < 0 && w.delta.co2 < 0, () => `${pid} ${JSON.stringify(w.delta)}`, tick); }
        { const w = B.whatIf(pid, { cf: cur.cf.current - 0.05 }); rule('what-if: a lower clinker factor lowers CO₂', w.delta.co2 < 0 && (pl.type === 'integrated' ? w.delta.sec < 0 && w.delta.cost < 0 : w.delta.sec === 0), () => `${pid} ${JSON.stringify(w.delta)}`, tick); }
        { const w = B.whatIf(pid, { pf: 0.995 }); const billed = byId[pid].state !== 'MP'; rule('what-if: a higher power factor lowers the bill only where billing is in kVAh', billed ? w.delta.cost < 0 : w.delta.cost === 0, () => `${pid} ${JSON.stringify(w.delta)}`, tick); }
        { const w = B.whatIf(pid, { tsr: 99, falseAir: -5, pf: 5, cf: 9 }); rule('what-if: inputs are held inside their ranges', w.inputs.every((i) => !i.applicable || (i.value >= i.min - 1e-9 && i.value <= i.max + 1e-9)), () => `${pid}`, tick); }
      }
      const after = JSON.stringify({ pf: PLANTS.map((p) => PW.power[p.id].pf), eff: ADV.effects, aud: audit.length, k: ['e.pfCostT', 'e.sec', 's.co2t'].map((id) => PLANTS.map((p) => I.currentValue(byKpi[id], { plant: p.id }))) });
      rule('what-if writes nothing (plants, effects, audit trail, KPIs unchanged)', before === after, 'state changed', tick);

      /* CO₂ per tonne and alternative fuel share: card = drawer, and the same number on every tab and on the Energy page */
      const em = (await api('GET', '/sustainability/emissions', ADMIN)).json;
      const ql = (await api('GET', '/sustainability/quality', ADMIN)).json;
      const wa = (await api('GET', '/sustainability/waste', ADMIN)).json;
      for (const pl of PLANTS) {
        const c = I.card('s.co2t', { plant: pl.id });
        const d = I.insight('s.co2t', { filters: { plant: pl.id } });
        rule('CO₂ per tonne: card = drawer', c.value === d.hero.display && near(d.hero.value, c.raw, 1e-9), () => `${pl.id} ${c.value} vs ${d.hero.display}`, tick);
        const row = em.plants.find((x) => x.id === pl.id);
        rule('CO₂ per tonne: Emissions tab = card', row.co2 === Math.round(c.raw) && Math.round(S.co2(pl.id).perTonne) === row.co2, () => `${pl.id} ${row.co2} vs ${c.value}`, tick);
        rule('CO₂ per tonne: the parts add up to the total', Math.abs(row.parts.calcination + row.parts.fuel + row.parts.power - row.co2) <= 2, () => `${pl.id} ${JSON.stringify(row.parts)} vs ${row.co2}`, tick);
        rule('CO₂ per tonne: Quality output tab = card', ql.plants.find((x) => x.id === pl.id).co2.value === c.value, () => pl.id, tick);
        rule('CO₂ per tonne: shown beside the Energy page Scope 1+2 figure, as reported', row.reported === Math.round(strNum(I.card('e.co2', { plant: pl.id }).raw)) && row.reported === en.plants.find((x) => x.id === pl.id).co2, () => `${pl.id} ${row.reported} vs ${en.plants.find((x) => x.id === pl.id).co2}`, tick);
        rule('CO₂ per tonne: the estimate is within 12% of the reported Scope 1+2 level', Math.abs(row.co2 - row.reported) / row.reported < 0.12, () => `${pl.id} ${row.co2} vs ${row.reported}`, tick);
        if (pl.type === 'integrated') {
          const a = I.card('s.afShare', { plant: pl.id }); const t = I.card('e.tsr', { plant: pl.id });
          const ad = I.insight('s.afShare', { filters: { plant: pl.id } });
          rule('alternative fuel share: card = drawer', a.value === ad.hero.display, () => pl.id, tick);
          rule('alternative fuel share = the Energy page thermal substitution', a.value === t.value && near(a.raw, t.raw, 1e-9), () => `${pl.id} ${a.value} vs ${t.value}`, tick);
          rule('alternative fuel share: Waste tab = card', wa.plants.find((x) => x.id === pl.id).afShare === Math.round(a.raw * 10) / 10, () => pl.id, tick);
        }
      }
      { const c = I.card('s.co2t'); const d = I.insight('s.co2t', {}); rule('CO₂ per tonne (all plants): card = drawer', c.value === d.hero.display, () => `${c.value} vs ${d.hero.display}`, tick); }
      { const c = I.card('s.afShare'); const d = I.insight('s.afShare', {}); rule('alternative fuel share (all plants): card = drawer', c.value === d.hero.display, () => `${c.value} vs ${d.hero.display}`, tick); }
      rule('Emissions tab: the cards are the registered KPIs', em.cards.some((c) => c.id === 's.co2t') && em.cards.some((c) => c.id === 's.afShare'), 'missing', tick);
      rule('Emissions tab: the factors are listed on screen', em.method.factors.length === 6 && em.method.factors.every((f) => f.value != null && f.unit && f.label), 'missing', tick);

      /* Waste: modelled figures come from the simulation; unmodelled streams carry no number at all */
      rule('Waste tab: no stream is left as "not modelled"', wa.notModelled === undefined && wa.estimates.mix && wa.estimates.ckd && wa.estimates.bags && wa.estimates.cppAsh && wa.estimates.split, 'a not-modelled list is still on the payload', tick);
      for (const w of wa.plants) {
        const pl = byId[w.id];
        rule('Waste tab: alternative fuel and by-product tonnes are estimates, integrated only for fuel', (pl.type === 'integrated') === (w.afrTpd != null) && w.scmTpd > 0, () => `${w.id}`, tick);
        rule('Waste tab: the waste types add up to the alternative-fuel total', pl.type === 'integrated' ? w.afrMix.length === 4 && w.afrMix.every((m) => m.key !== 'hazardous') && near(w.afrMix.reduce((t, m) => t + m.tpd, 0), w.afrTpd, 0.01) && w.afrMix.every((m) => m.tpd > 0) : w.afrMix == null, () => `${w.id} ${JSON.stringify(w.afrMix)} vs ${w.afrTpd}`, tick);
        rule('Waste tab: kiln dust made = returned + disposed, integrated plants only', pl.type === 'integrated' ? w.ckd.generatedTpd > 0 && near(w.ckd.recycledTpd + w.ckd.disposedTpd, w.ckd.generatedTpd, 0.01) && w.ckd.recyclePct > 90 : w.ckd == null, () => `${w.id} ${JSON.stringify(w.ckd)}`, tick);
        rule('Waste tab: every plant packs bags and rejects a small share', w.bags.packedPerDay > 0 && w.bags.rejectedPerDay > 0 && w.bags.rejectedPerDay < w.bags.packedPerDay * 0.02, () => `${w.id} ${JSON.stringify(w.bags)}`, tick);
        rule('Waste tab: fly ash + slag + other = the by-products in cement; own captive ash never exceeds the fly ash used', near(w.scmSplit.flyAshTpd + w.scmSplit.slagTpd + w.scmSplit.otherTpd, w.scmSplit.totalTpd, 0.01) && w.scmSplit.totalTpd === w.scmTpd && w.scmSplit.ownCppFlyAshTpd <= w.scmSplit.flyAshTpd + 0.1 && near(w.scmSplit.ownCppFlyAshTpd + w.scmSplit.boughtFlyAshTpd, w.scmSplit.flyAshTpd, 0.01), () => `${w.id} ${JSON.stringify(w.scmSplit)}`, tick);
        rule('Waste tab: captive power plant ash follows the plant\'s own plant and its live output', pl.power.cppMw ? (w.cppAsh.status === 'running' ? w.cppAsh.flyAshTpd > 0 && near(w.cppAsh.usedInCementTpd + w.cppAsh.toOthersTpd, w.cppAsh.flyAshTpd, 0.01) : w.cppAsh.status === 'offline') : w.cppAsh.status === 'none', () => `${w.id} ${JSON.stringify(w.cppAsh)}`, tick);
        rule('Waste tab: waste-heat recovery follows the plant’s installed assets', (pl.power.whrsMw ? w.whrs.status === 'installed' && w.whrs.mw > 0 : pl.power.whrsPlannedMw ? w.whrs.status === 'planned' : w.whrs.status === 'none'), () => `${w.id} ${JSON.stringify(w.whrs)}`, tick);
        rule('Waste tab: stacks are the Water & emissions stacks, each with its limit', w.stacks.length === (pl.type === 'integrated' ? 4 : 2) && w.stacks.every((k) => k.pmLimit === 30), () => w.id, tick);
      }

      /* Roles over HTTP at sampled ticks */
      if (tick % 10 === 0) {
        for (const [who, label] of [[ADMIN, 'admin'], [CXO, 'Group head'], [PLANT, 'plant manager']]) {
          const r = await api('GET', '/benchmark', who); const s = await api('GET', '/sustainability/emissions', who); const wi = await api('GET', '/benchmark/whatif?plant=MTP&tsr=8', who);
          rule(`roles: ${label} can read the benchmark, the what-if and the Sustainability page`, r.status === 200 && s.status === 200 && wi.status === 200 && r.json.plants.length === 6, () => `${r.status} ${s.status} ${wi.status}`, tick);
        }
        const rb = await api('POST', '/benchmark/whatif?plant=MTP', CXO);
        rule('roles: the Group head cannot change anything through these routes', rb.status === 403 && rb.json.code === 'view_only', () => `${rb.status}`, tick);
        const pl = await api('GET', '/benchmark', PLANT);
        rule('roles: the plant manager still sees all six plants in the benchmark', pl.json.plants.length === 6, 'fewer plants', tick);
        const ideas = (await api('GET', '/sustainability/ideas', ADMIN)).json;
        rule('ideas: every idea is an estimate with evidence, a practice, a confidence, and none is applied', ideas.ideas.every((x) => x.estimated && x.evidence.length && x.practice && x.confidence >= 50 && x.effect.lakh >= 0) && /Nothing is applied/.test(ideas.note), 'incomplete idea', tick);
        const one = (await api('GET', '/sustainability/ideas?plant=DCP', ADMIN)).json;
        rule('ideas: the plant filter keeps only that plant', one.ideas.every((x) => x.plant === 'DCP'), 'other plant', tick);
        for (const x of ideas.ideas.filter((i) => i.id.startsWith('IDEA-TSR-'))) {
          const pid = x.plant; const w = B.whatIf(pid, { tsr: Math.min(F_TARGET(), I.currentValue(byKpi['e.tsr'], { plant: pid }) + 5) });
          rule('ideas: the alternative-fuel idea equals its what-if', near(x.effect.lakh, Math.round(w.monthlyLakh * 10) / 10, 1e-6), () => `${pid} ${x.effect.lakh} vs ${w.monthlyLakh}`, tick);
        }
        const srch = (await api('GET', '/search?q=benchmark', ADMIN)).json; const srch2 = (await api('GET', '/search?q=sustainab', ADMIN)).json;
        rule('search: both pages can be found', JSON.stringify(srch).includes('/benchmark') && JSON.stringify(srch2).includes('/sustainability'), 'not found', tick);
      }
    }
    for (const msg of Object.values(fails)) check(false, `benchmark consistency: ${msg}`);
    for (const name of seen) if (!fails[name]) check(true, name);
    console.log(`  31 states checked against ${seen.size} rules, ${Object.keys(fails).length} drifting`);

    /* Planning constants that must match the code they were taken from */
    const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
    check(/\*\s*1\.75/.test(read('routes/energy.js')) && F.COAL_RS_PER_MCAL === 1.75, 'constants: COAL_RS_PER_MCAL no longer matches the false-air cost on the Process efficiency page');
    check(/\*\s*3000\s*\)\s*\/\s*1e5/.test(read('sim/advisory.js')) && F.CLINKER_RS_PER_T === 3000, 'constants: CLINKER_RS_PER_T no longer matches the strength-giveaway advisory');
    check(/fa \* 3/.test(read('routes/energy.js')) && F.FALSE_AIR_KCAL_PER_PCT === 3 && /Math\.max\(0, fa - 5\)/.test(read('routes/energy.js')) && F.FALSE_AIR_TARGET_PCT === 5, 'constants: the false-air sensitivity or target no longer matches the Process efficiency page');
    check(/\* 3\b/.test(read('routes/energy.js').match(/Cooler vent[^\n]*/)[0]) && F.COOLER_KCAL_PER_PCT === 3, 'constants: the cooler sensitivity no longer matches the Process efficiency page');
    check(/tMonth \* 0\.03/.test(read('sim/advisory.js')) && F.SCM_TRIAL_SHARE === 0.03, 'constants: SCM_TRIAL_SHARE no longer matches the strength-giveaway advisory');
    check(Object.values(F).every((v) => typeof v === 'number' && Number.isFinite(v)) && /approximate planning value/i.test(read('domain/planningFactors.js')) && /NOT AN AUDITED FIGURE/.test(read('domain/planningFactors.js')), 'constants: the planning factors file must hold only numbers and say they are not audited figures');
    const stray = ['routes/benchmark.js', 'routes/sustainability.js', 'sim/benchmark.js', 'sim/sustain.js'].filter((f) => /\b(525|0\.71|3000|1\.75)\b/.test(read(f).replace(/\/\/.*$/gm, '').replace(/`[^`]*`/g, '')));
    check(stray.length === 0, `constants: emission factors or prices are written into ${stray.join(', ')} instead of planningFactors.js`);
    // Roles: both menus and the client/server copy are covered by the role checks; here, the nav keys exist.
    check(['plant_admin', 'cxo', 'plant_manager'].every((r) => ROLE_ACCESS[r].nav.includes('benchmark') && ROLE_ACCESS[r].nav.includes('sustainability')) && !ROLE_ACCESS.fleet_manager.nav.includes('benchmark') && !ROLE_ACCESS.fleet_manager.nav.includes('sustainability') && ROLE_ACCESS.plant_manager.lockedPlant === 'MTP', 'benchmark: role menus are wrong');
    // Leave the engine in a known state for whatever runs next.
    DEMO.reset();
  } finally {
    srv.close();
  }
  void FLEET; void KPIS; void S;
};

function F_TARGET() { return require('../domain/plants').FLEET.tsrTargetFy27; }
