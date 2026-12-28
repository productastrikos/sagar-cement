// Optional language model for the supervisor chat. It may only CLASSIFY a question the rules did not
// understand and RE-PHRASE a draft; every number must already be in the draft (see numbersFromDraft).
// Shared by every module. Without LLM_API_KEY nothing here is called.

const PROVIDERS = {
  groq: { url: 'https://api.groq.com/openai/v1/chat/completions', model: 'openai/gpt-oss-120b' },
  openai: { url: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini' },
  openrouter: { url: 'https://openrouter.ai/api/v1/chat/completions', model: 'meta-llama/llama-3.3-70b-instruct' },
};
async function llm(system, user) {
  const key = process.env.LLM_API_KEY; if (!key) return null;
  const cfg = PROVIDERS[(process.env.LLM_PROVIDER || 'groq').toLowerCase()] || PROVIDERS.groq;
  const model = process.env.LLM_MODEL || cfg.model;
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(process.env.LLM_BASE_URL || cfg.url, {
      method: 'POST', signal: ctrl.signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0, max_tokens: 400, ...(/gpt-oss/.test(model) ? { reasoning_effort: 'low' } : {}) }),
    });
    const j = await r.json().catch(() => ({}));
    return r.ok ? String(j.choices?.[0]?.message?.content || '').trim() : null;
  } catch { return null; } finally { clearTimeout(timer); }
}
const numbersIn = (s) => (String(s).match(/\d+(?:[.,]\d+)*/g) || []).map((x) => x.replace(/,/g, ''));
/** A phrased text is accepted only if every number in it is a number from the draft. */
const numbersFromDraft = (phrased, draft) => { const ok = new Set(numbersIn(draft)); return numbersIn(phrased).every((n) => ok.has(n)); };


module.exports = { llm, numbersIn, numbersFromDraft };
