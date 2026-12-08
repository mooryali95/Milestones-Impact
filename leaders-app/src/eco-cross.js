// ════════════════════════════════════════════════════════════════
// المنظومة في تطبيق القادة: العبور إلى أداة بتذكرة (محض، بلا واجهة)
// ════════════════════════════════════════════════════════════════
// بمواصفة الأدوات نفسها (SSPDF/src/lib/ecoHub.js · hubCross): التبويب يُفتح مع الضغطة نفسها فلا يحجبه المتصفح ويُرسم فيه
// إطار العبور، ثم تُطلب التذكرة بجلسة المشارك من عميل التطبيق (api.js · call) ويُوجَّه التبويب إليها في جزء الرابط بعد #
// فلا تصل خادمًا. عند الفشل يُغلق التبويب وتُعرض جملة واحدة: جملة الخادم إن أجاب برفض، وإلا الجملة العامة.
import { call } from './api.js';
import { paintEcoTab } from './eco-frame.js';

export const ECO_CROSSING = 'جارٍ العبور';
export const ECO_CROSS_FAIL = 'لم يكتمل العبور، أعد المحاولة بعد لحظة';
// مهلة كل محاولة 4 ثوانٍ. ثلاث محاولات على الأكثر عند انقطاع الشبكة أو المهلة أو 500/502/503، بتراجع 300 ثم 900 مللي ثانية.
export const ECO_TICKET_TIMEOUT = 4000;
export const ECO_TICKET_TRIES = 3;
export const ECO_TICKET_BACKOFF = [300, 900];
const RETRY_ON = [500, 502, 503];
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

// الإعادة هنا وحدها: ميزانية صفر تمنع إعادة العميل الداخلية فلا تتضاعف المحاولات.
// رفض الخادم بجوابه (جلسة منتهية، غير مستحق، محاولات كثيرة) ليس عطلًا فلا يُعاد، وجملته تُحفظ في why ليراها المستخدم.
// انقطاع الشبكة والمهلة وعطل الخادم بلا جملة (why فارغة)، فتُعرض الجملة العامة
async function ticketAnswer(app, { ask = call, sleep = wait } = {}) {
  for (let i = 0; ; i += 1) {
    let status = 0;
    const r = await Promise.resolve()
      .then(() => ask('eco.ticket', { app }, { net: { timeout: ECO_TICKET_TIMEOUT, budget: 0 }, seen: (s) => { status = s; } }))
      .catch(() => null);
    if (r?.success && r.ticket) return { r };
    const again = !r || r.code === 'network' || RETRY_ON.includes(status);
    if (!again) return { r: null, why: r.success === false && typeof r.message === 'string' ? r.message.trim() : '' };
    if (i >= ECO_TICKET_TRIES - 1) return { r: null, why: '' };
    await sleep(ECO_TICKET_BACKOFF[Math.min(i, ECO_TICKET_BACKOFF.length - 1)]);
  }
}
// يعيد رد التذكرة الناجح أو null
export async function ecoTicket(app, opts) { return (await ticketAnswer(app, opts)).r; }

