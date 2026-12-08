// «حوّل مبادرتك إلى خطة» (المنظومة، الاستمرارية 1، اعتماد المالك 2026-12-08): البذرة التي يبني منها المخطِّط الخطة.
// محض: يأخذ بطاقة المبادرة وجدول أنشطتها كما كُتبا ويعيد أقل ما تقوم به خطة أولى: العنوان والتاريخان والأنشطة واعتمادها.
// لا بريد راعٍ ولا درجات ولا نص وثيقة. الأنشطة تُقرأ بقارئ الجدول الواحد (schedule.js · activitiesOf)، لا بقارئ ثانٍ.
import { activitiesOf } from './schedule.js';
import { parseDate, parseWhen } from './capstone.js';

export const PLAN_SEED_VERSION = 1;
export const PLAN_MAX_TASKS = 300;
export const PLAN_TEXT_MAX = 200;
export const PLAN_PROJECT_RE = /^[A-Za-z0-9_-]{1,100}$/;

const iso = (ts) => (ts == null ? null : new Date(ts).toISOString().slice(0, 10));
const dayOf = (now) => { const d = new Date(now); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };

/**
 * البذرة أو null إن لم يكن للمبادرة عنوان أو نشاط واحد مسمى.
 * الأنشطة المكتوبة بالأسابيع تُحسب من تاريخ البدء في البطاقة، وبلا تاريخ بدء من يوم الطلب (النسخة لحظة الضغط).
 * الاعتماد على رمز ليس في الجدول يُسقط: الخطة لا تحمل رابطًا إلى ما ليس فيها.
 */
export function planSeed(charter, columns, rows, now = Date.now()) {
  const title = String(charter?.title || '').trim().slice(0, PLAN_TEXT_MAX);
  const anchor = parseDate(charter?.start || '') ?? dayOf(now);
  const acts = activitiesOf(columns, rows, { anchor }).filter((a) => a.name).slice(0, PLAN_MAX_TASKS);
  if (!title || !acts.length) return null;
  const codes = new Set(acts.map((a) => a.code));
  return {
    v: PLAN_SEED_VERSION, title, start: iso(anchor), end: iso(parseWhen(charter?.end, { anchor, edge: 'end' })),
    tasks: acts.map((a) => ({
      code: a.code, name: a.name.slice(0, PLAN_TEXT_MAX), start: iso(a.start), end: iso(a.end),
      deps: a.deps.filter((d) => d.code !== a.code && codes.has(d.code)).map((d) => ({ code: d.code, type: d.type, lag: d.lag })),
    })),
  };
}

/** حال الزر في القادة: can حين المفتاح مفتوح والوثيقة معتمدة ولها بذرة ولا خطة قائمة، وlinked حين أُنشئت خطتها */
export const planState = (open, approved, seed, linked) => ({ success: true, ready: open === true, can: open === true && approved === true && !!seed && !linked, linked: open === true && !!linked });

/** قائمة السماح قبل الفتح العام: بُرُد مفصولة بفاصلة أو فراغ، من متغير بيئة سري على الخادم (لا تدخل المستودع). عشرون على الأكثر */
export const PLAN_ALLOW_MAX = 20;
export const planAllow = (raw) => [...new Set(String(raw || '').toLowerCase().split(/[\s,]+/).filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && e.length <= 254))].slice(0, PLAN_ALLOW_MAX);
/** هل يعمل شيء أصلًا: المفتاح مفتوح أو في القائمة أحد. مغلقًا وبقائمة فارغة لا تُقرأ جلسة ولا وثيقة */
export const planGate = (open, raw) => open === true || planAllow(raw).length > 0;
/** هل الميزة لصاحب هذا البريد: المفتاح مفتوح للجميع، أو بريده في القائمة */
export const planOpenFor = (open, raw, email) => open === true || (typeof email === 'string' && !!email && planAllow(raw).includes(email.trim().toLowerCase()));

/** التقدم العائد إلى القادة (م3): نسبة وحال الصحة وتاريخ القراءة وحدها، من الملخص الذي ينشره المخطِّط عند كل حفظ.
 *  لا اسم ولا مراحل ولا معالم ولا بنود. ملخص فاسد أو غائب: null */
export const PLAN_HEALTH = ['on_track', 'at_risk', 'late'];
export function planProgress(summary) {
  if (!summary || typeof summary !== 'object') return null;
  const pct = Number(summary.pct);
  if (!Number.isFinite(pct) || !PLAN_HEALTH.includes(summary.health)) return null;
  const asOf = typeof summary.asOf === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(summary.asOf) ? summary.asOf : null;
  return { pct: Math.max(0, Math.min(100, Math.round(pct))), health: summary.health, as_of: asOf };
}
