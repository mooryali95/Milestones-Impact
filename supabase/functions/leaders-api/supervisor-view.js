// ════════════════════════════════════════════════════════════════
// «نظرة المشرف» في بوابة الخبير (قرار المالك 2026-11-30): منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// المشرف العام يرى كل محكّم ومن لديه، وكل طلب معلق بنوعه وصاحبه ومحكّمه وأيام انتظاره، والمتأخر أولًا.
// الخبير العادي يرى الصورة نفسها في نطاقه وحده (يقصّها الخادم قبل أن تصل هنا).
// القسم والمهلة من جدول أعداد الخبير الواحد (expert-counts.js): الحابس ومتأخره، والقراءة بلا تأخر، وللعلم.
import { backlogOf, bucketOf, COUNT_KINDS, countsOf, itemLate } from './expert-counts.js';
import { ITEM_KIND_AR, ROLE_AR } from './labels.js';
import { ownerOf } from './ownership.js';

export const SUPERVISOR_ROLE_AR = ROLE_AR.supervisor;
const DAY = 864e5;

// الأنواع بترتيب عرضها. actions: ما يتاح فيه تصرف مباشر من الشاشة (والخادم يفحص الصلاحية من جديد)
export const OVERVIEW_KINDS = {
  model_gate: { label: ITEM_KIND_AR.model_gate.name, sla: COUNT_KINDS.model_gate.sla, actions: ['approve', 'return', 'reassign'] },
  model: { label: ITEM_KIND_AR.model.name, sla: COUNT_KINDS.model.sla, actions: ['approve', 'return'] },
  // قبول الوثيقة بالمعيار يحتاج درجات كل بعد، فيبقى في شاشتها. الإعادة بملاحظة مباشرة
  capstone: { label: ITEM_KIND_AR.capstone.name, sla: COUNT_KINDS.capstone.sla, actions: ['return'] },
  // التقييم الختامي المرفوع (المرحلة 2، الفرق الثاني): القرار والتوقيع في ملف المشارك، بلا مهلة كطابور الخبير
  final: { label: ITEM_KIND_AR.final.name, sla: COUNT_KINDS.final.sla, actions: [] },
  // تحديث وثيقة معتمدة أُرسل للقرار («اقترح تحديثًا»، المرحلة أ من طلبات إعادة الفتح): القرار في شاشته بالإبقاء أو القبول
  core_update: { label: ITEM_KIND_AR.core_update.name, sla: COUNT_KINDS.core_update.sla, actions: [] },
  // طلب تعديل بطاقة معتمدة (طلبات إعادة الفتح، المرحلة ب): القرار في ملف المشارك بالفتح أو الإبقاء، بمهلة بطاقة المبادرة
  card_reopen: { label: ITEM_KIND_AR.card_reopen.name, sla: COUNT_KINDS.card_reopen.sla, actions: [] },
  // عرض الاستشارة على الخبير مهلته ساعات (OFFER_HOURS)، فاليومان حد ما بعد انقضاء العروض المتتالية
  consultation: { label: ITEM_KIND_AR.consultation.name, sla: COUNT_KINDS.consultation.sla, actions: ['reassign'] },
  // توجيه الزملاء: الإجابة والتأكيد في قسمه، والنظرة تبيّن انتظاره
  guidance: { label: ITEM_KIND_AR.guidance.name, sla: COUNT_KINDS.guidance.sla, actions: [] },
  // قائمة مقيّمي 360 تنتظر الاعتماد: يوما عمل كاعتماد المسار (APPROVAL_SLA_AR)
  f360: { label: ITEM_KIND_AR.f360.name, sla: COUNT_KINDS.f360.sla, actions: ['approve', 'return'] },
};
export const OVERVIEW_ACTION_AR = { approve: 'اعتماد', return: 'إعادة', reassign: 'إعادة إسناد' };

const daysSince = (iso, now) => (iso ? Math.max(0, Math.floor((now - Date.parse(iso)) / DAY)) : null);
const lateWord = (n) => (n === 1 ? 'بيوم' : n === 2 ? 'بيومين' : n <= 10 ? `بـ${n} أيام` : `بـ${n} يومًا`);
const waitWord = (n) => (n === 0 ? 'اليوم' : n === 1 ? 'منذ يوم' : n === 2 ? 'منذ يومين' : n <= 10 ? `منذ ${n} أيام` : `منذ ${n} يومًا`);
/** «تجاوز المهلة بيومين» */
export const overdueAr = (late) => `تجاوز المهلة ${lateWord(late)}`;
export const waitingAr = (days) => (days == null ? '' : waitWord(days));

/**
 * يبني النظرة من بنود معلقة ومشاركين بمحكّميهم.
 * @param {{ items?: { kind: string, id: string, participant_id: string, at?: string | null, sub?: string, review_owner?: string | null, reviewer_id?: string | null }[],
 *   people?: { id: string, name?: string | null, cohort_id?: string | null, org_id?: string | null, org?: string | null, judge_id?: string | null, judge?: string | null }[],
 *   cohorts?: { id: string, name?: string | null }[], filters?: { cohort?: string, org?: string, judge?: string, kind?: string }, now?: number }} input
 */
