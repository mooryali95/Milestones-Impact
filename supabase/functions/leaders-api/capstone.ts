// ════════════════════════════════════════════════════════════════
// مشروع التخرج القيادي: وثيقة المبادرة للمشارك والمستشار والراعي والجهة
// ════════════════════════════════════════════════════════════════
// الوثيقة لا تخزّن محتوى خاصًا بها: فصولها تسليمات النماذج التعليمية،
// واسم المبادرة من بطاقتها، والنوع من نطاق عمل المشارك، والمسار من
// تسكينه، والجهة والدفعة من مصدريهما. جدول capstones يحمل الحالة وحدها:
// التسليم، ومعيار المستشار، وتأييد الراعي، والاعتماد، ولقطة المعتمد.
// المسار: مسودة ← تسليم (اكتمال وجاهزية 80%) ← مراجعة المستشار (إعادة
// للتحسين مرة، أو قبول بمعيار) ← تأييد الراعي برابط خاص ← اعتماد.
import { CHECK_CHAPTERS } from './stuck.js';
import { draftHidden } from './chapter-phase.js';
import { cardPendingRef, docResubmitUntil, docReturnRef } from './participant-waiting.js';
import { withSharedReads } from './batch-reads.ts';
import { allFor, actionDeadline, audit, closeParticipantWaiting, CONFIG, decidersOf, resolveNotes, db, Fail, hash, logConsent, mailButton, must, publicDb, randomToken, reviewMail, mailLater, sendMail } from './core.ts';
import { bdi, mailHello, mailNote, mailShell, mailText, mailTitle } from '../_shared/mail.ts';
import { approvalEvidence, award, CAPSTONE_LOCKED, examplesFor, initiativeFor, mePayload, openChangeRequestOf, participantPriority } from './participant.ts';
import { CHANGE_REQUEST_AR, changeRequestView, chapterOpen, cleanChangeRequest, dueLineAr, SUMMARY_CHAPTER } from './capstone-change-request.js';
import { decisionPath } from './decision-form.js';
import { capstoneSettingsMany, capstoneSettingsOf, cohortOf, cohortsMany, contentLevelsFor, defaultProgramId, finalEvalOfCohort, gradingEndOf, programEndOf } from './programs.ts';
import { capstoneEndState, finalConfig, projectShare, todayUtc } from './final.js';
import { emailsOf } from './account-emails.ts';
import { PRIOR_ORG_AR } from './prior-org.js';
import { priorOrgOf } from './prior-org.ts';
import { refuseOwn } from './own-work.ts';
import { capstoneReturns } from './past-returns.ts';
import { sameValue, seenOf, seenToken, staleSeen } from './queue-guard.ts';
import { answeredModels, approvalOf, PLACEMENT_COLS, cardGateOf, viewTable, workMinutes, coordPermissions, coordSeesAllStates, isEmail, MIN_COHORT, linkAfterDecisionOk, LINK_CLOSED_AR, normalizeEmail, overallLevel, profileKey, rubricPriority, trackKey } from './logic.js';
import { summaryFromCard } from './business-case.js';
import { gradeAuthors, gradeWait, isGradeAuthor, mailKey, sameDeciderAr } from './grade-wait.js';
import { trackManifest } from './track-manifest.js';
import { unseenNew } from './track-history.ts';
import {
  APPROVAL_POINTS, bindAnswers, canWithdraw, charterBinds, canSubmit, submitTasks, closingAr, closingExcluded, closingLevel, closingLock, closingOpened, closingState, cardGate, cardBoundChapters, cardWaitLineAr, cardPendingNote, CARD_PENDING_MAIL_AR, capstoneChecks, capstoneModels, CHARTER_KEY, cardTeamActionOpen, cleanRubric, decisionState, costSummary, docLevelsFor, MAX_REVISIONS, READY_MIN, returnKind,
  capstoneSubmitted, capstoneListRows, capstoneState, chapterLevel, levelsView, levelCriteria, GENERAL_DIM, dateAr, withoutReviewLevels, CHAPTER_STANDING_AR, chapterFlags, CLOSING_CHAPTERS, isClosingChapter, displayJoins, LIVE_READINESS, modelFields, readiness, AUTHENTICITY_AR, effectiveRubric, DOC_SCALE_ID, rubricScore, RUBRIC_LEVEL_NAMES_AR, SCOPE_TITLES, sectionState, withChapterGaps, STATUS_TITLES, trackProject, sponsorEmailFrom, SPONSOR_LINK_EXPIRED_AR, ADVISOR_APPROVAL_AR, SPONSOR_LINK_APPROVED_AR, sponsorReminderDue, sponsorState, sponsorWarnings, SLA_MAX_DAYS } from './capstone.js';
import { CLEAN_FORMATS, docExportGuard, EXPORT_GUARD_AR, exportContent, exportScope } from './export-plan.js';
import { APPROVAL_SLA_AR, CAPSTONE_WITHDRAW_AR, DECIDER_AR, DOC_TERMS_AR, DOC_VERIFY_AR, doerAr, doerKind } from './labels.js';
import { GATE_ACTIONS, gateDecisions } from './closure.js';
import { APPROVAL_ROLES, capstonePath, finalScoreView, PATH_ACTIONS, pathEmails, returnsLeft } from './capstone-path.js';
import { staffPeople } from './staff-people.ts';
import { docFingerprint, freezeIssued, issuedFingerprint, rejectionStats, verifyKey } from './doc-quality.js';
import { docFormFor } from './doc-form.js';
import { adminChoice, docOptionsView, effectiveQr, qrExportReason, withAdminQr, withOwnerQr } from './doc-options.js';
import { missingColumn, missingTable } from './missing-column.ts';
import { panelCurrent, participantPanelView, participantSafe, staffSafe } from './panel.js';
import { chapterTally, docCompleteness, fullyComplete } from './doc-summary.js';
import { cohortIdentity } from './cohort-identity.js';
import { capstoneStage, CARD_STATE_KEYS, cardStateKey, initiativeStageKey, initiativeStageLabel, INITIATIVE_STAGE_KEYS, INITIATIVE_STAGE_LABEL, stageCtxOf } from './capstone-stage.js';
import { cardWaitingFor, gradeWaitingFor, inReadyBand, READY_BANDS, SLA_PARTY, waitedDays, waitingFor, waitingSince } from './capstone-views.js';
import { APPEAL_REASON_MIN, docScoreLineAr, holdBeforeApproval, holdReason, passFormulaOf, reviewRights } from './pass.js';
import { employerOf } from './countries.js';
import { docTicket, pdfTicket } from './pdf-ticket.ts';
import { RUBRIC_LOCK_KINDS, RUBRIC_LOCK_SKIP } from './pass-settings.js';
import type { Admin } from './admin.ts';
import { trackingFor, trackingOf } from './tracking.ts';
import { approvedArchives, archivedVersions, currentFinals } from './initiative-archive.ts';
import { get as finalGet } from './final.ts';
import { profileFor } from './profiles.ts';
import { counted, orgVisible, simulated } from './counting.ts';
import { changesView, printedReview, sectionsFromBuild, versionDoc, versionFingerprint, versionSnapshot } from './capstone-versions.js';
import { assessmentRow } from './capstone-assessments.js';
import { BASELINE_REASON_MIN, CARD_AUDIT_ACTIONS, cardItems, mergeJourney, revisionsSinceBaseline, compareOptions, compareView, currentBaseline, defaultPair, evolutionView, growthView, journeyItems, JOURNEY_AR, LIVE } from './capstone-journey.js';
import { cleanSelfScores, leaderGrowthAr, selfGapView } from './doc-loop.js';
import { annexTimeline } from './capstone-annexes.js';
import { CHECKPOINTS, pinBenefitPlan } from './tracking.js';
import { chapterDiff } from './capstone-versions.js';
import { chapterSinceView, noteAuthorOf, noteByView } from './chapter-follow.js';
import { withThreads } from './chapter-notes.ts';
import { chapterNoteOnly } from './model-review.js';
import { cleanReason, cohortEnded, coreBase, coreEditable, coreUpdateState, CORE_UPDATE_AR, decisionError, earlierVerify, participantView, pendingOf, pendingSent, restorePlan } from './capstone-core-update.js';
import { orgShared } from './org-share.js';
import { isLevelHidden } from './level-view.ts';
import { SECOND_AR, SECOND_NOTE_MIN } from './capstone-second.js';
import { acceptSecond, regradePatch, sponsorAcceptStep } from './capstone-second-floor.js';

type Body = Record<string, any>;

const SPONSOR_DAYS = 21;
const MODEL_COLS = 'id, key, dimension, sort, min_level, active, scopes, capstone_sort, title_ar, icon, summary_ar, points, fields';

async function levelsOf(participantId: string) {
  const [rows, earlier] = await Promise.all([db.from('placements').select(PLACEMENT_COLS).eq('participant_id', participantId), approvalEvidence(participantId)]);
  const pl = must(rows) as any[] ?? [];
  const a = approvalOf(pl, earlier);
  return { levels: a.levels as Record<string, string>, opened: a.opened, provisional: a.provisional, since: a.since };
}

