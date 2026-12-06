// ════════════════════════════════════════════════════════════════
// حزمة وثائق المبادرات من القائمة (تصور ZIP، اعتمده المالك 2026-12-06): المنطق الصرف المشترك بين الخادم واللوحة
// ════════════════════════════════════════════════════════════════
// النطاق ما يراه المدير الآن: التحديد إن وُجد، وإلا الفلاتر نفسها. ملف لكل مبادرة من finalDocument نفسه (unified-export.js)،
// مجلدات بالجهة (اختياريًا ثم الدفعة)، وفهرس، وتقسيم معلن كل BUNDLE_PART وثيقة. النموذج المعتمد واحد عام في
// app_settings (المفتاح TEMPLATE_KEY): مفاتيح الإعدادات وحدها ومن اعتمده ومتى، بلا أي محتوى.
import { DOC_CHAPTER_AR, DOC_OMITTABLE, EXPORT_ANNEXES, EXPORT_FORMATS, exportContent, exportFormat, fileSafe } from './export-plan.js';

export const TEMPLATE_KEY = 'doc_export_template';
// zipSync يبني الحزمة كلها في الذاكرة، فالحد معلن والزائد أجزاء متتالية
export const BUNDLE_PART = 300;
// وثائق PDF أثقل بكثير من Word، فجزؤها أصغر حتى لا تتضخم الذاكرة (البايتات ونسخة zipSync معًا)
export const BUNDLE_PART_PDF = 100;
export const partSizeFor = (format) => (exportFormat(format) === 'word' ? BUNDLE_PART : BUNDLE_PART_PDF);
// سقف الحزمة الواحدة من الخادم (كسقف تنزيل القائمة EXPORT_CAP)
export const BUNDLE_CAP = 2000;
export const BUNDLE_LAYOUTS = Object.freeze(['flat', 'org', 'org_cohort']);
export const LAYOUT_AR = Object.freeze({ flat: 'كل الملفات في مجلد واحد', org: 'مجلد لكل جهة', org_cohort: 'مجلد لكل جهة ثم لكل دفعة' });
// الصيغ التي تُحزم وثائق (Excel ملخص صفوف له زره)
export const BUNDLE_FORMATS = Object.freeze(EXPORT_FORMATS.filter((f) => f !== 'excel'));

// فصول الوثيقة التي يجوز إخفاؤها في export-plan.js (يقرؤها الراسم institutional.js منه دون اعتماد على الحزمة)
export { DOC_CHAPTER_AR, DOC_OMITTABLE };

export const DEFAULT_TEMPLATE = Object.freeze({ content: 'document', annexes: [], format: 'approved', layout: 'org', toc: true, omit: [] });

/** النموذج بعد التحقق من الثوابت المشتركة: ما لا يُعرف يُسقط أو يأخذ الافتراض. مفاتيح وحدها، بلا محتوى */
export function cleanTemplate(v = {}) {
  const o = v && typeof v === 'object' ? v : {};
  const format = BUNDLE_FORMATS.includes(o.format) ? o.format : DEFAULT_TEMPLATE.format;
  const content = exportContent(o.content);
  const annexes = content === 'annexes' ? [...new Set((Array.isArray(o.annexes) ? o.annexes : []).filter((k) => EXPORT_ANNEXES.includes(k)))] : [];
  return {
    content, annexes, format: exportFormat(format),
    layout: BUNDLE_LAYOUTS.includes(o.layout) ? o.layout : DEFAULT_TEMPLATE.layout,
    toc: o.toc !== false,
    omit: DOC_OMITTABLE.filter((k) => Array.isArray(o.omit) && o.omit.includes(k)),
  };
}

/** بصمة قصيرة ثابتة للنموذج (لسطر التدقيق ولمقارنة «تغيّر بعد الاعتماد») */
export function templateHash(t) {
  const c = cleanTemplate(t);
  const s = JSON.stringify([c.content, c.annexes, c.format, c.layout, c.toc, c.omit]);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(16).padStart(8, '0');
}
export const sameTemplate = (a, b) => templateHash(a) === templateHash(b);

/** خيارات العرض من النموذج لـfinalDocument: الفهرس والفصول المخفية فوق خيارات الصيغة (docOptionsFor) */
export const viewOptions = (t) => { const c = cleanTemplate(t); return { toc: c.toc, omit: c.omit }; };

/** نطاق الحزمة: { ids } للتحديد اليدوي، أو { filters } لكل النتائج («تحديد كل النتائج» أو بلا تحديد) */
export function bundleScope({ selectedIds = [], selectedAll = false, filters = {} } = {}) {
  if (!selectedAll && selectedIds.length) return { manual: true, ids: [...new Set(selectedIds.map(String))], filters };
  return { manual: false, filters };
}

