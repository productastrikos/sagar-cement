// The replay clock of a played stop. It lives in this browser only.
import { useCallback, useEffect, useState } from 'react';
import { advance, newStop, press } from '../model/stops';

const TICK = 500; // ms between steps
/** Hours of plant time in one second of watching. */
export const SPEEDS = [[1 / 6, '10 min'], [1, '1 h'], [6, '6 h']];

export function useStop(plant) {
  const [stop, setStop] = useState(null); const on = !!stop?.running;
  useEffect(() => { setStop(null); }, [plant]);
  useEffect(() => { if (!on) return undefined; const id = setInterval(() => setStop((s) => (s?.running ? advance(s, (s.speed * TICK) / 1000) : s)), TICK); return () => clearInterval(id); }, [on]);
  const start = useCallback((data, e) => setStop({ ...newStop(data, e), speed: SPEEDS[0][0] }), []);
  // A repair takes days, so the clock goes faster while the work runs and slows down again to watch the proof.
  const step = useCallback((k, form) => setStop((s) => s && { ...press(s, k, form), speed: k === 'working' || k === 'again' ? 6 : SPEEDS[0][0] }), []);
  const set = useCallback((p) => setStop((s) => s && { ...s, ...p }), []); const end = useCallback(() => setStop(null), []);
  return { stop, start, step, set, end };
}
