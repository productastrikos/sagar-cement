/*
 * What S!a knows about ClinkerIQ. The rule brain answers from this, the tours and the
 * KPI cards on screen; anything else goes to the grounded LLM on our server (rules.data
 * + the `llm` handler in Copilot.js), which answers only from live ClinkerIQ data.
 */
const P = (path, name, short, key, kw, blurb) => ({ path, name, short, key, kw, blurb });

export const KNOWLEDGE = {
  pages: [
    P('/', 'the Multisite overview', 'Overview', 'overview', ['overview', 'multisite', 'multisite overview', 'dashboard', 'home', 'fleet', 'map', 'main screen'], 'Six plants on one map with the AI advisory on top.'),
    P('/executive', 'the Executive summary', 'Executive', 'executive', ['executive summary', 'executive', 'group head', 'cxo', 'group view', 'board view'], 'One page for the Group head: six group KPIs, the AI impact headline, the top three advisories, best and worst plant, and a fleet snapshot (simulated, impact is estimated).'),
    P('/benchmark', 'the Plant benchmark', 'Benchmark', 'benchmark', ['plant benchmark', 'benchmark', 'benchmarking', 'compare plants', 'plant comparison', 'best plant', 'worst plant', 'what good looks like', 'what-if simulator', 'peer group'], 'The six plants side by side on the key measures, the best marked and the furthest behind flagged as a loss, what the best plant does differently, and a what-if simulator (simulated; every effect is an estimate).'),
    P('/advisory', 'the AI advisory', 'Advisory', 'advisory', ['advisory', 'advisories', 'recommendations', 'ai advisory', 'actions'], 'Every recommendation, ranked, with its evidence.'),
    P('/impact', 'AI impact', 'Impact', 'impact', ['impact', 'ai impact', 'how much has ai saved', 'saved', 'savings found', 'rupees per tonne', 'ledger', 'approved savings'], 'What the AI found and what people approved, with rupees per tonne of cement (simulated, estimated).'),
    P('/connectivity', 'Connectivity and data health', 'Connectivity', 'connectivity', ['connectivity', 'data health', 'connectors', 'gateways', 'edge', 'dead letter', 'quarantine', 'pipeline'], 'How lab and plant data reach S!aP, with buffering at the plant edge designed to hold records through a link outage.'),
    P('/lab', 'Lab integration', 'Lab', 'lab', ['lab', 'laboratory', 'instruments', 'xrf', 'xrd', 'samples', 'calorimeter', 'microscope'], 'All seven lab instrument classes, connected.'),
    P('/field', 'Field and vision', 'Field', 'field', ['field', 'vision', 'cameras', 'camera', 'sensors', 'tags', 'kiln shell', 'dcs'], 'Field tags and edge-AI camera features.'),
    P('/genealogy', 'Material genealogy', 'Genealogy', 'genealogy', ['genealogy', 'lineage', 'traceability', 'trace', 'batch', 'unified data'], 'One lineage from limestone pile to cement batch.'),
    P('/quality', 'the Quality workbench', 'Quality', 'quality', ['quality', 'workbench', 'correlation', 'clinker quality', 'free lime page'], 'Clinker parameters correlated with cement strength.'),
    P('/prediction', 'Predict and optimise', 'Prediction', 'prediction', ['prediction', 'predict', 'optimise', 'optimize', 'forecaster', 'what if', 'bis', 'specification'], 'Soft sensor, 28-day forecaster and BIS checks.'),
    P('/energy', 'the Energy scorecard', 'Energy', 'energy', ['energy', 'scorecard', 'green power', 'targets', 'esg'], 'Energy against Sagar’s FY27 and FY30 targets.'),
    P('/power', 'Power automation', 'Power', 'power', ['power', 'power automation', 'maximum demand', 'md', 'single line', 'sld', 'substation'], 'The 15-minute MD predictor and power quality.'),
    P('/dispatch', 'ToD and dispatch', 'Dispatch', 'dispatch', ['dispatch', 'tod', 'time of day', 'tariff', 'tariffs', 'merit order', 'grinding schedule'], 'Merit-order supply and grinding shifts against state tariffs.'),
    P('/efficiency', 'Process efficiency', 'Efficiency', 'efficiency', ['efficiency', 'heat balance', 'false air', 'sectional sec', 'waterfall', 'over grinding'], 'Section-wise SEC, heat balance, false air.'),
    P('/command', 'the Plant command centre', 'Command', 'command', ['command centre', 'command center', 'control tower', 'plant command', 'one plant', 'asset health', 'predictive maintenance', 'maintenance', 'days to failure', 'vibration', 'bearing', 'which machine', 'breakdown', 'floor alerts', 'notify the floor'], 'One plant, every domain: production, quality, energy, utilities, yard and security.'),
    P('/twin', 'the Digital twin', 'Twin', 'twin', ['digital twin', 'twin', '3d', '3d model', 'plant model', 'walk the process', 'how is cement made', 'process flow', 'ai models', 'where is ai', 'zones', 'asset health'], 'The plant as one live 3D model, with material flow, AI models per zone and a 2-hour AI forecast.'),
    P('/utilities', 'Facility and utilities', 'Utilities', 'utilities', ['utilities', 'facility', 'bms', 'hvac', 'compressed air', 'cooling water', 'water', 'fire', 'dg', 'emissions', 'building'], 'Building management and plant utilities: HVAC, compressed air, cooling water, emergency power, water and fire.'),
    P('/yard', 'Yard and logistics', 'Yard', 'yard', ['yard', 'logistics', 'trucks', 'gate', 'weighbridge', 'turnaround', 'stock cover', 'packing'], 'Trucks, weighbridges, packers and stock cover.'),
    P('/fleet', 'Fleet management', 'Fleet', 'fleet', ['fleet management', 'fleet tracking', 'live tracking', 'truck tracking', 'vehicles', 'drivers', 'eta'], 'Live truck tracking on an estimated road-route map (simulated trucks, no GPS feed; click a route for its distance, trips and trucks), dispatch and loading, trip lifecycle, vehicle maintenance and the supervisor inbox (simulated).'),
    P('/fleet/orders', 'Fleet dispatch and loading', 'Fleet dispatch', 'fleet', ['dispatch and loading', 'fleet dispatch orders', 'truck orders', 'cement ready to release', 'ready to release', 'loading bays', 'loading bay', 'loading and cctv', 'bay cameras'], 'Cement that is ready, matched to a destination, a due time and a truck, then every loading bay with a stylised camera view and the load counted (simulated).'),
    P('/fleet/lifecycle', 'Trip lifecycle', 'Fleet lifecycle', 'fleet', ['trip lifecycle', 'trip stages'], 'Every trip from ordered to return, with the delayed stage highlighted (simulated).'),
    P('/fleet/supervisor', 'Fleet supervisor inbox', 'Supervisor inbox', 'fleet', ['supervisor inbox', 'fleet supervisor', 'ask the supervisor', 'supervisor approval', 'approve reply'], 'Questions put to the Fleet supervisor chat: the AI draft and its data, for a supervisor to approve, edit, answer or reject (simulated).'),
    P('/fleet/maintenance', 'Vehicle maintenance', 'Fleet maintenance', 'fleet', ['vehicle maintenance', 'truck maintenance', 'tyre health', 'brake health', 'work orders'], 'Next service, tyre and brake health, breakdown risk, work orders and document expiries (simulated).'),
    P('/sustainability', 'Sustainability: emissions and fuel', 'Sustainability', 'sustainability', ['sustainability', 'emissions and fuel', 'co2 per tonne', 'carbon', 'carbon footprint', 'alternative fuel share', 'how is co2 estimated'], 'Estimated CO₂ per tonne of cement by plant, alternative fuel share, thermal and electrical energy, and the trend (estimated on simulated data).'),
    P('/sustainability/waste', 'Waste management', 'Waste management', 'sustainability', ['waste management', 'waste', 'stack emissions', 'dust emissions', 'waste heat recovery contribution', 'wastewater'], 'Waste used as fuel or raw material by type (RDF, plastic, biomass, industrial), kiln dust, rejected bags, fly ash and slag and captive-plant ash (all estimated on simulated data), waste-heat recovery, stack emissions against limits and wastewater.'),
    P('/sustainability/quality', 'Quality output beside CO₂', 'Quality output', 'sustainability', ['quality output', 'quality and co2', 'quality and sustainability'], 'Strength, free lime and BIS pass rate next to CO₂ per tonne, so quality and sustainability are read together.'),
    P('/sustainability/ideas', 'Process-control ideas', 'Process-control ideas', 'sustainability', ['process control ideas', 'process-control ideas', 'co2 ideas', 'cut co2', 'reduce co2'], 'AI suggestions that cut CO₂ or cost, each with evidence, an estimated effect and a confidence. Recommend only; nothing is applied.'),
    P('/security', 'Security and access', 'Security', 'security', ['security', 'cctv', 'access', 'ppe', 'intrusion', 'perimeter', 'cameras online'], 'Cameras, edge-AI events, PPE and perimeter.'),
    P('/workspace', 'My workspace', 'Workspace', 'workspace', ['workspace', 'my workspace', 'my dashboard', 'pinned'], 'Your own pinned KPIs and views.'),
    P('/platform', 'Platform and architecture', 'Platform', 'platform', ['platform', 'architecture', 'template', 'connectors library', 'models'], 'How S!aP sits above the existing systems, with what works today.'),
  ],

  // Read off the KPI cards on screen (label = start of the card's aria-label).
  kpis: [
    { id: 'output', label: 'Cement output', path: '/', name: 'Cement output', kw: ['cement output', 'production', 'output', 'tpd', 'how much cement'] },
    { id: 'util', label: 'Capacity utilisation', path: '/', name: 'Capacity utilisation', kw: ['utilisation', 'utilization', 'capacity'] },
    { id: 'sec', label: 'Electrical SEC', path: '/', name: 'Electrical SEC', kw: ['electrical sec', 'sec', 'specific electrical', 'power per tonne', 'kwh per tonne'] },
    { id: 'shc', label: 'Thermal SHC', path: '/', name: 'Thermal SHC', kw: ['thermal', 'shc', 'heat consumption', 'kcal'] },
    { id: 'green', label: 'Green power share', path: '/', name: 'Green power share', kw: ['green power', 'renewable share', 'green share'] },
    { id: 'pfcost', label: 'Power & fuel cost', path: '/', name: 'Power and fuel cost', kw: ['power and fuel', 'fuel cost', 'cost per tonne'] },
    { id: 'bis', label: '28-day pass rate', path: '/', name: '28-day pass rate', kw: ['pass rate', 'bis pass', '28 day pass', 'strength pass'] },
    { id: 'fcao', label: 'Free lime in spec', path: '/', name: 'Free lime in spec', kw: ['free lime', 'fcao', 'f cao', 'free lime in spec'] },
    { id: 'complete', label: 'Data completeness', path: '/', name: 'Data completeness', kw: ['completeness', 'data completeness', 'data health'] },
    { id: 'open', label: 'Open advisories', path: '/', name: 'Open advisories', kw: ['open advisories', 'how many advisories'] },
    { id: 'md', label: 'Projected MD', path: '/power', name: 'Projected maximum demand', kw: ['projected md', 'maximum demand', 'contract demand', 'md now'] },
    { id: 'pf', label: 'Power factor', path: '/power', name: 'Power factor', kw: ['power factor', 'pf'] },
    { id: 'tod', label: 'ToD savings', path: '/dispatch', name: 'ToD savings', kw: ['tod savings', 'tariff savings', 'savings available'] },
    { id: 'buffer', label: 'Edge buffer depth', path: '/connectivity', name: 'Edge buffer depth', kw: ['buffer', 'edge buffer', 'buffered'] },
    { id: 'co2t', label: 'CO₂ per tonne (estimated)', path: '/sustainability', name: 'Estimated CO₂ per tonne', kw: ['co2 per tonne', 'carbon per tonne', 'estimated co2', 'emissions per tonne'] },
    { id: 'afshare', label: 'Alternative fuel share', path: '/sustainability', name: 'Alternative fuel share', kw: ['alternative fuel share', 'afr share', 'alternative fuel percent'] },
    { id: 'mae', label: 'Forecast error', path: '/prediction', name: '28-day forecast error', kw: ['forecast error', 'mae', 'model accuracy', 'how accurate'] },
  ],

  glossary: [
    { id: 'siap', name: 'S!aP', kw: ['siap', 's!ap', 'sap platform', 'what is siap', 'astrikos platform'], def: 'S!aP is the Astrikos platform underneath ClinkerIQ: connect, collect, historize, analyse, visualise and advise. It has more than 300 connectors and 25 pre-built models, and sits above the existing DCS, QCX and SAP without replacing anything.', show: { key: 'platform', title: 'Six layers' } },
    { id: 'lsf', name: 'LSF', kw: ['lsf', 'lime saturation', 'lime saturation factor'], def: 'Lime saturation factor: how much lime the raw mix carries against what the silica, alumina and iron can combine with. Around 95 is the target; too high and the meal becomes hard to burn, so free lime climbs.' },
    { id: 'fcao', name: 'Free lime', kw: ['what is free lime', 'free lime mean'], kpi: 'fcao', def: 'Free lime is lime that did not combine in the kiln. 0.5 to 1.5 percent is the working band. High free lime means under-burnt clinker and weaker cement; very low means fuel wasted on over-burning.', show: { key: 'prediction', title: 'Free-lime soft sensor' } },
    { id: 'c3s', name: 'Alite', kw: ['alite', 'c3s', 'c 3 s'], def: 'Alite, C3S, is the clinker phase that gives cement its 1 to 28 day strength. More alite means stronger cement; 55 to 65 percent is the working band.' },
    { id: 'residence', name: 'Residence-time alignment', kw: ['residence time', 'alignment', 'aligned join', 'naive join', 'process lag'], def: 'A 28-day result arrives a month after the clinker was made. S!aP follows the material — raw meal through the silo, kiln and cement mill — so each result is joined to the process window that actually made it. That is why the correlation jumps from about 0.15 to 0.58.', show: { key: 'quality', title: 'Aligned versus naive' } },
    { id: 'saf', name: 'Store-and-forward', kw: ['store and forward', 'buffering', 'edge gateway', 'no data loss', 'lost data'], def: 'Each plant has an edge gateway designed to keep records on local disk while the WAN is down and replay them in order when it returns. This is the design answer to the stalled lab integration. In this demo you can cut the link and watch the buffer fill and drain; power and network failure handling in a real deployment is to be confirmed in the deployment design.', show: { key: 'connectivity', title: 'Edge gateways' } },
    { id: 'dlq', name: 'Dead-letter queue', kw: ['dead letter', 'dlq', 'quarantine', 'held records'], def: 'Records that fail validation — oxide totals, barcodes, plausibility, calorimeter basis, clock — are held in a dead-letter queue for a person to release or discard. They never reach the models and are never silently dropped.' },
    { id: 'bis', name: 'BIS specification', kw: ['bis', 'is 269', 'is 1489', 'is 455', 'specification', 'spec limits'], def: 'Every batch is checked against the Bureau of Indian Standards limits: IS 269 for OPC, IS 1489 for PPC and IS 455 for PSC. OPC 53 needs at least 53 megapascals at 28 days; PPC and PSC need 33.' },
    { id: 'giveaway', name: 'Strength giveaway', kw: ['giveaway', 'over design', 'safety margin'], def: 'Giveaway is how far 28-day strength sits above the release target of BIS plus 3 megapascals. Indian plants often ship 5 to 15 megapascals extra. A reliable forecast lets that margin come down safely, saving clinker.' },
    { id: 'md', name: 'Maximum demand', kw: ['what is md', 'maximum demand mean', 'contract demand mean', 'cmd'], kpi: 'md', def: 'Maximum demand is the highest 15-minute average draw from the grid. Above 100 percent of contract demand the excess is billed at twice the demand charge, and above 120 percent Telangana and Andhra add energy surcharges. S!aP projects the window and warns before it happens.', show: { key: 'power', title: '15-minute MD predictor' } },
    { id: 'tod', name: 'Time-of-day tariff', kw: ['tod tariff', 'time of day', 'peak slot', 'off peak'], def: 'Each state prices power by hour. Peak slots cost about 1 to 2.5 rupees more per unit than solar or off-peak hours. Kilns run all day, but cement mills sit between silos, so their hours can move.', show: { key: 'dispatch', title: '24-hour supply plan' } },
    { id: 'kvah', name: 'kVAh billing', kw: ['kvah', 'power factor billing'], def: 'Telangana, Andhra Pradesh and Odisha bill industry on kVAh, so every 0.01 drop in power factor raises the bill by about 1 percent. Madhya Pradesh bills kWh and rebates up to 7 percent at unity power factor.' },
    { id: 'whrs', name: 'WHRS', kw: ['whrs', 'waste heat', 'waste heat recovery'], def: 'Waste heat recovery turns preheater and cooler exhaust into electricity at about 80 paise a unit — the cheapest power Sagar has. Mattampally, Gudipadu and Jeerabad have it; 9 megawatts is planned at Dachepalli.' },
    { id: 'tsr', name: 'TSR', kw: ['tsr', 'thermal substitution', 'afr', 'alternative fuel'], def: 'Thermal substitution rate: the share of kiln heat from alternative fuels and biomass. Sagar was at 2.35 percent in H1 FY27 against a 15 percent FY27 target.' },
    { id: 'floor', name: 'Notify the floor', kw: ['notify the floor', 'floor alert', 'floor alerts', 'alert the floor', 'alert field staff', 'pa announcement', 'public address', 'variable message sign'], def: 'On a critical or high advisory, a person can choose Notify the floor: pick the area the advisory names, a channel (public address, variable message sign or smart device), and edit the message the AI drafted. A second person with approval rights, the plant manager for their own plant or the Group digital lead, must approve before it is shown as sent, and nobody approves their own alert. Then the demo shows delivery and, a few seconds later, a shift role acknowledging. It is all simulated: no PA, sign or device is connected. Every step is in the audit log and the Floor alerts log on the Plant command centre.', show: { key: 'command', title: 'Floor alerts' } },
    { id: 'co2est', name: 'Estimated CO₂ per tonne', kw: ['what does estimated co2 per tonne mean', 'what is estimated co2 per tonne', 'how is co2 estimated', 'how is co2 per tonne estimated', 'how is co2 per tonne calculated', 'how is the co2 estimated', 'how is co2 calculated', 'how is carbon estimated', 'co2 estimate', 'emission factors', 'carbon estimate'], kpi: 'co2t', def: 'An estimate built from the simulated data: clinker factor times the CO₂ of a tonne of clinker (limestone calcination plus kiln fuel, less what alternative fuels displace), plus electricity per tonne times the CO₂ of the plant’s power mix. The factors are approximate planning values, not audited figures, and the Energy page keeps the reported Scope 1 plus 2 number beside it.', show: { key: 'sustainability', title: 'How this is estimated' } },
    { id: 'peers', name: 'Peer group', kw: ['peer group', 'why compare within type', 'integrated versus grinding', 'compared within'], def: 'On the Plant benchmark, energy, power-and-fuel cost and CO₂ per tonne are compared integrated plant with integrated plant and grinding unit with grinding unit, because a grinding unit makes no clinker. Measures that mean the same everywhere, like utilisation and pass rate, compare all six.' },
    { id: 'redriver', name: 'Red river', kw: ['red river', 'cooler channelling'], def: 'A red river is fine clinker fluidising into a hot stream down one side of the grate cooler. It slows quenching, so alite turns back into belite and strength drops days later. The cooler camera and under-grate pressures flag it 5 to 10 minutes early.' },
  ],

  pitch: 'S!aP ClinkerIQ connects every lab instrument, DCS tag, meter and camera across Sagar’s six plants, read-only. It is designed to keep data receipt stable through outages, correlates clinker with cement strength on true residence time, forecasts 28-day strength on grinding day, and cuts power cost against four state tariffs.',

  chapters: [
    ['full', ['everything', 'whole', 'entire', 'the platform', 'the demo', 'demo', 'tour', 'walkthrough', 'around', 'guided demo', 'full demo']],
    ['fleet', ['fleet management', 'fleet tracking', 'live tracking', 'truck tracking', 'trucks', 'vehicle maintenance', 'trip lifecycle', 'loading bays']],
    ['executive', ['executive summary', 'executive', 'group head', 'cxo']],
    ['benchmark', ['plant benchmark', 'benchmark', 'benchmarking', 'compare plants', 'plant comparison', 'what good looks like', 'what-if simulator']],
    ['sustainability', ['sustainability', 'co2 per tonne', 'carbon', 'waste management', 'process control ideas', 'process-control ideas', 'quality output']],
    ['overview', ['overview', 'multisite', 'dashboard', 'fleet', 'map']],
    ['connectivity', ['connectivity', 'data health', 'broken pipe', 'wan', 'outage', 'gateway']],
    ['lab', ['lab', 'instruments', 'laboratory']],
    ['field', ['field', 'cameras', 'vision']],
    ['genealogy', ['genealogy', 'lineage', 'traceability']],
    ['quality', ['quality', 'correlation', 'workbench']],
    ['prediction', ['prediction', 'forecast', 'what if', 'optimise']],
    ['energy', ['energy', 'scorecard']],
    ['power', ['power', 'maximum demand', 'peak tariff alarm']],
    ['dispatch', ['dispatch', 'tod', 'tariffs']],
    ['efficiency', ['efficiency', 'heat balance']],
    ['advisory', ['advisory', 'recommendations']],
    ['twin', ['twin', 'digital twin', 'asset health', 'predictive maintenance', 'days to failure']],
    ['impact', ['impact', 'ai impact', 'how much has ai saved', 'savings ledger']],
    ['platform', ['platform', 'architecture']],
  ],

  suggest: {
    overview: ['Which plant needs attention first?', 'What is electrical SEC?', 'Show me around'],
    connectivity: ['What happens if the WAN goes down?', 'What is the dead-letter queue?', 'Walk me through this screen'],
    lab: ['Which lab instruments are connected?', 'Why is the XRF drifting at Mattampally?'],
    quality: ['Why does the join matter?', 'What is free lime?', 'What drives 28-day strength?'],
    prediction: ['Which batches are at risk?', 'How accurate is the forecaster?'],
    twin: ['Which machine is closest to failure?', 'What is asset health?'],
    impact: ['How much has AI saved?', 'Which plant has the most impact?'],
    power: ['What is the MD exposure at Dachepalli?', 'What is kVAh billing?'],
    dispatch: ['How much can we save at Dachepalli?', 'Compare the four state tariffs'],
    energy: ['How far are we from the FY27 targets?', 'Which plant has the worst SEC?'],
    fleet: ['Which trucks are running late?', 'Show me the live tracking'],
    executive: ['How much has AI found so far?', 'Which plant is best and worst?'],
    command: ['What does Notify the floor do?', 'Who approves a floor alert?'],
    benchmark: ['Which plant is furthest behind on power and fuel cost?', 'What does the best plant do differently?', 'How is the what-if estimated?'],
    sustainability: ['Which plant has the highest CO₂ per tonne?', 'What does estimated CO₂ per tonne mean?', 'What would cut CO₂ the most?'],
  },

  hello: {
    text: 'Hi, I am S!a. I can take the screen and give the full ClinkerIQ demo, read any figure, open any page, or answer questions about the six plants from live data.',
    examples: ['give me the full demo', 'which plant needs attention first?', 'what is free lime?', 'how much can we save with ToD at Dachepalli?'],
  },
  help: 'I can run the guided demo, read any KPI card, open any screen, explain cement and power terms, and answer questions about the plants, advisories, energy and quality from live ClinkerIQ data.',
  helpChips: ['Give me the full demo', 'Which plant needs attention first?', 'Open power automation'],
  greetChips: ['Give me the full demo', 'What can you do?', 'Which plant needs attention first?'],

  aliases: [
    [/\bclinker ?i ?q\b/g, 'clinkeriq'], [/\bsee ?ah ?p\b|\bsia ?p\b/g, 'siap'], [/\bsee ?ah\b/g, 'sia'], [/\bsagar cement(s)?\b/g, 'sagar'],
    [/\bfree ?line\b/g, 'free lime'], [/\bmatt?am ?pally\b/g, 'mattampally'], [/\bdache ?pally\b|\bdachepalli\b/g, 'dachepalli'], [/\bjeera ?bad\b/g, 'jeerabad'], [/\bjaj ?pur\b/g, 'jajpur'],
    [/\bguddi ?padu\b|\bgudi ?padu\b/g, 'gudipadu'], [/\bbayya ?varam\b/g, 'bayyavaram'], [/\bt o d\b/g, 'tod'], [/\bm d\b/g, 'md'],
  ],
  speech: [[/\bSEC\b/g, 'S E C'], [/\bSHC\b/g, 'S H C'], [/\bXRF\b/g, 'X R F'], [/\bXRD\b/g, 'X R D'], [/\bOPC\b/g, 'O P C'], [/\bPPC\b/g, 'P P C'], [/\bPSC\b/g, 'P S C'], [/\bBIS\b/g, 'B I S']],

  lines: {
    isItReal: 'The plants and their capacities, power assets and tariffs are real public figures. The live values are simulated for this demo, so you can try scenarios safely.',
    miss: ['Let me think about that one.'],
  },

  rules: {
    // Analytical questions go straight to the grounded LLM instead of the narration search.
    data: [({ s, done }) => (/^(why|which|who|where|compare|rank|list|summari[sz]e|explain why|tell me about|give me (a |the )?(summary|brief|status)|what should|what would|what if|recommend|should we|can we|how (much|many) (can|could|do|did|are|is|money|batches|plants)|what('?s| is) (wrong|happening|going on|the status|the issue|the problem|causing))\b/.test(s)
      || /\b(worst|best|highest|lowest|biggest|priorit|root cause|attention first|deal with first)\b/.test(s)
      ? done({ type: 'llm', q: s }) : null)],
  },
};
