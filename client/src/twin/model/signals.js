// Small helpers the twin's panels and scene share: seeded trends for signals
// that have no stored history, the registry's own band rule, and reading any
// KPI or zone at a chosen moment of the time machine.

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
const RANK = { normal: 0, warning: 1, critical: 2 };
export const worst = (rags) => rags.reduce((w, r) => (RANK[r] > RANK[w] ? r : w), 'normal');

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** Seeded generator: the same key always gives the same numbers. */
export function rng(key) {
  let a = typeof key === 'number' ? key >>> 0 : hash(String(key));
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const gaussOf = (r) => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r());

/** Illustrative last-8-hours trace for a signal without stored history. Seeded, and always ends on the live value. */
export function trendOf(sig, seed, n = 48) {
  if (sig.v == null) return [];
  const sd = sig.sd ?? Math.abs(sig.v) * 0.01;
  const r = rng(`${seed}|${sig.id}`);
  let x = 0; const dev = [];
  for (let i = 0; i < n; i++) { x = x * 0.86 + gaussOf(r) * sd * 0.5; dev.push(x); }
  const mid = sig.lo != null && sig.hi != null ? (sig.lo + sig.hi) / 2 : sig.v;
  // Out of band now: the trace drifts out from inside the band, so the picture matches the alarm.
  const from = sig.rag === 'normal' ? sig.v : lerp(sig.v, sig.lo != null && sig.v < sig.lo ? sig.lo : sig.hi != null && sig.v > sig.hi ? sig.hi : mid, 1.15);
  const end = dev[n - 1];
  return dev.map((d, i) => { const k = i / (n - 1); const s = k * k * (3 - 2 * k); return lerp(from, sig.v, s) + d - end * k; });
}

/** Same rule as the KPI cards: compared in the bad direction, critical first. */
export function band(meta, v) {
  if (!meta?.th || v == null) return 'normal';
  const [w, c] = meta.th;
  if (meta.goodUp) return v <= c ? 'critical' : v < w ? 'warning' : 'normal';
  return v >= c ? 'critical' : v > w ? 'warning' : 'normal';
}

export const kpiAt = (data, tf, id, i) => data.time?.[tf]?.kpis?.[id]?.v?.[i] ?? null;

/** Zone colours at step i of the time machine, by the overlay's own KPIs. */
export function zoneRagAt(data, tf, i, zoneId, overlay) {
  const m = data.zoneKpis?.[zoneId] || {};
  const ids = overlay === 'health' || overlay === 'ai' ? Object.values(m).flat() : m[overlay];
  if (!ids?.length) return null;
  return worst(ids.map((id) => band(data.kpiMeta[id], kpiAt(data, tf, id, i))));
}

const pad = (n) => String(n).padStart(2, '0');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function stamp(ms, long) {
  const d = new Date(ms);
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return long ? `${d.getDate()} ${MON[d.getMonth()]}, ${hm}` : hm;
}
export const hoursText = (h) => (h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${h < 10 ? Math.round(h * 10) / 10 : Math.round(h)} h` : `${Math.round((h / 24) * 10) / 10} days`);
export const minutesText = (m) => hoursText(m / 60);
export const num = (v, dp = 0) => (v == null || !Number.isFinite(v) ? '—' : v.toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp }));
/** Lower the first letter, unless the word is an abbreviation (LSF, BIS). */
export const soft = (t) => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
/** ₹ lakh with the sign in front of the rupee mark. */
export const rupees = (v, dp = 1) => `${Math.abs(v) < 0.5 * 10 ** -dp ? '' : v > 0 ? '+' : '−'}₹${num(Math.abs(v), dp)}`;
export const signed = (v, dp = 0) => (Math.abs(v) < 0.5 * 10 ** -dp ? '±0' : `${v > 0 ? '+' : '−'}${num(Math.abs(v), dp)}`);
