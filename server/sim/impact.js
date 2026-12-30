// AI impact ledger: what the advisory engine has found (open) and what people
// have approved (applied), per plant, engine and domain. Built only from
// ADV.list() plus the apply ledger (an applied advisory leaves the list once
// its problem clears, so its impact is kept in ADV.ledger). Every ₹ figure is
// the advisory's own monthly estimate — nothing new is invented here.
//
// Predictive-maintenance advisories (PM) quote a one-off avoided breakdown cost, not a monthly figure, so
// they are kept out of the monthly totals and ₹ per tonne and reported separately as 'one-off'.
//
// An open advisory with some actions applied is split pro-rata (applied ÷ total
// actions), the same rule the simulation uses to scale a problem down; a
// cleared advisory counts as fully approved.

const { PLANTS } = require('../domain/plants');
const { ESTIMATED } = require('../domain/site');
const { byKpi } = require('../kpi/registry');
const ADV = require('./advisory');
const { round } = require('./util');

const DAYS = 30; // advisories quote ₹ lakh per month; cement output is a TPD rate
const DOMAIN_GROUPS = [
  ['quality', 'Quality'], ['energy', 'Energy'], ['process', 'Process'], ['utilities', 'Utilities & site'], ['data', 'Data'],
];
const GROUP_OF = { quality: 'quality', energy: 'energy', process: 'process', data: 'data', utilities: 'utilities', facility: 'utilities', safety: 'utilities', yard: 'utilities', security: 'utilities' };
const NOTE = `Every ₹ figure is a simulated, estimated impact from the advisory engine, before verification. Monthly totals and ₹ per tonne exclude predictive-maintenance advisories, which carry a one-off avoided breakdown cost and are shown separately. ${ESTIMATED}`;

/** One row per non-dismissed advisory: live ones from ADV.list(), plus cleared ones kept in the ledger. */
function entries() {
  const live = ADV.list();
  const seen = new Set(live.map((a) => a.id));
  const row = (a, frac, appliedAt, actionsApplied, actionsTotal) => ({
    id: a.id, key: a.key, title: a.title, short: a.short, domain: a.domain, group: GROUP_OF[a.domain] || 'utilities', plant: a.plant, plantName: a.plantName,
    engine: a.engine, once: !!(a.impactOnce || a.key === 'PM'), impactLakh: a.impactLakh || 0, frac, approvedLakh: (a.impactLakh || 0) * frac, openLakh: (a.impactLakh || 0) * (1 - frac), appliedAt, route: a.route, actionsApplied, actionsTotal, earlier: !!a.earlier,
  });
  const out = live.filter((a) => a.status !== 'dismissed').map((a) => {
    const done = a.actions.filter((x) => x.applied).length;
    return row(a, a.actions.length ? done / a.actions.length : 0, ADV.ledger[a.id]?.firstAt || null, done, a.actions.length);
  });
  for (const l of Object.values(ADV.ledger)) if (!seen.has(l.id)) out.push(row(l, 1, l.firstAt, l.applied.size, l.total));
  return out;
}

const sum = (rows, k) => rows.reduce((s, r) => s + r[k], 0);
const roll = (rows) => ({ n: rows.length, openLakh: round(sum(rows, 'openLakh'), 1), approvedLakh: round(sum(rows, 'approvedLakh'), 1), totalLakh: round(sum(rows, 'impactLakh'), 1) });

/** Cement tonnes a month at the live output rate (the o.output KPI, in TPD). */
const cementT = (pid) => Math.max(1, byKpi['o.output'].live(pid) * DAYS);
const perT = (lakh, t) => round((lakh * 1e5) / t, 1);

/**
 * The "still open" ₹ lakh, one plant or all: monthly advisories by default, the one-off predictive-maintenance items with `once = true`.
 * This is the ONE calculation behind the ledger's "Still open", the bell and header line, the Executive summary and the Advisory page's
 * "Impact still open" card: an advisory with some actions applied counts only for the part not yet approved (applied ÷ total actions).
 */
function openLakh(pid, once = false) {
  return entries().filter((r) => r.once === once && (!pid || r.plant === pid)).reduce((s, r) => s + r.openLakh, 0);
}

function ledger() {
  const all = entries();
  const rows = all.filter((r) => !r.once);
  const once = all.filter((r) => r.once);
  const plants = PLANTS.map((p) => {
    const r = rows.filter((x) => x.plant === p.id);
    const t = cementT(p.id);
    const a = roll(r);
    return { plant: p.id, plantName: p.name, ...a, cementTpd: Math.round(t / DAYS), perTFound: perT(a.totalLakh, t), perTApproved: perT(a.approvedLakh, t) };
  });
  const tFleet = PLANTS.reduce((s, p) => s + cementT(p.id), 0);
  const fleet = { ...roll(rows), cementTpd: Math.round(tFleet / DAYS) };
  fleet.perTFound = perT(fleet.totalLakh, tFleet);
  fleet.perTApproved = perT(fleet.approvedLakh, tFleet);
  // Same rows as the approved ₹ total: advisories with at least one applied action, and the actions applied on them.
  const approvedRows = rows.filter((r) => r.actionsApplied > 0);
  fleet.appliedEntries = approvedRows.length;
  fleet.appliedActions = approvedRows.reduce((s, r) => s + r.actionsApplied, 0);
  fleet.earlierLakh = round(sum(rows.filter((r) => r.earlier), 'approvedLakh'), 1); // the part of Approved that is the demo's simulated earlier history
  fleet.earlierActions = approvedRows.filter((r) => r.earlier).reduce((s, r) => s + r.actionsApplied, 0); // approved on earlier days (the demo's simulated history, see demoSeed.js)
  const engines = [...new Set(rows.map((r) => r.engine))].map((e) => ({ engine: e, ...roll(rows.filter((r) => r.engine === e)) })).sort((a, b) => b.totalLakh - a.totalLakh);
  const domains = DOMAIN_GROUPS.map(([key, label]) => ({ key, label, ...roll(rows.filter((r) => r.group === key)) }));
  const oneOff = { ...roll(once), items: once.map((r) => ({ id: r.id, title: r.short || r.title, plantName: r.plantName, impactLakh: round(r.impactLakh, 1), approvedLakh: round(r.approvedLakh, 1), status: r.frac >= 1 ? 'approved' : r.frac > 0 ? 'partly approved' : 'open' })) };
  const applied = all.filter((r) => r.appliedAt).sort((a, b) => b.appliedAt - a.appliedAt).map((r) => ({
    id: r.id, key: r.key, title: r.short || r.title, plant: r.plant, plantName: r.plantName, domain: r.group, engine: r.engine, impactLakh: round(r.impactLakh, 1),
    approvedLakh: round(r.approvedLakh, 1), actionsApplied: r.actionsApplied, actionsTotal: r.actionsTotal, appliedAt: new Date(r.appliedAt).toISOString(), complete: r.frac >= 1, route: r.route, oneOff: r.once, earlier: r.earlier, proof: ADV.proofOf(r.id),
  }));
  return { estimated: NOTE, basis: 'Monthly estimate per advisory · ₹ per tonne uses live cement output (TPD × 30 days)', fleet, plants, engines, domains, oneOff, applied };
}

module.exports = { ledger, entries, openLakh };
