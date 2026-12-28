// ════════════════════════════════════════════════════════════════
// مختبر القائد: ما يُقال عن المنح والأدوات والبطاقات، من رد admin.lab وadmin.lab-cards وحدهما
// ════════════════════════════════════════════════════════════════
import { DIM, LVL } from './leaders.js';
import { dayOnly, riyadhDay } from './dates.js';
import { KINDS } from '../../supabase/functions/leaders-api/lab.js';
import { countAr, pointsAr } from '../../supabase/functions/leaders-api/labels.js';

const list = (v) => (Array.isArray(v) ? v : []);
const minutesAr = (n) => countAr(n, 'دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة');
// العدد ومعدوده لا يفترقان بين سطرين
const nb = (t) => t.replace(/ /g, '\u00a0');
const orgsTo = (n) => (n > 2 ? `لـ${nb(countAr(n, '', '', 'جهات', 'جهة'))}` : n === 2 ? 'لجهتين' : 'لجهة واحدة');
const peopleTo = (n) => (n > 2 ? `لـ${nb(countAr(n, '', '', 'مشاركين', 'مشاركًا'))}` : n === 2 ? 'لمشاركَين' : 'لمشارك واحد');
const to = ({ orgs, people }) => [orgs && orgsTo(orgs), people && peopleTo(people)].filter(Boolean).join(' و');

/** من تصلهم المنح القائمة: من فُتح لهم المختبر كله، ومن فُتحت لهم أدوات بعينها وحدها. الأداة الموقوفة لا تفتح شيئًا */
export function openTo(data) {
  const off = new Set(list(data.items).filter((x) => !x.active).map((x) => x.id));
  const live = list(data.grants).filter((g) => g.live && !off.has(g.item_id));
  const who = (g) => (g.organization_id ? `o:${g.organization_id}` : `p:${g.participant_id}`);
  const whole = new Set(live.filter((g) => !g.item_id).map(who));
  const part = live.filter((g) => g.item_id && !whole.has(who(g)));
  const some = new Set(part.map(who));
  const count = (set) => ({ orgs: [...set].filter((k) => k[0] === 'o').length, people: [...set].filter((k) => k[0] === 'p').length });
  return { whole: count(whole), some: count(some), tools: new Set(part.map((g) => g.item_id)).size };
}

function activeSay(items) {
  const on = items.filter((x) => x.active).length, all = items.length;
  if (!all) return 'لا أدوات فيه بعد';
  if (!on) return 'كل أدواته موقوفة، فلا يظهر منها شيء';
  if (on === all) return all === 1 ? 'أداته الوحيدة مفعّلة' : all === 2 ? 'أداتاه مفعّلتان' : `كل أدواته مفعّلة، وعددها ${all}`;
  return `${countAr(on, 'أداة واحدة', 'أداتان', 'أدوات', 'أداة')} من ${all} ${on === 2 ? 'مفعّلتان' : 'مفعّلة'}`;
}

/** جملة الصدر. المنح ليست الطريق الوحيد إلى الأدوات (المستوى، ومتطلب الرحلة)، فلا تُنفى رؤيتها عمن لا منح له */
export function labSay(data) {
  const items = Array.isArray(data.items) ? data.items : null;
  const state = items ? activeSay(items) : '';
  if (!Array.isArray(data.grants)) return { say: 'لم تصل قائمة من فُتح لهم المختبر', sub: state };
  const { whole, some, tools } = openTo(data);
  const wholeTo = to(whole), someTo = to(some);
  const what = tools === 1 ? 'أداة واحدة' : 'أدوات بعينها';
  if (wholeTo) return { say: `المختبر كله مفتوح ${wholeTo}`, sub: [someTo && `و${what} ${someTo}`, state].filter(Boolean).join('. ') };
  if (someTo) return { say: `${what} من المختبر مفتوحة ${someTo}`, sub: state };
  const reach = items?.some((x) => x.active) ? 'وقد تصل أدواته بحسب المستوى أو بمتطلب في الرحلة' : '';
  return { say: 'المختبر غير مفتوح الآن لجهة ولا لمشارك', sub: [state, reach].filter(Boolean).join('، ') };
}

