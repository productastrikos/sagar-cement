// AI impact ledger: what the advisory engine has found and what people have
// approved, per plant, engine and domain. Every ₹ figure is an estimate.
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, IndianRupee } from 'lucide-react';
import { usePoll } from '../lib/live';
import { useStudio } from '../lib/studio';
import { fmtAgo, num } from '../lib/format';
import { barSection, kpisSection, tableSection, textSection } from '../lib/doc';
import { KpiRow } from '../components/Kpi';
import { Callout, Loss, PageHeader, Panel, PageState, SimHistoryChip, Stat, StatusChip } from '../components/ui';
import { SimNote, Table } from '../components/factory';

const lakh = (v) => num(v, 1);
const PROOF_TONE = { recovered: 'success', recovering: 'info', waiting: 'neutral', steady: 'success' };
const PROOF_WORD = { recovered: 'Recovered', recovering: 'Recovering', waiting: 'No change yet', steady: 'Holding' };
const BAR = { open: 'var(--app-warning)', approved: 'var(--app-success)' };

/** Open and approved ₹ as two stacked bars on one track, scaled to the largest row. */
function SplitBar({ open, approved, max }) {
  const w = (v) => `${(v / Math.max(0.1, max)) * 100}%`;
  return (
    <span className="stage-bar" role="img" aria-label={`${lakh(approved)} lakh approved, ${lakh(open)} lakh open`} style={{ display: 'flex' }}>
      <span className="stage-fill" style={{ width: w(approved), background: BAR.approved }} />
      <span className="stage-fill" style={{ width: w(open), background: BAR.open }} />
    </span>
  );
}

export function SplitRows({ rows, labelKey }) {
  const max = Math.max(0.1, ...rows.map((r) => r.totalLakh));
  return (
    <div className="stack" style={{ gap: 8 }}>
      {rows.map((r) => (
        <div key={r[labelKey]} className="stage-row" style={{ gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1fr) 64px' }}>
          <span title={r[labelKey]}>{r[labelKey]}</span>
          <SplitBar open={r.openLakh} approved={r.approvedLakh} max={max} />
          <span className="stage-n">{lakh(r.totalLakh)}</span>
        </div>
      ))}
      <div className="faint small row" style={{ gap: 12 }}>
        <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: BAR.approved, marginRight: 5 }} />Approved</span>
        <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: BAR.open, marginRight: 5 }} />Open</span>
        <span>₹ lakh a month, estimated</span>
      </div>
    </div>
  );
}

