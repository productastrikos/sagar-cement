// Fleet facts for every surface that is not the Fleet management page itself: the Executive summary, the
// "Assigned to you" panels, the supervisor chat's drafts. They read THE KPI CARDS (the same selectors the Live
// tracking cards and the KPI drawers use) and the shared selectors in sim.js/views.js, and never recompute a
// number of their own, so a figure is the same wherever it appears.

const I = require('../kpi/insight');
const S = require('./sim');
const V = require('./views');
const KPI_IDS = require('./kpis').IDS;

const shown = (c) => { const n = Number(String(c?.value ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : null; }; // the number exactly as the card prints it

/** The nine fleet KPI cards (as the cards print them) plus the maintenance and trip facts that sit beside them. `plant` is optional. */
function fleetFacts(plant) {
  const f = plant ? { plant } : {};
  const cards = Object.fromEntries(KPI_IDS.map((id) => [id, I.card(id, f)]));
  const w = S.world();
  const due = V.vehiclesDue(w, { plant });
  return {
    clock: V.clockInfo(w), cards,
    dispatched: shown(cards['f.dispatched']), tonnes: shown(cards['f.tonnes']), loadMin: shown(cards['f.loadMin']), turnaround: shown(cards['f.turnaround']),
    onTimePct: shown(cards['f.onTime']), inTransit: shown(cards['f.inTransit']), delayed: shown(cards['f.delayed']), idle: shown(cards['f.idle']), utilisationPct: shown(cards['f.utilisation']),
    vehiclesDue: due.length, openWorkOrders: w.wos.filter((o) => o.status !== 'done' && (!plant || o.plant === plant)).length,
  };
}

module.exports = { fleetFacts, shown };