// حصة مكوّن المشروع (الوثيقة) في النتيجة النهائية بالمئة، من إعداد برنامج دفعة المشارك. تعذّر القراءة: null فلا يُعرض السطر.
// ومعها آخر يوم لإعادة إرسال الوثيقة المعادة بعد انتهاء الدفعة (capstoneEndState في final.js)، وnull في غير المهلة
async function endStateOf(p: any, status: string | null) {
  const { cohort } = await cohortOf(p);
  const cfg = await finalEvalOfCohort(cohort).catch(() => null);
  return { cfg, st: capstoneEndState(status, { ends: await gradingEndOf(p), config: cfg }) };
}
// الوثيقة مغلقة (انتهت مهلة إعادة التقديم بعد الدفعة، endStateOf «zero»): submit يرفضها، فلا يبقى «ينتظرك» بعمل لا يُستطاع.
// يُفحص عند قراءة المركز (messages.list) وصفحة المبادرة، فلا حدث يُنتظر. تعذّر القراءة لا يغلق شيئًا
export async function closeWaitingIfCapstoneClosed(p: any): Promise<boolean> {
  try {
    const { data, error } = await db.from('capstones').select('status').eq('participant_id', p.id).maybeSingle();
    if (error) return false;
    if ((await endStateOf(p, (data as any)?.status || 'draft')).st.state !== 'zero') return false;
    await closeParticipantWaiting(p.id);
    return true;
  } catch { return false; }
}
async function projectFinalOf(p: any, status: string | null): Promise<{ weight: number | null; resubmit_until: string | null }> {
  try {
    const { cfg, st } = await endStateOf(p, status);
    return { weight: projectShare(finalConfig(cfg)), resubmit_until: st.state === 'grace' ? st.until : null };
  } catch { return { weight: null, resubmit_until: null }; }
}
// ── بناء الوثيقة من مصادرها ──
async function build(p: any) {
  const scope = p.work_scope || null;
  // النماذج وحقولها بمستوى المحتوى (الموحد في الدفعة المتجانسة)، والمسار والأولوية من قياسه
  // ما لا يعتمد على المستوى يُقرأ معه لا بعده (ب2 من تصور السرعة). الرفض «locked» وحده يرمي هنا: قراءات db تعيد خطأها ولا ترميه،
  // والإعداد النافذ (capstoneSettingsOf) والبريد (strict=false) لا يرميان
  const [{ levels, provisional, since, content, track }, models, subs, cap, cfg, own] = await Promise.all([
    levelsOf(p.id).then(async ({ opened, ...l }) => {
      if (!opened) throw new Fail('تُفتح وثيقة مبادرتك بعد اعتماد مسارك', 403, 'locked');
      const key = trackKey(l.levels);
      const [content, track] = await Promise.all([
        contentLevelsFor(p, l.levels),
        key ? db.from('tracks').select('key, title_ar, priority_dimension').eq('key', key).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      return { ...l, content, track };
    }),
    db.from('learning_models').select(MODEL_COLS).not('capstone_sort', 'is', null),
    db.from('model_submissions').select('id, model_id, status, rating, feedback_ar, answers, updated_at, reviewed_at, reviewed_by, submitted_at, review_owner').eq('participant_id', p.id),
    db.from('capstones').select('*').eq('participant_id', p.id).maybeSingle(),
    capstoneSettingsOf(p),
    ownEmailsOf(p, false),
  ]);
  const by = Object.fromEntries((subs.data || []).map((s: any) => [s.model_id, s]));
  const all = must(models) ?? [];
  // محور الأولوية للمشارك نفسه (التعادل بمؤشراته)، وافتراض المسار عند غيابها.
  // وزن المعيار لا يُضاعف إذا تساوت المستويات الثلاثة (rubricPriority).
  const priority = await participantPriority(p.id, levels, (track as any).data?.priority_dimension || null);
  const weighted = rubricPriority(levels, priority);
  // العنوان المعروض للمشارك وراعيه: ملف التعريف، وإلا عنوان المسار
  const profile = await profileFor(levels, priority);
  if ((track as any).data && profile?.title_ar) (track as any).data = { ...(track as any).data, title_ar: profile.title_ar };
  // قاعدة «لا فقد»: فصل كتب فيه المشارك قبل أن يُرفع مستواه يبقى في وثيقته، غير مطلوب
  const kept = answeredModels(subs.data || []);
  const mine = capstoneModels(all, content, scope, kept, cfg);
  const charter = mine.find((m: any) => m.key === CHARTER_KEY);
  const charterAnswers = charter ? by[charter.id]?.answers || {} : {};
  const initiative = String(charterAnswers.title || '').trim() || null;
  // نهاية برنامج المشارك للفصلين الختاميين (closingState): نهاية دفعته، وإلا انتهاء مبادرته من بطاقتها
  const end = await programEndOf(p, since, charterAnswers);
  const docStatus = (cap as any).data?.status || null;
  // الإعداد النافذ قبل الفصول: معيار الفصل (chapterLevel) من المعيار النافذ للدفعة (effectiveRubric)، لا من الأصل
  // الإعداد كله لا معياره وحده: مراسي القيادة تتبع closing_for أيضًا (effectiveRubric)
  const rubricDef = cfg ?? null;
  const sections = mine.map((m: any) => {
    const sub = by[m.id];
    const fields = modelFields(m, content, scope, priority, sub?.answers || null, since);
    const answers = bindAnswers(fields, sub?.answers || {}, m.key === CHARTER_KEY ? null : charterBinds(charterAnswers));
    // مستوى قاعدة الختامي وحدها (closingLevel): كل المستويات كالتأسيسي حين يؤجلهما البرنامج للجميع. مستوى الفصل نفسه في chapterLevel
    const lv = closingLevel(content?.[m.dimension], cfg);
    const closing = closingState(m.key, lv, end, Date.now(), docStatus);
    const base = sectionState(m, fields, { ...sub, answers });
    // الختامي (للتأسيسي، أو لكل المستويات بإعداد البرنامج closing_for): خارج التقديم الأول دائمًا (closingExcluded بلا حالة: لا جاهزية ولا منع، later)،
    // ويبقى later بعد الاعتماد فلا تنزل جاهزية وثيقة معتمدة بفصل ختامي فارغ، ومقفل للكتابة حتى يُفتح
    // (deferred: آخر أسبوعين إن عُرفت النهاية، وإلا اعتماد الوثيقة) بسطر سببه وشرط فتحه
    const state = closing.deferred ? { ...base, counted: false, deferred: true, opens_at: closing.opens_at, deferred_ar: closingAr(closing), lock_ar: closingLock(m.key, lv, end, Date.now(), docStatus) }
      : closingExcluded(m.key, lv) ? { ...base, counted: false, later: true } : base;
    // موقع الفصل من مستوى الوثيقة للمستشار والمراجع (المرحلة 4): مما حُسب هنا نفسه، لا قاعدة ثانية
    return { model: m, fields, answers, sub, state, closing: isClosingChapter(m.key, lv), chapter: chapterLevel(m, fields, state, content, levels, rubricDef) };
  });
  const checks = capstoneChecks({
    // content: الفحص المانع تنبيه لمن مستواه تأسيسي في إطار فصله (blockingFor). blocking: فحوص البرنامج المانعة (م5)
    scope, ownEmails: own, content, blocking: cfg.blocking,
    models: Object.fromEntries(sections.map((s: any) => [s.model.key, { ...s.model, fields: s.fields }])),
    answers: Object.fromEntries(sections.map((s: any) => [s.model.key, s.answers])),
  });
  const ready = readiness(sections.map((s: any) => s.state), checks);
  // provisional: مستواه مبدئي لم يُثبت، فلا يُعرض مساره في الوثيقة معتمدًا
  return { levels, provisional, content, scope, priority, weighted, project: trackProject(all, levels, scope, priority, kept, cfg), track: (track as any).data || null, capstone: (cap as any).data || null, sections, checks, readiness: ready, initiative, charter: charterAnswers, charterSub: charter ? by[charter.id] || null : null, own, cfg,
    // معايير بلا إطار (تحت «عام») من مصدر معيار الفصول نفسه، فيقرؤها الملحق (levelsView) معه
    general_criteria: levelCriteria(GENERAL_DIM, levels, rubricDef) };
}

const sectionView = (s: any) => ({
  id: s.model.id, key: s.model.key, title: s.model.title_ar, icon: s.model.icon || '◆', dimension: s.model.dimension, points: s.model.points,
  complete: s.state.complete, missing: s.state.missing.length,
  // أسماء الحقول الناقصة نفسها (لوحة حالة الفصول، تصور لوحة الفجوات م1): عناوين حقول النموذج لا إجابات المشارك
  missing_fields: s.state.missing,
  // مفاتيحها بالترتيب نفسه: القفزة إلى الحقل بالمفتاح أولًا (sec-<فصل>-<مفتاح>)
  missing_keys: s.state.missing_keys || [],
  // زمن الفصل بالدقائق من حقوله الظاهرة المطلوبة (workMinutes): مصدر خط الوثيقة الواحد
  minutes: workMinutes(s.fields), status: s.state.status, rating: s.state.rating,
  // فصل لا حقل مطلوبًا فيه للمشارك: لا يُحسب في الجاهزية (readiness)، فيُعرض «اختياري» لا «مكتمل»
  // الختامي المفتوح خارج التقديم الأول (later) ليس «اختياريًا»: له وسمه
  ...chapterFlags(s.state, s.closing),
  // الفصل الختامي المؤجل: مقفل حتى آخر أسبوعين من برنامجه (closingState)
  ...(s.state.deferred ? { deferred: true, opens_at: s.state.opens_at, deferred_ar: s.state.deferred_ar, lock_ar: s.state.lock_ar } : {}),
  ...(s.state.later ? { later: true } : {}),
  // آخر حفظ للفصل: منه تُشتق إشارات التعثر في الواجهة (stuck.js)، ولا يُخزَّن شيء جديد
  updated_at: s.sub?.updated_at || null,
  // «الوثيقة الحية»: ملاحظة الخبير على الفصل ووقت قراءته، منهما تُشتق الحالات الأربع و«قرأه خبيرك» و«جديد» (spine.js)
  note: s.sub?.feedback_ar || null, reviewed_at: s.sub?.reviewed_at || null, submitted_at: s.sub?.submitted_at || null,
  // معرّف التسليم ليقيّم المراجع الفصل من بطاقة المبادرة نفسها (لا من «التعلم»)
  sub_id: s.sub?.id || null,
  // ملاحظة الفصل وقراءته (mark_read/note_only) مقصورتان على فصل الوثيقة غير البطاقة (chapterNoteOnly)، كما يفرض reviewSubmissionBy،
  // فلا تظهر لصف البطاقة أزرار يرفضها الخادم؛ للبطاقة قرارها في لوحة القرار
  chapter_note: chapterNoteOnly(s.model),
  // مستوى المشارك في إطار الفصل، وموقع الفصل منه (مطلوب، اختياري، باقٍ بقاعدة «لا فقد»)، ومعيار المستوى (chapterLevel)
  level: s.chapter.level, standing: s.chapter.standing, kept_fields: s.chapter.kept_fields, criteria: s.chapter.criteria,
});

// ملحق المراجع: levelsView في capstone.js (المرحلة 24، مصدر واحد قابل للاختبار)

// by: من قرر فعلًا (decidersOf)، يقرؤه المشارك بالدور وحده (doerAr): «فريق البرنامج» حين قررت الإدارة
function reviewView(c: any, full = true, by = 'advisor') {
  if (!c || !['returned', 'accepted', 'approved'].includes(c.status) && !c.review_note) return null;
  return {
    score: full ? c.score : null, scores: full ? c.scores : null, notes: c.notes || {}, note: c.review_note || null,
    reviewed_at: c.reviewed_at, by: doerKind(by),
  };
}
// قرارات المراجعة التي يُقرأ منها «من قرر» في التدقيق
export const DECISION_ACTIONS = ['capstone.accept', 'capstone.return'];
const sponsorView = (c: any) => (c?.sponsor_status || c?.sponsor_waived ? {
  name: c.sponsor_name, status: c.sponsor_status, state: sponsorState(c), at: c.sponsor_at, note: c.sponsor_note, waived: !!c.sponsor_waived,
} : null);

// فصل البطاقة في وثيقة المشارك وحالة تسليمه؛ null إن لم تكن البطاقة من فصول وثيقته
// bound: الفصول المرتبطة بالبطاقة (cardBoundChapters)، لبند «راجع بطاقتك» حين تُعاد
// gate: إعداد الدفعة (cardGateOf) يقرؤه cardGate في canSubmit وsubmitTasks؛ غيابه (null) يعني اشتراط الاعتماد
const cardOf = (d: any, gate: string | null = null) => {
  const c = d.sections.find((s: any) => s.model.key === CHARTER_KEY);
  return c ? { status: c.state.status, gate, bound: cardBoundChapters(d.sections.map((s: any) => ({ key: s.model.key, title: s.model.title_ar, fields: s.fields }))) } : null;
};

// مدخلات الزر وقائمة المهام (canSubmit وsubmitTasks): واحدة للعرض والإرسال. sponsor: بريد راعٍ صحيح، يقرؤه اشتراط البرنامج للراعي
const gateOf = (d: any, status: string, card: any, keys = false) => ({
  status, scope: d.scope, initiative: d.initiative, card, readiness: d.readiness, checks: d.checks, sponsor: !!sponsorEmailFrom(d.charter, d.own),
  sections: d.sections.map((s: any) => ({ ...s.state, ...(keys ? { key: s.model.key } : {}), title: s.model.title_ar })),
});

// من قرر في البطاقة المعادة: آخر submission.review عليها، والافتراضي المستشار
// حالة الوثيقة للعرض والطباعة (capstone-stage.js): الحقوق ومهلها من reviewRights، وسبب الإبقاء «مقيَّمة» من holdReason.
// الدرجة في السطر للصيغة المركّبة وحدها، كما في سطر الدرجة (passView)
// عدّ فصول الوثيقة لسطر «ملخصك» في الرحلة (doc-summary.js chapterTally): البناء نفسه الذي تقرؤه صفحة المبادرة، فلا يختلف الرقمان
export async function chapterTallyOf(p: any) {
  const d = await build(p);
  return chapterTally(d.sections.map(sectionView));
}

export function stageFor(c: any, cfg: any, formula: number | null, frozen: boolean, extra: Record<string, unknown> = {}) {
  const review = (c?.doc_options as any)?.review;
  const rights = reviewRights(c, review, cfg, todayUtc(), formula ?? 1, frozen);
  const hold = holdReason(c, review, cfg, todayUtc(), formula ?? 1, frozen);
  return capstoneStage({ status: c?.status || 'draft', score: formula === 2 ? c?.score ?? null : null }, stageCtxOf(c, { hold, resubmitUntil: rights.resubmit.until, ...extra }));
}

async function cardDecider(d: any) {
  const sec = d.sections.find((s: any) => s.model.key === CHARTER_KEY);
  const id = sec?.sub?.id;
  if (!id || sec.sub.status !== 'returned') return 'advisor';
  return doerKind((await decidersOf(['submission.review'], [id]).catch(() => ({} as Record<string, string>)))[id]);
}

// ── المشارك ──
// القراءة المتطابقة مرة واحدة في الفتح (withSharedReads): دفعة المشارك وإعداد برنامجه كانا يُقرآن مرات في فتح واحد
export const get = (p: any) => withSharedReads(() => readCapstone(p));
async function readCapstone(p: any) {
  // المستقل عن الوثيقة ولا يرمي يُقرأ معها، فيبقى رفض build («locked») أول ما يصل
  const [d, examples, co, fresh, panel] = await Promise.all([build(p), examplesFor(p),
    cohortOf(p).catch(() => ({ cohort: null })),
    unseenNew(p.id).catch(() => ({ chapter: [] as string[], field: [] as string[] })),
    participantPanelFor(p.id),
  ]);
  // بوابة البطاقة من إعداد الدفعة (cardGateOf)؛ تعذّر القراءة يعني الأصل provisional
  const c = d.capstone;
  const status = c?.status || 'draft';
  const cardSetting = cardGateOf((co as any)?.cohort);
  const card = cardOf(d, cardSetting);
  // مدخلات الزر وقائمة المهام واحدة (submitTasks)، فلا تقول القائمة غير ما يقوله الزر
  const gateIn = gateOf(d, status, card, true);
  const gate = canSubmit(gateIn, d.cfg);
  const reqChapters = requestChapters(d.sections);
  const [pf, , { openReq, sections }, frozen, decider, cardBy, coreState, previous] = await Promise.all([
    projectFinalOf(p, status),
    closeWaitingIfCapstoneClosed(p),
    // طلب التعديل المفتوح (المرحلة الثانية): «مطلوب تعديله قبل» بفصوله وملاحظاتها، وما خارجه مقفل
    // سلسلة ملاحظات كل فصل (المرحلة 7) بعده وحده، فلا تنتظر بقية القراءات
    (async () => {
      const openReq = status === 'returned' ? await openChangeRequestOf(p.id) : null;
      const sections = await withThreads(d.sections.map(sectionView).map((x: any) => ({ ...x, new: (fresh.chapter || []).includes(x.key), new_fields: (fresh.field || []).filter((k: string) => k.startsWith(`${x.key}.`)).map((k: string) => k.slice(x.key.length + 1)),
        ...outsideOf(openReq, x.key) })), d.sections.map((x: any) => x.sub), { viewer: 'participant' });
      return { openReq, sections };
    })(),
    finalFrozenOf(p.id),
    c?.reviewed_at ? decidersOf(DECISION_ACTIONS, [p.id]).then((r) => r[p.id]) : 'advisor',
    card ? cardDecider(d) : null,
    status === 'approved' ? coreStateOf(p, c) : null,
    // مبادرة برنامج سابق ما زالت مدة متابعتها قائمة: تُتابع من هنا إلى نهايتها
    import('./tracking.ts').then((T) => T.previousTracking(p.id)).catch((e) => { console.error('previous tracking:', (e as Error)?.message || e); return [] as any[]; }),
  ]);
  // حالة الوثيقة من المصدر الواحد (capstoneStage): الشارة والمرحلة والسطر والمهلة الواحدة والختم
  const formula = passFormulaOf((co as any)?.cohort);
  const canW = canWithdraw(c, d.sections.map((x: any) => ({ reviewed_at: x.sub?.reviewed_at || null })), d.cfg);
  // توقع القرار للمشارك (تقرير خبراء الوثيقة، المرحلة 2): مهلة المراجع من إعداد البرنامج ووقت التقديم، والسطر من capstoneStage
  const stage = stageFor(c, d.cfg, formula, frozen, { canWithdraw: canW, finalUntil: pf.resubmit_until, reviewer: doerAr(decider), reviewDays: d.cfg.review_days_announced, submittedAt: c?.submitted_at || null });
  return {
    success: true,
    ...(previous.length ? { previous_tracking: previous } : {}),
    tasks: submitTasks(gateIn, d.cfg),
    // وزن الوثيقة في النتيجة من إعداد التقييم النهائي لبرنامج المشارك نفسه (final.js)، لا رقم ثانٍ في الواجهة
    // الصيغة المركّبة (المرحلة هـ): الوثيقة خارج أوزان المنصة، فلا سطر وزن لها
    project_weight: passFormulaOf((co as any)?.cohort) === 2 ? null : pf.weight,
    // المعادة بعد انتهاء الدفعة: آخر يوم لإعادة إرسالها قبل أن تُحسب صفرًا (سطر واحد في صفحة المبادرة)
    resubmit_until: pf.resubmit_until,
    scope: d.scope, scope_title: d.scope ? (SCOPE_TITLES as Record<string, string>)[d.scope] : null,
    // هوية المشارك ملف تعريفه (إطار الأولوية بمستواه فيه، 9 ملفات)، لا المستوى الملخص (قرار المالك 2026-11-25).
    // عمق كل فصل بمستوى إطاره (sections[].level)، وكثافة الصفحة بملف التعريف (spine.js densityFor)
    // البيان الواحد للمسار (track-manifest.js): منه الكثافة والعدسة في الواجهة
    track_key: trackKey(d.levels), profile: (({ profile, profile_level, priority }) => ({ key: profile, level: profile_level, dimension: priority }))(trackManifest(trackKey(d.levels), d.priority)),
    track: d.track ? { title: d.track.title_ar, brief: d.project?.text || null, priority: d.weighted, ...(d.provisional ? { provisional: true } : {}) } : null,
    initiative: d.initiative,
    // اسم النسخة المؤسسية وحجمها من المسار (document-forms.js)، لزر تحميلها
    doc_form: docFormFor({ levels: d.levels, priority: d.priority || null }),
    // «جديد في مستواك» من القاعدة (participant_new_items، track-history.ts): الفصل الجديد، والحقول الجديدة في فصل قائم
    // سلسلة ملاحظات كل فصل (المرحلة 7): الفريق بصفته وحدها، وقبل الترحيل الملاحظة الواحدة (withThreads)
    sections,
    change_request: openReq ? changeRequestView(openReq, reqChapters, todayUtc(), 'participant') : null,
    ...(openReq && !chapterOpen(openReq, SUMMARY_CHAPTER.key) ? { summary_outside: true } : {}),
    checks: d.checks, readiness: d.readiness, ready_min: d.cfg.ready_min,
    // ملخص مقترح من البطاقة لمن كثافته summary: auto (spine.js densityFor)؛ لا يُحفظ حتى يحفظه المشارك
    summary_draft: summaryFromCard(d.charter),
    // تأييد الراعي (قرار المالك 2026-12-02): مطفأ افتراضيًا، فلا مرحلة راعٍ في الشريط ولا وعد بتأييد
    sponsor_endorsement: d.cfg.sponsor_endorsement === true,
    capstone: {
      status, status_title: (STATUS_TITLES as Record<string, string>)[status], summary: c?.summary_ar || '', revisions: c?.revisions || 0, max_revisions: d.cfg.max_revisions,
      submitted_at: c?.submitted_at || null, approved_at: c?.approved_at || null,
      // سحب التقديم قبل بدء المراجعة (canWithdraw): أول ملاحظة أو قرار من المستشار يغلقه
      can_withdraw: canW,
      stage,
      // «اقترح تحديثًا» بعد الاعتماد (المرحلة 4): الزر والشارة وحدهما، بلا رقم نسخة ولا سبب داخلي
      core_update: status === 'approved' ? participantView(coreState) : null,
      // الملاحظات تصل المشارك فور المراجعة، والدرجات بعد الاعتماد
      review: reviewView(c, status === 'approved', decider), sponsor: sponsorView(c),
    },
    // بوابة البطاقة: حالتها ومدة الاعتماد المعتادة، لتقول الواجهة ما ينتظره المشارك
    // gate: إعداد الدفعة (cardGateOf)؛ في غير approval تمضي الرحلة ويُعرض للمشارك سطر واحد (cardWaitLineAr)
    // ok: هل تمر البطاقة لتقديم الوثيقة (cardGate، القاعدة نفسها في canSubmit)، تقرؤه الواجهة بـcardPasses فلا تعيد القاعدة
    // by: من قرر في البطاقة المعادة فعلًا (decidersOf على submission.review)، يقرؤه المشارك بالدور وحده
    card: card ? { state: cardGate(card.status, cardSetting).state, ok: cardGate(card.status, cardSetting).ok, sla: APPROVAL_SLA_AR, gate: cardSetting, wait_line: cardWaitLineAr(cardSetting), bound: card.bound, by: cardBy } : null,
    // قرار رمز التحقق في المعتمدة (المرحلة 33): مفتاح القائد، ومعطل حين يقرر فريق البرنامج أو لا بصمة مجمدة
    qr_state: qrStateFor(c),
    can_submit: gate.ok, blocker: gate.ok ? null : gate.reason,
    // المعيار معلن من اليوم الأول (المرحلة هـ): معيار البرنامج أو الدفعة كما يقيّم به المراجع، بمستوياته السلوكية الأربعة
    rubric: effectiveRubric(d.cfg, d.levels).map((r) => ({ key: r.key, title: r.title, dimension: r.dimension, level: r.level, anchors: r.anchors })),
    rubric_levels: RUBRIC_LEVEL_NAMES_AR,
    // التقييم الذاتي الاختياري (المرحلة 5): الإعداد، وتقديره المحفوظ مع آخر تقديم، والفارق بعد الاعتماد حين تظهر الدرجات
    self_assessment: d.cfg.self_assessment === true,
    self: selfOf(c),
    self_gap: status === 'approved' && c?.scores ? selfGapView(selfOf(c)?.scores, c.scores, effectiveRubric(d.cfg, d.levels)) : null,
    pass: passView(c, d.cfg, formula, false, frozen),
    // المبادرات المحلولة كما يضبطها المالك (examplesFor): أي القطاعات تُعرض، والوثيقة الكاملة أم لا
    examples,
    // لجنة التحكيم (المرحلة الرابعة): حالة واحدة بلا هوية محكّم ولا عدد (participantPanelView)؛ null بلا لجنة فلا يتغير شيء
    panel,
  };
}

/** حالة اللجنة لنسخة المشارك الأخيرة المسندة. قبل الترحيل أو تعذّر القراءة: null (العرض القائم) */
export async function participantPanelFor(participantId: string) {
  try {
    const { data: asg, error } = await db.from('panel_assignments').select('version_id, status, created_at').eq('participant_id', participantId).order('created_at', { ascending: false });
    if (error || !asg?.length) return null;
    const v = (asg as any[])[0].version_id;
    const r: any = await db.from('capstone_assessments').select('kind, decision, score, note, meta, version_id, created_at').eq('version_id', v).eq('kind', 'panel');
    if (r.error) return null;
    return participantPanelView(r.data || [], (asg as any[]).some((a) => a.version_id === v && a.status !== 'released'));
  } catch { return null; }
}

export async function saveSummary(p: any, b: Body) {
  const { data: c } = await db.from('capstones').select('*').eq('participant_id', p.id).maybeSingle();
  if (CAPSTONE_LOCKED.includes(c?.status) && !coreEditable(c?.status, pendingOf(c))) throw new Fail('الوثيقة عند المراجعة أو معتمدة، فلا تُعدَّل الآن', 409, 'capstone_locked');
  // طلب تعديل بفصول محددة لا يشمل الملخص: يبقى كما هو كالفصل خارج النطاق (participant.ts modelSave)
  if (c?.status === 'returned' && !chapterOpen(await openChangeRequestOf(p.id, true), SUMMARY_CHAPTER.key)) throw new Fail(CHANGE_REQUEST_AR.summaryOutside, 409, 'chapter_outside');
  const summary = String(b.summary ?? '').trim().slice(0, 3000) || null;
  must(await db.from('capstones').upsert({ participant_id: p.id, summary_ar: summary, updated_at: new Date().toISOString() }, { onConflict: 'participant_id' }));
  refreshReadinessLater(p);
  return { success: true };
}

// سحب التقديم للتعديل قبل بدء المراجعة (تصور تعديل الوثيقة، المرحلة 1): يعيدها مسودة، ولا يمس revisions، ويُسجَّل في التدقيق.
// التحديث مشروط بالحالة submitted، فلا يسبق قرارًا صدر بين القراءة والكتابة
export async function withdrawSubmission(p: any) {
  const [{ data: c }, { data: subs }, cfg] = await Promise.all([
    db.from('capstones').select('status, submitted_at, reviewed_at, revisions').eq('participant_id', p.id).maybeSingle(),
    db.from('model_submissions').select('reviewed_at').eq('participant_id', p.id),
    capstoneSettingsOf(p),
  ]);
  if (!canWithdraw(c as any, (subs as any[]) || [], cfg)) throw new Fail(CAPSTONE_WITHDRAW_AR.closed, 409, 'review_started');
  const now = new Date().toISOString();
  const data = must(await db.from('capstones').update({ status: 'draft', updated_at: now }).eq('participant_id', p.id).eq('status', 'submitted').select('participant_id'));
  if (!(data as any[])?.length) throw new Fail(CAPSTONE_WITHDRAW_AR.closed, 409, 'review_started');
  await audit('participant', p.email, 'capstone.withdraw', 'capstones', p.id, { status: 'submitted', submitted_at: (c as any).submitted_at }, { status: 'draft', revisions: (c as any).revisions || 0 });
  return { success: true };
}
export async function withdraw(p: any) {
  await withdrawSubmission(p);
  return await get(p);
}

// ── نسخ الوثيقة (تصور تعديل الوثيقة، المرحلة 2، الترحيل 20261130600000): لقطة عند كل إرسال وعند الاعتماد ──
// النسخة ما في الإجابات أصلًا (capstone-versions.js versionSnapshot) مع التاريخ وصاحب الفعل. تعذّر الكتابة (قبل الترحيل)
// لا يُفشل الإرسال ولا الاعتماد: يُسجَّل في السجل وحده. الرقم التالي بعد آخر نسخة، والقيد الفريد يمنع نسختين بالرقم نفسه
export async function recordVersion(participantId: string, kind: 'submit' | 'approve' | 'update', snap: any, by: string | null, issued: string | null = null, reason: string | null = null, outcome: 'kept' | null = null) {
  try {
    const { data: last } = await db.from('capstone_versions').select('version').eq('participant_id', participantId).order('version', { ascending: false }).limit(1);
    const version = (((last as any[]) || [])[0]?.version || 0) + 1;
    // المقترح المرفوض (outcome kept) بلا بصمة: لا يُتحقق به ولا يُحسب نسخة معتمدة
    const { data, error } = await db.from('capstone_versions').insert({ participant_id: participantId, version, kind, snapshot: snap, fingerprint: outcome ? null : versionFingerprint(snap, issued), created_by: by, reason, ...(outcome ? { outcome } : {}) }).select('id');
    if (error) { console.error('capstone version:', error.message || error); return null; }
    // معرّف النسخة لمن يربطها (إغلاق طلب التعديل، المرحلة الثانية)
    return (firstRow(data) as any)?.id || null;
  } catch (e) {
    console.error('capstone version:', e);
    return null;
  }
}

// ── طلب التعديل (الوثيقة الحية، المرحلة الثانية، الترحيل 20261204100200) ──
// القرار الثالث في لوحة القرار: إعادة بالمسار نفسه (status returned، وجولاتها من max_revisions) ومعها نطاق وموعد ومصدر.
// الطلب المفتوح يقفل ما خارج نطاقه (participant.ts modelSave)، ويُغلق عند الإرسال التالي بنسخة التسليم. كل كتابة هنا متسامحة:
// قبل الترحيل تمضي الإعادة كما كانت والوثيقة كلها مفتوحة
const REQUEST_SOURCE = (by: string) => (by === 'admin' ? 'admin' : 'expert');
// فصول الوثيقة التي يُطلب تعديلها: فصولها بلا البطاقة (بوابة تُراجَع وحدها)، ثم الملخص التنفيذي
const requestChapters = (sections: any[]) => [...(sections || []).filter((s: any) => s.model?.key && s.model.key !== CHARTER_KEY).map((s: any) => ({ key: s.model.key, title: s.model.title_ar })), { ...SUMMARY_CHAPTER }];
async function requestsOf(participantId: string): Promise<any[]> {
  const r: any = await db.from('capstone_change_requests').select('id, status, close_version_id, created_at').eq('participant_id', participantId).order('created_at');
  if (r.error) { if (!missingTable(r.error)) console.error('capstone change requests:', r.error.message || r.error); return []; }
  return (r.data || []) as any[];
}
async function openRequest(participantId: string, by: string, req: any, reason: string, versionId: string | null) {
  // طلب مفتوح سابق لا يبقى معلقًا: يُلغى ويحل محله الأحدث (والقيد الفريد يمنع طلبين مفتوحين)
  const now = new Date().toISOString();
  const cancel: any = await db.from('capstone_change_requests').update({ status: 'cancelled', closed_at: now, closed_by: by }).eq('participant_id', participantId).eq('status', 'open');
  if (cancel.error) throw cancel.error;
  const ins: any = await db.from('capstone_change_requests').insert({ participant_id: participantId, scope: req.scope, chapters: req.chapters, notes: req.notes, reason, due_date: req.due_date,
    source: req.source, status: 'open', created_by: by, version_id: versionId }).select('id');
  if (ins.error) throw ins.error;
  return (firstRow(ins.data) as any)?.id || null;
}
/** يُغلق الطلب المفتوح بنسخة التسليم التي أرسلها المشارك. متسامح: يُسجَّل ولا يُفشل التقديم */
export async function closeChangeRequest(participantId: string, versionId: string | null, by: string | null) {
  try {
    const r: any = await db.from('capstone_change_requests').update({ status: 'closed', closed_at: new Date().toISOString(), closed_by: by, close_version_id: versionId })
      .eq('participant_id', participantId).eq('status', 'open').select('id');
    if (r.error) { if (!missingTable(r.error)) console.error('capstone change request close:', r.error.message || r.error); return null; }
    return (firstRow(r.data) as any)?.id || null;
  } catch (e) {
    console.error('capstone change request close:', e);
    return null;
  }
}
/** ما يراه المراجع والإدارة في لوحة القرار: هل الطلب مفعّل في البرنامج، والفصول التي يُختار منها، والطلب المفتوح إن وُجد */
export async function changeRequestPanel(participantId: string, status: string | null, state: any = null) {
  if (status !== 'submitted' && status !== 'returned') return null;
  try {
    const p = state ? null : await participantRow(participantId);
    const d = state || await build(p);
    const chapters = requestChapters(d.sections);
    const open = status === 'returned' ? await openChangeRequestOf(participantId) : null;
    return { enabled: d.cfg?.change_requests === true, chapters, open: open ? changeRequestView(open, chapters, todayUtc(), 'staff') : null };
  } catch (e) {
    console.error('capstone change request panel:', e);
    return null;
  }
}
// ── سجل التقييمات (الوثيقة الحية، المرحلة صفر، الترحيل 20261204100000): صف يُضاف مع كل مراجعة أو قرار ولا يُعدَّل ──
// يُكتب بعد أن ينجح القرار نفسه، ومعه السلوك القائم كما هو: capstones تبقى الحكم الحالي. تعذّر الكتابة (قبل الترحيل)
// لا يُفشل القرار، ويُسجَّل في السجل وحده. الصف مربوط بآخر نسخة يوم القرار، وهي ما قُيّم: نسخة الإرسال عند المراجعة،
// ونسخة التحديث أو المقترح المرفوض عند قرار التحديث، والنسخة القائمة عند التظلم
type Standard = { rubric: any[]; weighted: string | null };
// مراسي من لم يُقرأ دليل مستواه عند غير الإدارة: المتوسط للجميع (reviewRubricFor)
const UNREAD_LEVELS = { milestone: 'intermediate', impact: 'intermediate', leadership: 'intermediate' };
/** المعيار كما عُرض على من قيّم: يُحفظ بمراسيه التي قرأها، لا بمراسي مستوى لم يره */
async function shownStandard(p: any, std: Standard, as: string | null, def: any = undefined): Promise<Standard> {
  if (as === 'admin' || as === 'super_admin' || !(await isLevelHidden(p.id))) return std;
  return { ...std, rubric: effectiveRubric(def === undefined ? await capstoneSettingsOf(p) : def, UNREAD_LEVELS) };
}
async function standardOf(p: any, rubricDef: any = undefined): Promise<Standard> {
  const def = rubricDef === undefined ? await capstoneSettingsOf(p) : rubricDef;
  const { levels } = await levelsOf(p.id);
  const key = trackKey(levels);
  const { data: t } = key ? await db.from('tracks').select('priority_dimension').eq('key', key).maybeSingle() : { data: null };
  const priority = await participantPriority(p.id, levels, (t as any)?.priority_dimension || null);
  return { rubric: effectiveRubric(def, levels), weighted: rubricPriority(levels, priority) };
}
// المعيار المطبَّق للمشارك اليوم: للرأي الآلي (capstone-ai.ts) بالمصدر نفسه الذي يُحفظ به قرار الخبير
export const assessmentStandardOf = (p: any) => standardOf(p);
export async function recordAssessment(p: any, a: { kind: string; decision: string; scores?: any; notes?: any; note?: string | null; score?: number | null; by: string | null; as: string | null; standard?: Standard | null; rubricDef?: any; aiReview?: any; versionId?: string | null; meta?: any }) {
  try {
    const std = await shownStandard(p, a.standard || await standardOf(p, a.rubricDef), a.as, a.rubricDef);
    // خط الأساس ليس ما قُيّم في قرار المراجعة: آخر نسخة غيره (المرحلة الأولى). ونتيجة اللجنة على النسخة التي أُسندت (panel.ts closeItem)
    const { data: last } = a.versionId ? { data: [{ id: a.versionId }] } : await db.from('capstone_versions').select('id').eq('participant_id', p.id).neq('kind', 'baseline').order('version', { ascending: false }).limit(1);
    const versionId = ((last as any[]) || [])[0]?.id || null;
    const row = assessmentRow({ participantId: p.id, versionId, kind: a.kind, decision: a.decision, scores: a.scores, notes: a.notes,
      note: a.note ?? null, score: a.score ?? null, rubric: std.rubric, weighted: std.weighted, scale: DOC_SCALE_ID, by: a.by, as: a.as, aiReview: a.aiReview || null, meta: a.meta || null });
    let { error } = await db.from('capstone_assessments').insert(row);
    // عمود ai_review قبل ترحيله (20261204120000): يُحفظ القرار بلاه، فلا يضيع صف الخبير
    if (error && missingColumn(error) && 'ai_review' in row) { const { ai_review: _r, ...rest } = row as any; ({ error } = await db.from('capstone_assessments').insert(rest)); }
    if (error) console.error('capstone assessment:', error.message || error);
    // لجنة التحكيم (20261206100000): تقييم خبير له إسناد مفتوح على النسخة نفسها يُربط به. لا إسناد (اللجنة مطفأة): لا شيء
    else if (a.kind === 'expert' && a.by && versionId && a.scores && Object.keys(a.scores).length) await (await import('./panel.ts')).linkSubmission(p.id, versionId, a.by);
  } catch (e) {
    console.error('capstone assessment:', e);
  }
}
// الفرق فصلًا بفصل حين تعود الوثيقة: يُحسب عند العرض من آخر نسختين ولا يُخزَّن. للمستشار المسند والإدارة وحدهما،
// ولا يُوضع في الوثيقة نفسها فلا تمسه الطباعة ولا التحقق. تعذّر القراءة: null
export async function changesFor(participantId: string) {
  try {
    // خط الأساس خارج «ما تغيّر منذ السابقة»: يُقارن به من المسيرة (docJourneyFor) لا هنا
    const { data, error } = await db.from('capstone_versions').select('version, kind, snapshot, created_at').eq('participant_id', participantId).neq('kind', 'baseline').order('version', { ascending: false }).limit(2);
    if (error) return null;
    return changesView((data || []) as any[]);
  } catch {
    return null;
  }
}

// ── خط الأساس والمسيرة (الوثيقة الحية، المرحلة الأولى، قرار المالك 2026-12-03، الترحيل 20261204100100) ──
// خط الأساس نسخة baseline: تُجمَّد مرة عند اعتماد البطاقة (auto)، أو «معاد بناؤه» من أقدم نسخة محفوظة لمن سبق ذلك (rebuilt)،
// وتعيد الإدارة تحديده بسبب مكتوب (reset) فيبقى القديم مؤرشفًا. المسيرة والمقارنة تُحسبان عند العرض (capstone-journey.js) ولا تُخزَّنان.
// قبل الترحيل: التجميد يُسجَّل في السجل ولا يُفشل اعتمادًا ولا تقديمًا، والمسيرة تُقرأ بلا وسم
const VERSION_COLS = 'id, version, kind, origin, reason, outcome, created_by, created_at';
const byVersion = (rows: any[]) => [...rows].sort((a, b) => Number(a.version) - Number(b.version));
async function versionsOf(participantId: string): Promise<any[] | null> {
  const r: any = await db.from('capstone_versions').select(VERSION_COLS).eq('participant_id', participantId).order('version');
  if (!r.error) return byVersion(r.data || []);
  if (missingColumn(r.error)) {
    const r2: any = await db.from('capstone_versions').select('id, version, kind, reason, outcome, created_by, created_at').eq('participant_id', participantId).order('version');
    if (!r2.error) return byVersion(r2.data || []);
  }
  console.error('capstone versions:', r.error?.message || r.error);
  return null;
}
const ASSESSMENT_COLS = 'id, version_id, kind, decision, scores, score, rubric, rubric_fingerprint, author, author_role, created_at';
async function assessmentsOf(participantId: string): Promise<any[] | null> {
  let r: any = await db.from('capstone_assessments').select(`${ASSESSMENT_COLS}, meta`).eq('participant_id', participantId).order('created_at');
  // عمود meta قبل ترحيل اللجنة (20261206100000): يُقرأ بلاه كما كان
  if (r.error && missingColumn(r.error)) r = await db.from('capstone_assessments').select(ASSESSMENT_COLS).eq('participant_id', participantId).order('created_at');
  if (!r.error) return (r.data || []) as any[];
  if (missingTable(r.error)) return [];
  console.error('capstone assessments:', r.error?.message || r.error);
  return null;
}
// النص الحي بالشكل الذي تُحفظ به النسخ (submit)، للتجميد عند اعتماد البطاقة وللمقارنة بالنص الحالي
async function liveSnapshot(participantId: string) {
  const p = await participantRow(participantId);
  const d = await build(p);
  return versionSnapshot(await docOf(p, 'participant', d).catch(() => sectionsFromBuild(d, d.capstone?.summary_ar || '')));
}
const firstRow = (data: any) => (Array.isArray(data) ? data[0] : data) || null;

/**
 * يجمّد خط الأساس. auto وrebuilt مرة واحدة: لا شيء إن وُجد خط. المصدر أقدم نسخة محفوظة بتاريخها إن وُجدت،
 * وإلا fallback (لقطة التسليم الأول)، وإلا النص الحي اليوم. reset بلقطة snap صريحة ويرمي عند التعذّر (قرار مكتوب ينتظر نتيجته)،
 * وغيره متسامح يُسجَّل ولا يرمي
 */
export async function freezeBaseline(participantId: string, o: { origin: 'auto' | 'rebuilt' | 'reset'; by: string | null; reason?: string | null; snap?: any; fallback?: any; freshOrigin?: 'auto'; storedOnly?: boolean }): Promise<any | null> {
  const strict = o.origin === 'reset';
  try {
    const vs = await versionsOf(participantId);
    if (vs === null) { if (strict) throw new Fail('تعذّر قراءة نسخ الوثيقة الآن، حاول بعد قليل', 503, 'busy'); return null; }
    if (!strict && vs.some((v) => v.kind === 'baseline')) return null;
    let snap = o.snap ?? null, at: string | null = null, reason = o.reason ?? null, origin = o.origin;
    if (!snap) {
      const oldest = vs.find((v) => v.kind !== 'baseline' && v.outcome !== 'kept');
      if (oldest) {
        const { data } = await db.from('capstone_versions').select('snapshot').eq('id', oldest.id).maybeSingle();
        snap = (data as any)?.snapshot || null; at = oldest.created_at || null;
        reason = reason ?? 'من أقدم نسخة محفوظة';
      } else if (o.fallback) {
        // لا نسخة قبله: الخط هو هذا الفعل نفسه لا إعادة بناء، فيُوسم بأصله الطازج إن طُلب (أول تسليم: auto)
        snap = o.fallback; origin = o.freshOrigin ?? origin;
      } else if (!o.storedOnly) snap = await liveSnapshot(participantId);
    }
    if (!snap) return null;
    const version = vs.reduce((m, v) => Math.max(m, Number(v.version) || 0), 0) + 1;
    const res: any = await db.from('capstone_versions').insert({
      participant_id: participantId, version, kind: 'baseline', origin, snapshot: snap, fingerprint: versionFingerprint(snap),
      created_by: o.by, reason, ...(at ? { created_at: at } : {}),
    }).select('id, version, kind, origin, reason, created_at');
    if (res.error) {
      if (strict) throw new Fail('تعذّر حفظ خط الأساس الآن، حاول بعد قليل', 503, 'busy');
      // 23505: سباق تجميدين، والفهرس الفريد أبقى خطًا واحدًا. ليس عطلًا
      if (res.error.code !== '23505') console.error('capstone baseline:', res.error.message || res.error);
      return null;
    }
    return firstRow(res.data);
  } catch (e) {
    if (strict) throw e;
    console.error('capstone baseline:', e);
    return null;
  }
}

/**
 * شبكة الأمان والتعبئة الأولى لخط الأساس التلقائي (قرار المالك 2026-12-06). لكل مشارك له تسليم محفوظ ولا خط له: يُجمَّد
 * «معاد بناؤه» من أقدم نسخة محفوظة بتاريخها الأصلي (freezeBaseline، المنطق في مكان واحد). لا يُجمَّد النص الحي اليوم أبدًا:
 * ليس أول فعل، فمن لا نسخة له يُعدّ ويُترك. محدود بدفعة لكل تشغيل، وآمن التكرار (الفهرس الفريد ومرة واحدة).
 * dry: يعدّ ولا يكتب. يُستدعى من مسح الساعة (index.ts) ومن scripts/backfill-baselines.ts
 */
export const BASELINE_PAGE = 1000;
export async function ensureBaselines(o: { dry?: boolean; limit?: number; rotate?: number; log?: (s: string) => void } = {}) {
  const limit = Math.max(1, Math.min(500, o.limit ?? 50));
  // صفحات مرتبة: PostgREST يقطع الاستجابة عند حدّه (نحو 1000 صف)، فقراءة واحدة تُسقط مشاركين اعتباطًا
  const withBase = new Set<string>(), withSubmit = new Set<string>();
  for (let from = 0; ; from += BASELINE_PAGE) {
    const r: any = await db.from('capstone_versions').select('id, participant_id, kind').in('kind', ['submit', 'baseline'])
      .order('id', { ascending: true }).range(from, from + BASELINE_PAGE - 1);
    if (r.error) {
      if (missingTable(r.error) || missingColumn(r.error)) return { skipped: 'no_table' };
      throw new Error(r.error.message || String(r.error));
    }
    for (const v of r.data || []) (v.kind === 'baseline' ? withBase : withSubmit).add(v.participant_id);
    if ((r.data || []).length < BASELINE_PAGE) break;
  }
  const candidates = [...withSubmit].filter((id) => !withBase.has(id)).sort();
  // ترتيب ثابت ونقطة بدء تدور مع الساعة: من تعذّر تجميده لا يحتل الدفعة كل مرة فيُحرم من بعده
  const start = candidates.length > limit ? ((o.rotate ?? Math.floor(Date.now() / 3_600_000)) * limit) % candidates.length : 0;
  const batch = [...candidates.slice(start), ...candidates.slice(0, start)].slice(0, limit);
  const out = { candidates: candidates.length, frozen: 0, skipped_no_version: 0, races: 0, dry: !!o.dry, sources: [] as any[] };
  for (const id of batch) {
    if (o.dry) {
      const vs = await versionsOf(id);
      const oldest = vs?.find((v) => v.kind !== 'baseline' && v.outcome !== 'kept');
      if (!oldest) out.skipped_no_version++;
      else out.sources.push({ participant_id: id, from_version: oldest.version, at: oldest.created_at });
      continue;
    }
    const b = await freezeBaseline(id, { origin: 'rebuilt', by: 'system', reason: 'تعبئة تلقائية من أقدم نسخة محفوظة', storedOnly: true });
    if (b) { out.frozen++; out.sources.push({ participant_id: id, version: b.version, at: b.created_at }); o.log?.(`${id}: v${b.version} ${b.created_at}`); }
    else {
      const vs = await versionsOf(id);
      if (vs?.some((v) => v.kind === 'baseline')) out.races++; else out.skipped_no_version++;
    }
  }
  if (out.frozen) await audit('system', 'system', 'capstone.baselines-ensured', 'capstone_versions', null, null, { frozen: out.frozen, candidates: out.candidates, skipped_no_version: out.skipped_no_version }).catch((e) => console.error('ensureBaselines audit:', e));
  return out;
}

/** المسيرة: للمشارك التواريخ وأسماء المحطات ونموه بعد الاعتماد، وللفريق معها الأرقام والوسوم وخيارات المقارنة وخط الأساس.
 * تعذّر القراءة: null، ولا يحجب الوثيقة */
export async function docJourneyFor(participantId: string, audience: 'participant' | 'staff') {
  try {
    const [vs, as, rq] = await Promise.all([versionsOf(participantId), assessmentsOf(participantId), requestsOf(participantId)]);
    if (vs === null || as === null) return null;
    const src = { versions: vs, assessments: as, requests: rq };
    if (audience === 'participant') {
      const { data: c } = await db.from('capstones').select('status, approved_at').eq('participant_id', participantId).maybeSingle();
      // «تطور وثيقتك» (المرحلة 5): من أول تقديم إلى آخر نسخة بعد الاعتماد وحده، ونمو القائد من القياس بجواره للقراءة.
      // growth_later: سطر «يظهر تطور وثيقتك هنا بعد اعتمادها» لمن قدّم ولم تُعتمد بعد، فلا يَعِد بما لن يأتي
      const approved = (c as any)?.status === 'approved';
      const submitted = vs.some((v) => v.kind === 'submit');
      const [evolution, leader] = await Promise.all([
        approved ? evolutionFor(participantId, src, (c as any)?.approved_at || null) : null,
        leaderGrowthFor(participantId),
      ]);
      return { items: journeyItems({ ...src, assessments: participantSafe(src.assessments) }, 'participant'), growth: evolution, growth_later: !approved && submitted, leader };
    }
    const base = currentBaseline(vs);
    const assessed = base ? as.filter((a) => a.decision === 'baseline' && a.version_id === base.id).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0] || null : null;
    return {
      items: journeyItems({ ...src, assessments: staffSafe(src.assessments) }, 'staff'), growth: growthView({ ...src, assessments: staffSafe(src.assessments) }, 'staff'), options: compareOptions(vs, true), pair: defaultPair(vs),
      baseline: base ? { id: base.id, origin: base.origin || null, reason: base.reason || null, at: base.created_at || null, by: base.created_by || null, scores: assessed?.scores || null, assessed_at: assessed?.created_at || null } : null,
    };
  } catch (e) {
    console.error('capstone journey:', e);
    return null;
  }
}

/** تطور الوثيقة من أول تقديم: عدد الفصول التي تغيّرت بين لقطة أول تقديم وآخر نسخة غير خط الأساس. تعذّر اللقطتين: بلا العدد */
async function evolutionFor(participantId: string, src: { versions: any[]; assessments: any[] }, approvedAt: string | null) {
  const subs = src.versions.filter((v) => v.kind === 'submit').sort((a, b) => a.version - b.version);
  const last = src.versions.filter((v) => v.kind !== 'baseline').sort((a, b) => b.version - a.version)[0];
  let changed: number | null = null;
  if (subs[0] && last && last.id !== subs[0].id) {
    try {
      const rows = must(await db.from('capstone_versions').select('id, snapshot').eq('participant_id', participantId).in('id', [subs[0].id, last.id])) as any[] ?? [];
      const a = rows.find((r) => r.id === subs[0].id)?.snapshot, b = rows.find((r) => r.id === last.id)?.snapshot;
      if (a && b) changed = chapterDiff(a, b).length;
    } catch (e) { console.error('capstone evolution:', (e as Error)?.message || e); }
  } else if (subs[0]) changed = 0;
  return evolutionView({ ...src, changed, approvedAt });
}
/** نمو القائد من القياس (impact.ts participantSummary) للقراءة وحدها. تعذّر القراءة أو غياب البعدي: null بلا سطر خطأ */
async function leaderGrowthFor(participantId: string) {
  try {
    const I = await import('./impact.ts');
    const { rows } = await I.compareFor([participantId]);
    return leaderGrowthAr(I.participantSummary(rows[participantId]));
  } catch (e) {
    console.error('capstone leader growth:', (e as Error)?.message || e);
    return null;
  }
}

/** مقارنة نسختين للمستشار المسند والإدارة: أي نسختين بأي ترتيب، أو النص الحالي (live). بلا طرفين: خط الأساس مقابل الأحدث */
export async function compareFor(participantId: string, fromId: unknown = null, toId: unknown = null) {
  const vs = await versionsOf(participantId);
  if (vs === null) throw new Fail('تعذّر قراءة نسخ الوثيقة الآن، حاول بعد قليل', 503, 'busy');
  const pair = fromId && toId ? { from: String(fromId), to: String(toId) } : defaultPair(vs);
  if (!pair) return null;
  const known = new Set([LIVE, ...vs.map((v) => v.id)]);
  if (!known.has(pair.from) || !known.has(pair.to)) throw new Fail('النسخة غير موجودة لهذا المشارك', 404, 'version');
  const ids = [pair.from, pair.to].filter((x) => x !== LIVE);
  const [snaps, as, live] = await Promise.all([
    ids.length ? db.from('capstone_versions').select('id, snapshot').eq('participant_id', participantId).in('id', ids).then((r: any) => must(r) as any[]) : [],
    assessmentsOf(participantId),
    pair.from === LIVE || pair.to === LIVE ? liveSnapshot(participantId) : null,
  ]);
  const opts = new Map(compareOptions(vs, true).map((x) => [x.id, x]));
  const side = (id: string) => ({ id, label: opts.get(id)?.label || '', at: opts.get(id)?.at || null, snapshot: id === LIVE ? live : ((snaps || []) as any[]).find((x) => x.id === id)?.snapshot || null });
  return compareView(side(pair.from), side(pair.to), as || []);
}

/**
 * ملف أي نسخة محفوظة من لقطتها وببصمتها (الوثيقة الحية، المرحلة الرابعة) للمستشار المسند والإدارة: الوثيقة نفسها بمسار الطباعة
 * القائم (renderInitiative ثم downloadBest)، وتذكرة مولّد PDF مربوطة ببصمة هذه الوثيقة. لا رقم نسخة يصل المشارك منها.
 * التقييم المطبوع معها آخر تقييم بشري بدرجات على النسخة نفسها، بمعياره يومها
 */
// تقييمات النسخة للعرض. المطبوع تقييم القرار الرسمي وحده (T-04): لا نتيجة لجنة ولا تجاوزها، وبلا قرار لا تقييم
async function versionReviews(versionId: string): Promise<any[]> {
  const q = (cols: string, kinds: string[]) => db.from('capstone_assessments').select(cols).eq('version_id', versionId).in('kind', kinds).order('created_at', { ascending: false }).limit(10);
  try {
    let r: any = await q('kind, decision, scores, notes, note, score, meta, author_role, created_at', ['expert', 'appeal']);
    if (r.error && missingColumn(r.error)) r = await q('kind, scores, notes, note, score, created_at', ['expert', 'appeal']);
    return r.error ? [] : (r.data || []) as any[];
  } catch { return []; }
}
export async function versionDocFor(participantId: string, versionId: unknown, sub: string) {
  const p = await participantRow(participantId);
  const vs = await versionsOf(p.id);
  if (vs === null) throw new Fail('تعذّر قراءة نسخ الوثيقة الآن، حاول بعد قليل', 503, 'busy');
  const meta = vs.find((x) => x.id === String(versionId || ''));
  if (!meta) throw new Fail('النسخة غير موجودة لهذا المشارك', 404, 'version');
  const [{ data: v }, live, ar] = await Promise.all([
    db.from('capstone_versions').select('id, version, kind, snapshot, fingerprint, created_at').eq('id', meta.id).maybeSingle(),
    docFor(p, 'admin'),
    versionReviews(meta.id),
  ]);
  if (!(v as any)?.snapshot) throw new Fail('النسخة غير موجودة لهذا المشارك', 404, 'version');
  const label = compareOptions(vs).find((x) => x.id === meta.id)?.label || '';
  const doc = versionDoc(live, v as any, { label, review: printedReview(ar) });
  return { success: true, doc, pdf: await docTicket(sub, doc) };
}
export async function adminSavedDoc(a: Admin, b: Body) {
  const out = await versionDocFor(String(b.participant_id || ''), b.version_id, `admin-${a?.id || 'owner'}`);
  await audit('admin', a.email, 'admin.saved-doc', 'capstones', String(b.participant_id), null, { version: (out.doc.meta as any).saved?.version ?? null });
  return out;
}

/** تقييم خط الأساس الحالي بالمعيار نفسه (كل الأبعاد): صف baseline في سجل التقييمات، ومنه النمو. التقييم الأحدث هو المعتبر ولا يُمحى ما قبله */
export async function assessBaseline(participantId: unknown, b: Body, who: { email: string; actor: 'admin' | 'system'; as: string }) {
  const p = await participantRow(participantId);
  await refuseOwn(who.email, p.id);
  const vs = await versionsOf(p.id);
  if (vs === null) throw new Fail('تعذّر قراءة نسخ الوثيقة الآن، حاول بعد قليل', 503, 'busy');
  const base = currentBaseline(vs);
  if (!base) throw new Fail(JOURNEY_AR.baselineMissing, 409, 'no_baseline');
  const cfg = await capstoneSettingsOf(p);
  let rubric: { scores: any; notes: any };
  try { rubric = cleanRubric(b.scores, b.notes, cfg); } catch (e) { throw new Fail((e as Error).message, 400, 'rubric'); }
  const std = await shownStandard(p, await standardOf(p, cfg), who.as, cfg);
  const row = assessmentRow({ participantId: p.id, versionId: base.id, kind: 'expert', decision: 'baseline', scores: rubric.scores, notes: rubric.notes,
    note: String(b.note || '').trim().slice(0, 3000) || null, score: rubricScore(rubric.scores, std.weighted, cfg), rubric: std.rubric, weighted: std.weighted,
    scale: DOC_SCALE_ID, by: who.email, as: who.as });
  const { error } = await db.from('capstone_assessments').insert(row);
  if (error) throw new Fail('تعذّر حفظ تقييم خط الأساس الآن، حاول بعد قليل', 503, 'busy');
  await audit(who.actor, who.email, 'capstone.baseline-assess', 'capstones', p.id, null, { version: base.version, as: doerKind(who.as) });
  return { success: true, journey: await docJourneyFor(p.id, 'staff') };
}

// للإدارة: المسيرة والمقارنة (افتراضيًا خط الأساس مقابل الأحدث، أو الطرفان المختاران). تعذّر المقارنة الافتراضية لا يحجب المسيرة
// أحداث البطاقة في مسيرة الفريق (رؤية المبادرة، المرحلة 1): صف البطاقة وقيود تدقيقه، قراءة وحدها. تعذّرها: المسيرة بلا البطاقة لا خطأ
async function cardJourneyFor(participantId: string) {
  try {
    const { data: card } = await db.from('model_submissions').select('id, status, submitted_at, reviewed_at, learning_models!inner(key)')
      .eq('participant_id', participantId).eq('learning_models.key', 'initiative-charter').maybeSingle();
    if (!card) return [];
    const { data: rows } = await db.from('audit_log').select('action, actor_type, actor, after, created_at')
      .eq('entity', 'model_submissions').eq('entity_id', String((card as any).id)).in('action', [...CARD_AUDIT_ACTIONS]).order('created_at').limit(200);
    return cardItems(card as any, (rows || []) as any[]);
  } catch (e) {
    console.error('card journey:', (e as Error)?.message || e);
    return [];
  }
}
// مسيرة المبادرة للفريق بأحداث البطاقة والوثيقة معًا، المصدر نفسه الذي يقرؤه admin.capstone-journey (سجل الرحلة، المرحلة 3)
export async function staffJourneyItems(participantId: string) {
  const [doc, cards] = await Promise.all([docJourneyFor(participantId, 'staff'), cardJourneyFor(participantId)]);
  return mergeJourney(doc?.items || [], cards);
}
export async function adminJourney(b: Body) {
  const p = await participantRow(b.participant_id);
  const [doc, cards, vs] = await Promise.all([docJourneyFor(p.id, 'staff'), cardJourneyFor(p.id), versionsOf(p.id)]);
  const journey = doc ? { ...doc, items: mergeJourney(doc.items, cards), revisions: vs ? revisionsSinceBaseline(vs) : null } : cards.length ? { items: mergeJourney([], cards), revisions: null } : doc;
  return { success: true, journey, compare: await compareFor(p.id, b.from || null, b.to || null).catch((e) => { if (b.from && b.to) throw e; console.error('capstone compare:', e); return null; }), rubric: await reviewRubricFor(p.id, { staff: true }).catch(() => null) };
}
export async function adminBaselineAssess(a: Admin, b: Body) {
  return assessBaseline(b.participant_id, b, { email: a.email, actor: 'admin', as: 'admin' });
}
// إعادة تحديد خط الأساس (الإدارة وحدها): بسبب مكتوب، من نسخة مختارة أو من النص الحالي. ينشئ نسخة baseline جديدة ويبقى القديم مؤرشفًا
export async function adminBaselineReset(a: Admin, b: Body) {
  const p = await participantRow(b.participant_id);
  const reason = String(b.reason || '').replace(/\s+/g, ' ').trim().slice(0, 2000);
  if (reason.length < BASELINE_REASON_MIN) throw new Fail(JOURNEY_AR.resetReason, 400, 'reason');
  // لا إعادة تحديد قبل وجود خط أساس (قرار المالك 2026-12-06): التجميد الأول طبيعي عند اعتماد البطاقة أو أول تسليم، فلا يسبقه قرار يدوي
  const vs = await versionsOf(p.id);
  if (vs === null) throw new Fail('تعذّر قراءة نسخ الوثيقة الآن، حاول بعد قليل', 503, 'busy');
  if (!vs.some((v: any) => v.kind === 'baseline')) throw new Fail(JOURNEY_AR.resetBlocked, 409, 'no_baseline');
  const from = String(b.from || LIVE);
  let snap: any;
  if (from === LIVE) snap = await liveSnapshot(p.id);
  else {
    const { data } = await db.from('capstone_versions').select('snapshot').eq('participant_id', p.id).eq('id', from).maybeSingle();
    if (!(data as any)?.snapshot) throw new Fail('النسخة غير موجودة لهذا المشارك', 404, 'version');
    snap = (data as any).snapshot;
  }
  const v = await freezeBaseline(p.id, { origin: 'reset', by: a.email, reason, snap });
  await audit('admin', a.email, 'capstone.baseline-reset', 'capstones', p.id, null, { version: v?.version ?? null, from: from === LIVE ? LIVE : 'version', reason });
  return adminJourney({ participant_id: p.id });
}
// للمشارك: مسيرة وثيقته بالتواريخ وأسماء المحطات، ونموه بعد الاعتماد بأسماء المستويات
export async function journey(p: any) {
  return { success: true, journey: await docJourneyFor(p.id, 'participant') };
}

// ملاحق ما بعد الاعتماد (المرحلة 3): خط زمني للمستشار المسند والإدارة وحدهما، يُقرأ ولا يُكتب، ولا يمس اللقطة ولا البصمة ولا الدرجة.
// قبل الاعتماد لا ملاحق (null). تعذّر القراءة لا يحجب الوثيقة: يُرد null
export async function annexesFor(participantId: string) {
  try {
    const { data: cap } = await db.from('capstones').select('status, approved_at').eq('participant_id', participantId).maybeSingle();
    if ((cap as any)?.status !== 'approved' || !(cap as any)?.approved_at) return null;
    const [u, s] = await Promise.all([
      db.from('capstone_updates').select('id, period, checkpoint, benefits, narrative, verify_status, created_at, updated_at').eq('participant_id', participantId),
      db.from('model_submissions').select('status, answers, submitted_at, updated_at, learning_models(key, title_ar)').eq('participant_id', participantId),
    ]);
    if (u.error || s.error) return null;
    return { approved_at: (cap as any).approved_at, items: annexTimeline({ approvedAt: (cap as any).approved_at, updates: u.data || [], closing: s.data || [], checkpoints: CHECKPOINTS as any }) };
  } catch { return null; }
}

// ── «اقترح تحديثًا» لفصول الجوهر بعد الاعتماد (المرحلة 4، الترحيل 20261130700000) ──
// المعتمد ثابت والعمل حي: الطلب يفتح الإجابات الحية نسخةَ عمل (coreEditable)، واللقطة ذات البصمة تبقى المنشورة والمحتسبة.
// طلب واحد معلق، وسبب إلزامي، ويُغلق بنهاية الدفعة. القرار للمستشار المسند أو الإدارة، ولا تتغير الدرجة إلا بإعادة تقييم صريحة،
// ولا تُمس الشهادة. pending_update قبل الترحيل: يُقرأ فارغًا فلا يظهر الزر إلا بعده
async function coreUsed(participantId: string) {
  // المقبولة وحدها: المقترح الذي أُبقيت المعتمدة دونه (outcome kept) لا يُحسب
  const { count, error } = await db.from('capstone_versions').select('id', { count: 'exact', head: true }).eq('participant_id', participantId).eq('kind', 'update').is('outcome', null);
  if (error) return null;
  return count || 0;
}
async function cohortEndsOf(p: any) {
  return await gradingEndOf(p).catch(() => null);
}
async function coreStateOf(p: any, c: any) {
  if (c?.status !== 'approved' || !('pending_update' in (c || {}))) return { can_request: false, pending: false, reason: 'not_approved' };
  const [used, cfg] = await Promise.all([coreUsed(p.id), capstoneSettingsOf(p)]);
  if (used === null) { const pd = pendingOf(c); return { can_request: false, pending: pendingSent(pd), editing: !!pd && !pendingSent(pd), reason: 'busy' }; }
  return coreUpdateState({ status: c.status, pending: pendingOf(c), used, ends: await cohortEndsOf(p), max: cfg.max_post_approval_revisions, edits: cfg.post_approval_edits });
}
export async function requestCoreUpdate(p: any, b: Body) {
  const { data: c } = await db.from('capstones').select('*').eq('participant_id', p.id).maybeSingle();
  const reason = cleanReason(b.reason);
  if (!reason) throw new Fail(CORE_UPDATE_AR.reason, 400, 'reason');
  const st = await coreStateOf(p, c);
  if (!st.can_request) {
    const key = st.reason === 'busy' ? null : st.reason as keyof typeof CORE_UPDATE_AR;
    throw new Fail(key ? CORE_UPDATE_AR[key] : 'تعذّر الطلب الآن، حاول بعد قليل', 409, st.reason || 'core_update');
  }
  // الأساس: إجابات فصول الجوهر المعتمدة كما هي الآن (مقفلة منذ الاعتماد)، ليُعاد إليها إن أُبقيت المعتمدة
  const [models, subs] = await Promise.all([
    db.from('learning_models').select('id, key').not('capstone_sort', 'is', null),
    db.from('model_submissions').select('model_id, answers').eq('participant_id', p.id),
  ]);
  const keyOf = new Map(((must(models) as any[]) ?? []).map((m) => [m.id, m.key]));
  const rows = ((must(subs) as any[]) ?? []).filter((r) => keyOf.has(r.model_id)).map((r) => ({ model_id: r.model_id, key: keyOf.get(r.model_id), answers: r.answers }));
  const pending = { reason, at: new Date().toISOString(), by: 'participant', base: coreBase(rows, (c as any)?.summary_ar ?? null, [...CLOSING_CHAPTERS]) };
  // مشروط بأن لا طلب معلقًا، فلا يكتب طلبان متزامنان فوق بعضهما
  const data = must(await db.from('capstones').update({ pending_update: pending, updated_at: pending.at }).eq('participant_id', p.id).eq('status', 'approved').is('pending_update', null).select('participant_id'));
  if (!(data as any[])?.length) throw new Fail(CORE_UPDATE_AR.already, 409, 'already');
  await audit('participant', p.email, 'capstone.update-request', 'capstones', p.id, null, { reason });
  // لا إشعار هنا: يعدّل المشارك أولًا، ثم يرسل التحديث للمراجعة (sendCoreUpdate)
  return await get(p);
}
// «أرسل التحديث للمراجعة»: يقفل الفصول ويضع الطلب أمام المستشار، وإشعار واحد عند الإرسال وحده لا عند كل حفظ.
// مشروط بأن الطلب ما زال معلقًا، فلا يُرسل ما قُرر فيه بين القراءة والكتابة
export async function sendCoreUpdate(p: any) {
  const { data: c } = await db.from('capstones').select('*').eq('participant_id', p.id).maybeSingle();
  const pending = pendingOf(c);
  if ((c as any)?.status !== 'approved' || !pending || pendingSent(pending)) throw new Fail(CORE_UPDATE_AR.not_editing, 409, 'not_editing');
  const at = new Date().toISOString();
  const next = { ...pending, sent_at: at };
  const data = must(await db.from('capstones').update({ pending_update: next, updated_at: at }).eq('participant_id', p.id).eq('status', 'approved').not('pending_update', 'is', null).select('participant_id'));
  if (!(data as any[])?.length) throw new Fail(CORE_UPDATE_AR.not_editing, 409, 'not_editing');
  await audit('participant', p.email, 'capstone.update-send', 'capstones', p.id, null, { reason: pending.reason });
  // غياب المستشار لا يُقال للمشارك
  await coreRequestMail(p, at).catch((e) => console.error('capstone update mail:', e));
  return await get(p);
}
// إشعار المراجع ما دام الطلب معلقًا بالإرسال نفسه: يُعاد قراءته قبل الإشعار، فإن قُرر فيه أو تغيّر فلا إشعار
export async function coreRequestMail(p: any, sentAt: string) {
  const { data: now } = await db.from('capstones').select('status, pending_update').eq('participant_id', p.id).maybeSingle();
  const live = pendingOf(now);
  if ((now as any)?.status !== 'approved' || !live || live.sent_at !== sentAt) return false;
  const { advisorOf } = await import('./advisor.ts');
  const { SITES } = await import('../_shared/sites.js');
  const adv: any = await advisorOf(p).catch(() => null);
  const to = adv ? adv.email : CONFIG.alertEmail;
  if (!to) return false;
  const initiative = await initiativeFor(p.id);
  const link = adv ? `${SITES.leaders}/x` : `${SITES.admin}/#/leaders/capstones/${encodeURIComponent(p.id)}`;
  const subject = `طلب تحديث لوثيقة مبادرة معتمدة: ${p.full_name || ''}`.trim();
  const html = coreRequestMailBody(p.full_name || 'مشارك', initiative, link);
  if (adv) await sendMail(to, subject, html, [], { category: 'expert_work', recipient: { kind: 'expert' as const, id: adv.id }, about: p.id, actionUntil: actionDeadline(), noteRef: capstoneNoteRef(p.id) });
  else await (await import('./decision-queue.ts')).initiativeTeamMail('capstone_update_team_review', { subject, html, about: p.id });
  return true;
}
export function coreRequestMailBody(participant: string, initiative: string | null, link: string) {
  return mailShell('طلب تحديث لوثيقة معتمدة',
    mailText(`اقترح ${bdi(participant)} تحديثًا لفصول وثيقة ${initiative ? `مبادرة «${bdi(initiative)}»` : 'مبادرته'} المعتمدة، ومعه سببه. تبقى المعتمدة كما هي حتى تقرر: اعتماد التحديث أو إبقاء المعتمدة. والدرجة لا تتغير إلا إن أعدت التقييم صراحة.`)
    + mailButton(link, 'افتح الوثيقة'),
    { family: 'capstone', preheader: 'طلب تحديث لوثيقة مبادرة معتمدة', footnote: '' });
}
// بريد قرار التظلم: القرار وحده وتعليله، بلا درجة ولا سبب التظلم (الحد الأدنى في البريد)
export function appealDecisionMail(name: string | null, rescored: boolean, note: string | null) {
  return mailShell(mailHello(name),
    mailText(rescored ? 'نظر فريق البرنامج في تظلمك على درجة وثيقة مبادرتك، وأُعيد تقييم الوثيقة.' : 'نظر فريق البرنامج في تظلمك على درجة وثيقة مبادرتك، وبقيت الدرجة كما هي.')
    + (note ? mailNote(bdi(note)) : '')
    + mailButton(CONFIG.appUrl, 'افتح رحلتي'),
    { family: 'capstone', preheader: 'قرار تظلمك على درجة الوثيقة', footnote: '' });
}
// بريد القرار للمشارك: بالدور وحده (doerAr)، بلا رقم نسخة
export function coreDecisionMail(name: string | null, accepted: boolean, note: string | null, by = 'advisor') {
  return mailShell(mailHello(name),
    mailText(accepted ? `اعتمد ${doerAr(by)} التحديث الذي اقترحته، فصارت وثيقة مبادرتك المعتمدة بفصولها الجديدة.` : `قرأ ${doerAr(by)} التحديث الذي اقترحته، وبقيت وثيقة مبادرتك المعتمدة كما هي بفصولها المعتمدة.`)
    + (note ? mailNote(bdi(note)) : '')
    + mailButton(CONFIG.appUrl, 'افتح رحلتي'),
    { family: 'capstone', preheader: accepted ? CORE_UPDATE_AR.accepted_mail : CORE_UPDATE_AR.kept_mail, footnote: '' });
}

// النسخة المعتمدة والمقترحة فصلًا بفصل: تُحسب عند العرض ولا تُخزَّن، للمستشار المسند والإدارة وحدهما
// المستشار يراه بعد أن يرسله المشارك وحده (sentOnly)، والإدارة في كل حال ومعه sent
export async function coreUpdateFor(participantId: string, sentOnly = false) {
  try {
    const { data: c } = await db.from('capstones').select('*').eq('participant_id', participantId).maybeSingle();
    const pending = pendingOf(c);
    if ((c as any)?.status !== 'approved' || !pending || !(c as any).snapshot) return null;
    if (sentOnly && !pendingSent(pending)) return null;
    const p = await participantRow(participantId);
    const live = await docFor(p, 'admin');
    return { reason: pending.reason, at: pending.sent_at || pending.at, sent: pendingSent(pending), chapters: chapterDiff(versionSnapshot((c as any).snapshot), versionSnapshot(live)) };
  } catch (e) {
    console.error('capstone core update:', e);
    return null;
  }
}

// إعادة الإجابات الحية لفصول الجوهر إلى الأساس المعتمد المحفوظ مع الطلب: ما تغيّر وحده، والخلاصة كذلك. يرد عدد ما أُعيد
async function restoreCore(participantId: string, base: any) {
  if (!base || typeof base !== 'object') return 0;
  const ids = Object.keys(base.answers || {});
  const subs = ids.length ? ((must(await db.from('model_submissions').select('model_id, answers').eq('participant_id', participantId).in('model_id', ids)) as any[]) ?? []) : [];
  const plan = restorePlan(base, subs);
  const at = new Date().toISOString();
  for (const r of plan) must(await db.from('model_submissions').update({ answers: r.answers, updated_at: at }).eq('participant_id', participantId).eq('model_id', r.model_id));
  if ('summary' in base) must(await db.from('capstones').update({ summary_ar: base.summary ?? null }).eq('participant_id', participantId));
  return plan.length;
}

// القرار: accept يصدر لقطة جديدة ببصمة جديدة (نسخة update)، وkeep يبقي المعتمدة. regrade: إعادة تقييم صريحة بالمعيار.
// as: صفة من قرر (advisor أو admin) تُكتب في التدقيق. الإدارة تملك القرار في كل حال، بسبب إلزامي حين تقرر هي
export async function coreUpdateDecide(a: { email: string | null; id?: string | null }, b: Body, as: 'advisor' | 'admin' | 'deputy' = 'admin') {
  const p = await participantRow(b.participant_id);
  await refuseOwn(a.email, p.id);
  const { data: c } = await db.from('capstones').select('*').eq('participant_id', p.id).maybeSingle();
  const pending = pendingOf(c);
  const regrade = b.regrade === true;
  const ended = (c as any)?.status === 'approved' && cohortEnded(await cohortEndsOf(p));
  const err = (c as any)?.status !== 'approved' ? 'none' : decisionError({ decision: b.decision, pending, regrade, ended, admin: as === 'admin' });
  if (err) throw new Fail((CORE_UPDATE_AR as Record<string, string>)[err], 409, err);
  // التحديث الذي قُرئ نفسه: وقت إرساله، وقبل الإرسال وقت طلبه. والشرط نفسه في الكتابتين
  const seen = seenOf(b);
  if (seen && seen !== (pending.sent_at || pending.at)) throw staleSeen();
  const sameUpdate = (q: any) => (seen ? q.eq(pending.sent_at ? 'pending_update->>sent_at' : 'pending_update->>at', seen) : q);
  const newer = async () => { const now = seen ? pendingOf((await db.from('capstones').select('pending_update').eq('participant_id', p.id).maybeSingle()).data) : null; return !!now && seen !== (now.sent_at || now.at); };
  const note = String(b.note || '').trim().slice(0, 1500) || null;
  const why = String(b.reason || '').trim().slice(0, 500);
  if (as === 'admin' && why.length < 10) throw new Fail('اكتب سبب القرار (عشرة أحرف على الأقل)', 400, 'reason');
  const now = new Date().toISOString();
  const actor = as === 'admin' ? 'admin' : 'system';
  if (b.decision === 'keep') {
    // المقترح كما كتبه المشارك يُحفظ نسخة update مرفوضة (outcome kept) بسببه، لا بصمة لها ولا تُحسب من التحديثات
    // تعذّر بنائه لا يمنع القرار: يُسجَّل في السجل وحده
    const proposal = await docFor(p, 'admin').then(versionSnapshot, (e) => { console.error('capstone kept proposal:', e); return null; });
    const done = must(await sameUpdate(db.from('capstones').update({ pending_update: null, updated_at: now }).eq('participant_id', p.id).not('pending_update', 'is', null)).select('participant_id'));
    if (!(done as any[])?.length) throw await newer() ? staleSeen() : new Fail(CORE_UPDATE_AR.none, 409, 'none');
    // تعود الإجابات الحية لفصول الجوهر إلى نصها المعتمد، فلا تفترق نسخة العمل عن المعتمدة بصمت
    const restored = await restoreCore(p.id, pending.base);
    if (proposal) await recordVersion(p.id, 'update', proposal, a.email, null, pending.reason || null, 'kept');
    await recordAssessment(p, { kind: 'expert', decision: 'update_keep', note, by: a.email, as });
    await resolveNotes(capstoneNoteRef(p.id));
    const { base: _b, ...shown } = pending;
    await audit(actor, a.email, 'capstone.update-keep', 'capstones', p.id, { pending: shown }, { as, note, restored, ...(why ? { reason: why } : {}) });
    mailLater(sendMail(p.email, CORE_UPDATE_AR.kept_mail, coreDecisionMail(p.full_name, false, note, as), [], { category: 'journey' }), 'capstone mail');
    return { success: true, decision: 'keep' };
  }
  // إعادة التقييم الصريحة وحدها تغيّر الدرجة، بالمعيار نفسه وأوزانه يوم القرار
  // وعلى درجة متظلَّم منها هي قاعدة حسم التظلّم نفسها: لا يغيّرها من أعطاها ما دام مدير غيره، ولا يغيّرها خبير قبل الحسم
  let same: SameDecider | null = null;
  if (regrade && gradeWait(c)?.kind === 'appeal') {
    if (as !== 'admin') throw new Fail('درجة وثيقة المبادرة قيد المراجعة عند الإدارة. لا يُعاد تقييمها قبل حسمها', 409, 'doc_hold');
    same = await deciderGuard(a, c, 'appeal', b);
  }
  let graded: Body = {};
  const regradeCfg = regrade ? await capstoneSettingsOf(p) : null;
  if (regrade) {
    let rubric;
    const rubricDef = regradeCfg!;
    try { rubric = cleanRubric(b.scores, b.notes, rubricDef); } catch (e) { throw new Fail((e as Error).message); }
    const { levels } = await levelsOf(p.id);
    const key = trackKey(levels);
    const { data: t } = key ? await db.from('tracks').select('priority_dimension').eq('key', key).maybeSingle() : { data: null };
    const priority = await participantPriority(p.id, levels, (t as any)?.priority_dimension || null);
    graded = { scores: rubric.scores, notes: rubric.notes, score: rubricScore(rubric.scores, rubricPriority(levels, priority), rubricDef) };
  }
  // اللقطة الجديدة كما يُجمَّد الاعتماد (approve): بمعيار المستشار، والمحتوى النظيف وبصمته مجمدان. الشهادة لا تُمس
  // الدرجة الجديدة لا تُكتب قبل القبول المشروط: تُحقن في البناء لتدخل اللقطة، وتُكتب معها في التحديث نفسه
  const built = await build(p);
  if (regrade && built.capstone) built.capstone = { ...built.capstone, ...graded };
  const snapshot: any = await docOf(p, 'admin', built);
  const prevVersion = Number((c as any).snapshot?.meta?.version) || 1;
  snapshot.meta = { ...(snapshot.meta || {}), version: prevVersion + 1 };
  snapshot.issued = freezeIssued(snapshot);
  // حد المعيار (P-04، م8): الدرجة الجديدة الراسبة بالحد وحده تُعلَّم للإدارة (floor)، وبلاها تُطوى علامة معلقة، في الكتابة نفسها (regradePatch)
  const fl = regradePatch({ regrade, cfg: regradeCfg, graded, opts: (c as any).doc_options, at: now });
  // وصاحب الدرجة الجديدة يُعرف بها في الكتابة نفسها، فلا يحسم تظلّمًا يأتي منها. وما غُيّر في أثناء تظلّم مفتوح لا يمنع من غيّره أن يحسمه
  const before = (c as any).doc_options || {}, base: any = (fl.patch as any).doc_options || before;
  const opts = regrade && gradeWait(c)?.kind !== 'appeal' ? { doc_options: { ...base, review: { ...(base.review || {}), regraded: { by: a.email, at: now } } } } : fl.patch;
  const write = sameUpdate(db.from('capstones').update({ ...graded, ...opts, snapshot, pending_update: null, updated_at: now }).eq('participant_id', p.id).not('pending_update', 'is', null));
  const done = must(await ((opts as any).doc_options && (c as any).doc_options ? write.eq('doc_options', JSON.stringify(before)) : write).select('participant_id'));
  if (!(done as any[])?.length) {
    if (await newer()) throw staleSeen();
    const { data: still } = await db.from('capstones').select('pending_update').eq('participant_id', p.id).maybeSingle();
    throw (still as any)?.pending_update ? new Fail('تغيّر حال الوثيقة للتو، حدّث الصفحة وأعد المحاولة', 409, 'conflict') : new Fail(CORE_UPDATE_AR.none, 409, 'none');
  }
  if (fl.opened) await audit(actor, a.email, 'capstone.second-eligible', 'capstones', p.id, null, { triggers: fl.mark.triggers, score: graded.score, via: 'update' });
  await resolveNotes(capstoneNoteRef(p.id));
  await recordVersion(p.id, 'update', versionSnapshot(snapshot), a.email, issuedFingerprint(snapshot), pending.reason || null);
  // بلا إعادة تقييم لا درجات في الصف: الدرجة المعتمدة باقية كما هي، والصف يسجل القرار وحده
  await recordAssessment(p, { kind: 'expert', decision: 'update_accept', ...(regrade ? { scores: graded.scores, notes: graded.notes, score: graded.score } : {}), note, by: a.email, as });
  await audit(actor, a.email, 'capstone.update-accept', 'capstones', p.id, { fingerprint: issuedFingerprint((c as any).snapshot), score: (c as any).score },
    { fingerprint: issuedFingerprint(snapshot), as, regrade, ...(regrade ? { score: graded.score } : {}), ...(same ? { same_person: true } : {}), note, ...(why ? { reason: why } : {}) });
  mailLater(sendMail(p.email, CORE_UPDATE_AR.accepted_mail, coreDecisionMail(p.full_name, true, note, as), [], { category: 'journey' }), 'capstone mail');
  return { success: true, decision: 'accept', regrade };
}
export async function adminCoreUpdate(a: Admin, b: Body) {
  await coreUpdateDecide({ email: a.email, id: a.id }, b, 'admin');
  return adminGet({ participant_id: b.participant_id }, a);
}

export const CAPSTONE_CLOSED_AR = 'انتهت دفعتك وانقضت مهلة إرسال الوثيقة، فلا تُرسل الآن. تواصل مع فريق البرنامج';
export async function submit(p: any, b: Body = {}) {
  // إقرار الأصالة (المرحلة هـ): سطر واحد يُقَر عند كل تقديم، ويُحفظ مع التقديم (doc_options.attest وسجل التدقيق)
  if (b?.attest !== true) throw new Fail(AUTHENTICITY_REQUIRED_AR, 400, 'attest');
  const d = await build(p);
  const status = d.capstone?.status || 'draft';
  // إعادة التقديم الواحدة لها مهلة: انقضاؤها يغلق الإرسال ويبقى ما قُيّم
  const resub = (d.capstone?.doc_options as any)?.review?.resubmission;
  if (status === 'returned' && resub?.used && !resub.submitted_at && resub.until && todayUtc() > resub.until) throw new Fail(`انقضت مهلة إعادة التقديم (${dateAr(resub.until)})`, 409, 'resubmit_closed');
  // الخادم هو الحارس: إعداد الدفعة يُقرأ هنا من القاعدة لا من العميل. تعذّر قراءته يعني الأصل provisional (اشتراط الاعتماد)، فلا يمر تقديم بخطأ قراءة
  const card = cardOf(d, cardGateOf((await cohortOf(p).catch(() => ({ cohort: null })) as any).cohort));
  const gate = canSubmit(gateOf(d, status, card), d.cfg);
  if (!gate.ok) throw new Fail(gate.reason as string, 400, 'not_ready');
  // البطاقة مسلَّمة لم تُراجَع (دفعة with_document وحدها تصل هنا بها): تُسجَّل في التدقيق ويُقال للمراجع في بريده وشاشته
  const cardPending = card?.status === 'submitted';
  // بعد انتهاء الدفعة: غير المرسلة والمعادة المنقضية مهلتها صفر، فلا يُفتح الإرسال ليعلّقها بلا حد (قاعدة المالك 2026-11-29)
  if ((await endStateOf(p, status)).st.state === 'zero') throw new Fail(CAPSTONE_CLOSED_AR, 409, 'capstone_closed');
  const now = new Date().toISOString();
  must(await db.from('capstones').upsert({
    participant_id: p.id, status: 'submitted', readiness: d.readiness, submitted_at: now, updated_at: now,
  }, { onConflict: 'participant_id' }));
  await audit('participant', p.email, 'capstone.submit', 'capstones', p.id, null, { readiness: d.readiness, initiative: d.initiative, attest: true, ...(cardPending ? { card: 'submitted' } : {}) });
  // التقديم مسجَّل فوقه: تعذّر هذه الكتابة يُسجَّل ولا يُفشل تقديمًا تم (الإقرار محفوظ في سجل التدقيق أيضًا)
  // التقييم الذاتي الاختياري (المرحلة 5): يُحفظ مع هذا التقديم وحده ويُكتب فوق السابق، فتقديم بلاه يمسح ما قبله. إعداد مطفأ لا يحفظ شيئًا
  const self = d.cfg.self_assessment ? cleanSelfScores(b?.self_scores, d.cfg.rubric) : null;
  await mergeReview(p.id, (o) => ({ ...withoutSelf(o), ...(self ? { self: { scores: self, at: now } } : {}), attest: { at: now }, ...(o.review?.resubmission?.used && !o.review.resubmission.submitted_at && status === 'returned' ? { review: { ...o.review, resubmission: { ...o.review.resubmission, submitted_at: now } } } : {}) })).catch((e) => console.error('capstone submit review merge:', e));
  // شكل الوثيقة نفسه الذي تُجمَّد به لقطة الاعتماد (docOf)، فيُقارن الإرسال بالمعتمد بلا فروق عرض
  const subSnap = versionSnapshot(await docOf(p, 'participant', { ...d, capstone: { ...(d.capstone || {}), status: 'submitted' } }).catch(() => sectionsFromBuild(d, d.capstone?.summary_ar || '')));
  // خط الأساس تلقائي عند أول تسليم (قرار المالك 2026-12-06): لا يتوقف على إدارة. إن لم تسبقه نسخة فهو هذا التسليم نفسه (auto)،
  // وإلا «معاد بناؤه» من أقدم نسخة محفوظة بتاريخها (rebuilt، أصل صادق للمدقق). مرة واحدة، ومتسامح لا يُفشل التقديم؛
  // وما تعذّر هنا يسده ensureBaselines في الساعة التالية. المسودات لا تُجمّد شيئًا: الجزء ليس خط أساس
  await freezeBaseline(p.id, { origin: 'rebuilt', freshOrigin: 'auto', by: 'system', fallback: subSnap });
  const subVersion = await recordVersion(p.id, 'submit', subSnap, p.email);
  // التسليم بعد طلب تعديل يغلقه بنسخته (المرحلة الثانية)، فتظهر في المسيرة «إغلاق طلب التعديل»
  if (status === 'returned') await closeChangeRequest(p.id, subVersion, p.email);
  // ما أُعيد إليه أُرسل: يُغلق «ينتظرك» في صندوقه (الوثيقة، وبطاقتها إن سُلّمت معها)
  await resolveNotes(docReturnRef(p.id));
  // الرأي الآلي المقترح للمراجع (المرحلة الثالثة): يُطلب في الخلفية إن فعّله البرنامج، فلا يؤخر التقديم ولا يفشله
  await import('./capstone-ai.ts').then((A) => { void A.suggestLater(subVersion); }).catch((e) => console.error('capstone ai queue:', (e as Error)?.message || e));
  // تأكيد للمشارك وإشعار لمراجعه (م2): بعد الحفظ والتسجيل، وتعذّر البريد لا يُفشل التقديم
  const mail = await submitMails(p, d.initiative, (d.capstone?.revisions || 0) > 0 || status === 'returned', cardPending).catch((e) => { console.error('capstone submit mail:', e); return { reviewer_notified: false }; });
  // غياب المراجع لا يُقال للمشارك أبدًا (قرار المالك 2026-11-30): ينبَّه به الإدارة والمشرف العام وحدهما (submitMails)
  void mail;
  return await get(p);
}

// بريد التقديم: قوالب البريد القائمة ومسار sendMail نفسه (الطابور وتفضيلات المستلم). لا يذكر سياسة الخصوصية ولا أرقام نسخ
export function submitConfirmMail(name: string | null, initiative: string | null, again: boolean) {
  return mailShell(mailHello(name),
    mailText(`وصلتنا ${initiative ? `وثيقة مبادرة «${bdi(initiative)}»` : 'وثيقة مبادرتك'}${again ? ' بعد تحسينها' : ''}، وهي الآن عند المستشار ليراجعها. تصلك رسالة حين يكتب ملاحظاته أو يقبلها، ولا تُعدَّل الوثيقة أثناء المراجعة.`)
    + mailButton(CONFIG.appUrl, 'افتح رحلتي'),
    { family: 'capstone', preheader: 'وصلت وثيقة مبادرتك إلى المستشار', footnote: '' });
}
export function submitReviewerMail(reviewer: string | null, participant: string, initiative: string | null, again: boolean, link: string, cardPending = false) {
  return mailShell(mailHello(reviewer, 'أهلًا فريق البرنامج'),
    mailText(`${again ? 'أعاد' : 'قدّم'} ${bdi(participant)} وثيقة مبادرته${initiative ? ` «${bdi(initiative)}»` : ''}${again ? ' بعد تحسينها' : ''}، وهي بانتظار مراجعتك.${cardPending ? ` ${CARD_PENDING_MAIL_AR}` : ''}`)
    + mailButton(link, reviewer ? 'افتح صفحة القرار' : 'افتح صفحة المراجعة'),
    { family: reviewer ? 'capstone' : 'admin', preheader: 'وثيقة مبادرة بانتظار مراجعتك', footnote: '' });
}
export const CAPSTONE_MAIL_SKIPPED = 'capstone.reviewer-mail-skipped';
// تنبيه تشغيلي حين لا يصل إشعار التقديم إلى أحد (تصور صدق حالة المراجع، المرحلة 1): لا يكفي سطر التدقيق. مفتاح التهدئة
// المشارك، فوثيقتان في عشر دقائق تنبيهان. التفاصيل معرّف المشارك وسببه، والاسم في متن بريد الإدارة وحده (mail)
export const CAPSTONE_NO_REVIEWER_ALERT = 'capstone_no_reviewer';
async function noReviewerAlert(p: any, reason: string) {
  const { raiseAlert } = await import('./core.ts');
  await raiseAlert(CAPSTONE_NO_REVIEWER_ALERT, { participant_id: p.id, reason }, { key: p.id, mail: { 'المشارك': p.full_name || 'مشارك' } })
    .catch((x) => console.error('capstone no reviewer alert:', x));
}
export async function submitMails(p: any, initiative: string | null, again: boolean, cardPending = false): Promise<{ reviewer_notified: boolean }> {
  if (simulated(p)) return { reviewer_notified: false };
  await sendMail(p.email, again ? 'وصلت وثيقة مبادرتك بعد تحسينها' : 'وصلت وثيقة مبادرتك', submitConfirmMail(p.full_name, initiative, again), [], { category: 'journey', topic: 'capstone-submitted' })
    .catch((e) => console.error('capstone submit confirm:', e));
  // المراجع: مستشاره، وبلاه فريق البرنامج. تعذّر معرفة المستشار لا يحوّلها للفريق بتخمين: تبقى في طابور المراجعة
  const { advisorOf } = await import('./advisor.ts');
  let adv: any = null;
  // تعذّر معرفة المستشار أو غياب أي مستلم كان يُسقط البريد بصمت (R2، تقرير الجودة 2026-11-29): يُسجَّل في التدقيق
  // ويُرفع تنبيه تشغيلي، والوثيقة باقية في طابور المراجعة عند المستشار وفي اللوحة
  const skipped = async (reason: string, extra: Record<string, unknown> = {}) => {
    await audit('system', 'capstone', CAPSTONE_MAIL_SKIPPED, 'capstones', p.id, null, { reason, ...extra }).catch((x) => console.error('capstone mail audit:', x));
    // حساب الاختبار لا يرفع تنبيهًا تشغيليًا (قاعدة العد counted)
    if (!p.is_test) await noReviewerAlert(p, reason);
    return { reviewer_notified: false };
  };
  try { adv = await advisorOf(p); } catch (e) {
    if (!(e instanceof Fail)) throw e;
    return skipped('advisor_unknown', { detail: e.message });
  }
  const { SITES } = await import('../_shared/sites.js');
  const to = adv ? adv.email : CONFIG.alertEmail;
  if (!to) return skipped('no_recipient');
  // رابط المستشار يفتح صفحة القرار نفسها (تقرير خبراء الوثيقة، المرحلة 3): الوثيقة والمعيار والقرار جنبًا إلى جنب، لا لوحة عامة
  const link = adv ? `${SITES.leaders}${decisionPath(p.id)}` : `${SITES.admin}/#/leaders/capstones/${encodeURIComponent(p.id)}`;
  const { firstName } = await import('./hall.js');
  try {
    const subject = `وثيقة مبادرة بانتظار مراجعتك: ${p.full_name || ''}`.trim();
    const html = submitReviewerMail(adv ? firstName(adv.full_name) : null, p.full_name || 'مشارك', initiative, again, link, cardPending);
    // فريق البرنامج: مباشرة كما كان، أو عبر «التوجيه» حين يُفعَّل (طابور القرار، المرحلة ب)
    if (adv) await sendMail(to, subject, html, [], { category: 'expert_work', recipient: { kind: 'expert' as const, id: adv.id }, about: p.id, actionUntil: actionDeadline(), noteRef: capstoneNoteRef(p.id) });
    else await (await import('./decision-queue.ts')).initiativeTeamMail('capstone_team_review', { subject, html, about: p.id });
  } catch (e) {
    await skipped('send_failed', { to_expert: adv?.id || null, detail: String((e as Error)?.message || e).slice(0, 300) });
    throw e;
  }
  return { reviewer_notified: true };
}

// إعادة إشعار الوثائق اليتيمة (تصور صدق حالة المراجع، المرحلة 1): حين يُعيَّن مستشار لدفعة أو مجموعة أو يُضبط المشرف
// الافتراضي، يصل كل وثيقة مقدَّمة صار لها مراجع بريد «بانتظار مراجعتك» مرة واحدة. منع التكرار بسطر تدقيق مفتاحه
// capstoneNoteRef والخبير (entity_id)، فإعادة الحفظ نفسها لا تكرر البريد، وتغيير المراجع إلى آخر يُبلغ الجديد مرة
export const CAPSTONE_RENOTIFY_ACTION = 'capstone.reviewer-renotified';
export const renotifyKey = (participantId: string, expertId: string) => `${capstoneNoteRef(participantId)}:${expertId}`;
// والبطاقات المسلّمة التي صار لها مستشار بالتعيين نفسه تُعاد معها (model-digest.ts renotifyGateOrphans، المرحلة ج2): مواضع
// الاستدعاء الثلاثة (الدفعة والمجموعة وفريق الدفعة) لا تتغير. cards عددها حين يُرسل شيء، وتعذّرها لا يُسقط إعادة الوثائق.
// expertId (الخبير المعيَّن للتو) يحصر إعادة البطاقات فيمن صار هو مراجعها، وإعادة الوثائق كما كانت
// طابور القرار (decision-queue.ts، المرحلة أ): من فُعّل له الطابور يُكتب كل عنصر في «ينتظرك» ويُمسك بريده، ثم يصله بريد واحد
// بعددها الآن (flushExperts) بدل رسالة لكل وثيقة وبطاقة. grouped عدد من وصله البريد المجمّع
export async function renotifyOrphans(scope: { cohortId?: string | null; expertId?: string | null } = {}) {
  const cards = await import('./model-digest.ts').then((m) => m.renotifyGateOrphans(scope))
    .catch((e) => { console.error('gate renotify:', (e as Error)?.message || e); return null; });
  const docs = await renotifyDocs({ cohortId: scope.cohortId });
  const held = [...(cards?.held || []), ...docs.held];
  const grouped = held.length ? await import('./decision-queue.ts').then((m) => m.flushExperts(held))
    .catch((e) => { console.error('decision queue flush:', (e as Error)?.message || e); return null; }) : null;
  return { sent: docs.sent, ...(cards?.sent ? { cards: cards.sent } : {}), ...(grouped?.sent ? { grouped: grouped.sent } : {}) };
}
async function renotifyDocs(scope: { cohortId?: string | null } = {}): Promise<{ sent: number; held: string[] }> {
  const caps = ((must(await db.from('capstones').select('participant_id, participants!inner(*)').eq('status', 'submitted')
    .order('submitted_at', { ascending: true }).limit(500)) as any[]) ?? []);
  if (!caps.length) return { sent: 0, held: [] };
  const { advisorsOf } = await import('./advisor.ts');
  const live = caps.map((c) => c.participants).filter((p: any) => p && !simulated(p) && !p.is_test && p.status !== 'suspended');
  const map = await advisorsOf(live).catch(() => new Map<string, any>());
  let want = live.map((p: any) => ({ p, adv: map.get(p.id) })).filter((x: any) => x.adv?.email);
  if (scope.cohortId) {
    const { cohortOf } = await import('./programs.ts');
    const inCohort: any[] = [];
    for (const x of want) if (((await cohortOf(x.p).catch(() => ({ cohort: null }))).cohort as any)?.id === scope.cohortId) inCohort.push(x);
    want = inCohort;
  }
  if (!want.length) return { sent: 0, held: [] };
  const keys = want.map((x: any) => renotifyKey(x.p.id, x.adv.id));
  const done = new Set<string>();
  for (let i = 0; i < keys.length; i += 200) {
    for (const r of ((must(await db.from('audit_log').select('entity_id').eq('action', CAPSTONE_RENOTIFY_ACTION).in('entity_id', keys.slice(i, i + 200))) as any[]) ?? [])) done.add(r.entity_id);
  }
  // من وصله بريد التقديم نفسه لا يُعاد إشعاره: إشعار في صندوقه بالمرجع نفسه
  const { SITES } = await import('../_shared/sites.js');
  const { firstName } = await import('./hall.js');
  let sent = 0;
  const held = new Set<string>();
  for (const { p, adv } of want) {
    const key = renotifyKey(p.id, adv.id);
    if (done.has(key) || (await alreadyNotified(p.id, adv.id))) continue;
    // السطر بعد نجاح البريد: تعذّر البريد يُعاد في الحفظ التالي، وتعذّر سطر التدقيق لا يوقف بقية الوثائق
    try {
      const r = await sendMail(adv.email, `وثيقة مبادرة بانتظار مراجعتك: ${p.full_name || ''}`.trim(), submitReviewerMail(firstName(adv.full_name), p.full_name || 'مشارك', await initiativeFor(p.id).catch(() => null), false, `${SITES.leaders}${decisionPath(p.id)}`), [],
        { category: 'expert_work', recipient: { kind: 'expert' as const, id: adv.id }, about: p.id, actionUntil: actionDeadline(), noteRef: capstoneNoteRef(p.id) });
      if (r === 'held') held.add(adv.id);
      sent += 1;
    } catch (e) { console.error('capstone renotify:', (e as Error)?.message || e); continue; }
    await audit('system', 'capstone', CAPSTONE_RENOTIFY_ACTION, 'capstones', key, null, { participant_id: p.id, expert_id: adv.id })
      .catch((x) => console.error('capstone renotify audit:', x));
  }
  return { sent, held: [...held] };
}
// بريد التقديم وصل هذا الخبير: إشعار في صندوقه بالمرجع نفسه (participant_notifications). تعذّر القراءة يُعدّ «لم يصل»
async function alreadyNotified(participantId: string, expertId: string) {
  const { count, error } = await db.from('participant_notifications').select('id', { count: 'exact', head: true })
    .eq('ref', capstoneNoteRef(participantId)).eq('expert_id', expertId);
  return !error && (count ?? 0) > 0;
}

// مرجع «ينتظرك» لوثيقة المبادرة في صندوق المستشار (H17): يحمله بريد التسليم وبريد التعليق بعد الانتهاء، ويغلقه قرار المراجعة
export const capstoneNoteRef = (participantId: string) => `capstone:${participantId}`;

// ── الوثيقة كاملة: مصدر واحد للعرض والطباعة عند الجميع ──
// audience: participant يرى معيار المستشار بعد الاعتماد فقط، admin يراه دائمًا
async function docFor(p: any, audience: 'participant' | 'admin' | 'sponsor' | 'org') {
  return (await docAndBuild(p, audience)).doc;
}
// الوثيقة ومعها بناؤها، فلا يُبنى مرتين من يحتاج الاثنين (adminGet، expertDoc)
async function docAndBuild(p: any, audience: 'participant' | 'admin' | 'sponsor' | 'org') {
  const d = await build(p);
  return { d, doc: await docOf(p, audience, d) };
}
async function docOf(p: any, audience: 'participant' | 'admin' | 'sponsor' | 'org', d: any) {
  const c = d.capstone;
  // تجميع الفصول القصيرة للتأسيسي يُحسب هنا من مستويات المحتوى، ولا يصل المستوى نفسه: تلميح joins على التابع وحده
  const joins = displayJoins(d.sections.map((s: any) => ({ key: s.model.key, dimension: s.model.dimension })), d.content);
  const [org, { cohort }] = await Promise.all([
    p.organization_id ? db.from('organizations').select('name, logo, color, status').eq('id', p.organization_id).maybeSingle().then((r: any) => r.data) : null,
    cohortOf(p),
  ]);
  const cost = d.sections.find((s: any) => s.model.key === 'cost-plan');
  const status = c?.status || 'draft';
  const showReview = audience === 'admin' || (audience === 'participant' && status === 'approved');
  return {
    meta: {
      ref: `MI-CP-${String(p.id).slice(0, 8).toUpperCase()}`, version: (c?.revisions || 0) + 1, generated_at: new Date().toISOString(),
      status, status_title: (STATUS_TITLES as Record<string, string>)[status], submitted_at: c?.submitted_at || null, approved_at: c?.approved_at || null,
      participant: { name: p.full_name, name_en: p.name_en || null, job_title: p.job_title || null },
      // شعار الجهة ولونها للجهة النشطة وحدها، كما في participant.ts orgLogo
      org: org ? { name: org.name, logo: org.status === 'active' ? org.logo || null : null, color: org.status === 'active' ? org.color || null : null } : (p.organization_name ? { name: p.organization_name, logo: null, color: null } : null),
      cohort: cohort && !cohort.is_default ? cohort.name : null,
      // هوية الدفعة (اسم البرنامج وشعاره ولونه، cohorts.identity): توقيع بعد الجهة، وتُجمَّد مع اللقطة كهوية الجهة
      cohort_brand: cohort && !cohort.is_default ? cohortIdentity(cohort) : null,
      // شكل النسخة المؤسسية من المسار (document-forms.js): يُحل هنا، ويُجمَّد في لقطة الاعتماد
      track_key: trackKey(d.levels), priority: d.priority || null,
      doc_form: docFormFor({ levels: d.levels, priority: d.priority || null }),
      app_url: CONFIG.appUrl,
      track: d.track ? { title: d.track.title_ar, priority: d.weighted, ...(d.provisional ? { provisional: true } : {}) } : null,
      // profile: هوية المشارك (ملف تعريفه) لاسم الوثيقة المطبوعة وتلميح النوع فيها؛ لا مستوى ملخص في الوثيقة
      profile: profileKey(d.levels, d.priority), scope: d.scope, scope_title: d.scope ? (SCOPE_TITLES as Record<string, string>)[d.scope] : null,
      // مكان المبادرة من بطاقتها لا من ملف المشارك: الجهة المسجّلة في الملف راعية البرنامج، لا مالكة المبادرة (anatomy.json writing_rules)
      host: String(d.charter.host || '').trim() || null, context: String(d.charter.context || '').trim() || null,
      // جهة العمل الفعلية للقائد بعد الجهة المستضيفة في البطاقة (H5، countries.js employerOf): لا اسم الجهة الراعية ولا الدفعة
      employer: employerOf(p),
      initiative: d.initiative, sponsor: d.charter.sponsor || null, start: d.charter.start || null, end: d.charter.end || null,
      readiness: d.readiness,
    },
    summary: c?.summary_ar || '',
    sections: d.sections.map((s: any) => ({
      key: s.model.key, title: s.model.title_ar, icon: s.model.icon || '◆', dimension: s.model.dimension,
      // تلميح عرض محايد: الفصل يُطبع في صفحة أصله (displayPages)
      ...(joins[s.model.key] ? { joins: joins[s.model.key] } : {}),
      // الفصل الاختياري للمشارك (لا حقل مطلوبًا فيه، counted: false): يُعرض «اختياري» ولا يُعد فراغه نقصًا في ملحق ما ينقص
      ...chapterFlags(s.state, s.closing),
      ...(s.state.later ? { later: true } : {}),
      ...(s.state.deferred ? { deferred: true, opens_at: s.state.opens_at || null } : {}),
      // الجدول بأعمدة المشارك الظاهرة وعناوينها (viewTable، أعمدة التأسيسي): مصدر واحد للوثيقة والطباعة ولوحات المستشار والإدارة
      fields: s.fields.map((f: any) => { const t = f.type === 'table' ? viewTable(f, s.answers[f.key] ?? null) : null;
        // optional-exempt: حقل نموذج لا نشاط، ويُحمل اختياره للمستوى إلى فحص الإصدار
        return { key: f.key, label: f.label, type: f.type, columns: t ? t.columns : f.columns || null, ...(t?.labels ? { labels: t.labels } : {}), value: t ? t.rows : s.answers[f.key] ?? null, ...(f.required === false ? { required: false } : {}) }; }),
    })),
    cost: cost ? costSummary({ ...cost.model, fields: cost.fields }, cost.answers) : null,
    checks: d.checks,
    review: showReview && c?.scores ? { score: c.score, scores: c.scores, notes: c.notes || {}, note: c.review_note || null, priority: d.weighted } : null,
    sponsor: sponsorView(c),
    // ما قُيِّم يُقرأ بمعياره المحفوظ في آخر تقييم رسمي (capstone_assessments.rubric)، فلا تُعرض درجات قديمة بعناوين معيار تغيّر بعدها.
    // بلا تقييم: المعيار النافذ للدفعة (effectiveRubric)
    rubric: ((c?.scores ? await assessedRubricOf(p.id) : null) || effectiveRubric(d.cfg ?? null)).map((r: any) => ({ key: r.key, title: r.title, dimension: r.dimension })),
  };
}
// المعيار المحفوظ في آخر تقييم رسمي (قرار خبير أو رأي ثانٍ أو تظلم أو لجنة) أو null. تعذّر القراءة يعيد null فيُقرأ النافذ
export async function assessedRubricOf(participantId: string): Promise<any[] | null> {
  try {
    const { data, error } = await db.from('capstone_assessments').select('rubric').eq('participant_id', participantId).in('kind', RUBRIC_LOCK_KINDS as unknown as string[])
      .not('decision', 'in', `(${RUBRIC_LOCK_SKIP.join(',')})`).order('created_at', { ascending: false }).limit(1);
    const r = !error && Array.isArray(data) ? (data[0] as any)?.rubric : null;
    return Array.isArray(r) && r.length ? r : null;
  } catch { return null; }
}

// سجل قرارات البوابات (المرحلة الخامسة): يُقرأ من سجل التدقيق لحظة العرض، فلا نسخة ثانية ولا لقطة تتجمد قبل مراجعات الأثر.
// أفعال الوثيقة على كيانها، واعتماد البطاقة على تسليمها، ومراجعات الأثر على صفوف المتابعة. تعذّر القراءة يعيد سجلًا فارغًا
async function decisionsFor(participantId: string, approvedAt: string | null) {
  try {
    const [{ data: card }, { data: ups }] = await Promise.all([
      db.from('model_submissions').select('id, learning_models!inner(key)').eq('participant_id', participantId).eq('learning_models.key', CHARTER_KEY).maybeSingle(),
      db.from('capstone_updates').select('id').eq('participant_id', participantId),
    ]);
    const ids = [participantId, (card as any)?.id, ...((ups || []) as any[]).map((u) => u.id)].filter(Boolean).map(String);
    const { data: ev } = await db.from('audit_log').select('action, created_at, after, entity_id').in('entity_id', ids).in('action', GATE_ACTIONS).order('created_at').limit(200);
    return gateDecisions((ev || []) as any[], { approved_at: approvedAt });
  } catch (e) {
    console.error('capstone decisions:', e);
    return [];
  }
}

// المعتمدة تُعرض من لقطتها، فلا يغيّرها تعديل لاحق على نموذج أو حقل. سجل القرارات يُضاف حيًا فوق أي منهما
async function recordFor(p: any, audience: 'participant' | 'admin' | 'sponsor' | 'org') {
  return (await recordAndBuild(p, audience)).doc;
}
// السجل ومعه البناء الحي إن بُني (غير المعتمدة)، وإلا null: المعتمدة من لقطتها
async function recordAndBuild(p: any, audience: 'participant' | 'admin' | 'sponsor' | 'org'): Promise<{ doc: any; d: any }> {
  // الصف وقرار الرمز معًا (المرحلة ج)، ويُنتظران بالترتيب السابق فيسقط الطلب بالخطأ نفسه
  const cP = db.from('capstones').select('status, snapshot, approved_at').eq('participant_id', p.id).maybeSingle();
  const optP = docOptionsOf(p.id); optP.catch(() => {});
  const { data: c } = await cP;
  // قرار رمز التحقق حيًا لا من اللقطة (المرحلة 33): القرار وحده بلا من قرر ولا سببه، وverify-mark.js يقرؤه بـ effectiveQr
  const options = docOptionsView(await optP);
  if (c?.status === 'approved' && c.snapshot) {
    const doc = { ...c.snapshot, doc_options: options };
    if (audience !== 'admin' && audience !== 'participant') doc.review = null;
    return { doc: { ...doc, decisions: await decisionsFor(p.id, c.approved_at || null) }, d: null };
  }
  // قرارات الوثيقة غير المعتمدة لا تنتظر البناء
  const decP = decisionsFor(p.id, null); decP.catch(() => {});
  const built = await docAndBuild(p, audience);
  const d = built.d, doc = { ...built.doc, doc_options: options };
  return { doc: { ...doc, decisions: await decP }, d };
}

// الإدارة تفتح وثيقة مشارك لم يُعتمد مساره: الرفض نفسه (locked) بصيغة المدير لا بصيغة المشارك («وثيقة مبادرتك»)
export const ADMIN_DOC_LOCKED_AR = 'لا تُبنى وثيقة هذا المشارك قبل اعتماد مساره';
async function adminRecordAndBuild(p: any): Promise<{ doc: any; d: any }> {
  try { return await recordAndBuild(p, 'admin'); } catch (e) {
    if (e instanceof Fail && e.code === 'locked') throw new Fail(ADMIN_DOC_LOCKED_AR, 403, 'locked');
    throw e;
  }
}

// الوثيقة المعتمدة تحمل متابعتها، فيطبع التقرير الخطة وما تحقق منها معًا
async function withTracking(doc: any, participantId: string) {
  return doc?.meta?.status === 'approved' ? { ...doc, tracking: await trackingOf(participantId) } : doc;
}

// للخبير من بوابته (file.ts capstoneDoc بعد فحص نطاقه ومفتاح الرؤية): الوثيقة كما يقرؤها الراعي، بلا معيار المستشار ودرجته
// ومعها مستوى الوثيقة وموقع كل فصل منه (review_levels)، فلا يفقد المراجع تمييز المستوى. تعذّر البناء لا يحجب الوثيقة
export async function expertDoc(participantId: string) {
  const p = await participantRow(participantId);
  const { doc: built, d } = await recordAndBuild(p, 'sponsor');
  // مسودات المشارك (المرحلة ب، قرار المالك 2026-12-16): نص فصل لم يُسلَّم لا يصل الخبير إلا بمفتاح الرؤية adv_drafts.
  // المعتمدة من لقطتها (d = null) لا مسودة فيها. وتعذّر قراءة المفتاح يحجب (افتراضه مطفأ)
  // ما ينقص كل فصل (تصور لوحة الفجوات م3) من البناء نفسه قبل الحجب، فيُسقط withoutDrafts أسماء الفصل المحجوب
  const document = d ? await withoutDrafts(withChapterGaps(built, d), d, p.id) : built;
  // المعتمدة من لقطتها، فالملحق يُبنى حيًا ويُعلَّم «الحالة الآن» (levelsView)
  const levels = await (d ? Promise.resolve(d) : build(p)).then((x) => levelsView(x, !d), () => null);
  return withTracking(levels ? { ...document, review_levels: levels } : document, p.id);
}

// الوثيقة للجهة (العرض orgDoc، والتحميل والتصدير coordDocExport): ما لم يُسلَّم محجوب بالقاعدة نفسها (withoutDrafts) بمفتاح coord_drafts،
// وخلاصة الوثيقة نصها كذلك قبل أول تقديم. المعتمدة من لقطتها (d = null) لا مسودة فيها
async function orgDocument(p: any) {
  const { doc, d } = await recordAndBuild(p, 'org');
  if (!d) return doc;
  const out = await withoutDrafts(doc, d, p.id, 'coord_drafts');
  if (d.capstone?.submitted_at || !out.summary) return out;
  // لم يتغير شيء: إما المفتاح مفتوح أو كل الفصول مُرسلة، فيُسأل المفتاح عن الخلاصة وحدها
  const open = out === doc && (await (await import('./visibility.ts')).visibilityOfParticipant(p.id).catch(() => null))?.coord_drafts === true;
  return open ? out : { ...out, summary: '' };
}

/**
 * من بطاقته مسودة لم تُرسل ولم تُقدَّم وثيقته (draftHidden)، والمفتاح coord_drafts مطفأ لدفعته: اسم مبادرته وهدفها لا يصلان الجهة.
 * مصدر واحد للسجل (orgList) وتنزيل المشاركين وتصدير الدفعة. تعذّر قراءة المفتاح يحجب
 * @param known صفوف البطاقات والوثائق إن قرأها المستدعي
 */
export async function hiddenOrgCards(ids: string[], known: { cards?: any[]; caps?: any[] } = {}): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const [cards, caps] = await Promise.all([
    known.cards ?? allFor(ids, () => db.from('model_submissions').select('participant_id, status, learning_models!inner(key)').eq('learning_models.key', CHARTER_KEY).order('participant_id')),
    known.caps ?? allFor(ids, () => db.from('capstones').select('participant_id, status, submitted_at').order('participant_id')),
  ]) as [any[], any[]];
  const cap = new Map(caps.map((c) => [c.participant_id, c]));
  const draft = cards.filter((s) => { const c = cap.get(s.participant_id); return c?.status !== 'approved' && draftHidden({ status: s.status ?? null }, c); }).map((s) => s.participant_id as string);
  if (!draft.length) return new Set();
  try {
    const { visibilityOfMany } = await import('./visibility.ts');
    // counting-exempt: معرّفات قرأها المستدعي بقاعدته، والقراءة لدفعة كل منهم لا للعد
    const people = await allFor(draft, () => db.from('participants').select('id, organization_id, is_demo').order('id'), 'id');
    const vis = await visibilityOfMany(people);
    return new Set(draft.filter((id) => vis.get(id)?.coord_drafts !== true));
  } catch (e) {
    console.error('org drafts visibility:', (e as Error)?.message || e);
    return new Set(draft);
  }
}

