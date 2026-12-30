# Digital twin: server

Builds the data behind the twin page and the plant command centre. The layout of each plant's zones comes from the site model (`../domain/site.js`). Each zone carries the KPIs that describe it, per overlay. A zone's colour in an overlay is the worst RAG band among those KPIs, and any open advisory pinned to that zone marks it.

## Files in this folder

| File | What it is |
|---|---|
| `index.js` | `require('../twin')` gives everything below in one object. |
| `twin.js` | `view(plantId)` (the `/api/twin` payload), `command(plantId)` (the command-centre tiles), `zoneFor(advisoryKey, plantId)`, `OVERLAYS`, `DOMAINS`. |
| `aiTwin.js` | The catalogues: `AI_MODELS` (which S!aP model runs in which zone), `STAGES_INT` and `STAGES_GU` (the process story), `FLOW_INT` and `FLOW_GU` (material flow between zones). |
| `equipment.js` | The machines of a plant, their parts and signals, built from live KPIs and the simulation. A plant only gets what it owns (no power block at Jajpur). |
| `time.js` | The past and forecast of every KPI on the page, for 24 h, 7 days and 30 days. |
| `rca.js` | The cause-and-effect chain, evidence and actions of each open advisory. |
| `events.js` | Marks for the time machine: advisories raised, first approvals, lab results outside limits. Read only. In the payload as `events`. |
| `whatif.js` | The live starting point of the what-if, and the mean of the last 15 minutes (`steady`) for the plans mode. The what-if itself runs in the browser. |
| `yard.js` | A short cut of the Yard data (queue, weighbridges, bays, held lorries, inbound material) that drives the 3D lorries. |
| `losses.js` | Every loss the twin looks for, with its sum, what it assumes, how to prove it and who acts. Prices are in `C` at the top. |
| `pains.js` | The losses grouped by Sagar's own problems. |
| `watch.js` | What each AI model reads, says now and would get wrong. |
| `record.js` | How far to trust each model. |
| `questions.js` | Answers to the questions people ask, from the same sums. |
| `painView.js` | Puts the five above into the payload as `pain`. |
| `passport.js` | A few cement lots, each with its strength put back to where it was won or lost. In the payload as `passport`. |
| `gudipadu.js` | Where Gudipadu's machines really stand. See the end of this file. |

Used by: `routes/factory.js` (`GET /api/twin`, `GET /api/command`), `routes/sia.js` (the S!a snapshot), `sim/demo.js` (`zoneFor`), `sim/trust.js` and `sim/selftest.js` (`AI_MODELS`).

## What you may edit

Anything inside `server/twin/` and `client/src/twin/`.

## Shared files you must NOT edit

Changes needed in any of these go to the repo owner:

- `server/routes/*` (including `factory.js` and `sia.js`)
- `server/sim/*`, `server/kpi/*`, `server/domain/*` (twin.js reads from them)
- `client/src/App.js`, `client/src/components/Shell.js`, `client/src/components/Assets.js`
- `client/src/styles/additions.css`
- `client/src/copilot/tours.js`, `client/src/copilot/knowledge.js`
- `client/package.json`, `server/package.json`

## `GET /api/twin?plant=ID`

`ID` is one of `MTP`, `DCP`, `GDP`, `JRB`, `BYV`, `JJP`. Without it the route uses `MTP`. Requires a signed-in user.

**Contract: fields may be added. Existing fields must not be renamed or removed, and their types must not change.** The page, the command centre, the S!a snapshot and the selftest all read this payload.

