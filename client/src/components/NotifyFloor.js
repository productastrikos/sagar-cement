// "Notify the floor": a person raises an alert from a critical or high advisory, another person approves it, and only then is it
// "sent". EVERYTHING IS SIMULATED: no PA system, sign or device is connected, and every surface here says so.
// The rules (who may request, who may approve, never your own alert, nothing sent before approval) are enforced on the server.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BellRing, Check, ChevronDown, ChevronRight, X } from 'lucide-react';
import { get, post, request } from '../lib/api';
import { useAuth } from '../lib/auth';
import { canRaiseFloorAlert, floorRoleOf } from '../lib/access';
import { useLive, usePoll } from '../lib/live';
import { useToast } from '../lib/toast';
import { Callout, Modal, Panel, Segmented, StatusChip } from './ui';
import '../styles/floor.css';

export const SIMULATED = 'Simulated broadcast: no PA, sign or device is connected.';
export const STATUS_TONE = { draft: 'neutral', awaiting_approval: 'warning', sent: 'info', acknowledged: 'success', rejected: 'danger' };
export const STATUS_LABEL = { draft: 'Draft', awaiting_approval: 'Awaiting approval', sent: 'Sent', acknowledged: 'Acknowledged', rejected: 'Rejected' };
const hms = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—');
const eligible = (a) => a && a.status === 'open' && ['critical', 'high'].includes(a.severity);

/** Status chips of the floor alerts already raised from one advisory (everyone who can see the advisory can see these). */
export function FloorAlertChips({ a }) {
  const { live } = useLive();
  const list = (live?.floor?.byAdvisory || {})[a.id] || [];
  if (!list.length) return null;
  return (
    <div className="fa-chips" aria-label="Floor alerts raised from this advisory">
      <span className="faint small">Floor alerts:</span>
      {list.map((x) => <StatusChip key={x.id} tone={STATUS_TONE[x.status]} title={`${x.id} · ${x.channelLabel}`}>{x.areaLabel} · {x.statusLabel}</StatusChip>)}
    </div>
  );
}

/** "Notify the floor" on an open critical or high advisory, for the roles that may raise one. */
export function NotifyFloorButton({ a }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  if (!eligible(a) || !canRaiseFloorAlert(user, a.plant)) return null;
  return (
    <>
      <button type="button" className="app-control-btn btn-sm" onClick={() => setOpen(true)}><BellRing size={12} /> Notify the floor</button>
      {open && <NotifyFloorPanel advisoryId={a.id} onClose={() => setOpen(false)} />}
    </>
  );
}

