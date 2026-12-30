// The twin's what-if engine: a small cement process model.
//
// It starts from the plant as it runs now (server/twin/whatif.js) and works out
// how each result moves when a lever is changed or a disturbance arrives. With
// nothing changed it returns the live values. Each lever acts after its real
// transport delay (a raw-mix change has to pass the blending silo first).
//
// The coefficients are typical published plant relations, listed in COEF with
// their basis and shown to the user on the page. "Assumed" marks the ones with
// no published size. They are not fitted to Sagar's data; a pilot would
// calibrate them. Nothing here writes to a control system.
import { clamp, rng, gaussOf } from './signals';

/* ── Coefficients: [value, what it means] ───────────────────────────────── */
export const COEF = {
  faShc: [5, 'kcal/kg of heat for each 1 point of false air, averaged over the tower. Published range 3–7; a bottom-stage leak costs about 5 times a top one (CII)'],
  coolShc: [3.6, 'kcal/kg saved for each 1 point of cooler recovery (CII cooler losses give 2–4)'],
  tsrShc: [2.4, 'kcal/kg more heat for each 1 point of alternative fuel (Indian plants, CII 2025: about 1 for dry fuel, 3.4 for wet)'],
  o2Shc: [6, 'kcal/kg for each 1 point of extra inlet O₂ (CII 4–5, suppliers 5–8)'],
  bztShc: [0.4, 'kcal/kg for each 1 °C of burning-zone temperature (about 0.5 t/h of coal for 26 °C)'],
  lsfShc: [1.6, 'kcal/kg for each 1 point of LSF (assumed)'],
  shellLoss: [30, 'kcal/kg fixed shell and radiation loss, spread over the output'],
  moistShc: [1, 'kcal/kg for each 1 point of raw-material moisture, dried with waste gas (water left in the kiln feed costs 10–14)'],
  moistWhr: [2.5, '% of waste-heat power lost for each 1 point of raw-material moisture, because drying takes the hot gas (2–4 MW in a hard monsoon)'],
  coatShc: [0.6, 'kcal/kg for each 1 °C of hot shell (a coating loss costs 10–30 kcal/kg)'],
  lsfF: [0.33, '% free lime for each 1 point of LSF (Christensen burnability rule)'],
  bztF: [0.012, 'share of free lime burnt off for each 1 °C of burning-zone temperature (1.20% falls to 0.85% for 26 °C)'],
  feedF: [0.03, '% free lime for each 1% of extra feed, from the shorter burning time (assumed)'],
  tsrF: [0.03, '% free lime for each point of alternative fuel above a 5-point rise (assumed)'],
  lsfC: [2, 'points of alite (C₃S) for each 1 point of LSF at the same free lime'],
  bogue: [4.07, 'points of alite lost for each 1% of free lime (Bogue)'],
  c3sS: [0.4, 'MPa at 28 days for each 1 point of alite (1 point of LSF moves strength about 1.5%, Alsop)'],
  coolS: [0.5, 'MPa for each 1 point of cooler recovery, from the faster quench (assumed)'],
  blS: [0.07, 'MPa at 28 days for each 1 m²/kg of Blaine (mortar tests 0.06–0.07)'],
  scmS: [1, 'multiplier on the grade’s own strength loss per point of slag or fly ash'],
  blE: [0.25, 'kWh/t for each 1 m²/kg of Blaine (suppliers 0.18–0.30)'],
  moistE: [0.6, 'kWh/t for each 1 point of slag moisture (assumed)'],
  scmE: [0.15, 'kWh/t more for each 1 point of slag, which is harder than clinker (CII: slag cement 31.1, OPC 22.3)'],
  ashE: [0.12, 'kWh/t less for each 1 point of fly ash, which is already fine (CII: PPC 18.8, OPC 22.3)'],
  blRate: [0.3, '% mill output lost for each 1 m²/kg of Blaine (Bond’s law)'],
  moistRate: [1.6, '% mill output lost for each 1 point of slag moisture (very wet rakes need 15–20% less feed)'],
  glassS: [0.45, 'MPa for each 1 point of slag glass content (assumed; IS 12089 asks for 85% or more)'],
  bztN: [0.0085, 'NOx growth for each 1 °C (exponential)'],
  o2N: [0.22, 'NOx share for each 1 point of O₂'],
  tsrN: [0.006, 'NOx share cut for each 1 point of alternative fuel (7 to 15% gives 0 to 15% less)'],
  sB: [1.6, 'log-odds of a cyclone blockage for each 1 point of sulphur in the fuel blend (assumed)'],
  tsrB: [0.09, 'log-odds of a blockage for each point of alternative fuel above a 4-point rise, from its chlorine (assumed)'],
  o2B: [1.2, 'log-odds of a blockage removed for each 1 point of O₂ (assumed)'],
  bztShell: [0.18, '°C of shell for each 1 °C of burning-zone temperature (heat flow gives 0.14 with coating, 0.26 without)'],
  faFan: [0.012, 'extra gas volume for each 1 point of false air'],
  o2Fan: [0.05, 'extra gas volume for each 1 point of O₂'],
  tsrFan: [0.001, 'extra gas volume for each 1 point of alternative fuel, on top of its extra heat (8 points add 3–6% fan power)'],
  stopC: [1, 'multiplier on the estimated cost of a breakdown, a blockage or a planned stop'],
  // Failure chains. Each of these is zero until a limit is passed, so in normal running nothing here moves a result.
  o2Short: [0.21, 'points of inlet O₂ lost for each 1% of gas the ID fan cannot draw (air is 21% oxygen)'],
  coO2: [0.4, '% CO at the kiln inlet for each 1 point of O₂ below 1% (assumed)'],
  coShc: [42, 'kcal/kg lost for each 1% of CO, which leaves unburnt in about 1.4 Nm³ of gas per kg of clinker'],
  so3Fuel: [0.28, '% SO₃ into the kiln for each 1 point of sulphur in the fuel (0.11 kg of fuel per kg of clinker, 2.5 kg of SO₃ per kg of sulphur)'],
  evap: [0.15, 'more of the sulphur boiled off again in the kiln for each 1 point of inlet O₂ below 1.5%, as a share, on top of the usual 0.6 (assumed)'],
  evapT: [0.002, 'more of the sulphur boiled off again for each 1 °C of burning-zone temperature, as a share (assumed)'],
  bldG: [0.0018, 'share of the riser closed by build-up each hour, for each 1 point of hot-meal SO₃ above 4% (assumed, set so that it shows after about 60 hours)'],
  bldFan: [0.1, 'share of the tower’s pressure drop that sits where the build-up grows (assumed)'],
  bldB: [12, 'log-odds of a blockage for the whole riser closed: 1.2 for each 10% (assumed)'],
  dust: [0.5, 'points of clinker dust, under 1 mm, for each 1 °C the burning zone falls under 1400 °C (assumed)'],
  dustCool: [0.3, 'points of cooler recovery lost for each 1 point of extra dust above 7 (assumed; a red river costs about 3 points)'],
};
export const K0 = Object.fromEntries(Object.entries(COEF).map(([k, v]) => [k, v[0]]));

