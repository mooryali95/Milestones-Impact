// أقسام تطبيق القادة في اللوحة: المفتاح والاسم. ملف صغير مستقل يقرؤه شريط البحث (Palette) وقسم القادة معًا، فلا
// يجرّ استيراده من Leaders.jsx الأقسام كلها إلى الحزمة الرئيسية (التدقيق 2026-11-10، البند 9.13)
import { ADMIN_NAV_AR, PROGRESS_TABLE_AR, QUEUE_KIND_AR, TRACK_COUNT } from '../../supabase/functions/leaders-api/labels.js';

export const TABS = [
  ['overview', 'الرئيسية'], ['insight', 'مواضع التعثر'], ['participants', 'المشاركون'], ['orgs', 'الجهات'], ['tracks', `المسارات الـ${TRACK_COUNT}`],
  ['programs', 'البرامج والدفعات'], ['hall', 'القاعة الحية'], ['journey', 'الرحلة والمتطلبات'], ['content', 'بنك المحتوى'], ['activities', 'الحضور والجلسات'], ['assessment', 'أسئلة القياس'], ['levels', 'المستويات والتسكين'], ['proofs', QUEUE_KIND_AR.level_proof], ['book', 'مراجعة الكتاب وإصداره'], ['handbook', 'تحرير الكتاب والاختبارات'], ['library', 'المكتبة'], ['katon', 'بنك كاتون'], ['capstones', 'المبادرات'], ['progress', PROGRESS_TABLE_AR.title], ['lab', 'مختبر القائد'], ['experts', 'الخبراء'], ['mailcenter', 'البريد'], ['mail', 'قوالب البريد'], ['impact', ADMIN_NAV_AR.analytics], ['f360', 'تقييم 360'], ['certs', 'الشهادات'], ['payments', 'المدفوعات'], ['settings', 'الإعدادات العامة'], ['ai', 'المساعد الذكي'], ['health', 'صحة المنصة'],
];
// أقسام تُفتح برابطها ومن البحث (Ctrl K) دون بند في الشريط، وبابها من الرئيسية: شاشة المراجعة وتأخذ الشاشة كلها (Review.jsx)،
// و«القائمة الكاملة» لكل ما ينتظر بأسمائه (Inbox.jsx)، و«المتوقفون» وتذكيرهم (OverviewBoard.jsx). بندها في الشريط بند الرئيسية
export const REVIEW_TAB = 'review';
export const WAITING_TAB = 'waiting';
export const STUCK_TAB = 'stuck';
export const EXTRA_TABS = [[REVIEW_TAB, 'المراجعة'], [WAITING_TAB, 'القائمة الكاملة'], [STUCK_TAB, 'المتوقفون'], ['analytics', 'مسار المشاركين']];
// «مسار المشاركين» (‎#/leaders/analytics‎) تبويب في «الأثر والتحليل»، فبندها المضاء بنده
export const navTab = (tab) => (tab === 'analytics' ? 'impact' : EXTRA_TABS.some(([k]) => k === tab) ? 'overview' : tab);
// أقسام ميزات قيد البناء ومفتاح كل منها (features.js على الخادم): عليها شارة «مخفي عن المستخدمين» حين تُطفأ
export const FEATURE_TABS = { hall: 'hall', katon: 'katon', f360: 'f360' };
// أقسام لا تظهر إلا للمدير العام أو المالك (والخادم يرفض غيرهما على كل حال)
export const OWNER_TABS = new Set(['ai']);
// «المساعد الذكي» قسم واحد في الشريط بثلاثة تبويبات داخلية (قرار المالك 2026-11-17)، والتبويب الداخلي في العنوان:
// #/leaders/ai/<site|guidance|access>. الاسم القديم في keys ليجده البحث (Ctrl K) بأي من الاسمين
export const AI_TABS = [['site', 'مساعد الموقع', ['المساعد الآلي']], ['guidance', 'التوجيه والإرشاد', []], ['access', 'الإتاحة', ['إتاحة التوجيه']]];
// الروابط القديمة (بريد التنبيه والإشارات المحفوظة) تصل إلى تبويبها الداخلي: القسم القديم ← [القسم، التبويب الداخلي]
export const TAB_ALIASES = { agent: ['ai', 'site'], guidance: ['ai', 'guidance'], 'guidance-access': ['ai', 'access'], certificates: ['certs'] };
// معمارية القائمة الجانبية (تصميم الإدارة الذي اعتمده المالك 2026-12-24): الأولى «العمل اليومي» ظاهرة دائمًا بلا عنوان، وما يُفتح
// أحيانًا تحت «كل الأقسام»: «المتابعة» القراءة والأرقام، و«المحتوى» ما يُبنى للمشارك، و«التشغيل» البريد والسياسات والصحة، ثم «المنصات
// الأخرى» خارج تطبيق القادة (PLATFORMS أدناه). كل قسم في مجموعة واحدة، والمفاتيح نفسها فتبقى الروابط (#/leaders/<القسم>) كما هي
export const NAV_GROUPS = [
  [ADMIN_NAV_AR.now, ['overview', 'participants', 'capstones', 'programs', 'orgs', 'activities', 'experts', 'payments', 'impact', 'mailcenter']],
  [ADMIN_NAV_AR.follow, ['insight', 'progress', 'certs', 'hall', 'f360']],
  [ADMIN_NAV_AR.content, ['journey', 'handbook', 'book', 'library', 'content', 'katon', 'lab', 'assessment', 'levels', 'proofs', 'tracks']],
  [ADMIN_NAV_AR.ops, ['mail', 'health', 'ai', 'settings']],
];
// سياقات خارج تطبيق القادة، مصدرها واحد للقائمة الجانبية والبحث (Ctrl K). «طلبات التواصل» مع العمل اليومي لأنها مما ينتظر الرد
export const CONTACTS = ['contacts', 'طلبات التواصل'];
export const PLATFORMS = [['matrix', 'مصفوفة التأثير'], ['planner', 'المخطِّط'], ['sspdf', 'SSPDF', 'en'], ['visits', 'زيارات الموقع'], ['ecosystem', 'المنظومة']];
// بنود العمل اليومي بترتيبها في القائمة، وطلبات التواصل قبل المدفوعات
export const dailyKeys = (keys = NAV_GROUPS[0][1]) => keys.flatMap((k) => (k === 'payments' ? [CONTACTS[0], k] : [k]));
// الاسم السابق للقسم الذي تغيّر اسمه (المرحلة 6): يُقدَّم صاحبه في البحث على من يذكره في كلماته. ولكل اسم سابق قسم واحد
export const TAB_WAS = { overview: ['نظرة عامة'], insight: ['الرؤية الشاملة'], progress: ['جدول التقدم الموحد'], mailcenter: ['مركز البريد'], impact: ['قياس الأثر', 'التحليل العام'], handbook: ['كتاب القائد'], book: ['الكتاب الأم'] };
// كلمات بحث إضافية للقسم (Ctrl K) فيُوجد بما كان يُعرف به: «صحة المنصة» بيت جاهزية الإطلاق وحالة النظام وبيئة التجربة
// (تصور تبويبات الإدارة 2026-11-24، المرحلة أ)
export const TAB_KEYWORDS = { proofs: ['مستوى مبدئي', 'كيف تبدأ الرحلة', 'اعتراض', 'حديث قصير', 'اعتماد المستوى'], overview: ['قرارات اليوم'], review: ['ينتظرني', 'قرار', 'اعتماد'], waiting: ['ينتظرني', 'قبول المشاركين', 'دفعات معلقة', 'قرارات اليوم', 'صندوق', 'اعتماد'], stuck: ['قائمة التعثر', 'المتعثرون', 'تذكير'],
  insight: ['أين توقف المشاركون', 'حمل الخبراء', 'سجل التغييرات', 'ماذا تغيّر'], book: ['كتاب القائد', 'إصدار الكتاب', 'لجنة المحتوى'], handbook: ['الكتاب الأم', 'الأبواب', 'النماذج التعليمية'], mail: ['مركز البريد', 'قوالب الرسائل'],
  library: ['أدلة', 'دليل المشغّل', 'دليل يوم الجلسة', 'دليل بناء الرحلة', 'دليل الخبير', 'دليل مسؤول الجهة', 'مصطلحات', 'تعليمات', 'مساعدة'],
  analytics: ['الرؤية الشاملة', 'التحليل العام', 'الأثر والتحليل', 'التحليل', 'القمع', 'التوزيع', 'نتائج الدفعات', 'اتجاه البرنامج', 'تعريفات الأرقام', 'تقرير'], progress: ['التقدم', 'الجاهزية', 'الاكتمال'], health: ['جاهزية الإطلاق', 'حالة النظام', 'الفحوص التشغيلية', 'الحساب التجريبي', 'بيئة التجربة', 'الحالة'],
  // ما يبحث عنه المدير بكلمته هو لا باسم القسم (تدقيق السهولة 2026-12)
  payments: ['الدفع', 'دفعة مالية', 'دفعات معلقة', 'دفع', 'الأسعار', 'سعر القياس', 'إيراد', 'فاتورة', 'استرداد', 'خصم', 'رعاية الجهات'], orgs: ['رابط الدعوة', 'رعاية', 'الرعاية', 'خصم', 'رموز الرعاية', 'مقاعد', 'مسؤول الجهة'],
  participants: ['تصدير', 'تقرير المشاركين', 'استيراد'], capstones: ['مبادرة', 'تصدير المبادرات', 'الوثائق'], impact: ['تقرير', 'تقرير الأثر', 'تصدير التقرير'],
  activities: ['جلسة', 'ورشة', 'رمز الحضور'], mailcenter: ['رسالة', 'إيميل', 'إشعارات'] };
