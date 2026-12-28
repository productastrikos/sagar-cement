// Trip lifecycle — each trip's stages from ordered to return, with how long every
// stage took (or is planned to take) and the delayed stage highlighted.
import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useFleetPoll } from './useFleetPoll';
import { useStudio } from '../lib/studio';
import { PLANT_NAME } from '../lib/format';
import { kpisSection, tableSection, textSection } from '../lib/doc';
import { Panel, PageHeader, PageState, Segmented, StatusChip, LossTag, usePlantParam } from '../components/ui';
import TruckDrawer from './TruckDrawer';
import { FleetBar, FleetNote } from './parts';
import { TripStatus, etaText, fmtDur } from './lib';

const STAGE_LABEL = ['Ordered', 'Assigned', 'Gate-in', 'Tare weigh', 'Loading', 'Gross weigh', 'Invoice & e-way', 'Gate-out', 'In transit', 'Delivered', 'Return'];

// Why a stage lost time. Only the tare stage has a modelled cause (the server says when a truck
// waited for a bay); for the others the simulation just makes the stage run long, so the text
// names the usual cause for that stage without claiming more than the data shows.
const DELAY_REASON = {
  ordered: 'order held at the desk',
  assigned: 'waiting for the driver to report',
  gate_in: 'queue at the gate',
  tare: 'waiting at the weighbridge',
  loading: 'loading ran slower than the planned rate',
  gross: 'queue at the weighbridge',
  invoice: 'invoice and e-way bill held up',
  gate_out: 'queue at the exit gate',
  delivered: 'unloading took longer than planned',
};

/** The stage that lost the most time, as one short line: "Tare weigh: 34 min (plan 12), waited for a free loading bay". */
function delayLine(t) {
  const hits = t.stages.filter((s) => s.delayed);
  if (!hits.length) return null;
  const planOf = (s) => s.expectedMin ?? s.plannedMin; // what the server's delay rule compared the time with
  const lost = (s) => (s.durationMin ?? 0) - (planOf(s) ?? 0);
  const worst = [...hits].sort((a, b) => lost(b) - lost(a))[0];
  const reason = worst.note || DELAY_REASON[worst.key] || 'ran longer than planned';
  const text = `${worst.label}: ${fmtDur(worst.durationMin)} (plan ${worst.state === 'active' && worst.key === 'in_transit' ? 'so far ' : ''}${fmtDur(planOf(worst))}), ${reason.charAt(0).toLowerCase()}${reason.slice(1)}${worst.state === 'active' ? ' — still running' : ''}`;
  return { text, more: hits.length - 1, loss: !!worst.note }; // a note means a truck waited for a free loading bay: waiting time is a loss
}

function TripRow({ t, now, onOpen }) {
  const line = delayLine(t); // a stage that ran long (informational)
  return (
    <li className={`lc-row${line ? ' is-delayed' : ''}`} onClick={() => onOpen(t.id)}>
      <div className="lc-id"><span className="mono lc-plate">{t.plate}</span><span className="faint small">{t.id}</span></div>
      <div className="lc-route">{t.origin.name} <span aria-hidden="true">→</span><span className="sr-only"> to </span> {t.dest.name}</div>
      <div className="lc-cargo"><span>{t.cargo}{t.kind === 'inbound' ? ' (inbound)' : ''}</span><span className="faint small nowrap">{t.loadedT.toFixed(1)} of {t.targetT.toFixed(1)} t</span></div>
      <div className="lc-chips">
        <StatusChip tone={t.stage.delayed ? 'warning' : 'info'}>{t.stage.label}</StatusChip>
        <TripStatus status={t.status} />
      </div>
      <div className="lc-eta"><span className="faint small">ETA</span> <span className="nowrap">{etaText(t, now)}</span></div>
      <button type="button" className="app-ghost-btn btn-sm lc-open" aria-label={`Details for ${t.plate}`} onClick={(e) => { e.stopPropagation(); onOpen(t.id); }}>Details</button>
      {line && <div className={`lc-delay${line.loss ? ' is-loss' : ''}`}>{line.text}{line.more > 0 ? ` · +${line.more} more delayed` : ''}{line.loss && <LossTag title="A truck waiting for a loading bay" />}</div>}
    </li>
  );
}