// فصول الوثيقة التي لم تُسلَّم (draftHidden) تصل بلا قيم ومعلَّمة draft_hidden، ما لم يفتحها مفتاح الجمهور لدفعة المشارك:
// adv_drafts للخبير، وcoord_drafts للجهة
export async function withoutDrafts(doc: any, d: any, participantId: string, key: 'adv_drafts' | 'coord_drafts' = 'adv_drafts') {
  const hidden = new Set((d?.sections || []).filter((s: any) => draftHidden(s.sub, d.capstone)).map((s: any) => s.model.key));
  if (!hidden.size || !doc?.sections) return doc;
  const { visibilityOfParticipant } = await import('./visibility.ts');
  const vis = await visibilityOfParticipant(participantId).catch(() => null);
  if (vis?.[key] === true) return doc;
  // بطاقة مسودة (CHARTER_KEY): قيمها لا تصل أيضًا من بيانات الوثيقة (meta) ولا من الحقول المربوطة بها في الفصول المُرسلة (bindAnswers)؛
  // الحقل المربوط يعود إلى ما كتبه المشارك نفسه فيه، وإلا فارغًا
  const charterHidden = hidden.has(CHARTER_KEY);
  const bound = new Map<string, Map<string, any>>();
  if (charterHidden) for (const s of d.sections || []) {
    const own = s.sub?.answers || {};
    const m = new Map<string, any>();
    for (const f of s.fields || []) if (f?.bind) m.set(f.key, String(own[f.key] ?? '').trim() ? own[f.key] : null);
    if (m.size) bound.set(s.model.key, m);
  }
  const unbind = (s: any) => {
    const m = bound.get(s.key);
    return m ? { ...s, fields: (s.fields || []).map((f: any) => (m.has(f.key) ? { ...f, value: m.get(f.key) } : f)) } : s;
  };
  return {
    ...doc,
    ...(charterHidden && doc.meta ? { meta: { ...doc.meta, initiative: null, host: null, context: null, sponsor: null, start: null, end: null } } : {}),
    // الفصل المحجوب لا يُعلن ما ينقصه (gap): لا اكتمال ولا أسماء حقول، فلا يُحكم عليه بفجوة
    sections: doc.sections.map((s: any) => (hidden.has(s.key) ? { ...s, draft_hidden: true, fields: (s.fields || []).map((f: any) => ({ ...f, value: null })), ...('gap' in s ? { gap: { complete: null, missing: [], missing_keys: [] } } : {}) } : charterHidden ? unbind(s) : s)),
    ...(hidden.has('cost-plan') ? { cost: null } : {}),
    // الفحوص تُحسب من كل الإجابات ومسوداتها، وتفصيلها يقتبس منها (رموز حزم، أسماء أنشطة، تواريخ البطاقة):
    // يسقط التفصيل ما دام فصل محجوبًا، ويسقط الفحص كله إن قرأ فصلًا محجوبًا، وإلا دلّ نجاحه أو إخفاقه على ما في المسودة.
    // فحص لا تُعرف فصوله يسقط احتياطًا
    ...(Array.isArray(doc.checks) ? { checks: doc.checks.filter((x: any) => {
      const from = (CHECK_CHAPTERS as Record<string, string[]>)[x.key];
      return !!from && !from.some((k) => hidden.has(k));
    }).map((x: any) => ({ ...x, detail: null })) } : {}),
  };
}

