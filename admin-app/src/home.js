// ════════════════════════════════════════════════════════════════
// رئيسية الإدارة: منطق خالص بلا واجهة (Overview.jsx وHomeStage.jsx)
// ════════════════════════════════════════════════════════════════
// كل عدد هنا من رد admin.inbox أو admin.scorecard كما وصل: جمع لما أعاده الخادم، لا حكم ثانٍ ولا رقم مشتق.
import { useEffect, useState } from 'react';
import { L } from './leaders.js';
import { ageAr, approvalIdsOf, INBOX_KINDS } from '../../supabase/functions/leaders-api/inbox.js';
import { BULK_APPROVE_MAX } from '../../supabase/functions/leaders-api/approval.js';
import { QUEUE_KIND_AR } from '../../supabase/functions/leaders-api/labels.js';

const oldest = (items) => items.reduce((best, i) => (!best || (i.days ?? -1) > (best.days ?? -1) ? i : best), null);
/** ما يُبدأ به: أقدم المتأخر، وإن لم يتأخر شيء فأقدم ما ينتظر. بند بلا مهلة (نموذج للقراءة) لا يسبق قرارًا تأخر */
export function firstOf(items) {
  const late = (items || []).filter((i) => i.late);
  return oldest(late.length ? late : items || []);
}

/**
 * سطر لكل نوع ينتظر، الأكثر أولًا. plus: نوع بلغ حد قراءته، فعدده «على الأقل»
 * @param {any} d رد admin.inbox
 */
export function kindRows(d) {
  if (!d?.success) return [];
  const items = d.items || [];
  return Object.keys(INBOX_KINDS).map((kind) => {
    const mine = items.filter((i) => i.kind === kind);
    const late = mine.filter((i) => i.late);
    return { kind, label: QUEUE_KIND_AR[kind] || INBOX_KINDS[kind].label, n: d.counts?.[kind] ?? mine.length, plus: (d.capped || []).includes(kind),
      late: late.length, days: firstOf(mine)?.days ?? null, one: mine.length === 1 ? mine[0] : null };
  }).filter((r) => r.n > 0).sort((a, b) => b.n - a.n);
}
/** ما بعد عدد المتأخر في سطر النوع: صاحب البند الواحد وعمره، أو عمر أقدمها */
export function kindSub(r) {
  if (r.one) return [r.one.title, ageAr(r.days)].filter(Boolean).join('، ');
  return r.days == null ? '' : r.days === 0 ? 'وصلت اليوم' : `أقدمها ${ageAr(r.days)}`;
}
export const kindLateAr = (r) => (r.n === 1 ? 'متأخر' : r.late === r.n ? 'كلها متأخرة' : `${r.late} متأخرة`);

/** الاسم بعد الرقم الكبير: قرار واحد ينتظرك، قراران ينتظرانك، 5 قرارات تنتظرك، 30 قرارًا ينتظرك */
export function waitingAr(n, plus = '') {
  if (!plus && n === 1) return 'قرار واحد ينتظرك';
  if (!plus && n === 2) return 'قراران ينتظرانك';
  const r = n % 100;
  return `${n}${plus} ${r >= 3 && r <= 10 ? 'قرارات تنتظرك' : r >= 11 ? 'قرارًا ينتظرك' : 'قرار ينتظرك'}`;
}
export const lateAr = (late, n) => (n === 1 ? 'تأخر عن مهلته' : late === n ? 'كلها تأخرت' : late === 1 ? 'واحد منها تأخر' : late === 2 ? 'اثنان منها تأخرا' : `${late} منها تأخرت`);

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

const few = (n, one, two, some, many) => (n === 1 ? one : n === 2 ? two : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? some : many}`);
export const stuckAr = (n) => few(n, 'مشارك واحد توقف', 'مشاركان توقفا', 'مشاركين توقفوا', 'مشاركًا توقفوا');
export const contactsAr = (n) => few(n, 'طلب تواصل جديد من الموقع', 'طلبا تواصل من الموقع', 'طلبات تواصل من الموقع', 'طلب تواصل من الموقع');
