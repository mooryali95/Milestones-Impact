// ════════════════════════════════════════════════════════════════
// ترتيب فصول الوثيقة بوحدات مستوى المشارك (اعتمده المالك 2026-12-06، الخيار أ): المصدر الواحد للترتيب والتجميع
// ════════════════════════════════════════════════════════════════
// كانت أرقام الفصول تتبع ترتيب الوثيقة (capstone_sort) والخط يجمعها بوحدات العدسة (lens.json units) بمستوى كل إطار،
// فيظهر الفصل 14 في الوحدة الثالثة والفصل 9 قبل 8. الآن ترتيب الوثيقة نفسه يتبع الوحدات بترتيبها في العدسة لكل مستوى،
// وفصول الوحدة متتالية بترتيب capstone_sort، والفصلان الختاميان بعد التنفيذ في آخر الوثيقة.
// يقرؤه الخادم (capstoneModels في capstone.js، فيصل d.sections وكل ما يُبنى منه مرتبًا: الرقم والشريط والسابق والتالي والتصدير)
// ويقرؤه خط الوثيقة (spine.js unitsFor) للتجميع، فلا تختلف الوحدات عن الترتيب. ترتيب لا بيانات: لا يُخزَّن ولا يمس مفاتيح الفصول.
// الوثيقة المعتمدة تُعرض من لقطتها المجمّدة كما اعتُمدت (recordFor في capstone.ts)، فلا يمسها هذا.
import LENS from '../../content/initiative-guide/v1/lens.json' with { type: 'json' };

/**
 * وحدات العرض بالترتيب الواحد: الفصل يُجمَّع مع فصول وحدته في مستوى إطاره (level)، والختامي لا يُجمَّع مع غير الختامي.
 * وحدة تضم فصولًا من مستويات مختلفة تنقسم، وفصل بلا وحدة (الاحترافي، أو فصل خارج الوحدات) وحدة وحده.
 * @template T
 * @param {T[]} items بترتيب capstone_sort
 * @param {{ key?: (x: T) => string, level?: (x: T) => string | null | undefined, closing?: (x: T) => boolean, fallbackLevel?: string }} [acc]
 * @returns {{ def: { key: string, title: string, chapters: string[] } | null, level: string, closing: boolean, items: T[] }[]}
 */
export function docUnits(items, acc = {}) {
  const key = acc.key || ((/** @type {any} */ x) => x.key);
  const level = acc.level || ((/** @type {any} */ x) => x.level);
  const closing = acc.closing || (() => false);
  const fallback = acc.fallbackLevel || 'advanced';
  const list = items || [];
  const lv = (/** @type {T} */ x) => level(x) || fallback;
  const defOf = (/** @type {T} */ x) => (/** @type {any} */ (LENS).units?.[lv(x)] || null)?.find((/** @type {any} */ u) => u.chapters.includes(key(x))) || null;
  const out = [];
  const seen = new Set();
  for (const x of list) {
    if (seen.has(x)) continue;
    const d = defOf(x);
    const c = !!closing(x);
    const its = d ? list.filter((y) => !seen.has(y) && lv(y) === lv(x) && !!closing(y) === c && defOf(y)?.key === d.key) : [x];
    its.forEach((y) => seen.add(y));
    out.push({ def: d, level: lv(x), closing: c, items: its });
  }
  return out;
}

/**
 * ترتيب الوثيقة: الوحدات بترتيب العدسة (lens.json units) في كل مستوى، وفصول الوحدة متتالية بترتيب capstone_sort،
 * ثم الفصلان الختاميان بعد التنفيذ. موضع الوحدة موضع أول فصولها، إلا أن تسبقها في العدسة وحدة من مستواها فتأتي بعدها
 * (فلا تتقدم «ماذا تحقق» بتقرير الأثر إلى وسط الوثيقة، ولا «من معك» على «الخطة»). الفصل بلا وحدة (الاحترافي) في موضعه.
 * ثابت: ترتيب قائمة مرتبة لا يغيّرها، فتتفق أرقام الخط مع «الفصل N من M» والسابق والتالي والتصدير
 * @template T
 * @param {T[]} items بترتيب capstone_sort
 * @param {{ key?: (x: T) => string, level?: (x: T) => string | null | undefined, closing?: (x: T) => boolean, fallbackLevel?: string }} [acc]
 * @returns {T[]}
 */
export function docOrder(items, acc = {}) {
  const list = items || [];
  const at = new Map(list.map((x, i) => [x, i]));
  const units = docUnits(list, acc).map((u) => ({ ...u, anchor: /** @type {number} */ (at.get(u.items[0])) }));
  // في كل مستوى: الوحدة لا تسبق ما قبلها في العدسة (وحدات العدسة تُقرأ بترتيبها، والمنقسمة بالختامي تبقى متجاورة)
  const lensOf = (/** @type {any} */ u) => ((/** @type {any} */ (LENS).units?.[u.level] || []).findIndex((/** @type {any} */ d) => d.key === u.def?.key));
  for (const level of new Set(units.filter((u) => u.def).map((u) => u.level))) {
    let prev = -Infinity;
    for (const u of units.filter((x) => x.def && x.level === level).sort((a, b) => lensOf(a) - lensOf(b) || a.anchor - b.anchor)) {
      u.anchor = Math.max(u.anchor, prev + 1e-6);
      prev = u.anchor;
    }
  }
  const byAnchor = (/** @type {any} */ a, /** @type {any} */ b) => a.anchor - b.anchor || /** @type {number} */ (at.get(a.items[0])) - /** @type {number} */ (at.get(b.items[0]));
  return [...units.filter((u) => !u.closing).sort(byAnchor), ...units.filter((u) => u.closing).sort(byAnchor)].flatMap((u) => u.items);
}
