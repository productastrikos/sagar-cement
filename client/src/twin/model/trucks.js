// The lorries of a works as a simulation of its own: no three.js, no React.
// Every lorry has a journey (arrive, be read at the gate, weigh empty, wait to
// be called, back into a bay, load, sheet, weigh full, be sealed, leave) and
// drives it on the lanes of lanes.js: it keeps its distance, slows for bends,
// takes a crossing, a bridge or a bay only when it is free and its way out is
// clear. The yard data says how many are queueing, which bays load at what
// rate and which weighbridge is down; everything else follows from that.
import { LIMIT, network, siteFor } from './lanes';
import { rng } from './signals';
import { causeOf, fromSim, paper } from './gate';
import { scan } from './plates';

/** Standing time (weighing, loading, sheeting, waiting) runs this many times faster than at the works. Driving is at true speed. The page says so. */
export const PACE = 6;
export const DT = 0.1; // one step of the simulation, seconds
export const FREE_MIN = 120;

/** Lengths in metres from the nose. `front` and `rear` are the axles the body rides on; a trailer turns about `pin`. */
export const MODELS = {
  rigid: { L: 12, front: 1.45, rear: 9.0, tare: 13.6, name: '16-wheel lorry' },
  trailer: { L: 15.5, front: 1.4, rear: 5.0, pin: 4.7, axle: 12.9, tare: 15.2, name: 'cement bulker' },
  tipper: { L: 9.5, front: 1.35, rear: 6.9, tare: 12.4, name: 'tipper' },
};
/** What a card says for each step, in the order they happen. `min` is the usual time at the works. */
export const STEPS = {
  dispatch: [['road', 'On the road in'], ['queue', 'In the holding yard'], ['called', 'Called to the gate'], ['gate', 'Gate: number plate read'], ['tare', 'Weighed empty'], ['wait', 'Waiting for a bay'], ['dock', 'Backing into the bay'], ['load', 'Loading'], ['sheet', 'Ropes and tarpaulin'], ['gross', 'Weighed full'], ['seal', 'Invoice and seal'], ['away', 'On the way']],
  material: [['road', 'On the road in'], ['queue', 'In line at the gate'], ['gate', 'Gate: number plate read'], ['grossIn', 'Weighed full'], ['haulIn', 'To the hopper'], ['unload', 'Unloading'], ['haulOut', 'Back to the bridge'], ['tareOut', 'Weighed empty'], ['seal', 'Gate pass'], ['away', 'On the way']],
  limestone: [['fill', 'Loading at the face'], ['haulIn', 'Haul to the crusher'], ['tip', 'Tipping into the hopper'], ['haulOut', 'Back to the quarry']],
};
/** Legal gross weight by type, t: 16-wheel lorry, 4x2 tractor with a three-axle bulker, 12-wheel tipper. */
export const LEGAL = { rigid: 47.5, trailer: 45.5, tipper: 35 };
/** What is wrong with a load at the full weighing: kilos off (right is 0 to +0.5% of the order, one 20 kg step of the scale allowed) or bags off by the loader's counter; null when it is right. */
export const wrong = (t) => { const kg = Math.round((t.load - t.order) * 1000); if (kg < -20 || kg > t.order * 5 + 20) return { kg }; return t.miss ? { bags: t.miss } : null; };
const STATE = { TG: 'TS', AP: 'AP' };

/** Point `s` metres along a lane; before the start it carries straight on backwards. */
function at(L, s, o) { if (s <= 0) { const dx = (L.x[1] - L.x[0]) / L.ds; const dz = (L.z[1] - L.z[0]) / L.ds; o.x = L.x[0] + dx * s; o.z = L.z[0] + dz * s; o.y = L.y[0]; return o; } const f = Math.min(L.n - 1e-6, s / L.ds); const i = Math.floor(f); const u = f - i; o.x = L.x[i] + (L.x[i + 1] - L.x[i]) * u; o.y = L.y[i] + (L.y[i + 1] - L.y[i]) * u; o.z = L.z[i] + (L.z[i + 1] - L.z[i]) * u; return o; }
const PA = { x: 0, y: 0, z: 0 }; const PB = { x: 0, y: 0, z: 0 }; const PC = { x: 0, y: 0, z: 0 };

export class Traffic {
  constructor(eqs, yard, { plant = 'GDP', ground } = {}) {
    this.r = rng(`trucks-${plant}`); this.plant = plant; this.t = 0; this.acc = 0; this.site = siteFor(eqs, yard?.bays?.length || 3, ground); this.ok = !!this.site; if (!this.ok) return;
    this.net = network(this.site); this.lanes = this.net.lanes; this.trucks = []; this.n = 0; this.zones = {}; this.arm = { in: 0, mid: 0, out: 0 }; this.scale = { 'WB-1': 0, 'WB-2': 0, 'WB-3': 0 }; this.done = { out: 0, loadedT: 0, back: 0, tipped: 0, unloaded: 0 }; this.next = 0; this.nextM = 40; this.used = new Set();
    this.bays = this.net.bays.map((b, i) => ({ ...b, id: `BAY-${i + 1}`, kind: 'Bag', open: true, tph: 100, truck: null, moved: 0 })); this.wb = { 'WB-1': { up: true }, 'WB-2': { up: true }, 'WB-3': { up: true } }; this.reroute = false; this.target = 4; this.pool = []; this.mats = []; this.rate = 1; this.grades = ['PPC', 'OPC 53'];
    this.rows = this.net.rows.map((r) => ({ ...r, line: [] })); this.tokens = 0; this.beat = 0; this.calls = []; this.occ = Object.fromEntries(Object.keys(this.lanes).map((k) => [k, []])); this.feed(yard);
    if (this.net.haul) for (let i = 0; i < 4; i++) this.tipper(i);
    // Run in, so the page opens on a working yard rather than an empty one.
    this.warm = true; for (let i = 0; i < 11000; i++) this.step(); this.open(yard); this.warm = false; this.done = { out: 0, loadedT: 0, back: 0, tipped: 0, unloaded: 0 };
  }

