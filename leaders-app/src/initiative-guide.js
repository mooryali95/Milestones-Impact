// دليل المشارك «دليل بناء وثيقة مبادرتك»: رابطه في صفحة «مبادرتي» بجوار بطاقة البداية (FirstOpen). كل ما يخصه هنا وحده:
// الملفان، وحد الشاشة الضيقة، ولمن يظهر.
// الملفان في /media باسم يحمل الإصدار (v1): المجلد يُخدم بتخزين immutable لسنة، فالاسم الواحد لبايتات واحدة أبدًا
// (RUNBOOK §1، leaders-app/media-manifest.json). دليل معدَّل يأخذ اسمًا جديدًا (v2) ويُغيَّر هنا وحده. الأصل في docs/journey/initiative-guide.
// لا يُجمع شيء: رابط عادي يفتحه المتصفح، بلا عدّ نقرات ولا طلب إلى الخادم.
import { DIMENSIONS, LEVELS } from '../../supabase/functions/leaders-api/logic.js';

export const GUIDE_FILES = Object.freeze({
  mobile: '/media/initiative-guide-mobile-v1.pdf',     // صفحات طولية بعمود واحد ولقطات بعرض الجوال
  desktop: '/media/initiative-guide-desktop-v1.pdf',   // صفحات عرضية ولقطات بعرض الحاسوب، وهي نسخة الطباعة
});
export const GUIDE_LABEL = 'دليل بناء الوثيقة خطوة بخطوة';
// حد الجوال نفسه الذي يظهر عنده شريط التبويب السفلي في styles.css (max-width: 759px)، فنسخة الهاتف لمن يرى واجهة الهاتف
export const GUIDE_NARROW = '(max-width: 759px)';

// لقطات الدليل وأرقامه (11 فصلًا منها 7 مطلوبة) من وثيقة التأسيسي في الأطر الثلاثة، فلا يظهر لغيره ما لا يطابق شاشته.
// المستويات من بيان المسار (trackManifest(...).levels) والتأسيسي أول LEVELS، كما يسميه الخادم والتطبيق: لا قاعدة ثانية هنا.
// بلا مسار معروف (levels فارغ) لا يظهر الدليل.
export const guideApplies = (levels) => !!levels && DIMENSIONS.every((d) => levels[d] === LEVELS[0]);

/** دالة خالصة: الرابط وتسميته لمن ينطبق عليه الدليل، وإلا null. narrow: هل الشاشة بعرض الجوال */
export function initiativeGuide(levels, narrow = false) {
  return guideApplies(levels) ? { href: narrow ? GUIDE_FILES.mobile : GUIDE_FILES.desktop, label: GUIDE_LABEL } : null;
}

// قراءة عرض الشاشة مرة عند العرض (راحة عرض: من دوّر جهازه يبقى رابطه صالحًا، فالنسختان الدليل نفسه)
export const guideNarrow = () => typeof window !== 'undefined' && !!window.matchMedia?.(GUIDE_NARROW).matches;
