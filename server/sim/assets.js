// Predictive maintenance: the critical rotating assets of each plant, with
// vibration trend, bearing temperature, health, risk band and an estimated
// time to likely failure.
//
// It agrees with the existing Asset health index (KPI m.assetHealth): that
// index is the live signal sim/factory.js already ticks, and each asset's
// health is the index plus a deterministic, zero-mean offset — so the mean of
// the asset list always equals the index. Nothing here changes the KPI.
//
// Everything is simulated, seeded with hrand() so a fresh boot gives the same
// assets. Breakdown costs are demo assumptions (constants below), labelled
// "estimated" wherever they are shown.

const { PLANTS, byId } = require('../domain/plants');
const FX = require('./factory');
const { hrand, round } = require('./util');

const FAIL_HEALTH = 50; // health at which the asset is assumed to fail
const CAP_DAYS = 365;
const CONTRIB_RS_PER_T = 1200; // demo assumption: contribution lost per tonne of cement not made
const PLANNED_LOSS_SHARE = 0.3; // a planned stop in a scheduled window loses only part of the output

// Asset families. unH/plH: hours down for an unplanned breakdown vs a planned stop; lostShare: share of cement
// output lost while it is down (silos and a second mill soften it); repairUn/repairPl: ₹ lakh of repair cost
// (the unplanned one includes secondary damage and emergency freight).
const TYPES = {
  kilnDrive: { label: 'Kiln main drive', zone: 'kiln', unH: 96, plH: 24, lostShare: 0.9, repairUn: 60, repairPl: 18, vibLimit: 4.5 },
  vrmGearbox: { label: 'Raw mill (VRM) gearbox', zone: 'rawmill', unH: 72, plH: 20, lostShare: 0.5, repairUn: 85, repairPl: 30, vibLimit: 4.5 },
  cmDrive: { label: 'Main drive', zone: 'cementmill', unH: 48, plH: 16, lostShare: 0.5, repairUn: 45, repairPl: 16, vibLimit: 4.5 },
  idFan: { label: 'ID fan', zone: 'preheater', unH: 40, plH: 12, lostShare: 0.9, repairUn: 28, repairPl: 9, vibLimit: 7.1 },
  coolerFans: { label: 'Cooler fans', zone: 'cooler', unH: 18, plH: 8, lostShare: 0.4, repairUn: 12, repairPl: 4, vibLimit: 7.1 },
  millFan: { label: 'Mill vent fan', zone: 'cementmill', unH: 24, plH: 8, lostShare: 0.4, repairUn: 14, repairPl: 5, vibLimit: 7.1 },
  compressors: { label: 'Air compressors', zone: 'utility', unH: 8, plH: 4, lostShare: 0.15, repairUn: 9, repairPl: 3, vibLimit: 7.1 },
};
const ZONE_NAME = { kiln: 'Rotary kiln', rawmill: 'Raw mill (VRM)', cementmill: 'Cement mills', preheater: 'Preheater tower', cooler: 'Clinker cooler', utility: 'Utility block' };
const RISK_TONE = { low: 'success', medium: 'info', high: 'warning', critical: 'danger' };

const planned = {}; // asset id → true once a planned stop has been booked (applying the PM advisory)

/** The asset roster for a plant, in a fixed order. */
function roster(p) {
  const out = [];
  if (p.type === 'integrated') {
    for (const k of p.kilns) out.push({ key: `kd-${k.id}`, type: 'kilnDrive', name: `${k.name} main drive` });
    out.push({ key: 'vrm', type: 'vrmGearbox', name: TYPES.vrmGearbox.label });
    out.push({ key: 'idf', type: 'idFan', name: p.kilns.length > 1 ? 'ID fan (Kiln 2 line)' : TYPES.idFan.label });
    out.push({ key: 'clf', type: 'coolerFans', name: TYPES.coolerFans.label });
  }
  for (const m of p.mills) out.push({ key: `cm-${m.id}`, type: 'cmDrive', name: `${m.name} main drive` });
  if (p.type !== 'integrated') out.push({ key: 'mvf', type: 'millFan', name: TYPES.millFan.label });
  out.push({ key: 'cmp', type: 'compressors', name: TYPES.compressors.label });
  return out;
}

/**
 * Seeded story per plant: some plants carry one fast-degrading asset (days to failure in the low teens or
 * below) and one slower "watch" asset, so the demo has something real to show. Others are simply healthy.
 */
function story(p, items) {
  const n = items.length;
  const hot = p.id === 'MTP'; // demo story: one fast-degrading machine at the flagship plant, the rest healthy or slowly wearing
  const big = items.map((a, i) => i).filter((i) => items[i].type !== 'compressors'); // the story asset is a big rotating machine
  const hotIdx = big[Math.floor(hrand(`${p.id}|pm-hot`) * big.length)];
  const watchIdx = (hotIdx + 1 + Math.floor(hrand(`${p.id}|pm-watch`) * (n - 1))) % n;
  return { hot, hotIdx, watchIdx };
}

