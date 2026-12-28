// Audit trail and notification feed — in memory, capped, newest first.

const audit = [];
const notifications = [];
let seq = 3200;

function logAudit(user, action, target, extra = {}) {
  audit.unshift({
    id: `AUD-${++seq}`, ts: new Date().toISOString(),
    user: user?.fullName || 'system', role: user?.roleLabel || 'S!aP engine',
    action, target, ...extra,
  });
  if (audit.length > 400) audit.length = 400;
}

// `target` (optional) is { userIds: [...] }: the notice is then private to those users (and read per user).
// Without it the notice is for everyone, exactly as before.
function notify(kind, title, body, route, plant, target) {
  // Collapse repeats of the same notice within 10 minutes.
  const dupe = !target && notifications.find((n) => !n.target && n.title === title && Date.now() - n.at < 10 * 60 * 1000);
  if (dupe) return dupe;
  const n = { id: `N-${++seq}`, at: Date.now(), kind, title, body, route, plant, read: false, ...(target ? { target, readBy: [] } : {}) };
  notifications.unshift(n);
  if (notifications.length > 60) notifications.length = 60;
  return n;
}

/** Is this notice for this user? Untargeted notices are for everyone. */
const visibleTo = (n, user) => !n.target || (!!user && n.target.userIds.includes(user.id));
/** What a user is sent: no targeting details, and `read` is per user for private notices. */
function viewFor(n, user) {
  const { target, readBy, ...pub } = n;
  return target ? { ...pub, read: readBy.includes(user.id) } : pub;
}
function markRead(user, id) {
  notifications.forEach((n) => {
    if (!visibleTo(n, user) || (id && n.id !== id)) return;
    if (n.target) { if (!n.readBy.includes(user.id)) n.readBy.push(user.id); } else n.read = true;
  });
}

/** Reset demo: the bell goes back to its start state (empty), so no notice points at something that no longer exists. The audit log is a record and is kept. */
function clearNotifications() { notifications.length = 0; }

module.exports = { audit, notifications, logAudit, notify, visibleTo, viewFor, markRead, clearNotifications };
