// Platform & architecture — corporate demo: S!aP layers, the OT/DMZ/cloud
// architecture, connectors, models, guardrails, requirement coverage and
// plant-template cloning (domestic and offshore projects).
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Copy, Download, ShieldCheck } from 'lucide-react';
import { usePoll } from '../lib/live';
import { useStudio } from '../lib/studio';
import { useToast } from '../lib/toast';
import { post } from '../lib/api';
import { fmtDateTime } from '../lib/format';
import { tableSection, textSection } from '../lib/doc';
import { PageHeader, Panel, PageState, StatusChip, DownloadIcon, Modal, Callout } from '../components/ui';

const ARCH = [
  { tag: 'Users', cls: '', items: ['CCR operators', 'Quality & lab', 'Energy & power automation', 'Plant heads', 'Group management', 'SAP S/4HANA (read)'] },
  { tag: 'S!aP core', cls: '', items: ['Connect', 'Collect', 'Historize', 'Analyze', 'Visualize', 'Advise'] },
  { tag: 'Industrial DMZ', cls: 'is-dmz', items: ['Read-only, outbound only', 'TLS · OPC UA 4840 / MQTT', 'IEC 62443 zones & conduits', 'RBAC + audit trail'] },
  { tag: 'Plant edge gateway', cls: '', items: ['Store-and-forward (disk)', 'Validation & dead-letter queue', 'Local OPC DA → UA wrapper', 'Serial-to-Ethernet adapters', 'File watchers', 'NTP < 1 s skew'] },
  { tag: 'Plant OT (unchanged)', cls: 'is-ot', items: ['Lab instruments (7 classes)', 'DCS / PLC', 'QCX / RoboLab · BlendExpert', 'Gas analysers & weighfeeders', 'IEC 61850 meters & relays', 'Shell scanner & cameras'] },
];

const DRIFT_TONE = { Stable: 'success', Watch: 'warning', Drifting: 'danger' };
// Positioning only: design intent versus the usual shape of a horizontal platform. No product is named; no pricing or measured claims.
const POSITIONING = [
  { what: 'Cement-specific ready-made models', siap: 'Ships with models adapted to cement — free-lime soft sensor, 28-day strength forecaster, XRF drift detector, maximum-demand predictor (see Trust & governance above).', general: 'Horizontal by design: provides the tooling to build models; the cement logic is built per project.' },
  { what: 'Time to first value', siap: 'A plant template pre-configures connectors, KPIs and screens; the onboarding plan is a four-week outline that starts with an instrument protocol audit.', general: 'Depends on how much is built for each use case before the first result.' },
  { what: 'Sits above DCS / QCX / LIMS', siap: 'Read-only above the existing DCS, QCX / RoboLab and SAP; nothing is replaced.', general: 'Generally integrates with plant systems through connectors; the cement-specific mapping is configured per project.' },
  { what: 'Operator-facing copilot', siap: 'S!a answers in plain language or by voice from live plant data and walks through the screens.', general: 'Varies by platform; usually configured per deployment.' },
  { what: 'Recommend, then approve', siap: 'Every advisory shows its evidence and engine and waits for a person; nothing writes back to the DCS.', general: 'A design choice made per deployment rather than a given.' },
  { what: 'Data stays in the customer’s environment', siap: 'On-premise edge per plant, hybrid, or fully on-premise (deployment options above).', general: 'Depends on the deployment model chosen.' },
];

