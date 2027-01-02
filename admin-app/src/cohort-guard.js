// ════════════════════════════════════════════════════════════════
// حفظ الدفعة والإلحاق بها بحارس النقل: الخادم يرفض ما ينقل من لهم تقدم إلى دفعة على برنامج آخر
// ════════════════════════════════════════════════════════════════
// الرفض يسمي العدد (confirm_move)، فيُعرض على المدير، ولا يُعاد الإرسال بالتأكيد إلا بموافقته الصريحة.
// المصدر الواحد لنموذج الدفعة ومعالجها، فلا يختلفان في السؤال ولا في نصه.
import { L } from './leaders.js';
import { moveConfirmText } from '../../supabase/functions/leaders-api/logic.js';
import { STAY_REASON_AR } from '../../supabase/functions/leaders-api/cohort-intake.js';
import { INITIATIVE_MOVE_AR, enrollResult, heldAr, orgMoveLines, orgMoveQuestion, orgResult } from '../../supabase/functions/leaders-api/labels.js';

export const MOVE_OK = 'احفظ وانقلهم';
export const MOVE_CANCELLED = 'لم تُحفظ الدفعة: لم يُؤكَّد نقل المشاركين.';

// نص السؤال من رد الخادم بصياغة الخادم نفسها (moveConfirmText): العدد ومن أين وإلى أين، وما يخسرونه
export const confirmMoveText = (r, opt) => `${moveConfirmText(r, opt)} هل تنقلهم؟`;
const ENROLL = { enroll: true };

// ما يرده الخادم قبل النقل ويحتاج فعلًا في مكان آخر (مقاعد، جهة موقوفة)، أو توقف في منتصفه: يُقرأ في نافذة، فالإشعار السريع
// لا يكفي لقراءته. ويعود الرد كما هو ومعه told، فلا يُكرر في إشعار
const TELL = ['seats_full', 'org_inactive', 'other_program', 'partial_move'];
export const UNDERSTOOD = 'فهمت';
async function told(r, confirm) {
  if (r?.success || !TELL.includes(r?.code)) return r;
  await confirm(r.message, { only: true, ok: UNDERSTOOD });
  return { ...r, told: true };
}
/** هل تغيّر شيء على الخادم فتُقرأ القائمة من جديد؟ النقل المتوقف في منتصفه نقل بعضهم، ويبقى التحديد ليُنقل الباقون */
export const movedAny = (r) => !!r?.success || r?.code === 'partial_move';

// نتيجة النقل إلى دفعة: إشعار سريع، أو نافذة تُقرأ حين تنتظر رعاية بعضهم قرارًا أو لم يكتمل شيء
export async function tellEnroll(r, cohort, { toast, confirm }) {
  if (!r?.success) { if (!r?.told) toast(r?.message, 'error'); return; }
  const text = enrollResult(r, cohort);
  const lines = [r.held ? heldAr(r.held) : '', r.warning || ''].filter(Boolean);
  if (lines.length) await confirm(`${text}.`, { lines, only: true, ok: UNDERSTOOD }); else toast(text);
}

// نتيجة نقل الجهة: إشعار سريع حين دخل الجميع دفعة جهتهم، ونافذة تُقرأ حين بقي أحد خارجها، بسبب كل بقاء
export async function tellOrgMove(r, { toast, confirm }) {
  if (!r?.success) { if (!r?.told) toast(r?.message, 'error'); return; }
  const { text, lines } = orgResult(r, STAY_REASON_AR);
  if (lines.length) await confirm(text, { lines, only: true, ok: UNDERSTOOD }); else toast(text);
}

/** بعد قبول رعاية واحدة: لماذا لم يدخل دفعة جهته، والفارغ لمن دخلها */
export function stayNote(r) {
  const why = Object.keys(r?.result?.reasons || {})[0];
  return why ? `لم يدخل دفعة جهته: ${STAY_REASON_AR[why] || why}` : '';
}

// L بحارس: الرد كما هو، إلا confirm_move فيُسأل المدير ثم يُعاد الإرسال بالتأكيد
async function guarded(action, body, confirm, call, cancelled, text = confirmMoveText, ok = MOVE_OK) {
  const r = await call(action, body);
  if (r?.success || r?.code !== 'confirm_move') return told(r, confirm);
  if (!(await confirm(text(r), { danger: true, ok }))) return { success: false, message: cancelled };
  return told(await call(action, { ...body, confirm_move: true }), confirm);
}
export const saveCohort = (body, confirm, call = L) => guarded('admin.cohort-save', body, confirm, call, MOVE_CANCELLED);

