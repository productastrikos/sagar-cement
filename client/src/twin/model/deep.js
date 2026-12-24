// What happens inside the machine: profiles along the kiln, the preheater
// stages, the cooler grate, the mill's product and a silo's stock.
//
// These are calculated, not measured. The shapes are the textbook ones for each
// machine; their end points are pinned to the live signals (burning-zone
// temperature, free lime, C₃S, exit temperatures), so they move with the plant
// and with the what-if. The page labels them as calculated.
import { clamp, lerp } from './signals';
import { COEF } from './whatif';

const sg = (eq, cmp, id, d) => { const s = eq?.comps.find((c) => c.id === cmp)?.signals.find((x) => x.id === id); return s?.v ?? d; };
const any = (eq, id, d) => { for (const c of eq?.comps || []) { const s = c.signals.find((x) => x.id === id); if (s?.v != null) return s.v; } return d; };
/** Smooth curve through [x, y] knots (x in 0..1). */
function curve(knots) {
  return (u) => {
    let i = 0; while (i < knots.length - 2 && u > knots[i + 1][0]) i++;
    const [x0, y0] = knots[i]; const [x1, y1] = knots[i + 1]; const t = clamp((u - x0) / (x1 - x0 || 1), 0, 1);
    return lerp(y0, y1, t * t * (3 - 2 * t));
  };
}
const sample = (f, max, n = 60) => Array.from({ length: n + 1 }, (_, i) => [(i / n) * max, f(i / n)]);

/* ── Rotary kiln ────────────────────────────────────────────────────────── */
/**
 * Shell temperature at length fraction u (0 = feed end) and angle a (0–1). The hot spot is where coating is thin.
 * Coated burning zone 180–260 °C, transition zone 200–300 °C. A full coating loss (30 °C on the scanner's
 * baseline signal) brings the spot to about 400 °C, which is what heat flow gives for bare magnesia-spinel brick.
 */
export function shellTemp(hot, bzt) {
  const base = curve([[0, 190], [0.2, 215], [0.42, 260], [0.58, 300], [0.68, 262], [0.8, 235], [0.92, 252], [1, 230]]);
  return (u, a = 0.3) => {
    const tyre = [0.1, 0.45, 0.82].some((t) => Math.abs(u - t) < 0.014) ? -70 : 0;
    const d = Math.hypot((u - 0.76) / 0.075, Math.min(Math.abs(a - 0.3), 1 - Math.abs(a - 0.3)) / 0.2);
    return base(u) + (bzt - 1430) * COEF.bztShell[0] * (u > 0.65 ? 1 : 0) + Math.max(0, hot) * 5.5 * Math.exp(-d * d) + tyre;
  };
}
function kiln(eq, st) {
  const len = eq.dims.len; const bzt = st.bzt ?? sg(eq, 'burner', 'BZT', 1440); const f = st.fcao ?? sg(eq, 'bed', 'FCAO', 1.1); const c3s = st.c3s ?? any(eq, 'q.c3s', 58); const hot = st.shell ?? sg(eq, 'shell', 'SHELL_DT', 4);
  const mat = curve([[0, 865], [0.25, 905], [0.5, 1140], [0.68, 1310], [0.88, bzt], [1, bzt - 95]]);
  const gas = curve([[0, 1080], [0.3, 1290], [0.6, 1690], [0.84, 2020 + (bzt - 1440)], [0.93, 1900], [1, any(eq, 'CLR_SAT_C', 1040)]]);
  const cao = curve([[0, 34], [0.25, 50], [0.42, 40], [0.62, 17], [0.88, f * 1.06], [1, f]]);
  const c2s = curve([[0, 2], [0.25, 9], [0.62, 52], [0.88, Math.max(8, 77 - c3s)], [1, Math.max(8, 76 - c3s)]]);
  const c3 = curve([[0, 0], [0.62, 0], [0.7, 6], [0.88, c3s * 0.99], [1, c3s]]);
  const liq = curve([[0, 0], [0.58, 0], [0.68, 16], [0.88, 25], [1, 18]]); // peak 22–27% is normal; above 27% clinker sticks and rings form
  const sh = shellTemp(hot, bzt);
  return {
    title: 'Inside the kiln', x: { label: 'Distance from the feed end', unit: 'm', max: len, zones: [[0, 0.3, 'Last calcining'], [0.3, 0.62, 'Heating up'], [0.62, 0.94, 'Burning'], [0.94, 1, 'Cooling']] },
    charts: [
      { title: 'Temperature', unit: '°C', dp: 0, series: [{ name: 'Gas', tone: 'danger', pts: sample(gas, len) }, { name: 'Material', tone: 'warning', pts: sample(mat, len) }, { name: 'Shell (outside)', tone: 'info', pts: sample((u) => sh(u, 0.3), len) }] },
      { title: 'What the material is made of', unit: '%', dp: 1, series: [{ name: 'Lime not yet combined', tone: 'danger', pts: sample(cao, len) }, { name: 'Belite (C₂S)', tone: 'teal', pts: sample(c2s, len) }, { name: 'Alite (C₃S)', tone: 'accent', pts: sample(c3, len) }, { name: 'Liquid phase', tone: 'faint', pts: sample(liq, len) }] },
    ],
    read: f > 1.5 ? `Lime is still uncombined at the outlet (${f.toFixed(2)}% against a 1.5% target). A hotter or longer burning zone, or less lime in the raw mix, closes the gap.` : `Lime is well combined at the outlet (${f.toFixed(2)}%), with ${c3s.toFixed(0)}% alite to give strength.`,
    pins: 'Burning-zone temperature, free lime, C₃S, secondary air and the shell scanner',
  };
}

