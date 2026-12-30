// Live tracking — KPI row, the simulated map with moving trucks, and the trip table.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { useFleetPoll } from './useFleetPoll';
import { useStudio } from '../lib/studio';
import { get } from '../lib/api';
import { PLANT_NAME } from '../lib/format';
import { kpisSection, tableSection, textSection } from '../lib/doc';
import { KpiRow } from '../components/Kpi';
import { Table } from '../components/factory';
import { PageHeader, Panel, PageState, Segmented, StatusChip, usePlantParam } from '../components/ui';
import TruckMap from './TruckMap';
import LanePanel from './LanePanel';
import TruckDrawer from './TruckDrawer';
import { FleetBar, FleetNote } from './parts';
import { RISK, SimChip, etaText, fmtSim } from './lib';

const LEGEND = [['on_time', 'On time'], ['at_risk', 'At risk'], ['late', 'Late'], ['returning', 'Returning'], ['delivered', 'Delivered']];

export default function LiveTracking() {
  const studio = useStudio();
  const [plant, setPlant] = usePlantParam('');
  const [show, setShow] = useState('active');
  const [openId, setOpenId] = useState(null);
  const [lane, setLane] = useState(null); // the selected route on the map (a lane id such as MTP>HYD)
  const [truck, setTruck] = useState(null); // the truck that was clicked, highlighted on its route
  const [tripLane, setTripLane] = useState(null); // "View trips": the trip table below shows this lane only
  const tableRef = useRef(null);
  const { data, error, reload } = useFleetPoll('/fleet', { plant });
  const close = useCallback(() => setOpenId(null), []);
  const now = data?.clock.min;

  // Active = every trip that has not closed (the same set as the active-trips count, the stage counters and the map). "At risk or late" = status at_risk or late.
  // "View trips" on a route: every trip on that lane in the last 24 fleet hours, the same window as the lane panel's "Recorded trips". Trips still running come
  // from the overview (this tick, like everything on the page); the completed ones are fetched once, as they no longer change.
  const [laneDone, setLaneDone] = useState(null);
  useEffect(() => {
    if (!tripLane) { setLaneDone(null); return undefined; }
    let live = true;
    get('/fleet/trips', { plant, state: 'done', limit: 300 }).then((r) => { if (live) setLaneDone(r.trips.filter((t) => t.lane === tripLane)); }).catch(() => {});
    return () => { live = false; };
  }, [tripLane, plant, data?.counts?.activeTrips]);
  const rows = useMemo(() => {
    if (!data) return [];
    const keep = (t) => (show === 'active' ? t.status !== 'closed' : show === 'risk' ? ['late', 'at_risk'].includes(t.status) : true);
    if (!tripLane) return data.trips.filter(keep);
    const since = data.clock.min - 1440;
    const live = data.trips.filter((t) => t.lane === tripLane && t.status !== 'closed');
    const done = (laneDone || data.trips.filter((t) => t.lane === tripLane && t.status === 'closed')).filter((t) => t.departedAt != null && t.departedAt >= since);
    return [...live, ...done].filter(keep);
  }, [data, show, tripLane, laneDone]);
  const laneRow = data && lane ? data.routes.find((r) => r.id === lane) : null; // a lane that left the data (plant filter changed) is no selection
  const tripLaneRow = data && tripLane ? data.routes.find((r) => r.id === tripLane) : null;
  const pickTruck = useCallback((id, laneId) => { setTruck(id); setLane(laneId); }, []);
  const pickLane = useCallback((id) => { setLane(id); setTruck(null); }, []);
  const clearSelection = useCallback(() => { setLane(null); setTruck(null); setTripLane(null); }, []);
  const viewTrips = useCallback((id) => { setTripLane(id); setShow('all'); requestAnimationFrame(() => tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })); }, []);

  const download = () => studio.open({
    title: 'Fleet live tracking', subtitle: `${plant ? PLANT_NAME[plant] : 'All six plants'} · simulated routes and positions · fleet clock ${fmtSim(now, now)}`,
    filters: [{ k: 'Plant', v: plant ? PLANT_NAME[plant] : 'All six plants' }, { k: 'Data', v: 'Simulated' }],
    sections: [
      kpisSection(data.cards),
      tableSection('trips', 'Trips', ['Trip', 'Vehicle', 'Driver', 'Cargo', { h: 'Loaded t', num: true }, 'Destination', 'Stage', 'ETA', 'Delay risk'],
        rows.map((t) => [t.id, t.plate, t.driver.name, t.cargo, t.loadedT.toFixed(1), t.dest.name, t.stage.label, etaText(t, now), RISK[t.delayRisk].label])),
      textSection('note', 'About this data', 'Simulated: fictional vehicles, drivers, plates and phone numbers; routes and positions are not real roads or GPS.'),
    ],
  });

  const cols = [
    { h: 'Vehicle', render: (t) => <button type="button" className="link-btn" onClick={(e) => { e.stopPropagation(); setOpenId(t.id); }}><b className="mono">{t.plate}</b>{' '}<span className="faint small">{t.vehicleId}</span></button> },
    { h: 'Driver', render: (t) => t.driver.name },
    { h: 'Cargo', render: (t) => <>{t.cargo}<span className="faint small"> {t.kind === 'inbound' ? 'inbound' : t.pack.toLowerCase()}</span></> },
    { h: 'Loaded t', num: true, render: (t) => `${t.loadedT.toFixed(1)} / ${t.targetT.toFixed(1)}` },
    { h: 'Destination', render: (t) => <>{t.dest.name}<span className="faint small"> {t.km ? `${Math.round(t.km)} km` : ''}</span></> },
    { h: 'Stage', render: (t) => <>{t.stage.label}{t.stage.delayed && <StatusChip tone="warning">delayed</StatusChip>}</> },
    { h: 'ETA', render: (t) => etaText(t, now) },
    { h: 'Delay risk', render: (t) => (t.stage.idx >= 9 ? <span className="faint">—</span> : <StatusChip tone={RISK[t.delayRisk].tone}>{RISK[t.delayRisk].label}</StatusChip>) },
  ];

  return (
    <div className="page">
      <PageHeader title="Live tracking" subtitle="Where every truck is, when it arrives and whether it will be late — cement out, materials in"
        actions={data && <button type="button" className="app-control-btn btn-md" onClick={download}><Download size={14} /> Download page</button>} />
      <FleetBar plant={plant} setPlant={setPlant} clock={data?.clock} />
      <PageState data={data} error={error} reload={reload}>
        {data && <>
          <KpiRow cards={data.cards.slice(0, 4)} cols={4} />
          <KpiRow cards={data.cards.slice(4)} cols={5} />
          <Panel title="Live map" eyebrow="Estimated road routes · simulated trucks" bodyClass="tm-body"
            actions={<SimChip />}>
            <div className="tm-layout">
              <div className="truck-map">
                <TruckMap data={data} laneId={laneRow ? laneRow.id : null} truckId={laneRow ? truck : null} onPickTruck={pickTruck} onPickLane={pickLane} />
                <span className="tm-badge">Simulated trucks on estimated road routes. No GPS feed.</span>
                <div className="tm-legend" aria-label="Map legend">
                  <span className="tm-leg-h">Trucks</span>
                  {LEGEND.map(([k, label]) => <span key={k} className="tm-leg-i"><i className={`tm-leg-dot s-${k}`} />{label}</span>)}
                  <span className="tm-leg-h">Routes</span>
                  <span className="tm-leg-i"><i className="tm-leg-line" />Thicker line = more trips in the last 24 fleet hours</span>
                  <span className="tm-leg-i"><i className="tm-leg-line is-sel" />Selected route</span>
                </div>
              </div>
              <LanePanel data={data} laneId={laneRow ? laneRow.id : null} truckId={truck} onPickLane={pickLane} onOpenTrip={setOpenId} onViewTrips={viewTrips} onClear={clearSelection} />
            </div>
            <p className="faint small tm-foot">{data.counts.activeTrips} active trips ({data.counts.onMap} on the map, {data.counts.atPlant} at a plant) · {data.counts.onTrip} of {data.counts.vehicles} vehicles on a trip · {data.counts.idle} idle · {data.counts.maintenance} in the workshop. Select a truck for its driver, load and ETA.</p>
          </Panel>
          <div ref={tableRef} className="tm-anchor" />
          <Panel title="Trips" eyebrow={`${rows.length} shown · soonest risk first${tripLaneRow ? ` · ${tripLaneRow.toKind === 'source' ? `${tripLaneRow.toName} to ${tripLaneRow.plantName}` : `${tripLaneRow.plantName} to ${tripLaneRow.toName}`}` : ''}`}
            actions={<>{tripLaneRow && <button type="button" className="app-ghost-btn btn-sm" onClick={() => setTripLane(null)}>Showing one route · show all</button>}<Segmented label="Show trips" value={show} onChange={setShow} options={[{ value: 'active', label: 'Active' }, { value: 'risk', label: 'At risk or late' }, { value: 'all', label: 'Include completed' }]} /></>}>
            {rows.length ? <Table cols={cols} rows={rows} onRow={(t) => setOpenId(t.id)} rowClass={(t) => (t.status === 'late' ? 'row-late' : '')} />
              : <div className="faint small">{tripLaneRow ? 'No trips on this route match.' : 'No trips match. Everything is on time.'}</div>}
          </Panel>
          <FleetNote />
        </>}
      </PageState>
      {openId && <TruckDrawer tripId={openId} onClose={close} />}
    </div>
  );
}
