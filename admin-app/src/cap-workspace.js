// ════════════════════════════════════════════════════════════════
// مساحة عمل المبادرة على الحاسوب (المرحلة هـ): حالة التخطيط والفصل المفتوح في الرابط
// ════════════════════════════════════════════════════════════════
// ثلاث مناطق في الحاسوب العريض، والقائمة شريط جانبي يُفتح لوحًا في المتوسط، والهاتف (طبقة الهاتف أو العرض الضيق) كما هو بلا مساحة عمل.
import { useEffect, useState } from 'react';

export const WS_WIDE = 1280;
export const WS_MIN = 900;
export const CH_PARAM = 'ch';

/** 'three' | 'rail' | 'off' (الهاتف أو الضيق: التخطيط القائم كما هو) */
export function wsMode(width, phoneUi = false) {
  if (phoneUi || !(width >= WS_MIN)) return 'off';
  return width >= WS_WIDE ? 'three' : 'rail';
}

export const chapterFromQuery = (qs) => new URLSearchParams(String(qs || '')).get(CH_PARAM) || null;

/** يضع الفصل في السؤال أو يزيله، ويبقي ما سواه (ctx وstep) كما هو */
export function withChapter(qs, key) {
  const q = new URLSearchParams(String(qs || ''));
  if (key) q.set(CH_PARAM, key); else q.delete(CH_PARAM);
  return q.toString();
}

/** الفصل في الرابط بسجل المتصفح (pushState)، فيعيده الرجوع والتقدم */
// فتح القارئ من مغلق أو إغلاقه يضيف قيدًا في التاريخ؛ التنقل بين الفصول والقارئ مفتوح يستبدل القيد (replace)، فالرجوع الواحد يغلق القارئ
export function pushChapter(key, loc = globalThis.location, hist = globalThis.history, replace = false) {
  const [base, qs = ''] = String(loc?.hash || '').split('?');
  const next = withChapter(qs, key);
  const url = `${base || '#/'}${next ? `?${next}` : ''}`;
  if (url === loc?.hash) return;
  if (replace) hist?.replaceState(null, '', url); else hist?.pushState(null, '', url);
}

export function useWsMode(phoneUi) {
  const w = () => (typeof window === 'undefined' ? 0 : window.innerWidth);
  const [mode, setMode] = useState(() => wsMode(w(), phoneUi));
  useEffect(() => {
    const on = () => setMode(wsMode(w(), phoneUi));
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [phoneUi]);
  return mode;
}
