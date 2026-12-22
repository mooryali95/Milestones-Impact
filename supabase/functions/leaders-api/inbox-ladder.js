// ════════════════════════════════════════════════════════════════
// صندوق الإدارة بسلّم الملكية (قرار المالك 2026-12-21): منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// «ينتظرني» من بنود المراجعة ما يعطيه السلّم للإدارة وحده (ownerOf في ownership.js، المصدر الواحد)، والباقي في elsewhere:
// ظاهر في الشاشة نفسها بمن هو عنده ومتى يصل الإدارة، ولا يدخل عددًا ولا تأخرًا ولا عدّاد تبويب. فكل من يقرأ items
// والأعداد (العدّادات، ومكتب اليوم، ونبض الدفعات، والملخصات) يقرأ أعدادًا واحدة. وبقية أنواع الصندوق كما هي.
import { INBOX_KINDS, inboxOf } from './inbox.js';
import { bucketOf, lateDays } from './expert-counts.js';
import { editedBy, ownerOf, reachesAdminAt } from './ownership.js';
import { INBOX_LADDER_AR } from './labels.js';

/** أنواع الصندوق التي يشملها السلّم: ما يحبس مشاركًا وما هو للقراءة، بأقسام expert-counts.js نفسها */
export const LADDER_KINDS = Object.freeze(Object.keys(INBOX_KINDS).filter((k) => ['blocking', 'reading'].includes(bucketOf(k) || '')));
/** حد ما يُرسل ويُعرض من بنود «عند غيرك» لكل نوع وحده، الأقرب وصولًا أولًا: فلا يُسقط نوع يتراكم بلا مهلة نوعًا آخر. الأعداد من الكل */
export const ELSEWHERE_MAX = 60;
const keyOf = (kind, id) => `${kind}:${id}`;

/**
 * @param {Record<string, any[]>} src صفوف inboxOf، ومعها في أنواع السلّم person (صاحب البند) وreview_owner، وفي الختامي editors (من أعدّه أو عدّله)
 * @param {Map<string, { reviewer_id: string | null, reviewer: string, supervisor: boolean, reviewer_email?: string | null, supervisor_email?: string | null }>} who مراجع كل مشارك وهل يغطيه مشرف
 *   (review-owners.ts). من غاب عنها مجهول المراجع: بنده عند الإدارة، فلا يضيع بند بقراءة تعذّرت
 */
export function ladderInbox(src, who, now = Date.now(), max = ELSEWHERE_MAX) {
  const mine = { ...src }, away = {}, meta = new Map();
  for (const kind of LADDER_KINDS) {
    mine[kind] = []; away[kind] = [];
    for (const r of src?.[kind] || []) {
      const w = who.get(r.person);
      const by = editedBy(r.editors, { reviewer: w?.reviewer_email, supervisor: w?.supervisor_email });
      const x = { kind, at: r.at, reviewer_id: by.reviewer ? null : w?.reviewer_id || null, review_owner: r.review_owner || null, supervisor: !!w?.supervisor && !by.supervisor };
      const owner = w ? ownerOf(x, now) : 'admin';
      if (owner === 'admin') {
        const why = x.review_owner === 'team' ? 'team' : !w ? 'unread' : ownerOf({ ...x, supervisor: true }, now) === 'admin' ? 'late' : w.supervisor ? 'edited' : 'nobody';
        mine[kind].push({ ...r, why_ar: INBOX_LADDER_AR.why[why] });
      } else {
        away[kind].push(r);
        meta.set(keyOf(kind, r.id), { owner, holder_ar: INBOX_LADDER_AR.holder[owner](w?.reviewer), overdue: lateDays(kind, r.at, now) > 0, reaches_at: reachesAdminAt(x) });
      }
    }
  }
  // الأقرب وصولًا إلى الإدارة أولًا، وما لا يصعد بالمدة آخرًا بالأقدم
  const rest = inboxOf(away, now);
  const items = rest.items.map(({ late: _late, soon: _soon, ...i }) => ({ ...i, ...meta.get(keyOf(i.kind, i.id)) }))
    .sort((a, b) => String(a.reaches_at || '9').localeCompare(String(b.reaches_at || '9')) || String(a.at || '9').localeCompare(String(b.at || '9')));
  const of = (o) => items.filter((i) => i.owner === o).length;
  const sent = {};
  const near = items.filter((i) => (sent[i.kind] = (sent[i.kind] || 0) + 1) <= max);
  return { ...inboxOf(mine, now), elsewhere: { items: near, total: items.length, counts: Object.fromEntries(LADDER_KINDS.map((k) => [k, rest.counts[k]])), by_owner: { reviewer: of('reviewer'), supervisor: of('supervisor') } } };
}

/** أيام حتى يصل البند الإدارة (يُقرَّب إلى أعلى)، أو null لما لا يصعد بالمدة */
export const daysToAdmin = (reachesAt, now = Date.now()) => (reachesAt ? Math.max(0, Math.ceil((Date.parse(reachesAt) - now) / 864e5)) : null);
