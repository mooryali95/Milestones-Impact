// ════════════════════════════════════════════════════════════════
// عروض قائمة المبادرات: المصدر الواحد للخادم (initiative-list.ts) ولوحة الإدارة (Capstones.jsx)
// ════════════════════════════════════════════════════════════════
// بعدان للتصفية (تصور صفحة المبادرات، المرحلة 1أ): stage مفتاح واحد من مراحل المبادرة (capstone-stage.js)، وflag أعلام
// متداخلة ليست مراحل. قيم status وview القديمة تُترجم إليهما، فيبقى كل رابط محفوظ صالحًا
import { CARD_STATE_KEYS, cardStateKey, INITIATIVE_STAGE_KEYS, INITIATIVE_STAGE_LABEL } from './capstone-stage.js';
import { CARD_FILTER_AR, countAr, NO_REVIEWER_VIEW, REVIEWER_STATE_AR } from './labels.js';
import { capstoneConfig, STALE_CARD_WORKING_DAYS, STATUS_TITLES_ADMIN, workingDaysSince } from './capstone.js';
import { PANEL_ITEM_STATES } from './panel-admin.js';
import { ownerOf } from './ownership.js';
import { GRADE_SLA_DAYS } from './grade-wait.js';

export const SPONSOR_EXPIRED_AR = 'انتهت مهلة الراعي';
export const OVER_SLA_AR = 'تجاوز المهلة';
export const APPEAL_OPEN_AR = 'تظلّم مفتوح';
/** الأعلام: كل علم شرط على الصف المحسوب، وقد يجتمع علمان في صف، فلا تُجمع عداداتها */
/** «بطاقة معتمدة ولم تُقدَّم الوثيقة» (تصور البطاقة والوثيقة، المرحلة 3): card_state محسوبة لكل صف له بطاقة، والمرحلة قبل التقديم */
export const CARD_READY_VIEW = 'card_ready';
// «الفصول» تضم إعادة التقديم بطلب المشارك (resubmitting، صف الوثيقة returned) وقد قُدّمت قبلها، فالشرط حالة الصف مسودة لا المرحلة وحدها
export const cardReady = (x) => x.card_state === 'approved' && (x.initiative_stage === 'card' || (x.initiative_stage === 'chapters' && (x.status ?? 'draft') === 'draft'));
const mineLate = (x) => x.turn === 'mine' && !!x.waiting?.over;
export const CAP_FLAGS = Object.freeze([
  { key: NO_REVIEWER_VIEW, label: REVIEWER_STATE_AR.none, test: (x) => x.initiative_stage === 'submitted' && x.reviewer?.state === 'none' },
  { key: 'sponsor_expired', label: SPONSOR_EXPIRED_AR, test: (x) => x.sponsor_state === 'expired' },
  { key: 'over_sla', label: OVER_SLA_AR, test: (x) => !!x.waiting?.over },
  // المتأخر مما ينتظر الإدارة وحدها: ما يعدّه سطر المشهد ويفتحه (turnSummary)
  { key: 'mine_late', label: 'تنتظرك وتجاوزت المهلة', test: mineLate },
  { key: CARD_READY_VIEW, label: CARD_FILTER_AR.ready, test: cardReady },
  { key: 'appeal', label: APPEAL_OPEN_AR, test: (x) => x.grade_wait === 'appeal' },
]);
const FLAG_KEYS = CAP_FLAGS.map((f) => f.key);

