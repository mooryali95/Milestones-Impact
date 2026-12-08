// ════════════════════════════════════════════════════════════════
// الرأي الثاني وتقرير المعايرة (الوثيقة الحية، المرحلة الرابعة، قرار المالك 2026-12-04): منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// التصحيح المزدوج عند الاستثناء وحده، لا في كل وثيقة:
//   • المحفزات: اختلاف الخبير والرأي الآلي بمستويين أو أكثر في بعد (ai_review.second_opinion)، ودرجة على حافة العتبة
//     (من العتبة إلى ما دون العتبة وخمس درجات)، وتظلم مفتوح، والرسوب بحد المعيار وحده (floor، P-04 م8) حيث القاعدة نافذة.
//   • المحفز لا يقرر شيئًا: يجعل الوثيقة مؤهلة، ويُبقي اعتمادها حتى تقرر الإدارة. الإدارة تسند رأيًا ثانيًا إلى خبير آخر غير
//     المراجع الأول، أو تقرر دونه. والخبير الثاني يقيّم مستقلًا: لا يرى تقييم الأول ولا الرأي الآلي.
//   • الرأي الثاني صف في سجل التقييمات بنوع second وقرار opinion، على النسخة نفسها التي قُيّمت، ولا يغيّر الدرجة.
//   • القرار النهائي للإدارة: تثبيت التقييم (final_keep) أو تعديله (final_adjust)، وفي التظلم المفتوح قرار التظلم نفسه.
//   • لا يراه المشارك: لا محفز ولا رأي ثانٍ ولا اسم خبير. يرى نتيجة القرار وحدها حين تُعتمد وثيقته.
// تقرير المعايرة للإدارة: توافق الخبير والرأي الآلي والرأي الثاني لكل خبير ولكل برنامج، بالقاعدة نفسها لاختبار التوافق
// (فرق مستوى واحد على الأكثر توافق، ومستويان فأكثر اختلاف)، ومعه التطابق التام.
import { RUBRIC_SCALE } from './labels.js';

const LEVEL_NAMES = RUBRIC_SCALE.levels.map((l) => l.ar);
const levelAr = (/** @type {unknown} */ n) => LEVEL_NAMES[Math.round(Number(n)) - 1] || null;

// floor (P-04، م8): الرسوب بحد المعيار وحده يُعرض على الرأي الثاني حيث القاعدة نافذة، ولو كان مفتاح الرأي الثاني مطفأً.
// الترحيل 20261207130000 يوسّع قيد capstone_second_opinions.triggers له، والإدراج يتحمل القيد القديم (capstone-second-floor.js insertSecondRequest)
export const SECOND_TRIGGERS = Object.freeze(['ai_gap', 'borderline', 'appeal', 'floor']);
export const SECOND_STATUSES = Object.freeze(['open', 'submitted', 'decided', 'cancelled']);
export const SECOND_OUTCOMES = Object.freeze(['keep', 'adjust']);
// حافة العتبة بالدرجات فوقها: من العتبة إلى ما دون العتبة وخمس
export const SECOND_BORDER = 5;
// الاختلاف بالمستويات: المستويان فأكثر اختلاف، كما في الرأي الآلي (capstone-ai.js AI_GAP_REASON)
export const SECOND_GAP = 2;
export const SECOND_NOTE_MIN = 10;
export const SECOND_DUE_DAYS = 7;
// أقل عدد وثائق يُقرأ به توافق خبير أو برنامج دون تنبيه «عينة صغيرة»
export const CALIBRATION_MIN_DOCS = 5;

export const TRIGGER_AR = Object.freeze({
  ai_gap: 'اختلف الخبير والرأي الآلي بمستويين أو أكثر',
  borderline: 'الدرجة على حافة العتبة',
  appeal: 'تظلم مفتوح',
  floor: 'الدرجة تبلغ العتبة، ومعيار بالمستوى الأول',
});

