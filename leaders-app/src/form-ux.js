// سهولة النماذج (المرحلة الثانية): ملخص الأخطاء، والتراجع عن الحذف، وحالة شريط الحفظ.
// منطق خالص بلا واجهة: القاعدة الحاكمة للنقص هي filledOf في Models.jsx (fieldFilled من الخادم)، ولا قاعدة جديدة هنا.

export const UNDO_MS = 8000;

const blank = (v) => v == null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.some((r) => (Array.isArray(r) ? r.some((c) => String(c ?? '').trim()) : String(r ?? '').trim())));
const rowHas = (r) => (Array.isArray(r) ? r.some((c) => String(c ?? '').trim()) : !!String(r ?? '').trim());

// ملخص الأخطاء: الحقول المطلوبة الناقصة بترتيبها في النموذج، بالحكم الذي يُمرَّر (filledOf)
export function errorItems(fields, answers, isFilled) {
  return (fields || []).filter((f) => f.required !== false && !isFilled(f, answers?.[f.key])).map((f) => ({ key: f.key, label: f.label }));
}

// هل التعديل حذف يستحق «تراجع»؟ صف فيه محتوى أزيل من جدول، أو حقل نصي فيه كتابة أُفرغ دفعة واحدة.
// الحذف حرفًا حرفًا أثناء الكتابة ليس حذفًا (يبقى حرف ثم يُفرغ)، فلا يُعرض له شيء
export function isDestructive(prev, next) {
  if (Array.isArray(prev)) {
    // خيارات متعددة (نصوص) ليست صفوفًا: إلغاء خيار لا يُعرض له «تراجع»
    if (prev.some((r) => typeof r !== 'object' || r === null)) return false;
    if (!Array.isArray(next)) return !blank(prev);
    return prev.filter(rowHas).length > next.filter(rowHas).length;
  }
  if (typeof prev === 'string') return prev.trim().length > 1 && blank(next);
  return false;
}

// حالة شريط الحفظ من حالة الحفظ التلقائي القائمة وحدها
export function saveStateOf({ capLocked = false, locked = false, saveErr = false, saving = false, dirty = false, savedAt = null }) {
  if (capLocked) return 'cap-locked';
  if (locked) return 'locked';
  if (saving) return 'saving';
  if (saveErr) return 'error';
  if (dirty) return 'dirty';
  return savedAt ? 'saved' : 'idle';
}
