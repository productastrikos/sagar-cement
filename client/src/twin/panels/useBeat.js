import { useEffect, useReducer } from 'react';

/** Redraw a panel at a steady, slow beat. The 3D drawing runs on its own and never waits for React. */
export default function useBeat(ms) { const [, beat] = useReducer((n) => n + 1, 0); useEffect(() => { const id = setInterval(beat, ms); return () => clearInterval(id); }, [ms]); }
