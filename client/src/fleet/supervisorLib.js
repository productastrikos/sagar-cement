// Shared bits of the Fleet supervisor chat and the Supervisor inbox.
import { fmtDay, fmtTime } from '../lib/format';

// Who is a supervisor is decided by the module's config on the server (GET /fleet/chat → `supervisor`);
// the UI only hides what the server would refuse.

export const OPEN_CHAT_EVENT = 'fleet-chat:open';
export const openChat = () => window.dispatchEvent(new Event(OPEN_CHAT_EVENT));

/** "14:32" today, "23 Dec 14:32" on another day. Real time: when people asked and decided. */
export function fmtWhen(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay ? fmtTime(iso) : `${fmtDay(iso)} ${fmtTime(iso)}`;
}

export const HOW = {
  approve: { label: 'Approved', tone: 'success' },
  'edit-approve': { label: 'Edited and approved', tone: 'success' },
  reply: { label: 'Own reply', tone: 'info' },
  auto: { label: 'Answered automatically', tone: 'neutral' },
  reject: { label: 'Rejected', tone: 'danger' },
};
export const outcomeOf = (r) => HOW[r.decision?.how] || HOW.approve;