/** Where the chains start: fan load %, inlet O₂ %, hot-meal SO₃ %, burning zone °C, share of the riser closed when the bottom cyclone blocks (assumed). */
export const EDGE = { fan: 100, o2: 1, so3: 4, bzt: 1400, riser: 0.35 };
const SO3 = { usual: 0.9, evap: 0.6 }; // % SO₃ fed to the kiln, and the share that boils off again: together 2.25% in the hot meal (assumed; the lab's own figure should replace it)
const BLOCK_H = 16; // hours one blockage stops the kiln
const CO2 = { fuel: 96, grid: 0.727, afrBio: 0.5, perClk: 850 }; // kg/GJ, kg/kWh (fixed by India's carbon scheme, CCTS), biogenic share of AFR, kg per t clinker
const MJ = 4.1868 / 1000; // kcal/kg → GJ/t

/* ── Levers and disturbances ──────────────────────────────────────────────
   Values are changes from now. kind 'pct' is a % of the live value; 'add' is
   added to it; 'sw' is a switch. lag/tau in hours: dead time, then settling. */
const pts = (v) => `${Math.abs(v)} point${Math.abs(v) === 1 ? '' : 's'}`;
const L = (o) => ({ kind: 'add', dp: 0, step: 1, lag: 0, tau: 0.3, ...o });
export const LEVERS = [
  L({ id: 'fix', only: (B) => !!FIX[B.incident], group: 'Root cause', label: (B) => FIX[B.incident].label, unit: '% done', min: 0, max: 100, step: 25, lag: (B) => FIX[B.incident].lag, tau: 2.5, zone: (B) => FIX[B.incident].zone, role: (B) => FIX[B.incident].role, how: (v, B) => FIX[B.incident].how, watch: 'The signal that raised the advisory', abort: 'No improvement after two check samples' }),
  L({ id: 'feed', int: 1, group: 'Kiln', label: 'Kiln feed', unit: 't/h', kind: 'pct', base: (B) => B.feed, min: -15, max: 8, lag: 0.4, tau: 0.5, zone: 'kiln', role: 'Kiln operator', how: (v) => `${v > 0 ? 'Raise' : 'Cut'} kiln feed by ${Math.abs(v)}%, ${v > 0 ? '1% every 30 minutes' : 'in two steps'}`, watch: 'Drive torque, inlet O₂ and CO', abort: 'Inlet CO above 0.2% for 10 minutes' }),
  L({ id: 'bzt', int: 1, group: 'Kiln', label: 'Burning-zone temperature', unit: '°C', base: (B) => B.bzt, min: (B) => -Math.min(40, Math.max(0, Math.floor((B.bzt - 1400) / 2) * 2)) || 0, max: 40, step: 2, lag: 0.4, tau: 0.3, zone: 'kiln', role: 'Kiln operator', how: (v) => `${v > 0 ? 'Add' : 'Trim'} main-burner fuel for ${v > 0 ? '+' : '−'}${Math.abs(v)} °C in the burning zone`, watch: 'Shell scanner, NOx', abort: 'Shell zone 20 °C above baseline' }),
  L({ id: 'o2', int: 1, group: 'Kiln', label: 'Kiln inlet O₂', unit: '%', dp: 1, base: (B) => B.o2, min: -0.8, max: 1.5, step: 0.1, tau: 0.2, zone: 'preheater', role: 'Kiln operator', how: (v) => `Move the ID fan for ${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1)} points of inlet O₂, 0.3 at a time`, watch: 'Inlet CO, ID-fan load', abort: 'Fan load above 95%' }),
  L({ id: 'lsf', int: 1, group: 'Raw mix', label: 'Raw-mix LSF target', unit: 'points', dp: 1, base: () => 95.5, min: -3, max: 3, step: 0.5, lag: 5, tau: 4, zone: 'rawmill', role: 'Quality head', how: (v) => `Set the raw-mix LSF target ${v > 0 ? 'up' : 'down'} ${pts(v)}`, watch: 'Kiln-feed XRF; the kiln sees it after about 5 hours', abort: 'Kiln-feed LSF outside 93–98' }),
  L({ id: 'tsr', int: 1, group: 'Fuel', label: 'Alternative fuel (TSR)', unit: '%', dp: 1, base: (B) => B.tsr, min: 0, max: 15, step: 1, lag: 0.3, tau: 120, zone: 'preheater', role: 'Process engineer', how: (v) => `Raise alternative fuel by ${pts(v)} at the calciner, 2 points at a time, holding 2 days at each step`, watch: 'Calciner CO, free lime, hot-meal chlorine, bottom-cyclone draft', abort: 'CO above 0.2% for 10 minutes, or hot-meal chlorine above 2%' }),
  L({ id: 'pet', int: 1, group: 'Fuel', label: 'Petcoke in the fuel blend', unit: '%', base: () => 45, min: -30, max: 30, step: 5, lag: 3, tau: 12, zone: 'coalmill', role: 'Process engineer', how: (v) => `${v > 0 ? 'Raise' : 'Cut'} petcoke by ${pts(v)} in the coal-mill blend${Math.abs(v) > 10 ? ', 10 at a time' : ''}`, watch: 'Hot-meal SO₃ every 6 hours, cone draft, kiln torque', abort: 'Hot-meal SO₃ above 4%, or a cone draft falling towards zero' }),
  L({ id: 'fa', int: 1, group: 'Heat', label: 'False air', unit: '%', dp: 1, base: (B) => B.falseAir, min: -3, max: 0, step: 0.5, lag: 8, tau: 8, zone: 'preheater', role: 'Mechanical maintenance', how: (v) => `Seal preheater doors, joints and flap valves from the bottom stage up, to cut false air by ${pts(v)}`, watch: 'O₂ rise across each stage', abort: 'Never open doors with the kiln on feed' }),
  L({ id: 'cool', int: 1, group: 'Heat', label: 'Cooler heat recovery', unit: '%', dp: 1, base: (B) => B.cooler, min: -4, max: 4, step: 0.5, lag: 0.1, tau: 0.5, zone: 'cooler', role: 'Kiln operator', how: (v) => `${v > 0 ? 'Slow the grate for a deeper bed' : 'Speed the grate up'} (${v > 0 ? '+' : '−'}${pts(v)} of recovery)`, watch: 'Under-grate pressure, clinker exit temperature', abort: 'Clinker exit above 130 °C' }),
  L({ id: 'mill', group: 'Grinding', label: 'Cement mill rate', unit: 't/day', kind: 'pct', base: (B) => B.cementTpd, min: -25, max: 15, lag: 0, tau: 0.2, zone: 'cementmill', role: 'Mill operator', how: (v) => `${v > 0 ? 'Raise' : 'Cut'} cement mill feed by ${Math.abs(v)}%`, watch: 'Mill vibration, exit temperature', abort: 'Vibration above the alarm limit' }),
  L({ id: 'blaine', group: 'Grinding', label: 'Fineness (Blaine)', unit: 'm²/kg', base: (B) => B.S.blaine, min: -40, max: 40, step: 5, lag: 0.1, tau: 0.3, zone: 'cementmill', role: 'Mill operator', how: (v) => `Trim separator speed for ${v > 0 ? '+' : '−'}${Math.abs(v)} m²/kg of Blaine`, watch: 'Laser PSD, kWh/t', abort: 'Blaine below the BIS minimum' }),
  L({ id: 'scm', group: 'Grinding', label: (B) => (B.S.grade === 'PSC' ? 'Slag in the cement' : B.S.scmCap > 10 ? 'Fly ash or slag in the cement' : 'Performance improver'), unit: '%', base: (B) => B.S.scm, min: (B) => -Math.min(10, B.S.scm), max: (B) => Math.min(12, B.S.scmCap - B.S.scm), lag: 0.1, tau: 0.3, zone: 'cementmill', role: 'Quality head', how: (v, B) => `${v > 0 ? 'Raise' : 'Lower'} the ${B.S.grade} blend by ${pts(v)} of slag or fly ash${Math.abs(v) > 2 ? `, ${B.S.grade === 'PSC' ? 2 : 1} at a time` : ''}`, watch: '3-day strength, 28-day forecast', abort: 'Forecast under the release target' }),
  L({ id: 'shift', group: 'Power', label: 'Grinding moved out of peak hours', unit: 'h/day', base: () => 0, min: 0, max: 6, tau: 0.05, zone: 'substation', role: 'Energy manager', how: (v) => `Move ${v} mill-hours a day out of the peak tariff slots, and restart mills 15 minutes apart`, watch: 'Cement silo level before 18:00', abort: 'Silo below 20%' }),
  L({ id: 'repair', kind: 'sw', only: (B) => !!B.A, group: 'Maintenance', label: (B) => `Planned repair: ${B.A.name.toLowerCase()}`, unit: '', min: 0, max: 1, tau: 0.05, zone: (B) => B.A.zone, role: 'Maintenance planner', how: (v, B) => `Book a planned stop for the ${B.A.name.toLowerCase()} in the next low-tariff window`, watch: 'Spares on site, vibration trend', abort: 'Vibration above 7.1 mm/s, or up 30% in a day: stop at once' }),
];
export const SHOCKS = [
  L({ id: 'moist', label: (B) => (B.type === 'integrated' ? 'Wet raw material' : 'Wet slag'), unit: 'points of moisture', min: 0, max: 12, tau: 2, zone: (B) => (B.type === 'integrated' ? 'rawmill' : 'clkyard') }),
  L({ id: 'glass', gu: 1, label: 'Slag glass content falls', unit: 'points', min: 0, max: 12, tau: 4, zone: 'clkyard' }),
  L({ id: 'sul', int: 1, label: 'High-sulphur fuel', unit: 'points of sulphur', dp: 1, min: 0, max: 3, step: 0.2, lag: 3, tau: 12, zone: 'coalmill' }),
  L({ id: 'leak', int: 1, label: 'A preheater door or flap leaks', unit: 'points of false air', dp: 1, min: 0, max: 8, step: 0.5, tau: 0.5, zone: 'preheater' }),
  L({ id: 'coat', int: 1, label: 'Coating loss (hot shell)', unit: '°C above baseline', min: 0, max: 30, step: 2, tau: 3, zone: 'kiln' }),
  L({ id: 'whr', only: (B) => B.whrsMw > 0.1, label: 'Waste-heat power lost', unit: '%', min: 0, max: 100, step: 10, tau: 0.05, zone: 'energy' }),
  L({ id: 'kstop', int: 1, label: 'Kiln stops for', unit: 'hours', min: 0, max: 96, step: 4, tau: 0.01, zone: 'kiln' }),
  L({ id: 'late', gu: 1, label: 'Clinker rakes late by', unit: 'days', dp: 1, min: 0, max: 7, step: 0.5, tau: 0.01, zone: 'clksilo' }),
  L({ id: 'dem', label: 'Dispatch demand rises', unit: '%', min: 0, max: 40, step: 5, tau: 0.5, zone: 'packing' }),
];
/* What removing an open incident's cause gives back. Sizes are read live: today's value against the usual one. */
const FIX = {
  S1: { label: 'XRF drift corrected', zone: 'ccr', role: 'Lab chemist', lag: 5, how: 'Pause the lab-to-raw-mill correction, run a fused bead and correct the XRF calibration', fcao: 1, s28: 1 },
  S2: { label: 'Blending silo repaired', zone: 'cfsilo', role: 'Mechanical maintenance', lag: 6, how: 'Restore dry air and clean the aeration pads in the weak sectors', fcao: 1, s28: 1 },
  S3: { label: 'Fuel blend corrected', zone: 'coalmill', role: 'Process engineer', lag: 6, how: 'Take the high-sulphur rake out of the blend and use the sulphur-corrected NCV', block: 1 },
  S4: { label: 'Red river removed', zone: 'cooler', role: 'Kiln operator', lag: 0.2, how: 'Slow the fine-side grate and trim its fan', cool: 1, s28: 1 },
  S5: { label: 'Mill cooling restored', zone: 'cementmill', role: 'Mill operator', lag: 0.3, how: 'Switch to the standby water lance and cut mill feed until the exit is under 115 °C', s28: 1 },
  S6: { label: 'Poor slag kept apart', zone: 'clkyard', role: 'Yard manager', lag: 1, how: 'Segregate the wet, low-glass rake and grind from the good pile', s28: 1, grind: 1 },
};

