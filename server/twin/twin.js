// Digital twin and plant command centre. The twin layout comes from the site
// model; each zone carries the KPIs that describe it, by overlay. A zone's
// colour in an overlay is the worst RAG band among those KPIs, and any open
// advisory routed to that zone marks it.

const { byId } = require('../domain/plants');
const { PLANT_SITE, ESTIMATED } = require('../domain/site');
const { byKpi } = require('../kpi/registry');
const I = require('../kpi/insight');
const ADV = require('../sim/advisory');
const SEC = require('../sim/security');
const FAC = require('../sim/facility');
const ASSETS = require('../sim/assets');
const { clamp } = require('../sim/util');
const AIT = require('./aiTwin');
const EQ = require('./equipment');
const TIME = require('./time');
const RCA = require('./rca');
const WHATIF = require('./whatif');
const YARD = require('./yard');
const EVENTS = require('./events');
const CN = require('../sim/connectivity');
const TRUST = require('../sim/trust');
const YARDSIM = require('../sim/yard');
const { passports } = require('./passport');
const RECORD = require('./record');
const { painView } = require('./painView');

const OVERLAYS = [
  { key: 'health', label: 'Health' }, { key: 'process', label: 'Process' }, { key: 'quality', label: 'Quality' },
  { key: 'energy', label: 'Energy' }, { key: 'utilities', label: 'Utilities' }, { key: 'security', label: 'Security' },
  { key: 'ai', label: 'AI forecast' },
];

// Zone → KPI ids per overlay. Ids that do not apply to a plant are dropped.
const ZONE_KPIS = {
  crusher: { process: ['o.util'], utilities: ['u.stackPm'] },
  clkyard: { process: ['y.cover'] },
  rawmill: { process: ['o.util'], quality: ['q.lsfSigma'], energy: ['e.clinkerPower'] },
  cfsilo: { quality: ['q.lsfSigma', 'q.hFactor'] },
  preheater: { process: ['p.falseAir'], energy: ['ef.phFan'], quality: ['q.c3s'] },
  kiln: { process: ['p.clinker', 'p.shell', 'p.redRiver'], quality: ['q.fcaoInSpec'], energy: ['e.shc', 'e.tsr'] },
  cooler: { process: ['p.coolerEff'], energy: ['e.whrs'] },
  coalmill: { process: ['p.coalCo'], utilities: ['s.detHealth', 's.impairments'] },
  clksilo: { process: ['y.cover'], quality: ['q.clinkerFactor'] },
  cementmill: { process: ['o.output'], quality: ['q.bis28', 'q.gypsumDehyd'], energy: ['e.grindPower'], utilities: ['b.mccTemp'] },
  cementsilo: { quality: ['q.p28Risk', 'q.offSpec'] },
  packing: { process: ['y.dispatch'], utilities: ['u.airP'] },
  substation: { energy: ['pw.md', 'pw.pf', 'pw.thd'], utilities: ['u.voltUnbal', 'u.dgReady'] },
  utility: { utilities: ['u.airP', 'u.airLeak', 'u.ctApproach', 'u.cwSupply'], energy: ['u.airSpec'] },
  energy: { energy: ['e.green', 'ds.solarPr', 'ds.cppHeatRate'] },
  ccr: { utilities: ['b.labTemp', 'b.labRh', 'b.ccrTemp'], quality: ['l.crmDrift', 'l.tat'], process: ['d.completeness'] },
  admin: { utilities: ['b.zonesInBand', 'b.hvacKw'] },
  water: { utilities: ['u.reuse', 'u.stpBod', 'u.stackPm', 'u.nox'] },
  gate: { process: ['y.queue', 'y.tat', 'y.wbUtil'], security: ['x.intrusions'] },
  firestation: { utilities: ['s.hydrantP', 's.impairments'] },
};
// Twin zone → camera zone ids (security overlay).
const ZONE_CAMS = { gate: ['GATE', 'WB'], packing: ['PKG'], coalmill: ['COAL'], kiln: ['KLN'], crusher: ['MINE'], substation: ['SUB'], clkyard: ['SLAG'], admin: ['STR'], water: ['PER'] };

