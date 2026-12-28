// "Notify the floor": a person raises an alert from a critical or high advisory, a second person approves it, and only then is
// it "sent" to field staff through a chosen channel. EVERYTHING HERE IS SIMULATED: no PA system, sign or device is connected.
// The sim shows a delivery per channel one tick after "sent" and a named shift role acknowledging a few ticks later.
//
//   Draft → Awaiting approval → Sent → Acknowledged        (or Awaiting approval → Rejected)
//
// Rules the server enforces (the client only hides buttons):
//   • who may request / approve comes from the role config (data/roles.js, key `floorAlerts`):
//       'approve'  the plant admin and the plant manager (own plant only) may request AND approve
//       'request'  the process engineer may request
//       none       everyone else (the Group head is view only, the fleet supervisor has no part in this)
//   • nobody approves their own alert, whatever their role
//   • nothing is "sent" before approval; sending, delivery and acknowledgement are produced by the simulation, never by a request
//   • every step is written to the audit log; Reset demo clears every alert

const { byId } = require('../domain/plants');
const { USERS } = require('../data/users');
const { ROLE_ACCESS } = require('../data/roles');
const { logAudit, notify } = require('./store');

const SIMULATED = 'Simulated broadcast: no PA, sign or device is connected.';
const DELIVER_TICKS = 1; // ticks after "sent" until the simulated delivery shows as delivered
const ACK_TICKS = 3; // ticks after "sent" until the simulated shift role acknowledges (the engine ticks every 5 s)

const CHANNELS = [
  { key: 'pa', label: 'Public address', delivery: 'Played on the area’s speakers' },
  { key: 'vms', label: 'Variable message sign', delivery: 'Shown on the area’s message sign' },
  { key: 'device', label: 'Smart device (mobile or watch)', delivery: 'Pushed to the shift’s devices in the area' },
];
const SEVERITIES = [{ key: 'notice', label: 'Notice' }, { key: 'warning', label: 'Warning' }, { key: 'critical', label: 'Critical' }];
const STATUS_LABEL = { draft: 'Draft', awaiting_approval: 'Awaiting approval', sent: 'Sent', acknowledged: 'Acknowledged', rejected: 'Rejected' };

// Areas come from the equipment a piece of advisory text already names. `who` is the simulated shift role that acknowledges.
const AREAS = [
  { key: 'kiln', label: 'Kiln and preheater', who: 'Shift lead, kiln', re: /\bkiln\b|preheater|burning zone|cyclone/i },
  { key: 'cooler', label: 'Clinker cooler', who: 'Shift lead, kiln', re: /\bcooler\b|red river|grate/i },
  { key: 'raw', label: 'Raw mill', who: 'Shift lead, raw mill', re: /raw mill|raw meal|raw-mix|raw mix/i },
  { key: 'coal', label: 'Coal mill', who: 'Shift lead, coal mill', re: /coal mill|petcoke/i },
  { key: 'cement', label: 'Cement mill', who: 'Shift lead, cement mill', re: /cement mill|\bCM\d\b|finish grinding|separator|Blaine|\bOPC\b|\bPPC\b|\bPSC\b/i },
  { key: 'silo', label: 'Silo area', who: 'Shift lead, silos', re: /\bsilo/i },
  { key: 'packing', label: 'Packing plant', who: 'Packing supervisor', re: /packing|packer/i },
  { key: 'lab', label: 'Laboratory', who: 'Lab shift chemist', re: /\blab\b|laboratory|\bXRF\b|\bXRD\b|calibration/i },
  { key: 'ccr', label: 'Central control room', who: 'CCR shift in-charge', re: /\bCCR\b|control room/i },
  { key: 'power', label: 'Power house and substation', who: 'Electrical shift engineer', re: /substation|APFC|capacitor|transformer|maximum demand|power factor|\bPF\b|feeder|kVAh|harmonic|incomer/i },
  { key: 'mcc', label: 'MCC room', who: 'Electrical shift engineer', re: /\bMCC\b|VFD room|package unit/i },
  { key: 'air', label: 'Compressor house', who: 'Utilities shift engineer', re: /compressed air|compressor|header pressure/i },
  { key: 'cooling', label: 'Cooling towers', who: 'Utilities shift engineer', re: /cooling tower|cooling water|\bCT-\d/i },
  { key: 'dg', label: 'DG house', who: 'Utilities shift engineer', re: /\bDG\b|diesel|genset/i },
  { key: 'yard', label: 'Gate and yard', who: 'Gate and yard supervisor', re: /\bgate\b|weighbridge|truck|\byard\b/i },
  { key: 'fire', label: 'Fire protection area', who: 'Fire and safety officer', re: /hydrant|\bfire\b|detector/i },
  { key: 'security', label: 'Perimeter', who: 'Security shift in-charge', re: /camera|perimeter|CCTV/i },
];
const WHOLE = { key: 'plant', label: 'Whole plant', who: 'Plant shift in-charge' };
const areaByKey = Object.fromEntries([...AREAS, WHOLE].map((a) => [a.key, a]));

