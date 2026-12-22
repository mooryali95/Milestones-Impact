// ════════════════════════════════════════════════════════════════
// «نظرة المشرف» (قرار المالك 2026-11-30): كل ما ينتظر قرارًا، من بوابة الخبير
// ════════════════════════════════════════════════════════════════
// المشرف العام (fallback_advisor المعتمد) يرى كل المشاركين المعروضين، والخبير العادي مشاركيه وحدهم (myParticipantIds).
// المحكّم والدفعة من resolveAdvisors نفسه (مصدر advisorOf)، والمهل من OVERVIEW_KINDS (supervisor-view.js)،
// فلا تُحسب صلاحية ولا مهلة مرتين. الخصوصية: الخبير العادي لا يرى من الاستشارات إلا المعروضة عليه هو.
// التصرف المباشر (overviewAct): المشرف العام بصفته، والأثر «supervisor.*» بصفة «المشرف العام»؛ والخبير العادي يمر
// بالإجراءات القائمة بصلاحيتها هي (xp.review، xp.capstone-review، xp.f360-decide).
import { all, allFor, audit, db, Fail, resolveNotes } from './core.ts';
import { myParticipantIds, resolveAdvisors, review as advisorReview, capstoneReview, teamScope } from './advisor.ts';
import { reviewSubmissionBy } from './admin.ts';
import { fallbackAdvisorId } from './fallback-advisor.ts';
import { isCounted, listed } from './counting.ts';
import { journeyApproved } from './logic.js';
import { isGateModel } from './model-review.js';
import { OVERVIEW_ACTION_AR, OVERVIEW_KINDS, overviewOf, SUPERVISOR_ROLE_AR } from './supervisor-view.js';

type Body = Record<string, any>;
const BUSY = 'تعذّر قراءة نظرة المشرف الآن، حاول بعد قليل';
const busy = () => { throw new Fail(BUSY, 503, 'busy'); };

// صفة المشرف العام: المشرف الافتراضي المضبوط (fallback_advisor) وهو معتمد في الرحلة
/** هل هذا الخبير المشرف العام؟ (xp.dashboard الكاملة والخفيفة). تعذّر القراءة null: مجهول، فتُبقي الواجهة ما عرفته */
export const isSupervisor = async (e: any): Promise<boolean | null> => { try { return (await supervisorId(e)) === e.id; } catch { return null; } };
const supervisorId = async (e: any) => (journeyApproved(e) ? await fallbackAdvisorId() : null);

export async function overview(e: any, b: Body = {}) {
  if (!journeyApproved(e)) return { success: true, supervisor: false, ...overviewOf({}) };
  const supervisor = (await supervisorId(e)) === e.id;
  const cols = 'id, full_name, organization_id, organization_name, is_demo, is_test';
  const own = supervisor ? null : await myParticipantIds(e.id);
  // وثيقة المبادرة بنطاق من يقرّرها (بوابة القرار، teamScope): ما يقرّره في فريق دفعة مفعّل وليس من مشاركيه (النائب المعتمد)
  // يدخل نظرته بالوثيقة وحدها، والتصرف فيها (overviewAct -> capstoneReview) بالبوابة نفسها. الفريق مطفأ: لا زيادة
  // تعذّر قراءة الفريق لا يُسقط النظرة: يعود إلى نطاق المستشار وحده، فلا يتسع نطاق
  const capOnly = own ? (await teamScope(e, own).catch((err) => { console.error('teamScope', err?.message ?? err); return { decide: [] as string[] }; })).decide : [];
  const scope = own ? [...own, ...capOnly] : null;
  if (scope && !scope.length) return { success: true, supervisor, ...overviewOf({}) };
  const people0 = (scope
    ? await allFor(scope, () => listed(db.from('participants').select(cols)).order('id'), 'id').catch(busy)
    : await all((f, t) => listed(db.from('participants').select(cols)).order('id').range(f, t)).catch(busy)) as any[];
  // حساب الاختبار يُعرض في صندوقه ولا يدخل الأعداد (C4)، فلا يدخل النظرة
  const people = people0.filter(isCounted);
  if (!people.length) return { success: true, supervisor, ...overviewOf({}) };
  const { items, rows, cohorts } = await collect(people, supervisor, e.id, new Set(capOnly));
  const filters = { cohort: str(b.cohort), org: str(b.org), judge: str(b.judge), kind: OVERVIEW_KINDS[b.kind as keyof typeof OVERVIEW_KINDS] ? b.kind : '' };
  const out = overviewOf({ items, people: rows, cohorts, filters });
  // إعادة الإسناد للمشرف العام وحده، فلا يُعرض زرها لغيره (والخادم يرفضها في overviewAct)
  if (!supervisor) for (const x of out.items) x.actions = x.actions.filter((a: string) => a !== 'reassign');
  return { success: true, supervisor, ...out };
}
const str = (v: unknown) => (typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v : '');

