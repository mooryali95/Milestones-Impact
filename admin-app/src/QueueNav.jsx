// ════════════════════════════════════════════════════════════════
// شريط التنقل أعلى الملف: العودة للقائمة، وموضعه فيها، والسابق والتالي (review-queue.js)
// ════════════════════════════════════════════════════════════════
// مشترك بين ملف المشارك وصفحة المبادرة (المرحلة 2 من صفحة المبادرات). الافتراضيات نصوص ملف المشارك كما كانت.
import React, { useLayoutEffect } from 'react';
import { navKey } from './review-queue.js';

const OUTSIDE_PERSON = 'فُتح الملف من خارج قائمة، فافتحه من القائمة للتنقل بين الملفات بالسابق والتالي.';

/** J/K والسهمان للتنقل في الطابور (navKey)، ما دام للملف موضع فيه، ولا قرار جارٍ (data-qbusy) فلا يُغادَر الملف وسط طلب */
// المفاتيح تُسجَّل قبل الرسم (useLayoutEffect): فما دام «N من M» ظاهرًا فـJ/K حية، لا تُفقد ضغطة بين الرسم والتأثير المؤجل
export function useQueueKeys(pos, onNav) {
  useLayoutEffect(() => {
    if (!pos) return undefined;
    const k = (e) => { if (document.querySelector('[data-qbusy]')) return; const to = navKey(e); const dest = to && pos[to]; if (dest) { e.preventDefault(); onNav(dest); } };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [pos, onNav]);
}

export default function QueueNav({ pos, onBack, onNav, allLabel = '→ كل المشاركين', outside = OUTSIDE_PERSON, aria = 'التنقل بين ملفات القائمة' }) {
  // فُتح من خارج قائمة (رابط مباشر أو بحث أو شاشة أخرى): سبب غياب التنقل ظاهر، لا إخفاء صامت (المرحلة 0)
  if (!pos) return <span className="la-row"><button className="la-link" onClick={onBack}>{allLabel}</button>{outside && <small className="la-muted" data-testid="qnav-outside">{outside}</small>}</span>;
  return (
    <nav className="la-qnav" aria-label={aria}>
      <button className="la-link" onClick={onBack}>→ القائمة</button>
      <span className="la-qnav-at" aria-live="polite" data-testid="qnav-at"><b>{pos.index}</b> من {pos.total}{pos.label ? ` · ${pos.label}` : ' في قائمتك'}</span>
      <span className="la-row">
        <button className="btn-sm ghost" disabled={!pos.prev} onClick={() => onNav(pos.prev)} title="السابق (→ أو K)">→ السابق</button>
        <button className="btn-sm ghost" disabled={!pos.next} onClick={() => onNav(pos.next)} title="التالي (← أو J)">التالي ←</button>
      </span>
    </nav>
  );
}
