// ════════════════════════════════════════════════════════════════
// الدخول من منظومة Milestone Impact
// ════════════════════════════════════════════════════════════════
// عضو المنظومة يضغط بطاقة SSPDF في صفحة المنظومة، فتصدر له تذكرة عشوائية لمرة واحدة عمرها 60 ثانية في جزء الرابط
// بعد «#eco=»، وما بعد # لا يصل خادمًا ولا سجلًا.
//   1) تُمسح التذكرة من العنوان قبل أي طلب.
//   2) تُرسل إلى دالة المشروع نفسه (leaders-api · eco.redeem)، فتُحرق هناك وتعيد token_hash لحساب الدخول.
//   3) verifyOtp بـmagiclink، صالح لمرة واحدة.
// استحقاق الأداة يُفحص عند إصدار التذكرة في الخادم. أي فشل يعني شاشة الدخول المعتادة، لا أكثر.
const TICKET_RE = /^[A-Za-z0-9_-]{43}$/;

// يفصل التذكرة عن بقية جزء # ويبقي البقية كما هي
export function takeEcoTicket(hash) {
  const parts = String(hash || "").replace(/^#/, "").split("&").filter(Boolean);
  let ticket = null;
  const rest = parts.filter((p) => {
    if (!p.startsWith("eco=")) return true;
    let v = "";
    try { v = decodeURIComponent(p.slice(4)); } catch { v = ""; }
    if (TICKET_RE.test(v)) ticket = v;
    return false;
  });
  return { ticket, found: parts.length !== rest.length, rest: rest.join("&") };
}

// يعيد true إن دخل. client: عميل Supabase (أو null حين يعمل التطبيق محليًا بلا قاعدة)
export async function consumeEcoSso(client, { win = window, fetchImpl = (...a) => fetch(...a),
  url = import.meta.env?.VITE_SUPABASE_URL, key = import.meta.env?.VITE_SUPABASE_ANON_KEY } = {}) {
  const { ticket, found, rest } = takeEcoTicket(win.location.hash);
  if (!found) return false;
  try {
    const l = win.location;
    win.history.replaceState(win.history.state, "", l.pathname + l.search + (rest ? "#" + rest : ""));
  } catch { /* بيئة بلا history */ }
  if (!ticket || !client || !url || !key) return false;
  try {
    const res = await fetchImpl(String(url).replace(/\/+$/, "") + "/functions/v1/leaders-api", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: key, Authorization: "Bearer " + key },
      body: JSON.stringify({ action: "eco.redeem", app: "sspdf", ticket }), credentials: "omit", cache: "no-store",
    }).then((r) => r.json());
    if (!res || !res.ok || !res.token_hash) return false;
    const { data, error } = await client.auth.verifyOtp({ token_hash: res.token_hash, type: "magiclink" });
    return !error && !!data?.session;
  } catch { return false; }
}
