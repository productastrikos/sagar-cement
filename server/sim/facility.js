// Facility & utilities views (BMS): buildings and HVAC, compressed air, cooling
// water, emergency power, water and emissions, fire and life safety. Every
// number derives from the signal core (factory.js), so the page tables, KPI
// cards and the twin agree.

const { byId, cementTph } = require('../domain/plants');
const { PLANT_SITE } = require('../domain/site');
const F = require('./factory');
const SC = require('./scenarios');
const PW = require('./power');
const { clamp, round, hrand, istHour } = require('./util');

const level = (key, pid) => SC.active.find((a) => a.key === key && a.plant === pid)?.level || 0;
// Small per-entity wobble that changes every tick bucket (5 s) but is deterministic.
const wob = (key, amp) => (hrand(`${key}|${Math.floor(Date.now() / 5000)}`) - 0.5) * 2 * amp;
const status = (val, [lo, hi], margin) => (val < lo - margin || val > hi + margin ? 'alarm' : val < lo || val > hi ? 'warning' : 'normal');
const ambient = () => { const h = istHour(); return round(29 + 6 * Math.sin(((h - 8) / 24) * 2 * Math.PI), 1); };

function buildings(pid) {
  const site = PLANT_SITE[pid];
  const g = (k) => F.get(pid, k);
  const hvacKw = g('hvacKw');
  const trSum = site.buildings.reduce((a, b) => a + b.tr, 0);
  const f1 = level('F1', pid); const f2 = level('F2', pid);
  return site.buildings.map((b) => {
    let temp;
    if (b.id === 'LAB') temp = g('labTemp');
    else if (b.id === 'CCR') temp = g('ccrTemp');
    else if (b.id === 'MCC-C') temp = g('mccTemp');
    else if (b.kind === 'mcc') temp = g('mccTemp') - 1.5 - hrand(`${pid}${b.id}o`) * 1.5 - f2 * 8 + wob(`${pid}${b.id}`, 0.2);
    else temp = b.set + (hrand(`${pid}${b.id}o`) - 0.4) * 1.2 + wob(`${pid}${b.id}`, 0.25);
    const rh = b.id === 'LAB' ? g('labRh') : (b.rhBand[0] + b.rhBand[1]) / 2 + (hrand(`${pid}${b.id}rh`) - 0.5) * 8 + wob(`${pid}${b.id}rh`, 1);
    const ahus = Array.from({ length: b.ahus }, (_, i) => {
      const id = `${b.id === 'LAB' ? 'AHU' : b.kind === 'mcc' ? 'PU' : 'AHU'}-${i + 1}`;
      const tripped = (b.id === 'LAB' && i === 1 && f1 > 0.15) || (b.id === 'MCC-C' && i === 1 && f2 > 0.15);
      return { id, state: tripped ? 'tripped' : 'running', supplyC: round(tripped ? temp - 1 : 14 + hrand(`${pid}${b.id}${i}s`) * 2, 1) };
    });
    if (b.id === 'MCC-C' && f2 > 0.15) ahus.push({ id: 'PU-3', state: SC.active.find((a) => a.key === 'F2' && a.plant === pid)?.applied.size ? 'running' : 'standby', supplyC: 15.5 });
    const st = status(temp, b.band, b.kind === 'lab' ? 1 : 2);
    return {
      id: b.id, name: b.name, kind: b.kind, critical: b.critical, set: b.set, band: b.band, rhBand: b.rhBand,
      temp: round(temp, 1), rh: round(rh, 0), kw: round((b.tr / trSum) * hvacKw, 0), ahus, status: st === 'normal' && (rh < b.rhBand[0] - 5 || rh > b.rhBand[1] + 5) ? 'warning' : st,
      occupancy: b.kind === 'admin' ? Math.round(b.areaM2 / 18 * (0.5 + hrand(`${pid}${b.id}occ`) * 0.4)) : b.kind === 'ccr' ? 6 : b.kind === 'lab' ? 9 : 0,
    };
  });
}

