// ════════════════════════════════════════════════════════════════
// منطق تطبيق القادة الصافي: احتساب المستوى وبناء الرحلة
// ════════════════════════════════════════════════════════════════
// بلا اعتماد على قاعدة البيانات ولا على Deno، حتى يُختبر في vitest
// (leaders-app/src/logic.test.js) ويُستورد كما هو في دالة الحافة.

import { countAr, DIM_AR, LEVEL_AR, PARTICIPANT_REQUEST_HINT, PARTICIPANT_REQUEST_STATUS, returnSuspended, TIER_AR } from './labels.js';
import { latinDigits } from './digits.js';
import { orgCurrentCohort } from './cohort-intake.js';
import { MASTERY as LAB_MASTERY } from './lab.js';
import { lengthCue } from './length-cue.js';
import { cleanScheduleReport } from './milestones.js';
import { planOffKeys, planRules, planSchedule, planStages, planWithRules } from './stage-windows.js';
import { cleanStageModes } from './groups.js';
import { uploadedFile } from './upload-file.js';
import { dayCount, trainingDays } from './nadwa-days.js';
import { finalPasses } from './pass.js';
import { countsItem, countedDef, countedProgress, countedSessions, eachWorkshop, itemOptional, optionalSession } from './optional.js';
import { cleanExamplesByType } from './initiative-type.js';
import { dropEmptySprints, foldOffSprints, isSprint, numberSprints } from './sprint.js';

export const DIMENSIONS = ['milestone', 'impact', 'leadership'];
export const LEVELS = ['beginner', 'intermediate', 'advanced'];
export const TIERS = ['knowledge', 'skill', 'behavior'];

const maxScore = (q) => Math.max(0, ...(q.options || []).map((o) => Number(o.score) || 0));

// درجة سؤال من فهرس الخيار الأصلي (k). الدرجة تُحسب هنا دائمًا،
// ولا يُقبل أي رقم من المتصفح.
export function scoreFor(question, k) {
  const opt = (question.options || [])[k];
  return opt ? Number(opt.score) || 0 : null;
}

// نسبة كل مستوى إتقان في كل بُعد، من 0 إلى 100.
// مستوى بلا أسئلة يُعدّ null، ولا يكون شرطًا في القاعدة.
// خيار بدرجة سالبة يعني "لا ينطبق على عملي": يُستبعد سؤاله من الحساب.
// minBehavior: أقل عدد من عبارات الممارسة المجابة فعلًا، وما دونه لا نسبة له،
// حتى لا تُبنى الممارسة على عبارة واحدة بعد "لا ينطبق" في البقية.
export function tierPercents(questions, answers, { minBehavior = 0 } = {}) {
  const acc = {};
  for (const q of questions) {
    if (q.active === false) continue;
    if (answers[q.id] != null && (scoreFor(q, answers[q.id]) ?? 0) < 0) continue;
    const d = (acc[q.dimension] ||= {});
    const t = (d[q.tier] ||= { got: 0, max: 0, n: 0 });
    const w = Number(q.weight ?? 1);
    t.max += maxScore(q) * w;
    const a = answers[q.id];
    if (a != null) { t.got += (scoreFor(q, a) || 0) * w; t.n += 1; }
  }
  const out = {};
  for (const dim of DIMENSIONS) {
    out[dim] = {};
    for (const tier of TIERS) {
      const t = acc[dim]?.[tier];
      const few = tier === 'behavior' && t && t.n < minBehavior;
      out[dim][tier] = t && t.max > 0 && !few ? Math.round((t.got / t.max) * 10000) / 100 : null;
    }
  }
  return out;
}

// ── الصيغتان المتوازيتان A وB ──
// سؤال بلا form مشترك بين الصيغتين. صيغة المبدئي ثابتة لكل مشارك (نصف
// الدفعة تقريبًا لكل صيغة)، والبعدي الصيغة الأخرى (توزيع متقاطع).
export const FORMS = ['A', 'B'];
export function formFor(seed, previous = null) {
  if (previous === 'A') return 'B';
  if (previous === 'B') return 'A';
  let h = 0;
  for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 2 ? 'B' : 'A';
}
export const usesForms = (questions) => (questions || []).some((q) => q.form);
export const forForm = (questions, form) => (questions || []).filter((q) => !q.form || q.form === form);

// ── القياس البعدي: تدرّج المستوى وتوائم المواقف المشتركة ──
// فقرة لها min_level لا تُقدَّم إلا لمن اعتُمد مستواه في بُعدها عندها أو فوقها،
// وتُحسب منفصلة («مكتسبات المستوى») فلا تدخل في فرق القبلي والبعدي.
// التوأم (anchor_code لا يساوي code) فقرة موازية لمشتركة يراها المشارك في
// المبدئي: يُقدَّم التوأم بدل الأصل لغالبية المشاركين حتى لا يقيس البعدي تذكّر
// السؤال، ويُبقى الأصل لربعهم (anchorRepeat) فيبقى تقدير أثر التكرار قائمًا.
export const isTwin = (q) => !!q.anchor_code && q.anchor_code !== q.code;
export const levelGated = (q) => !!q.min_level;
export function anchorRepeat(seed) {
  let h = 7;
  for (const c of `anchor:${seed}`) h = (h * 33 + c.charCodeAt(0)) >>> 0;
  return h % 4 === 0;
}
// short (الصيغة القصيرة، تصور طول القياس البعدي §4.3): النواة وحدها (questions.core)، ثم القواعد نفسها داخلها فيبقى
// التوأم وربع التكرار كما هما. بلا short السلوك هو نفسه حرفيًا. الكاملة تضم القصيرة دائمًا، فالتحقق عند الإجابة بها يقبل الاثنتين
export function servedPost(questions, { levels = {}, repeat = false, short = false } = {}) {
  // بنك بلا فقرة نواة معلّمة لا يقدم قصيرة فارغة: يُقدم كاملًا (حارس قبل ترحيل التعليم)
  const all = questions || [];
  const qs = short && all.some((q) => q.core === true) ? all.filter((q) => q.core === true) : all;
  const twinned = new Set(qs.filter(isTwin).map((q) => q.anchor_code));
  return qs.filter((q) => {
    if (q.min_level && (LEVEL_RANK[q.min_level] ?? 9) > (LEVEL_RANK[levels[q.dimension]] ?? LEVEL_RANK.beginner)) return false;
    if (isTwin(q)) return !repeat;
    if (twinned.has(q.code)) return repeat;
    return true;
  });
}
// مفتاح الصيغة القصيرة من الإعدادات المحلولة (settings.js، post_form.short). ما غاب أو لم يكن true فمطفأ
export const postShortOn = (settings) => settings?.post_form?.short === true;
// الفقرات التي تُحسب عليها صيغة البعدي قبل الصيغتين A وB: النواة للقصيرة، والكل للكاملة. null يعني full (القياسات قبل العمود)
/** @param {any[]} postQs @param {string|null} form @param {Set<string>|null} [answered] */
// answered (اختياري): معرّفات ما أجيب في البعدي، فالممتدة المجابة تُحسب في البعدي فتدخل التقاطع معه
export const postPool = (postQs, form, answered = null) => {
  const all = postQs || [];
  if (form !== 'short' || !all.some((q) => q.core === true)) return all;
  return all.filter((q) => q.core === true || (answered && answered.has(q.id)));
};
// الفرق على التقاطع: فقرات القبلي التي تقابلها فقرة في مجموعة البعدي (anchor_code، والتوأم يقابل أصله). المقابلة بالمجموعة قبل
// الصيغتين، فالصيغة الموازية في القبلي تبقى ما دامت أختها في البعدي، وتُعادَل كما كانت (equate)
export function preOnPost(preQs, pool) {
  const codes = new Set((pool || []).map((q) => q.anchor_code || q.code));
  return (preQs || []).filter((q) => codes.has(q.code));
}
// مكتسبات المستوى لكل بُعد: نسبة الدرجة على فقرات المستوى المقدَّمة (معرفة ومواقف معًا)
export function levelGains(questions, answers) {
  const acc = {};
  for (const q of (questions || []).filter(levelGated)) {
    if (q.active === false || !['knowledge', 'skill'].includes(q.tier)) continue;
    const t = (acc[q.dimension] ||= { got: 0, max: 0, n: 0, level: q.min_level });
    const w = Number(q.weight ?? 1);
    t.max += maxScore(q) * w;
    if (answers[q.id] != null) { t.got += Math.max(0, scoreFor(q, answers[q.id]) || 0) * w; t.n += 1; }
    if ((LEVEL_RANK[q.min_level] ?? 0) > (LEVEL_RANK[t.level] ?? 0)) t.level = q.min_level;
  }
  return Object.fromEntries(DIMENSIONS.map((d) => {
    const t = acc[d];
    return [d, t && t.max > 0 ? { pct: Math.round((t.got / t.max) * 10000) / 100, n: t.n, level: t.level } : null];
  }));
}

// تقرير «مكتسبات المستوى» من نتائج البعدي المحفوظة: لكل بُعد نسبته وعدد فقراته
// ومستواه، أو null إن لم تُقدَّم له فقرات مستوى. لا يمس pre/post ولا الفرق.
export const LEVEL_GAIN_AR = 'مكتسبات المستوى';
// الصيغة القصيرة بلا إجابة ممتدة: مكتسبات المستوى لم تُقس، فتُعرض العبارة دون رقم (قرار المالك 2026-11-26، القرار 4)
export const NOT_MEASURED_AR = 'لم تُقس';
export function levelGainReport(post, { form = null } = {}) {
  return Object.fromEntries(DIMENSIONS.map((d) => {
    const r = post?.[d];
    if (form === 'short' && (!r || r.level_gain == null)) return [d, { label_ar: LEVEL_GAIN_AR, pct: null, n: 0, level: null, not_measured: true, text_ar: NOT_MEASURED_AR }];
    return [d, r && r.level_gain != null ? { label_ar: LEVEL_GAIN_AR, pct: r.level_gain, n: r.level_gain_n ?? null, level: r.level_gain_level ?? null } : null];
  }));
}

// المواقف المشتركة والخاصة بالصيغة كلٌّ على حدة، لتقدير أثر تكرار الأسئلة.
// التوأم جديد على المشارك فيُحسب مع الموازية لا مع المشتركة.
export function skillSplit(questions, answers) {
  const skill = questions.filter((q) => q.tier === 'skill' && !levelGated(q));
  const anchor = tierPercents(skill.filter((q) => !q.form && !isTwin(q)), answers);
  const own = tierPercents(skill.filter((q) => q.form || isTwin(q)), answers);
  return Object.fromEntries(DIMENSIONS.map((d) => [d, { anchor: anchor[d].skill, form: own[d].skill }]));
}

// حصة المواقف المشتركة (بلا صيغة وليست توأمًا) من مواقف الصيغة الواحدة في كل بُعد،
// تُحسب من الأداة لا تُفترض: 3/6 = 0.5 في baseline-v4، و3/8 = 0.375 في baseline-v5.
// بها يُوزن أثر التكرار (practiceEffect)؛ أداة بلا صيغ حصتها 1 وبلا مواقف 0.5 افتراضًا.
export function anchorShareOf(questions) {
  return Object.fromEntries(DIMENSIONS.map((d) => {
    const skill = (questions || []).filter((q) => q.dimension === d && q.tier === 'skill' && !levelGated(q) && q.active !== false);
    const shared = skill.filter((q) => !q.form && !isTwin(q)).length;
    const total = shared + skill.filter((q) => q.form === 'A').length;
    return [d, total ? Math.round((shared / total) * 1000) / 1000 : 0.5];
  }));
}

// الممارسة على العبارات المجابة (دون "لا ينطبق") في القياسين معًا، بمطابقة
// الرمز، فلا يقارن الفرق بين مجموعتين مختلفتين من العبارات.
export function commonBehavior(preQs, preAnswers, postQs, postAnswers, { minBehavior = 0 } = {}) {
  const valid = (q, k) => k != null && (scoreFor(q, k) ?? -1) >= 0;
  const pre = new Map(preQs.filter((q) => q.tier === 'behavior' && valid(q, preAnswers[q.id])).map((q) => [q.code, q]));
  const pairs = postQs.filter((q) => q.tier === 'behavior' && valid(q, postAnswers[q.id]) && pre.has(q.anchor_code || q.code));
  const preSet = pairs.map((q) => pre.get(q.anchor_code || q.code));
  const a = tierPercents(preSet, preAnswers, { minBehavior });
  const b = tierPercents(pairs, postAnswers, { minBehavior });
  return Object.fromEntries(DIMENSIONS.map((d) => [d, { pre: a[d].behavior, post: b[d].behavior }]));
}

// المستوى في بُعد واحد: أعلى مستوى تتحقق كل شروطه.
export function levelFor(pcts, rules) {
  const passes = (r) =>
    (pcts.knowledge == null || pcts.knowledge >= Number(r.min_knowledge)) &&
    (pcts.skill == null || pcts.skill >= Number(r.min_skill)) &&
    (pcts.behavior == null || pcts.behavior >= Number(r.min_behavior));
  for (const level of [...LEVELS].reverse()) {
    const r = rules.find((x) => x.level === level);
    if (r && passes(r)) return level;
  }
  return 'beginner';
}

// ── نموذج التسكين المركّب ──
// قاعدة «المسار معتمد»: ثلاثة تسكينات وكلها معتمدة؛ ومستويات المشارك من تسكيناته.
// مصدر واحد لكل الخادم (كانت مكتوبة في ستة مواضع).
/** أعمدة التسكين التي تقرؤها approvalOf: كل قراءة لها بهذه القائمة، فلا يضيع المبدئي من بوابة */
export const PLACEMENT_COLS = 'dimension, level, approved_at, source, decided_at';
/** @param {any} placements @param {any[]} [earlier] أدلة أقدم على الاعتماد الأول (أول قيد placement.approve، وأول تسليم نموذج) */
export function approvalOf(placements, earlier = []) {
  const pl = Array.isArray(placements) ? placements : [];
  const approved = pl.length === 3 && pl.every((x) => !!x.approved_at);
  // المفتوح أوسع من المعتمد: مستوى مبدئي (source = provisional) يفتح الرحلة ولا يُعرض مثبتًا في أي مكان (level-proof.js).
  // ما يفتح شيئًا يقرأ opened، وما يقول «معتمد» أو يخرج إلى شهادة أو جهة يقرأ approved
  const opened = pl.length === 3 && pl.every((x) => !!x.approved_at || x.source === 'provisional');
  return {
    approved,
    opened,
    provisional: opened && !approved,
    levels: Object.fromEntries(pl.map((x) => [x.dimension, x.level])),
    // أول اعتماد لمستوياته: به يُعرف من بدأ قبل تغيير في النماذج (required_after في fieldsFor). أقدم approved_at في التسكينات
    // وأقدم دليل سابق (earlier): إعادة الاعتماد أو تغيير مستوى يكتب approved_at جديدًا، فلا يصير القديم «جديدًا» بها
    since: (() => {
      const t = opened ? [...pl.map((x) => x.approved_at || x.decided_at), ...(earlier || [])].map((v) => Date.parse(v)).filter(Number.isFinite) : [];
      return t.length ? new Date(Math.min(...t)).toISOString() : null;
    })(),
  };
}

// المؤشر المركّب = متوسط موزون لجوانب الإطار الثلاثة. الأوزان تعطي
// المواقف (اختبار الحكم الموقفي) الثقل الأكبر لأنها أصدق تنبؤًا بالأداء،
// وتعطي الممارسة (تقدير ذاتي) الأقل لأنها تميل إلى التضخم.
// المستوى يُمنح بالمؤشر المركّب، بشرط ألا تقل المعرفة ولا المواقف عن حدّ
// أدنى، فلا تُخفي قوة جانب فجوة حقيقية في آخر. وتُعلَّم الحالة الحدّية للمستشار.
// الممارسة (تقدير ذاتي غير متحقَّق منه) تبقى في المؤشر بوزنها لكنها ليست
// بوابة: لا يملك التقرير الذاتي حق النقض على اختبار موضوعي (سياسة المرحلة ب،
// ملحق التدقيق 1). إن قلّت عن الأرضية والاختبار ناجح تُعلَّم للمستشار.
// أرضية المتوسط 50 (D07، مؤقتة للدفعة الأولى) فوق نسبة التخمين في أسئلة الأربعة بدائل (25%) بهامش واضح،
// وتسري على المعرفة والمواقف معًا لأنها حقل واحد. والهامش الحدّي 8 تقدير أولي قريب من خطأ القياس النظري للمؤشر (نحو 9 في baseline-v5)،
// ويُضبط على الخطأ المحسوب من بيانات الدفعة (measurementEvidence) عند 30 مشاركًا.
export const DEFAULT_MODEL = {
  w_knowledge: 35, w_skill: 50, w_behavior: 15,
  min_intermediate: 55, min_advanced: 80,
  floor_intermediate: 50, floor_advanced: 60,
  borderline: 8,
  min_behavior_items: 3,
};

// الجوانب التي تنطبق عليها الأرضيات: الاختبار الموضوعي وحده
export const FLOOR_TIERS = ['knowledge', 'skill'];

// أعلام معلوماتية للمستشار: لا تغيّر المستوى ولا المؤشر
export const PLACEMENT_FLAGS_AR = {
  low_practice: 'اختبار مرتفع وممارسة ذاتية منخفضة',
  acquiescence: 'ممارسة بأعلى درجة في كل العبارات',
};

// الموافقة المطلقة: كل عبارات الممارسة في البُعد بأعلى درجة (دون «لا ينطبق»).
// يُعاد لكل بُعد true/false، وfalse لبُعد بلا عبارات مجابة.
// موضع تسمية «أعلى تكرار» في عبارة الممارسة: أعلى درجة في العبارة المباشرة،
// وأدنى درجة غير سالبة في المعكوسة (تسميات بالترتيب نفسه ودرجات مقلوبة)
export function topLabelIndex(q) {
  const opts = (q?.options || []).map((o, i) => ({ i, s: Number(o.score) })).filter((o) => o.s >= 0);
  if (!opts.length) return -1;
  const reverse = opts[0].s > opts[opts.length - 1].s;
  return opts.reduce((a, o) => (reverse ? o.s < a.s : o.s > a.s) ? o : a, opts[0]).i;
}
export function acquiescenceFor(questions, answers) {
  const by = {};
  for (const q of questions || []) {
    if (q.active === false || q.tier !== 'behavior') continue;
    const k = answers?.[q.id];
    const s = k == null ? null : scoreFor(q, k);
    if (s != null && s < 0) continue;
    const d = (by[q.dimension] ||= { n: 0, top: 0 });
    d.n += 1;
    // الإذعان يُقرأ من التسمية لا من الدرجة: العبارة المعكوسة تحمل التسميات نفسها
    // بدرجات مقلوبة، فمن يختار «أعلى تكرار» في كل العبارات يُكشف بها أيضًا.
    if (s != null && Number(k) === topLabelIndex(q)) d.top += 1;
  }
  return Object.fromEntries(DIMENSIONS.map((d) => [d, !!by[d] && by[d].n > 0 && by[d].top === by[d].n]));
}

// «لا ينطبق» في عبارة ممارسة: خيار بدرجة سالبة في الخادم، أو موسوم na فيما يصل الواجهة (لا ترى الدرجات).
// فالقاعدة نفسها تُحسب في الخادم عند الإرسال وفي شاشة القياس قبله (فحص الجاهزية p-entry-2).
export function isBehaviorNa(q, k) {
  if (!q || q.active === false || q.tier !== 'behavior' || k == null) return false;
  const opts = q.options || [];
  const o = opts.find((x) => x?.k === k) ?? opts[k];
  return !!o && (o.na === true || Number(o.score) < 0);
}
// «لا ينطبق» في الممارسة: كم عبارة في كل بُعد أُجيبت به
export function behaviorNaCounts(questions, answers) {
  const out = Object.fromEntries(DIMENSIONS.map((d) => [d, 0]));
  for (const q of questions || []) {
    if (isBehaviorNa(q, answers?.[q.id])) out[q.dimension] = (out[q.dimension] || 0) + 1;
  }
  return out;
}
export const MAX_BEHAVIOR_NA = 1;
// القاعدة بنص واحد: مقدمة القياس وأول عبارات كل قسم وتنبيه الاختيار الزائد، ورسالة رفض الإرسال
export const BEHAVIOR_NA_RULE = '«لا ينطبق» لعبارة واحدة على الأكثر في كل قسم';
export const BEHAVIOR_NA_MESSAGE = `اختر ${BEHAVIOR_NA_RULE}`;
// عبارات «لا ينطبق» في كل قسم تجاوز الحد، بترتيب الأسئلة: الخادم يردها مع الرفض، والشاشة تدل على أولها
export function behaviorNaExcess(questions, answers) {
  const n = behaviorNaCounts(questions, answers);
  return (questions || []).filter((q) => n[q.dimension] > MAX_BEHAVIOR_NA && isBehaviorNa(q, answers?.[q.id])).map((q) => q.id);
}

// opts.acquiescence: من acquiescenceFor لبُعد التقييم (يحتاج الإجابات نفسها)
export function evaluatePlacement(pcts, model = DEFAULT_MODEL, opts = {}) {
  const m = { ...DEFAULT_MODEL, ...(model || {}) };
  const w = { knowledge: Number(m.w_knowledge), skill: Number(m.w_skill), behavior: Number(m.w_behavior) };
  const tiers = TIERS.filter((t) => pcts?.[t] != null && w[t] > 0);
  const wsum = tiers.reduce((a, t) => a + w[t], 0);
  const flagsOf = (lowPractice) => {
    const acquiescence = !!opts?.acquiescence;
    const flags = [
      ...(lowPractice ? [{ key: 'low_practice', reason_ar: PLACEMENT_FLAGS_AR.low_practice }] : []),
      ...(acquiescence ? [{ key: 'acquiescence', reason_ar: PLACEMENT_FLAGS_AR.acquiescence }] : []),
    ];
    return { low_practice: lowPractice, acquiescence, flags };
  };
  if (!wsum) return { level: 'beginner', composite: null, borderline: false, reason: 'لا إجابات كافية للاحتساب', ...flagsOf(false) };
  const composite = Math.round(tiers.reduce((a, t) => a + w[t] * Number(pcts[t]), 0) / wsum * 10) / 10;
  // الأرضيات على المعرفة والمواقف فقط؛ بلا أيٍّ منهما لا مستوى فوق التأسيسي
  const gated = tiers.filter((t) => FLOOR_TIERS.includes(t));
  if (!gated.length) {
    return { level: 'beginner', composite, borderline: false, reason: `المؤشر ${composite} من الممارسة وحدها، دون اختبار معرفة أو مواقف`, ...flagsOf(false) };
  }
  const weakest = gated.reduce((a, t) => (Number(pcts[t]) < Number(pcts[a]) ? t : a), gated[0]);
  const low = Number(pcts[weakest]);
  const gate = (min, floor) => composite >= Number(min) && low >= Number(floor);
  const level = gate(m.min_advanced, m.floor_advanced) ? 'advanced' : gate(m.min_intermediate, m.floor_intermediate) ? 'intermediate' : 'beginner';
  // ممارسة ذاتية دون أرضية المستوى الذي بلغه الاختبار: معلومة للمستشار
  const levelFloor = level === 'advanced' ? m.floor_advanced : level === 'intermediate' ? m.floor_intermediate : null;
  const lowPractice = levelFloor != null && pcts?.behavior != null && Number(pcts.behavior) < Number(levelFloor);

  let reason, borderline = false;
  const next = level === 'beginner' ? ['intermediate', m.min_intermediate, m.floor_intermediate]
    : level === 'intermediate' ? ['advanced', m.min_advanced, m.floor_advanced] : null;
  if (!next) reason = `المؤشر ${composite} بلغ حد مستوى احترافي (${m.min_advanced}) ولا المعرفة ولا المواقف دون ${m.floor_advanced}`;
  else {
    const [nl, nmin, nfloor] = next;
    const gap = Math.round((Number(nmin) - composite) * 10) / 10;
    // الحدّية تعني أن المستوى التالي في متناول هامش صغير: فجوة المؤشر عن حده
    // وفجوة أضعف جانب مُقيَّد عن أرضيته معًا داخل الهامش. من بلغ المؤشر لكن
    // أرضيته بعيدة، أو العكس، ليس حدّيًا لأن هامشًا واحدًا لا يرفعه.
    const floorGap = Math.round((Number(nfloor) - low) * 10) / 10;
    borderline = gap <= Number(m.borderline) && floorGap <= Number(m.borderline);
    if (composite >= Number(nmin)) {
      reason = `المؤشر ${composite} يكفي لمستوى ${LEVEL_AR[nl]}، لكن ${TIER_AR[weakest]} ${low}% دون الحد الأدنى ${nfloor}%`;
    } else {
      reason = `المؤشر ${composite} من 100، ويبعد ${gap} عن حد مستوى ${LEVEL_AR[nl]} (${nmin})`;
    }
  }
  return { level, composite, borderline, reason, ...flagsOf(lowPractice) };
}

// السبب المخزَّن: سبب المستوى ثم الأعلام، حتى يراها من يقرأ reason_ar وحده
export const reasonWithFlags = (e) => [e.reason, ...(e.flags || []).map((f) => f.reason_ar)].filter(Boolean).join(' · ');

// تجاوز التسكين: من يعتمد مستوى يخالف المستوى القائم (المحسوب أو المعتمد قبله)
// يلزمه تعليل مكتوب، كما يلزم تعديل الخبير في الختامي. بلا مستوى قائم لا تعليل.
export const OVERRIDE_REASON_MIN = 10;
export function overrideNeedsReason(currentLevel, newLevel, note, min = OVERRIDE_REASON_MIN) {
  return !!currentLevel && !!newLevel && currentLevel !== newLevel && String(note || '').trim().length < min;
}

// ── مسافة الأسئلة عن المستوى التالي ──
// كم سؤالًا يفصل المشارك عن المستوى التالي؟ رقم للمستشار يكمل رقاقة «حدّية».
// الحساب (بالثابت الاحتياطي TIER_MAX_POINTS، وهو بنية baseline-v4): كل سؤال معرفة أو موقف
// درجته القصوى 4 من 24 في الجانب (6 أسئلة)، وكل عبارة ممارسة 4 من 16 (4 عبارات).
// الأداة الفاعلة تمرر نقاطها الفعلية من tierMaxPointsOf (8 و8 و5 في baseline-v5)، فلا يُبالغ
// في قيمة السؤال الواحد. فالنقطة الواحدة في الجانب تساوي
// 100/24 أو 100/16 من مئته، وفي المؤشر المركّب 0.35·(100/24) = 1.46 للمعرفة
// و0.50·(100/24) = 2.08 للمواقف و0.15·(100/16) = 0.94 للممارسة (بالأوزان
// الافتراضية). السؤال الكامل (0 ← 4) أربع نقاط: 5.83 و8.33 و3.75 في المؤشر.
// نبحث عن أقل عدد من الأسئلة الكاملة (موزعة على الجوانب الحاضرة) يرفع
// المؤشر فوق حد المستوى التالي ويرفع المعرفة والمواقف فوق أرضيتهما معًا (الممارسة
// تدخل المؤشر بوزنها ولا أرضية لها)، بإعادة تقييم
// evaluatePlacement نفسها حتى لا يختلف الرقم عن قرار المستوى. null حين لا
// مستوى تالٍ (احترافي) أو لا جوانب أو لا يُبلغ بكل الأسئلة.
// evaluation: ناتج evaluatePlacement مع نسب الجوانب { knowledge, skill, behavior }.
export const ITEM_POINTS = 4;
export const TIER_MAX_POINTS = { knowledge: 24, skill: 24, behavior: 16 };
// أقصى نقاط كل جانب في إطار واحد من أسئلة الأداة نفسها (بصيغة المشارك، دون فقرات المستوى
// والتوائم التي لا تدخل نسب الجوانب). جانب بلا أسئلة يأخذ الثابت الاحتياطي.
/** @param {any[]} questions @param {{ dimension?: string | null, form?: string | null }} [o] */
export function tierMaxPointsOf(questions, { dimension = null, form = null } = {}) {
  const out = {};
  for (const q of questions || []) {
    if (q.active === false || !TIERS.includes(q.tier)) continue;
    if (dimension && q.dimension !== dimension) continue;
    if (q.form && form && q.form !== form) continue;
    if (levelGated(q) || isTwin(q)) continue;
    out[q.tier] = (out[q.tier] || 0) + maxScore(q) * Number(q.weight ?? 1);
  }
  return /** @type {{ knowledge: number, skill: number, behavior: number }} */ (Object.fromEntries(TIERS.map((t) => [t, out[t] > 0 ? out[t] : TIER_MAX_POINTS[t]])));
}
export function itemsToFlip(evaluation, model = DEFAULT_MODEL, maxPoints = TIER_MAX_POINTS) {
  if (!evaluation || evaluation.level === 'advanced') return null;
  const m = { ...DEFAULT_MODEL, ...(model || {}) };
  const w = { knowledge: Number(m.w_knowledge), skill: Number(m.w_skill), behavior: Number(m.w_behavior) };
  const tiers = TIERS.filter((t) => evaluation[t] != null && w[t] > 0);
  if (!tiers.length) return null;
  const rank = (l) => LEVELS.indexOf(l);
  const current = rank(evaluatePlacement(Object.fromEntries(tiers.map((t) => [t, evaluation[t]])), m).level);
  const step = (t) => ITEM_POINTS * 100 / (Number(maxPoints?.[t]) > 0 ? Number(maxPoints[t]) : TIER_MAX_POINTS[t]);
  const room = (t) => Math.ceil(Math.max(0, 100 - Number(evaluation[t])) / step(t) - 1e-9);
  const lifted = (counts) => {
    const pcts = {};
    for (const t of tiers) pcts[t] = Math.min(100, Number(evaluation[t]) + (counts[t] || 0) * step(t));
    return rank(evaluatePlacement(pcts, m).level) > current;
  };
  const limit = tiers.reduce((a, t) => a + room(t), 0);
  // أقل مجموع أولًا: كل توزيع لعدد n على الجوانب الحاضرة
  for (let n = 1; n <= limit; n += 1) {
    const found = (i, left, counts) => {
      if (i === tiers.length) return left === 0 && lifted(counts);
      const t = tiers[i];
      for (let k = Math.min(left, room(t)); k >= 0; k -= 1) if (found(i + 1, left - k, { ...counts, [t]: k })) return true;
      return false;
    };
    if (found(0, n, {})) return n;
  }
  return null;
}

export function placementFromAnswers(questions, answers, rules, model = null) {
  const minBehavior = model ? Number(model.min_behavior_items ?? DEFAULT_MODEL.min_behavior_items) : 0;
  const pcts = tierPercents(questions, answers, { minBehavior });
  const acq = model ? acquiescenceFor(questions, answers) : {};
  return DIMENSIONS.map((dimension) => {
    if (model) return { dimension, ...pcts[dimension], ...evaluatePlacement(pcts[dimension], model, { acquiescence: acq[dimension] }) };
    return { dimension, ...pcts[dimension], level: levelFor(pcts[dimension], rules.filter((r) => r.dimension === dimension)) };
  });
}

// هل يخص المتطلب هذا المشارك؟ عام، أو لبُعد، أو لبُعد ومستوى محددين.
export function requirementApplies(req, levels) {
  if (req.active === false) return false;
  if (!req.dimension) return true;
  if (!req.level) return true;
  return levels[req.dimension] === req.level;
}

// المتطلبات التي يحسمها النظام من حالة المشارك لا من نقرة، أيًا كان نوعها
// (P-INFO نموذج وP-CV رفع، لكن إنجازهما يُقرأ من الملف الشخصي).
export const AUTO_CHECKS = {
  'P-INFO':  (s) => !!s.profileCompleted,
  'P-CV':    (s) => !!s.hasCv,
  'A-DONE':  (s) => !!s.baselineSubmitted,
  'AP-OK':   (s) => !!s.placementApproved,
  'E-POST':  (s) => !!s.postSubmitted,
  'R-ISSUE': (s) => !!s.reportIssued,
  // تكتمل من مصدرها لا بنقرة «أنجزته»: اسم المبادرة في بطاقتها، وتقدير المدير والزملاء حين يصل
  'P-PROJECT': (s) => !!s.initiativeNamed,
  // «ذاتي فقط» لمن لا مدير له يكمله بلا حبس (تصور المرحلة 3، القرار 3)
  'T-360': (s) => !!s.preRated || !!s.selfOnly,
  'E-360': (s) => !!s.postRated,
  // اعتمدهما المالك 2026-11-23 (docs/journey/2026-11-23-البنود-اليدوية-القابلة-للربط.md):
  // العرض أمام اللجنة يُحسم باعتماد التقييم الختامي (final_evaluations.status = 'approved')، لا بمجرد حسابه
  'E-PRES': (s) => !!s.finalApproved,
  // قراءة الأثر بعد ستة أشهر: أرسل المشارك مراجعة اليوم 180 (capstone_updates.checkpoint = 'd180')، وتأكيد الراعي دليل يُعرض لا شرط
  'R-6M': (s) => !!s.review180,
};

// اكتمال E-360 (تصور المرحلة 1، البند 6): لا يُعد التقييم البعدي دليلًا بمقيّم واحد. يكتمل حين يبلغ المقدَّم البعدي من غير
// المدير minOthers (حد «أقل عدد لإصدار التقرير» min_others من إعدادات 360 نفسها يمرره المستدعي، لا رقم ثانٍ)، أو حين يغلق حد التقييم ولو بأقل: لا مقيّم
// بعدي ينتظر (awaiting) ولا مدعو برابط سارٍ، وقد قدّم واحد على الأقل، فيُوسم «اكتمل بعدد أقل». والسريان (القرار 3):
// من اعتُمد تقييمه الختامي يُحفظ اكتماله بالقاعدة السابقة (مقدَّم بعدي واحد)
const raterWaits = (r, now) => r.status === 'awaiting' || (r.status === 'invited' && (!r.expires_at || Date.parse(r.expires_at) > now));
/** لا تقدير وصل ولا دعوة سارية تنتظر صاحبها: الدعوة بيد المشارك @param {any[]} raters @param {'pre'|'post'} phase */
export const raterToInvite = (raters, phase, now = Date.now()) => !(raters || []).some((r) => r.phase === phase && (r.status === 'submitted' || raterWaits(r, now)));
/** @param {{ phase?: string, status?: string, relation?: string, expires_at?: string | null }[]} raters صفوف المقيّمين (القبلي والبعدي)
 *  @param {{ minOthers: number, finalApproved?: boolean, now?: number }} o */
