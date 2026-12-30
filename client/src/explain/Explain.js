// Plain-word explanations for the whole app. One provider around the pages:
// it marks every technical box, title, table head and short form it can explain
// (words.js, terms.js), and a click or Enter on one opens a short, clear card.
// The pages need no change. Nothing is added inside them: the marks are
// attributes and a text highlight, so React never sees a foreign element.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { ArrowLeft, BookOpen, X } from 'lucide-react';
import { explain, explainTerm } from './find';
import { GLOSSARY, isUnit, shortForms, termOf } from './terms';
import './explain.css';

const Ctx = createContext(() => {});
/** open(card): a card from explain() or explainTerm(), or 'all' for the list of short forms. */
export const useExplain = () => useContext(Ctx);

// Boxes that can be explained: [selector, kind, how to read the label, the value and the small print].
const text = (n) => (n?.textContent || '').replace(/\s+/g, ' ').trim();
const BOXES = [
  ['.stat', 'stat', (n) => [text(n.querySelector('.stat-label')), text(n.querySelector('.stat-value')), text(n.querySelector('.stat-sub'))]],
  ['.app-mini-stat', 'mini', (n) => [text(n.querySelector('.l')), text(n.querySelector('.v')), '']],
  ['.panel-title', 'title', (n) => [text(n), n.nextElementSibling?.matches('.dt-big') ? [...n.nextElementSibling.children].slice(0, 2).map(text).join(' ') : '', text(n.closest('.panel-head')?.querySelector('.astk-eyebrow'))]],
  ['main th', 'th', (n) => [n.firstElementChild ? [...n.childNodes].map((c) => text(c)).filter(Boolean).join(' ') : text(n), '', '']],
  ['main dt, .dt-side dt', 'dt', (n) => [text(n), text(n.nextElementSibling?.tagName === 'DD' ? n.nextElementSibling : null).slice(0, 90), '']],
  ['.fb-range > .app-label', 'label', (n) => [text(n), '', '']],
];
const SEL = BOXES.map((b) => b[0]).join(', ');
const BUSY = 'a, button, input, select, textarea, summary, label, [role="button"], [role="tab"], [role="slider"], [contenteditable="true"], .is-clickable, canvas, .recharts-surface, .dt-labels, .app-drawer-head'; // these already do something on a click
const SKIP = 'script, style, svg, .dt-labels, .explain, .app-sidebar, .toast-stack, .app-studio, input, textarea, select, option, [aria-hidden="true"]';

function cardOf(n) {
  const b = BOXES.find(([s]) => n.matches(s)); if (!b) return null;
  const [label, value, context] = b[2](n); return label ? explain({ label, kind: b[1], value, context }) : null;
}
/** The short form under the pointer, if any: { key, node, at, end }. */
function wordAt(e) {
  const p = document.caretPositionFromPoint ? document.caretPositionFromPoint(e.clientX, e.clientY) : null; const r = !p && document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null;
  const node = p?.offsetNode || r?.startContainer; const off = p ? p.offset : r?.startOffset; if (!node || node.nodeType !== 3 || node.parentElement?.closest('svg')) return null;
  const hit = shortForms(node.data).find((s) => off >= s.at && off <= s.end); if (!hit) return null;
  const box = document.createRange(); box.setStart(node, hit.at); box.setEnd(node, hit.end); const q = box.getBoundingClientRect(); // the caret snaps to the nearest letter, also from empty space
  return e.clientX >= q.left - 2 && e.clientX <= q.right + 2 && e.clientY >= q.top - 2 && e.clientY <= q.bottom + 2 ? { ...hit, node } : null;
}
const busy = (t) => { const b = t.closest(BUSY); return b && !(b.tagName === 'LABEL' && t.closest('.fb-range > .app-label')); };