// سطر «البطاقة لم تُراجَع بعد» لبوابة الخبير (file.ts capstoneDoc): القاعدة نفسها التي في adminGet (cardPendingNote)، من حالة
// الوثيقة وحالة تسليم البطاقة وحدهما. قراءة واحدة حين الوثيقة عند المراجعة، ولا شيء في غيرها
export async function cardNoteFor(participantId: string, docStatus: string | null | undefined) {
  if (docStatus !== 'submitted') return null;
  const { data, error } = await db.from('model_submissions').select('status, learning_models!inner(key)')
    .eq('participant_id', participantId).eq('status', 'submitted').eq('learning_models.key', CHARTER_KEY).limit(1);
  if (error) throw new Error(`card note: ${error.message || error}`);
  return cardPendingNote(docStatus, ((data || []) as any[]).some((r) => r.learning_models?.key === CHARTER_KEY) ? 'submitted' : null);
}

// حالة البطاقة لبوابة الخبير (تصور البطاقة والوثيقة، المرحلة 4؛ file.ts): الحالة من cardStateKey، ولما اعتُمد متى ومن بصفته من
// خطوة البطاقة في capstonePath نفسها (submission.review على تسليمها). لا بريد ولا اسم في الرد، الصفة وحدها. بلا بطاقة: null
export async function cardStatusFor(participantId: string) {
  const { data, error } = await db.from('model_submissions').select('id, status, reviewed_at, submitted_at, learning_models!inner(key)')
    .eq('participant_id', participantId).eq('learning_models.key', CHARTER_KEY).limit(1);
  if (error) throw new Error(`card status: ${error.message || error}`);
  const card = ((data || []) as any[]).find((r) => r.learning_models?.key === CHARTER_KEY);
  if (!card) return null;
  const state = cardStateKey(card.status ?? null);
  if (state !== 'approved') return { state, at: null as string | null, by_role: null as string | null };
  // تعذّر قراءة السجل: التاريخ من التسليم وحده بلا صفة، كما يبني pathFor المسار من الطوابع
  const { data: ev } = await db.from('audit_log').select('action, created_at, actor_type, actor, after, entity_id').eq('entity_id', String(card.id)).eq('action', 'submission.review').order('created_at').limit(50)
    .then((r: any) => r, () => ({ data: null }));
  const step = capstonePath({ card, events: (ev || []) as any[] }).find((x: any) => x.key === 'card');
  return { state, at: step?.at || null, by_role: step?.by_role || null };
}

// لمن يفتح رابط المشاركة (share.ts): الوثيقة كما يقرؤها الراعي، وshare.js publicDoc يحذف منها ما ليس للقارئ
export async function shareDocFor(p: any) {
  return withTracking(await recordFor(p, 'sponsor'), p.id);
}

// وثيقة الحساب التجريبي كما هي الآن، لخطة متابعته المفتوحة للعرض (tracking.ts: demoLoad). للحساب التجريبي وحده، ولا تكتب
export async function demoDoc(p: any) {
  if (!simulated(p)) throw new Fail('هذا متاح للحساب التجريبي فقط', 403, 'demo_only');
  return docFor(p, 'participant');
}

export async function doc(p: any) {
  // تذكرة مولّد PDF على الخادم (workers/pdf-render) إن ضُبط؛ وإلا يبني المتصفح الملف كما كان (pdf.js)
  // مسار المشارك بلا ملحق المراجع صراحة (withoutReviewLevels، المرحلة 21)، والتذكرة مربوطة ببصمة هذه الوثيقة نفسها
  const document = withoutReviewLevels(await withTracking(await recordFor(p, 'participant'), p.id));
  return { success: true, doc: document, pdf: await pdfTicket(p.id, docFingerprint(document), (document as any)?.meta?.status === 'approved').catch(() => null) };
}

// ── قرار رمز التحقق (المرحلة 33): capstones.doc_options { owner: { qr }, admin: { qr, by, at, reason } } ──
// قبل الترحيل 20261130030000 يُقرأ فارغًا فيُطبع الرمز كما كان، والكتابة ترد «غير متاح الآن»
async function docOptionsOf(participantId: string): Promise<Record<string, unknown>> {
  const { data, error } = await db.from('capstones').select('doc_options').eq('participant_id', participantId).maybeSingle();
  if (error) { if (!missingColumn(error)) console.error('capstone doc_options:', error.message); return {}; }
  return ((data as any)?.doc_options as Record<string, unknown>) || {};
}
const OPTIONS_NOT_READY_AR = 'هذا الخيار غير متاح الآن، حاول لاحقًا';
// صف الوثيقة لكتابة القرار: المعتمدة ذات البصمة المجمدة وحدها لها رمز يُقرر فيه (مفتاح القائد معطل في غيرها)
async function optionsRow(participantId: string) {
  const { data, error } = await db.from('capstones').select('status, snapshot, doc_options').eq('participant_id', participantId).maybeSingle();
  if (error && missingColumn(error)) throw new Fail(OPTIONS_NOT_READY_AR, 503, 'not_migrated');
  if (error) throw error;
  const row = data as any;
  if (row?.status !== 'approved' || !issuedFingerprint(row?.snapshot)) throw new Fail('رمز التحقق يخص الوثيقة المعتمدة ذات البصمة المجمدة', 409, 'not_issued');
  return row;
}
// كتابة مشروطة بالقيمة المقروءة (تفاؤلية): إن كتب الطرف الآخر بينهما لا يُطمس قراره، ويُطلب إعادة المحاولة
async function writeOptions(participantId: string, before: Record<string, unknown>, next: Record<string, unknown>) {
  const res = await db.from('capstones').update({ doc_options: next }).eq('participant_id', participantId).eq('doc_options', JSON.stringify(before || {})).select('participant_id');
  if (res.error && missingColumn(res.error)) throw new Fail(OPTIONS_NOT_READY_AR, 503, 'not_migrated');
  must(res);
  if (!(res as any).data?.length) throw new Fail('تغيّر هذا الخيار للتو، حدّث الصفحة وأعد المحاولة', 409, 'conflict');
}
/** ما تعرضه شاشة القائد: تفضيله، والقيمة الفعلية ومصدرها، وهل يملك التغيير. بلا من قرر من الأدمن ولا سببه */
export const qrStateFor = (row: any) => {
  const o = row?.doc_options || {};
  const eff = effectiveQr(o);
  const issued = row?.status === 'approved' && !!issuedFingerprint(row?.snapshot);
  return { qr: eff.qr, source: eff.source, forced: eff.forced, owner: typeof o?.owner?.qr === 'boolean' ? o.owner.qr : null, available: issued,
    reason: qrExportReason({ approved: row?.status === 'approved', issued, qr: eff.qr }) };
};

// capstone.options: صاحب الوثيقة وحده (p جلسته هو)، ويكتب owner.qr وحده
export async function ownerOptions(p: any, b: Body) {
  if (typeof b.qr !== 'boolean') throw new Fail('قيمة الرمز غير صالحة');
  const row = await optionsRow(p.id);
  const before = row.doc_options || {};
  const next = withOwnerQr(before, b.qr);
  await writeOptions(p.id, before, next);
  await audit('participant', p.email, 'capstone.options', 'capstones', p.id, { qr: before?.owner?.qr ?? null, effective: effectiveQr(before).qr }, { qr: b.qr, effective: effectiveQr(next).qr });
  return { success: true, qr_state: qrStateFor({ ...row, doc_options: next }) };
}

// admin.capstone-options: قرار الأدمن (يتبع صاحبها أو إظهار أو منع) مع من قرر ومتى وسبب اختياري، بصلاحية الكتابة (A.writer)
export async function adminOptions(a: Admin, b: Body) {
  const p = await participantRow(b.participant_id);
  const choice = String(b.qr || '');
  const row = await optionsRow(p.id);
  const before = row.doc_options || {};
  let next: Record<string, unknown>;
  try { next = withAdminQr(before, choice, { by: a.email, reason: b.reason as string }); } catch (e: any) { throw new Fail(e.message); }
  await writeOptions(p.id, before, next);
  // الإظهار المفروض على قائد منعه يظهر في السجل بتفضيله قبل القرار وبعده
  await audit('admin', a.email, 'admin.capstone-options', 'capstones', p.id,
    { choice: adminChoice(before), owner: (before as any)?.owner?.qr ?? null, effective: effectiveQr(before).qr },
    { choice, owner: (next as any)?.owner?.qr ?? null, effective: effectiveQr(next).qr, reason: (next as any)?.admin?.reason ?? null });
  // qr_state بصيغة adminGet نفسها (إضافة لا تغيّر ما قبلها): تدمجه الواجهة في الصفحة بلا إعادة جلبها (المرحلة د)
  return { success: true, doc_options: next, choice: adminChoice(next), effective: effectiveQr(next),
    qr_state: { ...qrStateFor({ ...row, doc_options: next }), choice: adminChoice(next), admin: (next as any)?.admin || null } };
}

// نسخة معتمدة سابقة من وثيقة أُرشفت ببدء برنامج جديد: الجواب نفسه من صفوف نسخها في الأرشيف
async function earlierArchived(fp: string) {
  try {
    const issued = ((await archivedVersions(fp)) || []).filter((v: any) => ['approve', 'update'].includes(v?.kind) && v.outcome == null).sort((x: any, y: any) => x.version - y.version);
    const i = issued.findIndex((v: any) => v.fingerprint === fp);
    return i >= 0 && i < issued.length - 1 ? earlierVerify({ version: i + 1, created_at: issued[i].created_at }, { version: issued.length }) : null;
  } catch { return null; }
}

async function earlierOf(fp: string) {
  try {
    const { data } = await db.from('capstone_versions').select('participant_id, version, created_at, participants(is_demo)').eq('fingerprint', fp).in('kind', ['approve', 'update']).is('outcome', null).limit(5);
    const row = ((data || []) as any[]).find((r) => r?.participants && !r.participants.is_demo);
    if (!row) return null;
    const { data: cur } = await db.from('capstone_versions').select('version').eq('participant_id', row.participant_id).in('kind', ['approve', 'update']).is('outcome', null).order('version', { ascending: false }).limit(1);
    const current = ((cur || []) as any[])[0];
    if (!current || current.version === row.version) return null;
    // ترقيم المعتمدات وحدها (الأولى، الثانية): لا أرقام الجدول الداخلية التي تعد الإرسالات
    const { count } = await db.from('capstone_versions').select('id', { count: 'exact', head: true }).eq('participant_id', row.participant_id).in('kind', ['approve', 'update']).is('outcome', null);
    const { count: before } = await db.from('capstone_versions').select('id', { count: 'exact', head: true }).eq('participant_id', row.participant_id).in('kind', ['approve', 'update']).is('outcome', null).lte('version', row.version);
    return earlierVerify({ version: before || 1, created_at: row.created_at }, { version: count || 1 });
  } catch { return null; }
}

// ── التحقق العام من وثيقة معتمدة ببصمتها (رمز QR في صفحة الاعتماد): ما تعرضه الوثيقة على غلافها وحده، بلا محتوى ولا بريد ──
const DOC_CHECK_LIMIT = 40; // طلبًا لكل عنوان في 10 دقائق، كالتحقق من الشهادة
export async function verifyDoc(b: Body, ctx: { ip: string | null; ua: string | null }) {
  // المفتاح نفسه الذي يُطبع به الرمز (doc-quality.js verifyKey وissuedFingerprint، المرحلة 32)
  const key = verifyKey(b.fingerprint);
  const fp = key || '';
  const valid = !!key;
  if (ctx.ip) {
    const since = new Date(Date.now() - 10 * 60e3).toISOString();
    const { count, error } = await db.from('document_checks').select('id', { count: 'exact', head: true }).eq('ip', ctx.ip).gte('created_at', since);
    if (!error && (count ?? 0) >= DOC_CHECK_LIMIT) throw new Fail('طلبات كثيرة، حاول بعد دقائق', 429, 'rate');
  }
  // قرار الرمز يُقرأ حيًا مع الصف (المرحلة 33)، وقبل ترحيله يُعاد الطلب بدونه فيُعامل مفعّلًا
  const lookup = (cols: string) => db.from('capstones').select(cols).eq('status', 'approved').eq('snapshot->issued->>fingerprint', fp).limit(1);
  let { data: rows, error: lookErr } = valid ? await lookup('status, approved_at, snapshot, doc_options, participants(is_demo)') : { data: [] as any[], error: null };
  if (valid && lookErr && missingColumn(lookErr)) ({ data: rows } = await lookup('status, approved_at, snapshot, participants(is_demo)'));
  let row = ((rows || []) as any[]).find((r) => r?.participants && !r.participants.is_demo) || null;
  // وثيقة برنامج سابق أُرشفت ببدء برنامج جديد: بصمتها المطبوعة تبقى قابلة للتحقق
  if (!row && valid) {
    const old = (await approvedArchives((q) => q.eq('archived->capstone->snapshot->issued->>fingerprint', fp), 'participants(is_demo)')).find((r) => r.participants && !r.participants.is_demo);
    if (old) row = { ...old.capstone, participants: old.participants };
  }
  // السجل اختياري: قبل ترحيله يعمل التحقق ولا يُسجَّل
  await db.from('document_checks').insert({ fingerprint: valid ? fp : null, found: !!row, ip: ctx.ip, user_agent: ctx.ua }).then(() => null, () => null);
  if (!row) {
    // بصمة نسخة سابقة اعتُمد بعدها تحديث (المرحلة 4): مسجلة، والحالية أحدث منها. لا محتوى ولا اسم
    const earlier = valid ? await earlierOf(fp) || await earlierArchived(fp) : null;
    return earlier ? { success: true, found: true, registered: true, ...earlier, document: { fingerprint: fp, issuer: 'Milestone Impact' } } : { success: true, found: false };
  }
  // المنع: رد محايد يثبت أن البصمة مسجلة ولا يكشف شيئًا، بلا اسم المبادرة ولا الجهة ولا البرنامج. ولا يقول authentic: المحتوى
  // لا يُعرض فلا يُطابَق، وملف بالبصمة نفسها ومحتوى آخر يُرد عليه بالجواب نفسه (تقرير الأمن الأول)
  if (!effectiveQr(row.doc_options).qr) {
    return { success: true, found: true, registered: true, withheld: true, message: DOC_VERIFY_AR.withheld, document: { fingerprint: fp, issuer: 'Milestone Impact' } };
  }
  // الظاهر كذلك مسجلة لا أصلية: الخادم لا يطابق المحتوى، والبصمة نص مطبوع يُنسخ
  const s = row.snapshot || {}, m = { ...(s.meta || {}), ...(s.issued?.meta || {}) };
  return {
    success: true, found: true, registered: true,
    document: {
      fingerprint: fp, ref: `${m.ref || 'MI-CP'}-V${m.version || 1}`, initiative: m.initiative || null,
      form: m.doc_form?.name || null, org: m.org?.name || null, program: m.cohort_brand?.program || null,
      approved_at: row.approved_at, issuer: 'Milestone Impact',
    },
  };
}

// «قيم رُفضت للمراجعة»: قواعد الرفض على إجابات فصول المبادرة الحالية، محسوبة للقراءة لحظة الطلب (doc-quality.js rejectionStats).
// بلا اسم ولا بريد ولا نص كامل: القاعدة ومفتاح الفصل والحقل والعدد وعينة مقنّعة. الحسابات المعدودة وحدها (لا العرض ولا الاختبار)
const QUALITY_CAP = 3000;
export async function adminQualityReport() {
  // حقول الفصول مرة واحدة، والإجابات الأحدث أولًا حتى الحد
  const models = must(await db.from('learning_models').select('id, key, fields').not('capstone_sort', 'is', null)) as any[] ?? [];
  const byId = new Map(models.map((m) => [m.id, m]));
  const ids = models.map((m) => m.id);
  const { data, count, error } = ids.length
    ? await counted(db.from('model_submissions').select('model_id, answers, participants!inner(is_demo, is_test)', { count: 'exact' }).in('model_id', ids), 'participants')
      .order('updated_at', { ascending: false }).limit(QUALITY_CAP)
    : { data: [], count: 0, error: null };
  if (error) throw error;
  const rows = (data || []) as any[];
  const stats = rejectionStats(rows.map((r) => ({ chapter_key: byId.get(r.model_id)?.key, fields: byId.get(r.model_id)?.fields || [], answers: r.answers || {} })));
  const total = count ?? rows.length;
  return { success: true, ...stats, total, truncated: total > rows.length, cap: QUALITY_CAP, generated_at: new Date().toISOString() };
}

// ── المستشار ──
export const CAPSTONE_LIST_CAP = 300;

// القائمة صارت على الخادم (initiative-list.ts، تصور صفحة المبادرات المرحلة 1أ): هذا الغلاف يبقي admin.capstones القديم ومستدعيه.
// بلا page في الجسم يعود الوضع القديم: ما بدأ وحده بسقف CAPSTONE_LIST_CAP، والعدد الحقيقي (total) وtruncated معه، فلا تُقص وثائق بصمت
export async function adminList(b: Body) {
  const { listInitiatives } = await import('./initiative-list.ts');
  return await listInitiatives({ kind: 'admin' }, b);
}

// من تُحسب جاهزيته حية (قيد البناء: صف بحالة LIVE_READINESS، أو بطاقة بدأها بلا صف) ثم حسابها: المصدر الواحد لقائمة الإدارة
// (adminList) وأعمدة المبادرة في قوائم المشاركين وتنزيلاتهم (initiativeStatusFor)
export async function liveFor(capRows: any[], startedIds: string[], people: any[] | null = null) {
  return (await docFactsFor(capRows, startedIds, people)).live;
}
/** الجاهزية الحية (liveFor) والاكتمال (docCompleteness) معًا ببناء واحد لكل مشارك: live لمن قيد البناء كما في liveFor،
 *  وcomplete لمعرّفات completeIds وحدها (قرار المالك 2026-12-09). من تعذّر بناؤه: null فيهما */
export async function docFactsFor(capRows: any[], startedIds: string[], people: any[] | null = null, completeIds: string[] = []) {
  const building = [...new Set([...capRows.filter((r) => LIVE_READINESS.includes(r.status)).map((r) => r.participant_id), ...startedIds])]
    .filter((id) => !capRows.some((r) => r.participant_id === id && !LIVE_READINESS.includes(r.status)));
  return await liveFacts(building, people, completeIds);
}

export type Completeness = { done: number; total: number; pct: number; closing_left: number };
// completion: نسبة الاكتمال (docCompleteness) لا الجاهزية، وdoc_done: «أتمّ» = معتمدة مكتملة (fullyComplete)، قرار المالك 2026-12-09.
// readiness: جاهزية التقديم بقاعدة capstoneState، وdoc_submitted: «قُدّمت» (capstoneSubmitted). card_state لكل من له بطاقة
export type InitiativeCols = { initiative: string | null; doc_stage: string; doc_done: boolean; completion: number | null; stage: string;
  readiness?: number | null; doc_submitted?: boolean; completeness?: Completeness | null; fully_complete?: boolean; card_state?: string | null };

// إعداد البرنامج لما قد يكون «بانتظار الراعي» وحده (مقيَّمة ودعوة الراعي قائمة أو منتهية): المرحلة تحتاج sponsor_endorsement
// لكل منهم، وما سواهم لا يحتاجه. تعذّر القراءة: الدعوة قائمة فالتأييد مفعّل يوم أُرسلت
// cohorts: دفعة كل مشارك إن عرفها المستدعي (resolveAdvisors في قائمة المبادرات)، فلا تُقرأ المشاركون ولا إلحاقاتهم ثانية
// also: حالات أخرى يُقرأ إعدادها في القراءة نفسها (قائمة المبادرات: المقدَّمة والمعادة لمهل الانتظار، المرحلة 4)
export async function sponsorCfgFor(caps: any[], cohorts: Map<string, any> | null = null, also: string[] = []): Promise<Map<string, any>> {
  const out = new Map<string, any>();
  const sponsorIds = caps.filter((c) => c?.status === 'accepted' && ['pending', 'expired'].includes(String(sponsorState(c)))).map((c) => c.participant_id);
  const ids = [...sponsorIds, ...caps.filter((c) => also.includes(String(c?.status))).map((c) => c.participant_id)];
  if (!ids.length) return out;
  const known = cohorts && ids.every((id) => cohorts.has(id));
  const people: any[] = known ? ids.map((id) => ({ id })) : [];
  // counting-exempt: ids من صفوف الوثائق المقروءة نفسها، والقراءة لإعداد البرنامج لا للعد
  if (!known) for (let i = 0; i < ids.length; i += 200) people.push(...((must(await db.from('participants').select('*').in('id', ids.slice(i, i + 200))) ?? []) as any[]));
  // بقراءات معدودة للجميع (capstoneSettingsMany، المرحلة 3: لا قراءة لكل صف)، وبالقاعدة نفسها التي يقرأ بها الفرد
  const many = await capstoneSettingsMany(people, known ? cohorts : null).catch((e) => { console.error('sponsor cfg:', (e as Error)?.message || e); return new Map<string, any>(); });
  for (const [id, cfg] of many) out.set(id, cfg);
  for (const id of sponsorIds) if (!out.has(id)) out.set(id, { sponsor_endorsement: true });
  return out;
}
export const INITIATIVE_NOT_STARTED_AR = INITIATIVE_STAGE_LABEL.not_started;

/** أعمدة المبادرة لكل مشارك (قرار المالك 2026-12-02، ثم 2026-12-09): اسم المبادرة من بطاقتها، وحالة الوثيقة من capstoneStage،
 *  و«أتمّ» المعتمدة المكتملة بكل بنودها (fullyComplete)، ونسبة الإكمال من docCompleteness لا من الجاهزية. «قُدّمت» (capstoneSubmitted)
 *  وجاهزية التقديم (capstoneState مع liveFor) حقلان منفصلان. بلا بطاقة ولا وثيقة: لم يبدأ و0 */
// opts.admin: حالة الوثيقة من stageFor (الإبقاء «مقيَّمة» ومهلة إعادة التقديم) كملف المشارك عند الإدارة، لما قُيّم بدرجة وحده.
// opts.live=false: الجاهزية المحفوظة بلا بناء حي (لوحة الجهة بلا سقف)، والاكتمال للمعتمدة وحدها (لـ«أتمّ»)، وما سواها null.
// opts.completeness=false: بلا بناء للاكتمال أصلًا (من يحتاج مفتاح المرحلة وحده)
const notStartedCols = (): InitiativeCols => ({ initiative: null, doc_stage: INITIATIVE_NOT_STARTED_AR, doc_done: false, completion: 0, stage: 'not_started', readiness: null, doc_submitted: false, completeness: null, fully_complete: false, card_state: null });
export async function initiativeStatusFor(participantIds: string[], opts: { admin?: boolean; live?: boolean; completeness?: boolean } = {}): Promise<Record<string, InitiativeCols>> {
  const ids = [...new Set(participantIds.filter(Boolean))];
  const out: Record<string, InitiativeCols> = {};
  if (!ids.length) return out;
  const caps: any[] = [], charters: any[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const part = ids.slice(i, i + 200);
    const [c, ch] = await Promise.all([
      db.from('capstones').select('participant_id, status, readiness, sponsor_status, sponsor_expires_at, doc_options, score, scores, reviewed_at').in('participant_id', part),
      db.from('model_submissions').select('participant_id, status, answers, learning_models!inner(key)').eq('learning_models.key', CHARTER_KEY).in('participant_id', part),
    ]);
    caps.push(...((must(c) ?? []) as any[])); charters.push(...((must(ch) ?? []) as any[]));
  }
  const cap = new Map(caps.map((c) => [c.participant_id, c]));
  const title = new Map(charters.map((c) => [c.participant_id, String(c.answers?.title || '').trim() || null]));
  const cardStatus = new Map(charters.map((c) => [c.participant_id, c.status ?? null]));
  const started = charters.map((c) => c.participant_id).filter((id) => !cap.has(id));
  // الاكتمال: لكل من له وثيقة أو بطاقة، وبلا بناء حي للمعتمدة وحدها (تحتاجها «أتمّ» وإحصاء الجهة)
  const want = opts.completeness === false ? [] : opts.live === false ? caps.filter((c) => c.status === 'approved').map((c) => c.participant_id) : [...caps.map((c) => c.participant_id), ...started];
  const facts = opts.live === false ? await docFactsFor([], [], null, want) : await docFactsFor(caps, started, null, want);
  const live = opts.live === false ? {} : facts.live;
  const adminStage = opts.admin ? await adminStagesOf(caps.filter((c) => ['accepted', 'approved'].includes(String(c.status)) && c.score != null)) : {};
  // مفتاح المرحلة (initiativeStageKey) مع حالة الوثيقة نفسها، فلا تختلف القائمة عن التنزيل
  const sponsorCfg = await sponsorCfgFor(caps);
  for (const id of ids) {
    const c = cap.get(id);
    if (!c && !title.has(id)) {
      out[id] = notStartedCols();
      continue;
    }
    const s = capstoneState(c || null, live[id] ?? null);
    const stage = initiativeStageKey(c ? c : { status: null, has_card: true }, sponsorCfg.get(id) || null);
    const comp = (facts.complete[id] ?? null) as Completeness | null;
    const full = fullyComplete(c?.status, comp);
    // من له بطاقة ولم تبدأ وثيقته: «حالة الوثيقة» تقول حالة بطاقته («البطاقة: معتمدة») لا «مسودة» (تصور البطاقة والوثيقة، المرحلة 1)
    // card_state لكل من له بطاقة (المرحلة 3، عمود «بطاقة المبادرة» في التنزيلات)، وإحصاء «البطاقة» يعدّها في مرحلتها وحدها
    const cardState = cardStatus.has(id) ? cardStateKey(cardStatus.get(id) ?? null) : null;
    out[id] = { initiative: title.get(id) ?? null, doc_stage: stage === 'card' ? initiativeStageLabel('card', cardState) : adminStage[id] ?? capstoneStage({ status: s.status }, stageCtxOf(c)).label, doc_done: full, completion: comp ? comp.pct : null,
      stage, readiness: s.readiness, doc_submitted: capstoneSubmitted(c?.status), completeness: comp, fully_complete: full,
      card_state: cardState };
  }
  return out;
}

