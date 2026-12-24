// ════════════════════════════════════════════════════════════════
// ملف PDF جاهز من الوثيقة نفسها: يُرسم في المتصفح ويُقسَّم صفحات بقواعد الطباعة نفسها
// ════════════════════════════════════════════════════════════════
// قرار المالك (2026-11-15، الخياران ب وج): الملف يُبنى في متصفح من يطلبه، ونافذة الطباعة باقية بجانبه.
// مصدر واحد لقواعد الصفحات: CSS الوثيقة (break-before وbreak-after وbreak-inside) يحكم الطباعة ويحكم هذا الملف،
// فلا تُكتب قاعدة مرتين. الخطوات:
//   1. الوثيقة في إطار مخفي بعرض A4 (794 بكسل) وبخطوط المنصة.
//   2. collectBreaks يجمع من الإطار مواضع الكسر المسموحة والإجبارية ورؤوس الجداول.
//   3. planPages (منطق خالص مختبر) يختار حد كل صفحة: لا عنوان وحده أسفل الصفحة، ولا صف جدول مقطوع، ولا سطر يتيم.
//   4. تُرسم المقاطع (html-to-image) وتُركَّب صفحات A4 بهوامشها وترقيمها العربي، ويتكرر رأس الجدول المنقسم.
//   5. jsPDF يجمعها ملفًا، وروابط الفهرس تقفز إلى صفحاتها، وأرقام صفحاتها تُكتب في الفهرس.
import { documentHtml, docId, PAGE_MM, TYPE_SCALE, mmPx, WATERMARK, isLiveDoc, watermarkOf, C } from './doc.js';
import { DOC_LIVE_HEAD_AR, EXPORT_PROGRESS_AR as T } from '../../../supabase/functions/leaders-api/labels.js';

// A4 بدقة 96: 210×297 مم. الهوامش مشتقة من PAGE_MM في doc.js، وهو نفسه مصدر قاعدة @page، والغلاف يبدأ من حافة الورقة
export const PAGE = Object.freeze({ w: mmPx(PAGE_MM.w), h: mmPx(PAGE_MM.h), top: mmPx(PAGE_MM.top), side: mmPx(PAGE_MM.side), bottom: mmPx(PAGE_MM.bottom) });
// pt إلى بكسل بدقة 96
const ptPx = (pt) => (pt * 96) / 72;
const CONTENT_H = PAGE.h - PAGE.top - PAGE.bottom;
// المرحلة 5: الغلاف بلا تذييل، فيمتد إلى حافة الورقة
const FIRST_H = PAGE.h;
const KEEP_NEXT = 110;
const KEEP_LABEL = 30;
const BLOCKISH = new Set(['block', 'flex', 'grid', 'table', 'table-row', 'list-item', 'table-row-group', 'flow-root']);

/**
 * حدود الصفحات من مواضع الكسر. منطق خالص.
 * @param {{ total: number, cands: { y: number, head?: { top: number, bottom: number } | null }[], forced: number[], pageH?: number, firstH?: number }} input
 * cands مواضع كسر مسموحة (أعلى عنصر يبدأ عنده الكسر)، وhead رأس جدول يتكرر في الصفحة التالية إن كان الكسر بين صفوفه.
 * يعيد [{ start, end, head }]: head رأس الجدول الذي يُرسم أعلى الصفحة قبل محتواها
 */
// lines: صناديق أسطر النص والصور وصفوف الجداول [{ top, bottom }]، وheads: صناديق العناوين. القطع لا يقع داخل أي منها أبدًا،
// ولا يبقى عنوان آخر الصفحة بلا سطر بعده: صفحة أقصر قليلًا مقبولة، والسطر المقطوع والعنوان المقسوم غير مقبولين
export function safeEnd(y, s, { lines = [], heads = [] } = {}) {
  let end = y;
  for (let i = 0; i < 8; i++) {
    const inBox = [...lines, ...heads].filter((b) => end > b.top + 0.5 && end < b.bottom - 0.5 && b.top > s + 2).sort((a, b) => a.top - b.top)[0];
    // العنوان اليتيم: الكسر بعد العنوان مباشرة (قبل أول سطر يليه) يرد إلى أعلى العنوان
    const orphan = heads.find((h) => end >= h.bottom - 0.5 && end <= h.bottom + ORPHAN_GAP && h.top > s + 2);
    const back = inBox?.top ?? orphan?.top;
    if (back == null || back >= end) break;
    end = back;
  }
  return end;
}
const ORPHAN_GAP = 48;

export function planPages(input) {
  // المرحلة 6: الصلب الممتلئ مقدَّم على اللين، إلا إن زاد ذلك الوثيقة صفحة؛ فحينها يُقبل أبعد كسر لين يملأ الصفحة أكثر من الصلب
  // (عقد مدى صفحات الشكل document-forms.js يسري على البديل المصور كما على المتجهي)
  const strict = planWith(input, false);
  const loose = planWith(input, true);
  return loose.length < strict.length ? loose : strict;
}

// start: يبدأ التخطيط من موضع بعينه (إعادة التخطيط بعد تصحيح حد صفحة في الرسم، cutFromInk)، وصفحاته كلها بارتفاع المتن
// startHead: رأس الجدول الجاري عند start (إعادة التخطيط داخل جدول طويل)، فلا تفقد الصفحة التالية رأسها المكرر
function planWith({ total, cands, forced = [], pageH = CONTENT_H, firstH = FIRST_H, lines = [], heads = [], start = 0, startHead = null }, preferFill) {
  const ys = [...cands].sort((a, b) => a.y - b.y);
  const fs = [...new Set(forced)].sort((a, b) => a - b);
  const pages = [];
  let s = start, head = startHead;
  for (let guard = 0; s < total - 2 && guard < 500; guard++) {
    const room = (pages.length || start > 0 ? pageH : firstH) - (head ? head.bottom - head.top : 0);
    const limit = s + room;
    if (limit >= total) { pages.push({ start: s, end: total, head }); break; }
    // كسران إجباريان متقاربان (نهاية صفحة القرار وبداية الباب التالي) لا يصنعان صفحة فارغة بينهما
    const f = fs.find((y) => y > s + 40 && y <= limit);
    let end, next = null;
    if (f != null) end = f;
    else {
      // أبعد كسر مسموح يملأ الصفحة، بشرط ألا تبقى الصفحة شبه فارغة؛ فإن لم يوجد فأي كسر مسموح، ثم القطع عند الحد
      // المرحلة 5: الكسر اللين (soft) داخل كتلة break-inside: avoid يُقبل حين لا كسر صلب يملأ الصفحة، فلا تبقى صفحة تحت 25%
      const ok = ys.filter((c) => c.y > s + 2 && c.y <= limit);
      const hard = ok.filter((c) => !c.soft);
      // تصور مقاس التسليم: الصفحة لا تُقبل دون 70% امتلاءً بكسر صلب، وإلا فالكسر اللين داخل الكتلة
      const full = hard.filter((c) => c.y >= s + room * 0.7);
      const softFull = ok.filter((c) => c.soft && c.y >= s + room * 0.7);
      const sparse = preferFill && full.length && softFull.at(-1)?.y > full.at(-1).y;
      const pick = (sparse ? softFull : full.length ? full : softFull.length ? softFull : hard.length ? hard : ok).at(-1);
      if (pick) { end = pick.y; next = pick.head || null; }
      else {
        // لا كسر مسموح في النافذة: الحد نفسه إن وقع في فراغ واضح (4 بكسل فأكثر عن أي سطر)، وإلا أعلى آخر سطر أو صندوق يبدأ فيها
        const boxes = [...lines, ...heads];
        const clear = !boxes.some((b) => limit > b.top - 4 && limit < b.bottom + 4);
        const tops = boxes.map((b) => b.top).filter((y) => y > s + 2 && y <= limit).sort((a, b) => a - b);
        end = clear || !tops.length ? limit : tops.at(-1);
      }
      const safe = safeEnd(end, s, { lines, heads });
      if (safe > s + 2) end = safe;
      // رجع الحد فوق رأس الجدول: الرأس نفسه يبدأ الصفحة التالية، فلا يُكرر فوقه نسخة ثانية
      if (next && end < next.bottom - 0.5) next = null;
    }
    // forced: الحد كسر إجباري (باب جديد)، فيبقى وسمه ولو صُحح موضعه بعد الرسم (cutFromInk ينزل به أولًا)
    pages.push(f != null ? { start: s, end, head, forced: true } : { start: s, end, head });
    s = end;
    head = next;
  }
  return pages;
}

/** رأس الجدول الجاري عند y: آخر كسر عند y أو قبله يحمل رأسًا ينتهي فوق y (القاعدة التي يكرر بها planWith الرأس). منطق خالص */
export function headAt(cands, y) {
  let last = null;
  for (const c of cands) if (c.y <= y + 0.5 && (!last || c.y >= last.y)) last = c;
  const h = last?.head;
  return h && h.bottom <= y + 0.5 && (h.end == null || y < h.end - 2) ? h : null;
}

