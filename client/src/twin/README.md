# Digital twin: client

The twin shows one plant as a single live model. A procedural 3D scene (or a 2D plan) is coloured by an overlay: health, process, quality, energy, utilities, security or AI forecast. Selecting a zone shows its live KPIs, the AI models running there and its open advisories. The page also has a process walkthrough ("Walk the process") and a replay ("Play the incident", admin only).

Route: `/twin` (menu item: Digital twin). Data: `GET /api/twin?plant=ID`, described in `server/twin/README.md`.

## Files in this folder

| File | What it is |
|---|---|
| `index.js` | Default-exports the page. `App.js` lazy-loads it with `import('./twin')`. |
| `Twin.js` | The page: overlay and view switches, zone list, selected-zone panel, walkthrough, Play the incident, Download page. |
| `Twin3D.js` | The procedural 3D scene (react-three-fiber). Lazy-loaded by `Twin.js`; falls back to the plan when WebGL is missing. |
| `TwinPlan.js` | The 2D SVG plan. Also used by `pages/Command.js` as the command centre's mini map, so keep its props (`zones`, `flow`, `overlay`, `selected`, `onSelect`, `compact`) and its default export. |
| `twin.css` | Every twin style rule. Imported by `Twin.js` and `TwinPlan.js`. |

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
