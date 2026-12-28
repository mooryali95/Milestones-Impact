// ════════════════════════════════════════════════════════════════
// المسارات الـ27: خريطتها وفهرسها وجملها (منطق خالص بلا واجهة)
// ════════════════════════════════════════════════════════════════
// الأعداد من track_stats في admin.catalog كما يعدّها الخادم (trackStats): pending لم تُعتمد مستوياته، وactive اعتُمدت،
// وcompleted أنهى البرنامج، وprovisional رحلته مفتوحة بمستوى مبدئي بلا اعتماد. من لم تظهر مستوياته الثلاثة ليس فيها.
import { countAr, LEVEL_AR, trackName } from '../../supabase/functions/leaders-api/labels.js';
import { LVLS, shortTitle, trackKey } from './methodology.js';
import { peopleAr } from './cohort-now.js';

/** مفاتيح المسارات كلها: المشروعات ثم الأثر ثم القيادة */
export const ALL_TRACKS = LVLS.flatMap((m) => LVLS.flatMap((i) => LVLS.map((l) => trackKey(m, i, l))));

export const TRACK_TABS = ['seen', 'journey', 'book', 'people'];
export const tabFromUrl = (qs) => { const t = new URLSearchParams(qs || '').get('tab'); return TRACK_TABS.includes(t) ? t : 'seen'; };

export const nameOf = (k, title) => shortTitle(title) || trackName(k).replaceAll(' · ', '، ');
export const unitPeople = (n) => (n === 1 || n === 0 ? 'مشارك' : n === 2 ? 'مشاركان' : peopleAr(n).replace(/^\d+ /, ''));
export const tracksAr = (n) => countAr(n, 'مسار واحد', 'مساران', 'مسارات', 'مسارًا');
const inTracksAr = (n) => (n === 2 ? 'مسارين' : tracksAr(n));

/** مجموع كل الأعداد، أو null إن لم تصل: لا صفر كاذب */
export function totalsOf(stats) {
  if (!stats || typeof stats !== 'object') return null;
  const rows = Object.values(stats);
  const sum = (f) => rows.reduce((a, x) => a + (Number(x?.[f]) || 0), 0);
  return { total: sum('total'), active: sum('active'), completed: sum('completed'), pending: sum('pending'), provisional: sum('provisional'), used: rows.filter((x) => x?.total > 0).length };
}

export function sayTracks(t, count) {
  if (!t) return 'لم تصل أعداد المشاركين';
  if (!t.total) return 'لا مشارك في المسارات بعد';
  return `${peopleAr(t.total)} في ${t.used === count ? `المسارات ال${count} كلها` : `${inTracksAr(t.used)} من ${count}`}`;
}

// من يطّلع لا يعتمد، فلا يُقال له «اعتمادك» (mine: له الكتابة)
export const waitAr = (n, mine = true) => { const of = mine ? 'اعتمادك' : 'الاعتماد'; return countAr(n, `مشارك واحد ينتظر ${of}`, `مشاركان ينتظران ${of}`, `ينتظرون ${of}`, `ينتظرون ${of}`); };
const waitOf = (mine) => (mine ? 'بانتظارك' : 'بانتظار الاعتماد');
export const tentativeAr = (n) => (n === 1 ? 'واحد بمستوى مبدئي' : n === 2 ? 'اثنان بمستوى مبدئي' : `${n} بمستوى مبدئي`);
/** من اكتمل اعتماد مستوياته: النشطون ومن أنهى البرنامج */
const doneOf = (x) => (x.active || 0) + (x.completed || 0);
export const doneAr = (n, all = false) => (all ? (n === 1 ? 'اكتمل اعتماده' : n === 2 ? 'اكتمل اعتمادهما' : 'اكتمل اعتمادهم')
  : n === 1 ? 'واحد اكتمل اعتماده' : n === 2 ? 'اثنان اكتمل اعتمادهما' : `${n} اكتمل اعتمادهم`);

/** بقية الجملة بعد المنتظرين: من اكتمل اعتمادهم، ومن مستواه مبدئي */
export const restAr = (t) => (!t?.total ? '' : [doneOf(t) > 0 && doneAr(doneOf(t), doneOf(t) === t.total), t.provisional > 0 && tentativeAr(t.provisional)].filter(Boolean).join('، و'));

