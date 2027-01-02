// ════════════════════════════════════════════════════════════════
// رئيسية الإدارة: منطق خالص بلا واجهة (Overview.jsx وHomeStage.jsx)
// ════════════════════════════════════════════════════════════════
// كل عدد هنا من رد admin.inbox أو admin.scorecard كما وصل: جمع لما أعاده الخادم، لا حكم ثانٍ ولا رقم مشتق.
import { useEffect, useState } from 'react';
import { L } from './leaders.js';
import { ageAr, approvalIdsOf, lateAr, waitingAr } from '../../supabase/functions/leaders-api/inbox.js';
import { BULK_APPROVE_MAX } from '../../supabase/functions/leaders-api/approval.js';
import { countAr, unitAr } from '../../supabase/functions/leaders-api/count-ar.js';

// سطور الأنواع وصيغ العدد والتأخر واحدة للرئيسية وللملخص اليومي (inbox.js)
export { firstOf, kindLateAr, kindRows, lateAr, moreKindsAr, waitingAr } from '../../supabase/functions/leaders-api/inbox.js';
/** ما بعد عدد المتأخر في سطر النوع: صاحب البند الواحد وعمره، أو عمر أقدمها */
export function kindSub(r) {
  if (r.one) return [r.one.title, ageAr(r.days)].filter(Boolean).join('، ');
  return r.days == null ? '' : r.days === 0 ? 'وصلت اليوم' : `أقدمها ${ageAr(r.days)}`;
}

/** جملة المشهد: كم ينتظر، وما لم يُقرأ كله لا يُقال فيه «لا شيء» قاطعًا. للرئيسية و«القائمة الكاملة» */
export const headAr = (n, plus = '') => (n > 0 ? waitingAr(n, plus) : plus ? 'لا شيء فيما قرأناه' : 'لا شيء ينتظرك');
/** ما تحت الجملة: كم تأخر، وعمر أقدمها. جزآن لأن المتأخر يُلوَّن وقد يكون رابطًا */
export function headSub(n, late, first, plus = '') {
  if (!n) return { rest: plus ? 'بعض الأنواع لم يُقرأ، فقد يكون فيها ما ينتظر.' : 'كل القرارات محسومة.' };
  const age = first?.days == null ? '' : ageAr(first.days);
  if (late > 0) return { late: lateAr(late, plus ? 0 : n), rest: age && `، ${n === 1 ? '' : 'وأقدمها '}${age}` };
  return { rest: age && `${n === 1 ? 'وصل' : 'أقدمها'} ${age}` };
}

/** قسم من القائمة خلا (عدده فتحها، ثم حُسم ما فيه): الجملة باسمه وحده، ثم ما بقي في غيره. rest وlate ما في القائمة كلها،
 *  وplus: من القسم ما لم يُقرأ، وplusAll: من القائمة كلها. فلا يُقال «كل القرارات محسومة» وفي غيره ما ينتظر أو ما لم يُقرأ */
export function sectionDone(name, rest, late, { plus = '', plusAll = '' } = {}) {
  const say = plus ? `لا شيء فيما قرأناه من «${name}»` : `لا شيء ينتظر في «${name}»`;
  if (!rest) return { say, rest: plusAll ? 'بعض الأنواع لم يُقرأ، فقد يكون فيها ما ينتظر.' : 'كل القرارات محسومة.' };
  return { say, rest: `في الأقسام الأخرى ${waitingAr(rest, plusAll)}${late > 0 ? '، ' : ''}`, late: late > 0 ? lateAr(late, plusAll ? 0 : rest) : '' };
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
  return ready.ready === 1 ? 'اعتمد الجاهز' : ready.ready === 2 ? 'اعتمد جاهزَين معًا' : `اعتمد ${ready.ready} ${unitAr(ready.ready, 'جاهزين', 'جاهزًا')} معًا`;
}

// ── تقدم الدفعات: من تجاوز القبول من أعضاء الدفعة، من مراحل الخط نفسها (scorecard.js)، بلا الموقوفين ──
const PAST = ['placed', 'enrolled', 'completed'];
const sum = (stages, keys) => keys.reduce((s, k) => s + (stages?.[k] || 0), 0);
export function cohortLine(r) {
  const of = sum(r.stages, Object.keys(r.stages || {}).filter((k) => k !== 'out'));
  return { id: r.cohort_id, name: r.name, org: r.org || '', n: sum(r.stages, PAST), of };
}

/** فعل كل نوع: ما يُفعل به حين يُفتح. وما ليس له فعل خاص «راجع» */
const VERB = { attendance_check: 'سجّل', approval: 'اعتمد', payment_held: 'قرّر', sponsor: 'قرّر', capstone_appeal: 'قرّر', capstone_second: 'قرّر', coaching_confirm: 'أكّد', coaching_group_confirm: 'أكّد', rater_confirm: 'أكّد' };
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

const few = countAr;
export const stuckAr = (n) => few(n, 'مشارك واحد توقف', 'مشاركان توقفا', 'مشاركين توقفوا', 'مشاركًا توقفوا');
/** طلبات التواصل في سطر واحد: ما ينتظر الرد في وقته وما تأخر الرد عليه (4 ساعات عمل). n كلها، وlate ما تأخر منها */
export function contactsAr(n, late = 0) {
  if (!late) return few(n, 'طلب تواصل ينتظر الرد', 'طلبا تواصل ينتظران الرد', 'طلبات تواصل تنتظر الرد', 'طلب تواصل ينتظر الرد');
  if (late >= n) return few(n, 'طلب تواصل تأخر الرد عليه', 'طلبا تواصل تأخر الرد عليهما', 'طلبات تواصل تأخر الرد عليها', 'طلب تواصل تأخر الرد عليها');
  return `${few(n, '', 'طلبا تواصل', 'طلبات تواصل', 'طلب تواصل')}، ${late === 1 ? 'واحد تأخر' : late === 2 ? 'اثنان تأخرا' : `${late} تأخرت`}`;
}
/** السطر نفسه تحت عنوان «طلبات التواصل»: [الجملة، وما تأخر منها] */
export function repliesAr(n, late = 0) {
  if (!late) return [few(n, 'طلب واحد ينتظر الرد', 'طلبان ينتظران الرد', 'طلبات تنتظر الرد', 'طلبًا ينتظر الرد'), ''];
  const head = few(n, 'طلب واحد', 'طلبان', 'طلبات', 'طلبًا');
  return [head, late >= n ? (n === 1 ? 'تأخر الرد عليه' : n === 2 ? 'تأخر الرد عليهما' : 'تأخر الرد عليها كلها') : late === 1 ? 'واحد تأخر الرد عليه' : late === 2 ? 'اثنان تأخر الرد عليهما' : `${late} تأخر الرد عليها`];
}
/** صفحة الطلبات مصفّاة: المتأخر أولًا إن وُجد، وإلا ما ينتظر الرد في وقته فلا يبقى مرشح سابق */
// العدد كل ما لم يُرد عليه، متأخرًا كان أو لا، فيفتح الرابط المفتوح كله
export const contactsHref = () => '#/contacts?status=open&late=0';
export const contactsAct = (n, late, canWrite) => (canWrite === false ? 'اعرضها' : late > 0 ? 'رد الآن' : n === 1 ? 'رد عليه' : n === 2 ? 'رد عليهما' : 'رد عليها');