/** The request panel. `alert` is set when a saved draft is reopened. */
export function NotifyFloorPanel({ advisoryId, alert, onClose, onDone }) {
  const toast = useToast();
  const { refresh } = useLive();
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [sel, setSel] = useState(alert ? { area: alert.area, channel: alert.channel, severity: alert.severity } : null);
  const [message, setMessage] = useState(alert ? alert.message : '');
  const edited = useRef(!!alert);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (s) => {
    try {
      const r = await get('/floor-alerts/draft', { advisory: advisoryId, ...(s || {}) });
      setD(r); setErr(null);
      if (!s) setSel(r.selected);
      if (!edited.current) setMessage(r.message);
      return r;
    } catch (e) { setErr(e.message); return null; }
  }, [advisoryId]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(sel); }, []);
  const choose = (patch) => { const s = { ...sel, ...patch }; setSel(s); load(s); };
  const redraft = () => { edited.current = false; load(sel); };

  const send = async (submit) => {
    setBusy(true);
    try {
      const body = { advisoryId, ...sel, message, submit };
      const r = alert ? await request(`/floor-alerts/${alert.id}`, { method: 'PATCH', body: JSON.stringify(body) }) : await post('/floor-alerts', body);
      toast('success', submit ? 'Sent for approval' : 'Draft saved', submit ? `${r.id} is waiting for an approver. Nothing is sent until they approve. ${SIMULATED}` : `${r.id} is saved as a draft. It can be submitted from the Floor alerts log.`);
      refresh(); onDone && onDone(); onClose();
    } catch (e) {
      setErr(e.message);
    } finally { setBusy(false); }
  };

  const approvers = d?.approvers || [];
  return (
    <Modal title="Notify the floor" onClose={onClose} size="lg"
      footer={<>
        <button type="button" className="app-ghost-btn btn-md" onClick={onClose}>Cancel</button>
        <button type="button" className="app-control-btn btn-md" disabled={busy || !d || !sel} onClick={() => send(false)}>Save draft</button>
        <button type="button" className="app-primary-btn btn-md" disabled={busy || !d || !sel || message.trim().length < 8 || !d.canRequest} onClick={() => send(true)}>Submit for approval</button>
      </>}>
      <div className="fa-panel">
        <Callout tone="warning" title={SIMULATED}>A person with approval rights must approve before anything is shown as sent. Nothing leaves this demo.</Callout>
        {err && <Callout tone="danger">{err}</Callout>}
        {!d && !err && <div className="faint small">Drafting from the advisory…</div>}
        {d && sel && <>
          <div className="fa-adv"><div className="fa-label">Advisory</div><b>{d.advisory.title}</b><div className="faint small">{d.advisory.plantName} · {d.advisory.severity} · {d.advisory.engine}</div></div>
          <div className="fa-grid">
            <label className="fb-field"><span className="app-label">Area to alert</span>
              <select className="app-select" value={sel.area} onChange={(e) => choose({ area: e.target.value })}>{d.areas.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select>
              <span className="faint small">From the equipment this advisory names.</span></label>
            <label className="fb-field"><span className="app-label">Severity</span>
              <select className="app-select" value={sel.severity} onChange={(e) => choose({ severity: e.target.value })}>{d.severities.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select></label>
          </div>
          <div className="fb-field"><span className="app-label">Channel</span>
            <Segmented label="Channel" options={d.channels.map((c) => ({ value: c.key, label: c.label }))} value={sel.channel} onChange={(v) => choose({ channel: v })} /></div>
          <div className="fb-field"><span className="app-label">Message <span className="faint small">drafted by the AI from the advisory; you can edit it</span></span>
            <textarea className="app-textarea" rows={5} value={message} maxLength={700} onChange={(e) => { edited.current = true; setMessage(e.target.value); }} aria-label="Message to send" />
            <div className="row between"><span className="faint small">{message.length} of 700 characters</span><button type="button" className="app-ghost-btn btn-sm" onClick={redraft}>Redraft from the advisory</button></div></div>
          <div className="fa-approvers small">
            {approvers.length
              ? <>Approver{approvers.length > 1 ? 's' : ''}: <b>{approvers.map((x) => `${x.name} (${x.role})`).join(', ')}</b>. You cannot approve your own alert.</>
              : <span className="tone-warning">Nobody else can approve alerts for {d.advisory.plantName} in this demo, and you cannot approve your own. You can still save a draft.</span>}
          </div>
        </>}
      </div>
    </Modal>
  );
}

/* ── The log (Plant command centre) ───────────────────────────────────── */
function RejectModal({ alert, onClose, onDone }) {
  const toast = useToast();
  const { refresh } = useLive();
  const [reason, setReason] = useState('');
  const [err, setErr] = useState(null);
  const go = async () => {
    try { await post(`/floor-alerts/${alert.id}/reject`, { reason }); toast('info', 'Alert rejected', `${alert.id} will not be sent. The requester has been told why.`); refresh(); onDone(); onClose(); } catch (e) { setErr(e.message); }
  };
  return (
    <Modal title={`Reject ${alert.id}`} onClose={onClose} size="sm"
      footer={<><button type="button" className="app-ghost-btn btn-md" onClick={onClose}>Cancel</button><button type="button" className="app-primary-btn btn-md" disabled={reason.trim().length < 3} onClick={go}>Reject alert</button></>}>
      <div className="stack" style={{ gap: 10 }}>
        <div className="small">“{alert.message.replace(/\n/g, ' ')}”</div>
        {err && <Callout tone="danger">{err}</Callout>}
        <label className="fb-field"><span className="app-label">Reason, shown to the requester</span><textarea className="app-textarea" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} /></label>
      </div>
    </Modal>
  );
}

