// ════════════════════════════════════════════════════════════════
// «ما الجديد في رحلتك»: بطاقة أسبوعية واحدة في مركز رسائل المشارك (تصور ضبط التنبيهات، المرحلة 4)
// ════════════════════════════════════════════════════════════════
// تُقرأ من مخزن الإشعارات القائم (participant_notifications) بلا جدول جديد ولا بريد ولا إشعار هاتف:
// ما كُتب في المنصة وحدها (emailed = false) في الأيام السبعة الأخيرة، سطر لكل نوع بعدّاده. لا شيء جديد: لا بطاقة.
export const DIGEST_DAYS = 7;
export const DIGEST_TEXT = Object.freeze({ title: 'ما الجديد في رحلتك', lead: 'خلاصة الأسبوع داخل المنصة', more: 'التفاصيل في الرسائل أدناه' });

/** @param {Array<{ title?: string, emailed?: boolean, created_at?: string, read_at?: string | null }>} items */
export function weeklyDigest(items = [], now = Date.now()) {
  const since = now - DIGEST_DAYS * 86400000;
  const groups = new Map();
  for (const i of items || []) {
    if (!i || i.emailed !== false || !i.title) continue;
    const at = Date.parse(String(i.created_at || ''));
    if (!(at >= since && at <= now)) continue;
    const g = groups.get(i.title) || { title: i.title, count: 0, unread: 0, last: 0 };
    g.count += 1; if (!i.read_at) g.unread += 1; g.last = Math.max(g.last, at);
    groups.set(i.title, g);
  }
  if (!groups.size) return null;
  const lines = [...groups.values()].sort((a, b) => b.last - a.last).map(({ title, count, unread }) => ({ title, count, unread }));
  return { lines, total: lines.reduce((n, l) => n + l.count, 0), fresh: lines.some((l) => l.unread > 0) };
}
