// ════════════════════════════════════════════════════════════════
// الاجتياز والوثيقة (المرحلة هـ، التصور v4 وتصور المنظومة): التعريف الواحد لـ«اجتاز البرنامج»
// ════════════════════════════════════════════════════════════════
// منطق خالص (يستورد قاعدة العد من optional.js وحدها)، يقرؤه التقييم الختامي (final.js computeFinal وstatusAfterFinal) والشهادة (certificates.ts)
// والحالة المحسوبة (logic.js finalPassed). فلا يُعرَّف الاجتياز في موضع ثانٍ.
//
// صيغتان بإصدار:
// 1 (القائمة): الاجتياز قرار التقييم الختامي المعتمد وحده (اجتاز، اجتاز بملاحظات)، والوثيقة مكوّن موزون فيه.
// 2 (المركّبة): إتمام التدريب شرط، والوثيقة بدرجة مستقلة من 100 وعتبة. الدفعة الأقصر من 21 يومًا (أو بلا وثيقة)
//    يحل فيها التقييم الختامي محل الوثيقة. ودرجة الوثيقة تخرج من أوزان المنصة، وتُعاد الأوزان الباقية نسبيًا.
// الدفعات الجارية تبقى على الصيغة 1 ما لم يخترها المدير بعد معاينة (cohorts.delivery.pass.formula)، والنتائج المجمدة
// (تقييم مرفوع أو معتمد بلقطته) لا يُعاد حسابها أبدًا.

import { countedItems } from './optional.js';
import { DOC_RETURNED_AR, fmtPct, PASS_FLOOR_AR, PASS_FLOOR_RULE_AR, PROGRESS_TERMS_AR, TERMS } from './labels.js';

// قرارا الاجتياز في التقييم الختامي: المصدر الواحد للقائمة (final.js يعيد تصديرها)
export const PASSING = Object.freeze(['pass', 'pass_notes']);

export const PASS_FORMULA = Object.freeze({ legacy: 1, combined: 2 });
// الدفعات التي تبدأ من هذا اليوم تأخذ الصيغة المركّبة تلقائيًا. ما بدأ قبله جارٍ فيبقى على صيغته
export const PASS_V2_FROM = '2026-12-02';
// الدفعة الأقصر من هذا (بالأيام) لا تتسع لوثيقة تُقيَّم ويُعاد تقديمها، فيحل التقييم الختامي محلها
export const SHORT_COHORT_DAYS = 21;
export const DOC_THRESHOLD_DEFAULT = 60;

export const PASS_BASIS_AR = Object.freeze({
  final: 'قرار التقييم الختامي',
  document: 'إتمام التدريب ودرجة الوثيقة',
  final_alt: 'إتمام التدريب والتقييم الختامي',
});

const dayOf = (v) => (v ? String(v).slice(0, 10) : null);
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

/** سطر درجة الوثيقة المستقلة كما يُعرض في كل شاشة @param {number|null|undefined} score */
export const docScoreLineAr = (score) => (score == null ? 'درجة الوثيقة: لم تُسجَّل بعد' : `درجة الوثيقة: ${Math.round(Number(score))} من 100`);

/** تقييم ختامي معتمد بقرار اجتياز. f: صف final_evaluations أو { status, decision } أو { passed } */
export function finalPasses(f) {
  if (!f) return false;
  if (f.passed === true) return true;
  return f.status === 'approved' && PASSING.includes(String(f.decision || f.snapshot?.decision || ''));
}
/** قرار اجتياز (بلا شرط الاعتماد): ما يجعل الاعتماد يُصدر الشهادة وينقل الحالة */
export const passingDecision = (decision) => PASSING.includes(String(decision || ''));

/** صيغة الاجتياز لدفعة: الاختيار الصريح في إعدادها، وإلا بتاريخ بدئها. الافتراضية وغير المؤرخة على القائمة */
export function passFormulaOf(cohort) {
  const set = num(cohort?.delivery?.pass?.formula);
  if (set === 1 || set === 2) return set;
  const s = dayOf(cohort?.starts_on);
  return !cohort?.is_default && s && s >= PASS_V2_FROM ? PASS_FORMULA.combined : PASS_FORMULA.legacy;
}

