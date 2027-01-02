// ════════════════════════════════════════════════════════════════
// الحلقة المنهجية لوثيقة المبادرة (تقرير خبراء الوثيقة، المرحلة 5؛ اعتمد المالك توصياته 2026-12-05): منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// الوثيقة تقيس جودة الخطة، والقياس يقيس القائد، والمتابعة تقيس النقل. هنا ما يصل الثلاثة دون أن يُحسب شيء مرتين:
//   نمو القائد: سطر للقراءة وحدها من ملخص القياس نفسه (impact.ts participantSummary)، لا يُعاد حسابه.
//   خطة التطوير: اقتراح أضعف جدارتين من القياس المبدئي فوق الحقل، والمشارك يكتب النص بنفسه.
//   التقييم الذاتي: اختياري خلف إعداد مطفأ افتراضيًا (self_assessment)، يُحفظ مع التقديم وحده (doc_options.self) ويُكتب فوقه
//     في كل تقديم، فلا سجل له. يراه المستشار، ويرى المشارك الفارق بعد القرار.
//   مدة المراجعة المعلنة: إعداد بأيام العمل مطفأ افتراضيًا (review_days_announced = 0)، ومنه وحده سطر التوقع للمشارك.
//   قوالب الإعداد: تكتب الحقول القائمة نفسها (capstoneConfig)، فلا إعداد جديد خلفها.
import { capstoneConfig, CAPSTONE_DEFAULTS, REVIEW_DAYS_MAX, effectiveRubric } from './capstone.js';
import { workDaysAr } from './capstone-stage.js';
import { PRACTICE_MAX } from './tracking.js';
import { DIM_AR, fmtNum, RUBRIC_SCALE, TERMS, TIER_AR } from './labels.js';
import { unitAr } from './count-ar.js';

const LEVEL_AR = RUBRIC_SCALE.levels.map((l) => l.ar);
const lvl = (v) => { const n = Math.round(Number(v)); return n >= 1 && n <= RUBRIC_SCALE.levels.length ? n : null; };

// ── نمو القائد من القياس: للقراءة وحدها ──
export const LEADER_GROWTH_AR = Object.freeze({
  title: 'نموك قائدًا',
  note: 'من قياسك المبدئي والبعدي في الأطر الثلاثة، للقراءة وحدها. لا يدخل درجة وثيقتك.',
  empty: 'يظهر نموك قائدًا هنا بعد قياسك البعدي.',
});
/**
 * سطر نمو القائد من ملخص القياس (impact.ts participantSummary): المؤشر العام قبل وبعد، وهل الفرق أكبر من تذبذب القياس.
 * null بلا ملخص. reliable: 'up' | 'down' | 'flat' | null (overallChange.direction)
 * @param {{ before?: number|null, after?: number|null, reliable?: string|null }|null|undefined} s
 */
export function leaderGrowthAr(s) {
  if (!s || s.before == null || s.after == null) return null;
  const line = `مؤشرك العام في الأطر الثلاثة: ${fmtNum(s.before)} في البداية، و${fmtNum(s.after)} في القياس البعدي.`;
  const verdict = s.reliable === 'up' ? 'تقدّم أكبر من تذبذب القياس الطبيعي.'
    : s.reliable === 'down' ? `تراجع أكبر من تذبذب القياس، فاقرأه مع ${TERMS.yourAdvisor}.`
      : 'الفرق في حدود تذبذب القياس الطبيعي.';
  return { line, verdict, trend: s.reliable === 'up' || s.reliable === 'down' ? s.reliable : 'flat' };
}

// ── خطة التطوير موصولة بالقياس ──
export const DEV_PLAN_FIELD = Object.freeze({ chapter: 'development-plan', field: 'competencies' });
/**
 * أضعف جدارتين من القياس المبدئي: الإطار × الجانب (المعرفة، المواقف، الممارسة) بأدنى نسبة. بلا أرقام في النص.
 * results: { [dimension]: { knowledge, skill, behavior } } بالنسب. null إن قلّت الخلايا عن اثنتين
 * @param {Record<string, any>|null|undefined} results
 */
