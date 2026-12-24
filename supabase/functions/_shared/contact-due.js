// مهلة الرد على طلب التواصل: المصدر الواحد لما «ينتظر الرد» و«تأخر» في اللوحة والملخص اليومي والتذكير.
// المهلة هي الوعد نفسه الذي يقرؤه المرسل (hours.js: خلال 4 ساعات عمل)، فلا يُعد عندنا في وقته ما تأخر عنده.
import { SERVICE_HOURS, workingHoursAfter, workingHoursSince } from './hours.js';

// لم يُرد عليه: جديد، أو فُتح ولم يُعلَّم «تم الرد»
export const AWAITING = ['new', 'read'];
export const LATE_HOURS = SERVICE_HOURS.replyHours;
// التذكير قبل المهلة بنحو ساعة: المهمة تمر كل ساعة، فالحد ساعة ونصف ليبقى بعد وصوله من 30 دقيقة إلى 90 لا دقيقة واحدة
export const REMIND_HOURS = LATE_HOURS - 1.5;

export const awaitsReply = (r) => AWAITING.includes(r?.status || 'new');
/** ساعات العمل التي انتظرها الطلب، وnull لما رُد عليه أو أُرشف */
export const waitedHours = (r, now = Date.now()) => (awaitsReply(r) ? workingHoursSince(r.created_at, now) : null);
export const replyLate = (r, now = Date.now()) => (waitedHours(r, now) ?? -1) >= LATE_HOURS;
/** آخر لحظة يصدق فيها الوعد للطلب، وnull لما رُد عليه أو أُرشف */
export const replyBy = (r) => (awaitsReply(r) ? workingHoursAfter(r.created_at, LATE_HOURS) : null);
export const replyDue = (r, now = Date.now()) => (waitedHours(r, now) ?? -1) >= REMIND_HOURS;

/** «طلب تواصل ينتظر الرد»، «3 طلبات تواصل تنتظر الرد» */
export const awaitingAr = (n) => (n === 1 ? 'طلب تواصل ينتظر الرد' : n === 2 ? 'طلبا تواصل ينتظران الرد' : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? 'طلبات تواصل تنتظر الرد' : 'طلب تواصل ينتظر الرد'}`);
/** نص التذكير الواحد: كم طلبًا، وكم منها تجاوز المهلة */
export function dueLineAr(n, late) {
  const soon = n - late;
  if (!late) return `${awaitingAr(n)}، وبقي على ${n === 1 ? 'مهلته' : 'المهلة'} نحو ساعة`;
  if (!soon) return n === 1 ? 'طلب تواصل تأخر الرد عليه' : `${awaitingAr(n)}، ${n === 2 ? 'وتجاوزا' : 'وتجاوزت'} المهلة`;
  return `${awaitingAr(n)}، ${late === 1 ? 'تأخر واحد منها' : `تأخر منها ${late}`}، والباقي يقترب من مهلته`;
}
