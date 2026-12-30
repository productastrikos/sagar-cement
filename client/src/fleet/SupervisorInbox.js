// Supervisor inbox — questions people asked the Fleet supervisor chat, each with the AI's draft
// answer and the fleet data it used. A supervisor approves it, edits and approves it, replies in
// their own words, or rejects it with a reason. Only then does the requester see anything.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageSquareText, X } from 'lucide-react';
import { usePoll, useLive } from '../lib/live';
import { post } from '../lib/api';
import { Table } from '../components/factory';
import { Callout, KV, PageHeader, PageState, Panel, SimHistoryChip, Stat, StatusChip } from '../components/ui';
import { SimChip } from './lib';
import { FleetNote } from './parts';
import { fmtWhen, openChat, outcomeOf } from './supervisorLib';

const waitingFor = (iso) => { const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); return m < 1 ? 'just now' : `${m} min`; };

function Decision({ r, onDone }) {
  const [mode, setMode] = useState(null); // null | 'edit-approve' | 'reply' | 'reject'
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const choose = (m) => { setMode(m); setError(''); setText(m === 'edit-approve' ? r.draft.text : ''); };
  const go = async (how, body) => {
    setBusy(true); setError('');
    try { await post(`/${r.module}/supervisor/${r.id}/${how}`, body); onDone(); } // a module's API prefix is its id ('fleet' → /api/fleet)
     catch (e) { setError(e.message); setBusy(false); }
  };
  if (r.own) return <Callout tone="info" title="This is your own request">Another supervisor must decide it. You cannot approve or reject your own question.</Callout>;
  const confirm = () => (mode === 'reject' ? go('reject', { reason: text }) : go(mode, { text }));
  return (
    <section className="td-sec">
      <h3 className="td-h">Your decision</h3>
      {!mode && (
        <div className="si-actions">
          <button type="button" className="app-primary-btn btn-md" disabled={busy} onClick={() => go('approve', {})}>Approve</button>
          <button type="button" className="app-control-btn btn-md" disabled={busy} onClick={() => choose('edit-approve')}>Edit and approve</button>
          <button type="button" className="app-control-btn btn-md" disabled={busy} onClick={() => choose('reply')}>Reply myself</button>
          <button type="button" className="app-danger-btn btn-md" disabled={busy} onClick={() => choose('reject')}>Reject</button>
        </div>
      )}
      {mode && (
        <div className="si-form">
          <label className="app-label" htmlFor="si-text">{mode === 'reject' ? 'Reason (the requester will see it)' : mode === 'reply' ? 'Your reply' : 'Edit the reply, then approve it'}</label>
          <textarea id="si-text" className="app-textarea" rows={mode === 'reject' ? 3 : 6} maxLength={mode === 'reject' ? 300 : 2000} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
          <div className="si-actions">
            {mode === 'reject'
              ? <button type="button" className="app-danger-btn btn-md" disabled={busy || !text.trim()} onClick={confirm}>Reject with this reason</button>
              : <button type="button" className="app-primary-btn btn-md" disabled={busy || !text.trim()} onClick={confirm}>{mode === 'reply' ? 'Send my reply' : 'Approve and send'}</button>}
            <button type="button" className="app-ghost-btn btn-md" disabled={busy} onClick={() => setMode(null)}>Back</button>
          </div>
        </div>
      )}
      {error && <div className="fc-error" role="alert">{error}</div>}
    </section>
  );
}

