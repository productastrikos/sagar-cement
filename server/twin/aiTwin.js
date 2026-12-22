// AI layer of the digital twin: which S!aP model runs in which zone, the
// process story of an integrated plant vs a grinding unit, and the material
// flow drawn between zones. Model names match the engines named on the
// advisory cards and KPI drawers, so the twin, the advisory page and S!a all
// tell the same story. Outputs are read live from KPI cards (kpi) where one
// exists; `out` is the fallback text when the KPI does not apply.

/* type: Predict (forecasts a number ahead of time) · Optimise (recommends a set
   point) · Detect (anomaly / drift) · Vision (camera AI at the edge) · GenAI (S!a). */
const AI_MODELS = {
  crusher: [
    { name: 'Cross-belt raw-mix optimiser', type: 'Optimise', kpi: 'q.lsfSigma', what: 'Reads the PGNAA cross-belt analyser every minute and re-proportions limestone, laterite and additives so the raw mix lands on the LSF target before it reaches the mill.' },
    { name: 'Conveyor & crusher vision', type: 'Vision', out: 'Belt tear, boulder and spillage watch', what: 'Edge cameras flag oversize boulders, belt misalignment and spillage at transfer points.' },
  ],
  rawmill: [
    { name: 'VRM vibration & drying predictor', type: 'Predict', kpi: 'e.clinkerPower', what: 'Learns the link between feed moisture, hot-gas flow and mill vibration; warns 20–30 min before a vibration trip.' },
  ],
  cfsilo: [
    { name: 'Homogenisation tracker', type: 'Detect', kpi: 'q.hFactor', what: 'Tracks blending efficiency of the CF silo so a raw-mix swing is caught before it reaches the kiln (≈4–6 h lag).' },
  ],
  preheater: [
    { name: 'Cyclone blockage early warning', type: 'Predict', kpi: 'p.falseAir', what: 'Watches cyclone draft and temperature patterns; predicts blockages and false-air ingress hours ahead.' },
  ],
  kiln: [
    { name: 'Free-lime soft sensor', type: 'Predict', kpi: 'q.fcaoInSpec', what: 'Estimates clinker free lime every minute from 40+ kiln signals — the lab result arrives only every 1–2 h.' },
    { name: 'Red-river & shell hotspot risk', type: 'Predict', kpi: 'p.redRiver', what: 'Combines shell-scanner thermography and burning-zone conditions to forecast coating loss and red-river risk.' },
    { name: 'Fuel & TSR optimiser', type: 'Optimise', kpi: 'e.shc', what: 'Recommends burner fuel split and alternative-fuel substitution that keeps heat consumption and free lime in band.' },
  ],
  cooler: [
    { name: 'Cooler recovery optimiser', type: 'Optimise', kpi: 'p.coolerEff', what: 'Tunes grate speed and fan air to maximise secondary-air temperature and WHRS steam.' },
  ],
  coalmill: [
    { name: 'Coal mill CO / fire early warning', type: 'Detect', kpi: 'p.coalCo', what: 'Detects CO rise in the fine-coal bin and mill outlet — the earliest sign of smouldering.' },
  ],
  clksilo: [
    { name: 'Stock-cover forecaster', type: 'Predict', kpi: 'y.cover', what: 'Projects clinker and cement stock cover against the dispatch plan.' },
  ],
  clkyard: [
    { name: 'Slag & clinker vision grading', type: 'Vision', kpi: 'y.cover', what: 'Grades each slag / fly-ash rake for moisture and glass content from camera images before it is unloaded.' },
  ],
  cementmill: [
    { name: '28-day strength forecaster', type: 'Predict', kpi: 'q.p28Risk', what: 'Predicts the 28-day compressive strength of each batch on day 1 — 27 days before the cube test.' },
    { name: 'ToD mill scheduler', type: 'Optimise', kpi: 'ds.savings', what: 'Moves grinding load out of peak-tariff hours while keeping silos above minimum cover.' },
    { name: 'Mill bearing & gearbox health', type: 'Predict', kpi: 'm.assetHealth', what: 'Vibration and temperature signatures give a remaining-useful-life estimate for main-drive bearings.' },
  ],
  cementsilo: [
    { name: 'Strength giveaway optimiser', type: 'Optimise', kpi: 'q.giveaway', what: 'Finds how much clinker can safely be replaced by fly ash or slag while staying above the BIS minimum.' },
  ],
  packing: [
    { name: 'Packer vision', type: 'Vision', kpi: 'x.ppe', what: 'Counts bags, spots burst bags and checks PPE in the truck bays.' },
  ],
  substation: [
    { name: '15-min maximum-demand forecaster', type: 'Predict', kpi: 'pw.md', what: 'Forecasts the billing-window demand and ranks which loads to shed before a penalty.' },
    { name: 'Power-quality advisor', type: 'Detect', kpi: 'pw.pf', what: 'Watches power factor and harmonics; recommends capacitor-bank steps.' },
  ],
  utility: [
    { name: 'Compressed-air leak detector', type: 'Detect', kpi: 'u.airLeak', what: 'Spots leak load from compressor duty cycles when production is steady.' },
    { name: 'Cooling-tower optimiser', type: 'Optimise', kpi: 'u.ctApproach', what: 'Sets fan staging to hold approach temperature at the lowest power.' },
  ],
  energy: [
    { name: 'Renewable & CPP dispatch optimiser', type: 'Optimise', kpi: 'e.green', what: 'Blends grid, captive, WHRS, solar and hydro each 15 minutes against the state ToD tariff.' },
  ],
  ccr: [
    { name: 'S!a operator copilot', type: 'GenAI', out: 'Answers in plain language from live plant data', what: 'Operators and managers ask questions in English or by voice; S!a answers from the live model and opens the right screen.' },
    { name: 'Lab XRF drift detector', type: 'Detect', kpi: 'l.crmDrift', what: 'Compares lab XRF with the cross-belt analyser and certified references to catch calibration drift.' },
  ],
  admin: [
    { name: 'BMS HVAC optimiser', type: 'Optimise', kpi: 'b.hvacKw', what: 'Adjusts chilled-water and AHU set points by occupancy and weather, protecting the lab and MCC rooms first.' },
  ],
  water: [
    { name: 'Stack emission forecaster', type: 'Predict', kpi: 'u.stackPm', what: 'Forecasts dust and NOx against the consent limits from bag-filter ΔP and kiln conditions.' },
  ],
  gate: [
    { name: 'ANPR & turnaround predictor', type: 'Vision', kpi: 'y.tat', what: 'Reads number plates at the gate and predicts each truck’s turnaround to prevent queues and detention.' },
  ],
  firestation: [
    { name: 'Fire-system impairment watch', type: 'Detect', kpi: 's.hydrantP', what: 'Watches ring-main pressure, jockey-pump starts and detector health around the clock.' },
  ],
};

