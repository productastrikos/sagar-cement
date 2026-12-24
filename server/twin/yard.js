// The gate-to-gate picture the 3D trucks are driven by: a compact cut of the
// yard view (sim/yard.js, read only). Nothing is worked out here that the Yard
// page does not already show; the browser moves the lorries.
const Y = require('../sim/yard');

/** Time allowed at the works before detention is charged, minutes. */
const FREE_MIN = 120;

function forTwin(pid) {
  const y = Y.view(pid); const h = y.hourly.filter((r) => r.actual != null);
  return {
    queue: y.queue, tat: y.tat, freeMin: FREE_MIN, trucksIn: y.trucksIn, wbUtil: y.wbUtil, bagShare: y.bagShare, tatSplit: y.tatSplit,
    gates: y.gates.map((g) => ({ id: g.id, name: g.name, kind: g.kind, lanes: g.lanes, inToday: g.inToday, anprRead: g.anprRead, waiting: g.waiting })),
    weighbridges: y.weighbridges.map((w) => ({ id: w.id, gate: w.gate, state: w.state, role: w.role, utilPct: w.utilPct, lastCal: w.lastCal })),
    bays: y.bays.map((b) => ({ id: b.id, kind: /^BK/.test(b.id) ? 'Bulk' : 'Bag', state: b.state, truck: b.truck, fillPct: b.fillPct, tph: b.tph, rated: b.rated || null })),
    trucks: y.trucks.map((t) => ({ plate: t.plate, kind: t.kind, grade: t.grade, waitMin: t.waitMin })),
    materials: y.materials.map((m) => ({ id: m.id, name: m.name, by: m.by, inboundToday: m.inboundToday, status: m.status, days: m.days })),
    hourly: h.slice(-6).map((r) => ({ h: r.h, plan: r.plan, actual: r.actual, trucks: r.trucks })),
  };
}

module.exports = { forTwin, FREE_MIN };
