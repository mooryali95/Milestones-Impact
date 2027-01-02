// طلب تعديل بطاقة المبادرة المعتمدة (طلبات إعادة الفتح، المرحلة ب، قرار المالك 2026-12-12). المنطق الخالص في card-reopen.js.
// متسامح مع غياب الجدول قبل ترحيل 20261212170000: القراءة لا طلب، والكتابة ترد برسالة أنه غير متاح، فالبطاقة ومراجعتها كما كانتا.
import { audit, CONFIG, db, Fail, mailButton, mailLater, must, resolveNotes, sendMail } from './core.ts';
import { bdi, mailHello, mailNote, mailShell, mailText } from '../_shared/mail.ts';
import { missingTable } from './missing-column.ts';
import { refuseOwn } from './own-work.ts';
import { CHARTER_KEY } from './capstone.js';
import { doerAr } from './labels.js';
import { CARD_REOPEN_AR, CARD_REOPEN_NOTE_MAX, CARD_REOPEN_REASON_MAX, cleanText, decisionError, reopenState, reopenView, requestError } from './card-reopen.js';

type Body = Record<string, any>;
const T = 'card_reopen_requests';
const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/.test(String(v || ''));
export const reopenNoteRef = (pid: string) => `card-reopen:${pid}`;

/** آخر طلب للمشارك. ready=false: الجدول غائب (قبل الترحيل). خطأ قراءة آخر يرمي 503 */
export async function lastRequestOf(pid: string): Promise<{ row: any | null; ready: boolean }> {
  const r: any = await db.from(T).select('*').eq('participant_id', pid).order('created_at', { ascending: false }).limit(1);
  if (r.error) { if (missingTable(r.error)) return { row: null, ready: false }; throw new Fail(CARD_REOPEN_AR.busy, 503, 'busy'); }
  return { row: (r.data || [])[0] || null, ready: true };
}

/** تسليم البطاقة (نموذج initiative-charter) وحالة الوثيقة */
export async function cardAndDoc(pid: string) {
  const [sub, doc] = await Promise.all([
    db.from('model_submissions').select('id, status, answers, reviewed_at, learning_models!inner(key)').eq('participant_id', pid).eq('learning_models.key', CHARTER_KEY).maybeSingle(),
    db.from('capstones').select('status').eq('participant_id', pid).maybeSingle(),
  ]);
  if ((sub as any).error || (doc as any).error) throw new Fail(CARD_REOPEN_AR.busy, 503, 'busy');
  return { card: (sub as any).data || null, docStatus: ((doc as any).data as any)?.status || null };
}

/** حالة الطلب للمشارك (شاشة المبادرة) */
export async function reopenGet(p: any) {
  const [{ row, ready }, { card, docStatus }] = await Promise.all([lastRequestOf(p.id), cardAndDoc(p.id)]);
  if (!ready) return { success: true, available: false, can_request: false, reason: 'unavailable', request: null };
  return { success: true, available: true, ...reopenState({ card, docStatus, last: row }) };
}

export async function reopenRequest(p: any, b: Body) {
  const reason = cleanText(b.reason, CARD_REOPEN_REASON_MAX);
  if (!reason) throw new Fail(CARD_REOPEN_AR.reason, 400, 'reason');
  const [{ row, ready }, { card, docStatus }] = await Promise.all([lastRequestOf(p.id), cardAndDoc(p.id)]);
  if (!ready) throw new Fail(CARD_REOPEN_AR.unavailable, 503, 'unavailable');
  const err = requestError({ card, docStatus, pending: row?.status === 'pending' ? row : null });
  if (err) throw new Fail((CARD_REOPEN_AR as Record<string, string>)[err], 409, err);
  const ins: any = await db.from(T).insert({ participant_id: p.id, submission_id: card.id, reason }).select('*').single();
  // الفهرس الفريد يرد طلبًا ثانيًا متزامنًا
  if (ins.error) throw ins.error.code === '23505' ? new Fail(CARD_REOPEN_AR.pending, 409, 'pending') : new Fail(CARD_REOPEN_AR.busy, 503, 'busy');
  await audit('participant', p.email, 'card.reopen-request', 'participants', p.id, null, { request: ins.data.id, reason });
  await noteDecider(p.id, ins.data.id);
  return { success: true, message: CARD_REOPEN_AR.sent, ...reopenState({ card, docStatus, last: ins.data }) };
}

