import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { LiveProvider } from './lib/live';
import { ToastProvider, useToast } from './lib/toast';
import { StudioProvider } from './lib/studio';
import { KpiDrawerProvider } from './lib/kpi';
import Shell from './components/Shell';
import { Loading } from './components/ui';
import Login from './pages/Login';
import PocCopilot from './copilot/Copilot';
import TabbedPage, { TAB_GROUPS } from './pages/TabbedPage';
import { FLEET_PAGES } from './fleet';
import { SUSTAIN_PAGES } from './sustain';
import { canSee, homeOf, navKeyOf } from './lib/access';
import HomePanel from './components/Assigned';
import { ExplainProvider } from './explain';

const Overview = lazy(() => import('./pages/Overview'));
const Executive = lazy(() => import('./pages/Executive'));
const NotAvailable = lazy(() => import('./pages/NotAvailable'));
const Advisory = lazy(() => import('./pages/Advisory'));
const Impact = lazy(() => import('./pages/Impact'));
const Connectivity = lazy(() => import('./pages/Connectivity'));
const Lab = lazy(() => import('./pages/Lab'));
const Field = lazy(() => import('./pages/Field'));
const Genealogy = lazy(() => import('./pages/Genealogy'));
const Quality = lazy(() => import('./pages/Quality'));
const Prediction = lazy(() => import('./pages/Prediction'));
const Energy = lazy(() => import('./pages/Energy'));
const Power = lazy(() => import('./pages/Power'));
const Dispatch = lazy(() => import('./pages/Dispatch'));
const Efficiency = lazy(() => import('./pages/Efficiency'));
const Platform = lazy(() => import('./pages/Platform'));
const Command = lazy(() => import('./pages/Command'));
const Benchmark = lazy(() => import('./pages/Benchmark'));
const Twin = lazy(() => import('./twin'));
const Utilities = lazy(() => import('./pages/Utilities'));
const Yard = lazy(() => import('./pages/Yard'));
const Security = lazy(() => import('./pages/Security'));
const Workspace = lazy(() => import('./pages/Workspace'));
const NotFound = lazy(() => import('./pages/NotFound'));

// Existing pages, unchanged. Each sidebar group (Quality, Energy, Site, Platform) serves them
// as tabs at their original paths, so every old link, tour step and S!a answer still lands.
const TAB_PAGES = {
  '/lab': <Lab />, '/genealogy': <Genealogy />, '/quality': <Quality />, '/prediction': <Prediction />,
  '/energy': <Energy />, '/power': <Power />, '/dispatch': <Dispatch />, '/efficiency': <Efficiency />,
  '/utilities': <Utilities />, '/yard': <Yard />, '/security': <Security />,
  '/connectivity': <Connectivity />, '/field': <Field />, '/workspace': <Workspace />, '/platform': <Platform />,
  ...SUSTAIN_PAGES, // Sustainability (estimated, simulated), see sustain/
  ...FLEET_PAGES, // Fleet management (simulated), see fleet/
};

// A page outside the person's menu shows a polite "not available" screen. Convenience only: the server enforces the rules that matter.
function RoleGate({ children }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  return navKeyOf(pathname) && !canSee(user, pathname) ? <NotAvailable /> : children;
}

// The server refuses every change from a view-only role; say so, whichever page the click came from.
function ViewOnlyNotice() {
  const toast = useToast();
  useEffect(() => {
    const on = (e) => toast('info', 'View only', e.detail);
    window.addEventListener('clinkeriq:viewonly', on);
    return () => window.removeEventListener('clinkeriq:viewonly', on);
  }, [toast]);
  return null;
}

function Authed() {
  const { user, loading } = useAuth();
  if (loading) return <Loading text="Signing you in…" />;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <LiveProvider key={user.id}>
      <StudioProvider>
        <ExplainProvider>
        <KpiDrawerProvider>
          <PocCopilot>
          <Shell>
            <ViewOnlyNotice />
            <Suspense fallback={<Loading text="Opening page…" />}>
              <HomePanel />
              <RoleGate>
              <Routes>
                <Route path="/" element={<Overview />} />
                <Route path="/executive" element={<Executive />} />
                <Route path="/advisory" element={<Advisory />} />
                <Route path="/impact" element={<Impact />} />
                <Route path="/command" element={<Command />} />
                <Route path="/benchmark" element={<Benchmark />} />
                <Route path="/twin" element={<Twin />} />
                {TAB_GROUPS.map((g) => (
                  <Route key={g.key} element={<TabbedPage group={g.key} />}>
                    {g.tabs.flatMap((t) => (t.routes || [t.to]).map((r) => <Route key={r} path={r} element={TAB_PAGES[t.to]} />))}
                  </Route>
                ))}
                <Route path="*" element={<NotFound />} />
              </Routes>
              </RoleGate>
            </Suspense>
          </Shell>
          </PocCopilot>
        </KpiDrawerProvider>
        </ExplainProvider>
      </StudioProvider>
    </LiveProvider>
  );
}

function LoginRoute() {
  const { user, loading } = useAuth();
  if (loading) return <Loading text="Checking your session…" />;
  return user ? <Navigate to={homeOf(user)} replace /> : <Login />;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginRoute />} />
            <Route path="/*" element={<Authed />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
