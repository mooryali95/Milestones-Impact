// ════════════════════════════════════════════════════════════════
// فريق الدفعة في اللوحة: صياغة واحدة للحمل والنطاق والحالة والتغطية
// ════════════════════════════════════════════════════════════════
// يقرؤها تبويب «الفريق» في الدفعة، وقسم الفريق في صفحة الجهة، و«تكليفاته» في ملف الخبير، فلا يُكتب السطر نفسه ثلاث مرات.
import { countAr, EXPERT_STATUS, expertRoleAr } from '../../supabase/functions/leaders-api/labels.js';
import { assignmentScopeAr, cohortPeriodAr, EXPERT_APPROVED, journeyApproved } from '../../supabase/functions/leaders-api/logic.js';

export const roleAr = expertRoleAr;
export const rolesAr = (rs) => (rs || []).map(roleAr).join('، ');
export const APPROVED = EXPERT_APPROVED;
// من يخدم في الرحلة: معتمد وله دور (المصدر في logic.js). عضو اللجنة بلا دور لا يُعرض للإضافة ولا يُحسب «يخدم هنا»
export { journeyApproved };
const cohortsAr = (n) => countAr(n, 'دفعة واحدة', 'دفعتين', 'دفعات', 'دفعة');
export const peopleAr = (n) => countAr(n, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا');
// بعد حرف الجر («يسري على مشاركَين»)
export const peopleGenAr = (n) => countAr(n, 'مشارك واحد', 'مشاركَين', 'مشاركين', 'مشاركًا');
export const expertsAr = (n) => countAr(n, 'خبير واحد', 'خبيران', 'خبراء', 'خبيرًا');
const groupsAr = (n) => countAr(n, 'مجموعة واحدة', 'مجموعتان', 'مجموعات', 'مجموعة');

// مدة الدفعة، وهي مدة التكليف فيها (الصياغة نفسها في بريد التكليف وبوابة الخبير)
export const periodAr = cohortPeriodAr;

// الحمل بنظرة: الساعات المشغولة من المعلنة أسبوعيًا (طلب قائم أو جلسة قادمة = ساعة)، وعدد الدفعات غير المغلقة
export function loadText(load) {
  if (!load) return '';
  const hours = load.hours > 0 ? `الحمل ${load.used}/${load.hours} ساعة أسبوعيًا` : 'لم يعلن ساعاته الأسبوعية';
  return `${hours} · ${load.cohorts ? `مكلّف في ${cohortsAr(load.cohorts)}` : 'بلا تكليف في دفعة قائمة'}`;
}
// تجاوز السعة تنبيه لا منع (قرار المالك 2026-11-11)
export const OVER_AR = 'بلغ سعته المعلنة أو تجاوزها. التكليف ممكن، وهذا تنبيه فقط';

// ما يحمله الخبير في هذه الدفعة: الصياغة نفسها في بريد التكليف وبوابة الخبير (assignmentScopeAr)
export const scopeText = assignmentScopeAr;
// حالة ملفه: المعتمد يعمل، وغيره لا يحمل صلاحية حتى يُعتمد
export function statusChip(status) {
  if (status === 'active') return ['معتمد', 'ok'];
  if (status === 'paused') return ['متوقف مؤقتًا', 'warn'];
  if (status === 'invited') return ['مدعو، لم يُعتمد بعد', 'warn'];
  if (status === 'applied') return ['بانتظار اعتماد ملفه', 'warn'];
  return [EXPERT_STATUS[status] || status, 'bad'];
}
// ما ينقص تغطية الدفعة: من بلا مستشار فعلي، والمجموعات بلا خبير، ومن بلا مجموعة
export function coverageNotes(cv) {
  if (!cv) return [];
  const out = [];
  // بعد الميزة 2 ينقسم «بلا مستشار» إلى «مغطى بالمشرف الافتراضي» و«بلا أحد». الرد الأقدم بلا الحقلين يبقى بنصه
  if ('uncovered' in cv) {
    if (cv.fallback_covered) out.push(`${peopleAr(cv.fallback_covered)} مغطى بالمشرف الافتراضي حتى يُعيَّن مستشار`);
    if (cv.uncovered) out.push(`${peopleAr(cv.uncovered)} بلا أحد: لا مستشار ولا مشرف افتراضي معتمد`);
  } else if (cv.without_advisor) out.push(`${peopleAr(cv.without_advisor)} بلا مستشار فعلي (تراجع الإدارة أعمالهم)`);
  if (cv.groups_without_expert) out.push(`${groupsAr(cv.groups_without_expert)} بلا خبير، فيتبع أعضاؤها مستشار الدفعة`);
  if (cv.groups && cv.ungrouped) out.push(`${peopleAr(cv.ungrouped)} بلا مجموعة`);
  return out;
}
// شارة التغطية في صفحتي الدفعة والجهة (الميزة 2): «بلا أحد» أحمر ويجب أن يبقى صفرًا، و«مغطى بالمشرف الافتراضي» تنبيه
/** @returns {{ tone: 'ok' | 'warn' | 'bad', text: string } | null} */
export function coverageBadge(cv) {
  if (!cv || !cv.members) return null;
  if (cv.uncovered) return { tone: 'bad', text: `${peopleAr(cv.uncovered)} بلا أحد` };
  if (cv.fallback_covered) return { tone: 'warn', text: 'مغطى بالمشرف الافتراضي' };
  return { tone: 'ok', text: 'لكل مشارك مستشار' };
}
// ترتيب البحث في «أضف إلى الفريق»: من يحمل الدور المطلوب، ثم من لم يبلغ سعته، ثم الأقل حملًا
export function rankForAdd(experts, { q = '', role = '' } = {}) {
  const s = q.trim().toLowerCase();
  return (experts || [])
    .filter(journeyApproved)
    .filter((e) => !s || `${e.full_name} ${e.title || ''}`.toLowerCase().includes(s))
    .map((e) => ({ e, k: [role && !(e.roles || []).includes(role) ? 1 : 0, e.load?.full ? 1 : 0, e.load?.used || 0] }))
    .sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.k[2] - b.k[2] || String(a.e.full_name).localeCompare(String(b.e.full_name), 'ar'))
    .map((x) => x.e);
}
