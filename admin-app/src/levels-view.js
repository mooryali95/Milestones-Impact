// المستويات والتسكين: من المعيار ونتيجة التجربة إلى ما يُعرض (منطق بلا واجهة، تصميم اعتمده المالك 2026-12-27)
// المستوى والمؤشر وسبب المنع من evaluate المشتركة وحدها؛ وما هنا يصوغها ويضعها على المقياس.
import { LVL } from './leaders.js';
import { MODEL_DEFAULT, evaluate } from './methodology.js';
import { isNum } from './impact-view.js';

const PCT = [0, 100, 'اكتب رقمًا من 0 إلى 100'];
// name اسم الحقل لقارئ الشاشة ولا يتكرر، وlabel ما يُرى تحت عنوان مجموعته. والمدى مدى قيود الجدول
export const MODEL_GROUPS = [
  { key: 'weights', title: 'وزن كل جانب', fields: [
    { k: 'w_skill', label: 'المواقف', name: 'وزن المواقف', hint: 'الأصدق تنبؤًا بالأداء', range: PCT },
    { k: 'w_knowledge', label: 'المعرفة', name: 'وزن المعرفة', hint: 'الفهم والمفاهيم', range: PCT },
    { k: 'w_behavior', label: 'الممارسة', name: 'وزن الممارسة', hint: 'تقدير ذاتي', range: PCT }] },
  { key: 'limits', title: 'المؤشر المطلوب', fields: [
    { k: 'min_intermediate', label: 'للمتوسط', name: 'المؤشر للمتوسط من 100', range: PCT },
    { k: 'min_advanced', label: 'للاحترافي', name: 'المؤشر للاحترافي من 100', range: PCT },
    { k: 'borderline', label: 'هامش الحالة الحدّية', name: 'هامش الحالة الحدّية', hint: 'نقاط تحت الحد', range: [0, 30, 'اكتب رقمًا من 0 إلى 30'] }] },
  { key: 'floors', title: 'أقل ما يُقبل في المعرفة والمواقف', fields: [
    { k: 'floor_intermediate', label: 'للمتوسط', name: 'الحد الأدنى للمتوسط', range: PCT },
    { k: 'floor_advanced', label: 'للاحترافي', name: 'الحد الأدنى للاحترافي', range: PCT }] },
];
const FIELDS = MODEL_GROUPS.flatMap((g) => g.fields);
const WEIGHTS = MODEL_GROUPS[0].fields;
const within = (v, [lo, hi]) => isNum(v) && Number(v) >= lo && Number(v) <= hi;
export const ORDER_ERR = 'حد الاحترافي يجب أن يكون أعلى من حد المتوسط';

/** المعيار المحفوظ. القائمة الفارغة تعني أن الافتراضي هو الساري كما في الخادم، وغيابها أن المعيار لم يصل (null) */
export const savedModel = (catalog) => (Array.isArray(catalog?.placement_model) ? { ...MODEL_DEFAULT, ...catalog.placement_model[0] } : null);
export const isDirty = (m, kept) => Object.keys(MODEL_DEFAULT).some((k) => String(m[k]) !== String(kept[k]));

/** أخطاء المعيار المكتوب بمفتاح الحقل: الفارغ والخارج عن مداه، وترتيب الحدين، وأوزان كلها صفر */
export function modelErrors(m) {
  const bad = Object.fromEntries(FIELDS.filter((f) => !within(m[f.k], f.range)).map((f) => [f.k, f.range[2]]));
  if (!bad.min_advanced && !bad.min_intermediate && Number(m.min_advanced) <= Number(m.min_intermediate)) bad.min_advanced = ORDER_ERR;
  if (WEIGHTS.every((f) => !bad[f.k] && Number(m[f.k]) === 0)) bad.w_skill = 'اكتب وزنًا لجانب واحد على الأقل';
  return bad;
}
export const firstBad = (errors) => FIELDS.find((f) => errors[f.k])?.k;
/** ما يزول من الأخطاء مع تعديل حقل: خطؤه، وخطأ الترتيب مع أي من الحدين، وخطأ الأوزان مع أي وزن */
export function clearErrors(errors, k) {
  const near = [['min_advanced', 'min_intermediate'], WEIGHTS.map((f) => f.k)].find((g) => g.includes(k)) || [k];
  return Object.fromEntries(Object.entries(errors).filter(([x]) => !near.includes(x)));
}

