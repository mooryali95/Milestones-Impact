// الصندوق الواحد في بوابة الخبير (قرار المالك 2026-12-13، «الصندوق الواحد بلا تكرار»): منطق خالص بلا واجهة ولا خادم.
// كل عمل ينتظر الخبير يظهر مرة واحدة ويُعدّ مرة واحدة، وكل نوع يؤخذ من مصدره الوحيد:
//   card/doc/final/team/reading  من xp.reviews (إجماليات الخادم counted من المرحلة 3، لا من المحمّل)
//   change                       (صفوفًا في طابور القرارات) طلبات تعديل البطاقة المعتمدة وتحديثات الوثيقة المعتمدة والتقييم الختامي المعاد، من صندوق الخادم (expertQueue)
//   rate                         التقديرات المنتظرة (toRate) ومعالم منجزة بلا تقييم بالمعيار (by_key.rubric) ومراجعة عدد الرحلة (by_key.sprint_review)
//   peer                         xp.peer-list (peerQueueView)، وbook أسئلة من مقاطع الكتاب (xp.questions)، وoffer العروض المعروضة (d.requests)
//   second                       طلبات الرأي الثاني المسندة (xp.second-opinions)، وpanel عمل التحكيم (xp.panel-calls وxp.panel-items، panelCount)
// صندوق الخادم لا يساهم إلا بما لا تحمله الحمولات الأخرى (INBOX_FROM_QUEUE)، فلا يُعدّ بند في مكانين.
import { INBOX_BLOCKING, itemLate } from '../../supabase/functions/leaders-api/expert-counts.js';
import { readingList } from '../../supabase/functions/leaders-api/model-review.js';
import { decisionQueue } from './xp-queue.js';
import { teamCounts } from './xp-team.js';

// ترتيب الشرائح: القرارات الحابسة أولًا ثم الردود ثم القراءة (بلا مهلة، فهي آخر الترتيب)
export const INBOX_KINDS = Object.freeze(['card', 'doc', 'final', 'team', 'change', 'f360', 'second', 'panel', 'peer', 'book', 'offer', 'rate', 'reading']);
// الأنواع التي كل بند فيها قرار يحبس مشاركًا: الجملة تقول «قرار» حين لا يُعدّ غيرها، و«بند» حين يختلط بها رأي أو رد أو تقدير
export const DECISION_KINDS = INBOX_BLOCKING;
// بنود صندوق الخادم التي لا مصدر لها غيره، ونوعها في الصندوق الواحد. غيرها له مصدره (xp.reviews أو الأقران أو العروض)
export const INBOX_FROM_QUEUE = Object.freeze({ card_reopen: 'change', core_update: 'change', final_returned: 'change', rubric: 'rate', sprint_review: 'rate' });
// شريحة الصندوق إلى نوع طابور «راجع» (QUEUE_KINDS)
export const INBOX_TO_QUEUE = Object.freeze({ card: 'gate', doc: 'doc', final: 'final', change: 'change', team: 'team' });
// الشرائح التي يعرضها قسم «راجع» داخل الصندوق
export const REVIEW_KINDS = Object.freeze(['card', 'doc', 'final', 'team', 'change', 'reading']);
// الأنواع التي يسردها قسم «قرارات تنتظرك»: عدد عنوانه مجموعها، وتحت شريحة نوع عددُ ذلك النوع وحده
export const DECISION_SECTION = Object.freeze(['card', 'doc', 'final', 'team', 'change']);

const num = (v) => (Number.isFinite(v) ? v : null);

/** بنود صندوق الخادم التي ينفرد بها (طلبات التعديل وتقييم المعيار)، بلا حساب الاختبار */
export function queueExtras(queue) {
  return (queue?.items || []).filter((x) => !x.is_test && INBOX_FROM_QUEUE[x.key])
    .map((x) => ({ ...x, inbox: INBOX_FROM_QUEUE[x.key] }));
}

/** أعداد شرائح «راجع» من حمولة xp.reviews: إجماليات الخادم إن وُجدت، وإلا المحمّل */
export function reviewKinds(d, now = Date.now()) {
  if (!d?.success) return null;
  // حساب الاختبار يُعرض بشارته ولا يُعدّ، في الختامي كغيره
  const finals = decisionQueue({ finals: d.team_finals || [] }, now).filter((r) => !r.test);
  const tc = teamCounts(d);
  const team = tc ? tc.toDecide : (d.team_items || []).filter((c) => c.can_decide).length;
  const extra = { card_reopen: num(d.card_reopens_counted), f360: num(d.f360_counted) ?? 0 };
  if (!d.advisor) return { card: 0, doc: 0, final: finals.length, team, reading: 0, core_update: num(d.core_updates_counted) ?? 0, ...extra };
  const { groups, gates } = readingList(d.items || [], undefined, 'oldest');
  return {
    card: num(d.gates_counted) ?? gates.filter((x) => !x.participants?.is_test).length,
    doc: num(d.capstones_counted) ?? (d.capstones || []).filter((x) => !x.participants?.is_test).length,
    final: finals.length,
    team,
    reading: num(d.read_counted) ?? groups.reduce((n, g) => n + g.items.length, 0),
    core_update: num(d.core_updates_counted) ?? 0,
    ...extra,
  };
}