const alerts = []; // newest first
let seq = 1000;

/* ── The advisory a request is made from ──────────────────────────────── */
const textOf = (a) => [a.title, a.short, a.cause, ...(a.evidence || []).map((e) => e.text), ...(a.actions || []).map((x) => x.text), a.line].filter(Boolean).join(' · ');
const eligibleAdvisory = (a) => !!a && a.status === 'open' && ['critical', 'high'].includes(a.severity);

/** Areas offered for an advisory: the equipment its own text names (in the order it first names them), then the whole plant. */
function areasFor(a) {
  const text = [a.title, a.short, a.cause, ...(a.evidence || []).map((e) => e.text), ...(a.actions || []).map((x) => x.text)].filter(Boolean).join(' · ');
  const hits = AREAS.map((ar) => ({ ar, at: text.search(ar.re) })).filter((x) => x.at >= 0);
  if (a.line && /^K\d/.test(a.line) && !hits.some((h) => h.ar.key === 'kiln')) hits.push({ ar: areaByKey.kiln, at: -1 });
  if (a.line && /^CM\d/.test(a.line) && !hits.some((h) => h.ar.key === 'cement')) hits.push({ ar: areaByKey.cement, at: -1 });
  hits.sort((x, y) => x.at - y.at);
  const own = a.line && /^K\d/.test(a.line) ? 'kiln' : a.line && /^CM\d/.test(a.line) ? 'cement' : null; // the advisory's own line (a kiln or a mill) comes first
  if (own) hits.sort((x, y) => (y.ar.key === own) - (x.ar.key === own));
  return [...hits.map((h) => ({ key: h.ar.key, label: h.ar.label })), { key: WHOLE.key, label: WHOLE.label }];
}

/* ── The drafted message: a fixed template, calm and short, built only from words and figures the advisory already holds ─ */
const clean = (s) => String(s || '').replace(/\s*→\s*/g, ' leading to ').replace(/\s+/g, ' ').trim().replace(/[.;:,]+$/, '');
/** The recommended action that concerns this area (by the equipment its role or text names); otherwise the first one. */
const actionFor = (a, ar) => (a.actions || []).find((x) => ar.re && ar.re.test(`${x.role} ${x.text}`)) || (a.actions || [])[0];
const firstClause = (s) => clean(String(s).split(/[;]|, | and /)[0]);
function draftMessage(a, { area, channel, severity }) {
  const ar = areaByKey[area] || WHOLE;
  const hazard = clean(a.short || a.title);
  const act = actionFor(a, ar);
  const instruction = clean(act ? act.text : 'Follow your shift lead’s instructions');
  const place = ar.key === 'plant' ? a.plantName : `${ar.label}, ${a.plantName}`;
  const lead = { critical: 'Urgent message', warning: 'Attention please', notice: 'For your information' }[severity] || 'Attention please';
  if (channel === 'vms') return `${(ar.key === 'plant' ? a.plantName : ar.label).toUpperCase()}: ${hazard.toUpperCase()}. ${firstClause(instruction).toUpperCase()}.`;
  if (channel === 'device') return `${a.plantName} · ${ar.label} · ${(SEVERITIES.find((s) => s.key === severity) || {}).label || 'Warning'}\n${hazard}. ${instruction}. Please acknowledge on your device.`;
  return `${lead}, ${place}. ${hazard}. ${instruction}. Please stay calm and follow your shift lead’s instructions.`;
}

