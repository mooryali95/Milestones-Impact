// اتفاق التعلم مع مديرك (تصور L-13، اعتمده المالك 2026-12-03): مصدر واحد للخادم والواجهة والاختبارات.
// المدير اختياري: لا شيء هنا يوقف التسليم أو البدء أو التقدم بسببه. البند يكتمل بالتسليم وحده.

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

const WEEK = /^(?:ال)?(?:أسبوع|اسبوع|week|wk|w)\s*[:.]?\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?$/i;
const latin = (/** @type {string} */ s) => s.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0));

/**
 * اليوم الذي تدل عليه قيمة موعد: تاريخ ISO، أو «الأسبوع N» من بداية الدفعة إن عُرفت. وإلا null (لا يُحكم عليه)
 * @param {unknown} value @param {string | null} [cohortStart]
 */
export function dueDay(value, cohortStart = null) {
  const s = latin(String(value ?? '')).trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso && Number.isFinite(Date.parse(s))) return s;
  const wk = s.match(WEEK);
  if (wk && cohortStart && Number.isFinite(Date.parse(cohortStart))) {
    const n = Number(wk[2] || wk[1]);
    return day(Date.parse(String(cohortStart).slice(0, 10)) + (Math.max(1, n) - 1) * 7 * 86400000);
  }
  return null;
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