// ── حد المعيار (P-04): لا اجتياز بالوثيقة مع مستوى 1 من 4 في أي معيار من القرار الرسمي ──
// علم داخل الصيغة المركّبة للدفعات اللاحقة وحدها. يُشحن مطفأً: تاريخ التفعيل محجوز للمالك، فلا تلتقطه أي دفعة ما بقي null.
// الحد ثابت عند المستوى الأول (قرار منهجي لا إعداد)
/** @type {string|null} */
export const PASS_FLOOR_FROM = null;
// (د) حارس التفعيل: لا يلتقط أي تاريخ دفعةً بدأت قبل دمج القاعدة، ولو ضُبط PASS_FLOOR_FROM قبله
export const PASS_FLOOR_EARLIEST = '2026-12-08';
/** هل حد المعيار نافذ في دفعة. الإطفاء الصريح (delivery.pass.floor = false) يغلب، والتفعيل بالتاريخ وحده
 * @param {any} cohort @param {string|null} [from] للاختبار وحده؛ الافتراض PASS_FLOOR_FROM */
export function passFloorOf(cohort, from = PASS_FLOOR_FROM) {
  if (!cohort || cohort.is_default || passFormulaOf(cohort) !== PASS_FORMULA.combined) return false;
  if (cohort?.delivery?.pass?.floor === false) return false;
  const f = dayOf(from), s = dayOf(cohort.starts_on);
  return !!f && !!s && s >= f && s >= PASS_FLOOR_EARLIEST;
}

/** حال حد المعيار لدفعة كما تعرضه الإدارة (ربط الواجهة، P-04 ش4)، من شروط passFloorOf نفسها فلا تُعرَّف في موضع ثانٍ.
 * state: on نافذ · waived أعفتها الإدارة · not_activated لم يُحدَّد تاريخ التفعيل · before بدأت قبل التفعيل · not_combined ليست على المركّبة
 * eligible: تنفذ فيها القاعدة لولا الإعفاء، فلا يُعرض مفتاح الإعفاء إلا حينها
 * @param {any} cohort @param {string|null} [from] @returns {{ state: string, eligible: boolean, from: string|null }} */
export function passFloorState(cohort, from = PASS_FLOOR_FROM) {
  const f = dayOf(from) || null;
  const waived = cohort?.delivery?.pass?.floor === false;
  const base = cohort ? { ...cohort, delivery: { ...(cohort.delivery || {}), pass: { ...(cohort.delivery?.pass || {}), floor: undefined } } } : cohort;
  const eligible = passFloorOf(base, from);
  if (!cohort || cohort.is_default || passFormulaOf(cohort) !== PASS_FORMULA.combined) return { state: 'not_combined', eligible: false, from: f };
  if (eligible) return { state: waived ? 'waived' : 'on', eligible: true, from: f };
  return { state: f ? 'before' : 'not_activated', eligible: false, from: f };
}

/** أدنى مستوى في درجات معايير بقائمة معايير نافذة (منطق خالص، capstone.js rubricMinLevel تمرر إليه rubricOf(def)).
 * null بلا معايير أو بمفتاح ناقص أو خارج 1..4 @param {any} scores @param {{ key: string, title: string }[]} criteria
 * @returns {{ min_level: number|null, floor: { key: string, title: string }[] }} */
export function minLevelOf(scores, criteria) {
  const list = Array.isArray(criteria) ? criteria : [];
  if (!list.length) return { min_level: null, floor: [] };
  let min = 4;
  const floor = [];
  for (const r of list) {
    const s = Math.round(Number(scores?.[r.key]));
    if (!(s >= 1 && s <= 4)) return { min_level: null, floor: [] };
    if (s < min) min = s;
    if (s === 1) floor.push({ key: r.key, title: r.title });
  }
  return { min_level: min, floor };
}

/** «الوثيقة اجتازت»: المصدر الواحد لـpassOutcome وreviewRights. الدرجة مقرّبة إلى عدد صحيح قبل المقارنة بالعتبة (T-34)،
 * وحد المعيار حين يكون نافذًا (floor) وأدنى مستوى 1 @param {{ score?: unknown, threshold: number, floor?: boolean, min_level?: unknown }} x */
