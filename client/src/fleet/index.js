// Fleet management: the tab group and its pages. The group is registered in
// pages/TabbedPage.js and the pages in App.js; everything else lives in this folder.
import React, { Suspense, lazy } from 'react';

export const FLEET_GROUP = {
  key: 'fleet',
  label: 'Fleet management',
  tabs: [
    { to: '/fleet', label: 'Live tracking', exact: true },
    { to: '/fleet/orders', label: 'Dispatch and loading', routes: ['/fleet/orders', '/fleet/loading'] }, // /fleet/loading (the old tab) redirects here
    { to: '/fleet/lifecycle', label: 'Trip lifecycle' },
    { to: '/fleet/maintenance', label: 'Vehicle maintenance' },
    { to: '/fleet/supervisor', label: 'Supervisor inbox' },
  ],
};

const Live = lazy(() => import('./LiveTracking'));
const DispatchLoading = lazy(() => import('./DispatchLoading'));
const Lifecycle = lazy(() => import('./Lifecycle'));
const Maintenance = lazy(() => import('./Maintenance'));
const SupervisorInbox = lazy(() => import('./SupervisorInbox'));
const SupervisorChat = lazy(() => import('./SupervisorChat'));

// Every Fleet management page carries the floating "Fleet supervisor" chat button; the pages themselves are unchanged.
const WithChat = ({ children }) => <>{children}<Suspense fallback={null}><SupervisorChat /></Suspense></>;

export const FLEET_PAGES = {
  '/fleet': <WithChat><Live /></WithChat>,
  '/fleet/orders': <WithChat><DispatchLoading /></WithChat>,
  '/fleet/lifecycle': <WithChat><Lifecycle /></WithChat>,
  '/fleet/maintenance': <WithChat><Maintenance /></WithChat>,
  '/fleet/supervisor': <WithChat><SupervisorInbox /></WithChat>,
};
