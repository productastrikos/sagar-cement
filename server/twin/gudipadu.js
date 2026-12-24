// Gudipadu as it stands. Positions and footprints were measured on public
// satellite imagery (0.36 m per pixel) and checked against Sagar's own drone
// film of the plant; heights were read off the film. They are measurements from
// pictures, not Sagar drawings, and good to a few metres.
//
// Measured in metres east (E) and north (N) of 15.0753° N, 77.98115° E, then
// moved into the twin's frame: x = E − 130, z = −N. North is −z everywhere.
//
// `look`  which model the 3D view uses for this machine (client scene/gudipadu*.js)
// `plan`  where the drawing shows a machine that stands far outside the main site
// `lead`  the machine a zone view looks at when the zone is spread over the site

const EN = (e, n) => ({ x: e - 130, z: -n });
const KILN = { len: 53, dia: 3.4, stages: 6, make: 'Promac' };

const PLACE = {
  crusher: { at: { ...EN(400, 715), ry: Math.PI }, plan: EN(262, 172), spec: [['Where', 'At the limestone mine, about 1 km north-east'], ['Shown', 'Closer than it is']] },
  stacker: { at: { ...EN(-73, 314), ry: -Math.PI / 2 }, dims: { len: 292, w: 34, h: 11, mat: 'limestone', stack: -0.31, reclaim: 0.27 }, plan: { ...EN(-73, 174), len: 74 }, lead: true, spec: [['Yard', 'Open, about 317 × 49 m']] },
  rawmill: { at: EN(-19, 13), dims: { r: 4.2, h: 27, mat: 'meal' }, look: 'gdpRawmill' },
  cfsilo: { at: EN(18, -21.5), dims: { r: 8.2, h: 58, mat: 'meal', sectors: 7 }, look: 'gdpBlend' },
  'preheater-K1': { at: EN(18, -1), dims: { stages: KILN.stages, h: 88, w: 17.5, kf: KILN.dia / 4.8, xk: 8.65 }, look: 'gdpTower' },
  'kiln-K1': { at: EN(54, -1) },
  'cooler-K1': { at: EN(94.5, -1), dims: { len: 23, w: 6.5 }, look: 'gdpCooler' },
  coalmill: { at: EN(49, -28), dims: { r: 2.6, h: 19, mat: 'coal', inert: 1 } },
  clksilo: { at: EN(172, 2), dims: { r: 21, h: 15, mat: 'clinker', sectors: 0 }, look: 'gdpDome' },
  'mill-CM1': { at: EN(315, 26), look: 'gdpMill' },
  'silo-CEM-1': { at: EN(368, 42), dims: { r: 8, h: 40, mat: 'cement', sectors: 0 }, look: 'gdpSilo' },
  'silo-CEM-2': { at: EN(367, 11), dims: { r: 7.4, h: 40, mat: 'cement', sectors: 0 }, look: 'gdpSilo' },
  packing: { at: EN(398, 22), dims: { n: 2, w: 34, d: 24, h: 18 }, look: 'gdpPacking' },
  substation: { at: EN(97, -92) },
  compressors: { at: EN(44, -62) },
  firestation: { at: EN(40, -98) },
  cooling: { at: EN(5, -187) },
  water: { at: { ...EN(26, -171), ry: Math.PI / 2 } },
  energy: { at: EN(10.5, -258), look: 'gdpPower', lead: true },
  ccr: { at: EN(84.5, 33), look: 'gdpCcr' },
  admin: { at: EN(34, 44), dims: { w: 42, d: 13, h: 7.5 } },
  stack: { at: EN(7.2, -7.5), dims: { h: 112 }, look: 'gdpStack' },
  gate: { at: EN(382, 455), plan: EN(384, 128) },
};
/** Three things the real plant has as separate machines: the bag house, the waste-heat boilers and the solar field. */
const NEW = {
  rabh: { at: EN(-26, -15), dims: { w: 38, d: 12, h: 24 } },
  whr: { at: EN(124, 21), dims: {} },
  solar: { at: EN(128, -440), dims: { mw: 6 }, plan: EN(190, -248) },
};

