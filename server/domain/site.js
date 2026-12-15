// Smart-factory site model: the buildings, utilities, yard, security estate and
// digital-twin layout of each plant. Sagar has not shared site drawings, so this
// is a typical layout for a plant of each type and size: every entity here is a
// demo assumption (see ESTIMATED), sized from the published capacities in
// plants.js. Pure data: the simulations and the KPI baselines both read it, so
// a KPI's history and its live value start from the same numbers.

const { PLANTS, byId, cementTph } = require('./plants');
const { hrand } = require('../sim/util');

const ESTIMATED = 'Site layout, building list, utility ratings, camera estate and yard flows are typical-plant assumptions sized from published capacity, not Sagar drawings.';

const isInt = (pid) => byId[pid].type === 'integrated';
const v = (pid, key, spread = 1) => (hrand(`${pid}|${key}`) - 0.5) * 2 * spread; // deterministic per-plant variety

/* ── Buildings & HVAC ─────────────────────────────────────────────────────
   band: comfort/equipment band in °C. Lab rooms hold 22 ± 1 °C for XRF/XRD
   stability; MCC/VFD rooms must stay under ~32 °C or drives derate. */
function buildings(pid) {
  const list = [
    { id: 'CCR', name: 'Central control room', kind: 'ccr', set: 23, band: [21, 25], rhBand: [40, 60], areaM2: 420, ahus: 2, tr: 60, critical: true },
    { id: 'LAB', name: 'Quality lab (XRF/XRD room)', kind: 'lab', set: 22, band: [21, 23], rhBand: [35, 55], areaM2: 380, ahus: 2, tr: 45, critical: true },
    ...(isInt(pid) ? [
      { id: 'MCC-K', name: 'MCC & VFD room · kiln / pyro', kind: 'mcc', set: 27, band: [22, 32], rhBand: [30, 65], areaM2: 640, ahus: 3, tr: 90, critical: true },
      { id: 'MCC-R', name: 'MCC room · raw mill', kind: 'mcc', set: 27, band: [22, 32], rhBand: [30, 65], areaM2: 520, ahus: 2, tr: 70, critical: true },
    ] : []),
    { id: 'MCC-C', name: 'MCC & VFD room · cement mills', kind: 'mcc', set: 27, band: [22, 32], rhBand: [30, 65], areaM2: 560, ahus: 2, tr: 75, critical: true },
    { id: 'PKG', name: 'Packing plant office & MCC', kind: 'mcc', set: 27, band: [22, 33], rhBand: [30, 70], areaM2: 300, ahus: 1, tr: 30, critical: false },
    { id: 'ADM', name: 'Administration block', kind: 'admin', set: 24, band: [22, 26], rhBand: [35, 65], areaM2: 2200, ahus: 4, tr: 120, critical: false },
    { id: 'WKS', name: 'Workshop & stores', kind: 'admin', set: 27, band: [22, 31], rhBand: [30, 75], areaM2: 1600, ahus: 2, tr: 40, critical: false },
    ...(isInt(pid) ? [{ id: 'COL', name: 'Township clubhouse & clinic', kind: 'admin', set: 24, band: [22, 26], rhBand: [35, 65], areaM2: 900, ahus: 2, tr: 50, critical: false }] : []),
  ];
  return list.map((b) => ({ ...b, set: b.set + Math.round(v(pid, b.id, 0.4) * 10) / 10 }));
}

/* ── Compressed air ── header 6.5 bar; specific power ~0.17–0.20 kW per m³/min·bar class */
function compressors(pid) {
  const base = isInt(pid)
    ? [['AC-1', 'Kiln & cooler bag filters', 160], ['AC-2', 'Raw mill & coal mill', 132], ['AC-3', 'Cement mill bag filters', 132], ['AC-4', 'Packing plant', 110], ['AC-5', 'Standby (VFD)', 160]]
    : [['AC-1', 'Cement mill bag filters', 132], ['AC-2', 'Packing plant', 110], ['AC-3', 'Standby (VFD)', 132]];
  return base.map(([id, serves, kw], i) => ({ id, serves, ratedKw: kw, standby: i === base.length - 1, cfm: Math.round(kw * 5.6) }));
}

