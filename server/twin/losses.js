// Losses that raise no alarm, worked out from one plant's twin response.
// Rules: 1) every monthly sum uses the 30-day average, not the reading of this second;
//        2) the figure that is counted uses the low end of each rule of thumb;
//        3) nothing is counted twice: an item with an open advisory is marked "raised" and left out of the total;
//        4) an item that cannot be proved from the data yet is shown with its formula, but not counted.

/* ── Constants. Each says where it comes from. ─────────────────────────── */
const C = {
  faHeat: { low: 3, mid: 5, high: 7 }, // kcal/kg clinker per point of false air: 3 = note on KPI p.falseAir (server/kpi/registry.js); 5 = what-if (client model/whatif.js faShc); 3 to 7 = failure note on the preheater top cyclones
  faGas: 0.012,       // more gas per point of false air (what-if faFan); fan power follows the cube of the gas volume
  faPower: 0.3,       // kWh/t clinker per point of false air (what-if dClkPow), used for mid and high
  coolHeat: 3.6,      // kcal/kg clinker per point of cooler recovery (what-if coolShc) = 1% of the 364 kcal/kg in clinker at 1,400 °C
  boilerTake: 0.65,   // TYPICAL share of the cooler's waste air the waste-heat boiler uses
  boilerPower: 0.20,  // TYPICAL share of that heat that becomes power
  whrsRun: 0.8,       // ₹/kWh to run the waste-heat set (server/domain/tariffs.js SOURCE_COST.WHRS)
  whrsLoad: { mid: 60, high: 70 }, // % of rating
  scmStep: 3,         // points of fly ash in one trial step, same as the open advisories
  flyAsh: 700,        // TYPICAL ₹/t delivered; the plant must replace it with its own price
  strengthRoom: 1.8,  // MPa kept above the release target after the change = 2 × the ±0.9 MPa forecast error
  pf: 0.99,           // target of the power-factor advisory (server/sim/advisory.js)
  leak: { low: 15, mid: 10, high: 5 }, // % of compressor load; 15 = note on KPI u.airLeak "good practice is under 15%"; 10 and 5 = typical good and best
  packKwh: 0.65,      // TYPICAL kWh/t in the packing plant (0.65 to 0.70)
  packIdle: { low: 0.25, mid: 0.4, high: 0.6 }, // TYPICAL share of running power that stays on when no lorry is loading
  bagFair: 50.1,      // kg: 0.1 kg over the 50 kg on the label is a fair safety margin
  gcalToKwh: 1000 / 860,
  tsrWas: 5.4,        // % alternative fuel the group once ran at (public figure); now 2 to 4
  tsrHeat: { dry: 1.0, mid: 2.4, wet: 3.4 }, // kcal/kg clinker lost per point of substitution (what-if tsrShc)
  co2Fuel: 96, co2Bio: 0.5, // kg CO2/GJ of coal and petcoke, and the share of alternative fuel counted as plant matter (what-if)
  hoursMonth: 720, days: 30,
};
// ₹ a kVA for each month the contract is crossed, and the % up to which nothing is charged (server/domain/tariffs.js demandPerKva and mdRule, sim/power.js mdExposure)
// MP: past 120% the whole excess is billed at 1.3 times the fixed charge, so 0.3 × ₹729 is the extra cost. In MP and OD the excess is counted from 100% once 120% is passed.
const MD = { TG: { rs: 500, free: 100 }, AP: { rs: 475, free: 100 }, MP: { rs: 729 * 0.3, free: 120 }, OD: { rs: 250, free: 120, note: ' outside the peak hours' } };
/* Safe savings band. A total above this is refused. */
const CAP = { kcalPerKg: 15, kwhPerT: 4 };

/* ── Small readers ─────────────────────────────────────────────────────── */
const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const past = (d, k) => { const t = d.time['30D']; const r = t.kpis[k]; return r ? r.v.slice(0, t.now + 1).filter((x) => x != null) : []; };
const m30 = (d, k) => { const v = past(d, k); return v.length ? avg(v) : null; };
const now = (d, k) => { const t = d.time['24H']; const r = t.kpis[k]; return r ? r.v[t.now] : null; };
/** Best 7 days in a row of the last 30: the fairest target, because the plant has already done it. */
const best7 = (d, k) => { const v = past(d, k); if (v.length < 8) return null; const w = v.slice(6).map((_, i) => avg(v.slice(i, i + 7))); return d.kpiMeta[k]?.goodUp ? Math.max(...w) : Math.min(...w); };
const eq = (d, id) => d.equipment.find((e) => e.id === id) || null;
/** One signal: sig(d, 'mill-CM1', 'TPH') looks through all parts of the machine. */
const sig = (d, id, s) => { const e = eq(d, id); if (!e) return null; for (const c of e.comps || []) { const x = (c.signals || []).find((q) => q.id === s); if (x) return { ...x, cmp: c.id }; } return null; };
const sv = (d, id, s) => sig(d, id, s)?.v ?? null;
const open = (d, key) => d.incidents.find((i) => i.key === key) || null;
const L = (rs) => rs / 1e5;
const r = (x, dp = 1) => (x == null ? null : Number(x.toFixed(dp)));
const n = (x, dp = 0) => Number(x).toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp });

/** Hours of the day in words: hoursText(tariff, 'cheap') → "10:00 to 18:00". In three of the four states the cheapest hours are in the day, not at night. */
function hoursText(t, what) {
  const min = Math.min(...t.rates); const on = t.rates.map((r, i) => (what === 'peak' ? t.slots[i] === 'peak' : r <= min + 0.001)); const out = [];
  for (let i = 0; i < 24; i++) if (on[i] && !on[i - 1]) { let j = i; while (on[j + 1]) j++; out.push(`${String(i).padStart(2, '0')}:00 to ${String((j + 1) % 24).padStart(2, '0')}:00`); }
  return out.join(' and ');
}

/* ── What one month at this plant looks like ───────────────────────────── */
function base(d) {
  const w = d.whatif; const int = d.type === 'integrated';
  const clk = int ? m30(d, 'p.clinker') * C.days : 0; const cem = m30(d, 'y.dispatch') * C.days;
  const tsr = int ? m30(d, 'e.tsr') : 0; const shc = int ? m30(d, 'e.shc') : 0;
  const fuel = w.money.fuelPerMcal * (1 - (tsr / 100) * (1 - w.money.afrShare)); // ₹ per 1,000 kcal
  const rate = avg(w.tariff.rates); const kvah = w.tariff.state !== 'MP'; const pf = m30(d, 'pw.pf');
  const grid = kvah ? rate / pf : rate; // ₹ per kWh at the meter, averaged over 24 hours
  const gen = sv(d, 'energy', 'GEN_MW') ?? 0; const cppMw = Math.max(0, gen - (w.whrsMw || 0)); const hr = m30(d, 'ds.cppHeatRate');
  const own = cppMw > 0.5 && hr ? (hr * w.money.fuelPerMcal) / 1000 : null; // fuel only
  const kwh = own ? Math.min(own, grid) : grid; // a saved unit is worth the cheapest source that is running: the safe side
  const fuelBill = shc * clk * fuel; const powerBill = (w.gridMw * grid + cppMw * (own || 0)) * C.hoursMonth * 1000;
  const main = int ? w.line : null;
  return { int, clk, cem, tsr, shc, fuel, rate, kvah, pf, grid, own, kwh, cppMw, hr, fuelBill, powerBill, bill: fuelBill + powerBill, main, ph: `preheater-${main}`, kl: `kiln-${main}`, cl: `cooler-${main}` };
}

