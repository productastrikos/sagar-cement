// Demo start state: a plant that has already been running the AI for a few weeks.
//
// A cold start would show "approved ₹0.0 lakh" on the AI impact page, "0 actions applied" and an empty Fleet supervisor
// inbox, which says nothing about what the product does. So the demo starts with a short SIMULATED history:
//
//   · AI impact: a handful of recommendations people approved on earlier days (one or two per plant). They sit in the AI impact
//     ledger exactly like a recommendation applied today, so found = open + approved and every screen quoting them agrees.
//   · Fleet supervisor: a few questions already decided (approved, edited, rejected) and two still waiting for a decision.
//
// Nothing here is real Sagar data. It is switched on by server/index.js (and the self-test's seeded mode), and "Reset demo" puts it
// back, so the start state is the same every time. With it off (the default for the unit self-tests) the ledger and inbox start empty.

const { byId } = require('../domain/plants');
const ADV = require('./advisory');
const { audit, notifications } = require('./store');
const { USERS } = require('../data/users');

const DAY = 86400000;
const OWNER = { energy: 'usr-energy', quality: 'usr-quality', process: 'usr-process', utilities: 'usr-plant', data: 'usr-admin' }; // who applied each earlier recommendation

/** Drop the audit rows an earlier seeding added, so a reset puts the history back once, not on top of itself. */
function dropSeededAudit() { for (let i = audit.length - 1; i >= 0; i--) if (audit[i].seeded) audit.splice(i, 1); }
/** Seeded rows are marked `seeded: true`, carry the time they stand for, and are filed in time order among the real ones (newest first). */
function fileSeededAudit(rows) {
  audit.push(...rows);
  audit.sort((a, b) => String(b.ts).localeCompare(String(a.ts)));
  if (audit.length > 400) audit.length = 400;
}
const tariff = (pid) => ({ TG: 'TGERC', AP: 'APERC', MP: 'MPERC', OD: 'OERC' }[byId[pid].state] || 'state');

/** Recommendations people approved on earlier days. `actions` is how many of the advisory's steps were applied; all of them were. */
const EARLIER = [
  { plant: 'MTP', domain: 'energy', daysAgo: 9, lakh: 2.6, actions: 2, route: '/energy', engine: () => 'S!aP solar PR model', short: 'Solar panels cleaned', title: 'Solar performance ratio had dropped: panels cleaned and string faults cleared' },
  { plant: 'DCP', domain: 'energy', daysAgo: 12, lakh: 6.4, actions: 2, route: '/power', engine: () => 'S!aP power-quality rules', short: 'Power factor held at 0.98', title: 'Low power factor on kVAh billing: capacitor stages restored' },
  { plant: 'GDP', domain: 'quality', daysAgo: 6, lakh: 4.1, actions: 3, route: '/prediction', engine: () => 'S!aP 28-day strength forecaster v2.0 (gradient boosting in production; simulated here)', short: 'Fly ash share raised on one mill', title: 'PPC shipped above its strength target: a trial of a higher fly ash share' },
  { plant: 'JRB', domain: 'energy', daysAgo: 5, lakh: 3.7, actions: 2, route: '/dispatch', engine: (p) => `S!aP merit-order optimiser + ${tariff(p)} tariff engine`, short: 'Grinding moved out of peak slots', title: 'Cement mill hours moved out of the peak tariff slots' },
  { plant: 'BYV', domain: 'utilities', daysAgo: 8, lakh: 1.9, actions: 2, route: '/utilities/air', engine: () => 'S!aP facility & utilities rules', short: 'Compressed-air leaks sealed', title: 'Compressed-air leak load above target: leaks tagged and sealed' },
  { plant: 'JJP', domain: 'data', daysAgo: 3, lakh: 0.8, actions: 1, route: '/connectivity', engine: () => 'S!aP data-health monitor', short: 'Edge link restored, backlog replayed', title: 'Edge gateway link dropped: restored and the stored readings replayed in order' },
  { plant: 'DCP', domain: 'process', daysAgo: 14, lakh: 5.2, actions: 3, route: '/efficiency', engine: () => 'S!aP process-efficiency model', short: 'Preheater false air sealed', title: 'Preheater false air above 5%: expansion joints and inlet seals repaired' },
];

