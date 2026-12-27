// ════════════════════════════════════════════════════════════════
// لوحة المبادرة: اللوحات المرئية المولّدة من فصول الوثيقة
// ════════════════════════════════════════════════════════════════
// التصور: docs/content/2026-11-15-تصور-اللوحات-المرئية-للمبادرة-v1.md. الرسوم من src/lib/brand/visuals.js،
// والرسم نفسه يُطبع في الوثيقة وملف PDF. لا إدخال هنا: كل رسم يقرأ فصله، والنقر على عنصر يفتح فصله.
// ما ينقص الرسم يُقال بزر يفتح الفصل الذي يُكمله.
import React, { useEffect, useMemo, useState } from 'react';
import { call } from '../api.js';
import { ErrorBox } from '../ui.jsx';
import { importView } from '../reload-view.js';
import { countAr, VISUALS_AR } from '../../../supabase/functions/leaders-api/labels.js';

// الشاشة الضيقة: جانت مضغوط بعمود أسماء ثابت خارج التمرير، فلا يفقد المشارك اسم الصف وهو يمرر
const NARROW = '(max-width: 599px)';
function useNarrow() {
  const q = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(NARROW) : null;
  const [narrow, setNarrow] = useState(!!q?.matches);
  useEffect(() => {
    if (!q) return undefined;
    const on = () => setNarrow(q.matches);
    q.addEventListener?.('change', on);
    return () => q.removeEventListener?.('change', on);
  }, []);
  return narrow;
}

export const VIZ_LOAD_ERR = 'تعذّر تحميل الرسوم الآن. تحقق من اتصالك ثم حاول مرة أخرى.';

