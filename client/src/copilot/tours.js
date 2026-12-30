/*
 * S!a's guided demo of ClinkerIQ, following the strategy brief's storyline:
 * corporate demo (overview → data foundation → quality) then the energy demo.
 * Targets are found by panel title / button text already on the pages.
 */
import { byText, kpiCard, buildFullTour, ifEnabled } from '@astrikos/sia-copilot';

const panel = (title) => () => { const t = byText('.panel-title', title)(); return t ? t.closest('.astk-panel') : null; };
const btn = (text) => byText('button', text);
// The twin opens on Gudipadu, but a person can pick another site and a plant manager is fixed to theirs: say the one on screen.
const twinSite = () => document.querySelector('.dt-site select')?.selectedOptions[0]?.text || 'the plant';

export const TOURS = {
  overview: {
    title: 'Multisite overview', blurb: 'Six plants, one picture',
    steps: [
      { path: '/', title: 'Six plants, one screen', target: '.map-wrap', optional: true,
        say: 'This is ClinkerIQ for Sagar Cements. All six plants — Mattampally, Dachepalli, Gudipadu, Jeerabad, Bayyavaram and Jajpur — on one live map, coloured by their worst KPI.',
        value: 'One operating picture instead of six plant spreadsheets.' },
      { target: panel('AI Advisory'), title: 'What to deal with first', optional: true,
        say: 'On top, the AI advisory ranks what needs attention across the fleet, and every item shows its evidence. Right now it is flagging an XRF calibration drift at Mattampally and a low-glass slag rake at Jajpur.' },
      { target: kpiCard('Cement output'), click: 'after', title: 'Every number opens up', optional: true,
        say: 'Every KPI card is a door. Let me open cement output.' },
      { target: '.kpi-drawer', title: 'Trend, forecast and breakdown', optional: true, post: (h) => h.escape(),
        say: 'Each drawer shows the trend, a forecast with its 95 percent range, the breakdown by plant, and what the AI recommends — with a branded download.' },
    ],
  },
  command: {
    title: 'Plant command centre', blurb: 'One plant, every domain',
    steps: [
      { path: '/command', title: 'One plant, every domain', target: 'h1',
        say: 'Zooming into one plant: production, quality, energy, buildings, utilities, fire, yard, security and data — each tile shows its worst band, and the AI tells you what to deal with first.' },
      { target: panel('Deal with first'), title: 'AI decides the order', optional: true,
        say: 'This list is ranked by the AI on severity, confidence and rupee impact, so the shift in-charge starts with what matters most.' },
      { target: panel('Floor alerts'), title: 'Notify the floor', optional: true,
        say: 'On a critical or high advisory, Notify the floor drafts a short, calm message for the area it names and the channel you choose. A second person must approve it before it is shown as sent, then the log shows delivery and an acknowledgement. It is all simulated: no PA, sign or device is connected.' },
    ],
  },
  twin: {
    title: 'Digital twin & asset health', blurb: 'The plant as one live AI model, and which machine fails next',
    steps: [
      { path: '/twin', title: 'A live twin of the plant', target: '.twin-story', optional: true,
        say: () => `This is the digital twin of ${twinSite()}. Every zone is coloured from live KPIs, and the moving packets show material flowing from the quarry through the kiln to the trucks.` },
      { target: panel('AI across'), title: 'AI in every zone', optional: true,
        say: 'The violet chips mark where an AI model is running — soft sensors, forecasters, optimisers and vision. This panel counts them and shows the rupees at stake in the advisories they raised.' },
      { target: btn('Walk the process'), click: 'after', title: 'How Sagar makes cement', optional: true,
        say: 'Let me walk the process. At each step the camera flies to the zone and shows what happens there and which AI is helping.' },
      { target: '.twin-walk', title: 'Step by step', optional: true, hold: 6000,
        say: 'Quarry, raw mill, preheater, kiln, cooler, cement mill, silos and dispatch. Where an AI forecast is red, the model is warning about the next two hours — before the operator would see it.' },
      { path: '/command', target: panel('Asset health'), title: 'Asset health: which machine fails next', optional: true,
        say: 'Under maintenance, the asset health panel ranks the riskiest machines — kiln drive, gearboxes, fans, compressors — by vibration, bearing temperature and health score, with an estimated number of days to likely failure and its range. Select one and the twin shows exactly where it sits. All of it is simulated for the demo, and the breakdown costs are estimates.' },
    ],
  },
  utilities: {
    title: 'Facility & utilities', blurb: 'BMS and plant utilities',
    steps: [
      { path: '/utilities', title: 'The systems around the process', target: 'h1',
        say: 'The smart-factory layer: HVAC for the lab, control room and MCC rooms, compressed air, cooling water, diesel gensets, water and emissions, and fire protection — one BMS view, with AI spotting leaks, trips and drifts.' },
      { target: panel('Alarms across utilities'), title: 'Alarms that matter', optional: true,
        say: 'A hot XRF room ruins lab accuracy and a hot MCC room trips drives. The AI links each utility alarm to the process it will hurt.' },
    ],
  },
  connectivity: {
    title: 'Connectivity & data health', blurb: 'Data receipt designed to ride through outages',
    steps: [
      { path: '/connectivity', title: 'The immediate priority', target: 'h1',
        say: 'Data receipt comes first: the earlier integration stalled once raw data reached a server. This screen is that fix.' },
      { target: panel('From instrument to model'), title: 'Nothing silently dropped', optional: true,
        say: 'Every record passes an edge gateway at the plant: disk-backed buffering, validation, unit normalisation, and a dead-letter queue. In this demo the records-lost counter reads zero.' },
      { target: panel('The broken-pipe test'), title: 'Try to lose data', optional: true,
        say: 'Let me prove it. I will cut the Mattampally WAN link for sixty seconds.',
        post: async (h) => { await h.click(btn('Cut the WAN for 60 s')); await h.wait(1200); } },
      { target: panel('Edge gateways'), title: 'Buffering, then replay', optional: true, hold: 3000,
        say: 'Watch the Mattampally gateway: the uplink is down and the buffer climbs on local disk. When the link returns, it replays in order. In this demo nothing is lost; how a real deployment behaves is to be confirmed in the deployment design.' },
      { target: panel('Dead-letter queue'), title: 'Held for review', optional: true,
        say: 'Bad rows — a broken oxide total, a free-text sample name, a preliminary calorimeter result — wait here for a person to release or discard. They never reach the models.' },
    ],
  },
  lab: {
    title: 'Lab integration', blurb: 'Seven instrument classes',
    steps: [
      { path: '/lab', target: panel('Instruments'), title: 'Every lab instrument', optional: true,
        say: 'XRF, XRD, particle size, cross-belt, bomb calorimeter, optical microscope and strength testers — each with its protocol path, latest result and calibration drift.' },
      { target: panel('Cross-belt vs lab XRF'), title: 'Catching XRF drift', optional: true,
        say: 'Here the cross-belt analyser disagrees with the lab XRF at Mattampally by more than 0.4 percent CaO. That is the first sign of calibration drift — before it ever reaches the kiln.' },
    ],
  },
  field: {
    title: 'Field & vision', blurb: 'Sensors and cameras',
    steps: [
      { path: '/field', target: panel('Cameras'), title: 'Cameras as data', optional: true,
        say: 'Field instruments and cameras are connected read-only. Cameras send edge-AI features — shell hotspots, flame shape, cooler bed variance, belt tracking — as tags beside the DCS data.' },
    ],
  },
  genealogy: {
    title: 'Material genealogy', blurb: 'One lineage, quarry to cement',
    steps: [
      { path: '/genealogy', target: panel('Lineage of'), title: 'Quarry to cement', optional: true,
        say: 'This joins raw material, process, lab and field data into one lineage: limestone pile, raw meal, kiln feed, clinker, cement batch and its 28-day result, with the residence time at each hop.' },
    ],
  },
  quality: {
    title: 'Quality workbench', blurb: 'Clinker to cement correlation',
    steps: [
      { path: '/quality', target: panel('Clinker alite vs 28-day strength'), title: 'Aligned versus naive', optional: true,
        say: 'Clinker alite against 28-day strength at Mattampally. Joined on residence time, the correlation is strong. Now watch what a naive timestamp join does.',
        during: async (h) => { await h.wait(2500); await h.click(btn('Naive timestamp join')); await h.wait(3000); await h.click(btn('Residence-time aligned')); } },
      { target: panel('Driver matrix'), title: 'What drives strength', optional: true,
        say: 'The driver matrix shows the physics: alite raises strength, free lime and belite lower it, and dense clinker costs mill power.' },
    ],
  },
  prediction: {
    title: 'Predict & optimise', blurb: 'Forecast and specification',
    steps: [
      { path: '/prediction', target: panel('Free-lime soft sensor'), title: 'Free lime every minute', optional: true,
        say: 'The soft sensor estimates free lime every minute between lab results, and forecasts the next 45 minutes. At Mattampally it is above the 1.5 percent limit because of the XRF drift.' },
      { target: panel('Open batches'), title: '28 days early', optional: true,
        say: 'Every batch gets a 28-day strength forecast on the day it is ground, checked against the BIS minimum. At-risk batches are flagged four weeks before the cube is crushed.' },
      { target: panel('What-if'), title: 'Optimise safely', optional: true,
        say: 'And the what-if shows how much more fly ash a grade can take while staying above the release target — with the clinker and rupee saving.' },
    ],
  },
  energy: {
    title: 'Energy scorecard', blurb: 'Targets and mix',
    steps: [
      { path: '/energy', target: panel('Progress to targets'), title: 'FY27 and FY30 targets', optional: true,
        say: 'Now the energy demo. The scorecard tracks Sagar’s own targets — green power, electrical and thermal energy, thermal substitution and CO2 — plant by plant.' },
    ],
  },
  power: {
    title: 'Power automation', blurb: 'The peak-tariff alarm',
    steps: [
      { path: '/power', target: panel('The peak-tariff alarm'), title: 'Ramp in the peak window', optional: true,
        say: 'At Dachepalli the 30 megawatt captive plant is offline, so every extra megawatt lands on the grid. I will ramp the mills inside the peak window.',
        post: async (h) => { await h.click(ifEnabled(btn('Ramp the mills inside the peak window')), { timeout: 1500 }); await h.wait(1500); } },
      { target: panel('15-minute maximum demand'), title: 'Breach forecast with rupees', optional: true, hold: 2500,
        say: 'The 15-minute predictor projects the window against contract demand. As it heads past 95 percent, S!aP prices the penalty under the Andhra tariff and ranks which mill to shed — a person approves it in the AI advisory.' },
      { target: panel('Single-line diagram'), title: 'Live single-line diagram', optional: true,
        say: 'The single-line diagram is fed by IEC 61850 and Modbus meters: incomer, transformer, both buses, the solar tie-in and every feeder.' },
    ],
  },
  dispatch: {
    title: 'ToD & dispatch', blurb: 'Grinding against the tariff',
    steps: [
      { path: '/dispatch', target: panel('24-hour supply plan'), title: 'Move mill hours, save rupees', optional: true,
        say: 'Kilns run all day, but cement mills sit between silos. Moving four mill-hours out of peak into the cheapest slots shows the saving per day and per year, within mill headroom and silo buffer.' },
      { target: panel('Time-of-day tariffs'), title: 'Four state tariffs', optional: true,
        say: 'All four of Sagar’s states are modelled — Telangana, Andhra Pradesh, Madhya Pradesh and Odisha — with their own slots, billing units and penalties.' },
    ],
  },
  efficiency: {
    title: 'Process efficiency', blurb: 'Where the energy goes',
    steps: [
      { path: '/efficiency', target: panel('Kiln heat balance'), title: 'Heat balance', optional: true,
        say: 'The kiln heat balance splits thermal energy into fixed chemistry and controllable losses — exhaust, cooler, shell radiation and false air — so the team knows where the next kilocalorie comes from.' },
    ],
  },
  advisory: {
    title: 'AI advisory', blurb: 'Every recommendation, ranked',
    steps: [
      { path: '/advisory', target: panel('Deal with these first'), title: 'A person decides', optional: true,
        say: 'Every recommendation names its engine, shows its evidence and waits for a person. Apply it, and it is logged to the audit trail.' },
    ],
  },
  impact: {
    title: 'AI impact', blurb: 'What the AI found, and what people approved',
    steps: [
      { path: '/impact', target: panel('By plant and fleet'), title: 'The AI impact ledger', optional: true,
        say: 'This ledger adds up what the advisory engine has found and what people have approved, plant by plant, with rupees per tonne of cement. Every rupee figure is simulated and estimated, before verification, and each action applied today shows its before-and-now proof. The first approvals in the table are the simulated earlier history the demo starts with, marked as such.',
        value: 'A defensible answer to how much has the AI saved.' },
      { target: panel('By model / engine'), title: 'Which model found it', optional: true,
        say: 'The same impact is split by model and by domain, so you can see whether quality, energy, process or utilities is paying back.' },
    ],
  },
  executive: {
    title: 'Executive summary', blurb: 'The Group head’s one page',
    steps: [
      { path: '/executive', title: 'The Group head’s page', target: 'h1', optional: true,
        say: 'This is the executive summary: six group KPIs across all six plants, then what the AI has found, the three advisories to deal with first, the best and worst plant, and a snapshot of the fleet. Everything on it is simulated, and the rupee figures are estimates.',
        value: 'The whole group on one screen, with every number a click from its source.' },
      { target: panel('AI impact'), title: 'What the AI has found', optional: true,
        say: 'Found is what the advisory engine has identified per month, approved is what people have applied. These are estimates before verification; the AI impact page shows them by plant and engine.' },
      { target: panel('Best and worst plant'), title: 'Best and worst plant', optional: true,
        say: 'Two measures, electrical energy per tonne and capacity utilisation, with the best and worst plant for each. Plants differ in type, so the comparison is a prompt to look, not a verdict.' },
    ],
  },
  fleet: {
    title: 'Fleet management', blurb: 'Trucks, trips and loading (simulated)',
    steps: [
      { path: '/fleet', title: 'Every truck on one map', target: '.truck-map', optional: true,
        say: 'This is fleet management. Cement trucks and inbound material tippers drive along estimated road routes from the six plants, coloured green on time, amber at risk, red late. A thicker line means more trips in the last 24 fleet hours. Click a truck or a route and the panel beside the map gives its distance, recorded trips, average duration and the trucks on it. Everything here is simulated: the drivers, plates and positions are fictional, the road distances are estimates from a routing engine, and there is no GPS feed.',
        value: 'One live picture of what is on the road, and what will be late.' },
      { target: panel('Trips'), title: 'ETA and delay risk', optional: true,
        say: 'Each trip shows the cement grade, tonnes loaded, destination, a predicted arrival with its range, and the delay risk against the promised time. Select a truck for its driver, load and lifecycle, or use View trips on a route to see just that lane.' },
      { path: '/fleet/orders', target: panel('Ready to release'), title: 'Dispatch: cement that is ready', optional: true,
        say: 'Dispatch and loading is one tab. At the top, orders come from cement that is actually ready, by plant and grade. Each is matched to its destination, a due time and the best free truck.' },
      { path: '/fleet/orders', target: panel('loading bays'), title: 'Loading bays', optional: true,
        say: 'Below the orders, one tile per loading bay with a stylised camera view, the order it is filling, and the tonnes or bags counted against the target. These are drawn views, not video.' },
      { path: '/fleet/lifecycle', target: panel('Where the trips are'), title: 'Where trips lose time', optional: true,
        say: 'Every trip runs from ordered to return. A stage that runs long is highlighted, so you can see whether time is lost at the gate, the weighbridge, loading or on the road.' },
      { path: '/fleet/maintenance', target: panel('Vehicles'), title: 'Vehicle maintenance', optional: true,
        say: 'Next service, tyre and brake health, breakdown risk, open work orders and document expiries, with the riskiest trucks first.' },
      { path: '/fleet/supervisor', target: panel('Waiting for a supervisor'), title: 'Ask the fleet supervisor', optional: true,
        say: 'Anyone can ask the Fleet supervisor chat about a truck, a trip or the fleet. An AI drafts the answer from the fleet data, but the person asking sees nothing until a supervisor approves it, edits it, answers in their own words or rejects it with a reason. Every decision is in the audit log. The inbox opens with a few sample questions, marked Simulated history, and two waiting for a decision.' },
    ],
  },
  benchmark: {
    title: 'Plant benchmark', blurb: 'Six plants side by side',
    steps: [
      { path: '/benchmark', title: 'Six plants, one table', target: panel('Plant comparison'), optional: true,
        say: 'This is the plant benchmark. The six plants sit side by side on the key measures. The best plant in its group is marked best, and the one furthest from it carries the loss marker with its gap. Grinding units make no clinker, so energy, cost and CO₂ compare within each type. Everything is simulated.',
        value: 'Which plant is ahead, which is behind, and by how much, at a glance.' },
      { target: panel('What good looks like'), title: 'What the best plant does differently', optional: true,
        say: 'For each gap, the AI lists which operating parameters differ, such as alternative fuel share, false air or power factor, and recommends moving the best plant’s practice across. Each recommendation shows the two values, an estimated effect in rupees or kilowatt-hours, and a confidence. Where the data cannot explain a gap, it says so instead of guessing.' },
      { target: panel('What-if simulator'), title: 'Try a change safely', optional: true,
        say: 'Pick a plant and move an input the simulation already models, and you see the estimated effect on cost, electrical energy and CO₂ per tonne. The assumptions are on screen, nothing is written to any plant, and Reset returns every input to today’s value.' },
    ],
  },
  sustainability: {
    title: 'Sustainability', blurb: 'CO₂, fuel, waste and quality together (estimated)',
    steps: [
      { path: '/sustainability', title: 'CO₂ per tonne by plant', target: panel('CO₂ per tonne of cement'), optional: true,
        say: 'This is sustainability. CO₂ per tonne of cement is estimated for each plant from its clinker factor, kiln fuel mix and power mix, with the factors shown on the page. It is an estimate on simulated data, shown beside the Energy page’s reported Scope 1 plus 2 figure.',
        value: 'See where the CO₂ comes from: the limestone, the kiln fuel or the power.' },
      { path: '/sustainability/waste', title: 'Waste and alternative fuels', target: panel('Waste used as fuel'), optional: true,
        say: 'Waste management shows the waste co-processed in the kiln by type, kiln dust and rejected bags, fly ash and slag, captive power plant ash, waste-heat recovery, stack emissions against their limits and wastewater. The tonnes are estimates on simulated data: the totals come from the simulation and the split by type uses approximate planning shares.' },
      { path: '/sustainability/quality', title: 'Quality beside CO₂', target: panel('Quality and CO₂ side by side'), optional: true,
        say: 'Strength, free lime and the BIS pass rate sit next to CO₂ per tonne, so lower carbon is never bought with weaker cement without anyone noticing.' },
      { path: '/sustainability/ideas', title: 'Process-control ideas', target: panel('ideas'), optional: true,
        say: 'Last, AI suggestions that cut CO₂ or cost, each with its evidence, an estimated effect and a confidence. They only recommend. Nothing is applied automatically.' },
    ],
  },
  platform: {
    title: 'Platform & architecture', blurb: 'What each block does, and what works today',
    steps: [
      { path: '/platform', target: panel('Architecture'), title: 'What each block does', optional: true,
        say: 'This is the architecture. Each block says what it does and carries a chip: Live works in this app today, Simulated works but runs on simulated data, Planned is not built yet. S!aP sits above the existing DCS, QCX and SAP, read-only at the OT boundary, and nothing writes back to the DCS.' },
    ],
  },
};