  /** The opening picture is the Yard page: its waiting lorries stand in the line in the order they came, with their plate, grade and minutes, and each bay has its lorry at its fill. */
  open(y) {
    const list = [...(y.trucks || [])].sort((a, b) => b.waitMin - a.waitMin); const by = new Map(list.map((q) => [q.plate, q])); const bay = (y.bays || []).filter((b) => b.truck); const names = new Set([...by.keys(), ...bay.map((b) => b.truck)]);
    // Lorries of the run-in that wait for a bay go home; the others give back any name the page needs.
    for (const t of this.trucks) if (t.plan === 'dispatch' && t.leg < 5) { for (const z of [...t.held.keys()]) this.release(t, z); if (t.bay?.next === t) t.bay.next = null; t.gone = true; } else if (names.has(t.plate)) t.plate = this.plate(); this.trucks = this.trucks.filter((t) => !t.gone); for (const r of this.rows || []) r.line = r.line.filter((t) => !t.gone);
    const busy = (b) => b.truck && b.truck.leg < 8; this.shut = true; this.pool = [...bay.filter((q) => !busy(this.bays.find((b) => b.id === q.id))).map((q) => ({ plate: q.truck, kind: q.kind })), ...list.map((q) => ({ plate: q.plate, kind: q.kind, grade: q.grade }))]; const keep = this.target; this.target = 99;
    const at = (t) => t.leg === 4 && t.there; for (let i = 0; i < 12000; i++) { this.step(); if (!this.pool.length && bay.every((q) => this.bays.find((b) => b.id === q.id).truck?.loading) && this.trucks.every((t) => t.plan !== 'dispatch' || t.leg > 4 || (by.has(t.plate) && (at(t) || (t.leg === -1 && t.v === 0))))) break; } this.shut = false; this.target = keep;
    // The picture opens with a lorry at the barrier, its number plate just being read.
    for (let i = 0; i < 2400 && !this.trucks.some((t) => t.plan === 'dispatch' && t.state === 'gate' && t.v < 0.05); i++) this.step();
    for (const q of bay) { const t = this.bays.find((b) => b.id === q.id).truck; if (!t?.loading) continue; t.plate = q.truck; t.load = Math.max(0.1, t.goal * (q.fillPct / 100)); }
    // The run-up is nobody's stay: each lorry gets the minutes the yard data gives it, or those usual for how far it has come, laid out over its steps.
    for (const t of this.trucks) { t.stuck = 0; if (t.plan !== 'dispatch') continue; const q = by.get(t.plate); if (q) retell(t, q.waitMin); else if (t.leg >= 5) retell(t, Math.min(t.min, t.leg < 8 ? 56 + (32 * t.load) / t.goal : 80 + t.leg * 1.5 + t.seed * 16)); }
    // One running number for the day: the last lorry let in carries the gate's own count, those in the holding yard the next ones.
    const D = this.trucks.filter((t) => t.plan === 'dispatch' && t.token).sort((a, b) => (a.leg < 1) - (b.leg < 1) || a.token - b.token); const inside = D.filter((t) => t.leg >= 1).length; const day = (y.gates || []).find((g) => g.kind === 'outbound')?.inToday ?? inside; D.forEach((t, i) => { t.token = Math.max(1, day - inside + 1 + i); }); this.tokens = Math.max(day, ...D.map((t) => t.token)); for (const c of this.calls || []) c.token = D.find((t) => t.id === c.id)?.token ?? c.token;
  }
  /** Take the latest yard data. */
  feed(y) {
    if (!y || !this.ok) return; this.yard = y; this.target = y.queue ?? 4; y.bays?.forEach((b, i) => { const q = this.bays[i]; if (q) Object.assign(q, { id: b.id, kind: b.kind, open: b.state !== 'idle', tph: b.tph || q.tph, rated: b.rated || (b.kind === 'Bulk' ? 200 : 120), seed: b.truck }); });
    for (const w of y.weighbridges || []) this.wb[w.id] = { up: w.state === 'online', role: w.role, cal: w.lastCal }; this.reroute = /gross/i.test(this.wb['WB-1']?.role || ''); const live = new Set(this.trucks.map((t) => t.plate)); this.pool = [...(y.bays || []).filter((b) => b.truck).map((b) => ({ plate: b.truck, kind: b.kind })), ...(y.trucks || [])].filter((t) => !live.has(t.plate) && !this.used.has(t.plate));
    const g = [...new Set((y.trucks || []).map((t) => t.grade))].filter(Boolean); if (g.length) this.grades = g; const h = y.hourly || []; const last = h[h.length - 1]; const mean = h.reduce((a, r) => a + (r.trucks || 0), 0) / (h.length || 1); this.rate = last?.trucks && mean ? Math.max(0.6, Math.min(1.5, last.trucks / mean)) : 1; this.mats = (y.materials || []).filter((m) => /truck|bulker/i.test(m.by));
  }

