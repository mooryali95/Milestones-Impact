// ════════════════════════════════════════════════════════════════
// رئيسية الإدارة: منطق خالص بلا واجهة (Overview.jsx وHomeStage.jsx)
// ════════════════════════════════════════════════════════════════
// كل عدد هنا من رد admin.inbox أو admin.scorecard كما وصل: جمع لما أعاده الخادم، لا حكم ثانٍ ولا رقم مشتق.
import { useEffect, useState } from 'react';
import { L } from './leaders.js';
import { ageAr, approvalIdsOf } from '../../supabase/functions/leaders-api/inbox.js';
import { BULK_APPROVE_MAX } from '../../supabase/functions/leaders-api/approval.js';

// سطور الأنواع وصيغ العدد والتأخر واحدة للرئيسية وللملخص اليومي (inbox.js)
export { firstOf, kindLateAr, kindRows, lateAr, moreKindsAr, waitingAr } from '../../supabase/functions/leaders-api/inbox.js';
/** ما بعد عدد المتأخر في سطر النوع: صاحب البند الواحد وعمره، أو عمر أقدمها */
export function kindSub(r) {
  if (r.one) return [r.one.title, ageAr(r.days)].filter(Boolean).join('، ');
  return r.days == null ? '' : r.days === 0 ? 'وصلت اليوم' : `أقدمها ${ageAr(r.days)}`;
}

// أكبر عدد رآه المدير في هذه الجلسة: منه يُحسب ما اكتسى ذهبًا من الماسة. على مستوى الوحدة فلا يضيع بالتنقل، ويمحوه تبديل الجلسة (App.jsx)
let peak = 0;
export const seenPeak = (n) => { peak = Math.max(peak, n || 0); return peak; };
export const resetPeak = () => { peak = 0; };
/** نصيب ما أُنجز من أكبر عدد رآه (0 إلى 1)، والفارغ كله ذهب */
export const doneShare = (n, top) => (!n ? 1 : top > 0 ? Math.max(0, Math.min(1, 1 - n / top)) : 0);

// ── الاعتماد الجماعي: معاينة العدّ وحده (dry_run لا يكتب شيئًا) لمن يكتب، وتعذّرها يُبقي الفعل بلا عدد ──
export function useReadyApprovals(d, canWrite) {
  const ids = canWrite !== false && d?.success ? approvalIdsOf(d.items, BULK_APPROVE_MAX) : [];
  const key = ids.join(',');
  const [ready, setReady] = useState(null);
  useEffect(() => {
    setReady(null);
    if (!key) return undefined;
    let live = true;
    L('admin.approve-bulk', { participant_ids: key.split(','), dry_run: true }).then((r) => { if (live && r?.success && Array.isArray(r.ready)) setReady({ ready: r.ready.length, held: r.held?.length || 0 }); }, () => null);
    return () => { live = false; };
  }, [key]);
  return [ids, ready];
}
/** لا جاهز في المعاينة: لا فعل، فالسطر نفسه يفتح المراجعة. لا وعد باعتماد لا يقع */
export function bulkLabelAr(ready, ids) {
  if (!ids.length || (ready && !ready.ready)) return '';
  if (!ready) return 'اعتمد الجاهزين معًا';
  return ready.ready === 1 ? 'اعتمد الجاهز' : ready.ready === 2 ? 'اعتمد جاهزَين معًا' : `اعتمد ${ready.ready} ${ready.ready <= 10 ? 'جاهزين' : 'جاهزًا'} معًا`;
}

// ── تقدم الدفعات: من تجاوز القبول من أعضاء الدفعة، من مراحل الخط نفسها (scorecard.js)، بلا الموقوفين ──
const PAST = ['placed', 'enrolled', 'completed'];
const sum = (stages, keys) => keys.reduce((s, k) => s + (stages?.[k] || 0), 0);
export function cohortLine(r) {
  const of = sum(r.stages, Object.keys(r.stages || {}).filter((k) => k !== 'out'));
  return { id: r.cohort_id, name: r.name, org: r.org || '', n: sum(r.stages, PAST), of };
}

/** فعل كل نوع: ما يُفعل به حين يُفتح. وما ليس له فعل خاص «راجع» */
const VERB = { approval: 'اقبل', payment_held: 'قرّر', sponsor: 'قرّر', coaching_confirm: 'أكّد', coaching_group_confirm: 'أكّد', rater_confirm: 'أكّد' };
export const verbAr = (kind, canWrite) => (canWrite === false ? 'اعرض' : VERB[kind] || 'راجع');

/** «اليوم»: ما له ساعة اليوم من جلسات admin.today، ومعها أقرب مهلة رد على طلب تواصل إن حلّت اليوم. بترتيب الوقت */
export function todayRows(t, next, { day, timeAr, leftAr, now = Date.now() }) {
  const same = (at) => day(new Date(at)) === day(new Date(now));
  const rows = (t?.success && Array.isArray(t.sessions_today) ? t.sessions_today : []).map((s) => ({
    at: Date.parse(s.at), key: `${s.at}:${s.group_id || s.cohort_id || ''}:${s.title || 'c'}`,
    text: s.coaching ? few(s.coaching, 'جلسة توجيه فردية', 'جلستا توجيه فرديتان', 'جلسات توجيه فردية', 'جلسة توجيه فردية') : s.title || 'جلسة',
    sub: s.cohort || '', href: s.coaching || !s.cohort_id ? '#/leaders/activities' : `#/leaders/programs/${s.cohort_id}`,
  }));
  if (next && same(next.at) && next.at > now) rows.push({ at: next.at, key: 'reply', text: next.name ? `مهلة الرد على ${next.name}` : 'مهلة الرد على طلب تواصل', sub: leftAr(next.at, now), href: '#/contacts' });
  return rows.sort((a, b) => a.at - b.at).map((r) => ({ ...r, time: timeAr(new Date(r.at)) }));
}

const few = (n, one, two, some, many) => (n === 1 ? one : n === 2 ? two : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? some : many}`);
export const stuckAr = (n) => few(n, 'مشارك واحد توقف', 'مشاركان توقفا', 'مشاركين توقفوا', 'مشاركًا توقفوا');
export const contactsAr = (n) => few(n, 'طلب تواصل ينتظر الرد', 'طلبا تواصل ينتظران الرد', 'طلبات تواصل تنتظر الرد', 'طلب تواصل ينتظر الرد');
// تأخر الرد يغلب العدد: ما وُعد المرسل برده خلال 4 ساعات عمل ولم يُرد عليه
export const lateRepliesAr = (n) => few(n, 'طلب تواصل تأخر الرد عليه', 'طلبا تواصل تأخر الرد عليهما', 'طلبات تواصل تأخر الرد عليها', 'طلب تواصل تأخر الرد عليها');
