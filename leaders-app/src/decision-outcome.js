// ════════════════════════════════════════════════════════════════
// نتيجة قرار الوثيقة من بوابة الخبير: نجاح صريح أو حفظ لم يتأكد، بانتظار محدود (ملاحظة الخبير N1، 2026-12-12)
// ════════════════════════════════════════════════════════════════
// كان القرار يُرسل بمهلة الكتابة العامة (150 ثانية) فيبقى الزر «لحظة…» دقيقتين ثم «تعذّر الاتصال» والقرار محفوظ.
// الآن: مهلة الإرسال DECISION_TIMEOUT، فإن لم يُعرف المصير (شبكة أو مهلة أو خادم مشغول أو تنفيذ جارٍ) يُعاد الإرسال نفسه مرة
// بالجسم نفسه، وهو مأمون: مفتاح منع التكرار نفسه (api.js unsure) يعيد النتيجة الأولى، والخادم يرد القرار نفسه من صاحبه على
// وثيقة حُسمت به «محفوظ من قبل» (capstone.ts sameDecision) بلا سجل ولا بريد ثانٍ. فإن بقي المصير مجهولًا قيل ذلك صراحة.
import { DECISION_SAVE_AR } from '../../supabase/functions/leaders-api/labels.js';

export const DECISION_TIMEOUT = 30_000;
export const RECHECK_TIMEOUT = 20_000;
export const RECHECK_DELAY = 1_500;
// رد لا يُعرف منه أحُفظ القرار أم لا. ما سواه نتيجة معروفة (نجاح، أو رفض بسببه)
const UNSURE_CODES = new Set(['network', 'busy', 'timeout', 'pending']);
export const isUnsure = (r) => !r?.success && (UNSURE_CODES.has(r?.code) || !!r?.uncertain || (!r?.code && !r?.message));

/**
 * @param {(opts: { net: { timeout: number } }) => Promise<any>} send إرسال القرار بالجسم نفسه في كل مرة
 * @param {{ progress?: (m: string) => void, wait?: (ms: number) => Promise<void> }} [o]
 */
export async function decideWithCheck(send, { progress = () => {}, wait = (ms) => new Promise((res) => setTimeout(res, ms)) } = {}) {
  const first = await Promise.resolve().then(() => send({ net: { timeout: DECISION_TIMEOUT } })).catch(() => ({ success: false, code: 'network' }));
  if (!isUnsure(first)) return first;
  progress(DECISION_SAVE_AR.checking);
  await wait(RECHECK_DELAY);
  const again = await Promise.resolve().then(() => send({ net: { timeout: RECHECK_TIMEOUT } })).catch(() => ({ success: false, code: 'network' }));
  progress('');
  if (again?.success) return { ...again, checked: true };
  if (!isUnsure(again)) return again;
  return { success: false, code: 'unsure', message: DECISION_SAVE_AR.unsure };
}

/** رسالة النجاح: تحذير الخادم إن وُجد، و«محفوظ من قبل» لإعادة إرسال، وإلا رسالة القرار */
export function decisionDoneAr(r, decision, { accept, request } = {}) {
  if (r?.warning) return r.warning;
  if (r?.already) return DECISION_SAVE_AR.already;
  if (decision === 'accept') return accept || DECISION_SAVE_AR.accepted;
  if (decision === 'request') return request || DECISION_SAVE_AR.returned;
  return DECISION_SAVE_AR.returned;
}