function air(pid) {
  const site = PLANT_SITE[pid];
  const p = F.get(pid, 'airP'); const kw = F.get(pid, 'airKw'); const spec = F.get(pid, 'airSpec');
  const duty = site.compressors.filter((c) => !c.standby);
  const dutyKw = duty.reduce((a, c) => a + c.ratedKw, 0);
  const standbyOn = p < 6.15;
  const comps = site.compressors.map((c) => {
    if (c.standby) return { ...c, state: standbyOn ? 'loaded' : 'standby', loadPct: standbyOn ? round(clamp((6.5 - p) * 120, 20, 100), 0) : 0, kw: standbyOn ? round(c.ratedKw * clamp((6.5 - p) * 1.2, 0.2, 1), 0) : 0 };
    const share = (c.ratedKw / dutyKw) * kw;
    const loadPct = clamp((share / c.ratedKw) * 100 + wob(`${pid}${c.id}`, 2), 0, 100);
    return { ...c, state: loadPct > 97 ? 'full load' : 'loaded', loadPct: round(loadPct, 0), kw: round(share, 0) };
  });
  const totKw = comps.reduce((a, c) => a + c.kw, 0);
  return {
    headerBar: round(p, 2), setBar: 6.5, minBar: 6.0, kw: round(totKw, 0), specKwhNm3: round(spec, 3), leakPct: round(F.get(pid, 'airLeak'), 1),
    flowNm3h: Math.round(totKw / spec), comps,
    leakCostLakhYr: round((F.get(pid, 'airLeak') / 100) * totKw * 8000 * 7 / 1e5, 1),
  };
}

function cooling(pid) {
  const site = PLANT_SITE[pid];
  const wb = round(ambient() - 6.5, 1);
  const app = F.get(pid, 'ctApproach'); const sup = F.get(pid, 'cwSupply');
  const towers = site.coolingTowers.map((c, i) => {
    if (!c.online) return { ...c, state: 'offline', approach: null, supplyC: null, returnC: null, fans: `0/${c.cells}` };
    const a = i === 0 ? app : app * (0.85 + hrand(`${pid}${c.id}a`) * 0.25);
    const s = wb + a;
    return { ...c, state: a > 6.5 ? 'warning' : 'normal', approach: round(a, 1), supplyC: round(s, 1), returnC: round(s + 5 + hrand(`${pid}${c.id}r`) * 2, 1), fans: `${a > 5 ? c.cells : c.cells - 1}/${c.cells}` };
  });
  return { wetBulb: wb, ambient: ambient(), approach: round(app, 1), supplyC: round(sup, 1), coc: round(F.get(pid, 'cwCoc'), 1), pumpKw: Math.round(F.get(pid, 'cwPumpKw')), towers };
}

function emergency(pid) {
  const site = PLANT_SITE[pid];
  const ready = F.get(pid, 'dgReady');
  const pw = PW.power[pid];
  const failIdx = ready < 80 ? site.dgSets.length - 1 : -1;
  return {
    dg: site.dgSets.map((d, i) => ({
      ...d, state: i === failIdx ? 'failed test' : 'ready', fuelPct: round(F.get(pid, 'dgFuel') - i * 6, 0),
      lastTest: i === failIdx ? 'Today 06:10 · failed (cranking 18.9 V)' : `${1 + Math.floor(hrand(`${pid}${d.id}t`) * 6)} days ago · passed`,
      runHrs: Math.round(800 + hrand(`${pid}${d.id}h`) * 4000), autonomyH: round((F.get(pid, 'dgFuel') / 100) * 18, 1),
    })),
    readiness: round(ready, 0), upsMin: round(F.get(pid, 'upsMin'), 0), voltUnbal: round(F.get(pid, 'voltUnbal'), 2),
    pf: round(pw.pf, 3), thdV: round(pw.thdV, 1), mdPct: round(pw.projected, 1), gridKv: byId[pid].power.gridKv,
    ups: [{ id: 'UPS-CCR', kva: 60, serves: 'CCR, DCS servers, network' }, { id: 'UPS-LAB', kva: 40, serves: 'Lab instruments, RoboLab' }, { id: 'UPS-FIRE', kva: 10, serves: 'Fire panel, PA system' }],
  };
}