  /* ── Making lorries ──────────────────────────────────────────────────── */
  plate() { const r = this.r; const st = { MTP: 'TS', DCP: 'TS', GDP: 'AP', JRB: 'MP', BYV: 'AP', JJP: 'OD' }[this.plant] || STATE.AP; return `${r() < 0.75 ? st : ['TS', 'AP', 'KA', 'MH'][Math.floor(r() * 4)]} ${String(10 + Math.floor(r() * 29))} ${'TUVWXY'[Math.floor(r() * 6)]}${'ABCDEFGH'[Math.floor(r() * 8)]} ${1000 + Math.floor(r() * 8999)}`; }
  make(kind, model, lanes, o) { const M = MODELS[model]; const t = { id: ++this.n, kind, model, L: M.L, route: [], d: M.L, pd: M.L, v: 0, a: 0, odo: 0, podo: 0, rev: false, leg: 0, state: '', dwell: 0, load: 0, tare: +(M.tare + (this.r() - 0.5) * 0.9).toFixed(2), coat: Math.floor(this.r() * 7), seed: this.r(), min: 0, log: [], held: new Map(), stop: null, go: false, tip: 0, ptip: 0, sheet: 0, ind: 0, brake: false, wish: 0, ...o }; this.path(t, lanes); this.trucks.push(t); return t; }
  dispatch() {
    const p = this.pool.shift(); const open = this.bays.filter((b) => b.open); const bulkShare = open.length ? open.filter((b) => b.kind === 'Bulk').length / open.length : 0.3; let kind = p?.kind || (this.r() < bulkShare ? 'Bulk' : 'Bag');
    // Three of a kind in a row would starve the other bays, so the line is kept mixed.
    const last = this.trucks.filter((t) => t.order && t.leg < 5).slice(-2); if (last.length === 2 && last.every((t) => t.kind === 'Bulk')) kind = 'Bag'; if (!this.bays.some((b) => b.kind === kind)) kind = this.bays[0].kind;
    const plate = p?.plate || this.plate(); this.used.add(plate); const bulk = kind === 'Bulk'; const order = bulk ? [28, 29, 30][Math.floor(this.r() * 3)] : [25, 28, 30, 32][Math.floor(this.r() * 4)];
    const t = this.make(kind, bulk ? 'trailer' : 'rigid', ['Q'], { leg: -2, plate, grade: p?.grade || this.grades[Math.floor(this.r() * this.grades.length)], order, plan: 'dispatch' }); t.ask = order; if (t.tare + order * 1.005 > LEGAL[t.model]) t.order = Math.floor(((LEGAL[t.model] - t.tare) / 1.005) * 2) / 2; // more than the road allows: the order is cut in half tonnes at the empty weighing
    const u = this.r(); const v = this.r(); t.miss = 0; if (bulk) t.off = u < 0.03 ? -(0.06 + v * 0.2) : u < 0.05 ? t.order * (0.006 + v * 0.004) : t.order * (0.0005 + v * 0.0035); else { t.kg = 50.06 + this.r() * 0.1; t.miss = u < 0.02 ? -1 : u < 0.05 ? -2 - Math.floor(v * 3) : u < 0.065 ? 4 + Math.floor(v * 3) : 0; t.off = ((t.order * 20 + t.miss) * t.kg) / 1000 - t.order; } this.enter(t, 'road'); t.stop = this.lanes.Q.len; return t;
  }
  inbound() { const m = this.mats.length ? this.mats[Math.floor(this.r() * this.mats.length)] : { id: 'GYP', name: 'Gypsum', by: 'Truck' }; const bulk = /bulker/i.test(m.by); const plate = this.plate(); const t = this.make('Material', bulk ? 'trailer' : 'tipper', ['Q', 'Q2', 'I1'], { plate, grade: m.name, mat: m.id, load: bulk ? 28 : 20 + this.r() * 3, plan: 'material' }); t.net = t.load; this.enter(t, 'road'); t.stop = t.end; return t; }
  tipper(i) { const H = this.net.haul; const L = this.lanes; const t = this.make('Limestone', 'tipper', ['H3', 'H4'], { plate: `Mine tipper ${i + 1}`, grade: 'Limestone', plan: 'limestone', coat: 7 }); t.d = t.pd = L[H[3]].len * (0.95 - i * 0.24); this.enter(t, 'haulOut'); t.stop = L.H3.len + L.H4.len; return t; }
  enter(t, key) { const last = t.log[t.log.length - 1]; if (last?.key === key) return; if (last) last.t1 = t.min; t.log.push({ key, t0: t.min, t1: null }); t.state = key; }

  /* ── Roads ───────────────────────────────────────────────────────────── */
  /** Carry on along more lanes. A change of direction starts a new path from the end that now leads. */
  path(t, ids) {
    const L = ids.map((id) => this.lanes[id]); const flip = t.route.length && L[0].rev !== t.rev; if (!t.route.length || flip) { t.route = []; t.rev = L[0].rev; t.d = t.pd = t.L; t.base = 0; if (flip) { for (const z of t.held.keys()) t.held.set(z, Infinity); } }
    let off = t.route.length ? t.route[t.route.length - 1].off + t.route[t.route.length - 1].lane.len : 0;
    for (const lane of L) { t.route.push({ lane, off }); off += lane.len; } t.end = off;
    // Areas still held from before the change of direction are given up where the new path leaves them.
    if (flip) for (const z of [...t.held.keys()]) { const q = t.route.flatMap((e) => e.lane.zones.filter((w) => w.z === z).map((w) => e.off + w.b)); if (q.length) t.held.set(z, Math.max(...q)); else this.release(t, z); }
  }
  /** Add a leg and say where on it to stop (metres back from its end, or along a named lane). */
  drive(t, ids, back = 0, on = null) { this.path(t, ids); t.stop = t.end - back; if (on != null) { const e = [...t.route].reverse().find((q) => q.lane.id === on.id); t.stop = e.off + on.s; } t.go = true; t.there = false; }
  release(t, z) { t.held.delete(z); if (this.zones[z] === t) this.zones[z] = null; }

