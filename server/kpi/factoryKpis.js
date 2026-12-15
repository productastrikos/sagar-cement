// Smart-factory KPIs: buildings & HVAC (BMS), utilities, fire & life safety,
// yard & logistics, security, maintenance and EHS. Each reads its live value
// from the signal core (sim/factory.js); its baseline comes from the same
// site model, so history meets the live value at NOW. All are demo
// assumptions sized from published capacity (domain/site.js ESTIMATED).

const { PLANTS } = require('../domain/plants');
const { nominal, ESTIMATED } = require('../domain/site');
const F = require('../sim/factory');

const INTEG = PLANTS.filter((p) => p.type === 'integrated').map((p) => p.id);

// [id, signal, label, unit, dp, goodUp, kind, th, icon, tone, route, cta, def, source, recs, extra]
const T = [
  /* Buildings & HVAC */
  ['b.zonesInBand', 'zonesInBand', 'Rooms in band', '%', 1, true, 'rate', [95, 88], 'Thermometer', 'accent', '/utilities/hvac', 'Open buildings & HVAC',
    'Share of conditioned rooms (CCR, lab, MCC/VFD rooms, offices) holding their temperature and humidity band, time-weighted.', 'BMS controllers (BACnet/IP) via S!aP edge', ['Check {top} rooms outside band and their AHU status'], { hi: 100 }],
  ['b.labTemp', 'labTemp', 'XRF room temperature', '°C', 1, false, 'rate', [23, 24], 'Thermometer', 'warning', '/utilities/hvac', 'Open buildings & HVAC',
    'Temperature of the XRF/XRD instrument room. Detector gain drifts outside 21–23 °C, so this is a quality KPI as much as a comfort one.', 'BMS room sensor + lab AHU', ['Confirm the lab AHUs at {top} are running before trusting new XRF results']],
  ['b.labRh', 'labRh', 'XRF room humidity', '%RH', 0, false, 'rate', [55, 62], 'Droplets', 'info', '/utilities/hvac', 'Open buildings & HVAC',
    'Relative humidity in the XRF/XRD room; pressed pellets pick up moisture above ~55% RH.', 'BMS room sensor', ['Check dehumidifier and AHU coil at {top}']],
  ['b.ccrTemp', 'ccrTemp', 'CCR temperature', '°C', 1, false, 'rate', [25, 27], 'Thermometer', 'accent', '/utilities/hvac', 'Open buildings & HVAC',
    'Central control room temperature — operators and DCS servers share the room.', 'BMS room sensor', ['Check CCR precision cooling at {top}']],
  ['b.mccTemp', 'mccTemp', 'Hottest MCC/VFD room', '°C', 1, false, 'rate', [32, 36], 'Thermometer', 'warning', '/utilities/hvac', 'Open buildings & HVAC',
    'Temperature of the hottest motor-control / VFD room. Drives derate above ~40 °C heat-sink margin, which trims mill output.', 'BMS room sensors + package-unit status', ['Start standby cooling in the {top} MCC room before the afternoon peak'], { hourFn: F.hourFn('mccTemp') }],
  ['b.hvacKw', 'hvacKw', 'HVAC power', 'kW', 0, false, 'sum', null, 'Fan', 'info', '/utilities/hvac', 'Open buildings & HVAC',
    'Electrical load of chillers, package units and AHUs across the selected plants.', 'Energy meters on HVAC feeders', ['Raise set points by 1 °C in non-critical {top} offices'], { hourFn: F.hourFn('hvacKw') }],
  ['b.cop', 'chillerCop', 'Chiller COP', '', 2, true, 'rate', [4.2, 3.6], 'Snowflake', 'teal', '/utilities/hvac', 'Open buildings & HVAC',
    'Cooling delivered per unit of electricity by the central chillers (higher is better).', 'Chiller plant manager (Modbus)', ['Clean condenser tubes at {top} — COP is below its design curve']],
  /* Compressed air */
  ['u.airP', 'airP', 'Air header pressure', 'bar', 2, true, 'rate', [6.1, 5.8], 'Gauge', 'accent', '/utilities/air', 'Open compressed air',
    'Main compressed-air header pressure. Bag-filter pulse cleaning and packers need at least 6 bar.', 'Header pressure transmitter', ['Find the demand step at {top} before adding a compressor']],
  ['u.airSpec', 'airSpec', 'Air specific power', 'kWh/Nm³', 3, false, 'rate', [0.14, 0.155], 'Zap', 'warning', '/utilities/air', 'Open compressed air',
    'Compressor electricity per normal cubic metre of air delivered. Benchmark 0.11–0.13 kWh/Nm³ at 7 bar.', 'Compressor controllers + flow meter', ['Re-sequence {top} compressors so the VFD unit trims']],
  ['u.airLeak', 'airLeak', 'Air leak load', '%', 1, false, 'rate', [20, 28], 'Wind', 'warning', '/utilities/air', 'Open compressed air',
    'Air flow during no-production windows as a share of normal flow — the plant’s leak load. Good practice is under 15%.', 'Flow meter, shutdown-window analysis', ['Run an ultrasonic leak survey at {top}']],
  ['u.airKw', 'airKw', 'Compressor power', 'kW', 0, false, 'sum', null, 'Cog', 'info', '/utilities/air', 'Open compressed air',
    'Electrical load of the running air compressors.', 'Compressor controllers', ['Check standby units at {top} are not running unloaded']],
  /* Cooling water */
  ['u.ctApproach', 'ctApproach', 'Cooling-tower approach', '°C', 1, false, 'rate', [5.5, 7], 'Waves', 'info', '/utilities/cooling', 'Open cooling water',
    'Cooling-tower outlet temperature minus ambient wet bulb. Rising approach means fouled fill or weak fans.', 'CT RTDs + weather station', ['Inspect fill and fans of the worst tower at {top}'], { hourFn: F.hourFn('ctApproach') }],
  ['u.cwSupply', 'cwSupply', 'Cooling-water supply', '°C', 1, false, 'rate', [34, 36], 'Thermometer', 'warning', '/utilities/cooling', 'Open cooling water',
    'Temperature of cooling water sent to gearboxes, lube systems and the condenser.', 'Header RTD', ['Check gearbox lube temperatures at {top}'], { hourFn: F.hourFn('cwSupply') }],
  ['u.cwCoc', 'cwCoc', 'Cycles of concentration', '×', 1, false, 'rate', [5.5, 6.5], 'Droplets', 'teal', '/utilities/cooling', 'Open cooling water',
    'Dissolved-solids concentration in the basin vs make-up water. Above ~5.5 scaling risk climbs.', 'Basin conductivity analyser', ['Increase blowdown at {top}']],
  ['u.cwPumpKw', 'cwPumpKw', 'CW pump power', 'kW', 0, false, 'sum', null, 'Activity', 'info', '/utilities/cooling', 'Open cooling water',
    'Electrical load of cooling-water circulation pumps.', 'Pump feeder meters', ['Review pump staging at {top} against heat load']],
  /* Emergency power */
  ['u.dgReady', 'dgReady', 'DG readiness', '%', 0, true, 'rate', [99, 75], 'BatteryCharging', 'success', '/utilities/power', 'Open power & DG',
    'Share of standby diesel generators that passed their latest auto-start test and are on auto.', 'DG controllers (Modbus)', ['Re-test the failed DG at {top} today'], { hi: 100 }],
  ['u.dgFuel', 'dgFuel', 'DG diesel stock', '%', 0, true, 'rate', [50, 30], 'Gauge', 'accent', '/utilities/power', 'Open power & DG',
    'Diesel in the DG day tanks and bulk store as a share of capacity.', 'Tank level radar', ['Raise a diesel indent for {top}'], { hi: 100 }],
  ['u.voltUnbal', 'voltUnbal', 'Voltage unbalance', '%', 2, false, 'rate', [1.6, 2], 'AudioWaveform', 'warning', '/utilities/power', 'Open power & DG',
    'Phase-voltage unbalance at the incomer. Above 2% motors run hot and protection can nuisance-trip.', 'Power-quality analyser (IEC 61850)', ['Check single-phase loads and the incomer CTs at {top}']],
  ['u.upsMin', 'upsMin', 'UPS autonomy', 'min', 0, true, 'rate', [30, 20], 'Clock', 'accent', '/utilities/power', 'Open power & DG',
    'Minutes the CCR, lab and fire-panel UPS can carry their loads on battery.', 'UPS SNMP', ['Schedule a battery discharge test at {top}']],
  /* Water & emissions */
  ['u.waterUse', 'waterUse', 'Specific water use', 'm³/t', 3, false, 'rate', [0.22, 0.27], 'Droplets', 'info', '/utilities/water', 'Open water & emissions',
    'Fresh water drawn per tonne of cement.', 'Water flow meters', ['Check cooling-tower blowdown and dust-suppression flow at {top}']],
  ['u.reuse', 'reuse', 'Water recycled', '%', 1, true, 'rate', [88, 80], 'Recycle', 'success', '/utilities/water', 'Open water & emissions',
    'Share of treated STP/ETP water reused in the plant (zero liquid discharge).', 'STP/ETP flow meters', ['Route more STP outlet to dust suppression at {top}'], { hi: 100 }],
  ['u.stpBod', 'stpBod', 'STP outlet BOD', 'mg/L', 1, false, 'rate', [25, 30], 'TestTube', 'teal', '/utilities/water', 'Open water & emissions',
    'Biochemical oxygen demand of treated sewage. Consent limit 30 mg/L.', 'Online BOD analyser', ['Check aeration blowers at the {top} STP']],
  ['u.stackPm', 'stackPm', 'Stack dust (PM)', 'mg/Nm³', 1, false, 'rate', [24, 30], 'Cloud', 'warning', '/utilities/water', 'Open water & emissions',
    'Particulate matter at the main stack from CEMS. CPCB limit 30 mg/Nm³.', 'CEMS (CPCB online portal feed)', ['Inspect bag-filter cleaning at {top}']],
  ['u.nox', 'nox', 'Kiln stack NOx', 'mg/Nm³', 0, false, 'rate', [700, 800], 'Cloud', 'info', '/utilities/water', 'Open water & emissions',
    'Oxides of nitrogen at the kiln main stack. Limit 800 mg/Nm³ for kilns commissioned after 2014.', 'CEMS', ['Review SNCR urea dosing at {top}'], { plants: INTEG }],
  /* Fire & life safety */
  ['s.hydrantP', 'hydrantP', 'Hydrant ring pressure', 'bar', 2, true, 'rate', [7, 6], 'ShieldAlert', 'danger', '/utilities/fire', 'Open fire & life safety',
    'Pressure of the fire hydrant ring main. Must stay above 7 bar per TAC/NBC.', 'Fire panel + pressure switch', ['Check jockey pump cycling and valves at {top}']],
  ['s.detHealth', 'detHealth', 'Fire detectors healthy', '%', 1, true, 'rate', [98.5, 96], 'ShieldCheck', 'success', '/utilities/fire', 'Open fire & life safety',
    'Share of fire detectors reporting normal (not fault or disabled) on the addressable fire panels.', 'Fire alarm panels (Modbus gateway)', ['Clear detector faults in the {top} coal-mill loop first'], { hi: 100 }],
  ['s.impairments', 'impairments', 'Fire-protection impairments', '', 0, false, 'sum', [2, 3], 'AlertTriangle', 'danger', '/utilities/fire', 'Open fire & life safety',
    'Open impairments — fire protection systems out of service under a permit.', 'Permit-to-work register', ['Confirm a fire watch for every {top} impairment']],
  ['s.hotWork', 'hotWork', 'Hot-work permits open', '', 0, false, 'sum', null, 'Flame', 'warning', '/utilities/fire', 'Open fire & life safety',
    'Welding, cutting and grinding permits active right now.', 'Permit-to-work register', ['Check gas tests for {top} hot-work permits']],
  /* Yard & logistics */
  ['y.queue', 'queue', 'Trucks waiting at gate', '', 0, false, 'sum', [12, 25], 'Truck', 'warning', '/yard', 'Open yard & logistics',
    'Trucks queued outside the dispatch gate waiting for a call-in slot.', 'ANPR at Gate 2 + yard app', ['Release call-in slots by packer readiness at {top}']],
  ['y.tat', 'tat', 'Truck turnaround', 'min', 0, false, 'rate', [120, 150], 'Timer', 'warning', '/yard', 'Open yard & logistics',
    'Gate-in to gate-out time for dispatch trucks.', 'ANPR gate events + weighbridge', ['Find the slowest stage at {top} (tare, loading or gross)']],
  ['y.trucksIn', 'trucksIn', 'Trucks inside plant', '', 0, false, 'sum', null, 'Truck', 'info', '/yard', 'Open yard & logistics',
    'Trucks between gate-in and gate-out right now.', 'ANPR gate events', ['Check yard congestion at {top}']],
  ['y.wbUtil', 'wbUtil', 'Weighbridge utilisation', '%', 0, false, 'rate', [80, 92], 'Scale', 'accent', '/yard', 'Open yard & logistics',
    'Busy time of the dispatch weighbridges. Above ~85% a queue forms quickly.', 'Weighbridge software', ['Add a temporary outbound bridge at {top}'], { hi: 100 }],
  ['y.dispatch', 'dispatchT', 'Dispatch rate', 'TPD', 0, true, 'sum', null, 'Boxes', 'accent', '/yard', 'Open yard & logistics',
    'Cement dispatched, as a 24-hour rate from weighbridge gross weights.', 'Weighbridge + SAP SD', ['Compare {top} dispatch to the day plan']],
  ['y.detention', 'detention', 'Detention charges', '₹ lakh/day', 2, false, 'sum', [1.5, 3], 'IndianRupee', 'danger', '/yard', 'Open yard & logistics',
    'Truck detention accruing at ₹1,500 per truck-hour beyond 2 h on site.', 'Yard app + transporter contracts', ['Clear the longest-waiting trucks at {top} first']],
  ['y.cover', 'coverMin', 'Lowest stock cover', 'days', 1, true, 'rate', [5, 3], 'Layers', 'teal', '/yard', 'Open yard & logistics',
    'Days of consumption left for the scarcest inbound material (coal at integrated plants, clinker at grinding units).', 'Stockyard survey + SAP MM', ['Expedite the next {top} rake']],
  /* Security */
  ['x.camOnline', 'camOnline', 'Cameras online', '%', 1, true, 'rate', [97, 92], 'Camera', 'accent', '/security', 'Open security & access',
    'Share of CCTV cameras streaming to the NVR.', 'NVR / VMS health API', ['Check the PoE switch feeding the offline {top} cameras'], { hi: 100 }],
  ['x.aiEvents', 'aiEvents', 'Edge-AI events (24 h)', '', 0, false, 'sum', null, 'ScanLine', 'info', '/security', 'Open security & access',
    'Rule events raised by edge video analytics: PPE, vehicle zone, smoke, intrusion. Scalar events only — no video leaves the plant network.', 'Edge AI boxes (event API)', ['Review repeat {top} PPE events with the area supervisor']],
  ['x.ppe', 'ppe', 'PPE compliance', '%', 1, true, 'rate', [95, 90], 'ShieldCheck', 'success', '/security', 'Open security & access',
    'Share of people seen by edge-AI in PPE zones wearing a helmet and vest.', 'Edge AI boxes', ['Brief {top} packing contractors on PPE'], { hi: 100 }],
  ['x.intrusions', 'intrusions', 'Open intrusion events', '', 0, false, 'sum', [1, 2], 'ShieldAlert', 'danger', '/security', 'Open security & access',
    'Perimeter intrusion events not yet closed by the security team.', 'Edge AI + perimeter sensors', ['Send the quick-response team to {top}']],
  ['x.patrol', 'patrol', 'Patrol compliance', '%', 0, true, 'rate', [92, 85], 'Crosshair', 'accent', '/security', 'Open security & access',
    'Guard-tour checkpoints scanned on time in the last 24 h.', 'Guard-tour system', ['Re-plan the {top} night patrol routes'], { hi: 100 }],
  /* Maintenance & EHS */
  ['m.assetHealth', 'assetHealth', 'Asset health index', '%', 1, true, 'rate', [90, 85], 'Activity', 'accent', '/command', 'Open plant command centre',
    'Weighted condition score of critical rotating equipment (vibration, temperature, lube) — 100 is as-new.', 'Condition monitoring + CMMS', ['Plan inspections for the lowest-scoring {top} assets']],
  ['m.openWo', 'openWo', 'Open work orders', '', 0, false, 'sum', null, 'Cog', 'info', '/command', 'Open plant command centre',
    'Maintenance work orders open in SAP PM.', 'SAP PM', ['Clear {top} work orders older than 30 days']],
  ['h.ltiFree', 'ltiFree', 'Days without LTI', 'days', 0, true, 'rate', null, 'ShieldCheck', 'success', '/command', 'Open plant command centre',
    'Days since the last lost-time injury.', 'EHS register', ['Share the {top} near-miss learnings at the next toolbox talk']],
];