/** متأخر طلبات التعديل التي لا تحمل حمولة xp.reviews متأخرها (خادم أقدم أو من ليس مستشارًا): من بنود الصندوق بمهلة نوعها، فلا يُعدّ مرتين */
export function changeLate(reviews, queue, now = Date.now()) {
  const known = { core_update: num(reviews?.core_updates_late_counted), card_reopen: num(reviews?.card_reopens_late_counted) };
  return queueExtras(queue).filter((x) => x.inbox === 'change' && known[x.key] == null && itemLate(x.key, x.since, now) > 0).length;
}

/** عدد ما يعرضه قسم القرارات تحت الشريحة: مجموع أنواعه، أو النوع المختار وحده */
export const sectionCount = (t, kind = '') => (DECISION_SECTION.includes(kind) ? t.by[kind] : DECISION_SECTION.reduce((n, k) => n + t.by[k], 0));

/** الرأي الثاني المتأخر: موعده قبل اليوم بتوقيت الرياض (كما يحسب الخادم متأخر التحكيم) */
export const riyadhToday = (now = Date.now()) => new Date(now + 3 * 36e5).toISOString().slice(0, 10);
export const secondLate = (items, now = Date.now()) => (items || []).filter((x) => x.due_date && String(x.due_date).slice(0, 10) < riyadhToday(now)).length;

/** العروض التي تنتهي خلال ست ساعات (الأقرب انتهاءً أولًا) وما بعدها: الأولى شريط فوق القرارات، والبقية تحتها */
export const OFFER_URGENT_MS = 6 * 36e5;
export function splitOffers(offers, now = Date.now()) {
  const end = (x) => { const t = Date.parse(x.expires_at || ''); return Number.isNaN(t) ? Infinity : t; };
  const sorted = [...(offers || [])].sort((a, b) => end(a) - end(b));
  return { urgent: sorted.filter((x) => end(x) - now <= OFFER_URGENT_MS), later: sorted.filter((x) => end(x) - now > OFFER_URGENT_MS) };
}

/**
 * العدّ الواحد للصندوق: الرأس و«يومك» وشرائح النوع تقرأ منه كلها.
 * @param {{ reviews?: any, queue?: any, peers?: number, books?: number, offers?: number, rate?: number, second?: number, panel?: number, late?: number, extraLate?: number, now?: number }} src
 * late: متأخر «راجع» (reviewTally)، وextraLate: متأخر الرأي الثاني والتحكيم بموعدهما. المتأخر في الرأس مجموعهما، فلا يقول «لا شيء متأخر» ومحكّم متأخر
 * blocking: ما يحبس مشاركًا وحده (INBOX_BLOCKING من expert-counts.js)، وهو ما تعدّه نظرة المشرف «يحبس مشاركًا» للنطاق نفسه
 * @returns {{ by: Record<string, number>, total: number, blocking: number, late: number, ready: boolean, decisionsOnly: boolean }}
 */
export function inboxTally({ reviews = null, queue = null, peers = 0, books = 0, offers = 0, rate = 0, second = 0, panel = 0, late = 0, extraLate = 0, now = Date.now() } = {}) {
  const rk = reviewKinds(reviews, now);
  const bk = queue?.by_key || {};
  const by = Object.fromEntries(INBOX_KINDS.map((k) => [k, 0]));
  if (rk) for (const k of ['card', 'doc', 'final', 'team', 'reading']) by[k] = rk[k];
  // تحديث الوثيقة المعتمدة: إجمالي xp.reviews حين تحمله (كما يعدّه reviewTally)، وإلا صندوق الخادم
  const core = rk && reviews?.core_updates_counted != null ? rk.core_update : (bk.core_update || 0);
  // طلب تعديل البطاقة: إجمالي xp.reviews منفصلًا حين يحمله (المرحلة 2)، وإلا صندوق الخادم. وقوائم 360 من xp.reviews وحده
  const reopen = rk && rk.card_reopen != null ? rk.card_reopen : (bk.card_reopen || 0);
  by.change = core + reopen + (bk.final_returned || 0);
  by.f360 = rk ? rk.f360 : 0;
  by.peer = peers || 0;
  by.book = books || 0;
  by.offer = offers || 0;
  by.rate = (rate || 0) + (bk.rubric || 0) + (bk.sprint_review || 0);
  by.second = second || 0;
  by.panel = panel || 0;
  const counted = INBOX_KINDS.filter((k) => k !== 'reading');
  const total = counted.reduce((n, k) => n + by[k], 0);
  const decisionsOnly = counted.every((k) => DECISION_KINDS.includes(k) || !by[k]);
  const blocking = INBOX_BLOCKING.reduce((n, k) => n + by[k], 0);
  return { by, total, blocking, late: (late || 0) + (extraLate || 0) + changeLate(reviews, queue, now), ready: !!rk, decisionsOnly, lateMixed: extraLate > 0 };
}

