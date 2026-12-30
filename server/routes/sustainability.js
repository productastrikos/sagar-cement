// Sustainability API: emissions and fuel, waste management, quality output next to CO₂, and process-control ideas.
// Read only. Every figure is computed on the server from state the simulation already holds (see sim/sustain.js),
// every estimate says so. Waste streams are modelled from the simulation's own totals with planning splits (sim/sustain.js).

const express = require('express');
const { PLANTS, byId, FLEET } = require('../domain/plants');
const F = require('../domain/planningFactors');
const I = require('../kpi/insight');
const PW = require('../sim/power');
const LAB = require('../sim/lab');
const ADV = require('../sim/advisory');
const FAC = require('../sim/facility');
const S = require('../sim/sustain');
const B = require('../sim/benchmark');
const { round, mean } = require('../sim/util');

const router = express.Router();
const plantOf = (q) => (q.plant && byId[q.plant] ? q.plant : undefined);
const { kv, isIntegrated } = S;
const card = (id, plant) => I.card(id, plant ? { plant } : {});
const cards = (ids, plant) => ids.map((id) => card(id, plant)).filter(Boolean);
const scope = (plant) => (plant ? [byId[plant]] : PLANTS);

/* ── Emissions and fuel ─────────────────────────────────────────────────── */
router.get('/sustainability/emissions', (req, res) => {
  const p = plantOf(req.query);
  const rows = scope(p).map((pl) => {
    const c = S.co2(pl.id);
    const reported = kv('e.co2', pl.id);
    return {
      id: pl.id, name: pl.name, type: pl.type,
      co2: round(c.perTonne, 0), reported: round(reported, 0), diff: round(c.perTonne - reported, 0),
      parts: { calcination: round(c.calcination, 0), fuel: round(c.fuel, 0), power: round(c.power, 0) },
      clinkerFactor: c.inputs.clinkerFactor, clinkerCo2: round(c.inputs.clinkerCo2PerT, 0), clinkerSource: byId[c.inputs.clinkerSource].name,
      afShare: isIntegrated(pl.id) ? round(kv('s.afShare', pl.id), 1) : null,
      shc: isIntegrated(pl.id) ? Math.round(kv('e.shc', pl.id)) : null, sec: round(kv('e.sec', pl.id), 1),
      kgCo2PerKwh: round(c.inputs.kgCo2PerKwh, 3),
      mix: (() => { const s = PW.power[pl.id].supply; return { Grid: round(s.Grid, 2), CPP: round(s.CPP, 2), WHRS: round(s.WHRS, 2), Solar: round(s.Solar, 2), Hydro: round(s.Hydro, 2) }; })(),
    };
  });
  res.json({
    plant: p || null,
    cards: cards(['s.co2t', 's.afShare', 'e.shc', 'e.sec'], p),
    plants: rows,
    target: { fy27: FLEET.co2TargetFy27, unit: 'kg/t' },
    trend: { co2: I.insight('s.co2t', { tf: '1Y', filters: p ? { plant: p } : {} }).series, af: p && !isIntegrated(p) ? null : I.insight('s.afShare', { tf: '1Y', filters: p ? { plant: p } : {} }).series },
    // "How this is estimated": every factor, its value and what it stands for.
    method: {
      formula: 'CO₂ per tonne of cement = clinker factor × (calcination + kiln fuel CO₂) + electricity per tonne × CO₂ per kWh of the plant’s live supply mix. A grinding unit takes the CO₂ of the clinker plant that supplies it.',
      factors: [
        { label: 'Calcination of limestone', value: F.CALCINATION_KG_CO2_PER_T_CLINKER, unit: 'kg CO₂ per t clinker' },
        { label: 'Fossil kiln fuel (coal, petcoke)', value: F.FOSSIL_FUEL_KG_CO2_PER_GJ, unit: 'kg CO₂ per GJ' },
        { label: 'Alternative fuel (net of biomass)', value: F.ALT_FUEL_KG_CO2_PER_GJ, unit: 'kg CO₂ per GJ' },
        { label: 'Grid electricity', value: F.GRID_KG_CO2_PER_KWH, unit: 'kg CO₂ per kWh' },
        { label: 'Captive coal power', value: F.CPP_KG_CO2_PER_KWH, unit: 'kg CO₂ per kWh' },
        { label: 'Waste-heat recovery, solar, wheeled hydro', value: F.GREEN_KG_CO2_PER_KWH, unit: 'kg CO₂ per kWh' },
      ],
      notes: [
        'These are approximate planning values, not audited figures. They are kept in one file on the server (domain/planningFactors.js).',
        'This is a bottom-up estimate on simulated data. The Energy page reports Scope 1+2 CO₂ on the BRSR basis; the two are shown side by side and are not expected to match exactly.',
      ],
    },
  });
});

