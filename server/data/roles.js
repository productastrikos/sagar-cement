// Role access: ONE plain object per role. The client has the matching file (client/src/lib/roles.js)
// and the selftest fails if they drift apart.
//
//   home          where the person lands after signing in
//   nav           the sidebar items the role is shown (benchmark and sustainability are the Plant benchmark and Sustainability pages) (a role not listed in `nav` gets a polite "not available" screen)
//   viewOnly      true: the SERVER refuses every change (see middleware/roles.js)
//   lockedPlant   a plant id: the plant filter is fixed to it everywhere the client shows one
//   director      true: the Demo director (scenarios on any plant) is offered in the profile menu
//   assigned      true: the home page shows an "Assigned to you" panel (built by routes/assigned.js)
//   floorAlerts   'approve': may raise AND approve floor alerts (never their own); 'request': may raise them; null: neither (see sim/floorAlerts.js)
//
// Hiding a menu item is a convenience, not security. What is enforced here, on the server:
// view-only roles cannot change anything, and Fleet supervisor decisions stay with the supervisor
// roles of the fleet module config (fleet_manager and plant_admin).

const ROLE_ACCESS = {
  plant_admin: { home: '/', viewOnly: false, lockedPlant: null, director: true, assigned: true, floorAlerts: 'approve', nav: ['overview', 'executive', 'command', 'benchmark', 'twin', 'advisory', 'impact', 'quality', 'energy', 'sustainability', 'site', 'fleet', 'platform'] },
  cxo: { home: '/executive', viewOnly: true, lockedPlant: null, director: false, assigned: true, floorAlerts: null, nav: ['executive', 'overview', 'benchmark', 'advisory', 'impact', 'twin', 'sustainability', 'fleet'] },
  plant_manager: { home: '/command', viewOnly: false, lockedPlant: 'MTP', director: false, assigned: true, floorAlerts: 'approve', nav: ['command', 'benchmark', 'twin', 'quality', 'energy', 'sustainability', 'site', 'fleet'] },
  fleet_manager: { home: '/fleet', viewOnly: false, lockedPlant: null, director: true, assigned: true, floorAlerts: null, nav: ['fleet', 'overview', 'advisory'] },
  // Not listed in the brief: they keep today's behaviour (every page that existed before the Executive summary).
  quality_manager: { home: '/', viewOnly: false, lockedPlant: null, director: true, assigned: false, floorAlerts: null, nav: ['overview', 'command', 'twin', 'advisory', 'impact', 'quality', 'energy', 'site', 'fleet', 'platform'] },
  process_engineer: { home: '/', viewOnly: false, lockedPlant: null, director: true, assigned: false, floorAlerts: 'request', nav: ['overview', 'command', 'twin', 'advisory', 'impact', 'quality', 'energy', 'site', 'fleet', 'platform'] },
  energy_manager: { home: '/', viewOnly: false, lockedPlant: null, director: true, assigned: false, floorAlerts: null, nav: ['overview', 'command', 'twin', 'advisory', 'impact', 'quality', 'energy', 'site', 'fleet', 'platform'] },
};

module.exports = { ROLE_ACCESS };
