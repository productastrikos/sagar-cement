// From a label on the screen to its explanation.
import { WORDS } from './words';
import { TERMS, isUnit, shortForms, termOf } from './terms';

const norm = (t) => String(t || '').replace(/\s+/g, ' ').trim().toLowerCase();
const MAP = new Map(Object.entries(WORDS).flatMap(([k, v]) => k.split('|').map((l) => [l, v])));
const LONG = [...MAP.keys()].filter((k) => /\s|-/.test(k) && !/^\w+:/.test(k)).sort((a, b) => b.length - a.length);

/** The words for a label: exact, then without what follows " · ", then by a known beginning ("Electrical SEC — 30 days"). */
export function wordsFor(label, kind) {
  const full = norm(label); if (!full) return null; const head = full.split(' · ')[0];
  for (const t of [full, head]) { const e = MAP.get(`${kind}:${t}`) || MAP.get(t); if (e) return e; }
  const k = LONG.find((l) => full.startsWith(l) && !/[\p{L}\p{N}]/u.test(full[l.length] || ' ') && (kind === 'th' || kind === 'title'));
  return k ? MAP.get(k) : null;
}

/** Everything the dialog shows for a box: { title, say, read, why, terms[] }, or null when there is nothing to explain. */
export function explain({ label, kind, value, context = '' }) {
  const e = wordsFor(label, kind); const keys = [...new Set(shortForms(`${label} ${value || ''} ${context}`).map((s) => s.key))];
  if (!e && !shortForms(label).some((s) => !isUnit(s.key))) return null;
  const [say, read, why] = e || []; const r = typeof read === 'function' ? read(value ?? '') : read;
  return { title: String(label).trim(), value: value || null, say, read: r, why, terms: keys.sort((a, b) => isUnit(a) - isUnit(b)).map(termOf).filter(Boolean) };
}
export const explainTerm = (key) => { const t = termOf(key); return t && { title: t.key === 'r' ? 'r (correlation)' : t.key, full: t.full, say: t.say, term: true, terms: [] }; };
export const known = Object.keys(TERMS).length;