// ── عند من المبادرة الآن؟ (صفحة المبادرات، التصميم المعتمد 2026-12-24) ──
// كل صف في خانة واحدة، فمجموع الخانات «الكل». المقدَّمة والبطاقة المنتظرة بسلّم الملكية نفسه (ownerOf) الذي يقرؤه صندوق
// الإدارة، فلا يختلف «تنتظرك» هنا عن عدّاد القائمة الجانبية. والمشرف العام مع الخبراء
export const TURN_KEYS = Object.freeze(['mine', 'experts', 'owners', 'rated', 'approved']);
export const TURN_AR = Object.freeze({ mine: 'تنتظرك', experts: 'عند المراجعين', owners: 'عند أصحابها', rated: 'قُيّمت ولم تُعتمد', approved: 'معتمدة' });
/** @param {{ stage: string, card_state?: string|null, at?: string|null, reviewer_id?: string|null, review_owner?: string|null, supervisor?: boolean, grade?: string|null }} x
 *  grade: قرار على الدرجة ينتظر الإدارة (grade-wait.js)، فالصف عندها أيًّا كانت مرحلته. at: وقت تسليم ما ينتظر (الوثيقة أو البطاقة). reviewer_id: المستشار المعيَّن وحده، لا المشرف الذي يغطي من بلا مستشار */
export function turnOf({ stage, card_state = null, at = null, reviewer_id = null, review_owner = null, supervisor = false, grade = null }, now = Date.now()) {
  if (grade) return 'mine';
  if (stage === 'approved') return 'approved';
  if (stage === 'accepted' || stage === 'sponsor') return 'rated';
  const kind = stage === 'submitted' ? 'capstone' : stage === 'card' && card_state === 'waiting' ? 'model_gate' : '';
  if (!kind) return 'owners';
  return ownerOf({ kind, at, reviewer_id, review_owner, supervisor }, now) === 'admin' ? 'mine' : 'experts';
}
/** ملخص المجموعة كلها بلا فلاتر، لمشهد الصفحة: لا يتغير بالبحث ولا بالتصفية @param {any[]} rows */
export function turnSummary(rows) {
  const stages = Object.fromEntries(INITIATIVE_STAGE_KEYS.map((k) => [k, 0]));
  const turns = Object.fromEntries(TURN_KEYS.map((k) => [k, 0]));
  let late = 0, oldest = null;
  for (const x of rows) {
    if (x.initiative_stage in stages) stages[x.initiative_stage] += 1;
    if (x.turn in turns) turns[x.turn] += 1;
    if (x.turn !== 'mine') continue;
    if (mineLate(x)) late += 1;
    if (x.waited_days != null && (!oldest || x.waited_days > oldest.days)) oldest = { id: x.participant_id, days: x.waited_days };
  }
  return { stages, turns, late, oldest };
}

// العروض السريعة في شريط الفلترة: المراحل بترتيب الطابور أولًا، والأعلام بعد ما تخصه، ثم «الكل»
const BAR = ['submitted', NO_REVIEWER_VIEW, 'accepted', 'appeal', 'sponsor', 'sponsor_expired', 'returned', 'approved', 'chapters', 'card', CARD_READY_VIEW, 'not_started', 'mine_late', 'over_sla'];
export const CAP_VIEWS = Object.freeze([
  ...BAR.map((k) => (INITIATIVE_STAGE_KEYS.includes(k) ? { key: k, label: INITIATIVE_STAGE_LABEL[k], kind: 'stage' } : { ...CAP_FLAGS.find((f) => f.key === k), kind: 'flag' })),
  { key: 'all', label: 'الكل', kind: 'all' },
]);

// حالات status القديمة (صف capstones) ← مرحلة: «مقيَّمة» تشمل ما ينتظر الراعي، و«مسودة» الفصول
const LEGACY_STATUS = { draft: 'chapters', submitted: 'submitted', returned: 'returned', accepted: 'accepted', approved: 'approved' };

/** العرض (view) أو status القديم ← { stage, flag }. «الكل» وما لا يُعرف: بلا تصفية */
export function viewQuery(view) {
  const v = String(view || '');
  if (INITIATIVE_STAGE_KEYS.includes(v)) return { stage: v, flag: '' };
  if (FLAG_KEYS.includes(v)) return { stage: '', flag: v };
  if (TURN_KEYS.includes(v)) return { stage: '', flag: '', turn: v };
  if (LEGACY_STATUS[v]) return { stage: LEGACY_STATUS[v], flag: '' };
  return { stage: '', flag: '' };
}

