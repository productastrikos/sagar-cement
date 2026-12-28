// Surface temperatures for the thermal view of the whole plant.
//
// An infrared camera sees the skin of a machine, not the gas or the stone
// inside it. Each part is therefore given the temperature of its outside:
//   measured    a live sensor sits on that surface (bearing, winding, shell)
//   calculated  worked out from a live temperature inside, through the lining
//   typical     the usual value for this kind of machine; there is no sensor
// The page always says which of the three it is.
const AMB = 32;
const sig = (e, id) => { for (const c of e.comps) { const s = c.signals.find((q) => q.id === id); if (s?.v != null) return s.v; } return null; };
/** Skin of a brick-lined or insulated casing around gas at t °C: about 7.5% of the difference gets through. */
const lined = (t) => (t == null ? null : AMB + (t - AMB) * 0.075);
const near = (t, k) => (t == null ? null : AMB + (t - AMB) * k);

/** part → [what, how, typical]. The first value that exists is used; otherwise the typical one. */
const SKIN = {
  kiln: { shell: [(e) => sig(e, 'SHELL_T'), 'measured', 300], burner: [(e) => lined(sig(e, 'CLR_SAT_C')), 'calculated', 108], tyres: [(e) => near(sig(e, 'SHELL_T'), 0.28), 'calculated', 107], inlet: [null, '', 118], bed: [null, '', 230] },
  preheater: { top: [(e) => lined(sig(e, 'PH_C1_TEMP')), 'calculated', 52], mid: [(e) => lined(sig(e, 'MID_T')), 'calculated', 76], bottom: [null, '', 92], calciner: [(e) => lined(sig(e, 'CALC_OUT_T')), 'calculated', 96] },
  cooler: { grate: [null, '', 74], hood: [(e) => lined(sig(e, 'CLR_SAT_C')), 'calculated', 108], breaker: [(e) => sig(e, 'CLR_CLK_EXIT'), 'calculated', 95] },
  vrm: { table: [(e) => near(sig(e, 'EXIT_TEMP') ?? sig(e, 'CM_COAL_OUT_T'), 0.8), 'calculated', 72], rollers: [null, '', 64], classifier: [null, '', 66], gearbox: [null, '', 58] },
  ballmill: { chambers: [(e) => near(sig(e, 'EXIT_TEMP'), 0.82), 'calculated', 92], separator: [null, '', 74], spray: [null, '', 40] },
  silo: { stock: [(e) => near(sig(e, 'CLK_IN_T'), 0.55), 'calculated', 46], aeration: [(e) => near(sig(e, 'CLK_IN_T'), 0.85), 'calculated', 52] },
  baghouse: { bags: [null, '', 78], fan: [null, '', 62] }, whr: { boiler: [(e) => lined(sig(e, 'WHR_GAS')), 'calculated', 54] },
  substation: { trafo: [(e) => near(sig(e, 'WTI'), 0.8), 'calculated', 54], switch: [null, '', 41], apfc: [null, '', 47] },
  compressors: { units: [null, '', 64], header: [null, '', 48] }, coolingtower: { fan: [(e) => sig(e, 'u.cwSupply'), 'measured', 33], basin: [(e) => sig(e, 'u.cwSupply'), 'measured', 33] },
  power: { turbine: [null, '', 82], boiler: [null, '', 64], solar: [null, '', 48] }, solar: { solar: [null, '', 48] }, crusher: { rotor: [null, '', 50], belt: [null, '', 37], analyser: [null, '', 34] },
  packer: { packers: [null, '', 44], dust: [null, '', 41], loader: [null, '', 37] }, stack: { cems: [null, '', 68] }, stockpile: { pile: [null, '', 33], machine: [null, '', 39] }, ccr: { dcs: [null, '', 29], xrf: [null, '', 29] }, office: { hvac: [null, '', 30] }, water: { ponds: [null, '', 28] }, gate: { anpr: [null, '', 34], wb: [null, '', 33] }, pumps: { pumps: [null, '', 35] },
};
/** Hours a body takes to lose most of its heat once the machine has stopped. */
const COOL = { kiln: 9, preheater: 12, cooler: 6, silo: 200 };

/** Skin temperature of every part of one machine. `downH` hours after a stop it has cooled toward the air. */
export function skins(e, downH = 0) {
  const k = Math.exp(-Math.max(0, downH) / (COOL[e.model] || 2.5)); const T = SKIN[e.model] || {};
  return e.comps.map((c) => {
    const brg = c.signals.find((s) => s.id === 'BRG_T' || s.id === 'ROLL_T'); const r = c.part === 'tyres' ? null : brg; const [f, how, typ] = T[c.part] || [null, '', 36]; const v = r ? r.v : f ? f(e) : null;
    return { id: c.id, part: c.part, name: c.name, t: AMB + ((v ?? typ) - AMB) * k, how: v == null ? 'typical' : r ? 'measured' : how, hi: r?.hi ?? (c.part === 'shell' ? 350 : null) };
  });
}
/** The hottest skin of a machine. */
export const hottest = (e, downH) => skins(e, downH).reduce((a, b) => (b.t > a.t ? b : a));
export const cooled = (model, h) => Math.exp(-Math.max(0, h) / (COOL[model] || 2.5));
