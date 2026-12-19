// ════════════════════════════════════════════════════════════════
// «ينتظرك» في مركز رسائل المشارك: ما أُعيد إليه ليكمله، بمهلته ومرجع يفتح موضعه في رحلته
// ════════════════════════════════════════════════════════════════
// لا بريد جديد ولا عمود جديد: بريد الإعادة القائم نفسه (sendMail بـtopic capstone-notes أو model-returned) يحمل actionUntil
// ومرجعًا (noteRef)، فيُكتب إشعاره في الصندوق عنصرًا ينتظر، ويُغلقه resolveNotes بالمرجع حين يُرسل المشارك ما طُلب.
// المراجع تطابق BY_PREFIX في leaders-app/src/screens/Messages.jsx (capstone وcard)، فيفتح العنصر صفحة المبادرة.

/** مرجع إعادة وثيقة المبادرة للمشارك (غير capstone: مرجع عنصر المستشار، فلا يُغلق أحدهما الآخر) @param {string} pid */
export const docReturnRef = (pid) => `capstone-return:${pid}`;
/** مرجع بطاقة المبادرة المعادة بانتظار إكمالها @param {string} pid */
export const cardPendingRef = (pid) => `card-pending:${pid}`;
/** مراجع «ينتظرك» للمشارك كلها: تُغلق معًا حين لا يعود العمل ممكنًا (الانسحاب، الإيقاف، النقل، إغلاق الوثيقة) @param {string} pid */
export const waitingRefs = (pid) => [docReturnRef(pid), cardPendingRef(pid)];

const DAY = /^\d{4}-\d{2}-\d{2}/;
/** نهاية يوم (UTC) من تاريخ YYYY-MM-DD، أو null @param {unknown} day */
export const endOfDay = (day) => (DAY.test(String(day || '')) ? `${String(day).slice(0, 10)}T23:59:59.000Z` : null);

/** مهلة إعادة التقديم: موعد طلب التعديل، ثم مهلة إعادة التقديم الواحدة، ثم مهلة الدفعة بعد انتهائها، وإلا الاحتياط
 * @param {{ request?: any, resubmission?: any, projectUntil?: string | null, fallback: string }} o */
export function docResubmitUntil({ request = null, resubmission = null, projectUntil = null, fallback }) {
  return endOfDay(request?.due_date) || (resubmission?.used && !resubmission?.submitted_at ? endOfDay(resubmission.until) : null) || endOfDay(projectUntil) || fallback;
}

/** موعد مرحلة البطاقة لهذا المشارك: نهاية نافذتها والتمديد إن كان أبعد (effectiveDue، يُمرَّر)، وإلا الاحتياط
 * @param {{ requirements?: any[], journey?: any[], charterKey: string, effectiveDue: (b: any, e: any) => string | null, fallback: string }} o */
export function cardStageDue({ requirements = [], journey = [], charterKey, effectiveDue, fallback }) {
  const req = (requirements || []).find((r) => r && r.active !== false && r.kind === 'model' && r.config?.model_key === charterKey && r.stage_key);
  const st = req ? (journey || []).find((s) => s?.key === req.stage_key) : null;
  const to = st?.window?.to || null;
  return (to || st?.due_ext ? endOfDay(effectiveDue(to, st?.due_ext || null)) : null) || fallback;
}