/* ── Preheater ──────────────────────────────────────────────────────────── */
function preheater(eq, st) {
  const n = eq.dims.stages; const top = any(eq, 'PH_C1_TEMP', 300); const calc = any(eq, 'HOT_MEAL_CALC', 93); const out = any(eq, 'CALC_OUT_T', 880); const fa = st.falseAir ?? any(eq, 'FALSE_AIR', 6);
  const g = curve([[0, top], [0.45, 640], [0.8, 820], [1, out]]); const m = curve([[0, top - 60], [0.45, 560], [0.8, 745], [1, out - 30]]); const c = curve([[0, 0], [0.55, 3], [0.8, 28], [1, calc]]);
  const pts = (f) => Array.from({ length: n }, (_, i) => [i + 1, f(i / (n - 1))]);
  return {
    title: 'Stage by stage', x: { label: 'Cyclone stage, top to bottom', unit: '', max: n, min: 1, int: true, tick: (v) => `C${Math.round(v)}` },
    charts: [
      { title: 'Temperature', unit: '°C', dp: 0, series: [{ name: 'Gas (rising)', tone: 'danger', pts: pts(g) }, { name: 'Meal (falling)', tone: 'warning', pts: pts(m) }] },
      { title: 'Lime freed from limestone (calcination)', unit: '%', dp: 0, series: [{ name: 'Calcination', tone: 'accent', pts: pts(c) }] },
    ],
    read: `Gas leaves the top at ${Math.round(top)} °C. False air is ${fa.toFixed(1)}%, which costs about ${Math.round(fa * COEF.faShc[0])} kcal for every kg of clinker. A leak at the bottom stage costs about five times as much as one at the top.`,
    pins: 'Top-cyclone exit temperature, calciner exit temperature, hot-meal calcination',
  };
}

/* ── Cooler ─────────────────────────────────────────────────────────────── */
function cooler(eq, st) {
  const len = eq.dims.len; const rr = st.redRiver ?? any(eq, 'REDRIVER', 10); const exit = any(eq, 'CLR_CLK_EXIT', 105); const sat = any(eq, 'CLR_SAT_C', 1040); const k = clamp(rr / 100, 0, 1);
  const coarse = curve([[0, 1350], [0.18, 820], [0.45, 420], [0.75, 190], [1, exit]]); const fine = curve([[0, 1350], [0.18, 820 + 330 * k], [0.45, 420 + 480 * k], [0.75, 190 + 330 * k], [1, exit + 110 * k]]);
  const air = curve([[0, sat], [0.25, sat * 0.72], [0.5, 380], [0.8, 210], [1, 120]]);
  return {
    title: 'Along the grate', x: { label: 'Distance from the kiln outlet', unit: 'm', max: len, zones: [[0, 0.35, 'Heat recovery'], [0.35, 0.7, 'Mid air / waste heat'], [0.7, 1, 'Vent']] },
    charts: [{ title: 'Temperature', unit: '°C', dp: 0, series: [{ name: 'Clinker, coarse side', tone: 'warning', pts: sample(coarse, len) }, { name: 'Clinker, fine side', tone: 'danger', pts: sample(fine, len) }, { name: 'Air leaving the bed', tone: 'info', pts: sample(air, len) }] }],
    read: rr > 40 ? `The fine side is running hotter than the coarse side: red-river probability ${Math.round(rr)}%.` : `Both sides cool evenly: red-river probability ${Math.round(rr)}%.`,
    pins: 'Secondary air temperature, clinker exit temperature, cooler camera',
  };
}

