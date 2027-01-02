// ════════════════════════════════════════════════════════════════
// «نظرة المشرف» في بوابة الخبير (قرار المالك 2026-11-30): منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// المشرف العام يرى كل محكّم ومن لديه، وكل طلب معلق بنوعه وصاحبه ومحكّمه وأيام انتظاره، والمتأخر أولًا.
// الخبير العادي يرى الصورة نفسها في نطاقه وحده (يقصّها الخادم قبل أن تصل هنا).
// القسم والمهلة من جدول أعداد الخبير الواحد (expert-counts.js): الحابس ومتأخره، والقراءة بلا تأخر، وللعلم.
import { backlogOf, bucketOf, COUNT_KINDS, countsOf, lateDays } from './expert-counts.js';
import { ITEM_KIND_AR, ROLE_AR, XP_SUP_AR } from './labels.js';
import { ownerOf } from './ownership.js';
import { unitAr } from './count-ar.js';

export const SUPERVISOR_ROLE_AR = ROLE_AR.supervisor;
const DAY = 864e5;

// الأنواع بترتيب عرضها. actions: ما يتاح فيه تصرف مباشر من الشاشة (والخادم يفحص الصلاحية من جديد)
export const OVERVIEW_KINDS = {
  model_gate: { label: ITEM_KIND_AR.model_gate.name, sla: COUNT_KINDS.model_gate.sla, actions: ['approve', 'return', 'reassign'] },
  // النموذج للقراءة محتسب لصاحبه: «علّمه مقروءًا» وحده، ولا يُعتمد ولا يُعاد من هنا (قرار المالك 2026-12-21)
  model: { label: ITEM_KIND_AR.model.name, sla: COUNT_KINDS.model.sla, actions: ['read'] },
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
  // سؤال المشارك من الكتاب: الرد عند خبيره في «أسئلة من الكتاب»، والنظرة تبيّن انتظاره
  book_question: { label: ITEM_KIND_AR.book_question.name, sla: COUNT_KINDS.book_question.sla, actions: [] },
  // قائمة مقيّمي 360 تنتظر الاعتماد: يوما عمل كاعتماد المسار (APPROVAL_SLA_AR)
  f360: { label: ITEM_KIND_AR.f360.name, sla: COUNT_KINDS.f360.sla, actions: ['approve', 'return'] },
};
export const OVERVIEW_ACTION_AR = { approve: 'اعتماد', return: 'إعادة', reassign: 'إعادة إسناد', read: XP_SUP_AR.read };

// «ذكّره» (S3): تذكير واحد لكل مراجع في اليوم من المشرف العام، يُعدّ من سجل التدقيق نفسه (قاعدة contact.js)، فلا جدول ولا ترحيل
export const REMIND_ACTION = 'supervisor.remind';
// سجل التدقيق لا يُعدَّل ولا يُحذف منه: ما لم يُرسل يُلغيه سطر ثانٍ يحمل معرّف سطره (audit-claim.ts)
export const REMIND_FAILED_ACTION = 'supervisor.remind-failed';
export const REMIND_LIMIT = 1;
export const REMIND_WINDOW_MS = 24 * 3600e3;
/** أيُذكَّر الآن؟ آخر تذكير داخل النافذة يمنعه */
export const remindOpen = (at, now = Date.now()) => { const t = Date.parse(at || ''); return Number.isNaN(t) || now - t >= REMIND_WINDOW_MS; };
/** ما يُذكَّر به المراجع: ما يحبس مشاركًا وتجاوز مهلته عنده، لا ما أُحيل إلى الفريق */
export const remindable = (x) => x.bucket === 'blocking' && x.late > 0 && !x.team && !x.unreviewed;