function water(pid) {
  const site = PLANT_SITE[pid];
  const p = byId[pid];
  const tpd = cementTph(p) * 24;
  const use = F.get(pid, 'waterUse');
  const pm = F.get(pid, 'stackPm');
  const stacks = site.stacks.map((s, i) => {
    const f3 = level('F3', pid);
    const bagStack = /bag filter/i.test(s.name) && /cement mill/i.test(s.name);
    const v = i === 0 ? pm : pm * (0.55 + hrand(`${pid}${s.id}pm`) * 0.35) + (bagStack ? f3 * 9 : 0) + wob(`${pid}${s.id}`, 0.6);
    const nox = s.nox ? F.get(pid, 'nox') : null;
    return { ...s, pm: round(v, 1), noxV: nox == null ? null : Math.round(nox), so2: s.nox ? Math.round(32 + hrand(`${pid}so2`) * 18) : null, status: v > s.pmLimit ? 'alarm' : v > s.pmLimit * 0.8 ? 'warning' : 'normal' };
  });
  return {
    specificM3t: round(use, 3), dailyM3: Math.round(use * tpd), reusePct: round(F.get(pid, 'reuse'), 1), stpBod: round(F.get(pid, 'stpBod'), 1),
    reservoirPct: round(62 + hrand(`${pid}res`) * 20, 0), zld: true, stacks,
    streams: [
      { id: 'STP', name: 'STP (township & admin)', capM3d: p.type === 'integrated' ? 600 : 150, loadPct: round(58 + hrand(`${pid}stp`) * 20, 0), bod: round(F.get(pid, 'stpBod'), 1), limit: 30 },
      { id: 'ETP', name: 'ETP / ZLD (process effluent)', capM3d: p.type === 'integrated' ? 400 : 120, loadPct: round(44 + hrand(`${pid}etp`) * 25, 0), bod: null, limit: null },
      { id: 'RWH', name: 'Rain-water harvesting & mine pit', capM3d: null, loadPct: null, bod: null, limit: null },
    ],
  };
}

