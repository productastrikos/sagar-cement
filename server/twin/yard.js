// The gate-to-gate picture the 3D trucks are driven by: a compact cut of the
// yard view (sim/yard.js, read only). Nothing is worked out here that the Yard
// page does not already show; the browser moves the lorries.
const Y = require('../sim/yard');
const SEC = require('../sim/security');
const SC = require('../sim/scenarios');
const { hrand } = require('../sim/util');
const { nominal, PLANT_SITE } = require('../domain/site');

/** Time allowed at the works before detention is charged, minutes; and what an hour after that costs (kpi/factoryKpis.js, y.detention). */
const FREE_MIN = 120; const DETENTION_RS_H = 1500;

/** Why a lorry can stand for hours while the average looks fine, and who can end it. Demo. */
const REASONS = [['Order on hold, payment not cleared', 'Sales office'], ['Fitness certificate out of date', 'Transporter'], ['Breakdown, air leak in the brakes', 'Transporter'], ['Lot not released by the lab', 'Shift chemist'], ['Driver not at the lorry', 'Yard clerk']];
/**
 * The held lorries. The Yard page's detention is ₹1,500 an hour for every lorry past the free time, so ₹ a day ÷ (1,500 × 24) is how many stand late at any moment: two or three, all day.
 * They wait in the holding yard, so they are not in the turnaround, which runs from gate-in to gate-out. Each place has its own beat: a lorry stands there for 5 to 9 hours past the free time, then the next one takes over.
 */
function held(pid, y) {
  const n = Math.max(1, Math.round((nominal(pid).detention * 1e5) / (DETENTION_RS_H * 24))); const now = Date.now() / 60000; const st = (y.trucks[0]?.plate || y.bays.find((b) => b.truck)?.truck || 'AP').slice(0, 2);
  return Array.from({ length: n }, (_, i) => { const span = 300 + Math.round(hrand(`${pid}|held|${i}|span`) * 240); const beat = now / span + hrand(`${pid}|held|${i}|at`); const turn = Math.floor(beat); const r = (k) => hrand(`${pid}|held|${i}|${turn}|${k}`); const mine = REASONS.filter((_, k) => k % n === i); const [why, who] = mine[turn % mine.length]; // no two of them stand for the same reason
    return { plate: `${st} ${10 + Math.floor(r('d') * 29)} ${'TUVWXY'[Math.floor(r('l') * 6)]}${'ABCDEFGH'[Math.floor(r('m') * 8)]} ${1000 + Math.floor(r('n') * 8999)}`, kind: r('kind') > y.bagShare ? 'Bulk' : 'Bag', min: FREE_MIN + 1 + Math.floor((beat - turn) * span), why, who }; }).sort((a, b) => b.min - a.min);
}

function forTwin(pid) {
  const y = Y.view(pid); const h = y.hourly.filter((r) => r.actual != null); const f6 = SC.active.find((a) => a.key === 'F6' && a.plant === pid); const moved = y.weighbridges.some((w) => w.id === 'WB-1' && /gross/i.test(w.role)); // while WB-1 weighs full lorries, WB-3 is still being calibrated
  return {
    queue: y.queue, tat: y.tat, freeMin: FREE_MIN, trucksIn: y.trucksIn, wbUtil: y.wbUtil, bagShare: y.bagShare, tatSplit: y.tatSplit, detentionLakh: y.detentionLakh, detentionRsH: DETENTION_RS_H, held: held(pid, y),
    gates: y.gates.map((g) => ({ id: g.id, name: g.name, kind: g.kind, lanes: g.lanes, inToday: g.inToday, anprRead: g.anprRead, waiting: g.waiting })),
    cams: SEC.view(pid).cameras.filter((c) => c.zoneId === 'GATE' || c.zoneId === 'WB').map((c) => ({ id: c.id, state: c.state })),
    weighbridges: y.weighbridges.map((w) => (w.id === 'WB-3' && moved ? { id: w.id, gate: w.gate, state: 'calibration', role: w.role, utilPct: 0, lastCal: 'In progress' } : { id: w.id, gate: w.gate, state: w.state, role: w.role, utilPct: w.utilPct, lastCal: w.lastCal })),
    bays: y.bays.map((b) => ({ id: b.id, kind: /^BK/.test(b.id) ? 'Bulk' : 'Bag', state: b.state, truck: b.truck, fillPct: b.fillPct, tph: b.tph, rated: PLANT_SITE[pid].yard.bays.find((q) => q.id === b.id)?.tph || null })),
    trucks: y.trucks.map((t) => ({ plate: t.plate, kind: t.kind, grade: t.grade, waitMin: t.waitMin })),
    silos: y.silos.filter((s) => /^CEM/.test(s.id)).map((s) => ({ id: s.id, grade: s.name.split('· ')[1] || s.name, pct: s.pct, stockT: s.stockT })),
    materials: y.materials.map((m) => ({ id: m.id, name: m.name, by: m.by, inboundToday: m.inboundToday, status: m.status, days: m.days })),
    hourly: h.slice(-6).map((r) => ({ h: r.h, plan: r.plan, actual: r.actual, trucks: r.trucks })),
    next: Array.from({ length: 3 }, (_, i) => y.hourly[(h.length + i) % 24]).map((r) => ({ h: r.h, plan: r.plan })),
    surge: f6 ? { wb1: f6.applied.has(0), slots: f6.applied.has(1) } : null,
  };
}

module.exports = { forTwin, FREE_MIN, held };