/**
 * اسم الباب في ترويسة صفحة، كما تفعل string(chapter) في الطباعة: أول باب يبدأ في الصفحة، وإلا آخر باب بدأ قبلها. منطق خالص.
 * @param {{ y: number, text: string }[]} heads عناوين الأبواب بمواضعها
 */
// الصفحة التي تبدأ بتتمة باب سابق تحمل اسمه هو (لا اسم باب يبدأ في أسفلها): الباب الجديد يُسمّي الصفحة إن بدأ في أعلاها
export const HEAD_TOP = 80;
export function chapterAt(heads, start, end) {
  let cur = '';
  for (const h of [...heads].sort((a, b) => a.y - b.y)) {
    if (h.y < start) cur = h.text;
    else if (h.y < end) return !cur || h.y - start <= HEAD_TOP ? h.text : cur;
    else break;
  }
  return cur;
}

/** الفهرس الجانبي (outline) من عناوين الأبواب: [{ title, page }] بترقيم يبدأ من 1، بلا فارغ ولا تكرار متتال. منطق خالص */
export function outlineItems(heads, pageOf) {
  const out = [];
  for (const h of [...heads].sort((a, b) => a.y - b.y)) {
    const title = String(h.text || '').replace(/\s+/g, ' ').trim();
    if (!title || out.at(-1)?.title === title) continue;
    out.push({ title, page: Math.max(0, pageOf(h.y)) + 1 });
  }
  return out;
}

/** يثبّت الرقم المرجعي مرة واحدة: الغلاف والتذييل وترويسة الطباعة من المصدر نفسه. منطق خالص. */
export const withDocId = (meta = {}) => (meta.id ? meta : { ...meta, id: docId(meta.kind || 'DOC') });

// ── القياس في الإطار ──
const rectOf = (el, base) => { const r = el.getBoundingClientRect(); return { top: r.top - base, bottom: r.bottom - base, left: r.left, right: r.right }; };

/** مواضع الكسر من قواعد CSS في الوثيقة المرسومة: { total, cands, forced } */
export function collectBreaks(doc, pageH = CONTENT_H) {
  const win = doc.defaultView;
  const root = doc.querySelector('.sheet');
  const base = root.getBoundingClientRect().top;
  const total = Math.ceil(root.getBoundingClientRect().height);
  const avoid = [], after = [], forced = [], raw = [], lines = [], heads = [], forcedTops = [];
  for (const el of root.querySelectorAll('*')) {
    const cs = win.getComputedStyle(el);
    if (!BLOCKISH.has(cs.display)) continue;
    const r = rectOf(el, base);
    if (r.bottom - r.top < 1 && cs.breakBefore !== 'page') continue;
    // عنصر بطول الصفحة تقريبًا (الغلاف الختامي) يبدأ عند أعلاه بلا هامش، فلا يفيض عن صفحته
    if (cs.breakBefore === 'page' && r.top > 4) { if (r.bottom - r.top >= pageH - FORCED_PAD - 4) forced.push(Math.floor(r.top)); else forcedTops.push(Math.floor(r.top)); }
    if ((cs.breakInside === 'avoid' || cs.breakInside === 'avoid-page') && r.bottom - r.top < pageH * 0.9) avoid.push(r);
    // المرحلة 6: break-after: page كسر إجباري عند نهايته، والغلاف (أول الوثيقة) ما داخله لين لا يُختار ولو جاوز طوله 90% من الصفحة
    if (cs.breakAfter === 'page' && r.bottom > 4) { forced.push(Math.floor(r.bottom)); if (r.top < 4) avoid.push(r); }
    // العنوان: h1-h4 ورأس القسم، وتسمية الحقل ذات الشريط (.cp-f > b مثل «كيف يحدث التغيير») فلا تبقى وحدها أسفل الصفحة
    const isHead = /^H[1-4]$/.test(el.tagName) || (el.tagName === 'HEADER' && el.parentElement?.classList.contains('sec'))
      || (el.tagName === 'B' && el.parentElement?.classList.contains('cp-f') && el === el.parentElement.firstElementChild);
    if (isHead && r.bottom - r.top < pageH * 0.4) heads.push(r);
    if (/^(IMG|SVG|CANVAS|FIGURE|TR)$/i.test(el.tagName) && r.bottom - r.top < pageH * 0.9) lines.push({ top: r.top, bottom: r.bottom });
    // العنوان يبقى معه نحو أربعة أسطر؛ والوسم الصغير (تسمية حقل) يبقى معه سطره الأول وحده، فلا يمحو بداية الفصل التالي
    // تسمية الحقل لا تمتد حمايتها خارج حقلها: حقل قصير في آخر الباب لا يمنع الكسر قبل الباب التالي فيُترك نصف الصفحة فارغًا
    const isLabel = el.tagName === 'B' && el.parentElement?.classList.contains('cp-f');
    const keep0 = isHead ? KEEP_NEXT : KEEP_LABEL;
    const keep = isLabel ? Math.min(keep0, Math.max(0, rectOf(el.parentElement, base).bottom - r.bottom - 1)) : keep0;
    if (cs.breakAfter === 'avoid' || cs.breakAfter === 'avoid-page' || isHead) after.push({ ...r, keep });
    // break-before: avoid (خاتمة الوثيقة): لا كسر قبله ولا بين أوله وما قبله، فلا تبقى الخاتمة وحدها في صفحة أخيرة
    // النافذة لا تتجاوز أعلى العنصر السابق: «.sec > header + *» لا يمنع الكسر قبل القسم نفسه (فوق رأسه)، وإلا بدأ القسم التالي صفحة جديدة بلا سبب
    if (cs.breakBefore === 'avoid' || cs.breakBefore === 'avoid-page') {
      const prev = el.previousElementSibling;
      const top = prev ? Math.max(r.top - 140, rectOf(prev, base).top) : r.top - 140;
      after.push({ top, bottom: top + 0.5, before: r.top });
    }
    // رأس الجدول يتكرر إن انكسر الجدول بين صفوفه
    let head = null;
    if (el.tagName === 'TR' && el.parentElement?.tagName === 'TBODY') {
      const th = el.closest('table')?.querySelector(':scope > thead');
      // end: أسفل الجدول، فيُعرف عند إعادة التخطيط هل الموضع ما زال داخله (headAt)
      if (th) head = { ...rectOf(th, base), end: rectOf(el.closest('table'), base).bottom };
    }
    // الصف الأخير لا ينتقل وحده مع رأس مكرر إلى صفحة جديدة (صف يتيم): لا كسر قبله، فيبقى مع ما قبله
    const widowRow = el.tagName === 'TR' && el.parentElement?.tagName === 'TBODY' && !el.nextElementSibling && el.previousElementSibling;
    if (!widowRow) raw.push({ y: Math.floor(r.top), head });
    // أسطر الفقرة الطويلة: كسر بين أسطرها، ويبقى سطران على الأقل في كل جانب (orphans وwidows)
    if (doc.createRange && (/^(P|LI|TD|TH|H[1-6]|DT|DD|B|SPAN|SMALL|A)$/.test(el.tagName) || (el.tagName === 'DIV' && !el.firstElementChild))) {
      const range = doc.createRange();
      range.selectNodeContents(el);
      for (const x of range.getClientRects()) if (x.height > 2) lines.push({ top: x.top - base, bottom: x.bottom - base });
      if ((el.tagName === 'P' || el.tagName === 'LI' || el.tagName === 'TD') && r.bottom - r.top > 120) {
        const ls = [...new Set([...range.getClientRects()].map((x) => Math.floor(x.top - base)))].sort((a, b) => a - b);
        ls.slice(2, -2).forEach((y) => raw.push({ y, head, line: true }));
      }
    }
  }
  // ما بعد عنوان لا ينفصل عنه (break-after: avoid): يبقى معه نحو أربعة أسطر من محتواه، لا رأس جدول وحده ولا سطر واحد
  // وما داخل كتلة لا تنقسم يبقى كسرًا لينًا (soft) لا يُختار إلا لتجنب صفحة شبه فارغة (planPages)
  // هامش أمان عند الكسر الإجباري قبل الباب (break-before): الحد فوق أعلى الباب بقليل في الفراغ الذي قبله، لا عند حافة خطه العلوي،
  // فلا يقع خط الباب أو عنوانه في أسفل الصفحة السابقة إن انزاح المرسوم عن المقيس. لا يتجاوز آخر حبر قبله
  for (const f of forcedTops) forced.push(forcedCut(f, [...lines, ...heads]));
  const cands = raw.filter((c) => c.y > 0
    && !after.some((a) => (a.before != null ? c.y > a.top && c.y <= a.before + 1 : c.y >= a.bottom - 1 && c.y - a.bottom < (a.keep ?? KEEP_NEXT))))
    .map((c) => (avoid.some((a) => c.y > a.top + 1 && c.y < a.bottom - 1) ? { ...c, soft: true } : c));
  return { total, cands, forced, lines, heads };
}

