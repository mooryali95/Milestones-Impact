// ════════════════════════════════════════════════════════════════
// إعداد الاجتياز للدفعة (المرحلة هـ): cohorts.delivery.pass، بلا جدول ولا عمود جديد
// ════════════════════════════════════════════════════════════════
// { formula: 1|2 (اختيار صريح؛ غيابه = بتاريخ البدء passFormulaOf)، doc_threshold، rubric (تخصيص الدفعة فوق البرنامج)،
//   opted_in_by، opted_in_at (من نقل دفعة جارية إلى الصيغة المركّبة ومتى، بعد معاينة) }. منطق خالص.
import { capstoneConfig, cleanRubricDef, DOC_SCALE_ID, effectiveRubric } from './capstone.js';
import { appliedRubric, rubricFingerprint } from './capstone-assessments.js';
import { passFloorOf, passFormulaOf, PASS_FORMULA } from './pass.js';

/** ما تخصصه الدفعة من إعداد الوثيقة: يُدمج فوق إعداد البرنامج في capstoneSettingsOf */
export function cohortCapstoneOverride(cohort) {
  const x = cohort?.delivery?.pass;
  if (!x || typeof x !== 'object') return {};
  /** @type {Record<string, any>} */ const out = {};
  if (Number.isFinite(Number(x.doc_threshold)) && x.doc_threshold !== null && x.doc_threshold !== '') out.doc_threshold = Number(x.doc_threshold);
  if (Array.isArray(x.rubric) && x.rubric.length) out.rubric = x.rubric;
  return out;
}

/**
 * إعداد الاجتياز للدفعة كما يُحفظ. cohort: الصف الحالي، started: هل بدأت (جارية). يرمي برسالة عربية.
 * نقل دفعة جارية إلى المركّبة يلزمه تأكيد بعد معاينة (confirm)، ويُسجَّل من نقلها ومتى
 * floorLocked: صدر قرار مجمَّد في الدفعة، فلا يتغير إعفاء حد المعيار (P-04 ش4)
 * @param {any} raw @param {any} cohort @param {{ by?: string|null, now?: string, started?: boolean, confirm?: boolean, floorLocked?: boolean }} [opts]
 */
export function cleanCohortPass(raw, cohort, { by = null, now = new Date().toISOString(), started = false, confirm = false, floorLocked = false } = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const prev = cohort?.delivery?.pass && typeof cohort.delivery.pass === 'object' ? cohort.delivery.pass : {};
  /** @type {Record<string, any>} */ const out = {};
  const f = r.formula === '' || r.formula == null ? null : Number(r.formula);
  if (f !== null && f !== 1 && f !== 2) throw new Error('صيغة الاجتياز 1 (القائمة) أو 2 (المركّبة)');
  const before = passFormulaOf(cohort);
  const after = f ?? passFormulaOf({ ...cohort, delivery: { ...(cohort?.delivery || {}), pass: {} } });
  if (started && after === PASS_FORMULA.combined && before !== PASS_FORMULA.combined && !confirm) {
    throw new Error('الدفعة جارية: اعرض المعاينة أولًا ثم أكّد نقلها إلى الصيغة المركّبة');
  }
  if (f !== null) out.formula = f;
  if (after === PASS_FORMULA.combined && before !== PASS_FORMULA.combined) { out.opted_in_by = by; out.opted_in_at = now; }
  else if (after === PASS_FORMULA.combined && prev.opted_in_at) { out.opted_in_by = prev.opted_in_by || null; out.opted_in_at = prev.opted_in_at; }
  if (r.doc_threshold !== undefined && r.doc_threshold !== null && r.doc_threshold !== '') {
    const t = Math.round(Number(r.doc_threshold));
    if (!Number.isFinite(t) || t < 0 || t > 100) throw new Error('عتبة الوثيقة من 0 إلى 100');
    out.doc_threshold = t;
  }
  // الإطار شرط لمعيار جديد أو معدَّل وحده: المحفوظ قبل الشرط يُعاد كما هو فلا يُمنع حفظ إعداد آخر بسببه
  const rubric = cleanRubricDef(r.rubric, { strict: rubricChanged(prev.rubric, r.rubric) });
  if (rubric) out.rubric = rubric;
  // إعفاء الدفعة من حد المعيار (P-04 ش4): false وحدها تُخزَّن، وغياب الحقل يُبقي ما كان، ويُقفل بعد أول قرار مجمَّد
  const prevWaived = prev.floor === false;
  const waived = r.floor === undefined ? prevWaived : r.floor === false;
  if (r.floor !== undefined && r.floor !== true && r.floor !== false) throw new Error('إعفاء حد المعيار نعم أو لا');
  if (waived !== prevWaived && floorLocked) throw new Error('صدرت قرارات في الدفعة، فلا يتغير إعفاء حد المعيار');
  if (waived) out.floor = false;
  return out;
}

