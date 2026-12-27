// The eight pains of a plant head: what each costs here, the sum in words, the part we can point at,
// the models that work on it in order, the place in 3D and the next step.
// gap = distance to the plant's own limit (gaps overlap, so they are never added). found = item by item, the only figures that are added.
const { C, base, hidden, headline, heatBill, powerSteps, loose, peers, differs, realGap, detentionCheck, sig, eq, m30, now, best7 } = require('./losses');
const { models, trust, order } = require('./watch');

const n = (x, dp = 0) => Number(x).toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp });
const L = (rs) => rs / 1e5; const r1 = (x) => Math.round(x * 10) / 10;
const V = (d, id, s) => sig(d, id, s)?.v ?? null;
const inc = (d, ...keys) => d.incidents.find((i) => keys.includes(i.key)) || null;
const step = (i) => { const a = i?.actions.find((x) => !x.applied); return a ? { text: `${a.text}.`, who: a.role, incident: i.id } : null; };
/* Every advisory has exactly one pain, so the money in the list adds up to the figure at the top. A new kind of advisory goes by its zone. */
const PAIN_OF = { S1: 'P1', S2: 'P1', S5: 'P1', S6: 'P1', S7: 'P1', F1: 'P1', WAN: 'P1', DLQ: 'P1', S4: 'P2', E1: 'P3', PF: 'P3', TOD: 'P3', PR: 'P3', F3: 'P3', F4: 'P3', GIVE: 'P4', PM: 'P5', S3: 'P5', F2: 'P5', F5: 'P5', F6: 'P6', F7: 'P8', F8: 'P8' };
const ZONE_PAIN = { kiln: 'P2', preheater: 'P2', cooler: 'P2', cementmill: 'P3', rawmill: 'P3', substation: 'P3', utility: 'P3', energy: 'P3', admin: 'P3', cementsilo: 'P4', gate: 'P6', packing: 'P6', coalmill: 'P8', firestation: 'P8', water: 'P8' };
const painOf = (i) => PAIN_OF[i.key] || ZONE_PAIN[i.zones?.[0]] || 'P1';
const SEV = { critical: 0, high: 1, medium: 2, low: 3 }; const sev = (i) => SEV[i.severity] ?? 3; const loud = (i) => sev(i) <= 1;
const openIn = (d, id) => d.incidents.filter((i) => painOf(i) === id).sort((a, b) => sev(a) - sev(b) || (b.impactLakh || 0) - (a.impactLakh || 0));
/* What comes first when two are open: critical before high, and inside that people and fire, cement already made, machines, the kiln, money. */
const RANK = { P8: 0, P1: 1, P5: 2, P2: 3 }; const rank = (i) => RANK[painOf(i)] ?? 4;
const th = (d, k) => d.kpiMeta[k]?.th?.[0];
const SAMPLE_MIN = 60; // the control room text in the twin says the lab tests every hour (server/twin/aiTwin.js STAGES_INT, ccr)
/* The table under a pain. Its rupee column adds up to the red figure; what does not belong in that sum stands under it as a sentence. */
const TITLE = { air: 'Cold air into the preheater', cooler: 'Clinker cooler', leak: 'Compressed air leaks', grind: 'Cement mills', kpower: 'Kiln section', peak: 'Mills in the dearest hours', pf: 'Power factor' };
const cell = (i, lakh = i.low) => ({ name: TITLE[i.id] || i.name, item: i.id, now: i.now, aim: i.aim, unit: i.unit, lakh: r1(lakh), wait: i.state === 'hold' || undefined, raised: i.state === 'raised' || undefined });
/** A reading for the table of a pain without a rupee split: the page takes label, value and limit from the machine itself. */
const reading = (d, id, s) => { const x = sig(d, id, s); return x && x.v != null ? { ref: [id, x.cmp, s] } : null; };
/** "In reach": the safe band for this kind of work, never more than the gap itself. Typical, not proved here. */
const reach = (lo, hi, over, unit, lakh1) => { if (over < 0.5) return null; const a = Math.min(lo, over); const z = Math.min(hi, over); return { lo: r1(a), hi: r1(z), unit, lakh: [r1(a * lakh1), r1(z * lakh1)], text: z - a < 0.05 ? `${n(over, 1)} ${unit}, ₹${n(z * lakh1, 1)} lakh a month: the whole gap` : `${n(a, a % 1 ? 1 : 0)} to ${n(z, z % 1 ? 1 : 0)} ${unit}, ₹${n(a * lakh1, 1)} to ${n(z * lakh1, 1)} lakh a month` }; };
const pointAt = (got, over, unit, mark = 'the limit') => (over > 0 ? `We can point at ${n(got, 1)} of the ${n(over, 1)} ${unit} over ${mark} (${n(Math.min(100, (got / over) * 100))}%).` : null);
const LORRY_T = 32; // t a lorry, the same figure hidden.mjs uses for lorries a day

