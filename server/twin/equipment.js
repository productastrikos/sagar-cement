// Drill-down model of the digital twin: zone → equipment → component → signal.
//
// Every signal is read from the simulation the other pages already use (DCS tags
// in sim/process, utilities in sim/facility, yard, power, predictive maintenance
// in sim/assets), so a number on the twin always equals the number elsewhere.
// Each signal says how it was obtained:
//   tag   simulated plant tag (DCS, meter, analyser)
//   soft  an AI model's estimate (soft sensor, vision score)
//   calc  calculated here from tags with the relation named in `basis`
// Dimensions are typical for the published capacity, not Sagar drawings. Gudipadu
// is laid out as built: see gudipadu.js.

const { byId } = require('../domain/plants');
const PR = require('../sim/process');
const PW = require('../sim/power');
const FAC = require('../sim/facility');
const YARD = require('../sim/yard');
const SEC = require('../sim/security');
const ASSETS = require('../sim/assets');
const SC = require('../sim/scenarios');
const I = require('../kpi/insight');
const { byKpi } = require('../kpi/registry');
const { hrand, round, clamp, mean } = require('../sim/util');
// Plants whose real layout is known. The others get the general one below.
const SITES = { GDP: require('./gudipadu') };

const RANK = { normal: 0, warning: 1, critical: 2 };
const worst = (r) => r.reduce((w, x) => (RANK[x] > RANK[w] ? x : w), 'normal');
const dpFor = (v, unit) => (unit === '%' && Math.abs(v) < 1 ? 3 : Math.abs(v) < 10 ? 2 : Math.abs(v) < 100 ? 1 : 0);
/** Slow deterministic wobble: moves every tick, never jumps, no shared RNG consumed (keeps the simulation deterministic). */
const wob = (key, amp) => { const t = Date.now() / 5000; const k = Math.floor(t); const f = t - k; const a = hrand(`${key}|${k}`); const b = hrand(`${key}|${k + 1}`); return (a + (b - a) * f - 0.5) * 2 * amp; };

/* ── Signal builders ──────────────────────────────────────────────────── */
/** Band rule shared with Field & vision: outside the normal band is a warning; far outside it is critical. */
function band(v, lo, hi) {
  if (v == null) return 'normal';
  const w = Math.max(1e-9, (hi ?? lo * 1.2) - (lo ?? hi * 0.8));
  if ((lo != null && v < lo - w * 0.5) || (hi != null && v > hi + w * 0.5)) return 'critical';
  return (lo != null && v < lo) || (hi != null && v > hi) ? 'warning' : 'normal';
}
function sig(id, label, unit, v, lo, hi, o = {}) {
  const dp = o.dp ?? dpFor(v ?? 0, unit);
  return { id, label, unit, v: v == null ? null : round(v, dp), dp, lo: lo ?? null, hi: hi ?? null, rag: o.rag || band(v, lo, hi), src: o.src || 'calc', path: o.path || null, basis: o.basis || null, sd: o.sd ?? null, kpi: o.kpi || null, tag: o.tag || null };
}
const PATHS = {
  dcs: 'Instrument → plant DCS → OPC UA → S!aP edge → twin',
  gas: 'Gas analyser → Modbus TCP → S!aP edge → twin',
  cam: 'Camera (RTSP) → edge AI feature → S!aP edge → twin',
  pm: 'Vibration & temperature sensors → DCS → S!aP predictive maintenance → twin',
  mtr: 'Power meter (IEC 61850 / Modbus) → S!aP edge → twin',
  bms: 'BMS controller → S!aP edge → twin',
  lab: 'Lab instrument → S!aP lab connector → twin',
  soft: 'S!aP free-lime soft sensor v1.3 (40+ kiln signals, lab-calibrated)',
};
const PATH = Object.fromEntries(Object.keys(PATHS).map((k) => [k, k])); // signals carry the key; the payload carries PATHS once
/** A kiln-line DCS tag. */
function lt(L, code, label) {
  const t = L?.tags.find((x) => x.code === code);
  if (!t) return null;
  return sig(code, label || t.label, t.unit, t.v, t.nlo, t.nhi, { src: 'tag', tag: `${L.id}.${code}`, path: /^KI_|FALSE|_CO_/.test(code) ? PATH.gas : PATH.dcs, sd: t.sd });
}
function mt(M, code, label, v) {
  const t = M?.tags.find((x) => x.code === code);
  if (!t) return null;
  return sig(code, label || t.label, t.unit, v ?? t.v, round(t.nlo, 1), round(t.nhi, 1), { src: 'tag', tag: `${M.id}.${code}`, path: PATH.dcs, sd: t.sd });
}
/** A registry KPI shown as a signal (same value and band as its card). */
function kp(id, pid, label) {
  const c = I.card(id, { plant: pid });
  if (!c || c.raw == null) return null;
  const d = byKpi[id];
  const [w] = d.th || [];
  return sig(id, label || c.label, c.unit, Number(c.raw), d.th && d.goodUp ? w : null, d.th && !d.goodUp ? w : null, { rag: c.rag || 'normal', src: d.ai ? 'soft' : 'tag', dp: d.dp, kpi: id, path: d.source, sd: d.hsd ?? d.sd });
}
function pm(a, what) {
  if (!a) return [];
  const rag = a.risk === 'critical' ? 'critical' : a.risk === 'high' ? 'warning' : 'normal';
  const out = {
    vib: sig('VIB', 'Drive-end vibration', 'mm/s', a.vibMmS + wob(`${a.id}v`, 0.04), 0, a.vibLimit, { src: 'tag', path: PATH.pm, sd: 0.08 }),
    brg: sig('BRG_T', 'Bearing temperature', '°C', a.bearingC + wob(`${a.id}b`, 0.25), 40, a.bearingLimit, { src: 'tag', path: PATH.pm, sd: 0.5 }),
    hlt: sig('HEALTH', 'Asset health', '%', a.health, 80, 100, { src: 'soft', rag, path: PATH.pm, basis: 'S!aP predictive-maintenance model; health 50 is assumed failure' }),
    rul: sig('RUL', 'Days to likely failure', 'days', a.daysToFailure, 14, null, { src: 'soft', rag, dp: 0, path: PATH.pm, basis: `Linear health decay, range ${a.daysLow}–${a.daysHigh} days` }),
  };
  return (what || ['vib', 'brg', 'hlt', 'rul']).map((k) => out[k]);
}
const comp = (id, name, signals, fm, extra = {}) => {
  const s = (signals || []).filter(Boolean);
  return { id, name, signals: s, rag: worst(s.map((x) => x.rag)), fm: fm ? { mode: fm[0], cause: fm[1], effect: fm[2], action: fm[3], lead: fm[4] } : null, ...extra };
};

