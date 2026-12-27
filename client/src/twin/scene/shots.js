// How each part is shown when someone opens it: where the camera looks, from
// which side, how close, and whether the covers come off. Parts not listed use
// their label point and the machine's usual direction.

/** Machines with something inside worth cutting open. */
export const INSIDE = new Set(['kiln', 'preheater', 'cooler', 'vrm', 'ballmill', 'silo', 'crusher', 'packer', 'compressors', 'power', 'ccr', 'baghouse', 'coolingtower', 'whr']);

/**
 * at     point in the part's own box, 0 to 1 on each axis
 * dir    where the camera stands, seen from that point
 * k      half the height of the picture as a share of the part's diagonal
 * solid  sits outside the casing, so the machine stays closed
 */
const SHOTS = {
  gate: { anpr: { p: [-5, 2.4, 6], dir: [-0.35, 0.14, -1], half: 8.5 }, wb: { p: [-20, 1.7, -11.5], dir: [-0.8, 0.3, -1], half: 6.6 } },
  kiln: {
    burner: { at: [0.76, 0.42, 0.5], dir: [0.12, 0.2, 1], k: 0.24 },
    drive: { at: [0.52, 0.34, 0.8], dir: [0.4, 0.3, 1], k: 0.36, solid: true },
    tyres: { at: [0.045, 0.36, 0.6], dir: [0.45, 0.06, 1], k: 0.11, solid: true },
    inlet: { at: [0.7, 0.78, 0.4], dir: [0.5, 0.25, 1], k: 0.42 },
  },
  cooler: {
    grate: { at: [0.42, 0.4, 0.5], dir: [0.3, 0.5, 1], k: 0.26 },
    fans: { at: [0.5, 0.42, 0.7], dir: [0.5, 0.42, 1], k: 0.3, solid: true },
    hood: { at: [0.2, 0.56, 0.4], dir: [0.3, 0.2, 1], k: 0.26 },
    breaker: { at: [0.4, 0.45, 0.4], dir: [0.55, 0.4, 1], k: 0.42 },
  },
  ballmill: {
    separator: { at: [0.62, 0.55, 0.5], dir: [0.5, 0.25, 1], k: 0.44, solid: true },
    spray: { at: [0.5, 0.5, 0.5], dir: [-0.55, 0.4, 1], k: 0.5, solid: true },
    drive: { at: [0.5, 0.42, 0.5], dir: [0.55, 0.42, 1], k: 0.42, solid: true },
  },
  vrm: { gearbox: { at: [0.5, 0.5, 0.5], dir: [0.75, 0.36, 1], k: 0.42 } },
  crusher: { rotor: { at: [0.42, 0.5, 0.5], dir: [0.45, 0.3, 1], k: 0.42 } },
  packer: { packers: { at: [0.1, 0.45, 0.5], dir: [0.4, 0.5, 1], k: 0.16 }, loader: { at: [0.84, 0.5, 0.6], dir: [0.5, 0.35, 1], k: 0.15 }, dust: { at: [0.72, 0.5, 0.5], dir: [1, 0.6, -0.7], k: 0.22, solid: true } },
  silo: { aeration: { at: [0.45, 0.6, 0.5], dir: [0.5, 0.14, 1], k: 0.34 } },
  power: { turbine: { at: [0.22, 0.35, 0.5], dir: [0.35, 0.5, 1], k: 0.34 }, boiler: { at: [0.5, 0.48, 0.6], dir: [0.5, 0.25, 1], k: 0.42, solid: true }, solar: { at: [0.5, 0.5, 0.55], dir: [0.45, 0.4, 1], k: 0.2, solid: true } },
  substation: { trafo: { at: [0.22, 0.42, 0.45], dir: [0.45, 0.4, 1], k: 0.2 } },
  stack: { cems: { at: [0.5, 0.1, 0.7], dir: [0.45, 0.22, 1], k: 0.17 } },
  ccr: { xrf: { at: [0.5, 0.22, 0.5], dir: [0.35, 0.42, 1], k: 0.42 } },
  baghouse: { bags: { at: [0.5, 0.55, 0.9], dir: [0.4, 0.22, 1], k: 0.3 }, fan: { at: [0.5, 0.45, 0.6], dir: [0.5, 0.35, 1], k: 0.42, solid: true } },
  whr: { boiler: { at: [0.42, 0.5, 0.5], dir: [0.4, 0.22, 1], k: 0.29 } },
  coolingtower: { fan: { at: [0.4, 0.1, 0.74], dir: [-1, 0.3, 0.3], k: 0.2 } },
  solar: { solar: { at: [0.5, 0.5, 0.7], dir: [0.45, 0.4, 1], k: 0.14, solid: true } },
  gdpPower: { turbine: { at: [0.5, 0.5, 0.5], dir: [0.5, 0.75, 1], k: 0.34 } },
  gdpStack: { cems: { at: [0.5, 0.1, 0.7], dir: [-0.45, 0.22, 1], k: 0.2 } },
};

