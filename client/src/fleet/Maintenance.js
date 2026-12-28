// Vehicle maintenance — next service, tyre and brake health, breakdown risk,
// work orders (open, scheduled, done) and document expiries.
import React, { useMemo } from 'react';
import { Download } from 'lucide-react';
import { useFleetPoll } from './useFleetPoll';
import { useStudio } from '../lib/studio';
import { PLANT_NAME, num } from '../lib/format';
import { kpisSection, tableSection, textSection } from '../lib/doc';
import { Table } from '../components/factory';
import { LossChip, PageHeader, Panel, PageState, Stat, StatusChip, usePlantParam } from '../components/ui';
import { FleetBar, FleetNote } from './parts';
import { RISK, VEHICLE_STATUS, fmtSim } from './lib';

const DOC = { fitness: 'Fitness', insurance: 'Insurance', permit: 'Permit' };
const WO_TONE = { open: 'danger', scheduled: 'info', done: 'success' };
const PRIO_TONE = { high: 'danger', medium: 'warning', low: 'neutral' };

function Health({ pct }) {
  const tone = pct < 35 ? 'danger' : pct < 55 ? 'warning' : 'success';
  return (
    <div className={`health-cell tone-${tone}`} role="img" aria-label={`${pct}%`}>
      <div className="progress-track"><div className="progress-fill" style={{ width: `${pct}%`, background: `var(--app-${tone})` }} /></div>
      <span className="mono small">{pct}%</span>
    </div>
  );
}

const docChip = (days) => (days < 0 ? <StatusChip tone="danger">expired {-days} d ago</StatusChip> : days < 30 ? <StatusChip tone="warning">{days} d</StatusChip> : <span className="faint small">{days} d</span>);