/* ── Cooling water ── approach = CT outlet − ambient wet bulb */
function coolingTowers(pid) {
  const p = byId[pid];
  const list = isInt(pid)
    ? [['CT-1', 'Kiln & cooler auxiliaries', 900], ['CT-2', 'Raw / coal / cement mill lube & gearbox', 650]]
    : [['CT-1', 'Cement mill lube & gearbox', 600]];
  if (p.power.cppMw) list.push(['CT-3', `${p.power.cppMw} MW captive power plant`, 2400]);
  if (p.power.whrsMw) list.push(['CT-4', `${p.power.whrsMw} MW WHRS condenser`, 1500]);
  return list.map(([id, serves, m3h]) => ({ id, serves, flowM3h: m3h, cells: m3h > 1000 ? 3 : 2, online: !(id === 'CT-3' && !p.power.cppOnline) }));
}

/* ── Emergency power ── */
function dgSets(pid) {
  return isInt(pid)
    ? [{ id: 'DG-1', kva: 1500, serves: 'Kiln drive emergency, cooler fans, IKN' }, { id: 'DG-2', kva: 1500, serves: 'CCR, lab, fire pumps, lighting' }]
    : [{ id: 'DG-1', kva: 1010, serves: 'CCR, lab, fire pumps, packing' }];
}

/* ── Stacks (CEMS, CPCB online monitoring) ── PM limit 30 mg/Nm³ for cement */
function stacks(pid) {
  const list = isInt(pid)
    ? [['STK-1', 'Kiln / raw mill main stack', true], ['STK-2', 'Clinker cooler ESP/bag filter', false], ['STK-3', 'Coal mill bag filter', false], ['STK-4', 'Cement mill bag filters', false]]
    : [['STK-1', 'Cement mill bag filters', false], ['STK-2', 'Packing & dryer', false]];
  return list.map(([id, name, nox]) => ({ id, name, nox, pmLimit: 30, noxLimit: 800, so2Limit: 100 }));
}

/* ── Fire & life safety ── */
function fireZones(pid) {
  const list = [
    ...(isInt(pid) ? [['FZ-COAL', 'Coal mill & fine-coal bin', 48, 'CO + temperature'], ['FZ-AFR', 'AFR / fuel storage', 32, 'Flame + heat'], ['FZ-PH', 'Preheater & kiln platform', 24, 'Heat'], ['FZ-CBL', 'Cable galleries (kiln side)', 64, 'LHS cable']] : []),
    ['FZ-MCC', 'MCC & VFD rooms', 56, 'Aspirating smoke'],
    ['FZ-TRF', 'Transformer yard', 18, 'Heat + deluge'],
    ['FZ-PKG', 'Packing plant', 30, 'Smoke'],
    ['FZ-ADM', 'Admin, CCR & lab', 72, 'Smoke'],
    ['FZ-DG', 'DG house & diesel store', 16, 'Heat + flame'],
  ];
  return list.map(([id, name, detectors, kind]) => ({ id, name, detectors, kind }));
}

