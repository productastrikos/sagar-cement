// App shell (§7.1–§7.3, §7.16): header in fixed order, sidebar with the 3px
// active rule, notifications, profile menu, mobile nav, demo director.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Bell, Box, Building2, MonitorDot, Clapperboard, Cpu, FlaskConical, LayoutDashboard, LogOut, Menu, Moon, Network,
  Briefcase, Check, IndianRupee, Leaf, RefreshCw, Scale, Sparkles, Sun, Truck, UserRound, Users, X, Zap,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { accessOf, canUseDirector, homeOf } from '../lib/access';
import { useDemoUsers } from '../lib/demoUsers';
import { useLive } from '../lib/live';
import { applyTheme, useTheme } from '../lib/theme';
import { post } from '../lib/api';
import { fmtAgo, PLANT_NAME } from '../lib/format';
import { AdvisoryPopover } from './Advisory';
import DirectorDrawer from './Director';
import { PLANT_EVENT } from './ui';
import { TAB_GROUPS, groupActive } from '../pages/TabbedPage';
import { useCopilot } from '@astrikos/sia-copilot';

// Thirteen items under four static section labels (a role sees only its own, see lib/roles.js). Quality, Energy, Site,
// Fleet and Platform each open a tabbed page (see TabbedPage); the item links to the group's first tab and stays
// highlighted on any of its tabs. `key` is the item's name in the role config.
const group = (key, icon, extra) => {
  const g = TAB_GROUPS.find((x) => x.key === key);
  return { group: g, icon, label: g.label, to: g.tabs[0].to, ...extra };
};
export const NAV = [
  { section: 'Command', items: [
    { key: 'executive', to: '/executive', label: 'Executive summary', icon: Briefcase },
    { key: 'overview', to: '/', label: 'Multisite overview', icon: LayoutDashboard, end: true },
    { key: 'benchmark', to: '/benchmark', label: 'Plant benchmark', icon: Scale },
    { key: 'command', to: '/command', label: 'Plant command centre', icon: MonitorDot },
    { key: 'twin', to: '/twin', label: 'Digital twin', icon: Box },
  ] },
  { section: 'AI studio', items: [
    { key: 'advisory', to: '/advisory', label: 'AI advisory', icon: Sparkles, count: 'advisory' },
    { key: 'impact', to: '/impact', label: 'AI impact', icon: IndianRupee },
  ] },
  { section: 'Operations', items: [
    group('quality', FlaskConical),
    group('energy', Zap),
    group('sustainability', Leaf),
    group('site', Building2),
    group('fleet', Truck),
  ] },
  { section: 'System', items: [
    group('platform', Network, { count: 'dlq' }),
  ] },
];

function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return [open, setOpen, ref];
}