export const SECOND_AR = Object.freeze({
  title: 'الرأي الثاني',
  note: 'رأي خبير آخر عند الاستثناء وحده. لا يراه المشارك، والقرار النهائي للإدارة.',
  setting: 'الرأي الثاني عند الاستثناء',
  settingHint: 'تُبقى الوثيقة المقبولة قبل اعتمادها إن اختلف الخبير والرأي الآلي بمستويين أو أكثر، أو كانت درجتها على حافة العتبة، حتى تقرر الإدارة. والتظلم المفتوح يتيح رأيًا ثانيًا كذلك',
  eligible: 'الوثيقة مؤهلة لرأي ثانٍ',
  held: 'اعتمادها معلق حتى تقرر الإدارة',
  request: 'أسند الرأي الثاني',
  expert: 'الخبير الثاني',
  pickExpert: 'اختر خبيرًا غير المراجع الأول',
  noExperts: 'لا خبير متاح غير المراجع الأول',
  requested: 'طُلب الرأي الثاني',
  waiting: 'بانتظار الخبير الثاني',
  submitted: 'وصل الرأي الثاني',
  cancel: 'ألغِ الإسناد',
  cancelled: 'أُلغي الإسناد',
  compare: 'المقارنة بُعدًا ببُعد',
  first: 'المراجع الأول',
  ai: 'الرأي الآلي',
  second: 'الرأي الثاني',
  gap: 'يختلفان بمستويين أو أكثر',
  decide: 'القرار النهائي',
  keep: 'ثبّت تقييم المراجع الأول',
  adjust: 'عدّل التقييم',
  decideNote: 'سبب القرار (عشرة أحرف على الأقل)',
  decideAppealNote: 'تعليل القرار للمشارك (عشرة أحرف على الأقل)',
  appealNote: 'التظلم مفتوح، فقرارك هنا هو قرار التظلم ويصل تعليله المشارك.',
  decideWithout: 'يمكنك القرار دون رأي ثانٍ.',
  decided: 'سُجّل القرار النهائي',
  kept: 'ثُبّت التقييم',
  adjusted: 'عُدّل التقييم',
  // بوابة الخبير الثاني: مستقل لا يرى تقييم الأول ولا الرأي الآلي
  inbox: 'طلبات رأي ثانٍ',
  inboxNote: 'قيّم الوثيقة بالمعيار نفسه مستقلًا. لا ترى تقييم المراجع الأول ولا يرى المشارك رأيك، والقرار النهائي للإدارة.',
  give: 'قيّم',
  send: 'أرسل رأيك',
  sent: 'وصل رأيك الثاني إلى فريق البرنامج. شكرًا لك.',
  due: 'المطلوب قبل',
  summary: 'خلاصة رأيك (اختيارية)',
  notFound: 'لا طلب رأي ثانٍ مفتوح لك على هذه الوثيقة',
  notEligible: 'الوثيقة ليست مؤهلة لرأي ثانٍ الآن',
  sameExpert: 'الرأي الثاني لخبير غير المراجع الأول',
  open: 'للوثيقة طلب رأي ثانٍ قائم، فألغه قبل إسناد غيره',
  nothingToDecide: 'لا رأي ثانٍ ينتظر قرارك لهذه الوثيقة',
  // تقرير المعايرة
  calTitle: 'تقرير المعايرة',
  calNote: 'توافق المراجع الأول مع الرأي الآلي ومع الرأي الثاني، والرأي الآلي مع الرأي الثاني. التوافق: فرق مستوى واحد على الأكثر في البعد، والتطابق التام معه.',
  calByExpert: 'لكل خبير',
  calByProgram: 'لكل برنامج',
  calOverall: 'الإجمالي',
  calDocs: 'الوثائق',
  calExpertAi: 'الخبير والرأي الآلي',
  calExpertSecond: 'الخبير والرأي الثاني',
  calAiSecond: 'الرأي الآلي والرأي الثاني',
  calWide: 'اختلاف بمستويين فأكثر',
  calFew: `عينة صغيرة (أقل من ${CALIBRATION_MIN_DOCS} وثائق)، فاقرأها بحذر`,
  calEmpty: 'لا تقييمات تكفي للمعايرة بعد.',
  calNone: 'لا يوجد',
});

const finite = (/** @type {unknown} */ v) => v != null && v !== '' && Number.isFinite(Number(v));

/** الدرجة على حافة العتبة: من العتبة إلى ما دون العتبة وحد الحافة @param {unknown} score @param {unknown} threshold */
export function borderline(score, threshold, margin = SECOND_BORDER) {
  if (!finite(score) || !finite(threshold)) return false;
  const s = Number(score), t = Number(threshold);
  return s >= t && s < t + margin;
}

