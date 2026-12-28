// Plant benchmark: the six plants side by side on measures that already exist, who is best and worst, what
// differs between them, what to copy, and a what-if. Everything is computed here, on the server, from state the
// simulation already holds; nothing is invented and nothing is written. All effects are ESTIMATES on SIMULATED data.
//
//  • Best and worst are taken WITHIN A PEER GROUP. Grinding units make no clinker, so their electrical SEC, power-and-fuel
//    cost and CO₂ per tonne are not comparable with an integrated plant's; those measures compare integrated with integrated
//    and grinding with grinding. Measures that mean the same everywhere (utilisation, pass rate, green share, power rate)
//    compare all six.
//  • A plant is only marked best or worst when the spread inside its group is at least `minGap` (a gap smaller than that is noise).
//  • "What good looks like" uses fixed rules: each rule names an operating parameter the simulation holds, the practice
//    that parameter stands for, and an effect formula built from sensitivities already used elsewhere in the code.
//    Where no rule applies the entry says so instead of guessing.

const { PLANTS, byId } = require('../domain/plants');
const { STATE_TARIFFS } = require('../domain/tariffs');
const F = require('../domain/planningFactors');
const I = require('../kpi/insight');
const { byKpi } = require('../kpi/registry');
const PW = require('./power');
const PR = require('./process');
const ADV = require('./advisory');
const S = require('./sustain');
const { clamp } = require('./util');

const { kv, isIntegrated } = S;
const PLANT_IDS = PLANTS.map((p) => p.id);
const GROUP_LABEL = { integrated: 'Integrated plants', grinding: 'Grinding units', all: 'All six plants' };

/* ── The table ──────────────────────────────────────────────────────────── */
// peer: 'type' compares within integrated / grinding; 'all' compares all applicable plants.
const MEASURES = [
  { id: 'e.sec', peer: 'type', minGap: 1.0 },
  { id: 'e.shc', peer: 'all', minGap: 5 },
  { id: 'o.util', peer: 'all', minGap: 3 },
  { id: 'e.pfCostT', peer: 'type', minGap: 25 },
  { id: 'e.powerCost', peer: 'all', minGap: 0.15 },
  { id: 'q.fcaoInSpec', peer: 'all', minGap: 3 },
  { id: 'q.bis28', peer: 'all', minGap: 0.5 },
  { id: 'e.tsr', peer: 'all', minGap: 0.8 },
  { id: 'e.green', peer: 'all', minGap: 5 },
  { id: 's.co2t', peer: 'type', minGap: 15 },
];

const groupOf = (m, pid) => (m.peer === 'type' ? byId[pid].type : 'all');

function buildTable() {
  return MEASURES.map((m) => {
    const def = byKpi[m.id];
    const cells = {};
    for (const pid of PLANT_IDS) {
      const c = I.card(m.id, { plant: pid }); // the SAME card the Multisite overview and the Energy page read from
      cells[pid] = c && c.raw != null ? { raw: c.raw, display: c.value, rag: c.rag, group: groupOf(m, pid) } : null;
    }
    const groups = {};
    for (const key of [...new Set(PLANT_IDS.filter((p) => cells[p]).map((p) => cells[p].group))]) {
      const ids = PLANT_IDS.filter((p) => cells[p] && cells[p].group === key);
      const sorted = [...ids].sort((a, b) => (def.goodUp ? cells[b].raw - cells[a].raw : cells[a].raw - cells[b].raw)); // best first
      const best = sorted[0]; const worst = sorted[sorted.length - 1];
      const spread = Math.abs(cells[best].raw - cells[worst].raw);
      groups[key] = { label: GROUP_LABEL[key], plants: ids, best, worst, spread, marked: ids.length > 1 && spread >= m.minGap };
    }
    for (const pid of PLANT_IDS) {
      const c = cells[pid]; if (!c) continue;
      const g = groups[c.group];
      const gap = def.goodUp ? cells[g.best].raw - c.raw : c.raw - cells[g.best].raw;
      c.gap = Math.max(0, gap);
      c.gapDisplay = I.fmt(def, c.gap);
      // Plants that tie with the best (or the worst) are all marked: four plants at 100% pass rate are all best, not just the first in the list.
      c.best = g.marked && Math.abs(c.raw - cells[g.best].raw) < 1e-9;
      c.worst = g.marked && Math.abs(c.raw - cells[g.worst].raw) < 1e-9;
    }
    return { id: m.id, label: def.label, unit: def.unit, dp: def.dp, goodUp: def.goodUp, route: def.route, peer: m.peer, minGap: m.minGap, integratedOnly: def.scope === 'integrated', cells, groups };
  });
}

