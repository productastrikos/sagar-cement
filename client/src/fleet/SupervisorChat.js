// "Fleet supervisor" chat: a floating button on the Fleet management pages that opens a chat.
// A question goes to a human supervisor with an AI-drafted answer; the user sees only the
// reply the supervisor approves (or writes), never the draft. Everything is simulated fleet data.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MessageSquareText, Send, X } from 'lucide-react';
import { usePoll, useLive } from '../lib/live';
import { post } from '../lib/api';
import { useAuth } from '../lib/auth';
import { SimChip } from './lib';
import { OPEN_CHAT_EVENT, fmtWhen } from './supervisorLib';

const OPEN_KEY = 'fleet-chat-open';
const readOpen = () => { try { return sessionStorage.getItem(OPEN_KEY) === '1'; } catch { return false; } };
const writeOpen = (v) => { try { sessionStorage.setItem(OPEN_KEY, v ? '1' : '0'); } catch { /* private mode */ } };
const seenKey = (u) => `fleet-chat-seen-${u?.id || 'anon'}`;
const readSeen = (u) => { try { return JSON.parse(localStorage.getItem(seenKey(u)) || '[]'); } catch { return []; } };

function Reply({ m }) {
  if (m.status === 'awaiting') {
    return (
      <div className="fc-card fc-wait" role="status">
        <b>Sent to the fleet supervisor, waiting for approval</b>
        <span className="faint small">{m.delayed ? 'This is taking longer than usual. The supervisor has been reminded.' : 'A supervisor checks the answer before you see it.'}</span>
      </div>
    );
  }
  if (m.status === 'rejected') {
    return (
      <div className="fc-card fc-rejected">
        <span className="fc-badge tone-danger">Not approved: {m.reason}</span>
        <span className="faint small">{m.by}, {fmtWhen(m.at)}</span>
      </div>
    );
  }
  return (
    <div className="fc-card fc-answer">
      <p className="fc-text">{m.text}</p>
      <span className="fc-badge tone-success">{m.how === 'reply' ? `Reply from supervisor · ${m.by}, ${fmtWhen(m.at)}` : m.how === 'auto' ? `Answered automatically, ${fmtWhen(m.at)}` : `Approved by ${m.by}, ${fmtWhen(m.at)}`}</span>
    </div>
  );
}

export default function SupervisorChat() {
  const { user } = useAuth();
  const { refresh } = useLive() || {};
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpenState] = useState(readOpen);
  const setOpen = useCallback((v) => { writeOpen(v); setOpenState(v); }, []);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [seen, setSeen] = useState(() => readSeen(user));
  const logRef = useRef(null);
  const inputRef = useRef(null);
  const { data, reload } = usePoll('/fleet/chat', null, open ? 3000 : 6000);
  const msgs = useMemo(() => data?.messages || [], [data]);

  // A notification link (…?chat=1) and the inbox's "open the chat" button both open the panel.
  useEffect(() => {
    if (new URLSearchParams(location.search).get('chat') === '1') {
      setOpen(true);
      const sp = new URLSearchParams(location.search); sp.delete('chat');
      navigate({ pathname: location.pathname, search: sp.toString() ? `?${sp}` : '' }, { replace: true });
    }
  }, [location.search, location.pathname, navigate, setOpen]);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(OPEN_CHAT_EVENT, on);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, on);
  }, [setOpen]);

  const decided = useMemo(() => msgs.filter((m) => m.status !== 'awaiting').map((m) => m.id), [msgs]);
  const unseen = decided.filter((id) => !seen.includes(id)).length;
  const waiting = msgs.filter((m) => m.status === 'awaiting').length;
  useEffect(() => {
    if (open && unseen) { const next = [...new Set([...seen, ...decided])]; setSeen(next); try { localStorage.setItem(seenKey(user), JSON.stringify(next)); } catch { /* ignore */ } }
  }, [open, unseen, seen, decided, user]);
  useEffect(() => { if (open && logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight; }, [open, msgs.length, waiting]);
  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('.app-drawer, .app-modal-backdrop, .app-studio')) setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  const send = async (q) => {
    const question = String(q ?? text).trim();
    if (!question || sending) return;
    setSending(true); setError('');
    try {
      await post('/fleet/chat', { question });
      setText('');
      await reload();
      refresh?.();
    } catch (e) { setError(e.message); } finally { setSending(false); }
  };

  const sup = !!data?.supervisor;
  return (
    <>
      {!open && (
        <button type="button" className="fc-launch" onClick={() => setOpen(true)} aria-label={`Fleet supervisor chat${unseen ? `, ${unseen} new ${unseen === 1 ? 'reply' : 'replies'}` : waiting ? `, ${waiting} waiting` : ''}`}>
          <MessageSquareText size={16} strokeWidth={1.75} /> <span>Fleet supervisor</span>
          {unseen > 0 && <span className="fc-dot">{unseen}</span>}
          {!unseen && waiting > 0 && <span className="fc-dot is-wait">{waiting}</span>}
        </button>
      )}
      {open && (
        <section className="fc-panel" role="dialog" aria-label="Fleet supervisor chat">
          <header className="fc-head">
            <div className="fc-titles">
              <b>Fleet supervisor</b>
              <span className="faint small">Ask about the fleet. A supervisor approves every answer.</span>
            </div>
            <SimChip>Simulated fleet data</SimChip>
            <button type="button" className="icon-btn sm" aria-label="Close the chat" onClick={() => setOpen(false)}><X size={15} /></button>
          </header>
          <div className="fc-log" ref={logRef} aria-live="polite">
            {!data && <div className="faint small">Loading…</div>}
            {data && msgs.length === 0 && (
              <div className="fc-hello">
                <p>Ask where a vehicle is, who is driving it, how much is loaded, its ETA, or what needs maintenance. An AI drafts the answer from the fleet data, and a fleet supervisor approves it before it reaches you.</p>
                {sup && <p className="faint small">You are a supervisor: your own questions need another supervisor to approve them.</p>}
              </div>
            )}
            {msgs.map((m) => (
              <div key={m.id} className="fc-turn">
                <div className="fc-q"><span>{m.question}</span><span className="faint small">{fmtWhen(m.createdAt)}</span></div>
                <Reply m={m} />
              </div>
            ))}
          </div>
          <div className="fc-foot">
            <div className="fc-suggest" aria-label="Suggested questions">
              {(data?.suggestions || []).map((s) => <button key={s} type="button" className="fc-chip" disabled={sending} onClick={() => send(s)}>{s}</button>)}
            </div>
            {error && <div className="fc-error" role="alert">{error}</div>}
            <form className="fc-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
              <input ref={inputRef} className="app-input" value={text} maxLength={500} placeholder="Ask the fleet supervisor…" aria-label="Your question" onChange={(e) => setText(e.target.value)} />
              <button type="submit" className="app-primary-btn btn-md" disabled={sending || !text.trim()} aria-label="Send"><Send size={14} /></button>
            </form>
          </div>
        </section>
      )}
    </>
  );
}
