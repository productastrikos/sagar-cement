// Server-side role enforcement that sits after requireAuth (authentication itself is unchanged).
// A view-only role (the Group head) can read everything it is allowed to see and change nothing:
// every non-GET request is refused, except the few that are not changes to the plant or the fleet
// (marking your own notifications read, logging a document download, asking S!a, asking the
// Fleet supervisor a question).

const { ROLE_ACCESS } = require('../data/roles');
const { logAudit } = require('../sim/store');

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];
const ALLOWED_WRITES = [/^\/notifications\/read$/, /^\/audit\/export$/, /^\/sia\//, /^\/fleet\/chat$/];

function enforceViewOnly(req, res, next) {
  const access = req.user && ROLE_ACCESS[req.user.role];
  if (!access || !access.viewOnly || SAFE_METHODS.includes(req.method) || ALLOWED_WRITES.some((re) => re.test(req.path))) return next();
  logAudit(req.user, 'Change refused: view-only role', `${req.method} ${req.originalUrl.split('?')[0]}`);
  return res.status(403).json({ error: `View only: your role (${req.user.roleLabel}) can look but not change anything.`, code: 'view_only' });
}

module.exports = { enforceViewOnly };
