# Fleet management (client)

Live truck tracking, dispatch and loading (orders ready to release, then the loading bays with a
stylised camera view), trip lifecycle, vehicle maintenance and a supervisor-approved **Fleet supervisor chat**. **All data is simulated** (fictional vehicles, drivers, plates and phone
numbers; simulated routes and positions) and every surface says so: a "Simulated" chip, the map
label "Simulated routes and positions", the "Simulated view" chip on each bay, and a note under each page.

The server side is in `server/fleet/` (see its README for the model and the API).

## Where it plugs in

| Shared file | The thin change |
| --- | --- |
| `pages/TabbedPage.js` | `FLEET_GROUP` added to `TAB_GROUPS`; `tabActive` honours `exact` (so `/fleet` is not "active" on its sub-pages). |
| `App.js` | `...FLEET_PAGES` spread into `TAB_PAGES`. |
| `components/Shell.js` | One sidebar item, "Fleet management", under Operations. |
| `components/FleetMapGeo.js` | One `export` line so the live map reuses its basemap, bounds, labels and wheel-zoom behaviour. |
| `copilot/tours.js`, `copilot/knowledge.js` | A Fleet chapter, page and suggestions for S!a. The full guided demo is unchanged; the chapter is offered on its own. |

## Files

| File | What it is |
| --- | --- |
| `index.js` | The tab group (five tabs; every page is wrapped so it carries the chat button) and the lazy pages. `/fleet/loading` is the old "Loading and CCTV" address: it redirects to `/fleet/orders`, keeping the plant parameter. |
| `LiveTracking.js` | KPI row, live map, trip table; opens the truck drawer. |
| `TruckMap.js` | Leaflet map: simulated route lines, moving truck markers coloured by status (CSS transition between 5 s polls), schematic SVG fallback if the tiles fail. |
| `TruckDrawer.js` | Driver, vehicle, load, ETA and lifecycle of one trip (`/fleet/trips/:id`). |
| `DispatchLoading.js` | One tab, `/fleet/orders`: orders ready to release (matched grade, suggested or next-free truck), then the loading bays as a grid of tiles (each with the order it is filling), the gate queue, ready cement by grade and recently released orders. Reads `/fleet/orders`, `/fleet/loading` and `/fleet/trips`. |
| `BayScene.js` | The drawn bay scene (silo and tanker, or packer and bags) used by each bay tile; counter overlay and "Simulated view" chip are on the tile. |
| `Lifecycle.js` | One compact row per trip with the stage that lost time; the full stage timeline is in the truck drawer. |
| `SupervisorChat.js` | The floating "Fleet supervisor" button and chat panel on every Fleet management page (sits above the S!a launcher). Suggested questions, the "waiting for supervisor" state, and approved reply cards labelled with who approved and when. The user never sees the draft. |
| `SupervisorInbox.js` | The fifth tab, `/fleet/supervisor`: counters (awaiting, approved, rejected, delayed), request cards, a drawer with the AI draft and the data it used and the four decisions (approve, edit and approve, reply myself, reject with a reason), and the history table. A module line shows which module the requests belong to; with more than one module registered it becomes a module filter. Non-supervisors see a short notice and no controls. |
| `supervisorLib.js` | Time formatting, outcome labels, the "open the chat" event. (Who is a supervisor comes from the server's module config.) |
| `Maintenance.js` | Vehicles by breakdown risk, work orders, document expiries. |
| `useFleetPoll.js` | One tick for every fleet panel: watches `/fleet/clock`, refetches all panels together, and shows each panel only the newest state every panel has, so nothing on a page is a tick ahead of anything else. |
| `parts.js`, `lib.js`, `fleet.css` | Filter bar and notes, formatters and status maps, styles (theme tokens only). |

All pages poll every 5 seconds with `usePoll`. Times from the server are simulated-clock minutes and
are formatted with `fmtSim(min, now)`.
