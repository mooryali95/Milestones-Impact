// ════════════════════════════════════════════════════════════════
// بنك «كاتون»: ما يُقال عن الموضوعات والجمل والنقاط، من رد admin.katon وحده
// ════════════════════════════════════════════════════════════════
import { DIM } from './leaders.js';
import { countAr } from '../../supabase/functions/leaders-api/labels.js';

export const CONF_AR = { 1: 'أرجّح', 2: 'واثق', 3: 'متيقن' };
export const sign = (n) => (n > 0 ? `+${n}` : `${n}`);
export const topicsAr = (n) => countAr(n, 'موضوع واحد', 'موضوعان', 'موضوعات', 'موضوعًا');
export const answersAr = (n) => countAr(n, 'إجابة واحدة', 'إجابتان', 'إجابات', 'إجابة');
// العدد ومعدوده لا يفترقان بين سطرين
const nb = (t) => t.replace(/ /g, '\u00a0');
export const sentencesOf = (t) => (Array.isArray(t.sentences) ? t.sentences : []);
export const answersOf = (t) => sentencesOf(t).reduce((a, s) => a + (Number(s.answers) || 0), 0);
const falses = (t) => sentencesOf(t).filter((s) => s.key === 'false').length;

/** التبويبات الثلاثة. حال غير معروفة تُعد مسودة، فلا يضيع موضوع */
export const GROUPS = [
  ['draft', 'مسودات', (t) => t.status !== 'published' && t.status !== 'archived'],
  ['live', 'منشورة', (t) => t.status === 'published'],
  ['off', 'مؤرشفة', (t) => t.status === 'archived'],
];
export const tabOf = (t) => GROUPS.find(([, , test]) => test(t))[0];
export const firstTab = (topics) => (GROUPS.find(([, , test]) => topics.some(test)) || GROUPS[0])[0];

/** ما يمنع النشر: نقص في عدد الجمل (short)، أو صياغة تحتاج تعديلًا (wording). والحكم للخادم (topicIssues)، وهذا اسمه */
export function gap(t) {
  if (!t.issues?.length) return null;
  return sentencesOf(t).length < 2 || falses(t) < 2 ? 'short' : 'wording';
}

const LACK = { short: ['ناقص الجمل', 'ناقصا الجمل', 'ناقصة الجمل'], other: ['يحتاج إكمالًا', 'يحتاجان إكمالًا', 'تحتاج إكمالًا'] };
function lacking(blocked, all) {
  const n = blocked.length;
  if (!n) return '';
  const [one, two, many] = blocked.every((t) => gap(t) === 'short') ? LACK.short : LACK.other;
  if (n === all) return all === 1 ? `، وهو ${one}` : all === 2 ? `، وكلاهما ${one}` : `، وكلها ${many}`;
  return n === 1 ? `، وواحد ${all === 2 ? 'منهما' : 'منها'} ${one}` : n === 2 ? `، واثنان منها ${two}` : `، و${n} منها ${many}`;
}
/** جملة الصدر: ما ينتظر النشر وما ينقصه، وإلا فما في البنك */
export function katonSay(topics) {
  const [draft, live, off] = GROUPS.map(([, , test]) => topics.filter(test));
  const n = draft.length;
  if (!topics.length) return 'لا موضوعات في البنك بعد';
  if (n) return `${topicsAr(n)} ${n === 1 ? 'ينتظر' : n === 2 ? 'ينتظران' : 'تنتظر'} النشر${lacking(draft.filter(gap), n)}`;
  if (live.length) return `${topicsAr(live.length)} ${live.length === 1 ? 'منشور' : live.length === 2 ? 'منشوران' : 'منشورة'}، ولا مسودة تنتظر`;
  return `لا موضوع منشورًا الآن، والمؤرشف ${topicsAr(off.length)}`;
}

export function topicLine(t) {
  const wrong = falses(t), answers = answersOf(t);
  return [DIM[t.dimension], sentencesOf(t).length > 0 && (wrong ? countAr(wrong, 'جملة واحدة خاطئة', 'جملتان خاطئتان', 'جمل خاطئة', 'جملة خاطئة') : 'بلا جملة خاطئة'),
    answers > 0 && nb(answersAr(answers)), t.source?.replace(/-(?=\d)/g, '-\u2060')].filter(Boolean).join('، ');
}

/** كيف حُكم على الجملة: الأحكام بدرجات الثقة، ثم المواقف. ما لم يُختر لا يُذكر */
export function verdictsLine(d) {
  if (!d) return '';
  const parts = [['true', 'صحيحة'], ['false', 'خاطئة']].map(([v, ar]) => {
    const by = [1, 2, 3].map((c) => d[`${v}${c}`] || 0), n = by[0] + by[1] + by[2];
    return n && `${nb(`${ar} ${n}`)} (${by.map((x, i) => x && nb(`${CONF_AR[i + 1]} ${x}`)).filter(Boolean).join('، ')})`;
  });
  const said = parts.filter(Boolean).join('، ');
  return [said && `حكموا بأنها ${said}`, d.none && nb(`بلا حكم ${d.none}`)].filter(Boolean).join('، ');
}
export const stancesLine = (d, stances) => (Array.isArray(stances) && d ? stances.filter((s) => d[s.key]).map((s) => nb(`${s.ar} ${d[s.key]}`)).join('، ') : '');

/** متى تربح كل درجة ثقة: من نقطتي التقاطع في جدول النقاط. جدول بلا تقاطع لا يُقال عنه شيء */
export function thresholdsSay(check) {
  const a = check?.thresholds?.c1_c2, b = check?.thresholds?.c2_c3;
  if (!check?.ok || a == null || b == null) return '';
  return `يكسب «واثق» أكثر من «أرجّح» حين يكون توقع الصواب فوق ${Math.round(a * 100)}٪، ويكسب «متيقن» أكثر منهما فوق ${Math.round(b * 100)}٪.`;
}
