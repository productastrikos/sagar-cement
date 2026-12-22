// Everything the rest of the server uses from the digital twin, behind one require('../twin').
// twin.js: the /api/twin and command-centre builders. aiTwin.js: the AI-model, stage and flow catalogues.
const twin = require('./twin');
const aiTwin = require('./aiTwin');

module.exports = { ...twin, ...aiTwin };
