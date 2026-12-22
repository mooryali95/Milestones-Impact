// ════════════════════════════════════════════════════════════════
// مشروع التخرج القيادي («وثيقة المبادرة»): المنطق الصافي
// ════════════════════════════════════════════════════════════════
// مصدر واحد لكل معلومة، والباقي يستورد منه:
//   • فصول الوثيقة هي النماذج التعليمية نفسها (learning_models ذات
//     capstone_sort)، فلا محرر ثانٍ ولا قائمة تقييم ثانية ولا نقاط ثانية.
//   • اسم المبادرة يُكتب مرة في «بطاقة المبادرة»، ويظهر في كل نموذج حقله
//     مربوط بها (bind: 'initiative') للقراءة فقط.
//   • الجدول الذي يبنى على جدول آخر يستورد صفوفه منه (import) بمطابقة
//     أسماء الأعمدة، كمخاطر ورقة البوابة من سجل المخاطر.
//   • نوع المبادرة (مشروع، برنامج، محفظة) من نطاق عمل المشارك في ملفه،
//     والمستوى من التسكين المعتمد، والمسار وأولويته من جدول المسارات.
// بلا قاعدة بيانات ولا Deno، فيُختبر في vitest ويستورده الخادم والتطبيقان.
import { cleanInitiativeTypes, INITIATIVE_TYPE_KEYS } from './initiative-type.js';
import { CARD_WITH_DOCUMENT, DIMENSIONS, fieldsFor, keptModel, overallLevel, latinDigits, missingFields, missingFieldsOf, modelsFor, workMinutes } from './logic.js';
import { APPROVAL_SLA_AR, BEGINNER_CHAPTER_TITLES, CLOSING_LOCKED_AR, CLOSING_LOCKED_APPROVAL_AR, CONTACT_EMAIL, CRITERION_STATUS_AR, CRITERION_BASIS_AR, DOC_STATE_AR, PASS_FLOOR_DECIDER_AR, RUBRIC_SCALE } from './labels.js';
import { RATER_FLAG_AR, raterVerification } from './domains.js';
import { isRequiredChapter } from './chapter-state.js';
import { docOrder } from './doc-order.js';
import { CHECK_CHAPTERS } from './stuck.js';
import { APPEAL_DAYS_DEFAULT, DOC_THRESHOLD_DEFAULT, minLevelOf, RESUBMIT_DAYS_DEFAULT } from './pass.js';

export const CHARTER_KEY = 'initiative-charter';
export const SCOPE_TITLES = { project: 'مشروع', program: 'برنامج', portfolio: 'محفظة' };
export const SCOPE_LEAD = { project: 'قيادة مشروع', program: 'إدارة برنامج', portfolio: 'إدارة محفظة' };
// أسماء الحالات بمفاتيح الصف: مشتقة من DOC_STATE_AR (المصدر الواحد مع جدول المراحل)، فلا اسمان للحالة الواحدة
// ولا صيغة مذكر (المرحلة 4 من تقرير خبراء الوثيقة). المفاتيح باقية لمستهلكيها (التصدير وأعمدة الإدارة والعروض)
export const STATUS_TITLES = Object.freeze({
  draft: DOC_STATE_AR.draft, submitted: DOC_STATE_AR.submitted, returned: DOC_STATE_AR.returned,
  accepted: DOC_STATE_AR.accepted, approved: DOC_STATE_AR.approved,
});
// حالة تأييد الراعي (تصور المرحلة 2، 2.2): «منتهٍ» مشتقة لا مخزنة، دعوة بانتظار الرد انقضت مهلتها (sponsor_expires_at)،
// بقاعدة واحدة يقرؤها الرابط وملف الوثيقة وقائمة الإدارة. لا راعٍ مدعو: null
/** @param {{ sponsor_status?: string | null, sponsor_expires_at?: string | null } | null | undefined} c */
export function sponsorState(c, now = Date.now()) {
  if (!c?.sponsor_status) return null;
  if (c.sponsor_status === 'pending' && c.sponsor_expires_at && Date.parse(c.sponsor_expires_at) < now) return 'expired';
  return c.sponsor_status;
}
// تذكير الراعي (تصور المرحلة 2، 2.3): مرة واحدة لكل دعوة حين يبقى على انتهائها سبعة أيام أو أقل. المجدول أسبوعي، فيقع
// التذكير مرة على الأقل قبل الانتهاء. «ذُكّر» = sponsor_reminded_at بعد sponsor_invited_at، فالدعوة الجديدة لها تذكيرها بلا تصفير
export const SPONSOR_REMIND_DAYS = 7;
/** @param {{ status?: string, sponsor_status?: string | null, sponsor_expires_at?: string | null, sponsor_invited_at?: string | null, sponsor_reminded_at?: string | null }} c */
// days: مهلة الراعي من إعداد برنامجه (capstoneConfig(...).sla_sponsor_days، المرحلة 4: المصدر الواحد)، والثابت افتراضها وحده
export function sponsorReminderDue(c, now = Date.now(), days = SPONSOR_REMIND_DAYS) {
  if (c?.status !== 'accepted' || sponsorState(c, now) !== 'pending' || !c.sponsor_expires_at) return false;
  if (Date.parse(c.sponsor_expires_at) - now > days * 864e5) return false;
  return !c.sponsor_reminded_at || (!!c.sponsor_invited_at && Date.parse(c.sponsor_reminded_at) < Date.parse(c.sponsor_invited_at));
}
// سطر المشارك في صفحة مبادرته حين تنتهي مهلة راعيه (القرار 4: لا بريد له، والمدير يتصرف)
export const SPONSOR_EXPIRED_PARTICIPANT_AR = 'انتهت مهلة الراعي، يتابعها فريق البرنامج';
export const SPONSOR_STATE_AR = { pending: 'دُعي ولم يرد', expired: 'انتهت مهلة الرابط', endorsed: 'أيّد', declined: 'طلب تعديلًا' };
// رسالة الرابط المنتهي للراعي: الإعادة للمدير وحده (القرار 3)، فيُحال إلى فريق البرنامج ببريده لا إلى المستشار
export const SPONSOR_LINK_EXPIRED_AR = `انتهت صلاحية الرابط. أبلغنا فريق البرنامج ليرسل دعوة جديدة على ${CONTACT_EMAIL}`;
// سبب الاعتماد الثابت بعد قرار المالك 2026-12-02 (يُكتب في sponsor_waived): الاعتماد للمستشار أو الخبير وحده
export const ADVISOR_APPROVAL_AR = 'قرار 2026-12-02: الاعتماد للمستشار';
// رابط راعٍ قديم يُفتح بعد اعتماد المبادرة
export const SPONSOR_LINK_APPROVED_AR = 'اعتُمدت المبادرة، شكرًا لك';
// صيغة الفريق والتصدير: محايدة بضمير الغائب، فهي الأسماء نفسها (لا «بانتظار مراجعتك» في جدول يقرؤه مدير برنامج أو جهة)
export const STATUS_TITLES_ADMIN = STATUS_TITLES;
// الوثيقة لا تُسلَّم قبل اكتمال فصولها وبلوغ الجاهزية هذا الحد
// نقاط اعتماد الوثيقة: تُمنح مرة عند الاعتماد، وتعرضها الواجهة من هنا
export const APPROVAL_POINTS = 100;
export const READY_MIN = 80;
// تحسين واحد بعد ملاحظات المستشار، ثم يُعتمد أو يُعاد بقرار مسبب
export const MAX_REVISIONS = 1;

// ── سحب التقديم قبل بدء المراجعة (تصور تعديل الوثيقة بعد التقديم، المرحلة 1، قرار المالك 2026-11-30) ──
// بدء المراجعة = أول ملاحظة أو قرار من المستشار على التقديم الحالي: reviewed_at في الوثيقة أو في أحد فصولها
// بعد submitted_at. ما قبل التقديم الحالي (جولة سابقة أو قراءة المسودة الحية) لا يُحسب بدءًا
/** @param {{ status?: string|null, submitted_at?: string|null, reviewed_at?: string|null }|null|undefined} c @param {{ reviewed_at?: string|null }[]} [sections] */
export function reviewStarted(c, sections = []) {
  if (!c?.submitted_at) return !!c?.reviewed_at;
  const since = Date.parse(c.submitted_at);
  const after = (/** @type {string|null|undefined} */ t) => !!t && Date.parse(t) >= since;
  return after(c.reviewed_at) || (sections || []).some((s) => after(s?.reviewed_at));
}
// السحب للمرسلة وحدها ما دامت المراجعة لم تبدأ. لا يُحتسب من التحسينات (revisions لا تتغير)
/** @param {{ status?: string|null, submitted_at?: string|null, reviewed_at?: string|null }|null|undefined} c @param {{ reviewed_at?: string|null }[]} [sections] */
// config: إعداد البرنامج (capstoneConfig)، والسحب يُغلق فيه بـ withdraw_before_review = false (المرحلة 5)، ودونه الافتراض: مفتوح
/** @param {{ status?: string|null, submitted_at?: string|null, reviewed_at?: string|null }|null|undefined} c @param {{ reviewed_at?: string|null }[]} [sections] @param {unknown} [config] */
export const canWithdraw = (c, sections = [], config = null) => c?.status === 'submitted' && capstoneConfig(config).withdraw_before_review && !reviewStarted(c, sections);

// ── إعداد الوثيقة لكل برنامج (تصور الوثيقة الموحد 4.6، م5): programs.capstone_settings مجمد في program_versions ──
// الافتراض هنا وحده، وهو الثوابت نفسها، فبرنامج بلا إعداد لا يتغير فيه شيء لأحد. المهلة بعد انتهاء الدفعة
// (capstone_grace_days) مصدرها إعداد التقييم النهائي (final.js FINAL_DEFAULTS) ولا تُكرر هنا
// وتعديل الوثيقة (تصور تعديل الوثيقة بعد التقديم، المرحلة 5): withdraw_before_review سحب التقديم قبل بدء المراجعة،
// وpost_approval_edits ما يُفتح بعد الاعتماد: off لا شيء، وclosing_only الفصول الختامية وحدها، وrevision_request معها «اقترح تحديثًا»
// لفصول الجوهر، وmax_post_approval_revisions عدد تحديثات الجوهر المقبولة. الافتراض سلوك المراحل 1 إلى 4 نفسه
// وinitiative_types أنواع المبادرة المتاحة في البرنامج (م6): تغيّر الأمثلة وحدها، والافتراض الثلاثة، و«أخرى» متاح دائمًا
/** @typedef {{ ready_min: number, max_revisions: number, sponsor_required: boolean, sponsor_endorsement: boolean, blocking: string[], withdraw_before_review: boolean, post_approval_edits: string, max_post_approval_revisions: number, initiative_types: string[], rubric: RubricCriterion[]|null, doc_threshold: number, resubmit_days: number, appeal_days: number, show_final_before_submit: boolean, change_requests: boolean, ai_suggest: boolean, second_opinion: boolean, sla_reviewer_days: number, sla_participant_days: number, sla_sponsor_days: number, self_assessment: boolean, review_days_announced: number, closing_for: 'beginner'|'all' }} CapstoneConfig */
/** @typedef {{ key: string, title: string, dimension: string|null, anchors: string[] }} RubricCriterion */
export const POST_APPROVAL_EDITS = Object.freeze(['off', 'closing_only', 'revision_request']);
export const CAPSTONE_DEFAULTS = Object.freeze({ ready_min: READY_MIN, max_revisions: MAX_REVISIONS, sponsor_required: false, sponsor_endorsement: false, blocking: Object.freeze(['raci-a', 'cost-envelope', 'benefit-owner', 'risk-owner']),
  withdraw_before_review: true, post_approval_edits: 'revision_request', max_post_approval_revisions: 1, initiative_types: INITIATIVE_TYPE_KEYS,
  // المرحلة هـ: المعيار بيانات (null = المعيار الأصل RUBRIC بمراسيه لكل مستوى)، وعتبة الوثيقة ومهلتا إعادة التقديم والتظلم بالأيام
  rubric: null, doc_threshold: DOC_THRESHOLD_DEFAULT, resubmit_days: RESUBMIT_DAYS_DEFAULT, appeal_days: APPEAL_DAYS_DEFAULT,
  // إظهار التقييم الختامي للإدارة والمستشار قبل تقديم الوثيقة (المرحلة 2.5، قرار المالك): مفتوح افتراضيًا فلا يتغير ما يعمل،
  // ويُطفأ لكل برنامج. يُفرض في finalScoreVisible (capstone-path.js) وحده
  show_final_before_submit: true,
  // مهل الانتظار لكل طرف بالأيام (تصور صفحة المبادرات، المرحلة 4، قرار المالك: لكل طرف مهلته): المراجع، والمشارك بعد الإعادة،
  // والراعي وافتراضه ثابت تذكيره SPONSOR_REMIND_DAYS، فالتذكير والعمود يقرآن المفتاح نفسه
  sla_reviewer_days: 7, sla_participant_days: 14, sla_sponsor_days: SPONSOR_REMIND_DAYS,

  // طلب التعديل بنطاق وموعد (الوثيقة الحية، المرحلة الثانية): قرار ثالث في لوحة القرار، يُفعَّل لكل برنامج. مطفأ افتراضيًا
  // فتبقى اللوحة بقراريها كما كانت. جولاته من max_revisions نفسها (capstone-change-request.js)
  change_requests: false,
  // الرأي الآلي المقترح للمراجع (الوثيقة الحية، المرحلة الثالثة): مطفأ افتراضيًا، ولا يُفعَّل إلا بعد اختبار توافق ناجح
  // (capstone-settings.ts save وcapstone-ai.js aiGate). لا يراه المشارك ولا يدخل الدرجة
  ai_suggest: false,
  // الرأي الثاني عند الاستثناء (الوثيقة الحية، المرحلة الرابعة): مطفأ افتراضيًا، فالقبول يعتمد كما كان
  second_opinion: false,
  // الحلقة المنهجية (تقرير خبراء الوثيقة، المرحلة 5، doc-loop.js): بيانات جديدة خلف إعداد مطفأ افتراضيًا.
  // التقييم الذاتي الاختياري قبل التقديم، ومدة المراجعة المعلنة للمشارك بأيام العمل (0 = لا تُعلن، ومهلة المراجع الداخلية لا تُعلن)
  self_assessment: false, review_days_announced: 0,
  // لمن يؤجَّل تقرير الأثر وقصة التحول إلى ما بعد التنفيذ (تصور رحلة السبرنتات 2026-12-22): beginner للتأسيسي وحده كما كان،
  // وall لكل المستويات. يقرؤه isClosing وحده، فلا قاعدة ثانية
  closing_for: 'beginner' });
// سقف مدة المراجعة المعلنة بأيام العمل
export const REVIEW_DAYS_MAX = 30;
// الفحوص التي يجوز للبرنامج جعلها مانعة (قائمة مسموحة): ما يجعل المبادرة غير قابلة للتنفيذ أو القياس
export const BLOCKABLE_CHECKS = Object.freeze({ 'raci-a': 'محاسب واحد لكل بند', 'cost-envelope': 'التكلفة ضمن الموازنة المتاحة', 'benefit-owner': 'لكل منفعة مالك', 'risk-owner': 'لكل خطر عالٍ مالك' });
const intIn = (/** @type {unknown} */ v, /** @type {number} */ d, /** @type {number} */ lo, /** @type {number} */ hi) => {
  const n = Math.round(Number(v));
  return v === null || v === undefined || v === '' || !Number.isFinite(n) ? d : Math.min(hi, Math.max(lo, n));
};
/** الإعداد منظفًا، وما غاب أو فسد يأخذ الافتراض. مصدر واحد للخادم واللوحة @param {unknown} raw @returns {CapstoneConfig} */
/** سقف مهل الانتظار لكل طرف، ومنه نافذة مرشحي تذكير الراعي (capstone.ts) */
export const SLA_MAX_DAYS = 60;
export function capstoneConfig(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? /** @type {Record<string, any>} */ (raw) : {};
  const D = CAPSTONE_DEFAULTS;
  return {
    ready_min: intIn(r.ready_min, D.ready_min, 50, 100),
    max_revisions: intIn(r.max_revisions, D.max_revisions, 0, 5),
    sponsor_required: typeof r.sponsor_required === 'boolean' ? r.sponsor_required : D.sponsor_required,
    // تأييد الراعي بعد القبول (قرار المالك 2026-12-02): مطفأ افتراضيًا، فالقبول يعتمد. يُخفى ولا يُحذف، ويعود بهذا المفتاح وحده
    sponsor_endorsement: typeof r.sponsor_endorsement === 'boolean' ? r.sponsor_endorsement : D.sponsor_endorsement,
    blocking: Array.isArray(r.blocking) ? [...new Set(r.blocking.filter((/** @type {any} */ k) => Object.hasOwn(BLOCKABLE_CHECKS, k)))] : [...D.blocking],
    withdraw_before_review: typeof r.withdraw_before_review === 'boolean' ? r.withdraw_before_review : D.withdraw_before_review,
    post_approval_edits: POST_APPROVAL_EDITS.includes(r.post_approval_edits) ? r.post_approval_edits : D.post_approval_edits,
    max_post_approval_revisions: intIn(r.max_post_approval_revisions, D.max_post_approval_revisions, 0, 5),
    initiative_types: cleanInitiativeTypes(r.initiative_types),
    rubric: (() => { try { return cleanRubricDef(r.rubric); } catch { return null; } })(),
    doc_threshold: intIn(r.doc_threshold, D.doc_threshold, 0, 100),
    resubmit_days: intIn(r.resubmit_days, D.resubmit_days, 1, 60),
    appeal_days: intIn(r.appeal_days, D.appeal_days, 1, 30),
    show_final_before_submit: typeof r.show_final_before_submit === 'boolean' ? r.show_final_before_submit : D.show_final_before_submit,
    sla_reviewer_days: intIn(r.sla_reviewer_days, D.sla_reviewer_days, 1, SLA_MAX_DAYS),
    sla_participant_days: intIn(r.sla_participant_days, D.sla_participant_days, 1, SLA_MAX_DAYS),
    sla_sponsor_days: intIn(r.sla_sponsor_days, D.sla_sponsor_days, 1, SLA_MAX_DAYS),
    change_requests: typeof r.change_requests === 'boolean' ? r.change_requests : D.change_requests,
    ai_suggest: typeof r.ai_suggest === 'boolean' ? r.ai_suggest : D.ai_suggest,
    second_opinion: typeof r.second_opinion === 'boolean' ? r.second_opinion : D.second_opinion,
    self_assessment: typeof r.self_assessment === 'boolean' ? r.self_assessment : D.self_assessment,
    review_days_announced: intIn(r.review_days_announced, D.review_days_announced, 0, REVIEW_DAYS_MAX),
    closing_for: r.closing_for === 'all' ? 'all' : D.closing_for,
  };
}
/** ما يُحفظ: ما يختلف عن الافتراض وحده، فتغيير الافتراض لاحقًا يصل كل برنامج لم يخصصه @param {unknown} raw */
export function capstoneSettingsDiff(raw) {
  const c = capstoneConfig(raw), D = CAPSTONE_DEFAULTS;
  /** @type {Record<string, any>} */ const out = {};
  if (c.ready_min !== D.ready_min) out.ready_min = c.ready_min;
  if (c.max_revisions !== D.max_revisions) out.max_revisions = c.max_revisions;
  if (c.sponsor_required !== D.sponsor_required) out.sponsor_required = c.sponsor_required;
  if (c.sponsor_endorsement !== D.sponsor_endorsement) out.sponsor_endorsement = c.sponsor_endorsement;
  if ([...c.blocking].sort().join() !== [...D.blocking].sort().join()) out.blocking = c.blocking;
  if (c.withdraw_before_review !== D.withdraw_before_review) out.withdraw_before_review = c.withdraw_before_review;
  if (c.post_approval_edits !== D.post_approval_edits) out.post_approval_edits = c.post_approval_edits;
  if (c.max_post_approval_revisions !== D.max_post_approval_revisions) out.max_post_approval_revisions = c.max_post_approval_revisions;
  if (c.initiative_types.join() !== D.initiative_types.join()) out.initiative_types = c.initiative_types;
  if (c.rubric) out.rubric = c.rubric;
  if (c.doc_threshold !== D.doc_threshold) out.doc_threshold = c.doc_threshold;
  if (c.resubmit_days !== D.resubmit_days) out.resubmit_days = c.resubmit_days;
  if (c.appeal_days !== D.appeal_days) out.appeal_days = c.appeal_days;
  if (c.show_final_before_submit !== D.show_final_before_submit) out.show_final_before_submit = c.show_final_before_submit;
  for (const k of /** @type {const} */ (['sla_reviewer_days', 'sla_participant_days', 'sla_sponsor_days'])) if (c[k] !== D[k]) out[k] = c[k];
  if (c.change_requests !== D.change_requests) out.change_requests = c.change_requests;
  if (c.ai_suggest !== D.ai_suggest) out.ai_suggest = c.ai_suggest;
  if (c.second_opinion !== D.second_opinion) out.second_opinion = c.second_opinion;
  if (c.self_assessment !== D.self_assessment) out.self_assessment = c.self_assessment;
  if (c.review_days_announced !== D.review_days_announced) out.review_days_announced = c.review_days_announced;
  if (c.closing_for !== D.closing_for) out.closing_for = c.closing_for;
  return out;
}
export const SPONSOR_REQUIRED_AR = 'يشترط برنامجك راعيًا للمبادرة: اكتب بريد الراعي في بطاقة المبادرة';

