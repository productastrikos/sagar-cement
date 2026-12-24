// Causal chains for the twin's "Why?" view. Each chain restates a scenario's own
// cause and evidence (sim/scenarios.js) as steps located on the plant, in the
// order they happen, with the lag to the next step. `known` marks what is
// measured and what a model infers. Lags are the typical residence times from
// the research brief (docs/): raw mill 3–8 min, CF silo 4–6 h, kiln 20–40 min,
// cooler 20–40 min; the 28-day result arrives with the cube test.

const S = (zone, text, lag = '', known = 'measured') => ({ zone, text, lag, known });
const CHAINS = {
  S1: [S('ccr', 'Worn puck-mill media leave XRF pellets coarse; CaO reads 0.45% low', '≈ 1 h'), S('rawmill', 'Raw-mix controller over-corrects and adds limestone', '≈ 10 min'), S('cfsilo', 'Over-limed meal passes through the blending silo', '4–6 h'), S('kiln', 'Lime does not fully combine; free lime climbs above 1.5%', '30 min'), S('cooler', 'Under-burnt clinker leaves the cooler', '2–3 days', 'inferred'), S('cementmill', 'It is ground into OPC 53', '28 days', 'inferred'), S('cementsilo', '28-day strength forecast falls near the BIS minimum', '', 'inferred')],
  S2: [S('utility', 'Air dryer fault sends wet air to the silo', 'hours', 'inferred'), S('cfsilo', 'Aeration pads clog in sectors 2 and 5; blending collapses', '1 h'), S('preheater', 'Kiln feed LSF swings', '1 min'), S('kiln', 'Burning zone hunts; free lime spreads', '30 min'), S('clksilo', 'Uneven clinker reaches stock', '', 'inferred')],
  S3: [S('ccr', 'Calorimeter exports a preliminary value; fuel looks 380 kcal/kg better than it is', '≈ 2 h'), S('coalmill', 'High-sulphur petcoke rake goes into the blend', '1 h'), S('kiln', 'Low heat input; sulphur cycle builds', '2–4 h'), S('preheater', 'Sticky meal narrows the bottom cyclone cone', '', 'inferred')],
  S4: [S('kiln', 'Fine clinker segregates to one side of the kiln outlet', 'minutes', 'inferred'), S('cooler', 'Fluidised hot “red river” on the fine side', '5–10 min'), S('kiln', 'Secondary air drops 50–80 °C; more fuel needed', '30 min'), S('cementmill', 'Slow-cooled clinker is weaker and harder to grind', '28 days', 'inferred'), S('cementsilo', '28-day strength about 3 MPa lower', '', 'inferred')],
  S5: [S('clksilo', '118 °C clinker is drawn to the mill', '15 min'), S('cementmill', 'Blocked spray nozzle; mill exit passes 120 °C', '15 min'), S('cementsilo', 'Gypsum dehydrates; false-set risk in the silo', '1–2 days', 'inferred'), S('packing', 'Customer sees early stiffening', '', 'inferred')],
  S6: [S('gate', 'Wet, low-glass slag rake arrives', 'hours'), S('clkyard', 'Rake is stacked with good slag', '1–2 days'), S('cementmill', 'Mill output drops; strength potential falls', '28 days'), S('cementsilo', 'PSC strength is at risk', '', 'inferred')],
  S7: [S('ccr', 'Server patch stops the data feed silently', 'minutes'), S('kiln', 'Soft sensor inputs go stale; the model pauses itself', '1 h'), S('cementmill', 'Operators fall back to hourly lab results', '', 'inferred')],
  E1: [S('cementmill', 'Mills ramp up together in the peak slot', '5 min'), S('substation', '15-minute demand heads over contract demand', '')],
  F1: [S('ccr', 'Lab air conditioning trips; XRF room leaves 22 °C', '1–2 h'), S('rawmill', 'Drifting chemistry reaches the raw-mix controller', '4–6 h', 'inferred'), S('kiln', 'Free lime follows', '', 'inferred')],
  F2: [S('admin', 'Drive-room cooling is lost', '30 min', 'inferred'), S('cementmill', 'Drives derate to protect themselves; output falls', 'hours'), S('cementsilo', 'Silo cover shrinks before the evening dispatch', '', 'inferred')],
  F3: [S('utility', 'Compressed-air header sags', 'minutes'), S('packing', 'Bag filters pulse weakly', '1–4 h'), S('water', 'Stack dust rises toward 30 mg/Nm³', '', 'inferred')],
  F4: [S('utility', 'Cooling tower fouls; approach widens', 'hours'), S('cementmill', 'Gearbox and lube oil run hotter', 'days', 'inferred')],
  F5: [S('substation', 'Grid dip while the standby generator fails its test', 'seconds'), S('kiln', 'Emergency kiln drive and cooler fans are exposed', '', 'inferred')],
  F6: [S('gate', 'Weighbridge 3 is down during a dispatch surge', '30 min'), S('packing', 'Trucks queue; bays wait', '2 h'), S('cementsilo', 'Silos fill and the mill has to slow', '', 'inferred')],
  F7: [S('gate', 'Perimeter cameras go offline', 'minutes'), S('admin', 'Movement at the scrap yard without cover', '')],
  F8: [S('coalmill', 'Detector loop in fault at the coal mill', 'minutes'), S('firestation', 'Hydrant ring main below 7 bar', ''), S('kiln', 'A coal fire would stop the kiln', '', 'inferred')],
};
const PM_TEXT = (a) => [S(a.zone, 'Vibration and bearing temperature are rising together', 'days'), S(a.zone, `Likely failure window: ${a.daysLow}–${a.daysHigh} days`, '', 'inferred')];

function chainFor(adv, zones, asset) {
  const ids = new Set(zones);
  const c = CHAINS[adv.key] || (adv.key === 'PM' && asset ? PM_TEXT(asset) : null);
  return c ? c.filter((x) => ids.has(x.zone)) : [];
}

/* Residence time of each material hop, minutes (typical mid-points; stock cover is read live). */
const LAG = {
  'crusher>rawmill': 1440, 'rawmill>cfsilo': 8, 'cfsilo>preheater': 300, 'preheater>kiln': 1, 'coalmill>kiln': 60, 'kiln>cooler': 30, 'cooler>clksilo': 30,
  'cementmill>cementsilo': 15, 'cementsilo>packing': 2160, 'packing>gate': 30, 'gate>clkyard': 60, 'clkyard>clksilo': 1440,
};
const lagMin = (from, to, clinkerDays) => (to === 'cementmill' ? Math.round(clinkerDays * 1440) : LAG[`${from}>${to}`] ?? 30);

module.exports = { chainFor, lagMin, CHAINS };