const daysSince = (iso, now) => (iso ? Math.max(0, Math.floor((now - Date.parse(iso)) / DAY)) : null);
const lateWord = (n) => (n === 1 ? 'بيوم' : n === 2 ? 'بيومين' : `بـ${n} ${unitAr(n, 'أيام', 'يومًا')}`);
const waitWord = (n) => (n === 0 ? 'اليوم' : n === 1 ? 'منذ يوم' : n === 2 ? 'منذ يومين' : `منذ ${n} ${unitAr(n, 'أيام', 'يومًا')}`);
/** «تجاوز المهلة بيومين» */
export const overdueAr = (late) => `تجاوز المهلة ${lateWord(late)}`;
export const waitingAr = (days) => (days == null ? '' : waitWord(days));

/**
 * البنود بصورتها المعروضة من بنود معلقة ومشاركين بمحكّميهم.
 * @param {{ items?: { kind: string, id: string, participant_id: string, at?: string | null, sub?: string, review_owner?: string | null, reviewer_id?: string | null, supervisor?: boolean }[],
 *   people?: { id: string, name?: string | null, cohort_id?: string | null, cohort_name?: string | null, org_id?: string | null, org_name?: string | null, org?: string | null, judge_id?: string | null, judge?: string | null, judge_fallback?: boolean }[], supervisor?: boolean, now?: number }} input supervisor: هل للمنصة مشرف عام يغطي البنود (ownership.js)
 */
export function overviewItems({ items = [], people = [], supervisor = true, now = Date.now() } = {}) {
  const byId = new Map(people.map((p) => [p.id, p]));
  const all = [];
  for (const r of items) {
    const def = OVERVIEW_KINDS[r.kind];
    const p = byId.get(r.participant_id);
    if (!def || !p) continue;
    const days = daysSince(r.at, now);
    // المتأخر ما يحبس مشاركًا وحده (lateDays): القراءة والتوجيه والاستشارة تُظهر انتظارها ولا تُوسم متأخرة ولا تتقدم ما يحبس
    const late = lateDays(r.kind, r.at, now);
    all.push({
      kind: r.kind, kind_ar: def.label, id: r.id, participant_id: p.id, participant: p.name || '', sub: r.sub || '',
      // الجهة والدفعة بأسمائهما لسطر «الجهة · الدفعة» (person-scope.js)، وorg ما كان يُعرض قبله
      cohort_id: p.cohort_id || null, cohort_name: p.cohort_name || null, org_id: p.org_id || null, org_name: p.org_name || null, org: p.org || '', judge_id: p.judge_id || null, judge: p.judge || '',
      bucket: bucketOf(r.kind), at: r.at || null, days, waiting_ar: waitingAr(days), late, late_ar: late ? overdueAr(late) : '', actions: def.actions, sla: def.sla ?? null,
      // بلا محكّم (يغطيه المشرف العام)، وما أُحيل إلى مراجعة الفريق صراحة
      unreviewed: !p.judge_id || !!p.judge_fallback, team: r.review_owner === 'team',
      // من عليه الخطوة الآن (ownership.js). مغطى المشرف (judge_fallback) بلا مراجع. وما يحمل reviewer_id
      // (الاستشارة: خبيرها هو لا مستشار الدفعة) يُؤخذ به ولو فارغًا. وsupervisor: false على البند: لا يأخذه المشرف (أعدّه هو)
      owner: ownerOf({ kind: r.kind, at: r.at, reviewer_id: 'reviewer_id' in r ? r.reviewer_id : p.judge_fallback ? null : p.judge_id, review_owner: r.review_owner, supervisor: supervisor && r.supervisor !== false }, now),
    });
  }
  return all;
}

/**
 * النظرة من بنود معروضة (overviewItems) بتصفيتها: يحسبها الخادم، والواجهة تعيدها بلا طلب حين يتغير المرشح أو يخرج بند (overviewRefine).
 * @param {{ all?: any[], people?: any[], cohorts?: { id: string, name?: string | null }[], filters?: { cohort?: string, org?: string, judge?: string, kind?: string }, now?: number }} input
 */
