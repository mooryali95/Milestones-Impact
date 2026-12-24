// تذكير الرد على طلبات التواصل: رسالة واحدة قبل المهلة بنحو ساعة عمل لما لم يُرد عليه (contact-due.js)، من المهمة الساعية وداخل
// ساعات العمل وحدها. ما اقتربت مهلته في المرور نفسه يُجمع في رسالة واحدة، ولكل طلب تذكير واحد لا يتكرر.
// لا اسم ولا بريد ولا نص رسالة: عدد ورابط الشاشة. وعلامة كل طلب سطر contact.due في audit_log بمعرّفه، يُكتب بعد أن يصل
// التذكير من قناة، فما لم يصل يُعاد في الساعة التالية.
import { auditMany, db, publicDb } from './core.ts';
import { AWAITING, dueLineAr, replyDue, replyLate } from '../_shared/contact-due.js';
import { inServiceHours } from '../_shared/hours.js';
import { esc, mailButton, mailShell, mailText } from '../_shared/mail.ts';
import { wanted } from '../_shared/notify-routing.js';
import { notifySettings } from '../_shared/notify-settings.ts';
import { SITES } from '../_shared/sites.js';
import { ownerNotice } from './notify.ts';

const ACTION = 'contact.due';
const EVENT = 'contact_due';
// أقدم من أسبوع لا يُذكَّر به: يظهر متأخرًا في اللوحة وفي الملخص اليومي
const WINDOW_MS = 7 * 864e5;
export const ANSWERED_AR = 'إن رددت عليه فعلّمه «تم الرد» في شاشة طلبات التواصل، فلا يُعدّ متأخرًا.';

export type AwaitingContact = { id: string; status: string; created_at: string };
/** طلبات التواصل التي لم يُرد عليها. الخطأ يُرمى فلا يُقرأ صفرًا */
export async function awaitingContacts(since?: string): Promise<AwaitingContact[]> {
  let q = publicDb.from('contact_requests').select('id, status, created_at').in('status', AWAITING);
  if (since) q = q.gte('created_at', since);
  const { data, error } = await q.order('created_at').limit(500);
  if (error) throw new Error(error.message);
  return (data || []) as AwaitingContact[];
}

export async function contactDueSweep(now = Date.now()) {
  if (!inServiceHours(now)) return { due: 0, sent: false };
  const plan = wanted(EVENT, await notifySettings(db));
  if (!plan.slack && !plan.email) return { due: 0, sent: false };
  const rows = (await awaitingContacts(new Date(now - WINDOW_MS).toISOString())).filter((r) => replyDue(r, now));
  if (!rows.length) return { due: 0, sent: false };
  const seen = await db.from('audit_log').select('entity_id').eq('action', ACTION).in('entity_id', rows.map((r) => String(r.id)));
  // تعذّر قراءة ما أُرسل: لا إرسال، ويُعاد في الساعة التالية بدل تذكير كل ساعة
  if (seen.error) throw new Error(seen.error.message);
  const done = new Set(((seen.data || []) as { entity_id: string }[]).map((r) => String(r.entity_id)));
  const due = rows.filter((r) => !done.has(String(r.id)));
  if (!due.length) return { due: 0, sent: false };
  const text = dueLineAr(due.length, due.filter((r) => replyLate(r, now)).length);
  const r = await ownerNotice(EVENT, {
    line: `⏳ ${text}. ${ANSWERED_AR}`,
    mail: { subject: text, html: mailShell(text, mailText(esc(ANSWERED_AR)) + mailButton(`${SITES.admin}/#/contacts`, 'افتح طلبات التواصل'), { family: 'admin', footnote: '' }) },
  });
  if (!r.slack && !r.email) return { due: due.length, sent: false };
  // العلامات كلها في إدراج واحد ومحاولة ثانية: وصل التذكير، فتعذّر الكتابة لا يعيده
  const mark = () => auditMany(due.map((c) => ({ actorType: 'system', actor: 'contact', action: ACTION, entity: 'contact_requests', entityId: String(c.id) })));
  await mark().catch(() => mark()).catch((e) => console.error('contact due mark:', e));
  return { due: due.length, sent: true };
}
