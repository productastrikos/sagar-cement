// Short forms and trade words, in plain words: [full name, what it means].
// The key is matched exactly as it is written on screen, capitals included.
export const TERMS = {
  // Energy and heat
  SEC: ['Specific energy consumption', 'Electricity used to make one tonne. Lower is better.'],
  SHC: ['Specific heat consumption', 'Heat used in the kiln to make one kilogram of clinker. Lower is better.'],
  TSR: ['Thermal substitution rate', 'Share of the kiln heat that comes from waste and biomass and not from coal.'],
  AFR: ['Alternative fuels and raw materials', 'Waste, biomass and by-products used in place of coal or limestone.'],
  RDF: ['Refuse-derived fuel', 'Fuel made from sorted household or industrial waste.'],
  WHRS: ['Waste-heat recovery system', 'Boilers and a turbine that make electricity from hot gas the kiln would otherwise throw away.'],
  WHR: ['Waste-heat recovery', 'Making electricity from hot gas the kiln would otherwise throw away.'],
  CPP: ['Captive power plant', 'The plant’s own coal-fired power station.'],
  PLF: ['Plant load factor', 'How much a power plant makes, compared with running at full power all the time.'],
  NCV: ['Net calorific value', 'Useful heat in one kilogram of fuel.'],
  GCV: ['Gross calorific value', 'All the heat in one kilogram of fuel, including the part lost as steam.'],
  PR: ['Performance ratio', 'What the solar panels really make, compared with what the sunlight should give.'],
  'P&F': ['Power and fuel', 'The cost of electricity and fuel together.'],
  VRM: ['Vertical roller mill', 'A mill that crushes material under heavy rollers on a turning table.'],
  ILC: ['In-line calciner', 'A burner chamber before the kiln that does most of the heating work.'],
  'PH fan': ['Preheater fan', 'The big fan that pulls hot kiln gas through the preheater, the tower where the raw meal is warmed.'],
  'ID fan': ['Induced-draught fan', 'The big fan that pulls gas through the kiln and the preheater.'],
  COP: ['Coefficient of performance', 'Cooling delivered for each unit of electricity. Higher is better.'],
  // Electricity
  MD: ['Maximum demand', 'The highest average power drawn from the grid in any 15 minutes of the month. It sets part of the bill.'],
  CMD: ['Contracted maximum demand', 'The power the plant has agreed with the electricity company. Drawing more costs a penalty.'],
  PF: ['Power factor', 'How well the plant uses the current it draws. 1.00 is perfect. A low value means paying for current that does no work.'],
  THD: ['Total harmonic distortion', 'How much the supply is disturbed from a clean wave. High values heat motors and transformers.'],
  'THD-V': ['Voltage harmonic distortion', 'How much the supply voltage is disturbed from a clean wave.'],
  ToD: ['Time of day', 'Electricity has a different price at different hours. Evening peak hours are the most expensive.'],
  kVAh: ['Kilovolt-ampere hour', 'The unit used on the bill in some states. It counts all current drawn, also the part that does no work.'],
  kVA: ['Kilovolt-ampere', 'Total power drawn, including the part that does no useful work.'],
  VFD: ['Variable-frequency drive', 'Electronics that change the speed of a motor, so it uses only the power it needs.'],
  DOL: ['Direct on line', 'A motor switched straight to the supply. It runs only at full speed.'],
  MCC: ['Motor control centre', 'The room with the switches and starters of the motors.'],
  DG: ['Diesel generator', 'The backup generator that starts when the grid fails.'],
  UPS: ['Uninterruptible power supply', 'Batteries that keep computers and alarms on when the power fails.'],
  HT: ['High tension', 'The high-voltage side of the supply.'], EHT: ['Extra-high tension', 'Very high supply voltage, for large plants.'], HV: ['High voltage', 'The high-voltage side of the supply.'],
  'IEC 61850': ['Substation data standard', 'The standard way electrical equipment in a substation shares its readings.'],
  'IEEE 519': ['Harmonics standard', 'The rule that sets how much disturbance is allowed on the supply.'],
  // Chemistry and strength
  'C₃S': ['Alite', 'The part of clinker that gives cement most of its strength in the first 28 days. Higher is stronger.'],
  'C₂S': ['Belite', 'The slow part of clinker. It adds strength only after 28 days.'],
  'C₃A': ['Aluminate', 'The part of clinker that reacts first. Too much makes cement set too fast.'],
  'C₄AF': ['Ferrite', 'The part of clinker with iron. It gives the grey colour and little strength.'],
  'f-CaO': ['Free lime', 'Lime that did not react in the kiln. High means the clinker was not burnt enough.'],
  CaO: ['Lime', 'The main ingredient of clinker, from limestone.'],
  LSF: ['Lime saturation factor', 'Lime in the mix, compared with what the other ingredients can hold. Target is around 95.'],
  'SO₃': ['Sulphur trioxide', 'Shows how much gypsum is in the cement. Gypsum controls how fast it sets.'],
  MgO: ['Magnesia', 'Too much of it can make concrete expand and crack later.'],
  LOI: ['Loss on ignition', 'Weight lost when a sample is heated strongly. Shows water and carbon in it.'],
  SCM: ['Supplementary cementitious material', 'Fly ash or slag that replaces part of the clinker.'],
  OPC: ['Ordinary Portland cement', 'Cement made of clinker and a little gypsum. The number behind it is the strength class.'],
  PPC: ['Portland pozzolana cement', 'Cement in which fly ash replaces part of the clinker.'],
  PSC: ['Portland slag cement', 'Cement in which slag from steel plants replaces part of the clinker.'],
  CC: ['Composite cement', 'Cement with both fly ash and slag in place of part of the clinker.'],
  GGBS: ['Ground granulated blast-furnace slag', 'Fine slag from steel plants, used in place of clinker.'],
  MPa: ['Megapascal', 'The unit of strength. 1 MPa is about the weight of 10 kg on one square centimetre.'],
  Blaine: ['Blaine fineness', 'How finely the cement is ground. Finer cement is stronger sooner, but takes more power.'],
  BIS: ['Bureau of Indian Standards', 'Sets the minimum strength and the other limits that cement sold in India must meet.'],
  'IS 269': ['Indian standard for OPC', 'The rule book for ordinary Portland cement.'], 'IS 1489': ['Indian standard for PPC', 'The rule book for fly-ash cement.'], 'IS 455': ['Indian standard for PSC', 'The rule book for slag cement.'], 'IS 16415': ['Indian standard for composite cement', 'The rule book for cement with fly ash and slag.'],
  // Laboratory
  XRF: ['X-ray fluorescence', 'A lab machine that tells which elements are in a sample, such as lime and silica.'],
  XRD: ['X-ray diffraction', 'A lab machine that tells which crystals are in a sample, such as alite and free lime.'],
  CRM: ['Certified reference material', 'A sample with a known true value. It is used to check that a lab machine reads right.'],
  QC: ['Quality control', 'The check that decides if a result can be used.'],
  TAT: ['Turnaround time', 'Time from start to finish. In the lab: from taking the sample to the result. In the yard: from gate in to gate out.'],
  CV: ['Coefficient of variation', 'How far repeated results spread, as a share of their average. Lower is steadier.'],
  'ASTM C114': ['Lab accuracy standard', 'Sets how far a cement analysis may be from the true value.'],
  NIR: ['Near-infrared', 'Light used to analyse material quickly while it moves on a belt.'], PGNAA: ['Gamma-ray belt analyser', 'Reads the chemistry of the whole belt load as it passes.'],
  // Numbers and models
  'r': ['Correlation', 'How closely two things move together. 0 means no link. 1 or −1 means they always move together.'],
  'R²': ['R squared', 'Share of the ups and downs that the forecast explains. 1 is perfect, 0 is useless.'],
  MAE: ['Mean absolute error', 'How far the forecast is off, on average.'],
  RMSE: ['Root mean square error', 'How far the forecast is off, with big misses counted more.'],
  'σ': ['Standard deviation (sigma)', 'How much a value swings around its average. Lower is steadier.'],
  'std dev': ['Standard deviation', 'How much a value swings around its average. Lower is steadier.'],
  p95: ['95th percentile', '95 of 100 readings are at or below this value.'],
  KPI: ['Key performance indicator', 'A number that shows how well the plant is doing.'],
  // Data and systems
  'S!aP': ['The Astrikos platform', 'The platform under ClinkerIQ. It connects to the plant systems, stores the data, analyses it and gives advice.'],
  DCS: ['Distributed control system', 'The computers in the control room that run the plant.'],
  PLC: ['Programmable logic controller', 'A small industrial computer that controls a machine.'],
  SCADA: ['Supervisory control and data acquisition', 'Screens and software used to watch and control equipment.'],
  OT: ['Operational technology', 'The computers and networks that run machines, kept apart from office computers.'],
  'OPC UA': ['Industrial data standard', 'A safe, common way for machines and computers to share readings. Not to be confused with OPC cement.'],
  Modbus: ['Modbus', 'A simple, old and common way for meters to send readings.'], MQTT: ['MQTT', 'A light way to send readings over a network.'],
  LIMS: ['Laboratory information system', 'The software that stores lab samples and results.'], SAP: ['SAP', 'The business software for orders, stock and maintenance.'], PM: ['Particulate matter', 'Dust in the air or in the gas from a stack.'],
  CCR: ['Central control room', 'The room where operators watch and run the plant.'],
  WAN: ['Wide-area network', 'The link between the plant and the outside, such as the head office or the cloud.'],
  LAN: ['Local network', 'The network inside the plant.'], NTP: ['Network time', 'Keeps all computer clocks the same.'], NVR: ['Network video recorder', 'Stores the camera pictures.'],
  // Environment, water, buildings
  CEMS: ['Continuous emission monitoring system', 'Sensors in the stack that measure dust and gases all the time.'],
  NOx: ['Nitrogen oxides', 'Harmful gases that form in a very hot flame. The law limits them.'], 'NOₓ': ['Nitrogen oxides', 'Harmful gases that form in a very hot flame. The law limits them.'], 'SO₂': ['Sulphur dioxide', 'A harmful gas from sulphur in the fuel. The law limits it.'],
  'CO₂': ['Carbon dioxide', 'The main gas that warms the climate. Cement makes it from limestone and from fuel.'],
  'O₂': ['Oxygen', 'Extra oxygen in the kiln gas often shows that outside air leaks in.'],
  CO: ['Carbon monoxide', 'A gas from incomplete burning. In a coal mill it is an early sign of fire.'],
  CPCB: ['Central Pollution Control Board', 'The authority in India that sets pollution limits.'],
  BOD: ['Biochemical oxygen demand', 'Shows how dirty water still is. Lower is cleaner.'],
  STP: ['Sewage treatment plant', 'Cleans waste water from toilets and kitchens.'], ETP: ['Effluent treatment plant', 'Cleans waste water from the plant.'],
  HVAC: ['Heating, ventilation and air conditioning', 'Keeps rooms at the right temperature and humidity.'], AHU: ['Air handling unit', 'The box with a fan and filter that sends cool air to rooms.'],
  CW: ['Cooling water', 'Water that carries heat away from bearings, oil and the turbine.'],
  'SBTi': ['Science Based Targets initiative', 'Checks that a company’s climate goals are strong enough.'],
  'BEE PAT': ['Perform, Achieve and Trade', 'An Indian scheme that gives each large plant an energy-saving target.'],
  'ISO 50001': ['Energy management standard', 'Shows that a company manages its energy use in an orderly way.'],
  CII: ['Confederation of Indian Industry', 'Publishes the best energy figures of Indian cement plants. Used here for comparison.'],
  // Site and safety
  ANPR: ['Automatic number-plate recognition', 'A camera that reads the plate of a lorry.'],
  PPE: ['Personal protective equipment', 'Helmet, vest, shoes and other safety gear.'],
  LTI: ['Lost-time injury', 'An injury after which a person cannot come to work.'],
  EHS: ['Environment, health and safety', 'The team and rules that keep people and nature safe.'],
  TAC: ['Tariff Advisory Committee', 'Its fire rules are used by insurers in India.'], NBC: ['National Building Code', 'The Indian rules for safe buildings.'],
  ETA: ['Estimated time of arrival', 'When the lorry should arrive.'],
  // Business and units
  TPD: ['Tonnes per day', 'How much is made in 24 hours.'], MTPA: ['Million tonnes per year', 'The size of a cement plant.'], tph: ['Tonnes per hour', 'How much passes in one hour.'],
  FY26: ['Financial year 2025–26', 'April 2025 to March 2026.'], FY27: ['Financial year 2026–27', 'April 2026 to March 2027.'], FY30: ['Financial year 2029–30', 'April 2029 to March 2030.'], H1: ['First half', 'The first six months of the financial year, April to September.'],
  // Seen in tables, tags and small print
  GBFS: ['Granulated blast-furnace slag', 'Sandy slag from steel plants. Ground fine, it replaces part of the clinker.'], CF: ['Continuous flow', 'The type of silo that mixes raw meal while it fills and empties at the same time.'],
  SM: ['Silica modulus', 'Silica compared with alumina and iron in the mix. High makes the mix harder to burn.'], AM: ['Alumina modulus', 'Alumina compared with iron in the mix. It changes how the melt in the kiln behaves.'],
  PSA: ['Particle size analyser', 'A lab machine that measures how fine the powder is.'], PSD: ['Particle size distribution', 'How many fine and coarse grains are in the powder.'], CTM: ['Compression testing machine', 'The press that crushes test cubes to measure strength.'],
  WDXRF: ['Wavelength-dispersive X-ray fluorescence', 'A precise type of XRF lab machine.'], PFTNA: ['Neutron belt analyser', 'Reads the chemistry of the material on a belt.'], ADB: ['Air-dried basis', 'The coal was tested after drying in air, so the value is not that of the coal as delivered.'],
  'OPC DA': ['Older industrial data standard', 'An older way for machines and computers to share readings. It has nothing to do with OPC cement.'], 'OPC HDA': ['Industrial data standard for history', 'A way to read old values from a control system. It has nothing to do with OPC cement.'], 'QCX OPC': ['Data link of the lab software', 'Connects the lab automation software QCX. It has nothing to do with OPC cement.'], QCX: ['QCX', 'A software that runs automatic cement laboratories.'],
  RTSP: ['Camera video stream', 'The usual way a camera sends its picture over a network.'], ERP: ['Business software', 'The software for orders, stock and accounts, such as SAP.'], QM: ['Quality management', 'The part of SAP for quality records.'], BMS: ['Building management system', 'Watches cooling, power, water and fire systems of the site.'],
  EWMA: ['Moving average', 'An average in which newer values count more.'], CSTR: ['Mixing-tank model', 'A calculation that treats the silo as a well-stirred tank.'], RBAC: ['Role-based access', 'What a person can see and do depends on their role.'], DMZ: ['Buffer network', 'A guarded zone between the plant network and the outside.'], TLS: ['Encrypted connection', 'Data is locked on its way, so others cannot read it.'], RTU: ['Modbus over a cable', 'The version of Modbus for simple serial cables.'], GPS: ['Satellite positioning', 'Shows where a lorry is.'],
  ESP: ['Electrostatic precipitator', 'A filter that catches dust with electric charge.'], ZLD: ['Zero liquid discharge', 'All waste water is cleaned and used again. None leaves the plant.'], LHS: ['Linear heat sensing', 'A cable that notices heat at any point along its length.'], RH: ['Relative humidity', 'How much water is in the air, compared with the most it can hold.'], PA: ['Public address', 'The loudspeakers in the plant.'], VRPM: ['Vertical roller pre-grinder', 'A mill that crushes the clinker before the ball mill grinds it fine.'],
  ESG: ['Environment, social and governance', 'How responsibly a company works.'], BRSR: ['Business responsibility and sustainability report', 'A yearly report that large listed companies in India must publish.'], CDP: ['CDP climate rating', 'A yearly score for how openly a company reports its climate data.'], GJ: ['Gigajoule', 'A unit of heat. One tonne of good coal holds about 25 GJ.'],
  TGERC: ['Telangana electricity regulator', 'Sets the electricity prices in Telangana.'], APERC: ['Andhra Pradesh electricity regulator', 'Sets the electricity prices in Andhra Pradesh.'], MPERC: ['Madhya Pradesh electricity regulator', 'Sets the electricity prices in Madhya Pradesh.'], OERC: ['Odisha electricity regulator', 'Sets the electricity prices in Odisha.'], DISCOM: ['Electricity distribution company', 'The company that sells the grid power.'],
  MTP: ['Mattampally', 'Plant with a kiln, in Telangana.'], DCP: ['Dachepalli', 'Plant with a kiln, in Andhra Pradesh.'], GDP: ['Gudipadu', 'Plant with a kiln, in Andhra Pradesh.'], JRB: ['Jeerabad', 'Plant with a kiln, in Madhya Pradesh.'], BYV: ['Bayyavaram', 'Grinding unit, in Andhra Pradesh.'], JJP: ['Jajpur', 'Grinding unit, in Odisha.'], POC: ['Proof of concept', 'A trial version that shows how the system would work.'],
};