/** موضع الكسر الإجباري قبل باب أعلاه f: FORCED_PAD فوقه في الفراغ، ولا يعلو آخر صندوق حبر ينتهي فوقه. منطق خالص */
export const FORCED_PAD = 6;
export function forcedCut(f, boxes = [], pad = FORCED_PAD) {
  let y = f - pad;
  for (const b of boxes) if (b.bottom <= f + 0.5 && b.bottom > y) y = Math.ceil(b.bottom);
  return Math.max(1, Math.min(f, y));
}

// ── سلامة الحد بعد الرسم (2026-12-15): القطع لا يمر في حبر أبدًا ──
// المقيس في الإطار والمرسوم في نسخة html-to-image تخطيطان قد ينزاح أحدهما عن الآخر قليلًا، فيقع الحد داخل عنوان باب فيُرى نصفه
// أسفل صفحة وبقيته أعلى التالية. قبل تثبيت كل صفحة يُفحص شريط رفيع حول الحد في المرسوم نفسه (أسفل المتن وأعلى الصفحة التالية):
// إن لمس الحبرُ الحد رُفع الحد إلى أقرب صف أبيض فوقه وانتقل الباقي إلى الصفحة التالية، ثم يُعاد تخطيط ما بعده.
export const CUT_STRIP = 48;
export const CUT_CLEAR = 2;
/**
 * الحد الآمن من صفوف الحبر حوله. منطق خالص.
 * ink: صف لكل بكسل CSS من y0 (true حبر). end: الحد المقترح. min/max: أدنى الحد وأقصاه (لا تُفرغ الصفحة ولا تجاوز مساحة متنها).
 * الحد سليم إن خلت الصفوف [end-clear, end+clear) من الحبر؛ وإلا أقرب حد سليم: فوقه أولًا (يُحمل الباقي إلى التالية)، أو تحته أولًا
 * عند الكسر الإجباري (down): الباب يبدأ بعد آخر سطر قبله، فلا يُرحَّل سطر من الباب السابق إلى صفحة الباب. وإلا الحد نفسه
 * @param {ArrayLike<boolean|number>} ink @param {number} y0 @param {number} end @param {{ min?: number, max?: number, clear?: number, down?: boolean }} [o]
 */
export function cutFromInk(ink, y0, end, { min = -Infinity, max = Infinity, clear = CUT_CLEAR, down = false } = {}) {
  const at = (y) => { const i = Math.floor(y - y0); return i >= 0 && i < ink.length ? !!ink[i] : false; };
  const inStrip = (y) => y - clear >= y0 && y + clear <= y0 + ink.length;
  // الحد الكسري يُفحص بكل صف يلمس نافذته، فلا يختلف الحكم بموضع شبكة الصفوف
  const clean = (y) => { for (let r = Math.floor(y - clear); r < Math.ceil(y + clear); r++) if (at(r)) return false; return true; };
  if (clean(end)) return end;
  const e = Math.round(end);
  for (let d = 1; d <= ink.length; d++) {
    const up = e - d, dn = e + d;
    const okUp = up > min && inStrip(up) && clean(up);
    const okDn = dn <= max && inStrip(dn) && clean(dn);
    if (down && okDn) return dn;
    if (okUp) return up;
    if (okDn) return dn;
  }
  // لا صف أبيض في الشريط: الحد كما هو (يُسجَّل حبرًا، ولا تُقص صفحة بلا حد)
  return end;
}
/** الحد في فراغ ينزل إلى ما فوق أول حبر تحته بالهامش (FORCED_PAD)، ما دام الفراغ متصلًا ولم يجاوز max. منطق خالص */
export function snapAboveInk(ink, y0, end, { max = Infinity, pad = FORCED_PAD } = {}) {
  const from = Math.ceil(end - y0);
  for (let i = Math.max(0, from); i < ink.length; i++) {
    if (!ink[i]) continue;
    const y = y0 + i - pad;
    return y > end && y <= max ? y : end;
  }
  return end;
}

/** صفوف الحبر في لوحة مقطع مرسوم بين y0 وy1 (بكسل CSS من أعلى الوثيقة)، chStart أعلى المقطع.
 * الحبر بكسل داكن (كل قناة دون INK_DARK: النص والخطوط، لا الخلفيات الفاتحة). والأعمدة الداكنة في الشريط كله تقريبًا خطوط رأسية
 * (حد جدول أو شريط جانبي) يمر الحد بها بلا قطع لشيء، فتُستثنى إن كانت ضيقة */
export const INK_DARK = 160;
export function inkRows(canvas, y0, y1, chStart, scale) {
  const n = Math.max(0, Math.ceil(y1 - y0));
  const out = new Uint8Array(n);
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const x = Math.round(PAGE.side * scale), w = Math.round((PAGE.w - 2 * PAGE.side) * scale);
    const top = Math.max(0, Math.round((y0 - chStart) * scale));
    const h = Math.min(canvas.height - top, Math.ceil(n * scale));
    if (h <= 0) return out;
    const px = ctx.getImageData(x, top, w, h).data;
    const off = Math.round((y0 - chStart) * scale) - top;
    const dark = (row, col) => { const i = (row * w + col) * 4; return px[i] < INK_DARK && px[i + 1] < INK_DARK && px[i + 2] < INK_DARK; };
    const colInk = new Uint16Array(w);
    for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) if (dark(row, col)) colInk[col]++;
    const rule = new Uint8Array(w);
    let rules = 0;
    for (let col = 0; col < w; col++) if (colInk[col] >= h * 0.9) { rule[col] = 1; rules++; }
    // أعمدة «خطوط» كثيرة: ليست خطوطًا رأسية بل كتلة داكنة، فلا يُستثنى منها شيء
    const skip = rules <= w * 0.05 ? rule : new Uint8Array(w);
    for (let row = 0; row < h; row++) {
      for (let col = 0; col < w; col++) if (!skip[col] && dark(row, col)) { const r = Math.floor((row + off) / scale); if (r >= 0 && r < n) out[r] = 1; break; }
    }
  } catch { /* لوحة غير مقروءة: لا تصحيح */ }
  return out;
}

/** صفوف غير بيضاء في عرض الصفحة كله (أي قناة دون INK_TINT): الخطوط الذهبية والأشرطة الملونة والخلفيات الفاتحة والصور إلى الحافة.
 * أعم من inkRows: يُتخطى بها الفراغ بعد الكسر الإجباري (snapAboveInk) فلا يسقط محتوى فاتح بين صفحتين، ويُفضَّل بها الحد أولًا */
export const INK_TINT = 245;
export function tintRows(canvas, y0, y1, chStart, scale) {
  const n = Math.max(0, Math.ceil(y1 - y0));
  const out = new Uint8Array(n);
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const w = canvas.width;
    const top = Math.max(0, Math.round((y0 - chStart) * scale));
    const h = Math.min(canvas.height - top, Math.ceil(n * scale));
    if (h <= 0) return out;
    const px = ctx.getImageData(0, top, w, h).data;
    const off = Math.round((y0 - chStart) * scale) - top;
    for (let row = 0; row < h; row++) {
      for (let col = 0; col < w; col++) { const i = (row * w + col) * 4; if (px[i] < INK_TINT || px[i + 1] < INK_TINT || px[i + 2] < INK_TINT) { const r = Math.floor((row + off) / scale); if (r >= 0 && r < n) out[r] = 1; break; } }
    }
  } catch { /* لوحة غير مقروءة */ }
  return out;
}
/** الحد الآمن: صف خالٍ من كل لون أولًا (لا يُشطر خط ذهبي ولا صورة ولا شريط ملون)، وإلا خالٍ من الحبر الداكن. منطق خالص */
export function safeCut(dark, tint, y0, end, o = {}) {
  const t = cutFromInk(tint, y0, end, o);
  if (cleanAt(tint, y0, t, o.clear)) return t;
  return cutFromInk(dark, y0, end, o);
}