export function docPasses({ score = null, threshold, floor = false, min_level = null }) {
  const s = score == null || score === '' || !Number.isFinite(Number(score)) ? null : Math.round(Number(score));
  const floorHit = floor === true && s != null && s >= threshold && num(min_level) === 1;
  return { score: s, ok: s != null && s >= threshold && !floorHit, floor_hit: floorHit };
}

/** الرسوب بحد المعيار وحده (P-04، م8): محفز floor للرأي الثاني. من docPasses وminLevelOf نفسيهما، فالدرجة مقرّبة (T-34)
 * والعتبة كما في passOutcome، فلا يُعرَّف الحد في موضع ثانٍ. floor: الحد نافذ في إعداد الدفعة (cfg.pass_floor)
 * @param {{ score?: unknown, threshold?: unknown, floor?: boolean, scores?: any, criteria?: { key: string, title: string }[] }} x */
export function floorOnlyFail({ score = null, threshold = null, floor = false, scores = null, criteria = [] } = {}) {
  if (floor !== true) return false;
  const t = Number.isFinite(num(threshold)) ? Math.max(0, Math.min(100, Math.round(num(threshold)))) : DOC_THRESHOLD_DEFAULT;
  return docPasses({ score, threshold: t, floor: true, min_level: minLevelOf(scores, criteria).min_level }).floor_hit;
}

/** مدة الدفعة بالأيام شاملة يومي البدء والنهاية، أو null بلا تاريخين */
export function cohortDays(cohort) {
  const s = dayOf(cohort?.starts_on), e = dayOf(cohort?.ends_on);
  if (!s || !e) return null;
  return Math.round((Date.parse(`${e}T00:00:00Z`) - Date.parse(`${s}T00:00:00Z`)) / 864e5) + 1;
}

/** أساس الاجتياز في الصيغة المركّبة: الوثيقة، أو التقييم الختامي بديلًا في الدفعة القصيرة أو بلا وثيقة
 * @param {{ formula: number, docEnabled?: boolean, days?: number|null }} o */
export function passBasis({ formula, docEnabled = true, days = null }) {
  if (formula !== PASS_FORMULA.combined) return 'final';
  return docEnabled && (days == null || days >= SHORT_COHORT_DAYS) ? 'document' : 'final_alt';
}

/** إتمام التدريب من الرحلة: أيام التدريب (بنود workshop المطلوبة) مكتملة كلها. بلا أيام مطلوبة فالتدريب لا يشترط شيئًا */
export function trainingFacts(journey) {
  // due: بنود الأيام بعد قاعدة العد (countedItems)، فالاختيارية خارجها
  const due = countedItems((Array.isArray(journey) ? journey : []).flatMap((s) => (s?.items || [])).filter((r) => r && r.kind === 'workshop'));
  if (!due.length) return { completed: true, count: 0, total: 0, none: true };
  const done = due.filter((r) => r.status === 'done').length;
  const count = due.reduce((a, r) => a + (Number(r.activity?.count) || (r.status === 'done' ? 1 : 0)), 0);
  const total = due.reduce((a, r) => a + (Number(r.activity?.total) || 1), 0);
  return { completed: done === due.length, count: Math.min(count, total), total };
}

/**
 * نتيجة الاجتياز: التعريف الواحد. لا يكتب شيئًا.
 * facts: { formula, training: { completed, count?, total? }, document: { enabled, status, score, threshold, floor?, min_level?, floor_titles? }, final: صف التقييم أو { decision, status }, days }
 * document.floor: حد المعيار نافذ (passFloorOf)، وmin_level وfloor_titles من capstones.scores بالقرار الرسمي (capstone.js rubricMinLevel).
 * الحد في أساس «الوثيقة» وحده: الصيغة 1 وfinal_alt مستثناتان لأن الوثيقة فيهما ليست أساس الاجتياز. وmin_level = null لا يُحكم فيه بالحد
 * @returns {{ passed: boolean, formula: number, basis: 'final'|'document'|'final_alt', reasons: string[], floor?: boolean, document: { score: number|null, threshold: number, ok: boolean, floor_hit?: boolean }|null }}
 */
