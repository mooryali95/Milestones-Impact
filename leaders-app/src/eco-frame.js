// ════════════════════════════════════════════════════════════════
// المنظومة في تطبيق القادة: إطار العبور في التبويب المغادر (محض، بلا واجهة)
// ════════════════════════════════════════════════════════════════
// التبويب الذي يفتحه القادة إلى أداة لا يبقى أبيض إلى أن تصل التذكرة: يُرسم فيه الإطار نفسه الذي تستقبل به الأداة العابر،
// خلفية بترولية ومعيّن نحاسي يتنفس وهجه، بلا كلمة. القيم هنا هي قيم الأدوات حرفًا بحرف (SSPDF/src/lib/ecoFrame.js)،
// ويفحص التطابق eco-cross.test.js. أنماط فقط ولا سكربت: سياسة المحتوى تمنع السكربت المضمَّن وتسمح بالنمط.
export const ECO_FRAME_BG = '#061318';
export const ECO_FRAME_OUT = 520; // مدة الانفتاح، وبعدها تُزال الطبقة
export const ECO_FRAME_OUT_REDUCED = 200;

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
  try { node.style.setProperty('--eco-t', -(now % ECO_BREATH_MS) + 'ms'); } catch { /* عنصر لا يُوصل إليه */ }
}

// لون شريط المتصفح ما دام إطار العبور ظاهرًا: يصير لون الإطار، ثم يعود إلى قيمته الأصلية كما قُرئت من الوسم.
// القيمة الأصلية تُحفظ على الوسم نفسه (data-eco-was)، فالحجز مرة والإعادة مرة أيًّا كان من بدأ.
export function holdEcoTheme(doc) {
  try {
    const m = doc.querySelector('meta[name="theme-color"]');
    if (!m || m.hasAttribute('data-eco-was')) return;
    m.setAttribute('data-eco-was', m.getAttribute('content') || '');
    m.setAttribute('content', ECO_FRAME_BG);
  } catch { /* مستند لا يُوصل إليه */ }
}
export function restoreEcoTheme(doc) {
  try {
    const m = doc.querySelector('meta[name="theme-color"][data-eco-was]');
    if (!m) return;
    m.setAttribute('content', m.getAttribute('data-eco-was'));
    m.removeAttribute('data-eco-was');
  } catch { /* مستند لا يُوصل إليه */ }
}

// يرسم الإطار في مستند ويعيد الطبقة، أو null إن تعذّر. بلا نص وبلا سكربت.
export function paintEcoFrame(doc) {
  try {
    ecoPhase(doc.documentElement);
    const style = doc.createElement('style');
    style.textContent = ECO_FRAME_CSS;
    (doc.head || doc.documentElement).appendChild(style);
    const layer = doc.createElement('div');
    layer.className = 'eco-frame';
    layer.setAttribute('aria-hidden', 'true');
    layer.appendChild(doc.createElement('i'));
    doc.body.appendChild(layer);
    return layer;
  } catch { return null; }
}

// تبويب محجوب أو لا يُوصل إليه: لا يتغير شيء.
export function paintEcoTab(tab) {
  try {
    const doc = tab.document;
    doc.title = 'Milestone Impact';
    const meta = doc.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    meta.setAttribute('content', ECO_FRAME_BG);
    (doc.head || doc.documentElement).appendChild(meta);
    doc.documentElement.style.background = ECO_FRAME_BG;
    doc.body.style.background = ECO_FRAME_BG;
    doc.body.style.margin = '0';
    return paintEcoFrame(doc);
  } catch { return null; }
}

// الانفتاح كما في الأدوات (openEcoFrame هناك): تُضاف الفئة فتجري الحركة (والمؤشر يمر من الطبقة)، ثم تُزال الطبقة من المستند.
// after: يُستدعى مرة واحدة بعد زوال الطبقة (أو فورًا إن لم تكن طبقة)، لما يُقال للعابر بعده
export function openEcoFrame(layer, { win = window, setTimer = setTimeout, after } = {}) {
  if (!layer) { if (after) after(); return; }
  let reduced = false;
  try { reduced = !!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches; } catch { reduced = false; }
  try { layer.classList.add('is-open'); } catch { /* طبقة أزيلت */ }
  setTimer(() => { restoreEcoTheme(layer.ownerDocument); try { layer.remove(); } catch { /* طبقة أزيلت */ } if (after) after(); }, reduced ? ECO_FRAME_OUT_REDUCED : ECO_FRAME_OUT);
}

// لمعة واحدة على معيّن الترويسة أول مرة يظهر على هذا الجهاز، ثم لا تعود (قرار المالك 2026-12-03): علامة واحدة في localStorage.
// يعيد true إن كانت هذه أول مرة والحركة غير مخففة. مع تخفيف الحركة تُكتب العلامة بلا لمعة، ومع تخزين محجوب لا لمعة أصلًا
export const ECO_GLINT_KEY = 'eco.glint';
export function ecoGlint(win = window) {
  let first = false;
  try {
    first = win.localStorage.getItem(ECO_GLINT_KEY) !== '1';
    if (first) win.localStorage.setItem(ECO_GLINT_KEY, '1');
  } catch { return false; }
  if (!first) return false;
  try { return !win.matchMedia?.('(prefers-reduced-motion: reduce)').matches; } catch { return true; }
}