/* ── Operating parameters the simulation already holds ──────────────────── */
// get(pid) → number | null (null: the parameter does not exist at that plant). better: which direction is good practice.
const P = {
  tsr: { label: 'Alternative fuel share (TSR)', unit: '%', dp: 1, better: 'higher', minDiff: 1.0, get: (pid) => (isIntegrated(pid) ? kv('e.tsr', pid) : null) },
  falseAir: { label: 'Preheater false air', unit: '%', dp: 1, better: 'lower', minDiff: 0.4, get: (pid) => (isIntegrated(pid) ? kv('p.falseAir', pid) : null) },
  cooler: { label: 'Cooler heat recovery', unit: '%', dp: 1, better: 'higher', minDiff: 1.5, get: (pid) => (isIntegrated(pid) ? kv('p.coolerEff', pid) : null) },
  clinkerPower: { label: 'Clinkerisation power', unit: 'kWh/t clk', dp: 1, better: 'lower', minDiff: 1.5, get: (pid) => (isIntegrated(pid) ? kv('e.clinkerPower', pid) : null) },
  grindPower: { label: 'Grinding power', unit: 'kWh/t', dp: 1, better: 'lower', minDiff: 1.5, get: (pid) => kv('e.grindPower', pid) },
  millLoad: { label: 'Mill loading (capacity utilisation)', unit: '%', dp: 1, better: 'higher', minDiff: 3, get: (pid) => kv('o.util', pid) },
  pf: { label: 'Power factor', unit: '', dp: 3, better: 'higher', minDiff: 0.004, get: (pid) => kv('pw.pf', pid) },
  peakShare: { label: 'Grid import in peak slots', unit: '%', dp: 1, better: 'lower', minDiff: 3, get: (pid) => kv('pw.peakShare', pid) },
  clinkerFactor: { label: 'Clinker factor', unit: '', dp: 3, better: 'lower', minDiff: 0.03, get: (pid) => kv('q.clinkerFactor', pid) },
  lsfSigma: { label: 'Kiln feed LSF variability (σ)', unit: '', dp: 2, better: 'lower', minDiff: 0.15, get: (pid) => (isIntegrated(pid) ? kv('q.lsfSigma', pid) : null) },
  hFactor: { label: 'Homogenisation factor', unit: '×', dp: 1, better: 'higher', minDiff: 0.5, get: (pid) => (isIntegrated(pid) ? kv('q.hFactor', pid) : null) },
  fcaoSigma: { label: 'Free lime variability (σ)', unit: '%', dp: 2, better: 'lower', minDiff: 0.06, get: (pid) => (isIntegrated(pid) ? kv('q.fcaoSigma', pid) : null) },
  sigma28: { label: '28-day strength variability (σ)', unit: 'MPa', dp: 2, better: 'lower', minDiff: 0.2, get: (pid) => kv('q.sigma28', pid) },
};
const fmtP = (k, v) => (v == null ? '—' : Number(v).toLocaleString('en-IN', { minimumFractionDigits: P[k].dp, maximumFractionDigits: P[k].dp }));