/* ── Who may do what ──────────────────────────────────────────────────── */
const accessOf = (user) => (user && ROLE_ACCESS[user.role]) || {};
const floorRole = (user) => accessOf(user).floorAlerts || null; // 'approve' | 'request' | null
const plantOk = (user, plant) => { const lp = accessOf(user).lockedPlant; return !lp || lp === plant; };
const canRequest = (user, plant) => !!floorRole(user) && plantOk(user, plant);
const approvesFor = (user, plant) => floorRole(user) === 'approve' && plantOk(user, plant);
const canApprove = (user, al) => approvesFor(user, al.plant) && user.id !== al.requestedBy.id; // never your own alert, whatever your role
const approversFor = (plant, requesterId) => USERS.filter((u) => approvesFor(u, plant) && u.id !== requesterId);
const seesPlant = (u, plant) => u.role !== 'fleet_manager' && plantOk(u, plant);

const fail = (status, error, code) => Object.assign(new Error(error), { status, code });
const who = (u) => ({ id: u.id, name: u.fullName, role: u.roleLabel });
const step = (al, text) => al.history.push({ at: new Date().toISOString(), text });

/* ── Public: what a draft panel needs ─────────────────────────────────── */
function options(adv, user) {
  const areas = areasFor(adv);
  const severity = adv.severity === 'critical' ? 'critical' : 'warning';
  const defaults = { area: areas[0].key, channel: 'pa', severity };
  return {
    advisory: { id: adv.id, title: adv.title, short: adv.short, severity: adv.severity, plant: adv.plant, plantName: adv.plantName, engine: adv.engine },
    areas, channels: CHANNELS.map(({ key, label }) => ({ key, label })), severities: SEVERITIES, defaults,
    message: draftMessage(adv, defaults),
    canRequest: canRequest(user, adv.plant),
    approvers: approversFor(adv.plant, user.id).map((u) => ({ name: u.fullName, role: u.roleLabel })),
    simulated: SIMULATED,
  };
}

function draftFor(adv, user, q = {}) {
  if (!eligibleAdvisory(adv)) throw fail(409, 'Alerts can be raised only from an open critical or high advisory.', 'not_eligible');
  const o = options(adv, user);
  const area = o.areas.some((x) => x.key === q.area) ? q.area : o.defaults.area;
  const channel = CHANNELS.some((c) => c.key === q.channel) ? q.channel : o.defaults.channel;
  const severity = SEVERITIES.some((s) => s.key === q.severity) ? q.severity : o.defaults.severity;
  return { ...o, selected: { area, channel, severity }, message: draftMessage(adv, { area, channel, severity }) };
}

/* ── Requests ─────────────────────────────────────────────────────────── */
function validate(adv, body) {
  const areas = areasFor(adv);
  if (!areas.some((x) => x.key === body.area)) throw fail(400, 'Choose an area the advisory names, or the whole plant.', 'bad_area');
  if (!CHANNELS.some((c) => c.key === body.channel)) throw fail(400, 'Choose a channel.', 'bad_channel');
  if (!SEVERITIES.some((s) => s.key === body.severity)) throw fail(400, 'Choose a severity.', 'bad_severity');
  const message = String(body.message || '').trim();
  if (message.length < 8 || message.length > 700) throw fail(400, 'The message must be between 8 and 700 characters.', 'bad_message');
  return { area: body.area, channel: body.channel, severity: body.severity, message };
}

function create(adv, user, body) {
  if (!eligibleAdvisory(adv)) throw fail(409, 'Alerts can be raised only from an open critical or high advisory.', 'not_eligible');
  if (!canRequest(user, adv.plant)) throw fail(403, floorRole(user) ? `Your role can raise alerts only for ${byId[accessOf(user).lockedPlant].name}.` : 'Your role cannot raise floor alerts.', 'floor_role');
  const f = validate(adv, body);
  if (body.submit && !approversFor(adv.plant, user.id).length) throw fail(409, `Nobody else can approve alerts for ${adv.plantName} in this demo, and you cannot approve your own. Another person with approval rights (the Group digital lead or the plant manager) has to raise it, or you can save a draft.`, 'no_approver'); // refused before anything is created, so no stray draft is left
  const al = {
    id: `FA-${++seq}`, plant: adv.plant, plantName: adv.plantName, advisoryId: adv.id, advisoryTitle: adv.title, advisorySeverity: adv.severity,
    area: f.area, areaLabel: areaByKey[f.area].label, channel: f.channel, channelLabel: CHANNELS.find((c) => c.key === f.channel).label, severity: f.severity, message: f.message,
    status: 'draft', requestedBy: who(user), createdAt: new Date().toISOString(), submittedAt: null, approver: null, decidedAt: null, reason: null,
    sentAt: null, delivery: [], ackBy: null, ackAt: null, age: 0, history: [],
  };
  alerts.unshift(al);
  step(al, `Draft saved by ${user.fullName}`);
  logAudit(user, 'Floor alert: draft saved', `${al.plantName} · ${al.areaLabel} · ${al.channelLabel}`, { alertId: al.id, advisory: adv.id });
  if (body.submit) submit(al, user);
  return al;
}