// الوقت المستهدف لإعداد الوثيقة بالدقائق لكل مستوى (التصور 4.2)، وتحذير الإدارة إن تجاوزه docMinutes بأكثر من 20%
export const DOC_TARGET_MINUTES = Object.freeze({ beginner: 120, intermediate: 240, advanced: 480 });
export const DOC_TARGET_SLACK = 0.2;
/** @param {number} minutes @param {string} level */
export const docOverTarget = (minutes, level) => minutes > (DOC_TARGET_MINUTES[/** @type {keyof typeof DOC_TARGET_MINUTES} */ (level)] ?? Infinity) * (1 + DOC_TARGET_SLACK);

// ── معيار التقييم: أبعاد RUBRIC، كل منها من 1 إلى RUBRIC_MAX ──
// dimension: الإطار الذي يقيسه البعد؛ أبعاد الإطار الأولوي في مسار المشارك
// تُضاعف أوزانها، فيُقيَّم كل مسار بعدسته دون 27 معيارًا.
export const RUBRIC = [
  { key: 'strategy', dimension: 'impact', title: 'الاتساق الاستراتيجي',
    // الربط بهدف أعلى مثبت بمصدره شرط الدرجة العليا، من أي مصدر: استراتيجية جهة، أو خطة قطاع، أو رؤية وطنية، أو حاجة سوق (قرار المالك 2026-11-15)
    anchors: ['المشكلة عامة ولا رابط واضح بهدف أعلى', 'مشكلة محددة وربط عام بهدف أعلى', 'مشكلة بالأرقام وربط صريح بهدف أعلى وبدائل مقارنة', 'مسوغ مقنع لصاحب القرار: أرقام ومصادر، وهدف أعلى بنصه ومصدره، وبدائل بمعايير وتوصية مسببة'],
    levels: {
      beginner: ['المشكلة عامة بلا أرقام', 'مشكلة محددة بلا ربط بهدف أعلى', 'مشكلة بالأرقام وربط صريح بهدف أعلى', 'مشكلة بأرقام من مصدر معروف، وهدف أعلى بنصه ومصدره، وسبب واضح لماذا الآن'],
      advanced: ['المشكلة عامة ولا رابط بهدف أعلى', 'ربط بهدف أعلى وبدائل بلا معايير', 'بدائل بمعايير موزونة وتوصية مسببة', 'حالة استثمار تقنع صاحب القرار: أدلة بمصادرها، ومعايير موزونة، وتكلفة مقابل منفعة، وتوصية تصمد للنقد'],
    } },
  { key: 'planning', dimension: 'milestone', title: 'واقعية التخطيط',
    anchors: ['تجزئة ناقصة وجدول بلا منطق', 'تجزئة معقولة وجدول بتواريخ', 'تجزئة كاملة بقاعدة 100% وجدول باعتماديات وتكلفة بالحزم', 'خطة قابلة للتنفيذ غدًا: مسار حرج واحتياطي مبرر وتكلفة مطابقة للميزانية'],
    levels: {
      beginner: ['معالم بلا تواريخ أو بلا معايير تحقق', 'معالم بتواريخ وجدول بلا منطق', 'معالم من الأنواع الأربعة بمعايير تحقق، وجدول بتواريخ واعتماديات', 'خطة قابلة للتنفيذ غدًا: معالم قرار وقيمة بأصحابها، وجدول متسق مع مدة المبادرة'],
      advanced: ['تجزئة ناقصة وجدول بلا منطق', 'تجزئة كاملة وجدول بمسار حرج', 'مسار حرج واحتياطي مبرر وتكلفة مطابقة للميزانية', 'خطة تصمد للصدمة: سيناريو تأخير محسوب، واحتياطي مبرر بالمخاطر، وتكلفة تستردها منفعة مقيسة'],
    } },
  { key: 'value', dimension: 'impact', title: 'القيمة والدليل',
    anchors: ['منافع وصفية بلا مؤشرات', 'مؤشرات بلا خط أساس', 'مؤشرات بخط أساس ومستهدف ومصدر', 'سلسلة نتائج متماسكة وخطة أدلة تميّز المساهمة من الإسناد'],
    levels: {
      beginner: ['منافع وصفية بلا مؤشرات', 'مؤشرات بلا خط أساس', 'لكل منفعة مؤشر وخط أساس ومستهدف ومالك', 'منافع مميزة عن المخرجات، بمؤشرات قابلة للقياس وموعد تحقق واقعي'],
      advanced: ['منافع بلا خطة أدلة', 'خطة أدلة بلا تمييز للمساهمة', 'سلسلة نتائج متماسكة تميّز المساهمة من الإسناد', 'مستوى دليل مصرح به لكل مؤشر على سلّم الأدلة، يناسب حجم القرار المبني عليه'],
    } },
  { key: 'governance', dimension: 'leadership', title: 'الحوكمة والملكية',
    anchors: ['لا يتضح من يقرر', 'أدوار مذكورة دون مساءلة', 'مصفوفة مسؤوليات ومالك لكل منفعة وإيقاع قرار', 'حوكمة متناسبة مع الحجم ومساءلة واحدة لكل قرار، وملاك منافع بعد التسليم'],
    levels: {
      beginner: ['لا يتضح من يقرر', 'أدوار مذكورة دون مساءلة', 'مصفوفة مسؤوليات بمحاسب واحد لكل بند', 'من يقرر ماذا واضح لكل بند، والراعي ومالكو المنافع بعد التسليم معروفون'],
      advanced: ['لا يتضح من يقرر', 'مصفوفة بلا إيقاع قرار', 'إيقاع قرار وتصعيد وملاك منافع بعد التسليم', 'حوكمة متصلة بحوكمة البرنامج أو المحفظة، متناسبة مع الحجم، بمساءلة واحدة لكل قرار'],
    } },
  { key: 'risk', dimension: 'milestone', title: 'المخاطر والتغيير',
    anchors: ['مخاطر عامة بلا استجابة', 'مخاطر بمالكين', 'سجل مرتبط بالخطة واستجابات محددة وخطة تسليم', 'استباق للمخاطر الحرجة وخطة تغيير واستدامة تحمي المنافع بعد الإغلاق'],
    levels: {
      beginner: ['مخاطر عامة بلا استجابة', 'مخاطر بمالكين', 'لكل خطر مالك واستجابة محددة، وخطة تسليم لمن يشغّل بعد الإغلاق', 'مخاطر من واقع المبادرة لا عامة، وتسليم وتسلم يحمي المنافع بعد الإغلاق'],
      advanced: ['مخاطر عامة', 'سجل بمالكين واستجابات', 'استباق للمخاطر الحرجة بشهية مخاطرة معلنة وخطة تغيير', 'مخاطر وتغيير يُداران معًا: كسب المقاومين المؤثرين، وحماية المنافع بعد الإغلاق'],
    } },
  { key: 'leadership', dimension: 'leadership', title: 'النضج القيادي',
    anchors: ['وصف للعمل لا للقائد', 'تأمل عام', 'تأمل صادق بأمثلة وخطة تطوير مرتبطة', 'قصة تحول بدليل: ما تغيّر فيه هو، وما تغيّر بسببه'],
    levels: {
      // التأسيسي (تقرير خبراء الوثيقة، المرحلة 5، اعتمده المالك 2026-12-05): المستويان 3 و4 على ما تُظهره خطة التطوير قبل التنفيذ
      // (سلوك أسبوعي، ومصدر ملاحظات، ومن يبنيه ليقود بعده)، فلا يُطلب في التقديم الأول ما لا يُكتب إلا بعد التنفيذ.
      // «قصة التحول» فصل ختامي بعد الاعتماد (capstone-annexes.js) لا يغيّر الدرجة
      beginner: ['وصف للعمل لا للقائد', 'تأمل عام', 'تأمل صادق بأمثلة، وخطة تطوير بسلوك أسبوعي لأضعف جدارتين', 'خطة تطوير تُرى في العمل: سلوك أسبوعي لأضعف جدارتين، ومن يعطيك ملاحظات صادقة ومتى، ومن تبنيه ليقود بعدك وأي قرار تتركه له'],
      advanced: ['وصف للعمل لا للقائد', 'تأمل عام', 'قصة تحول بدليل وخطة تطوير مرتبطة', 'قصة تحول بدليل، ومن بنيته قائدًا في فريقك يقود بعدك'],
    },
    // برنامج يؤجل «قصة التحول» لكل المستويات (closing_for = all): المستويان 3 و4 على ما يُكتب قبل التنفيذ، كما في التأسيسي (قرار المالك 2026-12-22)
    closing: {
      intermediate: ['وصف للعمل لا للقائد', 'تأمل عام', 'تأمل صادق بأمثلة، وخطة تطوير مرتبطة بما تحتاجه المبادرة', 'خطة تطوير تُرى في العمل: سلوك محدد لكل جدارة، ومن يعطيك ملاحظات صادقة ومتى، ومن تبنيه ليقود بعدك وأي قرار تتركه له'],
      advanced: ['وصف للعمل لا للقائد', 'تأمل عام', 'تأمل صادق بأمثلة، وخطة تطوير لك ولمن حولك', 'خطة تبني قادة: من يقود بعدك في فريقك، وأي قرار تنقله إليه ومتى، وكيف تعرف أنه صار جاهزًا'],
    } },
];
// مراسي كل بعد بمستوى المشارك في إطاره: الدرجة 4 تعني إتقان المطلوب من
// مستواه، فلا يُحرم التأسيسي منها لحقول لا تظهر له. المتوسط هو المراسي الأصل.
// def: معيار البرنامج أو الدفعة المخصص (capstoneConfig().rubric)؛ بلا تخصيص فالأصل RUBRIC
export const rubricFor = (/** @type {any} */ levels, /** @type {any} */ def = null) => effectiveRubric(def, levels || null);
export const RUBRIC_MAX = 4;
// إقرار الأصالة عند التقديم (المرحلة هـ): سطر واحد، نصه هنا وحده للخادم والواجهة
export const AUTHENTICITY_AR = 'أقرّ بأن الوثيقة من عملي';
export const RUBRIC_MIN_CRITERIA = 4;
export const RUBRIC_MAX_CRITERIA = 6;
// أسماء المستويات الأربعة كما تُعرض للمشارك والمراجع (1 إلى RUBRIC_MAX): من السلّم الواحد (RUBRIC_SCALE في labels.js) وحده،
// فيرى الخبير والإدارة الأسماء نفسها (الوثيقة الحية، المرحلة صفر، قرار المالك 2026-12-03)
export const RUBRIC_LEVEL_NAMES_AR = Object.freeze(RUBRIC_SCALE.levels.map((l) => l.ar));
const RUBRIC_DIMS = ['milestone', 'impact', 'leadership'];
// معيار بلا إطار (حُفظ قبل اشتراط الإطار): يُقرأ تحت «عام» ولا يُضاعف وزنه، ولا يُعاد حفظه بلا إطار (cleanRubricDef الصارم)
export const GENERAL_DIM = 'general';

/**
 * المعيار النافذ: المصدر الواحد لكل من يقرأ المعيار (الدرجة، وحد المعيار، ومعيار الفصل، والرأي الآلي، والوثيقة، والإدارة والخبير).
 * src: إعداد الوثيقة النافذ (capstoneConfig أو capstoneSettingsFor، فيُقرأ منه rubric) أو قائمة المعيار المخصص نفسها أو null للأصل.
 * والإعداد كاملًا لا معياره وحده حيث تُعرض المراسي: closing_for = all يبدّل مراسي القيادة إلى ما يُكتب قبل التنفيذ. والمعيار المخصص كما كتبه صاحبه.
 * levels: مستويات المشارك، فتُختار مراسي كل بعد بمستوى إطاره؛ بلا levels يعود المعيار كما هو.
 * ما قُيِّم قبلُ يُقرأ من معياره المحفوظ في التقييم (capstone_assessments.rubric) لا من هنا.
 * @param {any} [src] @param {Record<string, string>|null} [levels] */
export function effectiveRubric(src = null, levels = undefined) {
  const def = Array.isArray(src) ? src : src && typeof src === 'object' ? src.rubric : null;
  const base = Array.isArray(def) && def.length
    ? def.map((r) => (RUBRIC_DIMS.includes(r?.dimension) ? r : { ...r, dimension: GENERAL_DIM }))
    : RUBRIC;
  if (levels === undefined) return base;
  const closing = !!src && !Array.isArray(src) && src.closing_for === 'all';
  return base.map(({ levels: by, closing: late, ...r }) => {
    const level = levels?.[r.dimension] || null;
    return { ...r, level, anchors: (closing && late?.[level]) || by?.[level] || r.anchors };
  });
}

/**
 * المعيار المخصص كما يُحفظ: 4 إلى 6 معايير، لكل منها عنوان وأربعة أوصاف سلوكية. null/فارغ = المعيار الأصل.
 * يرمي برسالة عربية عند الخطأ (الحفظ)، والقراءة تلتقطه فتعود للأصل.
 * strict (الحفظ): لكل معيار إطار من الثلاثة. القراءة غير صارمة فيبقى المحفوظ قبل الشرط عاملًا ويُقرأ بلا إطاره تحت «عام» (effectiveRubric)
 * @param {unknown} raw @param {{ strict?: boolean }} [opts] @returns {RubricCriterion[]|null}
 */