// حالة الوثيقة كما تراها الإدارة (stageFor) لما قُيّم بدرجة: الحقوق والإبقاء تحتاج إعداد البرنامج وصيغته والتجميد لكل مشارك
// known: صفوف المشاركين (select *) ودفعاتهم إن قرأها المستدعي (قائمة المبادرات)، فلا تُقرأ ثانية
export async function adminStagesOf(rows: any[], known: { people?: any[] | null; cohorts?: Map<string, any> | null } = {}): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const ids = rows.map((r) => r.participant_id);
  const want = new Set(ids);
  const people: any[] = known.people ? known.people.filter((p) => want.has(p.id)) : [];
  // counting-exempt: ids من صفوف الوثائق المقروءة نفسها، والقراءة لحساب الحالة لا للعد
  if (!known.people) for (let i = 0; i < ids.length; i += 200) people.push(...((must(await db.from('participants').select('*').in('id', ids.slice(i, i + 200))) ?? []) as any[]));
  if (!people.length) return out;
  const byId = new Map(rows.map((r) => [r.participant_id, r]));
  // بقراءات معدودة للصفحة كلها (المرحلة 3): الدفعات والإعداد والتجميد مرة، بالقواعد نفسها (cohortsMany وcapstoneSettingsMany
  // وfinal_evaluations كما في finalFrozenOf: تعذّرها = مجمد)
  try {
    const cohorts = known.cohorts && people.every((p) => known.cohorts!.has(p.id)) ? known.cohorts : await cohortsMany(people);
    const [cfgs, fz] = await Promise.all([
      capstoneSettingsMany(people, cohorts),
      db.from('final_evaluations').select('participant_id, program_id, status, decided_at').in('participant_id', people.map((p) => p.id)).in('status', ['pending', 'approved']),
    ]);
    if (fz.error) console.error('final frozen:', fz.error);
    const frozen = new Set((await currentFinals((fz.data || []) as any[])).map((x) => x.participant_id));
    for (const p of people) {
      try { out[p.id] = stageFor(byId.get(p.id), cfgs.get(p.id), passFormulaOf(cohorts.get(p.id)), fz.error ? true : frozen.has(p.id)).label; } catch (e) { console.error('initiative admin stage:', e); }
    }
  } catch (e) { console.error('initiative admin stage:', e); }
  return out;
}

// الجاهزية الحية لمشارك واحد: الحساب الواحد الذي تقرؤه القائمة (liveReadiness) وتكتبه نقطة التحديث (refreshReadiness)،
// فلا يختلف المحفوظ عن الحي إلا بزمن. تعذّر البناء (مسار لم يُعتمد مثلًا): null. _readinessBuilder للاختبارات وحدها
let readinessBuild: (p: any) => Promise<number | null> = (p) => build(p).then((d) => d.readiness);
// الاكتمال (docCompleteness) من البناء نفسه: فصول sectionView وحالة الوثيقة. _completenessBuilder للاختبارات وحدها
const completenessOfBuilt = (d: any): Completeness => docCompleteness(d.sections.map(sectionView), { status: d.capstone?.status || null });
let completenessBuild: ((p: any) => Promise<Completeness | null>) | null = null;
let readinessHooked = false;
// اختبار يستبدل بناء الجاهزية لا يريد بناءً حقيقيًا للاكتمال: يصير null حتى يُضبط بـ_completenessBuilder
export function _readinessBuilder(fn: ((p: any) => Promise<number | null>) | null) {
  readinessBuild = fn || ((p) => build(p).then((d) => d.readiness));
  readinessHooked = !!fn;
  completenessBuild = fn ? async () => null : null;
}
export function _completenessBuilder(fn: ((p: any) => Promise<Completeness | null>) | null) { completenessBuild = fn; }
async function readinessOf(p: any): Promise<number | null> {
  const r = await readinessBuild(p).catch(() => null);
  return r == null ? null : Math.round(Number(r));
}
async function completenessOf(p: any): Promise<Completeness | null> {
  if (completenessBuild) return await completenessBuild(p).catch(() => null);
  return await build(p).then(completenessOfBuilt).catch(() => null);
}
// الاثنان معًا ببناء واحد حين لا يُستبدل أي منهما (الإنتاج)
async function factsOf(p: any, wantR: boolean, wantC: boolean): Promise<{ readiness: number | null; completeness: Completeness | null }> {
  if (wantR && wantC && !completenessBuild && !readinessHooked) {
    const d = await build(p).catch(() => null);
    // تعذّر حساب الاكتمال من وثيقة بُنيت: null لهذا الصف وحده، لا رفض يُسقط الدفعة كلها (التنزيل والقائمة)
    let c: Completeness | null = null;
    try { c = d ? completenessOfBuilt(d) : null; } catch (e) { console.error('completeness:', (e as Error)?.message || e); c = null; }
    return { readiness: d?.readiness == null ? null : Math.round(Number(d.readiness)), completeness: c };
  }
  const [r, c] = await Promise.all([wantR ? readinessOf(p) : Promise.resolve(null), wantC ? completenessOf(p) : Promise.resolve(null)]);
  return { readiness: r, completeness: c };
}

// الجاهزية الحية لعدة مشاركين، والاكتمال لمعرّفات completeIds: build لكل منهم مرة (قراءة لا تكتب)، بتوازٍ محدود.
// من لم يُعتمد مساره أو تعذّر بناؤه: null. known: صفوف المشاركين (select *) إن قرأها المستدعي، فلا تُقرأ ثانية
async function liveFacts(ids: string[], known: any[] | null = null, completeIds: string[] = []) {
  const live: Record<string, number | null> = {};
  const complete: Record<string, Completeness | null> = {};
  const needR = new Set(ids), needC = new Set(completeIds);
  const all = [...new Set([...ids, ...completeIds])];
  if (!all.length) return { live, complete };
  const want = new Set(all);
  const people: any[] = known ? known.filter((p) => want.has(p.id)) : [];
  const have = new Set(people.map((p) => p.id));
  const missing = all.filter((id) => !have.has(id));
  // counting-exempt: ids من صفوف الوثائق المقروءة نفسها، والقراءة لحساب الحالة لا للعد
  for (let i = 0; i < missing.length; i += 200) people.push(...((must(await db.from('participants').select('*').in('id', missing.slice(i, i + 200))) ?? []) as any[]));
  // طابور بسقف FACTS_CONCURRENCY بناءً متزامنًا (لا دفعات تنتظر أبطأها)، وتعذّر بناء صف: null له وحده
  await eachLimit(people, FACTS_CONCURRENCY, async (p) => {
    const f = await factsOf(p, needR.has(p.id), needC.has(p.id)).catch((e) => { console.error('doc facts:', (e as Error)?.message || e); return { readiness: null, completeness: null }; });
    if (needR.has(p.id)) live[p.id] = f.readiness;
    if (needC.has(p.id)) complete[p.id] = f.completeness;
  });
  return { live, complete };
}
// سقف البناء المتزامن للوثائق في الطلب الواحد (القائمة والتنزيلات ولوحة الجهة)
export const FACTS_CONCURRENCY = 6;
/** fn لكل عنصر بما لا يزيد على limit متزامنًا، بطابور يأخذ التالي حين يفرغ مكان. يرفض برفض fn كـPromise.all */
export async function eachLimit<T>(items: T[], limit: number, fn: (x: T, i: number) => Promise<unknown>): Promise<void> {
  let next = 0;
  const worker = async () => { while (next < items.length) { const i = next++; await fn(items[i], i); } };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, limit), items.length) }, worker));
}

// ── الجاهزية المحفوظة (تصور صفحة المبادرات، المرحلة 1ب) ──
// نقطة التحديث الواحدة: refreshReadiness(p) تبني الوثيقة (build) وتكتب capstones.readiness للصف القائم وحده وبحالة
// LIVE_READINESS وحدها (شرط الحالة في التحديث نفسه، فلا يُكتب فوق ما سُلّم في اللحظة نفسها). لا يُنشأ صف أبدًا: من بدأ
// بطاقته بلا صف جاهزيته «لم تُقس» في الفلتر. قراءة القائمة لا تكتب؛ الفرق بين الحي والمحفوظ يُرسل إلى هذه النقطة نفسها.
// تعيد القيمة المكتوبة، أو null إن لم يُكتب شيء (لا صف، أو حالة مقفلة، أو تعذّر البناء)
export async function refreshReadiness(p: any): Promise<number | null> {
  try { return await writeReadiness(p); } catch (e) { console.error('refresh readiness:', (e as Error)?.message || e); return null; }
}
// الكتابة نفسها، لكن التعذّر (بناء أو قاعدة) يُرمى ليميّزه العدّ عن «لا صف أو حالة مقفلة» (null)
async function writeReadiness(p: any): Promise<number | null> {
  if (!p?.id) return null;
  const value = await readinessOf(p);
  if (value == null) return null;
  const { data, error } = await db.from('capstones').update({ readiness: value }).eq('participant_id', p.id).in('status', [...LIVE_READINESS]).select('participant_id');
  if (error) throw new Error(error.message || String(error));
  return (data as any[] || []).length ? value : null;
}

// بلا انتظار: يعمل بعد الرد (EdgeRuntime.waitUntil)، وتعذّره سطر في السجل لا خطأ على المستخدم. readinessSettled للاختبارات
const readinessLater = new Set<Promise<unknown>>();
function inBackground(p: Promise<unknown>) {
  const t = p.catch((e) => { console.error('refresh readiness:', (e as Error)?.message || e); return null; });
  readinessLater.add(t);
  t.finally(() => readinessLater.delete(t));
  try { (globalThis as any).EdgeRuntime?.waitUntil?.(t); } catch { /* بيئة بلا waitUntil */ }
  return t;
}
export async function readinessSettled() { await new Promise((r) => setTimeout(r, 0)); while (readinessLater.size) await Promise.all([...readinessLater]); }
export function refreshReadinessLater(p: any) { return inBackground(refreshReadiness(p)); }

// بالمعرّفات وبتوازٍ محدود (6): للفرق المكتشف في القائمة، وللتعبئة الأولى، ولحفظ إعداد البرنامج
export async function refreshReadinessFor(ids: string[], failed: string[] = []) {
  const uniq = [...new Set(ids.filter(Boolean))];
  let written = 0;
  for (let i = 0; i < uniq.length; i += 200) {
    // counting-exempt: معرّفات صفوف الوثائق نفسها، والقراءة لبناء الوثيقة لا للعد
    const people = (must(await db.from('participants').select('*').in('id', uniq.slice(i, i + 200))) ?? []) as any[];
    for (let j = 0; j < people.length; j += 6) {
      const got = await Promise.all(people.slice(j, j + 6).map((p) => writeReadiness(p).catch((e) => {
        console.error('refresh readiness:', p.id, (e as Error)?.message || e);
        failed.push(p.id);
        return null;
      })));
      written += got.filter((x) => x != null).length;
    }
  }
  return written;
}
export function refreshReadinessForLater(ids: string[]) { return ids.length ? inBackground(refreshReadinessFor(ids)) : Promise.resolve(0); }
export function refreshProgramReadinessLater(programId: string) { return inBackground(liveReadinessIds(programId).then((ids) => refreshReadinessFor(ids))); }

/** معرّفات الصفوف القائمة بحالة LIVE_READINESS، بصفحات حتى تنفد. programId: من يسري عليهم إعداد ذلك البرنامج وحده */
export async function liveReadinessIds(programId: string | null = null): Promise<string[]> {
  const ids: string[] = [];
  for (let from = 0; ; from += 1000) {
    const rows = (must(await db.from('capstones').select('participant_id').in('status', [...LIVE_READINESS]).order('participant_id').range(from, from + 999)) ?? []) as any[];
    ids.push(...rows.map((r) => r.participant_id));
    if (rows.length < 1000) break;
  }
  if (!programId || !ids.length) return ids;
  const def = await defaultProgramId().catch(() => null);
  const out: string[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    // counting-exempt: معرّفات صفوف الوثائق نفسها، والقراءة لبرنامج الدفعة لا للعد
    const people = (must(await db.from('participants').select('*').in('id', ids.slice(i, i + 200))) ?? []) as any[];
    // الدفعات بقراءات معدودة للدفعة كلها (cohortsMany، قاعدة cohortOf نفسها) لا قراءة لكل مشارك
    const cohorts = await cohortsMany(people);
    for (const p of people) if (((cohorts.get(p.id) as any)?.program_id || def) === programId) out.push(p.id);
  }
  return out;
}

// مفتاح app_settings الذي تكتبه التعبئة الأولى (scripts/backfill-readiness.ts) بعد اكتمالها: قبله يُخفى فلتر الجاهزية وترتيبها
export const READINESS_BACKFILL_KEY = 'capstone_readiness_backfilled';
let backfillCache: { at: number; on: boolean } | null = null;
export const resetReadinessBackfillCache = () => { backfillCache = null; };
/** التعبئة الأولى (scripts/backfill-readiness.ts يستدعيها، ويشغّلها المالك عند النشر): كل صفوف LIVE_READINESS بدفعات من 6
 *  من النقطة الواحدة، ثم مفتاح READINESS_BACKFILL_KEY فيظهر الفلتر. dry: العدّ وحده بلا كتابة. لا ينشئ صفًا */
export async function backfillReadiness({ dry = false, allowPartial = false, by = 'system:backfill-readiness', log = (_: string) => {} } = {}) {
  const ids = await liveReadinessIds();
  log(`live rows: ${ids.length}`);
  if (dry) return { success: true, dry: true, rows: ids.length, written: 0 };
  let written = 0;
  const failed: string[] = [];
  for (let i = 0; i < ids.length; i += 60) {
    try { written += await refreshReadinessFor(ids.slice(i, i + 60), failed); } catch (e) {
      // تعذّر قراءة الدفعة نفسها: كل معرّفاتها فاشلة
      console.error('backfill readiness batch:', (e as Error)?.message || e);
      failed.push(...ids.slice(i, i + 60));
    }
    log(`${Math.min(i + 60, ids.length)}/${ids.length}`);
  }
  // المفتاح يفتح الفلتر: لا يُكتب مع أي تعذّر إلا بإذن صريح (allowPartial)، فلا يُفلتر على قيم ناقصة
  const done = !failed.length || allowPartial;
  if (done) {
    must(await db.from('app_settings').upsert({ key: READINESS_BACKFILL_KEY, value: { done: true, at: new Date().toISOString(), rows: ids.length, failed: failed.length }, updated_by: by, updated_at: new Date().toISOString() }, { onConflict: 'key' }));
    resetReadinessBackfillCache();
  }
  await audit('system', by, 'capstones.readiness-backfill', 'capstones', null, null, { rows: ids.length, written, failed: failed.length, flag: done });
  return { success: !failed.length, dry: false, rows: ids.length, written, failed: failed.length, failed_ids: failed.slice(0, 50), flag: done };
}

/** هل عُبئت الجاهزية المحفوظة؟ تعذّر القراءة: لا (يبقى الفلتر مخفيًا، ولا يُفلتر على قيم ناقصة) */
export async function readinessBackfilled(): Promise<boolean> {
  if (backfillCache && Date.now() - backfillCache.at < 60e3) return backfillCache.on;
  const { data, error } = await db.from('app_settings').select('value').eq('key', READINESS_BACKFILL_KEY).maybeSingle();
  const v = (data as any)?.value;
  const on = !error && (v === true || v?.done === true);
  backfillCache = { at: Date.now(), on };
  return on;
}

// الفحوص المفتوحة لمشارك واحد عند الطلب (admin.progress-readiness، جدول التقدم): من build وgateOf وsubmitTasks نفسها التي
// تبني قائمة مهام الإرسال للمشارك، فلا تقول الإدارة غير ما يراه هو. قراءة لا تكتب، ولا تُبنى إلا لمن طُلب
export async function readinessChecksFor(participantId: unknown) {
  const p = await participantRow(participantId);
  const [d, co] = await Promise.all([build(p), cohortOf(p).catch(() => ({ cohort: null }))]);
  const status = d.capstone?.status || 'draft';
  const t = submitTasks(gateOf(d, status, cardOf(d, cardGateOf((co as any)?.cohort)), true), d.cfg);
  const pick = (x: any) => ({ key: x.key, title: x.title, detail: x.detail || null });
  // optional-exempt: required هنا ما يمنع إرسال الوثيقة من submitTasks، لا عدّ نشاط أو ورشة
  return { participant_id: p.id, status, readiness: capstoneState(d.capstone, d.readiness).readiness ?? 0, ready_min: d.cfg?.ready_min ?? READY_MIN, required: t.required.map(pick), improve: t.improve.map(pick) };
}

async function participantRow(id: unknown) {
  const p = must(await db.from('participants').select('*').eq('id', String(id || '')).maybeSingle());
  if (!p) throw new Fail('المشارك غير موجود', 404);
  return p as any;
}

// D05: نتيجة القائد من مصدر واحد هو التقييم الختامي (computeFinal في final.js)، لا حساب موازٍ بأوزان أخرى.
// تُعرض اللقطة المعتمدة إن رُفع التقييم، وإلا الحساب الحي بمعادلة البرنامج نفسها.
async function leaderScore(p: any) {
  const f: any = await finalGet({ participant_id: p.id }).catch(() => null);
  if (!f?.live) return null;
  return {
    score: f.live.score ?? null, decision: f.live.decision || f.live.suggested || null, status: f.record?.status || 'draft', frozen: !!f.frozen,
    config_version: f.live.config_version ?? null, coverage: f.live.coverage ?? null,
    components: (f.live.components || []).map((x: any) => ({ key: x.key, label: x.label, weight: x.weight, value: x.value })),
  };
}

// تحميل الأدمن للوثيقة النهائية (المرحلة 21): الوثيقة نفسها التي يقرؤها admin.capstone، مع تذكرة PDF مربوطة ببصمتها،
// وسطر تدقيق admin.docExport: من حمّل ومتى وبأي خيارات وبأي بصمة. الخيارات لكل تنزيل ولا تُحفظ (صفة للإرسال لا للوثيقة)
export const DOC_EXPORT_KEYS = ['annex', 'decision', 'appendix', 'qr'] as const;
export async function adminDocExport(a: Admin, b: Body) {
  // النسخة النظيفة بصلاحية نسخة المالك (قرار المالك 2026-12-09): تُرفض للمدير القارئ قبل أي بناء أو سطر (docExportGuard، الحارس نفسه)
  const early = docExportGuard({ kind: 'admin', role: a.role, owner: a.owner === true }, { clean: b.clean === true });
  if (early.error) throw new Fail((EXPORT_GUARD_AR as Record<string, string>)[early.error], 403, `export_${early.error}`);
  const p = await participantRow(b.participant_id);
  const r = await adminRecordAndBuild(p);
  const state = r.d || await build(p);
  const document = await withTracking({ ...r.doc, review_levels: levelsView(state, !r.d) }, p.id);
  const fp = docFingerprint(document);
  const o = b.options && typeof b.options === 'object' ? b.options : {};
  // النسخة النظيفة (قرار المالك 2026-12-02): بلا ختم ولا علامة ولا رمز تحقق، باختيار المدير. والافتراض نسخة الحالة بختمها
  const clean = b.clean === true;
  const options = Object.fromEntries(DOC_EXPORT_KEYS.map((k) => [k, k === 'qr' && clean ? false : o[k] === true]));
  const preset = b.preset === 'full' ? 'full' : 'send';
  const status = state.capstone?.status || r.doc?.meta?.status || 'draft';
  const rc = await rightsCtx(p);
  const stage = stageFor(state.capstone, state.cfg, rc.formula, rc.frozen);
  // التصدير الموحد (قرار المالك 2026-11-30): الصيغة تُحسم هنا (نسخة المالك وWord للمدير ذي الكتابة والمالك، والمعتمدة للمعتمدة وحدها)
  const g = docExportGuard({ kind: 'admin', role: a.role, owner: a.owner === true }, b, status);
  if (g.error) throw new Fail((EXPORT_GUARD_AR as Record<string, string>)[g.error], g.error === 'forbidden' ? 403 : 409, `export_${g.error}`);
  // معاينة حزمة الوثائق: الوثيقة نفسها التي يعرضها admin.capstone بلا سطر تدقيق، فلا تبدو المعاينة تنزيلًا، ولا تذكرة PDF
  if (b.preview === true) return { success: true, doc: document, fingerprint: fp, stage, clean, pdf: null, preview: true };
  // وثيقة من الحزمة: الصيغة والمحتوى والملاحق من النموذج المعتمد في الخادم، لا من الواجهة وحدها
  if (b.bundle === true) {
    const { storedTemplate } = await import('./docs-bundle.ts');
    const { BUNDLE_AR, bundleMismatch } = await import('./docs-bundle.js');
    const s = await storedTemplate();
    if (s && bundleMismatch(s.template, b)) throw new Fail(BUNDLE_AR.changed, 409, 'template_changed');
  }
  // النسخة في السطر: نظيفة بالعلم القائم (قائمة الصف) أو بصيغة نظيفة (نسخة المالك والنسخة بلا علامات)، وإلا مختومة
  const copy = clean || CLEAN_FORMATS.includes(g.format as string) ? 'clean' : 'stamped';
  await audit('admin', a.email, 'admin.docExport', 'capstones', p.id, null, {
    preset, options, fingerprint: fp, status, copy, ...(g.format ? { format: g.format, scope: exportScope(b.scope), content: exportContent(b.content) } : {}),
  });
  return { success: true, doc: document, fingerprint: fp, stage, clean, pdf: await pdfTicket(`admin-${a.id || 'owner'}`, fp, copy === 'clean' || status === 'approved').catch(() => null) };
}

// تصور الوثائق 2026-11-29 (قرار المالك): منسق الجهة يصدّر وثائق مشاركي جهته بكل حالاتها للمتابعة والتقارير، المعتمدة وغير
// المعتمدة، دون اشتراط موافقة المشاركة لغير المعتمدة. محصور في جهته من الخادم، ونسخة الإرسال وحدها (بلا ملحق المراجع ولا
// ما ينقص)، والجاهزية والمستويات بقاعدة D18 نفسها، وكل طلب سطر coord.docExport في audit_log
// الوثيقة باسم المشارك، فعرضها وتحميلها بصلاحية القائمة كتنزيل المشاركين وتصدير المبادرات (جاهزية الإطلاق 2026-12-04).
// مصدر واحد للعرض (orgDoc) والتحميل (coordDocExport): المحفظة تخفي الاسم والمعرّف عمن لا يرى القائمة (coordinator.ts dashboard)
function requireCoordList(perms: { list: boolean }, msg: string) {
  if (!perms.list) throw new Fail(msg, 403, 'list');
}

// مبادرة بدأت في جهة سابقة لا تُفتح وثيقتها لجهته الجديدة ولا تُحمَّل (المرحلة 1 من «الرحلة وما بعدها»، 2027-01-02)
async function refusePriorOrg(pid: string) {
  if ((await priorOrgOf([pid])).has(pid)) throw new Fail(PRIOR_ORG_AR.refused, 403, 'prior_org');
}

export async function coordDocExport(c: any, b: Body) {
  if (!c?.organization_id) throw new Fail('حسابك غير مرتبط بجهة', 403);
  const p = await participantRow(b.participant_id);
  if (p.organization_id !== c.organization_id) throw new Fail('هذا المشارك ليس من جهتك', 403);
  const perms = coordPermissions(c.permissions, c.template);
  // التحميل بصلاحية التصدير يُفحص في الخادم (قرار المالك 2026-12-02)، وبلا وسم بإذن «تحميل بلا وسم» وحده
  if (!perms.export) throw new Fail('التحميل بصلاحية التصدير من فريق البرنامج', 403, 'export');
  requireCoordList(perms, 'التحميل لمن يرى قائمة المشاركين');
  const clean = b.clean === true;
  if (clean && !perms.clean_download) throw new Fail('التحميل بلا وسم بإذن من فريق البرنامج', 403, 'clean_download');
  await refusePriorOrg(p.id);
  const { data: st0 } = await db.from('capstones').select('status').eq('participant_id', p.id).maybeSingle();
  if ((st0 as any)?.status !== 'approved' && !coordSeesAllStates(perms)) throw new Fail('تُعرض الوثيقة للجهة بعد اعتمادها', 403, 'not_approved');
  const base = await orgDocument(p);
  const show = perms.scores && orgShared(p);
  const document = await withTracking(docLevelsFor(base, show), p.id);
  const fp = docFingerprint(document);
  const status = base?.meta?.status || 'draft';
  const g = docExportGuard({ kind: 'coordinator', orgId: c.organization_id }, b, status);
  if (g.error) throw new Fail((EXPORT_GUARD_AR as Record<string, string>)[g.error], g.error === 'forbidden' ? 403 : 409, `export_${g.error}`);
  await audit('coordinator', c.email || null, 'coord.docExport', 'capstones', p.id, null, {
    preset: 'send', fingerprint: fp, status, organization_id: c.organization_id, copy: clean ? 'clean' : 'stamped', ...(g.format ? { format: g.format, scope: exportScope(b.scope), content: exportContent(b.content) } : {}),
  });
  const { data: row } = await db.from('capstones').select('status, doc_options').eq('participant_id', p.id).maybeSingle();
  return { success: true, doc: document, fingerprint: fp, clean, stage: capstoneStage({ status: (row as any)?.status || status }, stageCtxOf(row)), pdf: await pdfTicket(`coord-${c.id || c.organization_id}`, fp, clean || status === 'approved').catch(() => null) };
}

// الفصل خارج طلب التعديل المفتوح (يُقفل للمشارك): المصدر الواحد لعلم outside في حمولة المشارك وحمولة الخبير
const outsideOf = (openReq: any, key: string) => (openReq && key !== CHARTER_KEY && !chapterOpen(openReq, key) ? { outside: true } : {});

export async function adminGet(b: Body, a: Admin | null = null) {
  const p = await participantRow(b.participant_id);
  // الدرجة الحية لا تحتاج الوثيقة: تبدأ مع بنائها (متسامحة: تعذّرها null كما كان)
  const rawScoreP = leaderScore(p); rawScoreP.catch(() => {});
  const r = await adminRecordAndBuild(p);
  const document = r.doc;
  const state = r.d || await build(p);
  const c = state.capstone;
  // القراءات المستقلة تبدأ معًا (تصور صفحة المبادرة، المرحلة ج)، والمعتمد على غيره يُسلسل بـthen. ثم تُنتظر بترتيب الرد السابق
  // نفسه، فأول قراءة تفشل بذلك الترتيب هي التي تُسقط الطلب كما كانت، ولا رفض معلق بلا معالج (later)
  const later = <T>(x: Promise<T>) => { x.catch(() => {}); return x; };
  const adminReqP = later(c?.status === 'returned' ? openChangeRequestOf(p.id) : Promise.resolve(null));
  // الإدارة ترى ما ينقص كل فصل دائمًا (ترى المسودات)، من البناء الحي حتى للمعتمدة (تصور لوحة الفجوات م3)
  const docP = later(withTracking({ ...withChapterGaps(document, state), review_levels: levelsView(state, !r.d) }, p.id));
  const coreP = later(c?.status === 'approved' ? coreUpdateFor(p.id) : Promise.resolve(null));
  // كاتب ملاحظة كل فصل يُجلب بالتوازي مع المسار، لا بعده
  const notesP = later(adminReqP.then((adminReq) => withNoteBy(state.sections, state.sections.map(sectionView).map((x: any) => ({ ...x, ...outsideOf(adminReq, x.key) })), a?.email || null))
    .then((v) => withThreads(v, state.sections.map((x: any) => x.sub), { viewer: 'staff', me: a?.email || null })));
  const pathP = later(pathFor(p, c, (state as any).charterSub || null, state.readiness, state.cfg));
  const ticketP = later(docP.then(async (doc) => {
    // القراءة لكل جلسة، والملف لمن أكّد هويته وحده
    if (a && !(await import('./admin.ts')).mayDownload(a)) return null;
    return docTicket(`admin-${a?.id || 'owner'}`, doc);
  }));
  const approvalP = later(pathP.then((path) => approvalFor(c, path)));
  // نوع الإعادة المتاحة الآن (returnKind): counted أو sponsor_round، وexhausted تعرض الإعادة الاستثنائية بسبب مكتوب
  // تعذّر قراءة السجل لا يُفترض معه الاستنفاد: return_kind فارغ ومعه return_kind_unknown، والخادم يحسم عند الإعادة
  const returnKindP = later((async () => {
    if (c?.status !== 'submitted') return { return_kind: null };
    const used = await sponsorRoundUsed(p.id, c).catch(() => null);
    if (used === null) return { return_kind: null, return_kind_unknown: true };
    return { return_kind: returnKind({ revisions: c.revisions, sponsor_status: c.sponsor_status, sponsor_round_used: used }, state.cfg || null) };
  })());
  // التقييم الختامي بإعداد البرنامج (finalScoreView، قرار المالك 3): يُحجب قبل التقديم إن أطفأه البرنامج، و«جزئي» بما لم يُقس
  const leaderP = later((async () => { const raw = await rawScoreP; const leader = finalScoreView(raw, c, state.cfg); return { leader, final_hidden: !!raw && !leader }; })());
  const stageP = later((async () => { const rc = await rightsCtx(p); return stageFor(c, state.cfg, rc.formula, rc.frozen); })());
  const changesP = later(c?.status === 'submitted' ? changesFor(p.id) : Promise.resolve(null));
  const annexesP = later(c?.status === 'approved' ? annexesFor(p.id) : Promise.resolve(null));
  const warningsP = later(sponsorWarningsFor(p, sponsorEmailFrom(state.charter, state.own)));
  const decisionP = later(coreP.then((core) => decisionStateFor(c, (state as any).charterSub || null, p.id, core)));
  const crP = later(changeRequestPanel(p.id, c?.status || null, state));
  const aiP = later(import('./capstone-ai.ts').then((A) => A.aiPanelFor(p.id, c?.status || null)).catch(() => null));
  const secondP = later(import('./capstone-second.ts').then((S) => S.secondPanelFor(p, c, state.cfg)).catch(() => null));
  const sameP = later(gradeWait(c) ? sameDecider(a as Admin | null, c).catch(() => null) : Promise.resolve(null));
  const returnsP = later(capstoneReturns(c));
  // ترتيب الانتظار هو ترتيب التنفيذ المتتابع السابق
  await adminReqP;
  const doc = await docP;
  const core = await coreP;
  const path = await pathP;
  const pdf = await ticketP;
  const approval = await approvalP;
  const sections = await notesP;
  const rk = await returnKindP;
  const lead = await leaderP;
  const stage = await stageP;
  const changes = await changesP;
  const annexes = await annexesP;
  const sponsorWarns = await warningsP;
  const decision = await decisionP;
  const changeRequest = await crP;
  const ai = await aiP;
  const second = await secondP;
  const gw = gradeWait(c, second?.request || null);
  return {
    success: true, doc, pdf,
    // من اعتمدها وبأي صفة ومتى وكيف (المرحلة 5): سطر «اعتمدها … في … · فردي|ضمن دفعة» من عمودي الاعتماد، والسجل احتياطًا
    approval,
    // أساس طلب التحديث (إجابات المعتمدة) لا يُرسل: يكفي الفرق في core_update
    capstone: c ? { ...c, sponsor_token_hash: undefined, snapshot: undefined, pending_update: undefined, sponsor_state: sponsorState(c) } : { status: 'draft' },
    // الحالة والجاهزية بالقاعدة نفسها التي تقرأ بها قائمة الوثائق (capstoneState)
    // الفصل خارج طلب التعديل المفتوح بالقاعدة نفسها التي يُعرض بها للمشارك (outsideOf)، فلا يرى الخبير شارة فحص على فصل لا يكتبه المشارك
    sections, checks: state.checks, readiness: capstoneState(c, state.readiness).readiness ?? 0,
    priority: state.weighted, max_revisions: state.cfg?.max_revisions ?? MAX_REVISIONS,
    ...rk,
    // قرار رمز التحقق (المرحلة 33): اختيار الأدمن الثلاثي ومن قرر ومتى وسببه، وتفضيل القائد والقيمة الفعلية
    qr_state: { ...qrStateFor(c), choice: adminChoice(c?.doc_options), admin: (c?.doc_options as any)?.admin || null },
    ...lead,
    rubric: effectiveRubric(state.cfg, state.levels), rubric_levels: RUBRIC_LEVEL_NAMES_AR, ready_min: state.cfg?.ready_min ?? READY_MIN,
    // مسار المبادرة بمن وبأي صفة ومتى وكيف اعتُمدت (المرحلة 2.5)، والإعادة المتاحة
    path,
    returns_left: returnsLeft(c, state.cfg || { max_revisions: MAX_REVISIONS }),
    // إعادة التقديم والتظلم (المرحلة هـ): الحال والمهل، والتظلم المفتوح بسببه ليقرر فيه المدير
    pass: passView(c, state.cfg, null, true),
    // قرار على الدرجة ينتظر الإدارة (grade-wait.js)، بالقاعدة نفسها في صندوق الإدارة والقائمة
    grade_wait: gw && { ...gw, waited_days: waitedDays(gw.at), waiting: gradeWaitingFor(gw, waitedDays(gw.at)) },
    // للناظر يد في الدرجة (أعطاها أو كتب الرأي الثاني)، فلا يحسمها ما دام غيره قادرًا. ويُقال ولو كان الرأي ما زال عند خبيره
    grade_same: await sameP,
    // رمز الدرجة التي قُرئت، يعود مع القرار (seen): null حين لا شيء يُحسم
    grade_seen: await gradeSeen(c).catch(() => null),
    // لماذا أُعيدت من قبل (past-returns.ts): null تعذّرت القراءة، فلا يُقال «لم تُعد»
    past_returns: await returnsP,
    // حالة الوثيقة من المصدر الواحد، ومنها ختم التحميل (المرحلة 3)
    stage,
    // ما تغيّر منذ النسخة السابقة حين تعود الوثيقة (المرحلة 2): خارج الوثيقة، فلا تمسه الطباعة
    changes,
    // ملاحق ما بعد الاعتماد (المرحلة 3): خارج الوثيقة، فلا تمسه الطباعة ولا البصمة
    annexes,
    // طلب تحديث الجوهر المعلق (المرحلة 4): سببه والفرق بين المعتمد والمقترح، خارج الوثيقة فلا يمس الطباعة ولا البصمة
    core_update: core,
    // بلا بريد صحيح للراعي لا يُطلب تأييد: تعرض الشاشة القبول بالاعتماد دون تأييد بدل خطأ بعد الحفظ
    sponsor_email: sponsorEmailFrom(state.charter, state.own),
    sponsor_endorsement: state.cfg?.sponsor_endorsement === true,
    // الوثيقة عند المراجعة والبطاقة مسلَّمة لم تُراجَع (دفعة with_document): سطر واحد للمراجع، من الحالتين وحدهما لا من الإعداد
    card_note: cardPendingNote(c?.status, state.sections.find((s: any) => s.model.key === CHARTER_KEY)?.state?.status),
    // المشارك كتب بريده هو راعيًا: لا يُدعى، ويُقال للمستشار سببه. والتنبيه غير المانع للنطاق العام أو الخارج عن الجهة
    sponsor_self: isSelfSponsor(state.charter, state.own),
    sponsor_warnings: sponsorWarns,
    // لوحة القرار (تدقيق نقاط القرار 2026-11-30): المرحلة ومن ينتظر منه الفعل ومنذ متى، وبطاقة المبادرة، ومن قرر من السجل
    decision_state: decision,
    // طلب التعديل (المرحلة الثانية): هل هو مفعّل في البرنامج وفصوله، والطلب المفتوح على المعادة
    change_request: changeRequest,
    // الرأي الآلي المقترح (المرحلة الثالثة) والوثيقة بانتظار القرار، إن فعّله البرنامج: يظهر في كل بعد بعد اختيار المستوى، ولا يراه المشارك
    ai,
    // الرأي الثاني عند الاستثناء (المرحلة الرابعة): المحفزات والإسناد والمقارنة والقرار النهائي، للإدارة وحدها
    second,
  };
}

// شريحة فصل واحد بعد قراءته أو ملاحظة عليه أو حالة سلسلته (تصور صفحة المبادرة، المرحلة د): الفصل بصيغة adminGet نفسها
// (sectionView وwithNoteBy وwithThreads)، وحالة القرار والفحوص والجاهزية لأن القراءة تبدأ المراجعة. تعيد الواجهة رسم الجزء وحده.
// null إن لم يكن التسليم فصلًا في وثيقة صاحبه، فتعود الواجهة لإعادة الجلب الكاملة
export async function adminChapterSlice(subId: string, a: { email?: string | null } | null = null) {
  const { data: sub } = await db.from('model_submissions').select('participant_id').eq('id', String(subId)).maybeSingle();
  if (!(sub as any)?.participant_id) return null;
  const p = await participantRow((sub as any).participant_id);
  const state = await build(p);
  const c = state.capstone;
  const one = state.sections.filter((s: any) => s.sub?.id && String(s.sub.id) === String(subId));
  if (!one.length) return null;
  const me = a?.email || null;
  const [adminReq, core] = await Promise.all([
    c?.status === 'returned' ? openChangeRequestOf(p.id) : Promise.resolve(null),
    c?.status === 'approved' ? coreUpdateFor(p.id) : Promise.resolve(null),
  ]);
  const [views, decision] = await Promise.all([
    withNoteBy(one, one.map(sectionView).map((x: any) => ({ ...x, ...outsideOf(adminReq, x.key) })), me)
      .then((v) => withThreads(v, one.map((x: any) => x.sub), { viewer: 'staff', me })),
    decisionStateFor(c, (state as any).charterSub || null, p.id, core),
  ]);
  return { participant_id: p.id, section: views[0], decision_state: decision, checks: state.checks, readiness: capstoneState(c, state.readiness).readiness ?? 0 };
}

