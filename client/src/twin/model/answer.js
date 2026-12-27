// The twin's own answers, built from live values, the open advisories and the
// failure windows. Used when no language model can answer. It is rule-based and
// is always labelled as such on screen.
import { causesOf } from './rootcause';
import { num } from './signals';

export const line = (s) => `${s.label} ${s.v == null ? 'no reading' : `${num(s.v, s.dp)}${s.unit ? ` ${s.unit}` : ''}`}`;
const low = (t) => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const STOP = new Set(['the', 'and', 'what', 'why', 'how', 'which', 'when', 'where', 'plant', 'does', 'this', 'that', 'main', 'line', 'high', 'low', 'house', 'block', 'room', 'cement', 'clinker', 'rotary']);

/** The machine, part and signal a question names, if any ("free lime on Kiln 2"). */
export function named(data, q) {
  const t = ` ${q.toLowerCase().replace(/[^a-z0-9₂ ]/g, ' ')} `; const no = t.match(/\b(?:kiln|mill|line)\s*(\d)\b/)?.[1]; let best = null;
  for (const e of data.equipment) {
    const words = e.name.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w));
    let n = words.filter((w) => t.includes(` ${w}`)).length * 2; if (n && no) n += e.name.includes(` ${no}`) ? 1 : -1;
    let hit = null; for (const c of e.comps) for (const s of c.signals) { const w = s.label.toLowerCase().split(',')[0]; if (w.length > 3 && t.includes(w)) { const g = 3 + w.length / 20 + (no && e.name.includes(` ${no}`) ? 1 : 0) + (s.rag !== 'normal' ? 0.5 : 0); if (!hit || g > hit.g) hit = { g, cmp: c.id, sig: s.id }; } }
    const score = n + (hit?.g || 0); if (score > 1 && (!best || score > best.score)) best = { score, eq: e.id, zone: e.zone, cmp: hit?.cmp };
  }
  return best;
}
const incidentFor = (data, sel) => data.incidents.find((i) => sel.zone && i.zones.includes(sel.zone)) || data.incidents.find((i) => sel.zone && i.chain.some((c) => c.zone === sel.zone)) || (sel.zone ? null : data.incidents[0]);
const next = (inc) => { const a = inc?.actions.find((x) => !x.applied); return a ? `Next step, for the ${low(a.role)}: ${low(a.text)}.` : ''; };

const worst = (e) => [...e.comps].sort((a, b) => b.signals.filter((q) => q.rag !== 'normal').length - a.signals.filter((q) => q.rag !== 'normal').length)[0];
/** The piece that best explains the live signals of a component, in words. */
function causeOf(data, e, c) {
  const R = c && causesOf(e, c, data.plant); if (!R) return null; const { p, share } = R.list[0]; const why = `${low(p.fail)}. The usual root cause is ${low(p.why[p.why.length - 1])}. To confirm: ${low(p.check)}. Then: ${low(p.fix)}.`;
  return { R, text: R.failing ? `Best match on ${low(c.name)}: ${low(p.name)} (${share}%), ${why}` : `What usually goes first here is ${low(p.name)}: ${why}` };
}

/** Status, likely cause and next step for what is selected. */
export function explain(data, sel) {
  const e = data.equipment.find((x) => x.id === sel.eq); const c = e?.comps.find((x) => x.id === sel.cmp); const inc = incidentFor(data, sel); const what = c?.name || e?.name; const out = [];
  const bad = (c ? c.signals : e ? e.comps.flatMap((q) => q.signals) : []).filter((q) => q.rag !== 'normal');
  if (e) out.push(bad.length ? `${what}: ${list(bad.slice(0, 3).map(line))} ${bad.length > 1 ? 'are' : 'is'} outside limits.` : `${what}: every signal is inside its limits.`);
  if (inc) out.push(`${inc.cause} ${next(inc)}`);
  else { const f = bad.length && (c?.fm || e?.comps.find((q) => q.rag === e.rag)?.fm); if (f) out.push(`The usual failure here is ${low(f.mode)}, caused by ${low(f.cause)}. ${f.action}.`); }
  const w = e && causeOf(data, e, c || worst(e)); if (w && (c || w.R.failing)) out.push(w.text);
  return out.join(' ').trim() || `No advisory is open at ${data.plantName}. Select a machine for a specific answer.`;
}

/** Answer a typed question from the model. */
export function reply(data, q, sel) {
  const t = q.toLowerCase(); const hit = named(data, q); const at = hit || sel; const inc = incidentFor(data, at);
  if (/fail(s|ure)? next|next to fail|break|remaining life|which machine/.test(t)) {
    const a = data.equipment.filter((e) => e.daysToFailure != null).sort((x, y) => x.daysToFailure - y.daysToFailure);
    return a.length ? `${list(a.slice(0, 3).map((e) => `${e.name} in about ${e.daysToFailure} days (health ${num(e.health, 0)}%)`))}. Everything else has no failure predicted inside the forecast window. A planned stop before that date costs less than a breakdown; the What-if mode has a playbook for it.` : 'No machine has a failure predicted inside the forecast window.';
  }
  if (/root cause|check first|why.*(fail|trip|limit)/.test(t)) { const e = data.equipment.find((x) => x.id === at.eq); const w = e && causeOf(data, e, e.comps.find((x) => x.id === at.cmp) || worst(e)); if (w) return `${w.text} This ranks what to check first; a person confirms it.`; }
  if (/money|losing|loss|cost|rupee|₹|saving/.test(t)) {
    const a = [...data.incidents].sort((x, y) => y.impactLakh - x.impactLakh); const sum = a.reduce((s, x) => s + x.impactLakh, 0);
    return a.length ? `About ₹${num(sum, 0)} lakh a month is at stake in ${a.length} open advisor${a.length > 1 ? 'ies' : 'y'}: ${list(a.map((x) => `${low(x.title)} (₹${num(x.impactLakh, 0)} lakh)`))}. These are estimates on simulated data. ${next(a[0])}` : 'No open advisory has money at stake right now.';
  }
  if (/do nothing|happens if|no action|ignore|if we wait/.test(t) && inc) {
    const i = Math.max(0, inc.chain.findIndex((c) => c.known === 'inferred')); const rest = inc.chain.slice(i);
    return `If nobody acts on “${low(inc.title)}”: ${rest.map((c) => low(c.text)).join('; then ')}. About ₹${num(inc.impactLakh, 0)} lakh ${inc.key === 'PM' ? 'is at stake, once' : 'a month is at stake'} (estimate). Open What-if to see the numbers with and without the fix.`;
  }
  if (!at.eq && /attention|first|priority|urgent|worst|wrong/.test(t)) {
    const a = data.incidents.slice(0, 3); return a.length ? `${list(a.map((x) => `${low(x.title)} (${x.severity})`))}. Start with the first. ${next(a[0])}` : `Nothing at ${data.plantName} needs action now.`;
  }
  return explain(data, at);
}
