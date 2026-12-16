// My workspace — self-service dashboards in the Astrikos-platform style: pick
// any KPI from the catalogue as a card or a trend, size and order widgets,
// keep several dashboards. Saved in this browser (localStorage) for the POC.
// "Connect a source" walks the platform's connection flow; in the POC it is
// simulated and says so.
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Copy, Download, Pencil, Plug, Plus, Search, Trash2, X } from 'lucide-react';
import { get, post } from '../lib/api';
import { usePoll } from '../lib/live';
import { useStudio } from '../lib/studio';
import { useToast } from '../lib/toast';
import { useTokens } from '../lib/tokens';
import { PLANT_NAME } from '../lib/format';
import { kpisSection, tableSection } from '../lib/doc';
import { KpiCard } from '../components/Kpi';
import { KpiIcon } from '../lib/icons';
import { TrendChart, fmtNum } from '../components/charts';
import { Callout, Modal, PageHeader, Panel, PlantSelect, Segmented, StatusChip } from '../components/ui';
import { SimNote } from '../components/factory';

const KEY = 'ciq-workspace:v1';
const uid = () => Math.random().toString(36).slice(2, 9);
const SEED = () => ({
  active: 'd1',
  dashboards: [
    { id: 'd1', name: 'My plant at a glance', plant: 'MTP', widgets: [
      { id: uid(), type: 'kpi', kpi: 'o.output', w: 3 }, { id: uid(), type: 'kpi', kpi: 'q.bis28', w: 3 }, { id: uid(), type: 'kpi', kpi: 'e.sec', w: 3 }, { id: uid(), type: 'kpi', kpi: 'b.labTemp', w: 3 },
      { id: uid(), type: 'trend', kpi: 'y.tat', w: 6 }, { id: uid(), type: 'trend', kpi: 'u.airP', w: 6 },
      { id: uid(), type: 'kpi', kpi: 'x.camOnline', w: 4 }, { id: uid(), type: 'kpi', kpi: 's.hydrantP', w: 4 }, { id: uid(), type: 'kpi', kpi: 'u.stackPm', w: 4 },
    ] },
  ],
});
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && v.dashboards?.length ? v : SEED(); } catch { return SEED(); } };
const WIDTHS = [{ value: 3, label: 'S' }, { value: 4, label: 'M' }, { value: 6, label: 'L' }, { value: 12, label: 'Full' }];

function TrendWidget({ kpi, label, plant, t }) {
  const { data } = usePoll(`/kpi/${kpi}`, { tf: '24H', plant }, 15000);
  if (!data) return <div className="app-skeleton" style={{ height: 180, borderRadius: 10 }} />;
  return <>
    <div className="row between"><span className="ent-big">{data.hero.display}<small>{data.unit ? ` ${data.unit}` : ''}</small></span><span className={`kpi-rag-dot rag-${data.hero.rag}`} /></div>
    <TrendChart s={data.series} showF showC={false} fmt={fmtNum(data.dp ?? 1)} label={label} yLabel={`${label}${data.model?.unit ? ` (${data.model.unit})` : ''}`} t={t} height={170} />
  </>;
}

