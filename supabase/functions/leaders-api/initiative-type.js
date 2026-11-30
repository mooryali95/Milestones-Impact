// ── نوع المبادرة (تصور م6، الخيار أ، اعتمده المالك 2026-11-30) ──
// النوع إجابة اختيارية في بطاقة المبادرة (initiative_type)، يغيّر الأمثلة وحدها: مثال لكل نوع على حقل الكتيب (examples_by_type)،
// ويرجع إلى المثال العام إن غاب أو اختار المشارك «أخرى». لا يقرؤه الإلزام ولا الفحوص ولا الدرجة (capstoneChecks وsectionState وrubric).
// والبرنامج يحدد الأنواع المتاحة فيه (capstone_settings.initiative_types)، والافتراض الثلاثة. مصدر واحد للخادم والتطبيقين.

export const INITIATIVE_TYPE_FIELD = 'initiative_type';
export const INITIATIVE_TYPES = Object.freeze([
  Object.freeze({ key: 'community', label: 'مجتمعية أو تطوعية' }),
  Object.freeze({ key: 'internal', label: 'تحسين داخلي' }),
  Object.freeze({ key: 'digital', label: 'تحول رقمي' }),
]);
export const INITIATIVE_TYPE_KEYS = Object.freeze(INITIATIVE_TYPES.map((t) => t.key));
/** خيار يرجع صاحبه إلى الأمثلة العامة، متاح دائمًا */
export const INITIATIVE_TYPE_OTHER = 'أخرى';

/** مفتاح النوع من الإجابة المخزنة (نص الخيار)، و null لـ«أخرى» أو الفراغ أو ما لا يُعرف @param {unknown} v */
export const initiativeTypeKey = (v) => INITIATIVE_TYPES.find((t) => t.label === String(v ?? '').trim())?.key || null;

/** الأنواع المتاحة منظفة بترتيبها الثابت. غير المصفوفة يأخذ الافتراض (الثلاثة) @param {unknown} raw @returns {string[]} */
export function cleanInitiativeTypes(raw) {
  if (!Array.isArray(raw)) return [...INITIATIVE_TYPE_KEYS];
  const want = new Set(raw.map((x) => String(x)));
  return INITIATIVE_TYPE_KEYS.filter((k) => want.has(k));
}

/** الإجابة متاحة في البرنامج: الفراغ و«أخرى» دائمًا، والنوع إن كان في المتاح @param {unknown} v @param {string[]} allowed */
export function initiativeTypeAllowed(v, allowed) {
  const s = String(v ?? '').trim();
  if (!s || s === INITIATIVE_TYPE_OTHER) return true;
  const k = initiativeTypeKey(s);
  return !!k && allowed.includes(k);
}

/** خيارات الحقل بما يتيحه البرنامج، مع إبقاء إجابة المشارك الحالية ظاهرة ولو أُغلق نوعها بعدها («لا فقد»)
 * @param {any} f حقل البطاقة @param {string[]} allowed @param {unknown} [current] */
export function initiativeTypeField(f, allowed, current = null) {
  if (!f || f.key !== INITIATIVE_TYPE_FIELD || !Array.isArray(f.options)) return f;
  const cur = String(current ?? '').trim();
  const options = f.options.filter((o) => o === cur || initiativeTypeAllowed(o, allowed));
  return { ...f, options };
}

/** مثال الحقل لنوع المشارك، و null ليرجع إلى المثال العام @param {any} f @param {unknown} type نص الخيار أو المفتاح */
export function exampleForType(f, type) {
  const k = INITIATIVE_TYPE_KEYS.includes(String(type)) ? String(type) : initiativeTypeKey(type);
  const t = k && f?.examples_by_type && typeof f.examples_by_type === 'object' ? String(f.examples_by_type[k] ?? '').trim() : '';
  return t || null;
}

/** أمثلة الأنواع كما تُحفظ في حقل الكتيب: مفاتيح معروفة ونص مقصوص، وما فرغ لا يُحفظ @param {unknown} raw */
export function cleanExamplesByType(raw) {
  /** @type {Record<string, string>} */ const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const k of INITIATIVE_TYPE_KEYS) {
    const t = String(/** @type {any} */ (raw)[k] ?? '').trim().slice(0, 300);
    if (t) out[k] = t;
  }
  return out;
}

/** سطر الإرشاد بمثال النوع: يحل مثال النوع محل المثال العام في التلميح («مثال: ...»)، ويبقى التلميح كما هو إن غاب مثال النوع
 * @param {string|null|undefined} hint @param {any} f @param {unknown} type */
export function hintForType(hint, f, type) {
  const ex = exampleForType(f, type);
  if (!ex) return hint || null;
  const base = String(hint || '').replace(/\s*مثال\s*:[\s\S]*$/, '').trim();
  return base ? `${base} مثال: ${ex}` : `مثال: ${ex}`;
}
