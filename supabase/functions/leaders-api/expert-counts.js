// ════════════════════════════════════════════════════════════════
// أعداد الخبير: المصدر الواحد لما يُعدّ وفي أي قسم ومتى يتأخر (تصور بريد الخبير وأرقامه، المرحلة 1، 2026-12-13)
// ════════════════════════════════════════════════════════════════
// منطق خالص بلا قاعدة، يقرؤه الخادم والواجهة معًا. ثلاثة أقسام لا يختلط بعضها ببعض:
//   blocking  ما يحبس مشاركًا وينتظر قرارًا، ومنه المتأخر بمهلة نوعه (blocking_late) وعدد المحبوسين (blocking_people)
//   reading   النماذج للقراءة: احتُسبت لأصحابها عند التسليم، فلا مهلة ولا تأخر ولا تدخل «ينتظر قرارًا» أبدًا
//   fyi       للعلم: التوجيه والاستشارات المعروضة ومن تحت الإشراف
// جدول المهل هنا وحده: نظرة المشرف (OVERVIEW_KINDS) وطابور الخبير (QUEUE_SLA) يأخذان منه، وهو يأخذ مهلتي البطاقة والوثيقة
// من صندوق الإدارة (INBOX_KINDS) فلا تختلف مهلتان للبند نفسه.
import { INBOX_KINDS } from './inbox.js';

const DAY = 864e5;

/** «هل يُعدّ هذا المشارك؟»: لا حساب العرض ولا حساب الاختبار (counting.ts يعيد تصديرها، فالقاعدة واحدة) */
export const isCounted = (p) => !p?.is_demo && !p?.is_test;

export const BUCKETS = Object.freeze(['blocking', 'reading', 'fyi']);

// النوع: قسمه ومهلته بالأيام (null بلا مهلة). أسماء الأنواع أسماء نظرة المشرف
export const COUNT_KINDS = Object.freeze({
  model_gate: Object.freeze({ bucket: 'blocking', sla: INBOX_KINDS.model_gate.sla }),
  capstone: Object.freeze({ bucket: 'blocking', sla: INBOX_KINDS.capstone.sla }),
  // التقييم الختامي: يحبس صاحبه ولا مهلة له
  final: Object.freeze({ bucket: 'blocking', sla: null }),
  core_update: Object.freeze({ bucket: 'blocking', sla: INBOX_KINDS.capstone.sla }),
  card_reopen: Object.freeze({ bucket: 'blocking', sla: INBOX_KINDS.model_gate.sla }),
  // قائمة مقيّمي 360 بانتظار الاعتماد: يوما عمل كاعتماد المسار
  f360: Object.freeze({ bucket: 'blocking', sla: INBOX_KINDS.approval.sla }),
  model: Object.freeze({ bucket: 'reading', sla: null }),
  // للعلم: مهلة تُظهر طول الانتظار على البند نفسه في القائمة، ولا تدخل «تجاوز المهلة» في أي عدد
  guidance: Object.freeze({ bucket: 'fyi', sla: 3 }),
  // سؤال المشارك من موضعه في الكتاب (book-notes.ts): لا يوقف رحلته
  book_question: Object.freeze({ bucket: 'fyi', sla: 3 }),
  // عرض الاستشارة مهلته ساعات (OFFER_HOURS)، فاليومان حد ما بعد انقضاء العروض المتتالية
  consultation: Object.freeze({ bucket: 'fyi', sla: 2 }),
});

export const bucketOf = (kind) => COUNT_KINDS[kind]?.bucket || null;
export const slaOf = (kind) => COUNT_KINDS[kind]?.sla ?? null;

const daysSince = (at, now) => {
  const t = Date.parse(at || '');
  return Number.isNaN(t) ? null : Math.max(0, Math.floor((now - t) / DAY));
};

/** أيام تجاوز المهلة على البند نفسه، وصفر للقراءة دائمًا ولما لا مهلة له */
export function itemLate(kind, at, now = Date.now()) {
  const sla = bucketOf(kind) === 'reading' ? null : slaOf(kind);
  const days = daysSince(at, now);
  return Number.isFinite(sla) && days != null && days > sla ? days - sla : 0;
}

/** أيام تجاوز المهلة التي تدخل الأعداد: للحابس وحده */
export const lateDays = (kind, at, now = Date.now()) => (bucketOf(kind) === 'blocking' ? itemLate(kind, at, now) : 0);

/**
 * الأقسام الثلاثة من بنود بنوعها. supervised: من تحت إشراف المشرف العام (يدخل «للعلم» بعدده)
 * @param {{ kind: string, participant_id?: string, at?: string | null }[]} items
 */