/* ── Layout helpers ───────────────────────────────────────────────────────
   Positions are scene units (≈ metres) in the same frame as the site model. */
const lineScale = (tpd) => clamp((tpd / 6500) ** (1 / 3), 0.6, 1);

/* ── Pyro line ────────────────────────────────────────────────────────── */
function kilnLine(pid, L, i, n, A) {
  const real = SITES[pid]?.KILN; // measured or published for this plant
  const f = lineScale(L.tpd);
  const z = i === 0 ? -104 : -78;
  const len = real?.len || Math.round(86 * f);
  const stages = real?.stages || L.stages;
  const kd = A.find((a) => a.id === `${pid}-kd-${L.id}`);
  const x0 = 4; // kiln inlet
  const fsEst = L.fs.est[L.fs.est.length - 1].v;
  const rpm = L.tags.find((t) => t.code === 'KLN_RPM').v;
  const bzt = L.tags.find((t) => t.code === 'BZT').v;
  const shellD = L.cams.shell.v;
  const dia = real?.dia || round(4.8 * f, 1);
  const residence = (1.77 * len * Math.sqrt(40)) / (2 * dia * rpm); // Sullivan: t = 1.77·L·√θ / (S·D·N); 3.5% slope is S = 2.0°
  const short = n > 1 ? ` · ${L.name}` : '';
  const kiln = {
    id: `kiln-${L.id}`, zone: 'kiln', model: 'kiln', name: `Rotary kiln${short}`, line: L.id, at: { x: x0 + len / 2, z }, dims: { len, dia, rpm: round(rpm, 2), slope: 3.5, hotEnd: 1 },
    assetId: kd?.id || null,
    spec: [['Rated clinker', `${L.tpd.toLocaleString('en-IN')} t/day`], [real ? 'Shell (published)' : 'Shell (typical)', `Ø ${dia} × ${len} m, 3.5% slope`], ['Preheater', `${stages}-stage`], ['Material residence', `${round(residence, 0)} min`]],
    deep: 'kiln',
    comps: [
      comp('shell', 'Shell & refractory lining', [
        sig('SHELL_DT', 'Hottest zone above baseline', '°C', shellD, null, 10, { src: 'soft', path: PATH.cam, sd: 1.2, rag: shellD >= 20 ? 'critical' : shellD > 10 ? 'warning' : 'normal' }),
        sig('SHELL_T', 'Peak shell temperature', '°C', Math.max(300, 235 + shellD * 5.5) + (bzt - 1430) * 0.25, null, 350, { basis: 'About 235 °C under a full coating, 300 °C elsewhere, 404 °C over bare brick', sd: 3 }),
        sig('COAT', 'Coating thickness (burning zone)', 'mm', clamp(150 - shellD * 5.5 - Math.max(0, bzt - 1445) * 1.2, 0, 200), 95, 200, { basis: 'Steady-state conduction through brick and coating', src: 'soft', sd: 4 }),
      ], ['Coating loss → hot spot → brick failure', 'Overheating, unstable feed chemistry or flame touching the wall', 'Red shell; unplanned kiln stop of several days', 'Recentre the flame, add shell cooling fans at the hot zone, steady LSF; plan brick repair', '12–30 days of slow rise; 30–120 min after a coating drop'], { part: 'shell' }),
      comp('burner', 'Main burner & flame', [
        lt(L, 'BZT', 'Burning-zone temperature'),
        sig('FLAME', 'Flame twist index', 'index', L.cams.flame.v, null, L.cams.flame.normalHi, { src: 'soft', path: PATH.cam, sd: 0.02 }),
        lt(L, 'CLR_SAT_C', 'Secondary air temperature'),
      ], ['Flame deflection or cooling burning zone', 'Worn burner tip, wet or coarse fuel, low secondary air', 'High free lime, rings, coating loss', 'Correct axial/radial air, check coal fineness, restore secondary air', '30–90 min'], { part: 'burner' }),
      comp('bed', 'Clinker bed (virtual sensor)', [
        sig('FCAO', 'Free lime, soft sensor', '%', fsEst, 0.5, 1.5, { src: 'soft', path: PATH.soft, sd: 0.08, kpi: 'q.fcaoInSpec', rag: fsEst > 2 ? 'critical' : fsEst > 1.5 || fsEst < 0.5 ? 'warning' : 'normal' }),
        sig('FCAO_LAB', 'Free lime, last lab result', '%', L.fs.lab[L.fs.lab.length - 1].v, 0.5, 1.5, { src: 'tag', path: PATH.lab, sd: 0.1, rag: L.fs.lab[L.fs.lab.length - 1].v > 2 ? 'critical' : L.fs.lab[L.fs.lab.length - 1].v > 1.5 ? 'warning' : 'normal' }),
        kp('q.c3s', pid, 'Clinker alite (C₃S)'),
      ], ['Under-burnt clinker', 'High LSF, low burning-zone temperature or too much feed', 'Free lime over 2%; expansion and lower 28-day strength', 'Trim feed 5%, add 1–2% burning-zone fuel; divert over 2.2% free lime', '1–6 h'], { part: 'bed' }),
      comp('drive', 'Girth gear & main drive', [...pm(kd), lt(L, 'KLN_TRQ_PCT', 'Drive torque')], ['Pinion or bearing wear', 'Misalignment, poor girth-gear lubrication, torque peaks from build-ups', 'Kiln stop of about 4 days if it breaks', 'Check alignment and spray lubrication; plan the bearing change', '2–8 weeks'], { part: 'drive', assetId: kd?.id }),
      comp('tyres', 'Tyres & support rollers', [
        lt(L, 'KLN_RPM', 'Kiln speed'),
        sig('CREEP', 'Tyre creep', 'mm/rev', 9 + wob(`${pid}${L.id}cr`, 0.6) + hrand(`${pid}${L.id}cr`) * 2, 5, 20, { src: 'tag', path: PATH.dcs, sd: 0.5, basis: 'Near zero the tyre grips the shell; above 25 mm it slips and wears' }),
        sig('ROLL_T', 'Roller bearing temperature', '°C', 54 + hrand(`${pid}${L.id}rt`) * 5 + wob(`${pid}${L.id}rt`, 0.4), 40, 65, { src: 'tag', path: PATH.dcs, sd: 0.8 }),
      ], ['Hot support-roller bearing', 'Thrust load from a skewed roller or lost cooling water', 'Forced slow-down, then stop', 'Relieve skew, check cooling water and oil film', '1–5 days'], { part: 'tyres' }),
      comp('inlet', 'Kiln inlet & gas analyser', [lt(L, 'KI_O2', 'Inlet O₂'), lt(L, 'KI_CO', 'Inlet CO'), lt(L, 'KI_NOX', 'Inlet NOx'), lt(L, 'KLN_FEED', 'Kiln feed')], ['Inlet ring / build-up', 'Sulphur and chlorine cycles condensing at the inlet', 'Rising draft, unstable feed, CO trips', 'Fire air cannons, check bypass, cut petcoke sulphur', '4–24 h'], { part: 'inlet' }),
    ],
  };
  const idf = A.find((a) => a.id === `${pid}-idf`);
  const hasIdf = idf && (n === 1 || i === 0);
  const c1 = L.tags.find((t) => t.code === 'PH_C1_TEMP');
  const pre = {
    id: `preheater-${L.id}`, zone: 'preheater', model: 'preheater', name: `Preheater & calciner${short}`, line: L.id, at: { x: x0 - 13 * f - 2, z }, dims: { stages, h: Math.round(96 * (0.55 + 0.45 * f)), w: Math.round(19 * f) },
    assetId: hasIdf ? idf.id : null,
    spec: [['Cyclone stages', String(stages)], ['Calciner', 'In-line (typical)'], ['Gas residence', '20–40 s'], ['Kiln feed', `${Math.round(L.tags.find((t) => t.code === 'KLN_FEED').v)} t/h`]],
    deep: 'preheater',
    comps: [
      comp('top', 'Top cyclones (C1)', [lt(L, 'PH_C1_TEMP'), lt(L, 'FALSE_AIR')], ['Poor heat exchange', 'False air at doors and flap valves, worn dip tubes', '3–7 kcal/kg more heat for each 1% of false air; leaks at the bottom stages cost most', 'Seal doors and flaps; O₂ survey stage by stage', 'days'], { part: 'top' }),
      comp('mid', 'Middle stages', [
        sig('MID_T', 'Mid-stage gas temperature', '°C', 620 + (c1.v - (c1.nlo + c1.nhi) / 2) * 1.4, 560, 680, { basis: 'Stage profile scaled from C1 exit temperature', sd: 6 }),
        sig('PH_DP', 'Preheater pressure drop', 'mmwc', 545 + (L.tags.find((t) => t.code === 'FALSE_AIR').v - 6) * 14 + wob(`${pid}${L.id}dp`, 5), 420, 640, { src: 'tag', path: PATH.dcs, sd: 8 }),
      ], ['Meal bypass', 'Worn splash boxes or stuck flap valves', 'Lower heat transfer, more fan power', 'Inspect splash boxes and flap counterweights', 'days'], { part: 'mid' }),
      comp('bottom', `Bottom cyclone (C${stages})`, [lt(L, 'PH_C5_DRFT', 'Cone draft'), lt(L, 'HOT_MEAL_CALC')], ['Cyclone blockage', 'Sticky meal from sulphur, chlorine and alkali cycles', 'Kiln stop of 8–24 h and a dangerous hot-meal clean-out', 'Raise air-cannon cadence, cut fuel sulphur, hold inlet O₂ at 2.0–2.5%', '48–72 h of slow rise; 10–45 min once the cone plugs'], { part: 'bottom' }),
      comp('calciner', 'Calciner & tertiary air', [lt(L, 'CALC_OUT_T'), lt(L, 'CLR_TAT_C')], ['Low calcination', 'Wet alternative fuel, low tertiary air temperature', 'Load moves to the kiln; free lime rises', 'Rebalance calciner fuel; restore tertiary air', '1–2 h'], { part: 'calciner' }),
      ...(hasIdf ? [comp('idfan', 'ID fan', [...pm(idf), kp('ef.phFan', pid, 'Fan power')], ['Fan imbalance or bearing wear', 'Dust build-up on blades, bearing fatigue', 'Whole kiln line stops', 'Clean and balance the impeller; plan the bearing change', '2–6 weeks'], { part: 'idfan', assetId: idf.id })] : []),
    ],
  };
  const clf = A.find((a) => a.id === `${pid}-clf`);
  const hasClf = clf && (n === 1 || i === 0);
  const rr = clamp(((L.cams.cooler.v - 22) / 48) * 100 + (L.tags.find((t) => t.code === 'CLR_FC_RATIO').v - 2.6) * 18, 0, 100);
  const cooler = {
    id: `cooler-${L.id}`, zone: 'cooler', model: 'cooler', name: `Clinker cooler${short}`, line: L.id, at: { x: x0 + len + 17 * f + 2, z }, dims: { len: Math.round(32 * f), w: round(9 * f, 1) },
    assetId: hasClf ? clf.id : null,
    spec: [['Type (typical)', 'Reciprocating grate'], ['Clinker residence', '20–40 min'], ['Clinker', `${Math.round(L.clinkerTpd / 24)} t/h`]],
    deep: 'cooler',
    comps: [
      comp('grate', 'Grate & clinker bed', [
        sig('REDRIVER', 'Red-river probability', '%', rr, null, 40, { src: 'soft', path: PATH.cam, dp: 0, sd: 3, kpi: 'p.redRiver', rag: rr >= 85 ? 'critical' : rr > 40 ? 'warning' : 'normal' }),
        lt(L, 'CLR_FC_RATIO'), sig('BEDVAR', 'Bed thermal variance', '°C σ', L.cams.cooler.v, null, 35, { src: 'soft', path: PATH.cam, sd: 1.5 }),
      ], ['Red river', 'Fine clinker segregates to one lane and is fluidised', 'Slow quench, lost heat, grate damage, weaker clinker', 'Slow fine-side grate, trim its fan 5–8%, thicken the bed', '30 min to 4 h'], { part: 'grate' }),
      comp('fans', 'Under-grate fans', [...pm(hasClf ? clf : null), sig('UG_P', 'Under-grate pressure, first zone', 'mbar', 47 + (L.tags.find((t) => t.code === 'CLR_FC_RATIO').v - 2.6) * 6 + wob(`${pid}${L.id}ug`, 0.6), 35, 60, { src: 'tag', path: PATH.dcs, sd: 1 })], ['Fan bearing wear', 'Dust ingress, imbalance', 'Lost cooling zone; hot clinker', 'Balance and re-grease; plan the change', '2–6 weeks'], { part: 'fans', assetId: hasClf ? clf.id : null }),
      comp('hood', 'Kiln hood & recuperation', [lt(L, 'CLR_SAT_C'), lt(L, 'CLR_TAT_C'), kp('p.coolerEff', pid)], ['Low heat recovery', 'Thin bed, too much cooling air', 'About 5 kcal/kg for each 50 °C of lost secondary air temperature', 'Deepen the bed, cut vent air', '30 min'], { part: 'hood' }),
      comp('breaker', 'Clinker breaker & exit', [lt(L, 'CLR_CLK_EXIT'), sig('BELT', 'Clinker belt mis-tracking', 'mm', L.cams.belt.v, null, 15, { src: 'soft', path: PATH.cam, sd: 1 })], ['Hot clinker on the belt', 'Under-cooled bed, large lumps', 'Belt damage and fire risk; hot cement mill', 'Cut feed, raise last-zone air', '10 min'], { part: 'breaker' }),
    ],
  };
  return [pre, kiln, cooler];
}

