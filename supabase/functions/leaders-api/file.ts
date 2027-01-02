// ════════════════════════════════════════════════════════════════
// ملف المشارك من مصدر واحد (المرحلة 9): للإدارة من اللوحة، وللخبير من بوابته
// ════════════════════════════════════════════════════════════════
// participantFile يبني على admin.participant نفسه (mePayload وما حوله) ويضيف ما ينقص الصفحة الواحدة:
// الدفعة والفريق، الجلسات والطلبات، طلبات الأقران، التقييم الختامي، وسطر «المطلوب منك الآن».
// الخبير يرى مشاركي الدفعات التي هو مستشارها (كامل الصلاحية: الختامي والمعالم والقاعة)، ومن أُسند
// إليه بطلب خدمة مقبول (قراءة الملف فقط). ما لا يحق له لا يُرسل أصلًا.
import { freshScope, withBatchedReads } from './batch-reads.ts';
import { sprintReviewNeed, sprintReviewOpen } from './sprint.js';
import { lastWorkAt } from './cohort-times.ts';
import { orgView } from './org-journey.js';
import { riyadhDay } from './labels.js';
import { draftHidden } from './chapter-phase.js';
import { blindJudgeDoc, blindReviewDoc, blindSubmission, hideDocLevels, hideFinalExam } from './blind-doc.js';
import { hideSprintCount, hideSprintMilestones, hideTrainingCount } from './sprint-veil.js';
import { hiddenIds, isLevelHidden, orgRowOf, proofToRead, provisionalSet } from './level-view.ts';
import { blindNamesFor, isBlindKey, pidOfKey } from './blind-name.ts';
import { blindScope, independentPids } from './panel-judge.ts';
import { FINAL_GATE_COLS, gateFinals, type SignRole } from './final-await.ts';
import { BLIND_AR, PANEL_AR, PROVISIONAL_STATUS_AR } from './labels.js';
import { capstoneRowOf } from './capstone-row.ts';
import * as CM from './commitments.ts';
import { allFor, audit, db, Fail, must } from './core.ts';
import { awaitingFor, confirmRater, managerItemsFor } from './impact.ts';
import { participant as adminParticipant, answersReview, journeyFile } from './admin.ts';
import type { Actor } from './admin.ts';
import { advisorCohorts, guidedScope, myParticipantIds, prevNoteOf, teamScope, withPrevious } from './advisor.ts';
import * as F from './final.ts';
import { staffJourneyItems, annexesFor, assessBaseline, eachLimit, FACTS_CONCURRENCY, cardNoteFor, cardStatusFor, changeRequestPanel, changesFor, compareFor, coreUpdateFor, docJourneyFor, expertDoc, reviewRoundFor, reviewRubricFor, selfAssessmentFor, sponsorEndorseFor, versionDocFor } from './capstone.ts';
import { docTicket, pdfTicket } from './pdf-ticket.ts';
import { docFingerprint } from './doc-quality.js';
import { capstoneStage } from './capstone-stage.js';
import * as H from './hall.ts';
import { previousInitiatives } from './initiative-archive.ts';
import { capstoneSettingsOf, participantMilestone } from './programs.ts';
import { finalScoreView } from './capstone-path.js';
import { cohortStartById, fieldsAsAsked, journeyFor, rosterPayload } from './participant.ts';
import { access as payAccess, ITEMS } from './payments.ts';
import { coordPermsOf, coordSees, coordTemplate, COORD_TEMPLATE_AR, supervisorSees } from './preview-roles.js';
import { participantView as supervisorView } from './supervisor.ts';
import { guideCounts } from './guide.ts';
import { forParticipant as peerFor, hallTeams } from './peer.ts';
import { expertQueue, finalAwaitsViewer, IDLE_DAYS, idleDaysOf, needsFor, pickRoster } from './peer.js';
import { delayOf, milestoneSummary } from './milestones.js';
import { firstName, HALL_TEAM_AR } from './hall.js';
import { approvalOf, journeyApproved, PLACEMENT_COLS, trackKey } from './logic.js';
import { currentStages, nothingAtHand, stageNow } from './journey-map.js';
import { withoutAnswers } from './journey-scope.js';
import { initiativeOf, waitingCounts, whereNow } from './now.js';
import { personScopes, scopeFlag, stampScope } from './person-scope.ts';
import * as OB from './observations.ts';
import { advisorSeesInitiatives } from './participants-export.js';
import { requireVisible, visibilityOfCohort, visibilityOfOrg, visibilityOfParticipant } from './visibility.ts';
import { cursorAuditId, flagsOf, fullTimelineOf, parseTimelineCursor, TIMELINE_PAGE, TIMELINE_TYPES, timelineOf } from './observations.js';
import { EXPERT_REQUEST_STATUS, expertRoleAr as roleAr, SUBMISSION_STATUS_ADMIN } from './labels.js';
import { isCounted, listed } from './counting.ts';
import { finalReturns } from './past-returns.ts';
import { employerOf } from './countries.js';
import { lastActivityAt } from './cohort-map.js';
import { orgShared } from './org-share.js';
import { isGateModel } from './model-review.js';

type Body = Record<string, any>;
const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/.test(String(v || ''));

// ما يسبق الملف لكل جمهور: الفريق، وجلسات التوجيه وطلبات الخبراء، وطلبات الأقران، والتقييم الختامي
async function around(p: any, cohortId: string | null, viewer: { email: string } | null, audience: 'admin' | 'expert' = 'expert') {
  // فريق القاعة في رأس ملف الخبير ما دامت القاعة ظاهرة (features.hall)، كما يراه المشارك في طلباته. والمدير يراه ليبنيها
  const [team, sessions, reqs, peer, fe, teams] = await Promise.all([
    cohortId ? db.from('cohort_roles').select('team').eq('cohort_id', cohortId).eq('participant_id', p.id).maybeSingle() : Promise.resolve({ data: null }),
    db.from('coaching_sessions').select('id, status, starts_at, ends_at, expert_id, experts(full_name)').eq('participant_id', p.id).order('starts_at', { ascending: false }).limit(50),
    db.from('expert_requests').select('id, role, dimension, status, accepted_at, created_at, experts(full_name)').eq('participant_id', p.id).order('created_at', { ascending: false }).limit(50),
    peerFor(p.id, audience === 'admin' ? true : undefined),
    F.get({ participant_id: p.id }, viewer ? { ...viewer, ...(audience === 'expert' ? { actor: 'system' } : {}) } : undefined).catch(() => null),
    audience === 'admin' ? true : hallTeams(),
  ]);
  const t = teams ? team.data?.team || null : null;
  return {
    team: t, team_ar: t ? (HALL_TEAM_AR as Record<string, string>)[t] : null,
    sessions: (sessions.data || []).map((s: any) => ({ id: s.id, status: s.status, starts_at: s.starts_at, ends_at: s.ends_at, expert: s.experts?.full_name || null })),
    expert_requests: (reqs.data || []).map((r: any) => ({ id: r.id, role: r.role, role_ar: roleAr(r.role), dimension: r.dimension, status: r.status, status_ar: (EXPERT_REQUEST_STATUS as Record<string, string>)[r.status] || r.status, expert: r.experts?.full_name || null, at: r.accepted_at || r.created_at })),
    peer,
    final: fe && (fe as any).success ? { live: (fe as any).live, record: (fe as any).record, frozen: (fe as any).frozen, approval: (fe as any).approval, vote_block: (fe as any).vote_block, program: (fe as any).program, current_version: (fe as any).current_version,
      // بلا مشاهد معروف لا يُقال للخبير شيء: صياغة السبب بحسب من يقرأ (docHoldAr)
      doc_hold: audience === 'admin' || viewer ? (fe as any).doc_hold ?? null : null } : null,
  };
}

// ما كان غائبًا عن الملف: وثيقة المبادرة، ودورات تقييم 360، وحضور الورش. قراءة فقط، وتعذّر جدول لا يُسقط الملف
async function moreFor(pid: string) {
  const [cap, f360, att, reqs, previous] = await Promise.all([
    db.from('capstones').select('id, status, readiness, revisions, review_note, submitted_at, updated_at').eq('participant_id', pid).maybeSingle(),
    db.from('feedback_cycles').select('wave, status, opens_at, closes_at, released_at').eq('participant_id', pid).order('created_at'),
    db.from('workshop_attendance').select('checked_in_at, method, workshop_sessions(title_ar, starts_at)').eq('participant_id', pid).order('checked_in_at', { ascending: false }).limit(50),
    // حالات المتطلبات المعلقة لـ«أين هو الآن» (now.js)، بالمصدر نفسه الذي تقرؤه قائمة المشاركين
    db.from('participant_requirements').select('status').eq('participant_id', pid).in('status', ['submitted', 'returned']),
    // مبادراته في برامج سابقة (initiative-archive.ts)
    previousInitiatives(pid).catch((e) => { console.error('previous initiatives:', (e as Error)?.message || e); return []; }),
  ]);
  return {
    requirement_states: reqs.error ? [] : reqs.data || [],
    capstone: cap.error ? null : cap.data || null,
    previous_initiatives: previous,
    feedback360: f360.error ? [] : f360.data || [],
    attendance: att.error ? [] : (att.data || []).map((x: any) => ({ at: x.checked_in_at, method: x.method, title: x.workshop_sessions?.title_ar || null, starts_at: x.workshop_sessions?.starts_at || null })),
  };
}

// «عاين بعين…»: ما يصل مستشار الدفعة أو الخبير المسند عن هذا المشارك بمفاتيح الرؤية النافذة الآن. لا حساب خبير
// ولا جلسة: الحمولة تُبنى بالدالة نفسها (participantFile) ويُختصر منها ما يُرى وما حُجب، ويُسجَّل الفتح باسم المدير.
export async function adminPreviewAs(a: { email: string }, b: Body) {
  const id = String(b.participant_id || '');
  if (!isUuid(id)) throw new Fail('بيانات ناقصة');
  if (b.as === 'coordinator' || b.as === 'supervisor') return previewRole(a, id, b);
  const advisor = b.as !== 'assigned';
  const f: any = await participantFile(id, 'expert', { advisor });
  await audit('admin', a.email, 'admin.preview-as', 'participants', id, null, { as: advisor ? 'advisor' : 'assigned' });
  const has = (v: any) => (Array.isArray(v) ? v.length > 0 : v != null && v !== '');
  return {
    success: true, as: advisor ? 'advisor' : 'assigned', name: f.participant.full_name, can: f.can,
    sees: [
      { label: 'وسائل التواصل', visible: has(f.participant.email) || has(f.participant.phone), value: f.participant.email || null },
      { label: 'المستويات ونتيجة القياس', visible: !!f.profile, value: null },
      { label: 'تعليل الإدارة لتعديل المستوى', visible: !!(f.profile?.dimensions || []).some((d: any) => d.note), value: null },
      { label: 'النماذج واختبارات الكتاب', visible: has(f.models) || has(f.book), value: null },
      { label: 'التقييم المستمر', visible: !!f.continuous, value: null },
      { label: 'التقييم الختامي', visible: !!f.final, value: f.final?.record && 'votes' in (f.final.record || {}) ? 'كاملًا' : f.final ? 'ملخصًا' : null },
      { label: 'مؤشر الجهد', visible: !!f.effort, value: null },
      { label: 'ملاحظات الملف', visible: has(f.observations), value: has(f.observations) ? `${f.observations.length}` : null },
      { label: 'ملخص الأعلام', visible: has(f.flags), value: null },
    ],
  };
}