export async function reopenCancel(p: any) {
  const now = new Date().toISOString();
  const r: any = await db.from(T).update({ status: 'cancelled', decided_at: now, decided_by: p.email, decided_as: 'participant' }).eq('participant_id', p.id).eq('status', 'pending').is('snapshot', null).select('id');
  if (r.error) throw missingTable(r.error) ? new Fail(CARD_REOPEN_AR.unavailable, 503, 'unavailable') : new Fail(CARD_REOPEN_AR.busy, 503, 'busy');
  if (!(r.data || []).length) throw new Fail(CARD_REOPEN_AR.none, 409, 'none');
  await audit('participant', p.email, 'card.reopen-cancel', 'participants', p.id, null, { request: r.data[0].id });
  await resolveNotes(reopenNoteRef(p.id));
  return { ...(await reopenGet(p)), message: CARD_REOPEN_AR.cancelled };
}

// سطر في صندوق مستشار المشارك بلا بريد (فئة expert_work)، والنائب المعتمد يصله البند في «ينتظرني». متسامح: تعذّره لا يرد الطلب
async function noteDecider(pid: string, requestId: string) {
  try {
    const { data: p } = await db.from('participants').select('id, full_name, organization_id, is_demo').eq('id', pid).maybeSingle();
    if (!p || (p as any).is_demo) return;
    const { advisorOf } = await import('./advisor.ts');
    const adv = await advisorOf(p as any);
    if (!adv?.id) return;
    const [{ notify }, { esc }] = await Promise.all([import('./core.ts'), import('../_shared/mail.ts')]);
    const name = (p as any).full_name || 'مشارك';
    await notify({ subject: `${CARD_REOPEN_AR.overview}: ${name}`, html: `<p>${esc(`طلب ${name} تعديل بطاقة مبادرته المعتمدة. القرار في ملفه: افتحها للتعديل أو أبقِها معتمدة.`)}</p>`,
      category: 'expert_work', ref: `card-reopen:${requestId}`, recipient: { kind: 'expert', id: adv.id }, about: pid, mail: false });
  } catch (e) { console.error('card reopen note:', (e as Error)?.message || e); }
}

/** الطلب المعلّق وحالة البطاقة للمقرِّر (الخبير الحاكم أو نائبه أو الإدارة) */
export async function reopenForDecider(pid: string) {
  if (!isUuid(pid)) throw new Fail('بيانات ناقصة');
  const [{ row, ready }, { card, docStatus }] = await Promise.all([lastRequestOf(pid), cardAndDoc(pid)]);
  return { success: true, available: ready, request: reopenView(row), card_status: card?.status || null, doc_status: docStatus };
}

/** القرار: approve يفتح البطاقة (معادة) بعد حفظ إجاباتها المعتمدة، reject يبقيها معتمدة بسبب يصل المشارك.
 *  as: advisor | deputy | admin. الإدارة تكتب سببًا (تجاوز). الإعادة تمر بالمراجعة الواحدة (reviewSubmissionBy) بإذن reopen */
