// ════════════════════════════════════════════════════════════════
// حفظ الدفعة والإلحاق بها بحارس النقل: الخادم يرفض ما ينقل من لهم تقدم إلى دفعة على برنامج آخر
// ════════════════════════════════════════════════════════════════
// الرفض يسمي العدد (confirm_move)، فيُعرض على المدير، ولا يُعاد الإرسال بالتأكيد إلا بموافقته الصريحة.
// المصدر الواحد لنموذج الدفعة ومعالجها، فلا يختلفان في السؤال ولا في نصه.
import { L } from './leaders.js';
import { moveConfirmText } from '../../supabase/functions/leaders-api/logic.js';
import { INITIATIVE_MOVE_AR } from '../../supabase/functions/leaders-api/labels.js';

export const MOVE_OK = 'احفظ وانقلهم';
export const MOVE_CANCELLED = 'لم تُحفظ الدفعة: لم يُؤكَّد نقل المشاركين.';

// نص السؤال من رد الخادم بصياغة الخادم نفسها (moveConfirmText): العدد ومن أين وإلى أين، وما يخسرونه
export const confirmMoveText = (r) => `${moveConfirmText(r)} هل تنقلهم؟`;

// L بحارس: الرد كما هو، إلا confirm_move فيُسأل المدير ثم يُعاد الإرسال بالتأكيد
async function guarded(action, body, confirm, call, cancelled, text = confirmMoveText, ok = MOVE_OK) {
  const r = await call(action, body);
  if (r?.success || r?.code !== 'confirm_move') return r;
  if (!(await confirm(text(r), { danger: true, ok }))) return { success: false, message: cancelled };
  return call(action, { ...body, confirm_move: true });
}
export const saveCohort = (body, confirm, call = L) => guarded('admin.cohort-save', body, confirm, call, MOVE_CANCELLED);

// الإلحاق الصريح بدفعة بالحارس نفسه (admin.cohort-enroll): من له تقدم وتنقله الإلحاقة إلى برنامج آخر يُسأل عنه المدير أولًا
export const ENROLL_CANCELLED = 'لم يُنقل أحد: لم يُؤكَّد نقل من لهم تقدم إلى برنامج آخر.';
// ومن أنهى برنامجه السابق وله مبادرة (finished): السؤال نفسه وفيه اختيار مبادرته، جديدة (الموصى به، تُؤرشف السابقة) أو الوثيقة
// نفسها. الخادم لا ينقل بلا الاختيار، فيُرسل دائمًا مع التأكيد
export const initiativeMoveText = (r) => [r.affected ? moveConfirmText(r) : '', INITIATIVE_MOVE_AR.finished(Number(r.finished) || 0)].filter(Boolean).join(' ');
export async function enrollCohort(body, confirm, call = L) {
  const r = await call('admin.cohort-enroll', body);
  if (r?.success || r?.code !== 'confirm_move') return r;
  if (!r.finished) {
    if (!(await confirm(confirmMoveText(r), { danger: true, ok: MOVE_OK }))) return { success: false, message: ENROLL_CANCELLED };
    return call('admin.cohort-enroll', { ...body, confirm_move: true });
  }
  const answer = await confirm(initiativeMoveText(r), {
    danger: !!r.affected, ok: INITIATIVE_MOVE_AR.ok, check: { label: INITIATIVE_MOVE_AR.fresh, help: INITIATIVE_MOVE_AR.freshHelp, checked: true },
  });
  if (!answer) return { success: false, message: ENROLL_CANCELLED };
  return call('admin.cohort-enroll', { ...body, confirm_move: true, initiative: answer.checked === false ? 'keep' : 'new' });
}

// نقل الجهة بالحارس نفسه (admin.assign-org، تصور المرحلة 4): من إلحاقه في دفعة جهة أخرى تنتقل دفعته مع جهته، فيُسأل المدير
// بنص الخادم (من أي دفعة إلى أي دفعة) ثم يُعاد بالتأكيد
export const ORG_MOVE_CANCELLED = 'لم يُنقل أحد: لم يُؤكَّد نقل الدفعة مع الجهة.';
export const assignOrgGuarded = (body, confirm, call = L) => guarded('admin.assign-org', body, confirm, call, ORG_MOVE_CANCELLED, (r) => r.message, 'انقل الجهة والدفعة');
