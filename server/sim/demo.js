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

/** Back to the start state: boot scenarios running, nothing applied, no edge outage, PF / solar back to start values. */
function reset() {
  SC.active.splice(0, SC.active.length);
  ADV.reset();
  Object.values(CN.conn.gateways).forEach((g) => { g.downUntil = 0; });
  PW.resetCorrections();
  for (const [key, plant, line] of BOOT) { const s = SC.start(key, plant, line); s.startedAt -= 60000; s.level = 1; }
  ADV.build();
  return { ok: true, scenarios: BOOT.map(([key, plant]) => ({ key, plant })) };
}

module.exports = { replay, reset, DEFAULT, BOOT };