export function countsOf(items = [], { now = Date.now(), supervised = 0 } = {}) {
  const out = { blocking: 0, blocking_late: 0, blocking_people: 0, reading: 0, fyi: 0, fyi_by: { guidance: 0, book_question: 0, consultation: 0, supervised: supervised || 0 } };
  const people = new Set();
  for (const x of items) {
    const b = bucketOf(x.kind);
    if (b === 'blocking') {
      out.blocking += 1;
      if (lateDays(x.kind, x.at, now) > 0) out.blocking_late += 1;
      if (x.participant_id) people.add(x.participant_id);
    } else if (b === 'reading') out.reading += 1;
    else if (b === 'fyi') { out.fyi += 1; out.fyi_by[x.kind] += 1; }
  }
  out.blocking_people = people.size;
  out.fyi += out.fyi_by.supervised;
  return out;
}

// شرائح صندوق الخبير التي يحبس كل بند فيها مشاركًا (inboxTally): البطاقة والوثيقة والختامي والفريق وطلبات التعديل
// وقوائم 360 بانتظار الاعتماد (f360_counted من الخادم)، فيتفق الرأس ونظرة المشرف للنطاق نفسه (المرحلة 2، الفرق الأول)
export const INBOX_BLOCKING = Object.freeze(['card', 'doc', 'final', 'team', 'change', 'f360']);

/**
 * عدد بنود نوع حابس ومتأخرها بمهلة نوعه (lateDays)، بلا حساب الاختبار. مصدر واحد لإجماليات الخادم الجديدة في xp.reviews
 * (قوائم 360 وطلبات تعديل البطاقة) فلا تختلف عن نظرة المشرف في حد المهلة
 * @param {string} kind نوع من COUNT_KINDS @param {{ at?: string | null, participants?: any }[]} rows
 */
export function kindTotals(kind, rows = [], now = Date.now()) {
  const c = (rows || []).filter((r) => isCounted(r.participants || {}));
  return { counted: c.length, late: c.filter((r) => lateDays(kind, r.at, now) > 0).length };
}

/** هل وصلت إجماليات الخادم في حمولة xp.reviews؟ قبلها لا رقم ولا «ولا شيء متأخر» («جارٍ العدّ») */
export function totalsReady(d) {
  if (!d?.success) return false;
  if (!d.advisor) return true;
  return ['gates_counted', 'capstones_counted', 'gates_late_counted', 'capstones_late_counted'].every((k) => Number.isFinite(d[k]));
}

/**
 * طابور الخبراء للإدارة (تصور لوحة الإدارة 2026-12-14، المرحلة 4): لكل محكّم ما يحبس مشاركًا وينتظر قراره (القسم blocking
 * وحده، بالمهل نفسها)، وعمر أقدم بند، وعدد ما تجاوز مهلته. البنود والمحكّم من نظرة المشرف نفسها (collect في supervisor.ts)،
 * فلا عدّ ثانٍ. الأقدم أولًا.
 * @param {{ kind: string, participant_id?: string, at?: string | null }[]} items
 * @param {{ id: string, judge_id?: string | null, judge?: string }[]} people صف كل مشارك بمحكّمه
 * @param {{ unassigned?: boolean }} [o] unassigned: صف «بلا محكّم» بمعرّف فارغ (نظرة المشرف تعرضه، وطابور الإدارة لا)
 */
export function backlogOf(items = [], people = [], now = Date.now(), { unassigned = false } = {}) {
  const judge = new Map((people || []).map((p) => [p.id, p]));
  const by = new Map();
  for (const x of items || []) {
    if (bucketOf(x.kind) !== 'blocking') continue;
    const p = judge.get(x.participant_id);
    if (!p || (!p.judge_id && !unassigned)) continue;
    const k = p.judge_id || '';
    if (!by.has(k)) by.set(k, { id: p.judge_id || '', name: p.judge || '', open: 0, overdue: 0, oldest_days: null });
    const t = by.get(k);
    t.open += 1;
    if (lateDays(x.kind, x.at, now) > 0) t.overdue += 1;
    const d = daysSince(x.at, now);
    if (d != null && (t.oldest_days == null || d > t.oldest_days)) t.oldest_days = d;
  }
  return [...by.values()].sort((a, b) => (b.oldest_days ?? -1) - (a.oldest_days ?? -1) || b.open - a.open || String(a.name).localeCompare(String(b.name), 'ar'));
}