function RequestDrawer({ r, onClose, onDone }) {
  const ref = useRef(null);
  const close = useRef(onClose); close.current = onClose; // the inbox re-renders on every poll: keep the effect below from re-running (it would steal focus from the text box)
  useEffect(() => {
    const prev = document.activeElement;
    ref.current?.querySelector('#si-title')?.focus();
    const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('.app-modal-backdrop')) close.current(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, []);
  const d = r.decision;
  return createPortal(
    <>
      <div className="app-drawer-catcher" onClick={onClose} />
      <aside ref={ref} className="app-drawer" role="dialog" aria-modal="true" aria-labelledby="si-title" tabIndex={-1}>
        <header className="app-drawer-head">
          <span className="kpi-icon tone-accent"><MessageSquareText size={16} strokeWidth={1.75} /></span>
          <div className="app-drawer-titles">
            <h2 className="app-drawer-title" id="si-title" tabIndex={-1}>{r.id}</h2>
            <div className="app-drawer-sub">{r.requester.name} · {fmtWhen(r.createdAt)}</div>
          </div>
          <SimChip>Simulated fleet data</SimChip>
          <button type="button" className="icon-btn sm" aria-label="Close" onClick={onClose}><X size={15} /></button>
        </header>
        <div className="app-drawer-body">
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
            {r.status === 'awaiting' ? <StatusChip tone="warning">Awaiting supervisor</StatusChip> : <StatusChip tone={outcomeOf(r).tone}>{outcomeOf(r).label}</StatusChip>}
            {r.delayed && r.status === 'awaiting' && <StatusChip tone="danger">Delayed</StatusChip>}
            {r.seeded && <SimHistoryChip title="A sample request the demo starts with. Not a real question." />}
            {!r.draft.answerable && <StatusChip tone="neutral">AI could not answer</StatusChip>}
          </div>
          <section className="td-sec">
            <h3 className="td-h">Question</h3>
            <p className="si-question">{r.question}</p>
          </section>
          <section className="td-sec">
            <h3 className="td-h">AI draft · {r.draft.asOf.label}</h3>
            <p className="si-draft">{r.draft.text}</p>
            <span className="faint small">{r.status === 'awaiting' ? 'The requester has not seen this.' : 'Shown for the record.'} Drafted by {r.draft.via}; every figure comes from the fleet data.</span>
          </section>
          {r.used.length > 0 ? r.used.map((c) => (
            <section key={c.title} className="td-sec">
              <h3 className="td-h">Data used · {c.title}</h3>
              <KV items={c.fields} />
            </section>
          )) : <section className="td-sec"><h3 className="td-h">Data used</h3><div className="faint small">None: the draft did not find anything in the fleet data to answer with.</div></section>}
          {r.status === 'awaiting' ? <Decision r={r} onDone={onDone} /> : (
            <section className="td-sec">
              <h3 className="td-h">Decision</h3>
              <KV items={[
                ['Outcome', outcomeOf(r).label],
                ['Decided by', `${d.by} · ${d.byRole}`],
                ['When', fmtWhen(d.at)],
                [d.how === 'reject' ? 'Reason sent' : 'Reply sent', d.how === 'reject' ? d.reason : d.text],
              ]} />
            </section>
          )}
          <p className="sim-note">Simulated fleet data: fictional vehicles, drivers, plates and masked phone numbers.</p>
        </div>
      </aside>
    </>,
    document.body,
  );
}

function Inbox() {
  const [mod, setMod] = useState(null); // null: this module's own requests (the API default); 'all' or a module id: the module filter
  const { data, error, reload } = usePoll('/fleet/supervisor/inbox', { module: mod }, 4000);
  const { refresh } = useLive() || {};
  const [openId, setOpenId] = useState(null);
  const all = data ? [...data.awaiting, ...data.history] : [];
  const open = all.find((x) => x.id === openId) || null;
  const done = () => { setOpenId(null); reload(); refresh?.(); };

  return (
    <PageState data={data} error={error} reload={reload}>
      {data && <>
        <div className="si-toolbar">
          {data.modules.length > 1 ? (
            <label className="fb-field"><span className="app-label">Module</span>
              <select className="app-select" value={mod ?? data.module} onChange={(e) => setMod(e.target.value)} aria-label="Module filter">
                <option value="all">All modules</option>
                {data.modules.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select></label>
          ) : <span className="faint small">Module: <b>{data.modules[0]?.label || 'Fleet management'}</b></span>}
        </div>
        <div className="stat-grid">
          <Stat label="Awaiting a decision" value={data.counters.awaiting} tone={data.counters.awaiting ? 'warning' : undefined} sub="requests nobody has decided" />
          <Stat label="Approved" value={data.counters.approved} sub="approved, edited or answered by hand" />
          <Stat label="Rejected" value={data.counters.rejected} />
          <Stat label="Delayed" value={data.counters.delayed} tone={data.counters.delayed ? 'danger' : undefined} sub={`waiting more than ${data.delayMin} min`} />
        </div>
        <Panel title="Waiting for a supervisor" eyebrow={`${data.awaiting.length} ${data.awaiting.length === 1 ? 'request' : 'requests'} · oldest first`}>
          {data.awaiting.length === 0 && <div className="faint small">Nothing is waiting. New questions from the Fleet supervisor chat appear here.</div>}
          <ul className="si-cards">
            {data.awaiting.map((r) => (
              <li key={r.id} className={`si-card${r.delayed ? ' is-delayed' : ''}`}>
                <div className="si-card-head">
                  <b className="mono">{r.id}</b>
                  {data.modules.length > 1 && <StatusChip tone="neutral">{r.moduleLabel}</StatusChip>}
                  <span className="faint small">{r.requester.name} · {fmtWhen(r.createdAt)} · waiting {waitingFor(r.createdAt)}</span>
                  <span className="si-chips">
                    {r.delayed && <StatusChip tone="danger">Delayed</StatusChip>}
                    {r.own && <StatusChip tone="info">Your own</StatusChip>}
                    {r.seeded && <SimHistoryChip title="A sample request the demo starts with. Not a real question." />}
                    {!r.draft.answerable && <StatusChip tone="neutral">AI could not answer</StatusChip>}
                  </span>
                </div>
                <p className="si-question">{r.question}</p>
                <p className="si-draft-preview"><span className="faint small">AI draft · {r.draft.asOf.label}</span>{r.draft.text}</p>
                <div className="si-card-foot">
                  <span className="faint small">{r.used.length ? `Data used: ${r.used.map((c) => c.title).join(', ')}` : 'No fleet data used'}</span>
                  <button type="button" className="app-control-btn btn-md" onClick={() => setOpenId(r.id)}>{r.own ? 'View' : 'Review and decide'}</button>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="History" eyebrow="Decided requests · newest first">
          {data.history.length === 0 ? <div className="faint small">No requests decided yet.</div> : (
            <Table rowKey="id" rows={data.history} cols={[
              { h: 'Request', render: (r) => <><b className="mono nowrap">{r.id}</b>{r.seeded && <div><SimHistoryChip title="A sample request the demo starts with. Not a real question." /></div>}</> },
              { h: 'Requested by', render: (r) => r.requester.name },
              { h: 'Question', render: (r) => <span className="si-clip">{r.question}</span> },
              { h: 'Outcome', render: (r) => <StatusChip tone={outcomeOf(r).tone}>{outcomeOf(r).label}</StatusChip> },
              { h: 'Decided by', render: (r) => r.decision.by },
              { h: 'When', render: (r) => <span className="nowrap">{fmtWhen(r.decision.at)}</span> },
              { h: '', render: (r) => <button type="button" className="app-ghost-btn btn-sm" aria-label={`Details of ${r.id}`} onClick={() => setOpenId(r.id)}>Details</button> },
            ]} />
          )}
        </Panel>
        {open && <RequestDrawer r={open} onClose={() => setOpenId(null)} onDone={done} />}
      </>}
    </PageState>
  );
}

export default function SupervisorInbox() {
  const { data: chat } = usePoll('/fleet/chat', null, 0); // the server says whether this user supervises the module
  const sup = !!chat?.supervisor;
  return (
    <div className="page">
      <PageHeader title="Supervisor inbox" subtitle="Questions to the Fleet supervisor: the AI's draft and the data behind it, for a human to approve before the requester sees an answer"
        actions={<SimChip>Simulated fleet data</SimChip>} />
      {!chat ? <div className="faint small">Loading…</div> : sup ? <Inbox /> : (
        <Panel title="For fleet supervisors" eyebrow="Supervisor inbox">
          <p className="small">Only fleet supervisors can see and decide requests. Your own questions, and the replies you receive, are in the Fleet supervisor chat.</p>
          <button type="button" className="app-control-btn btn-md" onClick={openChat}><MessageSquareText size={14} /> Open the Fleet supervisor chat</button>
        </Panel>
      )}
      <FleetNote />
    </div>
  );
}