// The guided demo keeps its storyline; the Executive, Fleet, Benchmark and Sustainability chapters are offered on their own, after it.
const FULL_ORDER = ['overview', 'command', 'twin', 'impact', 'utilities', 'connectivity', 'lab', 'field', 'genealogy', 'quality', 'prediction', 'energy', 'power', 'dispatch', 'efficiency', 'advisory', 'platform'];
export const TOUR_ORDER = [...FULL_ORDER, 'executive', 'fleet', 'benchmark', 'sustainability'];

export const FULL_TOUR = buildFullTour({
  tours: TOURS,
  order: FULL_ORDER,
  title: 'ClinkerIQ guided demo',
  intro: { path: '/', title: 'Welcome', target: 'h1', say: 'Welcome to S!aP ClinkerIQ. I will drive from here. Pause me, step back, jump to a chapter, or just ask a question at any time.' },
  outro: { path: '/', title: 'Summary', target: 'h1', say: 'That is S!aP for Sagar Cements: a live digital twin with AI in every zone, smart-factory utilities and BMS, stable lab and plant data, clinker-to-cement quality on true residence time, strength forecast on grinding day, and power cost optimised against four state tariffs. Ask me anything about the plants.' },
});

const KEY_FOR = { '/': 'overview', '/command': 'command', '/twin': 'twin', '/impact': 'impact', '/utilities': 'utilities', '/connectivity': 'connectivity', '/lab': 'lab', '/field': 'field', '/genealogy': 'genealogy', '/quality': 'quality', '/prediction': 'prediction', '/energy': 'energy', '/power': 'power', '/dispatch': 'dispatch', '/efficiency': 'efficiency', '/advisory': 'advisory', '/platform': 'platform', '/fleet': 'fleet', '/executive': 'executive', '/benchmark': 'benchmark', '/sustainability': 'sustainability' };
export function tourKeyForPath(pathname = '/') {
  return KEY_FOR[`/${pathname.split('/')[1] || ''}`] || 'overview';
}