// منسق الجهة بقالب صلاحياته، والمشرف العام في نظرته: بدوال الدور نفسها، قراءة فقط، والفتح يُسجَّل باسم المدير
async function previewRole(a: { email: string }, id: string, b: Body) {
  const p: any = must(await db.from('participants').select('*').eq('id', id).maybeSingle());
  if (!p) throw new Fail('المشارك غير موجود', 404);
  let out: any;
  if (b.as === 'coordinator') {
    const template = coordTemplate(b.template);
    const perms = coordPermsOf(template);
    // لوحة المنسق الحقيقية لا تعدّ حساب العرض ولا الاختبار (orgFilter)، فالمعاينة مثلها: لا منسق يراه
    const hasOrg = !!p.organization_id;
    const counted = isCounted(p);
    let row: any = null, vis: any = {};
    if (hasOrg && counted) {
      const [j, lv, v]: any[] = await Promise.all([
        journeyFor(p, { lite: true }),
        db.from('placements').select(PLACEMENT_COLS).eq('participant_id', id).then((r: any) => r.data || []),
        visibilityOfOrg(p.organization_id),
      ]);
      vis = v;
      const view: any = orgView(j, { joined: p.is_demo ? null : p.joined_at || p.created_at || null });
      const now = view ? view.now : stageNow(j.journey || []);
      const { levels: all, provisional } = approvalOf(lv);
      const levels = lv.length && perms.scores && orgShared(p) ? all : null;
      row = orgRowOf({ ...p, ...(provisional ? { level_provisional: true } : {}), progress: view ? view.progress : j.progress, stage: now.stage, stages: now.stages || [], tracks: now.tracks || [], levels }, perms);
    }
    out = { as: 'coordinator', template, template_ar: (COORD_TEMPLATE_AR as Record<string, string>)[template], ...coordSees({ perms, row, vis, consent: orgShared(p), hasOrg, counted }) };
  } else {
    out = { as: 'supervisor', ...supervisorSees(await supervisorView(id)) };
  }
  await audit('admin', a.email, 'admin.preview-as', 'participants', id, null, { as: out.as, ...(out.template ? { template: out.template } : {}) });
  return { success: true, name: p.full_name, ...out };
}

// ملاحظة المستشار على مشارك في دفعته (xp.observation-add)
export async function observationAdd(e: any, b: Body) {
  await requireAdvisorOf(e, String(b.participant_id || ''));
  requireVisible(await visibilityOfParticipant(String(b.participant_id || '')), 'adv_observations_write');
  return OB.advisorAdd({ email: e.email }, b);
}

// تعديل ملاحظة المستشار وحذفها (xp.observation-edit / xp.observation-remove): كاتبها وحده، وهو ما زال مستشار المشارك
// وله مفتاح الكتابة نفسه الذي يضيف به
async function observationGate(e: any, b: Body) {
  const pid = await OB.participantOf(String(b.id || ''));
  await requireAdvisorOf(e, pid);
  requireVisible(await visibilityOfParticipant(pid), 'adv_observations_write');
}
export async function observationEdit(e: any, b: Body) { await observationGate(e, b); return OB.advisorEdit({ email: e.email }, b); }
export async function observationRemove(e: any, b: Body) { await observationGate(e, b); return OB.advisorRemove({ email: e.email }, b); }

// قراءة نموذج مسلّم من ملف المشارك (M4): الحقول بتعريفها والإجابات كاملة، بلا قص. لمستشار الدفعة، وللمسند بمفتاح
// asg_models نفسه الذي يكشف له قائمة النماذج. قراءة فقط: التقييم من «للقراءة»
export async function modelRead(e: any, b: Body) {
  const pid = String(b.participant_id || ''), sid = String(b.submission_id || '');
  if (!isUuid(pid) || !isUuid(sid)) throw new Fail('بيانات ناقصة');
  const scope = await expertScope(e);
  if (!scope.advisor.has(pid) && !scope.assigned.has(pid)) throw new Fail('هذا المشارك ليس من مشاركيك', 403);
  if (!scope.advisor.has(pid)) requireVisible(await visibilityOfParticipant(pid), 'asg_models');
  const got = must(await withPrevious((cols) => db.from('model_submissions').select(`id, status, rating, feedback_ar, answers${cols}, submitted_at, reviewed_at, reviewed_by, learning_models(key, title_ar, dimension, fields, capstone_sort)`)
    .eq('id', sid).eq('participant_id', pid).maybeSingle()), 'تعذّرت قراءة النموذج') as any;
  if (!got) throw new Fail('النموذج غير موجود', 404);
  // المحكّم المستقل يقرأ ما كتبه المشارك وحده، بلا نتيجة المراجعة ولا ملاحظتها السابقة (prev)، حتى تنتهي مهمته
  const s = await blindFor(e, pid) ? blindSubmission(got) : got;
  // مسودة لم تُرسل (المرحلة ب، قرار المالك 2026-12-16): نصها للخبير بمفتاح الرؤية adv_drafts وحده
  if (draftHidden(s, s.learning_models?.capstone_sort != null ? await capstoneRowOf(pid) : null) && (await visibilityOfParticipant(pid).catch(() => null))?.adv_drafts !== true) s.answers = {};
  // الحقول كما سُئل عنها المشارك (fieldsAsAsked، N3)
  const fields = await fieldsAsAsked(pid, s.learning_models, s.answers || {});
  return { success: true, submission: { id: s.id, status: s.status, status_ar: (SUBMISSION_STATUS_ADMIN as Record<string, string>)[s.status], rating: s.rating, feedback_ar: s.feedback_ar || null,
    answers: s.answers || {}, submitted_at: s.submitted_at, reviewed_at: s.reviewed_at, title: s.learning_models?.title_ar || '', fields,
    // cohort_start (N8): تاريخ الأسبوع بجانب رقمه في بطاقة المبادرة وحدها
    // prev: ملاحظة الإعادة السابقة لبطاقة أُعيد تسليمها (prevNoteOf في advisor.ts)، بجانبها لا بعنوان «ملاحظة المراجع»
    ...(s.learning_models?.key === 'initiative-charter' ? { cohort_start: await cohortStartById(pid), ...(prevNoteOf(s, e, fields) ? { prev: prevNoteOf(s, e, fields) } : {}) } : {}) } };
}

// يُحجب الحي (live) قبل تقديم الوثيقة إن أطفأ البرنامج show_final_before_submit، ويبقى سجل التقييم نفسه. وإلا يُعلَّم «جزئي» بما لم يُقس
async function finalGated(final: any, p: any) {
  const [cap, cfg] = await Promise.all([
    db.from('capstones').select('status, submitted_at').eq('participant_id', p.id).maybeSingle().then(
      (r: any) => { if (r.error) console.warn('finalGated: capstone read failed', r.error.message); return r.error ? null : r.data; },
      (err: any) => { console.warn('finalGated: capstone read failed', String(err?.message || err)); return null; }),
    capstoneSettingsOf(p),
  ]);
  const live = final?.live ? finalScoreView(final.live, cap, cfg) : null;
  return { ...final, live, hidden: !!final?.live && !live };
}

// الحي الختامي لأي مستهلك من الإدارة أو المستشار يمر من هنا وحده (قرار المالك 3)
async function finalGatedFor(r0: any, pid: string) {
  if (!r0?.success) return r0;
  const p = (await db.from('participants').select('id, organization_id').eq('id', pid).maybeSingle()).data || { id: pid };
  return finalGated(r0, p);
}
export async function adminFinalGet(a: { email: string }, b: Body) {
  const pid = String(b.participant_id || '');
  const [r, past_returns] = await Promise.all([F.get(b, a).then((x) => finalGatedFor(x, pid)), finalReturns(pid)]);
  return r?.success ? { ...r, past_returns } : r;
}

