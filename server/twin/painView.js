// The one field the twin response gets from all this: data.pain.
const { heatBill, powerSteps, loose, worth } = require('./losses');
const { ASK, context } = require('./questions');

const r = (x, dp = 2) => (typeof x === 'number' ? Number(x.toFixed(dp)) : x);
/** Shorter numbers, no empty fields: the answer is polled, so it must stay small. */
const slim = (o) => (Array.isArray(o) ? o.map(slim) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && !(Array.isArray(v) && !v.length)).map(([k, v]) => [k, slim(v)])) : r(o, 3));

/** d = the twin response of one plant, all = of the six (may be up to 60 s old), opts.detentionLakh = the Yard page's figure, opts.gov = model records. */
function painView(d, all = [d], opts = {}) {
  const c = context(d, all, opts); const say = (x) => { try { return x.a(c, x.q.toLowerCase()); } catch { return null; } };
  return slim({
    top: c.top,
    list: c.P.map((p) => ({ id: p.id, short: p.short, say: p.say, line: p.line, why: p.why, sum: p.sum, loss: p.loss, show: p.show, raised: p.raised || null, found: p.found, reach: p.reach, table: p.table, aside: p.aside, look: p.look?.text, works: p.works, spot: p.spot, next: p.next, book: p.book, incidents: p.incidents })),
    losses: c.H.items.filter((i) => i.state !== 'na').map((i) => ({ id: i.id, name: i.name, pain: i.pain, state: i.state, kind: i.kind, sure: i.sure, now: i.now, aim: i.aim, unit: i.unit, lakh: i.low, pct: i.state === 'count' && i.id !== 'strength' ? r((i.low * 1e7) / c.H.base.bill) : null, most: i.high > i.low ? i.high : null, sum: i.sum, assume: i.assume, prove: i.prove, next: i.next, who: i.who, zone: i.zone, eq: i.eq, cmp: i.cmp, models: i.models })),
    total: c.H.total, worth: worth(d, c.H),
    watch: c.M.map((m) => ({ name: m.name, zone: m.zone, pain: m.pain, step: m.step, state: m.state, text: m.text, advisory: m.advisory, since: m.since, eq: m.eq, cmp: m.cmp, in: m.inputs.map((x) => [x.eq, x.cmp, x.sig]), trust: m.trust?.key, health: m.health, proof: m.proof, out: m.out, early: m.early, wrong: m.wrong, who: m.who, may: m.may })),
    trust: Object.fromEntries(Object.values(c.T).filter((t) => t?.key).map((t) => [t.key, { name: t.name, zone: t.zone, eq: t.eq, cmp: t.cmp, score: t.score, word: t.word, why: t.why, checks: t.checks.map((q) => [q.label, q.score, q.text]) }])),
    compare: c.K.filter((k) => k.real).map((k) => ({ key: k.key, title: k.title, unit: k.unit, here: k.here, best: k.best, at: k.at, lead: k.lead || null, lakh: k.lakh || null, note: k.note, differs: k.differs.map((x) => ({ label: x.label, here: x.here, there: x.there, unit: x.unit })) })),
    heat: heatBill(d), power: powerSteps(d), loose: loose(d).map((s) => [s.eq, s.cmp, s.id]),
    answers: Object.fromEntries(ASK.map((x) => [x.id, say(x)])),
  });
}

module.exports = { painView };
