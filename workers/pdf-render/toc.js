// أرقام صفحات الفهرس (كتاب القائد، 2026-12-24): Chromium لا يعرف target-counter، فيُطبع الملف مرة لتُعرف صفحة كل مرساة،
// ثم تُكتب الأرقام في الفهرس ويُطبع ثانية. لوثيقة طلبتها وحدها: <u data-page-of="c1"></u> بجوار رابط #c1. منطق خالص بلا Chromium.
export const wantsPages = (html) => /\sdata-page-of="[\w-]+"/.test(String(html || ''));

/** { اسم المرساة: رقم صفحتها من 1 } من ملف Chromium: شجرة الصفحات /Kids ثم /Dests. ما لا يُقرأ يُترك بلا رقم */
export function destPages(bytes) {
  const s = new TextDecoder('latin1').decode(bytes);
  const kids = new Map();
  for (const m of s.matchAll(/(?:^|\n)(\d+) 0 obj\n<<\/Type \/Pages\b([\s\S]*?)>>\nendobj/g)) {
    const k = m[2].match(/\/Kids \[([^\]]*)\]/);
    if (k) kids.set(m[1], [...k[1].matchAll(/(\d+) 0 R/g)].map((x) => x[1]));
  }
  const root = s.match(/\/Type \/Catalog\b[\s\S]{0,200}?\/Pages (\d+) 0 R/)?.[1];
  const order = new Map();
  const walk = (id, depth = 0) => { if (depth > 12) return; const list = kids.get(id); if (list) for (const k of list) walk(k, depth + 1); else order.set(id, order.size + 1); };
  if (root && kids.has(root)) walk(root);
  const out = {};
  for (const m of s.matchAll(/\/([\w-]+) \[(\d+) 0 R \/XYZ/g)) if (order.has(m[2])) out[m[1]] ??= order.get(m[2]);
  return out;
}

export const fillPages = (html, pages) => String(html).replace(/(<u data-page-of="([\w-]+)">)[^<]*(<\/u>)/g, (all, a, id, z) => (pages[id] ? `${a}${pages[id]}${z}` : all));