/** Design differences. These are not operating practices, so they are listed apart and never turned into a recommendation. */
function structural(w, b) {
  const a = byId[w]; const c = byId[b];
  const rows = [];
  const add = (label, x, y) => { if (String(x) !== String(y)) rows.push({ label, worst: String(x), best: String(y) }); };
  add('Plant type', a.type === 'integrated' ? 'Integrated' : 'Grinding unit', c.type === 'integrated' ? 'Integrated' : 'Grinding unit');
  add('State tariff', `${a.stateName} (${STATE_TARIFFS[a.state].regulator}, billed in ${STATE_TARIFFS[a.state].unit})`, `${c.stateName} (${STATE_TARIFFS[c.state].regulator}, billed in ${STATE_TARIFFS[c.state].unit})`);
  add('Grid connection', `${a.power.gridKv} kV`, `${c.power.gridKv} kV`);
  if (a.type === 'integrated' && c.type === 'integrated') add('Preheater stages', a.kilns.map((k) => k.stages).join(' / '), c.kilns.map((k) => k.stages).join(' / '));
  add('Cement mills', a.mills.map((m) => m.kind).join(' + '), c.mills.map((m) => m.kind).join(' + '));
  add('Waste-heat recovery', a.power.whrsMw ? `${a.power.whrsMw} MW` : a.power.whrsPlannedMw ? `${a.power.whrsPlannedMw} MW planned` : 'none', c.power.whrsMw ? `${c.power.whrsMw} MW` : c.power.whrsPlannedMw ? `${c.power.whrsPlannedMw} MW planned` : 'none');
  add('Captive power plant', a.power.cppMw ? `${a.power.cppMw} MW${a.power.cppOnline ? '' : ' (not operating)'}` : 'none', c.power.cppMw ? `${c.power.cppMw} MW${c.power.cppOnline ? '' : ' (not operating)'}` : 'none');
  add('Solar', a.power.solarMw ? `${a.power.solarMw} MW` : 'none', c.power.solarMw ? `${c.power.solarMw} MW` : 'none');
  add('Wheeled hydro', a.power.hydroMw ? `${a.power.hydroMw} MW` : 'none', c.power.hydroMw ? `${c.power.hydroMw} MW` : 'none');
  return rows;
}

/* ── Rules: parameter → practice → effect ───────────────────────────────── */
// Each effect returns what moving the WORST plant's parameter to the BEST plant's value would save, per tonne of cement.
//   rs: ₹/t   kwh: kWh/t   co2: kg CO₂/t   lakh: ₹ lakh/month when it is not simply rs × tonnes (power-factor and ToD)
function ctxOf(w) {
  const src = S.clinkerSource(w);
  return {
    w, cf: kv('q.clinkerFactor', w), shc: isIntegrated(w) ? kv('e.shc', w) : null, powerRs: kv('e.powerCost', w),
    fuelRs: isIntegrated(w) ? kv('e.shc', w) * ((1 - kv('e.tsr', w) / 100) * F.COAL_RS_PER_MCAL + (kv('e.tsr', w) / 100) * F.ALT_FUEL_RS_PER_MCAL) : 0, // ₹ of fuel per t clinker at the plant's current mix
    efEl: S.electricityEf(w), tpm: S.cementPerMonth(w), clk: isIntegrated(w) ? S.clinkerCo2(src) : null, clinkerPower: isIntegrated(w) ? kv('e.clinkerPower', w) : null,
  };
}
const heatCo2 = (ctx, kcalPerKgClinker) => kcalPerKgClinker * F.MCAL_TO_GJ * ctx.clk.fuelFactor * ctx.cf; // kg CO₂ per t cement for a kiln heat change

