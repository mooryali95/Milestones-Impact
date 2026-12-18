import { DIMENSIONS, LEVELS, MODE_AR, PHASE_AR, TIER_AR, REQ_STATUS, PROGRESS_TERMS_AR, DOC_RETURNED_AR, PANEL_PARTICIPANT_AR, PANEL_ADVISORY_AR, fmtPct } from '../../supabase/functions/leaders-api/labels.js';

export { DIMENSION_SHORT_AR as SECTION_SHORT_AR } from '../../supabase/functions/leaders-api/labels.js';
export { DIMENSIONS, LEVELS, REQ_STATUS, PROGRESS_TERMS_AR, DOC_RETURNED_AR, PANEL_PARTICIPANT_AR, PANEL_ADVISORY_AR, fmtPct };
export const dimOf = (k) => DIMENSIONS.find((d) => d.key === k) || { key: k, short: k, title: k };

// وصف المستوى الملخص الذي يراه المشارك (التفصيل لكل بُعد للإدارة فقط)
export const LEVEL_SUMMARY = {
  beginner: 'تبني أساسك: لغة مشتركة وأدوات عملية تربط التنفيذ بالأثر والقيادة.',
  intermediate: 'تطبّق بثبات، ورحلتك تعمّق الربط بين إدارة التنفيذ وصناعة الأثر وقيادة الفريق.',
  advanced: 'تقود بنضج، ورحلتك تنقلك إلى بناء الأنظمة ونقل الخبرة إلى فريقك وجهتك.',
};

export const levelOf = (k) => LEVELS.find((l) => l.key === k) || { key: k, title: k, step: 0 };

export const TIERS = TIER_AR;

// مهلة «أعد إرسال الرمز» في خطوة الرمز، واحدة لدخول المشارك ومنسق الجهة
export const RESEND_SECONDS = 45;

export const PHASES = [
  { key: 'admission', title: PHASE_AR.admission, hint: 'نتعرّف عليك ونحدد نقطة انطلاقك' },
  { key: 'qualification', title: PHASE_AR.qualification, hint: 'تدريب وتطبيق على عملك الحقيقي' },
  { key: 'impact', title: PHASE_AR.impact, hint: 'دعم حتى الاستقلال ثم قياس ما تغيّر' },
];

// طريقة تنفيذ المرحلة كما تظهر للمشارك
export const MODES = {
  in_person: { title: MODE_AR.in_person, icon: '◉' },
  online: { title: MODE_AR.online, icon: '◎' },
  hybrid: { title: MODE_AR.hybrid, icon: '◐' },
  self: { title: MODE_AR.self, icon: '○' },
};


// اختيار لوحة الخبير أو الجهة بعد إثبات البريد في شاشة المشارك (RoleChoice.jsx): التسليم المباشر وبديله
export const ROLE_HANDOFF = {
  opening: 'لحظة…',
  failed: 'تعذّر فتح اللوحة مباشرة. اضغط زرها مرة أخرى لتدخل من صفحتها.',
};

// طبقة الهاتف للمشارك (تدقيق 2026-12-18): نصوص الحالات الفارغة والإشارات والتأخر في مصدر واحد
export const TRACKING_EMPTY = {
  title: 'متابعة التنفيذ والأثر',
  body: 'لم تبدأ متابعة مبادرتك بعد. تظهر هنا حين يُفتح أول تحديث شهري.',
};
export const PHONE_UI = {
  menu: 'قائمة الحساب',
  unread: (n) => `قائمة الحساب: ${n} ${n === 1 ? 'رسالة غير مقروءة' : n === 2 ? 'رسالتان غير مقروءتين' : n <= 10 ? 'رسائل غير مقروءة' : 'رسالة غير مقروءة'}`,
  profile: 'ملفي',
  messages: 'الرسائل',
  waitingLinks: 'أثناء الانتظار',
  bookFallback: 'افتح صفحة الحجز',
  bookSlow: 'تأخر تحميل التقويم.',
  addToCal: (title) => (title ? `أضف إلى تقويمي: ${title}` : 'أضف إلى تقويمي'),
  consult: 'استشارة',
};
// «كيف تعمل هذه الصفحة؟»: الطي الواحد لشروح الصفحة (FirstOpen)، وعلى الهاتف تُضم إليه شروح صفحة الوثيقة كلها
export const CAPSTONE_HELP_TITLE = 'كيف تعمل هذه الصفحة؟';
// إعادة التقديم بعد انقضاء موعدها: سطر تأخر ومسار تواصل لطلب تمديد بدل «قدّم» المعتاد
export const RESUBMIT_OVERDUE = {
  line: (day) => `انقضى موعد إعادة التقديم في ${day}.`,
  ask: 'اطلب تمديد الموعد',
  hint: 'راسل فريق البرنامج لتمديد الموعد قبل أن تقدّم من جديد.',
};
// يوم بأرقام لاتينية وتقويم ميلادي: الصياغة الواحدة لتواريخ شاشات المشارك
export const DAY_FMT = 'ar-SA-u-ca-gregory-nu-latn';
export const fmtDate = (iso, opts = { day: 'numeric', month: 'long' }) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(DAY_FMT, opts);
};
// هل انقضى الموعد (يوم بصيغة YYYY-MM-DD أو وقت كامل) قبل اليوم؟
export const isPastDay = (day, today = new Date()) => {
  if (!day) return false;
  const t = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return String(day).slice(0, 10) < t;
};