// Advisory → twin zones where it physically happens (first zone that exists at the plant wins its marker).
const ADV_ZONES = {
  S1: ['kiln', 'ccr'], S2: ['cfsilo'], S3: ['preheater'], S4: ['cooler'], S5: ['cementmill'], S6: ['cementmill', 'clkyard'], S7: ['ccr'],
  E1: ['substation', 'cementmill'], F1: ['ccr'], F2: ['cementmill'], F3: ['utility', 'packing'], F4: ['utility'], F5: ['substation'],
  F6: ['gate'], F7: ['gate', 'admin'], F8: ['coalmill', 'firestation'],
  PM: ['kiln', 'rawmill', 'cementmill', 'preheater', 'cooler', 'utility'], // the advisory carries its own zone
  PF: ['substation'], TOD: ['cementmill'], GIVE: ['cementsilo'], PR: ['energy'], WAN: ['ccr'], DLQ: ['ccr'],
};

const RANK = { normal: 0, warning: 1, critical: 2 };
const worst = (rags) => rags.reduce((w, r) => (RANK[r] > RANK[w] ? r : w), 'normal');

function applies(id, pid) {
  const def = byKpi[id];
  if (!def) return false;
  if (def.plants && !def.plants.includes(pid)) return false;
  if (def.scope === 'integrated' && byId[pid].type !== 'integrated') return false;
  return true;
}

// AI forecast overlay: where the zone is heading in the next 2 hours. An open
// advisory with a predicted consequence escalates the zone; otherwise the
// models see no escalation and the zone holds its current band.
function forecast(now, zAdv) {
  const top = zAdv.slice().sort((a, b) => RANK[a.severity === 'critical' || a.severity === 'high' ? 'critical' : 'warning'] - RANK[b.severity === 'critical' || b.severity === 'high' ? 'critical' : 'warning']).pop();
  if (top) {
    const inf = (top.evidence || []).find((e) => e.kind === 'INFERENCE');
    const rag = top.severity === 'critical' || top.severity === 'high' ? 'critical' : 'warning';
    return { rag, kpis: [{ id: 'ai.next', label: 'Next 2 h', value: inf ? inf.text : (top.short || top.title), unit: '', rag }, { id: 'ai.conf', label: 'Model confidence', value: `${top.confidence}%`, unit: '', rag: 'normal' }] };
  }
  return { rag: now === 'critical' ? 'warning' : 'normal', kpis: [{ id: 'ai.next', label: 'Next 2 h', value: now === 'normal' ? 'No escalation predicted' : 'Holding — no further escalation predicted', unit: '', rag: 'normal' }] };
}