/** Marks what can be explained, now and after every change of the page. */
function useMarks(path) {
  useEffect(() => {
    let timer = 0; const canLight = typeof CSS !== 'undefined' && CSS.highlights && typeof window.Highlight === 'function';
    const scan = () => {
      timer = 0;
      document.querySelectorAll(SEL).forEach((n) => { const on = !n.closest('.explain') && !n.closest('button, a, .is-clickable') && !!cardOf(n);
        if (on === n.hasAttribute('data-explain')) return;
        if (on) { n.setAttribute('data-explain', ''); if (!n.hasAttribute('tabindex')) { n.setAttribute('tabindex', '0'); n.setAttribute('data-explain-tab', ''); } if (!n.title) n.title = 'Select for a plain explanation'; }
        else { n.removeAttribute('data-explain'); if (n.hasAttribute('data-explain-tab')) { n.removeAttribute('tabindex'); n.removeAttribute('data-explain-tab'); } if (n.title === 'Select for a plain explanation') n.removeAttribute('title'); } });
      if (!canLight) return;
      // Short forms in running text: a dotted line under the first one of each kind in every panel.
      const seen = new Map(); const ranges = []; const roots = [document.querySelector('main'), document.querySelector('.app-drawer-body')].filter(Boolean);
      for (const root of roots) { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
        while ((n = w.nextNode())) { if (n.data.length < 2) continue; const hits = shortForms(n.data); if (!hits.length) continue; const el = n.parentElement; if (!el || el.closest(SKIP) || el.closest(BUSY) || el.closest('[data-explain]')) continue;
          const zone = el.closest('.astk-panel, .page-header-block, .callout, .dt-sec, section, li, .app-drawer-body') || root; const had = seen.get(zone) || seen.set(zone, new Set()).get(zone);
          for (const h of hits) { if (isUnit(h.key) || had.has(h.key)) continue; had.add(h.key); const r = document.createRange(); r.setStart(n, h.at); r.setEnd(n, h.end); ranges.push(r); } } }
      CSS.highlights.set('explain-term', new window.Highlight(...ranges));
    };
    const ask = () => { if (!timer) timer = setTimeout(() => (window.requestIdleCallback ? window.requestIdleCallback(scan, { timeout: 600 }) : scan()), 350); };
    const mo = new MutationObserver((list) => { if (list.some((m) => { const el = m.target.nodeType === 1 ? m.target : m.target.parentElement; return el && !el.closest('.dt-labels, .explain, svg'); })) ask(); });
    mo.observe(document.body, { childList: true, characterData: true, subtree: true }); scan();
    return () => { mo.disconnect(); clearTimeout(timer); if (canLight) CSS.highlights.delete('explain-term'); };
  }, [path]);
}

function All({ pick }) {
  const [q, setQ] = useState(''); const flat = (t) => t.toLowerCase().replace(/[-₀-₉]/g, (c) => (c === '-' ? ' ' : String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c)))); const s = flat(q.trim()); // "waste heat" finds waste-heat, "co2" finds CO₂
  const list = GLOSSARY.map(termOf).filter((t) => !s || flat(`${t.key} ${t.full} ${t.say}`).includes(s));
  return <><input className="app-input explain-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search, for example WHRS" aria-label="Search the short forms" />
    <Terms list={list} pick={pick} />{!list.length && <p className="explain-none">Nothing found for “{q}”.</p>}</>;
}
const Terms = ({ list, pick }) => <dl className="explain-terms">{list.map((t) => <React.Fragment key={t.key}><dt>{pick ? <button type="button" onClick={() => pick(explainTerm(t.key))}>{t.key}</button> : t.key}</dt><dd><b>{t.full}</b>{t.say}</dd></React.Fragment>)}</dl>;