export async function reopenDecide(a: { email: string | null }, b: Body, as: 'advisor' | 'deputy' | 'admin') {
  const pid = String(b.participant_id || '');
  if (!isUuid(pid)) throw new Fail('بيانات ناقصة');
  await refuseOwn(a.email, pid);
  const [{ row, ready }, { card, docStatus }] = await Promise.all([lastRequestOf(pid), cardAndDoc(pid)]);
  if (!ready) throw new Fail(CARD_REOPEN_AR.unavailable, 503, 'unavailable');
  const pending = row?.status === 'pending' ? row : null;
  const err = decisionError({ decision: b.decision, pending, card, docStatus, note: b.note, admin: as === 'admin', reason: b.reason });
  if (err) throw new Fail((CARD_REOPEN_AR as Record<string, string>)[err], err === 'none' ? 409 : 400, err);
  const note = cleanText(b.note, CARD_REOPEN_NOTE_MAX) || null;
  const why = as === 'admin' ? cleanText(b.reason, 500) : null;
  const actor = as === 'admin' ? 'admin' : 'system';
  const now = new Date().toISOString();
  const { data: who } = await db.from('participants').select('id, full_name, email').eq('id', pid).maybeSingle();
  if (b.decision === 'approve') {
    // يُحجز الطلب أولًا بنسخة البطاقة المعتمدة (المحفز يسمح بها ما دام معلّقًا): سحب المشارك أو قرار متزامن بعد القراءة
    // يجد الطلب محجوزًا فلا تُفتح البطاقة بلا نسختها. ثم الإعادة بالمراجعة الواحدة (البريد منها)، ثم يُغلق الطلب «مقبولًا»
    const snap = { answers: card.answers ?? null, reviewed_at: card.reviewed_at ?? null, submission_id: card.id, by: a.email, at: now };
    const claim: any = await db.from(T).update({ snapshot: snap }).eq('id', pending.id).eq('status', 'pending').is('snapshot', null).select('id');
    if (claim.error) throw new Fail(CARD_REOPEN_AR.busy, 503, 'busy');
    if (!(claim.data || []).length) throw new Fail(CARD_REOPEN_AR.none, 409, 'none');
    const { reviewSubmissionBy } = await import('./admin.ts');
    try {
      await reviewSubmissionBy(a.email || '', actor, { id: card.id, status: 'returned', feedback: note || CARD_REOPEN_AR.approved }, as, { reopen: true });
    } catch (err) {
      // تعذّرت الإعادة: يُفك الحجز فيبقى الطلب معلّقًا كما كان ويُعاد القرار
      await db.from(T).update({ snapshot: null }).eq('id', pending.id).eq('status', 'pending').then(() => null, () => null);
      throw err;
    }
    const up: any = await db.from(T).update({ status: 'approved', decided_at: now, decided_by: a.email, decided_as: as, decision_note: note }).eq('id', pending.id).eq('status', 'pending').select('id');
    if (up.error || !(up.data || []).length) console.error('card reopen close:', up.error?.message || 'no pending row');
    await audit(actor, a.email, 'card.reopen-approve', 'participants', pid, null, { request: pending.id, as, note, ...(why ? { reason: why } : {}) });
  } else {
    const up: any = await db.from(T).update({ status: 'rejected', decided_at: now, decided_by: a.email, decided_as: as, decision_note: note }).eq('id', pending.id).eq('status', 'pending').is('snapshot', null).select('id');
    if (up.error) throw new Fail(CARD_REOPEN_AR.busy, 503, 'busy');
    if (!(up.data || []).length) throw new Fail(CARD_REOPEN_AR.none, 409, 'none');
    await audit(actor, a.email, 'card.reopen-reject', 'participants', pid, null, { request: pending.id, as, note, ...(why ? { reason: why } : {}) });
    if ((who as any)?.email) mailLater(sendMail((who as any).email, CARD_REOPEN_AR.rejected_mail, rejectMail((who as any).full_name, note, as), [], { category: 'journey', topic: 'model-approved' }), 'card reopen mail');
  }
  await resolveNotes(reopenNoteRef(pid));
  return { success: true, decision: b.decision, message: b.decision === 'approve' ? CARD_REOPEN_AR.approved : CARD_REOPEN_AR.rejected };
}

export function rejectMail(name: string | null, note: string | null, by = 'advisor') {
  return mailShell(mailHello(name),
    mailText(`قرأ ${bdi(doerAr(by))} طلبك تعديل بطاقة مبادرتك، وبقيت البطاقة معتمدة كما هي.`)
    + (note ? mailNote(bdi(note)) : '')
    + mailButton(CONFIG.appUrl, 'افتح رحلتي'),
    { family: 'capstone', preheader: CARD_REOPEN_AR.rejected_mail, footnote: '' });
}
