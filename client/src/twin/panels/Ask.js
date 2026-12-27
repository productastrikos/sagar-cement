// Ask S!a about whatever is on screen. A question goes to the platform's S!a
// service with the current machine and its live values as context. If no
// language model is available, the twin answers from its own rules and says so.
import React, { useCallback, useState } from 'react';
import { ChevronDown, ChevronUp, Loader2, Send, Sparkles } from 'lucide-react';
import { post } from '../../lib/api';
import { explain, line as plain, reply } from '../model/answer';
import { questionId, tipsFor, untilStop } from '../model/questions';

const line = (s) => `${plain(s)}${s.rag !== 'normal' ? ` (${s.rag})` : ''}`;
/** What is on screen, in one line, from live values only. */
export function contextOf(data, sel) {
  const z = data.zones.find((x) => x.id === sel.zone); const e = data.equipment.find((x) => x.id === sel.eq); const c = e?.comps.find((x) => x.id === sel.cmp); const s = c?.signals.find((x) => x.id === sel.sig);
  if (s) return `${data.plantName}, ${e.name}, ${c.name}: ${line(s)}`; if (c) return `${data.plantName}, ${e.name}, ${c.name}: ${c.signals.slice(0, 4).map(line).join('; ')}`;
  if (e) return `${data.plantName}, ${e.name}: ${e.comps.flatMap((q) => q.signals).filter((q) => q.rag !== 'normal').concat(e.comps[0].signals).slice(0, 4).map(line).join('; ')}`; if (z) return `${data.plantName}, ${z.name}`; return data.plantName;
}
export function useAsk(data, sel, plant) {
  const [s, setS] = useState({ open: false, q: '', busy: false, log: [] });
  const ask = useCallback(async (q) => {
    if (!q?.trim() || !data) return; const text = q.trim(); const id = data.pain && questionId(text, sel); const own = id && (id === 'planned' ? untilStop(data.whatif, text) : data.pain.answers[id]);
    if (own) { setS((x) => ({ ...x, open: true, q: '', log: [...x.log, { me: text }, { text: own, by: 'the twin, from the figures on this page' }].slice(-8) })); return; } // a money question must give the same sum as the page
    setS((x) => ({ ...x, open: true, busy: true, q: '', log: [...x.log, { me: text }].slice(-8) }));
    let a; try { const r = await post('/sia/ask', { q: `${text} (About ${contextOf(data, sel)})`.slice(0, 590), path: `/twin?plant=${plant}`, history: [] }); a = r?.answer && !/^(rules|fallback)/i.test(r.engine || 'rules') ? { text: r.answer, by: r.engine } : null; } catch { a = null; }
    setS((x) => ({ ...x, busy: false, log: [...x.log, a || { text: reply(data, text, sel), by: 'the twin’s own rules, from live values' }].slice(-8) }));
  }, [data, sel, plant]);
  return { ...s, set: (p) => setS((x) => ({ ...x, ...p })), ask };
}

export default function Ask({ a, data, sel }) {
  const e = data.equipment.find((x) => x.id === sel.eq); const c = e?.comps.find((x) => x.id === sel.cmp); const about = c?.name || e?.name || data.zones.find((z) => z.id === sel.zone)?.name || data.plantName;
  const tips = e ? ['Why is this outside limits?', 'What happens if we do nothing?', 'What should the shift do first?'] : data.pain ? tipsFor(data.pain) : data.pain ? tipsFor(data.pain) : ['What needs attention first?', 'Which machine fails next?', 'Where are we losing money?'];
  return (
    <section className={`dt-ask ${a.open ? 'is-open' : ''}`} aria-label="Ask S!a">
      <button type="button" className="dt-ask-h" aria-expanded={a.open} onClick={() => a.set({ open: !a.open })}><Sparkles size={13} /><b>Ask S!a</b><span className="grow">about {about.toLowerCase().startsWith('kiln') || !e ? about : about.toLowerCase()}</span>{a.open ? <ChevronDown size={14} /> : <ChevronUp size={14} />}</button>
      {a.open && <><div className="dt-ask-log" aria-live="polite">{!a.log.length && <p className="dt-read-line">{explain(data, sel)}</p>}{a.log.map((m, i) => (m.me ? <p key={i} className="me">{m.me}</p> : <p key={i}>{m.text}<small>Answered by {m.by}</small></p>))}{a.busy && <p><Loader2 size={13} className="dt-spin" /> Reading the plant…</p>}</div>
        <div className="dt-pills">{tips.map((t) => <button key={t} type="button" disabled={a.busy} onClick={() => a.ask(t)}>{t}</button>)}</div>
        <form onSubmit={(ev) => { ev.preventDefault(); a.ask(a.q); }}><input value={a.q} maxLength={300} onChange={(ev) => a.set({ q: ev.target.value })} placeholder="Ask about what you see" aria-label="Your question" /><button type="submit" className="icon-btn sm" aria-label="Send" disabled={a.busy || !a.q.trim()}><Send size={13} /></button></form></>}
    </section>
  );
}