/** Units and very common words: explained and clickable, but not underlined, so the pages stay quiet. */
export const UNITS = {
  AI: ['Artificial intelligence', 'Software that learns patterns from data and gives advice. Here, a person always approves.'],
  'kWh/t': ['Kilowatt-hours per tonne', 'Electricity used for one tonne. 1 kWh is one unit on the electricity bill.'],
  'kcal/kg': ['Kilocalories per kilogram', 'Heat used for one kilogram of clinker.'],
  'm²/kg': ['Square metres per kilogram', 'Total surface of one kilogram of cement powder. More surface means finer cement.'],
  'mg/Nm³': ['Milligrams per normal cubic metre', 'Weight of dust or gas in one cubic metre of stack gas.'],
  'kWh/Nm³': ['Kilowatt-hours per normal cubic metre', 'Electricity used to make one cubic metre of compressed air.'], 'Nm³/h': ['Normal cubic metres per hour', 'Air flow, counted at standard temperature and pressure.'],
  mmwc: ['Millimetres of water column', 'A unit for small pressures, such as the suction in a gas duct.'], mbar: ['Millibar', 'A unit for small pressures.'], ppm: ['Parts per million', 'One part in a million parts of gas.'],
  kWh: ['Kilowatt-hour', 'One unit on the electricity bill.'], MWh: ['Megawatt-hour', '1,000 units on the electricity bill.'], MW: ['Megawatt', '1,000 kilowatts of power.'], kW: ['Kilowatt', 'A unit of power.'],
  lakh: ['Lakh', '1 lakh is 100,000. ₹1 lakh is one hundred thousand rupees.'], crore: ['Crore', '1 crore is 100 lakh, or 10 million.'],
};

