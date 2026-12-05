// ════════════════════════════════════════════════════════════════
// فرق النصين على مستوى الكلمة (تقرير خبراء الوثيقة، المرحلة 4): المصدر الواحد لمكوّن المقارنة FieldDiff
// عند الخبير والإدارة. لا بيانات جديدة: يقارن نص القيمتين كما يعرضه valueText (capstone-versions.js).
// ════════════════════════════════════════════════════════════════
import { countAr } from './labels.js';

// حد المقارنة الدقيقة: ما فوقه يُعرض حذفًا ثم إضافة بلا تفصيل، فلا يتجمد المتصفح على فصل طويل
export const WORD_DIFF_MAX_CELLS = 250000;

/** الكلمات مع الفراغ الذي يليها، فيعود النص كما هو بضم القطع */
export const wordTokens = (s) => String(s ?? '').match(/\S+\s*|\s+/g) || [];

/**
 * فرق نصين بالكلمة: قطع متتالية same أو del أو ins، والمتجاورة من نوع واحد مدموجة.
 * @param {string} a النص السابق @param {string} b النص الحالي
 * @returns {{ t: 'same'|'del'|'ins', s: string }[]}
 */
export function wordDiff(a, b) {
  const x = wordTokens(a);
  const y = wordTokens(b);
  // البادئة واللاحقة المشتركتان خارج الجدول: أغلب التعديلات موضعية
  let p = 0;
  while (p < x.length && p < y.length && x[p] === y[p]) p += 1;
  let q = 0;
  while (q < x.length - p && q < y.length - p && x[x.length - 1 - q] === y[y.length - 1 - q]) q += 1;
  const xs = x.slice(p, x.length - q);
  const ys = y.slice(p, y.length - q);
  const mid = [];
  if (xs.length * ys.length > WORD_DIFF_MAX_CELLS) {
    if (xs.length) mid.push({ t: 'del', s: xs.join('') });
    if (ys.length) mid.push({ t: 'ins', s: ys.join('') });
  } else {
    // أطول تتابع مشترك (LCS) بجدول من الخلف إلى الأمام
    const n = xs.length; const m = ys.length;
    const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i -= 1) for (let j = m - 1; j >= 0; j -= 1) L[i][j] = xs[i] === ys[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0; let j = 0;
    while (i < n && j < m) {
      if (xs[i] === ys[j]) { mid.push({ t: 'same', s: xs[i] }); i += 1; j += 1; } else if (L[i + 1][j] >= L[i][j + 1]) { mid.push({ t: 'del', s: xs[i] }); i += 1; } else { mid.push({ t: 'ins', s: ys[j] }); j += 1; }
    }
    while (i < n) { mid.push({ t: 'del', s: xs[i] }); i += 1; }
    while (j < m) { mid.push({ t: 'ins', s: ys[j] }); j += 1; }
  }
  const all = [...(p ? [{ t: 'same', s: x.slice(0, p).join('') }] : []), ...mid, ...(q ? [{ t: 'same', s: x.slice(x.length - q).join('') }] : [])];
  // دمج المتجاور من النوع نفسه، والحذف قبل الإضافة في كل موضع تبديل
  const out = [];
  for (const part of all) {
    const last = out[out.length - 1];
    if (last && last.t === part.t) last.s += part.s; else out.push({ ...part });
  }
  return out;
}

/** أعداد الكلمات المحذوفة والمضافة لسطر الملخص */
export function diffCounts(parts) {
  const words = (s) => (String(s).match(/\S+/g) || []).length;
  return parts.reduce((o, x) => (x.t === 'same' ? o : { ...o, [x.t]: o[x.t] + words(x.s) }), { del: 0, ins: 0 });
}

export const FIELD_DIFF_AR = Object.freeze({
  before: 'قبل', after: 'بعد', empty: 'فارغ', same: 'لم يتغيّر النص',
  del: 'حُذف', ins: 'أُضيف', both: 'اعرض النصين كاملين', redline: 'اعرض التغيير في سطر واحد',
  approved: 'المعتمد', proposed: 'المقترح',
});

const wordsAr = (n) => countAr(n, 'كلمة واحدة', 'كلمتان', 'كلمات', 'كلمة');
/** سطر الملخص: «المحذوف: كلمتان · المضاف: 5 كلمات»، أو «لم يتغيّر النص» */
export function diffCountsAr(n) {
  const out = [n.del ? `المحذوف: ${wordsAr(n.del)}` : '', n.ins ? `المضاف: ${wordsAr(n.ins)}` : ''].filter(Boolean);
  return out.length ? out.join(' · ') : FIELD_DIFF_AR.same;
}
