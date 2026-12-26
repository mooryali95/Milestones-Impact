// ════════════════════════════════════════════════════════════════
// «وثيقة مبادرتي»: الجملة التي تقول الحال، والخطوة التالية (تصور «شكل يناسب كل صفحة»، المرحلة 2)
// ════════════════════════════════════════════════════════════════
// دوال صافية يقرؤها رأس الصفحة وزرها (screens/Capstone.jsx). الحالة من الخادم (capstoneStage وcan_submit)، ولا قاعدة ثانية هنا.
import { chapterInfo } from '../../supabase/content/initiative-guide/v1/anatomy.js';
import { chapterState } from '../../supabase/functions/leaders-api/chapter-state.js';
import { cardStartLineAr, dateAr, returnedBy } from '../../supabase/functions/leaders-api/capstone.js';
import { countAr, doerKind } from '../../supabase/functions/leaders-api/labels.js';

const chaptersAr = (n) => countAr(n, 'فصل واحد', 'فصلان', 'فصول', 'فصلًا');
export const minutesAr = (n) => (Number(n) > 0 ? `نحو ${countAr(Math.round(Number(n)), 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')}.` : '');
const day = (at) => (at ? dateAr(String(at).slice(0, 10)) : '');

/** الفصول المطلوب تعديلها، ومع كل منها أعُدّل بعد الإعادة أم لا. بلا وقت للإعادة لا يُدَّعى التعديل
 * @param {any} r change_request من الخادم @param {any[]} sections @param {string|null|undefined} since وقت قرار الإعادة */
export function requestedChapters(r, sections, since) {
  const from = Date.parse(since || '');
  return (r?.chapters || []).map((x) => {
    const s = (sections || []).find((y) => y.key === x.key) || null;
    return { ...x, id: s?.id || null, edited: !!s && Date.parse(s.updated_at || '') > from };
  });
}

/** الفعل الواحد في الصفحة: extend (انقضى الموعد) · open (فصل) · submit (التقديم، متاحًا كان أو ممنوعًا بسببه) · null
 * @param {{ editable: boolean, overdue?: boolean, canSubmit?: boolean, next?: any, requested?: any[], returned?: boolean }} o */
export function docAct({ editable, overdue = false, canSubmit = false, next = null, requested = [], returned = false }) {
  if (!editable) return null;
  if (overdue) return { kind: 'extend' };
  const left = requested.find((x) => x.id && !x.edited);
  if (left) return { kind: 'open', id: left.id, title: left.title, verb: 'افتح' };
  if (returned && next && chapterState(next) === 'note') return { kind: 'open', id: next.id, title: next.title };
  if (canSubmit || !next) return { kind: 'submit' };
  return { kind: 'open', id: next.id, title: next.title };
}

/** عنوان الصفحة وسطرها بحسب الحال @returns {{ title: string, line: string }} */
export function docHead({ c, act, next, canSubmit, card = null, sections = [] }) {
  const stage = c.stage?.key || { accepted: 'rated' }[c.status] || c.status;
  if (stage === 'approved') return { title: 'اعتُمدت وثيقتك', line: c.approved_at ? `في ${day(c.approved_at)}.` : '' };
  if (stage === 'rated') return { title: 'قُيّمت وثيقتك', line: '' };
  if (stage === 'submitted') return { title: 'وثيقتك عند مستشارك', line: `${c.submitted_at && !c.stage?.expect ? `قدّمتها في ${day(c.submitted_at)}. ` : ''}لا يلزمك شيء الآن.` };
  if (stage === 'resubmitting') return { title: 'فتحت وثيقتك لتحسينها', line: '' };
  if (stage === 'returned') {
    if (returnedBy(c) === 'sponsor') return { title: 'كتب لك راعي مبادرتك', line: '' };
    if (!c.review) return { title: 'أُعيدت وثيقتك لتحسينها', line: '' };
    return { title: `كتب لك ${doerKind(c.review.by) === 'admin' ? 'فريق البرنامج' : 'مستشارك'}`, line: day(c.review.reviewed_at) };
  }
  if (canSubmit) {
    const written = sections.filter((s) => !s.deferred && chapterState(s) !== 'empty').length;
    return { title: 'وثيقتك جاهزة', line: `هذا ما سيصل إلى مستشارك: ${chaptersAr(written)}${c.summary ? ' والملخص التنفيذي' : ''}.` };
  }
  if (act?.kind === 'open' && next) {
    if (chapterState(next) === 'note') return { title: `ملاحظة على فصل: ${next.title}`, line: '' };
    const why = card?.state === 'none' && next.key === 'initiative-charter' ? cardStartLineAr(card.gate, card.sla) : chapterInfo(next.key)?.why || '';
    return { title: `الفصل التالي: ${next.title}`, line: [why, minutesAr(next.minutes), 'يُحفظ ما تكتبه أولًا بأول.'].filter(Boolean).join(' ') };
  }
  return { title: 'بقي القليل قبل التقديم', line: '' };
}

/** سطر المهلة فوق الزر: لا يُطوى ولا يُختصر. العاقبة يقولها الخادم بيومها (resubmit_until)، فلا تُنسب إلى يوم غيره */
export function deadlineAr({ deadline = null, zeroAfter = null }) {
  const d = deadline || zeroAfter;
  if (!d) return '';
  const zero = zeroAfter ? (zeroAfter === d ? '، وإلا حُسبت درجتها صفرًا' : `. وإن لم تُقدَّم حتى نهاية ${dateAr(zeroAfter)} حُسبت درجتها صفرًا`) : '';
  return `أعد تقديم وثيقتك قبل نهاية ${dateAr(d)}${zero}.`;
}
