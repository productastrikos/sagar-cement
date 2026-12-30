const express = require('express');
const jwt = require('jsonwebtoken');
const { findUserByIdentifier, verifyPassword, toPublicUser, USERS, FEATURED, DEMO_PASSWORD, demoUsernames } = require('../data/users');
const { requireAuth, JWT_SECRET } = require('../middleware/auth');
const { logAudit } = require('../sim/store');

const router = express.Router();
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';

router.post('/login', (req, res) => {
  const { username, email, password } = req.body || {};
  const user = findUserByIdentifier(username || email);
  if (!verifyPassword(user, password)) {
    logAudit(null, 'Sign-in rejected', String(username || email || '(blank)'));
    return res.status(401).json({ error: 'That username and password don’t match. Check the demo credentials below the form.' });
  }
  const token = jwt.sign({ sub: user.id, role: user.role }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
  logAudit(user, 'Signed in', 'S!aP ClinkerIQ');
  res.json({ token, user: toPublicUser(user) });
});

// The demo switcher's list. Exists only when the server is started with SHOW_DEMO_LOGINS=true; otherwise it is
// a plain 404, as if the route were not there. Four featured people; the demo password is returned in the
// clear (it is the published demo password), password hashes are never part of the answer.
router.get('/demo-users', (req, res) => {
  if (String(process.env.SHOW_DEMO_LOGINS || '').toLowerCase() !== 'true') return res.status(404).json({ error: 'Not found' });
  return res.json({
    users: FEATURED.map((id) => USERS.find((u) => u.id === id)).filter(Boolean)
      .map((u) => ({ username: u.username, fullName: u.fullName, roleLabel: u.roleLabel, role: u.role, password: DEMO_PASSWORD })),
  });
});

// The usernames in the sign-in page's hint box ("Fill in as: ..."). Always on, like that hint has always been, and independent of
// SHOW_DEMO_LOGINS (which only governs /demo-users above). Usernames only: never a name, a role or a hash.
router.get('/demo-usernames', (req, res) => res.json({ usernames: demoUsernames() }));

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

module.exports = router;
