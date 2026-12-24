// The level below a component: what it is built from, down to its bolts, and
// how each piece fails. One line per piece:
//   id | name | how many | typical build | how it fails | why < why < root cause | how to confirm | what to do | signals that point to it
// A signal is written with the direction that is bad: VIB+ means high vibration.
//
// These are typical builds and failure modes for each type of machine, written
// from general engineering practice. They are not Sagar's drawings: sizes, makes
// and torques are to be replaced with the plant's own bill of materials. The page
// says so. Bolt torques are the usual dry values for the grade.
const A = {
  hammer: ['Impact crusher rotor', `
rotor|Rotor body|1|Cast steel, welded discs, balanced to G6.3|Cracked weld at a hammer pocket|Impact load cycles at the weld toe < Tramp metal passed the magnet < Metal detector set too high or bypassed|Dye-penetrant test of every pocket at the shutdown|Gouge, weld with preheat, rebalance; 3 days|CR_KW+
hammers|Hammers (blow bars)|8|High-chrome iron or Mn steel with ceramic insert|Worn past the turning line|Silica in the limestone cuts the edge < Bench with high free silica fed alone < Quarry plan does not blend by silica|Measure the profile with a gauge, weigh each hammer|Turn the hammers, then replace the set as weight-matched pairs; 1 shift|CR_KW+ CR1_TPH-
wedges|Clamping wedges & bolts|16|Forged wedge, M36 grade 10.9, about 3,500 Nm|Loose wedge, hammer shifts|Bolt lost its preload < Not re-torqued after the first 8 hours < No re-torque step in the job card|Hammer test and torque check on a cold rotor|Clean the seat, new bolts, torque in two passes|CR_KW+
shaft|Rotor shaft|1|Alloy steel 42CrMo4, keyed|Fretting under the bearing|Loose inner ring < Sleeve not driven up far enough < Clearance not measured when it was fitted|Compare bearing clearance with the fitting record|Remount the bearing on a new sleeve|CR_KW+
bearing|Spherical roller bearings|2|Double-row, taper bore, grease lubricated|Spalling of the outer ring|Grease film too thin < Dust in the grease < Labyrinth seal not purged each shift|Vibration envelope at the ball-pass frequency; grease sample|Purge grease now; change the bearing in the next stop, 24 h|CR_KW+
bars|Impact plates & grate bars|24|Mn steel liners on hinged aprons|Gap too wide, coarse product|Plates worn evenly < Gap not reset after hammer change < No product-size check after the job|Lead-wire gap check; 90 mm sieve on the belt sample|Reset the gap to the size target|CR1_TPH-
housing|Housing & wear liners|1|Fabricated shell, AR400 liners|Liner bolt sheared, dust leak|Liner lifts and hammers the bolt < Nut not locked < Spring washers reused|Look for dust trails and count the liner bolts|New bolt with lock nut, seal weld|CR_KW+
coupling|Fluid coupling|1|Filled with 32-grade oil, fusible plug 140 °C|Plug melts, crusher stops|Slip heats the oil < Crusher started under load < Feed interlock bypassed|Check oil level and plug; read the start log|Refill, new plug, restore the interlock|CR_KW+`],
  pgnaa: ['Cross-belt neutron analyser', `
source|Neutron source (Cf-252)|1|Sealed capsule, half-life 2.65 years|Counts fall, noise rises|Source has decayed < Replacement not ordered in time < Licence lead time (AERB) not planned|Compare the count rate with the decay curve|Order the replacement 6 months ahead|PGNAA1_LSF- PGNAA1_CAO-
detector|Gamma detectors (NaI)|2|Crystal with photomultiplier tube, held at constant temperature|Spectrum drifts|Tube gain moves with temperature < Heater or fan has failed < Cabinet not on the preventive plan|Watch the hydrogen peak position in the spectrum|Repair the heater, run the standard block|PGNAA1_LSF- PGNAA1_CAO-
shield|Shielding blocks|6|Borated polyethylene and steel|Dose above the limit at the frame|Block shifted after belt work < Not put back in order < No radiation survey after the job|Survey meter reading at 1 m by the radiation officer|Refit the blocks, repeat the survey|
frame|Belt tunnel & slide|1|Wear-resistant plastic slide|Belt rubs, bed height wrong|Belt runs off centre < Idler ahead is seized < Idler walk-round missed|Look at the slide for scoring|Replace the idler, centre the belt|PGNAA1_LSF-
moisture|Microwave moisture gauge|1|Transmitter and receiver across the belt|Dry-basis chemistry is wrong|Horn face coated with fines < Air purge blocked < Instrument air wet|Compare with an oven-dry sample|Clean the horn, restore the purge|PGNAA1_CAO-
electronics|Analyser cabinet|1|Multichannel analyser, PLC link|Stale values reach raw-mix control|Network link drops < Switch overheats < Cabinet fan filter blocked|Check the time stamp of the last value|Clean the filter; hold the raw mix on the last lab value|PGNAA1_LSF-
standard|Calibration block|1|Sealed reference of known lime and silica|Bias against the laboratory|Not run after the belt speed changed < Speed input not linked < Commissioning step missed|Run the block for 10 minutes and compare|Recalibrate; check the bias weekly|PGNAA1_LSF- PGNAA1_CAO-`],
  belt: ['Belt conveyor station', `
belt|Belt (steel-cord)|1|ST 1600, covers 12 + 6 mm, abrasion grade|Lengthways rip|Sharp lump jams at the chute < Skirt gap too wide < Skirt not adjusted after liner change|Rip-detector loop test; look for edge fray|Stop, vulcanise 1.2 m, reset the skirt; 12 h|BELT_V-
cords|Steel cords|72|Zinc-coated 5 mm cords in cushion rubber|Broken cords at a splice|Splice corrodes < Water enters through a cover cut < Cuts not patched|Magnetic cord scan of every splice|Renew the splice|BELT_V-
troughing|Troughing idlers|3 a set|35° set, 159 mm rollers, sealed bearings|Seized roller cuts the belt|Bearing full of dust < Labyrinth seal failed < Rollers past their 40,000 h life|Thermal camera or acoustic walk along the belt|Change the roller; 20 min|BELT_V-
impact|Impact idlers|5|Rubber-disc rollers under the chute|Discs worn, belt cover gouged|Lumps fall too far < Rock box empty < Chute design|Measure the drop, look at the cover under the chute|Change the rollers, build up the rock box|
pulley|Drive pulley & lagging|1|Ceramic lagging, 15 mm|Belt slips|Lagging smooth or wet < Scraper water carried over < Take-up weight too light|Compare belt speed with pulley speed|Re-lag, reset the take-up|BELT_V-
bearing|Plummer-block bearings|2|Spherical roller, split housing|Overheats|Over-greased < Grease gun has no meter < Quantity not on the route card|Thermal reading 80 °C or more|Open the drain, run in, set the quantity|BELT_V-
scraper|Belt scrapers|2|Tungsten-carbide primary and secondary|Carry-back builds under the belt|Blade worn or lost pressure < Tension spring slack < Not on the weekly round|Look for spillage under the return side|Re-tension, new blade|
switch|Pull-cord & drift switches|1 set|Both sides, every 50 m|Does not trip|Cable slack or corroded lever < Not tested on load < Monthly safety test skipped|Pull test with the belt running empty|Repair before the belt runs again|
bolts|Frame bolts|8|M20 grade 8.8, about 410 Nm|Frame shifts, belt wanders|Vibration loosens the nut < No spring washer or lock nut < Site-made replacement|Torque check, paint marks|New bolts with lock nuts, mark them|BELT_V-`],
  reclaimer: ['Stockpile reclaimer', `
harrow|Harrow rake|1|Steel frame with teeth, sweeps the pile face|One layer is taken, not all|Harrow angle does not match the pile < Wet material stands steeper < Angle not reset after rain|Watch the face: it should slide evenly|Reset the angle; slow the sweep|q.lsfSigma+ SLAG_MOIST+
chain|Scraper chain|1|Forged links, 315 mm pitch|Chain stretched, jumps|Pins and bushes wear < Dry running < Auto-lubricator empty|Measure 10 links against new length|Shorten or change the chain|
blades|Scraper blades|42|Hardened edge, bolted|Blade bent or missing|Hits a boulder or tramp steel < Crusher grate bar missing < Magnet not checked|Count and look at the return side|Change the blade, find the steel|
bladebolts|Blade bolts|84|M24 grade 10.9, about 1,000 Nm|Sheared|Overload on one blade < Neighbour blades missing < Run on with gaps|Look for bright metal at the hole|New bolts, all blades back|
sprocket|Drive sprocket|1|Segmented, induction-hardened teeth|Hooked teeth|Worn chain rides high < Chain kept past 2% stretch < No measurement plan|Tooth template|Change segments with the chain|
rails|Travel wheels & rails|4|Hardened wheels on A75 rail|Flange wear|Rail out of gauge < Foundation has settled < No yearly survey|Measure the gauge every 10 m|Pack and align the rail|
layers|Chevron layers|400+|Thin layers laid along the pile, cut across when reclaimed|Poor blending|Too few layers < Pile built too fast < Stacker speed raised to clear trucks|Layer count from belt tonnes and stacker passes|Rebuild to at least 400 layers|q.lsfSigma+ SLAG_GLASS- SLAG_MOIST+`],
  stacker: ['Stacker boom & travel', `
boom|Boom|1|Lattice, 22 m, counterweighted|Crack at a gusset|Fatigue < Boom stopped hard at the end < End switch set late|Magnetic particle test of gussets|Weld repair; reset the switch|STK_TPH- y.cover-
belt|Boom belt|1|EP 630/4, 1,000 mm|Spillage on one side|Off-centre feed < Chute worn < Liner not renewed|Watch the load on the belt|Renew the liner|STK_TPH- y.cover-
cylinder|Luffing cylinder|1|160 mm bore, 160 bar|Boom creeps down|Piston seal leaks < Rod scored < Wiper seal lost in dust|Lock-valve drift test over 10 minutes|Reseal, chrome the rod|STK_TPH-
probe|Height probe|1|Tilt switch at the boom tip|Drops material from too high|Probe stuck < Dust packed in the joint < Not cleaned|Lift it by hand and see the lamp|Clean; add to the weekly round|q.lsfSigma+
bogie|Travel bogies|4|Two driven wheels each|One wheel does not turn|Gearmotor brake stuck < Brake not adjusted < No brake test|Current of each travel motor|Adjust or change the brake|STK_TPH-
rail|Rail & clips|2|A65 rail on sleepers|Clip loose, rail walks|Vibration < Clip bolt not re-torqued < Not in the plan|Walk the rail, tap the clips|Tighten all clips|
bolts|Slewing-ring bolts|60|M30 grade 10.9, about 2,000 Nm|Bolt fails in fatigue|Lost preload < Ring settled after 500 h < Second torque round missed|Ultrasonic bolt-length check|Change in sets of ten, opposite pairs|STK_TPH-
cable|Cable reel|1|Spring or torque-motor reel|Cable pulled out|Reel torque low < Slip rings dirty < Not cleaned|Watch slack at the end of travel|Clean the rings, set the torque|`],
  table: ['Grinding table', `
body|Table body|1|Cast iron, bolted to the gearbox flange|Seat cracked|Uneven bed pounds one side < Worn dam ring < Not measured at the last stop|Look for fretting rust at the joint|Machine on site or change; planned stop|RM1_VIB_MMS+ CM_VIB+
liner|Table liner segments|12|High-chrome iron, 60 HRC or more|Worn track lowers output|Quartz in the raw mix < Feed moisture washes the bed < No build-up welding plan|Laser profile of the track each month|Hard-face in place, or turn the segments; 3 days|RM1_FEED_TPH- RM1_DP_MMWC+ TPH- EXIT_TEMP+
clamp|Liner clamp bolts|24|M42 grade 10.9, about 5,700 Nm|Bolt lost, segment lifts|Preload fell when it heated up < Torqued only cold < Hot re-torque not in the job card|Ring test, then hydraulic tensioner reading|Tension all bolts hot|RM1_VIB_MMS+ CM_VIB+
dam|Dam ring|1|Bolted segments, 40–80 mm high|Bed too thin, mill vibrates|Ring worn low < Height not checked with the liner < One-page checklist missing it|Measure at 8 points|Raise the ring by one plate|RM1_VIB_MMS+ RM1_DP_MMWC- TPH-
nozzle|Nozzle ring|1|Angled ports, about 50–70 m/s gas|Stones fall into the reject|Ports worn open < Gas speed falls < Cover plates lost|Reject tonnage against normal|Fit cover plates to restore the speed|RM1_DP_MMWC+
scraper|Reject scrapers|3|Hardened plates under the table|Reject packs in the duct|Scraper broken off < Hit by a lost bolt < Bolt was not found|Current of the reject belt|Fit a new scraper, find the bolt|RM1_DP_MMWC+
spray|Bed water sprays|6|Flat-jet nozzles, 1–3% water|Bed will not hold|Nozzle blocked < Unfiltered water < Strainer torn|Flow of each lance|Clean the nozzle, new strainer|RM1_VIB_MMS+ EXIT_TEMP+
hot|Hot-gas inlet|1|Louvred, 200–300 °C|Hot spot, coal can ignite|Coal settles in the inlet < Purge air off < Stop sequence not followed|Outlet temperature and CO together|Inert with CO₂ or nitrogen, then empty the mill|CM_COAL_OUT_T+`],
  roller: ['Grinding roller', `
tyre|Roller tyre|1 a roller|High-chrome iron, hard-faced|Grooved tyre|Abrasion by quartz < Hard-face worn through < Life counted in hours, not tonnes|Profile gauge; tonnes since last hard-facing|Hard-face in place or turn the tyre, 24 h a roller|RM1_VIB_MMS+ CM_VIB+ VIB+ SPRAY_LPH-
clamp|Clamping ring & bolts|1 + 16|M36 grade 10.9, about 3,500 Nm|Tyre turns on the hub|Bolts lost preload < Tyre and hub taper worn < Seat not blued at the last change|Witness marks across tyre and hub|Re-tension; machine the taper at the next stop|RM1_VIB_MMS+ CM_VIB+
hub|Roller hub|1|Ductile iron|Cracked hub|Mill ran on empty table < Vibration trip set too high < Limit raised to avoid stops|Ultrasonic test|Change the hub; restore the trip limit|RM1_VIB_MMS+ CM_VIB+
shaft|Roller shaft|1|Forged alloy steel|Bending crack|Repeated metal contact < Feed gaps < Weigh feeder starves|Ultrasonic test from the shaft end|Spare roller assembly in, 2 days|RM1_VIB_MMS+ CM_VIB+
bearing|Roller bearings|2|Cylindrical and double taper roller, oil bath|Spalled raceway|Dirty oil < Seal air lost < Seal-air fan filter blocked|Oil sample: iron and silica; outlet temperature|Change the oil now; change the bearing in the next stop|RM1_VIB_MMS+ CM_VIB+ VIB+ BRG_T+
seal|Seal ring & seal air|1|Radial lip seals behind an air curtain|Dust enters the bearing|Seal air pressure low < Fan filter blocked < Not on the weekly round|Seal-air pressure at least 20 mbar above the mill|Clean the filter, set an alarm|RM1_VIB_MMS+ BRG_T+
arm|Rocker arm & bearing|1|Cast steel, plain bearing|Arm sticks|Dry bush < Grease line blocked < Auto-lube fault not alarmed|Watch arm travel left to right|Clear the line, purge|HYD_P-
cylinder|Hydraulic cylinder & accumulator|1|About 80–100 bar, nitrogen bladder|Pressure swings, hard running|Bladder flat < Nitrogen not checked < Valve key missing|Nitrogen pre-charge with the oil side empty|Recharge the nitrogen; change the bladder|HYD_P- RM1_VIB_MMS+`],
  cage: ['Dynamic separator', `
rotor|Rotor cage|1|Welded cage, balanced to G6.3|Imbalance|Build-up on one side < Moist feed < Mill outlet too cold|Vibration at once-per-turn|Clean and rebalance on site|VIB+ RES90+
blades|Rotor blades|48|Wear plate with ceramic edge|Worn edge lets coarse grains pass|Abrasion < Speed raised to hide it < Residue target chased with speed only|Residue against rotor speed: the curve has moved|Change blades in opposite pairs|RES90+ SEC+ SEP_RPM+
vanes|Guide vanes|36|Adjustable, ceramic lined|Uneven flow, wide size curve|Vanes out of line < Link rods bent < Not checked after a jam|Smoke test or gap template|Set all vanes to one angle|RES90+ SEC+
seal|Rotor top seal|1|Labyrinth, 3–5 mm gap|Coarse meal by-passes the rotor|Gap worn to 10 mm or more < Rotor sits low after bearing change < Height not set|Feeler gauge at 8 points|Lift the rotor, new seal ring|RES90+ CM_O2+
shaft|Vertical shaft|1|Hollow alloy steel|Bent shaft|Lump hits the cage < Mill flooded with meal < Trip on differential pressure too late|Run-out gauge at the lower end|Change the shaft; 2 days|VIB+
bearing|Shaft bearings|2|Spherical and thrust roller, grease|Runs hot|Grease hardened by heat < Seal air off < No flow switch|Temperature trend and grease colour|Purge; plan the change|BRG_T+ VIB+
motor|Drive motor & frequency drive|1|Variable speed, 40–100%|Trips on over-current|Cage loaded with meal < Recirculation too high < Reject valve stuck|Current against speed|Free the valve; reduce feed for 15 minutes|SEP_RPM- SEP_RPM+ CM_CO_PPM+
cone|Reject cone & flap|1|Lined with ceramic tiles|Tile lost, hole in the cone|Bond failed with heat < Wrong glue < Store issued the normal grade|Look for dust at the cone|Patch outside, tile inside at the stop|RES90+ CM_CO_PPM+ s.detHealth-`],
  planetary: ['Vertical-mill gearbox', `
housing|Housing|1|Welded steel, split at mid height|Oil leaks at the joint|Joint bolts relaxed < Table hammering < Mill ran above its vibration limit|Oil level trend; wipe and look|Re-torque in sequence, reseal|HEALTH-
pinion|Bevel pinion & input shaft|1|18CrNiMo7-6, case-hardened 58–62 HRC|Tooth pitting|Contact pattern off centre < Thrust bearing worn < Setting shims not checked at the overhaul|Blue the teeth; vibration at mesh frequency|Reset the shims; oil with higher film strength|VIB+ HEALTH-
bevel|Bevel gear|1|Matched pair with the pinion|Broken tooth|Pitting grew < Early vibration alarm was accepted < No owner for the alarm|Borescope through the inspection cover|Change the pair; 7 days with a spare|VIB+ RUL-
sun|Sun gear|1|Floating, case-hardened|Micropitting|Oil too thin < Oil above 60 °C < Cooler fouled|Oil sample; compare viscosity|Clean the cooler, change the oil|BRG_T+ HEALTH-
planets|Planet gears|3|Case-hardened, on roller bearings|Planet bearing fails|Load not shared < Carrier bore worn < Overload during starts with bed|Sidebands round the mesh frequency|Order the planet set; run at reduced load|VIB+ RUL- CMILL_KW+
ring|Ring gear|1|Internal teeth, bolted in the housing|Tooth wear on one flank|Particles in the oil < Filter bypass open < Clogged filter not changed|Particle count (aim for ISO 18/16/13)|Change the filter, close the bypass|VIB+
carrier|Planet carrier|1|Cast steel|Crack at a pin seat|Torque peaks < Table jams < Metal in the feed|Magnetic particle test at overhaul|Change at the overhaul|VIB+ RUL-
pads|Thrust bearing pads|12|Tilting pads, white metal on steel|Wiped white metal|Oil film breaks < High-pressure lift oil low at start < Lift pump filter blocked|Pad temperature spread above 5 °C|Stop at 70 °C; change the pads, 3 days|BRG_T+
flange|Output flange|1|Carries the table and the full grinding force|Fretting at the table joint|Bolts lost tension < Not re-tensioned hot < Tool not on site|Rust-coloured powder at the joint|Clean, tension hydraulically|VIB+
lube|Oil nozzles, pump & filter|1 set|VG 320, 25 µm duplex filter, 40–55 °C|Low oil flow|Filter blocked < Water in the oil < Cooler tube leaks|Pressure drop over the filter; water in oil below 0.05%|Swap the filter side; test the cooler|BRG_T+ CMILL_KW+
bolts|Housing & table bolts|36|M48 grade 10.9, about 8,600 Nm|One bolt breaks, others overload|Fatigue < Uneven tension < Torque wrench used in place of a tensioner|Ultrasonic length of each bolt|Change the broken bolt and both neighbours|VIB+`],
  filter: ['Pulse-jet bag filter', `
bag|Filter bag|6 shown|Glass fibre with PTFE membrane, 160 mm × 6 m, 260 °C|Torn near the top|Rubs on the cage < Cage wires corroded < Gas below the acid dew point|Fluorescent powder leak test, chamber by chamber|Change the bag; cap the hole if on the run|u.stackPm+ BH_DP-
cage|Cage|6 shown|Coated wire, 12 to 20 wires|Bent cage pushes bags together|Dropped at fitting < Old cages reused < No spares|Look from below for bags touching|Fit new cages with the next bag set|u.stackPm+
venturi|Venturi|6 shown|Spun aluminium|Pulse misses the bag|Blow pipe out of line < Not pinned after service < Alignment tool not used|Look for a one-sided worn mark|Align and pin the pipe|BH_DP+ u.airP-
snap|Snap band & tube sheet|1|Spring-steel band in a laser-cut hole|Dust passes the seal|Hole damaged < Levered with a bar < Wrong tool|White dust on the clean side|Reseat or fit a patch ring|u.stackPm+
valve|Pulse valve|1|3-inch, double diaphragm, 24 V|Valve stays open|Diaphragm torn < Oil and water in the air < Dryer not draining|Listen: a steady hiss; header pressure falls|New diaphragm, 20 min; drain the header|u.airP- BH_DP+
diaphragm|Diaphragm & spring|1|Fluoro-rubber, about 1 million pulses|Slow, weak pulse|Hardened rubber < Past its life < No pulse counter|Compare the sound of each valve|Change by count, not on failure|BH_DP+ u.airP-
header|Compressed-air header|1|4–6 bar, automatic drain|Low pulse pressure|Leak or low plant air < Many valves leaking < Leak survey not done|Pressure dip after each pulse|Fix the leaks; survey each month|u.airP-
hopper|Hopper & rotary valve|1|Heated, 60°, level switch|Dust bridges|Dust is cold and damp < Heater off < Trip not alarmed|High level switch, cold patch on the hopper|Heat and rap; clear from the poke hole|BH_DP+ BH_KW+
bolts|Access-door clamps|8|M16 swing bolts, about 200 Nm|False air at the door|Gasket flat < Doors opened often < Old gasket reused|Smoke pencil round the door|New gasket|BH_KW+`],
  fan: ['Centrifugal fan', `
impeller|Impeller back plate & hub|1|Wear-resistant steel, shrunk on the shaft|Imbalance|Dust sticks to the blades < Gas too cold and damp < Leak ahead of the fan|Once-per-turn vibration rises over days|Clean, balance in place to G6.3; 6 h|VIB+ UG_P- BH_KW+ ef.phFan+
blades|Blades|11|Backward curved, chrome-carbide overlay|Leading edge worn|Dust-laden gas < Cyclone or bags passing dust < Upstream loss not fixed|Thickness gauge at the leading edge|Weld wear plates in opposite pairs, rebalance|VIB+ HEALTH- ef.phFan+
shaft|Shaft|1|Alloy steel, keyed|Rub or bend|Thermal bow after a hot stop < Barring gear not used < Not in the stop list|Slow-roll run-out|Slow turn while cooling, then check|VIB+
bearing|Bearings|2|Spherical roller, split plummer block, oil or grease|Outer-ring damage|Thin lubricant film < Oil past its life < Change by date missed|Envelope spectrum at the outer-ring frequency; oil sample|Change the oil this week; bearing in the planned stop, 12 h|VIB+ BRG_T+ RUL- HEALTH-
seals|Bearing seals|4|Labyrinth with felt|Dust in the oil|Felt burnt < Heat travels along the shaft < Cooling disc missing|Oil colour; heat at the seal|Fit the cooling disc and a new seal|BRG_T+
coupling|Coupling|1|Pin and bush or disc pack|Bushes worn|Misaligned < Foundation settled or soft foot < Not laser-aligned hot|Laser alignment; twice-per-turn vibration|Align to 0.05 mm; new bushes|VIB+
damper|Inlet vane damper|1|12 vanes on a ring|Stuck part-open|Linkage seized with dust < No grease points used < Speed control left the vanes unused|Compare position with flow|Free it, or fix it open and run on the drive|ef.phFan+ BH_KW+ UG_P-
motor|Motor|1|Squirrel cage, insulation class F|Winding overheats|Fins blocked with dust < Not cleaned < No cooling check on the round|Winding temperature against load|Clean the fins; megger test at the stop|BRG_T+
bolts|Bearing & base bolts|12|M36 grade 8.8, about 2,500 Nm|Loose base, false vibration|Grout has cracked < Oil soaked < Leak not fixed|Vibration differs between foot and concrete|Regrout with epoxy, torque|VIB+`],
  level: ['Radar level gauge', `
antenna|Antenna & lens|1|80 GHz, PTFE lens|Echo lost|Lens coated with dust < Purge air off < Air valve shut after a job|Echo curve on the display|Clean, open the purge|CF1_LVL_PCT- CLK_PCT- CEM_PCT-
electronics|Electronics|1|4–20 mA with HART, IP67|Reading frozen|Water in the housing < Cable gland loose < Not sealed after wiring|Compare with a dip tape|Dry, new gland, recalibrate|CF1_LVL_PCT- CLK_PCT- CEM_PCT-
flange|Swivel flange|1|DN 100 with aiming joint|Beam hits the wall|Not aimed at the outlet < Knocked during a clean < No aiming mark|Echo from the wall at a fixed distance|Aim with the angle gauge|
wall|Silo wall|1|Slip-formed or post-tensioned concrete|Cracks, bars exposed|Hoop load above design < Emptied from one side < Outlet blocked|Crack width and pattern|Stop off-centre emptying; structural survey|
rebar|Reinforcement & tendons|1|Hoop bars or stressed tendons|Corrosion|Water through cracks < Roof leaks < No coating plan|Half-cell potential survey|Seal the roof, repair the concrete|
relief|Pressure relief valve|1|Weighted lid, ±5 mbar|Roof lifts or sinks|Lid caked with dust < Bag filter above blocked < Filter off|Lift the lid by hand each week|Clean both|
buildup|Wall build-up|—|Old hardened material|Live volume shrinks, first-in stays|Moisture in the air < Aeration air not dried < Dryer fault|Fill rate against level rise|Empty and clean by a specialist|q.hFactor- q.p28Risk+ y.cover-
bolts|Flange bolts|8|M16 stainless A4-70, about 120 Nm|Dust leak at the roof|Gasket reused < No spare < Store list missing it|Dust ring round the flange|New gasket|`],
  airslide: ['Silo aeration & discharge', `
pad|Aeration pads|18|Woven polyester canvas, 6 mm|Clogged sector|Wet air < Dryer not draining < Fault alarm ignored|Pressure of each sector: a blocked one rises|Dry the air; change the canvas at the stop|CF1_BLWR_BAR+ q.hFactor- u.airP-
box|Pad box|18|Steel tray, bolted|Bolt leak, channel in the bed|Seal strip aged < Heat and vibration < Not changed with the canvas|Bubbles in one spot of the bed|Reseal with the next canvas|q.hFactor-
valve|Sector valves|6|Pneumatic butterfly, sequence every 10–20 min|Sector stays shut|Actuator seal leaks < Dirty plant air < Filter-regulator full|Watch the position lamp through one cycle|New seal kit, clean the filter|CF1_BLWR_BAR+ u.airP-
blower|Roots blower|1|Two-lobe, 0.4–0.8 bar|Low pressure|Lobe clearance open < Dust through the inlet filter < Filter torn|Discharge temperature and pressure|New filter; plan the overhaul|CF1_BLWR_BAR-
gate|Flow-control gate|1|Segment gate with positioner|Hunting feed|Worn segment < Fine dust cuts the edge < Runs almost closed|Position against feed rate|New segment; use two outlets|q.hFactor-
fabric|Seal strip|1|Silicone|Hardens|Heat above 120 °C < Hot meal by-pass < Mill outlet control|Touch test at the stop|Change it with the canvas|
bolts|Pad clamp bolts|96|M12 A4-70, about 60 Nm|Canvas lifts|Too few bolts put back < Rushed closing < No hold point before closing|Count before closing the silo|Sign-off sheet before closing|q.hFactor-`],
  extract: ['Clinker extraction gate', `
hopper|Discharge hopper|1|Lined with wear plate|Liner worn through|Abrasive clinker < Same outlet always used < No rotation rule|Thickness gauge|Rotate the outlets; plate the hole|g.residence+
rods|Needle-gate rods|9|40 mm rods, hand set|Rods jam|Clinker lumps < Breaker gap wide < Hammers worn|Try each rod each month|Free them; check the breaker|
segment|Segment gate|1|Hydraulic, hard-faced|Does not close fully|Lump in the seat < Oversize clinker < Coating falls in the kiln|Belt loaded with the gate shut|Clear by hand under permit|CLK_IN_T+
cylinder|Hydraulic cylinder|1|80 bar with position sensor|Slow gate|Seal leaks in the heat < Clinker above 120 °C < Cooler not cooling|Time a full stroke|Heat-shield; high-temperature seals|CLK_IN_T+
feeder|Vibrating feeder|1|Two unbalance motors, springs|Feed uneven|Spring broken < Overload < Gate opened too wide|Compare the stroke at the four corners|Change springs in pairs|
probe|Clinker temperature probe|1|Infra-red over the belt|Hot clinker not seen|Lens dusty < Purge off < Not on the round|Compare with a contact probe|Clean, restore the purge|CLK_IN_T+
dust|De-dusting hood|1|Bag filter at the belt|Dust cloud in the tunnel|Damper shut < Wrongly balanced < Another point was opened|Air speed at the hood|Rebalance the dampers|
bolts|Gate bolts|20|M24 grade 8.8, about 710 Nm|Loose gate|Vibration < No lock nuts < Not in the plan|Paint marks|Torque, lock and mark|`],
  cyclone: ['Preheater cyclone', `
shell|Cyclone shell|1|10 mm steel, welded|Hot spot, red patch|Lining lost < Anchors burnt < Alkali and chloride attack|Thermal camera from the platform|Patch from outside; reline at the stop|MID_T+ FALSE_AIR+
lining|Refractory & insulation|2 layers|Calcium-silicate board and dense castable, 230 mm|Spalls|Heated too fast < Dry-out curve cut short < Restart under pressure|Hammer test at the stop|Recast with the right dry-out, 48 h|MID_T+
anchors|Refractory anchors|120|Heat-resistant steel 1.4841, V-shape|Burnt off|Above 1,100 °C < Local build-up burns < Alternative fuel fed unevenly|Look at pulled samples|Ceramic anchors in hot zones|
dip|Dip tube (vortex finder)|1|Cast segments, heat-resistant steel|Segment falls and blocks the cone|Creep and sulphur attack < Past 2–3 years < Not measured at the last stop|Pressure drop falls while exit temperature rises|Change the segments; 5 days|PH_C1_TEMP+ PH_DP-
flap|Tipping flap valve|1|Heat-resistant plate, counterweight|Stuck open, gas by-passes|Shaft seized with meal < No movement check < Not on the shift round|The counterweight should swing gently|Free the shaft; set the balance|PH_C1_TEMP+ PH_DP- HOT_MEAL_CALC-
cone|Cone & meal pipe|1|70° cone|Blockage|Sticky meal: chloride, sulphur, alkali < Hot-meal chloride above 1% < By-pass or fuel mix not adjusted|Cone draft falls to zero; gamma switch|Stop feed, clear with the lance under permit|PH_C5_DRFT- PH_C5_DRFT+ HOT_MEAL_CALC+
cannon|Air cannons|4|150 litre, 6–8 bar|Do not clear build-up|Nozzle blocked < Fired too seldom < Air pressure low|Listen for each shot|Clear the nozzle; shorten the interval|PH_C5_DRFT-
door|Poke doors & gaskets|6|Ceramic rope|False air|Door not closed < Clamp broken < Not checked after cleaning|Oxygen rise from stage to stage|New rope and clamp|FALSE_AIR+
probe|Pressure & temperature probes|3|K-type, purged tapping|False reading|Tapping blocked < Purge off < No weekly rodding|Rod it and watch it jump|Rod weekly; alarm on a flat line|PH_C5_DRFT-`],
  calciner: ['Calciner & tertiary air', `
shell|Calciner vessel|1|Steel with 230 mm lining|Hot spot|Lining thin at the burner < Flame hits the wall < Burner angle|Thermal camera|Turn the burner; patch|CALC_OUT_T+
bricks|Alkali-resistant bricks|1 ring shown|Andalusite, 35–45% alumina|Alkali bursting|Alkali enters the joints < High alkali fuel ash < Fuel mix changed without a check|Core sample|Silicon-carbide castable at the inlet|
burner|Calciner burner|1|Coal pipe with swirl head|CO at the exit|Coal and air mix badly < Worn swirl head < Not in the wear plan|CO at the calciner exit with oxygen above 2%|New swirl head|CALC_OUT_T- CLR_TAT_C-
afr|Alternative-fuel chute|1|Double flap or rotary valve|Pulsing temperature|Lumpy, wet fuel < No shredding check < Supplier spec not enforced|Temperature swings with each batch|Limit moisture to 20%; feed evenly|CALC_OUT_T- CALC_OUT_T+
damper|Tertiary air damper|1|Castable-lined blade|Blade worn off|Clinker dust at 900 °C < Runs almost shut < Kiln-riser balance not set|Air flow does not follow position|Change the blade; balance at the riser|CLR_TAT_C-
thermo|Exit thermocouples|2|K-type in a ceramic tube|Reads low|Coated or withdrawn < Not pushed back < No insertion mark|Compare the pair|Change one at a time|CALC_OUT_T-
nh3|Ammonia lances|4|SNCR, 850–1,050 °C window|NOx or ammonia slip high|Sprays outside the window < Exit temperature moved < Lances at one level only|NOx against ammonia flow|Move to the right level|CALC_OUT_T+
anchors|Anchors & expansion joints|60|Stainless V-anchors, fibre-packed joints|Lining bulges|No room to expand < Joint filled with castable < Not inspected before heating|Bulge seen at the stop|Rebuild the joint|`],
  lining: ['Kiln shell & lining', `
shell|Shell plate|1 ring|Boiler plate, 25 mm; 60 mm under a tyre|Warped shell|Hot spot above 550 °C < Kiln kept turning with bricks lost < Decision left to the shift|Shell scanner: temperature and area|Stop at 550 °C; brick the section, 4 days|SHELL_T+ SHELL_DT+
bricks|Refractory bricks|2 rings shown|Magnesia-spinel, 200 mm, ISO or VDZ shape|Bricks fall|Coating lost < Flame hits the shell or feed swings < Burner off centre, lime saturation unstable|Scanner spot 60 °C above its ring|Move the flame, build coating with a harder mix; plan a rebrick|SHELL_DT+ SHELL_T+ COAT-
key|Key bricks & shims|3 a ring|Steel shims, 2 mm|Loose ring, spiral twist|Key not tight < Keyed cold in a hurry < No tap test|Hammer sound at the stop|Re-key the ring|SHELL_DT+
coating|Clinker coating|1|150–200 mm of frozen clinker|Peels off|Thermal shock < Sudden stop or flame change < Power dip or coal feed swing|Drive load falls and shell heats at one place|Slow the kiln, steady the flame for 6–8 h|COAT- SHELL_DT+
retainer|Brick retaining ring|1|Welded, 1.5 m from the outlet|Bricks slide to the outlet|Weld cracked < Heat at the nose < Nose cooling air low|Measure the gap at the outlet|Re-weld; restore the cooling fan|SHELL_T+
nose|Nose-ring segments|24|Cast steel 1.4823, bolted|Burnt segment|Castable lost < Radiation from the cooler < Anchor design|Look from the hood door|Change the segment, 24 h|SHELL_T+
nosebolts|Nose-ring bolts|48|M30 heat-resistant steel|Bolt stretches|Creep above 500 °C < Cooling air lost < Fan not on the emergency supply|Look for a lifted segment|New bolts; emergency supply for the fan|SHELL_T+
scanner|Shell scanner|1|Infra-red line camera, every turn|Blind to a hot spot|Window dusty < Air knife off < Not on the round|Known tyre edge looks blurred|Clean the window|SHELL_DT+`],
  burner: ['Main kiln burner', `
outer|Outer jacket|1|Steel pipe with castable, 80 mm|Pipe bends|Castable fell off < Anchors burnt < Burner left in a hot kiln without air|Look at the tip through the door|Keep cooling air on; recast|FLAME- BZT-
castable|Castable & anchors|1|70% alumina, low cement|Cracks and falls|Clinker drops on it < Snowman grows under the tip < Cooler inlet too hot|Burner camera|Clear the snowman; recast|FLAME-
axial|Axial-air nozzles|24|Heat-resistant steel ring, about 200 m/s|Blunt, short flame|Nozzles burnt wide < No air during a stop < Emergency fan failed its test|Air pressure lower at the same flow|New ring; test the emergency fan weekly|FLAME- BZT-
swirl|Swirl vanes|1|Cast, 25–35°|Flame hits the lining|Too much swirl < Set for the old fuel < Not reset with petcoke|Flame shape on the camera; shell scanner|Reduce swirl air in small steps|FLAME- FLAME+
coal|Coal channel|1|Wear-lined, 25–30 m/s|Worn through at the bend|Petcoke ash and quartz < Bend not turned < No wear log|Thickness gauge at the bend|Ceramic bend; turn yearly|BZT-
central|Central air & bluff plate|1|Perforated plate|CO, unstable root|Holes blocked < Burner moved without air < Procedure|CO at the inlet with oxygen above 2%|Clear the holes|FLAME-
igniter|Ignition lance|1|Gas pilot, light oil|Will not light|Electrode dirty < Not cleaned after heat-up < Checklist|Spark test outside|Clean, set the gap|
trolley|Burner carriage|1|Moves in, up and sideways|Burner off the axis|Kiln moved, burner did not < No laser check after a stop < Skipped to save time|Laser along the kiln axis|Realign, ±10 mm|BZT- FLAME-
bolts|Flange bolts|16|M24 heat-resistant, about 700 Nm|Air leak at the flange|Gasket burnt < Wrong grade fitted < Store list|Listen, soap test|Graphite gasket|`],
  nodule: ['Inside a clinker nodule', `
alite|Alite crystals (C₃S)|50–65%|Six-sided, 20–60 µm, gives early strength|Too large, hard to grind|Burnt too long < Slow kiln, long flame < Kiln slowed in place of fixing the flame|Microscope: crystal size|Shorten the flame, speed the kiln|q.c3s-
belite|Belite crystals (C₂S)|15–30%|Round, striped, gives late strength|Large nests|Coarse quartz in the raw meal < Residue on 212 µm above 2% < Separator speed low|Microscope: nests of belite|Finer raw meal|q.c3s- FCAO+
freelime|Free lime|below 1.5%|Round, pinkish under etch|Unsound cement, expands|Lime did not combine < Burning zone cold, or lime saturation high < Flame, feed swings or coarse limestone|Lab free lime against the AI value|Fix the cause, not only more coal|FCAO+ FCAO_LAB+
melt|Aluminate & ferrite melt|20–28%|Liquid above 1,338 °C, carries the reaction|Too little: dusty clinker. Too much: rings|Silica modulus off target < Corrective dosing drifts < Weigh feeder calibration|Silica and alumina modulus in the kiln feed|Correct the iron and alumina feeders|FCAO+
pores|Pores|10–15%|Show how hard it was burnt|Dense, over-burnt nodule|Too hot < Free lime chased below 0.8% < No low limit on free lime|Litre weight above 1,300 g/l|Back off the fuel; save 5–10 kcal/kg|FCAO- FCAO_LAB-
rim|Quenched rim|1|Glassy where it cooled fast|Weak clinker|Cooled slowly < Red river or thick bed < Air distribution|Microscope: belite striping|Fix the cooler air|q.c3s-`],
  girth: ['Girth gear drive', `
girth|Girth gear (segment)|1 of 2 halves|Cast steel, spring-plate mounted|Pitting on the flank|Lubricant film lost < Spray nozzle blocked < No flow check on each nozzle|Strobe light and infra-red across the face|Clear the nozzle; add running-in compound|VIB+ HEALTH-
pinion|Pinion|1|Forged alloy steel, 25–30 teeth|One-sided wear|Pinion not parallel < Kiln has moved on its piers < Hot alignment overdue|Temperature across the face: more than 8 °C|Align hot; turn the pinion at mid life|VIB+ RUL- KLN_TRQ_PCT+
spring|Spring plates & pins|8|Tangential plates|Crack at the weld|Gear run-out < Shell bent < Hot stop without turning|Look for a rust line; run-out gauge|Weld repair by procedure|VIB+
bearing|Pinion bearings|2|Spherical roller, split housing|Spalled race|Overload < Gear mesh too tight < Tyre and roller wear not corrected|Envelope spectrum; oil sample|Lower load; change in the planned stop, 24 h|BRG_T+ VIB+ RUL-
spray|Gear spray system|1|Bitumen-free grease, every 20 min|Dry teeth|Nozzle blocked or drum empty < Alarm by-passed < No owner|Spray-pattern test on card|Refill, clean, restore the alarm|VIB+ BRG_T+
coupling|Gear coupling|1|Crowned teeth, grease filled|Worn teeth|No grease < Seal cut < Not opened each year|Backlash by hand|Regrease or change|VIB+
gearbox|Main gearbox|1|Three-stage helical, forced oil|High-speed shaft bearing|Hot oil < Cooler fouled < Water side not cleaned|Oil temperature above 70 °C|Clean the cooler; filter the oil|BRG_T+ KLN_TRQ_PCT+
barring|Barring drive|1|Diesel or emergency supply|Does not start|Battery flat < Weekly test skipped < No record check|Weekly start test on load|Fix today: without it the shell bends|
motor|Main motor|1|Variable-speed AC or DC|High current|Kiln load is up < Ring or heavy coating < Chemistry|Compare torque with feed and speed|Treat the kiln, not the motor|KLN_TRQ_PCT+
bolts|Gear joint bolts|24|M64 fitted studs, hydraulically tensioned|Joint opens|Lost tension < Never re-tensioned < No tool on site|Feeler gauge at the split|Tension all in pairs|VIB+ RUL-`],
  support: ['Tyre & support roller', `
tyre|Tyre (live ring)|1|Cast steel, floats on the shell|Surface crack|Contact on one edge < Roller skewed < Skewed to stop the kiln sliding|Contact pattern with graphite paper|Reset the skew; grind out the crack|ROLL_T+ CREEP-
pads|Chair pads & shims|24|Loose or welded filler bars|Shell neck squeezed, brick loss|Gap closes when hot < Heated too fast < Heat-up curve not followed|Creep a turn: 5–20 mm is healthy|Cool the tyre, slow the heat-up; new shims|CREEP- CREEP+
blocks|Retaining blocks|24|Welded stops at the tyre edge|Weld breaks, tyre walks|Thrust from a skewed roller < Axial forces not balanced < Adjusted one roller only|Bright metal at a block|Re-weld; adjust as a set|CREEP+
roller|Support roller|2|Forged steel, softer than the tyre|Concave wear|Kiln always runs in one place < Thrust roller not stroking < Hydraulic fault|Profile with a straight edge|Restore the stroke; grind in place|ROLL_T+
shaft|Roller shaft|2|Forged, shrunk fit|Fatigue crack at the fillet|Bending overload < Kiln axis off < No hot alignment for 3 years|Ultrasonic test every year|Change the roller unit; 3 days|ROLL_T+
bush|White-metal bush|4|Tin-based, water cooled|Wiped, runs hot|Oil film lost < Water in the oil < Cooling coil leaks|Oil at 40–65 °C is normal; look for milky oil|Pour oil, add load-relief; stop at 75 °C|ROLL_T+
scoop|Oil scoops|8|Lift oil to the shaft each turn|Dry shaft|Scoop fell off or oil low < Level glass dirty < Not on the shift round|Lift the inspection lid|Refit; clean the glass|ROLL_T+
graphite|Graphite blocks|4|Dry film between roller and tyre|Squeal and scuffing|Blocks used up < No stock < Reorder level missing|Look at the tray|Refill|ROLL_T+
thrust|Thrust roller|1|Hydraulic, moves the kiln 1 mm/h|Kiln stays on one side|Pump or valve fault < Oil dirty < Filter|Position trend over 24 h|Clean the valve|CREEP+
bolts|Bearing-base bolts|8|M56 grade 8.8, tensioned|Base moves|Grout broken < Pier cracked < Vibration|Dial gauge on the base|Regrout; survey the pier|ROLL_T+`],
  inlet: ['Kiln inlet seal & gas probe', `
housing|Inlet chamber|1|Steel with lined riser|Build-up narrows the riser|Sulphur and alkali cycle < Excess sulphur in the fuel < Fuel blend|Riser draft goes up|Clean; adjust the fuel blend|KI_O2-
lamella|Spring-plate seal|72|Overlapping stainless leaves|False air|Leaves bent or worn < Kiln end runs out < Shell bent|Oxygen rise, kiln inlet to calciner|Change the leaves; 8 h|KI_O2+
graphite|Graphite seal blocks|36|Held on with a rope and weights|Gap opens|Block broken < Rope off its pulley < Not on the round|Look for flame or suction at the seal|Refit the rope, new blocks|KI_O2+
probe|Gas sampling probe|1|Water or oil cooled, 1,100 °C|Blocked or withdrawn|Dust packs in the filter < Purge cycle too seldom < Air pressure low|Flow alarm on the analyser|Purge; brush the filter|KI_O2- KI_O2+ KI_CO+ KI_NOX-
filter|Ceramic filter|1|Heated, 180 °C|Low sample flow|Water condenses < Heater off < Fuse|Vacuum gauge on the sample pump|Heat up, new filter|KI_CO+
analyser|Gas analyser|1|Infra-red and paramagnetic cells|Wrong oxygen, wrong decision|Span drifted < Weekly gas check missed < Bottle empty|Span gas test|Calibrate; auto-calibrate daily|KI_O2+ KI_O2- KI_NOX+
scoop|Feed spiral & dam|1|Heat-resistant steel|Meal spills back|Spiral worn < Alkali attack < Not measured|Meal under the seal|New spiral at the stop|KLN_FEED-
bolts|Seal-frame bolts|36|M20 stainless, about 300 Nm|Frame moves|Heat relaxes the bolt < Wrong grade < Store list|Look for a gap|Stainless with disc springs|KI_O2+`],
  grate: ['Cooler grate', `
plates|Grate plates|15 shown|Heat-resistant cast steel, slotted|Burnt plate, clinker falls through|Hot clinker with no air below < Plate slots blocked < Red river not seen in time|Under-grate temperature|Change the plate in the stop; add air on that side|REDRIVER+ BEDVAR+
tbolts|T-bolts|2 a plate|M20 heat-resistant|Plate lost|Nut burnt off < Dead layer too thin < Bed depth low|Plate found in the breaker|New bolt, tack the nut|BEDVAR+
beam|Carrier beam|3 rows|Welded box, moving and fixed|Beam sags|Overheated < Clinker fell through and lay there < Hopper level alarm lost|Straight edge at the stop|Straighten or change|
seal|Side & row seals|1 set|Spring steel|Air by-passes the bed|Seals worn < Rows off centre < Guide rollers worn|Under-grate pressure falls at the same flow|New seals; centre the rows|CLR_FC_RATIO+ REDRIVER+
cylinder|Hydraulic drive|2|Up to 180 bar, position sensor|Short strokes|Oil hot or dirty < Cooler < Filter|Stroke length and pressure|Filter the oil|BEDVAR+
regulator|Air-flow regulator|1 a plate|Mechanical, self-acting|Air takes the easy way|Flap stuck < Dust < Not cleaned|Watch air by chamber|Clean at the stop|REDRIVER+ CLR_FC_RATIO+
chamber|Air chamber & hopper|1|Sealed, with a drag chain|Air leaks out|Door open or flap stuck < Fines build up < Flap not swinging|Pressure in the chamber|Close, free the flap|CLR_FC_RATIO+
clinker|Clinker bed|—|500–700 mm deep, 1,350 °C at the inlet|Red river|Fine clinker on one side < Kiln throws fines there < Dusty clinker: low melt or a long flame|Camera, side temperatures|More air on the fine side; fix the clinker|REDRIVER+ BEDVAR+`],
  hood: ['Kiln hood & recuperation', `
casing|Hood casing|1|Steel, castable lined|Hot spot|Lining gone at the roof < Snowman pushes it < Not cleared|Thermal camera|Patch, clear the snowman|
lining|Castable lining|1|60% alumina, 250 mm|Falls into the cooler|Thermal shock < Door opened when hot < No rule|Look through the door|Recast; keep doors shut|
seal|Outlet seal|48|Spring plates with cooling air|Cold air in, less hot air back|Plates burnt < Cooling fan low < Filter|Hood pressure near zero but secondary air cool|New plates; clean the fan filter|CLR_SAT_C- p.coolerEff-
takeoff|Tertiary-air take-off|1|Lined duct with dust trap|Dust build-up cuts the flow|Low air speed < Damper set < Oversized for this rate|Tertiary temperature falls|Clean; reset the damper|CLR_TAT_C-
camera|Kiln camera & pyrometer|1|Air-cooled, retracts itself|View lost|Air pressure low < Regulator < Shared header|Picture dims|Own air receiver|
pressure|Hood pressure transmitter|2|−2 to 0 mm water|Puffing or cold air|Tapping blocked < Dust < Weekly rodding missed|Pair disagrees|Rod both|CLR_SAT_C-
door|Doors & sight ports|3|Lined, clamped|False air|Clamp broken < Forced shut < No spares|Smoke at the edge|Change the clamp|p.coolerEff- CLR_SAT_C-
bolts|Door clamps|12|M20 swing bolts|Seized|Heat and dust < No copper grease < Practice|Try each|New bolts, copper grease|`],
  breaker: ['Clinker breaker', `
rings|Hammer rings|14|Chrome iron teeth, on the shaft|Worn teeth, coarse clinker|Abrasion < Hard over-burnt lumps < Coating falls|Lumps above 25 mm on the belt|Turn or change the rings|BELT+
shaft|Roller shaft|1|Water or air cooled, forged|Bent shaft|Large lump jammed < Coating fall < Kiln upset|Current spike in the log|Reverse to clear; change the shaft|CLR_CLK_EXIT+
bearing|Shaft bearings|2|Spherical roller with heat shield|Overheats|Heat along the shaft < Shield missing < Not put back|Temperature trend|Fit the shield, high-temperature grease|CLR_CLK_EXIT+
bars|Grizzly bars|18|Heat-resistant, 25 mm gap|Bar lost, lumps pass|Weld broken < Impact < Not in the plan|Look from the door|Weld a new bar|BELT+
drive|Hydraulic motor|1|Low speed, high torque, reversible|Stalls|Relief valve set low < Oil hot < Cooler|Pressure against speed|Set the valve; clean the cooler|CLR_CLK_EXIT+
chains|Curtain chains|60|Stop flying clinker|Gone, dust to the vent|Wear < Never changed < No count|Dust at the vent filter|New chains|
quench|Spray nozzles|6|Only above 150 °C|Hot belt, belt burns|Nozzle blocked or valve shut < Hard water < No test|Exit temperature|Descale; monthly test|CLR_CLK_EXIT+ BELT+
bolts|Ring bolts|28|M30 grade 10.9, about 2,000 Nm|Ring turns on the shaft|Loose < Heat < Not re-torqued|Paint marks|Torque hot|CLR_CLK_EXIT+`],
  mill: ['Ball mill chamber', `
shell|Mill shell|1|40–60 mm plate|Crack at a bolt hole|Fatigue < Loose liner bolts hammer < Leaks accepted|Dust line round a bolt; ultrasonic test|Drill the end of the crack, weld by procedure|
liners|Lifting liners|24 shown|Chrome-alloy step liners|Lift worn off, output falls|Abrasion < Past 80 mm to 40 mm < Not measured|Profile gauge each quarter|Change chamber-1 liners; 5 days|TPH- SEC+
linerbolts|Liner bolts|48 shown|M42 grade 8.8, oval head, about 4,000 Nm|Leaks, breaks|Lost tension after start < Re-torque at 24 h missed < No hold point|Dust and a dull ring|Torque at 24 h, 7 days, 30 days|TPH-
balls|Grinding balls|60–90 mm shown|High-chrome, 60 HRC|Charge low or worn small|Ball wear 30–50 g/t < No top-up < Motor power trend not used|Free height in the mill; power falls|Top up to 28–30% filling|TPH- SEC+
diaphragm|Slotted diaphragm|1|Slots 6–8 mm, with lifters|Blocked slots, mill overfills|Broken ball chips, wedges < Balls past their life < No sorting|Pressure drop; crash-stop look|Clean the slots; sort the charge|TPH- EXIT_TEMP+
door|Manhole door|2|Lined, 12 bolts|Leaks cement|Seal flat < Reused < Store|Dust at the door|New seal|
bearing|Trunnion bearing|2|White metal, high-pressure lift|Runs hot|Oil film < Lift pump low at start < Filter|Temperature above 65 °C|Check the lift pressure; stop at 75 °C|EXIT_TEMP+
cement|Cement & gypsum|—|Gypsum is stable below about 110–115 °C|Gypsum loses its water, false set|Mill too hot < Hot clinker or no water spray < Nozzle blocked, clinker above 100 °C|Set time; exit temperature|Restore the spray; use cooler clinker|EXIT_TEMP+`],
  spray: ['Mill water spray', `
nozzle|Atomising nozzle|1|Two-fluid, 50–100 µm drops|Blocked|Hard-water scale < Softener by-passed < Salt empty|Flow falls at the same pressure|Swap the lance; acid-clean the old one|SPRAY_LPH-
lance|Lance|1|Stainless, through the trunnion|Bent, wets the liner|Hit by balls < Too far in < No stop collar|Look at a crash stop|Fit the collar|SPRAY_LPH-
joint|Rotary joint|1|Carbon seal|Leaks|Seal worn < Misaligned < Pipe pulls on it|Water under the trunnion|New seal, flexible hose|SPRAY_LPH-
pump|Dosing pump|1|Plunger, 40 bar, variable speed|Low pressure|Valve seat worn < Grit < Strainer|Pressure at zero flow|New seats; clean the strainer|SPRAY_LPH-
meter|Flow meter|1|Electromagnetic|Reads wrong|Air in the pipe < Pipe drains at each stop < No check valve|Bucket test|Fit a check valve|SPRAY_LPH-
filter|Duplex strainer|1|100 µm|Blocked|Rust from old pipe < Carbon-steel line < Design|Pressure drop|Swap sides; stainless pipe|SPRAY_LPH-
air|Mill vent & damper|1|Air speed 1.0–1.5 m/s|Mill hot and dusty|Vent low < Filter blocked < Pulse air low|Draft at the outlet|Clean the filter|SPRAY_LPH+`],
  spout: ['Rotary packer spout', `
tank|Packer tank & level probe|1|Rotating, 8 spouts shown|Level swings, weights vary|Feed valve slow < Probe coated < Not cleaned|Weight rises and falls with level|Clean the probe, tune the valve|PK_WT_KG+ PK_WT_KG- PK_BAGS_HR-
impeller|Filling impeller|1 a spout|Horizontal turbine, 4 kW|Slow filling|Blades worn < Abrasive slag cement < No hours log|Fill time by spout|Change the impeller; 1 h|PK_BAGS_HR-
spout|Filling spout & inflatable cuff|1|Hardened tube with rubber cuff|Leaks cement at the valve|Cuff cut < Bag placed crooked < Applicator out of line|Dust at one spout each turn|New cuff; 10 min|PK_BAGS_HR- PK_WT_KG-
cut|Two-stage cut-off|1|Pneumatic slide, coarse and fine|Overfills|Slow cylinder < Low air pressure or dirty valve < Air filter|Weight high on one spout only|Clean the valve; check 6 bar|PK_WT_KG+
loadcell|Load cell|1 a spout|Class C3, stainless, 100 kg|Zero drifts|Cement packed under the saddle < Not blown clean < Purge off|Zero reading with no bag|Clean, re-zero; test with a 50 kg weight|PK_WT_KG+ PK_WT_KG-
saddle|Bag saddle & ejector|1|Drops when the weight is reached|Bag falls late|Cylinder seal worn < Dust < Bellows torn|Drop position on the belt|New seal and bellows|PK_BAGS_HR-
bag|Cement bag|50 kg|Woven polypropylene tape, laminated, stitched ends, valve corner|Bursts|Overfilled or weak seam < Stitch count low, hot cement above 65 °C < Supplier quality not tested|Drop test: 5 drops from 1.2 m; count stitches|Reject the lot; cool the cement|PK_BAGS_HR- PK_WT_KG+
electronics|Weigher controller|1 a spout|Learns the after-flow of each fill|Wrong correction|Check-weigher link down < Cable < Slip ring worn|Compare with the check-weigher|Clean the slip rings|PK_WT_KG+ PK_WT_KG-
bolts|Spout fixings|8|M12 A2-70, about 60 Nm|Spout shakes, weight noise|Loose < Vibration < No lock washers|Hold it and feel|Tighten with lock washers|PK_WT_KG+`],
  loader: ['Truck loading machine', `
boom|Loading boom|1|Telescopic, tilts and travels|Will not extend|Limit switch < Dust < Not cleaned|Test each switch|Clean, new switch|y.dispatch- y.tat+
belt|Boom belt|1|PVC, 650 mm, 1.2 m/s|Bags slip|Worn surface < Cement film < Scraper missing|Bag gap on the belt changes|Clean; change the belt|y.dispatch-
head|Placing head|1|Two roller tables, one operator|Bags land crooked|Rollers dirty < No cleaning at shift change < Not in the list|Look at the stack|Clean the rollers|y.dispatch-
wheel|Travel wheels|4|Polyurethane on rail|Judders|Flat spot < Dragged with the brake on < Brake fault|Look and feel|Change the wheel|y.tat+
counter|Bag counter & camera|1|Photocell with AI count|Count wrong, truck held|Two bags touch < No gap control < Belt speeds equal|Camera count against weight|Set the speeds for a gap|y.tat+
drive|Drum motors|3|Oil filled, IP66|Trips|Overload < Bag jammed < Side guide bent|Current by belt|Straighten the guide|y.dispatch-
hose|De-dust hose|1|To the bay filter|Dusty bay|Hose torn < Pulled at full reach < Too short|Look at the hose|Longer hose|
bolts|Boom pivot bolts|8|M24 grade 10.9, about 1,000 Nm|Boom droops|Pin worn < No grease < Not on the route|Play at the tip|New pin and bush|y.tat+`],
  trafo: ['Power transformer', `
core|Core|1|Grain-oriented silicon steel, 0.27 mm sheets|Local heating|Two earths on the core < Earth strap touches < After transport|Core insulation resistance; ethylene in the oil|Remove the second earth|WTI+
lv|Low-voltage winding|3|Paper-insulated copper, inner|Short between turns|Paper aged < Hot for years < Overload and moisture|Furan in the oil; winding resistance|Limit the load; plan a rewind|WTI+ pw.trafo+
hv|High-voltage winding|3|Continuous disc winding, copper|Moves in a fault|Through-fault force < Clamping loose < Paper shrinks with age|Frequency-response test|Re-clamp at overhaul|WTI+ pw.trafo+
tap|On-load tap changer|1|Vacuum or oil switching, 17 steps|Contacts overheat|Carbon film < Seldom moved < Fixed tap for years|Winding resistance by tap; acetylene|Run through all taps; service|WTI+
bushing|Bushings|7|Porcelain, oil-paper insulated|Flashover|Cement dust and dew < Not washed < Stop planned without it|Tan-delta; look at night|Wash and coat with silicone|
buchholz|Buchholz relay|1|Between tank and conservator|Trips on gas|Real gas from a fault, or air < Air after oil work < Not bled|Does the gas burn? Test the gas|Do not re-energise before the gas test|WTI+
breather|Silica-gel breather|1|Orange to green when wet|Moist oil|Gel used up < Not on the round < No owner|Colour of the gel|Change the gel; test the oil|
radiator|Radiators & fans|4|Fans start at 65 °C|Runs hot|Fins full of dust < Fans off < Not cleaned|Winding temperature against load|Wash; test the fans|WTI+ pw.trafo+
bolts|Tank-cover bolts|40|M16 grade 8.8, about 200 Nm|Oil weeps|Gasket set < Age < Never re-torqued|Clean, chalk, look|Torque in sequence, new gasket|`],
  vcb: ['Switchgear panel', `
bottle|Vacuum interrupter|3|Ceramic bottle, 25–40 kA|Loss of vacuum|Bellows crack < Past its operations < No counter reading|High-voltage test across the open gap|Change all three poles|
contacts|Main contacts|3|Copper-chromium|High resistance|Worn < Many fault trips < No log|Contact resistance above 50 µΩ|Change the pole|pw.thd+
spring|Spring mechanism|1|Motor charged|Slow opening|Dry grease < Age < No timing test|Opening time against 45 ms|Clean, right grease, time it|
truck|Draw-out truck|1|Racks to test and service|Poor contact at the clusters|Dust < Door filters blocked < Not cleaned|Thermal camera|Clean, silver grease|
busbar|Busbars & joints|3|Copper, sleeved|Hot joint|Bolt loose < Heat cycles < No infra-red survey|Thermal camera: more than 10 °C between phases|Clean, torque M12 to 70 Nm|u.voltUnbal+
ct|Current transformers|3|Class 5P20 and 0.2S|Wrong metering|Shorting link left on < After a test < No checklist|Compare the three phases|Restore; sign-off sheet|pw.md+ pw.thd+
relay|Protection relay & meter|1|Numerical, with 15-minute demand|Late demand alarm|Set to block, not to forecast < Old setting < Tariff changed|Relay clock against the utility meter|AI forecast sheds load before the block ends|pw.md+
bolts|Busbar bolts|24|M12 grade 8.8, about 80 Nm|Loose, arcs|No spring washer < Quick job < No torque mark|Micro-ohm test|Torque and mark|u.voltUnbal+`],
  capbank: ['Power-factor bank', `
can|Capacitor cans|6|Self-healing film, 525 V|Swells, loses capacity|Heat and harmonics < Detuning wrong < Drives added since|Current of each can against its plate|Change the can; check the reactor|pw.pf-
reactor|Detuning reactors|2|7% (189 Hz)|Hums, hot|Fifth harmonic high < Kiln and fan drives < Filter not sized for it|Harmonic survey|Active filter|pw.pf-
contactor|Capacitor contactors|6|With pre-charge resistors|Welded shut|Wrong type fitted < Store gave a normal one < No part number on the list|Step stays on|Right type, fix the list|pw.pf-
fuse|Fuses|18|HRC|Step lost without alarm|Blown fuse < Can failed < No blown-fuse alarm|Power factor falls by a step|Change the can and fuse|pw.pf-
controller|Power-factor controller|1|12 steps, learns the best order|Hunts|Target too tight < One big step < Setting|Step count each hour|Set 0.99 with a longer delay|pw.pf-
fan|Cabinet fan & filter|1|Keeps below 45 °C|Hot cabinet|Filter blocked < Dust < Monthly round|Cabinet temperature|New filter|pw.pf-
bolts|Terminal bolts|36|M10 brass, about 25 Nm|Hot lug|Loose < Vibration from contactors < No re-torque|Thermal camera|Torque, spring washer|pw.pf-`],
  screw: ['Screw compressor', `
male|Male rotor|1|5 lobes, coated steel|Scored lobes|Dust drawn in < Inlet filter torn < Changed late|Specific power up|Exchange the air-end; 2 days|AIR_KW+ VIB+ HEALTH-
female|Female rotor|1|6 flutes|Clearance open|Wear < Oil film thin < Oil past 4,000 h|Air flow test|Exchange the air-end|AIR_KW+ HEALTH-
casing|Air-end casing|1|Cast iron|Rub|Bearing wear lets the rotor move < Bearing past life < No vibration trend|Vibration at lobe frequency|Stop before contact|VIB+
bearing|Rotor bearings|6|Angular contact and cylindrical|Outer-race damage|Water in the oil < Runs too cold, unloaded < Compressor too big for the load|Envelope spectrum; water in oil|Bearings at 40,000 h; use the variable-speed set|VIB+ BRG_T+ RUL-
seal|Shaft seal|1|PTFE lip on a sleeve|Oil leak|Sleeve worn < Dust < Room not filtered|Oil under the coupling|New seal and sleeve|BRG_T+
separator|Oil separator|1|Below 3 mg/m³ carry-over|Oil in the air|Element past life < Pressure drop above 0.8 bar < Not trended|Pressure drop|Change the element|AIR_KW+
valve|Inlet valve|1|Load and unload|Runs unloaded too much|Leaks in the plant < Pressure band narrow < No sequencing|Unload hours|Fix the leaks; one controller for all|AIR_KW+
cooler|Oil & air cooler|1|Air or water cooled|High discharge temperature|Fins blocked < Cement dust < Not cleaned|Approach above 10 °C|Blow out from inside|BRG_T+
motor|Motor|1|IE3 or IE4|Bearing noise|Grease < Over or under-greased < No quantity|Vibration at the motor end|Set the quantity|VIB+
bolts|Air-end bolts|10|M20 grade 10.9, about 590 Nm|Loose air-end|Pulsation < No lock < Service|Paint marks|Torque and mark|VIB+`],
  airline: ['Air receiver & ring main', `
receiver|Air receiver|1|10 bar, tested to IS 2825|Corrodes inside|Water stays in < Drain stuck < Not tested|Thickness test every 5 years|Repair the drain; test|
safety|Safety valve|1|Set at 8.5 bar|Leaks or sticks|Scale on the seat < Never lifted < No yearly test|Bench test|New valve in, test the old one|
drain|Automatic drain|1|Zero-loss, level sensing|Blows air all day|Dirt holds it open < Strainer < Not opened|Listen: constant hiss|Clean; about ₹1 lakh a year for each one|u.airLeak+ u.airP-
dryer|Refrigerated dryer|1|Pressure dew point 3 °C|Wet air to the plant|Condenser dusty < Room hot < Fan|Dew point meter|Clean the condenser|u.airP-
pipe|Ring main & joints|1|Galvanised or aluminium|Leaks at threads|Old joints < Vibration < No ultrasonic survey|Ultrasonic gun; night flow|Tag and fix the top 20 leaks|u.airLeak+ u.airSpec+ u.airP-
frl|Filter, regulator, lubricator|1|At each user|Bowl full of water|Drain shut < Not on the round < No owner|Look at the bowl|Auto-drain bowl|u.airP-
gauge|Pressure transmitter|1|0–16 bar, 4–20 mA|Set point too high|Pressure raised to hide a leak < Easier than fixing it < No cost shown|Pressure history|Lower by 0.5 bar: 3–4% less power|u.airSpec+
bolts|Flange bolts|8|M16 grade 8.8, about 200 Nm|Flange leak|Gasket < Age < Not re-torqued|Soap test|New gasket|u.airLeak+`],
  tower: ['Cooling-tower cell', `
blades|Fan blades|4 or 6|Glass-fibre, adjustable pitch|Vibration|Pitch differs by blade < Set by eye < No protractor|Protractor on each blade|Set all to within 0.5°|u.ctApproach+
gearbox|Right-angle gearbox|1|Spiral bevel, oil bath|Oil lost|Shaft seal < Runs in wet air < No level pipe outside|Level at the outside glass|Refill; new seal|u.ctApproach+
shaft|Drive shaft|1|Carbon tube, disc couplings|Vibration|Disc cracked < Misaligned < Structure moved|Vibration switch|Align; new discs|u.ctApproach+
drift|Drift eliminators|1 layer|PVC blades|Water lost, white plume|Panels missing < Removed for access < Not put back|Look from the top|Put them back|u.cwCoc-
nozzle|Spray nozzles|24|Polypropylene, target type|Dry patches|Blocked with scale or leaves < No side filter < Design|Look at the pattern|Clean; add a side-stream filter|u.ctApproach+
fill|Fill pack|1|PVC film, 19 mm flutes|Fouled, warm water|Scale and dust < Cycles too high, dosing off < Blowdown shut|Weigh a sample block|Clean with acid; correct the dosing|u.ctApproach+ u.cwSupply+
louvre|Inlet louvres|1 set|Glass-fibre|Splash and dust in|Broken < Sun < Age|Look|Change|u.cwSupply+
basin|Cold-water basin|1|Concrete, screen|Silt|Dust < Not drained yearly < Stop too short|Depth by stick|Desilt at the stop|u.cwCoc+`],
  pump: ['Split-case pump', `
casing|Casing halves|2|Cast iron, splits at the shaft|Leaks at the split|Gasket < Opened, reused < No spare|Drip along the joint|New gasket, torque|u.cwPumpKw+ s.hydrantP-
impeller|Double-suction impeller|1|Bronze or stainless|Pitted by cavitation|Suction too low < Strainer blocked < Basin silt|Crackling sound; suction gauge|Clean the strainer; stainless impeller|u.cwPumpKw+ s.hydrantP-
wear|Wear rings|2|Bronze, 0.3 mm gap|Water slips back|Grit < Silt in the basin < No filter|Power up, flow down|New rings: 5–8% less power|u.cwPumpKw+ s.hydrantP-
sleeve|Shaft & sleeve|1|EN8 shaft, 13% chrome sleeve|Grooved sleeve|Packing too tight < Leak chased by hand < No training|Look when repacked|New sleeve; let it drip|
seal|Mechanical seal or packing|2|Silicon carbide faces|Leaks|Dry run or grit < Flush line shut < Valve not marked|Drops a minute|Open the flush; new seal|s.hydrantP-
bearing|Bearings|2|Deep-groove ball, grease|Noise|Water in the grease < Seal leak above < Late repair|Listening rod; vibration|Fix the seal first|u.cwPumpKw+
coupling|Coupling|1|Pin and bush|Rubber powder below|Misaligned < Pipe strain < Pipe not supported|Laser alignment|Support the pipe, align|
motor|Motor or diesel engine|1|Auto start on low pressure|Does not start|Battery or selector in manual < After a test < No return-to-auto check|Weekly churn test|Selector back to auto; seal it|s.hydrantP- s.impairments+
bolts|Base & casing bolts|16|M20 grade 8.8, about 410 Nm|Pump moves|Grout < Oil and water < Age|Vibration at the foot|Regrout|`],
  turbine: ['Steam turbine & generator', `
casing|Casing (upper half)|1|Cast steel, split at the shaft|Steam leak at the joint|Bolts relaxed < Fast starts < Start-up curve not kept|Steam wisps, hot spots|Hot-tighten to the procedure|ds.cppHeatRate+
studs|Casing studs|28|M56 1%Cr-Mo-V, heated to stretch|Creep stretch|Hours at 480 °C or more < Past 50,000 h < Not measured|Stud length at overhaul|Change in sets|ds.cppHeatRate+
rotor|Rotor|1|Forged, 14 stages|Bow, vibration|Water from the boiler or a hot stop < Turning gear late < Checklist|Eccentricity before start|Turning gear until it is straight|GEN_MW-
blades|Moving blades|14 rows|12% chrome steel, shrouded|Deposits, lower output|Silica in the steam < Boiler water upset < Blowdown shut|Stage pressure up at the same flow|Wash online; correct the water|GEN_MW- ds.cppHeatRate+
nozzle|Fixed blades (diaphragms)|13|Welded, split|Erosion|Wet steam at the last stages < Vacuum too low for the load < Setting|Heat rate|Repair at overhaul|ds.cppHeatRate+
gland|Labyrinth glands|2|Spring-back segments|Air leaks in, vacuum falls|Rubbed at start < Vibration at critical speed < Slow pass|Condenser vacuum test|New segments|ds.cppHeatRate+ GEN_MW-
journal|Journal bearings|4|Tilting pad, white metal|Hot metal|Dirty oil < Oil purifier off < Not run|Metal temperature above 95 °C; oil test|Run the purifier; change the pads|GEN_MW-
thrust|Thrust bearing|1|Tilting pads both ways|Axial shift trip|Blade deposits push the rotor < Water quality < Boiler control|Axial position trend|Wash; check the pads|GEN_MW-
governor|Governor valve|3|Hydraulic, trip in 0.2 s|Sticks|Salt on the stem < No weekly exercise < Not planned|Partial stroke test|Exercise weekly|GEN_MW-
stator|Generator stator & rotor|1|11 kV, class F, air cooled|Winding runs hot|Cooler fouled < Raw water < No cleaning|Winding temperature against load|Clean the coolers; partial-discharge test|GEN_MW-`],
  boiler: ['Waste-heat boiler', `
drum|Steam drum|1|Boiler plate, 15–20 bar|Water carried over|Level swings < Kiln gas swings < Feed control slow|Steam purity|Tune the three-element control|e.whrs-
tubes|Tube bank|5 rows shown|38 mm seamless, bare or finned|Fouled, less steam|Sticky dust < Rapping weak < Hammer worn|Gas outlet temperature rises|Restore the rapping|e.whrs- WHR_GAS+
header|Headers|2|Welded stubs|Leak at a stub|Thermal fatigue < Fast by-pass moves < Operator habit|Make-up water rises|Plug or re-weld; hydro-test|e.whrs-
rapper|Rapping hammers|8|Motor shaft with drop hammers|Dust stays on|Hammer lost < Pin worn < Not on the round|Count the knocks|New hammer and pin|e.whrs- WHR_GAS+
hopper|Dust hopper & valve|1|Rotary valve|Blocked|Dust cools and cakes < Heat tracing off < Fuse|Level switch|Clear; repair the heat tracing|WHR_GAS+
valve|Safety valve|2|Spring loaded, IBR stamped|Simmering|Seat cut < Lifted with dirt < No clean steam|Steam at the vent|Lap or change; inspector's record|
casing|Casing & insulation|1|Sealed plate, 200 mm wool|False air|Expansion joint cracked < Age < No oxygen check|Oxygen in against out|New joint|e.whrs-
bolts|Manhole bolts|16|M24 heat-resistant|Leak at the door|Gasket reused < No spare < Store|Steam wisp|Graphite gasket|`],
  pv: ['Solar module & inverter', `
frame|Frame|1|Anodised aluminium|Bent in wind|Clamp loose < Not torqued < Contractor check missing|Look along the row|Torque clamps to 16 Nm|
glass|Front glass|1|3.2 mm tempered, anti-reflection|Dust film|Cement dust < Rain is rare < Cleaning cycle fixed, not by loss|Clean one string and compare|Clean when the loss pays for it|ds.solarPr- e.green-
cells|Cells|60 or 72|Mono PERC, half-cut|Micro-cracks, hot spot|Walked on, or hail < Cleaning practice < No walkway|Drone thermal survey|Change the module|ds.solarPr-
eva|Encapsulant (EVA)|2 sheets|0.45 mm|Turns brown|Ultraviolet and heat < Cheap batch < Lot not tested|Output by age|Warranty claim|ds.solarPr-
backsheet|Back sheet|1|Weather-proof film|Cracks, leakage current|Ultraviolet < Age < Type|Insulation test after rain|Change or coat|ds.solarPr-
jbox|Junction box & diodes|1|Three by-pass diodes, IP68|One third lost|Diode failed < Shaded for years < Grass or dust line|Thermal: one third is warm|New box; cut the grass|ds.solarPr-
connector|MC4 connectors|2|1,500 V|Burnt|Two makes mixed < Site spares < No rule|Thermal camera|Same make both sides|ds.solarPr- e.green-
clamp|Clamps, rail & bolts|4|M8 stainless, 16 Nm|Module slides|Loose < Vibration by wind < No check|Pull by hand|Torque|
inverter|Inverter power stack|1|IGBT modules, film capacitors|Trips at noon|Hot < Filter blocked < Dust|Derating log|Clean the filters|ds.solarPr- e.green-`],
  rack: ['Control-system cabinet', `
cabinet|Cabinet|1|IP54, filtered|Hot inside|Filter blocked < Dust < Monthly round|Temperature inside|New filter|CCR_T+
controller|Controller pair|2|Redundant, bumpless switch-over|No standby|Sync lost < Different firmware < Patch on one side|Diagnostic lamp|Load both the same|d.completeness-
io|Input and output cards|8 shown|16 channels each|One channel drifts|Reference ages < Heat < Room cooling|Compare with a calibrator|Swap the card|d.completeness-
terminals|Terminal blocks|40 shown|Spring clamp|Loose wire, noisy tag|Screwed before spring type < Old panel < Never pulled|Pull test at the stop|Re-terminate|d.completeness-
psu|Power supplies|2|24 V, 40 A, with diode module|One dead, not noticed|Alarm not wired < Project shortcut < No test|Read the contact|Wire the alarm|d.completeness-
switch|Network switch|2|Ring, managed|Data stops without a sound|Port at error state < Patch cable < Change without a ticket|Time of the last value|Watchdog on every feed|d.latency+ d.completeness-
server|Historian & AI edge server|1|RAID disks, twin power|Feed stalls|Patch restarted the service wrongly < No after-patch test < Change control|Queue length|Restart in order; test after every patch|d.latency+ d.completeness-
ups|UPS & battery|1|30 minutes|Fails when needed|Battery aged in heat < Room warm < Cooling|Load test twice a year|New battery set|CCR_T+`],
  xrf: ['X-ray analyser', `
tube|X-ray tube|1|Rhodium anode, 3–4 kW|Intensity falls|Anode and window age < Hours < No tube log|Monitor pellet counts|Drift-correct; order a tube at 80% life|l.crmDrift+
crystal|Crystal changer|1|LiF 200, PET, multilayer|Peak moves|Room temperature moved < Air conditioning tripped < No standby|Peak-angle check|Hold results; restore 22 °C|LAB_T+ l.crmDrift+
goniometer|Goniometer & detectors|1|Flow and scintillation counters|Noise|P10 gas low < Bottle not changed < No alarm|Pressure at the bottle|Change the bottle|l.crmDrift+
vacuum|Vacuum pump|1|Below 10 Pa|Light elements read low|Oil dirty < Past 3 months < Not logged|Pump-down time|Change the oil|l.crmDrift+
pellet|Pressed pellet|1 a sample|40 mm, steel ring, 200 kN|Grain-size error: lime reads low|Coarse grind < Worn mill media < Change by count missed|Residue on 45 µm of the pellet powder|New media; repeat the last hour|l.crmDrift+
press|Pellet press|1|Automatic, 200 kN|Cracked pellet|Die worn < No binder < Tablet empty|Look at the face|Polish or change the die|l.tat+
puck|Grinding mill (puck)|1|Tungsten carbide or steel, 60–120 s|Coarse powder|Puck and ring worn < Used past 5,000 samples < No counter|Weigh the puck|New set; count samples|l.crmDrift+
robot|Sample robot|1|Six axes, takes pneumatic-tube carriers|Late results|Carrier stuck in the tube < Seal worn < No spares|Queue time|Send by hand; new seals|l.tat+`],
  chiller: ['Chiller & air handler', `
compressor|Compressor|2|Screw or scroll, R134a or R410A|High current|Condenser hot < Coil dusty < Not washed|Head pressure|Wash the coil: 10–20% less power|b.hvacKw+ b.cop-
condenser|Condenser coil & fans|1|Copper tube, aluminium fin|Blocked fins|Cement dust < Next to the yard < No screen|Approach above 8 °C|Wash monthly; add a screen|b.cop- b.hvacKw+
evaporator|Evaporator|1|Shell and tube|Low capacity|Scale < Water not treated < Dosing off|Approach above 3 °C|Descale; treat|b.cop-
valve|Expansion valve|1|Electronic|Hunts|Low refrigerant < Small leak < No leak test|Superheat|Find the leak, recharge|b.cop-
filter|Air filters|6|MERV 8 and 13|Low air flow|Loaded < Time based, not by pressure < No gauge|Pressure drop|Change at 250 Pa|b.zonesInBand-
coil|Cooling coil & fan|1|Six rows, backward fan|Room warm|Coil iced or fouled < Low flow < Filter|Coil outlet temperature|Defrost; clean|b.zonesInBand-
controls|Controls & sensors|1 set|BACnet, set point 24 °C|Cools empty rooms|Schedule off < Overridden by hand < Never reset|Trend of set points|Clear overrides nightly|b.hvacKw+ b.zonesInBand-
bolts|Anti-vibration mounts|8|M16 with spring mounts|Noise in the building|Spring flat < Age < Not checked|Look at the gap|New mounts|`],
  ro: ['Water treatment train', `
vessel|Pressure vessel|2 shown|Glass-fibre, 8 inch, 6 elements each|Leaks at the end cap|O-ring cut < Fitted dry < No glycerine|Conductivity by vessel|New O-ring|u.reuse-
membrane|Membrane element|1 opened|Thin film, 37 m²|Fouled|Biofilm < Chlorine off, SDI above 5 < Media filter not backwashed|Pressure drop up 15%|Clean with alkali, then acid|u.reuse- u.stpBod+
spacer|Feed spacer & permeate tube|1|Mesh between sheets|Channels block|Scale at high recovery < Antiscalant pump < Drum empty|Recovery against pressure|Refill; lower recovery|u.reuse-
pump|High-pressure pump|1|Multistage, 12–16 bar|Low pressure|Wear < Grit < Cartridge filter by-passed|Pressure at shut-off|New stage set|u.reuse-
cartridge|Cartridge filter|1|5 µm|Blocked weekly|Media filter passing < Sand low < Never topped up|Pressure drop|Top up the media|u.reuse-
diffuser|Air diffusers|6|Rubber membrane, fine bubble|Large bubbles, high BOD|Membrane torn < Age 5 years < No plan|Bubble pattern; dissolved oxygen below 2 mg/l|Change the set|u.stpBod+
media|Biofilm carriers|—|Plastic wheels, 500 m²/m³|Biomass lost|Shock load < Canteen grease < Trap not cleaned|Brown film on the wheels|Clean the grease trap; reseed|u.stpBod+
bolts|Clamp bolts|12|M12 A4-70, about 60 Nm|Vessel moves|Loose < Vibration < No check|Look|Tighten|u.waterUse+`],
  cems: ['Stack emission monitor', `
dust|Dust monitor|1|Laser scatter, across the duct|Reads high|Lens dirty < Purge fan filter < Not on the round|Zero and span shutter test|Clean the lens; new filter|u.stackPm+
probe|Gas probe & filter|1|Heated 180 °C|Low flow|Dust < Blow-back off < Air|Flow alarm|Blow back; new filter|u.nox-
line|Heated sample line|1|180 °C|Sulphur dioxide reads low|Cold spot, acid condenses < Heater zone failed < No zone alarm|Touch and thermal camera|New zone|u.nox-
bench|Gas bench|1|Infra-red or ultraviolet|Drift|Mirror ages < Temperature < Shelter cooling|Daily zero and span|Calibrate; service|u.nox+ u.nox-
flow|Flow & temperature|1|Ultrasonic or pitot|Load in kg/h wrong|Pitot blocked < Purge < No check|Against a traverse|Clean|u.stackPm+
bottles|Calibration gas|4|Certified, traceable|Out of date|Not reordered < No reminder < Store|Date on the label|Reorder at 90 days|
logger|Data logger|1|Sends to the pollution board server|Gap in the record|Network < SIM or router < No watchdog|Last sent time|Buffer and resend|u.stackPm+
bolts|Flange bolts|8|M16 A4|Air leaks in|Gasket < Age < Not checked|Oxygen reads high|New gasket|u.nox-`],
  camera: ['Number-plate camera & barrier', `
housing|Housing & sun shield|1|IP67, heater|Fogs inside|Seal cut < Opened in the rain < No spare seal|Picture is grey at dawn|New seal, silica bag|ANPR- CAMS-
lens|Lens|1|Motor zoom, 8–32 mm|Soft picture|Focus moved < Vibration of the post < Not locked|Read rate by lane|Refocus and lock|ANPR-
sensor|Image sensor|1|Global shutter, 60 frames/s|Blur at night|Shutter too slow < Auto mode < Set-up|Night read rate|Fix the shutter at 1/1000 s|ANPR-
ir|Infra-red lamp|1|850 nm, 30 m|Dark plates|LED aged < 3 years of nights < No hours log|Picture brightness|New lamp|ANPR-
edge|Edge AI unit|1|Reads plates on site|Wrong character|Hand-painted plates < Not in the training set < No feedback loop|List of corrected plates|Retrain with corrected plates|ANPR-
poe|Network & power|1|PoE+ switch, surge arrester|Camera offline|Lightning or loose plug < No arrester < Skipped at site|Port state|New arrester|CAMS-
barrier|Barrier arm & motor|1|3.5 m, 1.5 s, loop detector|Stays up or hits a truck|Loop cut < Road repair < No drawing on site|Loop test|Recut the loop|
bolts|Post & base bolts|4|M20 anchors|Post leans|Hit by a mirror < No bollard < Layout|Level on the post|Reset; add a bollard|CAMS-`],
  weighbridge: ['Road weighbridge', `
deck|Deck|1|Steel or concrete, 18 × 3 m, 60–100 t|Touches the frame|Stones in the gap < Not swept < Shift start check|Slide a card round the edge|Clean the gap daily|y.wbUtil+ y.tat+
loadcell|Load cells|8|Double-ended or column, C3, 30 t, IP68|One corner reads low|Water in the cable < Rat damage < No conduit|Corner test with one axle|Change the cell; recalibrate; 6 h|y.wbUtil+ y.queue+
rocker|Rocker pin & cups|8|Hardened, self-centring|Does not return to zero|Dirt in the cup < Pit floods < Drain blocked|Zero after each truck|Clean, grease, clear the drain|y.wbUtil+
limit|Side stops|4|3 mm gap|Shifts under braking|Gap wrong < Truck brakes hard < No speed limit|Feeler gauge|Reset; speed hump before it|y.tat+
jbox|Summing box|1|Trimmers, silica bag|Noise|Damp < Lid not sealed < After a repair|Resistance of each cell|Dry, seal|y.wbUtil+
indicator|Indicator & printer|1|Class III, sealed by Legal Metrology|Held for verification|Stamp expired < No reminder < Yearly date missed|Date on the seal|Book 30 days ahead|y.queue+ y.tat+
position|Position sensors & lights|2|Laser or infra-red|Axle off the deck, wrong weight|Beam blocked or by-passed < Rush < Not alarmed|Compare gross by driver|Repair; block the ticket if not in place|y.queue+
bolts|Foundation bolts|32|M24 grade 8.8, about 710 Nm|Base plate rocks|Grout < Water < Drain|Tap test|Regrout with epoxy|y.wbUtil+`],
};

