// Site layout drawing: the plan view of the twin, drawn like a general
// arrangement sheet. Every machine stands at its real place in the model, with
// its own top-view symbol, code and status. Positions and sizes come from the
// same equipment list as the 3D view, so the two always agree.
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import './twin.css';
import { RAG_VAR } from './TwinPlan';

const range = (n) => Array.from({ length: Math.max(0, n) }, (_, i) => i);
const P = (d, c = 'sd-t') => <path className={c} d={d} />;
const R = (x, y, w, h, c = 'sd-b') => <rect className={c} x={x} y={y} width={w} height={h} />;
const C = (x, y, r, c = 'sd-b') => <circle className={c} cx={x} cy={y} r={r} />;
const rows = (x0, x1, y0, y1, n) => range(n).map((i) => { const x = x0 + ((x1 - x0) * (i + 1)) / (n + 1); return `M${x} ${y0}V${y1}`; }).join('');

/** Top-view symbols, in metres around the machine's own centre. `box` is the ground it covers. */
const SYMBOL = {
  crusher: () => ({ box: [-48, -9, 30, 9], art: <>{R(-48, -5, 30, 10, 'sd-g')}{P('M-44 -5l4 5l-4 5M-36 -5l4 5l-4 5M-28 -5l4 5l-4 5')}{R(-18, -6, 12, 12)}{P('M-18 -6l12 12M-6 -6l-12 12')}{R(-4, -4.5, 11, 9)}{C(1.5, 0, 3.4, 'sd-t')}{R(7, -1.3, 22, 2.6)}{R(13, -2.8, 5, 5.6)}</> }),
  stockpile: ({ len, w }) => { const a = len / 2; const b = w / 2; return { box: [-a - 3, -b - 8, a + 3, b + 6], art: <><path className="sd-b" d={`M${-a} 0L${-a + b} ${-b}H${a - b}L${a} 0L${a - b} ${b}H${-a + b}Z`} />{P(`M${-a + b} 0H${a - b}M${-a} 0L${-a + b} 0M${a - b} 0H${a}`, 'sd-l')}{P(range(Math.floor((len - w) / 5)).map((i) => { const x = -a + b + i * 5; return `M${x} -2V${-b + (i % 2 ? 7 : 2)}M${x} 2V${b - (i % 2 ? 7 : 2)}`; }).join(''))}{P(`M${-a - 3} ${-b - 3}H${a + 3}M${-a - 3} ${-b - 4.4}H${a + 3}M${-a - 3} ${b + 3}H${a + 3}`)}{R(len * 0.2 - 3, -b - 8, 6, w + 13, 'sd-g')}{P(`M${len * 0.2 - 3} ${-b - 8}l6 ${w + 13}M${len * 0.2 + 3} ${-b - 8}l-6 ${w + 13}`)}</> }; },
  vrm: ({ r }) => { const s = r / 5.2; return { box: [-26 * s, -12 * s, 15 * s, 10 * s], art: <>{R(-26 * s, -9 * s, 13 * s, 11 * s)}{P(`${rows(-26 * s, -13 * s, -9 * s, 2 * s, 3)}M${-26 * s} ${-3.5 * s}h${13 * s}`)}{P(`M${-13 * s} ${-4 * s}H${-4 * s}`, 'sd-l')}{C(0, 0, r * 1.35)}{C(0, 0, r * 0.95, 'sd-t')}{range(3).map((i) => <g key={i} transform={`rotate(${i * 120 + 30})`}>{R(r * 0.35, -0.9 * s, r * 0.55, 1.8 * s, 'sd-g')}{P(`M${r * 0.9} 0H${r * 1.6}`)}</g>)}{R(r * 1.8, -1.4 * s, r * 0.95, 2.8 * s)}{P(`M${r * 1.35} 0H${r * 1.8}`, 'sd-l')}{R(r * 0.9, -r * 1.9, 3.4 * s, 3.4 * s, 'sd-g')}</> }; },
  silo: ({ r, level }) => ({ box: [-r, -r, r, r], art: <>{C(0, 0, r)}<circle className="sd-lv" r={r * 0.82} pathLength="100" strokeDasharray={`${level ?? 50} 100`} transform="rotate(-90)" />{P(`M${-r - 2} 0H${-r * 0.45}M${r * 0.45} 0H${r + 2}M0 ${-r - 2}V${-r * 0.45}M0 ${r * 0.45}V${r + 2}`, 'sd-c')}<text className="sd-n" y="1.6">{Math.round(level ?? 50)}%</text></> }),
  preheater: ({ w }) => { const h = w * 0.9; const q = w * 0.2; return { box: [-w / 2 - 5, -h / 2, w / 2 + 2, h / 2], art: <>{R(-w / 2, -h / 2, w, h)}{P(`M${-w / 2} ${-h / 2}L${w / 2} ${h / 2}M${w / 2} ${-h / 2}L${-w / 2} ${h / 2}`)}{[[-1, -1], [-1, 1], [1, -1]].map(([a, b]) => <React.Fragment key={`${a}${b}`}>{C(a * w * 0.24, b * h * 0.24, q)}{C(a * w * 0.24, b * h * 0.24, q * 0.4, 'sd-t')}</React.Fragment>)}{C(w * 0.24, h * 0.24, q * 0.8, 'sd-h')}{C(-w / 2 - 3, h * 0.2, 1.8)}{P(`M${-w / 2 - 3} ${h * 0.2 - 1.8}V${-h * 0.3}H${-w * 0.4}`, 'sd-l')}</> }; },
  kiln: ({ len, dia }) => { const a = len / 2; const b = dia / 2; return { box: [-a, -b - 2, a, b + 6], art: <>{[0.1, 0.45, 0.85].map((f) => <React.Fragment key={f}>{R(-a + len * f - 4, -b - 1.6, 8, dia + 3.2, 'sd-g')}</React.Fragment>)}{R(-a, -b, len, dia)}{R(a - len * 0.32, -b, len * 0.32, dia, 'sd-h')}{[0.1, 0.45, 0.85].map((f) => <React.Fragment key={f}>{R(-a + len * f - 0.8, -b - 0.9, 1.6, dia + 1.8)}</React.Fragment>)}{R(-a + len * 0.36 - 0.6, -b - 1.4, 1.2, dia + 2.8, 'sd-l')}{R(-a + len * 0.36 + 1, b + 1.6, len * 0.1, 2.4)}{P(`M${-a - 5} 0H${a + 9}`, 'sd-c')}</> }; },
  cooler: ({ len, w }) => { const a = len / 2; const b = w / 2; const n = 6; return { box: [-a - 5, -b - 9, a + 4, b + 5], art: <>{R(-a - 4, -b, 6, w, 'sd-h')}{R(-a, -b, len, w)}{P(rows(-a + 2, a, -b, b, 9))}{range(n).map((i) => <React.Fragment key={i}>{C(-a + (len * (i + 0.5)) / n, b + 3, 1.5)}{P(`M${-a + (len * (i + 0.5)) / n} ${b + 1.5}V${b}`)}</React.Fragment>)}{R(a, -b * 0.6, 4, w * 0.6)}{R(a * 0.2, -b - 8, len * 0.28, 5.5)}{P(`M${a * 0.2 + len * 0.14} ${-b - 2.5}V${-b}`, 'sd-l')}</> }; },
  ballmill: ({ len, r }) => { const a = len / 2; return { box: [-a - 9, -13, a + 17, 6], art: <>{R(-a - 4, -r - 5, len + 12, r * 2 + 9, 'sd-w')}{R(-a, -r, len, r * 2)}{P(rows(-a, a, -r, r, 5))}{R(-a - 3, -1.2, 3, 2.4)}{R(a, -1.4, 3.6, 2.8)}{R(a - 1.4, -r - 0.8, 1.2, r * 2 + 1.6, 'sd-l')}{R(a - 1, r + 1, 7, 2.6)}{C(a + 12, -2, 3.4)}{C(a + 12, -2, 1.5, 'sd-t')}{R(a + 6.4, -4.5, 2.6, 2.6, 'sd-g')}{P(`M${a + 9} -3.2H${a + 12}`)}{P(`M${-a - 7} 0H${a + 7}`, 'sd-c')}</> }; },
  packer: ({ n, w, d }) => { const a = w / 2; const b = d / 2; return { box: [-a, -b, a, b + 13], art: <>{R(-a, -b, w, d)}{P(`M${-a} 0H${a}M${-a} ${-b}l6 ${b}l-6 ${b}M${a} ${-b}l-6 ${b}l6 ${b}`)}{range(n).map((i) => { const x = n > 1 ? (i / (n - 1) - 0.5) * (w - 18) : 0; return <React.Fragment key={i}>{C(x, -4, 3.4)}{range(8).map((k) => { const t = (k / 8) * 6.283; return <circle key={k} className="sd-t" cx={x + Math.cos(t) * 2.5} cy={-4 + Math.sin(t) * 2.5} r="0.5" />; })}{R(x - 4, b, 8, 12, 'sd-g')}{R(x - 1.3, b + 2, 2.6, 8)}</React.Fragment>; })}</> }; },
  substation: () => ({ box: [-26, -23, 26, 23], art: <>{R(-26, -23, 52, 46, 'sd-w')}{range(5).map((i) => <React.Fragment key={i}>{P(`M${-18 + i * 8} -19V-5M${-20 + i * 8} -15h4M${-20 + i * 8} -9h4`, 'sd-l')}</React.Fragment>)}{P('M-22 -19H20M-22 -5H20', 'sd-l')}{[-12.5, 6].map((x) => <React.Fragment key={x}>{C(x, 1, 3, 'sd-b')}{C(x, 5, 3, 'sd-l')}</React.Fragment>)}{R(-22, 13, 33, 8)}{P('M-22 13l33 8M11 13l-33 8')}</> }),
  compressors: ({ n }) => ({ box: [-3 * n, -8, 3 * n, 11], art: <>{R(-3 * n, -8, 6 * n, 12)}{range(n).map((i) => <React.Fragment key={i}>{R(-3 * n + i * 6 + 1.2, -5.5, 3.6, 7, 'sd-g')}</React.Fragment>)}{range(3).map((i) => <React.Fragment key={i}>{C(3 * n - 2.6 - i * 4.4, 8, 1.7)}</React.Fragment>)}{P(`M${-3 * n + 2} 5.4H${3 * n - 1}`, 'sd-l')}</> }),
  coolingtower: ({ n }) => ({ box: [-6, -5.2 * n, 8, 5.2 * n], art: <>{range(n).map((i) => { const z = (i - (n - 1) / 2) * 10; return <g key={i} transform={`translate(0 ${z})`}>{R(-5, -5, 10, 10)}{C(0, 0, 3.6, 'sd-l')}{P('M-3.6 0H3.6M0 -3.6V3.6')}</g>; })}{R(5, -5 * n, 3, 10 * n, 'sd-g')}</> }),
  power: ({ cpp, whrs }) => ({ box: [-36, cpp || whrs ? -41 : -10, 37, 17], art: <>{cpp > 0 && <>{R(-37, -36, 30, 13)}{P('M-37 -29.5H-7')}{R(-30, -32, 14, 4, 'sd-g')}{C(-12, -30, 2, 'sd-l')}</>}{whrs > 0 && <>{R(-2, -39, 12, 14)}{R(11, -39, 9, 14)}{P('M-2 -39l12 14M10 -39l-12 14M11 -39l9 14M20 -39l-9 14')}</>}{range(4).map((i) => <React.Fragment key={i}>{R(-33, -9.5 + i * 6.6, 68, 4.6, 'sd-p')}{P(rows(-33, 35, -9.5 + i * 6.6, -4.9 + i * 6.6, 11))}</React.Fragment>)}</> }),
  ccr: () => ({ box: [-15, -11, 15, 12], art: <>{R(-15, -11, 30, 22)}{P('M-15 0H15M0 -11V11')}{range(3).map((i) => <React.Fragment key={i}>{R(-12, -9 + i * 2.6, 9, 1.2, 'sd-g')}</React.Fragment>)}{R(4, 3, 3, 3, 'sd-g')}{R(9, 3, 3, 3, 'sd-g')}</> }),
  office: ({ w, d }) => ({ box: [-w / 2, -d / 2, w / 2, d / 2], art: <>{R(-w / 2, -d / 2, w, d)}{P(`M${-w / 2} -2H${w / 2}M${-w / 2} 2H${w / 2}${rows(-w / 2, w / 2, -d / 2, -2, 7)}${rows(-w / 2, w / 2, 2, d / 2, 7)}`)}</> }),
  water: () => ({ box: [-33, -14, 32, 13], art: <>{R(-31, -12, 27, 21)}{P('M-28 -6q3 -2 6 0t6 0t6 0M-28 0q3 -2 6 0t6 0t6 0M-28 5q3 -2 6 0t6 0t6 0')}{C(9, -4, 8.4)}{C(9, -4, 1.4, 'sd-g')}{P('M9 -4L16.6 -7.6', 'sd-l')}{C(25, -7, 4)}{C(25, 4, 4)}</> }),
  stack: ({ h }) => { const r = h > 60 ? 5 : 3.4; return { box: [-r, -r, r, r + 5], art: <>{C(0, 0, r)}{C(0, 0, r * 0.62, 'sd-h')}{P(`M${-r - 3} 0H${r + 3}M0 ${-r - 3}V${r}`, 'sd-c')}{R(-1.6, r + 1, 3.2, 3)}</> }; },
  gate: () => ({ box: [-41, -20, 41, 9], art: <>{R(-15, 0, 28, 8)}{P('M-15 0l28 8M13 0l-28 8')}{R(-40, -18, 24, 4.4)}{R(16, -18, 24, 4.4)}{P(`${rows(-40, -16, -18, -13.6, 5)}${rows(16, 40, -18, -13.6, 5)}`)}</> }),
  baghouse: ({ w, d }) => { const a = w / 2; const b = d / 2; return { box: [-a, -b - 4, a + 9, b], art: <>{R(-a, -b, w, d)}{P(`${rows(-a, a, -b, b, 7)}M${-a} 0H${a}`)}{R(-a, -b - 3.4, w, 2.8, 'sd-g')}{C(a + 5.5, 0, 2.8)}{P(`M${a} 0H${a + 2.7}`, 'sd-l')}</> }; },
  whr: () => ({ box: [-13, -8.5, 13, 8.5], art: <>{R(-13, -8.5, 26, 17, 'sd-w')}{R(-10, -6, 12, 12)}{P('M-10 -6l12 12M2 -6l-12 12')}{C(-4, 0, 3, 'sd-h')}</> }),
  solar: () => ({ box: [-44, -18, 44, 18], art: <>{range(5).map((i) => <React.Fragment key={i}>{R(-44, -18 + i * 7.4, 88, 5.4, 'sd-p')}{P(rows(-44, 44, -18 + i * 7.4, -12.6 + i * 7.4, 15))}</React.Fragment>)}</> }),
  gdpPower: () => ({ box: [-8.5, -20, 13.3, 20], art: <>{R(-8.5, -20, 17, 40)}{P('M0 -20V20', 'sd-c')}{R(8.5, -16, 9.4, 34, 'sd-w')}{R(-2, -12, 4, 9, 'sd-g')}{C(0, 1, 2.6)}{P('M0 -3V12', 'sd-l')}{R(-1.6, 8, 3.2, 6, 'sd-g')}</> }),
  pumps: () => ({ box: [-20, -9, 20, 9], art: <>{R(-13, -8, 28, 12)}{range(3).map((i) => <React.Fragment key={i}>{C(-7 + i * 8, -2, 1.9)}{P(`M${-7 + i * 8} 0V4`, 'sd-l')}</React.Fragment>)}{P('M-18 5.6H18', 'sd-l')}{C(-17, -3, 2.8)}</> }),
};
// Roads and walls as in the 3D view: [centre x, centre z, width, depth].
const ROADS = [[-72.5, 10, 455, 10], [150, 66, 10, 122], [198, 71, 96, 9], [240, 96, 10, 58], [200, 170, 26, 44], [-60, 58, 8, 86], [6, 98, 132, 7], [-140, 96, 152, 7], [-150, -36, 8, 82], [200, 126.5, 96, 11]];
/** The sheet: its edges in site metres, text size, and what the drawing is based on. */
const SHEET = { integrated: { left: -331, right: 291, top: -196, bottom: 196, f: 1 }, grinding: { left: -226, right: 291, top: -196, bottom: 196, f: 1 }, asBuilt: { left: -318, right: 334, top: -222, bottom: 292, f: 1.22 } };