// الإلحاق الصريح بدفعة بالحارس نفسه (admin.cohort-enroll): من له تقدم وتنقله الإلحاقة إلى برنامج آخر يُسأل عنه المدير أولًا
export const ENROLL_CANCELLED = 'لم يُنقل أحد: لم يُؤكَّد نقل من لهم تقدم إلى برنامج آخر.';
// ومن أتمّ هذا البرنامج نفسه (repeat) ولا أحد غيره: تنبيه لا خسارة فيه، بنصه وإلغائه
export const REPEAT_CANCELLED = 'لم يُنقل أحد: لم يُؤكَّد نقل من أتمّ هذا البرنامج من قبل.';
// ومن أنهى برنامجه السابق وله مبادرة (finished): السؤال نفسه وفيه اختيار مبادرته، جديدة (الموصى به، تُؤرشف السابقة) أو الوثيقة
// نفسها. الخادم لا ينقل بلا الاختيار، فيُرسل دائمًا مع التأكيد
export const initiativeMoveText = (r) => [r.affected || r.repeat ? moveConfirmText(r, ENROLL) : '', INITIATIVE_MOVE_AR.finished(Number(r.finished) || 0)].filter(Boolean).join(' ');
/** هل يسأل الخادم عن الجهة؟ فالسؤال العام قبله نافذة زائدة. orgOf غائبة أو جهة غير معروفة: يبقى السؤال العام */
export const asksOrg = (cohort, ids, orgOf) => !!cohort?.organization_id && !!orgOf && ids.some((id) => orgOf(id) !== undefined && (orgOf(id) || null) !== cohort.organization_id);
// ومن ليس من جهة الدفعة (confirm_org): تنتقل جهته إليها. سؤال واحد لكل المحددين يجمع ذلك وما سبقه، فلا نافذتان
export const ORG_JOIN_CANCELLED = 'لم يُنقل أحد: لم تُؤكَّد جهتهم الجديدة.';
export const ORG_JOIN_OK = 'انقلهم مع جهتهم';
export async function enrollCohort(body, confirm, call = L) {
  const action = 'admin.cohort-enroll';
  const r = await call(action, body);
  const joins = r?.code === 'confirm_org';
  if (r?.success || (!joins && r?.code !== 'confirm_move')) return told(r, confirm);
  const again = !r.affected && !r.finished ? Number(r.repeat) || 0 : 0;
  const check = r.finished ? { check: { label: INITIATIVE_MOVE_AR.fresh, help: INITIATIVE_MOVE_AR.freshHelp, checked: true } } : {};
  const answer = joins
    ? await confirm(orgMoveQuestion(r.org), { danger: !!r.affected, ok: ORG_JOIN_OK, ...check,
      lines: [...orgMoveLines(r.org), ...(r.affected || r.repeat ? [{ text: moveConfirmText(r, ENROLL), tone: 'warn' }] : []), ...(r.finished ? [INITIATIVE_MOVE_AR.finished(Number(r.finished))] : [])] })
    : r.finished ? await confirm(initiativeMoveText(r), { danger: !!r.affected, ok: INITIATIVE_MOVE_AR.ok, ...check })
      : again ? await confirm(`${moveConfirmText(r, ENROLL)} ${again === 1 ? 'هل تنقله؟' : 'هل تنقلهم؟'}`, { ok: again === 1 ? 'انقله' : 'انقلهم' })
        : await confirm(confirmMoveText(r, ENROLL), { danger: true, ok: MOVE_OK });
  if (!answer) return { success: false, message: joins ? ORG_JOIN_CANCELLED : again ? REPEAT_CANCELLED : ENROLL_CANCELLED };
  return told(await call(action, { ...body, confirm_move: true, ...(joins ? { confirm_org: true } : {}), ...(r.finished ? { initiative: answer.checked === false ? 'keep' : 'new' } : {}) }), confirm);
}

// نقل الجهة بالحارس نفسه (admin.assign-org، تصور المرحلة 4): من إلحاقه في دفعة جهة أخرى تنتقل دفعته مع جهته، فيُسأل المدير
// بنص الخادم (من أي دفعة إلى أي دفعة) ثم يُعاد بالتأكيد
export const ORG_MOVE_CANCELLED = 'لم يُنقل أحد: لم يُؤكَّد نقل الدفعة مع الجهة.';
export const assignOrgGuarded = (body, confirm, call = L) => guarded('admin.assign-org', body, confirm, call, ORG_MOVE_CANCELLED, (r) => r.message, 'انقل الجهة والدفعة');
