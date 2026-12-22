// طابور «قرارات تنتظرك» في لوحة الخبير (تصور لوحة الخبير، المرحلة 1): منطق خالص بلا واجهة ولا خادم.
// طابور واحد لما يحبس المشارك حتى يقرر فيه الخبير: بطاقة المبادرة (gate)، ووثيقة المبادرة (doc)، والتقييم الختامي نائبًا (final).
// • المهلة من مصدرها الواحد INBOX_KINDS (صندوق الإدارة)، كما في «نظرة المشرف» (OVERVIEW_KINDS): لا رقم أيام في الشاشة.
//   النوع بلا مهلة في الصندوق (التقييم الختامي) يُعرض بعمره وحده، ولا يُقال متأخرًا.
// • نبرة حبة العمر مشتقة من مهلة النوع: «خطر» بعد تجاوزها (القاعدة نفسها في inbox.js وsupervisor-view.js: الأيام > المهلة)،
//   و«تحذير» إذا مضى نصفها، فلا عتبات ثابتة.
// • الترتيب قاعدة overviewOf: المتأخر أولًا بأيام تأخره، ثم الأقرب إلى مهلته، ثم الأقدم.
// • المرحلة 3 (الخادم): الترتيب ومهلته من queue-order.js الذي يقطع به الخادم صفحاته، فما تعرضه الشاشة هو ترتيب الخادم نفسه،
//   و«اعرض المزيد» يكمل من الخادم بعد المحمّل (mergeQueueMore)، والأعداد من إجماليات الخادم الدقيقة لا من المحمّل.
import { isGateModel } from '../../supabase/functions/leaders-api/model-review.js';
import { overdueAr, waitingAr } from '../../supabase/functions/leaders-api/supervisor-view.js';
import { slaOf } from '../../supabase/functions/leaders-api/expert-counts.js';
import { compareQueue, QUEUE_ORDERS, QUEUE_SLA, queueAge } from '../../supabase/functions/leaders-api/queue-order.js';
import { orgLabel, scopeLine, scopeTake } from '../../supabase/functions/leaders-api/person-scope.js';
import { waitDays } from './xp-triage.js';

// صفوف الدفعة الواحدة في الطابور، ثم «اعرض المزيد»
export const QUEUE_PAGE = 25;
// change: طلب تعديل ما اعتُمد (بطاقة أو وثيقة أو ختامي معاد) من صندوق الخادم، وقراره في ملف المشارك
// team: مبادرة من فريق دفعته (xp-team.js)، يقرّرها نائبًا أو يطّلع عليها
export const QUEUE_KINDS = ['gate', 'doc', 'final', 'change', 'team'];
// مهلة كل نوع بالأيام من INBOX_KINDS (عبر queue-order.js)، وnull لما لا مهلة له هناك
export { QUEUE_ORDERS, QUEUE_SLA };

/** عمر الانتظار ونبرته من تاريخ التسليم ومهلة النوع */
export function ageOf(at, sla, now = Date.now()) {
  const days = waitDays(at, now);
  const hasSla = Number.isFinite(sla) && days != null;
  const late = hasSla && days > sla ? days - sla : 0;
  const soon = hasSla && !late && sla > 0 && days * 2 >= sla;
  return {
    days, late, soon, left: hasSla ? sla - days : null,
    tone: late ? 'bad' : soon ? 'warn' : '',
    text: late ? overdueAr(late) : waitingAr(days),
  };
}

// test: حساب اختبار يُعرض بشارته ولا يُعدّ (C4)، وcohort: دفعته من الخادم للتجميع والتصفية، وscope: سطر «الجهة · الدفعة»
const row = (kind, x, id, now, extra = {}) => ({
  key: `${kind}:${id}`, kind, id, pid: x.participant_id,
  name: x.participants?.full_name || '', org: x.participants?.organization_name || '', scope: scopeLine(x, x.participants?.organization_name || ''), test: !!x.participants?.is_test, cohort: x.cohort_id || null,
  at: x.submitted_at || null, referred: x.referred || null, age: ageOf(x.submitted_at, QUEUE_SLA[kind], now), src: x, ...extra,
});

// صف طلب التعديل: مصدره بند صندوق الخادم ({ key, participant_id, name, org, text, since })، ومفتاحه من نوعه ومشاركه
const changeRow = (x, now) => ({
  key: `change:${x.key}:${x.participant_id}`, kind: 'change', id: `${x.key}:${x.participant_id}`, pid: x.participant_id,
  name: x.name || '', org: x.org || orgLabel(x), scope: scopeLine(x, x.org || ''), test: !!x.is_test, cohort: x.cohort_id || null, text: x.text || '',
  at: x.since || null, referred: null, age: ageOf(x.since, slaOf(x.key), now), src: x,
});

