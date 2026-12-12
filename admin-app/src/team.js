// ════════════════════════════════════════════════════════════════
// فريق الدفعة في اللوحة: صياغة واحدة للحمل والنطاق والحالة والتغطية
// ════════════════════════════════════════════════════════════════
// يقرؤها تبويب «الفريق» في الدفعة، وقسم الفريق في صفحة الجهة، و«تكليفاته» في ملف الخبير، فلا يُكتب السطر نفسه ثلاث مرات.
import { countAr, EXPERT_STATUS, expertRoleAr, TEAM_ROLE_AR } from '../../supabase/functions/leaders-api/labels.js';
import { assignmentScopeAr, cohortPeriodAr, EXPERT_APPROVED, journeyApproved, canAdvise } from '../../supabase/functions/leaders-api/logic.js';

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

// ════════════════════════════════════════════════════════════════
// أدوار فريق الدفعة (فرق الخبراء، المرحلة 1، قرار المالك 2026-12-05)
// ════════════════════════════════════════════════════════════════
// الدور الظاهر من الخادم (display_role في teamRows): قائد، نائب، خبير مجموعة، عضو اطلاع. النص من labels.js وحده.
// الخادم هو المرجع في كل قرار، والواجهة تُخفي وتشرح فقط.
export { TEAM_ROLE_AR };
/** حالة النائب: approved أو pending، أو null لغير النائب */
export const deputyState = (r) => (r?.display_role === 'deputy' ? (r.deputy_approved_at ? 'approved' : 'pending') : null);
export const DEPUTY_STATE_AR = { approved: 'معتمد', pending: 'بانتظار الاعتماد' };
/** نص شارة الدور الظاهر */
export function teamRoleText(r) {
  const k = r?.display_role || 'reviewer';
  const st = deputyState(r);
  return st ? `${TEAM_ROLE_AR.deputy} (${DEPUTY_STATE_AR[st]})` : TEAM_ROLE_AR[k] || TEAM_ROLE_AR.reviewer;
}
/** لون الشارة */
export const teamRoleTone = (r) => (r?.display_role === 'lead' ? 'ok' : deputyState(r) === 'pending' ? 'warn' : '');
/** «يقرّر لـN ويطّلع على M»: أعداد من الخادم (decides_for وsees) */
export function reachText(r) {
  if (!r) return '';
  const d = Number(r.decides_for || 0);
  const s = Number(r.sees || 0);
  if (!d) return s ? `لا يقرّر لأحد ويطّلع على ${peopleAr(s)}` : 'لا يقرّر لأحد ولا يطّلع';
  return s && s !== d ? `يقرّر لـ${peopleAr(d)} ويطّلع على ${peopleAr(s)}` : `يقرّر لـ${peopleAr(d)}`;
}
/** هل يُعرض منتقي الدور؟ للمحرر وحده، وليس للقائد ولا لخبير المجموعة، وبعد الترحيل */
export const canChangeRole = (r, { canWrite = false, ready = false } = {}) => !!(canWrite && ready && r && ['deputy', 'reviewer'].includes(r.display_role));
const norm = (v) => String(v || '').trim().toLowerCase();
/** اعتماد النائب: فصل الواجبات (الخادم يتحقق أيضًا). me: بريد المدير الحالي. lead: صف القائد إن عُرف بريده
 *  @returns {{ ok: boolean, why: string }} */