// مجموعة القسم الأصلية في NAV_GROUPS؛ الشريط والبحث (Ctrl K) يقرآن المجموعة الفعلية من groupOf أدناه فلا يختلفان
export const GROUP_OF = Object.fromEntries(NAV_GROUPS.flatMap(([g, keys]) => keys.map((k) => [k, g])));
// مجموعة «تجريبي» الأخيرة (المرحلة 7 من تصور تطبيق القادة 2026-11-26): أقسام الميزات المخفية عن المستخدمين (FEATURE_TABS) تخرج من
// مجموعاتها إلى مجموعة أخيرة، فلا تتوسط ما يعمل للمستخدمين
export const TRIAL_GROUP = 'تجريبي';
// مصدر القائمة الواحد: يُرسم منها عمود العمل اليومي ولوحة «كل الأقسام» (AllSections.jsx).
// isHidden(k) صحيح لقسم ميزة مطفأة؛ لا يُنقل إلا ما في FEATURE_TABS
export function navGroups(isHidden = () => false) {
  const trial = (k) => !!FEATURE_TABS[k] && !!isHidden(k);
  const groups = NAV_GROUPS.map(([g, keys]) => [g, keys.filter((k) => !trial(k))]).filter(([, keys]) => keys.length);
  const t = NAV_GROUPS.flatMap(([, keys]) => keys).filter(trial);
  return t.length ? [...groups, [TRIAL_GROUP, t]] : groups;
}
// المجموعة الفعلية للقسم كما في الشريط: «تجريبي» لقسم ميزة مطفأة، وإلا مجموعته الأصلية
export const groupOf = (k, isHidden = () => false) => (FEATURE_TABS[k] && isHidden(k) ? TRIAL_GROUP : GROUP_OF[k]);
// قبل وصول مفاتيح الميزات لا يُعرف مكان أقسامها، فتُحجب من الشريط (إلا القسم المفتوح) حتى لا تقفز بعد الوصول
export const navReady = (k, flagsLoaded, tab) => flagsLoaded || !FEATURE_TABS[k] || k === tab;