// البنود المعلقة ومحكّم كل مشارك، لمشاركين معروفين: مصدر واحد للنظرة ولمعاينة الإدارة بعين المشرف العام (adminPreviewAs).
// capOnly: من دخل نطاق الخبير العادي بوثيقة يقرّرها وحدها (teamScope)، فلا يُعرض له منه غير وثيقته، ومحكّمه المقرِّر الفعلي كما هو
async function collect(people: any[], supervisor: boolean, expertId: string | null, capOnly: Set<string> = new Set()) {
  const ids = people.map((p) => p.id);
  const sel = (t: string, c: string, st: string[]) => allFor(ids, () => db.from(t).select(c).in('status', st).order('participant_id')).catch(busy);
  // التقييم الختامي المرفوع: للمشرف العام في نطاقه كله، وللخبير العادي ما يقرّره نائبًا (capOnly) وحده، وهو ما يعدّه رأس لوحته
  // (team_finals في xp.reviews)، فيحبس الرأس والنظرة الشيء نفسه (المرحلة 2، الفرق الثاني). قبل الجدول أو تعذّره: لا شيء ولا تسقط النظرة
  const finIds = supervisor ? ids : ids.filter((id) => capOnly.has(id));
  const [adv, subs, caps, cycles, peers, consults, cohorts, updates, reopens, finals] = await Promise.all([
    resolveAdvisors(people),
    sel('model_submissions', 'id, participant_id, submitted_at, review_owner, learning_models(key, title_ar)', ['submitted']),
    sel('capstones', 'participant_id, submitted_at', ['submitted']),
    sel('feedback_cycles', 'id, participant_id, submitted_at', ['approval']),
    sel('peer_requests', 'id, participant_id, status, created_at, updated_at', ['open', 'answered']),
    sel('expert_requests', 'id, participant_id, role, status, expert_id, created_at', ['open', 'offered', 'unmatched']),
    db.from('cohorts').select('id, name').then((r: any) => (r.error ? busy() : r.data || [])),
    // تحديث الوثيقة المعتمدة المرسل للقرار (pending_update.sent_at): قبل الإرسال يحرّره المشارك فلا ينتظر أحدًا.
    // قبل ترحيل العمود يُقرأ فارغًا، فلا تسقط النظرة
    allFor(ids, () => db.from('capstones').select('participant_id, pending_update').eq('status', 'approved').not('pending_update', 'is', null).order('participant_id')).catch(() => []),
    // طلب تعديل البطاقة المعتمدة المعلّق (طلبات إعادة الفتح، المرحلة ب). قبل الترحيل لا جدول، فلا تسقط النظرة
    allFor(ids, () => db.from('card_reopen_requests').select('participant_id, created_at').eq('status', 'pending').order('participant_id')).catch(() => []),
    finIds.length ? allFor(finIds, () => db.from('final_evaluations').select('participant_id, submitted_at').eq('status', 'pending').order('participant_id')).catch(() => []) : Promise.resolve([]),
  ]);
  const items0 = [
    ...subs.map((s: any) => ({ kind: isGateModel(s.learning_models?.key) ? 'model_gate' : 'model', id: s.id, participant_id: s.participant_id, at: s.submitted_at, sub: s.learning_models?.title_ar || '', review_owner: s.review_owner || null })),
    ...caps.map((c: any) => ({ kind: 'capstone', id: c.participant_id, participant_id: c.participant_id, at: c.submitted_at })),
    ...(updates as any[]).filter((c: any) => c.pending_update?.sent_at).map((c: any) => ({ kind: 'core_update', id: c.participant_id, participant_id: c.participant_id, at: c.pending_update.sent_at })),
    ...(reopens as any[]).map((r: any) => ({ kind: 'card_reopen', id: r.participant_id, participant_id: r.participant_id, at: r.created_at })),
    ...(finals as any[]).map((r: any) => ({ kind: 'final', id: r.participant_id, participant_id: r.participant_id, at: r.submitted_at })),
    ...cycles.map((c: any) => ({ kind: 'f360', id: c.id, participant_id: c.participant_id, at: c.submitted_at })),
    ...peers.map((r: any) => ({ kind: 'guidance', id: r.id, participant_id: r.participant_id, at: r.status === 'answered' ? r.updated_at : r.created_at, sub: r.status === 'answered' ? 'إجابة تنتظر التأكيد' : 'بلا إجابة بعد' })),
    // الاستشارة شأن بين المشارك وخبيرها: الخبير العادي يرى ما عُرض عليه هو وحده
    ...consults.filter((r: any) => supervisor || r.expert_id === expertId).map((r: any) => ({ kind: 'consultation', id: r.id, participant_id: r.participant_id, at: r.created_at, reviewer_id: r.status === 'unmatched' ? null : r.expert_id || null, sub: r.status === 'unmatched' ? 'بلا خبير مطابق' : r.status === 'offered' ? 'معروض على خبير' : 'يبحث عن خبير' })),
  ];
  const items = capOnly.size ? items0.filter((x: any) => x.kind === 'capstone' || x.kind === 'core_update' || x.kind === 'card_reopen' || x.kind === 'final' || !capOnly.has(x.participant_id)) : items0;
  const rows = people.map((p: any) => {
    const a: any = (adv as Map<string, any>).get(p.id);
    return { id: p.id, name: p.full_name, cohort_id: a?.cohort_id || null, org_id: p.organization_id || null, org: p.organization_name || '',
      judge_id: a?.expert?.id || null, judge: a?.expert ? (a.expert.via === 'fallback' ? SUPERVISOR_ROLE_AR : a.expert.full_name || '') : '',
      // تحت إشراف المشرف العام بلا مستشار: يدخل «للعلم» بعدده (countsOf)
      judge_fallback: a?.expert?.via === 'fallback' };
  });
  return { items, rows, cohorts };
}