export function cleanRubricDef(raw, { strict = false } = {}) {
  if (raw == null || (Array.isArray(raw) && !raw.length)) return null;
  if (!Array.isArray(raw)) throw new Error('المعيار قائمة معايير');
  if (raw.length < RUBRIC_MIN_CRITERIA || raw.length > RUBRIC_MAX_CRITERIA) throw new Error(`المعيار من ${RUBRIC_MIN_CRITERIA} إلى ${RUBRIC_MAX_CRITERIA} معايير`);
  const seen = new Set();
  return raw.map((x, i) => {
    const title = String(x?.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!title) throw new Error(`اكتب عنوان المعيار ${i + 1}`);
    let key = String(x?.key ?? '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32) || `c${i + 1}`;
    while (seen.has(key)) key = `${key}_${i + 1}`;
    seen.add(key);
    const anchors = Array.isArray(x?.anchors) ? x.anchors.map((a) => String(a ?? '').replace(/\s+/g, ' ').trim().slice(0, 300)) : [];
    if (anchors.length !== RUBRIC_MAX || anchors.some((a) => !a)) throw new Error(`اكتب الأوصاف السلوكية الأربعة لمعيار «${title}»`);
    if (strict && !RUBRIC_DIMS.includes(x?.dimension)) throw new Error(`اختر إطار معيار «${title}»: كل معيار يقيس إطارًا من الثلاثة`);
    return { key, title, dimension: RUBRIC_DIMS.includes(x?.dimension) ? x.dimension : null, anchors };
  });
}
/** المعيار النافذ: المخصص أو الأصل @param {RubricCriterion[]|null|undefined} def */
export const rubricOf = (/** @type {any} */ def) => effectiveRubric(def);

// درجة المعيار من 100: كل بعد وزنه 1، وأبعاد الإطار الأولوي وزنها 2.
// priority هنا من rubricPriority (logic.js): null إذا تساوت المستويات الثلاثة،
// فلا يُضاعف وزن أي إطار.
export const PRIORITY_WEIGHT = 2;
/** @param {any} scores @param {string | null} [priority] @param {any} [def] */
export function rubricScore(scores, priority = null, def = null) {
  let got = 0, max = 0;
  for (const r of effectiveRubric(def)) {
    const s = Math.round(Number(scores?.[r.key]));
    if (!(s >= 1 && s <= RUBRIC_MAX)) return null;
    const w = r.dimension === priority ? PRIORITY_WEIGHT : 1;
    got += w * s; max += w * RUBRIC_MAX;
  }
  return Math.round((got / max) * 1000) / 10;
}

// معاينة أثر تعديل المعيار قبل الحفظ (محرر المعيار): لكل إطار (ومنه فصوله) ما أُضيف وما حُذف وما تغيّر من معاييره،
// وأوزان الدرجة لكل إطار أولوية ممكن (×PRIORITY_WEIGHT) وبلا أولوية. منطق خالص لا يحفظ شيئًا
/** @param {any} before @param {any} after */
export function rubricPreview(before, after) {
  const a = effectiveRubric(before), b = effectiveRubric(after);
  const dims = [...RUBRIC_DIMS, GENERAL_DIM];
  const same = (/** @type {any} */ x, /** @type {any} */ y) => x.title === y.title && x.dimension === y.dimension && JSON.stringify(x.anchors) === JSON.stringify(y.anchors);
  const byDim = dims.map((dimension) => {
    const was = a.filter((r) => r.dimension === dimension), now = b.filter((r) => r.dimension === dimension);
    const wasKeys = new Map(was.map((r) => [r.key, r]));
    const nowKeys = new Map(now.map((r) => [r.key, r]));
    return {
      dimension,
      added: now.filter((r) => !wasKeys.has(r.key)).map((r) => r.title),
      removed: was.filter((r) => !nowKeys.has(r.key)).map((r) => r.title),
      changed: now.filter((r) => wasKeys.has(r.key) && !same(wasKeys.get(r.key), r)).map((r) => r.title),
      count: now.length,
    };
  }).filter((d) => d.count || d.removed.length);
  const weights = [null, ...RUBRIC_DIMS].map((priority) => {
    const w = b.map((r) => (priority && r.dimension === priority ? PRIORITY_WEIGHT : 1));
    const total = w.reduce((x, y) => x + y, 0) || 1;
    return { priority, rows: b.map((r, i) => ({ key: r.key, title: r.title, dimension: r.dimension, weight: w[i], share: Math.round((w[i] / total) * 1000) / 10 })) };
  });
  return { dims: byDim, weights, changed: byDim.some((d) => d.added.length || d.removed.length || d.changed.length) };
}

// حد المعيار (P-04): أدنى مستوى في القرار الرسمي من capstones.scores (المكتوب مع capstones.score في التحديث نفسه)، بالمعيار النافذ.
// null بالشرط نفسه الذي تعيد به rubricScore القيمة null (مفتاح ناقص أو خارج المدى)، فلا حكم بالحد بلا مستويات كاملة.
// floor: المعايير بالمستوى الأول بمفاتيحها وعناوينها، لسبب الرسوب الذي يراه المشارك
/** @param {any} scores @param {any} [def] @returns {{ min_level: number|null, floor: { key: string, title: string }[] }} */
export const rubricMinLevel = (scores, def = null) => minLevelOf(scores, effectiveRubric(def));

// نسبة كل مستوى في درجة الوثيقة من المعادلة نفسها (rubricScore): بُعد واحد بمستوى n يساوي n من RUBRIC_MAX، أي 25 و50 و75 و100.
// المعادلة هي المصدر الواحد (قرار المالك 2026-12-03)، والسلّم المعروض للوثيقة مشتق منها فلا يفترقان. الدرجات المسجلة لا يُعاد حسابها
export const docLevelPct = (/** @type {number} */ n) => Math.round((n / RUBRIC_MAX) * 1000) / 10;
export const DOC_SCALE = Object.freeze(RUBRIC_SCALE.levels.map((l) => Object.freeze({ n: l.n, ar: l.ar, pct: docLevelPct(l.n) })));
// معرّف السلّم المحفوظ مع كل تقييم (capstone_assessments.scale): إصدار أسماء المستويات وصيغة النسبة الخطية
export const DOC_SCALE_ID = `${RUBRIC_SCALE.version}:linear`;
export const docScaleAr = () => `نسب مستويات الوثيقة: ${DOC_SCALE.map((l) => `${l.ar} ${l.pct}٪`).join('، ')}`;

// ── تأكيد القرار قبل إرساله: نص واحد للإدارة والخبير (تقرير خبراء الوثيقة، المرحلة 1) ──
// سؤال التأكيد لكل قرار، وسطور الملخص تحته: الدرجات لكل بُعد ومجموعها من 100 بمعادلة rubricScore نفسها، وما يصل المشارك.
// القرار لا يُختار سلفًا في أي من الشاشتين، فالمراجع يختاره صراحة ثم يرى ملخصه قبل الإرسال
export const DECISION_ASK_AR = Object.freeze({
  return: 'تُعاد الوثيقة للمشارك ليحسّنها بملاحظاتك، وتُحسب من جولات التحسين المتاحة له. متابعة؟',
  returnExceptional: 'إعادة استثنائية بعد استنفاد التحسين المتاح، ويُسجَّل سببها في سجل التدقيق. متابعة؟',
  returnSponsor: 'تُعاد الوثيقة للمشارك بعد ملاحظات الراعي، ولا تُحسب من التحسين المتاح. متابعة؟',
  accept: 'تُعتمد الوثيقة بقبولك ودرجتها: تُمنح نقاط الاعتماد ويُبلَّغ المشارك. والوثيقة دون العتبة في الصيغة المركّبة تبقى «مقيَّمة» حتى تنقضي مهلة إعادة التقديم ثم تُعتمد. متابعة؟',
  acceptNoSponsor: 'تُعتمد الوثيقة نهائيًا بقبولك، فلا راعٍ فعلي لها: تُمنح نقاط الاعتماد ويُبلَّغ المشارك بالبريد، ولا يُتراجع عن ذلك. متابعة؟',
  acceptWaive: 'تُعتمد الوثيقة نهائيًا دون تأييد الراعي: تُمنح نقاط الاعتماد ويُبلَّغ المشارك بالبريد، ولا يُتراجع عن ذلك. متابعة؟',
  acceptEndorse: 'تُقبل الوثيقة ويُرسل طلب التأييد إلى راعيها. متابعة؟',
  // من لا يعرف حال بريد الراعي (بوابة الخبير): القاعدة كما يطبقها الخادم
  acceptEndorseAny: 'تُقبل الوثيقة ويُرسل طلب التأييد إلى راعيها إن كان له بريد صحيح، وإلا تُعتمد بقبولك. متابعة؟',
});
/** سؤال تأكيد القبول. noSponsor: null حين لا يُعرف حال بريد الراعي
 * @param {{ endorse?: boolean, noSponsor?: boolean|null, waive?: string }} [o] */
export function acceptAskAr({ endorse = false, noSponsor = null, waive = '' } = {}) {
  if (!endorse) return DECISION_ASK_AR.accept;
  if (noSponsor === null) return DECISION_ASK_AR.acceptEndorseAny;
  return noSponsor ? DECISION_ASK_AR.acceptNoSponsor : waive ? DECISION_ASK_AR.acceptWaive : DECISION_ASK_AR.acceptEndorse;
}
const DECISION_NOTE_AR = Object.freeze({
  admin: { sent: 'خلاصتك تصل المشارك من فريق البرنامج.', none: 'لم تكتب خلاصة للمشارك.' },
  expert: { sent: 'ملاحظتك تصل المشارك.', none: 'لم تكتب ملاحظة للمشارك.' },
});
/** سطور ملخص القرار: «الدرجات: 4 من 4 أبعاد (…)، ومجموعها 72 من 100»، ثم ما يصل المشارك. بلا معيار (الإعادة في بوابة الخبير) لا سطر درجات
 * floor: حد المعيار نافذ في دفعة المشارك (pass.js passFloorOf)، فيُنبَّه المقرِّر قبل الإرسال إن كان في قراره معيار بالمستوى الأول. لا يمنع الحفظ
 * @param {{ rubric?: any[]|null, scores?: any, note?: string, priority?: string|null, by?: 'admin'|'expert', floor?: boolean }} o
 * @returns {(string|{ text: string, tone: 'warn' })[]} */
export function decisionSummaryAr({ rubric = null, scores = {}, note = '', priority = null, by = 'admin', floor = false }) {
  const lines = [];
  const def = Array.isArray(rubric) ? rubric : [];
  if (def.length) {
    const given = def.filter((r) => scores?.[r.key]);
    const total = given.length === def.length ? rubricScore(scores, priority, def) : null;
    lines.push(`الدرجات: ${given.length} من ${def.length} أبعاد${given.length ? ` (${given.map((r) => `${r.title} ${scores[r.key]}`).join('، ')})` : ''}${total != null ? `، ومجموعها ${Math.round(total)} من 100` : ''}`);
    if (floor && def.some((r) => Math.round(Number(scores?.[r.key])) === 1)) lines.push({ text: PASS_FLOOR_DECIDER_AR, tone: 'warn' });
  }
  const t = DECISION_NOTE_AR[by] || DECISION_NOTE_AR.admin;
  lines.push(String(note || '').trim() ? t.sent : { text: t.none, tone: 'warn' });
  return lines;
}

/** @param {any} scores @param {any} notes @param {any} [def] */
export function cleanRubric(scores, notes, def = null) {
  const s = {}, n = {};
  for (const r of rubricOf(def)) {
    const v = Math.round(Number(scores?.[r.key]));
    if (!(v >= 1 && v <= RUBRIC_MAX)) throw new Error(`قيّم بُعد «${r.title}» من 1 إلى ${RUBRIC_MAX}`);
    s[r.key] = v;
    const t = String(notes?.[r.key] ?? '').trim().slice(0, 1500);
    if (t) n[r.key] = t;
  }
  return { scores: s, notes: n };
}

// ── نتيجة القائد ──
// D05: لا حساب موازٍ هنا. النتيجة من التقييم الختامي وحده (computeFinal في final.js)، ومنها الشهادة.

// ── الفصول ──
// نماذج الوثيقة كما تخص المشارك: نماذج capstone_sort المتاحة بمستواه ونطاقه.
// kept (answeredModels): فصول كتب فيها قبل أن يُرفع مستواها، تبقى في وثيقته (قاعدة «لا فقد»)
// config: إعداد البرنامج (closing_for)، فيأتي الختاميان آخر الوثيقة لكل من يؤجَّلان له
/** @param {any[]} models @param {any} levels @param {any} scope @param {Set<string> | null} [kept] @param {any} [config] */
// الترتيب: capstone_sort ثم وحدات مستوى المشارك في كل إطار (doc-order.js docOrder، قرار المالك 2026-12-06)، والختاميان آخرها،
// فيصل d.sections مرتبًا كما يجمعه الخط، وتتفق الأرقام والشريط والسابق والتالي والتصدير. ترتيب لا بيانات: لا ترحيل ولا مفاتيح جديدة
export function capstoneModels(models, levels, scope, kept = null, config = null) {
  const sorted = modelsFor((models || []).filter((m) => m.capstone_sort != null), levels, scope, kept)
    .sort((a, b) => a.capstone_sort - b.capstone_sort);
  return docOrder(sorted, { key: (m) => m.key, level: (m) => levels?.[m.dimension], closing: (m) => isClosing(m.key, levels?.[m.dimension], config) })
    .map((m) => beginnerTitle(m, levels?.[m.dimension]));
}
/** عنوان الفصل بلغة التأسيسي (BEGINNER_CHAPTER_TITLES)، والنموذج كما هو لغيره */
export const beginnerTitle = (/** @type {any} */ m, /** @type {string | null | undefined} */ level) => (level === 'beginner' && BEGINNER_CHAPTER_TITLES[m?.key] ? { ...m, title_ar: BEGINNER_CHAPTER_TITLES[m.key] } : m);

// حقول نموذج للمشارك: بمستواه في بُعد النموذج ونطاقه، وحقول التعمق إن كان
// بُعد النموذج محور الأولوية في مساره. answers: إجاباته، فيبقى ما كتبه في حقل رُفع مستواه
// ظاهرًا غير مطلوب، ويصير الفصل الباقي بقاعدة «لا فقد» كله غير مطلوب
// since: أول اعتماد لمسار المشارك، فيُطلب منه ما صار مطلوبًا لمن بدأ بعد ترحيل (required_after)
export const modelFields = (/** @type {any} */ m, /** @type {any} */ levels, /** @type {any} */ scope, /** @type {string | null} */ priority = null, /** @type {any} */ answers = null, /** @type {string | null} */ since = null) =>
  fieldsFor(m.fields, levels?.[m.dimension], scope, !!priority && m.dimension === priority, answers, keptModel(m, levels), since);

// ── موقع الفصل من مستوى الوثيقة: للمستشار والمراجع (مصفوفة الوثيقة بحسب المستوى، المرحلة 4) ──
// لا قاعدة جديدة هنا: الموقع يُقرأ مما حسبته fieldsFor وsectionState وkeptModel، والمعيار من rubricFor نفسه.
//   required: في الفصل حقل مطلوب من المشارك بمستواه، فيُحسب في الجاهزية
//   optional: ظاهر له ولا حقل مطلوبًا فيه
//   kept: باقٍ بقاعدة «لا فقد»، كتب فيه قبل أن يُرفع مستواه عن مستواه
export const CHAPTER_STANDING_AR = Object.freeze({ required: 'مطلوب لمستواه', optional: 'اختياري لمستواه', kept: 'باقٍ مما كتبه قبل رفع مستواه' });
/** @param {{ kept?: boolean, counted?: boolean }} s kept: الفصل باقٍ بقاعدة «لا فقد» (keptModel)، counted: من sectionState */
export const chapterStanding = (s) => (s?.kept ? 'kept' : s?.counted === false ? 'optional' : 'required');
// معيار المستوى للفصل: أبعاد المعيار في إطار الفصل، بمرساة الدرجة العليا المكتوبة لمستوى المشارك فيه (إتقان المطلوب من مستواه)
// def: المعيار النافذ للدفعة (effectiveRubric)، فلا يرى المستشار والمشارك المعيار الأصل وقد خُصّص. anchors: مراسيه الأربع بمستواه
/** @param {string} dimension @param {Record<string, string>} levels @param {any} [def] */
export const levelCriteria = (dimension, levels, def = null) => effectiveRubric(def, levels || null).filter((r) => r.dimension === dimension)
  .map((r) => ({ key: r.key, title: r.title, dimension: r.dimension, anchor: r.anchors[RUBRIC_MAX - 1], anchors: r.anchors }));
// موقع الفصل كاملًا كما يقرؤه المستشار: مستوى المشارك في إطار الفصل، وموقعه، وعدد حقوله الباقية بقاعدة «لا فقد»، ومعياره
/** @param {any} model @param {any[]} fields @param {any} state @param {Record<string, string>} content مستويات المحتوى (بها تُحسب الحقول) @param {Record<string, string>} levels مستويات المشارك (بها يُقرأ المعيار) @param {any} [def] المعيار النافذ */
export function chapterLevel(model, fields, state, content, levels, def = null) {
  const kept = keptModel(model, content);
  return {
    level: content?.[model.dimension] || null,
    standing: chapterStanding({ kept, counted: state?.counted }),
    kept_fields: kept ? 0 : (fields || []).filter((f) => f.kept).length,
    criteria: levelCriteria(model.dimension, levels, def),
  };
}

// ملحق المراجع (المرحلة 24): لكل إطار مستواه ومعياره مرة واحدة (frameworks)، ولكل فصل مرجع لإطاره (dimension) وموقعه وعدد حقوله الباقية.
// المعيار يتبع الإطار لا الفصل، فلا يُنسخ في كل فصل. مصدره levelCriteria وحده (عبر chapterLevel)
// live: الوثيقة معتمدة تُعرض من لقطتها، والملحق من حالتها الآن
/** @param {any} d حالة الوثيقة (capstoneState) @param {boolean} [live] */
export function levelsView(d, live = false) {
  const frameworks = []; const seen = new Map();
  const chapters = (d?.sections || []).map((/** @type {any} */ s) => {
    const dimension = s.model.dimension || null;
    if (dimension && !seen.has(dimension)) {
      const fw = { dimension, level: s.chapter?.level || null, criteria: s.chapter?.criteria || [] };
      seen.set(dimension, fw); frameworks.push(fw);
    }
    return { key: s.model.key, title: s.model.title_ar, dimension, standing: s.chapter?.standing || null, kept_fields: s.chapter?.kept_fields || 0 };
  });
  // معايير بلا إطار (محفوظة قبل اشتراطه) تظهر تحت «عام» مرة واحدة، من مصدر الفصول نفسه (general_criteria في البناء)،
  // ولا تُحسب من الإعداد الحالي إلا لحالة حية، فلا يخلط ملحق من لقطة معايير الفصول المحفوظة بمعيار عام حالي
  const general = Array.isArray(d?.general_criteria) ? d.general_criteria : live ? levelCriteria(GENERAL_DIM, d?.levels || null, d?.cfg || null) : [];
  if (general.length) frameworks.push({ dimension: GENERAL_DIM, level: null, criteria: general });
  return { level: overallLevel(d?.levels), live, frameworks, chapters };
}

// ── تخفيف القراءة للتأسيسي: فصلان قصيران في صفحة عرض واحدة (المصفوفة، «ملاحظة صادقة»، المرحلة 5) ──
// عرض وحده: لا يمس البيانات ولا الجاهزية ولا الاكتمال ولا الأسئلة العشرة، فكل حقل يُطبع بعنوانه في الصفحة المجمّعة.
// الفصل التابع ينضم إلى أصله حين يكون كلاهما في الوثيقة بمستوى التأسيسي في إطارهما.
export const DISPLAY_PAIRS = Object.freeze([
  { host: 'benefits-register', joins: 'evidence-plan' },   // المنافع وسطر «كيف ستعرف أنك نجحت؟»
  { host: 'milestone-register', joins: 'schedule' },       // المعالم والجدول الزمني
  // تخفيف وثيقة المبادرة للتأسيسي، المرحلة 4 (التصور §5 البند 6): الوثيقة في 8 صفحات دون حذف فصل
  { host: 'options-analysis', joins: 'theory-of-change' }, // المبرر مع نظرية التغيير
  { host: 'cost-plan', joins: 'raid' },                    // المخاطر مع الموارد
  { host: 'change-sustain', joins: 'transformation-story' }, // التغيير والاستدامة مع قصة التحول
]);
/**
 * يحسبه الخادم وحده (docFor) من مستويات المحتوى: مفتاح التابع ← مفتاح أصله، حين يكون الفصلان في الوثيقة بمستوى التأسيسي في إطارهما.
 * لا يُرسل المستوى في الوثيقة: يصل القالب تلميح محايد على التابع (joins: مفتاح أصله) وحده.
 * @param {{ key: string, dimension: string }[]} sections @param {Record<string, string>} content
 */
export function displayJoins(sections, content) {
  const list = sections || [];
  const at = (/** @type {string} */ k) => list.find((s) => s.key === k);
  const light = (/** @type {any} */ s) => content?.[s.dimension] === 'beginner';
  /** @type {Record<string, string>} */
  const out = {};
  for (const p of DISPLAY_PAIRS) {
    const h = at(p.host), j = at(p.joins);
    if (h && j && light(h) && light(j)) out[p.joins] = p.host;
  }
  return out;
}
/**
 * صفحات العرض من فصول الوثيقة بترتيبها: كل صفحة [الفصل] أو [الأصل، التابع]، بتلميح joins وحده.
 * اللقطة المعتمدة قبل هذا التغيير لا تحمل التلميح فتبقى بتخطيطها المعتمد (قرار 2026-11-25). الترقيم للصفحة.
 * @param {any[]} sections
 */
export function displayPages(sections) {
  const list = sections || [];
  const keys = new Set(list.map((s) => s.key));
  const joined = (/** @type {any} */ s) => DISPLAY_PAIRS.some((p) => p.joins === s.key && p.host === s.joins) && keys.has(s.joins);
  /** @type {any[][]} */
  const pages = [];
  for (const s of list) {
    if (joined(s)) continue;
    const partner = list.find((j) => joined(j) && j.joins === s.key);
    pages.push(partner ? [s, partner] : [s]);
  }
  return pages;
}
// رقم صفحة الفصل في الوثيقة بعد التجميع، ليحيل إليه ما يذكر الفصل برقمه (مسوّغات المبادرة). 0 لفصل غائب
export const pageNumberOf = (/** @type {any[][]} */ pages, /** @type {string} */ key) => pages.findIndex((p) => p.some((s) => s.key === key)) + 1;

// مشروع المسار التطبيقي من مصدره الوحيد: فصول الوثيقة نفسها بمستوى المشارك
// ونطاقه، وما يتعمق فيه منها بمحور أولويته. لا نص يُكتب يدويًا لكل مسار.
const chaptersWord = (n) => (n === 1 ? 'فصل واحد' : n === 2 ? 'فصلين' : n <= 10 ? `${n} فصول` : `${n} فصلًا`);
/** @param {any[]} models @param {any} levels @param {any} scope @param {any} priority @param {Set<string> | null} [kept] @param {any} [config] إعداد البرنامج */
export function trackProject(models, levels, scope, priority, kept = null, config = null) {
  const mine = capstoneModels(models, levels, scope, kept, config);
  if (!mine.length) return null;
  // الفصلان الختاميان (لمن يؤجَّلان له، isClosing) يُعدّان منفصلين عن فصول الوثيقة الأساسية، فيتفق العدد في الواجهة كلها
  const closing = mine.filter((m) => isClosing(m.key, levels?.[m.dimension], config));
  const core = mine.filter((m) => !closing.includes(m));
  const deep = core.filter((m) => m.dimension === priority).map((m) => m.title_ar);
  const where = scope ? ` على مستوى ${SCOPE_TITLES[scope]}` : '';
  const text = `وثيقة مبادرة تقودها${where}، يؤيدها راعيها، في ${chaptersWord(core.length)}`
    + (closing.length ? (closing.length === 1 ? ' وفصل ختامي بعد التنفيذ' : ` و${closing.length === 2 ? 'فصلين ختاميين' : `${closing.length} فصول ختامية`} بعد التنفيذ`) : '')
    + (deep.length ? `، وتتعمق فيها بحسب مسارك: ${deep.join('، ')}.` : '.');
  return { chapters: core.length, closing: closing.length, deep, text };
}

// الحقول المربوطة تأخذ قيمتها من المصدر وتُقفل، فلا تُكتب مرتين. src: اسم المبادرة نصًا (الصيغة الأولى)،
// أو مصادر البطاقة كلها { initiative, objective } (charterBinds)، فيُقرأ الهدف من «الهدف الأكبر» للتأسيسي (م3)
/** @param {any[]} fields @param {any} answers @param {string | null | { initiative?: string | null, objective?: string | null, sponsor?: string | null }} src */
export function bindAnswers(fields, answers, src) {
  const out = { ...(answers || {}) };
  /** @type {Record<string, any>} */
  const from = src && typeof src === 'object' ? src : { initiative: src };
  // keep: ما كتبه المشارك قبل الربط يبقى كما هو ولا يُستبدل (اتفاق التعلم)، والواجهة تعرض المصدر بجانبه
  for (const f of fields || []) if (f.bind && from[f.bind] && !(f.keep && String(out[f.key] ?? '').trim())) out[f.key] = from[f.bind];
  return out;
}
// مصادر الربط من إجابات البطاقة: اسم المبادرة وهدفها الأكبر. مصدر واحد للخادم (الوثيقة وحفظ النموذج) والاختبارات
/** @param {any} charterAnswers */
// sponsor: الراعي كما كتبه في البطاقة (اسمه أو منصبه)، يعرضه اتفاق التعلم للقراءة. بريده لا يُنقل
export const charterBinds = (charterAnswers) => ({ initiative: initiativeOf(charterAnswers), objective: String(charterAnswers?.objective || '').trim() || null,
  sponsor: String(charterAnswers?.sponsor || '').trim().slice(0, 300) || null });

// اسم المبادرة من مصدره الوحيد: حقل title في بطاقة المبادرة
export const initiativeOf = (charterAnswers) => String(charterAnswers?.title || '').trim() || null;

// D18: الوثيقة كما تصل الجهة أو راعي المبادرة: ملف تعريفها (ومستواها العام في اللقطات القديمة) ومسارها (بمحور أولويته) مشتقان من المستويات،
// فلا يبقيان إلا بموافقة المشارك، ومع صلاحية المستويات حين يطّلع منسق الجهة
// وبلا إذن تُحذف دفاعًا أي إشارة مستوى في الفصول: level، وتلميح التجميع joins (لا يجمع إلا التأسيسي، فيدل عليه)
// وملحق المراجع (review_levels) لا يعبر هذا الحد أبدًا، بإذن أو بغيره (المرحلة 21): هو للمستشار والخبير والإدارة وحدهم
export const withoutReviewLevels = (/** @type {any} */ doc) => {
  if (!doc || typeof doc !== 'object' || !('review_levels' in doc)) return doc;
  const { review_levels: _r, ...rest } = doc;
  return rest;
};
export const docLevelsFor = (/** @type {any} */ doc, /** @type {boolean} */ show) => {
  const d = withoutReviewLevels(doc);
  return show || !d?.meta ? d : {
    ...d, meta: { ...d.meta, level: null, profile: null, track: null },
    sections: Array.isArray(d.sections) ? d.sections.map((/** @type {any} */ x) => { const { level: _l, joins: _j, closing: _c, deferred: _d, opens_at: _o, ...rest } = x || {}; return rest; }) : d.sections,
  };
};

import { depAr, scheduleOf } from './schedule.js';

export const norm = (t) => String(t || '').replace(/\(.*?\)/g, '').replace(/[ًٌٍَُِّْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
const SYNONYMS = [['الخطر', 'البند', 'الوصف'], ['الاجراء', 'الاستجابه', 'التدخل'], ['المسؤول', 'المالك'], ['المؤشر', 'المقياس']].map((g) => g.map(norm));
// أقرب عمود في المصدر لعمود الهدف: نفس الاسم، أو اسم يحتوي الآخر
function columnMap(target, source) {
  const s = source.map(norm);
  return target.map((c) => {
    const t = norm(c);
    let i = s.indexOf(t);
    if (i < 0) i = s.findIndex((x) => x && t && (x.includes(t) || t.includes(x)));
    if (i < 0) {
      const head = t.split(' ')[0];
      i = s.findIndex((x) => x.split(' ')[0] === head);
    }
    // أسماء مختلفة للمعنى نفسه بين النماذج: «الخطر» في البوابة هو «الوصف» في السجل
    if (i < 0) {
      const g = SYNONYMS.find((w) => w.some((x) => t.startsWith(x)));
      if (g) i = s.findIndex((x) => g.some((y) => x.startsWith(y)));
    }
    return i;
  });
}

// صفوف مستوردة من جدول نموذج آخر إلى أعمدة هذا الجدول (لقطة يعدّلها المشارك)
export function importRows(targetCols, sourceCols, rows, filter = null) {
  const map = columnMap(targetCols || [], sourceCols || []);
  return (Array.isArray(rows) ? rows : [])
    .filter((r) => Array.isArray(r) && String(r[0] || '').trim())
    .filter((r) => !filter || filter(r))
    .map((r) => map.map((i) => (i >= 0 ? String(r[i] ?? '') : '')));
}

// ── قراءة الجداول بدلالة أعمدتها ──
// الإدارة قد تعيد صياغة الأعمدة، فالعمود يُعرف بكلمة دالة لا بموضعه
function table(model, answers, fieldKey) {
  const f = (model?.fields || []).find((x) => x.key === fieldKey && x.type === 'table');
  if (!f) return null;
  const rows = (Array.isArray(answers?.[fieldKey]) ? answers[fieldKey] : []).filter((r) => Array.isArray(r) && r.some((c) => String(c || '').trim()));
  // أعمدة المشارك المطلوبة وحدها (cols_req للتأسيسي، beginnerColumns): الفحص لا يقرأ عمودًا مخفيًا عنه ولا يحجب به،
  // ولو كتب فيه قبل التخفيف (يبقى ظاهرًا غير مطلوب). الأسماء المخزنة هي التي تُقرأ، لا عناوين العرض
  const req = Array.isArray(f.cols_req) ? f.cols_req : null;
  const columns = (f.columns || []).map((c, i) => (!req || req.includes(i) ? c : ''));
  const cols = columns.map(norm);
  const col = (...words) => cols.findIndex((c) => c && words.some((w) => c.includes(norm(w))));
  return { rows, col, columns, cell: (r, i) => (i >= 0 ? String(r[i] ?? '').trim() : '') };
}

export function parseNumber(v) {
  const s = latinDigits(v).replace(/[٬,\s]/g, '').replace('٫', '.').replace(/[^\d.-]/g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

// تاريخ بصيغة 2026-03-15 أو 15/3/2026، وإلا null
export function parseDate(v) {
  const s = latinDigits(v).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1]);
  return null;
}
// ── الزمن النسبي (تصور موائمة سفراء والزمن النسبي، المرحلة 1، اعتمده المالك 2026-11-24) ──
// الخلية الزمنية تُقرأ بصيغتيها: تاريخ (كما كان) أو «الأسبوع 3». الأسبوع يُحسب من مرساة واحدة (تاريخ البدء)،
// فبدايته أول يومه ونهايته آخر يوم فيه. بلا مرساة لا يصير الأسبوع تاريخًا، إلا بمرساة افتراضية (virtual)
// لمقارنة الصفوف ببعضها (الترتيب والمدد والاعتماديات) دون ادعاء تاريخ. التاريخ المكتوب يُقرأ كما هو دائمًا.
export const VIRTUAL_ANCHOR = Date.UTC(2000, 0, 3);
// والمدى «الأسبوع 3–5» يُقرأ ببدايته (أداة الموعد في Models.jsx تكتبه)
const WEEK_RE = /^(?:ال)?(?:أسبوع|اسبوع|week|wk|w)\s*[:.]?\s*(\d{1,3})(?:\s*[-–—]\s*\d{1,3})?$/i;
/** رقم الأسبوع (1 فأكثر) إن كتبت الخلية «الأسبوع 3»، وإلا null */
export function weekOf(v) {
  const m = latinDigits(v).trim().match(WEEK_RE);
  const n = m ? +m[1] : 0;
  return n >= 1 ? n : null;
}
/** @param {any} v @param {{ anchor?: number|null, edge?: 'start'|'end', virtual?: boolean }} [o] */
export function parseWhen(v, { anchor = null, edge = 'start', virtual = false } = {}) {
  const d = parseDate(v ?? '');
  if (d != null) return d;
  const w = weekOf(v ?? '');
  const base = anchor ?? (virtual ? VIRTUAL_ANCHOR : null);
  if (w == null || base == null) return null;
  return base + ((w - 1) * 7 + (edge === 'end' ? 6 : 0)) * 864e5;
}
// موضع زمني للعرض: تاريخ حقيقي بصيغته العربية، أو «الأسبوع N» إن كان من المرساة الافتراضية (بلا تاريخ بدء)
export const isVirtual = (ts) => ts != null && ts < Date.UTC(2001, 0, 1);
export const whenAr = (ts) => (ts == null ? '' : isVirtual(ts) ? `الأسبوع ${Math.floor((ts - VIRTUAL_ANCHOR) / (7 * 864e5)) + 1}` : dateAr(new Date(ts).toISOString().slice(0, 10)));
// مرساة الأسابيع من بداية الدفعة (cohorts.starts_on، نوع المبادرة 6.4): «الأسبوع 3» يوافق تاريخ أول يومه، للعرض وحده بجانب الرقم.
// بلا بداية معروفة أو بقيمة ليست أسبوعًا: null، فيبقى الرقم وحده. المخزن لا يتغير (الأسبوع هو الأصل)
/** @param {unknown} v @param {unknown} startsOn */
export function weekAnchorAr(v, startsOn) {
  const t = parseDate(String(startsOn ?? '').slice(0, 10));
  if (t == null || weekOf(String(v ?? '')) == null) return null;
  const ts = parseWhen(String(v), { anchor: t });
  return ts == null ? null : dateAr(new Date(ts).toISOString().slice(0, 10));
}
// التاريخ كما يقرؤه الراعي: «1 مارس 2027» بالتقويم الميلادي وأرقام لاتينية كبقية المنصة، لا 2027-03-01 خامًا
// يتقلب ترتيبه في السطر العربي (links-expert-7). ما لا يُفهم تاريخًا يُعرض كما كُتب
// والطابع الزمني الكامل (2026-12-11T11:37:36.966+00:00 من أعمدة timestamptz) يُقرأ بيومه في توقيت الرياض لا خامًا
// ولا بيومه في UTC (قرار يُتخذ 01:00 بالرياض لا يُنسب لليوم السابق). التاريخ وحده يبقى كما كان (ملاحظة الخبير N12)
const ISO_TS = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/;
const RIYADH = 'Asia/Riyadh';
/** طابع زمني كامل صالح أو null @param {unknown} v */
function stampOf(v) {
  const s = String(v ?? '').trim();
  if (!ISO_TS.test(s)) return null;
  const t = Date.parse(s.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00'));
  return Number.isFinite(t) ? t : null;
}
export function dateAr(v) {
  const ts = parseDate(v ?? '');
  if (ts != null) return new Date(ts).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
  const at = stampOf(v);
  return at == null ? String(v ?? '') : new Date(at).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { timeZone: RIYADH, day: 'numeric', month: 'long', year: 'numeric' });
}
// اليوم والساعة معًا لما يهم فيه الوقت («قُدّمت 11 ديسمبر 2026، 2:37 م») بتوقيت الرياض. التاريخ وحده يُقرأ بيومه
/** @param {unknown} v */
export function dateTimeAr(v) {
  const at = stampOf(v);
  if (at == null) return dateAr(v);
  const d = new Date(at);
  const day = d.toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { timeZone: RIYADH, day: 'numeric', month: 'long', year: 'numeric' });
  const time = d.toLocaleTimeString('ar-SA-u-ca-gregory-nu-latn', { timeZone: RIYADH, hour: 'numeric', minute: '2-digit' });
  return `${day}، ${time}`;
}

const codeOf = (v) => String(v || '').trim().replace(/\s+/g, '').toUpperCase();
// رمز في أول الخلية قبل اسم الحزمة («1.1 رحلة المستفيد»)، كما يكتبه المشارك حين يُطلب منه «الرمز أو الاسم»
const leadCode = (v) => codeOf(String(v || '').trim().split(/\s+/)[0]);
const listCodes = (v) => String(v || '').split(/[،,;\s]+/).map(codeOf).filter(Boolean);

// تكلفة صف: الإجمالي إن كُتب، وإلا الكمية × سعر الوحدة
function rowCost(t, r) {
  const total = parseNumber(t.cell(r, t.col('الإجمالي', 'المجموع')));
  if (total != null) return total;
  const q = parseNumber(t.cell(r, t.col('الكمية'))), u = parseNumber(t.cell(r, t.col('سعر الوحدة', 'السعر')));
  return q != null && u != null ? q * u : null;
}

export function costSummary(model, answers) {
  const t = table(model, answers, 'items');
  if (!t) return null;
  const code = t.col('رمز', 'الحزمة');
  const by = {};
  let total = 0;
  for (const r of t.rows) {
    const c = rowCost(t, r) || 0;
    total += c;
    const k = codeOf(t.cell(r, code)) || '—';
    by[k] = (by[k] || 0) + c;
  }
  // الاحتياطي من المتوسط (مصفوفة الوثيقة بحسب المستوى): لا يُحسب إن لم يكن حقله من حقول المشارك
  const contingency = model?.fields && !model.fields.some((f) => f.key === 'contingency') ? null : parseNumber(answers?.contingency);
  const envelope = parseNumber(answers?.envelope);
  const pct = contingency != null && contingency > 0 && contingency <= 50 ? contingency : 0;
  return { total, by, contingency: pct, withContingency: Math.round(total * (1 + pct / 100)), envelope };
}

// ── محرك الاتساق: الفصول تتحدث مع بعضها ──
// ctx: { scope, models: { key: model }, answers: { key: answers } }
// كل فحص يطبَّق متى وُجد فصلاه في وثيقة المشارك، وإلا يُتجاوز.
// فحوص حاجبة: لا تُسلَّم وثيقة تخالفها مهما بلغت الجاهزية. هي ما يجعل المبادرة قابلة للاعتماد
// في أي جهة: راعٍ حقيقي، ومحاسب واحد، وتكلفة ضمن الميزانية، ومنفعة لها مالك، وخطر عالٍ له مالك.
// حدود شدة الخطر (الاحتمال × الأثر من 1 إلى 5): مصدر واحد للفحص وخريطة المخاطر وحالة العمل
// عنوان التكلفة: «مع الاحتياطي» حين يكون للوثيقة احتياطي فقط، فلا تقول وثيقة التأسيسي «مع احتياطي 0%»
export const costLabel = (/** @type {any} */ cost) => (cost?.contingency ? 'التكلفة مع الاحتياطي' : 'التكلفة');
export const RISK_HIGH = 12, RISK_MID = 6;
export const BLOCKING = new Set(CAPSTONE_DEFAULTS.blocking);
// فصل كل فحص مانع: يصير تنبيهًا لمن مستواه تأسيسي في إطار فصله، ويبقى مانعًا للمتوسط والاحترافي (قرار المالك، تصور الوثيقة الموحد 4.4، م3)
export const BLOCKING_MODEL = Object.freeze({ 'raci-a': 'governance', 'cost-envelope': 'cost-plan', 'benefit-owner': 'benefits-register', 'risk-owner': 'raid' });
// إطار كل فحص (تصور لوحة الفجوات م2): مصدر واحد يربط الفحص بأبعاد المعيار التي تقيس إطاره، فالفحص الفاشل فجوة في معايير ذلك
// الإطار. يمتد BLOCKING_MODEL (فحص ← فصل) إلى كل الفحوص بإطار فصلها الذي يقرؤه. فحص بلا إطار هنا لا يُنسب إلى معيار
export const CHECK_DIMENSION = Object.freeze({
  sponsor: 'impact', 'do-nothing': 'impact', 'benefit-owner': 'impact', evidence: 'impact',
  'raci-cover': 'leadership', 'raci-a': 'leadership',
  'wbs-owner': 'milestone', 'cost-cover': 'milestone', 'cost-envelope': 'milestone', dates: 'milestone', deps: 'milestone',
  'dep-cycle': 'milestone', 'dep-logic': 'milestone', window: 'milestone', 'critical-window': 'milestone',
  'risk-owner': 'milestone', 'risk-response': 'milestone', 'risk-link': 'milestone', procurement: 'milestone',
  tranches: 'milestone', weights: 'milestone',
});
// الأدوار التي تُقيِّم مستقلة: لا ترى إلا البنية ودرجتها هي، فلا درجة سابقة ولا رأي آلي (تقييم مستقل)
const BLIND_ROLES = new Set(['blind', 'second', 'panel']);
const SCORE_STATUS = (n) => (n >= 3 ? 'complete' : n === 2 ? 'partial' : 'gap');
/**
 * حالة كل معيار تقييم في لوحة الفجوات (تصور لوحة الفجوات م2): دالة خالصة يقرؤها الخبير والإدارة والتصدير.
 * الترتيب (أول إشارة متاحة للدور تحسم): 1) درجة يراها الدور (≥3 مكتمل، 2 جزئي، 1 فجوة)؛ 2) التقدير الآلي للمقرِّر والإدارة
 * والوثيقة عند المراجعة؛ 3) البنية وحدها: فحص فاشل في الإطار أو حقول مطلوبة ناقصة في فصوله ← فجوة، وكلها حاضرة ← «مستوفى شكليًا»
 * لا «مكتمل» (البنية تثبت الفجوة ولا تثبت الجودة)؛ 4) وإلا «لم يُقيَّم». فصل مسودة غير معروض لا يُحكم عليه بفجوة.
 * @param {{ key: string, title?: string, dimension?: string|null }[]} criteria المعيار (doc.rubric أو معايير review_levels)
 * @param {{ scores?: Record<string, number>|null, own?: Record<string, number>|null, ai?: { scores?: Record<string, number>, confidence?: any }|null,
 *   checks?: { key: string, ok: boolean, title?: string, detail?: string|null }[], sections?: { key: string, dimension?: string|null, draft_hidden?: boolean,
 *   optional?: boolean, gap?: { complete: boolean|null, missing: string[], missing_keys?: (string|null)[] }|null, title?: string }[], status?: string|null }} [signals]
 * @param {'admin'|'decider'|'blind'|'second'|'panel'|'viewer'} [role]
 * @returns {{ key: string, title: string, dimension: string|null, status: string, label: string, basis: string, basis_ar: string, confidence?: any, gaps: string[], evidence: { section: string, field: string|null, key?: string|null, check?: string, gap?: string }[] }[]}
 */
export function criterionStatus(criteria, signals = {}, role = 'viewer') {
  const sg = signals || {};
  const approved = sg.status === 'approved';
  const blind = BLIND_ROLES.has(role);
  const valid = (v) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= RUBRIC_MAX ? n : null; };
  // الدرجة المحفوظة: للإدارة والمقرِّر، وللجميع بعد الاعتماد (اللقطة المعتمدة بدرجاتها). المستقل يرى درجته هو وحدها قبل ذلك
  const stored = !blind || approved ? sg.scores || null : null;
  const aiOn = (role === 'admin' || role === 'decider') && sg.status === 'submitted' && sg.ai?.scores;
  const out = [];
  for (const c of Array.isArray(criteria) ? criteria : []) {
    if (!c?.key) continue;
    const dim = c.dimension || null;
    const base = { key: c.key, title: c.title || '', dimension: dim };
    const done = (status, basis, extra = {}) => out.push({ ...base, status, label: CRITERION_STATUS_AR[status], basis, basis_ar: CRITERION_BASIS_AR[basis], gaps: [], evidence: [], ...extra });
    const own = valid(sg.own?.[c.key]);
    if (own != null) { done(SCORE_STATUS(own), 'own', { score: own }); continue; }
    const sc = valid(stored?.[c.key]);
    if (sc != null) { done(SCORE_STATUS(sc), 'score', { score: sc }); continue; }
    const ai = aiOn ? valid(sg.ai.scores[c.key]) : null;
    if (ai != null) { done(SCORE_STATUS(ai), 'ai', { score: ai, confidence: sg.ai.confidence ?? null }); continue; }
    // البنية: فصول إطار المعيار وفحوصه. المعيار بلا إطار (عام) لا بنية له، فلا يُستنتج له شيء
    const secs = dim && dim !== GENERAL_DIM ? (sg.sections || []).filter((s) => s?.dimension === dim) : [];
    const checks = dim && dim !== GENERAL_DIM ? (sg.checks || []).filter((x) => x && CHECK_DIMENSION[/** @type {keyof typeof CHECK_DIMENSION} */ (x.key)] === dim) : [];
    if (!secs.length && !checks.length) { done('unassessed', 'none'); continue; }
    const shown = secs.filter((s) => !s.draft_hidden);
    // فحص يقرأ فصلًا مسودة مخفية لا يُحكم به: لا فجوة من عمل لم يُقدَّم
    const hiddenKeys = new Set((sg.sections || []).filter((s) => s?.draft_hidden).map((s) => s.key));
    const fromHidden = (x) => (CHECK_CHAPTERS[/** @type {keyof typeof CHECK_CHAPTERS} */ (x.key)] || []).some((k) => hiddenKeys.has(k));
    const visibleChecks = checks.filter((x) => !fromHidden(x));
    const hidden = secs.length - shown.length + (checks.length - visibleChecks.length);
    const gaps = [], evidence = [];
    // الفحص المخفق دليل يقود إلى أول فصل ظاهر يُصلح فيه (CHECK_CHAPTERS)، فيصير رابطًا في اللوحة كالحقل الناقص
    const shownKeys = new Set(shown.map((s) => s.key));
    for (const x of visibleChecks) if (!x.ok) {
      const text = x.detail || x.title || x.key;
      gaps.push(text);
      const sec = (CHECK_CHAPTERS[/** @type {keyof typeof CHECK_CHAPTERS} */ (x.key)] || []).find((k) => shownKeys.has(k));
      if (sec) evidence.push({ section: sec, field: null, check: x.key, gap: text });
    }
    // الدليل يحمل مفتاح الحقل مع اسمه (missing_keys بالترتيب نفسه)، فتقفز اللوحة بالمفتاح أولًا (docTarget)
    for (const s of shown) (s.gap?.complete === false && !s.optional ? s.gap.missing || [] : []).forEach((f, i) => {
      gaps.push(`${s.title || s.key}: ${f}`); evidence.push({ section: s.key, field: f, key: s.gap.missing_keys?.[i] ?? null });
    });
    if (gaps.length) { done('gap', 'structure', { gaps, evidence }); continue; }
    // لا فجوة ظاهرة لكن فصل مخفي: لا يُدّعى الاستيفاء
    if (hidden) { done('draft_hidden', 'draft'); continue; }
    // اكتمال بنية لا يُعرف (gap غائب) لا يُعدّ استيفاءً
    if (shown.some((s) => !s.optional && s.gap?.complete !== true)) { done('unassessed', 'none'); continue; }
    done('formal', 'structure');
  }
  return out;
}
/** خلاصة الحالات لرأس اللوحة: { complete, partial, gap, formal, unassessed, draft_hidden } @param {{ status: string }[]} rows */
export const criterionTally = (rows) => (rows || []).reduce((a, r) => ({ ...a, [r.status]: (a[r.status] || 0) + 1 }),
  /** @type {Record<string, number>} */ ({ complete: 0, partial: 0, gap: 0, formal: 0, unassessed: 0, draft_hidden: 0 }));
/**
 * ما ينقص كل فصل (تصور لوحة الفجوات م3): { [key]: { complete, missing: [أسماء الحقول] } } من البناء (build) وحده.
 * @param {{ model: { key: string }, state: { complete: boolean, missing: string[] } }[]} sections
 */
export const chapterGaps = (sections) => Object.fromEntries((sections || []).filter((s) => s?.model?.key)
  .map((s) => [s.model.key, { complete: !!s.state?.complete, missing: [...(s.state?.missing || [])], missing_keys: [...(s.state?.missing_keys || [])] }]));
/** الوثيقة ومع كل فصل فيها gap من البناء نفسه. بلا بناء (لقطة معتمدة دون بناء حي) تعود كما هي @param {any} doc @param {any} d */
export function withChapterGaps(doc, d) {
  if (!doc?.sections || !d?.sections) return doc;
  const g = chapterGaps(d.sections);
  return { ...doc, sections: doc.sections.map((/** @type {any} */ s) => (g[s.key] ? { ...s, gap: g[s.key] } : s)) };
}
/** الفحص مانع لهذا المشارك؟ content: مستويات المحتوى، ودونها يبقى مانعًا كما كان. blocking: فحوص البرنامج المانعة (capstoneConfig)
 * @param {string} key @param {any} models @param {any} content @param {Iterable<string>} [blocking] */
export const blockingFor = (key, models, content, blocking = BLOCKING) => new Set(blocking).has(key)
  && !(content && content[models?.[BLOCKING_MODEL[/** @type {keyof typeof BLOCKING_MODEL} */ (key)]]?.dimension] === 'beginner');
const ownOf = (list) => (list || []).map((x) => String(x || '').trim().toLowerCase()).filter(Boolean);
export const SPONSOR_SELF_AR = 'بريد الراعي هو بريدك أنت. الراعي شخص آخر يدعم مبادرتك، فاكتب بريده أو احذف البريد إن لم يكن لها راعٍ.';
// بريد الراعي من بطاقة المبادرة مطبَّعًا، أو null إن غاب أو لم يصح أو كان أحد بُرُد المشارك (الراعي اختياري، قرار المالك
// 2026-11-03؛ ولا يؤيد المشارك نفسه، تصور المرحلة 1 البند 2). المصدر الواحد للدعوة والقبول وشاشة المستشار
/** @param {any} charter @param {string[]} [ownEmails] */
export function sponsorEmailFrom(charter, ownEmails = []) {
  const e = String(charter?.sponsor_email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) return null;
  return ownOf(ownEmails).includes(e) ? null : e;
}
// تنبيه غير مانع للمستشار في بطاقة القبول: بريد عام، أو نطاق غير نطاق جهة المشارك. بحكم التحقق نفسه الذي يُوسم به
// المقيّم الخارجي (raterVerification)، بلا «فرد بلا جهة» لأن الراعي توضيح لا شرط فلا يُطلب له نطاق
/** @param {string} email @param {{ orgDomains?: string[], linked?: boolean }} [opts] */
export function sponsorWarnings(email, { orgDomains = [], linked = false } = {}) {
  if (!email) return [];
  return raterVerification(email, { orgDomains, linked }).flags.filter((f) => f === 'public_mail' || f === 'other_domain').map((f) => RATER_FLAG_AR[f]);
}
export function capstoneChecks(ctx) {
  const M = ctx.models || {}, A = ctx.answers || {};
  const has = (...keys) => keys.every((k) => M[k]);
  const out = [];
  const add = (key, title, ok, detail) => out.push({ key, title, ok: !!ok, detail: ok ? null : detail, ...(blockingFor(key, M, ctx.content, ctx.blocking || BLOCKING) ? { blocking: true } : {}) });

  const wbs = has('wbs') ? table(M.wbs, A.wbs, 'packages') : null;
  const wbsCodes = wbs ? wbs.rows.map((r) => codeOf(wbs.cell(r, wbs.col('الرمز')))).filter(Boolean) : [];
  const wbsNames = wbs ? wbs.rows.map((r) => norm(wbs.cell(r, wbs.col('حزمه العمل', 'الحزمه')))).filter(Boolean) : [];
  const known = (v) => { const c = codeOf(v), n = norm(v); return wbsCodes.includes(c) || (n && wbsNames.some((w) => w === n || w.includes(n) || n.includes(w))); };

  if (has(CHARTER_KEY)) {
    const e = String(A[CHARTER_KEY]?.sponsor_email || '').trim();
    // الراعي اختياري: يقوّي الوثيقة بتأييد من الجهة، ولا يمنع تسليمها (قرار المالك 2026-11-03)
    // ولا يكون المشارك راعيًا لنفسه (تصور المرحلة 1، البند 2): بريده الأساسي أو البديل (ownEmails) يفشل الفحص بسببه
    const self = !!e && ownOf(ctx.ownEmails).includes(e.toLowerCase());
    if (e) add('sponsor', 'بريد راعي المبادرة صحيح', !self && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e), self ? SPONSOR_SELF_AR : 'صحّح بريد الراعي في بطاقة المبادرة، أو احذفه إن لم يكن للمبادرة راعٍ.');
  }
  if (has('options-analysis')) {
    const t = table(M['options-analysis'], A['options-analysis'], 'options');
    const base = t && t.rows.some((r) => /عدم|الوضع الحالي|بلا تدخل|لا شيء/.test(t.cell(r, 0)));
    add('do-nothing', 'البدائل تشمل خيار عدم التدخل للمقارنة', base, 'أضف بديل «عدم التدخل» أو «الوضع الحالي»، فهو خط المقارنة لكل بديل آخر.');
  }
  if (wbs) {
    const owner = wbs.col('المالك');
    const missing = wbs.rows.filter((r) => !wbs.cell(r, owner)).map((r) => wbs.cell(r, 0) || wbs.cell(r, 1));
    add('wbs-owner', 'لكل حزمة عمل مالك واحد', wbs.rows.length && !missing.length, `حزم بلا مالك: ${missing.slice(0, 6).join('، ')}`);
  }
  if (wbs && has('governance')) {
    const raci = table(M.governance, A.governance, 'raci');
    const cover = raci ? raci.rows.map((r) => raci.cell(r, 0)) : [];
    const a = raci ? raci.col('المحاسب', 'A') : -1;
    const noA = raci ? raci.rows.filter((r) => !raci.cell(r, a)).map((r) => raci.cell(r, 0)) : [];
    const uncovered = wbsCodes.filter((c, i) => !cover.some((x) => codeOf(x) === c || leadCode(x) === c || (wbsNames[i] && norm(x).includes(wbsNames[i]))));
    add('raci-cover', 'مصفوفة المسؤوليات تغطي حزم العمل', wbsCodes.length && uncovered.length <= Math.floor(wbsCodes.length / 4), `حزم لم تظهر في مصفوفة المسؤوليات: ${uncovered.slice(0, 6).join('، ')}`);
    add('raci-a', 'لكل بند في المصفوفة محاسب واحد', raci && raci.rows.length && !noA.length, `بنود بلا محاسب: ${noA.slice(0, 6).join('، ')}`);
  }
  if (wbs && has('cost-plan')) {
    const t = table(M['cost-plan'], A['cost-plan'], 'items');
    const costed = new Set(t ? t.rows.map((r) => codeOf(t.cell(r, t.col('رمز', 'الحزمه')))) : []);
    const free = wbsCodes.filter((c) => !costed.has(c));
    add('cost-cover', 'التكلفة مقدّرة لحزم العمل', wbsCodes.length && free.length <= Math.floor(wbsCodes.length / 3), `حزم بلا تكلفة: ${free.slice(0, 6).join('، ')}`);
  }
  if (has('cost-plan')) {
    const c = costSummary(M['cost-plan'], A['cost-plan']);
    if (c && c.envelope != null) {
      add('cost-envelope', `${costLabel(c)} ضمن الموازنة المتاحة`, c.withContingency <= c.envelope,
        `${costLabel(c)} ${c.withContingency.toLocaleString('en')} تتجاوز الموازنة ${c.envelope.toLocaleString('en')}.`);
    }
  }
  const sched = has('schedule') ? table(M.schedule, A.schedule, 'activities') : null;
  if (sched) {
    const t = sched;
    const codes = t ? t.rows.map((r) => codeOf(t.cell(r, t.col('الرمز')))).filter(Boolean) : [];
    const s = t?.col('البدايه'), e = t?.col('النهايه'), dep = t?.col('يعتمد');
    // مرساة الأسابيع: تاريخ البدء في البطاقة، وإلا افتراضية تكفي لمقارنة الصفوف ببعضها
    const anchor = parseDate(A[CHARTER_KEY]?.start || '');
    const at = (v, edge) => parseWhen(v, { anchor, edge, virtual: true });
    const bad = t ? t.rows.filter((r) => {
      const a = at(t.cell(r, s), 'start'), b = at(t.cell(r, e), 'end');
      return a == null || b == null || b < a;
    }).map((r) => t.cell(r, 0) || t.cell(r, 1)) : [];
    // جدول بلا صفوف يفشل الفحص، وتفصيله يقول ذلك بدل قائمة فارغة («…معكوس: .»)
    add('dates', 'تواريخ الجدول واضحة والنهاية بعد البداية', t && t.rows.length && !bad.length,
      t && t.rows.length ? `صفوف بتاريخ غير واضح أو معكوس: ${bad.slice(0, 6).join('، ')}. اكتب التاريخ هكذا 2026-03-15، أو الأسبوع هكذا: الأسبوع 3.` : 'لم تُدخل أنشطة في الجدول الزمني بعد.');
    // العلاقات بصيغتها (schedule.js): A1، A2 SS+3. الرمز قد يكون نشاطًا أو حزمة في هيكل التجزئة
    const sc = scheduleOf(t.columns, t.rows, { extraCodes: wbsCodes, anchor });
    add('deps', 'الاعتماديات تشير إلى أنشطة موجودة', !sc.orphan.length, `اعتماديات لا تجد نشاطها: ${sc.orphan.slice(0, 6).join('، ')}`);
    if (sc.acts.some((a) => a.deps.length)) {
      add('dep-cycle', 'لا حلقة في علاقات الأنشطة', !sc.analysis.cycle, `أنشطة يعتمد بعضها على بعض في حلقة: ${(sc.analysis.cycle || []).slice(0, 6).join('، ')}. احذف إحدى العلاقات.`);
      add('dep-logic', 'تواريخ الأنشطة تحترم علاقاتها', !sc.broken.length,
        `${sc.broken.slice(0, 4).map((b) => `${b.code} (${depAr(b.dep)})`).join('، ')}. عدّل التاريخ أو نوع العلاقة.`);
    }
    void codes; void dep;
    if (has(CHARTER_KEY) && t) {
      // المدة: تاريخ البدء وتاريخ الانتهاء كما كانا، أو انتهاء بالأسبوع («الأسبوع 12»). بلا تاريخ بدء تُقارن الأسابيع
      // بمرساة افتراضية، والصف المؤرخ حينها لا يُقارن (لا مرساة تجمعه بالأسابيع)
      const real = parseDate(A[CHARTER_KEY]?.start || '');
      const from = real ?? (weekOf(A[CHARTER_KEY]?.end || '') != null ? VIRTUAL_ANCHOR : null);
      const to = from == null ? null : parseWhen(A[CHARTER_KEY]?.end, { anchor: from, edge: 'end' });
      if (from != null && to != null) {
        const pos = (v, edge) => (real == null && weekOf(v) == null ? null : parseWhen(v, { anchor: from, edge }));
        const out2 = t.rows.filter((r) => { const a = pos(t.cell(r, s), 'start'), b = pos(t.cell(r, e), 'end'); return (a != null && a < from) || (b != null && b > to); });
        add('window', 'الجدول داخل مدة المبادرة في بطاقتها', !out2.length, `${out2.length} نشاط خارج المدة بين ${A[CHARTER_KEY].start || 'البداية'} و${A[CHARTER_KEY].end}.`);
        // المسار الحرج بعلاقاته (لا بالتواريخ المكتوبة) يجب أن يتسع في مدة المبادرة
        const an = sc.analysis;
        // والمرساتان من نوع واحد: لا يُقارن جدول مؤرخ بانتهاء بالأسبوع بلا تاريخ بدء
        if (an.origin != null && !an.cycle && an.order.length && isVirtual(an.origin) === isVirtual(to)) {
          const lastDay = an.origin + (an.finish - 1) * 864e5;
          // جدول بالأسابيع يُقال بالأسابيع: «يحتاج 13 أسبوعًا» لا «105 يومًا»
          const weekly = sc.acts.length && sc.acts.every((x) => x.weekly || x.days == null);
          const need = weekly ? `${Math.ceil(an.finish / 7)} أسبوعًا` : `${an.finish} يومًا`;
          add('critical-window', 'المسار الحرج ينتهي داخل مدة المبادرة', lastDay <= to, `المسار الحرج يحتاج ${need}، فينتهي بعد ${A[CHARTER_KEY].end}. قصّر أنشطته أو مدّد المبادرة.`);
        }
      }
    }
  }
  const raid = has('raid') ? table(M.raid, A.raid, 'items') : null;
  if (raid) {
    const t = raid;
    const p = t.col('الاحتمال'), i = t.col('الاثر'), o = t.col('المالك'), res = t.col('الاستجابه'), link = t.col('مرتبط');
    // التأسيسي بلا احتمال ولا أثر ولا مالك (تصور التخفيف §5): لكل بند ما ستفعله إن حدث، ولا يُحسب «خطر عالٍ» من عمود مخفي
    if (p >= 0 && i >= 0) {
      const high = t.rows.filter((r) => (parseNumber(t.cell(r, p)) || 0) * (parseNumber(t.cell(r, i)) || 0) >= RISK_HIGH);
      const weak = high.filter((r) => (o >= 0 && !t.cell(r, o)) || !t.cell(r, res)).map((r) => t.cell(r, 0) || t.cell(r, 2));
      add('risk-owner', o >= 0 ? 'لكل خطر عالٍ مالك واستجابة' : 'لكل خطر عالٍ استجابة', !weak.length, `مخاطر عالية بلا مالك أو استجابة: ${weak.slice(0, 6).join('، ')}`);
    } else if (res >= 0) {
      const d = t.col('الوصف');
      const weak = t.rows.filter((r) => !t.cell(r, res)).map((r) => t.cell(r, d) || t.cell(r, 0));
      add('risk-response', 'لكل ما قد يعطلك ما ستفعله إن حدث', !weak.length, `بنود بلا استجابة: ${weak.slice(0, 6).join('، ')}`);
    }
    if (wbs) {
      const loose = link < 0 ? [] : t.rows.filter((r) => t.cell(r, link) && listCodes(t.cell(r, link)).some((c) => !known(c))).map((r) => t.cell(r, 0));
      add('risk-link', 'المخاطر مرتبطة بحزم موجودة في هيكل التجزئة', !loose.length, `روابط لا تجد حزمتها: ${loose.slice(0, 6).join('، ')}`);
    }
  }
  const benefits = has('benefits-register') ? table(M['benefits-register'], A['benefits-register'], 'benefits') : null;
  if (benefits) {
    const t = benefits;
    const base = t.col('خط الاساس'), target = t.col('المستهدف'), owner = t.col('المالك');
    // المالك بعد التسليم مخفي للتأسيسي (تصور التخفيف §5): الفحص له خط الأساس والمستهدف وحدهما
    const withOwner = owner >= 0;
    const weak = t.rows.filter((r) => !t.cell(r, base) || !t.cell(r, target) || (withOwner && !t.cell(r, owner))).map((r) => t.cell(r, 0));
    add('benefit-owner', withOwner ? 'لكل منفعة خط أساس ومستهدف ومالك بعد التسليم' : 'لكل منفعة رقم اليوم ومستهدف', t.rows.length && !weak.length,
      t.rows.length ? (withOwner ? `منافع ينقصها خط أساس أو مستهدف أو مالك: ${weak.slice(0, 6).join('، ')}` : `منافع ينقصها رقم اليوم أو المستهدف: ${weak.slice(0, 6).join('، ')}`) : 'لم تُدخل منافع في سجل المنافع بعد.');
    // خطة القياس تظهر للتأسيسي بسطر النجاح وحده (مصفوفة الوثيقة بحسب المستوى): الفحص لمن يرى جدول الخطة
    const ev = has('evidence-plan') ? table(M['evidence-plan'], A['evidence-plan'], 'plan') : null;
    if (ev) {
      const ind = t.col('المؤشر');
      const planned = ev.rows.map((r) => norm(ev.cell(r, 0)));
      const miss = t.rows.map((r) => t.cell(r, ind) || t.cell(r, 0)).filter((x) => x && !planned.some((y) => y && (y.includes(norm(x)) || norm(x).includes(y))));
      add('evidence', 'خطة الأدلة تقيس كل مؤشرات المنافع', !miss.length, `مؤشرات بلا خطة قياس: ${miss.slice(0, 6).join('، ')}. استوردها من سجل المنافع.`);
    }
  }
  // فصل الشراء (البعد التجاري): من قال إنه يحتاج شراء يكتب ما يشتريه
  if (has('procurement')) {
    const need = String(A.procurement?.need || '');
    if (need.startsWith('نعم')) {
      const t = table(M.procurement, A.procurement, 'items');
      add('procurement', 'ما يُشترى مكتوب بقيمته وطريقة طرحه', t && t.rows.length, 'اخترت أن المبادرة تحتاج شراء أو تعاقدًا: اكتب في فصل «الشراء والتعاقد» بندًا واحدًا على الأقل.');
    }
  }
  const roadmap = ctx.scope === 'program' && has('roadmap') ? table(M.roadmap, A.roadmap, 'tranches') : null;
  if (roadmap) {
    const t = roadmap;
    const weak = t.rows.filter((r) => !t.cell(r, t.col('المشاريع')) || !t.cell(r, t.col('المنافع'))).map((r) => t.cell(r, 0));
    add('tranches', 'كل دفعة في البرنامج بمشاريعها ومنافعها', t.rows.length && !weak.length, `دفعات ينقصها مشاريع أو منافع: ${weak.slice(0, 6).join('، ')}`);
  }
  const criteria = ctx.scope === 'portfolio' && has('portfolio-review') ? table(M['portfolio-review'], A['portfolio-review'], 'criteria') : null;
  if (criteria) {
    const t = criteria;
    const sum = t.rows.reduce((a, r) => a + (parseNumber(t.cell(r, t.col('الوزن'))) || 0), 0);
    add('weights', 'أوزان معايير المفاضلة مجموعها 100%', Math.round(sum) === 100, `مجموع الأوزان ${sum}% وليس 100%.`);
  }
  return out;
}

