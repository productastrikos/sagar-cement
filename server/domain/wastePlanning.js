// Per-plant splits for the Waste management tab.
//
// EVERY VALUE IN THIS FILE IS AN APPROXIMATE PLANNING VALUE, NOT AN AUDITED FIGURE, and none of it is a Sagar figure. The totals these shares divide
// (alternative-fuel tonnes from the kiln heat share, cement by-products from the clinker factor) come from the simulation; only the split by waste type,
// kiln-dust return rate, bag share and fly ash / slag share are fixed here. A real deployment replaces them with weighbridge and stock records.

const WASTE = {
  AFR_TYPES: [
    { key: 'rdf', label: 'Refuse-derived fuel', origin: 'Municipal' },
    { key: 'plastic', label: 'Plastic waste', origin: 'Municipal and industrial' },
    { key: 'biomass', label: 'Biomass (husk, agri residue)', origin: 'Agricultural' },
    { key: 'industrial', label: 'Industrial waste', origin: 'Industrial' },
  ],
  WASTE_PLANT: {
    // afrMix: share of the alternative-fuel tonnes by type (sums to 1). ckdRecyclePct: kiln dust returned to the process.
    // bagShare: share of cement dispatched in bags. scm: [fly ash, slag, other] share of the cement by-products.
    MTP: { afrMix: { rdf: 0.36, plastic: 0.14, biomass: 0.26, industrial: 0.24 }, ckdRecyclePct: 98.2, bagShare: 0.66, scm: [0.88, 0.06, 0.06] },
    DCP: { afrMix: { rdf: 0.30, plastic: 0.12, biomass: 0.34, industrial: 0.24 }, ckdRecyclePct: 97.4, bagShare: 0.62, scm: [0.85, 0.08, 0.07] },
    GDP: { afrMix: { rdf: 0.28, plastic: 0.10, biomass: 0.40, industrial: 0.22 }, ckdRecyclePct: 96.8, bagShare: 0.70, scm: [0.90, 0.04, 0.06] },
    JRB: { afrMix: { rdf: 0.40, plastic: 0.16, biomass: 0.18, industrial: 0.26 }, ckdRecyclePct: 98.0, bagShare: 0.74, scm: [0.82, 0.12, 0.06] },
    BYV: { bagShare: 0.68, scm: [0.38, 0.55, 0.07] },
    JJP: { bagShare: 0.72, scm: [0.30, 0.63, 0.07] },
  }
};

module.exports = WASTE;