/** جملة الصدر من المحفوظ وحده */
export const ruleSay = (m) => ({
  line: `المتوسط من ${m.min_intermediate}، والاحترافي من ${m.min_advanced}`,
  sub: Number(m.floor_intermediate) > 0 || Number(m.floor_advanced) > 0 ? 'من 100، وبحد أدنى للمعرفة والمواقف' : 'من 100',
});

/** حدّا المقياس كما كُتبا، وما لا يُقبل منهما لا يحرك الرسم: يبقى المحفوظ */
export function limitsOf(m, kept) {
  const bad = modelErrors(m), src = bad.min_intermediate || bad.min_advanced ? kept : m;
  return { mid: Number(src.min_intermediate), top: Number(src.min_advanced) };
}

/** نصيب كل وزن من مجموعه، أيًا كان المجموع. sum = 0: لا نصيب، وwhole: كلها مكتوبة فيصدق المجموع */
export function weightShares(m) {
  const ws = WEIGHTS.map((f) => ({ k: f.k, label: f.label, w: within(m[f.k], f.range) ? Number(m[f.k]) : 0 }));
  const sum = Math.round(ws.reduce((a, x) => a + x.w, 0) * 100) / 100;
  return { sum, whole: WEIGHTS.every((f) => within(m[f.k], f.range)), list: ws.map((x) => ({ ...x, pct: sum ? Math.round((x.w / sum) * 1000) / 10 : 0 })) };
}

export const TRIAL = [['knowledge', 'المعرفة'], ['skill', 'المواقف'], ['behavior', 'الممارسة']];
// مثال من نتيجة حقيقية: مواقفه تحت الحد الأدنى فيظهر أثره
export const TRIAL_START = { knowledge: 75, skill: 25, behavior: 69 };
const NEXT = { beginner: ['intermediate', 'min_intermediate'], intermediate: ['advanced', 'min_advanced'] };

/**
 * نتيجة التجربة بالمعيار المكتوب الآن. حين يبلغ المؤشر حدًا ويمنعه الحد الأدنى يُقال السبب بنص الحساب المشترك،
 * فلا يناقض موضع العلامة المستوى المكتوب.
 * @returns {{ error: string } | { composite: number, level: string, label: string, why: string, flags: string[] }}
 */
export function trial(p, m) {
  if (Object.keys(modelErrors(m)).length) return { error: 'صحّح أرقام المعيار أولًا' };
  const typed = TRIAL.filter(([k]) => p[k] != null && p[k] !== '');
  if (!typed.length || typed.some(([k]) => !within(p[k], PCT))) return { error: 'أدخل نسبًا صحيحة من 0 إلى 100' };
  const out = evaluate(p, m);
  if (!out) return { error: 'ما أُدخل وزنه صفر في المعيار' };
  const [next, min] = NEXT[out.level] || [];
  // أضعف اختبار مما له وزن: ما وزنه صفر لا يدخل الحساب ولا يمنع مستوى
  const [weak, weakName] = typed.filter(([k]) => k !== 'behavior' && Number(m[`w_${k}`]) > 0).reduce((a, t) => (!a.length || Number(p[t[0]]) < Number(p[a[0]]) ? t : a), []);
  const gap = next ? Math.round((Number(m[min]) - out.composite) * 10) / 10 : 0;
  // العلامة عند الاحترافي والمستوى تأسيسي: السبب المشترك يذكر المتوسط وحده، فيُسمى ما بلغته العلامة
  const past = weak && out.level === 'beginner' && out.composite >= Number(m.min_advanced);
  const say = past ? `المؤشر ${out.composite} بلغ حد ال${LVL.advanced}، لكن ${weakName} ${Number(p[weak])}٪ دون الحد الأدنى لل${LVL.intermediate} ${m.floor_intermediate}٪`
    : !weak || (next && gap <= 0) ? out.reason
      : `${next ? `يبعد ${gap} عن حد ال${LVL[next]}` : `بلغ حد ال${LVL[out.level]}`}، وأضعف اختبار ${Number(p[weak])}٪`;
  return { composite: out.composite, level: out.level, label: LVL[out.level], why: `${say}${out.borderline ? '، وهي حالة حدّية تُحسم بحكمك' : ''}`, flags: (out.flags || []).map((f) => f.reason_ar) };
}
export const sameTrial = (a, b) => JSON.stringify(a) === JSON.stringify(b);