/* ── Mills: product size curve ──────────────────────────────────────────── */
function mill(eq, st) {
  const mat = eq.dims.mat || 'cement'; const blaine = st.blaine ?? 330;
  // Rosin–Rammler: share passing = 1 − exp(−(d/d′)^n). d′ falls as fineness rises.
  const d63 = mat === 'meal' ? 45 : mat === 'coal' ? 40 : clamp(5600 / blaine, 11, 26); const n = mat === 'meal' ? 0.95 : 1.02;
  const p = (d, x = d63) => 100 * (1 - Math.exp(-((d / x) ** n))); const L0 = Math.log10(1); const L1 = Math.log10(200);
  const pts = (x) => Array.from({ length: 61 }, (_, i) => { const l = lerp(L0, L1, i / 60); return [l, p(10 ** l, x)]; });
  const band = p(30) - p(3);
  return {
    title: 'What leaves the mill', x: { label: 'Particle size', unit: 'µm', min: L0, max: L1, tick: (v) => String(Math.round(10 ** v)), ticks: [0, 0.477, 1, 1.477, 2, 2.3], show: (v) => `${(10 ** v).toFixed(10 ** v < 10 ? 1 : 0)} µm`, zones: mat === 'cement' ? [[Math.log10(3) / L1, Math.log10(30) / L1, 'Strength-giving 3–30 µm']] : [] },
    charts: [{ title: 'Share finer than this size', unit: '%', dp: 1, series: [{ name: 'Product now', tone: 'accent', pts: pts(d63) }, { name: 'Target', tone: 'faint', pts: pts(mat === 'cement' ? 5600 / 325 : d63 * 0.96) }] }],
    read: mat === 'cement' ? `${band.toFixed(0)}% of the cement is in the 3–30 µm band that gives 28-day strength. Every extra 10 m²/kg of Blaine costs 2–3 kWh/t.` : mat === 'meal' ? `${(100 - p(90)).toFixed(0)}% stays on a 90 µm sieve (normal 10–18%). Coarser raw meal is harder to burn.` : `${(100 - p(90)).toFixed(0)}% stays on a 90 µm sieve. Coal is fine at 8–12%; petcoke burns slowly and needs 2–3%.`,
    pins: mat === 'cement' ? 'Blaine from the last seven days of batches' : 'Typical fineness for this mill',
  };
}

/* ── Silos: how long material stays ─────────────────────────────────────── */
function silo(eq) {
  const lvl = eq.dims.level ?? 60; const blend = eq.dims.sectors > 0; const N = blend ? 3 : 8; const unit = blend ? 'h' : 'days'; const mean = blend ? 5 * (lvl / 65) : eq.dims.mat === 'clinker' ? any(eq, 'y.cover', 6) || 6 : 3 * (lvl / 70); const max = mean * 3;
  let fact = 1; for (let i = 2; i < N; i++) fact *= i;
  const e = (t) => (100 / mean) * ((N ** N) / fact) * (t / mean) ** (N - 1) * Math.exp((-N * t) / mean);
  return {
    title: 'How long material stays', x: { label: 'Time in the silo', unit, max },
    charts: [{ title: 'Share leaving at each age', unit: `% per ${blend ? 'hour' : 'day'}`, dp: 1, series: [{ name: 'Leaving now', tone: 'accent', pts: sample((u) => e(u * max), max) }] }],
    read: blend ? `A raw-mix change made now reaches the kiln over the next ${Math.round(mean * 0.5)}–${Math.round(mean * 1.8)} hours. The blending silo smooths it on the way.` : `At ${Math.round(lvl)}% full, material spends about ${mean.toFixed(1)} days here before it moves on.`,
    pins: 'Silo level and stock cover',
  };
}

const MODELS = { kiln, preheater, cooler, mill, silo };
export const deepOf = (eq, st = {}) => (eq?.deep && MODELS[eq.deep] ? MODELS[eq.deep](eq, st) : null);
/** Value of a series at x, by straight-line interpolation. */
export function at(pts, x) {
  let i = 0; while (i < pts.length - 2 && x > pts[i + 1][0]) i++;
  const [a, b] = [pts[i], pts[i + 1]]; return lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0] || 1), 0, 1));
}
