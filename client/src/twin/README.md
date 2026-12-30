# Digital twin: client

The twin shows one plant as a single live model that you can open down to one signal, rewind and forecast, and test changes on. It works for all six plants.

Working on another part of the dashboard? Start with [CHANGES.md](CHANGES.md): what changed, how to link to a machine, and what you can reuse.

Route: `/twin` (menu item: Digital twin). Data: `GET /api/twin?plant=ID`, described in `server/twin/README.md`. The address keeps the view: `plant`, `mode` (`why`, `whatif`, `plans`), `asks` (the plans being checked), `zone`, `eq`, `cmp`, `pc`, `sig`, and `lot` for the way of one cement lot.

## What the page does

| Part | What it is for |
|---|---|
| **Operate** | Plant → zone → machine → part → piece → signal. Each part has its live signals, how it usually fails and what to do. Each signal has its limits, its last 8 hours (illustrative) and where the number comes from. |
| **Why** | The cause-and-effect chain of each open advisory, step by step on the model, with evidence and actions a person approves. "Follow a tonne" shows when a change here reaches the rest of the plant. |
| **What-if** | Ready-made playbooks, typed scenarios, levers and disturbances, a plan finder, a timed procedure for the shift, scenario comparison and a report. |
| **Plans** | Each department sets the change it wants and sees the answer it would get alone. "Put them together" runs all of them at once: which limit is passed, whose plans do it, what the saving really is, how to make them fit, and what upset the plant can still take. |
| **Time machine** | 24 h, 7 days or 30 days, back and ahead. Zone colours follow the chosen moment. Any KPI can be plotted, and a moment can be pinned. |
| **Places** | The footprints button over the model. Stand at eye level beside the kiln, the fans, the mill, the gate and more, or fly over the whole process. |
| **Guided** | Walk the process, AI patrol (the losses, largest first) and Play the incident (admin only). |
| **Ask S!a** | Questions about what is on screen. |

## Files in this folder

| File | What it is |
|---|---|
| `index.js` | Default-exports the page. `App.js` lazy-loads it with `import('./twin')`. It also makes the twin open on Gudipadu: a link with only `?plant=` (the side menu carries the filter of the last dashboard) drops the plant. A link that also names a zone, machine, lot or mode keeps it, and so do a reload and Back. The site picker is in the page header. |
| `Twin.js` | The page: state, address, modes, guided tours, reports. |
| `Twin3D.js` | The canvas: camera, picking, labels, effects. The picture quality is the person's choice (Layers menu), kept in the browser under `clinkeriq:twin-quality`. Nothing lowers it by itself. The page shows the plan view when WebGL is missing. |
| `SiteDrawing.js` | The plan view: a site layout drawing with a top-view symbol for each machine, at its real place in the model. Also what the page shows when WebGL is missing. |
| `TwinPlan.js` | The small zone map. Used by `pages/Command.js` as the command centre's mini map, so keep its props (`zones`, `flow`, `overlay`, `selected`, `onSelect`, `compact`) and its default export. |
| `twin.css` | Every twin style rule. Imported by `Twin.js` and `TwinPlan.js`. |
| `scene/` | The 3D plant, no React. `world.js` owns the scene. `machines.js`, `pyro.js` and `utilities.js` build the machines from `parts.js` (motors, gearboxes, fans, valves, ladders, stairs). `packing.js` is the packing plant. `site.js` is the ground plan and conveyors of the standard plants; `gudipadu.js`, `gudipaduLand.js` and `gudipaduPlant.js` are the surveyed Gudipadu works. `shots.js` says how the camera frames each part and whether the machine opens. `crew.js` puts people beside the machines, `views.js` finds the places to stand and the path of the flight. `bench.js` is the workbench where a part is taken apart, `assemblies.js` the 46 assemblies it can show. `detail.js` makes the surface textures and weathering, `materials.js` holds every physical colour (HSL), `kit.js` the building helpers. |
| `model/` | Calculations, no React and no DOM. `whatif.js` the what-if model, `chain.js` the failure chains, `together.js` the check of several plans at once, `playbooks.js` the ready-made cases, `places.js` the list of places to stand, `say.js` the typed-scenario reader, `answer.js` the twin's own answers, `deep.js` the curves inside a machine, `anatomy.js` the pieces of every assembly and how each fails, `rootcause.js` the ranking of likely causes, `trucks.js` and `lanes.js` the lorry simulation, `stops.js` the played stop, `thermal.js` surface temperatures, `loss.js` and `lot.js` the two grey views, `reasons.js` the plain words for each loss (what we see, why, what it costs, how to fix it), `gate.js`, `plates.js`, `cameras.js` and `gateplan.js` the gate, `questions.js` ready questions for Ask S!a, `events.js` the marks on the time machine, `signals.js` shared helpers. |
| `panels/` | The side panel, the dock under the stage and the cards. |

