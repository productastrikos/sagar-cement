// Supervisor chat engine — module-agnostic. A module (Fleet management today) registers ONE plain
// config object (see ../fleet/supervisorConfig.js) and gets the whole flow:
//
//   question → AI draft (the module's draft builder) → request "awaiting supervisor" → a human
//   approves, edits, replies or rejects → only then does the requester receive anything.
//
// Every request carries a `module` field. The engine knows nothing about what a module's
// questions are about; it only calls the config:
//
//   id               short module id, stored as `module` on each request ('fleet')
//   label            word used in notifications and audit lines ('Fleet' → "Fleet request FR-1001…")
//   title            the module's name in the inbox filter ('Fleet management')
//   idPrefix         request id prefix ('FR')
//   supervisorRoles  roles that may open the inbox and decide this module's requests
//   routes           { inbox, chat }: client routes notifications link to
//   limits           { maxQuestion, maxOpenPerUser }   (optional, default 500 and 5)
//   delayMin         minutes before an unhandled request is "delayed"   (optional)
//   suggestions()    → suggested questions for the chat
//   needsApproval(question, draft) → boolean: false = answered automatically, no supervisor
//   draft(question)  → Promise<draft>: { text, answerable, intent, used, asOf, via }
//   simulated, note  → shown on the data and on every payload
//
// Rules the engine enforces for every module: a requester can never decide their own request; the
// requester gets nothing derived from the draft until a decision; a request nobody handles for the
// delay is flagged once and the module's supervisors get a reminder; everything is audited.
// State is in memory and cleared by Reset demo.

const { USERS } = require('../data/users');
const { logAudit, notify, notifications } = require('../sim/store');

const MAX_TEXT = 2000;
const DEFAULT_LIMITS = { maxQuestion: 500, maxOpenPerUser: 5 };

const envMin = Number(process.env.SUPERVISOR_DELAY_MIN || process.env.FLEET_SUPERVISOR_DELAY_MIN); // FLEET_… kept: it is the documented name
let delayOverrideMs = null; // tests
const DEFAULT_DELAY_MIN = envMin > 0 ? envMin : 3;

const modules = {};
let requests = [];
const seq = {};

/* ── Registry ─────────────────────────────────────────────────────────────── */
const REQUIRED = ['id', 'label', 'title', 'idPrefix', 'supervisorRoles', 'routes', 'suggestions', 'needsApproval', 'draft'];
function register(cfg) {
  const missing = REQUIRED.filter((k) => cfg?.[k] == null);
  if (missing.length) throw new Error(`Supervisor module config is missing: ${missing.join(', ')}`);
  if (!Array.isArray(cfg.supervisorRoles) || !cfg.supervisorRoles.length) throw new Error('Supervisor module config needs at least one supervisor role');
  modules[cfg.id] = cfg;
  seq[cfg.id] = seq[cfg.id] ?? 1000;
  return cfg;
}
function unregister(id) {
  delete modules[id]; delete seq[id];
  requests = requests.filter((r) => r.module !== id);
}
const config = (id) => modules[id] || null;
const moduleIds = () => Object.keys(modules);
const limitsOf = (cfg) => ({ ...DEFAULT_LIMITS, ...(cfg.limits || {}) });
const delayMsOf = (cfg) => delayOverrideMs ?? (cfg.delayMin > 0 ? cfg.delayMin : DEFAULT_DELAY_MIN) * 60000;
const setDelayMs = (ms) => { delayOverrideMs = ms; };
const getDelayMs = (id) => delayMsOf(modules[id] || { delayMin: 0 });
const resetDelay = () => { delayOverrideMs = null; };

const isSupervisor = (moduleId, user) => !!user && !!modules[moduleId] && modules[moduleId].supervisorRoles.includes(user.role);
const supervisorsExcept = (cfg, id) => USERS.filter((u) => cfg.supervisorRoles.includes(u.role) && u.id !== id).map((u) => u.id);
const sourceOf = (cfg) => `${cfg.id}-chat`; // tags this module's private notifications so Reset demo can remove them
const lower = (cfg) => `${cfg.label.toLowerCase()} supervisor`;
const nowIso = (now) => new Date(now).toISOString();

