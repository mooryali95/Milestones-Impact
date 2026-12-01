// ════════════════════════════════════════════════════════════════
// إعداد الاجتياز للدفعة (المرحلة هـ): cohorts.delivery.pass، بلا جدول ولا عمود جديد
// ════════════════════════════════════════════════════════════════
// { formula: 1|2 (اختيار صريح؛ غيابه = بتاريخ البدء passFormulaOf)، doc_threshold، rubric (تخصيص الدفعة فوق البرنامج)،
//   opted_in_by، opted_in_at (من نقل دفعة جارية إلى الصيغة المركّبة ومتى، بعد معاينة) }. منطق خالص.
import { cleanRubricDef } from './capstone.js';
import { passFormulaOf, PASS_FORMULA } from './pass.js';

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
 * @param {any} raw @param {any} cohort @param {{ by?: string|null, now?: string, started?: boolean, confirm?: boolean }} [opts]
 */
export function cleanCohortPass(raw, cohort, { by = null, now = new Date().toISOString(), started = false, confirm = false } = {}) {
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
  const rubric = cleanRubricDef(r.rubric);
  if (rubric) out.rubric = rubric;
  return out;
}