// شرائح الجاهزية والانتظار: حدود صريحة يقرؤها الخادم والشاشة
export const READY_BANDS = Object.freeze({ lt50: [0, 49], '50_79': [50, 79], '80p': [80, 100] });
export const READY_AR = Object.freeze({ lt50: 'أقل من 50', '50_79': '50 إلى 79', '80p': '80 فأكثر' });
export const WAITED_DAYS = Object.freeze({ gt7: 7, gt14: 14 });
export const WAITED_AR = Object.freeze({ gt7: 'أكثر من 7 أيام', gt14: 'أكثر من 14 يومًا' });
export const DECIDED_AR = Object.freeze({ admin: 'الإدارة', advisor: 'المستشار', none: 'لم يُقرر' });
export const SORT_KEYS = Object.freeze(['at', 'ready', 'name', 'waited', 'score']);

/** في الشريحة؟ الجاهزية الفارغة (لم تُقس) خارج كل شريحة */
export function inReadyBand(readiness, band) {
  const b = READY_BANDS[band];
  if (!b) return true;
  if (readiness == null) return false;
  const n = Math.round(Number(readiness));
  return n >= b[0] && n <= b[1];
}

// منذ متى ينتظر الصف، بحسب مرحلته. البطاقة من تسليمها (submitted_at) حين تنتظر المراجع، ومن قرار إعادتها (reviewed_at)
// حين تنتظر المشارك (رؤية المبادرة، المرحلة 1، قرار المالك 2026-12-12). الفصول ولم يبدأ: لا عمود بداية موثوقًا
/** @param {string} stage @param {any} c @param {any} [card] */
export function waitingSince(stage, c, card = null) {
  // حالة البطاقة من cardStateKey (cardGate) وحدها، المصدر نفسه لفلتر حالة البطاقة وعمودها
  if (stage === 'card') { const k = card ? cardStateKey(card.status ?? null) : null; return k === 'waiting' ? card.submitted_at || null : k === 'returned' ? card.reviewed_at || null : null; }
  if (!c) return null;
  if (stage === 'submitted') return c.submitted_at || null;
  if (stage === 'returned' || stage === 'accepted') return c.reviewed_at || null;
  if (stage === 'sponsor') return c.sponsor_invited_at || c.reviewed_at || null;
  return null;
}
export function waitedDays(since, now = Date.now()) {
  if (!since) return null;
  const t = Date.parse(since);
  return Number.isFinite(t) ? Math.max(0, Math.floor((now - t) / 86400000)) : null;
}

// ── مهل الانتظار لكل طرف (المرحلة 4): من ينتظره الصف، ومنذ كم يومًا، وهل تجاوز مهلة برنامجه (capstoneConfig) ──
// المقدَّمة تنتظر المراجع، والمعادة المشارك، وبانتظار الراعي الراعي. البطاقة والفصول ولم يبدأ والمقيَّمة والمعتمدة: لا مهلة
/** @type {Readonly<Record<string, string>>} */
export const SLA_PARTY = Object.freeze({ submitted: 'reviewer', returned: 'participant', sponsor: 'sponsor' });
/** @type {Readonly<Record<string, 'sla_reviewer_days'|'sla_participant_days'|'sla_sponsor_days'>>} */
export const SLA_KEY = Object.freeze({ reviewer: 'sla_reviewer_days', participant: 'sla_participant_days', sponsor: 'sla_sponsor_days' });
/** @type {Readonly<Record<string, string>>} */
export const SLA_PARTY_AR = Object.freeze({ reviewer: 'المراجع', participant: 'المشارك', sponsor: 'الراعي', team: 'فريق البرنامج' });
/** cfg: إعداد البرنامج (يُنظَّف هنا) @param {string} stage @param {number|null|undefined} days @param {unknown} cfg @returns {{ party: string, days: number, limit: number, over: boolean } | null} */
export function waitingFor(stage, days, cfg) {
  const party = SLA_PARTY[stage];
  if (!party || days == null) return null;
  const limit = capstoneConfig(cfg)[SLA_KEY[party]];
  return { party, days, limit, over: days > limit };
}
/** من تنتظره البطاقة ومنذ كم يومًا: المراجع بمهلة يومي عمل (STALE_CARD_WORKING_DAYS، حد staleCards نفسه وتقاس بأيام العمل)،
 * والمشارك بعد إعادتها بمهلة المشارك في برنامجه. البطاقة المسندة إلى الفريق تنتظر الفريق بالمهلة نفسها
 * @param {{ status?: string|null, submitted_at?: string|null, reviewed_at?: string|null, review_owner?: string|null } | null} card
 * @param {number|null|undefined} days @param {unknown} cfg @param {number} [now] */