function submit(al, user) {
  if (al.requestedBy.id !== user.id) throw fail(403, 'Only the person who raised the alert can submit it.', 'not_requester');
  if (al.status !== 'draft') throw fail(409, 'Only a draft can be submitted.', 'bad_state');
  const approvers = approversFor(al.plant, user.id);
  if (!approvers.length) throw fail(409, `Nobody else can approve alerts for ${al.plantName} in this demo, and you cannot approve your own. Another person with approval rights (the Group digital lead or the plant manager) has to raise it.`, 'no_approver');
  al.status = 'awaiting_approval'; al.submittedAt = new Date().toISOString();
  step(al, `Submitted for approval by ${user.fullName}`);
  logAudit(user, 'Floor alert: submitted for approval', `${al.plantName} · ${al.areaLabel} · ${al.channelLabel}`, { alertId: al.id });
  notify('workorder', 'Floor alert awaiting your approval', `${user.fullName} asks to alert ${al.areaLabel}, ${al.plantName}, by ${al.channelLabel.toLowerCase()}.`, '/command', al.plant, { userIds: approvers.map((u) => u.id) });
  return al;
}

function update(al, user, adv, body) {
  if (al.requestedBy.id !== user.id) throw fail(403, 'Only the person who raised the alert can change it.', 'not_requester');
  if (al.status !== 'draft') throw fail(409, 'Only a draft can be changed.', 'bad_state');
  if (!eligibleAdvisory(adv)) throw fail(409, 'The advisory is no longer open as critical or high, so this draft cannot be changed.', 'not_eligible');
  const f = validate(adv, body);
  Object.assign(al, { area: f.area, areaLabel: areaByKey[f.area].label, channel: f.channel, channelLabel: CHANNELS.find((c) => c.key === f.channel).label, severity: f.severity, message: f.message });
  step(al, `Draft edited by ${user.fullName}`);
  logAudit(user, 'Floor alert: draft edited', `${al.plantName} · ${al.areaLabel} · ${al.channelLabel}`, { alertId: al.id });
  if (body.submit) submit(al, user);
  return al;
}

/* ── Decisions ────────────────────────────────────────────────────────── */
function decide(al, user, approve, reason) {
  if (al.status !== 'awaiting_approval') throw fail(409, 'This alert is not waiting for a decision.', 'bad_state');
  if (al.requestedBy.id === user.id) throw fail(403, 'You cannot decide your own alert; another approver must.', 'own_alert');
  if (!approvesFor(user, al.plant)) throw fail(403, floorRole(user) === 'approve' ? `Your role can approve alerts only for ${byId[accessOf(user).lockedPlant].name}.` : 'Your role cannot approve floor alerts.', 'floor_role');
  const why = String(reason || '').trim();
  if (!approve && why.length < 3) throw fail(400, 'Give a reason for rejecting, so the requester knows why.', 'reason_required');
  al.approver = who(user); al.decidedAt = new Date().toISOString();
  if (!approve) {
    al.status = 'rejected'; al.reason = why;
    step(al, `Rejected by ${user.fullName}: ${why}`);
    logAudit(user, 'Floor alert: rejected', `${al.plantName} · ${al.areaLabel} · ${why}`, { alertId: al.id });
    notify('workorder', 'Floor alert rejected', `${user.fullName} rejected the alert for ${al.areaLabel}, ${al.plantName}: ${why}`, '/command', al.plant, { userIds: [al.requestedBy.id] });
    return al;
  }
  // Approved: this is the only place an alert becomes "sent".
  al.status = 'sent'; al.sentAt = new Date().toISOString(); al.age = 0; al.reason = why || null;
  al.delivery = [{ channel: al.channel, label: al.channelLabel, text: CHANNELS.find((c) => c.key === al.channel).delivery, state: 'delivering', at: null }];
  step(al, `Approved by ${user.fullName}; sent (simulated)`);
  logAudit(user, 'Floor alert: approved and sent (simulated)', `${al.plantName} · ${al.areaLabel} · ${al.channelLabel}`, { alertId: al.id });
  notify('verified', 'Floor alert approved', `${user.fullName} approved your alert for ${al.areaLabel}, ${al.plantName}. ${SIMULATED}`, '/command', al.plant, { userIds: [al.requestedBy.id] });
  const audience = USERS.filter((u) => seesPlant(u, al.plant)).map((u) => u.id);
  notify(al.severity === 'critical' ? 'urgent' : 'workorder', `Floor alert sent: ${al.areaLabel}, ${al.plantName}`, `${al.message.replace(/\n/g, ' ')} (${al.channelLabel}) ${SIMULATED}`, '/advisory', al.plant, { userIds: audience });
  return al;
}

