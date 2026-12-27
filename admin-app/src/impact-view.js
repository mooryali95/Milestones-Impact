// ════════════════════════════════════════════════════════════════
// قياس الأثر: من رد الخادم إلى ما يُرسم ويُقال (تصميم اعتمده المالك 2026-12-27)
// ════════════════════════════════════════════════════════════════
// لا حكم يُحسب هنا: الأحكام وأعدادها كما ردها admin.impact. ما هنا ترتيب، ومطابقة أعداد، وصياغة.
// والعدد المشتق الذي لا يطابق ما رده الخادم لا يُعرض.
import { countAr } from '../../supabase/functions/leaders-api/labels.js';

export const VERDICT_KEYS = ['confirmed', 'emerging', 'none', 'decline'];
export const isNum = (x) => x != null && x !== '' && Number.isFinite(Number(x));

/** أعداد الأحكام ومجموعها، وهل تكتمل بعدد من قيسوا (n)، فلا يُقال «من n» على أعداد ناقصة */
export function verdictCounts(verdicts, n) {
  const by = Object.fromEntries(VERDICT_KEYS.map((k) => [k, Number(verdicts?.[k]) || 0]));
  const sum = Object.values(verdicts || {}).reduce((a, x) => a + (Number(x) || 0), 0);
  return { by, sum, n: Number(n) || 0, whole: sum > 0 && sum === (Number(n) || 0) };
}

// الواحد والاثنان كلمة لا رقم، في العدد وفي المجموع
const some = (n) => ({ 1: 'واحد', 2: 'اثنان' }[n] || n), outOf = (n) => (n === 2 ? 'اثنين' : n);
const among = (n) => countAr(n, 'مشارك واحد', 'مشاركَين', 'مشاركين', 'مشاركًا');
/** الحكم في جملة. label: اسم حكم المشارك الوحيد. short: سطر الإطار */
export function verdictSay({ by, n, sum, whole }, label, short = false) {
  const c = by.confirmed, d = by.decline;
  if (!sum) return 'لا حكم بعد';
  if (!whole) return c ? `تغيّر مؤكد عند ${among(c)}` : 'لا تغيّر مؤكد بعد';
  if (n === 1) return c ? 'تغيّر المشارك الوحيد مؤكد' : `المشارك الوحيد: ${label}`;
  if (n === 2 && c === 2) return 'تغيّر المشاركَين مؤكد';
  if (!c) return !d ? `لا تغيّر مؤكد بين ${among(n)}` : `لا تغيّر مؤكد، و${n === 2 && d === 2 ? 'كلاهما تراجع' : `${some(d)} من ${outOf(n)} ${d === 1 ? 'تراجع' : d === 2 ? 'تراجعا' : 'تراجعوا'}`}`;
  const main = `${some(c)} من ${outOf(n)} ${c === 1 ? 'تغيّره' : c === 2 ? 'تغيّرهما' : 'تغيّرهم'} مؤكد`;
  return short && d ? `${main}، و${countAr(d, 'واحد تراجع', 'اثنان تراجعا', 'تراجعوا', 'تراجعوا')}` : main;
}

// أكثر من هذا العدد من الأعمدة لا يُقرأ على الهاتف، فيمثل العمود عدة مشاركين
export const MAX_BARS = 40;
// أقل مدى للرسم بالنقاط، ودونه يقصر الرسم كله (tall): فرق 3 نقاط عند مشارك وحيد لا يُرسم كأنه 38
export const MIN_SPAN = 20;
const STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000];
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

/**
 * أعمدة الأحكام: مجموعة لكل حكم، وعمود لكل مشارك طوله مقدار تغيّره (أو لكل عدة مشاركين متوسط تغيّرهم).
 * null حين لا تطابق قائمة المشاركين أعداد الخادم، فتُعرض أعداده بلا أعمدة.
 */
