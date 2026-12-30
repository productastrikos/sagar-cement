// Sustainability, tab 2: waste management. Every stream carries figures: the totals come from the simulation (alternative fuel from the kiln
// heat share, by-products from the clinker factor, captive-plant ash from live power output) and are split by approximate planning shares.
// All of it is an estimate on simulated data, and says so.
import React from 'react';
import { usePoll } from '../lib/live';
import { num } from '../lib/format';
import { KpiRow } from '../components/Kpi';
import { PageHeader, Panel, PageState, FilterBar, PlantSelect, StatusChip, Progress, usePlantParam } from '../components/ui';
import { Est } from './common';

const pct = (v) => (v == null ? '—' : `${v}%`);
const sum = (rows, f) => rows.reduce((t, r) => t + (f(r) ?? 0), 0);
const statusTone = { normal: 'success', warning: 'warning', alarm: 'danger' };

export default function Waste() {
  const [plant, setPlant] = usePlantParam();
  const { data, error, reload } = usePoll('/sustainability/waste', { plant }, 8000);
  const plants = data?.plants || [];
  const one = plant ? plants[0] : null;
  const kilnPlants = plants.filter((p) => p.afrMix);
  const types = kilnPlants[0]?.afrMix || [];

  return (
    <div className="page">
      <PageHeader title="Waste management" subtitle="Waste used as fuel and raw material, kiln dust, bags, fly ash and slag, waste-heat recovery, stack emissions against limits, and wastewater · simulated data" />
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

          <Panel flush title="Dust and stack emissions against limits" eyebrow={one ? `${one.name} · every stack · simulated CEMS` : 'Worst stack at each plant · simulated CEMS · select a plant for every stack'} actions={<Est />}>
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

          <Panel flush title="Wastewater and water reuse" eyebrow={one ? one.name : 'All plants'} actions={<Est />}>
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

          <Panel flush title="Waste co-processed in the kiln, by type" eyebrow="Alternative fuel received and burned · tonnes a day" actions={<Est />}>
            <div className="table-wrap">
              <table className="app-table compact">
                <thead><tr><th>Plant</th>{types.map((t) => <th key={t.key} className="numeric" title={t.origin}>{t.label}</th>)}<th className="numeric">Total</th></tr></thead>
                <tbody>
                  {kilnPlants.map((p) => (
                    <tr key={p.id}>
                      <td><b>{p.name}</b></td>
                      {p.afrMix.map((m) => <td key={m.key} className="numeric">{num(m.tpd, 1)} <span className="faint small">({m.sharePct}%)</span></td>)}
                      <td className="numeric"><b>{num(p.afrTpd, 1)}</b></td>
                    </tr>
                  ))}
                  {kilnPlants.length > 1 && (
                    <tr className="row-total">
                      <td><b>All kiln plants</b></td>
                      {types.map((t, i) => <td key={t.key} className="numeric"><b>{num(sum(kilnPlants, (p) => p.afrMix[i].tpd), 1)}</b></td>)}
                      <td className="numeric"><b>{num(sum(kilnPlants, (p) => p.afrTpd), 1)}</b></td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="faint small" style={{ padding: '8px 14px' }}>{data.estimates.mix} Grinding units have no kiln, so they take no waste fuel.</div>
          </Panel>

          <Panel flush title="Kiln dust and used cement bags" eyebrow="Cement kiln dust returned or sent to disposal · bags packed and rejected" actions={<Est />}>
            <div className="table-wrap">
              <table className="app-table compact">
                <thead><tr><th>Plant</th><th className="numeric">Kiln dust made (t/day)</th><th className="numeric">Returned to the process (t/day)</th><th className="numeric">To disposal (t/day)</th><th className="numeric">Returned</th><th className="numeric">Bags packed a day</th><th className="numeric">Rejected a day</th><th className="numeric">Rejected bags (kg/day)</th></tr></thead>
                <tbody>{plants.map((p) => (
                  <tr key={p.id}>
                    <td><b>{p.name}</b></td>
                    {p.ckd ? <>
                      <td className="numeric">{num(p.ckd.generatedTpd, 1)}</td><td className="numeric">{num(p.ckd.recycledTpd, 1)}</td><td className="numeric">{num(p.ckd.disposedTpd, 2)}</td><td className="numeric">{pct(num(p.ckd.recyclePct, 1))}</td>
                    </> : <td className="faint" colSpan={4}>No kiln, so no kiln dust</td>}
                    <td className="numeric">{num(p.bags.packedPerDay, 0)} <span className="faint small">({p.bags.bagShare}% of cement)</span></td>
                    <td className="numeric">{num(p.bags.rejectedPerDay, 0)}</td><td className="numeric">{num(p.bags.rejectedKgPerDay, 0)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div className="faint small" style={{ padding: '8px 14px' }}>{data.estimates.ckd} {data.estimates.bags}</div>
          </Panel>

          <Panel flush title="Fly ash, slag and captive power plant ash" eyebrow="By-products ground into cement, and the ash the captive power plants make · tonnes a day" actions={<Est />}>
            <div className="table-wrap">
              <table className="app-table compact">
                <thead><tr><th>Plant</th><th className="numeric">By-products in cement</th><th className="numeric">Fly ash</th><th className="numeric">Slag</th><th className="numeric">Other</th><th className="numeric">Captive plant fly ash</th><th className="numeric">Fly ash bought in</th><th>Captive power plant</th></tr></thead>
                <tbody>{plants.map((p) => (
                  <tr key={p.id}>
                    <td><b>{p.name}</b></td>
                    <td className="numeric">{num(p.scmSplit.totalTpd, 0)}</td><td className="numeric">{num(p.scmSplit.flyAshTpd, 0)}</td><td className="numeric">{num(p.scmSplit.slagTpd, 0)}</td><td className="numeric">{num(p.scmSplit.otherTpd, 0)}</td>
                    <td className="numeric">{p.cppAsh.status === 'running' ? num(p.cppAsh.flyAshTpd, 1) : '—'}</td>
                    <td className="numeric">{num(p.scmSplit.boughtFlyAshTpd, 0)}</td>
                    <td className="small">{p.cppAsh.status === 'running'
                      ? <>{num(p.cppAsh.mw, 1)} MW running · {num(p.cppAsh.coalTpd, 0)} t coal/day · fly ash {num(p.cppAsh.flyAshTpd, 1)} t ({num(p.cppAsh.usedInCementTpd, 1)} t into own cement{p.cppAsh.toOthersTpd > 0.05 ? `, ${num(p.cppAsh.toOthersTpd, 1)} t to other users` : ''}), bottom ash {num(p.cppAsh.bottomAshTpd, 1)} t</>
                      : p.cppAsh.status === 'offline' ? <span className="faint">{p.cppAsh.ratedMw} MW installed, offline now</span> : <span className="faint">none installed</span>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div className="faint small" style={{ padding: '8px 14px' }}>{data.estimates.split} {data.estimates.cppAsh}</div>
          </Panel>
        </>}
      </PageState>
    </div>
  );
}
