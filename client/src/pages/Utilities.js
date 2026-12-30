// Facility & utilities (BMS): a hub across six utility areas, and one detail
// view per area — buildings & HVAC, compressed air, cooling water, power
// quality & DG, water & emissions, fire & life safety. Read-only monitoring.
import React from 'react';
import { NavLink, useNavigate, useParams } from 'react-router-dom';
import { Building2, Download, Droplets, Flame, Gauge, Sparkles, Waves, Zap } from 'lucide-react';
import { usePoll } from '../lib/live';
import { useStudio } from '../lib/studio';
import { useTokens } from '../lib/tokens';
import { num } from '../lib/format';
import { kpisSection, tableSection, textSection } from '../lib/doc';
import { KpiRow } from '../components/Kpi';
import { PageAdvisoryStrip } from '../components/Advisory';
import { PageHeader, Panel, PageState, Stat, StatusChip, usePlantParam } from '../components/ui';
import { AlarmList, DomainTile, KpiTrend, LevelBar, PlantBar, SimNote, StateChip, Table } from '../components/factory';

export const AREA_META = {
  hvac: { title: 'Buildings & HVAC', icon: Building2, sub: 'Control room, lab, MCC/VFD rooms and offices — temperature, humidity and AHU status from the BMS' },
  air: { title: 'Compressed air', icon: Gauge, sub: 'Header pressure, compressor loading, specific power and leak load' },
  cooling: { title: 'Cooling water', icon: Waves, sub: 'Cooling-tower approach, supply temperature and water chemistry' },
  power: { title: 'Power quality & DG', icon: Zap, sub: 'Standby generators, UPS autonomy and incomer power quality' },
  water: { title: 'Water & emissions', icon: Droplets, sub: 'Water balance, STP/ETP and stack emissions (CEMS)' },
  fire: { title: 'Fire & life safety', icon: Flame, sub: 'Detectors, hydrant ring, fire pumps, impairments and hot-work permits' },
};
const ADV_MATCH = (plant, keys) => (a) => a.plant === plant && (keys ? keys.includes(a.key) : ['facility', 'utilities', 'safety'].includes(a.domain));
const AREA_ADV = { hvac: ['F1', 'F2'], air: ['F3'], cooling: ['F4'], power: ['F5', 'E1', 'PF'], water: ['F3'], fire: ['F8'] };

// The one AI line at the foot of a tile: the top open advisory for that area (its short title and monthly ₹ if it has one),
// or a quiet "No open advisory". Opens the advisory page, as the page advisory strip does.
const advValue = (a) => (a.impactLakh ? `₹${a.impactLakh} lakh${a.impactOnce ? ' one-off' : '/mo'}` : '');
function AreaAi({ list, failed }) {
  const navigate = useNavigate();
  if (failed) return <span className="dt-ai-none">AI advisories unavailable</span>;
  if (!list) return <span className="dt-ai-none">Checking AI advisories…</span>;
  if (!list.length) return <span className="dt-ai-none">No open advisory</span>;
  const go = (e) => { e.stopPropagation(); navigate('/advisory'); };
  return (
    <>
      <span role="link" tabIndex={0} className="dt-ai" title={`${list[0].title}${advValue(list[0]) ? ` · ${advValue(list[0])}` : ''} — open in AI advisory`} onClick={go}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(e); } }}>
        <Sparkles size={11} aria-hidden="true" /><span className="dt-ai-text">{list[0].short || list[0].title}</span>
        {advValue(list[0]) && <span className="dt-ai-val">· {advValue(list[0])}</span>}
      </span>
      {list.length > 1 && <span className="dt-ai-more">+{list.length - 1} more</span>}
    </>
  );
}

function AreaTabs({ plant, rags = {} }) {
  return (
    <nav className="area-tabs" aria-label="Utility areas">
      <NavLink end to={`/utilities?plant=${plant}`} className={({ isActive }) => `area-tab ${isActive ? 'is-active' : ''}`}>Overview</NavLink>
      {Object.entries(AREA_META).map(([k, m]) => (
        <NavLink key={k} to={`/utilities/${k}?plant=${plant}`} className={({ isActive }) => `area-tab ${isActive ? 'is-active' : ''}`}>
          {rags[k] && <span className={`kpi-rag-dot rag-${rags[k]}`} />}{m.title}
        </NavLink>
      ))}
    </nav>
  );
}