function Notifications() {
  const { live, refresh } = useLive();
  const navigate = useNavigate();
  const [open, setOpen, ref] = usePopover();
  const unread = live?.unread || 0;
  const markAll = async () => { await post('/notifications/read', {}); refresh(); };
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" className="icon-btn" aria-label={`Notifications, ${unread} unread`} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Bell size={16} />{unread > 0 && <span className="notif-dot">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div className="profile-menu notif-menu">
          <div className="profile-menu-header">
            <div><div className="name">Notifications</div><div className="notif-sub">{unread} unread</div></div>
            <button type="button" className="app-ghost-btn btn-sm" onClick={markAll} disabled={!unread}>Mark all read</button>
          </div>
          <div className="notif-feed">
            {(live?.notifications || []).length === 0 && <div className="search-dropdown-empty">No notifications yet. Alerts from the plants land here.</div>}
            {(live?.notifications || []).map((n) => (
              <button key={n.id} type="button" className={`profile-menu-item ${n.read ? '' : 'is-unread'}`} style={{ alignItems: 'flex-start' }}
                onClick={async () => { await post('/notifications/read', { id: n.id }); refresh(); setOpen(false); navigate(`${n.route || '/'}${n.plant ? `?plant=${n.plant}` : ''}`); }}>
                <span className="feed-dot" data-kind={n.kind} />
                <span style={{ minWidth: 0 }}><span className="feed-text"><b>{n.title}</b> — {n.body}</span><span className="feed-time" style={{ display: 'block' }}>{fmtAgo(n.at)}</span></span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Profile({ onDirector }) {
  const { user, logout, login } = useAuth();
  const copilot = useCopilot();
  const navigate = useNavigate();
  const people = useDemoUsers(); // null unless the server runs with SHOW_DEMO_LOGINS=true
  const [switching, setSwitching] = useState(null);
  const [open, setOpen, ref] = usePopover();
  const initials = (user?.fullName || 'U').split(' ').map((w) => w[0]).slice(0, 2).join('');
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" className="profile-trigger" aria-label="Account menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{initials}</button>
      {open && (
        <div className="profile-menu">
          <div className="profile-menu-header">
            <div style={{ display: 'flex', gap: 11, alignItems: 'center' }}>
              <span className="avatar">{initials}</span>
              <div><div className="name">{user?.fullName}</div><div className="faint small">{user?.roleLabel}</div><div className="status"><span className="status-dot" /> Signed in</div></div>
            </div>
          </div>
          <div className="profile-menu-section">
            <button type="button" className="profile-menu-item" onClick={() => setOpen(false)}><UserRound /> My account &amp; password</button>
            <button type="button" className="profile-menu-item" onClick={() => { setOpen(false); copilot?.play?.('full'); }}><Sparkles /> Guided demo by S!a</button>
            {canUseDirector(user) && <button type="button" className="profile-menu-item" onClick={() => { setOpen(false); onDirector(); }}><Clapperboard /> Demo director</button>}
          </div>
          {people && (
            <div className="profile-menu-section" role="group" aria-label="Switch user">
              <div className="profile-menu-label"><Users size={12} /> Switch user</div>
              {people.map((p) => (
                <button key={p.username} type="button" className="profile-menu-item switch-item" disabled={!!switching || p.username === user?.username} aria-current={p.username === user?.username ? 'true' : undefined}
                  onClick={async () => { setSwitching(p.username); try { const u = await login(p.username, p.password); setOpen(false); navigate(homeOf(u)); } finally { setSwitching(null); } }}>
                  {p.username === user?.username ? <Check /> : <UserRound />}<span><b>{p.fullName}</b><span className="faint small"> · {p.roleLabel}</span></span>
                </button>
              ))}
            </div>
          )}
          <div className="profile-menu-section">
            <button type="button" className="profile-menu-item danger" onClick={logout}><LogOut /> Sign out</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Shell({ children }) {
  const { user } = useAuth();
  const access = accessOf(user);
  const nav = NAV.map((sec) => ({ ...sec, items: sec.items.filter((it) => access.nav.includes(it.key || it.group?.key)) })).filter((sec) => sec.items.length);
  const theme = useTheme();
  const { live, status, refresh } = useLive();
  const loc = useLocation();
  const [sp, setSp] = useSearchParams();
  const [navOpen, setNavOpen] = useState(false);
  const [advOpen, setAdvOpen, advRef] = usePopover();
  const [director, setDirector] = useState(() => sp.get('director') === '1' && canUseDirector(user)); // ?director=1 only for roles that are offered the Director
  const mainRef = useRef(null);
  useEffect(() => { setNavOpen(false); mainRef.current?.scrollTo(0, 0); }, [loc.pathname]);
  const closeDirector = () => { setDirector(false); if (sp.get('director')) { const n = new URLSearchParams(sp); n.delete('director'); setSp(n, { replace: true }); } };
  const counts = {
    advisory: live?.advisory?.counts?.open || 0,
    urgentAdvisory: (live?.advisory?.counts?.critical || 0) > 0,
    dlq: (live?.advisory?.ops || []).find((o) => o.text.includes('dead-letter')) ? Number((live.advisory.ops.find((o) => o.text.includes('dead-letter')).text.match(/\d+/) || [0])[0]) : 0,
  };
  const [pagePlant, setPagePlant] = useState(null);
  // Layout effect runs before the new page's passive effects report their plant.
  useLayoutEffect(() => setPagePlant(null), [loc.pathname]);
  useEffect(() => {
    const on = (e) => setPagePlant(e.detail || '');
    window.addEventListener(PLANT_EVENT, on);
    return () => window.removeEventListener(PLANT_EVENT, on);
  }, []);
  const plant = sp.get('plant');
  const crumbPlant = pagePlant ?? plant;
  const crit = (live?.advisory?.counts?.critical || 0) + (live?.advisory?.counts?.high || 0);

  return (
    <div className="app-shell">
      <header className="app-header">
        <button type="button" className="icon-btn only-mobile" aria-label="Open navigation" onClick={() => setNavOpen(true)}><Menu size={16} /></button>
        <NavLink to={homeOf(user)} className="brand-link" aria-label="S!aP ClinkerIQ — home">
          <span className="astk-lockup">
            <img src="/astrikos-mark.png" alt="" className="lockup-mark" />
            <span className="astk-lockup-rule" />
            <span className="astk-lockup-text">
              <span className="astk-lockup-name">ASTRIKOS</span>
              <span className="astk-lockup-product">S!aP ClinkerIQ</span>
              <span className="astk-lockup-descriptor">Sagar Cements · AI smart-factory intelligence</span>
            </span>
          </span>
        </NavLink>
        <div className="geo-crumb hide-mobile">India <span>›</span> Sagar Cements Ltd <span>›</span> <strong>{crumbPlant ? PLANT_NAME[crumbPlant] : 'All six plants'}</strong></div>
        <div className="header-spacer" />
        {access.nav.includes('advisory') && <div ref={advRef} style={{ position: 'relative' }}>
          <button type="button" className={`app-advisory-btn ${advOpen ? 'is-on' : ''}`} aria-expanded={advOpen} aria-label={`AI Advisory, ${crit} critical or high`} onClick={() => setAdvOpen((v) => !v)}>
            <Sparkles size={15} /><span className="hide-phone">AI Advisory</span>{crit > 0 && <span className="ai-top-count" title={`${crit} critical or high`}>{crit}<span className="hide-phone"> urgent</span></span>}
          </button>
          {advOpen && <AdvisoryPopover onClose={() => setAdvOpen(false)} />}
        </div>}
        <button type="button" className={`sync-pill ${status === 'live' ? '' : 'is-bad'}`} onClick={refresh} title="Refresh now">
          {status === 'live' ? <><span className="status-dot is-live" /> Live</> : status === 'offline' ? <><RefreshCw size={12} /> Offline</> : <><RefreshCw size={12} className="spin" /> Reconnecting…</>}
        </button>
        <Notifications />
        <button type="button" className="icon-btn" aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={() => applyTheme(theme === 'dark' ? 'light' : 'dark')}>
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
        <Profile onDirector={() => setDirector(true)} />
      </header>
      <div className="app-body">
        {navOpen && <div className="drawer-backdrop" onClick={() => setNavOpen(false)} />}
        <nav className={`app-sidebar ${navOpen ? 'is-open' : ''}`} aria-label="Main navigation">
          {navOpen && <button type="button" className="icon-btn sm drawer-close only-mobile" aria-label="Close navigation" onClick={() => setNavOpen(false)}><X size={14} /></button>}
          {nav.map((sec) => (
            <div key={sec.section} className="nav-section">
              <div className="nav-section-label">{sec.section}</div>
              <div className="nav-list">
                {sec.items.map((it) => {
                  const n = it.count ? counts[it.count] : 0;
                  const to = { pathname: it.to, search: plant ? `?plant=${plant}` : '' };
                  const cls = (on) => `nav-item ${on ? 'active' : ''}`;
                  const body = (
                    <>
                      <it.icon size={16} strokeWidth={1.75} /><span>{it.label}</span>
                      {n > 0 && <span className={`nav-count ${it.count === 'advisory' && counts.urgentAdvisory ? 'is-urgent' : ''}`}>{n}</span>}
                    </>
                  );
                  if (!it.group) return <NavLink key={it.to} to={to} end={it.end} className={({ isActive }) => cls(isActive)}>{body}</NavLink>;
                  const on = groupActive(it.group, loc.pathname);
                  return <Link key={it.to} to={to} className={cls(on)} aria-current={on ? 'page' : undefined}>{body}</Link>;
                })}
              </div>
            </div>
          ))}
          <div className="powered-by">
            <span>Powered by</span>
            <img src="/astrikos-logo.png" alt="Astrikos" />
            <span style={{ letterSpacing: '.04em', textTransform: 'none' }}>S!aP · <Cpu size={9} style={{ verticalAlign: '-1px' }} /> demo data</span>
          </div>
        </nav>
        <main className="app-main" ref={mainRef}>{children}</main>
      </div>
      {director && canUseDirector(user) && <DirectorDrawer onClose={closeDirector} />}
    </div>
  );
}