export default function Impact() {
  const navigate = useNavigate();
  const studio = useStudio();
  const { data, error, reload } = usePoll('/impact');
  const top = data ? [...data.domains].sort((a, b) => b.totalLakh - a.totalLakh)[0] : null;
  const clear = data ? data.plants.filter((p) => p.openLakh < 0.05 && p.approvedLakh > 0) : [];

  const download = () => studio.open({
    title: 'AI impact ledger', subtitle: 'Estimated ₹ found and approved by the advisory engine', filters: [{ k: 'Scope', v: 'All six plants' }, { k: 'Basis', v: 'Simulated · estimated monthly impact' }],
    sections: [
      kpisSection([
        { label: 'Found (open + approved)', value: `₹${lakh(data.fleet.totalLakh)} lakh/mo`, sub: 'estimated' },
        { label: 'Approved (applied)', value: `₹${lakh(data.fleet.approvedLakh)} lakh/mo`, sub: 'estimated' },
        { label: 'Still open', value: `₹${lakh(data.fleet.openLakh)} lakh/mo`, sub: 'estimated' },
        { label: 'Found per tonne of cement', value: `₹${data.fleet.perTFound}/t`, sub: `${num(data.fleet.cementTpd)} TPD, estimated` },
      ]),
      tableSection('plants', 'By plant (₹ lakh a month, estimated)', ['Plant', { h: 'Open', num: true }, { h: 'Approved', num: true }, { h: 'Found', num: true }, { h: '₹/t found', num: true }, { h: '₹/t approved', num: true }, { h: 'Cement TPD', num: true }],
        [...data.plants.map((p) => [p.plantName, lakh(p.openLakh), lakh(p.approvedLakh), lakh(p.totalLakh), p.perTFound, p.perTApproved, num(p.cementTpd)]),
          ['Fleet', lakh(data.fleet.openLakh), lakh(data.fleet.approvedLakh), lakh(data.fleet.totalLakh), data.fleet.perTFound, data.fleet.perTApproved, num(data.fleet.cementTpd)]]),
      barSection('domains', 'Found by domain (₹ lakh a month, estimated)', data.domains.map((d) => ({ key: d.key, label: d.label, value: d.totalLakh })), 1, { x: '₹ lakh per month (estimated)', y: 'Domain' }),
      tableSection('engines', 'By model / engine (₹ lakh a month, estimated)', ['Engine', { h: 'Advisories', num: true }, { h: 'Open', num: true }, { h: 'Approved', num: true }],
        data.engines.map((e) => [e.engine, e.n, lakh(e.openLakh), lakh(e.approvedLakh)])),
      tableSection('applied', 'Approved actions', ['Advisory', 'Plant', 'Domain', 'Engine', { h: '₹ lakh (est.)', num: true }, 'Applied'], data.applied.map((a) => [a.title, a.plantName, a.domain, a.engine, `${lakh(a.approvedLakh)}${a.oneOff ? ' one-off' : '/mo'}`, fmtAgo(a.appliedAt)])),
      textSection('oneoff', 'Predictive maintenance (one-off)', `Avoided breakdown cost, simulated / estimated: ₹${lakh(data.oneOff.openLakh)} lakh open, ₹${lakh(data.oneOff.approvedLakh)} lakh approved. Not included in the monthly totals above.`),
      textSection('note', 'About these figures', data.estimated),
    ],
  });

  return (
    <div className="page">
      <PageHeader title="AI impact" subtitle={<><IndianRupee size={12} /> What the advisory engine has found, and what people have approved. Simulated, estimated monthly figures.</>}
        actions={data && <button type="button" className="app-control-btn btn-md" onClick={download}><Download size={14} /> Download page</button>} />
      <PageState data={data} error={error} reload={reload}>
        {data && <>
          <KpiRow cards={data.cards} cols={3} />
          <div className="stat-grid cols-5">
            <Stat label="Found (open + approved)" value={`₹${lakh(data.fleet.totalLakh)} lakh`} sub="per month · simulated / estimated" />
            <Stat label="Actions applied" value={data.fleet.appliedActions} sub={<>{`on ${data.fleet.appliedEntries} advisor${data.fleet.appliedEntries === 1 ? 'y' : 'ies'}${data.fleet.earlierActions ? ` · ${data.fleet.appliedActions - data.fleet.earlierActions} today, ${data.fleet.earlierActions} on earlier days` : ''} · simulated`}{data.fleet.earlierActions > 0 && <div style={{ marginTop: 4 }}><SimHistoryChip /></div>}</>} />
            <Stat label="Approved (applied)" value={`₹${lakh(data.fleet.approvedLakh)} lakh`} tone="success" sub={<>per month · simulated / estimated{data.fleet.earlierLakh > 0 && <div style={{ marginTop: 4 }}><SimHistoryChip title={`₹${lakh(data.fleet.earlierLakh)} lakh of this is the simulated earlier history the demo starts with.`} /></div>}</>} />
            <Stat label="Still open" value={data.fleet.openLakh > 0 ? <Loss title="₹ still at risk each month: found, not yet approved">₹{lakh(data.fleet.openLakh)} lakh</Loss> : `₹${lakh(data.fleet.openLakh)} lakh`} sub="per month · simulated / estimated" />
            <Stat label="Found per tonne of cement" value={`₹${data.fleet.perTFound}`} sub={`₹${data.fleet.perTApproved}/t approved · ${num(data.fleet.cementTpd)} TPD output`} />
          </div>
          {data.oneOff.n > 0 && (
            <Callout tone="advisory" title="Predictive maintenance · one-off avoided breakdown cost">
              ₹{lakh(data.oneOff.openLakh)} lakh open · ₹{lakh(data.oneOff.approvedLakh)} lakh approved (simulated / estimated). {data.oneOff.items.map((i) => `${i.title} at ${i.plantName}`).join('; ')}. Kept out of the monthly totals and ₹ per tonne.
            </Callout>
          )}
          <Panel flush title="By plant and fleet" eyebrow="₹ lakh a month, estimated · ₹ per tonne uses live cement output" actions={data.fleet.earlierLakh > 0 ? <SimHistoryChip title="The approved and found columns include the simulated earlier history the demo starts with." /> : undefined}>
            <Table rowKey="plant" onRow={(r) => r.plant !== 'FLEET' && navigate(`/advisory?plant=${r.plant}`)}
              cols={[
                { h: 'Plant', render: (r) => r.plantName },
                { h: 'Open ₹ lakh', num: true, render: (r) => (r.openLakh > 0 ? <Loss title="₹ still at risk each month">{lakh(r.openLakh)}</Loss> : lakh(r.openLakh)) },
                { h: 'Approved ₹ lakh', num: true, render: (r) => lakh(r.approvedLakh) },
                { h: 'Found ₹ lakh', num: true, render: (r) => lakh(r.totalLakh) },
                { h: '₹/t found', num: true, render: (r) => r.perTFound },
                { h: '₹/t approved', num: true, render: (r) => r.perTApproved },
                { h: 'Cement TPD', num: true, render: (r) => num(r.cementTpd) },
              ]}
              rows={[...data.plants, { plant: 'FLEET', plantName: 'Fleet', ...data.fleet }]} />
          </Panel>
          <div className="split is-even">
            <Panel title="By model / engine" eyebrow="Which part of S!aP found it">
              <SplitRows rows={data.engines.map((e) => ({ ...e, label: e.engine }))} labelKey="label" />
            </Panel>
            <Panel title="By domain" eyebrow="Quality, energy, process, utilities and data">
              <SplitRows rows={data.domains} labelKey="label" />
              <div className="adv-why" style={{ margin: '16px 0 6px' }}>Reading this</div>
              <ul className="evidence-list">
                {top && <li><span>{top.label} is the biggest source: ₹{lakh(top.totalLakh)} lakh a month, {Math.round((top.totalLakh / Math.max(0.1, data.fleet.totalLakh)) * 100)}% of everything found.</span></li>}
                <li><span>{Math.round((data.fleet.approvedLakh / Math.max(0.1, data.fleet.totalLakh)) * 100)}% of what was found has been approved so far (₹{lakh(data.fleet.approvedLakh)} lakh of ₹{lakh(data.fleet.totalLakh)} lakh).</span></li>
                {clear.length > 0 && <li><span>{clear.map((p) => p.plantName).join(' and ')} {clear.length === 1 ? 'has' : 'have'} nothing open: everything found there is approved.</span></li>}
              </ul>
            </Panel>
          </div>
          <Panel flush title="Approved actions" eyebrow="Applied by a person · logged to the audit trail">
            {data.applied.length === 0 ? <div className="alarm-empty">Nothing approved yet. Apply a recommendation on the AI advisory page and it is counted here.</div> : (
              <Table rowKey="id" onRow={(r) => navigate(`${r.route}?plant=${r.plant}`)}
                cols={[
                  { h: 'Advisory', render: (r) => r.title },
                  { h: 'Plant', render: (r) => r.plantName },
                  { h: 'Engine', render: (r) => r.engine },
                  { h: 'Impact ₹ lakh (est.)', num: true, render: (r) => (r.oneOff ? `${lakh(r.approvedLakh)} one-off` : `${lakh(r.approvedLakh)}/mo`) },
                  { h: 'Before → Now', render: (r) => (r.proof ? <>{r.proof.before.display} → {r.proof.now.display}{r.proof.unit ? ` ${r.proof.unit}` : ''} <StatusChip tone={PROOF_TONE[r.proof.status]}>{PROOF_WORD[r.proof.status]}</StatusChip></> : r.earlier ? <SimHistoryChip title="An earlier approval the demo starts with. Not a real recommendation." /> : '—') },
                  { h: 'Applied', render: (r) => <>{fmtAgo(r.appliedAt)} <StatusChip tone={r.complete ? 'success' : 'info'}>{r.complete ? 'All actions' : 'Partly'}</StatusChip></> },
                ]}
                rows={data.applied} />
            )}
          </Panel>
          <SimNote text={data.estimated} />
        </>}
      </PageState>
    </div>
  );
}
