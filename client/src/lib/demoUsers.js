// The demo switcher's list of people. The server answers only when it was started with SHOW_DEMO_LOGINS=true;
// otherwise the route is a 404 and this hook yields null, so nothing extra is shown anywhere.
import { useEffect, useState } from 'react';
import { API_BASE, setPerTabSessions } from './api';

let cache; // undefined: not asked yet · null: switcher off · array: the people
let asking = null;
function ask() {
  if (!asking) {
    asking = fetch(`${API_BASE}/auth/demo-users`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { cache = Array.isArray(j?.users) && j.users.length ? j.users : null; if (cache) setPerTabSessions(true); return cache; })
      .catch(() => { cache = null; return null; });
  }
  return asking;
}

export function useDemoUsers() {
  const [users, setUsers] = useState(cache === undefined ? undefined : cache);
  useEffect(() => { if (cache === undefined) ask().then(setUsers); }, []);
  return users || null;
}
