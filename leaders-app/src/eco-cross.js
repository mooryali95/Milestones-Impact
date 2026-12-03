// ════════════════════════════════════════════════════════════════
// المنظومة في تطبيق القادة: العبور إلى أداة بتذكرة (محض، بلا واجهة)
// ════════════════════════════════════════════════════════════════
// بمواصفة الأدوات نفسها (SSPDF/src/lib/ecoHub.js · hubCross): التبويب يُفتح مع الضغطة نفسها فلا يحجبه المتصفح ويُرسم فيه
// إطار العبور، ثم تُطلب التذكرة بجلسة المشارك من عميل التطبيق (api.js · call) ويُوجَّه التبويب إليها في جزء الرابط بعد #
// فلا تصل خادمًا. عند الفشل يُغلق التبويب وتُعرض جملة واحدة.
import { call } from './api.js';
import { paintEcoTab } from './eco-frame.js';

export const ECO_CROSSING = 'جارٍ العبور';
export const ECO_CROSS_FAIL = 'تعذّر العبور الآن، حاول بعد قليل';
// مهلة كل محاولة 4 ثوانٍ. ثلاث محاولات على الأكثر عند انقطاع الشبكة أو المهلة أو 500/502/503، بتراجع 300 ثم 900 مللي ثانية.
export const ECO_TICKET_TIMEOUT = 4000;
export const ECO_TICKET_TRIES = 3;
export const ECO_TICKET_BACKOFF = [300, 900];
const RETRY_ON = [500, 502, 503];
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

// يعيد رد التذكرة الناجح أو null. الإعادة هنا وحدها: ميزانية صفر تمنع إعادة العميل الداخلية فلا تتضاعف المحاولات.
// رفض الخادم بجوابه (جلسة منتهية، غير مستحق) ليس عطلًا فلا يُعاد
export async function ecoTicket(app, { ask = call, sleep = wait } = {}) {
  for (let i = 0; ; i += 1) {
    let status = 0;
    const r = await Promise.resolve()
      .then(() => ask('eco.ticket', { app }, { net: { timeout: ECO_TICKET_TIMEOUT, budget: 0 }, seen: (s) => { status = s; } }))
      .catch(() => null);
    if (r?.success && r.ticket) return r;
    const again = !r || r.code === 'network' || RETRY_ON.includes(status);
    if (!again || i >= ECO_TICKET_TRIES - 1) return null;
    await sleep(ECO_TICKET_BACKOFF[Math.min(i, ECO_TICKET_BACKOFF.length - 1)]);
  }
}

export async function ecoCross(tool, { win = window, ...opts } = {}) {
  const tab = win.open('', '_blank');
  paintEcoTab(tab);
  const r = await ecoTicket(tool.key, opts);
  if (!r) {
    try { tab?.close(); } catch { /* تبويب محجوب */ }
    return { ok: false, message: ECO_CROSS_FAIL };
  }
  const to = `${String(r.url || tool.url).replace(/\/+$/, '')}/#eco=${r.ticket}`;
  if (tab) { try { tab.opener = null; } catch { /* يكفي التوجيه */ } tab.location.replace(to); } else win.location.assign(to);
  return { ok: true };
}
