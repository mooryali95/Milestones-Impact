// طبقة الهاتف التجريبية في لوحة الإدارة (قرار المالك 2026-12-03: «اعتمد ملائم للهاتف» مع حماية الحاسوب).
// علم لكل حساب على هذا الجهاز، مطفأ للجميع، ولا يملك تشغيله إلا المالك أو المدير الأعلى من الإعدادات.
// عند التشغيل يوضع data-mobile-ui="on" على <html>، وكل قاعدة في طبقة الهاتف تُكتب هكذا وحدها:
//   @media (max-width: 640px) { :root[data-mobile-ui="on"] .selector { ... } }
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

export function writeMobileUi(user, on, store = globalThis.localStorage) {
  if (!canToggleMobileUi(user)) return false;
  try { if (on) store.setItem(keyFor(user.email), 'on'); else store.removeItem(keyFor(user.email)); } catch { /* التخزين محجوب: للجلسة وحدها */ }
  return !!on;
}

export function applyMobileUi(on, root = globalThis.document?.documentElement) {
  if (!root) return;
  if (on) root.setAttribute(MOBILE_UI_ATTR, 'on'); else root.removeAttribute(MOBILE_UI_ATTR);
}

const listeners = new Set();

// الخطاف الوحيد: يقرأ العلم للحساب ويضعه على <html> ويعيد [مفعّل، تبديل، مسموح]
export function useMobileUi(user) {
  const [on, setOn] = useState(() => readMobileUi(user));
  useEffect(() => { setOn(readMobileUi(user)); }, [user?.email, user?.is_owner, user?.role_id, user?.role]);
  useEffect(() => { applyMobileUi(on); }, [on]);
  useEffect(() => { const f = (v) => setOn(v); listeners.add(f); return () => listeners.delete(f); }, []);
  const toggle = useCallback((next) => {
    const v = writeMobileUi(user, next);
    listeners.forEach((f) => f(v));
  }, [user]);
  return [on, toggle, canToggleMobileUi(user)];
}