export function cardWaitingFor(card, days, cfg, now = Date.now()) {
  if (!card || days == null) return null;
  const k = cardStateKey(card.status ?? null);
  if (k === 'waiting') {
    const party = card.review_owner === 'team' ? 'team' : 'reviewer';
    return { party, days, limit: STALE_CARD_WORKING_DAYS, over: workingDaysSince(card.submitted_at, now) > STALE_CARD_WORKING_DAYS, working: true };
  }
  if (k === 'returned') return waitingFor('returned', days, cfg);
  return null;
}
/** قرار على الدرجة ينتظر الفريق: مهلته بأيام العمل من حين وصله @param {{ at: string|null }} grade @param {number|null} days @param {number} [now] */
export function gradeWaitingFor(grade, days, now = Date.now()) {
  if (days == null) return null;
  return { party: 'team', days, limit: GRADE_SLA_DAYS, over: workingDaysSince(grade.at, now) > GRADE_SLA_DAYS, working: true };
}
/** «المراجع منذ 9 أيام» @param {{ party: string, days: number } | null | undefined} w */
export function waitingAr(w) {
  if (!w) return '';
  // قاعدة الجمع من countAr وحده (labels.js) بأرقام للجدول؛ «منذ» تجر المثنى فـ«يومين»
  const d = w.days === 0 ? 'اليوم' : `منذ ${countAr(w.days, 'يوم', 'يومين', 'أيام', 'يومًا')}`;
  return `${SLA_PARTY_AR[w.party] || ''} ${d}`;
}

// ── التجميع (المرحلة 4): مفتاح المجموعة لكل صف واسمها، والمجموعات من المجموعة المفلترة كلها ──
export const GROUP_KEYS = Object.freeze(['org', 'cohort', 'reviewer', 'stage']);
export const GROUP_AR = Object.freeze({ org: 'الجهة', cohort: 'الدفعة', reviewer: 'المراجع', stage: 'المرحلة' });
const NO_GROUP_AR = Object.freeze({ org: 'بلا جهة', cohort: 'بلا دفعة', reviewer: 'بلا مراجع', stage: '' });
const GROUP_GET = {
  org: (x) => [x.org_id || '', x.organization || null],
  cohort: (x) => [x.cohort_id || '', x.cohort?.name ?? x.cohort_name ?? null],
  reviewer: (x) => [x.reviewer_id || '', x.reviewer?.name || null],
  stage: (x) => [x.initiative_stage || '', INITIATIVE_STAGE_LABEL[x.initiative_stage] || null],
};
/** المجموعات بعدّها، مرتبة: المراحل بترتيبها، وما سواها بالاسم، و«بلا …» آخرًا. names: أسماء معروفة للمفاتيح (اختياري)
 * @param {any[]} rows @param {string} by @param {Map<string, string|null>|null} [names] @returns {{ key: string, label: string, count: number }[]} */
