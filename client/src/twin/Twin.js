// Digital twin — the plant as one live model you can open, rewind and test.
//   Operate  drill from the plant to a zone, a machine, a part and a signal
//   Why      walk an incident's cause and effect, or follow a tonne
//   What-if  run playbooks and plans forward on a process model
//   Plans    check each department's change alone, then all of them at once
// The stage (3D, or the 2D plan), the side panel and the timeline all read the
// same selection and the same moment, kept in this file.
import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, Box, Camera, Cctv, Combine, Download, Expand, Eye, Factory, FlaskConical, Flame, Footprints, Home, Layers, Map as MapIcon, Maximize2, Minimize2, OctagonPause, Play, RotateCcw, Route, Scissors, Search, Sparkles, TrendingDown, Wrench, X } from 'lucide-react';
import { usePoll } from '../lib/live';
import { post } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useKpi } from '../lib/kpi';
import { useToast } from '../lib/toast';
import { useStudio } from '../lib/studio';
import { useTheme } from '../lib/theme';
import { useTokens } from '../lib/tokens';
import { seriesSection, tableSection, textSection } from '../lib/doc';
import { PageAdvisoryStrip } from '../components/Advisory';
import SiteDrawing from './SiteDrawing';
import { FilterBar, PageHeader, PageState, PlantSelect, Segmented, usePlantParam } from '../components/ui';
import { SimNote } from '../components/factory';
import Inspector from './panels/Inspector';
import Why, { trace } from './panels/Why';
import WhatIf from './panels/WhatIf';
import WhatIfDock, { verdict } from './panels/WhatIfDock';
import { useWhatIf } from './panels/useWhatIf';
import Plans, { moveText } from './panels/Plans';
import PlansDock, { plansReport, plansVerdict } from './panels/PlansDock';
import { packAsks, usePlans } from './panels/usePlans';
import { Timeline } from './panels/Timeline';
import Ask, { useAsk } from './panels/Ask';
import { IncidentCard, TourCard } from './panels/Cards';
import { useIncident } from './panels/useIncident';
import { Mini, RAG_VAR } from './panels/charts';
import { reading, speaker } from './model/tag';
import { CAMERAS, cameraOf } from './model/cameras';
import { placesOf } from './model/places';
import { band, hoursText, kpiAt, num, signed, stamp, zoneRagAt } from './model/signals';
import './twin.css';
import { INSIDE, viewOf } from './scene/shots';
import { causesOf } from './model/rootcause';
import { hottest, skins } from './model/thermal';
import Trucks from './panels/Trucks';
import Gate from './panels/Gate';
import Pain from './panels/Pain';
import Lot from './panels/Lot';
import Loss from './panels/Loss';
import { lotDay, lotPlates, wayOf } from './model/lot';
import { lossMap, ticksOf } from './model/loss';
import { StopCard, StopPanel } from './panels/Stop';
import { useStop } from './panels/useStop';
import { canStop, likely, liveOf, now as stopNow, patch, ratesOf, readingAt, runStates, stopEvents } from './model/stops';

const Twin3D = lazy(() => import('./Twin3D'));

const webgl = (() => {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch { return false; }
})();
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const VIEWS = [['solid', 'Solid', Box], ['cut', 'Cutaway', Scissors], ['xray', 'X-ray', Eye], ['explode', 'Exploded', Expand], ['parts', 'Take apart', Wrench]];
const MODES = [{ value: 'operate', label: <><Search size={13} /> Operate</> }, { value: 'why', label: <><Route size={13} /> Why</> }, { value: 'whatif', label: <><FlaskConical size={13} /> What-if</> }, { value: 'plans', label: <><Combine size={13} /> Plans</> }];
/** Picture quality: what the person chose last, else the best. Only a person changes it. */
const QUALITY_KEY = 'clinkeriq:twin-quality'; const savedQuality = () => { try { const q = localStorage.getItem(QUALITY_KEY); return ['high', 'balanced', 'lite'].includes(q) ? q : 'high'; } catch { return 'high'; } };
const TM0 = { tf: '24H', i: null, pin: null, playing: false };
const IR_TICKS = [20, 40, 60, 80, 100, 150, 200, 300, 400, 500];
const RANK = { critical: 3, warning: 2, normal: 1 };

