// ════════════════════════════════════════════════════════════════
// شريط التنقل في طابور: العودة للقائمة، والموضع فيها، والسابق والتالي
// ════════════════════════════════════════════════════════════════
// مصدر واحد لملف المشارك وصفحة المبادرة في الإدارة (admin-app/src/QueueNav.jsx) ومساحة القرار في بوابة الخبير (ExpertDecision.jsx).
// الافتراضيات نصوص ملف المشارك وأصناف الإدارة كما كانت؛ وskin أصناف التطبيق الآخر وhints تلميح مفاتيحه.
import React, { useLayoutEffect } from 'react';
import { navKey } from './queue-keys.js';

const OUTSIDE_PERSON = 'فُتح الملف من خارج قائمة، فافتحه من القائمة للتنقل بين الملفات بالسابق والتالي.';
const ADMIN_SKIN = Object.freeze({ nav: 'la-qnav', at: 'la-qnav-at', row: 'la-row', btn: 'btn-sm ghost', link: 'la-link', muted: 'la-muted' });
const ADMIN_HINTS = Object.freeze({ prev: 'السابق (→ أو K)', next: 'التالي (← أو J)' });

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

export default function QueueNav({ pos, onBack, onNav, allLabel = '→ كل المشاركين', backLabel = '→ القائمة', outside = OUTSIDE_PERSON, aria = 'التنقل بين ملفات القائمة', skin = ADMIN_SKIN, hints = ADMIN_HINTS }) {
  // فُتح من خارج قائمة (رابط مباشر أو بحث أو شاشة أخرى): سبب غياب التنقل ظاهر، لا إخفاء صامت (المرحلة 0)
  if (!pos) return <span className={skin.row}><button className={skin.link} onClick={onBack}>{allLabel}</button>{outside && <small className={skin.muted} data-testid="qnav-outside">{outside}</small>}</span>;
  return (
    <nav className={skin.nav} aria-label={aria}>
      <button className={skin.link} onClick={onBack}>{backLabel}</button>
      <span className={skin.at} aria-live="polite" data-testid="qnav-at"><b>{pos.index}</b> من {pos.total}{pos.label ? ` · ${pos.label}` : ' في قائمتك'}</span>
      <span className={skin.row}>
        <button className={skin.btn} disabled={!pos.prev} onClick={() => onNav(pos.prev)} title={hints.prev}>→ السابق</button>
        <button className={skin.btn} disabled={!pos.next} onClick={() => onNav(pos.next)} title={hints.next}>التالي ←</button>
      </span>
    </nav>
  );
}
