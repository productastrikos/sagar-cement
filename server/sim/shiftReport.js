// AI shift report: a handover for the current shift, built only from the live
// snapshot — open advisories, applied actions with impact, alarms, MD / ToD
// status and data health. The sections are always built here, from data. The
// only thing a language model may add is the wording of the summary paragraph
// (routes/sia.js); with no key, or if the model fails, a templated summary with
// the same facts is used, so the report always works.

const { PLANTS, byId } = require('../domain/plants');
const ADV = require('./advisory');
const PW = require('./power');
const CN = require('./connectivity');
const FAC = require('./facility');
const { istHour, round, HOUR } = require('./util');

const SHIFT_MS = 8 * HOUR;
const IST_OFFSET = 5.5 * HOUR;
const shiftOf = (h) => (h >= 6 && h < 14 ? { name: 'Shift A', window: '06:00–14:00' } : h >= 14 && h < 22 ? { name: 'Shift B', window: '14:00–22:00' } : { name: 'Shift C', window: '22:00–06:00' });
const istDate = (ts) => new Date(ts + IST_OFFSET).toISOString().slice(0, 10);
const lakh = (v) => `₹${round(v, 1)} lakh`;
const NOTE = 'Simulated data for the proof of concept. ₹ figures are estimates from the advisory engine, before verification — not Sagar financials.';

function mdStatus(pct) { return pct > 100 ? 'above contract demand' : pct > 95 ? 'near contract demand' : 'inside contract demand'; }

/** Structured facts for a scope (one plant id, or null for the whole fleet). */
function facts(plant) {
  const plants = plant && byId[plant] ? [byId[plant]] : PLANTS;
  const ids = new Set(plants.map((p) => p.id));
  const now = Date.now();
  const all = ADV.list().filter((a) => ids.has(a.plant));
  const open = all.filter((a) => a.status === 'open');
  const applied = Object.values(ADV.ledger).filter((l) => ids.has(l.plant) && now - l.firstAt <= SHIFT_MS).sort((a, b) => b.firstAt - a.firstAt).map((l) => {
    const pr = ADV.proofOf(l.id);
    return { ...l, proof: pr, done: l.applied.size, approvedLakh: l.impactLakh * Math.min(1, l.applied.size / Math.max(1, l.total)) };
  });
  const alarms = plants.flatMap((p) => FAC.alarms(p.id).map((a) => ({ plant: p.name, ...a }))).sort((x, y) => (x.sev === 'critical' ? 0 : 1) - (y.sev === 'critical' ? 0 : 1));
  const power = plants.map((p) => {
    const st = PW.power[p.id];
    const d = PW.dispatchDay(p.id, 4);
    return { plant: p.name, slot: st.supply.slotLabel, rate: `₹${st.supply.rate}/${st.supply.unit}`, projected: st.projected, status: mdStatus(st.projected), cmdKva: p.power.cmdKva, todLakhDay: d.savingsLakhDay, peakShare: d.peakShareBase };
  });
  const gateways = plants.map((p) => ({ plant: p.name, ...CN.conn.gateways[p.id] }));
  const offline = CN.conn.list.filter((c) => ids.has(c.plant) && c.state !== 'online');
  const held = CN.conn.quarantine.filter((q) => ids.has(q.plant) && q.status === 'quarantined');
  return { plants, open, applied, alarms, power, gateways, offline, held, ingested: CN.conn.counters.ingestedToday };
}

/** The deterministic summary — also the fallback when no language model answers. */
function templatedNarrative(f, scopeName, shift) {
  const parts = [];
  const hi = f.open.filter((a) => ['critical', 'high'].includes(a.severity));
  parts.push(`${shift.name} handover for ${scopeName}.`);
  parts.push(f.open.length
    ? `${f.open.length} advisor${f.open.length > 1 ? 'ies are' : 'y is'} open, ${hi.length} critical or high; deal with “${f.open[0].short || f.open[0].title}” at ${f.open[0].plantName} first.`
    : 'No advisories are open.');
  const sum = f.applied.reduce((s, a) => s + a.approvedLakh, 0);
  parts.push(f.applied.length ? `${f.applied.length} recommendation${f.applied.length > 1 ? 's were' : ' was'} applied this shift, worth about ${lakh(sum)} a month (simulated / estimated).` : 'No recommendations have been applied this shift.');
  const crit = f.alarms.filter((a) => a.sev === 'critical').length;
  parts.push(f.alarms.length ? `${f.alarms.length} facility alarm${f.alarms.length > 1 ? 's' : ''} active, ${crit} critical.` : 'No facility alarms are active.');
  const worst = [...f.power].sort((a, b) => b.projected - a.projected)[0];
  parts.push(`Highest projected maximum demand is ${worst.projected}% of contract demand at ${worst.plant} (${worst.status}), in the ${worst.slot} slot at ${worst.rate}.`);
  const down = f.gateways.filter((g) => g.uplink !== 'up');
  parts.push(down.length ? `Data health: ${down.map((g) => `${g.plant} edge uplink ${g.uplink}`).join(', ')}; ${f.gateways.reduce((s, g) => s + g.lostTotal, 0)} records lost.` : 'Data health: every edge gateway is connected and no records have been lost.');
  if (f.held.length) parts.push(`${f.held.length} lab record${f.held.length > 1 ? 's are' : ' is'} held in the dead-letter queue for review.`);
  return parts.join(' ');
}