/** Tidy name for a drawing: the part before any bracket, without the second half of "x & y". */
const short = (n) => { const a = n.split(' (')[0]; const b = a.replace(/ & [^·]*(?=·|$)/, ' ').trim(); return b.length > 6 ? b : a; };
/** Put each name beside its machine where it covers no other machine or name. `notes` are the fixed names already on the sheet: [x, z, text]. */
function placeNames(list, S, notes = []) {
  const solid = list.map((q) => q.world).concat(notes.map(([x, z, t]) => [x - t.length * 1.9, z - 6, x + t.length * 1.9, z + 3])); const put = [];
  const spotsOf = (q) => {
    const [x0, z0, x1, z1] = q.world; const w = (Math.max(q.e.code.length * 3.5, q.name.length * 3.05) + 6) * S.f; const h = 13 * S.f; const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2; const up = z0 - h - 2; const dn = z1 + 2;
    return { w, h, spots: [[cx - w / 2, dn], [cx - w / 2, up], [x1 + 2, cz - h / 2], [x0 - w - 2, cz - h / 2], [x0, dn], [x1 - w, dn], [x0, up], [x1 - w, up], [cx - w * 0.85, dn], [cx - w * 0.15, dn], [cx - w * 0.85, up], [cx - w * 0.15, up], [cx - w / 2, dn + h - 1], [cx - w / 2, up - h + 1], [x1 + 2, z0 - 8], [x1 + 2, z1 - 4], [x0 - w - 2, z0 - 8], [x0 - w - 2, z1 - 4], [cx - w * 0.85, up - h + 1], [cx - w * 0.15, up - h + 1], [cx - w * 0.85, dn + h - 1], [cx - w * 0.15, dn + h - 1]] };
  };
  // Three rounds: names placed early get a second look once their neighbours are down.
  const sized = list.map((q) => ({ q, ...spotsOf(q) })); for (let round = 0; round < 3; round++) sized.forEach(({ w, h, spots }, i) => {
    const cost = ([x, y]) => { let c = x < S.left + 6 || x + w > S.right - 6 || y < S.top + 4 || y + h > S.bottom - 4 ? 900 : 0; const over = (b, k) => { const ox = Math.min(x + w, b[2]) - Math.max(x, b[0]); const oy = Math.min(y + h, b[3]) - Math.max(y, b[1]); if (ox > 0 && oy > 0) c += ox * oy * k; }; solid.forEach((b) => over(b, 1)); put.forEach((b, j) => { if (j !== i) over(b, 1.6); }); return c; };
    let best = spots[0]; let bc = Infinity; spots.forEach((p, k) => { const c = cost(p) + k * 0.6; if (c < bc) { bc = c; best = p; } }); put[i] = [best[0], best[1], best[0] + w, best[1] + h];
  });
  return sized.map(({ q, w, h }, i) => ({ ...q, at: put[i], w, h }));
}