/* ── Requests ─────────────────────────────────────────────────────────────── */
function createRequest(moduleId, user, question, draft, now = Date.now()) {
  const cfg = modules[moduleId];
  if (!cfg) throw new Error(`Unknown supervisor module: ${moduleId}`);
  const q = String(question || '').trim();
  const r = {
    id: `${cfg.idPrefix}-${++seq[moduleId]}`, module: moduleId, userId: user.id, userName: user.fullName, userRole: user.roleLabel,
    question: q, createdAt: nowIso(now), at: now, status: 'awaiting', delayed: false, delayedAt: null, draft, decision: null,
  };
  requests.push(r);
  logAudit(user, `${cfg.label} supervisor request raised`, `${r.id} · ${q.slice(0, 80)}`);
  if (!cfg.needsApproval(q, draft)) {
    // No supervisor needed for this question: the draft is the answer, and the record says so.
    r.status = 'approved';
    r.decision = { how: 'auto', by: `${cfg.label} assistant (automatic)`, byRole: 'AI draft, no approval needed', byId: null, at: nowIso(now), text: draft.text, reason: null };
    logAudit(null, `Answered ${lower(cfg)} question automatically`, `${r.id} · ${r.userName}`);
    return r;
  }
  const sup = supervisorsExcept(cfg, user.id);
  if (sup.length) notify('workorder', `${cfg.label} request ${r.id} needs a decision`, `${user.fullName} asked the ${lower(cfg)} a question. Open the Supervisor inbox.`, cfg.routes.inbox, undefined, { userIds: sup, source: sourceOf(cfg) });
  return r;
}

const find = (id) => requests.find((r) => r.id === id);

function decide(user, id, how, payload = {}, now = Date.now()) {
  const fail = (status, error) => ({ ok: false, status, error });
  const r = find(id);
  if (!r) return isSupervisorOfAny(user) ? fail(404, 'No such request') : fail(403, 'Insufficient role for this action');
  const cfg = modules[r.module];
  if (!isSupervisor(r.module, user)) return fail(403, 'Insufficient role for this action');
  if (r.userId === user.id) return fail(403, 'You cannot decide your own request. Another supervisor must.');
  if (r.status !== 'awaiting') return fail(409, `This request was already decided (${r.status}).`);
  let text = null; let reason = null;
  if (how === 'approve') text = r.draft.text;
  else if (how === 'edit-approve' || how === 'reply') {
    text = String(payload.text || '').trim();
    if (!text) return fail(400, 'Write the reply text.');
    if (text.length > MAX_TEXT) return fail(400, `Keep the reply under ${MAX_TEXT} characters.`);
  } else if (how === 'reject') {
    reason = String(payload.reason || '').trim();
    if (!reason) return fail(400, 'A reason is required to reject a request.');
    if (reason.length > 300) return fail(400, 'Keep the reason under 300 characters.');
  } else return fail(400, 'Unknown decision');
  r.status = how === 'reject' ? 'rejected' : 'approved';
  r.decision = { how, by: user.fullName, byRole: user.roleLabel, byId: user.id, at: nowIso(now), text, reason };
  const lc = lower(cfg);
  const label = { approve: `Approved ${lc} reply`, 'edit-approve': `Edited and approved ${lc} reply`, reply: `Replied to ${lc} request`, reject: `Rejected ${lc} request` }[how];
  logAudit(user, label, `${r.id} · ${r.userName}${reason ? ` · ${reason}` : ''}`);
  const title = how === 'reject' ? `${cfg.label} supervisor: request ${r.id} was not approved` : `${cfg.label} supervisor replied to ${r.id}`;
  const body = how === 'reject' ? `Not approved by ${user.fullName}. Open the chat to read the reason.` : `${how === 'reply' ? 'Reply from' : 'Approved by'} ${user.fullName}. Open the chat to read it.`;
  notify(how === 'reject' ? 'urgent' : 'verified', title, body, cfg.routes.chat, undefined, { userIds: [r.userId], source: sourceOf(cfg) });
  return { ok: true, request: r };
}
const isSupervisorOfAny = (user) => moduleIds().some((id) => isSupervisor(id, user));

/** Flag requests nobody has handled for the module's delay and remind that module's supervisors, once each. */
function tick(now = Date.now()) {
  let n = 0;
  for (const r of requests) {
    const cfg = modules[r.module];
    const dms = delayMsOf(cfg);
    if (r.status !== 'awaiting' || r.delayed || now - r.at < dms) continue;
    r.delayed = true; r.delayedAt = nowIso(now); n += 1;
    logAudit(null, `${cfg.label} supervisor request delayed`, `${r.id} · waiting ${Math.round((now - r.at) / 60000)} min`);
    const sup = r.seeded ? [] : supervisorsExcept(cfg, r.userId); // a seeded demo request is flagged delayed like any other, but sends no reminder to the bell
    if (sup.length) notify('urgent', `${cfg.label} request ${r.id} is waiting`, `Nobody has handled it for ${Math.round((dms / 60000) * 10) / 10} min. Open the Supervisor inbox.`, cfg.routes.inbox, undefined, { userIds: sup, source: sourceOf(cfg) });
  }
  return n;
}

