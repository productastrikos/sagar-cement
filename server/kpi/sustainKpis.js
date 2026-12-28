// Sustainability KPIs (shown on the Sustainability page, not on the existing pages):
//   s.co2t     Estimated CO₂ per tonne of cement   built bottom-up from clinker factor, kiln heat and fuel mix, and power mix
//   s.afShare  Alternative fuel share              the thermal substitution rate, restated for the Sustainability page
//
// Both follow the registry contract: a card equals its drawer, the last point of the history is the live value.
// Both are ESTIMATES on SIMULATED data. The factors live in domain/planningFactors.js and are approximate planning
// values, not audited figures.

const { PLANTS } = require('../domain/plants');
const S = require('../sim/sustain');

// Starting level of each plant's history, taken from the same model that produces the live value, so history meets NOW.
// Read lazily (a getter), because the model needs the simulation to be running. The Energy page's Scope 1+2 level is the fallback.
const FALLBACK_CO2 = { MTP: 650, DCP: 680, GDP: 660, JRB: 590, BYV: 470, JJP: 430 };
const co2Base = {};
const afBase = {};
for (const p of PLANTS) {
  Object.defineProperty(co2Base, p.id, { enumerable: true, get: () => S.co2PerTonne(p.id) ?? FALLBACK_CO2[p.id] });
  if (p.type === 'integrated') Object.defineProperty(afBase, p.id, { enumerable: true, get: () => S.kv('e.tsr', p.id) ?? 3 });
}

module.exports = [
  {
    id: 's.co2t', label: 'CO₂ per tonne (estimated)', unit: 'kg/t', dp: 0, goodUp: false, kind: 'rate', grain: 'rec', scope: 'all', dims: ['plant', 'grade'],
    base: co2Base, sd: 3, phi: 0.9, th: [542, 600], // 542 kg/t is the group's FY27 target (FLEET.co2TargetFy27); 600 is the same critical line as the Energy page's Scope 1+2 KPI
    live: (pid) => S.co2PerTonne(pid),
    icon: 'Cloud', tone: 'neutral', route: '/sustainability', cta: 'Open sustainability',
    def: 'Estimated CO₂ per tonne of cement: clinker factor × (calcination + kiln fuel CO₂) + electricity × the plant’s live supply-mix factor. A grinding unit takes the CO₂ of the clinker plant that supplies it. This is a bottom-up planning estimate on simulated data, not the audited Scope 1+2 figure (see the Energy page). FY27 target 542 kg/t.',
    source: 'Estimated from clinker factor, kiln heat, alternative-fuel share and the power mix, with approximate planning factors · simulated',
    engine: 'S!aP emissions estimator (rule-based)',
    recs: ['Raise the alternative-fuel share at {top} (see the Process-control ideas tab)', 'Close preheater false air above 5% at {top}, then re-check the heat balance', 'Lower the clinker factor at {top} through a safe supplementary-cementitious-material trial'],
  },
  {
    id: 's.afShare', label: 'Alternative fuel share', unit: '%', dp: 1, goodUp: true, kind: 'rate', grain: 'rec', scope: 'integrated', dims: ['plant', 'kilnLine', 'shift'],
    base: afBase, sd: 0.25, phi: 0.9, lo: 0, hi: 60, th: [15, 5], // same bands as the Energy page's substitution KPI: 15% is the FY27 target
    live: (pid) => S.kv('e.tsr', pid), // the very value the Energy page shows as thermal substitution (TSR)
    icon: 'Recycle', tone: 'info', route: '/sustainability', cta: 'Open sustainability',
    def: 'Share of kiln heat that comes from alternative fuels and biomass. This is the same measure the Energy page calls thermal substitution (TSR), shown here beside emissions and waste. H1 FY27: 2.35% group; FY27 target 15%, FY30 25%.',
    source: 'AFR belt weighers, syngas flowmeters, lab NCV · simulated',
    recs: ['Correlate AFR feed with free lime in real time at {top} before raising the share', 'Extend the Mattampally syngas trial data into the burnability model'],
  },
];
