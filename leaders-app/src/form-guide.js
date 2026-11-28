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
// المسودة تحمل تاريخ حفظها وتُهمل بعد 14 يومًا، فلا تبقى إجابات عن المشارك على جهاز مشترك بلا نهاية
export const DRAFT_TTL_MS = 14 * 24 * 60 * 60 * 1000;
export function loadDraft(t, store = globalThis.localStorage, now = Date.now()) {
  try {
    const v = JSON.parse(store?.getItem(KEY(t)) || 'null');
    if (!v || typeof v !== 'object') return null;
    if (!(typeof v.saved_at === 'number' && now - v.saved_at <= DRAFT_TTL_MS)) { store?.removeItem(KEY(t)); return null; }
    const { saved_at: _s, ...rest } = v;
    return rest;
  } catch { return null; }
}
export function saveDraft(t, value, store = globalThis.localStorage, now = Date.now()) {
  try { store?.setItem(KEY(t), JSON.stringify({ ...value, saved_at: now })); } catch { /* التخزين غير متاح */ }
}
// إجابات المسودة مقصورة على أسئلة النموذج الحالي، فلا يُرسل جواب عن سؤال حُذف بعد حفظها
export const onlyKnown = (answers, ids) => Object.fromEntries(Object.entries(answers || {}).filter(([k]) => (ids || []).map(String).includes(k)));
export function clearDraft(t, store = globalThis.localStorage) {
  try { store?.removeItem(KEY(t)); } catch { /* التخزين غير متاح */ }
}
