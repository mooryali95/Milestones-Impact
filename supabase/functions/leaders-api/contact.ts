// التواصل من ملف المشارك (المرحلة 3، H13/H11). المنطق الخالص في contact.js
// النطاق: مستشار دفعته أو خبير مسند إليه بطلب مقبول (expertScope نفسه الذي يفتح الملف). كل فعل يُحد ويُسجل في التدقيق،
// ويُرسل بالبريد المعتاد (sendMail) بفئة الخبراء. «ذكّره» يمر بمحرك التذكير الموحد بحده المشترك وسجله
import { db, Fail, must, sendMail } from './core.ts';
import { bdi, esc, mailButton, mailNote, mailShell, mailText } from '../_shared/mail.ts';
import { SITES } from '../_shared/sites.js';
import { expertScope } from './file.ts';
import { requireVisible, visibilityOfParticipant } from './visibility.ts';
import { sendNudges, type Sender } from './nudges.ts';
import { firstName } from './hall.js';
import { CONTACT_ACTIONS, CONTACT_AR, CONTACT_LIMITS, CONTACT_WINDOW_MS, cleanMessage, cleanSession, linkHost, messageSubject, overLimit, sessionSubject, sessionWhenAr } from './contact.js';

type Body = Record<string, any>;
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const shell = (title: string, body: string) => mailShell(title, body, { family: 'experts' });

async function inScope(e: any, pid: string) {
  if (!isUuid(pid)) throw new Fail('بيانات ناقصة');
  const scope = await expertScope(e);
  if (!scope.advisor.has(pid) && !scope.assigned.has(pid)) throw new Fail('هذا المشارك ليس من مشاركيك', 403);
  const p = must(await db.from('participants').select('id, full_name, email').eq('id', pid).maybeSingle()) as any;
  if (!p?.email) throw new Fail('المشارك غير موجود', 404);
  const advisor = scope.advisor.has(pid);
  // مفتاح التواصل نفسه الذي يحجب البريد والجوال في الملف (participantFile): إن حجبه البرنامج فلا تواصل من المنصة أيضًا
  requireVisible(await visibilityOfParticipant(pid), advisor ? 'adv_contact' : 'asg_contact');
  return { p, role: advisor ? 'advisor' : scope.assigned.get(pid) };
}

async function countSince(kind: 'message' | 'session', e: any, pid: string) {
  const since = new Date(Date.now() - CONTACT_WINDOW_MS).toISOString();
  const { count, error } = await db.from('audit_log').select('id', { count: 'exact', head: true })
    .eq('action', CONTACT_ACTIONS[kind]).eq('actor', e.email).eq('entity_id', pid).gte('created_at', since);
  if (error) throw new Fail('تعذّر التحقق الآن، حاول بعد قليل', 503, 'busy');
  return count ?? 0;
}

const auditFail = () => new Fail('تعذّر تسجيل العملية في السجل، فلم تكتمل. حاول بعد قليل.', 500, 'audit_failed');
const unclaim = async (id: string) => { await db.from('audit_log').delete().eq('id', id); };

/** الحد صارم: سطر التدقيق يُكتب قبل الإرسال ثم يُعاد العد، فطلبان متزامنان لا يتجاوزانه معًا،
 *  وإن تعذّر الإرسال حُذف السطر فلا يُحسب ما لم يُرسل */
async function claimed(kind: 'message' | 'session', e: any, pid: string, after: Record<string, unknown>, send: () => Promise<unknown>) {
  if (overLimit(kind, await countSince(kind, e, pid))) throw new Fail(CONTACT_AR.limited, 429, 'limited');
  const { data, error } = await db.from('audit_log').insert({ actor_type: 'system', actor: e.email, action: CONTACT_ACTIONS[kind], entity: 'participants', entity_id: pid, before: null, after }).select('id').single();
  if (error || !data?.id) throw auditFail();
  const id = String(data.id);
  if ((await countSince(kind, e, pid)) > CONTACT_LIMITS[kind]) { await unclaim(id); throw new Fail(CONTACT_AR.limited, 429, 'limited'); }
  try { await send(); } catch (err) { await unclaim(id); throw err; }
}

const contactLine = (e: any) => mailNote(`للرد راسل ${bdi(e.full_name)} على ${bdi(e.email)}`);

/** ذكّره: التذكير الذي يناسب مرحلته من المحرك نفسه، موقّعًا باسم الخبير، بالحد المشترك بين كل المرسلين */
export async function remind(e: any, b: Body) {
  const pid = String(b.participant_id || '');
  const { role } = await inScope(e, pid);
  const label = role === 'advisor' ? 'المستشار' : 'المرشد';
  // نوع «expert» لا «mentor»: تذكير المستشار أو الخبير لا يُحسب نشاطًا للمرشد يوقف تذكير المساعد الأسبوعي (weeklyNudges)
  const sender: Sender = { kind: 'expert', label: `${label} ${firstName(e.full_name)}`, by: e.email, ref: e.id, signature: `— ${e.full_name}، في برنامج القادة` };
  const r = await sendNudges(sender, [pid]);
  return { ...r, success: true };
}

/** راسله: رسالة حرة إلى بريده، وعنوان الخبير للرد */
export async function message(e: any, b: Body) {
  const pid = String(b.participant_id || '');
  const m = cleanMessage(b.text);
  if (!m.ok) throw new Fail(String(m.error));
  const { p } = await inScope(e, pid);
  const html = shell(`أهلًا ${firstName(p.full_name)}`, mailText(esc(m.text).replace(/\n/g, '<br>')) + contactLine(e) + mailButton(SITES.leaders, 'افتح رحلتك'));
  // نص المراسلة الشخصية لا يُحفظ في السجل: طوله وحده دليل الإرسال
  await claimed('message', e, pid, { expert_id: e.id, chars: String(m.text).length },
    () => sendMail(p.email, messageSubject(e.full_name), html, [], { category: 'experts', ref: `participant:${pid}` }));
  return { success: true, message: CONTACT_AR.sent };
}

/** اقترح جلسة: موعد أو رابط حجز، ومن قبول طلب الخدمة يُحمل رقم الطلب ليُربط به في التدقيق */
export async function proposeSession(e: any, b: Body) {
  const pid = String(b.participant_id || '');
  const s = cleanSession(b);
  if (!s.ok) throw new Fail(String(s.error));
  const { p } = await inScope(e, pid);
  const requestId = isUuid(String(b.request_id || '')) ? String(b.request_id) : null;
  const body = mailText(`يقترح عليك ${bdi(e.full_name)} جلسة في رحلتك.`)
    + (s.starts_at ? mailText(`الموعد: <b>${esc(sessionWhenAr(s.starts_at))}</b>`) : '')
    + (s.note ? mailText(esc(s.note).replace(/\n/g, '<br>')) : '')
    // نطاق الرابط ظاهر نصًا بجانب الزر، فلا يخفى على المشارك أين يذهب
    + (s.link ? mailButton(s.link, 'احجز موعدك') + mailNote(`الرابط يفتح ${bdi(linkHost(s.link))}`) : '')
    + contactLine(e);
  await claimed('session', e, pid, { expert_id: e.id, starts_at: s.starts_at, link: s.link, note: s.note, request_id: requestId },
    () => sendMail(p.email, sessionSubject(e.full_name), shell(`أهلًا ${firstName(p.full_name)}`, body), [], { category: 'experts', ref: `participant:${pid}` }));
  return { success: true, message: CONTACT_AR.sent };
}