/* ── What each side may see ───────────────────────────────────────────────── */
/** The requester's own conversation in one module: the question, and a reply only once decided. Never a draft. */
function conversation(user, moduleId) {
  return requests.filter((r) => r.module === moduleId && r.userId === user.id).map((r) => {
    const base = { id: r.id, module: r.module, question: r.question, createdAt: r.createdAt };
    if (r.status === 'awaiting') return { ...base, status: 'awaiting', delayed: r.delayed };
    const d = r.decision;
    if (r.status === 'rejected') return { ...base, status: 'rejected', reason: d.reason, by: d.by, byRole: d.byRole, at: d.at };
    return { ...base, status: 'answered', text: d.text, how: d.how, by: d.by, byRole: d.byRole, at: d.at, badge: d.how === 'reply' ? 'Reply from supervisor' : d.how === 'auto' ? 'Answered automatically' : 'Approved by' };
  });
}

function item(r, viewer) {
  return {
    id: r.id, module: r.module, moduleLabel: modules[r.module].title, question: r.question, requester: { id: r.userId, name: r.userName, role: r.userRole }, createdAt: r.createdAt, status: r.status, delayed: r.delayed, delayedAt: r.delayedAt, seeded: !!r.seeded,
    own: r.userId === viewer.id, draft: { text: r.draft.text, answerable: r.draft.answerable, intent: r.draft.intent, via: r.draft.via, asOf: r.draft.asOf }, used: r.draft.used, decision: r.decision,
  };
}

/** The supervisor's inbox. `module` filters to one module (omitted or 'all' = every module the viewer supervises). */
function inbox(viewer, { module: only, now = Date.now() } = {}) {
  tick(now);
  const mine = moduleIds().filter((id) => isSupervisor(id, viewer));
  const scope = only && only !== 'all' ? mine.filter((id) => id === only) : mine;
  const rs = requests.filter((r) => scope.includes(r.module));
  const awaiting = rs.filter((r) => r.status === 'awaiting').map((r) => item(r, viewer));
  const history = rs.filter((r) => r.status !== 'awaiting').map((r) => item(r, viewer)).sort((a, b) => b.decision.at.localeCompare(a.decision.at));
  const first = modules[scope[0] || mine[0]];
  return {
    simulated: !!first?.simulated, note: first?.note, delayMin: Math.round((getDelayMs(scope[0] || mine[0]) / 60000) * 10) / 10,
    module: only && only !== 'all' ? only : 'all', modules: mine.map((id) => ({ id, label: modules[id].title })),
    counters: { awaiting: awaiting.length, approved: history.filter((r) => r.status === 'approved').length, rejected: history.filter((r) => r.status === 'rejected').length, delayed: awaiting.filter((r) => r.delayed).length },
    awaiting: awaiting.sort((a, b) => a.createdAt.localeCompare(b.createdAt)), history,
  };
}

const openCount = (user, moduleId) => requests.filter((r) => r.module === moduleId && r.userId === user.id && r.status === 'awaiting').length;
const suggestions = (moduleId) => modules[moduleId].suggestions();
const draftFor = (moduleId, question) => Promise.resolve(modules[moduleId].draft(question));

/** Reset demo: every module's requests and private notifications go; request numbers restart. */
function reset() {
  requests = [];
  for (const id of Object.keys(seq)) seq[id] = 1000;
  const sources = new Set(moduleIds().map((id) => sourceOf(modules[id])));
  for (let i = notifications.length - 1; i >= 0; i--) if (sources.has(notifications[i].target?.source)) notifications.splice(i, 1);
}

/** One module's view of the engine, with its id filled in. Fleet's `server/fleet/supervisor.js` is `bind(fleetConfig)`. */
function bind(cfg) {
  register(cfg);
  const id = cfg.id;
  const lim = limitsOf(cfg);
  return {
    config: cfg, id, SUPERVISOR_ROLES: cfg.supervisorRoles, MAX_Q: lim.maxQuestion, MAX_OPEN_PER_USER: lim.maxOpenPerUser, NOTE: cfg.note,
    isSupervisor: (user) => isSupervisor(id, user),
    buildDraft: cfg.buildDraft, draftFor: (q) => draftFor(id, q), numbersFromDraft: cfg.numbersFromDraft, fmtAt: cfg.fmtAt,
    createRequest: (user, q, draft, now) => createRequest(id, user, q, draft, now),
    decide, tick, reset, all: () => requests.filter((r) => r.module === id),
    find: (rid) => { const r = find(rid); return r && r.module === id ? r : undefined; }, // this module's requests only
    conversation: (user) => conversation(user, id),
    inbox: (viewer, now) => inbox(viewer, { module: id, now }),
    openCount: (user) => openCount(user, id), suggestions: () => suggestions(id),
    setDelayMs, getDelayMs: () => getDelayMs(id),
  };
}

module.exports = {
  register, unregister, config, moduleIds, limitsOf, isSupervisor, createRequest, decide, tick, conversation, inbox, openCount, suggestions, draftFor,
  reset, bind, find, all: () => requests, setDelayMs, getDelayMs, resetDelay, MAX_TEXT,
};
