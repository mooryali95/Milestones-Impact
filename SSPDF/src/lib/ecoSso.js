// ════════════════════════════════════════════════════════════════
// الدخول من منظومة Milestone Impact
// ════════════════════════════════════════════════════════════════
// عضو المنظومة يضغط بطاقة SSPDF في صفحة المنظومة، فتصدر له تذكرة عشوائية لمرة واحدة عمرها 60 ثانية في جزء الرابط
// بعد «#eco=»، وما بعد # لا يصل خادمًا ولا سجلًا.
//   1) تُمسح التذكرة من العنوان قبل أي طلب.
//   2) تُرسل إلى دالة المشروع نفسه (leaders-api · eco.redeem)، فتُحرق هناك وتعيد token_hash لحساب الدخول.
//   3) verifyOtp بـmagiclink، صالح لمرة واحدة.
// استحقاق الأداة يُفحص عند إصدار التذكرة في الخادم. أي فشل يعني شاشة الدخول المعتادة، لا أكثر.
//
// العبور الذي تبدؤه الوجهة (المرحلة 5أ): التذكرة تُربط بمتصفح الوجهة، فلا يُدخل رابط من غير صاحبه أحدًا في حساب مرسله.
//   أ) المصدر يفتح الوجهة على «#eco-go=<المصدر>» بلا تذكرة.
//   ب) الوجهة تولّد سرًّا يبقى في sessionStorage، وتعيد متصفحها إلى المصدر على «#eco-ask=<الوجهة>&c=<بصمة السر>».
//      عنوان المصدر من الخادم (eco.origin)، لا من الرابط.
//   ج) المصدر بجلسته يطلب تذكرة مربوطة بالبصمة، ويوجّه المتصفح إلى عنوان الوجهة الذي يعيده الخادم على «#eco=<تذكرة>».
//   د) الوجهة تستبدل التذكرة ومعها السر، مرة واحدة.
// حسابان مختلفان عند الوصول (قرار المالك 2026-12-06): من وصل بتذكرة وهنا جلسة قائمة لا يُدخَل ولا يُهمَل بصمت.
//   تُسأل دالة المشروع (eco.whose) بالتذكرة وجلسة هذه الأداة: هل التذكرة للحساب الداخل نفسه؟ ولا تُحرق التذكرة.
//   الحساب نفسه: يكمل كما هو. حساب آخر: يُعرض الخيار (lib/ecoChoice.js): البقاء في الحساب الحالي، أو الإكمال بحساب المصدر.
//   البريد لا يمر في رابط: يعيده الخادم لحامل التذكرة وحده. وأي تعذّر في السؤال يبقي الجلسة القائمة كما كانت.
// البروتوكول والأسماء هي نفسها في المخطِّط (src/ui/sso.js هناك).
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

// ---------- العبور الذي تبدؤه الوجهة (المرحلة 5أ) ----------
export const ECO_APP = "sspdf";
export const ECO_PKCE_KEY = "eco.pkce"; // مفتاح واحد في sessionStorage: { v, from, t }
export const ECO_PKCE_TTL = 5 * 60 * 1000; // السر الأقدم من خمس دقائق يُهمل
export const ECO_LEAVE_MS = 6000; // إن لم تغادر الصفحة بعد التوجيه يكمل الإقلاع المعتاد
const HOP_TIMEOUT = 4000;
const APP_RE = /^[a-z][a-z0-9_]{1,30}$/;
const CHALLENGE_RE = /^[A-Za-z0-9_-]{43}$/;
const VERIFIER_RE = /^[A-Za-z0-9_-]{43}$/;