/** Power: units over the limit by cause, then the price part. Own power is not in the sum: it makes a unit dearer, not more. */
function powerTable(b, units, at) {
  const u = ['leak', 'grind', 'kpower'].map(at).filter((i) => i && i.state === 'count' && i.low >= 0.05); const air = at('air'); const fan = air?.state === 'count' ? air.extra.fan : 0; const known = u.reduce((s, i) => s + i.low, 0) + fan; const own = ['waste', 'cpp'].map(at).filter((i) => i?.state === 'count');
  const rows = [...(fan >= 0.05 ? [{ ...cell(air, fan), name: 'Preheater fan, moving cold air' }] : []), ...u.map((i) => cell(i))].sort((x, y) => y.lakh - x.lakh); if (units - known > 0.05) rows.push({ name: 'Not explained yet', rest: true, lakh: r1(units - known) });
  return { table: [...rows, ...['peak', 'pf'].map(at).filter((i) => i && ['count', 'raised', 'hold'].includes(i.state) && i.low >= 0.05).map((i) => cell(i))], aside: own.length ? `Not in this sum: ${own.map((i) => `${i.id === 'waste' ? 'the waste-heat set below its best week' : 'the coal set over its heat limit'}, ₹${n(i.low, 1)} lakh`).join(', and ')}. ${own.length > 1 ? 'They raise' : 'It raises'} the price of a unit, not the number of units.` : null };
}