  /* ── The journey: what happens when a lorry comes to a stop ───────────── */
  arrive(t) {
    const L = this.lanes; const real = this.net.real; const F = PACE / 60; const wait = (min) => { t.dwell = min / F; }; const bay = t.bay;
    switch (t.plan === 'dispatch' ? t.leg : `${t.plan[0]}${t.leg}`) {
      // The holding yard: a token at the window, then the wait for the call (see hold()).
      case -2: this.enter(t, 'queue'); if (!t.row) return; t.token = ++this.tokens; t.leg = -1; wait(1.5); break;
      case -1: t.ready = true; return;
      case 0: this.enter(t, 'gate'); this.scan(t); wait(0.9); t.leg = 1; break;
      case 1: { // held at the arm until the plate is sure, the bridge is free and there is room inside
        if (this.unsure(t)) return;
        const inside = this.trucks.filter((q) => q.plan === 'dispatch' && q.leg > 1 && q.leg < 6).length; const all = this.trucks.filter((q) => q.plan === 'dispatch' && q.leg > 1 && q.leg < 12).length; if (inside >= this.bays.length + 3 || all >= this.bays.length + 8 || !this.wb['WB-2'].up || this.zones.wb2) { t.hold = !this.wb['WB-2'].up ? 'bridge' : inside >= this.bays.length + 3 || all >= this.bays.length + 8 ? 'full' : 'bridge2'; return; } t.hold = null; t.armed = 'in'; this.enter(t, 'tare'); this.drive(t, ['T'], 0, { id: 'T', s: L.T.deck + t.L / 2 }); t.leg = 2; break; }
      case 2: wait(1.2); t.on = 'WB-2'; t.leg = 3; break;
      case 3: this.leave(t); t.armed = null; this.enter(t, 'wait'); t.stop = t.end; t.go = true; t.there = false; t.leg = 4; break;
      case 4: { const b = this.call(t); if (!b) return; t.bay = b; t.bayId = b.id; if (real) { b.next = t; t.leg = 4.5; this.drive(t, ['S', 'AV', 'C']); } else { b.truck = t; t.leg = 5; this.enter(t, 'dock'); this.drive(t, [b.ways[t.L][0]]); } break; }
      case 4.5: if (bay.truck) return; bay.truck = t; bay.next = null; this.enter(t, 'dock'); t.leg = 5; this.drive(t, [bay.ways[t.L][0]]); break;
      case 5: wait(0.3); t.leg = 5.5; break;
      case 5.5: this.drive(t, [bay.ways[t.L][1]]); t.leg = 6; break;
      case 6: this.enter(t, 'load'); t.loading = true; t.goal = Math.max(1, t.order + t.off); t.leg = 7; break;
      case 7: return; // tonnes rise in step()
      case 8: this.enter(t, 'sheet'); t.sheeting = t.kind === 'Bag' ? 5 : 1.5; wait(t.sheeting); t.leg = 9; break;
      case 9: t.sheet = 1; this.enter(t, 'gross'); this.drive(t, bay.out); t.leg = 10; break;
      case 10: { // full weighing: WB-3, or WB-1 while WB-3 is down and the works has moved the work there
        if (this.wb['WB-3'].up) { t.hold = null; t.via = 'WB-3'; this.drive(t, ['G3'], 0, { id: 'G3', s: L.G3.deck + t.L / 2 }); } else if (this.reroute) { t.hold = null; t.via = 'WB-1'; this.drive(t, ['V1'], 0, { id: 'V1', s: L.V1.deck + t.L / 2 }); } else { t.hold = 'wb3'; return; } t.leg = 11; break; }
      case 11: wait(1.4); t.on = t.via; t.leg = 12; break;
      case 12: { this.leave(t); t.gross = +(t.tare + t.load).toFixed(2); t.diff = +(t.load - t.order).toFixed(2);
        const w = t.via === 'WB-3' && !t.again ? wrong(t) : null; if (w) { t.fault = w; t.again = w.bags ? w.bags * 0.05 : t.diff; this.done.back++; this.drive(t, ['X3'], 0, { id: 'X3', s: L.X3.lay }); t.route.splice(-2, 1); this.rebase(t, 'X3', L.G3.deck, L.X3.lay); t.leg = 12.5; break; }
        this.enter(t, 'seal'); t.stop = t.end; t.go = true; t.there = false; t.leg = 13; break; }
      case 12.5: wait(6); t.fixing = true; t.leg = 12.6; break;
      case 12.6: t.miss = 0; t.load = t.kind === 'Bag' ? (t.order * 20 * t.kg) / 1000 : t.order * 1.001; t.fixing = false; t.via = 'WB-3'; t.stop = t.route[t.route.length - 1].off + L.X3.deck + t.L / 2; t.go = true; t.there = false; t.leg = 11; break;
      case 13: wait(t.kind === 'Bag' ? 2 : 2.4); t.leg = 14; break;
      case 14: t.sealed = true; t.armed = t.via === 'WB-3' ? 'out' : 'mid'; this.enter(t, 'away'); this.drive(t, [t.via === 'WB-3' ? 'E3' : 'E1']); t.leg = 15; this.done.out++; this.done.loadedT += t.load; break;
      // Raw materials
      case 'm0': this.enter(t, 'gate'); this.scan(t); wait(0.9); t.leg = 1; break;
      case 'm1': if (this.unsure(t)) return; t.armed = 'mid'; this.enter(t, 'grossIn'); this.drive(t, ['M'], 0, { id: 'M', s: L.M.deck + t.L / 2 }); t.leg = 2; break;
      case 'm2': wait(1.2); t.on = 'WB-1'; t.leg = 3; break;
      case 'm3': this.leave(t); t.gross = +(t.tare + t.load).toFixed(2); this.enter(t, 'haulIn'); this.drive(t, real ? ['AV', 'MU'] : ['MU']); t.leg = 4; break;
      case 'm4': t.armed = null; this.enter(t, 'unload'); t.unloading = true; t.leg = 5; break;
      case 'm5': return;
      case 'm6': this.enter(t, 'haulOut'); this.drive(t, real ? ['MR', 'AN'] : ['MR', 'MN']); this.done.unloaded++; t.leg = 7; break;
      case 'm7': this.drive(t, [real ? 'V1' : 'MV'], 0, { id: real ? 'V1' : 'MV', s: (real ? L.V1 : L.MV).deck + t.L / 2 }); this.enter(t, 'tareOut'); t.leg = 8; break;
      case 'm8': wait(1); t.on = 'WB-1'; t.leg = 9; break;
      case 'm9': this.leave(t); this.enter(t, 'seal'); t.stop = t.end; t.go = true; t.there = false; t.leg = 10; break;
      case 'm10': wait(1.2); t.leg = 11; break;
      case 'm11': t.sealed = true; t.armed = 'mid'; this.enter(t, 'away'); this.drive(t, ['E1']); t.leg = 12; break;
      // Limestone
      case 'l0': wait(4); this.enter(t, 'fill'); t.filling = true; t.leg = 1; break;
      case 'l1': t.filling = false; t.load = t.net = 20.5 + this.r() * 2; this.enter(t, 'haulIn'); this.drive(t, ['H0', 'H1']); t.leg = 2; break;
      case 'l2': wait(0.3); t.leg = 3; break;
      case 'l3': this.enter(t, 'tip'); this.drive(t, ['H2']); t.leg = 4; break;
      case 'l4': t.tipping = 1; t.leg = 5; break;
      case 'l5': return;
      case 'l6': t.log = []; t.min = 0; this.enter(t, 'haulOut'); this.drive(t, ['H3', 'H4']); t.leg = 0; this.done.tipped++; break;
      default: t.gone = t.leg === 15 || t.plan === 'material';
    }
  }
  /** The camera reads the plate at the arm. A doubtful one waits for a pair of eyes. */
  scan(t) { const g = (this.yard?.gates || []).find((q) => (q.kind === 'outbound') === (t.plan === 'dispatch')); t.scan = scan(t.plate, t.token || t.id, g?.anprRead, t.played); }
  unsure(t) { if (t.scan?.weak == null || t.scan.by) return false; t.hold = 'plate'; t.eyes = (t.eyes || 0) + DT; if (t.eyes >= (t.played ? 90 : 25)) this.confirm(t.id, 'guard'); return true; }
  /** Somebody says which lorry it is. `by`: 'you' from the page, 'guard' when nobody on the page answered. */
  confirm(id, by = 'you') { const t = this.trucks.find((q) => q.id === id); if (!t?.scan || t.scan.weak == null || t.scan.by) return; t.scan.by = by; if (t.hold === 'plate') t.hold = null; t.dwell = Math.max(t.dwell, 1); }
  /** Play one event: the next lorry called is read wrongly. It is called at once, room or not. */
  play() { this.next1 = true; }
  /**
   * The holding yard. A lorry takes a place in a row for its kind, moves up as the row moves, and is called when lane 1 is free and there is room inside.
   * With every place taken the line stands on the road.
   */
  hold() {
    const Q = this.lanes.Q; for (const t of this.trucks) { if (t.leg !== -2 || t.row) continue; const free = this.rows.filter((r) => r.line.length < r.at.length); const mine = free.filter((r) => r.kind === t.kind); if (t.d < Q.len - 90 || !free.length) break; const r = (mine.length ? mine : free).sort((a, b) => a.line.length - a.at.length - b.line.length + b.at.length)[0]; t.row = r; r.line.push(t); this.path(t, [r.id]); t.y0 = t.route[t.route.length - 1].off; t.stop = -1; }
    for (const r of this.rows) r.line.forEach((t, k) => { const s = t.y0 + r.at[k]; if (s > t.stop + 0.1) { t.stop = s; t.go = true; t.there = false; } });
    if ((this.beat -= DT) > 0) return; this.beat = 1; const t = this.whose(); if (!t) return; if (this.next1) { this.next1 = false; t.played = true; } const by = this.rows.map((r) => r.line[0]).filter((q) => q?.token && q !== t && q.token < t.token); t.row.line.shift(); t.leg = 0; this.enter(t, 'called'); this.path(t, ['I0']); t.stop = t.end; t.go = true; t.there = false; this.calls.unshift({ token: t.token, plate: t.plate, id: t.id, over: by.length }); this.calls.length = Math.min(this.calls.length, 6);
  }
  /** Who goes next: first come, first served in each row, two lorries inside for each open bay of a kind. So nobody is passed by a lorry with the same load. */
  whose() {
    const D = this.trucks.filter((q) => q.plan === 'dispatch'); if (D.some((q) => q.leg === 0 || q.leg === 1) || !this.wb['WB-2'].up) return null; if (this.next1) return this.rows.map((r) => r.line[0]).filter((q) => q?.leg === -1 && q.ready && q.there).sort((a, b) => a.token - b.token)[0] || null; if (D.filter((q) => q.leg > 1 && q.leg < 6).length >= this.bays.length + 3 || D.filter((q) => q.leg > 1 && q.leg < 12).length >= this.bays.length + 8) return null; const room = (k) => { const m = this.bays.filter((q) => q.kind === k); return D.filter((q) => q.kind === k && q.leg > 1 && q.leg < 8).length < (m.filter((q) => q.open).length || m.length) * 2; };
    const l = this.rows.map((r) => r.line[0]).filter((q) => q?.leg === -1 && q.ready && q.there && room(q.kind));
    return l.sort((a, b) => a.token - b.token)[0] || null;
  }
  /** Swap the last lane for a loop that begins on the same deck, keeping the lorry where it stands. */
  rebase(t, id, was, stop) { const e = t.route[t.route.length - 1]; const s = t.L / 2 + 8.2; e.off = t.d - s; t.end = e.off + e.lane.len; t.stop = e.off + stop; for (const z of t.held.keys()) t.held.set(z, e.off + (e.lane.zones.find((w) => w.z === z)?.b ?? 0)); }
  /** The bay this lorry is called to: of its kind, working if any of that kind is, and free. Where the yard is a long way from the gate it is called while the last bags go on the lorry before it. */
  call(t) { if (this.shut && this.yard.trucks.some((q) => q.plate === t.plate)) return null; const mine = this.bays.filter((b) => b.kind === t.kind); const work = mine.filter((b) => b.open); const l = work.length ? work : mine; return l.find((b) => !b.truck && !b.next) || (this.net.real && l.find((b) => !b.next && (b.truck.leg > 7 || b.truck.load > b.truck.order * 0.55))) || null; }

