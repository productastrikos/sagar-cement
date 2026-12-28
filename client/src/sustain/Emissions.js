// Sustainability, tab 1: CO₂ per tonne of cement by plant (estimated), alternative fuel share, thermal and electrical energy, trend.
import React from 'react';
import { Download } from 'lucide-react';
import { usePoll } from '../lib/live';
import { useStudio } from '../lib/studio';
import { useTokens } from '../lib/tokens';
import { num } from '../lib/format';
import { kpisSection, tableSection, textSection, trendSection, plantFilter } from '../lib/doc';
import { PLANT_NAME } from '../lib/format';
import { KpiRow } from '../components/Kpi';
import { KpiTrend } from '../components/factory';
import { SeriesChart, Legend, fmtNum } from '../components/charts';
import { PageHeader, Panel, PageState, FilterBar, PlantSelect, usePlantParam } from '../components/ui';
import { Est } from './common';

const PARTS = [['Calcination', 'app-series-1'], ['Kiln fuel', 'app-warning'], ['Electricity', 'app-teal']];

export default function Emissions() {
  const t = useTokens();
  const studio = useStudio();
  const [plant, setPlant] = usePlantParam();
  const { data, error, reload } = usePoll('/sustainability/emissions', { plant }, 8000);
  const chart = (data?.plants || []).map((p) => ({ plant: p.name, Calcination: p.parts.calcination, 'Kiln fuel': p.parts.fuel, Electricity: p.parts.power }));
  const series = PARTS.map(([k, c]) => ({ key: k, name: k, type: 'bar', colorKey: c }));

  const download = () => studio.open({
    title: 'Sustainability: emissions and fuel', subtitle: 'Estimated CO₂ per tonne of cement · simulated data', filters: plantFilter(plant, PLANT_NAME[plant]),
    sections: [
      kpisSection(data.cards),
      tableSection('plants', 'CO₂ per tonne by plant (estimated)', ['Plant', { h: 'Estimated kg/t', num: true }, { h: 'Energy page Scope 1+2 kg/t', num: true }, { h: 'Clinker factor', num: true }, { h: 'Alternative fuel %', num: true }, { h: 'SHC kcal/kg', num: true }, { h: 'SEC kWh/t', num: true }],
        data.plants.map((p) => [p.name, p.co2, p.reported, p.clinkerFactor, p.afShare ?? '—', p.shc ?? '—', p.sec])),
      trendSection('co2', 'CO₂ per tonne (estimated), 1 year', data.trend.co2, 0, undefined, { y: 'CO₂ per tonne of cement (kg/t), estimated' }),
      textSection('how', 'How this is estimated', `${data.method.formula} ${data.method.notes.join(' ')}`),
    ],
  });

  return (
    <div className="page">
      <PageHeader title="Emissions and fuel" subtitle="Estimated CO₂ per tonne of cement from clinker factor, kiln fuel mix and the power mix · simulated data"
        actions={data && <button type="button" className="app-control-btn btn-md" onClick={download}><Download size={14} /> Download page</button>} />
      <FilterBar showReset={!!plant} onReset={() => setPlant('')}><PlantSelect value={plant} onChange={setPlant} /></FilterBar>
      <PageState data={data} error={error} reload={reload}>
        {data && <>
          <KpiRow cards={data.cards} cols={data.cards.length} />
          <Panel title="CO₂ per tonne of cement" eyebrow={`Estimated · stacked by source · FY27 target ${data.target.fy27} ${data.target.unit}`} actions={<><Legend items={PARTS.map(([k, c]) => ({ kind: 'dot', color: t[c], label: k }))} /><Est /></>}>
              <SeriesChart data={chart} xKey="plant" series={series} t={t} stacked fmt={fmtNum(0)} height={250} xLabel="Plant" yLabel="CO₂ per tonne of cement (kg/t), estimated" />
            </Panel>
            <Panel flush title="By plant" eyebrow="Estimate beside the Energy page’s reported Scope 1+2" actions={<Est />}>
              <div className="table-wrap">
                <table className="app-table compact">
                  <thead><tr><th>Plant</th><th className="numeric">Estimated kg/t</th><th className="numeric">Reported kg/t</th><th className="numeric">Clinker factor</th><th className="numeric">Alt. fuel %</th><th className="numeric">SHC kcal/kg</th><th className="numeric">SEC kWh/t</th><th className="numeric">kg CO₂/kWh</th></tr></thead>
                  <tbody>{data.plants.map((p) => (
                    <tr key={p.id}>
                      <td><b>{p.name}</b><div className="faint small">{p.type === 'integrated' ? 'Integrated' : `Grinding · clinker from ${p.clinkerSource}`}</div></td>
                      <td className="numeric"><b>{num(p.co2, 0)}</b></td><td className="numeric faint">{num(p.reported, 0)}</td>
                      <td className="numeric">{num(p.clinkerFactor, 2)}</td><td className="numeric">{p.afShare == null ? '—' : num(p.afShare, 1)}</td>
                      <td className="numeric">{p.shc == null ? '—' : num(p.shc, 0)}</td><td className="numeric">{num(p.sec, 1)}</td><td className="numeric">{num(p.kgCo2PerKwh, 2)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </Panel>
          <div className="split-wide">
            <Panel title="CO₂ per tonne, trend" eyebrow="1 year · forecast with its 95% range" actions={<Est />}><KpiTrend series={data.trend.co2} label="CO₂ per tonne (est.)" unit="kg/t" dp={0} t={t} /></Panel>
            {data.trend.af
              ? <Panel title="Alternative fuel share, trend" eyebrow="1 year · integrated plants"><KpiTrend series={data.trend.af} label="Alternative fuel share" unit="%" dp={1} t={t} /></Panel>
              : <Panel title="Alternative fuel share"><div className="faint small">A grinding unit has no kiln, so it burns no alternative fuel. Its CO₂ is the clinker it buys in plus its power.</div></Panel>}
          </div>
          <Panel title="How this is estimated" eyebrow="Factors in use · approximate planning values, not audited figures" actions={<Est />}>
            <p className="sx-formula">{data.method.formula}</p>
            <div className="table-wrap">
              <table className="app-table compact">
                <thead><tr><th>Factor</th><th className="numeric">Value</th><th>Unit</th></tr></thead>
                <tbody>{data.method.factors.map((f) => <tr key={f.label}><td>{f.label}</td><td className="numeric">{num(f.value, f.value < 5 ? 2 : 0)}</td><td className="faint">{f.unit}</td></tr>)}</tbody>
              </table>
            </div>
            <ul className="sx-list">{data.method.notes.map((n) => <li key={n}>{n}</li>)}</ul>
          </Panel>
        </>}
      </PageState>
    </div>
  );
}