/**
 * محفزات الرأي الثاني بترتيبها الثابت. aiReview: مراجعة القرار مقابل الرأي الآلي (capstone-ai.js aiReview) أو null.
 * floorOnly: الرسوب بحد المعيار وحده، من pass.js floorOnlyFail وحدها (capstone-second-floor.js acceptSecond)
 * @param {{ aiReview?: any, score?: unknown, threshold?: unknown, appealOpen?: boolean, spread?: unknown, spreadThreshold?: unknown, floorOnly?: boolean }} x
 */
export function secondTriggers({ aiReview = null, score = null, threshold = null, appealOpen = false, spread = null, spreadThreshold = null, floorOnly = false } = {}) {
  // لجنة التحكيم: التباين العالي بين المحكّمين علامة حافة كذلك (panel.js highSpread)، ولا يوقف شيئًا
  const wide = finite(spread) && finite(spreadThreshold) && Number(spread) > Number(spreadThreshold);
  const on = { ai_gap: aiReview?.second_opinion === true, borderline: borderline(score, threshold) || wide, appeal: !!appealOpen, floor: floorOnly === true };
  return SECOND_TRIGGERS.filter((k) => on[k]);
}

/** علامة الإبقاء في doc_options.review.second: معلق حتى تقرر الإدارة @param {string[]} triggers @param {string} at */
export const secondMark = (triggers, at) => ({ status: 'pending', triggers: [...triggers], at });

/** هل الإبقاء للرأي الثاني قائم @param {any} review doc_options.review */
export const secondPending = (review) => review?.second?.status === 'pending';

/**
 * علامة الإبقاء بعد قبول جديد: محفزات القبول الجديد تفتح دورة جديدة، وبلاها تُطوى علامة معلقة قديمة (superseded) فلا تُبقي
 * وثيقة قُبلت من جديد. ما سوى ذلك يبقى كما هو.
 * @param {any} prev علامة سابقة أو null @param {string[]} triggers @param {string} at
 */
export function nextMark(prev, triggers, at) {
  if (triggers.length) return secondMark(triggers, at);
  if (prev?.status === 'pending') return { ...prev, status: 'superseded', superseded_at: at };
  return prev || null;
}

/**
 * المقارنة بُعدًا ببُعد للإدارة: مستوى المراجع الأول والرأي الآلي والرأي الثاني بأسمائها، وعلامة الاختلاف بمستويين فأكثر
 * بين الأول والثاني.
 * @param {any[]} rubric @param {{ first?: any, ai?: any, second?: any }} s كل منها خريطة مستويات أو null
 */
export function comparisonOf(rubric, { first = null, ai = null, second = null } = {}) {
  return (rubric || []).map((r) => {
    const f = finite(first?.[r.key]) ? Number(first[r.key]) : null;
    const a = finite(ai?.[r.key]) ? Number(ai[r.key]) : null;
    const s = finite(second?.[r.key]) ? Number(second[r.key]) : null;
    return {
      key: r.key, title: r.title || r.key,
      first: f, ai: a, second: s, first_ar: levelAr(f), ai_ar: levelAr(a), second_ar: levelAr(s),
      wide: f != null && s != null && Math.abs(f - s) >= SECOND_GAP,
      ai_wide: f != null && a != null && Math.abs(f - a) >= SECOND_GAP,
    };
  });
}

/**
 * توافق زوج من المقيّمين على وثائق: لكل وثيقة مستويات الطرفين، ويُقارن كل بعد مشترك.
 * agreement نسبة الأزواج بفرق مستوى واحد على الأكثر، وexact المتطابقة، وwide عدد الأبعاد المختلفة بمستويين فأكثر.
 * @param {{ a: any, b: any }[]} items
 */
export function pairAgreement(items) {
  let docs = 0, pairs = 0, near = 0, same = 0, wide = 0;
  for (const it of items || []) {
    if (!it?.a || !it?.b) continue;
    const keys = Object.keys(it.a).filter((k) => finite(it.a[k]) && finite(it.b[k]));
    if (!keys.length) continue;
    docs++;
    for (const k of keys) {
      const gap = Math.abs(Number(it.a[k]) - Number(it.b[k]));
      pairs++;
      if (gap < SECOND_GAP) near++; else wide++;
      if (gap === 0) same++;
    }
  }
  const pct = (/** @type {number} */ n) => (pairs ? Math.round((n / pairs) * 1000) / 10 : null);
  return { docs, pairs, agreement: pct(near), exact: pct(same), wide };
}

