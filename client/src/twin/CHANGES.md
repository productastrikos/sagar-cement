# Digital twin: what changed, and what it means for the rest of the app

27 December 2026, last updated 30 December. For developers working on the other parts of the dashboard. How the twin works inside is in [README.md](README.md); the API is in [server/twin/README.md](../../../server/twin/README.md).

## In short

- Every change to the twin is inside `client/src/twin/` and `server/twin/`. No route, simulation file or `package.json` was touched, and there is no new dependency. The one addition outside is [plain-word explanations](#plain-word-explanations-29-december) for all pages. After you pull, nothing needs installing.
- `/api/twin` only gained fields. Nothing was renamed or removed, so pages that already read it keep working.
- `TwinPlan` (the mini map on the plant command centre) has the same props and default export.
- The names the guided tour looks for (`.twin-story`, `.twin-walk`, "AI across …", "Walk the process") are unchanged.

## What the twin does now

| Area | Before | Now |
|---|---|---|
| 3D plant | Simple blocks for each zone | Detailed machines for all six plants. Gudipadu is drawn from satellite pictures and film of the real plant, and the page opens on it |
| Drill-down | Plant and zone | Plant → zone → machine → part → piece → signal. Every part opens on a workbench as separate pieces, down to bolts and seals |
| Root cause | Text on the advisory | **Why** mode: cause-and-effect chain on the model, then a ranked list of the pieces to check first, each with three levels of why, how to confirm it and what to do |
| What-if | None | Up to 15 ready playbooks (6 at a grinding unit), typed scenarios, sliders, a plan finder, a comparison and a report |
| Failure chains | None | One upset sets off the next, up to a kiln stop, with the time left to act. A playbook shows one, and any what-if that starts one gets its own tab |
| Plans | None | A fourth mode. Each department's change is checked alone, then all of them at once: what clashes, who causes it, what the saving really is and how to make them fit. A set of plans can be shared as a link |
| Views | Whole plant and machine | Also at eye level in up to nine places, and one flight past every step of the process |
| Realism | Even weathering | Rain marks and pour bands on concrete, fuller trees, footings in the ground, steam and dust at their sources, people beside the machines. The evening light is the same |
| Time | Live only | 24 h, 7 days or 30 days, back and ahead |
| Trucks | Still models | Each lorry runs from gate to exit: empty weighing, bay, loading, tarpaulin, full weighing. Numbers in the queue and stopped weighbridges come from the Yard data |
| Thermal view | Kiln shell only | The whole plant, as an infrared camera would see it, with the temperature on every tag. Each figure is marked live sensor, worked out or typical |
| Machine stops | None | **Play a stop**: which machine, down for, tonnes and rupees lost, who waits and when, a drafted repair request, and closing only when the reading proves the repair |
| Events | Advisory lines only | Marks for stops, requests, advisories, approvals and lab results under the time chart. Selecting one goes to that moment and machine |
| Gate | Simple barrier and lanes | Canopy, booths, three weighbridges, holding yard, call board, people, and four cameras to look through. Each lorry waits, is called, has its plate read and its booking checked. A plate the camera is unsure of waits for a person |
| AI | A list of models | **What costs money now**: losses by problem, with the sum, the next step and the person. Raised and not raised are kept apart |
| Losses on the plant | None | The plant goes grey and the machines that lose money turn red. The **Losses** button is beside **Thermal**. The side panel gives the reason and the fix for each red machine |
| Site | A filter under the header | A picker in the page header. The twin opens on Gudipadu, whatever plant the dashboard before it showed |
| Picture quality | Went down by itself on a slow computer | Stays as the person set it |
| One lot of cement | None | **Where this cement came from**: a lot followed back to its kiln days, what its strength was lost to, and which sister plant got the same clinker |
| Labels | Card with a coloured edge | Plain nameplate in the dashboard's theme. Details appear on hover |

### Two things to know about stops

- The simulation has no breakdown of its own, so the stop is played in the browser from the live plant. It changes nothing on the server, other pages do not see it, and a reload ends it. The headline figures under the model stay live and say so.
- Repair requests stay inside the twin. When there is a maintenance endpoint, `press(stop, 'sent', form)` in `model/stops.js` is the place to post the request.

## Plain-word explanations (29 December)

A new folder, `client/src/explain/`, explains technical boxes, panel titles, table heads and short forms on every page. A click or Enter opens a card: what it is, how to read it, why it matters. Marked boxes show a small "?", heads and short forms a dotted line.

- The pages did not change. `App.js` wraps them in `<ExplainProvider>`, and `components/KpiDrawer.js` shows `<InWords>` under the big figure. In `copilot/tours.js` the twin tour now names the site on screen. Those are the only three shared files touched.
- To explain a new box, add its label to `explain/words.js`. To explain a new short form, add it to `explain/terms.js`. Nothing else is needed.
- It leaves buttons, links, charts and clickable rows alone.

## Open the twin from your page

A link with only `?plant=` opens Gudipadu. Add a zone, a machine or a mode to keep another plant.

Any page can link straight to a machine, a part or a piece:

```
/twin?plant=GDP&zone=kiln                                        a zone
/twin?plant=GDP&zone=kiln&eq=kiln-K1                             a machine
/twin?plant=GDP&zone=kiln&eq=kiln-K1&cmp=tyres                   a part, opened on the workbench
/twin?plant=GDP&zone=gate                                        the gate and its cameras
/twin?plant=MTP&lot=<batch id>                                   the way of one lot (ids in data.passport)
/twin?plant=GDP&mode=why                                         root cause of the open advisory
/twin?plant=GDP&mode=whatif                                      what-if playbooks
```

Machine ids (`eq`), with their zone and parts (`cmp`):

| `eq` | `zone` | `cmp` |
|---|---|---|
| `crusher` | `crusher` | `rotor` `analyser` `belt` |
| `stacker` | `crusher` | `pile` `machine` |
| `rawmill` | `rawmill` | `table` `rollers` `classifier` `gearbox` |
| `rabh` (GDP) | `rawmill` | `bags` `fan` |
| `cfsilo` | `cfsilo` | `stock` `aeration` |
| `coalmill` | `coalmill` | `table` `rollers` `classifier` `gearbox` |
| `preheater-K1`, `-K2` | `preheater` | `top` `mid` `bottom` `calciner` `idfan` |
| `kiln-K1`, `-K2` | `kiln` | `shell` `burner` `bed` `drive` `tyres` `inlet` |
| `cooler-K1`, `-K2` | `cooler` | `grate` `fans` `hood` `breaker` |
| `clksilo` | `clksilo` | `stock` `aeration` |
| `clkyard` (grinding units) | `clkyard` | `pile` `machine` |
| `mill-CM1`, `-CM2` | `cementmill` | ball mill: `chambers` `separator` `spray` `drive`; vertical mill: `table` `classifier` `rollers` `gearbox` |
| `silo-CEM-1` to `-3` | `cementsilo` | `stock` `aeration` |
| `packing` | `packing` | `packers` `loader` `dust` |
| `substation` | `substation` | `trafo` `switch` `apfc` |
| `compressors`, `cooling` | `utility` | `units` `header`; `fan` `basin` |
| `energy`, `whr` (GDP), `solar` (GDP) | `energy` | `turbine`; `boiler`; `solar` |
| `ccr`, `admin`, `water`, `stack`, `gate`, `firestation` | `ccr`, `admin`, `water`, `water`, `gate`, `firestation` | `dcs` `xrf`; `hvac`; `ponds`; `cems`; `anpr` `wb`; `pumps` |

Not every plant has every machine. `equipment` in `/api/twin` is the list for the plant you ask for.

## New fields in `/api/twin` you can reuse

| Field | Useful for |
|---|---|
| `equipment` | Machine list with health, days to failure, parts, live signals and limits |
| `incidents` | Open advisories with the zones they touch, evidence, actions and the cause-and-effect chain |
| `time` | Past and forecast of every KPI on the page, with a low and high band for the forecast |
| `kpiMeta` | Label, unit, decimals and limits of each KPI |
| `yard` | Queue, turnaround, weighbridges, bays and hourly dispatch, cut from the Yard data |
| `whatif` | The live starting point of the what-if. New: `whatif.steady`, the same readings as a mean of up to 15 minutes |

## Watch out for

- **Size.** The reply grew from about 25–40 KB to 110–190 KB, because of `equipment` and `time`. `pages/Command.js` polls it every 10 seconds and only uses `zones`. It still works. If that page feels heavy, poll less often, or ask for a lighter reply.
- **Demo data.** Signals, rupee values, lorry numbers and customers are simulated. Pieces, sizes and torques are typical for each machine type, not Sagar's parts list. Keep that wording if you reuse them.
- **Loading.** The 3D code loads only when someone opens `/twin`. It needs WebGL; without it the page shows the plan drawing.
- **Large plain-JS files.** `scene/` and `model/` are data-heavy on purpose. Please ask before reformatting them, so that merges stay clean.

## Working at the same time

- The twin developer edits only the two twin folders. Everyone else edits everything outside them.
- If you need a change in the twin, or the twin needs one from you, ask first. The shared files are listed in [README.md](README.md#shared-files-you-must-not-edit).
- Before you push: `npm run selftest --prefix server`, and a client build. The twin checks are part of the self-test.
