// Passport of a tonne: a few cement lots of a plant, each with its strength put back to where on the plant it was
// won or lost. The weights come from the plant's own tested lots (least squares on C3S, free lime and fineness), so
// the sum on the card can be checked. Uses the stored lots only; never call lab.genealogy() here, it draws new
// random figures on every call.
const { lab, batchView } = require('../sim/lab');
const { byId } = require('../domain/plants');
const { BIS, SAFETY_MPA } = require('../domain/bis');
const DAY = 864e5; const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length; const r1 = (v) => Math.round(v * 10) / 10;

/** What can make cement stronger or weaker, and the place it is made. */
const F = [
  { k: 'c3s', at: 'kiln', label: 'C₃S', unit: '%', dp: 1, of: (b) => b.clinker.c3s },
  { k: 'fcao', at: 'kiln', label: 'Free lime', unit: '%', dp: 2, of: (b) => b.clinker.fcao },
  { k: 'blaine', at: 'mill', label: 'Fineness', unit: 'm²/kg', dp: 0, of: (b) => b.blaine },
];
function solve(A, b) { const n = b.length; const M = A.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; for (let j = 0; j < n; j++) if (j !== i) { const f = M[j][i] / M[i][i]; for (let k = i; k <= n; k++) M[j][k] -= f * M[i][k]; } } return M.map((r, i) => r[n] / r[i]); }
const fits = new Map();
/** One fit for each plant and grade; the tested lots do not change while the server runs, so it is made once. */
function fit(pid, grade) {
  const key = `${pid}|${grade}`; if (fits.has(key)) return fits.get(key);
  const B = lab.batches.filter((b) => b.plant === pid && b.grade === grade && b.s28 != null); const mx = F.map((f) => mean(B.map(f.of))); const my = mean(B.map((b) => b.s28));
  const w = solve(F.map((f, i) => F.map((g, j) => mean(B.map((b) => (f.of(b) - mx[i]) * (g.of(b) - mx[j]))))), F.map((f, i) => mean(B.map((b) => (f.of(b) - mx[i]) * (b.s28 - my)))));
  const err = Math.sqrt(mean(B.map((b) => (b.s28 - my - F.reduce((s, f, i) => s + w[i] * (f.of(b) - mx[i]), 0)) ** 2)));
  const out = { n: B.length, mx, my, w, err }; fits.set(key, out); return out;
}
function lot(b, key) {
  const v = batchView(b); const m = fit(b.plant, b.grade); const value = b.s28 ?? v.p28; const parts = F.map((f, i) => ({ k: f.k, at: f.at, label: f.label, unit: f.unit, dp: f.dp, v: f.of(b), usual: +m.mx[i].toFixed(f.dp), d: r1(m.w[i] * (f.of(b) - m.mx[i])) })); const usual = r1(m.my); const gap = r1(value - usual);
  const burnt = b.lots.map((l) => { const c = lab.clinkerLots.find((x) => x.id === l.id); return { id: c.id, date: c.date, share: Math.round(l.w * 100), fcao: c.fcao, c3s: c.c3s, lsf: c.lsf, litre: c.litre, bzt: c.bzt, quench: c.quench }; });
  const ids = new Set(b.lots.map((l) => l.id)); const also = lab.batches.filter((q) => q.plant !== b.plant && q.day === b.day && q.lots.some((l) => ids.has(l.id))).map((q) => ({ plant: q.plant, name: byId[q.plant].name, id: q.id, grade: q.grade, value: q.s28 ?? batchView(q).p28, tested: q.s28 != null, usual: r1(fit(q.plant, q.grade).my) }));
  return { id: b.id, key, grade: b.grade, mill: b.mill, from: b.clinkerPlant, fromName: byId[b.clinkerPlant].name, kiln: burnt[0].id.split('-')[2], tonnes: b.tonnes, ground: b.date, due: new Date(new Date(b.date).getTime() + 28 * DAY).toISOString(), s3: b.s3, s7: b.s7, s28: b.s28, forecast: v.p28, value, tested: b.s28 != null, bis: BIS[b.grade].s28, needs: BIS[b.grade].s28 + SAFETY_MPA, usual, gap, parts, rest: r1(gap - parts.reduce((s, p) => s + p.d, 0)), scm: b.scm, so3: b.so3, burnt, also, fit: { n: m.n, err: r1(m.err) } };
}
const memo = new Map(); const chosen = new Map();
/** The lots worth opening: the one now being loaded for each grade, the latest with its 28-day result, and the one furthest under its usual strength in 60 days. Today's lot is still being made, so it is left out. */
function picks(pid) {
  if (chosen.has(pid)) return chosen.get(pid); const B = lab.batches.filter((b) => b.plant === pid && b.day >= 1); const gap = (b) => (b.s28 ?? b.p28) - fit(b.plant, b.grade).my;
  const out = [...[...new Set(B.map((b) => b.grade))].map((g) => [B.find((b) => b.grade === g && b.day === 1), 'lorry']), [B.find((b) => b.day === 28), 'tested'], [B.filter((b) => b.day <= 60).sort((x, y) => gap(x) - gap(y))[0], 'weak']].filter(([b]) => b); chosen.set(pid, out); return out;
}
/** `open` on a sister lot: that plant's own twin can show it, so the page may offer a link. */
function passports(pid) {
  if (memo.has(pid)) return memo.get(pid); if (!lab.batches.length) return []; const out = picks(pid).map(([b, k]) => lot(b, k)); for (const l of out) for (const a of l.also) a.open = picks(a.plant).some(([b]) => b.id === a.id); memo.set(pid, out); return out; // the lots do not change while the server runs
}
module.exports = { passports, lot, fit };