const NOTE = ` Demo assumption: ${ESTIMATED}`;

module.exports = T.map(([id, key, label, unit, dp, goodUp, kind, th, icon, tone, route, cta, def, source, recs, extra = {}]) => {
  const [sd, , lo, hi] = F.SPEC[key];
  const plants = extra.plants || PLANTS.map((p) => p.id);
  const base = Object.fromEntries(plants.map((pid) => [pid, nominal(pid)[key]]));
  const rel = ['hvacKw', 'airKw', 'cwPumpKw', 'trucksIn', 'dispatchT'].includes(key);
  const s = rel ? sd * Math.abs(base[plants[0]]) : sd;
  return {
    id, label, unit, dp, goodUp, kind, grain: 'op', scope: 'all', dims: ['plant'], base, sd: Math.max(s * 1.6, 1e-3), hsd: Math.max(s * 0.6, 1e-3),
    lo: lo ?? (kind === 'sum' ? 0 : undefined), hi: extra.hi ?? hi ?? undefined, th,
    live: (pid) => F.get(pid, key), icon, tone, route, cta, def, source: `${source} · simulated`, recs, domainGroup: route.split('/')[1],
    ...(extra.plants ? { plants: extra.plants } : {}), ...(extra.hourFn ? { hourFn: extra.hourFn } : {}), estimated: NOTE,
  };
});
