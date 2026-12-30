// Starting point of the twin's what-if: the plant exactly as it is running now.
//
// The physics runs in the browser (client/src/twin/model/whatif.js) so sliders
// respond at once. It moves every result as a change from these values, so with
// no lever touched the what-if equals the live twin. Constants the rest of the
// product already uses (strength sensitivities, contribution per tonne, clinker
// value, forecaster error) come from the same modules or carry the same value.

const { byId, PLANTS } = require('../domain/plants');
const { BIS, SAFETY_MPA, GRADE_BASE } = require('../domain/bis');
const { rateAt } = require('../domain/tariffs');
const PR = require('../sim/process');
const PW = require('../sim/power');
const LAB = require('../sim/lab');
const YARD = require('../sim/yard');
const ASSETS = require('../sim/assets');
const I = require('../kpi/insight');
const { mean, round } = require('../sim/util');

/* 28-day MPa lost per 1 point of SCM, as in routes/quality.js what-if. */
const SCM_MPA = { PPC: 0.32, PSC: 0.22, CC: 0.22, 'OPC 53': 0.45, 'OPC 43': 0.45 };
const SCM_CAP = { PPC: 35, PSC: 70, CC: 65, 'OPC 53': 5, 'OPC 43': 5 };

/** Live and usual 28-day strength for each grade the plant makes. `usual` is the forecast of the last two weeks before today's batch. */
function strengths(pid) {
  const p = byId[pid];
  return p.grades.map((grade) => {
    const mine = LAB.lab.batches.filter((b) => b.plant === pid && b.grade === grade && b.day < 15).map(LAB.batchView);
    const avg = (l, f, d) => (l.length ? mean(l.map((b) => b[f])) : d);
    const today = mine.filter((b) => b.day === 0); const before = mine.filter((b) => b.day > 0);
    const usual = avg(before, 'p28', GRADE_BASE[grade].s28);
    return {
      grade, standard: BIS[grade].standard, bisMin: BIS[grade].s28, bisMax: BIS[grade].s28max, target: BIS[grade].s28 + SAFETY_MPA,
      s28: round(avg(today, 'p28', usual), 1), usual: round(usual, 1), blaine: Math.round(avg(mine, 'blaine', GRADE_BASE[grade].blaine)), blaineMin: BIS[grade].blaineMin,
      clinker: GRADE_BASE[grade].clinker, scm: GRADE_BASE[grade].scm, scmCap: SCM_CAP[grade], scmMpa: SCM_MPA[grade], share: round(1 / p.grades.length, 3),
    };
  });
}

const card = (pid) => (id) => { const c = I.card(id, { plant: pid }); return c && c.raw != null ? Number(c.raw) : null; };
const mainLine = (pid) => (byId[pid].type === 'integrated' ? [...PR.state[pid].lines].sort((a, b) => b.tpd - a.tpd)[0] : null);
/** The readings that jump about from one moment to the next. */
function quick(pid) {
  const ps = PR.state[pid]; const L = mainLine(pid); const k = card(pid); const t = (code) => (L ? L.tags.find((x) => x.code === code)?.v ?? null : null);
  return {
    cementTpd: Math.round(ps.cementTph * 24), clinkerTpd: L ? Math.round(ps.lines.reduce((s, x) => s + x.clinkerTpd, 0)) : 0, shc: k('e.shc'), sec: k('e.sec'), grind: k('e.grindPower'), clkPower: k('e.clinkerPower'),
    fcao: L ? L.fs.est[L.fs.est.length - 1].v : null, bzt: t('BZT'), o2: t('KI_O2'), feed: t('KLN_FEED'), sat: t('CLR_SAT_C'), draft: t('PH_C5_DRFT'), shell: L ? L.cams.shell.v : null, falseAir: k('p.falseAir'), cooler: k('p.coolerEff'), c3s: k('q.c3s'), nox: k('u.nox'), dust: k('u.stackPm'), whrs: k('e.whrs'), md: k('pw.md'),
  };
}
// A plan for a week must not turn on one reading of five seconds, so the plans mode starts from the mean of the last quarter of an hour.
const EVERY = 15000; const KEEP = 60; const kept = {};
function note() { for (const { id } of PLANTS) { if (!PR.state[id]) continue; const l = (kept[id] = kept[id] || []); l.push({ at: Date.now(), v: quick(id) }); if (l.length > KEEP) l.shift(); } }
setInterval(() => { try { note(); } catch { /* the plant is not up yet */ } }, EVERY).unref();
function steady(pid) {
  if (!kept[pid]) note(); const l = kept[pid]; const v = {};
  for (const id of Object.keys(l[0].v)) { const a = l.map((q) => q.v[id]).filter((x) => x != null); v[id] = a.length ? mean(a) : null; }
  const L = mainLine(pid); if (L) v.fcao = round(mean(L.fs.est.slice(-15).map((q) => q.v)), 2); // the soft sensor keeps a point a minute of its own
  v.cementTpd = Math.round(v.cementTpd); v.clinkerTpd = Math.round(v.clinkerTpd); return { minutes: Math.max(1, Math.round((Date.now() - l[0].at) / 60000)), v };
}

