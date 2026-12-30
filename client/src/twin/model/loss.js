// Where on the plant the money is lost: which machine turns how red. It only
// places rows that exist, the found losses of data.pain.losses and the open
// advisories; nothing is worked out here, so the plant and the card agree.
const AT = { GIVE: 'strength', PF: 'pf', TOD: 'peak', S6: 'wet' }; // an advisory about the same loss stands where that loss stands
const PART = new Set(['waste', 'cpp', 'pf', 'leak', 'idle', 'bag']); // a small part of a large machine: paint the part, not the machine
const TOPS = [5, 10, 20, 50, 100, 200];

/** { rows, top (₹ lakh at full red), machines: [{ eq, name, lakh, rows }], small: rows too small for a tag, by: shares for World.answer } */
export function lossMap(data) {
  const P = data.pain; const L = P.losses; const E = new Map(data.equipment.map((e) => [e.id, e])); const painOf = (i) => P.list.find((p) => p.incidents?.includes(i.id));
  const own = L.filter((l) => l.state === 'count' && l.lakh > 0).map((l) => ({ id: l.id, what: l.name, eq: l.eq, cmp: l.cmp, part: PART.has(l.id), lakh: l.lakh, raised: false, pain: l.pain }));
  const adv = data.incidents.filter((i) => i.impactLakh > 0 && i.key !== 'PM').map((i) => { const same = L.find((l) => l.id === AT[i.key]); const sun = i.key === 'PR' ? data.equipment.find((e) => e.comps.some((c) => /solar/i.test(c.id + c.name))) : null; const at = same || (sun ? { eq: sun.id, cmp: sun.comps.find((c) => /solar/i.test(c.id + c.name)).id } : painOf(i)?.spot) || { eq: data.equipment.find((e) => e.zone === i.zones[0])?.id }; return { id: i.id, what: i.title, eq: at.eq, cmp: at.cmp, part: !!sun || PART.has(same?.id), lakh: i.impactLakh, raised: true, pain: painOf(i)?.id || same?.pain }; });
  const rows = [...adv, ...own].filter((r) => E.has(r.eq)).sort((a, b) => b.lakh - a.lakh); const top = TOPS.find((t) => t >= (rows[0]?.lakh || 0) * 0.8) || 200; const m = new Map();
  for (const r of rows) { const e = E.get(r.eq); const q = m.get(r.eq) || { eq: r.eq, zone: e.zone, name: e.name.split(' (')[0], lakh: 0, rows: [] }; q.lakh += r.lakh; q.rows.push({ ...r, cmp: e.comps.some((c) => c.id === r.cmp) ? r.cmp : null }); m.set(r.eq, q); }
  const machines = [...m.values()].filter((q) => q.lakh >= top / 25).sort((a, b) => b.lakh - a.lakh).slice(0, 7); const k = (v) => Math.sqrt(Math.min(1, v / top)); // the root keeps small losses visible
  const by = Object.fromEntries(machines.map((q) => { const o = {}; for (const r of q.rows) { const id = r.part && r.cmp ? r.cmp : '*'; o[id] = (o[id] || 0) + r.lakh; } return [q.eq, Object.fromEntries(Object.entries(o).map(([id, v]) => [id, k(v)]))]; }));
  const small = [...m.values()].filter((q) => !machines.includes(q)).flatMap((q) => q.rows.map((r) => ({ ...r, zone: q.zone, name: q.name })));
  return { rows, top, machines, small, by };
}
/** Ticks of the key: [₹ lakh, place along it 0..1]. */
export const ticksOf = (top) => [0, top / 10, top * 0.4, top].map((v) => [v, Math.sqrt(v / top)]);