export function postRatedState(raters, { minOthers, finalApproved = false, now = Date.now() }) {
  const post = (raters || []).filter((r) => r.phase === 'post');
  const submitted = post.filter((r) => r.status === 'submitted');
  const others = submitted.filter((r) => r.relation !== 'manager').length;
  if (others >= minOthers) return { done: true, fewer: false, others };
  if (finalApproved && submitted.length) return { done: true, fewer: false, others };
  const waiting = post.some((r) => raterWaits(r, now));
  if (!waiting && submitted.length) return { done: true, fewer: true, others };
  return { done: false, fewer: false, others };
}

// بنود تلقائية تبقى قابلة للتجاوز اليدوي: صف «done» محفوظ لها (اعتماد سابق أو «تجاوز يدوي») يُعدّ كما كان،
// فلا يتراجع من اعتُمدت له يدويًا قبل ربطها. بقية التلقائي يُقرأ من مصدره وحده كما كان
export const AUTO_OVERRIDABLE = Object.freeze(['E-PRES', 'R-6M']);
// نص الدليل حين يحسمها النظام، يظهر بجانب شارة «تلقائي» في ملف المشارك
export const AUTO_EVIDENCE = {
  // اكتمل بإغلاق حد التقييم قبل أن يبلغ العدد min_others (postRatedState): يراه المرشد والإدارة بجانب شارة «تلقائي»
  'E-360': (s) => (s.postRated && s.postRatedFewer ? 'اكتمل بعدد أقل' : null),
  'E-PRES': (s) => (s.finalApproved ? 'اعتُمد التقييم الختامي' : null),
  'R-6M': (s) => (s.review180 ? (s.review180Verified ? 'سُجّلت مراجعة يوم 180 وأكّدها الراعي' : 'سُجّلت مراجعة يوم 180') : null),
};

// كيف يكتمل البند، بمصدر واحد يقرؤه محرر الرحلة: يحسمه النظام من حالة المشارك، أو دليل من مكانه
// (قراءة، مشاهدة، حضور، تسليم نموذج، استبانة)، أو يدوي بنقرة أو ملف يعتمده المستشار
export function completionSource(r) {
  if (r?.kind === 'auto' || Object.hasOwn(AUTO_CHECKS, r?.code)) return 'auto';
  if (VERIFIED_KINDS.includes(r?.kind) || r?.kind === 'survey') return 'evidence';
  return 'manual';
}

// يبني الرحلة كما يراها المشارك: كل مرحلة بحالتها ومتطلباتها.
// المرحلة تكتمل حين تكتمل متطلباتها الإلزامية، والمرحلة الأولى غير
// المكتملة هي الحالية، وما بعدها مقفل. لا قفز فوق مرحلة.
// استبانة أيام التدريب تُفتح بعد آخر يوم تدريب لمن حضر (اعتماد المالك 2026-12-27؛ كانت تُفتح بعد أول يوم، التدقيق 2026-11-10 البند 7.8):
// الرأي في الأيام كلها لا في أولها. ما أُرسل قبل هذا يبقى كما هو.
export const SURVEY_WAITS_AR = 'تُفتح بعد آخر يوم تدريب، فرأيك يكون في الأيام التي حضرتها';
/** انتهت أيام التدريب لصاحبها؟ حضر يومًا أو اعتمد الفريق حضوره، ولم يبق في مرحلته يوم جارٍ ولا قادم. يوم بلا موعد يُنتظر في
 * البند الذي بدأه وحده، وورشة لم يحضرها وانقضت لا تحبس رأيه فيما حضر، ويوم حضر نظيره مع مجموعة أخرى (day_key) لا يُنتظر
 * @param {any[]} attend بنود الحضور التي تُعد @param {any} now */
const trainingOver = (attend, now) => {
  const t = new Date(now).getTime();
  const began = (i) => Number(i.activity?.count || 0) > 0;
  const full = (i) => i.status === 'done' || !!i.activity?.done;
  if (!attend.some((i) => began(i) || full(i))) return false;
  return !attend.some((i) => {
    const days = countedSessions(i.activity?.sessions), did = new Set(days.filter((s) => s.attended && s.day_key).map((s) => s.day_key));
    return days.some((s) => (s.attended || !did.has(s.day_key))
      && (s.undated || !s.ends_at ? !s.attended && began(i) && !full(i) : new Date(s.ends_at).getTime() > t));
  });
};
export function gateSurveys(items, now = new Date()) {
  // الورشة الاختيارية لا تحبس الاستبانة: البوابة على بند حضور يُعد وحده (optional.js)
  const attend = items.filter((i) => i.kind === 'workshop' && countsItem(i));
  if (!attend.length || trainingOver(attend, now)) return items;
  // optional-exempt: البوابة حُسمت أعلاه ببند حضور يُعد (countsItem)، وهذا وسم الاستبانات غير المرسلة
  return items.map((i) => (i.kind === 'survey' && i.status !== 'done' ? { ...i, waits: SURVEY_WAITS_AR } : i));
}

// ctx (اختياري): قواعد الفتح الزمنية وتدخل الأدمن لهذا المشارك — انظر resolveStages
// detail: سبب القفل مفصّلًا مع كل مرحلة مقفلة (resolveStages)، لرحلة المشارك وحدها
export function buildJourney({ stages, requirements, progress, levels, state, activity = {}, overrides = {}, cohortStart = null, today = new Date(), detail = false, signals = /** @type {any} */ (null) }) {
  const sorted = [...stages].filter((s) => s.active !== false).sort((a, b) => a.sort - b.sort);
  const withItems = sorted.map((stage) => {
    const items = requirements
      .filter((r) => r.stage_key === stage.key && requirementApplies(r, levels))
      .sort((a, b) => a.sort - b.sort)
      .map((r) => {
        const auto = AUTO_CHECKS[r.code] || null;
        const p = progress[r.id] || {};
        // النشاط الموثق يكتمل بدليله، أو باعتماد يدوي من المستشار
        const act = activity[r.id] || null;
        const keep = auto && AUTO_OVERRIDABLE.includes(r.code);
        const autoNote = auto && AUTO_EVIDENCE[r.code] ? AUTO_EVIDENCE[r.code](state) : null;
        const status = auto ? (auto(state) || (keep && p.status === 'done') ? 'done' : 'pending')
          : act ? (act.done || p.status === 'done' ? 'done' : 'pending')
          : p.status || 'pending';
        // الاختياري خارج العد (optional.js): يُختم هنا مرة، ومنه يقرأ كل عدّاد ونسبة وشرط بعده required وحده
        // الملف المرفوع (بند الرفع): اسمه كما سمّاه صاحبه ووقت رفعه، لصف «ملفك المرفوع» في رحلته (uploadedFile في upload-file.js)
        const file = r.kind === 'upload' ? uploadedFile(p) : null;
        return { ...r, required: !itemOptional(r, act, p.status === 'done'), auto: !!auto, ...(status !== 'done' && state?.asks?.[r.code] ? { asks: true } : {}), ...(keep ? { override_ok: true, auto_note: autoNote } : autoNote ? { auto_note: autoNote } : {}), status, note: p.note || null, evidence_path: p.evidence_path || null, completed_at: p.completed_at || null, ...(r.kind === 'survey' && p.answers ? { answers: p.answers } : {}), ...(file ? { file } : {}), ...(act ? { activity: act } : {}) };
      });
    // المنجز والمطلوب من البنود التي تُعد وحدها: الاختياري لا ينقص نسبة من يقف في المرحلة ولا يزيدها
    // ما لا يخص مستوى المشارك لا يظهر له في سبرنته (sprint.js)
    const list = isSprint(stage) ? items.filter((i) => !i.activity?.na) : items;
    const n = countedProgress(list);
    return { ...stage, items: gateSurveys(list, today), done: n.done, total: n.total };
  // سبرنت لا بند فيه يخصه لا يظهر ولا يقفل ما بعده
  });
  // optional-exempt: هل فيه ما يُعرض له أصلًا، إلزاميًا كان أو اختياريًا، لا عدّ إنجاز
  return numberSprints(resolveStages(dropEmptySprints(withItems, (s) => !s.items.length), { overrides, cohortStart, today, detail, ...(signals ? { signals } : {}) }));
}

// نسبة التقدم الكلية: المراحل المكتملة مع جزء الحالية. المرحلة عند الطلب أو
// الاختيارية لا تُنقص التقدم إن لم يحتجها المشارك، وتُحسب له إن أتمّها.
// والمسار المستمر (T1) يسير بجانب الرحلة فلا يُحسب في نسبتها، وتُشترط بنوده قبل مرحلته المسماة (due_before)
export function journeyProgress(journey) {
  // والخدمة (T2) لمن يريد: لا تُحسب في النسبة ولو استفاد منها
  const counted = journey.filter((s) => s.lane !== 'track' && s.lane !== 'service' && ((s.stage_mode || 'required') === 'required' || s.status === 'done'));
  if (!counted.length) return 0;
  let score = 0;
  for (const s of counted) {
    if (s.status === 'done') score += 1;
    else if (s.status === 'active' && s.total) score += s.done / s.total;
  }
  return Math.round((score / counted.length) * 100);
}

