// ════════════════════════════════════════════════════════════════
// تقييم 360 للتطوير: المنطق الصافي (تصور 2026-11-11، اعتمده المالك)
// ════════════════════════════════════════════════════════════════
// docs/content/2026-11-11-تصور-تقييم-360-v1.md. بلا قاعدة ولا Deno، يُختبر في vitest (leaders-app/src/eval360.test.js).
// 360 للتطوير وحده: لا يدخل التقييم الختامي ولا الشهادة ولا ما تراه الجهة عن الفرد.
import { CONTACT_FREQ_AR, FEEDBACK_GROUP_AR, FEEDBACK_OPEN_AR, FEEDBACK_OPEN_MAX } from './labels.js';
import { DIMENSIONS } from './logic.js';

// ── المرحلة 1: نموذج المقيّم ──
// مجموعات المقيّمين، والذات تجيب على ما يجيب عليه المقيّم حرفيًا
export const FEEDBACK_GROUPS = ['manager', 'peer', 'report', 'stakeholder'];

// عبارة معكوسة: أعلى درجاتها لأول خياراتها (M-B5 وI-B5 وL-B5 في v5). تبقى في القياس الذاتي لضبط ميل الموافقة،
// ولا تُعرض على المقيّم لأنها تربكه أكثر مما تضبطه
export function reversedItem(q) {
  const s = (q?.options || []).map((o) => Number(o.score)).filter((n) => Number.isFinite(n) && n >= 0);
  return s.length > 1 && s[0] > s[s.length - 1];
}

// ما يُعرض على مقيّم من مجموعة relation: observable_by إن عُلِّم (null = الجميع)، وإلا كل عبارة غير معكوسة.
// العكس يُستثنى بالترتيب نفسه ولو لم يُطبَّق ترحيل العمود بعد
export function raterItems(questions = [], relation) {
  return questions.filter((q) => (Array.isArray(q.observable_by) ? q.observable_by.includes(relation) : !reversedItem(q)));
}

export const CONTACT_FREQ = Object.keys(CONTACT_FREQ_AR);
export const OPEN_KEYS = Object.keys(FEEDBACK_OPEN_AR);

