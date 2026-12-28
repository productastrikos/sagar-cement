// Tabbed wrapper for the sidebar groups (Quality, Energy, Sustainability, Site, Fleet, Platform).
// It is a layout route: each tab is an EXISTING page served at its EXISTING path, rendered
// unchanged through <Outlet/>. The tab bar stays mounted while tabs change, so keyboard
// focus survives an arrow-key switch.
import React, { Suspense, useEffect, useRef } from 'react';
import { Link, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Loading } from '../components/ui';
import { FLEET_GROUP } from '../fleet';
import { SUSTAIN_GROUP } from '../sustain';

// `routes` lists every path pattern a tab answers to (defaults to its `to`).
export const TAB_GROUPS = [
  { key: 'quality', label: 'Quality', tabs: [
    { to: '/lab', label: 'Lab integration' },
    { to: '/genealogy', label: 'Material genealogy' },
    { to: '/quality', label: 'Quality workbench' },
    { to: '/prediction', label: 'Predict & optimise' },
  ] },
  { key: 'energy', label: 'Energy', tabs: [
    { to: '/energy', label: 'Energy scorecard' },
    { to: '/power', label: 'Power automation' },
    { to: '/dispatch', label: 'ToD & dispatch' },
    { to: '/efficiency', label: 'Process efficiency' },
  ] },
  { key: 'site', label: 'Site', tabs: [
    { to: '/utilities', label: 'Facility & utilities', routes: ['/utilities', '/utilities/:area'] },
    { to: '/yard', label: 'Yard & logistics' },
    { to: '/security', label: 'Security & access' },
  ] },
  SUSTAIN_GROUP,
  FLEET_GROUP,
  { key: 'platform', label: 'Platform', tabs: [
    { to: '/connectivity', label: 'Connectivity & data health' },
    { to: '/field', label: 'Field & vision' },
    { to: '/workspace', label: 'My workspace' },
    { to: '/platform', label: 'Platform & architecture' },
  ] },
];

export const tabActive = (tab, pathname) => pathname === tab.to || (!tab.exact && pathname.startsWith(`${tab.to}/`)); // `exact` for a tab whose path is the parent of its siblings
export const groupActive = (group, pathname) => group.tabs.some((t) => tabActive(t, pathname));

export default function TabbedPage({ group }) {
  const g = TAB_GROUPS.find((x) => x.key === group);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const search = sp.get('plant') ? `?plant=${sp.get('plant')}` : '';
  const listRef = useRef(null);
  const active = g.tabs.findIndex((t) => tabActive(t, pathname));
  const tabId = (i) => `tab-${g.key}-${i}`;

  // On a narrow screen the row scrolls sideways; bring the current tab into view.
  useEffect(() => {
    const list = listRef.current;
    const el = list?.querySelector('[aria-selected="true"]');
    if (!list || !el) return;
    if (el.offsetLeft < list.scrollLeft || el.offsetLeft + el.offsetWidth > list.scrollLeft + list.clientWidth) {
      list.scrollLeft = el.offsetLeft - (list.clientWidth - el.offsetWidth) / 2;
    }
  }, [active]);

  const onKeyDown = (e) => {
    const n = g.tabs.length;
    const els = Array.from(listRef.current.querySelectorAll('[role="tab"]'));
    const cur = Math.max(0, els.indexOf(document.activeElement));
    let next = null;
    if (e.key === 'ArrowRight') next = (cur + 1) % n;
    else if (e.key === 'ArrowLeft') next = (cur - 1 + n) % n;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = n - 1;
    if (next === null) return;
    e.preventDefault();
    els[next].focus();
    navigate({ pathname: g.tabs[next].to, search });
  };

  return (
    <>
      <div className="tabbar-wrap">
        <div className="tabbar" role="tablist" aria-label={`${g.label} pages`} ref={listRef} onKeyDown={onKeyDown}>
          {g.tabs.map((t, i) => (
            <Link key={t.to} to={{ pathname: t.to, search }} id={tabId(i)} role="tab" className={`tab ${i === active ? 'is-active' : ''}`}
              aria-selected={i === active} aria-controls={`tabpanel-${g.key}`} tabIndex={i === active || (active < 0 && i === 0) ? 0 : -1}>
              {t.label}
            </Link>
          ))}
        </div>
      </div>
      <div role="tabpanel" id={`tabpanel-${g.key}`} aria-labelledby={active >= 0 ? tabId(active) : undefined}>
        <Suspense fallback={<Loading text="Opening page…" />}>
          <Outlet />
        </Suspense>
      </div>
    </>
  );
}
