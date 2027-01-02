// ════════════════════════════════════════════════════════════════
// مساعد الموقع: ما تقوله الشاشة من الحقائق (جملة الصدر وفعلها، ورسم الإنفاق، وأسماء ما يعود رمزًا)
// ════════════════════════════════════════════════════════════════
// يكمّل agent-admin.js وagent-data.js ولا يغيّر معنى دالة فيهما. وما لم يصل يبقى null فيُقال إنه لم يصل، لا صفرًا.
import { countAr } from '../../supabase/functions/leaders-api/labels.js';
import { EVAL_ESTIMATE_MICROS, KEY_ERROR_AR, pct, peakDay, ringLevel, seriesScale, usd } from './agent-admin.js';
import { normState, normUsage } from './agent-data.js';
import { dayOnly, riyadhDay } from './dates.js';
import { unitAr } from '../../supabase/functions/leaders-api/count-ar.js';

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const read = (x) => (x === null || x === undefined || x === '' || typeof x === 'boolean' || !Number.isFinite(Number(x)) ? null : Number(x));
export const dayOf = (iso) => (iso ? dayOnly(riyadhDay(iso)) : '');

// مبلغ للقراءة: رقمان، وما دون السنت بأربعة فلا يصير صفرًا
export const money = (micros) => {
  const v = read(micros);
  if (v == null) return null;
  const d = v / 1e6;
  return d.toFixed(d !== 0 && Math.abs(d) < 0.01 ? 4 : 2);
};
// النسبة بالرمز نفسه في الرقم الكبير والسطر
export const share = (x) => pct(x);
export const casesAr = (n) => countAr(n, 'حالة واحدة', 'حالتان', 'حالات', 'حالة');
export const messagesAr = (n) => (n ? countAr(n, 'رسالة واحدة', 'رسالتان', 'رسائل', 'رسالة') : 'بلا رسائل');

// ── ما وصل من الردين ──
export function siteState(raw) {
  const s = normState(raw);
  if (!s.success || !s.ready) return s;
  const lost = [['المفتاح', isObj(raw.key)], ['نتيجة التقييم', isObj(raw.gate)]].filter(([, ok]) => !ok).map(([k]) => k);
  const cents = read(raw.cap_cents);
  return { ...s, lost, keyKnown: isObj(raw.key), gateKnown: isObj(raw.gate), cap_micros: cents == null ? null : cents * 1e4 };
}
/** الرد الناجح بلا قائمته نقص لا قائمة فارغة */
export const withList = (norm, key, message) => (raw) => (raw?.success && !Array.isArray(raw[key]) ? { ...norm(null), message } : norm(raw));
export function siteUsage(raw) {
  const u = normUsage(raw);
  if (!u.success) return u;
  const t = isObj(raw.today) ? raw.today : {};
  return { ...u, spent: read(t.spent_micros), cap: read(t.cap_micros), days: spendDays(raw) };
}

const DAY = 864e5;
const isDay = (x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x || '')) && !Number.isNaN(Date.parse(x));
// ثلاثون خانة تنتهي باليوم. اليوم الذي لم يصل خانة فارغة (micros: null)، وما صُرف فيه صفر يبقى صفرًا
export function spendDays(raw) {
  const got = new Map((Array.isArray(raw?.series) ? raw.series : []).filter((d) => isObj(d) && isDay(d.day)).map((d) => [d.day, d]));
  if (!got.size) return [];
  const last = isDay(raw.today?.day) ? raw.today.day : [...got.keys()].sort().at(-1);
  return Array.from({ length: 30 }, (_, i) => {
    const day = new Date(Date.parse(last) - (29 - i) * DAY).toISOString().slice(0, 10);
    return { day, micros: read(got.get(day)?.micros), eval_micros: read(got.get(day)?.eval_micros) };
  });
}