const RULES = {
  tsr: {
    practice: (b) => `Copy ${byId[b].name}'s alternative-fuel feed practice: raise the share of kiln heat from alternative fuels, checking free lime stays in its band while the feed rises`,
    effect: (c, vw, vb) => {
      const d = vb - vw; if (d <= 0 || c.shc == null) return null;
      const mcal = (d / 100) * c.shc; // Mcal per t clinker moved from coal to alternative fuel
      return { rs: mcal * (F.COAL_RS_PER_MCAL - F.ALT_FUEL_RS_PER_MCAL) * c.cf, co2: mcal * F.MCAL_TO_GJ * (F.FOSSIL_FUEL_KG_CO2_PER_GJ - F.ALT_FUEL_KG_CO2_PER_GJ) * c.cf, basis: `${d.toFixed(1)} points more of kiln heat from alternative fuel instead of coal` };
    },
  },
  falseAir: {
    practice: (b) => `Copy ${byId[b].name}'s preheater air-tightness practice: seal inlet and outlet seals, tighten the kiln hood and riser, then re-check the heat balance`,
    effect: (c, vw, vb) => {
      const d = vw - vb; if (d <= 0 || !c.clk) return null;
      const kcal = d * F.FALSE_AIR_KCAL_PER_PCT;
      return { rs: kcal * F.COAL_RS_PER_MCAL * c.cf, co2: heatCo2(c, kcal), basis: `${d.toFixed(1)} points less false air at ${F.FALSE_AIR_KCAL_PER_PCT} kcal/kg per point` };
    },
  },
  cooler: {
    practice: (b) => `Copy ${byId[b].name}'s cooler operating practice: grate speed, under-grate pressure and air distribution that give higher heat recovery`,
    effect: (c, vw, vb) => {
      const d = vb - vw; if (d <= 0 || !c.clk) return null;
      const kcal = d * F.COOLER_KCAL_PER_PCT;
      return { rs: kcal * F.COAL_RS_PER_MCAL * c.cf, co2: heatCo2(c, kcal), basis: `${d.toFixed(1)} points more cooler recovery at ${F.COOLER_KCAL_PER_PCT} kcal/kg per point` };
    },
  },
  clinkerPower: {
    practice: (b) => `Copy ${byId[b].name}'s raw-mill, preheater-fan and kiln operating practice that holds clinkerisation power lower`,
    effect: (c, vw, vb) => {
      const d = vw - vb; if (d <= 0 || c.clinkerPower == null) return null;
      const kwh = d * c.cf;
      return { rs: kwh * c.powerRs, kwh, co2: kwh * c.efEl, basis: `${d.toFixed(1)} kWh per tonne of clinker less, at ${c.cf.toFixed(2)} t clinker per t cement` };
    },
  },
  grindPower: {
    practice: (b) => `Copy ${byId[b].name}'s cement-mill practice: separator settings, mill loading and Blaine target that hold grinding power lower`,
    effect: (c, vw, vb) => {
      const d = vw - vb; if (d <= 0) return null;
      return { rs: d * c.powerRs, kwh: d, co2: d * c.efEl, basis: `${d.toFixed(1)} kWh per tonne of cement less in the grinding circuit` };
    },
  },
  pf: {
    practice: (b) => `Copy ${byId[b].name}'s power-factor practice: capacitor bank stages kept in service and the automatic controller set to hold the higher power factor`,
    effect: (c, vw, vb) => {
      const t = STATE_TARIFFS[byId[c.w].state];
      if (t.unit !== 'kVAh' || vb <= vw) return null; // billed on kWh: the power factor does not change the energy bill, so there is nothing to save here
      const s = PW.power[c.w].supply;
      const lakh = (s.Grid * F.HOURS_PER_MONTH * 1000 * s.rate * (1 / vw - 1 / vb)) / 1e5;
      return { lakh, basis: `${t.regulator} bills grid energy in kVAh, so a power factor of ${vb.toFixed(3)} instead of ${vw.toFixed(3)} cuts the billed units` };
    },
  },
  peakShare: {
    practice: (b) => `Copy ${byId[b].name}'s grinding schedule: keep cement mills out of the peak slots and run them in solar and off-peak hours`,
    effect: (c, vw, vb) => {
      const d = vw - vb; if (d <= 0 || ADV.effects.todAdopted[c.w]) return null;
      const dd = PW.dispatchDay(c.w, 4);
      const frac = clamp(d / Math.max(1, dd.peakShareBase), 0, 1);
      return { lakh: dd.savingsLakhDay * F.DAYS_PER_MONTH * frac, basis: `${d.toFixed(1)} points less peak-slot import, scaled from the ToD model (4 mill-hours moved out of peak saves ₹${dd.savingsLakhDay} lakh a day)` };
    },
  },
  clinkerFactor: {
    practice: (b) => `Move toward ${byId[b].name}'s cement mix: a controlled trial of more supplementary cementitious material on the blended grades, with daily 3-day strength checks`,
    effect: (c, vw, vb) => {
      const raw = vw - vb; if (raw <= 0) return null;
      const d = Math.min(raw, F.SCM_TRIAL_SHARE); // a first step only: closing the whole gap would change the product mix
      const pfOnly = c.measure === 'e.pfCostT' || c.measure === 'e.powerCost'; // a power-and-fuel measure counts only the fuel and power of the clinker not made
      const rs = pfOnly ? (isIntegrated(c.w) ? d * (c.fuelRs + c.clinkerPower * c.powerRs) : 0) : d * F.CLINKER_RS_PER_T;
      return {
        rs, kwh: c.clinkerPower != null ? d * c.clinkerPower : null, co2: d * clinkerCo2Of(c.w),
        basis: `a first step of ${d.toFixed(3)} t clinker less per t cement (the size of a ${F.SCM_TRIAL_SHARE * 100}-point SCM trial), ${pfOnly ? 'counting only its fuel and power' : `valued at ₹${F.CLINKER_RS_PER_T.toLocaleString('en-IN')} per t of clinker`}${raw > d ? `; the full gap is ${raw.toFixed(3)}` : ''}`,
      };
    },
  },
  lsfSigma: { practice: (b) => `Copy ${byId[b].name}'s raw-mix control: tighter cross-belt LSF deadband and steadier kiln-feed LSF`, quality: true },
  hFactor: { practice: (b) => `Copy ${byId[b].name}'s kiln-feed silo practice: aeration pads, blower air dryers and a 60–75% silo level`, quality: true },
  fcaoSigma: { practice: (b) => `Copy ${byId[b].name}'s burning-zone control: steadier fuel feed and homogenisation so free lime varies less`, quality: true },
  sigma28: { practice: (b) => `Copy ${byId[b].name}'s grinding and gypsum control that keeps 28-day strength scatter lower`, quality: true },
};
function clinkerCo2Of(pid) { const x = S.clinkerCo2(S.clinkerSource(pid)); return x ? x.total : 0; }