## The what-if model

It is a reduced-order process model that runs in the browser, not a trained model. Every relation is one number in `COEF` at the top of `model/whatif.js`, with its meaning next to it; the page lists them under "How the model works". The values are typical for the industry. Replace them with values fitted on plant data when there is any.

- Every result is compared with doing nothing over the same time.
- The shaded band is 48 runs with every coefficient varied by about ±20%. "Every limit held in N of 48" counts a run only if the plan passes no hard limit at the end, and none on the way that doing nothing would not also pass.
- The plan finder widens its safety margin until 95% of those runs hold, or reports the best it found.
- With a quality incident open, the cost of cement that misses its grade is set so that a month of doing nothing costs what the advisory says.
- A planned repair starts halfway to the earliest predicted failure. Running slowly to spare the machine ends when the repair is done.
- Rupee values are estimates on simulated data. Nothing writes to the control system.

### Failure chains

Some results feed back into others: a full ID fan starves the kiln of air, unburnt fuel cools the burning zone, sulphur comes back in the hot meal, a cyclone blocks, the kiln stops. These loops sit in `solve()` and do nothing until a value in `EDGE` is passed, so in normal running the model gives the same results as without them. `STAGES` names the steps in order; `chain.js` says what set off what, and until when undoing the cause still helps. The "Failure chain" tab appears when a run has one.

### Plans

`together.js` runs every combination of the departments' plans. From that come the smallest groups that pass a limit, the pairs that cost each other money, and each plan's fair part (its average contribution over every order the plans could be made in). The "How sure" tab repeats the check with every relation varied by about ±20% and lists the assumed figures the answer turns on.

- The example it opens with is searched for from the plant's own readings: a set in which each plan passes alone and the set does not. If there is none, it shows the usual requests and says they fit.
- It starts from the mean of the last quarter of an hour (`whatif.steady`), so one jumpy reading does not decide a plan for a week. With an incident open it starts from the plant as it is this minute. The page says which.
- The figures describe the model, not a Sagar plant. A process engineer should check the assumed ones in `COEF` before anyone acts on a result.

To add a playbook, add one entry to `BOOKS` in `model/playbooks.js`. To add a lever, add one to `LEVERS` and use it in `solve()`.

## The look

- Machines are drawn grey and weathered, so colour in the interface means status. Lines and corners are square, and figures use a fixed-width face.
- Equipment codes such as `431-KL2` (area, machine, number) come from `CODE` in `server/twin/equipment.js`. They follow common cement-plant numbering for the demo. Replace them with Sagar's own tag list when there is one.
- A tag over a machine is a plain nameplate: name, code, and a mark only when something is wrong. The hover card names the signal behind the mark (`model/tag.js`).
- "Why not 100%?" lists the open advisories by money lost, largest first. The figures are the advisories' own `impactLakh`.
- Bolts, treads and other small parts carry `fine` and are drawn only near the camera. Foundations use the `base` material, which a cutaway never cuts.
- Rain marks, dust and rust sit where they would on a real wall: dark runs below ledges, a damp foot, the bands left by each concrete pour. They come from the `rain` layer and the `RAIN` block in `scene/detail.js`, one texture read per pixel. Keep it that way: the same marks worked out in the shader made close views a third slower.
- Steam and dust rise only where a machine makes them, and stop when it stops. A machine asks for them with `api.plume`.
- A building kit with `earth = true` sets its footings 16 cm into the ground, so nothing floats on uneven land.
- To change how a part is framed, edit its entry in `scene/shots.js`. Parts without an entry use their label point.