/** الأعمدة بنسبة من أعلى قيمة، والسقف بموضعه منها. eval: جزء التقييم من العمود نفسه */
export function spendChart(days, cap) {
  const known = days.filter((d) => d.micros != null);
  if (!known.length) return null;
  const max = seriesScale(known, cap), peak = peakDay(known);
  const at = (v) => Math.round((v / max) * 1000) / 10;
  return {
    capAt: cap ? at(cap) : null, peak, missing: days.length - known.length, hasEval: known.some((d) => d.eval_micros > 0),
    total: known.reduce((n, d) => n + d.micros, 0),
    bars: days.map((d) => ({ day: d.day, h: d.micros == null ? null : at(d.micros), eval: d.micros == null ? 0 : at(Math.min(d.eval_micros || 0, d.micros)),
      title: `${dayOnly(d.day)}: ${d.micros == null ? 'لم يصل' : `${usd(d.micros)}${d.eval_micros ? `، منها التقييم ${usd(d.eval_micros)}` : ''}`}` })),
  };
}
const missingAr = (n) => countAr(n, 'يوم واحد لم يصل إنفاقه', 'يومان لم يصل إنفاقهما', 'أيام لم يصل إنفاقها', 'يومًا لم يصل إنفاقها');
export function chartSay(c, spent, cap) {
  return ['الإنفاق في آخر 30 يومًا', spent != null && `اليوم ${usd(spent)}`, c.peak ? `أعلى يوم ${dayOnly(c.peak.day)} بـ${usd(c.peak.micros)}` : 'لا إنفاق', cap != null && `السقف اليومي ${usd(cap)}`, c.missing > 0 && missingAr(c.missing)].filter(Boolean).join('، ');
}
export const missingDays = (c) => (c?.missing ? missingAr(c.missing) : '');

// ── جملة الصدر ──
const newer = (a, b) => !!a && (!b || a > b);
// آخر استدعاء تعذّر: لم ينجح بعده غيره، ولا وُضع بعده مفتاح جديد
const lastFailed = (k) => newer(k?.error_at, k?.ok_at) && !(k.source === 'db' && newer(k.set_at, k.error_at));
// المفتاح مرفوض: آخر خطأ رفض لا عطل عابر
export const keyRejected = (k) => ['http_401', 'http_403'].includes(k?.error) && lastFailed(k);

/** السبب الذي يمنع الرد الآن، بترتيب enableBlock نفسه (agent-admin.js) */
export function siteCause(s) {
  if (s.lost?.length) return 'lost';
  if (s.env_mode === 'off') return 'env';
  if (!s.known_model) return 'model';
  if (!s.key.source) return 'nokey';
  if (keyRejected(s.key)) return 'badkey';
  if (s.effective) return 'live';
  if (!s.gate.ok) return 'gate';
  return s.enabled ? 'again' : 'ready';
}

/**
 * @param s siteState، وu: siteUsage أو null، وrun: التقييم الجاري { done_cases, total, live } أو null
 * act: ما يزيل السبب (eval تقييم، resume إكماله، watch متابعته، key مفتاح، enable تشغيل)، أو null حين لا فعل من هنا
 */
