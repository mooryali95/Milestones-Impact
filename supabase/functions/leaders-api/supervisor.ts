// ════════════════════════════════════════════════════════════════
// «نظرة المشرف» (قرار المالك 2026-11-30): كل ما ينتظر قرارًا، من بوابة الخبير
// ════════════════════════════════════════════════════════════════
// المشرف العام (fallback_advisor المعتمد) يرى كل المشاركين المعروضين، والخبير العادي مشاركيه وحدهم (myParticipantIds).
// المحكّم والدفعة من resolveAdvisors نفسه (مصدر advisorOf)، والمهل من OVERVIEW_KINDS (supervisor-view.js)،
// فلا تُحسب صلاحية ولا مهلة مرتين. الخصوصية: الخبير العادي لا يرى من الاستشارات إلا المعروضة عليه هو.
// النطاق من دالة واحدة (scopeOf ثم collect): القائمة وقراءة البند (overviewItem) والتصرف والتذكير، فلا يُفتح ما لا تعرضه القائمة.
// التصرف المباشر (overviewAct): المشرف العام بصفته، والأثر «supervisor.*» بصفة «المشرف العام»؛ والخبير العادي يمر
// بالإجراءات القائمة بصلاحيتها هي (xp.review، xp.capstone-review، xp.f360-decide).
import { all, allFor, audit, db, Fail, resolveNotes } from './core.ts';
import { myParticipantIds, resolveAdvisors, review as advisorReview, reviewBulk as advisorBulk, capstoneReview, submissionForScope, teamScope } from './advisor.ts';
import { reviewBulkBy, reviewSubmissionBy } from './admin.ts';
import { refuseOwn } from './own-work.ts';
import { fallbackAdvisorId, fallbackExpert } from './fallback-advisor.ts';
import { isCounted, listed } from './counting.ts';
import { journeyApproved } from './logic.js';
import { blindContent, blindReviewDoc, hideDocLevels } from './blind-doc.js';
import { isLevelHidden } from './level-view.ts';
import { features } from './features.ts';
import { finalEditors } from './final.js';
import { FINAL_GATE_COLS, finalsAwaiting } from './final-await.ts';
import { personScopes, stampScope } from './person-scope.ts';
import { editedBy } from './ownership.js';
import { isGateModel } from './model-review.js';
import { questionForScope, rootsOf } from './book-notes.ts';
import { claimOpen, claimRows, withClaim } from './audit-claim.ts';
import { OVERVIEW_ACTION_AR, OVERVIEW_KINDS, overviewItems, overviewOf, REMIND_ACTION, REMIND_FAILED_ACTION, REMIND_LIMIT, REMIND_WINDOW_MS, remindable, slimPeople, SUPERVISOR_ROLE_AR } from './supervisor-view.js';
import { expertRoleAr, XP_SUP_AR } from './labels.js';

type Body = Record<string, any>;
const BUSY = 'تعذّر قراءة نظرة المشرف الآن، حاول بعد قليل';
const busy = () => { throw new Fail(BUSY, 503, 'busy'); };

// صفة المشرف العام: المشرف الافتراضي المضبوط (fallback_advisor) وهو معتمد في الرحلة
/** هل هذا الخبير المشرف العام؟ (xp.dashboard الكاملة والخفيفة). تعذّر القراءة null: مجهول، فتُبقي الواجهة ما عرفته */
export const isSupervisor = async (e: any): Promise<boolean | null> => { try { return (await supervisorId(e)) === e.id; } catch { return null; } };
const supervisorId = async (e: any) => (journeyApproved(e) ? await fallbackAdvisorId() : null);