// ── الجاهزية ──
// نصفها اكتمال الفصول، ونصفها فحوص الاتساق. sections: [{ complete, counted }]
// الفصل الذي لا حقل مطلوبًا فيه (فصل باقٍ بقاعدة «لا فقد»، أو فصل لم يصر مطلوبًا لمن بدأ قبل ترحيله) لا يُحسب
// مكتملًا ولا ناقصًا (counted: false)، فلا يرفع الجاهزية فصل لا يُطلب منه شيء
export function readiness(sections, checks) {
  const live = sections.filter(isRequiredChapter);
  const s = live.length ? live.filter((x) => x.complete).length / live.length : 0;
  const c = checks.length ? checks.filter((x) => x.ok).length / checks.length : 1;
  return Math.round((s * 0.5 + c * 0.5) * 100);
}

// حالة كل فصل للمشارك: مكتمل الحقول، ومُسلَّم، ومقيَّم
export function sectionState(model, fields, sub) {
  const miss = missingFieldsOf(fields, sub?.answers || {});
  const missing = miss.map((x) => x.label);
  return {
    // missing_keys: مفاتيح الحقول الناقصة بترتيب أسمائها، يقود القفزة إلى الحقل نفسه
    complete: !missing.length, missing, missing_keys: miss.map((x) => x.key),
    // يُحسب في الجاهزية فصل فيه حقل مطلوب، أو فصل باقٍ بقاعدة «لا فقد» اكتمل بحقوله الأصلية (فلا ينقص من بدأ قبل الترحيل
    // ما أكمله). والباقي الناقص لا يُحسب مكتملًا ولا ناقصًا
    // optional-exempt: حقول نموذج لا أنشطة
    counted: (fields || []).some((f) => f.required !== false)
      || ((fields || []).some((f) => f.kept_req) && !missingFields((fields || []).map((f) => (f.kept_req ? { ...f, required: true } : f)), sub?.answers || {}).length),
    status: sub?.status || null, rating: sub?.rating ?? null,
  };
}