// صفحات البيانات الكثيفة بجسم أعرض (.dash-body.wide، قرار المالك 2026-12-17): قوائمها وحدها، لا صفحة سجل مفتوح.
// المصدر الواحد لهذا التمييز، وصفحات القراءة تبقى بعرضها 1360px
export const WIDE_TABS = Object.freeze(['capstones', 'participants', 'orgs', 'progress', 'payments', 'certs', 'experts']);
export const wideBody = (tab, id) => WIDE_TABS.includes(tab) && !id;

// القسم المفتوح من المسار، بمصدر واحد للقائمة الجانبية والشاشة: الاسم القديم إلى قسمه، والمجهول وما لا يُسمح به إلى الرئيسية.
// owner: المدير العام أو المالك (OWNER_TABS)
const TAB_KEYS = new Set([...TABS, ...EXTRA_TABS].map(([k]) => k));
export const TAB_LABEL = Object.freeze(Object.fromEntries([...TABS, ...EXTRA_TABS]));
export const tabAllowed = (k, owner) => !OWNER_TABS.has(k) || !!owner;
export function resolveTab({ tab, id } = {}, owner = false) {
  const alias = TAB_ALIASES[tab] || null;
  const [t, i] = alias || [tab, id];
  return { alias, tab: TAB_KEYS.has(t) && tabAllowed(t, owner) ? t : 'overview', id: i || null };
}
// لوحة السبرنتات (‎#/leaders/programs/board/<البرنامج>‎) تأخذ الشاشة كلها، فلا قائمة بجوارها
export const boardOf = (tab, id) => (tab === 'programs' && String(id || '').startsWith('board/') ? id.slice(6) : null);
