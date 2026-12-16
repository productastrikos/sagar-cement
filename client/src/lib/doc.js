// Helpers that turn on-screen data into Document Studio sections (§9.4).
export const kpisSection = (cards, title = 'Key figures', id = 'kpis') => ({
  id, type: 'kpis', title,
  items: (cards || []).map((c) => ({ label: c.label, value: `${c.value}${c.unit ? ` ${c.unit}` : ''}`, sub: c.foot })),
});
export const tableSection = (id, title, cols, rows) => ({ id, type: 'table', title, cols: cols.map((c) => (typeof c === 'string' ? { h: c } : c)), rows: rows.map((r) => r.map((x) => (x == null ? '' : String(x)))) });
export const seriesSection = (id, title, data, xKey, series, dp = 1, stacked = false, axes) => ({ id, type: 'chart', title, chart: { kind: 'series', data, xKey, series, dp, stacked, axes } });
export const barSection = (id, title, rows, dp = 1, axes) => ({ id, type: 'chart', title, chart: { kind: 'bar', rows, dp, axes } });
export const trendSection = (id, title, series, dp = 1, label, axes) => ({ id, type: 'chart', title, chart: { kind: 'trend', series, dp, label: label || title, axes } });
export const textSection = (id, title, body) => ({ id, type: 'text', title, body });
export const aiSection = (id, title, body, bullets, engine) => ({ id, type: 'ai', title, body, bullets, engine });
export const plantFilter = (plant, name) => (plant ? [{ k: 'Plant', v: name }] : [{ k: 'Plant', v: 'All six plants' }]);

/** Turn an AI shift report (POST /sia/shift-report) into a Document Studio spec. */
export const shiftReportSpec = (r) => ({
  title: r.title, subtitle: r.subtitle, filters: [{ k: 'Scope', v: r.scopeName }, { k: 'Shift', v: `${r.shift.name} · ${r.shift.window} IST` }, { k: 'Summary by', v: r.llm ? r.engine : 'Templated from the live snapshot' }],
  sections: r.sections.map((s) => {
    if (s.type === 'table') return tableSection(s.id, s.title, s.cols, s.rows);
    if (s.type === 'ai') return aiSection(s.id, s.title, s.body, s.bullets, s.engine);
    return textSection(s.id, s.title, s.body);
  }),
});
