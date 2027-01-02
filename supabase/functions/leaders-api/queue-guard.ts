// ════════════════════════════════════════════════════════════════
// قرار من شاشة المراجعة: لا يُكتب إلا والبند ما زال ينتظر
// ════════════════════════════════════════════════════════════════
// قرار الشاشة يبقى عشر ثوانٍ عند العميل قابلًا للتراجع، فقد يسبقه قرار غيره. وأفعال هذه الأنواع تقبل التعديل بعد القرار من صفحاتها
// (تحديث اعتماد، تعديل ملاحظة)، فلا ترفض المتأخر من نفسها. العميل يرسل queue: { kind, id } ببند الصندوق كما وصله، فتُقرأ حالته هنا
// قبل الفعل. بلا queue لا يتغير شيء. وما ليس في القائمة يرفض خادمه القرار المتأخر من نفسه.
import { db, Fail, hash } from './core.ts';

// ── نسخة ما قُرئ (seen) ──
// القرار يحمل اختياريًا رمز النسخة التي قُرئت: وقت تسليمها، أو رمزًا يبنيه الخادم في القراءة. ما لا يطابق الصف الحالي يُرد قبل أي كتابة
// أو بريد، والشرط نفسه في الكتابة حيث أمكن. وبلا seen يبقى القرار كما كان
export const STALE_SEEN_AR = 'وصلت نسخة أحدث بعد قراءتك، فلم يُحفظ قرارك. اقرأ النسخة الجديدة ثم قرّر';
export const staleSeen = () => new Fail(STALE_SEEN_AR, 409, 'stale_seen');
export const seenOf = (b: Record<string, any>): string | null => (b?.seen == null || b.seen === '' ? null : String(b.seen));
/** رمز واحد من حقائق الصف بترتيبها. لا يُقرأ منه شيء، يُقارن وحده */
export const seenToken = async (parts: unknown[]) => (await hash(`seen:${JSON.stringify(parts.map((x) => x ?? null))}`)).slice(0, 32);
/** شرط «العمود كما قُرئ» في كتابة أو قراءة، والفارغ فارغ */
export const sameValue = (q: any, col: string, v: unknown) => (v == null ? q.is(col, null) : q.eq(col, typeof v === 'object' ? JSON.stringify(v) : v));

export const DECIDED_AR = 'قُرّر فيه من مكان آخر، فلم يُحفظ قرارك';
/** النوع: [الجدول، الحالات المنتظرة، أعمدة المعرّف بترتيبها في معرّف البند، الأفعال] */
const WAITING: Record<string, [string, string[], string[], string[]]> = {
  approval: ['participants', ['pending_approval'], ['id'], ['admin.approve']],
  requirement: ['participant_requirements', ['submitted'], ['participant_id', 'requirement_id'], ['admin.review']],
  model: ['model_submissions', ['submitted'], ['id'], ['admin.review-submission']],
  model_gate: ['model_submissions', ['submitted'], ['id'], ['admin.review-submission', 'admin.card-action']],
  expert_application: ['experts', ['applied'], ['id'], ['admin.expert-set-status']],
  // المفتوح وما لا مطابق له كلاهما ينتظر يدًا، والمرور الآلي ينقل بينهما (sweepOffers) بلا قرار من أحد
  expert_unmatched: ['expert_requests', ['unmatched', 'open'], ['id'], ['admin.expert-reassign', 'admin.expert-request-retry', 'admin.expert-request-cancel']],
  expert_unoffered: ['expert_requests', ['unmatched', 'open'], ['id'], ['admin.expert-reassign', 'admin.expert-request-cancel']],
  core_update: ['capstones', ['approved'], ['participant_id'], ['admin.capstone-update']],
  coaching_confirm: ['coaching_sessions', ['booked'], ['id'], ['admin.coaching-mark']],
  panel_volunteers_pending: ['panel_members', ['volunteered'], ['cohort_id', 'expert_id'], ['admin.panel-member']],
};
export const guardedKinds = () => Object.keys(WAITING);

export async function stillWaiting(action: string, b: Record<string, any>) {
  const q = b.queue;
  if (!q || typeof q !== 'object') return;
  const w = Object.hasOwn(WAITING, String(q.kind)) ? WAITING[String(q.kind)] : null;
  if (!w || !w[3].includes(action)) return;
  const [table, want, cols] = w;
  const ids = String(q.id || '').split(':');
  let sel = db.from(table).select(q.kind === 'core_update' ? 'status, pending_update' : 'status');
  cols.forEach((c, n) => { sel = sel.eq(c, ids[n] || ''); });
  const { data, error } = await sel.maybeSingle();
  if (error) { console.error('queue guard:', error.message); throw new Fail('تعذّر التحقق من حالة البند، أعد المحاولة', 503, 'queue_unknown'); }
  // تحديث الوثيقة: المرسل الذي قُرئ نفسه، لا مسودة تحديث لاحق ما زال المشارك يكتبها
  const sent = (data as any)?.pending_update?.sent_at;
  // ومن أرسل seen يُقارن به الفعل نفسه (coreUpdateDecide)، فوقت بند الصندوق لمن لا يرسله
  const stale = q.kind === 'core_update' && (!sent || (!seenOf(b) && q.at && sent !== q.at));
  if (!want.includes((data as any)?.status) || stale) throw new Fail(DECIDED_AR, 409, 'decided');
}