/* ── Waste management ───────────────────────────────────────────────────── */
router.get('/sustainability/waste', (req, res) => {
  const p = plantOf(req.query);
  const plants = scope(p).map((pl) => {
    const water = FAC.water(pl.id);
    const afr = S.altFuelTpd(pl.id);
    const scm = S.scmTpd(pl.id);
    const s = PW.power[pl.id].supply;
    const pw = pl.power;
    const whrs = pw.whrsMw ? { status: 'installed', mw: round(s.WHRS, 2), mwhDay: round(s.WHRS * 24, 1), shareOfElectricity: round((s.WHRS / s.load) * 100, 1), kwhPerTClinker: round(kv('e.whrs', pl.id), 1), co2AvoidedKgPerDay: Math.round(s.WHRS * 24 * 1000 * F.GRID_KG_CO2_PER_KWH) }
      : pw.whrsPlannedMw ? { status: 'planned', plannedMw: pw.whrsPlannedMw } : { status: 'none' };
    const r1 = (v) => (v == null ? null : round(v, 1));
    const mix = S.afrByType(pl.id);
    const kd = S.ckd(pl.id);
    const bg = S.bags(pl.id);
    const ca = S.cppAsh(pl.id);
    const sp = S.scmSplit(pl.id);
    const stacks = water.stacks.map((k) => ({
      id: k.id, name: k.name, pm: k.pm, pmLimit: k.pmLimit, pmPct: round((k.pm / k.pmLimit) * 100, 0),
      nox: k.noxV, noxLimit: k.noxLimit, noxPct: k.noxV == null ? null : round((k.noxV / k.noxLimit) * 100, 0),
      so2: k.so2, so2Limit: k.so2Limit, so2Pct: k.so2 == null ? null : round((k.so2 / k.so2Limit) * 100, 0), status: k.status,
    }));
    const worst = stacks.reduce((m, k) => Math.max(m, k.pmPct, k.noxPct ?? 0, k.so2Pct ?? 0), 0);
    return {
      id: pl.id, name: pl.name, type: pl.type,
      afrTpd: afr == null ? null : round(afr, 1), afShare: isIntegrated(pl.id) ? round(kv('s.afShare', pl.id), 1) : null,
      scmTpd: scm == null ? null : Math.round(scm), whrs,
      afrMix: mix && mix.map((m) => ({ key: m.key, label: m.label, origin: m.origin, tpd: r1(m.tpd), sharePct: round(m.sharePct, 0) })),
      ckd: kd && { generatedTpd: r1(kd.generatedTpd), recycledTpd: r1(kd.recycledTpd), disposedTpd: round(kd.disposedTpd, 2), recyclePct: kd.recyclePct },
      bags: { bagShare: round(bg.bagShare, 0), packedPerDay: Math.round(bg.packedPerDay), rejectedPerDay: Math.round(bg.rejectedPerDay), rejectedKgPerDay: Math.round(bg.rejectedKgPerDay) },
      cppAsh: ca.status === 'running' ? { status: ca.status, mw: round(ca.mw, 1), coalTpd: Math.round(ca.coalTpd), flyAshTpd: r1(ca.flyAshTpd), bottomAshTpd: r1(ca.bottomAshTpd), usedInCementTpd: r1(ca.usedInCementTpd), toOthersTpd: r1(ca.toOthersTpd) } : ca,
      scmSplit: { totalTpd: Math.round(sp.totalTpd), flyAshTpd: Math.round(sp.flyAshTpd), slagTpd: Math.round(sp.slagTpd), otherTpd: Math.round(sp.otherTpd), ownCppFlyAshTpd: r1(sp.ownCppFlyAshTpd), boughtFlyAshTpd: Math.round(sp.boughtFlyAshTpd) },
      stacks, worstStackPct: Math.round(worst),
      water: {
        specificM3t: water.specificM3t, reusePct: water.reusePct, zld: water.zld, stpBod: water.stpBod,
        streams: water.streams.filter((x) => x.capM3d != null).map((x) => ({ id: x.id, name: x.name, capM3d: x.capM3d, loadPct: x.loadPct, bod: x.bod, limit: x.limit })),
      },
    };
  });
  res.json({
    plant: p || null,
    cards: cards(['s.afShare', 'e.whrs', 'u.waterUse', 'u.reuse'], p),
    plants,
    estimates: {
      afr: `Alternative fuel burned = clinker made × kiln heat × alternative-fuel heat share ÷ ${F.ALT_FUEL_NCV_KCAL_PER_KG.toLocaleString('en-IN')} kcal/kg (an approximate planning value for its calorific value).`,
      scm: `By-products ground into cement = cement made × (1 − clinker factor − ${Math.round(F.GYPSUM_SHARE * 1000) / 10}% gypsum).`,
      mix: 'Alternative-fuel tonnes are split by waste type with a planning mix for each plant. The plant is assumed to burn what it receives, so received equals burned.',
      ckd: `Kiln dust = ${F.CKD_PER_T_CLINKER} t per tonne of clinker made. Most of it goes back into the kiln feed; the rest goes to authorised disposal.`,
      bags: `Bags packed = bag-packed cement ÷ ${F.BAG_CEMENT_KG} kg. About ${F.BAG_REJECT_PCT}% burst or are rejected at the packer; those are collected and co-processed in the kiln, or in the grinding unit's supplier kiln.`,
      cppAsh: `Captive plant ash = coal burned (${F.CPP_COAL_KG_PER_KWH} kg per kWh) × ${F.COAL_ASH_PCT}% ash in the coal, ${Math.round(F.FLY_ASH_OF_ASH * 100)}% of it as fly ash. The plant's own cement takes it first.`,
      split: 'By-products ground into cement are split into fly ash, slag and other with a planning share for each plant. Fly ash above what the captive plant supplies is bought in.',
    },
    limits: { pm: 30, nox: 800, so2: 100, unit: 'mg/Nm³' },
  });
});