// ── بوابة البطاقة ──
// المستشار يعتمد اختيار المبادرة من بطاقتها قبل تسليم الوثيقة كاملة: هل هي واقعية في سياقها، وبحجم يكفيه زمن البرنامج،
// ولها راعٍ. كان الحكم الأول على المبادرة يأتي عند الوثيقة كاملة في آخر الرحلة، فتُكتشف المبادرة غير المناسبة بعد بنائها.
// البوابة لا تقفل الفصول: المشارك يكمل البناء أثناء الانتظار، والذي ينتظر الاعتماد هو تسليم الوثيقة وحده.
// المبادرة قد تكون افتراضية (قرار المالك 2026-11-14): المعيار واقعيتها في سياقها، والراعي توضيح لدوره لا اسم ولا بريد.
// والمبادرة ملك قائدها، والجهة سياق مساعد لا يُشترط وجوده (قرار المالك 2026-11-15).
// مصدر واحد بصيغتين: للمستشار حين يعتمد البطاقة، وللمشارك حين يفاضل بين أفكاره في الاكتشاف (guide.js DISCOVERY_CRITERIA)
export const CARD_CRITERIA = Object.freeze([
  { key: 'real', advisor: 'واقعية في سياق تنفيذها، حقيقية كانت أو افتراضية', self: 'قائمة اليوم في سياق تعرفه، أو افتراضية واقعية فيه' },
  { key: 'size', advisor: 'بحجم يُخطَّط له في زمن البرنامج', self: 'يمكن البدء بها وإثبات قيمتها في مدة البرنامج' },
  { key: 'owner', advisor: 'موضّح فيها صاحب القرار الذي يرعاها وما يقرره', self: 'لها صاحب قرار معروف (منصبه أو صفته) يهمه حلها' },
  { key: 'measure', advisor: 'مشكلتها ومنفعتها المتوقعة واضحتان', self: 'يمكن قياسها برقم: الآن، والمستهدف' },
]);
export const CARD_REVIEW_CRITERIA = CARD_CRITERIA.map((c) => c.advisor);
// إعداد الدفعة (gate من cardGateOf في logic.js) يغيّر هنا شيئًا واحدًا: في with_document تمر البطاقة المسلَّمة غير المعتمدة،
// فتُقدَّم الوثيقة ويراجعها المستشار معها (قرار المالك 2026-11-30). state لا يتغير: البطاقة «بانتظار» حتى يقرر فيها المراجع.
// البطاقة المعادة تمنع التقديم في كل دفعة: المراجع قرر صراحةً أن اختيار المبادرة يحتاج تعديلًا، وتقديم الوثيقة فوق قراره
// يبني على مبادرة لم تُقبل ويتجاوز ملاحظته؛ والمشارك يعدّلها ويسلّمها فتعود «مسلَّمة» ويمر. وبلا بطاقة مسلَّمة لا تقديم في أي دفعة.
// provisional وapproval (وكل قيمة أخرى) كما كانتا: الاعتماد شرط التقديم. ok هو القاعدة الواحدة للخادم (canSubmit) وللواجهة (cardPasses)
/** @param {string | null | undefined} status حالة تسليم نموذج البطاقة @param {string | null} [gate] إعداد الدفعة */
export function cardGate(status, gate = null) {
  const free = gate === CARD_WITH_DOCUMENT;
  if (status === 'reviewed') return { state: 'approved', ok: true, reason: null };
  if (status === 'submitted') return free ? { state: 'waiting', ok: true, reason: null } : { state: 'waiting', ok: false, reason: 'بطاقة المبادرة بانتظار اعتماد المستشار. تُقدَّم الوثيقة بعد اعتمادها.' };
  if (status === 'returned') return { state: 'returned', ok: false, reason: 'أُعيدت بطاقة المبادرة بملاحظات. عدّلها وقدّمها ليُعتمد اختيارها.' };
  return { state: 'none', ok: false, reason: free ? 'قدّم بطاقة المبادرة قبل تقديم الوثيقة.' : 'قدّم بطاقة المبادرة ليعتمد المستشار اختيارها قبل تقديم الوثيقة.' };
}
// هل تمر بوابة البطاقة لتقديم الوثيقة؟ يقرؤها العميل من حمولة الخادم (card.ok من cardGate)، فلا يعيد القاعدة.
// خادم أقدم لا يرسل ok: الاعتماد وحده يمر كما كان. وثيقة بلا فصل بطاقة (card غائبة) لا بوابة لها
/** @param {{ ok?: boolean, state?: string } | null | undefined} card حمولة البطاقة في capstone.get */
export const cardPasses = (card) => !card || (card.ok ?? card.state === 'approved');

