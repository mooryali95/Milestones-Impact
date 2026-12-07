// المنظومة من داخل SSPDF (المرحلة 2 د2): معيّن في الترويسة يفتح الأدوات الأخرى.
// لا يُخزَّن هنا من بياناته شيء (علامة اللمعة الأولى على الجهاز وحدها، ecoGlint): الحال من leaders-api (eco.tool.*)، والإثبات جلسة الدخول نفسها يرسلها العميل ويتحقق منها الخادم،
// والبريد يؤخذ هناك من الجلسة لا من الطلب. من لا عضوية له ولا حساب في القادة لا يظهر له المعيّن أصلًا (قرار المالك 2026-12-02).
import { fetchTimed, saveEcoIntent } from "./ecoSso";
import { ecoPhase, paintEcoTab } from "./ecoFrame";

const FROM = "sspdf";

// مهلة كل طلب 4 ثوانٍ. tries: عدد المحاولات الكلي عند انقطاع الشبكة أو المهلة أو 500/502/503، بتراجع 300 ثم 900 مللي ثانية.
const TIMEOUT = 4000;
const BACKOFF = [300, 900];
const RETRY_ON = [500, 502, 503];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// mail بريد صاحب الجلسة من الجلسة نفسها (لا من الخادم)، يُعرض في اللوحة «داخل بحساب» ولا يُخزَّن.
// يعيد { res, failed, uid, mail }: failed حين لم يُجب الخادم جوابًا يُعتمد (انقطاع، مهلة، عطل 5xx، رد غير مقروء)،
// لا حين غابت الجلسة أو الإعداد. uid صاحب الجلسة، يُعرف به آخر حال صالح له وحده.
async function ask(client, action, extra, { fetchImpl = (...a) => fetch(...a), sleep = wait, timeoutMs = TIMEOUT,
  url = import.meta.env?.VITE_SUPABASE_URL, key = import.meta.env?.VITE_SUPABASE_ANON_KEY } = {}, tries = 1) {
  if (!client || !url || !key) return { res: null, failed: false, uid: null, mail: "" };
  let uid = null, mail = "";
  try {
    const { data } = await client.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return { res: null, failed: false, uid, mail };
    uid = data.session.user?.id || null;
    mail = String(data.session.user?.email || "").trim().toLowerCase();
    for (let i = 0; ; i += 1) {
      const last = i >= tries - 1;
      try {
        const r = await fetchTimed(fetchImpl, String(url).replace(/\/+$/, "") + "/functions/v1/leaders-api", {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: key, Authorization: "Bearer " + key },
          body: JSON.stringify({ action, from: FROM, access_token: token, ...extra }), credentials: "omit", cache: "no-store",
        }, timeoutMs);
        if (last || !RETRY_ON.includes(r.status)) return { res: r.body, failed: !r.body || typeof r.body !== "object" || r.status >= 500, uid, mail };
      } catch (e) { if (last) throw e; }
      await sleep(BACKOFF[Math.min(i, BACKOFF.length - 1)]);
    }
  } catch { return { res: null, failed: true, uid, mail }; }
}
const post = async (...a) => (await ask(...a)).res;

// يظهر المعيّن للعضو، ولمن له حساب في القادة فيُعرض عليه الانضمام
export const hubVisible = (s) => !!s && s.success === true && s.ready === true && (s.member === true || s.invite === true);

// الحال تُعاد مرة. الانضمام بمهلة وبلا إعادة.
export const hubState = (client, opts) => post(client, "eco.tool.state", {}, opts, 2);

