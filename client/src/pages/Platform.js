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
import { PageHeader, Panel, PageState, StatusChip, SimHistoryChip, DownloadIcon, Modal, Callout } from '../components/ui';
import { SHOW_REQUIREMENTS } from '../lib/demoPath';

// Status of every block, decided from what the code does today:
//   live       works in this app now and does not depend on plant data being simulated (sign-in roles, audit trail, human approval)
//   simulated  works in this app, but is fed by simulated data (there is no connection to any real plant, DCS, lab or meter)
//   planned    not built (no code behind it)
const STATUS = { live: ['success', 'Live'], simulated: ['info', 'Simulated'], planned: ['neutral', 'Planned'] };
const B = (name, status, does) => ({ name, status, does });
const ARCH = [
  { tag: 'Users', cls: '', items: [
    B('CCR operators', 'simulated', 'Watch plant status, alarms and advisories for their section. The demo has no operator login; the CCR process engineer role stands in.'),
    B('Quality & lab', 'simulated', 'Lab results, material genealogy and strength forecasts, seen through the Quality manager login.'),
    B('Energy & power automation', 'simulated', 'Power, tariff and dispatch views, seen through the Energy login.'),
    B('Plant heads', 'simulated', 'One plant’s command centre, fixed to that plant (the Plant manager login).'),
    B('Group management', 'simulated', 'Executive summary and AI impact, view only (the Group head login).'),
    B('SAP S/4HANA (read)', 'planned', 'Would supply orders, materials and invoices, read-only. No SAP connection exists in this app.'),
  ] },
  { tag: 'S!aP core', cls: '', items: [
    B('Connect', 'simulated', 'Gateways read instruments, DCS and meters, read-only. Here the readings come from a simulation and no connection is opened.'),
    B('Collect', 'simulated', 'Checks records, normalises units and holds failures in a dead-letter queue. The rules run on simulated records.'),
    B('Historize', 'simulated', 'Keeps time series and lab facts with material genealogy. Here they are held in memory by the simulation; there is no historian database yet.'),
    B('Analyze', 'simulated', 'Residence-time alignment, soft sensors, strength forecasts and demand prediction, running on simulated data.'),
    B('Visualize', 'simulated', 'KPI cards, trends, forecasts, maps and branded exports, drawn from simulated data.'),
    B('Advise', 'simulated', 'Advisories with evidence that wait for a person. Closed-loop write-back to the DCS is Planned: nothing writes back today.'),
  ] },
  { tag: 'Industrial DMZ', cls: 'is-dmz', items: [
    B('Read-only, outbound only', 'planned', 'The rule that the plant link carries data out and never in. Nothing is connected in this demo, so this is design intent.'),
    B('TLS · OPC UA 4840 / MQTT', 'planned', 'Encrypted transport from the plant. Not built: the app reads its own simulation, not OPC UA or MQTT.'),
    B('IEC 62443 zones & conduits', 'planned', 'A network segmentation standard for the plant link. A design reference; not implemented or assessed in this app.'),
    B('RBAC + audit trail', 'live', 'Role-based access enforced on the server, and a log of who did what. Works today.'),
  ] },
  { tag: 'Plant edge gateway', cls: '', items: [
    B('Store-and-forward (disk)', 'simulated', 'Holds records while the WAN is down and replays them. The demo models the buffer filling and draining; no agent or disk exists.'),
    B('Validation & dead-letter queue', 'simulated', 'Sends bad records to a queue for a person to release or discard. Works on simulated records.'),
    B('Local OPC DA → UA wrapper', 'planned', 'Would let older OPC DA servers speak OPC UA. Not built; the DCOM failure is only a simulated scenario.'),
    B('Serial-to-Ethernet adapters', 'planned', 'Would bring serial lab instruments onto the network. Not built.'),
    B('File watchers', 'planned', 'Would pick up files dropped by lab software. Not built; samples are generated.'),
    B('NTP < 1 s skew', 'planned', 'Would keep clocks aligned so lab and process data line up. Shown as a figure only; no time service runs.'),
  ] },
  { tag: 'Plant OT (unchanged)', cls: 'is-ot', items: [
    B('Lab instruments (7 classes)', 'simulated', 'XRF, XRD, particle size, cross-belt, calorimeter, microscope and strength testers, represented by simulated results.'),
    B('DCS / PLC', 'simulated', 'The plant’s control system, represented by simulated tags. Nothing is read from it or written to it.'),
    B('QCX / RoboLab · BlendExpert', 'simulated', 'Existing lab and blending systems that stay as they are, represented by simulated data.'),
    B('Gas analysers & weighfeeders', 'simulated', 'Process analysers and feeders, represented by simulated values.'),
    B('IEC 61850 meters & relays', 'simulated', 'Power meters and protection, represented by simulated power data. Nothing is switched.'),
    B('Shell scanner & cameras', 'simulated', 'Kiln shell scanner and plant cameras, represented by simulated readings. No video is streamed.'),
  ] },
];
const CORE_STATUS = Object.fromEntries(ARCH[1].items.map((b) => [b.name, b.status]));
const StatusLegend = () => (
  <div className="arch-legend" role="group" aria-label="What the chips mean">
    {[['live', 'works in this app today'], ['simulated', 'works, fed by simulated data'], ['planned', 'not built yet']].map(([k, text]) => (
      <span key={k} className="arch-legend-item"><StatusChip tone={STATUS[k][0]}>{STATUS[k][1]}</StatusChip><span className="faint small">{text}</span></span>
    ))}
  </div>
);