  /* ── One step ────────────────────────────────────────────────────────── */
  step() {
    const T = this.trucks; const occ = this.occ; this.t += DT; for (const k in occ) occ[k].length = 0;
    for (const t of T) { t.pd = t.d; t.podo = t.odo; t.ptip = t.tip; const tail = t.d - t.L; for (const e of t.route) { const a = Math.max(0, tail - e.off); const b = Math.min(e.lane.len, t.d - e.off); if (b > a) { occ[e.lane.id].push({ t, a, b }); for (const w of this.net.fork[e.lane.id] || []) if (a < w[1]) occ[w[0]].push({ t, a, b: Math.min(b, w[1]) }); } } }
    // Areas given up once the tail is out, then granted in the order they were asked for.
    for (const t of T) for (const [z, end] of t.held) if (t.d - t.L > end + 0.5) this.release(t, z);
    this.hold(); const ask = []; for (const t of T) { t.limit = Infinity; this.look(t, ask); }
    for (const q of ask) q.p += Math.min(4, (this.t - q.t.wish) / 60); ask.sort((a, b) => b.p - a.p); for (const q of ask) { if (q.z.every((w) => !this.zones[w.z] || this.zones[w.z] === q.t) && q.t.d + q.room >= q.exit) { for (const w of q.z) { this.zones[w.z] = q.t; q.t.held.set(w.z, w.b); } q.t.wish = 0; q.t.limit = Infinity; } }
    for (const t of T) this.move(t);
    for (const t of T) this.work(t);
    if (T.some((t) => t.gone)) { for (const t of T) if (t.gone) for (const z of [...t.held.keys()]) this.release(t, z); this.trucks = T.filter((t) => !t.gone); }
    this.spawn(); this.gate();
  }
  /** What is ahead: the lorry in front, and the next areas that must be free. */
  look(t, ask) {
    const far = t.d + 60; let room = Infinity; let lead = null;
    for (const e of t.route) { if (e.off + e.lane.len < t.d - 0.01 || e.off > far) continue; for (const o of this.occ[e.lane.id]) { if (o.t === t) continue; const g = e.off + o.a - t.d; if (e.off + o.b > t.d + 0.01 && g < room && g > -4) { room = g; lead = o.t; } } }
    t.room = room; t.lead = lead; const brake = (t.v * t.v) / 2.4 + 6; const need = []; let end = -1; let first = null;
    for (const e of t.route) for (const w of e.lane.zones) { const a = e.off + w.a; const b = e.off + w.b; if (b < t.d - t.L || a >= t.stop - 0.05 || t.held.has(w.z)) { if (t.held.has(w.z) && a < t.stop && b > t.held.get(w.z)) t.held.set(w.z, b); continue; } if (a < t.d - 0.6) continue; if (first == null ? a > t.d + brake + 40 : a > end + t.L + 3) continue; need.push({ z: w.z, a, b }); if (first == null || a < first) first = a; end = Math.max(end, b); }
    if (!need.length) return; first = Math.min(...need.map((w) => w.a)); if (first > t.d + brake + 12) return; t.limit = first - 0.4; if (!t.wish) t.wish = this.t; if (!t.go && !(t.d < t.stop - 0.2)) return;
    const exit = Math.min(t.stop, end + t.L + 2.5); ask.push({ t, z: need, room: room - 2, exit: exit > end ? exit : t.stop, p: t.plan === 'dispatch' && t.leg >= 9 ? 2 : t.leg >= 6 ? 1 : 0 });
  }
  move(t) {
    const stop = Math.min(t.stop, t.limit); const left = Math.max(0, stop - t.d); let v0 = LIMIT.road;
    for (const e of t.route) if (t.d >= e.off - 1e-6 && t.d <= e.off + e.lane.len) { const L = e.lane; v0 = L.v[Math.max(0, Math.min(L.n, Math.floor((t.d - e.off) / L.ds)))]; const m = t.d - 6 - e.off; if (m > 0) v0 = Math.min(v0, L.v[Math.floor(m / L.ds)] + 0.4); }
    const heavy = 1 - Math.min(0.42, t.load / 75); const up = 0.95 * heavy; let a;
    // Follow the lorry ahead: keep two metres and 1.3 seconds.
    if (t.room < 60) { const u = t.lead.rev === t.rev ? t.lead.v : 0; const s = 2 + Math.max(0, t.v * 1.3 + (t.v * (t.v - u)) / (2 * Math.sqrt(up * 1.5))); a = up * (1 - (t.v / v0) ** 4 - (s / Math.max(0.3, t.room - 0.2)) ** 2); } else a = up * (1 - (t.v / v0) ** 4);
    const cap = Math.min(v0 * 1.02, Math.sqrt(2 * 0.85 * left), Math.sqrt(2 * 2.2 * Math.max(0, t.room - 1.2))); let v = Math.max(0, t.v + Math.max(-3, Math.min(a, up)) * DT); if (v > cap) v = Math.max(cap, t.v - 3.2 * DT); if (left < 0.04) v = 0; else if (left < 0.6 && t.room > 2) v = Math.max(v, 0.12);
    let s = v * DT; if (s > left) { s = left; v = 0; } if (s > t.room - 0.6) { s = Math.max(0, t.room - 0.6); v = Math.min(v, s / DT); }
    t.a = (v - t.v) / DT; t.brake = (t.a < -0.35 || v < 0.05) && !(t.dwell > 3 || t.loading); t.v = v; t.d += s; t.odo += t.rev ? -s : s; const drive = v > 0.08; t.min += (DT / 60) * (drive ? 1 : PACE); if (!drive && t.d < t.stop - 0.3) t.stuck = (t.stuck || 0) + DT; else t.stuck = 0;
    if (t.d >= t.stop - 0.05) { t.there = true; t.go = false; } while (t.route.length > 1 && t.route[1].off < t.d - t.L - 4) t.route.shift();
  }
  /** Standing work: read, weigh, load, sheet, tip. */
  work(t) {
    const S = (PACE / 3600) * DT;
    if (t.loading) { const b = t.bay; if (this.shut) return; t.load = Math.min(t.goal, t.load + b.tph * S); b.moved += b.tph * S; if (t.load >= t.goal) { t.loading = false; t.leg = 8; } return; }
    if (t.unloading) { const bulk = t.model === 'trailer'; if (bulk) { t.load = Math.max(0, t.load - 90 * S); if (t.load <= 0) { t.unloading = false; t.leg = 6; } } else this.tilt(t, 'unloading', 6); return; }
    if (t.tipping) { this.tilt(t, 'tipping', 6); return; }
    if (t.sheeting && t.leg === 9) t.sheet = Math.min(1, 1 - t.dwell / ((t.sheeting * 60) / PACE)); if (t.dwell > 0) { t.dwell -= DT; return; } if (t.leg === 10 && t.bay && t.d > 18) { t.bay.truck = null; t.bay = null; }
    if (t.there) { if (t.state === 'road' && t.leg <= 0) this.enter(t, 'queue'); this.arrive(t); } else if (t.state === 'road' && t.leg <= 0 && t.v < 0.4 && t.d > 40) this.enter(t, 'queue');
  }
  /** The ram lifts the body, the load slides out, the body comes down. */
  tilt(t, flag, leg) { const up = t.load > 0; t.tip = up ? Math.min(1, t.tip + DT / 9) : Math.max(0, t.tip - DT / 7); if (up && t.tip > 0.45) t.load = Math.max(0, t.load - ((t.net || 20) / 6.5) * DT); if (!up && t.tip <= 0) { t[flag] = 0; t.leg = leg; } }
  spawn() {
    const free = !this.occ.Q.some((o) => o.a < 20 || (o.a < 40 && o.t.v < 2)); this.next -= DT * this.rate; this.nextM -= DT; if (!free) return; const D = this.trucks.filter((t) => t.plan === 'dispatch'); const wait = D.filter((t) => t.leg < 4.5).length; const jam = !this.wb['WB-3'].up && !this.reroute; const top = Math.max(3, this.target) + (jam ? 9 : 0);
    if (this.shut && !this.pool.length) return; if (this.next <= 0 && wait <= top) { this.dispatch(); this.next = wait < this.target ? 9 : jam ? 60 : 40; } else if (this.nextM <= 0 && this.trucks.filter((t) => t.plan === 'material').length < 3) { this.inbound(); this.nextM = 110 + this.r() * 70; }
  }
  /** Off the bridge: the reading holds until its first axle is over the edge, then falls with each one. */
  leave(t) { t.off0 = [t.on, t.odo]; t.on = null; }
  /** Arms and scale readings, for the drawing and the cards. */
  gate() {
    const A = this.arm; const near = (k) => this.trucks.some((t) => t.armed === k && (k === 'in' ? this.on(t, 'T') < 6 + t.L : k === 'mid' ? (this.on(t, 'M') < 6 + t.L || this.on(t, 'E1') < 6 + t.L) : this.on(t, 'E3') < 6 + t.L)); for (const k in A) { const up = near(k) ? 1 : 0; A[k] += Math.max(-DT / 2.2, Math.min(DT / 1.6, up - A[k])); }
    for (const k in this.scale) { const t = this.trucks.find((q) => q.on === k); const g = t ? null : this.trucks.find((q) => q.off0?.[0] === k); let w = t ? t.tare + t.load : 0; if (g) { const f = 1 - Math.floor(Math.max(0, g.odo - g.off0[1] - (17.4 - g.L) / 2) * 0.62) / Math.floor(g.L * 0.62); if (f <= 0) g.off0 = null; else w = (g.tare + g.load) * f; } this.scale[k] += (w - this.scale[k]) * (1 - Math.exp(-DT * 2.6)); if (t) t.reads = +(this.scale[k] + (Math.abs(w - this.scale[k]) > 0.05 ? Math.sin(this.t * 9) * 0.12 : 0)).toFixed(2); }
  }
  /** Nose position on a lane, or a large number when it is not on it. */
  on(t, id) { const e = t.route.find((q) => q.lane.id === id); return e && t.d >= e.off ? t.d - e.off : 1e9; }

