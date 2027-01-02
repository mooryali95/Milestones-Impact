// ════════════════════════════════════════════════════════════════
// التقييم الختامي: درجة آلية من مصادرها، قابلة لتعديل الخبير بتعليل، وقرار يُعتمد
// ════════════════════════════════════════════════════════════════
// يُبنى على مرحلة الدعم والتمكين وما قبلها: التقييم المستمر، والمعالم، والمشروع، والقياس النهائي.
// لا رقم يُنسخ: كل مكوّن يُحسب من مصدره عند العرض، ويحمل سببه بجملة ومصدره.
// الإعداد لكل برنامج (programs.final_eval) يضبطه الأدمن: الأوزان، وحدود القرار، وطريقة الاعتماد،
// وطريقة القياس النهائي، وقواعد التغطية، واللجنة؛ وله إصدار يرتفع مع كل حفظ ويُحفظ في لقطة كل تقييم.
// المكوّن الغائب قبل انتهاء الدفعة لا يُحسب صفرًا: تُعاد الأوزان على الموجود وتُعلن التغطية؛
// وبعد انتهائها يُحسب المشروع والقياس الغائبان صفرًا بإعلان (الملحق 5 §4.2).

import { configForFormula, docScoreLineAr, PASS_FORMULA, passingDecision, passOutcome, PASSING } from './pass.js';
import { daysGenAr } from './labels.js';

export const FINAL_COMPONENT_AR = {
  continuous: 'التقييم المستمر طوال التأهيل',
  milestones: 'إنجاز المعالم في مواعيدها',
  project: 'المشروع (وثيقة المبادرة بمعيارها)',
  post: 'القياس النهائي',
};
export const FINAL_DECISION_AR = { pass: 'اجتاز', pass_notes: 'اجتاز بملاحظات', extend: 'يُمدَّد', fail: 'لم يجتز' };
export const FINAL_APPROVAL_AR = {
  expert: 'خبير واحد يعتمد',
  // «فريق اعتماد التقييم النهائي» (قرار المالك 2026-11-15): قائمة بريد لحسابات الإدارة، تمييزًا لها عن لجنتي المحتوى والقياس (experts.committees)
  committee_majority: 'فريق اعتماد بالأغلبية',
  committee_unanimous: 'فريق اعتماد بالإجماع',
};
export const FINAL_STATUS_AR = { draft: 'مسودة', pending: 'بانتظار الاعتماد', approved: 'معتمد', returned: 'أُعيد للمراجعة' };
// طريقة تحويل القياس البعدي إلى درجة (قرار المالك 4.1)
export const FINAL_MEASURE_AR = {
  gain: 'مكسب موثوق: اتجاه التغير الموثوق (RCI) على المؤشر الكلي، ومن بلغ محك الإتقان قبل البرنامج وبقي عليه يُحسب صاعدًا',
  mastery: 'إتقان محكّي: الاختبار الموضوعي بعد البرنامج (معرفة ومواقف بلا تقدير ذاتي) مقابل محك الإتقان',
  level: 'متوسط المؤشر البعدي (مستوى لا تعلّمًا؛ يكافئ نقطة البداية)',
};
// القرارات التي تلزمها ملاحظات تصل المشارك
export const NOTES_REQUIRED = ['pass_notes', 'extend', 'fail'];
// قرارا الاجتياز: يصدران الشهادة (certificates.ts) وينقلان المشارك إلى «أنهى البرنامج». المصدر الواحد للقائمة وتعريف
// الاجتياز كله في pass.js (المرحلة هـ)، ومنها يُعاد التصدير
export { PASSING };
// L6 (المرحلة 4): شرط التفعيل نصًا ظاهرًا تحت التقييم الختامي في ملف الخبير ولوحة الإدارة، من مصدر واحد
export const finalFlowAr = () => `يرفعه المستشار حين تكتمل الأدلة (المكونات وتغطية الأوزان)، ويعتمده من تحددهم قواعد الاعتماد. وعند اعتماده بقرار «${PASSING.map((k) => FINAL_DECISION_AR[k]).join('» أو «')}» تُصدر الشهادة تلقائيًا، ولا تُصدر لغيرهما ولا للحساب التجريبي.`;

// حالة المشارك بعد اعتماد تقييمه الختامي: الاجتياز يجعله «أنهى البرنامج»، وغيره لا يغيّرها.
// الموقوف والمنسحب لا تُغيَّر حالتهما بقرار، فقرار إيقافه أو انسحابه يُراجَع بنفسه. null: لا تغيير
// قرار الاجتياز من pass.js (passingDecision). في الصيغة المركّبة يُقترح القرار من passOutcome، والمعتمد يبقى صاحب القرار
export function statusAfterFinal(current, decision) {
  if (!passingDecision(decision) || ['withdrawn', 'suspended', 'completed'].includes(current)) return null;
  return 'completed';
}
// إعادة فتح تقييم معتمد: من صار «أنهى البرنامج» به يعود «في البرنامج» حتى يُعتمد من جديد. null: لا تغيير
export const statusAfterReopen = (current) => (current === 'completed' ? 'enrolled' : null);

export const FINAL_DEFAULTS = {
  weights: { continuous: 30, milestones: 20, project: 30, post: 20 },
  thresholds: { pass: 70, pass_notes: 60, extend: 45 },
  approval: 'expert',
  committee_size: 3,
  // أعضاء «فريق اعتماد التقييم النهائي» بالبريد؛ فارغ = أي حساب إدارة له صلاحية الكتابة. لا صلة له بلجان الخبراء
  committee: [],
  // حد الأدلة الموحد (C2 في مقترح إصلاح لوحة الخبير، قرار المالك 2026-11-29): أقل تغطية (مجموع أوزان المكوّنات الحاضرة)
  // يُقترح بها أي قرار نهائي ويُرفع، اجتيازًا كان أو رسوبًا. لا يُضبط دون EVIDENCE_MIN_COVERAGE
  min_coverage: 80,
  // «لم يجتز» يحتاج دليلًا حاضرًا من المشروع أو القياس النهائي (لا صفرًا معلنًا)، وتغطيته لا تقل عن min_coverage
  fail_min_coverage: 80,
  // المكوّنات الإلزامية قبل أي اقتراح أو رفع (C2): حاضرة بقيمة، ولو صفرًا معلنًا بعد انتهاء الدفعة
  required_components: ['project', 'post'],
  // خصم التأخير في مكوّن المعالم بالمئة من معلم عن كل معلم متأخر (C1). صفر = مجمّد (قرار المالك 2026-11-29 للدفعة الحالية)
  late_penalty: 50,
  // بعد انتهاء الدفعة: المكوّنات الغائبة بسبب المشارك تُحسب صفرًا بإعلان
  zero_after_end: ['project', 'post'],
  // مهلة إعادة إرسال وثيقة المبادرة المعادة للتعديل بعد نهاية الدفعة بالأيام (قرار المالك 2026-11-29). المرسلة بلا تقييم
  // معلّقة بلا مهلة، وما لم يُرسل أصلًا صفر بعد النهاية. هذا الثابت مصدرها الوحيد
  capstone_grace_days: 14,
  // فرق الدرجة النهائية عن الآلية (بتعديل المكوّنات أو الدرجة) يتجاوز هذا يحتاج توقيعين ولو كان الاعتماد بخبير واحد
  large_adjust: 15,
  // درجة على هذه المسافة أو أقل من أي حد قرار تُعلَّم «قريبة من الحد» للخبير (معلومة، لا تغيّر المقترح). صفر يعطّلها.
  // 3 قيمة أولية دون خطأ القياس المتوقع، وتُضبط على الخطأ المحسوب بعد الدفعة الأولى (خارطة آفاق القياس، البند 1)
  near_cut: 3,
  // أرضية مكوّن المشروع: دونها لا يُقترح «اجتاز» كاملًا بل «اجتاز بملاحظات»، فلا يعوّض الالتزامُ بالمواعيد وثيقةً ضعيفة.
  // صفر = معطّلة (الافتراضي)، وتفعيلها قرار لجنة القياس في جلسة ضبط الحدود
  project_floor: 0,
  // القياس النهائي: الطريقة ودرجات اتجاه المكسب ومحك الإتقان على الاختبار الموضوعي (K+S).
  // D06: في الدفعة الأولى الإتقان المحكّي بمحك مؤقت 70، والمكسب الفردي لا يدخل الدرجة بل يُعرض وصفًا
  measure: { mode: 'mastery', gain_scores: { up: 100, flat: 60, down: 20 }, mastery_cut: 70 },
  // أوزان مصادر التقييم المستمر داخل مكوّنه (نسبية؛ صفر يستبعد المصدر). متساوية افتراضًا
  // D17: كاتون خارج الدرجة في الدفعة الأولى بوزن صفر صريح، لا اعتمادًا على KATON_ENABLED
  sources: { quizzes: 1, models: 1, milestones: 1, lab: 1, katon: 0, peer: 1 },
  // التقييم المستمر: لا يدخل المصدر المؤشر قبل هذا العدد من الأحداث (والاختبارات قبل هذا العدد من الأسئلة)
  min_events: 3,
  min_quiz_items: 10,
  // إصدار المعادلة: يرتفع مع كل حفظ للإعداد (cleanFinalConfig)، ويُحفظ في لقطة كل تقييم مرفوع
  version: 1,
  effective_from: null,
};