export function FloorAlertsLog({ plant }) {
  const toast = useToast();
  const { user } = useAuth();
  const { refresh } = useLive();
  const [all, setAll] = useState(false);
  const { data, error, reload } = usePoll('/floor-alerts', { plant: all ? undefined : plant }, 4000);
  const [open, setOpen] = useState({});
  const [rejecting, setRejecting] = useState(null);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(null);
  const role = floorRoleOf(user);

  const approve = async (al) => {
    setBusy(al.id);
    try {
      await post(`/floor-alerts/${al.id}/approve`, {});
      toast('success', 'Approved: sent (simulated)', `${al.id} is shown as sent. Delivery and acknowledgement follow in a few seconds. ${SIMULATED}`);
      refresh(); reload();
    } catch (e) { toast('danger', 'Could not do that', e.message); } finally { setBusy(null); }
  };
  const alerts = data?.alerts || [];
  const waiting = alerts.filter((a) => a.can.approve).length;

  return (
    <Panel flush title="Floor alerts" eyebrow={`${alerts.length} ${all ? 'in all plants' : 'for this plant'} · raised from critical and high advisories`}
      actions={<><StatusChip tone="warning" title={SIMULATED}>Simulated</StatusChip>
        <Segmented size="sm" label="Plants" options={[{ value: 'one', label: 'This plant' }, { value: 'all', label: 'All plants' }]} value={all ? 'all' : 'one'} onChange={(v) => setAll(v === 'all')} /></>}>
      <div className="fa-log-note"><Callout tone="info" title={SIMULATED}>An alert is raised from an advisory with “Notify the floor”, approved by a second person, and only then shown as sent. {role === 'approve' ? 'You can approve alerts raised by others.' : role === 'request' ? 'You can raise alerts; an approver decides them.' : 'You can view this log.'}{waiting ? ` ${waiting} waiting for your decision.` : ''}</Callout></div>
      {error && !data && <div className="faint small" style={{ padding: 14 }}>{error}</div>}
      {data && !alerts.length && <div className="alarm-empty" style={{ padding: '10px 14px 14px' }}>No floor alerts yet. Open an advisory and choose “Notify the floor”.</div>}
      {alerts.length > 0 && (
        <div className="table-wrap">
          <table className="app-table compact fa-table">
            <thead><tr><th /><th>Alert</th><th>Channel</th><th>Message</th><th>Requested</th><th>Approved or decided</th><th>Sent</th><th>Acknowledged</th><th>Status</th><th /></tr></thead>
            <tbody>
              {alerts.map((al) => (
                <React.Fragment key={al.id}>
                  <tr>
                    <td><button type="button" className="icon-btn sm" aria-label={open[al.id] ? 'Hide detail' : 'Show detail'} aria-expanded={!!open[al.id]} onClick={() => setOpen({ ...open, [al.id]: !open[al.id] })}>{open[al.id] ? <ChevronDown size={13} /> : <ChevronRight size={13} />}</button></td>
                    <td><b>{al.id}</b><div className="faint small">{al.plantName} · {al.areaLabel}</div></td>
                    <td>{al.channelLabel}<div className="faint small">{al.severity}</div></td>
                    <td className="fa-msg">{al.message.replace(/\n/g, ' ')}</td>
                    <td>{al.requestedBy.name}<div className="faint small">{al.requestedBy.role} · {hms(al.submittedAt || al.createdAt)}</div></td>
                    <td>{al.approver ? <>{al.approver.name}<div className="faint small">{al.status === 'rejected' ? `rejected: ${al.reason}` : `approved ${hms(al.decidedAt)}`}</div></> : <span className="faint">—</span>}</td>
                    <td>{al.sentAt ? hms(al.sentAt) : <span className="faint">—</span>}</td>
                    <td>{al.ackAt ? <>{al.ackBy}<div className="faint small">{hms(al.ackAt)}</div></> : <span className="faint">—</span>}</td>
                    <td><StatusChip tone={STATUS_TONE[al.status]}>{STATUS_LABEL[al.status]}</StatusChip></td>
                    <td className="fa-actions">
                      {al.can.approve && <><button type="button" className="app-primary-btn btn-sm" disabled={!!busy} onClick={() => approve(al)}><Check size={12} /> Approve</button> <button type="button" className="app-ghost-btn btn-sm" onClick={() => setRejecting(al)}><X size={12} /> Reject</button></>}
                      {al.can.edit && <button type="button" className="app-control-btn btn-sm" onClick={() => setDraft(al)}>Open draft</button>}
                    </td>
                  </tr>
                  {open[al.id] && (
                    <tr className="fa-detail"><td /><td colSpan={9}>
                      <div className="fa-detail-grid">
                        <div><div className="fa-label">Full message</div><div className="fa-full">{al.message}</div></div>
                        <div><div className="fa-label">Delivery (simulated)</div>
                          {al.delivery.length ? al.delivery.map((x) => <div key={x.channel} className="small">{x.label}: <b>{x.state === 'delivered' ? 'Delivered' : 'Delivering'}</b>{x.at ? ` at ${hms(x.at)}` : ''}<div className="faint">{x.text}</div></div>)
                            : <div className="faint small">Nothing is delivered until the alert is approved.</div>}
                          {al.status === 'acknowledged' && <div className="small" style={{ marginTop: 4 }}>Acknowledged by <b>{al.ackBy}</b> at {hms(al.ackAt)}</div>}
                        </div>
                        <div><div className="fa-label">Timeline</div><ul className="fa-timeline">{al.history.map((h, i) => <li key={i}><span className="mono faint">{hms(h.at)}</span> {h.text}</li>)}</ul></div>
                      </div>
                      <div className="faint small" style={{ marginTop: 6 }}>{SIMULATED}</div>
                    </td></tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rejecting && <RejectModal alert={rejecting} onClose={() => setRejecting(null)} onDone={reload} />}
      {draft && <NotifyFloorPanel advisoryId={draft.advisoryId} alert={draft} onClose={() => setDraft(null)} onDone={reload} />}
    </Panel>
  );
}