export default function Maintenance() {
  const studio = useStudio();
  const [plant, setPlant] = usePlantParam('');
  const { data, error, reload } = useFleetPoll('/fleet/maintenance', { plant });
  const now = data?.clock.min;
  const openBy = useMemo(() => {
    const m = {};
    (data?.workOrders || []).filter((o) => o.status !== 'done').forEach((o) => { m[o.vehicleId] = (m[o.vehicleId] || 0) + 1; });
    return m;
  }, [data]);

  const download = () => studio.open({
    title: 'Fleet vehicle maintenance', subtitle: `${plant ? PLANT_NAME[plant] : 'All six plants'} · service, tyres, brakes, work orders, documents · simulated`,
    filters: [{ k: 'Plant', v: plant ? PLANT_NAME[plant] : 'All six plants' }, { k: 'Data', v: 'Simulated' }],
    sections: [
      kpisSection([['Vehicles', data.summary.vehicles], ['In workshop', data.summary.inWorkshop], ['Service due', data.summary.serviceDue], ['High breakdown risk', data.summary.highRisk], ['Open work orders', data.summary.openWorkOrders], ['Documents expiring', data.summary.docsExpiring]].map(([label, value]) => ({ label, value: String(value), unit: '', foot: '' }))),
      tableSection('veh', 'Vehicles', ['Vehicle', 'Plant', { h: 'Next service km', num: true }, { h: 'Tyres %', num: true }, { h: 'Brakes %', num: true }, 'Breakdown risk', 'Worst document'],
        data.vehicles.map((v) => [`${v.plate} (${v.id})`, v.plantName, v.nextServiceKm, v.tyrePct, v.brakePct, `${v.risk.level} (${Math.round(v.risk.p * 100)}%)`, `${v.docsWorstDays} d`])),
      tableSection('wo', 'Work orders', ['Order', 'Vehicle', 'Type', 'Status', 'Priority', 'Reason'], data.workOrders.map((o) => [o.id, o.plate, o.type, o.status, o.priority, o.reason])),
      textSection('note', 'About this data', 'Simulated: fictional vehicles; condition, risk and work orders come from the fleet simulation.'),
    ],
  });

  const cols = [
    { h: 'Vehicle', render: (v) => <><b className="mono">{v.plate}</b>{' '}<span className="faint small">{v.id} · {v.typeShort}</span></> },
    { h: 'Plant', k: 'plantName' },
    { h: 'Status', render: (v) => <StatusChip tone={VEHICLE_STATUS[v.status].tone}>{VEHICLE_STATUS[v.status].label}</StatusChip> },
    { h: 'Next service', render: (v) => <StatusChip tone={v.serviceTone === 'critical' ? 'danger' : v.serviceTone === 'warning' ? 'warning' : 'neutral'}>{v.nextServiceKm < 0 ? `overdue ${num(-v.nextServiceKm)} km` : `in ${num(v.nextServiceKm)} km`}</StatusChip> },
    { h: 'Tyres', render: (v) => <Health pct={v.tyrePct} /> },
    { h: 'Brakes', render: (v) => <Health pct={v.brakePct} /> },
    { h: 'Breakdown risk', render: (v) => <StatusChip tone={RISK[v.risk.level].tone}>{RISK[v.risk.level].label} · {Math.round(v.risk.p * 100)}%</StatusChip> },
    { h: 'Open orders', num: true, render: (v) => openBy[v.id] || 0 },
    { h: 'Documents', render: (v) => <>{Object.entries(v.docs).filter(([, d]) => d < 30).length ? Object.entries(v.docs).filter(([, d]) => d < 30).sort((a, b) => a[1] - b[1]).map(([k, d]) => <div key={k} className="small">{DOC[k]} {docChip(d)}</div>) : <span className="faint small">All valid</span>}{v.blocked && <LossChip title="Out of service for dispatch until the document is renewed: downtime">blocked</LossChip>}</> },
  ];
  const woCols = [
    { h: 'Order', render: (o) => <b className="mono">{o.id}</b> },
    { h: 'Vehicle', render: (o) => <span className="mono">{o.plate}</span> },
    { h: 'Type', k: 'type' },
    { h: 'Status', render: (o) => <StatusChip tone={WO_TONE[o.status]}>{o.inWorkshop ? 'in workshop' : o.status}</StatusChip> },
    { h: 'Priority', render: (o) => <StatusChip tone={PRIO_TONE[o.priority]}>{o.priority}</StatusChip> },
    { h: 'Reason', k: 'reason' },
    { h: 'When', render: (o) => (o.status === 'done' ? `Done ${fmtSim(o.doneAt, now)}` : o.scheduledFor != null ? `Planned ${fmtSim(o.scheduledFor, now)}` : 'Waiting for a workshop slot') },
  ];

  return (
    <div className="page">
      <PageHeader title="Vehicle maintenance" subtitle="Which trucks are due, which are wearing out, what is booked in the workshop and which documents are about to lapse"
        actions={data && <button type="button" className="app-control-btn btn-md" onClick={download}><Download size={14} /> Download page</button>} />
      <FleetBar plant={plant} setPlant={setPlant} clock={data?.clock} />
      <PageState data={data} error={error} reload={reload}>
        {data && <>
          <div className="stat-grid cols-6">
            <Stat label="Vehicles" value={data.summary.vehicles} sub="in the tracked fleet" />
            <Stat label="In workshop" value={data.summary.inWorkshop} sub="one slot per plant" />
            <Stat label="Service due" value={data.summary.serviceDue} sub="due or overdue" tone={data.summary.serviceDue ? 'warning' : undefined} />
            <Stat label="High breakdown risk" value={data.summary.highRisk} sub="tyre, brake, service" tone={data.summary.highRisk ? 'danger' : undefined} />
            <Stat label="Open work orders" value={data.summary.openWorkOrders} sub={`open or scheduled · ${data.summary.vehiclesDue} vehicles`} />
            <Stat label="Documents" value={data.summary.docsExpiring} sub={`expiring in 30 days${data.summary.blocked ? ` · ${data.summary.blocked} blocked` : ''}`} tone={data.summary.blocked ? 'danger' : data.summary.docsExpiring ? 'warning' : undefined} />
          </div>
          <Panel title="Vehicles" eyebrow="Highest breakdown risk first">
            <Table cols={cols} rows={data.vehicles} compact />
          </Panel>
          <Panel title="Work orders" eyebrow="Open and scheduled first · done in the last 7 days">
            <Table cols={woCols} rows={data.workOrders} />
          </Panel>
          <FleetNote />
        </>}
      </PageState>
    </div>
  );
}
