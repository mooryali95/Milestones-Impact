/** اختصار لوحة المفاتيح للتنقل، إلا داخل حقل أو نافذة مفتوحة أو مع مفتاح تعديل */
export function navKey(e, doc = globalThis.document) {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return null;
  const t = e.target;
  const tag = t?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t?.isContentEditable) return null;
  if (doc?.querySelector?.('[aria-modal="true"], dialog[open]')) return null;
  // الأسهم داخل التبويبات أو قائمة الإجراءات تتنقل فيها هي (نمط ARIA)، لا بين الملفات
  if (t?.closest?.('[role="tablist"], [role="menu"], [role="listbox"]')) return null;
  // الصفحة من اليمين لليسار: السهم الأيسر للأمام. J وK بموضع المفتاح (code) فتعملان بلوحة عربية أيضًا
  if (e.key === 'ArrowLeft' || e.code === 'KeyJ') return 'next';
  if (e.key === 'ArrowRight' || e.code === 'KeyK') return 'prev';
  return null;
}