## Take apart and root cause

Every part opens on a workbench as a set of pieces: bearings, seals, bolts, liners, cards. Parts that sit behind a cover open there by themselves.

- `model/anatomy.js` has one line per piece: quantity, build, failure, three levels of why, how to confirm it, what to do, and the signals that move when it fails (`VIB+` rises, `RUL-` falls). `OFTEN` lists what usually goes first.
- `scene/assemblies.js` draws each piece under the same id. `mm` is the real size of one drawing unit and feeds the scale bar.
- `model/rootcause.js` ranks the pieces from live signals: the nearer a signal is to its limit on the failing side, the more it speaks for the piece. It says what to check first. A person confirms the cause.
- Pieces, sizes and torques are typical for the machine type, not Sagar's. Replace them with Sagar's parts list and breakdown history.

To add an assembly: add it to `anatomy.js`, draw it in `BENCH` with the same piece ids, and point the part at it in `OF`.

## What costs money now

The panel starts from Sagar's own problems, not from a list of AI models. `panels/Pain.js` shows `data.pain`; the rules and sums are in `server/twin/` (see its README).

- Three figures that are never added together: raised in an advisory, raised by nobody, and a cost that comes once if a machine breaks down.
- Each line opens to its sum in words, a table of where the money goes, the next step with the person who does it, and the models that see, expect or advise on it (`panels/Watch.js`: what each model read, what it would get wrong, how far to trust it).
- "Not explained yet" is always shown. A loss that needs data Sagar has not given is listed and not counted.

## The grey views

The plant goes grey and only the answer keeps its colour. `World.answer()` takes `{ by, link }`.

- **Losses in red** (`model/loss.js`): the machines that lose money, deeper red for more. The scale differs at each plant, so never compare the red of two plants. The button is beside Thermal. `panels/Loss.js` explains it: a list numbered like the tags, and one card for each loss with the reason, the fix, who does it, how to be sure first and what comes back. A new loss in `server/twin/losses.js`, or a new advisory key, needs a line in `model/reasons.js`; without one the card falls back to the server's own text.
- **Where this cement came from** (`model/lot.js`, `panels/Lot.js`): one lot followed back through its own kiln line, mill and silo, with what its strength was lost to and how early that could have been known. Links carry `line` and `mill`, and each belt has a `slot`, so only its own route stays lit.
- The surfaces that keep their colour write a value below zero into the alpha channel; the last step of the picture (`scene/grade.js`) takes the colour out of everything else. In Lite quality that step is missing, so trees and sky keep their colour.

## The gate

- `scene/gate.js`, `yard.js`, `boards.js`, `gatesigns.js` and `gear.js` draw the canopy, booths, barriers, weighbridges, holding yard, call board and lane signs. `scene/people.js` and `staff.js` draw the people. `model/gateplan.js` holds where everything stands.
- Order of events: road, holding yard, called by number on the board, plate read at the barrier, checks, weighbridge. First come, first served for each kind of load.
- `scene/gatecam.js` takes a real picture of the lorry at the barrier from where the camera hangs, and the close-up of its plate. The page says "Drawn from the model, not video". No faces are read.
- `model/plates.js` decides how sure the reading is. Under the limit the barrier waits and a person confirms or types the number. "Play a misread plate" shows it.
- `model/gate.js` works out the card: who passes 120 minutes, why the line is slow, what to do now and what that saves. It uses the moving lorries, so card and picture always agree. Plates, bookings and papers are made up.

## Thermal view

`model/thermal.js` gives the outside of every part a temperature: from a live sensor on that surface, worked out from a live temperature inside, or a typical value. The panel says which. `World.warm()` hands them to the machine's shader as up to eight boxes (`irGroup` in `scene/detail.js`); `infra.value` turns the view on for every surface at once. The palette is `IR` in `scene/materials.js`; the legend in `Twin.js` and `twin.css` must follow it. A machine's thermal values must be set before its first picture, because the shader takes them when it is built.

## A played stop

