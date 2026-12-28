// «تقييم 360» بلا واجهة: التبويبات بلسان الإدارة، وترتيب الصفوف، والاستجابة، وما يقوله المشهد. الشاشة في screens/Feedback360.jsx
import { countAr, FEEDBACK_GROUP_AR } from '../../supabase/functions/leaders-api/labels.js';

/** حالات الدورة تبويبات. نص الحالة في الخادم موجه إلى المشارك («سُلّم لك»)، فأسماؤها هنا لمن يديرها */
export const CYCLE_TABS = Object.freeze([['approval', 'تنتظر الاعتماد'], ['closed', 'تنتظر التسليم'], ['open', 'مفتوحة'], ['nominating', 'في الترشيح'], ['released', 'سُلّمت'], ['cancelled', 'أُلغيت'], ['all', 'الكل']]);
export const TAB_KEYS = CYCLE_TABS.map(([k]) => k);
export const CYCLE_AR = Object.freeze({ approval: 'القائمة تنتظر الاعتماد', closed: 'ينتظر تسليم التقرير', open: 'مفتوح للمقيّمين', nominating: 'يختار مقيّميه', released: 'سُلّم التقرير', cancelled: 'أُلغيت' });
/** أقصى ما يعيده الخادم في القائمة الواحدة: عنده تُقرأ كل حالة وحدها ولا تُكتب أعداد ناقصة */
export const CYCLE_LIMIT = 500;

// ما ينتظر الإدارة أولًا، ثم ما يجري، وإلا الكل
export const firstTab = (cycles) => ['approval', 'closed', 'open'].find((k) => cycles.some((c) => c.status === k)) || 'all';
/** صفوف التبويب. ما ينتظر فعلًا يبدأ بالأقدم (الخادم يعيد الأحدث أولًا)، والمفتوح بأقربه إغلاقًا */
export function cyclesIn(cycles, tab) {
  if (tab === 'all') return cycles;
  const rows = cycles.filter((c) => c.status === tab).reverse();
  if (tab === 'open' || tab === 'closed') return rows.sort((a, b) => String(a.closes_at || '9').localeCompare(String(b.closes_at || '9')));
  return tab === 'approval' ? rows : rows.reverse();
}

const LISTED = new Set(['approval', 'nominating']);
/** قبل الاعتماد المقيّمون أسماء رشحها المشارك ولم يُدعوا بعد */
export const listed = (c) => LISTED.has(c.status);
export const ratersAr = (n) => countAr(n, 'مقيّم', 'مقيّمان', 'مقيّمين', 'مقيّمًا');
/** ['المدير المباشر 1 من 1', 'الزملاء 1 من 2']، وقبل الدعوة العدد وحده */
export const groupsAr = (c) => Object.entries(c.counts || {}).filter(([, x]) => x?.invited)
  .map(([g, x]) => `${FEEDBACK_GROUP_AR[g] || ''} ${listed(c) ? x.invited : `${x.submitted} من ${x.invited}`}`.trim());

/** استجابة المقيّمين في الصفوف، بلا حساب الاختبار. وما تنتظر قائمته الاعتماد لم يُدعَ مقيّموه، فلا يُحسب عليهم أنهم لم يرسلوا */
export function responseOf(rows) {
  const sent = rows.filter((c) => !c.is_test && !listed(c) && c.invited > 0);
  const sum = (list, k) => list.reduce((n, x) => n + (x?.[k] || 0), 0);
  const invited = sum(sent, 'invited'), submitted = sum(sent, 'submitted');
  if (!invited) return null;
  const groups = Object.keys(FEEDBACK_GROUP_AR).map((g) => {
    const of = sent.map((c) => c.counts?.[g]);
    return { key: g, label: FEEDBACK_GROUP_AR[g], invited: sum(of, 'invited'), submitted: sum(of, 'submitted') };
  }).filter((g) => g.invited);
  return { invited, submitted, pct: Math.round((submitted / invited) * 100), groups };
}

const EMPTY_AR = { approval: 'لا قائمة تنتظر الاعتماد', closed: 'لا تقرير ينتظر التسليم', open: 'لا نافذة مفتوحة للمقيّمين', nominating: 'لا أحد يختار مقيّميه الآن', released: 'لم يُسلّم تقرير بعد', cancelled: 'لا دورة أُلغيت', all: 'لا دورات بعد' };
/** متى يصل شيء إلى تبويب فارغ. ما أُلغي لا يُنتظر */
export const HINT_AR = Object.freeze({
  approval: 'تصل القائمة هنا حين يرسلها المشارك للاعتماد.', closed: 'يصل التقرير هنا حين تُغلق نافذة مقيّميه.', open: 'تُفتح النافذة بعد اعتماد القائمة.',
  nominating: 'يظهر المشارك هنا حين يبدأ تقييمه في رحلته.', released: 'يظهر التقرير هنا بعد تسليمه.', all: 'تظهر الدورة هنا حين يبدأ المشارك تقييمه في رحلته.',
});
const by = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? few : many}`);
export function sayOf(tab, n, canWrite = true) {
  if (!n) return EMPTY_AR[tab];
  const mine = canWrite ? 'اعتمادك' : 'الاعتماد';
  return {
    approval: () => by(n, `قائمة واحدة تنتظر ${mine}`, `قائمتان تنتظران ${mine}`, `قوائم تنتظر ${mine}`, `قائمة تنتظر ${mine}`),
    closed: () => by(n, 'تقرير واحد ينتظر التسليم', 'تقريران ينتظران التسليم', 'تقارير تنتظر التسليم', 'تقريرًا ينتظر التسليم'),
    open: () => by(n, 'نافذة واحدة مفتوحة للمقيّمين', 'نافذتان مفتوحتان للمقيّمين', 'نوافذ مفتوحة للمقيّمين', 'نافذة مفتوحة للمقيّمين'),
    nominating: () => by(n, 'مشارك واحد يختار مقيّميه', 'مشاركان يختاران مقيّميهما', 'مشاركين يختارون مقيّميهم', 'مشاركًا يختارون مقيّميهم'),
    released: () => by(n, 'تقرير واحد سُلّم', 'تقريران سُلّما', 'تقارير سُلّمت', 'تقريرًا سُلّمت'),
    cancelled: () => by(n, 'دورة واحدة أُلغيت', 'دورتان أُلغيتا', 'دورات أُلغيت', 'دورة أُلغيت'),
    all: () => by(n, 'دورة تقييم واحدة', 'دورتا تقييم', 'دورات تقييم', 'دورة تقييم'),
  }[tab]();
}
