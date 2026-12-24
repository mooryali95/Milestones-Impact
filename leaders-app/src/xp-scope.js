// مرشح الدفعة في «صندوقك» (تصور صفحة الخبير، المرحلة 1): منطق خالص بلا واجهة ولا خادم.
// دفعة واحدة تُختار من شريط واحد وتبقى في العنوان (?cohort=، xp-route.js)، فتقصر كل نوع من العمل وعدده معه:
// • xp.reviews: القوائم بدفعة كل بند، والأعداد من توزيع الخادم (scopes) لا من المحمّل، فالعدد صادق ولو لم تُحمَّل الصفحات كلها.
// • صندوق الخادم والأقران والتقدير والتحكيم: بدفعة البند نفسه.
// • ما لا دفعة له (عروض الخدمة والرأي الثاني) «بنود مستقلة»: لا يدخل دفعة، ويقال كم بقي خارجها فلا يغيب عمل بصمت.
import { cohortsIn, inCohort, scopeCounts, scopeSum } from '../../supabase/functions/leaders-api/person-scope.js';

// أعداد xp.reviews التي تتبع الدفعة، ومصدر كلٍّ في التوزيع
const COUNTS = Object.freeze({
  gates_total: 'card_all', gates_counted: 'card', gates_late: 'card_late_all', gates_late_counted: 'card_late',
  capstones_total: 'doc_all', capstones_counted: 'doc', capstones_late: 'doc_late_all', capstones_late_counted: 'doc_late',
  read_total: 'reading_all', read_shown: '', read_counted: 'reading', to_decide: 'team',
  core_updates_counted: 'core_update', core_updates_late_counted: 'core_update_late',
  card_reopens_counted: 'card_reopen', card_reopens_late_counted: 'card_reopen_late',
  f360_counted: 'f360', f360_late_counted: 'f360_late',
});

/** تعذّرت قراءة مواضع البنود في أي حمولة (scope_error من الخادم): لا يُصفّى بالدفعة، ويُعرض كل العمل ومعه XP_SCOPE_AR.failed */
export const scopeFailed = (...src) => src.some((x) => !!x?.scope_error);

/** حمولة xp.reviews لدفعة واحدة: قوائمها وأعدادها. بلا دفعة، أو حين تعذّرت المواضع، تعود كما هي. وبلا توزيع (خادم أقدم) يُعدّ المحمّل وحده */
export function narrowReviews(d, cohort = '') {
  if (!d?.success || !cohort || d.scope_error) return d;
  const mine = (list) => (list || []).filter((x) => inCohort(x, cohort));
  const out = { ...d, items: mine(d.items), capstones: mine(d.capstones), team_items: mine(d.team_items), team_finals: mine(d.team_finals) };
  const sum = (f) => (d.scopes ? scopeSum(d.scopes, f, cohort) : undefined);
  for (const [k, f] of Object.entries(COUNTS)) if (k in d) out[k] = f ? sum(f) : undefined;
  if ('to_read' in d) out.to_read = out.team_items.filter((x) => !x.can_decide && !x.participants?.is_test).length;
  if (!d.scopes && 'to_decide' in d) out.to_decide = out.team_items.filter((x) => x.can_decide && !x.participants?.is_test).length;
  if (d.scopes) {
    out.queue_total = sum('card_all') + sum('doc_all');
    out.queue_counted = sum('card') + sum('doc');
    out.pending_total = sum('card_all') + sum('reading_all');
    out.pending_counted = sum('card') + sum('reading');
  } else for (const k of ['queue_total', 'queue_counted', 'pending_total', 'pending_counted']) delete out[k];
  return out;
}

/** صندوق الخادم لدفعة واحدة، وعدّه بمفتاح البند من بنودها (كما يعدّه expertQueue: بلا حساب الاختبار) */
export function narrowQueue(queue, cohort = '') {
  if (!queue || !cohort || queue.scope_error) return queue;
  const items = (queue.items || []).filter((x) => inCohort(x, cohort));
  const by_key = {};
  for (const x of items) if (!x.is_test) by_key[x.key] = (by_key[x.key] || 0) + (x.n || 1);
  return { ...queue, items, by_key, raters: cohort.startsWith('org:') ? 0 : queue.raters_by ? queue.raters_by[cohort] || 0 : 0 };
}

