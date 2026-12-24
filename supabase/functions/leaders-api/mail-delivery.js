// ════════════════════════════════════════════════════════════════
// تسليم البريد (تصور التنبيهات، المرحلة ج، 2026-12-24): الحالة، والعنوان المرتد، وسقف الشخص اليومي. منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// الحالات بأسمائها عند المزوّد (last_event)، وتسمياتها في DELIVERY_AR (mail-center.js). الفتح والضغط لا يُحفظان: يُكتبان «وصل».
export const DELIVERY_BAD = Object.freeze(['bounced', 'complained', 'suppressed']);
export const DELIVERY_OPEN = Object.freeze(['sent', 'queued', 'scheduled', 'delivery_delayed']);   // ما زالت تتغير فتُقرأ ثانية
export const storedDelivery = (ev) => (ev === 'opened' || ev === 'clicked' ? 'delivered' : ev ? String(ev).slice(0, 30) : null);
const conclusive = (e) => e.delivery === 'delivered' || DELIVERY_BAD.includes(e.delivery);

// ── إشعار المزوّد الفوري (webhook) ──
// ما يُطلب من المزوّد إرساله، وغيره يُتجاهل: الفتح والضغط لا يلزمان فلا يُطلبان
export const HOOK_EVENTS = Object.freeze(['email.delivered', 'email.bounced', 'email.complained', 'email.suppressed', 'email.delivery_delayed', 'email.failed']);
// الأقوى يغلب أيًّا كان ترتيب الوصول: الإشعارات قد تتأخر أو تتكرر
const RANK = ['unknown', 'queued', 'scheduled', 'sent', 'delivery_delayed', 'failed', 'delivered', 'suppressed', 'bounced', 'complained'];
/** الحالات التي تحل محلها هذه الحالة @param {string} delivery */
export const weakerThan = (delivery) => RANK.slice(0, Math.max(0, RANK.indexOf(delivery)));
/** الحالة ورقم الرسالة من جسم الإشعار، أو null لما لا يعنينا. ارتداد مؤقت (صندوق ممتلئ) لا يوقف العنوان، فيُكتب «فشل»
 * @param {any} ev @returns {{ id: string, delivery: string } | null} */
export function hookDelivery(ev) {
  const id = ev?.data?.email_id;
  if (!HOOK_EVENTS.includes(ev?.type) || typeof id !== 'string' || !id || id.length > 100) return null;
  const delivery = ev.type.slice('email.'.length);
  return { id, delivery: delivery === 'bounced' && ev.data.bounce?.type === 'Transient' ? 'failed' : delivery };
}
export const HOOK_SKEW_S = 300;
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
/** توقيع Svix: HMAC-SHA256 لـ«المعرّف.الوقت.الجسم»، ووقته في خمس دقائق. قد يحمل أكثر من توقيع أثناء تدوير السر
 * @param {string} secret @param {string} raw @param {Headers} headers */
export async function verifySvix(secret, raw, headers, now = Date.now()) {
  const id = headers.get('svix-id'), t = headers.get('svix-timestamp') || '', sigs = headers.get('svix-signature') || '';
  if (!secret || !id || !/^\d{1,12}$/.test(t) || Math.abs(now / 1000 - Number(t)) > HOOK_SKEW_S) return false;
  try {
    const key = await crypto.subtle.importKey('raw', bytes(secret.trim().replace(/^whsec_/, '')), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    const body = new TextEncoder().encode(`${id}.${t}.${raw}`);
    for (const s of sigs.split(' ').slice(0, 5)) {
      const [v, b64] = s.split(',');
      // crypto.subtle.verify يقارن بزمن ثابت
      if (v === 'v1' && b64 && await crypto.subtle.verify('HMAC', key, bytes(b64), body)) return true;
    }
  } catch { /* سر أو توقيع ليس base64 */ }
  return false;
}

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
