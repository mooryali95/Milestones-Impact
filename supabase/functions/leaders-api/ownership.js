// ════════════════════════════════════════════════════════════════
// من يملك البند المعلّق الآن (سلّم الملكية، قرار المالك 2026-12-21): منطق خالص بلا قاعدة، مصدر واحد للخادم والتطبيقين
// ════════════════════════════════════════════════════════════════
//   المراجع        ما دام البند في مهلة نوعه
//   المشرف العام   بعد المهلة، أو حين لا مراجع للمشارك
//   الإدارة        بعد ضعف المهلة، أو حين أُحيل إلى فريق البرنامج صراحة (review_owner = team)
// المهلة من COUNT_KINDS (expert-counts.js). النوع بلا مهلة (التقييم الختامي والقراءة) يبقى عند مراجعه، وبلا مراجع عند المشرف.
// المراجع لا يفقد البند حين يصعد: الملكية تقول من عليه الخطوة الآن، لا من يُسمح له بالقرار. لا يصفّي صندوق الإدارة بها بعد.
import { slaOf } from './expert-counts.js';
import { ROLE_AR } from './labels.js';

export const OWNERS = Object.freeze(['reviewer', 'supervisor', 'admin']);
export const OWNER_AR = Object.freeze({ reviewer: 'المراجع', supervisor: ROLE_AR.supervisor, admin: ROLE_AR.admin });
const DAY = 864e5;

/**
 * @param {{ kind: string, at?: string | null, reviewer_id?: string | null, review_owner?: string | null, sla?: number | null }} item
 *   reviewer_id: المراجع الفعلي (لا المشرف حين يغطي من بلا مستشار). sla: مهلة صريحة لمن ليس نوعه في COUNT_KINDS
 * @returns {'reviewer' | 'supervisor' | 'admin'}
 */
export function ownerOf({ kind, at = null, reviewer_id = null, review_owner = null, sla = slaOf(kind) } = { kind: '' }, now = Date.now()) {
  if (review_owner === 'team') return 'admin';
  const t = Date.parse(at || '');
  const days = Number.isNaN(t) ? null : Math.max(0, Math.floor((now - t) / DAY));
  const timed = Number.isFinite(sla) && days != null;
  if (timed && days > 2 * Number(sla)) return 'admin';
  if (!reviewer_id || (timed && days > Number(sla))) return 'supervisor';
  return 'reviewer';
}