/** مسار الملف داخل الحزمة بالتنظيم المختار */
// جزء مسار آمن داخل الحزمة: لا «.» ولا «..» ولا نقاط في الطرفين، فلا يخرج ملف عن مجلد الحزمة عند فكها
const segment = (v, max, fallback) => (fileSafe(v, max) || '').replace(/^[.\s]+|[.\s]+$/g, '') || fallback;

export function bundlePath(row = {}, name = '', layout = 'org') {
  const org = segment(row.organization, 60, 'بلا جهة');
  const cohort = segment(row.cohort, 60, 'بلا دفعة');
  name = String(name).replace(/[\\/\u0000-\u001f]/g, ' ').replace(/^[.\s]+/, '').trim() || 'وثيقة';
  if (layout === 'org') return `${org}/${name}`;
  if (layout === 'org_cohort') return `${org}/${cohort}/${name}`;
  return name;
}

/** أجزاء متتالية بحجم BUNDLE_PART */
export function chunks(list = [], size = BUNDLE_PART) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
/** اسم الجزء: الاسم نفسه لحزمة واحدة، و_part-1-of-3 لما زاد */
export const partName = (base, i, n) => (n > 1 ? base.replace(/\.zip$/, `_part-${i + 1}-of-${n}.zip`) : base);

/** حالة الوثيقة للصيغة (splitEligible): المعتمدة وما سواها «للاطلاع» */
export const docStatusOf = (status) => (status === 'approved' ? 'approved' : 'preview');

/** سطر التدقيق admin.docs-bundle: الفلاتر المنقّحة والعدد والصيغة وبصمة النموذج وهل التحديد يدوي. بلا أسماء ولا معرّفات */
export function bundleAudit({ filters = {}, count = 0, template = {}, manual = false, truncated = false, retry = false } = {}) {
  const t = cleanTemplate(template);
  return { filters, count, format: t.format, content: t.content, layout: t.layout, template: templateHash(t), manual: !!manual, ...(truncated ? { truncated: true } : {}), ...(retry ? { retry: true } : {}) };
}

export const BUNDLE_AR = Object.freeze({
  button: (n, picked) => (picked ? `وثائق المحدد (${n})` : `وثائق كل النتائج (${n})`),
  title: 'تنزيل الوثائق (ZIP)',
  label: (picked) => (picked ? 'وثائق المحدد' : 'وثائق كل النتائج'),
  // عند الصفر (قاعدة المرحلة 15 كزر Excel): لا «(0)»، والسبب في title ونص sr-only
  empty: 'لا نتائج لتنزيل وثائقها',
  confirm: (ok, skipped, parts, size = BUNDLE_PART) => `سيُنزَّل ${ok} وثيقة${skipped ? `، ويُستثنى ${skipped} غير معتمدة` : ''}${parts > 1 ? ` في ${parts} أجزاء (كل جزء ${size} وثيقة على الأكثر)` : ' في ملف ZIP واحد'} مع فهرس.`,
  outside: (n) => `${n} من المحدد لم تعد في النتائج الحالية فلن تُنزَّل`,
  cancelled: (parts, pending) => `أُوقف التنزيل. ${parts ? `حُفظ ${parts > 1 ? `${parts} أجزاء` : 'جزء واحد'} كامل` : 'لم يُحفظ جزء'}، وبقي ${pending} وثيقة لم تُنزَّل (ومنها ما جُهّز من الجزء الجاري فلم يُحفظ).`,
  formatBlocked: 'النموذج المعتمد بصيغة لا تتيحها صلاحيتك؛ يعدّله المدير ذو الكتابة',
  capped: (cap, total) => `الحزمة تضم أول ${cap} من ${total}؛ ضيّق الفلاتر لتنزيل الباقي`,
  approvedBy: (by, at) => `النموذج المعتمد: اعتمده ${by || 'مدير'} في ${at || ''}`,
  noTemplate: 'لا نموذج معتمد بعد؛ الإعدادات الافتراضية',
  changed: 'غيّرت الإعدادات بعد الاعتماد؛ اعتمد النموذج من جديد قبل التنزيل',
  readOnly: 'النموذج يعتمده المدير ذو الكتابة، ويُطبَّق على كل تنزيل',
});

/** هل يخالف طلب وثيقة من الحزمة (admin.doc-export مع bundle) النموذج المعتمد؟ الصيغة والمحتوى والملاحق من الخادم.
 *  بنود العرض (الفهرس والفصول المخفية) والتنظيم تُرسم في المتصفح فتبقى على الواجهة */
export function bundleMismatch(template, b = {}) {
  const t = cleanTemplate(template);
  if (exportFormat(b.format) !== t.format || exportContent(b.content) !== t.content) return true;
  const o = b.options && typeof b.options === 'object' ? b.options : {};
  return EXPORT_ANNEXES.some((k) => (o[k] === true) !== t.annexes.includes(k));
}