const finalSummaryOf = (f: any) => f ? { live: { score: f.live?.score ?? null, decision: f.live?.decision ?? null }, record: f.record ? { status: f.record.status } : null } : null;
export async function participantFile(id: string, audience: 'admin' | 'expert', opts: { viewer?: { email: string }; advisor?: boolean; decider?: FinalDecider | null; teamOnly?: boolean; capDecide?: boolean; docSees?: boolean; blind?: boolean } = {}) {
  const base: any = await adminParticipant({ id });
  // المستقل: نتيجة مراجعة كل تسليم تسقط من المصدر، فلا يحملها ما يُشتق منه (ما ينتظر الناظر، القائمة)
  if (opts.blind) base.models = (base.models || []).map(blindSubmission);
  // المستوى المبدئي: لا تقول حالته ولا خطوته «معتمد»، ومن لم تُحفظ قراءة دليله بعد (unread) لا يصل القارئ من نتيجة قياسه شيء
  const [provisional, unread] = await Promise.all([provisionalSet([base.participant.id]).then((x) => x.size > 0), isLevelHidden(base.participant.id)]);
  if (provisional) {
    base.participant = { ...base.participant, level_provisional: true };
    if (base.onboarding?.step === 'done') base.onboarding = { ...base.onboarding, label: PROVISIONAL_STATUS_AR };
  }
  // وعدد سبرنتاته يتبع مستواه: ما لم يُفتح منها يسقط بمعالمه قبل أن يُشتق منهما شيء
  const cut = unread && audience === 'expert' ? hideSprintCount(base.journey) : null;
  if (cut) {
    base.journey = cut.journey;
    base.milestones = hideSprintMilestones(base.milestones, cut.keep);
    base.milestone_summary = milestoneSummary(base.milestones);
    base.pass_checklist = hideTrainingCount(base.pass_checklist);
  }
  const cohort = base.program?.cohort || null;
  const extra = await around(base.participant, cohort?.id || null, opts.viewer || null, audience);
  // التقييم الختامي بإعداد البرنامج (المرحلة 2.5، قرار المالك 3): الدالة نفسها التي تقرؤها وثيقة المبادرة في الإدارة (finalScoreView)
  if (extra.final) extra.final = await finalGated(extra.final, base.participant);
  if (unread && audience === 'expert') extra.final = hideFinalExam(extra.final);
  // وثيقة المبادرة بوابة لمن يراجعها وحده: الإدارة ومستشاره الفعلي (R2، القسم 11). تعذّر قراءتها لا يُسقط الملف
  const reviewer = audience === 'admin' || !!opts.advisor || !!opts.capDecide;
  const capRow: any = reviewer ? await db.from('capstones').select('status, revisions, submitted_at, pending_update').eq('participant_id', base.participant.id).maybeSingle().then((r: any) => (r.error ? null : r.data), () => null) : null;
  // طلب تعديل البطاقة المعتمدة المعلّق (المرحلة ب): لمن يقرّر المبادرة (مستشاره أو من يقرّرها بفريق الدفعة) والإدارة. قبل الترحيل لا جدول
  const deciderView = audience === 'admin' || !!opts.advisor || !!opts.capDecide;
  const reoRow: any = deciderView ? await db.from('card_reopen_requests').select('created_at').eq('participant_id', base.participant.id).eq('status', 'pending').maybeSingle().then((r: any) => (r.error ? null : r.data), () => null) : null;
  // «بانتظارك» إجراءات الناظر وحده (needsFor)، والتأخير مؤشر «عالق» منفصل من تعريفه الواحد (delayOf، H2)
  // من يقرّر الختامي (finalDeciderOf، البوابة نفسها التي يمر بها الصوت): الواجهة تعرض الاعتماد لمن يقبله الخادم وحده.
  // لم يُمرَّر (معاينة الإدارة): صفة المستشار كما كانت. النائب المعتمد يقرّر الختامي ولا يوسَّع له غيره
  const decider = 'decider' in opts ? opts.decider || null : (opts.advisor ? { as: 'lead', role: 'lead', team: false } as FinalDecider : null);
  // ما ينتظر الخبير منه بقاعدة الصندوق نفسها (gateFinals)، فلا يعدّ الملف ما لا يقبل الخادم صوته فيه. تعذّر القراءة: لا يُعدّ
  const rec0: any = extra.final?.record || null;
  const finalRec: any = !rec0 ? null : audience === 'admin' ? { ...rec0, vote_block: extra.final!.vote_block || null }
    : (await gateFinals({ email: opts.viewer?.email || null }, [{ ...rec0, participant_id: base.participant.id }], () => decider?.role ?? null).catch(() => [{ ...rec0, locked: true }]))[0];
  const needs = needsFor({ submissions: base.models || [], milestones: base.milestones || [], final: finalRec, peerAnswers: extra.peer.pending_answers, sessions: [], capstone: capRow, cardReopen: reoRow, viewer: opts.viewer?.email || null });
  const common = { ...extra, needs, stuck: delayOf(base.milestones || []), cohort: cohort ? { id: cohort.id, name: cohort.name, starts_on: cohort.starts_on, ends_on: cohort.ends_on, supervision: cohort.supervision || 'peers_expert', content_release: cohort.content_release ?? null } : null };
  // ملف المشارك الكامل (تصور 2026-11-13): الملاحظات، وما لم يكن يُعرض (المبادرة و360 والحضور)، ثم ملخص الأعلام
  // والخط الزمني مشتقين مما سبق. للإدارة كاملًا، ولمستشار الدفعة بلا سجل التدقيق.
  const observations = await OB.listFor(base.participant.id);
  if (audience === 'admin') {
    const more = await moreFor(base.participant.id);
    // «التوجيه والإرشاد» G3: أعداد بلا نص (guidance_counts). المحادثة نفسها لا تُقرأ هنا أبدًا
    const { requirement_states, ...rest } = more;
    // من اعتمد ومتى في تبويب «الرحلة» وسجل الرحلة (المرحلة 3) للإدارة كاملًا (journeyFile)؛ وفرع الخبير أدناه بنطاقه (journey-scope.js، المرحلة 5).
    // أحداث البطاقة والوثيقة من مسيرة المبادرة نفسها (staffJourneyItems)، وتعذّرها لا يُسقط الملف
    const capItems = await staffJourneyItems(base.participant.id).catch(() => []);
    const { journey, ledger } = await journeyFile(base.participant.id, base, capItems);
    const file = { ...base, journey, journey_ledger: ledger, ...common, ...rest, observations, advisor_reads_notes: !!cohort && (await visibilityOfCohort(cohort.id)).adv_observations_read === true, guidance: await guideCounts(base.participant.id) };
    // «أين هو الآن» (المرحلة 2): أربع حقائق من دالة واحدة تقرؤها قائمة المشاركين أيضًا
    const waiting = waitingCounts({ status: base.participant.status, requirements: requirement_states, models: base.models || [], capstone: rest.capstone });
    const now = whereNow({ participant: base.participant, onboarding: (base as any).onboarding || null, journey: base.journey || [], cohort, waiting, sessions: extra.sessions || [], milestones: base.milestones || [], initiative: initiativeOf(base.models || [], rest.capstone) });
    // الإدارة ترى كل شيء، والعلامة لتطوي الشاشة نتيجة القياس عن مدير قد يكون هو القارئ
    return { ...file, now, flags: flagsOf(unread ? { ...file, effort: null } : file), timeline: timelineOf({ history: base.history || [], observations }), ...(unread ? { level_proof: { ...((file as any).level_proof || {}), hidden: true } } : {}) };
  }
  // للخبير: بلا سجل الإدارة ولا السيرة ولا حقول الحساب الداخلية. ما يراه مستشار الدفعة والخبير المسند تحسمه مفاتيح
  // الرؤية (visibility.js): الإعداد العام ثم استثناء الدفعة، لا شرط مكتوب هنا. تعليل الإدارة لتعديل المستوى لا يخرج للمسند أبدًا.
  const p = base.participant;
  const adv = !!opts.advisor;
  const vis = await visibilityOfCohort(cohort?.id || null);
  const on = (k: string) => vis[k] !== false;
  // النائب المعتمد الذي لا يصل المشارك إلا ببوابة الختامي: هويته العامة والتقييم الختامي وصفة القرار وحدها،
  // بلا تواصل ولا نماذج ولا كتيب ولا قياس ولا جلسات ولا أقران (لا يوسَّع له غير قرار الختامي)
  // من يقرّر الوثيقة بفريق الدفعة (capDecide، decisionGate) ولا يصل الملف بغيره: يرى حالة الوثيقة المعتمدة وحدها ليقرّر تحديثها
  const capTeam = opts.capDecide && capRow?.status === 'approved' ? { status: 'approved', revisions: capRow.revisions || 0, submitted_at: capRow.submitted_at } : null;
  if (opts.teamOnly && (decider || capTeam || (opts.capDecide && reoRow))) {
    return {
      success: true,
      participant: { id: p.id, full_name: p.full_name, is_test: !!p.is_test, email: null, phone: null, job_title: p.job_title, organization_name: p.organization_name },
      cohort: common.cohort, final: decider ? (on('adv_final_edit') ? common.final : finalSummaryOf(common.final)) : null,
      profile: null, assessments: [], models: [], book: [], continuous: null, pass_checklist: null, observations: [], flags: [], guidance: null,
      can: { answers: false, observe: false, final_edit: !!decider && on('adv_final_edit'), hall: false },
      final_decider: decider ? { as: decider.as, role: decider.role } : null, scope: 'team', capstone: capTeam, card_reopen_pending: !!(opts.capDecide && reoRow),
    };
  }
  const contact = adv ? on('adv_contact') : on('asg_contact');
  const levels = !unread && (adv || on('asg_levels'));
  const withNotes = adv && on('adv_admin_notes');
  const work = adv || on('asg_models');
  const profile = !levels || !base.profile ? null
    : { ...base.profile, dimensions: (base.profile.dimensions || []).map((d: any) => (withNotes ? d : { ...d, note: null })) };
  const finalSummary = finalSummaryOf(common.final);
  // mine: ملاحظة كتبها الناظر نفسه بصفته مستشارًا، فله تعديلها وحذفها (observationEdit). الخادم يعيد التحقق عند الفعل
  const me = String(opts.viewer?.email || '').toLowerCase();
  // ملف الرحلة بنطاق الخبير (المرحلة 5): «من اعتمد» وسجل الرحلة من journeyFile نفسها، باسمه هو وصفة غيره، وأبواب نطاقه (journey-scope.js).
  // داخل xp.participant نفسه بعد بوابته، ولا يُضاف إلى xp.participants. تعذّره لا يُسقط الملف: الرحلة كما كانت بلا سجل
  const docSees = !opts.blind && (adv || !!opts.docSees);
  // سجل الرحلة لا يُحسب لمن يصل الملف بفريق الوثيقة وحده (teamOnly): نطاقه لا يُوسَّع بهذه المرحلة
  const scoped: any = opts.teamOnly ? null : await (async () => {
    const capItems = docSees ? await staffJourneyItems(p.id).catch(() => []) : [];
    return journeyFile(p.id, base, capItems, { audience: 'expert', ctx: { viewerEmail: opts.viewer?.email || null, advisor: adv, docSees, blind: !!opts.blind, levels, work },
      ...(cut ? { mute: { req: () => false, stage: (k: any) => !cut.keep(k) } } : {}) });
  })().catch((err) => { console.error('expert journey file:', err?.message || err); return null; });
  const seen = adv && on('adv_observations_read') ? observations.map((o: any) => ({ ...o, mine: o.source === 'advisor' && !!me && String(o.author || '').toLowerCase() === me })) : [];
  // قبل قراءة دليله: بنود مستوى بعينه وقاعدة السبرنت تقول مستواه، فلا تصل القارئ
  // وإجابات استبانات الرأي لا تصل خبيرًا: تُقرأ مجمَّعة بلا أسماء
  const seenJourney: any = withoutAnswers(scoped?.journey || base.journey);
  const journeyOut = !unread || !Array.isArray(seenJourney) ? seenJourney : seenJourney.map((s: any) => ({
    ...s, ...(s.rules?.sprint ? { rules: { ...s.rules, sprint: { ...s.rules.sprint, for: null } } } : {}),
    items: (s.items || []).filter((i: any) => !i.level).map(({ dimension: _d, level: _l, ...i }: any) => i),
  }));
  const checklist: any = !opts.blind && (adv || on('asg_final')) ? base.pass_checklist ?? null : null;
  return {
    success: true,
    participant: { id: p.id, full_name: p.full_name, is_test: !!p.is_test, email: contact ? p.email : null, phone: contact ? p.phone : null, job_title: p.job_title, organization_name: p.organization_name, sector: p.sector, years_experience: p.years_experience, work_scope: p.work_scope || null, status: p.status, ...(provisional ? { level_provisional: true } : {}), bio: p.bio || null, linkedin_url: p.linkedin_url || null },
    profile, ...(unread ? { level_hidden: true } : {}), ...(cut?.sprints ? { journey_cut: true } : {}), ...(cut?.wait ? { stage_now: cut.now } : {}), journey: journeyOut, journey_ledger: scoped?.ledger || null, progress: base.progress, milestones: base.milestones, milestone_summary: base.milestone_summary, group: base.group,
    card_reopen_pending: !!reoRow,
    capstone: (adv || capTeam) && capRow ? { status: capRow.status, revisions: capRow.revisions || 0, submitted_at: capRow.submitted_at } : null,
    // المؤشر المستمر يضم تقييم تسليماته، فيُحجب عن المستقل مع نتيجتها
    continuous: !opts.blind && (adv || on('asg_continuous')) ? base.continuous : null,
    // «طريقك إلى الشهادة» كما يراها المشارك (pass.js passChecklist)، لمن يرى التقييم الختامي
    pass_checklist: unread && checklist ? { ...checklist, items: (checklist.items || []).filter((i: any) => i.key !== 'c_post') } : checklist,
    // نسخة خطة الدفعة أساس أعداد المراحل (H3، stage-state.js planBasisAr)
    program: base.program ? { id: base.program.id, version: base.program.version || null } : null,
    // أين توقف قبل الاعتماد لكل خبير مرتبط، ومؤشر الجهد للمستشار بمفتاحه
    onboarding: base.onboarding || null, effort: !unread && adv && on('adv_effort') ? base.effort || null : null,
    assessments: !levels ? [] : (base.assessments || []).filter((a: any) => a.status === 'submitted').map((a: any) => ({ id: a.id, kind: a.instruments?.kind, submitted_at: a.submitted_at,
      results: (a.assessment_results || []).map((r: any) => ({ dimension: r.dimension, level: r.level, composite_pct: r.composite_pct })) })),
    models: !work ? [] : (base.models || []).map((m: any) => ({ id: m.id, status: m.status, status_ar: (SUBMISSION_STATUS_ADMIN as Record<string, string>)[m.status], rating: m.rating, submitted_at: m.submitted_at, title: m.learning_models?.title_ar || '', gate: isGateModel(m.learning_models?.key) })),
    points: base.points, book: !work ? [] : (base.book || []).map((b: any) => ({ title: b.handbook_modules?.title_ar, quiz_score: b.quiz_score, quiz_total: b.quiz_total, completed_at: b.completed_at })),
    ...common,
    // درجة الختامي تضم تقييم الوثيقة، فلا تصل المستقل بأي مفتاح رؤية قبل أن تنتهي مهمته
    final: opts.blind ? null : adv || decider ? (on('adv_final_edit') ? common.final : finalSummary) : (on('asg_final') ? finalSummary : null),
    observations: seen,
    // «التوجيه والإرشاد» G3: لمستشار الدفعة وحده، أعداد بلا نص. المحادثة خاصة بالمشارك (قرار المالك)
    guidance: adv ? await guideCounts(p.id) : null,
    flags: adv && on('adv_flags') ? flagsOf({ participant: p, effort: !unread && on('adv_effort') ? base.effort : null, retake: unread ? null : base.retake, onboarding: base.onboarding, milestone_summary: base.milestone_summary, sessions: extra.sessions, models: base.models, continuous: base.continuous, observations: seen }) : [],
    // ما يحق له فعله بمفاتيحه: الواجهة تخفي الزر، والخادم يرفض الفعل نفسه (requireVisible)
    can: { answers: !unread && adv && on('adv_answers'), observe: adv && on('adv_observations_write'), final_edit: !!decider && on('adv_final_edit'), hall: adv && on('adv_hall_control') },
    final_decider: decider ? { as: decider.as, role: decider.role } : null,
    scope: adv ? 'advisor' : decider ? 'team' : 'assigned',
  };
}

// ── نطاق الخبير ──
// حارس الرحلة: من لا يخدم فيها (journeyApproved) لا يصل مشاركًا ولا دفعة ولا قاعة ولو بقي له تكليف قديم.
// الموزع في index.ts يرفض قبله، وهذا الحارس يبقى لكل نداء مباشر
function requireJourney(e: any) {
  if (!journeyApproved(e)) throw new Fail('هذا لخدمة الرحلة، ولوحتك للكتاب الأم', 403, 'journey');
}
export async function expertScope(e: any) {
  requireJourney(e);
  return await guidedScope(e.id);
}
async function requireAdvisorOf(e: any, participantId: string) {
  requireJourney(e);
  if (!isUuid(participantId)) throw new Fail('بيانات ناقصة');
  const adv = await myParticipantIds(e.id);
  if (!adv.includes(participantId)) throw new Fail('هذا المشارك ليس في دفعة أنت مستشارها', 403);
}
async function requireAdvisorCohort(e: any, cohortId: unknown) {
  requireJourney(e);
  const ids = (await advisorCohorts(e.id)).map((c: any) => c.id);
  if (!isUuid(cohortId) || !ids.includes(String(cohortId))) throw new Fail('هذه الدفعة لست مستشارها', 403);
}
const actorOf = (e: any): Actor => ({ email: e.email, actor: 'system' });

