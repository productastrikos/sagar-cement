// Sustainability: the tab group and its pages. The group is registered in pages/TabbedPage.js and the pages in App.js;
// everything else lives in this folder. All figures are simulated and every estimate says so.
import React, { lazy } from 'react';

export const SUSTAIN_GROUP = {
  key: 'sustainability',
  label: 'Sustainability',
  tabs: [
    { to: '/sustainability', label: 'Emissions and fuel', exact: true },
    { to: '/sustainability/waste', label: 'Waste management' },
    { to: '/sustainability/quality', label: 'Quality output' },
    { to: '/sustainability/ideas', label: 'Process-control ideas' },
  ],
};

const Emissions = lazy(() => import('./Emissions'));
const Waste = lazy(() => import('./Waste'));
const QualityOutput = lazy(() => import('./QualityOutput'));
const Ideas = lazy(() => import('./Ideas'));

export const SUSTAIN_PAGES = {
  '/sustainability': <Emissions />,
  '/sustainability/waste': <Waste />,
  '/sustainability/quality': <QualityOutput />,
  '/sustainability/ideas': <Ideas />,
};
