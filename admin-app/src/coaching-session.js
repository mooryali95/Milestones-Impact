// الجلسة الفردية من لوحة الإدارة: ما يُقال بعد حفظها أو إلغائها عن البريد، كما أعاده الخادم لكل طرف (session-mails.ts)
// لا يُقال «أُبلغ» إلا لمن خرج بريده فعلًا، ومن لم يصله يُقال ولماذا
import { inProgram } from '../../supabase/functions/leaders-api/logic.js';

const PARTICIPANT = {
  sent: 'أُرسل البريد إلى المشارك', queued: 'بريد المشارك ينتظر في صندوق «لم يُرسل»', failed: 'تعذّر بريد المشارك، فأبلغه بنفسك',
  muted: 'أوقف المشارك هذا البريد، فوصله إشعار في المنصة وحده، فأبلغه بنفسك',
  bounced: 'بريد المشارك لا يستقبل، فوصله إشعار في المنصة وحده، فأبلغه بنفسك',
  none: 'لا بريد مسجل للمشارك، فأبلغه بنفسك', test: 'لا بريد لأنه حساب اختبار', outside: 'لا بريد لأن المشارك خارج البرنامج',
};
const EXPERT = { sent: 'وأُبلغ الموجّه', queued: 'وبريد الموجّه ينتظر في صندوق «لم يُرسل»', failed: 'وتعذّر بريد الموجّه، فأبلغه بنفسك', muted: 'وأوقف الموجّه هذا البريد، فوصله إشعار في المنصة وحده', bounced: 'وبريد الموجّه لا يستقبل، فأبلغه بنفسك', none: 'ولا موجّه مسمى لها يُبلَّغ' };
/** سطر البريد لطرفي الجلسة @param {{ participant: string, expert: string } | null | undefined} mail */
export function sessionMailAr(mail) {
  if (!mail) return '';
  const p = PARTICIPANT[mail.participant] || '';
  // حساب اختبار أو خارج البرنامج: لا بريد لأحد، والسبب قيل مرة. وخبير بحساب اختبار لا يُراسَل
  const e = ['test', 'outside'].includes(mail.participant) ? '' : EXPERT[mail.expert] || (mail.expert === 'test' ? 'ولا بريد للموجّه لأن حسابه حساب اختبار' : '');
  return [p, e].filter(Boolean).join('، ');
}
const line = (head, mail) => { const m = sessionMailAr(mail); return m ? `${head} ${m}.` : head; };
/** بعد «+ جلسة يدوية» */
export function manualSavedAr(r) {
  if (!r?.success) return '';
  if (r.past) return 'حُفظت الجلسة. موعدها مضى، فلا بريد. أكّد حضورها من «بانتظار تأكيدك».';
  return line(r.mail ? 'حُفظت الجلسة.' : 'تم الحفظ', r.mail);
}
/** بعد إلغاء جلسة أو إعادتها محجوزة. external: حجز من منصة المواعيد، فإلغاؤه هنا لا يلغيه هناك */
export function markedAr(r, status) {
  if (!r?.success) return '';
  if (status === 'cancelled') return r.external ? 'أُلغيت الجلسة هنا، ولم يُرسل بريد. ألغِ حجزها من منصة المواعيد أيضًا ليُبلَّغ الطرفان.' : r.mail ? line('أُلغيت الجلسة.', r.mail) : 'أُلغيت الجلسة. بدأ موعدها أو مضى، فلا بريد.';
  return r.mail ? line('أُعيدت الجلسة محجوزة.', r.mail) : '';
}
/** سؤال الإلغاء من قائمة القادمة. الجلسة الجارية فيها ولا بريد لها: الخادم يراسل قبل موعدها وحده (upcomingSession) */
export const cancelAskAr = (s, now = Date.now()) => (['calcom', 'calendly'].includes(s?.provider)
  ? 'هذه الجلسة محجوزة من منصة المواعيد. تُلغى هنا وحدها ولا يُرسل بريد، فألغِها من المنصة أيضًا. تُلغى هنا؟'
  : new Date(s?.starts_at).getTime() <= now ? 'بدأ موعد هذه الجلسة، فلا يُرسل بريد بالإلغاء. أبلغ المشارك والموجّه بنفسك. تُلغى؟'
  : 'تُلغى الجلسة ويصل المشارك والموجّه بريد بالإلغاء. تُلغى؟');
/** جلسة قادمة لمن خرج من البرنامج: لا تذكير لها (sessionReminders)، ويبقى موعدها في تقويم الموجّه حتى تُلغى */
export const outsideNoteAr = (s) => (s?.participants?.status && !inProgram(s.participants.status) ? 'المشارك خارج البرنامج. ألغِ الجلسة إن لم تُعقد' : '');
/** تنبيه نموذج الجلسة اليدوية قبل الحفظ */
export const manualNotes = (v, now = Date.now()) => (v?.status !== 'booked' || !v.starts_at ? []
  : new Date(v.starts_at).getTime() > now ? [{ text: 'تصل دعوة الموعد بالبريد إلى المشارك والموجّه.' }]
    : [{ text: 'هذا الموعد مضى، فلا يُرسل بريد. اختر موعدًا قادمًا أو سجّلها منعقدة.', tone: 'warn' }]);