// ── الرسم ──
// البديل المصور (تصور الفخامة، المرحلة 1، الخيار ب): المسار المتجهي على الخادم هو الأصل، وهذا الملف بديل حين يتعذر.
// مقياس 3 (نحو 288 نقطة في البوصة) بدل 2، ولا طبقة نص خفية: jsPDF لا يشكّل الحروف العربية بلا خط مضمّن، وطبقة بحروف
// منفصلة تضلل البحث والنسخ. فيُعلَّم الملف صراحة: «نسخة مصورة» في تذييل كل صفحة، وscanned-copy في كلماته المفتاحية
// (scripts/pdf-path.mjs يقرؤها). المقاطع تقصر بالمقياس فتبقى اللوحة دون حد مساحتها في Safari
export const RASTER_SCALE = 3;
export const SCANNED_NOTE_AR = 'نسخة مصورة';
// حد Safari مساحة لا ارتفاع: 16777216 بكسل للوحة، فعرض الصفحة 794 بمقياس 3 يحتمل نحو 2340 بكسل CSS (صفحتان إلا قليلًا)، لا 3000
const CANVAS_AREA = 16 * 1024 * 1024;
export const CHUNK_PX = (scale) => Math.min(Math.floor(9000 / scale), Math.floor(CANVAS_AREA / (Math.ceil(PAGE.w * scale) * scale)) - 1);
const sanitize = (s) => String(s || 'وثيقة').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);

// المرحلة 30: الترويسة والتذييل يُرسمان على لوحات من مستند الإطار (حيث حُمّلت خطوط الوثيقة) بعد انتظار الخطين بوزنهما وحجمهما،
// كما فعلت المرحلة 28 بالعلامة المائية، فلا يقعان على الخط البديل. CHROME_FONTS مصدر الخطين للرسم والانتظار معًا
export const CHROME_FONTS = Object.freeze({ ar: '"Noto Kufi Arabic", sans-serif', latin: '"Noto Sans", sans-serif' });
export async function loadChromeFonts(doc, scale = 2, sample = 'صفحة ١') {
  const px = ptPx(TYPE_SCALE.footer) * scale;
  try {
    await Promise.all([doc.fonts?.load?.(`400 ${px}px "Noto Kufi Arabic"`, sample), doc.fonts?.load?.(`400 ${px}px "Noto Sans"`, 'MI-CP-0 V1')]);
  } catch { /* الخط البديل أهون من فشل الملف */ }
}

// التذييل: «صفحة N من M» والرقم المرجعي بالسلم نفسه (7.5pt وزن 400)، والترويسة: اسم الباب في الطرف المقابل للجهة
// status: سطر حالة الوثيقة (meta.statusLine) في وسط التذييل، كما يكتبه @bottom-center لمولّد الخادم
function footer(ctx, n, of, scale, line, status = '') {
  const y = (PAGE.h - PAGE.bottom / 2) * scale;
  ctx.save();
  if (status) {
    ctx.fillStyle = TYPE_SCALE.footerColor;
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.font = `400 ${ptPx(TYPE_SCALE.footer) * scale}px ${CHROME_FONTS.ar}`;
    ctx.fillText(status, (PAGE.w / 2) * scale, y - ptPx(TYPE_SCALE.footer) * 1.6 * scale);
  }
  ctx.fillStyle = TYPE_SCALE.footerColor;
  ctx.direction = 'rtl';
  ctx.textAlign = 'left';
  ctx.font = `400 ${ptPx(TYPE_SCALE.footer) * scale}px ${CHROME_FONTS.ar}`;
  ctx.fillText(`صفحة ${n} من ${of} · ${SCANNED_NOTE_AR}`, PAGE.side * scale, y);
  ctx.direction = 'ltr';
  ctx.textAlign = 'right';
  ctx.font = `400 ${ptPx(TYPE_SCALE.footer) * scale}px ${CHROME_FONTS.latin}`;
  ctx.fillText(line, (PAGE.w - PAGE.side) * scale, y);
  ctx.restore();
}
// x0: أول بكسل بعد صندوق علامة Milestone في الترويسة (يقاس من #pdf-head .ph-mi) وهامش ثابت، فلا يُكتب الباب فوق العلامة
export const HEAD_GAP = 10;
// xr: حافة رمز القادة اليسرى (تصور مقاس التسليم 2026-12-12): الباب يُكتب بجانب الرمز يمينًا، محاذاة يمين
function chapterHead(ctx, text, scale, x0 = PAGE.side, xr = null) {
  if (!text) return;
  ctx.save();
  ctx.fillStyle = TYPE_SCALE.footerColor;
  ctx.direction = 'rtl';
  ctx.textAlign = xr != null ? 'right' : 'left';
  if (xr != null) x0 = xr;
  ctx.font = `400 ${ptPx(TYPE_SCALE.footer) * scale}px ${CHROME_FONTS.ar}`;
  ctx.fillText(text.length > 60 ? `${text.slice(0, 59)}…` : text, x0 * scale, (PAGE.top / 2 + 9) * scale);
  ctx.restore();
}

// ── ضبط الفراغات (قرار المالك 2026-11-27): ما يبقى أسفل صفحة آخر الباب تملؤه زخرفة رصينة من الهوية نفسها ──
// شبكة المعين الخافتة التي على الغلاف (LATTICE في doc.js) تتلاشى من أعلى، وفي رأسها علامة Milestone (معين ذهبي) بين خطين رفيعين.
// خلفية بشفافية منخفضة لا صورة خارجية، ولا تمس المتن: تبدأ بعد آخر سطر بفاصل ORNAMENT_PAD وتنتهي قبل التذييل.
// cap: أقصى ارتفاع للزخرفة نسبةً إلى المتن، مثبتة فوق التذييل، فلا تبدو صفحة بسطور قليلة صفحةً منقوشة فارغة
export const ORNAMENT = Object.freeze({ min: 0.22, pad: mmPx(8), cell: 40, lattice: 0.07, mark: 0.55, rule: 0.35, cap: 0.4, big: 0.6, capBig: 0.6 });
/** الفراغ أسفل صفحة من الخطة نسبةً إلى مساحة المتن، ومنطقة الزخرفة (بكسل الصفحة)، أو null إن كان الفراغ دون الحد. منطق خالص */
export function pageGap(p, k, { pageH = CONTENT_H, top = PAGE.top, headH = 0 } = {}) {
  if (!p || k === 0) return { ratio: 0, zone: null };
  const used = headH + (p.end - p.start);
  const gap = Math.max(0, pageH - used);
  const ratio = gap / pageH;
  // فراغ كبير (فوق big): سقف أعلى للزخرفة (capBig) فتبدأ قرب منتصف الفراغ ولا يبقى شريط أبيض بين المتن والنقش
  const cap = ratio > ORNAMENT.big ? Math.max(ORNAMENT.capBig, ratio - 0.12) : ORNAMENT.cap;
  const y1 = top + pageH - mmPx(4), y0 = Math.max(top + used + ORNAMENT.pad, y1 - pageH * cap);
  return { ratio, zone: ratio >= ORNAMENT.min && y1 - y0 > mmPx(20) ? { y0, y1 } : null };
}
function drawOrnament(ctx, zone, scale) {
  const x0 = PAGE.side, x1 = PAGE.w - PAGE.side, w = x1 - x0, h = zone.y1 - zone.y0;
  const off = ctx.canvas.ownerDocument.createElement('canvas');
  off.width = Math.ceil(w * scale); off.height = Math.ceil(h * scale);
  const o = off.getContext('2d');
  o.scale(scale, scale);
  // شبكة المعين: خط 0.6 بلون الجرافيت، كما على الغلاف
  o.strokeStyle = C.graphite; o.lineWidth = 0.6; o.globalAlpha = ORNAMENT.lattice;
  const n = ORNAMENT.cell, half = n / 2;
  o.beginPath();
  for (let gy = -n; gy < h + n; gy += n) for (let gx = -n; gx < w + n; gx += n) {
    o.moveTo(gx, gy + half); o.lineTo(gx + half, gy); o.lineTo(gx + n, gy + half); o.lineTo(gx + half, gy + n); o.closePath();
  }
  o.stroke();
  // تلاشٍ من أعلى (لا حد صلب تحت المتن) ومن الجانبين
  o.globalAlpha = 1; o.globalCompositeOperation = 'destination-in';
  const gv = o.createLinearGradient(0, 0, 0, h);
  gv.addColorStop(0, 'rgba(0,0,0,0)'); gv.addColorStop(Math.min(0.5, mmPx(30) / h), 'rgba(0,0,0,1)'); gv.addColorStop(1, 'rgba(0,0,0,1)');
  o.fillStyle = gv; o.fillRect(0, 0, w, h);
  const gh = o.createLinearGradient(0, 0, w, 0);
  gh.addColorStop(0, 'rgba(0,0,0,0)'); gh.addColorStop(0.18, 'rgba(0,0,0,1)'); gh.addColorStop(0.82, 'rgba(0,0,0,1)'); gh.addColorStop(1, 'rgba(0,0,0,0)');
  o.fillStyle = gh; o.fillRect(0, 0, w, h);
  ctx.drawImage(off, x0 * scale, zone.y0 * scale);
  // علامة الختام: معين ذهبي بين خطين رفيعين
  const cx = PAGE.w / 2, cy = zone.y0 + mmPx(6), r = 5;
  ctx.save();
  ctx.globalAlpha = ORNAMENT.rule; ctx.strokeStyle = C.gold; ctx.lineWidth = 0.6 * scale;
  ctx.beginPath(); ctx.moveTo((cx - 60) * scale, cy * scale); ctx.lineTo((cx - r - 6) * scale, cy * scale);
  ctx.moveTo((cx + r + 6) * scale, cy * scale); ctx.lineTo((cx + 60) * scale, cy * scale); ctx.stroke();
  ctx.globalAlpha = ORNAMENT.mark; ctx.fillStyle = C.gold;
  ctx.beginPath(); ctx.moveTo(cx * scale, (cy - r) * scale); ctx.lineTo((cx + r) * scale, cy * scale); ctx.lineTo(cx * scale, (cy + r) * scale); ctx.lineTo((cx - r) * scale, cy * scale); ctx.closePath(); ctx.fill();
  ctx.restore();
}

