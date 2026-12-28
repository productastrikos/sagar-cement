// Fleet management's use of the supervisor chat engine: the engine (server/supervisor/engine.js)
// bound to the Fleet config (./supervisorConfig.js). Requests made here carry `module: 'fleet'`.
// Kept as a module so `require('./supervisor')` in this folder gives the fleet-bound API.

module.exports = require('../supervisor/engine').bind(require('./supervisorConfig'));