/** Compact text of the facts, for grounding the language model. */
function factsText(f) {
  return [
    `OPEN ADVISORIES: ${f.open.slice(0, 8).map((a, i) => `${i + 1}. [${a.severity}] ${a.title} — ${a.plantName}${a.impactLakh ? `, ${a.impactOnce ? 'one-off' : 'per month'} ₹${a.impactLakh} lakh (estimated)` : ''}`).join(' | ') || 'none'}`,
    `APPLIED THIS SHIFT: ${f.applied.map((a) => `${a.short || a.title} at ${a.plantName}, ${a.applied.size}/${a.total} actions, ₹${a.impactLakh} lakh (estimated)${a.proof ? `, ${a.proof.label} ${a.proof.before.display} → ${a.proof.now.display} ${a.proof.unit} (${a.proof.status})` : ''}`).join(' | ') || 'none'}`,
    `ALARMS: ${f.alarms.slice(0, 8).map((a) => `${a.plant} ${a.sev}: ${a.text}`).join(' | ') || 'none'}`,
    `MD AND ToD: ${f.power.map((p) => `${p.plant} ${p.projected}% of CMD (${p.status}), ${p.slot} slot ${p.rate}, ToD shift opportunity ₹${p.todLakhDay} lakh/day`).join(' | ')}`,
    `DATA HEALTH: ${f.gateways.map((g) => `${g.plant} uplink ${g.uplink}, buffer ${g.buffer}, lost ${g.lostTotal}`).join(' | ')}. Connectors not online: ${f.offline.map((c) => `${c.id} ${c.state}`).join(', ') || 'none'}. Dead-letter queue held: ${f.held.length}.`,
  ].join('\n');
}

/** Build the report. `narrative` replaces the templated summary when a language model wrote one. */
function build(plant, narrative, engine) {
  const f = facts(plant);
  const ts = Date.now();
  const shift = shiftOf(istHour(ts));
  const scopeName = f.plants.length === 1 ? f.plants[0].name : 'all six plants';
  const text = narrative || templatedNarrative(f, scopeName, shift);
  const top3 = f.open.slice(0, 3).map((a) => `${a.short || a.title} — ${a.plantName}: ${a.actions.find((x) => !x.applied)?.text || 'all actions applied'}`);
  const proofCell = (p) => (p ? `${p.label}: ${p.before.display} → ${p.now.display}${p.unit ? ` ${p.unit}` : ''} (${p.status === 'waiting' ? 'no change yet' : p.status === 'steady' ? 'holding in band' : p.status})` : '—');
  const sections = [
    { id: 'summary', type: 'ai', title: 'Shift summary', body: text, bullets: top3.length ? top3 : ['No open advisories to hand over.'], engine: engine || 'S!aP shift report · templated from the live snapshot' },
    {
      id: 'advisories', type: 'table', title: 'Open advisories', cols: ['#', 'Advisory', 'Plant', 'Severity', { h: '₹ lakh (est.)', num: true }, 'Engine'],
      rows: f.open.slice(0, 12).map((a, i) => [i + 1, a.title, a.plantName, a.severity, a.impactLakh ? `${a.impactLakh}${a.impactOnce ? ' one-off' : '/mo'}` : '—', a.engine]),
    },
    {
      id: 'applied', type: 'table', title: 'Actions applied this shift', cols: ['Advisory', 'Plant', 'Actions', { h: '₹ lakh/mo (est.)', num: true }, 'Before → Now'],
      rows: f.applied.map((a) => [a.short || a.title, a.plantName, `${a.applied.size} of ${a.total}`, round(a.approvedLakh, 1), proofCell(a.proof)]),
    },
    { id: 'alarms', type: 'table', title: 'Facility alarms', cols: ['Plant', 'Severity', 'Alarm'], rows: f.alarms.slice(0, 14).map((a) => [a.plant, a.sev, a.text]) },
    {
      id: 'power', type: 'table', title: 'Maximum demand and ToD', cols: ['Plant', 'ToD slot', 'Rate', { h: 'Projected MD % of CMD', num: true }, 'MD status', { h: 'ToD shift ₹ lakh/day (est.)', num: true }],
      rows: f.power.map((p) => [p.plant, p.slot, p.rate, p.projected, p.status, p.todLakhDay]),
    },
    {
      id: 'data', type: 'table', title: 'Data health', cols: ['Plant', 'Edge uplink', { h: 'Buffered', num: true }, { h: 'Replayed', num: true }, { h: 'Lost', num: true }],
      rows: f.gateways.map((g) => [g.plant, g.uplink, g.buffer, g.replayedTotal, g.lostTotal]),
    },
    {
      id: 'data-notes', type: 'text', title: 'Connectors and dead-letter queue',
      body: `Connectors not online: ${f.offline.map((c) => `${c.id} (${c.state})`).join(', ') || 'none'}. Lab records held in the dead-letter queue: ${f.held.length}. Records ingested today: ${f.ingested.toLocaleString('en-IN')}.`,
    },
    { id: 'note', type: 'text', title: 'About this report', body: `${NOTE} A person decides every action; S!aP never writes to the DCS.` },
  ];
  return {
    title: 'AI shift report', subtitle: `${scopeName} · ${shift.name} (${shift.window} IST) · ${istDate(ts)}`, scope: f.plants.length === 1 ? f.plants[0].id : null, scopeName,
    shift: { ...shift, date: istDate(ts) }, generatedAt: new Date(ts).toISOString(), llm: !!narrative, engine: engine || 'templated', sections,
  };
}

module.exports = { build, facts, factsText, templatedNarrative };