// One line above the tiles, every number taken from this page's own data.
function HubSummary({ areas, alarms, advisories }) {
  const normal = areas.filter((a) => a.rag === 'normal').length;
  const attention = areas.length - normal;
  return (
    <p className="dt-summary" aria-label="Utilities summary">
      <b>{normal}</b> normal · <b>{attention}</b> {attention === 1 ? 'needs' : 'need'} attention · <b>{alarms}</b> active alarm{alarms === 1 ? '' : 's'}
      {advisories !== null && <> · <b>{advisories}</b> open AI {advisories === 1 ? 'advisory' : 'advisories'}</>}
    </p>
  );
}

/* ── Hub ── */
function Hub() {
  const navigate = useNavigate();
  const studio = useStudio();
  const [plant, setPlant] = usePlantParam('MTP');
  const { data, error, reload } = usePoll('/utilities', { plant });
  const adv = usePoll('/advisories', { plant });
  // Open advisories for this plant, grouped by the area whose AREA_ADV keys they match (ranked order is kept).
  const openAdv = adv.data ? adv.data.list.filter((a) => a.plant === plant && a.status === 'open') : null;
  const advByArea = (k) => openAdv && openAdv.filter((a) => AREA_ADV[k].includes(a.key));
  const download = () => studio.open({
    title: 'Facility & utilities', subtitle: `${data.plantName} · building management and plant utilities`, filters: [{ k: 'Plant', v: data.plantName }],
    sections: [
      kpisSection(data.cards),
      tableSection('areas', 'Utility areas', ['Area', 'Status', 'Active alarms', 'Headline'], data.areas.map((a) => [a.title, a.rag, a.alarms, a.cards.map((c) => `${c.label} ${c.value}${c.unit ? ` ${c.unit}` : ''}`).join(' · ')])),
      tableSection('alarms', 'Active alarms', ['Severity', 'Area', 'Alarm'], data.alarms.map((a) => [a.sev, AREA_META[a.area]?.title || a.area, a.text])),
      textSection('note', 'About this data', data.estimated),
    ],
  });
  return (
    <div className="page">
      <PageHeader title="Facility & utilities" subtitle="Building management and plant utilities in one view — the systems that keep the process, the lab and the people running"
        actions={data && <button type="button" className="app-control-btn btn-md" onClick={download}><Download size={14} /> Download page</button>} />
      <PageAdvisoryStrip pageId="utilities" match={ADV_MATCH(plant)} />
      <PlantBar plant={plant} setPlant={setPlant} />
      <PageState data={data} error={error} reload={reload}>
        {data && <>
          <AreaTabs plant={plant} rags={Object.fromEntries(data.areas.map((a) => [a.key, a.rag]))} />
          <KpiRow cards={data.cards} cols={6} />
          <HubSummary areas={data.areas} alarms={data.alarms.length} advisories={openAdv && new Set(openAdv.filter((a) => Object.values(AREA_ADV).some((ks) => ks.includes(a.key))).map((a) => a.id)).size} />
          <div className="domain-grid">
            {data.areas.map((a) => {
              const m = AREA_META[a.key];
              return <DomainTile key={a.key} title={a.title} icon={m.icon} rag={a.rag} cards={a.cards} onOpen={() => navigate(`${a.route}?plant=${plant}`)}
                footer={(
                  <div className="dt-foot-col">
                    <div className="dt-foot-row">{a.alarms ? <><StatusChip tone={a.rag === 'critical' ? 'danger' : 'warning'}>{a.alarms} alarm{a.alarms > 1 ? 's' : ''}</StatusChip> Open {m.title.toLowerCase()}</> : <>No active alarms · open {m.title.toLowerCase()}</>}</div>
                    <div className="dt-foot-row"><AreaAi list={advByArea(a.key)} failed={!!adv.error && !adv.data} /></div>
                  </div>
                )} />;
            })}
          </div>
          <div className="split-wide is-even">
            <Panel eyebrow={`${data.alarms.length} active`} title="Alarms across utilities">
              <AlarmList alarms={data.alarms} routeFor={(a) => `/utilities/${a.area}?plant=${plant}`} />
              {data.areas.some((a) => !a.alarms) && <p className="faint small" style={{ marginTop: 12 }}>No active alarm in: {data.areas.filter((a) => !a.alarms).map((a) => a.title).join(', ')}.</p>}
            </Panel>
            <Panel eyebrow="What the BMS layer watches" title={`${data.plantName} estate`}>
              <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
                <Stat label="Conditioned rooms" value={data.assets.buildings} sub="CCR, lab, MCC, offices" />
                <Stat label="Air compressors" value={data.assets.compressors} sub="incl. standby" />
                <Stat label="Cooling towers" value={data.assets.towers} />
                <Stat label="DG sets" value={data.assets.dg} />
                <Stat label="CEMS stacks" value={data.assets.stacks} />
                <Stat label="Fire detectors" value={num(data.assets.detectors)} />
              </div>
            </Panel>
          </div>
          <SimNote text={data.estimated} />
        </>}
      </PageState>
    </div>
  );
}

