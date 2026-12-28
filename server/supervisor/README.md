# Supervisor chat engine (server)

A question is answered by an AI **draft** that only a human **supervisor** sees; the requester gets a reply
once a supervisor approves, edits, replaces or rejects it. The engine is module-agnostic: Fleet management is
the first module, and any other can register beside it with one config object.

| File | What it is |
| --- | --- |
| `engine.js` | The registry and the whole flow: requests (each has a `module` field), decisions, delay reminders, what each side may see, the inbox with its module filter, Reset demo. `bind(config)` gives one module's view. |
| `routes.js` | `makeRoutes(moduleId)`: `POST/GET /chat`, `GET /supervisor/inbox[?module=id|all]`, `POST /supervisor/:id/{approve,edit-approve,reply,reject}`, mounted on the module's own API prefix. |
| `llm.js` | Optional model helper (classify and re-phrase only; a rewrite with a number the draft lacks is discarded). |

## A module's config (one plain object)

```js
{
  id: 'fleet',                  // stored as `module` on each request
  label: 'Fleet',               // wording of notifications and audit lines
  title: 'Fleet management',    // name in the inbox module filter
  idPrefix: 'FR',               // request ids FR-1001…
  supervisorRoles: ['fleet_manager', 'plant_admin'],
  routes: { inbox: '/fleet/supervisor', chat: '/fleet?chat=1' },
  limits: { maxQuestion: 500, maxOpenPerUser: 5 },   // optional
  delayMin: 3,                  // optional
  simulated: true, note: '…',
  suggestions() { … },          // suggested questions
  needsApproval(question, draft) { … },   // false → answered automatically, no supervisor
  draft(question) { … },        // async → { text, answerable, intent, used, asOf, via }
}
```

**Fleet's lives in `server/fleet/supervisorConfig.js`.** Register with `require('../supervisor/engine').bind(config)`
and mount `require('../supervisor/routes')(config.id)` on the module's API prefix (the module id is also its API
prefix: the client posts decisions to `/<module>/supervisor/…`).

Rules the engine enforces for every module: a requester never decides their own request; nothing derived from the
draft reaches the requester before a decision; roles are per module (one module's supervisors cannot see or decide
another's requests); an unhandled request is flagged delayed once and that module's supervisors are reminded;
everything is audited; Reset demo clears every module.