/** ترتيب الطابور (queue-order.js، مقارن الخادم نفسه): late المتأخر أولًا ثم الأقرب إلى مهلته ثم الأقدم (الافتراضي)،
 *  وdue ما لم يتأخر بعد بالأقرب إلى مهلته ثم المتأخر، وoldest الأقدم تسليمًا */
export function sortQueue(rows, order = 'late') {
  return [...rows].sort(compareQueue(order));
}

/**
 * الطابور من حمولة xp.reviews كما هي: البطاقات (gates من readingList)، والوثائق (capstones)، والتقييمات الختامية نائبًا (team_finals).
 * changes: طلبات التعديل من صندوق الخادم (queueExtras في xp-inbox.js)، صفوفًا في الطابور نفسه بمهلة نوعها من COUNT_KINDS.
 * team: مبادرات فريقه: ما يقرّره بين القرارات بعمره (بلا مهلة عليه)، وما يطّلع عليه آخر القائمة وخارج العدد.
 * @param {{ gates?: any[], caps?: any[], finals?: any[], changes?: any[], team?: any[] }} src
 */
export function decisionQueue({ gates = [], caps = [], finals = [], changes = [], team = [] } = {}, now = Date.now(), order = 'late') {
  const teamRow = (x) => row('team', x, x.participant_id, now, { viewOnly: !x.can_decide });
  return [...sortQueue([
    ...gates.map((x) => row('gate', x, x.id, now)),
    ...caps.map((x) => row('doc', x, x.participant_id, now, { revisions: x.revisions || 0 })),
    ...finals.map((x) => row('final', x, x.participant_id, now)),
    ...changes.map((x) => changeRow(x, now)),
    ...team.filter((x) => x.can_decide).map(teamRow),
  ], order), ...sortQueue(team.filter((x) => !x.can_decide).map(teamRow), 'oldest')];
}

/** البحث بالاسم أو الجهة، وشرائح النوع والدفعة و«المحال إليّ» و«متأخر» */
export function filterQueue(rows, { q = '', kind = '', ref = false, late = false, cohort = '' } = {}) {
  const term = String(q || '').trim().toLowerCase();
  return rows.filter((r) => (!kind || r.kind === kind) && (!cohort || r.cohort === cohort) && (!ref || !!r.referred) && (!late || r.age.late > 0)
    && (!term || String(r.name).toLowerCase().includes(term) || String(r.org).toLowerCase().includes(term) || String(r.scope || '').toLowerCase().includes(term)));
}

/**
 * الإجمالي الصادق لما يطابق الشرائح من أعداد الخادم (المرحلة 3)، أو null إن لم يُعرف (بحث بالاسم أو دفعة أو «المحال إليّ»:
 * لا عدد لها في الخادم، فيُقال المحمّل وحده). الأعداد بأصلها (مع حساب الاختبار) لأن الصفوف المعروضة تشمله بشارته.
 * finals: التقييمات الختامية نائبًا، وchanges: طلبات التعديل { total, late }، وteam: مبادرات الفريق، محمّلة كلها.
 */
export function queueTotalFor(d, { q = '', kind = '', ref = false, late = false, cohort = '' } = {}, finals = 0, changes = { total: 0, late: 0 }, team = 0) {
  if (!d || !Number.isFinite(d.gates_total) || !Number.isFinite(d.capstones_total) || String(q || '').trim() || ref || cohort) return null;
  const g = late ? d.gates_late : d.gates_total;
  const c = late ? d.capstones_late : d.capstones_total;
  if (!Number.isFinite(g) || !Number.isFinite(c)) return null;
  const f = late ? 0 : finals;
  const ch = late ? changes.late : changes.total;
  const t = late ? 0 : team;
  return kind === 'gate' ? g : kind === 'doc' ? c : kind === 'final' ? f : kind === 'change' ? ch : kind === 'team' ? t : g + c + f + ch + t;
}

/** إزاحة الصفحة التالية في الخادم: ما حُمِّل وما زال منتظرًا (المقضيّ خرج من طابور الخادم أيضًا) */
export function queueLoaded(d) {
  const gates = (d?.items || []).filter((x) => x.status === 'submitted' && isGateModel(x.learning_models?.key)).length;
  return gates + (d?.capstones || []).length;
}

// تداخل الصفحة التالية مع آخر المحمّل: ما قضى فيه غير الخبير (الفريق أو المشرف أو نافذة أخرى) يخرج من طابور الخادم فتتقدم
// الإزاحة على ما لم يُحمَّل بعد، فيسقط بند صامتًا. يُطلب من قبل آخر المحمّل بهذا القدر، والدمج يزيل المكرر (mergeQueueMore)
export const QUEUE_OVERLAP = 10;