// خلط ثابت لكل مشارك: نفس الترتيب كلما عاد، ومختلف بين المشاركين.
export function seededShuffle(list, seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rand = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const normalizeEmail = (e) => String(e || '').trim().toLowerCase();
export const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 254;

// الأرقام كما يكتبها الإنسان: digits.js مصدرها الوحيد (latinDigits وcodeDigits)، تُصدَّر من هنا لكل من يستورد logic.js
export { latinDigits, codeDigits } from './digits.js';
// رابط دعوة الخبير: /x#invite=<البريد مرمّزًا>.<الرمز>. يبنيه الخادم ويقرؤه البوابة من هنا وحده، فلا تختلف صيغتاهما
// (اختلفتا من #167: الخادم يرمّز «@» إلى %40 والبوابة تشترط «@» صريحة، فلم يُقرأ رابط قط).
// الرمز base64url بلا نقاط، فالفصل عند آخر نقطة يحفظ نقاط البريد؛ والبريد يُقبل مرمّزًا أو مفكوكًا إن فكّه برنامج البريد
export const expertInviteHash = (email, code) => `#invite=${encodeURIComponent(email)}.${code}`;
export function readExpertInvite(hash) {
  const raw = String(hash || '');
  if (!raw.startsWith('#invite=')) return null;
  const body = raw.slice('#invite='.length);
  const cut = body.lastIndexOf('.');
  if (cut < 1) return null;
  let email;
  try { email = normalizeEmail(decodeURIComponent(body.slice(0, cut))); } catch { return null; }
  const code = body.slice(cut + 1);
  return isEmail(email) && /^[A-Za-z0-9_-]{20,}$/.test(code) ? { email, code } : null;
}

// جوال سعودي أو دولي، يُحفظ بصيغة موحدة تبدأ بـ +
export function normalizePhone(p) {
  const d = latinDigits(p || '').replace(/[^\d+]/g, '');
  if (!d) return null;
  if (/^05\d{8}$/.test(d)) return '+966' + d.slice(1);
  if (/^5\d{8}$/.test(d)) return '+966' + d;
  if (/^9665\d{8}$/.test(d)) return '+' + d;
  if (/^\+\d{8,15}$/.test(d)) return d;
  return null;
}

// ── الكتاب ──
const RANK = { beginner: 0, intermediate: 1, advanced: 2 };

// أبواب الكتاب التي تخص المشارك: مستواه في البُعد ≥ أدنى مستوى للباب
// المستوى الملخص الذي يراه المشارك: وسيط مستوياته في الأبعاد الثلاثة.
// التفصيل لكل بُعد للإدارة فقط، ويبقى يوجّه الرحلة والكتاب داخليًا.
export function overallLevel(levels) {
  const ranks = Object.values(levels || {}).filter((l) => l in RANK).map((l) => RANK[l]).sort((a, b) => a - b);
  if (!ranks.length) return null;
  return LEVELS[ranks[Math.floor((ranks.length - 1) / 2)]];
}

// رمز المسار من مستويات الأطر الثلاثة: M{1..3}I{1..3}L{1..3}، أي 27 مسارًا.
// لا مسار قبل أن تتحدد المستويات الثلاثة كلها.
export function trackKey(levels) {
  const n = (d) => (levels?.[d] in RANK ? RANK[levels[d]] + 1 : null);
  const [m, i, l] = DIMENSIONS.map(n);
  return m && i && l ? `M${m}I${i}L${l}` : null;
}

// العكس: مفتاح المسار إلى مستوياته (M1I2L3 ← تأسيسي، متوسط، احترافي)
export function trackLevels(key) {
  const m = String(key || '').match(/^M([1-3])I([1-3])L([1-3])$/);
  return m ? Object.fromEntries(DIMENSIONS.map((d, i) => [d, LEVELS[Number(m[i + 1]) - 1]])) : null;
}

// ── محور الأولوية للمشارك ──
// الأضعف مستوى بين الأبعاد الثلاثة. عند التعادل: الأدنى مؤشرًا مركّبًا من
// نتائج قياسه (assessment_results)، ثم ترتيب الأبعاد. بلا مؤشرات للمتعادلين
// يبقى افتراض المسار (tracks.priority_dimension) إن كان بينهم.
// composites: { milestone: 52.3, ... } أو null.
// قاعدة «قرب الإتقان» (قرار المالك 2026-11-25، profiles.json _about): إطار واحد متوسط والآخران احترافيان (M2I3L3، M3I2L3، M3I3L2)
// يُطوى إلى ملف احترافي، وأولويته الإطار الذي يلي الأضعف في ترتيب الأطر (المعالم ← الأثر ← القيادة ← المعالم)، فيبلغ كل ملف احترافي مسار.
// الفجوة خطوة واحدة، وفصول الإطار المتوسط تبقى بمستواه فيه، فلا يُطلب منه ما فوق مستواه.
/** @param {Record<string, string>} levels @returns {string | null} */
export function nearMastery(levels) {
  const ls = DIMENSIONS.map((d) => levels?.[d]);
  if (ls.filter((l) => l === 'advanced').length !== 2 || ls.filter((l) => l === 'intermediate').length !== 1) return null;
  const weak = ls.indexOf('intermediate');
  return DIMENSIONS[(weak + 1) % DIMENSIONS.length];
}
/** @param {Record<string, string>} levels @param {Record<string, number> | null} [composites] @param {string | null} [fallback] @returns {string | null} */
export function priorityFor(levels, composites = null, fallback = null) {
  const rank = (d) => LEVELS.indexOf(levels?.[d]);
  if (DIMENSIONS.some((d) => rank(d) < 0)) return fallback || null;
  const near = nearMastery(levels);
  if (near) return near;
  const min = Math.min(...DIMENSIONS.map(rank));
  const tied = DIMENSIONS.filter((d) => rank(d) === min);
  if (tied.length === 1) return tied[0];
  const c = (d) => (composites?.[d] == null || composites[d] === '' ? null : Number(composites[d]));
  if (tied.every((d) => c(d) != null && Number.isFinite(c(d)))) {
    return tied.reduce((a, d) => (c(d) < c(a) ? d : a), tied[0]);
  }
  return fallback && tied.includes(fallback) ? fallback : tied[0];
}
// مضاعفة وزن محور الأولوية في معيار الوثيقة: لا مضاعفة إذا تساوت المستويات
// الثلاثة، فلا أولوية حقيقية يُكافأ عليها محور دون غيره.
/** @param {Record<string, string>} levels @param {string | null} priority @returns {string | null} */
export function rubricPriority(levels, priority) {
  const ls = DIMENSIONS.map((d) => levels?.[d]);
  if (ls.every((l) => l) && ls.every((l) => l === ls[0])) return null;
  return priority || null;
}

// ملف التعريف المعروض للمشارك: المسارات الـ27 تبقى مفتاحًا داخليًا للاشتقاق،
// وما يُعرض هو محور الأولوية بمستواه فيه (9 ملفات في track_profiles: الأولوية عند التعادل بمؤشرات المشارك).
export const profileKey = (levels, priority) => (priority && levels?.[priority] in RANK ? `${priority}-${levels[priority]}` : null);

// سطر مولَّد يسمّي أقوى أطر المشارك بأسماء القاموس، ولا يكشف مستوى أي إطار
/** @param {Record<string, string>} levels @param {string | null} [priority] */
export function strengthsLine(levels, priority = null) {
  const r = DIMENSIONS.map((d) => RANK[levels?.[d]]);
  if (r.some((x) => x === undefined)) return null;
  const top = Math.max(...r);
  const strong = DIMENSIONS.filter((d, i) => r[i] === top);
  const name = (d) => DIM_AR[d];
  const deep = priority ? name(priority) : null;
  if (strong.length === DIMENSIONS.length) return `مستوياتك متقاربة في الأطر الثلاثة${deep ? `، ويبدأ تعمقك من ${deep}` : ''}.`;
  const list = strong.map(name).join(' و');
  return `أقوى أطرك: ${list}.${deep ? ` ${strong.length === 1 ? 'تبني عليه' : 'تبني عليهما'} وأنت تعمّق ${deep}.` : ''}`;
}

// kept: أبواب بدأها (startedChapters). تبقى في كتابه إن نزل مستواه («لا فقد»)، ولا يمررها ما يحسب المطلوب
/** @param {any[]} modules @param {Record<string, string>} levels @param {Set<string> | null} [kept] */
export function handbookModulesFor(modules, levels, kept = null) {
  return modules
    .filter((m) => levels[m.dimension] && (RANK[levels[m.dimension]] >= RANK[m.min_level] || kept?.has(String(m.id))) && (m.body_md || '').trim())
    .sort((a, b) => DIMENSIONS.indexOf(a.dimension) - DIMENSIONS.indexOf(b.dimension) || a.sort - b.sort);
}

// الفصل الأول المشترك بين المسارات (تصور المرحلة 2، 2.5): يُقرأ أثناء انتظار الاعتماد. باب لكل المستويات (min_level
// beginner) بنص، أوله بترتيب الأطر ثم sort. لا يعتمد على المسار فلا يتعارض مع تثبيت البرنامج. لا باب: null
export function firstSharedModule(modules) {
  return [...(modules || [])].filter((m) => m.min_level === 'beginner' && (m.body_md || '').trim())
    .sort((a, b) => DIMENSIONS.indexOf(a.dimension) - DIMENSIONS.indexOf(b.dimension) || a.sort - b.sort)[0] || null;
}
// النص المشترك وحده: تُحذف كل كتلة مشروطة (مستوى أو نطاق أو جسر)، فلا يكشف المقروء قبل الاعتماد مستوى ولا مسارًا
export function commonHandbookMd(md) {
  const out = [];
  let keep = true;
  for (const line of String(md || '').split('\n')) {
    if (BLOCK_RE.test(line.trim())) { keep = false; continue; }
    if (line.trim() === ':::') { keep = true; continue; }
    if (keep) out.push(line);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// نطاق العمل: المستوى يقيس الإتقان، والنطاق يحدد أين يمارسه المشارك.
export const SCOPES = ['project', 'program', 'portfolio'];
const SCOPE_RANK = { project: 0, program: 1, portfolio: 2 };

// كتل المستوى والنطاق داخل الباب:
//   :::min=intermediate … :::  لمن مستواه متوسط فأعلى
//   :::only=beginner   … :::  لمستوى واحد فقط
//   :::scope=program   … :::  لمن يقود برامج فأعلى (ومن لم يحدد نطاقه)
//   :::min=advanced scope=portfolio … :::  الشرطان معًا
// تُحذف على الخادم قبل الإرسال، فلا يصل للمشارك ما لا يخص مستواه ونطاقه.
//   :::when=impact:advanced … :::      جسر بين الأطر: لمن مستواه في إطار آخر كذا بالضبط (بطاقة المسار، slices.json bridges)
//   :::when=impact:intermediate+ … ::: لمن مستواه فيه كذا فأعلى. بلا مستويات الأطر الثلاثة لا يظهر
const BLOCK_RE = /^:::((?:\s*(?:min|only)=(?:beginner|intermediate|advanced)|\s*scope=(?:project|program|portfolio)|\s*when=(?:milestone|impact|leadership):(?:beginner|intermediate|advanced)\+?)+)\s*$/;
/** @param {string} md @param {string} [level] @param {string|null} [scope] @param {Record<string, string>|null} [levels] */
export function filterHandbookMd(md, level, scope = null, levels = null) {
  const out = [];
  let keep = true;
  for (const line of String(md || '').split('\n')) {
    const open = line.trim().match(BLOCK_RE);
    if (open) {
      keep = open[1].trim().split(/\s+/).every((t) => {
        const [k, v] = t.split('=');
        if (k === 'min') return RANK[level] >= RANK[v];
        if (k === 'only') return level === v;
        if (k === 'when') {
          const [d, lv] = v.split(':');
          const plus = lv.endsWith('+');
          const want = plus ? lv.slice(0, -1) : lv;
          return !!levels?.[d] && (plus ? RANK[levels[d]] >= RANK[want] : levels[d] === want);
        }
        return !(scope in SCOPE_RANK) || SCOPE_RANK[scope] >= SCOPE_RANK[v];
      });
      continue;
    }
    if (line.trim() === ':::') { keep = true; continue; }
    if (keep) out.push(line);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// فحص كتل الباب قبل الحفظ: الخطأ يغيّر ما يصل المشارك فيُمنع الحفظ،
// والتنبيه لا يغيّره لكنه يدل على سهو. level مستوى الباب نفسه (min_level).
export function lintHandbookMd(md, level = 'beginner') {
  const out = [];
  let open = null;
  let body = 0;
  const lines = String(md || '').split('\n');
  const close = (n) => {
    if (open && !body) out.push({ line: open.line, level: 'warn', msg: 'كتلة فارغة لا محتوى فيها' });
    open = null;
  };
  lines.forEach((raw, i) => {
    const line = raw.trim();
    const n = i + 1;
    if (!line.startsWith(':::')) { if (open && line) body++; return; }
    if (line === ':::') {
      if (!open) out.push({ line: n, level: 'warn', msg: 'إغلاق ::: بلا كتلة مفتوحة قبله' });
      close(n);
      return;
    }
    const m = line.match(BLOCK_RE);
    if (!m) { out.push({ line: n, level: 'error', msg: `وسم غير معروف "${line}": الصيغ المعتمدة min= و only= و scope=` }); return; }
    if (open) out.push({ line: n, level: 'error', msg: `كتلة تبدأ قبل إغلاق كتلة السطر ${open.line}: أضف ::: قبلها، فالكتل لا تتداخل` });
    const tags = m[1].trim().split(/\s+/);
    const min = tags.find((t) => t.startsWith('min='))?.slice(4);
    const only = tags.find((t) => t.startsWith('only='))?.slice(5);
    if (min && only) out.push({ line: n, level: 'error', msg: 'لا يجتمع min= و only= في وسم واحد' });
    if (min && RANK[min] <= RANK[level] && !tags.some((t) => t.startsWith('scope=')))
      out.push({ line: n, level: 'warn', msg: `الوسم min=${min} لا يحجب شيئًا: الباب نفسه لا يظهر إلا من هذا المستوى` });
    if (only && RANK[only] < RANK[level]) out.push({ line: n, level: 'error', msg: `الوسم only=${only} لا يصل أحدًا: الباب يبدأ من مستوى أعلى` });
    if (tags.includes('scope=project')) out.push({ line: n, level: 'warn', msg: 'scope=project يصل كل النطاقات، فلا حاجة إليه' });
    open = { line: n };
    body = 0;
  });
  if (open) {
    out.push({ line: open.line, level: 'error', msg: 'كتلة لم تُغلق بـ ::: فيختفي كل ما بعدها حتى آخر الباب عمن لا تخصه' });
  }
  return out;
}

// فحص جودة الاختبار: ما يمنع ظهور السؤال خطأ، وما يجعله سهل التخمين تنبيه
export function lintQuiz(md) {
  const out = [];
  let cur = null;
  const done = () => {
    if (!cur) return;
    const { n, opts, stars, why } = cur;
    if (opts.length < 2 || !stars) out.push({ q: n, level: 'error', msg: 'لن يظهر للمشارك: يحتاج خيارين على الأقل وخيارًا صحيحًا يبدأ بـ *' });
    else {
      if (stars > 1) out.push({ q: n, level: 'error', msg: 'أكثر من خيار موسوم بـ *، والمعتمد آخرها فقط' });
      if (new Set(opts.map((o) => o.t)).size < opts.length) out.push({ q: n, level: 'error', msg: 'خياران بالنص نفسه' });
      if (opts.length < 3) out.push({ q: n, level: 'warn', msg: 'خياران فقط: نصف المشاركين يصيبون بالتخمين' });
      const last = opts.map((o) => o.ok).lastIndexOf(true);
      if (lengthCue(opts.map((o) => o.t), opts.map((_, i) => i === last))) out.push({ q: n, level: 'warn', msg: 'الخيار الصحيح أطول الخيارات بوضوح، فيُعرف بطوله لا بفهمه' });
      if (!why) out.push({ q: n, level: 'warn', msg: 'بلا "لماذا:"، فلا يتعلم المشارك من خطئه' });
    }
    cur = null;
  };
  let n = 0;
  for (const raw of String(md || '').split('\n')) {
    const line = raw.trim();
    let m;
    if (/^س\s*[:：]/.test(line)) { done(); cur = { n: ++n, opts: [], stars: 0, why: '' }; }
    else if (cur && (m = line.match(/^([-*])\s+(.+)$/))) { cur.opts.push({ t: m[2].trim(), ok: m[1] === '*' }); if (m[1] === '*') cur.stars++; }
    else if (cur && /^لماذا\s*[:：]\s*\S/.test(line)) cur.why = line;
  }
  done();
  return out;
}

// خلط خيارات الاختبار بترتيب ثابت لكل مشارك وباب، فلا يدل موضع الخيار
// على صحته. الخادم يعرض ويصحح بالترتيب نفسه، فالإجابة رقم في القائمة المعروضة.
export function shuffleQuiz(quiz, seed) {
  return quiz.map((q, i) => {
    const order = seededShuffle(q.options.map((_, k) => k), `${seed}:${i}`);
    return { ...q, options: order.map((k) => q.options[k]), answer: order.indexOf(q.answer) };
  });
}

// ── الكتاب التفاعلي: الاختبارات والنقاط ──
// صيغة الاختبار في quiz_md:
//   س: نص السؤال
//   - خيار
//   * الخيار الصحيح
//   لماذا: شرح يظهر بعد الإجابة
// أسئلة الباب كما تخص المشارك: كتل المستوى والنطاق نفسها التي تصفّي المتن
/** @param {any} md @param {any} level @param {string|null} [scope] */
export const quizFor = (md, level, scope = null) => parseQuiz(filterHandbookMd(md, level, scope));

export function parseQuiz(md) {
  const qs = [];
  let cur = null;
  for (const raw of String(md || '').split('\n')) {
    const line = raw.trim();
    let m;
    if ((m = line.match(/^س\s*[:：]\s*(.+)$/))) { cur = { q: m[1].trim(), options: [], answer: -1, why: '' }; qs.push(cur); }
    else if (cur && (m = line.match(/^([-*])\s+(.+)$/))) {
      if (m[1] === '*') cur.answer = cur.options.length;
      cur.options.push(m[2].trim());
    } else if (cur && (m = line.match(/^لماذا\s*[:：]\s*(.+)$/))) cur.why = m[1].trim();
  }
  return qs.filter((q) => q.options.length >= 2 && q.answer >= 0);
}

// أوزان النقاط (تصور المرحلة 3 §5.3، اعتمده المالك 2026-11-26): التطبيق يُكافأ أكثر من الإجابة الصحيحة.
// السريان من تاريخ الإطلاق بطبيعة الحفظ: النقاط تُخزن عند الكسب (points_ledger) فالمكتسب قبله لا يتغير.
// الأوزان السابقة للتراجع بثابت واحد: { chapter: 10, perCorrect: 5, reflection: 5, reflectionApplied: 0 }
// reflectionApplied: إضافة لمن أجاب عن «أين ستطبقه؟» بموقف من عمله وفعل، مع تأمل له معنى
// commitment وcommitmentReview: التزام ما بعد الورشة عند كتابته وعند مراجعته بأي نتيجة (المرحلة 3.2)
export const POINTS = { chapter: 10, perCorrect: 3, reflection: 10, reflectionApplied: 5, commitment: 10, commitmentReview: 15 };
export const POINTS_SINCE = '2026-11-26';

// يصحح إجابات المشارك ويعيد النتيجة بلا كشف الإجابات قبل الإرسال
export function gradeQuiz(quiz, answers) {
  const list = Array.isArray(answers) ? answers : [];
  const results = quiz.map((q, i) => ({ correct: Number(list[i]) === q.answer, answer: q.answer, why: q.why }));
  return { score: results.filter((r) => r.correct).length, total: quiz.length, results };
}

// نص له معنى: طول أدنى وعدد كلمات أدنى مختلفة. يسد «حرف واحد» و«عشرون حرفًا عشوائيًا» دون أن يحكم على المضمون
// (جودة المدخلات، تصور 2026-11-13). قاعدة واحدة للتأمل في الكتاب ولحقول النماذج النصية الطويلة.
export const REFLECTION_MIN = { chars: 20, words: 4 };
export const TEXTAREA_MIN = { chars: 15, words: 3 };
export function meaningful(text, { chars, words }) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (t.length < chars) return false;
  return new Set(t.split(' ').filter((w) => w.length > 1)).size >= words;
}

// apply: جواب السؤال الموجه «أين ستطبقه؟». المكافأة الإضافية بوجود موقف وفعل لا بالطول، فحده حد حقول النماذج
/** @param {number} score @param {any} reflection @param {any} [apply] */
export function chapterPoints(score, reflection, apply = null) {
  if (!meaningful(reflection, REFLECTION_MIN)) return POINTS.chapter + score * POINTS.perCorrect;
  return POINTS.chapter + score * POINTS.perCorrect + POINTS.reflection + (meaningful(apply, TEXTAREA_MIN) ? POINTS.reflectionApplied : 0);
}

// ألقاب التقدم بحسب مجموع النقاط
export const RANKS = [
  { min: 0, title: 'مستكشف' },
  { min: 75, title: 'ممارس' },
  { min: 200, title: 'متمكّن' },
  { min: 400, title: 'قائد أثر' },
  { min: 650, title: 'سفير الأثر' },
];
export function rankFor(points) {
  const i = RANKS.reduce((a, r, j) => (points >= r.min ? j : a), 0);
  const next = RANKS[i + 1] || null;
  return { title: RANKS[i].title, index: i, next: next ? { title: next.title, at: next.min, left: next.min - points } : null };
}

// النماذج التعليمية المتاحة بمستوى المشارك في كل بُعد
// scope: نطاق عمل المشارك (participants.work_scope). النموذج المخصص لنطاقات
// بعينها (scopes) لا يظهر لغيرها، ومن لم يحدد نطاقه يُعامل معاملة المشروع.
const scopeOk = (scopes, scope) => !(scopes || []).length || scopes.includes(scope || 'project');
// kept: معرّفات نماذج كتب فيها المشارك (answeredModels). قاعدة «لا فقد» (مصفوفة الوثيقة بحسب المستوى، 2026-11-24):
// الفصل الذي رُفع مستواه بعد أن كتب فيه المشارك يبقى ظاهرًا له وفي وثيقته، وحقوله كلها غير مطلوبة (keptModel).
/** @param {any[]} models @param {Record<string, string>} levels @param {string|null} [scope] @param {Set<string>|null} [kept] */
export function modelsFor(models, levels, scope = null, kept = null) {
  return models
    .filter((m) => m.active !== false && levels[m.dimension] && scopeOk(m.scopes, scope)
      && (RANK[levels[m.dimension]] >= RANK[m.min_level] || !!kept?.has(m.id)))
    .sort((a, b) => DIMENSIONS.indexOf(a.dimension) - DIMENSIONS.indexOf(b.dimension) || a.sort - b.sort);
}
// النموذج ظاهر للمشارك بقاعدة «لا فقد» وحدها، لا بمستواه
export const keptModel = (/** @type {any} */ m, /** @type {Record<string, string>} */ levels) => !(levels?.[m.dimension] && RANK[levels[m.dimension]] >= RANK[m.min_level]);
// قيمة كتبها المشارك فعلًا: نص غير فارغ، أو جدول فيه خلية واحدة مكتوبة على الأقل
export const hasAnswer = (/** @type {any} */ v) => (Array.isArray(v)
  ? v.some((r) => (Array.isArray(r) ? r : [r]).some((c) => String(c ?? '').trim()))
  : v != null && typeof v === 'object' ? Object.values(v).some(hasAnswer) : !!String(v ?? '').trim());
// النماذج التي كتب فيها المشارك شيئًا، من صفوف model_submissions
export const answeredModels = (/** @type {any[]} */ subs) => new Set((subs || [])
  .filter((s) => s?.answers && typeof s.answers === 'object' && Object.values(s.answers).some(hasAnswer)).map((s) => s.model_id));

// ما يُربط به حقل: اسم المبادرة، والهدف الأكبر من بطاقتها (charterBinds في capstone.js)
export const BIND_KINDS = Object.freeze(['initiative', 'objective']);
// حقول النموذج كما تخص المشارك: الحقل قد يُطلب من مستوى أعلى (min_level)
// أو لنطاقات بعينها (scopes)، فيتعمق النموذج نفسه مع المستوى والنطاق دون
// نسخ نموذج لكل حالة. level: مستوى المشارك في بُعد النموذج.
// primary: بُعد النموذج هو محور الأولوية في مسار المشارك، فتظهر حقول التعمق (track).
// min_rows_beginner: أقل صفوف الجدول للتأسيسي حين يكون أخف من غيره.
// الإلزام: required !== false كما كان. وحقل مخزّن required: false يصير مطلوبًا بأحد شرطين (مصفوفة الوثيقة بحسب المستوى):
//   required_from: من هذا المستوى فأعلى (كان مطلوبًا للاحترافي وحده قبل أن يُفتح فصله لمن دونه)
//   required_after: لمن اعتُمد مساره في هذا الوقت أو بعده (since)، فلا يُطلب ممن بدأ قبل الترحيل ولا تنخفض جاهزيته.
// والتخزين required: false مقصود: الدوال الأقدم تقرأ الحقل اختياريًا، فالتراجع عن الدوال لا يُنقص جاهزية أحد.
// answers: إجابات المشارك. قاعدة «لا فقد»: حقل رُفع مستواه عن مستوى المشارك وقد كتب فيه يبقى ظاهرًا
// وفي وثيقته، غير مطلوب (kept)، فلا يحذفه الحفظ التالي (cleanAnswers يقلّم إلى الحقول الظاهرة).
// kept: الفصل كله ظاهر بهذه القاعدة (keptModel)، فلا يُطلب منه شيء.
// since: أول اعتماد لمسار المشارك (approvalOf). بلا قيمة يُعامل معاملة من بدأ قبل (الأسلم لجاهزيته).
/** @param {any[]} fields @param {any} level @param {any} [scope] @param {boolean} [primary] @param {any} [answers] @param {boolean} [kept] @param {string | null} [since] */
export function fieldsFor(fields, level, scope = null, primary = false, answers = null, kept = false, since = null) {
  const a = answers && typeof answers === 'object' ? answers : null;
  const out = [];
  for (const f of fields || []) {
    if (!scopeOk(f.scopes, scope)) continue;
    // سؤال تعمق المسار لمحور الأولوية، ومن كتب فيه ثم تغيّر محوره يبقى ظاهرًا له غير مطلوب («لا فقد»)
    const offTrack = !!f.track && !primary;
    // only_beginner: للتأسيسي وحده (نوع المبادرة، م6)، ومن كتب فيه ثم تغيّر مستواه يبقى ظاهرًا له غير مطلوب («لا فقد»)
    const byLevel = (!f.min_level || RANK[level] >= RANK[f.min_level]) && (!f.only_beginner || level === 'beginner');
    if ((!byLevel || offTrack) && !(a && hasAnswer(a[f.key]))) continue;
    let g = f.min_rows_beginner && level === 'beginner' ? { ...f, min_rows: f.min_rows_beginner } : f;
    if (level === 'beginner' && f.type === 'table') g = beginnerColumns(g, a ? a[f.key] : null);
    // عنوان سؤالًا مباشرًا وتلميح بلغة بسيطة للتأسيسي (label_beginner وhint_beginner، تخفيف المبادرة، المرحلة 3)
    if (level === 'beginner' && (f.label_beginner || f.hint_beginner)) g = { ...g, ...(f.label_beginner ? { label: f.label_beginner } : {}), ...(f.hint_beginner ? { hint: f.hint_beginner } : {}) };
    if (!byLevel || offTrack) g = { ...g, required: false, kept: true, ...(offTrack ? { hint: null } : {}) };   // تلميحه يقول إنه محور أولويته، ولم يعد كذلك
    // kept_req: كان مطلوبًا في الفصل لولا قاعدة «لا فقد»، فيُحسب الفصل مكتملًا في الجاهزية إن اكتمل به (sectionState)
    // optional-exempt: حقول نموذج لا أنشطة
    else if (kept) g = { ...g, required: false, ...(f.required !== false ? { kept_req: true } : {}) };
    // optional-exempt: حقول نموذج لا أنشطة
    else if (f.required === false && ((f.required_from && RANK[level] >= RANK[f.required_from])
      || (f.required_after && since && Date.parse(since) >= Date.parse(f.required_after)))) g = { ...g, required: true };
    // نواة التأسيسي (تصور الوثيقة الموحد 4.2، م3): لمن اعتُمد مساره تأسيسيًا بعد الترحيل وحده (since)، فمن بدأ قبله يبقى كما كان
    //   deepen_after: الحقل خارج النواة، ظاهر تحت «تعمّق إن شئت» غير مطلوب (deepen)
    //   bind_beginner + bind_after: الحقل يُقرأ من البطاقة (bind) فلا يُكتب مرتين، كالهدف من «الهدف الأكبر»
    //   hide_beginner_after: الحقل يُخفى من الفصل (مصدره فصل آخر، كمشغّل الحل في الاستدامة)، إلا لمن كتب فيه («لا فقد») فيبقى غير مطلوب
    if (byLevel && !kept && level === 'beginner' && since) {
      const after = (/** @type {any} */ t) => typeof t === 'string' && Date.parse(since) >= Date.parse(t);
      if (after(f.hide_beginner_after)) {
        if (!(a && hasAnswer(a[f.key]))) continue;
        g = { ...g, required: false, kept: true };
      }
      if (after(f.deepen_after)) g = { ...g, required: false, deepen: true };
      if (BIND_KINDS.includes(f.bind_beginner) && after(f.bind_after)) g = { ...g, bind: f.bind_beginner };
    }
    out.push(g);
  }
  return out;
}

// ── تقدير زمن الفصل من حقوله الظاهرة المطلوبة (تصور تخفيف المبادرة للتأسيسي §5 البند 9): مصدر واحد للخط والواجهة ──
// دقائق لكل نوع، معايرة على تجربة سفراء الكاملة (2026-11-26): حقل قصير 3، ونص طويل 8، واختيار 1، وخانة جدول 1.2،
// ويُضاف الربع للمراجعة والعودة بعد ملاحظات المستشار. الخانة: أعمدة المشارك المطلوبة (columns_beginner) × أقل صفوفه
export const WORK_MINUTES = Object.freeze({ text: 3, textarea: 8, select: 1, cell: 1.2, review: 1.25 });
/** @param {any[]} fields حقول المشارك كما تعيدها fieldsFor */
export function workMinutes(fields) {
  let m = 0;
  for (const f of fields || []) {
    // optional-exempt: حقل نموذج لا نشاط
    if (f.required === false || f.bind) continue;
    if (f.type === 'table') m += reqColumns(f).length * (f.min_rows || 1) * WORK_MINUTES.cell;
    else m += WORK_MINUTES[f.type] ?? WORK_MINUTES.textarea;
  }
  return Math.round(m * WORK_MINUTES.review);
}

// ── أعمدة الجدول بالمستوى (تصور تخفيف المبادرة للتأسيسي §5، اعتمده المالك 2026-11-26) ──
// columns_beginner: مواضع الأعمدة الظاهرة للتأسيسي في الصف المخزن، وlabels_beginner: عناوينها بلغة بسيطة بالترتيب نفسه.
// الصف المخزن لا يتغير: الأعمدة المخفية تبقى في مكانها، فيقرأ المستشار والإدارة والوثيقة الإجابة نفسها.
// cols_req: المطلوب (يُحسب في الجاهزية والفحوص وتقدير الزمن)، وcols_view: الظاهر، وهو المطلوب ومعه كل عمود مخفي
// كتب فيه المشارك (قاعدة «لا فقد»: يبقى ظاهرًا وفي وثيقته غير مطلوب). col_labels: عنوان كل عمود للعرض وحده،
// والفحوص تقرأ الأعمدة بأسمائها المخزنة. key_col: عمود موضوع الصف (أول المطلوب)، به يُعد الصف مكتوبًا
export function validBeginnerColumns(f) {
  const n = (f?.columns || []).length;
  const idx = Array.isArray(f?.columns_beginner) ? [...new Set(f.columns_beginner.map(Number))].filter((i) => Number.isInteger(i) && i >= 0 && i < n).sort((x, y) => x - y) : [];
  // كل الأعمدة مقبولة أيضًا: الجدول يبقى كاملًا للتأسيسي بعناوين أبسط (labels_beginner)
  return idx.length ? idx : null;
}
/** @param {any} f @param {any} value */
export function beginnerColumns(f, value) {
  const req = validBeginnerColumns(f);
  if (!req) return f;
  const rows = Array.isArray(value) ? value : [];
  const written = (f.columns || []).map((_, i) => i).filter((i) => !req.includes(i) && rows.some((r) => Array.isArray(r) && String(r[i] ?? '').trim()));
  const labels = Array.isArray(f.labels_beginner) ? f.labels_beginner : [];
  const order = (Array.isArray(f.columns_beginner) ? f.columns_beginner.map(Number) : []).filter((i) => req.includes(i));
  const col_labels = (f.columns || []).map((c, i) => { const j = order.indexOf(i); return j >= 0 && String(labels[j] || '').trim() ? String(labels[j]).trim() : c; });
  return { ...f, cols_req: req, cols_view: [...req, ...written].sort((x, y) => x - y), col_labels, key_col: req[0] };
}
/** الجدول كما يراه المشارك: { columns, rows } بأعمدته الظاهرة وعناوينها، للوثيقة والطباعة ولوحات المستشار والإدارة */
export function viewTable(f, rows) {
  const v = Array.isArray(f?.cols_view) ? f.cols_view : null;
  const list = Array.isArray(rows) ? rows : rows ?? null;
  if (!v) return { columns: f?.columns || null, rows: list };
  // columns: الأسماء المخزنة (تقرؤها الفحوص والرسوم والتنظيف بدلالتها)، وlabels: عناوين العرض
  const columns = v.map((i) => f.columns[i]), labels = v.map((i) => f.col_labels?.[i] ?? f.columns[i]);
  return { columns, ...(labels.some((l, i) => l !== columns[i]) ? { labels } : {}), rows: Array.isArray(list) ? list.map((r) => (Array.isArray(r) ? v.map((i) => r[i] ?? '') : r)) : list };
}

// يتحقق من اكتمال النموذج قبل التسليم؛ يعيد قائمة بالحقول الناقصة
// اكتمال الحقل: قاعدة واحدة يقرؤها الخادم عند التسليم والواجهة في شريط التقدم
// أعمدة الجدول المطلوبة من المشارك (مواضعها في الصف المخزن): كلها، أو ما تحدده fieldsFor لمستواه (cols_req)
export const reqColumns = (/** @type {any} */ f) => (Array.isArray(f?.cols_req) ? f.cols_req : (f?.columns || []).map((/** @type {any} */ _, /** @type {number} */ i) => i));
// الصف المكتوب: عمود موضوعه غير فارغ (الأول، أو key_col للتأسيسي حين يُخفى الأول)
export const tableRows = (v, k = 0) => (Array.isArray(v) ? v : []).filter((r) => Array.isArray(r) && String(r[k] || '').trim());
export function fieldFilled(f, v) {
  if (f.type === 'table') return tableRows(v, f.key_col || 0).length >= (f.min_rows || 1);
  // الحقل النصي الطويل يكتمل بجملة لها معنى، لا بحرف (TEXTAREA_MIN). القصير والاختيار كما كانا
  return f.type === 'textarea' ? meaningful(v, TEXTAREA_MIN) : !!String(v ?? '').trim();
}
export function missingFields(fields, answers) {
  return missingFieldsOf(fields, answers).map((x) => x.label);
}
/** الحقول الناقصة بمفاتيحها وأسمائها معًا ({ key, label })، بالترتيب نفسه: المفتاح يقود القفزة إلى موضع الحقل
 *  (sec-<فصل>-<مفتاح>) فلا يلتبس حقلان يبدأ اسماهما بالبادئة نفسها @param {any[]} fields @param {any} answers */
export function missingFieldsOf(fields, answers) {
  const a = answers && typeof answers === 'object' ? answers : {};
  const missing = [];
  for (const f of fields || []) {
    // optional-exempt: حقل نموذج لا نشاط
    if (f.required === false || fieldFilled(f, a[f.key])) continue;
    missing.push({ key: f.key ?? null, label: f.type === 'table' ? `${f.label}: ${f.min_rows || 1} صفوف على الأقل`
      : f.type === 'textarea' && String(a[f.key] ?? '').trim() ? `${f.label}: اكتب جملة كاملة على الأقل` : f.label });
  }
  return missing;
}

// يقلّم إجابات النموذج إلى حقوله فقط وبأطوال معقولة
export function cleanAnswers(fields, answers) {
  const a = answers && typeof answers === 'object' ? answers : {};
  const out = {};
  for (const f of fields || []) {
    const v = a[f.key];
    if (f.type === 'table') {
      const cols = (f.columns || []).length || 1;
      out[f.key] = (Array.isArray(v) ? v : []).slice(0, 40)
        .map((r) => Array.from({ length: cols }, (_, i) => String((Array.isArray(r) ? r[i] : '') ?? '').slice(0, 600)));
    } else if (f.type === 'select') out[f.key] = (f.options || []).includes(v) ? v : '';
    else out[f.key] = String(v ?? '').slice(0, f.type === 'textarea' ? 4000 : 300);
  }
  return out;
}

// ── منسق الجهة ──
// صلاحيات العرض الافتراضية: بلا درجات ولا وسائل تواصل، والتصدير مسموح
export const COORD_DEFAULTS = { list: true, scores: false, contact: false, activity: false, export: true };
// team: «فريق البرنامج» (أسماء الخبراء وأدوارهم، بلا وسائل تواصل)، مفتاح في JSON الصلاحيات نفسه بلا ترحيل (قرار المالك 2026-11-11).
// صلاحية أُضيفت بعد إنشاء حسابات قائمة: إن لم تُحفظ صراحة فافتراضها من القالب (مفعّلة إلا لقالب الموارد البشرية)
export function coordPermissions(p, template) {
  const x = p && typeof p === 'object' ? p : {};
  return { list: x.list !== false, scores: x.scores === true, contact: x.contact === true, activity: x.activity === true, export: x.export !== false,
    team: 'team' in x ? x.team === true : template !== 'hr',
    // اطلاع المسؤول على مبادرات جهته بكل حالاتها (قرار المالك 2026-12-02): إذن فردي من الإدارة، مطفأ للحسابات القائمة.
    // clean_download: تحميل الوثيقة بلا وسم حالتها، بإذن الإدارة وحده
    initiatives: x.initiatives === true, clean_download: x.clean_download === true,
    // initiative_stats: إحصائيات مبادرات الجهة مجمّعة بلا أسماء (قرار المالك 2026-12-09)، إذن فردي مطفأ للحسابات القائمة
    initiative_stats: x.initiative_stats === true };
}
/** مصدر واحد: يرى المسؤول وثائق جهته غير المعتمدة ويحمّلها بإذني «القائمة» و«المبادرات» معًا (اللوحة والعرض والتحميل) */
export const coordSeesAllStates = (perms) => !!(perms && perms.list && perms.initiatives);
// قوالب المطّلعين: نقطة بداية تُضبط بعدها كل صلاحية وحدها (القالب «مخصّص» حين تختلف عنه)
export const COORD_TEMPLATES = {
  executive: { list: false, scores: false, contact: false, activity: false, export: false, team: true },
  program: { list: true, scores: false, contact: false, activity: true, export: true, team: true, initiatives: true, initiative_stats: true },
  hr: { list: true, scores: false, contact: true, activity: false, export: true, team: false },
};
export function templateOf(perms) {
  const p = coordPermissions(perms);
  // حساب قائم قبل صلاحية الفريق لا يصير «مخصّصًا» لغيابها: افتراضها يتبع قالبه
  const saved = (k) => !!perms && typeof perms === 'object' && k in perms;
  // وكذلك صلاحيتا المبادرات وإحصائياتها بعد إضافتهما: غير المحفوظة لا تجعل الحساب القائم «مخصّصًا». والصلاحية خارج القالب مطفأة فيه
  const late = ['team', 'initiatives', 'initiative_stats'];
  return Object.keys(COORD_TEMPLATES).find((k) => Object.entries({ initiatives: false, clean_download: false, initiative_stats: false, ...COORD_TEMPLATES[k] }).every(([x, v]) => (late.includes(x) && !saved(x)) || p[x] === v)) || 'custom';
}
// المطّلع نافذ ما لم يُوقف أو تنتهِ مدته أو تتوقف جهته
export const viewerActive = (c, now = Date.now()) => !!c && c.status !== 'suspended' && (!c.expires_at || Date.parse(c.expires_at) > now)
  && c.organizations?.status !== 'inactive';
// حالة وصول الجهة إلى منسقها، لقائمة الجهات في الإدارة: نشط دخل، أو دُعي ولم يدخل، أو حسابه موقوف أو منتهٍ،
// أو بريد جهة اتصال بلا حساب فلم تصله دعوة (حالة «سفراء» 2026-11-10)، أو بلا منسق
export function orgAccessState(org, coords, now = Date.now()) {
  const live = (coords || []).filter((c) => viewerActive({ ...c, organizations: org }, now));
  if (live.some((c) => c.last_login_at)) return { state: 'active', n: live.length };
  if (live.length) {
    const c = [...live].sort((x, y) => String(y.invited_at || '').localeCompare(String(x.invited_at || '')))[0];
    return { state: 'invited', n: live.length, id: c.id, email: c.email, invited_at: c.invited_at || null };
  }
  if ((coords || []).length) return { state: 'lapsed', n: coords.length };
  return { state: org?.contact_email ? 'contact' : 'none', email: org?.contact_email || null };
}
// ما يعرفه المشارك عن اطلاع جهته: اتحاد صلاحيات المطّلعين النافذين، وعددهم
export function orgVisibility(viewers, now = Date.now()) {
  const live = (viewers || []).filter((c) => viewerActive(c, now));
  const any = (k) => live.some((c) => coordPermissions(c.permissions)[k]);
  return { viewers: live.length, list: any('list'), activity: any('activity'), contact: any('contact'), scores: any('scores'), export: any('export') };
}
// أقل عدد تُعرض له أرقام مجمّعة عن مشاركين: دونه يكشف المتوسط درجة الفرد
export const MIN_COHORT = 5;
// التفصيل بجانب رقم الكل يكشف بالطرح أي مجموعة صغيرة ولو حُذفت من الرد: فلا يُفصل إلا إن كانت كل مجموعة، ومنها من لا دفعة
// ظاهرة له، فارغة أو بلغت الحد الأدنى
/** @param {number[]} sizes */
export const splitSafe = (sizes) => sizes.every((n) => !n || n >= MIN_COHORT);

// المنسحب والموقوف خارج البرنامج: لا مرحلة جارية له في لوحة الجهة ولا موضع في خريطة رحلتها،
// فتظهر حالته لا آخر مرحلة كان فيها (تدقيق الجاهزية 2026-11-11، org-1: كان المنسحب يظهر «في التدريب»)
export const OUT_OF_PROGRAM = ['withdrawn', 'suspended'];
export const inProgram = (status) => !OUT_OF_PROGRAM.includes(status);
// حالة المشارك بعد اعتماد مستواه: من ينتظر الاعتماد أو قبله يصير «معتمد المستوى». ومن تجاوزه (في البرنامج أو أنهاه)
// أو خرج منه (موقوف أو منسحب) تبقى حالته: إعادة اعتماد المستوى لا ترجعه ولا تعيده إلى البرنامج (تدقيق الرحلة 2026-11-14)
export const BEFORE_PLACEMENT = ['registered', 'profiled', 'assessing', 'pending_approval'];
export const statusAfterApprove = (current) => (!current || BEFORE_PLACEMENT.includes(current) ? 'placed' : null);

// ── حالة البرنامج المحسوبة (فجوة الحالة 2026-12-01، المرحلتان 2 و3): تُشتق من الوقائع ولا تُخزَّن ──
// الحالة المخزنة لا تتجاوز «معتمد المستوى» إلا بقرار يدوي أو اعتماد ختامي، فلا تُقرأ وحدها لسؤال «من في البرنامج».
// المصدر الواحد: الإلحاق والدفعة وتاريخ بدئها والتقييم الختامي المعتمد. لا تكتب شيئًا ولا تغيّر الحالة المخزنة.
export const APPROVED_STATUSES = ['placed', 'enrolled', 'completed'];
/** تقييم ختامي ناجح معتمد: { status: 'approved', decision } أو { passed: true }. التعريف الواحد في pass.js (finalPasses) */
export const finalPassed = (f) => finalPasses(f);
const dayOf = (d) => String(d || '').slice(0, 10);
/** دفعة بدأت: الافتراضية، أو بلا تاريخ بدء، أو حلّ تاريخ بدئها */
export const cohortStarted = (c, today) => !!c && (!!c.is_default || !c.starts_on || dayOf(c.starts_on) <= dayOf(today));
/** إلحاق نشط (غير منسحب) في دفعة بدأت */
export function startedEnrollment(enrollments = [], cohorts = [], today = new Date().toISOString()) {
  const byId = new Map((cohorts || []).map((c) => [c.id, c]));
  return (enrollments || []).some((e) => e && e.status !== 'withdrawn' && cohortStarted(byId.get(e.cohort_id), today));
}
/**
 * حالة البرنامج المحسوبة: out (موقوف أو منسحب) | before (قبل اعتماد المستوى) | completed (أنهى البرنامج)
 * | in_program (معتمد فأعلى وله إلحاق نشط في دفعة بدأت) | approved (اعتُمد ولم تبدأ دفعته)
 * @param {{ status?: string }} p @param {any[]} enrollments @param {any[]} cohorts @param {any} finalResult @param {string} [today]
 */
export function programState(p, enrollments = [], cohorts = [], finalResult = null, today = new Date().toISOString()) {
  const s = p?.status;
  if (OUT_OF_PROGRAM.includes(s)) return 'out';
  if (!APPROVED_STATUSES.includes(s)) return 'before';
  if (s === 'completed' || finalPassed(finalResult)) return 'completed';
  return startedEnrollment(enrollments, cohorts, today) ? 'in_program' : 'approved';
}
/** استحقاق الأدوات: معتمد المستوى فأعلى، وله إلحاق نشط في دفعة بدأت. الموقوف والمنسحب خارجها */
export function toolsEligible(p, enrollments = [], cohorts = [], today = new Date().toISOString()) {
  return APPROVED_STATUSES.includes(p?.status) && startedEnrollment(enrollments, cohorts, today);
}
/** عدّ الحالات المحسوبة لمجموعة مشاركين. enrBy: Map معرّف المشارك ← إلحاقاته، finalBy: Map ← تقييمه الختامي */
export function programStateCounts(rows = [], enrBy = new Map(), cohorts = [], finalBy = new Map(), today = new Date().toISOString()) {
  const out = { before: 0, approved: 0, in_program: 0, completed: 0, out: 0 };
  for (const p of rows || []) out[programState(p, enrBy.get(p.id) || [], cohorts, finalBy.get(p.id) || null, today)]++;
  return out;
}

// ما يراه المنسق من المشارك: الاسم والمسمى والمرحلة ونسبة الإنجاز دائمًا،
// والنشاط (آخر دخول) والتواصل والدرجات فقط إن سمح المدير. لا شيء غيرها يخرج من الخادم.
export function coordParticipant(p, perms) {
  if (!perms.list) return null;   // راعٍ تنفيذي: أرقام مجمّعة فقط، بلا أسماء
  const out = {
    id: p.id, full_name: p.full_name, job_title: p.job_title || null, status: p.status, approved: !!p.approved,
    progress: Number.isFinite(p.progress) ? p.progress : 0, created_at: p.created_at,
    // المرحلة الجارية في رحلته كما يراها هو (8.2)، والحالة الإدارية تبقى للتصفية.
    // ولمن خرج من البرنامج لا مرحلة، فتعرض اللوحة وملف Excel حالته كما يعرضها التقرير المطبوع
    stage: inProgram(p.status) ? p.stage || null : null,
  };
  // من يسير في مرحلتين معًا (التوازي 2): المرحلتان باسميهما للمرشّح، والمسار المستمر الجاري بجانبهما. برنامج بلا توازٍ ولا مسار لا يضيف شيئًا
  if (inProgram(p.status) && Array.isArray(p.stages) && p.stages.length > 1) out.stages = p.stages;
  if (inProgram(p.status) && Array.isArray(p.tracks) && p.tracks.length) out.tracks = p.tracks;
  // «شروط الشهادة X من Y» (توحيد التقدم، المرحلة 5): من passChecklist نفسها. فيها حكم مشتق من درجة الوثيقة،
  // فتخرج بصلاحية المستويات وحدها، ولمن يشارك جهته فقط (dashboardFor لا يحسبها لغيره، D18)
  if (perms.scores && inProgram(p.status) && p.pass_tally) out.pass_tally = p.pass_tally;
  if (perms.activity) out.last_login_at = p.last_login_at || null;
  if (perms.contact) { out.email = p.email || null; out.phone = p.phone || null; }
  // D18: المسار مشتق من المستويات الثلاثة (مفتاحه وملف تعريفه)، فيخرج معها وحدها:
  // صلاحية المستويات للمنسق وموافقة المشارك (dashboardFor يجعل levels فارغة بلا موافقة)
  if (perms.scores) {
    out.levels = p.levels || null;
    if (p.levels) { out.track = p.track || null; out.track_title = p.track_title || null; }
  }
  return out;
}

// مفتاح أسبوع ISO لمنع إرسال التقرير الأسبوعي مرتين
export function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - y0) / 864e5 + 1) / 7)).padStart(2, '0')}`;
}

// ════════════════════════════════════════════════════════════════
// الأنشطة الموثقة: قراءة، فيديو، ورشة حضورية، جلسات توجيه
// ════════════════════════════════════════════════════════════════
// المتطلب من هذه الأنواع لا يكتمل بنقرة؛ يحسمه دليل يجمعه النظام.
// تجاوز يدوي من المستشار (participant_requirements.status = done) يبقى ممكنًا.
export const VERIFIED_KINDS = ['reading', 'video', 'workshop', 'coaching', 'curriculum', 'model', 'capstone', 'lab'];

// متطلب «أداة من المختبر»: يكتمل من محاولات المشارك في الأداة نفسها، لا بنقرة.
//   mastery   أفضل محاولة منتهية تبلغ عتبة الإتقان (70%)، كنقاط الأداة
//   finished  إنهاء محاولة واحدة أيًا كانت نتيجتها
//   spaced    محاولة استرجاع: محاولة منتهية بعد الأولى بأسبوعين على الأقل (التكرار المتباعد)
export const LAB_ACCEPT_AR = { mastery: `بلوغ الإتقان (${LAB_MASTERY}%) في أفضل محاولة`, finished: 'إنهاء محاولة واحدة', spaced: 'محاولة ثانية بعد أسبوعين على الأقل من الأولى' };
export const LAB_SPACED_DAYS = 14;
// labs: أدوات المختبر بمفاتيحها { item_id, title, active, attempts, best, first_at, last_at }. الغائبة أو الموقوفة لا تحبس مرحلتها.
// labs = null: تعذرت قراءة الأداة أو المحاولات، فالحالة مجهولة: لا يكتمل المتطلب بها (يفشل مغلقًا) ويُعرض أنها تعذرت
export function labStatus(c, labs) {
  const key = c?.lab_key || null;
  if (labs === null) return { type: 'lab', done: false, unavailable: true, lab_key: key };
  const s = key ? labs?.[key] : null;
  if (!s || s.active === false) return { type: 'lab', done: true, na: true, lab_key: key };
  const accept = c.accept in LAB_ACCEPT_AR ? c.accept : 'mastery';
  const attempts = Number(s.attempts) || 0;
  const done = accept === 'finished' ? attempts > 0
    : accept === 'spaced' ? attempts > 1 && !!s.first_at && !!s.last_at && Date.parse(s.last_at) - Date.parse(s.first_at) >= LAB_SPACED_DAYS * 864e5
      : (s.best ?? -1) >= LAB_MASTERY;
  return { type: 'lab', done, lab_key: key, item_id: s.item_id, title: s.title || null, attempts, best: s.best ?? null, accept, mastery: LAB_MASTERY, first_at: s.first_at || null };
}

// أسئلة الاستبانة من إعدادها: سطر لكل سؤال؛ «(نص)» في أوله سؤال مفتوح، و«(نص اختياري)» مفتوح لا يُلزم،
// وما عداه تقدير من 1 إلى 5. المصدر الواحد للأسئلة للواجهة والخادم معًا.
// سطور الأسئلة كما تُقرأ وكما تُحفظ (cleanConfig): بلا فراغات ولا سطور فارغة، وعشرون سؤالًا أقصى
export const SURVEY_MAX = 20;
const allSurveyLines = (config) => String(config?.questions || '').split('\n').map((l) => l.trim()).filter(Boolean);
const surveyLines = (config) => allSurveyLines(config).slice(0, SURVEY_MAX);
export function surveyQuestions(config) {
  return surveyLines(config).map((line, i) => {
    const m = line.match(/^\((نص(?: اختياري)?)\)\s*(.+)$/);
    return m ? { key: `q${i + 1}`, label: m[2], type: 'text', required: m[1] === 'نص' } : { key: `q${i + 1}`, label: line, type: 'rating', required: true };
  });
}
export function cleanSurvey(config, raw) {
  const out = {};
  for (const q of surveyQuestions(config)) {
    const v = raw?.[q.key];
    if (q.type === 'rating') {
      const n = Math.round(Number(v));
      // optional-exempt: سؤال استبانة لا نشاط
      if (n >= 1 && n <= 5) out[q.key] = n; else if (q.required) return { error: `أجب عن: ${q.label}` };
    } else {
      const t = String(v ?? '').trim().slice(0, 2000);
      // optional-exempt: سؤال استبانة لا نشاط
      if (t) out[q.key] = t; else if (q.required) return { error: `أجب عن: ${q.label}` };
    }
  }
  return { answers: out };
}
// تجميع استبانة لدفعة (رد الفعل، كيركباتريك المستوى 1): لكل سؤال تقدير عدده ومتوسطه من 5 وتوزيعه
// ونسبة أعلى تقديرين، ولكل سؤال نص إجاباته كما كُتبت. لا يُحكم بها على الأفراد.
// دون MIN_COHORT إجابات لا متوسط ولا نص، في الاستبانة كلها وفي كل سؤال وحده: عدد صغير يدل على صاحبه. والنصوص بترتيب هجائي
// لا بترتيب أصحابها، فلا تُجمع إجابتا سؤالين لشخص واحد
// groups: إجابات كل جهة حين تُقرأ خلاصة جهة وحدها. جهة أجاب منها أقل من الحد تُكشف بطرح غيرها من خلاصة الكل، فلا يُفصل (splitSafe)
/** @param {any} config @param {any[]} answersList @param {any[][]|null} [groups] */
export function surveySummary(config, answersList, groups = null) {
  const parts = groups?.map((g) => g.filter((a) => a && typeof a === 'object'));
  const alone = (count) => !!parts && !splitSafe(parts.map(count));
  const rows = (answersList || []).filter((a) => a && typeof a === 'object');
  if (rows.length < MIN_COHORT) return { n: rows.length, min: MIN_COHORT, questions: [] };
  if (alone((g) => g.length)) return { n: rows.length, min: MIN_COHORT, split: true, questions: [] };
  return {
    n: rows.length,
    questions: surveyQuestions(config).map((q) => {
      if (q.type === 'rating') {
        const v = rows.map((a) => Math.round(Number(a[q.key]))).filter((x) => x >= 1 && x <= 5);
        const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        if (v.length < MIN_COHORT) return { key: q.key, label: q.label, type: 'rating', n: v.length, min: MIN_COHORT, mean: null, top2_pct: null, dist: null };
        for (const x of v) dist[x] += 1;
        return { key: q.key, label: q.label, type: 'rating', n: v.length, mean: v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null,
          top2_pct: v.length ? Math.round((v.filter((x) => x >= 4).length / v.length) * 100) : null, dist };
      }
      const texts = rows.map((a) => String(a[q.key] ?? '').trim()).filter(Boolean).sort((a, b) => a.localeCompare(b, 'ar'));
      if (texts.length < MIN_COHORT || alone((g) => g.filter((a) => String(a[q.key] ?? '').trim()).length)) return { key: q.key, label: q.label, type: 'text', n: texts.length, min: MIN_COHORT, texts: [] };
      return { key: q.key, label: q.label, type: 'text', n: texts.length, texts: texts.slice(0, 100) };
    }),
  };
}

// ── القراءة ──
// الباب يُقسم إلى READ_SLICES شريحة متساوية الارتفاع. القراءة الفعلية:
// وقت نشط لا يقل عن نصف الوقت المتوقع (200 كلمة في الدقيقة)، وأغلب
// الشرائح بقي أمامها القارئ وقتًا معقولًا. المرور السريع على الشرائح
// كلها دون وقت كافٍ يُعد تصفحًا لا قراءة.
export const READ_WPM = 200;
export const READ_SLICES = 20;
export const READ_TIME_RATIO = 0.5;
export const READ_COVERAGE = 0.8;

export const wordCount = (md) => String(md || '').replace(/[#*>`_:|-]+/g, ' ').split(/\s+/).filter(Boolean).length;
export const expectedSeconds = (words) => Math.max(60, Math.round((Number(words) || 0) / READ_WPM * 60));

export function readingVerdict(row) {
  if (!row || !row.active_seconds) return { state: 'unread', pct: 0, seconds: 0, expected: row ? expectedSeconds(row.words) : null };
  const expected = expectedSeconds(row.words);
  const slices = Array.from({ length: READ_SLICES }, (_, i) => Number(row.slices?.[i]) || 0);
  const perSlice = Math.max(2, (expected / READ_SLICES) * 0.25);
  const covered = slices.filter((s) => s >= perSlice).length / READ_SLICES;
  const seen = slices.filter((s) => s > 0).length / READ_SLICES;
  const timeRatio = row.active_seconds / expected;
  const pct = Math.round(Math.min(timeRatio / READ_TIME_RATIO, 1) * 50 + Math.min(covered / READ_COVERAGE, 1) * 50);
  const state = timeRatio >= READ_TIME_RATIO && covered >= READ_COVERAGE ? 'read'
    : seen >= READ_COVERAGE ? 'skimmed' : 'partial';
  return { state, pct: state === 'read' ? 100 : Math.min(pct, 99), seconds: row.active_seconds, expected };
}
export const READING_STATE_AR = { read: 'قرأ', skimmed: 'تصفّح سريعًا', partial: 'قراءة جزئية', unread: 'لم يقرأ' };

// إتمام الباب بتعريف الرحلة نفسه (readingStatus): قراءة فعلية ثم الاختبار. مصدر واحد للكتاب والرحلة،
// فلا يقول أحدهما «أتممت» والآخر «لم يقرأ» عن الباب نفسه.
export function chapterCompletion(verdict, quizDone) {
  const read = verdict?.state === 'read';
  return { reading: { state: verdict?.state || 'unread', pct: verdict?.pct || 0 }, complete: read && !!quizDone };
}

