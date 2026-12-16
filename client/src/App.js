import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { LiveProvider } from './lib/live';
import { ToastProvider } from './lib/toast';
import { StudioProvider } from './lib/studio';
import { KpiDrawerProvider } from './lib/kpi';
import Shell from './components/Shell';
import { Loading } from './components/ui';
import Login from './pages/Login';
import PocCopilot from './copilot/Copilot';
import TabbedPage, { TAB_GROUPS } from './pages/TabbedPage';

const Overview = lazy(() => import('./pages/Overview'));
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
const Twin = lazy(() => import('./pages/Twin'));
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
};

function Authed() {
  const { user, loading } = useAuth();
  if (loading) return <Loading text="Signing you in…" />;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <LiveProvider>
      <StudioProvider>
        <KpiDrawerProvider>
          <PocCopilot>
          <Shell>
            <Suspense fallback={<Loading text="Opening page…" />}>
              <Routes>
                <Route path="/" element={<Overview />} />
                <Route path="/advisory" element={<Advisory />} />
                <Route path="/impact" element={<Impact />} />
                <Route path="/command" element={<Command />} />
                <Route path="/twin" element={<Twin />} />
                {TAB_GROUPS.map((g) => (
                  <Route key={g.key} element={<TabbedPage group={g.key} />}>
                    {g.tabs.flatMap((t) => (t.routes || [t.to]).map((r) => <Route key={r} path={r} element={TAB_PAGES[t.to]} />))}
                  </Route>
                ))}
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </Shell>
          </PocCopilot>
        </KpiDrawerProvider>
      </StudioProvider>
    </LiveProvider>
  );
}

function LoginRoute() {
  const { user, loading } = useAuth();
  if (loading) return <Loading text="Checking your session…" />;
  return user ? <Navigate to="/" replace /> : <Login />;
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
