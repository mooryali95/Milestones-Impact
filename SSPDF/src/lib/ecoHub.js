// المنظومة من داخل SSPDF (المرحلة 2 د2): معيّن في الترويسة يفتح الأدوات الأخرى.
// لا يُخزَّن هنا شيء: الحال من leaders-api (eco.tool.*)، والإثبات جلسة الدخول نفسها يرسلها العميل ويتحقق منها الخادم،
// والبريد يؤخذ هناك من الجلسة لا من الطلب. من لا عضوية له ولا حساب في القادة لا يظهر له المعيّن أصلًا (قرار المالك 2026-12-02).
const FROM = "sspdf";

async function post(client, action, extra, { fetchImpl = (...a) => fetch(...a),
  url = import.meta.env?.VITE_SUPABASE_URL, key = import.meta.env?.VITE_SUPABASE_ANON_KEY } = {}) {
  if (!client || !url || !key) return null;
  try {
    const { data } = await client.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return null;
    const r = await fetchImpl(String(url).replace(/\/+$/, "") + "/functions/v1/leaders-api", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: key, Authorization: "Bearer " + key },
      body: JSON.stringify({ action, from: FROM, access_token: token, ...extra }), credentials: "omit", cache: "no-store",
    });
    return await r.json();
  } catch { return null; }
}

// يظهر المعيّن للعضو، ولمن له حساب في القادة فيُعرض عليه الانضمام
export const hubVisible = (s) => !!s && s.success === true && s.ready === true && (s.member === true || s.invite === true);

export const hubState = (client, opts) => post(client, "eco.tool.state", {}, opts);
export const hubJoin = (client, opts) => post(client, "eco.tool.join", {}, opts);

// العبور: يُفتح التبويب في لحظة الضغط نفسها (وإلا حجبه المتصفح)، ثم تُطلب التذكرة ويُوجَّه إليها في جزء الرابط بعد #
// فلا تصل خادمًا ولا سجلًا. عند أي فشل يُغلق التبويب ويعود النص ليُعرض.
export async function hubCross(client, app, { win = window, ...opts } = {}) {
  const tab = win.open("", "_blank");
  const res = await post(client, "eco.tool.ticket", { app: app.key }, opts);
  if (!res || res.success !== true || !res.ticket || !res.url) {
    try { tab?.close(); } catch { /* تبويب محجوب */ }
    return { ok: false, message: res?.message || "تعذّر العبور الآن، حاول بعد قليل" };
  }
  const to = String(res.url).replace(/#.*$/, "") + "#eco=" + res.ticket;
  if (tab) { try { tab.opener = null; } catch { /* متصفح يمنعها */ } tab.location.replace(to); } else win.location.assign(to);
  return { ok: true };
}

export const toolNote = (a) => (a.open ? (a.cross ? "يُفتح بحسابك مباشرة" : "يُفتح بدخوله المعتاد") : a.gate === "subscription" ? "باشتراك" : "يُفتح لك عند اعتماد مسارك");
