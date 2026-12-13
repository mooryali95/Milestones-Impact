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
  // بانتظار الاعتماد حين يقرّر قائد الدفعة وحده؛ وإلا فالاعتماد لا يمنحه القرار هنا (deputy_waits من الخادم)
  // بلا إشارة من الخادم لا يُدّعى انتظار: «نائب» وحده
  if (r === 'deputy') return row.deputy_waits === true ? `${TEAM_ROLE_AR.deputy} · بانتظار الاعتماد` : row.deputy_waits === false ? `${TEAM_ROLE_AR.deputy} · للاطلاع` : TEAM_ROLE_AR.deputy;
  return TEAM_ROLE_AR.reviewer;
}

/** سبب منع القرار: من الخادم إن أرسله (reason)، وإلا من الدور */
export function notDeciderReason(d) {
  if (!d || d.can_decide !== false) return '';
  if (d.reason) return d.reason;
  return d.my_role === 'deputy' ? NOT_DECIDER_AR.deputy : NOT_DECIDER_AR.reviewer;
}

const initAr = (n) => (n === 1 ? 'مبادرة واحدة' : n === 2 ? 'مبادرتان' : n <= 10 ? `${n} مبادرات` : `${n} مبادرة`);
/** قسم «مبادرات فريقي» في «راجع»: للاطلاع (to_read) وبقرارك نائبًا (to_decide، عدد منفصل عن طابور المستشار).
 *  null للرد الأقدم أو المتعذّر أو حين لا شيء */
export function teamCounts(d) {
  if (!d?.success || (d.to_read == null && d.to_decide == null)) return null;
  const toRead = Number(d.to_read) || 0;
  const toDecide = Number(d.to_decide) || 0;
  if (!toRead && !toDecide) return null;
  const parts = [];
  if (toDecide) parts.push(`بقرارك نائبًا ${initAr(toDecide)}`);
  if (toRead) parts.push(`للاطلاع ${initAr(toRead)} في فريق دفعتك، والقرار فيها لغيرك`);
  return { toRead, toDecide, line: parts.join(' · ') };
}

/** يُعرض قسم «راجع» لعضو الفريق ولو لم يكن مستشارًا لأحد، حين يكون له ما يطّلع عليه أو يقرّره نائبًا */
export const showReviews = (d) => !!d?.success && (!!d.advisor || !!teamCounts(d) || !!d.team_error || (d.team_finals || []).length > 0 || Number(d.core_updates_counted) > 0 || Number(d.card_reopens_counted) > 0);

/** سطر «يُعرض أول N من M» حين تقصر القائمة عن العدد (سقف الخادم) */
export function teamCapNote(d) {
  const shown = (d?.team_items || []).length;
  const total = (Number(d?.to_read) || 0) + (Number(d?.to_decide) || 0);
  return shown && shown < total ? `يُعرض أول ${shown} من ${total}، الأقدم تسليمًا أولًا` : '';
}

/** هل للخبير ما يقرّره جماعيًا؟ مستشار، أو نائب معتمد له ما يقرّره. عضو الاطلاع وحده لا */
export const hasBulk = (d) => !!d?.advisor || (Number(d?.to_decide) || 0) > 0;