/** إزاحة طلب الصفحة التالية من الخادم: المحمّل المنتظر ناقص التداخل */
export const queueNextOffset = (d) => Math.max(0, queueLoaded(d) - QUEUE_OVERLAP);

/** هل في الخادم بعد المحمّل؟ */
export const queueHasMore = (d) => !!d && Number.isFinite(d.queue_total) && queueLoaded(d) < d.queue_total;

/** الدفعة المختارة لم يصل كل طابورها: إجماليها من الخادم أكبر من المحمّل منها، فلا يُقال «لا شيء ينتظرك» @param {any} d حمولتها (narrowReviews) */
export const queueShort = (d, cohort = '') => !!cohort && queueHasMore(d);

/**
 * دمج صفحة طابور من الخادم (xp.reviews part = 'queue') في الحمولة: البطاقات والوثائق بلا تكرار، والأعداد والدفعات من الأحدث.
 * replace: صفحة أولى بترتيب جديد تحل محل الطابور المحمّل (القراءة و«آخر ما قُرئ» باقيان كما هما)
 */
export function mergeQueueMore(d, page, { replace = false } = {}) {
  if (!d || !page?.success) return d;
  const isQueueGate = (x) => x.status === 'submitted' && isGateModel(x.learning_models?.key);
  const keep = replace ? (d.items || []).filter((x) => !isQueueGate(x)) : (d.items || []);
  const seen = new Set(keep.map((x) => x.id));
  const caps = replace ? [] : (d.capstones || []);
  const capSeen = new Set(caps.map((x) => x.participant_id));
  const cohorts = new Map([...(d.cohorts || []), ...(page.cohorts || [])].map((c) => [c.id, c]));
  const { success: _s, advisor: _a, supervisor: _v, part: _p, items: newItems = [], capstones: newCaps = [], cohorts: _c, ...totals } = page;
  return {
    ...d, ...totals,
    items: [...keep, ...newItems.filter((x) => !seen.has(x.id))],
    capstones: [...caps, ...newCaps.filter((x) => !capSeen.has(x.participant_id))],
    cohorts: [...cohorts.values()],
  };
}

/** «التالي» بعد قرار في بطاقة: البطاقة التالية في الطابور كما يراه الخبير، ثم ما قبلها إن كانت الأخيرة */
export function nextCard(rows, key) {
  const i = rows.findIndex((r) => r.key === key);
  const cards = (list) => list.find((r) => r.kind === 'gate' && r.key !== key) || null;
  return i < 0 ? cards(rows) : cards(rows.slice(i + 1)) || cards(rows.slice(0, i));
}

/** البطاقة السابقة في الطابور قبل المفتوحة (K في الاختصارات)، دائريًا كـ nextCard */
export function prevCard(rows, key) {
  return nextCard([...rows].reverse(), key);
}

/** عدد ما يُعرض بعد «اعرض المزيد»: دفعة أخرى بحجم QUEUE_PAGE، والباقي */
export const morePage = (shown, total) => ({ page: Math.min(QUEUE_PAGE, Math.max(0, total - shown)), left: Math.max(0, total - shown) });

/**
 * الإخراج المحلي بعد قرار ناجح (لا قبله): التسليم يأخذ حالته الجديدة فيخرج من الطابور ومن «للقراءة» ويظهر في «آخر ما قُرئ»،
 * وتنقص الأعداد واحدًا، بلا إعادة جلب اللوحة كلها. فشل الطلب لا يمر من هنا، فيبقى الصف مكانه.
 * @param {any} d حمولة xp.reviews
 */
export function settleItem(d, id, patch = {}, now = new Date()) {
  return settleMany(d, [id], patch, now);
}

// الأعداد بعد إخراج تسليمات منتظرة محليًا: الإجمالي بأصله، وما يُعدّ لغير حساب الاختبار، والمتأخر لما تجاوز مهلته
function settledCounts(d, gone, now) {
  const dec = (n, k) => (Number.isFinite(n) ? Math.max(0, n - k) : n);
  const cards = gone.filter((x) => isGateModel(x.learning_models?.key));
  const reads = gone.filter((x) => !isGateModel(x.learning_models?.key));
  const live = (list) => list.filter((x) => !x.participants?.is_test).length;
  const late = (list) => list.filter((x) => queueAge(x.submitted_at, QUEUE_SLA.gate, now).late > 0);
  return {
    pending_total: dec(d.pending_total, gone.length), pending_shown: dec(d.pending_shown, gone.length), pending_counted: dec(d.pending_counted, live(gone)),
    gates_total: dec(d.gates_total, cards.length), gates_counted: dec(d.gates_counted, live(cards)),
    gates_late: dec(d.gates_late, late(cards).length), gates_late_counted: dec(d.gates_late_counted, live(late(cards))),
    queue_total: dec(d.queue_total, cards.length), queue_counted: dec(d.queue_counted, live(cards)),
    ...(d.scopes ? { scopes: scopeTake(d.scopes, [...cards.map((x) => ({ ...x, kind: 'card', late: queueAge(x.submitted_at, QUEUE_SLA.gate, now).late > 0, test: !!x.participants?.is_test })), ...reads.map((x) => ({ ...x, kind: 'reading', test: !!x.participants?.is_test }))]) } : {}),
    read_total: dec(d.read_total, reads.length), read_shown: dec(d.read_shown, reads.length), read_counted: dec(d.read_counted, live(reads)),
  };
}