/* ── Yard & logistics ── */
function yard(pid) {
  const p = byId[pid];
  const tpd = cementTph(p) * 24;
  const bagShare = pid === 'JJP' || pid === 'BYV' ? 0.78 : 0.7;
  const packers = Math.max(2, Math.round((tpd * bagShare) / 2600));
  return {
    dispatchTpd: Math.round(tpd),
    bagShare,
    gates: [
      { id: 'G1', name: 'Gate 1 · materials inbound', kind: 'inbound', lanes: 2, anpr: true },
      { id: 'G2', name: 'Gate 2 · cement dispatch', kind: 'outbound', lanes: 3, anpr: true },
    ],
    weighbridges: [
      { id: 'WB-1', name: 'Weighbridge 1 · inbound', gate: 'G1', capT: 100 },
      { id: 'WB-2', name: 'Weighbridge 2 · dispatch tare', gate: 'G2', capT: 100 },
      { id: 'WB-3', name: 'Weighbridge 3 · dispatch gross', gate: 'G2', capT: 100 },
    ],
    bays: [
      ...Array.from({ length: packers }, (_, i) => ({ id: `PK-${i + 1}`, name: `Packer ${i + 1} · truck loader`, kind: 'bag', tph: 120 })),
      { id: 'BK-1', name: 'Bulk loading 1', kind: 'bulk', tph: 200 },
      ...(tpd > 6000 ? [{ id: 'BK-2', name: 'Bulk loading 2', kind: 'bulk', tph: 200 }] : []),
    ],
    // Inbound materials: daily consumption (t/day) and the design stock in days.
    materials: [
      ...(isInt(pid) ? [
        { id: 'LST', name: 'Limestone (captive mine)', perDay: Math.round(tpd * 0.95 * 1.45), designDays: 4, by: 'Dumper / conveyor' },
        { id: 'COAL', name: 'Coal & petcoke', perDay: Math.round(tpd * 0.95 * 0.13), designDays: 21, by: 'Rail rake / truck' },
        { id: 'LAT', name: 'Laterite & bauxite', perDay: Math.round(tpd * 0.95 * 0.04), designDays: 15, by: 'Truck' },
        { id: 'AFR', name: 'AFR (RDF / biomass)', perDay: Math.round(tpd * 0.012), designDays: 7, by: 'Truck' },
      ] : [
        { id: 'CLK', name: `Clinker (from ${byId[p.clinkerFrom]?.name || 'mother plant'})`, perDay: Math.round(tpd * 0.62), designDays: 10, by: 'Rail rake' },
        { id: 'SLAG', name: pid === 'JJP' ? 'GBFS slag (steel cluster)' : 'Slag', perDay: Math.round(tpd * (pid === 'JJP' ? 0.25 : 0.08)), designDays: 10, by: 'Truck' },
      ]),
      { id: 'GYP', name: 'Gypsum', perDay: Math.round(tpd * 0.045), designDays: 20, by: 'Truck' },
      { id: 'FA', name: 'Fly ash', perDay: Math.round(tpd * (isInt(pid) ? 0.22 : 0.12)), designDays: 6, by: 'Bulker' },
    ],
    silos: (isInt(pid) ? [['CS-1', 'Clinker silo', 60000]] : [['CS-1', 'Clinker storage', 25000]]).concat(
      p.grades.map((g, i) => [`CEM-${i + 1}`, `Cement silo · ${g}`, 8000]),
    ).map(([id, name, capT]) => ({ id, name, capT })),
  };
}

/* ── Security estate ── stylised views only; no video, no face recognition. */
function cameras(pid) {
  const zones = [
    ['GATE', 'Main gate & ANPR', 4], ['WB', 'Weighbridges', 3], ['PKG', 'Packing & truck bays', 4],
    ['PER', 'Perimeter fence', isInt(pid) ? 8 : 5], ['SUB', 'Substation & transformer yard', 2], ['STR', 'Stores & scrap yard', 2],
    ...(isInt(pid) ? [['COAL', 'Coal yard & coal mill', 3], ['KLN', 'Kiln platform & cooler', 2], ['MINE', 'Mine haul road & crusher', 2]] : [['SLAG', 'Slag & clinker yard', 2]]),
  ];
  const out = [];
  zones.forEach(([z, zone, n]) => { for (let i = 1; i <= n; i++) out.push({ id: `CAM-${z}-${i}`, zone, zoneId: z, ai: ['GATE', 'PKG', 'COAL', 'KLN', 'PER', 'WB'].includes(z) }); });
  return out;
}

const AI_RULES = [
  { key: 'ppe', label: 'PPE missing (helmet / vest)', zones: ['PKG', 'COAL', 'KLN', 'WB'] },
  { key: 'intrusion', label: 'Perimeter intrusion', zones: ['PER'] },
  { key: 'smoke', label: 'Smoke / fire signature', zones: ['COAL', 'KLN', 'STR'] },
  { key: 'zone', label: 'Person in vehicle-only zone', zones: ['PKG', 'WB', 'MINE'] },
  { key: 'wrongway', label: 'Truck wrong-way / overstay', zones: ['GATE', 'PKG', 'WB'] },
];

