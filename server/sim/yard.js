// Yard & logistics view: gates (ANPR), weighbridges, packers and bulk bays, the
// truck queue, inbound material cover and silo stock. Derived from the signal
// core so the KPI cards (queue, turnaround, detention, cover) match the tables.

const { byId } = require('../domain/plants');
const { PLANT_SITE } = require('../domain/site');
const F = require('./factory');
const SC = require('./scenarios');
const FLEET_VIEWS = require('../fleet/views');
const FLEET_SIM = require('../fleet/sim');
const { clamp, round, hrand, istHour } = require('./util');

const REG = { TG: 'TS', AP: 'AP', MP: 'MP', OD: 'OD' };
const level = (key, pid) => SC.active.find((a) => a.key === key && a.plant === pid)?.level || 0;
const plate = (pid, i, salt) => {
  const st = REG[byId[pid].state];
  const r = (k) => hrand(`${pid}|${salt}|${i}|${k}`);
  return `${st} ${String(10 + Math.floor(r('d') * 30)).padStart(2, '0')} ${'TUVWXY'[Math.floor(r('l') * 6)]}${'ABCDEFGH'[Math.floor(r('m') * 8)]} ${String(1000 + Math.floor(r('n') * 8999))}`;
};
// Daily dispatch shape: trucks load mostly 06:00–22:00.
const HOURLY = [0.6, 0.4, 0.3, 0.3, 0.4, 0.8, 1.2, 1.4, 1.5, 1.5, 1.4, 1.3, 1.3, 1.4, 1.4, 1.5, 1.5, 1.4, 1.2, 1.0, 0.9, 0.8, 0.7, 0.6];
const HSUM = HOURLY.reduce((a, b) => a + b, 0);

function view(pid) {
  const site = PLANT_SITE[pid].yard;
  const f6 = level('F6', pid) > 0.15;
  const f6Applied = SC.active.find((a) => a.key === 'F6' && a.plant === pid)?.applied.size || 0;
  const queue = F.get(pid, 'queue'); const tat = F.get(pid, 'tat'); const tpd = F.get(pid, 'dispatchT');
  const h = istHour();
  const avgLoad = 32; // t per truck (bag + bulk mix)
  const hourly = HOURLY.map((w, hh) => {
    const t = (tpd * w) / HSUM;
    return { h: `${String(hh).padStart(2, '0')}:00`, plan: Math.round(t), actual: hh <= h ? Math.round(t * (0.92 + hrand(`${pid}disp${hh}`) * 0.14) * (f6 && hh >= h - 2 ? 0.82 : 1)) : null, trucks: hh <= h ? Math.round((t * (0.95 + hrand(`${pid}tr${hh}`) * 0.1)) / avgLoad) : null };
  });
  const doneT = hourly.reduce((a, r) => a + (r.actual || 0), 0);
  const planT = hourly.slice(0, h + 1).reduce((a, r) => a + r.plan, 0);

  const weighbridges = site.weighbridges.map((w) => {
    const down = f6 && w.id === 'WB-3' && !f6Applied;
    const repurposed = f6 && w.id === 'WB-1' && f6Applied > 0;
    const util = w.gate === 'G1' ? 48 + hrand(`${pid}${w.id}`) * 15 : F.get(pid, 'wbUtil') + (hrand(`${pid}${w.id}`) - 0.5) * 6;
    return { ...w, state: down ? 'calibration' : 'online', role: repurposed ? 'Outbound gross (temporary)' : w.name.split('· ')[1], utilPct: down ? 0 : round(clamp(util, 0, 100), 0), lastCal: down ? 'In progress' : `${5 + Math.floor(hrand(`${pid}${w.id}cal`) * 80)} days ago` };
  });

  // The loading bays are the same physical bays the Fleet management page shows, so they read the fleet simulation's bay state
  // (same trucks, same tonnes loaded) instead of keeping a second, unrelated picture of them.
  const fleetBays = FLEET_VIEWS.loading(FLEET_SIM.world(), { plant: pid }).plants[0].bays;
  const bays = site.bays.map((b) => {
    const t = fleetBays.find((x) => x.id === b.id)?.trip || null;
    return { ...b, state: t ? 'loading' : 'idle', truck: t ? t.plate : null, fillPct: t ? Math.round(Math.min(1, t.loadedT / t.targetT) * 100) : 0, tph: t ? Math.round(t.ratePerHour) : 0 };
  });

  const qTrucks = Array.from({ length: Math.min(queue, 40) }, (_, i) => {
    const wait = Math.round((i + 1) * (tat / Math.max(6, queue)) * (0.6 + hrand(`${pid}qw${i}`) * 0.5));
    return { plate: plate(pid, i, 'q'), kind: hrand(`${pid}qk${i}`) < site.bagShare ? 'Bag' : 'Bulk', grade: byId[pid].grades[Math.floor(hrand(`${pid}qg${i}`) * byId[pid].grades.length)], waitMin: wait, overDetention: wait > 120, gateIn: wait > 15 };
  }).sort((a, b) => b.waitMin - a.waitMin);

  const coverMin = F.get(pid, 'coverMin');
  const materials = site.materials.map((m, i) => {
    const days = i === 1 || (site.materials.length === 3 && i === 0) ? coverMin : m.designDays * (0.75 + hrand(`${pid}${m.id}cov`) * 0.45);
    const stockT = Math.round(days * m.perDay);
    return { ...m, days: round(days, 1), stockT, inboundToday: Math.round(m.perDay * (0.8 + hrand(`${pid}${m.id}in`) * 0.4)), status: days < m.designDays * 0.4 ? 'critical' : days < m.designDays * 0.7 ? 'warning' : 'normal' };
  });
  const silos = site.silos.map((s) => {
    const pct = round(35 + hrand(`${pid}${s.id}${Math.floor(Date.now() / 900000)}`) * 50, 0);
    return { ...s, pct, stockT: Math.round((pct / 100) * s.capT) };
  });

  return {
    queue, tat: round(tat, 0), trucksIn: F.get(pid, 'trucksIn'), wbUtil: round(F.get(pid, 'wbUtil'), 0), detentionLakh: round(F.get(pid, 'detention'), 2),
    dispatchedT: doneT, planT, dispatchTpd: Math.round(tpd), bagShare: site.bagShare,
    gates: site.gates.map((g) => ({ ...g, inToday: Math.round((g.kind === 'outbound' ? doneT / avgLoad : materials.reduce((a, m) => a + m.inboundToday, 0) / 28) * 1.0), anprRead: round(97.5 + hrand(`${pid}${g.id}anpr`) * 2, 1), waiting: g.kind === 'outbound' ? queue : Math.round(2 + hrand(`${pid}${g.id}w`) * 4) })),
    weighbridges, bays, trucks: qTrucks, materials, silos, hourly,
    tatSplit: [
      { stage: 'Gate-in → tare', min: round(tat * 0.18, 0) }, { stage: 'Tare → packer', min: round(tat * (f6 ? 0.22 : 0.17), 0) },
      { stage: 'Loading', min: round(tat * 0.31, 0) }, { stage: 'Gross weighing', min: round(tat * (f6 ? 0.21 : 0.14), 0) }, { stage: 'Invoice → gate-out', min: round(tat * (f6 ? 0.08 : 0.2), 0) },
    ],
  };
}

module.exports = { view };
