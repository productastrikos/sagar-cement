// Helpers over the role config (roles.js). Menu visibility and landing pages: a convenience, not security.
import ROLE_ACCESS from './roles';

// A user whose role is not in the config gets today's behaviour: everything that existed before the roles.
const FALLBACK = ROLE_ACCESS.quality_manager;
export const accessOf = (user) => (user && ROLE_ACCESS[user.role]) || FALLBACK;
export const homeOf = (user) => accessOf(user).home;
export const isViewOnly = (user) => !!accessOf(user).viewOnly;
export const lockedPlantOf = (user) => accessOf(user).lockedPlant || null;
export const canUseDirector = (user) => !!accessOf(user).director; // hiding it is a convenience; scenario routes themselves are unchanged
export const hasAssigned = (user) => !!accessOf(user).assigned;

// First path segment → sidebar item key. (The five tabbed groups are listed by their tab paths.)
const SEGMENT_KEY = {
  '': 'overview', executive: 'executive', command: 'command', benchmark: 'benchmark', twin: 'twin', advisory: 'advisory', impact: 'impact',
  lab: 'quality', genealogy: 'quality', quality: 'quality', prediction: 'quality',
  energy: 'energy', power: 'energy', dispatch: 'energy', efficiency: 'energy',
  utilities: 'site', yard: 'site', security: 'site',
  fleet: 'fleet', sustainability: 'sustainability',
  connectivity: 'platform', field: 'platform', workspace: 'platform', platform: 'platform',
};
/** The sidebar item a path belongs to, or null for a path the app does not know (those show the normal Not found page). */
export const navKeyOf = (pathname) => SEGMENT_KEY[String(pathname).split('/')[1] || ''] || null;
/** May this role be shown this path? Unknown paths are not a role question. */
export const canSee = (user, pathname) => { const k = navKeyOf(pathname); return !k || accessOf(user).nav.includes(k); };

// "Notify the floor": who is shown the Notify button. The server enforces the real rules (who may request, who may approve, never your own alert).
export const floorRoleOf = (user) => accessOf(user).floorAlerts || null; // 'approve' | 'request' | null
export const canRaiseFloorAlert = (user, plant) => !!floorRoleOf(user) && (!lockedPlantOf(user) || lockedPlantOf(user) === plant);