const all = { ...TERMS, ...UNITS };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const keys = Object.keys(all).filter((k) => k !== 'r').sort((a, b) => b.length - a.length).map(esc).join('|');
const EDGE = '\\p{L}\\p{N}₀-₉';
const RE = new RegExp(`(^|[^${EDGE}])((?:${keys})(?=s?(?![${EDGE}]))|r(?= = ))`, 'gu');

/** Short forms with more than one meaning count only beside these words. */
const ONLY = { PM: /dust|mg\/Nm/i, AM: /\bSM\b/, PA: /broadcast|announce|loud/i };
/** Every known short form in a text: [{ key, at, end }]. "r" counts only as in "r = 0.58". */
export function shortForms(text) {
  if (!text || text.length > 6000) return [];
  const out = []; const re = RE; re.lastIndex = 0; let m;
  while ((m = re.exec(text))) { const at = m.index + m[1].length; if (!ONLY[m[2]] || ONLY[m[2]].test(text)) out.push({ key: m[2], at, end: at + m[2].length }); if (re.lastIndex === m.index) re.lastIndex += 1; }
  return out;
}
export const termOf = (key) => (all[key] ? { key, full: all[key][0], say: all[key][1] } : null);
export const isUnit = (key) => key in UNITS;
export const GLOSSARY = Object.keys(all).sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
