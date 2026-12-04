// لحظة العبور الواحدة (المرحلة 2): إطار واحد يراه العابر في التبويب المغادر وعند الوصول، بلا كلمة.
// خلفية بترولية ومعيّن نحاسي في الوسط يتنفس وهجه، ثم «ينفتح» المعيّن على الأداة.
// القيم هنا هي قيم المخطِّط نفسها (planner/src/ui/ecoFrame.js)، فلا يختلف الإطار بين الأداتين.
// أنماط فقط ولا سكربت: سياسة المحتوى تمنع السكربت المضمَّن وتسمح بالنمط.
export const ECO_FRAME_BG = "#061318";
export const ECO_FRAME_MIN = 240; // أقل بقاء من أول رسم، فلا يومض
export const ECO_FRAME_MAX = 8000; // أقصى بقاء، وبعده ينفتح أيًّا كان الحال
export const ECO_FRAME_OUT = 520; // مدة الانفتاح، وبعدها تُزال الطبقة
export const ECO_FRAME_OUT_REDUCED = 200;

// التنفس على الوهج وحده. بعد 3 ثوانٍ يعمق الوهج مرة واحدة. والانفتاح: المعيّن يكبر ويخفت، ثم تخفت الطبقة.
export const ECO_FRAME_CSS = `.eco-frame{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;margin:0;background:#061318}
.eco-frame::before{content:"";grid-area:1/1;width:26px;height:26px;border-radius:50%;background:radial-gradient(closest-side,rgba(199,154,75,.5),rgba(199,154,75,0));opacity:.55}
.eco-frame i{grid-area:1/1;width:10px;height:10px;rotate:45deg;background:#C79A4B}
.eco-frame.is-open{pointer-events:none}
@keyframes eco-frame-breath{from{opacity:.3;scale:.8}to{opacity:.9;scale:1.2}}
@keyframes eco-frame-deepen{to{transform:scale(1.15);filter:brightness(1.15)}}
@keyframes eco-frame-open{to{scale:2.4;opacity:0}}
@keyframes eco-frame-out{to{opacity:0}}
@media (prefers-reduced-motion: no-preference){
.eco-frame::before{animation:eco-frame-breath 4s cubic-bezier(.4,0,.2,1) infinite alternate,eco-frame-deepen .8s cubic-bezier(.2,0,0,1) 3s forwards;animation-delay:var(--eco-t,0ms),3s}
.eco-frame.is-open{animation:eco-frame-out .37s linear .15s forwards}
.eco-frame.is-open i{animation:eco-frame-open .52s cubic-bezier(.05,.7,.1,1) forwards}
}
@media (prefers-reduced-motion: reduce){
.eco-frame.is-open{animation:eco-frame-out .2s linear forwards}
}`;

// طور التنفس من الساعة لا من لحظة التحميل: المعيّن يتنفس مع مثيله في تبويب آخر. دورة التنفس 8 ثوانٍ (4 ذهابًا و4 إيابًا).
// يُكتب في --eco-t تأخيرًا سالبًا تقرؤه الأنماط (animation-delay). لا يُخزَّن شيء.
export const ECO_BREATH_MS = 8000;
export function ecoPhase(node, now = Date.now()) {
  try { node.style.setProperty("--eco-t", -(now % ECO_BREATH_MS) + "ms"); } catch { /* عنصر لا يُوصل إليه */ }
}

// لون شريط المتصفح ما دام إطار العبور ظاهرًا: يصير لون الإطار، ثم يعود إلى قيمته الأصلية كما قُرئت من الوسم.
// القيمة الأصلية تُحفظ على الوسم نفسه (data-eco-was)، فالحجز مرة والإعادة مرة أيًّا كان من بدأ.
export function holdEcoTheme(doc) {
  try {
    const m = doc.querySelector('meta[name="theme-color"]');
    if (!m || m.hasAttribute("data-eco-was")) return;
    m.setAttribute("data-eco-was", m.getAttribute("content") || "");
    m.setAttribute("content", ECO_FRAME_BG);
  } catch { /* مستند لا يُوصل إليه */ }
}
export function restoreEcoTheme(doc) {
  try {
    const m = doc.querySelector('meta[name="theme-color"][data-eco-was]');
    if (!m) return;
    m.setAttribute("content", m.getAttribute("data-eco-was"));
    m.removeAttribute("data-eco-was");
  } catch { /* مستند لا يُوصل إليه */ }
}

// يرسم الإطار في مستند ويعيد الطبقة، أو null إن تعذّر. بلا نص وبلا سكربت.
export function paintEcoFrame(doc) {
  try {
    ecoPhase(doc.documentElement);
    const style = doc.createElement("style");
    style.textContent = ECO_FRAME_CSS;
    (doc.head || doc.documentElement).appendChild(style);
    const layer = doc.createElement("div");
    layer.className = "eco-frame";
    layer.setAttribute("aria-hidden", "true");
    layer.appendChild(doc.createElement("i"));
    doc.body.appendChild(layer);
    return layer;
  } catch { return null; }
}