/* ── The list ──────────────────────────────────────────────────────────── */
// state: count = in the total · raised = an open advisory already carries it · estimate = formula shown, not counted until proved
//        doubt = the input is not believable · risk = costs money only if it happens · co2 = tonnes, not rupees · none = nothing lost now · na = this plant has no such machine · need = a field is missing
function hidden(d, { best = {}, from = null } = {}) {
  const w = d.whatif; const b = base(d); const out = [];
  const add = (o) => out.push({ low: 0, mid: 0, high: 0, kcal: 0, kwhT: 0, ...o });
  const th = (k) => d.kpiMeta[k]?.th?.[0];
  const cemClk = b.int ? b.clk / b.cem : 0; // tonnes of clinker made per tonne of cement sent

  /* 1 False air */
  if (b.int) {
    const fa = m30(d, 'p.falseAir'); const lim = th('p.falseAir'); const g = Math.max(0, fa - lim); const fan = m30(d, 'ef.phFan');
    const fanK = fan * ((1 + C.faGas * g) ** 3 - 1);
    const heat = (k) => L(g * k * b.clk * b.fuel); const pow = (k) => L(k * b.clk * b.kwh);
    add({ id: 'air', name: 'Cold air leaking into the preheater', zone: 'preheater', eq: b.ph, cmp: 'top', pain: 'P2', models: ['Cyclone blockage early warning', 'Fuel & TSR optimiser'], state: g > 0.1 ? 'count' : 'none', kind: 'calculated', sure: 'fair',
      low: heat(C.faHeat.low) + pow(fanK), mid: heat(C.faHeat.mid) + pow(C.faPower * g), high: heat(C.faHeat.high) + pow(C.faPower * g), kcal: g * C.faHeat.low, kwhT: fanK * cemClk, now: fa, aim: lim, unit: '%', extra: { fuel: heat(C.faHeat.low), fan: pow(fanK) },
      sum: `${n(fa, 2)}% on average, ${n(g, 2)} points over ${lim}%. ${n(g, 2)} × ${C.faHeat.low} kcal/kg × ${n(b.clk)} t × ₹${n(b.fuel, 3)} per 1,000 kcal = ₹${n(heat(C.faHeat.low), 1)} lakh of fuel. The fan moves ${n(C.faGas * g * 100, 1)}% more gas: ${n(fanK, 3)} kWh/t × ${n(b.clk)} t × ₹${n(b.kwh, 2)} = ₹${n(pow(fanK), 1)} lakh.`,
      inputs: [["time['30D'].kpis['p.falseAir'].v", fa, '%', 'measured'], ["kpiMeta['p.falseAir'].th[0]", lim, '%', 'limit'], ["time['30D'].kpis['ef.phFan'].v", fan, 'kWh/t clinker', 'measured'], ["time['30D'].kpis['p.clinker'].v × 30", b.clk, 't a month', 'measured']],
      assume: 'Each point of cold air costs 3 kcal/kg (the range is 3 to 7) and 1.2% more gas.', prove: 'Oxygen readings at the kiln inlet and after each cyclone stage, one shift, two people.', next: 'Seal the doors, flaps and the kiln inlet, lowest stage first.', who: 'Kiln process engineer' });

    /* 2 Cooler recovery */
    const ce = m30(d, 'p.coolerEff'); const cl = th('p.coolerEff'); const cb = best7(d, 'p.coolerEff'); const tgt = Math.max(cl, (ce + cb) / 2); const top = Math.max(best.cooler ?? 76, cb);
    const hasW = (eq(d, 'energy')?.dims?.whrs || 0) > 0; const steam = hasW ? C.coolHeat * C.boilerTake * C.boilerPower * C.gcalToKwh : 0; const net = C.coolHeat - (steam * (b.kwh - C.whrsRun)) / b.fuel;
    const cool = (pts, k) => L(Math.max(0, pts) * k * b.clk * b.fuel);
    add({ id: 'cooler', name: 'Heat thrown away at the clinker cooler', zone: 'cooler', eq: b.cl, cmp: 'hood', pain: 'P2', models: ['Cooler recovery optimiser', 'Red-river & shell hotspot risk'], state: tgt - ce > 0.05 ? 'count' : 'none', kind: 'calculated', sure: 'fair',
      low: cool(tgt - ce, net), mid: cool(top - ce, net), high: cool(top - ce, C.coolHeat), kcal: (tgt - ce) * net, kwhT: 0, now: ce, aim: tgt, unit: '%', extra: { net },
      sum: `${n(ce, 2)}% on average. Target ${n(tgt, 2)}% (${tgt === cl ? 'the limit' : 'halfway to its own best week, ' + n(cb, 2) + '%'}). ${n(tgt - ce, 2)} points × ${n(net, 2)} kcal/kg × ${n(b.clk)} t × ₹${n(b.fuel, 3)} per 1,000 kcal = ₹${n(cool(tgt - ce, net), 1)} lakh.`,
      inputs: [["time['30D'].kpis['p.coolerEff'].v", ce, '%', 'measured'], ["kpiMeta['p.coolerEff'].th[0]", cl, '%', 'limit'], ['best 7 days in a row of the same series', cb, '%', 'measured'], ['best of the four kilns, 30-day average', top, '%', 'measured']],
      assume: hasW ? `A point is worth 3.6 kcal/kg to the kiln. Heat kept in the kiln no longer makes steam, so ${n(net, 1)} is counted, not 3.6 (typical: the boiler uses 65% of that air and turns 20% into power).` : 'A point is worth 3.6 kcal/kg to the kiln. No waste-heat boiler here, so all of it counts.', prove: 'Heat balance of the cooler, one day: air in, air out, clinker temperature.', next: 'Air to each fan row against bed depth, then grate speed. Look at the grate plates at the next stop.', who: 'Kiln operator, then process engineer' });

    /* 3 Waste-heat power */
    if (hasW) {
      const wh = m30(d, 'e.whrs'); const wb = best7(d, 'e.whrs'); const mw = eq(d, 'energy').dims.whrs; const val = b.kwh - C.whrsRun; const run = (wh * b.clk) / C.hoursMonth / 1000; const pct = (run / mw) * 100;
      const at = (p) => Math.max(0, (mw * p) / 100 - run) * C.hoursMonth * 1000;
      add({ id: 'waste', name: 'Waste-heat set running far below its size', zone: 'energy', eq: eq(d, 'whr') ? 'whr' : 'energy', cmp: 'boiler', pain: 'P3', models: ['Renewable & CPP dispatch optimiser', 'Cooler recovery optimiser'], state: 'count', kind: 'calculated', sure: 'fair',
        low: L(((wb - wh) / 2) * b.clk * val), mid: L(at(C.whrsLoad.mid) * val), high: L(at(C.whrsLoad.high) * val), kcal: 0, kwhT: ((wb - wh) / 2) * cemClk, now: wh, aim: (wh + wb) / 2, unit: 'kWh/t clinker',
        sum: `${n(wh, 2)} kWh/t clinker on average, best week ${n(wb, 2)}. Half the gap: ${n((wb - wh) / 2, 2)} × ${n(b.clk)} t × ₹${n(val, 2)} = ₹${n(L(((wb - wh) / 2) * b.clk * val), 1)} lakh. It ran at ${n(run, 1)} MW of ${n(mw, 2)} MW, ${n(pct)}% of its size. At 60% it would be worth ₹${n(L(at(C.whrsLoad.mid) * val), 1)} lakh.`,
        inputs: [["time['30D'].kpis['e.whrs'].v", wh, 'kWh/t clinker', 'measured'], ["equipment['energy'].dims.whrs", mw, 'MW', 'rating'], ['value of a unit less ₹0.80 to run the set', val, '₹/kWh', 'calculated']], extra: { pct, run, mw },
        assume: 'Only half the gap to the best week is counted, because part of a good week is luck.', prove: 'Gas temperature and flow into each boiler against its design sheet.', next: 'Clean the boiler tubes, check the bypass damper and how much gas the raw mill takes for drying.', who: 'Power plant in-charge' });
    } else add({ id: 'waste', name: 'Waste-heat set running far below its size', zone: 'energy', eq: 'energy', pain: 'P3', models: [], state: 'na', kind: 'calculated', sure: 'good', sum: 'This plant has no waste-heat set.', inputs: [], assume: '', prove: '', next: '', who: '' });
  }

  /* 4 Strength given away = clinker that could be left out of blended cement */
  {
    const ppc = w.strengths.find((s) => s.grade === 'PPC'); const cf = m30(d, 'q.clinkerFactor'); const opc = w.strengths.find((s) => /^OPC/.test(s.grade));
    const byCf = opc ? Math.max(0, Math.min(1, (opc.clinker - cf) / (opc.clinker - ppc.clinker))) : ppc.share; // share of PPC that explains the clinker factor
    const lo = Math.min(byCf, ppc.share); const hi = Math.max(byCf, ppc.share); const dS = C.scmStep * ppc.scmMpa; const floor = ppc.target + C.strengthRoom;
    const okUsual = ppc.usual - dS >= floor; const okNow = ppc.s28 - dS >= floor; const t = b.cem * lo * (C.scmStep / 100); const tHi = b.cem * hi * ((ppc.scmCap - ppc.scm) / 100);
    const adv = open(d, 'GIVE'); const price = w.money.clinkerPerT; const upset = d.incidents.find((i) => ['S1', 'S6'].includes(i.key)); const src = from?.incidents.find((i) => i.key === 'S1') ? from.plantName : null; const days = sv(d, 'clksilo', 'g.residence');
    const state = adv ? 'raised' : !okUsual ? 'none' : !okNow ? 'hold' : 'count';
    add({ id: 'strength', name: 'More clinker in PPC than its strength needs', zone: 'cementsilo', eq: `silo-CEM-${w.strengths.findIndex((s) => s.grade === 'PPC') + 1}`, cmp: 'stock', pain: 'P4', models: ['28-day strength forecaster', 'Strength giveaway optimiser'], state, kind: 'calculated', sure: 'fair',
      low: L(t * (price - C.flyAsh)), mid: L(t * price), high: L(tHi * price), now: ppc.usual, aim: ppc.target, unit: 'MPa', extra: { t, raised: adv?.impactLakh ?? null, usual: ppc.usual, today: ppc.s28, floor, dS, lo, hi },
      sum: `PPC usually tests ${n(ppc.usual, 1)} MPa against ${ppc.target} needed. ${C.scmStep} points more fly ash costs ${n(dS, 2)} MPa. ${n(b.cem)} t × ${n(lo * 100, 1)}% PPC × 3% = ${n(t)} t of clinker × (₹${n(price)} − ₹${C.flyAsh} fly ash) = ₹${n(L(t * (price - C.flyAsh)), 1)} lakh.${adv ? ` The open advisory shows ₹${n(adv.impactLakh, 1)} lakh for this, at ₹3,000 a tonne and before the price of fly ash.` : ''}${state === 'hold' ? ` On hold: today's cement is forecast at ${n(ppc.s28, 1)} MPa, too close to ${ppc.target}.` : ''}`,
      inputs: [["whatif.strengths[grade='PPC'].usual", ppc.usual, 'MPa', 'model'], ["whatif.strengths[grade='PPC'].target", ppc.target, 'MPa', 'BIS 33 + 3'], ["whatif.strengths[grade='PPC'].scm / scmCap", `${ppc.scm} / ${ppc.scmCap}`, '%', 'recipe / IS 1489'], ["time['30D'].kpis['q.clinkerFactor'].v", cf, '', 'measured'], ['whatif.money.clinkerPerT', price, '₹/t', 'demo price']],
      assume: `Fly ash at ₹${C.flyAsh} a tonne delivered (typical). PPC share is the lower of an equal split (${n(ppc.share * 100, 1)}%) and what the clinker factor implies (${n(byCf * 100, 1)}%).`, prove: 'Ten days on one mill with 1, 3 and 7 day cubes, then the 28-day cubes.', next: upset ? 'Wait until the quality problem that is open now is closed, then trial 3 points on one mill.' : src ? `Start now only on clinker already in the silo. ${src} has high free lime today, and that clinker gets here in about ${n(days)} days.` : 'Trial 3 points on one mill for 10 days with daily 3-day cubes.', who: 'Quality head' });
  }

  /* 5 Power used in the dear hours. The tonnes must still be made: hours that can move = 24 - hours needed at top output (never more than 4). */
  {
    const tod = w.todSavingsLakhDay || 0; const adv = open(d, 'TOD'); const mills = w.mills.map((m) => sig(d, `mill-${m.id}`, 'TPH')); const hi = mills.reduce((s, x) => s + x.hi, 0); const need = (b.cem / C.days) / hi; const free = Math.max(0, Math.min(4, 24 - need));
    const t = w.tariff; const pk = t.slots.filter((s) => s === 'peak').length; const other = avg(t.rates.filter((_, i) => t.slots[i] !== 'peak')); const mw = Math.min(w.millMw, w.gridMw); const gap = t.peak - other;
    const mine = L(mw * 1000 * free * C.days * gap); const page = tod * 30 * (free / 4); const low = Math.min(mine, page); const one = w.mills.length === 1;
    const sick = d.incidents.find((i) => i.key === 'PM' && i.zones.includes('cementmill')); const ill = sick && w.assets.find((a) => a.id === sick.assetId); const byName = (b.cem / C.days / w.cementCapTpd) * 24; // hours needed by the plant's rated size
    add({ id: 'peak', name: 'Mills grinding in the dearest hours', zone: 'cementmill', eq: `mill-${w.mills[w.mills.length - 1].id}`, cmp: null, pain: 'P3', models: ['ToD mill scheduler', '15-min maximum-demand forecaster'], state: adv ? 'raised' : low <= 0.05 ? 'none' : sick ? 'hold' : 'count', kind: 'calculated', sure: 'fair',
      low, mid: tod * 30, high: tod * 30, now: pk, aim: pk - free, unit: 'h a day', extra: { free, need, hi, mw, gap, mine, page, byName, cheap: hoursText(t, 'cheap'), dear: hoursText(t, 'peak'), raised: adv?.impactLakh ?? null },
      sum: `₹${n(t.peak, 2)} a unit in ${pk} peak hours, ₹${n(other, 2)} on average in the other ${24 - pk}. The mill${one ? '' : 's'} need${one ? 's' : ''} ${n(need, 1)} of 24 hours at top output, so ${n(free, 1)} hours can move. ${n(mw, 2)} MW${w.gridMw < w.millMw ? ' from the grid' : ''} × ${n(free, 1)} h × 30 × ₹${n(gap, 2)} = ₹${n(mine, 1)} lakh.${low === 0 ? ' The Dispatch page finds nothing to gain, because the plant runs almost wholly on its own power. Not counted.' : page < mine ? ` The Dispatch page gives ₹${n(page, 1)} lakh for the same hours. The lower one is used.` : ''}${adv ? ` The open advisory says ₹${n(adv.impactLakh, 1)} lakh for 4 hours; the mills cannot give 4 hours and still make the tonnes.` : ''}${!adv && sick && low > 0.05 ? ` On hold: ${ill.name} may fail in about ${ill.days} days, so the mills must not be pushed now.` : ''}`,
      inputs: [['whatif.tariff.rates / slots', `${n(t.peak, 2)} / ${n(other, 2)}`, '₹ per unit', 'tariff'], ['whatif.millMw, whatif.gridMw (the lower)', mw, 'MW', 'measured now'], ["equipment['mill-CMx'] TPH.hi, all mills", hi, 't/h', 'top of normal band'], ["time['30D'].kpis['y.dispatch'].v", b.cem / C.days, 't a day', 'measured'], ['whatif.todSavingsLakhDay (4 hours)', tod, '₹ lakh a day', 'calculated']],
      assume: `The mills can hold the top of their normal output band for the rest of the day. By rated size they would need only ${n(byName, 1)} hours; the stricter figure is used.`, prove: 'One week on the new timetable, units per hour before and after.', next: `Keep ${one ? 'the mill' : 'the mills'} off for ${n(free, 1)} of the ${pk} peak hours (${hoursText(t, 'peak')}). The cheapest hours are ${hoursText(t, 'cheap')}.`, who: 'Energy manager with the mill shift' });
  }

  /* 6 Power factor */
  {
    const adv = open(d, 'PF'); const kwhM = w.gridMw * 1000 * C.hoursMonth; const rebate = (x) => Math.max(0, Math.min(7, 1 + ((x - 0.96) / 0.04) * 6)); const more = Math.max(0, rebate(C.pf) - rebate(b.pf)); // MP pays a rebate instead: 1% at 0.96 up to 7% at unity (server/domain/tariffs.js pfRule), straight line assumed
    const v = b.kvah ? L(kwhM * b.rate * (1 / b.pf - 1 / C.pf)) : L((kwhM * b.rate * more) / 100);
    add({ id: 'pf', name: b.kvah ? 'Paying for power that does no work' : 'Power-factor rebate not fully earned', zone: 'substation', eq: 'substation', cmp: 'apfc', pain: 'P3', models: ['Power-quality advisor'], state: !b.kvah ? 'estimate' : adv ? 'raised' : v > 0.05 ? 'count' : 'none', kind: 'calculated', sure: 'good', low: v, mid: v, high: v, now: b.pf, aim: C.pf, unit: '', extra: { raised: adv?.impactLakh ?? null },
      sum: b.kvah ? `Power factor ${n(b.pf, 3)} on average. ${n(kwhM)} units × ₹${n(b.rate, 2)} × (1/${n(b.pf, 3)} − 1/${C.pf}) = ₹${n(v, 1)} lakh.` : `This state gives a rebate on the energy charge: 1% at 0.96 up to 7% at 1.00. At ${n(b.pf, 3)} it is about ${n(rebate(b.pf), 1)}%, at ${C.pf} it would be ${n(rebate(C.pf), 1)}%. ${n(kwhM)} units × ₹${n(b.rate, 2)} × ${n(more, 2)}% = ₹${n(v, 1)} lakh. Not counted until the rebate steps are checked in the tariff order.`,
      inputs: [["time['30D'].kpis['pw.pf'].v", b.pf, '', 'measured'], ['whatif.gridMw × 720 h', kwhM, 'units a month', 'measured now'], ['mean of whatif.tariff.rates', b.rate, '₹ per unit', 'tariff']], assume: 'The grid load of this moment holds for the month.', prove: 'The electricity bill of last month: kVAh against kWh.', next: 'Switch in the next capacitor step. Check for harmonics first.', who: 'Electrical engineer' });
  }

  /* 7 Compressed air leaks */
  {
    const lk = m30(d, 'u.airLeak'); const kw = sv(d, 'compressors', 'AIR_KW'); const v = (t) => L((Math.max(0, lk - t) / 100) * kw * C.hoursMonth * b.kwh);
    add({ id: 'leak', name: 'Compressed air leaking away', zone: 'utility', eq: 'compressors', cmp: 'header', pain: 'P3', models: ['Compressed-air leak detector'], state: lk > C.leak.low ? 'count' : 'none', kind: 'calculated', sure: 'good', low: v(C.leak.low), mid: v(C.leak.mid), high: v(C.leak.high), kwhT: ((Math.max(0, lk - C.leak.low) / 100) * kw * C.hoursMonth) / b.cem, now: lk, aim: C.leak.low, unit: '%',
      sum: `${n(lk, 1)}% of the air leaks, on average. Good practice is under ${C.leak.low}%. ${n(Math.max(0, lk - C.leak.low), 1)}% × ${kw} kW × 720 h × ₹${n(b.kwh, 2)} = ₹${n(v(C.leak.low), 2)} lakh. Against 10% it would be ₹${n(v(C.leak.mid), 1)} lakh.`,
      inputs: [["time['30D'].kpis['u.airLeak'].v", lk, '%', 'measured'], ["equipment['compressors'].units.AIR_KW", kw, 'kW', 'measured now']], assume: 'Compressor power falls in step with the air saved.', prove: 'Leak walk with an ultrasonic gun on a stop day; count and tag.', next: 'Fix hoses and bag-filter valves first. Small money, but two fitters and one shift.', who: 'Utilities engineer' });
  }

  /* 8 Grinding power against its own best week */
  {
    const g = m30(d, 'e.grindPower'); const gb = best7(d, 'e.grindPower'); const half = (g - gb) / 2; const v = (k) => L(k * b.cem * b.kwh);
    add({ id: 'grind', name: 'Grinding uses more power than its own best week', zone: 'cementmill', eq: `mill-${w.mills[0].id}`, cmp: null, pain: 'P3', models: ['28-day strength forecaster', 'Strength giveaway optimiser'], state: half > 0.02 ? 'count' : 'none', kind: 'calculated', sure: 'fair', low: v(half), mid: v(g - gb), high: v(g - gb), kwhT: half, now: g, aim: (g + gb) / 2, unit: 'kWh/t',
      sum: `${n(g, 2)} kWh/t on average, best week ${n(gb, 2)}. Half the gap: ${n(half, 2)} × ${n(b.cem)} t × ₹${n(b.kwh, 2)} = ₹${n(v(half), 1)} lakh.`,
      inputs: [["time['30D'].kpis['e.grindPower'].v", g, 'kWh/t cement', 'measured'], ['best 7 days in a row', gb, 'kWh/t cement', 'measured']], assume: 'The grade mix was the same in the best week. Half the gap is counted, because part of a good week is luck.', prove: 'Repeat the settings of the best week on the same grade.', next: 'Put separator speed, feed and water spray back to the values of that week.', who: 'Cement mill engineer' });
  }

  if (b.int) {
    /* 9 Kiln section power against its own best week, less the fan share already in item 1 */
    const k = m30(d, 'e.clinkerPower'); const kb = best7(d, 'e.clinkerPower'); const fanK = out[0].kwhT / cemClk; const half = Math.max(0, (k - kb) / 2 - fanK); const v = (q) => L(q * b.clk * b.kwh);
    add({ id: 'kpower', name: 'Kiln section uses more power than its own best week', zone: 'kiln', eq: b.kl, cmp: null, pain: 'P3', models: ['Fuel & TSR optimiser', 'VRM vibration & drying predictor'], state: half > 0.02 ? 'count' : 'none', kind: 'calculated', sure: 'low', low: v(half), mid: v(Math.max(0, k - kb - fanK)), high: v(Math.max(0, k - kb - fanK)), kwhT: half * cemClk, now: k, aim: (k + kb) / 2, unit: 'kWh/t clinker',
      sum: `${n(k, 2)} kWh/t clinker on average, best week ${n(kb, 2)}. Half the gap less the fan share in item 1 (${n(fanK, 2)}): ${n(half, 2)} × ${n(b.clk)} t × ₹${n(b.kwh, 2)} = ₹${n(v(half), 1)} lakh.`,
      inputs: [["time['30D'].kpis['e.clinkerPower'].v", k, 'kWh/t clinker', 'measured'], ['best 7 days in a row', kb, 'kWh/t clinker', 'measured']], assume: 'We see the gap but not yet which motor. Meters on raw mill, fans, cooler and coal mill would tell.', prove: 'Feeder meters for one week.', next: 'Read the feeder meters by section and compare with that week.', who: 'Energy manager' });

    /* 10 Own coal power: heat rate */
    if (b.cppMw > 0.5 && b.hr) {
      const lim = th('ds.cppHeatRate'); const cap = eq(d, 'energy').dims.cpp; const load = (b.cppMw / cap) * 100; const g = Math.max(0, b.hr - lim); const v = L((g * b.cppMw * 1000 * C.hoursMonth * w.money.fuelPerMcal) / 1000); const believable = load >= 35;
      add({ id: 'cpp', name: 'Own power plant burning more coal per unit', zone: 'energy', eq: 'energy', cmp: 'turbine', pain: 'P3', models: ['Renewable & CPP dispatch optimiser'], state: !believable ? 'doubt' : g > 0 ? 'count' : 'none', kind: 'calculated', sure: believable ? 'fair' : 'low', low: v, mid: v, high: v, now: b.hr, aim: lim, unit: 'kcal/kWh', extra: { load },
        sum: `${n(b.hr)} kcal a unit on average, limit ${n(lim)}. ${n(g, 1)} × ${n(b.cppMw, 2)} MW × 720 h × ₹${w.money.fuelPerMcal} per 1,000 kcal = ₹${n(v, 1)} lakh.${believable ? '' : ` Not counted: the set shows ${n(b.cppMw, 1)} MW on a ${cap} MW machine, ${n(load)}% load. A steam set cannot hold that. Check the meter first.`}`,
        inputs: [["time['30D'].kpis['ds.cppHeatRate'].v", b.hr, 'kcal/kWh', 'measured'], ["equipment['energy'].turbine.GEN_MW − whatif.whrsMw", b.cppMw, 'MW', 'measured now'], ["equipment['energy'].dims.cpp", cap, 'MW', 'rating']], assume: 'Same coal price as the kiln.', prove: 'Coal feeder tonnes against units sent out, one week.', next: 'Vacuum, feed-water temperature and boiler excess air, in that order.', who: 'Power plant in-charge' });
    }

    /* 11 Low use of alternative fuel: tonnes of CO2, and why rupees are not promised */
    const g = Math.max(0, C.tsrWas - b.tsr); const gj = (b.shc * 4.1868) / 1000; const co2 = ((g / 100) * gj * C.co2Fuel * (1 - C.co2Bio) * b.clk) / 1000; const rs = (k) => L(b.clk * ((g / 100) * b.shc * w.money.fuelPerMcal * (1 - w.money.afrShare) - g * k * w.money.fuelPerMcal));
    add({ id: 'afr', name: 'Little alternative fuel in the kiln', zone: 'kiln', eq: b.kl, cmp: 'burner', pain: 'P2', models: ['Fuel & TSR optimiser'], state: 'co2', kind: 'calculated', sure: 'fair', low: 0, mid: rs(C.tsrHeat.mid), high: rs(C.tsrHeat.dry), extra: { co2, wet: rs(C.tsrHeat.wet), dry: rs(C.tsrHeat.dry), mid: rs(C.tsrHeat.mid), gap: g },
      sum: `${n(b.tsr, 2)}% now, the group once ran at ${C.tsrWas}%. ${n(g, 2)} points back would cut about ${n(co2)} t of CO₂ a month. In money: ₹${n(rs(C.tsrHeat.dry), 1)} lakh gained if the fuel is dry, ₹${n(-rs(C.tsrHeat.wet), 1)} lakh lost if it is wet.`,
      inputs: [["time['30D'].kpis['e.tsr'].v", b.tsr, '%', 'measured'], ["time['30D'].kpis['e.shc'].v", b.shc, 'kcal/kg', 'measured'], ['whatif.money.afrShare', w.money.afrShare, 'price against coal', 'demo price']], assume: 'Alternative fuel costs 70% of coal per 1,000 kcal and takes 1 (dry) to 3.4 (wet) kcal/kg per point.', prove: 'Moisture and heat value of each lot before it is fired.', next: 'Fix moisture at the gate first, then raise the feed by half a point a week.', who: 'Alternative fuel in-charge' });
  }

  /* 12 Packing plant running with no lorry under it */
  {
    const p = eq(d, 'packing'); const rate = Number((p.spec.find((s) => s[0] === 'Packers')?.[1].match(/([\d.]+)\s*t\/h/) || [])[1]); const cnt = p.dims.n; const run = ((b.cem / C.days) * d.yard.bagShare) / (cnt * rate); const idle = 24 - run; const v = (s) => L(C.packKwh * cnt * rate * s * idle * C.days * b.kwh);
    add({ id: 'idle', name: 'Packing plant running with no lorry under it', zone: 'packing', eq: 'packing', cmp: 'dust', pain: 'P6', models: ['Packer vision', 'ANPR & turnaround predictor'], state: 'estimate', kind: 'typical', sure: 'low', low: v(C.packIdle.low), mid: v(C.packIdle.mid), high: v(C.packIdle.high), extra: { idle, run },
      sum: `${n((b.cem / C.days) * d.yard.bagShare)} t of bags a day needs ${n(run, 1)} hours at ${cnt} × ${rate} t/h, so ${n(idle, 1)} hours have no lorry. If a quarter of the ${n(C.packKwh * cnt * rate)} kW stays on: ${n(C.packKwh * cnt * rate * C.packIdle.low)} kW × ${n(idle, 1)} h × 30 × ₹${n(b.kwh, 2)} = ₹${n(v(C.packIdle.low), 1)} lakh.`,
      inputs: [["equipment['packing'].spec 'Packers'", `${cnt} × ${rate}`, 't/h', 'rating'], ['yard.bagShare', d.yard.bagShare, '', 'demo'], ["time['30D'].kpis['y.dispatch'].v", b.cem / C.days, 't a day', 'measured']], assume: '0.65 kWh/t in the packing plant; 25% to 60% of it stays on in a gap (typical).', prove: 'A clamp meter on the packing feeder for one week, next to the gate log.', next: 'Stop bag-filter fans and belts after 5 minutes with no lorry in the bay.', who: 'Packing plant in-charge' });
  }

  /* 13 Bags over weight, or under */
  {
    const kg = sv(d, 'packing', 'PK_WT_KG'); const over = Math.max(0, kg - C.bagFair); const bagT = b.cem * d.yard.bagShare; const v = L((over / 50) * bagT * w.pfCost); const under = kg <= 50;
    add({ id: 'bag', name: under ? 'Bags may be under 50 kg' : 'Bags heavier than they need to be', zone: 'packing', eq: 'packing', cmp: 'packers', pain: 'P6', models: ['Packer vision'], state: under ? 'risk' : over > 0.05 ? 'estimate' : 'none', kind: 'measured now', sure: 'low', low: v, mid: v, high: v, extra: { kg, t: (over / 50) * bagT },
      sum: under ? `The packers read ${n(kg, 1)} kg now. The average bag must not be under 50 kg by law, so this is a legal risk, not a saving.` : over <= 0.05 ? `${n(kg, 1)} kg now, between 50.0 and ${n(C.bagFair, 1)}. Nothing lost.` : `${n(kg, 1)} kg now, ${n(C.bagFair, 1)} is enough. ${n(over, 2)} ÷ 50 × ${n(bagT)} t of bags × ₹${n(w.pfCost)} power and fuel in a tonne = ₹${n(v, 1)} lakh, if every bag of the month is like this one.`,
      inputs: [["equipment['packing'].packers.PK_WT_KG", kg, 'kg', 'measured now'], ['whatif.pfCost', w.pfCost, '₹/t cement', 'calculated']], assume: 'One reading stands for the month. It does not: a day of bags must be averaged first.', prove: 'Average and spread of one shift, spout by spout.', next: under ? 'Check-weigh ten bags from each spout now.' : 'Correct the two heaviest spouts.', who: 'Packing plant in-charge' });
  }

  /* 14 Contract demand */
  {
    const md = now(d, 'pw.md'); const v = (md / 100) * w.cmdKva; const R = MD[w.tariff.state]; const one = (w.cmdKva / 100) * R.rs; const rule = R.free === 100 ? `Each 1% over the contract costs ₹${n(one)} for that month.` : `Nothing is charged up to ${R.free}%${R.note || ''}. Past that, each 1% over the contract costs ₹${n(one)} for that month.`; const shed = b.int ? 'cement mill, raw mill feed, coal mill' : w.mills.length > 1 ? 'first the mill that uses more power, then the other mill’s feed' : 'mill feed down by a tenth until the quarter hour ends';
    add({ id: 'demand', name: 'Close to the contract demand', zone: 'substation', eq: 'substation', cmp: 'switch', pain: 'P3', models: ['15-min maximum-demand forecaster'], state: md >= 90 ? 'risk' : 'none', kind: 'calculated', sure: 'good', sum: `Projected ${n(md, 1)}% of ${n(w.cmdKva)} kVA. Room left: ${n(Math.max(0, w.cmdKva - v))} kVA. ${rule}`, extra: { md, room: w.cmdKva - v, one, free: R.free, rule, shed },
      inputs: [["time['24H'].kpis['pw.md'].v", md, '% of contract', 'model'], ['whatif.cmdKva', w.cmdKva, 'kVA', 'demo']], assume: 'The contract figure is a demo figure.', prove: 'Meter reading at the 15-minute window.', next: `Agree now which load drops: ${shed}.`, who: 'Electrical shift in-charge' });
  }

  /* 15 Wet slag (grinding units) */
  if (w.slagMoist != null) {
    const s = sig(d, 'clkyard', 'SLAG_MOIST'); const adv = open(d, 'S6'); const g = Math.max(0, s.v - s.hi);
    const v = L(g * 0.6 * b.cem * (w.strengths.find((x) => x.grade === 'PSC')?.share || 0) * b.kwh);
    add({ id: 'wet', name: 'Wet slag slowing the mill', zone: 'clkyard', eq: 'clkyard', cmp: 'pile', pain: 'P1', models: ['Slag & clinker vision grading'], state: adv ? 'raised' : g > 0 ? 'count' : 'none', kind: 'calculated', sure: 'fair', low: v, mid: v, high: v, extra: { raised: adv?.impactLakh ?? null },
      sum: g > 0 ? `${n(s.v, 1)}% moisture, limit ${s.hi}%. ${n(g, 1)} points × 0.6 kWh/t × ${n(b.cem * (w.strengths.find((x) => x.grade === 'PSC')?.share || 0))} t of PSC × ₹${n(b.kwh, 2)} = ₹${n(v, 1)} lakh of power alone.` : `${n(s.v, 1)}% moisture, inside the ${s.lo} to ${s.hi}% band. Nothing lost.`,
      inputs: [["equipment['clkyard'].pile.SLAG_MOIST", s.v, '%', 'lab']], assume: '0.6 kWh/t for each point of moisture (what-if).', prove: 'Oven test of each rake before it is tipped.', next: 'Keep wet rakes apart and blend them in slowly.', who: 'Yard in-charge with the lab' });
  }

  /* 16 and 17: fields the twin does not have yet */
  {
    const y = d.yard; const rest = y.tatSplit.slice(1).reduce((s, x) => s + x.min, 0); const late = y.trucks.map((t) => Math.max(0, t.waitMin + rest - y.freeMin)); const cnt = late.filter((x) => x > 0).length; const rs = (late.reduce((a, x) => a + x, 0) / 60) * 1500; const perDay = b.cem / C.days / 32;
    const bay = y.bays.filter((x) => x.kind === 'Bag' && x.state === 'idle').map((x) => x.id);
    add({ id: 'detention', name: 'Lorries kept past the free two hours', zone: 'gate', eq: 'gate', cmp: 'wb', pain: 'P6', models: ['ANPR & turnaround predictor'], state: 'need', kind: 'calculated', sure: 'fair', extra: { cnt, of: y.trucks.length, rs, idleBay: bay, perDay },
      sum: `${cnt ? `${cnt} of the ${y.trucks.length} lorries in line will pass ${y.freeMin} minutes: minutes waited + ${rest} minutes still to do. ${n(late.reduce((a, x) => a + x, 0))} minutes over ÷ 60 × ₹1,500 = ₹${n(rs)}.` : `None of the ${y.trucks.length} lorries in line will pass ${y.freeMin} minutes (minutes waited + ${rest} minutes still to do).`}${bay.length && y.trucks.length ? ` ${bay.join(' and ')} ${bay.length > 1 ? 'are' : 'is'} idle now.` : ''}`,
      inputs: [['yard.trucks[].waitMin', y.trucks.map((t) => t.waitMin).join(', '), 'min', 'demo'], ['yard.tatSplit after the gate', rest, 'min', 'demo']], assume: '₹1,500 a lorry-hour after two hours (the rule on the Yard page).', prove: 'Gate-in and gate-out time of every lorry for one week.', next: bay.length ? 'Call the first two lorries to the idle packer.' : 'Call lorries by the load they need, not only by who came first.', who: 'Dispatch in-charge' });
    add({ id: 'load', name: 'Loads over the ordered weight', zone: 'gate', eq: 'gate', cmp: 'wb', pain: 'P6', models: ['ANPR & turnaround predictor'], state: 'need', kind: 'calculated', sure: 'low', extra: { per01: b.cem * 0.001, rs01: L(b.cem * 0.001 * w.pfCost) },
      sum: `Each 0.1% over the ordered weight is ${n(b.cem * 0.001)} t a month given away: ₹${n(L(b.cem * 0.001 * w.pfCost), 1)} lakh of power and fuel. The allowed band is 0 to +0.5%.`,
      inputs: [["time['30D'].kpis['y.dispatch'].v", b.cem / C.days, 't a day', 'measured']], assume: 'None. It is a scale, not a claim: the weights of real loads are not in the data yet.', prove: 'Net weight against ordered weight for every load of one week.', next: 'Send the difference per load from the weighbridge.', who: 'Dispatch in-charge' });
  }

  for (const o of out) { o.low = r(o.low, 2); o.mid = r(o.mid, 2); o.high = r(o.high, 2); }
  const cnt = out.filter((o) => o.state === 'count'); const S = (k) => r(cnt.reduce((s, o) => s + o[k], 0), 1);
  const kcal = cnt.reduce((s, o) => s + o.kcal, 0); const kwhT = cnt.reduce((s, o) => s + o.kwhT, 0);
  const energy = cnt.filter((o) => o.id !== 'strength').reduce((s, o) => s + o.low, 0);
  return { plant: d.plant, name: d.plantName, base: b, items: out.sort((a, z) => (z.state === 'count') - (a.state === 'count') || z.low - a.low),
    total: { low: S('low'), mid: S('mid'), high: S('high'), energy: r(energy, 1), kcal: r(kcal, 2), kwhT: r(kwhT, 2), perT: r((S('low') * 1e5) / b.cem, 1), billCr: r(b.bill / 1e7, 1), pctBill: r((energy * 1e5 * 100) / b.bill, 2), inside: kcal <= CAP.kcalPerKg && kwhT <= CAP.kwhPerT } };
}