/* ── Area renderers ── */
function BandGauge({ v, band, status }) {
  const lo = band[0] - 5; const hi = band[1] + 5;
  const at = (x) => `${((Math.max(lo, Math.min(hi, x)) - lo) / (hi - lo)) * 100}%`;
  return (
    <div className="band-gauge" role="img" aria-label={`${v} against band ${band[0]} to ${band[1]}`}>
      <div className="band" style={{ left: at(band[0]), width: `calc(${at(band[1])} - ${at(band[0])})` }} />
      <div className={`mark is-${status}`} style={{ left: at(v) }} />
    </div>
  );
}

function Hvac({ d }) {
  return (
    <div className="ent-grid">
      {d.map((b) => (
        <div key={b.id} className={`ent-card is-${b.status}`}>
          <div className="ent-head"><span className="ent-name" title={b.name}>{b.name}</span><StateChip s={b.status} /></div>
          <div className="row between"><div className="ent-big">{b.temp}<small>°C</small></div><div className="faint small">{b.rh}% RH</div></div>
          <BandGauge v={b.temp} band={b.band} status={b.status} />
          <div className="ent-kv">
            <span>Band</span><b>{b.band[0]}–{b.band[1]} °C</b>
            <span>Set point</span><b>{b.set} °C</b>
            <span>HVAC load</span><b>{b.kw} kW</b>
            <span>Occupancy</span><b>{b.occupancy || '—'}</b>
          </div>
          <div className="row wrap" style={{ gap: 4 }}>{b.ahus.map((a) => <StatusChip key={a.id} tone={a.state === 'tripped' ? 'danger' : a.state === 'standby' ? 'neutral' : 'success'}>{a.id} · {a.state}</StatusChip>)}</div>
        </div>
      ))}
    </div>
  );
}

function Air({ d }) {
  return <>
    <div className="stat-grid">
      <Stat label="Header pressure" value={`${d.headerBar} bar`} sub={`set ${d.setBar} · min ${d.minBar}`} tone={d.headerBar < d.minBar ? 'danger' : undefined} />
      <Stat label="Air delivered" value={`${num(d.flowNm3h)} Nm³/h`} sub={`${num(d.kw)} kW running`} />
      <Stat label="Specific power" value={`${d.specKwhNm3}`} sub="kWh/Nm³ · benchmark 0.11–0.13" />
      <Stat label="Leak cost" value={`₹${d.leakCostLakhYr}L/yr`} sub={`${d.leakPct}% leak load at ₹7/kWh`} tone="warning" />
    </div>
    <Table cols={[
      { h: 'Compressor', render: (c) => <><b>{c.id}</b> <span className="faint">· {c.serves}</span></> },
      { h: 'State', render: (c) => <StateChip s={c.state} /> },
      { h: 'Load', render: (c) => <div className="row"><LevelBar pct={c.loadPct} tone={c.loadPct > 95 ? 'warning' : 'accent'} /><span className="mono small">{c.loadPct}%</span></div> },
      { h: 'kW', num: true, render: (c) => num(c.kw) }, { h: 'Rated kW', num: true, k: 'ratedKw' },
    ]} rows={d.comps} />
  </>;
}