/** الإخراج المحلي لعدة تسليمات معًا (قرار واحد أو «قرأتها كلها» بمعرّفات المعروض)، بالقاعدة نفسها */
export function settleMany(d, ids, patch = {}, now = new Date()) {
  if (!d?.items) return d;
  const want = new Set(ids || []);
  const gone = d.items.filter((x) => want.has(x.id) && x.status === 'submitted');
  if (!gone.length) return d;
  const goneIds = new Set(gone.map((x) => x.id));
  const done = gone.map((x) => ({ ...x, ...patch, reviewed_at: now.toISOString() }));
  const nowMs = now.getTime();
  return {
    ...d,
    // المقضيّ أول «آخر ما قُرئ»: الأحدث قرارًا أولًا كما يرتّبه الخادم
    items: [...d.items.filter((x) => !goneIds.has(x.id) && x.status === 'submitted'), ...done, ...d.items.filter((x) => !goneIds.has(x.id) && x.status !== 'submitted')],
    ...Object.fromEntries(Object.entries(settledCounts(d, gone, nowMs)).filter(([k]) => k in d)),
  };
}

/** إخراج وثيقة قُضي فيها (اعتماد أو إعادة) من الطابور محليًا بعد نجاح القرار، بلا إعادة جلب القائمة كلها */
export function settleDoc(d, pid, now = Date.now()) {
  const was = (d?.capstones || []).find((x) => x.participant_id === pid);
  if (!was) return d;
  const dec = (n, k = 1) => (Number.isFinite(n) ? Math.max(0, n - k) : n);
  const live = was.participants?.is_test ? 0 : 1;
  const late = queueAge(was.submitted_at, QUEUE_SLA.doc, now).late > 0 ? 1 : 0;
  const patch = { capstones_total: dec(d.capstones_total), capstones_counted: dec(d.capstones_counted, live), capstones_late: dec(d.capstones_late, late),
    capstones_late_counted: dec(d.capstones_late_counted, late && live), queue_total: dec(d.queue_total), queue_counted: dec(d.queue_counted, live),
    ...(d.scopes ? { scopes: scopeTake(d.scopes, [{ ...was, kind: 'doc', late: !!late, test: !live }]) } : {}) };
  return { ...d, capstones: d.capstones.filter((x) => x.participant_id !== pid), ...Object.fromEntries(Object.entries(patch).filter(([k]) => k in d)) };
}

// البحث والشرائح تظهر متى زاد الطابور عن شاشة واحدة تقريبًا: دونها ضجيج بلا فائدة
export const QUEUE_SEARCH_FROM = 6;

/** «مساحة القرار»: ما له صفحة قرار من طابور الخادم (xp.reviews part = 'queue')، البطاقات والوثائق بترتيب «صندوقك» نفسه */
export function workRows(d, now = Date.now()) {
  if (!d?.success) return [];
  return decisionQueue({ gates: (d.items || []).filter((x) => x.status === 'submitted' && isGateModel(x.learning_models?.key)), caps: d.capstones || [] }, now);
}

/** موضع بند في قائمة التنقل: رقمه وعددها والسابق والتالي (بلا دوران)، أو null لما ليس فيها */
export function workPos(rows, key) {
  const i = rows.findIndex((r) => r.key === key);
  return i < 0 ? null : { index: i + 1, total: rows.length, prev: rows[i - 1] || null, next: rows[i + 1] || null };
}

/**
 * ما قُرّر في هذه الزيارة، بمفتاح صفه: hold عند القرار (ونافذة التراجع)، وdone بعد حفظه، وdrop بالتراجع أو التعذّر.
 * hides: يُخفى من قراءة بدأت قبل الحفظ. وما بدأ بعده يحمل حال الخادم، فالمعاد الذي سُلّم ثانية يظهر
 */
export function createSettled() {
  const at = new Map();
  return {
    hold: (key) => { at.set(key, Infinity); },
    done: (key, now = Date.now()) => { at.set(key, now); },
    drop: (key) => { at.delete(key); },
    hides: (key, readAt) => at.has(key) && readAt <= at.get(key),
  };
}