// يضيف نبضة قراءة إلى السجل. الثواني المرسلة لا تتجاوز الزمن الفعلي
// منذ النبضة السابقة، فلا يمكن تضخيم الوقت بإرسال أرقام كبيرة.
export const READ_PING_MAX = 35;
export function applyReadingPing(row, ping, now = Date.now()) {
  const last = row?.last_ping_at ? new Date(row.last_ping_at).getTime() : 0;
  const elapsed = last ? Math.max(0, (now - last) / 1000) + 2 : READ_PING_MAX;
  const budget = Math.min(READ_PING_MAX, elapsed);
  const raw = (Array.isArray(ping?.slices) ? ping.slices : []).slice(0, READ_SLICES).map((s) => Math.max(0, Number(s) || 0));
  const sum = raw.reduce((a, b) => a + b, 0);
  const scale = sum > budget ? budget / sum : 1;
  const slices = Array.from({ length: READ_SLICES }, (_, i) => Math.min(32000, Math.round((Number(row?.slices?.[i]) || 0) + (raw[i] || 0) * scale)));
  const added = Math.round(Math.min(sum, budget));
  return { slices, active_seconds: (Number(row?.active_seconds) || 0) + added, added };
}

// أبواب متطلب القراءة: كل أبواب المشارك، أو الباب الأول من كل إطار،
// أو أبواب إطار واحد، أو قائمة محددة، أو فصول المسار (track).
// track (تصور المرحلة 3 §5.4، القرار 6): أبواب محور أولوية المسار كلها وأول باب من كل إطار آخر، والبقية متاحة اختيارية.
// بلا أولوية معروفة يبقى الإلزام كاملًا. وقاعدة «لا فقد» للقراءة: باب أتمه المشارك (done) خارج النطاق يبقى محسوبًا
/** @param {any} config @param {any[]} chapters @param {{ priority?: string | null, done?: (m: any) => boolean }} [o] */
export function readingChapters(config, chapters, { priority = null, done = () => false } = {}) {
  const c = config || {};
  if (c.scope === 'track') {
    if (!priority) return chapters;
    const firsts = new Set(DIMENSIONS.map((d) => chapters.find((m) => m.dimension === d)).filter(Boolean));
    return chapters.filter((m) => m.dimension === priority || firsts.has(m) || done(m));
  }
  if (c.scope === 'first') return DIMENSIONS.map((d) => chapters.find((m) => m.dimension === d)).filter(Boolean);
  if (c.scope === 'dimension') return chapters.filter((m) => m.dimension === c.dimension);
  if (c.scope === 'list') return chapters.filter((m) => (c.module_ids || []).includes(m.id));
  return chapters;
}

/** @param {any} config @param {any[]} chapters @param {any} reading @param {any} quizzes @param {{ priority?: string | null }} [o] */
export function readingStatus(config, chapters, reading, quizzes, { priority = null } = {}) {
  const needQuiz = config?.quiz !== false;
  const finished = (m) => readingVerdict(reading[m.id]).state === 'read' && (!needQuiz || !!quizzes[m.id]);
  const required = new Set(readingChapters(config, chapters, { priority }));
  const picked = readingChapters(config, chapters, { priority, done: finished });
  const list = picked.map((m) => {
    const v = readingVerdict(reading[m.id]);
    const quiz = !!quizzes[m.id];
    return { id: m.id, title: m.title_ar, dimension: m.dimension, state: v.state, pct: v.pct, seconds: v.seconds, expected: v.expected, quiz,
      // باب خارج نطاق المسار أتمه المشارك: محسوب بقاعدة «لا فقد»
      ...(required.has(m) ? {} : { kept: true }) };
  });
  const ok = (x) => x.state === 'read' && (!needQuiz || x.quiz);
  const done = list.length > 0 && list.every(ok);
  // قائمة أبواب لا باب فيها بمستوى المشارك: لا تخصه فلا تحبسه (كالنموذج الذي لا يخص مستواه). الأبواب غير المقروءة بعد
  // (قبل اعتماد المستوى) قائمتها فارغة، فتبقى معلقة كما كانت
  if (config?.scope === 'list' && chapters.length && !list.length) return { type: 'reading', done: true, na: true, count: 0, total: 0, quiz: needQuiz, chapters: [], optional: 0 };
  return { type: 'reading', done, count: list.filter(ok).length, total: list.length, quiz: needQuiz, chapters: list,
    // أبواب المشارك خارج إلزام نطاق المسار: متاحة اختيارية
    optional: config?.scope === 'track' ? chapters.length - list.length : 0 };
}

// ── الفيديو ──
// المقاطع المشاهدة تُدمج، ولا يُقبل في النبضة الواحدة أكثر من ضعف الزمن
// الفعلي منذ السابقة (سرعة تشغيل حتى 2x).
export function mergeRanges(ranges, duration) {
  const max = Number(duration) > 0 ? Number(duration) : Infinity;
  const list = (ranges || [])
    .map(([a, b]) => [Math.max(0, Number(a) || 0), Math.min(max, Number(b) || 0)])
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  const out = [];
  for (const [a, b] of list) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + 1) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out.map(([a, b]) => [Math.round(a * 10) / 10, Math.round(b * 10) / 10]);
}
export const coveredSeconds = (ranges) => (ranges || []).reduce((s, [a, b]) => s + (b - a), 0);

export const VIDEO_PING_MAX = 30;
export function applyVideoPing(row, ping, now = Date.now()) {
  const duration = Math.max(Number(row?.duration) || 0, Math.min(6 * 3600, Number(ping?.duration) || 0));
  const before = mergeRanges(row?.ranges || [], duration);
  const last = row?.last_ping_at ? new Date(row.last_ping_at).getTime() : 0;
  const budget = Math.min(VIDEO_PING_MAX * 2, last ? ((now - last) / 1000 + 2) * 2 : VIDEO_PING_MAX * 2);
  const fresh = mergeRanges((Array.isArray(ping?.ranges) ? ping.ranges : []).slice(0, 50), duration);
  // ما يضيفه هذا الإرسال فوق ما سبق، مقصوصًا بالميزانية
  let left = budget;
  const accepted = [];
  for (const [a, b] of fresh) {
    if (left <= 0) break;
    const gain = coveredSeconds(mergeRanges([...before, [a, b]], duration)) - coveredSeconds(before);
    if (gain <= 0) continue;
    const take = Math.min(gain, left);
    accepted.push([a, a + (b - a) * (take / gain)]);
    left -= take;
  }
  const ranges = mergeRanges([...before, ...accepted], duration);
  return { duration, ranges, watched_seconds: Math.round(coveredSeconds(ranges)) };
}

export function videoStatus(config, row) {
  const min = Math.min(100, Math.max(10, Number(config?.min_pct) || 90));
  const pct = row?.duration > 0 ? Math.min(100, Math.round((Number(row.watched_seconds) / Number(row.duration)) * 100)) : 0;
  return { type: 'video', done: pct >= min, pct, min_pct: min, watched: Math.round(Number(row?.watched_seconds) || 0), duration: Math.round(Number(row?.duration) || 0) };
}

// يتعرف على مصدر الفيديو: يوتيوب أو ملف مباشر
export function videoSource(url) {
  const u = String(url || '').trim();
  const yt = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  if (yt) return { type: 'youtube', id: yt[1] };
  if (/^https:\/\/\S+$/.test(u)) return { type: 'file', url: u };
  return null;
}

// ── الورشة الحضورية ──
// طرق توثيق حضور الجلسات الجماعية، يختارها المشرف لكل متطلب
// auto: حضور كل أعضاء الدفعة يُحتسب تلقائيًا بانتهاء الجلسة (دفعة جهة تحضر كاملة، والإدارة تستثني يدويًا)
export const VERIFY_METHODS = ['qr', 'join', 'manual', 'auto'];
export const SESSION_MODES = ['in_person', 'online'];

// ── الجلسة غير المؤرخة (J1): الموعد والرابط يُحددان لاحقًا ──
// starts_at وends_at فارغان معًا أو محددان معًا (قيد workshop_sessions_dates_check). غير المؤرخة لا تُفتح ولا تُحتسب آليًا،
// ولا تقويم لها ولا تذكير ولا دعوة، وتُرتب بعد المؤرخة. والعرض يقول «يُحدد لاحقًا»، لا تاريخ 1970.
export const SESSION_TBD_AR = 'يُحدد لاحقًا';
export const SESSION_LINK_LATER_AR = 'يصلك الرابط قبل الجلسة';
// «يصلك الرابط قبل الجلسة» وعد لما قبلها: للجلسة غير المؤرخة أو التي لم تبدأ بعد، لا للجارية ولا المنتهية
export const linkPending = (s, now = Date.now()) => !!s?.link_later && !s.attended && (!s.starts_at || Date.parse(s.starts_at) > now);
export const isUndated = (s) => !s?.starts_at || !s?.ends_at;
/** ترتيب الجلسات: المؤرخة بموعدها، ثم غير المؤرخة بترتيب إنشائها */
export const bySessionTime = (a, b) => (Number(isUndated(a)) - Number(isUndated(b)))
  || String(a.starts_at || a.created_at || '').localeCompare(String(b.starts_at || b.created_at || ''));
/** موعد الجلسة ورابطها من نموذج الإدارة: { error } أو القيم المنظفة. الفراغ مقبول (يُحدد لاحقًا) والجزئي مرفوض
 * @param {{ mode?: string, starts_at?: unknown, ends_at?: unknown, join_url?: unknown }} row */
export function workshopSchedule(row = {}) {
  const blank = (v) => v == null || String(v).trim() === '';
  const join_url = row.mode === 'online' ? String(row.join_url || '').trim().slice(0, 500) || null : null;
  if (join_url && !/^https:\/\/\S+$/.test(join_url)) return { error: 'رابط الاجتماع يبدأ بـ https، أو اتركه فارغًا ليُضاف لاحقًا' };
  const [s, e] = [row.starts_at, row.ends_at];
  if (blank(s) && blank(e)) return { starts_at: null, ends_at: null, join_url };
  if (blank(s) || blank(e)) return { error: 'حدد وقتي البدء والانتهاء معًا، أو اتركهما فارغين ليُحدد الموعد لاحقًا' };
  const [ts, te] = [Date.parse(String(s)), Date.parse(String(e))];
  if (Number.isNaN(ts) || Number.isNaN(te)) return { error: 'صيغة الموعد غير صحيحة' };
  if (!(te > ts)) return { error: 'وقت الانتهاء يجب أن يكون بعد وقت البدء' };
  return { starts_at: new Date(ts).toISOString(), ends_at: new Date(te).toISOString(), join_url };
}

/** @param {any} [days] */
// days: { group } لمشارك في مجموعة بدفعة فعّل مولّدها العد بالأيام (nadwa-days.js). غيابه = السلوك القديم حرفيًا
export function workshopStatus(config, sessions, attended, now = Date.now(), days = /** @type {any} */ (null)) {
  const verify = VERIFY_METHODS.includes(config?.verify) ? config.verify : 'qr';
  const list = (sessions || []).filter((s) => s.active !== false)
    .sort(bySessionTime)
    .map((s) => {
      const mode = s.mode === 'online' ? 'online' : 'in_person';
      const open = checkinOpen(s, now);
      const undated = isUndated(s);
      // رابط الاجتماع لا يظهر إلا في نافذة الجلسة، والجلسة عن بعد بلا رابط بعد تُعلَّم بذلك (link_later) بلا كشف شيء
      return {
        id: s.id, title: s.title_ar, mode, location: s.location_ar || null, starts_at: undated ? null : s.starts_at, ends_at: undated ? null : s.ends_at,
        undated, link_later: mode === 'online' && !s.join_url,
        attended: attended.has(s.id) || (verify === 'auto' && !undated && Date.parse(s.ends_at) <= now), open, can_join: mode === 'online' && open && !!s.join_url,
        // المدرب المسمى للجلسة إن سُمّي (المرحلة 4): اسمه وحده، ويُعرض «مع فلان»
        ...(s.trainer ? { trainer: String(s.trainer) } : {}),
        // الورشة الاختيارية تُعرض بوسمها ويُسجَّل حضورها، ولا تُعد (optional.js)
        ...(optionalSession(s) ? { optional: true } : {}),
        // يوم التدريب (المرحلة 1 «الندوة»): مفتاحه ومجموعته وهدفه حين تحملها الجلسة
        ...(s.day_key ? { day_key: String(s.day_key) } : {}),
        ...(s.group_id ? { group_id: String(s.group_id) } : {}),
        ...(s.day_goal_ar ? { goal: String(s.day_goal_ar) } : {}),
      };
    });
  // بلا مجموعة في دفعة أيامها بمجموعات: العد بالمفاتيح المختلفة عبر المجموعات (يوم أي مجموعة يُحتسب مرة)، لا بمجموع جلساتها
  const group = days?.group || null;
  if (list.some((s) => s.day_key) && (group || list.some((s) => s.day_key && s.group_id))) {
    const live = countedSessions(list);
    const c = dayCount(live, group);
    // يرى المشارك أيام مجموعته، وما حضره مع غيرها
    const shown = group ? list.filter((s) => !s.group_id || s.group_id === group || s.attended) : list;
    return { type: 'workshop', done: c.total > 0 && c.count >= c.total, count: c.count, total: c.total, verify, sessions: shown, by_day: true,
      days: trainingDays(sessions || [], list, group, now) };
  }
  // العد على الجلسات الإلزامية وحدها. نشاط «ورش إضافية» (each): المطلوب كل ورشة إلزامية بعينها، وبلا واحدة يخمد (total 0)
  const live = countedSessions(list);
  const each = config?.each === true;
  const need = each ? live.length : Math.max(1, Number(config?.sessions_required) || live.length || 1);
  const count = live.filter((s) => s.attended).length;
  return { type: 'workshop', done: need > 0 && count >= need, count, total: need, verify, sessions: list, ...(each ? { each: true } : {}) };
}

// نافذة الحضور: من ساعة قبل البدء إلى نصف ساعة بعد الانتهاء. غير المؤرخة لا نافذة لها
export function checkinOpen(session, now = Date.now()) {
  if (isUndated(session)) return false;
  return session.active !== false && now >= new Date(session.starts_at).getTime() - 3600e3 && now <= new Date(session.ends_at).getTime() + 1800e3;
}

// رمز QR يتغير كل QR_WINDOW ثانية: معرّف الجلسة.النافذة.توقيع مختصر.
// يُقبل رمز النافذة الحالية والسابقة فقط، فصورة الرمز لا تصلح بعد دقيقة.
export const QR_WINDOW = 30;
const te = new TextEncoder();
async function hmacHex(secret, msg) {
  const key = await crypto.subtle.importKey('raw', te.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, te.encode(msg));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}
export const qrWindow = (now = Date.now()) => Math.floor(now / 1000 / QR_WINDOW);
export async function qrToken(sessionId, secret, w = qrWindow()) {
  return `${sessionId}.${w}.${(await hmacHex(secret, `${sessionId}.${w}`)).slice(0, 20)}`;
}
export function parseQrToken(t) {
  const m = String(t || '').match(/^([0-9a-f-]{36})\.(\d{1,12})\.([0-9a-f]{20})$/);
  return m ? { sessionId: m[1], window: Number(m[2]), sig: m[3] } : null;
}
export async function verifyQrToken(t, secret, now = Date.now()) {
  const p = parseQrToken(t);
  if (!p) return false;
  const w = qrWindow(now);
  if (p.window !== w && p.window !== w - 1) return false;
  return (await qrToken(p.sessionId, secret, p.window)) === t;
}

// ── الرمز الرقمي (W2، تصور الحضور 2026-11-18 ب5.5 البند 4) ──
// ستة أرقام تحت الرمز المتغير لمن لا تعمل كاميرته، من التوقيع نفسه والنافذة نفسها: HMAC بسر الجلسة على «الجلسة.النافذة»
// مقصوصًا بالقص الديناميكي في RFC 4226 (HOTP)، فيتغير مع الرمز كل 30 ثانية ويُقبل ما يُقبل به: النافذة الحالية والسابقة.
// لا يحمل معرّف الجلسة، فيُطابَق على الخادم بالجلسات المفتوحة للمشارك وحدها، وحد المحاولات الخاطئة يجعل التخمين بلا جدوى
export const QR_CODE_DIGITS = 6;
export async function qrCode(sessionId, secret, w = qrWindow()) {
  const hex = await hmacHex(secret, `${sessionId}.${w}`);
  const off = parseInt(hex.slice(-1), 16);
  const bin = parseInt(hex.slice(off * 2, off * 2 + 8), 16) & 0x7fffffff;
  return String(bin % 10 ** QR_CODE_DIGITS).padStart(QR_CODE_DIGITS, '0');
}
// النافذة التي يطابقها الرمز الرقمي لجلسة بعينها، أو null. تُقارن النافذتان كلتاهما بلا توقف عند الأولى (sameText)
export async function matchQrCode(code, sessionId, secret, now = Date.now()) {
  const c = String(code || '');
  if (!secret || !/^\d{6}$/.test(c)) return null;
  const w = qrWindow(now);
  let hit = null;
  for (const x of [w, w - 1]) if (sameText(await qrCode(sessionId, secret, x), c) && hit == null) hit = x;
  return hit;
}