// Which parameter rules are relevant to which measure.
const MEASURE_RULES = {
  'e.sec': ['grindPower', 'clinkerPower'],
  'e.shc': ['falseAir', 'cooler'],
  'e.pfCostT': ['tsr', 'falseAir', 'cooler', 'pf', 'peakShare', 'clinkerPower', 'grindPower', 'clinkerFactor'],
  'e.powerCost': ['pf', 'peakShare'],
  's.co2t': ['tsr', 'falseAir', 'cooler', 'clinkerFactor', 'clinkerPower', 'grindPower'],
  'e.tsr': ['tsr'],
  'q.fcaoInSpec': ['lsfSigma', 'hFactor', 'fcaoSigma'],
  'q.bis28': ['sigma28', 'lsfSigma', 'hFactor'],
  'o.util': [], 'e.green': [],
};

const num = (v, dp = 1) => Number(v).toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp });

function entryFor(m, groupKey, g, cells) {
  const def = byKpi[m.id];
  const w = g.worst; const b = g.best;
  const ctx = ctxOf(w); ctx.measure = m.id;
  const differs = Object.keys(P).map((k) => {
    const vw = P[k].get(w); const vb = P[k].get(b);
    if (vw == null || vb == null || Math.abs(vw - vb) < P[k].minDiff) return null;
    const bestIsLower = P[k].better === 'lower';
    return { key: k, label: P[k].label, unit: P[k].unit, worst: fmtP(k, vw), best: fmtP(k, vb), favours: (vb < vw) === bestIsLower ? 'best' : 'worst' };
  }).filter(Boolean);
  const recs = [];
  for (const k of MEASURE_RULES[m.id] || []) {
    const vw = P[k].get(w); const vb = P[k].get(b);
    if (vw == null || vb == null) continue;
    const better = P[k].better === 'lower' ? vb < vw : vb > vw;
    if (!better || Math.abs(vw - vb) < P[k].minDiff) continue; // the best plant must actually be better on this parameter, by more than noise
    const rule = RULES[k];
    const ratio = Math.min(2.5, Math.abs(vw - vb) / P[k].minDiff);
    let conf = Math.round(clamp(56 + 12 * ratio, 50, 86));
    const evidence = `${P[k].label}: ${byId[w].name} ${fmtP(k, vw)}${P[k].unit ? ` ${P[k].unit}` : ''} against ${byId[b].name} ${fmtP(k, vb)}${P[k].unit ? ` ${P[k].unit}` : ''}`;
    if (rule.quality) {
      recs.push({ param: k, evidence, practice: rule.practice(b), effect: null, effectNote: 'Not estimated in rupees: the simulation has no cost model that links this measure to money.', confidence: Math.min(conf, 62), basis: null });
      continue;
    }
    const e = rule.effect(ctx, vw, vb);
    if (!e) continue;
    const lakh = e.lakh != null ? e.lakh : (e.rs * ctx.tpm) / 1e5;
    if (!(lakh > 0.05) && !(e.kwh > 0.05)) continue;
    const secondary = [];
    if (e.kwh != null && e.kwh > 0.05) secondary.push({ value: round2(e.kwh), unit: 'kWh/t', text: `${num(e.kwh, 1)} kWh per tonne` });
    if (e.co2 != null && e.co2 > 0.5) secondary.push({ value: round2(e.co2), unit: 'kg CO₂/t', text: `${num(e.co2, 1)} kg CO₂ per tonne` });
    const primary = m.id === 'e.sec' && e.kwh != null
      ? { kind: 'kwh', value: round2(e.kwh), unit: 'kWh/t', text: `${num(e.kwh, 1)} kWh per tonne` }
      : { kind: 'lakh', value: round2(lakh), unit: '₹ lakh/month', text: `₹${num(lakh, 1)} lakh a month` };
    recs.push({ param: k, evidence, practice: rule.practice(b), effect: { ...primary, secondary: m.id === 'e.sec' ? [{ value: round2(lakh), unit: '₹ lakh/month', text: `₹${num(lakh, 1)} lakh a month` }] : secondary, estimated: true }, confidence: conf, basis: e.basis });
  }
  recs.sort((x, y) => (y.effect ? y.effect.value : -1) - (x.effect ? x.effect.value : -1));
  const alsoFor = g.plants.filter((p) => p !== w && p !== b && cells[p] && cells[p].gap >= m.minGap).map((p) => byId[p].name);
  const total = recs.reduce((s, r) => s + (r.effect && r.effect.unit === '₹ lakh/month' ? r.effect.value : (r.effect && r.effect.secondary.find((x) => x.unit === '₹ lakh/month')?.value) || 0), 0);
  const st = structural(w, b);
  let unexplained = null;
  if (!recs.length) {
    unexplained = `The simulation holds no operating parameter that explains this gap${(MEASURE_RULES[m.id] || []).length ? ' in a direction the best plant could teach' : ''}, so there is no recommendation.`
      + (st.length ? ' The differences listed under design are what set these plants apart, and they are not a practice to copy.' : '');
  }
  return {
    measure: m.id, label: def.label, unit: def.unit, dp: def.dp, goodUp: def.goodUp, group: groupKey, groupLabel: g.label,
    worst: { id: w, name: byId[w].name, value: cells[w].display }, best: { id: b, name: byId[b].name, value: cells[b].display },
    gap: cells[w].gapDisplay, differs, structural: st, recommendations: recs, alsoFor, totalLakh: round2(total), unexplained,
  };
}
const round2 = (v) => Math.round(v * 100) / 100;