/* ── The rest of an integrated plant's process line ───────────────────── */
function rawSide(pid, L, A) {
  const vrm = A.find((a) => a.id === `${pid}-vrm`);
  const cfPct = L.tags.find((t) => t.code === 'CF1_LVL_PCT').v;
  return [
    {
      id: 'crusher', zone: 'crusher', model: 'crusher', name: 'Limestone crusher & cross-belt analyser', at: { x: -262, z: -160 }, dims: {},
      spec: [['Crusher (typical)', 'Double-rotor hammer, 1,000 t/h'], ['Feed', 'Captive mine, up to 1 m boulders'], ['Analyser', 'PGNAA, one reading a minute']],
      comps: [
        comp('rotor', 'Crusher rotor', [lt(L, 'CR1_TPH'), sig('CR_KW', 'Rotor power', 'kW', 620 + (L.tags.find((t) => t.code === 'CR1_TPH').v - 900) * 0.5 + wob(`${pid}crkw`, 12), 480, 760, { src: 'tag', path: PATH.mtr, sd: 14 })], ['Hammer wear', 'Abrasive silica in the feed', 'Coarser feed and lower mill output', 'Turn or replace hammers; check grate gap', '1–2 weeks'], { part: 'rotor' }),
        comp('analyser', 'Cross-belt analyser (PGNAA)', [lt(L, 'PGNAA1_LSF'), lt(L, 'PGNAA1_CAO')], ['Analyser drift', 'Source decay or belt load off range', 'Raw mix off target for hours', 'Standardise the analyser; compare with lab XRF', 'hours'], { part: 'analyser' }),
        comp('belt', 'Overland conveyor', [sig('BELT_V', 'Belt speed', 'm/s', 2.6 + wob(`${pid}bs`, 0.02), 2.4, 2.8, { src: 'tag', path: PATH.dcs, sd: 0.02 })], ['Belt tear or spillage', 'Tramp metal, misalignment', 'Feed to the raw mill stops', 'Vision alert, then stop and splice', 'minutes'], { part: 'belt' }),
      ],
    },
    {
      id: 'stacker', zone: 'crusher', model: 'stockpile', name: 'Pre-blending stockpile', at: { x: -222, z: -112 }, dims: { len: 84, w: 34, h: 13, mat: 'limestone' },
      spec: [['Method', 'Chevron stacking, bridge reclaiming'], ['Purpose', 'Evens out quarry chemistry before the mill']],
      comps: [
        comp('pile', 'Limestone pile', [kp('q.lsfSigma', pid)], ['Poor pre-blending', 'Short pile or end-cone effects', 'LSF swings the CF silo cannot hide', 'Finish the pile; reclaim the full face', 'days'], { part: 'pile' }),
        comp('machine', 'Stacker', [sig('STK_TPH', 'Stacking rate', 't/h', L.tags.find((t) => t.code === 'CR1_TPH').v * 0.98, 650, 1080, { basis: 'Follows crusher throughput', sd: 30 })], ['Slew or travel drive trips', 'Worn slew bearing, limit switch out of place', 'Uneven layers; the lime factor of the mix swings', 'Reset the limits, grease and measure the slew bearing', '1–5 days'], { part: 'machine' }),
      ],
    },
    {
      id: 'rawmill', zone: 'rawmill', model: 'vrm', name: 'Raw mill (VRM)', at: { x: -112, z: -112 }, dims: { r: 5.2, h: 30, mat: 'meal' }, assetId: vrm?.id || null,
      spec: [['Type (typical)', '4-roller vertical mill'], ['Drying gas', 'Preheater exhaust'], ['Residence', '3–8 min']],
      deep: 'mill',
      comps: [
        comp('table', 'Grinding table & bed', [lt(L, 'RM1_FEED_TPH'), lt(L, 'RM1_DP_MMWC')], ['Bed collapse', 'Dry or fine feed, low dam ring', 'Vibration trip', 'Add water, cut fan flow, raise the dam ring', '20–30 min'], { part: 'table' }),
        comp('rollers', 'Grinding rollers', [lt(L, 'RM1_VIB_MMS'), sig('HYD_P', 'Hydraulic pressure', 'bar', 118 + wob(`${pid}hyd`, 1.5), 100, 135, { src: 'tag', path: PATH.dcs, sd: 1.5 })], ['Roller wear', 'Quartz in correctives', 'Lower output, higher kWh/t', 'Hard-face or swap rollers in the next stop', '2–4 weeks'], { part: 'rollers' }),
        comp('classifier', 'Dynamic classifier', [sig('RES90', 'Residue on 90 µm', '%', 14.5 + wob(`${pid}r90`, 0.3) + hrand(`${pid}r90`), 11, 17, { src: 'tag', path: PATH.lab, sd: 0.4 })], ['Coarse raw meal', 'Low classifier speed or worn vanes', 'Harder to burn; free lime rises', 'Raise classifier speed', '1–6 h'], { part: 'classifier' }),
        comp('gearbox', 'Main gearbox', pm(vrm), ['Gear or thrust-bearing damage', 'Vibration shocks, contaminated oil', 'Raw mill down about 3 days; the kiln lives on silo stock', 'Oil analysis, endoscopy, planned overhaul', '3–8 weeks'], { part: 'gearbox', assetId: vrm?.id }),
      ],
    },
    {
      id: 'cfsilo', zone: 'cfsilo', model: 'silo', name: 'CF blending silo', at: { x: -60, z: -118 }, dims: { r: 10, h: 54, mat: 'meal', level: round(cfPct, 0), sectors: 7 },
      spec: [['Type', 'Controlled-flow, 7 sectors'], ['Transit', '4–6 h (kiln sees a raw-mix change after this)']],
      deep: 'silo',
      comps: [
        comp('stock', 'Raw-meal stock', [lt(L, 'CF1_LVL_PCT')], ['Low level', 'Raw mill stop longer than stock cover', 'Kiln feed swings', 'Hold 60–75%', 'hours'], { part: 'stock' }),
        comp('aeration', 'Aeration sectors', [lt(L, 'CF1_BLWR_BAR'), kp('q.hFactor', pid)], ['Clogged aeration pads', 'Wet compressed air', 'Dead zones; kiln-feed LSF variance triples', 'Repair the air dryer, clean pads on the weak sectors', '6–24 h'], { part: 'aeration' }),
      ],
    },
    {
      id: 'coalmill', zone: 'coalmill', model: 'vrm', name: 'Coal mill', at: { x: -6, z: -40 }, dims: { r: 3, h: 19, mat: 'coal', inert: 1 },
      spec: [['Type (typical)', 'Vertical mill with inert-gas drying'], ['Fuel', 'Coal and petcoke blend'], ['Trip limits', 'CO 500 ppm, oxygen 12%']],
      deep: 'mill',
      comps: [
        comp('table', 'Grinding table', [lt(L, 'CM_COAL_OUT_T')], ['Hot spot in the mill', 'Low feed with hot gas on', 'Smouldering', 'Cut hot gas; keep feed on; inert', '10–30 min'], { part: 'table' }),
        comp('rollers', 'Grinding rollers', [sig('CM_VIB', 'Mill vibration', 'mm/s', 2.1 + wob(`${pid}cmv`, 0.15) + hrand(`${pid}cmv`) * 0.4, 0, 3, { src: 'tag', path: PATH.dcs, sd: 0.15 })], ['Roller and table wear', 'Abrasive ash and tramp metal', 'Coarser coal, longer flame, free lime drifts', 'Measure the wear, reverse or hard-face the segments', '3–6 weeks'], { part: 'rollers' }),
        comp('classifier', 'Classifier & fine-coal bin', [lt(L, 'CM_CO_PPM'), sig('CM_O2', 'Oxygen in the mill gas', '% vol', 6.4 + wob(`${pid}cmo`, 0.25) + hrand(`${pid}cmo`) * 1.2, 3, 10, { src: 'tag', path: PATH.dcs, sd: 0.2, basis: 'Coal dust cannot explode below about 12% oxygen' }), kp('s.detHealth', pid)], ['Bin fire', 'Settled fine coal self-heating', 'Explosion risk; kiln loses fuel', 'Nitrogen or CO₂ inerting, empty the bin', '30–120 min'], { part: 'classifier' }),
        comp('gearbox', 'Main drive', [sig('CMILL_KW', 'Drive power', 'kW', (PW.power[pid].feeders.find((x) => x.key === 'coalmill')?.kw || 0), null, null, { src: 'tag', path: PATH.mtr, rag: 'normal', sd: 8 })], ['Thrust-bearing or gear damage', 'Water or coal dust in the oil', 'Coal mill down; the kiln runs only as long as the fine-coal bin lasts', 'Oil analysis, change the breather, book the overhaul', '3–8 weeks'], { part: 'gearbox' }),
      ],
    },
  ];
}

