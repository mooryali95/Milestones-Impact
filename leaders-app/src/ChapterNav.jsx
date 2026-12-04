// ════════════════════════════════════════════════════════════════
// «السابق والتالي» بين فصول الوثيقة (شكوى المالك 2026-11-30): شريط واحد بترتيب الفصول كلها، ظاهر أيًا كانت حال التقديم.
// في الفصل الأول السابق معطل، وفي الأخير يصير التالي «العودة إلى الوثيقة». ذيل الفصل (Models.jsx) يبقى للحفظ والتقديم.
// ════════════════════════════════════════════════════════════════
import React, { useEffect, useState } from 'react';
import { beforeOf } from '../../supabase/content/initiative-guide/v1/spine.js';
import { chapterPosition, positionAr } from '../../supabase/functions/leaders-api/doc-summary.js';
import { DOC_TERMS_AR } from '../../supabase/functions/leaders-api/labels.js';

/** موضع الفصل وجاراه بالترتيب الثابت. التنقل بين الفصول كلها، والرقم المعروض (pos) من المصدر الواحد chapterPosition،
 *  فلا يقول الشريط «3 من 9» والفصل «3 من 8» */
export function chapterNavOf(sections, id) {
  const list = sections || [];
  const i = list.findIndex((s) => s.id === id);
  return { index: i + 1, total: list.length, pos: chapterPosition(list, id), prev: beforeOf(list, id), next: i >= 0 && i < list.length - 1 ? list[i + 1] : null };
}



// onBeforeLeave: حفظ صريح لتعديل الفصل قبل الانتقال (من ModelView)؛ يعيد false إن فشل فلا ننتقل ويبقى الخطأ ظاهرًا
// compact: نسخة مختصرة للهاتف داخل شريط الحفظ الثابت فوق شريط التبويب، فلا يُمرَّر إلى آخر الفصل للانتقال
// done: الفصل الحالي منتهٍ (chapterState). قبله الانتقال إلى التالي «تخطَّ الآن» ثانوي، والإجراء الرئيس الواحد «أنهيت ثم التالي»
// في شريط الحفظ (Models.jsx)، فلا يقف زران بمعنيين مختلفين باسم «التالي» (تقرير خبراء الوثيقة، المرحلة 2)
export default function ChapterNav({ sections, current, onGo, onBack, onBeforeLeave, compact = false, done = true }) {
  const { index, pos, prev, next } = chapterNavOf(sections, current);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [current]);
  if (index < 1) return null;
  const leave = async (to) => {
    if (busy) return;
    setFailed(false);
    let ok = true;
    if (onBeforeLeave) {
      setBusy(true);
      try { ok = (await onBeforeLeave()) !== false; } catch { ok = false; }
      setBusy(false);
    }
    if (!ok) return setFailed(true);
    to();
  };
  if (compact) {
    return (
      <nav className="ch-nav compact" aria-label="التنقل بين الفصول" data-testid="chapter-nav-compact" aria-busy={busy ? 'true' : 'false'}>
        <button type="button" className="btn ghost sm" data-testid="ch-prev-c" disabled={!prev || busy} aria-label={prev ? `السابق: ${prev.title}` : 'هذا أول فصل'} onClick={() => prev && leave(() => onGo(prev.id))}>→ السابق</button>
        <span className="ch-nav-pos">{positionAr(pos, true)}</span>
        <button type="button" className={done ? 'btn ghost sm' : 'link small ch-skip'} data-testid="ch-next-c" data-skip={!done || undefined} disabled={busy} aria-label={next ? `${done ? DOC_TERMS_AR.next : DOC_TERMS_AR.skip}: ${next.title}` : 'العودة إلى الوثيقة'} onClick={() => leave(() => (next ? onGo(next.id) : onBack()))}>{next ? `${done ? DOC_TERMS_AR.next : DOC_TERMS_AR.skip} ←` : 'الوثيقة ←'}</button>
        {failed && <span className="sr-only" role="alert">لم ننتقل لأن تعديلاتك لم تُحفظ.</span>}
      </nav>
    );
  }
  return (
    <nav className="ch-nav" aria-label="التنقل بين الفصول" data-testid="chapter-nav" aria-busy={busy ? 'true' : 'false'}>
      <button type="button" className="ch-nav-btn" data-testid="ch-prev" disabled={!prev || busy} onClick={() => prev && leave(() => onGo(prev.id))}>
        <span aria-hidden="true">→</span><span className="ch-nav-t"><small>{busy ? 'جارٍ الحفظ…' : 'السابق'}</small>{prev ? <b>{prev.title}</b> : <b>هذا أول فصل</b>}</span>
      </button>
      <span className="ch-nav-pos">{positionAr(pos)}</span>
      <button type="button" className={`ch-nav-btn next${done ? '' : ' skip'}`} data-testid="ch-next" disabled={busy} onClick={() => leave(() => (next ? onGo(next.id) : onBack()))}>
        <span className="ch-nav-t"><small>{busy ? 'جارٍ الحفظ…' : next ? (done ? DOC_TERMS_AR.next : DOC_TERMS_AR.skip) : 'انتهت الفصول'}</small><b>{next ? next.title : 'العودة إلى الوثيقة'}</b></span><span aria-hidden="true">←</span>
      </button>
      {failed && <p className="small ws-save-err" role="alert" data-testid="chapter-leave-err">لم ننتقل لأن تعديلاتك لم تُحفظ، وما كتبته باقٍ في الفصل. اضغط «أعد المحاولة» في شريط الحفظ أو اضغط التالي مرة أخرى.</p>}
    </nav>
  );
}