// كاتب ملاحظة الفصل (المرحلة 5 من صفحة المبادرة): من سجل submission.review لا من reviewed_by، لأن «علّمه مقروءًا» يحرك وقت القراءة
// وحده. صفة واسم للخبير، والإدارة بصفتها، و«ملاحظتك» بمقارنة في الخادم، فلا بريد في الرد. تعذّر السجل: آخر من راجع احتياطًا
async function withNoteBy(raw: any[], views: any[], me: string | null) {
  const subs = raw.map((s: any) => s.sub).filter((x: any) => x?.id && x?.feedback_ar);
  if (!subs.length) return views;
  // لكل تسليم استعلامه المحدود، فلا يُسقط سقفٌ مشترك أحداثَ فصل أقدم فيُنسب الكاتب لآخر قارئ. فشل الاستعلام: مجهول لا reviewed_by
  const lists = await Promise.all(subs.map((x: any) => db.from('audit_log').select('actor, created_at, after').eq('entity_id', String(x.id)).eq('action', 'submission.review').order('created_at', { ascending: false }).limit(50)
    .then((r: any) => (r.error ? null : r.data || []), () => null)));
  const authors = new Map(subs.map((x: any, i: number) => {
    const ev = lists[i] as any[] | null;
    // تعذّر السجل، أو امتلأ السقف بالقراءات وحدها: الكاتب غير معروف ولا يُنسب لغيره
    const author = ev === null ? { by: null, as: null, at: null } : noteAuthorOf(ev, x);
    return [String(x.id), author];
  }));
  const emails = [...new Set([...authors.values()].map((x: any) => x?.by).filter(Boolean).map((x: string) => x.toLowerCase()))] as string[];
  const people = emails.length ? await staffPeople(emails).catch(() => new Map()) : new Map();
  return views.map((v: any) => (v.sub_id && authors.has(String(v.sub_id)) ? { ...v, note_by: noteByView(authors.get(String(v.sub_id)) as any, people as any, me) } : v));
}

// ما تغيّر في الفصل منذ آخر نسخة مسلّمة قبل قراءة الخبير (المرحلة 5): قراءة بلا كتابة، بإذن قراءة صفحة المبادرة نفسه.
// تقريبي معلن (chapterSinceView): النسخ تُحفظ عند التقديم والاعتماد والتحديث، فلا ترحيل ولا لقطة جديدة
export async function adminChapterSince(b: Body) {
  const p = await participantRow(b.participant_id);
  const key = String(b.key || '');
  const state = await build(p);
  const s = state.sections.find((x: any) => x.model.key === key);
  if (!s) throw new Fail('الفصل ليس في هذه الوثيقة', 404, 'not_found');
  const readAt = s.sub?.reviewed_at || null;
  if (!readAt) return { success: true, from: null, fields: [] };
  const { data, error } = await db.from('capstone_versions').select('version, kind, snapshot, created_at').eq('participant_id', p.id).neq('kind', 'baseline').lte('created_at', readAt).order('created_at', { ascending: false }).limit(1);
  if (error) return { success: true, from: null, fields: [] };
  return { success: true, ...chapterSinceView(((data || []) as any[])[0] || null, sectionsFromBuild({ sections: [s] }), key) };
}

// مصدر الاعتماد للعرض (المرحلة 5): الصفة والطريقة من خطوة الاعتماد في المسار (عمودا approved_role وapproval_method أولًا).
// الاسم للمستشار والمشرف من جدول الخبراء ببريد approved_by، وللراعي اسمه في الوثيقة، والإدارة بصفتها وحدها (لا أسماء لها). لا بريد في الرد
async function approvalFor(c: any, path: any[]) {
  if (c?.status !== 'approved') return null;
  const step = (path || []).find((s: any) => s.key === 'approved');
  const role = APPROVAL_ROLES.includes(c.approved_role) ? c.approved_role : approvalRoleOf(String(c.approved_by || ''), step?.as || undefined);
  let name: string | null = null;
  if (role === 'sponsor') name = c.sponsor_name || null;
  else if ((role === 'advisor' || role === 'supervisor' || role === 'deputy') && isEmail(String(c.approved_by || ''))) {
    // journey-guard: اسم من اعتمد لعرضه في صفحة المبادرة، قراءة اسم لا خدمة رحلة
    const { data } = await db.from('experts').select('full_name').in('email', [...new Set([String(c.approved_by), String(c.approved_by).toLowerCase()])]).limit(1);
    name = (data as any[])?.[0]?.full_name || null;
  }
  return { role, method: step?.method || null, at: c.approved_at || null, name };
}

// مسار المبادرة (المرحلة 2.5): من سجل التدقيق على الوثيقة وبطاقتها ومن طوابع الوثيقة. تعذّر قراءة السجل يبني المسار من الطوابع وحدها
async function pathFor(p: any, c: any, card: any, readiness: number | null, cfg: any) {
  const ids = [p.id, card?.id].filter(Boolean).map(String);
  const { data, error } = await db.from('audit_log').select('action, created_at, actor_type, actor, after, entity_id').in('entity_id', ids).in('action', PATH_ACTIONS as unknown as string[]).order('created_at').limit(300)
    .then((r: any) => r, () => ({ data: null, error: true }));
  if (error) console.error('capstone path:', error);
  const events = (data || []) as any[];
  // من الفريق اسمًا وصفة من دليل الفريق (staff-people.ts)، فلا يخرج بريد في المسار؛ تعذّر الدليل: «الفريق» بصفته
  const people = await staffPeople(pathEmails({ capstone: c, events })).catch(() => new Map());
  return capstonePath({ capstone: c, card, readiness, cfg, events, participant: p, people });
}

async function decisionStateFor(c: any, card: any, pid: string, core: any) {
  const [capD, cardD] = await Promise.all([
    c?.reviewed_at ? decidersOf(DECISION_ACTIONS, [pid]).catch(() => ({} as Record<string, string>)) : {},
    card?.id && ['reviewed', 'returned'].includes(card.status) ? decidersOf(['submission.review'], [card.id]).catch(() => ({} as Record<string, string>)) : {},
  ]);
  return decisionState({ capstone: c, card, capDecider: (capD as any)[pid] || null, cardDecider: card?.id ? (cardD as any)[card.id] || null : null,
    coreUpdate: core, cardOpen: card ? cardTeamActionOpen({ ...card, learning_models: { key: CHARTER_KEY } }) : false });
}

// by: من قبل الوثيقة فعلًا (doerAr): الدور وحده للراعي، و«فريق البرنامج» حين قبلتها الإدارة
export function sponsorMail(sponsor: string | null, who: string, initiative: string, link: string, by = 'advisor') {
  return mailShell(mailTitle`طلب تأييد مبادرة: ${initiative}`,
    mailText(`${sponsor ? `أهلًا ${bdi(sponsor)}،` : 'أهلًا،'} أعدّ ${bdi(who)} وثيقة مبادرة «${bdi(initiative)}» في برنامج القادة من Milestone Impact، وذكرك راعيًا لها.`)
    + mailText(`راجعها ${bdi(doerAr(by))} وقبلها. نطلب تأييدك بأن المبادرة تخدم أولويات تعنيك، وأن خطتها قابلة للتنفيذ. تقرأ الوثيقة كاملة من الرابط، ثم تؤيد أو تطلب تعديلًا بملاحظة.`)
    + mailButton(link, 'اقرأ الوثيقة وأيّدها')
    + mailNote(`الرابط خاص بك وصالح ${SPONSOR_DAYS} يومًا.`),
    { family: 'capstone', preheader: `${who} يطلب تأييدك لمبادرة «${initiative}»`, footnote: '' });
}

// بُرُد المشارك كلها (الأساسي والبديلة): لا يكون أي منها بريد راعٍ (sponsorEmailFrom، تصور المرحلة 1 البند 2).
// تعذّر قراءة البدائل يوقف الطلب: افتراض «لا بدائل» يفتح للمشارك أن يؤيد نفسه ببريده الثاني
// وفي عرض الوثيقة (build) يُكتفى بالأساسي عند التعذّر فلا تتعطل الوثيقة، والدعوة والتأييد يقرآن بصرامة
async function ownEmailsOf(p: any, strict = true): Promise<string[]> {
  const extra = await emailsOf(p.id).catch(() => { if (!strict) return [] as any[]; throw new Fail('تعذّر التحقق من بريد الراعي الآن، حاول بعد قليل', 503, 'busy'); });
  return [p.email, ...extra.map((x: any) => x.email)].filter(Boolean);
}
// تنبيه بطاقة القبول للمستشار (غير مانع): بريد عام أو نطاق غير نطاق جهة المشارك
async function sponsorWarningsFor(p: any, email: string | null) {
  if (!email) return [];
  const org = p.organization_id ? (await db.from('organizations').select('domains').eq('id', p.organization_id).maybeSingle()).data : null;
  return sponsorWarnings(email, { orgDomains: (org as any)?.domains || [], linked: !!p.organization_id });
}
// سبب الإعفاء يُحفظ نصًا في السجل، فيسمي من قبل فعلًا بصيغة السجل («الإدارة» صراحة، DECIDER_AR) لا «المستشار» ثابتًا
export const noSponsorWaiverAr = (by = 'advisor') => `لا راعٍ فعلي للمبادرة: الراعي موضّح دوره في بطاقتها، فاعتمدها قبول ${(DECIDER_AR as Record<string, string>)[doerKind(by)]}`;
const NO_SPONSOR_EMAIL_AR = 'لا بريد صحيح للراعي في بطاقة المبادرة. اعتمد دون تأييد بسبب مكتوب، أو أعدها للمشارك ليصحح البريد';
export const sponsorSelfWaiverAr = (by = 'advisor') => `بريد الراعي في بطاقة المبادرة هو بريد المشارك نفسه، فلا يؤيد نفسه: اعتمدها قبول ${(DECIDER_AR as Record<string, string>)[doerKind(by)]}`;
const SPONSOR_SELF_STAFF_AR = 'بريد الراعي في بطاقة المبادرة هو بريد المشارك نفسه، والمشارك لا يؤيد مبادرته. اعتمد دون تأييد بسبب مكتوب، أو أعدها له ليكتب بريد راعيها';
const isSelfSponsor = (charter: any, own: string[]) => !!normalizeEmail(charter?.sponsor_email) && isEmail(normalizeEmail(charter?.sponsor_email)) && !sponsorEmailFrom(charter, own);

export async function inviteSponsor(p: any, c: any, charter: any = null, by?: string) {
  charter = charter || (await build(p)).charter;
  const own = await ownEmailsOf(p);
  if (isSelfSponsor(charter, own)) throw new Fail(SPONSOR_SELF_STAFF_AR, 400, 'sponsor_self');
  const email = sponsorEmailFrom(charter, own);
  if (!email) throw new Fail(NO_SPONSOR_EMAIL_AR, 400, 'sponsor_email');
  if (c?.sponsor_invited_at && Date.now() - Date.parse(c.sponsor_invited_at) < 10 * 60e3) throw new Fail('أُرسلت الدعوة قبل قليل، أعد الإرسال بعد عشر دقائق', 429, 'rate');
  const token = randomToken();
  must(await db.from('capstones').update({
    sponsor_name: String(charter.sponsor || '').trim().slice(0, 200) || null, sponsor_email: email, sponsor_token_hash: await hash(token),
    sponsor_status: 'pending', sponsor_invited_at: new Date().toISOString(), sponsor_expires_at: new Date(Date.now() + SPONSOR_DAYS * 864e5).toISOString(),
    updated_at: new Date().toISOString(),
  }).eq('participant_id', p.id));
  const initiative = String(charter.title || '').trim() || 'المبادرة';
  // حساب العرض: الحالة تُكتب كما تُكتب لغيره («بانتظار الراعي») فيرى صاحبه التجربة كاملة، والبريد لا يخرج والرمز لا يصل
  // أحدًا. البريد يكتبه الحساب في بطاقة مبادرته، فحارس نطاق العرض في sendMail لا يكفيه (تصور 2026-11-19، المرحلة 0)
  if (simulated(p)) return;
  await sendMail(email, `طلب تأييد مبادرة «${initiative}»`, sponsorMail(charter.sponsor || null, p.full_name || 'مشارك في برنامج القادة', initiative, `${CONFIG.appUrl}/sponsor?t=${encodeURIComponent(token)}`, by ?? (await decidersOf(DECISION_ACTIONS, [p.id]))[p.id]), [], { category: 'request' });
}

// تذكير الراعي قبل الانتهاء (تصور المرحلة 2، 2.3): بريد واحد لكل دعوة على المجدول الأسبوعي القائم (cron.reminders).
// الرمز لا يُخزَّن إلا بصمته، فيحمل التذكير رمزًا جديدًا بالمهلة نفسها (لا تمديد)، والرابط الأول يقول «استُبدل بدعوة أحدث».
// المعتمد دون تأييد والمؤيد لا يُذكَّران (accepted وpending وحدهما)، وحساب العرض لا يخرج له بريد. فشل بريد لا يوقف غيره.
// ويعدّ المنتهي لملخص المدير الأسبوعي (weeklyHealth). قبل ترحيل 20261129180000 لا تذكير، فلا يتكرر كل أسبوع
export function sponsorReminderMail(sponsor: string | null, who: string, initiative: string, link: string, expires: string) {
  return mailShell(mailTitle`تذكير بطلب تأييد مبادرة: ${initiative}`,
    mailText(`${sponsor ? `أهلًا ${bdi(sponsor)}،` : 'أهلًا،'} ما زالت وثيقة مبادرة «${bdi(initiative)}» التي أعدّها ${bdi(who)} تنتظر تأييدك.`)
    + mailText(`ينتهي الرابط في ${bdi(dateAr(expires))}. تقرأ الوثيقة كاملة من الرابط، ثم تؤيد أو تطلب تعديلًا بملاحظة.`)
    + mailButton(link, 'اقرأ الوثيقة وأيّدها')
    + mailNote('هذا الرابط يحل محل رابط الدعوة السابقة.'),
    { family: 'capstone', preheader: `تذكير: ${who} ينتظر تأييدك لمبادرة «${initiative}»`, footnote: '' });
}
// فتح الفصلين الختاميين لمن يؤجَّلان له (م2): تنبيه في مركز رسائله وبريد واحد، من المجدول الأسبوعي نفسه. مفتاح منع التكرار سجل
// التدقيق (capstone.closing-open لكل مشارك)، يُكتب قبل البريد فلا يتكرر ولو تعذّر الإرسال. لا يذكر سياسة الخصوصية
export const CLOSING_OPEN_ACTION = 'capstone.closing-open';
// الموضوع والمقدمة والمتن بالمفرد أو المثنى بحسب عدد الفصول المفتوحة
export const closingOpenSubject = (n: number) => n === 1 ? 'فُتح الفصل الختامي في وثيقة مبادرتك' : 'فُتح الفصلان الختاميان في وثيقة مبادرتك';
export function closingOpenMail(name: string | null, titles: string[], afterApproval = false) {
  const one = titles.length === 1;
  // بلا نهاية معروفة فُتح باعتماد الوثيقة: لا يُذكر موعد لا يعرفه المشارك
  return mailShell(mailHello(name),
    mailText(`فُتح الآن في وثيقة مبادرتك «${bdi(titles.join('» و«'))}». ${one ? 'يُكتب بعد التنفيذ، فاكتب فيه' : 'يُكتبان بعد التنفيذ، فاكتب فيهما'} ما تحقق من مبادرتك${afterApproval ? ' بعد اعتماد وثيقتك' : ' قبل نهاية برنامجك'}.`)
    + mailButton(CONFIG.appUrl, 'افتح وثيقتي'),
    { family: 'capstone', preheader: closingOpenSubject(titles.length), footnote: '' });
}
const CLOSING_SCAN_MAX = 2000;
export async function closingOpenings(now = Date.now()) {
  const models = (must(await db.from('learning_models').select('id, key, title_ar, dimension').in('key', CLOSING_CHAPTERS as unknown as string[])) as any[]) ?? [];
  if (!models.length) return { sent: 0, skipped: 0 };
  // المرشحون: من سلّم بطاقة مبادرته. الوثيقة المعتمدة لا تُستبعد: بلا نهاية معروفة يُفتح الختامي باعتمادها (closingOpened)
  // بالصفحات بترتيب ثابت (كما endPendingAlerts)، فلا يحجب من نُبّهوا سابقًا من بعدهم
  const cards: any[] = [];
  for (let from = 0; from < CLOSING_SCAN_MAX * 10; from += CLOSING_SCAN_MAX) {
    const page = (must(await db.from('model_submissions').select('participant_id, answers, learning_models!inner(key)').eq('learning_models.key', CHARTER_KEY)
      .order('participant_id', { ascending: true }).range(from, from + CLOSING_SCAN_MAX - 1)) as any[]) ?? [];
    cards.push(...page);
    if (page.length < CLOSING_SCAN_MAX) break;
  }
  const cardOf = new Map(cards.map((r) => [r.participant_id, r.answers || {}]));
  const ids = [...new Set(cards.map((r) => r.participant_id))];
  if (!ids.length) return { sent: 0, skipped: 0 };
  // بدفعات 200 فلا يطول عنوان الطلب بقائمة المعرّفات
  const people: any[] = [], statusOf = new Map(), sentIds = new Set();
  for (let i = 0; i < ids.length; i += 200) {
    const part = ids.slice(i, i + 200);
    const [pp, caps, done] = await Promise.all([
      // counting-exempt: صفوف من سلّموا بطاقتهم لإرسال تنبيه فتح الختامي لكل منهم، لا عدّ يُعرض
      db.from('participants').select('*').in('id', part),
      db.from('capstones').select('participant_id, status').in('participant_id', part),
      db.from('audit_log').select('entity_id').eq('action', CLOSING_OPEN_ACTION).in('entity_id', part),
    ]);
    people.push(...((must(pp) as any[]) ?? []));
    for (const r of ((must(caps) as any[]) ?? [])) statusOf.set(r.participant_id, r.status);
    for (const r of ((must(done) as any[]) ?? [])) sentIds.add(r.entity_id);
  }
  // إعداد البرنامج لكل مشارك (closing_for) بقراءات معدودة للجميع. تعذّره يُبقي التأسيسي وحده هذه المرة، وغيره في التشغيل التالي
  const cfgs = await capstoneSettingsMany(people).catch((e) => { console.error('closing settings:', (e as Error)?.message || e); return new Map<string, any>(); });
  let sent = 0, skipped = 0;
  for (const p of people) {
    if (simulated(p) || p.is_test || p.status === 'suspended' || sentIds.has(p.id)) continue;
    try {
      const { levels, opened, since } = await levelsOf(p.id);
      if (!opened) continue;
      const content = await contentLevelsFor(p, levels);
      const card = cardOf.get(p.id) || {};
      const end = await programEndOf(p, since, card);
      const open = closingOpened(models, content, end, now, statusOf.get(p.id) || null, cfgs.get(p.id) || null);
      if (!open.length) continue;
      await audit('system', 'closing-open', CLOSING_OPEN_ACTION, 'participants', p.id, null, { chapters: open.map((m: any) => m.key) });
      await sendMail(p.email, closingOpenSubject(open.length), closingOpenMail(p.full_name, open.map((m: any) => m.title_ar), !end), [], { category: 'journey', ref: `participant:${p.id}` });
      sent += 1;
    } catch (e) { console.error('closing open:', (e as Error)?.message || e); skipped += 1; }
  }
  return { sent, skipped };
}
// ── وثيقة مرسلة لم تُقيَّم عند انتهاء الدفعة (قرار المالك 2026-11-29): تبقى معلّقة لا صفرًا، وتنبيه واحد للمستشار
// (بريد ورسالة في مركز رسائله) ولفريق البرنامج. مرة لكل مشارك: سطر التدقيق قبل البريد فلا يتكرر ولو فشل الإرسال
export const CAPEND_PENDING_ACTION = 'capstone.end-pending';
const CAPEND_SCAN_MAX = 500;
export function endPendingMail(reviewer: string | null, participant: string, link: string) {
  return mailShell(mailHello(reviewer, 'أهلًا فريق البرنامج'),
    mailText(`انتهت دفعة ${bdi(participant)} ووثيقة مبادرته المرسلة لم تُقيَّم بعد. لا تُحسب صفرًا، وتبقى نتيجته الختامية معلّقة حتى تقيّمها.`)
    + mailButton(link, reviewer ? 'افتح صفحة القرار' : 'افتح صفحة المراجعة'),
    { family: reviewer ? 'capstone' : 'admin', preheader: 'وثيقة مبادرة معلّقة بعد انتهاء الدفعة', footnote: '' });
}
export async function endPendingAlerts() {
  // بالصفحات بترتيب ثابت حتى النهاية، فلا تحجب أول 500 ما بعدها
  const caps: any[] = [];
  for (let from = 0; from < CAPEND_SCAN_MAX * 20; from += CAPEND_SCAN_MAX) {
    const page = (must(await db.from('capstones').select('participant_id, participants!inner(*)').eq('status', 'submitted')
      .order('submitted_at', { ascending: true }).order('participant_id', { ascending: true }).range(from, from + CAPEND_SCAN_MAX - 1)) as any[]) ?? [];
    caps.push(...page);
    if (page.length < CAPEND_SCAN_MAX) break;
  }
  if (!caps.length) return { sent: 0, skipped: 0 };
  const done = new Set<string>();
  for (let i = 0; i < caps.length; i += 200) {
    const ids = caps.slice(i, i + 200).map((c) => c.participant_id);
    for (const r of ((must(await db.from('audit_log').select('entity_id').eq('action', CAPEND_PENDING_ACTION).in('entity_id', ids)) as any[]) ?? [])) done.add(r.entity_id);
  }
  const { advisorOf } = await import('./advisor.ts');
  const { SITES } = await import('../_shared/sites.js');
  const { firstName } = await import('./hall.js');
  const today = todayUtc();
  let sent = 0, skipped = 0;
  for (const c of caps) {
    const p = c.participants;
    if (!p || done.has(p.id) || simulated(p) || p.is_test || p.status === 'suspended') continue;
    try {
      const ends = await gradingEndOf(p);
      if (capstoneEndState('submitted', { ends, today }).state !== 'review') continue;
      await audit('system', 'capstone-end', CAPEND_PENDING_ACTION, 'participants', p.id, null, { ends_on: ends });
      let adv: any = null;
      try { adv = await advisorOf(p); } catch (e) { if (!(e instanceof Fail)) throw e; }
      const subject = `وثيقة مبادرة معلّقة بعد انتهاء الدفعة: ${p.full_name || ''}`.trim();
      const team = `${SITES.admin}/#/leaders/capstones/${encodeURIComponent(p.id)}`;
      if (adv?.email) {
        await sendMail(adv.email, subject, endPendingMail(firstName(adv.full_name), p.full_name || 'مشارك', `${SITES.leaders}${decisionPath(p.id)}`), [],
          { category: 'expert_work', recipient: { kind: 'expert' as const, id: adv.id }, about: p.id, actionUntil: actionDeadline(), noteRef: capstoneNoteRef(p.id) });
      }
      // نسخة الإدارة: بريد مستقل كما كان، أو سطر في الملخص اليومي عبر «التوجيه» حين يُفعَّل (طابور القرار، المرحلة ب)
      if (CONFIG.alertEmail) await (await import('./decision-queue.ts')).initiativeTeamMail('capstone_end_pending', { subject, html: endPendingMail(null, p.full_name || 'مشارك', team), ref: `participant:${p.id}`, about: p.id });
      sent += 1;
    } catch (e) { console.error('capstone end pending:', (e as Error)?.message || e); skipped += 1; }
  }
  return { sent, skipped };
}
const SPONSOR_REMIND_COLS = 'participant_id, status, sponsor_status, sponsor_token_hash, sponsor_email, sponsor_name, sponsor_invited_at, sponsor_expires_at, sponsor_reminded_at, participants!inner(id, organization_id, full_name, is_demo, is_test, status)';
export async function sponsorReminders() {
  const { data, error } = await db.from('capstones').select(SPONSOR_REMIND_COLS).eq('status', 'accepted').eq('sponsor_status', 'pending').limit(500);
  if (error) throw error;
  const rows = (data || []) as any[];
  const now = Date.now();
  let reminded = 0, failed = 0;
  // مهلة الراعي من إعداد برنامج كل مشارك (sla_sponsor_days، المرحلة 4: المصدر الواحد مع عمود «ينتظر»)، فيُقرأ الإعداد
  // لمن قد يستحق بأطول مهلة ممكنة قبل الحكم، بقراءات معدودة للجميع (capstoneSettingsMany) لا قراءة لكل صف
  const maybe = rows.filter((x) => sponsorReminderDue(x, now, SLA_MAX_DAYS) && x.participants && !simulated(x.participants) && x.participants.status !== 'suspended' && x.sponsor_email);
  const cfgs = maybe.length ? await capstoneSettingsMany(maybe.map((x) => x.participants)).catch((e) => { console.error('sponsor reminder cfg:', (e as Error)?.message || e); return new Map<string, any>(); }) : new Map<string, any>();
  for (const c of maybe) {
    const p = c.participants;
    const cfg = cfgs.get(p.id) || await capstoneSettingsOf(p);
    if (!sponsorReminderDue(c, now, cfg.sla_sponsor_days)) continue;
    // تأييد الراعي مطفأ (قرار المالك 2026-12-02): لا تذكير، وتبقى الدعوة وسجلها كما هما
    if (!cfg.sponsor_endorsement) continue;
    try {
      const token = randomToken();
      const initiative = (await initiativeFor(c.participant_id)) || 'المبادرة';
      const html = sponsorReminderMail(c.sponsor_name || null, p.full_name || 'مشارك في برنامج القادة', initiative, `${CONFIG.appUrl}/sponsor?t=${encodeURIComponent(token)}`, c.sponsor_expires_at);
      // الرمز الجديد والتسجيل قبل البريد: إن فشل البريد عادت بصمة الرابط الأول وبقي التذكير مسجلًا فلا يتكرر
      must(await db.from('capstones').update({ sponsor_token_hash: await hash(token), sponsor_reminded_at: new Date().toISOString() }).eq('participant_id', c.participant_id));
      try {
        await sendMail(c.sponsor_email, `تذكير بطلب تأييد مبادرة «${initiative}»`, html, [], { category: 'request', ref: `participant:${c.participant_id}` });
      } catch (e) {
        // لم يصل الرمز الجديد: تعود بصمة الرابط الأول فيبقى صالحًا، والتذكير يبقى مسجلًا فلا يتكرر
        await db.from('capstones').update({ sponsor_token_hash: c.sponsor_token_hash }).eq('participant_id', c.participant_id);
        throw e;
      }
      reminded += 1;
    } catch (e) {
      console.error('sponsor reminder:', (e as Error)?.message || e);
      failed += 1;
    }
  }
  const expired = rows.filter((x) => sponsorState(x, now) === 'expired' && !simulated(x.participants) && !x.participants?.is_test).length;
  return { reminded, failed, expired };
}

// as: من قبل الوثيقة فعلًا (doerKind)، يُذكر في بريد الاعتماد بالدور وحده. بلا قيمة يُقرأ من التدقيق (decidersOf)
// قرار تفاؤلي (تصور صفحة المبادرات، المرحلة 1أ): الاعتماد يُكتب بشرط «مقيَّمة»، فإن سبقه قرار آخر أعاد { skipped: 'stale' } قبل
// اللقطة والنسخة والنقاط والبريد، فلا يُمنح الاعتماد ولا يُبلَّغ مرتين. والمستدعي يقرر: الإدارة 409، والمجدول تخطٍّ صامت، والراعي رسالته
// الشاشتان (الإدارة والخبير) تعيدان التحميل بنفسيهما عند 'stale'، فلا يُطلب من المستخدم تحديث الصفحة
export const STALE_DECISION_AR = 'قرر غيرك للتو، فعرضنا القرار الحالي';
const staleFail = () => new Fail(STALE_DECISION_AR, 409, 'stale');
// مصدر الاعتماد (المرحلة 5، قرار المالك 4): الصفة والطريقة تُكتبان مع الاعتماد نفسه في عمودي approved_role وapproval_method،
// المصدر الواحد لهما من الآن (approved_by يبقى من اعتمد). ترحيل 20261204150000 مطبّق على الإنتاج (2026-12-04)، فلا كتابة بدونهما
export type ApprovalMethod = 'single' | 'bulk' | 'auto' | 'sponsor';
export type ApprovalProv = { method: ApprovalMethod; role: string };
export const approvalRoleOf = (by: string, as?: string) => (by === 'system' ? 'system' : String(by).startsWith('sponsor:') ? 'sponsor' : as ? doerKind(as) : 'admin');
async function approve(p: any, by: string, waived: string | null = null, as?: string, prov?: ApprovalProv): Promise<{ skipped?: 'stale' }> {
  // باب الاعتماد الواحد: من أي طريق جاء (الجملة والمعلّق ودون الراعي)، لا يعتمد أحد عمله
  if (by !== 'system' && !by.startsWith('sponsor:')) await refuseOwn(by, p.id);
  const now = new Date().toISOString();
  const base = { status: 'approved', approved_at: now, approved_by: by, sponsor_waived: waived, updated_at: now };
  const role = prov?.role || approvalRoleOf(by, as);
  const method: ApprovalMethod = prov?.method || (by === 'system' ? 'auto' : String(by).startsWith('sponsor:') ? 'sponsor' : 'single');
  // ما يُرد إليه الصف إن تعذّر إكمال الاعتماد (DB-N03): قيمة الإعفاء قبل الكتابة
  const { data: prior } = await db.from('capstones').select('sponsor_waived').eq('participant_id', p.id).maybeSingle();
  const write = (v: Record<string, unknown>) => db.from('capstones').update(v).eq('participant_id', p.id).eq('status', 'accepted').select('participant_id');
  // اللقطة تُصفَّر مع الحالة (DB-N04): لقطة باقية من اعتماد سابق كانت تُبقى بصمت، فيُعتمد الصف بلقطة قديمة بلا نقاط ولا نسخة
  const res: any = await write({ ...base, approved_role: role, approval_method: method, snapshot: null });
  const hit = must(res) as any[] | null;
  if (!hit?.length) return { skipped: 'stale' };
  // الاعتماد ذري (تصور قرار الشهادة، المرحلة 1، DB-N03): الحالة واللقطة والنقاط معًا أو لا شيء. أي تعذّر بعد كتابة الحالة
  // يردها «مقيَّمة» بلا لقطة بشرط أنها ما زالت معتمدة بالوقت نفسه (كتابتنا نحن)، ثم يُرمى الخطأ فيعيد المستدعي المحاولة. وما علق قبل هذا
  // الإصلاح (أو تعذّر رده) يكمله المجدول (repairHalfApproved)
  try {
    await completeApproval(p, by, now);
  } catch (e) {
    const back = await db.from('capstones').update({ status: 'accepted', approved_at: null, approved_by: null, approved_role: null, approval_method: null, snapshot: null, sponsor_waived: (prior as any)?.sponsor_waived ?? null, updated_at: new Date().toISOString() })
      .eq('participant_id', p.id).eq('status', 'approved').eq('approved_at', now).select('participant_id');
    if (back.error) console.error('capstone approve rollback:', p.id, back.error.message || back.error);
    throw e;
  }
  const initiative = await initiativeFor(p.id);
  const kind = as ?? (await decidersOf(DECISION_ACTIONS, [p.id]))[p.id];
  mailLater(sendMail(p.email, 'اعتُمدت وثيقة مبادرتك', reviewMail(p.full_name, `وثيقة مبادرة «${initiative || 'مبادرتك'}»`, false, null, undefined, null, kind), [], { category: 'journey', topic: 'capstone-approved' }), 'capstone mail');
  return {};
}

// توابع الاعتماد الملزمة: اللقطة (مشروطة بأن الصف معتمد بالوقت نفسه بلا لقطة)، ثم النقاط (تعذّرها غير التكرار خطأ لا يُبتلع)،
// ثم النسخة (متسامحة كما كانت قبل ترحيلها). يرمي عند أي تعذّر
async function completeApproval(p: any, by: string, approvedAt: string) {
  // لقطة السجل بعد الاعتماد، بمعيار المستشار
  const snapshot = await docFor(p, 'admin');
  // الإصدار: المحتوى النظيف للوثيقة المؤسسية وبصمتها يُجمَّدان مع شعار الجهة ولونها (meta.org)، فلا يغيّرها تعديل لاحق ولا تحسين لقواعد الجودة
  (snapshot as any).issued = freezeIssued(snapshot);
  // خط أساس المنافع يُثبَّت في الكتابة نفسها وبالشرط نفسه (قرار المالك 2026-12-06)، فلا يُكتب مرتين ولا يسبق اللقطة.
  // قبل ترحيل 20261206140000 لا عمود، فتُعاد الكتابة بلاه (missingColumn) ويبقى الاعتماد كما كان
  const pinWrite = (v: Record<string, unknown>) => db.from('capstones').update(v).eq('participant_id', p.id).eq('status', 'approved').eq('approved_at', approvedAt).is('snapshot', null).select('participant_id');
  let pinned: any = await pinWrite({ snapshot, benefit_plan: pinBenefitPlan(snapshot, approvedAt) });
  if (pinned.error && missingColumn(pinned.error)) pinned = await pinWrite({ snapshot });
  const snap = must(pinned) as any[] | null;
  if (!snap?.length) {
    // سبقنا مُكمِل آخر (المجدول أثناء اعتماد حي). الوقت يُقارن قيمةً لا نصًّا (القاعدة تعيده بـ +00:00 والشفرة بـ Z): إن كان الصف ما زال معتمدًا بوقتنا وله لقطة فالاعتماد اكتمل، فلا رمي ولا رد
    const { data: now } = await db.from('capstones').select('status, approved_at, snapshot').eq('participant_id', p.id).maybeSingle();
    if ((now as any)?.status === 'approved' && Date.parse((now as any)?.approved_at) === Date.parse(approvedAt) && (now as any)?.snapshot) return;
    throw new Fail(STALE_DECISION_AR, 409, 'stale');
  }
  const initiative = await initiativeFor(p.id);
  const { error } = await db.from('points_ledger').insert({ participant_id: p.id, source: 'capstone', ref_id: p.id, points: APPROVAL_POINTS, note: `اعتماد وثيقة المبادرة: ${initiative || ''}`.trim() });
  if (error && (error as any).code !== '23505') throw new Error(`capstone approve points: ${error.message || error}`);
  await recordVersion(p.id, 'approve', versionSnapshot(snapshot), by, issuedFingerprint(snapshot));
}

/** إصلاح ما علق (DB-N03): وثيقة «معتمدة» بلا لقطة من عطل سابق تُكمَل توابعها (لقطة ونقاط ونسخة) بمن اعتمدها، من المجدول الأسبوعي.
 *  بلا بريد: لا يُعرف أوصل أم لا، والوثيقة ظاهرة للمشارك معتمدة. تعذّر واحدة لا يوقف البقية */
export async function repairHalfApproved() {
  const rows = (must(await db.from('capstones').select('participant_id, approved_by, approved_at, participants!inner(*)').eq('status', 'approved').is('snapshot', null)
    // اعتماد حي يُكمل نفسه في ثوانٍ: لا يُزاحَم (ما أُكمل يعود بلا رمي، لكن هذا يجنّب السباق أصلًا)
    .lt('approved_at', new Date(Date.now() - 10 * 60_000).toISOString()).limit(200)) as any[]) ?? [];
  let repaired = 0, failed = 0;
  for (const r of rows) {
    const p = r.participants;
    if (!p || !r.approved_at) continue;
    try {
      await completeApproval(p, r.approved_by || 'system', r.approved_at);
      await audit('system', null, 'capstone.approve-repair', 'capstones', p.id, { snapshot: null }, { snapshot: 'built' });
      repaired += 1;
    } catch (e) { console.error('capstone approve repair:', p.id, (e as Error)?.message || e); failed += 1; }
  }
  return { repaired, failed };
}

// هل استُعملت جولة ما بعد إعادة الراعي؟ إعادة من المستشار مسجلة بنوع sponsor_round بعد قرار الراعي الأخير (سجل التدقيق، بلا ترحيل)
async function sponsorRoundUsed(participantId: string, c: any) {
  if (c?.sponsor_status !== 'declined' || !c?.sponsor_at) return false;
  const { count, error } = await db.from('audit_log').select('id', { count: 'exact', head: true })
    .eq('action', 'capstone.return').eq('entity_id', participantId).eq('after->>kind', 'sponsor_round').gte('created_at', c.sponsor_at);
  if (error) throw new Fail('تعذّر قراءة سجل المراجعة الآن، حاول بعد قليل', 503, 'busy');
  return (count || 0) > 0;
}

// قبول الوثيقة يحسم بطاقتها (دفعة with_document): البطاقة المسلَّمة التي لم تُراجَع قُرئت مع الوثيقة وقُبلت بقبولها، فتُغلق بالقرار
// نفسه وباسم المراجع نفسه. كانت تبقى «بانتظار الاعتماد» إلى الأبد: في صندوق الإدارة وعدّاد التأخر والملخص اليومي كل يوم،
// وزر إعادتها قائم على وثيقة مقفلة. بلا بريد ولا نقاط (بريد اعتماد الوثيقة يكفي المشارك)، وبسطر تدقيق submission.review
// كأي اعتماد (منه «من قرر») موسوم with_document. شرط status في التحديث يمنع الكتابة فوق قرار سبق في اللحظة نفسها.
// تعذّرها لا يرد القبول المحفوظ: تبقى البطاقة للاعتماد اليدوي، وإعادتها وحدها مرفوضة (reviewSubmissionBy في admin.ts)
export const CARD_SETTLED_WITH_DOC = 'with_document';
export async function settleCardWithDocument(participantId: string, reviewer: string, actor: 'admin' | 'system', by: string, now: string) {
  const { data, error } = await db.from('model_submissions').select('id, model_id, learning_models!inner(key)')
    .eq('participant_id', participantId).eq('status', 'submitted').eq('learning_models.key', CHARTER_KEY);
  if (error) throw new Error(`card settle: ${error.message || error}`);
  const { gateNoteRef } = await import('./model-digest.ts');
  let settled = 0;
  for (const s of ((data || []) as any[]).filter((r) => r.learning_models?.key === CHARTER_KEY)) {
    const up = await db.from('model_submissions').update({ status: 'reviewed', reviewed_at: now, reviewed_by: reviewer }).eq('id', s.id).eq('status', 'submitted').select('id');
    if (up.error) throw new Error(`card settle: ${up.error.message || up.error}`);
    if (!(up.data || []).length) continue;
    settled += 1;
    // كأي قرار على البطاقة: ينتهي إسناد الفريق ويُغلق «ينتظرك» في صندوق المستشار. قبل ترحيل review_owner لا عمود فيُتجاهل الخطأ
    await db.from('model_submissions').update({ review_owner: null }).eq('id', s.id).not('review_owner', 'is', null).then(() => null, () => null);
    await resolveNotes(gateNoteRef(participantId, s.model_id));
    await audit(actor, reviewer, 'submission.review', 'model_submissions', s.id, null, { status: 'reviewed', as: by, via: CARD_SETTLED_WITH_DOC });
  }
  // اعتماد البطاقة بداية التأهيل: خط الأساس مرة واحدة (المرحلة الأولى). وُجد غالبًا من التسليم الأول، فلا شيء حينها
  if (settled) await freezeBaseline(participantId, { origin: 'auto', by: reviewer });
  // البطاقة حُسمت مع الوثيقة: لا يبقى للمشارك «بانتظار إكمالها»
  if (settled) await resolveNotes(cardPendingRef(participantId));
  return settled;
}

