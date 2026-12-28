// Plant benchmark: the six plants side by side, who is best and worst, what good looks like, and a what-if.
// Everything is simulated, every effect is an estimate, and all of it is computed on the server (see server/sim/benchmark.js).
import React, { useState } from 'react';
import { Check, Download } from 'lucide-react';
import { usePoll } from '../lib/live';
import { useStudio } from '../lib/studio';
import { useAuth } from '../lib/auth';
import { useKpi } from '../lib/kpi';
import { lockedPlantOf } from '../lib/access';
import { tableSection, textSection } from '../lib/doc';
import { Callout, Loss, PageHeader, Panel, PageState, StatusChip } from '../components/ui';
import WhatIf from '../components/WhatIf';
import '../styles/sustain.css';

const FIRST = 5; // good-looks-like entries shown before "Show all"

function Cell({ m, pid, own, onOpen }) {
  const c = m.cells[pid];
  const cls = `bm-c ${own ? 'bm-own' : ''} ${c?.best ? 'bm-is-best' : ''}`;
  if (!c) return <td className={cls}><span className="faint" title="This measure does not apply to a grinding unit, which has no kiln">—</span></td>;
  const val = <button type="button" className="bm-val" onClick={() => onOpen(m, pid, c)} aria-label={`${m.label} at ${pid}: ${c.display}. Open details`}>{c.display}</button>;
  return (
    <td className={cls}>
      <div className="bm-cell">
        {c.worst ? <Loss title="Furthest from the best plant in its group on this measure">{val}</Loss> : val}
        {c.best && <span className="bm-best-chip"><Check size={10} aria-hidden="true" />best</span>}
        {!c.best && /[1-9]/.test(c.gapDisplay) && <span className="bm-gap">{m.goodUp ? '−' : '+'}{c.gapDisplay} to best</span>}
      </div>
    </td>
  );
}

function Recommendation({ e, own }) {
  const unitTxt = e.unit ? ` ${e.unit}` : '';
  return (
    <article className={`bm-rec ${own ? 'is-own' : ''}`}>
      <div className="bm-rec-head">
        <div>
          <div className="bm-rec-title">{e.worst.name} vs {e.best.name}: {e.label}</div>
          <div className="bm-rec-sub">{e.worst.value}{unitTxt} against {e.best.value}{unitTxt} · gap {e.gap}{unitTxt} · compared within {e.groupLabel.toLowerCase()}</div>
        </div>
        <div className="bm-chips">{own && <StatusChip tone="accent">Your plant</StatusChip>}<StatusChip tone="info">Estimated</StatusChip></div>
      </div>
      {e.differs.length > 0 && (
        <div>
          <div className="bm-label">Operating parameters that differ</div>
          <div className="bm-chips">
            {e.differs.map((x) => (
              <span key={x.key} className={`bm-chip ${x.favours === 'best' ? 'is-good' : ''}`} title={x.favours === 'best' ? `${e.best.name} is better on this` : `${e.worst.name} is better on this`}>
                {x.label} <b>{x.worst}</b> vs <b>{x.best}</b>{x.unit ? ` ${x.unit}` : ''}
              </span>
            ))}
          </div>
        </div>
      )}
      {e.recommendations.length > 0 ? (
        <div className="stack" style={{ gap: 8 }}>
          <div className="bm-label">Recommendation: move {e.best.name}’s practice to {e.worst.name}{e.alsoFor.length ? ` (also behind the best: ${e.alsoFor.join(', ')})` : ''}</div>
          {e.recommendations.map((r) => (
            <div key={r.param} className="bm-action">
              <div>
                <div className="practice">{r.practice}</div>
                <div className="evidence">Evidence: {r.evidence}</div>
                {r.basis && <div className="basis">Basis: {r.basis}</div>}
              </div>
              <div className="bm-effect">
                {r.effect ? (<>
                  <span className="big">{r.effect.text}</span>
                  <span className="est">Estimated effect</span>
                  {r.effect.secondary.filter((s) => s.unit !== r.effect.unit).map((s) => <span key={s.unit} className="sec">{s.text}</span>)}
                </>) : <span className="sec">{r.effectNote}</span>}
                <span className="sec">{r.confidence}% confidence</span>
              </div>
            </div>
          ))}
        </div>
      ) : <div className="bm-nothing">{e.unexplained}</div>}
      {e.structural.length > 0 && (
        <details className="bm-details">
          <summary>Design differences between the two plants (not practices to copy)</summary>
          <div className="table-wrap"><table className="app-table compact"><thead><tr><th>Design</th><th>{e.worst.name}</th><th>{e.best.name}</th></tr></thead>
            <tbody>{e.structural.map((s) => <tr key={s.label}><td>{s.label}</td><td>{s.worst}</td><td>{s.best}</td></tr>)}</tbody></table></div>
        </details>
      )}
    </article>
  );
}

