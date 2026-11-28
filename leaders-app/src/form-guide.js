// ════════════════════════════════════════════════════════════════
// إرشاد النماذج الطويلة (مراجعة قابلية الاستخدام 2026-11): زر «بقي N» يدل على أول ما لم يُجب عنه بدل أن يبقى معطلًا صامتًا،
// ومسودة التقدير تبقى في المتصفح إن أُغلقت الصفحة قبل الإرسال (المقيّم الخارجي يحتاج نحو عشر دقائق).
// ════════════════════════════════════════════════════════════════

// أول عنصر لم يُجب عنه بترتيب ظهوره، أو null
export const firstMissing = (ids, answered) => (ids || []).find((id) => !answered(id)) ?? null;

// التمرير إلى العنصر وتركيز أول خيار فيه، فيصل إليه مستعمل اللوحة وقارئ الشاشة أيضًا
export function jumpTo(elId, doc = globalThis.document) {
  const el = elId && doc?.getElementById(elId);
  if (!el) return false;
  el.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  const focusable = el.querySelector?.('button, [tabindex], input, textarea') || el;
  focusable.focus?.({ preventScroll: true });
  return true;
}

export const leftHintAr = (n) => (n === 1 ? 'بقي سؤال واحد لم تُجب عنه، وانتقلنا إليه.'
  : n === 2 ? 'بقي سؤالان لم تُجب عنهما، وانتقلنا إلى أولهما.'
  : n <= 10 ? `بقيت ${n} أسئلة لم تُجب عنها، وانتقلنا إلى أولها.`
  : `بقي ${n} سؤالًا لم تُجب عنها، وانتقلنا إلى أولها.`);

// مسودة محلية بمفتاح الرابط؛ كل وصول للتخزين في try لأنه قد يكون محجوبًا (نافذة خاصة) فتعمل الصفحة بدونه
const KEY = (t) => `mi-rater-draft:${t}`;
export function loadDraft(t, store = globalThis.localStorage) {
  try { const v = JSON.parse(store?.getItem(KEY(t)) || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; }
}
export function saveDraft(t, value, store = globalThis.localStorage) {
  try { store?.setItem(KEY(t), JSON.stringify(value)); } catch { /* التخزين غير متاح */ }
}
export function clearDraft(t, store = globalThis.localStorage) {
  try { store?.removeItem(KEY(t)); } catch { /* التخزين غير متاح */ }
}