// رابط القادة يحمل إثبات هوية صاحب الجلسة بعد # (المرحلة 3 من علاج التباس الهوية): نص معتم يصدره الخادم مع الحال (proof)،
// يقارن به القادة حسابه الداخل ويعبئ به حقل دخوله، ولا يُدخل أحدًا. لمصدر الهوية وحده (gate: home)، وبلا إثبات الرابط كما كان.
// عمره عشر دقائق في الخادم، فيُجدَّد عند فتح اللوحة إن مضى عليه ECO_PROOF_FRESH_MS.
export const ECO_PROOF_RE = /^[A-Za-z0-9_-]{40,600}$/;
export const ECO_PROOF_FRESH_MS = 5 * 60 * 1000;
export const homeHref = (a, proof) => (a && a.gate === "home" && typeof proof === "string" && ECO_PROOF_RE.test(proof) && /^https:\/\/[^/#?\s]+/.test(String(a.url || ""))
  ? String(a.url).replace(/#.*$/, "") + "#eco-from=" + proof : a?.url);
export const hubJoin = (client, opts) => post(client, "eco.tool.join", {}, opts);

// العبور (المرحلة 5أ): يُفتح التبويب في لحظة الضغط نفسها على الوجهة مباشرة بطلب عبور «#eco-go=<هذه الأداة>» وبلا تذكرة.
// الوجهة تعود إلى هنا ببصمة سرها، فتصدر لها التذكرة مربوطة بمتصفحها (lib/ecoSso.js · consumeEcoHop).
// عنوان الوجهة من حال المنظومة التي أعادها الخادم، ولا يُسلك هذا المسار إلا لوجهة أذن بها الخادم في الحال (hop). اتساع الوهج يبقى لحظة ثم يهدأ: التبويب الجديد يحمل الإطار من أول رسم.
// وقبل فتح التبويب تُكتب نيّة العبور (lib/ecoSso.js · saveEcoIntent): المصدر لا يصدر تذكرة لطلب لم يبدأ من ضغطة هنا.
// بلا إذن الخادم أو بلا عنوان صالح في الحال أو بتخزين محجوب يجري العبور القديم: تبويب فارغ يُرسم فيه الإطار، ثم تُطلب التذكرة ويُوجَّه إليها في جزء الرابط بعد #.
// عند فشله يُغلق التبويب ويعود النص ليُعرض، وطلب التذكرة يُعاد حتى ثلاث محاولات.
export const ECO_CROSS_PULSE = 600;
export async function hubCross(client, app, { win = window, pulse = wait, ...opts } = {}) {
  const dest = app?.hop === true && typeof app?.url === "string" && /^https:\/\/[^/#?\s]+/.test(app.url) ? app.url.replace(/#.*$/, "") : null;
  if (dest && saveEcoIntent(win, app.key)) {
    const go = dest + "#eco-go=" + FROM;
    const direct = win.open(go, "_blank");
    if (direct) { try { direct.opener = null; } catch { /* متصفح يمنعها */ } } else win.location.assign(go);
    await pulse(ECO_CROSS_PULSE);
    return { ok: true };
  }
  const tab = win.open("", "_blank");
  // التبويب لا يبقى أبيض: يُرسم فيه إطار العبور نفسه الذي يستقبله عند الوصول (lib/ecoFrame.js)
  paintEcoTab(tab);
  const res = await post(client, "eco.tool.ticket", { app: app.key }, opts, 3);
  if (!res || res.success !== true || !res.ticket || !res.url) {
    try { tab?.close(); } catch { /* تبويب محجوب */ }
    return { ok: false, message: res?.message || "لم يكتمل العبور، أعد المحاولة بعد لحظة" };
  }
  const to = String(res.url).replace(/#.*$/, "") + "#eco=" + res.ticket;
  if (tab) { try { tab.opener = null; } catch { /* متصفح يمنعها */ } tab.location.replace(to); } else win.location.assign(to);
  return { ok: true };
}

// سطور الحال تحت اسم الأداة: جدول واحد بالنص نفسه في القادة والمخطِّط (قرار المالك 2026-12-03). المفتوح «مفتوح لك» أيًّا كانت طريقة دخوله
export const ECO_NOTE = { here: "أنت هنا", open: "مفتوح لك", matrix: "بعضوية المصفوفة", later: "يُفتح لك عند اعتماد مسارك" };
export const toolNote = (a) => (a.open ? ECO_NOTE.open : a.gate === "subscription" ? ECO_NOTE.matrix : ECO_NOTE.later);

// لمعة واحدة على المعيّن أول مرة يظهر على هذا الجهاز، ثم لا تعود (قرار المالك 2026-12-03): علامة واحدة في localStorage.
// يعيد true إن كانت هذه أول مرة والحركة غير مخففة. مع تخفيف الحركة تُكتب العلامة بلا لمعة، ومع تخزين محجوب لا لمعة أصلًا
export const ECO_GLINT_KEY = "eco.glint";
export function ecoGlint(win = window) {
  let first = false;
  try {
    first = win.localStorage.getItem(ECO_GLINT_KEY) !== "1";
    if (first) win.localStorage.setItem(ECO_GLINT_KEY, "1");
  } catch { return false; }
  if (!first) return false;
  try { return !win.matchMedia?.("(prefers-reduced-motion: reduce)").matches; } catch { return true; }
}

// رموز الأدوات (قرار المالك 2026-12-03): لكل أداة رمز من هوية المعيّن الأم، يُرسم داخل معيّنها في الشبكة. جدول واحد بالنص نفسه
// في القادة (leaders-app/src/eco.js) والمخطِّط (src/ui/eco.js هناك)، ويحرس تطابقه اختبار ببصمته. القيمة مسارات SVG في إطار 24×24
// بخط 1.9 ونهايات مستديرة. ثابت محلي وحده: لا يدخله نص من الخادم، ومفتاح لا يعرفه الجدول يأخذ المعيّن البسيط (ECO_GLYPH_ANY)
export const ECO_GLYPH = {
  leaders: '<path d="M5 17l7-7 7 7"/><path d="M12 3.2l2.3 2.3-2.3 2.3-2.3-2.3z" fill="currentColor" stroke="none"/>',
  planner: '<path d="M4 7h9"/><path d="M9 12h11"/><path d="M6 17h7"/>',
  sspdf: '<path d="M12 20v-6"/><path d="M12 14L6.5 8.5"/><path d="M12 14l5.5-5.5"/><path d="M17.5 3.6l2.4 2.4-2.4 2.4-2.4-2.4z" fill="currentColor" stroke="none"/><path d="M6.5 4.4l1.8 1.8-1.8 1.8-1.8-1.8z" stroke-width="1.5"/>',
  matrix: '<path d="M12 2.8l3 3-3 3-3-3z"/><path d="M5.8 9l3 3-3 3-3-3z"/><path d="M18.2 9l3 3-3 3-3-3z"/><path d="M12 15.2l3 3-3 3-3-3z" fill="currentColor"/>',
};
export const ECO_GLYPH_ANY = '<path d="M12 6l6 6-6 6-6-6z"/>';
const SVG_NS = "http://www.w3.org/2000/svg";
const GLYPH_BOX = [["viewBox", "0 0 24 24"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "1.9"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"], ["aria-hidden", "true"], ["focusable", "false"]];
// يبني الرمز بعناصر SVG من الثابت المحلي، مسارًا مسارًا وسمة سمة
export function ecoGlyph(doc, key) {
  const svg = doc.createElementNS(SVG_NS, "svg");
  for (const [k, v] of GLYPH_BOX) svg.setAttribute(k, v);
  const src = Object.prototype.hasOwnProperty.call(ECO_GLYPH, key) ? ECO_GLYPH[key] : ECO_GLYPH_ANY;
  for (const m of src.matchAll(/<path ([^>]*?)\/>/g)) {
    const path = doc.createElementNS(SVG_NS, "path");
    for (const a of m[1].matchAll(/([a-z-]+)="([^"]*)"/g)) path.setAttribute(a[1], a[2]);
    svg.appendChild(path);
  }
  return svg;
}

// ---------- المعيّن واللوحة (المرحلة 3: مواصفة واحدة في الأدوات كلها) ----------
// البنية والنصوص والحركة هي نفسها في المخطِّط (src/ui/eco.js هناك)، وأنماطها كتلة eco-hub في index.css.
// تُبنى بعناصر DOM مباشرة لا بـReact، فلا يختلف ما يراه المستخدم بين الأداتين، ومكوّن EcoHub.jsx يركّبها ويزيلها وحده.
export const ECO_HERE = { key: FROM, name: "SSPDF", latin: true };
export const ECO_PANEL_EDGE = 16; // هامش اللوحة عن حافتي الشاشة
export const ECO_WIDE_FROM = 5; // من خمس أدوات تصير الشبكة ثلاثة أعمدة
export const ECO_EXIT_MS = 160; // خروج اللوحة: خفوت وإزاحة يسيرة، ثم تُخفى
export const ECO_TEXT = {
  label: "منظومة Milestone Impact",
  here: ECO_NOTE.here,
  pitch: "حسابك واحد في أدوات Milestone Impact كلها. ادخل المنظومة لتنتقل بينها بلا تسجيل دخول جديد.",
  join: "ادخل المنظومة",
  joining: "جارٍ الدخول",
  joinFail: "تعذّر الدخول إلى المنظومة الآن، حاول بعد قليل",
  crossing: "جارٍ العبور",
  who: "داخل بحساب",
  all: "كل المنصات",
};
// صفحة المنصات العامة في الموقع الأم (المرحلة د): رابط عادي أسفل اللوحة، خارج قائمة العبور
export const ECO_ALL_URL = "https://mi.sunkvalue.com/platforms/";

// اللوحة شبكة من معيّنات الأدوات (قرار المالك 2026-12-03): عمودان حتى أربع أدوات وثلاثة من خمس، والحال بالشكل: المفتوحة معيّن
// ممتلئ بلا سطر، والحالية بحافة مضيئة و«أنت هنا»، وغير المفتوحة معيّن مفرّغ وتحته جملة حالها. الجمل من ECO_NOTE وحده،
// و«مفتوح لك» تبقى للقارئ الآلي في اسم الخانة (aria-label: الاسم، ثم الحال).
// صفوف اللوحة: الأداة الحالية أولًا («أنت هنا»، لا تُضغط)، ثم الأدوات الأخرى كما أعادها الخادم وبترتيبه،
// والمصفوفة إن وردت صفًّا هادئًا أخيرًا. لا يضاف هنا ما لم يعده الخادم، ولا يتغير من حال الأداة شيء.
export function hubRows(eco, here = ECO_HERE) {
  const apps = (Array.isArray(eco?.apps) ? eco.apps : []).filter((a) => a && a.key !== here.key);
  const quiet = (a) => a.key === "matrix";
  return [{ ...here, here: true }, ...apps.filter((a) => !quiet(a)), ...apps.filter(quiet).map((a) => ({ ...a, quiet: true }))];
}

// آخر حال صالح لصاحب الجلسة نفسه: تعذّر السؤال لا يزيل معيّنًا كان ظاهرًا له
let _last = null;
const MOVES = { ArrowDown: 1, ArrowUp: -1, ArrowLeft: 1, ArrowRight: -1, Home: 0, End: 0 };

function el(doc, tag, cls, text) {
  const n = doc.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

// يركّب المعيّن في host ويسأل عن الحال. يعيد { refresh, destroy }. لا يرمي.
export function mountEcoHub(host, client, { setTimer = (f, ms) => setTimeout(f, ms), clearTimer = (i) => clearTimeout(i), ...opts } = {}) {
  const doc = host.ownerDocument;
  const win = opts.win || doc.defaultView;
  let eco = null, btn = null, panel = null, live = null, busy = false, leave = null, gone = false, retry = false;

  const shown = () => !!panel && panel.classList.contains("show") && !panel.classList.contains("is-leaving");
  // الصفوف التي تُضغط وحدها: الحالية والمقفلة لا يقف عليها التركيز
  const rows = () => (panel ? [...panel.querySelectorAll('[role="menuitem"]:not([aria-disabled="true"]):not(:disabled)')] : []);
  const settle = () => {
    if (leave != null) { clearTimer(leave); leave = null; }
    if (panel) panel.classList.remove("is-leaving");
  };
  // الإغلاق: الحال والتركيز يعودان فورًا، واللوحة تخرج في 160 مللي ثانية ثم تُخفى
  const close = (focus) => {
    if (!panel) return;
    if (btn) { btn.setAttribute("aria-expanded", "false"); if (focus) btn.focus({ preventScroll: true }); }
    if (!shown()) return;
    const p = panel;
    p.classList.add("is-leaving");
    leave = setTimer(() => { leave = null; p.classList.remove("show", "is-leaving"); }, ECO_EXIT_MS);
  };
  const note = (text) => {
    if (!panel) return;
    let n = panel.querySelector(".eco-err");
    if (!n) { n = el(doc, "p", "eco-err"); n.setAttribute("role", "alert"); panel.appendChild(n); }
    n.textContent = text || "";
    n.hidden = !text;
  };
  // العبور جارٍ: وهج المعيّن يثبت متسعًا بلا كلمة، والنص للقارئ الآلي وحده
  const crossing = (on) => {
    if (btn) btn.classList.toggle("is-crossing", on);
    if (live) live.textContent = on ? ECO_TEXT.crossing : "";
  };
  // اسم الأداة: اللاتيني معزول الاتجاه (<bdi>) فلا يختل وسط العربية، ويبقى في جهة البداية
  const nameOf = (a) => {
    const name = el(doc, "b", "eco-name");
    if (a.latin) { const iso = el(doc, "bdi", null, a.name); iso.setAttribute("lang", "en"); name.appendChild(iso); } else name.textContent = a.name;
    return name;
  };
  const rowOf = (a, i) => {
    const act = !a.here && a.open;
    const b = el(doc, !act ? "div" : a.cross ? "button" : "a", "eco-row" + (a.here ? " is-here" : "") + (a.quiet ? " is-quiet" : "") + (!a.here && !a.open ? " is-off" : ""));
    b.setAttribute("role", "menuitem"); b.dataset.key = a.key;
    if (!act) b.setAttribute("aria-disabled", "true"); else b.tabIndex = -1;
    if (a.here) b.setAttribute("aria-current", "true");
    const state = a.here ? ECO_TEXT.here : toolNote(a);
    b.setAttribute("aria-label", a.name + "، " + state);
    b.style.setProperty("--eco-i", String(i));
    const mark = el(doc, "i", "eco-mark");
    mark.setAttribute("aria-hidden", "true");
    mark.appendChild(ecoGlyph(doc, a.key));
    b.appendChild(mark);
    const text = el(doc, "span", "eco-row-text");
    text.appendChild(nameOf(a));
    text.appendChild(el(doc, "small", "eco-sub", state));
    b.appendChild(text);
    if (act && !a.cross) {
      b.setAttribute("href", homeHref(a, eco?.proof)); b.setAttribute("target", "_blank"); b.setAttribute("rel", "noopener noreferrer");
      b.addEventListener("click", () => close(false));
    } else if (act) {
      b.type = "button";
      b.addEventListener("click", async () => {
        if (busy) return;
        busy = true; note(""); crossing(true); b.classList.add("is-crossing");
        const r = await hubCross(client, a, { ...opts, win });
        busy = false; crossing(false); b.classList.remove("is-crossing");
        if (r.ok) close(false); else note(r.message);
      });
    }
    return b;
  };
  const render = () => {
    panel.textContent = "";
    const head = el(doc, "div", "eco-head");
    const brand = el(doc, "span", null, "Milestone Impact");
    brand.setAttribute("lang", "en"); brand.setAttribute("dir", "ltr");
    head.appendChild(brand);
    panel.appendChild(head);
    // من أنا: بريد الحساب الداخل في هذه الأداة، فلا يعبر أحد وهو يظن نفسه في حساب آخر
    if (mail) {
      const who = el(doc, "p", "eco-who", ECO_TEXT.who + " ");
      const at = el(doc, "bdi", null, mail);
      at.setAttribute("dir", "ltr");
      who.appendChild(at);
      panel.appendChild(who);
    }
    const list = el(doc, "div", "eco-list");
    list.setAttribute("role", "menu"); list.setAttribute("aria-label", ECO_TEXT.label);
    if (!eco.member) {
      const pitch = el(doc, "p", "eco-note", ECO_TEXT.pitch);
      pitch.id = "ecoNote";
      panel.appendChild(pitch);
      const join = el(doc, "button", "eco-join", ECO_TEXT.join);
      join.type = "button"; join.setAttribute("role", "menuitem"); join.setAttribute("aria-describedby", "ecoNote");
      join.addEventListener("click", async () => {
        if (busy) return;
        busy = true; join.disabled = true; join.textContent = ECO_TEXT.joining; note("");
        const s = await hubJoin(client, opts);
        busy = false;
        if (gone) return;
        if (hubVisible(s)) { eco = s; remember(); render(); const first = rows()[0]; if (first && shown()) first.focus({ preventScroll: true }); }
        else { join.disabled = false; join.textContent = ECO_TEXT.join; note(s?.message || ECO_TEXT.joinFail); }
      });
      list.appendChild(join);
      panel.appendChild(list);
      return;
    }
    const all = hubRows(eco);
    if (all.length >= ECO_WIDE_FROM) list.dataset.cols = "3";
    all.forEach((a, i) => list.appendChild(rowOf(a, i)));
    panel.appendChild(list);
    const more = el(doc, "a", "eco-all", ECO_TEXT.all);
    more.setAttribute("href", ECO_ALL_URL); more.setAttribute("target", "_blank"); more.setAttribute("rel", "noopener noreferrer");
    more.addEventListener("click", () => close(false));
    panel.appendChild(more);
  };
  // اللوحة تبقى كلها داخل الشاشة بهامش 16 من كل جهة، كما يفعل المخطِّط (place في src/ui/eco.js هناك): تُقاس بعد ظهورها
  // وتُزاح أفقيًّا بقدر ما خرج منها وحده. في الشاشة الواسعة لا إزاحة، فتبقى عند حافة المعيّن كما كانت.
  // الإزاحة بـtransform لا بـtranslate: حركة الدخول والخروج في الكتلة المشتركة تحرّك translate، فلا تتعارضان.
  // عند الفتح تُقاس بلا حركة الدخول (fresh): الحركة تبدأ مصغّرة مزاحة فيختل القياس، وتبدأ بعده من أولها.
  const place = (fresh) => {
    if (!panel) return;
    try {
      panel.style.transform = "";
      if (fresh) panel.style.animation = "none";
      const r = panel.getBoundingClientRect();
      if (fresh) panel.style.animation = "";
      if (!r.width) return;
      const dx = Math.round(Math.max(ECO_PANEL_EDGE, Math.min(r.left, win.innerWidth - r.width - ECO_PANEL_EDGE)) - r.left);
      if (dx) panel.style.transform = "translateX(" + dx + "px)";
    } catch { /* بيئة بلا قياس */ }
  };
  const onSize = () => { if (shown()) place(); };
  // إثبات رابط القادة يُجدَّد في الخلفية عند الفتح إن قدُم، ويُبدَّل عنوان الصف في مكانه بلا إعادة رسم
  const freshen = async () => {
    const now = Date.now();
    if (!eco?.proof || now - proofAt < ECO_PROOF_FRESH_MS) return;
    proofAt = now;
    const s = await hubState(client, opts);
    if (gone || !eco || !hubVisible(s) || !s.proof) return;
    eco.proof = s.proof;
    for (const a of eco.apps || []) if (a.gate === "home") panel?.querySelector('a.eco-row[data-key="' + a.key + '"]')?.setAttribute("href", homeHref(a, s.proof));
  };
  const open = () => {
    freshen();
    settle(); render();
    panel.classList.add("show"); btn.setAttribute("aria-expanded", "true");
    place(true);
    const first = rows()[0];
    if (first) first.focus({ preventScroll: true });
  };
  const onKey = (e) => {
    if (!shown()) return;
    if (e.key === "Escape") { close(true); return; }
    if (!(e.key in MOVES)) return;
    // الأسهم تنتقل بين الخانات التي تُضغط، وتدور عند الطرفين. الأفقيان بحسب اتجاه الصفحة: في العربية السهم الأيسر إلى التالية
    const list = rows();
    if (!list.length) return;
    e.preventDefault();
    const at = list.indexOf(doc.activeElement);
    const flat = e.key === "ArrowLeft" || e.key === "ArrowRight";
    const step = flat && panel.closest("[dir]")?.getAttribute("dir") === "ltr" ? -MOVES[e.key] : MOVES[e.key];
    const to = e.key === "Home" ? 0 : e.key === "End" ? list.length - 1
      : at < 0 ? (step > 0 ? 0 : list.length - 1) : (at + step + list.length) % list.length;
    list[to].focus({ preventScroll: true });
  };
  const onOut = (e) => { if (shown() && !host.contains(e.target)) close(false); };
  // التركيز خرج من المعيّن ولوحته إلى عنصر آخر في الصفحة (Tab): تُغلق. بين الزر واللوحة لا تُغلق، ولا حين يغادر التركيز النافذة كلها
  const onBlur = (e) => { if (shown() && e.relatedTarget && !host.contains(e.relatedTarget)) close(false); };
  const show = () => {
    if (btn) return;
    btn = el(doc, "button", "eco-door");
    // طور التنفس من الساعة لحظة ظهوره، ولمعة واحدة أول مرة على هذا الجهاز
    ecoPhase(btn);
    if (ecoGlint(win)) btn.classList.add("is-glint");
    btn.type = "button"; btn.id = "btnEco";
    btn.setAttribute("aria-label", ECO_TEXT.label);
    btn.setAttribute("aria-haspopup", "menu"); btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", "ecoMenu");
    btn.appendChild(el(doc, "i")).setAttribute("aria-hidden", "true");
    btn.addEventListener("click", () => { if (shown()) close(false); else open(); });
    panel = el(doc, "div", "eco-panel");
    panel.id = "ecoMenu";
    live = el(doc, "span", "sr-only");
    live.setAttribute("role", "status");
    host.append(btn, panel, live);
    doc.addEventListener("keydown", onKey); doc.addEventListener("pointerdown", onOut); host.addEventListener("focusout", onBlur);
  };
  const hide = () => {
    settle();
    doc.removeEventListener("keydown", onKey); doc.removeEventListener("pointerdown", onOut); host.removeEventListener("focusout", onBlur);
    for (const n of [btn, panel, live]) if (n) n.remove();
    btn = null; panel = null; live = null; eco = null;
  };
  let uid = null, mail = "", proofAt = 0;
  const remember = () => { if (uid) _last = { uid, eco }; };
  // تعذّر السؤال يُسأل بعده مرة حين يعود الاتصال أو تعود الصفحة إلى الواجهة
  const again = () => { if (retry && !gone && doc.visibilityState !== "hidden") { retry = false; refresh(); } };
  async function refresh() {
    const { res: s, failed, uid: who, mail: at } = await ask(client, "eco.tool.state", {}, opts, 2);
    if (gone) return false;
    if (who) { uid = who; mail = at || ""; }
    // تعذّر السؤال ليس جوابًا: يبقى المعيّن كما كان، ومن ظهر له من قبل في هذه الجلسة يبقى له بآخر حال صالح.
    // ولا يزال إلا بجواب ناجح يقول ألّا يظهر.
    if (failed) {
      retry = true;
      if (!btn && uid && _last?.uid === uid) { eco = _last.eco; show(); }
      return !!btn;
    }
    if (!hubVisible(s)) { if (uid && _last?.uid === uid) _last = null; hide(); return false; }
    eco = s; proofAt = Date.now(); remember(); show();
    return true;
  }
  win?.addEventListener?.("online", again); doc.addEventListener("visibilitychange", again);
  win?.addEventListener?.("resize", onSize);
  const ready = refresh();
  return {
    refresh, ready,
    destroy() { gone = true; hide(); win?.removeEventListener?.("online", again); win?.removeEventListener?.("resize", onSize); doc.removeEventListener("visibilitychange", again); },
  };
}

// للاختبار
export const _resetEcoHub = () => { _last = null; };