export function passOutcome(facts = {}) {
  const formula = facts.formula === PASS_FORMULA.combined ? PASS_FORMULA.combined : PASS_FORMULA.legacy;
  const fin = facts.final || null;
  const finOk = fin ? (fin.status ? finalPasses(fin) : passingDecision(fin.decision)) : false;
  if (formula === PASS_FORMULA.legacy) {
    return { passed: finOk, formula, basis: 'final', reasons: [finOk ? 'اعتُمد التقييم الختامي بقرار اجتياز' : 'لم يُعتمد تقييم ختامي بقرار اجتياز'], document: null };
  }
  const doc = facts.document || {};
  const basis = passBasis({ formula, docEnabled: doc.enabled !== false, days: facts.days ?? null });
  const reasons = [];
  const tr = facts.training || { completed: false };
  if (tr.completed) reasons.push(tr.none ? 'لا أيام تدريب مطلوبة' : 'أتم أيام التدريب');
  else reasons.push(tr.total ? `لم يتم أيام التدريب (${tr.count || 0} من ${tr.total})` : 'لم يتم أيام التدريب');
  const threshold = Number.isFinite(num(doc.threshold)) ? Math.max(0, Math.min(100, Math.round(num(doc.threshold)))) : DOC_THRESHOLD_DEFAULT;
  const scored = ['accepted', 'approved'].includes(String(doc.status || '')) && doc.score != null && Number.isFinite(Number(doc.score));
  const floor = basis === 'document' && doc.floor === true;
  const dp = docPasses({ score: scored ? doc.score : null, threshold, floor, min_level: doc.min_level });
  const score = dp.score, floorHit = dp.floor_hit, docOk = dp.ok;
  let second;
  if (basis === 'document') {
    second = docOk;
    reasons.push(score == null ? 'لم تُسجَّل درجة الوثيقة بعد' : `${docScoreLineAr(score)} ${score >= threshold ? 'تبلغ' : 'دون'} عتبة ${threshold}`);
    if (floorHit) reasons.push(PASS_FLOOR_AR(Array.isArray(doc.floor_titles) ? doc.floor_titles : []));
  } else {
    second = finOk;
    reasons.push(`${basis === 'final_alt' ? 'الدفعة أقصر من ثلاثة أسابيع أو بلا وثيقة، فيحل التقييم الختامي محلها: ' : ''}${finOk ? 'اعتُمد التقييم الختامي بقرار اجتياز' : 'لم يُعتمد تقييم ختامي بقرار اجتياز'}`);
  }
  return { passed: !!tr.completed && second, formula, basis, reasons, floor, document: basis === 'document' ? { score, threshold, ok: docOk, floor_hit: floorHit } : null };
}

/** أوزان المنصة بلا الوثيقة: إعادة تطبيع نسبية للباقي إلى 100 بالبواقي الكبرى، فلا يتغير ترتيب المكوّنات */
export function docFreeWeights(weights) {
  const rest = Object.entries(weights || {}).filter(([k]) => k !== 'project').map(([k, v]) => [k, Math.max(0, Number(v) || 0)]);
  const sum = rest.reduce((a, [, v]) => a + v, 0);
  /** @type {Record<string, number>} */ const out = { ...Object.fromEntries(rest.map(([k]) => [k, 0])), project: 0 };
  if (!sum) return out;
  const raw = rest.map(([k, v]) => ({ k, x: (v / sum) * 100 }));
  for (const r of raw) out[r.k] = Math.floor(r.x);
  let left = 100 - raw.reduce((a, r) => a + Math.floor(r.x), 0);
  for (const r of [...raw].sort((a, b) => (b.x - Math.floor(b.x)) - (a.x - Math.floor(a.x)))) { if (left <= 0) break; out[r.k] += 1; left -= 1; }
  return out;
}

/** معاينة فرق الأوزان: حصة كل مكوّن بالمئة قبل إخراج الوثيقة وبعده */
export function weightsPreview(weights) {
  const total = Object.values(weights || {}).reduce((a, v) => a + (Number(v) || 0), 0) || 1;
  const after = docFreeWeights(weights);
  return Object.keys(weights || {}).map((k) => {
    const before = Math.round(((Number(weights[k]) || 0) / total) * 100);
    return { key: k, before, after: after[k] ?? 0, diff: (after[k] ?? 0) - before };
  });
}

