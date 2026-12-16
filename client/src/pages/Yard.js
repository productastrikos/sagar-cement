// Yard & logistics — gate to gate: ANPR gates, weighbridges, packers and bulk
// bays, the dispatch truck queue, turnaround by stage, inbound material cover
// and silo stock. Read-only; yard actions stay in the existing systems.
import React from 'react';
import { Download } from 'lucide-react';
import { usePoll } from '../lib/live';
import { useStudio } from '../lib/studio';
import { useTokens } from '../lib/tokens';
import { num } from '../lib/format';
import { kpisSection, tableSection, seriesSection, textSection } from '../lib/doc';
import { KpiRow } from '../components/Kpi';
import { PageAdvisoryStrip } from '../components/Advisory';
import { SeriesChart, Legend, fmtNum } from '../components/charts';
import { PageHeader, Panel, PageState, StatusChip, usePlantParam } from '../components/ui';
import { KpiTrend, LevelBar, PlantBar, SimNote, StateChip, Table } from '../components/factory';

export default function Yard() {
  const t = useTokens();
  const studio = useStudio();
  const [plant, setPlant] = usePlantParam('MTP');
  const { data, error, reload } = usePoll('/yard', { plant });
  const download = () => studio.open({
    title: 'Yard & logistics', subtitle: `${data.plantName} · gate to gate`, filters: [{ k: 'Plant', v: data.plantName }],
    sections: [
      kpisSection(data.cards),
      seriesSection('disp', 'Dispatch today vs plan (t per hour)', data.hourly, 'h', [{ key: 'plan', name: 'Plan', type: 'bar', colorKey: 'app-text-faint' }, { key: 'actual', name: 'Dispatched', type: 'bar', colorKey: 'app-series-1' }], 0),
      tableSection('queue', 'Truck queue', ['Truck', 'Type', 'Grade', { h: 'Waiting min', num: true }], data.trucks.map((q) => [q.plate, q.kind, q.grade, q.waitMin])),
      tableSection('wb', 'Weighbridges', ['Weighbridge', 'Role', 'State', { h: 'Utilisation %', num: true }], data.weighbridges.map((w) => [w.id, w.role, w.state, w.utilPct])),
      tableSection('mat', 'Inbound material cover', ['Material', { h: 'Stock t', num: true }, { h: 'Days', num: true }, { h: 'Design days', num: true }], data.materials.map((m) => [m.name, num(m.stockT), m.days, m.designDays])),
      textSection('note', 'About this data', data.estimated),
    ],
  });
  return (
    <div className="page">
      <PageHeader title="Yard & logistics" subtitle="Gate to gate: inbound materials, weighbridges, packers and the dispatch queue — with turnaround and detention in rupees"
        actions={data && <button type="button" className="app-control-btn btn-md" onClick={download}><Download size={14} /> Download page</button>} />
      <PageAdvisoryStrip pageId="yard" match={(a) => a.plant === plant && (a.domain === 'yard' || a.key === 'F6')} />
      <PlantBar plant={plant} setPlant={setPlant} />
      <PageState data={data} error={error} reload={reload}>
        {data && <>
          <KpiRow cards={data.cards} cols={6} />
          <Panel eyebrow={`Turnaround ${data.tat} min · gate-in to gate-out`} title="Where a dispatch truck spends its time">
            <div className="flow-strip">
              {data.tatSplit.map((s) => <div key={s.stage} className="flow-step"><div className="t">{s.stage}</div><div className="v">{s.min}<small> min</small></div></div>)}
            </div>
          </Panel>
          <div className="split-wide">
            <Panel eyebrow={`${num(data.dispatchedT)} t dispatched so far · plan ${num(data.planT)} t to this hour`} title="Dispatch today vs plan"
              actions={<Legend items={[{ kind: 'dot', color: t['app-text-faint'], label: 'Plan' }, { kind: 'dot', color: t['app-series-1'], label: 'Dispatched' }]} />}>
              <SeriesChart data={data.hourly} xKey="h" series={[{ key: 'plan', name: 'Plan', type: 'bar', colorKey: 'app-text-faint' }, { key: 'actual', name: 'Dispatched', type: 'bar', colorKey: 'app-series-1' }]} t={t} fmt={fmtNum(0)} height={240} xLabel="Hour of day (IST)" yLabel="Cement dispatched (t per hour)" />
            </Panel>
            <Panel eyebrow={`${data.queue} waiting · detention ₹${data.detentionLakh} lakh/day`} title="Dispatch queue at Gate 2">
              {data.trucks.length ? (
                <div style={{ maxHeight: 260, overflow: 'auto' }}>
                  <Table cols={[
                    { h: 'Truck', render: (q) => <span className="plate">{q.plate}</span> }, { h: 'Type', k: 'kind' }, { h: 'Grade', k: 'grade' },
                    { h: 'Waiting', num: true, render: (q) => <span className={q.overDetention ? 'rag-text-critical' : ''}>{q.waitMin} min</span> },
                  ]} rows={data.trucks} rowKey="plate" rowClass={(q) => (q.overDetention ? 'row-urgent' : '')} />
                </div>
              ) : <div className="alarm-empty">No trucks waiting.</div>}
            </Panel>
          </div>
          <div className="grid-2">
            <Panel eyebrow="ANPR read rate and today's movements" title="Gates & weighbridges">
              <div className="section-gap">
                <Table cols={[{ h: 'Gate', k: 'name' }, { h: 'Lanes', num: true, k: 'lanes' }, { h: 'Trucks today', num: true, render: (g) => num(g.inToday) }, { h: 'Waiting', num: true, k: 'waiting' }, { h: 'ANPR read', num: true, render: (g) => `${g.anprRead}%` }]} rows={data.gates} />
                <Table cols={[
                  { h: 'Weighbridge', render: (w) => <><b>{w.id}</b> <span className="faint">· {w.role}</span></> }, { h: 'State', render: (w) => <StateChip s={w.state} /> },
                  { h: 'Utilisation', render: (w) => <div className="row"><LevelBar pct={w.utilPct} tone={w.utilPct > 85 ? 'warning' : 'accent'} /><span className="mono small">{w.utilPct}%</span></div> },
                  { h: 'Last calibration', k: 'lastCal' },
                ]} rows={data.weighbridges} />
              </div>
            </Panel>
            <Panel eyebrow={`${Math.round(data.bagShare * 100)}% bagged · rest bulk`} title="Packers & loading bays">
              <Table cols={[
                { h: 'Bay', render: (b) => <><b>{b.id}</b> <span className="faint">· {b.kind === 'bag' ? 'Packer' : 'Bulk'}</span></> }, { h: 'State', render: (b) => <StateChip s={b.state} /> },
                { h: 'Truck', render: (b) => (b.truck ? <span className="plate">{b.truck}</span> : '—') },
                { h: 'Fill', render: (b) => (b.state === 'loading' ? <div className="row"><LevelBar pct={b.fillPct} /><span className="mono small">{b.fillPct}%</span></div> : '—') },
                { h: 't/h', num: true, render: (b) => b.tph || '—' },
              ]} rows={data.bays} />
            </Panel>
          </div>
          <div className="split-wide">
            <Panel eyebrow="Days of consumption on hand" title="Inbound materials & stock cover">
              <Table cols={[
                { h: 'Material', render: (m) => <><b>{m.name}</b><div className="faint small">{m.by}</div></> },
                { h: 'Cover', render: (m) => <div className="row"><LevelBar pct={(m.days / (m.designDays * 1.3)) * 100} tone={m.status === 'critical' ? 'danger' : m.status === 'warning' ? 'warning' : 'success'} /><span className="mono small">{m.days} d</span></div> },
                { h: 'Design', num: true, render: (m) => `${m.designDays} d` }, { h: 'Stock t', num: true, render: (m) => num(m.stockT) }, { h: 'In today t', num: true, render: (m) => num(m.inboundToday) },
                { h: 'Status', render: (m) => <StateChip s={m.status} /> },
              ]} rows={data.materials} />
            </Panel>
            <Panel eyebrow="Level by silo" title="Clinker & cement silos">
              <div className="section-gap">
                {data.silos.map((s) => (
                  <div key={s.id}>
                    <div className="row between small"><span><b>{s.name}</b></span><span className="mono">{num(s.stockT)} t · {s.pct}%</span></div>
                    <LevelBar pct={s.pct} tone={s.pct > 90 ? 'warning' : 'info'} />
                  </div>
                ))}
              </div>
            </Panel>
          </div>
          <Panel eyebrow="Last 24 hours · forecast with 95% range" title="Truck turnaround (min)">
            <KpiTrend series={data.trendTat} label="Truck turnaround" unit="min" dp={0} t={t} height={220} />
          </Panel>
          <div className="row wrap"><StatusChip tone="ai">Genealogy extends to dispatch: silo → packer → truck → invoice</StatusChip><SimNote text={data.estimated} /></div>
        </>}
      </PageState>
    </div>
  );
}
