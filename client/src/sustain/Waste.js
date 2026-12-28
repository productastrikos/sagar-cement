// Sustainability, tab 2: waste management. What the simulation models is shown with its figures; what it does not model
// is shown as "Not modelled in this demo", never as a made-up number.
import React from 'react';
import { usePoll } from '../lib/live';
import { num } from '../lib/format';
import { KpiRow } from '../components/Kpi';
import { PageHeader, Panel, PageState, FilterBar, PlantSelect, StatusChip, Progress, usePlantParam } from '../components/ui';
import { Est, NotModelled } from './common';

const pct = (v) => (v == null ? '—' : `${v}%`);
const statusTone = { normal: 'success', warning: 'warning', alarm: 'danger' };

export default function Waste() {
  const [plant, setPlant] = usePlantParam();
  const { data, error, reload } = usePoll('/sustainability/waste', { plant }, 8000);
  const plants = data?.plants || [];
  const one = plant ? plants[0] : null;

  return (
    <div className="page">
      <PageHeader title="Waste management" subtitle="Alternative fuels and by-products used, waste-heat recovery, stack emissions against limits, and wastewater · simulated data" />
      <FilterBar showReset={!!plant} onReset={() => setPlant('')}><PlantSelect value={plant} onChange={setPlant} /></FilterBar>
      <PageState data={data} error={error} reload={reload}>
        {data && <>
          <KpiRow cards={data.cards} cols={data.cards.length} />
          <Panel flush title="Waste used as fuel or raw material" eyebrow="Alternative fuel burned and by-products ground into cement · tonnes a day" actions={<Est />}>
            <div className="table-wrap">
              <table className="app-table compact">
                <thead><tr><th>Plant</th><th className="numeric">Alt. fuel share of kiln heat</th><th className="numeric">Alternative fuel (t/day)</th><th className="numeric">Fly ash, slag and other by-products (t/day)</th><th>Waste-heat recovery</th></tr></thead>
                <tbody>{plants.map((p) => (
                  <tr key={p.id}>
                    <td><b>{p.name}</b></td>
                    <td className="numeric">{p.afShare == null ? <span className="faint" title="A grinding unit has no kiln">—</span> : pct(num(p.afShare, 1))}</td>
                    <td className="numeric">{p.afrTpd == null ? '—' : num(p.afrTpd, 1)}</td>
                    <td className="numeric">{num(p.scmTpd, 0)}</td>
                    <td>{p.whrs.status === 'installed' ? <>{num(p.whrs.mw, 1)} MW now · {num(p.whrs.shareOfElectricity, 1)}% of electricity <span className="faint small">· {num(p.whrs.mwhDay, 0)} MWh/day · avoids about {num(p.whrs.co2AvoidedKgPerDay / 1000, 0)} t CO₂/day</span></>
                      : p.whrs.status === 'planned' ? <span className="faint">{p.whrs.plannedMw} MW planned, not built</span> : <span className="faint">none installed</span>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div className="faint small" style={{ padding: '8px 14px' }}>{data.estimates.afr} {data.estimates.scm} Waste-heat figures come straight from the simulated power supply.</div>
          </Panel>

          <Panel flush title="Dust and stack emissions against limits" eyebrow={one ? `${one.name} · every stack` : 'Worst stack at each plant · select a plant for every stack'} actions={<StatusChip tone="info">Simulated CEMS</StatusChip>}>
            <div className="table-wrap">
              <table className="app-table compact">
                <thead><tr><th>{one ? 'Stack' : 'Plant'}</th><th className="numeric">Dust (PM) mg/Nm³</th><th className="numeric">% of {data.limits.pm} limit</th><th className="numeric">NOx mg/Nm³</th><th className="numeric">SO₂ mg/Nm³</th><th>Status</th></tr></thead>
                <tbody>
                  {(one ? one.stacks.map((k) => ({ key: k.id, name: k.name, k })) : plants.map((p) => ({ key: p.id, name: p.name, k: p.stacks.reduce((w, k) => (Math.max(k.pmPct, k.noxPct ?? 0, k.so2Pct ?? 0) > Math.max(w.pmPct, w.noxPct ?? 0, w.so2Pct ?? 0) ? k : w), p.stacks[0]), sub: null }))).map(({ key, name, k }) => (
                    <tr key={key}>
                      <td><b>{name}</b>{!one && <div className="faint small">{k.name}</div>}</td>
                      <td className="numeric">{num(k.pm, 1)}</td>
                      <td className="numeric"><span className="sx-bar"><Progress pct={k.pmPct} goodUp={false} /></span>{k.pmPct}%</td>
                      <td className="numeric">{k.nox == null ? <span className="faint" title="Only the kiln stack is monitored for NOx and SO₂">—</span> : <>{num(k.nox, 0)} <span className="faint small">({k.noxPct}% of {data.limits.nox})</span></>}</td>
                      <td className="numeric">{k.so2 == null ? '—' : <>{num(k.so2, 0)} <span className="faint small">({k.so2Pct}% of {data.limits.so2})</span></>}</td>
                      <td><StatusChip tone={statusTone[k.status] || 'neutral'}>{k.status}</StatusChip></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel flush title="Wastewater and water reuse" eyebrow={one ? one.name : 'All plants'} actions={<StatusChip tone="info">Simulated</StatusChip>}>
            <div className="table-wrap">
              <table className="app-table compact">
                <thead><tr><th>Plant</th><th className="numeric">Water used m³/t</th><th className="numeric">Water recycled</th><th>Zero liquid discharge</th><th>Treatment plants</th></tr></thead>
                <tbody>{plants.map((p) => (
                  <tr key={p.id}>
                    <td><b>{p.name}</b></td><td className="numeric">{num(p.water.specificM3t, 3)}</td><td className="numeric">{pct(num(p.water.reusePct, 1))}</td>
                    <td>{p.water.zld ? 'Yes' : 'No'}</td>
                    <td className="small">{p.water.streams.map((s) => <div key={s.id}>{s.name}: {s.loadPct}% of {s.capM3d} m³/d{s.bod != null ? ` · BOD ${num(s.bod, 1)} mg/L (limit ${s.limit})` : ''}</div>)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </Panel>

          <Panel title="What this demo does not model" eyebrow="Shown as not modelled, never as a number" actions={<NotModelled />}>
            <div className="sx-nm">{data.notModelled.map((x) => (
              <div key={x.key} className="sx-nm-item"><b>{x.label}</b><span className="small">{x.detail}</span><NotModelled /></div>
            ))}</div>
          </Panel>
        </>}
      </PageState>
    </div>
  );
}