/** إعداد التقييم الختامي للصيغة: في المركّبة تخرج الوثيقة من الأوزان والإلزام والتصفير. cfg ناتج finalConfig */
export function configForFormula(cfg, formula) {
  if (formula !== PASS_FORMULA.combined) return cfg;
  return {
    ...cfg, weights: docFreeWeights(cfg.weights),
    required_components: (cfg.required_components || []).filter((k) => k !== 'project'),
    zero_after_end: (cfg.zero_after_end || []).filter((k) => k !== 'project'),
    project_floor: 0,
  };
}

// ── إعادة التقديم والتظلم (مرة واحدة لكل منهما) ──
export const RESUBMIT_DAYS_DEFAULT = 14;
export const APPEAL_DAYS_DEFAULT = 7;
export const APPEAL_REASON_MIN = 20;
const plusDays = (iso, n) => { const t = Date.parse(String(iso || '')); return Number.isFinite(t) ? new Date(t + n * 864e5).toISOString().slice(0, 10) : null; };

/**
 * حال إعادة التقديم والتظلم لوثيقة مقيَّمة. review: doc_options.review المخزن. cap: صف capstones. cfg: إعداد الوثيقة (resubmit_days, appeal_days, doc_threshold)
 * @returns {{ below: boolean, resubmit: { allowed: boolean, until: string|null, used: boolean }, appeal: { allowed: boolean, until: string|null, status: string|null } }}
 */
// الحقوق للصيغة المركّبة وحدها (formula 2): الدفعة على الصيغة القائمة لا يُفتح لها حق لم يكن، فتُحمى الدفعات الجارية.
// وإعادة التقديم لوثيقة مقبولة لم تُعتمد ولم يُجمَّد تقييمها الختامي (finalFrozen)، والتظلم كذلك لا يُفتح بعد التجميد
/** @param {number} [formula] @param {boolean} [finalFrozen] */
export function reviewRights(cap, review, cfg, today = new Date().toISOString().slice(0, 10), formula = 1, finalFrozen = false) {
  if (formula !== PASS_FORMULA.combined) {
    const r0 = review && typeof review === 'object' ? review : {};
    return { below: false, resubmit: { allowed: false, until: null, used: !!r0.resubmission?.used }, appeal: { allowed: false, until: null, status: r0.appeal?.status || null } };
  }
  const r = review && typeof review === 'object' ? review : {};
  const scored = ['accepted', 'approved'].includes(String(cap?.status || '')) && cap?.score != null;
  const threshold = Number.isFinite(num(cfg?.doc_threshold)) ? num(cfg.doc_threshold) : DOC_THRESHOLD_DEFAULT;
  // «دون العتبة» = الوثيقة لم تجتز بتعريف passOutcome نفسه (docPasses): الدرجة المقرّبة (T-34)، وحد المعيار (P-04) حين يكون نافذًا
  // في إعداد الدفعة (cfg.pass_floor وcfg.floor_rubric من programs.ts capstoneSettingsFrom). فالراسب بالحد وحده يحق له إعادة التقديم
  const floorOn = cfg?.pass_floor === true;
  const below = scored && !docPasses({ score: cap.score, threshold, floor: floorOn, min_level: floorOn ? minLevelOf(cap?.scores, cfg?.floor_rubric).min_level : null }).ok;
  const resubUntil = scored && cap?.reviewed_at ? plusDays(cap.reviewed_at, Number(cfg?.resubmit_days ?? RESUBMIT_DAYS_DEFAULT)) : null;
  const appealUntil = scored && cap?.reviewed_at ? plusDays(cap.reviewed_at, Number(cfg?.appeal_days ?? APPEAL_DAYS_DEFAULT)) : null;
  const usedResub = !!r.resubmission?.used;
  const appeal = r.appeal || null;
  return {
    below,
    resubmit: { allowed: below && cap?.status === 'accepted' && !finalFrozen && !usedResub && !!resubUntil && today <= resubUntil && !(appeal && appeal.status === 'open'), until: resubUntil, used: usedResub },
    appeal: { allowed: scored && !finalFrozen && !appeal && !!appealUntil && today <= appealUntil, until: appealUntil, status: appeal?.status || null },
  };
}