export function canApproveDeputy(r, { me = '', canWrite = false, ready = false } = {}) {
  if (!canWrite) return { ok: false, why: 'صلاحيتك للعرض فقط' };
  if (!ready) return { ok: false, why: 'أدوار الفريق غير مفعّلة بعد' };
  if (deputyState(r) == null) return { ok: false, why: '' };
  // سحب الاعتماد يقلّل الخطر: يملكه كل محرر (كالخادم). فصل الواجبات للاعتماد وحده
  if (deputyState(r) !== 'pending') return { ok: true, why: '' };
  const m = norm(me);
  // approver_conflict من الخادم (النائب نفسه أو المُسنِد أو القائد)، والمُسنِد يُفحص هنا أيضًا للرد الأقدم
  if (r.approver_conflict === true || (m && m === norm(r.deputy_assigned_by))) {
    return { ok: false, why: 'الاعتماد لشخص ثانٍ: لا يعتمده النائب نفسه، ولا من أسند إليه الدور، ولا قائد الفريق' };
  }
  if (r.deputy_assigned_by === null) return { ok: false, why: 'لا يُعرف من أسند الدور. أعد إسناده ثم اعتمده' };
  return { ok: true, why: '' };
}
/** تنبيه الدفعة: المفتوحة لا يطّلع فريقها، وغير المفعّلة لا يطّلع حتى تُفعَّل */
export function teamNotice(cohort) {
  if (!cohort) return '';
  if (cohort.is_default) return 'الدفعة المفتوحة: فريقها لا يطّلع على المبادرات.';
  if (cohort.roles_ready === false) return 'الأدوار غير مفعّلة بعد.';
  return '';
}
/** عدد الخبراء في بطاقة الدفعة: المميّزون من الفريق والقائد، بلا عدّ القائد مرتين */
export const teamCount = (c) => new Set([...(c?.team_expert_ids || []), ...(c?.advisor_expert_id ? [c.advisor_expert_id] : [])]).size;
/** تأكيد تغيير القائد: القائد السابق يبقى عضو اطلاع، واعتماد النائب يسقط */
export function leadChangeAr(prev, next, deputy) {
  const base = `يحل ${next} محل ${prev} مستشارًا أساسيًا، وتنتقل إليه المراجعات المعلّقة. يبقى ${prev} في الفريق عضو اطلاع.`;
  return deputy?.approved ? `${base} ويسقط اعتماد النائب فيُعاد طلبه. متابعة؟` : `${base} متابعة؟`;
}

/** سبب منع تفعيل اطلاع الفريق في الواجهة: الدفعة المغلقة لا تُفعَّل (الخادم يرفضها cohort_closed)، والإطفاء متاح دائمًا */
export const enableBlockedAr = (c) => (c?.status === 'closed' && !c?.team_enabled ? 'الدفعة مغلقة: لا يُفعَّل اطلاع فريقها.' : '');

// ── من يعتمد قرار الشهادة في الدفعة (تصور قرار الشهادة، المرحلة 2ج) ──
// ثلاث قيم بأسماء المالك (قرار 10، و«المسؤول وحده» قرار 11)، وخيار الوراثة من البرنامج. الخادم هو المرجع
export const POLICY_OPTIONS = Object.freeze([
  ['program', 'كإعداد البرنامج', 'يرث طريقة الاعتماد المحددة في التقييم الختامي للبرنامج'],
  ['any', 'أي عضو واحد', 'يكفي توقيع القائد أو النائب المعتمد'],
  ['lead', 'المسؤول وحده', 'لا يعتمد إلا قائد الفريق؛ النائب يقيّم ولا يعتمد'],
  ['all', 'الجميع', 'يلزم توقيع القائد والنائب المعتمد كليهما'],
]);
const PROGRAM_METHOD_AR = { expert: 'خبير واحد', committee_majority: 'أغلبية فريق الاعتماد', committee_unanimous: 'إجماع فريق الاعتماد' };
// القيمة المختارة في الواجهة: سياسة الدفعة، وإلا program
export const policyChoice = (ap) => ap?.policy?.signers || 'program';
// المرحلة 2د: الفصل بين من قيّم ومن اعتمد، والحد الأدنى للتقييمات المستقلة. يُعرضان مع سياسة الدفعة وحدها
export const SEPARATION_OPTIONS = Object.freeze([
  ['warn', 'تنبيه', 'من قيّم يعتمد بعد تأكيد، ويُسجَّل ذلك'],
  ['block', 'منع', 'من قيّم لا يكون المعتمِد الوحيد؛ يعتمده عضو آخر'],
]);
export const MIN_EVALUATIONS_MAX = 5;
export const policyExtras = (ap) => ({ separation: ap?.policy?.separation === 'block' ? 'block' : 'warn', min_evaluations: Number(ap?.policy?.min_evaluations) || 0 });
export const minEvaluationsAr = (n) => (n ? `${n} على الأقل قبل رفع التقييم الختامي` : 'بلا حد');
// سطر الحال تحت العنوان: إلزام لم يُختر، أو موروث من البرنامج بطريقته، أو مُعدَّل لهذه الدفعة
export function policyStatusAr(ap) {
  if (!ap?.ready) return '';
  if (ap.pending) return 'لم تُحدَّد بعد: لا يُرفع تقييم ختامي في هذه الدفعة قبل اختيارها.';
  if (!ap.policy) return `موروث من البرنامج${ap.program_method ? `: ${PROGRAM_METHOD_AR[ap.program_method] || ap.program_method}` : ''}.`;
  const o = POLICY_OPTIONS.find(([k]) => k === ap.policy.signers);
  return `مُعدَّل لهذه الدفعة: ${o ? o[1] : ap.policy.signers}.`;
}