function core(pid) {
  const site = PLANT_SITE[pid];
  const adv = ADV.list().filter((a) => a.plant === pid && a.status === 'open');
  const sec = SEC.view(pid);
  const cache = {};
  const card = (id) => (cache[id] = cache[id] || I.card(id, { plant: pid }));
  const zones = site.twin.map((z) => {
    const map = ZONE_KPIS[z.id] || {};
    const overlays = {};
    for (const o of OVERLAYS.filter((x) => !['health', 'security', 'ai'].includes(x.key))) {
      const ks = (map[o.key] || []).filter((id) => applies(id, pid)).map(card);
      overlays[o.key] = ks.length ? { rag: worst(ks.map((k) => k.rag || 'normal')), kpis: ks.map((k) => ({ id: k.id, label: k.label, value: k.value, unit: k.unit, rag: k.rag })) } : null;
    }
    const camZones = ZONE_CAMS[z.id] || [];
    const cams = sec.cameras.filter((c) => camZones.includes(c.zoneId));
    const evs = sec.events.filter((e) => cams.some((c) => c.id === e.cam) && e.state === 'open');
    const intr = map.security ? map.security.filter((id) => applies(id, pid)).map(card) : [];
    overlays.security = cams.length || intr.length ? {
      rag: cams.some((c) => c.state === 'offline') || intr.some((k) => k.rag !== 'normal') ? (evs.some((e) => e.ruleKey === 'intrusion') || intr.some((k) => k.rag === 'critical') ? 'critical' : 'warning') : evs.length ? 'warning' : 'normal',
      kpis: [{ id: 'x.camOnline', label: 'Cameras online', value: `${cams.filter((c) => c.state !== 'offline').length}/${cams.length}`, unit: '', rag: cams.some((c) => c.state === 'offline') ? 'warning' : 'normal' }, { id: 'x.aiEvents', label: 'Open edge-AI events', value: String(evs.length), unit: '', rag: evs.length ? 'warning' : 'normal' }, ...intr.map((k) => ({ id: k.id, label: k.label, value: k.value, unit: k.unit, rag: k.rag }))],
    } : null;
    const zAdv = adv.filter((a) => (ADV_ZONES[a.key] || []).includes(z.id) && (!a.zone || a.zone === z.id));
    const all = Object.values(overlays).filter(Boolean);
    overlays.health = { rag: worst([...all.map((o) => o.rag), ...zAdv.map((a) => (a.severity === 'critical' ? 'critical' : 'warning'))]), kpis: all.flatMap((o) => o.kpis).slice(0, 4) };
    // AI models running in this zone, with their live output; predictive-maintenance assets ride along.
    const ai = (AIT.AI_MODELS[z.id] || []).map((m) => {
      const k = m.kpi && applies(m.kpi, pid) ? card(m.kpi) : null;
      return { name: m.name, type: m.type, what: m.what, output: k ? `${k.label}: ${k.value}${k.unit ? ` ${k.unit}` : ''}` : (m.out || 'Monitoring'), rag: k?.rag || 'normal', alert: zAdv.length > 0 };
    });
    overlays.ai = forecast(overlays.health.rag, zAdv);
    return { ...z, assets: ASSETS.forZone(pid, z.id), overlays, ai, advisories: zAdv.map((a) => ({ id: a.id, title: a.short || a.title, severity: a.severity, impactLakh: a.impactLakh || 0 })) };
  });
  const int = byId[pid].type === 'integrated';
  const ids = new Set(zones.map((z) => z.id));
  const clinkerDays = clamp(Number(I.card('y.cover', { plant: pid })?.raw) || 3, 0.5, 30);
  // A belt turns amber/red only where an open AI advisory sits on the zone it feeds — the flow shows where the material story is at risk.
  const advRag = Object.fromEntries(zones.map((z) => [z.id, z.advisories.length ? (z.advisories.some((a) => a.severity === 'critical') ? 'critical' : 'warning') : 'normal']));
  const flow = (int ? AIT.FLOW_INT : AIT.FLOW_GU).filter(([a, b]) => ids.has(a) && ids.has(b))
    .map(([from, to, material]) => ({ from, to, material, state: advRag[to], lagMin: RCA.lagMin(from, to, clinkerDays) }));
  const stages = (int ? AIT.STAGES_INT : AIT.STAGES_GU).filter((s) => ids.has(s.zone));
  const models = zones.reduce((n, z) => n + z.ai.length, 0);
  const types = zones.flatMap((z) => z.ai.map((m) => m.type)).reduce((a, t) => ({ ...a, [t]: (a[t] || 0) + 1 }), {});
  const impact = adv.reduce((a, x) => a + (x.impactLakh || 0), 0);
  const p = byId[pid];
  const story = int
    ? `Integrated plant · ${p.kilns.length} kiln${p.kilns.length > 1 ? 's' : ''} (${p.kilns.reduce((a, k) => a + k.tpd, 0).toLocaleString('en-IN')} TPD clinker) · ${p.cementMtpa} MTPA cement · ${p.grades.join(', ')}`
    : `Grinding unit · ${p.cementMtpa} MTPA · clinker from Sagar's integrated plants + slag / fly ash → ${p.grades.join(', ')}`;
  return {
    plant: pid, plantName: p.name, type: p.type, story, overlays: OVERLAYS, zones, flow, stages,
    aiSummary: { models, types, open: adv.length, critical: adv.filter((a) => a.severity === 'critical' || a.severity === 'high').length, impactLakhMonth: Math.round(impact * 10) / 10 },
    yard: YARD.forTwin(pid),
    note: ESTIMATED,
    ...detail(pid, zones, adv),
  };
}