/* ── Quality output next to CO₂ ─────────────────────────────────────────── */
const strengthMean = (pid) => { const r = LAB.lab.batches.filter((b) => b.plant === pid && b.s28 != null && b.day >= 28 && b.day < 58); return r.length ? mean(r.map((b) => b.s28)) : null; };

router.get('/sustainability/quality', (req, res) => {
  const p = plantOf(req.query);
  const rows = scope(p).map((pl) => {
    const g = (id) => { const c = card(id, pl.id); return c ? { value: c.value, raw: c.raw, rag: c.rag } : null; };
    return {
      id: pl.id, name: pl.name, type: pl.type,
      co2: g('s.co2t'), clinkerFactor: g('q.clinkerFactor'), pass: g('q.bis28'), fcao: isIntegrated(pl.id) ? g('q.fcaoInSpec') : null, giveaway: g('q.giveaway'),
      strength: strengthMean(pl.id) == null ? null : round(strengthMean(pl.id), 1),
    };
  });
  const all = PLANTS.map((pl) => ({ id: pl.id, name: pl.name, co2: kv('s.co2t', pl.id), give: kv('q.giveaway', pl.id), pass: kv('q.bis28', pl.id), cf: kv('q.clinkerFactor', pl.id) }));
  const readings = [];
  const hiGive = [...all].sort((a, b) => b.give - a.give)[0];
  readings.push(`${hiGive.name} ships the most strength above its release target (${round(hiGive.give, 1)} MPa), at a clinker factor of ${round(hiGive.cf, 2)}. Strength above target is clinker spent with no quality return, and a reliable 28-day forecast is what lets it come down safely.`);
  const lowCo2 = [...all].sort((a, b) => a.co2 - b.co2)[0];
  readings.push(`${lowCo2.name} has the lowest estimated CO₂ per tonne (${Math.round(lowCo2.co2)} kg/t) with a ${round(lowCo2.pass, 1)}% 28-day pass rate: lower CO₂ and BIS compliance do not pull against each other here.`);
  const lowPass = [...all].sort((a, b) => a.pass - b.pass)[0];
  if (lowPass.pass < 99.5) readings.push(`${lowPass.name} has the weakest pass rate (${round(lowPass.pass, 1)}%). Fix quality before chasing CO₂ there: a failed batch wastes the clinker already burned.`);
  res.json({ plant: p || null, cards: cards(['s.co2t', 'q.bis28', 'q.fcaoInSpec', 'q.giveaway'], p), plants: rows, readings, note: 'Quality figures are the same KPIs the Quality and Prediction pages show. CO₂ per tonne is an estimate on simulated data.' });
});

