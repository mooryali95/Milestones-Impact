// مواضع التعثر: قواعد العرض وحدها (المجرى، والجمل، وتجميع السجل بالأيام)، بلا رسم. الأعداد كلها من الخادم (insight.js وmetrics.js)
import { countAr } from '../../supabase/functions/leaders-api/labels.js';
import { ACTOR_AR, CHANGE_AREAS, PIPELINE, PIPELINE_AR, STUCK_STAGES, WAITING_STAGES } from '../../supabase/functions/leaders-api/insight.js';
import { date, dayMonth, timeOnly } from './dates.js';

// أسماء المحطات المختصرة (اعتماد المالك 2026-12-26): تختلف عن الخادم فيما ينتظر الإدارة وحده، والاسم الكامل في التلميح والتصدير
export const STOP_AR = { ...PIPELINE_AR, approval: 'ينتظر اعتماد المسار', placed: 'ينتظر بدء دفعته' };
export const toneOf = (stage) => (STUCK_STAGES.includes(stage) ? 'stuck' : WAITING_STAGES.includes(stage) ? 'wait' : { enrolled: 'in', completed: 'done', out: 'out' }[stage]);

// ── المجرى ──
/**
 * هل يُرسم المجرى؟ يبدأ من مجموع محطاته نفسه، فلا يخالف أصلُه فروعه. والمحطات تعدّ قائمة المشاركين (وفيها حسابات الاختبار
 * والمدموجة)، والمسجلون بلا هؤلاء، فقد يزيد المجموع عليهم ويُقال الفرق (flowGap). أما أن ينقص عنهم فخطأ لا يُرسم.
 */
export function flowCheck(stages, registered) {
  const ns = PIPELINE.map((k) => stages?.[k]);
  if (!ns.every((n) => Number.isInteger(n) && n >= 0)) return { ok: false, sum: null };
  const sum = ns.reduce((a, b) => a + b, 0);
  return { ok: sum > 0 && Number.isInteger(registered) && sum >= registered, sum };
}
/** سطر الفرق بين المحطات والمسجلين، أو فارغ إن لم يكن فرق يُقال */
export function flowGap(sum, registered) {
  if (sum == null || registered == null || sum === registered) return '';
  if (sum < registered) return `في المحطات ${sum}، والمسجلون ${registered}، فلا يُرسم المجرى`;
  const n = sum - registered;
  const rest = n === 1 ? 'والباقي حساب واحد للاختبار أو مدموج' : n === 2 ? 'والباقي حسابان للاختبار أو مدموجان' : 'والباقي حسابات للاختبار أو مدموجة';
  return registered ? `منهم ${registered} ${registeredAr(registered)}، ${rest}` : 'كلها حسابات للاختبار أو مدموجة';
}

/** سماكة كل فرع بنسبته: band سماكة المجرى كله، وcap أعرض فرع، وmin أدق فرع يُرى. والصفر بلا فرع */
export function flowWidths(ns, { band, cap, min = 2, per = 12, least = 24 }) {
  const total = ns.reduce((a, b) => a + b, 0), max = Math.max(...ns, 0);
  if (!total) return ns.map(() => 0);
  const all = Math.min(band, Math.max(least, total * per), (cap * total) / max);
  return ns.map((n) => (n ? Math.max(min, (n * all) / total) : 0));
}
const f1 = (n) => String(Math.round(n * 10) / 10);

