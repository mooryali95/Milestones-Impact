// التواصل من ملف المشارك (المرحلة 3، H13/H11). المنطق الخالص في contact.js
// النطاق: مستشار دفعته أو خبير مسند إليه بطلب مقبول (expertScope نفسه الذي يفتح الملف). كل فعل يُحد ويُسجل في التدقيق،
// ويُرسل بالبريد المعتاد (sendMail) بفئة الخبراء. «ذكّره» يمر بمحرك التذكير الموحد بحده المشترك وسجله
import { db, Fail, hash, must, sendMail } from './core.ts';
import { bdi, esc, mailButton, mailNote, mailShell, mailText } from '../_shared/mail.ts';
import { SITES } from '../_shared/sites.js';
import { expertScope } from './file.ts';
import { requireVisible, visibilityOfParticipant } from './visibility.ts';
import { sendNudges, type Sender } from './nudges.ts';
import { firstName } from './hall.js';
import { claimRows, withClaim } from './audit-claim.ts';
import { CONTACT_ACTIONS, CONTACT_AR, CONTACT_FAILED_ACTIONS, CONTACT_LIMITS, CONTACT_WINDOW_MS, cleanMessage, cleanSession, isRoomLink, linkHost, messagedAr, messageSubject, platformOnly, recordedAr, sessionMovedSubject, sessionSlot, sessionSubject, sessionWhenAr, unsavedAr } from './contact.js';
import { journeyFor } from './participant.ts';
import { dropQueued, sessionConfig, sessionIcs, sessionPlace } from './session-mails.ts';
import { inProgram } from './logic.js';
import { CONSULT_ROLES } from './labels.js';

type Body = Record<string, any>;
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const shell = (title: string, body: string) => mailShell(title, body, { family: 'experts' });

async function inScope(e: any, pid: string) {
  if (!isUuid(pid)) throw new Fail('بيانات ناقصة');
  const scope = await expertScope(e);
  if (!scope.advisor.has(pid) && !scope.assigned.has(pid)) throw new Fail('هذا المشارك ليس من مشاركيك', 403);
  const p = must(await db.from('participants').select('*').eq('id', pid).maybeSingle()) as any;
  if (!p?.email) throw new Fail('المشارك غير موجود', 404);
  const advisor = scope.advisor.has(pid);
  // مفتاح التواصل نفسه الذي يحجب البريد والجوال في الملف (participantFile): إن حجبه البرنامج فلا تواصل من المنصة أيضًا
  requireVisible(await visibilityOfParticipant(pid), advisor ? 'adv_contact' : 'asg_contact');
  return { p, role: advisor ? 'advisor' : scope.assigned.get(pid) };
}

const busyFail = () => new Fail('تعذّر التحقق الآن، حاول بعد قليل', 503, 'busy');
/** الحد صارم ولكل خبير على المشارك (audit-claim.ts): سطر التدقيق قبل الإرسال، والأسبق يمضي، وما تعذّر إرساله يُلغى بسطر فلا يُحسب */
const claimed = (kind: 'message' | 'session', e: any, pid: string, after: Record<string, unknown>, send: () => Promise<unknown>) => withClaim({
  action: CONTACT_ACTIONS[kind], released: CONTACT_FAILED_ACTIONS[kind], actor: e.email, entity: 'participants', entityId: pid, after, limit: CONTACT_LIMITS[kind], windowMs: CONTACT_WINDOW_MS, perActor: true,
  limited: () => new Fail(CONTACT_AR.limited, 429, 'limited'),
  busy: busyFail,
  unlogged: () => new Fail('تعذّر تسجيل العملية في السجل، فلم تكتمل. حاول بعد قليل.', 500, 'audit_failed'),
}, send);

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
  let sent: Awaited<ReturnType<typeof sendMail>>;
  await claimed('message', e, pid, { expert_id: e.id, chars: String(m.text).length },
    async () => { sent = await sendMail(p.email, messageSubject(e.full_name), html, [], { category: 'experts', ref: `participant:${pid}` }); });
  return { success: true, message: messagedAr(sent!) };
}