/** Put the shared machine list where Gudipadu's machines really are. */
function apply(eqs, { comp, sig, kp, wob, PATH, L }) {
  const out = eqs.map((e) => { const p = PLACE[e.id]; if (!p) return e; const keep = p.spec ? e.spec.filter(([k]) => !p.spec.some(([q]) => q === k)) : e.spec; return { ...e, ...p, dims: { ...e.dims, ...p.dims }, spec: p.spec ? [...keep, ...p.spec] : e.spec }; });
  const put = (after, e) => out.splice(out.findIndex((q) => q.id === after) + 1, 0, e); const pid = 'GDP';
  const feed = L.tags.find((t) => t.code === 'KLN_FEED'); const air = L.tags.find((t) => t.code === 'FALSE_AIR'); const dp = 128 + (air.v - 6) * 3 + wob('GDPbh', 1.5); const c1 = L.tags.find((t) => t.code === 'PH_C1_TEMP');
  put('rawmill', {
    id: 'rabh', zone: 'rawmill', model: 'baghouse', name: 'Kiln & raw-mill bag house', ...NEW.rabh, assetId: null,
    spec: [['Type', 'Reverse-air bag house, eight chambers (from the film)'], ['Cleans', 'Preheater gas after the raw mill'], ['Dust limit', '30 mg/Nm³']],
    comps: [
      comp('bags', 'Filter bags & chambers', [kp('u.stackPm', pid, 'Dust after the bags'), sig('BH_DP', 'Pressure drop across the bags', 'mmwc', dp, 90, 160, { src: 'tag', path: PATH.dcs, sd: 2, basis: 'Rises with false air and bag blinding' })], ['Torn or blinded bags', 'Hot-gas spikes, condensation, worn cages', 'Stack dust rises toward the consent limit; more fan power', 'Isolate the leaking chamber and change its bags; keep gas above the dew point', '1–5 days'], { part: 'bags' }),
      comp('fan', 'Bag-house fan', [sig('BH_KW', 'Fan power', 'kW', 640 * (feed.v / ((feed.nlo + feed.nhi) / 2)) + (air.v - 6) * 9 + wob('GDPbhk', 4), 480, 760, { src: 'tag', path: PATH.mtr, sd: 6, basis: 'Follows gas volume: kiln feed plus false air' })], ['Fan imbalance', 'Dust build-up when bags leak', 'Lower draft, so the raw mill and kiln slow down', 'Clean and balance the impeller in the next stop', '1–4 weeks'], { part: 'fan' }),
    ],
  });
  const en = out.find((e) => e.id === 'energy'); const boiler = en.comps.find((c) => c.id === 'boiler'); const solar = en.comps.find((c) => c.id === 'solar'); en.comps = en.comps.filter((c) => c !== boiler && c !== solar); en.name = 'Captive power plant'; en.spec = [['Captive', en.spec[0][1]], ['Fuel', 'Coal and petcoke'], ['Condenser', 'Air-cooled']];
  if (solar) put('energy', { id: 'solar', zone: 'energy', model: 'solar', name: 'Solar field', ...NEW.solar, assetId: null, spec: [['Capacity', '6 MW'], ['Where', 'South of the boundary wall']], comps: [solar] });
  if (boiler) put('energy', { id: 'whr', zone: 'energy', model: 'whr', name: 'Waste-heat boilers', ...NEW.whr, assetId: null, spec: [['Capacity', '4.35 MW'], ['Heat from', 'Preheater and cooler exhaust'], ['Position', 'Assumed; not visible in the imagery yet']], comps: [{ ...boiler, signals: [...boiler.signals, sig('WHR_GAS', 'Preheater gas to the boiler', '°C', c1.v, c1.nlo, c1.nhi, { src: 'tag', path: PATH.dcs, sd: c1.sd })] }] });
  return out;
}

module.exports = { KILN, apply };
