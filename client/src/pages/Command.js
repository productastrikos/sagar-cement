// Plant command centre (command-centre archetype, §17): one plant, every
// domain — production, quality, energy, buildings, utilities, fire, yard,
// security and data — with alarms, ranked advisories and the twin plan.
// Monitor → diagnose → predict → act on one screen.
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Box, Building2, Cable, Download, Dna, Factory, Flame, Gauge, ShieldCheck, Truck, Zap } from 'lucide-react';
import { usePoll } from '../lib/live';
import { useStudio } from '../lib/studio';
import { kpisSection, tableSection, textSection } from '../lib/doc';
import { KpiRow } from '../components/Kpi';
import { AdvRow, PageAdvisoryStrip } from '../components/Advisory';
import TwinPlan from '../twin/TwinPlan';
import { PageHeader, Panel, PageState, usePlantParam } from '../components/ui';
import { AlarmList, DomainTile, PlantBar, SimNote } from '../components/factory';
import { AssetTable, daysText } from '../components/Assets';
import ShiftReportButton from '../components/ShiftReport';
import { FloorAlertsLog } from '../components/NotifyFloor';

const ICON = { production: Factory, quality: Dna, energy: Zap, facility: Building2, utilities: Gauge, safety: Flame, yard: Truck, security: ShieldCheck, data: Cable };

export default function Command() {
  const navigate = useNavigate();
  const studio = useStudio();
  const [plant, setPlant] = usePlantParam('MTP');
  const { data, error, reload } = usePoll('/command', { plant });
  const { data: twin } = usePoll('/twin', { plant }, 10000);
  const download = () => studio.open({
    title: 'Plant command centre', subtitle: `${data.plantName} · every domain on one page`, filters: [{ k: 'Plant', v: data.plantName }],
    sections: [
      kpisSection(data.cards, 'Headline figures'),
      tableSection('domains', 'Domain status', ['Domain', 'Status', 'Open advisories', 'Headline'], data.domains.map((d) => [d.label, d.rag, d.advisories, d.cards.map((c) => `${c.label} ${c.value}${c.unit ? ` ${c.unit}` : ''}`).join(' · ')])),
      tableSection('alarms', 'Facility alarms', ['Severity', 'Alarm'], data.alarms.map((a) => [a.sev, a.text])),
      tableSection('adv', 'Open advisories', ['Advisory', 'Severity', 'Engine'], data.advisories.map((a) => [a.title, a.severity, a.engine])),
      kpisSection(data.ehs, 'Maintenance & EHS', 'ehs'),
      tableSection('assets', 'Asset health — top 5 by risk', ['Asset', { h: 'Health', num: true }, { h: 'Vibration mm/s', num: true }, 'Days to likely failure', 'Risk', { h: 'Unplanned ₹ lakh (est.)', num: true }, { h: 'Planned ₹ lakh (est.)', num: true }],
        data.assets.map((a) => [a.name, a.health, a.vibMmS.toFixed(2), daysText(a), a.risk, a.unplannedLakh, a.plannedLakh])),
      textSection('note', 'About this data', data.estimated),
    ],
  });
  return (
    <div className="page">
      <PageHeader title="Plant command centre" subtitle="One plant, every domain: what is happening, why, what happens next and what to do about it"
        actions={<><ShiftReportButton plant={plant} />{data && <button type="button" className="app-control-btn btn-md" onClick={download}><Download size={14} /> Download page</button>}</>} />
      <PageAdvisoryStrip pageId="command" match={(a) => a.plant === plant} />
      <PlantBar plant={plant} setPlant={setPlant} />
      <PageState data={data} error={error} reload={reload}>
        {data && <>
          <KpiRow cards={data.cards} cols={6} />
          <div className="cc-hero">
            <Panel eyebrow="Health overlay · click a zone" title={`${data.plantName} site`} flush
              actions={<button type="button" className="app-ghost-btn btn-sm" onClick={() => navigate(`/twin?plant=${plant}`)}><Box size={13} /> Open digital twin <ArrowRight size={12} /></button>}>
              <div style={{ height: 340, padding: '0 8px 8px' }}>
                {twin ? <TwinPlan zones={twin.zones} overlay="health" onSelect={(id) => navigate(`/twin?plant=${plant}&zone=${id}`)} /> : <div className="app-skeleton" style={{ height: '100%', borderRadius: 12 }} />}
              </div>
            </Panel>
            <Panel eyebrow={`${data.advisories.length} open for ${data.plantName}`} title="Deal with first">
              {data.advisories.length ? <ul className="adv-list">{data.advisories.slice(0, 4).map((a, i) => <AdvRow key={a.id} a={a} rank={i + 1} compact />)}</ul>
                : <div className="alarm-empty">No open advisories for this plant.</div>}
            </Panel>
          </div>
          <FloorAlertsLog plant={plant} />
          <div className="domain-grid">
            {data.domains.map((d) => (
              <DomainTile key={d.key} title={d.label} icon={ICON[d.key]} rag={d.rag} cards={d.cards} onOpen={() => navigate(`${d.route}${d.route.includes('?') ? '&' : '?'}plant=${plant}`)}
                footer={d.advisories ? <>{d.advisories} open advisor{d.advisories > 1 ? 'ies' : 'y'} · {d.top}</> : <>No open advisories</>} />
            ))}
          </div>
          <div className="split-wide">
            <Panel eyebrow={`${data.alarms.length} active`} title="Facility & utility alarms">
              <AlarmList alarms={data.alarms} routeFor={(a) => `/utilities/${a.area}?plant=${plant}`} />
            </Panel>
            <Panel eyebrow="Condition, work and safety" title="Maintenance & EHS">
              <KpiRow cards={data.ehs} cols={2} />
              <div className="adv-why" style={{ marginTop: 14 }}>Asset health · top 5 by risk</div>
              <AssetTable assets={data.assets} onRow={(a) => navigate(`/twin?plant=${plant}&zone=${a.zone}`)} />
              <p className="faint small" style={{ marginTop: 6 }}>{data.assetNote}</p>
            </Panel>
          </div>
          <SimNote text={data.estimated} />
        </>}
      </PageState>
    </div>
  );
}