/* ── Digital-twin layout ─────────────────────────────────────────────────
   Plan coordinates in metres (x east, z south); the twin draws simple
   procedural shapes. `area` is the facility/yard/security area the zone opens. */
function twinZones(pid) {
  const int = isInt(pid);
  const z = [
    ...(int ? [
      { id: 'crusher', name: 'Crusher & limestone stockpile', kind: 'stockpile', x: -230, z: -120, w: 90, d: 60, h: 14, route: '/yard', domain: 'yard' },
      { id: 'rawmill', name: 'Raw mill (VRM)', kind: 'mill', x: -110, z: -110, w: 36, d: 30, h: 38, route: '/efficiency', domain: 'process' },
      { id: 'cfsilo', name: 'CF silo', kind: 'silo', x: -60, z: -120, w: 22, d: 22, h: 58, route: '/genealogy', domain: 'quality' },
      { id: 'preheater', name: 'Preheater tower', kind: 'tower', x: -10, z: -110, w: 24, d: 24, h: 96, route: '/field', domain: 'process' },
      { id: 'kiln', name: 'Rotary kiln', kind: 'kiln', x: 50, z: -95, w: 90, d: 10, h: 10, route: '/field', domain: 'process' },
      { id: 'cooler', name: 'Clinker cooler', kind: 'box', x: 115, z: -95, w: 30, d: 18, h: 16, route: '/field', domain: 'process' },
      { id: 'coalmill', name: 'Coal mill & fine-coal bin', kind: 'mill', x: 0, z: -40, w: 24, d: 20, h: 30, route: '/utilities/fire', domain: 'safety' },
      { id: 'clksilo', name: 'Clinker silo', kind: 'silo', x: 160, z: -110, w: 32, d: 32, h: 44, route: '/yard', domain: 'yard' },
    ] : [
      { id: 'clkyard', name: 'Clinker & slag yard', kind: 'stockpile', x: -150, z: -110, w: 110, d: 60, h: 12, route: '/yard', domain: 'yard' },
      { id: 'clksilo', name: 'Clinker storage', kind: 'silo', x: -40, z: -110, w: 30, d: 30, h: 40, route: '/yard', domain: 'yard' },
    ]),
    { id: 'cementmill', name: 'Cement mills', kind: 'mill', x: 60, z: -20, w: 50, d: 26, h: 32, route: '/efficiency', domain: 'process' },
    { id: 'cementsilo', name: 'Cement silos', kind: 'silo', x: 130, z: -20, w: 26, d: 26, h: 50, route: '/yard', domain: 'yard' },
    { id: 'packing', name: 'Packing plant & truck bays', kind: 'box', x: 190, z: 30, w: 60, d: 34, h: 22, route: '/yard', domain: 'yard' },
    { id: 'substation', name: 'Substation & transformer yard', kind: 'yardbox', x: -170, z: 40, w: 50, d: 36, h: 8, route: '/utilities/power', domain: 'utilities' },
    { id: 'utility', name: 'Utility block (compressors, cooling towers)', kind: 'box', x: -90, z: 40, w: 54, d: 30, h: 12, route: '/utilities/air', domain: 'utilities' },
    { id: 'energy', name: byId[pid].power.cppMw ? 'CPP & WHRS' : 'Solar & WHRS', kind: 'box', x: -20, z: 60, w: 50, d: 30, h: 26, route: '/energy', domain: 'energy' },
    { id: 'ccr', name: 'CCR & quality lab', kind: 'building', x: 40, z: 70, w: 40, d: 26, h: 14, route: '/utilities/hvac', domain: 'facility' },
    { id: 'admin', name: 'Admin block', kind: 'building', x: 100, z: 110, w: 50, d: 24, h: 12, route: '/utilities/hvac', domain: 'facility' },
    { id: 'water', name: 'Water, ETP & STP', kind: 'pond', x: -120, z: 120, w: 60, d: 36, h: 3, route: '/utilities/water', domain: 'utilities' },
    { id: 'gate', name: 'Main gate & weighbridges', kind: 'gate', x: 200, z: 140, w: 46, d: 22, h: 8, route: '/yard', domain: 'yard' },
    { id: 'firestation', name: 'Fire station & pump house', kind: 'building', x: -40, z: 130, w: 30, d: 20, h: 9, route: '/utilities/fire', domain: 'safety' },
  ];
  return z;
}