export function siteSay(s, u, run = null) {
  const on = s.enabled, off = on ? 'متوقف' : 'مطفأ', day = dayOf(s.enabled_at);
  const moved = day ? `${on ? 'شُغّل' : 'أُطفئ'} في ${day}` : '';
  const inPanel = 'مشغّل في اللوحة، ولا يرد على الزوار';
  const spent = u?.success ? u.spent : null, cap = s.cap_micros ?? (u?.success ? u.cap : null);
  const going = run && `${run.done_cases} من ${casesAr(run.total)}`;
  switch (siteCause(s)) {
    case 'lost': return { say: 'لم تصل حال مساعد الموقع كاملة', sub: `وصل الرد بلا ${s.lost.join(' وبلا ')}`, act: null };
    case 'env': return { say: 'مفتاح الطوارئ يوقف مساعد الموقع', sub: `${on ? 'مشغّل في اللوحة، و' : ''}يُرفع المفتاح من الخادم لا من هنا`, act: null };
    case 'model': return { say: `مساعد الموقع ${off}، ونموذجه بلا سعر`, sub: 'النموذج المضبوط في الخادم ليس في جدول الأسعار', act: null };
    case 'nokey': return { say: `مساعد الموقع ${on ? 'مشغّل' : 'مطفأ'} بلا مفتاح`, sub: on ? inPanel : moved, act: 'key', label: 'ضع المفتاح' };
    case 'badkey': return { say: `مساعد الموقع ${on ? 'مشغّل' : 'مطفأ'}، ومفتاحه مرفوض`, sub: `${KEY_ERROR_AR[s.key.error]} في ${dayOf(s.key.error_at)}`, act: 'key', label: 'ضع مفتاحًا جديدًا' };
    case 'gate': {
      if (run) return { say: 'يجري تقييم مساعد الموقع الآن', sub: going, act: run.live ? 'watch' : 'resume', label: run.live ? 'تابع التقييم' : 'أكمل التقييم' };
      const full = cap != null && spent != null && spent + EVAL_ESTIMATE_MICROS > cap;
      const act = full ? { act: null } : { act: 'eval', label: 'شغّل التقييم' };
      const wait = full && (cap < EVAL_ESTIMATE_MICROS ? 'السقف اليومي أقل من تكلفة التقييم، ويُضبط في الخادم' : 'لا يتسع سقف اليوم للتقييم، فيُشغَّل غدًا');
      if (s.gate.reason === 'failed') return { say: `مساعد الموقع ${off}، ورسب آخر تقييم له`, sub: wait || (on ? inPanel : moved), ...act };
      if (on) return { say: 'مساعد الموقع متوقف حتى ينجح تقييمه', sub: wait || 'مشغّل في اللوحة، لكن إعداده تغيّر بعد تقييمه', ...act };
      return { say: 'مساعد الموقع مطفأ حتى ينجح تقييمه', sub: wait || moved || 'لم يُشغَّل بعد', ...act };
    }
    case 'again': return { say: 'مساعد الموقع متوقف حتى تشغّله من جديد', sub: 'نجح تقييم إعداده الجديد، ولم يُشغَّل به بعد', act: 'enable', label: 'شغّل المساعد' };
    case 'ready': return { say: 'مساعد الموقع مطفأ وجاهز للتشغيل', sub: moved || 'نجح تقييمه، ولم يُشغَّل بعد', act: 'enable', label: 'شغّل المساعد' };
    default: {
      if (cap === 0) return { say: 'سقف مساعد الموقع صفر، فلا يجيب', sub: 'السقف يُضبط في الخادم', act: null };
      if (cap != null && spent != null && spent >= cap) return { say: 'بلغ مساعد الموقع سقف اليوم', sub: 'يُعرض على الزائر ترك رسالته حتى يتجدد السقف غدًا', act: null };
      if (lastFailed(s.key)) return { say: 'مساعد الموقع مشغّل، وتعذّر آخر رد', sub: `${KEY_ERROR_AR[s.key.error] || 'خطأ غير معروف'} في ${dayOf(s.key.error_at)}`, act: null };
      if (s.gate.reason === 'failed') return { say: 'مساعد الموقع يعمل، ورسب آخر تقييم له', sub: moved, act: null };
      return { say: 'مساعد الموقع يعمل ويرد الآن', sub: [moved, going && `ويجري تقييمه، ${going}`].filter(Boolean).join('، '), act: null };
    }
  }
}

// ── إنفاق اليوم من سقفه بجملة ──
export function todaySay(spent, cap) {
  if (spent == null) return 'إنفاق اليوم لم يصل';
  if (cap == null) return `اليوم ${money(spent)} دولار، والسقف لم يصل`;
  return cap ? `اليوم ${money(spent)} من ${money(cap)} دولار، ${ringLevel(spent, cap).word}` : `اليوم ${money(spent)} دولار، والسقف صفر`;
}

// ── حال المفتاح بكلمة ──
export function keyWord(k) {
  if (!k) return { word: 'لم يصل', tone: '' };
  if (!k.source) return { word: 'غير موضوع', tone: 'bad' };
  if (keyRejected(k)) return { word: 'مرفوض', tone: 'bad' };
  if (lastFailed(k)) return { word: 'تعذّر آخر استدعاء', tone: 'warn' };
  return k.ok_at ? { word: 'سليم', tone: 'ok' } : { word: 'لم يُستعمل بعد', tone: '' };
}