function Card({ stack, push, back, close }) {
  const ref = useRef(null); const card = stack[stack.length - 1]; const all = card === 'all';
  useEffect(() => { const d = ref.current; const from = document.activeElement; if (!d.open) d.showModal(); const hush = (e) => e.stopPropagation(); d.addEventListener('keydown', hush); return () => { d.removeEventListener('keydown', hush); if (d.open) d.close(); from?.focus?.({ preventScroll: true }); }; }, []); // Escape closes this card only, not the drawer or the machine behind it
  useEffect(() => { const d = ref.current; d.querySelector('.explain-body')?.scrollTo(0, 0); d.querySelector('h2')?.focus({ preventScroll: true }); }, [card]);
  return (
    <dialog ref={ref} className="explain" aria-labelledby="explain-title" onClose={close} onClick={(e) => { if (e.target === ref.current) close(); }}>
      <div className="explain-in">
        <header>{stack.length > 1 && <button type="button" className="icon-btn sm" aria-label="Back" onClick={back}><ArrowLeft size={15} /></button>}<div><small>{all ? 'Glossary' : card.term ? 'Short form' : 'In simple words'}</small><h2 id="explain-title" tabIndex={-1}>{all ? 'All short forms' : card.title}</h2></div><button type="button" className="icon-btn sm" aria-label="Close" onClick={close}><X size={15} /></button></header>
        <div className="explain-body">{all ? <All pick={push} /> : <>
          {card.value && <p className="explain-value"><small>On screen now</small>{card.value}</p>}
          {card.full && <p className="explain-full">{card.full}</p>}
          {card.say && <section>{!card.term && <h3>What it is</h3>}<p>{card.say}</p></section>}
          {card.read && <section><h3>How to read it</h3><p>{card.read}</p></section>}
          {card.why && <section><h3>Why it matters</h3><p>{card.why}</p></section>}
          {card.terms.length > 0 && <section><h3>Short forms here</h3><Terms list={card.terms} /></section>}
        </>}</div>
        {!all && <footer><button type="button" className="app-ghost-btn btn-sm" onClick={() => push('all')}><BookOpen size={13} /> All short forms</button></footer>}
      </div>
    </dialog>
  );
}

export default function ExplainProvider({ children }) {
  const [stack, setStack] = useState([]); const { pathname } = useLocation(); useMarks(pathname);
  const open = useCallback((c) => { if (c) setStack([c]); }, []); useEffect(() => { setStack([]); }, [pathname]);
  useEffect(() => {
    const find = (e) => { const t = e.target; if (!(t instanceof Element) || t.closest('.explain') || busy(t)) return null; const n = t.closest(SEL); const c = n && cardOf(n); if (c) return c; const w = e.type === 'keydown' ? null : wordAt(e); return w && explainTerm(w.key); };
    const click = (e) => { if (e.button || e.defaultPrevented || String(window.getSelection?.() || '').trim()) return; const c = find(e); if (c) { e.preventDefault(); e.stopPropagation(); open(c); } };
    const key = (e) => { if ((e.key !== 'Enter' && e.key !== ' ') || !(e.target instanceof Element) || !e.target.matches('[data-explain]')) return; const c = cardOf(e.target); if (c) { e.preventDefault(); e.stopPropagation(); open(c); } };
    let last = 0; let el = null; const move = (e) => { if (e.timeStamp - last < 60) return; last = e.timeStamp; const t = e.target; const on = t instanceof Element && !t.closest('.explain, [data-explain], .dt-stage') && !busy(t) && wordAt(e) ? t : null; if (on !== el) { el?.classList.remove('explain-hot'); on?.classList.add('explain-hot'); el = on; } };
    document.addEventListener('click', click, true); document.addEventListener('keydown', key, true); document.addEventListener('pointermove', move, { passive: true });
    return () => { document.removeEventListener('click', click, true); document.removeEventListener('keydown', key, true); document.removeEventListener('pointermove', move); };
  }, [open]);
  const push = useCallback((c) => setStack((s) => [...s, c]), []); const back = useCallback(() => setStack((s) => s.slice(0, -1)), []); const close = useCallback(() => setStack([]), []);
  const card = useMemo(() => stack.length > 0 && createPortal(<Card stack={stack} push={push} back={back} close={close} />, document.body), [stack, push, back, close]);
  return <Ctx.Provider value={open}>{children}{card}</Ctx.Provider>;
}

/** The same words inside another panel, such as the KPI drawer. Shows nothing for a label it does not know. */
export function InWords({ label, unit }) {
  const open = useExplain(); const c = explain({ label, kind: 'kpi', context: unit || '' }); if (!c) return null;
  return <section className="explain-inline"><h3>In simple words</h3>{c.say && <p>{c.say}</p>}{(c.read || c.why) && <p className="is-more">{[c.read, c.why].filter(Boolean).join(' ')}</p>}
    {c.terms.length > 0 && <div>{c.terms.map((t) => <button key={t.key} type="button" onClick={() => open(explainTerm(t.key))} aria-label={`What does ${t.key} mean?`}>{t.key}</button>)}</div>}</section>;
}