const PROMPTS = {
  full: 'Take control of my screen and give me the full ClinkerIQ demo.',
  overview: 'Walk me through the multisite overview.',
  command: 'Show me the plant command centre.',
  twin: 'Show me the digital twin and where AI helps.',
  utilities: 'Show me the facility and utilities.',
  connectivity: 'Show me how data receipt is stabilised.',
  lab: 'Show me the lab integration.',
  field: 'Show me the field sensors and cameras.',
  genealogy: 'Show me the material genealogy.',
  quality: 'Show me the clinker-to-cement correlation.',
  prediction: 'Show me prediction and optimisation.',
  energy: 'Walk me through the energy scorecard.',
  power: 'Show me the peak-tariff alarm.',
  dispatch: 'Show me the ToD dispatch savings.',
  efficiency: 'Show me process efficiency.',
  advisory: 'Show me the AI advisory.',
  impact: 'Show me the AI impact.',
  platform: 'Show me the platform architecture and what is live.',
  fleet: 'Show me fleet management and the live trucks.',
  executive: 'Show me the executive summary.',
  benchmark: 'Show me the plant benchmark.',
  sustainability: 'Show me sustainability and CO₂ per tonne.',
};

export const TOUR_CONFIG = { tours: TOURS, order: TOUR_ORDER, full: FULL_TOUR, keyForPath: tourKeyForPath, prompts: PROMPTS };
