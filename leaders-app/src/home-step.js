// ════════════════════════════════════════════════════════════════
// رأس «رحلتي» (تصور «شكل يناسب كل صفحة»، المرحلة 2): أين أنا، وما خطوتي، وسطر واحد تحتها. دوال صرفة
// ════════════════════════════════════════════════════════════════
// كل قيمة من مصدرها القائم: العد من countedStages (journey-copy.js)، والخطوة من nextAction، والنتيجة من finalView.
import { progressAr } from '../../supabase/functions/leaders-api/doc-summary.js';
import { countedStages, stagesOfAr } from './journey-copy.js';
import { holdTitleAr } from './attendance-hold.js';

const joinAr = (list) => list.map((t, i) => (i ? (i === list.length - 1 ? ` و${t}` : `، ${t}`) : t)).join('');

/** «المرحلة 2 من 4: التأهيل»، وما يسير معًا بأسمائه، والمسار المستمر حين لا يبقى غيره
 * @param {any[]} journey @param {{ now: any[], tracksNow: any[], current: any }} here من heroNow */
export function homePlaceAr(journey, { now, tracksNow, current }) {
  if (now.length > 1) return `${now.length === 2 ? 'مرحلتاك الحاليتان تسيران معًا' : 'مراحلك الحالية تسير معًا'}: ${joinAr(now.map((s) => s.title_ar))}`;
  if (tracksNow.length) {
    const due = (journey || []).find((x) => x.key === current.track?.due_before);
    return `بقي لك المسار المستمر: «${current.title_ar}»${due ? `، وبنوده مطلوبة قبل «${due.title_ar}»` : ''}`;
  }
  if (!current) return '';
  const counted = countedStages(journey || []);
  const at = counted.findIndex((s) => s.key === current.key);
  return at < 0 ? `المرحلة الحالية: ${current.title_ar}` : `المرحلة ${at + 1} من ${counted.length}: ${current.title_ar}`;
}

const stepAr = ({ act, next, proof }) => (act?.kind === 'item' ? next.item.title_ar : act?.kind === 'proof' ? proof.title : act?.kind === 'read' ? 'تابع قراءة كتابك' : '');

/** العنوان: قرار التقييم إن صدر، وإلا الخطوة، وإلا أن رحلته مفتوحة */
export function homeTitleAr({ firstName, fin, opened, act, next, proof, hold = null }) {
  if (fin?.title) return fin.title;
  if (!opened) return `شكرًا ${firstName}، نتيجتك قيد المراجعة`;
  const step = stepAr({ act, next, proof });
  if (!step && hold) return holdTitleAr(hold, firstName);
  if (!step) return `${firstName}، رحلتك مفتوحة`;
  return `${firstName}، ${act.kind === 'item' && next.item.status === 'returned' ? 'مطلوب تعديله' : 'خطوتك الآن'}: ${step}`;
}

/** السطر تحت العنوان: ما لا يقوله العنوان ولا سطر الموضع. فارغ حين لا جديد فيه */
export function homeLineAr({ fin, opened, act, next, proof, reading, hold = null, holdSay = '', parallel = false, ended = '' }) {
  const step = stepAr({ act, next, proof });
  // العنوان للقرار أو للانتظار، فالخطوة تُقال هنا
  if (step && (fin?.title || !opened)) return `${[fin?.title ? fin.line : '', `خطوتك الآن: ${step}.`].filter(Boolean).join(' ')}`;
  if (act?.kind === 'item') {
    if (next.item.status === 'returned' && next.item.note) return `ملاحظة مستشارك: ${next.item.note}`;
    if (next.stage.lane === 'track') return `من مسارك المستمر: ${next.stage.title_ar}`;
    return parallel ? `من مرحلة «${next.stage.title_ar}»` : '';
  }
  if (act?.kind === 'proof') return proof.text;
  if (act?.kind === 'read') return reading?.title || '';
  if (hold && !fin?.title) return holdSay;
  return fin?.line || ended;
}

/** قيمة سطر «مبادرتك»: «أنجزت 3 من 8 فصول أساسية» ما دامت تُكتب، وبعدها درجتها أو حالها @param {any} doc من me.doc_summary */
export function homeDocAr(doc) {
  if (!doc) return '';
  if (doc.score) return doc.score;
  return progressAr(doc.chapters?.total ? { done: doc.chapters.done, total: doc.chapters.total } : null) || String(doc.line || '').replace(/^وثيقة مبادرتك: /, '');
}

/** قيمة سطر المراحل: «أنجزت 2 من 3 مراحل» */
export const homeStagesAr = ({ done, total }) => (total ? `أنجزت ${done} من ${stagesOfAr(total)}` : '');
