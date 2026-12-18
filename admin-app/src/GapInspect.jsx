// ════════════════════════════════════════════════════════════════
// وثيقة المبادرة ووضع الفحص في صفحة الإدارة (تصور لوحة الفجوات م5)، وتقرير الفجوات (م6)
// ════════════════════════════════════════════════════════════════
// «الوثيقة»: الوثيقة مرسومة داخل الصفحة (capstoneEmbedHtml + DocFrame بالجاهزية) وبجوارها لوحة الفجوات نفسها التي يراها الخبير،
// بدور الإدارة (كل الإشارات). «فحص»: ملء الشاشة، الوثيقة في جانب واللوحة في الآخر، والنقر على فجوة يقفز إلى موضعها.
// كلاهما داخل الصفحة فلا نافذة منبثقة يحجبها المتصفح. المكوّنات من مصدرها الواحد (shared/ui)
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import DocFrame from '../../shared/ui/DocFrame.jsx';
import GapPanel from '../../shared/ui/GapPanel.jsx';
import { gapSignals, sectionTitles } from '../../shared/ui/gap-panel.js';
import { docScrollTo, listenDocOpen } from '../../shared/ui/doc-scroll.js';
import { GAP_PANEL_AR } from '../../supabase/functions/leaders-api/labels.js';
import { exportProgress } from '../../src/lib/brand/export-progress.js';
import { downloadDoneAr, downloadErrorAr } from '../../src/lib/brand/download-errors.js';

// الرسم مربوط بالوثيقة نفسها: وثيقة جديدة (إعادة تحميل بعد إجراء أو تعديل) تُرسم من جديد ويُمحى خطأ سابقها،
// فلا تخالف اللوحة المحسوبة من الجديدة وثيقةً قديمة في الإطار. الوثيقة نفسها لا تُرسم مرتين
export function useDocHtml(doc, on) {
  const [st, setSt] = useState({ doc: null, html: '', err: '' });
  useEffect(() => {
    if (!on || !doc || st.doc === doc) return undefined;
    let live = true;
    setSt({ doc, html: '', err: '' });
    import('../../shared/capstone-render.js').then(({ capstoneEmbedHtml }) => capstoneEmbedHtml(doc, { keepReadiness: true, kind: 'working', annex: true, empties: true }))
      .then((x) => { if (live) setSt({ doc, html: x.blocked ? '' : x.html || '', err: x.blocked ? x.message || '' : '' }); },
        (e) => { console.error('gap doc render:', e); if (live) setSt({ doc, html: '', err: downloadErrorAr(e) }); });
    return () => { live = false; };
  }, [doc, on]);
  return st.doc === doc ? { html: st.html, err: st.err } : { html: '', err: '' };
}

// قناتا القفز: إطار «الوثيقة» وإطار «فحص» قد يُفتحان معًا، وكل لوحة تقفز في إطارها وحده
const VIEW_CH = 'gap-view';
const INSPECT_CH = 'gap-inspect';
const jumpView = docScrollTo(VIEW_CH);
const jumpInspect = docScrollTo(INSPECT_CH);
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])';

/** لوحة الإدارة: دور admin بكل الإشارات @param {{ d: any, onJump?: any, gapsFirst?: boolean }} p */
export function AdminGapPanel({ d, onJump = null, gapsFirst = false }) {
  const signals = useMemo(() => gapSignals(d.doc, { scores: d.review?.scores || d.doc?.review?.scores || null, ai: d.ai, checks: d.checks }), [d]);
  const titles = useMemo(() => sectionTitles(d.doc), [d.doc]);
  const lv = d.doc?.review_levels || {};
  if (!lv.frameworks?.length) return <p className="la-muted small" data-testid="gap-panel-empty">{GAP_PANEL_AR.noCriteria}</p>;
  return <GapPanel frameworks={lv.frameworks} chapters={lv.chapters || []} signals={signals} role="admin" onJump={onJump} titles={titles} gapsFirst={gapsFirst}
    scores={d.review?.scores || d.doc?.review?.scores || null} assessed={Array.isArray(d.doc?.rubric) ? d.doc.rubric : null} />;
}