// طابور الخبراء للإدارة (تصور لوحة الإدارة 2026-12-14، المرحلة 4): البنود المعلقة ومحكّم كل مشارك بعين المشرف العام على
// النطاق كله (collect نفسه)، فيعدّها backlogOf (expert-counts.js) لكل محكّم بالأقسام والمهل نفسها. قراءة فقط
export async function backlogSource() {
  const cols = 'id, full_name, organization_id, organization_name, is_demo, is_test';
  const people = ((await all((f, t) => listed(db.from('participants').select(cols)).order('id').range(f, t)).catch(busy)) as any[]).filter(isCounted);
  if (!people.length) return { items: [] as any[], rows: [] as any[] };
  const { items, rows } = await collect(people, true, null);
  return { items, rows };
}

// ما يراه المشرف العام عن مشارك واحد في نظرته، بلا حساب خبير ولا جلسة (المرحلة 3 من مستوى الحساب التجريبي).
// قراءة فقط بالاستعلامات نفسها، والتسجيل باسم المدير عند من يستدعيها
export async function participantView(pid: string) {
  const cols = 'id, full_name, organization_id, organization_name, is_demo, is_test';
  const people0 = (await allFor([pid], () => listed(db.from('participants').select(cols)).order('id'), 'id').catch(busy)) as any[];
  const people = people0.filter(isCounted);
  if (!people.length) return { listed: false, items: [], judge: '' };
  const { items, rows, cohorts } = await collect(people, true, null);
  const out = overviewOf({ items, people: rows, cohorts });
  return { listed: true, items: out.items, judge: rows[0]?.judge || '' };
}