// مقاسات رسم الحاسوب: نسب أعمدة الجدول نفسها (insight.css)، فيقف كل فرع فوق عموده مهما اتسعت الشاشة
export const WIDE = { w: 1084, h: 146, first: 238, col: 80, r: 14, over: 50 };
/** المجرى الأفقي: يبدأ من اليمين، وتنزل أول محطة أولًا من أسفله. label: موضع عدد المسجلين (فوق فرع «بدأت دفعته» إن اتسع له، وإلا بجوار المجرى) */
export function wideFlow(stages) {
  const w = flowWidths(PIPELINE.map((k) => stages[k]), { band: 90, cap: 76 });
  const all = w.reduce((a, b) => a + b, 0), on = PIPELINE.indexOf('enrolled');
  const above = (i) => w.slice(i + 1).reduce((a, b) => a + b, 0);
  const inside = w[on] >= WIDE.over;
  const paths = PIPELINE.map((k, i) => {
    if (!w[i]) return null;
    const x = WIDE.w - WIDE.first - i * WIDE.col, top = above(i), low = top + w[i], R = WIDE.r + w[i], left = x - w[i], turn = low + WIDE.r;
    return { key: k, d: `M${WIDE.w} ${f1(top)}H${x + WIDE.r}A${f1(R)} ${f1(R)} 0 0 0 ${f1(left)} ${f1(turn)}V${WIDE.h}H${x}V${f1(turn)}A${WIDE.r} ${WIDE.r} 0 0 1 ${x + WIDE.r} ${f1(low)}H${WIDE.w}Z` };
  }).filter(Boolean);
  return { paths, label: { inside, y: f1(inside ? above(on) + w[on] / 2 : all / 2) } };
}
export const TALL = { w: 100, row: 44, top: 12, r: 8 };
/** المجرى النازل على الهاتف: سطر لكل محطة فيها أحد، وأول محطة تخرج أولًا */
export function tallFlow(stages) {
  const keys = PIPELINE.filter((k) => stages[k] > 0);
  const w = flowWidths(keys.map((k) => stages[k]), { band: 76, cap: 40 });
  let left = TALL.w - w.reduce((a, b) => a + b, 0);
  const paths = keys.map((k, i) => {
    const mid = TALL.top + TALL.row * (i + 0.5), up = mid - w[i] / 2, low = mid + w[i] / 2, x = left, R = TALL.r + w[i];
    left += w[i];
    return { key: k, d: `M${f1(x)} 0V${f1(up - TALL.r)}A${TALL.r} ${TALL.r} 0 0 1 ${f1(x - TALL.r)} ${f1(up)}H0V${f1(low)}H${f1(x - TALL.r)}A${f1(R)} ${f1(R)} 0 0 0 ${f1(x + w[i])} ${f1(up - TALL.r)}V0Z` };
  });
  return { paths, h: TALL.top + TALL.row * keys.length };
}

// ── جملة المشهد ──
const waitAr = (n) => (n === 1 ? 'واحد ينتظر قرارك' : n === 2 ? 'اثنان ينتظران قرارك' : `${n} ينتظرون قرارك`);
const stuckAr = (n) => (n === 1 ? 'واحد لم يُنهِ القياس' : n === 2 ? 'اثنان لم يُنهيا القياس' : `${n} لم يُنهوا القياس`);
/** من ينتظر الإدارة (يُكتب بالذهبي) ثم من لم يُنهِ القياس. waiting المجهول لا يُقال */
export function pipelineSay({ total, waiting, stuck }) {
  if (!total) return { rest: 'لا مشاركين بعد' };
  if (waiting > 0) return { gold: waitAr(waiting), rest: stuck > 0 ? `، و${stuckAr(stuck)}` : '' };
  if (stuck > 0) return { rest: stuckAr(stuck) };
  return { rest: waiting == null ? 'لا أحد عند القياس الآن' : 'لا أحد عند القياس الآن' };
}
const THE = ['الثلاثة', 'الأربعة', 'الخمسة', 'الستة', 'السبعة', 'الثمانية', 'التسعة', 'العشرة'];
const theAr = (n) => THE[n - 3] || `الـ${n}`;
export const reviewAr = (n) => (n === 1 ? 'راجع المسار المنتظر' : n === 2 ? 'راجع المسارين المنتظرين' : `راجع المسارات المنتظرة ${theAr(n)}`);
export const showStuckAr = (n) => (n === 1 ? 'اعرض المشارك' : n === 2 ? 'اعرض الاثنين' : `اعرض ${theAr(n)}`);
/** اسم المعدود تحت رقمه الكبير: «53 مسجلًا» */
export const registeredAr = (n) => (n === 1 ? 'مسجل' : n === 2 ? 'مسجلان' : countAr(Number(n) || 0, '', '', 'مسجلين', 'مسجلًا').replace(/^\d+ /, ''));

