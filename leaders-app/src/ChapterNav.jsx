// ════════════════════════════════════════════════════════════════
// «السابق والتالي» بين فصول الوثيقة (شكوى المالك 2026-11-30): شريط واحد بترتيب الفصول كلها، ظاهر أيًا كانت حال التقديم.
// في الفصل الأول السابق معطل، وفي الأخير يصير التالي «العودة إلى الوثيقة». ذيل الفصل (Models.jsx) يبقى للحفظ والتقديم.
// ════════════════════════════════════════════════════════════════
import React from 'react';
import { beforeOf } from '../../supabase/content/initiative-guide/v1/spine.js';

/** موضع الفصل وجاراه بالترتيب الثابت */
export function chapterNavOf(sections, id) {
  const list = sections || [];
  const i = list.findIndex((s) => s.id === id);
  return { index: i + 1, total: list.length, prev: beforeOf(list, id), next: i >= 0 && i < list.length - 1 ? list[i + 1] : null };
}



export default function ChapterNav({ sections, current, onGo, onBack }) {
  const { index, total, prev, next } = chapterNavOf(sections, current);
  if (index < 1) return null;
  return (
    <nav className="ch-nav" aria-label="التنقل بين الفصول" data-testid="chapter-nav">
      <button type="button" className="ch-nav-btn" data-testid="ch-prev" disabled={!prev} onClick={() => prev && onGo(prev.id)}>
        <span aria-hidden="true">→</span><span className="ch-nav-t"><small>السابق</small>{prev ? <b>{prev.title}</b> : <b>لا فصل قبله</b>}</span>
      </button>
      <span className="ch-nav-pos">الفصل {index} من {total}</span>
      <button type="button" className="ch-nav-btn next" data-testid="ch-next" onClick={() => (next ? onGo(next.id) : onBack())}>
        <span className="ch-nav-t"><small>{next ? 'التالي' : 'انتهت الفصول'}</small><b>{next ? next.title : 'العودة إلى الوثيقة'}</b></span><span aria-hidden="true">←</span>
      </button>
    </nav>
  );
}
