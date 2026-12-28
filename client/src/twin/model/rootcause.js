// Root cause of a component, worked out from what is live now.
//
// Every piece in the assembly (anatomy.js) can be the cause. Each one names the
// signals that move when it fails, and in which direction. The nearer a signal
// is to its limit on that side, the more it speaks for the piece; past the
// limit it counts double. How often that piece usually fails breaks the ties.
// Pieces with little evidence keep a small share, so
// the list never claims certainty. This is a ranking of what to check first,
// not a diagnosis.
import { OFTEN, assemblyOf } from './anatomy';
import { clamp, rng } from './signals';

/** How far a signal has gone in the bad direction: 0 in the middle of its band, 1 at the limit, up to 2 beyond it. */
export function stress(s, dir) {
  if (s?.v == null) return 0; const { v, lo, hi } = s; let x = 0;
  if (dir > 0 && hi != null) { const base = lo != null ? (lo + hi) / 2 : hi * 0.6; x = (v - base) / Math.max(1e-6, hi - base); } else if (dir < 0 && lo != null) { const base = hi != null ? (lo + hi) / 2 : lo * 1.25; x = (base - v) / Math.max(1e-6, base - lo); } else x = 0;
  if (s.rag === 'normal') x = Math.min(x, 0.95); else if (x > 0.4) x = Math.max(x, s.rag === 'critical' ? 1.7 : 1.15);
  return clamp(x, 0, 2);
}

const WORD = [[1.05, 'outside its limit'], [0.75, 'close to its limit'], [0.45, 'drifting toward its limit'], [0, 'normal']];
const word = (x) => WORD.find(([k]) => x >= k)[1];

/** All the pieces of one component, most likely cause first, with the evidence for each. */
export function causesOf(eq, comp, plant = '') {
  const A = assemblyOf(eq, comp?.part); if (!A) return null; const often = (OFTEN[A.id] || '').split(' '); const sig = Object.fromEntries(comp.signals.map((s) => [s.id, s]));
  const rows = A.pieces.map((p) => {
    const ev = p.sigs.filter((q) => sig[q.id]).map((q) => { const s = sig[q.id]; const x = stress(s, q.dir); return { s, dir: q.dir, x, word: word(x) }; }).sort((a, b) => b.x - a.x);
    const top = ev[0]?.x || 0; const rest = ev.slice(1).reduce((a, e) => a + e.x, 0); const pull = top + 0.3 * Math.min(2, rest);
    // Where the signals cannot tell two pieces apart, the one that fails more often comes first.
    const rank = often.indexOf(p.id); const prior = rank < 0 ? 1 : 2.6 - rank * 0.6; const r = rng(`${plant}|${eq.id}|${comp.id}|${p.id}`); const health = comp.signals.find((s) => s.id === 'HEALTH')?.v; const base = health != null ? 55 + health * 0.42 : 95;
    return { p, ev, top, w: prior * Math.exp(2.1 * pull) * (ev.length ? 1 : 0.55), cond: Math.round(clamp(base - r() * 7 - (top > 0.75 ? (top - 0.75) * 34 : 0), 22, 98)) };
  });
  const sum = rows.reduce((a, r) => a + r.w, 0); const list = rows.map((r) => ({ ...r, share: Math.round((r.w / sum) * 100), state: r.cond >= 80 ? 'normal' : r.cond >= 60 ? 'warning' : 'critical' })).sort((a, b) => b.w - a.w); const bad = comp.signals.filter((s) => s.rag !== 'normal');
  return { A, list, by: Object.fromEntries(list.map((r) => [r.p.id, r])), bad, failing: bad.length > 0, watch: comp.signals.find((s) => s.rag === 'normal' && list[0].ev.some((e) => e.s === s && e.x >= 0.45)) || null };
}
