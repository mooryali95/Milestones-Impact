// طبقة الهاتف التجريبية في لوحة الإدارة (قرار المالك 2026-12-03: «اعتمد ملائم للهاتف» مع حماية الحاسوب).
// علم لكل حساب على هذا الجهاز، مطفأ للجميع، ولا يملك تشغيله إلا المالك أو المدير الأعلى من الإعدادات.
// عند التشغيل يوضع data-mobile-ui="on" على <html>، وكل قاعدة في طبقة الهاتف تُكتب هكذا وحدها:
//   @media (max-width: 640px), (max-device-width: 640px) { :root[data-mobile-ui="on"] .selector { ... } }
// فلا تمس قاعدة منها الحاسوب ولا من أطفأ العلم. إصلاح حفظ الجهة على الهاتف (نافذة OrgForm) خارج هذا العلم ويبقى دائمًا.
import { useCallback, useEffect, useState } from 'react';
import { isSuperAdminUser } from './leaders.js';

export const MOBILE_UI_ATTR = 'data-mobile-ui';
export const MOBILE_UI_LABEL = 'واجهة الهاتف الجديدة (تجريبية)';
const keyFor = (email) => `mi_admin_mobile_ui:${String(email || '').toLowerCase()}`;

export const canToggleMobileUi = (user) => !!user && (!!user.is_owner || isSuperAdminUser(user));

export function readMobileUi(user, store = globalThis.localStorage) {
  if (!canToggleMobileUi(user)) return false;
  try { return store?.getItem(keyFor(user.email)) === 'on'; } catch { return false; }
}

// تلميح الجهاز: شاشة الدخول بلا حساب بعد، فلا يُعرف علم أحد. من شغّل العلم على هذا الجهاز (المالك أو المدير الأعلى)
// يُكتب معه تلميح للجهاز فتظهر شاشة الدخول نفسها بطبقة الهاتف، ويُمحى حين يطفئه. لا يصل الخادم ولا يفتح شيئًا بعد الدخول:
// بعد الدخول يحكم علم الحساب وحده
export const DEVICE_KEY = 'mi_admin_mobile_ui:device';
export function readMobileUiDevice(store = globalThis.localStorage) {
  try { return store?.getItem(DEVICE_KEY) === 'on'; } catch { return false; }
}

export function writeMobileUi(user, on, store = globalThis.localStorage) {
  if (!canToggleMobileUi(user)) return false;
  try {
    if (on) { store.setItem(keyFor(user.email), 'on'); store.setItem(DEVICE_KEY, 'on'); } else { store.removeItem(keyFor(user.email)); store.removeItem(DEVICE_KEY); }
  } catch { /* التخزين محجوب: للجلسة وحدها */ }
  return !!on;
}
// العلم الفعلي: علم الحساب بعد الدخول، وتلميح الجهاز قبله (شاشة الدخول)
export const mobileUiFor = (user, store = globalThis.localStorage) => (user ? readMobileUi(user, store) : readMobileUiDevice(store));

export function applyMobileUi(on, root = globalThis.document?.documentElement) {
  if (!root) return;
  if (on) root.setAttribute(MOBILE_UI_ATTR, 'on'); else root.removeAttribute(MOBILE_UI_ATTR);
}

const listeners = new Set();

// الخطاف الوحيد: يقرأ العلم للحساب ويضعه على <html> ويعيد [مفعّل، تبديل، مسموح]
export function useMobileUi(user) {
  // السمة توضع مع أول رسم لا بعده، فتقرأ الشاشات الأولى (الدخول وتركيزه التلقائي) العلم الصحيح من البداية
  const [on, setOn] = useState(() => { const v = mobileUiFor(user); applyMobileUi(v); return v; });
  useEffect(() => { setOn(mobileUiFor(user)); }, [!!user, user?.email, user?.is_owner, user?.role_id, user?.role]);
  useEffect(() => { applyMobileUi(on); }, [on]);
  // من شغّل العلم قبل تلميح الجهاز يُكتب له التلميح عند دخوله، فتظهر شاشة الدخول التالية بالطبقة نفسها
  useEffect(() => { if (on && canToggleMobileUi(user)) { try { globalThis.localStorage?.setItem(DEVICE_KEY, 'on'); } catch { /* */ } } }, [on, user?.email]);
  useEffect(() => { const f = (v) => setOn(v); listeners.add(f); return () => listeners.delete(f); }, []);
  const toggle = useCallback((next) => {
    const v = writeMobileUi(user, next);
    listeners.forEach((f) => f(v));
  }, [user]);
  return [on, toggle, canToggleMobileUi(user)];
}

// سلوك طبقة الهاتف في JSX (ترتيب الأقسام، وأزرار الطي، وزر «تحرير» الظاهر): يعمل حين يكون العلم مشغّلًا وعرض الشاشة عرض هاتف معًا،
// كقواعد mobile-ui.css تمامًا، فالحاسوب ومن أطفأ العلم يرون الشجرة نفسها التي كانت قبل الطبقة
// والشرط الثاني لشاشة الهاتف الفعلية حين يعرض المتصفح الصفحة بعرض أكبر (تصغير أو «طلب موقع سطح المكتب»)
export const PHONE_MQ = '(max-width: 640px), (max-device-width: 640px)';
export function phoneUiNow(doc = globalThis.document, win = globalThis.window) {
  try { return doc?.documentElement?.getAttribute(MOBILE_UI_ATTR) === 'on' && !!win?.matchMedia?.(PHONE_MQ)?.matches; } catch { return false; }
}
export function usePhoneUi() {
  const [v, setV] = useState(() => phoneUiNow());
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;
    const upd = () => setV(phoneUiNow());
    const mq = window.matchMedia?.(PHONE_MQ);
    mq?.addEventListener?.('change', upd);
    const mo = typeof MutationObserver === 'function' ? new MutationObserver(upd) : null;
    mo?.observe(document.documentElement, { attributes: true, attributeFilter: [MOBILE_UI_ATTR] });
    upd();
    return () => { mq?.removeEventListener?.('change', upd); mo?.disconnect(); };
  }, []);
  return v;
}