/* ── What-if ────────────────────────────────────────────────────────────── */
// Inputs the simulation already models. Each moves cost, SEC and CO₂ only through the sensitivities used elsewhere in the code.
function inputSpecs(pid) {
  const int = isIntegrated(pid);
  const tsr = int ? kv('e.tsr', pid) : null; const fa = int ? kv('p.falseAir', pid) : null;
  return [
    { key: 'tsr', label: 'Alternative fuel share (TSR)', unit: '%', dp: 1, step: 0.5, min: 0, max: 25, current: tsr, applicable: int, reason: int ? null : 'A grinding unit has no kiln.', source: 'Kiln heat from alternative fuels; the FY30 target is 25%' },
    { key: 'falseAir', label: 'Preheater false air', unit: '%', dp: 1, step: 0.5, min: 0, max: 15, current: fa, applicable: int, reason: int ? null : 'A grinding unit has no preheater.', source: `Each point costs ${F.FALSE_AIR_KCAL_PER_PCT} kcal/kg clinker (the Process efficiency page's figure)` },
    { key: 'pf', label: 'Power factor', unit: '', dp: 3, step: 0.005, min: 0.9, max: 1, current: kv('pw.pf', pid), applicable: true, reason: null, source: 'Moves the bill only where the state bills in kVAh (Telangana, Andhra Pradesh, Odisha)' },
    { key: 'cf', label: 'Clinker factor', unit: '', dp: 3, step: 0.01, min: 0.4, max: 0.9, current: kv('q.clinkerFactor', pid), applicable: true, reason: null, source: 'Tonnes of clinker per tonne of cement; falls with more supplementary cementitious material' },
  ];
}

