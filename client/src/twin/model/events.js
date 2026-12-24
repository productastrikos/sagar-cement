// What the time machine marks: advisories, approvals and lab results from the
// server, and the stop being played in this browser.
export const KINDS = { stop: 'Stop', request: 'Repair request', advice: 'AI advisory', approve: 'Approval', lab: 'Lab result' };

/** Events that fall inside the shown window. Those at nearly the same place share one dot. */
export function onLine(list, T, n) {
  const dots = []; const gap = n / 60;
  for (const e of [...list].sort((a, b) => new Date(a.at) - new Date(b.at))) {
    const x = T.now + (new Date(e.at) - T.at) / T.stepMs; if (!(x >= 0 && x <= n)) continue; const last = [...dots].reverse().find((d) => d.kind === e.kind); if (last && x - last.x < gap) last.list.push(e); else dots.push({ x, kind: e.kind, list: [e] });
  }
  return dots;
}