// أدنى حد أدلة يقبله الإعداد (C2): لا قرار نهائي على أقل من 80٪ من الأوزان
export const EVIDENCE_MIN_COVERAGE = 80;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const intIn = (v, d, a, b) => (Number.isFinite(num(v)) ? clamp(Math.round(num(v)), a, b) : d);
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const listTokens = (v) => (Array.isArray(v) ? v : String(v || '').split(/[\s,،;]+/)).map((e) => String(e ?? '').trim()).filter(Boolean);
const emailList = (v) => [...new Set(listTokens(v).map((e) => e.toLowerCase()).filter((e) => EMAIL_RE.test(e)))].slice(0, 20);

// حصة مكوّن المشروع (وثيقة المبادرة) من مجموع الأوزان بالمئة: سطر «وزن وثيقتك في نتيجتك» يُقرأ من هنا وحده
/** @param {{ weights: Record<string, number> }} cfg ناتج finalConfig */
export function projectShare(cfg) {
  const total = Object.values(cfg.weights).reduce((a, b) => a + b, 0);
  return total ? Math.round(((cfg.weights.project || 0) / total) * 100) : 0;
}

// إعداد البرنامج كما يُقرأ: الافتراضي لكل ما لم يُضبط
export function finalConfig(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const weights = { ...FINAL_DEFAULTS.weights };
  for (const k of Object.keys(weights)) weights[k] = intIn(r.weights?.[k], weights[k], 0, 100);
  const thresholds = { ...FINAL_DEFAULTS.thresholds };
  for (const k of Object.keys(thresholds)) thresholds[k] = intIn(r.thresholds?.[k], thresholds[k], 0, 100);
  const m = r.measure && typeof r.measure === 'object' ? r.measure : {};
  const gain = { ...FINAL_DEFAULTS.measure.gain_scores };
  for (const k of Object.keys(gain)) gain[k] = intIn(m.gain_scores?.[k], gain[k], 0, 100);
  return {
    weights, thresholds,
    approval: Object.hasOwn(FINAL_APPROVAL_AR, r.approval) ? r.approval : FINAL_DEFAULTS.approval,
    committee_size: clamp(Math.round(num(r.committee_size) || FINAL_DEFAULTS.committee_size), 2, 9),
    committee: emailList(r.committee),
    min_coverage: intIn(r.min_coverage, FINAL_DEFAULTS.min_coverage, EVIDENCE_MIN_COVERAGE, 100),
    fail_min_coverage: Math.max(intIn(r.fail_min_coverage, FINAL_DEFAULTS.fail_min_coverage, 0, 100), intIn(r.min_coverage, FINAL_DEFAULTS.min_coverage, EVIDENCE_MIN_COVERAGE, 100)),
    // C2: المشروع والقياس البعدي إلزاميان دائمًا، والإعداد يضيف ولا ينقص
    required_components: [...new Set([...FINAL_DEFAULTS.required_components, ...(Array.isArray(r.required_components) ? r.required_components.filter((k) => Object.hasOwn(FINAL_COMPONENT_AR, k)) : [])])],
    late_penalty: intIn(r.late_penalty, FINAL_DEFAULTS.late_penalty, 0, 100),
    zero_after_end: Array.isArray(r.zero_after_end) ? r.zero_after_end.filter((k) => Object.hasOwn(FINAL_COMPONENT_AR, k)) : [...FINAL_DEFAULTS.zero_after_end],
    capstone_grace_days: intIn(r.capstone_grace_days, FINAL_DEFAULTS.capstone_grace_days, 0, 180),
    large_adjust: intIn(r.large_adjust, FINAL_DEFAULTS.large_adjust, 1, 100),
    near_cut: intIn(r.near_cut, FINAL_DEFAULTS.near_cut, 0, 20),
    project_floor: intIn(r.project_floor, FINAL_DEFAULTS.project_floor, 0, 100),
    measure: { mode: Object.hasOwn(FINAL_MEASURE_AR, m.mode) ? m.mode : FINAL_DEFAULTS.measure.mode, gain_scores: gain, mastery_cut: intIn(m.mastery_cut, FINAL_DEFAULTS.measure.mastery_cut, 1, 100) },
    sources: Object.fromEntries(Object.entries(FINAL_DEFAULTS.sources).map(([k, d]) => [k, intIn(r.sources?.[k], d, 0, 10)])),
    min_events: intIn(r.min_events, FINAL_DEFAULTS.min_events, 1, 20),
    min_quiz_items: intIn(r.min_quiz_items, FINAL_DEFAULTS.min_quiz_items, 1, 100),
    version: Number.isInteger(num(r.version)) && num(r.version) >= 1 ? num(r.version) : FINAL_DEFAULTS.version,
    effective_from: typeof r.effective_from === 'string' ? r.effective_from : null,
  };
}

// الإعداد كما يُحفظ: الحدود مرتبة تنازليًا، ومجموع الأوزان موجب، والإصدار يرتفع فوق السابق
export function cleanFinalConfig(raw, previous = null, now = new Date().toISOString()) {
  const c = finalConfig(raw);
  if (!Object.values(c.weights).some((w) => w > 0)) throw new Error('أعطِ وزنًا لمكوّن واحد على الأقل');
  if (!Object.values(c.sources).some((w) => w > 0)) throw new Error('أعطِ وزنًا لمصدر واحد على الأقل في التقييم المستمر');
  const t = c.thresholds;
  if (!(t.pass > t.pass_notes && t.pass_notes > t.extend)) throw new Error('حدود القرار تنازلية: الاجتياز > الاجتياز بملاحظات > التمديد');
  // أعضاء اللجنة بالبريد وحده: كان ما ليس بريدًا يسقط بصمت، فإن سقط الكل فرغت اللجنة وصار الاعتماد لأي حساب إدارة
  // (التدقيق 2026-11-11). فيُرفض الحفظ ويُسمّى ما ليس بريدًا
  const notEmail = listTokens(raw?.committee).filter((e) => !EMAIL_RE.test(e));
  if (notEmail.length) throw new Error(`أعضاء فريق الاعتماد يُكتبون بالبريد. ليست بريدًا: ${notEmail.slice(0, 5).join('، ')}`);
  if (c.approval !== 'expert' && c.committee.length && c.committee.length < c.committee_size) throw new Error(`أعضاء فريق الاعتماد المسمّون (${c.committee.length}) أقل من حجمه (${c.committee_size})`);
  // من عدّل التقييم لا يعتمده (voteBlock)، والتعديل الكبير يحتاج توقيعين. فاللجنة المسمّاة يلزمها بعد استبعاد المعدِّل
  // ما يكفي الاعتماد، وإلا صار مستحيلًا بلا مخرج (تدقيق الرحلة 2026-11-14). اللجنة غير المسمّاة يعتمد فيها أي حساب إدارة
  if (c.committee.length) {
    const need = votesNeeded(c);
    if (c.committee.length - 1 < need) {
      throw new Error(`أعضاء اللجنة المسمّون (${c.committee.length}) لا يكفون: من يعدّل التقييم لا يعتمده، والاعتماد يحتاج ${need} ${need === 1 ? 'صوتًا' : 'أصوات'}. سمِّ ${need + 1} على الأقل، أو اترك الأسماء ليعتمد أي خبير في الإدارة`);
    }
  }
  const g = c.measure.gain_scores;
  if (!(g.up >= g.flat && g.flat >= g.down)) throw new Error('درجات المكسب تنازلية: صاعد ≥ مستقر ≥ هابط');
  const prev = Number.isInteger(num(previous?.version)) ? num(previous.version) : 0;
  return { ...c, version: prev + 1, effective_from: now };
}

export function decisionFor(score, thresholds) {
  if (score == null) return null;
  if (score >= thresholds.pass) return 'pass';
  if (score >= thresholds.pass_notes) return 'pass_notes';
  if (score >= thresholds.extend) return 'extend';
  return 'fail';
}

