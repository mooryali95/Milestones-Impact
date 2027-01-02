// ما يُفعل بالمشارك من البحث نفسه، بحسب من عنده الكرة: عندنا فيُفتح قراره في الطابور، وعنده فيُرسل له تذكير.
// المصدر: الصندوق لما ينتظرنا، ومعاينة التذكير (admin.nudge-preview، قراءة فقط) لمن يصله التذكير الآن. ولا يُعرض تذكير لمن عندنا له قرار
import { openOnly, reviewQuery } from './review-flow.js';

/** أول المشاركين في النتائج: من يُسأل عنهم @param {any[]} hits */
export const askable = (hits) => hits.filter((h) => h.kind === 'participant').slice(0, 3).map((h) => h.id);

/** بنود الصندوق لكل مشارك من المسؤول عنهم @param {any} box @param {string[]} ids */
export function waitingFor(box, ids) {
  const out = new Map();
  for (const i of box?.success ? box.items || [] : []) {
    const id = [i.participant_id, i.id].find((x) => ids.includes(x));
    if (id) out.set(id, [...(out.get(id) || []), i]);
  }
  return out;
}

/** من يُسأل الخادم عن تذكيره: من لا قرار له عندنا، والصندوق مقروء كله. صندوق ناقص لا يُبنى عليه «ليس عندنا له شيء» */
export const nudgeable = (box, ids) => (box?.success && !box.skipped?.length && !box.capped?.length ? ids.filter((id) => !waitingFor(box, ids).has(id)) : []);

/** أسطر الأفعال تحت صف المشارك: ما ينتظر قرارنا (اثنان على الأكثر)، أو التذكير بخطوته */
export function actionsFor(h, { waits, steps, canWrite }) {
  const mine = (waits.get(h.id) || []).slice(0, 2);
  if (mine.length) return mine.map((i) => ({ kind: 'act', id: `${h.id}:${i.kind}:${i.id}`, of: h.title, title: `${canWrite ? 'راجع' : 'اعرض'}: ${i.kind_ar}`, sub: i.sub && i.sub !== i.kind_ar ? i.sub : '',
    to: openOnly(i) ? { ctx: 'leaders', tab: i.to?.tab, id: i.to?.id, query: i.to?.query } : { ctx: 'leaders', tab: 'review', query: reviewQuery(i) } }));
  const step = canWrite && steps?.get(h.id);
  return step !== undefined && step !== false ? [{ kind: 'act', id: `${h.id}:nudge`, of: h.title, title: 'أرسل تذكيرًا', sub: step || '', nudge: h.id }] : [];
}
