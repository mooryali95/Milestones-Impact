// ════════════════════════════════════════════════════════════════
// حسابان مختلفان عند الوصول من المنظومة (قرار المالك 2026-12-06)
// ════════════════════════════════════════════════════════════════
// من وصل بتذكرة عبور وهذه الأداة مفتوحة بحساب آخر يُسأل، ولا يُبدَّل حسابه بصمت ولا يُهمَل وصوله بصمت.
// نافذة حوار بترولية بخيط نحاسي كلوحة المنظومة (index.css بعد eco-notice): الحسابان باسميهما، وزران.
// البقاء هو الأصل: عليه التركيز أولًا، وEscape والضغط خارج النافذة يختارانه. والنصوص بـtextContent وحده.
export const ECO_CHOICE_TEXT = {
  title: "حسابان مختلفان",
  here: "هذه الأداة مفتوحة بحساب",
  came: "وجئت من المنظومة بحساب",
  stay: "ابقَ في الحساب الحالي",
  go: "أكمل بحساب المصدر",
};

let _open = null; // النافذة الظاهرة الآن، إن وُجدت

// يعرض الخيار ويعيد وعدًا بـ"switch" أو "stay". نافذة واحدة في كل مرة، والسابقة تُحسم بالبقاء
export function showEcoChoice({ email, mine }, { win = window } = {}) {
  const doc = win?.document;
  if (!doc?.body || !email) return Promise.resolve("stay");
  if (_open) _open("stay");
  return new Promise((resolve) => {
    const back = doc.activeElement;
    const veil = doc.createElement("div");
    veil.className = "eco-choice";
    const box = doc.createElement("div");
    box.className = "eco-choice-box";
    box.setAttribute("role", "alertdialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-labelledby", "ecoChoiceTitle");
    box.setAttribute("aria-describedby", "ecoChoiceBody");
    box.setAttribute("dir", "rtl");
    const h = doc.createElement("h2");
    h.id = "ecoChoiceTitle";
    h.textContent = ECO_CHOICE_TEXT.title;
    const body = doc.createElement("div");
    body.id = "ecoChoiceBody";
    const line = (label, value) => {
      const p = doc.createElement("p");
      p.textContent = label + " ";
      const b = doc.createElement("bdi");
      b.setAttribute("dir", "ltr");
      b.textContent = value;
      p.appendChild(b);
      return p;
    };
    if (mine) body.appendChild(line(ECO_CHOICE_TEXT.here, mine));
    body.appendChild(line(ECO_CHOICE_TEXT.came, email));
    const stay = doc.createElement("button");
    stay.type = "button";
    stay.className = "eco-choice-stay";
    stay.textContent = ECO_CHOICE_TEXT.stay;
    const go = doc.createElement("button");
    go.type = "button";
    go.className = "eco-choice-go";
    go.textContent = ECO_CHOICE_TEXT.go;
    box.append(h, body, stay, go);
    veil.appendChild(box);
    let done = false;
    const close = (pick) => {
      if (done) return;
      done = true;
      doc.removeEventListener("keydown", onKey, true);
      veil.remove();
      if (_open === close) _open = null;
      try { back?.focus?.(); } catch { /* عنصر زال */ }
      resolve(pick === "switch" ? "switch" : "stay");
    };
    // التركيز يبقى بين الزرين، وEscape يختار البقاء
    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); close("stay"); return; }
      if (e.key !== "Tab") return;
      e.preventDefault();
      (doc.activeElement === stay ? go : stay).focus();
    }
    stay.addEventListener("click", () => close("stay"));
    go.addEventListener("click", () => close("switch"));
    veil.addEventListener("click", (e) => { if (e.target === veil) close("stay"); });
    doc.addEventListener("keydown", onKey, true);
    doc.body.appendChild(veil);
    _open = close;
    stay.focus();
  });
}