// مكوّن القياس النهائي من القياس البعدي بطريقة البرنامج (قرار 4.1).
// post: { pct (متوسط المركّب البعدي), test_pre, test_post (الاختبار الموضوعي K+S قبل وبعد), direction (اتجاه RCI الكلي), submitted_at }
export function measureScore(post, measure = FINAL_DEFAULTS.measure) {
  const m = { ...FINAL_DEFAULTS.measure, ...(measure || {}) };
  if (!post) return { value: null, reason: 'لم يُكمل القياس النهائي بعد' };
  const cut = Number(m.mastery_cut);
  const mastery = () => (post.test_post == null ? { value: null, reason: 'القياس النهائي بلا اختبار موضوعي محتسب' }
    : { value: clamp(Math.round((Number(post.test_post) / cut) * 100), 0, 100), reason: `الاختبار الموضوعي بعد البرنامج ${Math.round(post.test_post)}٪ مقابل محك الإتقان ${cut}٪ (معرفة ومواقف بلا تقدير ذاتي)` });
  if (m.mode === 'mastery') return mastery();
  if (m.mode === 'level') return post.pct == null ? { value: null, reason: 'لم يُكمل القياس النهائي بعد' } : { value: Math.round(Number(post.pct)), reason: 'متوسط المؤشر المركّب في الأطر الثلاثة (مستوى لا تعلّمًا)' };
  // gain
  const g = m.gain_scores;
  const dirAr = { up: 'صاعد', flat: 'مستقر', down: 'هابط' };
  if (post.direction == null) {
    const f = mastery();
    return f.value == null ? f : { value: f.value, reason: `لا قياس مبدئي مقارن فلا يُقدَّر المكسب؛ احتُسب الإتقان المحكّي: ${f.reason}` };
  }
  // أثر السقف (D06): من بلغ المحك قبل البرنامج وبقي عليه بلا تغير موثوق يُحسب صاعدًا. أما التراجع الموثوق
  // فيبقى تراجعًا ولو بقي فوق المحك (كان يُحوَّل إلى 100)
  const ceiling = post.test_pre != null && post.test_post != null && Number(post.test_pre) >= cut && Number(post.test_post) >= cut;
  if (ceiling && post.direction === 'flat') return { value: g.up, reason: `بلغ محك الإتقان ${cut}٪ قبل البرنامج (${Math.round(post.test_pre)}٪) وبقي عليه (${Math.round(post.test_post)}٪)؛ أثر السقف فيُحسب صاعدًا` };
  return { value: g[post.direction] ?? null, reason: `تغير موثوق ${dirAr[post.direction] || post.direction} على المؤشر الكلي (RCI)` };
}

// مكوّن المشروع (قرار المالك، م2): درجة الوثيقة تدخل النتيجة عند قبول المستشار (accepted) أو الاعتماد (approved) وحدهما.
// المعادة (returned) وما قبل القرار معلّقة: لا درجة ولا صفر، والدرجة القديمة المحفوظة لا تُقرأ. وانتهاء الدفعة بحالة الوثيقة (capstoneEndState)
export const PROJECT_SCORED = Object.freeze(['accepted', 'approved']);
export function projectComponent(cap) {
  const base = { key: 'project', source: 'وثيقة المبادرة', status: cap?.status || null };
  if (!cap || !cap.status || cap.status === 'draft') return { ...base, value: null, reason: 'لم تُسلَّم المبادرة بعد' };
  if (PROJECT_SCORED.includes(cap.status)) {
    return cap.score != null ? { ...base, value: Math.round(Number(cap.score)), reason: 'درجة المستشار على معيار المبادرة' }
      : { ...base, value: null, reason: 'قُبلت المبادرة ولم تُسجَّل درجتها بعد' };
  }
  if (cap.status === 'returned') return { ...base, value: null, suspended: true, reason: 'أُعيدت المبادرة للتحسين، فدرجتها معلّقة حتى تُقبل' };
  return { ...base, value: null, suspended: true, reason: 'سُلّمت المبادرة ولم تُقيَّم بعد' };
}

// ── وثيقة المبادرة عند انتهاء الدفعة (قرار المالك 2026-11-29، يحل محل zero_after_end لمكوّن المشروع) ──
// التاريخ بصيغة YYYY-MM-DD (يوم UTC كما في final.ts). «انتهت» = اليوم بعد يوم النهاية، فيوم النهاية نفسه قبلها
const dayOf = (v) => (v ? String(v).slice(0, 10) : null);
export const todayUtc = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
export function dayPlus(day, n) {
  const t = Date.parse(`${dayOf(day)}T00:00:00Z`);
  return Number.isFinite(t) ? new Date(t + Math.round(Number(n) || 0) * 864e5).toISOString().slice(0, 10) : null;
}
// آخر يوم يُقبل فيه إعادة إرسال الوثيقة المعادة: نهاية الدفعة + المهلة من إعداد البرنامج
// التاريخ للعرض بالعربية (الصيغة نفسها في capstone.js dateAr)
export const dayAr = (day) => (dayOf(day) ? new Date(`${dayOf(day)}T00:00:00Z`).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }) : '');
export const capstoneGraceUntil = (ends, config = null) => (dayOf(ends) ? dayPlus(ends, finalConfig(config).capstone_grace_days) : null);
// الحالة: open (لم تنته الدفعة أو لا نهاية معروفة) · scored (مقبولة أو معتمدة) · review (مرسلة لم تُقيَّم: معلّقة بلا مهلة)
// · grace (معادة وداخل المهلة: معلّقة حتى until) · zero (لم تُرسل أصلًا، أو معادة انقضت مهلتها)
/** @param {string|null|undefined} status @param {{ ends?: string|null, today?: string|null, config?: any }} [o] */
export function capstoneEndState(status, { ends = null, today = null, config = null } = {}) {
  const end = dayOf(ends), day = dayOf(today) || todayUtc();
  if (!end || day <= end) return { state: 'open', until: null };
  if (PROJECT_SCORED.includes(status)) return { state: 'scored', until: null };
  if (!status || status === 'draft') return { state: 'zero', until: null };
  if (status === 'returned') {
    const until = capstoneGraceUntil(end, config);
    return { state: day > until ? 'zero' : 'grace', until };
  }
  return { state: 'review', until: null };
}

// المكوّنات من مصادرها، مع سبب كل رقم ومصدره
// src: { continuous: {index, components, trend}, milestones: summary, capstone: {score, status}, post: {pct, test_pre, test_post, direction, submitted_at} }
export function finalComponents(src = {}, config = null) {
  const cfg = finalConfig(config);
  const c = src.continuous, m = src.milestones, cap = src.capstone, post = src.post;
  const weakest = (c?.components || []).filter((x) => x.value != null && x.in_index !== false).sort((a, b) => a.value - b.value)[0];
  const used = (c?.components || []).filter((x) => x.value != null && x.in_index !== false).length;
  const lateAll = m ? (m.late || 0) + (m.done_late || 0) : 0;
  const penalty = cfg.late_penalty / 100;
  const penaltyAr = !lateAll ? '، بلا تأخر' : penalty > 0 ? `؛ يُخصم ${cfg.late_penalty === 50 ? 'نصف مَعلم' : `${cfg.late_penalty}٪ من مَعلم`} عن كل متأخر` : '؛ خصم التأخير مجمّد في إعداد البرنامج';
  const measured = measureScore(post, cfg.measure);
  return [
    {
      key: 'continuous', value: c?.index ?? null, source: 'التقييم المستمر',
      reason: c?.index == null ? 'لا مصادر بلغت حدها الأدنى من الأحداث بعد'
        : `متوسط ${used} مصادر${weakest ? `؛ أضعفها ${weakest.label} (${weakest.value}٪)` : ''}${c.trend ? `؛ الاتجاه ${({ up: 'صاعد', down: 'هابط', flat: 'مستقر' })[c.trend.dir]}` : ''}`,
    },
    {
      key: 'milestones', value: m?.total ? clamp(Math.round(((m.done - penalty * lateAll) / m.total) * 100), 0, 100) : null, source: 'المعالم',
      reason: !m?.total ? 'لا معالم في البرنامج'
        : `أنجز ${m.done} من ${m.total}${m.done_late ? `، منها ${m.done_late} بعد موعده (أقصاه ${daysGenAr(m.max_done_late)})` : ''}${m.late ? `، ومتأخر في ${m.late} لم يُنجز (أقصاه ${daysGenAr(m.max_late)})` : ''}${penaltyAr}`,
    },
    projectComponent(cap),
    // تعذر الحساب (D06): المقارنة فشلت، فلا يُستعاض باختبار خام غير معادل، ويُحجب اقتراح القرار
    post?.failed ? { key: 'post', value: null, failed: true, source: 'القياس النهائي', reason: 'تعذر حساب القياس النهائي (المقارنة بالمبدئي)، فلا يُقترح قرار حتى يُصلح' }
      : { key: 'post', value: measured.value, source: 'القياس النهائي', reason: measured.reason },
  ].map((x) => ({ ...x, label: FINAL_COMPONENT_AR[x.key] }));
}

