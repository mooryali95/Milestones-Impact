// شاشة البداية في «صندوقك» (تصور صفحة الخبير، المرحلة 2، اعتمد المالك شكلها 2026-12-22): منطق خالص بلا واجهة ولا خادم.
// العدد هو إجمالي الصندوق نفسه (inboxTally)، وصف الجهات توزيعه نفسه (inboxScopes)، فلا عدّ ثانٍ هنا.
import { orgTotals } from '../../supabase/functions/leaders-api/person-scope.js';
import { XP_STAGE_AR as T } from '../../supabase/functions/leaders-api/labels.js';
import { INBOX_SCOPE_FIELDS } from './xp-scope.js';

/** ما يُقال كبيرًا: [السطر الأول، والثاني الخافت]
 * @param {{ total?: number, decisionsOnly?: boolean, done?: boolean, isNew?: boolean, failed?: boolean, counted?: boolean, org?: string }} s */
export function stageTitle({ total = 0, decisionsOnly = true, done = false, isNew = false, failed = false, counted = true, org = '' } = {}) {
  if (failed) return [T.failed, ''];
  if (!counted) return [T.counting, ''];
  if (org) return [org, total ? T.waiting(total, decisionsOnly).join(' ') : ''];
  if (isNew && !total) return [T.hello, ''];
  if (done) return [T.done, ''];
  return total ? T.waiting(total, decisionsOnly) : [T.light, ''];
}

/** الجهات التي ينتظر فيها عمل، الأكثر أولًا، والمستقل وما لا تُعرف جهته آخرًا: { key, name, n, sel }. sel: قيمة المرشح، وnull لما لا جهة له */
export function stageOrgs(scopes) {
  return orgTotals(scopes || [], [...INBOX_SCOPE_FIELDS]).filter((x) => x.n > 0)
    .map((x) => ({ name: x.org_name, n: x.n, sel: x.independent || x.unknown ? null : orgSel(x.org_id), key: x.independent ? 'independent' : x.unknown ? 'unknown' : x.org_id || 'none' }))
    .sort((a, b) => Number(a.sel == null) - Number(b.sel == null) || b.n - a.n || a.name.localeCompare(b.name, 'ar'));
}
/** مقاس ماسة الجهة من عدد ما ينتظر فيها، بلا قفزات: يكبر ثم يستقر */
export const gemSize = (n) => Math.round(84 + 84 * (1 - 1 / (1 + (Math.max(1, n) - 1) / 3)));

/** مرشح الجهة كقيمة واحدة مع مرشح الدفعة: 'org:<المعرف>'، و'org:none' لمن لا جهة له */
export const orgSel = (id) => `org:${id || 'none'}`;

/** ما اكتسى ذهبًا من الماسة: قاعدتها، ثم ما أُنجز من أكبر عدد رآه الخبير في هذه الزيارة، وكلها حين يفرغ الصندوق.
 *  whole=false: لا قرار ينتظر وبقي غيره (قراءة أو تأكيد)، فلا تكتمل ذهبًا */
export const goldPart = (total, peak, whole = true) => (total > 0 ? 0.24 + 0.76 * Math.max(0, 1 - total / Math.max(peak, total)) : whole ? 1.1 : 0.76);

/** عرض شاشة البداية المضغوطة (xp-stage.css) */
export const STRIP_Q = '(max-width: 820px)';

/** هل تُعرض شاشة البداية كاملة بماستها الكبيرة على الهاتف؟ لليوم المكتمل أو اليوم الأول بلا عمل وحدهما، وما سواهما شريط فيبدأ العمل في الشاشة الأولى.
 *  live: جلسة أو حضور اليوم، فاليوم لم يكتمل
 * @param {{ done?: boolean, counted?: boolean, scoped?: boolean, live?: boolean }} s */
export const stageFull = ({ done = false, counted = false, scoped = false, live = false } = {}) => !!done && !!counted && !scoped && !live;