/** The eight pains at one plant. opts: best and from as in hidden.mjs, detentionLakh = the Yard page's figure (₹ lakh a day) when it is there. */
function pains(d, opts = {}) {
  const b = base(d); const w = d.whatif; const int = b.int; const H = opts.H || hidden(d, opts); const T = opts.T || trust(d, opts); const M = Object.fromEntries((opts.M || models(d, { ...opts, H, T })).map((m) => [m.name, m])); const at = (id) => H.items.find((i) => i.id === id);
  const found = (ids) => { const l = ids.map(at).filter((i) => i && i.state === 'count'); return { lakh: r1(l.reduce((s, i) => s + i.low, 0)), items: l.map((i) => i.id) }; };
  const works = (sense, predict, advise) => ({ sense: sense.filter((x) => M[x]), predict: predict.filter((x) => M[x]), advise: advise.filter((x) => M[x]) });
  // loss = the one red figure of the row: a month, or once. Taken from the gap, else from the open advisories.
  const out = []; const add = (o) => { const l = openIn(d, o.id); const raised = r1(l.filter((i) => i.key !== 'PM').reduce((s, i) => s + (i.impactLakh || 0), 0)); const p = { unit: 'lakh a month', gap: 0, once: 0, ...o, raised, incidents: l.map((i) => i.id), incident: l[0]?.id || null }; p.loss = p.once ? { v: p.once, per: 'once' } : p.gap || raised ? { v: p.gap || raised, per: 'month' } : null; p.show = p.id !== 'P7' && ((p.loss?.v || 0) >= 1 || l.length > 0 || !!p.live); out.push(p); }; // show = listed on the plant card. P7 is not a row: it is the middle figure at the top

  /* P1 The lab number comes late, or it is wrong */
  {
    const all = openIn(d, 'P1'); const q = inc(d, 'S1', 'S6'); const other = all.find((i) => !['S1', 'S6', 'DLQ'].includes(i.key)); const sumLakh = r1(all.reduce((s, i) => s + (i.impactLakh || 0), 0)); const g = [...w.strengths].sort((x, y) => (x.s28 - x.bisMin) - (y.s28 - y.bisMin))[0]; const t = w.cementTpd * g.share * 30; const lab = now(d, 'l.tat'); const blind = int ? (w.clinkerTpd / 24) * ((SAMPLE_MIN + lab) / 60) : (w.cementTpd / 24) * ((SAMPLE_MIN + lab) / 60);
    const held = inc(d, 'DLQ'); const weak = g.s28 < g.target; const worstOf = q?.key === 'S6' ? w.strengths.find((x) => x.grade === 'PSC') : g; const tq = w.cementTpd * worstOf.share * 30;
    add({ id: 'P1', short: 'Lab and quality', say: 'The lab number comes late, and sometimes it is wrong. I find out after the cement is made.', gap: sumLakh, found: { lakh: 0, items: [] },
      line: other && !q ? `${other.title}. Weakest grade today: ${g.grade}, ${n(g.s28, 1)} MPa forecast against ${g.target}` : q ? `${worstOf.grade} made today is forecast at ${n(worstOf.s28, 1)} MPa, BIS asks ${worstOf.bisMin}` : held ? `${parseInt(held.full, 10)} lab records are held back because they failed a check` : `Every grade made today passes. Weakest: ${g.grade}, ${n(g.s28 - g.bisMin, 1)} MPa above BIS`,
      why: `A cube takes 28 days. A free lime or mill sample takes ${n(lab)} minutes after it is drawn, and one is drawn every hour, so up to ${n(blind)} t of ${int ? 'clinker' : 'cement'} is made before the lab can say stop.`,
      sum: q ? `The open advisory says ₹${n(q.impactLakh, 1)} lakh a month (a demo figure). ${worstOf.grade}: ${n(w.cementTpd)} t a day × ${n(worstOf.share * 100, 1)}% × 30 days = ${n(tq)} t at risk, so ₹${n((q.impactLakh * 1e5) / tq)} on each tonne of it.${other ? ` ${other.title} adds ₹${n(other.impactLakh, 1)} lakh.` : ''}` : sumLakh ? `The open advisory says ₹${n(sumLakh, 1)} lakh a month (a demo figure). The sum behind it is not in the data.` : 'Nothing is lost here now.',
      blind, atRisk: q ? tq : 0, table: (int ? [reading(d, 'ccr', 'l.crmDrift'), reading(d, b.kl, 'FCAO'), reading(d, b.kl, 'FCAO_LAB'), reading(d, 'ccr', 'l.tat')] : [reading(d, 'clkyard', 'SLAG_MOIST'), reading(d, 'clkyard', 'SLAG_GLASS'), reading(d, 'ccr', 'l.crmDrift'), reading(d, 'ccr', 'l.tat')]).filter(Boolean),
      works: works(['Lab XRF drift detector', 'Slag & clinker vision grading', 'Homogenisation tracker'], ['Free-lime soft sensor', '28-day strength forecaster'], ['Cross-belt raw-mix optimiser']),
      spot: q?.key === 'S6' ? { zone: 'clkyard', eq: 'clkyard', cmp: 'pile' } : { zone: 'ccr', eq: 'ccr', cmp: 'xrf' },
      next: step(all.find(loud)) || step(q) || step(other) || step(held) || (int && T.fcao.score < 85 ? { text: `Match the last free lime sample with the clinker it came from: the model and the lab are ${n(Math.abs(V(d, b.kl, 'FCAO') - V(d, b.kl, 'FCAO_LAB')), 2)} apart.`, who: 'Lab chemist' } : { text: 'Nothing to do now. Run the certified reference sample at the usual time.', who: 'Lab chemist' }), book: q ? 'live' : int ? null : 'slag' });
  }

  /* P2 The kiln burns more fuel than it should */
  if (int) {
    const s = b.shc; const lim = th(d, 'e.shc'); const over = Math.max(0, s - lim); const gap = L(over * b.clk * b.fuel); const f = found(['air', 'cooler']); const heat = at('air').kcal + at('cooler').kcal; const big = [at('air'), at('cooler')].sort((x, y) => y.low - x.low)[0];
    add({ id: 'P2', short: 'Fuel', say: 'The kiln burns more fuel than it should, and I cannot see where the heat goes.', gap: r1(gap), found: { ...f, share: over ? Math.min(1, heat / over) : 0, kcal: heat, text: pointAt(heat, over, 'kcal/kg') }, reach: reach(10, 15, over, 'kcal/kg', L(b.clk * b.fuel)),
      line: `${n(s)} kcal/kg clinker over 30 days, limit ${lim}. Alternative fuel ${n(b.tsr, 1)}%`,
      why: `Fuel is the largest bill: about ₹${n(b.fuelBill / 1e7, 1)} crore a month here. Each kcal/kg is worth ₹${n(L(b.clk * b.fuel), 1)} lakh a month.`,
      sum: `${n(s, 1)} − ${lim} = ${n(over, 1)} kcal/kg × ${n(b.clk)} t of clinker a month × ₹${n(b.fuel, 3)} per 1,000 kcal = ₹${n(gap, 1)} lakh.`, perT: over * b.fuel,
      table: [...['air', 'cooler'].map(at).filter((i) => i.state === 'count').map((i) => cell(i, i.id === 'air' ? i.extra.fuel : i.low)), { name: 'Not explained yet', rest: true, lakh: r1(gap - (at('air').state === 'count' ? at('air').extra.fuel : 0) - (at('cooler').state === 'count' ? at('cooler').low : 0)) }], aside: at('air').state === 'count' ? `Not in this sum: the fan power for the cold air, ₹${n(at('air').extra.fan, 1)} lakh. It is under Power.` : null,
      works: works(['Cyclone blockage early warning'], ['Free-lime soft sensor'], ['Cooler recovery optimiser', 'Fuel & TSR optimiser']),
      spot: { zone: big.zone, eq: big.eq, cmp: big.cmp }, next: step(openIn(d, 'P2')[0]) || (inc(d, 'S1') ? { text: `${big.next} Leave the fuel feed alone until free lime is back under 1.5%.`, who: big.who } : { text: big.next, who: big.who }), book: 'heat' });
  }

  /* P3 The power bill */
  {
    const s = m30(d, 'e.sec'); const ref = int ? th(d, 'e.sec') : best7(d, 'e.sec'); const over = Math.max(0, s - ref); const units = L(over * b.cem * b.kwh); const pk = at('peak'); const pf = at('pf'); const price = (['count', 'raised', 'hold'].includes(pk.state) ? pk.low : 0) + (['count', 'raised'].includes(pf.state) ? pf.low : 0);
    const list = ['peak', 'pf', 'waste', 'leak', 'grind', 'kpower', 'cpp']; const f = found(list); const unitsFound = ['air', 'leak', 'grind', 'kpower'].map(at).filter((i) => i && i.state === 'count').reduce((q, i) => q + i.kwhT, 0);
    const pq = openIn(d, 'P3')[0] || null; const big = [...list.map(at).filter((i) => i && i.state === 'count')].sort((x, y) => y.low - x.low)[0]; const md = now(d, 'pw.md');
    add({ id: 'P3', short: 'Power', say: 'The power bill is high and nobody can tell me which machine or which hour.', gap: r1(units + price), found: { ...f, share: over ? Math.min(1, unitsFound / over) : 0, kwhT: unitsFound, text: pointAt(unitsFound, over, 'kWh/t', int ? 'the limit' : 'its best week') }, reach: int ? reach(2, 4, over, 'kWh/t', L(b.cem * b.kwh)) : null,
      line: `${n(s, 1)} kWh/t cement over 30 days, ${int ? `limit ${ref}` : `best week ${n(ref, 1)}`}${md >= 90 ? `. Demand at ${n(md)}% of the contract` : ''}`,
      why: `A unit from the grid costs ₹${n(w.tariff.peak, 2)} from ${pk.extra.dear}, and ₹${n(w.tariff.cheap, 2)} from ${pk.extra.cheap}. The same tonne costs more or less by the hour it is ground.`,
      sum: `Units: ${n(s, 2)} − ${n(ref, int ? 0 : 2)} = ${n(over, 2)} kWh/t × ${n(b.cem)} t × ₹${n(b.kwh, 2)} = ₹${n(units, 1)} lakh. Price: grinding in the dear hours and low power factor ₹${n(price, 1)} lakh.${int ? '' : ' The 70 kWh/t limit is for a kiln plant, so a grinding unit is compared with its own best week.'}`, units, price, ...powerTable(b, units, at), lead: big ? { name: big.name, lakh: big.low } : null,
      works: works(['Power-quality advisor', 'Compressed-air leak detector'], ['15-min maximum-demand forecaster'], ['ToD mill scheduler', 'Renewable & CPP dispatch optimiser', 'Cooling-tower optimiser', 'BMS HVAC optimiser']),
      look: int && opts.steps ? lookFor(d, opts.steps) : null,
      spot: big ? { zone: big.zone, eq: big.eq, cmp: big.cmp } : { zone: 'substation', eq: 'substation', cmp: 'switch' }, next: pq && loud(pq) ? step(pq) || { text: at('demand').next, who: 'Electrical shift in-charge' } : md >= 95 ? { text: at('demand').next, who: 'Electrical shift in-charge' } : step(pq) || (big ? { text: big.next, who: big.who } : { text: 'Nothing to do now.', who: 'Energy manager' }), book: 'peak' });
  }

  /* P4 Strength given away */
  {
    const i = at('strength'); const x = i.extra; const wait = i.state === 'hold' || (inc(d, 'S1', 'S6') && true);
    add({ id: 'P4', short: 'Extra clinker in PPC', say: 'We send out PPC far stronger than the bag says. Clinker is money.', gap: r1(i.low), found: found(['strength']), wait: !!wait,
      line: `PPC usually tests ${n(x.usual, 1)} MPa, 36 is enough (BIS 33 plus 3)${wait ? '. Wait: a quality problem is open' : ''}`,
      why: `Clinker is the dearest thing in the bag. Each point of it that fly ash can replace is worth ₹${n(i.low / 3, 1)} lakh a month here.`,
      sum: i.sum, table: [{ name: 'Usual 28-day strength', now: x.usual, unit: 'MPa' }, { name: 'Needed (BIS 33 plus 3)', now: 36, unit: 'MPa' }, { name: 'After 3 more points of fly ash', now: r1(x.usual - x.dS), unit: 'MPa' }, { name: 'Clinker saved', item: 'strength', now: Math.round(x.t), unit: 't a month', lakh: r1(i.low), wait: !!wait || undefined, raised: i.state === 'raised' || undefined }], works: works(['Lab XRF drift detector'], ['28-day strength forecaster'], ['Strength giveaway optimiser']), spot: { zone: 'cementsilo', eq: i.eq, cmp: 'stock' }, next: wait ? { text: 'Wait until the open quality problem is closed. Then trial 3 points of fly ash on one mill for 10 days.', who: 'Quality head' } : step(inc(d, 'GIVE')) || { text: i.next, who: i.who }, book: 'cf' });
  }

  /* P5 A big machine stops */
  {
    const l = w.assets.filter((a) => !a.beyond).sort((x, y) => x.days - y.days); const a = l[0]; const p = inc(d, 'PM'); const stop = openIn(d, 'P5').find((q) => q.key !== 'PM'); const near = a.days < 14; const mill = a.zone === 'cementmill' ? `mill-${a.id.split('-').pop()}` : { preheater: b.ph, cooler: b.cl, utility: 'compressors', rawmill: 'rawmill', kiln: b.kl }[a.zone];
    add({ id: 'P5', short: 'Breakdown', say: 'A big machine stops and nobody saw it coming.', unit: 'lakh, once', once: near ? r1(a.unplanned - a.planned) : 0, found: { lakh: 0, items: [] },
      line: stop && !near ? `${stop.title}. Nearest wear-out: ${a.name}, about ${a.days} days` : near ? `${a.name}: about ${a.days} days left (${a.low} to ${a.high})` : `Nothing is due inside 14 days. First: ${a.name}, about ${a.days} days`,
      why: `A breakdown costs ₹${n(a.unplanned, 1)} lakh here, a planned stop ₹${n(a.planned, 1)} lakh. The machine gives weeks of notice if someone looks.`,
      sum: `Breakdown ₹${n(a.unplanned, 1)} lakh − planned stop ₹${n(a.planned, 1)} lakh = ₹${n(a.unplanned - a.planned, 1)} lakh, paid once, not every month. Both figures are hours lost × tonnes not made × ₹1,200 plus the repair.`, days: a.days, table: ['VIB', 'BRG_T', 'HEALTH', 'RUL', 'DAYS'].map((s) => reading(d, mill, s)).filter(Boolean), all: l.map((q) => ({ name: q.name, days: q.days, low: q.low, high: q.high, once: r1(q.unplanned - q.planned), zone: q.zone })),
      works: works(['Conveyor & crusher vision'], ['Mill bearing & gearbox health', 'VRM vibration & drying predictor', 'Cyclone blockage early warning', 'Red-river & shell hotspot risk'], []),
      spot: { zone: a.zone, eq: mill, cmp: eq(d, mill)?.comps.find((c) => ['drive', 'gearbox', 'idfan', 'fans', 'units'].includes(c.id))?.id || null }, next: step(p) || step(stop) || { text: `Put ${a.name.toLowerCase()} on the list for the next planned stop. ${near ? '' : 'No hurry yet.'}`.trim(), who: 'Maintenance planner' }, book: a.days <= 21 ? 'nurse' : null });
  }

  /* P6 Cement ready, lorry still inside */
  {
    const i = at('detention'); const x = i.extra; const y = d.yard; const det = opts.detentionLakh ?? null; const chk = det != null ? detentionCheck(d, det) : null; const big = [...y.tatSplit].sort((p, q) => q.min - p.min)[0]; const bag = at('bag'); const f6 = inc(d, 'F6');
    // The average stay is well under the free time; a few held lorries make the bill (yard.js, held()). So the list names them and not a guess about the line, which the gate card works out from the moving lorries.
    const held = y.held || []; const idle = x.idleBay.length && x.of ? `${x.idleBay.join(' and ')} stands idle` : ''; const one = held[0];
    add({ id: 'P6', short: 'Lorries', say: 'The cement is ready but the lorry is still inside.', gap: held.length || chk?.believable ? r1(det * 30) : 0, found: { lakh: 0, items: [] }, detention: det, check: chk,
      line: `${held.length ? `${held.length} held ${held.length === 1 ? 'lorry makes' : 'lorries make'} most of the detention bill` : `${x.of} lorries in line`}${idle ? `. ${idle}` : ''}`,
      why: `A lorry spends ${n(m30(d, 'y.tat'))} minutes inside on average. The longest step is ${big.stage.toLowerCase().replace('→', 'to')}, ${big.min} minutes. After ${y.freeMin} minutes each hour costs ₹1,500, and the dealer waits.`,
      sum: chk && held.length ? `Detention ₹${n(det, 2)} lakh a day (Yard page) × 30 = ₹${n(det * 30, 1)} lakh. One lorry held round the clock costs 24 × ₹1,500 = ₹0.36 lakh a day, so the bill is ${n(det / 0.36, 1)} lorries standing past ${y.freeMin} minutes at any time.` : chk ? (chk.believable ? `Detention ₹${n(det, 2)} lakh a day (Yard page) × 30 = ₹${n(det * 30, 1)} lakh. In line now: ₹${n(x.rs)}.` : `The Yard page says ₹${n(det, 2)} lakh a day. That is ${n(chk.minutesEach)} minutes over for each of ${n(chk.lorries)} lorries. With ${n(chk.tat)} minutes on average, even a very wide spread of stays gives only ${n(chk.mostPossible)}. Not used. In line now: ₹${n(x.rs)}.`) : i.sum, rsNow: x.rs, table: [...held.map((h) => ({ name: `${h.plate}: ${h.why.toLowerCase()}`, now: h.min, unit: 'min' })), ...['y.tat', 'y.queue', 'y.wbUtil'].map((s) => reading(d, 'gate', s)).filter(Boolean)],
      aside: [['risk', 'estimate'].includes(bag.state) ? bag.sum : null, `${at('idle').name}: about ₹${n(at('idle').low, 1)} lakh a month. This is typical, not measured, so it is not counted.`].filter(Boolean).join(' '),
      live: held.length > 0 || (x.idleBay.length > 0 && x.of > 0), works: works(['Packer vision'], ['ANPR & turnaround predictor', 'Stock-cover forecaster'], []), spot: { zone: 'gate', eq: 'gate', cmp: 'wb' },
      next: step(f6) || (x.idleBay.length && x.of ? { text: `Call the first two bag lorries to ${x.idleBay[0]}.`, who: 'Dispatch in-charge' } : bag.state === 'risk' ? { text: bag.next, who: bag.who } : one ? { text: `Settle ${one.plate} first, ${n(one.min)} minutes: ${one.why.toLowerCase()}.`, who: one.who } : { text: 'Nothing to do now.', who: 'Dispatch in-charge' }), book: 'surge' });
  }

  /* P7 Losses nobody raises */
  {
    const l = H.items.filter((i) => i.state === 'count').sort((x, y) => y.low - x.low); const q = loose(d);
    add({ id: 'P7', short: 'Losses nobody has raised', say: 'We are losing money somewhere and no alarm tells me.', gap: H.total.low, found: { lakh: H.total.low, items: l.map((i) => i.id) },
      line: `${l.length} losses, ₹${n(H.total.low, 1)} lakh a month. ${q.length} reading${q.length === 1 ? '' : 's'} outside the band with no advisory`,
      why: 'An alarm needs one reading over one limit. These losses sit under the limit, or are spread over a month, so no alarm ever comes.',
      sum: l.map((i) => `${i.name} ₹${n(i.low, 1)} lakh`).join('. ') + '.', pct: H.total.pctBill, energy: H.total.energy, perT: H.total.perT, loose: q,
      works: works(['S!a operator copilot'], [], []), spot: l[0] ? { zone: l[0].zone, eq: l[0].eq, cmp: l[0].cmp } : null, next: l[0] ? { text: l[0].next, who: l[0].who } : null, book: null });
  }

  /* P8 Safety, dust, consent */
  {
    const list = ['Coal mill CO / fire early warning', 'Stack emission forecaster', 'Fire-system impairment watch'].map((k) => M[k]).filter(Boolean); const near = list.filter((m) => m.state !== 'quiet'); const f8 = openIn(d, 'P8')[0]; const day = int ? L((w.clinkerTpd * (w.lineShare || 1) * w.money.contribPerT)) : L(w.cementTpd * w.money.contribPerT); const m = near[0] || list[list.length - 1];
    add({ id: 'P8', short: 'Safety and consent', say: 'One fire or one dust notice can shut us.', found: { lakh: 0, items: [] }, line: f8 ? `${f8.title}. ${near.length ? near[0].text : ''}`.trim() : near.length ? near[0].text : `Nothing close to a limit. ${list[list.length - 1].text}`,
      why: `One lost day of ${int ? w.lineName : w.mills.length > 1 ? 'both mills' : 'the mill'} is ₹${n(day, 1)} lakh of margin${int ? ' if the clinker silo cannot cover it' : ''}. No saving on this page is worth that.`,
      sum: `If it happens: ${int ? `${n(w.clinkerTpd)} t a day × ${n((w.lineShare || 1) * 100)}% on ${w.lineName}` : `${n(w.cementTpd)} t a day`} × ₹${n(w.money.contribPerT)} = ₹${n(day, 1)} lakh for each day stopped. Not a loss today.`, day, table: list.flatMap((q) => q.inputs.slice(0, 2)).map((q) => reading(d, q.eq, q.sig)).filter(Boolean),
      live: near.length > 0, works: works(['Coal mill CO / fire early warning', 'Fire-system impairment watch'], ['Stack emission forecaster', 'Red-river & shell hotspot risk'], []), spot: { zone: m.zone, eq: m.eq, cmp: m.cmp }, next: step(f8) || { text: near.length ? `${m.name === 'Fire-system impairment watch' ? 'Find what holds the ring pressure low, and walk the part that is out of service.' : m.name === 'Coal mill CO / fire early warning' ? 'Bring the coal mill outlet down 2 °C and look at the bin for hot spots.' : 'Look at the filter pressure drop before the next hour average closes.'}` : 'Walk the part of the fire system that is out of service.', who: m.who }, book: int ? 'hot' : null });
  }
  return out;
}

