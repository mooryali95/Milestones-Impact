// ════════════════════════════════════════════════════════════════
// قفزة لوحة الفجوات إلى موضعها في الوثيقة (تصور لوحة الفجوات م4): رسالة واحدة يسمعها إطار الوثيقة (DocFrame)
// ════════════════════════════════════════════════════════════════
// اللوحة لا تعرف مكان الإطار (عمود، تبويب، وضع الفحص): ترسل postMessage إلى الصفحة نفسها، والإطار يبحث في وثيقته عن
// الحقل (data-sec وdata-field من الرسم في src/lib/brand/capstone.js) أو بداية الفصل (ch-<فصل>) ويقفز إليه.
import { CHECK_CHAPTERS } from '../../supabase/functions/leaders-api/stuck.js';

export const DOC_SCROLL = 'mi-doc-scroll';

/** موضع فحص اتساق في الوثيقة: أول فصل من فصوله (CHECK_CHAPTERS) موجود في الوثيقة وغير مخفي، وإلا null
 * @param {string} key @param {any[]} [sections] */
export function checkTarget(key, sections = null) {
  const list = CHECK_CHAPTERS[/** @type {keyof typeof CHECK_CHAPTERS} */ (key)] || [];
  if (!Array.isArray(sections)) return list[0] ? { section: list[0] } : null;
  const ok = new Set(sections.filter((s) => s && !s.draft_hidden).map((s) => s.key));
  const sec = list.find((k) => ok.has(k));
  return sec ? { section: sec } : null;
}

/** يرسل طلب القفزة: { section, field?, key? }. channel: إطار بعينه (DocFrame channel)، وبلاها الإطار بلا قناة */
export function postDocScroll(target, win = globalThis.window, channel = null) {
  if (!target?.section || !win?.postMessage) return;
  win.postMessage({ type: DOC_SCROLL, section: String(target.section), field: target.field ? String(target.field) : null, ...(target.key ? { key: String(target.key) } : {}), ...(channel ? { channel: String(channel) } : {}) }, win.location?.origin || '*');
}
/** دالة قفز مقيدة بقناة إطار، لتمريرها إلى onJump @param {string} channel */
export const docScrollTo = (channel) => (target) => postDocScroll(target, globalThis.window, channel);

// اسم الحقل في قائمة «ما ينقص» قد يحمل سببه بعد نقطتين («المخاطر: 3 صفوف على الأقل»)، فالمطابقة بالاسم قبلها
const bare = (v) => String(v || '').split(':')[0].trim();

/** العنصر الذي يُقفز إليه في وثيقة الإطار: الحقل نفسه إن رُسم، وإلا بداية فصله، وإلا null */
export function docTarget(doc, target) {
  if (!doc || !target?.section) return null;
  const sec = String(target.section);
  // بمفتاح الحقل أولًا إن حمله الطلب (sec-<فصل>-<مفتاح>)، ثم الاسم كاملًا، ثم ما قبل النقطتين:
  // «المؤشر: الأساس» و«المؤشر: المستهدف» حقلان، فلا يذهب الثاني إلى الأول
  if (target.key) {
    const hit = doc.getElementById(`sec-${sec}-${target.key}`);
    if (hit) return hit;
  }
  if (target.field) {
    const fields = [...doc.querySelectorAll('[data-sec][data-field]')].filter((el) => el.getAttribute('data-sec') === sec);
    const full = String(target.field).trim();
    const hit = fields.find((el) => String(el.getAttribute('data-field') || '').trim() === full)
      || fields.find((el) => bare(el.getAttribute('data-field')) === bare(full));
    if (hit) return hit;
  }
  // النسخة المؤسسية بلا مرساة فصل: أول حقل مرسوم منه
  return doc.getElementById(`ch-${sec}`) || [...doc.querySelectorAll('[data-sec]')].find((el) => el.getAttribute('data-sec') === sec) || null;
}

/** أسفل ما يلتصق بأعلى الصفحة المضيفة (رأس التطبيق، شريط التبويبات): القفزة تنزل تحته لا خلفه */
export function stickyTop(pdoc) {
  const win = pdoc?.defaultView;
  if (!win?.getComputedStyle) return 0;
  let bottom = 0;
  for (const n of pdoc.querySelectorAll('header, nav, [role="tablist"], [data-sticky]')) {
    const cs = win.getComputedStyle(n);
    if (cs.position !== 'sticky' && cs.position !== 'fixed') continue;
    const r = n.getBoundingClientRect();
    if (r.height > 0 && r.top >= -1 && r.bottom > bottom && r.bottom < win.innerHeight / 3) bottom = r.bottom;
  }
  return bottom;
}

// أقرب حاوية تتمرر رأسيًا حول الإطار، وإلا نافذة الصفحة المضيفة
function scroller(fe) {
  const win = fe.ownerDocument.defaultView;
  for (let n = fe.parentElement; n && n !== fe.ownerDocument.body; n = n.parentElement) {
    const o = win.getComputedStyle(n).overflowY;
    if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return n;
  }
  return win;
}

/** يمرر إلى العنصر. داخل إطار بارتفاع محتواه الذي يتمرر هو الصفحة المضيفة، وهامش التمرير لا يعبر حد الإطار،
 *  فيُصحَّح الموضع من المضيفة حتى ينزل الحقل تحت ما يلتصق بأعلاها (رأس التطبيق وشريط التبويبات)،
 *  ويُعاد التصحيح بعد استقرار التخطيط (تبديل التبويب وقياس الإطار) */
