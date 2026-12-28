// Sustainability, tab 3: the product quality already tracked (strength, free lime, BIS pass rate) next to CO₂ per tonne,
// so quality and sustainability are read together.
import React from 'react';
import { usePoll } from '../lib/live';
import { num } from '../lib/format';
import { KpiRow } from '../components/Kpi';
import { Loss, PageHeader, Panel, PageState, FilterBar, PlantSelect, StatusChip, usePlantParam } from '../components/ui';
import { Est } from './common';

const val = (c, dp = 1) => (c ? num(c.raw, dp) : '—');

export default function QualityOutput() {
  const [plant, setPlant] = usePlantParam();
  const { data, error, reload } = usePoll('/sustainability/quality', { plant }, 8000);
  return (
    <div className="page">
      <PageHeader title="Quality output" subtitle="Strength, free lime and BIS compliance read next to CO₂ per tonne · simulated data" />
      <FilterBar showReset={!!plant} onReset={() => setPlant('')}><PlantSelect value={plant} onChange={setPlant} /></FilterBar>
      <PageState data={data} error={error} reload={reload}>
        {data && <>
          <KpiRow cards={data.cards} cols={data.cards.length} />
          <Panel flush title="Quality and CO₂ side by side" eyebrow="The same KPIs as the Quality and Prediction pages" actions={<Est />}>
            <div className="table-wrap">
              <table className="app-table compact">
                <thead><tr><th>Plant</th><th className="numeric">CO₂ kg/t (est.)</th><th className="numeric">Clinker factor</th><th className="numeric">28-day strength MPa</th><th className="numeric">28-day pass rate %</th><th className="numeric">Free lime in spec %</th><th className="numeric">Strength above target MPa</th></tr></thead>
                <tbody>{data.plants.map((p) => (
                  <tr key={p.id}>
                    <td><b>{p.name}</b><div className="faint small">{p.type === 'integrated' ? 'Integrated' : 'Grinding'}</div></td>
                    <td className="numeric"><b>{p.co2.value}</b></td><td className="numeric">{val(p.clinkerFactor, 2)}</td>
                    <td className="numeric">{p.strength == null ? '—' : num(p.strength, 1)}</td><td className="numeric">{val(p.pass, 1)}</td>
                    <td className="numeric">{p.fcao ? val(p.fcao, 1) : <span className="faint" title="A grinding unit has no kiln">—</span>}</td>
                    <td className="numeric">{p.giveaway && p.giveaway.rag !== 'normal' ? <Loss title="Strength above the release target is clinker spent for nothing">{val(p.giveaway, 1)}</Loss> : val(p.giveaway, 1)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </Panel>
          <Panel title="Reading them together" eyebrow="Rule-based, from the table above" actions={<StatusChip tone="info">Simulated</StatusChip>}>
            <ul className="sx-read">{data.readings.map((r) => <li key={r}>{r}</li>)}</ul>
            <p className="sx-note" style={{ marginTop: 10 }}>{data.note}</p>
          </Panel>
        </>}
      </PageState>
    </div>
  );
}