const parse = (id, [name, text]) => ({ id, name, pieces: text.trim().split('\n').map((l) => { const [pid, n, qty, spec, fail, why, check, fix, sig = ''] = l.split('|'); return { id: pid, name: n, qty, spec, fail, why: why.split(' < '), check, fix, sigs: sig.split(' ').filter(Boolean).map((s) => ({ id: s.slice(0, -1), dir: s.endsWith('+') ? 1 : -1 })) }; }) });
export const ASSEMBLIES = Object.fromEntries(Object.entries(A).map(([k, v]) => [k, parse(k, v)]));

/* What usually goes first in each assembly, most common first. General trade experience, to be replaced by Sagar's own breakdown history. */
export const OFTEN = {
  hammer: 'hammers bars bearing', pgnaa: 'moisture electronics detector', belt: 'troughing belt scraper', reclaimer: 'chain blades bladebolts', stacker: 'belt probe bogie', table: 'liner dam nozzle', roller: 'tyre seal bearing', cage: 'blades seal bearing', planetary: 'lube pads planets',
  filter: 'bag diaphragm valve', fan: 'impeller bearing coupling', level: 'buildup antenna relief', airslide: 'pad blower fabric', extract: 'segment rods probe', cyclone: 'cone flap probe', calciner: 'bricks burner thermo', lining: 'bricks coating key', burner: 'swirl axial castable', nodule: 'freelime alite melt',
  girth: 'spray pinion girth', support: 'bush scoop roller', inlet: 'lamella probe housing', grate: 'plates seal clinker', hood: 'seal door lining', breaker: 'rings bars bearing', mill: 'balls diaphragm liners', spray: 'nozzle filter pump', spout: 'cut loadcell saddle', loader: 'belt counter head',
  trafo: 'breather radiator bushing', vcb: 'busbar contacts relay', capbank: 'can contactor fuse', screw: 'separator cooler bearing', airline: 'pipe drain dryer', tower: 'fill nozzle gearbox', pump: 'seal wear bearing', turbine: 'gland blades governor', boiler: 'tubes rapper hopper', pv: 'glass inverter jbox',
  rack: 'ups terminals psu', xrf: 'puck vacuum tube', chiller: 'condenser filter controls', ro: 'membrane cartridge diffuser', cems: 'probe bottles dust', camera: 'lens ir poe', weighbridge: 'loadcell position rocker',
};