// الحساب: آلي، ثم تعديل الخبير (لكل مكوّن أو للدرجة النهائية) بتعليل إلزامي
// adjust: { components: { [key]: { value, reason } }, score: { value, reason }, decision: { value, reason }, notes_to_participant }
// ctx: { ended } هل انتهت الدفعة؟ فيُحسب الغائب من zero_after_end صفرًا بإعلان
export function computeFinal(components, config, adjust = {}, ctx = {}) {
  // الصيغة المركّبة (المرحلة هـ، ctx.pass): الوثيقة خارج الأوزان والإلزام، وأوزان الباقي مُعاد تطبيعها نسبيًا (pass.js)
  const formula = ctx?.pass?.formula === PASS_FORMULA.combined ? PASS_FORMULA.combined : PASS_FORMULA.legacy;
  const cfg = configForFormula(finalConfig(config), formula);
  const ended = ctx?.ended === true;
  const total = Object.values(cfg.weights).reduce((a, b) => a + b, 0) || 1;
  const rows = components.map((x) => {
    const a = adjust?.components?.[x.key];
    const adjusted = a && Number.isFinite(num(a.value)) ? clamp(Math.round(num(a.value)), 0, 100) : null;
    // الصفر المعلن جزء من الآلي ولو عدّله الخبير، فيبقى الفرق ظاهرًا في الدرجة الآلية
    // المشروع بحالة وثيقته (يحل محل zero_after_end له): المرسلة بلا تقييم معلّقة أبدًا، والمعادة معلّقة حتى انقضاء المهلة، وغير المرسلة صفر
    const byDoc = x.key === 'project' && x.status !== undefined;
    let autoZero = x.value == null && ended && (byDoc || cfg.zero_after_end.includes(x.key)) && (cfg.weights[x.key] || 0) > 0;
    let pending = null, reason = autoZero ? `${x.reason}؛ انتهت الدفعة فيُحسب صفرًا` : x.reason;
    if (autoZero && byDoc) {
      // بلا يوم نهاية معروف: المرسلة معلّقة (لا صفر أبدًا)، وغيرها صفر كما قبل القاعدة، فلا تُعلَّق المعادة بلا حد
      const st = ctx?.ends ? capstoneEndState(x.status, { ends: ctx.ends, today: ctx.today, config: cfg })
        : { state: x.status && !['draft', 'returned'].includes(x.status) ? 'review' : 'zero', until: null };
      if (st.state === 'review' || st.state === 'grace') {
        autoZero = false;
        pending = { ...st, until_ar: st.until ? dayAr(st.until) : null };
        reason = st.state === 'review' ? 'سُلّمت المبادرة ولم يقيّمها المستشار بعد، فتبقى معلّقة حتى تُقيَّم ولا تُحسب صفرًا بانتهاء الدفعة'
          : `أُعيدت المبادرة للتحسين؛ مهلة إعادة إرسالها حتى ${dayAr(st.until)}، وبعدها تُحسب صفرًا`;
      } else if (x.status === 'returned') reason = st.until ? `أُعيدت المبادرة للتحسين وانقضت مهلة إعادة إرسالها (${dayAr(st.until)}) فيُحسب صفرًا` : 'أُعيدت المبادرة للتحسين ولم يُعد إرسالها بعد انتهاء الدفعة فيُحسب صفرًا';
    }
    const zeroed = adjusted == null && autoZero;
    const auto = autoZero ? 0 : x.value;
    return {
      ...x, weight: cfg.weights[x.key] || 0, auto, value: adjusted ?? auto, zeroed, pending: adjusted == null ? pending : null,
      reason,
      adjusted: adjusted != null, adjust_reason: adjusted != null ? a.reason : null,
    };
  });
  const present = rows.filter((x) => x.value != null && x.weight > 0);
  const wsum = present.reduce((a, x) => a + x.weight, 0);
  const weighted = (k) => {
    const p = rows.filter((x) => x[k] != null && x.weight > 0);
    return p.length ? Math.round(p.reduce((a, x) => a + x[k] * x.weight, 0) / p.reduce((a, x) => a + x.weight, 0)) : null;
  };
  // الآلية من المصادر وحدها قبل أي تعديل، والمعادلة بعد تعديل المكوّنات، والنهائية بعد تعديل الدرجة إن وُجد.
  // التدقيق 2026-11-11: كانت «الآلية» بعد تعديل المكوّنات، فلا يُرى رفعها كلها تعديلًا كبيرًا
  const auto_score = weighted('auto');
  const formula_score = weighted('value');
  const coverage = Math.round((wsum / total) * 100);
  const so = adjust?.score;
  const score = so && Number.isFinite(num(so.value)) ? clamp(Math.round(num(so.value)), 0, 100) : formula_score;
  const failed = rows.filter((x) => x.failed).map((x) => x.label);
  // وثيقة معلّقة بعد انتهاء الدفعة: لا قرار مقترح ولا رفع حتى تُقيَّم أو تنقضي مهلتها، فلا يُبنى قرار على رقم ناقص
  const pendingRow = rows.find((x) => x.pending);
  const project_pending = pendingRow ? { ...pendingRow.pending, reason: pendingRow.reason } : null;
  // الحد الأدنى (C2): الغائب يُحتسب صفرًا على مجموع الأوزان كلها، فيرى الخبير أسوأ ما قد تكون عليه الدرجة
  const floor_score = present.length ? Math.round(present.reduce((a, x) => a + x.value * x.weight, 0) / total) : null;
  // موانع القرار (C2): لا اقتراح ولا رفع قبل حضور المكوّنات الإلزامية وبلوغ حد الأدلة. المصدر الواحد للواجهة وfinal.ts
  const required_missing = cfg.required_components.filter((k) => !rows.some((x) => x.key === k && x.value != null)).map((k) => FINAL_COMPONENT_AR[k]);
  const blockers = [
    ...required_missing.map((l) => `لم يحضر مكوّن إلزامي: ${l}`),
    ...(coverage < cfg.min_coverage ? [`تغطية الأوزان ${coverage}٪ دون حد الأدلة ${cfg.min_coverage}٪`] : []),
    ...failed.map((l) => `تعذر حساب ${l}`),
  ];
  let suggested = !blockers.length && !project_pending ? decisionFor(score, cfg.thresholds) : null;
  // «لم يجتز» لا يُقترح إلا بتغطية عالية وبدليل حاضر فعلًا من المشروع أو القياس النهائي (لا صفر معلن)
  const evidence = rows.some((x) => ['project', 'post'].includes(x.key) && x.value != null && !x.zeroed && x.weight > 0);
  const fail_blocked = suggested === 'fail' && !(coverage >= cfg.fail_min_coverage && evidence);
  if (fail_blocked) suggested = 'extend';
  // الصفر المعلن بعد نهاية الدفعة يُكمل الحساب ولا يكون دليل اجتياز: مكوّن إلزامي مصفَّر لا يُقترح معه «اجتاز» (C2)
  const zero_required = rows.some((x) => cfg.required_components.includes(x.key) && x.zeroed);
  if (zero_required && (suggested === 'pass' || suggested === 'pass_notes')) suggested = 'extend';
  // أرضية المشروع (إن فُعّلت): مشروع حاضر دونها ينزل «اجتاز» إلى «اجتاز بملاحظات»
  const project = rows.find((x) => x.key === 'project');
  const floor_capped = suggested === 'pass' && cfg.project_floor > 0 && project?.value != null && project.weight > 0 && project.value < cfg.project_floor;
  if (floor_capped) suggested = 'pass_notes';
  // قرب الدرجة من أي حد قرار: فرق أصغر من هامش الخطأ لا يحمل قرارًا آليًا وحده
  const near = score == null || !(cfg.near_cut > 0) ? null
    : Object.entries(cfg.thresholds).map(([k, t]) => ({ key: k, cut: t, gap: Math.abs(score - t) })).filter((x) => x.gap <= cfg.near_cut).sort((a, b) => a.gap - b.gap)[0] || null;
  // الصيغة المركّبة: الاقتراح من تعريف الاجتياز الواحد (passOutcome). الأساس «الوثيقة»: إتمام التدريب ودرجة الوثيقة فوق
  // عتبتها؛ والأساس البديل: التدريب مع قرار الدرجة نفسه. ما لم يكتمل شرطه لا يُقترح اجتيازًا بل «يُمدَّد»
  let pass = null;
  if (formula === PASS_FORMULA.combined) {
    const p = ctx.pass;
    const docOut = passOutcome({ formula, training: p.training, document: p.document, days: p.days, final: { decision: suggested } });
    pass = { ...docOut, document_line: docScoreLineAr(docOut.document?.score ?? (p.document?.score ?? null)) };
    if (docOut.basis === 'document') {
      const docPending = docOut.document?.score == null && !ended;
      if (docPending) { blockers.push('لم تُسجَّل درجة الوثيقة بعد'); suggested = null; }
      else if (suggested !== null) suggested = docOut.passed ? (passingDecision(suggested) ? suggested : 'pass_notes') : 'extend';
    } else if (suggested && passingDecision(suggested) && !p.training?.completed) suggested = 'extend';
  }
  const dec = adjust?.decision?.value && Object.hasOwn(FINAL_DECISION_AR, adjust.decision.value) ? adjust.decision.value : suggested;
  const missing = rows.filter((x) => x.value == null && x.weight > 0).map((x) => x.label);
  const zeroed = rows.filter((x) => x.zeroed).map((x) => x.label);
  // تعديل يخالف ما تقترحه الأدلة يُعلَن ليُطلب له تعليل؛ وتعديل كبير يحتاج توقيعين: فرق النهائية عن الآلية
  // بتعديل المكوّنات أو الدرجة أو كليهما. وبلا درجة آلية أصلًا فالدرجة كلها من الخبير
  const departs = dec && suggested && dec !== suggested;
  const large_adjust = score != null && (auto_score == null || Math.abs(score - auto_score) > cfg.large_adjust);
  return {
    components: rows.map((x) => ({ ...x, share: x.value != null && x.weight > 0 && wsum ? Math.round((x.weight / wsum) * 100) : 0 })),
    auto_score, formula_score, score, score_adjusted: score !== auto_score, coverage, floor_score, blockers, required_missing, missing, zeroed, ended,
    suggested, project_pending, fail_blocked, floor_capped, near_cut: near, decision: dec, departs, large_adjust, failed,
    notes_to_participant: adjust?.notes_to_participant || null,
    config: cfg, config_version: cfg.version,
    // الصيغة ونتيجة الاجتياز المحسوبة وسطر درجة الوثيقة. تُجمَّد مع اللقطة فلا يُعاد حسابها
    pass_formula: formula, pass,
  };
}

