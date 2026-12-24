// ════════════════════════════════════════════════════════════════
// بريد جلسة التوجيه الفردية: موعدها وإلغاؤها وتذكير خبيرها، بملف التقويم نفسه
// ════════════════════════════════════════════════════════════════
// على منوال الجلسة الجماعية (coaching-groups.ts): البريد أثر جانبي لا يُسقط جلسة حُفظت، ونتيجته تعود لكل طرف كما كانت.
// معرّف الدعوة معرّف الصف، ورقم تسلسلها من آخر تعديل له (updated_at): التذكير يحدّث الموعد نفسه، والإلغاء يزيله.
// لا بريد: لجلسة مضى موعدها، ولا لحساب العرض أو الاختبار ولا لخبير جلسته، ولا لحجز منصة المواعيد (منصته تُبلغ الطرفين).
// والجلسة الجماعية لها بريدها في ملفها.
import { COACH_EXPERT_MAIL, COACH_SESSION_MAIL, coachExpertMail, type CoachMailView, coachSessionMail, db, isDemoMail, sendMail } from './core.ts';
import { icsEvent, icsSequence } from '../_shared/mail.ts';
import { inProgram } from './logic.js';
import { requirementFor } from './programs.ts';

export { COACH_EXPERT_MAIL, COACH_SESSION_MAIL, coachExpertMail, coachSessionMail };

type Row = Record<string, any>;
/** حال البريد لكل طرف: sent وqueued وfailed، وmuted أوقف صاحبه هذا البريد فوصله إشعار في المنصة وحده، وnone لا عنوان له أو لا خبير للجلسة، وtest حساب عرض أو اختبار، وoutside خارج البرنامج */
export type Mailed = 'sent' | 'queued' | 'failed' | 'muted' | 'bounced' | 'none' | 'test' | 'outside';
export type SessionMailed = { participant: Mailed; expert: Mailed };

export const sessionWhen = (iso: string) => new Date(iso).toLocaleString('ar-SA-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Riyadh' });
/** حجز وصل من منصة المواعيد: دعوته وتغييره وتذكير صاحبه منها */
export const externalSession = (s: Row) => ['calcom', 'calendly'].includes(String(s.provider));
/** جلسة فردية تُبلَّغ من هنا: قائمة في موعد قادم، وليست جماعية */
export const upcomingSession = (s: Row) => !s.group_id && Number.isFinite(Date.parse(s.starts_at)) && Date.parse(s.starts_at) > Date.now();

/** إعداد بند الجلسة كما يسري على صاحبها (دفعته وتخصيصه)، وإلا فإعداد البند نفسه. تعذّره null: لا يوقف بريدًا */
export async function sessionConfig(s: Row, who: Row | null = null): Promise<Row | null> {
  try {
    // counting-exempt: صاحب الجلسة بمعرّفه لقراءة إعداد بنده، لا عدّ
    const p = who || (await db.from('participants').select('*').eq('id', s.participant_id).maybeSingle()).data as Row | null;
    const config = p ? await requirementFor(p, s.requirement_id, 'coaching').then((x: any) => x.r?.config, () => null) : null;
    return config || ((await db.from('stage_requirements').select('config').eq('id', s.requirement_id).maybeSingle()).data as any)?.config || null;
  } catch (e) { console.error('session config', s.id, (e as Error).message); return null; }
}
/** مكان الجلسة الحضورية، في دعوتها وتذكيرها واقتراحها وملف تقويمها سواء */
export const sessionPlace = (config: Row | null | undefined): string | null => (config?.mode === 'in_person' ? config.location_ar || null : null);

/** ملف تقويم الجلسة. مع من: الخبير في تقويم المشارك، والمشارك في تقويم خبيره */
export const sessionIcs = (s: Row, { who = null, place = null, joinUrl = null, cancel = false }: { who?: string | null; place?: string | null; joinUrl?: string | null; cancel?: boolean } = {}) => icsEvent({
  uid: s.id, start: s.starts_at, end: s.ends_at || new Date(Date.parse(s.starts_at) + 36e5).toISOString(),
  title: `جلسة توجيه${who ? ` مع ${who}` : ''} · برنامج القادة`, description: place || 'Milestone Impact · Leaders Program', url: joinUrl || '',
  ...(s.updated_at ? { sequence: icsSequence(s.updated_at) } : {}), ...(cancel ? { method: 'CANCEL' as const } : {}),
});

