// اتفاق التعلم مع مديرك (تصور L-13، اعتمده المالك 2026-12-03): مصدر واحد للخادم والواجهة والاختبارات.
// المدير اختياري: لا شيء هنا يوقف التسليم أو البدء أو التقدم بسببه. البند يكتمل بالتسليم وحده.

import { dateAr, parseDate, parseWhen, weekOf } from './capstone.js';

export const AGREEMENT_KEY = 'learning-agreement';

// سطر المقدمة بحسب الموقع من التدريب: قبله اتفاق مسبق، وبعد بدئه اتفاق على ما تبقى
export const INTRO_BEFORE_AR = 'قبل أن يبدأ تدريبك، اجلس مع مديرك نصف ساعة واتفقا على ما ستطبقه وما يقدمه لك.';
export const INTRO_AFTER_AR = 'بدأ تدريبك، فاتفق مع مديرك الآن على ما تبقى من الرحلة.';

const day = (/** @type {any} */ d) => new Date(d).toISOString().slice(0, 10);

/**
 * هل بدأ التدريب: بداية نافذة مرحلة التدريب في جدول الدفعة يوم اليوم أو قبله. بلا جدول يُعامل قبله
 * @param {string | null | undefined} trainingFrom @param {Date | string | number} [today]
 */
export function trainingStarted(trainingFrom, today = Date.now()) {
  if (!trainingFrom || !Number.isFinite(Date.parse(trainingFrom))) return false;
  return String(trainingFrom).slice(0, 10) <= day(today);
}

/** @param {string | null | undefined} trainingFrom @param {Date | string | number} [today] */
export const agreementIntroAr = (trainingFrom, today = Date.now()) => (trainingStarted(trainingFrom, today) ? INTRO_AFTER_AR : INTRO_BEFORE_AR);

/**
 * اليوم الذي تدل عليه قيمة موعد: تاريخ مكتوب، أو «الأسبوع N» (والمدى ببدايته) من بداية الدفعة إن عُرفت. وإلا null (لا يُحكم عليه).
 * القراءة من مصدرها الوحيد في capstone.js (parseDate وparseWhen)، كما تقرؤها أداة الموعد وسطر «يبدأ …»
 * @param {unknown} value @param {string | null} [cohortStart]
 */
export function dueDay(value, cohortStart = null) {
  const t = parseDate(String(cohortStart || '').slice(0, 10));
  const ts = parseWhen(String(value ?? ''), { anchor: t, edge: 'start' });
  return ts == null ? null : day(ts);
}

/**
 * الموعد كما يقرؤه المدير، وهو لا يعرف تقويم الدفعة: التاريخ بصيغته العربية، والأسبوع بتاريخ أول يومه. وما لا يُفهم كما كُتب
 * @param {unknown} value @param {string | null} [cohortStart]
 */
export function reviewAr(value, cohortStart = null) {
  const raw = String(value ?? '').trim();
  const d = dueDay(raw, cohortStart);
  if (d == null) return raw;
  if (weekOf(raw) == null) return dateAr(d);
  // المدى «الأسبوع 3–5» يُقرأ ببدايته كما في parseWhen، فيُقال إنه يبدأ فيه
  return /[-–—]\s*[\d٠-٩۰-۹]/.test(raw) ? `ابتداءً من الأسبوع الذي يبدأ في ${dateAr(d)}` : `الأسبوع الذي يبدأ في ${dateAr(d)}`;
}

/**
 * الحقول التي تطلب موعدًا قادمًا (future) ووقع موعدها اليوم أو قبله: عناوينها، لرسالة التسليم
 * @param {any[]} fields @param {any} answers @param {Date | string | number} [today] @param {string | null} [cohortStart]
 */
export function pastDueFields(fields, answers, today = Date.now(), cohortStart = null) {
  const a = answers && typeof answers === 'object' ? answers : {};
  const t = day(today);
  return (fields || []).filter((f) => f?.future === true && String(a[f.key] ?? '').trim())
    .filter((f) => { const d = dueDay(a[f.key], cohortStart); return d != null && d <= t; })
    .map((f) => f.label || f.key);
}

// ── تأكيد المدير (المرحلة 2): اختياري دائمًا، لا يوقف شيئًا. رابط واحد بلا دخول، وإعادة إرسال واحدة على الأكثر ──
export const CONFIRM_DAYS = 14;
export const CONFIRM_MAX_SENDS = 2;
export const CONFIRM_POINTS = 10;
export const CONFIRMED_AR = 'أكّده مديرك';

/**
 * حالة تأكيد المدير كما تعرضها البطاقة والإدارة، بلا بريد المدير ولا رمز
 * @param {any} row صف agreement_confirmations أو null @param {number} [now]
 */
export function confirmState(row, now = Date.now()) {
  if (!row) return { status: 'none', can_send: true, can_resend: false };
  if (row.confirmed_at) return { status: 'confirmed', confirmed_at: row.confirmed_at, name: row.manager_name || null, can_send: false, can_resend: false };
  const sent = Number(row.sent_count || 0);
  const expired = !row.expires_at || Date.parse(row.expires_at) <= now;
  const left = sent < CONFIRM_MAX_SENDS;
  return { status: sent ? (expired ? 'expired' : 'pending') : 'none', name: row.manager_name || null, sent_at: row.sent_at || null, can_send: !sent, can_resend: !!sent && left };
}

/** ملخص الاتفاق الذي يقرؤه المدير: السلوكان وما يقدمه والموعد، لا غيرها من إجابات المشارك */
export function agreementSummary(answers) {
  const a = answers || {};
  const txt = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === 'object' && x ? Object.values(x).join(' ') : String(x ?? ''))).filter(Boolean).join('\n') : String(v ?? '')).trim().slice(0, 1500);
  return { behaviors: txt(a.behaviors), manager: txt(a.manager), review: txt(a.review).slice(0, 40) };
}

// ── السلوكان في تقدير الممارسة (المرحلة 3، اعتمدها المالك): سياق لمقيّم الأثر قبل البرنامج وبعده، بلا سؤال جديد ──
// الحد الأدنى: السلوكان وحدهما (لا دعم المدير ولا الموعد ولا غيرهما)، ولمن يشغل خانة المدير في قياس الأثر (pre وpost) وحده،
// فهو من يقدّر قبل البرنامج وبعده، وله كُتب الحقل («وكيف سيلاحظهما مديرك»). لا يُخزَّن شيء جديد: يُقرأ من الاتفاق المسلَّم وقت العرض
export const RATER_BEHAVIORS_MAX = 6;
export const RATER_SHARE_AR = 'يرى مديرك السلوكين وحدهما حين يقدّر ممارستك قبل البرنامج وبعده، ليقيس تغيرهما.';

/** هل يرى هذا المقيّم السلوكين: خانة المدير في قياس الأثر وحدها، لا مقيّم 360 للتطوير ولا الزميل @param {any} r */
export const raterSeesAgreement = (r) => r?.relation === 'manager' && ['pre', 'post'].includes(String(r?.phase || 'post'));

/** السلوكان سطورًا من إجابات الاتفاق المسلَّم، وإلا [] @param {any} answers */
export function raterBehaviors(answers) {
  const b = agreementSummary(answers).behaviors;
  return b ? b.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, RATER_BEHAVIORS_MAX) : [];
}