function Cooling({ d }) {
  return <>
    <div className="stat-grid">
      <Stat label="Ambient / wet bulb" value={`${d.ambient} / ${d.wetBulb} °C`} sub="site weather station" />
      <Stat label="CW supply" value={`${d.supplyC} °C`} sub="to gearboxes, lube, condenser" />
      <Stat label="Cycles of concentration" value={`${d.coc}×`} sub="target 4.5" tone={d.coc > 5.5 ? 'warning' : undefined} />
      <Stat label="Pump power" value={`${num(d.pumpKw)} kW`} />
    </div>
    <div className="ent-grid">
      {d.towers.map((t) => (
        <div key={t.id} className={`ent-card is-${t.state === 'offline' ? 'normal' : t.state}`}>
          <div className="ent-head"><span className="ent-name">{t.id} · {t.serves}</span><StateChip s={t.state} /></div>
          {t.state === 'offline' ? <div className="faint small">Out of service with its plant.</div> : <>
            <div className="ent-big">{t.approach}<small>°C approach</small></div>
            <div className="ent-kv"><span>Supply</span><b>{t.supplyC} °C</b><span>Return</span><b>{t.returnC} °C</b><span>Flow</span><b>{num(t.flowM3h)} m³/h</b><span>Fans</span><b>{t.fans}</b></div>
          </>}
        </div>
      ))}
    </div>
  </>;
}

function Power({ d }) {
  return <>
    <div className="stat-grid">
      <Stat label="DG readiness" value={`${d.readiness}%`} tone={d.readiness < 99 ? 'danger' : undefined} />
      <Stat label="UPS autonomy" value={`${d.upsMin} min`} tone={d.upsMin < 30 ? 'warning' : undefined} />
      <Stat label="Voltage unbalance" value={`${d.voltUnbal}%`} sub="limit 2%" tone={d.voltUnbal > 2 ? 'warning' : undefined} />
      <Stat label="Incomer" value={`${d.gridKv} kV`} sub={`PF ${d.pf} · THD ${d.thdV}% · MD ${d.mdPct}%`} />
    </div>
    <div className="ent-grid">
      {d.dg.map((g) => (
        <div key={g.id} className={`ent-card is-${g.state === 'ready' ? 'normal' : 'alarm'}`}>
          <div className="ent-head"><span className="ent-name">{g.id} · {num(g.kva)} kVA</span><StateChip s={g.state} /></div>
          <div className="faint small">{g.serves}</div>
          <div className="row"><LevelBar pct={g.fuelPct} tone={g.fuelPct < 40 ? 'warning' : 'success'} /><span className="mono small">{g.fuelPct}% diesel</span></div>
          <div className="ent-kv"><span>Last test</span><b>{g.lastTest}</b><span>Run hours</span><b>{num(g.runHrs)}</b><span>Autonomy</span><b>{g.autonomyH} h</b></div>
        </div>
      ))}
    </div>
    <Table cols={[{ h: 'UPS', k: 'id' }, { h: 'Rating', render: (u) => `${u.kva} kVA` }, { h: 'Serves', k: 'serves' }, { h: 'Autonomy', render: () => `${d.upsMin} min` }]} rows={d.ups} />
  </>;
}

function Water({ d }) {
  return <>
    <div className="stat-grid">
      <Stat label="Specific water" value={`${d.specificM3t} m³/t`} sub={`${num(d.dailyM3)} m³ today`} />
      <Stat label="Recycled" value={`${d.reusePct}%`} sub="zero liquid discharge" />
      <Stat label="STP outlet BOD" value={`${d.stpBod} mg/L`} sub="consent limit 30" />
      <Stat label="Reservoir" value={`${d.reservoirPct}%`} />
    </div>
    <Table cols={[
      { h: 'Stack', render: (s) => <><b>{s.id}</b> <span className="faint">· {s.name}</span></> },
      { h: 'PM mg/Nm³', num: true, render: (s) => <span className={s.status !== 'normal' ? `rag-text-${s.status === 'alarm' ? 'critical' : 'warning'}` : ''}>{s.pm}</span> },
      { h: 'Limit', num: true, k: 'pmLimit' }, { h: 'NOx', num: true, render: (s) => s.noxV ?? '—' }, { h: 'SO₂', num: true, render: (s) => s.so2 ?? '—' },
      { h: 'Status', render: (s) => <StateChip s={s.status} /> },
    ]} rows={d.stacks} />
    <Table cols={[{ h: 'Treatment', k: 'name' }, { h: 'Capacity', num: true, render: (s) => (s.capM3d ? `${num(s.capM3d)} m³/d` : '—') }, { h: 'Load', num: true, render: (s) => (s.loadPct != null ? `${s.loadPct}%` : '—') }, { h: 'BOD mg/L', num: true, render: (s) => s.bod ?? '—' }]} rows={d.streams} />
  </>;
}