/** A machine's plot on the sheet, turned the way it stands. Machines far off the main site are drawn at their `plan` place. */
function plot(e) {
  const at = e.plan || e.at; const ry = e.at.ry || 0; const s = (SYMBOL[e.look] || SYMBOL[e.model])({ ...e.dims, ...(e.plan?.len ? { len: e.plan.len } : {}) }); const [a, b, c, d] = s.box; const q = [[a, b], [c, b], [a, d], [c, d]].map(([x, z]) => [at.x + x * Math.cos(ry) + z * Math.sin(ry), at.z - x * Math.sin(ry) + z * Math.cos(ry)]); const X = q.map((p) => p[0]); const Z = q.map((p) => p[1]);
  return { e, s, name: short(e.name), move: `translate(${at.x} ${at.z})${ry ? ` rotate(${(-ry * 180) / Math.PI})` : ''}`, world: [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)] };
}

export default function SiteDrawing({ equipment, type, plant, plantName, rags = {}, eqRags, flow = [], marks, selected = {}, onSelect }) {
  const id = useId().replace(/:/g, ''); const real = equipment.some((e) => e.look); const S = SHEET[real ? 'asBuilt' : type] || SHEET.integrated; const { left, right: RIGHT, top: TOP, bottom: BOTTOM } = S; const [{ routes, site }, setRoutes] = useState({ routes: [], site: null });
  // Belt and pipe routes are shared with the 3D view. Until they load, the machines are drawn without them.
  useEffect(() => { let on = true; (real ? import('./scene/gudipadu') : import('./scene/site')).then((m) => { if (on) setRoutes({ routes: m.connectors(equipment, type), site: m.PLAN || null }); }).catch(() => {}); return () => { on = false; }; }, [plant, type]); // eslint-disable-line react-hooks/exhaustive-deps
  const items = useMemo(() => placeNames(equipment.filter((e) => SYMBOL[e.model]).map(plot), S, site?.names), [equipment, S, site]);
  // On a narrow screen the sheet scrolls sideways; the chosen machine is drawn at its middle.
  const wrap = useRef(null); useEffect(() => { const w = wrap.current; if (w && selected.eq) w.scrollLeft = (w.scrollWidth - w.clientWidth) / 2; }, [selected.eq]);
  const W = RIGHT - left; const H = BOTTOM - TOP; const foot = 34; const sel = items.find((q) => q.e.id === selected.eq); const k = sel ? Math.min(3.2, (W * 0.42) / Math.max(sel.world[2] - sel.world[0], (sel.world[3] - sel.world[1]) * 1.4)) : 1;
  const move = sel ? `translate(${left + W / 2 - k * ((sel.world[0] + sel.world[2]) / 2)}px, ${TOP + H / 2 - k * ((sel.world[1] + sel.world[3]) / 2)}px) scale(${k})` : 'none';
  const cols = Math.round(W / 50); const m = 7; const cells = [['Plant', `Sagar Cements · ${plantName}`, real ? 138 : 150], ['Drawing', 'Site layout, plan view', real ? 104 : 118], ['Number', `DT-${plant}-01`, real ? 68 : 74], ['Basis', real ? 'Measured on public satellite images' : 'Illustrative layout, demo data', real ? 172 : 122]]; let cx = left;
  return (
    <div className="sd-wrap" ref={wrap}><svg className="twin-plan sd" viewBox={`${left - m - 2} ${TOP - m - 2} ${W + 2 * m + 4} ${H + foot + 2 * m + 4}`} preserveAspectRatio="xMidYMid meet" role="group" aria-label={`Site layout of ${plantName}`}>
      <defs><clipPath id={`${id}c`}><rect x={left} y={TOP} width={W} height={H} /></clipPath><pattern id={`${id}g`} width="50" height="50" x={left} y={TOP} patternUnits="userSpaceOnUse"><path className="sd-grid" d="M10 0V50M20 0V50M30 0V50M40 0V50M0 10H50M0 20H50M0 30H50M0 40H50" /><path className="sd-grid2" d="M0 0H50M0 0V50" /></pattern></defs>
      <rect className="sd-sheet" x={left - m} y={TOP - m} width={W + 2 * m} height={H + foot + 2 * m} />
      {range(cols).map((i) => <React.Fragment key={i}><path className="sd-t" d={`M${left + (W * (i + 1)) / cols} ${TOP - m}V${TOP}`} /><text className="sd-ref" x={left + (W * (i + 0.5)) / cols} y={TOP - 1.8}>{i + 1}</text></React.Fragment>)}
      {range(8).map((i) => <React.Fragment key={i}><path className="sd-t" d={`M${left - m} ${TOP + (H * (i + 1)) / 8}H${left}`} /><text className="sd-ref" x={left - m / 2} y={TOP + (H * (i + 0.5)) / 8 + 1.6}>{'ABCDEFGH'[i]}</text></React.Fragment>)}
      <g clipPath={`url(#${id}c)`}><rect x={left} y={TOP} width={W} height={H} fill={`url(#${id}g)`} />
        <g className="sd-view" style={{ transform: move }}>
          {real && site && <>
            <g className="sd-ways">{site.roads.map(({ d, w }) => <path key={d} className="sd-way" d={d} strokeWidth={w} />)}</g>
            {site.boxes.map(([x, z, w, d]) => <rect key={`${x},${z}`} className="sd-other" x={x} y={z} width={w} height={d} />)}{site.rounds.map(([x, z, r]) => <circle key={`${x},${z}`} className="sd-other" cx={x} cy={z} r={r} />)}
            {site.heaps.map(([x, z, a, b]) => <ellipse key={`${x},${z}`} className="sd-heap" cx={x} cy={z} rx={a} ry={b} />)}{site.breaks.map((d) => <path key={d} className="sd-break" d={d} />)}
            {!sel && site.names.map(([x, z, t]) => <text key={t} className="sd-note" x={x} y={z}>{t}</text>)}
          </>}
          {!real && ROADS.map(([x, z, w, d]) => <g key={`${x},${z}`}><rect className="sd-road" x={x - w / 2} y={z - d / 2} width={w} height={d} /><path className="sd-lane" d={w > d ? `M${x - w / 2} ${z}H${x + w / 2}` : `M${x} ${z - d / 2}V${z + d / 2}`} /></g>)}
          {!real && <path className="sd-wall" d="M186 192H-326V-192H286V192H214" />}
          {routes.map((c, i) => { const f = flow.find((q) => q.from === c.from && q.to === c.to); const bad = f && f.state !== 'normal'; const d = c.pts.map((p, j) => `${j ? 'L' : 'M'}${p[0]} ${p[2]}`).join(''); return <g key={i} className={`sd-link is-${c.kind}`}><title>{f?.material || c.mat}</title>{c.kind !== 'road' && <><path className="a" d={d} /><path className="b" d={d} /></>}<path className="tp-flow f" d={d} style={{ stroke: bad ? RAG_VAR[f.state] : undefined }} /></g>; })}
          {items.map((q) => { const { e } = q; const rag = eqRags?.[e.id] ?? rags[e.zone]; const on = selected.eq === e.id || (!selected.eq && selected.zone === e.zone); const go = () => onSelect?.({ zone: e.zone, eq: e.id }); const [x0, z0, x1, z1] = q.world; const open = marks?.has(e.id);
            return <g key={e.id} className={`tp-zone sd-eq rag-${rag || 'none'} ${on ? 'is-on' : ''}`} role="button" tabIndex={0} aria-label={`${e.name}, ${e.code}${rag ? `, ${rag}` : ''}${open ? ', open advisory' : ''}`} onClick={go} onKeyDown={(v) => (v.key === 'Enter' || v.key === ' ') && (v.preventDefault(), go())}>
              <title>{`${e.code}  ${e.name}`}</title><rect className="sd-hit" x={x0 - 1.5} y={z0 - 1.5} width={x1 - x0 + 3} height={z1 - z0 + 3} /><g transform={q.move}>{q.s.art}</g>
              {on && <path className="sd-mark" d={[[x0 - 3, z0 - 3, 1, 1], [x1 + 3, z0 - 3, -1, 1], [x0 - 3, z1 + 3, 1, -1], [x1 + 3, z1 + 3, -1, -1]].map(([a, b, u, v]) => `M${a} ${b + v * 5}V${b}H${a + u * 5}`).join('')} />}
              <g transform={`translate(${q.at[0]} ${q.at[1]}) scale(${S.f * (sel ? Math.max(0.5, 1.35 / k) : 1)})`}><rect className="sd-tag" width={q.w / S.f} height={q.h / S.f} /><rect className="sd-bar" width="1.5" height={q.h / S.f} /><text className="sd-code" x="4" y="5.4">{e.code}</text><text className="sd-name" x="4" y="11">{q.name}</text>{open && <path className="sd-flag" d={`M${q.w / S.f} 0v5.4l-5.4 -5.4Z`} />}</g></g>; })}
        </g></g>
      <rect className="sd-frame" x={left} y={TOP} width={W} height={H + foot} /><path className="sd-frame" d={`M${left} ${BOTTOM}H${RIGHT}`} />
      {cells.map(([a, b, w]) => { const x = cx; cx += w; return cx > RIGHT - 150 ? null : <React.Fragment key={a}><path className="sd-t" d={`M${cx} ${BOTTOM}V${BOTTOM + foot}`} /><text className="sd-cap" x={x + 5} y={BOTTOM + 11}>{a}</text><text className="sd-val" x={x + 5} y={BOTTOM + 23}>{b}</text></React.Fragment>; })}
      <g transform={`translate(${RIGHT - 140} ${BOTTOM + 14})`}><path className="sd-l" d="M0 0V5H50V0M25 0V5" transform={`scale(${k} 1)`} vectorEffect="non-scaling-stroke" /><text className="sd-cap" x="0" y="14">0</text><text className="sd-cap" x={Math.min(50 * k, 96)} y="14" textAnchor="end">{k > 1.9 ? `${Math.round(96 / k)} m` : '50 m'}</text></g>
      <g transform={`translate(${RIGHT - 17} ${BOTTOM + foot / 2 + 2})`}><circle className="sd-l" r="10" /><path className="sd-north" d="M0 -9L3 4L0 2L-3 4Z" /><text className="sd-ref" y="-11">N</text></g>
    </svg></div>
  );
}
