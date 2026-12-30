// Turns a typed what-if ("raise TSR to 12% and cut feed 5% for 3 days") into
// lever and disturbance values. It is a small rule-based reader, not an LLM:
// it lists what it understood, and the user can correct any value.
import { clamp, soft } from './signals';

const WORDS = {
  feed: ['kiln feed', 'feed'], bzt: ['burning zone', 'burning-zone', 'bzt', 'flame temperature'], o2: ['oxygen', 'inlet o2', 'o2', 'o₂'], lsf: ['lsf', 'lime saturation'], tsr: ['alternative fuel', 'alternate fuel', 'tsr', 'afr', 'rdf'], pet: ['petcoke', 'pet coke'],
  fa: ['false air'], cool: ['cooler recovery', 'cooler', 'heat recovery'], mill: ['cement mill', 'mill rate', 'mill output', 'mill feed', 'mill'], blaine: ['blaine', 'fineness', 'finer', 'coarser'], scm: ['fly ash', 'slag in', 'clinker factor', 'performance improver', 'more slag'], shift: ['off peak', 'off-peak', 'out of peak', 'peak hours'], repair: ['planned repair', 'repair', 'planned stop'], fix: ['fix the cause', 'fix the drift', 'fix the root cause', 'root cause'],
};
const SHOCK = { leak: ['flap leak', 'door leak', 'preheater leak', 'preheater door', 'preheater flap', 'air leak'], moist: ['wet', 'rain', 'monsoon', 'moisture'], glass: ['glass'], sul: ['sulphur', 'sulfur'], coat: ['coating', 'hot spot', 'hotspot', 'red spot'], whr: ['waste heat', 'waste-heat', 'whrs', 'turbine trip'], kstop: ['kiln stop', 'kiln trips', 'kiln trip', 'kiln down', 'stop the kiln', 'kiln stops'], late: ['rake late', 'late rake', 'rakes late', 'rakes run', 'clinker late'], dem: ['demand', 'dispatch'] };
const DEF = { leak: 5, moist: 4, glass: 6, sul: 1.8, coat: 16, whr: 100, kstop: 24, late: 3, dem: 20 };
const DOWN = /\b(cut|reduce|lower|drop|decrease|down|less|fall|falls|coarser)\b/;

export function say(text, B) {
  let t = ` ${text.toLowerCase().replace(/,/g, ' and ')} `; const levers = {}; const shocks = {}; const got = []; const missed = []; let hours = null;
  const h = t.match(/(?:for|over|next|within)\s+(?:the\s+next\s+)?(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|days?|d|weeks?|months?)\b/); if (h) { const n = parseFloat(h[1]); hours = /^h/.test(h[2]) ? n : /^d/.test(h[2]) ? n * 24 : /^w/.test(h[2]) ? n * 168 : n * 720; if (!/kiln (stop|trip|down)/.test(t)) t = t.replace(h[0], ' '); }
  for (const part of t.split(/\band\b|;|\bwhile\b|\bwith\b|\bwhen\b|\.\s/)) {
    const find = (map, list) => { let best = null; for (const [id, ws] of Object.entries(map)) for (const w of ws) if (part.includes(w) && list.some((x) => x.id === id) && (!best || w.length > best.w.length)) best = { id, w }; return best; };
    const s = find(SHOCK, B.shocks); const l = find(WORDS, B.levers); const m = part.match(/(-?\d+(?:\.\d+)?)\s*(%|points?|°c|c\b|h\b|hours?|days?|d\b|mpa|m²\/kg)?/); const n = m ? parseFloat(m[1]) : null;
    if (s && (!l || s.w.length >= l.w.length)) { const x = B.shocks.find((q) => q.id === s.id); let v = n ?? DEF[s.id]; if (s.id === 'kstop' && m && /^d/.test(m[2] || '')) v *= 24; v = clamp(v, x.min, x.max); shocks[s.id] = v; got.push(`${soft(x.label)} ${v} ${x.unit}`); continue; }
    const miss = () => { const w = part.trim().replace(/^(what if|what happens if|if|we|the|a)\s+/g, '').replace(/\?$/, ''); if (/[a-z]{3}/.test(w)) missed.push(w); };
    if (!l) { miss(); continue; } const x = B.levers.find((q) => q.id === l.id);
    if (x.kind === 'sw') { levers[x.id] = 1; got.push(soft(x.label)); continue; } if (x.id === 'fix') { levers.fix = 100; got.push(soft(x.label)); continue; }
    if (n == null) { miss(); continue; } const to = /\b(to|at)\s+-?\d/.test(part) && x.base != null; let v = to ? (x.kind === 'pct' ? (n / x.base - 1) * 100 : n - x.base) : DOWN.test(part) ? -Math.abs(n) : n; v = clamp(Math.round(v / x.step) * x.step, x.min, x.max); v = +v.toFixed(2); if (v) { levers[x.id] = v; got.push(`${soft(x.label)} ${v > 0 ? '+' : '−'}${Math.abs(v)} ${x.kind === 'pct' ? '%' : x.unit}`); }
  }
  return { levers, shocks, hours: hours && clamp(hours, 4, 720), got, missed };
}