// المغادرة: يُرسم الإطار في التبويب الجديد لحظة فتحه، فلا يبقى أبيض إلى أن تصل التذكرة.
// تبويب محجوب أو لا يُوصل إليه: لا يتغير شيء.
export function paintEcoTab(tab) {
  try {
    const doc = tab.document;
    doc.title = "Milestone Impact";
    const meta = doc.createElement("meta");
    meta.setAttribute("name", "theme-color");
    meta.setAttribute("content", ECO_FRAME_BG);
    (doc.head || doc.documentElement).appendChild(meta);
    doc.documentElement.style.background = ECO_FRAME_BG;
    doc.body.style.background = ECO_FRAME_BG;
    doc.body.style.margin = "0";
    return paintEcoFrame(doc);
  } catch { return null; }
}

// البقاء: release يطلب الانفتاح فيقع بعد تمام الحد الأدنى، والحد الأقصى يفتح وحده. reveal يُستدعى مرة واحدة.
export function ecoFrameHold({ reveal, now = () => Date.now(), setTimer = setTimeout, clearTimer = clearTimeout,
  min = ECO_FRAME_MIN, max = ECO_FRAME_MAX } = {}) {
  const t0 = now();
  let done = false, asked = false, timer = null;
  const fire = () => {
    if (done) return;
    done = true;
    clearTimer(timer); clearTimer(cap);
    reveal();
  };
  const cap = setTimer(fire, max);
  return { release() { if (done || asked) return; asked = true; timer = setTimer(fire, Math.max(0, min - (now() - t0))); } };
}

// الانفتاح: تُضاف الفئة فتجري الحركة (والمؤشر يمر من الطبقة)، ثم تُزال الطبقة من المستند.
// after: يُستدعى مرة واحدة بعد زوال الطبقة (أو فورًا إن لم تكن طبقة)، لما يُقال للعابر بعده
export function openEcoFrame(layer, { win = window, setTimer = setTimeout, after } = {}) {
  if (!layer) { if (after) after(); return; }
  let reduced = false;
  try { reduced = !!win.matchMedia?.("(prefers-reduced-motion: reduce)").matches; } catch { reduced = false; }
  try { layer.classList.add("is-open"); } catch { /* طبقة أزيلت */ }
  setTimer(() => { restoreEcoTheme(layer.ownerDocument); try { layer.remove(); } catch { /* طبقة أزيلت */ } if (after) after(); }, reduced ? ECO_FRAME_OUT_REDUCED : ECO_FRAME_OUT);
}

// الوصول: يُركَّب الإطار على الصفحة قبل أن يرسم React شيئًا (main.jsx)، ويُفتح حين يُعرف حال الدخول (App.jsx).
// after (releaseEcoArrival): يُستدعى مرة واحدة بعد زوال الإطار، أو عند release إن لم يكن إطار أو كان قد زال، لما يُقال للعابر بعده.
let _arrival = null;
let _gone = false; // زال الإطار من المستند
let _after = null;
let _said = false;
const say = () => { if (_said || !_after) return; _said = true; const f = _after; _after = null; f(); };
export function mountEcoArrival(win = window, timers = {}) {
  if (_arrival) return true;
  const layer = paintEcoFrame(win.document);
  if (!layer) return false;
  holdEcoTheme(win.document);
  _arrival = ecoFrameHold({ ...timers, reveal: () => openEcoFrame(layer, { win, ...timers, after: () => { _gone = true; say(); } }) });
  return true;
}
export function releaseEcoArrival({ after } = {}) {
  if (after && !_said && !_after) _after = after;
  if (!_arrival || _gone) { say(); return; }
  _arrival.release();
}
// للاختبار
export const _resetEcoArrival = () => { _arrival = null; _gone = false; _after = null; _said = false; };

// الخلفية المبكرة (public/eco-arrive.js) تنتهي هنا: تُزال فئتها بعد أن يُرسم الإطار فوق الصفحة، أو حين لا إطار فيظهر التطبيق كما هو.
// تُستدعى في كل حال (main.jsx)، وللملف المبكر مهلته إن لم تصل الحزمة أصلًا، فلا تبقى الفئة عالقة.
// ولون شريط المتصفح الذي حجزه الملف المبكر يعود هنا إن لم يُرسم إطار، وإلا فعند زوال الإطار (openEcoFrame).
export const ECO_EARLY_CLASS = "eco-arriving";
export function endEcoEarly(win = window) {
  try {
    win.document.documentElement.classList.remove(ECO_EARLY_CLASS);
    if (!win.document.querySelector(".eco-frame")) restoreEcoTheme(win.document);
  } catch { /* مستند لا يُوصل إليه */ }
}