// قرار المالك 2026-12-02 (الخيار الأول): الاعتماد للمستشار أو الخبير وحده، فيُعتمد القبول فورًا إلا الوثيقة المقيَّمة دون العتبة
// في الصيغة المركّبة ونافذة إعادة التقديم مفتوحة لها (أو تظلمها مفتوح): تبقى «مقيَّمة» (accepted) حتى تنقضي النافذة أو يُستعمل الحق، ثم تُعتمد بدرجتها
// وقرار المالك 2026-12-03: المقيَّمة التي لم تنقضِ نافذة تظلمها (التظلم متاح ولم يُقدَّم) لا تُعتمد حتى تنقضي أو يُحسم التظلم،
// فتُجمَّد اللقطة والنقاط بالنتيجة النهائية. سبب الإبقاء من هنا وحده: appeal_open ثم resubmit ثم appeal_window
// والرأي الثاني عند الاستثناء (الوثيقة الحية، المرحلة الرابعة): المقبولة التي أبقاها محفز (doc_options.review.second معلق) لا تُعتمد
// حتى تقرر الإدارة، أيًّا كانت الصيغة، لأن إبقاءها قرار البرنامج (second_opinion) لا حق للمشارك. يُقدَّم على غيره
/** @param {number} [formula] @param {boolean} [finalFrozen] @returns {'second_opinion'|'appeal_open'|'resubmit'|'appeal_window'|null} */
export function holdReason(cap, review, cfg, today = new Date().toISOString().slice(0, 10), formula = 1, finalFrozen = false) {
  if (finalFrozen || cap?.status !== 'accepted') return null;
  const r = review && typeof review === 'object' ? review : {};
  if (r.second?.status === 'pending') return 'second_opinion';
  if (formula !== PASS_FORMULA.combined) return null;
  if (r.appeal?.status === 'open') return 'appeal_open';
  const rights = reviewRights(cap, r, cfg, today, formula, finalFrozen);
  if (rights.below && !rights.resubmit.used && !!rights.resubmit.until && today <= rights.resubmit.until) return 'resubmit';
  if (rights.appeal.allowed) return 'appeal_window';
  return null;
}
/** @param {number} [formula] @param {boolean} [finalFrozen] */
export function holdBeforeApproval(cap, review, cfg, today = new Date().toISOString().slice(0, 10), formula = 1, finalFrozen = false) {
  return holdReason(cap, review, cfg, today, formula, finalFrozen) !== null;
}

// ── «طريقك إلى الشهادة» (تصور توحيد التقدم، المرحلة 3) ──
// إسقاط مباشر لما سبق (passOutcome وreviewRights وtrainingFacts والأوزان بعد configForFormula): لا حساب جديد ولا توقع ولا مجموع.
// المكوّن غير المحتسب يُكتب «لم يُحتسب بعد». يُبنى على الخادم وحده.
/**
 * facts: { formula, days, training (trainingFacts), document: { enabled, status, score, threshold },
 *   final: صف final_evaluations أو null, components: [{ key, label, weight, value }] (الصيغة 1: الأوزان بعد configForFormula وقيم محتسبة فقط),
 *   pass_cut: حد الاجتياز في الصيغة 1, cap, review, docCfg, today, finalFrozen }
 * @returns {{ title: string, formula: number, basis: string, note: string|null, items: { key: string, label: string, done: boolean|null, note?: string|null }[], done: number, total: number, complete: boolean, passed: boolean|null }}
 */
