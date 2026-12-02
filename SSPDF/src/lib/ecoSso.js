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

// مهلة الطلب: يُقطع بعد ms ولو تجاهل المنفّذ الإشارة. يعيد حالة HTTP والجسم المقروء (null إن لم يُقرأ)، ويرمي عند الانقطاع أو المهلة
export async function fetchTimed(fetchImpl, target, init, ms) {
  const ac = typeof AbortController === "function" ? new AbortController() : null;
  let timer;
  const late = new Promise((_, rej) => { timer = setTimeout(() => { try { ac?.abort(); } catch { /* لا شيء */ } rej(new Error("timeout")); }, ms); });
  const go = (async () => {
    const r = await fetchImpl(target, ac ? { ...init, signal: ac.signal } : init);
    let body = null;
    try { body = await r.json(); } catch { body = null; }
    return { status: r?.status, body };
  })();
  try { return await Promise.race([go, late]); } finally { clearTimeout(timer); }
}
const REDEEM_TIMEOUT = 6000;

function scrub(win) {
  const { ticket, found, rest } = takeEcoTicket(win.location.hash);
  if (found) {
    try {
      const l = win.location;
      win.history.replaceState(win.history.state, "", l.pathname + l.search + (rest ? "#" + rest : ""));
    } catch { /* بيئة بلا history */ }
  }
  return { ticket, found };
}

// التذكرة تُلتقط وتُمسح من العنوان عند تحميل الوحدة، قبل أول رسم (main.jsx)، وتُحفظ هنا إلى أن يستهلكها consumeEcoSso مرة واحدة
let _stash = null;
export function stashEcoTicket(win = window) {
  const got = scrub(win);
  if (got.found) _stash = got;
  return got.found;
}

// حال العبور لمن يرسم (App.jsx)، ولا يغيّر ما يعيده consumeEcoSso:
// ecoRedeeming: الاستبدال جارٍ الآن، فلا تُعرض شاشة الدخول على جلسة لم تصل بعد.
// ecoOutcome: none بلا تذكرة · ok دخل بها · kept جلسة قائمة غلبت · failed تذكرة لم تُدخل.
let _redeeming = false;
let _outcome = "none";
export const ecoRedeeming = () => _redeeming;
export const ecoOutcome = () => _outcome;
const settle = (outcome, entered = false) => { _outcome = outcome; return entered; };

// يعيد true إن دخل. client: عميل Supabase (أو null حين يعمل التطبيق محليًا بلا قاعدة)
// stashed: تُستعمل التذكرة المحفوظة من stashEcoTicket بدل قراءة العنوان.
// الجلسة القائمة تغلب: من كان داخلًا يبقى داخلًا ولا تُستبدل التذكرة، فلا يُدخله رابط من غيره في حساب آخر.
// الاستبدال بمهلة وبلا إعادة محاولة، لأنه يحرق التذكرة.
export async function consumeEcoSso(client, { win = window, fetchImpl = (...a) => fetch(...a), stashed = false, timeoutMs = REDEEM_TIMEOUT,
  url = import.meta.env?.VITE_SUPABASE_URL, key = import.meta.env?.VITE_SUPABASE_ANON_KEY } = {}) {
  let got;
  if (stashed) { got = _stash || { ticket: null, found: false }; _stash = null; } else got = scrub(win);
  const { ticket, found } = got;
  if (!found) return false;
  if (!ticket || !client || !url || !key) return settle("failed");
  _redeeming = true;
  try {
    const cur = await client.auth.getSession();
    if (cur?.data?.session) return settle("kept");
    const { body: res } = await fetchTimed(fetchImpl, String(url).replace(/\/+$/, "") + "/functions/v1/leaders-api", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: key, Authorization: "Bearer " + key },
      body: JSON.stringify({ action: "eco.redeem", app: "sspdf", ticket }), credentials: "omit", cache: "no-store",
    }, timeoutMs);
    if (!res || !res.ok || !res.token_hash) return settle("failed");
    const { data, error } = await client.auth.verifyOtp({ token_hash: res.token_hash, type: "magiclink" });
    return !error && !!data?.session ? settle("ok", true) : settle("failed");
  } catch { return settle("failed"); } finally { _redeeming = false; }
}
