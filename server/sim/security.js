// Security & access view: camera estate health, edge-AI events (PPE, intrusion,
// smoke, vehicle zone), guard patrols and on-site headcount. Stylised scene
// renders only: the product never streams video and does no face recognition.

const { byId } = require('../domain/plants');
const { PLANT_SITE, AI_RULES } = require('../domain/site');
const F = require('./factory');
const SC = require('./scenarios');
const { round, hrand, HOUR } = require('./util');

const level = (key, pid) => SC.active.find((a) => a.key === key && a.plant === pid)?.level || 0;

const acked = new Set(); // security events a person acknowledged (plant:eventId); Reset demo clears them
const resetAcks = () => acked.clear();

function view(pid) {
  const cams = PLANT_SITE[pid].cameras;
  const online = F.get(pid, 'camOnline');
  let off = Math.max(0, Math.round(((100 - online) / 100) * cams.length));
  const f7 = level('F7', pid) > 0.15;
  const f7Applied = SC.active.find((a) => a.key === 'F7' && a.plant === pid)?.applied;
  const cameras = cams.map((c) => ({ ...c, state: 'online', fps: 12, lastEvent: null }));
  // Perimeter cameras go first in F7 (one PoE switch); otherwise the oldest units drop.
  const order = f7 ? cameras.filter((c) => c.zoneId === 'PER').concat(cameras.filter((c) => c.zoneId !== 'PER')) : [...cameras].sort((a, b) => hrand(`${pid}${a.id}age`) - hrand(`${pid}${b.id}age`));
  for (const c of order) { if (off <= 0) break; c.state = 'offline'; c.fps = 0; off -= 1; }
  cameras.forEach((c) => { if (c.state === 'online' && hrand(`${pid}${c.id}deg${Math.floor(Date.now() / 600000)}`) > 0.95) { c.state = 'degraded'; c.fps = 4; } });

  // Edge-AI event log for the last 24 h, deterministic per hour.
  const n = F.get(pid, 'aiEvents');
  const now = Date.now();
  const events = Array.from({ length: Math.min(n, 60) }, (_, i) => {
    const r = (k) => hrand(`${pid}|ev|${i}|${Math.floor(now / HOUR)}|${k}`);
    const rule = AI_RULES.filter((x) => x.key !== 'intrusion')[Math.floor(r('rule') * 4)];
    const zoneId = rule.zones[Math.floor(r('z') * rule.zones.length)];
    const cam = cameras.find((c) => c.zoneId === zoneId) || cameras[0];
    const ago = Math.floor(r('t') * 24 * 60);
    return { id: `EV-${String(5000 + i)}`, rule: rule.label, ruleKey: rule.key, cam: cam.id, zone: cam.zone, ago, conf: round(0.72 + r('c') * 0.25, 2), state: ago > 60 ? 'closed' : r('s') > 0.5 ? 'acknowledged' : 'open' };
  });
  const intr = F.get(pid, 'intrusions');
  for (let i = 0; i < intr; i++) {
    events.push({ id: `EV-INT-${i + 1}`, rule: 'Perimeter intrusion', ruleKey: 'intrusion', cam: f7 ? 'CAM-STR-1' : 'CAM-PER-3', zone: f7 ? 'Stores & scrap yard' : 'Perimeter fence', ago: 4 + i * 9, conf: 0.87, state: f7Applied?.size ? 'acknowledged' : 'open' });
  }
  events.sort((a, b) => a.ago - b.ago);

  const byRule = AI_RULES.map((r) => ({ key: r.key, label: r.label, count: events.filter((e) => e.ruleKey === r.key).length }));
  const zones = [...new Set(cams.map((c) => c.zone))].map((z) => {
    const zc = cameras.filter((c) => c.zone === z);
    return { zone: z, cams: zc.length, online: zc.filter((c) => c.state !== 'offline').length, events: events.filter((e) => e.zone === z).length };
  });
  const p = byId[pid];
  const staff = Math.round((p.type === 'integrated' ? 620 : 210) * (0.9 + hrand(`${pid}hc`) * 0.15));
  const contractors = Math.round(staff * (p.type === 'integrated' ? 1.35 : 0.9));
  return {
    camOnline: round(online, 1), cameras, events, byRule, zones, ppe: round(F.get(pid, 'ppe'), 1), patrol: round(F.get(pid, 'patrol'), 0), intrusions: intr,
    headcount: { staff, contractors, visitors: Math.round(8 + hrand(`${pid}vis`) * 20), drivers: F.get(pid, 'trucksIn') },
    patrols: ['North perimeter', 'South perimeter', 'Coal yard & AFR', 'Stores & scrap', 'Substation'].map((r, i) => ({ route: r, done: Math.round(5 + hrand(`${pid}pt${i}`) * 3) - (f7 && i < 2 ? 2 : 0), plan: 8 })),
    privacy: 'Edge analytics output scalar events only (rule, zone, confidence). No video leaves the camera network; no face recognition or identity is stored.',
  };
}

module.exports = { view, acked, resetAcks };