export function passChecklist(facts = {}) {
  const formula = facts.formula === PASS_FORMULA.combined ? PASS_FORMULA.combined : PASS_FORMULA.legacy;
  const fin = facts.final || null;
  const approved = fin?.status === 'approved';
  const out = passOutcome({ formula, training: facts.training, document: facts.document, days: facts.days ?? null, final: fin });
  const items = [];
  let note = null;
  if (formula === PASS_FORMULA.legacy) {
    for (const c of Array.isArray(facts.components) ? facts.components : []) {
      if (!(Number(c?.weight) > 0)) continue;
      const v = c.value == null || !Number.isFinite(Number(c.value)) ? null : Math.round(Number(c.value));
      items.push({ key: `c_${c.key}`, label: `${c.label} ${v == null ? 'لم يُحتسب بعد' : v} (وزنه ${fmtPct(c.weight)})`, done: null, value: v });
    }
    const cut = Number.isFinite(num(facts.pass_cut)) ? Math.round(num(facts.pass_cut)) : null;
    if (cut != null) note = `يلزم ${cut} للاجتياز`;
  } else {
    const tr = facts.training || {};
    if (!tr.none) items.push({ key: 'training', label: `أتممت التدريب المطلوب (${tr.count || 0} من ${tr.total || 0})`, done: !!tr.completed });
    if (out.basis === 'document') {
      const d = out.document || { score: null, threshold: DOC_THRESHOLD_DEFAULT, ok: false };
      const st = String(facts.document?.status || facts.cap?.status || '');
      let dn = d.score == null ? 'لم تُقيَّم بعد' : `${d.score} من 100`;
      if (st === 'returned') dn = DOC_RETURNED_AR;
      const rights = reviewRights(facts.cap || null, facts.review, { ...(facts.docCfg || {}), doc_threshold: d.threshold }, facts.today || new Date().toISOString().slice(0, 10), formula, !!facts.finalFrozen);
      const extra = [];
      // (ب) القاعدة تُعرف قبل التقديم، وسبب الرسوب بها بعنوان المعيار
      if (out.document?.floor_hit) extra.push(PASS_FLOOR_AR(Array.isArray(facts.document?.floor_titles) ? facts.document.floor_titles : []));
      else if (out.floor) extra.push(PASS_FLOOR_RULE_AR);
      if (rights.resubmit.allowed) extra.push(`يحق لك ${TERMS.resubmit} مرة واحدة حتى ${rights.resubmit.until}`);
      if (rights.appeal.allowed) extra.push(`يحق لك الاعتراض حتى ${rights.appeal.until}`);
      items.push({ key: 'document', label: `${PROGRESS_TERMS_AR.score} ${d.threshold} فأكثر`, done: d.ok, note: [dn, ...extra].join('. ') });
    } else {
      items.push({ key: 'final', label: 'النتيجة الختامية', done: approved ? finalPasses(fin) : false, note: approved ? null : 'لم تُعتمد بعد' });
    }
  }
  items.push({ key: 'approval', label: 'اعتماد النتيجة', done: approved });
  const gates = items.filter((x) => x.done !== null);
  const done = gates.filter((x) => x.done).length;
  const before = gates.filter((x) => x.key !== 'approval');
  const ready = !approved && before.length > 0 && before.every((x) => x.done);
  // المعتمد هو الحكم: قرار الخبير المعتمد (بتعديله إن وُجد) يحسم، فلا تناقضه القائمة
  const passed = approved ? (formula === PASS_FORMULA.legacy ? out.passed : finalPasses(fin)) : null;
  if (ready) note = 'اكتملت المتطلبات، بانتظار اعتماد النتيجة';
  // optional-exempt: items بنود القائمة لا بنود الرحلة؛ عدّ التدريب من trainingFacts (countedItems)
  return { title: PROGRESS_TERMS_AR.pass, formula, basis: out.basis, note, items, done, total: gates.length, complete: approved, passed };
}

/**
 * «شروط الشهادة X من Y» للتصدير ولوحة المنسق وملف المشارك (توحيد التقدم، المرحلة 5): من passChecklist نفسها بلا حساب جديد.
 * صيغة 1 بلا بنود معدودة تعيد null (لا مجموع ولا توقع)
 */
export function passTallyAr(list) {
  // الصيغة 1: النتيجة الموزونة كلها معلّقة حتى الاعتماد، فبند «اعتماد النتيجة» وحده ليس شرطًا متبقيًا يُعدّ
  if (!list || list.formula === PASS_FORMULA.legacy || !(Number(list.total) > 0)) return null;
  return `${list.done} من ${list.total}`;
}