const val = (f, B) => (typeof f === 'function' ? f(B) : f);
const applies = (x, B) => !(x.int && B.type !== 'integrated') && !(x.gu && B.type === 'integrated') && (!x.only || x.only(B));
const resolve = (x, B) => ({ ...x, label: val(x.label, B), min: val(x.min, B), max: val(x.max, B), lag: val(x.lag, B), zone: val(x.zone, B), role: val(x.role, B), base: x.base ? x.base(B) : null });

/** The open incident the model knows how to fix, if any. */
export const openIncident = (incidents = []) => (incidents.find((i) => FIX[i.key] && i.actions.some((a) => !a.applied)) || {}).key || null;
/**
 * Prepare the live payload: pick the product grade, the riskiest machine and any open incident.
 * With `normal`, the start point is the plant's usual running, without the open incident.
 */
export function prepare(raw, incidents = [], grade, normal = false) {
  if (!raw) return null;
  let S = raw.strengths.find((x) => x.grade === grade) || raw.strengths[0];
  const A = [...raw.assets].filter((a) => !a.beyond).sort((a, b) => a.days - b.days)[0] || null;
  const incident = normal ? null : openIncident(incidents);
  const B = { ...raw, S, A, incident };
  if (normal) { S = { ...S, s28: S.usual }; B.S = S; if (raw.type === 'integrated') B.fcao = Math.min(raw.fcao, 1.1); }
  // Money lost on cement that misses its grade, ₹/t. With an open quality incident it is set so that doing
  // nothing for a month costs what the advisory says; otherwise an assumed ₹100/t price gap to the next grade.
  const passOf = (s28) => phi((s28 - S.bisMin) / SIGMA28); const lost = passOf(S.usual) - passOf(S.s28); const adv = !normal && incidents.find((i) => i.key === incident);
  B.downRs = adv?.impactLakh && lost > 0.2 ? clamp((adv.impactLakh * 1e5) / 30 / (lost * raw.cementTpd * S.share), 10, 150) : 100;
  B.levers = LEVERS.filter((x) => applies(x, B)).map((x) => resolve(x, B));
  B.shocks = SHOCKS.filter((x) => applies(x, B)).map((x) => resolve(x, B));
  return B;
}
export const newValue = (l, v) => (l.kind === 'pct' ? l.base * (1 + v / 100) : (l.base ?? 0) + v);

