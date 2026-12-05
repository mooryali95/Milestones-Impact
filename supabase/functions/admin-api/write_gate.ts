// ════════════════════════════════════════════════════════════════
// حارس الكتابات الحساسة في admin-api: عامل ثانٍ ودخول حديث، مصدر واحد للقائمة والحكم والرسالة
// ════════════════════════════════════════════════════════════════
// كتابات المنظومة (وصل منتج أو فصله، وقرار ترقية الحد، ومنح أداة وسحبها) تغيّر ما يصل إليه حساب في منتج آخر، فلا تكفيها
// جلسة رمز البريد ولا جلسة قديمة، كتعديل المستخدمين: جلسة رمز بريد مسروق لا تفتح أداة لأحد ولا تفصل منتجًا (عيب التدقيق 2).
// القراءة (eco-overview وeco-apps وeco-upgrades وeco-grants وeco-tool) تبقى بصلاحية ECO:read وحدها.
// «فعّل الكتابة» (step_up.ts) يرفع جلسة رمز البريد إلى عامل ثانٍ ويكتب لحظته دخولًا حديثًا، فيمر بهذا الحارس بلا خروج.
import { hasSecondFactor } from '../_shared/second_factor.js';

// العمليات الحساسة تتطلب دخولًا حديثًا خلال هذه المدة
export const FRESH_MS = 10 * 60 * 1000;

// كل إجراء eco-* يكتب. إجراء كتابة جديد في المنظومة يُضاف هنا وإلا رده اختبار write_gate_test.ts
export const ECO_WRITE_ACTIONS = Object.freeze(['eco-app-set', 'eco-upgrade-decide', 'eco-grant-set', 'eco-grant-revoke']);

export const STALE = { success: false, code: 'reauth', message: 'لحمايتك، سجّل خروجك وادخل مجددًا ثم أعد المحاولة خلال 10 دقائق' };
export const NEED_SECOND = { success: false, code: 'reauth_second_factor', message: 'هذه العملية تتطلب دخولًا بمفتاح مرور أو تطبيق مصادقة، سجّل خروجك وادخل بأحدهما' };
// رسالة حارس الكتابة العام: الجلسة ترتفع بـ«فعّل الكتابة» بلا خروج
export const NEED_ELEVATE = { success: false, code: 'reauth_second_factor', message: 'هذه العملية تتطلب تأكيدًا بمفتاح مرور أو تطبيق مصادقة: اضغط «فعّل الكتابة» أعلى اللوحة' };

export const isFresh = (authAt: number, now = Date.now()) => now - Number(authAt || 0) < FRESH_MS;

/** رد الرفض إن لم تكن الجلسة بعامل ثانٍ ودخول حديث، وإلا null */
export function sensitiveWriteBlock(
  session: { method: string; authAt: number }, now = Date.now(), needSecond: Record<string, unknown> = NEED_SECOND,
): Record<string, unknown> | null {
  if (!hasSecondFactor(session.method)) return needSecond;
  if (!isFresh(session.authAt, now)) return STALE;
  return null;
}

/** حارس كتابات المنظومة: null لإجراء قراءة أو لجلسة تستوفي الحارس */
export function ecoWriteBlock(action: string, session: { method: string; authAt: number }, now = Date.now()) {
  if (!ECO_WRITE_ACTIONS.includes(action)) return null;
  return sensitiveWriteBlock(session, now, NEED_ELEVATE);
}
