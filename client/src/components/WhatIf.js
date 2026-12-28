// What-if simulator for the Plant benchmark. Pick a plant, move up to four inputs the simulation already models, and see the
// estimated effect on power-and-fuel cost per tonne, electrical SEC and CO₂ per tonne. The answer is computed on the server
// (GET /benchmark/whatif) from current state; nothing is written to any plant or to the simulation, and Reset returns every
// input to its current value.
import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { get } from '../lib/api';
import { useLive } from '../lib/live';
import { useAuth } from '../lib/auth';
import { lockedPlantOf } from '../lib/access';
import { num } from '../lib/format';
import { Loss, PlantSelect, Panel, Stat, StatusChip, Callout } from './ui';

const fmtVal = (inp, v) => (v == null ? '—' : `${num(v, inp.dp)}${inp.unit ? ` ${inp.unit}` : ''}`);
const sign = (v) => (v > 0 ? '+' : v < 0 ? '−' : '');

function Delta({ v, dp, prefix = '', unit, goodDown = true }) {
  const rounded = Number(Math.abs(v).toFixed(dp));
  if (rounded === 0) return <span className="wi-delta">no change</span>;
  const text = `${sign(v)}${prefix}${num(Math.abs(v), dp)} ${unit}`;
  const bad = goodDown ? v > 0 : v < 0;
  return bad ? <span className="wi-delta"><Loss title="This change makes it worse">{text}</Loss></span> : <span className="wi-delta is-good">{text}</span>;
}

export default function WhatIf() {
  const { user } = useAuth();
  const { live, tick } = useLive() || {};
  const epoch = live?.epoch;
  const locked = lockedPlantOf(user);
  const [plant, setPlant] = useState(locked || 'MTP');
  const [ov, setOv] = useState({});
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => { setOv({}); setData(null); }, [plant]);
  // Reset demo: the sliders go back to "today" with everything else on the screen.
  const epochSeen = useRef(epoch);
  useEffect(() => { if (epochSeen.current !== epoch) { epochSeen.current = epoch; setOv({}); } }, [epoch]);
  const key = JSON.stringify(ov);
  useEffect(() => {
    let alive = true;
    const run = async () => {
      try { const r = await get('/benchmark/whatif', { plant, ...ov }); if (alive) { setData(r); setError(null); } } catch (e) { if (alive) setError(e.message); }
    };
    const t = setTimeout(run, Object.keys(ov).length ? 160 : 0); // a short pause while a slider is being dragged
    // "Now" moves with the engine tick, on the same tick as the comparison table above (a timer of its own would drift a tick behind or ahead).
    const iv = tick == null ? setInterval(run, 8000) : null;
    return () => { alive = false; clearTimeout(t); if (iv) clearInterval(iv); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plant, key, tick]);

  const set = (inp, v) => setOv((o) => {
    const n = { ...o };
    if (Math.abs(v - inp.current) < 0.5 * 10 ** -inp.dp) delete n[inp.key]; else n[inp.key] = v;
    return n;
  });
  const changed = Object.keys(ov).length > 0;
  const cur = data?.current; const sc = data?.scenario; const d = data?.delta;

  return (
    <Panel title="What-if simulator" eyebrow="Change an input and see the estimated effect · nothing is written to any plant"
      actions={<><StatusChip tone="info">Estimate from simulated data</StatusChip><button type="button" className="app-control-btn btn-md" onClick={() => setOv({})} disabled={!changed}><RotateCcw size={14} /> Reset</button></>}>
      <div className="wi-bar" style={{ marginBottom: 12 }}>
        <PlantSelect value={plant} onChange={setPlant} includeAll={false} label="Plant" />
        <span className="faint small">{changed ? 'Showing your what-if against the current state.' : 'Every input is at its current value, so the result equals today’s figures.'}</span>
      </div>
      {error && !data && <Callout tone="warning" title="Could not run the what-if">{error}</Callout>}
      {data && (
        <div className="wi-grid">
          <div className="wi-inputs" role="group" aria-label="What-if inputs">
            {data.inputs.map((inp) => {
              const v = ov[inp.key] ?? inp.current;
              return (
                <div key={inp.key} className={`wi-row ${inp.applicable ? '' : 'is-off'}`}>
                  <div className="wi-row-top">
                    <b>{inp.label}</b>
                    <span className={`v ${ov[inp.key] != null ? 'is-changed' : ''}`}>{inp.applicable ? <>{fmtVal(inp, v)} <span className="faint small">now {fmtVal(inp, inp.current)}</span></> : 'not applicable'}</span>
                  </div>
                  <input type="range" min={inp.min} max={inp.max} step={inp.step} value={inp.applicable ? v : inp.min} disabled={!inp.applicable}
                    onChange={(e) => set(inp, Number(e.target.value))} aria-label={`${inp.label} for ${data.plantName}`} />
                  <div className="src">{inp.applicable ? inp.source : inp.reason}</div>
                </div>
              );
            })}
          </div>
          <div className="stack" style={{ gap: 12 }}>
            <div className="wi-out" aria-live="polite">
              <Stat label="Power & fuel cost" value={<>₹{num(sc.cost, 0)}<span className="faint small"> /t</span></>} sub={<><span className="faint">now ₹{num(cur.cost, 0)} · </span><Delta v={d.cost} dp={0} prefix="₹" unit="/t" /></>} />
              <Stat label="Electrical SEC" value={<>{num(sc.sec, 1)}<span className="faint small"> kWh/t</span></>} sub={<><span className="faint">now {num(cur.sec, 1)} · </span><Delta v={d.sec} dp={1} unit="kWh/t" /></>} />
              <Stat label="CO₂ per tonne (est.)" value={<>{num(sc.co2, 0)}<span className="faint small"> kg/t</span></>} sub={<><span className="faint">now {num(cur.co2, 0)} · </span><Delta v={d.co2} dp={0} unit="kg/t" /></>} />
            </div>
            {changed && (
              <div className="small"><b>{data.monthlyLakh >= 0 ? 'Estimated saving' : 'Estimated added cost'}: ₹{num(Math.abs(data.monthlyLakh), 1)} lakh a month</b> <span className="faint">at {data.plantName}’s current output, power and fuel only.</span>
                {data.clinkerSavedKgPerT > 0 && <div className="faint">Clinker not made: {num(data.clinkerSavedKgPerT, 0)} kg per tonne of cement, about ₹{num(data.clinkerValueRsPerT, 0)} per tonne at the planning price.</div>}
              </div>
            )}
            {data.notes.map((n) => <div key={n} className="faint small">{n}</div>)}
            <div>
              <div className="bm-label">Assumptions</div>
              <ul className="wi-assume">{data.assumptions.map((a) => <li key={a.label}><b>{a.label}.</b> {a.text}</li>)}</ul>
            </div>
          </div>
        </div>
      )}
      {!data && !error && <div className="faint small">Running…</div>}
    </Panel>
  );
}
