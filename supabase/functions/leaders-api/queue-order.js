// ════════════════════════════════════════════════════════════════
// ترتيب طابور «قرارات تنتظرك» وترقيمه (تصور لوحة الخبير، المرحلة 3: الخادم). منطق خالص يشترك فيه الخادم (advisor.ts reviews)
// والواجهة (xp-queue.js)، فلا يختلف ترتيب الصفحة التي يقطعها الخادم عن ترتيب ما تعرضه الشاشة.
// ════════════════════════════════════════════════════════════════
// • المهلة من مصدرها الواحد COUNT_KINDS (expert-counts.js): البطاقة model_gate والوثيقة capstone، والتقييم الختامي بلا مهلة.
// • الأيام صحيحة (floor) كما في waitDays، والمتأخر ما زادت أيامه على المهلة (القاعدة نفسها في inbox.js وsupervisor-view.js).
// • ثلاثة ترتيبات:
//     late    المتأخر أولًا بأيام تأخره، ثم الأقرب إلى مهلته، ثم الأقدم (قاعدة overviewOf، الافتراضي)
//     due     ما لم يتأخر بعد أولًا بالأقرب إلى مهلته (ما يمكن إنقاذه)، ثم المتأخر بأيام تأخره
//     oldest  الأقدم تسليمًا أولًا أيًا كان نوعه
// • في كل ترتيب يأتي داخل النوع الواحد وداخل «متأخر/لم يتأخر» بالأقدم تسليمًا أولًا. لذلك يقرأ الخادم كل قسم بترتيب
//   submitted_at تصاعديًا بحد offset+limit، ويدمج الأقسام بالمقارن نفسه (mergeQueuePage) فتصح الصفحة بلا قراءة الكل.
import { COUNT_KINDS } from './expert-counts.js';

export const QUEUE_ORDERS = Object.freeze(['late', 'due', 'oldest']);
// المهل من جدول أعداد الخبير الواحد (expert-counts.js)، فيتفق الطابور ورأس اللوحة ونظرة المشرف
export const QUEUE_SLA = Object.freeze({ gate: COUNT_KINDS.model_gate.sla, doc: COUNT_KINDS.capstone.sla, final: COUNT_KINDS.final.sla });
// حجم صفحة الخادم: يُحمَّل ما يكفي صفحات عرض عدة (QUEUE_PAGE في الواجهة)، ثم يُطلب ما بعده عند «اعرض المزيد»
export const XP_QUEUE_FETCH = 100;
// أبعد إزاحة تُقبل: الطابور يُقرأ من أوله إلى الإزاحة في كل قسم، فلا تُطلب صفحات بلا حد
export const XP_QUEUE_MAX_OFFSET = 5000;
const DAY = 864e5;

export const queueOrder = (o) => (QUEUE_ORDERS.includes(o) ? o : 'late');

/** أيام الانتظار الصحيحة منذ at، أو null */
export function queueDays(at, now = Date.now()) {
  const t = Date.parse(at || '');
  return Number.isNaN(t) ? null : Math.max(0, Math.floor((now - t) / DAY));
}

/** عمر البند بالنسبة إلى مهلة نوعه: { days, late, left } */
export function queueAge(at, sla, now = Date.now()) {
  const days = queueDays(at, now);
  const hasSla = Number.isFinite(sla) && days != null;
  const late = hasSla && days > sla ? days - sla : 0;
  return { days, late, left: hasSla ? sla - days : null };
}

/** آخر ساعة تسليم يُعدّ بها البند متأخرًا الآن: submitted_at <= هذه الساعة ⇔ أيامه > المهلة */
export function lateCutoff(sla, now = Date.now()) {
  return new Date(now - (sla + 1) * DAY).toISOString();
}

const at = (r) => String(r.at || '');
const tail = (a, b) => (b.age.days ?? -1) - (a.age.days ?? -1) || (at(a) && at(b) ? at(a).localeCompare(at(b)) : at(a) ? -1 : at(b) ? 1 : 0)
  || String(a.name || '').localeCompare(String(b.name || ''), 'ar') || String(a.key || '').localeCompare(String(b.key || ''));

/** مقارن الطابور بالترتيب المطلوب. r: { age: { days, late, left }, at, name, key } */
export function compareQueue(order = 'late') {
  const left = (r) => (r.age.left == null ? Infinity : r.age.left);
  const isLate = (r) => (r.age.late > 0 ? 1 : 0);
  if (order === 'oldest') return (a, b) => (at(a) && at(b) ? at(a).localeCompare(at(b)) : at(a) ? -1 : at(b) ? 1 : 0) || tail(a, b);
  if (order === 'due') return (a, b) => isLate(a) - isLate(b) || left(a) - left(b) || b.age.late - a.age.late || tail(a, b);
  return (a, b) => isLate(b) - isLate(a) || b.age.late - a.age.late || left(a) - left(b) || tail(a, b);
}

/**
 * صفحة الطابور من أقسام مرتبة كل منها بالأقدم تسليمًا أولًا (القسم: نوع واحد ومتأخره أو غير متأخره).
 * parts: [{ kind, rows: [{ key, at, name, ... }] }]. يعيد الصفوف المختارة بترتيبها مع نوعها وعمرها.
 */
export function mergeQueuePage(parts, { order = 'late', offset = 0, limit = XP_QUEUE_FETCH, now = Date.now() } = {}) {
  const all = [];
  for (const p of parts || []) for (const r of p.rows || []) all.push({ ...r, kind: p.kind, age: queueAge(r.at, QUEUE_SLA[p.kind], now) });
  return all.sort(compareQueue(queueOrder(order))).slice(offset, offset + limit);
}
