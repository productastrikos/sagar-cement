// Smart-factory signal core: one mean-reverting signal per facility, utility,
// yard, security and EHS KPI, per plant. Scenarios F1–F8 push biases into
// these signals (targets 'f:<key>'); the entity views (facility.js, yard.js,
// security.js) are derived from them, so a KPI card, its drawer and the page
// tables all tell the same story.

const { PLANTS } = require('../domain/plants');
const { nominal, isInt } = require('../domain/site');
const SC = require('./scenarios');
const { ar1, clamp, istHour } = require('./util');

// key: [sd, phi, lo, hi, diurnal amplitude (fraction of nominal or absolute when abs=true), abs]
const SPEC = {
  zonesInBand: [0.6, 0.85, 0, 100], labTemp: [0.1, 0.8, 15, 35], labRh: [1.2, 0.8, 10, 95], ccrTemp: [0.15, 0.8, 15, 35], mccTemp: [0.35, 0.85, 18, 48, 1.4, true],
  hvacKw: [0.02, 0.85, 0, null, 0.14], chillerCop: [0.06, 0.85, 1.5, 7], airP: [0.025, 0.8, 4, 8], airSpec: [0.002, 0.85, 0.08, 0.3], airLeak: [0.5, 0.9, 0, 60], airKw: [0.015, 0.85, 0, null],
  ctApproach: [0.15, 0.85, 0.5, 15, 0.6, true], cwSupply: [0.25, 0.85, 20, 45, 1.6, true], cwCoc: [0.08, 0.9, 1, 9], cwPumpKw: [0.01, 0.85, 0, null],
  dgReady: [0, 0.5, 0, 100], dgFuel: [0.15, 0.97, 5, 100], voltUnbal: [0.06, 0.8, 0, 6], upsMin: [0.4, 0.9, 0, 90],
  waterUse: [0.003, 0.85, 0, 1], stpBod: [0.6, 0.85, 2, 60], reuse: [0.5, 0.85, 40, 100], stackPm: [0.8, 0.8, 2, 120], nox: [12, 0.8, 100, 1400],
  hydrantP: [0.04, 0.8, 0, 12], detHealth: [0.08, 0.9, 80, 100], impairments: [0, 0.5, 0, 20], hotWork: [0.3, 0.9, 0, 30],
  trucksIn: [0.04, 0.8, 0, null], tat: [2.5, 0.85, 30, 400], queue: [0.8, 0.8, 0, 120], wbUtil: [2, 0.8, 0, 100], dispatchT: [0.02, 0.85, 0, null], detention: [0.06, 0.85, 0, 20], coverMin: [0.12, 0.95, 0, 40],
  camOnline: [0.25, 0.85, 50, 100], aiEvents: [2, 0.85, 0, 400], ppe: [0.5, 0.85, 50, 100], intrusions: [0, 0.5, 0, 20], patrol: [0.8, 0.9, 40, 100],
  assetHealth: [0.4, 0.92, 40, 100], openWo: [1, 0.95, 0, 400], ltiFree: [0, 1, 0, 5000],
};
const REL = new Set(['hvacKw', 'airKw', 'cwPumpKw', 'trucksIn', 'dispatchT']); // sd is a fraction of nominal

const sig = {};
const nom = {};

const dayShape = (h) => Math.sin(((h - 8) / 24) * 2 * Math.PI); // warmest ≈ 14:00

function target(pid, k, h) {
  const n = nom[pid][k];
  if (n == null) return null;
  const [, , , , amp, abs] = SPEC[k];
  const di = amp ? (abs ? amp : n * amp) * dayShape(h) : 0;
  return n + di + SC.bias(pid, null, `f:${k}`) * (REL.has(k) ? n : 1);
}

function init() {
  const h = istHour();
  for (const p of PLANTS) {
    nom[p.id] = nominal(p.id);
    sig[p.id] = {};
    for (const k of Object.keys(SPEC)) { const t = target(p.id, k, h); if (t != null) sig[p.id][k] = t; }
  }
}

function tick() {
  const h = istHour();
  for (const p of PLANTS) {
    const s = sig[p.id];
    for (const [k, [sd, phi, lo, hi]] of Object.entries(SPEC)) {
      const t = target(p.id, k, h);
      if (t == null) continue;
      const sigma = REL.has(k) ? sd * nom[p.id][k] : sd;
      s[k] = clamp(ar1(s[k], t, sigma, phi), lo ?? -Infinity, hi ?? Infinity);
    }
  }
}

/** Live value of a signal; integer-valued counts are rounded. */
const INT = new Set(['impairments', 'hotWork', 'trucksIn', 'queue', 'aiEvents', 'intrusions', 'openWo', 'ltiFree']);
function get(pid, k) {
  const v = sig[pid]?.[k];
  if (v == null) return null;
  return INT.has(k) ? Math.round(v) : v;
}

/** Nominal daily shape for a signal, so KPI history follows the live model (registry hourFn). */
function hourFn(k) {
  const [, , , , amp, abs] = SPEC[k];
  if (!amp) return undefined;
  return (pid, hh) => { const n = nom[pid]?.[k] ?? nominal(pid)[k]; return n + (abs ? amp : n * amp) * dayShape(hh); };
}

module.exports = { init, tick, get, hourFn, sig, nom, SPEC, isInt };
