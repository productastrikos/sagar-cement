// Dots on the twin's time machine: things that happened at one moment.
//   advice    an AI advisory was raised
//   approve   a person approved its first action
//   lab       a clinker lot or cement batch the laboratory found outside limits,
//             or a sample held for review
// Read only. Stops and repair requests played in the browser are added there.
const ADV = require('../sim/advisory');
const { lab } = require('../sim/lab');
const { byId } = require('../domain/plants');

const FCAO_HI = 1.5; // % free lime, the limit used across the product
const HOUR = 3600e3;

function build(pid, adv, zoneIds) {
  const out = []; const zone = (z) => (zoneIds.includes(z) ? z : null); const own = Object.entries(ADV.ledger).filter(([id]) => adv.some((a) => a.id === id));
  for (const a of adv) if (a.createdAt) out.push({ id: `a-${a.id}`, kind: 'advice', at: a.createdAt, title: a.short || a.title, text: `AI advisory, confidence ${a.confidence}%`, inc: a.id });
  for (const [id, r] of own) if (r.firstAt) { const a = adv.find((x) => x.id === id); out.push({ id: `p-${id}`, kind: 'approve', at: new Date(r.firstAt).toISOString(), title: a.short || a.title, text: `${r.applied.size} of ${r.total} actions approved`, inc: id }); }
  // Daily clinker lots carry the date they were made; the result is out the same morning, about 6 h in.
  if (byId[pid].type === 'integrated') for (const c of lab.clinkerLots) if (c.plant === pid && c.day <= 30 && c.fcao > FCAO_HI) { const at = new Date(c.date).getTime() + 6 * HOUR; if (at < Date.now()) out.push({ id: `l-${c.id}`, kind: 'lab', at: new Date(at).toISOString(), title: `Free lime ${c.fcao}% in the daily lot`, text: `Kiln ${String(c.line).replace('K', '')}, limit ${FCAO_HI}%`, zone: zone('kiln'), line: c.line }); }
  // The newest sample held for review from each instrument.
  const seen = new Set(); for (const s of lab.samples) { if (s.plant !== pid || s.qc !== 'REVIEW' || seen.has(s.instrument)) continue; seen.add(s.instrument); out.push({ id: `s-${s.barcode}`, kind: 'lab', at: s.analyzedAt, title: `${s.stage} sample held for review`, text: `${s.instrumentName}, ${s.barcode}`, zone: zone(s.stage === 'Cement' ? 'cementmill' : s.stage === 'Raw meal' ? 'rawmill' : s.stage === 'Clinker' ? 'cooler' : 'ccr') }); }
  return out.sort((a, b) => new Date(a.at) - new Date(b.at)).slice(-60);
}
module.exports = { build };