/* ── Process-control ideas ──────────────────────────────────────────────── */
// Deterministic rules over the simulated data. They recommend; nothing is applied. The effect of each comes from the SAME
// what-if model the benchmark page uses, so an idea and its what-if cannot disagree. Confidence is rule-based and grows with
// how far the plant is from the reference value.
const lakhOf = (w) => round(w.monthlyLakh, 1);
function ideas() {
  const out = [];
  const add = (o) => out.push({ ...o, estimated: true });
  for (const pl of PLANTS) {
    const pid = pl.id; const name = pl.name;
    if (isIntegrated(pid)) {
      const tsr = kv('e.tsr', pid); const target = Math.min(FLEET.tsrTargetFy27, tsr + 5);
      if (target - tsr >= 0.5) {
        const w = B.whatIf(pid, { tsr: target });
        const fc = kv('q.fcaoInSpec', pid);
        add({ id: `IDEA-TSR-${pid}`, plant: pid, plantName: name, title: `Raise the alternative-fuel share at ${name}`, domain: 'Fuel',
          evidence: [`Alternative fuel share is ${round(tsr, 1)}% of kiln heat against the ${FLEET.tsrTargetFy27}% FY27 target.`, `Free lime is in spec ${round(fc, 0)}% of the time${fc < 90 ? ', so raise the feed in small steps while watching it' : ''}.`],
          practice: `Step the alternative-fuel feed up by ${round(target - tsr, 1)} points to ${round(target, 1)}%, correlating the feed rate with free lime in real time before each step.`,
          effect: { lakh: lakhOf(w), co2PerT: round(-w.delta.co2, 1), kwhPerT: null }, confidence: fc >= 90 ? 72 : 58, basis: 'Heat moved from coal to alternative fuel at approximate planning prices and factors.', route: '/energy' });
      }
      const fa = kv('p.falseAir', pid);
      if (fa > F.FALSE_AIR_TARGET_PCT + 0.2) {
        const w = B.whatIf(pid, { falseAir: F.FALSE_AIR_TARGET_PCT });
        add({ id: `IDEA-FA-${pid}`, plant: pid, plantName: name, title: `Close preheater false air at ${name}`, domain: 'Kiln heat',
          evidence: [`False air is ${round(fa, 1)}% against a ${F.FALSE_AIR_TARGET_PCT}% good-practice level.`, `Each point costs ${F.FALSE_AIR_KCAL_PER_PCT} kcal per kg of clinker.`],
          practice: 'Walk the preheater and riser for leaks (inlet and outlet seals, expansion joints, inspection doors), repair, and re-check the oxygen profile and heat balance.',
          effect: { lakh: lakhOf(w), co2PerT: round(-w.delta.co2, 1), kwhPerT: null }, confidence: 78, basis: `${round(fa - F.FALSE_AIR_TARGET_PCT, 1)} points of false air at ${F.FALSE_AIR_KCAL_PER_PCT} kcal/kg per point, the same sensitivity as the Process efficiency page.`, route: '/efficiency' });
      }
    }
    const give = card('q.giveaway', pid);
    if (give && give.rag === 'critical') {
      const cf = kv('q.clinkerFactor', pid);
      const w = B.whatIf(pid, { cf: cf - F.SCM_TRIAL_SHARE });
      add({ id: `IDEA-SCM-${pid}`, plant: pid, plantName: name, title: `Trial more cementitious material at ${name}`, domain: 'Clinker',
        evidence: [`Strength is ${give.value} MPa above the release target (critical band is 8 MPa or more).`, `Clinker factor is ${round(cf, 2)}.`],
        practice: `Run a controlled ${F.SCM_TRIAL_SHARE * 100}-point supplementary-cementitious-material trial on one mill for 10 days with daily 3-day strength checks, holding Blaine so early strength is protected.`,
        // An integrated plant saves the fuel and power of the clinker it does not make. A grinding unit buys its clinker in, so its saving is the clinker not bought, at the planning price.
        effect: { lakh: isIntegrated(pid) ? lakhOf(w) : round((w.clinkerValueRsPerT * S.cementPerMonth(pid)) / 1e5, 1), co2PerT: round(-w.delta.co2, 1), kwhPerT: round(-w.delta.sec, 1) || null }, confidence: 74,
        basis: `${F.SCM_TRIAL_SHARE} t of clinker less per tonne of cement. ${isIntegrated(pid) ? 'Saves its fuel and clinkerisation power.' : `A grinding unit buys its clinker in, so the saving is the clinker not bought, at ₹${F.CLINKER_RS_PER_T.toLocaleString('en-IN')} per tonne (an approximate planning value).`} The AI advisory may carry the same trial with its own estimate.`, route: '/prediction' });
    }
    const pf = kv('pw.pf', pid);
    if (pf < 0.978 && B.whatIf(pid, { pf: 0.98 }).delta.cost < -0.05) {
      const w = B.whatIf(pid, { pf: 0.98 });
      add({ id: `IDEA-PF-${pid}`, plant: pid, plantName: name, title: `Hold power factor at 0.98 at ${name}`, domain: 'Power',
        evidence: [`Power factor is ${pf.toFixed(3)}; the other plants hold about 0.98.`, `${byId[pid].stateName} bills grid energy in kVAh, so a lower power factor raises the bill.`],
        practice: 'Keep the capacitor-bank stages in service and set the automatic power-factor controller to hold 0.98.',
        effect: { lakh: lakhOf(w), co2PerT: null, kwhPerT: null }, confidence: 80, basis: 'Billed energy scales with 1 ÷ power factor (the Power automation page’s kVAh model).', route: '/power' });
    }
    const dd = PW.dispatchDay(pid, 4);
    if (!ADV.effects.todAdopted[pid] && dd.savingsLakhDay * F.DAYS_PER_MONTH >= 2) {
      add({ id: `IDEA-TOD-${pid}`, plant: pid, plantName: name, title: `Move grinding out of the peak slots at ${name}`, domain: 'Power',
        evidence: [`${round(dd.peakShareBase, 1)}% of grid energy is drawn in peak slots.`, 'Cement mills sit between silos, so their hours can move; kilns cannot.'],
        practice: 'Shift four mill-hours a day from the peak slots into solar and off-peak hours, within silo cover and mill headroom.',
        effect: { lakh: round(dd.savingsLakhDay * F.DAYS_PER_MONTH, 1), co2PerT: round((dd.co2AvoidedT * 1000) / (kv('o.output', pid)), 1), kwhPerT: null }, confidence: 82, basis: 'The ToD & dispatch model: baseline against the optimised 24-hour plan at this plant.', route: '/dispatch' });
    }
  }
  return out.filter((x) => x.effect.lakh > 0 || x.effect.co2PerT > 0).sort((a, b) => b.effect.lakh - a.effect.lakh);
}

router.get('/sustainability/ideas', (req, res) => {
  const p = plantOf(req.query);
  const all = ideas().filter((x) => !p || x.plant === p);
  res.json({
    plant: p || null, ideas: all, totalLakh: round(all.reduce((s, x) => s + x.effect.lakh, 0), 1),
    note: 'Suggestions only. Nothing is applied automatically; every effect is an estimate from fixed rules and approximate planning values, on simulated data.',
  });
});

module.exports = router;
module.exports.ideas = ideas;