/* ── Shared by every plant ────────────────────────────────────────────── */
function finishing(pid, A, Y) {
  const p = byId[pid];
  const int = p.type === 'integrated';
  const ps = PR.state[pid];
  const out = [];
  const L0 = ps.lines[0];
  const clk = Y.silos[0];
  out.push({
    id: 'clksilo', zone: 'clksilo', model: 'silo', name: int ? 'Clinker silo' : 'Clinker storage', at: int ? { x: 162, z: -108 } : { x: -40, z: -110 }, dims: { r: int ? 15 : 13, h: int ? 42 : 36, mat: 'clinker', level: clk.pct, sectors: 0 },
    spec: [['Capacity', `${clk.capT.toLocaleString('en-IN')} t`], ['Stock', `${clk.stockT.toLocaleString('en-IN')} t`]], deep: 'silo',
    comps: [comp('stock', 'Clinker stock', [sig('CLK_PCT', 'Silo level', '%', clk.pct, 20, 92, { src: 'tag', path: PATH.dcs, dp: 0, sd: 1 }), kp('y.cover', pid)], ['Stock out or full silo', 'Kiln and mill plans out of step', 'Mill starves, or the kiln has to stop', 'Re-plan grinding and rakes', 'days'], { part: 'stock' }),
      comp('aeration', 'Extraction gates', [L0 ? sig('CLK_IN_T', 'Incoming clinker temperature', '°C', L0.tags.find((t) => t.code === 'CLR_CLK_EXIT').v, 60, 115, { src: 'tag', path: PATH.dcs, sd: 4 }) : null, kp('g.residence', pid)], ['Extraction gate jammed', 'Oversize clinker or a hot, sticky layer', 'Dead stock in the silo; cement mill feed starves', 'Close the spile bars, free the gate, inspect the liners', '2–12 h'], { part: 'aeration' })],
  });
  if (!int) {
    const [mo, gl] = ps.gu;
    out.push({
      id: 'clkyard', zone: 'clkyard', model: 'stockpile', name: 'Slag & clinker yard', at: { x: -150, z: -110 }, dims: { len: 100, w: 44, h: 12, mat: 'slag' },
      spec: [['Clinker from', byId[p.clinkerFrom]?.name || '—'], ['Slag / fly ash', 'Steel plants and power stations nearby']],
      comps: [comp('pile', 'Slag & clinker piles', [sig('SLAG_MOIST', mo.label, mo.unit, mo.v, mo.nlo, mo.nhi, { src: 'tag', path: PATH.lab, sd: mo.sd }), sig('SLAG_GLASS', gl.label, gl.unit, gl.v, gl.nlo, gl.nhi, { src: 'tag', path: PATH.lab, sd: gl.sd })], ['Wet or low-glass slag', 'Monsoon rakes, slow granulation at the steel plant', 'Mill output falls and PSC strength is at risk', 'Segregate the rake, blend down, use the dryer', '1–3 days'], { part: 'pile' }),
        comp('machine', 'Reclaimer & wagon tippler', [kp('y.cover', pid)], ['Scraper chain stretched or a flight lost', 'Worn pins and links, wet sticky slag', 'Mill feed starves; rakes wait and pay demurrage', 'Measure the chain, change worn links, tighten the take-up', '1–3 weeks'], { part: 'machine' })],
    });
  }
  // Cement mills
  const xs = ps.mills.length > 1 ? (ps.mills[0].kind === 'Ball mill' ? [47, 96] : [47, 77]) : [62]; // a ball mill's separator tower stands on its +x side
  ps.mills.forEach((M, i) => {
    const a = A.find((x) => x.id === `${pid}-cm-${M.id}`);
    const ball = M.kind === 'Ball mill';
    const mTph = ps.cementTph / ps.mills.length; // same source as the Cement output KPI
    const mvf = i === 0 ? A.find((x) => x.id === `${pid}-mvf`) : null;
    out.push({
      id: `mill-${M.id}`, zone: 'cementmill', model: ball ? 'ballmill' : 'vrm', name: `${M.name} (${M.kind})`, at: { x: xs[i], z: -20 }, dims: ball ? { len: 17, r: 2.4 } : { r: 4.2, h: 25, mat: 'cement' }, assetId: a?.id || null, line: M.id,
      spec: [['Type', M.kind], ['Grade now', M.grade], ['Residence', ball ? '15–30 min' : '5–15 min']], deep: 'mill',
      comps: [
        ball
          ? comp('chambers', 'Grinding chambers & media', [mt(M, 'TPH', null, mTph), mt(M, 'EXIT_TEMP')], ['Gypsum dehydration', 'Mill exit over 120 °C', 'False set at the customer', 'Cut feed 10–15%, restore water spray, add cooling air', '15 min'], { part: 'chambers' })
          : comp('table', 'Grinding table & bed', [mt(M, 'TPH', null, mTph), mt(M, 'EXIT_TEMP')], ['Bed instability', 'Dry fine feed', 'Vibration trip', 'Raise water and dam ring', '20–30 min'], { part: 'table' }),
        comp(ball ? 'separator' : 'classifier', 'High-efficiency separator', [mt(M, 'SEP_RPM'), mt(M, 'SEC')], ['Over-grinding', 'Separator too fast, worn guide vanes', '2–3 kWh/t for every 10 m²/kg of extra Blaine', 'Trim separator speed to the strength target', 'hours'], { part: ball ? 'separator' : 'classifier' }),
        comp(ball ? 'spray' : 'rollers', ball ? 'Water spray & ventilation' : 'Rollers & water injection', [mt(M, 'SPRAY_LPH'), ...(mvf ? pm(mvf, ['vib', 'brg']) : [])], ['Spray nozzle blocked', 'Scale in the lance', 'Hot cement; gypsum dehydrates', 'Switch to the standby lance; descale', '15 min'], { part: ball ? 'spray' : 'rollers' }),
        comp(ball ? 'drive' : 'gearbox', 'Main drive & gearbox', pm(a), ['Bearing or gear failure', 'Fatigue, contaminated oil, overload', 'Mill down about 2 days if it breaks, 16 h if planned', 'Book the bearing change in a low-tariff window', '1–6 weeks'], { part: ball ? 'drive' : 'gearbox', assetId: a?.id }),
      ],
    });
  });
  const cem = Y.silos.slice(1);
  const pos = cem.length === 3 ? [[121, -28], [139, -28], [130, -12]] : cem.length === 2 ? [[121, -20], [139, -20]] : [[130, -20]];
  cem.forEach((s, i) => out.push({
    id: `silo-${s.id}`, zone: 'cementsilo', model: 'silo', name: s.name, at: { x: pos[i][0], z: pos[i][1] }, dims: { r: 7, h: 44, mat: 'cement', level: s.pct, sectors: 0 },
    spec: [['Capacity', `${s.capT.toLocaleString('en-IN')} t`], ['Stock', `${s.stockT.toLocaleString('en-IN')} t`]], deep: 'silo',
    comps: [comp('stock', 'Cement stock', [sig('CEM_PCT', 'Silo level', '%', s.pct, 12, 95, { src: 'tag', path: PATH.dcs, dp: 0, sd: 1 }), i === 0 ? kp('q.p28Risk', pid) : null, i === 0 ? kp('q.giveaway', pid) : null], ['Release before proof', 'Dispatch on 3-day results only', 'Market complaint at 28 days', 'Hold lots the 28-day forecaster marks at risk', '27 days'], { part: 'stock' }),
      comp('aeration', 'Aeration & bulk loading', [kp('u.airP', pid)], ['Aeration fabric blocked', 'Wet air from a failed dryer', 'Cement sets on the silo floor; bulk loading slows', 'Drain the line, repair the dryer, change the fabric on weak sectors', '1–3 days'], { part: 'aeration' })],
  }));
  const packs = Y.bays.filter((b) => b.kind === 'bag');
  out.push({
    id: 'packing', zone: 'packing', model: 'packer', name: 'Packing plant', at: { x: 190, z: 30 }, dims: { n: Math.min(4, packs.length), w: 58, d: 32, h: 20 },
    spec: [['Packers', `${packs.length} rotary, 120 t/h each`], ['Bays loading now', `${Y.bays.filter((b) => b.state === 'loading').length} of ${Y.bays.length}`]],
    comps: [
      comp('packers', 'Rotary packers', ps.pack.map((t) => sig(t.code, t.label, t.unit, t.v, t.nlo, t.nhi, { src: 'tag', path: PATH.dcs, sd: t.sd })), ['Bag weight drift', 'Worn spout or load-cell drift', 'Giveaway or short weight', 'Re-tare the spout', 'minutes'], { part: 'packers' }),
      comp('loader', 'Truck loaders', [kp('y.dispatch', pid), kp('y.tat', pid)], ['Queue build-up', 'Loader or weighbridge down', 'Detention charges', 'Re-slot trucks, use the bulk bay', '30–60 min'], { part: 'loader' }),
      comp('dust', 'Bag filters', [kp('u.airP', pid)], ['Bags blinded or torn', 'Low pulse pressure, wet air, worn cages', 'Dust at the spouts; packers slow down', 'Restore pulse air, find the torn bag by dye test, change it', '1–7 days'], { part: 'dust' }),
    ],
  });
  return out;
}

