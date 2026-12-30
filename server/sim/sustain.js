// Estimated CO₂ per tonne of cement, alternative-fuel and waste figures. Everything here is computed on the
// server from numbers the simulation already holds (KPI live values, the power supply mix, the kiln lines),
// plus the planning factors in domain/planningFactors.js. All of it is an ESTIMATE on SIMULATED data.
//
//   CO₂ per tonne of cement  =  clinker factor × CO₂ per tonne of clinker  +  electricity kWh/t × CO₂ per kWh
//   CO₂ per tonne of clinker =  calcination (fixed)  +  kiln heat (kcal/kg → GJ/t) × blended fuel factor
//   fuel factor              =  (1 − alt-fuel share) × fossil factor + alt-fuel share × alt-fuel factor
//   CO₂ per kWh              =  the plant's live supply mix (grid, captive coal, WHRS, solar, hydro) × each source's factor
//
// A grinding unit makes no clinker: it takes the CO₂ of the clinker plant that supplies it (clinkerFrom),
// the same allocation the Energy page's Scope 1+2 KPI describes.

const F = require('../domain/planningFactors');
const WP = require('../domain/wastePlanning');
const { byId, cementTph } = require('../domain/plants');
const HIST = require('../kpi/history');
const PW = require('./power');
const PR = require('./process');
const { clamp } = require('./util');

/** Live value of a registered KPI at one plant: the same number its card shows (history's last point). */
function kv(id, pid) {
  const { byKpi } = require('../kpi/registry'); // lazy: the registry requires this file's KPI list
  const def = byKpi[id];
  if (!def) return null;
  HIST.ensure(def);
  return HIST.current(def, pid);
}

const isIntegrated = (pid) => byId[pid].type === 'integrated';
/** The plant whose kiln makes the clinker this plant sells: itself, or its supplier for a grinding unit. */
const clinkerSource = (pid) => (isIntegrated(pid) ? pid : byId[pid].clinkerFrom);

/** Kg CO₂ per kWh of a plant's electricity right now, from its live supply mix. */
function electricityEf(pid) {
  const s = PW.power[pid]?.supply;
  if (!s || !s.load) return null;
  const kg = s.Grid * F.GRID_KG_CO2_PER_KWH + s.CPP * F.CPP_KG_CO2_PER_KWH + (s.WHRS + s.Solar + s.Hydro) * F.GREEN_KG_CO2_PER_KWH;
  return kg / s.load;
}

/** Kg CO₂ per tonne of clinker made at a clinker plant: calcination plus kiln fuel. `ov`: { shc, tsr (percent) } to try other values. */
function clinkerCo2(srcPid, ov = {}) {
  const shc = ov.shc ?? kv('e.shc', srcPid);
  const tsr = (ov.tsr ?? kv('e.tsr', srcPid)) / 100;
  if (shc == null || tsr == null || Number.isNaN(tsr)) return null;
  const fuelFactor = (1 - tsr) * F.FOSSIL_FUEL_KG_CO2_PER_GJ + tsr * F.ALT_FUEL_KG_CO2_PER_GJ; // kg per GJ
  const fuel = shc * F.MCAL_TO_GJ * fuelFactor; // kcal/kg clinker is Mcal/t, so × MCAL_TO_GJ gives GJ per tonne
  return { process: F.CALCINATION_KG_CO2_PER_T_CLINKER, fuel, total: F.CALCINATION_KG_CO2_PER_T_CLINKER + fuel, shc, tsr: tsr * 100, fuelFactor };
}

/**
 * The full estimate for one plant. `ov` may carry { cf, shc, tsr, sec } to answer a what-if with the SAME function
 * that produces the KPI, so the two can never disagree; with no `ov` it is exactly the KPI's live value.
 */
function co2(pid, ov = {}) {
  const cf = ov.cf ?? kv('q.clinkerFactor', pid);
  const src = clinkerSource(pid);
  const clk = clinkerCo2(src, src === pid ? ov : {}); // a supplier's kiln is not what a grinding unit's what-if changes
  const sec = ov.sec ?? kv('e.sec', pid);
  const ef = electricityEf(pid);
  if (cf == null || !clk || sec == null || ef == null) return null;
  const clinkerPart = cf * clk.total;
  const powerPart = sec * ef;
  return {
    perTonne: clinkerPart + powerPart,
    calcination: cf * clk.process, fuel: cf * clk.fuel, power: powerPart,
    inputs: { clinkerFactor: cf, clinkerCo2PerT: clk.total, sec, kgCo2PerKwh: ef, shc: clk.shc, tsr: clk.tsr, fuelFactor: clk.fuelFactor, clinkerSource: src },
  };
}

/** KPI live value (kg/t). */
const co2PerTonne = (pid) => { const c = co2(pid); return c ? c.perTonne : null; };

/** Cement made per month at a plant's live rate (t): the same TPD the Multisite overview shows, × 30. */
const cementPerMonth = (pid) => (kv('o.output', pid) ?? cementTph(byId[pid]) * 24) * F.DAYS_PER_MONTH;