export function overviewOf({ items = [], people = [], cohorts = [], filters = {}, now = Date.now() } = {}) {
  const byId = new Map(people.map((p) => [p.id, p]));
  const all = [];
  for (const r of items) {
    const def = OVERVIEW_KINDS[r.kind];
    const p = byId.get(r.participant_id);
    if (!def || !p) continue;
    const days = daysSince(r.at, now);
    // النموذج للقراءة لا يتأخر أبدًا (itemLate)، والتوجيه والاستشارة يُظهران انتظارهما على البند ولا يدخلان عدد التأخر
    const late = itemLate(r.kind, r.at, now);
    all.push({
      kind: r.kind, kind_ar: def.label, id: r.id, participant_id: p.id, participant: p.name || '', sub: r.sub || '',
      cohort_id: p.cohort_id || null, org_id: p.org_id || null, org: p.org || '', judge_id: p.judge_id || null, judge: p.judge || '',
      bucket: bucketOf(r.kind), at: r.at || null, days, waiting_ar: waitingAr(days), late, late_ar: late ? overdueAr(late) : '', actions: def.actions,
      // من عليه الخطوة الآن (ownership.js). مغطى المشرف (judge_fallback) بلا مراجع. وما يحمل reviewer_id
      // (الاستشارة: خبيرها هو لا مستشار الدفعة) يُؤخذ به ولو فارغًا. لا يصفّي شيئًا بعد
      owner: ownerOf({ kind: r.kind, at: r.at, reviewer_id: 'reviewer_id' in r ? r.reviewer_id : p.judge_fallback ? null : p.judge_id, review_owner: r.review_owner }, now),
    });
  }
  const f = filters || {};
  const pass = (x) => (!f.cohort || x.cohort_id === f.cohort) && (!f.org || x.org_id === f.org) && (!f.judge || x.judge_id === f.judge) && (!f.kind || x.kind === f.kind);
  // المتأخر أولًا بأيام تأخره، ثم الأطول انتظارًا
  const shown = all.filter(pass).sort((a, b) => (b.late ? 1 : 0) - (a.late ? 1 : 0) || b.late - a.late || (b.days ?? -1) - (a.days ?? -1));
  // كل محكّم ومن لديه، بعدد ما ينتظر عنده والمتأخر منه (قبل التصفية بالمحكّم: الجدول نفسه أداة التصفية)
  const judges = new Map();
  for (const p of people) {
    if ((f.cohort && p.cohort_id !== f.cohort) || (f.org && p.org_id !== f.org)) continue;
    const k = p.judge_id || '';
    const j = judges.get(k) || judges.set(k, { id: p.judge_id || null, name: p.judge || '', participants: 0, pending: 0, late: 0, reading: 0 }).get(k);
    j.participants += 1;
    if (p.judge_fallback) j.supervised = (j.supervised || 0) + 1;
  }
  const inScope = all.filter((x) => !((f.cohort && x.cohort_id !== f.cohort) || (f.org && x.org_id !== f.org) || (f.kind && x.kind !== f.kind)));
  // «ينتظر» عند المحكّم ما يحبس مشاركًا وحده والمتأخر منه، بالعدّ نفسه في طابور الخبراء بلوحة الإدارة (backlogOf)، فلا يختلف رقم بين الشاشتين
  for (const b of backlogOf(inScope, people, now, { unassigned: true })) {
    const j = judges.get(b.id || '');
    if (j) { j.pending = b.open; j.late = b.overdue; }
  }
  for (const x of inScope) {
    const j = judges.get(x.judge_id || '');
    if (j && x.bucket === 'reading') j.reading += 1;
  }
  const uniq = (arr) => [...new Map(arr.filter((x) => x.id).map((x) => [x.id, x])).values()].sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
  const cohortName = new Map(cohorts.map((c) => [c.id, c.name || '']));
  return {
    items: shown,
    judges: [...judges.values()].sort((a, b) => b.late - a.late || b.pending - a.pending || String(a.name).localeCompare(String(b.name), 'ar')),
    total: shown.length,
    // الأقسام الثلاثة من المصدر الواحد (countsOf)، فيتفق عدد الحابس هنا ورأس لوحة الخبير للنطاق نفسه.
    // late: الحابس المتأخر وحده (النموذج للقراءة لا يُعدّ متأخرًا أبدًا)
    ...countsOf(shown, { now, supervised: f.kind ? 0 : people.filter((p) => p.judge_fallback && pass({ cohort_id: p.cohort_id, org_id: p.org_id, judge_id: p.judge_id, kind: '' })).length }),
    late: shown.filter((x) => x.bucket === 'blocking' && x.late).length,
    by_kind: Object.fromEntries(Object.keys(OVERVIEW_KINDS).map((k) => [k, all.filter((x) => x.kind === k).length])),
    options: {
      cohorts: uniq(people.map((p) => ({ id: p.cohort_id, name: cohortName.get(p.cohort_id) || '' }))),
      orgs: uniq(people.map((p) => ({ id: p.org_id, name: p.org || '' }))),
      judges: uniq(people.map((p) => ({ id: p.judge_id, name: p.judge || '' }))),
      kinds: Object.entries(OVERVIEW_KINDS).map(([id, d]) => ({ id, name: d.label })),
    },
  };
}
