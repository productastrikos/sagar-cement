// "Assigned to you": a compact panel at the top of a role's home page, listing only that person's items,
// each linking to where it is handled. The list comes from GET /assigned (existing data only).
import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { SimHistoryChip } from './ui';
import { usePoll } from '../lib/live';
import { useAuth } from '../lib/auth';
import { canSee, hasAssigned, homeOf, lockedPlantOf } from '../lib/access';
import '../styles/roles.css';

const MAX = 6;

function target(item, user) {
  // Where it is handled; if this role's menu does not include that page, the person's home page instead.
  const path = item.route && canSee(user, item.route) ? item.route : homeOf(user);
  const plant = item.plant && !lockedPlantOf(user) && path === item.route ? `?plant=${item.plant}` : '';
  return `${path}${plant}`;
}

export function AssignedPanel() {
  const { user } = useAuth();
  const { data } = usePoll('/assigned', null, 8000);
  if (!data || !data.enabled) return null;
  const items = data.items.slice(0, MAX);
  return (
    <section className="astk-panel assigned" aria-label={data.title || 'Assigned to you'}>
      <div className="panel-head">
        <div>
          <div className="astk-eyebrow">{data.roleLabel}</div>
          <h2 className="panel-title">{data.title || 'Assigned to you'} {data.items.length > 0 && <span className="assigned-count">{data.items.length}</span>}</h2>
        </div>
      </div>
      <div className="panel-body">
        {items.length === 0
          ? <p className="assigned-empty">Nothing assigned to you right now</p>
          : <ul className="assigned-list">{items.map((it) => (
            <li key={it.id}>
              <Link to={target(it, user)} className={`assigned-item tone-${it.tone || 'info'}`}>
                <span className="assigned-dot" aria-hidden="true" />
                <span className="assigned-text"><b>{it.title}</b><span className="faint small">{it.detail}</span>{it.seeded && <span><SimHistoryChip title="Includes simulated history the demo starts with." /></span>}</span>
                <ChevronRight size={14} aria-hidden="true" />
              </Link>
            </li>
          ))}</ul>}
        {data.items.length > MAX && <div className="faint small assigned-more">+{data.items.length - MAX} more</div>}
        {data.note && <div className="faint small assigned-note">{data.note}</div>}
      </div>
    </section>
  );
}

/** Rendered by the app shell: only on the person's home page, and only for roles that have a panel. */
export default function HomePanel() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  if (!hasAssigned(user) || pathname !== homeOf(user)) return null;
  return <div className="page assigned-wrap"><AssignedPanel /></div>;
}