function seedImpact() {
  const now = Date.now();
  const rows = [];
  EARLIER.forEach((e, i) => {
    const id = `ADV-EARLIER-${e.plant}-${i + 1}`;
    const who = USERS.find((u) => u.id === OWNER[e.domain]);
    rows.push({ id: `AUD-SEED-${i + 1}`, ts: new Date(now - e.daysAgo * DAY).toISOString(), user: who.fullName, role: who.roleLabel, action: 'Applied AI recommendation', target: `${byId[e.plant].name} · ${e.short}`, advisory: id, seeded: true });
    ADV.ledger[id] = {
      id, key: 'EARLIER', source: 'history', title: e.title, short: e.short, domain: e.domain, plant: e.plant, plantName: byId[e.plant].name, engine: e.engine(e.plant),
      impactLakh: e.lakh, route: e.route, total: e.actions, applied: new Set(Array.from({ length: e.actions }, (_, k) => k)), firstAt: now - e.daysAgo * DAY, before: null, earlier: true,
    };
  });
  fileSeededAudit(rows);
}

/** Questions already put to the Fleet supervisor, and how each was handled. `minAgo`: when it was asked. */
const FLEET_HISTORY = [
  { who: 'usr-plant', q: 'Which vehicles are in transit?', minAgo: 95, how: 'approve', decidedMin: 88 },
  { who: 'usr-quality', q: 'Which deliveries may be late?', minAgo: 70, how: 'edit-approve', decidedMin: 61, text: (d) => `${d.text}\n\nChecked with dispatch: the late loads are being held at the weighbridge and the customer has been told.` },
  { who: 'usr-energy', q: 'Which trucks are free for the next dispatch?', minAgo: 52, how: 'reply', decidedMin: 47, text: () => 'Two bulkers are free after unloading. Dispatch will release them to the next order in the queue at the top of the hour.' },
  { who: 'usr-process', q: 'Which vehicles need maintenance?', minAgo: 38, how: 'reject', decidedMin: 33, reason: 'Maintenance scheduling is not for this chat. Raise it with the fleet workshop so it reaches the work-order queue.' },
];
const FLEET_WAITING = [
  { who: 'usr-plant', q: 'Which deliveries may be late?', secAgo: 70 },
  { who: 'usr-energy', q: 'Which vehicles are in transit?', secAgo: 35 },
];

function seedFleetInbox() {
  const SUP = require('../fleet/supervisor');
  const FS = require('../fleet/sim');
  const user = (id) => USERS.find((u) => u.id === id);
  const manager = user('usr-fleet');
  const t0 = Date.now();
  const nA = audit.length; const nN = notifications.length;
  const draftOf = (q) => SUP.buildDraft(FS.world(), q);
  const made = [];
  for (const h of FLEET_HISTORY) {
    const at = t0 - h.minAgo * 60000;
    const draft = draftOf(h.q);
    const r = SUP.createRequest(user(h.who), h.q, draft, at);
    r.seeded = true;
    SUP.decide(manager, r.id, h.how, { text: h.text ? h.text(draft) : undefined, reason: h.reason }, t0 - h.decidedMin * 60000);
    made.push(r);
  }
  for (const w of FLEET_WAITING) { const r = SUP.createRequest(user(w.who), w.q, draftOf(w.q), t0 - w.secAgo * 1000); r.seeded = true; made.push(r); } // flagged delayed in time like any request, but sends no bell reminder
  // A seeded history is the start state, not news: it must not fill the bell. Its audit rows stay, marked `seeded` and dated to the moment they stand for.
  notifications.splice(0, Math.max(0, notifications.length - nN));
  const rows = audit.splice(0, audit.length - nA);
  for (const row of rows) {
    const r = made.find((x) => String(row.target).startsWith(x.id));
    row.seeded = true;
    if (r) row.ts = /raised/.test(row.action) || !r.decision ? r.createdAt : r.decision.at;
  }
  fileSeededAudit(rows);
}

function seed() {
  dropSeededAudit();
  seedImpact();
  seedFleetInbox();
}

module.exports = { dropSeededAudit, seed, seedImpact, seedFleetInbox, EARLIER };