const decisionWord = (b: Body) => {
  const word = String((b.decision ?? b.action) || '');
  return Object.hasOwn(OVERVIEW_ACTION_AR, word) ? word : '';
};
// التصرف المباشر من النظرة. الخبير العادي: الإجراءات القائمة بصلاحيتها (محكّم المشارك وحده). المشرف العام: بصفته على أي بند
export async function overviewAct(e: any, b: Body) {
  if (!journeyApproved(e)) throw new Fail('ليس لك هذا الإجراء', 403, 'forbidden');
  const sup = (await supervisorId(e)) === e.id;
  // القرار في حقل decision (action اسم الفعل في غلاف الطلب). الاسم السابق يُقبل من عميل أقدم حين يكون كلمة قرار معروفة وحدها
  const kind = String(b.kind || ''), action = decisionWord(b);
  const def = (OVERVIEW_KINDS as Record<string, any>)[kind];
  if (!def || !def.actions.includes(action)) throw new Fail('إجراء غير متاح لهذا البند');
  const note = String(b.note || '').trim().slice(0, 3000);
  if (action === 'return' && note.length < 5) throw new Fail('اكتب ملاحظتك ليعرف المشارك ما يعدّله');
  const id = String(b.id || '');
  const mark = (entity: string, ref: string, extra: Record<string, unknown> = {}) =>
    audit('system', `expert:${e.email}`, `supervisor.${kind}.${action}`, entity, ref, null, { as: SUPERVISOR_ROLE_AR, ...extra });
  if (kind === 'model' || kind === 'model_gate') {
    const body = { id, status: action === 'approve' ? 'reviewed' : 'returned', feedback: note || null };
    if (action === 'reassign') {
      if (!sup) throw new Fail('إعادة الإسناد للمشرف العام', 403, 'forbidden');
      const { data: s, error } = await db.from('model_submissions').update({ review_owner: 'team' }).eq('id', id).eq('status', 'submitted').select('id, participant_id, model_id').maybeSingle();
      if (error) throw new Fail('تعذّر حفظ الإسناد الآن، حاول بعد قليل', 503, 'busy');
      if (!s) throw new Fail('البطاقة ليست بانتظار المراجعة', 409);
      await resolveNotes(`model:${(s as any).participant_id}:${(s as any).model_id}`);
      await mark('model_submissions', id, { to: 'team' });
      return { success: true, reassigned: true };
    }
    if (!sup) return advisorReview(e, body);
    const { data: s } = await db.from('model_submissions').select('id, status').eq('id', id).maybeSingle();
    if ((s as any)?.status !== 'submitted') throw new Fail('التسليم ليس بانتظار المراجعة', 409);
    const out = await reviewSubmissionBy(e.email, 'system', body, 'supervisor');
    await mark('model_submissions', id);
    return out;
  }
  if (kind === 'capstone') {
    const body = { participant_id: id, decision: 'return', note };
    if (!sup) return capstoneReview(e, body);
    const { adminReview } = await import('./capstone.ts');
    await adminReview({ email: e.email, id: e.id } as any, body, 'system', 'supervisor', { lean: true });
    await mark('capstones', id);
    return { success: true };
  }
  if (kind === 'f360') {
    const { advisorDecide } = await import('./feedback360.ts');
    const body = { cycle_id: id, decision: action === 'return' ? 'return' : 'approve', note };
    const out = await advisorDecide(e, body, sup);
    if (sup) await mark('feedback_cycles', id);
    return out;
  }
  if (kind === 'consultation') {
    if (!sup) throw new Fail('إعادة الإسناد للمشرف العام', 403, 'forbidden');
    if (note.length < 3) throw new Fail('اكتب سبب تغيير الخبير');
    const { reassignBy } = await import('./experts.ts');
    const out = await reassignBy('system', `expert:${e.email}`, { id, expert_id: b.expert_id, reason: note });
    await mark('expert_requests', id, { expert_id: String(b.expert_id || '') });
    return out;
  }
  throw new Fail('إجراء غير متاح لهذا البند');
}

// خيارات إعادة إسناد الاستشارة للمشرف العام: المصدر نفسه الذي تقرأ منه الإدارة (adminReassignOptions)
export async function reassignOptions(e: any, b: Body) {
  if ((await supervisorId(e)) !== e.id) throw new Fail('إعادة الإسناد للمشرف العام', 403, 'forbidden');
  const { adminReassignOptions } = await import('./experts.ts');
  return adminReassignOptions({ email: e.email } as any, b);
}