export function overviewView({ all = [], people = [], cohorts = [], filters = {}, now = Date.now() } = {}) {
  const f = filters || {};
  const pass = (x) => (!f.cohort || x.cohort_id === f.cohort) && (!f.org || x.org_id === f.org) && (!f.judge || x.judge_id === f.judge) && (!f.kind || x.kind === f.kind);
  // المتأخر أولًا بأيام تأخره، ثم الأطول انتظارًا
  const shown = all.filter(pass).sort((a, b) => (b.late ? 1 : 0) - (a.late ? 1 : 0) || b.late - a.late || (b.days ?? -1) - (a.days ?? -1));
  // كل محكّم ومن لديه، بعدد ما ينتظر عنده والمتأخر منه (قبل التصفية بالمحكّم: الجدول نفسه أداة التصفية)
  const judges = new Map();
  for (const p of people) {
    if ((f.cohort && p.cohort_id !== f.cohort) || (f.org && p.org_id !== f.org)) continue;
    const k = p.judge_id || '';
    const j = judges.get(k) || judges.set(k, { id: p.judge_id || null, name: p.judge || '', participants: 0, pending: 0, late: 0, reading: 0, oldest_days: null, remind: 0 }).get(k);
    j.participants += 1;
    if (p.judge_fallback) j.supervised = (j.supervised || 0) + 1;
  }
  const inScope = all.filter((x) => !((f.cohort && x.cohort_id !== f.cohort) || (f.org && x.org_id !== f.org) || (f.kind && x.kind !== f.kind)));
  // «ينتظر» عند المحكّم ما يحبس مشاركًا وحده والمتأخر منه، بالعدّ نفسه في طابور الخبراء بلوحة الإدارة (backlogOf)، فلا يختلف رقم بين الشاشتين
  for (const b of backlogOf(inScope, people, now, { unassigned: true })) {
    const j = judges.get(b.id || '');
    if (j) { j.pending = b.open; j.late = b.overdue; j.oldest_days = b.oldest_days; }
  }
  for (const x of inScope) {
    const j = judges.get(x.judge_id || '');
    if (j && x.bucket === 'reading') j.reading += 1;
    if (j && remindable(x)) j.remind += 1;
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

/** النظرة كاملة: بنودها ثم عرضها بالتصفية @param {{ items?: any[], people?: any[], cohorts?: any[], filters?: any, supervisor?: boolean, now?: number }} input */
export function overviewOf({ items = [], people = [], cohorts = [], filters = {}, supervisor = true, now = Date.now() } = {}) {
  return overviewView({ all: overviewItems({ items, people, supervisor, now }), people, cohorts, filters, now });
}

/** صفوف المشاركين للواجهة: معرّفات الدفعة والجهة والمحكّم وحدها، بلا أسماء المشاركين */
export const slimPeople = (people = []) => people.map((p) => ({ id: p.id, cohort_id: p.cohort_id || null, org_id: p.org_id || null, judge_id: p.judge_id || null, ...(p.judge_fallback ? { judge_fallback: true } : {}) }));

/** تصفية رد xp.overview عند العميل بلا طلب: d الرد كاملًا، وgone مفاتيح ما خرج بقرار (`kind:id`) */
export function overviewRefine(d, filters = {}, gone = null, now = Date.now()) {
  const o = d?.options || {};
  const name = (list) => new Map((list || []).map((x) => [x.id, x.name || '']));
  const judge = name(o.judges), org = name(o.orgs);
  const people = (d?.people || []).map((p) => ({ ...p, judge: judge.get(p.judge_id) || '', org: org.get(p.org_id) || '' }));
  const all = (d?.items || []).filter((x) => !gone?.has?.(`${x.kind}:${x.id}`));
  const v = overviewView({ all, people, cohorts: o.cohorts || [], filters, now });
  const sent = new Map((d?.judges || []).filter((j) => j.id).map((j) => [j.id, j.reminded_at || null]));
  return { ...v, options: o, judges: v.judges.map((j) => ({ ...j, reminded_at: sent.get(j.id) || null })) };
}