// ── أسماء ما يعود رمزًا ──
// اسم النموذج المقروء إن كان من العائلة المعروفة، وإلا اسمه كما هو
export function modelName(id) {
  const m = /^claude-(haiku|sonnet|opus)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/.exec(String(id || ''));
  return m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}` : String(id || '') || 'لم يصل اسمه';
}
// صفحات agent-chat كلها (PAGES في handler.ts)
const PAGE = { 'MI-HOME': 'من الصفحة الرئيسية', 'MI-LEADERS': 'من صفحة القادة', 'MI-ASSESSMENT': 'من مقياس الجاهزية', 'MI-PROJECTS': 'من صفحة المشاريع', 'MI-GOVERNANCE': 'من صفحة الحوكمة', 'MI-PRICING': 'من صفحة الأسعار', 'MI-LEGAL': 'من الصفحات القانونية' };
export const pageAr = (p) => PAGE[p] || (p ? 'من صفحة أخرى' : 'الصفحة غير معروفة');
export const localeAr = (l) => ({ ar: 'بالعربية', en: 'بالإنجليزية', fr: 'بالفرنسية' }[l] || (l ? 'بلغة أخرى' : 'اللغة غير معروفة'));
export const convStatus = (s) => ({ bot: 'مع المساعد', waiting: 'حُوّلت إلى الفريق', closed: 'أُغلقت' }[s] || 'حالها غير معروفة');
export const convMeta = (r) => [messagesAr(r.visitor_messages), r.rating ? `قُيّمت ${r.rating} من 5` : ''].filter(Boolean).join('، ');
export const modelCalls = (n) => (n ? countAr(n, 'استدعاء واحد', 'استدعاءان', 'استدعاءات', 'استدعاءً') : 'بلا استدعاء');

/** الأرقام الأربعة، وما لم يصل منها بأسمائه. والنسبة والمتوسط لا يُحسبان بلا محادثات */
export function monthNums(u) {
  const none = u.conversations === 0;
  const all = [
    ['محادثة', 'عدد المحادثات', u.conversations], ['حُوّلت إلى الفريق', 'عدد المحوّلة', u.handoffs],
    ['أجوبة جاهزة بلا تكلفة', 'نسبة الأجوبة الجاهزة', u.canned_share == null ? null : Math.round(u.canned_share * 100), '٪'],
    ['دولار للمحادثة', 'متوسط التكلفة', money(u.avg_cost_micros)],
  ];
  const shown = none ? [] : all;
  return { none, nums: shown.filter(([, , v]) => v != null).map(([label, , value, unit]) => ({ label, value, unit })), lost: shown.filter(([, , v]) => v == null).map(([, name]) => name) };
}

// ── الإتاحة ──
const orgsFor = (n) => (n === 1 ? 'لجهة واحدة' : n === 2 ? 'لجهتين' : `لـ${n} ${unitAr(n, 'جهات', 'جهة')}`);
const pilotsAr = (n) => countAr(n, 'دفعة واحدة مفعّلة', 'دفعتان مفعّلتان', 'دفعات مفعّلة', 'دفعة مفعّلة');
/** orgs وcohorts: قائمتان، أو null لما لم يصل أو لم يُرحَّل. act: ما ينقص الإتاحة (org أو pilot) */
export function accessSay(orgs, cohorts) {
  const o = orgs && orgs.filter((x) => x.allowed).length, c = cohorts && cohorts.filter((x) => x.pilot).length;
  const a = orgs == null ? null : !orgs.length ? 'لا جهات بعد' : o ? `المساعد مسموح ${o === orgs.length && o > 2 ? 'للجهات كلها' : orgsFor(o)}` : 'المساعد مغلق لكل الجهات';
  const b = cohorts == null ? null : !cohorts.length ? 'لا دفعات بعد' : c ? pilotsAr(c) : 'لا دفعة مفعّلة';
  const say = a && b ? `${a}، و${b}` : a || b || 'لم تصل الجهات والدفعات';
  return { say, act: cohorts?.length && !c ? 'pilot' : orgs?.length && !o && cohorts?.length ? 'org' : null };
}
