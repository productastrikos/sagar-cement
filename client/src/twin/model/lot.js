// The way of one cement lot through the plant: which machines and belts made
// it. The lots come from data.passport (server/twin/passport.js), which also
// puts the strength back to where it was won or lost.
const MADE = ['limestone', 'meal', 'clinker', 'cement']; // what the lot itself was made of on the way; gas and coal are left dark

/** { by: machines that keep their colour (World.answer), link(c): is this belt on the way, from, mill } */
export function wayOf(data, lot) {
  const E = data.equipment; const own = lot.from === data.plant; const has = (id) => E.some((e) => e.id === id); const silo = E.find((e) => e.zone === 'cementsilo' && e.name.endsWith(lot.grade)); const mill = `mill-${lot.mill}`;
  const ids = [...(own ? ['crusher', 'stacker', 'rawmill', 'cfsilo', `preheater-${lot.kiln}`, `kiln-${lot.kiln}`, `cooler-${lot.kiln}`] : ['clkyard']), 'clksilo', mill, silo?.id, 'ccr', ...(lot.key === 'lorry' ? ['packing'] : [])].filter((id) => id && has(id));
  const zones = new Set(E.filter((e) => ids.includes(e.id)).map((e) => e.zone));
  return { by: Object.fromEntries(ids.map((id) => [id, { '*': 1 }])), link: (c) => MADE.includes(c.mat) && zones.has(c.from) && zones.has(c.to) && (!c.line || c.line === lot.kiln) && (!c.mill || c.mill === mill), from: own ? `kiln-${lot.kiln}` : has('clkyard') ? 'clkyard' : 'clksilo', mill };
}
const day = (s) => new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
/** The days its clinker was burnt, as "10 to 12 Nov". */
export const burntOn = (lot) => { const d = lot.burnt.map((b) => b.date).sort(); const a = day(d[0]); const z = day(d[d.length - 1]); return a === z ? a : a.split(' ')[1] === z.split(' ')[1] ? `${a.split(' ')[0]} to ${z}` : `${a} to ${z}`; };
export const lotDay = day;
export const kilnName = (lot) => `Kiln ${lot.kiln.replace(/\D/g, '')}`; export const millName = (lot) => `Cement mill ${lot.mill.replace(/\D/g, '')}`;
/** Three nameplates only: where the clinker came from, the mill, and the lab with the result. */
export function lotPlates(data, lot, way) {
  const sum = (at) => lot.parts.filter((p) => p.at === at).reduce((s, p) => s + p.d, 0); const mpa = (v) => `${v < -0.04 ? '−' : v > 0.04 ? '+' : ''}${Math.abs(v).toFixed(1)} MPa`; const zone = (id) => data.equipment.find((e) => e.id === id)?.zone; const own = lot.from === data.plant;
  return [[way.from, `${own ? kilnName(lot) : `Clinker from ${lot.fromName}`}, ${burntOn(lot)}`, mpa(sum('kiln')), sum('kiln') < -1], [way.mill, `${millName(lot)}, ${day(lot.ground)}`, mpa(sum('mill')), sum('mill') < -1], ['ccr', lot.tested ? `Cube test, ${day(lot.due)}` : `Forecast, result due ${day(lot.due)}`, `${lot.value.toFixed(1)} MPa`, lot.value < lot.needs]]
    .filter(([id]) => zone(id)).map(([id, text, value, bad], i) => ({ key: `lot${id}`, eq: id, code: String(i + 1).padStart(2, '0'), text, value, rag: bad ? 'critical' : 'normal', loss: bad, on: false, p: 20 - i, pick: { zone: zone(id), eq: id } }));
}