/** عمل التحكيم لدفعة: { n, late } من أعداد كل دفعة (panelCohorts)، وبلا دفعة عدده كله */
export const narrowPanel = (p, cohort = '') => {
  if (!cohort) return { n: p?.n || 0, late: p?.late || 0 };
  const c = (p?.cohorts || []).find((x) => x.id === cohort);
  return { n: c?.n || 0, late: c?.late || 0 };
};

/** عدد عمل التحكيم ومتأخره لكل دفعة: بنودها المفتوحة من الخادم، ودعواتها وموجزها وملخصاتها، بأجزاء panelParts نفسها */
export function panelCohorts(calls, d) {
  const m = new Map();
  const at = (id, name) => { if (!m.has(id)) m.set(id, { id, name: name || '', n: 0, late: 0 }); return m.get(id); };
  for (const c of d?.cohorts || []) { const x = at(c.id, c.name); x.n += c.open || 0; x.late += c.late || 0; }
  for (const s of d?.summaries || []) if (s.cohort_id) at(s.cohort_id, s.cohort).n += 1;
  for (const c of calls || []) if (c.cohort_id && (c.can?.accept_invite || c.can?.ack)) at(c.cohort_id, c.cohort).n += 1;
  return [...m.values()];
}

/** الدفعات التي له فيها عمل من أي نوع، لشريط «الدفعة»: الشريط يظهر حين تزيد على واحدة أو تكون إحداها مختارة
 * @param {{ reviews?: any, queue?: any, peers?: any[], rate?: any[], panel?: any[] }} [src] */
export function inboxCohorts({ reviews = null, queue = null, peers = [], books = [], rate = [], panel = [] } = {}) {
  const at = (x) => ({ cohort_id: x.id, cohort_name: x.name });
  return cohortsIn((reviews?.cohorts || []).map(at), queue?.items || [], peers, books, rate, panel.filter((x) => x.n > 0).map(at));
}

/**
 * عمل الخبير كله موزعًا على الجهات والدفعات، والمستقل وحده: مجموعه هو إجمالي الصندوق (inboxTally.total) دائمًا.
 * التحكيم والرأي الثاني وعروض الخدمة لا تُذكر لها جهة، فهي بنود مستقلة
 * @param {{ reviews?: any, queue?: any, peers?: any[], books?: any[], rate?: any[], offers?: number, second?: number, panel?: number }} [src]
 */
export function inboxScopes({ reviews = null, queue = null, peers = [], books = [], rate = [], offers = 0, second = 0, panel = 0 } = {}) {
  const only = (reviews?.scopes || []).map((s) => ({ ...s }));
  // طلبات التعديل من xp.reviews حين يعدّها، وإلا من صندوق الخادم (كما في inboxTally)
  const has = (k) => Number.isFinite(reviews?.[k]);
  const from = (queue?.items || []).filter((x) => !x.is_test && (x.key === 'final_returned' || x.key === 'rubric'
    || (x.key === 'core_update' && !has('core_updates_counted')) || (x.key === 'card_reopen' && !has('card_reopens_counted'))));
  const rows = [
    ...from.map((x) => ({ ...x, kind: x.key, n: x.n || 1 })),
    ...peers.map((x) => ({ ...x, kind: 'peer', n: x.pending || 0 })),
    ...books.map((x) => ({ ...x, kind: 'book', n: 1 })),
    ...rate.map((x) => ({ ...x, kind: 'rate', n: 1 })),
    ...Object.entries({ offer: offers, second, panel }).filter(([, n]) => n > 0).map(([kind, n]) => ({ independent: true, kind, n })),
  ];
  return [...only, ...scopeCounts(rows)];
}
/** حقول التوزيع التي يجمعها الإجمالي (بلا «للقراءة»، كما في inboxTally) */
export const INBOX_SCOPE_FIELDS = Object.freeze(['card', 'doc', 'final', 'team', 'core_update', 'card_reopen', 'f360', 'final_returned', 'rubric', 'sprint_review', 'peer', 'book', 'rate', 'offer', 'second', 'panel']);
