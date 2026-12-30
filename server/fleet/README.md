# Fleet management (server)

Dispatch of finished cement, live truck tracking, loading, trip lifecycle and vehicle maintenance.
**Everything here is simulated** — fictional drivers, fictional plates (unallocated 90–99 district
codes), masked phone numbers, simulated routes and positions. Every API payload carries
`simulated: true` and a `note`, and the UI says so.

## Files

| File | What it holds |
| --- | --- |
| `sim.js` | The world: vehicles, drivers, orders, trips, bays, work orders, stock. `createWorld()`, `step()`, `eta()`, `metrics()`, the live singleton (`init`, `tick`, `reset`). |
| `data.js` | Static reference data: 12 destination cities, inbound sources, fleet plan (40 vehicles), the 11 lifecycle stages, name pools. |
| `geo.js` | Road routes between two places (read from `roadRoutes.json`) and the point a given distance along one. A return leg is the same route read backwards. |
| `roadRoutes.json` | **Road geometry and distance for all 80 lanes** (6 plants × 12 destination cities, plus each plant's inbound material sources): about 340 KB, a few hundred points a route, built **once offline** by `scripts/buildFleetRoutes.js` from the public OSRM routing service (© OpenStreetMap contributors, ODbL). The running app never calls a routing service. Distances are estimates, not GPS. |
| `views.js` | Read-only API shapes (trip, vehicle, order, loading bay, maintenance). |
| `kpis.js` | Nine KPIs in the registry's contract (loaded by `kpi/registry.js`). |
| `index.js` | The Express router, mounted at `/api/fleet` behind `requireAuth`. |
| `facts.js` | The fleet facts every other surface reads (Executive summary, "Assigned to you" panels, supervisor drafts): the KPI cards' own values and the shared maintenance selector. Nobody recomputes a number. |
| `selftest-consistency.js` | The drift guard: 36 ticks, ~70 rules (counters = rows = markers, cards = drawers = rows, totals, tonnes, ETA, ids, Yard bays, summary/panels/chat, Reset). |
| `supervisorConfig.js` | **The Fleet config for the supervisor chat engine** (one plain object): module id, supervisor roles, suggested questions, which questions need approval, and the draft builder (deterministic rules over the fleet simulation). |
| `supervisor.js` | The engine bound to that config (`bind(supervisorConfig)`), so Fleet requests carry `module: 'fleet'`. |
| `selftest.js`, `selftest-supervisor.js` | Fleet checks (incl. the supervisor chat over a throw-away API), called from `sim/selftest.js`. |

## How it runs

* One engine tick (5 s) advances the **fleet clock by 6 simulated minutes** (`SIM_MIN`). A six-hour
  drive takes about five minutes on screen. The clock is part of the world state, never `Date.now()`.
* The world is a pure function of hashed keys (`hrand`), not of the shared random stream, so a fresh
  boot, a rebuilt world and **Reset demo** all give exactly the same start state. `createWorld()` runs
  the fleet forward from the start of the previous day to 10:00 on day 1 and then applies a small
  maintenance and compliance story.
* `engine.js` calls `FLEET.init()` once and `FLEET.tick()` on every non-quiet tick (the three
  boot-time quiet ticks skip it, so the fleet starts exactly at its start state).
  `sim/demo.js` `reset()` and `routes/core.js` `/director/reset` call `FLEET.reset()`.

## The model

* **Vehicles (40)**: bulk tankers, bagged-cement flatbeds, inbound tippers; own and contracted; rated
  payload, odometer, fuel, tyre and brake health, service interval, fitness / insurance / permit expiry.
* **Drivers**: one per vehicle; hours driven today, safety score, masked phone. A driver who has driven
  8 h rests 7 h after getting back.
* **Cement is ready**: each plant keeps a ready-to-dispatch stock per grade. Output (the live
  `PR.state[plant].cementTph`) adds to it; the untracked rest of the plant's dispatch draws it back
  toward its target; tracked trucks take what they load.
* **Orders**: created per plant at a pace that keeps its trucks about 72% busy, for the 12 destination
  cities. They wait a hold time as "ready to release", then the simulated dispatch desk assigns free,
  eligible trucks (documents valid, tyre and brake ≥ 25%, service not far overdue, driver rested).
  Manual release by a dispatcher (admin) is the next step.
* **Trips**: ordered → assigned → gate-in → tare weigh → loading → gross weigh → invoice and e-way
  bill → gate-out → in transit → delivered (e-POD) → return. Each stage has a start, an end, a planned
  and an actual duration. Loading needs a free bay of the right kind; a truck that waits for one shows
  it as a delayed tare stage. Tippers run the same machine at the supplier's yard, then deliver to the
  plant.
* **Position and ETA**: position is the distance driven along the **road route** (`roadRoutes.json`); speed is the
  vehicle's base speed times a smooth traffic factor (night is faster; a quarter of trips meet a jam).
  ETA is the planned remaining stages plus remaining km over a speed that reacts only slowly to a jam,
  so it only ever falls as a truck drives on. It carries a ± range and a `delayRisk` (low, medium,
  high = predicted late against the due time).
* **Maintenance**: work orders are raised from tyre and brake health, kilometres to service and
  document expiry; a truck goes into its plant workshop when idle (one at a time per plant).

## API (all `GET`, any signed-in role)

`/api/fleet` (overview: KPI cards, counts, active routes and trips) · `/trips` · `/trips/:id` ·
`/vehicles` · `/vehicles/:id` · `/orders` · `/loading` · `/maintenance`. Most take `?plant=MTP`.
There are no mutating endpoints yet.

## KPIs (`f.*`)

Trucks dispatched today, tonnes dispatched, average loading time, truck turnaround, on-time delivery,
trucks in transit, delayed trips, idle vehicles, fleet utilisation. Windows are the last 24 simulated
hours. Baselines come from the same simulation's start state, so a card equals its drawer. The three
volume KPIs (dispatched, tonnes, in transit) have no RAG thresholds: a fixed limit would misread a
single-plant filter.

## Fleet supervisor chat (the one place that writes)

The chat runs on a **module-agnostic engine** in `server/supervisor/` (see its README). Fleet is one module: everything
fleet-specific is the config object in `supervisorConfig.js`; the routes below come from the engine's route factory.

Any signed-in user can ask a question; an **AI draft** is built from the fleet simulation by rules (every
number from server code; with `LLM_API_KEY` set a model may only classify an unclear question and
re-phrase the text, and a re-phrase containing a number the draft lacks is discarded). The requester
gets **nothing derived from the draft** until a supervisor decides (`fleet_manager`, i.e. the demo user
`fleet`, or `plant_admin`). A requester can never decide their own request.

| Route | Who | What |
| --- | --- | --- |
| `POST /api/fleet/chat` | any user | `{question}` → request created, status `awaiting`, no draft in the response (max 500 chars, 5 waiting per user). |
| `GET /api/fleet/chat` | any user | My conversation: questions, and replies only once decided. Plus suggested questions (one uses a real in-transit plate). |
| `GET /api/fleet/supervisor/inbox` | supervisors | Counters, awaiting requests with draft and data used, history. |
| `POST /api/fleet/supervisor/:id/approve` \| `edit-approve` \| `reply` \| `reject` | supervisors | Decide. `edit-approve` and `reply` need `{text}`, `reject` needs `{reason}`. 403 on own request, 409 if already decided. |

Every step is written to the audit log. A request unhandled for `FLEET_SUPERVISOR_DELAY_MIN` minutes
(default 3) is flagged delayed once and the supervisors get a notification. `notify()` takes an optional
`target` (`{userIds}`): such notices are private to those users and read per user. Reset demo clears
the requests and their notifications.

## One source of truth (consistency rules)

* `sim.js` owns the rules: `isLate` (status, KPI, chat, panels), `onMap`/`atPlant` (map markers and the "n at plant" labels), `eta`
  (planned speed, so the remaining time only falls), pooled rate counts in `metrics().n`.
* `views.js` owns the shapes: stage counters (`counts.byStage`, `stageCounts`), `vehiclesDue` (vehicles with an open work order),
  `stage` = *Completed* for a closed trip, `expectedMin` (the plan a stage's delay is judged against).
* All-plants fleet rates (utilisation, on-time, loading time, turnaround) are pooled by their own row counts (`weightOf` in `kpis.js`),
  not weighted by plant capacity, so the card equals the sum of the rows.
* The Yard & logistics page reads the fleet simulation for its loading bays (same trucks, same tonnes). Its truck counts (queue, inside,
  turnaround, dispatch rate) are for every carrier and stay the Yard's own; the fleet's are for the 40 tracked vehicles.

## Road routes and speeds

* **Rebuilding the routes** (only if a plant, city or source changes): `node scripts/buildFleetRoutes.js` from the repository root (Node 18+, needs internet). It is polite to the
  public OSRM server (one request a second, a clear User-Agent, it stops on HTTP 429), resumes if stopped (`--force` refetches everything, `--only MTP>HYD` one pair, `--list` shows
  the pairs) and rewrites `roadRoutes.json`. Commit the result. `GET /api/fleet/routes` serves the geometry to the map; `GET /api/fleet` carries the per-lane figures
  (trips in the last 24 fleet hours, average duration, trucks on the road).
* **Speeds**: a vehicle's planned loaded speed is 36–43 km/h (`baseSpeed`), and dispatch plans with `PLAN_KMH = 38`, including toll queues and short stops. Road distances are about 1.3
  times the straight line, so a 220 km lane is about six hours. The on-time rate at the start is about 90%.