// العبور الذي تبدؤه الوجهة (المرحلة 5ب)، بمواصفة hubCross في الأدوات: لأداة أذن بها الخادم في الحال (hop) وعنوانها https،
// يُفتح التبويب مع الضغطة نفسها على الأداة مباشرة بطلب عبور «#eco-go=leaders» وبلا تذكرة. الأداة تعود إلى القادة ببصمة سرها
// فتصدر لها التذكرة مربوطة بمتصفحها (eco-ask.js). اتساع الوهج يبقى لحظة ثم يهدأ: التبويب الجديد يحمل إطاره من أول رسم.
// وقبل فتح التبويب تُكتب نيّة العبور (saveEcoIntent): القادة لا يصدر تذكرة مربوطة لطلب لم يبدأ من ضغطة هنا (eco-ask.js).
// بلا إذن الخادم أو بلا عنوان صالح أو بتخزين محجوب يجري العبور بالتذكرة كما كان.
export const ECO_FROM = 'leaders';
export const ECO_CROSS_PULSE = 600;
export const ecoDirect = (tool) => (tool?.hop === true && typeof tool?.url === 'string' && /^https:\/\/[^/#?\s]+/.test(tool.url) ? tool.url.replace(/#.*$/, '') : null);

// نيّة العبور، بمواصفة الأدوات نفسها (SSPDF/src/lib/ecoSso.js · saveEcoIntent وtakeEcoIntent): طلب «#eco-ask» وحده لا يثبت أن
// صاحب الجلسة هو من طلب العبور، فأي صفحة تستطيع أن تسوق متصفحًا داخلًا إليه. عند الضغط على الأداة تُكتب نيّة قصيرة العمر في
// localStorage هذا الأصل قبل فتح التبويب: { app, t }. وعند الطلب تُقرأ وتُحذف أولًا (لمرة واحدة، أيًّا كانت النتيجة)، ولا يُسأل
// الخادم إلا إن وُجدت وكانت حديثة ولأداة الطلب نفسها. المفتاح والمدة والاسمان هي نفسها في الأدوات.
export const ECO_INTENT_KEY = 'eco.intent'; // مفتاح واحد في localStorage: { app, t }
export const ECO_INTENT_TTL = 60000; // النيّة الأقدم من دقيقة تُهمل
// يكتب النيّة ويعيد true. التخزين المحجوب يعيد false، فيجري العبور القديم بالتذكرة
export function saveEcoIntent(win, app, now = Date.now()) {
  try {
    win.localStorage.setItem(ECO_INTENT_KEY, JSON.stringify({ app, t: now }));
    return true;
  } catch { return false; }
}
// يعيد true إن وُجدت نيّة حديثة لهذه الأداة، ويحذفها في كل حال. التخزين المحجوب: لا نيّة
export function takeEcoIntent(win, app, now = Date.now()) {
  try {
    const raw = win.localStorage.getItem(ECO_INTENT_KEY);
    if (raw == null) return false;
    win.localStorage.removeItem(ECO_INTENT_KEY);
    const o = JSON.parse(raw);
    const age = now - Number(o?.t);
    return !!o && typeof app === 'string' && o.app === app && age >= 0 && age < ECO_INTENT_TTL;
  } catch { return false; }
}

// mark: إشارة ثابتة من هذا الملف وحده تُلحق بجزء الرابط بعد # (ECO_PLAN_MARK)، فتعرف الوجهة لماذا عُبر إليها. لا تحمل بيانًا
export const ECO_PLAN_MARK = 'eco-plan=1';
const MARKS = [ECO_PLAN_MARK];
export async function ecoCross(tool, { win = window, pulse = wait, mark, ...opts } = {}) {
  const tail = MARKS.includes(mark) ? `&${mark}` : '';
  const dest = ecoDirect(tool);
  if (dest && saveEcoIntent(win, tool.key)) {
    const go = `${dest}#eco-go=${ECO_FROM}${tail}`;
    const direct = win.open(go, '_blank');
    if (direct) { try { direct.opener = null; } catch { /* متصفح يمنعها */ } } else win.location.assign(go);
    await pulse(ECO_CROSS_PULSE);
    return { ok: true };
  }
  const tab = win.open('', '_blank');
  paintEcoTab(tab);
  const { r, why } = await ticketAnswer(tool.key, opts);
  if (!r) {
    try { tab?.close(); } catch { /* تبويب محجوب */ }
    return { ok: false, message: why || ECO_CROSS_FAIL };
  }
  const to = `${String(r.url || tool.url).replace(/\/+$/, '')}/#eco=${r.ticket}${tail}`;
  if (tab) { try { tab.opener = null; } catch { /* يكفي التوجيه */ } tab.location.replace(to); } else win.location.assign(to);
  return { ok: true };
}
