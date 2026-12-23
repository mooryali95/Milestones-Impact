// ════════════════════════════════════════════════════════════════
// ما تحمله نسخة البرنامج فوق مراحله وبنوده: معالمه وقواعد تقييمه الختامي
// ════════════════════════════════════════════════════════════════
// النسخة تُجمِّد كل ما يُحكم به على المشارك: متى يستحق المعلم، وكم وزن كل مكوّن، وحد الاجتياز. فتعديل البرنامج مسودة لا تصل
// دفعة حتى تُنشر نسخة وتنتقل إليها. نسخة لا تحملها (قبل ترحيل 20261223130000) تُقرأ من البرنامج الحي كما كانت.
// من يعتمد التقييم (الطريقة وفريق الاعتماد) إدارة لا قياس: لا يُجمَّد ويسري فورًا، فلا يتعطل اعتماد لأن عضوًا غادر.
import { FINAL_COMPONENT_AR, finalConfig } from './final.js';
import { programDiff } from './logic.js';
import { countAr } from './labels.js';
import { MILESTONE_ANCHOR_AR } from './milestones.js';

export const APPROVAL_KEYS = Object.freeze(['approval', 'committee', 'committee_size']);
const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : null);
const NOT_RULE = [...APPROVAL_KEYS, 'version', 'effective_from'];
const without = (x, keys) => Object.fromEntries(Object.entries(x || {}).filter(([k]) => !keys.includes(k)));

/** قواعد التقييم كما تُحفظ في النسخة: بلا من يعتمد @param {any} raw */
export const rulesSnapshot = (raw) => without(obj(raw), APPROVAL_KEYS);
/** صفوف المعالم كما تُحفظ في النسخة: الفعّالة وحدها بمعرّفاتها @param {any[]} rows */
export const milestonesSnapshot = (rows) => (rows || []).filter((m) => m.active !== false)
  .map((m) => without(m, ['program_id', 'created_at', 'updated_at']))
  .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || String(a.id).localeCompare(String(b.id)));

/** إعداد التقييم الختامي الساري: قواعد النسخة ومن يعتمد من البرنامج الحي؛ ونسخة بلا قواعد (أو بلا نسخة) البرنامج كما هو
 * @param {any} data لقطة النسخة @param {any} live programs.final_eval */
export function finalEvalFrom(data, live) {
  const pin = obj(data?.final_eval);
  if (!pin) return live ?? null;
  const out = { ...pin };
  for (const k of APPROVAL_KEYS) if (obj(live) && k in live) out[k] = live[k];
  return out;
}

const ruleKeys = (raw) => without(finalConfig(raw), NOT_RULE);
/** أسماء ما اختلف من قواعد التقييم بين إعدادين، والأوزان بقيمها، فيقرأ المدير ما سيتغير @param {any} from @param {any} to @returns {string[]} */
export function rulesDiff(from, to) {
  const a = /** @type {any} */ (ruleKeys(from)), b = /** @type {any} */ (ruleKeys(to));
  const out = [];
  for (const [k, title] of Object.entries(FINAL_COMPONENT_AR)) {
    if (a.weights[k] !== b.weights[k]) out.push(`وزن «${title}» من ${a.weights[k]} إلى ${b.weights[k]}`);
  }
  const T = { pass: 'اجتاز', pass_notes: 'اجتاز بملاحظات', extend: 'يُمدَّد' };
  for (const [k, title] of Object.entries(T)) {
    if (a.thresholds[k] !== b.thresholds[k]) out.push(`حد «${title}» من ${a.thresholds[k]} إلى ${b.thresholds[k]}`);
  }
  const N = { late_penalty: 'خصم التأخير عن المَعلم', min_coverage: 'حد الأدلة للقرار', fail_min_coverage: 'أقل تغطية لاقتراح لم يجتز', large_adjust: 'فرق التعديل الذي يحتاج توقيعين',
    near_cut: 'هامش القرب من الحد', project_floor: 'أرضية المشروع', capstone_grace_days: 'مهلة إعادة الوثيقة بعد الدفعة بالأيام', min_events: 'أقل أحداث للمصدر', min_quiz_items: 'أقل أسئلة للاختبارات' };
  for (const [k, title] of Object.entries(N)) if (a[k] !== b[k]) out.push(`${title} من ${a[k]} إلى ${b[k]}`);
  const rest = { measure: 'طريقة حساب القياس النهائي', sources: 'أوزان مصادر التقييم المستمر', required_components: 'المكوّنات الإلزامية', zero_after_end: 'ما يُحسب صفرًا بعد انتهاء الدفعة' };
  for (const [k, title] of Object.entries(rest)) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) out.push(title);
  return out;
}