const PLANT_SITE = Object.fromEntries(PLANTS.map((p) => [p.id, {
  buildings: buildings(p.id), compressors: compressors(p.id), coolingTowers: coolingTowers(p.id), dgSets: dgSets(p.id),
  stacks: stacks(p.id), fireZones: fireZones(p.id), yard: yard(p.id), cameras: cameras(p.id), twin: twinZones(p.id),
}]));

/* ── Nominal operating points (KPI baselines) ─────────────────────────── */
function nominal(pid) {
  const s = PLANT_SITE[pid];
  const p = byId[pid];
  const int = isInt(pid);
    return {
    zonesInBand: 96 + v(pid, 'zib', 1.5), labTemp: 22.1 + v(pid, 'lt', 0.2), labRh: 45 + v(pid, 'rh', 4), ccrTemp: 23.2 + v(pid, 'ct', 0.3), mccTemp: 29.4 + v(pid, 'mt', 0.8),
    hvacKw: s.buildings.reduce((a, b) => a + b.tr, 0) * 1.05 * (0.62 + v(pid, 'hk', 0.04)), chillerCop: 4.6 + v(pid, 'cop', 0.25),
    airP: 6.45 + v(pid, 'ap', 0.05), airSpec: 0.128 + v(pid, 'as', 0.008), airLeak: 18 + v(pid, 'al', 4), airKw: s.compressors.filter((c) => !c.standby).reduce((a, c) => a + c.ratedKw, 0) * 0.74,
    ctApproach: 4.2 + v(pid, 'ca', 0.5), cwSupply: 31.5 + v(pid, 'cs', 0.8), cwCoc: 4.6 + v(pid, 'coc', 0.4), cwPumpKw: s.coolingTowers.filter((c) => c.online).reduce((a, c) => a + c.flowM3h, 0) * 0.075,
    dgReady: 100, dgFuel: 82 + v(pid, 'df', 6), voltUnbal: 0.9 + v(pid, 'vu', 0.2), upsMin: 38 + v(pid, 'ups', 6),
    waterUse: (int ? 0.18 : 0.06) + v(pid, 'wu', 0.015), stpBod: 14 + v(pid, 'bod', 3), reuse: 92 + v(pid, 'ru', 3), stackPm: (int ? 17 : 13) + v(pid, 'pm', 3), nox: int ? 520 + v(pid, 'nox', 60) : null,
    hydrantP: 7.2 + v(pid, 'hp', 0.2), detHealth: 99.2 + v(pid, 'dh', 0.4), impairments: 1, hotWork: Math.round((int ? 6 : 3) + v(pid, 'hw', 1.5)),
    // Little's law: trucks on site ≈ arrivals per minute × minutes on site (+ inbound material trucks).
    trucksIn: Math.round((s.yard.dispatchTpd / 32) * ((int ? 96 : 84) / 1440) * 1.15 + (int ? 12 : 5)), tat: (int ? 96 : 84) + v(pid, 'tat', 8), queue: Math.round(4 + v(pid, 'q', 2)), wbUtil: 64 + v(pid, 'wbu', 6),
    dispatchT: s.yard.dispatchTpd, detention: 0.9 + v(pid, 'det', 0.3), coverMin: int ? 9.5 + v(pid, 'cov', 1.5) : 6.5 + v(pid, 'cov', 1),
    camOnline: 98.6 + v(pid, 'co', 0.8), aiEvents: Math.round(int ? 34 + v(pid, 'ae', 6) : 18 + v(pid, 'ae', 4)), ppe: 95.5 + v(pid, 'ppe', 1.5), intrusions: 0, patrol: 96 + v(pid, 'pt', 2.5),
    assetHealth: 93 + v(pid, 'ah', 2.5), openWo: Math.round((int ? 46 : 22) + v(pid, 'wo', 6)), ltiFree: Math.round(180 + hrand(`${pid}lti`) * 420),
    power: p.power,
  };
}

module.exports = { PLANT_SITE, nominal, AI_RULES, ESTIMATED, isInt };
