// VAL-1 (المرحلة 4): رسائل التحقق الأصلية في المتصفح تظهر بلغة المتصفح («Please fill out this field»، «Value must be less than or equal to 100»).
// مستمع واحد على المستند في طور الالتقاط يكتب رسالة عربية بحسب حالة الحقل قبل أن يعرضها المتصفح، ويمسحها مع كل كتابة
// فيعود الحقل صالحًا حين يُصحَّح. رسالة يضعها حقل بنفسه (setCustomValidity) تبقى كما هي. مصدر واحد للتطبيقين.
export function validityAr(el) {
  const v = el?.validity;
  if (!v || v.valid) return '';
  const min = el.getAttribute('min'), max = el.getAttribute('max');
  if (v.valueMissing) return el.tagName === 'SELECT' || el.type === 'radio' ? 'اختر من القائمة.' : el.type === 'checkbox' ? 'هذا الخيار مطلوب.' : 'هذا الحقل مطلوب.';
  if (v.badInput) return el.type === 'number' ? 'اكتب رقمًا.' : 'القيمة غير صالحة.';
  if (v.typeMismatch) return el.type === 'email' ? 'اكتب بريدًا إلكترونيًا صحيحًا، مثل name@example.com.' : el.type === 'url' ? 'اكتب رابطًا صحيحًا يبدأ بـ https://' : 'القيمة غير صالحة.';
  if (v.rangeUnderflow) return `أقل قيمة مسموحة ${min}.`;
  if (v.rangeOverflow) return `أعلى قيمة مسموحة ${max}.`;
  if (v.stepMismatch) return 'اكتب عددًا صحيحًا بلا كسور.';
  if (v.tooShort) return `اكتب ${el.minLength} أحرف على الأقل.`;
  if (v.tooLong) return `لا تتجاوز ${el.maxLength} حرفًا.`;
  if (v.patternMismatch) return el.title || 'الصيغة غير صحيحة.';
  return '';
}

const OURS = new WeakSet();

export function installArabicValidity(doc = document) {
  const onInvalid = (e) => {
    const el = e.target;
    if (!el?.validity || (el.validity.customError && !OURS.has(el))) return;
    el.setCustomValidity('');
    const msg = validityAr(el);
    if (msg) { el.setCustomValidity(msg); OURS.add(el); }
  };
  const onInput = (e) => { const el = e.target; if (OURS.has(el)) { el.setCustomValidity(''); OURS.delete(el); } };
  doc.addEventListener('invalid', onInvalid, true);
  doc.addEventListener('input', onInput, true);
  doc.addEventListener('change', onInput, true);
  return () => { doc.removeEventListener('invalid', onInvalid, true); doc.removeEventListener('input', onInput, true); doc.removeEventListener('change', onInput, true); };
}