// نطاق النظرة: من يراه صاحبها من المشاركين المعروضين. pid: مشارك واحد من النطاق نفسه (قراءة بند أو تصرف فيه)
// journey-guard: صفة صاحبها يفحصها كل مستدعٍ قبلها (overview، وonlySupervisor، وoverviewAct)
async function scopeOf(e: any, pid: string | null = null) {
  const supervisor = (await supervisorId(e)) === e.id;
  const cols = 'id, full_name, organization_id, organization_name, is_demo, is_test';
  const own = supervisor ? null : await myParticipantIds(e.id);
  // وثيقة المبادرة بنطاق من يقرّرها (بوابة القرار، teamScope): ما يقرّره في فريق دفعة مفعّل وليس من مشاركيه (النائب المعتمد)
  // يدخل نظرته بالوثيقة وحدها، والتصرف فيها (overviewAct -> capstoneReview) بالبوابة نفسها. الفريق مطفأ: لا زيادة
  // تعذّر قراءة الفريق لا يُسقط النظرة: يعود إلى نطاق المستشار وحده، فلا يتسع نطاق
  const capOnly = own ? (await teamScope(e, own).catch((err) => { console.error('teamScope', err?.message ?? err); return { decide: [] as string[] }; })).decide : [];
  const scope = own ? [...own, ...capOnly] : pid ? [pid] : null;
  const people0 = (scope
    ? scope.length ? await allFor(scope, () => listed(db.from('participants').select(cols)).order('id'), 'id').catch(busy) : []
    : await all((f, t) => listed(db.from('participants').select(cols)).order('id').range(f, t)).catch(busy)) as any[];
  // حساب الاختبار يُعرض في صندوقه ولا يدخل الأعداد (C4)، فلا يدخل النظرة
  return { supervisor, people: people0.filter((p) => isCounted(p) && (!pid || p.id === pid)), capOnly: new Set(capOnly) };
}

export async function overview(e: any, b: Body = {}) {
  if (!journeyApproved(e)) return { success: true, supervisor: false, ...overviewOf({}) };
  const { supervisor, people, capOnly } = await scopeOf(e);
  if (!people.length) return { success: true, supervisor, ...overviewOf({}) };
  const { items, rows, cohorts } = await collect(people, supervisor, e, capOnly);
  const filters = { cohort: str(b.cohort), org: str(b.org), judge: str(b.judge), kind: OVERVIEW_KINDS[b.kind as keyof typeof OVERVIEW_KINDS] ? b.kind : '' };
  // صاحب البند في سلّم الملكية كما يراه صندوق الإدارة: بلا مشرف معتمد يصعد إليها لا إلى أحد غائب (review-owners.ts)
  const covered = supervisor || !!(await fallbackExpert().catch(() => null));
  const out = overviewOf({ items, people: rows, cohorts, filters, supervisor: covered });
  // إعادة الإسناد للمشرف العام وحده، فلا يُعرض زرها لغيره (والخادم يرفضها في overviewAct)
  if (!supervisor) for (const x of out.items) x.actions = x.actions.filter((a: string) => a !== 'reassign');
  if (!supervisor) return { success: true, supervisor, ...out };
  // للمشرف العام: صفوف المشاركين بمعرّفاتها وحدها (التصفية عند العميل بلا طلب)، ومتى ذُكّر كل مراجع آخر مرة
  const sent = await lastReminds(out.judges.map((j: any) => j.id).filter(Boolean));
  return { success: true, supervisor, me: e.id, ...out, judges: out.judges.map((j: any) => ({ ...j, reminded_at: sent.get(j.id) || null })), people: slimPeople(rows) };
}
const str = (v: unknown) => (typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v : '');

