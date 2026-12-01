// ════════════════════════════════════════════════════════════════
// «ما الجديد في رحلتك»: بطاقة أسبوعية واحدة في مركز رسائل المشارك (تصور ضبط التنبيهات، المرحلة 4)
// ════════════════════════════════════════════════════════════════
// تُقرأ من مخزن الإشعارات القائم (participant_notifications) بلا جدول جديد ولا بريد ولا إشعار هاتف:
// ما كُتب في المنصة وحدها (emailed = false) في الأيام السبعة الأخيرة، سطر لكل نوع بعدّاده. لا شيء جديد: لا بطاقة.
export const DIGEST_DAYS = 7;
// النصوص من MESSAGES_TEXT.digest في labels.js (مصدر واحد)، وتبقى DIGEST_TEXT اسمًا لها
import { MESSAGES_TEXT } from './labels.js';
export const DIGEST_TEXT = MESSAGES_TEXT.digest;
// سقف الأسطر حتى لا تطول البطاقة على الهاتف، والباقي سطر «وغيرها» بعدده
export const DIGEST_MAX_LINES = 5;

// العدّ من آخر مئة رسالة في المركز (LIMIT في messages.ts)، وهو كافٍ لأسبوع؛ وما ينتظر فعلًا (exclude) لا يُكرر هنا
/** @param {Array<{ id?: string, title?: string, emailed?: boolean, created_at?: string, read_at?: string | null }>} items */
export function weeklyDigest(items = [], now = Date.now(), exclude = new Set()) {
  const since = now - DIGEST_DAYS * 86400000;
  const groups = new Map();
  for (const i of items || []) {
    if (!i || i.emailed !== false || !i.title || (i.id && exclude.has(i.id))) continue;
    const at = Date.parse(String(i.created_at || ''));
    if (!(at >= since && at <= now)) continue;
    const g = groups.get(i.title) || { title: i.title, count: 0, unread: 0, last: 0 };
    g.count += 1; if (!i.read_at) g.unread += 1; g.last = Math.max(g.last, at);
    groups.set(i.title, g);
  }
  if (!groups.size) return null;
  const all = [...groups.values()].sort((a, b) => b.last - a.last).map(({ title, count, unread }) => ({ title, count, unread }));
  const lines = all.slice(0, DIGEST_MAX_LINES), rest = all.slice(DIGEST_MAX_LINES);
  return { lines, more: rest.reduce((n, l) => n + l.count, 0), total: all.reduce((n, l) => n + l.count, 0), fresh: all.some((l) => l.unread > 0) };
}