/** المنح لجهات ومشاركين، والقائم قبل المنتهي */
export function grantRows(data) {
  const orgs = Object.fromEntries(list(data.orgs).map((o) => [o.id, o.short_name || o.name]));
  const items = Object.fromEntries(list(data.items).map((it) => [it.id, it]));
  const rows = list(data.grants).map((g) => {
    const it = items[g.item_id], until = g.expires_at ? nb(dayOnly(riyadhDay(g.expires_at))) : '';
    return {
      g, id: g.id, live: !!g.live, org: !!g.organization_id,
      who: g.organization_id ? orgs[g.organization_id] || 'جهة محذوفة' : g.participants?.full_name || 'مشارك بلا اسم',
      // اسمه في سؤال الإغلاق كما كان: الجهة أو المشارك حين لا اسم
      asked: g.organization_id ? orgs[g.organization_id] || 'الجهة' : g.participants?.full_name || 'المشارك',
      what: !g.item_id ? 'المختبر كله' : it ? it.title_ar : 'أداة محذوفة',
      line: [!g.item_id ? 'المختبر كله' : it ? it.title_ar : 'أداة محذوفة', g.live && it && !it.active && 'موقوفة الآن',
        !until ? 'بلا نهاية' : g.live ? `حتى ${until}` : `انتهى ${until}`].filter(Boolean).join('، '),
    };
  });
  const sorted = (org) => rows.filter((r) => r.org === org).sort((a, b) => Number(b.live) - Number(a.live));
  return { orgs: sorted(true), people: sorted(false) };
}

/** سطرا وصف الأداة، بما وصل منها وحده */
export const toolLines = (it) => [
  [KINDS[it.kind], DIM[it.dimension]].filter(Boolean).join('، '),
  [LVL[it.min_level] && `من المستوى ال${LVL[it.min_level]}`, it.minutes > 0 && minutesAr(it.minutes), it.points > 0 && pointsAr(it.points)].filter(Boolean).join('، '),
].filter(Boolean);
/** وصفها في صدر صفحتها */
export const toolSub = (it) => [[KINDS[it.kind], DIM[it.dimension]].filter(Boolean).join(' في '), it.minutes > 0 && minutesAr(it.minutes)].filter(Boolean).join('، ');

export const cueSay = (n) => `تُعرف إجابة ${countAr(n, 'خطوة واحدة', 'خطوتين', 'خطوات', 'خطوة')} من طولها`;
export const triesAr = (n) => countAr(n, 'محاولة واحدة', 'محاولتان', 'محاولات', 'محاولة');

/** شريط من أتقنها: طوله من أكثر أداة تجربة، وما أتقن منه. بلا محاولات لا شريط ولا نسبة */
export function masteryBar(it, items) {
  const s = it.stats;
  if (!s || !(s.people > 0)) return null;
  const top = Math.max(...items.map((x) => Number(x.stats?.people) || 0));
  return { width: Math.round((100 * s.people) / top), done: Math.round((100 * (Number(s.mastered) || 0)) / s.people) };
}

/** صدر اللوحة: كم بطاقة صوابها دون النصف */
export function cardsSay(cards) {
  const known = cards.filter((c) => c.right_pct != null), low = known.filter((c) => c.right_pct < 50).length;
  if (!known.length) return 'لم تُوضع بطاقة في مكان بعد';
  if (!low) return 'كل بطاقة وُضعت صوابها النصف فأكثر';
  return low === 1 ? 'بطاقة واحدة صوابها أقل من النصف' : low === 2 ? 'بطاقتان صوابهما أقل من النصف' : `${countAr(low, '', '', 'بطاقات', 'بطاقة')} صوابها أقل من النصف`;
}
/** البطاقات والأضعف أولًا، وما لم تُوضع آخرها */
export const byWeakest = (cards) => [...cards].sort((x, y) => (x.right_pct ?? 101) - (y.right_pct ?? 101));
export const answersGenAr = (n) => nb(countAr(n, 'إجابة واحدة', 'إجابتين', 'إجابات', 'إجابة'));