  /** Move on by real seconds; the drawing blends the last two steps. */
  tick(dt) { if (!this.ok) return 0; this.acc = Math.min(1.5, this.acc + dt); while (this.acc >= DT) { this.step(); this.acc -= DT; } return this.acc / DT; }

  /** Where a lorry stands: middle of the front axle and the way it points; a trailer has its own. `u` blends from the last step. */
  pose(t, u, o) {
    const d = t.pd + (t.d - t.pd) * u; const M = MODELS[t.model]; const p = (k, q) => { const s = t.rev ? d - (t.L - k) : d - k; const R = t.route; let e = R[0]; for (let i = 1; i < R.length; i++) if (s >= R[i].off) e = R[i]; return at(e.lane, s - e.off, q); };
    p(M.front, PA); p(M.rear, PB); o.x = PA.x; o.y = PA.y; o.z = PA.z; o.h = Math.atan2(-(PA.z - PB.z), PA.x - PB.x); o.pitch = Math.atan2(PA.y - PB.y, Math.hypot(PA.x - PB.x, PA.z - PB.z)); p(M.front - 0.7, PC); const w = Math.atan2(-(PC.z - PA.z), PC.x - PA.x); o.steer = Math.max(-0.7, Math.min(0.7, Math.atan2(Math.sin(w - o.h), Math.cos(w - o.h)) * 1.15));
    if (M.pin) { const f = (M.pin - M.front) / (M.rear - M.front); const kx = PA.x + (PB.x - PA.x) * f; const ky = PA.y + (PB.y - PA.y) * f; const kz = PA.z + (PB.z - PA.z) * f; p(M.axle, PC); o.kx = kx; o.ky = ky; o.kz = kz; o.kh = Math.atan2(-(kz - PC.z), kx - PC.x); o.kp = Math.atan2(ky - PC.y, Math.hypot(kx - PC.x, kz - PC.z)); }
    o.roll = t.podo + (t.odo - t.podo) * u; o.tip = t.ptip + (t.tip - t.ptip) * u; return o;
  }
  /** Which way it is about to turn: −1 left, 1 right. */
  turning(t) { let q = 0; for (const e of t.route) { const L = e.lane; for (let s = t.d - 7; s < t.d + 13; s += 1.5) { const m = s - e.off; if (m >= 0 && m <= L.len) q += L.k[Math.min(L.n, Math.round(m / L.ds))] * 1.5; } } q *= t.rev ? -1 : 1; return Math.abs(q) < 0.5 ? 0 : Math.sign(q); }
}