/** هل تغيّر المعيار المخصص عما حُفظ؟ بالتنظيف غير الصارم نفسه، فالمعيار المحفوظ قبل اشتراط الإطار ويُعاد كما هو «لم يتغير»
 * @param {any} prev @param {any} next */
export function rubricChanged(prev, next) {
  const norm = (/** @type {any} */ x) => { try { return JSON.stringify(cleanRubricDef(x)); } catch { return `!${JSON.stringify(x ?? null)}`; } };
  return norm(prev) !== norm(next);
}

/** الإعداد الساري للوثيقة من المخزن (نسخة الدفعة أو البرنامج) وتخصيص الدفعة فوقه، ومعه حد المعيار (P-04): نفاذه في الدفعة
 * (passFloorOf) والمعايير النافذة، لحقوق إعادة التقديم (pass.js reviewRights) ومحفز floor من المصدر نفسه. يقرؤه programs.ts capstoneSettingsFrom
 * @param {any} cohort @param {any} stored capstone_settings المخزنة أو null @param {string|null} [from] للاختبار وحده */
export function capstoneSettingsFor(cohort, stored, from) {
  const cfg = capstoneConfig({ ...(stored || {}), ...cohortCapstoneOverride(cohort) });
  return { ...cfg, pass_floor: from === undefined ? passFloorOf(cohort) : passFloorOf(cohort, from), floor_rubric: effectiveRubric(cfg) };
}

// ── قفل المعيار بعد أول تقييم (اعتمده المالك، الخيار أ) ──
// بعد أول تقييم رسمي لعضو في الدفعة يُقفل معيارها النافذ: لا يتغير (ولا معيار برنامج ترثه) إلا بسبب مكتوب، ويُسجَّل
// التجاوز ببصمتي المعيار قبله وبعده. التقييم الرسمي: قرار خبير أو رأي ثانٍ أو تظلم أو لجنة، لا اقتراح آلي ولا خط أساس ولا طلب تعديل
export const RUBRIC_LOCK_KINDS = Object.freeze(['expert', 'second', 'appeal', 'panel']);
export const RUBRIC_LOCK_SKIP = Object.freeze(['baseline', 'request', 'suggest']);
export const RUBRIC_REASON_MIN = 10;
/** بصمة المعيار النافذ (بلا مستويات ولا أولوية) بصيغة بصمة التقييم نفسها @param {any} def */
export const rubricDefFingerprint = (def) => rubricFingerprint(appliedRubric(effectiveRubric(def)), DOC_SCALE_ID);
/**
 * حكم القفل عند الحفظ: يعيد { changed, before, after } ببصمتين، أو يرمي برسالة عربية إن كان مقفلًا بلا سبب كافٍ
 * @param {{ locked: boolean, before: any, after: any, reason?: unknown }} x
 */
export function rubricLockCheck({ locked, before, after, reason }) {
  const fb = rubricDefFingerprint(before), fa = rubricDefFingerprint(after);
  const changed = fb !== fa;
  const why = String(reason ?? '').trim();
  if (changed && locked && why.length < RUBRIC_REASON_MIN) throw new Error(`المعيار مقفل بعد أول تقييم: اكتب سبب التغيير (${RUBRIC_REASON_MIN} أحرف على الأقل)`);
  return { changed, override: changed && locked, before: fb, after: fa, reason: changed && locked ? why : null };
}