/* ── "Which step gives the next 1%?" ──────────────────────────────────── */
/** What one point is worth here, ₹ lakh a month, at each step a person can change. H = the result of hidden(). */
function worth(d, H) {
  const b = base(d); const at = (id) => H.items.find((i) => i.id === id); const out = []; const add = (id, name, lakh) => { if (lakh > 0.05) out.push({ id, name, lakh: r(lakh, 1) }); }; const heat = (k) => L(k * b.clk * b.fuel); const pk = at('peak').extra; const kwhM = d.whatif.gridMw * 1000 * C.hoursMonth;
  if (b.int) { add('cooler', '1 point of cooler recovery', heat(at('cooler').extra.net)); add('air', '1 point less cold air in the preheater', heat(C.faHeat.low) + L(m30(d, 'ef.phFan') * ((1 + C.faGas) ** 3 - 1) * b.clk * b.kwh)); add('heat', '1 kcal/kg less heat', heat(1)); }
  add('power', '1 kWh/t less power', L(b.cem * b.kwh)); add('strength', '1 point more fly ash in PPC', at('strength').low / 3); if (at('peak').state !== 'none') add('peak', '1 hour a day of grinding out of the dear hours', pk.gap > 0 ? L(pk.mw * 1000 * C.days * pk.gap) : 0); if (b.kvah) add('pf', '0.01 of power factor', L(kwhM * b.rate * (1 / b.pf - 1 / (b.pf + 0.01))));
  return { onePct: r(b.bill / 1e7, 1), steps: out.sort((x, y) => y.lakh - x.lakh) };
}