export default function Lifecycle() {
  const studio = useStudio();
  const [plant, setPlant] = usePlantParam('');
  const [chosen, setChosen] = useState(null); // null = the user has not picked yet, so the default applies
  const [stageIdx, setStageIdx] = useState(null);
  const [openId, setOpenId] = useState(null);
  const { data, error, reload } = useFleetPoll('/fleet/trips', { plant, state: 'all', stages: 1, limit: 30 });
  const now = data?.clock.min;

  const anyDelayed = useMemo(() => (data?.trips || []).some((t) => t.stages.some((s) => s.delayed)), [data]);
  const only = chosen ?? (anyDelayed ? 'delayed' : 'all');
  const fellBack = chosen == null && !anyDelayed;

  const trips = useMemo(() => {
    if (!data) return [];
    const delayedFirst = (t) => (t.stages.some((s) => s.delayed) ? 0 : 1);
    const sort = (l) => [...l].sort((a, b) => (a.status === 'closed') - (b.status === 'closed') || delayedFirst(a) - delayedFirst(b));
    if (stageIdx != null) return sort(data.trips.filter((t) => t.status !== 'closed' && t.stage.idx === stageIdx));
    return sort(data.trips.filter((t) => (only === 'delayed' ? t.stages.some((s) => s.delayed) : true)));
  }, [data, only, stageIdx]);
  const counts = data?.stageCounts || Array(11).fill(0); // counted by the server over every active trip, the same list the filter below draws from

  const download = () => studio.open({
    title: 'Fleet trip lifecycle', subtitle: `${plant ? PLANT_NAME[plant] : 'All six plants'} · stage by stage · simulated`,
    filters: [{ k: 'Plant', v: plant ? PLANT_NAME[plant] : 'All six plants' }, { k: 'Data', v: 'Simulated' }],
    sections: [
      kpisSection(STAGE_LABEL.map((l, i) => ({ label: l, value: String(counts[i]), unit: '', foot: 'trips at this stage' }))),
      tableSection('trips', 'Trips', ['Trip', 'Vehicle', 'Route', 'Stage', 'Delayed stages', { h: 'Loading min', num: true }],
        trips.map((t) => [t.id, t.plate, `${t.origin.name} → ${t.dest.name}`, t.stage.label, t.stages.filter((s) => s.delayed).map((s) => s.label).join(', ') || '—', t.stages[4].durationMin ?? '—'])),
      textSection('note', 'About this data', 'Simulated: fictional vehicles and drivers; stage times come from the fleet simulation.'),
    ],
  });

  return (
    <div className="page">
      <PageHeader title="Trip lifecycle" subtitle="Ordered, assigned, gate-in, weighing, loading, invoice, gate-out, in transit, delivered, return — and where each trip is losing time"
        actions={data && <button type="button" className="app-control-btn btn-md" onClick={download}><Download size={14} /> Download page</button>} />
      <FleetBar plant={plant} setPlant={setPlant} clock={data?.clock}>
        <label className="fb-field"><span className="app-label">Show</span>
          <Segmented label="Trips to show" value={only} onChange={(v) => { setChosen(v); setStageIdx(null); }} options={[{ value: 'all', label: 'All trips' }, { value: 'delayed', label: 'With a delayed stage' }]} /></label>
      </FleetBar>
      <PageState data={data} error={error} reload={reload}>
        {data && <>
          <Panel title="Where the trips are" eyebrow="Active trips by stage">
            <ol className="lc-funnel">
              {STAGE_LABEL.map((l, i) => (
                <li key={l} className={`${counts[i] ? 'has' : ''}${stageIdx === i ? ' is-picked' : ''}`}>
                  <button type="button" aria-pressed={stageIdx === i} aria-label={`${l}: ${counts[i]} trips. Show the trips at this stage`} onClick={() => setStageIdx(stageIdx === i ? null : i)}>
                    <b className="astk-numeric">{counts[i]}</b><span>{l}</span>
                  </button>
                </li>
              ))}
            </ol>
          </Panel>
          {stageIdx != null && (
            <div className="lc-note small" role="status">Showing the {trips.length} trip{trips.length === 1 ? '' : 's'} at <b>{STAGE_LABEL[stageIdx]}</b>.{' '}
              <button type="button" className="app-ghost-btn btn-sm" onClick={() => setStageIdx(null)}>Clear</button></div>
          )}
          {fellBack && stageIdx == null && <div className="lc-note small" role="status">No trip has a delayed stage right now, so all trips are shown.</div>}
          {trips.length === 0 && <Panel><div className="faint small">No trips match.</div></Panel>}
          {trips.length > 0 && <ul className="lc-rows" aria-label="Trips">{trips.map((t) => <TripRow key={t.id} t={t} now={now} onOpen={setOpenId} />)}</ul>}
          <FleetNote />
        </>}
      </PageState>
      {openId && <TruckDrawer tripId={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}
