// ════════════════════════════════════════════════════════════════
// من يملك البند المعلّق الآن (سلّم الملكية، قرار المالك 2026-12-21): منطق خالص بلا قاعدة، مصدر واحد للخادم والتطبيقين
// ════════════════════════════════════════════════════════════════
//   المراجع        ما دام البند في مهلة نوعه
//   المشرف العام   بعد المهلة، أو حين لا مراجع للمشارك
//   الإدارة        بعد ضعف المهلة، أو حين أُحيل إلى فريق البرنامج صراحة (review_owner = team)
// المهلة من COUNT_KINDS (expert-counts.js). النوع بلا مهلة (التقييم الختامي والقراءة) يبقى عند مراجعه، وبلا مراجع عند المشرف.
// ولا قرار بلا صاحب: حيث لا مشرف يغطي البند (supervisor: false) يأخذ مكانه الإدارة. وما هو للعلم (fyi: التوجيه والاستشارة) ليس
// قرارًا ولا نوعًا في صندوقها، فلا يصعد إليها أبدًا: بلا مشرف يبقى عند مراجعه، وبلا مراجع أيضًا لا يُسمّى له صاحب (null).
// المراجع لا يفقد البند حين يصعد: الملكية تقول من عليه الخطوة الآن، لا من يُسمح له بالقرار. وبها يُقسَم صندوق الإدارة (inbox-ladder.js).
import { bucketOf, slaOf } from './expert-counts.js';
import { ROLE_AR } from './labels.js';

export const OWNERS = Object.freeze(['reviewer', 'supervisor', 'admin']);
export const OWNER_AR = Object.freeze({ reviewer: 'المراجع', supervisor: ROLE_AR.supervisor, admin: ROLE_AR.admin });
const DAY = 864e5;

/**
 * @param {{ kind: string, at?: string | null, reviewer_id?: string | null, review_owner?: string | null, sla?: number | null, supervisor?: boolean }} item
 *   reviewer_id: المراجع الفعلي (لا المشرف حين يغطي من بلا مستشار). sla: مهلة صريحة لمن ليس نوعه في COUNT_KINDS
 *   supervisor: هل يغطي البند مشرف عام؟ (بلا مشرف معتمد، أو حساب اختبار لا يدخل نظرته: false)
 * @returns {'reviewer' | 'supervisor' | 'admin' | null}
 */
export function ownerOf({ kind, at = null, reviewer_id = null, review_owner = null, sla = slaOf(kind), supervisor = true } = { kind: '' }, now = Date.now()) {
  if (review_owner === 'team') return 'admin';
  const t = Date.parse(at || '');
  const days = Number.isNaN(t) ? null : Math.max(0, Math.floor((now - t) / DAY));
  const timed = Number.isFinite(sla) && days != null;
  if (bucketOf(kind) === 'fyi' && !supervisor) return reviewer_id ? 'reviewer' : null;
  if (timed && days > 2 * Number(sla) && bucketOf(kind) !== 'fyi') return 'admin';
  if (!reviewer_id || (timed && days > Number(sla))) return supervisor ? 'supervisor' : 'admin';
  return 'reviewer';
}

/**
 * من لا ينتظره التقييم الختامي: من أعدّه أو عدّله (finalEditors في final.js) لا يعتمده، فلا يُسمّى صاحبه. مراجع منهم: كأن لا مراجع،
 * فيأخذه المشرف العام؛ ومشرف منهم: كأن لا مشرف، فتأخذه الإدارة. مصدر واحد لصندوق الإدارة ونظرة المشرف
 * @param {string[] | null | undefined} editors @param {{ reviewer?: string | null, supervisor?: string | null }} mail بريد كل منهما
 */
export function editedBy(editors, { reviewer = null, supervisor = null } = {}) {
  const has = (e) => !!e && !!editors?.includes(String(e).toLowerCase());
  return { reviewer: has(reviewer), supervisor: has(supervisor) };
}

/** متى يصل البند إلى الإدارة بالمدة (ISO)، أو null لما لا يصعد بها (بلا مهلة أو بلا تاريخ). الحد نفسه في ownerOf */
export function reachesAdminAt({ kind, at = null, sla = slaOf(kind), supervisor = true }) {
  const t = Date.parse(at || '');
  if (Number.isNaN(t) || !Number.isFinite(sla) || bucketOf(kind) === 'fyi') return null;
  return new Date(t + ((supervisor ? 2 : 1) * Number(sla) + 1) * DAY).toISOString();
}
