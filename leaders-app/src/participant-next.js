// رحلة المشارك (المرحلة 1 من تصور سهولة الاستخدام، 2026-12-01): دوال صرفة تقرؤها شاشة الرحلة والقياس،
// فيبقى رقم التقدم وسطر العودة والخطوة التالية من مصدر واحد هو المراحل نفسها (stageTally)
import { countAr } from '../../supabase/functions/leaders-api/labels.js';
import { stageTally, stagesOfAr } from './journey-copy.js';
import { countedItems } from '../../supabase/functions/leaders-api/optional.js';

/** نسبة المراحل المنجزة وحدها: بديل نصي عند غياب رقم الخادم (انقطاع الاتصال) لا مصدر للحلقة */
export function stagePercent(journey) {
  const { done, total } = stageTally(journey || []);
  return total ? Math.round((done / total) * 100) : 0;
}

/** رقم الحلقة: me.progress (journeyProgress على الخادم) مصدرًا واحدًا مع المنسق والتنبيه والملخص، وstagePercent بديل فقط */
export function ringPercent(me) {
  const v = Number(me?.progress);
  return me?.progress != null && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : stagePercent(me?.journey);
}

/** سطر العودة: ما أُنجز وما بقي */
export function returnStateAr(journey) {
  const { done, total } = stageTally(journey || []);
  if (!total) return '';
  if (done >= total) return 'أنجزت المراحل كلها.';
  const left = total - done;
  const leftAr = countAr(left, 'وبقيت مرحلة واحدة', 'وبقيت مرحلتان', 'مراحل', 'مرحلة');
  const tail = left > 2 ? `وبقيت ${leftAr}` : leftAr;
  return `أنجزت ${done} من ${stagesOfAr(total)}، ${tail}.`;
}

/** عداد القياس: «سؤال x من N» والوقت الباقي تقديرًا من متوسط القياس (لا حد زمني) */
export function quizPosition(idx, total, estMinutes) {
  const pos = `سؤال ${Math.min(idx + 1, total)} من ${total}`;
  if (!estMinutes || !total) return { pos, left: '' };
  const m = Math.max(1, Math.round((estMinutes * (total - idx)) / total));
  return { pos, left: m === 1 ? 'بقيت دقيقة تقريبًا' : `بقي نحو ${countAr(m, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')}` };
}

/** الخطوة التالية في الشريط: زر أساسي واحد. معطل بسبب ظاهر قبل أن تُفتح رحلته (approved: فُتحت بمستوى معتمد أو مبدئي)، ولا شريط حين لا خطوة.
 * proof بطاقة إثبات المستوى (proofCard)، وproofFirst حين تسبق خطوته التالية (proofLeads) */
export function nextAction({ next = null, reading = null, approved = false, proof = null, proofFirst = false } = {}) {
  const prove = approved && proof ? { kind: 'proof', label: proof.button } : null;
  if (prove && proofFirst) return prove;
  if (next) {
    const t = next.item.title_ar;
    return { kind: 'item', label: next.item.status === 'returned' ? `عدّل «${t}»` : `ابدأ «${t}»` };
  }
  if (reading) return { kind: 'read', label: 'أكمل الفصل التالي' };
  if (prove) return prove;
  if (!approved) return { kind: 'wait', label: 'بانتظار اعتماد مسارك', disabled: true, reason: 'يراجع المستشار نتيجتك ويعتمد مسارك، ثم يُفتح برنامجك وكتابك ويصلك بريد بذلك.' };
  return null;
}

/** سطر «ملخصك» تحت رقم الإنجاز: المراحل ثم مهام المرحلة الحالية، من المراحل نفسها (stageTally وcountedItems) */
export function summaryLineAr(journey, current) {
  const { done, total } = stageTally(journey || []);
  if (!total) return '';
  const head = `أنجزت ${done} من ${stagesOfAr(total)}`;
  const items = current ? countedItems(current.items) : [];
  if (!items.length || done >= total) return head;
  const d = items.filter((i) => i.status === 'done').length;
  return `${head} · في المرحلة الحالية ${d} من ${countAr(items.length, 'مهمة واحدة', 'مهمتين', 'مهام', 'مهمة')}`;
}