// الأسئلة المفتوحة: نص مقصوص لكل مفتاح معروف، وnull إن خلت كلها
export function cleanOpenAnswers(o) {
  const out = {};
  for (const k of OPEN_KEYS) {
    const v = String(o?.[k] ?? '').trim().slice(0, FEEDBACK_OPEN_MAX);
    if (v) out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}

// ── المرحلة 2: الدورة والمجموعات ──
// القيم القابلة للضبط (الحدود والسقوف والنافذة والتذكير والفاصل بين الموجتين) من الإعدادات العامة
// (settings.js، المجموعة feedback360)، ويمررها الخادم في s. لا رقم منها هنا.
export const WAVES = ['t1', 't2'];
export const NOMINEE_GROUPS = FEEDBACK_GROUPS;   // من يُرشَّح: المدير والزملاء والفريق وأصحاب المصلحة (الذات ليست ترشيحًا)
// حالات الدورة بترتيبها: الترشيح، ثم اعتماد المستشار، ثم النافذة، ثم الإغلاق، ثم التسليم في الجلسة
export const CYCLE_STATUS = ['nominating', 'approval', 'open', 'closed', 'released', 'cancelled'];
export const CYCLE_STATUS_AR = {
  nominating: 'الترشيح', approval: 'بانتظار اعتماد المستشار', open: 'مفتوح للمقيّمين', closed: 'أُغلق، بانتظار جلسة الاستلام', released: 'سُلّم لك', cancelled: 'أُلغي',
};
const day = 864e5;

// قواعد الدورة: تُنسخ من الإعدادات في صفها عند بدئها ولا تُكتب بعده، فيقرأ بها كل ما وُعد به المقيّم وما يُحسب له وعنه
// (الدعوة والتذكير والنموذج وحالة النافذة والتقرير). تغيير الإعدادات يسري على ما يبدأ بعده وحده: حد يتغير بعد التسليم
// يُخرج نسختين من تقرير واحد، ومن قارنهما استخرج تقدير فرد بالطرح
// والسقوف معها: حد إصدار ثابت بسقوف تنخفض بعده يترك قائمة لا تكتمل أبدًا
export const CYCLE_RULES = ['min_group', 'min_others', 'max_peer', 'max_report', 'max_stakeholder', 'gap_points', 'scale_labels'];
export const cycleRules = (s) => Object.fromEntries(CYCLE_RULES.map((k) => [k, s[k]]));
/** إعدادات اليوم بقواعد الدورة نفسها. دورة بلا قواعد (سبقت العمود) على إعدادات اليوم كما كانت @param {any} cycle @param {any} s @returns {any} */
export const rulesOf = (cycle, s) => ({ ...s, ...(cycle?.rules || {}) });

// سقف كل مجموعة: المدير واحد، وغيره من الإعدادات
export const groupCaps = (s) => ({ manager: 1, peer: s.max_peer, report: s.max_report, stakeholder: s.max_stakeholder });

// العدد في كل مجموعة من صفوف المقيّمين (بلا أسماء): المرشح أو المدعو، ومن أرسل
export function groupCounts(raters = []) {
  const out = Object.fromEntries(NOMINEE_GROUPS.map((g) => [g, { invited: 0, submitted: 0 }]));
  for (const r of raters) {
    if (!out[r.relation] || r.status === 'revoked') continue;
    out[r.relation].invited += 1;
    if (r.status === 'submitted') out[r.relation].submitted += 1;
  }
  return out;
}

// ما يصل المشارك عن النافذة المفتوحة: حالة بلا أعداد، فالعدد يكشف من أرسل حين تقل الأسماء. المدير بحالته (دوره معلن له)،
// وغيره حالة واحدة تُحسب بما أُرسل قبل آخر منتصف ليل في الرياض، فلا تتبدل لحظة إرسال أحدهم. وقائمة قصيرة (أقل من
// الحد باثنين) لا حالة لها: اكتمالها أو نقصها يكاد يسمّي من بقي
export function participantProgress(raters = [], s, now = Date.now()) {
  const live = raters.filter((r) => NOMINEE_GROUPS.includes(r.relation) && r.status !== 'revoked');
  const mgr = live.find((r) => r.relation === 'manager');
  const others = live.filter((r) => r.relation !== 'manager');
  const midnight = Math.floor((now + RIYADH_OFFSET_MS) / day) * day - RIYADH_OFFSET_MS;
  const sent = others.filter((r) => r.status === 'submitted' && Date.parse(r.submitted_at) < midnight).length;
  return { manager: mgr ? (mgr.status === 'submitted' ? 'sent' : 'waiting') : null,
    others: others.length < s.min_others + 2 ? 'short_list' : sent >= s.min_others ? 'enough' : 'not_enough' };
}

// هل تكفي القائمة لإرسالها إلى المستشار: لا تتجاوز سقفًا، ومن غير المدير ما يكفي لإصدار التقرير (min_others).
// الإرسال يحتاج كذلك تقديرك الذاتي، فالتقرير يقارن به
export function nominationCheck(nominees, s, { selfDone = true } = {}) {
  const counts = groupCounts(nominees);
  const caps = groupCaps(s);
  for (const g of NOMINEE_GROUPS) if (counts[g].invited > caps[g]) return { ok: false, reason: 'over_cap', group: g, counts };
  const others = NOMINEE_GROUPS.filter((g) => g !== 'manager').reduce((n, g) => n + counts[g].invited, 0);
  if (others < s.min_others) return { ok: false, reason: 'too_few', need: s.min_others - others, counts };
  if (!selfDone) return { ok: false, reason: 'self', counts };
  return { ok: true, counts };
}

// هل يبدأ المشارك موجة: الأولى إن لم تكن، والثانية بعد إغلاق الأولى بفاصل round_gap_days على الأقل
export function nextWave(cycles = [], s, now = Date.now()) {
  const live = cycles.filter((c) => c.status !== 'cancelled');
  const t1 = live.find((c) => c.wave === 't1');
  if (!t1) return { ok: true, wave: 't1' };
  if (live.some((c) => c.wave === 't2')) return { ok: false, reason: 'done' };
  if (!['closed', 'released'].includes(t1.status) || !t1.closed_at) return { ok: false, reason: 't1_running' };
  const at = Date.parse(t1.closed_at) + s.round_gap_days * day;
  return now >= at ? { ok: true, wave: 't2' } : { ok: false, reason: 'gap', at: new Date(at).toISOString() };
}

// موعد الإغلاق (P1-14): 23:59 بتوقيت الرياض (UTC+3 بلا توقيت صيفي) من اليوم الذي تبلغه النافذة، فالدعوة التي تقول
// «صالح حتى الخميس» تعني نهاية خميس الرياض لا ساعة الاعتماد منه
export const RIYADH_OFFSET_MS = 3 * 36e5;
export function closesAtRiyadh(now, days) {
  const local = new Date(now + days * day + RIYADH_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 23, 59, 59) - RIYADH_OFFSET_MS).toISOString();
}