```
{
  plant:      "MTP",
  plantName:  "Mattampally",
  type:       "integrated" | "grinding",
  story:      string,                     // one-line description of the plant
  overlays:   [ { key, label } ],         // health, process, quality, energy, utilities, security, ai
  zones:      [ Zone ],
  flow:       [ { from, to, material, state } ],   // zone ids; state = "normal" | "warning" | "critical"
  stages:     [ { zone, title, text } ],  // the "Walk the process" steps, in order
  aiSummary:  { models: number, types: { Predict, Optimise, Detect, Vision, GenAI → number },
                open: number, critical: number, impactLakhMonth: number },
  note:       string,                     // "typical-plant assumptions" disclaimer

  // Added for the full twin page. All optional for other readers.
  equipment:  [ Equipment ],
  paths:      { … },                      // how each kind of reading reaches the twin (DCS, gas analyser, camera, …)
  zoneKpis:   { zoneId → { overlay → [ kpi id ] } },
  time:       { "24H" | "7D" | "30D" → { label, ahead, now, steps, stepMs, at, kpis: { kpiId → { v: [], lo: [], hi: [] } } } },
                                          // now = index of the current step in v; lo/hi cover the forecast steps only
  kpiMeta:    { kpiId → { label, unit, dp, goodUp, th: [warning, critical] } },
  headline:   [ kpi id ],                 // the tiles under the model
  whatif:     { … },                      // live values, stocks, strengths, assets and money for the what-if
  incidents:  [ Incident ],
  pain:       { top, list, losses, total, worth, watch, trust, compare, answers } | null,
                                          // money in ₹ lakh. top.raised, top.notRaised (a month) and top.once are never added together
  passport:   [ Lot ],                    // lots being loaded, the latest tested, the weakest of 60 days; may be empty
  yard:       { … }                       // queue, turnaround, gates, weighbridges, bays, waiting trucks, materials, last 6 hours
}

Equipment = { id, code, zone, model, name, at: { x, z }, dims, spec: [ [label, text] ], rag, health, daysToFailure, comps: [ Part ] }
Part      = { id, name, part, rag, signals: [ Signal ], fm: { mode, cause, effect, action, lead } | null }
Signal    = { id, label, unit, v, dp, lo, hi, rag, src, path, basis, sd, kpi, tag }
                                          // src = tag | calc | soft; kpi set = opens the KPI drawer
Incident  = { id, key, title, full, severity, confidence, engine, cause, line, assetId, impactLakh, route, since,
              zones: [], actions: [ { id, role, text, applied } ], chain: [ { zone, text, lag, known } ], evidence: [] }
                                          // known = "measured" | "inferred"

Zone = {
  id, name,                               // strings
  kind,                                   // box | building | gate | kiln | mill | pond | silo | stockpile | tower | yardbox
  x, z, w, d, h,                          // layout in scene units (integers)
  route,                                  // page that owns the zone, e.g. "/field"
  domain,                                 // owning domain, e.g. process, quality, energy, utilities, safety, yard, facility
  assets:     [ Asset ],                  // predictive-maintenance assets in this zone (may be empty)
  overlays: {
    health:    { rag, kpis: [ KPI ] },    // always present
    ai:        { rag, kpis: [ KPI ] },    // always present; kpi ids "ai.next", "ai.conf"
    process:   { rag, kpis: [ KPI ] } | null,
    quality:   { rag, kpis: [ KPI ] } | null,
    energy:    { rag, kpis: [ KPI ] } | null,
    utilities: { rag, kpis: [ KPI ] } | null,
    security:  { rag, kpis: [ KPI ] } | null     // null = nothing to show for this zone in that overlay
  },
  ai:         [ { name, type, what, output, rag, alert } ],   // models running here; type is Predict | Optimise | Detect | Vision | GenAI
  advisories: [ { id, title, severity, impactLakh } ]         // open advisories pinned to this zone
}

KPI   = { id, label, value, unit, rag }   // value is already formatted (string); rag = "normal" | "warning" | "critical"

Asset = { id, plant, plantName, name, family, zone, zoneName, health, risk, riskTone,
          vibMmS, vibLimit, vibTrend: [14 numbers], bearingC, bearingLimit,
          daysToFailure, daysLow, daysHigh, beyondYear, healthLossPerDay,
          unplannedLakh, plannedLakh, avoidedLakh, plannedStop }
```

Which zones exist depends on the plant: integrated plants have the full process line (crusher to packing), grinding units have a yard-and-mill layout. The page must not assume a fixed zone list.

`GET /api/command?plant=ID` (`command()`) is separate: `{ domains, alarms, advisories }`, plus asset and card fields added by `routes/factory.js`. It uses `DOMAINS` from this folder.

## How to run

```
npm run dev --prefix server        # API on :4000, simulation ticks every 5 s
npm start --prefix client          # client on :3000
npm run selftest --prefix server   # includes the twin checks
```

Quick look at the payload: sign in (`POST /api/auth/login`, user `admin`, password `Astrikos2026`), then `GET /api/twin?plant=MTP` with the returned token as a Bearer header.

## Gudipadu

`gudipadu.js` puts the shared machine list where Gudipadu's machines really are, and adds the bag house, waste-heat boilers and solar field as separate machines. Positions are metres east and north of 15.0753° N, 77.98115° E, measured on public satellite images.