// ── إيصال المسح (W1، تصور الحضور 2026-11-18 ب5.5) ──
// من مسح الرمز قبل دخوله يأخذ إيصالًا يتحقق منه الخادم بعد الدخول، فلا يضيع الحضور حين يتجاوز الدخول عمر الرمز.
// الشكل: r1.<الجلسة>.<معرّف الإيصال>.<الانتهاء بالثواني>.<توقيع>، والتوقيع HMAC بسر الجلسة نفسه (لا يخرج من الخادم)
// على نص يبدأ بـscan: فلا يلتبس برمز QR. لا يحمل بيانات شخصية. والاستهلاك مرة واحدة في workshop_scan_receipts.
export const SCAN_RECEIPT_MINUTES = 15;
const scanMsg = (sessionId, id, exp) => `scan:${sessionId}.${id}.${exp}`;
// مقارنة لا يتوقف زمنها على موضع أول اختلاف
export function sameText(a, b) {
  const x = String(a), y = String(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  return d === 0;
}
// انتهاء الإيصال: 15 دقيقة من المسح، ولا يتجاوز إغلاق نافذة الحضور (checkinOpen: نصف ساعة بعد الانتهاء)
export function scanReceiptExpiry(session, now = Date.now()) {
  const close = new Date(session.ends_at).getTime() + 1800e3;
  return Math.floor(Math.min(now + SCAN_RECEIPT_MINUTES * 6e4, close) / 1000);
}
export async function scanReceipt(sessionId, id, exp, secret) {
  return `r1.${sessionId}.${id}.${exp}.${(await hmacHex(secret, scanMsg(sessionId, id, exp))).slice(0, 32)}`;
}
export function parseScanReceipt(r) {
  const m = String(r || '').match(/^r1\.([0-9a-f-]{36})\.([0-9a-f-]{36})\.(\d{10})\.([0-9a-f]{32})$/);
  return m ? { sessionId: m[1], id: m[2], exp: Number(m[3]), sig: m[4] } : null;
}
// valid: التوقيع صحيح لهذه الجلسة. expired: صحيح وانتهى عمره
export async function verifyScanReceipt(r, secret, now = Date.now()) {
  const p = parseScanReceipt(r);
  if (!p || !secret) return { valid: false, expired: false };
  const valid = sameText(await scanReceipt(p.sessionId, p.id, p.exp, secret), String(r));
  return { valid, expired: valid && p.exp * 1000 <= now };
}

// ── جلسات التوجيه ──
export function coachingStatus(config, sessions, now = Date.now()) {
  const list = (sessions || []).filter((s) => s.status !== 'cancelled')
    .sort((a, b) => String(a.starts_at || a.created_at).localeCompare(String(b.starts_at || b.created_at)))
    .map((s) => ({
      id: s.id, kind: s.kind, status: s.status, starts_at: s.starts_at, ends_at: s.ends_at,
      join_url: s.status === 'cancelled' || s.status === 'no_show' ? null : s.join_url,
      awaiting: s.status !== 'attended' && s.status !== 'no_show' && (!s.ends_at || new Date(s.ends_at).getTime() < now),
      // الجلسة الجماعية (المرحلة 5): علامتها وعنوانها ومستشارها ومكانها كما حمّلها الخادم (group)، بلا أسماء بقية المدعوين.
      // off: خارج الرصيد («لا تُحسب من الرصيد»)
      ...(s.group_id ? { group: true, ...(s.group || {}) } : {}), ...(s.off_allowance ? { off: true } : {}),
    }));
  const need = Math.max(1, Number(config?.sessions_required) || 1);
  const count = list.filter((s) => s.status === 'attended').length;
  // الرصيد: ما حضره وما هو محجوز، إلا ما كُتب خارج الرصيد. والمطلوب للاكتمال (count) يعدّ كل حضور
  const live = list.filter((s) => !s.off);
  const used = live.filter((s) => s.status === 'attended').length;
  const open = live.filter((s) => s.status === 'booked' || s.status === 'requested').length;
  const off = list.filter((x) => x.off && x.status !== 'no_show').length;
  // حد الحجز (T2، ب5.2): max_sessions إن ضُبط، وإلا المطلوب للاكتمال كما كان. sessions_required يبقى «المطلوب للاكتمال»
  const max = sessionsMax(config);
  const out = { type: 'coaching', done: count >= need, count, total: need, can_book: used + open < (max ?? need), sessions: list, ...(off > 0 ? { off } : {}) };
  // عند الحد: يُخفى زر الحجز ويُقال لماذا. ومعه used للخدمة («استفدت من N من M»)
  if (max != null) return { ...out, max, used: used + open, at_max: used + open >= max };
  return out;
}

// الاتصال الفوري عن بعد فقط
export const instantAvailable = (config, now = Date.now()) =>
  config?.mode !== 'in_person' && !!(config?.instant_url && config?.instant_until && new Date(config.instant_until).getTime() > now);

// منصة الحجز من الرابط: Calendly أو Cal.com (أو نطاق Cal.com خاص)
export const bookingProvider = (url, explicit) =>
  explicit === 'calendly' || explicit === 'calcom' ? explicit : /calendly\.com/i.test(String(url || '')) ? 'calendly' : 'calcom';

// رابط الحجز بعد تعبئة الاسم والبريد ومرجع المشارك والمتطلب، ليعود في webhook
export function bookingUrl(config, { name, email, ref }) {
  let u;
  try { u = new URL(config?.booking_url); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  if (name) u.searchParams.set('name', name);
  if (email) u.searchParams.set('email', email);
  if (bookingProvider(config.booking_url, config.provider) === 'calendly') {
    u.searchParams.set('utm_source', 'leaders');
    u.searchParams.set('utm_content', ref);
  } else {
    u.searchParams.set('metadata[ref]', ref);
  }
  return u.toString();
}

// يحوّل حدث webhook من Cal.com أو Calendly إلى صيغة واحدة
export function parseBooking(provider, body) {
  if (provider === 'calcom') {
    const p = body?.payload || {};
    const ev = { BOOKING_CREATED: 'created', BOOKING_RESCHEDULED: 'rescheduled', BOOKING_CANCELLED: 'cancelled', BOOKING_REJECTED: 'cancelled' }[body?.triggerEvent];
    if (!ev || !p.uid) return null;
    const join = p.videoCallData?.url || p.metadata?.videoCallUrl || (/^https:\/\//.test(p.location || '') ? p.location : null);
    return {
      event: ev, external_id: `calcom:${p.uid}`, previous_id: p.rescheduleUid ? `calcom:${p.rescheduleUid}` : null,
      ref: p.metadata?.ref || p.responses?.ref?.value || null,
      email: normalizeEmail(p.attendees?.[0]?.email), starts_at: p.startTime || null, ends_at: p.endTime || null,
      join_url: join || null, coach: p.organizer?.email || null,
    };
  }
  if (provider === 'calendly') {
    const p = body?.payload || {};
    const ev = { 'invitee.created': 'created', 'invitee.canceled': 'cancelled' }[body?.event];
    if (!ev || !p.uri) return null;
    const se = p.scheduled_event || {};
    return {
      event: ev, external_id: `calendly:${p.uri}`, previous_id: null,
      ref: p.tracking?.utm_content || null, email: normalizeEmail(p.email),
      starts_at: se.start_time || null, ends_at: se.end_time || null,
      join_url: se.location?.join_url || null, coach: se.event_memberships?.[0]?.user_email || null,
    };
  }
  return null;
}

// مرجع الحجز: معرّف المشارك.معرّف المتطلب
export function parseRef(ref) {
  const m = String(ref || '').match(/^([0-9a-f-]{36})\.([0-9a-f-]{36})$/);
  return m ? { participant_id: m[1], requirement_id: m[2] } : null;
}

// توقيع webhook: Cal.com يوقع الجسم كما هو، وCalendly يوقع "t.الجسم"
export async function verifyWebhook(provider, secret, raw, headers) {
  if (!secret) return false;
  const get = (k) => headers.get ? headers.get(k) : headers[k];
  if (provider === 'calcom') {
    const sig = String(get('x-cal-signature-256') || '');
    return !!sig && sig === (await hmacHex(secret, raw));
  }
  if (provider === 'calendly') {
    const h = String(get('calendly-webhook-signature') || '');
    const t = h.match(/t=(\d+)/)?.[1];
    const v1 = h.match(/v1=([0-9a-f]+)/)?.[1];
    if (!t || !v1) return false;
    if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
    return v1 === (await hmacHex(secret, `${t}.${raw}`));
  }
  return false;
}

// حالة نشاط موثق لمتطلب واحد من الأدلة المجمعة
export function activityFor(req, ev, now = Date.now()) {
  const c = req.config || {};
  if (req.kind === 'reading') return readingStatus(c, ev.chapters || [], ev.reading || {}, ev.quizzes || {}, { priority: ev.priority || null });
  if (req.kind === 'video') return videoStatus(c, ev.video?.[req.id]);
  if (req.kind === 'workshop') return workshopStatus(c, (ev.workshops || []).filter((s) => s.requirement_id === req.id), ev.attended || new Set(), now, ev.dayGroup ? { group: ev.dayGroup } : null);
  if (req.kind === 'coaching') return coachingStatus(c, (ev.coaching || []).filter((s) => s.requirement_id === req.id), now);
  if (req.kind === 'curriculum') {
    // يُفتح المنهج مع الكتاب بعد اعتماد المستويات
    if (ev.curriculumLocked) return { type: 'curriculum', done: false, locked: true, count: 0, total: 0, items: [] };
    return curriculumStatus(c, ev.content || [], ev.levels || {}, ev.contentProgress || {});
  }
  if (req.kind === 'model') return ev.modelsLocked ? { type: 'model', done: false, locked: true, model_key: c.model_key || null } : modelStatus(c, ev.models || {}, ev.cardGate || 'provisional');
  if (req.kind === 'lab') return labStatus(c, ev.labs === null ? null : ev.labs || {});
  if (req.kind === 'capstone') {
    // فصول بعينها من وثيقة المبادرة (خطة التطبيق مثلًا): يكتمل حين تُحفظ كلها، لا باعتماد الوثيقة
    if (c.sections?.length) return ev.modelsLocked ? { type: 'capstone', done: false, locked: true, sections: [] } : capstoneSectionsStatus(c.sections, ev.models || {});
    return { type: 'capstone', done: ev.capstone?.status === 'approved', status: ev.capstone?.status || null, readiness: ev.capstone?.readiness ?? null };
  }
  return null;
}

// متطلب «نموذج» في الرحلة: لا رفع ملفات ولا نسخة ثانية من العمل. يكتمل من
// تسليم المشارك للنموذج نفسه في مكتبة النماذج، أو من تقييم المستشار له.
// models: نماذج المشارك المتاحة له بمفاتيحها؛ الغائب عنها لا يخص مستواه أو
// نطاقه، فلا يحبس مرحلته.
// فصول من الوثيقة: ما لا يخص المشارك (مستواه أو نطاقه) يسقط، والباقي يكتمل بحفظه مرة على الأقل
export function capstoneSectionsStatus(keys, models) {
  const sections = keys.filter((k) => k in models).map((k) => ({ key: k, title: models[k]?.title || k, saved: !!models[k]?.status, status: models[k]?.status || null }));
  return { type: 'capstone', sections, done: sections.every((x) => x.saved), saved: sections.filter((x) => x.saved).length, na: !sections.length };
}

// فصول وثيقة المبادرة التي يكفيها التسليم (قرار المالك 2026-11-23: «بوابتان، والباقي ملاحظات»).
// نسخ الرحلة المحفوظة مجمدة بقيد في القاعدة (program_version_frozen) فلا يعدّلها ترحيل، والدفعات مثبتة عليها؛
// فالقرار يسري هنا عند الحساب على كل نسخة: هذه الفصول تكتمل بالتسليم ولو حفظت النسخة «يحتاج اعتمادًا».
// بطاقة المبادرة (initiative-charter) ليست منها: يحسمها إعداد الدفعة (CARD_GATES) وحده
export const SUBMIT_ONLY_MODELS = Object.freeze(['milestone-register', 'benefits-register', 'stage-gate', 'stakeholder-map', 'development-plan']);
// بوابة البطاقة في الرحلة (قرار المالك 2026-11-30: «تنطلق، مع إعداد لكل دفعة»): cohorts.card_gate
// provisional (الأصل): الرحلة تمضي بعد تسليم البطاقة والمستشار يراجعها خلال يومي عمل. approval: الرحلة تنتظر اعتمادها.
// يُحسم هنا وحده (acceptOf) ويُلغي config.accept للبطاقة في كل نسخة. واعتماد البطاقة شرط لتسليم الوثيقة في هاتين القيمتين (cardGate في capstone.js)
export const CHARTER_MODEL_KEY = 'initiative-charter';
// with_document (قرار المالك 2026-11-30، ترحيل 20261201310000): الرحلة كما في provisional تمامًا (acceptOf لا يفرّق بينهما)،
// والفرق في تسليم الوثيقة وحده: تُقدَّم والبطاقة مسلَّمة ولو لم تُعتمد، فيراجعها المستشار معها (cardGate في capstone.js)
export const CARD_WITH_DOCUMENT = 'with_document';
export const CARD_GATES = Object.freeze(['provisional', 'approval', CARD_WITH_DOCUMENT]);
// أسماء القيم كما يختارها الأدمن في نموذج الدفعة (admin-app methodology.js يقرؤها من هنا): مصدر واحد لكل عرض لاحق
export const CARD_GATE_AR = Object.freeze({ provisional: 'تنطلق الرحلة والمستشار يراجع البطاقة', approval: 'تنتظر الرحلة اعتماد البطاقة', [CARD_WITH_DOCUMENT]: 'تنطلق الرحلة، واعتماد البطاقة ليس شرطًا لتقديم الوثيقة' });
// الدفعة المفتوحة provisional دائمًا، وكل قيمة غير معروفة (أو غياب العمود قبل الترحيل) تُقرأ provisional
/** @param {any} cohort */
export const cardGateOf = (cohort) => (!cohort?.is_default && CARD_GATES.includes(cohort?.card_gate) ? cohort.card_gate : 'provisional');
export function cleanCardGate(v) {
  if (v == null || v === '') return 'provisional';
  const s = String(v).trim();
  if (!CARD_GATES.includes(s)) throw new Error('إعداد بطاقة المبادرة غير معروف');
  return s;
}
export const acceptOf = (c, gate = 'provisional') => (c.model_key === CHARTER_MODEL_KEY ? (gate === 'approval' ? 'reviewed' : 'submitted')
  : SUBMIT_ONLY_MODELS.includes(c.model_key) ? 'submitted' : c.accept === 'submitted' ? 'submitted' : 'reviewed');

export function modelStatus(c, models, gate = 'provisional') {
  if (!(c.model_key in models)) return { type: 'model', done: true, na: true, model_key: c.model_key || null };
  const s = models[c.model_key] || null;
  const st = s?.status || null;
  // «يحتاج تعديلًا» (returned) لا يحبس الرحلة حين يكتمل المتطلب بالتسليم (قرار المالك 2026-11-23): أُعيد ليتحسن، لا ليعود ناقصًا.
  // والبوابة (accept: reviewed، بطاقة المبادرة) لا تكتمل إلا بالاعتماد كما كانت
  const accept = acceptOf(c, gate);
  // H9: المعاد بتعليق الاحتساب (returnSuspended) لا يكمل المتطلب حتى يعيد المشارك تسليمه. والبطاقة لا يسري عليها أبدًا:
  // من انطلق بعد تسليمها لا تُقفل رحلته بإعادتها، وإنما يُطلب منه «راجع بطاقتك»
  const charter = c.model_key === CHARTER_MODEL_KEY;
  const done = accept === 'submitted' ? st === 'submitted' || st === 'reviewed' || (st === 'returned' && (charter || !returnSuspended(s))) : st === 'reviewed';
  return { type: 'model', done, model_key: c.model_key || null, model_id: s?.model_id || null, title: s?.title || null, status: st, accept, ...(charter ? { submitted_at: s?.submitted_at || null, reviewed_at: s?.reviewed_at || null } : {}) };
}

// إعداد النشاط كما يحفظه المستشار: حقول معروفة بقيم مضبوطة فقط.
// prev: الإعداد السابق، لحفظ ما لا يُحرَّر من النموذج (توفر الاتصال الفوري).
const httpsUrl = (u) => { try { const x = new URL(String(u || '').trim()); return x.protocol === 'https:' ? x.toString() : null; } catch { return null; } };
// القيم الافتراضية لإعداد الجلسات: يعرضها كل من يقرأ إعدادًا ناقصًا
export const SESSION_DEFAULTS = { sessions_required: 1, minutes: 60 };
// حد جلسات الحجز للمشارك (T2): عدد صحيح من 1 إلى 30، وإلا لا حد (null)
export const SESSIONS_MAX_LIMIT = 30;
/** @param {any} config @returns {number|null} */
export function sessionsMax(config) {
  const v = config?.max_sessions;
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= SESSIONS_MAX_LIMIT ? n : null;
}
/** هل تجاوز عدد الجلسات غير الملغاة حد الحجز (حجز وصل بـwebhook بعد وقوعه): يُنبَّه عليه ولا يُرفض
 * @param {any} config @param {any[]} sessions جلسات المشارك في هذا البند @returns {{ over: boolean, count: number, max: number|null }} */
export function bookingOverMax(config, sessions) {
  const max = sessionsMax(config);
  // ما كُتب خارج الرصيد (جلسة جماعية بخانة «لا تُحسب من الرصيد») لا يدخل العدّ
  const count = (sessions || []).filter((s) => s.status !== 'cancelled' && s.status !== 'no_show' && !s.off_allowance).length;
  return { over: max != null && count > max, count, max };
}
const intIn = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : d; };
export function cleanConfig(kind, cfg, prev = {}) {
  const c = cfg && typeof cfg === 'object' ? cfg : {};
  if (kind === 'reading') {
    const scope = ['all', 'track', 'first', 'dimension', 'list'].includes(c.scope) ? c.scope : 'all';
    const out = { scope, quiz: c.quiz !== false };
    if (scope === 'dimension') {
      if (!DIMENSIONS.includes(c.dimension)) throw new Error('اختر الإطار لأبواب القراءة');
      out.dimension = c.dimension;
    }
    if (scope === 'list') {
      out.module_ids = (Array.isArray(c.module_ids) ? c.module_ids : []).filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 60);
      if (!out.module_ids.length) throw new Error('اختر بابًا واحدًا على الأقل');
    }
    return out;
  }
  if (kind === 'video') {
    const url = String(c.url || '').trim();
    if (!videoSource(url)) throw new Error('رابط الفيديو: رابط يوتيوب أو ملف فيديو يبدأ بـ https');
    return { url, min_pct: intIn(c.min_pct, 10, 100, 90), ...(c.title ? { title: String(c.title).slice(0, 200) } : {}) };
  }
  if (kind === 'workshop') {
    return {
      sessions_required: intIn(c.sessions_required, 1, 30, SESSION_DEFAULTS.sessions_required), verify: VERIFY_METHODS.includes(c.verify) ? c.verify : 'qr',
      // نشاط «ورش إضافية» (optional.js): المطلوب كل ورشة إلزامية فيه بعينها، لا عدد ثابت
      ...(c.each === true ? { each: true } : {}),
      // مدة اليوم أو الجلسة التدريبية: مصدر ساعات الشهادة، ولا تُفترض إن لم تُكتب
      ...(c.minutes ? { minutes: intIn(c.minutes, 30, 600, 360) } : {}),
    };
  }
  if (kind === 'curriculum') {
    // منهج المسار كله، أو مواد بُعد واحد (لتوزيعه على مراحل)
    return DIMENSIONS.includes(c.dimension) ? { dimension: c.dimension } : {};
  }
  if (kind === 'model') {
    const key = String(c.model_key || '').trim();
    if (!/^[a-z0-9-]{2,60}$/.test(key)) throw new Error('اختر النموذج التعليمي الذي يكتمل به المتطلب');
    return { model_key: key, accept: c.accept === 'submitted' ? 'submitted' : 'reviewed' };
  }
  if (kind === 'lab') {
    const key = String(c.lab_key || '').trim();
    if (!/^[a-z0-9-]{2,60}$/.test(key)) throw new Error('اختر أداة المختبر التي يكتمل بها المتطلب');
    // lab_accept من محرر الرحلة (حقل مستقل عن «يكتمل» في النموذج التعليمي)، وaccept من الإعداد المحفوظ
    const acc = c.lab_accept ?? c.accept;
    return { lab_key: key, accept: acc in LAB_ACCEPT_AR ? acc : 'mastery' };
  }
  if (kind === 'capstone') {
    const sections = [...new Set((Array.isArray(c.sections) ? c.sections : []).map(String).filter((k) => /^[a-z0-9-]{2,60}$/.test(k)))].slice(0, 12);
    return sections.length ? { sections } : {};
  }
  if (kind === 'coaching') {
    const out = {
      sessions_required: intIn(c.sessions_required, 1, 30, SESSION_DEFAULTS.sessions_required), minutes: intIn(c.minutes, 5, 480, SESSION_DEFAULTS.minutes),
      mode: ['online', 'in_person', 'any'].includes(c.mode) ? c.mode : 'online',
    };
    // حد الحجز للمشارك (T2): فارغ = بلا حد. لا يقل عن المطلوب للاكتمال، وإلا لم يكتمل البند أبدًا
    if (c.max_sessions != null && String(c.max_sessions).trim() !== '') {
      const m = Number(latinDigits(String(c.max_sessions).trim()));
      if (!Number.isInteger(m) || m < 1 || m > SESSIONS_MAX_LIMIT) throw new Error(`حد الجلسات للمشارك عدد صحيح من 1 إلى ${SESSIONS_MAX_LIMIT}، أو اتركه فارغًا`);
      if (m < out.sessions_required) throw new Error(`حد الجلسات (${m}) أقل من المطلوب للاكتمال (${out.sessions_required})`);
      out.max_sessions = m;
    }
    if (out.mode !== 'online' && String(c.location_ar || '').trim()) out.location_ar = String(c.location_ar).trim().slice(0, 300);
    if (String(c.booking_url || '').trim()) {
      out.booking_url = httpsUrl(c.booking_url);
      if (!out.booking_url) throw new Error('رابط الحجز يجب أن يبدأ بـ https');
      out.provider = bookingProvider(out.booking_url, c.provider);
    }
    if (String(c.instant_url || '').trim()) {
      out.instant_url = httpsUrl(c.instant_url);
      if (!out.instant_url) throw new Error('رابط الاتصال الفوري يجب أن يبدأ بـ https');
    }
    if (String(c.coach_email || '').trim()) {
      out.coach_email = normalizeEmail(c.coach_email);
      if (!isEmail(out.coach_email)) throw new Error('بريد الموجّه غير صحيح');
    }
    if (prev?.instant_until) out.instant_until = prev.instant_until;
    return out;
  }
  // لقاء بمدة معلنة (عرض أمام لجنة): المدة هنا مصدر ما يقوله وصف المرحلة
  if (kind === 'meeting') return c.minutes ? { minutes: intIn(c.minutes, 5, 480, SESSION_DEFAULTS.minutes) } : {};
  // الاستبانة: أسئلتها هي إعدادها كله. بلا هذا الفرع كان كل حفظ (ولو لتصحيح العنوان) يمحوها،
  // واستبانة بلا سؤال تبقى بندًا معلقًا عند المشارك بلا فعل (التدقيق 2026-11-11)
  if (kind === 'survey') {
    // الحد يُرفض صراحة لا يُقص: القص كان يحذف السؤال الحادي والعشرين وما بعده ويقول «تم الحفظ» (مراجعة الجولة أ)
    const lines = allSurveyLines(c);
    if (!lines.length) throw new Error('اكتب سؤالًا واحدًا على الأقل للاستبانة');
    if (lines.length > SURVEY_MAX) throw new Error(`الحد الأقصى للاستبانة عشرون سؤالًا، وكتبت ${lines.length}`);
    return { questions: lines.join('\n') };
  }
  return {};
}

// ── منهج المسار: بنك المحتوى ──
// المادة تخص المشارك بوسمها: للجميع، أو لبُعد من مستوى فأعلى، أو لمستوى
// واحد. الاستثناء بالمسار يتقدم على الوسم: مسارات بعينها فقط، أو استبعاد.
export const CONTENT_KINDS = ['video', 'file', 'link'];
export function contentApplies(item, levels, track = trackKey(levels)) {
  if (!item || item.active === false) return false;
  if (track && (item.exclude_tracks || []).includes(track)) return false;
  if ((item.track_keys || []).length) return !!track && item.track_keys.includes(track);
  if (!item.dimension) return true;
  const lv = levels?.[item.dimension];
  if (!(lv in RANK)) return false;
  if (item.only_level) return lv === item.only_level;
  if (item.min_level) return RANK[lv] >= RANK[item.min_level];
  return true;
}

// مادة البنك كما يحفظها المشرف: رابط https، ووسم جمهور متسق، ومسارات صحيحة
const TRACK_RE = /^M[1-3]I[1-3]L[1-3]$/;
export function cleanContentItem(row, isNew = false) {
  const out = { ...row };
  if (isNew || 'kind' in row) { if (!CONTENT_KINDS.includes(row.kind)) throw new Error('نوع المادة: فيديو أو ملف أو رابط'); }
  if (isNew || 'title_ar' in row) { out.title_ar = String(row.title_ar || '').trim().slice(0, 200); if (!out.title_ar) throw new Error('عنوان المادة مطلوب'); }
  if (isNew || 'url' in row) {
    out.url = String(row.url || '').trim();
    if (!/^https:\/\/\S+$/.test(out.url)) throw new Error('الرابط يجب أن يبدأ بـ https');
    if (row.kind === 'video' && !videoSource(out.url)) throw new Error('رابط الفيديو: يوتيوب أو ملف فيديو مباشر');
  }
  if ('dimension' in row) out.dimension = DIMENSIONS.includes(row.dimension) ? row.dimension : null;
  for (const k of ['min_level', 'only_level']) if (k in row) out[k] = LEVELS.includes(row[k]) ? row[k] : null;
  if (!out.dimension && ('dimension' in row)) { out.min_level = null; out.only_level = null; }
  // الحقلان متبادلان: تحديد أحدهما يلغي الآخر
  if (out.min_level && !('only_level' in row)) out.only_level = null;
  else if (out.only_level && !('min_level' in row)) out.min_level = null;
  else if (out.min_level && out.only_level) out.min_level = null;
  for (const k of ['track_keys', 'exclude_tracks']) {
    if (!(k in row)) continue;
    const raw = Array.isArray(row[k]) ? row[k] : String(row[k] || '').split(/[\s,،]+/);
    const list = [...new Set(raw.map((x) => String(x || '').trim().toUpperCase()).filter(Boolean))];
    const bad = list.find((x) => !TRACK_RE.test(x));
    if (bad) throw new Error(`مفتاح مسار غير صحيح: ${bad} (مثل M1I2L3)`);
    out[k] = list;
  }
  if ('min_pct' in row) out.min_pct = Math.min(100, Math.max(10, Math.round(Number(row.min_pct)) || 90));
  if ('minutes' in row) out.minutes = row.minutes == null || row.minutes === '' ? null : Math.min(600, Math.max(0, Math.round(Number(row.minutes)) || 0));
  return out;
}

// منهج المسار مرتبًا: العام أولًا ثم الأبعاد بترتيبها، وداخل كل منها بترتيب البنك
export function curriculumFor(items, levels, dimension = null) {
  const track = trackKey(levels);
  const order = (i) => (i.dimension ? DIMENSIONS.indexOf(i.dimension) + 1 : 0);
  return (items || [])
    .filter((i) => contentApplies(i, levels, track) && (!dimension || i.dimension === dimension))
    .sort((a, b) => order(a) - order(b) || (a.sort ?? 0) - (b.sort ?? 0));
}

export function contentState(item, row) {
  if (item.kind === 'video') {
    const pct = row?.duration > 0 ? Math.min(100, Math.round((Number(row.watched_seconds) / Number(row.duration)) * 100)) : 0;
    return { pct, done: pct >= (item.min_pct || 90), started: pct > 0 };
  }
  return { pct: row?.opened_at ? 100 : 0, done: !!row?.opened_at, started: !!row?.opened_at };
}

export function curriculumStatus(config, items, levels, progress) {
  const list = curriculumFor(items, levels, config?.dimension || null).map((i) => {
    const st = contentState(i, progress?.[i.id]);
    return {
      id: i.id, kind: i.kind, title: i.title_ar, description: i.description_ar || null, minutes: i.minutes ?? null,
      // optional-exempt: مادة منهج لا نشاط: مطلوب المنهج من مواده الإلزامية وحدها كما كان
      dimension: i.dimension || null, required: i.required !== false, url: i.url, min_pct: i.kind === 'video' ? i.min_pct || 90 : null,
      ...st,
    };
  });
  // optional-exempt: مواد المنهج كالسطر أعلاه
  const need = list.filter((x) => x.required);
  const count = need.filter((x) => x.done).length;
  return { type: 'curriculum', done: count === need.length, count, total: need.length, items: list };
}

// ════════════════════════════════════════════════════════════════
// البرامج والدفعات
// ════════════════════════════════════════════════════════════════
// البرنامج يحدد ماذا يمر به القائد، والدفعة تحدد كيف ومتى ولمن.
// النسخة لقطة ثابتة من مراحل البرنامج ومتطلباته؛ الدفعة المثبتة على نسخة
// لا تتأثر بتعديلات البرنامج حتى تُرقّى.

// دفعة المشارك = إلحاقه الصريح القائم (enrollments، صف واحد بالفهرس enrollments_one_active، تصور المرحلة 4). لا استنتاج بالجهة:
// دفعة أحدث لجهته لا تنقله. ومن لا إلحاق له (تعذّر عابر عند التسجيل) يرى الدفعة المفتوحة العامة احتياطًا معلنًا (via 'fallback')
// يُسجَّل في cohortOf وتلتقطه أداة من لا دفعة له. حساب العرض وحده دفعته من عموده (programs.ts cohortOf)
/** @param {{ enrollments?: any[], cohorts?: any[], organizationId?: string|null }} [input] */
export function pickCohort({ enrollments = [], cohorts = [] } = {}) {
  const byId = new Map(cohorts.map((c) => [c.id, c]));
  const enr = enrollments.filter((e) => e.status !== 'withdrawn' && byId.has(e.cohort_id))
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
  if (enr.length) return { cohort: byId.get(enr[0].cohort_id), via: 'enrollment' };
  const d = cohorts.find((c) => c.is_default);
  return d ? { cohort: d, via: 'fallback' } : { cohort: null, via: 'none' };
}
// سؤال «دفعة الجهة» غير سؤال «دفعة المشارك»: دفعات الجهة الحالية (مفتوحة أو جارية، ومعها الاستقبال)، الأحدث أولًا والاستقبال آخرها
/** @param {any[]} cohorts @param {string|null} orgId */
export function orgCohorts(cohorts = [], orgId = null) {
  if (!orgId) return [];
  const cur = orgCurrentCohort(cohorts, orgId);
  const stamp = (c) => String(c.starts_on || c.created_at || '');
  return (cohorts || []).filter((c) => c.organization_id === orgId && !c.is_default && (c.status === 'open' || c.status === 'running'))
    .sort((a, b) => (a === cur ? -1 : b === cur ? 1 : (a.is_intake ? 1 : 0) - (b.is_intake ? 1 : 0) || stamp(b).localeCompare(stamp(a))));
}
// الدفعة التي يدخلها أعضاء الجهة الجدد الآن (place_participant): دفعتها الجارية الأحدث عدا الاستقبال (orgCurrentCohort)، وإلا
// المفتوحة العامة. هو الجواب الذي كان يعطيه pickCohort بإلحاقات فارغة قبل حذف درجة الجهة منه
/** @param {any[]} cohorts @param {string|null} orgId */
export function orgCohort(cohorts = [], orgId = null) {
  const cur = orgCurrentCohort(cohorts, orgId);
  if (cur) return { cohort: cur, via: 'organization' };
  const d = (cohorts || []).find((c) => c.is_default);
  return d ? { cohort: d, via: 'default' } : { cohort: null, via: 'none' };
}

// برنامج الجهة: يُشتق ولا يُخزَّن، بترتيب pickCohort نفسه فلا يخالف ما يمر به أعضاؤها فعلًا.
// برنامج الدفعة التي يدخلها أعضاء الجهة الآن (via 'current')، وإلا برنامج أحدث دفعة للجهة أيًا كانت حالتها
// (via 'latest')، والبرنامج المؤرشف لا يُقترح أبدًا. null: لا دفعة للجهة على برنامج فعّال، فيبقى الافتراضي.
/** @param {any[]} cohorts @param {any[]} programs @param {string|null} orgId */
export function orgProgram(cohorts = [], programs = [], orgId = null) {
  if (!orgId) return null;
  const live = new Map((programs || []).filter((p) => !p.archived_at).map((p) => [p.id, p]));
  const of = (c, via) => ({ program_id: c.program_id, program_name: live.get(c.program_id)?.name || '', cohort_id: c.id, cohort_name: c.name || '', via });
  const now = orgCohort(cohorts, orgId).cohort;
  if (now && now.organization_id === orgId && live.has(now.program_id)) return of(now, 'current');
  const own = (cohorts || []).filter((c) => c.organization_id === orgId && !c.is_default && live.has(c.program_id))
    .sort((a, b) => String(b.starts_on || b.created_at || '').localeCompare(String(a.starts_on || a.created_at || '')));
  return own.length ? of(own[0], 'latest') : null;
}
// سطر مصدر البرنامج المقترح لدفعة جهة جديدة، واحد للمعالج والمحرر وملف الجهة
/** @param {{ program_name?: string, cohort_name?: string, via?: string }|null} op */
// اسم يبدأ بكلمة «برنامج» لا تسبقه الكلمة نفسها مرة أخرى
const programRef = (name = '') => (/^برنامج(\s|$)/.test(name) ? `«${name}»` : `برنامج «${name}»`);
export const orgProgramLine = (op) => (!op ? ''
  : op.via === 'current' ? `من دفعة الجهة الحالية «${op.cohort_name}»: ${programRef(op.program_name)}.`
    : `من آخر دفعة للجهة «${op.cohort_name}»: ${programRef(op.program_name)}.`);

// ── حراس المشاركين الأحياء ──
// التقدم مربوط بمعرف المتطلب، ومعرفات برنامج آخر غيرها، فمن ينتقل بين برنامجين يفقد ما أنجزه من رحلته
const byParticipant = (enrollments) => {
  const m = new Map();
  for (const e of enrollments || []) { if (!m.has(e.participant_id)) m.set(e.participant_id, []); m.get(e.participant_id).push(e); }
  return m;
};
/** عدد المشاركين بالعربية: مشارك واحد، مشاركان، 3 مشاركين، 11 مشاركًا @param {number} n */
export const peopleCount = (n) => countAr(n, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا');
// أثر الحفظ على من لهم تقدم: pickCohort بالدفعات قبل الحفظ وبعده لكل مشارك.
// moved: من تتغير دفعته إلى دفعة على برنامج آخر (أو بلا دفعة)، دخولًا إلى الدفعة أو خروجًا منها أو من الدفعة المفتوحة.
// stay: من يبقى في الدفعة نفسها ويتغير برنامجها. الملحق يدويًا يبقى في دفعته فلا يُعد إلا إن تغير برنامجها
/** @param {{ participants?: any[], enrollments?: any[], progress?: any[] }} world @param {any[]} before @param {any[]} after */
export function moveImpact({ participants = [], enrollments = [], progress = [] } = {}, before = [], after = []) {
  const has = new Set((progress || []).map((r) => r.participant_id));
  const byP = byParticipant(enrollments);
  const from = new Map(), to = new Map();
  let moved = 0, stay = 0;
  for (const p of participants || []) {
    if (!has.has(p.id)) continue;
    const ctx = { enrollments: byP.get(p.id) || [], organizationId: p.organization_id || null };
    const a = pickCohort({ ...ctx, cohorts: before }).cohort;
    if (!a) continue;
    const z = pickCohort({ ...ctx, cohorts: after }).cohort;
    if ((z?.program_id ?? null) === a.program_id) continue;
    if (z?.id === a.id) { stay++; continue; }
    moved++;
    from.set(a.id, a.name || '');
    to.set(z?.id || '', z?.name || '');
  }
  const list = (m) => [...m].map(([id, name]) => ({ id: id || null, name }));
  return { moved, stay, from: list(from), to: list(to) };
}
// الإلحاق الصريح بدفعة (admin.cohort-enroll): من له تقدم وتنقله الإلحاقة من دفعة على برنامج إلى دفعة على برنامج آخر.
// الإلحاقة تسحب تسجيلاته الأخرى وتجعل الدفعة صريحة له، فدفعته بعدها هي الهدف أيًا كانت جهته (pickCohort)
/** @param {{ participants?: any[], enrollments?: any[], progress?: any[], cohorts?: any[] }} world @param {any} target */
export function enrollImpact({ participants = [], enrollments = [], progress = [], cohorts = [] } = {}, target) {
  const has = new Set((progress || []).map((r) => r.participant_id));
  const byP = byParticipant(enrollments);
  const from = new Map();
  let moved = 0;
  for (const p of participants || []) {
    if (!has.has(p.id) || !target) continue;
    // على الإلحاق وحده (تصور المرحلة 4): من لم يكن ملحقًا لا دفعة له يُنقل منها، فلا يُعد منقولًا
    const { cohort: a, via } = pickCohort({ enrollments: byP.get(p.id) || [], cohorts });
    if (via !== 'enrollment' || !a || a.id === target.id || a.program_id === target.program_id) continue;
    moved++;
    from.set(a.id, a.name || '');
  }
  return { moved, from: [...from].map(([id, name]) => ({ id, name })), to: target ? [{ id: target.id, name: target.name || '' }] : [] };
}
// الدفعات بعد حفظ cohort: تحل محل نسختها القائمة أو تُضاف
export const cohortsAfter = (cohorts = [], cohort) => [...(cohorts || []).filter((c) => c.id !== cohort.id), cohort];
// فتح دفعة جهة: من ينقلهم إليها من دفعة جهتهم أو من الدفعة المفتوحة على برنامج آخر
/** @param {{ cohorts?: any[], participants?: any[], enrollments?: any[], progress?: any[] }} world @param {any} cohort */
export function orgMoveImpact(world = {}, cohort) {
  if (!cohort?.organization_id || cohort.is_default) return { count: 0, from: [] };
  const cohorts = world.cohorts || [];
  const people = (world.participants || []).filter((p) => p.organization_id === cohort.organization_id);
  const r = moveImpact({ ...world, participants: people }, cohorts, cohortsAfter(cohorts, cohort));
  return { count: r.moved, from: r.from };
}
// أعضاء الدفعة فعلًا (pickCohort) الذين لهم تقدم: بهم يُرفض تغيير برنامجها
/** @param {{ cohorts?: any[], participants?: any[], enrollments?: any[], progress?: any[] }} world @param {string} cohortId */
export function cohortProgressCount({ cohorts = [], participants = [], enrollments = [], progress = [] } = {}, cohortId) {
  const has = new Set((progress || []).map((r) => r.participant_id));
  const byP = byParticipant(enrollments);
  return (participants || []).filter((p) => has.has(p.id)
    && pickCohort({ enrollments: byP.get(p.id) || [], cohorts, organizationId: p.organization_id || null }).cohort?.id === cohortId).length;
}
const cohortNames = (list) => (list || []).map((c) => (c.id ? `«${c.name}»` : 'بلا دفعة')).join('، ');
// نص سؤال النقل، واحد للخادم ونموذج الدفعة. العدد فاعل «ينتقل» فيُصاغ بالرفع
// enroll: نقل محددين بأعينهم، فالملحق يدويًا ينتقل كغيره ولا يُقال إنه باقٍ
/** @param {{ affected?: number, from?: any[], to?: any[] }} r @param {{ enroll?: boolean }} [opt] */
// repeat: من بينهم من أتم البرنامج نفسه من قبل. النقل لا يبدأ له رحلة ولا نتيجة جديدة، فيُقال قبل النقل
// asked: المبادرة لها سؤالها في النافذة نفسها، فلا يُقال إنها باقية
const repeatText = (n, asked = false) => (n === 1 ? `مشارك واحد أتمّ هذا البرنامج من قبل. نقله لا يبدأ رحلة جديدة، ${asked ? 'وتبقى نتيجته كما هي' : 'وتبقى نتيجته ومبادرته كما هما'}.`
  : `${peopleCount(n)} أتمّوا هذا البرنامج من قبل. نقلهم لا يبدأ رحلة جديدة، ${asked ? 'وتبقى نتائجهم كما هي' : 'وتبقى نتائجهم ومبادراتهم كما هي'}.`);
export function moveConfirmText(r, { enroll = false } = {}) {
  const n = Number(r?.affected) || 0;
  const again = Number(r?.repeat) || 0;
  if (again) return [n ? moveConfirmText({ ...r, repeat: 0 }, { enroll }) : '', repeatText(again, !!r?.finished)].filter(Boolean).join(' ');
  const from = cohortNames(r?.from) || 'دفعتهم الحالية';
  const to = r?.to?.length ? cohortNames(r.to) : 'دفعة أخرى';
  const lose = n === 1 ? 'ويفقد ما أنجزه من رحلته' : 'ويفقد كل منهم ما أنجزه من رحلته';
  if (enroll) return `ينتقل ${peopleCount(n)} من ${from} إلى ${to} على برنامج آخر، ${lose}، فالتقدم مربوط بمتطلبات البرنامج.`;
  return `بهذا الحفظ ينتقل تلقائيًا ${peopleCount(n)} من ${from} إلى ${to} على برنامج آخر، ${lose}، فالتقدم مربوط بمتطلبات البرنامج. الملحقون يدويًا بدفعة أخرى باقون فيها.`;
}
export const programLockedText = (n) => `لا يتغير برنامج دفعة لأعضائها تقدم: فيها ${peopleCount(n)} بتقدم مربوط بمتطلبات برنامجها. أنشئ دفعة جديدة على البرنامج الآخر.`;

// هل يستطيع جمهور المرحلة إكمالها؟ الجمهور null: من لا يطابق مستواه بندًا مقيدًا فيرى العامة وحدها،
// و{d, l}: من مستواه l في البعد d فيرى العامة ومقيدات (d, l). البند بلا بعد أو بلا مستوى للجميع (requirementApplies)
const seesItem = (r, aud) => !r.dimension || !r.level || (!!aud && aud.d === r.dimension && aud.l === r.level);
function canComplete(items, complete, aud, hidden) {
  const mine = items.filter((x) => seesItem(x, aud) && !hidden.has(x.code));
  // بالقاعدتين: بند يُعد وحده يكمل المرحلة، فالاختياري لا يكملها ولو كانت «بأي متطلب» (optional.js)
  return complete === 'any' ? mine.some(countedDef) : mine.some(countedDef);
}
// مراحل يتركها الإخفاء بلا بند ظاهر يكملها لجمهور ما كان يكملها قبله: «بمتطلباتها الإلزامية» بلا إلزامي ظاهر،
// و«بأي متطلب» بلا بند ظاهر. تُعد فقط المرحلة التي يقف عليها غيرها: إلزامية (تنتظرها ما بعدها) أو مسماة في «بعد مراحل»
/** @param {any[]} stages @param {any[]} requirements @param {string[]} hidden */
export function hideBreaksStage(stages = [], requirements = [], hidden = []) {
  const h = new Set(hidden || []);
  if (!h.size) return [];
  const live = (stages || []).filter((s) => s.active !== false);
  const gating = new Set(live.filter((s) => stageRules(s).mode === 'required').map((s) => s.key));
  for (const s of live) { const r = stageRules(s); if (r.unlock === 'stages') for (const k of r.after) gating.add(k); }
  const none = new Set();
  return live.filter((s) => {
    const { complete } = stageRules(s);
    if (!gating.has(s.key) || complete === 'approval') return false;
    const items = (requirements || []).filter((r) => r.active !== false && r.stage_key === s.key);
    const auds = [null, ...new Map(items.filter((r) => r.dimension && r.level).map((r) => [`${r.dimension}|${r.level}`, { d: r.dimension, l: r.level }])).values()];
    return auds.some((a) => canComplete(items, complete, a, none) && !canComplete(items, complete, a, h));
  }).map((s) => ({ key: s.key, title_ar: s.title_ar }));
}
// ما كسره الإخفاء الجديد ولم يكن مكسورًا قبله: مجموعة قائمة لم تُمس لا تمنع حفظ الدفعة
/** @param {{ key: string }[]} now @param {{ key: string }[]} was */
export const newlyBroken = (now = [], was = []) => (now || []).filter((s) => !(was || []).some((w) => w.key === s.key));
/** @param {{ key: string, title_ar?: string }[]} broken */
export const hideBreaksMessage = (broken) => `إخفاء هذه البنود يترك مرحلة «${broken.map((s) => s.title_ar || s.key).join('»، «')}» بلا بند ظاهر يكملها لبعض الأعضاء أو كلهم، فلا تكتمل لهم أبدًا وتُقفل ما بعدها. أبقِ فيها بندًا ظاهرًا يكملها، أو غيّر قاعدة اكتمالها في رحلة البرنامج أولًا.`;
// رموز تعتمد عليها ميزة أخرى: إخفاؤها جائز، والتحذير ظاهر في نموذج الدفعة
export const CODE_FEATURES = { 'E-MGR': 'يكتمل بتقدير المدير المباشر بعد البرنامج، وإخفاؤه يوقف هذا الاكتمال لأعضاء الدفعة' };

// ما يُخصَّص لكل دفعة من إعداد النشاط. الباقي ثابت في البرنامج.
export const DELIVERY_FIELDS = {
  workshop: ['verify', 'format'],
  coaching: ['mode', 'location_ar', 'booking_url', 'instant_url', 'coach_email'],
};

// تخصيص الدفعة لمتطلب: يُدمج فوق إعداد البرنامج ويمر بالتحقق نفسه.
// تخصيص غير صالح لا يكسر الرحلة؛ يبقى إعداد البرنامج.
// صيغ الأيام التدريبية في دفعة: حضورية (الأصل)، أو تدريب ذاتي بالكتاب: كل باب يوم، ويكتمل بقراءة الأبواب واجتياز أسئلتها
export const WORKSHOP_FORMATS = ['sessions', 'handbook'];
export const HANDBOOK_DAYS_TITLE = 'الأيام التدريبية بالكتاب: باب لكل يوم ({days:T-ATTEND})';
export function applyDelivery(req, override) {
  const keys = DELIVERY_FIELDS[req?.kind];
  if (!keys || !override || typeof override !== 'object') return req;
  if (req.kind === 'workshop' && override.format === 'handbook') {
    // المتطلب نفسه (المعرّف والرمز) يصير قراءة، فلا يُنشأ محتوى ثانٍ ولا يضيع ما أُنجز
    return { ...req, kind: 'reading', title_ar: HANDBOOK_DAYS_TITLE.replace('T-ATTEND', req.code),
      // فصول المسار ومحوره (تصور المرحلة 3، القرار 6)، والبقية متاحة اختيارية
      config: { scope: 'track', quiz: true, sessions_required: req.config?.sessions_required || SESSION_DEFAULTS.sessions_required }, delivery: { format: 'handbook' } };
  }
  const pick = Object.fromEntries(keys.filter((k) => override[k] != null && override[k] !== '').map((k) => [k, override[k]]));
  if (!Object.keys(pick).length) return req;
  try {
    return { ...req, config: cleanConfig(req.kind, { ...(req.config || {}), ...pick }, req.config || {}), delivery: pick };
  } catch {
    return req;
  }
}

// تخصيصات الدفعة كما يحفظها المشرف: مفاتيح معروفة لمتطلبات موجودة، بقيم صالحة.
// المفتاح المحجوز journey (عتبة المتابعة وحد الكوتش الأدنى) معلّق: لا كاتب له ولا قارئ، فلا يُقبل جديد من المرسَل،
// وما خُزّن منه قبلًا (stored) ينقل كما هو بلا مسح ولا تعديل
export function cleanDelivery(delivery, requirements, stored) {
  const out = {};
  const byCode = new Map((requirements || []).map((r) => [r.code, r]));
  if (stored && typeof stored === 'object' && stored.journey != null) out.journey = stored.journey;
  // إعداد الاجتياز للدفعة (المرحلة هـ) كاتبه admin.cohort-pass وحده، فيبقى كما هو
  if (stored && typeof stored === 'object' && stored.pass != null) out.pass = stored.pass;
  for (const [code, v] of Object.entries(delivery && typeof delivery === 'object' ? delivery : {})) {
    if (code === 'journey' || code === 'pass') continue;
    const r = byCode.get(code);
    const keys = DELIVERY_FIELDS[r?.kind];
    if (!keys || !v || typeof v !== 'object') continue;
    const pick = Object.fromEntries(keys.filter((k) => v[k] != null && String(v[k]).trim() !== '').map((k) => [k, typeof v[k] === 'string' ? v[k].trim() : v[k]]));
    if (!Object.keys(pick).length) continue;
    if ('format' in pick && !WORKSHOP_FORMATS.includes(pick.format)) throw new Error('صيغة الأيام التدريبية غير معروفة');
    if (pick.format === 'sessions') delete pick.format;
    if (!Object.keys(pick).length) continue;
    cleanConfig(r.kind, { ...(r.config || {}), ...pick }, r.config || {}); // يرمي برسالة واضحة إن كانت قيمة غير صالحة
    out[code] = pick;
  }
  return out;
}

// تعريف الرحلة لدفعة: لقطة النسخة المثبتة أو صفوف البرنامج الحالية، ثم تخصيص الدفعة.
// والمدة الخاصة بالدفعة (days في خطتها، R2a): duration_days يُكتب بالمدة الفعلية (planStages)، فيصح نص {duration} عند
// المشارك وتقرأ المعالم والخريطة المدة نفسها التي يحسبها cohortPlan. نص المدة الثابت (بلا {duration}) لا يُمس
// والإيقاف للدفعة (off في خطتها، R2b): المرحلة الموقوفة تسقط من رحلة المشارك كما تسقط غير النشطة، ومعها بنودها، وقواعد ما
// ينتظرها تُعاد كتابتها (planRules، القرار 22) فلا يُقفل أحد إلى الأبد. ما أنجزه فيها محفوظ في صفوفه ويعود إن أُعيد تشغيلها.
// والتوازي للدفعة (with وoffset في خطتها، R3a): قاعدة «تسير مع» من الخطة فوق قاعدة النسخة (planWithRules)، والإزاحة لا تقفل
// stages_off: الموقوفة بأسمائها ومواضعها لمن يعرضها باهتة (خريطة ملف الدفعة)، وrewrites: القواعد التي أُعيدت كتابتها
export function cohortDefinition({ live, version, cohort }) {
  const base = version?.data || live || { stages: [], requirements: [] };
  const delivery = cohort?.delivery || {};
  const active = (base.stages || []).filter((s) => s.active !== false);
  const sched = cohort ? planSchedule(cohort) : {};
  const off = cohort ? planOffKeys(sched) : new Set();
  // التوازي الخاص بالدفعة (R3a): «تسير مع» من خطتها فوق قاعدة النسخة، فتُفتح مع بداية مرجعها كما تُرسم معه. والإزاحة
  // تخطيط للتواريخ وحدها لا يقرؤها resolveStages، فلا يُقفل أحد حتى يحين موعدها (القرار 6)
  const { stages, rewrites } = planRules(planWithRules(active.filter((s) => !off.has(s.key)), sched), off);
  // سبرنت أوقفته الدفعة لا يسقط محتواه: ينطوي في جاره (sprint.js)
  const reqs = off.size ? foldOffSprints(active, (base.requirements || []).filter((r) => r.active !== false), off) : (base.requirements || []);
  const offReqs = (base.requirements || []).filter((r) => r.active !== false && off.has(r.stage_key));
  const folded = new Set(off.size ? reqs.filter((r) => r.folded_from).map((r) => r.id) : []);
  return {
    stages: planStages(stages, cohort?.schedule),
    requirements: reqs.filter((r) => r.active !== false && !off.has(r.stage_key)).map((r) => applyDelivery(r, delivery[r.code])),
    // والقواعد معها لتعرف الخريطة الخدمة الموقوفة (T2) فتضعها في «الخدمات» لا محطة على المسار
    stages_off: active.filter((s) => off.has(s.key)).map((s) => ({ key: s.key, title_ar: s.title_ar, phase: s.phase || null, sort: s.sort ?? 0, ...(s.rules ? { rules: s.rules } : {}) })),
    // بنود المراحل الموقوفة بمراحلها: ليُعرف من عمل في مرحلة قبل إيقافها، فيُقال له إنها أُوقفت لدفعته ولا تختفي بلا تفسير
    requirements_off: offReqs.filter((r) => !folded.has(r.id)).map((r) => ({ id: r.id, stage_key: r.stage_key })),
    rule_rewrites: rewrites,
  };
}

// تعريف الدفعة كما تقرؤه نوافذها (P5): مراحل نسختها المثبتة أو البرنامج الحي، ومتطلباتها كما في البرنامج بلا تخصيص
// التنفيذ (حقول التنفيذ تقارن به)، ولكل متطلب مرحلته وقاعدتها وعلامة hidden. المخفي لا يُحذف: يبقى في القائمة بعلامته،
// ورموز الإخفاء التي لا بند لها في هذا التعريف تبقى في hidden كما هي فلا يمحوها حفظ.
/** @param {{ live?: any, version?: any, cohort?: any }} input */
export function cohortDefinitionView({ live, version, cohort }) {
  const base = cohortDefinition({ live, version, cohort: null });
  const stages = [...base.stages].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const order = new Map(stages.map((s, i) => [s.key, i]));
  const stageOf = new Map(stages.map((s) => [s.key, s]));
  const hidden = Array.isArray(cohort?.hidden_requirements) ? cohort.hidden_requirements : [];
  const h = new Set(hidden);
  const requirements = base.requirements
    .map((r) => ({ ...r, stage_title_ar: stageOf.get(r.stage_key)?.title_ar || null, stage_rules: stageOf.get(r.stage_key)?.rules || {}, stage_active: stageOf.has(r.stage_key), hidden: h.has(r.code) }))
    .sort((a, b) => (order.get(a.stage_key) ?? 1e9) - (order.get(b.stage_key) ?? 1e9) || (a.sort ?? 0) - (b.sort ?? 0));
  return { stages, requirements, hidden };
}

// لقطة البرنامج: المراحل والمتطلبات بمعرفاتها، بلا أعمدة التتبع.
// الأعمدة نفسها يحذفها ترحيل التثبيت 20261116110000 من لقطته (اختبار تطابق في vitest)
export const SNAP_COLUMNS_DROPPED = ['program_id', 'created_at', 'updated_at'];
const SNAP_DROP = new Set(SNAP_COLUMNS_DROPPED);
const snapRow = (r) => Object.fromEntries(Object.entries(r).filter(([k]) => !SNAP_DROP.has(k)));
export function programSnapshot(stages, requirements) {
  return {
    stages: (stages || []).map(snapRow).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)),
    requirements: (requirements || []).map(snapRow).sort((a, b) => String(a.stage_key).localeCompare(String(b.stage_key)) || (a.sort ?? 0) - (b.sort ?? 0)),
  };
}