function whatIf(pid, q = {}) {
  const p = byId[pid];
  const specs = inputSpecs(pid).map((s) => {
    let value = s.current;
    if (s.applicable && q[s.key] != null && Number.isFinite(Number(q[s.key]))) value = clamp(Number(q[s.key]), s.min, s.max);
    // An input is "changed" only when it moves by more than half a display step: a slider left where it started is exactly the current state.
    const changed = s.applicable && s.current != null && Math.abs(value - s.current) > 1e-9 && Math.abs(value - s.current) >= 0.5 * 10 ** -s.dp;
    return { ...s, value: changed ? value : s.current, changed };
  });
  const at = Object.fromEntries(specs.map((s) => [s.key, s]));
  const base = { cost: kv('e.pfCostT', pid), sec: kv('e.sec', pid), co2: S.co2PerTonne(pid) };
  const ctx = ctxOf(pid);
  const d = { cost: 0, sec: 0, shc: 0, clinkerSavedKg: 0 };
  const ov = {};
  const notes = [];
  if (at.tsr.changed) {
    const dT = at.tsr.value - at.tsr.current;
    d.cost += -(dT / 100) * ctx.shc * (F.COAL_RS_PER_MCAL - F.ALT_FUEL_RS_PER_MCAL) * ctx.cf;
    ov.tsr = at.tsr.value;
  }
  if (at.falseAir.changed) {
    const kcal = (at.falseAir.value - at.falseAir.current) * F.FALSE_AIR_KCAL_PER_PCT;
    d.cost += kcal * F.COAL_RS_PER_MCAL * ctx.cf; d.shc += kcal;
  }
  if (at.cf.changed) {
    const dc = at.cf.value - at.cf.current;
    ov.cf = at.cf.value;
    if (isIntegrated(pid)) { d.cost += dc * (ctx.fuelRs + ctx.clinkerPower * ctx.powerRs); d.sec += dc * ctx.clinkerPower; } // power and fuel of the clinker not made
    else notes.push('A grinding unit buys its clinker in, so a lower clinker factor does not change its own power-and-fuel cost; the clinker saved is valued below.');
    d.clinkerSavedKg = -dc * 1000;
  }
  if (at.pf.changed) {
    const t = STATE_TARIFFS[p.state];
    if (t.unit === 'kVAh') {
      const s = PW.power[pid].supply;
      d.cost += (s.Grid * 1000 * s.rate * (1 / at.pf.value - 1 / at.pf.current)) / Math.max(1e-6, PR.state[pid].cementTph);
    } else notes.push(`${t.regulator} bills in kWh, so the power factor does not change the energy bill in this model (the rebate and penalty bands are not modelled here).`);
  }
  if (d.shc) ov.shc = ctx.shc + d.shc;
  if (d.sec) ov.sec = base.sec + d.sec;
  const co2Now = S.co2(pid);
  const co2New = Object.keys(ov).length ? S.co2(pid, ov) : co2Now;
  const scenario = { cost: base.cost + d.cost, sec: base.sec + d.sec, co2: co2New ? co2New.perTonne : base.co2 };
  const effects = { cost: scenario.cost - base.cost, sec: scenario.sec - base.sec, co2: scenario.co2 - base.co2 };
  const changed = specs.filter((s) => s.changed).map((s) => s.key);
  return {
    plant: pid, plantName: p.name, estimateLabel: 'Estimate from simulated data', changed,
    inputs: specs.map(({ key, label, unit, dp, step, min, max, current, value, applicable, reason, source, changed: ch }) => ({ key, label, unit, dp, step, min, max, current, value, applicable, reason, source, changed: ch })),
    current: base, scenario, delta: effects,
    clinkerSavedKgPerT: d.clinkerSavedKg, clinkerValueRsPerT: (d.clinkerSavedKg / 1000) * F.CLINKER_RS_PER_T,
    monthlyLakh: (-effects.cost * ctx.tpm) / 1e5, // ₹ lakh a month saved (positive = saving)
    notes,
    assumptions: [
      { label: 'Cost per tonne', text: 'The Energy page\'s power-and-fuel cost per tonne, plus the change from each input below. Only power and fuel move; limestone, labour and clinker purchase are outside this measure.' },
      { label: 'Alternative fuel', text: `Each point of heat moved from coal to alternative fuel saves (₹${F.COAL_RS_PER_MCAL} − ₹${F.ALT_FUEL_RS_PER_MCAL}) per Mcal. Both prices are approximate planning values.` },
      { label: 'False air', text: `${F.FALSE_AIR_KCAL_PER_PCT} kcal per kg of clinker per point, valued at coal ₹${F.COAL_RS_PER_MCAL} per Mcal (same as the Process efficiency page).` },
      { label: 'Power factor', text: 'Billed energy in kVAh scales with 1 ÷ power factor. Applies to Telangana, Andhra Pradesh and Odisha plants only.' },
      { label: 'Clinker factor', text: 'Clinker not made saves its fuel and its clinkerisation electricity. Electrical SEC moves only through this input; the simulation has no other link from these inputs to kWh per tonne.' },
      { label: 'CO₂ per tonne', text: 'Recomputed with the same estimate that fills the Sustainability page: clinker factor × (calcination + fuel CO₂) + electricity × supply-mix factor. Approximate planning factors, not audited.' },
      { label: 'Not modelled', text: 'Mill throughput and mill loading: the simulation holds no link between them and electrical SEC, so they are not offered as inputs.' },
    ],
  };
}