export function groupsOf(rows, by, names = null) {
  const get = GROUP_GET[by];
  if (!get) return [];
  const m = new Map();
  for (const x of rows) {
    const [key, label] = get(x);
    const g = m.get(key) || { key, label: names?.get(key) ?? label ?? null, count: 0 };
    if (g.label == null && label != null) g.label = label;
    g.count += 1; m.set(key, g);
  }
  const out = [...m.values()].map((g) => ({ ...g, label: g.label || (g.key ? '—' : NO_GROUP_AR[by]) }));
  const rank = (g) => (by === 'stage' ? INITIATIVE_STAGE_KEYS.indexOf(g.key) : 0);
  return out.sort((a, b) => (!a.key) - (!b.key) || rank(a) - rank(b) || String(a.label).localeCompare(String(b.label), 'ar'));
}
/** الصفوف مرتبة بالمجموعة ثم بترتيبها القائم (ترتيب مستقر) @template T @param {T[]} rows @param {string} by @param {{ key: string }[]} groups @returns {T[]} */
export function orderByGroup(rows, by, groups) {
  const get = GROUP_GET[by];
  if (!get) return rows;
  const at = new Map(groups.map((g, i) => [g.key, i]));
  return rows.map((x, i) => [x, i]).sort((a, b) => (at.get(get(a[0])[0]) ?? 1e9) - (at.get(get(b[0])[0]) ?? 1e9) || a[1] - b[1]).map(([x]) => x);
}
/** @param {any} x @param {string} by @returns {string} */
export const groupKeyOf = (x, by) => (GROUP_GET[by] ? GROUP_GET[by](x)[0] : '');

// ما ينتظر قرارًا يبدأ بالأطول انتظارًا
export const TURN_WAITS = Object.freeze(['mine', 'experts']);
/** الترتيب الافتراضي: طابور المراجعة الأقدم أولًا، وما سواه الأحدث تسليمًا */
export const defaultSort = (q) => (q?.sort && SORT_KEYS.includes(String(q.sort).replace(/^-/, '')) ? String(q.sort) : q?.stage === 'submitted' ? 'at' : TURN_WAITS.includes(q?.turn) ? '-waited' : '-at');

/** مفتاح الترتيب لصف محسوب. name: اسم القائد */
const SORT_GET = {
  at: (x) => x.submitted_at || null, ready: (x) => x.readiness ?? null, name: (x) => x.full_name || null,
  waited: (x) => x.waited_days ?? null, score: (x) => x.score ?? null,
};
/** ترتيب مستقر: الفارغ آخرًا في الاتجاهين، ثم participant_id */
export function sortInitiatives(rows, sort) {
  const desc = String(sort || '').startsWith('-');
  const get = SORT_GET[String(sort || '').replace(/^-/, '')] || SORT_GET.at;
  return [...rows].sort((a, b) => {
    const x = get(a), y = get(b);
    if (x == null && y != null) return 1;
    if (y == null && x != null) return -1;
    if (x != null && y != null && x !== y) {
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ar');
      if (c) return desc ? -c : c;
    }
    return String(a.participant_id).localeCompare(String(b.participant_id));
  });
}

/**
 * شروط التصفية على الصف المحسوب، كل بعد منفصل ليُعدّ كل بعد بغير شرطه (العدادات الوجهية).
 * q: نص مطبَّع مسبقًا (match يقرر التطابق). decided: kind من سجل القرار أو null
 * @param {Record<string, any>} q
 * @param {{ match?: ((x: any) => boolean) | null }} [opts]
 * @returns {Record<string, (x: any) => boolean>}
 */