function services(pid, A, Y) {
  const p = byId[pid];
  const st = PW.power[pid];
  const air = FAC.air(pid); const cool = FAC.cooling(pid); const em = FAC.emergency(pid); const wat = FAC.water(pid); const fire = FAC.fire(pid); const bld = FAC.buildings(pid);
  const cmp = A.find((a) => a.id === `${pid}-cmp`);
  const lab = bld.find((b) => b.id === 'LAB'); const ccr = bld.find((b) => b.id === 'CCR'); const adm = bld.find((b) => b.id === 'ADM');
  const cams = SEC.view(pid).cameras;
  const tl = p.power;
  return [
    {
      id: 'substation', zone: 'substation', model: 'substation', name: `${tl.gridKv} kV substation`, at: { x: -170, z: 40 }, dims: {}, spec: [['Contract demand', `${tl.cmdKva.toLocaleString('en-IN')} kVA`], ['Incoming', `${tl.gridKv} kV`], ['Plant load', `${round(st.loadMw, 1)} MW`]],
      comps: [
        comp('trafo', 'Main transformer', [kp('pw.trafo', pid), sig('WTI', 'Winding temperature', '°C', 52 + st.trafoLoad * 0.38, 30, 95, { basis: 'Rises with load', src: 'tag', path: PATH.mtr, sd: 0.8 })], ['Winding overheating', 'Overload, failed cooling fans', 'Whole plant loses grid power', 'Start fans, shed a mill, take an oil sample', 'hours'], { part: 'trafo' }),
        comp('switch', 'Incomer & 15-min demand', [kp('pw.md', pid), kp('pw.thd', pid), kp('u.voltUnbal', pid)], ['Demand breach', 'Mills restarted together in the peak slot', 'Penalty on the monthly bill', 'Shed cement mill 2 first', '15 min'], { part: 'switch' }),
        comp('apfc', 'Capacitor bank (APFC)', [kp('pw.pf', pid)], ['Capacitor step failed', 'Harmonics from large drives', 'About 1% on unit charges per 0.01 of power factor', 'Add a detuned step', 'days'], { part: 'apfc' }),
      ],
    },
    {
      id: 'compressors', zone: 'utility', model: 'compressors', name: 'Compressor house', at: { x: -102, z: 40 }, dims: { n: Math.min(5, air.comps.length) }, assetId: cmp?.id || null, spec: [['Compressors', `${air.comps.length} (1 standby)`], ['Header set point', '6.5 bar'], ['Cost of leaks', `₹${air.leakCostLakhYr} lakh/year (estimate)`]],
      comps: [
        comp('units', 'Screw compressors', [...pm(cmp), sig('AIR_KW', 'Power', 'kW', air.kw, null, null, { src: 'tag', path: PATH.mtr, rag: 'normal', sd: 6 })], ['Air-end wear', 'Poor oil, high suction temperature', 'Low header pressure; bag filters stop cleaning', 'Service in rotation using the standby', '2–8 weeks'], { part: 'units', assetId: cmp?.id }),
        comp('header', 'Air header & leaks', [kp('u.airP', pid), kp('u.airLeak', pid), kp('u.airSpec', pid)], ['Leaks', 'Hoses, valves and pulse lines', 'Paying to compress air that escapes', 'Ultrasonic leak round on the steady-load window', 'weeks'], { part: 'header' }),
      ],
    },
    {
      id: 'cooling', zone: 'utility', model: 'coolingtower', name: 'Cooling towers', at: { x: -74, z: 40 }, dims: { n: Math.min(4, cool.towers.length) }, spec: [['Towers', String(cool.towers.length)], ['Wet bulb', `${cool.wetBulb} °C`]],
      comps: [comp('fan', 'Fans & fill', [kp('u.ctApproach', pid), kp('u.cwSupply', pid)], ['Fouled fill', 'High cycles, poor dosing', 'Hot lube oil; gearbox temperatures climb', 'Blow down, clean fill, run all fans', 'days'], { part: 'fan' }), comp('basin', 'Basin & pumps', [kp('u.cwCoc', pid), kp('u.cwPumpKw', pid)], ['Pump cavitation or scaled strainer', 'Low basin level, scale from high cycles', 'Less water to the drives; oil temperatures climb', 'Clean the strainer, correct the level, blow down', '6–48 h'], { part: 'basin' })],
    },
    // Only what the plant owns: a site with no captive, waste-heat or solar power gets no power block.
    ...(tl.cppMw || tl.whrsMw || tl.solarMw ? [{
      id: 'energy', zone: 'energy', model: 'power', name: tl.cppMw && tl.whrsMw ? 'Captive power & waste heat' : tl.cppMw ? 'Captive power' : tl.whrsMw ? 'Waste-heat power' : 'Solar field', at: { x: -20, z: 62 }, dims: { cpp: tl.cppMw, whrs: tl.whrsMw, solar: tl.solarMw }, spec: [['Captive', tl.cppMw ? `${tl.cppMw} MW${tl.cppOnline ? '' : ' (not running)'}` : 'none'], ['Waste heat', tl.whrsMw ? `${tl.whrsMw} MW` : 'none'], ['Solar', `${tl.solarMw} MW`]],
      comps: [
        ...(tl.cppMw || tl.whrsMw ? [comp('turbine', 'Turbine hall', [sig('GEN_MW', 'Own generation', 'MW', st.supply.CPP + st.supply.WHRS, null, null, { src: 'tag', path: PATH.mtr, rag: 'normal', sd: 0.2 }), kp('ds.cppHeatRate', pid)], ['Turbine trip', 'Grid dip or low steam', 'Import jumps; demand penalty risk', 'Shed ranked loads, restart on house load', 'seconds'], { part: 'turbine' })] : []),
        ...(tl.whrsMw ? [comp('boiler', 'Waste-heat boilers', [kp('e.whrs', pid)], ['Boiler fouling', 'Sticky dust on tubes', 'Steam falls and fan power rises', 'Soot-blow more often; check the bypass damper', 'days'], { part: 'boiler' })] : []),
        ...(tl.solarMw ? [comp('solar', 'Solar field', [kp('ds.solarPr', pid), kp('e.green', pid)], ['Soiling', 'Cement dust on panels', 'Lower free power', 'Bring cleaning forward', 'weeks'], { part: 'solar' })] : []),
      ],
    }] : []),
    {
      id: 'ccr', zone: 'ccr', model: 'ccr', name: 'Control room & quality lab', at: { x: 40, z: 70 }, dims: {}, spec: [['Lab', p.lab], ['UPS', `${em.upsMin} min`]],
      comps: [
        comp('dcs', 'Control room & servers', [sig('CCR_T', 'Room temperature', '°C', ccr.temp, ccr.band[0], ccr.band[1], { src: 'tag', path: PATH.bms, sd: 0.2 }), kp('d.completeness', pid), kp('d.latency', pid)], ['Data feed stall', 'Server patch, full disk, WAN cut', 'Models pause because inputs are stale', 'Edge buffers and replays; restart the connector', 'minutes'], { part: 'dcs' }),
        comp('xrf', 'XRF / XRD room', [sig('LAB_T', 'Room temperature', '°C', lab.temp, lab.band[0], lab.band[1], { src: 'tag', path: PATH.bms, sd: 0.15 }), kp('l.crmDrift', pid), kp('l.tat', pid)], ['XRF calibration drift', 'Worn grinding media, room off 22 °C', 'Raw mix is over-corrected; free lime rises 6 h later', 'Pause the bias transfer; fused-bead and reference check', '3–6 h'], { part: 'xrf' }),
      ],
    },
    { id: 'admin', zone: 'admin', model: 'office', name: 'Administration block', at: { x: 100, z: 110 }, dims: { w: 48, d: 22, h: 12 }, spec: [['Occupancy', `${adm.occupancy} people`]], comps: [comp('hvac', 'Chiller & AHUs', [kp('b.hvacKw', pid), kp('b.cop', pid), kp('b.zonesInBand', pid)], ['Low chiller efficiency', 'Fouled condenser', 'Higher HVAC power', 'Clean the condenser; reset chilled water', 'weeks'], { part: 'hvac' })] },
    {
      id: 'water', zone: 'water', model: 'water', name: 'Water treatment', at: { x: -120, z: 120 }, dims: {}, spec: [['Discharge', 'Zero liquid discharge'], ['Use', `${wat.dailyM3} m³/day`]],
      comps: [comp('ponds', 'ETP / STP ponds', [kp('u.stpBod', pid), kp('u.reuse', pid), kp('u.waterUse', pid)], ['High BOD', 'Aeration blower down', 'Consent breach', 'Start the standby blower', 'hours'], { part: 'ponds' })],
    },
    {
      id: 'stack', zone: 'water', model: 'stack', name: p.type === 'integrated' ? 'Main stack & CEMS' : 'Mill stack & CEMS', at: p.type === 'integrated' ? { x: -40, z: -140 } : { x: 96, z: -62 }, dims: { h: p.type === 'integrated' ? 108 : 46 }, spec: [['Dust limit', '30 mg/Nm³'], ...(p.type === 'integrated' ? [['NOx limit', '800 mg/Nm³']] : [])],
      comps: [comp('cems', 'Continuous emission monitor', [kp('u.stackPm', pid), kp('u.nox', pid)], ['Dust excursion', 'Weak bag-filter pulsing, torn bags', 'Consent breach reported online to CPCB', 'Restore pulse air; isolate the leaking chamber', '1–4 h'], { part: 'cems' })],
    },
    {
      id: 'gate', zone: 'gate', model: 'gate', name: 'Gate & weighbridges', at: { x: 200, z: 140 }, dims: { n: Y.weighbridges.length }, spec: [['Weighbridges', `${Y.weighbridges.filter((w) => w.state === 'online').length} of ${Y.weighbridges.length} online`], ['Trucks on site', String(Math.round(Y.trucksIn))]],
      comps: [comp('anpr', 'Number-plate cameras', [sig('ANPR', 'Plate read rate', '%', mean(Y.gates.map((g) => g.anprRead)), 95, 100, { src: 'soft', path: PATH.cam, sd: 0.3 }), sig('CAMS', 'Gate cameras online', '%', (cams.filter((c) => ['GATE', 'WB'].includes(c.zoneId) && c.state !== 'offline').length / Math.max(1, cams.filter((c) => ['GATE', 'WB'].includes(c.zoneId)).length)) * 100, 95, 100, { src: 'tag', path: PATH.cam, dp: 0, sd: 0 })], ['Plate not read', 'Dirty dome, headlight glare or a broken plate', 'Trucks are typed in by hand; the gate queue grows', 'Clean the dome, turn the infra-red lamp, re-aim the camera', 'same day'], { part: 'anpr' }),
        comp('wb', 'Weighbridges', [kp('y.wbUtil', pid), kp('y.queue', pid), kp('y.tat', pid)], ['Weighbridge down', 'Calibration or load-cell fault', 'Truck queue and detention charges', 'Use the inbound bridge for gross weights', 'minutes'], { part: 'wb' }),
        comp('yard', 'Holding yard', [kp('y.queue', pid), kp('y.detention', pid)], ['Yard full, line on the road', 'Lorries called faster than bays come free, or a bay standing idle', 'Detention charges and a blocked public road', 'Open the idle bay, call by bay, move the slot of lorries still on the way', 'within the hour'], { part: 'yard' })],
    },
    {
      id: 'firestation', zone: 'firestation', model: 'pumps', name: 'Fire pump house', at: { x: -40, z: 130 }, dims: {}, spec: [['Pumps', 'Electric, diesel and jockey'], ['Detectors', String(fire.detectors)]],
      comps: [comp('pumps', 'Fire pumps & ring main', [kp('s.hydrantP', pid), kp('s.detHealth', pid), kp('s.impairments', pid)], ['Low ring-main pressure', 'Leaking hydrant valve', 'Fire cover is impaired', 'Isolate the leak; post a fire watch', 'minutes'], { part: 'pumps' })],
    },
  ];
}