/* ── What costs money here, and what the models see (painView.js). The sister
   plants are read once a minute at most. A fault in these rules must never take
   the twin down, so the page then simply shows no pain list. ───────────── */
let fleet = { at: 0, list: [], gov: {} };
function sisters() {
  if (Date.now() - fleet.at > 60000) fleet = { at: Date.now(), list: Object.keys(byId).map(core), gov: Object.fromEntries(TRUST.models().filter((m) => m.source === 'twin').map((m) => [m.name, { version: m.version, trained: m.lastRetrain, drift: m.drift }])) };
  return fleet;
}
const painMemo = {};
function pain(pid, d) {
  const key = d.incidents.map((i) => `${i.id}${i.actions.filter((a) => a.applied).length}`).join('|'); const hit = painMemo[pid];
  if (hit && hit.key === key && Date.now() - hit.at < 15000) return hit.out;
  let out = null;
  try {
    const f = sisters();
    out = painView(d, f.list.map((x) => (x.plant === pid ? d : x)), { gov: f.gov, record: RECORD.of(pid), links: CN.conn.list.filter((c) => c.plant === pid), detentionLakh: YARDSIM.view(pid).detentionLakh });
  } catch (err) { console.error('Pain view failed', err); }
  painMemo[pid] = { key, at: Date.now(), out };
  return out;
}
/** The twin response of one plant. pain is worked out only when somebody reads it: the assistant and the self-test do not. */
function view(pid) { const d = core(pid); return { ...d, get pain() { return pain(pid, d); }, get passport() { try { return passports(pid); } catch (err) { console.error('Passport failed', err); return []; } } }; }

/* ── Detail for the twin page: equipment tree, time machine, causal chains and
   the what-if starting point. Rebuilt at most every 4 s per plant, because the
   command page and S!a read view() too. ────────────────────────────────── */
const memo = {};
function detail(pid, zones, adv) {
  const key = adv.map((a) => `${a.id}${a.actions?.filter((x) => x.applied).length || 0}`).join('|');
  const hit = memo[pid];
  if (hit && hit.key === key && Date.now() - hit.at < 4000) return hit.out;
  const zoneIds = zones.map((z) => z.id);
  const equipment = EQ.list(pid);
  const zoneKpis = Object.fromEntries(zones.map((z) => [z.id, Object.fromEntries(Object.entries(ZONE_KPIS[z.id] || {}).map(([o, l]) => [o, l.filter((id) => applies(id, pid))]))]));
  const kpiIds = [...new Set([...Object.values(zoneKpis).flatMap((o) => Object.values(o).flat()), ...HEADLINE.filter((id) => applies(id, pid)), ...equipment.flatMap((e) => e.comps.flatMap((c) => c.signals.map((s) => s.kpi).filter(Boolean)))])];
  const out = {
    equipment, paths: EQ.PATHS, zoneKpis, time: TIME.build(pid, kpiIds), kpiMeta: TIME.meta(kpiIds), headline: HEADLINE.filter((id) => applies(id, pid)), whatif: WHATIF.baseline(pid), events: EVENTS.build(pid, adv, zoneIds),
    incidents: adv.map((a) => {
      const zs = (ADV_ZONES[a.key] || []).filter((z) => zoneIds.includes(z) && (!a.zone || a.zone === z));
      return {
        id: a.id, key: a.key, title: a.short || a.title, full: a.title, severity: a.severity, confidence: a.confidence, engine: a.engine, cause: a.cause || null, line: a.line || null, assetId: a.assetId || null,
        impactLakh: a.impactLakh || 0, route: a.route, since: a.createdAt, zones: zs, evidence: a.evidence || [], actions: (a.actions || []).map((x) => ({ id: x.id, role: x.role, text: x.text, applied: !!x.applied })),
        chain: RCA.chainFor(a, zoneIds, ASSETS.byAssetId(a.assetId)),
      };
    }),
  };
  memo[pid] = { key, at: Date.now(), out };
  return out;
}
/** KPIs always on the twin's headline strip. */
const HEADLINE = ['p.clinker', 'o.output', 'e.shc', 'e.sec', 'q.fcaoInSpec', 'q.p28Risk', 'e.tsr', 'e.co2', 'm.assetHealth'];