/* ── Public ─────────────────────────────────────────────────────────────── */
function benchmark() {
  const table = buildTable();
  const entries = [];
  for (const row of table) {
    const m = MEASURES.find((x) => x.id === row.id);
    for (const [key, g] of Object.entries(row.groups)) if (g.marked) entries.push(entryFor(m, key, g, row.cells));
  }
  entries.sort((a, b) => (b.totalLakh - a.totalLakh) || (b.recommendations.length - a.recommendations.length));
  return {
    plants: PLANTS.map((p) => ({ id: p.id, name: p.name, type: p.type, state: p.stateName })),
    groups: { integrated: GROUP_LABEL.integrated, grinding: GROUP_LABEL.grinding },
    measures: table.map((r) => ({
      id: r.id, label: r.label, unit: r.unit, dp: r.dp, goodUp: r.goodUp, route: r.route, peer: r.peer, minGap: r.minGap, integratedOnly: r.integratedOnly,
      cells: r.cells, groups: Object.fromEntries(Object.entries(r.groups).map(([k, g]) => [k, { label: g.label, best: g.best, worst: g.worst, spread: g.spread, marked: g.marked }])),
    })),
    goodLooksLike: entries,
    basis: 'Simulated data. Every effect is an estimate from fixed rules and approximate planning values, before verification.',
  };
}

module.exports = { MEASURES, benchmark, buildTable, whatIf, P, RULES, MEASURE_RULES };
