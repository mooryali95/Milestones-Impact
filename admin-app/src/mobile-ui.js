// طبقة الهاتف في لوحة الإدارة (قرار المالك 2026-12-03: «اعتمد ملائم للهاتف» مع حماية الحاسوب).
// الافتراضية لكل حساب منذ 2026-12-26 بقرار المالك، ولكل مستخدم أن يعود إلى القديمة من الإعدادات: علم لحسابه على هذا الجهاز.
// وهي تعمل بوضع data-mobile-ui="on" على <html>، وكل قاعدة في طبقة الهاتف تُكتب هكذا وحدها:
//   @media (max-width: 640px), (max-device-width: 640px) { :root[data-mobile-ui="on"] .selector { ... } }
// فلا تمس قاعدة منها الحاسوب ولا من عاد إلى القديمة. إصلاح حفظ الجهة على الهاتف (نافذة OrgForm) خارج هذا العلم ويبقى دائمًا.
import { useCallback, useEffect, useState } from 'react';

export const MOBILE_UI_ATTR = 'data-mobile-ui';
export const MOBILE_UI_LABEL = 'واجهة الهاتف الجديدة';
const keyFor = (email) => `mi_admin_mobile_ui:${String(email || '').toLowerCase()}`;
// غير «off» يعني مشغّلة: من لم يختر، ومن شغّلها أيام التجربة، ومن حُجب تخزينه
const notOff = (store, key) => { try { return store?.getItem(key) !== 'off'; } catch { return true; } };

export const readMobileUi = (user, store = globalThis.localStorage) => notOff(store, keyFor(user?.email));

// تلميح الجهاز: شاشة الدخول بلا حساب بعد، فلا يُعرف علم أحد. من عاد إلى القديمة على هذا الجهاز يُكتب معه تلميح
// فتظهر شاشة الدخول بها، ويُمحى حين يشغّل الجديدة. لا يصل الخادم ولا يفتح شيئًا، وبعد الدخول يحكم علم الحساب وحده
export const DEVICE_KEY = 'mi_admin_mobile_ui:device';
export const readMobileUiDevice = (store = globalThis.localStorage) => notOff(store, DEVICE_KEY);

export function writeMobileUi(user, on, store = globalThis.localStorage) {
  try { [keyFor(user?.email), DEVICE_KEY].forEach((k) => (on ? store.removeItem(k) : store.setItem(k, 'off'))); } catch { /* التخزين محجوب: للجلسة وحدها */ }
  return !!on;
}
// العلم الفعلي: علم الحساب بعد الدخول، وتلميح الجهاز قبله (شاشة الدخول)
export const mobileUiFor = (user, store = globalThis.localStorage) => (user ? readMobileUi(user, store) : readMobileUiDevice(store));

// السمة على <html> تعني أن الطبقة عاملة الآن: علم الحساب وشاشة هاتف معًا. فقواعد الحاسوب المكتوبة :not([data-mobile-ui="on"])
// (تمرير الجداول العريضة وثبات أعمدتها) تبقى له بعد أن صار العلم مشغّلًا لكل الحسابات
export const PHONE_MQ = '(max-width: 640px), (max-device-width: 640px)';
const phoneMedia = (win = globalThis.window) => win?.matchMedia?.(PHONE_MQ) || null;
export function applyMobileUi(on, root = globalThis.document?.documentElement, mq = phoneMedia()) {
  if (!root) return;
  if (on && (!mq || mq.matches)) root.setAttribute(MOBILE_UI_ATTR, 'on'); else root.removeAttribute(MOBILE_UI_ATTR);
}

const listeners = new Set();

// الخطاف الوحيد: يقرأ العلم للحساب ويضعه على <html> ويعيد [مفعّل، تبديل]
export function useMobileUi(user) {
  // السمة توضع مع أول رسم لا بعده، فتقرأ الشاشات الأولى (الدخول وتركيزه التلقائي) العلم الصحيح من البداية
  const [on, setOn] = useState(() => { const v = mobileUiFor(user); applyMobileUi(v); return v; });
  useEffect(() => { setOn(mobileUiFor(user)); }, [!!user, user?.email]);
  useEffect(() => {
    const upd = () => applyMobileUi(on);
    upd();
    const mq = phoneMedia();
    mq?.addEventListener?.('change', upd);
    return () => mq?.removeEventListener?.('change', upd);
  }, [on]);
  useEffect(() => { const f = (v) => setOn(v); listeners.add(f); return () => listeners.delete(f); }, []);
  const toggle = useCallback((next) => {
    const v = writeMobileUi(user, next);
    listeners.forEach((f) => f(v));
  }, [user]);
  return [on, toggle];
}

// سلوك طبقة الهاتف في JSX (ترتيب الأقسام، وأزرار الطي، وزر «تحرير» الظاهر): يعمل حين يكون العلم مشغّلًا وعرض الشاشة عرض هاتف معًا،
// كقواعد mobile-ui.css تمامًا، فالحاسوب ومن أطفأ العلم يرون الشجرة نفسها التي كانت قبل الطبقة
// والشرط الثاني لشاشة الهاتف الفعلية حين يعرض المتصفح الصفحة بعرض أكبر (تصغير أو «طلب موقع سطح المكتب»)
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