/** One engine tick: simulated delivery, then the simulated acknowledgement. Only a "sent" alert ever moves. */
function tick() {
  for (const al of alerts) {
    if (al.status !== 'sent') continue;
    al.age += 1;
    const now = new Date().toISOString();
    if (al.age >= DELIVER_TICKS) {
      for (const d of al.delivery) if (d.state !== 'delivered') { d.state = 'delivered'; d.at = now; logAudit(null, 'Floor alert: delivered (simulated)', `${al.plantName} · ${al.areaLabel} · ${d.label}`, { alertId: al.id }); step(al, `Delivered by ${d.label} (simulated)`); }
    }
    if (al.age >= ACK_TICKS && al.delivery.every((d) => d.state === 'delivered')) {
      al.status = 'acknowledged'; al.ackBy = areaByKey[al.area].who; al.ackAt = now;
      step(al, `Acknowledged by ${al.ackBy} (simulated)`);
      logAudit(null, 'Floor alert: acknowledged (simulated)', `${al.plantName} · ${al.areaLabel} · ${al.ackBy}`, { alertId: al.id });
      notify('verified', 'Floor alert acknowledged', `${al.ackBy} acknowledged the alert for ${al.areaLabel}, ${al.plantName}. ${SIMULATED}`, '/command', al.plant, { userIds: [al.requestedBy.id, al.approver.id] });
    }
  }
}

/* ── Views ────────────────────────────────────────────────────────────── */
function view(al, user) {
  const mine = al.requestedBy.id === user.id;
  const { age, ...pub } = al;
  return {
    ...pub, statusLabel: STATUS_LABEL[al.status], simulated: SIMULATED,
    can: { approve: al.status === 'awaiting_approval' && canApprove(user, al), edit: mine && al.status === 'draft', submit: mine && al.status === 'draft' },
  };
}
/** The log, as one person may see it: a plant manager sees their own plant only; everyone else sees every plant. */
function listFor(user, plant) {
  if (user.role === 'fleet_manager') throw fail(403, 'The fleet supervisor has no part in floor alerts.', 'floor_role');
  const lp = accessOf(user).lockedPlant;
  return alerts.filter((a) => (!lp || a.plant === lp) && (!plant || a.plant === plant)).map((a) => view(a, user));
}
/** For /live: the alerts on each advisory (so every advisory row can show them) and how many are waiting for this person. */
function liveFor(user) {
  if (user.role === 'fleet_manager') return { byAdvisory: {}, waiting: 0 };
  const lp = accessOf(user).lockedPlant;
  const byAdvisory = {};
  let waiting = 0;
  for (const a of alerts) {
    if (lp && a.plant !== lp) continue;
    (byAdvisory[a.advisoryId] = byAdvisory[a.advisoryId] || []).push({ id: a.id, status: a.status, statusLabel: STATUS_LABEL[a.status], areaLabel: a.areaLabel, channelLabel: a.channelLabel });
    if (a.status === 'awaiting_approval' && canApprove(user, a)) waiting += 1;
  }
  return { byAdvisory, waiting };
}
const find = (id) => alerts.find((a) => a.id === id);
function reset() { alerts.length = 0; seq = 1000; }

module.exports = {
  alerts, CHANNELS, SEVERITIES, AREAS, STATUS_LABEL, SIMULATED, DELIVER_TICKS, ACK_TICKS,
  areasFor, draftMessage, draftFor, eligibleAdvisory, textOf, canRequest, approversFor, canApprove, approvesFor,
  create, submit, update, decide, tick, view, listFor, liveFor, find, reset, fail, floorRole,
};