const MARK_DATE = ['stage_key', 'anchor', 'offset_days', 'fixed_date', 'complete', 'weight'];
const MARK_FIELDS = ['title_ar', 'description_ar', ...MARK_DATE];
const when = (m) => {
  if (m.anchor === 'date') return String(m.fixed_date || '').slice(0, 10) || 'بلا تاريخ';
  const n = Number(m.offset_days) || 0;
  return `${MILESTONE_ANCHOR_AR[m.anchor] || MILESTONE_ANCHOR_AR.stage_end}${n ? ` ${n > 0 ? 'وبعدها' : 'وقبلها'} ${countAr(Math.abs(n), 'يوم واحد', 'يومان', 'أيام', 'يومًا')}` : ''}`;
};
/** ما تغيّر في المعلم بقيمتيه: موعده ووزنه، فيراجع المدير الأثر لا الاسم وحده @param {any} a @param {any} b */
const markChange = (a, b) => [
  ['anchor', 'offset_days', 'fixed_date'].some((f) => val(a, f) !== val(b, f)) && `موعده من «${when(a)}» إلى «${when(b)}»`,
  val(a, 'weight') !== val(b, 'weight') && `وزنه من ${a.weight ?? 'التلقائي'} إلى ${b.weight ?? 'التلقائي'}`,
  val(a, 'stage_key') !== val(b, 'stage_key') && 'مرحلته',
].filter(Boolean).join('، ');
const val = (x, f) => JSON.stringify(x?.[f] ?? (f === 'offset_days' ? 0 : null));
/** فرق المعالم بين لقطتين. لا يُقارن إلا حين تحملها اللقطتان. moves: يغيّر موعدًا أو وزنًا أو وجودًا، لا اسمًا ولا وصفًا
 * @param {any} from @param {any} to */
export function milestonesDiff(from, to) {
  if (!Array.isArray(from?.milestones) || !Array.isArray(to?.milestones)) return null;
  const a = new Map(milestonesSnapshot(from.milestones).map((m) => [m.id, m])), b = new Map(milestonesSnapshot(to.milestones).map((m) => [m.id, m]));
  const name = (m) => ({ key: m.id, title: m.title_ar });
  const both = [...b.values()].filter((m) => a.has(m.id));
  const differ = (fields) => both.filter((m) => fields.some((f) => val(a.get(m.id), f) !== val(m, f)));
  const added = [...b.values()].filter((m) => !a.has(m.id)), removed = [...a.values()].filter((m) => !b.has(m.id));
  return { added: added.map(name), removed: removed.map(name), changed: differ(MARK_FIELDS).map((m) => { const what = markChange(a.get(m.id), m); return { key: m.id, title: what ? `${m.title_ar} (${what})` : m.title_ar }; }), moves: !!(added.length || removed.length || differ(MARK_DATE).length) };
}

/** الفرق الكامل بين لقطتين: المراحل والبنود (programDiff) والمعالم وقواعد التقييم. الحقلان يغيبان إن لم تحملهما اللقطتان
 * @param {any} from @param {any} to @returns {any} */
export function versionDiff(from, to) {
  const milestones = milestonesDiff(from, to);
  const rules = obj(from?.final_eval) && obj(to?.final_eval) ? rulesDiff(from.final_eval, to.final_eval) : null;
  return { ...programDiff(from, to), ...(milestones ? { milestones } : {}), ...(rules ? { rules } : {}) };
}

const any3 = (d) => ['added', 'removed', 'changed'].some((k) => d?.[k]?.length);
/** هل في الفرق شيء؟ المراحل والبنود والمعالم وقواعد التقييم @param {any} d */
export const diffTouched = (d) => !!d && (any3(d) || any3(d.stages) || any3(d.milestones) || !!d.rules?.length);
