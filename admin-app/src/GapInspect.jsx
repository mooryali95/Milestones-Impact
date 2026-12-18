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
import { listenDocOpen, postDocScroll } from '../../shared/ui/doc-scroll.js';
import { GAP_PANEL_AR } from '../../supabase/functions/leaders-api/labels.js';
import { exportProgress } from '../../src/lib/brand/export-progress.js';
import { downloadDoneAr, downloadErrorAr } from '../../src/lib/brand/download-errors.js';

function useDocHtml(doc, on) {
  const [html, setHtml] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!on || !doc || html) return undefined;
    let live = true;
    import('../../shared/capstone-render.js').then(({ capstoneEmbedHtml }) => capstoneEmbedHtml(doc, { keepReadiness: true, kind: 'working', annex: true, empties: true }))
      .then((x) => { if (!live) return; if (x.blocked) setErr(x.message || ''); else setHtml(x.html || ''); }, (e) => { console.error('gap doc render:', e); if (live) setErr(downloadErrorAr(e)); });
    return () => { live = false; };
  }, [doc, on]);
  return { html, err };
}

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
  useEffect(() => {
    closeRef.current?.focus();
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    const was = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = was; };
  }, []);
  return createPortal(
    <div className="gap-inspect" role="dialog" aria-modal="true" aria-labelledby="gap-inspect-h" data-testid="gap-inspect">
      <header className="gap-inspect-head">
        <h2 id="gap-inspect-h">{GAP_PANEL_AR.inspectTitle}{d.doc?.meta?.initiative ? `: ${d.doc.meta.initiative}` : ''}</h2>
        <button ref={closeRef} type="button" className="btn-sm ghost" onClick={onClose} data-testid="gap-inspect-close">{GAP_PANEL_AR.inspectClose}</button>
      </header>
      <div className="gap-inspect-body">
        <section className="gap-inspect-doc" aria-label={GAP_PANEL_AR.docView}>
          {html ? <DocFrame html={html} className="gap-inspect-frame" fit={false} /> : <p className="la-muted" role="status">{err || GAP_PANEL_AR.rendering}</p>}
        </section>
        <aside className="gap-inspect-side" aria-label={GAP_PANEL_AR.title}>
          <AdminGapPanel d={d} onJump={html ? postDocScroll : null} gapsFirst />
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
          <div>{html ? <DocFrame html={html} at={at} /> : <p className="la-muted" role="status">{err || GAP_PANEL_AR.rendering}</p>}</div>
          <aside><AdminGapPanel d={d} onJump={html ? postDocScroll : null} /></aside>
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