/** Power per tonne by step, against the kiln plant that does that step best: says where to read the feeder meters first. */
const parts = (d) => { const w = d.whatif; const s = powerSteps(d); return { mills: s.grind, kiln: w.clkPower, rest: s.rest, cf: w.cf }; };
const stepsOf = (all) => all.filter((d) => d.type === 'integrated').map((d) => ({ plant: d.plant, name: d.plantName, ...parts(d) }));
const STEP = { mills: ['cement mills', 'kWh/t cement'], kiln: ['kiln section', 'kWh/t clinker'], rest: ['packing, air, cooling, crusher and lights together', 'kWh/t cement'] };
function lookFor(d, all) {
  const me = parts(d); const o = Object.keys(STEP).map((k) => { const best = [...all].sort((a, b) => a[k] - b[k])[0]; return { k, here: me[k], best: best[k], at: best.name, gap: (me[k] - best[k]) * (k === 'kiln' ? me.cf : 1) }; }).sort((a, b) => b.gap - a.gap)[0];
  return o.gap > 1 ? { ...o, text: `Widest gap to a sister plant: ${STEP[o.k][0]}, ${n(o.here, 1)} ${STEP[o.k][1]} here and ${n(o.best, 1)} at ${o.at}. Read those feeders first.` } : null;
}