// ── الانطلاق المؤقت بعد تسليم البطاقة (قرار المالك 2026-11-30: «تنطلق، مع إعداد لكل دفعة»؛ cardGateOf في logic.js) ──
// في الدفعة provisional تمضي الرحلة بعد التسليم، والمستشار يراجع البطاقة خلال يومي عمل. cardGate أعلاه يبقى كما هو:
// لا تُسلَّم الوثيقة كاملة قبل الاعتماد في provisional وapproval. السطر للمشارك واحد، يقرؤه الخادم والواجهة من هنا
export const CARD_WAIT_LINE_AR = `تابع رحلتك وفصول وثيقتك، والمستشار يراجع بطاقتك خلال ${APPROVAL_SLA_AR}`;
// with_document: السطر نفسه، ومعه أن تقديم الوثيقة لا ينتظر الاعتماد. وعنوان الانتظار لا يقول «بانتظار الاعتماد» حيث لا يُنتظر
/** @param {string | null | undefined} gate إعداد الدفعة */
export const cardWaitLineAr = (gate) => (gate === CARD_WITH_DOCUMENT ? `${CARD_WAIT_LINE_AR}، وتقديم وثيقتك لا ينتظر اعتمادها` : CARD_WAIT_LINE_AR);
/** @param {string | null | undefined} gate إعداد الدفعة */
// provisional صراحةً: تمضي الرحلة والمستشار يراجع (قرار المالك 2026-12-12). approval وغياب الإعداد (null = اشتراط الاعتماد، cardOf في capstone.ts) كما كانا
export const CARD_WAIT_PROVISIONAL_TITLE_AR = 'سُلّمت بطاقتك، والمستشار يراجعها';
export const cardWaitTitleAr = (gate) => (gate === CARD_WITH_DOCUMENT ? 'بطاقة مبادرتك عند المراجعة' : gate === 'provisional' ? CARD_WAIT_PROVISIONAL_TITLE_AR : 'بطاقة مبادرتك بانتظار الاعتماد');
// ما يقرؤه المراجع حين تصله الوثيقة والبطاقة لم تُراجَع (شاشة المراجعة وبريد التقديم): مصدر واحد
export const CARD_PENDING_REVIEWER_AR = 'بطاقة المبادرة لم تُراجَع بعد، وقُدّمت الوثيقة معها. راجع البطاقة مع الوثيقة، وإن احتاج اختيار المبادرة تعديلًا فأعد الوثيقة كاملة بملاحظتك.';
export const CARD_PENDING_MAIL_AR = 'بطاقة المبادرة لم تُراجَع بعد، فراجعها مع الوثيقة.';
// متى يُعرض سطر المراجع؟ من الحالتين وحدهما لا من الإعداد: الوثيقة عند المراجعة والبطاقة مسلَّمة لم تُراجَع.
// مصدر واحد لشاشة الإدارة (capstone.ts adminGet) ولبوابة الخبير (file.ts capstoneDoc)
/** @param {string | null | undefined} docStatus حالة الوثيقة @param {string | null | undefined} cardStatus حالة تسليم البطاقة */
export const cardPendingNote = (docStatus, cardStatus) => (docStatus === 'submitted' && cardStatus === 'submitted' ? CARD_PENDING_REVIEWER_AR : null);
// جملة شرط الوثيقة في بريد «بطاقة بانتظار اعتمادك» للمراجع (model-digest.ts sendGateMail): تتبع القاعدة نفسها (cardGate)،
// فلا يُقال له «لا يسلّم وثيقته قبل اعتمادها» في دفعة تُقدَّم فيها الوثيقة والبطاقة لم تُعتمد
/** @param {string | null | undefined} gate إعداد الدفعة */
export const cardGateMailLineAr = (gate) => (cardGate('submitted', gate).ok
  ? 'تقديم وثيقة مبادرته لا ينتظر اعتمادها، فقد تصلك الوثيقة معها.' : 'لا يسلّم وثيقة مبادرته قبل اعتمادها.');