// journey-guard: بريد مدرب الجلسة أو خبيرها بمعرّفه ليُبلَّغ بدعوتها وتغيّرها وإلغائها وعودتها، ولو أُوقف بعد تسميته (الأهلية تُفحص عند التسمية: cohortTrainers وexpertFor)
// ولا يصل هوية عرض أو اختبار: من بريده بريد حساب عرض أو حساب اختبار بين المشاركين لا يُراسَل، وكذلك بريد على نطاق حساب العرض
export async function staffContact(id: unknown): Promise<{ id: string; full_name: string; email: string } | null> {
  if (!id) return null;
  const e = (await db.from('experts').select('id, full_name, email').eq('id', String(id)).maybeSingle()).data as any;
  if (!e?.email || isDemoMail(e.email)) return null;
  const twins = ((await db.from('participants').select('id, is_demo, is_test').eq('email', String(e.email).trim().toLowerCase())).data || []) as any[];
  return twins.some((p) => p.is_demo || p.is_test) ? null : e;
}
/** ما ينتظر في طابور البريد لهذه الجلسة بهذه العناوين (أو كله بلا عناوين) يُترك: دعوة لم تخرج بعد لا تصل بعد إلغاء جلستها، ولا إلغاء بعد إعادتها */
export async function dropQueued(sessionId: string, subjects: string[] | null = null) {
  let q = db.from('mail_queue').update({ gave_up_at: new Date().toISOString(), last_error: 'superseded' }).eq('ref', sessionId);
  if (subjects) q = q.in('subject', subjects);
  const { error } = await q.is('sent_at', null).is('gave_up_at', null);
  if (error) console.error('session queue drop', sessionId, error.message);
}

// ── الإرسال ──
const outcome = async (label: string, id: string, send: () => Promise<unknown>): Promise<Mailed> => {
  try { const r = await send(); return r === 'muted' || r === 'bounced' ? r : r === 'capped' ? 'muted' : r === 'queued' || r === 'held' ? 'queued' : 'sent'; } catch (e) { console.error('session mail', label, id, (e as Error).message); return 'failed'; }
};
// about: إشعاره يسمي المشارك، فيُمحى مع حذف بياناته
const toExpert = (kind: keyof typeof COACH_EXPERT_MAIL, s: Row, e: { id: string; full_name: string; email: string }, v: CoachMailView) => outcome(`expert ${kind}`, s.id, () => sendMail(
  e.email, COACH_EXPERT_MAIL[kind].subject, coachExpertMail(kind, e.full_name, v), [sessionIcs(s, { ...v, cancel: kind === 'cancel' })],
  { category: 'expert_work', type: 'expert-sessions', ref: s.id, about: s.participant_id || null, recipient: { kind: 'expert', id: e.id }, ...(kind === 'cancel' ? {} : { expiresAt: s.starts_at }) }));

/** بريد موعد الجلسة أو إلغائها لطرفيها. s صف الجلسة كما كُتب (updated_at منه رقم التسلسل)، وconfig إعداد بندها كما يسري على المشارك.
 * null: لا بريد من هنا أصلًا (مضى موعدها، أو جماعية، أو من منصة المواعيد) */
export async function mailSession(kind: 'invite' | 'cancel', s: Row, config: Row | null = null): Promise<SessionMailed | null> {
  if (!upcomingSession(s) || externalSession(s)) return null;
  await dropQueued(s.id);
  // counting-exempt: صاحب الجلسة بمعرّفه، ويُستبعد حساب العرض والاختبار صراحة أدناه
  const p = (await db.from('participants').select('*').eq('id', s.participant_id).maybeSingle()).data as Row | null;
  if (!p) return { participant: 'none', expert: 'none' };
  // حساب عرض أو اختبار: لا بريد له ولا لخبير جلسته
  if (p.is_demo || p.is_test) return { participant: 'test', expert: s.expert_id ? 'test' : 'none' };
  // خارج البرنامج: لا دعوة إلى جلسة لا تُعقد. والإلغاء يصل من عنده موعدها
  if (kind === 'invite' && p.status && !inProgram(p.status)) return { participant: 'outside', expert: s.expert_id ? 'outside' : 'none' };
  const e = await staffContact(s.expert_id);
  const v = { when: sessionWhen(s.starts_at), place: sessionPlace(config), joinUrl: s.join_url || null };
  const mine = { ...v, who: e?.full_name || null };
  const participant: Mailed = !p.email ? 'none' : await outcome(kind, s.id, () => sendMail(p.email, COACH_SESSION_MAIL[kind].subject, coachSessionMail(kind, p.full_name, mine),
    [sessionIcs(s, { ...mine, cancel: kind === 'cancel' })], { category: 'sessions', ref: s.id, ...(kind === 'cancel' ? {} : { expiresAt: s.starts_at }) }));
  return { participant, expert: e ? await toExpert(kind, s, e, { ...v, who: p.full_name || null }) : s.expert_id ? 'test' : 'none' };
}

/** تذكير خبير الجلسة الفردية قبل يومها، بعد أن خرج تذكير المشارك (sessionReminders): مرة واحدة بوسم الصف نفسه.
 * ولا يُبلَّغ خبير حساب اختبار، ولا من حجزه من منصة المواعيد فتذكيره منها. تعذّره لا يعيد تذكير المشارك */
export async function expertReminder(s: Row, participant: Row, place: string | null = null): Promise<Mailed> {
  if (s.group_id || externalSession(s) || participant.is_test || participant.is_demo) return 'none';
  const e = await staffContact(s.expert_id);
  return e ? toExpert('reminder', s, e, { when: sessionWhen(s.starts_at), who: participant.full_name || null, place, joinUrl: s.join_url || null }) : 'none';
}