/* ── The line at the top of the page ───────────────────────────────────── */
/** Money in open advisories, split the honest way: a month, and once. A breakdown is paid once, not every month. */
function headline(d) {
  const month = d.incidents.filter((i) => i.key !== 'PM'); const once = d.incidents.filter((i) => i.key === 'PM');
  return { monthly: r(month.reduce((s, i) => s + (i.impactLakh || 0), 0), 1), monthlyCount: month.filter((i) => i.impactLakh > 0).length, once: r(once.reduce((s, i) => s + (i.impactLakh || 0), 0), 1), onceFor: once.map((i) => d.whatif.assets.find((a) => a.id === i.assetId)?.name || i.title) };
}
/** Is a detention figure possible? Minutes over the free time per lorry can never be more than tat × e^(−free/tat): that is the case where stays are spread as wide as they can be. */
function detentionCheck(d, lakhADay) {
  const lorries = m30(d, 'y.dispatch') / 32; const tat = m30(d, 'y.tat'); const free = d.yard.freeMin; const each = (((lakhADay * 1e5) / 1500) * 60) / lorries; const most = tat * Math.exp(-free / tat);
  return { lorries: r(lorries, 0), tat: r(tat, 1), minutesEach: r(each, 1), mostPossible: r(most, 1), believable: each <= most, mostLakh: r((most / 60) * lorries * 1500 / 1e5, 2) };
}

