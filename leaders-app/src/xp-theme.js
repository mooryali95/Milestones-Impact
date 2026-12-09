// مظهر بوابة الخبير بما يختاره المستخدم (شرط المالك مع اعتماد تصور لوحة الخبير، 2026-12-09):
// • ثلاثة خيارات: «فاتح» (الافتراضي، هوية اليوم كما هي)، و«داكن»، و«حسب الجهاز» يتبع إعداد الجهاز ويتغير معه.
// • الاختيار يُحفظ في هذا المتصفح وحده (تفضيل عرض، لا بيانات تُرسل)، وكل قراءة وكتابة في try/catch، فتعذّر التخزين لا يُسقط شيئًا.
// • يُطبَّق على <html data-theme> مبكرًا قبل أول رسم بسكربت public/theme-boot.js (CSP تمنع السكربت المضمّن، فهو ملف من الأصل نفسه)،
//   ومعه color-scheme: الفاتح «only light» فلا يعتّم المتصفح الهوية قسرًا (Samsung Internet وChrome Auto Dark)، والداكن «dark».
// • النطاق بوابة الخبير (/x) وحدها: السمة الداكنة صُممت وقيس تباينها لها، وتُرفع حين تُغلق البوابة فلا تمس رحلة المشارك.
import { useEffect, useState } from 'react';

export const THEME_PREFS = Object.freeze(['light', 'dark', 'system']);
export const THEME_KEY = 'mi_leaders_xp_theme';
export const THEME_ATTR = 'data-theme';
// قيمة وسم color-scheme لكل مظهر محلول: الفاتح يمنع التعتيم القسري، والداكن يعلن أن الصفحة داكنة فعلًا
export const SCHEME = Object.freeze({ light: 'only light', dark: 'dark' });
// المسارات التي يطبّق عليها سكربت الإقلاع المظهر (يطابقه theme-boot.js، ويفحصه xp-theme.test.js)
export const THEME_PATH = /^\/x(\/|$)/;

/** @param {{ getItem?: (k: string) => string | null } | null} [store] */
export function savedTheme(store = globalThis.localStorage) {
  try { const v = store?.getItem?.(THEME_KEY); return THEME_PREFS.includes(v) ? v : null; } catch { return null; }
}
/** @param {{ setItem?: (k: string, v: string) => void } | null} [store] */
export function saveTheme(v, store = globalThis.localStorage) {
  try { if (THEME_PREFS.includes(v)) store?.setItem?.(THEME_KEY, v); } catch { /* تخزين محجوب: يبقى الاختيار لهذه الزيارة */ }
}

/** الجهاز يفضّل الداكن؟ بيئة بلا matchMedia: لا */
export function deviceDark(mm = globalThis.matchMedia) {
  try { return typeof mm === 'function' && !!mm('(prefers-color-scheme: dark)').matches; } catch { return false; }
}

/** المظهر المحلول من التفضيل: «حسب الجهاز» يصير فاتحًا أو داكنًا بإعداد الجهاز */
export const resolveTheme = (pref, dark = deviceDark()) => (pref === 'dark' || (pref === 'system' && dark) ? 'dark' : 'light');

/** يكتب المظهر على الجذر ووسم color-scheme */
export function applyTheme(resolved, doc = globalThis.document) {
  if (!doc?.documentElement) return;
  const t = resolved === 'dark' ? 'dark' : 'light';
  doc.documentElement.setAttribute(THEME_ATTR, t);
  doc.querySelector?.('meta[name="color-scheme"]')?.setAttribute('content', SCHEME[t]);
}
/** يرفع المظهر حين تُغلق البوابة: بقية التطبيق فاتحة بلا تعتيم كما في index.html */
export function clearTheme(doc = globalThis.document) {
  if (!doc?.documentElement) return;
  doc.documentElement.removeAttribute(THEME_ATTR);
  doc.querySelector?.('meta[name="color-scheme"]')?.setAttribute('content', SCHEME.light);
}

/** تفضيل المظهر للبوابة: يُطبَّق ما دامت معروضة، ويتبع الجهاز حيًّا في «حسب الجهاز»، ويُرفع عند إغلاقها */
export function useThemePref() {
  const [pref, setPref] = useState(() => savedTheme() || 'light');
  useEffect(() => {
    const on = () => applyTheme(resolveTheme(pref));
    on();
    let mq = null;
    if (pref === 'system') {
      try { mq = globalThis.matchMedia?.('(prefers-color-scheme: dark)') || null; mq?.addEventListener?.('change', on); } catch { mq = null; }
    }
    return () => { try { mq?.removeEventListener?.('change', on); } catch { /* لا شيء */ } };
  }, [pref]);
  useEffect(() => () => clearTheme(), []);
  return [pref, (v) => { if (!THEME_PREFS.includes(v)) return; setPref(v); saveTheme(v); }];
}