export default function Platform() {
  const navigate = useNavigate();
  const studio = useStudio();
  const toast = useToast();
  const { data, error, reload } = usePoll('/platform', null, 0);
  const trust = usePoll('/platform/trust', null, 15000);
  const [template, setTemplate] = useState('integrated');
  const [name, setName] = useState('New EPC site');
  const [clone, setClone] = useState(null);

  const doClone = async () => {
    try { const r = await post('/platform/template', { template, name }); setClone(r); toast('success', 'Template cloned', `${r.connectors.length} connectors and ${r.kpis.length} KPIs pre-configured for ${r.name}.`); }
    catch (e) { toast('danger', 'Could not clone template', e.message); }
  };
  const download = () => studio.open({
    title: 'Platform & architecture', subtitle: 'How S!aP ClinkerIQ meets the requirements from the 6 November meeting',
    sections: [
      tableSection('coverage', 'Requirement coverage', ['Meeting point', 'Where in the POC', 'How'], data.coverage.map((c) => [c.point, c.screens.join(', '), c.how])),
      tableSection('layers', 'S!aP layers', ['Layer', 'What it does'], data.layers.map((l) => [l.name, l.text])),
      tableSection('models', 'Models in this POC', ['Model', 'Kind', 'Use'], data.models.map((m) => [m.name, m.kind, m.use])),
      tableSection('families', 'Connector protocol families in this POC', ['Family', { h: 'Connectors', num: true }], data.families.map((f) => [f.family, f.count])),
      textSection('guardrails', 'Guardrails', data.guardrails.join('\n')),
      ...(trust.data ? [
        tableSection('trust', 'Trust & governance — models (simulated)', ['Model', 'Type', 'Version', 'Last retrain / review', 'Accuracy / skill (simulated)', 'Drift', 'Approval'],
          trust.data.models.map((m) => [m.name, m.type, m.version, m.lastRetrain, m.metric, m.drift, m.approval])),
        tableSection('decisions', 'Last advisory decisions', ['Who', 'What', 'When', 'Target'], trust.data.decisions.map((d) => [d.who, d.what, fmtDateTime(d.at), d.target])),
        textSection('trust-note', 'Trust & governance', `${trust.data.statement} ${trust.data.note}`),
      ] : []),
      tableSection('positioning', 'How S!aP positions (positioning, not a benchmark)', ['Capability', 'S!aP ClinkerIQ', 'General industrial data platform (typical positioning)'], POSITIONING.map((p) => [p.what, p.siap, p.general])),
    ],
  });

  return (
    <div className="page">
      <PageHeader title="Platform & architecture" subtitle="How S!aP sits above the existing DCS, QCX/RoboLab and SAP — and how each meeting requirement is met"
        actions={data && <button type="button" className="app-control-btn btn-md" onClick={download}><Download size={14} /> Download page</button>} />
      <PageState data={data} error={error} reload={reload}>
        {data && <>
          <Panel flush title="Requirement coverage" eyebrow="From the 6 November 2026 discovery meeting"
            actions={<DownloadIcon label="Download requirement coverage" onClick={() => studio.open({ title: 'Requirement coverage', sections: [tableSection('coverage', 'Coverage', ['Meeting point', 'Screens', 'How'], data.coverage.map((c) => [c.point, c.screens.join(', '), c.how]))] })} />}>
            <div className="table-wrap">
              <table className="app-table">
                <thead><tr><th>Meeting point</th><th>Where in the POC</th><th>How</th><th>Status</th></tr></thead>
                <tbody>{data.coverage.map((c) => (
                  <tr key={c.point} className="is-clickable" tabIndex={0} onClick={() => navigate(c.route)} onKeyDown={(e) => e.key === 'Enter' && navigate(c.route)}>
                    <td><b>{c.point}</b></td><td>{c.screens.join(' · ')}</td><td className="muted">{c.how}</td>
                    <td><StatusChip tone="success"><CheckCircle2 size={10} /> Live in POC</StatusChip></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </Panel>
          <Panel title="S!aP — six layers" eyebrow="Connect → Collect → Historize → Analyze → Visualize → Advise">
            <div className="pipe">
              {data.layers.map((l, i) => <div key={l.key} className="pipe-step"><div className="n">{i + 1} · {l.name}</div><div className="d">{l.text}</div></div>)}
            </div>
          </Panel>
          <div className="split-wide">
            <Panel title="Architecture" eyebrow="Purdue / IEC 62443 segmented · read-only at the OT boundary">
              <div className="arch">
                {ARCH.map((r) => (
                  <div key={r.tag} className={`arch-row ${r.cls}`}>
                    <div className="arch-tag">{r.tag}</div>
                    <div className="arch-items">{r.items.map((it) => <span key={it} className="arch-chip">{it}</span>)}</div>
                  </div>
                ))}
              </div>
            </Panel>
            <div className="stack">
              <Panel title="Guardrails" eyebrow="What S!aP will not do">
                <ul className="check-list">{data.guardrails.map((g) => <li key={g} className="pass"><ShieldCheck size={15} className="tone-success" /><span>{g}</span></li>)}</ul>
              </Panel>
              <Panel title="Deployment" eyebrow="Same product, three footprints">
                <div className="row wrap">{data.deployment.map((d) => <StatusChip key={d} tone="accent">{d}</StatusChip>)}</div>
                <p className="faint small mt-8">ISO/IEC 27001 and ISO/IEC 21823-1 (IoT interoperability) certified.</p>
              </Panel>
            </div>
          </div>
          <div className="grid-2">
            <Panel flush title="Connectors in this POC" eyebrow={`${data.connectorsInPoc} configured across six plants · drawn from the S!aP library of 300+`}>
              <div className="table-wrap">
                <table className="app-table compact">
                  <thead><tr><th>Protocol family</th><th className="numeric">Connectors</th></tr></thead>
                  <tbody>{data.families.map((f) => <tr key={f.family}><td>{f.family}</td><td className="numeric">{f.count}</td></tr>)}</tbody>
                </table>
              </div>
            </Panel>
            <Panel flush title="Models in this POC" eyebrow="Adapted to cement · the S!aP library has 25 pre-built models">
              <div className="table-wrap">
                <table className="app-table compact">
                  <thead><tr><th>Model</th><th>Use</th></tr></thead>
                  <tbody>{data.models.map((m) => (
                    <tr key={m.name} className="is-clickable" tabIndex={0} onClick={() => navigate(m.page)} onKeyDown={(e) => e.key === 'Enter' && navigate(m.page)}>
                      <td><b>{m.name}</b><div className="faint small">{m.kind}</div></td><td className="muted">{m.use}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            </Panel>
          </div>
          <Panel flush title="Trust & governance" eyebrow="The models behind every advisory and twin zone · governance data is simulated"
            actions={<DownloadIcon label="Download trust and governance" onClick={() => trust.data && studio.open({ title: 'Trust & governance', sections: [tableSection('trust', 'Models (simulated)', ['Model', 'Type', 'Version', 'Last retrain / review', 'Accuracy / skill (simulated)', 'Drift', 'Approval'], trust.data.models.map((m) => [m.name, m.type, m.version, m.lastRetrain, m.metric, m.drift, m.approval])), tableSection('decisions', 'Last advisory decisions', ['Who', 'What', 'When', 'Target'], trust.data.decisions.map((d) => [d.who, d.what, fmtDateTime(d.at), d.target])), textSection('note', 'About this data', `${trust.data.statement} ${trust.data.note}`)] })} />}>
            <div className="panel-pad">
              <Callout tone="success" title="Recommend, a person approves" style={{ marginBottom: 0 }}>Every advisory names its engine, shows its evidence and waits for a person. Nothing writes back to the DCS. {trust.data?.note}</Callout>
            </div>
            {!trust.data ? <div className="panel-pad">{trust.error ? <span className="faint small">Could not load the governance data: {trust.error}</span> : <span className="app-spinner" />}</div> : <>
              <div className="table-wrap tall">
                <table className="app-table compact">
                  <thead><tr><th>Model</th><th>Type</th><th>Version</th><th>Last retrain / review</th><th>Accuracy / skill <span className="faint">(simulated)</span></th><th>Drift</th><th>Approval</th></tr></thead>
                  <tbody>{trust.data.models.map((m) => (
                    <tr key={m.name}>
                      <td><b>{m.name}</b><div className="faint small">{m.where}</div></td><td>{m.type}</td><td className="mono">{m.version}</td>
                      <td>{m.lastRetrain}<div className="faint small">{m.retrainKind}</div></td><td className="muted">{m.metric}</td>
                      <td><StatusChip tone={DRIFT_TONE[m.drift]}>{m.drift}</StatusChip></td>
                      <td><StatusChip tone={/^Approved/.test(m.approval) ? 'success' : 'info'}>{m.approval}</StatusChip></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              <div className="sub-h" style={{ padding: '12px 18px 0' }}>Audit trail · last {trust.data.decisions.length || 10} advisory decisions</div>
              <div className="table-wrap">
                <table className="app-table compact">
                  <thead><tr><th>Who</th><th>What</th><th>Target</th><th>When</th></tr></thead>
                  <tbody>
                    {trust.data.decisions.map((d) => <tr key={d.id}><td>{d.who}<div className="faint small">{d.role}</div></td><td>{d.what}</td><td>{d.target}</td><td>{fmtDateTime(d.at)}</td></tr>)}
                    {!trust.data.decisions.length && <tr><td colSpan={4}><div className="app-empty"><div className="app-empty-title">No decisions yet</div><div className="app-empty-text">Apply or dismiss an advisory and it is logged here, with who and when.</div></div></td></tr>}
                  </tbody>
                </table>
              </div>
            </>}
          </Panel>
          <Panel flush title="How S!aP positions" eyebrow="Positioning, not a benchmark · no competitor product is named or measured"
            actions={<StatusChip tone="neutral">Positioning</StatusChip>}>
            <div className="table-wrap">
              <table className="app-table">
                <thead><tr><th>Capability</th><th>S!aP ClinkerIQ</th><th>General industrial data platform <span className="faint">(typical positioning)</span></th></tr></thead>
                <tbody>{POSITIONING.map((p) => <tr key={p.what}><td><b>{p.what}</b></td><td>{p.siap}</td><td className="muted">{p.general}</td></tr>)}</tbody>
              </table>
            </div>
            <p className="faint small" style={{ padding: '8px 18px 14px', margin: 0 }}>This table describes design intent and typical positioning. It is not a feature or performance comparison, and it makes no pricing claims.</p>
          </Panel>
          <Panel title="Clone a plant template" eyebrow="For new domestic or offshore turnkey projects — one configured plant becomes the starting point for the next">
            <div className="row wrap gap-12">
              <label className="app-field" style={{ minWidth: 220 }}><span className="app-label">Template</span>
                <select className="app-select" value={template} onChange={(e) => setTemplate(e.target.value)}>{data.templates.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</select></label>
              <label className="app-field" style={{ minWidth: 260 }}><span className="app-label">New site name</span>
                <input className="app-input" value={name} onChange={(e) => setName(e.target.value)} /></label>
              <button type="button" className="app-primary-btn btn-md" style={{ alignSelf: 'flex-end' }} onClick={doClone} disabled={!name.trim()}><Copy size={14} /> Clone template</button>
            </div>
            <p className="faint small mt-8">{data.templates.find((x) => x.key === template)?.text}</p>
            <Callout tone="info" title="Honest scope" style={{ marginTop: 8, marginBottom: 0 }}>A template pre-configures connectors, KPIs and screens. Each real site still starts with a week-1 instrument protocol audit on site.</Callout>
          </Panel>
        </>}
      </PageState>
      {clone && (
        <Modal title={`Template ready · ${clone.name}`} size="lg" onClose={() => setClone(null)}
          footer={<><button type="button" className="app-control-btn btn-md" onClick={() => setClone(null)}>Close</button>
            <button type="button" className="app-primary-btn btn-md" onClick={() => { setClone(null); navigate('/connectivity'); }}>Open connectivity <ArrowRight size={13} /></button></>}>
          <p className="muted">{clone.connectors.length} connectors, {clone.kpis.length} KPIs and {clone.screens} screens pre-configured from the {clone.template === 'grinding' ? 'grinding unit' : 'integrated plant'} template.</p>
          <div className="sub-h">Onboarding plan</div>
          <div className="wo-steps">{clone.steps.map((s, i) => <span key={s} className={i === 0 ? 'now' : ''}>{s}</span>)}</div>
          <div className="sub-h">Connectors</div>
          <div className="table-wrap" style={{ maxHeight: 260 }}>
            <table className="app-table compact"><thead><tr><th>ID</th><th>Connector</th><th>Protocol</th><th>Path</th></tr></thead>
              <tbody>{clone.connectors.map((c) => <tr key={c.id}><td className="mono">{c.id}</td><td>{c.name}</td><td>{c.protocol}</td><td>{c.adapter}</td></tr>)}</tbody></table>
          </div>
        </Modal>
      )}
    </div>
  );
}
