// منطق طلبات التواصل بلا واجهة، ليُختبر وحده
import { applyFilters, sortRows } from './filters.js';
import { awaitsReply, LATE_HOURS, replyBy, replyLate, waitedHours } from '../../supabase/functions/_shared/contact-due.js';
import { daysAr, daysSince } from './dates.js';
import { unitAr } from '../../supabase/functions/leaders-api/count-ar.js';
export const STATUS_AR = { new: 'جديد', read: 'مقروء', replied: 'تم الرد', archived: 'مؤرشف' };
export const INTEREST_AR = {
  leaders: 'برنامج القادة', matrix: 'مصفوفة التأثير', partnership: 'شراكة استراتيجية', general: 'استشارة عامة',
  A: 'استشارة قيادية', B: 'تنفيذ مؤسسي', C: 'شراكة استراتيجية', assessment: 'تقرير مقياس الجاهزية',
};
// مصادر الطلبات: الموقع الرئيسي، وصفحة القادة، ومقياس جاهزية الأثر (بوابة تقريره تمر بإجراء contact نفسه منذ 2026-11-11)
export const SOURCE_AR = { 'MI-HOME': 'الرئيسية', 'MI-LEADERS': 'القادة', 'MI-ASSESSMENT': 'مقياس الجاهزية' };
// شارة المصدر: ما جاء من الموقع الرئيسي (ومنه المقياس) بلون الرئيسية، وصفحة القادة بلونها
export const sourceTone = (product) => (product === 'MI-LEADERS' ? 'leaders' : 'home');
export const PAGE_SIZE = 20;
// تسميات مختصرة لشارة نوع الطلب في الجدول (سطر واحد)، والكاملة في اللوحة والتصدير. المصدر هنا وحده
export const INTEREST_SHORT = { partnership: 'شراكة', C: 'شراكة', assessment: 'تقرير المقياس', A: 'استشارة قيادية', B: 'تنفيذ مؤسسي' };
export const interestShort = (k) => INTEREST_SHORT[k] || INTEREST_AR[k] || k || '—';

// ── المتأخر: طلب لم يُرد عليه (جديد أو مقروء) بعد 4 ساعات عمل، وهي الوعد الذي يقرؤه المرسل. الحكم في contact-due.js وحده ──
/** أيام الانتظار لطلب لم يُرد عليه، وnull لما رُد عليه أو أُرشف */
export const awaitingDays = (r, now = new Date()) => (awaitsReply(r) ? daysSince(r.created_at, now) : null);
export const isLate = (r, now = new Date()) => replyLate(r, +now);
/** مدة الانتظار كما تُقرأ: بالأيام بعد اليوم الأول، وقبله بساعات العمل */
export function awaitingAr(r, now = new Date()) {
  const days = awaitingDays(r, now);
  if (days == null) return '';
  const h = Math.floor(waitedHours(r, +now) || 0);
  return days >= 1 ? daysAr(days) : h === 1 ? 'ساعة عمل' : h === 2 ? 'ساعتي عمل' : h >= 3 ? `${h} ساعات عمل` : 'أقل من ساعة عمل';
}
/** ما لم يُرد عليه وتأخر، لعدّاد القائمة وسطر الرئيسية */
export const lateContacts = (rows, now = new Date()) => (rows || []).filter((r) => isLate(r, now)).length;

/** أقرب مهلة رد لم تفت بعد: صاحبها ولحظتها، وnull حين لا طلب في وقته */
export function nextReply(rows, now = new Date()) {
  const due = (rows || []).filter((r) => awaitsReply(r) && !isLate(r, now)).map((r) => ({ name: r.name || '', at: replyBy(r) })).filter((x) => x.at != null);
  return due.length ? due.reduce((a, b) => (b.at < a.at ? b : a)) : null;
}
/** «55 دقيقة»، «ساعتان»: ما بقي حتى لحظة، بساعات الحائط. gen للجر بعد «خلال»: «ساعتين» */
export function durAr(at, now = Date.now(), gen = false) {
  const m = Math.max(1, Math.round((at - now) / 60000));
  const two = gen ? 'ين' : 'ان';
  if (m < 60) return m === 1 ? 'دقيقة' : m === 2 ? `دقيقت${two}` : `${m} ${unitAr(m, 'دقائق', 'دقيقة')}`;
  const h = Math.round(m / 60);
  if (h < 48) return h === 1 ? 'ساعة' : h === 2 ? `ساعت${two}` : `${h} ${unitAr(h, 'ساعات', 'ساعة')}`;
  const d = Math.round(h / 24);
  return d === 2 ? `يوم${two}` : `${d} ${unitAr(d, 'أيام', 'يومًا')}`;
}
export const leftAr = (at, now = Date.now()) => { const d = durAr(at, now); return `${/يوم/.test(d) ? 'بقي' : 'بقيت'} ${d}`; };
const waitAr = (n) => (n === 1 ? 'طلب واحد ينتظر ردك' : n === 2 ? 'طلبان ينتظران ردك' : `${n} ${unitAr(n, 'طلبات تنتظر ردك', 'طلبًا ينتظر ردك')}`);
/** جملة رأس الصفحة: كم ينتظر، وكم تأخر، أو متى أول مهلة. { text, late } */
export function contactsHead(rows, now = new Date()) {
  const n = (rows || []).filter(awaitsReply).length;
  if (!n) return { text: rows?.length ? 'كل الطلبات رُدّ عليها' : 'لا طلبات تواصل بعد', late: '' };
  const late = lateContacts(rows, now);
  if (late) return { text: waitAr(n), late: late === n ? (n === 1 ? 'وقد تأخر' : n === 2 ? 'وقد تأخرا' : 'وقد تأخرت كلها') : late === 1 ? 'تأخر واحد منها' : `تأخر ${late} منها` };
  const next = nextReply(rows, now);
  return { text: `${waitAr(n)}${next ? `، ${n === 1 ? '' : 'والأول '}خلال ${durAr(next.at, +now, true)}` : ''}`, late: '' };
}
/** ما يُكتب بجوار الاسم في القائمة: ما بقي للمهلة، أو كم مضى بعدها (لا منذ وصول الطلب)، أو الحالة */
export function rowState(r, now = new Date()) {
  if (!awaitsReply(r)) return { text: STATUS_AR[r.status] || r.status, tone: '' };
  const at = replyBy(r);
  if (isLate(r, now)) return { text: `تأخر ${at == null ? awaitingAr(r, now) : durAr(+now, at, true)}`, tone: 'late' };
  return { text: at == null ? STATUS_AR[r.status] : leftAr(at, +now), tone: 'due' };
}