/* ── In words, for labels and the card ──────────────────────────────────── */
const t1 = (v) => (Math.round(v * 10) / 10).toFixed(1); const mins = (v) => `${Math.max(1, Math.round(v))} min`;
/** Works minutes each step usually takes. */
const USUAL = { road: 2, queue: 22, called: 2, gate: 3, tare: 4, wait: 18, dock: 3, load: 30, sheet: 6, gross: 5, seal: 4, away: 2 };
/** Give a lorry a stay of `min` minutes: finished steps take their usual time, the step it is in gets the rest. */
function retell(t, min) {
  t.min = min; const n = t.log.length; if (!n) return; const w = t.log.map((e) => USUAL[e.key] || 2); const done = w.slice(0, -1).reduce((s, v) => s + v, 0); const k = Math.min(1, min / (done + (n > 1 ? Math.min(2, w[n - 1]) : 0) || 1)); let at = 0; t.log.forEach((e, i) => { e.t0 = at; if (i < n - 1) { at += w[i] * k; e.t1 = at; } else e.t1 = null; });
}
/** What it is doing now, in a few words. */
export function doing(t) {
  if (t.fixing) return t.again > 0 ? 'Taking bags off, over the order' : 'Topping up, under the order'; if (t.leg === 12.5 || (t.again && t.leg === 11)) return 'Sent back: weight outside tolerance'; if (t.loading) return `Loading ${t1(t.load)} of ${t.order} t`; if (t.unloading) return `Unloading, ${t1(t.load)} t left`; if (t.hold === 'wb3') return 'Held: weighbridge WB-3 is down'; if (t.hold === 'plate') return 'At the arm: plate not sure'; if (t.hold === 'full') return 'Held at the arm: yard full'; if (t.hold === 'bridge') return 'Held at the arm: WB-2 is down'; if (t.leg === 10) return 'Loaded, to the full weighing'; if (t.leg === 4.5) return `Called to ${t.bayId}`;
  return (STEPS[t.plan].find(([k]) => k === t.state) || [0, 'On the move'])[1];
}
/**
 * What the yard's own figures say about one lorry: when it should leave, which bay suits it and why it waits.
 * Rules on the live yard data, no trained model behind them. { total, left, bay, why, cause, act }
 */
