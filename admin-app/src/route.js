// ════════════════════════════════════════════════════════════════
// المسار في عنوان الصفحة: لكل شاشة رابط، والتحديث وزر الرجوع يعملان
// ════════════════════════════════════════════════════════════════
// #/contacts · #/visits · #/planner · #/sspdf · #/ecosystem · #/leaders/<tab>[/<id>] — المعرّف مشارك أو جهة أو مسار بحسب التبويب.
// نستعمل الـhash لأن اللوحة تُخدم من مجلد ثابت (/next/) بلا إعادة توجيه على الخادم.
import { useEffect, useState } from 'react';
import { holdReplace, keptPos } from './leave-guard.js';

export const CTXS = ['contacts', 'leaders', 'matrix', 'planner', 'sspdf', 'visits', 'ecosystem'];

// «%» معيبة في رابط ملصوق أو محرر باليد ترمي URIError فتسقط اللوحة كلها: الجزء المعيب يبقى كما هو
const decodePart = (x) => { try { return decodeURIComponent(x); } catch { return x; } };

export function parseRoute(hash) {
  const [ctx, tab, ...rest] = String(hash || '').split('?')[0].replace(/^#\/?/, '').split('#')[0].split('/').map(decodePart);
  if (!CTXS.includes(ctx)) return { ctx: null, tab: null, id: null };
  return { ctx, tab: tab || null, id: rest.join('/') || null };
}

// مرساة داخل الشاشة بعد المسار (‎#/leaders/health#ph-launch‎): موضع في الصفحة لا جزء من المسار، فلا تغيّر التبويب
export const anchorOf = (hash) => {
  const a = String(hash || '').split('?')[0].replace(/^#/, '').split('#')[1] || '';
  return /^[a-z0-9_-]{1,64}$/.test(a) ? a : null;
};

// query (اختياري): سؤال بعد «?» يُحمل مع المسار، مثل سياق القائمة في صفحة المبادرة (review-queue.js ctxParam)
export const formatRoute = ({ ctx, tab, id, query = '' }) => `#/${[ctx, tab, id].filter(Boolean).map(encodeURIComponent).join('/')}${query ? `?${query}` : ''}`;

// يدفع إلى سجل المتصفح (زر الرجوع يعيد الشاشة السابقة) ما لم يكن replace
export function navigate(to, { replace = false } = {}) {
  const next = formatRoute(to);
  if (next === window.location.hash) return;
  if (!replace) { window.location.hash = next; return; }
  holdReplace(next, () => {
    window.history.replaceState(keptPos(), '', next);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

// الفلاتر بعد «?» في العنوان: تُقرأ عند فتح الشاشة وتُكتب بلا إضافة إلى سجل المتصفح
export const readQuery = () => String(window.location.hash || '').split('?')[1] || '';
export const pathOf = () => String(window.location.hash || '').split('?')[0] || '#/';
export function writeQuery(qs) {
  const base = pathOf();
  const next = qs ? `${base}?${qs}` : base;
  if (next !== window.location.hash) window.history.replaceState(keptPos(), '', next);
}

export function useRoute() {
  const [r, setR] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const on = () => setR(parseRoute(window.location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return r;
}
