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

module.exports = { kv, F, isIntegrated, clinkerSource, electricityEf, clinkerCo2, co2, co2PerTonne, cementPerMonth, altFuelTpd, scmTpd };