// أول تقييم بشري بدرجات على النسخة هو المراجع الأول: قبول الخبير، أو قرار التظلم إن لم يسبقه قبول على النسخة نفسها
const FIRST_DECISIONS = new Set(['accept']);
const time = (/** @type {any} */ x) => Date.parse(x?.created_at || '') || 0;
/** مستويات المراجع الأول قبل أن يرى الرأي الآلي: اختياره الأول حيث سُجّل، وإلا قراره @param {any} r */
export const seenFirst = (r) => ({ ...(r?.scores || {}), ...(r?.ai_review?.first && typeof r.ai_review.first === 'object' ? r.ai_review.first : {}) });

/**
 * تقرير المعايرة من سجل التقييمات. rows: صفوف capstone_assessments (kind وdecision وversion_id وparticipant_id وscores وauthor).
 * لكل نسخة: المراجع الأول (أقدم قبول خبير عليها)، والرأي الآلي، وآخر رأي ثانٍ. ثم التوافق لكل خبير (بصفته مراجعًا أول)
 * ولكل برنامج وللإجمالي. programOf(participant_id) يعيد { id, name } أو null. nameOf(email) يعيد اسم الخبير أو null.
 * @param {any[]} rows @param {{ programOf?: (id: string) => any, nameOf?: (email: string) => string|null }} o
 */
export function calibrationOf(rows, { programOf = () => null, nameOf = () => null } = {}) {
  /** @type {Map<string, { participant: string, first: any, ai: any, second: any }>} */
  const byVersion = new Map();
  for (const r of [...(rows || [])].sort((x, y) => time(x) - time(y))) {
    if (!r?.version_id || !r.scores || typeof r.scores !== 'object') continue;
    const v = byVersion.get(r.version_id) || { participant: r.participant_id, first: null, ai: null, second: null };
    if (r.kind === 'expert' && r.author_role !== 'panel' && FIRST_DECISIONS.has(r.decision) && !v.first) v.first = r;
    else if (r.kind === 'ai') v.ai = v.ai || r;
    else if (r.kind === 'second' && r.decision === 'opinion') v.second = r;
    byVersion.set(r.version_id, v);
  }
  const docs = [...byVersion.values()].filter((v) => v.first);
  /** @param {typeof docs} list */
  const metrics = (list) => ({
    docs: list.length,
    with_ai: list.filter((v) => v.ai).length,
    with_second: list.filter((v) => v.second).length,
    // الخبير مقابل الآلة باختياره لحظة ظهر له الرأي (ai_review.first)، لا بما عدّله بعد رؤيته
    expert_ai: pairAgreement(list.map((v) => ({ a: seenFirst(v.first), b: v.ai?.scores || null }))),
    expert_second: pairAgreement(list.map((v) => ({ a: v.first.scores, b: v.second?.scores || null }))),
    ai_second: pairAgreement(list.map((v) => ({ a: v.ai?.scores || null, b: v.second?.scores || null }))),
    few: list.length < CALIBRATION_MIN_DOCS,
  });
  /** @param {(v: any) => { key: string, name: string } | null} keyOf */
  const group = (keyOf) => {
    /** @type {Map<string, { key: string, name: string, list: typeof docs }>} */
    const m = new Map();
    for (const v of docs) {
      const k = keyOf(v);
      if (!k) continue;
      const g = m.get(k.key) || { key: k.key, name: k.name, list: [] };
      g.list.push(v);
      m.set(k.key, g);
    }
    return [...m.values()].map((g) => ({ key: g.key, name: g.name, ...metrics(g.list) })).sort((a, b) => b.docs - a.docs || a.name.localeCompare(b.name, 'ar'));
  };
  return {
    overall: metrics(docs),
    experts: group((v) => {
      const e = String(v.first.author || '').trim().toLowerCase();
      return e ? { key: e, name: nameOf(e) || e } : null;
    }),
    programs: group((v) => {
      const p = programOf(v.participant);
      return p?.id ? { key: String(p.id), name: String(p.name || p.id) } : null;
    }),
  };
}

/** النسبة كما تُعرض في المعايرة، والغائب «لا يوجد» @param {number|null} v */
export const calPct = (v) => (v == null ? SECOND_AR.calNone : `${v}٪`);