export function predicates(q, { match = null } = {}) {
  const out = {};
  if (q.stage) out.stage = (x) => x.initiative_stage === q.stage;
  // نطاق الخبير لا خانات فيه (turn غائبة)، فلا يُفرغ الشرط قائمته
  if (q.turn) out.turn = (x) => x.turn === undefined || x.turn === q.turn;
  const flag = CAP_FLAGS.find((f) => f.key === q.flag);
  if (flag) out.flag = flag.test;
  if (q.org) out.org = (x) => (x.org_id || '') === q.org;
  if (q.scope) out.scope = (x) => (x.scope || '') === q.scope;
  if (q.cohort) out.cohort = (x) => (x.cohort_id || '') === q.cohort;
  if (q.reviewer) out.reviewer = (x) => (q.reviewer === 'none' ? x.reviewer?.state === 'none' : q.reviewer === 'fallback' ? x.reviewer?.state === 'fallback' : x.reviewer_id === q.reviewer);
  // حالة البطاقة (المرحلة 3): لكل صف له بطاقة في أي مرحلة، ومع «البطاقة» هي تفصيلها في «مراحل المبادرات»
  if (q.card && CARD_STATE_KEYS.includes(q.card)) out.card = (x) => x.card_state === q.card;
  if (q.ready && READY_BANDS[q.ready]) out.ready = (x) => inReadyBand(x.readiness, q.ready);
  if (q.waited && WAITED_DAYS[q.waited]) out.waited = (x) => x.waited_days != null && x.waited_days > WAITED_DAYS[q.waited];
  if (q.decided === 'none') out.decided = (x) => !x.decided;
  else if (q.decided === 'admin') out.decided = (x) => x.decided && x.decided_by === 'admin';
  else if (q.decided === 'advisor') out.decided = (x) => x.decided && !!x.decided_by && x.decided_by !== 'admin';
  if (q.q && match) out.q = match;
  return out;
}
/** skip: شرط أو قائمة شروط تُستثنى من العد @param {Record<string, (x: any) => boolean>} preds @param {any} x @param {string | string[]} [skip] */
export const passes = (preds, x, skip = '') => Object.entries(preds).every(([k, f]) => (Array.isArray(skip) ? skip.includes(k) : k === skip) || f(x));

/** العدادات الوجهية: المراحل بكل شرط إلا المرحلة، والأعلام بكل شرط إلا المرحلة والعلم (توحيد الفلاتر، الخطوة 2) */
// الأعلام تنبيهات على الصفحة كلها ضمن الفلاتر الأخرى (الجهة والنوع والبحث وحالة البطاقة…)، فلا تتغير بالمرحلة المختارة:
// «بطاقة معتمدة ولم تُقدَّم الوثيقة» تعدّ «البطاقة» و«الفصول» معًا ولو اختيرت إحداهما
// cards: تفصيل «البطاقة» بحالة البطاقة (card_state من cardStateKey، قرار المالك 2026-12-09) بغير شرطي المرحلة وحالة البطاقة،
// فيبقى مجموعه عدد «البطاقة» ولو صُفّيت القائمة بحالة واحدة منها.
// q: الاستعلام النظيف (listQuery). حالة البطاقة المختارة تحت «البطاقة» (نقر التفصيل في «مراحل المبادرات») تفصيلٌ داخل المرحلة،
// فلا تُنقص أعداد المراحل («البطاقة» نفسها تبقى مجموع تفصيلها، قرار التصور: إبقاء العدّ كما هو)؛ ومع مرحلة أخرى تبقى شرطًا وجهيًا
/** @param {any[]} rows @param {Record<string, (x: any) => boolean>} preds @param {{ stage?: string, card?: string }} [q] */
const FLAG_SKIP = Object.freeze(['stage', 'flag', 'turn']);
export function facetCounts(rows, preds, q = {}) {
  const stages = Object.fromEntries(INITIATIVE_STAGE_KEYS.map((k) => [k, 0]));
  const flags = Object.fromEntries(CAP_FLAGS.map((f) => [f.key, 0]));
  const cards = Object.fromEntries(CARD_STATE_KEYS.map((k) => [k, 0]));
  const turns = Object.fromEntries(TURN_KEYS.map((k) => [k, 0]));
  // المرحلة والعلم والخانة اختيار واحد في الرابط (view): كل منها يُعدّ بغير الآخر، فلا يُصفّر اختيارٌ عدّ غيره
  const stageSkip = q?.stage === 'card' && preds.card ? ['stage', 'turn', 'card'] : ['stage', 'turn'];
  for (const x of rows) {
    if (passes(preds, x, stageSkip) && x.initiative_stage in stages) stages[x.initiative_stage] += 1;
    if (x.initiative_stage === 'card' && x.card_state in cards && passes(preds, x, ['stage', 'turn', 'card'])) cards[x.card_state] += 1;
    if (x.turn in turns && passes(preds, x, FLAG_SKIP)) turns[x.turn] += 1;
    if (passes(preds, x, FLAG_SKIP)) for (const f of CAP_FLAGS) if (f.test(x)) flags[f.key] += 1;
  }
  return { stages, flags, cards, turns };
}