/* ── Good practice from the best plant ─────────────────────────────────── */
/** Fair comparisons for one plant, the largest in money first. all = the twin responses of the six plants. */
function compare(d, all, opts = {}) {
  const P = opts.P6 || peers(all); const b = base(d); const at = (id) => all.find((x) => x.plant === id); const KPI = { cooler: 'p.coolerEff', air: 'p.falseAir', leak: 'u.airLeak', tatInt: 'y.tat', tatGu: 'y.tat', lab: 'l.tat', heat: 'e.shc' };
  /* Readings a shift can change on that machine. Results and health scores are not a reason. */
  const LOOK = { cooler: ['CLR_FC_RATIO', 'BEDVAR', 'UG_P', 'CLR_CLK_EXIT', 'CLR_SAT_C'], leak: ['u.airP'] }; const out = []; const H = opts.H || hidden(d, { best: { cooler: P.cooler?.best.v } });
  const row = (key, value, part) => { const g = P[key]; const me = g?.rows.find((x) => x.plant === d.plant && (!part?.mill || x.mill === part.mill)); if (!me) return; const best = g.best; const gap = Math.abs(me.v - best.v); const lead = best.plant === d.plant; const o = at(best.plant); const main = (x, p) => (p === 'cooler' ? `cooler-${x.whatif.line}` : p === 'air' ? `preheater-${x.whatif.line}` : p === 'leak' ? 'compressors' : null); const id = main(d, key); out.push({ real: lead || realGap(d, o, KPI[key]), key, title: g.title, unit: g.unit, here: me.v, best: best.v, at: best.name, lead, gap, lakh: lead || !value ? 0 : value(gap), note: g.note, differs: !lead && LOOK[key] ? differs(d, id, o, main(o, key), { only: LOOK[key] }) : [] }); };
  if (b.int) { const c = H.items.find((i) => i.id === 'cooler'); const pts = Math.max(0.01, Math.max(P.cooler.best.v, best7(d, 'p.coolerEff')) - m30(d, 'p.coolerEff')); row('cooler', (g) => (c.mid / pts) * g); row('air', (g) => L(g * C.faHeat.low * b.clk * b.fuel)); if (['GDP', 'JRB'].includes(d.plant)) { const pr = ['GDP', 'JRB'].map((id) => ({ id, v: m30(at(id), 'e.shc') })).sort((x, y) => x.v - y.v); const me = m30(d, 'e.shc'); out.push({ real: pr[0].id === d.plant || realGap(d, at(pr[0].id), 'e.shc'), key: 'heat', title: 'Heat in clinker', unit: 'kcal/kg', here: me, best: pr[0].v, at: at(pr[0].id).plantName, lead: pr[0].id === d.plant, gap: me - pr[0].v, lakh: L((me - pr[0].v) * b.clk * b.fuel), note: 'Both have one kiln of about 3,000 t a day and a waste-heat set. The number of preheater stages must be checked first.', differs: [] }); } }
  row('leak', (g) => L((g / 100) * (sig(d, 'compressors', 'AIR_KW')?.v || 0) * C.hoursMonth * b.kwh)); row(b.int ? 'tatInt' : 'tatGu'); row('lab');
  return out.sort((x, y) => y.lakh - x.lakh || x.lead - y.lead);
}