/** شرائح النوع: «الكل» بالإجمالي ثم كل نوع فيه عمل بعدده. المختار يبقى ولو صار صفرًا فلا تختفي شريحة تحت المؤشر */
// قوائم 360 تُعدّ في الإجمالي والحابس، وقسمها في «مشاركوك» (Advisor360) لا في الصندوق، فلا شريحة لها تفتح صندوقًا فارغًا
export const INBOX_NO_CHIP = Object.freeze(['f360']);
export function inboxChips(t, labels, selected = '') {
  const kinds = INBOX_KINDS.filter((k) => !INBOX_NO_CHIP.includes(k) && (t.by[k] > 0 || k === selected));
  return [['', `${labels.all} ${t.total}`], ...kinds.map((k) => [k, `${labels.kind[k]} ${t.by[k]}`])];
}
/** الشرائح و«الكل» بلا عدد: على الهاتف قاله عنوان الشاشة */
export const bareAll = (chips, labels) => [['', labels.all], ...chips.slice(1)];

/** هل يُعرض قسم من أقسام الصندوق تحت الشريحة المختارة؟ */
export function inboxShows(kind, part) {
  if (!kind) return true;
  if (part === 'reviews') return REVIEW_KINDS.includes(kind);
  return part === kind;
}

/**
 * ما يعرضه قسم القرارات تحت الشريحة: الطابور للبطاقات والوثائق والختامي وطلبات التعديل ومبادرات الفريق، والمجموعات لـ«قراءة».
 * شريحة «فريقي» بقرارك وحده (عددها عدده)، و«الكل» يعرض معها ما هو للاطلاع آخر القائمة
 * @returns {{ queue: boolean, teamDecideOnly: boolean, reading: boolean }}
 */
export function reviewParts(kind = '') {
  if (!kind) return { queue: true, teamDecideOnly: false, reading: true };
  return { queue: !!INBOX_TO_QUEUE[kind], teamDecideOnly: kind === 'team', reading: kind === 'reading' };
}

/**
 * عمل التحكيم المنتظر: دعوة تنتظر قبوله أو إقرار الموجز، وملخص مطلوب من الرئيس، وبنود مفتوحة لم يسلّمها.
 * المفتوح من رأس التقدم في الخادم (progress.open، على كل البنود لا الصفحة)، وبلا الحقل يُعدّ ما لم يُسلَّم
 * @param {any[]|null} calls رد xp.panel-calls @param {any} items رد xp.panel-items
 */
export const panelCount = (calls, items) => Object.values(panelParts(calls, items)).reduce((n, x) => n + x, 0);

/** أجزاء العدد نفسه: مبادرات لم يسلّم تقييمها، وترشيح ينتظر رده، وموجز ينتظر إقراره، وملخص على الرئيس (سطر المحكّم) */
export function panelParts(calls, items) {
  const list = calls || [];
  const p = items?.progress;
  return {
    open: p ? (Number.isFinite(p.open) ? p.open : Math.max(0, (p.total || 0) - (p.done || 0))) : 0,
    invites: list.filter((x) => x?.can?.accept_invite).length,
    acks: list.filter((x) => x?.can?.ack && !x.can.accept_invite).length,
    summaries: (items?.summaries || []).length,
  };
}

/** هل له عمل في لجنة التحكيم أصلًا (بنود أو ملخص أو عضوية أو ترشيح)، ولو أنجزه كله؟ دعوة مفتوحة للجميع ليست عملًا */
export const panelHas = (calls, items) => (items?.total || 0) > 0 || (items?.progress?.total || 0) > 0 || (items?.summaries || []).length > 0
  || (calls || []).some((x) => ['invited', 'accepted'].includes(x?.status));

/** هل قُرئت تكليفاته وجلسات دفعاته كلها ولا جلسة فيها؟ ما تعذّرت قراءته ليس فراغًا، وورقة الحضور تبقى أسبوعًا ولو أُغلقت الدفعة */
export const noDuties = ({ assignments, workshops }) => Array.isArray(assignments) && !!workshops?.success && Array.isArray(workshops.sessions) && !workshops.sessions.length;

/** محكّم فقط: لا خدمة له في الرحلة (idle من اللوحة، وfree من noDuties) ولا ينتظره شيء غير التحكيم، فصفحته بنوده وحدها بلا أقسام فارغة */
export const judgeOnly = ({ idle, free, supervisor, has, tally }) => !!idle && !!free && !supervisor && !!has && tally.total === tally.by.panel && !tally.by.reading;

/** بنود التحكيم التي تجاوزت موعدها، من رأس التقدم نفسه (progress.late، على كل البنود لا الصفحة) */
export const panelLate = (items) => Math.max(0, Number(items?.progress?.late) || 0);

/** مفتاح ثابت لكل بند، والحارس: لا يتكرر (مشارك، نوع) بين المصادر */
export function inboxKeys(list) {
  const seen = new Set();
  const dup = [];
  for (const x of list) {
    const k = `${x.inbox}:${x.key || ''}:${x.participant_id ?? x.id}`;
    if (seen.has(k)) dup.push(k); else seen.add(k);
  }
  return dup;
}