/** عدادات شريط العروض من عدادات الخادم: المراحل والأعلام بمفاتيحها، و«الكل» مجموع المراحل */
export function viewCounts(counts) {
  const s = counts?.stages || {}, f = counts?.flags || {};
  return { ...(counts?.turns || {}), ...s, ...f, all: Object.values(s).reduce((a, n) => a + (Number(n) || 0), 0) };
}

/** مفاتيح جسم الطلب المقبولة، تُقرأ من الرابط ومن الجسم */
export const LIST_KEYS = Object.freeze(['q', 'stage', 'flag', 'turn', 'card', 'org', 'scope', 'cohort', 'reviewer', 'ready', 'waited', 'decided', 'sort', 'group']);

// ── العروض القديمة بحالة صف الوثيقة (status) ──
// تقرؤها الشاشة حين يأتي الرد بلا عدادات الخادم (رد قديم أو محاكاة)، فتُصفّى في المتصفح كما كانت قبل المرحلة 1أ.
// طابور المراجعة أولًا، ثم ما قيد البناء، ثم «الكل» للمحفظة كاملة (تحليل لوحة الإدارة 2026-11-15)
export const EXPIRED_PRESET = { key: 'sponsor_expired', label: SPONSOR_EXPIRED_AR, test: (x) => x.sponsor_state === 'expired' };
// «بلا مراجع» (تصور صدق حالة المراجع، المرحلة 1): وثيقة مقدَّمة لا مستشار لها ولا مشرف افتراضي، بعدّادها في الشريط
export const NO_REVIEWER_PRESET = { key: NO_REVIEWER_VIEW, label: REVIEWER_STATE_AR.none, test: (x) => x.status === 'submitted' && x.reviewer?.state === 'none' };
export const CAP_PRESETS = [
  ...['submitted', 'accepted', 'returned', 'approved', 'draft'].map((k) => ({ key: k, label: STATUS_TITLES_ADMIN[k], test: (x) => x.status === k })),
  { key: 'all', label: 'الكل', test: () => true },
];
CAP_PRESETS.splice(CAP_PRESETS.findIndex((p) => p.key === 'accepted') + 1, 0, EXPIRED_PRESET);
CAP_PRESETS.splice(CAP_PRESETS.findIndex((p) => p.key === 'submitted') + 1, 0, NO_REVIEWER_PRESET);

// لجنة التحكيم (التصور 2026-12-06، المرحلة الثانية): عرض «اللجنة» يظهر وحده حين تكون في النطاق دفعة لجنتها مفعّلة
// (Capstones.jsx ← PanelBar). ليس في CAP_VIEWS فلا يتغير شريط العروض ولا عداداته لمن لا لجنة عنده
export const PANEL_PRESET = Object.freeze({ key: 'panel', label: 'لجنة التحكيم', kind: 'panel', states: PANEL_ITEM_STATES });
/** هل اللجنة في نطاق العرض؟ دفعة واحدة مصفّاة ولجنتها مفعّلة @param {string|null|undefined} cohort @param {any} panel */
export const panelInScope = (cohort, panel) => !!cohort && panel?.success === true && panel.settings?.enabled === true;
