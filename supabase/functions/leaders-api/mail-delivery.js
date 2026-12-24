// ════════════════════════════════════════════════════════════════
// تسليم البريد (تصور التنبيهات، المرحلة ج، 2026-12-24): الحالة، والعنوان المرتد، وسقف الشخص اليومي. منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// الحالات بأسمائها عند المزوّد (last_event)، وتسمياتها في DELIVERY_AR (mail-center.js). الفتح والضغط لا يُحفظان: يُكتبان «وصل».
export const DELIVERY_BAD = Object.freeze(['bounced', 'complained', 'suppressed']);
export const DELIVERY_OPEN = Object.freeze(['sent', 'queued', 'scheduled', 'delivery_delayed']);   // ما زالت تتغير فتُقرأ ثانية
export const storedDelivery = (ev) => (ev === 'opened' || ev === 'clicked' ? 'delivered' : ev ? String(ev).slice(0, 30) : null);
const conclusive = (e) => e.delivery === 'delivered' || DELIVERY_BAD.includes(e.delivery);

/** هل العنوان موقوف: آخر رسالة حُسم أمرها ارتدّت، ولم تُعد الإدارة المحاولة بعدها. يعيد صفها أو null
 * @param {any[]} rows صفوف عنوان واحد من mail_events */
export function stoppedBy(rows = []) {
  const last = rows.filter(conclusive).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
  return last && last.delivery !== 'delivered' && !last.delivery_cleared_at ? last : null;
}

// ما لا يشمله السقف ولا يُحسب منه: الدخول والأمان والدفع والشهادة، والجلسات لأن لها موعدًا (أنواع mail-catalog.js)
export const CAP_EXEMPT = Object.freeze(['code', 'account-security', 'privacy-erasure', 'payment', 'essential-other', 'track-approved', 'closing', 'sessions']);
/** @param {{ mailType?: string | null, expiresAt?: string | null, attachments?: any[] }} m */
export const capApplies = ({ mailType = null, expiresAt = null, attachments = [] }) => !CAP_EXEMPT.includes(String(mailType)) && !expiresAt && !attachments.length;
/** ما يُحسب من سقف اليوم: ما خرج منه، وما ينتظر في الطابور بلا موعد @param {any[]} sent @param {any[]} waiting */
export const cappedCount = (sent = [], waiting = []) => sent.filter((e) => !CAP_EXEMPT.includes(String(e.mail_type))).length + waiting.filter((m) => !m.expires_at && !CAP_EXEMPT.includes(String(m.mail_type))).length;

export const STOP_AR = Object.freeze({
  bounced: 'بريده لا يستقبل، فوصله إشعار في المنصة وحده. أبلغه بنفسك.',
  capped: 'بلغ حد رسائله اليوم، فوصله إشعار في المنصة وحده.',
});
