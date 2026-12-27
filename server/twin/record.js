// How often two of the models were right: the forecast against what the lab found later.
// Both sides are already kept by the simulation (server/sim/lab.js, server/sim/process.js). The other models have no such partner yet, and the page says so.
const PR = require('../sim/process');
const PW = require('../sim/power');
const { lab } = require('../sim/lab');
const { BIS, SAFETY_MPA } = require('../domain/bis');

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const r = (x, dp) => Number(x.toFixed(dp));
/** How far the last 30 values spread around their mean. Zero means the signal is stuck. */
const moved = (a) => { const l = a.slice(-30); const m = mean(l); return r(Math.sqrt(mean(l.map((x) => (x - m) ** 2))), 3); };

/** 28-day strength: the forecast of day 1 against the cube of day 28, lot by lot. weak = the cube came in under the release target (BIS plus 3). */
function strength(pid) {
  const done = lab.batches.filter((b) => b.plant === pid && b.s28 != null);
  return [...new Set(done.map((b) => b.grade))].map((grade) => {
    const l = done.filter((b) => b.grade === grade); const target = BIS[grade].s28 + SAFETY_MPA; const off = (b) => Math.abs(b.p28 - b.s28);
    const weak = l.filter((b) => b.s28 < target); const missed = weak.filter((b) => b.p28 >= target).sort((a, b) => a.day - b.day); const worst = [...l].sort((a, b) => off(b) - off(a))[0];
    return { grade, lots: l.length, target, miss: r(mean(l.map(off)), 2), weak: weak.length, warned: weak.length - missed.length, needless: l.filter((b) => b.s28 >= target && b.p28 < target).length, worst: { id: worst.id, said: worst.p28, cube: worst.s28 }, missed: missed[0] ? { id: missed[0].id, said: missed[0].p28, cube: missed[0].s28, days: missed[0].day } : null };
  });
}
/** Free lime: each hourly lab result of the last six hours against the model value of the same minute. */
function lime(pid) {
  return (PR.state[pid]?.lines || []).map((L) => {
    const pairs = L.fs.lab.map((x) => { const e = L.fs.est.reduce((q, y) => (Math.abs(y.t - x.t) < Math.abs(q.t - x.t) ? y : q)); return { at: x.t, lab: x.v, said: e.v }; }); const off = (p) => Math.abs(p.lab - p.said); const w = [...pairs].sort((a, b) => off(b) - off(a))[0];
    return { line: L.id, name: L.name, n: pairs.length, miss: r(mean(pairs.map(off)), 2), moved: moved(L.fs.est.map((p) => p.v)), worst: { minAgo: Math.round((Date.now() - w.at) / 60000), lab: w.lab, said: w.said } };
  });
}
const of = (pid) => ({ strength: strength(pid), lime: lime(pid), demandMoved: moved(PW.power[pid].md) });

module.exports = { of };
