// Dispatch and loading — one tab for the two halves of getting cement out of the gate:
// (1) the orders that are ready to release, each matched to a destination, a due time and a
// suggested truck, and (2) the loading bays, one tile per bay with a stylised camera view.
// The bay views are drawn scenes, not video. In the simulation the dispatch desk releases
// orders by itself, so there is no release button yet.
import React, { useMemo } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Download } from 'lucide-react';
import { useFleetPoll } from './useFleetPoll';
import { useStudio } from '../lib/studio';
import { PLANT_NAME, num } from '../lib/format';
import { kpisSection, tableSection, textSection } from '../lib/doc';
import { KpiRow } from '../components/Kpi';
import { Table, LevelBar } from '../components/factory';
import { Callout, Loss, LossChip, PageHeader, Panel, PageState, StatusChip, usePlantParam } from '../components/ui';
import BayScene from './BayScene';
import { FleetBar, FleetNote } from './parts';
import { SimChip, fmtSim } from './lib';

const mm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`;

function BayTile({ b, plantName, showPlant, order }) {
  const t = b.trip;
  const pct = t ? Math.min(1, t.loadedT / t.targetT) : 0;
  const count = !t ? null : t.pack === 'Bag' ? `${t.bags.toLocaleString('en-IN')} / ${t.targetBags.toLocaleString('en-IN')} bags` : `${t.loadedT.toFixed(1)} / ${t.targetT.toFixed(1)} t`;
  return (
    <div className={`cam-tile bay-tile ${t ? '' : 'is-idle'}`}>
      <div className="cam-view bay-view">
        <BayScene kind={b.kind} trip={t} pct={pct} />
        <span className="cam-badge"><span className={`dot dot-${t ? (t.delayed ? 'warning' : 'normal') : 'idle'}`} /> {t ? 'Loading' : 'Idle'}</span>
        <SimChip className="bay-sim">Simulated view</SimChip>
        {t && (
          <div className="bay-overlay" aria-label={`${count}, loading ${t.elapsedMin} of ${t.plannedMin} minutes`}>
            <div className="bay-count astk-numeric">{count}</div>
            <div className="bay-bar"><span style={{ width: `${Math.round(pct * 100)}%` }} /></div>
            <div className="bay-time small"><span>Target {t.pack === 'Bag' ? `${t.targetBags.toLocaleString('en-IN')} bags` : `${t.targetT.toFixed(1)} t`}</span><span>Loading {mm(t.elapsedMin)} / {mm(t.plannedMin)}</span></div>
          </div>
        )}
      </div>
      <div className="cam-body">
        <div className="row between"><b style={{ fontSize: 12.5 }}>{b.name}</b><StatusChip tone={t ? (t.delayed ? 'warning' : 'success') : 'neutral'}>{t ? (t.delayed ? 'Slow' : 'Loading') : 'Free'}</StatusChip></div>
        {t ? (
          <>
            <div className="small"><b className="mono">{t.plate}</b> · {t.grade} · {t.pack.toLowerCase()}</div>
            <div className="small">{t.tracked
              ? (order ? <>Order <b className="mono nowrap">{order.id}</b> <span className="faint">to {order.dest}</span></> : <span className="faint">Order: not listed</span>)
              : <span className="faint">Order: another carrier’s</span>}</div>
            <div className="faint small">{t.tracked ? `${t.driver} · ${t.vehicleId}` : 'Other carrier'} · {t.ratePerHour} t/h of {b.ratedTph}</div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>{t.tracked ? <StatusChip tone="info">Tracked fleet</StatusChip> : <StatusChip tone="neutral">Not in tracked fleet</StatusChip>}</div>
          </>
        ) : <div className="faint small">{showPlant ? `${plantName} · ` : ''}Bay free. The next truck is called from the gate queue.</div>}
      </div>
    </div>
  );
}

function DispatchLoadingPage() {
  const studio = useStudio();
  const [plant, setPlant] = usePlantParam('');
  const orders = useFleetPoll('/fleet/orders', { plant });
  const loading = useFleetPoll('/fleet/loading', { plant });
  const trips = useFleetPoll('/fleet/trips', { plant, state: 'active', limit: 300 });
  const o = orders.data; const l = loading.data;
  const now = o?.clock.min;
  const error = orders.error || loading.error;
  const reload = () => { orders.reload(); loading.reload(); };

  // Which order a tracked truck in a bay is filling (the loading view carries the trip, the trip carries its order).
  const orderOf = useMemo(() => {
    const m = {};
    (trips.data?.trips || []).forEach((t) => { m[t.id] = { id: t.orderId, dest: t.dest.name }; });
    return m;
  }, [trips.data]);

  const scope = plant ? PLANT_NAME[plant] : 'All six plants';
  const download = () => studio.open({
    title: 'Fleet dispatch and loading', subtitle: `${scope} · orders ready to release and loading bays · simulated`,
    filters: [{ k: 'Plant', v: scope }, { k: 'Data', v: 'Simulated, camera views are drawn scenes' }],
    sections: [
      kpisSection(o.cards),
      tableSection('ready', 'Orders ready to release', ['Order', 'Plant', 'Grade', { h: 'Tonnes', num: true }, 'Destination', 'Due', 'Suggested truck'],
        o.ready.map((r) => [r.id, r.plantName, r.grade, r.tonnes, r.dest.name, fmtSim(r.dueAt, now), r.suggested.map((s) => s.plate).join(', ') || 'None free'])),
      tableSection('bays', 'Loading bays', ['Plant', 'Bay', 'State', 'Truck', 'Order', 'Grade', { h: 'Loaded', num: true }, { h: 'Target', num: true }, { h: 'Minutes', num: true }],
        l.plants.flatMap((p) => p.bays.map((b) => [p.plantName, b.name, b.state, b.trip?.plate || '—', (b.trip?.tracked && orderOf[b.trip.id]?.id) || '—', b.trip?.grade || '—', b.trip ? (b.trip.pack === 'Bag' ? `${b.trip.bags} bags` : `${b.trip.loadedT} t`) : '—', b.trip ? (b.trip.pack === 'Bag' ? `${b.trip.targetBags} bags` : `${b.trip.targetT} t`) : '—', b.trip?.elapsedMin ?? '—']))),
      tableSection('stock', 'Cement ready to dispatch', ['Plant', 'Grade', { h: 'Ready t', num: true }], o.stock.map((s) => [s.plantName, s.grade, s.readyT])),
      textSection('note', 'About this data', 'Simulated: the camera views are drawn scenes, not video; trucks, drivers and counts are fictional.'),
    ],
  });

  const showPlantCol = !plant;
  const cols = [
    { h: 'Order', render: (r) => <><b className="mono nowrap">{r.id}</b>{showPlantCol && <div className="faint small">{r.plantName}</div>}</> },
    { h: 'Grade', render: (r) => <>{r.grade}<span className="faint small"> {r.pack.toLowerCase()}</span><div><StatusChip tone={r.matched ? 'success' : 'warning'}>{num(r.readyT)} t ready</StatusChip></div></> },
    { h: 'Tonnes', num: true, render: (r) => <>{r.tonnes}<span className="faint small"> · {r.trucks} {r.trucks === 1 ? 'truck' : 'trucks'}</span></> },
    { h: 'Destination', render: (r) => <>{r.dest.name}<span className="faint small"> {r.dest.state}</span></> },
    { h: 'Due', render: (r) => <>{fmtSim(r.dueAt, now)}{r.dueAt < now && <StatusChip tone="danger">overdue</StatusChip>}</> },
    { h: 'Suggested truck', render: (r) => (
      <>
        {r.suggested.map((s) => <div key={s.vehicleId}><b className="mono">{s.plate}</b>{' '}<span className="faint small">{s.ratedT} t · {s.driver} · {s.hoursToday} h today</span></div>)}
        {r.nextFree.map((s) => <div key={s.vehicleId}><b className="mono">{s.plate}</b>{' '}<span className="faint small">{s.state}, free about {fmtSim(s.freeAt, now)} · {s.driver}</span></div>)}
        {!r.suggested.length && !r.nextFree.length && <span className="faint small">{r.waitReason || 'Waiting for a free truck'}</span>}
        {!r.suggested.length && r.nextFree.length > 0 && <div className="faint small">None free now</div>}
      </>) },
  ];
  const doneCols = [
    { h: 'Order', render: (r) => <b className="mono nowrap">{r.id}</b> },
    { h: 'Plant', k: 'plantName' },
    { h: 'Grade', k: 'grade' },
    { h: 'Tonnes', num: true, k: 'tonnes' },
    { h: 'Destination', render: (r) => r.dest.name },
    { h: 'Released', render: (r) => fmtSim(r.releasedAt, now) },
    { h: 'Trips', render: (r) => r.tripIds.join(', ') },
  ];

  return (
    <div className="page">
      <PageHeader title="Dispatch and loading" subtitle="Cement that is ready and the truck for it, then the loading bays: who is loading, for which order, how much is on and how long it has taken — camera views are drawn scenes, not video"
        actions={o && l && <button type="button" className="app-control-btn btn-md" onClick={download}><Download size={14} /> Download page</button>} />
      <FleetBar plant={plant} setPlant={setPlant} clock={o?.clock} />
      <PageState data={o && l ? o : null} error={error} reload={reload}>
        {o && l && <>
          <KpiRow cards={o.cards} cols={4} />
          <Callout tone="info" title="Released automatically in this simulation">{o.release}</Callout>
          <Panel title="Ready to release" eyebrow={`${o.ready.length} ${o.ready.length === 1 ? 'order' : 'orders'} · earliest due first`}>
            {o.ready.length ? <div className="ord-scroll"><Table cols={cols} rows={o.ready} /></div> : <div className="faint small">Nothing is waiting. Every order has a truck.</div>}
          </Panel>

          {l.plants.map((p) => (
            <Panel key={p.plant} title={`${p.plantName} loading bays`} eyebrow="Stylised camera views · Simulated" actions={<SimChip />}>
              <div className="cam-grid bay-grid">
                {p.bays.map((b) => <BayTile key={b.id} b={b} plantName={p.plantName} showPlant={false} order={b.trip?.tracked ? orderOf[b.trip.id] : null} />)}
              </div>
              <div className="bay-queue">
                <h3 className="td-h">At the gate and weighbridge</h3>
                <div className="faint small">Tracked trucks only. Yard & logistics counts every carrier.</div>
                {p.queue.length ? (
                  <Table cols={[
                    { h: 'Trip', render: (q) => <b className="mono">{q.id}</b> },
                    { h: 'Truck', render: (q) => <span className="mono">{q.plate}</span> },
                    { h: 'Cargo', render: (q) => `${q.grade} · ${q.pack.toLowerCase()}` },
                    { h: 'Stage', render: (q) => <>{q.stage}{q.waitingForBay && <LossChip title="A truck waiting for a free loading bay">waiting for a bay</LossChip>}</> },
                    { h: 'In stage', num: true, render: (q) => (q.waitingForBay ? <Loss tag={false} title="Waiting time at a bay">{q.elapsedMin} min</Loss> : `${q.elapsedMin} min`) },
                  ]} rows={p.queue} rowKey="id" />
                ) : <div className="faint small">No tracked trucks waiting at the gate. {p.afterLoading ? `${p.afterLoading} loaded and leaving (weighing, invoicing, gate-out).` : ''}</div>}
              </div>
            </Panel>
          ))}

          <div className="grid-2">
            <Panel title="Cement ready to dispatch" eyebrow="By plant and grade · from live cement output">
              <div className="stock-list">
                {o.stock.map((s) => (
                  <div key={`${s.plant}${s.grade}`} className="stock-row">
                    <span className="stock-name">{plant ? '' : `${s.plantName} · `}{s.grade}</span>
                    <LevelBar pct={(s.readyT / (s.targetT * 1.6)) * 100} tone="accent" />
                    <span className="stock-val mono">{num(s.readyT)} t</span>
                  </div>
                ))}
              </div>
            </Panel>
            <Panel title="Recently released" eyebrow="Trucks assigned by the dispatch desk">
              {o.released.length ? <Table cols={doneCols} rows={o.released} /> : <div className="faint small">No orders released yet.</div>}
            </Panel>
          </div>
          <FleetNote />
        </>}
      </PageState>
    </div>
  );
}

/** The old Loading and CCTV address: same page, one tab. The plant query parameter is kept. */
export default function DispatchLoading() {
  const { pathname, search } = useLocation();
  if (pathname === '/fleet/loading') {
    const sp = new URLSearchParams(search);
    if (!sp.get('plant')) sp.set('plant', 'MTP'); // the old tab opened on Mattampally; an explicit plant is kept as given
    return <Navigate to={{ pathname: '/fleet/orders', search: `?${sp}` }} replace />;
  }
  return <DispatchLoadingPage />;
}