/** Parts whose working pieces stay behind a cover even when the machine is cut open. Like the parts outside a casing, they open on the workbench. */
const COVERED = { vrm: ['gearbox'], crusher: ['analyser'], preheater: ['idfan'], gdpDome: ['aeration'], packer: ['dust'], compressors: ['units', 'header'], power: ['turbine'], ccr: ['dcs', 'xrf'], coolingtower: ['basin'] };

/** On the surveyed site some machines have a neighbour in front of them: look over it. */
export const OVER = { admin: [0.42, 1.25, 0.8] };
/**
 * Views of the gate zone, in the gate's own frame. p = the point looked at, dir = where the camera stands seen from it,
 * half = half the height of the picture in metres. std and real are the two kinds of site; the lanes are the same at both.
 */
const LANES = {
  in: { p: [-9.4, 2.1, 4.6], dir: [0.34, 0.17, -1], half: 4.6 }, mid: { p: [-0.4, 2.1, 4.6], dir: [-0.62, 0.2, -1], half: 4.6 }, out: { p: [7.8, 2.0, 0.6], dir: [0.52, 0.2, 0.9], half: 5.2 },
  cams: { p: [-5, 2.4, 6], dir: [-0.35, 0.14, -1], half: 8.5 }, wb: { p: [-20, 1.7, -11.5], dir: [-0.8, 0.3, -1], half: 6.6 },
};
export const GATE_VIEWS = {
  std: { ...LANES, first: { p: [-23, 2, 19], dir: [-0.5, 0.42, 1], half: 31 }, yard: { p: [-34, 1.5, 37], dir: [-0.6, 0.4, 0.85], half: 17 }, call: { p: [-18.9, 3.0, 27.4], dir: [-0.8, 0.1, 0.75], half: 4.2 } },
  real: { ...LANES, first: { p: [-22, 2, 5], dir: [-0.45, 0.42, 1], half: 27 }, yard: { p: [-46, 1.5, 14.5], dir: [-0.42, 0.4, 1], half: 17 }, call: { p: [-26.1, 3.0, 12.5], dir: [-0.8, 0.1, 0.75], half: 4.2 } },
};
export const shotOf = (eq, part) => (eq.model === 'gate' && part === 'yard' && GATE_VIEWS[eq.real ? 'real' : 'std'].yard) || SHOTS[eq.look]?.[part] || SHOTS[eq.model]?.[part] || null;
/** Opened or closed when a machine, or one part of it, is first selected. */
export function viewOf(eq, part) {
  if (!eq) return 'solid'; const cut = INSIDE.has(eq.model); if (!part) return cut ? 'cut' : 'solid';
  return !cut || shotOf(eq, part)?.solid || (COVERED[eq.look] || COVERED[eq.model] || []).includes(part) ? 'parts' : 'cut';
}
