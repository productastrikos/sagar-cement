// Ready-made what-if playbooks for Sagar's own situations. Each one sets a
// disturbance, a first set of moves and a horizon; the user can change any
// value and the model runs again. `lock` names the move the playbook is about,
// so the plan finder keeps it and works out the moves that support it. The ones
// that match the live plant come first.

export const HORIZONS = [
  { h: 8, label: '8 h' }, { h: 24, label: '24 h' }, { h: 72, label: '3 days' }, { h: 168, label: '7 days' }, { h: 720, label: '30 days' },
];

const has = (B, id) => B.levers.some((l) => l.id === id);
/** A failure is predicted within three weeks: early enough to act on now. */
const soon = (B) => Boolean(B.A && B.A.days <= 21);
/** Already close to contract demand, so any extra load needs peak-hour relief. */
const tight = (B) => B.md > 85;
/** The evening peak slot of this plant's state tariff, such as 18:00–22:00. */
const evening = (B) => { const h = B.tariff.slots.map((s, i) => (s === 'peak' && i >= 12 ? i : 0)).filter(Boolean); return h.length ? `${h[0]}:00–${h[h.length - 1] + 1}:00` : '18:00–22:00'; };
/** The blended grade a mix playbook works on, and how far it runs above its release target today. */
const blended = (B) => B.strengths.find((s) => s.scmCap > 10) || B.strengths[0];
const spare = (B) => { const s = blended(B); return s.usual - s.target; };
/** Points of alternative fuel still missing to reach the 15% target. */
const toTarget = (B) => Math.max(0, Math.round(15 - B.tsr));
const FIX_TEXT = {
  S1: ['Fix the XRF drift and recover free lime', 'The lab XRF reads lime too low, so the raw mix is over-limed and free lime is high.', { fix: 100, bzt: 8, feed: -4 }],
  S2: ['Recover from poor silo blending', 'Aeration is weak, so kiln feed chemistry swings.', { fix: 100, feed: -4, bzt: 6 }],
  S3: ['Stop a cyclone blockage before it forms', 'High-sulphur fuel is building sticky meal in the bottom cyclone.', { fix: 100, o2: 0.4, feed: -3 }],
  S4: ['Break up a red river in the cooler', 'Fine clinker is running hot down one side of the grate.', { fix: 100, cool: 1 }],
  S5: ['Bring a hot cement mill back under 115 °C', 'The mill runs hot and gypsum is losing its water.', { fix: 100, mill: -10 }],
  S6: ['Protect strength with a wet, low-glass slag rake', 'Slag quality fell, so mill output and strength are at risk.', { fix: 100, blaine: 10, shift: 4 }],
};

