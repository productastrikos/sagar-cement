// Demo controls for the digital twin's "Play the incident": restart one EXISTING
// scenario from its start, and return the simulation to its boot state. No new
// scenarios and no edits to their definitions — it only uses SC.start / SC.stop
// and the advisory engine's own decision records.

const { byId } = require('../domain/plants');
const SC = require('./scenarios');
const ADV = require('./advisory');
const CN = require('./connectivity');
const PW = require('./power');
const TWIN = require('../twin');
const FLEET = require('../fleet/sim');
const FLOOR = require('./floorAlerts');
const { clearNotifications } = require('./store');

const DEFAULT = { key: 'S1', plant: 'MTP' };
// The stories the demo opens on — mirrors init() in sim/engine.js.
const BOOT = [['S1', 'MTP', 'K2'], ['S6', 'JJP', 'CM1']];

const bad = (status, message) => Object.assign(new Error(message), { status });

/**
 * Restart a scenario's timeline: it escalates again from level 0. The advisory's earlier applied record is
 * removed first, so replaying an incident never inflates the AI impact ledger.
 */
function replay(key = DEFAULT.key, plant) {
  const d = SC.DEFS[key];
  if (!d) throw bad(404, 'Unknown scenario');
  const pid = plant || d.plant;
  if (!byId[pid]) throw bad(400, 'Unknown plant');
  if (d.plantType !== 'any' && d.plantType !== byId[pid].type) throw bad(400, `${d.short} does not apply to ${byId[pid].name} (${byId[pid].type} plants only need ${d.plantType} scenarios)`);
  const id = `ADV-${key}-${pid}`;
  SC.stop(key, pid);
  ADV.forget(id);
  SC.start(key, pid);
  return {
    ok: true, key, plant: pid, plantName: byId[pid].name, advisoryId: id, zone: TWIN.zoneFor(key, pid),
    title: d.title, short: d.short, severity: d.severity, confidence: d.confidence, impactLakh: d.impact, engine: d.engine, route: d.route,
    actions: d.actions.map(([role, text], idx) => ({ idx, role, text })),
  };
}

let seedOn = false;
/** Start from the demo history (earlier approvals, a Fleet supervisor inbox with sample questions). Off for the unit self-tests; server/index.js turns it on. */
function enableSeed(on = true) { seedOn = !!on; if (seedOn) require('./demoSeed').seed(); }

let epoch = 0; // counts resets, so a screen can drop its own what-if state when the demo is reset

/**
 * Back to the start state, ONE reset for every screen: boot scenarios running (unless `stories` is false), nothing applied,
 * no edge outage, PF / solar back to start values, fleet and supervisor requests back to start, floor alerts cleared,
 * quarantine and security decisions undone, KPI recommendations un-applied, and an empty bell. The audit log is a record and is kept.
 * The Director's "Reset demo" calls this with `stories: false` (a blank plant: every scenario cleared).
 */
function reset({ stories = true } = {}) {
  SC.active.splice(0, SC.active.length);
  ADV.reset();
  Object.values(CN.conn.gateways).forEach((g) => { g.downUntil = 0; });
  CN.resetDecisions();
  require('./security').resetAcks();
  require('../kpi/insight').resetRecs();
  PW.resetCorrections();
  FLEET.reset();
  FLOOR.reset(); // floor alerts are demo state too
  clearNotifications();
  if (stories) for (const [key, plant, line] of BOOT) { const s = SC.start(key, plant, line); s.startedAt -= 60000; s.level = 1; }
  require('./demoSeed').dropSeededAudit(); // seeded audit rows belong to the history, which a reset replaces (or removes, with seeding off)
  if (seedOn) require('./demoSeed').seed(); // after the clears above: the same simulated history, every time
  ADV.build();
  epoch += 1;
  return { ok: true, scenarios: stories ? BOOT.map(([key, plant]) => ({ key, plant })) : [] };
}

module.exports = { replay, reset, enableSeed, DEFAULT, BOOT, epoch: () => epoch };