const DRIFT_TONE = { Stable: 'success', Watch: 'warning', Drifting: 'danger' };
// Positioning only: design intent versus the usual shape of a horizontal platform. No product is named; no pricing or measured claims.
const POSITIONING = [
  { what: 'Cement-specific ready-made models', siap: 'Ships with models adapted to cement — free-lime soft sensor, 28-day strength forecaster, XRF drift detector, maximum-demand predictor (see Trust & governance above).', general: 'Horizontal by design: provides the tooling to build models; the cement logic is built per project.' },
  { what: 'Time to first value', siap: 'A plant template pre-configures connectors, KPIs and screens; onboarding starts with an instrument protocol audit on site.', general: 'Depends on how much is built for each use case before the first result.' },
  { what: 'Sits above DCS / QCX / LIMS', siap: 'Read-only above the existing DCS, QCX / RoboLab and SAP; nothing is replaced.', general: 'Generally integrates with plant systems through connectors; the cement-specific mapping is configured per project.' },
  { what: 'Operator-facing copilot', siap: 'S!a answers in plain language or by voice from live plant data and walks through the screens.', general: 'Varies by platform; usually configured per deployment.' },
  { what: 'Recommend, then approve', siap: 'Every advisory shows its evidence and engine and waits for a person; nothing writes back to the DCS.', general: 'A design choice made per deployment rather than a given.' },
  { what: 'Where the data lives', siap: 'Deployment options are on-premise edge per plant, hybrid, or fully on-premise (above); the choice and its data-residency details are to be confirmed in the deployment design.', general: 'Depends on the deployment model chosen.' },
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
    title: 'Platform & architecture', subtitle: SHOW_REQUIREMENTS ? 'How S!aP ClinkerIQ meets the requirements from the 6 November meeting' : 'How S!aP ClinkerIQ is built and what works today',
    sections: [
      ...(SHOW_REQUIREMENTS ? [tableSection('coverage', 'Requirement coverage', ['Meeting point', 'Where in the POC', 'How'], data.coverage.map((c) => [c.point, c.screens.join(', '), c.how]))] : []),
      tableSection('layers', 'S!aP layers', ['Layer', 'What it does'], data.layers.map((l) => [l.name, l.text])),
      tableSection('arch', 'Architecture blocks and what works today', ['Layer', 'Block', 'Status', 'What it does'], ARCH.flatMap((r) => r.items.map((b) => [r.tag, b.name, STATUS[b.status][1], b.does]))),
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
      <PageHeader title="Platform & architecture" subtitle={SHOW_REQUIREMENTS ? 'How S!aP sits above the existing DCS, QCX/RoboLab and SAP — and how each meeting requirement is met' : 'How S!aP sits above the existing DCS, QCX/RoboLab and SAP — and what works in this demo today'}
        actions={data && <button type="button" className="app-control-btn btn-md" onClick={download}><Download size={14} /> Download page</button>} />
      <PageState data={data} error={error} reload={reload}>
        {data && <>
          {SHOW_REQUIREMENTS && <Panel flush title="Requirement coverage" eyebrow="From the 6 November 2026 discovery meeting"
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
          </Panel>}
          <Panel title="S!aP — six layers" eyebrow="Connect → Collect → Historize → Analyze → Visualize → Advise">
            <div className="pipe">
              {data.layers.map((l, i) => <div key={l.key} className="pipe-step"><div className="n">{i + 1} · {l.name}</div><div className="d">{l.text}</div><div style={{ marginTop: 6 }}><StatusChip tone={STATUS[CORE_STATUS[l.name]][0]}>{STATUS[CORE_STATUS[l.name]][1]}</StatusChip></div></div>)}
            </div>
          </Panel>
          <div className="split-wide">
            <Panel title="Architecture" eyebrow="Designed in line with Purdue / IEC 62443 segmentation (certification status to be confirmed) · read-only at the OT boundary">
              <StatusLegend />
              <div className="arch">
                {ARCH.map((r) => (
                  <div key={r.tag} className={`arch-row ${r.cls}`}>
                    <div className="arch-tag">{r.tag}</div>
                    <div className="arch-items">{r.items.map((it) => (
                      <div key={it.name} className="arch-block">
                        <div className="arch-block-head"><b>{it.name}</b><StatusChip tone={STATUS[it.status][0]}>{STATUS[it.status][1]}</StatusChip></div>
                        <div className="arch-block-does">{it.does}</div>
                      </div>
                    ))}</div>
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
                <p className="faint small mt-8">These are design options. This demo runs as one hosted app on simulated data.</p>
                <p className="faint small mt-8">Designed in line with ISO/IEC 27001 and ISO/IEC 21823-1 (certification status to be confirmed).</p>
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
            <Panel flush title="Models in this POC" eyebrow="Production designs; this demo runs simulated or rule-based versions · the S!aP library has 25 pre-built models">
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
                    {trust.data.decisions.map((d) => <tr key={d.id}><td>{d.who}<div className="faint small">{d.role}</div></td><td>{d.what}{d.seeded && <> <SimHistoryChip title="Seeded: a simulated earlier entry the demo starts with." /></>}</td><td>{d.target}</td><td>{fmtDateTime(d.at)}</td></tr>)}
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
            <Callout tone="info" title="Honest scope" style={{ marginTop: 8, marginBottom: 0 }}>A template pre-configures connectors, KPIs and screens. Each real site still starts with an instrument protocol audit on site.</Callout>
          </Panel>
        </>}
      </PageState>
      {clone && (
        <Modal title={`Template ready · ${clone.name}`} size="lg" onClose={() => setClone(null)}
          footer={<><button type="button" className="app-control-btn btn-md" onClick={() => setClone(null)}>Close</button>
            <button type="button" className="app-primary-btn btn-md" onClick={() => { setClone(null); navigate('/connectivity'); }}>Open connectivity <ArrowRight size={13} /></button></>}>
          <p className="muted">{clone.connectors.length} connectors, {clone.kpis.length} KPIs and {clone.screens} screens pre-configured from the {clone.template === 'grinding' ? 'grinding unit' : 'integrated plant'} template.</p>
          {SHOW_REQUIREMENTS && <><div className="sub-h">Onboarding plan</div>
          <div className="wo-steps">{clone.steps.map((s, i) => <span key={s} className={i === 0 ? 'now' : ''}>{s}</span>)}</div></>}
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