// ── الجلسة المقترحة بموعد: جلسة محجوزة في رحلته ──
type Unsaved = 'demo' | 'role' | 'outside' | 'none' | 'busy' | 'full' | 'unread';
// config: إعداد بند الجلسة كما يسري عليه (مكانها الحضوري). room: الرابط المرسل رابط الجلسة نفسها لا رابط حجز
type Slot = { did: 'created' | 'moved' | 'same'; id: string; requirement_id: string; config: any; room: boolean; write: () => Promise<any> };
/** أين تُسجَّل: جلسة قادمة اقترحها الخبير نفسه على هذا المشارك تُنقل إلى الموعد الجديد ولا تتكرر، وإلا فبند توجيه إلزامي مفتوح
 * له (sessionSlot: الرصيد بقاعدة coachingStatus نفسها). وما لا يُسجَّل يُعاد سببه، فيقوله الرد للخبير كما هو.
 * requestId: موعد الجلسة الأولى لطلب خدمة قُبل. لا ينقل إلا ما اقتُرح لهذا الطلب نفسه، فلا تضيع جلسة قائمة بينهما لغيره */
async function slotFor(e: any, p: any, role: unknown, requestId: string | null, s: { starts_at: string; link: string | null }): Promise<Slot | Unsaved> {
  // المقيّم المسند إليه يقيّم ولا يوجّه، وحساب العرض ومن خرج من البرنامج لا جلسة تُسجَّل له
  if (p.is_demo) return 'demo';
  if (role !== 'advisor' && !CONSULT_ROLES.includes(String(role))) return 'role';
  if (p.status && !inProgram(p.status)) return 'outside';
  const now = Date.now();
  const rows = (must(await db.from('coaching_sessions').select('*').eq('participant_id', p.id)) ?? []) as any[];
  const endOf = (minutes: number) => new Date(Date.parse(s.starts_at) + minutes * 6e4).toISOString();
  // جلسات هذا الطلب من سطور اقتراحها في التدقيق (request_id مع session_id)
  const ofRequest = requestId ? new Set((await claimRows({ action: CONTACT_ACTIONS.session, released: CONTACT_FAILED_ACTIONS.session, ids: [p.id], actor: e.email }, busyFail)).filter((r) => r.after?.request_id === requestId).map((r) => r.after?.session_id)) : null;
  // ما اقترحه هو (coach بريده وexpert_id ملفه، بلا حجز خارجي ولا جلسة جماعية). جلسة أضافها غيره لا ينقلها اقتراح
  const mine = rows.filter((r) => (!ofRequest || ofRequest.has(r.id)) && r.expert_id === e.id && r.coach === e.email && r.kind === 'manual' && r.provider === 'manual' && !r.group_id && r.status === 'booked' && Date.parse(r.starts_at) > now)
    .sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)))[0];
  if (mine) {
    const config = await sessionConfig(mine, p);
    const room = isRoomLink(s.link, config?.booking_url), join = room ? s.link : null;
    const same = Date.parse(mine.starts_at) === Date.parse(s.starts_at) && (!join || join === mine.join_url);
    const minutes = Math.max(15, Math.round((Date.parse(mine.ends_at) - Date.parse(mine.starts_at)) / 6e4) || 60);
    return { did: same ? 'same' : 'moved', id: mine.id, requirement_id: mine.requirement_id, config, room, write: async () => {
      if (same) return mine;
      // على الصف كما قُرئ: ما أُلغي أو تغيّر بين القراءة والكتابة لا يُنقل. والتذكير يعود للموعد الجديد
      const saved = must(await db.from('coaching_sessions').update({ starts_at: s.starts_at, ends_at: endOf(minutes), ...(join ? { join_url: join } : {}), reminded_at: null, updated_at: new Date().toISOString() })
        .eq('id', mine.id).eq('status', 'booked').eq('starts_at', mine.starts_at).select('*')) as any[];
      if (!saved?.length) throw new Fail(CONTACT_AR.raced, 409, 'changed');
      return saved[0];
    } };
  }
  // رحلة تعذّرت قراءتها لا تمنع الاقتراح: يخرج بريدًا كما كان، ويُقال إن الجلسة لم تُسجَّل ولماذا
  const journey = await journeyFor(p, { lite: true }).then((j: any) => j.journey, (err) => { console.error('session proposal journey', p.id, (err as Error)?.message || err); return null; });
  if (!journey) return 'unread';
  const { item, why } = sessionSlot(journey);
  if (!item) return why!;
  // معرّف الصف من بنده وعدد صفوفه فيه: طلبان متزامنان يأخذان المعرّف نفسه، فيمنع المفتاح الأساسي جلستين على متسع واحد
  const h = await hash(`session-proposal:${p.id}:${item.id}:${rows.filter((r) => r.requirement_id === item.id).length}`);
  const id = `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
  const room = isRoomLink(s.link, item.config?.booking_url);
  return { did: 'created', id, requirement_id: item.id, config: item.config, room, write: async () => {
    const res = await db.from('coaching_sessions').insert({
      id, participant_id: p.id, requirement_id: item.id, kind: 'manual', provider: 'manual', status: 'booked', starts_at: s.starts_at, ends_at: endOf(Number(item.config?.minutes) || 60),
      join_url: room ? s.link : null, coach: e.email, expert_id: e.id, updated_at: new Date().toISOString(),
    }).select('*').single();
    if (res.error?.code === '23505') throw new Fail(CONTACT_AR.raced, 409, 'changed');
    return must(res);
  } };
}

/** اقترح جلسة: موعد أو رابط حجز، ومن قبول طلب الخدمة يُحمل رقم الطلب ليُربط به في التدقيق.
 * والموعد يُسجَّل جلسة محجوزة إن كان له بند توجيه مفتوح (slotFor)، فتظهر في «الجلسات والحضور» وتُذكَّر وتُؤكَّد وتُحسب ساعاتها */
export async function proposeSession(e: any, b: Body) {
  const pid = String(b.participant_id || '');
  const s = cleanSession(b);
  if (!s.ok) throw new Fail(String(s.error));
  const { p, role } = await inScope(e, pid);
  const requestId = isUuid(String(b.request_id || '')) ? String(b.request_id) : null;
  const slot = s.starts_at ? await slotFor(e, p, role, requestId, { starts_at: s.starts_at, link: s.link || null }) : null;
  const kept = slot && typeof slot === 'object' ? slot : null;
  const moved = kept?.did === 'moved';
  // رابط أُرسل بلا موعد رابط حجز، ومع الموعد رابط الجلسة ما لم يكن لمنصة حجز
  const meeting = kept ? kept.room : !!s.starts_at && isRoomLink(s.link);
  const place = sessionPlace(kept?.config);
  const body = mailText(moved ? `غيّر ${bdi(e.full_name)} موعد جلستكما.` : `يقترح عليك ${bdi(e.full_name)} جلسة في رحلتك.`)
    + (s.starts_at ? mailText(`الموعد: <b>${esc(sessionWhenAr(s.starts_at))}</b>`) : '')
    + (place ? mailText(`المكان: <b>${esc(place)}</b>`) : '')
    + (s.note ? mailText(esc(s.note).replace(/\n/g, '<br>')) : '')
    // نطاق الرابط ظاهر نصًا بجانب الزر، فلا يخفى على المشارك أين يذهب
    + (s.link ? mailButton(s.link, meeting ? 'رابط الجلسة' : kept ? 'اختر موعدًا آخر' : 'احجز موعدك') + mailNote(`الرابط يفتح ${bdi(linkHost(s.link))}`) : '')
    + (kept ? mailNote(`الجلسة في رحلتك، وملف التقويم مرفق. إن لم يناسبك الموعد فراسل ${bdi(e.full_name)} على ${bdi(e.email)}.`) : contactLine(e));
  const html = shell(`أهلًا ${firstName(p.full_name)}`, body);
  const after = { expert_id: e.id, starts_at: s.starts_at, link: s.link, note: s.note, request_id: requestId, ...(kept ? { session_id: kept.id, requirement_id: kept.requirement_id, session: kept.did } : {}) };
  if (!kept) {
    let muted: ReturnType<typeof platformOnly> = null;
    await claimed('session', e, pid, after, async () => { muted = platformOnly(await sendMail(p.email, sessionSubject(e.full_name), html, [], { category: 'experts', ref: `participant:${pid}` })); });
    return { success: true, recorded: false, message: unsavedAr(slot ? (slot === 'none' ? 'noItem' : slot as Exclude<Unsaved, 'none'>) : 'linkOnly', muted) };
  }
  // الحد قبل الكتابة، والجلسة قبل بريدها: تعذّر البريد لا يُسقط جلسة سُجّلت، ويُقال للخبير ليراسله بنفسه
  let mail: 'sent' | 'queued' | 'failed' | 'muted' | 'bounced' | 'capped' = 'sent';
  await claimed('session', e, pid, after, async () => {
    const row = await kept.write();
    if (moved) await dropQueued(row.id);
    const ics = sessionIcs(row, { who: e.full_name, place, joinUrl: row.join_url || null });
    try {
      const sent = await sendMail(p.email, moved ? sessionMovedSubject(e.full_name) : sessionSubject(e.full_name), html, [ics], { category: 'experts', ref: row.id, expiresAt: row.starts_at });
      mail = sent === 'queued' ? 'queued' : platformOnly(sent) ?? 'sent';
    } catch (err) { mail = 'failed'; console.error('session proposal mail', row.id, (err as Error).message); }
  });
  return { success: true, recorded: true, session_id: kept.id, message: recordedAr(kept.did, mail) };
}