- `model/stops.js` has it all, without React. `newStop()` freezes the plant at the start, `advance()` is one tick, `press()` moves the request on, `now()` reads the stage and the losses, `patch()` gives the equipment tree as it reads during the stop.
- Who waits: the plant is a chain of units with a stock between each pair. Clinker and cement stocks are live. The blending silo (20 h of kiln feed when full) and the limestone pile (5 days) are assumed: replace `MEAL_H` and `PILE_H` when the tonnes are known.
- Repair hours are those of predictive maintenance (`server/sim/assets.js`), with 12 h for the crusher and 6 h for the packers as typical values.
- A request closes only after the reading that tripped has stayed inside its limit for `HOLD` hours. A repair cut short does not settle, and the request stays open.

## Ground, planting, lorries and bags

- No surface repeats. `scene/detail.js` reads its texture at shifted places and mixes the readings, so a pattern never lines up. Walls and plates keep their joints, with each piece shaded on its own.
- `scene/land.js` paints a site map from the plant's real roads, yards and planting. The ground shader and the trees both read it, so grass stops where lorries drive. The shader shapes each plant from its own seed.
- `model/trucks.js` runs every lorry through its journey: holding yard, call, gate, empty weighing, bay, loading, sheeting, full weighing, seal, out. `model/lanes.js` holds the lanes. `scene/trucks.js` only draws the result.
- The number queueing, the bay rates and a stopped weighbridge come from `/api/twin`. Standing times run six times faster than at the works (`PACE`); the page says so. Lorry numbers and customers are made up.
- `scene/bags.js` is the one cement bag: woven tapes, printed face, valve corner and chain-stitched ends. The packers, belts, lorries and the workbench all use it. Thread is modelled on the nearest bags only.

## When there is no language model

`POST /api/sia/ask` replies with `engine: "rules"` or `"fallback"` when no model is configured. The twin then answers from live values with `model/answer.js` and labels the answer that way. Typed what-ifs never use a language model, and the page says which words it could not use.

## What you may edit

Anything inside `client/src/twin/` and `server/twin/`.

Use design tokens (`var(--app-…)`) for colours. Do not type hex values.

## Shared files you must NOT edit

Changes needed in any of these go to the repo owner:

- `client/src/App.js`, `client/src/components/Shell.js`
- `client/src/components/Assets.js`
- `client/src/styles/additions.css` (put twin rules in `twin.css`)
- `client/src/copilot/tours.js`, `client/src/copilot/knowledge.js`
- `server/routes/*` (including `sia.js`)
- `client/package.json`, `server/package.json`

`Twin.js` also imports shared helpers (`../lib/*`, `../components/ui`, `../components/Advisory`, `../components/factory`, `../components/Assets`). Use them as they are.

## Things other files depend on

- The guided demo (`tours.js`) finds the page by `.twin-story`, `.twin-walk`, the panel title "AI across …" and the button text "Walk the process". If you rename any of these, the S!a tour for the twin stops working. Ask the repo owner first.
- "Play the incident" calls `POST /api/demo/incident` and `POST /api/demo/reset`, and polls `GET /api/advisories` and `GET /api/impact`. Its steps are: incident starts, advisory appears, a person approves each action, zone recovers.
- `pages/Command.js` imports `../twin/TwinPlan`.

## How to run

```
npm run dev --prefix server        # API on :4000
npm start --prefix client          # client on :3000
npm run selftest --prefix server   # server checks, includes the twin
```

Sign in as `admin` (password `Astrikos2026`). Only `admin` sees Play the incident and Reset demo.

## Gudipadu (GDP)

Gudipadu is drawn as the real plant stands and is the plant the page opens on. The other five keep the generic layout.

- `server/twin/gudipadu.js` holds the machine positions, `scene/gudipadu.js` the ground, roads and sheds, `scene/gudipaduPlant.js` its own machine models.
- Positions were measured on public satellite images (0.36 m per pixel) and are good to a few metres. Heights were read off Sagar's film. None of this comes from Sagar drawings. The position of the waste-heat boilers is assumed.
- After moving anything, lay a straight-down render over the satellite view to check it.
- Light, sky and ground colours are shared with the other plants. Fog only hides the far edge of the terrain.
