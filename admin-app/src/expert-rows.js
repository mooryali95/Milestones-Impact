// أسطر الخبراء: قواعد العرض وحدها (التبويب، والحِمل من الطاقة، والجملة، والترتيب)، بلا رسم. الحِمل من الخادم (expert-load.js)،
// وحدّه من capacityOf نفسها التي يقرؤها الترشيح، فلا يُقال «فوق طاقته» لمن يراه الترشيح متاحًا
import { countAr, DIM_AR, EXPERT_ROLE_AR, EXPERT_STATUS } from '../../supabase/functions/leaders-api/labels.js';
import { COMMITTEE_AR, committeeApplication, contentOnly } from '../../supabase/functions/leaders-api/committees.js';
import { capacityOf } from '../../supabase/functions/leaders-api/logic.js';
import { waitedDays } from '../../supabase/functions/leaders-api/capstone-views.js';

const joinAnd = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join('، ')} و${list[list.length - 1]}`);
export const hoursAr = (n) => (Number.isInteger(n) ? countAr(n, 'ساعة واحدة', 'ساعتان', 'ساعات', 'ساعة') : `${n} ساعة`);
const byHoursAr = (n) => countAr(n, 'بساعة', 'بساعتين', 'ساعات', 'ساعة').replace(/^(\d)/, 'بـ$1');
export const peopleAr = (n) => (n === 0 ? 'مشاركين' : n === 1 ? 'مشارك' : n === 2 ? 'مشاركان' : countAr(n, '', '', 'مشاركين', 'مشاركًا').replace(/^\d+ /, ''));
const DAYS = ['يوم', 'يومين', 'أيام', 'يومًا'];
/** «منذ 3 أيام» من تاريخ، أو فارغ */
export const agoAr = (at) => { if (!at) return ''; const n = waitedDays(at); return n > 0 ? `منذ ${countAr(n, ...DAYS)}` : 'اليوم'; };

/** حِمل خبير: hours طاقته، وused ما يشغله، وover ما زاد. null حين لم يُقرأ حِمله */
export function loadOf(e) {
  if (!e?.load) return null;
  const { hours, used, full } = capacityOf(e);
  return { hours, used, over: hours > 0 ? Math.max(0, used - hours) : 0, full, known: hours > 0, people: e.load.people || 0 };
}
export const isOver = (e) => (loadOf(e)?.over || 0) > 0;

// من يعمل في الرحلة الآن. وعضو اللجنة بلا دور يخدم في لجنته لا في الرحلة، فمكانه تبويب اللجان
export const EXPERT_VIEWS = [
  { key: 'active', label: 'يعملون الآن', test: (e) => e.status === 'active' && !contentOnly(e) },
  { key: 'applied', label: 'طلبات الانضمام', test: (e) => e.status === 'applied' },
  { key: 'invited', label: 'مدعوون', test: (e) => e.status === 'invited' },
  { key: 'off', label: 'متوقفون', test: (e) => ['paused', 'suspended'].includes(e.status) },
];
export const ALL_VIEW = 'all';
export const isView = (k) => k === ALL_VIEW || EXPERT_VIEWS.some((p) => p.key === k);

/** تبويبات الصفحة: القوائم، وبينها طلبات الإسناد واللجان. ما كان فارغًا من المدعوين والمتوقفين لا يأخذ مكانًا إلا إن كان مفتوحًا */
export function expertTabs({ counts = {}, total = 0, attention = null, on = 'active', known = true }) {
  const n = (k) => (known ? counts[k] ?? 0 : null);
  return [
    { key: 'active', label: 'يعملون الآن', n: n('active') },
    { key: 'applied', label: 'طلبات الانضمام', n: n('applied') },
    { key: 'requests', label: 'طلبات الإسناد', n: attention, hint: attention == null ? undefined : `${attention} يحتاج تدخلًا` },
    { key: 'committees', label: 'اللجان والتغطية', n: null },
    ...['invited', 'off'].filter((k) => counts[k] || on === k).map((k) => ({ key: k, label: EXPERT_VIEWS.find((p) => p.key === k).label, n: n(k) })),
    { key: ALL_VIEW, label: 'الكل', n: known ? total : null },
  ];
}

/** جملة الصفحة: من يعمل، ومن يخدمون. serving فارغ أو صفر: يُذكر العاملون وحدهم */
export function expertsSay(active, serving) {
  if (!active) return 'لا خبير يعمل الآن';
  if (serving > 0) return `${countAr(active, 'خبير واحد يخدم', 'خبيران يخدمان', 'خبراء يخدمون', 'خبيرًا يخدمون')} ${countAr(serving, 'مشاركًا واحدًا', 'مشاركَين', 'مشاركين', 'مشاركًا')}`;
  return countAr(active, 'خبير واحد يعمل الآن', 'خبيران يعملان الآن', 'خبراء يعملون الآن', 'خبيرًا يعملون الآن');
}

/** دور الخبير في سطر: «موجّه ومستشار في إدارة المشروعات» */
export function rolesAr(e) {
  const roles = (e.roles || []).map((k) => EXPERT_ROLE_AR[k]?.[0] || k), dims = (e.dimensions || []).map((k) => DIM_AR[k] || k);
  if (!roles.length) return '';
  return `${joinAnd(roles)}${dims.length === 0 ? '' : dims.length >= Object.keys(DIM_AR).length ? ' في الأطر كلها' : ` في ${joinAnd(dims)}`}`;
}

/** ما يخدم فيه: أدواره في الرحلة وعضويته في اللجان. وطالب العضوية يُقال طلبه في سطر حاله */
export function serviceLine(e) {
  const roles = rolesAr(e), com = e.status === 'applied' && committeeApplication(e) ? '' : (e.committees || []).map((k) => COMMITTEE_AR[k]).filter(Boolean).join(' و');
  return roles && com ? `${roles}، وعضو ${com}` : roles || (com && `عضو ${com}`);
}

/** جملة الحِمل: ما يشغله من طاقته، ثم ما زاد أو اكتمل */
export function loadLine(l) {
  if (!l) return { text: 'تعذّرت قراءة حِمله' };
  if (!l.known) return { text: l.used ? `حِمله ${hoursAr(l.used)}` : 'بلا حِمل الآن', gap: true };
  return { text: `${l.used} من ${hoursAr(l.hours)}`, bad: l.over ? `فوق طاقته ${byHoursAr(l.over)}` : l.full ? 'بلغ طاقته' : '' };
}

/** ما ينتظره عمله (admin.expert-backlog): الحابس لمشارك بانتظار قراره */
export function backlogLine(b) {
  if (!b?.open) return null;
  const open = countAr(b.open, 'عمل واحد ينتظر قراره', 'عملان ينتظران قراره', 'أعمال تنتظر قراره', 'عملًا ينتظر قراره');
  const old = b.oldest_days > 0 ? `، ${b.open > 1 ? 'أقدمها ' : ''}منذ ${countAr(b.oldest_days, ...DAYS)}` : '';
  const late = b.overdue ? (b.open === 1 ? 'تجاوز المهلة' : b.overdue === b.open ? 'كلها تجاوزت المهلة' : countAr(b.overdue, 'واحد تجاوز المهلة', 'اثنان تجاوزا المهلة', 'تجاوزت المهلة', 'تجاوز المهلة')) : '';
  return { text: `${open}${old}`, late };
}
export const lateWork = (list) => (list || []).reduce((a, b) => a + (b.overdue || 0), 0);

// الترتيب: القيمة لكل مفتاح. المعتاد للعاملين الأكثر حِملًا نسبةً إلى طاقته، ولطلبات الانضمام الأقدم أولًا، ولغيرهم ترتيب الخادم (الأحدث)
export const loadRatio = (e) => { const l = loadOf(e); return !l ? null : l.known ? l.used / l.hours : l.used / 100; };
export const expertSorts = (backlog = {}) => ({
  name: (e) => e.full_name, load: loadRatio, late: (e) => backlog[e.id]?.overdue || null, rating: (e) => e.rating?.avg ?? null,
  hours: (e) => e.weekly_hours, given: (e) => e.stats?.hours || null, status: (e) => EXPERT_STATUS[e.status], joined: (e) => e.created_at,
});
export const DEFAULT_SORT = { active: '-load', applied: 'joined' };
export const sortOptions = (view) => [
  ['', view === 'active' ? 'الأكثر حِملًا' : view === 'applied' ? 'الأقدم طلبًا' : 'الأحدث'],
  ...(view === 'applied' ? [['-joined', 'الأحدث طلبًا']] : view === 'active' ? [['-joined', 'الأحدث انضمامًا']] : [['-load', 'الأكثر حِملًا']]),
  ['-late', 'الأكثر تأخرًا'], ['-rating', 'الأعلى تقييمًا'], ['-hours', 'الأوسع طاقة'], ['-given', 'الأكثر ساعات مقدّمة'], ['name', 'الاسم'], ...(view === ALL_VIEW ? [['status', 'الحالة']] : []),
];