// استرجاع نسخة إلى مسودة البرنامج: ما في النسخة يُكتب كما هو، وما ليس فيها
// يُعطَّل ولا يُحذف، فلا يضيع تقدم مشارك أو دليل مرتبط به.
export function restorePlan(snapshot, live) {
  const snapStages = new Set((snapshot?.stages || []).map((s) => s.key));
  const snapReqs = new Set((snapshot?.requirements || []).map((r) => r.id));
  return {
    stages: (snapshot?.stages || []).map((s) => ({ ...s })),
    requirements: (snapshot?.requirements || []).map((r) => ({ ...r })),
    disableStages: (live?.stages || []).filter((s) => !snapStages.has(s.key) && s.active !== false).map((s) => s.key),
    disableRequirements: (live?.requirements || []).filter((r) => !snapReqs.has(r.id) && r.active !== false).map((r) => r.id),
  };
}

// الفرق بين نسختين (أو نسخة والمسودة): ما أُضيف وما حُذف وما تغيّر من المتطلبات، والمراحل في stages بالشكل نفسه.
// مفاتيح المتطلبات في أعلى الكائن كما كانت، فما يقرؤها قبل المراحل لا يتأثر
const REQ_DIFF_FIELDS = ['stage_key', 'title_ar', 'kind', 'required', 'dimension', 'level', 'config', 'help_ar', 'needs_review'];
// المرحلة الموقوفة كالمحذوفة، فتغيّر «active» يظهر إضافةً أو حذفًا لا تغيّرًا. والمدة ونص المدة في الفرق (R0)، فمعاينة
// الترقية لا تسكت عن تغيير أيام مرحلة. و«active» في القائمة احتياط لصف يصل الفرق بلا ترشيح الموقوف
export const STAGE_DIFF_FIELDS = ['title_ar', 'sort', 'rules', 'phase', 'duration_days', 'active', 'duration_label'];
function diffBy(fromRows, toRows, key, fields, label, moved = new Set()) {
  const a = new Map((fromRows || []).filter((r) => r.active !== false).map((r) => [key(r), r]));
  const b = new Map((toRows || []).filter((r) => r.active !== false).map((r) => [key(r), r]));
  const val = (x, f) => JSON.stringify(f === 'needs_review' ? !!x[f] : x[f] ?? null);
  const same = (x, y) => fields.every((f) => val(x, f) === val(y, f)) && !moved.has(key(y));
  return {
    added: [...b.values()].filter((r) => !a.has(key(r))).map(label),
    removed: [...a.values()].filter((r) => !b.has(key(r))).map(label),
    changed: [...b.values()].filter((r) => a.has(key(r)) && !same(a.get(key(r)), r)).map(label),
  };
}
// بنود بقيت في مرحلتها وتغيّر ترتيبها فيما بينها: يُقارن الترتيب لا رقمه، فإضافة بند بينها ليست نقلًا لها
function reordered(from, to) {
  const list = (v) => (v?.requirements || []).filter((r) => r.active !== false).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || String(a.id).localeCompare(String(b.id)));
  const a = list(from), b = list(to), was = new Map(a.map((r) => [r.id, r.stage_key])), is = new Map(b.map((r) => [r.id, r.stage_key]));
  const stay = (rows) => { const by = {}; for (const r of rows) if (was.has(r.id) && was.get(r.id) === is.get(r.id)) (by[r.stage_key] ||= []).push(r.id); return by; };
  const x = stay(a), y = stay(b);
  return new Set(Object.keys(y).flatMap((k) => y[k].filter((id, i) => x[k][i] !== id)));
}
// سبرنتات انتقل منها معلم أو إليها منذ النسخة. لا يُقارن إلا حين تحمل اللقطتان مواضع المعالم (withMilestones)
function marksMoved(from, to) {
  const a = from?.milestone_stages, b = to?.milestone_stages;
  return new Set(a && b ? Object.keys(a).filter((id) => id in b && (a[id] || null) !== (b[id] || null)).flatMap((id) => [a[id], b[id]]).filter(Boolean) : []);
}
export function programDiff(from, to) {
  const reqs = diffBy(from?.requirements, to?.requirements, (r) => r.id, REQ_DIFF_FIELDS, (r) => ({ code: r.code, title: r.title_ar }), reordered(from, to));
  const stages = diffBy(from?.stages, to?.stages, (s) => s.key, STAGE_DIFF_FIELDS, (s) => ({ key: s.key, title: s.title_ar }), marksMoved(from, to));
  return { ...reqs, stages };
}
// معرفات المتطلبات التي تختفي من رحلة الدفعة بالانتقال من لقطة إلى أخرى (المحذوف والموقوف)، لعدّ من له تقدم فيها
export function removedRequirementIds(from, to) {
  const kept = new Set((to?.requirements || []).filter((r) => r.active !== false).map((r) => r.id));
  return (from?.requirements || []).filter((r) => r.active !== false && !kept.has(r.id)).map((r) => r.id);
}

// خطة ترقية دفعة من نسخة إلى أخرى: ما يتغير على أعضائها، وما يُسقط من إعداد الدفعة لأنه لا مكان له في الهدف
// (تخصيص تنفيذ لنشاط غير موجود، وموعد مرحلة ليست فيه، ووضع عمل لمرحلة ليست فيه)، وهل يكسر إخفاؤها مرحلة في الهدف.
// blocked: نص الرفض إن ترك الإخفاء مرحلة في الهدف بلا بند يكملها (كما في cohortSave) أو لم يصلح تخصيص التنفيذ عليه
/** @param {{ cohort: any, from: any, to: any }} input */
export function upgradePlan({ cohort, from, to }) {
  const c = cohort || {};
  const toStages = to?.stages || [], toReqs = to?.requirements || [];
  const keys = toStages.map((s) => s.key);
  const titles = Object.fromEntries([...(from?.stages || []), ...toStages].map((s) => [s.key, s.title_ar]));
  const reqTitle = new Map([...(from?.requirements || []), ...toReqs].map((r) => [r.code, r.title_ar]));
  let delivery = c.delivery || {}, deliveryError = '';
  try { delivery = cleanDelivery(c.delivery || {}, toReqs, c.delivery); } catch (e) { deliveryError = /** @type {Error} */ (e).message; }
  let schedule = c.schedule || {}, droppedStages = [];
  try { const rep = cleanScheduleReport(c.schedule || {}, keys, titles); schedule = rep.schedule; droppedStages = rep.dropped; } catch { /* جدول قائم غير صالح يبقى كما هو */ }
  const modes = cleanStageModes(c.stage_modes || {}, keys);
  const hidden = Array.isArray(c.hidden_requirements) ? c.hidden_requirements : [];
  const worse = newlyBroken(hideBreaksStage(toStages, toReqs, hidden), hideBreaksStage(from?.stages || [], from?.requirements || [], hidden));
  const dropped = {
    delivery: Object.keys(c.delivery || {}).filter((k) => !(k in delivery)).map((k) => reqTitle.get(k) || k),
    schedule: droppedStages.map((k) => titles[k] || k),
    stage_modes: Object.keys(c.stage_modes || {}).filter((k) => !(k in modes)).map((k) => titles[k] || k),
  };
  const blocked = deliveryError ? `تخصيص التنفيذ في الدفعة لا يصلح على هذه النسخة: ${deliveryError}` : worse.length ? hideBreaksMessage(worse) : '';
  return { diff: programDiff(from, to), dropped, blocked, patch: { delivery, schedule, stage_modes: modes } };
}

// ── القياس البعدي: هل تغيّر شيء فعلًا؟ ──
// لا يُكتفى بفرق الدرجتين، لأن أي فرق صغير قد يكون خطأ قياس. المرجع:
//   الفرق القابل للمقارنة: المؤشر المركّب قبل وبعد بالجوانب المشتركة فقط،
//     فإن غاب جانب عن أحد النموذجين لا يدخل في أي منهما.
//   مؤشر التغير الموثوق (Jacobson و Truax 1991): الفرق مقسومًا على خطأ
//     الفرق المعياري، ولا يُعدّ التغير حقيقيًا قبل 1.96 (ثقة 95%).
//   التغير المعياري (Marx و Cummings 2007): نسبة ما تحقق من المساحة
//     المتاحة للتحسن، فلا يُظلم من بدأ مرتفعًا.
//   القياس الرجعي (Howard 1980): يقدّر المشارك ممارسته قبل البرنامج بعد
//     أن عرف المعيار، لأن تقديره الأول كثيرًا ما يكون متضخمًا (انزياح الاستجابة).
//   التثليث: لا يُحكم بالتغير من مصدر ذاتي وحده.

const r1 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
const r2 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);

export const IMPACT_DEFAULTS = { rci_reliability: 0.75, rci_sd: 15, min_n: 50, rater_threshold: 15, rci_practice: 0 };

// ثبات أداة أطول بعدد k من أمثالها (Spearman و Brown)
export const spearmanBrown = (r, k) => (r == null ? null : r2((k * r) / (1 + (k - 1) * r)));

// المؤشر المركّب بالجوانب الموجودة في القياسين معًا
export function comparableComposite(pre, post, model = DEFAULT_MODEL) {
  const m = { ...DEFAULT_MODEL, ...(model || {}) };
  const w = { knowledge: Number(m.w_knowledge), skill: Number(m.w_skill), behavior: Number(m.w_behavior) };
  const tiers = TIERS.filter((t) => pre?.[t] != null && post?.[t] != null && w[t] > 0);
  const wsum = tiers.reduce((a, t) => a + w[t], 0);
  if (!wsum) return { tiers, pre: null, post: null };
  const c = (p) => r1(tiers.reduce((a, t) => a + w[t] * Number(p[t]), 0) / wsum);
  return { tiers, pre: c(pre), post: c(post) };
}

export function normalizedChange(pre, post) {
  if (pre == null || post == null) return null;
  if (post > pre) return pre >= 100 ? null : r2((post - pre) / (100 - pre));
  if (post < pre) return pre <= 0 ? null : r2((post - pre) / pre);
  return 0;
}

// practice: ما يُتوقع أن يكسبه المشارك من تكرار الأسئلة وحده، يُطرح من
// الفرق قبل القسمة (Chelune وزملاؤه 1993). يُطرح من المكسب الموجب وحده،
// فالتكرار يرفع الدرجة ولا يخفضها، وطرحه من التراجع يضخّمه؛ ومكسب أصغر من
// أثر التكرار يُعدّ صفرًا لا تراجعًا.
export function reliableChange(pre, post, sd, reliability, practice = 0) {
  if (pre == null || post == null) return { rci: null, reliable: false, direction: null, threshold: null };
  const sem = Number(sd) * Math.sqrt(Math.max(0, 1 - Number(reliability)));
  const sdiff = Math.SQRT2 * sem;
  if (!(sdiff > 0)) return { rci: null, reliable: false, direction: null, threshold: null };
  const p = Math.max(0, Number(practice) || 0);
  const diff = post - pre;
  const rci = (diff > 0 ? Math.max(0, diff - p) : diff) / sdiff;
  const reliable = Math.abs(rci) >= 1.96;
  return { rci: r2(rci), reliable, direction: reliable ? (rci > 0 ? 'up' : 'down') : 'flat', threshold: r1(1.96 * sdiff + p) };
}

// ثبات المؤشر المركّب الموزون لكل إطار وللمؤشر الكلي: ألفا طبقي
// (Cronbach و Schönemann و McKie 1965)، كل جانب طبقة بوزنه في المؤشر.
// يُحسب لكل صيغة على من أجاب كل أسئلتها في الجانب دون "لا ينطبق"، ثم
// يُجمع بين الصيغتين بوزن العدد. tiers: الجوانب الداخلة في المؤشر
// (الثلاثة، أو المعرفة والمواقف لحكم الاختبار وحده).
// rows: [{ assessment_id, question_id, score }]، forms: { assessment_id: 'A' | 'B' }
export function compositeReliability(questions, rows, { forms = {}, model = DEFAULT_MODEL, tiers = TIERS } = {}) {
  const m = { ...DEFAULT_MODEL, ...(model || {}) };
  const w = { knowledge: Number(m.w_knowledge), skill: Number(m.w_skill), behavior: Number(m.w_behavior) };
  const use = tiers.filter((t) => w[t] > 0);
  const W = use.reduce((a, t) => a + w[t], 0);
  const byQ = new Map(questions.filter((q) => q.active !== false).map((q) => [q.id, q]));
  const people = new Map();
  for (const r of rows) {
    const q = byQ.get(r.question_id);
    if (!q || r.score == null || Number(r.score) < 0) continue;
    if (!people.has(r.assessment_id)) people.set(r.assessment_id, new Map());
    people.get(r.assessment_id).set(q.id, Number(r.score));
  }
  const groups = new Map();
  for (const aid of people.keys()) {
    const g = forms[aid] || '';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(aid);
  }
  // لكل إطار وجانب: ألفا وتباين النسبة، مجموعَين بين الصيغ
  const strata = {};
  const pctOf = {};   // aid -> dim -> tier -> نسبة على أسئلة صيغته كاملة
  for (const d of DIMENSIONS) {
    for (const t of use) {
      let nA = 0, sA = 0, nV = 0, sV = 0;
      for (const [g, aids] of groups) {
        const items = questions.filter((q) => byQ.has(q.id) && q.dimension === d && q.tier === t && (!q.form || q.form === g));
        // optional-exempt: أسئلة أداة القياس (ثبات كرونباخ) لا بنود رحلة
        if (!items.length) continue;
        const max = items.reduce((a, q) => a + (maxScore(q) || 1), 0);
        const complete = aids.filter((aid) => items.every((q) => people.get(aid).has(q.id)));
        const mat = complete.map((aid) => items.map((q) => people.get(aid).get(q.id)));
        const pcts = mat.map((row) => (row.reduce((a, b) => a + b, 0) / max) * 100);
        complete.forEach((aid, i) => { (((pctOf[aid] ||= {})[d] ||= {})[t] = pcts[i]); });
        // optional-exempt: أسئلة أداة القياس لا بنود رحلة
        const alpha = items.length > 1 ? cronbachAlpha(mat) : null;
        if (alpha != null) { nA += complete.length; sA += alpha * complete.length; }
        if (pcts.length > 1) { nV += pcts.length - 1; sV += variance(pcts) * (pcts.length - 1); }
      }
      (strata[d] ||= {})[t] = { alpha: nA ? sA / nA : null, v: nV ? sV / nV : null };
    }
  }
  const composite = (aid, d) => {
    const p = pctOf[aid]?.[d];
    if (!p || !use.every((t) => p[t] != null)) return null;
    return use.reduce((a, t) => a + w[t] * p[t], 0) / W;
  };
  const strat = (cells, comps) => {
    const vC = comps.length > 2 ? variance(comps) : 0;
    if (!(vC > 0) || cells.some((c) => c.s.alpha == null || c.s.v == null)) return { n: comps.length, alpha: null, sd: comps.length > 2 ? r2(Math.sqrt(vC)) : null };
    const err = cells.reduce((a, c) => a + c.k * c.k * c.s.v * (1 - c.s.alpha), 0);
    return { n: comps.length, alpha: r2(Math.max(0, 1 - err / vC)), sd: r2(Math.sqrt(vC)) };
  };
  const out = { dims: {}, overall: null };
  const aids = [...people.keys()];
  for (const d of DIMENSIONS) {
    const comps = aids.map((aid) => composite(aid, d)).filter((x) => x != null);
    out.dims[d] = strat(use.map((t) => ({ k: w[t] / W, s: strata[d][t] })), comps);
  }
  const overall = aids.map((aid) => {
    const cs = DIMENSIONS.map((d) => composite(aid, d));
    return cs.every((x) => x != null) ? cs.reduce((a, b) => a + b, 0) / DIMENSIONS.length : null;
  }).filter((x) => x != null);
  out.overall = strat(DIMENSIONS.flatMap((d) => use.map((t) => ({ k: w[t] / W / DIMENSIONS.length, s: strata[d][t] }))), overall);
  return out;
}

// معادلة المتوسط بين الصيغتين (Kolen و Brennan): في القياس المبدئي وُزّعت
// الصيغتان على المشاركين توزيعًا متوازنًا، ففرق متوسطيهما فرق صعوبة لا فرق
// قدرة. لكل صيغة وإطار وجانب: كم تزيد عن متوسط الصيغتين (يُطرح من الدرجة).
// results: [{ form, dims: { dimension: { knowledge, skill } } }]
export function formOffsets(results, { minN = IMPACT_DEFAULTS.min_n } = {}) {
  const by = Object.fromEntries(FORMS.map((f) => [f, (results || []).filter((r) => r.form === f)]));
  if (FORMS.some((f) => by[f].length < minN)) return null;
  const out = Object.fromEntries(FORMS.map((f) => [f, {}]));
  for (const d of DIMENSIONS) {
    for (const t of ['knowledge', 'skill']) {
      const means = Object.fromEntries(FORMS.map((f) => {
        const xs = by[f].map((r) => r.dims?.[d]?.[t]).filter((x) => x != null).map(Number);
        return [f, xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null];
      }));
      if (FORMS.some((f) => means[f] == null)) continue;
      const mid = FORMS.reduce((a, f) => a + means[f], 0) / FORMS.length;
      for (const f of FORMS) ((out[f][d] ||= {})[t] = r1(means[f] - mid));
    }
  }
  return out;
}

// تطبيق المعادلة على نتيجة قياس بصيغته
export function equate(result, form, offsets) {
  if (!result || !form || !offsets?.[form]) return result;
  const out = {};
  for (const [d, r] of Object.entries(result)) {
    const o = offsets[form][d] || {};
    const fix = (x, k) => (x == null ? x : r1(Math.min(100, Math.max(0, x - (o[k] || 0)))));
    out[d] = { ...r, knowledge: fix(r.knowledge, 'knowledge'), skill: fix(r.skill, 'skill') };
  }
  return out;
}

// أثر التكرار على جانب المواقف بنقاط النسبة: ما زاده كسب المواقف المشتركة
// (المكررة) على كسب الموازية (الجديدة على المشارك)، مضروبًا في حصة المشترك
// من المواقف (anchorShareOf من الأداة، لا 0.5 افتراضًا).
// pairs: [{ pre: { anchor, form }, post: { anchor, form } }] من مجموعة التكرار فقط
export function practiceEffect(pairs, { anchorShare = 0.5 } = {}) {
  const xs = (pairs || []).filter((p) => [p.pre?.anchor, p.pre?.form, p.post?.anchor, p.post?.form].every((x) => x != null))
    .map((p) => (p.post.anchor - p.pre.anchor) - (p.post.form - p.pre.form));
  if (!xs.length) return { n: 0, points: null };
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return { n: xs.length, points: r1(Math.max(0, mean * anchorShare)) };
}

// ألفا كرونباخ من مصفوفة درجات (صف لكل مشارك، عمود لكل سؤال)
export function cronbachAlpha(rows) {
  const data = (rows || []).filter((r) => r.every((x) => Number.isFinite(x)));
  const k = data[0]?.length || 0;
  if (data.length < 3 || k < 2) return null;
  const variance = (xs) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1); };
  const itemVar = Array.from({ length: k }, (_, j) => variance(data.map((r) => r[j]))).reduce((a, b) => a + b, 0);
  const totalVar = variance(data.map((r) => r.reduce((a, b) => a + b, 0)));
  if (!(totalVar > 0)) return null;
  return r2((k / (k - 1)) * (1 - itemVar / totalVar));
}

// إحصاء الأزواج للجهة أو الدفعة: متوسط الفرق وحجم الأثر dz واختبار t
export function pairedStats(pairs) {
  const ok = (pairs || []).filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b));
  const n = ok.length;
  if (!n) return { n: 0, pre: null, post: null, diff: null, sd: null, dz: null, t: null };
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const diffs = ok.map(([a, b]) => b - a);
  const d = mean(diffs);
  const sd = n > 1 ? Math.sqrt(diffs.reduce((a, x) => a + (x - d) ** 2, 0) / (n - 1)) : null;
  return {
    n, pre: r1(mean(ok.map((p) => p[0]))), post: r1(mean(ok.map((p) => p[1]))), diff: r1(d), sd: r1(sd),
    dz: sd > 0 ? r2(d / sd) : null, t: sd > 0 ? r2(d / (sd / Math.sqrt(n))) : null,
  };
}

// حجم الأثر بلغة القرار (Cohen 1988)
export function effectLabel(dz) {
  if (dz == null) return null;
  const a = Math.abs(dz);
  return a >= 0.8 ? 'كبير' : a >= 0.5 ? 'متوسط' : a >= 0.2 ? 'صغير' : 'ضئيل';
}

// تقدير «قبل البرنامج» الذي يُعتد به لعبارة رجعية، أو null. العبارة تدخل الجهتين معًا أو لا تدخل أيًّا منهما: «لا ينطبق»
// في الآن لا قبل له ولو بقي من اختيار سابق، و«لا ينطبق» في القبل ليس تقديرًا. الحفظ وشاشة القياس والاكتمال والحساب كلها من هنا؛
// ومن يعرض إجابات المشارك للمستشار يعرض المخزن كما هو، فيبقى ظاهرًا ما حُفظ قبل هذه القاعدة
export function retroBefore(q, value) {
  if (!q?.retro || value?.k == null || value.before == null) return null;
  const now = scoreFor(q, value.k), was = scoreFor(q, value.before);
  return now != null && was != null && now >= 0 && was >= 0 ? value.before : null;
}

// إجابات القياس الرجعي "قبل البرنامج" بالصيغة التي تقرؤها tierPercents
export function beforeAnswers(questions, values) {
  const out = {};
  for (const q of questions) { const b = retroBefore(q, values[q.id]); if (b != null) out[q.id] = b; }
  return out;
}

// نسبة الممارسة "قبل البرنامج" لكل إطار، من العبارات التي قُدّرت فعلًا
// (ما أُجيب عنه بـ"لا ينطبق" الآن لا تقدير قبلي له، فلا يُحسب صفرًا)
export function beforePercents(questions, values, opts = {}) {
  const before = beforeAnswers(questions, values);
  return tierPercents(questions.filter((q) => before[q.id] != null), before, opts);
}

// تقدير المقيّم (المدير غالبًا) للممارسة الآن وقبل البرنامج، نسبة من 100
export function raterPercents(questions, answers) {
  const acc = {};
  for (const q of questions) {
    const a = answers?.[q.id];
    if (!a) continue;
    const max = Math.max(0, ...(q.options || []).map((o) => Number(o.score) || 0));
    const now = scoreFor(q, a.now), before = scoreFor(q, a.before);
    if (!(max > 0) || now == null || before == null || now < 0 || before < 0) continue;
    const d = (acc[q.dimension] ||= { now: 0, before: 0, max: 0 });
    d.now += now; d.before += before; d.max += max;
  }
  const out = {};
  for (const dim of DIMENSIONS) {
    const d = acc[dim];
    out[dim] = d && d.max ? { now: r1((d.now / d.max) * 100), before: r1((d.before / d.max) * 100) } : null;
  }
  return out;
}

// تقدير المقيّم الآن فقط (دعوة ما قبل البرنامج)، نسبة من 100 لكل إطار
export function raterNowPercents(questions, answers) {
  const out = {};
  for (const dim of DIMENSIONS) {
    let got = 0, max = 0;
    for (const q of questions.filter((x) => x.dimension === dim)) {
      const k = answers?.[q.id]?.now;
      const s = k == null ? null : scoreFor(q, k);
      if (s == null || s < 0) continue;
      got += s; max += maxScore(q);
    }
    out[dim] = max ? r1((got / max) * 100) : null;
  }
  return out;
}

// تقدير المقيّم نفسه قبل البرنامج وبعده: قياس قبلي وبعدي حقيقي لا رجعي.
// يُطابق بالرمز، وعلى العبارات التي حكم عليها في المرتين فقط.
export function raterProspective(preQs, preAnswers, postQs, postAnswers) {
  const ok = (q, a) => a?.now != null && (scoreFor(q, a.now) ?? -1) >= 0;
  const before = new Map(preQs.filter((q) => ok(q, preAnswers?.[q.id])).map((q) => [q.code, q]));
  const out = {};
  for (const dim of DIMENSIONS) {
    let b = 0, n = 0, max = 0;
    for (const q of postQs.filter((x) => x.dimension === dim && ok(x, postAnswers?.[x.id]))) {
      const p = before.get(q.anchor_code || q.code);
      if (!p) continue;
      b += scoreFor(p, preAnswers[p.id].now); n += scoreFor(q, postAnswers[q.id].now); max += maxScore(q);
    }
    out[dim] = max ? { now: r1((n / max) * 100), before: r1((b / max) * 100), prospective: true } : null;
  }
  return out;
}

// الحكم على أثر البرنامج في بُعد واحد بتثليث المصادر:
//   الاختبار (معرفة ومواقف) بتغير موثوق، والممارسة الذاتية، وتقدير المقيّم
//   الخارجي، ودليل الحالة المعتمد. "تغير مؤكد" يتطلب مصدرين أحدهما غير ذاتي
//   وغير رجعي: الاختبار، أو الدليل، أو مدير قدّر قبل البرنامج وبعده. تقدير
//   المدير "قبل" بعد انتهاء البرنامج ذاكرة رجعية (Ross 1989)، فيُحسب مصدرًا
//   ولا يكفي للتأكيد مع التقدير الذاتي الرجعي وحدهما.
export function impactVerdict({ test, self, rater, raterProspective = false, evidence }) {
  const sources = [
    test === 'up' && 'test', self === 'up' && 'self', rater === 'up' && 'rater', evidence && 'evidence',
  ].filter(Boolean);
  const external = sources.some((s) => s === 'test' || s === 'evidence' || (s === 'rater' && raterProspective));
  if (test === 'down' || rater === 'down') return { key: 'decline', sources, label: 'تراجع يحتاج مراجعة' };
  if (sources.length >= 2 && external) return { key: 'confirmed', sources, label: 'تغير مؤكد' };
  if (sources.length >= 1) return { key: 'emerging', sources, label: 'مؤشرات أولية' };
  return { key: 'none', sources, label: 'لا دليل كافٍ على التغير' };
}

// المقارنة الكاملة لمشارك واحد في الأبعاد الثلاثة
// نقاط أثر التكرار على مؤشر من الجوانب tiers: نقاط المواقف بوزنها فيه
function practiceOn(tiers, points, model) {
  const m = { ...DEFAULT_MODEL, ...(model || {}) };
  const w = { knowledge: Number(m.w_knowledge), skill: Number(m.w_skill), behavior: Number(m.w_behavior) };
  const W = tiers.reduce((a, t) => a + w[t], 0);
  return W && tiers.includes('skill') ? (Number(points) || 0) * w.skill / W : 0;
}

// حارس الإقران: البعدي يُقارن بالمبدئي الذي بُني له (pairs_with) لا بأي
// مبدئي. أداة بعدية بلا pairs_with عامة تقبل أي مبدئي. تُعاد قابلية
// المقارنة وسببها للعرض، ولا تُحسب مقارنة لزوج غير متطابق.
// baseline/post: { key, pairs_with } (صفّا instruments)
export const PAIR_MISMATCH_AR = 'الأداتان غير متطابقتين';
export function pairComparable(baseline, post) {
  if (!baseline || !post) return { comparable: false, reason: 'لم يكتمل القياسان' };
  if (post.pairs_with && post.pairs_with !== baseline.key) return { comparable: false, reason: PAIR_MISMATCH_AR };
  return { comparable: true, reason: null };
}

// repeat: هل أعاد المشارك المواقف المشتركة في البعدي (مجموعة التكرار، anchorRepeat)؟
// أثر التكرار يُطرح منه وحده؛ من رأى التوائم لم يكرر شيئًا فلا يُطرح من مكسبه.
export function compareAssessments({ pre, post, model, impact, rater, evidence, repeat = true }) {
  const cfg = { ...IMPACT_DEFAULTS, ...(impact || {}) };
  return DIMENSIONS.map((dimension) => {
    const a = pre?.[dimension] || {}, b = post?.[dimension] || {};
    const cc = comparableComposite(a, b, model);
    const rel = cfg.reliability?.[dimension] ?? cfg.rci_reliability;
    const sd = cfg.sd?.[dimension] ?? cfg.rci_sd;
    const points = repeat ? (cfg.practice?.[dimension] ?? cfg.rci_practice) : 0;
    const practice = practiceOn(cc.tiers, points, model);
    const rc = reliableChange(cc.pre, cc.post, sd, rel, practice);
    // الاختبار وحده: المعرفة والمواقف، بلا تقدير ذاتي، بثباته وانحرافه إن عُرفا
    const testPre = comparableComposite({ ...a, behavior: null }, { ...b, behavior: null }, model);
    const testPractice = practiceOn(testPre.tiers, points, model);
    const testRc = reliableChange(testPre.pre, testPre.post, cfg.test_sd?.[dimension] ?? sd, cfg.test_reliability?.[dimension] ?? rel, testPractice);
    // الفرق الذاتي على العبارات المجابة في القياسين معًا إن حُسبت
    const commonDiff = b.behavior_common != null && b.behavior_pre_common != null ? b.behavior_common - b.behavior_pre_common : null;
    const selfDiff = commonDiff ?? (a.behavior != null && b.behavior != null ? b.behavior - a.behavior : null);
    const retroDiff = b.behavior_before != null && b.behavior != null ? b.behavior - b.behavior_before : null;
    const self = (retroDiff ?? selfDiff) == null ? null : (retroDiff ?? selfDiff) >= cfg.rater_threshold ? 'up' : 'flat';
    const r = rater?.[dimension];
    const raterDiff = r ? r.now - r.before : null;
    const raterDir = raterDiff == null ? null : raterDiff >= cfg.rater_threshold ? 'up' : raterDiff <= -cfg.rater_threshold ? 'down' : 'flat';
    return {
      dimension,
      pre: { knowledge: a.knowledge ?? null, skill: a.skill ?? null, behavior: a.behavior ?? null, level: a.level || null },
      post: { knowledge: b.knowledge ?? null, skill: b.skill ?? null, behavior: b.behavior ?? null, behavior_before: b.behavior_before ?? null, level: b.level || null },
      tiers: cc.tiers, composite_pre: cc.pre, composite_post: cc.post,
      change: cc.pre == null ? null : r1(cc.post - cc.pre),
      normalized: normalizedChange(cc.pre, cc.post),
      rci: rc.rci, reliable: rc.reliable, direction: rc.direction, threshold: rc.threshold, practice: r1(practice),
      test_pre: testPre.pre, test_post: testPre.post, test_practice: testPractice,
      test_direction: testRc.direction,
      self_change: r1(selfDiff), retro_change: r1(retroDiff),
      // انزياح الاستجابة: تقديره الأول لنفسه ناقص تقديره اللاحق لما كان عليه
      response_shift: a.behavior != null && b.behavior_before != null ? r1(a.behavior - b.behavior_before) : null,
      rater: r || null, rater_change: r1(raterDiff),
      verdict: impactVerdict({ test: testRc.direction, self, rater: raterDir, raterProspective: !!r?.prospective, evidence: !!evidence }),
    };
  });
}

