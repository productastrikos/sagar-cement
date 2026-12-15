// Digital twin — the plant as one live model. A procedural 3D scene (lazy
// loaded, orbit with mouse or touch) or a 2D plan, coloured by an overlay:
// health, process, quality, energy, utilities or security. Selecting a zone
// shows its live KPIs and open advisories and links to the page that owns it.
import React, { Suspense, lazy, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Box, Download, Map as MapIcon } from 'lucide-react';
import { usePoll } from '../lib/live';
import { useStudio } from '../lib/studio';
import { useTokens } from '../lib/tokens';
import { tableSection, textSection } from '../lib/doc';
import { PageAdvisoryStrip } from '../components/Advisory';
import TwinPlan from '../components/TwinPlan';
import { PageHeader, Panel, PageState, Segmented, StatusChip, SEV_TONE, usePlantParam } from '../components/ui';
import { PlantBar, SimNote } from '../components/factory';
import { AssetAI } from '../components/Assets';

const Twin3D = lazy(() => import('../components/Twin3D'));

const webgl = (() => {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch { return false; }
})();
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function Twin() {
  const t = useTokens();
  const navigate = useNavigate();
  const studio = useStudio();
  const [plant, setPlant, sp, setSp] = usePlantParam('MTP');
  const [overlay, setOverlay] = useState('health');
  const [view, setView] = useState(webgl ? '3d' : 'plan');
  const zone = sp.get('zone') || null;
  const setZone = (id) => { const n = new URLSearchParams(sp); if (id) n.set('zone', id); else n.delete('zone'); setSp(n, { replace: true }); };
  const { data, error, reload } = usePoll('/twin', { plant });
  const motion = useMemo(() => !reduceMotion(), []);
  const sel = data?.zones.find((z) => z.id === zone);
  const counts = data ? data.zones.reduce((a, z) => { const r = z.overlays?.[overlay]?.rag; if (r) a[r] = (a[r] || 0) + 1; return a; }, {}) : {};
  const download = () => studio.open({
    title: 'Digital twin', subtitle: `${data.plantName} · zone status by overlay`, filters: [{ k: 'Plant', v: data.plantName }, { k: 'Overlay', v: overlay }],
    sections: [
      tableSection('zones', 'Zones', ['Zone', ...data.overlays.map((o) => o.label), 'Open advisories'], data.zones.map((z) => [z.name, ...data.overlays.map((o) => z.overlays[o.key]?.rag || '—'), z.advisories.length])),
      textSection('note', 'About this model', `${data.note} The 3D view is procedural (simple shapes laid out from the site model), not a CAD or laser-scan model.`),
    ],
  });
  return (
    <div className="page">
      <PageHeader title="Digital twin" subtitle="The plant as one live model — every zone coloured by its live KPIs, with open advisories pinned where they happen"
        actions={data && <button type="button" className="app-control-btn btn-md" onClick={download}><Download size={14} /> Download page</button>} />
      <PageAdvisoryStrip pageId="twin" match={(a) => a.plant === plant} />
      <PlantBar plant={plant} setPlant={(v) => { setZone(null); setPlant(v); }}>
        <label className="fb-field fb-wide"><span className="app-label">Overlay</span>
          <Segmented label="Overlay" options={(data?.overlays || [{ key: 'health', label: 'Health' }]).map((o) => ({ value: o.key, label: o.label }))} value={overlay} onChange={setOverlay} /></label>
        <label className="fb-field"><span className="app-label">View</span>
          <Segmented label="View" options={[{ value: '3d', label: '3D', disabled: !webgl }, { value: 'plan', label: 'Plan' }]} value={view} onChange={setView} /></label>
      </PlantBar>
      <PageState data={data} error={error} reload={reload}>
        {data && (
          <div className="twin-split">
            <section className="astk-panel is-flush">
              <div className="twin-wrap">
                {view === '3d' ? (
                  <Suspense fallback={<div className="app-skeleton" style={{ height: '100%' }} />}>
                    <Twin3D zones={data.zones} overlay={overlay} selected={zone} onSelect={setZone} tokens={t} motion={motion} />
                  </Suspense>
                ) : <TwinPlan zones={data.zones} overlay={overlay} selected={zone} onSelect={setZone} />}
                <div className="twin-float tl twin-legend">
                  <span className="lg-row"><b>{data.plantName}</b>&nbsp;· {data.overlays.find((o) => o.key === overlay)?.label}</span>
                  <span className="lg-row"><i style={{ background: t['app-success'] }} /> Normal · {counts.normal || 0}</span>
                  <span className="lg-row"><i style={{ background: t['app-warning'] }} /> Warning · {counts.warning || 0}</span>
                  <span className="lg-row"><i style={{ background: t['app-danger'] }} /> Critical · {counts.critical || 0}</span>
                  <span className="lg-row"><i style={{ background: t['app-text-faint'] }} /> No data for this overlay</span>
                  <span className="lg-row"><i style={{ background: t['app-advisory'], borderRadius: 999 }} /> Open advisory</span>
                </div>
                <div className="twin-float tr"><StatusChip tone="neutral">{view === '3d' ? <><Box size={11} /> Drag to orbit · scroll to zoom</> : <><MapIcon size={11} /> Plan view</>}</StatusChip></div>
              </div>
            </section>
            <div className="section-gap">
              {sel ? (
                <Panel eyebrow="Selected zone" title={sel.name} actions={<button type="button" className="app-ghost-btn btn-sm" onClick={() => setZone(null)}>Clear</button>}>
                  <div className="section-gap">
                    {data.overlays.filter((o) => o.key !== 'health' && sel.overlays[o.key]).map((o) => (
                      <div key={o.key}>
                        <div className="adv-why">{o.label}</div>
                        {sel.overlays[o.key].kpis.map((k) => (
                          <div key={k.id} className="domain-kpi"><span className="dk-label">{k.label}</span><span className={`dk-value rag-text-${k.rag}`}>{k.value}<small>{k.unit ? ` ${k.unit}` : ''}</small></span></div>
                        ))}
                      </div>
                    ))}
                    <AssetAI assets={sel.assets} />
                    {sel.advisories.length > 0 && <div><div className="adv-why">Open advisories</div>{sel.advisories.map((a) => <div key={a.id} className="row" style={{ marginTop: 4 }}><StatusChip tone={SEV_TONE[a.severity]}>{a.severity}</StatusChip><span className="small">{a.title}</span></div>)}</div>}
                    <button type="button" className="app-primary-btn btn-md" onClick={() => navigate(`${sel.route}?plant=${plant}`)}>Open {sel.name.split(' (')[0].toLowerCase()} page <ArrowRight size={13} /></button>
                  </div>
                </Panel>
              ) : null}
              <Panel eyebrow={`${data.zones.length} zones · keyboard friendly`} title="Zones">
                <ul className="zone-list">
                  {data.zones.map((z) => {
                    const r = z.overlays?.[overlay]?.rag;
                    return (
                      <li key={z.id}><button type="button" className={`zone-btn ${zone === z.id ? 'is-on' : ''}`} onClick={() => setZone(z.id === zone ? null : z.id)} aria-pressed={zone === z.id}>
                        <span className={`kpi-rag-dot rag-${r || 'none'}`} /><span className="grow">{z.name}</span>{z.advisories.length > 0 && <StatusChip tone="ai">{z.advisories.length}</StatusChip>}
                      </button></li>
                    );
                  })}
                </ul>
              </Panel>
              <SimNote text={data.note} />
            </div>
          </div>
        )}
      </PageState>
    </div>
  );
}