/* ── Waste and alternative materials (estimates) ──────────────────────────── */

/** Alternative fuel burned in the kiln, tonnes a day, from the heat share. Integrated plants only. */
function altFuelTpd(pid) {
  if (!isIntegrated(pid)) return null;
  const clinkerTpd = PR.state[pid].lines.reduce((s, L) => s + L.clinkerTpd, 0);
  const shc = kv('e.shc', pid); const tsr = kv('e.tsr', pid);
  if (shc == null || tsr == null) return null;
  const heatMcal = clinkerTpd * shc; // t/d × Mcal/t
  return (heatMcal * (tsr / 100)) / F.ALT_FUEL_NCV_KCAL_PER_KG; // Mcal a day ÷ Mcal per tonne of AFR (kcal/kg = Mcal/t)
}

/** Fly ash, slag and other cementitious by-products ground into cement, tonnes a day: what is neither clinker nor gypsum. */
function scmTpd(pid) {
  const cf = kv('q.clinkerFactor', pid);
  const out = kv('o.output', pid);
  if (cf == null || out == null) return null;
  return out * clamp(1 - cf - F.GYPSUM_SHARE, 0, 1);
}

/** Alternative fuel co-processed in the kiln, split by waste type (t/day). The total is altFuelTpd(); the split is a planning mix per plant. */
function afrByType(pid) {
  const total = altFuelTpd(pid);
  if (total == null) return null;
  const mix = WP.WASTE_PLANT[pid].afrMix;
  return WP.AFR_TYPES.map((k) => ({ key: k.key, label: k.label, origin: k.origin, tpd: total * mix[k.key], sharePct: mix[k.key] * 100 }));
}

/** Clinker made a day at an integrated plant, from the live kiln lines. */
const clinkerTpd = (pid) => (isIntegrated(pid) ? PR.state[pid].lines.reduce((s, L) => s + L.clinkerTpd, 0) : null);

/** Cement kiln dust (t/day): made in proportion to the clinker, and how much goes back into the process. Integrated plants only. */
function ckd(pid) {
  const c = clinkerTpd(pid);
  if (c == null) return null;
  const generated = c * F.CKD_PER_T_CLINKER;
  const recyclePct = WP.WASTE_PLANT[pid].ckdRecyclePct;
  return { generatedTpd: generated, recycledTpd: (generated * recyclePct) / 100, disposedTpd: (generated * (100 - recyclePct)) / 100, recyclePct };
}

/** Cement bags a day, the share rejected at the packer, and what that weighs. Every plant packs bags. */
function bags(pid) {
  const out = kv('o.output', pid);
  if (out == null) return null;
  const packed = (out * 1000 * WP.WASTE_PLANT[pid].bagShare) / F.BAG_CEMENT_KG;
  const rejected = (packed * F.BAG_REJECT_PCT) / 100;
  return { bagShare: WP.WASTE_PLANT[pid].bagShare * 100, packedPerDay: packed, rejectedPerDay: rejected, rejectedKgPerDay: rejected * F.BAG_WEIGHT_KG };
}

/** Coal burned and ash made at the captive coal power plant a day, from its live output. Null when the plant has none or it is off. */
function cppBurn(pid) {
  const mw = byId[pid].power.cppMw ? PW.power[pid]?.supply?.CPP || 0 : 0;
  if (!mw) return null;
  const coal = (mw * 24 * 1000 * F.CPP_COAL_KG_PER_KWH) / 1000;
  const ash = (coal * F.COAL_ASH_PCT) / 100;
  return { mw, coalTpd: coal, flyAshTpd: ash * F.FLY_ASH_OF_ASH, bottomAshTpd: ash * (1 - F.FLY_ASH_OF_ASH) };
}

/** The by-products ground into cement (scmTpd), split into fly ash, slag and other, and how much of the fly ash the plant's own power plant supplies. */
function scmSplit(pid) {
  const total = scmTpd(pid);
  if (total == null) return null;
  const [fa, sl, ot] = WP.WASTE_PLANT[pid].scm;
  const flyAsh = total * fa;
  const own = Math.min(flyAsh, cppBurn(pid)?.flyAshTpd || 0);
  return { totalTpd: total, flyAshTpd: flyAsh, slagTpd: total * sl, otherTpd: total * ot, ownCppFlyAshTpd: own, boughtFlyAshTpd: flyAsh - own };
}

/** Ash from the captive power plant, and where it goes: the plant's own cement first, the rest to other users. */
function cppAsh(pid) {
  if (!byId[pid].power.cppMw) return { status: 'none' };
  const b = cppBurn(pid);
  if (!b) return { status: 'offline', ratedMw: byId[pid].power.cppMw };
  const own = scmSplit(pid).ownCppFlyAshTpd;
  return { status: 'running', ...b, usedInCementTpd: own, toOthersTpd: b.flyAshTpd - own };
}

module.exports = { afrByType, clinkerTpd, ckd, bags, cppAsh, scmSplit, kv, F, isIntegrated, clinkerSource, electricityEf, clinkerCo2, co2, co2PerTonne, cementPerMonth, altFuelTpd, scmTpd };