// المرحلة 28: العلامة المائية للحية طبقةٌ بـ jsPDF فوق كل صفحة (الغلاف معها)، بشفافية GState لا بلون مخفف في الصورة.
// النص العربي يُشكَّل في لوحة (jsPDF لا يصل الحروف العربية) ويُضاف صورة شفافة، والزاوية والحجم واللون من WATERMARK في doc.js
// صفحة الملف بالنقاط من PAGE_MM (مقاس التسليم 25 × 20.05)
const PT_MM = 72 / 25.4;
const SHEET = { w: +(PAGE_MM.w * PT_MM).toFixed(2), h: +(PAGE_MM.h * PT_MM).toFixed(2) };
// اللوحة تُنشأ من مستند الإطار الذي حُمّلت فيه خطوط الوثيقة، وننتظر الخط بوزنه وحجمه قبل الرسم فلا يقع على الخط البديل
export async function watermarkCanvas(scale = 2, doc = document, W = WATERMARK) {
  const font = `500 ${ptPx(W.size) * scale}px "Noto Kufi Arabic"`;
  try { await doc.fonts?.load?.(font, W.text); } catch { /* الخط البديل أهون من فشل الملف */ }
  const c = doc.createElement('canvas');
  c.width = PAGE.w * scale; c.height = PAGE.h * scale;
  const ctx = c.getContext('2d');
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((-W.angle * Math.PI) / 180);
  ctx.fillStyle = W.color;
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `500 ${ptPx(W.size) * scale}px "Noto Kufi Arabic", sans-serif`;
  ctx.fillText(W.text, 0, 0);
  return c.toDataURL('image/png');
}
// W.cover === false: الغلاف بلا علامة (نسخة الإرسال)، فتبدأ من الصفحة الثانية
export function stampWatermark(pdf, png, W = WATERMARK) {
  const n = pdf.getNumberOfPages();
  for (let i = W.cover === false ? 2 : 1; i <= n; i++) {
    pdf.setPage(i);
    pdf.saveGraphicsState();
    pdf.setGState(new pdf.GState({ opacity: W.opacity }));
    pdf.addImage(png, 'PNG', 0, 0, SHEET.w, SHEET.h, 'mi-watermark', 'FAST');
    pdf.restoreGraphicsState();
  }
  return n;
}

/**
 * يبني ملف PDF ويعيده Blob. meta وbody كما يبنيهما قالب الوثيقة (capstoneReport)
 * @param {{ onProgress?: (t: string) => void, scale?: number }} [opts]
 */