// ── استثناء المبادرة (المرحلة 2هـ): سياسة خاصة بمبادرة واحدة تغلب الدفعة، بسبب مكتوب، وتُثبَّت بعد أول توقيع ──
export const INITIATIVE_REASON_MIN = 5;
const SIGNERS_AR = Object.fromEntries(POLICY_OPTIONS.filter(([k]) => k !== 'program').map(([k, t]) => [k, t]));
// سطر المصدر الفعلي: من أين تأتي السياسة التي تحكم هذه المبادرة الآن (مبادرة/دفعة/برنامج)
export function initiativePolicyAr(v) {
  const e = v?.effective;
  if (!e) return '';
  const what = e.signers ? SIGNERS_AR[e.signers] || e.signers : PROGRAM_METHOD_AR[v.program_method] || v.program_method || '';
  const extra = [e.separation === 'block' ? 'الفصل: منع' : '', e.min_evaluations ? `الحد الأدنى للتقييمات ${e.min_evaluations}` : ''].filter(Boolean).join('، ');
  return `المطبّق الآن من ${e.source_ar || 'البرنامج'}${what ? `: ${what}` : ''}${extra ? ` (${extra})` : ''}.`;
}
// لماذا لا يُعدَّل الاستثناء من الواجهة الآن، أو '' إن جاز
export function initiativeLockAr(v) {
  if (!v?.ready) return 'تنتظر هذه الميزة تحديث قاعدة البيانات.';
  if (!v.has_doc) return 'لا وثيقة مبادرة لهذا المشارك بعد.';
  if (v.frozen) return 'ثُبّتت بعد أول توقيع على التقييم الختامي، فلا تُغيَّر.';
  return '';
}

// ── المستشار الافتراضي للجهة (الخيار أ، 2026-12-12): نص واحد للنموذجين وقاعدة واحدة لما يتغير ──
export const ORG_DEFAULT_ADVISOR_AR = 'المستشار الافتراضي للجهة';
export const ORG_DEFAULT_ADVISOR_NONE_AR = 'بلا مستشار افتراضي';
export const ORG_DEFAULT_ADVISOR_HELP_AR = 'تأخذه دفعات الجهة الجديدة تلقائيًا، ويُكتب على دفعاتها المفتوحة التي ليس لها مستشار. لا يُستبدل مستشار عيّنته لدفعة.';
/** خبراء الرحلة المعتمدون، القاعدة نفسها التي تبني بها admin.org-team قائمة الاختيار */
export const advisorChoices = (experts) => (experts || []).filter(canAdvise).map((e) => ({ id: e.id, full_name: e.full_name }));
/** دفعات الجهة التي تأخذ المستشار الافتراضي إن ضُبط: غير المغلقة بلا مستشار، كما في applyOrgDefault على الخادم */
export const orgDefaultGains = (cohorts) => (cohorts || []).filter((c) => !c.is_default && c.status !== 'closed' && !c.advisor_expert_id);
/** سطر نتيجة الضبط بعد الحفظ */
export const orgDefaultResultAr = (r) => (r?.changed ? `وكُتب المستشار على ${r.changed === 1 ? 'دفعة واحدة' : `${r.changed} دفعات`} ليس لها مستشار` : '');
/** سطر معالج الدفعة الجديدة لجهة لها مستشار افتراضي يخدم في الرحلة (admin.programs: organizations[].default_advisor) */
export const newCohortAdvisorAr = (org) => (org?.default_advisor?.full_name
  ? `يُعيَّن ${org.default_advisor.full_name}، ${ORG_DEFAULT_ADVISOR_AR}، مستشارًا لهذه الدفعة عند إنشائها، ويُغيَّر بعدها من «الفريق والمجموعات».` : '');