export function verdictBars(overall, participants) {
  const t = verdictCounts(overall?.verdicts, overall?.n);
  if (!t.whole) return null;
  const rows = (participants || []).filter((p) => p.overall).map((p) => ({ name: p.full_name || '', v: Number(p.overall.change), ok: isNum(p.overall.change), k: p.overall.verdict?.key }));
  if (rows.some((x) => !x.ok) || VERDICT_KEYS.some((k) => rows.filter((x) => x.k === k).length !== t.by[k]) || rows.length !== t.n) return null;
  const per = STEPS.find((s) => rows.length / s <= MAX_BARS) || Math.ceil(rows.length / MAX_BARS);
  const groups = VERDICT_KEYS.filter((k) => t.by[k]).map((k) => {
    const list = rows.filter((x) => x.k === k).sort((a, b) => b.v - a.v);
    // الزيادة والنقص لا يجتمعان في عمود واحد، فيلغي أحدهما الآخر
    const bars = [list.filter((x) => x.v >= 0), list.filter((x) => x.v < 0)].flatMap((side) => {
      const out = [];
      for (let i = 0; i < side.length; i += per) { const part = side.slice(i, i + per); out.push({ v: Math.round(mean(part.map((x) => x.v)) * 10) / 10, n: part.length, name: part.length === 1 ? part[0].name : '' }); }
      return out;
    });
    return { key: k, n: t.by[k], bars };
  });
  const all = groups.flatMap((g) => g.bars.map((b) => b.v));
  const up = Math.max(0, ...all), down = Math.max(0, ...all.map((v) => -v));
  return { groups, per, up, down, span: up + down || 1, tall: Math.min(1, (up + down) / MIN_SPAN) };
}

/** ما يمثله العمود، بجملة واحدة */
export function barsSay({ groups, per, down }) {
  const n = groups.reduce((a, g) => a + g.n, 0);
  const main = per > 1 ? `كل عمود ${countAr(per, 'مشارك واحد', 'مشاركان أو أقل', 'مشاركين أو أقل', 'مشاركًا أو أقل')}، وطوله متوسط ${per === 2 ? 'تغيّرهما' : 'تغيّرهم'}` : n === 1 ? 'طول العمود مقدار التغيّر' : 'كل عمود مشارك، وطوله مقدار تغيّره';
  // مجموعة التراجع يقولها اسمها، والنازل في غيرها يحتاج قوله
  const odd = down > 0 && groups.some((g) => g.key !== 'decline' && g.bars.some((b) => b.v < 0));
  // الحكم بمصادره لا بالمؤشر الكلي: تراجع الاختبار أو تقدير المدير وحده يكفي له، فيصعد عمود في مجموعة التراجع
  const risen = groups.some((g) => g.key === 'decline' && g.bars.some((b) => b.v > 0));
  return `${main}${odd ? '، والنازل تحت الخط نقص' : ''}${risen ? '. والصاعد عند من تراجع: زاد مجموعه وتراجع في الاختبار أو تقدير المدير' : ''}`;
}

/** الأطر التي فيها مقارنة، الأكثر تغيرًا أولًا، وما لا مقارنة فيه وحده */
export function frames(cohort, dims) {
  const all = dims.map((d) => ({ d, c: cohort?.[d] || {} }));
  const some = all.filter((x) => isNum(x.c.diff));
  return { rows: some.sort((a, b) => Number(b.c.diff) - Number(a.c.diff)), none: all.filter((x) => !isNum(x.c.diff)).map((x) => x.d) };
}

/** «تغير كبير، و14 مشاركًا ارتقوا مستوى»: الوصف من الخادم، والنقص تراجع لا تغير */
export function frameSay(c) {
  const size = c.effect ? `${Number(c.diff) < 0 ? 'تراجع' : 'تغير'} ${c.effect}` : '';
  const up = isNum(c.level_up) ? (Number(c.level_up) ? countAr(Number(c.level_up), 'مشارك واحد ارتقى مستوى', 'مشاركان ارتقيا مستوى', 'مشاركين ارتقوا مستوى', 'مشاركًا ارتقوا مستوى') : 'لم يرتقِ أحد مستوى') : '';
  return [size, up].filter(Boolean).join('، و');
}

/** أدنى قيمة وأعلاها بين المعروضين: شريط المشارك يبدأ من الأدنى وينتهي عند الأعلى، لا من 0 إلى 100 */
export function changeScale(rows) {
  const xs = rows.flatMap((p) => [p.overall?.composite_pre, p.overall?.composite_post]).filter(isNum).map(Number);
  const lo = Math.min(...xs), span = Math.max(MIN_SPAN, Math.max(...xs) - lo);
  return (v) => (xs.length ? (Number(v) - lo) / span : 0);
}

/** تنبيه قلة العدد: شرطه من الخادم (caution)، والصياغة أقصر حين نعرف العدد وحدّه، وإلا فنصه كما هو */
export function cautionSay(r) {
  if (!r?.caution) return null;
  const n = Number(r.counts?.paired), min = r.config?.min_n;
  if (!isNum(min) || !(n < Number(min)) || !n) return r.caution;
  if (n === 1) return `العدد أقل من ${min}، فالنتيجة تصف هذا المشارك وحده ولا تُعمَّم.`;
  return `${n} أقل من ${min}، فالنتيجة تصف ${n === 2 ? 'هذين المشاركَين وحدهما' : 'هؤلاء وحدهم'} ولا تُعمَّم.`;
}