function baseline(pid) {
  const p = byId[pid]; const ps = PR.state[pid]; const st = PW.power[pid];
  const k = card(pid); const q = quick(pid);
  const Y = YARD.view(pid);
  const L = mainLine(pid);
  const month = new Date().getMonth() + 1;
  const curve = Array.from({ length: 24 }, (_, h) => rateAt(p.state, p.power.gridKv, h, month));
  const rates = curve.map((c) => c.rate);
  const cem = Y.silos.slice(1);
  return {
    type: p.type, line: L ? L.id : null, lineName: L ? L.name : null, lineShare: L ? L.clinkerTpd / ps.lines.reduce((s, x) => s + x.clinkerTpd, 0) : 0,
    ...q, cementCapTpd: Math.round((p.cementMtpa * 1e6) / 330), kilnCapTpd: p.kilns ? p.kilns.reduce((s, x) => s + x.tpd, 0) : 0,
    tsr: k('e.tsr'), co2: k('e.co2'), cf: k('q.clinkerFactor'), pfCost: k('e.pfCostT'), power: k('e.powerCost'),
    redRiver: k('p.redRiver'), cmdKva: p.power.cmdKva, pf: st.pf, loadMw: round(st.loadMw, 2), gridMw: round(st.supply.Grid, 2), millMw: round((ps.cementTph * (q.grind || 28)) / 1000, 2),
    whrsMw: round(st.supply.WHRS, 2), slagMoist: ps.gu ? ps.gu[0].v : null, slagGlass: ps.gu ? ps.gu[1].v : null,
    strengths: strengths(pid),
    tariff: { state: p.state, rates, slots: curve.map((c) => c.slot), peak: Math.max(...rates), cheap: Math.min(...rates) },
    silo: { cementT: cem.reduce((s, x) => s + x.stockT, 0), cementCapT: cem.reduce((s, x) => s + x.capT, 0), clinkerT: Y.silos[0].stockT, clinkerCapT: Y.silos[0].capT, cover: k('y.cover') },
    todSavingsLakhDay: k('ds.savings'),
    mills: ps.mills.map((m) => ({ id: m.id, name: m.name, kind: m.kind })),
    assets: ASSETS.list(pid).map((a) => ({ id: a.id, name: a.name, zone: a.zone, health: a.health, days: a.daysToFailure, low: a.daysLow, high: a.daysHigh, beyond: a.beyondYear, unplanned: a.unplannedLakh, planned: a.plannedLakh })),
    money: { contribPerT: ASSETS.CONTRIB_RS_PER_T, clinkerPerT: 1800, fuelPerMcal: 1.75, afrShare: 0.7 },
    steady: steady(pid),
  };
}

module.exports = { baseline };
