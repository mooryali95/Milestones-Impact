// قائمة «إثبات المستوى» بلا واجهة: التبويبات، والترتيب بالانتظار، وما يقوله المشهد والصف. الشاشة في screens/LevelProofs.jsx
import { PROOF_AR, proofStep } from '../../shared/ui/proof-reading.js';
import { countAr, DIM_AR } from '../../supabase/functions/leaders-api/labels.js';
import { daysAr, daysSince } from './dates.js';

/** تبويبات القائمة: مفتاح كل منها هو ما ينتظره الإطار (work من الخادم) */
export const PROOF_TABS = Object.freeze([['read', 'ينتظر قراءة'], ['talk', 'ينتظر حديثًا'], ['objection', 'اعتراضات'], ['waiting_offer', 'ينتظر رده على العرض'], ['waiting_answer', 'لم يجب بعد']]);
export const TAB_KEYS = PROOF_TABS.map(([k]) => k);
export const EMPTY_AR = Object.freeze({ read: 'لا إجابة تنتظر قراءة', talk: 'لا أحد ينتظر حديثًا', objection: 'لا اعتراض ينتظر حسمًا', waiting_offer: 'لا عرض ينتظر ردًا', waiting_answer: 'أجاب الجميع' });
export const inTab = (items, tab) => (items || []).filter((x) => (x.dims || []).some((d) => d.work === tab));

// ما ينتظر الإدارة، وما عداه ينتظر المشارك نفسه: لا أيام له ولا فعل ذهبي
const OURS = new Set(['read', 'talk', 'objection']);
export const ours = (tab) => OURS.has(tab);

/** أيام الانتظار من الوقت الذي أعاده الخادم، وnull لمن لا وقت له */
export const waitDays = (x, now) => (x?.waiting_since ? daysSince(x.waiting_since, now) : null);
/** الأقدم أولًا، ومن لا وقت له آخرًا */
export const byWait = (rows) => [...rows].sort((a, b) => String(a.waiting_since || '9').localeCompare(String(b.waiting_since || '9')));

/** الأيام رقمًا كبيرًا ووحدته، أو كلمة لليوم ولليوم الواحد ولليومين */
export function waitParts(days) {
  if (days == null) return null;
  if (days < 3) return { word: ['اليوم', 'يوم', 'يومان'][days] };
  return { n: days, unit: days <= 10 ? 'أيام' : 'يومًا' };
}

const by = (n, one, two, many) => (n === 1 ? one : n === 2 ? two : many);
const people = (n) => countAr(n, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا');
/** جملة المشهد للتبويب المفتوح، وجملة الفراغ نفسها حين لا ينتظر أحد */
export function sayOf(tab, n, canWrite = true) {
  if (!n) return EMPTY_AR[tab];
  const said = {
    read: `${by(n, 'تنتظر إجابته', 'تنتظر إجاباتهما', 'تنتظر إجاباتهم')} ${canWrite ? 'قراءتك' : 'القراءة'}`,
    talk: by(n, 'ينتظر حديثًا', 'ينتظران حديثًا', 'ينتظرون حديثًا'),
    objection: by(n, 'اعترض على مستواه', 'اعترضا على مستواهما', 'اعترضوا على مستواهم'),
    waiting_offer: by(n, 'لم يرد على المستوى المعروض', 'لم يردا على المستوى المعروض', 'لم يردوا على المستوى المعروض'),
    waiting_answer: by(n, 'لم يجب بعد', 'لم يجيبا بعد', 'لم يجيبوا بعد'),
  };
  return `${people(n)} ${said[tab]}`;
}
/** سطر المشهد: حال رحلاتهم بحسب خيار البداية، ومنذ متى ينتظر أقدمهم. ما لم يصل لا يُقال */
export function subOf(tab, rows, mode, { canWrite = true, now } = {}) {
  const n = rows.length, reading = canWrite ? 'قراءتك' : 'القراءة';
  if (!n) return '';
  const going = mode === 'provisional' ? by(n, 'رحلته مستمرة', 'رحلتاهما مستمرتان', 'رحلاتهم مستمرة')
    : mode === 'approval' && tab === 'read' ? `${by(n, 'تنتظر رحلته', 'تنتظر رحلتاهما', 'تنتظر رحلاتهم')} ${reading}` : '';
  const days = ours(tab) ? Math.max(-1, ...rows.map((x) => waitDays(x, now) ?? -1)) : -1;
  const since = days < 0 ? '' : days === 0 ? by(n, 'وصل اليوم', 'وصلا اليوم', 'وصلوا اليوم') : `${by(n, '', 'أقدمهما ', 'أقدمهم ')}ينتظر منذ ${daysAr(days)}`;
  return [going, since].filter(Boolean).join('، و');
}

// حال الأطر الأخرى للمشارك نفسه، سطرًا ثانيًا تحت ما ينتظر في هذا التبويب
const OTHER_AR = { read: 'تنتظر قراءة', talk: 'ينتظر حديثًا', objection: 'عليه اعتراض', waiting_offer: 'ينتظر رده على العرض', waiting_answer: 'لم تصل إجابته بعد' };
const names = (dims) => dims.map((d) => DIM_AR[d.dimension]).filter(Boolean).join('، ');
export function dimsOf(x, tab) {
  const dims = x.dims || [], here = dims.filter((d) => d.work === tab);
  return {
    main: here.length === 3 ? 'الأطر الثلاثة' : names(here),
    rest: TAB_KEYS.filter((k) => k !== tab).map((k) => [k, dims.filter((d) => d.work === k)]).filter(([, l]) => l.length).map(([k, l]) => `${names(l)}: ${OTHER_AR[k]}`),
  };
}

// ── شاشة القراءة: إطار واحد ظاهر، وحال كل إطار بجوار اسمه ──
/** حال الإطار في تبويبه. ما ينتظر قراءة لا يحتاج كلمة */
export const STEP_AR = Object.freeze({ open: PROOF_AR.waiting, saved: 'قُرئت', talk: 'حديث', offer: 'ينتظر رده', objection: 'اعتراض', done: 'ثبت' });
/** أول إطار ينتظر فعلًا: قراءة ثم حديث أو اعتراض. except: ما هو مفتوح الآن */
export function nextDim(dims, except = null) {
  const left = (dims || []).filter((d) => d.dimension !== except);
  return left.find((d) => proofStep(d) === 'read') || left.find((d) => ['talk', 'objection'].includes(proofStep(d))) || null;
}
/** الإطار الذي تُفتح عليه القراءة: ما فُتح السطر لأجله في قائمته، وإلا أول ما ينتظر فعلًا، وإلا الأول */
const STEP_OF = { waiting_offer: 'offer', waiting_answer: 'open' };
export const firstDim = (dims, want) => (dims || []).find((d) => want && proofStep(d) === (STEP_OF[want] || want)) || nextDim(dims) || dims?.[0] || null;
