// The twin's time machine: past, now and forecast for every KPI the zones use.
//
// History comes from the same store as the KPI drawers (kpi/history) and the
// forecast from the same model (kpi/forecast, with its 95% band), using the
// same buckets, so scrubbing the twin and opening a drawer show one story.

const { byId } = require('../domain/plants');
const { byKpi } = require('../kpi/registry');
const HIST = require('../kpi/history');
const { forecast } = require('../kpi/forecast');
const SC = require('../sim/scenarios');
const { round, mean, HOUR, DAY } = require('../sim/util');

// Same shapes as the drawer horizons (kpi/insight HZ).
const TF = {
  '24H': { src: 'hourly', n: 24, b: 1, steps: 8, period: 24, label: 'Last 24 h', ahead: '8 h ahead' },
  '7D': { src: 'hourly', n: 28, b: 6, steps: 12, period: 4, label: 'Last 7 days', ahead: '3 days ahead' },
  '30D': { src: 'daily', n: 30, b: 1, steps: 7, period: 7, label: 'Last 30 days', ahead: '7 days ahead' },
};
const memo = {};
const TTL = 30000;

function bucketise(arr, n, b) {
  if (b === 1) return arr.slice(-n);
  const out = [];
  for (let k = n - 1; k >= 0; k--) { const end = arr.length - k * b; out.push(mean(arr.slice(Math.max(0, end - b), end))); }
  return out;
}

function series(id, pid, tf) {
  const def = byKpi[id]; const z = TF[tf];
  if (!def) return null;
  HIST.ensure(def);
  const raw = HIST.store[id]?.[pid]?.[z.src];
  if (!raw) return null;
  const total = Math.min(Math.floor(raw.length / z.b), Math.max(z.n * 2, z.period * 2 + 1, 28));
  const all = bucketise(raw, total, z.b);
  all[all.length - 1] = raw[raw.length - 1];
  const pct = def.unit === '%';
  const lo = def.lo ?? (def.kind === 'sum' || pct ? 0 : -Infinity); const hi = def.hi ?? (pct ? 100 : Infinity);
  const driven = SC.active.some((a) => a.plant === pid && a.level > 0.1 && SC.DEFS[a.key].biases[`k:${id}`] !== undefined);
  const fc = forecast(all.slice(-Math.max(z.n, z.period * 2 + 1, 14)), z.steps, z.period, lo, hi, { phi: driven ? 1 : 0.85 });
  const r = (v) => round(v, def.dp + 1);
  return { v: [...all.slice(-z.n), ...(fc ? fc.f : [])].map(r), lo: fc ? fc.lower.map(r) : [], hi: fc ? fc.upper.map(r) : [] };
}

/** { tf → { label, ahead, now, stepMs, at0, kpis: { id → {v, lo, hi} } } } for the given KPI ids. */
function build(pid, ids) {
  const hit = memo[pid];
  if (hit && Date.now() - hit.at < TTL && hit.n === ids.length) return hit.out;
  const out = {};
  for (const [tf, z] of Object.entries(TF)) {
    const stepMs = z.b * (z.src === 'hourly' ? HOUR : DAY);
    out[tf] = { label: z.label, ahead: z.ahead, now: z.n - 1, steps: z.steps, stepMs, at: Date.now(), kpis: Object.fromEntries(ids.map((id) => [id, series(id, pid, tf)]).filter(([, s]) => s)) };
  }
  memo[pid] = { at: Date.now(), n: ids.length, out };
  return out;
}

/** Thresholds and format per KPI, so the client can band any past or future value with the registry's own rule. */
const meta = (ids) => Object.fromEntries(ids.filter((id) => byKpi[id]).map((id) => { const d = byKpi[id]; return [id, { label: d.label, unit: d.unit, dp: d.dp, goodUp: !!d.goodUp, th: d.th || null }]; }));

module.exports = { build, meta, TF, plantName: (pid) => byId[pid].name };