// ── حِمل الخبراء ──
export function loadSay(experts) {
  const n = (s) => experts.filter((e) => e.state === s).length;
  const over = n('over'), free = n('free'), none = n('none');
  if (!experts.length) return 'لا خبراء نشطون';
  const freeAr = free === 1 ? 'واحد لديه متسع' : free === 2 ? 'اثنان لديهما متسع' : `${free} لديهم متسع`;
  // من لا تُعرف طاقته قد يكون فوقها، فلا يُنفى عن الجميع
  const head = over ? countAr(over, 'خبير واحد فوق طاقته', 'خبيران فوق طاقتهما', 'خبراء فوق طاقتهم', 'خبيرًا فوق طاقتهم')
    : none ? countAr(none, 'خبير واحد لم تُحدَّد طاقته', 'خبيران لم تُحدَّد طاقتهما', 'خبراء لم تُحدَّد طاقتهم', 'خبيرًا لم تُحدَّد طاقتهم') : 'لا أحد فوق طاقته';
  return free ? `${head}، و${freeAr}` : head;
}
export function demandAr(e) {
  const list = [e.requests && countAr(e.requests, 'طلب قائم', 'طلبان قائمان', 'طلبات قائمة', 'طلبًا قائمًا'), e.upcoming && countAr(e.upcoming, 'جلسة قادمة', 'جلستان قادمتان', 'جلسات قادمة', 'جلسة قادمة')].filter(Boolean);
  return list.join('، ') || 'لا طلبات ولا جلسات';
}
export const servesAr = (n) => (n ? `يخدم ${countAr(n, 'مشاركًا واحدًا', 'مشاركَين', 'مشاركين', 'مشاركًا')}` : 'لا يخدم أحدًا الآن');
// خط الطاقة عند 100%، وما زاد عليها يتجاوزه حتى 140%. ما بعدها يملأ الشريط، والنسبة مكتوبة بجواره
export const LOAD_MAX = 140;
export const loadWidth = (share) => `${f1((Math.min(LOAD_MAX, Math.max(0, share)) / LOAD_MAX) * 100)}%`;

// ── ماذا تغيّر ──
/** المجال والفاعل والحدث بالعربية وحدها: ما لم يُسمَّ بعد يُعرض بوصف عام لا برمزه */
export const areaAr = (c) => CHANGE_AREAS[c.area] || 'مجال آخر';
export const eventAr = (c) => (c.known ? c.text : CHANGE_AREAS[c.area] ? `إجراء في ${CHANGE_AREAS[c.area]}` : 'إجراء في السجل');
export const byAr = (c) => (c.by === c.actor_type && !ACTOR_AR[c.actor_type] ? '' : c.by || '');
// اليوم بتوقيت المشاهد كالوقت المكتوب بجوار كل حدث
const dayName = (at, now) => {
  const y = new Date(now); y.setDate(y.getDate() - 1);
  return date(at) === date(now) ? 'اليوم' : date(at) === date(y) ? 'أمس' : new Date(at).getFullYear() === new Date(now).getFullYear() ? dayMonth(at) : date(at);
};
/** السجل مجمّعًا بأيامه، والترتيب ترتيب الخادم */
export function byDay(rows, now = Date.now()) {
  const out = [];
  for (const c of rows) { const key = date(c.at); if (out.at(-1)?.key !== key) out.push({ key, name: dayName(c.at, now), rows: [] }); out.at(-1).rows.push(c); }
  return out;
}
/** جملة السجل: كم حدثًا اليوم مما وصل، وآخرها. more مع امتلاء ما وصل بأحداث اليوم: العدد أكثر مما وصل */
export function changesSay(rows, { more = false, filtered = false, now = Date.now() } = {}) {
  if (!rows.length) return { say: filtered ? 'لا تغييرات بهذه التصفية' : 'لا تغييرات في هذه المدة' };
  const n = rows.filter((c) => date(c.at) === date(now)).length, last = rows[0], day = dayName(last.at, now);
  const count = countAr(n, 'تغيير واحد', 'تغييران', 'تغييرات', 'تغييرًا');
  const say = n ? `${more && n === rows.length ? `أكثر من ${count}` : count} اليوم` : 'لا تغييرات اليوم';
  return { say: `${say}${filtered ? ' بهذه التصفية' : ''}`, sub: `${n === 1 ? '' : 'آخرها '}${day === 'اليوم' ? '' : `${day} `}${timeOnly(last.at)}، ${[last.who, eventAr(last)].filter(Boolean).join('، ')}` };
}