/* ── Where the heat goes: "if recovery is 73%, where is the other 27%?" ── */
// Measured: heat used, cooler recovery, gas temperature, oxygen, false air, clinker temperature. Typical constants are named.
const HEAT = { make: 420, clinker: 364, gasPerMcal: 1.15, mealCo2: 0.27, gasCp: 0.37, dust: 0.08, dustCp: 0.24, clinkerCp: 0.19, air: 30 };
function heatBill(d) {
  const b = base(d); if (!b.int) return null; const w = d.whatif; const H = HEAT;
  const T = sv(d, b.ph, 'PH_C1_TEMP'); const fa = sv(d, b.ph, 'FALSE_AIR') / 100; const o2 = sv(d, b.kl, 'KI_O2'); const exit = sv(d, b.cl, 'CLR_CLK_EXIT');
  const o2c1 = (o2 + 21 * fa) / (1 + fa); const vol = ((w.shc / 1000) * H.gasPerMcal + H.mealCo2) * (21 / (21 - o2c1));
  const gas = vol * H.gasCp * (T - H.air) + H.dust * H.dustCp * (T - H.air); const cool = ((100 - w.cooler) / 100) * H.clinker; const inClk = H.clinkerCp * (exit - H.air);
  const rest = w.shc - H.make - gas - cool; const back = w.whrs ? (w.whrs * 860) / 1000 : 0;
  return { shc: w.shc, make: H.make, gas, cooler: cool, rest, vol, o2c1, T, exit, coolerSplit: { clinkerPts: (inClk / H.clinker) * 100, airPts: 100 - w.cooler - (inClk / H.clinker) * 100 }, back, backPct: (back / (gas + cool)) * 100, pct: { make: (H.make / w.shc) * 100, gas: (gas / w.shc) * 100, cooler: (cool / w.shc) * 100, rest: (rest / w.shc) * 100 } };
}
/** Where a kWh per tonne of cement goes, by step. rest = packing, utilities, air, lighting. */
function powerSteps(d) { const w = d.whatif; const clk = w.clkPower != null ? w.clkPower * w.cf : 0; return { sec: w.sec, grind: w.grind, clinker: clk, rest: w.sec - w.grind - clk }; }
const POWER_STEPS = powerSteps;