export function read(sim, t) {
  if (t.plan === 'limestone') return null; const y = sim.yard || {}; const split = (k) => y.tatSplit?.find((s) => s.stage.toLowerCase().includes(k))?.min || 15; const down = !sim.wb['WB-3'].up; const mine = sim.bays.filter((b) => b.kind === t.kind); const open = mine.filter((b) => b.open);
  if (t.plan === 'material') { const left = { road: 40, queue: 38, gate: 35, grossIn: 32, haulIn: 26, unload: 18, haulOut: 9, tareOut: 6, seal: 3, away: 0 }[t.state] ?? 20; return { total: t.min + left, left, why: t.hold || t.state === 'queue' ? 'Waiting for WB-1, which weighs raw material in and out.' : null }; }
  const speed = t.bay?.tph || (open.length ? open.reduce((a, b) => a + b.tph, 0) / open.length : 100); const fill = (Math.max(0, t.order - t.load) / speed) * 60; const tail = split('gross') + split('invoice'); const wait = split('packer'); const L = t.leg;
  const left = t.sealed ? 0 : L >= 13 ? 3 : L >= 11 ? 6 : L >= 8 ? tail : L >= 6 ? fill + tail : L >= 4 ? wait * (L === 4 ? 1 : 0.4) + fill + tail : split('tare') * (L < 1 ? 1 : 0.4) + wait + fill + tail; const jam = down && !sim.reroute && L < 11 ? 40 : 0;
  // Soonest free bay of its kind.
  const free = mine.map((b) => ({ b, m: (b.truck && b.truck !== t ? (Math.max(0, b.truck.order - (b.truck.leg > 7 ? b.truck.order : b.truck.load)) / b.tph) * 60 + 6 : 0) + (b.next && b.next !== t ? (b.next.order / b.tph) * 60 + 6 : 0) })).filter((q) => q.b.open || !open.length).sort((a, b) => a.m - b.m); const best = free[0];
  const out = { total: t.min + left + jam, left: left + jam, bay: t.bayId && L < 10 ? { id: t.bayId, text: L < 7 ? `Called to ${t.bayId}, ${Math.round(t.bay?.tph || speed)} t/h.` : `At ${t.bayId}, ${Math.round(t.bay?.tph || speed)} t/h.` } : L < 6 && best ? { id: best.b.id, text: best.m < 1 ? `${best.b.id} is free now.` : `${best.b.id}, free in about ${mins(best.m)} at ${Math.round(best.b.tph)} t/h.` } : null, why: null };
  const ahead = sim.trucks.filter((q) => q.kind === t.kind && q.order && q.leg < 6 && (q.token || Infinity) < (t.token || Infinity)).length;
  // The line run forward on paper gives better times than averages do (model/gate.js).
  if (L <= 4 && !jam) { const p = paper(fromSim(sim)).find((q) => q.id === t.id); if (p) { out.left = p.out; out.total = p.total; out.bay = { id: p.bay, text: `${p.bay}, first ${t.kind === 'Bulk' ? 'cement' : 'bag'} in about ${mins(p.load)}.` }; } }
  const c = L < 13 ? causeOf(sim) : null;
  if (t.hold === 'plate') { out.why = `The camera read ${t.scan.text} and is ${t.scan.sure}% sure. No booking has that plate.`; out.cause = 'Plate not sure'; out.act = `Look at the plate. The booking due now is ${t.plate}.`; }
  else if (t.again && L < 13) { out.why = t.fault?.bags ? `The loader counted ${t.order * 20 + t.fault.bags} bags of ${t.order * 20}. The weight alone looks right.` : `Loaded ${Math.abs(t.again * 1000).toFixed(0)} kg ${t.again > 0 ? 'over' : 'under'} the order. Right is 0 to ${(t.order * 5).toFixed(0)} kg over.`; out.cause = 'Weight outside tolerance'; out.act = t.kind === 'Bag' ? 'Check the bag counter on that packer.' : 'Check the cut-off point of the bulk spout.'; }
  else if (c && (c.key === 'bridge' || (L < 6 && c.kind === t.kind))) { out.why = c.text; out.cause = c.name; out.act = c.act; }
  else if (L < 6 && ahead) { out.why = `${ahead} ${t.kind === 'Bulk' ? (ahead === 1 ? 'bulker' : 'bulkers') : ahead === 1 ? 'bag lorry' : 'bag lorries'} ahead for ${open.length} ${open.length === 1 ? 'bay' : 'bays'}. Nothing is broken.`; out.cause = 'Line ahead'; }
  return out;
}