// ── تفصيل النتيجة للمشارك (جولة المشارك 2026-11-19، البند 12: وعد «تصلك مفصّلة» ونتيجة من سطر واحد) ──
// من لقطة الحساب المعتمدة نفسها (final_evaluations.snapshot): كل مكوّن له وزن باسمه ووزنه ودرجة المشارك فيه. ما يحق له وحده:
// درجته هو في كل مكوّن بعد أي تعديل معتمد. لا تعليل تعديل الخبير (ملاحظة داخلية)، ولا الدرجة الآلية قبل التعديل، ولا اسم
// من عدّل أو اعتمد أو صوّت، ولا بيانات غيره. الملاحظة التي تصله تبقى notes_to_participant وحدها.
// state: scored (له درجة)، zeroed (حُسب صفرًا لأنه لم يُسلَّم قبل نهاية الدفعة)، missing (لم يدخل الحساب فوُزّع وزنه على البقية).
// score_adjusted: الدرجة النهائية ليست حاصل المكوّنات (عُدّلت عند الاعتماد). لا يُعلن للمشارك (قرار المالك 2026-11-21)،
// والواجهة تقرؤه لتمتنع عن قول «حاصل المكوّنات» حين لا يصدق.
// null: لا لقطة أو لا مكوّنات فيها (تقييم قديم)، فتعرض الواجهة البديل الصادق
/** @param {any} snapshot لقطة computeFinal المحفوظة عند الرفع
 * @returns {{ components: { key: string, label: string, weight: number, value: number|null, state: 'scored'|'zeroed'|'missing' }[], coverage: number|null, score_adjusted: boolean, thresholds: Record<string, number>|null }|null} */
export function finalBreakdown(snapshot) {
  const rows = (Array.isArray(snapshot?.components) ? snapshot.components : []).filter((x) => x && Object.hasOwn(FINAL_COMPONENT_AR, x.key) && Number(x.weight) > 0);
  if (!rows.length) return null;
  const val = (x) => (x.value == null || !Number.isFinite(Number(x.value)) ? null : clamp(Math.round(Number(x.value)), 0, 100));
  const t = snapshot.config?.thresholds;
  return {
    components: rows.map((x) => ({
      key: x.key, label: FINAL_COMPONENT_AR[x.key], weight: Math.round(Number(x.weight)), value: val(x),
      state: val(x) == null ? 'missing' : x.zeroed ? 'zeroed' : 'scored',
    })),
    coverage: Number.isFinite(Number(snapshot.coverage)) ? Number(snapshot.coverage) : null,
    score_adjusted: snapshot.score != null && snapshot.formula_score != null && snapshot.score !== snapshot.formula_score,
    thresholds: t && typeof t === 'object' ? { pass: Number(t.pass), pass_notes: Number(t.pass_notes), extend: Number(t.extend) } : null,
  };
}

// المرحلة 4 (NEW-1): الدرجة المعدلة خارج 0–100 تُرفض برسالة لا تُقص بصمت (150 كانت تُحفظ 100). المصدر نفسه للشاشة والخادم
export function scoreRangeError(value, label) {
  if (value === '' || value == null) return '';
  const n = Number(value);
  if (!Number.isFinite(n)) return `قيمة ${label} يجب أن تكون رقمًا`;
  return n < 0 || n > 100 ? `قيمة ${label} من 0 إلى 100، و${n} خارج هذا المدى` : '';
}

// التعديلات كما تُحفظ: كل تعديل بتعليل لا يقل عن عشرة أحرف، وملاحظات للمشارك مع القرارات التي تلزمها
export function cleanAdjust(raw, computed, ctx = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const why = (x) => String(x?.reason || '').trim().slice(0, 1000);
  const need = (x, what) => { if (why(x).length < 10) throw new Error(`اكتب تعليلًا واضحًا لتعديل ${what}`); return why(x); };
  const out = { components: {} };
  for (const [k, v] of Object.entries(r.components || {})) {
    if (!Object.hasOwn(FINAL_COMPONENT_AR, k) || !Number.isFinite(num(v?.value))) continue;
    const bad = scoreRangeError(v.value, `«${FINAL_COMPONENT_AR[k]}»`);
    if (bad) throw new Error(bad);
    out.components[k] = { value: clamp(Math.round(num(v.value)), 0, 100), reason: need(v, `«${FINAL_COMPONENT_AR[k]}»`) };
  }
  if (r.score && scoreRangeError(r.score.value, 'الدرجة النهائية')) throw new Error(scoreRangeError(r.score.value, 'الدرجة النهائية'));
  if (r.score && Number.isFinite(num(r.score.value))) out.score = { value: clamp(Math.round(num(r.score.value)), 0, 100), reason: need(r.score, 'الدرجة النهائية') };
  const after = computeFinal(computed, ctx.config || null, { ...out }, ctx);
  if (r.decision?.value && Object.hasOwn(FINAL_DECISION_AR, r.decision.value)) {
    const differs = after.suggested && r.decision.value !== after.suggested;
    out.decision = { value: r.decision.value, reason: differs ? need(r.decision, 'القرار المخالف للمقترح') : why(r.decision) || null };
  }
  const notes = String(r.notes_to_participant || '').trim().slice(0, 2000);
  if (notes) out.notes_to_participant = notes;
  const decision = out.decision?.value || after.suggested;
  if (NOTES_REQUIRED.includes(decision) && notes.length < 10) throw new Error(`قرار «${FINAL_DECISION_AR[decision]}» يلزمه ملاحظات تصل المشارك: ما الذي ينقصه وكيف يستكمله`);
  return out;
}

// أكثر ما قد يحتاجه الاعتماد من أصوات بإعداد البرنامج (التعديل الكبير يرفعه إلى اثنين على الأقل). approvalState يحكم بالقاعدة نفسها
export function votesNeeded(config) {
  const cfg = finalConfig(config);
  if (cfg.approval === 'expert') return 2;
  if (cfg.approval === 'committee_unanimous') return Math.max(cfg.committee_size, 2);
  return Math.max(Math.floor(cfg.committee_size / 2) + 1, 2);
}

// هل يحق لهذا الحساب التصويت على هذا التقييم؟ null = نعم، وإلا سبب المنع
export function voteBlock(email, record, config, { team = false } = {}) {
  const cfg = finalConfig(config);
  const e = String(email || '').toLowerCase();
  // سياسة الدفعة (2ج): فريق الدفعة يحل محل قائمة committee البريدية (قرار 7)، ومنع من عدّل يبقى
  if (!team && cfg.committee.length && !cfg.committee.includes(e)) return 'الاعتماد لأعضاء فريق اعتماد التقييم النهائي المسمّين في إعداد البرنامج';
  const adj = record?.adjust || {};
  const touched = Object.keys(adj.components || {}).length > 0 || !!adj.score || !!adj.decision;
  if (touched && finalEditors(record).includes(e)) return 'من عدّل التقييم لا يعتمده بنفسه؛ يعتمده خبير آخر';
  return null;
}

// الاعتماد: من يكفي توقيعه بحسب طريقة البرنامج؛ تعديل كبير للدرجة يحتاج توقيعين ولو كان الاعتماد بخبير
export function approvalState(votes, config, { largeAdjust = false } = {}) {
  const cfg = finalConfig(config);
  const yes = (votes || []).filter((v) => v.vote === 'approve').length;
  const no = (votes || []).filter((v) => v.vote === 'return').length;
  if (cfg.approval === 'expert') {
    const need = largeAdjust ? 2 : 1;
    return { done: yes >= need, returned: no >= 1 && yes === 0, need, yes, no, large_adjust: largeAdjust };
  }
  // اللجنة أيضًا: التعديل الكبير لا يُعتمد بأقل من توقيعين، ولو كانت اللجنة من عضو واحد أو كفت أغلبيتها صوتًا واحدًا
  // (التدقيق 2026-11-10، البند 4.6: كان الحد مفروضًا في طريقة «خبير» وحدها)
  const floor = largeAdjust ? 2 : 1;
  if (cfg.approval === 'committee_unanimous') {
    const need = Math.max(cfg.committee_size, floor);
    return { done: yes >= need && no === 0, returned: no >= 1, need, yes, no, large_adjust: largeAdjust };
  }
  const majority = Math.floor(cfg.committee_size / 2) + 1;
  const need = Math.max(majority, floor);
  return { done: yes >= need, returned: no >= majority, need, yes, no, large_adjust: largeAdjust };
}

