// The usernames in the sign-in page's hint box, from the server's user config (GET /auth/demo-usernames).
// Usernames only. Always available, independent of SHOW_DEMO_LOGINS (which governs the one-click switcher, see demoUsers.js).
import { useEffect, useState } from 'react';
import { API_BASE } from './api';

let cache = null;
let asking = null;
function ask() {
  if (!asking) {
    asking = fetch(`${API_BASE}/auth/demo-usernames`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { cache = Array.isArray(j?.usernames) ? j.usernames.filter((u) => typeof u === 'string') : []; return cache; })
      .catch(() => { asking = null; return []; }); // try again next time the page is shown
  }
  return asking;
}

export function useDemoUsernames() {
  const [names, setNames] = useState(cache || []);
  useEffect(() => { if (!cache) ask().then(setNames); }, []);
  return names;
}