// ── خطوط الرسم من مستند الإطار (إصلاح التداخل 2026-12-09) ──
export const BODY_FONTS = Object.freeze(['400 14px "MI Naskh"', '700 14px "MI Naskh"']);
export async function loadBodyFonts(doc, sample = 'المبادرة ١٢٣ والمستفيدون') {
  try { await Promise.all(BODY_FONTS.map((f) => doc.fonts?.load?.(f, sample))); await doc.fonts?.ready; } catch { /* البديل أهون من فشل الملف */ }
}
const famOf = (s) => String(s || '').split(',').map((f) => f.trim().replace(/["']/g, '')).filter(Boolean);
/** العائلات المستعملة في مستند الإطار بنافذته هو */
export function usedFamilies(doc) {
  const win = doc.defaultView, out = new Set();
  for (const el of doc.querySelectorAll('*')) for (const f of famOf(win.getComputedStyle(el).fontFamily)) out.add(f);
  return [...out];
}
/** العائلات المعرَّفة بـ @font-face في مستند الإطار */
export function faceFamilies(doc) {
  const out = new Set();
  const walk = (list) => { for (const r of list) { if (r.type === 5) out.add(famOf(r.style.getPropertyValue('font-family'))[0]); else if (r.cssRules) walk(r.cssRules); } };
  for (const sh of doc.styleSheets) { try { walk(sh.cssRules); } catch { /* أصل آخر */ } }
  return [...out];
}
/** كل @font-face في مستند الإطار لعائلة مستعملة فيه، وروابط /fonts/ فيها data URI */
export async function frameFontCSS(doc, get = fetchAsset) {
  const used = new Set(usedFamilies(doc));
  const rules = [];
  const walk = (list) => { for (const r of list) { if (r.type === 5) { if (used.has(famOf(r.style.getPropertyValue('font-family'))[0])) rules.push(r.cssText); } else if (r.cssRules) walk(r.cssRules); } };
  for (const sh of doc.styleSheets) { try { walk(sh.cssRules); } catch { /* ورقة من أصل آخر */ } }
  if (!rules.length) return null;
  const memo = new Map();
  const data = (path) => { if (!memo.has(path)) memo.set(path, get(path, 'data').catch(() => null)); return memo.get(path); };
  const outs = await Promise.all(rules.map(async (css) => {
    const parts = await Promise.all([...css.matchAll(LOCAL_URL)].map((m) => data(m[2])));
    let i = 0;
    return css.replace(LOCAL_URL, (u) => { const d = parts[i++]; return d ? `url(${d})` : u; });
  }));
  return outs.join('\n');
}
/** هل منطقة الزخرفة بيضاء في الصفحة المرسومة (لا حبر تحتها) */
export function zoneIsBlank(ctx, zone, scale) {
  try {
    const x = Math.round(PAGE.side * scale), w = Math.round((PAGE.w - 2 * PAGE.side) * scale);
    const y = Math.round(zone.y0 * scale) - Math.round(4 * scale), h = Math.round((zone.y1 - zone.y0) * scale);
    const px = ctx.getImageData(x, Math.max(0, y), w, h).data;
    for (let i = 0; i < px.length; i += 16) if (px[i] < 200 || px[i + 1] < 200 || px[i + 2] < 200) return false;
    return true;
  } catch { return true; }
}

export async function buildPdf(meta0, body, { onProgress = () => {}, scale = RASTER_SCALE } = {}) {
  // الرقم المرجعي يُولَّد مرة واحدة فيطابق الغلافُ التذييلَ
  const meta = withDocId(meta0);
  // التقدم: النص كما كان (onProgress(text))، ومعه نسبة حقيقية { pct } لمن يعرضها (export-progress.js)
  const tell = (text, pct) => onProgress(text, { pct, mode: 'determinate' });
  tell(T.prepare, 2);
  const [{ toCanvas, getFontEmbedCSS }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')]);
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  Object.assign(frame.style, { position: 'fixed', top: '0', left: '-12000px', width: `${PAGE.w}px`, height: `${PAGE.h}px`, border: '0', opacity: '0', pointerEvents: 'none' });
  frame.srcdoc = documentHtml({ ...meta, selfFonts: true }, body, { pdf: true });
  document.body.appendChild(frame);
  try {
    await new Promise((ok) => { frame.onload = ok; });
    const doc = frame.contentDocument;
    await doc.fonts.ready;
    // خط المتن يُحمَّل صراحة بوزنيه قبل القياس، فلا تُقاس الصفحات بخط والرسم بآخر
    await loadBodyFonts(doc);
    await Promise.all([...doc.images].map((im) => (im.complete ? null : new Promise((ok) => { im.onload = ok; im.onerror = ok; }))));
    tell(T.prepare, 5);
    const root = doc.querySelector('.sheet');
    // الغلاف المؤسسي (بجهة) صفحة كاملة إلى الحافة؛ والوثيقة بلا جهة تبقي هامشها السفلي في الصفحة الأولى
    const breaks = collectBreaks(doc);
    let plan = planPages({ ...breaks, firstH: meta.brand ? FIRST_H : PAGE.h - PAGE.bottom });
    // موضع في فراغ متروك بين صفحتين (بعد كسر إجباري) يتبع الصفحة التالية
    const pageOf = (y) => { const i = plan.findIndex((p) => y < p.end); return i < 0 ? plan.length - 1 : i; };

    // أرقام صفحات الفهرس تُكتب في مواضعها المحجوزة قبل الرسم (لا يتغير بها التخطيط)
    const base = root.getBoundingClientRect().top;
    const links = [];
    for (const a of doc.querySelectorAll('a[href^="#"]')) {
      const target = doc.getElementById(a.getAttribute('href').slice(1));
      if (!target) continue;
      const slot = a.closest('li')?.querySelector('.cp-pgno');
      const r = a.closest('li')?.getBoundingClientRect() || a.getBoundingClientRect();
      links.push({ top: r.top - base, h: r.height, left: r.left, w: r.width, at: target.getBoundingClientRect().top - base, slot });
    }
    const writeToc = () => links.map((l) => { l.to = pageOf(l.at); if (l.slot) l.slot.textContent = String(l.to + 1); return l.to; }).join(',');
    let toc = writeToc();

    // html-to-image يجمع الخطوط المستعملة بـ instanceof HTMLElement من نافذة التطبيق، وعناصر الإطار من نافذة أخرى فلا يتجاوز الجذر:
    // فيسقط خط المتن النسخي (MI Naskh) من الرسم، فيُرسم المتن بخط بديل أعرض داخل صناديق قيست بالنسخي فيركب النص ما بعده
    // (تداخل الملخص التنفيذي والمسرد، 2026-12-09). الخطوط هنا من مستند الإطار نفسه: كل @font-face لعائلة مستعملة فيه، مضمَّنة
    const fontEmbedCSS = await frameFontCSS(doc).catch(() => null) || await getFontEmbedCSS(root);
    // للاختبار: العائلات المستعملة التي لها @font-face في الإطار، وما ضُمِّن منها في الرسم
    if (typeof window !== 'undefined') { const faces = faceFamilies(doc).filter((f) => usedFamilies(doc).includes(f)); window.__pdfFonts = { faces, missing: faces.filter((f) => !fontEmbedCSS.includes(f)) }; }
    // ترويسة الصفحات بعد الغلاف (doc.js runningHead): تُرسم مرة وتتكرر
    const headEl = doc.getElementById('pdf-head');
    const miBox = headEl?.querySelector('.ph-mi')?.getBoundingClientRect();
    const ldBox = headEl?.querySelector('.ph-ld')?.getBoundingClientRect();
    const headXR = ldBox && ldBox.width ? ldBox.left - headEl.getBoundingClientRect().left - HEAD_GAP : null;
    const headX = miBox && miBox.width ? Math.max(PAGE.side, miBox.right - headEl.getBoundingClientRect().left + HEAD_GAP) : PAGE.side;
    const runHead = headEl ? await toCanvas(headEl, { width: PAGE.w, height: PAGE.top, pixelRatio: scale, fontEmbedCSS, backgroundColor: '#ffffff', cacheBust: false }) : null;
    // الغلاف الختامي (doc.js backCover): صفحته بأرضية جرافيتية تملأ الورقة، بلا ترويسة ولا تذييل ولا زخرفة
    const backEl = root.querySelector('[data-back]');
    const backTop = backEl ? backEl.getBoundingClientRect().top - base : Infinity;
    // التذييل بالرقم المرجعي للوثيقة، ومعه عنوان الباب لكل صفحة
    // والبصمة المجمّدة معه للمعتمدة (meta.footer، المرحلة 32)
    const line = meta.footer || meta.id;
    const heads = [...doc.querySelectorAll('.sec > header h2, .in-open h2')].map((h) => ({ y: h.getBoundingClientRect().top - base, text: h.textContent.trim() }));
    const PT = SHEET.w / PAGE.w;
    await loadChromeFonts(doc, scale, `${heads.map((h) => h.text).join(' ')} ${DOC_LIVE_HEAD_AR} ${meta.statusLine || ''} صفحة ١ من ٢ ${SCANNED_NOTE_AR}`);
    const forced = new Set(breaks.forced);
    const tableHeads = [...new Map(breaks.cands.filter((c) => c.head).map((c) => [c.head.top, c.head])).values()];
    const total = breaks.total;

    // رسم الخطة كلها. verify: يُفحص الحد في المرسوم قبل تثبيت كل صفحة (cutFromInk)، ويُعاد تخطيط ما بعده إن رُفع
    // groups: مقاطع الرسم الأول بصفحاتها وحدّيها، يعيدها الرسم الثاني كما هي: المرسوم يتبع حدّي مقطعه (html-to-image)، فتبقى
    // الحدود المصححة على صفوفها البيضاء نفسها
    // only: في الرسم الثاني تُعاد مقاطع بعينها (صفحات الفهرس) وتبقى صور غيرها من الأول (prev)، فلا يتضاعف زمن الوثيقة الطويلة.
    // الصفحات تُحفظ صورًا بلا تذييل، والتذييل «صفحة N من M» طبقة فوقها عند التجميع (assemble) فيتبع عدد الصفحات النهائي
    const theads = new Map();
    const draw = async (verify, pass, groups = null, only = null, prev = null) => {
      const starts = [];
      const fills = prev ? [...prev.fills] : [];
      const cuts = prev ? [...prev.cuts] : [];
      const imgs = prev ? [...prev.imgs] : [];
      // المقاطع: صفحات متتالية حتى CHUNK_PX في كل رسم (نحو 2340 بكسل بمقياس 3)، لحد مساحة اللوحة في المتصفحات، ومعها شريط الفحص
      // أسفل آخر صفحة فيها (CUT_STRIP). تُبنى تباعًا لأن رفع حد يعيد تخطيط ما بعده
      let k = 0;
      while (k < plan.length) {
        const from = k;
        let to = k;
        const g = groups?.find((x) => x.from === from);
        if (g) to = g.to;
        else while (to + 1 < plan.length && plan[to + 1].end - plan[from].start <= CHUNK_PX(scale) - CUT_STRIP) to++;
        // المقطع نفسه بحدّيه في الرسم الثاني: المرسوم يتبع بداية المقطع وارتفاعه، فيبقى كما فُحص في الأول
        const ch = g ? { start: g.start, end: g.end } : { start: plan[from].start, end: Math.min(total, plan[to].end + CUT_STRIP) };
        const group = { from, to, ...ch };
        starts.push(group);
        if (only && !only.has(from)) { k = to + 1; continue; }
        // نطاق كل رسم مستقل: الأول 8..90 والثاني 90..97، فلا يقف الشريط عند رقم واحد طوال رسم ثانٍ
        const frac = (to + 1) / Math.max(1, plan.length);
        tell(T.page(to + 1, plan.length), pass === 1 ? 8 + Math.round(82 * frac) : 90 + Math.round(7 * frac));
        const canvas = await toCanvas(root, {
          width: PAGE.w, height: ch.end - ch.start, pixelRatio: scale, fontEmbedCSS, backgroundColor: '#ffffff', cacheBust: false,
          style: { transform: `translateY(${-ch.start}px)`, transformOrigin: 'top right', margin: '0' },
        });
        // رؤوس الجداول التي تتكرر تُقتطع من مقطعها حين تمر
        // كل رؤوس الجداول في المقطع (لا رؤوس الخطة الحالية وحدها): إعادة التخطيط بعد رفع حد قد تكرر رأسًا مرّ في مقطع سابق
        for (const head of tableHeads) {
          if (!theads.has(head.top) && head.top >= ch.start && head.bottom <= ch.end) {
            const hc = document.createElement('canvas');
            hc.width = PAGE.w * scale; hc.height = Math.ceil((head.bottom - head.top) * scale);
            hc.getContext('2d').drawImage(canvas, 0, (head.top - ch.start) * scale, hc.width, hc.height, 0, 0, hc.width, hc.height);
            theads.set(head.top, hc);
          }
        }
        for (; k <= to; k++) {
          const p = plan[k];
          const isBack = p.start >= backTop - 40;
          // سلامة الحد: الصفحة الأخيرة والغلاف الختامي بلا حد بعدهما
          const last = k === plan.length - 1;
          if (!last && !isBack && plan[k + 1].start < backTop - 40) {
            const y0 = Math.floor(Math.max(p.start, p.end - CUT_STRIP)), y1 = Math.ceil(Math.min(ch.end, p.end + CUT_STRIP));
            const ink = inkRows(canvas, y0, y1, ch.start, scale);
            const tint = verify ? tintRows(canvas, y0, y1, ch.start, scale) : null;
            // أقرب صف أبيض في شريط الفحص: لا يرتفع فوق بداية الصفحة، ولا ينزل بها عن مساحة متنها. الكسر الإجباري ينزل أولًا
            const room = (k === 0 ? (meta.brand ? FIRST_H : PAGE.h - PAGE.bottom) : CONTENT_H) - (p.head ? p.head.bottom - p.head.top : 0);
            const isForced = !!p.forced || forced.has(p.end);
            const max = Math.min(p.start + room, plan[k + 1].end - 8);
            const end = verify ? safeCut(ink, tint, y0, p.end, { min: p.start + 8, max, down: isForced }) : p.end;
            // الباب يبدأ صفحته: بعد الحد الإجباري يُترك الفراغ المرسوم إلى ما فوق حبر الباب بالهامش، فتبدأ صفحة الباب به لا بفراغ
            const next = !verify ? plan[k + 1].start : isForced ? snapAboveInk(tint, y0, end) : end;
            cuts.push({ page: k + 1, end, next, moved: p.end - end, forced: isForced, ink: !cleanAt(ink, y0, end), tint: tint ? !cleanAt(tint, y0, end) : null, pass });
            if (end !== p.end || next !== plan[k + 1].start) {
              // الباقي إلى الصفحة التالية، وما بعدها يُخطَّط من بدايتها الجديدة بالقواعد نفسها (والفراغ بينهما، إن تُرك، أبيض مفحوص)
              p.end = end;
              plan = [...plan.slice(0, k + 1), ...planPages({ ...breaks, start: next, startHead: headAt(breaks.cands, next) })];
              // الصفحات المعاد تخطيطها تُقتطع من المرسوم نفسه ما دامت في المقطع بشريط فحصها كاملًا، فلا يُرسم مقطع لكل صفحة
              // (رسم الجذر كله في html-to-image نحو 3 ثوانٍ: وثيقة 43 صفحة جاوزت دقيقتين ونصفًا)
              to = k;
              while (to + 1 < plan.length && (plan[to + 1].end + CUT_STRIP <= ch.end || (plan[to + 1].end >= total && ch.end >= total))) to++;
            }
          }
          const page = doc.createElement('canvas');
          page.width = PAGE.w * scale; page.height = PAGE.h * scale;
          const ctx = page.getContext('2d');
          ctx.fillStyle = isBack ? C.graphite : '#ffffff';
          ctx.fillRect(0, 0, page.width, page.height);
          if (k > 0 && runHead && !isBack) ctx.drawImage(runHead, 0, 0, page.width, PAGE.top * scale);
          if (k > 0 && runHead && !isBack) chapterHead(ctx, isLiveDoc(meta) ? DOC_LIVE_HEAD_AR : (chapterAt(heads, p.start, p.end) || meta.title || ''), scale, headX, headXR);
          let y = (k === 0 ? 0 : PAGE.top) * scale;
          const hc = p.head && theads.get(p.head.top);
          if (hc) { ctx.drawImage(hc, 0, y); y += hc.height; }
          const h = (p.end - p.start) * scale;
          ctx.drawImage(canvas, 0, (p.start - ch.start) * scale, page.width, h, 0, y, page.width, h);
          const gap0 = pageGap(p, k, { headH: hc ? hc.height / scale : 0 });
          // شبكة أمان: لا تُرسم الزخرفة وخطها الذهبي فوق حبر، ولو انزاح المرسوم عن المقيس
          const gap = isBack ? { ...gap0, zone: null } : gap0.zone && !zoneIsBlank(ctx, gap0.zone, scale) ? { ...gap0, zone: null } : gap0;
          if (gap.zone) drawOrnament(ctx, gap.zone, scale);
          fills[k] = { page: k + 1, gap: Number(gap.ratio.toFixed(3)), ornament: Boolean(gap.zone) };
          // JPEG بجودة 0.8: نص حاد بمقياس 3، والملف بحجم يُرسل بالبريد
          imgs[k] = { jpg: page.toDataURL('image/jpeg', 0.8), back: isBack };
        }
        // آخر صفحة رُسمت من هذا المقطع فعلًا (يتوقف المقطع عند إعادة التخطيط)
        group.to = k - 1;
      }
      imgs.length = plan.length; fills.length = plan.length;
      return { imgs, fills: fills.filter(Boolean), cuts, starts };
    };
    // الملف من صور الصفحات، والتذييل طبقة شفافة في الهامش السفلي بعدد الصفحات النهائي
    const FOOT_Y = PAGE.h - PAGE.bottom;
    const assemble = (imgs) => {
      const pdf = new jsPDF({ unit: 'pt', format: [SHEET.w, SHEET.h], orientation: SHEET.w > SHEET.h ? 'landscape' : 'portrait', compress: true });
      pdf.setProperties({ title: meta.title || 'وثيقة', subject: [meta.subtitle, SCANNED_NOTE_AR].filter(Boolean).join(' · '), keywords: 'scanned-copy', creator: 'Milestone Impact', author: 'Milestone Impact' });
      imgs.forEach((im, k) => {
        if (k > 0) pdf.addPage([SHEET.w, SHEET.h], SHEET.w > SHEET.h ? 'landscape' : 'portrait');
        pdf.addImage(im.jpg, 'JPEG', 0, 0, SHEET.w, SHEET.h, undefined, 'FAST');
        // الغلاف بلا رقم صفحة ولا مرجع تذييل
        // والنسخة بلا علامات (meta.chrome === false) بلا تذييل أصلًا، وترويستها غائبة لأن documentHtml لا يكتب #pdf-head
        if (k === 0 || meta.chrome === false || im.back) return;
        const fc = doc.createElement('canvas');
        fc.width = PAGE.w * scale; fc.height = PAGE.bottom * scale;
        const fx = fc.getContext('2d');
        fx.translate(0, -FOOT_Y * scale);
        footer(fx, k + 1, imgs.length, scale, line, meta.statusLine || '');
        pdf.addImage(fc.toDataURL('image/png'), 'PNG', 0, FOOT_Y * PT, SHEET.w, PAGE.bottom * PT, undefined, 'FAST');
      });
      return pdf;
    };

    let out = await draw(true, 1);
    // رُفع حد فتغيّر عدد الصفحات أو موضع باب في الفهرس: التذييل «صفحة N من M» والفهرس كُتبا بالخطة القديمة، فيُعاد الرسم مرة
    // بالخطة المصححة نفسها ومقاطع الرسم الأول نفسها (بلا تصحيح جديد)، فيطابق الفهرس والترقيم ما في الملف
    const toc1 = writeToc();
    if (toc1 !== toc) {
      // تغيّر رقم في الفهرس: تُعاد مقاطع صفحات الفهرس وحدها؛ وتغيّر عدد الصفحات وحده يكفيه التذييل عند التجميع
      toc = toc1;
      const slots = links.filter((l) => l.slot).map((l) => l.top);
      const only = new Set(out.starts.filter((g) => slots.some((y) => y >= g.start && y < g.end)).map((g) => g.from));
      out = await draw(false, 2, out.starts, only, out);
    }
    tell(T.page(plan.length, plan.length), 98);
    const { fills, cuts } = out;
    const pdf = assemble(out.imgs);
    const wm = watermarkOf(meta);
    if (wm) stampWatermark(pdf, await watermarkCanvas(scale, doc, wm), wm);
    // روابط الفهرس: تقفز إلى صفحة القسم داخل الملف
    for (const l of links) {
      const k = pageOf(l.top);
      const p = plan[k];
      const top = (k === 0 ? 0 : PAGE.top) + (p.head ? p.head.bottom - p.head.top : 0) + (l.top - p.start);
      pdf.setPage(k + 1);
      pdf.link(l.left * PT, top * PT, l.w * PT, l.h * PT, { pageNumber: l.to + 1 });
    }
    // الفهرس الجانبي (المرحلة 5): باب لكل عنوان، كما يولّده المسار المتجهي (outline: true في workers/pdf-render)
    for (const it of outlineItems(heads, pageOf)) pdf.outline.add(null, it.title, { pageNumber: it.page });
    // للاختبار: الخطة النهائية وحدود الصفحات وما صُحح منها، ومواضع الأبواب
    if (typeof window !== 'undefined') window.__pdfPlan = { page: { top: PAGE.top, w: PAGE.w, h: PAGE.h, side: PAGE.side, scale }, plan: plan.map((p) => ({ start: p.start, end: p.end, head: p.head ? p.head.bottom - p.head.top : 0, back: p.start >= backTop - 40 })), cuts, doors: [...doc.querySelectorAll('.in-open, .sec > header')].map((el) => { const r = el.getBoundingClientRect(); return { top: r.top - base, bottom: r.bottom - base, text: el.textContent.trim().slice(0, 60) }; }) };
    tell(T.done, 100);
    return { blob: pdf.output('blob'), pages: plan.length, plan, fills, cuts };
  } finally {
    frame.remove();
  }
}

/** هل يمر الحد في صفوف بيضاء (clear من كل جانب)؟ منطق خالص */
export function cleanAt(ink, y0, end, clear = CUT_CLEAR) {
  for (let r = Math.floor(end - clear); r < Math.ceil(end + clear); r++) { const i = Math.floor(r - y0); if (i >= 0 && i < ink.length && ink[i]) return false; }
  return true;
}

// ── المرحلة 30: تضمين الخطوط والشعارات في HTML الخادم ──
// العامل يطبع HTML بلا سكربت وشبكته محصورة في أصول التطبيقات؛ التضمين يجعل الملف لا يعتمد على شبكته أصلًا، فيطابق ما يُرى في المتصفح.
// الخطوط مقتطعة سلفًا في /fonts (مجموعات unicode-range)، وتُضمَّن data:font/woff2;base64. الشعار المحلي (/...) data URI.
// ما يتعذر جلبه يبقى رابطه كما هو (مع <base>)، فلا يفشل الملف بسببه. منطق خالص بجالب يُمرَّر
// يقبل أي ترتيب للسمات وأي سمات زائدة (crossorigin...) فلا يتوقف التضمين بصمت إن تغير الوسم في doc.js
const FONT_LINK = /<link\b(?=[^>]*\brel=["']stylesheet["'])[^>]*?\bhref=["'](\/fonts\/[\w.-]+\.css)["'][^>]*>/g;
const LOCAL_SRC = /(<img\b[^>]*?\ssrc=")(\/(?!\/)[^"]+)(")/g;
const LOCAL_URL = /url\((['"]?)(\/(?!\/)[^)'"]+)\1\)/g;
const FONT_URL = /url\((['"]?)(\/fonts\/[\w.-]+\.woff2)\1\)/g;

/** @param {string} html @param {(path: string, as: 'text' | 'data') => Promise<string>} get */
export async function embedAssets(html, get) {
  const memo = new Map();
  const once = (path, as) => { const k = `${as}:${path}`; if (!memo.has(k)) memo.set(k, Promise.resolve().then(() => get(path, as)).catch(() => null)); return memo.get(k); };
  const replaceAsync = async (str, re, fn) => {
    const outs = await Promise.all([...str.matchAll(re)].map((m) => fn(...m)));
    let i = 0;
    return str.replace(re, () => outs[i++]);
  };
  let out = await replaceAsync(html, FONT_LINK, async (whole, href) => {
    const css = await once(href, 'text');
    if (!css) return whole;
    const inlined = await replaceAsync(css, LOCAL_URL, async (u, q, path) => { const d = await once(path, 'data'); return d ? `url(${d})` : u; });
    return `<style data-embedded="${href}">${inlined.replace(/<\/style/gi, '<\\/style')}</style>`;
  });
  // خطوط معرّفة في أنماط الوثيقة نفسها (@font-face بمسار /fonts/، كخط المتن النسخي في capstone.js): تُضمَّن كذلك
  out = await replaceAsync(out, FONT_URL, async (u, q, path) => { const d = await once(path, 'data'); return d ? `url(${d})` : u; });
  out = await replaceAsync(out, LOCAL_SRC, async (whole, pre, path, post) => { const d = await once(path.replace(/&amp;/g, '&'), 'data'); return d ? `${pre}${d}${post}` : whole; });
  return out;
}

/** جالب المتصفح لـ embedAssets: من أصل الصفحة نفسها، نصًا أو data URI */
export async function fetchAsset(path, as) {
  const r = await fetch(new URL(path, location.origin), { cache: 'force-cache' });
  if (!r.ok) throw new Error(`asset ${r.status}`);
  if (as === 'text') return r.text();
  const blob = await r.blob();
  return new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.onerror = no; fr.readAsDataURL(blob); });
}

/**
 * الملف المتجهي من الخادم (workers/pdf-render) من HTML الوثيقة نفسه، وإلا الملف المرسوم في المتصفح.
 * server: { url, ticket } من capstone.doc، أو null. يعيد 'server' أو 'browser'
 * onFallback(reason): سبب البناء في المتصفح ('unconfigured' بلا تذكرة، أو رمز العامل 'ticket'|'fingerprint'|'stamp'|'html'|'limit'|'render'،
 * أو 'network'|'status-N'|'type'). يُسجَّل في وحدة التحكم دائمًا، فلا يبقى البديل المصور صامتًا
 */
// حد حجم HTML في العامل (workers/pdf-render MAX_HTML): أكبر منه يُرسل بلا تضمين الخطوط والصور، وشبكة العامل تجلبها من أصل التطبيق
export const SERVER_MAX_HTML = 6 * 1024 * 1024;
// win: نافذة فُتحت متزامنة مع النقرة على iPhone وiPad (isIOS في download-errors.js)، يُفتح فيها الملف بدل a.download الذي قد يفتح معاينة لا حفظًا
export async function downloadBest(meta, body, { server = null, onProgress = () => {}, win = null, onFallback = () => {} } = {}) {
  // الخادم بلا نسبة تفصيلية: شريط غير محدد ونص المرحلة، ونسبة حقيقية عند الاستلام حين يُعرف طول الملف
  const stage = (text) => onProgress(text, { pct: null, mode: 'indeterminate' });
  let reason = null;
  if (server?.url && server?.ticket) {
    // الجلب والاستلام وحدهما يُبدَّلان بالبديل: خطأ الحفظ بعد استلام ملف سليم يُبلَّغ فشلًا، فلا يُنزَّل الملف مرتين
    let blob = null;
    try {
      stage(T.prepare);
      const plain = documentHtml({ ...withDocId(meta), selfFonts: true }, body, { print: true, base: `${location.origin}/` });
      const embedded = await embedAssets(plain, fetchAsset);
      // التضمين قد يتجاوز حد العامل (وثيقة طويلة بصور): يُرسل بلا تضمين، فالعامل يجلب الأصول من أصل التطبيق المسموح (<base>).
      // يُسجَّل ذلك صراحة، فإن رسم العامل بخط بديل عُرف السبب
      if (embedded.length > SERVER_MAX_HTML) console.warn(`server pdf: embedded html ${embedded.length} > ${SERVER_MAX_HTML}, sending plain html (worker fetches assets from ${location.origin})`);
      const html = embedded.length > SERVER_MAX_HTML ? plain : embedded;
      stage(T.server);
      const r = await fetch(`${server.url}/pdf`, { method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store', body: JSON.stringify({ ticket: server.ticket, html, name: meta.pdfName || meta.title }) });
      if (!r.ok || !/pdf/.test(r.headers.get('content-type') || '')) {
        const code = await r.json().then((j) => j?.code, () => null).catch(() => null);
        reason = code || (r.ok ? 'type' : `status-${r.status}`);
        throw new Error(`pdf-render ${r.status}${code ? ` ${code}` : ''}`);
      }
      blob = await readPdf(r, onProgress);
    } catch (e) {
      reason ||= 'network';
      console.warn(`server pdf unavailable (${reason}), building in the browser:`, e?.message || e);
    }
    if (blob) {
      saveBlob(blob, meta, win);
      onProgress(T.done, { pct: 100, mode: 'determinate' });
      return 'server';
    }
  } else {
    reason = 'unconfigured';
    console.warn('server pdf unavailable (unconfigured: no render ticket), building in the browser');
  }
  onFallback(reason);
  // مرحلة جديدة: النسبة تبدأ من الصفر (reset) فلا تبقى نسبة الاستلام المتوقف ظاهرة على مرحلة أخرى
  onProgress(T.browser, { pct: 0, mode: 'determinate', reset: true });
  await downloadPdf(meta, body, { onProgress, win });
  return 'browser';
}

/** جسم الرد مع نسبة الاستلام حين يُعرف طوله (content-length)، وإلا blob كما هو */
export async function readPdf(r, onProgress) {
  const len = Number(r.headers.get('content-length') || 0);
  if (!len || !r.body?.getReader) return r.blob();
  onProgress(T.receive, { pct: 0, mode: 'determinate' });
  const reader = r.body.getReader();
  const parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    onProgress(T.receive, { pct: Math.min(99, Math.round((100 * got) / len)), mode: 'determinate' });
  }
  return new Blob(parts, { type: 'application/pdf' });
}

export function saveBlob(blob, meta, win = null) {
  const url = URL.createObjectURL(blob);
  if (win && !win.closed) { win.location.href = url; setTimeout(() => URL.revokeObjectURL(url), 60000); return; }
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitize(meta.pdfName || meta.title)}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** يبني الملف ويحفظه باسمه. الرابط يُنقر في نافذة المنصة التي أنشأت الملف: نافذة الوثيقة (about:blank) تتجاهل اسم الملف */
export async function downloadPdf(meta, body, { onProgress, win = null } = {}) {
  const { blob, pages } = await buildPdf(meta, body, { onProgress });
  if (win && !win.closed) { saveBlob(blob, meta, win); return pages; }
  const url = URL.createObjectURL(blob);
  const saveIn = window;
  const a = saveIn.document.createElement('a');
  a.href = url;
  a.download = `${sanitize(meta.pdfName || meta.title)}.pdf`;
  saveIn.document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return pages;
}