/* ── Results the model reports ──────────────────────────────────────────── */
const O = (id, label, unit, dp, good, lim, zone, o = {}) => ({ id, label, unit, dp, good, lim, zone, ...o });
/** lim(B) → [warning, critical] in the bad direction. `guard` results must stay inside their limits. */
export const OUTS = [
  O('fcao', 'Free lime', '%', 2, -1, () => [1.5, 2], 'kiln', { int: 1, guard: 1, basis: 'Plant practice: 1.5% target, 2% hold. Above 2.5% cement can expand' }),
  O('s28', '28-day strength', 'MPa', 1, 1, (B) => [B.S.target, B.S.bisMin], 'cementsilo', { guard: 1, basis: 'Release target = BIS minimum + 3 MPa' }),
  O('pass', 'Chance the batch meets BIS', '%', 0, 1, () => [97.5, 90], 'cementsilo', {}),
  O('clinker', 'Clinker output', 't/day', 0, 1, null, 'kiln', { int: 1 }),
  O('cement', 'Cement output', 't/day', 0, 1, null, 'cementmill', {}),
  O('shc', 'Heat used', 'kcal/kg', 0, -1, () => [735, 760], 'preheater', { int: 1 }),
  O('sec', 'Electricity used', 'kWh/t', 1, -1, null, 'cementmill', {}),
  O('co2', 'CO₂', 'kg/t', 0, -1, null, 'kiln', {}),
  O('nox', 'NOx at the stack', 'mg/Nm³', 0, -1, (B) => [(B.noxLimit || 800) - 100, B.noxLimit || 800], 'water', { int: 1, guard: 1, basis: 'CPCB limit: 800, or 600 for a kiln commissioned after 25 August 2014' }),
  O('block', 'Cyclone blockage risk', '%', 0, -1, () => [15, 35], 'preheater', { int: 1, guard: 1, basis: 'Model risk for each day; about 1% in usual running' }),
  O('so3', 'Hot-meal SO₃', '%', 1, -1, () => [4, 5], 'preheater', { int: 1, guard: 1, basis: 'Above 4% the meal turns sticky and builds up; above 5% a cyclone is likely to block' }),
  O('shell', 'Hot spot above baseline', '°C', 1, -1, () => [10, 20], 'kiln', { int: 1, guard: 1, basis: 'Shell-scanner alarm bands' }),
  O('fan', 'ID-fan load', '%', 0, -1, () => [95, 100], 'preheater', { int: 1, guard: 1, basis: 'Fan capacity. Above 95% there is no room for a draft upset' }),
  O('o2', 'Inlet O₂', '%', 1, 1, () => [1.5, 1], 'preheater', { int: 1, guard: 1, basis: 'Below 1% makes CO' }),
  O('md', 'Grid demand at peak', '% of contract', 0, -1, () => [95, 100], 'substation', { guard: 1, basis: 'Share of contract demand; captive and waste-heat power are already taken off' }),
  O('silo', 'Cement silo level', '%', 0, 1, () => [20, 10], 'cementsilo', { guard: 1, basis: 'Dispatch cover' }),
  O('cstock', 'Clinker silo level', '%', 0, 1, () => [15, 6], 'clksilo', { guard: 1, basis: 'Mill feed cover' }),
  O('fail', 'Chance the riskiest machine will fail', '%', 0, -1, () => [15, 40], 'cementmill', { guard: 1, basis: 'Within the chosen horizon' }),
  O('net', 'Value against doing nothing', '₹ lakh', 1, 1, null, null, {}),
];
export const outsFor = (B) => OUTS.filter((o) => !(o.int && B.type !== 'integrated') && !(o.id === 'fail' && !B.A)).map((o) => (o.id === 'fail' ? { ...o, zone: B.A.zone, label: `Chance the ${B.A.name.toLowerCase()} will fail` } : o));
export function ragOf(o, B, v) {
  if (!o.lim || v == null) return 'normal';
  const [w, c] = o.lim(B);
  return o.good < 0 ? (v >= c ? 'critical' : v > w ? 'warning' : 'normal') : (v <= c ? 'critical' : v < w ? 'warning' : 'normal');
}