// ذاكرة قصيرة لصندوق الخبير (المقترح، المرحلة 2): نتيجة participants لكل خبير ثلاثين ثانية، لأن xp.dashboard وxp.queue
// وxp.participants تعيد الحساب نفسه (قراءة الرحلة لكل مشارك). تُفرغ كلها عند أي فعل يكتب (isQueueRead في index.ts)،
// فالمراجعة والاعتماد والتصويت والتأكيد وقبول العرض وتسليم المشارك تُرى في الطلب التالي. الذاكرة في نسخة الدالة وحدها،
// فنسخة أخرى ترى الكتابة بعد المهلة على الأكثر
export const QUEUE_TTL_MS = 30_000;
// ومن طلبها وهي تُحسب (اللوحة والقائمة معًا) ينتظر الحساب نفسه. والتفريغ أثناء الحساب يُسقطه من الذاكرة، فلا يُحفظ ما قُرئ قبل الكتابة
const queueCache = new Map<string, { at: number; r: Promise<any> }>();
export function invalidateQueue(expertId?: string) { if (expertId) queueCache.delete(expertId); else queueCache.clear(); }

// قائمة مشاركي الخبير بموجز يُقرأ في لمحة؛ مصدره رحلة المشارك (rosterPayload من journeyFor، المصدر نفسه لـmePayload) بتزامن محدود (N2)
// part = 'queue': صندوقه وحده بلا صفوف المشاركين («صندوقك» يحدّث به أعداده بعد القرار)
export async function participants(e: any, b: Body = {}): Promise<any> {
  if (b.part === 'queue') { const r = await participants(e); return r.success ? { success: true, queue: r.queue } : r; }
  const hit = e?.id ? queueCache.get(e.id) : null;
  if (hit && Date.now() - hit.at < QUEUE_TTL_MS) return hit.r;
  const fresh = participantsFresh(e).then(withoutHiddenLevels);
  if (!e?.id) return fresh;
  const entry = { at: Date.now(), r: fresh };
  queueCache.set(e.id, entry);
  // المهلة من اكتمال الحساب كما كانت، والمتعذّر لا يُحفظ
  try { const r = await fresh; entry.at = Date.now(); return r; }
  catch (err) { if (queueCache.get(e.id) === entry) invalidateQueue(e.id); throw err; }
}

// من لم تُحفظ قراءة دليله: صفه بلا مستواه ولا عدد سبرنتاته (يتبع مستواه)، ومعه علامة تقول متى يظهر
async function withoutHiddenLevels(r: any) {
  // optional-exempt: عناصر الرد هنا مشاركون لا أنشطة
  if (!r?.success || !r.items?.length) return r;
  const ids = r.items.map((x: any) => x.id);
  const [hidden, provisional] = await Promise.all([hiddenIds(ids), provisionalSet(ids)]);
  if (!hidden.size && !provisional.size) return r;
  return { ...r, items: r.items.map((x: any) => ({ ...x, ...(provisional.has(x.id) ? { level_provisional: true } : {}), ...(hidden.has(x.id) ? { level: null, level_ar: null, level_hidden: true, ...(x.sprint ? { sprint: { ...x.sprint, of: null } } : {}) } : {}) })) };
}