function revealDocEl(el, host = true) {
  const fe = el.ownerDocument?.defaultView?.frameElement;
  if (!fe || !host) { try { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch { el.scrollIntoView?.(); } return; }
  const go = () => {
    try { el.scrollIntoView({ block: 'start' }); } catch { el.scrollIntoView?.(); }
    const want = stickyTop(fe.ownerDocument) + 12;
    const at = fe.getBoundingClientRect().top + el.getBoundingClientRect().top;
    if (Math.abs(at - want) > 1) scroller(fe).scrollBy?.(0, at - want);
  };
  go();
  setTimeout(go, 500);
}

/** يقفز إلى الموضع ويُبرزه لحظة. يعيد true إن وُجد. host=false: الإطار يتمرر في داخله فلا تُمس الصفحة المضيفة */
export function scrollDocTo(doc, target, { host = true } = {}) {
  const el = docTarget(doc, target);
  if (!el) return false;
  revealDocEl(el, host);
  const box = el.classList?.contains('cp-anchor') ? el.nextElementSibling || el : el;
  if (box?.style) {
    // قفزة ثانية إلى الموضع نفسه قبل انطفاء الأولى: يُلغى مؤقت الأولى ويبقى الأصل المحفوظ، فلا ينطفئ الإبراز الجديد مبكرًا
    if (box.__gapT) clearTimeout(box.__gapT);
    const was = box.hasAttribute('data-gap-hit') ? box.__gapWas ?? '' : box.style.outline;
    box.__gapWas = was;
    box.style.outline = '3px solid #C9A14A';
    box.setAttribute('data-gap-hit', '');
    // آخر موضع قُفز إليه يبقى معلَّمًا (للاختبار وقارئ الشاشة لا للعين)، والإبراز المرئي لحظة
    for (const x of el.ownerDocument?.querySelectorAll?.('[data-gap-last]') || []) x.removeAttribute('data-gap-last');
    box.setAttribute('data-gap-last', '');
    box.__gapT = setTimeout(() => { box.style.outline = was; box.removeAttribute('data-gap-hit'); box.__gapT = null; }, 2400);
  }
  return true;
}

const short = (v) => typeof v === 'string' && v.length > 0 && v.length <= 200;

/** مستمع الرسالة لإطار: يُعيد دالة الإزالة */
export function listenDocScroll(getDoc, win = globalThis.window, before = null, { channel = null, host = true } = {}) {
  if (!win?.addEventListener) return () => {};
  const on = (e) => {
    // من الصفحة نفسها وأصلها وحدهما
    if (e.source !== win || (e.origin && e.origin !== win.location?.origin)) return;
    const d = e.data;
    if (d?.type !== DOC_SCROLL || !short(d.section) || (d.field != null && !short(d.field)) || (d.key != null && !short(d.key))) return;
    // لكل إطار قناته: قفزة لوحة لا تحرك إطارًا آخر مفتوحًا في الصفحة نفسها
    if ((d.channel || null) !== (channel || null)) return;
    // الإطار المخفي في تبويب آخر لم يُقس ارتفاعه: يُقاس قبل القفزة
    before?.();
    scrollDocTo(getDoc(), e.data, { host });
  };
  win.addEventListener('message', on);
  return () => win.removeEventListener('message', on);
}

// ── فتح الوثيقة على موضع (روابط لوحة الفصول وفحوص الاتساق في صفحة الإدارة): حدث واحد يسمعه GapInspect فيفتح «الوثيقة» ثم يقفز ──
export const DOC_OPEN = 'mi-doc-open';

/** يطلب فتح الوثيقة على موضع { section, field?, key? } */
export function openDocAt(target, win = globalThis.window) {
  if (!target?.section || !win?.dispatchEvent || typeof CustomEvent === 'undefined') return;
  win.dispatchEvent(new CustomEvent(DOC_OPEN, { detail: { section: String(target.section), field: target.field ? String(target.field) : null, ...(target.key ? { key: String(target.key) } : {}) } }));
}

/** يستمع لطلبات الفتح: يعيد دالة الإزالة */
export function listenDocOpen(fn, win = globalThis.window) {
  if (!win?.addEventListener) return () => {};
  const on = (e) => { const d = e?.detail; if (short(d?.section) && (d.field == null || short(d.field)) && (d.key == null || short(d.key))) fn(d); };
  win.addEventListener(DOC_OPEN, on);
  return () => win.removeEventListener(DOC_OPEN, on);
}

/**
 * مواضع روابط صف الفصل في لوحة الفصول: العنوان إلى بداية الفصل، والشارة إلى أول حقل ناقص وإلا الفصل، وكل حقل ناقص إلى نفسه،
 * والفحص إلى الفصل. الفصل المخفي (مسودة لم تُكشف) بلا روابط: null
 * @param {any} x الفصل @param {{ missing?: string[], missingKeys?: (string|null)[], checks?: string[] }} b صف chapterBoardRow
 */
export function boardJumps(x, b) {
  if (!x?.key || x.draft_hidden) return null;
  const chapter = { section: String(x.key) };
  const keys = b?.missingKeys || [];
  const missing = (b?.missing || []).filter(Boolean).map((f, i) => ({ label: String(f), target: { section: chapter.section, field: String(f), ...(keys[i] ? { key: String(keys[i]) } : {}) } }));
  return { title: chapter, chip: missing[0]?.target || chapter, missing, check: b?.checks?.length ? chapter : null };
}
