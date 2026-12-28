// One tick for every fleet panel. The fleet simulation moves on the server's 5-second tick, and separate 5-second
// timers in the browser drift apart, so a drawer could show a newer state than the table beside it. Here:
//   * a single light poll of /fleet/clock notices each new tick, and every fleet panel refetches at once;
//   * a panel shows a response only when EVERY panel on screen has one at least that new, so nothing on the page
//     is ever a tick ahead of anything else (the oldest tick all of them have is what they all show).
// Reset demo (the clock jumps back) simply starts the buffers again.
import { useCallback, useEffect, useRef, useState } from 'react';
import { get } from '../lib/api';
import { TICK_SEEN } from '../lib/live';

const subs = new Set(); // one entry per mounted panel: { buf: [{ min, data }], fails, shown, set, reload }
let timer = null;
let lastClock = null;
let lastTickAt = 0;

/** The newest fleet clock that every panel with data has reached. */
const settled = () => {
  const live = [...subs].filter((s) => s.buf.length && s.fails < 3); // a panel whose endpoint keeps failing must not freeze the others
  return live.length ? Math.min(...live.map((s) => s.buf[s.buf.length - 1].min)) : null;
};

function publish() {
  const m = settled();
  if (m == null) return;
  subs.forEach((s) => {
    const pick = [...s.buf].reverse().find((b) => b.min <= m);
    if (pick && s.shown !== pick) { s.shown = pick; s.set({ data: pick.data }); }
  });
}

function startFeed() {
  if (timer) return;
  const poll = async () => {
    try {
      const c = await get('/fleet/clock');
      if (c.min !== lastClock) { lastClock = c.min; lastTickAt = Date.now(); subs.forEach((s) => s.reload && s.reload()); window.dispatchEvent(new Event(TICK_SEEN)); }
    } catch { /* the per-panel watchdog below keeps panels fresh if the clock endpoint is unavailable */ }
  };
  poll();
  timer = setInterval(poll, 500);
}
function stopFeed() { if (!subs.size && timer) { clearInterval(timer); timer = null; lastClock = null; } }

/** Like usePoll, for fleet endpoints whose response carries `clock`. */
export function useFleetPoll(path, params) {
  const [state, setState] = useState({ data: null });
  const [error, setError] = useState(null);
  const key = JSON.stringify(params || {});
  const gen = useRef(0);
  const me = useRef(null);
  if (!me.current) me.current = { buf: [], fails: 0, shown: null, set: setState, reload: null };

  const load = useCallback(async () => {
    const g = ++gen.current; const s = me.current;
    try {
      const r = await get(path, params);
      if (g !== gen.current) return; // a newer request (or a changed filter) has replaced this one
      s.fails = 0; setError(null);
      const min = r.clock?.min;
      if (min == null) { s.shown = null; setState({ data: r }); return; }
      if (s.buf.length && min < s.buf[s.buf.length - 1].min) s.buf = []; // Reset demo: the clock went back
      const last = s.buf[s.buf.length - 1];
      if (last && last.min === min) s.buf[s.buf.length - 1] = { min, data: r }; else s.buf.push({ min, data: r });
      s.buf = s.buf.slice(-3);
      publish();
    } catch (e) {
      if (g === gen.current) { s.fails += 1; setError(e.message); }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, key]);

  useEffect(() => {
    const s = me.current;
    subs.add(s); startFeed();
    return () => { subs.delete(s); stopFeed(); publish(); };
  }, []);

  useEffect(() => {
    const s = me.current;
    s.buf = []; s.shown = null; s.fails = 0; s.reload = load;
    setState({ data: null });
    load();
    const watchdog = setInterval(() => { if (Date.now() - lastTickAt > 8000) load(); }, 4000); // only if ticks are not being seen
    return () => clearInterval(watchdog);
  }, [load]);

  return { data: state.data, error, reload: load };
}