// ميزانية حساب معالم من قُطع من القائمة: يبقى الطلب دون مهلة العميل ولو كثر المشاركون
const REST_BUDGET_MS = 6000;
const REST_BATCH = 40;
async function participantsFresh(e: any) {
  const scope = await expertScope(e);
  const every = [...new Set([...scope.advisor, ...scope.assigned.keys()])];
  const msg = 'تعذّر قراءة مشاركيك الآن، حاول بعد قليل';
  const advIds = [...scope.advisor];
  // وثيقة المبادرة بنطاق من يقرّرها (بوابة القرار decisionGate، بمحلّلها initiativeRolesFor): مشاركوه، ومعهم ما يقرّره في فريق
  // دفعة مفعّل (النائب المعتمد). الفريق مطفأ: لا زيادة ولا قراءة أخرى، فالصندوق كما كان
  const capScope = new Set([...advIds, ...(await teamScope(e, advIds).catch((err) => { console.error('teamScope', err?.message ?? err); return { decide: [] as string[] }; })).decide]);
  if (!every.length && capScope.size === advIds.length) return { success: true, items: [], queue: expertQueue({ offers: await pendingOffers(e) }), total: 0, truncated: false, cohorts: await advisorCohorts(e.id), raters_pending: [] };
  // الترتيب قبل القطع (pickRoster): من ينتظره عمل أولًا ثم بالاسم، والعدد الكلي يُرجَع. «ينتظره عمل» بقراءات مجمّعة
  // لما يعدّه needsFor بلا حساب الرحلة: تسليم بانتظار التقييم، وتقييم ختامي بانتظار الاعتماد أو أُعيد، وإجابة زميل
  const [people, subsW, finW, peerW, capW0, updW0, reoW] = await Promise.all([
    allFor(every, () => listed(db.from('participants').select('id, full_name, is_test')).order('id'), 'id'),
    // مفتاح النموذج ليُعرف بند البطاقة (قرار) من بند القراءة في الصندوق (queueItemsFor card)
    allFor(every, () => db.from('model_submissions').select('participant_id, submitted_at, learning_models(key)').eq('status', 'submitted').order('participant_id')),
    allFor(every, () => db.from('final_evaluations').select(FINAL_GATE_COLS).in('status', ['pending', 'returned']).order('participant_id')),
    // ما ينتظر الخبير من طلبات الأقران (pendingFor، N11): المجاب كله إجابات حية بانتظاره، والمؤكَّد قد تبقى فيه إجابة تنتظره
    allFor(every, () => db.from('peer_requests').select('participant_id, id, status, updated_at').in('status', ['answered', 'confirmed']).order('participant_id'))
      .then(async (rs: any[]) => {
        const conf = rs.filter((r) => r.status === 'confirmed').map((r) => r.id);
        if (!conf.length) return rs;
        const waiting = new Set((await allFor(conf, () => db.from('peer_answers').select('request_id').eq('status', 'pending').order('request_id'), 'request_id')).map((a: any) => a.request_id));
        return rs.filter((r) => r.status === 'answered' || waiting.has(r.id));
      }),
    // وثيقة المبادرة المسلّمة: بوابة لمن يقرّرها وحده (needsFor capstone)
    capScope.size ? allFor([...capScope], () => db.from('capstones').select('participant_id, submitted_at').eq('status', 'submitted').order('participant_id')) : Promise.resolve([] as any[]),
    // تحديث الوثيقة المعتمدة المرسل للقرار («اقترح تحديثًا»): بند لمن يقرّر الوثيقة بالبوابة نفسها (decisionGate)، وما لم يُرسل يحرّره المشارك.
    // كان لا يصل الخبير إلا ببريد (المرحلة أ من طلبات إعادة الفتح)
    capScope.size ? allFor([...capScope], () => db.from('capstones').select('participant_id, pending_update').eq('status', 'approved').not('pending_update', 'is', null).order('participant_id')).catch(() => [] as any[]) : Promise.resolve([] as any[]),
    // طلب تعديل البطاقة المعتمدة المعلّق (طلبات إعادة الفتح، المرحلة ب): بند لمن يقرّر المبادرة بالبوابة نفسها. قبل الترحيل لا جدول فلا بند
    capScope.size ? allFor([...capScope], () => db.from('card_reopen_requests').select('participant_id, created_at').eq('status', 'pending').order('participant_id')).catch(() => [] as any[]) : Promise.resolve([] as any[]),
  ]).catch(() => { throw new Fail(msg, 503, 'busy'); });
  const reoAt = new Map<string, string>(reoW.map((x: any) => [x.participant_id, x.created_at]));
  const updAt = new Map<string, string>(updW0.filter((x: any) => x.pending_update?.sent_at).map((x: any) => [x.participant_id, x.pending_update.sent_at]));
  const capW = [...capW0, ...[...updAt.keys()].map((participant_id) => ({ participant_id, submitted_at: null }))];
  const capWaiting = new Set(capW.map((x: any) => x.participant_id));
  const capAt = new Map<string, string | null>(capW.map((x: any) => [x.participant_id, x.submitted_at || null]));
  // من يقرّر وثيقته وليس من مشاركيه (النائب المعتمد): بند الوثيقة وحده في صندوقه، بلا دخول قائمة «مشاركوك» ولا أعدادها
  const inRoster = new Set(every);
  const capOnly = [...new Set([...capWaiting, ...reoAt.keys()])].filter((pid) => !inRoster.has(pid));
  const capPeople = capOnly.length
    ? await allFor(capOnly, () => listed(db.from('participants').select('id, full_name, is_test')).order('id'), 'id').catch(() => { throw new Fail(msg, 503, 'busy'); })
    : [];
  // المرفوع ينتظر من يقبل الخادم صوته فيه لا من أعدّه أو صوّت أو لا يقرّره (final-await.ts)، كما في needsFor
  const signs = (pid: string): SignRole => (scope.advisor.has(pid) ? 'lead' : capScope.has(pid) ? 'deputy_approved' : null);
  const finGated: any[] = await gateFinals(e, finW as any[], signs).catch(() => { throw new Fail(msg, 503, 'busy'); });
  const gateOf = new Map(finGated.map((x) => [`${x.participant_id}|${x.program_id || ''}`, { votes: x.votes, vote_block: x.vote_block, locked: x.locked }]));
  const finMine = finGated.filter((x: any) => (x.status === 'returned' ? !x.locked : finalAwaitsViewer(x, e.email)));
  const pending = new Set([...subsW, ...finMine, ...peerW, ...capW, ...reoW].map((x: any) => x.participant_id));
  const roster = pickRoster(people, pending);
  const ids = roster.ids;
  // جهة كل مشارك ودفعته لبنوده وصفه (person-scope.ts)
  const scopes = await personScopes([...every, ...capOnly]);
  const at = (id: string) => scopes.of.get(id) || {};
  const orgAt = (id: string) => { const x = scopes.of.get(id); return x ? { org_id: x.org_id, org_name: x.org_name } : {}; };
  const order = new Map(ids.map((id, i) => [id, i]));
  // R8/H15: ما كان يُقرأ لكل مشارك وحده (تسليماته، تقييمه الختامي، إجابات زملائه، رؤيته) يُقرأ هنا مجمّعًا مرة،
  // فلا يزيد عدد الاستعلامات بعدد المشاركين إلا بقراءة الرحلة نفسها (rosterPayload من journeyFor، مصدرها الواحد)
  const [ps0, feAll] = await Promise.all([
    ids.length ? listed(db.from('participants').select('*').in('id', ids)).then((r: any) => r.data || []) : Promise.resolve([] as any[]),
    ids.length ? allFor(ids, () => db.from('final_evaluations').select('participant_id, program_id, status, submitted_by, adjust, submitted_at, updated_at').order('participant_id')) : Promise.resolve([] as any[]),
  ]).catch(() => { throw new Fail(msg, 503, 'busy'); });
  const group = (rows: any[]) => { const m = new Map<string, any[]>(); for (const r of rows) { const l = m.get(r.participant_id); if (l) l.push(r); else m.set(r.participant_id, [r]); } return m; };
  const subsOf = group(subsW), peerOf = group(peerW), feOf = group(feAll);
  // رؤية المسند من دفعة المشارك الفعلية (program.cohort من cohortOf نفسها)، مقروءة مرة لكل دفعة لا لكل مشارك
  const visMemo = new Map<string, Promise<any>>();
  const visOf = (cohortId: string | null) => { const k = cohortId || ''; if (!visMemo.has(k)) visMemo.set(k, visibilityOfCohort(cohortId)); return visMemo.get(k)!; };
  const ps = [...(ps0 || [])].sort((a: any, b: any) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  const items: any[] = [];
  const srcs: any[] = [];
  const reviewDue = new Map<string, string>(), reviewText = new Map<string, any>();
  // N2: موجز الرحلة وحده (rosterPayload) لا حمولة الرئيسية، بطابور محدود التزامن (eachLimit، كحقائق المبادرات) لا حواجز
  // من عشرة تنتظر أبطأها. وتعذّر مشارك واحد صف منقوص له (stage: null) لا سقوط القائمة كلها
  // التثبيت الاحتياطي لمقعد الجهة (P1-06، access في payments.ts) كان يمر من هنا مع حمولة الرئيسية: يبقى كما هو لمن يحتاجه وحده،
  // بقراءة إعفاءات مجمّعة مرة، فمن له البندان (الغالب) لا يكلّف شيئًا. ومن ينقصه بند مرتبطًا بجهة يمر بـaccess نفسها وحراستها
  const linked = (ps || []).filter((p: any) => p.organization_id && !p.is_demo);
  if (linked.length) {
    const ents = await allFor(linked.map((p: any) => p.id), () => db.from('entitlements').select('participant_id, item').is('revoked_at', null).order('participant_id')).catch(() => null);
    const has = new Set((ents || []).map((x: any) => `${x.participant_id}:${x.item}`));
    const missing = ents ? linked.filter((p: any) => ITEMS.some((i) => !has.has(`${p.id}:${i}`))) : [];
    await eachLimit(missing, FACTS_CONCURRENCY, (p: any) => payAccess(p).catch((err) => console.error('xp roster access:', p.id, (err as Error)?.message || err)));
  }
  const defs = new Map<string, Promise<any>>();
  // من لم تُحفظ قراءة دليله: موضعه ومعالمه بلا سبرنت لم يُفتح (hideSprintCount)، ولا مراجعة لعدده قبلها. وقراءة دليله بند قائم بذاته
  const veiled = await hiddenIds(every).catch(() => { throw new Fail(msg, 503, 'busy'); });
  const row = async (p: any) => {
      const st: any = await rosterPayload(p, defs);
      const veil = veiled.has(p.id) ? hideSprintCount(st.journey) : null;
      const handed = nothingAtHand(st.journey);
      if (veil) st.milestones = hideSprintMilestones(st.milestones, veil.keep);
      // الخبير المسند (غير مستشار الدفعة) يرى المستوى والمؤشر المستمر بمفتاحيهما، كما في ملف المشارك (N6)
      const isAdv = scope.advisor.has(p.id);
      if (isAdv && !veil && st.profile?.opened && sprintReviewOpen(st.journey, riyadhDay(new Date()))) { reviewDue.set(p.id, st.program?.id || ''); reviewText.set(p.id, sprintReviewNeed(st.journey, riyadhDay(new Date()))); }
      const vis = isAdv ? null : await visOf(st.program?.cohort?.id || null);
      const subs = { data: subsOf.get(p.id) || [] };
      const peer = { data: peerOf.get(p.id) || [] };
      const feRow = (feOf.get(p.id) || []).find((x: any) => x.program_id === (st.program?.id || ''));
      const fe = { data: feRow ? { ...(gateOf.get(`${feRow.participant_id}|${feRow.program_id || ''}`) || {}), status: feRow.status, submitted_by: feRow.submitted_by, adjust: feRow.adjust, submitted_at: feRow.submitted_at, updated_at: feRow.updated_at } : null };
      // المرحلة الحالية كما يراها المشارك (currentStages): مرحلتان تسيران معًا تُسميان معًا، والمسار المستمر ليس موضعًا
      const now = veil ? veil.now : stageNow(st.journey);
      const here = veil?.wait ? null : currentStages(st.journey).stage;
      // هوية المشارك مساره (M{m}I{i}L{l}) لا مستوى ملخص (قرار المالك 2026-11-25)
      const level = vis && vis.asg_levels === false ? null : trackKey(Object.fromEntries((st.profile?.dimensions || []).map((d: any) => [d.dimension, d.level])));
      // مصدر صندوق الخبير (expertQueue) لهذا المشارك: الشارة والعالق يُقرآن منه بعد جمع القائمة
      // since لكل بند (عمر الانتظار في «ينتظرني»)، وjoined_at أساس «عالق بلا تقدم» لمن لم ينجز معلمًا، وmentor يتيح «ذكّر» (xp.nudge للمرشد وحده)
      srcs.push({ id: p.id, name: p.full_name, is_test: !!p.is_test, milestones: st.milestones || [], handed, joined_at: p.created_at || null, mentor: scope.assigned.get(p.id) === 'mentor', scope: at(p.id),
        src: { submissions: (subs.data || []).map((s: any) => ({ status: 'submitted', submitted_at: s.submitted_at, gate: isGateModel(s.learning_models?.key) })), milestones: st.milestones, final: fe.data, peerAnswers: (peer.data || []).map((x: any) => ({ status: 'pending', updated_at: x.updated_at })), capstone: capScope.has(p.id) && updAt.has(p.id) ? { status: 'approved', pending_update: { sent_at: updAt.get(p.id) } } : capScope.has(p.id) && capWaiting.has(p.id) ? { status: 'submitted', submitted_at: capAt.get(p.id) || null } : null, cardReopen: capScope.has(p.id) && reoAt.has(p.id) ? { created_at: reoAt.get(p.id) } : null, viewer: e.email } });
      const stuck = delayOf(st.milestones || []);
      return {
        id: p.id, name: p.full_name, is_test: !!p.is_test, first: firstName(p.full_name), title: p.job_title || null, org: p.organization_name || null, ...orgAt(p.id),
        // جهة العمل الفعلية والدولة (20261130300000) لتجميع القائمة وتصفيتها عند الخبير؛ قبل الترحيل تغيبان فلا تجميع
        employer: employerOf(p), country: p.country || null, status: p.status,
        // خريطة الدفعة (H14، cohort-map.js): الدفعة بمعرّفها لمبدّل الدفعات، وآخر نشاط مشتق من طوابع موجودة بلا عمود جديد
        cohort_id: st.program?.cohort?.id || null,
        last_activity_at: lastActivityAt(p.last_login_at, p.profile_completed_at, (subs.data || []).map((s: any) => s.submitted_at), (st.milestones || []).map((m: any) => m.done_at), fe.data?.submitted_at, fe.data?.updated_at),
        cohort: st.program?.cohort?.name || null, advisor: scope.advisor.has(p.id), role_ar: scope.assigned.has(p.id) ? roleAr(scope.assigned.get(p.id)!) : null,
        level, level_ar: level ? `مسار ${level}` : null, approved: !!st.profile?.approved,
        ...(here?.sprint ? { sprint: { n: here.sprint.n, of: here.sprint.of, unit: here.sprint.unit } } : {}),
        stage: now.stage, together: now.together, tracks: now.tracks, progress: st.progress, late: st.milestone_summary?.late || 0, stuck_days: stuck?.days || 0, stuck_title: stuck?.title || null, continuous: vis && vis.asg_continuous === false ? null : st.continuous?.index ?? null,
      };
  };
  // مصدر صندوق مشارك من القراءات المجمّعة وحدها، بمعالمه إن حُسبت
  const bulkSrc = (p: any, milestones: any[]) => {
    const fin = finMine.find((x: any) => x.participant_id === p.id);
    return { submissions: (subsOf.get(p.id) || []).map((s: any) => ({ status: 'submitted', submitted_at: s.submitted_at, gate: isGateModel(s.learning_models?.key) })), milestones, final: fin ? { status: fin.status, submitted_by: fin.submitted_by, adjust: fin.adjust, votes: fin.votes, vote_block: fin.vote_block, locked: fin.locked } : null, peerAnswers: (peerOf.get(p.id) || []).map((x: any) => ({ status: 'pending', updated_at: x.updated_at })), capstone: capScope.has(p.id) && updAt.has(p.id) ? { status: 'approved', pending_update: { sent_at: updAt.get(p.id) } } : capScope.has(p.id) && capWaiting.has(p.id) ? { status: 'submitted', submitted_at: capAt.get(p.id) || null } : null, cardReopen: capScope.has(p.id) && reoAt.has(p.id) ? { created_at: reoAt.get(p.id) } : null, viewer: e.email };
  };
  // قراءات الرحلات مجمّعة لكل القائمة (batch-reads.ts، كلوحة الجهة): عددها بأشكال القراءة لا بعدد المشاركين (ب3)
  await withBatchedReads(ps.map((p: any) => p.id), () => eachLimit(ps, FACTS_CONCURRENCY, async (p: any, i: number) => {
    // قراءة مجمّعة تعذّرت تصيب من ينتظرونها معًا: كل منهم يعيد وحده خارج التجميع قبل أن ينقص صفه
    try { items[i] = await row(p).catch(() => { const k = srcs.findIndex((x: any) => x.id === p.id); if (k >= 0) srcs.splice(k, 1); return freshScope(() => row(p)); }); }
    catch (err) {
      console.error('xp roster row:', p.id, (err as Error)?.message || err);
      items[i] = { ...degradedRow(p, scope), ...at(p.id) };
      // بنود صندوقه من القراءات المجمّعة نفسها، فلا يختفي ما ينتظر الخبير بتعذّر رحلته (ومنها تقييمه الختامي بانتظاره، finMine).
      // ومن سُجّل مصدره قبل العطل لا يُضاف ثانية فلا يُعد ما ينتظره مرتين
      if (!srcs.some((x: any) => x.id === p.id)) srcs.push({ id: p.id, name: p.full_name, is_test: !!p.is_test, milestones: [], joined_at: p.created_at || null, mentor: scope.assigned.get(p.id) === 'mentor', scope: at(p.id),
        src: bulkSrc(p, []) });
    }
  }));
  // من قُطع من القائمة (بعد الستين): بنوده في الصندوق كغيره، ومعها معالمه المنجزة بلا تقييم والعالق منها، فلا يغيب عن العدد من قُطع
  // صفه. موجز الرحلة الخفيف (lite) بالتزامن نفسه وبميزانية زمن؛ من لم يسعه الوقت تبقى بنوده المجمّعة ويُقال كم شمل الصندوق (covered)
  const cut = every.filter((id) => !order.has(id));
  let covered = ids.length;
  if (cut.length) {
    const until = Date.now() + REST_BUDGET_MS, today = riyadhDay(new Date());
    const { journeyFor } = await import('./participant.ts');
    const rest = await allFor(cut, () => listed(db.from('participants').select('*')).order('id'), 'id').catch(() => { throw new Fail(msg, 503, 'busy'); });
    // دفعات بنطاق لكل منها: ما انقضت ميزانيته لا تُقرأ له رحلة، ولا ينتظر أولها قراءة آخرها
    for (let k = 0; k < rest.length; k += REST_BATCH) { const part = (rest as any[]).slice(k, k + REST_BATCH); await withBatchedReads(part.map((p) => p.id), () => eachLimit(part, FACTS_CONCURRENCY, async (p: any) => {
      let ms: any[] | null = null, handed = false;
      if (Date.now() < until) { try { const j: any = await journeyFor(p, { lite: true, defs }).catch(() => freshScope(() => journeyFor(p, { lite: true, defs }))); ms = veiled.has(p.id) ? hideSprintMilestones(j.milestones, hideSprintCount(j.journey).keep) : j.milestones || []; handed = nothingAtHand(j.journey);
        if (scope.advisor.has(p.id) && !veiled.has(p.id) && j.opened && sprintReviewOpen(j.journey, today)) { reviewDue.set(p.id, j.def?.program_id || ''); reviewText.set(p.id, sprintReviewNeed(j.journey, today)); } } catch (err) { console.error('xp rest milestones:', p.id, (err as Error)?.message || err); } }
      if (ms) covered++;
      // نشاطه الأخير غير مقروء هنا: يُعرف العالق من معالمه، ولا يُدّعى سكون لمن لم تُقرأ معالمه
      srcs.push({ id: p.id, name: p.full_name, is_test: !!p.is_test, milestones: ms || [], handed, joined_at: ms ? p.created_at || null : null, mentor: scope.assigned.get(p.id) === 'mentor', scope: at(p.id), src: bulkSrc(p, ms || []) });
    })); }
  }
  // المصادر بترتيب القائمة ثم من قُطع، لا بأيّ القراءات انتهى أولًا: المتساوون في الصندوق لا يتبدل ترتيبهم من فتح إلى فتح
  const rank = new Map([...ids, ...cut].map((id, i) => [id, i]));
  srcs.sort((a: any, b: any) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
  for (const p of capPeople as any[]) srcs.push({ id: p.id, name: p.full_name, is_test: !!p.is_test, milestones: [], joined_at: null, mentor: false, scope: at(p.id), src: { capstone: updAt.has(p.id) ? { status: 'approved', pending_update: { sent_at: updAt.get(p.id) } } : capWaiting.has(p.id) ? { status: 'submitted', submitted_at: capAt.get(p.id) || null } : null, cardReopen: reoAt.has(p.id) ? { created_at: reoAt.get(p.id) } : null, viewer: e.email } });
  // مراجعة عدد السبرنتات حان وقتها ولم تُراجع: بند بموعده في «بانتظارك» ووسم في صفه، بلا بريد. قراءة واحدة للجميع
  if (reviewDue.size) {
    const done = await (await import('./sprints.ts')).sprintReviews([...reviewDue.keys()]).catch(() => null);
    // من المصادر لا من الصفوف: من قُطع صفه (بعد الستين) له مراجعته في الصندوق كغيره
    if (done) for (const s of srcs) if (reviewDue.has(s.id) && !done.has(`${s.id}|${reviewDue.get(s.id)}`)) {
      s.src = { ...s.src, sprintReview: reviewText.get(s.id) };
      const it = items.find((x: any) => x.id === s.id);
      if (it) it.sprint_review = true;
    }
  }
  // الساكن بمعالمه وحدها يُراجَع بعمله الفعلي (lastWorkAt): القراءة لمن يبدو ساكنًا لا للقائمة كلها
  const still = srcs.filter((x: any) => !x.is_test && (idleDaysOf(x) ?? 0) >= IDLE_DAYS);
  if (still.length) {
    const work = await lastWorkAt(still.map((x: any) => x.id)).catch((err) => { console.error('last work:', (err as Error)?.message || err); return new Map<string, string>(); });
    for (const x of still) x.active_at = work.get(x.id) || null;
  }
  const queue = expertQueue({ people: srcs, offers: await pendingOffers(e), viewer: e.email });
  for (const it of items) it.needs = queue.per[it.id] || 0;
  // D19: مقيّمو مشاركي المستشار بانتظار تأكيده قبل إرسال دعواتهم
  // C4: «مشاركوك» عدد من يُعدّ (isCounted) من المصدر نفسه (myParticipantIds) الذي تحسب منه «تكليفاتي» من تخدمهم،
  // وحساب الاختبار يبقى في القائمة بشارته خارج العدد
  const tests = people.filter((x: any) => !isCounted(x)).length;
  // الصندوق للجميع، وعلامة القطع حين لم يسع الوقت كلهم وحده (queueCutAr): كم شملهم حسابه
  Object.assign(queue, { truncated: covered < ids.length + cut.length, covered, roster_total: roster.total - tests });
  // المقيّمون بانتظار تأكيده يُقرَّرون في «مشاركوك»، وعددهم مع الصندوق فيشير إليهم «صندوقك»
  const waiting = stampScope(await awaitingFor([...scope.advisor]), scopes);
  // ولكل دفعة عددها، فيتبع السطر مرشح الدفعة
  const raters_by: Record<string, number> = {};
  for (const x of waiting as any[]) if (x.cohort_id) raters_by[x.cohort_id] = (raters_by[x.cohort_id] || 0) + 1;
  Object.assign(queue, { raters: waiting.length, raters_by, ...scopeFlag(scopes) });
  return { success: true, items, queue, total: roster.total - tests, tests, truncated: roster.truncated, cohorts: await Promise.all((await advisorCohorts(e.id)).map(async (c: any) => ({ id: c.id, name: c.name, supervision: c.supervision,
      // إذن «المبادرات» للتصدير (advisorSeesInitiatives)؛ تلميح عرض، والخادم يحسمه عند التنزيل
      initiatives: advisorSeesInitiatives(await visOf(c.id).catch(() => ({}))) }))),
    raters_pending: waiting };
}

// صف مشارك تعذّرت رحلته (N2): اسمه وجهته وصلته بالخبير، والمرحلة والتقدم غائبان (null) لا صفر يوهم
function degradedRow(p: any, scope: any) {
  return { id: p.id, name: p.full_name, is_test: !!p.is_test, first: firstName(p.full_name), title: p.job_title || null, org: p.organization_name || null,
    employer: employerOf(p), country: p.country || null, status: p.status, cohort_id: null, last_activity_at: null, cohort: null,
    advisor: scope.advisor.has(p.id), role_ar: scope.assigned.has(p.id) ? roleAr(scope.assigned.get(p.id)!) : null,
    level: null, level_ar: null, approved: false, stage: null, together: [], tracks: [], progress: null, late: 0, stuck_days: 0, stuck_title: null, continuous: null, degraded: true };
}

// عروض الخدمة المعلقة للخبير (offered ولم تنقض مهلتها): بنود offer في صندوقه. تعذّرها لا يُسقط القائمة
async function pendingOffers(e: any) {
  const { data, error } = await db.from('expert_requests').select('id, participant_id, role, expires_at').eq('expert_id', e.id).eq('status', 'offered');
  if (error) return [];
  const now = Date.now();
  return (data || []).filter((r: any) => !r.expires_at || Date.parse(r.expires_at) > now).map((r: any) => ({ ...r, role_ar: roleAr(r.role) }));
}

// صندوق الخبير وحده (xp.queue): المصدر نفسه الذي تُحسب منه قائمة «مشاركوك» وشاراتها، فلا يختلف رقمان
export async function queue(e: any) {
  const r: any = await participants(e);
  return { success: true, ...r.queue, truncated: r.truncated };
}

export async function raterConfirm(e: any, b: Body) {
  return confirmRater({ kind: 'expert', email: e.email }, b, async (pid) => (await expertScope(e)).advisor.has(pid));
}

export async function participant(e: any, b: Body) {
  const id = String(b.id || '');
  const scope = await expertScope(e);
  // من يقرّر الختامي بالبوابة نفسها (2ب): النائب المعتمد في دفعة فريق مفعّل يفتح الملف ولو لم يكن مستشاره ولا مسندًا إليه.
  // تعذّر الحساب أو لا قرار: لا صفة قرار، ويبقى النطاق القائم كما كان
  const decider = isUuid(id) ? await finalDeciderOf(e, id).catch(() => null) : null;
  const deputy = decider?.role === 'deputy_approved';
  // من يقرّر الوثيقة بفريق الدفعة (teamRoleForDoc، المحلّل نفسه الذي يمر به decisionGate) وليس مستشاره: يفتح الملف ليقرّر تحديث
  // الوثيقة المعتمدة الذي يصله في «ينتظرني» (المرحلة أ من إعادة الفتح). المستشار يصلها بصفته فلا يُحسب له
  // ورؤيته للمبادرة بفريق الدفعة (sees) تحدد أحداث البطاقة والوثيقة في سجل الرحلة (المرحلة 5)
  // للمستشار لا يُحسب (يرى المبادرة بصفته). تعذّره يُسقط الطلب كما كان لبوابة القرار
  const docRole: any = isUuid(id) && !scope.advisor.has(id) ? await teamRoleForDoc(e, id) : null;
  const capDecide = !!docRole?.decides;
  if (!scope.advisor.has(id) && !scope.assigned.has(id) && !deputy && !capDecide) throw new Fail('هذا المشارك ليس من مشاركيك', 403);
  // المحكّم المستقل لا يصله ما يخص تقييم غيره في الملف قبل أن تنتهي مهمته
  const blind = !capDecide && !deputy && await blindFor(e, id);
  const teamOnly = (deputy || capDecide) && !scope.advisor.has(id) && !scope.assigned.has(id);
  const f: any = await participantFile(id, 'expert', { viewer: { email: e.email }, advisor: scope.advisor.has(id), decider, teamOnly, capDecide, docSees: !!docRole?.sees && !blind, blind });
  if (teamOnly) return f;
  // المرشد (مشرف الرحلة) يذكّر من يرشده بالمحرك الموحد (xp.nudge، nudges.ts)، والخادم يتحقق من الإسناد نفسه
  // التزامات ما بعد الورش للمستشار وحده: من طبّق ومن لم يطبق، مادة لحديث الجلسة (تصور المرحلة 3، 3.2)
  const commitments = f?.success && scope.advisor.has(id) ? await CM.forCoach(id) : null;
  // وفقرات تقدير المدير بنصها للمستشار وحده (القرار 4): المشارك يرى المتوسط، والجهة المؤشر المجمع
  const manager_rating = f?.success && scope.advisor.has(id) ? await managerItemsFor(id).catch(() => null) : null;
  // حالة بطاقة المبادرة في «أين هو» للمستشار وحده، مراجعها (تصور البطاقة والوثيقة، المرحلة 4). تعذّرها لا يحجب الملف
  const card = f?.success && scope.advisor.has(id) ? await cardStatusFor(id).catch(() => null) : null;
  // دليل وصل ولم يُقرأ: أول المطلوب من مستشاره، وبه تظهر بقية الرحلة ومراجعة عددها. تعذّره يُسقط سطره وحده، والحجب باقٍ
  if (f?.level_hidden && scope.advisor.has(id) && await proofToRead(id).catch((err) => { console.error('proof to read:', id, err?.message || err); return false; })) f.needs = [{ key: 'proof', n: 1, text: 'اقرأ دليل مستواه أولًا' }, ...(f.needs || [])];
  // مراجعة عدد سبرنتاته لمستشار دفعته في نهاية الثاني (التصور 5.2)، بعد قراءة دليله. تعذّرها لا يحجب الملف
  const sprint_review = f?.success && !f.level_hidden && scope.advisor.has(id) && (f.profile?.opened ?? f.profile?.approved) !== false
    ? await sprintReviewOf(id, f.journey).catch((err) => { console.error('sprint review:', id, (err as Error)?.message || err); return null; }) : null;
  // المراجعة التي لم تُعمل بند في «المطلوب منك الآن» بموعده، كما في الصندوق (expertQueue)
  const due = sprint_review && !sprint_review.reviewed ? sprintReviewNeed(f.journey, riyadhDay(new Date())) : null;
  if (due) f.needs = [...(f.needs || []), { key: 'sprint_review', n: 1, text: due.text }];
  return f?.success ? { ...f, mentor: scope.assigned.get(id) === 'mentor', commitments, manager_rating, ...(card ? { card } : {}), ...(sprint_review ? { sprint_review } : {}) } : f;
}

// الصف كله كما يقرؤه الملف: الرحلة تُبنى من ملفه وتاريخ انضمامه، وما ينقص منها يجعل الحفظ يرى رحلة غير التي في البطاقة
const reviewed = async (id: string) => must(await db.from('participants').select('*').eq('id', id).maybeSingle()) as any;
async function sprintReviewOf(id: string, journey: any[]) {
  if (!sprintReviewOpen(journey, riyadhDay(new Date()))) return null;
  return (await import('./sprints.ts')).sprintReviewCard(await reviewed(id), journey);
}
/** xp.sprint-review: يبقى العدد أو يزيد واحدًا أو ينقص واحدًا، لمستشار دفعته وحده */
export async function sprintReview(e: any, b: Body) {
  const id = String(b.participant_id || '');
  await requireAdvisorOf(e, id);
  if (await isLevelHidden(id)) throw new Fail('يُراجع عدد رحلته بعد قراءة دليل مستواه', 403, 'level_hidden');
  return (await import('./sprints.ts')).sprintReviewSave({ email: e.email }, await reviewed(id), b);
}

// دور الخبير مع المشارك (فرق الخبراء، المرحلة 1): يُحسب مرة لكل طلب بالمحلّل الواحد (initiativeRoleOf)، ومنه sees وdecides.
// تعذّر القراءة: لا دور (رفض قراءة)، ويُسجَّل. decides: القائد، والنائب المعتمد حيث يقرّر قائد الدفعة
async function teamRoleForDoc(e: any, pid: string) {
  try {
    const { data: p } = await db.from('participants').select('id, organization_id, is_demo').eq('id', pid).maybeSingle();
    if (!p) return { role: null as string | null, sees: false, decides: false, as: null as string | null };
    const { initiativeRoleOf } = await import('./advisor.ts');
    const { canDecide } = await import('./logic.js');
    const x = await initiativeRoleOf(e, p as any);
    const decides = canDecide(x.role);
    return { role: x.role as string | null, sees: x.role != null, decides, as: x.role === 'deputy_approved' ? 'deputy' : decides ? 'advisor' : null, x };
  } catch (err) {
    console.error('team role for doc:', (err as Error)?.message || err);
    return { role: null as string | null, sees: false, decides: false, as: null as string | null };
  }
}

// محكّم مستقل على وثيقة هذا المشارك الآن وليس مقرِّرها: ما يخص تقييم غيره لا يصله من مسارات الفريق أيضًا
const independentOf = async (e: any, pid: string) => isUuid(pid) && (await independentPids(e.id, pid)).has(pid);
// ومن يقرّر الوثيقة يقرأ ملفه كاملًا. الدور يُحسب للمستقل وحده، وتعذّره يُبقي الحجب
const blindFor = async (e: any, pid: string) => await independentOf(e, pid) && !(await teamRoleForDoc(e, pid)).decides;

// وثيقة المستقل من مسار الفريق: من يعرف المشارك بصفة إرشاد (مستشاره أو المسند إليه بخدمة) يبقى اسمه كما كان، ومن لا يصله
// إلا بفريق الدفعة يقرؤها بلا هوية صاحبها كما في «تحكيمي» (قرار المالك: الحكم على العمل لا على صاحبه)، ورئيس اللجنة حتى يكتب ملخصها.
// ويفتحها بمفتاح صفه في القائمة وحده (blindKeysFor): من فتحها بمعرّف المشارك عرف صاحبها قبل أن يقرأها، فيُحال إلى قائمته
type DocBlind = { blind: boolean; nameless: boolean };
async function docBlind(e: any, pid: string, decides: boolean, keyed: boolean): Promise<DocBlind> {
  if (decides) return { blind: false, nameless: false };
  const s = await blindScope(e.id, pid);
  const nameless = s.nameless.has(pid);
  if (nameless && !keyed) throw new Fail(BLIND_AR.fromList, 403, 'blind');
  return { blind: nameless || s.independent.has(pid), nameless };
}
async function blindTeamDoc(e: any, pid: string, doc: any, b: DocBlind) {
  if (b.nameless) return blindJudgeDoc(doc, (await blindNamesFor(e.id, [pid])).get(pid) || BLIND_AR.unknown);
  return b.blind ? blindReviewDoc(doc) : doc;
}
/** وثيقة المشارك للخبير، بلا مستوى صاحبها ولا مساره حتى تُحفظ قراءة دليله (hideDocLevels) */
async function readableDoc(pid: string) {
  const [doc, unread] = await Promise.all([expertDoc(pid), isLevelHidden(pid)]);
  return unread ? hideDocLevels(doc) : doc;
}
/** صاحب الوثيقة من الطلب: معرّف المشارك، أو مفتاح صفه المحجوب يفتحه الخادم */
async function docPid(e: any, b: Body): Promise<{ pid: string; keyed: boolean }> {
  const keyed = isBlindKey(b.participant_id);
  const pid = keyed ? await pidOfKey(e.id, b.participant_id) : String(b.participant_id || '');
  if (!isUuid(pid)) throw new Fail('بيانات ناقصة');
  return { pid, keyed };
}

// ── وثيقة المبادرة من البوابة (مرافق بناء المبادرة 4د): يقرؤها الخبير وهو يجيب سؤالًا عن فصل فيها ──
// لمستشار الدفعة ولمن أُسند إليه المشارك بطلب خدمة، وللمسند بمفتاح الرؤية asg_models نفسه الذي يكشف له نماذجه.
// وفريق الدفعة المفعّل (المرحلة 1): عضو الاطلاع يرى الوثيقة والفرق والملاحق والمعيار، بمفتاح asg_models (قرار المالك 1.2).
// لوحات القرار (طلب التحديث، سطر البطاقة، طلب التعديل، الرأي الآلي، تأييد الراعي) للمقرِّر وحده. كل اطلاع يُسجَّل بدوره
// تحميل الخبير لوثيقة مبادرة (وثيقة المبادرة، المرحلة 4، 2026-12-09): بالبوابة نفسها التي تعرضها له، موسومة بحالتها دائمًا،
// وبلا وسم بإذن «تحميل بلا وسم» (experts.clean_download) يمنحه المدير وحده. كل طلب سطر expert.docExport، والتذكرة مربوطة بنوع النسخة
export async function capstoneDocExport(e: any, b: Body) {
  const { pid, keyed } = await docPid(e, b);
  const scope = await expertScope(e);
  const t = await teamRoleForDoc(e, pid);
  if (!t.sees && !scope.advisor.has(pid) && !scope.assigned.has(pid)) throw new Fail('هذا المشارك ليس من مشاركيك', 403);
  if (!t.decides && !scope.advisor.has(pid)) requireVisible(await visibilityOfParticipant(pid), 'asg_models');
  const clean = b.clean === true;
  if (clean && e?.clean_download !== true) throw new Fail('التحميل بلا وسم بإذن من فريق البرنامج', 403, 'clean_download');
  const doc = await blindTeamDoc(e, pid, await readableDoc(pid), await docBlind(e, pid, t.decides, keyed));
  const status = doc?.meta?.status || 'draft';
  const fp = docFingerprint(doc);
  await audit('system', e.email, 'expert.docExport', 'participants', pid, null, { status, fingerprint: fp, copy: clean ? 'clean' : 'stamped', ...(t.role ? { team_role: t.role } : {}) });
  return { success: true, doc, clean, stage: capstoneStage({ status }), pdf: await pdfTicket(`expert-${e.id}`, fp, clean || status === 'approved').catch(() => null) };
}

export async function capstoneDoc(e: any, b: Body) {
  const { pid, keyed } = await docPid(e, b);
  const scope = await expertScope(e);
  const t = await teamRoleForDoc(e, pid);
  const decides = t.decides;
  if (!t.sees && !scope.advisor.has(pid) && !scope.assigned.has(pid)) throw new Fail('هذا المشارك ليس من مشاركيك', 403);
  // asg_models يُتخطّى للمقرِّر الفعلي ولمستشار الدفعة، ويُحترم لعضو الاطلاع وللمسند بطلب خدمة
  if (!decides && !scope.advisor.has(pid)) requireVisible(await visibilityOfParticipant(pid), 'asg_models');
  const hide = await docBlind(e, pid, decides, keyed), blind = hide.blind;
  await audit('system', e.email, 'expert.capstone-view', 'participants', pid, null, t.role ? { team_role: t.role } : {});
  const doc = await blindTeamDoc(e, pid, await readableDoc(pid), hide);
  const sees = decides || t.sees;
  // الفرق منذ النسخة السابقة حين تنتظر الوثيقة القرار، خارج الوثيقة فلا تمسه الطباعة
  // ومن يقرؤها بلا هوية صاحبها لا يصله الفرق (يقول إن قبلها نسخة) ولا جهته ودفعته
  const faceless = doc?.meta?.blind === true;
  const changes = sees && !faceless && doc?.meta?.status === 'submitted' ? await changesFor(pid) : null;
  // جهة المشارك ودفعته لرأس صفحة القرار (person-scope.ts)، بالحقول نفسها التي في صف الصندوق
  const person = faceless ? null : (await personScopes([pid])).of.get(pid) || null;
  // ملاحق ما بعد الاعتماد (المرحلة 3)، خارج الوثيقة كذلك
  const annexes = sees && doc?.meta?.status === 'approved' ? await annexesFor(pid) : null;
  // طلب تحديث الجوهر (المرحلة 4) للمقرِّر وحده: سببه والفرق بين المعتمد والمقترح بعرض المقرِّر، يقرر فيه
  const coreUpdate = decides && doc?.meta?.status === 'approved' ? await coreUpdateFor(pid, true) : null;
  // البطاقة مسلَّمة لم تُراجَع والوثيقة عنده (دفعة with_document): السطر نفسه الذي تقرؤه الإدارة (cardPendingNote)، للمقرِّر
  // وحده لأنه من يقرر. بلاه كان المستشار يقبل وثيقة لم يراجع أحد اختيار مبادرتها ولا يُقال له
  const cardNote = decides ? await cardNoteFor(pid, doc?.meta?.status).catch(() => null) : null;
  // «بطاقة المبادرة معتمدة في (التاريخ) من (الصفة)» (تصور البطاقة والوثيقة، المرحلة 4) لمن يقرأ الوثيقة، من خطوة البطاقة في capstonePath
  const cardApproval = blind ? null : await cardStatusFor(pid).then((x) => (x?.state === 'approved' ? x : null), () => null);
  // معيار البرنامج أو الدفعة (المرحلة هـ) حين تنتظر الوثيقة القرار، فيقيّم المقرِّر ويطّلع الفريق بما أُعلن للمشارك
  const rubric = sees && doc?.meta?.status === 'submitted' ? await reviewRubricFor(pid).catch(() => null) : null;
  // طلب التعديل (الوثيقة الحية، المرحلة الثانية) للمقرِّر: القرار الثالث إن فعّله البرنامج، والطلب المفتوح على المعادة
  const changeRequest = decides ? await changeRequestPanel(pid, doc?.meta?.status || null) : null;
  // الرأي الآلي المقترح (المرحلة الثالثة) للمقرِّر وحده والوثيقة بانتظار قراره، إن فعّله البرنامج
  const ai = decides && doc?.meta?.status === 'submitted' ? await import('./capstone-ai.ts').then((A) => A.aiPanelFor(pid, 'submitted')).catch(() => null) : null;
  // تأييد الراعي لسؤال تأكيد القبول (capstone.js acceptAskAr) للمقرِّر والوثيقة بانتظار قراره؛ تعذّر قراءته يعامله مطفأً كالافتراض
  const endorse = decides && doc?.meta?.status === 'submitted' ? await sponsorEndorseFor(pid).catch(() => false) : false;
  // ما بقي من جولات التحسين قبل اختيار القرار (المرحلة 3 من تقرير خبراء الوثيقة)، للمقرِّر والوثيقة بانتظار قراره
  const round = decides && doc?.meta?.status === 'submitted' ? await reviewRoundFor(pid).catch(() => null) : null;
  // التقييم الذاتي الاختياري (المرحلة 5 من التقرير) للمقرِّر والوثيقة بانتظار قراره: يُعرض على بطاقات المستويات ولا يدخل الدرجة
  const self = decides && doc?.meta?.status === 'submitted' ? await selfAssessmentFor(pid).catch(() => null) : null;
  // دوره وهل يقرّر: الواجهة تخفي أزرار القرار لمن لا يقرّر، والخادم هو المرجع (decisionGate)
  const team = t.role ? { my_role: t.role, can_decide: decides, ...(decides ? {} : { reason: (await import('./advisor.ts')).notDeciderAr((t as any).x) }) } : {};
  return { success: true, doc, ...(person || {}), ...team, clean_download: e?.clean_download === true, ...(endorse ? { sponsor_endorsement: true } : {}), ...(round ? { round } : {}), ...(self ? { self_scores: self } : {}), pdf: await docTicket(`expert-${e.id}`, doc), ...(rubric ? { rubric } : {}), ...(ai ? { ai } : {}), ...(changeRequest ? { change_request: changeRequest } : {}), ...(changes ? { changes } : {}), ...(annexes ? { annexes } : {}), ...(coreUpdate ? { core_update: coreUpdate } : {}), ...(cardNote ? { card_note: cardNote } : {}), ...(cardApproval ? { card_approval: cardApproval } : {}) };
}

// ── مسيرة الوثيقة من البوابة (الوثيقة الحية، المرحلة الأولى) ──
// المسيرة بنسخها وقراراتها، ومقارنة أي نسختين (افتراضيًا خط الأساس مقابل الأحدث)، وتقييم خط الأساس بالمعيار نفسه.
// القراءة (المسيرة وملف النسخة) لفريق الدفعة كله (requireTeamOfDoc)، والكتابة (تقييم خط الأساس) للمقرِّر وحده (requireDeciderOfDoc)
async function requireTeamOfDoc(e: any, pid: string) {
  if (!isUuid(pid)) throw new Fail('بيانات ناقصة');
  const t = await teamRoleForDoc(e, pid);
  if (!t.sees) throw new Fail('المسيرة لمستشار المشارك وفريق دفعته وحدهم', 403);
  // عضو الاطلاع بمفتاح رؤية الجهة نفسه الذي يحكم الوثيقة (قرار المالك 1.2)
  if (!t.decides) requireVisible(await visibilityOfParticipant(pid), 'asg_models');
  // المسيرة وملفات النسخ تحمل تقييمات المراجعين: للمستقل بعد أن تنتهي مهمته، وهوية صاحبها: لرئيس اللجنة بعد أن يكتب ملخصها
  if (!t.decides && (await docBlind(e, pid, false, true)).blind) throw new Fail(PANEL_AR.independentLocked, 403, 'independent');
  return t;
}
async function requireDeciderOfDoc(e: any, pid: string): Promise<'advisor' | 'deputy'> {
  if (!isUuid(pid)) throw new Fail('بيانات ناقصة');
  const t = await teamRoleForDoc(e, pid);
  if (!t.sees) throw new Fail((await import('./advisor.ts')).notDeciderAr(null), 403);
  if (!t.decides) throw new Fail((await import('./advisor.ts')).notDeciderAr((t as any).x), 403, 'not_decider');
  return t.as as 'advisor' | 'deputy';
}
export async function capstoneJourney(e: any, b: Body) {
  const { pid } = await docPid(e, b);
  const t = await requireTeamOfDoc(e, pid);
  const journey = await docJourneyFor(pid, 'staff');
  const compare = await compareFor(pid, b.from || null, b.to || null).catch((e) => { if (b.from && b.to) throw e; console.error('capstone compare:', e); return null; });
  // دوره وهل يقرّر كما في الوثيقة: المعيار (لتقييم خط الأساس) للمقرِّر وحده، ولغيره المسيرة بلا بريد أصحابها (الحد الأدنى)
  const team = t.role ? { my_role: t.role, can_decide: t.decides } : {};
  if (!t.decides) return { success: true, ...team, journey: withoutEmails(journey), compare };
  return { success: true, ...team, journey, compare, rubric: await reviewRubricFor(pid).catch(() => null) };
}
// قيم البريد في المسيرة لعضو الاطلاع والنائب غير المعتمد تُحذف، ويبقى ما سواها (الدور والتاريخ)
const EMAILISH = /^[^\s@]+@[^\s@]+$/;
function withoutEmails(x: any): any {
  if (Array.isArray(x)) return x.map(withoutEmails);
  if (!x || typeof x !== 'object') return x;
  const out: any = {};
  for (const [k, v] of Object.entries(x)) out[k] = typeof v === 'string' && EMAILISH.test(v.trim()) ? null : withoutEmails(v);
  return out;
}
// ملف أي نسخة محفوظة من لقطتها (المرحلة الرابعة): قراءة، لمن يرى المسيرة، ويُسجَّل الاطلاع باسمه
export async function capstoneSavedDoc(e: any, b: Body) {
  const { pid } = await docPid(e, b);
  const t = await requireTeamOfDoc(e, pid);
  const [saved, unread] = await Promise.all([versionDocFor(pid, b.version_id, `expert-${e.id}`), isLevelHidden(pid)]);
  // والتذكرة من الوثيقة التي تصله، فلا يرفض ملفها
  const seen = unread ? hideDocLevels(saved.doc) : null;
  const out = seen ? { ...saved, doc: seen, pdf: await docTicket(`expert-${e.id}`, seen) } : saved;
  await audit('system', e.email, 'expert.saved-doc', 'participants', pid, null, { version: (out.doc.meta as any).saved?.version ?? null, ...(t.role ? { team_role: t.role } : {}) });
  return out;
}
// تقييم خط الأساس يكتب: للمقرِّر وحده، بصفته الفعلية
export async function capstoneBaselineAssess(e: any, b: Body) {
  const pid = String(b.participant_id || '');
  const as = await requireDeciderOfDoc(e, pid);
  return assessBaseline(pid, b, { email: e.email, actor: 'system', as });
}

// ── إجابات القياس من البوابة: لمستشار الدفعة فيمن يشرف عليهم (قرار المالك 2026-11-11) ──
// الدالة نفسها التي تراها الإدارة، ويُسجَّل الاطلاع باسم الخبير. الخبير المسند بطلب خدمة وحده لا يراها.
export async function assessmentAnswers(e: any, b: Body) {
  const pid = String(b.participant_id || '');
  await requireAdvisorOf(e, pid);
  requireVisible(await visibilityOfParticipant(pid), 'adv_answers');
  // قبل حفظ قراءة دليله لا تُفتح إجاباته ولا يُكتب اطلاع عليها
  if (await isLevelHidden(pid)) throw new Fail('تظهر إجاباته بعد قراءة دليله', 403, 'level_hidden');
  return answersReview(pid, b.assessment_id, { type: 'system', email: e.email, action: 'expert.answers-view' });
}

// ── الختامي والمعالم من البوابة: لمستشار الدفعة ──
// بلا مفتاح adv_final_edit يرى المستشار الدرجة والقرار وحدهما: الأصوات والتعديلات وأسماء أصحابها لا تخرج (N6)
export async function finalGet(e: any, b: Body) {
  const pid = String(b.participant_id || '');
  // من يصوّت يقرأ (2ب: النائب المعتمد)؛ ومن لا يقرّر يبقى على نطاق المستشار القائم كما كان
  await finalDeciderOf(e, pid).catch(async (err) => { if ((err as any)?.code === 'not_decider') return await requireAdvisorOf(e, pid); throw err; });
  const r0: any = await F.get(b, actorOf(e));
  const gated: any = await finalGatedFor(r0, pid);
  const r: any = gated?.success && await isLevelHidden(pid) ? hideFinalExam(gated) : gated;
  if ((await visibilityOfParticipant(pid)).adv_final_edit !== false) return r;
  const rec = r.record ? { status: r.record.status, score: r.record.score, decision: r.record.decision, decided_at: r.record.decided_at } : null;
  return { ...r, record: rec, approval: null, vote_block: null, can_withdraw: false, read_only: true };
}
// جهة الختامي (المرحلة 2ب): بوابة الفريق نفسها التي يمر بها قرار الوثيقة (initiativeRoleOf). النائب المعتمد يقرّر بصفة deputy،
// وعضو الاطلاع والنائب غير المعتمد 403 not_decider. القائد ومن لا دور له في فريق مفعّل (roleFor يرد null خارجه) يمرّان
// بـrequireAdvisorOf كما كان حرفيًا، فسلوك الدفعة غير المفعّلة مطابق: من في نطاق المستشار يقرّر بصفة lead
export type FinalDecider = { as: 'lead' | 'deputy'; role: 'lead' | 'deputy_approved'; team: boolean };
export async function finalDeciderOf(e: any, pid: string): Promise<FinalDecider> {
  requireJourney(e);
  if (!isUuid(pid)) throw new Fail('بيانات ناقصة');
  const p = must(await db.from('participants').select('id, organization_id, is_demo').eq('id', pid).maybeSingle()) as any;
  if (p) {
    const { initiativeRoleOf, notDeciderAr } = await import('./advisor.ts');
    const x = await initiativeRoleOf(e, p);
    // القائد (ومنه خبير المجموعة والمشرف العام) يُقبل مباشرة كـdecisionGate، فلا تختلف البوابتان على الشخص نفسه
    if (x.role === 'lead') return { as: 'lead', role: 'lead', team: false };
    if (x.role === 'deputy_approved') return { as: 'deputy', role: 'deputy_approved', team: true };
    if (x.role === 'reviewer' || x.role === 'deputy') throw new Fail(notDeciderAr(x), 403, 'not_decider');
  }
  await requireAdvisorOf(e, pid);
  return { as: 'lead', role: 'lead', team: false };
}
async function requireFinalEdit(e: any, b: Body): Promise<FinalDecider> {
  const pid = String(b.participant_id || '');
  const d = await finalDeciderOf(e, pid);
  requireVisible(await visibilityOfParticipant(pid), 'adv_final_edit');
  return d;
}
export async function finalSave(e: any, b: Body) {
  await requireFinalEdit(e, b);
  const r: any = await F.save(actorOf(e), b);
  return await isLevelHidden(String(b.participant_id || '')) ? hideFinalExam(r) : r;
}
// صوت البوابة بصفته الفعلية: القائد lead (قرار 8.6؛ advisor يبقى مقروءًا في الأسطر القديمة)، والنائب المعتمد deputy.
// signer_role حقل مستقل لدور التوقيع، فلا يختلط بـrole حساب المدير. قائمة committee تمنع القائد والنائب سواء
export const finalVoteActor = (e: any, d: Pick<FinalDecider, 'as' | 'role'> = { as: 'lead', role: 'lead' }) => ({ ...actorOf(e), as: d.as, signer_role: d.role });
export async function finalVote(e: any, b: Body) { const d = await requireFinalEdit(e, b); return F.vote(finalVoteActor(e, d) as any, b); }
export async function milestone(e: any, b: Body) { await requireAdvisorOf(e, String(b.participant_id || '')); return participantMilestone(actorOf(e), b); }

// ── القاعة من البوابة: دفعات المستشار وحدها ──
// can_control: الواجهة لا تعرض أزرارًا يرفضها الخادم (مفتاح «إدارة القاعة الحية» للدفعة)
export async function hall(e: any, b: Body) {
  await requireAdvisorCohort(e, b.cohort_id);
  const [state, vis] = await Promise.all([H.adminState(b), visibilityOfCohort(String(b.cohort_id))]);
  return { ...state, can_control: vis.adv_hall_control };
}
export async function hallOpen(e: any, b: Body) { await requireAdvisorCohort(e, b.cohort_id); requireVisible(await visibilityOfCohort(String(b.cohort_id)), 'adv_hall_control'); return H.open(actorOf(e), b); }
async function hallSessionOf(e: any, b: Body) { const s = await H.adminSession(b); await requireAdvisorCohort(e, s.cohort_id); requireVisible(await visibilityOfCohort(s.cohort_id), 'adv_hall_control'); }
export async function hallStep(e: any, b: Body) { await hallSessionOf(e, b); return H.step(actorOf(e), b); }
export async function hallSplit(e: any, b: Body) { await hallSessionOf(e, b); return H.split(actorOf(e), b); }
export async function hallAssign(e: any, b: Body) { await hallSessionOf(e, b); return H.assign(actorOf(e), b); }
export async function hallClose(e: any, b: Body) { await hallSessionOf(e, b); return H.close(actorOf(e), b); }

// السجل الكامل لتبويب «السجل» (تصور 2026-11-23): من التسجيل إلى اليوم، صفحة صفحة بمؤشر زمني (before)، ومرشح بالنوع.
// قراءة فقط. المصادر الصغيرة (القياس والنماذج والحضور والجلسات والمبادرة والملاحظات) تُقرأ كاملة، وسجل التدقيق وحده
// يُقرأ صفحة: limit+1 صفًا أقدم من المؤشر، فكل ما لم يُقرأ منه أقدم مما قُرئ، فلا يسقط سطر بين صفحتين
export async function participantTimeline(b: Body) {
  const id = String(b.participant_id || '');
  if (!isUuid(id)) throw new Fail('بيانات ناقصة');
  // مؤشر مركب (الوقت ثم المفتاح الثابت، observations.js): الأسطر في الوقت نفسه لا تسقط بين صفحتين ولا تتكرر
  const cur = parseTimelineCursor(b.before);
  const before = cur ? String(b.before) : null;
  const types = Array.isArray(b.types) ? b.types.filter((t: unknown) => TIMELINE_TYPES.includes(String(t))) : null;
  const limit = TIMELINE_PAGE;
  const { data: p } = await db.from('participants').select('id, created_at, profile_completed_at').eq('id', id).maybeSingle();
  if (!p) throw new Fail('المشارك غير موجود', 404);
  const wantAudit = !types?.length || types.some((t: string) => ['account', 'decision', 'assessment', 'initiative', 'attendance', 'note'].includes(t));
  let audits: any = db.from('audit_log').select('*').or(`entity_id.eq.${id},actor.eq.${id}`);
  // ما شارك المؤشر وقته يُقرأ أيضًا (lte)، وما عُرض منه في الصفحة السابقة يُستبعد بالمعرّف إن كان المؤشر سطر سجل
  if (cur) {
    audits = audits.lte('created_at', cur.at);
    const aid = cursorAuditId(cur);
    if (aid) audits = audits.or(`created_at.lt.${cur.at},id.lt.${aid}`);
    else if (cur.key == null) audits = audits.lt('created_at', cur.at);
  }
  const safe = (r: any) => (r?.error ? [] : r?.data || []);
  const [login, assessments, placements, models, attendance, sessions, capstone, history, observations] = await Promise.all([
    db.from('auth_sessions').select('created_at').eq('participant_id', id).order('created_at', { ascending: true }).limit(1),
    db.from('assessments').select('started_at, submitted_at, instruments(kind)').eq('participant_id', id),
    db.from('placements').select('approved_at, source').eq('participant_id', id),
    db.from('model_submissions').select('*, learning_models(title_ar)').eq('participant_id', id),
    db.from('workshop_attendance').select('checked_in_at, workshop_sessions(title_ar)').eq('participant_id', id),
    db.from('coaching_sessions').select('status, starts_at, experts(full_name)').eq('participant_id', id),
    db.from('capstones').select('submitted_at, approved_at').eq('participant_id', id).maybeSingle(),
    wantAudit ? audits.order('created_at', { ascending: false }).order('id', { ascending: false }).limit(limit + 1) : Promise.resolve({ data: [] }),
    OB.listFor(id).catch(() => []),
  ]);
  const { rows, next } = fullTimelineOf({
    participant: p, firstLogin: safe(login)[0]?.created_at || null,
    assessments: safe(assessments), placements: safe(placements), models: safe(models),
    attendance: safe(attendance).map((x: any) => ({ at: x.checked_in_at, title: x.workshop_sessions?.title_ar || null })),
    sessions: safe(sessions).map((s: any) => ({ status: s.status, starts_at: s.starts_at, expert: s.experts?.full_name || null })),
    capstone: capstone.error ? null : capstone.data || null, history: await OB.namedHistory(safe(history)), observations: observations as any[],
  }, { before, types, limit });
  return { success: true, rows, next };
}