export function devPlanHint(results) {
  const cells = [];
  for (const [dim, r] of Object.entries(results || {})) {
    if (!DIM_AR[dim] || !r) continue;
    for (const tier of Object.keys(TIER_AR)) {
      const v = Number(r[tier]);
      if (r[tier] != null && Number.isFinite(v)) cells.push({ dimension: dim, tier, v });
    }
  }
  if (cells.length < 2) return null;
  const two = cells.sort((a, b) => a.v - b.v || a.dimension.localeCompare(b.dimension) || a.tier.localeCompare(b.tier)).slice(0, 2)
    .map(({ dimension, tier }) => ({ dimension, tier, title: `${TIER_AR[tier]} في ${DIM_AR[dimension]}` }));
  return { cells: two, line_ar: `من قياسك المبدئي، أضعف جدارتين لديك: ${two[0].title}، و${two[1].title}. اختر منهما أو مما تراه أصدق، واكتب السلوك الأسبوعي الذي ستمارسه لتقويتهما.` };
}
// سطر نقطتي المتابعة (اليوم 90 و180): هل مارس السلوك الذي اختاره؟ مثال واحد. اختياري، ويُقرأ مع سرد المراجعة
export { PRACTICE_MAX };
export const PRACTICE_AR = Object.freeze({
  label: 'هل مارست السلوك الذي اخترته في خطة تطويرك؟ مثال واحد',
  hint: 'موقف واحد من عملك منذ المراجعة السابقة: ماذا فعلت، ومن لاحظه. اختياري.',
  title: 'ممارسة خطة التطوير',
});

// ── التقييم الذاتي قبل التقديم (اختياري، خلف إعداد) ──
export const SELF_AR = Object.freeze({
  setting: 'تقييم ذاتي اختياري قبل التقديم',
  settingHint: 'يقدّر المشارك وثيقته بالمعيار قبل تقديمها، ويراه المستشار، ويرى المشارك الفارق بعد اعتماد وثيقته حين تظهر الدرجات. لا يدخل الدرجة، ويُحفظ مع آخر تقديم وحده',
  title: 'قدّر وثيقتك بالمعيار (اختياري)',
  note: `اختر مستوى لكل بُعد كما تراه أنت. يراه ${TERMS.yourAdvisor}، ولا يدخل درجتك، وترى الفارق بعد اعتماد وثيقتك.`,
  staff: 'تقدير المشارك لوثيقته',
  staffShort: 'تقديره لنفسه',
  staffNote: 'قدّره المشارك قبل التقديم، ولا يدخل الدرجة.',
  gapTitle: `تقديرك وتقدير ${TERMS.yourAdvisor}`,
  gapCols: Object.freeze(['البُعد', 'تقديرك', `تقدير ${TERMS.yourAdvisor}`]),
  clear: 'امسح تقديري',
});
/**
 * التقدير الذاتي منظفًا بمعيار البرنامج: مستوى من 1 إلى 4 لمفاتيح المعيار وحدها. null إن خلا.
 * @param {unknown} raw @param {any[]|null} [rubricDef] معيار البرنامج (capstoneConfig().rubric) أو الأصل
 */
export function cleanSelfScores(raw, rubricDef = null) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const keys = new Set(effectiveRubric(rubricDef).map((r) => r.key));
  const out = Object.fromEntries(Object.entries(/** @type {Record<string, unknown>} */ (raw)).filter(([k]) => keys.has(k)).map(([k, v]) => [k, lvl(v)]).filter(([, v]) => v != null));
  return Object.keys(out).length ? out : null;
}
/**
 * الفارق بعد القرار للمشارك: لكل بُعد قدّره، اسم مستواه واسم مستوى المستشار واتجاه الفرق، بلا أرقام. null بلا طرفين.
 * @param {Record<string, number>|null|undefined} self @param {Record<string, number>|null|undefined} scores @param {any[]} rubric
 */
export function selfGapView(self, scores, rubric = []) {
  if (!self || !scores) return null;
  const rows = (rubric || []).filter((r) => lvl(self[r.key]) && lvl(scores[r.key])).map((r) => {
    const a = lvl(self[r.key]), b = lvl(scores[r.key]);
    return { key: r.key, title: r.title, self: LEVEL_AR[a - 1], advisor: LEVEL_AR[b - 1], gap: a > b ? 'above' : a < b ? 'below' : 'same' };
  });
  if (!rows.length) return null;
  const n = (k) => rows.filter((x) => x.gap === k).length;
  const same = n('same'), above = n('above'), below = n('below');
  const parts = [same ? `طابق تقديرك تقدير ${TERMS.yourAdvisor} في ${dims(same)}` : null, above ? `وقدّرت نفسك أعلى في ${dims(above)}` : null, below ? `وأدنى في ${dims(below)}` : null].filter(Boolean);
  const line = parts.length ? `${[parts[0].replace(/^و/, ''), ...parts.slice(1)].join('، ')}.` : '';
  return { rows, line_ar: line };
}
const dims = (n) => (n === 1 ? 'بُعد واحد' : n === 2 ? 'بُعدين' : `${n} ${unitAr(n, 'أبعاد', 'بُعدًا')}`);
/** المستوى المختار باسمه للمستشار: «متقن» @param {unknown} v */
export const selfLevelAr = (v) => (lvl(v) ? LEVEL_AR[lvl(v) - 1] : null);