/* ── Readings outside their band that nobody has raised ────────────────── */
// Left out: readings an item above already carries, and e.whrs and e.green, whose limits do not fit every plant.
const SEEN = new Set(['q.giveaway', 'p.coolerEff', 'p.falseAir', 'ef.phFan', 'ds.cppHeatRate', 'pw.md', 'u.airLeak', 'e.whrs', 'e.green']);
function loose(d) {
  const zones = new Set(d.incidents.flatMap((i) => [...(i.zones || []), ...(i.chain || []).map((c) => c.zone)])); const seen = new Set(); const out = [];
  for (const e of d.equipment) for (const c of e.comps || []) for (const s of c.signals || []) {
    if (!['warning', 'critical'].includes(s.rag) || seen.has(s.kpi || `${e.id}/${s.id}`) || ['RUL', 'PK_WT_KG'].includes(s.id) || SEEN.has(s.kpi) || (s.kpi === 'q.lsfSigma' && d.incidents.some((i) => i.key === 'S1'))) continue;
    const byZone = zones.has(e.zone); const byAsset = s.id === 'HEALTH' || s.id === 'RUL' || s.id === 'VIB' || s.id === 'BRG_T' ? d.incidents.some((i) => i.assetId && i.assetId === e.assetId) : null;
    if (byAsset === true || (byAsset === null && byZone)) continue;
    seen.add(s.kpi || `${e.id}/${s.id}`); out.push({ eq: e.id, name: e.name, zone: e.zone, cmp: c.id, id: s.id, label: s.label, v: s.v, unit: s.unit, lo: s.lo, hi: s.hi, rag: s.rag, act: c.fm?.action || null });
  }
  return out.sort((a, b) => (b.rag === 'critical') - (a.rag === 'critical'));
}

