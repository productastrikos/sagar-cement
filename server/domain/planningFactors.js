// Planning factors for the Plant benchmark and Sustainability pages.
//
// EVERY VALUE IN THIS FILE IS AN APPROXIMATE PLANNING VALUE, NOT AN AUDITED FIGURE. They exist so the demo can
// turn simulated plant data into an ESTIMATED CO₂ per tonne and an ESTIMATED effect in rupees. A real deployment
// replaces them with the plant's measured fuel analyses, the grid operator's published factor for the year, and
// the BRSR / CDP emission-factor basis Sagar already reports against. Nothing here is a Sagar figure.
//
// Where a value already lives elsewhere in the codebase it is marked "same as ..." so the two cannot drift
// apart silently (the benchmark selftest checks the ones marked [checked]).

const F = {
  /* ── Emissions ─────────────────────────────────────────────────────────── */
  // Process CO₂ from calcination of limestone, per tonne of clinker. Typical published range 520–540.
  CALCINATION_KG_CO2_PER_T_CLINKER: 525,
  // Fossil kiln fuel (coal / petcoke blend), kg CO₂ per GJ of fuel heat. IPCC defaults: coal 94.6, petcoke 97.5.
  FOSSIL_FUEL_KG_CO2_PER_GJ: 96,
  // Alternative fuels and biomass as fed to the kiln, NET of the biogenic share, kg CO₂ per GJ. A planning value:
  // it depends entirely on the waste mix (plastic is fossil, biomass is not).
  ALT_FUEL_KG_CO2_PER_GJ: 40,
  // Grid electricity, kg CO₂ per kWh. Order of magnitude of the Indian grid average; the real value is published yearly.
  GRID_KG_CO2_PER_KWH: 0.71,
  // Captive coal power plant, kg CO₂ per kWh delivered. Order of magnitude for a small coal CPP.
  CPP_KG_CO2_PER_KWH: 1.0,
  // Waste-heat recovery, solar and wheeled hydro are counted as zero.
  GREEN_KG_CO2_PER_KWH: 0,
  MCAL_TO_GJ: 4.1868 / 1000, // unit conversion: 1 Mcal = 4.1868 MJ

  /* ── Money (₹) ────────────────────────────────────────────────────────── */
  // Coal heat, ₹ per Mcal. [checked] same as the false-air cost on the Process efficiency page (routes/energy.js, 1.75).
  COAL_RS_PER_MCAL: 1.75,
  // Alternative fuel heat, ₹ per Mcal, after handling. Approximate; waste can carry a gate fee or a haul cost.
  ALT_FUEL_RS_PER_MCAL: 1.1,
  // Clinker, ₹ per tonne. [checked] same as the strength-giveaway advisory (sim/advisory.js, 3000).
  CLINKER_RS_PER_T: 3000,
  // Alternative fuel net calorific value, kcal per kg, used only to turn a heat share into tonnes a day.
  ALT_FUEL_NCV_KCAL_PER_KG: 3000,

  /* ── Kiln heat sensitivities already used elsewhere ───────────────────── */
  // Heat lost per percentage point of preheater false air, kcal per kg clinker. [checked] same as routes/energy.js (fa × 3).
  FALSE_AIR_KCAL_PER_PCT: 3,
  // False air above this is treated as a loss. [checked] same as routes/energy.js (fa − 5).
  FALSE_AIR_TARGET_PCT: 5,
  // Heat lost per percentage point of cooler recovery, kcal per kg clinker. [checked] same as routes/energy.js (cooler vent term).
  COOLER_KCAL_PER_PCT: 3,
  // A first trial of more supplementary cementitious material, as a share of cement mass. [checked] same as the giveaway advisory (0.03).
  SCM_TRIAL_SHARE: 0.03,

  /* ── Cement make-up ───────────────────────────────────────────────────── */
  // Gypsum added at the cement mill, share of cement mass. IS 269 caps SO₃, which in practice means about 4–5 % gypsum.
  GYPSUM_SHARE: 0.045,

  /* ── Waste co-processing and by-products (Waste management tab) ──────────── */
  // Approximate planning values. The per-plant splits (waste mix, kiln dust returned, bag share, fly ash / slag share) are in domain/wastePlanning.js.
  // A real deployment reads the plant's weighbridge and stock records instead. The totals they split come from the simulation, not from here.
  // Cement kiln dust made per tonne of clinker, tonnes. Typical published range 0.02–0.06.
  CKD_PER_T_CLINKER: 0.04,
  // Cement sold in bags: a 50 kg bag weighs about 90 g (woven polypropylene with a paper liner). A small share is burst or rejected at the packer.
  BAG_CEMENT_KG: 50,
  BAG_WEIGHT_KG: 0.09,
  BAG_REJECT_PCT: 0.5,
  // Captive coal power: coal burned per kWh, ash in the coal, and the part of the ash that leaves with the flue gas as fly ash.
  CPP_COAL_KG_PER_KWH: 0.7,
  COAL_ASH_PCT: 35,
  FLY_ASH_OF_ASH: 0.8,
  DAYS_PER_MONTH: 30,
  HOURS_PER_MONTH: 720,
};

module.exports = F;