const BOOKS = [
  { id: 'afr', int: 1, tag: 'Cost and CO₂', title: 'Raise alternative fuel to 15% safely', why: 'Sagar’s FY27 target is 15% substitution. It cuts CO₂, but wet fuel needs more heat, loads the ID fan and brings chlorine that can block a cyclone. A safe climb takes about two weeks.', shocks: {}, moves: (B) => ({ tsr: toTarget(B), o2: 0.4, bzt: 6, fa: -1.5 }), lock: ['tsr'], hours: 168 },
  { id: 'coke', int: 1, tag: 'Stability', title: 'A high-sulphur petcoke cargo arrives', why: 'The cargo carries 7.5–8.5% sulphur against the usual 5–6.5%. Hot meal turns sticky over two or three days, and the bottom cyclone can block and stop the kiln.', shocks: { sul: 1.4 }, moves: { pet: -10, o2: 0.6 }, hours: 72 },
  { id: 'chain', int: 1, tag: 'Chain', title: 'A leaking flap meets a high-sulphur cargo', why: 'Either one is survivable. Together they can set off a chain: the ID fan fills up, air runs short, sulphur comes back in the hot meal, build-up narrows the riser and the fan has still less room. Watch how far it goes, and how long there is to act.', shocks: { leak: 8, sul: 2.4 }, moves: { feed: -10, pet: -15 }, hours: 168 },
  { id: 'hot', int: 1, tag: 'Equipment', title: 'A hot spot appears on the kiln shell', why: 'Coating has fallen off the brick. Put the shell cooling fans on the spot first and never spray water. The goal is to rebuild the coating without stopping the kiln.', shocks: { coat: 18 }, moves: { bzt: -14, feed: -8, lsf: -1 }, hours: 24 },
  { id: 'rain', int: 1, tag: 'Stability', title: 'Monsoon rain wets the limestone', why: (B) => `Limestone goes from about 6% water to 14%. Drying it takes hot gas away from ${B.whrsMw > 0.1 ? 'the waste-heat boiler, so more power has to be bought' : 'the preheater and slows the raw mill'}. Keep the kiln fed and win the heat back elsewhere.`, shocks: { moist: 8 }, moves: { cool: 2, fa: -1.5, shift: 4 }, hours: 72 },
  { id: 'heat', int: 1, tag: 'Cost and CO₂', title: 'Seal the preheater and cut heat use', why: (B) => `This plant uses ${Math.round(B.shc)} kcal/kg. The Indian average is about 740 and the best plant runs at 670. False air and cooler losses are the usual gap, and sealing also frees the ID fan.`, shocks: {}, moves: { fa: -2, cool: 1.5 }, lock: ['fa'], hours: 168 },
  { id: 'push', int: 1, tag: 'Output', title: 'Push clinker output for a strong month', why: 'How far can feed go before the ID fan, free lime or NOx stops it?', shocks: { dem: 5 }, moves: (B) => ({ feed: 5, fa: -2, cool: 2, bzt: 6, mill: 5, ...(B.A && B.A.days <= 40 ? { repair: 1 } : {}) }), lock: ['feed'], hours: 720 },
  { id: 'kiln', int: 1, tag: 'Continuity', title: 'The kiln stops for two days', why: 'Will clinker stock carry the cement mills until the kiln is back at full feed?', shocks: { kstop: 48 }, moves: { mill: -8, scm: 1, shift: 4 }, hours: 168 },
  { id: 'whrs', only: (B) => B.whrsMw > 0.1, tag: 'Power', title: 'The waste-heat turbine trips before the evening peak', why: 'Grid import jumps when power is most expensive.', shocks: { whr: 100 }, moves: { shift: 4, mill: -6 }, hours: 8 },
  { id: 'slag', gu: 1, tag: 'Quality', title: 'A wet, low-glass slag rake arrives', why: 'Monsoon rakes can carry 16–20% water. Wet slag slows the mill, and slag with less glass gives less strength. Drain the wettest wagons first and blend the rest with dry yard slag.', shocks: { moist: 8, glass: 6 }, moves: { mill: 8, scm: -2, blaine: 5, shift: 4 }, hours: 72 },
  { id: 'late', gu: 1, tag: 'Continuity', title: 'Clinker rakes run three days late', why: 'A grinding unit lives on clinker from other Sagar plants.', shocks: { late: 3 }, moves: { scm: 4, mill: -10, blaine: 10 }, hours: 168 },
  { id: 'surge', tag: 'Output', title: 'Dispatch demand jumps by 20%', why: 'Can the mills and silos keep up, or do trucks wait?', shocks: { dem: 20 }, moves: (B) => ({ mill: 12, blaine: -10, ...(tight(B) ? { shift: 4 } : {}) }), hours: 72 },
  { id: 'peak', tag: 'Power', title: 'Grind outside the evening peak', why: (B) => `Grid power costs ₹${(B.tariff.peak - B.tariff.cheap).toFixed(2)} a unit more in the ${evening(B)} peak than in the cheapest hours. Fill the silos before it, stop a mill through it, and hold demand under 95% of contract.`, shocks: {}, moves: { shift: 4, mill: 4 }, lock: ['shift'], hours: 24 },
  { id: 'cf', tag: 'Cost and CO₂', title: 'Use less clinker in each tonne', why: 'Clinker carries most of the cost and CO₂, and India’s carbon scheme lowers the CO₂ target for FY27. How much can be replaced before 28-day strength is at risk?', shocks: {}, moves: (B) => ({ scm: 4, blaine: 10, ...(tight(B) ? { shift: 4 } : {}) }), lock: ['scm'], hours: 168, blend: true },
  { id: 'grind', only: (B) => spare(B) > 4, tag: 'Cost and CO₂', title: 'Stop grinding finer than the grade needs', why: (B) => `${blended(B).grade} runs about ${Math.round(spare(B))} MPa above its release target. Coarser grinding makes the same cement with less power and fewer mill hours. Check 3-day cubes at each step: this model predicts 28-day strength only.`, shocks: {}, moves: { blaine: -15, mill: -4 }, lock: ['blaine'], hours: 168, blend: true },
  { id: 'nurse', only: soon, tag: 'Equipment', title: (B) => `Keep the ${B.A.name.toLowerCase()} alive until a planned stop`, why: (B) => `The model gives it ${B.A.low}–${B.A.high} days. A breakdown costs about ₹${Math.round(B.A.unplanned)} lakh, a planned repair about ₹${Math.round(B.A.planned)} lakh. Take about 20% off the machine, clean its oil and order the spares now.`, shocks: {}, moves: (B) => ({ ...(B.A.zone === 'cementmill' ? { mill: -Math.round(20 / B.mills.length) } : B.A.zone === 'utility' ? {} : { feed: -10 }), repair: 1 }), lock: ['repair'], hours: 720 },
];

export function playbooksFor(B) {
  const list = BOOKS.filter((p) => !(p.int && B.type !== 'integrated') && !(p.gu && B.type === 'integrated') && (!p.only || p.only(B)));
  const out = list.map((p) => ({ ...p, title: typeof p.title === 'function' ? p.title(B) : p.title, why: typeof p.why === 'function' ? p.why(B) : p.why, moves: typeof p.moves === 'function' ? p.moves(B) : p.moves, live: p.id === 'nurse' }));
  if (FIX_TEXT[B.incident] && has(B, 'fix')) {
    const [title, why, moves] = FIX_TEXT[B.incident];
    out.unshift({ id: 'live', tag: 'Happening now', title, why, shocks: {}, moves, hours: 24, live: true });
  }
  // A mix playbook opens on the blended grade, so its room for slag or fly ash comes from that grade, not the one on screen.
  const mix = blended(B); const room = (p, l) => (p.blend && l.id === 'scm' ? [-Math.min(10, mix.scm), Math.min(12, mix.scmCap - mix.scm)] : [l.min, l.max]);
  return out.map((p) => ({ ...p, moves: Object.fromEntries(Object.entries(p.moves).filter(([id]) => has(B, id)).map(([id, v]) => { const [lo, hi] = room(p, B.levers.find((x) => x.id === id)); return [id, Math.max(lo, Math.min(hi, v))]; }).filter(([, v]) => v)) }))
    .sort((a, b) => (b.live ? 1 : 0) - (a.live ? 1 : 0));
}
