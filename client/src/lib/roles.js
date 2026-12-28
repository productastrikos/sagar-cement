// Role access for the client: ONE plain object per role. The server has the matching file
// (server/data/roles.js) and the selftest fails if the two drift apart. Pure data: helpers are in access.js.
//
//   home          where the person lands after signing in
//   nav           the sidebar items the role is shown; a page outside this list shows "not available for your role"
//   viewOnly      the server refuses every change from this role
//   lockedPlant   a plant id: every plant filter is fixed to it
//   director      true: the Demo director (scenarios on any plant) is offered in the profile menu
//   assigned      the home page shows an "Assigned to you" panel
//   floorAlerts   'approve': may raise and approve floor alerts; 'request': may raise them; null: neither (the server enforces it)
//
// Hiding a menu item is a convenience, not security: the server enforces view-only and the supervisor roles.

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

export default ROLE_ACCESS;
