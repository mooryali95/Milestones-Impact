// ════════════════════════════════════════════════════════════════
// «عاين بعين…» لمنسق الجهة والمشرف العام (المرحلة 3 من مستوى الحساب التجريبي): منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// لا حساب ولا جلسة: الخادم يبني ما يصل كل دور بدوال الدور نفسها (coordParticipant ونظرة المشرف)، وهنا يُختصر
// إلى قائمة «ما يرى» بالشكل نفسه الذي تعرضه معاينة الخبير (sees وcan)، فلا تختلف الشاشة باختلاف الدور.
import { coordPermissions, COORD_TEMPLATES } from './logic.js';
import { PROVISIONAL_MARK_AR } from './labels.js';

export const COORD_TEMPLATE_AR = { executive: 'راعٍ تنفيذي', program: 'مدير البرنامج في الجهة', hr: 'الموارد البشرية' };
export const coordTemplate = (t) => (Object.hasOwn(COORD_TEMPLATES, t) ? t : 'program');
export const coordPermsOf = (t) => coordPermissions(COORD_TEMPLATES[coordTemplate(t)], coordTemplate(t));

/**
 * @param {{ perms: Record<string, boolean>, row: any, vis?: Record<string, boolean>, consent?: boolean, hasOrg?: boolean, counted?: boolean }} input
 * ما يراه منسق الجهة بقالب صلاحياته عن مشارك. row: ناتج coordParticipant (null حين لا قائمة)،
 * vis: مفاتيح رؤية الجهة، consent: موافقة المشارك على مشاركة مستوياته.
 */
export function coordSees({ perms, row, vis = {}, consent = false, hasOrg = true, counted = true }) {
  // حساب العرض والاختبار خارج لوحة المنسق الحقيقية (orgFilter)، فلا يراه منسق ولو كانت له جهة
  if (hasOrg && !counted) return { sees: [], can: [], note: 'حساب تجريبي أو اختبار، فلا يراه أي مسؤول جهة.' };
  if (!hasOrg) return { sees: [], can: [], note: 'لا جهة لهذا المشارك، فلا يراه أي مسؤول جهة.' };
  const on = (k) => vis[k] !== false;
  const named = !!row;
  const sees = [
    { label: 'الاسم والمسمى والمرحلة ونسبة الإنجاز', visible: named, value: named ? `${row.progress}%` : null },
    { label: 'آخر دخول', visible: named && 'last_login_at' in row, value: null },
    { label: 'وسائل التواصل', visible: named && 'email' in row, value: named ? row.email || null : null },
    { label: 'المستويات والمسار', visible: named && !!row.levels, value: perms.scores && !consent ? 'بانتظار موافقة المشارك' : row?.levels && row.level_provisional ? PROVISIONAL_MARK_AR : null },
    { label: 'مبادرته المعتمدة وأثرها', visible: on('coord_initiatives'), value: on('coord_initiatives') && !named ? 'بلا اسمه' : null },
    { label: 'مجاميع تقييم 360', visible: !!perms.scores && on('coord_f360'), value: perms.scores && on('coord_f360') ? 'مجمّعة بلا صف فردي' : null },
    { label: 'فريق البرنامج', visible: !!perms.team, value: null },
  ];
  const can = [perms.export && 'تصدير قائمة المشاركين', named && 'تأكيد مقيّميه'].filter(Boolean);
  return { sees, can, note: named ? '' : 'يرى الأرقام المجمّعة للجهة وحدها، ولا يظهر له اسم هذا المشارك.' };
}

/**
 * ما يراه المشرف العام عن مشارك في نظرته: محكّمه وبنوده المعلقة وما يتصرف فيه منها
 * @param {{ listed?: boolean, items?: { kind_ar: string, sub?: string, late_ar?: string, waiting_ar?: string, actions: string[] }[], judge?: string }} v
 */
export function supervisorSees({ listed = false, items = [], judge = '' }) {
  if (!listed) return { sees: [], can: [], note: 'لا يظهر في نظرة المشرف: الحساب التجريبي وحساب الاختبار خارجها.' };
  const sees = [
    { label: 'محكّمه', visible: !!judge, value: judge || null },
    ...items.map((x) => ({ label: x.kind_ar + (x.sub ? `: ${x.sub}` : ''), visible: true, value: x.late_ar || x.waiting_ar || null })),
  ];
  const acts = [...new Set(items.flatMap((x) => x.actions))];
  /** @type {Record<string, string>} */
  const AR = { approve: 'الاعتماد', return: 'الإعادة بملاحظة', reassign: 'إعادة الإسناد', read: 'تعليم النماذج مقروءة' };
  // optional-exempt: بنود معلقة من نظرة المشرف تُعرض كما هي، لا عدّ لنشاط ولا ورشة
  return { sees, can: acts.map((a) => AR[a]), note: items.length ? '' : 'لا بند معلق له الآن، فلا يظهر في قائمة ما ينتظر قرارًا.' };
}