/** وضع الفحص ملء الشاشة: Esc يغلقه ويعيد التركيز إلى زره */
function Inspect({ d, onClose }) {
  const { html, err } = useDocHtml(d.doc, true);
  const closeRef = useRef(null);
  const box = useRef(null);
  useEffect(() => {
    closeRef.current?.focus();
    // حوار مشروط: Tab يدور داخله، والصفحة خلفه خاملة (inert) فلا يصلها التركيز ولا قارئ الشاشة
    const key = (e) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab' || !box.current) return;
      const els = [...box.current.querySelectorAll(FOCUSABLE)].filter((el) => !el.closest('[hidden]'));
      if (!els.length) return;
      const first = els[0];
      const last = els[els.length - 1];
      const inside = box.current.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', key);
    const was = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const app = document.getElementById('root');
    const wasInert = app?.inert;
    if (app) app.inert = true;
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = was; if (app) app.inert = !!wasInert; };
  }, []);
  return createPortal(
    <div ref={box} className="gap-inspect" role="dialog" aria-modal="true" aria-labelledby="gap-inspect-h" data-testid="gap-inspect">
      <header className="gap-inspect-head">
        <h2 id="gap-inspect-h">{GAP_PANEL_AR.inspectTitle}{d.doc?.meta?.initiative ? `: ${d.doc.meta.initiative}` : ''}</h2>
        <button ref={closeRef} type="button" className="btn-sm ghost" onClick={onClose} data-testid="gap-inspect-close">{GAP_PANEL_AR.inspectClose}</button>
      </header>
      <div className="gap-inspect-body">
        <section className="gap-inspect-doc" aria-label={GAP_PANEL_AR.docView}>
          {html ? <DocFrame html={html} className="gap-inspect-frame" fit={false} channel={INSPECT_CH} /> : <p className="la-muted" role="status">{err || GAP_PANEL_AR.rendering}</p>}
        </section>
        <aside className="gap-inspect-side" aria-label={GAP_PANEL_AR.title}>
          <AdminGapPanel d={d} onJump={html ? jumpInspect : null} gapsFirst />
        </aside>
      </div>
    </div>, document.body);
}

/** زرا «الوثيقة» و«فحص» ولوح الوثيقة تحت رأس المبادرة */
export default function GapInspect({ d }) {
  const [view, setView] = useState(false);
  const [inspect, setInspect] = useState(false);
  const btn = useRef(null);
  const [at, setAt] = useState(null);
  const { html, err } = useDocHtml(d.doc, view);
  // روابط لوحة الفصول والفحوص (openDocAt): تفتح «الوثيقة» هنا وتقفز إلى الحقل أو الفصل نفسه، لا القارئ
  // اللوح المغلق يُفتح ويُمرَّر إليه حتى تجهز الوثيقة فتقفز هي؛ والمفتوح تقفز وثيقته وحدها، فلا يلغي تمريرُ اللوح القفزةَ
  const viewRef = useRef(view);
  viewRef.current = view;
  useEffect(() => listenDocOpen((t) => {
    const was = viewRef.current;
    setView(true);
    setAt({ ...t, n: Date.now() });
    if (!was) requestAnimationFrame(() => document.getElementById('gap-doc-view')?.scrollIntoView?.({ block: 'start' }));
  }), []);
  return (
    <>
      <span className="la-row gap-actions">
        <button type="button" className="btn-sm ghost" aria-expanded={view} aria-controls="gap-doc-view" onClick={() => setView((v) => !v)} data-testid="gap-doc-btn">{view ? GAP_PANEL_AR.docHide : GAP_PANEL_AR.docView}</button>
        <button ref={btn} type="button" className="btn-sm ghost" onClick={() => setInspect(true)} data-testid="gap-inspect-btn">{GAP_PANEL_AR.inspect}</button>
      </span>
      {view && (
        <section className="la-card gap-doc" id="gap-doc-view" aria-label={GAP_PANEL_AR.docView} data-testid="gap-doc-view">
          <div>{html ? <DocFrame html={html} at={at} channel={VIEW_CH} /> : <p className="la-muted" role="status">{err || GAP_PANEL_AR.rendering}</p>}</div>
          <aside><AdminGapPanel d={d} onJump={html ? jumpView : null} /></aside>
        </section>
      )}
      {inspect && <Inspect d={d} onClose={() => { setInspect(false); requestAnimationFrame(() => btn.current?.focus()); }} />}
    </>
  );
}

/** «تقرير الفجوات» في قائمة التنزيل: PDF من gapReportDoc بمسار التنزيل الواحد ومؤشره */
export function GapReportButton({ d, onStart = null }) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    onStart?.();
    setBusy(true);
    const prog = exportProgress.start(GAP_PANEL_AR.report);
    try {
      const [{ gapReportDoc }, { downloadBest }] = await Promise.all([import('../../shared/ui/gap-report.js'), import('../../src/lib/brand/pdf.js')]);
      const { meta, body } = gapReportDoc(d);
      const how = await downloadBest(meta, body, { onProgress: prog.onProgress });
      prog.done(downloadDoneAr(how, false, false));
    } catch (e) { console.error('gap report:', e); prog.fail(downloadErrorAr(e)); } finally { setBusy(false); }
  };
  return <button type="button" className="btn-sm ghost" disabled={busy} onClick={run} data-testid="gap-report">{GAP_PANEL_AR.report}</button>;
}