/* The process story, in walk order. */
const STAGES_INT = [
  { zone: 'crusher', title: 'Quarry & crusher', text: 'Limestone from Sagar’s captive mines is crushed and stacked; a cross-belt analyser reads its chemistry on the belt.' },
  { zone: 'rawmill', title: 'Raw mill', text: 'Limestone and correctives (laterite, iron ore) are dried and ground to raw meal in a vertical roller mill.' },
  { zone: 'cfsilo', title: 'Blending silo', text: 'Raw meal is homogenised in the CF silo so the kiln sees a steady chemistry.' },
  { zone: 'preheater', title: 'Preheater & calciner', text: 'Meal falls through 5–6 cyclone stages against hot kiln gas; most of the limestone calcines here.' },
  { zone: 'kiln', title: 'Rotary kiln', text: 'At about 1,450 °C the meal fuses into clinker — the heart of the plant and its largest fuel cost.' },
  { zone: 'cooler', title: 'Clinker cooler', text: 'Clinker is quenched with air; the hot air returns to the kiln and to the waste-heat recovery boilers.' },
  { zone: 'clksilo', title: 'Clinker silo', text: 'Clinker is stored, used here or railed to Sagar’s grinding units.' },
  { zone: 'cementmill', title: 'Cement mill', text: 'Clinker is ground with gypsum — and fly ash for PPC — into OPC 53/43 or PPC.' },
  { zone: 'cementsilo', title: 'Cement silos', text: 'Each grade is stored and released only when its quality is confirmed.' },
  { zone: 'packing', title: 'Packing & dispatch', text: 'Rotary packers fill 50 kg bags onto trucks; bulk tankers load at the bulk station.' },
  { zone: 'substation', title: 'Power & utilities', text: 'Grid, captive power, WHRS and solar feed the plant; compressed air, cooling water and HVAC keep it running.' },
  { zone: 'ccr', title: 'Control room & lab', text: 'The CCR runs the DCS; the lab tests samples hourly — where S!aP brings all the data together.' },
];
const STAGES_GU = [
  { zone: 'gate', title: 'Inbound materials', text: 'Clinker arrives from Sagar’s integrated plants; slag comes from nearby steel plants and fly ash from power stations.' },
  { zone: 'clkyard', title: 'Clinker & slag yard', text: 'Materials are stacked and graded — wet or low-glass slag hurts strength and mill output.' },
  { zone: 'clksilo', title: 'Clinker storage', text: 'Clinker is held in silos ready for the mills.' },
  { zone: 'cementmill', title: 'Cement mill', text: 'Clinker, gypsum and slag or fly ash are ground into PSC, PPC and composite cement.' },
  { zone: 'cementsilo', title: 'Cement silos', text: 'Each grade is stored and released only when its quality is confirmed.' },
  { zone: 'packing', title: 'Packing & dispatch', text: 'Bags and bulk tankers leave for markets in the region.' },
  { zone: 'substation', title: 'Power & utilities', text: 'A grinding unit is mostly electricity — tariff timing decides much of its cost.' },
  { zone: 'ccr', title: 'Control room & lab', text: 'Mill control and the quality lab — where S!aP brings the data together.' },
];

/* Material flow between zones (from, to, material, share of nominal flow). */
const FLOW_INT = [
  ['crusher', 'rawmill', 'Limestone'], ['rawmill', 'cfsilo', 'Raw meal'], ['cfsilo', 'preheater', 'Kiln feed'], ['preheater', 'kiln', 'Hot meal'],
  ['coalmill', 'kiln', 'Fine coal'], ['kiln', 'cooler', 'Clinker'], ['cooler', 'clksilo', 'Clinker'], ['clksilo', 'cementmill', 'Clinker'],
  ['cementmill', 'cementsilo', 'Cement'], ['cementsilo', 'packing', 'Cement'], ['packing', 'gate', 'Trucks'],
];
const FLOW_GU = [
  ['gate', 'clkyard', 'Clinker, slag, fly ash'], ['clkyard', 'clksilo', 'Clinker'], ['clksilo', 'cementmill', 'Clinker'],
  ['cementmill', 'cementsilo', 'Cement'], ['cementsilo', 'packing', 'Cement'], ['packing', 'gate', 'Trucks'],
];

module.exports = { AI_MODELS, STAGES_INT, STAGES_GU, FLOW_INT, FLOW_GU };