function fire(pid) {
  const site = PLANT_SITE[pid];
  const dh = F.get(pid, 'detHealth');
  const total = site.fireZones.reduce((a, z) => a + z.detectors, 0);
  let faults = Math.max(0, Math.round(((100 - dh) / 100) * total));
  const f8 = level('F8', pid) > 0.15;
  const zones = site.fireZones.map((z) => {
    let fault = 0;
    if (f8 && z.id === 'FZ-COAL') { fault = Math.min(faults, 4); faults -= fault; }
    return { ...z, fault, alarm: 0 };
  });
  // Spread the remaining faults over the biggest zones, deterministically.
  [...zones].sort((a, b) => b.detectors - a.detectors).forEach((z) => { if (faults > 0) { z.fault += 1; faults -= 1; } });
  zones.forEach((z) => { z.status = z.fault >= 3 ? 'alarm' : z.fault > 0 ? 'warning' : 'normal'; z.healthy = z.detectors - z.fault; });
  const hp = F.get(pid, 'hydrantP');
  const imp = F.get(pid, 'impairments');
  const impairments = [{ id: 'IMP-112', what: 'Sprinkler valve SV-12 (stores) under maintenance', since: '2 days', fireWatch: true }];
  if (f8) impairments.push({ id: 'IMP-118', what: 'Coal-mill detector loop in fault (4 heads)', since: 'Today 05:30', fireWatch: SC.active.find((a) => a.key === 'F8' && a.plant === pid)?.applied.size > 0 },
    { id: 'IMP-119', what: 'Hydrant ring main below 7 bar — leaking valve HV-07', since: 'Today 06:05', fireWatch: false });
  const hw = F.get(pid, 'hotWork');
  const AREAS = ['Kiln inlet', 'Cooler', 'Coal mill', 'Raw mill', 'Cement mill', 'Packing', 'Workshop', 'Preheater', 'Bag filter'];
  return {
    hydrantBar: round(hp, 2), minBar: 7, jockeyStartsHr: Math.round(hp < 6 ? 15 : 2 + hrand(`${pid}jk`) * 2), detHealth: round(dh, 1), detectors: total,
    zones, impairments: impairments.slice(0, Math.max(1, imp)),
    pumps: [{ id: 'FP-E', name: 'Electric main fire pump', state: 'auto' }, { id: 'FP-D', name: 'Diesel fire pump', state: 'auto' }, { id: 'FP-J', name: 'Jockey pump', state: hp < 6 ? 'short-cycling' : 'auto' }],
    hotWork: Array.from({ length: hw }, (_, i) => ({ id: `HW-${2400 + i}`, area: AREAS[Math.floor(hrand(`${pid}hw${i}`) * AREAS.length)], until: `${String(17 + (i % 3)).padStart(2, '0')}:00`, gasTest: 'OK' })),
    drillDays: Math.round(10 + hrand(`${pid}drill`) * 60),
  };
}

/** Facility alarm list for the hub and the command centre. */
function alarms(pid) {
  const out = [];
  buildings(pid).forEach((b) => { if (b.status !== 'normal') out.push({ area: 'hvac', sev: b.status === 'alarm' ? 'critical' : 'warning', text: `${b.name} at ${b.temp} °C / ${b.rh}% RH (band ${b.band[0]}–${b.band[1]} °C)` }); b.ahus.filter((a) => a.state === 'tripped').forEach((a) => out.push({ area: 'hvac', sev: 'critical', text: `${a.id} tripped — ${b.name}` })); });
  const a = air(pid); if (a.headerBar < a.minBar) out.push({ area: 'air', sev: 'warning', text: `Air header ${a.headerBar} bar, below the ${a.minBar} bar minimum` });
  const c = cooling(pid); c.towers.filter((t) => t.state === 'warning').forEach((t) => out.push({ area: 'cooling', sev: 'warning', text: `${t.id} approach ${t.approach} °C (design 4–5 °C)` }));
  const e = emergency(pid); e.dg.filter((d) => d.state !== 'ready').forEach((d) => out.push({ area: 'power', sev: 'critical', text: `${d.id} ${d.state} — ${d.serves}` })); if (e.voltUnbal > 2) out.push({ area: 'power', sev: 'warning', text: `Voltage unbalance ${e.voltUnbal}% (limit 2%)` });
  water(pid).stacks.filter((s) => s.status !== 'normal').forEach((s) => out.push({ area: 'water', sev: s.status === 'alarm' ? 'critical' : 'warning', text: `${s.name} dust ${s.pm} mg/Nm³ (limit ${s.pmLimit})` }));
  const f = fire(pid); f.zones.filter((z) => z.fault).forEach((z) => out.push({ area: 'fire', sev: z.fault >= 3 ? 'critical' : 'warning', text: `${z.fault} detector${z.fault > 1 ? 's' : ''} in fault — ${z.name}` })); if (f.hydrantBar < f.minBar) out.push({ area: 'fire', sev: 'critical', text: `Hydrant ring main ${f.hydrantBar} bar (minimum ${f.minBar})` });
  const order = { critical: 0, warning: 1 };
  return out.sort((x, y) => order[x.sev] - order[y.sev]);
}

module.exports = { buildings, air, cooling, emergency, water, fire, alarms, ambient, level };
