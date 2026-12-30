const bcrypt = require('bcryptjs');

// Demo accounts. Names are fictional; roles follow the people who would use
// ClinkerIQ at Sagar Cements.
const DEMO_PASSWORD = 'Astrikos2026';
const passwordHash = bcrypt.hashSync(DEMO_PASSWORD, 10);

const USERS = [
  { id: 'usr-admin', username: 'admin', email: 'admin@clinkeriq.demo', fullName: 'Arjun Mehta', role: 'plant_admin', roleLabel: 'Group digital lead', passwordHash },
  { id: 'usr-quality', username: 'quality', email: 'quality@clinkeriq.demo', fullName: 'Lakshmi Iyer', role: 'quality_manager', roleLabel: 'Quality manager (lab)', passwordHash },
  { id: 'usr-process', username: 'process', email: 'process@clinkeriq.demo', fullName: 'Ravi Teja', role: 'process_engineer', roleLabel: 'CCR process engineer', passwordHash },
  { id: 'usr-energy', username: 'energy', email: 'energy@clinkeriq.demo', fullName: 'Farhan Siddiqui', role: 'energy_manager', roleLabel: 'Energy & power automation', passwordHash },
  { id: 'usr-cxo', username: 'cxo', email: 'cxo@clinkeriq.demo', fullName: 'Rohan Malhotra', role: 'cxo', roleLabel: 'Group head', passwordHash },
  { id: 'usr-plant', username: 'plant', email: 'plant@clinkeriq.demo', fullName: 'Naveen Kulkarni', role: 'plant_manager', roleLabel: 'Plant manager · Mattampally', plantId: 'MTP', passwordHash },
  { id: 'usr-fleet', username: 'fleet', email: 'fleet@clinkeriq.demo', fullName: 'Kavitha Rao', role: 'fleet_manager', roleLabel: 'Fleet supervisor', passwordHash },
];

// The four people the demo switcher features (only when SHOW_DEMO_LOGINS is on): group digital lead, group head, plant manager, fleet supervisor.
const FEATURED = ['usr-admin', 'usr-cxo', 'usr-plant', 'usr-fleet'];

// The usernames the sign-in page lists in its hint box, in this order; a user added later is appended, so the list follows USERS.
// Usernames only: no names, role labels or hashes. Independent of SHOW_DEMO_LOGINS, like the hint itself.
const HINT_ORDER = ['admin', 'cxo', 'plant', 'fleet', 'quality', 'process', 'energy'];
function demoUsernames() {
  const all = USERS.map((u) => u.username);
  return [...HINT_ORDER.filter((u) => all.includes(u)), ...all.filter((u) => !HINT_ORDER.includes(u))];
}

function findUserByIdentifier(identifier) {
  if (!identifier) return undefined;
  const needle = String(identifier).toLowerCase();
  return USERS.find((u) => u.username.toLowerCase() === needle || u.email.toLowerCase() === needle);
}
const findUserById = (id) => USERS.find((u) => u.id === id);
const verifyPassword = (user, password) => !!user && bcrypt.compareSync(password || '', user.passwordHash);
function toPublicUser(user) {
  if (!user) return null;
  const { passwordHash: _omit, ...pub } = user;
  return pub;
}

module.exports = { demoUsernames, FEATURED, USERS, DEMO_PASSWORD, findUserByIdentifier, findUserById, verifyPassword, toPublicUser };
