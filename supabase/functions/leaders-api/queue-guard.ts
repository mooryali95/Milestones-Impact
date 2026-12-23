// ════════════════════════════════════════════════════════════════
// قرار من شاشة المراجعة: لا يُكتب إلا والبند ما زال ينتظر
// ════════════════════════════════════════════════════════════════
// قرار الشاشة يبقى عشر ثوانٍ عند العميل قابلًا للتراجع، فقد يسبقه قرار غيره. وأفعال هذه الأنواع تقبل التعديل بعد القرار من صفحاتها
// (تحديث اعتماد، تعديل ملاحظة)، فلا ترفض المتأخر من نفسها. العميل يرسل queue: { kind, id } ببند الصندوق كما وصله، فتُقرأ حالته هنا
// قبل الفعل. بلا queue لا يتغير شيء. وما ليس في القائمة يرفض خادمه القرار المتأخر من نفسه.
import { db, Fail } from './core.ts';

const DECIDED_AR = 'قُرّر فيه من مكان آخر، فلم يُحفظ قرارك';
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
  const stale = q.kind === 'core_update' && (!sent || (q.at && sent !== q.at));
  if (!want.includes((data as any)?.status) || stale) throw new Fail(DECIDED_AR, 409, 'decided');
}