// أيام التذكير التي حلّت ولم يُرسل تذكيرها بعد، من فتح النافذة
export function remindersDue(cycle, s, now = Date.now()) {
  if (cycle?.status !== 'open' || !cycle.opens_at) return [];
  const passed = (now - Date.parse(cycle.opens_at)) / day;
  const sent = new Set(cycle.reminded_days || []);
  return s.remind_days.filter((d) => passed >= d && !sent.has(d));
}

// وعد الإخفاء للمقيّم بحسب مجموعته: المدير يظهر باسم دوره (معلن له مسبقًا)، وغيره مجمّعًا مع min_group - 1 على الأقل
export function feedbackPromiseAr(relation, s) {
  if (relation === 'manager') return 'تقديرك يظهر للمشارك باسم دورك (المدير المباشر)، ولا يظهر اسمك. والملاحظات المكتوبة تظهر حرفيًا بلا نسبة إلى أحد.';
  const more = Math.max(1, s.min_group - 1);
  return `يُجمع تقديرك مع تقدير ${more === 1 ? 'مقيّم آخر' : more === 2 ? 'مقيّمَين آخرين' : `${more} مقيّمين آخرين`} على الأقل، ولا يظهر منفردًا. والملاحظات المكتوبة تظهر حرفيًا بلا نسبة إلى أحد.`;
}