// ما يقرؤه المشارك لحظة تسليم البطاقة (Models.jsx): في with_document لا يُقال «بانتظار اعتماد» حيث لا يُنتظر، كعنوان الانتظار
/** @param {string | null | undefined} gate إعداد الدفعة @param {string} who من يراجع (REVIEWER_AR) */
export const cardSubmittedLineAr = (gate, who) => (gate === CARD_WITH_DOCUMENT ? `وهي عند ${who} للمراجعة، وتقديم وثيقتك لا ينتظر اعتمادها.` : `وهي بانتظار اعتماد ${who}.`);
// البطاقة لا تُعاد وحدها والوثيقة عند المراجعة: فصولها مقفلة فلا يستطيع المشارك تعديلها، والإعادة للوثيقة كاملة
export const CARD_RETURN_LOCKED_AR = 'وثيقة المبادرة عند المراجعة وفصولها مقفلة، فلا تُعاد البطاقة وحدها. أعد الوثيقة كاملة بملاحظتك على البطاقة.';
// والوثيقة المقبولة أو المعتمدة مقفلة كذلك (CAPSTONE_LOCKED في participant.ts): لا إعادة للوثيقة حينها، فالمتاح اعتماد البطاقة وحده
export const CARD_RETURN_ACCEPTED_AR = 'وثيقة المبادرة مقبولة وفصولها مقفلة، فلا تُعاد البطاقة. اعتمد البطاقة، فقد قُبلت مع وثيقتها.';
/** نص رفض إعادة البطاقة وحدها بحسب حالة الوثيقة المقفلة @param {string | null | undefined} docStatus */
export const cardReturnLockedAr = (docStatus) => (docStatus === 'submitted' ? CARD_RETURN_LOCKED_AR : CARD_RETURN_ACCEPTED_AR);
export const CARD_REVIEW_TASK_AR = 'راجع بطاقتك';
// ما يقرؤه المشارك قبل تسليم البطاقة يتبع إعداد الدفعة نفسه (gate من cardGateOf في logic.js)، فلا يوحي النص بقفل غير قائم:
// الفصول لا تُقفل في أي دفعة. في provisional يسلّم البطاقة ويتابع والمستشار يراجع، وفي approval تنتظر الرحلة اعتمادها.
// مصدر واحد لشاشة الوثيقة (Capstone.jsx) وورقة البطاقة (Models.jsx)؛ قيمة غير approval وغير with_document تُقرأ provisional كما في cardGateOf
// with_document: الرحلة كما في provisional، ولا يُقال «بعد اعتمادها» لأن تقديم الوثيقة لا ينتظره
/** @param {string | null | undefined} gate إعداد الدفعة */
export const cardStartTitleAr = (gate) => (gate === 'approval' ? 'الخطوة الأولى: اعتماد بطاقة المبادرة' : 'الخطوة الأولى: بطاقة المبادرة');
/** @param {string | null | undefined} gate إعداد الدفعة @param {string} [sla] مدة المراجعة المعتادة */
export const cardStartLineAr = (gate, sla = APPROVAL_SLA_AR) => (gate === 'approval'
  ? `اكتب بطاقة المبادرة وقدّمها أولًا: تنتظر رحلتك اعتماد مستشارك لها، وهو عادةً خلال ${sla}.`
  : gate === CARD_WITH_DOCUMENT ? 'اكتب بطاقة المبادرة وقدّمها، ثم تابع بقية الفصول. يراجعها مستشارك، وتقديم وثيقتك لا ينتظر اعتمادها.'
    : `اكتب بطاقة المبادرة وقدّمها، ثم تابع بقية الفصول ومستشارك يراجعها خلال ${sla}.`);
/** سطر «كيف يُقرأ عملك» في ورقة البطاقة @param {string | null | undefined} gate إعداد الدفعة @param {string} who من يراجع (REVIEWER_AR) */
export const cardReadLineAr = (gate, who) => (gate === 'approval'
  ? `يعتمد ${who} بطاقتك قبل أن تمضي رحلتك.`
  : gate === CARD_WITH_DOCUMENT ? `يراجع ${who} بطاقتك وأنت تتابع بقية الفصول، وتقديم وثيقتك لا ينتظر اعتمادها.`
    : `يراجع ${who} بطاقتك وأنت تتابع بقية الفصول، وتُقدَّم الوثيقة بعد اعتمادها.`);
// سطر البريد الواحد عند إعادة البطاقة لمن انطلق بعد تسليمها
export const CARD_RETURNED_MAIL_AR = 'أُعيدت بطاقة مبادرتك بملاحظات. رحلتك مستمرة؛ راجع بطاقتك وما يرتبط بها من فصول، ثم قدّمها من جديد.';
/**
 * الفصول المتأثرة بإعادة البطاقة: ما يُربط فيها حقل باسم المبادرة أو هدفها (charterBinds عبر bind في الحقول)
 * @param {{ key: string, title?: string, fields?: any[] }[]} chapters فصول الوثيقة بحقولها
 */
export function cardBoundChapters(chapters) {
  const keys = Object.keys(charterBinds({}));
  return (chapters || []).filter((c) => c && c.key !== CHARTER_KEY && (c.fields || []).some((f) => keys.includes(f?.bind) || keys.includes(f?.bind_beginner) || keys.includes(f?.bind_after)))
    .map((c) => ({ key: c.key, title: c.title || c.key }));
}
/**
 * بند «راجع بطاقتك» في قائمة المهام حين تُعاد البطاقة (أو null): يقفز إلى البطاقة ويسمي الفصول المرتبطة بها
 * @param {string | null | undefined} status حالة البطاقة @param {{ key: string, title: string }[]} [bound]
 */
export function cardReviewTask(status, bound = []) {
  if (status !== 'returned') return null;
  return { key: 'card-review', title: CARD_REVIEW_TASK_AR, detail: bound.length ? `ثم راجع: ${bound.slice(0, 5).map((b) => b.title).join('، ')}` : null, section: CHARTER_KEY, chapters: bound.map((b) => b.key) };
}

// ── الفصلان الختاميان (تخفيف وثيقة المبادرة للتأسيسي، المرحلة 5، قرار المالك 2026-11-26، ثم 2026-11-29) ──
// تقرير الأثر وقصة التحول لا يُكتبان بصدق قبل التنفيذ: مؤجلان دائمًا عن التقديم الأول، فلا يدخلان جاهزيته ولا canSubmit
// ولا docMinutes، عُرفت نهاية البرنامج أم لا. ويُفتحان للكتابة: في آخر أسبوعين من البرنامج إن عُرفت نهايته، وإلا بعد اعتماد الوثيقة.
// وإعداد البرنامج closing_for = all يجعل القاعدة نفسها لكل المستويات (تصور رحلة السبرنتات 2026-12-22)، والافتراض التأسيسي وحده.
// config في الدوال التالية: إعداد البرنامج الساري على المشارك (capstoneSettingsOf من نسخة دفعته المجمدة)، وغيابه الافتراض
export const CLOSING_CHAPTERS = Object.freeze(['impact-report', 'transformation-story']);
export const CLOSING_WEEKS = 2;
export const CLOSING_AR = 'يُفتح في الأسابيع الأخيرة';
export const CLOSING_APPROVAL_AR = 'يُفتح بعد اعتماد وثيقتك';
// حالات الوثيقة المعتمدة التي يُفتح بعدها الختامي حين لا تُعرف النهاية (هي PROJECT_SCORED في final.js)
export const CLOSING_AFTER = Object.freeze(['accepted', 'approved']);
/** المستوى الذي يُحكم به على الختاميين: مستوى المشارك في إطار الفصل، ومع closing_for = all قاعدة التأسيسي لكل مستوى */
export const closingLevel = (/** @type {string | null | undefined} */ level, /** @type {any} */ config = null) => (config?.closing_for === 'all' ? 'beginner' : level);
const isClosing = (/** @type {string} */ k, /** @type {string | null | undefined} */ level, /** @type {any} */ config = null) => CLOSING_CHAPTERS.includes(k) && closingLevel(level, config) === 'beginner';
/**
 * نهاية برنامج المشارك: نهاية دفعته (cohorts.ends_on)، وإلا انتهاء مبادرته من بطاقتها: تاريخًا، أو أسبوعًا من تاريخ البدء فيها،
 * أو أسبوعًا من أول اعتماد لمساره (since، بداية رحلته). null إن لم يُعرف شيء منها
 * @param {{ ends_on?: string | null, start?: string | null, end?: string | null, since?: string | null }} src
 */
export function programEnd({ ends_on = null, start = null, end = null, since = null } = {}) {
  const fixed = parseDate(ends_on || '');
  if (fixed != null) return fixed;
  const d = parseDate(end || '');
  if (d != null) return d;
  const w = weekOf(end || '');
  const anchor = parseDate(start || '') ?? (since && Number.isFinite(Date.parse(since)) ? Date.parse(since) : null);
  return w != null && anchor != null ? anchor + (w * 7 - 1) * 864e5 : null;
}
/**
 * الفصل الختامي مقفل للكتابة لهذا المشارك الآن؟ { deferred, opens_at[, after] }. التأسيسي في إطار الفصل وحده، أو كل المستويات بإعداد البرنامج.
 * نهاية معروفة: مقفل حتى آخر أسبوعين (opens_at تاريخ الفتح). نهاية مجهولة: مقفل حتى اعتماد الوثيقة (after: 'approval')
 * @param {string} modelKey @param {string | null | undefined} level @param {number | null} end @param {number} [now] @param {string | null} [status] حالة الوثيقة @param {any} [config] إعداد البرنامج
 */
export function closingState(modelKey, level, end, now = Date.now(), status = null, config = null) {
  if (!isClosing(modelKey, level, config)) return { deferred: false, opens_at: null };
  if (end == null) return { deferred: !CLOSING_AFTER.includes(/** @type {string} */ (status)), opens_at: null, after: 'approval' };
  const opens = end - (CLOSING_WEEKS * 7 - 1) * 864e5;
  return { deferred: now < opens, opens_at: new Date(opens).toISOString().slice(0, 10) };
}
/** الفصل الختامي خارج التقديم الأول (الجاهزية وcanSubmit وdocMinutes)؟ دائمًا لمن يؤجَّل له (isClosing) ما لم تُعتمد الوثيقة */
// الفصل الختامي للمشارك (يُكتب بعد التنفيذ) بمستواه وإعداد برنامجه: مصدر واحد لتمييزه في الخط والتصدير ولوحة المستشار
export const isClosingChapter = (/** @type {string} */ modelKey, /** @type {string | null | undefined} */ level, /** @type {any} */ config = null) => isClosing(modelKey, level, config);
// الفصل الختامي في العرض: وسمه من الخادم (closing، أو later وdeferred حين تُحذف إشارة المستوى للراعي والجهة)
// مصدره chapter-state.js (المقام الواحد)، ويُعاد تصديره هنا لمستورديه
export { isClosingSection, isRequiredChapter } from './chapter-state.js';
// وسوم الفصل في العرض من حالته: «اختياري» لما لا حقل مطلوبًا فيه وحده، فلا يُعرض الختامي (المؤجل أو المفتوح) اختياريًا
/** @param {any} state @param {boolean} closing */
export const chapterFlags = (state, closing) => ({
  optional: state?.counted === false && !state?.later && !state?.deferred && !closing,
  ...(closing ? { closing: true } : {}),
});
export const closingExcluded = (/** @type {string} */ modelKey, /** @type {string | null | undefined} */ level, /** @type {string | null | undefined} */ status = null, /** @type {any} */ config = null) =>
  isClosing(modelKey, level, config) && !CLOSING_AFTER.includes(/** @type {string} */ (status));
/** الفصل الختامي يُكتب بعد اعتماد الوثيقة رغم قفلها؟ (يبقى قفل closingState بالتاريخ قائمًا). config: إعداد البرنامج، ويغلقه post_approval_edits = off */
export const closingEditable = (/** @type {string} */ modelKey, /** @type {string | null | undefined} */ level, /** @type {string | null | undefined} */ status, /** @type {unknown} */ config = null) =>
  isClosing(modelKey, level, config) && CLOSING_AFTER.includes(/** @type {string} */ (status)) && capstoneConfig(config).post_approval_edits !== 'off';
/** عنوان القفل القصير للعرض: تاريخ الفتح أو شرطه */
export const closingAr = (/** @type {{ after?: string }} */ st) => (st?.after === 'approval' ? CLOSING_APPROVAL_AR : CLOSING_AR);

/** سبب رفض الحفظ في الفصل الختامي المقفل (القاعدة نفسها: closingState)، أو null إن كان مفتوحًا. يقرؤه حفظ النموذج في الخادم */
export function closingLock(/** @type {string} */ modelKey, /** @type {string | null | undefined} */ level, /** @type {number | null} */ end, now = Date.now(), /** @type {string | null} */ status = null, /** @type {any} */ config = null) {
  const st = closingState(modelKey, level, end, now, status, config);
  return st.deferred ? (st.after === 'approval' ? CLOSING_LOCKED_APPROVAL_AR : CLOSING_LOCKED_AR) : null;
}

// ── البطاقة المنتظرة عند المستشار: مسلّمة منذ أكثر من يومي عمل بلا قرار (وعد المراجعة المعلن APPROVAL_SLA_AR)، سطر في
// ملخص الإدارة وعدد في لوحتها، ومنه إجراء الفريق «اعتمد نيابةً أو أعد الإسناد». أيام العمل الأحد إلى الخميس ──
export const STALE_CARD_WORKING_DAYS = 2;
const WEEKEND = new Set([5, 6]);
/** أيام العمل الكاملة المنقضية من لحظة إلى أخرى (بتوقيت الرياض)، بلا الجمعة والسبت @param {string | number} from @param {number} [now] */
export function workingDaysSince(from, now = Date.now()) {
  const t0 = typeof from === 'number' ? from : Date.parse(String(from || ''));
  if (!Number.isFinite(t0) || now <= t0) return 0;
  const KSA = 3 * 36e5, day = (t) => Math.floor((t + KSA) / 864e5);
  let n = 0;
  for (let d = day(t0) + 1; d <= day(now); d++) if (!WEEKEND.has((d + 4) % 7)) n++;
  return n;
}
/** إجراء الفريق «اعتمد نيابةً أو أعد الإسناد» متاح؟ البطاقة نفسها تنتظر أكثر من يومي عمل (الحد نفسه في staleCards)
 * @param {{ status?: string, submitted_at?: string | null, learning_models?: { key?: string } | null }} sub @param {number} [now] */
export const cardTeamActionOpen = (sub, now = Date.now()) => staleCards([sub], now) === 1;
/** @param {{ status?: string, submitted_at?: string | null, review_owner?: string | null, learning_models?: { key?: string } | null }[]} rows @param {number} [now] */
export function staleCards(rows, now = Date.now()) {
  return (rows || []).filter((r) => r?.status === 'submitted' && !r.review_owner && r.learning_models?.key === CHARTER_KEY && r.submitted_at && workingDaysSince(r.submitted_at, now) > STALE_CARD_WORKING_DAYS).length;
}

/**
 * زمن الوثيقة بالدقائق لبطاقة المسار (التقديم الأول): مجموع workMinutes لفصول المشارك المحسوبة، والفصلان الختاميان خارجه دائمًا
 * لمن يؤجَّلان له (closingExcluded: التأسيسي، أو كل المستويات بإعداد البرنامج) عُرفت النهاية أم لا،
 * كما يجمعه خط الوثيقة من دقائق فصوله، فيقول الموضعان رقمًا واحدًا
 * @param {any[]} models @param {any} levels @param {any} scope @param {string | null} priority @param {string | null} since @param {number | null} end @param {number} [now] @param {any} [config] إعداد البرنامج
 */
export function docMinutes(models, levels, scope, priority, since, end, now = Date.now(), config = null) {
  return capstoneModels(models, levels, scope, null, config)
    .filter((m) => !closingExcluded(m.key, levels?.[m.dimension], null, config) && !closingState(m.key, levels?.[m.dimension], end, now, null, config).deferred)
    .reduce((a, m) => a + workMinutes(modelFields(m, levels, scope, priority, null, since)), 0);
}

// يمكن التسليم؟ كل الفصول مكتملة، والجاهزية فوق الحد، والحالة تسمح
/** @param {any} state @param {unknown} [config] إعداد البرنامج (capstoneConfig)، ودونه الافتراض */
export function canSubmit(state, config = null) {
  const cfg = capstoneConfig(config);
  if (!['draft', 'returned', undefined, null].includes(state.status)) return { ok: false, reason: 'الوثيقة قيد المراجعة أو معتمدة' };
  if (!state.scope) return { ok: false, reason: 'حدد نطاق عملك (مشروع، برنامج، محفظة) في ملفك أولًا' };
  if (!state.initiative) return { ok: false, reason: 'اكتب اسم المبادرة في بطاقة المبادرة' };
  // state.card غائبة في وثيقة بلا فصل بطاقة (برنامج لا يضعها في الوثيقة): لا بوابة
  // gate: إعداد الدفعة (cardGateOf)، يمرره الخادم في العرض والإرسال معًا؛ غيابه يعني اشتراط الاعتماد
  if (state.card) { const g = cardGate(state.card.status, state.card.gate); if (!g.ok) return { ok: false, reason: g.reason }; }
  // الفصل الختامي (closingState وclosingExcluded، بمستوى المشارك وإعداد برنامجه) لا يمنع التقديم الأول، مقفلًا كان أو مفتوحًا
  const open = state.sections.filter((s) => isRequiredChapter(s) && !s.complete);
  if (open.length) return { ok: false, reason: `فصول لم تكتمل: ${open.map((s) => s.title).slice(0, 5).join('، ')}` };
  const blocked = (state.checks || []).filter((x) => x.blocking && !x.ok);
  if (blocked.length) return { ok: false, reason: `فحوص لازمة قبل التقديم: ${blocked.map((x) => x.title).join('، ')}` };
  if (cfg.sponsor_required && !state.sponsor) return { ok: false, reason: SPONSOR_REQUIRED_AR };
  if (state.readiness < cfg.ready_min) return { ok: false, reason: readinessReason(state, cfg.ready_min) };
  return { ok: true };
}