// الحكم الفردي الرسمي على المؤشر الكلي للأطر الثلاثة: 48 سؤالًا بدل 16،
// فخطأ القياس أصغر بكثير. الأطر منفردة تُعرض للفرد وصفًا، ويُحكم بها
// إحصائيًا على مستوى الدفعة. cfg.overall_reliability وcfg.overall_sd من بيانات
// الدفعة، وإلا Spearman و Brown من ثبات الإطار الافتراضي.
export function overallChange(dims, impact = {}, evidence = false) {
  const cfg = { ...IMPACT_DEFAULTS, ...(impact || {}) };
  const full = (dims || []).filter((d) => d.composite_pre != null && d.composite_post != null);
  if (full.length !== DIMENSIONS.length) return null;
  const mean = (xs) => r1(xs.reduce((a, b) => a + b, 0) / xs.length);
  const rel = cfg.overall_reliability ?? spearmanBrown(Number(cfg.rci_reliability), DIMENSIONS.length);
  const sd = cfg.overall_sd ?? cfg.rci_sd;
  const pre = mean(full.map((d) => d.composite_pre)), post = mean(full.map((d) => d.composite_post));
  const rc = reliableChange(pre, post, sd, rel, mean(full.map((d) => d.practice || 0)));
  const tests = full.filter((d) => d.test_pre != null && d.test_post != null);
  const testRc = tests.length === DIMENSIONS.length
    ? reliableChange(mean(tests.map((d) => d.test_pre)), mean(tests.map((d) => d.test_post)),
      cfg.overall_test_sd ?? sd, cfg.overall_test_reliability ?? rel, mean(tests.map((d) => d.test_practice || 0)))
    : { direction: null };
  const selfs = full.map((d) => d.retro_change ?? d.self_change).filter((x) => x != null);
  const self = selfs.length ? (mean(selfs) >= cfg.rater_threshold ? 'up' : 'flat') : null;
  const raters = full.filter((d) => d.rater);
  const raterDiff = raters.length ? mean(raters.map((d) => d.rater.now - d.rater.before)) : null;
  const rater = raterDiff == null ? null : raterDiff >= cfg.rater_threshold ? 'up' : raterDiff <= -cfg.rater_threshold ? 'down' : 'flat';
  return {
    composite_pre: pre, composite_post: post, change: r1(post - pre), normalized: normalizedChange(pre, post),
    rci: rc.rci, reliable: rc.reliable, direction: rc.direction, threshold: rc.threshold,
    test_direction: testRc.direction, rater_change: raterDiff,
    verdict: impactVerdict({
      test: testRc.direction, self, rater, raterProspective: raters.length > 0 && raters.every((d) => d.rater.prospective), evidence: !!evidence,
    }),
  };
}

// ── طبقات الشهادة ──
// العام، ثم البرنامج، ثم الجهة. الأخص يغلب فيما خصّصه فقط، والغائب يُورث.
// signatory: null صريحة تعني «بلا موقّع»، وغيابها يعني الوراثة.
export function certProfile(global, ...layers) {
  return layers.reduce((acc, l) => {
    const o = l || {};
    return {
      program_ar: o.program_ar || acc.program_ar,
      program_en: o.program_en || acc.program_en,
      hours: o.hours ?? acc.hours,
      signatory: 'signatory' in o ? o.signatory : acc.signatory,
    };
  }, { program_ar: global.program_ar, program_en: global.program_en, hours: global.hours ?? null, signatory: global.signatory ?? null });
}

// ── جودة أسئلة القياس من الإجابات الحقيقية ──
// لكل سؤال: عدد المجيبين، والصعوبة p (متوسط الدرجة من أعلاها)، والتمييز
// (ارتباط السؤال ببقية أسئلة بُعده)، وتوزيع الخيارات. ولكل بُعد: الثبات
// (ألفا كرونباخ) على المجيبين عن كل أسئلته. الأعلام تدل على ما يُراجع.
// rows: [{ assessment_id, question_id, score, k }]
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const variance = (xs) => { const m = mean(xs); return xs.length > 1 ? xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1) : 0; };
function pearson(xs, ys) {
  if (xs.length < 3) return null;
  const mx = mean(xs), my = mean(ys);
  let sxy = 0, sx = 0, sy = 0;
  for (let i = 0; i < xs.length; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sx += (xs[i] - mx) ** 2; sy += (ys[i] - my) ** 2; }
  return sx && sy ? sxy / Math.sqrt(sx * sy) : null;
}
const round2 = (x) => (x == null ? null : Math.round(x * 100) / 100);

// forms: { assessment_id: 'A' | 'B' } حين تكون للأداة صيغتان، فيُحسب الثبات
// لكل صيغة على أسئلتها ثم يُجمع بوزن العدد.
export function itemAnalysis(questions, rows, { minN = 10, forms = {} } = {}) {
  const byQ = new Map(questions.map((q) => [q.id, q]));
  const answers = new Map();   // assessment -> Map(question -> score)
  const picks = new Map();     // question -> counts per k
  for (const r of rows) {
    const q = byQ.get(r.question_id);
    if (!q || r.score == null || Number(r.score) < 0) continue;
    if (!answers.has(r.assessment_id)) answers.set(r.assessment_id, new Map());
    answers.get(r.assessment_id).set(q.id, Number(r.score));
    if (Number.isInteger(r.k)) {
      const c = picks.get(q.id) || {};
      c[r.k] = (c[r.k] || 0) + 1;
      picks.set(q.id, c);
    }
  }
  const dims = [...new Set(questions.map((q) => q.dimension))];
  const items = [];
  const dimensions = [];
  for (const d of dims) {
    const qs = questions.filter((q) => q.dimension === d);
    for (const q of qs) {
      const max = maxScore(q) || 1;
      const xs = [], rest = [];
      for (const a of answers.values()) {
        if (!a.has(q.id)) continue;
        xs.push(a.get(q.id));
        rest.push(qs.reduce((s, o) => s + (o.id !== q.id && a.has(o.id) ? a.get(o.id) / (maxScore(o) || 1) : 0), 0));
      }
      const n = xs.length;
      const p = n ? mean(xs) / max : null;
      const disc = pearson(xs, rest);
      const counts = picks.get(q.id) || {};
      const options = (q.options || []).map((o, k) => ({ k, label: o.label, score: Number(o.score) || 0, share: n ? round2((counts[k] || 0) / n) : 0 }));
      const flags = [];
      // من النص وحده، فيظهر قبل أي إجابة
      if (q.kind !== 'likert' && lengthCue(options.map((o) => o.label), options.map((o) => o.score === max))) flags.push('length_cue');
      if (n >= minN) {
        if (p > 0.9) flags.push('easy');
        if (p < 0.2) flags.push('hard');
        if (disc != null && disc < 0.2) flags.push('low_discrimination');
        if (q.kind !== 'likert' && options.some((o) => o.score < max && o.share < 0.05)) flags.push('dead_option');
      }
      items.push({ id: q.id, code: q.code || null, dimension: d, tier: q.tier || null, text: q.text_ar || q.text || '', n, p: round2(p), discrimination: round2(disc), options, flags });
    }
    // الثبات على من أجاب عن كل أسئلة البعد في صيغته
    let complete = 0, wsum = 0, wn = 0;
    for (const g of new Set([...answers.keys()].map((aid) => forms[aid] || ''))) {
      const gq = qs.filter((q) => !q.form || q.form === g);
      const people = [...answers.entries()].filter(([aid, a]) => (forms[aid] || '') === g && gq.every((q) => a.has(q.id))).map(([, a]) => a);
      complete += people.length;
      const k = gq.length;
      if (k > 1 && people.length >= 3) {
        const itemVar = gq.reduce((s, q) => s + variance(people.map((a) => a.get(q.id))), 0);
        const totalVar = variance(people.map((a) => gq.reduce((s, q) => s + a.get(q.id), 0)));
        if (totalVar) { wsum += (k / (k - 1)) * (1 - itemVar / totalVar) * people.length; wn += people.length; }
      }
    }
    const alpha = wn ? wsum / wn : null;
    // optional-exempt: عدد أسئلة البعد في تقرير الثبات لا بنود رحلة
    dimensions.push({ dimension: d, items: qs.length, complete, alpha: round2(alpha) });
  }
  // الفصل بين الأطر: ارتباط نسب الدرجات بين كل إطارين عبر المشاركين.
  // المصحح يقسم على جذر ثبات الإطارين؛ 0.85 فأعلى يعني أنهما يقيسان
  // قدرة واحدة تقريبًا، فلا تفرّق المسارات الـ27 بينهما فعلًا.
  const ratio = (a, d) => {
    let s = 0, m = 0;
    for (const q of questions) if (q.dimension === d && a.has(q.id)) { s += a.get(q.id); m += maxScore(q) || 1; }
    return m ? s / m : null;
  };
  const alphaOf = Object.fromEntries(dimensions.map((x) => [x.dimension, x.alpha]));
  const correlations = [];
  for (let i = 0; i < dims.length; i++) {
    for (let j = i + 1; j < dims.length; j++) {
      const xs = [], ys = [];
      for (const a of answers.values()) {
        const x = ratio(a, dims[i]), y = ratio(a, dims[j]);
        if (x != null && y != null) { xs.push(x); ys.push(y); }
      }
      const r = pearson(xs, ys);
      const rel = alphaOf[dims[i]] > 0 && alphaOf[dims[j]] > 0 ? Math.sqrt(alphaOf[dims[i]] * alphaOf[dims[j]]) : null;
      const corrected = r != null && rel ? Math.min(1, r / rel) : null;
      const overlap = xs.length >= minN && ((corrected != null && corrected >= 0.85) || (r != null && r >= 0.7));
      correlations.push({ a: dims[i], b: dims[j], n: xs.length, r: round2(r), corrected: round2(corrected), overlap });
    }
  }
  return { respondents: answers.size, dimensions, items, correlations };
}

// ── الاتجاه الأسبوعي للمالك ──
// أسابيع تبدأ الأحد (أسبوع العمل في السعودية)، آخرها الأسبوع الجاري.
// events: { joined: [iso], assessed: [iso], approved: [iso], active: [[iso, participantId]] }
export function weekStart(d) {
  const x = new Date(d);
  x.setUTCHours(0, 0, 0, 0);
  x.setUTCDate(x.getUTCDate() - x.getUTCDay());
  return x.toISOString().slice(0, 10);
}
export function weeklySeries(events, { weeks = 12, now = Date.now() } = {}) {
  const starts = [];
  const first = new Date(weekStart(now));
  for (let i = weeks - 1; i >= 0; i--) starts.push(new Date(first.getTime() - i * 7 * 864e5).toISOString().slice(0, 10));
  const rows = new Map(starts.map((w) => [w, { week: w, joined: 0, assessed: 0, approved: 0, active: new Set() }]));
  for (const k of ['joined', 'assessed', 'approved']) {
    for (const t of events[k] || []) { const r = t && rows.get(weekStart(t)); if (r) r[k] += 1; }
  }
  for (const [t, id] of events.active || []) { const r = t && rows.get(weekStart(t)); if (r) r.active.add(id); }
  return [...rows.values()].map((r) => ({ ...r, active: r.active.size }));
}


// ── الدخول بحساب Google ──
// بيانات الرمز كما يعيدها Google بعد التحقق من توقيعه (tokeninfo). يُقبل فقط لعميلنا،
// ومن مُصدر Google، وغير منتهٍ، وببريد وثّقه Google.
export function googleIdentity(claims, clientId, nowSec = Math.floor(Date.now() / 1000)) {
  const c = claims || {};
  if (c.aud !== clientId) return { error: 'الرمز ليس لهذا التطبيق' };
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(c.iss)) return { error: 'مصدر الرمز غير معروف' };
  if (!(Number(c.exp) > nowSec)) return { error: 'انتهت صلاحية الدخول بحساب Google، حاول مرة أخرى' };
  if (!(c.email_verified === true || c.email_verified === 'true')) return { error: 'بريد حساب Google غير موثّق' };
  const email = normalizeEmail(c.email);
  if (!isEmail(email)) return { error: 'لا بريد صالح في حساب Google' };
  const name = String(c.name || [c.given_name, c.family_name].filter(Boolean).join(' ') || '').trim().slice(0, 120);
  return { email, name };
}

// نصوص الرحلة واتساقها وساعات البرنامج في journey.js، وتُصدَّر من هنا كما كانت
export * from './length-cue.js';
export * from './journey.js';
export * from './milestones.js';
export * from './groups.js';
export * from './continuous.js';
export * from './final.js';
export * from './katon.js';
export * from './hall.js';
export * from './peer.js';
export * from './initiative-type.js';
import { resolveStages, stageRules } from './journey.js';

// ════════════════════════════════════════════════════════════════
// الخبراء: تنقية الملف، وما يُعرض لغير الإدارة
// ════════════════════════════════════════════════════════════════
export const EXPERT_ROLES = ['coach', 'advisor', 'specialist', 'assessor', 'mentor'];
const pickSet = (v, allowed) => [...new Set((Array.isArray(v) ? v : []).map(String).filter((x) => allowed.includes(x)))];
const txt = (v, max) => { const s = String(v ?? '').trim(); return s ? s.slice(0, max) : null; };
const int = (v, lo, hi) => { if (v === '' || v == null) return null; const n = Math.round(Number(latinDigits(v).trim())); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
// رابط LinkedIn كما يُنسخ: بلا بروتوكول أو بـhttp يُكمَّل إلى https، وما ليس رابط LinkedIn لا يُقبل (فحص الجاهزية links-expert-5)
const linkedinUrl = (v) => {
  const s = String(v ?? '').trim().replace(/^http:\/\//i, '').replace(/^(?!https:\/\/)/i, 'https://');
  return /^https:\/\/([a-z]+\.)?linkedin\.com\/\S*$/i.test(s) && s.length <= 300 ? s : null;
};
// ما كُتب ولم يُقبل يُرد بخطأ صريح بدل أن يُحفظ فارغًا بصمت (links-expert-5 وadmin-eval-10): كان «حُفظ الملف» يظهر
// والساعات أو السنوات أو الرابط قد مُحيت، وتعديل الملف يمحو المحفوظ. null إن صلح كل ما كُتب
export function expertFieldError(b, { withAdmin = false } = {}) {
  const given = (k) => b[k] != null && String(b[k]).trim() !== '';
  const out = cleanExpert(b, { withAdmin });
  if (given('years_experience') && out.years_experience == null) return 'سنوات الخبرة رقم صحيح بين 0 و60';
  if (given('weekly_hours') && out.weekly_hours == null) return 'الساعات المتاحة أسبوعيًا رقم صحيح بين 0 و60';
  if (given('linkedin_url') && !out.linkedin_url) return 'رابط LinkedIn غير صحيح، انسخه من صفحتك مثل linkedin.com/in/…';
  if (withAdmin && given('hourly_rate') && out.hourly_rate == null) return 'سعر الساعة رقم لا يقل عن 0';
  return null;
}
// الحقول التي يكتبها الخبير بنفسه (طلب الانضمام) أو الإدارة. withAdmin يضيف السعر والملاحظة
export function cleanExpert(b, { withAdmin = false } = {}) {
  const out = {
    full_name: txt(b.full_name, 120), title: txt(b.title, 160), bio: txt(b.bio, 3000),
    linkedin_url: linkedinUrl(b.linkedin_url),
    roles: pickSet(b.roles, EXPERT_ROLES),
    dimensions: pickSet(b.dimensions, ['milestone', 'impact', 'leadership']),
    levels: pickSet(b.levels, ['beginner', 'intermediate', 'advanced']),
    sectors: (Array.isArray(b.sectors) ? b.sectors : String(b.sectors || '').split(/[،,]/)).map((x) => String(x).trim()).filter(Boolean).slice(0, 8).map((x) => x.slice(0, 60)),
    languages: pickSet(b.languages, ['ar', 'en']),
    weekly_hours: int(b.weekly_hours, 0, 60), years_experience: int(b.years_experience, 0, 60),
  };
  if (!out.languages.length) out.languages = ['ar'];
  if (withAdmin) {
    const r = b.hourly_rate === '' || b.hourly_rate == null ? null : Number(latinDigits(b.hourly_rate).trim());
    out.hourly_rate = Number.isFinite(r) && r >= 0 ? Math.round(r * 100) / 100 : null;
    out.admin_note = txt(b.admin_note, 2000);
  }
  return out;
}
// ما يخرج لغير الإدارة: لا سعر ولا ملاحظة داخلية ولا عنوان شبكة
export function expertPublic(e) {
  if (!e) return null;
  const { hourly_rate, admin_note, applied_ip, approved_by, ...rest } = e;
  return rest;
}

// ── الجلسة الجماعية تُعدّ للخبير مرة واحدة (تصور تشغيل الدفعة 2026-11-19، المرحلة 5، القرار 8) ──
// الجلسة الجماعية كيان واحد تحته صف لكل مشارك في coaching_sessions (group_id). كل جمع لجلسات خبير (ساعات، تكلفة، حِمل، عدد)
// يمر من هنا فيعدّ الكيان لا صفوفه، والحارس group_once_guard_test.ts يُسقط البناء إن قرأ استعلام جلسات خبير بلا إحدى الدالتين.
/** وحدات الجلسات: الفردية صفها، والجماعية وحدة واحدة بصفوف مشاركيها. حالة الجماعية: منعقدة إن حضر أحد، ثم محجوزة إن بقي من لم
 * يُؤكَّد، ثم «لم يحضر» إن غابوا كلهم، وإلا ملغاة
 * @param {any[]} rows @returns {{ key: string, group: boolean, status: string, starts_at: any, ends_at: any, rows: any[] }[]} */
export function sessionUnits(rows = []) {
  const units = new Map();
  let n = 0;
  for (const s of rows || []) {
    const key = s.group_id ? `g:${s.group_id}` : `s:${s.id ?? (n += 1)}`;
    if (!units.has(key)) units.set(key, { key, group: !!s.group_id, status: s.status, starts_at: s.starts_at, ends_at: s.ends_at, rows: [] });
    units.get(key).rows.push(s);
  }
  for (const u of units.values()) {
    if (!u.group) continue;
    const has = (st) => u.rows.some((x) => x.status === st);
    u.status = has('attended') ? 'attended' : has('booked') || has('requested') ? 'booked' : has('no_show') ? 'no_show' : 'cancelled';
    // موعد الوحدة من صف قائم (الملغى قد يحمل موعدًا قديمًا)
    const live = u.rows.find((x) => x.status === u.status) || u.rows[0];
    u.starts_at = live.starts_at; u.ends_at = live.ends_at;
  }
  return [...units.values()];
}
/** عدّ لكل خبير، والجلسة الجماعية مرة واحدة: { معرّف الخبير: العدد } */
export function tallyOnce(rows = [], key = 'expert_id') {
  const seen = new Set(), out = {};
  for (const x of rows || []) {
    if (x?.[key] == null) continue;
    if (x.group_id) { const k = `${x[key]}|${x.group_id}`; if (seen.has(k)) continue; seen.add(k); }
    out[x[key]] = (out[x[key]] || 0) + 1;
  }
  return out;
}
// خدمات الخبير من جلساته: المنعقدة وحدها تُحتسب ساعات وتكلفة (السعر للإدارة وحدها). الجلسة الجماعية وحدة واحدة: ساعاتها مرة
// أيًا كان عدد مشاركيها، و«المشاركون» من حضر منهم، و«الغياب» بعدد من غاب
export function expertStats(sessions = [], rate = null, now = Date.now()) {
  const units = sessionUnits(sessions);
  const held = units.filter((u) => u.status === 'attended');
  const minutes = held.reduce((a, u) => {
    const m = (Date.parse(u.ends_at) - Date.parse(u.starts_at)) / 6e4;
    return a + (Number.isFinite(m) && m > 0 && m <= 480 ? m : 0);
  }, 0);
  const hours = Math.round((minutes / 60) * 10) / 10;
  return {
    sessions: units.filter((u) => u.status !== 'cancelled').length,
    attended: held.length,
    no_show: sessions.filter((s) => s.status === 'no_show').length,
    upcoming: units.filter((u) => u.status === 'booked' && Date.parse(u.starts_at) > now).length,
    participants: new Set(sessions.filter((s) => s.status === 'attended').map((s) => s.participant_id)).size,
    hours,
    cost: rate == null ? null : Math.round(hours * Number(rate) * 100) / 100,
  };
}

// حالة عضو في جلسة جماعية من صفه: «اعتذر» صف ملغى أكّده أحد (confirmed_at)، و«أُزيل» ملغى بلا تأكيد
export const GROUP_MEMBER_STATES = ['booked', 'attended', 'no_show', 'excused'];
export function groupMemberState(row) {
  if (!row) return 'removed';
  if (row.status === 'cancelled') return row.confirmed_at ? 'excused' : 'removed';
  return row.status === 'requested' ? 'booked' : row.status;
}

// ── القطاع: عائلة القطاع من نص حر (ملف المشارك أو قطاعات الخبير) ──
// كان التطابق نصًا حرفيًا، فلا يلتقي «القطاع الصحي» و«الصحة». العائلة مصدر واحد يقرؤه ترشيح الخبراء والمثال المحلول (guide.js)
export const SECTOR_FAMILIES = Object.freeze([
  ['health', /صح|مستشف|طب|علاج|رعاي|مستوصف|تمريض|دواء|صيدل/],
  ['education', /تعليم|جامع|مدرس|أكاديم|كلي/],
  ['municipal', /بلدي|أمان|إسكان|عمران/],
  ['nonprofit', /غير ربحي|غير الربحي|خيري|جمعي|وقف/],
  ['private', /خاص|شرك|تجار|مصرف|بنك|مالي|استثمار/],
  ['gov', /حكوم|وزار|هيئ|جهة عامة|قطاع عام|القطاع العام/],
]);
/** عائلة القطاع أو null */
export function sectorFamily(text) {
  const t = String(text || '');
  for (const [k, re] of SECTOR_FAMILIES) if (re.test(t)) return k;
  return null;
}
/** هل القطاعان واحد؟ النص نفسه، أو عائلة واحدة */
export function sameSector(a, b) {
  const x = String(a || '').trim(), y = String(b || '').trim();
  if (!x || !y) return false;
  if (x === y) return true;
  const f = sectorFamily(x);
  return !!f && f === sectorFamily(y);
}

// ── الإسناد: ترشيح الخبير الأنسب لطلب ──
// الأوزان مصدر واحد (مجموعها 100) يقرؤها الخادم ولوحة الإدارة لشرح الترتيب
export const MATCH_WEIGHTS = { fit: 35, capacity: 25, quality: 20, context: 10, continuity: 10 };
export const OFFER_HOURS = 48;
export const LEVEL_RANK = { beginner: 1, intermediate: 2, advanced: 3 };
// need: { role, dimension, level, sector }
// e: الخبير ومعه load (طلبات قائمة وجلسات قادمة) وrating (من المرحلة 5، وقد يكون فارغًا) وserved (خدم المشارك من قبل؟)
export function matchScore(e, need) {
  const w = MATCH_WEIGHTS;
  const dims = e.dimensions || [];
  const levels = e.levels || [];
  // التخصص: البُعد المطلوب، والمستوى (المستوى الأعلى يخدم ما دونه بنصف الدرجة)
  const dimFit = !need.dimension ? 1 : dims.includes(need.dimension) ? 1 : 0;
  const lvl = LEVEL_RANK[need.level] || 0;
  const lvlFit = !lvl || !levels.length ? 0.5 : levels.includes(need.level) ? 1 : levels.some((x) => LEVEL_RANK[x] > lvl) ? 0.5 : 0;
  const fit = (dimFit * 0.6 + lvlFit * 0.4) * w.fit;
  // السعة: ما بقي من ساعاته الأسبوعية بعد حِمله الحالي (capacityOf، مصدر واحد مع مؤشر الحمل في فريق الدفعة)
  const { hours, used, full } = capacityOf(e);
  const capacity = hours > 0 ? Math.max(0, 1 - used / hours) * w.capacity : 0;
  // الجودة: التقييم من 5 حين يوجد بعدد كافٍ، وإلا محايد
  const r = e.rating?.count >= MIN_RATINGS ? e.rating.avg : null;
  const quality = (r == null ? 0.6 : Math.max(0, Math.min(1, (r - 1) / 4))) * w.quality;
  const context = (need.sector && (e.sectors || []).some((s) => sameSector(s, need.sector)) ? 1 : 0) * w.context;
  const continuity = (e.served ? 1 : 0) * w.continuity;
  const parts = { fit, capacity, quality, context, continuity };
  const total = Math.round(Object.values(parts).reduce((a, n) => a + n, 0) * 10) / 10;
  return { total, parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, Math.round(v * 10) / 10])), full };
}
// سعة الخبير وحِمله: ساعاته الأسبوعية المعلنة، وما يشغلها الآن (كل طلب قائم أو جلسة قادمة = ساعة).
// full: بلغ سعته المعلنة. في الترشيح يُخرجه من العرض الآلي، وفي فريق الدفعة تنبيه يراه المدير ولا يمنع التكليف (قرار المالك 2026-11-11)
/** @param {{ weekly_hours?: number | null, load?: { requests?: number, upcoming?: number } }} e */
export function capacityOf(e) {
  const hours = Number(e?.weekly_hours) || 0;
  const used = (e?.load?.requests || 0) + (e?.load?.upcoming || 0);
  return { hours, used, full: hours > 0 && used >= hours };
}
// المرشحون: النشطون بالدور المطلوب، غير من عُرض عليهم، مرتبون بالنقاط ثم بالأقل حِملًا
export function rankExperts(experts, need, tried = []) {
  const skip = new Set(tried);
  return experts
    .filter((e) => e.status === 'active' && (e.roles || []).includes(need.role) && !skip.has(e.id))
    .map((e) => ({ ...e, match: matchScore(e, need) }))
    .filter((e) => !e.match.full)
    .sort((a, b) => b.match.total - a.match.total || ((a.load?.requests || 0) - (b.load?.requests || 0)) || String(a.id).localeCompare(String(b.id)));
}

// ── فريق خبراء الدفعة ──
// الدفعة نقطة الربط: مستشارها الأساسي (cohorts.advisor_expert_id) ومعه فريق من الخبراء (cohort_experts).
// من يطلب خبيرًا يُعرض عليه فريق دفعته أولًا بترتيب مطابقتهم، ثم بقية الخبراء إن لم يكفِ الفريق.
// لا يغيّر شروط الأهلية (نشط، يحمل الدور، غير ممتلئ): تلك في rankExperts قبل هذا.
/** @param {any[]} ranked ناتج rankExperts @param {Iterable<string>} teamIds */
export function teamFirst(ranked, teamIds) {
  const team = new Set(teamIds || []);
  if (!team.size) return ranked.map((e) => ({ ...e, team: false }));
  const tagged = ranked.map((e) => ({ ...e, team: team.has(e.id) }));
  return [...tagged.filter((e) => e.team), ...tagged.filter((e) => !e.team)];
}
// ما يختار منه المشارك: خبراء فريق دفعته وحدهم بترتيبهم (م1 من تصور الأدوار). فارغ إن خلا الفريق، والمستدعي يحيل إلى المشرف العام
export function teamScoped(ranked, teamIds) {
  const team = new Set(teamIds || []);
  return (ranked || []).filter((e) => team.has(e.id)).map((e) => ({ ...e, team: true }));
}
// المشرف العام يُحال إليه طلب فريق نفد أو خلا إن حمل الدور المطلوب وحده (journeyApproved يسبقه في fallbackExpert)
export function fallbackServes(fb, role) {
  return !!fb && Array.isArray(fb.roles) && fb.roles.includes(role);
}
// سبب إحالة طلب الاستشارة إلى المشرف العام: لم يُعرض على أحد قبله فالفريق خالٍ، وإلا فسبب آخر انتقال
export function consultOrphanReason(triedCount, cause) {
  if (!triedCount) return 'no_team';
  return cause === 'offer_expired' ? 'offer_expired' : 'team_exhausted';
}
// الطلب «المفتوح» حالة عابرة بين حفظه وعرضه على خبير (ثوانٍ). إن بقي عليها فقد انقطع العرض بعد الحفظ (تعذّر قراءة أو
// كتابة أو تسجيل)، وكان يبقى كذلك بلا عرض: لا يمر عليه المرور الدوري (كان يقرأ المعروض المنتهي وحده)، ولا يراه الصندوق،
// ويُرفض طلب المشارك من جديد بـ«لديك طلب قائم» (المرحلة ج1، 2026-11-30). مهلتان من مصدر واحد:
// OPEN_REOFFER_MINUTES: بعدها يُكمل المرور الدوري (وطلب المشارك من جديد) العرض المنقطع. دقائق لا ثوانٍ كي لا يُعرض طلب ما زال طلبه الأول يعمل
// OPEN_UNOFFERED_HOURS: بعدها مر عليه المرور الدوري ولم يفلح، فيظهر للإدارة في «ينتظرني» وفي عرض «يحتاج تدخلًا» (ExpertMatch.jsx)
export const OPEN_REOFFER_MINUTES = 10;
export const OPEN_UNOFFERED_HOURS = 2;
/** هل الطلب مفتوح بلا عرض منذ ما يكفي ليُكمَل عرضه؟ العمر من آخر تغيير له (updated_at)، وما لا تاريخ له يُعدّ قديمًا */
export function openStuck(req, now = Date.now(), minutes = OPEN_REOFFER_MINUTES) {
  if (req?.status !== 'open') return false;
  const at = Date.parse(req.updated_at || req.created_at || '');
  return !Number.isFinite(at) || now - at >= minutes * 6e4;
}
// من قُصد بالعرض المنقطع: آخر أثر في سجل الطلب إن كان اختيارًا بعينه (اختيار المشارك، أو إسناد الإدارة، أو تغيير الخبير)
// ولم يتبعه عرض. ما تبعه عرض أو «لا خبير مطابق» أو دورة جديدة نُفّذ أو انتهى، فيعود الطلب إلى الترتيب العام.
// manual: تغيير الخبير قد يختار من خارج الترشيح (reassignBy)، فيُحترم كما اختير. ومن في tried عُرض عليه وانتهى
export const OFFER_INTENT_ACTIONS = ['expert-request.chosen', 'expert-request.create', 'expert-request.reassign'];
export const OFFER_TRAIL_ACTIONS = [...OFFER_INTENT_ACTIONS, 'expert-request.offered', 'expert-request.unmatched', 'expert-request.retry', 'expert-request.declined', 'expert-request.expired'];
/** @param {{ action: string, after?: any, created_at?: string }[]} logs سجل الطلب بترتيب وقوعه @param {string[]} [tried] */
export function intendedExpert(logs, tried = []) {
  const trail = (logs || []).filter((x) => OFFER_TRAIL_ACTIONS.includes(x.action));
  const last = trail.map((x, i) => [x, i]).sort((a, b) => String(a[0].created_at || '').localeCompare(String(b[0].created_at || '')) || a[1] - b[1]).at(-1)?.[0];
  const id = last && OFFER_INTENT_ACTIONS.includes(last.action) ? last.after?.expert_id : null;
  if (!id || (tried || []).includes(id)) return null;
  return { id, manual: last.action === 'expert-request.reassign' };
}
// حالة طلب الاستشارة وتلميحه كما يراهما المشارك (PARTICIPANT_REQUEST_*): محايدان، والانتقال داخل الفريق يُذكر بلا اسم
export function participantRequestStatus(status) {
  return PARTICIPANT_REQUEST_STATUS[status] || status;
}
export function participantRequestHint(status, triedCount = 0) {
  if (status === 'offered' && triedCount > 0) return PARTICIPANT_REQUEST_HINT.moved;
  return PARTICIPANT_REQUEST_HINT[status] || null;
}
// المستشار الفعلي للمشارك: الأخص يغلب. خبير مجموعته إن عُيّن وكان معتمدًا، وإلا مستشار دفعته الأساسي.
// محاسب واحد لكل مشارك: من له خبير مجموعة لا يصل عمله مستشار الدفعة. القاعة تبقى لمستشار الدفعة لأنها للدفعة كلها.
// المستوى الثالث (الميزة 2، الخيار ج، باعتماد المالك 2026-11-30): المشرف الافتراضي (app_settings.fallback_advisor) لمن لا
// خبير مجموعة ولا مستشار دفعة معتمد له. لا يُنسخ على أي صف: يُحسم وقت القراءة، ويختفي فور تعيين محكّم حقيقي.
// التعذّر المؤقت لا يصل هنا: من تعذّر تحديد مجموعته يبقى «مجهولًا» عند المستدعي ولا يُحال إلى الاحتياطي
/** @param {{ group?: string | null, cohort?: string | null }} ids @param {Iterable<string>} approved معرّفات الخبراء المعتمدين (نشط أو موقوف مؤقتًا)
 *  @param {string | null} [fallback] معرّف المشرف الافتراضي، ويُعتمد فقط إن كان بين المعتمدين */
export function effectiveAdvisorId(ids, approved, fallback = null) {
  return advisorSource(ids, approved, fallback).id;
}
/** مصدر المستشار الفعلي: group | cohort | fallback | null، ومعرّفه
 *  @param {{ group?: string | null, cohort?: string | null }} ids @param {Iterable<string>} approved @param {string | null} [fallback]
 *  @returns {{ id: string | null, via: 'group' | 'cohort' | 'fallback' | null }} */
