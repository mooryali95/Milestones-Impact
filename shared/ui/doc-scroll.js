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

/** يرسل طلب القفزة: { section, field? } */
export function postDocScroll(target, win = globalThis.window) {
  if (!target?.section || !win?.postMessage) return;
  win.postMessage({ type: DOC_SCROLL, section: String(target.section), field: target.field ? String(target.field) : null }, win.location?.origin || '*');
}

// اسم الحقل في قائمة «ما ينقص» قد يحمل سببه بعد نقطتين («المخاطر: 3 صفوف على الأقل»)، فالمطابقة بالاسم قبلها
const bare = (v) => String(v || '').split(':')[0].trim();

/** العنصر الذي يُقفز إليه في وثيقة الإطار: الحقل نفسه إن رُسم، وإلا بداية فصله، وإلا null */
export function docTarget(doc, target) {
  if (!doc || !target?.section) return null;
  const sec = String(target.section);
  if (target.field) {
    const name = bare(target.field);
    const hit = [...doc.querySelectorAll('[data-sec][data-field]')].find((el) => el.getAttribute('data-sec') === sec && bare(el.getAttribute('data-field')) === name);
    if (hit) return hit;
  }
  // النسخة المؤسسية بلا مرساة فصل: أول حقل مرسوم منه
  return doc.getElementById(`ch-${sec}`) || [...doc.querySelectorAll('[data-sec]')].find((el) => el.getAttribute('data-sec') === sec) || null;
}

/** يقفز إلى الموضع ويُبرزه لحظة. يعيد true إن وُجد */
export function scrollDocTo(doc, target) {
  const el = docTarget(doc, target);
  if (!el) return false;
  try { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch { el.scrollIntoView?.(); }
  const box = el.classList?.contains('cp-anchor') ? el.nextElementSibling || el : el;
  if (box?.style) {
    const was = box.style.outline;
    box.style.outline = '3px solid #C9A14A';
    box.setAttribute('data-gap-hit', '');
    // آخر موضع قُفز إليه يبقى معلَّمًا (للاختبار وقارئ الشاشة لا للعين)، والإبراز المرئي لحظة
    for (const x of el.ownerDocument?.querySelectorAll?.('[data-gap-last]') || []) x.removeAttribute('data-gap-last');
    box.setAttribute('data-gap-last', '');
    setTimeout(() => { box.style.outline = was; box.removeAttribute('data-gap-hit'); }, 2400);
  }
  return true;
}

const short = (v) => typeof v === 'string' && v.length > 0 && v.length <= 200;

/** مستمع الرسالة لإطار: يُعيد دالة الإزالة */
export function listenDocScroll(getDoc, win = globalThis.window, before = null) {
  if (!win?.addEventListener) return () => {};
  const on = (e) => {
    // من الصفحة نفسها وأصلها وحدهما
    if (e.source !== win || (e.origin && e.origin !== win.location?.origin)) return;
    const d = e.data;
    if (d?.type !== DOC_SCROLL || !short(d.section) || (d.field != null && !short(d.field))) return;
    // الإطار المخفي في تبويب آخر لم يُقس ارتفاعه: يُقاس قبل القفزة
    before?.();
    scrollDocTo(getDoc(), e.data);
  };
  win.addEventListener('message', on);
  return () => win.removeEventListener('message', on);
}
