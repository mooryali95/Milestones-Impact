// المنظومة من داخل SSPDF (المرحلة 2 د2): معيّن في الترويسة يفتح الأدوات الأخرى.
// لا يُخزَّن هنا شيء: الحال من leaders-api (eco.tool.*)، والإثبات جلسة الدخول نفسها يرسلها العميل ويتحقق منها الخادم،
// والبريد يؤخذ هناك من الجلسة لا من الطلب. من لا عضوية له ولا حساب في القادة لا يظهر له المعيّن أصلًا (قرار المالك 2026-12-02).
import { fetchTimed } from "./ecoSso";
import { paintEcoTab } from "./ecoFrame";

const FROM = "sspdf";

// مهلة كل طلب 4 ثوانٍ. tries: عدد المحاولات الكلي عند انقطاع الشبكة أو المهلة أو 500/502/503، بتراجع 300 ثم 900 مللي ثانية.
const TIMEOUT = 4000;
const BACKOFF = [300, 900];
const RETRY_ON = [500, 502, 503];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function post(client, action, extra, { fetchImpl = (...a) => fetch(...a), sleep = wait, timeoutMs = TIMEOUT,
  url = import.meta.env?.VITE_SUPABASE_URL, key = import.meta.env?.VITE_SUPABASE_ANON_KEY } = {}, tries = 1) {
  if (!client || !url || !key) return null;
  try {
    const { data } = await client.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return null;
    for (let i = 0; ; i += 1) {
      const last = i >= tries - 1;
      try {
        const r = await fetchTimed(fetchImpl, String(url).replace(/\/+$/, "") + "/functions/v1/leaders-api", {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: key, Authorization: "Bearer " + key },
          body: JSON.stringify({ action, from: FROM, access_token: token, ...extra }), credentials: "omit", cache: "no-store",
        }, timeoutMs);
        if (last || !RETRY_ON.includes(r.status)) return r.body;
      } catch (e) { if (last) throw e; }
      await sleep(BACKOFF[Math.min(i, BACKOFF.length - 1)]);
    }
  } catch { return null; }
}

// يظهر المعيّن للعضو، ولمن له حساب في القادة فيُعرض عليه الانضمام
export const hubVisible = (s) => !!s && s.success === true && s.ready === true && (s.member === true || s.invite === true);

// الحال تُعاد مرة. الانضمام بمهلة وبلا إعادة.
export const hubState = (client, opts) => post(client, "eco.tool.state", {}, opts, 2);
export const hubJoin = (client, opts) => post(client, "eco.tool.join", {}, opts);

// العبور: يُفتح التبويب في لحظة الضغط نفسها (وإلا حجبه المتصفح)، ثم تُطلب التذكرة ويُوجَّه إليها في جزء الرابط بعد #
// فلا تصل خادمًا ولا سجلًا. عند أي فشل يُغلق التبويب ويعود النص ليُعرض.
// طلب التذكرة يُعاد حتى ثلاث محاولات: كل طلب يصدر تذكرة جديدة، والمتروكة تنتهي بعد 60 ثانية.
export async function hubCross(client, app, { win = window, ...opts } = {}) {
  const tab = win.open("", "_blank");
  // التبويب لا يبقى أبيض: يُرسم فيه إطار العبور نفسه الذي يستقبله عند الوصول (lib/ecoFrame.js)
  paintEcoTab(tab);
  const res = await post(client, "eco.tool.ticket", { app: app.key }, opts, 3);
  if (!res || res.success !== true || !res.ticket || !res.url) {
    try { tab?.close(); } catch { /* تبويب محجوب */ }
    return { ok: false, message: res?.message || "تعذّر العبور الآن، حاول بعد قليل" };
  }
  const to = String(res.url).replace(/#.*$/, "") + "#eco=" + res.ticket;
  if (tab) { try { tab.opener = null; } catch { /* متصفح يمنعها */ } tab.location.replace(to); } else win.location.assign(to);
  return { ok: true };
}

export const toolNote = (a) => (a.open ? (a.cross ? "يُفتح بحسابك مباشرة" : "يُفتح بدخوله المعتاد") : a.gate === "subscription" ? "باشتراك" : "يُفتح لك عند اعتماد مسارك");