export function advisorSource(ids, approved, fallback = null) {
  const ok = new Set(approved || []);
  if (ids?.group && ok.has(ids.group)) return { id: ids.group, via: 'group' };
  if (ids?.cohort && ok.has(ids.cohort)) return { id: ids.cohort, via: 'cohort' };
  if (fallback && ok.has(fallback)) return { id: fallback, via: 'fallback' };
  return { id: null, via: null };
}
// سبب الإحالة إلى المشرف العام يُشتق من مستوى advisorSource لا من هوية الخبير: إن كان محكّمًا صريحًا للمشارك فليس محالًا إليه.
// دفعة جهة بلا محكّم سببها مستقل (محكّم الجهة يُنسخ على الدفعات الجديدة وحدها). مفاتيح ORPHAN_REASON
/** @param {string|null} via @param {{organization_id?: string|null}|null} cohort */
export function referralReason(via, cohort) {
  if (via !== 'fallback') return null;
  return cohort?.organization_id ? 'org_cohort_no_judge' : 'no_judge';
}
// سطر الملخص اليومي للمشرف الافتراضي (قرار المالك: الملخص اليومي وحده، لا بريد لكل مشارك)
/** @param {number} n المشاركون @param {number} m الدفعات */
export function fallbackDigestLine(n, m) {
  return `${peopleCount(n)} في ${countAr(m, 'دفعة واحدة', 'دفعتين', 'دفعات', 'دفعة')} تحت إشرافك`;
}
// تحذير إزالة آخر محكّم: كم ينتقل إلى المشرف الافتراضي (أو إلى لا أحد إن لم يُضبط)
/** @param {number} n @param {boolean} hasFallback */
export function lastAdvisorWarning(n, hasFallback) {
  if (!n) return '';
  return hasFallback ? `سينتقل ${peopleCount(n)} إلى المشرف الافتراضي` : `سيبقى ${peopleCount(n)} بلا أحد: المشرف الافتراضي غير مضبوط`;
}
// مشاركو خبير بصفته مستشارًا: مشاركو دفعاته ممن ليس لهم خبير مجموعة معتمد غيره، ومعهم أعضاء المجموعات التي هو خبيرها.
/** @param {string} expertId @param {string[]} cohortParticipantIds مشاركو الدفعات التي هو مستشارها الأساسي
 *  @param {{ participant_id: string, advisor_expert_id: string | null }[]} memberships عضويات المجموعات ذات الخبير، في دفعاته وفي مجموعاته
 *  @param {Iterable<string>} approved */
export function advisedParticipantIds(expertId, cohortParticipantIds, memberships, approved) {
  const ok = new Set(approved || []);
  const groupOf = new Map();
  for (const m of memberships || []) if (m.advisor_expert_id && ok.has(m.advisor_expert_id)) groupOf.set(m.participant_id, m.advisor_expert_id);
  const out = new Set((cohortParticipantIds || []).filter((id) => !groupOf.has(id) || groupOf.get(id) === expertId));
  for (const [pid, adv] of groupOf) if (adv === expertId) out.add(pid);
  return [...out];
}
// مشاركو الدفعات التي هو مستشارها الأساسي، من قراءة واحدة لكل مصدر ثم pickCohort في الذاكرة (كان advisor.ts يقرأ
// تسجيلات كل مرشح وكل الدفعات بالتتابع، قراءتين لكل مشارك). القاعدة: من سُجّل في إحداها تسجيلًا غير منسحب (المنقول عنها
// لا يبقى عند مستشارها القديم، تصور المرحلة 1 البند 1: الوصول يتبع العلاقة الحالية)، ومن تقع دفعته
// الفعلية (pickCohort) على إحداها وهو في نطاقها: جهتها لدفعة جهة، والجميع للمفتوحة، ولا أحد لدفعة بلا جهة غير مفتوحة.
/** @param {{ id: string, organization_id?: string | null, is_default?: boolean }[]} mine دفعاته
 *  @param {any[]} cohorts كل الدفعات (مدخل pickCohort)
 *  @param {{ participant_id: string, cohort_id: string, status?: string, created_at?: string }[]} enrollments كل التسجيلات
 *  @param {{ id: string, organization_id?: string | null }[]} candidates المرشحون بالتبعية، بلا حساب العرض */
// عضويات المجموعات التي تقع دفعة عضوها الفعلية (pickCohort) على دفعة المجموعة نفسها. فلتر دفاعي في نطاق خبير المجموعة
// (تصور المرحلة 1، البند 1): cohortEnroll تحذف عضويات الدفعات الأخرى عند النقل، وهذا يمنع العودة لو كتب مسار آخر صفًا عالقًا.
// الدفعة الفعلية = الإلحاق القائم (تصور المرحلة 4)، فلا عضو بالتبعية بلا إلحاق
/** @param {{ participant_id: string, cohort_id: string }[]} links
 *  @param {{ enrollments: any[], cohorts: any[], participants: { id: string, organization_id?: string | null }[] }} w */
export function currentGroupLinks(links, { enrollments = [], cohorts = [], participants = [] } = {}) {
  const byP = new Map();
  for (const e of enrollments || []) { if (!byP.has(e.participant_id)) byP.set(e.participant_id, []); byP.get(e.participant_id).push(e); }
  const org = new Map((participants || []).map((p) => [p.id, p.organization_id || null]));
  const cur = new Map();
  const of = (pid) => {
    if (!cur.has(pid)) cur.set(pid, pickCohort({ enrollments: byP.get(pid) || [], cohorts, organizationId: org.get(pid) || null }).cohort?.id || null);
    return cur.get(pid);
  };
  return (links || []).filter((l) => of(l.participant_id) === l.cohort_id);
}
export function advisorCohortParticipantIds(mine, cohorts, enrollments, candidates) {
  const mineById = new Map((mine || []).map((c) => [c.id, c]));
  const out = new Set();
  const byP = new Map();
  for (const e of enrollments || []) {
    if (mineById.has(e.cohort_id) && e.status !== 'withdrawn') out.add(e.participant_id);
    if (!byP.has(e.participant_id)) byP.set(e.participant_id, []);
    byP.get(e.participant_id).push(e);
  }
  const inScope = (c, p) => (c.organization_id ? p.organization_id === c.organization_id : !!c.is_default);
  for (const p of candidates || []) {
    if (out.has(p.id)) continue;
    const c = mineById.get(pickCohort({ enrollments: byP.get(p.id) || [], cohorts, organizationId: p.organization_id || null }).cohort?.id);
    if (c && inScope(c, p)) out.add(p.id);
  }
  return [...out];
}

// قائمة فريق نظيفة من مدخل اللوحة: معرّفات فريدة، بحد أعلى يمنع قائمة بلا معنى
export const TEAM_MAX = 30;
export function cleanTeamIds(ids, isId) {
  const out = [...new Set((Array.isArray(ids) ? ids : []).map((x) => String(x)).filter((x) => isId(x)))];
  if (out.length > TEAM_MAX) throw new Error(`فريق الدفعة ${TEAM_MAX} خبيرًا على الأكثر`);
  return out;
}

// ── فريق الدفعة في نقطة واحدة (تصور ربط الخبراء والمجموعات بالجهة v1، الخيار ج، باعتماد المالك 2026-11-11) ──
// الدفعة نقطة الربط، وفريقها يُقرأ من ثلاثة مصادر قائمة ولا يُضاف رابع: cohorts.advisor_expert_id (المستشار الأساسي،
// مصدر الصلاحية)، وcohort_experts (الفريق)، وcohort_groups.advisor_expert_id (خبير المجموعة، الأخص يغلب).
// صف واحد لكل خبير بكل ما يحمله في الدفعة. أدواره من ملفه: دور التكليف وتواريخه وقبوله في المرحلة 3 بترحيلها.
export const TEAM_SCOPES = ['cohort', 'group', 'advisor'];
// الخبير المعتمد الذي يحمل صلاحية في الدفعة: مصدر واحد لفريق الدفعة وصفحة الجهة وبوابة المنسق ولوحة الإدارة
export const EXPERT_APPROVED = ['active', 'paused'];
// خدمة الرحلة (تصور فصل خدمة الرحلة عن لجان الكتاب، المرحلة 1، اعتمده المالك 2026-11-15): معتمد وله دور واحد على الأقل.
// الأدوار للرحلة والعضوية في اللجان للكتاب (bookAccess في master-book.js)، فعضو اللجنة بلا دور لا يُرشَّح ولا يُكلَّف ولا يظهر
// في أي موضع من الرحلة. كل مرشِّح للرحلة يمر بها (اختبار الحارس expert-service.test.js). والثابت أعلاه لا يتغير
/** @param {{ status?: string | null, roles?: string[] | null } | null | undefined} e */
export const journeyApproved = (e) => !!e && EXPERT_APPROVED.includes(String(e.status)) && (e.roles || []).length > 0;
/** يصلح مستشارًا (افتراضيًا للجهة أو موروثًا في دفعة): معتمد في الرحلة ويحمل دور «مستشار» في ملفه، كالتعيين اليدوي في cohortSave (قرار المالك 2026-12-12) */
export const canAdvise = (e) => journeyApproved(e) && (e.roles || []).includes('advisor');
/** @param {{ advisor_expert_id?: string | null } | null} cohort
 *  @param {{ expert_id: string, created_at?: string | null, added_by?: string | null }[]} team صفوف cohort_experts للدفعة
 *  @param {{ id: string, name: string, advisor_expert_id?: string | null }[]} groups مجموعات الدفعة */
export function teamRows(cohort, team, groups) {
  const rows = new Map();
  const row = (id) => {
    if (!rows.has(id)) rows.set(id, { expert_id: id, member: false, advisor: false, groups: [], added_at: null, added_by: null, team_role: null, deputy_approved_at: null, display_role: 'reviewer' });
    return rows.get(id);
  };
  if (cohort?.advisor_expert_id) row(cohort.advisor_expert_id).advisor = true;
  for (const t of team || []) Object.assign(row(t.expert_id), { member: true, added_at: t.created_at || null, added_by: t.added_by || null,
    team_role: TEAM_ROLES.includes(t.team_role) ? t.team_role : 'reviewer', deputy_approved_at: t.team_role === 'deputy' ? t.deputy_approved_at || null : null });
  for (const g of groups || []) if (g.advisor_expert_id) row(g.advisor_expert_id).groups.push({ id: g.id, name: g.name });
  // الدور الظاهر بالأسبقية (فرق الخبراء، المرحلة 1): قائد، ثم نائب، ثم خبير مجموعة، ثم عضو اطلاع. لا يؤخذ من العمود وحده
  for (const r of rows.values()) r.display_role = r.advisor ? 'lead' : r.team_role === 'deputy' ? 'deputy' : r.groups.length ? 'group' : 'reviewer';
  const rank = (r) => ({ lead: 0, deputy: 1, group: 2, reviewer: 3 })[r.display_role];
  return [...rows.values()].sort((a, b) => rank(a) - rank(b));
}

// ── فرق الخبراء للدفعة، المرحلة 1 (قرار المالك 2026-12-05): المحلّل الواحد للدور الفعلي لكل خبير مع كل مشارك ──
// المصدر: المقرِّر الفعلي advisorOf(p) كما هو (خبير المجموعة > قائد الدفعة > المشرف العام)، وصف cohorts (team_enabled)،
// وصف عضوية الخبير في cohort_experts (team_role وdeputy_approved_at). النائب المعتمد يقرّر حيث يكون قائد الدفعة هو المقرِّر
// (via 'cohort') وحده. القيمة في القاعدة reviewer وتُسمّى في الواجهة «عضو اطلاع» (TEAM_ROLE_AR في labels.js)
export const TEAM_ROLES = Object.freeze(['deputy', 'reviewer']);
/** @param {{ expertId: string, decider?: { id?: string|null, via?: string|null } | null, cohort?: any, membership?: { team_role?: string|null, deputy_approved_at?: string|null } | null, excluded?: Set<string> | null }} x
 *  @returns {'lead' | 'deputy_approved' | 'deputy' | 'reviewer' | null} */
export function roleFor({ expertId, decider = null, cohort = null, membership = null, excluded = null }) {
  if (!expertId) return null;
  // موضع الاستبعاد المستقبلي (تعارض المصالح، سياسة الفريق): لا يُغذّى في المرحلة 1
  if (excluded?.has?.(expertId)) return null;
  if (decider?.id && decider.id === expertId) return 'lead';
  if (!cohort || cohort.team_enabled !== true || cohort.status === 'closed' || cohort.is_default) return null;
  if (cohort.advisor_expert_id && cohort.advisor_expert_id === expertId) return 'reviewer';
  if (!membership) return null;
  if (membership.team_role === 'deputy') {
    if (membership.deputy_approved_at) return decider?.via === 'cohort' ? 'deputy_approved' : 'reviewer';
    return 'deputy';
  }
  return 'reviewer';
}
export const canDecide = (r) => r === 'lead' || r === 'deputy_approved';
export const canSee = (r) => r != null;
// مؤشرات تغطية الفريق للدفعة: من بلا مستشار فعلي (effectiveAdvisorId نفسه الذي يقرر الصلاحية)، والمجموعات بلا خبير معتمد،
// ومن بلا مجموعة. للعرض في الدفعة وصفحة الجهة، لا تمنع شيئًا
// without_advisor: بلا محكّم حقيقي. وينقسم (الميزة 2): fallback_covered «مغطى بالمشرف الافتراضي»، وuncovered «بلا أحد» (يجب أن يبقى صفرًا)
/** @param {{ advisor_expert_id?: string | null } | null} cohort @param {{ id: string, group_id?: string | null }[]} members
 *  @param {{ id: string, advisor_expert_id?: string | null }[]} groups @param {Iterable<string>} approved @param {string | null} [fallback] */
export function teamCoverage(cohort, members, groups, approved, fallback) {
  const ok = new Set(approved || []);
  const gAdv = new Map((groups || []).map((g) => [g.id, g.advisor_expert_id || null]));
  const ms = members || [];
  const real = (m) => effectiveAdvisorId({ group: gAdv.get(m.group_id) || null, cohort: cohort?.advisor_expert_id || null }, ok);
  const without = ms.filter((m) => !real(m)).length;
  const fbOk = !!(fallback && ok.has(fallback));
  return {
    members: ms.length,
    without_advisor: without,
    // الحقلان حين يمرّر المستدعي المشرف الافتراضي (ولو null: غير مضبوط)، والنداء الأقدم بلا المعامل يبقى بشكله
    ...(fallback !== undefined ? { fallback_covered: fbOk ? without : 0, uncovered: fbOk ? 0 : without } : {}),
    groups: (groups || []).length,
    groups_without_expert: (groups || []).filter((g) => !(g.advisor_expert_id && ok.has(g.advisor_expert_id))).length,
    ungrouped: ms.filter((m) => !m.group_id).length,
  };
}
// فريق البرنامج كما يراه منسق الجهة (قرار المالك 2026-11-11): الاسم والمسمى والأدوار، والنبذة القصيرة للمستشار،
// بلا بريد ولا جوال (التواصل عبر إدارة البرنامج). المعتمدون وحدهم. والمجموعات بأسمائها وأعدادها وخبرائها،
// وأسماء أعضائها لمن يرى قائمة المشاركين وحده. بلا صلاحية «فريق البرنامج» لا شيء
/** @param {{ cohort: any, rows: ReturnType<typeof teamRows>, experts: any[], groups: any[], members: { id: string, name: string, group_id?: string | null }[] }} d
 *  @param {{ team?: boolean, list?: boolean }} perms */
export function coordTeamView({ cohort, rows, experts, groups, members }, perms) {
  if (!perms?.team) return null;
  const ok = new Map((experts || []).filter(journeyApproved).map((e) => [e.id, e]));
  const card = (e) => ({ full_name: e.full_name, title: e.title || null, roles: e.roles || [] });
  const adv = (rows || []).find((r) => r.advisor && ok.has(r.expert_id));
  const ms = members || [];
  return {
    cohort: { ...(cohort?.id ? { id: cohort.id } : {}), name: cohort?.name || '', starts_on: cohort?.starts_on || null, ends_on: cohort?.ends_on || null },
    advisor: adv ? { ...card(ok.get(adv.expert_id)), bio: ok.get(adv.expert_id).bio ? String(ok.get(adv.expert_id).bio).slice(0, 280) : null } : null,
    team: (rows || []).filter((r) => !r.advisor && ok.has(r.expert_id)).map((r) => ({ ...card(ok.get(r.expert_id)), groups: r.groups.map((g) => g.name) })),
    groups: (groups || []).map((g) => {
      const inG = ms.filter((m) => m.group_id === g.id);
      return { name: g.name, count: inG.length, expert: ok.get(g.advisor_expert_id)?.full_name || null, ...(perms.list ? { members: inG.map((m) => m.name) } : {}) };
    }),
    participants: ms.length,
  };
}
// مدة الدفعة، وهي مدة التكليف فيها: صياغة واحدة للوحة الإدارة وبوابة الخبير وبريد التكليف. التاريخ يوم بلا ساعة،
// فيُقرأ ظهرًا بتوقيت الرياض فلا يرجع يومًا في منطقة زمنية أخرى
const periodDay = (d) => (/^\d{4}-\d{2}-\d{2}/.test(String(d || ''))
  ? new Date(`${String(d).slice(0, 10)}T12:00:00Z`).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Riyadh' }) : '');
/** @param {{ starts_on?: string | null, ends_on?: string | null } | null} c */
export function cohortPeriodAr(c) {
  const s = periodDay(c?.starts_on), e = periodDay(c?.ends_on);
  if (s && e) return `${s} إلى ${e}`;
  if (s) return `من ${s}`;
  if (e) return `حتى ${e}`;
  return 'لم تُحدَّد مدة الدفعة بعد';
}
// ما يحمله الخبير في دفعة، بصيغة من يُخاطَب عنه: للبريد وبوابة الخبير
/** @param {{ advisor?: boolean, groups?: { name: string }[] }} a */
export function assignmentScopeAr(a) {
  const parts = [];
  if (a?.advisor) parts.push('مستشار الدفعة');
  if (a?.groups?.length) parts.push(`خبير ${a.groups.map((g) => g.name).join('، ')}`);
  // التكليف الفردي (R5): طلب خدمة مقبول في دفعة لست في فريقها، كالموجّه في الدفعة المفتوحة
  for (const r of a?.individual || []) parts.push(r.role_ar || r.role);
  if (a?.fallback) parts.push('المشرف الافتراضي لمن لا محكّم له');
  return parts.length ? parts.join(' · ') : 'عضو فريق الدفعة';
}
// كم مشاركًا يخدم كل خبير في الدفعة بصفته مستشارهم الفعلي (effectiveAdvisorId): مستشار الدفعة لمن ليس لمجموعته خبير، وخبير المجموعة لأعضائها
/** @param {any} cohort @param {any[]} members @param {any[]} groups @param {Iterable<string>} approved @param {string | null} [fallback]
 *  @returns {Record<string, number>} */
export function servedBy(cohort, members, groups, approved, fallback = null) {
  const ok = new Set(approved || []);
  const gAdv = new Map((groups || []).map((g) => [g.id, g.advisor_expert_id || null]));
  const out = {};
  for (const m of members || []) {
    const id = effectiveAdvisorId({ group: gAdv.get(m.group_id) || null, cohort: cohort?.advisor_expert_id || null }, ok, fallback);
    if (id) out[id] = (out[id] || 0) + 1;
  }
  return out;
}
// تكليفات خبير من المصادر الثلاثة نفسها: سطر لكل دفعة بما يحمله فيها. للإدارة في ملفه، وللخبير في «تكليفاتي»
/** @param {string} expertId @param {any[]} cohorts الدفعات المعنية @param {{ cohort_id: string, expert_id: string }[]} team
 *  @param {{ id: string, cohort_id: string, name: string, advisor_expert_id?: string | null }[]} groups */
// المصدر الرابع (R5): طلبات الخدمة المقبولة له (expert_requests)، كل منها بدفعة مشاركه (pickCohort). كانت «تكليفاتي» تقرأ
// المصادر الثلاثة وحدها، فيغيب الموجّه المسند فرديًا في دفعة لم يُضَف إلى فريقها. individual: دور لكل سطر بعدد من يخدمهم به
/** @param {{ cohort_id: string | null, role: string, role_ar?: string, participant_id?: string }[]} [requests] */
// fallback: عدد من يغطيهم المشرف الافتراضي في كل دفعة (Map معرّف الدفعة ← العدد)، فيظهر سطرها بصفته «مشرفًا افتراضيًا»
/** @param {string} expertId @param {any[]} cohorts @param {any[]} team @param {any[]} groups @param {any[]} [requests] @param {Map<string, number> | null} [fallback] */
export function expertAssignments(expertId, cohorts, team, groups, requests = [], fallback = null) {
  const out = new Map();
  const byId = new Map((cohorts || []).map((c) => [c.id, c]));
  const of = (c) => {
    if (!out.has(c.id)) out.set(c.id, { cohort_id: c.id, cohort: c.name, organization_id: c.organization_id || null, status: c.status || null, is_default: !!c.is_default, starts_on: c.starts_on || null, ends_on: c.ends_on || null, advisor: false, member: false, groups: [], individual: [] });
    return out.get(c.id);
  };
  for (const c of cohorts || []) if (c.advisor_expert_id === expertId) of(c).advisor = true;
  for (const t of team || []) if (t.expert_id === expertId && byId.has(t.cohort_id)) of(byId.get(t.cohort_id)).member = true;
  for (const g of groups || []) if (g.advisor_expert_id === expertId && byId.has(g.cohort_id)) of(byId.get(g.cohort_id)).groups.push({ id: g.id, name: g.name });
  for (const r of requests || []) {
    if (!r?.cohort_id || !byId.has(r.cohort_id)) continue;
    const row = of(byId.get(r.cohort_id));
    const hit = row.individual.find((x) => x.role === r.role);
    if (hit) hit.count += 1; else row.individual.push({ role: r.role, role_ar: r.role_ar || r.role, count: 1 });
  }
  for (const [cid, n] of fallback || []) if (n && byId.has(cid)) of(byId.get(cid)).fallback = n;
  // غير المغلقة أولًا، ثم الأحدث بداية
  const closed = (a) => (a.status === 'closed' ? 1 : 0);
  return [...out.values()].sort((a, b) => closed(a) - closed(b) || String(b.starts_on || '').localeCompare(String(a.starts_on || '')));
}

// ── التقييم في الاتجاهين ──
// يقبل المعايير المعروفة وحدها، كل منها 1 إلى 5، والمعدل متوسطها. ناقص = مرفوض
export function cleanRating(scores, keys) {
  const out = {};
  for (const k of keys) {
    const n = Math.round(Number(scores?.[k]));
    if (!(n >= 1 && n <= 5)) return null;
    out[k] = n;
  }
  const overall = Math.round((Object.values(out).reduce((a, n) => a + n, 0) / keys.length) * 100) / 100;
  return { scores: out, overall };
}
// تقييم الخبير المجمّع: يُعرض رقمه لغير الإدارة بعد MIN_RATINGS فقط، فلا يُستدل على رأي فرد
export const MIN_RATINGS = 5;
export function ratingSummary(rows = []) {
  const n = rows.length;
  const avg = n ? Math.round((rows.reduce((a, r) => a + Number(r.overall), 0) / n) * 10) / 10 : null;
  return { avg, count: n, visible: n >= MIN_RATINGS };
}

// ── من يرى تقييم الخبير (تصور 360، المرحلة 0ب، قرار المالك 2026-11-11) ──
// المشارك لا يرى نجوم الخبير أبدًا: التقييم يعمل داخل الترشيح (MATCH_WEIGHTS.quality) وتراه الإدارة كاملًا.
// والخبير يرى ملخصه بنافذة دورية لا مع كل تقييم: بعد بلوغ MIN_RATINGS يتحدث الملخص حين تجتمع MIN_RATINGS
// تقييمات جديدة ويمضي RATING_WINDOW_DAYS على آخر تحديث، أيهما أبعد. فلا يستدل من تغير المتوسط صباحًا على
// تقييم من جلس معه أمس. والمعايير مقربة إلى نصف درجة.
export const RATING_WINDOW_DAYS = 30;
/** @param {{overall:number, scores?:Record<string,number>, created_at:string}[]} rows @param {string[]} keys */
export function expertOwnRating(rows = [], keys = [], now = Date.now()) {
  const t = (x) => Date.parse(x.created_at) || 0;
  const list = [...rows].sort((a, b) => t(a) - t(b));
  let cut = 0, at = null;
  for (;;) {
    const need = cut + MIN_RATINGS;
    if (list.length < need) break;
    const ready = cut === 0 ? t(list[need - 1]) : Math.max(t(list[need - 1]), at + RATING_WINDOW_DAYS * 864e5);
    if (ready > now) break;
    let k = need;
    while (k < list.length && t(list[k]) <= ready) k++;
    cut = k; at = ready;
  }
  const shown = list.slice(0, cut);
  if (!cut) return { visible: false, count: list.length, min: MIN_RATINGS };
  const half = (v) => Math.round(v * 2) / 2;
  const criteria = Object.fromEntries(keys.map((k) => [k, half(shown.reduce((a, x) => a + Number(x.scores?.[k] || 0), 0) / cut)]));
  return { visible: true, avg: ratingSummary(shown).avg, count: cut, criteria, updated_at: new Date(at).toISOString(), pending: list.length - cut };
}
// تنبيه الإدارة: متوسط آخر RATING_DROP.last تقييمات تحت RATING_DROP.below
export const RATING_DROP = { last: 5, below: 3.5 };
export function ratingDrop(rows = []) {
  const last = [...rows].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, RATING_DROP.last);
  if (last.length < RATING_DROP.last) return null;
  const avg = ratingSummary(last).avg;
  return avg < RATING_DROP.below ? { avg, last: RATING_DROP.last } : null;
}

// ── الاسم على الشهادة (التدقيق 2026-11-10، البند 7.3) ──
// مصدر واحد للواجهة والخادم: اسمان على الأقل بالحروف (مع التشكيل والفواصل المعتادة في الأسماء)، كل منهما حرفان فأكثر،
// بلا أرقام ولا رموز. الإنجليزي بالحروف اللاتينية واسمان على الأقل. والمسمى ثلاثة أحرف على الأقل.
export function certNameOk(v) {
  const w = String(v || '').trim().split(/\s+/);
  return w.length >= 2 && w.every((x) => /^[\p{L}\p{M}.'’-]+$/u.test(x)) && w.filter((x) => x.replace(/[^\p{L}]/gu, '').length >= 2).length >= 2;
}
export function certNameEnOk(v) {
  const t = String(v || '').trim();
  return /^[A-Za-z][A-Za-z .'-]{1,119}$/.test(t) && certNameOk(t);
}
export const JOB_TITLE_MIN = 3;

// ── روابط الاستعمال الواحد بعد القرار (التدقيق 2026-11-10، البند 4.5) ──
// رابط المقيّم والراعي ومؤكد الأثر وعرض الخدمة كان يبقى يعرض القرار واسم المشارك بلا نهاية. بعد القرار يبقى صالحًا
// للاطلاع 30 يومًا ثم يُرد بأنه انتهى. قبل القرار تحكمه مهلته الأصلية كما كانت.
export const LINK_AFTER_DECISION_DAYS = 30;
export function linkAfterDecisionOk(decidedAt, now = Date.now()) {
  if (!decidedAt) return true;
  const t = Date.parse(decidedAt);
  return !Number.isFinite(t) || now - t <= LINK_AFTER_DECISION_DAYS * 864e5;
}
export const LINK_CLOSED_AR = 'انتهت مدة الاطلاع على هذا الرابط بعد تسجيل القرار. إن احتجت شيئًا فراسلنا.';

// المرافق الذكي داخل تطبيق القادة (لم يُبنَ بعد، والقاعدة هنا مصدرها الواحد): يعمل حين تسمح به الجهة ولا تطفئه الدفعة،
// والفرد بلا جهة مسموح له افتراضيًا. مساعد الموقع العام (agent-chat) لا يمر بهذه القاعدة.
export function companionAllowed(org, cohort) {
  return (org ? org.companion_allowed !== false : true) && cohort?.companion !== false;
}

// حقول النموذج التعليمي: قائمة مضبوطة الأنواع، بمفاتيح ثابتة لا تتغير بتغيير العنوان
const FIELD_TYPES = new Set(['text', 'textarea', 'select', 'table', 'date']);
// fail: يرمي خطأ المستدعي (Fail في الخادم). يحفظ كل خاصية تقرؤها fieldsFor، فلا يُسقط حفظ اللوحة شرط إلزام أو مستوى
/** @param {unknown} input @param {(m: string) => never} [fail] */
export function cleanModelFieldsOf(input, fail = (m) => { throw new Error(m); }) {
  const list = Array.isArray(input) ? input : [];
  const keys = new Set();
  return list.slice(0, 30).map((/** @type {any} */ f, /** @type {number} */ i) => {
    const type = FIELD_TYPES.has(f?.type) ? f.type : 'textarea';
    let key = String(f?.key || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') || `f${i + 1}`;
    while (keys.has(key)) key += '_';
    keys.add(key);
    const label = String(f?.label || '').trim().slice(0, 200);
    if (!label) fail(`الحقل ${i + 1} بلا عنوان`);
    /** @type {Record<string, any>} */
    // optional-exempt: حقل نموذج يحرره المدير، لا نشاط
    const out = { key, label, type, hint: String(f?.hint || '').slice(0, 300), required: f?.required !== false };
    if (type === 'select') {
      out.options = (Array.isArray(f.options) ? f.options : []).map((/** @type {unknown} */ x) => String(x).trim()).filter(Boolean).slice(0, 20);
      if (out.options.length < 2) fail(`الحقل "${label}" يحتاج خيارين على الأقل`);
    }
    if (type === 'table') {
      out.columns = (Array.isArray(f.columns) ? f.columns : []).map((/** @type {unknown} */ x) => String(x).trim()).filter(Boolean).slice(0, 10);
      if (!out.columns.length) fail(`الجدول "${label}" يحتاج عمودًا واحدًا على الأقل`);
      out.min_rows = Math.max(1, Math.min(30, Math.round(Number(f.min_rows) || 1)));
      // التأسيسي بصفوف أقل: لا يُحفظ إلا إن كان أقل من العام
      const mb = Math.round(Number(f.min_rows_beginner) || 0);
      if (mb >= 1 && mb < out.min_rows) out.min_rows_beginner = mb;
      // أعمدة التأسيسي وعناوينها (beginnerColumns): تُحفظ إن كانت مواضع صحيحة من أعمدة الجدول
      const cb = validBeginnerColumns({ columns: out.columns, columns_beginner: f.columns_beginner });
      if (cb) {
        out.columns_beginner = cb;
        const lb = (Array.isArray(f.labels_beginner) ? f.labels_beginner : []).map((/** @type {unknown} */ x) => String(x ?? '').trim().slice(0, 80));
        if (lb.some(Boolean)) out.labels_beginner = lb.slice(0, cb.length);
      }
      // جدول يُبنى على جدول نموذج آخر: يستورد المشارك صفوفه منه بنقرة
      const im = f.import && typeof f.import === 'object' ? f.import : null;
      if (im && /^[a-z0-9-]{2,60}$/.test(String(im.model || '')) && /^[a-z0-9_-]{1,40}$/.test(String(im.field || ''))) out.import = { model: im.model, field: im.field };
    }
    // التعمق داخل النموذج نفسه: حقل من مستوى أعلى، أو لنطاقات بعينها
    if (LEVELS.includes(f?.min_level) && f.min_level !== 'beginner') out.min_level = f.min_level;
    const scopes = (Array.isArray(f?.scopes) ? f.scopes : []).filter((/** @type {string} */ x) => SCOPES.includes(x));
    if (scopes.length && scopes.length < SCOPES.length) out.scopes = [...new Set(scopes)];
    // حقل اسم المشروع يأخذ قيمته من بطاقة المبادرة، فلا يكتبه المشارك مرتين
    if (type === 'text' && f?.bind === 'initiative') out.bind = 'initiative';
    // اتفاق التعلم: الراعي من البطاقة (bind sponsor)، والإجابة القديمة تبقى إن كُتبت (keep)، والموعد تاريخ قادم (future)
    if (type === 'text' && f?.bind === 'sponsor') out.bind = 'sponsor';
    if (out.bind && f?.keep === true) out.keep = true;
    if (type === 'date' && f?.future === true) out.future = true;
    // حقل تعمق المسار: يظهر لمن بُعد النموذج محور الأولوية في مساره فقط
    if (f?.track === true) out.track = true;
    // مطلوب من مستوى بعينه فأعلى، ظاهر لمن دونه اختياريًا (fieldsFor)، وعنوان مجموعة يسبق الحقل في ورقة العمل
    if (LEVELS.includes(f?.required_from) && f.required_from !== 'beginner') out.required_from = f.required_from;
    // عنوان الحقل وتلميحه للتأسيسي (fieldsFor): يُحفظان كما كُتبا
    for (const k of ['label_beginner', 'hint_beginner']) { const t = String(f?.[k] || '').trim().slice(0, k === 'label_beginner' ? 200 : 300); if (t) out[k] = t; }
    // مثال لكل نوع مبادرة (examples_by_type، م6): يُحفظ ما كُتب لنوع معروف وحده، والحقل للتأسيسي وحده (only_beginner)
    const ex = cleanExamplesByType(f?.examples_by_type);
    if (Object.keys(ex).length) out.examples_by_type = ex;
    if (f?.only_beginner === true) out.only_beginner = true;
    const group = String(f?.group || '').trim().slice(0, 60);
    if (group) out.group = group;
    // مطلوب لمن اعتُمد مساره بعد هذا الوقت (fieldsFor since): يبقى كما كتبه الترحيل
    if (typeof f?.required_after === 'string' && Number.isFinite(Date.parse(f.required_after))) out.required_after = f.required_after.slice(0, 40);
    // نواة التأسيسي (fieldsFor): خارج النواة لمن بدأ بعد الوقت، والربط بالبطاقة للتأسيسي. تبقى كما كتبها الترحيل
    for (const k of ['deepen_after', 'bind_after', 'hide_beginner_after']) if (typeof f?.[k] === 'string' && Number.isFinite(Date.parse(f[k]))) out[k] = f[k].slice(0, 40);
    if (type !== 'table' && type !== 'select' && BIND_KINDS.includes(f?.bind_beginner)) out.bind_beginner = f.bind_beginner;
    return out;
  });
}

