// Live data: the shell polls /live (advisories, notifications, sync state);
// pages use usePoll for their own endpoint. The simulation ticks every 5 s.
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { API_BASE, get } from './api';

const LiveCtx = createContext(null);
export const POLL_MS = 5000;
export const TICK_SEEN = 'clinkeriq:tick-seen'; // fired by the fleet feed when it sees a new engine tick

export function LiveProvider({ children }) {
  const [live, setLive] = useState(null);
  const [status, setStatus] = useState('connecting');
  const [tick, setTick] = useState(null); // the engine tick the page is on; every panel refetches when it changes
  const fails = useRef(0);
  const lastSeen = useRef(0);
  const tickRef = useRef(null);
  const refresh = useCallback(async () => {
    try {
      const r = await get('/live');
      setLive(r); fails.current = 0; setStatus('live');
    } catch {
      fails.current += 1;
      setStatus(fails.current > 2 ? 'offline' : 'reconnecting');
    }
  }, []);
  useEffect(() => {
    refresh();
    // One clock for the whole screen. The simulation moves on a 5-second tick and separate timers in the browser drift apart,
    // so a panel could show a newer state than the one beside it. A very light check notices each new tick; the shell and
    // every polling panel (usePoll) then refetch together, and a panel shows nothing the others have not reached.
    const check = async () => {
      try {
        const h = await (await fetch(`${API_BASE}/health`)).json();
        const n = h?.sim?.ticks;
        if (n != null) { lastSeen.current = Date.now(); if (tickRef.current !== n) { tickRef.current = n; setTick(n); refresh(); } }
      } catch { /* the fallback timer below keeps the shell fresh */ }
    };
    const watch = setInterval(check, 500);
    window.addEventListener(TICK_SEEN, check); // the fleet feed saw a new tick: look now instead of waiting for our own timer, so both move together
    const fallback = setInterval(() => { if (Date.now() - lastSeen.current > 8000) refresh(); }, POLL_MS);
    return () => { clearInterval(watch); clearInterval(fallback); window.removeEventListener(TICK_SEEN, check); };
  }, [refresh]);
  return <LiveCtx.Provider value={{ live, status, refresh, tick }}>{children}</LiveCtx.Provider>;
}

export const useLive = () => useContext(LiveCtx);

/**
 * Poll an endpoint. Discards stale responses; keeps the last good data on error.
 * Polls of 4 s or longer follow the engine tick (see LiveProvider) instead of their own timer, so every panel on a page is on the
 * same tick as the header and the bell; the timer remains only as a fallback while no tick has been seen. Short interactive polls
 * (chat, director) keep their own timer.
 */
export function usePoll(path, params, interval = POLL_MS) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const gen = useRef(0);
  const key = JSON.stringify(params || {});
  const tick = useContext(LiveCtx)?.tick ?? null;
  const follows = interval >= 4000; // this poll follows the shared tick once there is one
  const seen = useRef(null);
  const load = useCallback(async () => {
    const g = ++gen.current;
    try {
      const r = await get(path, params);
      if (g === gen.current) { setData(r); setError(null); }
    } catch (e) {
      if (g === gen.current) setError(e.message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, key]);
  useEffect(() => {
    setData(null);
    load();
    if (!interval || (follows && tick != null)) return undefined;
    const t = setInterval(load, interval);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, interval, follows && tick != null]);
  useEffect(() => { // a new engine tick: refetch now, together with every other panel
    if (!follows || tick == null) return;
    if (seen.current != null && seen.current !== tick) load();
    seen.current = tick;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);
  return { data, error, reload: load };
}
