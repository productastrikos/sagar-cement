// The digital twin page. App.js imports it from './twin'; everything the page needs lives in this folder.
import React, { useLayoutEffect, useState } from 'react';
import { useNavigationType, useSearchParams } from 'react-router-dom';
import Twin from './Twin';

/**
 * The twin opens on Gudipadu. The side menu carries the plant filter of the dashboard before it (…/twin?plant=MTP),
 * and that is not a choice of site for the twin, so a link that names a plant and nothing else drops it.
 * A link to a place (zone, machine, lot, mode), a reload, Back and the site picker in the page header keep their plant.
 */
export default function TwinPage() {
  const type = useNavigationType(); const [sp, setSp] = useSearchParams();
  const [carried, setCarried] = useState(() => type === 'PUSH' && sp.has('plant') && [...sp.keys()].every((k) => ['plant', 'director'].includes(k)));
  useLayoutEffect(() => {
    if (!carried) return;
    setSp((p) => { const n = new URLSearchParams(p); n.delete('plant'); return n; }, { replace: true }); setCarried(false);
  }, [carried, setSp]);
  return carried ? null : <Twin />;
}