const phi = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)); const d = 0.3989423 * Math.exp((-z * z) / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
const logistic = (z) => 1 / (1 + Math.exp(-z));
const SIGMA28 = 0.95 * 1.2533; // forecaster mean error 0.95 MPa → standard deviation

const CALM = { b: 0, cool: 0 };
/**
 * Steady state of the plant for the lever and disturbance values in u. `x` is what a failure chain has built up
 * so far: b, the share of the riser closed; cool, points of cooler recovery lost to dusty clinker.
 */
function solve(B, u, k, x = CALM) {
  const S = B.S; const int = B.type === 'integrated';
  const g = (id) => u[id] || 0;
  const F = B.incident ? FIX[B.incident] : {}; const fixed = g('fix') / 100;
  // Wet limestone is dried with preheater gas that would otherwise make waste-heat power.
  const whrLost = Math.min(100, g('whr') + (int ? k.moistWhr * g('moist') : 0)) / 100;
  // Wet slag goes into the cement mill; wet limestone is dried in the raw mill and never reaches it.
  const slagWet = int ? 0 : g('moist');
  // Slag takes more grinding than clinker, fly ash less; composite cement holds both.
  const scmKwh = S.grade === 'PSC' ? k.scmE : S.grade === 'CC' ? (k.scmE - k.ashE) / 2 : -k.ashE;
  const r = {};
  const gapS = Math.max(0, S.usual - S.s28);
  let clkS = 0; // strength change that comes from the clinker
  if (int) {
    const dCool = g('cool') + (F.cool ? fixed * 3 : 0) - x.cool;
    const dTsr = g('tsr'); const fa = g('fa') + g('leak'); let o2 = B.o2 + g('o2');
    const shc = B.shc + k.faShc * fa - k.coolShc * dCool + k.tsrShc * dTsr + k.o2Shc * g('o2') + k.bztShc * g('bzt') + k.lsfShc * g('lsf') + k.shellLoss * (100 / (100 + g('feed')) - 1) + k.moistShc * g('moist') + k.coatShc * g('coat');
    // The fan: gas to move against what it can draw. Past 100% the missing air costs O₂ first, then fuel leaves
    // unburnt as CO, and the lost heat asks for still more gas. A few rounds settle it.
    const room = 100 * clamp((B.clinkerTpd / B.kilnCapTpd) * 0.98, 0.7, 0.96); const draw = room * (1 + g('feed') / 100) * (1 + k.o2Fan * g('o2')) * (1 + k.faFan * fa) * (1 + k.tsrFan * dTsr) * (1 + k.bldFan * (1 / (1 - x.b) ** 2 - 1));
    let co = 0; r.shc = shc; r.fan = draw * (shc / B.shc);
    for (let i = 0; i < 4 && (r.fan > EDGE.fan || o2 < EDGE.o2); i++) { o2 = Math.max(0.1, B.o2 + g('o2') - k.o2Short * Math.max(0, r.fan - EDGE.fan)); co = k.coO2 * Math.max(0, EDGE.o2 - o2); r.shc = shc + k.coShc * co; r.fan = draw * (r.shc / B.shc); }
    const bzt = g('bzt') - Math.min(80, (k.coShc * co) / k.bztShc); // heat that is not released cools the burning zone, by the same rule as the fuel lever
    const dO2 = o2 === B.o2 + g('o2') ? g('o2') : o2 - B.o2;
    const drift = F.fcao ? fixed * Math.max(0, B.fcao - 1.1) : 0;
    r.fcao = clamp((B.fcao - drift + k.lsfF * g('lsf') + k.feedF * g('feed') + k.tsrF * Math.max(0, dTsr - 5) + 0.35 * Math.max(0, 1.2 - o2)) * Math.exp(-k.bztF * bzt), 0.2, 6);
    r.c3s = B.c3s + k.lsfC * g('lsf') - k.bogue * (r.fcao - B.fcao + drift);
    clkS = (k.c3sS * (r.c3s - B.c3s) + k.coolS * dCool) * S.clinker;
    r.nox = B.nox * Math.exp(k.bztN * bzt) * (1 + k.o2N * dO2) * (1 - k.tsrN * dTsr);
    r.shell = B.shell + g('coat') + k.bztShell * bzt + (g('coat') > 0 ? 0.6 * Math.min(0, g('feed')) : 0) + (g('coat') > 0 ? 1.2 * Math.min(0, g('lsf')) : 0);
    // Usual running: about 1% a day, or 4 blockages a year.
    r.block = 100 * logistic(-4.6 + (B.incident === 'S3' ? 3.6 * (1 - fixed) : 0) + k.sB * (g('sul') + 0.045 * g('pet')) + k.tsrB * Math.max(0, dTsr - 4) - k.o2B * dO2 + 0.015 * Math.max(0, bzt) + 0.05 * g('feed') + k.bldB * x.b);
    r.o2 = o2; r.co = co; r.riser = x.b * 100;
    // Sulphur goes round: what boils off in the burning zone comes back in the hot meal, more of it when air is short.
    const low = (q) => Math.max(0, 1.5 - q); const evap = clamp(SO3.evap + k.evap * (low(o2) - low(B.o2)) + k.evapT * bzt, 0.3, 0.9);
    r.so3 = (SO3.usual + k.so3Fuel * (g('sul') + 0.045 * g('pet') + (B.incident === 'S3' ? 2.25 * (1 - fixed) : 0))) / (1 - evap);
    r.dust = k.dust * Math.max(0, Math.min(EDGE.bzt, B.bzt) - (B.bzt + bzt)); // points above the usual; at or below today's reading counts as today's normal
    r.clinker = B.clinkerTpd * (1 + g('feed') / 100) * (g('kstop') > 0 ? 0 : 1);
    r.tsr = B.tsr + dTsr; r.bzt = B.bzt + bzt; r.cooler = B.cooler + dCool; r.falseAir = B.falseAir + fa;
  }
  r.s28 = S.s28 + (F.s28 ? fixed * gapS : 0) + clkS + k.blS * g('blaine') - k.scmS * S.scmMpa * g('scm') - k.glassS * g('glass') * (S.scm / 58);
  r.pass = 100 * phi((r.s28 - S.bisMin) / SIGMA28);
  const rate = (1 + g('mill') / 100) * (1 - (k.blRate * g('blaine')) / 100) * (1 - (k.moistRate * slagWet) / 100) * (F.grind ? 1 + 0.05 * fixed : 1);
  r.cement = Math.min(B.cementCapTpd * 1.05, B.cementTpd * rate);
  r.grind = B.grind + k.blE * g('blaine') + k.moistE * slagWet + scmKwh * g('scm') - (F.grind ? 3 * fixed : 0) - 0.04 * g('mill');
  r.cf = clamp(B.cf - (g('scm') / 100) * S.share, 0.3, 1);
  const dClkPow = int ? 0.3 * (g('fa') + g('leak')) + 0.6 * g('o2') + 0.3 * g('moist') - 0.12 * g('feed') : 0;
  r.sec = B.sec + (r.grind - B.grind) + B.cf * dClkPow;
  const fuel = (shc, tsr) => shc * MJ * CO2.fuel * (1 - (tsr / 100) * CO2.afrBio);
  r.co2 = B.co2 + (int ? r.cf * (fuel(r.shc, r.tsr) - fuel(B.shc, B.tsr)) : 0) + (r.cf - B.cf) * CO2.perClk + (r.sec - B.sec) * CO2.grid;
  // Contract demand in the evening peak: a mill moved out of the peak takes its load with it.
  const dMw = (r.cement * r.grind - B.cementTpd * B.grind) / 24000 - (g('shift') > 0 ? (B.millMw / B.mills.length) * Math.min(1, g('shift') / 4) : 0) + whrLost * B.whrsMw + (int ? ((r.clinker || 0) - B.clinkerTpd) * (B.clkPower / 24000) : 0);
  r.md = Math.max(0, B.md + ((dMw * 1000) / B.pf / B.cmdKva) * 100);
  r.dispatch = B.cementTpd * (1 + g('dem') / 100);
  // Running money, ₹ lakh a day against today.
  const m = B.money;
  const fuelRs = (shc, tsr, pet) => shc * (m.fuelPerMcal - 0.0045 * pet) * (1 - (tsr / 100) * (1 - m.afrShare));
  let rs = 0;
  if (int && r.clinker > 0) rs -= (fuelRs(r.shc, r.tsr, g('pet')) - fuelRs(B.shc, B.tsr, 0)) * r.clinker;
  rs -= (r.sec - B.sec) * r.cement * B.power;
  rs += (B.todSavingsLakhDay || 0) * 1e5 * (g('shift') / 4);
  rs -= whrLost * B.whrsMw * 24000 * (B.tariff.peak * 0.33 + B.tariff.cheap * 0.67 - 0.8);
  rs += (B.cf - r.cf) * r.cement * m.clinkerPerT;
  rs -= ((B.passNow ?? 0) - r.pass) / 100 * r.cement * S.share * B.downRs;
  r.lakhDay = rs / 1e5;
  return r;
}

const eff = (x, v, t) => { if (!v) return 0; const s = t - x.lag; return s <= 0 ? 0 : x.tau ? v * (1 - Math.exp(-s / x.tau)) : v; };
/** Chance a machine with an estimated failure window (low–high days) fails before `days` of wear. */
const failBy = (A, days) => { if (days <= 0) return 0; const s = Math.max(0.08, Math.log(A.high / Math.max(0.5, A.low)) / 2.56); return phi(Math.log(days / A.days) / s); };

/** Share of the step ending at h (length dt) that falls inside [a, b]: short stops count in full at any step size. */
const inside = (h, dt, a, b) => (dt ? Math.max(0, Math.min(h, b) - Math.max(h - dt, a)) / dt : 0);
/** A planned repair starts halfway to the earliest predicted failure, and lasts `long` hours. */
const repairPlan = (A) => ({ at: Math.max(8, A.low * 12), long: Math.max(4, Math.min(24, 8 + A.planned / 3)) });
/** The rate lever that spares the worn machine; a cut on it ends once the repair is done. */
const spares = (A) => (A.zone === 'cementmill' ? 'mill' : 'feed');

/** What feeds back on itself at this moment: nothing at all in normal running. */
const armed = (r) => r.fan > EDGE.fan || r.o2 < EDGE.o2 || r.so3 > EDGE.so3 || r.dust > 7;
const LOW = new Set(['o2', 'bzt', 'cooler']); // figures that get worse by falling
/** The stages of a failure chain: [id, has it begun?, the figure that says so]. In the order a chain usually runs. */
const STAGES = [['fan', (r) => r.fan > EDGE.fan, 'fan'], ['o2', (r) => r.o2 < EDGE.o2, 'o2'], ['co', (r) => r.co > 0.05, 'co'], ['cold', (r, B) => B.bzt - r.bzt > 5 && r.co > 0, 'bzt'], ['lime', (r, B) => r.fcao > 1.5 && B.fcao <= 1.5, 'fcao'], ['dust', (r) => r.dust > 7, 'dust'], ['cool', (r, B, x) => x.cool > 0.5, 'cooler'], ['so3', (r) => r.so3 > EDGE.so3, 'so3'], ['riser', (r, B, x) => x.b > 0.05, 'riser'], ['block', (r, B, x) => r.block > 35 && x.b > 0, 'block']];

/**
 * Run the plant forward. Returns one array per result, sampled at `t` hours. `then` adds moves made later:
 * { at: hours, levers }. `chain` holds the stages a failure chain went through, each with the hour it began and the worst figure it reached before the kiln stopped.
 */
export function simulate(B0, levers = {}, shocks = {}, hours = 24, n = 48, k = K0, then = null) {
  const B = { ...B0 };
  B.passNow = 100 * phi((B.S.s28 - B.S.bisMin) / SIGMA28);
  const active = [...B.levers.map((x) => [x, levers[x.id] || 0]), ...B.shocks.filter((x) => x.id !== 'kstop' && x.id !== 'late').map((x) => [x, shocks[x.id] || 0]), ...(then ? B.levers.map((x) => [x, then.levers[x.id] || 0, then.at]) : [])].filter(([, v]) => v);
  const dt = hours / n; const t = []; const S = {}; const push = (id, v) => { (S[id] = S[id] || []).push(v); };
  let cem = B.silo.cementT; let clk = B.silo.clinkerT; let wear = 0; let money = 0; let lostRs = 0; let blocked = 0;
  const kstop = shocks.kstop || 0; const late = (shocks.late || 0) * 24;
  const booked = Boolean(levers.repair && B.A); const rp = B.A ? repairPlan(B.A) : { at: 0, long: 0 }; const repairAt = Math.min(rp.at, hours * 0.5); const plH = rp.long;
  const uAt = (h) => { const u = {}; for (const [x, v, from = 0] of active) if (x.kind !== 'sw' && !(booked && v < 0 && x.id === spares(B.A) && h > repairAt + plH)) u[x.id] = (u[x.id] || 0) + eff(x, v, h - from); return u; };
  const int = B.type === 'integrated'; let st = CALM; const chain = []; const trips = []; const halted = (h) => trips.some((a) => h > a && h <= a + BLOCK_H);
  const note = (r, h) => { for (const [id, on, key] of STAGES) { const c = chain.find((q) => q.id === id); if (c && !trips.length) c.v = LOW.has(key) ? Math.min(c.v, r[key]) : Math.max(c.v, r[key]); else if (!c && on(r, B, st)) chain.push({ id, t: h, v: r[key] }); } };
  for (let i = 0; i <= n; i++) {
    const h = i * dt; let r = solve(B, uAt(h), k, st);
    // A chain is running: walk through this step in short strides, because each effect now feeds the next.
    if (int && (st !== CALM || armed(r))) {
      const m = i ? Math.ceil(dt / (hours > 200 ? 3 : 1)) : 1; const s = i ? dt / m : 0;
      for (let j = 1; j <= m; j++) {
        const at = h - dt * (i ? 1 - j / m : 0); if (halted(at)) { st = CALM; continue; } r = solve(B, uAt(at), k, st);
        const cool = Math.min(6, k.dustCool * Math.max(0, r.dust - 7)); const b = st.b + s * (k.bldG * Math.max(0, r.so3 - EDGE.so3) - (r.so3 > EDGE.so3 ? 0 : 0.002)); // under the limit, air cannons clear it at 5% a day
        const next = { b: clamp(b, 0, EDGE.riser), cool: st.cool + (cool - st.cool) * (1 - Math.exp(-s / 2)) }; st = next.b < 1e-4 && next.cool < 1e-3 && !armed(r) ? CALM : next; note(r, at);
        if (st.b >= EDGE.riser) { trips.push(at); if (trips.length === 1) chain.push({ id: 'trip', t: at, v: BLOCK_H }); st = CALM; }
      }
      r = solve(B, uAt(h), k, st); note(r, h);
    }
    let clinker = r.clinker || 0;
    if (kstop && B.type === 'integrated') { let q = 0; for (let j = 1; j <= 8; j++) { const y = i ? h - dt + (dt * j) / 8 : 0; q += y < kstop ? 0 : clamp((y - kstop) / 8, 0.3, 1); } clinker *= q / 8; }
    for (const a of trips) if (h - dt < a + BLOCK_H + 8) { let q = 0; for (let j = 1; j <= 8; j++) { const y = h - dt + (dt * j) / 8; q += y < a ? 1 : y < a + BLOCK_H ? 0 : clamp((y - a - BLOCK_H) / 8, 0.3, 1); } clinker *= q / 8; }
    let cement = r.cement;
    const down = booked ? inside(h, i ? dt : 0, repairAt, repairAt + plH) : 0;
    if (down) { if (B.A.zone === 'cementmill') cement *= 1 - down / B.mills.length; else if (B.A.zone !== 'utility') clinker *= 1 - 0.9 * down; }
    // Wear grows with the cube of load (bearing-life rule).
    const load = B.A?.zone === 'cementmill' ? cement / B.cementTpd : B.type === 'integrated' ? (clinker / Math.max(1, B.clinkerTpd)) * (B.A?.zone === 'preheater' ? (r.fan || 90) / 90 : 1) : 1;
    if (i) wear += (booked && h >= repairAt ? 0 : load ** 3) * (dt / 24);
    const fail = B.A ? 100 * (booked && h >= repairAt + plH ? failBy(B.A, wear) * 0.05 : failBy(B.A, wear)) : 0;
    // Stocks: only the change from today's balance is tracked, so with nothing changed they hold level.
    const cap = B.silo.cementCapT; const cc = B.silo.clinkerCapT;
    if (clk <= cc * 0.01) cement = Math.min(cement, (clinker || 0) / Math.max(0.3, r.cf));
    if (cem >= cap * 0.99) cement = Math.min(cement, r.dispatch);
    const sold = cem <= cap * 0.01 ? Math.min(r.dispatch, cement) : r.dispatch;
    if (i) {
      cem = clamp(cem + ((cement - sold) * dt) / 24, 0, cap);
      const inflow = B.type === 'integrated' ? clinker - B.clinkerTpd : -B.cementTpd * B.cf * inside(h, dt, 0, late);
      clk = clamp(clk + ((inflow - (cement * r.cf - B.cementTpd * B.cf)) * dt) / 24, 0, cc);
      money += (r.lakhDay * dt) / 24 + (((sold - B.cementTpd) * dt) / 24) * (B.money.contribPerT / 1e5);
      lostRs += (Math.max(0, r.dispatch - sold) * dt) / 24;
    }
    // The blockage risk is per day, so its expected cost adds up. One stop takes about 16 h on one kiln line, plus
    // the fuel to heat it up again (about 100 t for 5,000 t/day).
    if (i && int) blocked = Math.max(trips.length, blocked + ((r.block / 100) * dt) / 24);
    const blockCost = (blocked * B.clinkerTpd * (B.lineShare || 1) * ((16 / 24) * 0.5 * B.money.contribPerT + 0.02 * 7000 * B.money.fuelPerMcal)) / 1e5;
    const failCost = B.A ? (fail / 100) * B.A.unplanned + (booked && h >= repairAt ? B.A.planned : 0) : 0;
    t.push(h);
    push('clinker', clinker); push('cement', cement); push('silo', (cem / cap) * 100); push('cstock', (clk / cc) * 100); push('fail', fail); push('net', money - (blockCost + failCost) * k.stopC);
    for (const id of ['fcao', 's28', 'pass', 'shc', 'sec', 'co2', 'nox', 'block', 'shell', 'fan', 'o2', 'md', 'bzt', 'tsr', 'cooler', 'falseAir', 'grind', 'cf', 'c3s', 'so3', 'co', 'riser', 'dust']) if (r[id] != null) push(id, r[id]);
  }
  return { t, S, unmetT: lostRs, chain, trips };
}

/** The model's relations, each off by about ±20%: one of the test runs. */
export const vary = (r) => Object.fromEntries(Object.entries(K0).map(([key, v]) => [key, v * clamp(1 + gaussOf(r) * 0.2, 0.4, 1.6)]));

/**
 * Three runs on the same clock: today carried forward, the disturbance with no
 * action, and the disturbance with the plan. `net` is reported against "no action".
 */
export function run(B, levers, shocks, hours) {
  const base = simulate(B, {}, {}, hours); const none = simulate(B, {}, shocks, hours); const plan = simulate(B, levers, shocks, hours);
  const rel = (S) => S.net.map((v, i) => v - none.S.net[i]);
  // Uncertainty: 48 seeded runs with every coefficient varied by about ±20%.
  const r = rng('twin-mc'); const mc = []; let broke = 0; let stops = 0;
  for (let j = 0; j < 48; j++) {
    const k = vary(r);
    const a = simulate(B, levers, shocks, hours, 24, k); const b = simulate(B, {}, shocks, hours, 24, k);
    a.S.net = a.S.net.map((v, i) => v - b.S.net[i]); mc.push(a.S); if (a.chain.length) broke += 1; if (a.trips.length) stops += 1;
  }
  const bandAt = {}; const q = (arr, p) => { const s = [...arr].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
  for (const id of Object.keys(mc[0])) bandAt[id] = { lo: Array.from({ length: 25 }, (_, i) => q(mc.map((m) => m[id][i]), 0.1)), hi: Array.from({ length: 25 }, (_, i) => q(mc.map((m) => m[id][i]), 0.9)) };
  base.S.net = rel(base.S); plan.S.net = rel(plan.S); none.S.net = none.S.net.map(() => 0);
  const outs = outsFor(B); const guards = outs.filter((o) => o.guard);
  const last = (S, id) => S[id][S[id].length - 1];
  const results = outs.map((o) => ({ ...o, now: o.id === 'net' ? 0 : base.S[o.id][0], none: last(none.S, o.id), plan: last(plan.S, o.id), lo: Math.min(last(bandAt[o.id], 'lo'), last(plan.S, o.id)), hi: Math.max(last(bandAt[o.id], 'hi'), last(plan.S, o.id)), rag: ragOf(o, B, last(plan.S, o.id)), ragNone: ragOf(o, B, last(none.S, o.id)), ragNow: ragOf(o, B, base.S[o.id][0]) }));
  // A run holds when no hard limit is passed at the end, nor on the way where doing nothing would not have passed it.
  const crit = (o, v) => ragOf(o, B, v) === 'critical'; const onOwn = Object.fromEntries(guards.map((o) => [o.id, none.S[o.id].map((v) => crit(o, v))]));
  const safe = mc.filter((m) => guards.every((o) => m[o.id].every((v, i) => !crit(o, v) || (i < 24 && onOwn[o.id][i * 2])))).length / mc.length;
  const events = [];
  for (const o of guards) {
    const s = plan.S[o.id]; let prev = ragOf(o, B, s[0]);
    for (let i = 1; i < s.length; i++) { const now = ragOf(o, B, s[i]); if (now !== prev) { events.push({ t: plan.t[i], id: o.id, zone: o.zone, rag: now, text: `${o.label} ${now === 'normal' ? 'is back inside its limit' : now === 'critical' ? 'passes its hard limit' : prev === 'critical' ? 'is back under its hard limit' : 'leaves its target band'}` }); prev = now; } }
  }
  return { hours, t: plan.t, base: base.S, none: none.S, plan: plan.S, band: bandAt, results, safe, events: events.sort((a, b) => a.t - b.t), unmetT: plan.unmetT, chain: plan.chain, chainNone: none.chain, trips: plan.trips, tripsNone: none.trips, broke: broke / mc.length, stops: stops / mc.length };
}

/** Zone colours at step i of a run: the worst limit among the results that belong to the zone. */
export function zoneRags(B, res, i, which = 'plan') {
  const out = {}; const R = { normal: 0, warning: 1, critical: 2 };
  for (const o of outsFor(B)) { if (!o.zone || !o.lim) continue; const g = ragOf(o, B, res[which][o.id][i]); if (!out[o.zone] || R[g] > R[out[o.zone]]) out[o.zone] = g; }
  return out;
}

/* ── Plan finder ────────────────────────────────────────────────────────── */
export const GOALS = [
  { id: 'money', label: 'Money' }, { id: 'quality', label: 'Quality' }, { id: 'output', label: 'Output' }, { id: 'co2', label: 'CO₂' },
];
function score(B, lev, shocks, hours, w, ref, margin) {
  const s = simulate(B, lev, shocks, hours, 24); const e = (id) => s.S[id][24]; const e0 = (id) => ref.S[id][24];
  let v = (w.money * (e('net') - e0('net'))) / Math.max(5, (B.cementTpd * 120 * (hours / 24)) / 1e5);
  v += (w.quality * (e('pass') - e0('pass'))) / 10 + (B.type === 'integrated' ? w.quality * (Math.max(1.2, e0('fcao')) - Math.max(1.2, e('fcao'))) * 1.5 : 0);
  v += w.output * ((e('cement') / e0('cement') - 1) * 12 + (B.type === 'integrated' && e0('clinker') > 0 ? (e('clinker') / e0('clinker') - 1) * 12 : 0));
  v += (w.co2 * (e0('co2') - e('co2'))) / 8;
  let bad = 0;
  for (const o of outsFor(B)) if (o.guard) { const [a, c] = o.lim(B); const at = (q) => (o.good < 0 ? (q - a) / (c - a) : (a - q) / (a - c)); bad += Math.max(0, at(e(o.id)) + margin) ** 1.5; if (s.S[o.id].some((q, i) => at(q) > 1 - margin / 2 && at(q) > at(ref.S[o.id][i]) + 0.02)) bad += 3; } // on the way there, never come closer to a hard limit than doing nothing would
  bad += Math.max(0, e('silo') - 95) / 5; // no room left to grind into
  const effort = B.levers.reduce((q, l) => q + Math.abs((lev[l.id] || 0) / (l.max - l.min || 1)), 0);
  return v - bad * 3.2 - effort * 0.6;
}
// The finder stays within 60% of each lever's range: moves a shift would accept in one go.
const REACH = 0.6;
const snap = (l, v) => { if (l.kind === 'sw' || l.id === 'fix') return clamp(Math.round(v / l.step) * l.step, l.min, l.max); return +clamp(Math.round(v / l.step) * l.step, Math.ceil((l.min * REACH) / l.step) * l.step, Math.floor((l.max * REACH) / l.step) * l.step).toFixed(2); };
/** Seeded random search, then a step-by-step polish, then drop every move that adds almost nothing. */
export function optimise(B, shocks, hours, weights, locked = {}, start = {}, margin = 0.15) {
  // Only moves whose effect shows inside the window: a slow one would look safe because its result comes later.
  const free = B.levers.filter((l) => !locked[l.id] && (l.id === 'fix' || l.lag + l.tau <= hours)); const r = rng(`${B.S.grade}|${JSON.stringify(shocks)}|${JSON.stringify(weights)}`);
  const ref = simulate(B, {}, shocks, hours, 24); let tried = 0;
  const f = (x) => { tried += 1; return score(B, x, shocks, hours, weights, ref, margin); };
  const fixed = Object.fromEntries(Object.entries(start).filter(([id]) => locked[id]));
  let best = { ...fixed }; let bs = f(best);
  for (let i = 0; i < 500; i++) {
    const x = { ...(i % 3 ? best : fixed) };
    for (const l of free) if (r() < (i % 3 ? 0.3 : 0.45)) x[l.id] = snap(l, i % 3 ? (x[l.id] || 0) + gaussOf(r) * (l.max - l.min) * 0.15 : l.min + r() * (l.max - l.min));
    const s = f(x); if (s > bs) { bs = s; best = x; }
  }
  for (let pass = 0; pass < 6; pass++) for (const l of free) for (const m of [-2, -1, 1, 2]) { const x = { ...best, [l.id]: snap(l, (best[l.id] || 0) + m * l.step) }; const s = f(x); if (s > bs + 1e-6) { bs = s; best = x; } }
  for (const l of free) if (best[l.id]) { const x = { ...best }; delete x[l.id]; const s = f(x); if (s > bs - 0.2) { bs = s; best = x; } }
  const worth = free.filter((l) => best[l.id]).map((l) => { const x = { ...best }; delete x[l.id]; return { id: l.id, gain: bs - f(x) }; }).sort((a, b) => b.gain - a.gain);
  return { levers: Object.fromEntries(Object.entries(best).filter(([, v]) => v)), tried, worth };
}

/** The best plan that also holds up when the model is wrong: widen the safety margin until 95% of the test runs keep every limit. */
export function findPlan(B, shocks, hours, weights, locked, start) {
  let best = null; let tried = 0;
  for (const margin of [0.15, 0.4, 0.8]) {
    const o = optimise(B, shocks, hours, weights, locked, start, margin); tried += o.tried; const { safe } = run(B, o.levers, shocks, hours);
    if (!best || safe > best.safe) best = { ...o, safe }; if (safe >= 0.95) break;
  }
  return { ...best, tried };
}

/** Effect of moving each lever by one sensible step in each direction, on one result. */
export function sensitivity(B, levers, shocks, hours, outId) {
  const end = (x) => { const s = simulate(B, x, shocks, hours, 12).S[outId]; return s[s.length - 1]; };
  const mid = end(levers);
  return B.levers.map((l) => {
    const d = l.kind === 'sw' ? 1 : Math.max(l.step, (l.max - l.min) * 0.12); const v = levers[l.id] || 0;
    const up = clamp(v + d, l.min, l.max); const dn = clamp(v - d, l.min, l.max);
    return { id: l.id, label: l.label, up: up === v ? 0 : end({ ...levers, [l.id]: up }) - mid, dn: dn === v ? 0 : end({ ...levers, [l.id]: dn }) - mid, dUp: up - v, dDn: dn - v, unit: l.kind === 'pct' ? '%' : l.unit };
  }).filter((x) => Math.abs(x.up) + Math.abs(x.dn) > 1e-6).sort((a, b) => Math.max(Math.abs(b.up), Math.abs(b.dn)) - Math.max(Math.abs(a.up), Math.abs(a.dn)));
}

const ORDER = ['fix', 'feed', 'o2', 'pet', 'bzt', 'cool', 'fa', 'lsf', 'tsr', 'mill', 'blaine', 'scm', 'shift', 'repair'];
/** Turn a set of moves into an ordered, timed procedure a shift can follow. */
export function stepsFor(B, levers) {
  let clock = 0;
  return B.levers.filter((l) => levers[l.id]).sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id)).map((l) => {
    const v = levers[l.id]; const at = l.id === 'repair' ? repairPlan(B.A).at : clock; const until = levers.repair && B.A && v < 0 && l.id === spares(B.A) ? ' until the repair is done' : ''; clock += l.group === 'Kiln' ? 0.5 : 0.25;
    return { id: l.id, at, zone: l.zone, role: l.role, text: l.how(v, B) + until, watch: l.watch, abort: l.abort, seen: l.lag + l.tau * 2, move: l.kind === 'sw' ? 'Book' : l.base == null ? `${v}${l.unit}` : l.kind === 'pct' || l.base ? `${newValue(l, 0).toFixed(l.dp)} → ${newValue(l, v).toFixed(l.dp)} ${l.unit}` : `${v} ${l.unit}` };
  });
}
