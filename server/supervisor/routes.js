// Express routes for one module of the supervisor chat. A module mounts them on its own API prefix, so the
// URLs stay the module's own (Fleet: /api/fleet/chat, /api/fleet/supervisor/…):
//
//   POST /chat                          any signed-in user: ask a question (no draft in the response)
//   GET  /chat                          my conversation: replies only once decided, plus suggested questions
//   GET  /supervisor/inbox[?module=]    the module's supervisors: counters, awaiting, history
//   POST /supervisor/:id/{approve|edit-approve|reply|reject}
//
// `?module=<id>|all` on the inbox widens or narrows it to other modules the viewer supervises.

const express = require('express');
const E = require('./engine');

module.exports = function supervisorRoutes(moduleId) {
  const router = express.Router();
  const cfg = () => E.config(moduleId);

  const supervisors = (req, res, next) => (E.isSupervisor(moduleId, req.user) ? next() : res.status(403).json({ error: 'Insufficient role for this action' }));

  router.post('/chat', async (req, res) => {
    const { maxQuestion, maxOpenPerUser } = E.limitsOf(cfg());
    const question = String(req.body?.question || '').trim();
    if (!question) return res.status(400).json({ error: 'Ask a question.' });
    if (question.length > maxQuestion) return res.status(400).json({ error: `Keep the question under ${maxQuestion} characters.` });
    if (E.openCount(req.user, moduleId) >= maxOpenPerUser) return res.status(429).json({ error: 'You already have several questions waiting for the supervisor. Wait for a reply first.' });
    const draft = await E.draftFor(moduleId, question);
    const r = E.createRequest(moduleId, req.user, question, draft);
    const auto = r.status !== 'awaiting';
    return res.status(201).json({ request: { id: r.id, module: moduleId, question: r.question, createdAt: r.createdAt, status: auto ? 'answered' : 'awaiting' }, message: auto ? 'Answered automatically.' : `Sent to the ${cfg().label.toLowerCase()} supervisor, waiting for approval.` });
  });

  router.get('/chat', (req, res) => {
    res.json({ module: moduleId, simulated: !!cfg().simulated, note: cfg().note, messages: E.conversation(req.user, moduleId), suggestions: E.suggestions(moduleId), supervisor: E.isSupervisor(moduleId, req.user) });
  });

  router.get('/supervisor/inbox', supervisors, (req, res) => {
    const only = req.query.module ? String(req.query.module) : moduleId; // the module this API belongs to, unless asked otherwise
    if (only !== 'all') {
      if (!E.config(only)) return res.status(400).json({ error: 'Unknown module' });
      if (!E.isSupervisor(only, req.user)) return res.status(403).json({ error: 'Insufficient role for this action' });
    }
    return res.json(E.inbox(req.user, { module: only }));
  });

  for (const how of ['approve', 'edit-approve', 'reply', 'reject']) {
    router.post(`/supervisor/:id/${how}`, supervisors, (req, res) => {
      const r = E.find(req.params.id);
      if (r && r.module !== moduleId) return res.status(404).json({ error: 'No such request' }); // another module's request is not decided through this module's API
      const out = E.decide(req.user, req.params.id, how, req.body || {});
      if (!out.ok) return res.status(out.status).json({ error: out.error });
      return res.json({ ok: true, request: E.inbox(req.user, { module: moduleId }).history.find((x) => x.id === out.request.id) });
    });
  }
  return router;
};