/** ما يقال بجوار اسم المسار في الفهرس، وwait حين ينتظر أحد فيه */
export function noteOf(x, mine = true) {
  if (!x?.total) return null;
  const text = [x.pending > 0 && (x.total === 1 ? waitOf(mine) : `${x.pending} ${waitOf(mine)}`), x.provisional > 0 && (x.total === x.provisional ? 'بمستوى مبدئي' : `${x.provisional} بمستوى مبدئي`)].filter(Boolean).join('، ');
  // تفصيل لم يصل لا يُقال إنه اكتمل
  if (!text && doneOf(x) !== x.total) return null;
  return { text: text || doneAr(x.total, true), wait: x.pending > 0 };
}
/** تفصيل المسار كاملًا للتلميح: اسمه ورمزه وأعداده */
export function tipOf(k, name, x, mine = true) {
  const parts = x?.total ? [peopleAr(x.total), x.pending > 0 && `${waitOf(mine)} ${x.pending}`, x.active > 0 && `معتمدون ${x.active}`, x.completed > 0 && `أنهوا البرنامج ${x.completed}`, x.provisional > 0 && `بمستوى مبدئي ${x.provisional}`].filter(Boolean) : [];
  return `${name} (${k})${parts.length ? `: ${parts.join('، ')}` : ''}`;
}

// مساحة الدائرة بعدد المشاركين. مرجعها الأكبر ولا يقل عن 9، فلا يصير مشارك واحد أكبر دائرة في الشاشة، وأقلها يسع رقمها
const D_MAX = 76, REF = 9;
const FIT = [26, 38, 50, 62];
const FIT_S = [22, 26, 32, 38];
/** مقاس دائرة المسار على العريض وعلى الهاتف */
export function dotOf(n, max) {
  const d = D_MAX * Math.sqrt(n / Math.max(REF, max || 0));
  const i = Math.min(String(n).length, 4) - 1;
  return { d: Math.round(Math.min(D_MAX, Math.max(FIT[i], d))), s: Math.round(Math.min(38, Math.max(FIT_S[i], d * .44))) };
}

/** الفهرس: عمود لكل مستوى في المشروعات، فيه ثلاث مجموعات بمستوى الأثر، وكل مجموعة ثلاثة مسارات */
export function indexOf(tracks, stats) {
  const by = Object.fromEntries((tracks || []).map((t) => [t.key, t]));
  return LVLS.map((m) => {
    const groups = LVLS.map((i) => ({ impact: i, rows: LVLS.map((l) => { const k = trackKey(m, i, l); return { k, name: nameOf(k, by[k]?.title_ar), x: stats?.[k] || null }; }) }));
    const rows = groups.flatMap((g) => g.rows);
    return { level: m, groups, total: stats ? rows.reduce((a, r) => a + (r.x?.total || 0), 0) : null, empty: rows.filter((r) => !r.x?.total).length };
  });
}

/** الخريطة نصًا لمن لا يراها: مجموع كل مستوى، ثم أكثر المسارات مشاركين */
export function mapText(cols, most = 5) {
  const top = cols.flatMap((c) => c.groups.flatMap((g) => g.rows)).filter((r) => r.x?.total > 0).sort((a, b) => b.x.total - a.x.total).slice(0, most);
  if (!top.length) return 'خريطة المسارات: لا مشارك فيها بعد.';
  return `خريطة المسارات بمستوى إدارة المشروعات: ${cols.map((c) => `${LEVEL_AR[c.level]} ${c.total}`).join('، ')}. الأكثر مشاركين: ${top.map((r) => `${r.name} ${r.x.total}`).join('، ')}. كل مسار في الفهرس بعدها.`;
}

/** سطر من توجيه الرحلة: ما قبل النقطتين اسمه إن كان قصيرًا، وإلا نص كله */
export function guideRow(line) {
  const m = /^([^:：]{2,28}):\s+(\S.*)$/.exec(line);
  return m ? { name: m[1].trim(), text: m[2] } : { name: null, text: line };
}

/** نص الباب بلا عنوانه الأول حين يكرر اسم الباب المعروض فوقه */
export function bodyOf(c) {
  const m = /^\s*#{2,4}\s+([^\n]*)\n?/.exec(c.md || '');
  return m && m[1].trim() === String(c.title || '').trim() ? c.md.slice(m[0].length) : c.md;
}

export const hoursAr = (n) => countAr(n, 'ساعة', 'ساعتين', 'ساعات', 'ساعة');
/** أقل ساعات المسارات وأكثرها، وسقف الرسم بعشراته */
export function hoursSpan(rows) {
  const lo = Math.min(...rows.map((r) => r.hours[0])), hi = Math.max(...rows.map((r) => r.hours[1]));
  return { lo, hi, top: Math.max(10, Math.ceil(hi / 10) * 10) };
}
/** المسارات بوثيقتها، بترتيب أحجامها */
export function byDocument(rows) {
  const g = new Map();
  for (const r of rows) { if (!g.has(r.form.key)) g.set(r.form.key, { ...r.form, rows: [] }); g.get(r.form.key).rows.push(r); }
  return [...g.values()].sort((a, b) => a.pages[0] - b.pages[0]);
}
export const pagesAr = ([a, b]) => `من ${a} إلى ${countAr(b, 'صفحة', 'صفحتين', 'صفحات', 'صفحة')}`;