// يفصل طلبَي العبور عن بقية جزء #: «eco-go=<المصدر>» عند الوجهة، و«eco-ask=<الوجهة>&c=<البصمة>» عند المصدر.
// الفاسد الشكل يُمسح ولا يُستعمل، و«c» لا تُمسح إلا مع eco-ask. اجتماع الطلبين في رابط واحد فاسد.
export function takeEcoHop(hash) {
  const parts = String(hash || "").replace(/^#/, "").split("&").filter(Boolean);
  const val = (p, k) => { try { return decodeURIComponent(p.slice(k.length)); } catch { return ""; } };
  const asking = parts.some((p) => p.startsWith("eco-ask="));
  let go = null, ask = null, challenge = null, n = 0;
  const rest = parts.filter((p) => {
    if (p.startsWith("eco-go=")) { go = val(p, "eco-go="); n += 1; return false; }
    if (p.startsWith("eco-ask=")) { ask = val(p, "eco-ask="); n += 1; return false; }
    if (asking && p.startsWith("c=")) { challenge = val(p, "c="); return false; }
    return true;
  });
  const okGo = n === 1 && go !== null && APP_RE.test(go) && go !== ECO_APP;
  const okAsk = n === 1 && ask !== null && APP_RE.test(ask) && ask !== ECO_APP && CHALLENGE_RE.test(challenge || "");
  return { go: okGo ? go : null, ask: okAsk ? ask : null, challenge: okAsk ? challenge : null, found: n > 0, rest: rest.join("&") };
}

const b64u = (bytes) => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
// سر العبور: 32 بايت عشوائية بترميز base64url. يرمي إن غاب التشفير
export function newEcoVerifier(cryptoImpl = globalThis.crypto) {
  return b64u(cryptoImpl.getRandomValues(new Uint8Array(32)));
}
// بصمة السر: SHA-256 بترميز base64url بلا حشو (43 حرفًا)، كما يحسبها الخادم
export async function ecoChallenge(verifier, cryptoImpl = globalThis.crypto) {
  return b64u(new Uint8Array(await cryptoImpl.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
}

// السر في sessionStorage: يبقى في هذا التبويب وحده، ويُحذف عند أول قراءة
export function saveEcoVerifier(win, v, from, now = Date.now()) {
  win.sessionStorage.setItem(ECO_PKCE_KEY, JSON.stringify({ v, from, t: now }));
}
export function clearEcoVerifier(win) {
  try { win.sessionStorage.removeItem(ECO_PKCE_KEY); } catch { /* تخزين محجوب */ }
}
// يعيد السر إن وُجد وكان حديثًا، ويحذفه في كل حال: لا يُستعمل مرتين
export function takeEcoVerifier(win, now = Date.now()) {
  try {
    const raw = win.sessionStorage.getItem(ECO_PKCE_KEY);
    if (raw == null) return null;
    win.sessionStorage.removeItem(ECO_PKCE_KEY);
    const o = JSON.parse(raw);
    const age = now - Number(o?.t);
    return o && typeof o.v === "string" && VERIFIER_RE.test(o.v) && age >= 0 && age < ECO_PKCE_TTL ? o.v : null;
  } catch { return null; }
}

// ---------- نيّة العبور: المصدر لا يصدر تذكرة إلا لمن ضغط هنا ----------
// طلب «#eco-ask» وحده لا يثبت أن صاحب الجلسة هو من طلب العبور: أي صفحة تستطيع أن تسوق متصفحًا داخلًا إليه.
// فعند الضغط على الأداة في المعيّن تُكتب نيّة قصيرة العمر في localStorage هذا الأصل قبل فتح التبويب: { app, t }.
// وعند الطلب تُقرأ وتُحذف أولًا (لمرة واحدة، أيًّا كانت النتيجة)، ولا يُسأل الخادم إلا إن وُجدت وكانت حديثة ولأداة الطلب نفسها.
// المفتاح والمدة والاسمان هي نفسها في الأداتين الأخريين.
export const ECO_INTENT_KEY = "eco.intent"; // مفتاح واحد في localStorage: { app, t }
export const ECO_INTENT_TTL = 60000; // النيّة الأقدم من دقيقة تُهمل
// يكتب النيّة ويعيد true. التخزين المحجوب يعيد false، فيجري المعيّن العبور القديم بالتذكرة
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
    return !!o && typeof app === "string" && o.app === app && age >= 0 && age < ECO_INTENT_TTL;
  } catch { return false; }
}

const ecoPost = (fetchImpl, url, key, body, ms) => fetchTimed(fetchImpl, String(url).replace(/\/+$/, "") + "/functions/v1/leaders-api", {
  method: "POST",
  headers: { "Content-Type": "application/json", apikey: key, Authorization: "Bearer " + key },
  body: JSON.stringify(body), credentials: "omit", cache: "no-store",
}, ms);
const httpsUrl = (u) => (typeof u === "string" && /^https:\/\/[^/#?\s]+/.test(u) ? u.replace(/#.*$/, "") : null);

const rewrite = (win, rest) => {
  try {
    const l = win.location;
    win.history.replaceState(win.history.state, "", l.pathname + l.search + (rest ? "#" + rest : ""));
  } catch { /* بيئة بلا history */ }
};
function scrub(win) {
  const { ticket, found, rest } = takeEcoTicket(win.location.hash);
  if (found) rewrite(win, rest);
  return { ticket, found };
}
// طلب العبور يُمسح من العنوان كما تُمسح التذكرة. ومن جاء بتذكرة لا يُنظر في طلب عبوره: التذكرة أولى
function scrubHop(win) {
  const withTicket = takeEcoTicket(win.location.hash).found;
  const hop = takeEcoHop(win.location.hash);
  if (hop.found) rewrite(win, hop.rest);
  return withTicket ? { ...hop, go: null, ask: null, challenge: null } : hop;
}

// التذكرة تُلتقط وتُمسح من العنوان عند تحميل الوحدة، قبل أول رسم (main.jsx)، وتُحفظ هنا إلى أن يستهلكها consumeEcoSso مرة واحدة
let _stash = null;
export function stashEcoTicket(win = window) {
  const got = scrub(win);
  if (got.found) _stash = got;
  return got.found;
}

// طلب العبور يُلتقط ويُمسح قبل أول رسم كالتذكرة (main.jsx)، قبل stashEcoTicket، ويستهلكه consumeEcoHop مرة واحدة
let _hop = null;
let _hopped = false; // توجيه واحد على الأكثر في تحميل الصفحة الواحد
let _leftAs = null; // أي الطلبين وُجّه به المتصفح: go من الوجهة، ask من المصدر
export function stashEcoHop(win = window) {
  const got = scrubHop(win);
  if (got.found) _hop = got;
  return got.found;
}

// حال العبور لمن يرسم (App.jsx)، ولا يغيّر ما يعيده consumeEcoSso:
// ecoRedeeming: الاستبدال جارٍ الآن، فلا تُعرض شاشة الدخول على جلسة لم تصل بعد.
// ecoOutcome: none بلا تذكرة · ok دخل بها · kept جلسة قائمة بقيت · choice جلسة قائمة وتذكرة لحساب آخر (ecoChoice) · failed تذكرة لم تُدخل.
let _redeeming = false;
let _outcome = "none";
export const ecoRedeeming = () => _redeeming;
export const ecoOutcome = () => _outcome;
const settle = (outcome, entered = false) => { _outcome = outcome; return entered; };

// يعيد true إن دخل. client: عميل Supabase (أو null حين يعمل التطبيق محليًا بلا قاعدة)
// stashed: تُستعمل التذكرة المحفوظة من stashEcoTicket بدل قراءة العنوان.
// من كان داخلًا لا تُستبدل تذكرته هنا: يُسأل الخادم لمن هي، فإن كانت لحسابه بقي، وإن كانت لغيره عُلّق الخيار له (ecoChoice).
// الاستبدال بمهلة وبلا إعادة محاولة، لأنه يحرق التذكرة.
export async function consumeEcoSso(client, { win = window, fetchImpl = (...a) => fetch(...a), stashed = false, timeoutMs = REDEEM_TIMEOUT,
  url = import.meta.env?.VITE_SUPABASE_URL, key = import.meta.env?.VITE_SUPABASE_ANON_KEY } = {}) {
  let got;
  if (stashed) { got = _stash || { ticket: null, found: false }; _stash = null; } else got = scrub(win);
  const { ticket, found } = got;
  if (!found) return false;
  // السر المحفوظ لهذا العبور يُؤخذ ويُحذف قبل أي طلب: لمرة واحدة، دخل صاحبه أم لم يدخل
  const verifier = takeEcoVerifier(win);
  if (!ticket || !client || !url || !key) return settle("failed");
  _redeeming = true;
  try {
    const cur = await client.auth.getSession();
    if (cur?.data?.session) return settle(await ecoWhose(cur.data.session, { ticket, verifier, fetchImpl, url, key }) ? "choice" : "kept");
    // بلا سر محفوظ تُستبدل كما كانت (تذاكر القادة غير مربوطة بعد)
    const { body: res } = await ecoPost(fetchImpl, url, key, { action: "eco.redeem", app: ECO_APP, ticket, ...(verifier ? { verifier } : {}) }, timeoutMs);
    if (!res || !res.ok || !res.token_hash) return settle("failed");
    const { data, error } = await client.auth.verifyOtp({ token_hash: res.token_hash, type: "magiclink" });
    return !error && !!data?.session ? settle("ok", true) : settle("failed");
  } catch { return settle("failed"); } finally { _redeeming = false; }
}

// ---------- حسابان مختلفان عند الوصول ----------
// الخيار المعلّق: التذكرة وسرها يبقيان هنا في الذاكرة وحدها إلى أن يختار صاحب المتصفح، مرة واحدة
let _choice = null;
const WHOSE_TIMEOUT = 4000;
const lower = (v) => String(v || "").trim().toLowerCase();
export const ECO_SWITCH_FAIL = "انتهت مهلة العبور، أعد العبور من الأداة التي جئت منها";
// يعيد { email, mine } إن كان خيار معلّق: حساب التذكرة وحساب هذه الأداة. أو null
export const ecoChoice = () => (_choice ? { email: _choice.email, mine: _choice.mine } : null);
// يسأل الخادم ويحفظ الخيار إن كانت التذكرة لحساب آخر. يعيد true عندها وحدها، ولا يرمي
async function ecoWhose(session, { ticket, verifier, fetchImpl, url, key }) {
  try {
    const { body: res } = await ecoPost(fetchImpl, url, key, { action: "eco.whose", app: ECO_APP, ticket, access_token: session.access_token, ...(verifier ? { verifier } : {}) }, WHOSE_TIMEOUT);
    const email = res && res.success === true && res.known === true && res.same === false ? lower(res.email) : "";
    if (!email || email === lower(session.user?.email)) return false;
    _choice = { ticket, verifier, email, mine: lower(session.user?.email) };
    return true;
  } catch { return false; }
}
// pick: "switch" يكمل بحساب التذكرة، وغيره يبقي الحساب الحالي. يعيد:
//   kept بقي كما هو · ok دخل بحساب التذكرة · stale التذكرة لم تعد صالحة فبقي في حسابه · out خرج ولم يدخل (شاشة الدخول).
// التذكرة تُستبدل أولًا وهو داخل: إن لم تصلح لا يخرج من حسابه. ولا إعادة محاولة لأنها تحرق التذكرة.
export async function resolveEcoChoice(client, pick, { fetchImpl = (...a) => fetch(...a), timeoutMs = REDEEM_TIMEOUT,
  url = import.meta.env?.VITE_SUPABASE_URL, key = import.meta.env?.VITE_SUPABASE_ANON_KEY } = {}) {
  const c = _choice;
  _choice = null;
  if (!c || pick !== "switch" || !client || !url || !key) return settle("kept", "kept");
  _redeeming = true;
  try {
    let res = null;
    try { ({ body: res } = await ecoPost(fetchImpl, url, key, { action: "eco.redeem", app: ECO_APP, ticket: c.ticket, ...(c.verifier ? { verifier: c.verifier } : {}) }, timeoutMs)); } catch { res = null; }
    if (!res || !res.ok || !res.token_hash) return settle("kept", "stale");
    try {
      await client.auth.signOut({ scope: "local" });
      const { data, error } = await client.auth.verifyOtp({ token_hash: res.token_hash, type: "magiclink" });
      return !error && !!data?.session ? settle("ok", "ok") : settle("failed", "out");
    } catch { return settle("failed", "out"); }
  } finally { _redeeming = false; }
}

// ---------- طلب العبور عند الإقلاع (المرحلة 5أ) ----------
// يعيد: none بلا طلب أو بطلب فاسد · left وُجّه المتصفح (إلى المصدر بالبصمة، أو إلى الوجهة بالتذكرة) · kept جلسة قائمة
// عند الوجهة فلا عبور · failed تعذّر عند الوجهة فتُعرض شاشة الدخول بسطرها · stay المصدر بلا جلسة أو بلا نيّة عبور صالحة
// أو تعذّر الإصدار، فيكمل إقلاعه. المصدر بلا نيّة صالحة لا يسأل الخادم ولا يقول شيئًا. وبنيّة صالحة تعذّر إصدارها يُحفظ سطر السبب
// (رسالة الخادم إن أجاب بها، وإلا الجملة العامة) ليُعرض بعد زوال الإطار (takeEcoNotice).
// لا يرمي، ولا يوجّه أكثر من مرة في تحميل الصفحة. عند left يبقى ecoRedeeming قائمًا إلى أن يُستدعى ecoLinger.
let _notice = null; // سطر تعذّر الإصدار عند المصدر، يُعرض بعد زوال الإطار
const NOTICE_MAX = 200;
export const ECO_HOP_FAIL = "لم يكتمل العبور، أعد المحاولة بعد لحظة";
// يعيد سطر التعذّر المحفوظ مرة واحدة، أو null
export function takeEcoNotice() {
  const m = _notice;
  _notice = null;
  return m;
}
export async function consumeEcoHop(client, { win = window, fetchImpl = (...a) => fetch(...a), stashed = false, timeoutMs = HOP_TIMEOUT,
  cryptoImpl = globalThis.crypto, now = () => Date.now(),
  url = import.meta.env?.VITE_SUPABASE_URL, key = import.meta.env?.VITE_SUPABASE_ANON_KEY } = {}) {
  let hop;
  if (stashed) { hop = _hop; _hop = null; } else hop = scrubHop(win);
  if (!hop || !hop.found || (!hop.go && !hop.ask) || _hopped) return "none";
  const leave = (to) => { _hopped = true; _leftAs = hop.go ? "go" : "ask"; win.location.replace(to); return "left"; };
  let left = false;
  _redeeming = true;
  try {
    if (hop.go) {
      // الوجهة: تولّد سرها وتعيد المتصفح إلى المصدر بطلب العبور
      // من كان داخلًا يكمل الدورة أيضًا ليُسأل الخادم لمن التذكرة (ecoWhose)، وأي تعذّر يبقيه في حسابه بلا سطر
      let inside = false;
      const failed = () => { clearEcoVerifier(win); return inside ? settle("kept", "kept") : settle("failed", "failed"); };
      if (!client || !url || !key) return failed();
      try {
        const cur = await client.auth.getSession();
        inside = !!cur?.data?.session;
        const verifier = newEcoVerifier(cryptoImpl);
        const challenge = await ecoChallenge(verifier, cryptoImpl);
        if (!CHALLENGE_RE.test(challenge)) return failed();
        saveEcoVerifier(win, verifier, hop.go, now());
        const { body: res } = await ecoPost(fetchImpl, url, key, { action: "eco.origin", app: hop.go, to: ECO_APP }, timeoutMs);
        const src = res && res.success === true ? httpsUrl(res.url) : null;
        // عنوان المصدر من الخادم وحده، ولا يُوجَّه إلى هذه الأداة نفسها
        if (!src || (win.location.origin && src.replace(/\/+$/, "") === String(win.location.origin).replace(/\/+$/, ""))) return failed();
        left = true;
        return leave(src + "#eco-ask=" + ECO_APP + "&c=" + challenge);
      } catch { return failed(); }
    }
    // المصدر: النيّة تُقرأ وتُحذف قبل أي شيء. بلا نيّة حديثة لهذه الأداة لا يُسأل الخادم ولا يظهر شيء:
    // الطلب لم يبدأ من ضغطة في معيّن هذا المتصفح
    if (!takeEcoIntent(win, hop.ask, now())) return "stay";
    // بجلسته يصدر تذكرة مربوطة بالبصمة، وعنوان الوجهة من الخادم لا من الرابط. بلا جلسة يكمل إقلاعه المعتاد
    if (!client || !url || !key) return "stay";
    // تعذّر الإصدار لا يمر صامتًا: العابر في تبويب ثانٍ من SSPDF، فيُقال له السبب
    const unsent = (res) => {
      const m = res && res.success !== true && typeof res.message === "string" ? res.message.trim().slice(0, NOTICE_MAX) : "";
      _notice = m || ECO_HOP_FAIL;
      return "stay";
    };
    try {
      const { data } = await client.auth.getSession();
      const token = data?.session?.access_token;
      if (!token) return "stay";
      const { body: res } = await ecoPost(fetchImpl, url, key, { action: "eco.tool.ticket", from: ECO_APP, access_token: token, app: hop.ask, challenge: hop.challenge }, timeoutMs);
      const dest = res && res.success === true && TICKET_RE.test(res.ticket || "") ? httpsUrl(res.url) : null;
      if (!dest) return unsent(res);
      left = true;
      return leave(dest + "#eco=" + res.ticket);
    } catch { return unsent(null); }
  } finally { if (!left) _redeeming = false; }
}

// بعد التوجيه: الصفحة تغادر. إن بقيت بعد المهلة (متصفح منع التوجيه) يكمل الإقلاع المعتاد:
// الوجهة بسطر التعذّر على شاشة الدخول وبلا سر محفوظ، والمصدر كما هو.
export async function ecoLinger({ win = window, sleep = (t) => new Promise((r) => setTimeout(r, t)), ms = ECO_LEAVE_MS } = {}) {
  await sleep(ms);
  if (_leftAs === "go") { clearEcoVerifier(win); _outcome = "failed"; }
  _leftAs = null;
  _redeeming = false;
}

// للاختبار
export const _resetEcoHop = () => { _hop = null; _hopped = false; _leftAs = null; _redeeming = false; _outcome = "none"; _notice = null; _choice = null; };