// actor: 'admin' من اللوحة، و'system' من بوابة الخبير (xp.capstone-review بعد التحقق أنه المستشار الفعلي)، فيُسجَّل من أي باب قيّم.
// as: صفة من قرر (advisor | supervisor | admin) تُكتب في التدقيق، ومنها عنوان البريد وبريد الراعي وسبب الإعفاء و«من قرر»
// lean (بوابة الخبير والمشرف، ملاحظة الخبير N1): الرد فور تمام القرار وسجله بحالته وحدها، بلا بناء حمولة الإدارة كاملة
// (adminGet: بناء الوثيقة والتذكرة والمسار وعشرات القراءات) التي لا يقرؤها المتصل. كانت تُنتظر بعد الكتابة فيبلغ الرد حد
// 150 ثانية والقرار محفوظ، فيرى الخبير «تعذّر الاتصال». ومعه: القرار نفسه من صاحبه على وثيقة حُسمت به يُرد «محفوظ من قبل»
// (already) بلا تكرار سجل ولا بريد ولا تقييم، وقرار غيره أو قرار مختلف يُرد stale فيُعرض القائم بدل خطأ عارٍ
type ReviewOpts = { lean?: boolean };
const DECIDED_AS: Record<string, string[]> = { return: ['returned'], request: ['returned'], accept: ['accepted', 'approved'] };
/** القرار المطلوب هو ما حُسمت به الوثيقة ومن الشخص نفسه: إعادة إرسال لا قرار جديد @param {any} c @param {Body} b @param {string} email */
export const sameDecision = (c: any, b: Body, email: string) =>
  !!c && !!email && String(c.reviewed_by || '').toLowerCase() === String(email).toLowerCase() && (DECIDED_AS[String(b.decision)] || []).includes(c.status);
// خسر القرار سباق الكتابة المشروطة (status = submitted): إن كان الفائز هو القرار نفسه من صاحبه (الإرسال الأول ما زال يعمل حين وصلت
// إعادته بعد مهلة العميل، والطلب الأول هو من كتب) فالرد «محفوظ من قبل» لا stale يوهم أن غيره قرر. وإلا stale كما كان
async function raceLost(participantId: string, b: Body, email: string, opts: ReviewOpts): Promise<any> {
  // سُحبت وأُرسلت من جديد بين القراءة والكتابة: نسخة أحدث لا قرار غيره
  const seen = seenOf(b);
  if (seen) {
    const { data: now } = await db.from('capstones').select('status, submitted_at').eq('participant_id', participantId).maybeSingle();
    if ((now as any)?.status === 'submitted' && (now as any).submitted_at !== seen) throw staleSeen();
  }
  if (opts.lean) {
    const { data: now } = await db.from('capstones').select('status, reviewed_by, reviewed_at').eq('participant_id', participantId).maybeSingle();
    if (sameDecision(now, b, email)) return { lean: true, already: true, capstone: { status: (now as any).status, reviewed_at: (now as any).reviewed_at || null }, warning: null };
  }
  throw staleFail();
}
async function leanOut(participantId: string, warning: string | null = null) {
  const { data } = await db.from('capstones').select('status, reviewed_at').eq('participant_id', participantId).maybeSingle();
  return { lean: true, capstone: { status: (data as any)?.status || null, reviewed_at: (data as any)?.reviewed_at || null }, warning };
}
export async function adminReview(a: Admin, b: Body, actor: 'admin' | 'system' = 'admin', as: string = actor === 'admin' ? 'admin' : 'advisor', opts: ReviewOpts = {}) {
  const by = doerKind(as);
  const p = await participantRow(b.participant_id);
  // لا يراجع أحد عمل نفسه، خبيرًا كان أو مديرًا (own-work.ts)
  await refuseOwn(a.email, p.id);
  const { data: c } = await db.from('capstones').select('*').eq('participant_id', p.id).maybeSingle();
  if (c?.status !== 'submitted') {
    if (opts.lean && sameDecision(c, b, a.email)) return { lean: true, already: true, capstone: { status: c.status, reviewed_at: c.reviewed_at || null }, warning: null };
    if (opts.lean && c && ['returned', 'accepted', 'approved'].includes(c.status)) throw staleFail();
    throw new Fail('الوثيقة ليست بانتظار المراجعة', 409);
  }
  // الإرسال الذي قُرئ نفسه (submitted_at)، والشرط نفسه في الكتابتين
  const seen = seenOf(b);
  if (seen && seen !== c.submitted_at) throw staleSeen();
  const asRead = (q: any) => (seen ? q.eq('submitted_at', seen) : q);
  const note = String(b.note || '').trim().slice(0, 3000) || null;
  const now = new Date().toISOString();
  // طلب التعديل (المرحلة الثانية): إعادة بالمسار نفسه ومعها نطاق وموعد. يُتحقق منه كله قبل أي كتابة
  let request: any = null;
  if (b.decision === 'request') {
    const st = await build(p);
    if (st.cfg?.change_requests !== true) throw new Fail(CHANGE_REQUEST_AR.disabled, 409, 'change_requests_off');
    try { request = { ...cleanChangeRequest(b, requestChapters(st.sections).map((x) => x.key), todayUtc()), source: REQUEST_SOURCE(by) }; }
    catch (e) { throw new Fail((e as Error).message, 400, 'change_request'); }
    if (!String(b.note || '').trim()) throw new Fail(CHANGE_REQUEST_AR.reasonRequired, 400, 'note');
  }
  if (b.decision === 'return' || request) {
    // جولة ما بعد إعادة الراعي لا تُحسب من التحسين المتاح، والإعادة الاستثنائية بعد الاستنفاد بسبب مكتوب (returnKind)
    const used = await sponsorRoundUsed(p.id, c);
    const cfg = await capstoneSettingsOf(p);
    const kind = returnKind({ revisions: c.revisions, sponsor_status: c.sponsor_status, sponsor_round_used: used, exceptional: b.exceptional }, cfg);
    if (b.exceptional === true && kind !== 'exceptional' && kind !== 'exhausted') throw new Fail('الإعادة الاستثنائية لما بعد استنفاد التحسين وحده، والإعادة المتاحة الآن ليست استثنائية', 409, 'exceptional');
    if (kind === 'exhausted') throw new Fail(`استُنفد التحسين المتاح (${cfg.max_revisions}). قيّم الوثيقة بمعيارها، أو أعدها إعادة استثنائية بسبب مكتوب`, 409, 'revisions');
    if (!note) throw new Fail('اكتب للمشارك ما الذي يحسّنه');
    const why = String(b.exceptional_reason || '').trim().slice(0, 500);
    if (kind === 'exceptional' && why.length < 10) throw new Fail('اكتب سبب الإعادة الاستثنائية (عشرة أحرف على الأقل)', 400, 'exceptional_reason');
    const notes = Object.fromEntries(Object.entries(b.notes || {}).map(([k, v]) => [k, String(v || '').trim().slice(0, 1500)]).filter(([, v]) => v));
    const revisions = (c.revisions || 0) + (kind === 'counted' ? 1 : 0);
    // بشرط «مقدَّمة»: قرار سبقه بين القراءة والكتابة يُرد 409 stale ولا يُطمس
    const hit = must(await asRead(db.from('capstones').update({ status: 'returned', review_note: note, notes, revisions, reviewed_by: a.email, reviewed_at: now, updated_at: now })
      .eq('participant_id', p.id).eq('status', 'submitted')).select('participant_id')) as any[] | null;
    if (!hit?.length) return raceLost(p.id, b, a.email, opts);
    await resolveNotes(capstoneNoteRef(p.id));
    // الطلب مربوط بنسخة الإرسال التي قُيّمت. تعذّر حفظه بعد الإعادة لا يردها: تبقى الوثيقة كلها مفتوحة ويُقال للمراجع
    let requestId: string | null = null, requestWarning: string | null = null;
    if (request) {
      try {
        const { data: last } = await db.from('capstone_versions').select('id').eq('participant_id', p.id).neq('kind', 'baseline').order('version', { ascending: false }).limit(1);
        requestId = await openRequest(p.id, a.email, request, note as string, ((last as any[]) || [])[0]?.id || null);
      } catch (e) { console.error('capstone change request:', (e as any)?.message || e); requestWarning = CHANGE_REQUEST_AR.saveFailed; }
    }
    // طلب التعديل يُسجَّل في التدقيق إعادةً كما هو (capstone.return)، فيبقى «من قرر» والمسار كما كانا، ومعه نطاقه وموعده
    await audit(actor, a.email, 'capstone.return', 'capstones', p.id, null, { revisions, kind, as: by, method: 'single', role: by, ...(kind === 'exceptional' ? { reason: why } : {}),
      ...(request ? { request: { id: requestId, scope: request.scope, chapters: request.chapters, due_date: request.due_date, source: request.source } } : {}) });
    await recordAssessment(p, { kind: 'expert', decision: request && requestId ? 'request' : 'return', notes, note, by: a.email, as: by, rubricDef: cfg });
    // بريد الإعادة نفسه، ومعه سطر الموعد حين يُطلب التعديل بموعد
    const dueLine = request && requestId ? dueLineAr(dateAr(request.due_date)) : null;
    // البريد نفسه يكتب في صندوق المشارك عنصر «ينتظرك» بمهلة إعادة التقديم، يُغلقه تقديمه (participant-waiting.js، submit)
    const until = docResubmitUntil({ request: request && requestId ? request : null, resubmission: (c.doc_options as any)?.review?.resubmission,
      projectUntil: (await projectFinalOf(p, 'returned')).resubmit_until, fallback: actionDeadline() });
    mailLater(sendMail(p.email, `ملاحظات ${doerAr(by)} على وثيقة مبادرتك`, reviewMail(p.full_name, 'وثيقة مبادرتك', true, note, undefined, dueLine, by), [], { category: 'journey', topic: 'capstone-notes', noteRef: docReturnRef(p.id), actionUntil: until }), 'capstone mail');
    const out: any = opts.lean ? await leanOut(p.id) : await adminGet({ participant_id: p.id }, a);
    return requestWarning ? { ...out, warning: requestWarning } : out;
  }
  if (b.decision !== 'accept') throw new Fail('قرار غير صالح');
  const acceptCfg = await capstoneSettingsOf(p);
  const rubricDef = acceptCfg;
  // تأييد الراعي مطفأ (قرار المالك 2026-12-02، الافتراض): القبول يعتمد بقرار المستشار أو الخبير وحده، فلا يُقرأ بريد راعٍ ولا يُطلب سبب
  const endorse = acceptCfg.sponsor_endorsement === true;
  let rubric;
  try { rubric = cleanRubric(b.scores, b.notes, rubricDef); } catch (e) { throw new Fail((e as Error).message); }
  // الرأي الآلي (المرحلة الثالثة): ما اختلف فيه الخبير عنه بمستويين أو أكثر يلزمه سطر سبب، قبل أي كتابة. بلا رأي: null والقبول كما كان
  const aiReviewed = await (await import('./capstone-ai.ts')).aiReviewForAccept(p, rubric.scores as Record<string, number>, b.ai_reasons, effectiveRubric(rubricDef, (await levelsOf(p.id)).levels), b.ai_first);
  // ما يمنع إتمام القبول يُفحص قبل أي كتابة. كان بريد الراعي يُفحص بعد حفظ القبول والدرجة، فتبقى الشاشة
  // على «بانتظار مراجعتك» والوثيقة مقبولة، ولا تصح «الإعادة للتحسين» التي تنصح بها الرسالة (التدقيق 2026-11-11)
  let waive = endorse ? String(b.waive_sponsor || '').trim().slice(0, 500) : '';
  if (waive && waive.length < 10) throw new Fail('اكتب سبب الاعتماد دون تأييد الراعي');
  const st = waive || !endorse ? null : await build(p);
  const charter = st?.charter || null;
  // المبادرة قد تكون افتراضية والراعي توضيح لا شرط (قرار المالك 2026-11-14): بلا بريد راعٍ فعلي يعتمدها قبول المستشار
  // وحده، بسبب ثابت يُسجَّل، ولا يُطلب منه أن يكتب سببًا لكل وثيقة. وبريد المشارك نفسه ليس راعيًا (تصور المرحلة 1، البند 2)
  if (endorse && !waive && st && isSelfSponsor(charter, st.own)) waive = sponsorSelfWaiverAr(by);
  if (endorse && !waive && !sponsorEmailFrom(charter, st?.own || [])) waive = noSponsorWaiverAr(by);
  const { levels } = await levelsOf(p.id);
  const key = trackKey(levels);
  const { data: t } = key ? await db.from('tracks').select('priority_dimension').eq('key', key).maybeSingle() : { data: null };
  const priority = await participantPriority(p.id, levels, (t as any)?.priority_dimension || null);
  const score = rubricScore(rubric.scores, rubricPriority(levels, priority), rubricDef);
  // الرأي الثاني عند الاستثناء (المرحلة الرابعة): محفزا القبول (اختلاف الرأي الآلي بمستويين فأكثر، والدرجة على حافة العتبة) يُبقيان
  // الاعتماد حتى تقرر الإدارة، في برنامج فعّله وخارج مسار تأييد الراعي. المحفز لا يقرر شيئًا ولا يغيّر الدرجة
  // وحد المعيار (P-04، م8): الرسوب بالحد وحده محفز floor حيث القاعدة نافذة (acceptCfg.pass_floor) ولو أُطفئ المفتاح، وفي مسار تأييد الراعي أيضًا.
  // الحكم كله في capstone-second-floor.js acceptSecond من pass.js وحدها
  const prevReview = (c as any)?.doc_options?.review || {};
  const plan = acceptSecond({ cfg: acceptCfg, endorse, aiReview: aiReviewed, score, scores: rubric.scores, prev: prevReview.second || null, at: now });
  const triggers = plan.triggers;
  // مسار تأييد الراعي (sponsorAcceptStep): العلامة المعلقة السابقة تُطوى، وfloor يُبقي. الكتابة قبل التنازل أو الدعوة
  let sp: ReturnType<typeof sponsorAcceptStep> = null;
  const sponsorStepWrite = async (x: NonNullable<typeof sp>) => {
    if (x.settle) await import('./capstone-second.ts').then((S) => S.settleSecondRows(p.id, null, a.email)).catch(() => null);
    must(await db.from('capstones').update({ doc_options: x.doc_options }).eq('participant_id', p.id));
    return x;
  };
  const hit = must(await asRead(db.from('capstones').update({
    status: 'accepted', scores: rubric.scores, notes: rubric.notes, review_note: note, score, reviewed_by: a.email, reviewed_at: now, updated_at: now,
  }).eq('participant_id', p.id).eq('status', 'submitted')).select('participant_id')) as any[] | null;
  if (!hit?.length) return raceLost(p.id, b, a.email, opts);
  await resolveNotes(capstoneNoteRef(p.id));
  // المعيار المطبَّق يُحفظ مع الدرجة: مراسي كل بعد بمستوى المشارك في إطاره يوم التقييم، ووزن إطار الأولوية.
  // فالدرجة تُقرأ لاحقًا بمعيارها ولو تغيّر مستواه بعدها (تحليل نماذج القياس §4.6)
  await audit(actor, a.email, 'capstone.accept', 'capstones', p.id, null, { score, min_level: plan.min_level, as: by, method: 'single', role: by, standard: { levels, weighted: rubricPriority(levels, priority) } });
  // سجل التقييمات قبل الاعتماد: الصف يُربط بنسخة الإرسال التي قُيّمت، لا بنسخة الاعتماد التي تليه
  await recordAssessment(p, { kind: 'expert', decision: 'accept', scores: rubric.scores, notes: rubric.notes, note, score, by: a.email, as: by,
    standard: { rubric: effectiveRubric(rubricDef, levels), weighted: rubricPriority(levels, priority) }, aiReview: aiReviewed });
  // البطاقة المسلَّمة التي لم تُراجَع تُحسم بقبول وثيقتها (settleCardWithDocument)؛ تعذّره يُسجَّل ولا يرد القبول
  await settleCardWithDocument(p.id, a.email, actor, by, now).catch((e) => console.error('card settle:', (e as Error)?.message || e));
  if (!endorse) {
    // الوثيقة دون العتبة في الصيغة المركّبة ونافذة إعادة التقديم مفتوحة تبقى «مقيَّمة» حتى تنقضي (settleHeldAccepted)، وما سواها يُعتمد الآن
    const ctx = await rightsCtx(p);
    // علامة الرأي الثاني: محفزات هذا القبول تفتح دورة جديدة، وبلاها تُطوى علامة معلقة قديمة فلا تُبقي ما قُبل من جديد
    // والقبول الجديد دورة جديدة ولو أُطفئ المفتاح بعد علامة سابقة: المعلقة تُطوى (nextMark بلا محفزات)
    const { prevPending, mark } = plan;
    const review = mark ? { ...prevReview, second: mark } : prevReview;
    if (prevPending) await import('./capstone-second.ts').then((S) => S.settleSecondRows(p.id, null, a.email)).catch(() => null);
    const held = holdBeforeApproval({ ...c, status: 'accepted', score, scores: rubric.scores, reviewed_at: now }, review, acceptCfg, todayUtc(), ctx.formula, ctx.frozen);
    // العلامة المطوية تُحفظ قبل الاعتماد الفوري أيضًا، فلا تبقى «معلقة» على وثيقة معتمدة
    if (!held && mark !== (prevReview.second || null)) await mergeReview(p.id, (o) => ({ ...o, review: { ...(o.review || {}), second: mark } }));
    if (!held && (await approve(p, a.email, ADVISOR_APPROVAL_AR, by, { method: 'single', role: by })).skipped) throw staleFail();
    // علامة الإبقاء: المجدول الأسبوعي لا يعتمد إلا ما أبقاه هذا المسار، لا مقبولات سابقة (تلك لزر الإدارة بعد عرض العدد)
    else {
      const opts = (c as any)?.doc_options || {};
      must(await db.from('capstones').update({ doc_options: { ...opts, review: { ...review, held_at: now } } }).eq('participant_id', p.id));
      if (triggers.length) await audit(actor, a.email, 'capstone.second-eligible', 'capstones', p.id, null, { triggers, score });
    }
  } else if ((sp = sponsorAcceptStep(plan, prevReview, (c as any)?.doc_options, now)) && (await sponsorStepWrite(sp)).hold) {
    // مسار تأييد الراعي: floor يُبقي الوثيقة حتى تقرر الإدارة، فلا تنازل ولا دعوة الآن
    await audit(actor, a.email, 'capstone.second-eligible', 'capstones', p.id, null, { triggers, score });
  } else if (waive) { if ((await approve(p, a.email, waive, by, { method: 'single', role: by })).skipped) throw staleFail(); }
  else {
    try { await inviteSponsor(p, c, charter, by); }
    catch (e) {
      // القبول محفوظ، وتعذر الدعوة وحده (حد إعادة الإرسال أو البريد) لا يُعرض خطأً يُبقي الوثيقة كأنها لم تُقبل:
      // تعود الوثيقة بحالتها، فتظهر لوحة «تأييد الراعي» لإعادة الدعوة أو الاعتماد دون تأييد
      if (!(e instanceof Fail)) console.error('capstone sponsor invite:', e);
      const why = e instanceof Fail ? e.message : 'تعذّر إرسال طلب التأييد';
      const warning = `قُبلت الوثيقة ولم يُرسل طلب التأييد: ${why}`;
      return opts.lean ? leanOut(p.id, warning) : { ...(await adminGet({ participant_id: p.id }, a)), warning };
    }
  }
  return opts.lean ? leanOut(p.id) : adminGet({ participant_id: p.id }, a);
}

// ── اعتماد المقبولة المعلقة (قرار المالك 2026-12-02) ──
// المقبولة التي تنتظر راعيًا (pending أو expired) أو بلا راعٍ ونافذتها انقضت تُعتمد باستدعاء approve() نفسه، فتُجمَّد لقطتها
// وتُمنح نقاطها كأي اعتماد. تُستثنى ما دون العتبة ونافذة إعادة التقديم مفتوحة (holdBeforeApproval)، وما في برنامج أبقى تأييد الراعي.
// onlyHeld: ما أبقاه مسار القبول وحده (doc_options.review.held_at)، أيًّا كان sponsor_status (رفض راعٍ قديم لا يعلّقها)
export const heldByAccept = (c: any) => !!c?.doc_options?.review?.held_at;
// أعمدة الوثيقة التي يلزمها الحكم والاعتماد وحدها، بلا اللقطة ولا المحتوى (المرحلة 5). المشارك كاملًا: approve() يبني منه اللقطة
export const PENDING_ACCEPTED_COLS = 'participant_id, status, score, scores, reviewed_at, reviewed_by, sponsor_status, sponsor_waived, doc_options, participants!inner(*)';
const PENDING_PAGE = 1000;
// المقبولة كلها بصفحات من 1000 حتى تنفد (لا قص صامت)، والإعداد والصيغة والتجميد بقراءات معدودة للجميع لا لكل صف
// (capstoneSettingsMany يحفظ الإعداد لكل نسخة برنامج محلولة، وcohortsMany للصيغة، وfinal_evaluations بالمعرّفات).
// ids: حصر في معرّفات بعينها (الإجراء الجماعي)
export async function pendingAccepted(onlyHeld = false, ids: string[] | null = null) {
  const rows: any[] = [];
  const pageOf = async (q: () => any) => {
    for (let from = 0; ; from += PENDING_PAGE) {
      const got = (must(await q().order('participant_id').range(from, from + PENDING_PAGE - 1)) || []) as any[];
      rows.push(...got);
      if (got.length < PENDING_PAGE) return;
    }
  };
  if (ids) { for (let i = 0; i < ids.length; i += 200) { const part = ids.slice(i, i + 200); await pageOf(() => db.from('capstones').select(PENDING_ACCEPTED_COLS).eq('status', 'accepted').in('participant_id', part)); } }
  else await pageOf(() => db.from('capstones').select(PENDING_ACCEPTED_COLS).eq('status', 'accepted'));
  const list = rows.filter((c) => c.participants && (!onlyHeld || heldByAccept(c)));
  const out: { c: any; p: any; held: boolean; why: string | null; cfg: any; ctx: any }[] = [];
  if (!list.length) return out;
  const people = list.map((c) => c.participants);
  const cohorts = await cohortsMany(people);
  const cfgs = await capstoneSettingsMany(people, cohorts);
  const frozen = new Set<string>();
  let fzFail = false;
  for (let i = 0; i < people.length; i += 200) {
    const { data, error } = await db.from('final_evaluations').select('participant_id, program_id, status, decided_at').in('participant_id', people.slice(i, i + 200).map((p) => p.id)).in('status', ['pending', 'approved']);
    if (error) { console.error('final frozen:', error); fzFail = true; break; }
    for (const x of await currentFinals((data || []) as any[])) frozen.add(x.participant_id);
  }
  for (const c of list) {
    const p = c.participants;
    const cfg = cfgs.get(p.id);
    if (!cfg || cfg.sponsor_endorsement) continue;
    // تعذّر قراءة التجميد يُعدّ مجمدًا كما في finalFrozenOf
    const ctx = { formula: passFormulaOf(cohorts.get(p.id)), frozen: fzFail || frozen.has(p.id) };
    const why = holdReason(c, c.doc_options?.review, cfg, todayUtc(), ctx.formula, ctx.frozen);
    out.push({ c, p, held: why !== null, why, cfg, ctx });
  }
  return out;
}
/** زر الإدارة: dry يعرض العدد قبل التنفيذ، والتنفيذ سطر تدقيق capstone.approve-pending لكل وثيقة.
 * ما في نافذة التظلم وحدها (appeal_window) مستثنى افتراضيًا، وللإدارة اعتماده بتأكيد صريح (include_appeal_window) بعد عرض عدده */
export async function adminApprovePending(a: Admin, b: Body) {
  const all = await pendingAccepted();
  const inWindow = all.filter((x) => x.why === 'appeal_window');
  const ready = all.filter((x) => !x.held || (b.include_appeal_window === true && x.why === 'appeal_window'));
  if (b.dry !== false) return { success: true, count: all.filter((x) => !x.held).length, held: all.filter((x) => x.held).length, appeal_window: inWindow.length, second: all.filter((x) => x.why === 'second_opinion').length };
  let approved = 0;
  const failed: { id: string; name: string | null; error: string }[] = [];
  for (const { c, p, cfg, ctx } of ready) {
    // تعذّر وثيقة واحدة لا يوقف البقية: تُذكر في قائمة التعذر بسببها (المرحلة 5)
    try {
      // شرط الحالة والسبب: لا يُعتمد ما تغيّر بين العدّ والتنفيذ (تظلم أو إعادة تقديم فُتحا بينهما)
      const { data: cur } = await db.from('capstones').select('status, score, scores, reviewed_at, doc_options').eq('participant_id', p.id).maybeSingle();
      if ((cur as any)?.status !== 'accepted') continue;
      const nowWhy = holdReason(cur, (cur as any).doc_options?.review, cfg, todayUtc(), ctx.formula, ctx.frozen);
      if (nowWhy !== null && !(nowWhy === 'appeal_window' && b.include_appeal_window === true)) continue;
      // سبقه قرار آخر بين العدّ والتنفيذ: يُتخطى في الدفعة ولا يوقف البقية
      if ((await approve(p, a.email, ADVISOR_APPROVAL_AR, 'admin', { method: 'bulk', role: 'admin' })).skipped) continue;
      await audit('admin', a.email, 'capstone.approve-pending', 'capstones', p.id, { status: 'accepted', sponsor_status: c.sponsor_status || null }, { status: 'approved', reason: ADVISOR_APPROVAL_AR, method: 'bulk', role: 'admin' });
      approved += 1;
    } catch (e) {
      console.error('capstone approve pending:', p.id, (e as Error)?.message || e);
      failed.push({ id: p.id, name: p.full_name || null, error: e instanceof Fail ? e.message : 'تعذّر الاعتماد الآن' });
    }
  }
  return { success: true, approved, held: all.length - ready.length, ...(failed.length ? { failed } : {}) };
}
/** اعتماد مقبولة واحدة ضمن إجراء جماعي (capstone-bulk.ts، المرحلة 5): يُعاد حكم الإبقاء على الحال الآن قبل approve()، فما تغيّر
 *  بين المعاينة والتنفيذ (تظلم أو إعادة تقديم) يُرمى بسببه، وما سبقه قرار آخر 'stale'. الطريقة bulk والصفة صفة المنفذ */
export async function approveAccepted(p: any, by: { email: string; role: 'admin' | 'advisor' | 'deputy' }): Promise<'done' | 'stale'> {
  const [x] = await pendingAccepted(false, [p.id]);
  if (!x) return 'stale';
  if (x.held) throw new Fail('محجوزة الآن: مهلة إعادة التقديم أو التظلم مفتوحة', 409, 'held');
  return (await approve(x.p, by.email, ADVISOR_APPROVAL_AR, by.role, { method: 'bulk', role: by.role })).skipped ? 'stale' : 'done';
}
/** المجدول الأسبوعي: المقيَّمة دون العتبة (بلا راعٍ) تُعتمد بدرجتها حين تنقضي نافذة إعادة التقديم */
export async function settleHeldAccepted() {
  let approved = 0;
  for (const { c, p, held } of await pendingAccepted(true)) {
    if (held) continue;
    // تعذّر وثيقة واحدة لا يوقف البقية، ويبقى سببها في السجل
    // سبقه قرار آخر (stale): تخطٍّ صامت، لا خطأ في السجل ولا سطر تدقيق
    let r: { skipped?: 'stale' };
    try { r = await approve(p, 'system', ADVISOR_APPROVAL_AR, undefined, { method: 'auto', role: 'system' }); } catch (e) { console.error('capstone settle held:', p.id, (e as Error)?.message || e); continue; }
    if (r.skipped) continue;
    await audit('system', null, 'capstone.approve-held', 'capstones', p.id, { status: 'accepted', score: c.score ?? null }, { status: 'approved', reason: ADVISOR_APPROVAL_AR, method: 'auto', role: 'system' });
    approved += 1;
  }
  return { approved };
}

// علامة floor معلقة (P-04، م8): تُبقي مسار تأييد الراعي حتى تقرر الإدارة
const floorHeld = (review: any) => review?.second?.status === 'pending' && (review.second.triggers || []).includes('floor');
const SPONSOR_APPEAL_AR = 'على درجة الوثيقة تظلّم مفتوح. احسمه أولًا، ثم ادعُ الراعي أو اعتمدها دون تأييده';
export async function adminSponsor(a: Admin, b: Body) {
  const p = await participantRow(b.participant_id);
  const { data: c } = await db.from('capstones').select('*').eq('participant_id', p.id).maybeSingle();
  if (c?.status !== 'accepted') throw new Fail('التأييد يُطلب بعد قبول المستشار', 409);
  // إبقاء floor في مسار التأييد يُقرر أولًا، فلا يُعتمد ولا يُدعى الراعي قبله (علامات المفتاح لا تُكتب في هذا المسار)
  if (floorHeld((c as any)?.doc_options?.review)) throw new Fail(SECOND_AR.held, 409, 'second');
  // والدرجة المتظلَّم منها تُحسم قبل الدعوة وقبل الاعتماد دون تأييد (قرار المالك 2026-12-29)
  if (gradeWait(c)?.kind === 'appeal') throw new Fail(SPONSOR_APPEAL_AR, 409, 'appeal_open');
  const waive = String(b.waive || '').trim().slice(0, 500);
  if (b.waive !== undefined) {
    if (waive.length < 10) throw new Fail('اكتب سبب الاعتماد دون تأييد الراعي');
    if ((await approve(p, a.email, waive, 'admin', { method: 'single', role: 'admin' })).skipped) throw staleFail();
    await audit('admin', a.email, 'capstone.approve-waived', 'capstones', p.id, null, { reason: waive, method: 'single', role: 'admin' });
  } else {
    if (!(await capstoneSettingsOf(p)).sponsor_endorsement) throw new Fail('تأييد الراعي موقوف في إعداد البرنامج، فالاعتماد للمستشار أو الخبير', 409, 'sponsor_off');
    await inviteSponsor(p, c);
    await audit('admin', a.email, 'capstone.sponsor-invite', 'capstones', p.id, null, {});
  }
  return adminGet({ participant_id: p.id }, a);
}

// ── الراعي: رابط بريد بلا حساب ──
async function sponsorFrom(t: unknown) {
  const token = String(t || '');
  if (token.length < 20) throw new Fail('الرابط غير صالح', 400, 'invalid');
  const c = must(await db.from('capstones').select('*, participants(*)').eq('sponsor_token_hash', await hash(token)).maybeSingle()) as any;
  if (!c) throw new Fail('الرابط غير صالح أو استُبدل بدعوة أحدث', 404, 'invalid');
  // رابط قديم بعد اعتماد المبادرة دون تأييد (قرار المالك 2026-12-02): شكر لا خطأ
  if (c.status === 'approved' && c.sponsor_status !== 'endorsed') throw new Fail(SPONSOR_LINK_APPROVED_AR, 410, 'approved');
  if (sponsorState(c) === 'expired') throw new Fail(SPONSOR_LINK_EXPIRED_AR, 410, 'expired');
  // بعد القرار: اطلاع محدود المدة (4.5)
  if (c.sponsor_status !== 'pending' && !linkAfterDecisionOk(c.sponsor_at)) throw new Fail(LINK_CLOSED_AR, 410, 'closed');
  return c;
}

export async function sponsorGet(b: Body) {
  const c = await sponsorFrom(b.t);
  const out = {
    success: true, done: c.sponsor_status !== 'pending', decision: c.sponsor_status,
    // D18: الراعي لا يرى مستوى الوثيقة ولا مسارها إلا بموافقة المشارك
    sponsor: c.sponsor_name, doc: docLevelsFor(await recordFor(c.participants, 'sponsor'), orgShared(c.participants)),
    // من قبل الوثيقة فعلًا، بالدور وحده (doerAr في الشاشة)
    accepted_by: c.participants?.id ? doerKind((await decidersOf(DECISION_ACTIONS, [c.participants.id]))[c.participants.id]) : 'advisor',
  };
  return { ...out, pdf: await docTicket(`sponsor-${c.participants?.id || 'x'}`, out.doc) };
}

export async function sponsorSubmit(b: Body) {
  const c = await sponsorFrom(b.t);
  if (c.sponsor_status !== 'pending' || c.status !== 'accepted') throw new Fail('سُجّل قرارك من قبل، شكرًا لك', 409, 'done');
  // دعوة سابقة لوثيقة أبقاها الرأي الثاني: لا يعتمدها التأييد قبل قرار الإدارة
  if (floorHeld(c.doc_options?.review) && b.decision === 'endorse') throw new Fail('المبادرة قيد مراجعة فريق البرنامج الآن، شكرًا لك. سيصلك طلب التأييد من جديد إن لزم', 409, 'held');
  // درجتها متظلَّم منها: إعادتها تُسقط التظلّم من كل قائمة، وتأييدها يعتمدها على درجة لم تُحسم. ينتظر رده الحسم، ودعوته باقية
  if (gradeWait(c)?.kind === 'appeal') throw new Fail('المبادرة قيد مراجعة فريق البرنامج الآن، ولم يُسجَّل ردك. أعد إرساله من الرابط نفسه بعد أيام، شكرًا لك', 409, 'held');
  const p = c.participants;
  const note = String(b.note || '').trim().slice(0, 2000) || null;
  const now = new Date().toISOString();
  // دعوة قديمة أُرسلت إلى بريد المشارك نفسه قبل هذا الحارس: لا يؤيد نفسه، ويعتمد المستشار أو يعيد
  if (b.decision === 'endorse' && (await ownEmailsOf(p)).map((x) => normalizeEmail(x)).includes(normalizeEmail(c.sponsor_email))) {
    throw new Fail('لا يؤيد قائد المبادرة مبادرته. يعتمدها المستشار أو يعيدها لتصحيح بريد الراعي', 403, 'sponsor_self');
  }
  if (b.decision !== 'endorse' && b.decision !== 'decline') throw new Fail('قرار غير صالح');
  if (b.decision === 'decline' && !note) throw new Fail('اكتب للمشارك ما الذي يعدّله');
  // إشعار الخصوصية في الصفحة (تصور المرحلة 2، 2.1): القبول بالإرسال يُسجَّل قبل القرار، فلا قرار بلا موافقته
  await logConsent('sponsor', p.id, 'accept');
  if (b.decision === 'endorse') {
    // بشرط الحالة نفسها: قرار سبق الراعي (اعتماد دون تأييد أو إعادة) يُرد برسالته ولا يُكتب التأييد فوقه
    const hit = must(await db.from('capstones').update({ sponsor_status: 'endorsed', sponsor_note: note, sponsor_at: now, updated_at: now })
      .eq('participant_id', p.id).eq('status', 'accepted').eq('sponsor_status', 'pending').select('participant_id')) as any[] | null;
    const done = () => new Fail('سُجّل قرار في هذه المبادرة من قبل، شكرًا لك', 409, 'done');
    if (!hit?.length) throw done();
    if ((await approve(p, `sponsor:${c.sponsor_email}`, null, undefined, { method: 'sponsor', role: 'sponsor' })).skipped) {
      // سبق الاعتمادَ قرارٌ آخر بين الكتابتين: يُرجع التأييد إلى «بانتظار الراعي» فلا يبقى على مبادرة لم تُعتمد به
      must(await db.from('capstones').update({ sponsor_status: 'pending', sponsor_note: null, sponsor_at: null })
        .eq('participant_id', p.id).eq('sponsor_status', 'endorsed').eq('sponsor_at', now));
      throw done();
    }
  } else if (b.decision === 'decline') {
    if (!note) throw new Fail('اكتب للمشارك ما الذي يعدّله');
    // ملاحظة الراعي تعيد الوثيقة لصاحبها، ولا تُحسب من التحسين المتاح بعد المستشار
    // بشرط الحالة (DB-N04): رفض كُتب بلا شرط بعد اعتماد متزامن كان يعيد وثيقة معتمدة ويترك لقطتها عليها
    const hit = must(await db.from('capstones').update({ status: 'returned', sponsor_status: 'declined', sponsor_note: note, sponsor_at: now, updated_at: now })
      .eq('participant_id', p.id).eq('status', 'accepted').select('participant_id')) as any[] | null;
    if (!hit?.length) throw new Fail('سُجّل قرار في هذه المبادرة من قبل، شكرًا لك', 409, 'done');
    mailLater(sendMail(p.email, 'ملاحظات راعي مبادرتك', reviewMail(p.full_name, 'وثيقة مبادرتك (من الراعي)', true, note), [], { category: 'journey', topic: 'capstone-notes' }), 'capstone mail');
  } else throw new Fail('قرار غير صالح');
  await audit('system', c.sponsor_email, `capstone.sponsor-${b.decision}`, 'capstones', p.id, null, b.decision === 'endorse' ? { method: 'sponsor', role: 'sponsor' } : {});
  return { success: true, done: true, decision: b.decision === 'endorse' ? 'endorsed' : 'declined' };
}

