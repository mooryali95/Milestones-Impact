// ════════════════════════════════════════════════════════════════
// وثيقة المبادرة ووضع الفحص في صفحة الإدارة (تصور لوحة الفجوات م5)، وتقرير الفجوات (م6)
// ════════════════════════════════════════════════════════════════
// «الوثيقة»: الوثيقة مرسومة داخل الصفحة (capstoneEmbedHtml + DocFrame بالجاهزية) وبجوارها لوحة الفجوات نفسها التي يراها الخبير،
// بدور الإدارة (كل الإشارات). «فحص»: ملء الشاشة، الوثيقة في جانب واللوحة في الآخر، والنقر على فجوة يقفز إلى موضعها.
// كلاهما داخل الصفحة فلا نافذة منبثقة يحجبها المتصفح. المكوّنات من مصدرها الواحد (shared/ui)
import React, { useEffect, useMemo, useRef, useState } from 'react';
import DocFrame from '../../shared/ui/DocFrame.jsx';
import DocInspect from '../../shared/ui/DocInspect.jsx';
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

// قناة القفز: إطار «الوثيقة» وإطار «فحص» (DocInspect) قد يُفتحان معًا، وكل لوحة تقفز في إطارها وحده
const VIEW_CH = 'gap-view';
const jumpView = docScrollTo(VIEW_CH);

/** لوحة الإدارة: دور admin بكل الإشارات @param {{ d: any, onJump?: any, gapsFirst?: boolean }} p */
export function AdminGapPanel({ d, onJump = null, gapsFirst = false }) {
  const signals = useMemo(() => gapSignals(d.doc, { scores: d.review?.scores || d.doc?.review?.scores || null, ai: d.ai, checks: d.checks }), [d]);
  const titles = useMemo(() => sectionTitles(d.doc), [d.doc]);
  const lv = d.doc?.review_levels || {};
  if (!lv.frameworks?.length) return <p className="la-muted small" data-testid="gap-panel-empty">{GAP_PANEL_AR.noCriteria}</p>;
  return <GapPanel frameworks={lv.frameworks} chapters={lv.chapters || []} signals={signals} role="admin" onJump={onJump} titles={titles} gapsFirst={gapsFirst}
    scores={d.review?.scores || d.doc?.review?.scores || null} assessed={Array.isArray(d.doc?.rubric) ? d.doc.rubric : null} />;
}

/** وضع الفحص ملء الشاشة: الحوار المشترك (shared/ui/DocInspect.jsx) بلوحة الإدارة */
function Inspect({ d, onClose }) {
  const { html, err } = useDocHtml(d.doc, true);
  return <DocInspect html={html} err={err} name={d.doc?.meta?.initiative || ''} onClose={onClose} side={(jump) => <AdminGapPanel d={d} onJump={jump} gapsFirst />} />;
}

/**
 * «الوثيقة» داخل الصفحة و«فحص» ملء الشاشة: أجزاء تضعها الصفحة في مواضعها (الفعل في الرأس، واللوح في «الفصول»)
 * @param {any} d @param {{ onOpen?: () => void }} [o] onOpen: رابط فتح الوثيقة من مكان آخر، فتُظهر الصفحة قسمها قبل التمرير
 */
export function useGapInspect(d, { onOpen = null } = {}) {
  const [view, setView] = useState(false);
  const [inspect, setInspect] = useState(false);
  const from = useRef(null);
  const [at, setAt] = useState(null);
  const { html, err } = useDocHtml(d?.doc, view);
  // روابط لوحة الفصول والفحوص (openDocAt): تفتح «الوثيقة» هنا وتقفز إلى الحقل أو الفصل نفسه، لا القارئ
  // اللوح المغلق يُفتح ويُمرَّر إليه حتى تجهز الوثيقة فتقفز هي؛ والمفتوح تقفز وثيقته وحدها، فلا يلغي تمريرُ اللوح القفزةَ
  const viewRef = useRef(view);
  viewRef.current = view;
  const openRef = useRef(onOpen);
  openRef.current = onOpen;
  useEffect(() => listenDocOpen((t) => {
    const was = viewRef.current;
    openRef.current?.();
    setView(true);
    setAt({ ...t, n: Date.now() });
    if (!was) requestAnimationFrame(() => document.getElementById('gap-doc-view')?.scrollIntoView?.({ block: 'start' }));
  }), []);
  return {
    view,
    inspect: (e) => { from.current = e?.currentTarget || null; setInspect(true); },
    toggle: (className, label = GAP_PANEL_AR.docView) => <button type="button" className={className} aria-expanded={view} aria-controls="gap-doc-view" onClick={() => setView((v) => !v)} data-testid="gap-doc-btn">{view ? GAP_PANEL_AR.docHide : label}</button>,
    panel: view && (
      <section className="la-card gap-doc" id="gap-doc-view" aria-label={GAP_PANEL_AR.docView} data-testid="gap-doc-view">
        <div>{html ? <DocFrame html={html} at={at} channel={VIEW_CH} /> : <p className="la-muted" role="status">{err || GAP_PANEL_AR.rendering}</p>}</div>
        <aside><AdminGapPanel d={d} onJump={html ? jumpView : null} /></aside>
      </section>
    ),
    dialog: inspect && <Inspect d={d} onClose={() => { setInspect(false); requestAnimationFrame(() => from.current?.focus()); }} />,
  };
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