/** Is the difference between two plants real, or only day-to-day scatter? Two standard errors of the 30 daily values. */
function realGap(a, b, k) {
  const s = (d) => { const v = past(d, k); const m = avg(v); return { m, se2: avg(v.map((x) => (x - m) ** 2)) / v.length }; }; const x = s(a); const y = s(b);
  return Math.abs(x.m - y.m) > 2 * Math.sqrt(x.se2 + y.se2);
}

/* ── Fair comparisons between plants ───────────────────────────────────── */
function peers(all) {
  const by = {}; const ints = all.filter((d) => d.type === 'integrated');
  const put = (key, title, unit, up, rows, note) => { const l = rows.filter((x) => x.v != null).sort((a, b) => (up ? b.v - a.v : a.v - b.v)); if (l.length > 1) by[key] = { key, title, unit, up, best: l[0], rows: l, note }; };
  const k = (list, id) => list.map((d) => ({ plant: d.plant, name: d.plantName, v: m30(d, id) }));
  put('cooler', 'Cooler recovery', '%', true, k(ints, 'p.coolerEff'), 'All four kilns have grate coolers.');
  put('air', 'False air', '%', false, k(ints, 'p.falseAir'), 'Same measurement on all four.');
  put('heat', 'Heat in clinker', 'kcal/kg', false, k(ints, 'e.shc'), 'Fair between kilns of the same size with a waste-heat boiler: Gudipadu and Jeerabad. A six-stage preheater needs less heat than a five-stage one.');
  put('leak', 'Compressed air leaks', '%', false, k(all, 'u.airLeak'), 'Fair for all six.');
  put('pf', 'Power factor', '', true, k(all, 'pw.pf'), 'Fair for all six.');
  put('tatInt', 'Lorry turnaround, kiln plants', 'min', false, k(ints, 'y.tat'), 'Kiln plants with kiln plants.');
  put('tatGu', 'Lorry turnaround, grinding units', 'min', false, k(all.filter((d) => d.type !== 'integrated'), 'y.tat'), 'Grinding units with grinding units.');
  put('tsr', 'Alternative fuel', '%', true, k(ints, 'e.tsr'), 'Depends on what fuel is sold nearby.');
  put('lab', 'Lab turnaround', 'min', false, k(all, 'l.tat'), 'Same tests in all six labs.');
  const mills = all.flatMap((d) => d.whatif.mills.map((m) => { const e = eq(d, `mill-${m.id}`); return { plant: d.plant, name: d.plantName, mill: m.id, type: e.model === 'ballmill' || /ball/i.test(m.kind) ? 'Ball mill' : /VRPM/.test(m.kind) ? 'VRPM' : 'VRM', grade: e.spec.find((s) => s[0] === 'Grade now')?.[1], v: sv(d, e.id, 'SEC') }; }));
  for (const key of new Set(mills.map((m) => `${m.type}|${m.grade}`))) { const l = mills.filter((m) => `${m.type}|${m.grade}` === key); put(`mill|${key}`, `Grinding ${key.split('|')[1]} in a ${key.split('|')[0]}`, 'kWh/t', false, l, 'Same mill type, same grade, reading of this moment.'); }
  return by;
}

/** What the best plant does differently on the same machine: the readings with the widest gap, measured in band widths. */
function differs(d, eqId, best, bestEq, { only = null, top = 3 } = {}) {
  const a = eq(d, eqId); const o = []; if (!a || !eq(best, bestEq)) return o;
  for (const c of a.comps) for (const s of c.signals || []) { const t = sig(best, bestEq, s.id); if (!t || s.v == null || t.v == null || (only && !only.includes(s.id))) continue; const width = s.lo != null && s.hi != null ? s.hi - s.lo : Math.abs(s.hi ?? s.lo ?? s.v) * 0.2 || 1; o.push({ id: s.id, label: s.label, unit: s.unit, dp: s.dp, here: s.v, there: t.v, gap: Math.abs(s.v - t.v) / width, cmp: c.id }); }
  return o.filter((x) => x.gap >= 0.15).sort((x, y) => y.gap - x.gap).slice(0, top);
}

module.exports = { C, MD, CAP, m30, now, best7, eq, sig, hoursText, base, hidden, worth, headline, detentionCheck, HEAT, heatBill, powerSteps, POWER_STEPS, loose, realGap, peers, differs };