// تصور قرار الشهادة، المرحلة 2أ: سياسة الاعتماد ومن يوقّع، بمحللين خالصين بلا تغيير سلوك.
// ترتيب القراءة: استثناء المبادرة (2هـ) ← سياسة الدفعة (2ج) ← افتراض البرنامج ← الافتراض الثابت. بلا سياسة للدفعة
// فالمصدر program أو default، ويُحكم فيه بإعداد البرنامج حرفيًا بلا ترجمة (approvalState نفسه)
// المرحلة 2ج: سياسة الدفعة (cohorts.approval_policy) تُقرأ قبل البرنامج. ثلاث قيم بأسماء المالك (قرار 10):
// any «أي عضو واحد»، lead «المسؤول وحده» (قرار 11)، all «الجميع». الأغلبية تبقى في إعداد البرنامج القديم وحده.
// النصاب في all من فريق الدفعة نفسه (quorum: القائد والنائب المعتمد حين يُفتح الفريق، قرار 3)، لا من committee_size
export const POLICY_SIGNERS = Object.freeze(['any', 'lead', 'all']);
// سياسة الدفعة من صفها: كائن بقيمة signers معروفة، وإلا null (يرث من البرنامج)
/** @param {any} raw */
export function cohortPolicyOf(raw) {
  if (!raw || typeof raw !== 'object' || !POLICY_SIGNERS.includes(raw.signers)) return null;
  // المرحلة 2د: الفصل والحد الأدنى للتقييمات يُحفظان حين يخالفان الافتراض وحده (warn و0)، فتبقى السياسة القائمة كما هي
  return { signers: raw.signers, ...policyExtras(raw) };
}
// separation: warn (افتراض: يُسجَّل self_approved) | block (من قيّم لا يكون المعتمِد الوحيد، قرار 4).
// min_evaluations: 0..5 (افتراض 0 = لا حد، قرار 5)
export const POLICY_SEPARATION = Object.freeze(['warn', 'block']);
export const MIN_EVALUATIONS_MAX = 5;
/** @param {any} raw */
function policyExtras(raw) {
  const out = /** @type {{ separation?: string, min_evaluations?: number }} */ ({});
  if (raw?.separation === 'block') out.separation = 'block';
  const n = Number(raw?.min_evaluations);
  if (Number.isInteger(n) && n > 0 && n <= MIN_EVALUATIONS_MAX) out.min_evaluations = n;
  return out;
}
// المرحلة 2هـ: سياسة فريق = مصدرها الدفعة أو استثناء المبادرة (capstones.approval_policy_override)؛ يُحكم فيهما بالقواعد نفسها
export const TEAM_POLICY_SOURCES = Object.freeze(['cohort', 'initiative']);
/** @param {any} policy */
export const isTeamPolicy = (policy) => TEAM_POLICY_SOURCES.includes(policy?.source);
/** @param {{ program?: any, cohort?: any, initiative?: any, quorum?: number, blocked?: string[] }} [x]
 * @returns {{ source: string, final_eval: any, signers?: string, quorum?: number, blocked?: string[], separation?: string, min_evaluations?: number }} */
export function resolvePolicy({ program = null, cohort = null, initiative = null, quorum = 1, blocked = [] } = {}) {
  const raw = program?.final_eval;
  const has = raw && typeof raw === 'object' && Object.keys(raw).length > 0;
  const final_eval = finalConfig(has ? raw : null);
  // استثناء المبادرة يغلب الدفعة (2هـ)، بالمفاتيح والقيد نفسيهما
  const ip = cohortPolicyOf(initiative?.approval_policy_override);
  const cp = ip || cohortPolicyOf(cohort?.approval_policy);
  if (cp) {
    const q = Math.max(1, Math.floor(Number(quorum) || 1));
    // blocked: مقاعد الفريق التي عدّل شاغلها التقييم فمنعه voteBlock من توقيعه؛ صوت المدير يقوم مقامها فلا ينغلق الاعتماد
    const seats = q >= 2 ? ['lead', 'deputy'] : ['lead'];
    const b = [...new Set((Array.isArray(blocked) ? blocked : []).filter((x) => seats.includes(x)))];
    return { source: ip ? 'initiative' : 'cohort', signers: cp.signers, quorum: q, ...(b.length ? { blocked: b } : {}), ...policyExtras(cp), final_eval };
  }
  return { source: has ? 'program' : 'default', final_eval };
}
// السياسة المثبّتة في لقطة التقييم عند رفعه (التثبيت، القسم هـ): تُحكم بها الأصوات بعده، فتغيير سياسة الدفعة لا يغيّر
// تقييمًا مرفوعًا. لقطة بلا policy (رُفعت قبل 2ج) تُحكم بإعداد البرنامج كما رُفعت
/** @param {any} snapshot @param {any} program */
export function frozenPolicy(snapshot, program) {
  const fp = snapshot?.policy;
  if (fp && TEAM_POLICY_SOURCES.includes(fp.source) && POLICY_SIGNERS.includes(fp.signers)) return teamPolicy(program, fp.source, fp, fp.quorum, fp.blocked);
  return resolvePolicy({ program });
}
// سياسة فريق بمصدرها وقيمها كما هي (من لقطة، أو بإضافة مقاعد محجوبة)، فلا يتحول استثناء المبادرة إلى دفعة
/** @param {any} program @param {string} source @param {any} values @param {number} [quorum] @param {string[]} [blocked] */
export function teamPolicy(program, source, values, quorum, blocked) {
  const pol = { approval_policy: { signers: values?.signers, ...policyExtras(values) } };
  return resolvePolicy({ program, ...(source === 'initiative' ? { initiative: { approval_policy_override: pol.approval_policy } } : { cohort: pol }), quorum, blocked });
}
// ما يُحفظ في اللقطة: المصدر والقيمة والنصاب، بلا أسماء
/** @param {any} policy */
export const policySnapshot = (policy) => (isTeamPolicy(policy) ? { source: policy.source, signers: policy.signers, quorum: policy.quorum, ...(policy.blocked?.length ? { blocked: policy.blocked } : {}), ...policyExtras(policy) } : { source: policy?.source || 'default' });
// مقاعد الفريق المحجوبة عند الرفع: شاغل المقعد ممن عدّل التقييم (finalEditors) والتعديل قائم، فلا يوقّع (voteBlock)
/** @param {any} record @param {{ lead?: string | null, deputy?: string[] }} holders @returns {string[]} */
export function blockedSeats(record, holders) {
  const adj = record?.adjust || {};
  const touched = Object.keys(adj.components || {}).length > 0 || !!adj.score || !!adj.decision;
  if (!touched) return [];
  const ed = finalEditors(record);
  const low = (x) => String(x || '').toLowerCase();
  const out = [];
  if (holders?.lead && ed.includes(low(holders.lead))) out.push('lead');
  if ((holders?.deputy || []).some((d) => ed.includes(low(d)))) out.push('deputy');
  return out;
}
// اسم الطريقة في سجل القرار (حده 40 حرفًا): مصدر الدفعة بقيمتها، وإلا طريقة البرنامج كما كانت
/** @param {any} policy */
export const policyMethod = (policy) => (isTeamPolicy(policy) ? `${policy.source}:${policy.signers}` : policy?.final_eval?.approval || finalConfig(null).approval);

