export const API_BASE = process.env.REACT_APP_API_URL || '/api';
export const TOKEN_KEY = 'clinkeriq_token';

// Where the sign-in lives. Normally localStorage (one login for the whole browser). When the server has the demo
// switcher on (SHOW_DEMO_LOGINS), logins are kept per tab in sessionStorage instead, so two tabs can hold two people.
// With the switcher off nothing is ever written to sessionStorage and behaviour is exactly as before.
let perTab = false;
export const setPerTabSessions = (on) => { perTab = !!on; };
export function readToken() {
  try { return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
export function writeToken(v) {
  try {
    if (!v) { sessionStorage.removeItem(TOKEN_KEY); localStorage.removeItem(TOKEN_KEY); return; }
    if (perTab) sessionStorage.setItem(TOKEN_KEY, v);
    else { localStorage.setItem(TOKEN_KEY, v); sessionStorage.removeItem(TOKEN_KEY); }
  } catch { /* storage blocked */ }
}
const token = readToken;

export async function request(path, options = {}) {
  const t = token();
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}), ...(options.headers || {}) },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const err = new Error(body.error || `The server returned ${res.status}. Try again in a moment.`);
    err.status = res.status;
    if (res.status === 403 && body.code === 'view_only') window.dispatchEvent(new CustomEvent('clinkeriq:viewonly', { detail: body.error }));
    if (res.status === 401 && path !== '/auth/login') window.dispatchEvent(new Event('clinkeriq:unauthorised'));
    throw err;
  }
  return res.json();
}

export const get = (path, params) => {
  const q = params ? Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'All').map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&') : '';
  return request(q ? `${path}${path.includes('?') ? '&' : '?'}${q}` : path);
};
export const post = (path, body) => request(path, { method: 'POST', body: JSON.stringify(body || {}) });