// editable: الوثيقة قابلة للتعديل (مسودة أو معادة)، فيظهر زر فتح الفصل. status: حالتها، وبعد الاعتماد النهائي لا يُطلب إكمال
export default function Visuals({ initiative, sections, onBack, onOpenChapter, editable = false, status = null }) {
  const narrow = useNarrow();
  const [doc, setDoc] = useState(null);
  const [lib, setLib] = useState(null);
  const [tab, setTab] = useState('gantt');
  // ملف الرسوم يُحمَّل عند الطلب بالمسار المشترك (importView): محاولة ثانية، ثم إعادة تحميل واحدة إلى القسم إن حذف نشر جديد
  // الملف القديم. إن سبقتها إعادة قريبة أو كان انقطاعًا يُعرض التعذر بإعادة محاولة لا بدوّارة بلا نهاية
  const [libErr, setLibErr] = useState(false);
  const loadLib = () => { setLibErr(false); importView(() => import('../../../src/lib/brand/visuals.js')).then(setLib, () => setLibErr(true)); };
  useEffect(() => {
    call('capstone.doc').then(setDoc);
    loadLib();
  }, []);
  const model = useMemo(() => (lib && doc?.success ? lib.scheduleModel(doc.doc) : null), [lib, doc]);
  if (libErr) return <div className="viz-page"><button className="link small" onClick={onBack}>→ وثيقة مبادرتك</button><ErrorBox message={VIZ_LOAD_ERR} onRetry={loadLib} /></div>;
  if (!doc || !lib) return <div className="center-load"><div className="spinner" /></div>;
  // تعذّر الوثيقة: رجوع وإعادة محاولة، لا تنبيه بلا مخرج (تدقيق الهاتف، الجولة 2)
  if (!doc.success) return <div className="viz-page"><button className="link small" onClick={onBack}>→ وثيقة مبادرتك</button><ErrorBox message={doc.message} onRetry={() => { setDoc(null); call('capstone.doc').then(setDoc); }} /></div>;

  const boards = lib.boardsFor(doc.doc);
  const board = boards.find((b) => b.key === tab) || boards[0];
  const parts = !board ? [] : board.key === 'gantt' && narrow
    ? [{ ...lib.ganttSvg(model, { compact: true, labels: false, width: 760 }), legend: lib.ganttLegend() }]
    : board.parts(doc.doc, model);
  const finalized = status === 'approved';
  const st = lib.ganttStats(model);
  const chapterOf = (key) => sections.find((s) => s.key === key);
  // النقر على عنصر يفتح فصله
  const onClick = (e) => {
    const k = e.target.closest?.('[data-chapter]')?.getAttribute('data-chapter');
    const s = k && chapterOf(k);
    if (s) onOpenChapter(s.id);
  };
  const fix = board && chapterOf(board.chapter);
  return (
    <div className="viz-page">
      <button className="link small" onClick={onBack}>→ وثيقة مبادرتك</button>
      <header className="sh-hero">
        <h1>{initiative || 'مبادرتك'} مرئية</h1>
        <p>رسوم تُولَّد من فصولك كما كتبتها، فتتحدث كلما عدّلت فصلًا، وتُطبع في الوثيقة الاحترافية وملفها. {narrow ? VISUALS_AR.touchHint : VISUALS_AR.pointerHint}</p>
      </header>
      {boards.length > 1 && (
        <div className="book-tablist sh-tabs viz-tabs" role="tablist" aria-label="اللوحات">
          {boards.map((b) => <button key={b.key} role="tab" aria-selected={board?.key === b.key} className={board?.key === b.key ? 'on' : ''} onClick={() => setTab(b.key)}>{b.title}</button>)}
        </div>
      )}
      {board && (
        <section className="card viz-card" aria-label={board.title}>
          {parts.map((v, i) => (
            <div key={i} className="viz-part">
              {v.title && <h3>{v.title}</h3>}
              {v.missing.length > 0 && !finalized && (
                <div className={`viz-missing${editable ? '' : ' info'}`} role="status">
                  <b>{v.svg ? 'ليكتمل الرسم:' : 'لا يظهر الرسم بعد:'}</b>
                  <ul>{v.missing.map((m) => <li key={m}>{m}</li>)}</ul>
                  {!editable && <p className="small muted" data-viz-later="1">يمكنك ذلك بعد ملاحظات المستشار.</p>}
                </div>
              )}
              {v.svg && (
                <>
                  {/* الرسم مولَّد من نص الفصول بعد تهريبه (visuals.js esc) */}
                  {v.rows && !v.svg.includes('data-label-col') ? (
                    <div className="viz-narrow" onClick={onClick}>
                      <ol className="viz-names small" style={{ paddingTop: v.top }} aria-label="الأنشطة والمعالم">
                        {v.rows.map((r, j) => <li key={j} style={{ height: v.rowH, lineHeight: `${v.rowH}px` }} title={r.name} className={r.crit ? 'crit' : r.ms ? 'ms' : ''}><b>{r.code}</b> {r.name}</li>)}
                      </ol>
                      <div className="viz-scroll" dangerouslySetInnerHTML={{ __html: v.svg }} />
                    </div>
                  ) : <div className="viz-scroll" onClick={onClick} dangerouslySetInnerHTML={{ __html: v.svg }} />}
                  {v.legend && <div className="viz-legend" dangerouslySetInnerHTML={{ __html: v.legend }} />}
                </>
              )}
            </div>
          ))}
          {/* زر الفصل مرة واحدة للوحة، لا لكل جزء منها */}
          {editable && fix && !finalized && parts.some((v) => v.missing.length > 0) && <div className="row"><button type="button" className="btn ghost sm" data-viz-fix="1" onClick={() => onOpenChapter(fix.id)}>افتح «{fix.title}»</button></div>}
          {board.key === 'network' && st.path.length > 0 && (st.linked
            ? <p className="small muted">المسار الحرج: {st.pathNames.map((n) => (n.length > 28 ? `${n.slice(0, 27)}…` : n)).join(' ← ')}. {countAr(st.path.length, 'نشاط واحد', 'نشاطان', 'أنشطة', 'نشاطًا')} أي تأخير في أحدها يؤخر المبادرة كلها.</p>
            : <p className="small muted" data-unlinked="1">لم تُربط الأنشطة بعلاقات بعد، فالمدة هي أطول نشاط: {st.finish} يومًا.</p>)}
        </section>
      )}
      {st.activities > 0 && <p className="viz-stats">{statsAr(st)}{!st.cycle && st.broken > 0 && <b> {countAr(st.broken, 'علاقة واحدة مخالفة', 'علاقتان مخالفتان', 'علاقات مخالفة', 'علاقة مخالفة')} للتواريخ.</b>}</p>}
    </div>
  );
}

/** أرقام الجدول في جملة تحت الرسم: «4 أنشطة في 69 يومًا، 3 منها حرجة.» */
function statsAr(st) {
  const acts = countAr(st.activities, 'نشاط واحد', 'نشاطان', 'أنشطة', 'نشاطًا');
  const days = countAr(st.finish, 'يوم واحد', 'يومين', 'أيام', 'يومًا');
  if (st.cycle) return `${acts}، وفي علاقاتها حلقة، فلا يُحسب المسار الحرج قبل فكّها.`;
  if (!st.linked) return `${acts}، وأطولها ${days}.`;
  return `${acts} في ${days}، ${st.critical} منها على المسار الحرج.`;
}

/** بطاقة في صفحة المبادرة تفتح اللوحة */
export function VisualsCard({ onOpen }) {
  return (
    <section className="card viz-entry" aria-labelledby="viz-entry-h">
      <h3 id="viz-entry-h">لوحة المبادرة المرئية</h3>
      <p className="muted small">جانت بعلاقاته ومساره الحرج، والشبكة، وشجرة التجزئة، والمعالم، والإنفاق، والمخاطر، وأصحاب المصلحة، والمنافع، والمسؤوليات: مولَّدة من فصولك وتُطبع في الوثيقة.</p>
      <button type="button" className="btn ghost block" onClick={onOpen}>افتح اللوحة</button>
    </section>
  );
}
