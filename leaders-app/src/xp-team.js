// فرق الخبراء للدفعة في بوابة الخبير (المرحلة 1، قرار المالك 2026-12-05): منطق خالص بلا واجهة.
// الخادم هو المرجع (my_role وcan_decide لكل مبادرة، وto_read في xp.reviews)، والواجهة تُخفي أزرار القرار وتشرح فقط.
// النص من labels.js وحده. المشارك والراعي لا يرون هذا: يرون «المستشار» دائمًا (DOER_AR.deputy).
import { NOT_DECIDER_AR, TEAM_ROLE_AR } from '../../supabase/functions/leaders-api/labels.js';

/** هل يقرّر الخبير في هذه المبادرة؟ الرد الأقدم بلا الحقل يبقى على سلوكه (يقرّر)، والخادم يرفض على كل حال */
export const rowDecides = (row) => !row || row.can_decide !== false;

/** شارة الدور في القائمة: القائد بلا شارة (هو الأصل)، والنائب المعتمد «نائب»، وغير المعتمد بانتظار الإدارة، وعضو الاطلاع */
export function roleBadgeAr(row) {
  const r = row?.my_role;
  if (!r || r === 'lead') return '';
  if (r === 'deputy_approved') return TEAM_ROLE_AR.deputy;
  if (r === 'deputy') return `${TEAM_ROLE_AR.deputy} · بانتظار الاعتماد`;
  return TEAM_ROLE_AR.reviewer;
}

/** سبب منع القرار: من الخادم إن أرسله (reason)، وإلا من الدور */
export function notDeciderReason(d) {
  if (!d || d.can_decide !== false) return '';
  if (d.reason) return d.reason;
  return d.my_role === 'deputy' ? NOT_DECIDER_AR.deputy : NOT_DECIDER_AR.reviewer;
}

/** قسم «مبادرات فريقي» في «راجع»: بانتظار قراري (العدّ القائم) وللاطلاع (to_read). null الأقدم أو المتعذّر لا يُعرض */
export function teamCounts(d) {
  if (!d?.success || d.to_read == null) return null;
  const toRead = Number(d.to_read) || 0;
  if (!toRead) return null;
  return { toRead, line: `للاطلاع ${toRead === 1 ? 'مبادرة واحدة' : toRead === 2 ? 'مبادرتان' : toRead <= 10 ? `${toRead} مبادرات` : `${toRead} مبادرة`} في فريق دفعتك، والقرار فيها لغيرك` };
}

/** يُعرض قسم «راجع» لعضو الفريق ولو لم يكن مستشارًا لأحد، حين يكون له ما يطّلع عليه */
export const showReviews = (d) => !!d?.success && (!!d.advisor || !!teamCounts(d));
