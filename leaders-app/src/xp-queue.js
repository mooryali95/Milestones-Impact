// طابور «قرارات تنتظرك» في لوحة الخبير (تصور لوحة الخبير، المرحلة 1): منطق خالص بلا واجهة ولا خادم.
// طابور واحد لما يحبس المشارك حتى يقرر فيه الخبير: بطاقة المبادرة (gate)، ووثيقة المبادرة (doc)، والتقييم الختامي نائبًا (final).
// • المهلة من مصدرها الواحد INBOX_KINDS (صندوق الإدارة)، كما في «نظرة المشرف» (OVERVIEW_KINDS): لا رقم أيام في الشاشة.
//   النوع بلا مهلة في الصندوق (التقييم الختامي) يُعرض بعمره وحده، ولا يُقال متأخرًا.
// • نبرة حبة العمر مشتقة من مهلة النوع: «خطر» بعد تجاوزها (القاعدة نفسها في inbox.js وsupervisor-view.js: الأيام > المهلة)،
//   و«تحذير» إذا مضى نصفها، فلا عتبات ثابتة.
// • الترتيب قاعدة overviewOf: المتأخر أولًا بأيام تأخره، ثم الأقرب إلى مهلته، ثم الأقدم.
import { INBOX_KINDS } from '../../supabase/functions/leaders-api/inbox.js';
import { overdueAr, waitingAr } from '../../supabase/functions/leaders-api/supervisor-view.js';
import { waitDays } from './xp-triage.js';

// صفوف الدفعة الواحدة في الطابور، ثم «اعرض المزيد»
export const QUEUE_PAGE = 25;
export const QUEUE_KINDS = ['gate', 'doc', 'final'];
// مهلة كل نوع بالأيام من INBOX_KINDS، وnull لما لا مهلة له هناك
export const QUEUE_SLA = Object.freeze({ gate: INBOX_KINDS.model_gate.sla, doc: INBOX_KINDS.capstone.sla, final: null });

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

const row = (kind, x, id, now, extra = {}) => ({
  key: `${kind}:${id}`, kind, id, pid: x.participant_id,
  name: x.participants?.full_name || '', org: x.participants?.organization_name || '',
  at: x.submitted_at || null, referred: x.referred || null, age: ageOf(x.submitted_at, QUEUE_SLA[kind], now), src: x, ...extra,
});

/** ترتيب الطابور: المتأخر أولًا بأيام تأخره، ثم الأقرب إلى مهلته (ما لا مهلة له بعده)، ثم الأقدم، ثم الاسم */
export function sortQueue(rows) {
  const left = (r) => (r.age.left == null ? Infinity : r.age.left);
  return [...rows].sort((a, b) => (b.age.late > 0) - (a.age.late > 0) || b.age.late - a.age.late || left(a) - left(b)
    || (b.age.days ?? -1) - (a.age.days ?? -1) || String(a.name).localeCompare(String(b.name), 'ar'));
}

/**
 * الطابور من حمولة xp.reviews كما هي: البطاقات (gates من readingList)، والوثائق (capstones)، والتقييمات الختامية نائبًا (team_finals).
 * @param {{ gates?: any[], caps?: any[], finals?: any[] }} src
 */
export function decisionQueue({ gates = [], caps = [], finals = [] } = {}, now = Date.now()) {
  return sortQueue([
    ...gates.map((x) => row('gate', x, x.id, now)),
    ...caps.map((x) => row('doc', x, x.participant_id, now, { revisions: x.revisions || 0 })),
    ...finals.map((x) => row('final', x, x.participant_id, now)),
  ]);
}

/** البحث بالاسم أو الجهة، وشرائح النوع و«المحال إليّ» و«متأخر» */
export function filterQueue(rows, { q = '', kind = '', ref = false, late = false } = {}) {
  const term = String(q || '').trim().toLowerCase();
  return rows.filter((r) => (!kind || r.kind === kind) && (!ref || !!r.referred) && (!late || r.age.late > 0)
    && (!term || String(r.name).toLowerCase().includes(term) || String(r.org).toLowerCase().includes(term)));
}

/** «التالي» بعد قرار في بطاقة: البطاقة التالية في الطابور كما يراه الخبير، ثم ما قبلها إن كانت الأخيرة */
export function nextCard(rows, key) {
  const i = rows.findIndex((r) => r.key === key);
  const cards = (list) => list.find((r) => r.kind === 'gate' && r.key !== key) || null;
  return i < 0 ? cards(rows) : cards(rows.slice(i + 1)) || cards(rows.slice(0, i));
}

/** عدد ما يُعرض بعد «اعرض المزيد»: دفعة أخرى بحجم QUEUE_PAGE، والباقي */
export const morePage = (shown, total) => ({ page: Math.min(QUEUE_PAGE, Math.max(0, total - shown)), left: Math.max(0, total - shown) });

/**
 * الإخراج المحلي بعد قرار ناجح (لا قبله): التسليم يأخذ حالته الجديدة فيخرج من الطابور ومن «للقراءة» ويظهر في «آخر ما قُرئ»،
 * وتنقص الأعداد واحدًا، بلا إعادة جلب اللوحة كلها. فشل الطلب لا يمر من هنا، فيبقى الصف مكانه.
 * @param {any} d حمولة xp.reviews
 */
export function settleItem(d, id, patch = {}, now = new Date()) {
  if (!d?.items) return d;
  const was = d.items.find((x) => x.id === id);
  if (!was || was.status !== 'submitted') return d;
  const dec = (n) => (Number.isFinite(n) ? Math.max(0, n - 1) : n);
  const done = { ...was, ...patch, reviewed_at: now.toISOString() };
  return {
    ...d,
    // المقضيّ أول «آخر ما قُرئ»: الأحدث قرارًا أولًا كما يرتّبه الخادم
    items: [...d.items.filter((x) => x.id !== id && x.status === 'submitted'), done, ...d.items.filter((x) => x.id !== id && x.status !== 'submitted')],
    pending_total: dec(d.pending_total), pending_shown: dec(d.pending_shown), pending_counted: dec(d.pending_counted),
  };
}

// البحث والشرائح تظهر متى زاد الطابور عن شاشة واحدة تقريبًا: دونها ضجيج بلا فائدة
export const QUEUE_SEARCH_FROM = 6;