// سبب المنع بالجاهزية يسمي الفحوص المفتوحة نفسها، فلا يقرأ المشارك رقمًا لا يعرف ما يرفعه (تصور الوثيقة الموحد، م1)
const openChecks = (/** @type {any} */ state) => (state.checks || []).filter((/** @type {any} */ x) => !x.ok && !x.blocking);
/** رأس سبب المنع بالجاهزية، واحد لرسالة الإرسال وعمود الجاهزية في جدول التقدم @param {number} readiness @param {number} [min] */
export const readinessHeadAr = (readiness, min = READY_MIN) => `الجاهزية ${readiness}% وتلزم ${min}%.`;
/** @param {any} state */
function readinessReason(state, min = READY_MIN) {
  const names = openChecks(state).map((/** @type {any} */ x) => x.title);
  const head = readinessHeadAr(state.readiness, min);
  return names.length ? `${head} عالج فحوص الاتساق المفتوحة: ${names.slice(0, 5).join('، ')}${names.length > 5 ? '، وغيرها' : ''}.` : `${head} أكمل الفصول المفتوحة.`;
}

/**
 * قائمة مهام الإرسال (تصور الوثيقة الموحد 4.4): ثلاث مجموعات مشتقة من مدخلات canSubmit نفسها، فلا تقول القائمة غير ما يقوله الزر.
 * required: ما يمنع الإرسال الآن، وفارغة إذا وفقط إذا سمح canSubmit (للمسودة والمعادة). improve: فحوص لا تمنع.
 * deferred: الفصلان الختاميان المؤجلان بتاريخ فتحهما. لكل بند section (مفتاح الفصل) ليقفز إليه المشارك، أو target لغير الفصول
 * @param {any} state مدخلات canSubmit، وكل فصل فيه key
 * @param {unknown} [config] إعداد البرنامج (capstoneConfig)
 */
export function submitTasks(state, config = null) {
  const cfg = capstoneConfig(config);
  /** @type {any[]} */ const required = [];
  const editable = ['draft', 'returned', undefined, null].includes(state.status);
  const charter = CHARTER_KEY;
  if (editable) {
    if (!state.scope) required.push({ key: 'scope', title: 'حدد نطاق عملك (مشروع، برنامج، محفظة) في ملفك', target: 'profile' });
    if (!state.initiative) required.push({ key: 'initiative', title: 'اكتب اسم المبادرة في بطاقة المبادرة', section: charter });
    if (state.card) {
      const g = cardGate(state.card.status, state.card.gate);
      // المعادة: بند «راجع بطاقتك» مربوط بالفصول المتأثرة (cardReviewTask)، وإلا سبب البوابة
      const back = cardReviewTask(state.card.status, state.card.bound || []);
      if (back) required.push(back); else if (!g.ok) required.push({ key: 'card', title: g.reason, section: charter });
    }
    for (const s of state.sections || []) if (isRequiredChapter(s) && !s.complete) required.push({ key: `section:${s.key}`, title: `أكمل فصل «${s.title}»`, detail: s.missing?.length ? countMissing(s.missing.length) : null, section: s.key });
    for (const x of (state.checks || []).filter((/** @type {any} */ c) => c.blocking && !c.ok)) required.push({ key: `check:${x.key}`, title: x.title, detail: x.detail || null, check: x.key });
    if (cfg.sponsor_required && !state.sponsor) required.push({ key: 'sponsor', title: SPONSOR_REQUIRED_AR, section: charter });
    if (!required.length && state.readiness < cfg.ready_min) required.push({ key: 'readiness', title: `ارفع الجاهزية إلى ${cfg.ready_min}% (هي الآن ${state.readiness}%)`, detail: readinessReason(state, cfg.ready_min) });
  }
  const improve = openChecks(state).map((/** @type {any} */ x) => ({ key: `check:${x.key}`, title: x.title, detail: x.detail || null, check: x.key }));
  // «بعد التنفيذ»: للوثيقة قبل تقديمها وحدها؛ بعد التقديم لا يُعرض الختاميان فيما بقي (لهما مجموعتهما في الخط)
  const deferred = (editable ? state.sections || [] : []).filter((/** @type {any} */ s) => s.deferred).map((/** @type {any} */ s) => ({ key: `section:${s.key}`, title: s.title, opens_at: s.opens_at || null, deferred_ar: s.deferred_ar || null, section: s.key }));
  return { required, improve, deferred };
}
const countMissing = (/** @type {number} */ n) => (n === 1 ? 'حقل واحد ناقص' : n === 2 ? 'حقلان ناقصان' : n <= 10 ? `${n} حقول ناقصة` : `${n} حقلًا ناقصًا`);

// من أعاد الوثيقة المعادة: الأحدث بين رفض الراعي ومراجعة المستشار. حالة الراعي لا تُصفَّر بإعادة التسليم
// (تبقى في السجل)، فبعد «قبول ← رفض الراعي ← إعادة تسليم ← إعادة من المستشار» كانت الواجهة تعرض ملاحظة الراعي
// القديمة وتخفي ملاحظات المستشار الجديدة على التحسين الوحيد المتاح (p-capstone-2، تدقيق 2026-11-11).
/** @param {{ status?: string, review?: { reviewed_at?: string | null } | null, sponsor?: { status?: string | null, at?: string | null } | null }} c */
export function returnedBy(c) {
  if (c?.status !== 'returned') return null;
  if (c.sponsor?.status !== 'declined') return 'advisor';
  const reviewed = Date.parse(c.review?.reviewed_at || ''), declined = Date.parse(c.sponsor.at || '');
  return reviewed > declined ? 'advisor' : 'sponsor';
}

// الإطار الذي ينتمي إليه كل فصل، لترتيب الفهرس وألوانه
export const dimensionIndex = (d) => Math.max(0, DIMENSIONS.indexOf(d));

/** حال الفصل في ملف المشارك (CHAPTER_STATUS_AR): فارغ ما لم يُحفظ فيه شيء، ثم حال تسليمه كما هو
 * @param {{ status?: string | null, updated_at?: string | null }} s فصل من sectionView */
export function chapterState(s) {
  if (['submitted', 'reviewed', 'returned'].includes(s?.status)) return s.status;
  return s?.updated_at || s?.status === 'draft' ? 'draft' : 'empty';
}

// ── حالة الوثيقة الواحدة في قائمة الإدارة وملف المشارك وصفحة المراجعة ──
// ما قيد البناء (مسودة أو أُعيد للتحسين) جاهزيته حية من فصوله الآن (build في capstone.ts)، وما سُلّم فما بعده
// جاهزيته المحفوظة عند التسليم (الفصول مقفلة بعده). من بدأ بطاقته ولا صف له: مسودة.
export const LIVE_READINESS = Object.freeze(['draft', 'returned']);
/** @param {{ status?: string | null, readiness?: number | null } | null} row صف capstones أو null
 *  @param {number | null} live الجاهزية الحية إن حُسبت */
export function capstoneState(row, live = null) {
  const status = row?.status || 'draft';
  const stored = row?.readiness ?? null;
  const readiness = LIVE_READINESS.includes(status) ? (live ?? stored) : (stored ?? live);
  return { status, readiness: readiness == null ? null : Math.round(Number(readiness)) };
}

/** «قُدّمت» وثيقة المبادرة: قُدّمت فما بعدها. المسودة والمعادة للتحسين وما لم يبدأ: لم تُقدَّم.
 *  كانت «أتمّ» بقرار المالك 2026-12-02، ثم فُصلت بقراره 2026-12-09: «أتمّ» صارت المعتمدة المكتملة بكل بنودها (fullyComplete في
 *  doc-summary.js)، وتبقى هذه باسمها الصريح «قُدّمت». لا تحكم شهادة ولا شرطًا: عرض وحده (initiativeStatusFor)
 *  @param {string | null | undefined} status حالة صف capstones */
export const capstoneSubmitted = (status) => !!status && !['draft', 'returned'].includes(String(status));

/** صفوف قائمة الوثائق: صفوف capstones، ثم من بدأ بطاقته (تسليم CHARTER_KEY) ولا صف له مسودةً، مرة واحدة لكل مشارك.
 *  live: { [participant_id]: جاهزية حية } لما قيد البناء. المصدر نفسه الذي يقرأ منه ملف المشارك (capstoneState)
 *  @param {{ capstones?: any[], started?: any[], live?: Record<string, number | null>, status?: string | null }} src */
export function capstoneListRows({ capstones = [], started = [], live = {}, status = null }) {
  const rows = [], have = new Set();
  const push = (r) => {
    if (have.has(r.participant_id)) return;
    have.add(r.participant_id);
    const s = capstoneState(r, live[r.participant_id] ?? null);
    if (status && s.status !== status) return;
    rows.push({ ...r, ...s });
  };
  for (const r of capstones) push(r);
  for (const s of started) push({ participant_id: s.participant_id, status: null, readiness: null, revisions: 0, submitted_at: null, reviewed_at: null, score: null, sponsor_status: null, approved_at: null, participants: s.participants });
  return rows;
}

/**
 * نوع إعادة المستشار للوثيقة (م2):
 * counted: من التحسين المتاح (MAX_REVISIONS). sponsor_round: الجولة الواحدة بعد إعادة الراعي، لا تُحسب منه.
 * exceptional: بعد الاستنفاد بطلب صريح وسبب مكتوب في سجل التدقيق، لا تُحسب منه. exhausted: لا إعادة.
 * @param {{ revisions?: number|null, sponsor_status?: string|null, sponsor_round_used?: boolean, exceptional?: unknown }} c
 * @param {unknown} [config] إعداد البرنامج (capstoneConfig)
 */
export function returnKind(c, config = null) {
  if (c.sponsor_status === 'declined' && !c.sponsor_round_used) return 'sponsor_round';
  if ((c.revisions || 0) < capstoneConfig(config).max_revisions) return 'counted';
  return c.exceptional === true ? 'exceptional' : 'exhausted';
}

/**
 * الفصلان الختاميان اللذان فُتحا الآن لمشارك يؤجَّلان له (م2): زال قفلهما بقاعدة closingState نفسها: بلوغ آخر أسبوعين إن عُرفت النهاية
 * (ولم ينته برنامجه)، أو اعتماد الوثيقة (status) إن لم تُعرف. يقرؤه مجدول التنبيه ليرسل تنبيهًا واحدًا (يمنع تكراره سطر التدقيق)
 * @param {{ key: string, title_ar?: string, dimension?: string }[]} models
 * @param {Record<string, string>|null} content
 * @param {number|null} end
 * @param {number} [now]
 * @param {string|null} [status] حالة الوثيقة
 * @param {any} [config] إعداد البرنامج
 */
export function closingOpened(models, content, end, now = Date.now(), status = null, config = null) {
  if (end != null && now > end) return [];
  return (models || []).filter((m) => isClosing(m.key, content?.[m.dimension || ''], config) && !closingState(m.key, content?.[m.dimension || ''], end, now, status, config).deferred);
}

// ── حماية مفاتيح الحقول في محرر النموذج (التصور 4.6، م4) ──
// الحقول التي تقرؤها الفحوص (capstoneChecks) بمفتاحها: تغيير مفتاحها أو حذفه يُسقط الفحص بصمت. يحرسها اختبار يقرأ مصدر الفحوص
export const CHECK_FIELD_KEYS = Object.freeze({
  [CHARTER_KEY]: ['title', 'start', 'end', 'sponsor_email'], governance: ['raci'], procurement: ['items', 'need'], raid: ['items'], roadmap: ['tranches'],
  schedule: ['activities'], wbs: ['packages'], 'benefits-register': ['benefits'], 'cost-plan': ['items'], 'evidence-plan': ['plan'],
  'options-analysis': ['options'], 'portfolio-review': ['criteria'],
});
/** مفاتيح حقول النموذج المقفلة وسبب كل منها: تقرؤها الفحوص، أو يستورد منها نموذج آخر
 * @param {string} modelKey @param {{ key?: string, title_ar?: string, fields?: any[] }[]} models @returns {Record<string, string>} */
export function lockedFieldKeys(modelKey, models) {
  /** @type {Record<string, string>} */ const out = {};
  for (const k of /** @type {Record<string, string[]>} */ (CHECK_FIELD_KEYS)[modelKey] || []) out[k] = 'تعتمد عليه فحوص الوثيقة';
  for (const m of models || []) for (const f of m.fields || []) {
    if (modelKey && f?.import && f.import.model === modelKey && f.import.field && !out[f.import.field]) out[f.import.field] = `يستورد منه «${m.title_ar || m.key}»`;
  }
  return out;
}
/**
 * حفظ حقول نموذج قائم: مفتاح زال (تغيير مفتاح أو حذف) مقفل لا يُقبل، وما له إجابات مشاركين لا يُحذف إلا بتأكيد صريح (drop)
 * @param {{ before: any[], after: any[], modelKey: string, models: any[], answered: Iterable<string>, drop?: string[] }} a
 * @returns {{ code: string, message: string } | null}
 */
export function fieldKeyChange({ before, after, modelKey, models, answered, drop = [] }) {
  const now = new Set((after || []).map((f) => f?.key));
  const gone = (before || []).map((f) => f?.key).filter((k) => k && !now.has(k));
  if (!gone.length) return null;
  const locked = lockedFieldKeys(modelKey, models);
  const hard = gone.filter((k) => locked[k]);
  if (hard.length) return { code: 'field_locked', message: `لا يُحذف الحقل ولا يُغيَّر مفتاحه: ${hard.map((k) => `${k} (${locked[k]})`).join('، ')}` };
  const ans = new Set(answered), ok = new Set(drop || []);
  const lost = gone.filter((k) => ans.has(k) && !ok.has(k));
  if (lost.length) return { code: 'field_answered', message: `لهذه الحقول إجابات مشاركين، وحذفها يخفيها من وثائقهم: ${lost.join('، ')}. أكّد الحذف صراحة` };
  return null;
}

// ── لوحة القرار في صفحة المبادرة عند الإدارة (تدقيق نقاط القرار 2026-11-30) ──
// حالة واحدة يحسبها الخادم من حالة الوثيقة وبطاقتها وطلب تحديث الجوهر ومن قرر، فتقرأ الواجهة المرحلة ومن ينتظر منه الفعل
// ومنذ متى وما المتاح، ولا تعيد حساب قاعدة. القرارات نفسها تبقى في مواضعها (capstone.ts adminReview، admin.ts cardAction)
export const DECISION_WAITING_AR = Object.freeze({ participant: 'المشارك', reviewer: 'المراجع', sponsor: 'الراعي', admin: 'الإدارة', none: 'لا أحد' });
export const DECISION_STAGE_AR = Object.freeze({
  draft: 'الوثيقة مسودة لم تُقدَّم بعد، فلا تقييم ولا إعادة لها قبل أن يقدّمها المشارك.',
  submitted: 'قدّم المشارك الوثيقة، وهي بانتظار القرار: تقييم بالمعيار أو إعادة للتحسين.',
  returned: 'أُعيدت الوثيقة للتحسين، والفعل الآن عند المشارك حتى يعيد تقديمها.',
  accepted: 'قُيّمت الوثيقة، وتُعتمد بدرجتها حين تنقضي مهلة إعادة التقديم، أو بزر «اعتماد المقبولة المعلقة» إن كانت تنتظر راعيًا.',
  approved: 'اعتُمدت الوثيقة نهائيًا، ولا تراجع عن الاعتماد.',
});
// ما لا يُتاح ولماذا، سطر ثابت يقرؤه الأدمن بدل غياب الزر
export const DECISION_NOTES_AR = Object.freeze({
  living: 'فصول الوثيقة لا تُقبل ولا تُعاد منفردة (الوثيقة الحية): ملاحظتك على الفصل المسلَّم لا تقفله، والإعادة للوثيقة كاملة بعد تقديمها.',
  unsent_chapter: 'الفصل الذي لم يسلّمه المشارك بعد لا تُكتب عليه ملاحظة حتى يسلّمه.',
  no_withdraw: 'الوثيقة المرسلة لا ترجعها الإدارة إلى مسودة؛ يسحبها المشارك قبل بدء المراجعة إن شاء.',
  final: 'لا تراجع عن القبول ولا عن الاعتماد بعد تنفيذهما.',
  score: 'التقييم الختامي يُحسب بمعادلة البرنامج ويُجمَّد عند الرفع، وليس قرارًا يدويًا.',
});
const PENDING_CARD = 'submitted';
/**
 * @param {{ capstone?: any, card?: any, capDecider?: string|null, cardDecider?: string|null, coreUpdate?: any, cardOpen?: boolean }} x
 */
export function decisionState({ capstone = null, card = null, capDecider = null, cardDecider = null, coreUpdate = null, cardOpen = false } = {}) {
  const c = capstone || { status: 'draft' };
  const stage = ['draft', 'submitted', 'returned', 'accepted', 'approved'].includes(c.status) ? c.status : 'draft';
  const cardPending = card?.status === PENDING_CARD;
  const waiting = stage === 'draft' ? (cardPending ? 'reviewer' : 'participant')
    : stage === 'submitted' ? 'reviewer'
    : stage === 'returned' ? 'participant'
    // بعد قرار 2026-12-02: المقيَّمة تنتظر راعيًا إن دُعي قبله، وإلا فالمشارك في مهلة إعادة التقديم
    : stage === 'accepted' ? (c.sponsor_status === 'pending' ? 'sponsor' : 'participant')
    : coreUpdate?.sent ? 'reviewer' : 'none';
  const since = stage === 'draft' ? (cardPending ? card.submitted_at : c.updated_at || card?.updated_at || null)
    : stage === 'submitted' ? c.submitted_at
    : stage === 'returned' ? c.reviewed_at
    : stage === 'accepted' ? c.sponsor_invited_at || c.reviewed_at
    : c.approved_at;
  return {
    stage, waiting_on: waiting, since: since || null, line: DECISION_STAGE_AR[stage],
    final: stage === 'approved',
    decided_by: ['returned', 'accepted', 'approved'].includes(stage) && c.reviewed_at ? capDecider || 'advisor' : null,
    decided_at: ['returned', 'accepted', 'approved'].includes(stage) ? c.reviewed_at || null : null,
    card: card ? {
      id: card.id, status: card.status, submitted_at: card.submitted_at || null, reviewed_at: card.reviewed_at || null,
      decided_by: ['reviewed', 'returned'].includes(card.status) ? cardDecider || 'advisor' : null,
      // القرار على البطاقة متاح ما دامت بانتظار المراجعة؛ إعادة الإسناد للفريق بعد يومي عمل (cardTeamActionOpen)
      decidable: cardPending, reassign_open: cardPending && !!cardOpen,
    } : null,
  };
}