// البنود المعلقة ومحكّم كل مشارك، لمشاركين معروفين: مصدر واحد للنظرة ولمعاينة الإدارة بعين المشرف العام (adminPreviewAs).
// capOnly: من دخل نطاق الخبير العادي بوثيقة يقرّرها وحدها (teamScope)، فلا يُعرض له منه غير وثيقته، ومحكّمه المقرِّر الفعلي كما هو
async function collect(people: any[], supervisor: boolean, viewer: { id: string; email?: string | null } | null, capOnly: Set<string> = new Set()) {
  const expertId = viewer?.id ?? null;
  const ids = people.map((p) => p.id);
  const sel = (t: string, c: string, st: string[]) => allFor(ids, () => db.from(t).select(c).in('status', st).order('participant_id')).catch(busy);
  // التقييم الختامي المرفوع: للنطاق كله، وللخبير العادي ما ينتظر قراره وحده (finalsAwaiting)، وهو ما يعدّه رأس لوحته (team_finals في
  // xp.reviews: مستشارًا ونائبًا)، فيحبس الرأس والنظرة الشيء نفسه (المرحلة 2، الفرق الثاني). قبل الجدول أو تعذّره: لا شيء ولا تسقط النظرة
  const finIds = ids;
  const [adv, subs, caps, cycles, peers, consults, cohorts, updates, reopens, finals, sup, where, asks] = await Promise.all([
    resolveAdvisors(people),
    sel('model_submissions', 'id, participant_id, submitted_at, review_owner, learning_models(key, title_ar)', ['submitted']),
    sel('capstones', 'participant_id, submitted_at', ['submitted']),
    // قوائم 360 مجمدة ما دامت ميزتها مطفأة، فلا تنتظر أحدًا (القاعدة نفسها في admin.inbox وf360For)
    features().then((f) => (f.f360 ? sel('feedback_cycles', 'id, participant_id, submitted_at', ['approval']) : [])),
    sel('peer_requests', 'id, participant_id, status, created_at, updated_at', ['open', 'answered']),
    sel('expert_requests', 'id, participant_id, role, status, expert_id, created_at', ['open', 'offered', 'unmatched']),
    db.from('cohorts').select('id, name').then((r: any) => (r.error ? busy() : r.data || [])),
    // تحديث الوثيقة المعتمدة المرسل للقرار (pending_update.sent_at): قبل الإرسال يحرّره المشارك فلا ينتظر أحدًا.
    // قبل ترحيل العمود يُقرأ فارغًا، فلا تسقط النظرة
    allFor(ids, () => db.from('capstones').select('participant_id, pending_update').eq('status', 'approved').not('pending_update', 'is', null).order('participant_id')).catch(() => []),
    // طلب تعديل البطاقة المعتمدة المعلّق (طلبات إعادة الفتح، المرحلة ب). قبل الترحيل لا جدول، فلا تسقط النظرة
    allFor(ids, () => db.from('card_reopen_requests').select('participant_id, created_at').eq('status', 'pending').order('participant_id')).catch(() => []),
    finIds.length ? allFor(finIds, () => db.from('final_evaluations').select(supervisor ? 'participant_id, submitted_at, submitted_by, adjust' : FINAL_GATE_COLS).eq('status', 'pending').order('participant_id'))
      .then((r: any[]) => (supervisor || !viewer ? r : finalsAwaiting(viewer, r, (pid) => (capOnly.has(pid) ? 'deputy_approved' : 'lead')))).catch(() => []) : Promise.resolve([]),
    finIds.length ? fallbackExpert().catch(() => null) : null,
    // جهة كل مشارك ودفعته من المصدر نفسه لصندوق الخبير (person-scope.ts)
    personScopes(ids),
    // سؤاله من الكتاب بانتظار خبيره (book-notes.ts). قبل ترحيله لا جدول، وتعذّره لا يسقط النظرة
    rootsOf(ids, ['open']).catch(() => []),
  ]);
  // من أعدّ الختامي أو عدّله لا يعتمده: مراجع أو مشرف منهم لا يُسمّى صاحبه (editedBy، كصندوق الإدارة)
  const finalHolder = (r: any) => {
    const x = (adv as Map<string, any>).get(r.participant_id)?.expert;
    const by = editedBy(finalEditors(r), { reviewer: x?.email, supervisor: (sup as any)?.email });
    return { ...(by.reviewer ? { reviewer_id: null } : {}), ...(by.supervisor ? { supervisor: false } : {}) };
  };
  const items0 = [
    ...subs.map((s: any) => ({ kind: isGateModel(s.learning_models?.key) ? 'model_gate' : 'model', id: s.id, participant_id: s.participant_id, at: s.submitted_at, sub: s.learning_models?.title_ar || '', review_owner: s.review_owner || null })),
    ...caps.map((c: any) => ({ kind: 'capstone', id: c.participant_id, participant_id: c.participant_id, at: c.submitted_at })),
    ...(updates as any[]).filter((c: any) => c.pending_update?.sent_at).map((c: any) => ({ kind: 'core_update', id: c.participant_id, participant_id: c.participant_id, at: c.pending_update.sent_at })),
    ...(reopens as any[]).map((r: any) => ({ kind: 'card_reopen', id: r.participant_id, participant_id: r.participant_id, at: r.created_at })),
    ...(finals as any[]).map((r: any) => ({ kind: 'final', id: r.participant_id, participant_id: r.participant_id, at: r.submitted_at, ...finalHolder(r) })),
    ...cycles.map((c: any) => ({ kind: 'f360', id: c.id, participant_id: c.participant_id, at: c.submitted_at })),
    ...peers.map((r: any) => ({ kind: 'guidance', id: r.id, participant_id: r.participant_id, at: r.status === 'answered' ? r.updated_at : r.created_at, sub: r.status === 'answered' ? 'إجابة تنتظر التأكيد' : 'بلا إجابة بعد' })),
    ...asks.map((r: any) => ({ kind: 'book_question', id: r.id, participant_id: r.participant_id, at: r.updated_at || r.created_at, sub: r.chapter_title || '' })),
    // الاستشارة شأن بين المشارك وخبيرها: الخبير العادي يرى ما عُرض عليه هو وحده
    ...consults.filter((r: any) => supervisor || r.expert_id === expertId).map((r: any) => ({ kind: 'consultation', id: r.id, participant_id: r.participant_id, at: r.created_at, reviewer_id: r.status === 'unmatched' ? null : r.expert_id || null, sub: r.status === 'unmatched' ? 'بلا خبير مطابق' : r.status === 'offered' ? 'معروض على خبير' : 'يبحث عن خبير' })),
  ];
  const items = capOnly.size ? items0.filter((x: any) => x.kind === 'capstone' || x.kind === 'core_update' || x.kind === 'card_reopen' || x.kind === 'final' || !capOnly.has(x.participant_id)) : items0;
  const rows = people.map((p: any) => {
    const a: any = (adv as Map<string, any>).get(p.id);
    const at = stampScope([{ participant_id: p.id }], where)[0];
    return { id: p.id, name: p.full_name, cohort_id: a?.cohort_id || at.cohort_id || null, cohort_name: at.cohort_name ?? null, org_id: p.organization_id || null, org_name: at.org_name ?? null, org: at.org_name || p.organization_name || '',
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

const isUuid = (s: unknown) => /^[0-9a-f-]{36}$/i.test(String(s || ''));
const decided = () => new Fail(XP_SUP_AR.decided, 409, 'decided');
const outOfScope = () => new Fail(XP_SUP_AR.outOfScope, 403, 'out_of_scope');
const onlySupervisor = async (e: any) => { if (!journeyApproved(e) || (await supervisorId(e)) !== e.id) throw new Fail(XP_SUP_AR.only, 403, 'forbidden'); };
// جدول كل نوع: حيث المعرّف ليس معرّف المشارك نفسه
const KIND_TABLE: Record<string, string> = { model: 'model_submissions', model_gate: 'model_submissions', f360: 'feedback_cycles', guidance: 'peer_requests', book_question: 'book_questions', consultation: 'expert_requests' };
const AUDIT_ENTITY: Record<string, string> = { ...KIND_TABLE, capstone: 'capstones', core_update: 'capstones' };

/** البند نفسه كما تعرضه القائمة: مشاركه في النطاق (scopeOf)، ومعلّق بالنوع نفسه (collect). ما عداه لا يُقرأ ولا يُتصرف فيه */
async function scopedItem(e: any, kind: string, id: string) {
  if (!Object.hasOwn(OVERVIEW_KINDS, kind) || !id || id.length > 64) throw new Fail(XP_SUP_AR.notFound, 404, 'not_found');
  let pid = id;
  if (KIND_TABLE[kind]) {
    const { data, error } = await db.from(KIND_TABLE[kind]).select('participant_id').eq('id', id).maybeSingle();
    if (error) busy();
    if (!data) throw new Fail(XP_SUP_AR.notFound, 404, 'not_found');
    pid = (data as any).participant_id;
  }
  const { supervisor, people, capOnly } = await scopeOf(e, pid);
  if (!supervisor || !people.length) throw outOfScope();
  const { items, rows } = await collect(people, supervisor, e, capOnly);
  const item = overviewItems({ items, people: rows }).find((x: any) => x.kind === kind && x.id === id);
  if (!item) throw decided();
  return item;
}

// محكّم مستقل على مبادرة هذا المشارك (لجنة أو رأي ثانٍ) وليس مراجعه: يقرأ بلا ما يخص تقييم غيره (blind-doc.js) كما في ملفه، ولا يقرّر.
// قاعدة واحدة لكل الأنواع، في القراءة (overviewItem) والتصرف (overviewAct)
const independent = async (e: any, item: any) => item.judge_id !== e.id && isUuid(item.participant_id)
  && (await (await import('./panel-judge.ts')).independentPids(e.id, item.participant_id)).has(item.participant_id);

/** قراءة بند للقرار (المرحلة S1): محتوى ما يُحكم عليه وتاريخه ومهلته ومحكّمه. للمشرف العام في نطاقه وحده، وكل قراءة سطر في سجل
 *  التدقيق يُكتب قبل الرد، وتعذّره يمنعها */
export async function overviewItem(e: any, b: Body) {
  await onlySupervisor(e);
  const kind = String(b.kind || ''), id = String(b.id || '');
  const item: any = await scopedItem(e, kind, id);
  const pid = item.participant_id;
  await audit('system', `expert:${e.email}`, 'supervisor.view', AUDIT_ENTITY[kind] || 'participants', id, null, { kind, participant_id: pid, as: SUPERVISOR_ROLE_AR });
  const mine = item.judge_id === e.id;
  const blind = await independent(e, item);
  const [content, history] = await Promise.all([contentOf(e, kind, id, pid, blind), blind ? [] : historyOf(kind, id)]);
  return { success: true, item: blind ? { ...item, actions: [] } : item, mine, ...(blind ? { blind } : {}), content, history };
}

// journey-guard: اسم الخبير الذي عُرضت عليه الاستشارة للعرض وحده، لا صلاحية منه
async function contentOf(e: any, kind: string, id: string, pid: string, blind: boolean) {
  const submission = async (sid: string) => { const s = await submissionForScope(e, sid); return blind ? blindContent(s) : s; };
  if (kind === 'model' || kind === 'model_gate') return { type: 'submission', submission: await submission(id) };
  if (kind === 'capstone' || kind === 'core_update') {
    const C = await import('./capstone.ts');
    // المشرف العام قد يقرأ دليل المستوى: وثيقته بلا مستوى صاحبها حتى تُحفظ القراءة
    const [raw, unread] = await Promise.all([C.expertDoc(pid), isLevelHidden(pid)]);
    const doc = unread ? hideDocLevels(raw) : raw;
    if (blind) return { type: 'document', blind: true, doc: blindReviewDoc(doc) };
    if (kind === 'core_update') return { type: 'document', doc, core_update: await C.coreUpdateFor(pid, true) };
    const [changes, rubric, card_note, card] = await Promise.all([C.changesFor(pid), C.reviewRubricFor(pid).catch(() => null), C.cardNoteFor(pid, 'submitted').catch(() => null), C.cardStatusFor(pid).catch(() => null)]);
    return { type: 'document', doc, changes, rubric, card_note, card_approval: (card as any)?.state === 'approved' ? card : null };
  }
  if (kind === 'card_reopen') {
    const R = await import('./card-reopen.ts');
    const [{ request }, { card }] = await Promise.all([R.reopenForDecider(pid), R.cardAndDoc(pid)]);
    return { type: 'submission', reason: (request as any)?.reason || '', submission: card ? await submission(card.id) : null };
  }
  if (kind === 'final') {
    if (blind) return { type: 'final', blind: true };
    const { data, error } = await db.from('final_evaluations').select('score, decision').eq('participant_id', pid).eq('status', 'pending').limit(1).maybeSingle();
    if (error) busy();
    const { FINAL_DECISION_AR } = await import('./final.js');
    return { type: 'final', score: (data as any)?.score ?? null, decision_ar: (FINAL_DECISION_AR as Record<string, string>)[(data as any)?.decision] || null };
  }
  if (kind === 'f360') return { type: 'raters', raters: await (await import('./feedback360.ts')).nomineesOf(id) };
  if (kind === 'guidance') return { type: 'guidance', ...(await (await import('./peer.ts')).requestForScope(id)) };
  if (kind === 'book_question') return { type: 'book_question', ...(await questionForScope(id)) };
  // الاستشارة شأن بين المشارك وخبيرها: دورها وحالتها ومن عُرضت عليه، بلا نصها
  const { data: r, error } = await db.from('expert_requests').select('role, status, expert_id, expires_at').eq('id', id).maybeSingle();
  if (error) busy();
  const x = (r as any)?.expert_id ? ((await db.from('experts').select('full_name').eq('id', (r as any).expert_id).maybeSingle()).data as any) : null;
  return { type: 'consultation', role_ar: expertRoleAr((r as any)?.role), expert: x?.full_name || null, expires_at: (r as any)?.status === 'offered' ? (r as any)?.expires_at || null : null };
}

// تاريخ البند من سجل التدقيق القائم: ما سُلّم وأُعيد وأُحيل، بوقته وصفته لا بأسماء أصحابه. تعذّره لا يمنع القراءة
export const HISTORY_ACTIONS: Record<string, string[]> = {
  model_gate: ['submission.review', 'card.reassign', 'supervisor.model_gate.reassign'], model: ['submission.review'],
  capstone: ['capstone.submit', 'capstone.return', 'capstone.withdraw', 'capstone.accept'], core_update: ['capstone.update-request', 'capstone.update-send', 'capstone.update-keep', 'capstone.accept'],
  card_reopen: ['card.reopen-request', 'card.reopen-cancel', 'card.reopen-approve', 'card.reopen-reject'], final: ['final.submit', 'final.return', 'final.withdraw', 'final.reopen'],
  f360: ['f360.submit', 'f360.return'], guidance: ['peer.ask'], book_question: ['book_question.ask', 'book_question.follow', 'book_question.answer'], consultation: ['expert-request.offered', 'expert-request.declined', 'expert-request.expired', 'expert-request.unmatched', 'expert-request.reassign'],
};
async function historyOf(kind: string, id: string) {
  const { data, error } = await db.from('audit_log').select('action, after, created_at').eq('entity_id', id).in('action', HISTORY_ACTIONS[kind] || []).order('created_at', { ascending: false }).limit(8);
  if (error) { console.error('supervisor history:', error.message || error); return []; }
  return ((data || []) as any[]).map((r) => ({ at: r.created_at, what: r.action === 'submission.review' ? `submission.${r.after?.status === 'returned' ? 'returned' : 'reviewed'}` : r.action }));
}

// ── «ذكّره» (المرحلة S3): تذكير المراجع بما تجاوز مهلته عنده، بقالب بريده اليومي (expertDailyMail) ──
// الحد: REMIND_LIMIT لكل مراجع في REMIND_WINDOW_MS أيًا كان المرسل، من سجل التدقيق نفسه (audit-claim.ts، ومعه التواصل من ملف المشارك)
const remindBusy = () => new Fail(XP_SUP_AR.busy, 503, 'busy');
async function lastReminds(ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!ids.length) return out;
  const list = await claimRows({ action: REMIND_ACTION, released: REMIND_FAILED_ACTION, ids }, remindBusy).catch((err) => { console.error('supervisor reminds:', err?.message || err); return [] as any[]; });
  for (const r of list) if (!out.has(r.entity_id)) out.set(r.entity_id, r.created_at);
  return out;
}
export async function remindReviewer(e: any, b: Body) {
  await onlySupervisor(e);
  const id = String(b.expert_id || '');
  if (!isUuid(id) || id === e.id) throw new Fail(XP_SUP_AR.remindNone, 400, 'none');
  const { people, capOnly } = await scopeOf(e);
  const { items, rows } = await collect(people, true, e, capOnly);
  // optional-exempt: بنود قرار تجاوزت مهلتها عند المراجع، لا عدّ نشاط ولا ورشة
  const late = overviewItems({ items, people: rows }).filter((x: any) => x.judge_id === id && remindable(x)).length;
  if (!late) throw new Fail(XP_SUP_AR.remindNone, 409, 'none');
  const { data: x, error } = await db.from('experts').select('id, full_name, email, status, roles').eq('id', id).maybeSingle();
  if (error) throw new Fail(XP_SUP_AR.busy, 503, 'busy');
  if (!(x as any)?.email || !journeyApproved(x as any)) throw new Fail(XP_SUP_AR.remindNoMail, 409, 'no_mail');
  const claim = { action: REMIND_ACTION, released: REMIND_FAILED_ACTION, actor: `expert:${e.email}`, entityId: id, limit: REMIND_LIMIT, windowMs: REMIND_WINDOW_MS,
    limited: () => new Fail(XP_SUP_AR.remindLimited, 429, 'limited'), busy: remindBusy };
  await claimOpen(claim);
  // متن البريد من نظرة المراجع نفسه (مصدر بريده اليومي، loadDaily)، لا من نطاق المشرف: لا يُذكر له ما ليس عنده
  const [{ expertDailyMail }, { countsOf }, { sendMail }, own] = await Promise.all([import('./expert-daily.ts'), import('./expert-counts.js'), import('./core.ts'), overview(x, {}) as Promise<any>]);
  const supervised = own.fyi_by?.supervised || 0;
  const html = expertDailyMail({ expert: x as any, items: own.items, supervised }, countsOf(own.items, { supervised }), null, { footnote: XP_SUP_AR.remindFootnote });
  const row = await withClaim({ ...claim, entity: 'experts', after: { as: SUPERVISOR_ROLE_AR, late }, unlogged: () => new Fail(XP_SUP_AR.busy, 500, 'audit_failed') },
    (c) => sendMail((x as any).email, XP_SUP_AR.remindSubject(late), html, [],
      { category: 'expert_work', kind: 'notify', ref: `supervisor-remind:${c.id}`, recipient: { kind: 'expert', id } }));
  return { success: true, reminded_at: row.created_at || new Date().toISOString(), message: XP_SUP_AR.reminded };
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
  // المشرف العام يتصرف في بنود نطاقه وحدها، والبند من النوع المذكور فعلًا (نموذج القراءة لا يُعتمد باسم البطاقة)
  const scoped = sup ? await scopedItem(e, kind, id) : null;
  if (scoped && await independent(e, scoped)) throw new Fail(XP_SUP_AR.independent, 403, 'independent');
  const mark = (entity: string, ref: string, extra: Record<string, unknown> = {}) =>
    audit('system', `expert:${e.email}`, `supervisor.${kind}.${action}`, entity, ref, null, { as: SUPERVISOR_ROLE_AR, ...extra });
  if (kind === 'model') {
    // «علّمه مقروءًا»: وقت القراءة وحده، بلا ملاحظة ولا تقدير ولا بريد (reviewBulkBy يتخطى البطاقة)
    if (!sup) {
      const { data: s } = await db.from('model_submissions').select('id, participant_id').eq('id', id).maybeSingle();
      return advisorBulk(e, { participant_id: (s as any)?.participant_id, ids: [id] });
    }
    await refuseOwn(e.email, scoped!.participant_id);
    const out: any = await reviewBulkBy(e.email, 'system', scoped!.participant_id, [id]);
    if (!out.marked) throw decided();
    await mark('model_submissions', id);
    return { success: true, read: true };
  }
  if (kind === 'model_gate') {
    const rating = Number(b.rating) || null;
    const body = { id, status: action === 'approve' ? 'reviewed' : 'returned', feedback: note || null, ...(rating ? { rating } : {}) };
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
    await refuseOwn(e.email, scoped!.participant_id);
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
  await scopedItem(e, 'consultation', String(b.id || ''));
  return adminReassignOptions({ email: e.email } as any, b);
}
