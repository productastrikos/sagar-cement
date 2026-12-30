// Executive summary for the Group head: six group KPIs, the AI impact headline, the top three advisories,
// best and worst plant on two measures, and a fleet snapshot. Everything comes from numbers the app already
// has (see server/routes/executive.js); estimates are labelled as estimates.
import React from 'react';
import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import { usePoll } from '../lib/live';
import { useStudio } from '../lib/studio';
import { num } from '../lib/format';
import { kpisSection, tableSection, textSection } from '../lib/doc';
import { KpiRow } from '../components/Kpi';
import { Table } from '../components/factory';
import { SplitRows } from './Impact';
import { Loss, PageHeader, Panel, PageState, SEV_TONE, SimHistoryChip, Stat, StatusChip } from '../components/ui';
import '../styles/roles.css';

const lakh = (n) => `₹${num(n, 1)} lakh`;
const fmt = (v, dp, unit) => `${num(v, dp)}${unit ? ` ${unit}` : ''}`;

export default function Executive() {
  const studio = useStudio();
  const { data, error, reload } = usePoll('/executive', null);

  const download = () => studio.open({
    title: 'Executive summary', subtitle: 'Group view · six plants · simulated data', filters: [{ k: 'Scope', v: 'All six plants' }, { k: 'Basis', v: 'Simulated · impact figures are estimates' }],
    sections: [
      kpisSection(data.cards),
      tableSection('impact', 'AI impact (estimated, per month)', ['Measure', 'Value'], [['Found (open + approved)', lakh(data.impact.foundLakh)], ['Approved (applied)', lakh(data.impact.approvedLakh)], ['Still open', lakh(data.impact.openLakh)], ['Actions applied', String(data.impact.appliedActions)]]),
      tableSection('adv', 'Top three advisories', ['Advisory', 'Plant', 'Severity', 'Engine'], data.advisories.top.map((a) => [a.title, a.plantName, a.severity, a.engine])),
      tableSection('plants', 'Best and worst plant', ['Measure', 'Best', 'Worst'], data.plants.map((m) => [m.label, `${m.best?.name} ${fmt(m.best?.value, m.dp, m.unit)}`, `${m.worst?.name} ${fmt(m.worst?.value, m.dp, m.unit)}`])),
      tableSection('fleet', 'Fleet snapshot (simulated)', ['Measure', 'Value'], [['Trucks in transit', String(data.fleet.inTransit)], ['On-time delivery', data.fleet.onTimePct == null ? 'n/a' : `${data.fleet.onTimePct}%`], ['Delayed trips', String(data.fleet.delayed)]]),
      textSection('note', 'About this data', 'Simulated demo data. AI impact figures are estimates of monthly impact, before verification.'),
    ],
  });

  return (
    <div className="page">
      <PageHeader title="Executive summary" subtitle="Group view across six plants · simulated demo data"
        actions={data && <button type="button" className="app-control-btn btn-md" onClick={download}><Download size={14} /> Download page</button>} />
      <PageState data={data} error={error} reload={reload}>
        {data && <>
          <KpiRow cards={data.cards.slice(0, 3)} cols={3} />
          <KpiRow cards={data.cards.slice(3)} cols={3} />

          <div className="exec-grid">
            <Panel title="AI impact" eyebrow="What the advisory engine has found and what has been approved"
              actions={<><StatusChip tone="info">Estimates</StatusChip>{data.impact.earlierLakh > 0 && <SimHistoryChip title={`Approved, applied and found include ₹${num(data.impact.earlierLakh, 1)} lakh a month of simulated earlier history the demo starts with.`} />}</>}>
              <div className="stat-grid">
                <Stat label="Found" value={lakh(data.impact.foundLakh)} sub="a month, estimated" />
                <Stat label="Approved" value={lakh(data.impact.approvedLakh)} sub="a month, estimated" tone="success" />
                <Stat label="Still open" value={data.impact.openLakh > 0 ? <Loss title="₹ still at risk each month">{lakh(data.impact.openLakh)}</Loss> : lakh(data.impact.openLakh)} sub="a month, estimated" />
                <Stat label="Applied" value={data.impact.appliedActions} sub={`${data.impact.appliedActions === 1 ? 'action' : 'actions'}${data.impact.earlierActions ? ` · ${data.impact.earlierActions} on earlier days` : ''}`} />
              </div>
              <div className="adv-why" style={{ margin: '14px 0 8px' }}>Biggest three plants</div>
              <SplitRows rows={[...data.impact.plants].sort((a, b) => b.totalLakh - a.totalLakh).slice(0, 3)} labelKey="plantName" />
              <div className="exec-foot" style={{ marginTop: 10 }}><span className="faint small">{data.impact.basis}.</span><Link to="/impact">Open AI impact</Link></div>
            </Panel>

            <Panel title="Top three advisories" eyebrow={`${data.advisories.open} open · ${data.advisories.critical} critical`}>
              {data.advisories.top.length === 0 ? <div className="faint small">No open advisories.</div> : (
                <ul className="exec-adv">
                  {data.advisories.top.map((a, i) => (
                    <li key={a.id}>
                      <span className="rank">{i + 1}</span>
                      <span className="body"><b>{a.title}</b><span className="faint small">{a.plantName} · {a.engine} · {a.confidence}% confidence</span></span>
                      <StatusChip tone={SEV_TONE[a.severity]}>{a.severity}</StatusChip>
                    </li>
                  ))}
                </ul>
              )}
              <div className="exec-foot" style={{ marginTop: 10 }}><span className="faint small">Ranked by the advisory engine.</span><Link to="/advisory">Open AI advisory</Link></div>
            </Panel>

            <Panel title="Best and worst plant" eyebrow="Two measures, all six plants">
              <Table rowKey="id" rows={data.plants} cols={[
                { h: 'Measure', render: (m) => <>{m.label}<div className="faint small">{m.goodUp ? 'higher is better' : 'lower is better'}</div></> },
                { h: 'Best', render: (m) => (m.best ? <><b>{m.best.name}</b> <span className="faint small">{fmt(m.best.value, m.dp, m.unit)}</span></> : '—') },
                { h: 'Worst', render: (m) => (m.worst ? <><b>{m.worst.name}</b> <span className="faint small">{fmt(m.worst.value, m.dp, m.unit)}</span></> : '—') },
              ]} />
              <div className="faint small" style={{ marginTop: 8 }}>Plants differ in type (integrated or grinding), so read the comparison with that in mind.</div>
            </Panel>

            <Panel title="Fleet snapshot" eyebrow="Cement trucks and material tippers" actions={<StatusChip tone="info">Simulated</StatusChip>}>
              <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
                <Stat label="Trucks in transit" value={data.fleet.inTransit} />
                <Stat label="On-time delivery" value={data.fleet.onTimePct == null ? 'n/a' : `${data.fleet.onTimePct}%`} sub="last 24 fleet hours" />
                <Stat label="Delayed trips" value={data.fleet.delayed ? <Loss title="Trips predicted to arrive after the promised time">{data.fleet.delayed}</Loss> : data.fleet.delayed} />
              </div>
              <div className="exec-foot" style={{ marginTop: 10 }}><span className="faint small">Simulated fleet data.</span><Link to="/fleet">Open Fleet management</Link></div>
            </Panel>
          </div>
        </>}
      </PageState>
    </div>
  );
}