function build(p) {
  const items = roster(p);
  const n = items.length;
  const idx = Number(FX.get(p.id, 'assetHealth'));
  const st = story(p, items);
  // Zero-mean offsets so the mean health equals the index; scaled so nothing exceeds 99.5.
  let d = items.map((a, i) => (st.hot && i === st.hotIdx ? -11 : i === st.watchIdx ? -5 : (hrand(`${p.id}|${a.key}|off`) - 0.5) * 6));
  const mu = d.reduce((s, x) => s + x, 0) / n;
  d = d.map((x) => x - mu);
  const top = Math.max(...d);
  const scale = top > 0 ? Math.min(1, (99.5 - idx) / top) : 1;
  const tph = (p.cementMtpa * 1e6 * p.util) / 8760;
  return items.map((a, i) => {
    const t = TYPES[a.type];
    const health = idx + d[i] * scale;
    const isHot = st.hot && i === st.hotIdx;
    const isWatch = i === st.watchIdx;
    // Health lost per day: slow for most assets. The story assets are fixed at a target time to failure (so the
    // estimate does not wobble with the live index): ~8–11 days for the hot one, ~4–7 weeks for the watch one.
    const target = isHot ? 8 + hrand(`${p.id}|${a.key}|rate`) * 3 : isWatch ? 32 + hrand(`${p.id}|${a.key}|rate`) * 20 : null;
    const rate = target ? (health - FAIL_HEALTH) / target : 0.04 + hrand(`${p.id}|${a.key}|rate`) * 0.1;
    const est = (health - FAIL_HEALTH) / rate;
    const beyond = est > CAP_DAYS;
    const days = beyond ? CAP_DAYS : Math.max(1, Math.round(est));
    const lo = beyond ? CAP_DAYS : Math.max(1, Math.round(est * 0.7));
    const hi = beyond ? CAP_DAYS : Math.max(days, Math.round(est * 1.35));
    const vibNow = 1.1 + (100 - health) * 0.11 + rate * 0.55;
    const slope = 0.11 * rate * 0.6;
    const vib = Array.from({ length: 14 }, (_, k) => (k === 13 ? vibNow : Math.max(0.6, vibNow - slope * (13 - k)) + (hrand(`${p.id}|${a.key}|vt|${k}`) - 0.5) * 0.1));
    const bearing = 58 + (100 - health) * 0.9 + rate * 3 + (hrand(`${p.id}|${a.key}|bt`) - 0.5) * 2;
    const lostT = tph * t.lostShare;
    const unplanned = (t.unH * lostT * CONTRIB_RS_PER_T) / 1e5 + t.repairUn;
    const plannedCost = (t.plH * lostT * CONTRIB_RS_PER_T * PLANNED_LOSS_SHARE) / 1e5 + t.repairPl;
    const risk = days < 14 ? 'critical' : days < 45 ? 'high' : days < 120 || health < 85 ? 'medium' : 'low';
    return {
      id: `${p.id}-${a.key}`, plant: p.id, plantName: p.name, name: a.name, family: t.label, zone: t.zone, zoneName: ZONE_NAME[t.zone],
      health: round(health, 1), risk, riskTone: RISK_TONE[risk], vibMmS: round(vibNow, 2), vibLimit: t.vibLimit, vibTrend: vib.map((v) => round(v, 2)),
      bearingC: round(bearing, 1), bearingLimit: 85, daysToFailure: days, daysLow: lo, daysHigh: hi, beyondYear: beyond, healthLossPerDay: round(rate, 2),
      unplannedLakh: round(unplanned, 1), plannedLakh: round(plannedCost, 1), avoidedLakh: round(unplanned - plannedCost, 1), plannedStop: !!planned[`${p.id}-${a.key}`],
    };
  });
}

const ORDER = { critical: 0, high: 1, medium: 2, low: 3 };
const byRisk = (x, y) => ORDER[x.risk] - ORDER[y.risk] || x.daysToFailure - y.daysToFailure || x.health - y.health;

/** All assets of a plant, riskiest first. */
const list = (pid) => build(byId[pid]).sort(byRisk);
const top = (pid, n = 5) => list(pid).slice(0, n);
const forZone = (pid, zone) => list(pid).filter((a) => a.zone === zone);
/** Mean asset health — equals the m.assetHealth index by construction. */
const index = (pid) => { const a = build(byId[pid]); return a.reduce((s, x) => s + x.health, 0) / a.length; };
/** The single asset fleet-wide that is under 14 days to likely failure and has no planned stop yet. */
function urgent() {
  const all = PLANTS.flatMap((p) => build(p)).filter((a) => a.daysToFailure < 14 && !a.plannedStop);
  return all.sort((x, y) => x.daysToFailure - y.daysToFailure || x.health - y.health)[0] || null;
}
const schedule = (id) => { planned[id] = true; };
const reset = () => { for (const k of Object.keys(planned)) delete planned[k]; };
const byAssetId = (id) => PLANTS.flatMap((p) => build(p)).find((a) => a.id === id) || null;

module.exports = { list, top, forZone, index, urgent, schedule, reset, byAssetId, ZONE_NAME, CONTRIB_RS_PER_T };