function Fire({ d }) {
  return <>
    <div className="stat-grid">
      <Stat label="Hydrant ring" value={`${d.hydrantBar} bar`} sub={`minimum ${d.minBar} · jockey ${d.jockeyStartsHr}/h`} tone={d.hydrantBar < d.minBar ? 'danger' : undefined} />
      <Stat label="Detectors healthy" value={`${d.detHealth}%`} sub={`${num(d.detectors)} addressable`} />
      <Stat label="Impairments" value={d.impairments.length} sub="under permit" tone={d.impairments.length > 1 ? 'warning' : undefined} />
      <Stat label="Last mock drill" value={`${d.drillDays} days`} />
    </div>
    <div className="grid-2">
      <Table cols={[{ h: 'Zone', k: 'name' }, { h: 'Detection', k: 'kind' }, { h: 'Healthy', num: true, render: (z) => `${z.healthy}/${z.detectors}` }, { h: 'Status', render: (z) => <StateChip s={z.status} /> }]} rows={d.zones} />
      <div className="section-gap">
        <Table cols={[{ h: 'Pump', k: 'name' }, { h: 'State', render: (p) => <StateChip s={p.state} /> }]} rows={d.pumps} />
        <Table cols={[{ h: 'Impairment', k: 'what' }, { h: 'Since', k: 'since' }, { h: 'Fire watch', render: (i) => (i.fireWatch ? <StatusChip tone="success">Posted</StatusChip> : <StatusChip tone="danger">None</StatusChip>) }]} rows={d.impairments} />
      </div>
    </div>
    <Table cols={[{ h: 'Hot-work permit', k: 'id' }, { h: 'Area', k: 'area' }, { h: 'Valid until', k: 'until' }, { h: 'Gas test', k: 'gasTest' }]} rows={d.hotWork} />
  </>;
}

const RENDER = { hvac: Hvac, air: Air, cooling: Cooling, power: Power, water: Water, fire: Fire };
const DETAIL_TITLE = { hvac: 'Rooms and their bands', air: 'Compressor house', cooling: 'Cooling towers', power: 'Emergency power', water: 'Stacks and treatment', fire: 'Fire zones and permits' };

function Area({ area }) {
  const t = useTokens();
  const studio = useStudio();
  const [plant, setPlant] = usePlantParam('MTP');
  const { data, error, reload } = usePoll(`/utilities/${area}`, { plant });
  const meta = AREA_META[area];
  const R = RENDER[area];
  const download = () => studio.open({
    title: meta.title, subtitle: `${data.plantName} · ${meta.sub}`, filters: [{ k: 'Plant', v: data.plantName }],
    sections: [kpisSection(data.cards), tableSection('alarms', 'Active alarms', ['Severity', 'Alarm'], data.alarms.map((a) => [a.sev, a.text])), textSection('note', 'About this data', data.estimated)],
  });
  return (
    <div className="page">
      <PageHeader title={meta.title} subtitle={meta.sub} breadcrumb={<NavLink to={`/utilities?plant=${plant}`}>Facility & utilities</NavLink>}
        actions={data && <button type="button" className="app-control-btn btn-md" onClick={download}><Download size={14} /> Download page</button>} />
      <PageAdvisoryStrip pageId={`utilities-${area}`} match={ADV_MATCH(plant, AREA_ADV[area])} />
      <PlantBar plant={plant} setPlant={setPlant} />
      <AreaTabs plant={plant} />
      <PageState data={data} error={error} reload={reload}>
        {data && <>
          <KpiRow cards={data.cards} cols={data.cards.length >= 6 ? 6 : data.cards.length === 5 ? 5 : 4} />
          <Panel eyebrow={data.plantName} title={DETAIL_TITLE[area]}><div className="section-gap"><R d={data.detail} /></div></Panel>
          <div className="split-wide">
            <Panel eyebrow="Last 24 hours · forecast with 95% range" title={`${data.trendLabel}${data.trendUnit ? ` (${data.trendUnit})` : ''}`}>
              <KpiTrend series={data.trend} label={data.trendLabel} unit={data.trendUnit} dp={data.trendDp} t={t} height={230} />
            </Panel>
            <Panel eyebrow={`${data.alarms.length} active`} title="Alarms">
              <AlarmList alarms={data.alarms} />
              <div className="mt-12"><SimNote text={data.estimated} /></div>
            </Panel>
          </div>
        </>}
      </PageState>
    </div>
  );
}

export default function Utilities() {
  const { area } = useParams();
  if (area && AREA_META[area]) return <Area key={area} area={area} />;
  return <Hub />;
}