/** Command-centre domain tiles: one headline per domain with its worst band. */
const DOMAINS = [
  { key: 'production', label: 'Production', route: '/', kpis: ['o.output', 'o.util', 'p.clinker'] },
  { key: 'quality', label: 'Quality', route: '/quality', kpis: ['q.bis28', 'q.fcaoInSpec', 'q.p28Risk'] },
  { key: 'energy', label: 'Energy & power', route: '/energy', kpis: ['e.sec', 'pw.md', 'e.green'] },
  { key: 'facility', label: 'Buildings & HVAC', route: '/utilities/hvac', kpis: ['b.zonesInBand', 'b.labTemp', 'b.mccTemp'] },
  { key: 'utilities', label: 'Utilities', route: '/utilities', kpis: ['u.airP', 'u.ctApproach', 'u.dgReady'] },
  { key: 'safety', label: 'Fire & safety', route: '/utilities/fire', kpis: ['s.hydrantP', 's.detHealth', 's.impairments'] },
  { key: 'yard', label: 'Yard & logistics', route: '/yard', kpis: ['y.queue', 'y.tat', 'y.cover'] },
  { key: 'security', label: 'Security', route: '/security', kpis: ['x.camOnline', 'x.intrusions', 'x.ppe'] },
  { key: 'data', label: 'Data & connectivity', route: '/connectivity', kpis: ['d.completeness', 'd.freshness'] },
];
const ADV_DOMAIN = { quality: 'quality', process: 'production', energy: 'energy', data: 'data', facility: 'facility', utilities: 'utilities', safety: 'safety', yard: 'yard', security: 'security' };

function command(pid) {
  const adv = ADV.list().filter((a) => a.plant === pid && a.status === 'open');
  const domains = DOMAINS.map((d) => {
    const ks = d.kpis.filter((id) => applies(id, pid)).map((id) => I.card(id, { plant: pid }));
    const da = adv.filter((a) => ADV_DOMAIN[a.domain] === d.key);
    const rag = worst([...ks.map((k) => k.rag || 'normal'), ...da.map((a) => (a.severity === 'critical' ? 'critical' : a.severity === 'high' ? 'warning' : 'normal'))]);
    return { ...d, rag, cards: ks, advisories: da.length, top: da[0] ? (da[0].short || da[0].title) : null };
  });
  return { domains, alarms: FAC.alarms(pid).slice(0, 8), advisories: adv.slice(0, 6) };
}

/** The twin zone an advisory key is pinned to at a plant (first zone of its list that the plant has). */
const zoneFor = (key, pid) => (ADV_ZONES[key] || []).find((z) => PLANT_SITE[pid].twin.some((t) => t.id === z)) || null;

module.exports = { view, command, zoneFor, OVERLAYS, DOMAINS };