/** The first ten seconds: three figures and the one thing to do first. */
function top(d, opts = {}) {
  const h = headline(d); const P = opts.P || pains(d, opts); const hid = P.find((p) => p.id === 'P7'); const first = d.incidents.filter(loud).sort((x, y) => sev(x) - sev(y) || rank(x) - rank(y))[0] || null;
  const H = (opts.H || hidden(d, opts)).items; const best = H.filter((i) => ['count', 'raised'].includes(i.state)).sort((a, b) => b.low - a.low)[0]; const adv = best?.state === 'raised' ? d.incidents.find((i) => ({ strength: 'GIVE', peak: 'TOD', pf: 'PF', wet: 'S6' }[best.id] === i.key)) : null;
  const lead = first ? { text: step(first)?.text || null, who: step(first)?.who || null, title: first.title, incident: first.id } : { text: step(adv)?.text || best.next, who: step(adv)?.who || best.who, title: best.name, incident: adv?.id || null };
  /* Not money, but a person should look today: a legal weight, a demand limit. */
  const FIX = { PGNAA1_LSF: ['Check the cross-belt analyser against the lab, then correct the pile that is being built.', 'Lab chemist'], CAMS: ['Clean or restart the camera that is off. The guard types plates until then.', 'Gate in-charge'] };
  const today = [...H.filter((i) => i.state === 'risk').map((i) => ({ id: i.id, title: i.name, text: i.next, who: i.who })), ...loose(d).filter((s) => s.rag === 'critical').map((s) => ({ id: s.id, title: `${s.label} is ${n(s.v, 1)}${s.unit === '%' ? '%' : ` ${s.unit}`}, ${s.lo != null && s.v < s.lo ? `least ${s.lo}` : `limit ${s.hi}`}`, text: FIX[s.id]?.[0] || s.act || 'Check this reading.', who: FIX[s.id]?.[1] || 'Shift in-charge', eq: s.eq, cmp: s.cmp }))];
  return { raised: h.monthly, raisedCount: h.monthlyCount, once: h.once, onceFor: h.onceFor, notRaised: hid.found.lakh, notRaisedCount: hid.found.items.length, first: lead, today, order: order(d) };
}

module.exports = { PAIN_OF, LORRY_T, pains, stepsOf, compare, top };