// سبب المدير حين يعتمد خارج سياسة الدفعة (قرار 8): حد أدنى لطوله، ورسالة رفضه
export const ADMIN_REASON_MIN = 10;
export const ADMIN_REASON_AR = 'اكتب سبب اعتماد المدير خارج سياسة الدفعة';
// P-05 (ت3، قرار اللجنة): في «الجميع» يملأ صوت المدير المسبَّب مقعدًا محجوبًا أو غائبًا وحده. الغائب: صاحب المقعد أُشعر
// عند الرفع (policy.notified في اللقطة المجمّدة) ولم يصوّت حتى مرّ absent_hours ساعة كاملة من الإشعار. اللقطة بلا notified
// (رُفعت قبله، أو بلا مستلم) لا غياب فيها، ومخرجها سحب وإعادة رفع. المهلة بالساعات في UTC لا بأيام التقويم
export const ABSENT_HOURS_DEFAULT = 168;
export const ABSENT_HOURS_MIN = 72;
export const ABSENT_HOURS_MAX = 720;
// التذكير الواحد قبل انتهاء المهلة بيومين
export const SIGN_REMINDER_LEAD_HOURS = 48;
const TEAM_SEATS = Object.freeze(['lead', 'deputy']);
// توقيت المقاعد من لقطة التقييم كما رُفع: وقت الإشعار لكل مقعد، والمهلة المجمّدة، والآن (معامل، فتبقى الحسبة نقية)
/** @param {any} snapshot @param {number} [now] */
export function seatTiming(snapshot, now = Date.now()) {
  const p = snapshot?.policy || {};
  const n = p.notified && typeof p.notified === 'object' ? p.notified : {};
  /** @type {Record<string, number>} */
  const notified = {};
  for (const s of TEAM_SEATS) { const t = typeof n[s] === 'string' ? Date.parse(n[s]) : NaN; if (Number.isFinite(t)) notified[s] = t; }
  const h = Number(p.absent_hours);
  return { notified, absent_hours: Number.isInteger(h) && h >= ABSENT_HOURS_MIN && h <= ABSENT_HOURS_MAX ? h : ABSENT_HOURS_DEFAULT, now: Number(now) };
}
// ساعات غياب المقعد إن بلغ المهلة، وإلا null (لا إشعار مثبّت، أو لم تمر المهلة كاملة)
/** @param {string} seat @param {{ notified: Record<string, number>, absent_hours: number, now: number } | null | undefined} timing */
export function absentHours(seat, timing) {
  const t = timing?.notified?.[seat];
  if (t == null || !Number.isFinite(timing?.now)) return null;
  const ms = timing.now - t;
  return ms >= timing.absent_hours * 36e5 ? Math.floor(ms / 36e5) : null;
}
const SIGN_EMAIL_RX = /^[^\s@:]+@[^\s@]+\.[^\s@]+$/;
export const SEAT_AR = Object.freeze({ lead: 'قائد الفريق', deputy: 'النائب المعتمد' });
// من يُشعَر عند الرفع: في «الجميع» كل مقعد مطلوب غير محجوب، ببريد صالح. holders بلا قائد = مسار غير مسار الفريق
// (كما في separationNoSigner)، فلا إشعار ولا حكم. missing: مقعد مطلوب بلا بريد صالح، فيُرفض الرفع (لا يُملأ بالغياب أبدًا فيعلق)
/** @param {any} policy @param {{ lead?: string | null, deputy?: string[] } | null} holders @returns {{ seats: { seat: string, emails: string[] }[], missing: string[] }} */
export function signNotices(policy, holders) {
  if (!isTeamPolicy(policy) || policy.signers !== 'all' || !holders?.lead) return { seats: [], missing: [] };
  const req = (policy.quorum >= 2 ? TEAM_SEATS : ['lead']).filter((s) => !(policy.blocked || []).includes(s));
  const ok = (/** @type {any} */ e) => SIGN_EMAIL_RX.test(String(e || '').trim());
  const seats = [], missing = [];
  for (const s of req) {
    const emails = [...new Set((s === 'lead' ? [holders.lead] : (holders.deputy || [])).filter(ok).map((e) => String(e).trim().toLowerCase()))];
    if (emails.length) seats.push({ seat: s, emails }); else missing.push(s);
  }
  return { seats, missing };
}
/** @param {string[]} missing */
export const signerMissingAr = (missing) => `لا يُرفع التقييم: ${missing.map((s) => SEAT_AR[/** @type {keyof typeof SEAT_AR} */ (s)] || s).join(' و')} في هذه الدفعة بلا بريد صالح يصله به إشعار التوقيع. يصحح المدير بريده في ملف الخبير ثم يُرفع التقييم`;
// المقاعد التي يحين تذكيرها: مُشعَرة، لم يصوّت صاحبها، ولم تبلغ المهلة، وبقي عليها SIGN_REMINDER_LEAD_HOURS أو أقل
/** @param {any} record @param {number} now @returns {{ seat: string, hoursLeft: number }[]} */
export function remindableSeats(record, now) {
  if (!record || record.status !== 'pending') return [];
  const t = seatTiming(record.snapshot, now);
  const signed = new Set((record.votes || []).filter((/** @type {any} */ v) => v.vote === 'approve').map((/** @type {any} */ v) => v.as));
  const out = [];
  for (const [seat, at] of Object.entries(t.notified)) {
    if (signed.has(seat) || absentHours(seat, t) != null) continue;
    const left = (at + t.absent_hours * 36e5 - now) / 36e5;
    if (left <= SIGN_REMINDER_LEAD_HOURS) out.push({ seat, hoursLeft: Math.max(1, Math.ceil(left)) });
  }
  return out;
}
// حال الاعتماد بسياسة الدفعة. أرضية التعديل الكبير (توقيعان) فوق أي سياسة، والتوقيع الثاني للمدير في الفريق الفردي
function cohortApprovalState(votes, policy, largeAdjust, timing = null) {
  const yes = (votes || []).filter((v) => v.vote === 'approve').length;
  const no = (votes || []).filter((v) => v.vote === 'return').length;
  const floor = largeAdjust ? 2 : 1;
  const adminReason = (votes || []).some((v) => v.vote === 'approve' && v.as === 'admin' && String(v.note || '').trim().length >= ADMIN_REASON_MIN);
  // كل موقّع فريق مطلوب محجوب بمنع من عدّل («المسؤول وحده» أو «الجميع» بنصاب واحد: القائد): لا يبقى غير المدير، والأصوات
  // تُعدّ بالبريد، فلو بقيت أرضية التوقيعين لعلق التقييم. فموافقة المدير بسبب مكتوب تكمله وحدها؛ وإن بقي موقّع غير محجوب فالأرضية كما هي
  // 'any': المقاعد الحاضرة في النصاب؛ إن حُجبت كلها بقاعدة «من عدّل لا يعتمد» فاعتماد المدير المسبَّب يكفي، وإلا بقيت الأرضية
  const seats = policy.quorum >= 2 ? ['lead', 'deputy'] : ['lead'];
  const req = policy.signers === 'lead' ? ['lead'] : seats;
  const allBlocked = !!req && req.every((s) => (policy.blocked || []).includes(s));
  if (allBlocked && adminReason && no === 0) return { done: true, returned: false, need: 1, yes, no, large_adjust: largeAdjust };
  if (policy.signers === 'all') {
    // «الجميع»: يُعدّ مقعد الفريق (as المسجّل مع الصوت) لا عدد الموافقات، فلا يكمل المدير ولا حسابان إداريان النصاب
    // قبل آخر عضو؛ صوت المدير خارج مقاعد الفريق ويُحسب لأرضية التعديل الكبير وحدها
    const seats = policy.quorum >= 2 ? ['lead', 'deputy'] : ['lead'];
    const signed = new Set((votes || []).filter((v) => v.vote === 'approve').map((v) => v.as));
    // المقعد المحجوب بمنع من عدّل (blocked، مثبّت عند الرفع) يملؤه صوت مدير، لكل مقعد محجوب صوت مدير مستقل
    // P-05: ويملأ صوت المدير المسبَّب (vote يرفض موافقته بلا سبب) المقعد الغائب كذلك، ولا يكمل «الجميع» بغير ذلك
    // ب3 م1: صوت المدير يملأ المقعد الغائب فقط إن كان وقت الصوت (at) عند اكتمال مهلة ذلك المقعد أو بعدها، فالملء فعل مقصود
    // بعد ثبوت الغياب لا أثر جانبي لموافقة مبكرة. ب3 م2: filled تحمل صاحب الصوت ووقته لسطر التدقيق
    const pool = (votes || []).filter((v) => v.vote === 'approve' && v.as === 'admin')
      .map((v) => ({ by: v.by ?? null, at: v.at ?? null, t: Date.parse(v.at) }))
      .sort((x, y) => (Number.isFinite(x.t) ? x.t : Infinity) - (Number.isFinite(y.t) ? y.t : Infinity));
    const take = (/** @type {(x: any) => boolean} */ ok) => { const i = pool.findIndex(ok); return i < 0 ? null : pool.splice(i, 1)[0]; };
    const open = seats.filter((s) => !signed.has(s));
    /** @type {Record<string, { seat: string, reason: string, hours?: number, by?: string | null, at?: string | null }>} */
    const fill = {};
    // الغائب أولًا (أشد شرطًا)، بالأبعد مهلةً، ويأخذ أبكر صوت مؤهل؛ ثم المحجوب بأي صوت باقٍ
    const deadline = (/** @type {string} */ s) => (timing?.notified?.[s] ?? Infinity) + (timing?.absent_hours ?? 0) * 36e5;
    for (const s of open.filter((s) => !(policy.blocked || []).includes(s)).sort((x, y) => deadline(y) - deadline(x))) {
      const h = absentHours(s, timing);
      if (h == null) continue;
      const v = take((x) => Number.isFinite(x.t) && x.t >= deadline(s));
      if (v) fill[s] = { seat: s, reason: 'absent', hours: h, by: v.by, at: v.at };
    }
    for (const s of open.filter((s) => (policy.blocked || []).includes(s))) {
      const v = take(() => true);
      if (v) fill[s] = { seat: s, reason: 'blocked', by: v.by, at: v.at };
    }
    const filled = open.filter((s) => fill[s]).map((s) => fill[s]);
    const seatsOk = open.every((s) => fill[s]);
    const need = Math.max(policy.quorum, floor);
    return { done: seatsOk && yes >= floor && no === 0, returned: no >= 1, need, yes, no, large_adjust: largeAdjust, ...(filled.length ? { filled } : {}) };
  }
  return { done: yes >= floor, returned: no >= 1 && yes === 0, need: floor, yes, no, large_adjust: largeAdjust };
}

// الأدوار التي يجوز لها التوقيع (عضو الاطلاع بمفتاح مفتوح وحده، قرار 8.3)؛ منسق الجهة والمشرف والراعي لا يوقّعون
export const SIGNER_ROLES = Object.freeze(['lead', 'deputy_approved', 'admin']);
// مفردات decided_as كما يقبلها قيد certificate_decision_log (ترحيل 20261205150000)، وترجمة دور الموقّع إليها
export const DECIDED_AS_VALUES = Object.freeze(['admin', 'advisor', 'lead', 'deputy', 'member']);
const DECIDED_AS_OF = Object.freeze({ lead: 'lead', deputy_approved: 'deputy', admin: 'admin', reviewer: 'member' });
// هل يوقّع هذا الدور، وما حال الاعتماد بعد الأصوات. في مصدر program/default الحال هي approvalState حرفيًا.
// في مصدر cohort: «المسؤول وحده» لا يقبل غير القائد (والمدير خارج السياسة، قرار 8)
/** @param {any} policy @param {string | null | undefined} role @param {{ votes?: any[], largeAdjust?: boolean, reviewerKey?: boolean, timing?: any }} [ctx] */
export function canSign(policy, role, { votes = [], largeAdjust = false, reviewerKey = false, timing = null } = {}) {
  let allowed = SIGNER_ROLES.includes(role) || (role === 'reviewer' && reviewerKey === true);
  const cohort = isTeamPolicy(policy);
  if (cohort && policy.signers === 'lead' && role !== 'lead' && role !== 'admin') allowed = false;
  const state = cohort ? cohortApprovalState(votes, policy, largeAdjust, timing) : approvalState(votes, policy?.final_eval ?? null, { largeAdjust });
  // decided_as: القيمة التي تُسجَّل لهذا الدور، من مفردات قيد القاعدة وحدها (null لمن لا يوقّع)
  const decided_as = allowed ? DECIDED_AS_OF[/** @type {keyof typeof DECIDED_AS_OF} */ (role)] : null;
  return { allowed, source: policy?.source || 'default', state, decided_as };
}