export default function Twin() {
  const t = useTokens(); const dark = useTheme() !== 'light'; const navigate = useNavigate(); const studio = useStudio(); const toast = useToast(); const { openKpi } = useKpi(); const { user } = useAuth(); const isAdmin = user?.role === 'plant_admin';
  const [plant, , sp, setSp] = usePlantParam('GDP'); const { data: plain, error, reload } = usePoll('/twin', { plant }); const motion = useMemo(() => !reduceMotion(), []);
  const [overlay, setOverlay] = useState('health'); const [stageView, setStageView] = useState(webgl ? '3d' : 'plan'); const [mode, setModeRaw] = useState(() => (['why', 'whatif', 'plans'].includes(sp.get('mode')) ? sp.get('mode') : 'operate'));
  const [view, setView] = useState('solid'); const [isolate, setIsolate] = useState(false); const [layers, setLayers] = useState({ labels: true, flow: true, status: true, heat: false, traffic: true, routes: false, loss: false }); const [layerMenu, setLayerMenu] = useState(false);
  const [quality, setQualityRaw] = useState(savedQuality); const setQuality = (q) => { setQualityRaw(q); try { localStorage.setItem(QUALITY_KEY, q); } catch { /* storage blocked */ } }; const [probe, setProbe] = useState(null); const [home, setHome] = useState(0); const [stand, setStand] = useState(null); const [placeMenu, setPlaceMenu] = useState(false); /* where someone stands in the plant: a place, 'fly', or 'free' after they took over */ const [full, setFull] = useState(false); const grid = useRef(null); const shot = useRef(null);

  /* ── A stop played in this browser: the page reads the plant as it would be then ── */
  const halt = useStop(plant); const stop = halt.stop?.plant === plain?.plant ? halt.stop : null; const stopKey = stop ? `${stopNow(stop).stage}|${readingAt(stop, stop.t).toFixed(1)}` : ''; const stopRef = useRef(null); stopRef.current = stop;
  const data = useMemo(() => (plain && stopRef.current ? patch(plain, stopRef.current) : plain), [plain, stopKey]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Selection, kept in the URL so a view can be shared ── */
  const sel = useMemo(() => ({ zone: sp.get('zone') || null, eq: sp.get('eq') || null, cmp: sp.get('cmp') || null, sig: sp.get('sig') || null, pc: sp.get('pc') || null }), [sp]);
  const go = useCallback((to) => { setStand(null); setSp((p) => { const n = new URLSearchParams(p); n.delete('lot'); for (const k of ['zone', 'eq', 'cmp', 'sig', 'pc']) if (to?.[k]) n.set(k, to[k]); else n.delete(k); return n; }, { replace: true }); }, [setSp]);
  const eq = data?.equipment.find((e) => e.id === sel.eq) || null; const eqModel = eq?.model; const eqLook = eq?.look; const kind = useMemo(() => (eqModel ? { model: eqModel, look: eqLook } : null), [eqModel, eqLook]);
  // Machines with something inside open cut away; the user can change the view after that.
  const part = eq?.comps.find((c) => c.id === sel.cmp)?.part;
  useEffect(() => { setView(stopRef.current?.eq === sel.eq ? 'solid' : viewOf(kind, null)); setIsolate(false); setProbe(null); }, [sel.eq, kind]);
  // A part that sits behind a cover is shown in its place first, then on the workbench, taken apart.
  const [apart, setApart] = useState(1); const wantPc = useRef(false); wantPc.current = !!sel.pc;
  useEffect(() => {
    setApart(1); const v = !part && stopRef.current?.eq && stopRef.current.eq === sel.eq ? 'solid' : viewOf(kind, part); if (v === 'parts' && !wantPc.current) { setView((x) => (x === 'parts' ? x : 'solid')); const id = setTimeout(() => setView('parts'), motion ? 1700 : 0); return () => clearTimeout(id); }
    setView((x) => (wantPc.current ? 'parts' : ['solid', 'cut'].includes(x) || (x === 'parts' && !part) ? v : x)); return undefined;
  }, [kind, part, motion]); // eslint-disable-line react-hooks/exhaustive-deps
  const causes = useMemo(() => { const c = eq?.comps.find((q) => q.id === sel.cmp); return c ? causesOf(eq, c, plant) : null; }, [eq, sel.cmp, plant]); const bench = view === 'parts' && !!causes;

  /* ── One pain opened: its card stays while the stage shows the place it speaks of ── */
  const [painId, setPainId] = useState(null); const pains = useRef(null); pains.current = data?.pain; const at = useRef(null);
  const openPain = useCallback((id) => { const p = pains.current?.list.find((q) => q.id === id); setPainId(id); const to = id && id !== 'P7' ? { zone: p?.spot?.zone, eq: p?.spot?.eq } : {}; at.current = `${to.zone || ''}|${to.eq || ''}|`; go(to); }, [go]);
  const here = `${sel.zone || ''}|${sel.eq || ''}|${sel.cmp || ''}`; useEffect(() => { if (at.current != null && at.current !== here) setPainId(null); }, [here]); useEffect(() => { setPainId(null); }, [plant, mode]);
  /* ── One loss of the loss view opened: the same rule, its card stays while the stage shows its machine ── */
  const [lossId, setLossId] = useState(null); const lossAt = useRef(null);
  const openLoss = useCallback((r) => { setLossId(r?.id || null); setPainId(null); const to = r ? { zone: r.zone, eq: r.eq } : {}; lossAt.current = `${to.zone || ''}|${to.eq || ''}|`; go(to); }, [go]);
  useEffect(() => { if (lossAt.current != null && lossAt.current !== here) setLossId(null); }, [here]); useEffect(() => { setLossId(null); }, [plant, mode, painId, layers.loss]);
  /* ── One lot of cement followed back through the plant ── */
  const lotId = sp.get('lot'); const lot = mode === 'operate' && lotId ? data?.passport?.find((l) => l.id === lotId) || null : null; const setLot = useCallback((id, at) => setSp((p) => { const n = new URLSearchParams(p); for (const k of ['zone', 'eq', 'cmp', 'sig', 'pc', 'lot']) n.delete(k); if (id) n.set('lot', id); if (at) n.set('plant', at); return n; }, { replace: true }), [setSp]); const weak = data?.passport?.find((l) => l.key === 'weak')?.id; const lotOf = (grade) => data?.passport?.find((l) => l.key === 'lorry' && l.grade === grade)?.id;
  const painUp = !lot && mode === 'operate' && !!data?.pain && (painId || !sel.zone);

  /* ── Lorries: the simulation lives in the 3D stage; the page only knows which one is selected ── */
  const [sim, setSim] = useState(null); const [truck, setTruckRaw] = useState(null); const [follow, setFollow] = useState(false); const setTruck = useCallback((id) => { setTruckRaw(id); if (id) setModeRaw('operate'); else setFollow(false); }, []);
  useEffect(() => { setTruckRaw(null); setFollow(false); }, [plant, sim]); useEffect(() => { setFollow(false); }, [sel.zone, sel.eq, sel.cmp]);

  /* ── Time machine ── */
  const [tm, setTmRaw] = useState({ ...TM0, kpi: null }); const setTm = useCallback((p) => setTmRaw((x) => ({ ...x, ...p })), []); const T = data?.time[tm.tf]; const last = T ? T.now + T.steps : 0;
  useEffect(() => { if (!tm.playing || !T) return undefined; const id = setTimeout(() => setTmRaw((x) => { const i = (x.i ?? 0) + 1; return i >= last ? { ...x, i: last, playing: false } : { ...x, i }; }), motion ? 620 : 1100); return () => clearTimeout(id); }, [tm.playing, tm.i, last, T, motion]);
  const playTime = () => setTmRaw((x) => ({ ...x, playing: !x.playing, i: x.playing ? x.i : x.i == null || x.i >= last ? 0 : x.i })); const time = { ...tm, kpi: tm.kpi || data?.headline.find((k) => T?.kpis[k]) };

  /* ── What-if ── */
  const wi = useWhatIf(data, mode === 'whatif'); const [wiPlay, setWiPlay] = useState(false); const { step: wiStep, setStep: setWiStep, openBook } = wi;
  useEffect(() => { if (!wiPlay) return undefined; const id = setTimeout(() => { const n = (wiStep ?? 0) + 1; setWiStep(Math.min(48, n)); if (n >= 48) setWiPlay(false); }, 140); return () => clearTimeout(id); }, [wiPlay, wiStep, setWiStep]);
  const playRun = () => { if (!wiPlay && (wiStep == null || wiStep >= 48)) setWiStep(0); setWiPlay(!wiPlay); };

  /* ── Plans: every department's change alone, then all at once ── */
  const pl = usePlans(data, mode === 'plans', sp.get('asks')); const asks = mode === 'plans' && pl.chk ? packAsks(pl.chk.moves) : '';
  // The address always matches the open mode and the plans in it, so a reload or a shared link lands on the same view.
  const plansUp = !!pl.chk; useEffect(() => { if (mode === 'plans' && !plansUp) return; setSp((p) => { const n = new URLSearchParams(p); if (mode === 'operate') n.delete('mode'); else n.set('mode', mode); if (asks) n.set('asks', asks); else n.delete('asks'); return n; }, { replace: true }); }, [asks, mode, plansUp, setSp]);
  const pendCase = useRef(null); const toWhatIf = (levers, shocks, hours) => { pendCase.current = { levers, shocks, hours, grade: pl.grade, book: null, normal: false, found: null, locked: {} }; wi.startFrom(pl.base); setMode('whatif'); };
  const { patch: setCase } = wi; useEffect(() => { if (mode === 'whatif' && wi.B && pendCase.current) { const c = pendCase.current; pendCase.current = null; setCase(c); setWiStep(null); } }, [mode, wi.B, setCase, setWiStep]);
  // Both modes show the model's plant and not the live one. Whatever the stage reads from the model comes through here.
  const test = mode === 'whatif' || mode === 'plans'; const model = mode === 'whatif' ? wi.scene : mode === 'plans' ? pl.scene : null;

  /* ── Why ── */
  const [incId, setIncId] = useState(null); const [chain, setChain] = useState(0); const [tr, setTr] = useState(null); const [busy, setBusy] = useState(false); const pendBook = useRef(null);
  const incident = data?.incidents.find((i) => i.id === incId) || data?.incidents[0] || null;
  const setMode = useCallback((m, arg) => { setModeRaw(m); setTmRaw((x) => ({ ...x, i: null, playing: false })); if (m === 'why') { if (arg) setIncId(arg); setChain(0); } if (m === 'whatif' && arg) pendBook.current = arg; if (m !== 'operate') go({}); }, [go]);
  useEffect(() => { if (mode === 'whatif' && pendBook.current && wi.books.length) { const id = pendBook.current; pendBook.current = null; if (!openBook(id) && id === 'live') toast('info', 'No open incident to fix', 'Pick any playbook instead.'); } }, [mode, wi.books, openBook, toast]);
  const approve = async (inc, i) => { setBusy(true); try { await post(`/advisories/${inc.id}/apply`, { idx: i }); toast('success', 'Action approved', 'Recorded against the advisory. The plant responds over the next few minutes.'); reload(); } catch (e) { toast('danger', 'Could not approve', e.message); } finally { setBusy(false); } };

  /* ── Guided tours: the process walk and the AI patrol ── */
  const [walk, setWalk] = useState(null); // { kind, i, playing }
  const patrol = useMemo(() => {
    if (!data) return []; if (data.pain) return data.pain.list.filter((p) => p.show && p.spot).sort((a, b) => (b.loss?.v || 0) - (a.loss?.v || 0)).map((p) => ({ to: p.spot, title: `${p.short}${p.loss ? `: ₹${num(p.loss.v, 1)} lakh ${p.loss.per === 'once' ? 'once' : 'a month'}` : ''}`, text: p.line, ai: p.next ? `Next, for the ${p.next.who[0].toLowerCase()}${p.next.who.slice(1)}: ${p.next.text}` : null })); // the patrol walks the pains, largest first
    const out = data.incidents.slice(0, 3).map((i) => ({ to: { zone: i.zones[0], eq: data.equipment.find((e) => e.zone === i.zones[0] && (!i.line || e.line === i.line))?.id }, title: i.title, text: i.cause, ai: `Confidence ${i.confidence}%, about ₹${num(i.impactLakh)} lakh a month at stake. Next: ${i.actions.find((a) => !a.applied)?.text || 'all actions approved'}` }));
    for (const a of [...data.whatif.assets].filter((x) => !x.beyond).sort((x, y) => x.days - y.days).slice(0, 2)) { const e = data.equipment.find((x) => x.assetId === a.id || x.comps.some((c) => c.assetId === a.id)); if (e) out.push({ to: { zone: e.zone, eq: e.id, cmp: e.comps.find((c) => c.assetId === a.id)?.id }, title: `${a.name}: about ${a.days} days left`, text: `The failure window is ${a.low} to ${a.high} days. A planned repair costs about ₹${num(a.planned)} lakh; a breakdown about ₹${num(a.unplanned)} lakh.`, ai: 'Test running it to a planned stop in What-if.' }); }
    return out;
  }, [data]);
  const steps = useMemo(() => (!walk || !data ? [] : walk.kind === 'patrol' ? patrol : data.stages.map((s) => { const z = data.zones.find((q) => q.id === s.zone); return { to: { zone: s.zone }, title: s.title, text: s.text, ai: z?.ai?.length ? `AI here: ${z.ai.map((m) => m.name).join(' · ')}` : null }; })), [walk, data, patrol]);
  const goStep = (i, kind = walk?.kind) => { const list = kind === 'patrol' ? patrol : data.stages.map((s) => ({ to: { zone: s.zone } })); if (!list[i]) return; setWalk((w) => ({ kind, i, playing: w ? w.playing : true })); go(list[i].to); };
  useEffect(() => { setWalk(null); }, [plant]);
  useEffect(() => { if (!walk?.playing || !steps.length) return undefined; const id = setTimeout(() => { if (walk.i + 1 < steps.length) goStep(walk.i + 1); else setWalk({ ...walk, playing: false }); }, 8000); return () => clearTimeout(id); }, [walk, steps.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const inc = useIncident({ plant, type: data?.type, motion, reload, toast, onStart: (info) => { halt.end(); setWalk(null); setModeRaw('operate'); setTmRaw((x) => ({ ...x, i: null, playing: false })); setOverlay('ai'); go({ zone: info.zone }); }, onReset: () => { setWalk(null); setOverlay('health'); go({}); } });
  const startStop = (e) => { const m = plain?.equipment.find((q) => q.id === e?.id); if (!m) return; inc.setInc(null); setWalk(null); setModeRaw('operate'); setTmRaw((x) => ({ ...x, i: null, playing: false })); setIsolate(false); setView('solid'); setTruck(null); halt.start(plain, m); go({ zone: m.zone, eq: m.id }); };
  const startWalk = () => { halt.end(); inc.setInc(null); setModeRaw('operate'); setTmRaw((x) => ({ ...x, i: null, playing: false })); setOverlay('ai'); goStep(0, 'walk'); setWalk({ kind: 'walk', i: 0, playing: true }); };
  const startPatrol = () => { halt.end(); inc.setInc(null); setModeRaw('operate'); setTmRaw((x) => ({ ...x, i: null, playing: false })); setOverlay('health'); goStep(0, 'patrol'); setWalk({ kind: 'patrol', i: 0, playing: true }); };
  const stopWalk = () => { setWalk(null); go({}); };
  const ask = useAsk(data, sel, plant);

  /* ── What the stage shows ── */
  const played = mode === 'operate' && tm.i == null ? stop : null; const run = useMemo(() => (data && mode === 'operate' && tm.i == null ? runStates(data, played) : null), [data, mode, tm.i, played]);
  const events = useMemo(() => [...(data?.events || []), ...stopEvents(stop)], [data, stop]); const onEvent = (e) => { if (mode !== 'operate') setModeRaw('operate'); const i = e.inc && data.incidents.find((q) => q.id === e.inc); const zone = e.to?.zone || e.zone || i?.zones[0]; if (e.to) go(e.to); else if (zone) go({ zone, eq: data.equipment.find((q) => q.zone === zone && (!(e.line || i?.line) || !q.line || q.line === (e.line || i?.line)))?.id }); };
  const rags = useMemo(() => { if (!data) return {}; if (model) return model.rags; return Object.fromEntries(data.zones.map((z) => [z.id, tm.i == null ? z.overlays[overlay]?.rag || null : zoneRagAt(data, tm.tf, tm.i, z.id, overlay)])); }, [data, model, overlay, tm.i, tm.tf]);
  const live = useMemo(() => {
    if (!data) return {}; const s = model; const out = {};
    for (const e of data.equipment) {
      const g = (id) => { for (const c of e.comps) { const x = c.signals.find((q) => q.id === id); if (x?.v != null) return x.v; } return undefined; }; const st = { bzt: g('BZT'), shell: g('SHELL_DT'), redRiver: g('REDRIVER'), falseAir: g('FALSE_AIR'), fcao: g('FCAO'), level: e.dims.level };
      if (s) { if (['kiln', 'preheater', 'cooler'].includes(e.model)) { if (!s.line || !e.line || e.line === s.line) Object.assign(st, s.st); st.stopped = s.kiln < 0.03; st.rate = s.kiln; } if (e.model === 'silo' && e.zone === 'cementsilo' && s.cement != null) st.level = s.cement; if (e.id === 'clksilo' && s.clinker != null) st.level = s.clinker; if (e.zone === 'cementmill') { st.rate = s.mill; st.blaine = s.blaine; } }
      out[e.id] = played ? liveOf(played, run, e, st) : st;
    }
    return out;
  }, [data, model, played, run]);
  const upto = mode === 'plans' ? pl.scene?.seen : null; // the steps of a failure chain shown so far
  const traced = useMemo(() => { if (upto?.length) return new Set(upto.map((c) => c.zone)); if (!data || mode !== 'why') return null; if (tr) return new Set(trace(data.flow, tr.from, tr.dir).map((p) => p.zone)); return incident ? new Set(incident.chain.slice(0, chain + 1).map((c) => c.zone)) : null; }, [data, mode, tr, incident, chain, upto]);
  const marks = useMemo(() => new Set((data?.zones || []).filter((z) => z.advisories.length && !test).map((z) => data.equipment.find((e) => e.zone === z.id)?.id)), [data, test]);
  const eqRags = useMemo(() => (data && mode === 'operate' && tm.i == null && overlay === 'health' ? Object.fromEntries(data.equipment.map((e) => [e.id, e.rag])) : null), [data, mode, tm.i, overlay]);
  // Loss view: the plant goes grey and the machines that lose money turn red. 30-day figures, so it stands still while the page polls.
  const showLoss = layers.loss && !lot && !!data?.pain && mode === 'operate' && !bench && !played; const lost = useMemo(() => (showLoss ? lossMap(data) : null), [showLoss, data]); const lossKey = lost ? JSON.stringify(lost.by) : ''; const lossBy = useMemo(() => (lossKey ? JSON.parse(lossKey) : null), [lossKey]);
  // One answer at a time: the lot wins, because it is the last thing asked for.
  const lotKey = lot?.id; const way = useMemo(() => (lot ? wayOf(data, lot) : null), [plant, lotKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const answer = useMemo(() => way || (lossBy ? { by: lossBy } : null), [way, lossBy]);
  const labels = useMemo(() => {
    if (!data || !layers.labels) return [];
    if (bench) return causes.A.pieces.map((p, i) => { if (sel.pc && sel.pc !== p.id) return null; const r = causes.by[p.id]; const top = causes.list[0].p.id === p.id; return { key: p.id, eq: eq.id, cmp: sel.cmp, pc: p.id, code: String(i + 1).padStart(2, '0'), tag: top ? (causes.failing ? 'most likely cause' : 'watch first') : null, text: p.name, rag: r.state, p: (sel.pc === p.id ? 10 : 0) + (top ? 5 : 0) + RANK[r.state], on: sel.pc === p.id, pick: { zone: eq.zone, eq: eq.id, cmp: sel.cmp, pc: p.id } }; }).filter(Boolean);
    if (eq && !(lost && lossId)) return eq.comps.map((c) => { const s = speaker(c.signals) || c.signals[0]; const hot = layers.heat && skins(eq, live[eq.id]?.downH).find((q) => q.id === c.id); return { key: c.id, eq: eq.id, cmp: c.id, code: String(eq.comps.indexOf(c) + 1).padStart(2, '0'), text: c.name, value: hot ? `${num(hot.t)} °C` : s?.v != null ? reading(s) : null, rag: c.rag, p: (sel.cmp === c.id ? 10 : 0) + RANK[c.rag], on: sel.cmp === c.id, pick: { zone: eq.zone, eq: eq.id, cmp: c.id } }; });
    if (lot && way) return lotPlates(data, lot, way);
    if (lost) return lost.machines.map((m, i) => ({ key: m.eq, eq: m.eq, code: String(i + 1).padStart(2, '0'), text: m.name, value: `−₹${num(m.lakh, 1)} lakh`, rag: 'critical', loss: true, on: !!lossId && m.rows.some((r) => r.id === lossId), p: 20 - i, pick: { zone: m.zone, eq: m.eq, loss: m.rows[0].id } }));
    const seen = new Set();
    return data.equipment.map((e) => {
      const z = data.zones.find((q) => q.id === e.zone); const first = !seen.has(e.zone); seen.add(e.zone); const rag = rags[e.zone]; let tag = null; let value = null; let text = e.name.split(' (')[0];
      if (mode === 'whatif' && wi.res && first) { const r = wi.res.results.find((o) => o.zone === e.zone && Math.abs(o.plan - o.now) > 0.5 * 10 ** -o.dp) || wi.res.results.find((o) => o.zone === e.zone && o.guard); if (r) { text = r.label; value = `${num(wi.res.plan[r.id][wi.at], r.dp)} ${r.unit}`; } }
      if (mode === 'plans' && pl.chk && first) {
        const step = upto?.filter((c) => c.zone === e.zone).pop(); const hit = pl.both && !upto?.length ? pl.chk.hits.find((h) => h.zone === e.zone) : null; const mine = pl.both ? [] : pl.chk.plans.flatMap((p) => Object.entries(p.moves).map(([k, v]) => ({ p, l: pl.B.levers.find((q) => q.id === k) || pl.B.shocks.find((q) => q.id === k), v }))).filter((q) => q.l.zone === e.zone);
        if (step) { text = step.tag; value = step.val; } else if (hit) { text = hit.label; value = `${num(hit.v, hit.dp)} ${hit.unit}`; } else if (mine.length) { text = [...new Set(mine.map((q) => q.p.name))].join(', '); value = mine.map((q) => moveText(q.l, q.v)).join(', '); }
      }
      if (mode === 'why' && !tr && incident && first) { const k = incident.chain.findIndex((c) => c.zone === e.zone); if (k >= 0 && k <= chain) tag = `Step ${k + 1}`; }
      if (mode === 'operate' && e.daysToFailure && e.daysToFailure < 21) value = `${e.daysToFailure} days left`;
      const q = played && run[e.id]; const held = q && (q.s === 'stop' || q.s === 'wait'); if (q && (held || q.soft || q.buf)) value = q.buf || q.text;
      if (layers.heat && !test) value = `${num(hottest(e, live[e.id]?.downH).t)} °C`;
      return { key: e.id, eq: e.id, code: e.code, text, value, tag, rag: held ? (q.s === 'stop' ? 'critical' : 'warning') : q?.low ? 'warning' : rag, why: mode === 'operate' && tm.i == null && RANK[rag] ? z?.overlays[overlay]?.kpis?.find((k) => k.rag === rag) : null, on: sel.zone === e.zone, p: (sel.zone === e.zone ? 8 : 0) + (held ? 5 : q?.buf ? 2 : 0) + (tag || value || (first && z?.advisories.length) ? 4 : 0) + (RANK[rag] || 0) + (first ? 0.5 : 0), pick: { zone: e.zone, eq: e.id } };
    }).filter((l) => !(traced && !traced.has(data.equipment.find((e) => e.id === l.eq).zone)));
  }, [data, layers.labels, layers.heat, live, played, run, bench, causes, sel.pc, eq, sel.cmp, sel.zone, rags, mode, overlay, tm.i, wi.res, wi.at, tr, incident, chain, traced, lost, lossId, lot, way, test, upto, pl.chk, pl.both, pl.B]);
  const lossUp = !!lost && stageView === '3d' && !painId && !truck && (!!lossId || !sel.zone); // the side panel explains the red machines
  const flowNow = useMemo(() => (data ? data.flow.map((f) => ({ ...f, state: tm.i != null || test ? rags[f.from] || 'normal' : f.state })) : []), [data, tm.i, test, rags]);
  const rates = useMemo(() => (model ? { preheater: model.kiln, kiln: model.kiln, cooler: model.kiln, clksilo: model.kiln, cementmill: model.mill, cementsilo: model.mill } : played ? ratesOf(played, data) : null), [model, played, data]);
  /** The loss view: the whole plant, live, with nothing else open. */
  const showLosses = (on) => { if (on) { if (mode !== 'operate') setMode('operate'); setWalk(null); setTruck(null); setPainId(null); setTm({ i: null, playing: false }); go({}); } setLayers((l) => ({ ...l, loss: on, heat: on ? false : l.heat })); };
  const zoneSel = mode === 'why' && !tr && incident && !sel.eq ? null : sel.zone;
  // Looking through a gate camera: only while the gate is what is open on the 3D stage.
  const [eyeId, setEye] = useState(null); const atGate = sel.zone === 'gate' && stageView === '3d' && !test; const eye = atGate ? cameraOf(eyeId) : null; useEffect(() => { if (!atGate) setEye(null); }, [atGate]);
  // The gate has its own card; the machine list behind it opens on request.
  const [more, setMore] = useState(false); useEffect(() => { setMore(false); }, [sel.zone, plant]); const gateCard = mode === 'operate' && !!data?.yard && sel.zone === 'gate' && !painId && !sel.cmp && (!sel.eq || sel.eq === 'gate'); const road = { routes: layers.routes, setRoutes: (on) => setLayers({ ...layers, routes: on, traffic: on || layers.traffic }) };
  const tell = (c) => { navigator.clipboard?.writeText(`${data.plantName} gate: ${c.text} ${c.act}`).catch(() => {}); toast('info', 'Note drafted', `${c.text} ${c.act} The text is on your clipboard; nothing has been sent.`); };
  const state = useMemo(() => ({ sel: { eq: eq?.id || null, cmp: eq ? sel.cmp : null, pc: bench ? sel.pc : null, zone: zoneSel }, view: !eq || (view === 'parts' && !bench) ? 'solid' : view, apart, isolate: !!eq && isolate, layers, rags, eqRags, live, rates, lift: !!played, alarm: played && !stopNow(played).up ? played.eq : null, flow: flowNow, trace: traced, marks, motion, probe, truck, follow, eye, answer, stand: sel.zone ? null : stand }), [answer, truck, follow, eye, stand, sel.zone, eq, sel.cmp, sel.pc, bench, apart, zoneSel, view, isolate, layers, rags, eqRags, live, rates, played, flowNow, traced, marks, motion, probe]);
  const pick = useCallback((p) => { if (!p) return; if (p.loss) { openLoss({ id: p.loss, zone: p.zone, eq: p.eq }); return; } const zone = p.zone || data?.equipment.find((e) => e.id === p.eq)?.zone; go({ ...p, zone }); if (mode === 'why') setModeRaw('operate'); }, [go, data, mode, openLoss]);
  /** Taking apart needs one component: the one selected, or else the one that most needs a look. */
  const show = (k) => { if (sel.pc && k !== 'parts') go({ ...sel, pc: null }); if (k === 'parts' && !sel.cmp && eq) { const c = [...eq.comps].sort((a, b) => RANK[b.rag] - RANK[a.rag])[0]; go({ zone: eq.zone, eq: eq.id, cmp: c.id }); } setView(k); };
  const up = useCallback(() => go(sel.pc ? { ...sel, pc: null } : sel.sig ? { ...sel, sig: null } : sel.cmp ? { zone: sel.zone, eq: sel.eq } : sel.eq ? { zone: sel.zone } : {}), [go, sel]);
  useEffect(() => { const k = (e) => { if (e.key === 'Escape' && sel.zone && !e.defaultPrevented && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !document.querySelector('.app-modal, .kpi-drawer, [role="dialog"]')) { if (eye) setEye(null); else up(); } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [sel.zone, up, eye]);
  useEffect(() => { const f = () => setFull(document.fullscreenElement === grid.current && !!grid.current); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  const places = useMemo(() => (data ? placesOf(data.equipment) : []), [data]); const visit = (id) => { setPlaceMenu(false); setWalk(null); setTruck(null); setFollow(false); if (mode === 'why') setMode('operate'); go({}); setStand(id); };
  const toggleFull = () => { if (document.fullscreenElement) document.exitFullscreen(); else grid.current?.requestFullscreen?.().catch(() => toast('info', 'Full screen is not available in this browser')); };
  const picture = () => { const url = shot.current?.(); if (!url) return; const a = document.createElement('a'); a.href = url; a.download = `digital-twin-${plant}.jpg`; a.click(); };
  const counts = Object.values(rags).reduce((a, r) => { if (r) a[r] = (a[r] || 0) + 1; return a; }, {});

  /* ── Reports ── */
  const download = () => studio.open({
    title: 'Digital twin', subtitle: `${data.plantName} · zone status by overlay`, filters: [{ k: 'Plant', v: data.plantName }, { k: 'Overlay', v: overlay }],
    sections: [
      tableSection('zones', 'Zones', ['Zone', ...data.overlays.map((o) => o.label), 'Open advisories'], data.zones.map((z) => [z.name, ...data.overlays.map((o) => z.overlays[o.key]?.rag || '—'), z.advisories.length])),
      tableSection('outside', 'Signals outside limits', ['Machine', 'Part', 'Signal', 'Value', 'Limits', 'Status'], data.equipment.flatMap((e) => e.comps.flatMap((c) => c.signals.filter((s) => s.rag !== 'normal').map((s) => [e.name, c.name, s.label, `${num(s.v, s.dp)} ${s.unit || ''}`, `${s.lo ?? '—'} to ${s.hi ?? '—'}`, s.rag])))),
      tableSection('ai', 'AI models by zone', ['Zone', 'Model', 'Type', 'Live output'], data.zones.flatMap((z) => (z.ai || []).map((m) => [z.name, m.name, m.type, m.output]))),
      textSection('note', 'About this model', `${data.note} The 3D view is procedural (built from the site model), not a CAD or laser-scan model.`),
    ],
  });
  const downloadRun = () => { const { res, B, main, steps: st } = wi; const o = res.results.find((r) => r.id === main); const book = wi.books.find((b) => b.id === wi.book); studio.open({
    title: 'What-if report', subtitle: `${data.plantName} · ${book?.title || 'Own scenario'}`, filters: [{ k: 'Plant', v: data.plantName }, { k: 'Start', v: `${wi.normal ? 'Normal running' : 'Live values'} at ${stamp(wi.base.at, true)}` }, { k: 'Look ahead', v: hoursText(res.hours) }, { k: 'Grade', v: B.S.grade }],
    sections: [textSection('sum', 'Result', verdict(wi)), tableSection('res', 'Results', ['Result', 'Unit', 'Now', 'No action', 'With the plan', 'Likely range', 'Status'], res.results.map((r) => [r.label, r.unit, num(r.now, r.dp), num(r.none, r.dp), r.id === 'net' ? signed(r.plan, r.dp) : num(r.plan, r.dp), `${num(r.lo, r.dp)} to ${num(r.hi, r.dp)}`, r.lim ? r.rag : '—'])), seriesSection('run', `${o.label} (${o.unit})`, res.t.map((h, i) => ({ t: hoursText(h), plan: +res.plan[main][i].toFixed(3), none: +res.none[main][i].toFixed(3) })), 't', [{ key: 'plan', label: 'With the plan' }, { key: 'none', label: 'No action' }], o.dp), ...(st.length ? [tableSection('steps', 'Steps for the shift', ['#', 'Role', 'Step', 'Change', 'Watch', 'Stop if'], st.map((s, i) => [i + 1, s.role, s.text, s.move, s.watch, s.abort]))] : []), textSection('note', 'About the model', 'Estimates from a small process model that starts from the plant’s live simulated values. Its relations are typical published ones and are not yet fitted to Sagar’s data. A person approves every step; nothing writes to the control system.')],
  }); };

  const downloadPlans = () => { const { chk, B, sure } = pl; const r = plansReport(pl); studio.open({
    title: 'Plans put together', subtitle: `${data.plantName} · ${chk.plans.length} department plans`, filters: [{ k: 'Plant', v: data.plantName }, { k: 'Start', v: `${pl.base.mean > 1 ? `Mean of ${pl.base.mean} min up to` : 'Live values at'} ${stamp(pl.base.at, true)}` }, { k: 'Look ahead', v: hoursText(chk.hours) }, { k: 'Grade', v: B.S.grade }],
    sections: [textSection('sum', 'Result', plansVerdict(pl)), tableSection('plans', 'The plans', ...r.plans), tableSection('limits', 'Every limit, at its worst point', ...r.limits), ...(pl.both && r.clash.length ? [tableSection('clash', 'What clashes', ['Limit', 'Change', 'It takes', 'Part of each plan'], r.clash)] : []), ...(sure ? [textSection('sure', 'How sure', `Each relation was varied by about ±20% in ${sure.runs} test runs. The plans clash in ${sure.clash} of them. Each plan passes alone in ${sure.calm}.`)] : []), ...(r.checks.length ? [tableSection('checks', 'For a process engineer to check first', ['Warning', 'Assumed figure', 'Used here', 'Warning goes away if it is'], r.checks)] : []), textSection('note', 'About the model', 'Estimates from a small process model that starts from the plant’s live simulated values. Its relations are typical published ones, some are assumed, and none is fitted to Sagar’s data yet. A process engineer should check them before anyone acts. Nothing writes to the control system.')],
  }); };

  const pickSite = (v) => { setTmRaw({ ...TM0, kpi: null }); setIncId(null); setChain(0); setSp((p) => { const n = new URLSearchParams(p); for (const k of ['zone', 'eq', 'cmp', 'sig', 'pc', 'lot', 'asks']) n.delete(k); n.set('plant', v); return n; }, { replace: true }); };
  const card = walk || inc.inc || played; const head = data?.headline || []; const hv = (id) => (tm.i == null ? data.time['24H'].kpis[id]?.v[data.time['24H'].now] : kpiAt(data, tm.tf, id, tm.i));
  return (
    <div className="page twin-page">
      <PageHeader title="Digital twin" subtitle="The plant as one live model: open any machine, see why something happened, and test a change before making it"
        actions={<><div className="dt-site"><PlantSelect label="Site" value={plant} onChange={pickSite} includeAll={false} /></div>{data && <button type="button" className="app-control-btn btn-md" onClick={download}><Download size={14} /> Download page</button>}</>} />
      <PageAdvisoryStrip pageId="twin" match={(a) => a.plant === plant} />
      {data?.story && (
        <div className="twin-story">
          <Factory size={15} /><span><b>{data.plantName}</b> · {data.story}</span>
          {data.pain ? <span className="twin-story-ai"><Sparkles size={13} /> {[data.pain.top.raised ? `₹${num(data.pain.top.raised, 1)} lakh a month raised` : null, `₹${num(data.pain.top.notRaised, 1)} lakh a month that nobody has raised`, data.pain.top.once ? `₹${num(data.pain.top.once, 1)} lakh once if a machine breaks down` : null].filter(Boolean).join(' · ')}</span> : data.aiSummary && <span className="twin-story-ai"><Sparkles size={13} /> {data.aiSummary.models} AI models live{data.aiSummary.impactLakhMonth ? ` · ₹${data.aiSummary.impactLakhMonth} lakh/month at stake in open advisories` : ''}</span>}
          {walk?.kind !== 'walk' && <button type="button" className="app-primary-btn btn-sm" onClick={startWalk}><Route size={13} /> Walk the process</button>}
          {patrol.length > 0 && walk?.kind !== 'patrol' && <button type="button" className="app-control-btn btn-sm" onClick={startPatrol}><Bot size={13} /> AI patrol</button>}
          {!stop && stageView === '3d' && <button type="button" className="app-control-btn btn-sm" onClick={() => startStop(eq && canStop(eq) ? eq : likely(plain))}><OctagonPause size={13} /> Play a stop</button>}
          {isAdmin && !inc.inc && <button type="button" className="app-ai-btn btn-sm" onClick={inc.start}><Play size={13} /> Play the incident</button>}
          {isAdmin && <button type="button" className="app-ghost-btn btn-sm" onClick={() => { halt.end(); inc.reset(); }}><RotateCcw size={13} /> Reset demo</button>}
        </div>
      )}
      <FilterBar>
        <label className="fb-field fb-wide"><span className="app-label">Overlay</span><Segmented label="Overlay" options={(data?.overlays || [{ key: 'health', label: 'Health' }]).map((o) => ({ value: o.key, label: o.label, disabled: test }))} value={test ? null : overlay} onChange={setOverlay} /></label>
        <label className="fb-field"><span className="app-label">View</span><Segmented label="View" options={[{ value: '3d', label: '3D', disabled: !webgl }, { value: 'plan', label: 'Plan' }]} value={stageView} onChange={setStageView} /></label>
      </FilterBar>
      <PageState data={data} error={error} reload={reload}>
        {data && (
          <>
            <div className={`dt-grid ${full ? 'is-full' : ''}`} ref={grid}>
              <div className="dt-main">
                <div className={`twin-wrap dt-stage ${test ? 'is-wi' : ''}`}>
                  {stageView === '3d' ? (
                    <Suspense fallback={<div className="app-skeleton" style={{ height: '100%' }} />}>
                      <Twin3D equipment={data.equipment} type={data.type} plant={data.plant} yard={data.yard} dark={dark} tokens={t} state={state} labels={labels} onPick={pick} onTruck={setTruck} onSim={setSim} onLand={setStand} quality={quality} tour={home} shot={shot} />
                    </Suspense>
                  ) : <SiteDrawing equipment={data.equipment} type={data.type} plant={data.plant} plantName={data.plantName} rags={rags} eqRags={eqRags} flow={flowNow} marks={marks} selected={sel} onSelect={go} />}
                  <div className="twin-float tl dt-tools">
                    {(sel.zone || home > 0 || stand) && stageView === '3d' && <button type="button" className="dt-tool" onClick={() => { go({}); setHome((h) => h + 1); }}><Home size={13} /> Whole plant</button>}
                    {eq && stageView === '3d' && <div className="dt-seg" role="group" aria-label="How to show the machine">{VIEWS.map(([k, l, I]) => <button key={k} type="button" aria-pressed={view === k} className={view === k ? 'is-on' : ''} onClick={() => show(k)} disabled={(k === 'cut' || k === 'xray') && !INSIDE.has(eq.model)}><I size={12} /> {l}</button>)}<button type="button" aria-pressed={isolate} className={isolate ? 'is-on' : ''} onClick={() => setIsolate(!isolate)}>Alone</button></div>}
                    {atGate && <div className="dt-seg" role="group" aria-label="Look through a gate camera"><span className="dt-seg-h"><Cctv size={12} /> Cameras</span>{CAMERAS.map((c) => <button key={c.id} type="button" aria-pressed={eyeId === c.id} className={eyeId === c.id ? 'is-on' : ''} title={`${c.id}, ${c.name}`} onClick={() => setEye(eyeId === c.id ? null : c.id)}>{c.short}</button>)}</div>}
                    {stand === 'fly' && stageView === '3d' && <span className="dt-tool is-time">Flying over the plant. Drag to stop</span>}
                    {tm.i != null && !test && <span className="dt-tool is-time">{stamp(T.at + (tm.i - T.now) * T.stepMs, true)}{tm.i > T.now ? ' · AI forecast' : ' · history'}</span>}
                    {mode === 'whatif' && wi.res && <span className="dt-tool is-time">What-if · {hoursText(wi.res.t[wi.at])} after start</span>}
                    {mode === 'plans' && pl.chk && <span className="dt-tool is-time">{upto?.length ? `Plans and an upset · ${hoursText(upto[upto.length - 1].t)} after start` : pl.both ? 'Plans · all together' : 'Plans · one by one'}</span>}
                  </div>
                  <div className="twin-float tr dt-tools">
                    {stageView === '3d' && <div className="dt-menu"><button type="button" className="icon-btn sm" aria-label="Layers" aria-expanded={layerMenu} title="Layers" onClick={() => { setLayerMenu(!layerMenu); setPlaceMenu(false); }}><Layers size={14} /></button>
                      {layerMenu && <div className="dt-pop">{[['labels', 'Labels'], ['flow', 'Material flow'], ['status', 'Status colours'], ['traffic', 'Trucks'], ['routes', 'Truck routes']].map(([k, l]) => <label key={k}><input type="checkbox" checked={layers[k]} onChange={() => setLayers({ ...layers, [k]: !layers[k] })} /> {l}</label>)}<span className="dt-pop-h">Quality</span>{[['high', 'High'], ['balanced', 'Balanced'], ['lite', 'Lite']].map(([k, l]) => <label key={k}><input type="radio" name="dt-q" checked={quality === k} onChange={() => setQuality(k)} /> {l}</label>)}</div>}</div>}
                    {stageView === '3d' && <div className="dt-menu"><button type="button" className="icon-btn sm" aria-label="Stand in the plant or fly through it" aria-expanded={placeMenu} title="Stand in the plant or fly through it" onClick={() => { setPlaceMenu(!placeMenu); setLayerMenu(false); }}><Footprints size={14} /></button>
                      {placeMenu && <div className="dt-pop dt-places"><button type="button" disabled={!motion} title={motion ? undefined : 'Motion is switched off'} onClick={() => visit('fly')}><Play size={12} /> Fly through the plant</button><span className="dt-pop-h">Stand in the plant</span>{places.map((q) => <button key={q.id} type="button" aria-pressed={stand === q.id} className={stand === q.id ? 'is-on' : ''} onClick={() => visit(q.id)}>{q.name}</button>)}</div>}</div>}
                    {stageView === '3d' && <div className="dt-seg dt-views" role="group" aria-label="Views of the whole plant"><button type="button" aria-pressed={layers.heat} className={layers.heat ? 'is-on' : ''} title="Thermal view: how hot every surface is" onClick={() => { setLayers({ ...layers, heat: !layers.heat, loss: false }); if (!layers.heat && eq) setView('solid'); }}><Flame size={13} /> <span>Thermal</span></button>{data.pain && <button type="button" aria-pressed={showLoss} className={showLoss ? 'is-on is-loss' : ''} disabled={!!played} title={played ? 'Not while a stop is being played' : 'Loss view: where money is lost, why, and how to fix it'} onClick={() => showLosses(!showLoss)}><TrendingDown size={13} /> <span>Losses</span></button>}</div>}
                    {stageView === '3d' && <button type="button" className="icon-btn sm" aria-label="Save a picture" title="Save a picture" onClick={picture}><Camera size={14} /></button>}
                    <button type="button" className="icon-btn sm" aria-label={full ? 'Leave full screen' : 'Full screen'} title={full ? 'Leave full screen' : 'Full screen'} onClick={toggleFull}>{full ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</button>
                  </div>
                  {bench && stageView === '3d' && <><i key={`${causes.A.id}`} className="dt-wipe" aria-hidden="true" /><div className="twin-float dt-bench"><span>Together</span><input type="range" min="0" max="1" step="0.01" value={apart} onChange={(e) => setApart(+e.target.value)} aria-label="How far apart the pieces are" /><span>Apart</span><small>{causes.A.name}: typical build for this machine type, to be matched to Sagar’s drawings</small></div></>}
                  {lot && stageView === '3d' ? <div className="twin-float bl dt-key"><span><b>{lot.grade} ground {lotDay(lot.ground)}</b></span><span>Only the machines that made it keep their colour</span></div> : lost && stageView === '3d' ? <div className={`twin-float bl dt-key dt-heat ${card ? 'is-up' : ''}`}><span className="dt-ramp is-loss"><b>Lost here, ₹ lakh a month <small>30-day average, demo prices</small></b><i /><span className="dt-ticks">{ticksOf(lost.top).map(([v, k]) => <em key={v} style={{ left: `${k * 100}%` }}>{num(v, v && v < 1 ? 1 : 0)}</em>)}</span></span></div> : layers.heat && stageView === '3d' && !bench ? <div className={`twin-float bl dt-key dt-heat ${card ? 'is-up' : ''}`}><span className="dt-ramp"><b>Surface temperature, °C <small>measured, worked out or typical</small></b><i /><span className="dt-ticks">{IR_TICKS.map((q) => <em key={q}>{q}</em>)}</span></span></div> : !card && <div className="twin-float bl dt-key"><span><i className="rag-normal" /> {counts.normal || 0} normal</span><span><i className="rag-warning" /> {counts.warning || 0} warning</span><span><i className="rag-critical" /> {counts.critical || 0} critical</span><span className="hint">{stageView === '3d' ? <><Box size={11} /> {bench ? 'Select a piece to see how it fails. Esc goes back' : eq ? 'Select a part to go inside. Esc goes back' : 'Select any machine. Drag to turn, scroll to zoom'}</> : <><MapIcon size={11} /> Plan view</>}</span></div>}
                  {walk && !inc.inc && <TourCard name={walk.kind === 'patrol' ? 'AI patrol' : 'Process walkthrough'} steps={steps} state={walk} go={goStep} setState={setWalk} stop={stopWalk} />}
                  {played && !walk && !inc.inc && <StopCard x={{ ...halt, stop: played }} onShow={() => go({ zone: played.zone, eq: played.eq })} />}
                  <IncidentCard x={inc} zone={inc.inc ? data.zones.find((z) => z.id === inc.inc.info.zone) : null} motion={motion} />
                </div>
                {played && <p className="dt-kpis-note">Plant figures below are the live ones. They do not follow the stop being played.</p>}
                {!test && <div className="dt-kpis" role="list" aria-label="Headline KPIs">{head.map((id) => { const m = data.kpiMeta[id]; const s = data.time['24H'].kpis[id]; if (!m || !s) return null; const v = hv(id); const r = band(m, v); const d = tm.i == null ? null : v - s.v[data.time['24H'].now]; return <button key={id} type="button" role="listitem" onClick={() => openKpi({ id, label: m.label, value: num(v, m.dp), unit: m.unit, filters: { plant } })}><span>{m.label}</span><b style={{ color: r === 'normal' ? undefined : RAG_VAR[r] }}>{num(v, m.dp)}<small>{m.unit}</small></b><Mini pts={s.v.slice(0, data.time['24H'].now + 1).filter((q) => q != null)} rag={r} w={46} h={18} />{d != null && <em>now {signed(-d, m.dp)}</em>}</button>; })}</div>}
                {mode === 'whatif' ? <WhatIfDock wi={wi} play={playRun} playing={wiPlay} onDownload={downloadRun} go={go} /> : mode === 'plans' ? <PlansDock pl={pl} go={go} onDownload={downloadPlans} toWhatIf={toWhatIf} /> : <Timeline data={data} overlay={overlay} tm={time} set={setTm} play={playTime} events={events} onEvent={onEvent} />}
              </div>
              <aside className="dt-side" aria-label="Twin panel">
                <div className="dt-side-h"><Segmented label="Mode" options={MODES} value={mode} onChange={(m) => setMode(m)} />{sel.zone && mode !== 'operate' && <button type="button" className="icon-btn sm" aria-label="Clear the selection" onClick={() => go({})}><X size={13} /></button>}</div>
                <div className="dt-side-b" key={`${mode}|${lotId || ''}|${painId || ''}|${lossUp ? `loss${lossId || ''}` : ''}|${mode === 'operate' && !painId && !lossUp ? `${sel.zone}|${sel.eq}|${sel.cmp}|${sel.sig}|${sel.pc}` : ''}`}>
                  {lot && !truck && <Lot data={data} lot={lot} x={{ set: setLot, close: () => setLot(null), open: (p, id) => setLot(id, p), record: (id) => navigate(`/genealogy?plant=${plant}&batch=${id}`) }} />}
                  {lossUp && <Loss data={data} lost={lost} x={{ id: lossId, open: openLoss, openPain, show: (to) => { setLossId(null); go(to); }, setMode, close: () => { showLosses(false); go({}); } }} />}
                  {painUp && !lossUp && !truck && <Pain data={data} x={{ id: painId, open: openPain, go, show: (to) => { setPainId(null); go(to); }, setMode, weak, openLot: setLot, loss: showLoss, setLoss: stageView === '3d' ? showLosses : null }} />}
                  {mode === 'operate' && sim && !sel.cmp && !painId && !lossUp && (truck || sel.zone === 'packing') && <Trucks sim={sim} yard={data.yard} zone={gateCard ? null : sel.zone} x={{ truck, setTruck, follow, setFollow, lot: lotOf, openLot: (id) => { setTruck(null); setLot(id); }, ...road }} />}
                  {gateCard && !lossUp && !truck && <Gate sim={sim} yard={data.yard} name={data.plantName} meta={data.kpiMeta['y.tat']} inc={data.incidents.find((i) => i.zones.includes('gate') && i.actions.some((q) => !q.applied))} x={{ setTruck, look: setEye, setMode, more, setMore, tell, ...(sim ? road : {}) }} />}
                  {played && !sel.cmp && (!sel.eq || sel.eq === played.eq) && <StopPanel x={{ ...halt, stop: played }} go={go} />}
                  {mode === 'operate' && !lot && !painId && !lossUp && (!gateCard || more) && !(gateCard && truck) && <Inspector data={data} sel={sel} go={go} causes={causes} bench={bench} show={show} rags={rags} overlay={overlay} tm={tm} st={live[sel.eq] || {}} heat={layers.heat} run={run} onStop={stop ? null : startStop} onProbe={setProbe} setMode={setMode} openKpi={openKpi} plant={plant} open={(r) => navigate(`${r}?plant=${plant}`)} startWalk={startWalk} ask={ask.ask} />}
                  {mode === 'why' && <Why data={data} incId={incident?.id} setInc={setIncId} step={chain} setStep={setChain} go={go} setMode={setMode} approve={approve} busy={busy} motion={motion} tr={tr} setTr={setTr} />}
                  {mode === 'whatif' && <WhatIf wi={wi} />}
                  {mode === 'plans' && <Plans pl={pl} />}
                </div>
                <Ask a={ask} data={data} sel={sel} />
              </aside>
            </div>
            <SimNote text={data.note} />
          </>
        )}
      </PageState>
    </div>
  );
}
