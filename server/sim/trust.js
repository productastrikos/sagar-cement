// Trust & governance: the AI models and advisory engines already named on the
// twin and on advisory cards, with simulated governance metadata (version, last
// retrain, accuracy / skill, drift, approval). Names come from the catalogues —
// twin/aiTwin.js (twin models) and sim/scenarios.js (scenario advisory engines)
// plus the rule engines named in sim/advisory.js — so nothing here can disagree
// with another page. Every metric is simulated (seeded with hrand) and labelled so.

const { AI_MODELS } = require('../twin/aiTwin');
const SC = require('./scenarios');
const { audit } = require('./store');
const { hrand, DAY } = require('./util');

// Engine labels of the rule advisories in sim/advisory.js (the merit-order engine adds the state tariff engine at run time).
const RULE_ENGINES = [
  'S!aP power-quality rules', 'S!aP merit-order optimiser', 'S!aP 28-day strength forecaster v2.0 (gradient boosting in production; simulated here)', 'S!aP solar PR model',
  'S!aP data-health monitor', 'S!aP validation engine', 'S!aP predictive-maintenance model (vibration + bearing temperature)',
];

const typeOfEngine = (n) => {
  const rules = /rules/i.test(n); const model = /model|sensor|forecaster|predictor|correlator|analytics/i.test(n);
  if (rules && model) return 'Hybrid';
  if (rules) return 'Rules';
  return /optimis/i.test(n) ? 'Optimise' : /monitor|validation|detector/i.test(n) ? 'Detect' : 'Predict';
};
const versionIn = (n) => { const v = n.match(/\bv(\d+(?:\.\d+)?)/); return v ? `v${v[1]}` : null; };

function row(name, source, type, where, inherited) {
  const h = (k) => hrand(`${name}|${k}`);
  const version = versionIn(name) || inherited || `v${1 + Math.floor(h('maj') * 2)}.${Math.floor(h('min') * 6)}`;
  const days = 7 + Math.floor(h('rt') * 80);
  let metric;
  if (/28-day strength forecaster/i.test(name)) metric = 'MAE ≈ 0.8 MPa (±0.9 MPa band) · chronological split';
  else if (type === 'Predict' || type === 'Hybrid') metric = `Hold-out skill ${68 + Math.floor(h('m') * 24)}% vs persistence baseline`;
  else if (type === 'Optimise') metric = `Skill vs manual baseline +${4 + Math.floor(h('m') * 9)}%`;
  else if (type === 'Detect') metric = `Precision ${88 + Math.floor(h('m') * 10)}% · recall ${82 + Math.floor(h('m2') * 14)}%`;
  else if (type === 'Vision') metric = `mAP 0.${70 + Math.floor(h('m') * 22)}`;
  else if (type === 'GenAI') metric = `Grounded-answer rate ${91 + Math.floor(h('m') * 8)}%`;
  else metric = `Rule precision ${90 + Math.floor(h('m') * 9)}% on reviewed alerts`;
  const d = h('drift');
  const pilot = /^v0\./.test(version);
  return {
    name, source, type, where, version, retrainKind: type === 'Rules' ? 'reviewed' : 'retrained', lastRetrain: new Date(Date.now() - days * DAY).toISOString().slice(0, 10),
    metric, drift: d < 0.82 ? 'Stable' : d < 0.95 ? 'Watch' : 'Drifting', approval: pilot ? 'Pilot · shadow mode' : 'Approved · recommend only',
  };
}

/** One row per distinct model / engine, in a stable order. */
function models() {
  const out = []; const seen = new Set();
  const add = (name, source, type, where, inherited) => { if (!seen.has(name)) { seen.add(name); out.push(row(name, source, type, where, inherited)); } };
  // A twin model that an advisory engine label names (e.g. the 28-day forecaster) carries that label's version, so the two never disagree.
  const labelled = [...Object.values(SC.DEFS).map((d) => d.engine), ...RULE_ENGINES];
  const inheritFrom = (n) => { const l = labelled.find((e) => e.toLowerCase().includes(n.toLowerCase())); return l ? versionIn(l) : null; };
  for (const [zone, list] of Object.entries(AI_MODELS)) for (const m of list) add(m.name, 'twin', m.type, `Twin · ${zone}`, inheritFrom(m.name));
  for (const d of Object.values(SC.DEFS)) add(d.engine, 'scenario', typeOfEngine(d.engine), `Advisory · ${d.domain}`);
  for (const e of RULE_ENGINES) add(e, 'rule', typeOfEngine(e), 'Advisory · rules');
  return out;
}

const DECISIONS = ['Applied AI recommendation', 'Dismissed AI advisory'];
/** The last n advisory decisions from the audit trail: who, what, when. */
const decisions = (n = 10) => audit.filter((a) => DECISIONS.includes(a.action)).slice(0, n).map((a) => ({ id: a.id, at: a.ts, who: a.user, role: a.role, what: a.action, target: a.target, seeded: !!a.seeded }));

const STATEMENT = 'Recommend, a person approves — nothing writes back to the DCS.';
const NOTE = 'Versions, retrain dates, accuracy / skill, drift and approval status are simulated for the proof of concept, not measurements from Sagar plants. The 28-day forecaster error matches the figure quoted on the advisory cards.';

module.exports = { models, decisions, RULE_ENGINES, STATEMENT, NOTE };