// ── مدة المراجعة المعلنة للمشارك (أيام عمل) ──
export { REVIEW_DAYS_MAX };
export const REVIEW_DAYS_AR = Object.freeze({
  setting: 'مدة المراجعة المعلنة للمشارك (أيام عمل)',
  settingHint: `صفر = لا تُعلن. بغيره يرى المشارك بعد التقديم «يصلك القرار عادةً خلال كذا يوم عمل». مهلة المراجع الداخلية أدناه لا تُعلن`,
});
export { workDaysAr };

// ── قوالب الإعداد الجاهزة: تكتب الحقول القائمة نفسها، والمتقدم يبقى مطويًا ──
// ai_suggest لا يكتبه قالب: تفعيله محجوب باختبار التوافق (capstone-ai.js aiGate). والمعيار والأنواع والمهل خارجها
export const CAPSTONE_PRESETS = Object.freeze([
  { key: 'basic', title: 'أساسي', note: 'جولة تحسين واحدة، والاعتماد للمستشار، والراعي اختياري. افتراض المنصة',
    fields: Object.freeze({ max_revisions: 1, sponsor_required: false, sponsor_endorsement: false, change_requests: false, second_opinion: false, withdraw_before_review: true, appeal_days: CAPSTONE_DEFAULTS.appeal_days }) },
  { key: 'org', title: 'مؤسسي بتأييد راعٍ', note: 'الراعي مشترط ويؤيد بعد القبول، وطلب تعديل فصول بموعد',
    fields: Object.freeze({ max_revisions: 1, sponsor_required: true, sponsor_endorsement: true, change_requests: true, second_opinion: false, withdraw_before_review: true, appeal_days: CAPSTONE_DEFAULTS.appeal_days }) },
  { key: 'strict', title: 'صارم بتظلم ورأي ثانٍ', note: 'رأي ثانٍ عند الاستثناء، وطلب تعديل بموعد، ولا سحب بعد التقديم، ومهلة تظلم أطول',
    fields: Object.freeze({ max_revisions: 1, sponsor_required: false, sponsor_endorsement: false, change_requests: true, second_opinion: true, withdraw_before_review: false, appeal_days: 14 }) },
]);
/** يطبق القالب على الإعداد الحالي: حقوله وحدها تتغير، والباقي كما هو @param {unknown} config @param {string} key */
export function applyPreset(config, key) {
  const p = CAPSTONE_PRESETS.find((x) => x.key === key);
  const c = /** @type {any} */ (config && typeof config === 'object' ? config : {});
  return p ? { ...c, ...p.fields } : c;
}
/** القالب الذي يطابقه الإعداد في حقوله، أو null («مخصص») @param {unknown} config */
export function presetOf(config) {
  const c = /** @type {Record<string, any>} */ (capstoneConfig(config));
  return CAPSTONE_PRESETS.find((p) => Object.entries(p.fields).every(([k, v]) => c[k] === v))?.key || null;
}

// ── قيمة الجهة بعملة صاحب القرار: تقدير متحفظ (tracking.js verifiedValue وportfolioOutcomes) ──
export const ORG_VALUE_AR = Object.freeze({
  title: 'قيمة متحققة أكّدها الرعاة',
  note: 'تقدير متحفظ: منافع نقدية من سجل منافع كل مبادرة، بقيمتها في آخر مراجعة أثر أكّدها راعيها، وبما لا يتجاوز مستهدفها. لا يعزل أثر البرنامج وحده.',
  success: 'حالات نجاح',
  successNote: 'مبادرات أكّد رعاتها مراجعة ختامها بعد 180 يومًا، الأعلى تحققًا أولًا.',
});
/** «1,250,000 ريال من 3 مبادرات، مقابل تكلفة تقديرية 400,000 ريال (3.1 ضعفها)». null بلا قيمة مؤكدة
 * @param {{ value?: number|null, value_count?: number, value_cost?: number|null, value_ratio?: number|null }|null|undefined} o */
export function orgValueLineAr(o) {
  if (!o || o.value == null) return null;
  const n = o.value_count || 0;
  const from = n === 1 ? 'من مبادرة واحدة' : n === 2 ? 'من مبادرتين' : `من ${n} ${unitAr(n, 'مبادرات', 'مبادرة')}`;
  const vs = o.value_cost ? `، مقابل تكلفتها التقديرية ${fmtNum(o.value_cost)} ريال${o.value_ratio != null ? ` (${fmtNum(o.value_ratio)} ضعفها)` : ''}` : '';
  return `${fmtNum(o.value)} ريال ${from}${vs}.`;
}
