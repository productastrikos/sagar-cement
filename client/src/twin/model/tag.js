// What a tag on the 3D view and its hover card say about a signal.
import { num } from './signals';

const RANK = { normal: 0, warning: 1, critical: 2 };
/** Signals outside their limits come first, then the rest in their own order. */
export const worstFirst = (signals) => signals.filter((s) => s.v != null).sort((a, b) => (RANK[b.rag] || 0) - (RANK[a.rag] || 0));
/** The one signal worth showing for a part, or null while all is well. */
export const speaker = (signals) => { const s = worstFirst(signals)[0]; return s && RANK[s.rag] ? s : null; };
export const reading = (s) => (s ? `${num(s.v, s.dp)}${s.unit ? ` ${s.unit}` : ''}` : null);
/** The normal range in words: "78 to 90", "below 350", "above 95". */
export const limitOf = (s) => { const f = (x) => num(x, Number.isInteger(x) ? 0 : s.dp); return s.lo != null && s.hi != null ? `${f(s.lo)} to ${f(s.hi)}` : s.hi != null ? `below ${f(s.hi)}` : s.lo != null ? `above ${f(s.lo)}` : ''; };