function AddWidget({ catalog, onAdd, onClose, existing }) {
  const [q, setQ] = useState('');
  const [type, setType] = useState('kpi');
  const groups = useMemo(() => {
    const out = {};
    catalog.kpis.filter((k) => !q || k.label.toLowerCase().includes(q.toLowerCase()) || k.group.toLowerCase().includes(q.toLowerCase())).forEach((k) => { (out[k.group] = out[k.group] || []).push(k); });
    return Object.entries(out);
  }, [catalog, q]);
  return (
    <Modal title="Add a widget" onClose={onClose} size="lg" footer={<button type="button" className="app-ghost-btn btn-md" onClick={onClose}>Done</button>}>
      <div className="section-gap">
        <div className="row wrap gap-12">
          <label className="fb-field grow"><span className="app-label">Search {catalog.kpis.length} KPIs</span>
            <span className="row" style={{ position: 'relative' }}><Search size={13} className="faint" style={{ position: 'absolute', left: 10 }} /><input className="app-input" style={{ paddingLeft: 30 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Try ‘air’, ‘truck’ or ‘free lime’" autoFocus /></span></label>
          <label className="fb-field"><span className="app-label">Show as</span><Segmented label="Widget type" options={[{ value: 'kpi', label: 'KPI card' }, { value: 'trend', label: 'Trend chart' }]} value={type} onChange={setType} /></label>
        </div>
        <div className="palette">
          {groups.map(([g, items]) => (
            <div key={g} className="palette-group"><h4>{g}</h4>
              <div className="palette-items">
                {items.map((k) => {
                  const on = existing.some((w) => w.kpi === k.id && w.type === type);
                  return <button key={k.id} type="button" className={`palette-item ${on ? 'is-on' : ''}`} onClick={() => onAdd({ id: uid(), type, kpi: k.id, w: type === 'trend' ? 6 : 3 })}>
                    <KpiIcon name={k.icon} size={14} /><span className="grow">{k.label}{k.unit ? <span className="faint"> · {k.unit}</span> : ''}</span>{on ? <Check size={13} /> : <Plus size={13} className="faint" />}
                  </button>;
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}

function ConnectWizard({ catalog, onClose }) {
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [src, setSrc] = useState(null);
  const [name, setName] = useState('');
  const s = catalog.sources.find((x) => x.key === src);
  const points = s ? Array.from({ length: 6 }, (_, i) => ({ tag: `${s.key.toUpperCase()}_${String(101 + i * 7)}`, map: ['Room temperature', 'Header pressure', 'Run status', 'Energy kWh', 'Tank level', 'Alarm'][i] })) : [];
  const finish = async () => {
    try { await post('/workspace/connect', { source: src, name: name || s.name }); toast('success', 'Source added (simulated)', `${name || s.name} — logged to the audit trail. No live connection was made in the POC.`); onClose(); }
    catch (e) { toast('danger', 'Could not add the source', e.message); }
  };
  return (
    <Modal title="Connect a data source" onClose={onClose} size="lg" footer={<>
      {step > 0 && <button type="button" className="app-ghost-btn btn-md" onClick={() => setStep(step - 1)}><ArrowLeft size={13} /> Back</button>}
      {step < 2 ? <button type="button" className="app-primary-btn btn-md" disabled={!src} onClick={() => setStep(step + 1)}>Next <ArrowRight size={13} /></button>
        : <button type="button" className="app-primary-btn btn-md" onClick={finish}><Check size={13} /> Add source</button>}
    </>}>
      <div className="wizard-steps" aria-hidden="true">{[0, 1, 2].map((i) => <div key={i} className={`wizard-step ${i <= step ? 'is-done' : ''}`} />)}</div>
      <Callout tone="advisory" title="Simulated in this proof of concept">On the Astrikos platform this flow connects through the S!aP edge gateway, read-only at the OT boundary. Here it walks the same steps without opening any connection.</Callout>
      {step === 0 && <div className="src-grid mt-12">{catalog.sources.map((x) => (
        <button key={x.key} type="button" className={`src-card ${src === x.key ? 'is-on' : ''}`} onClick={() => setSrc(x.key)}><b>{x.name}</b><span>{x.protocol}</span><span>{x.example}</span></button>
      ))}</div>}
      {step === 1 && s && <div className="section-gap mt-12">
        <label className="fb-field"><span className="app-label">Connection name</span><input className="app-input" value={name} onChange={(e) => setName(e.target.value)} placeholder={`${s.name} · ${PLANT_NAME.MTP}`} /></label>
        <div className="faint small">Discovered points (sample) and the model attribute each maps to:</div>
        <table className="app-table compact"><thead><tr><th>Point</th><th>Maps to</th></tr></thead><tbody>{points.map((p) => <tr key={p.tag}><td className="mono">{p.tag}</td><td>{p.map}</td></tr>)}</tbody></table>
      </div>}
      {step === 2 && s && <div className="section-gap mt-12">
        <div className="row"><Plug size={16} /><b>{name || s.name}</b><StatusChip tone="ai">{s.protocol}</StatusChip></div>
        <p className="muted small" style={{ margin: 0 }}>Read-only, buffered at the edge, validated before it reaches the historian. Its points appear in the widget catalogue once the platform confirms the mapping.</p>
      </div>}
    </Modal>
  );
}

export default function Workspace() {
  const t = useTokens();
  const toast = useToast();
  const studio = useStudio();
  const [ws, setWs] = useState(load);
  const [edit, setEdit] = useState(false);
  const [adding, setAdding] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [catalog, setCatalog] = useState(null);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(ws)); } catch {} }, [ws]);
  useEffect(() => { get('/workspace/catalog').then(setCatalog).catch(() => {}); }, []);
  const dash = ws.dashboards.find((d) => d.id === ws.active) || ws.dashboards[0];
  const update = (fn) => setWs((w) => ({ ...w, dashboards: w.dashboards.map((d) => (d.id === dash.id ? fn(d) : d)) }));
  const kpiIds = dash.widgets.filter((w) => w.type === 'kpi').map((w) => w.kpi).join(',');
  const { data: cardsData } = usePoll('/kpis', { ids: kpiIds, plant: dash.plant }, 5000);
  const cardOf = (id) => cardsData?.cards.find((c) => c.id === id);
  const label = (id) => catalog?.kpis.find((k) => k.id === id)?.label || id;

  const newDash = () => { const id = uid(); setWs((w) => ({ active: id, dashboards: [...w.dashboards, { id, name: `Dashboard ${w.dashboards.length + 1}`, plant: dash.plant, widgets: [] }] })); setEdit(true); };
  const dupDash = () => { const id = uid(); setWs((w) => ({ active: id, dashboards: [...w.dashboards, { ...dash, id, name: `${dash.name} (copy)`, widgets: dash.widgets.map((x) => ({ ...x, id: uid() })) }] })); };
  const delDash = () => { if (ws.dashboards.length === 1) { toast('info', 'Keep at least one dashboard'); return; } setWs((w) => { const rest = w.dashboards.filter((d) => d.id !== dash.id); return { active: rest[0].id, dashboards: rest }; }); };
  const move = (i, dir) => update((d) => { const ws2 = [...d.widgets]; const j = i + dir; if (j < 0 || j >= ws2.length) return d; [ws2[i], ws2[j]] = [ws2[j], ws2[i]]; return { ...d, widgets: ws2 }; });
  const download = () => studio.open({
    title: dash.name, subtitle: `My workspace · ${PLANT_NAME[dash.plant] || 'All plants'}`, filters: [{ k: 'Plant', v: PLANT_NAME[dash.plant] || 'All plants' }],
    sections: [kpisSection((cardsData?.cards || []), 'KPI cards'), tableSection('widgets', 'Widgets on this dashboard', ['Widget', 'Type', 'Width'], dash.widgets.map((w) => [label(w.kpi), w.type === 'trend' ? 'Trend (24 h)' : 'KPI card', WIDTHS.find((x) => x.value === w.w)?.label || w.w]))],
  });

  return (
    <div className="page">
      <PageHeader title="My workspace" subtitle="Build your own dashboards from any KPI in the platform — cards or trends, your layout, your plant"
        actions={<>
          <button type="button" className="app-control-btn btn-md" onClick={() => setConnecting(true)} disabled={!catalog}><Plug size={14} /> Connect a source</button>
          <button type="button" className="app-control-btn btn-md" onClick={download}><Download size={14} /> Download</button>
        </>} />
      <section className="astk-panel filter-bar is-compact">
        <label className="fb-field"><span className="app-label">Dashboard</span>
          <select className="app-select" value={dash.id} onChange={(e) => setWs((w) => ({ ...w, active: e.target.value }))}>{ws.dashboards.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <PlantSelect value={dash.plant} onChange={(v) => update((d) => ({ ...d, plant: v }))} />
        {edit && <label className="fb-field"><span className="app-label">Name</span><input className="app-input" value={dash.name} onChange={(e) => update((d) => ({ ...d, name: e.target.value }))} /></label>}
        <div className="row wrap" style={{ marginLeft: 'auto', alignSelf: 'flex-end' }}>
          <button type="button" className="app-ghost-btn btn-md" onClick={newDash}><Plus size={13} /> New</button>
          <button type="button" className="app-ghost-btn btn-md" onClick={dupDash}><Copy size={13} /> Duplicate</button>
          {edit && <button type="button" className="app-ghost-btn btn-md" onClick={delDash}><Trash2 size={13} /> Delete</button>}
          <button type="button" className="app-control-btn btn-md" onClick={() => setAdding(true)} disabled={!catalog}><Plus size={14} /> Add widget</button>
          <button type="button" className={edit ? 'app-primary-btn btn-md' : 'app-control-btn btn-md'} onClick={() => setEdit((v) => !v)} aria-pressed={edit}>{edit ? <><Check size={14} /> Done</> : <><Pencil size={14} /> Edit layout</>}</button>
        </div>
      </section>

      {dash.widgets.length === 0 ? (
        <Panel title="An empty dashboard">
          <p className="muted" style={{ marginTop: 0 }}>Add KPI cards or trend charts from the catalogue — production, quality, energy, buildings, utilities, yard, security and more.</p>
          <button type="button" className="app-primary-btn btn-md" onClick={() => setAdding(true)} disabled={!catalog}><Plus size={14} /> Add your first widget</button>
        </Panel>
      ) : (
        <div className="ws-grid">
          {dash.widgets.map((w, i) => {
            const c = cardOf(w.kpi);
            return (
              <div key={w.id} className={`ws-widget ${edit ? 'is-editing' : w.type === 'kpi' ? 'is-bare' : ''}`} style={{ gridColumn: `span ${w.w}` }}>
                {(edit || w.type === 'trend') && (
                  <div className="ws-widget-head">
                    <span className="ws-widget-title">{label(w.kpi)}{w.type === 'trend' ? <span className="faint"> · 24 h</span> : ''}</span>
                    {edit && <>
                      <Segmented size="sm" label="Width" options={WIDTHS} value={w.w} onChange={(v) => update((d) => ({ ...d, widgets: d.widgets.map((x) => (x.id === w.id ? { ...x, w: v } : x)) }))} />
                      <button type="button" className="icon-btn sm" aria-label="Move earlier" onClick={() => move(i, -1)} disabled={i === 0}><ArrowLeft size={13} /></button>
                      <button type="button" className="icon-btn sm" aria-label="Move later" onClick={() => move(i, 1)} disabled={i === dash.widgets.length - 1}><ArrowRight size={13} /></button>
                      <button type="button" className="icon-btn sm" aria-label="Remove widget" onClick={() => update((d) => ({ ...d, widgets: d.widgets.filter((x) => x.id !== w.id) }))}><X size={13} /></button>
                    </>}
                  </div>
                )}
                {w.type === 'trend' ? <TrendWidget kpi={w.kpi} label={label(w.kpi)} plant={dash.plant} t={t} />
                  : c ? <KpiCard c={c} /> : cardsData ? <div className="faint small">Not available for {PLANT_NAME[dash.plant] || 'this selection'} (kiln-only KPI).</div> : <div className="app-skeleton" style={{ height: 100, borderRadius: 12 }} />}
              </div>
            );
          })}
        </div>
      )}
      <SimNote text="Dashboards are saved in this browser. On the Astrikos platform they are saved to your profile and can be shared with your team." />
      {adding && catalog && <AddWidget catalog={catalog} existing={dash.widgets} onClose={() => setAdding(false)} onAdd={(wd) => { update((d) => ({ ...d, widgets: [...d.widgets, wd] })); toast('success', 'Widget added', label(wd.kpi)); }} />}
      {connecting && catalog && <ConnectWizard catalog={catalog} onClose={() => setConnecting(false)} />}
    </div>
  );
}
