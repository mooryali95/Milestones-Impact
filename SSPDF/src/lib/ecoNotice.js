// ════════════════════════════════════════════════════════════════
// سطر العبور الهادئ
// ════════════════════════════════════════════════════════════════
// من هو داخل وتعذّر عبوره إلى أداة أخرى يُقال له السبب بسطر صغير أسفل الشاشة، لا بنافذة المتصفح التي توقف الصفحة:
// بترولي بخيط نحاسي كلوحة المنظومة (index.css بعد كتلة eco-hub)، يظهر بخفوت 200 ويبقى 5000 ويزول بخفوت 200.
// لا يأخذ التركيز ولا يحجب شيئًا: منطقة حالة مهذبة يقرؤها القارئ الآلي، ويزول بلمسة أو بـEscape.
// سطر واحد في كل مرة، ونصه بـtextContent وحده. ومع تخفيف الحركة يظهر ويزول بلا خفوت.
export const ECO_NOTICE_STAY = 5000;
export const ECO_NOTICE_FADE = 200;

let _live = null; // السطر الظاهر الآن، إن وُجد

// يعرض السطر ويعيد دالة إزالته (null إن لم يكن نص أو مستند). السطر السابق يُزال فورًا
export function showEcoNotice(text, { win = window, setTimer = (f, ms) => setTimeout(f, ms), clearTimer = (i) => clearTimeout(i) } = {}) {
  const line = String(text ?? "").trim();
  const doc = win?.document;
  if (!line || !doc?.body) return null;
  if (_live) _live(true);
  let still = false;
  try { still = !!win.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches; } catch { still = false; }
  const el = doc.createElement("div");
  el.className = "eco-notice";
  el.setAttribute("role", "status");
  el.setAttribute("aria-live", "polite");
  el.setAttribute("dir", "rtl");
  doc.body.appendChild(el);
  el.textContent = line;
  let timer = null, done = false, going = false;
  const onKey = (e) => { if (e.key === "Escape") close(); };
  const drop = () => {
    if (done) return;
    done = true;
    clearTimer(timer);
    doc.removeEventListener("keydown", onKey);
    el.remove();
    if (_live === close) _live = null;
  };
  // now: بلا خفوت (سطر جديد يحل محله، أو تخفيف الحركة)
  function close(now = false) {
    if (done) return;
    if (now === true || still) { drop(); return; }
    if (going) return;
    going = true;
    clearTimer(timer);
    el.classList.remove("is-in");
    timer = setTimer(drop, ECO_NOTICE_FADE);
  }
  el.addEventListener("click", () => close());
  doc.addEventListener("keydown", onKey);
  // يُقرأ المقاس مرة ليبدأ الخفوت من الصفر، ثم يظهر
  void el.offsetWidth;
  el.classList.add("is-in");
  timer = setTimer(() => close(), ECO_NOTICE_STAY + (still ? 0 : ECO_NOTICE_FADE));
  _live = close;
  return close;
}
