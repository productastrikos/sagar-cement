// Security & access — camera estate health, edge-AI rule events, guard patrols
// and on-site headcount. Events are scalar (rule, zone, confidence): no video
// is shown or stored, and there is no face recognition.
import React from 'react';
import { CheckCircle2, Download, EyeOff } from 'lucide-react';
import { post } from '../lib/api';
import { usePoll, useLive } from '../lib/live';
import { useStudio } from '../lib/studio';
import { useToast } from '../lib/toast';
import { useTokens } from '../lib/tokens';
import { num } from '../lib/format';
import { kpisSection, tableSection, textSection, barSection } from '../lib/doc';
import { KpiRow } from '../components/Kpi';
import { PageAdvisoryStrip } from '../components/Advisory';
import { BreakdownChart, fmtNum } from '../components/charts';
import { Callout, PageHeader, Panel, PageState, Stat, StatusChip, usePlantParam } from '../components/ui';
import { LevelBar, PlantBar, SimNote, StateChip, Table } from '../components/factory';

const ago = (m) => (m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`);

export default function Security() {
  const t = useTokens();
  const studio = useStudio();
  const toast = useToast();
  const { refresh } = useLive();
  const [plant, setPlant] = usePlantParam('MTP');
  const { data, error, reload } = usePoll('/security', { plant });
  const ack = async (e) => {
    try { await post(`/security/events/${e.id}/ack`, { plant }); toast('success', 'Event acknowledged', `${e.rule} at ${e.zone} — logged to the audit trail.`); reload(); refresh(); }
    catch (err) { toast('danger', 'Could not acknowledge', err.message); }
  };
  const download = () => studio.open({
    title: 'Security & access', subtitle: `${data.plantName} · camera health and edge-AI events`, filters: [{ k: 'Plant', v: data.plantName }],
    sections: [
      kpisSection(data.cards),
      barSection('rules', 'Edge-AI events by rule (24 h)', data.byRule.map((r) => ({ key: r.key, label: r.label, value: r.count })), 0, { x: 'Events (last 24 h)', y: 'Rule' }),
      tableSection('zones', 'Camera zones', ['Zone', { h: 'Cameras', num: true }, { h: 'Online', num: true }, { h: 'Events 24 h', num: true }], data.zones.map((z) => [z.zone, z.cams, z.online, z.events])),
      tableSection('events', 'Recent events', ['Event', 'Rule', 'Zone', 'Camera', { h: 'Confidence', num: true }, 'State'], data.events.slice(0, 30).map((e) => [e.id, e.rule, e.zone, e.cam, e.conf, e.state])),
      textSection('privacy', 'Privacy', data.privacy), textSection('note', 'About this data', data.estimated),
    ],
  });
  const open = data ? data.events.filter((e) => e.state === 'open') : [];
  return (
    <div className="page">
      <PageHeader title="Security & access" subtitle="Camera health, edge-AI safety and security events, patrols and who is on site"
        actions={data && <button type="button" className="app-control-btn btn-md" onClick={download}><Download size={14} /> Download page</button>} />
      <PageAdvisoryStrip pageId="security" match={(a) => a.plant === plant && a.domain === 'security'} />
      <PlantBar plant={plant} setPlant={setPlant} />
      <PageState data={data} error={error} reload={reload}>
        {data && <>
          <KpiRow cards={data.cards} cols={5} />
          <Callout tone="info" title="Privacy by design"><span className="row" style={{ gap: 6 }}><EyeOff size={13} /> {data.privacy}</span></Callout>
          <div className="split-wide">
            <Panel eyebrow={`${open.length} open · ${data.events.length} in the last 24 h`} title="Edge-AI events">
              <div style={{ maxHeight: 360, overflow: 'auto' }}>
                <Table cols={[
                  { h: 'When', render: (e) => <span className="small">{ago(e.ago)}</span> },
                  { h: 'Rule', render: (e) => <b className={e.ruleKey === 'intrusion' ? 'rag-text-critical' : ''}>{e.rule}</b> },
                  { h: 'Zone', render: (e) => <>{e.zone}<div className="faint small mono">{e.cam}</div></> },
                  { h: 'Conf.', num: true, render: (e) => e.conf.toFixed(2) },
                  { h: 'State', render: (e) => (e.state === 'open' ? <button type="button" className="app-ghost-btn btn-sm" onClick={() => ack(e)}><CheckCircle2 size={12} /> Acknowledge</button> : <StateChip s={e.state} />) },
                ]} rows={data.events} rowClass={(e) => (e.ruleKey === 'intrusion' && e.state === 'open' ? 'row-urgent' : '')} />
              </div>
            </Panel>
            <Panel eyebrow="Last 24 hours" title="Events by rule">
              <BreakdownChart rows={data.byRule.map((r) => ({ key: r.key, label: r.label, value: r.count, tone: r.key === 'intrusion' && r.count ? 'danger' : undefined }))} fmt={fmtNum(0)} t={t} catWidth={190} xLabel="Events (last 24 h)" yLabel="Rule" />
            </Panel>
          </div>
          <Panel eyebrow={`${data.cameras.filter((c) => c.state !== 'offline').length} of ${data.cameras.length} streaming`} title="Camera estate">
            <div className="section-gap">
              <Table cols={[
                { h: 'Zone', k: 'zone' }, { h: 'Cameras', num: true, k: 'cams' },
                { h: 'Online', render: (z) => <div className="row"><LevelBar pct={(z.online / z.cams) * 100} tone={z.online < z.cams ? 'danger' : 'success'} /><span className="mono small">{z.online}/{z.cams}</span></div> },
                { h: 'Events 24 h', num: true, k: 'events' },
              ]} rows={data.zones} rowKey="zone" />
              <div className="cam-dot-grid">
                {data.cameras.map((c) => (
                  <div key={c.id} className={`cam-chip is-${c.state}`} title={`${c.zone} · ${c.state}${c.ai ? ' · edge AI' : ''}`}>
                    <span className={`dot dot-${c.state === 'online' ? 'online' : c.state === 'degraded' ? 'degraded' : 'offline'}`} />
                    <span className="mono">{c.id}</span>{c.ai && <StatusChip tone="ai">AI</StatusChip>}
                  </div>
                ))}
              </div>
            </div>
          </Panel>
          <div className="grid-2">
            <Panel eyebrow="Checkpoints scanned on time, last 24 h" title="Guard patrols">
              <Table cols={[{ h: 'Route', k: 'route' }, { h: 'Done', render: (r) => <div className="row"><LevelBar pct={(r.done / r.plan) * 100} tone={r.done < r.plan - 1 ? 'warning' : 'success'} /><span className="mono small">{r.done}/{r.plan}</span></div> }]} rows={data.patrols} rowKey="route" />
            </Panel>
            <Panel eyebrow="Access control and ANPR, right now" title="On site">
              <div className="stat-grid">
                <Stat label="Employees" value={num(data.headcount.staff)} />
                <Stat label="Contractors" value={num(data.headcount.contractors)} />
                <Stat label="Visitors" value={data.headcount.visitors} />
                <Stat label="Truck drivers" value={data.headcount.drivers} sub="from yard ANPR" />
              </div>
              <div className="mt-12"><SimNote text={data.estimated} /></div>
            </Panel>
          </div>
        </>}
      </PageState>
    </div>
  );
}