// «من قيّم» لسجل القرار: من رفع الختامي أو عدّله، ومقيّم الوثيقة (reviewed_by في capstones، PRD-N18) حين يكون بريدًا.
// للتسجيل وحده (self_approved)؛ منع الصوت يبقى بـvoteBlock وfinalEditors كما هما
/** @param {any} record @param {string | null} [docDecider] @returns {string[]} */
export function decisionEvaluators(record, docDecider = null) {
  const d = String(docDecider || '').trim().toLowerCase();
  const doc = /^[^\s@:]+@[^\s@]+$/.test(d) ? [d] : [];
  return [...new Set([...finalEditors(record), ...doc])];
}

// المرحلة 2د، الفصل (قرار 4، PRD-N01): في block لا يكون من قيّم المعتمِد الوحيد. صوته يُقبل ما دام الاعتماد لم يكتمل
// (يجوز إن اكتمل النصاب بغيره)، ويُرفض إن كان صوته يكمل اعتمادًا ليس فيه موافق واحد من غير المقيّمين. يسري على المدير كغيره (قرار 8)
export const SEPARATION_BLOCKED_AR = 'الفصل مفعّل في هذه الدفعة: من قيّم لا يكون المعتمِد الوحيد. يعتمده عضو آخر في الفريق لم يقيّم';
/** @param {any} policy @param {string} email @param {any[]} votes بعد الصوت @param {{ done?: boolean }} state بعد الصوت @param {string[]} evaluators */
export function separationBlock(policy, email, votes, state, evaluators) {
  if (!isTeamPolicy(policy) || policy.separation !== 'block' || !state?.done) return null;
  const ev = (evaluators || []).map((x) => String(x).toLowerCase());
  if (!ev.includes(String(email || '').toLowerCase())) return null;
  const independent = (votes || []).some((v) => v.vote === 'approve' && !ev.includes(String(v.by || '').toLowerCase()));
  return independent ? null : SEPARATION_BLOCKED_AR;
}
// 2د، الفصل عند الرفع: في block يلزم موقّع فريق واحد على الأقل مخوّل بقاعدة الدفعة وليس في «من قيّم»، وإلا علق الاعتماد
// (المحرر محجوب بـvoteBlock، والمقيّم بالفصل). holders بلا قائد = مسار غير مسار الفريق، فلا يُحكم عليه هنا
export const SEPARATION_NO_SIGNER_AR = 'الفصل مفعّل في هذه الدفعة، ولم يبق في الفريق من يعتمد هذا التقييم غير من قيّمه. يرفعه أو يقيّمه عضو غير الموقّع الآخر، أو يغيّر المدير سياسة الدفعة';
/** @param {any} policy @param {{ lead?: string | null, deputy?: string[] } | null} holders @param {string[]} evaluators @returns {string | null} */
export function separationNoSigner(policy, holders, evaluators) {
  if (!isTeamPolicy(policy) || policy.separation !== 'block' || !holders?.lead) return null;
  const ev = (evaluators || []).map((x) => String(x).toLowerCase());
  const team = [holders.lead, ...(policy.signers === 'lead' ? [] : (holders.deputy || []))].map((x) => String(x || '').toLowerCase()).filter(Boolean);
  return team.some((e) => !ev.includes(e)) ? null : SEPARATION_NO_SIGNER_AR;
}
// 2د، الفصل في warn (القسم ج): من قيّم يعتمد بعد تأكيد صريح، فيُسجَّل self_approved بعلمه. سياسة البرنامج كما كانت
export const SELF_APPROVE_CONFIRM_AR = 'أنت من قيّم وتعتمد بنفسك. يُسجَّل ذلك في سجل القرار. أتؤكد الاعتماد؟';
/** @param {any} policy @param {string} email @param {string[]} evaluators @param {boolean} confirmed @returns {string | null} */
export function selfApproveConfirm(policy, email, evaluators, confirmed) {
  if (confirmed || !isTeamPolicy(policy) || policy.separation === 'block') return null;
  const ev = (evaluators || []).map((x) => String(x).toLowerCase());
  return ev.includes(String(email || '').toLowerCase()) ? SELF_APPROVE_CONFIRM_AR : null;
}
// المرحلة 2د، الحد الأدنى (قرار 5): «تقييم» = سطر تقييم مستقل محفوظ على الوثيقة أو الختامي، فيُعدّ الأشخاص المختلفون
// في «من قيّم» (decisionEvaluators: مقرر الوثيقة ومن رفع الختامي أو عدّله). يُفحص عند الرفع، لأن من قيّم لا يتغير بعده
/** @param {any} policy @param {string[]} evaluators @returns {string | null} */
export function minEvaluationsBlock(policy, evaluators) {
  const need = isTeamPolicy(policy) ? Number(policy.min_evaluations || 0) : 0;
  const have = new Set((evaluators || []).map((x) => String(x).toLowerCase())).size;
  if (!need || have >= need) return null;
  return `يلزم في هذه الدفعة ${need} تقييمات مستقلة على الأقل قبل رفع التقييم الختامي، والموجود ${have}. يقيّمه عضو آخر في الفريق ثم يُرفع`;
}

// إشعار الصوت من حال التقييم الفعلية بعده (رد vote)، لا نص ثابت: صوت إعادة واحد لا يعيد التقييم في لجنة
// الأغلبية قبل بلوغها، ولا في طريقة الخبير بعد اعتماد سابق (التدقيق 2026-11-11)
export function voteNoticeAr(vote, status, approval = {}) {
  if (vote === 'return') return status === 'returned' ? 'أُعيد للمراجعة' : `سُجّلت إعادتك، والتقييم ما زال بانتظار الاعتماد (أصوات الإعادة ${approval.no ?? 1}، والاعتماد ${approval.yes ?? 0} من ${approval.need ?? 1})`;
  return status === 'approved' ? 'اعتُمد التقييم' : `سُجل اعتمادك: ${approval.yes ?? 1} من ${approval.need ?? 1}`;
}

// من عدّل التقييم: من رفعه ومن حفظ تعديلًا عليه في مسودة (adjust.edited_by). كلهم لا يعتمدون ما عدّلوه
export function finalEditors(record) {
  const list = [record?.submitted_by, ...(Array.isArray(record?.adjust?.edited_by) ? record.adjust.edited_by : [])];
  return [...new Set(list.filter(Boolean).map((e) => String(e).toLowerCase()))];
}

// ما يراه من أعدّ التقييم أو عدّله أو حُجب صوته وهو مرفوع (H2): لا «بانتظار اعتمادك» بل بانتظار من يعتمده، والعدد إن تعدد
export function finalWaitingAr(config, approval) {
  const cfg = finalConfig(config);
  const who = cfg.approval === 'expert' ? 'خبير آخر' : 'فريق اعتماد التقييم النهائي';
  const need = approval?.need || 1;
  return `بانتظار اعتماد ${who}${need > 1 ? ` (${approval?.yes || 0} من ${need})` : ''}`;
}

// نص التأكيد قبل «اعتمد» في البوابة واللوحة (links-expert-4): الاعتماد الذي يكمل العدد يُبلغ المشارك ويصدر الشهادة
// فورًا (final.ts vote)، ولا يُتراجع عنه إلا بإعادة فتح من الإدارة؛ فلا يقع بنقرة خاطئة. «أعِد للمراجعة» بلا تأكيد
export function finalApproveConfirm(live, approval) {
  const what = `${live?.score != null ? `${live.score}٪` : 'بلا درجة'} · ${FINAL_DECISION_AR[live?.decision] || 'بلا قرار'}`;
  const yes = (approval?.yes || 0) + 1, need = approval?.need || 1;
  if (yes < need) return `تعتمد التقييم الختامي (${what}). يُسجَّل توقيعك (${yes} من ${need})، ويُحسم القرار حين يكتمل العدد. متابعة؟`;
  const cert = ['pass', 'pass_notes'].includes(live?.decision) ? ' وتصدر شهادته' : '';
  return `تعتمد التقييم الختامي (${what}). بتوقيعك يكتمل الاعتماد، فيُبلغ المشارك بالقرار الآن${cert}، ولا يُتراجع عنه إلا بإعادة فتح من الإدارة. متابعة؟`;
}