/* Which assembly stands behind each component. A plant's own look wins over the machine's general model. */
const OF = {
  crusher: { rotor: 'hammer', analyser: 'pgnaa', belt: 'belt' }, stockpile: { pile: 'reclaimer', machine: 'stacker' },
  vrm: { table: 'table', rollers: 'roller', classifier: 'cage', gearbox: 'planetary' }, baghouse: { bags: 'filter', fan: 'fan' },
  silo: { stock: 'level', aeration: 'airslide' }, gdpDome: { stock: 'level', aeration: 'extract' }, preheater: { top: 'cyclone', mid: 'cyclone', bottom: 'cyclone', calciner: 'calciner', idfan: 'fan' },
  kiln: { shell: 'lining', burner: 'burner', bed: 'nodule', drive: 'girth', tyres: 'support', inlet: 'inlet' }, cooler: { grate: 'grate', fans: 'fan', hood: 'hood', breaker: 'breaker' },
  ballmill: { chambers: 'mill', separator: 'cage', spray: 'spray', drive: 'girth' }, packer: { packers: 'spout', loader: 'loader', dust: 'filter' },
  substation: { trafo: 'trafo', switch: 'vcb', apfc: 'capbank' }, compressors: { units: 'screw', header: 'airline' }, coolingtower: { fan: 'tower', basin: 'pump' },
  power: { turbine: 'turbine', boiler: 'boiler', solar: 'pv' }, whr: { boiler: 'boiler' }, solar: { solar: 'pv' }, ccr: { dcs: 'rack', xrf: 'xrf' }, office: { hvac: 'chiller' },
  water: { ponds: 'ro' }, stack: { cems: 'cems' }, gate: { anpr: 'camera', wb: 'weighbridge' }, pumps: { pumps: 'pump' },
};
export function assemblyOf(eq, part) {
  if (!eq || !part) return null; if (eq.model === 'silo' && part === 'aeration' && eq.id === 'clksilo') return ASSEMBLIES.extract;
  return ASSEMBLIES[OF[eq.look]?.[part] || OF[eq.model]?.[part]] || null;
}