// Area number and machine code, in the style cement plants number their equipment.
// These are typical codes for the demo, not Sagar's own tag list.
const CODE = { crusher: '211-CR', stacker: '221-SR', clkyard: '221-YD', rawmill: '331-RM', rabh: '351-BF', cfsilo: '341-BS', preheater: '421-PH', kiln: '431-KL', cooler: '441-CL', coalmill: '461-FM', clksilo: '481-CS', mill: '531-CM', silo: '621-SL', packing: '641-PK', substation: '811-SS', compressors: '821-AC', cooling: '831-CT', energy: '841-PP', whr: '842-WH', solar: '843-PV', ccr: '851-QC', water: '861-WT', stack: '871-ST', admin: '911-AB', gate: '921-WB', firestation: '931-FP' };
const codeOf = (id) => { const k = id.split('-')[0]; const n = /(\d+)$/.exec(id); return `${CODE[k] || '900-EQ'}${n ? n[1] : 1}`; };

/** Everything in a plant the twin can open, in material order. */
function list(pid) {
  const A = ASSETS.list(pid);
  const Y = YARD.view(pid);
  const lines = [...PR.state[pid].lines].sort((a, b) => b.tpd - a.tpd);
  const pyro = lines.flatMap((L, i) => kilnLine(pid, L, i, lines.length, A));
  const raw = lines.length ? rawSide(pid, lines[0], A) : [];
  const all = [...raw, ...pyro, ...finishing(pid, A, Y), ...services(pid, A, Y)];
  const eq = SITES[pid] ? SITES[pid].apply(all, { comp, sig, kp, wob, PATH, L: lines[0] }) : all;
  return eq.map((e) => {
    const a = A.find((x) => x.id === e.assetId);
    return { ...e, code: codeOf(e.id), rag: worst(e.comps.map((c) => c.rag)), health: a ? a.health : null, daysToFailure: a && !a.beyondYear ? a.daysToFailure : null };
  });
}

const scenarioActive = (pid) => SC.active.filter((a) => a.plant === pid && a.level > 0.1).map((a) => a.key);

module.exports = { list, PATHS, worst, scenarioActive };
