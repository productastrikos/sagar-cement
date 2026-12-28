// Sustainability, tab 4: process-control ideas. Deterministic rules over the simulated data that cut CO₂ or cost, each with
// its evidence, an ESTIMATED effect and a confidence. They recommend; nothing is applied from this page.
import React from 'react';
import { Link } from 'react-router-dom';
import { usePoll } from '../lib/live';
import { num } from '../lib/format';
import { Callout, PageHeader, Panel, PageState, FilterBar, PlantSelect, Stat, StatusChip, usePlantParam } from '../components/ui';
import { Est } from './common';

export default function Ideas() {
  const [plant, setPlant] = usePlantParam();
  const { data, error, reload } = usePoll('/sustainability/ideas', { plant }, 8000);
  return (
    <div className="page">
      <PageHeader title="Process-control ideas" subtitle="Suggestions that cut CO₂ or cost, from fixed rules over the simulated data · recommend only" />
      <FilterBar showReset={!!plant} onReset={() => setPlant('')}><PlantSelect value={plant} onChange={setPlant} /></FilterBar>
      <PageState data={data} error={error} reload={reload}>
        {data && <>
          <Callout tone="info" title="Recommend only">{data.note}</Callout>
          <Panel title={`${data.ideas.length} ideas`} eyebrow="Largest estimated effect first" actions={<><StatusChip tone="info">Together about ₹{num(data.totalLakh, 1)} lakh a month, estimated</StatusChip><Est /></>}>
            <div className="sx-ideas">
              {data.ideas.map((x) => (
                <article key={x.id} className="sx-idea">
                  <div className="sx-idea-head"><div><b>{x.title}</b><div className="faint small">{x.plantName} · {x.domain}</div></div><StatusChip tone="neutral">{x.confidence}% confidence</StatusChip></div>
                  <div><div className="bm-label">Evidence</div><ul>{x.evidence.map((e) => <li key={e}>{e}</li>)}</ul></div>
                  <div><div className="bm-label">What to do</div><div className="small" style={{ fontSize: 13 }}>{x.practice}</div></div>
                  <div className="sx-idea-foot">
                    <div className="sx-effects">
                      <Stat label="Estimated saving" value={`₹${num(x.effect.lakh, 1)} lakh`} sub="a month" tone="success" />
                      {x.effect.co2PerT != null && x.effect.co2PerT > 0 && <Stat label="Estimated CO₂ cut" value={`${num(x.effect.co2PerT, 1)} kg/t`} sub="of cement" />}
                      {x.effect.kwhPerT != null && x.effect.kwhPerT > 0 && <Stat label="Estimated power cut" value={`${num(x.effect.kwhPerT, 1)} kWh/t`} sub="of cement" />}
                    </div>
                    <div className="faint small" style={{ maxWidth: 420 }}>Basis: {x.basis} <Link to={`${x.route}?plant=${x.plant}`}>Open the related page</Link></div>
                  </div>
                </article>
              ))}
              {!data.ideas.length && <div className="faint small">No idea passes its rule right now.</div>}
            </div>
          </Panel>
        </>}
      </PageState>
    </div>
  );
}