// ── المرحلة 3: التقرير ──
// للتطوير وحده، ولا ترتيب بين المشاركين. القيم القابلة للضبط (حد الإخفاء، وحد الإصدار، وفرق الفجوة، ومراسي السلم)
// من الإعدادات العامة في s. المصدر الواحد للتقرير: يقرؤه المشارك والمستشار والإدارة من هذه الدالة نفسها.
const OTHER_GROUPS = ['peer', 'report', 'stakeholder'];
// دون هذا العدد من المقيّمين غير المدير، فرق الذات والآخرين (gap_points) داخل ضجيج العيّنة: يُعرض «للنقاش» لا نتيجة.
// الأدبيات تطلب أكثر من ذلك لثبات 0.70 (Greguras و Robie 1998)، و5 حد عملي لما تبلغه الدورة غالبًا
export const GAP_FIRM_MIN = 5;
// عبارات التقرير: ما عُرض على مجموعة واحدة من المقيّمين على الأقل (المعكوسة للذات وحدها فلا تدخله)
/** @param {any[]} questions @returns {any[]} */
export const reportItems = (questions = []) => questions.filter((q) => NOMINEE_GROUPS.some((g) => raterItems([q], g).length));
// الدرجة على سلم 1 إلى 5 من درجة الخيار المخزنة (0 إلى 4)، و«لا أستطيع الحكم» (سالبة) بلا قيمة
export function scaleValue(q, k) {
  const sc = Number(q?.options?.[k]?.score);
  return k == null || !Number.isFinite(sc) || sc < 0 ? null : sc + 1;
}
const r1 = (n) => Math.round(n * 10) / 10;
const mean = (xs) => (xs.length ? r1(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
// ترتيب ثابت للملاحظات يبدو عشوائيًا ولا يتغير بين فتح وآخر (ولا يتبع ترتيب الإرسال فيكشف صاحبه)
function seeded(list, seed) {
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const key = (t) => { let x = h; for (const ch of t) x = Math.imul(x ^ ch.charCodeAt(0), 16777619); return x >>> 0; };
  return [...list].sort((a, b) => key(a) - key(b));
}
export const SPREAD_AR = { agree: 'متفقون', mixed: 'متباينون قليلًا', split: 'مختلفون' };
const spreadOf = (vals) => {
  if (vals.length < 2) return null;
  const range = Math.max(...vals) - Math.min(...vals);
  return { range, key: range <= 1 ? 'agree' : range <= 2 ? 'mixed' : 'split' };
};

// أعمدة التقرير بقواعد الإخفاء: المدير وحده باسم دوره، وكل مجموعة بلغت min_group وحدها، وما دونه يُجمع في «آخرون»
// إن بلغ الحد، وإلا يُضم إلى أكبر مجموعة ظاهرة دعوةً (فلا يُستنتج بالطرح من عمود «كل المقيّمين»)، ثم «كل المقيّمين».
// joined: للمشارك بدل merged. تُحسب ممن دُعي لا ممن أرسل، فلا يدل نص العمود على أن مجموعة من شخص واحد أرسلت أو لم ترسل
/** @param {any[]} raters صفوف الدورة كلها @param {any} s @returns {any[]} */
export function reportColumns(raters, s) {
  const live = raters.filter((r) => r.status !== 'revoked');
  const submitted = live.filter((r) => r.status === 'submitted');
  const invited = (g) => live.filter((r) => r.relation === g).length;
  const by = (g) => submitted.filter((r) => r.relation === g);
  const cols = [];
  const mgr = by('manager');
  if (mgr.length) cols.push({ key: 'manager', label_ar: FEEDBACK_GROUP_AR.manager, members: mgr, min: 1 });
  const shown = OTHER_GROUPS.filter((g) => by(g).length >= s.min_group).map((g) => ({ key: g, label_ar: FEEDBACK_GROUP_AR[g], members: by(g), min: s.min_group }));
  const small = OTHER_GROUPS.filter((g) => by(g).length && by(g).length < s.min_group);
  const pool = small.flatMap(by);
  cols.push(...shown);
  if (pool.length >= s.min_group) cols.push({ key: 'others', label_ar: FEEDBACK_GROUP_AR.others, members: pool, min: s.min_group, merged: small });
  else {
    const target = [...shown].sort((a, b) => invited(b.key) - invited(a.key))[0];
    if (target && pool.length) { target.members = [...target.members, ...pool]; target.merged = small; target.label_ar = `${target.label_ar} ومن ضُمّ إليهم`; }
    if (target) target.joined = OTHER_GROUPS.some((g) => invited(g) && !shown.some((c) => c.key === g));
  }
  cols.push({ key: 'all', label_ar: 'كل المقيّمين', members: submitted, min: s.min_group });
  return cols;
}

// التقرير كاملًا. items: عبارات reportItems بخياراتها · selfAnswers: { [qid]: k } · raters: صفوف الدورة (كل الحالات)
// previous: تقرير الموجة الأولى (للموجة الثانية): يُضاف إلى كل إطار ما كان فيها لك وللمقيّمين
/** @param {{ items?: any[], selfAnswers?: Record<string, number>, raters?: any[], s: any, seed?: string, previous?: any }} d @returns {any} */
export function feedbackReport({ items = [], selfAnswers = {}, raters = [], s, seed = '', previous = null }) {
  const counts = groupCounts(raters);
  const submitted = raters.filter((r) => r.status === 'submitted');
  const nonManager = submitted.filter((r) => r.relation !== 'manager').length;
  const invited = NOMINEE_GROUPS.reduce((n, g) => n + counts[g].invited, 0);
  const base = { counts, response: { invited, submitted: submitted.length }, scale: s.scale_labels, gap_points: s.gap_points, gap_firm: nonManager >= GAP_FIRM_MIN, gap_firm_min: GAP_FIRM_MIN };
  if (nonManager < s.min_others) return { ...base, releasable: false, need: s.min_others - nonManager };
  const cols = reportColumns(raters, s);
  const groups = cols.filter((c) => c.key !== 'all');
  // من يدخل كل خلية من مقيّمي العبارة. الخلية تُحجب إن قلّ من قدّرها عن حد عمودها («لا أستطيع الحكم» تُنقص العدد).
  // و«كل المقيّمين» ممن ظهرت خلاياهم، ومعهم من حُجبوا إن بلغوا الحد معًا؛ وإلا خرج متوسطهم بالطرح مما ظهر
  const inCells = (q) => {
    const rated = (c) => c.members.filter((r) => scaleValue(q, r.answers?.[q.id]?.now) != null);
    const all = cols.at(-1);
    const out = {}, shown = [];
    for (const c of groups) {
      const xs = rated(c);
      out[c.key] = xs.length >= c.min ? xs : [];
      shown.push(...out[c.key]);
    }
    // المحجوب: من قلّت مجموعته في هذه العبارة، ومن لا عمود له أصلًا
    const hidden = rated(all).filter((r) => !shown.includes(r));
    const list = hidden.length >= s.min_group ? rated(all) : shown;
    out.all = list.filter((r) => r.relation !== 'manager').length >= all.min ? list : [];
    return out;
  };
  const cellOf = (q, xs) => (xs.length ? { avg: mean(xs.map((r) => scaleValue(q, r.answers[q.id].now))), n: xs.length } : null);
  const inOf = new Map(items.map((q) => [q.id, inCells(q)]));
  const rows = items.map((q) => {
    const inside = inOf.get(q.id);
    const cells = Object.fromEntries(cols.map((c) => [c.key, cellOf(q, inside[c.key])]));
    return { id: q.id, code: q.code || null, dimension: q.dimension, text: q.text_rater_ar || q.text_ar || q.text || '', self: scaleValue(q, selfAnswers?.[q.id]), cells,
      na: submitted.filter((r) => scaleValue(q, r.answers?.[q.id]?.now) == null).length, spread: spreadOf(inside.all.map((r) => scaleValue(q, r.answers[q.id].now))) };
  });
  const dims = DIMENSIONS.map((d) => {
    const own = items.filter((q) => q.dimension === d);
    if (!own.length) return null;
    // الذات على العبارات التي ظهر فيها «كل المقيّمين»، فلا يُقارن تقديره لعبارة بصمت غيره عنها
    const seen = own.filter((q) => inOf.get(q.id).all.length);
    const selfVals = (seen.length ? seen : own).map((q) => scaleValue(q, selfAnswers?.[q.id])).filter((v) => v != null);
    // متوسط الإطار من متوسطات عباراته الظاهرة وحدها: لا يحمل شيئًا فوق ما ظهر، فلا يُستخرج منه تقدير من حُجبت خليته.
    // (متوسط متوسطات المقيّمين يساويه حين يقدّر الجميع كل العبارات، ويكشف درجة من ترك عبارة حين لا يقدّرونها كلهم)
    const cells = Object.fromEntries(cols.map((c) => {
      const per = own.map((q) => ({ q, xs: inOf.get(q.id)[c.key] })).filter((x) => x.xs.length);
      const avgs = per.map(({ q, xs }) => xs.reduce((n, r) => n + scaleValue(q, r.answers[q.id].now), 0) / xs.length);
      return [c.key, avgs.length ? { avg: mean(avgs), n: new Set(per.flatMap((x) => x.xs)).size } : null];
    }));
    const prev = previous?.dims?.find((x) => x.dimension === d) || null;
    return { dimension: d, self: mean(selfVals), cells, prev: prev ? { self: prev.self, all: prev.cells?.all?.avg ?? null } : null };
  }).filter(Boolean);
  const scored = rows.filter((x) => x.cells.all);
  const gapOf = (x) => (x.self == null ? null : r1(x.cells.all.avg - x.self));
  const pick = (x) => ({ id: x.id, text: x.text, dimension: x.dimension, self: x.self, others: x.cells.all.avg, diff: gapOf(x), spread: x.spread });
  const strengths = scored.filter((x) => gapOf(x) != null && gapOf(x) >= s.gap_points).sort((a, b) => gapOf(b) - gapOf(a)).map(pick);
  const blind = scored.filter((x) => gapOf(x) != null && gapOf(x) <= -s.gap_points).sort((a, b) => gapOf(a) - gapOf(b)).map(pick);
  const ranked = [...scored].sort((a, b) => b.cells.all.avg - a.cells.all.avg || String(a.id).localeCompare(String(b.id)));
  const top = ranked.slice(0, 3);
  const bottom = ranked.slice(3).reverse().slice(0, 3);
  return {
    ...base, releasable: true,
    columns: cols.map(({ key, label_ar, members, merged, joined }) => ({ key, label_ar, n: members.length, ...(joined ? { joined } : {}), ...(merged ? { merged: merged.map((g) => FEEDBACK_GROUP_AR[g]) } : {}) })),
    dims, items: rows, strengths, blind, top: top.map(pick), bottom: bottom.map(pick), comments: reportComments(raters, seed),
  };
}

// الملاحظات المكتوبة من صفوف المقيّمين في كل فتح، فيسري حجب الإدارة لها قبل التسليم وبعده
/** @param {any[]} raters @param {string} seed @returns {Record<string, string[]>} */
export function reportComments(raters = [], seed = '') {
  const from = raters.filter((r) => r.status === 'submitted' && !r.comment_hidden);
  return Object.fromEntries(OPEN_KEYS.map((k) => [k, seeded(from.map((r) => r.open_answers?.[k]).filter(Boolean), `${seed}:${k}`)]));
}

// ما يُحفظ من التقرير مع دورته عند أول فتح بعد إغلاقها: الأرقام بلا الملاحظات (نصها في صف المقيّم وحده)
/** @param {any} report @returns {any} */
export function reportNumbers(report) {
  const out = { ...report };
  delete out.comments;
  return out;
}

// محو المدير بعد إعداد التقرير: عموده درجات شخص واحد لا متوسط، فيخرج من الأعمدة والخلايا. وما عداه كما سُلّم ولا يُعاد حسابه
/** @param {any} report @returns {any} */
export function withoutManager(report) {
  if (!report?.releasable) return report;
  const drop = (x) => ({ ...x, cells: Object.fromEntries(Object.entries(x.cells).filter(([k]) => k !== 'manager')) });
  return { ...report, columns: report.columns.filter((c) => c.key !== 'manager'), dims: report.dims.map(drop), items: report.items.map(drop) };
}

// نسخة المشارك من التقرير نفسه: المتوسطات والملاحظات بلا أي عدد (من أرسل، ومن قدّر كل عبارة، ومن لم يستطع الحكم)
// ولا اسم مجموعة ضُمّت. قائمته قصيرة ويعرف أسماءها، فالعدد يكاد يسمّي من بقي. قائمة سماح لا حذف: حقل جديد لا يصله إلا إن أُضيف هنا
/** @param {any} r @returns {any} */
export function participantReportView(r) {
  if (!r.releasable) return { releasable: false };
  const cellsOf = (cells) => Object.fromEntries(Object.entries(cells).map(([k, c]) => [k, c ? { avg: c.avg } : null]));
  const spread = (x) => (x.spread ? { key: x.spread.key } : null);
  const line = (x) => ({ id: x.id, text: x.text, dimension: x.dimension, self: x.self, others: x.others, spread: spread(x) });
  return {
    releasable: true, scale: r.scale, gap_points: r.gap_points,
    columns: r.columns.map((c) => ({ key: c.key, label_ar: FEEDBACK_GROUP_AR[c.key] || c.label_ar, ...(c.joined ? { joined: true } : {}) })),
    dims: r.dims.map((d) => ({ dimension: d.dimension, self: d.self, cells: cellsOf(d.cells), prev: d.prev })),
    items: r.items.map((x) => ({ id: x.id, dimension: x.dimension, text: x.text, self: x.self, cells: cellsOf(x.cells) })),
    strengths: r.strengths.map(line), blind: r.blind.map(line), top: r.top.map(line), bottom: r.bottom.map(line), comments: r.comments,
  };
}

// متوسطات الجهة لكل إطار (الذات وكل المقيّمين)، محفوظة بين تحديث وآخر (المرحلة 3 من تصور حد الإخفاء، اعتمده المالك 2026-12-28).
// الحد يعدّ الأشخاص لا التقارير: لكل شخص أحدث تقرير له. ولا يتغير رقم إلا بتقارير جديدة من خمسة أشخاص، فلا يُطرح
// متوسط أمس من متوسط اليوم فيخرج تقدير واحد. والقاعدة لكل رقم وحده: تقرير حُجب فيه إطار لا يُحسب جديدًا لذلك الإطار.
// rows: [{ person, at, dims }] لكل تقرير مُسلَّم، وat وقت تسليمه. prev: المحفوظ { 'impact:self': { v, n, at } } أو null
export const ORG_FRESH = 5;
/** @param {any[]} rows @param {any} prev @param {number} min @returns {{ averages: any, changed: boolean }} */
export function orgAverages(rows, prev, min) {
  const time = (x) => Date.parse(x.at) || 0;
  const latest = new Map();
  for (const r of rows) if (!latest.has(r.person) || time(r) > time(latest.get(r.person))) latest.set(r.person, r);
  const averages = { ...(prev || {}) };
  let changed = false;
  for (const d of DIMENSIONS) for (const [who, of] of [['self', (x) => x.self], ['all', (x) => x.cells?.all?.avg]]) {
    const key = `${d}:${who}`, old = averages[key];
    const own = [...latest.values()].map((r) => ({ at: time(r), v: of(r.dims.find((x) => x.dimension === d) || {}) })).filter((x) => x.v != null);
    if (own.length < min || (old && own.filter((x) => x.at > Date.parse(old.at)).length < ORG_FRESH)) continue;
    averages[key] = { v: mean(own.map((x) => x.v)), n: own.length, at: new Date(Math.max(...own.map((x) => x.at))).toISOString() };
    changed = true;
  }
  return { averages, changed };
}

// ما تراه الجهة: أعداد ونسبة استجابة دائمًا، والمتوسطات المحفوظة (orgAverages) التي بلغ أشخاصها org_min.
// people: من لهم تقرير مُسلَّم في الجهة الآن. إن خرجوا منها فقلّوا عن الحد تُحجب متوسطاتهم، وبلوغهم إياه مع dims خالية انتظار لتقارير جديدة
// لا صف فردي ولو وافق المشارك على اطلاع جهته على مستوياته (360 مستثنى منه)
/** @param {any[]} reports @param {any} s @param {any} [averages] @param {number} [people] @returns {any} */
export function orgTotals(reports = [], s, averages = null, people = 0) {
  const invited = reports.reduce((n, r) => n + (r?.response?.invited || 0), 0);
  const submitted = reports.reduce((n, r) => n + (r?.response?.submitted || 0), 0);
  const val = (k) => (people >= s.org_min && averages?.[k]?.n >= s.org_min ? averages[k].v : null);
  const dims = DIMENSIONS.map((d) => ({ dimension: d, self: val(`${d}:self`), all: val(`${d}:all`) }));
  return { reports: reports.filter((r) => r?.releasable).length, people, min: s.org_min, invited, submitted, response_pct: invited ? Math.round((submitted / invited) * 100) : null, dims: dims.some((d) => d.self != null || d.all != null) ? dims : null };
}