export default function Benchmark() {
  const studio = useStudio();
  const { user } = useAuth();
  const { openKpi } = useKpi();
  const own = lockedPlantOf(user); // a plant manager sees all six plants, with their own highlighted
  const [all, setAll] = useState(false);
  const { data, error, reload } = usePoll('/benchmark', null, 8000);

  const open = (m, pid, c) => openKpi({ id: m.id, label: m.label, unit: m.unit, value: c.display, rag: c.rag, filters: { plant: pid }, foot: '' });
  const plants = data?.plants || [];
  const integrated = plants.filter((p) => p.type === 'integrated');
  const grinding = plants.filter((p) => p.type !== 'integrated');
  const ordered = (list) => (own ? [...list].sort((a, b) => (b.worst.id === own) - (a.worst.id === own)) : list);
  const recs = data ? ordered(data.goodLooksLike) : [];
  const withRec = recs.filter((e) => e.recommendations.length);
  const shown = all ? recs : withRec.slice(0, FIRST);

  const download = () => studio.open({
    title: 'Plant benchmark', subtitle: 'Six plants side by side · simulated data · effects are estimates', filters: [{ k: 'Scope', v: 'All six plants' }, { k: 'Basis', v: 'Simulated · estimated' }],
    sections: [
      tableSection('matrix', 'Plant comparison', ['Measure', ...plants.map((p) => p.name)], data.measures.map((m) => [`${m.label}${m.unit ? ` (${m.unit})` : ''}`, ...plants.map((p) => { const c = m.cells[p.id]; return c ? `${c.display}${c.best ? ' (best)' : ''}${c.worst ? ' (worst)' : ''}` : '—'; })])),
      tableSection('good', 'What good looks like (estimated)', ['Measure', 'Plant', 'Best plant', 'Practice to copy', 'Estimated effect', 'Confidence'],
        data.goodLooksLike.flatMap((e) => (e.recommendations.length ? e.recommendations.map((r) => [e.label, `${e.worst.name} ${e.worst.value}`, `${e.best.name} ${e.best.value}`, r.practice, r.effect ? r.effect.text : r.effectNote, `${r.confidence}%`]) : [[e.label, `${e.worst.name} ${e.worst.value}`, `${e.best.name} ${e.best.value}`, e.unexplained, '—', '—']]))),
      textSection('note', 'About this data', data.basis),
    ],
  });

  return (
    <div className="page">
      <PageHeader title="Plant benchmark" subtitle="Six plants side by side: who is best, who is furthest behind, and what the best plant does differently · simulated data"
        actions={data && <button type="button" className="app-control-btn btn-md" onClick={download}><Download size={14} /> Download page</button>} />
      <PageState data={data} error={error} reload={reload}>
        {data && <>
          <Panel flush title="Plant comparison" eyebrow="Live · the same figures as the Multisite overview and the Energy page" actions={<StatusChip tone="info">Simulated</StatusChip>}>
            <div className="table-wrap">
              <table className="app-table bm-table">
                <caption className="sr-only">Six plants against the key measures. The best plant in each group is marked best; the plant furthest from it is marked as a loss.</caption>
                <thead>
                  <tr>
                    <th className="bm-mlabel" rowSpan={2}>Measure</th>
                    <th className="bm-group" colSpan={integrated.length}>{data.groups.integrated}</th>
                    <th className="bm-group" colSpan={grinding.length}>{data.groups.grinding}</th>
                  </tr>
                  <tr>{[...integrated, ...grinding].map((p) => (
                    <th key={p.id} className={`bm-plant ${own === p.id ? 'bm-own' : ''}`} scope="col">{p.name}{own === p.id && <span className="small faint">your plant</span>}</th>
                  ))}</tr>
                </thead>
                <tbody>
                  {data.measures.map((m) => (
                    <tr key={m.id}>
                      <th scope="row" className="bm-mlabel">{m.label}{m.unit ? <span className="faint small"> {m.unit}</span> : null}
                        <span className="faint small">{m.goodUp ? 'higher is better' : 'lower is better'}{m.peer === 'type' ? ' · compared within each type' : ''}{m.integratedOnly ? ' · integrated plants only' : ''}</span></th>
                      {[...integrated, ...grinding].map((p) => <Cell key={p.id} m={m} pid={p.id} own={own === p.id} onOpen={open} />)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="bm-legend">
              <span><i className="bm-sw" />Best in its group</span>
              <span><Loss tag title="Furthest from the best plant in its group">Furthest behind</Loss></span>
              <span className="small">A plant is marked only when the gap is bigger than noise. Grinding units make no clinker, so energy, cost and CO₂ per tonne compare integrated with integrated and grinding with grinding. Select a value to open its details.</span>
            </div>
          </Panel>

          <Panel title="What good looks like" eyebrow="AI · fixed rules over the simulated data · each effect is an estimate"
            actions={<StatusChip tone="info">{withRec.length} with a recommendation</StatusChip>}>
            <p className="sx-note" style={{ marginBottom: 12 }}>For each measure, the furthest-behind plant is set against the best in its group. The page lists which operating parameters differ, and recommends moving the best plant’s practice across only where the data supports it. Recommendations are not applied by this page and are not added to the AI advisory ledger.</p>
            <div className="bm-recs">
              {shown.map((e) => <Recommendation key={`${e.measure}-${e.group}`} e={e} own={own === e.worst.id} />)}
              {!shown.length && <div className="bm-nothing">No gap between plants is large enough to act on right now.</div>}
            </div>
            {recs.length > shown.length || all ? (
              <div className="bm-more"><button type="button" className="app-control-btn btn-md" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${recs.length} gaps, including ones the data cannot explain`}</button></div>
            ) : null}
          </Panel>

          <WhatIf />
          <Callout tone="info" title="How to read this page">{data.basis}</Callout>
        </>}
      </PageState>
    </div>
  );
}