// ── الجهة: محفظة مبادرات الدفعة ──
// المنسق يرى عناوين مبادرات جهته وحالتها، والوثيقة كاملة بعد اعتمادها فقط
// pre: أعمدة المبادرة المحسوبة سلفًا لمشاركي الجهة (orgInitiativeStatuses) إن حسبها المستدعي، فلا تُبنى الوثائق المعتمدة مرتين
// في الطلب الواحد (لوحة الجهة: السجل والإحصاء معًا). ما نقص منها يُحسب هنا بالقاعدة نفسها
export async function orgList(orgId: string, pre: Record<string, InitiativeCols> | null = null) {
  const people = must(await orgVisible(db.from('participants').select('id, full_name, work_scope').eq('organization_id', orgId))) as any[] ?? [];
  const ids = people.map((x) => x.id);
  if (!ids.length) return [];
  const [caps, charters, costs] = await Promise.all([
    db.from('capstones').select('participant_id, status, score, readiness, approved_at, snapshot, doc_options, submitted_at, reviewed_at, sponsor_status, sponsor_invited_at, sponsor_expires_at, updated_at').in('participant_id', ids),
    db.from('model_submissions').select('participant_id, answers, status, submitted_at, reviewed_at, review_owner, learning_models!inner(key)').eq('learning_models.key', CHARTER_KEY).in('participant_id', ids),
    db.from('model_submissions').select('participant_id, answers, learning_models!inner(key, fields)').eq('learning_models.key', 'cost-plan').in('participant_id', ids),
  ]);
  const cap = Object.fromEntries((caps.data || []).map((c: any) => [c.participant_id, c]));
  const ch = Object.fromEntries((charters.data || []).map((c: any) => [c.participant_id, c.answers || {}]));
  const cardRow = Object.fromEntries((charters.data || []).map((c: any) => [c.participant_id, c]));
  const co = Object.fromEntries((costs.data || []).map((c: any) => [c.participant_id, costSummary(c.learning_models, c.answers)]));
  const tr = await trackingFor(caps.data || []);
  // المرحلة من initiativeStageKey عبر initiativeStatusFor، المصدر نفسه لقائمة الإدارة وإحصاء الجهة (قرار المالك 2026-12-09):
  // كانت من capstoneStage وحدها، فيظهر صاحب البطاقة بلا صف «مسودة» للجهة و«البطاقة» للإدارة. واللون والتظلم من capstoneStage كما كانا
  const need = people.filter((x) => ch[x.id]?.title).map((x) => x.id);
  const missing = pre ? need.filter((id) => !(id in pre)) : need;
  const st = { ...(pre || {}), ...(missing.length ? await initiativeStatusFor(missing, { live: false }) : {}) };
  // عند من تقف المبادرة ومنذ متى (المرحلة 2 من صفحة الجهة، قرار المالك 2026-12-12): بالدوال نفسها التي تحسب بها قائمة الإدارة
  // (waitingSince وwaitingFor وcardWaitingFor) ومهل البرنامج نفسها (sponsorCfgFor)، فلا يختلف الرقم بين اللوحتين. الطرف دون اسمه
  const sla = await sponsorCfgFor((caps.data || []).filter((c: any) => need.includes(c.participant_id)), null, ['submitted', 'returned']).catch(() => new Map<string, any>());
  const now = Date.now();
  // بطاقة لم تُرسل: «البطاقة · مسودة» بلا اسم ولا هدف (قرار المالك 2026-12-21، coord_drafts)
  const hidden = await hiddenOrgCards(need, { cards: (charters.data || []).filter((c: any) => need.includes(c.participant_id)), caps: caps.data || [] });
  const prior = await priorOrgOf(need);
  return people.filter((x) => ch[x.id]?.title).map((x) => {
    if (prior.has(x.id)) return priorRow(x, cap[x.id], st[x.id], prior.get(x.id)!);
    const c = cap[x.id];
    const approved = c?.status === 'approved';
    const i = st[x.id];
    const cs = capstoneStage({ status: c?.status || 'draft' }, stageCtxOf(c));
    const key = i?.stage || initiativeStageKey(c ? c : { status: null, has_card: true });
    const cfg = sla.get(x.id) || null;
    const card = key === 'card' ? cardRow[x.id] || null : null;
    const since = waitingSince(key, c || null, card);
    const waited = waitedDays(since, now);
    const waiting = key === 'card' ? cardWaitingFor(card, waited, cfg, now) : (SLA_PARTY as Record<string, string>)[key] ? waitingFor(key, waited, cfg) : null;
    return {
      participant_id: x.id, full_name: x.full_name,
      ...(hidden.has(x.id) ? { initiative: null, objective: null, draft_hidden: true } : { initiative: String(ch[x.id].title).trim(), objective: ch[x.id].objective || null }),
      scope: x.work_scope || null, status: c?.status || 'draft', status_title: (STATUS_TITLES as Record<string, string>)[c?.status || 'draft'],
      // وسم الحالة بلا درجة ولا سطر شارح للجهة، و«مكتملة» (fullyComplete) للمعتمدة التي اكتملت كل بنودها
      stage: { key, label: initiativeStageLabel(key, i?.card_state ?? null), tone: cs.tone, appeal_label: cs.appeal_label },
      fully_complete: !!i?.fully_complete,
      readiness: c?.readiness ?? null, approved_at: c?.approved_at || null,
      submitted_at: c?.submitted_at || null, updated_at: c?.updated_at || null,
      waiting_since: since, waited_days: waited, waiting: waiting ? { party: waiting.party, days: waiting.days, limit: waiting.limit ?? null, over: !!waiting.over } : null,
      cost: approved ? (c.snapshot?.cost?.withContingency ?? co[x.id]?.withContingency ?? null) : null,
      tracking: tr[x.id] || null,
      benefits: approved ? (c.snapshot?.sections || []).find((s: any) => s.key === 'benefits-register')?.fields?.find((f: any) => f.key === 'benefits')?.value?.length ?? null : null,
    };
  });
}

/** صف مبادرة بدأت في جهة سابقة: «أُنجز سابقًا» لما اعتُمد فيها، ومرحلتها وحدها لما يكملها هنا. لا اسم ولا هدف ولا كلفة ولا متابعة */
function priorRow(x: any, c: any, i: any, prior: { done: boolean }) {
  const key = i?.stage || initiativeStageKey(c ? c : { status: null, has_card: true });
  return {
    participant_id: x.id, full_name: x.full_name, prior_org: true, initiative: null, objective: null, scope: x.work_scope || null,
    // «prior» لا «approved»: ما أُنجز في جهة سابقة لا يُعدّ في معتمد هذه الجهة ولا في أثرها
    status: prior.done ? 'prior' : c?.status || 'draft', status_title: prior.done ? PRIOR_ORG_AR.done : (STATUS_TITLES as Record<string, string>)[c?.status || 'draft'],
    stage: prior.done ? { key: 'prior', label: PRIOR_ORG_AR.done, tone: '', appeal_label: null } : { key, label: initiativeStageLabel(key, i?.card_state ?? null), tone: capstoneStage({ status: c?.status || 'draft' }, stageCtxOf(c)).tone, appeal_label: null },
    fully_complete: false, readiness: null, approved_at: null, submitted_at: null, updated_at: null, waiting_since: null, waited_days: null, waiting: null, cost: null, tracking: null, benefits: null,
  };
}

// ── إحصائيات مبادرات الجهة لمشرفها (قرار المالك 2026-12-09، إذن initiative_stats) ──
// أرقام مجمّعة وحدها: لا أسماء ولا عناوين ولا محتوى ولا درجات. المجتمع مشاركو الجهة المعدودون (listed)، والمرحلة والاكتمال من
// initiativeStatusFor نفسها التي تقرؤها قائمة الإدارة وسجل الجهة (live:false: الجاهزية المحفوظة، والاكتمال للمعتمدة وحدها)
export async function orgInitiativeStats(orgId: string, pre: { total: number; st: Record<string, InitiativeCols> } | null = null) {
  const o = pre || await orgInitiativeStatuses(orgId);
  return initiativeStatsOf(o.st, o.total);
}
/** أعمدة المبادرة (initiativeStatusFor، live:false) لكل مشاركي الجهة المعدودين (listed) مرة واحدة: يتقاسمها الإحصاء (orgInitiativeStats)
 *  وسجل الجهة (orgList) في الطلب الواحد، فلا تُبنى وثيقة معتمدة مرتين. الحساب لكل مشارك مستقل عن غيره، فالنتيجة نفسها */
export async function orgInitiativeStatuses(orgId: string): Promise<{ total: number; st: Record<string, InitiativeCols> }> {
  const people = (must(await orgVisible(db.from('participants').select('id').eq('organization_id', orgId))) ?? []) as any[];
  const st = await initiativeStatusFor(people.map((x) => x.id), { live: false });
  // ما أُنجز في جهة سابقة ليس من إنجاز هذه الجهة: صاحبه يُعدّ فيها بلا مبادرة بدأت عندها
  for (const [id, x] of await priorOrgOf(people.map((x) => x.id))) if (x.done && st[id]) st[id] = notStartedCols();
  return { total: people.length, st };
}
/** التجميع وحده (صرف بلا قراءة): by_stage بمفاتيح INITIATIVE_STAGE_KEYS، وcard_states لمرحلة «البطاقة»، والمعتمدة والمكتملة
 *  (fullyComplete، التعريف الواحد)، ونطاقات جاهزية التقديم (READY_BANDS) لمن لم يقدّم بعد (مسودة أو معادة). النطاقات والمتوسط يُكتمان دون MIN_COHORT */
export function initiativeStatsOf(st: Record<string, InitiativeCols>, total: number) {
  const rows = Object.values(st);
  const by_stage = Object.fromEntries(INITIATIVE_STAGE_KEYS.map((k) => [k, 0])) as Record<string, number>;
  const card_states = Object.fromEntries(CARD_STATE_KEYS.map((k) => [k, 0])) as Record<string, number>;
  for (const r of rows) {
    if (r.stage in by_stage) by_stage[r.stage] += 1;
    if (r.stage === 'card' && r.card_state && r.card_state in card_states) card_states[r.card_state] += 1;
  }
  // قيد البناء: «الفصول» و«أُعيدت» و«البطاقة» (جاهزيتها قبل التقديم)، ومن له جاهزية مقيسة وحده
  const building = rows.filter((r) => ['card', 'chapters', 'returned'].includes(r.stage) && r.readiness != null);
  // النطاقات والمتوسط معًا يُكتمان دون MIN_COHORT: نطاق بعدد صغير يكشف جاهزية فرد كما يكشفها المتوسط
  const enough = building.length >= MIN_COHORT;
  const ready_bands = enough ? Object.fromEntries(Object.keys(READY_BANDS).map((b) => [b, building.filter((r) => inReadyBand(r.readiness, b)).length])) : null;
  const avg = enough ? Math.round(building.reduce((a, r) => a + Number(r.readiness), 0) / building.length) : null;
  return {
    total, by_stage, card_states,
    approved: rows.filter((r) => r.stage === 'approved').length,
    complete: rows.filter((r) => r.fully_complete).length,
    ready_bands, avg_readiness: avg, ...(avg == null && building.length ? { avg_suppressed: true } : {}), min_cohort: MIN_COHORT,
  };
}

// coord: حساب المسؤول ({ email, id, template }) لسطر التدقيق coord.capstone وقراءة إذن «المبادرات» بقالبه
export async function orgDoc(orgId: string, b: Body, permissions: unknown = null, coord: any = null) {
  const p = await participantRow(b.participant_id);
  if (p.organization_id !== orgId) throw new Fail('هذا المشارك ليس من جهتك', 403);
  const { data: c } = await db.from('capstones').select('*').eq('participant_id', p.id).maybeSingle();
  // كل الحالات بإذن «المبادرات» الفردي من الإدارة (قرار المالك 2026-12-02)، وبدونه المعتمدة وحدها كما كانت
  const perms = coordPermissions(permissions, coord?.template);
  requireCoordList(perms, 'الوثيقة لمن يرى قائمة المشاركين');
  if (c?.status !== 'approved' && !coordSeesAllStates(perms)) throw new Fail('تُعرض الوثيقة للجهة بعد اعتمادها', 403, 'not_approved');
  await refusePriorOrg(p.id);
  if (coord) await audit('coordinator', coord.email || null, 'coord.capstone', 'capstones', p.id, null, { status: c?.status || 'draft', organization_id: orgId });
  // D18: مستوى الوثيقة ومسارها للمنسق بصلاحية المستويات وموافقة المشارك معًا، كما في لوحة الجهة
  const show = perms.scores && orgShared(p);
  return { success: true, doc: await withTracking(docLevelsFor(await orgDocument(p), show), p.id), stage: capstoneStage({ status: c?.status || 'draft' }, stageCtxOf(c)),
    can: { download: perms.export, clean: perms.export && perms.clean_download } };
}

// ════════════════════════════════════════════════════════════════
// المرحلة هـ: إقرار الأصالة، وإعادة التقديم الواحدة، والتظلم (في capstones.doc_options، بلا جدول جديد)
// ════════════════════════════════════════════════════════════════
export const AUTHENTICITY_REQUIRED_AR = `أكّد الإقرار ${DOC_TERMS_AR.before}: «${AUTHENTICITY_AR}»`;

// التقييم الختامي المجمَّد (مرفوع للاعتماد أو معتمد): لا يُفتح بعده حق يغيّر الوثيقة ولا تُعاد درجتها. تعذّر القراءة يُعدّ مجمدًا
// strict: لمن يعتمد بناءً عليه (التجميد يُسقط أسباب الإبقاء)، فتعذّر القراءة يوقفه ولا يُفترض
async function finalFrozenOf(participantId: string, strict = false) {
  const { data, error } = await db.from('final_evaluations').select('participant_id, program_id, status, decided_at').eq('participant_id', participantId).in('status', ['pending', 'approved']);
  if (error) { console.error('final frozen:', error); if (strict) throw new Fail('تعذّرت قراءة التقييم الختامي. أعد المحاولة بعد قليل', 503, 'final_unread'); return true; }
  return (await currentFinals((data || []) as any[], strict)).length > 0;
}
// صيغة الاجتياز والتجميد معًا لحقوق المشارك (reviewRights)
async function rightsCtx(p: any, strict = false) {
  const co: any = strict ? await cohortOf(p, { strict }) : await cohortOf(p).catch(() => ({ cohort: null }));
  return { formula: passFormulaOf(co?.cohort), frozen: await finalFrozenOf(p.id, strict) };
}

/** التقدير الذاتي المحفوظ مع آخر تقديم (doc_options.self) @param {any} c صف الوثيقة */
export const selfOf = (c: any): { scores: Record<string, number>; at: string | null } | null => {
  const x = c?.doc_options?.self;
  return x?.scores && typeof x.scores === 'object' ? { scores: x.scores, at: x.at || null } : null;
};
const withoutSelf = (o: any) => { const { self: _s, ...rest } = o || {}; return rest; };
// كتابة مدمجة على doc_options بشرط القيمة المقروءة، فلا يُطمس قرار رمز التحقق أو غيره كُتب بينهما
async function mergeReview(participantId: string, fn: (o: any) => any) {
  for (let i = 0; i < 3; i++) {
    const { data, error } = await db.from('capstones').select('doc_options').eq('participant_id', participantId).maybeSingle();
    if (error) { if (missingColumn(error)) return; throw error; }
    const before = ((data as any)?.doc_options as any) || {};
    const next = fn(before);
    const res = await db.from('capstones').update({ doc_options: next }).eq('participant_id', participantId).eq('doc_options', JSON.stringify(before)).select('participant_id');
    if (res.error && missingColumn(res.error)) return;
    must(res);
    if ((res as any).data?.length) return;
  }
  throw new Fail('تغيّر حال الوثيقة للتو، حدّث الصفحة وأعد المحاولة', 409, 'conflict');
}

/** ما يُعرض عن الاجتياز في صفحة الوثيقة وللمدير: درجة الوثيقة المستقلة (للصيغة المركّبة)، والعتبة، والحقوق ومهلها */
function passView(c: any, cfg: any, formula: number | null, admin = false, frozen = false) {
  const review = (c?.doc_options as any)?.review || {};
  const rights = reviewRights(c, review, cfg, todayUtc(), formula ?? 1, frozen);
  const scored = ['accepted', 'approved'].includes(String(c?.status || '')) && c?.score != null;
  const appeal = review.appeal || null;
  return {
    formula, threshold: cfg?.doc_threshold ?? null,
    // درجة الوثيقة سطر مستقل في الصيغة المركّبة، وللمدير دائمًا
    score_line: scored && (admin || formula === 2) ? docScoreLineAr(c.score) : null,
    below: rights.below, resubmit: rights.resubmit, appeal_rights: { allowed: rights.appeal.allowed, until: rights.appeal.until },
    appeal: appeal ? { status: appeal.status, at: appeal.at, decided_at: appeal.decided_at || null, note: appeal.note || null, ...(admin ? { reason: appeal.reason, decided_by: appeal.decided_by || null, previous_score: appeal.previous_score ?? null } : {}) } : null,
    attested_at: (c?.doc_options as any)?.attest?.at || null,
  };
}

// إعادة التقديم الواحدة (المشارك): وثيقة قُيّمت دون العتبة تعود إليه ليحسّنها ويرسلها قبل المهلة. مرة واحدة
export async function resubmit(p: any) {
  const cfg = await capstoneSettingsOf(p);
  const { data: c } = await db.from('capstones').select('*').eq('participant_id', p.id).maybeSingle();
  const ctx = await rightsCtx(p);
  const rights = reviewRights(c, (c as any)?.doc_options?.review, cfg, todayUtc(), ctx.formula, ctx.frozen);
  if (!rights.resubmit.allowed) {
    throw new Fail(rights.resubmit.used ? 'استُخدمت إعادة التقديم المتاحة' : ctx.formula !== 2 || ctx.frozen || (c as any)?.status !== 'accepted' ? 'إعادة التقديم غير متاحة لوثيقتك الآن' : !rights.below ? 'إعادة التقديم لوثيقة قُيّمت دون العتبة' : 'انقضت مهلة إعادة التقديم أو لديك تظلم مفتوح', 409, 'resubmit');
  }
  const now = new Date().toISOString();
  // تغيير الحالة مشروط ببقائها «مقبولة»: لا تُفتح وثيقة اعتُمدت بين القراءة والكتابة
  const moved = must(await db.from('capstones').update({ status: 'returned', updated_at: now }).eq('participant_id', p.id).in('status', ['accepted']).select('participant_id')) as any[];
  if (!moved?.length) throw new Fail('تغيّر حال الوثيقة للتو، حدّث الصفحة وأعد المحاولة', 409, 'conflict');
  await mergeReview(p.id, (o) => ({ ...o, review: { ...(o.review || {}), resubmission: { used: true, at: now, until: rights.resubmit.until, previous_score: (c as any).score ?? null } } }));
  await audit('participant', p.email, 'capstone.resubmit', 'capstones', p.id, { status: (c as any).status, score: (c as any).score }, { status: 'returned', until: rights.resubmit.until });
  return await get(p);
}

// التظلم (المشارك): طلب واحد بسبب مكتوب خلال مهلته، يقرر فيه المدير (adminAppeal). لا يغيّر شيئًا حتى يُقرر
export async function appeal(p: any, b: Body) {
  const reason = String(b.reason || '').trim().slice(0, 1500);
  if (reason.length < APPEAL_REASON_MIN) throw new Fail(`اكتب سبب التظلم (${APPEAL_REASON_MIN} حرفًا على الأقل)`, 400, 'appeal_reason');
  const cfg = await capstoneSettingsOf(p);
  const { data: c } = await db.from('capstones').select('*').eq('participant_id', p.id).maybeSingle();
  const ctx = await rightsCtx(p);
  const rights = reviewRights(c, (c as any)?.doc_options?.review, cfg, todayUtc(), ctx.formula, ctx.frozen);
  if (!rights.appeal.allowed) throw new Fail(rights.appeal.status ? 'قُدّم تظلمك من قبل' : 'التظلم لوثيقة مقيَّمة خلال مهلته', 409, 'appeal');
  const now = new Date().toISOString();
  await mergeReview(p.id, (o) => ({ ...o, review: { ...(o.review || {}), appeal: { status: 'open', reason, at: now } } }));
  await audit('participant', p.email, 'capstone.appeal', 'capstones', p.id, null, { score: (c as any).score });
  return await get(p);
}

// من أعطى الدرجة لا يحسم التظلّم منها (قرار المالك 2026-12-29) ولا الرأي الثاني عليها، ومن كتب الرأي الثاني لا يحسم أيًّا منهما
// (قراره 2026-12-30): قرار التظلّم يحسم الرأي المعلّق معه. وإن لم يوجد مدير غيرهم يملك الكتابة فله أن يحسم بعد تأكيد صريح
// يُسجَّل، فلا يعلق المشارك. null: لا يد له فيها. blocked: غيره يحسم. alone: لا غيره. وتعذّر أي قراءة هنا يوقف القرار ولا يجيزه
type SameDecider = { state: 'blocked' | 'alone'; part: 'grade' | 'opinion' };
async function sameDecider(a: { email: string | null } | null, cap: any): Promise<SameDecider | null> {
  if (!a?.email) return null;
  const down = () => new Fail('تعذّر التحقق ممن يملك حسم الدرجة. أعد المحاولة بعد قليل', 503, 'same_person_check');
  const writers: string[] = await import('./capstone-second.ts').then((S) => S.opinionWriters(cap.participant_id)).catch(() => { throw down(); });
  const part = isGradeAuthor(cap, a.email) ? 'grade' : writers.includes(mailKey(a.email)) ? 'opinion' : null;
  if (!part) return null;
  const { data, error } = await publicDb.from('admin_users').select('email').eq('is_active', true).in('role_id', ['admin', 'super_admin']);
  if (error) throw down();
  const hands = [...gradeAuthors(cap), ...writers];
  return { state: ((data || []) as any[]).some((x) => x.email && !hands.includes(mailKey(x.email))) ? 'blocked' : 'alone', part };
}
async function deciderGuard(a: { email: string | null } | null, cap: any, kind: 'appeal' | 'second', b: Body) {
  const same = await sameDecider(a, cap);
  if (!same) return null;
  const t = sameDeciderAr(kind, same.part);
  if (same.state === 'blocked') throw new Fail(t.blocked, 409, 'same_person');
  if (b.confirm_same !== true) throw new Fail(t.ask, 409, 'same_person_confirm');
  return same;
}

// رمز الدرجة التي تُحسم كما قُرئت: الدرجة وتفصيلها ووقت تقييمها، ومتى فُتح التظلّم أو الرأي الثاني، والرأي الذي وصل. المصدر الواحد للقراءة والقرار
const GRADE_SEEN_COLS = 'participant_id, status, score, scores, reviewed_at, doc_options';
async function gradeSeen(c: any): Promise<string | null> {
  if (!gradeWait(c)) return null;
  const r = c.doc_options?.review || {};
  const o: any = await db.from('capstone_second_opinions').select('opinion_id').eq('participant_id', c.participant_id).eq('status', 'submitted');
  if (o.error && !missingTable(o.error)) throw new Fail('تعذّرت قراءة الرأي الثاني الآن. أعد المحاولة بعد قليل', 503, 'second_read');
  return seenToken([c.score, c.scores, c.reviewed_at, r.appeal?.status === 'open' ? r.appeal.at : null, r.second?.status === 'pending' ? r.second.at : null, ((o.data || []) as any[]).map((x) => x.opinion_id).sort()]);
}
const gradeMoved = async (b: Body, c: any) => { const seen = seenOf(b); return !!seen && seen !== await gradeSeen(c); };
// وشرط الكتابة حين يُرسل الرمز: الدرجة ووقت تقييمها كما في الصف الذي طابقه
const gradeAsRead = (q: any, b: Body, c: any) => (seenOf(b) ? sameValue(sameValue(q, 'score', c.score), 'reviewed_at', c.reviewed_at) : q);

// قرار التظلم (المدير، صلاحية كاملة بنسبة): يُبقي الدرجة، أو يعيد التقييم بالمعيار نفسه. يُسجَّل من قرر ولماذا والدرجة قبله
export async function adminAppeal(a: Admin, b: Body) {
  const p = await participantRow(b.participant_id);
  await refuseOwn(a.email, p.id);
  const { data: c } = await db.from('capstones').select('*').eq('participant_id', p.id).maybeSingle();
  const ap = (c as any)?.doc_options?.review?.appeal;
  if (!ap || ap.status !== 'open') throw new Fail('لا تظلم مفتوح لهذه الوثيقة', 409);
  if (await gradeMoved(b, c)) throw staleSeen();
  const note = String(b.note || '').trim().slice(0, 1500);
  if (note.length < 10) throw new Fail('اكتب للمشارك تعليل القرار (عشرة أحرف على الأقل)');
  const decision = b.decision === 'rescore' ? 'rescored' : b.decision === 'uphold' ? 'upheld' : null;
  if (!decision) throw new Fail('اختر: إبقاء الدرجة أو إعادة التقييم');
  const same = await deciderGuard(a, c, 'appeal', b);
  const now = new Date().toISOString();
  let patch: any = null, standard: any[] = [];
  if (decision === 'rescored') {
    // التقييم الختامي المجمَّد لا تُغيَّر تحته درجة الوثيقة: يُعاد فتحه أولًا ثم يُعاد التقييم، فتُعاد اللقطة
    if (await finalFrozenOf(p.id)) throw new Fail('التقييم الختامي لهذا المشارك مرفوع أو معتمد. أعد فتحه أولًا ثم أعد تقييم الوثيقة', 409, 'final_frozen');
    const cfg = await capstoneSettingsOf(p);
    let rubric;
    try { rubric = cleanRubric(b.scores, b.notes, cfg); } catch (e) { throw new Fail((e as Error).message); }
    const { levels } = await levelsOf(p.id);
    const key = trackKey(levels);
    const { data: t } = key ? await db.from('tracks').select('priority_dimension').eq('key', key).maybeSingle() : { data: null };
    const priority = await participantPriority(p.id, levels, (t as any)?.priority_dimension || null);
    patch = { scores: rubric.scores, notes: rubric.notes, score: rubricScore(rubric.scores, rubricPriority(levels, priority), cfg), updated_at: now };
    standard = effectiveRubric(cfg, levels).map((r: any) => ({ key: r.key, title: r.title, dimension: r.dimension }));
  }
  // القرار والدرجة الجديدة في كتابة واحدة مشروطة بقيمة doc_options المقروءة وبحال الوثيقة، فلا يُسجَّل «أُعيد التقييم» بدرجة قديمة
  const decided = { status: decision, note, decided_by: a.email, decided_at: now, previous_score: (c as any).score ?? null, ...(patch ? { score: patch.score } : {}), ...(same ? { same_person: true } : {}) };
  // قرار التظلم يحسم الرأي الثاني المعلق معه (المرحلة الرابعة): العلامة تُكتب «مقرَّرة» بنتيجته في الكتابة نفسها، فلا تُبقي الوثيقة
  const outcome = decision === 'rescored' ? 'adjust' : 'keep';
  let written = false;
  for (let i = 0; i < 3 && !written; i++) {
    const { data: cur } = await db.from('capstones').select(`${GRADE_SEEN_COLS}, snapshot, updated_at`).eq('participant_id', p.id).maybeSingle();
    const before = ((cur as any)?.doc_options as any) || {};
    if (before.review?.appeal?.status !== 'open') throw new Fail('لا تظلم مفتوح لهذه الوثيقة', 409);
    if (await gradeMoved(b, cur)) throw staleSeen();
    const r0 = before.review || {};
    const second = r0.second?.status === 'pending' ? { second: { ...r0.second, status: 'decided', outcome, note, decided_by: a.email, decided_at: now, via: 'appeal' } } : {};
    const next = { ...before, review: { ...r0, appeal: { ...r0.appeal, ...decided }, ...second } };
    // المعتمدة قبل حسم تظلّمها (بتأييد راعٍ أو دونه): تتغيّر الدرجة في لقطتها وحدها. محتواها المعتمد وبصمته (issued) كما هما،
    // فلا نسخة جديدة ولا تدخل اللقطةَ إجابة كُتبت بعد الاعتماد. وبشرط وقت آخر كتابة، فلا تُطمس لقطة أصدرها تحديث بينهما
    const snap = patch && (cur as any)?.snapshot;
    const graded = snap ? { snapshot: { ...snap, review: { ...(snap.review || {}), score: patch.score, scores: patch.scores, notes: patch.notes }, rubric: standard } } : {};
    const write = gradeAsRead(db.from('capstones').update({ ...(patch || {}), ...graded, doc_options: next }).eq('participant_id', p.id).eq('doc_options', JSON.stringify(before)).in('status', ['accepted', 'approved']), b, cur);
    const res = await (snap ? write.eq('updated_at', (cur as any).updated_at) : write).select('participant_id');
    must(res);
    written = !!(res as any).data?.length;
  }
  if (!written) throw new Fail('تغيّر حال الوثيقة للتو، حدّث الصفحة وأعد المحاولة', 409, 'conflict');
  await audit('admin', a.email, 'capstone.appeal-decide', 'capstones', p.id, { score: (c as any).score }, { decision, score: patch?.score ?? (c as any).score, ...(same ? { same_person: true } : {}) });
  // الإبقاء يسجل الدرجات القائمة التي أُبقيت، وإعادة التقييم درجاتها الجديدة
  await recordAssessment(p, { kind: 'appeal', decision: decision === 'rescored' ? 'rescore' : 'uphold', scores: patch ? patch.scores : (c as any).scores, notes: patch ? patch.notes : (c as any).notes,
    note, score: patch?.score ?? (c as any).score ?? null, by: a.email, as: 'admin' });
  mailLater(sendMail(p.email, 'قرار تظلمك على درجة وثيقة المبادرة', appealDecisionMail(p.full_name, decision === 'rescored', note), [], { category: 'journey' }), 'capstone mail');
  // طلب رأي ثانٍ قائم على التظلم (المرحلة الرابعة) يُغلق بقرار التظلم نفسه: ما وصل رأيه يُقرر بنتيجته، والمفتوح يُلغى
  await import('./capstone-second.ts').then((S) => S.settleSecondRows(p.id, outcome, a.email)).catch(() => null);
  // وتُعتمد الوثيقة الآن ما لم يبقَ سبب إبقاء آخر (قرار المالك 2026-12-29): كانت تنتظر المجدول الأسبوعي بلا سبب.
  // القرار كُتب وأُبلغ به المشارك، فتعذّر الاعتماد بعده لا يُظهره كأنه لم يُسجَّل: يكمله المجدول
  await releaseIfClear(p, a.email).catch(releaseLater(p.id));
  return adminGet({ participant_id: p.id }, a);
}

// ── القرار النهائي بعد الرأي الثاني (الوثيقة الحية، المرحلة الرابعة، الترحيل 20261204120100) ──
// الإدارة أعلى سلطة: تثبّت تقييم المراجع الأول (keep) أو تعدّله بالمعيار نفسه (adjust)، بسبب مكتوب، برأي ثانٍ أو دونه.
// في التظلم المفتوح القرار هو قرار التظلم نفسه (adminAppeal) وتعليله يصل المشارك. وإلا فالقرار داخلي: لا بريد ولا محطة للمشارك
// إلا «عُدّل التقييم» حين يُعدَّل، ثم تُعتمد الوثيقة بالمسار نفسه ما لم يبقَ سبب إبقاء آخر
export async function adminSecondDecide(a: Admin, b: Body) {
  const p = await participantRow(b.participant_id);
  await refuseOwn(a.email, p.id);
  const outcome = b.decision === 'adjust' ? 'adjust' : b.decision === 'keep' ? 'keep' : null;
  if (!outcome) throw new Fail('اختر: تثبيت التقييم أو تعديله', 400, 'decision');
  const note = String(b.note || '').trim().slice(0, 1500);
  if (note.length < SECOND_NOTE_MIN) throw new Fail(SECOND_AR.decideNote, 400, 'note');
  const cfg = await capstoneSettingsOf(p);
  const { data: c0 } = await db.from('capstones').select('*').eq('participant_id', p.id).maybeSingle();
  const review0 = (c0 as any)?.doc_options?.review || {};
  // إطفاء المفتاح لا يعلّق ما أُبقي قبله: العلامة المعلقة تُقرر دائمًا، والمفتاح يمنع القرار حين لا علامة وحدها
  if (cfg.second_opinion !== true && review0.second?.status !== 'pending') throw new Fail(SECOND_AR.notEligible, 409, 'second_off');
  const now = new Date().toISOString();
  const markDecided = (o: any) => {
    const r = o.review || {};
    return r.second?.status === 'pending' ? { ...o, review: { ...r, second: { ...r.second, status: 'decided', outcome, note, decided_by: a.email, decided_at: now } } } : o;
  };
  // في التظلم المفتوح القرار هو قرار التظلم، وهو يحسم العلامة المعلقة ويعتمد ما خلا من أسباب الإبقاء (adminAppeal)
  if (review0.appeal?.status === 'open') return await adminAppeal(a, { participant_id: p.id, decision: outcome === 'adjust' ? 'rescore' : 'uphold', scores: b.scores, notes: b.notes, note, confirm_same: b.confirm_same, seen: b.seen });
  if (review0.second?.status !== 'pending' || (c0 as any)?.status !== 'accepted') throw new Fail(SECOND_AR.nothingToDecide, 409, 'second');
  if (await gradeMoved(b, c0)) throw staleSeen();
  if (await finalFrozenOf(p.id)) throw new Fail('التقييم الختامي لهذا المشارك مرفوع أو معتمد. أعد فتحه أولًا ثم قرر', 409, 'final_frozen');
  const same = await deciderGuard(a, c0, 'second', b);
  let patch: any = null;
  if (outcome === 'adjust') {
    let rubric;
    try { rubric = cleanRubric(b.scores, b.notes, cfg); } catch (e) { throw new Fail((e as Error).message, 400, 'rubric'); }
    const std = await standardOf(p, cfg);
    patch = { scores: rubric.scores, notes: rubric.notes, score: rubricScore(rubric.scores, std.weighted, cfg), updated_at: now };
  }
  // القرار والدرجة في كتابة واحدة مشروطة بقيمة doc_options المقروءة وبالحالة «مقبولة»، فلا يُطمس قرار سبقه
  let written = false;
  for (let i = 0; i < 3 && !written; i++) {
    const { data: cur } = await db.from('capstones').select(GRADE_SEEN_COLS).eq('participant_id', p.id).maybeSingle();
    const before = ((cur as any)?.doc_options as any) || {};
    if (before.review?.second?.status !== 'pending') throw new Fail(SECOND_AR.nothingToDecide, 409, 'second');
    if (await gradeMoved(b, cur)) throw staleSeen();
    const next = markDecided(before);
    next.review.second.previous_score = (c0 as any).score ?? null;
    if (patch) next.review.second.score = patch.score;
    if (same) next.review.second.same_person = true;
    const res = await gradeAsRead(db.from('capstones').update({ ...(patch || {}), doc_options: next }).eq('participant_id', p.id).eq('doc_options', JSON.stringify(before)).eq('status', 'accepted'), b, cur).select('participant_id');
    must(res);
    written = !!(res as any).data?.length;
  }
  if (!written) throw new Fail('تغيّر حال الوثيقة للتو، حدّث الصفحة وأعد المحاولة', 409, 'conflict');
  await audit('admin', a.email, 'capstone.second-decide', 'capstones', p.id, { score: (c0 as any).score ?? null }, { outcome, score: patch?.score ?? (c0 as any).score ?? null, ...(same ? { same_person: true } : {}) });
  await recordAssessment(p, { kind: 'expert', decision: outcome === 'adjust' ? 'final_adjust' : 'final_keep', scores: patch ? patch.scores : (c0 as any).scores, notes: patch ? patch.notes : (c0 as any).notes,
    note, score: patch?.score ?? (c0 as any).score ?? null, by: a.email, as: 'admin', rubricDef: cfg });
  await import('./capstone-second.ts').then((S) => S.settleSecondRows(p.id, outcome, a.email)).catch(() => null);
  await releaseIfClear(p, a.email).catch(releaseLater(p.id));
  return adminGet({ participant_id: p.id }, a);
}
// يعتمد المقبولة بعد القرار ما لم يبقَ سبب إبقاء آخر (إعادة التقديم أو نافذة التظلم): تلك يعتمدها المجدول حين تنقضي. يعيد هل اعتُمدت
const releaseLater = (id: string) => (e: unknown) => console.error('capstone release:', id, (e as Error)?.message || e);
// وكل ما يُبنى عليه الاعتماد يُقرأ قراءة صارمة: الإعداد والدفعة والختامي وأرشيفه، فلا يُعتمد بالافتراض
async function releaseIfClear(p: any, by: string) {
  const cfg = await capstoneSettingsOf(p, { strict: true });
  if (cfg.sponsor_endorsement === true) return false;
  const { data: cur } = await db.from('capstones').select('status, score, scores, reviewed_at, doc_options').eq('participant_id', p.id).maybeSingle();
  if ((cur as any)?.status !== 'accepted') return false;
  const ctx = await rightsCtx(p, true);
  if (holdReason(cur, (cur as any).doc_options?.review, cfg, todayUtc(), ctx.formula, ctx.frozen) !== null) return false;
  return !(await approve(p, by, ADVISOR_APPROVAL_AR, 'admin')).skipped;
}

/** معيار الوثيقة للمراجع (بوابة الخبير): معيار البرنامج أو الدفعة بمراسي مستوى المشارك.
 *  ومن لم يُقرأ دليل مستواه: مراسي المتوسط للجميع، فلا يُعرف مستواه من نص المعيار. staff: الإدارة */
export async function reviewRubricFor(participantId: string, { staff = false }: { staff?: boolean } = {}) {
  const p = await participantRow(participantId);
  const [{ levels }, cfg, unread] = await Promise.all([levelsOf(p.id), capstoneSettingsOf(p), staff ? false : isLevelHidden(p.id)]);
  return effectiveRubric(cfg, unread ? UNREAD_LEVELS : levels).map((r: any) => ({ key: r.key, title: r.title, dimension: r.dimension, anchors: r.anchors }));
}
/** التقدير الذاتي للمراجع الفعلي والوثيقة بانتظار قراره (المرحلة 5): مستوياته وحدها، ولا يدخل الدرجة. تعذّر القراءة: null */
export async function selfAssessmentFor(participantId: string) {
  const { data, error } = await db.from('capstones').select('doc_options').eq('participant_id', participantId).maybeSingle();
  if (error) return null;
  return selfOf(data)?.scores || null;
}
// ما بقي من جولات التحسين للمراجع الفعلي قبل أن يختار (تقرير خبراء الوثيقة، المرحلة 3): نوع الإعادة المتاحة بالقاعدة نفسها
// التي تحسم القرار (returnKind) وعدّادها، فيُقال له «بقيت جولة واحدة» قبل الاختيار لا بعد إرسال يُرد. تعذّر قراءة السجل لا يُفترض
// معه الاستنفاد: kind = 'unknown' والخادم يحسم عند الإعادة، كما في adminGet
export async function reviewRoundFor(participantId: string) {
  const { data: c } = await db.from('capstones').select('status, revisions, sponsor_status, sponsor_at').eq('participant_id', participantId).maybeSingle();
  if ((c as any)?.status !== 'submitted') return null;
  const cfg = await capstoneSettingsOf(await participantRow(participantId));
  const max = cfg?.max_revisions ?? MAX_REVISIONS;
  const revisions = (c as any).revisions || 0;
  const used = await sponsorRoundUsed(participantId, c).catch(() => null);
  if (used === null) return { kind: 'unknown', revisions, max };
  return { kind: returnKind({ revisions, sponsor_status: (c as any).sponsor_status, sponsor_round_used: used }, cfg), revisions, max };
}

// تأييد الراعي من إعداد برنامج المشارك (قرار المالك 2026-12-02، مطفأ افتراضيًا) لسؤال تأكيد القبول في بوابة الخبير (acceptAskAr)
export async function sponsorEndorseFor(participantId: string) {
  return (await capstoneSettingsOf(await participantRow(participantId))).sponsor_endorsement === true;
}
