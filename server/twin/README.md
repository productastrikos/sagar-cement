# Digital twin: server

Builds the data behind the twin page and the plant command centre. The layout of each plant's zones comes from the site model (`../domain/site.js`). Each zone carries the KPIs that describe it, per overlay. A zone's colour in an overlay is the worst RAG band among those KPIs, and any open advisory pinned to that zone marks it.

## Files in this folder

| File | What it is |
|---|---|
| `index.js` | `require('../twin')` gives everything below in one object. |
| `twin.js` | `view(plantId)` (the `/api/twin` payload), `command(plantId)` (the command-centre tiles), `zoneFor(advisoryKey, plantId)`, `OVERLAYS`, `DOMAINS`. |
| `aiTwin.js` | The catalogues: `AI_MODELS` (which S!aP model runs in which zone), `STAGES_INT` and `STAGES_GU` (the process story), `FLOW_INT` and `FLOW_GU` (material flow between zones). |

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
  note:       string                      // "typical-plant assumptions" disclaimer
}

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