// حقول الفلترة وأعمدة الفرز لشريط الفلترة الموحد (FilterBar): تعريف واحد للشاشة وللاختبار
export const CONTACT_FIELDS = [
  // تبويبات الرأس (CONTACT_TABS) تكتب قيمها في هذا الحقل نفسه: مصدر واحد للرابط والرقاقة والتصدير. open: كل ما لم يُرد عليه، جديده ومقروءه
  { key: 'status', label: 'الحالات', aria: 'الحالة', get: (r) => (awaitsReply(r) ? [r.status, 'open'] : r.status), options: [['open', 'بلا رد'], ...Object.entries(STATUS_AR)] },
  { key: 'source', label: 'المصادر', aria: 'المصدر', get: (r) => r.product, options: Object.entries(SOURCE_AR) },
  { key: 'late', label: 'المهلة', aria: 'المتأخر', all: 'كل المهل', get: (r) => (isLate(r) ? '1' : awaitsReply(r) ? '0' : ''), options: [['1', `متأخر (${LATE_HOURS} ساعات عمل فأكثر بلا رد)`], ['0', 'في وقته، ينتظر الرد']] },
];
export const CONTACT_KEYS = ['q', 'status', 'source', 'late', 'sort'];
// تبويبات الرأس: كل تبويب يكتب قيمته في f.status، وعدده من كل الطلبات لا من المرشَّح
export const CONTACT_TABS = [['open', 'بلا رد'], ['replied', 'تم الرد'], ['archived', 'المؤرشفة'], ['', 'الكل']];
export const tabCounts = (all) => { const n = countBy(all); return { open: (n.new || 0) + (n.read || 0), replied: n.replied || 0, archived: n.archived || 0, '': all.length }; };
export const contactText = (r) => [r.name, r.email, r.organization, r.phone].filter(Boolean).join(' ');
export const CONTACT_SORTS = { name: (r) => r.name, org: (r) => r.organization, date: (r) => r.created_at, status: (r) => STATUS_AR[r.status] || r.status };
export const filterContacts = (rows, state) => sortRows(applyFilters(rows, { fields: CONTACT_FIELDS, text: contactText }, { q: '', status: '', source: '', ...state }), CONTACT_SORTS, state.sort || (state.status === 'open' ? 'date' : ''));
// ترتيب القائمة: «بلا رد» الأقدم أولًا (مهلته أقرب)، وغيره بترتيب الوصول
export const CONTACT_SORT_AR = [['', 'الترتيب المعتاد'], ['-date', 'الأحدث أولًا'], ['date', 'الأقدم أولًا'], ['name', 'بالاسم'], ['org', 'بالجهة'], ['status', 'بالحالة']];

export const countBy = (rows) => rows.reduce((m, r) => ({ ...m, [r.status]: (m[r.status] || 0) + 1 }), {});

// أرقام الصفحات المعروضة: الأولى والأخيرة وما حول الحالية، و«…» للفجوات
export function pageList(page, pages) {
  const out = [];
  for (let i = 1; i <= pages; i += 1) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 1) out.push(i);
    else if (Math.abs(i - page) === 2) out.push('…');
  }
  return out.filter((x, i, a) => !(x === '…' && a[i - 1] === '…'));
}

// صيغة بريد معقولة (لا تحقق كامل): تمنع حقن ?cc= أو أسطر في رابط mailto
export const validEmail = (e) => typeof e === 'string' && e.length <= 254 && /^[^\s@?&#<>"',;:]+@[^\s@?&#<>"',;:]+\.[^\s@?&#<>"',;:]+$/.test(e.trim());
/** رابط الرد بالبريد مرمَّزًا، وnull إن لم يكن البريد صالحًا */
export function mailto(r) {
  if (!validEmail(r.email)) return null;
  const subject = encodeURIComponent('رداً على استفساركم — Milestone Impact');
  const body = encodeURIComponent(`السلام عليكم ${r.name}،\n\nشكراً لتواصلكم مع Milestone Impact.\n\n`);
  const [local, domain] = r.email.trim().split('@');
  return `mailto:${encodeURIComponent(local)}@${encodeURIComponent(domain)}?subject=${subject}&body=${body}`;
}
