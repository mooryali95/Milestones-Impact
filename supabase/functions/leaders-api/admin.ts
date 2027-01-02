// ════════════════════════════════════════════════════════════════
// إجراءات الإدارة لوحدة القادة
// ════════════════════════════════════════════════════════════════
// الدخول هو نفسه دخول لوحة الإدارة: نفس توكن admin-api، يُتحقق منه في
// جدول public.api_sessions بنفس الهاش (sha256 بلا ملح) الذي تكتبه admin-api.
import { cleanLogoData } from './svg-clean.js';
import { BULK_REVIEW_REFUSED_AR, reviewClass } from './review-class.js';
import { placeQuietly } from './cohort-intake.ts';
import { afterCohortMove, contractTerm, moveResult, orgForMove, partialMove, pinned, placeAfterLink, refuseInactive, refuseNoSeats, settleOrgChange } from './org-move.ts';
import { hasSecondFactor } from '../_shared/second_factor.js';
import { sessionAccess, slideSession } from '../_shared/admin-session.js';
import { baselineMinutes } from './assessment-time.ts';
import { actionDeadline, alertOps, all, ORG_COLS_NO_LOGO, closeParticipantWaiting, allFor, approvedMail, audit, CONFIG, decidersOf, stageMoveMail, ERASE_DONE_SUBJECT, eraseDoneMail, mailWindow, resolveNotes, retakeMail, reviewMail, BUCKET, db, Fail, hash, must, publicDb, mailLater, sendMail, storage, secretEquals } from './core.ts';
import { orgCohortState, orgCurrentCohort } from './cohort-intake.js';
import { pickCohort, enrollImpact, moveConfirmText, peopleCount, cleanConfig, cleanContentItem, curriculumFor, trackLevels, DEFAULT_MODEL, DIMENSIONS, acquiescenceFor, evaluatePlacement, tierMaxPointsOf, filterHandbookMd, handbookModulesFor, hardcodedFacts, cleanStageRules, stageRulesIssues, BLOCKING_RULES, isTrack, isService, POST_IN_TRACK_AR, POST_IN_SERVICE_AR, itemsToFlip, strengthsLine, unknownTokens, LEVELS, lintHandbookMd, SCOPES, modelsFor, overallLevel, quizFor, RANKS, rankFor, trackKey, VERIFIED_KINDS, isEmail, normalizeEmail, normalizePhone, approvalOf, PLACEMENT_COLS, cardGateOf, overrideNeedsReason, OVERRIDE_REASON_MIN, orgAccessState, inProgram, statusAfterApprove, cleanModelFieldsOf, programState, finalPassed } from './logic.js';
import { metricsOf } from './metrics.js';
import { annotateJourney, whoEmails } from './journey-who.js';
import { staffPeople } from './staff-people.ts';
import { requirementReturns } from './past-returns.ts';
import { DECIDED_AR, sameValue, seenOf, seenToken, staleSeen } from './queue-guard.ts';
import { rowsWithoutAnswers, scopeJourney, scopeLedger, withoutAnswers } from './journey-scope.js';
import { journeyLedger, ledgerEmails, LEDGER_AUDIT_ACTIONS, LEDGER_ENTITY_ACTIONS } from './journey-ledger.js';
import { employerGaps, normCountry } from './countries.js';
import { cardPendingRef, cardStageDue } from './participant-waiting.js';
import { effectiveDue } from './due-extensions.js';
import { CAPSTONE_LOCKED, journeyFor, mePayload, participantPriority, pointsOf } from './participant.ts';
import { recordTrackChange } from './track-history.ts';
import { autoNudgeCounts, nudgeRules, recentlyNudged, weeklyNudges } from './nudges.ts';
import { weeklyCandidates, WEEKLY_OUT_STATUSES, WEEKLY_SEND_MAX } from './nudge.js';
import { cutoffFrom, lateNoticeAllowed, MILESTONE_GRACE_DAYS, withApprovalBlocks } from './milestones.js';
import { MAIL_GUARD_ACTIONS, planCutoffFor, planGuard } from './cohort-plan.js';
import { countAr, CARD_MAIL_AR, CARD_ON_BEHALF_AR, CHAPTER_READ_AR, DIM_AR, doerAr, doerKind, isAdvisorKind, expertRoleAr, RUBRIC_SCALE, XP_SUP_AR } from './labels.js';
import { flagRows, provisionalSet } from './level-view.ts';
import { PROVISIONAL } from './level-proof.js';
import { bulkReadIds, chapterNoteOnly, isGateModel, readingCounts } from './model-review.js';
import { hostOf, INVITE_CODE_RE, INVITE_CODE_RULE_AR, orgDomainIssue } from './domains.js';
import { ITEMS, pinSponsorFor, programPaymentDue, seatsUsed, seatsUsedByOrg } from './entitlements.ts';
import { checkImport, importCounts, importLimitIssue } from './import.js';
import { adminPhoneTaken, assertPhoneFree, isPhoneConflict, lookalikeNote, nameLookalikes, phoneConflictFail, phoneOwner } from './phone-guard.ts';
import { nameKey, phoneKey, phoneTakenAdminAr } from './phone-key.js';
import { CARD_RETURNED_MAIL_AR, cardReturnLockedAr, fieldKeyChange, staleCards, trackProject, cardTeamActionOpen, CHARTER_KEY } from './capstone.js';
import { labSummary } from './lab.js';
import { displayTitles, profileFor } from './profiles.ts';
import { cleanProfile } from './certificates.ts';
import { cohortOf, defaultProgramId, journeyDefinition, orgCohortSetups, runningCohort } from './programs.ts';
import { privateFile } from './guards.js';
import { closeOnDelete as closeErasure, markNotified, noteOnDone, pendingEraseId } from './privacy.ts';
import { forgetActor } from './idempotency.ts';
import { lockedChanges, removeLocked, REPO_EDIT_AR } from './content-lock.js';
import { reviewAnswers } from './answer-review.js';
import { saveEffort } from './effort.ts';
import { unofferedBefore } from './inbox.js';
import { ladderInbox } from './inbox-ladder.js';
import { HELD_LIKE, HELD_PAY_AR, heldLive, heldReasons, SETTLEABLE } from './payments-ledger.js';
import { INBOX_KINDS } from './inbox.js';
import { APPEAL_WHO_AR, gradeWait, SECOND_WHY_AR } from './grade-wait.js';
import { workingDaysSince } from './working-days.js';
import { finalEditors } from './final.js';
import { reviewOwners } from './review-owners.ts';
import { features } from './features.ts';
import { daysLeft, leftAr } from './erasure.js';
import { foldWords, likeWord, phoneNeedle, searchMatcher } from './search-text.js';
import { suspectedDuplicates } from './duplicates.ts';
import { lastActive } from './last-active.js';
import * as OB from './observations.ts';
import { cleanStatusReason, MODEL_RETURN_COUNT, RULES, statusNeedsReason } from './notice-rules.js';
import { missingTable } from './missing-column.ts';
import { archiveInitiative, finishedMovers, missedArchive } from './initiative-archive.ts';
import { canRequestRetake, openRetake, RETAKE_MAIL_SUBJECT, retakeReason, retakeText } from './retake.js';
import { onboardingOf, servedTotal } from './onboarding.js';
import { appSettings } from './settings.ts';
import { renderJourneyText } from './journey.js';
import { isSprint } from './sprint.js';
import { withBatchedReads } from './batch-reads.ts';
import { CARD_KEY, initiativeOf, waitingCounts, whereNow } from './now.js';
import { MOVE_REASON_MIN, planMove } from './stage-move.js';
import { BULK_APPROVE_MAX, mailForecast, notesFor, pickSample, planUniform, PROVISIONAL_HOLD_AR, provisionalRow, splitForApproval } from './approval.js';
import { counted, isOrgVisible, listed, orgVisible } from './counting.ts';
import { breakdownsFor, loadSponsorRows } from './org-sponsor.ts';
import { inboxRows as groupInboxRows } from './coaching-groups.ts';
import { inboxRows as attendanceInboxRows } from './attendance-care.ts';
import { adminAwaitingRaters } from './impact.ts';
import { waitingRows as proofInboxRows } from './level-proofs.ts';
import { peopleAr, peopleGenAr } from './count-ar.js';
import { namedHistory } from './observations.ts';

type Body = Record<string, any>;
// id وowner وsessionHash لشاشة المساعد: المالك يقرؤها، والتحقق الإضافي مربوط بهاش الجلسة نفسها (agent-admin.ts)
export type Admin = { email: string; role: 'super_admin' | 'admin' | 'viewer'; method?: string; id?: string; owner?: boolean; sessionHash?: string; reading?: boolean };
// من يُنفّذ إجراء مشتركًا بين اللوحة وبوابة الخبير: المدير (admin) أو الخبير بهويته (system + بريده في السجل)
export type Actor = { email: string; actor?: 'admin' | 'system' };

async function sha256hex(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

// صف المدير الحي. تعذّر القراءة (لا غياب الصف) يُسقط الطلب: لا صلاحية بلا تحقق
async function liveAdmin(subject: unknown): Promise<{ email: string; role_id: string; is_active: boolean; passkey_only: boolean; is_owner: boolean } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(String(subject || ''))) return null;
  const { data, error } = await publicDb.from('admin_users').select('email, role_id, is_active, passkey_only, is_owner').eq('id', String(subject)).limit(1);
  if (error) throw new Fail('تعذّر التحقق من صلاحية الحساب، حاول بعد قليل', 503, 'db_error');
  return (data?.[0] as any) || null;
}

export async function adminFromToken(token: unknown, quiet = false): Promise<Admin> {
  if (typeof token !== 'string' || token.length < 32) throw new Fail('جلسة الإدارة منتهية', 401, 'session');
  const sessionHash = await sha256hex(token);
  const { data } = await publicDb.from('api_sessions').select('subject, meta, expires_at')
    .eq('token_hash', sessionHash).eq('kind', 'admin').limit(1);
  const s = data?.[0];
  if (!s || new Date(s.expires_at).getTime() < Date.now()) throw new Fail('جلسة الإدارة منتهية', 401, 'session');
  // الدور والتفعيل من admin_users الآن لا من نسخة الجلسة (كما في admin-api): سحب الصلاحية أو إيقاف الحساب يسري فورًا،
  // لا بعد انتهاء الجلسة (التدقيق الأمني 2026-11-04، M6). حساب «مفتاح المرور وحده» لا تُقبل له جلسة برمز البريد.
  const live = await liveAdmin(s.subject);
  if (!live || live.is_active === false) throw new Fail('جلسة الإدارة منتهية', 401, 'session');
  // كما في admin-api: حساب «مفتاح المرور وحده» لا تُقبل له إلا جلسة مفتاح مرور (لا رمز بريد ولا TOTP)
  if (live.passkey_only && s.meta?.method !== 'passkey') throw new Fail('جلسة الإدارة منتهية', 401, 'session');
  // الانزلاق نفسه الذي في admin-api (_shared/admin-session.js): العمل في تطبيق القادة يبقي الجلسة حية حتى سقفها المطلق.
  // تعذّر كتابة التمديد لا يُسقط الطلب: الجلسة ما زالت صالحة الآن
  try { await slideSession(publicDb, sessionHash, s as any, Date.now(), quiet); } catch { /* */ }
  const now = sessionAccess(s.meta);
  return { email: String(live.email || s.meta?.email || ''), role: live.role_id as Admin['role'], method: now.method, id: String(s.subject), owner: !!live.is_owner, sessionHash, ...(now.reading ? { reading: true } : {}) };
}

export const writerRole = (a: Admin) => a.role === 'admin' || a.role === 'super_admin';
// جلسة الاطلاع (_shared/admin-session.js) كالإدارة للقراءة فقط في كل ما يُعرض، حتى تأكيد الهوية
export const canWrite = (a: Admin) => writerRole(a) && !a.reading;
// الإدارة للقراءة فقط لا تصلها أعمدة التواصل (قرار المالك 2026-12-01): البريد والجوال يُفرَّغان في الرد على الخادم، والكاتب يراهما كما هما
export const contactFor = (a: Admin | null | undefined, rows: any[]): any[] =>
  (a && !canWrite(a) ? rows.map((r) => ({ ...r, email: null, phone: null })) : rows);
// رمز البريد وحده عامل واحد: من دخل به يقرأ، ولا يعدّل بيانات المشاركين حتى يفعّل الكتابة بمفتاح المرور أو تطبيق
// المصادقة. والجلسة بلا طريقة مسجلة كذلك، بالقاعدة نفسها التي يحكم بها admin-api في «me» (_shared/second_factor.js)
export const needsSecondFactor = (a: Admin) => writerRole(a) && !hasSecondFactor(a.method);
export function requireWrite(a: Admin) {
  if (!writerRole(a)) throw new Fail('صلاحيتك للعرض فقط', 403, 'forbidden');
  if (needsSecondFactor(a)) throw new Fail('التعديل يتطلب تأكيدًا بمفتاح المرور أو تطبيق المصادقة: اضغط «أكّد هويتك» أعلى اللوحة', 403, 'mfa_required');
}
// التنزيل كالتعديل (قرار المالك 2026-12-30): الملف يخرج من اللوحة ويبقى، فلا تكفيه جلسة رمز البريد ولا جلسة الاطلاع. والمراقب بجلسته
// العادية ينزّل ما كان ينزّله، بلا تواصل
export const mayDownload = (a: Admin) => !a.reading && !needsSecondFactor(a);
export function requireConfirmed(a: Admin) {
  if (!mayDownload(a)) throw new Fail('هذا يتطلب تأكيدًا بمفتاح المرور أو تطبيق المصادقة: اضغط «أكّد هويتك» أعلى اللوحة', 403, 'mfa_required');
}
export const confirmed = <T>(a: Admin, fn: (a: Admin, b: Body) => Promise<T>, b: Body) => { requireConfirmed(a); return fn(a, b); };
export const writer = <T>(a: Admin, fn: (a: Admin, b: Body) => Promise<T>, b: Body) => { requireWrite(a); return fn(a, b); };
// الإجراءات الخطرة (حذف جهة أو مشارك أو منسق، استرجاع برنامج، إعدادات الدفع، إعادة إصدار
// شهادات جهة، إعادة ضبط العرض) للمدير العام وحده، بالعامل الثاني نفسه
export function requireSuper(a: Admin) {
  requireWrite(a);
  if (a.role !== 'super_admin') throw new Fail('هذا الإجراء للمدير العام وحده', 403, 'super_required');
}
export const superWriter = <T>(a: Admin, fn: (a: Admin, b: Body) => Promise<T>, b: Body) => { requireWrite(a); requireSuper(a); return fn(a, b); };

// ── الجهات ──
// ترتيب الحالة في القمع: سجّل، أكمل الملف، أنهى القياس، اعتُمد، أنهى البرنامج
const STAGE_RANK: Record<string, number> = {
  registered: 0, profiled: 1, assessing: 1, pending_approval: 2, placed: 3, enrolled: 3, completed: 4,
};
export function funnel(rows: any[]) {
  const live = rows.filter((r) => r.status in STAGE_RANK);
  const at = (n: number) => live.filter((r) => STAGE_RANK[r.status] >= n).length;
  // «معتمد» من ثبت مستواه: المبدئي داخل البرنامج ويُعدّ وحده، ولا يظهر العدد إلا بوجوده
  const provisional = live.filter((r) => r.level_provisional && STAGE_RANK[r.status] >= 3).length;
  return {
    registered: at(0), profiled: at(1), assessed: at(2), approved: at(3) - provisional, completed: at(4), ...(provisional ? { provisional } : {}),
    pending_approval: rows.filter((r) => r.status === 'pending_approval').length,
    withdrawn: rows.filter((r) => !inProgram(r.status)).length,
  };
}
// حساب العرض لا يدخل القوائم ولا الإحصاءات. وحساب الاختبار (is_test، قرار المالك 2026-11-11) لا يدخل الإحصاءات
// ولوحة الجهة وحدها: يظهر في القوائم التشغيلية بشارة «اختبار»، ويبقى حسابًا عاديًا في كل ما سوى ذلك.
// 'none' = بلا جهة. المصدر الواحد لهذه القاعدة، ويستعمله تقرير الأثر كذلك (impact.ts).
// col يسمح بالتصفية على جدول مضمَّن (participants.organization_id مع participants!inner)
export const scopeOrg = (q: any, org: unknown, col = 'organization_id') => (org === 'none' ? q.is(col, null) : org ? q.eq(col, String(org)) : q);
export const forStats = (q: any) => counted(q);
// الجهة ومنسقها بقاعدة الجهة (orgVisible): forStats بلا الحساب المدموج في غيره، فلا يُعدّ الشخص مرتين في صفحة جهته ولوحتها
const orgFilter = (q: any, org: unknown) => scopeOrg(orgVisible(q), org);   // الإحصاءات وصفحة الجهة ولوحة منسقها
const listFilter = (q: any, org: unknown) => scopeOrg(listed(q), org);   // قائمة المشاركين

// logo: false لمن لا يعرض الشعار ولا يحرره (مكتب اليوم): القائمة نفسها بلا عمود الشعار. admin.orgs يبقيه لنموذج الجهة
export async function orgs({ logo = true }: { logo?: boolean } = {}) {
  const [{ data: list }, { data: people }, { data: coords }, seatsMap, provisional] = await Promise.all([
    db.from('organizations').select(logo ? '*' : ORG_COLS_NO_LOGO).order('created_at'),
    // أرقام بطاقة الجهة بقاعدة الجهة نفسها (orgVisible، كصفحتها): الحساب المدموج في غيره لا يُعدّ مرتين
    all((f, t) => forStats(db.from('participants').select('id, status, organization_id, organization_name, last_login_at, created_at, merged_into')).order('id').range(f, t))
      .then((data) => ({ data: data.filter((p: any) => isOrgVisible(p)) })),
    db.from('org_coordinators').select('id, organization_id, email, status, expires_at, invited_at, last_login_at'),
    // المقاعد المشغولة بالتعريف الواحد (seatsUsedByOrg = leaders.org_seats_used): أشخاص لا صفوف إعفاء، كما يعدّها الإلحاق
    // وحارس المقاعد. تعذّرها يترك seats_used فارغًا فلا يُعرض رقم خاطئ
    seatsUsedByOrg().catch((e) => { console.error('org seats', e); return null; }),
    provisionalSet(null),
  ]);
  const ps = flagRows(people || [], provisional);
  const weekAgo = Date.now() - 7 * 864e5;
  const stats = (rows: any[]) => ({ ...funnel(rows), total: rows.length, active_week: rows.filter((r) => r.last_login_at && Date.parse(r.last_login_at) > weekAgo).length });
  const unassigned = (ps || []).filter((p: any) => !p.organization_id);
  // ما كتبه غير المربوطين في خانة الجهة، لربطهم بجهة بنقرة
  const typed: Record<string, number> = {};
  for (const p of unassigned) { const n = String(p.organization_name || '').trim(); if (n) typed[n] = (typed[n] || 0) + 1; }
  // حال دفعة كل جهة فعّالة بجاهزيتها (orgCohortSetups، المصدر نفسه لصفحة الجهة)، لسطرها في النظرة العامة.
  // تعذّر قراءتها لا يُفشل القائمة: يُترك الحقل فلا يظهر بند الدفعة ناقصًا بلا سبب
  const setups = await orgCohortSetups((list || []).filter((o: any) => o.status === 'active').map((o: any) => o.id)).catch(() => null);
  // setups_failed: تعذّر قراءتها يُقال لمن يبني عليها حكمًا (تنبيه الجاهزية في مكتب اليوم) فلا يقرأ غيابها «مكتملة»
  const active = (list || []).some((o: any) => o.status === 'active');
  // سجل رعاية كل جهة (org-sponsor.js): المصدر الواحد لسطر «سجّل» وحال العقد و«ينتظرك» في البطاقة. تعذّره لا يُفشل القائمة
  const members = (ps || []).filter((p: any) => p.organization_id);
  const approvals: Record<string, number> = {};
  for (const p of members) if (p.status === 'pending_approval') approvals[p.organization_id] = (approvals[p.organization_id] || 0) + 1;
  const sponsor = await loadSponsorRows(null, null).then((d) => breakdownsFor(list || [], members, d, seatsMap, approvals))
    .catch((e) => { console.error('org sponsor breakdown', e); return null; });
  return {
    success: true, setups_failed: active && !setups,
    orgs: (list || []).map((o: any) => ({ ...o, stats: stats((ps || []).filter((p: any) => p.organization_id === o.id)),
      access: orgAccessState(o, (coords || []).filter((c: any) => c.organization_id === o.id)),
      seats_used: seatsMap ? (seatsMap[o.id] || 0) : null,
      ...(sponsor?.[o.id] ? { sponsor: sponsor[o.id].summary } : {}),
      ...(setups && o.id in setups ? { cohort_setup: setups[o.id] || { cohort: null, setup: [], setup_missing: 0 } } : {}) })),
    unassigned: { ...stats(unassigned), typed: Object.entries(typed).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([name, n]) => ({ name, n })) },
  };
}

// لوحة جهة واحدة: مشاركوها بمساراتهم وحالاتهم، وتوزيعهم على المسارات
export async function org(b: Body) {
  const id = String(b.id || '');
  const o = id === 'none' ? { id: 'none', name: 'بدون جهة' } : must(await db.from('organizations').select('*').eq('id', id).maybeSingle());
  if (!o) throw new Fail('الجهة غير موجودة', 404);
  const rows = await all((f, t) => orgFilter(db.from('participants')
    .select(`id, full_name, email, phone, job_title, organization_name, status, source, org_via, campaign, referrer_host, created_at, last_login_at, placements(${PLACEMENT_COLS})`), id)
    .order('created_at', { ascending: false }).order('id').range(f, t));
  // ما تراه الجهة اسم ملف التعريف لا عنوان المسار الداخلي
  const shown = await displayTitles();
  const titles = Object.fromEntries(Object.entries(shown).map(([k, v]) => [k, v.ar]));
  const participants = rows.map((p: any) => {
    const lv = Object.fromEntries((p.placements || []).map((x: any) => [x.dimension, x.level]));
    const key = trackKey(lv);
    const { placements: _p, ...rest } = p;
    const { approved, provisional } = approvalOf(p.placements);
    return { ...rest, track: key, track_title: key ? titles[key] || null : null, approved, ...(provisional ? { level_provisional: true } : {}) };
  });
  // أعمدة المبادرة (اسمها وحالة وثيقتها وأتمّ ونسبة الإكمال) من مصدرها الواحد initiativeStatusFor (قرار المالك 2026-12-02)
  const ini = await (await import('./capstone.ts')).initiativeStatusFor(participants.map((p: any) => p.id), { admin: true, live: false });
  for (const p of participants as any[]) Object.assign(p, ini[p.id] || {});
  const byTrack: Record<string, number> = {};
  // من أين جاؤوا: طريقة الانتساب، والحملة، والموقع
  const byVia: Record<string, number> = {};
  const byCampaign: Record<string, number> = {};
  const bySite: Record<string, number> = {};
  for (const p of participants) {
    // المسار المبدئي لا يُعدّ في توزيع المسارات حتى يثبت، ويبقى في صف صاحبه بعلامته
    if (p.track && !p.level_provisional) byTrack[p.track] = (byTrack[p.track] || 0) + 1;
    const v = p.org_via || 'none';
    byVia[v] = (byVia[v] || 0) + 1;
    if (p.campaign) byCampaign[p.campaign] = (byCampaign[p.campaign] || 0) + 1;
    if (p.referrer_host) bySite[p.referrer_host] = (bySite[p.referrer_host] || 0) + 1;
  }
  const fn = funnel(participants);
  // سجل رعاية الجهة (org-sponsor.js) من مشاركيها المرئيين أنفسهم: ملخصه يطابق بطاقتها، وصفوفه تبويب «سجل الرعاية»
  let sponsor = null;
  if (id !== 'none') {
    try {
      const ids = participants.map((p: any) => p.id);
      const [data, used] = await Promise.all([loadSponsorRows(ids, [id]), seatsUsed(id).catch(() => null)]);
      sponsor = breakdownsFor([o], participants.map((p: any) => ({ ...p, organization_id: id })), data, used == null ? null : { [id]: used }, { [id]: fn.pending_approval })[id];
    } catch (e) { console.error('org sponsor breakdown', e); }
  }
  return { success: true, org: o, participants, funnel: fn, by_track: byTrack, by_via: byVia, by_campaign: byCampaign, by_site: bySite, sponsor };
}

// من تنقل دفعتَه الجهةُ الجديدة: إلحاقه القائم في دفعة جهة غير الهدف (لا الدفعة العامة)، والدفعات قبله وبعده للسؤال
async function orgMoveConflicts(ids: string[], targetOrg: string | null) {
  const out = { ids: [] as string[], from: [] as { id: string; name: string }[], to: [] as { id: string; name: string }[], goal: null as any, open: false };
  if (!ids.length) return out;
  const enr: any[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    enr.push(...((must(await db.from('enrollments').select('participant_id, cohort_id, status').in('participant_id', ids.slice(i, i + 150))) ?? []) as any[]).filter((e: any) => e.status !== 'withdrawn'));
  }
  if (!enr.length && !targetOrg) return out;
  const cids = [...new Set(enr.map((e) => e.cohort_id))];
  const cs = (must(await db.from('cohorts').select('id, name, organization_id, is_default').in('id', cids)) ?? []) as any[];
  const byId = new Map(cs.map((c: any) => [c.id, c]));
  const from = new Map<string, string>();
  for (const e of enr) {
    const c: any = byId.get(e.cohort_id);
    if (!c || c.is_default || !c.organization_id || c.organization_id === targetOrg) continue;
    if (!out.ids.includes(e.participant_id)) out.ids.push(e.participant_id);
    from.set(c.id, c.name || '');
  }
  out.from = [...from].map(([id, name]) => ({ id, name }));
  if (out.ids.length || targetOrg) {
    const tc = targetOrg ? (must(await db.from('cohorts').select('*').eq('organization_id', targetOrg)) ?? []) as any[] : [];
    const dc = (must(await db.from('cohorts').select('*').eq('is_default', true)) ?? []) as any[];
    // حيث يستقر فعلًا (org_target_cohort): دفعتها القائمة، ثم استقبالها؛ والاستقبال المغلق يعيده إلى المنصة العامة (closed)
    const intake = tc.find((c: any) => c.is_intake);
    const own = targetOrg ? orgCurrentCohort(tc, targetOrg) || (intake?.status !== 'closed' ? intake : null) : null;
    const to = own || (!targetOrg || intake ? dc[0] : null);
    if (to) out.to = [{ id: to.id, name: to.name || '' }];
    out.open = !!own;
    // جهة بلا دفعة: تُنشأ دفعة استقبالها على برنامج آخر دفعاتها غير المؤرشف، وإلا فالافتراضي (ensure_intake_cohort)
    if (to) out.goal = to;
    else {
      const pids = [...new Set(tc.map((c: any) => c.program_id).filter(Boolean))];
      const kept = new Set((pids.length ? must(await db.from('programs').select('id, archived_at').in('id', pids)) ?? [] : []).filter((x: any) => !x.archived_at).map((x: any) => x.id));
      const last = tc.filter((c: any) => !c.is_default && kept.has(c.program_id)).sort((x: any, y: any) => String(y.starts_on || y.created_at || '').localeCompare(String(x.starts_on || x.created_at || '')))[0];
      out.goal = { id: '', name: '', organization_id: targetOrg, program_id: last?.program_id || await defaultProgramId() };
    }
  }
  return out;
}

// من بينهم من ينتقل إلى برنامج آخر وله تقدم، أو أنهى برنامجه (initiative-archive.ts): نقل الجهة لا يسأل عن رحلته ولا مبادرته، فيُحال
// إلى «نقل إلى دفعة أخرى» وهو يسأل عنهما وينقل الجهة معه
async function programMovers(ids: string[], goal: any): Promise<number> {
  const [{ graduates }, enrollments, progress, cohorts] = await Promise.all([
    finishedMovers(ids, goal),
    allFor(ids, () => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('id')),
    allFor(ids, () => db.from('participant_requirements').select('participant_id').order('participant_id').order('requirement_id')),
    all((f, t) => db.from('cohorts').select('*').order('id').range(f, t)),
  ]);
  const rest = ids.filter((id) => !graduates.has(id)).map((id) => ({ id }));
  return graduates.size + enrollImpact({ participants: rest, enrollments, progress, cohorts }, goal).moved;
}
// من أتم برنامج الدفعة التي سيستقر فيها نفسه: نقله لا يبدأ رحلة جديدة، فيُقال للمدير قبل النقل كما في الإلحاق بدفعة (repeat في
// moveConfirmText). من ليست دفعته تنتقل معه يُحسب إن كان للجهة دفعة يدخلها، ومن هو في جهة الهدف أصلًا لا ينتقل
async function repeatersOf(chosen: string[], target: string, moving: { ids: string[]; goal: any; open: boolean }, before: Map<string, string | null>): Promise<number> {
  const ids = moving.open ? chosen.filter((id) => moving.ids.includes(id) || before.get(id) !== target) : moving.ids;
  if (!ids.length || !moving.goal?.program_id) return 0;
  const finals = await allFor(ids, () => db.from('final_evaluations').select('participant_id, decision').eq('status', 'approved').eq('program_id', moving.goal.program_id).order('participant_id'));
  return new Set((finals as any[]).filter((f) => f.decision !== 'extend').map((f) => f.participant_id)).size;
}
export async function assignOrg(a: Admin, b: Body) {
  requireWrite(a);
  const ids = (Array.isArray(b.participant_ids) ? b.participant_ids : []).map(String);
  if (ids.length > 1000) throw new Fail('الحد 1000 مشارك في النقل الواحد. قسّمهم ثم أعد النقل.');
  const target = b.organization_id ? await orgForMove(String(b.organization_id)) : null;
  if (b.organization_id && !target) throw new Fail('الجهة غير موجودة', 404);
  if (target) refuseInactive(target);
  // ربط كل من كتب اسمًا معينًا في خانة الجهة دفعة واحدة
  // جهة كل منهم قبل الفعل: يُسجَّل معها القرار في سجله (recordOrgDecisions)، ومن كتب اسمًا بلا جهة قبله
  const before = new Map<string, string | null>();
  let chosen: string[] = [];
  if (b.typed_name) {
    // من سيُربط بالاسم (بلا حساب العرض بـlisted)، لحارس نقل الدفعة أدناه
    chosen = (await all((f, t) => listed(db.from('participants').select('id')).is('organization_id', null).eq('organization_name', String(b.typed_name)).order('id').range(f, t))).map((r: any) => String(r.id));
  } else if (ids.length) {
    for (let i = 0; i < ids.length; i += 150) {
      // counting-exempt: جهة كل معرّف مختار قبل الفعل لسجل القرار، والكتابة نفسها بـlisted أعلاه
      for (const r of (must(await db.from('participants').select('id, organization_id').in('id', ids.slice(i, i + 150))) ?? []) as any[]) before.set(String(r.id), r.organization_id ?? null);
    }
    chosen = [...new Set(ids)];
  } else throw new Fail('لم يُحدَّد مشاركون');
  // نقل الجهة انتقال واحد (تصور المرحلة 4، البند 4): من إلحاقه في دفعة جهة غير الهدف تنتقل دفعته معه، بتأكيد صريح
  // ثم بالدالة الذرية transfer_participant (الجهة والإلحاق والمجموعات في معاملة). الإلحاق بالدفعة العامة لا يُعد تعارضًا
  const moving = await orgMoveConflicts(chosen, target?.id || null);
  // مقاعد العقد قبل السؤال وقبل أي كتابة (org-move.ts): كانت رعاية الجهة السابقة تُسحب ثم لا تتسع الجديدة
  const seats = target ? await refuseNoSeats(target, chosen, new Set(moving.ids)) : null;
  const program = moving.ids.length ? await programMovers(moving.ids, moving.goal) : 0;
  if (target && program) {
    const how = moving.open ? 'انقلهم من «نقل إلى دفعة أخرى»' : `ليس لجهة «${target.name}» دفعة مفتوحة: أنشئ دفعة لها، ثم انقلهم إليها من «نقل إلى دفعة أخرى»`;
    const who = program === 1 ? 'لواحد من المحددين تقدم على برنامج غير الذي سينتقل إليه' : `${peopleCount(program)} من المحددين لهم تقدم على برنامج غير الذي سينتقلون إليه`;
    throw new Fail(`لم يُنقل أحد: ${who}. ${how}، فتنتقل الجهة مع الدفعة وتختار ما يحدث للمبادرات.`, 409, 'other_program', { affected: program });
  }
  const repeat = target && b.confirm_move !== true ? await repeatersOf(chosen, target.id, moving, before) : 0;
  if (repeat && !moving.ids.length) throw new Fail(`${moveConfirmText({ repeat })} أكّد النقل إن كان مقصودًا.`, 409, 'confirm_move', { affected: 0, from: [], to: moving.to, repeat });
  if (moving.ids.length && b.confirm_move !== true) {
    const extra = { affected: moving.ids.length, from: moving.from, to: moving.to, ...(repeat ? { repeat } : {}), ...(target && seats ? { seats } : {}) };
    const n = moving.ids.length === 1 ? 'مشاركًا واحدًا' : countAr(moving.ids.length, '', 'مشاركَين', 'مشاركين', 'مشاركًا');
    // فك الجهة يعيدهم إلى المنصة العامة، وعقد خارج مدته يعلّق رعايتهم: يُقالان قبل التأكيد
    const term = target ? contractTerm(target) : null;
    const notes = [program === 1 ? 'لواحد منهم تقدم على برنامج آخر لا ينتقل معه.' : program ? `${peopleCount(program)} لهم تقدم على برنامج آخر لا ينتقل معهم.` : '', repeat ? moveConfirmText({ repeat }) : '', term ? `عقد «${target!.name}» ${term === 'before' ? 'لم يبدأ' : 'انتهت مدته'}، فرعايتهم تنتظر قرارك في الطلبات.` : ''].filter(Boolean).join(' ');
    throw new Fail(`نقل الجهة ينقل ${n} من ${moving.from.map((c) => `«${c.name}»`).join('، ')} إلى ${moving.to.length ? moving.to.map((c) => `«${c.name}»`).join('، ') : 'دفعة الجهة الجديدة'} ${moving.ids.length === 1 ? 'مع جهته' : 'مع جهتهم'}. ${notes ? `${notes} ` : ''}أكّد النقل إن كان مقصودًا.`, 409, 'confirm_move', extra);
  }
  // إلى أي دفعة انتقل كل منهم فعلًا: أثر الانتقال (تمديد، «ينتظرك»، سطر المشارك) لكل دفعة وصل إليها أحد
  const reached = new Map<string, string[]>();
  const reach = (cohortId: string | null, id: string) => { if (cohortId) reached.set(cohortId, [...(reached.get(cohortId) || []), id]); };
  const transferred: string[] = [];
  let broke: unknown = null;
  for (const pid of moving.ids) {
    const r = await db.rpc('transfer_participant', { p_participant: pid, p_actor: a.email, p_org: target?.id || null, p_set_org: true, p_cohort: null });
    if (r.error) { broke = r.error; break; }
    transferred.push(pid);
    reach((Array.isArray(r.data) ? r.data[0] : r.data)?.cohort_id || null, pid);
  }
  // تعذّر قبل أن ينتقل أحد: لا شيء كُتب. وبعد من انتقل: تُسوّى رعايتهم ثم يُقال للمدير كم انتقل، فلا يبقى أحد بين جهتين
  if (broke && !transferred.length) throw broke;
  // الباقون على دفعات من 150 فلا يطول العنوان، وما كُتب قبل تعذّرٍ يُسوّى كذلك. جهة العمل يكتبها المشارك ولا تُستبدل
  // حساب العرض لا يُربط بجهة أبدًا (listed، وقيد participants_demo_no_org)
  const left = broke ? [] : chosen.filter((id) => !transferred.includes(id));
  const rest: string[] = [];
  for (let i = 0; i < left.length && !broke; i += 150) {
    let q = listed(db.from('participants').update({ organization_id: target?.id || null, org_via: target ? 'admin' : null })).in('id', left.slice(i, i + 150));
    if (b.typed_name) q = q.is('organization_id', null).eq('organization_name', String(b.typed_name));   // من ارتبط بجهة في الأثناء لا يُمس
    const r = await q.select('id');
    if (r.error) broke = r.error; else rest.push(...((r.data || []) as any[]).map((x: any) => String(x.id)));
  }
  if (broke && !transferred.length && !rest.length) throw broke;
  const moved = [...rest, ...transferred];
  // النقل أو الفك يُلغي إعفاء الراعي السابق وطلبه المعلق، والقرار في سجل كل مشارك، ثم تثبت الجهة الجديدة إعفاءها (settleOrgChange).
  // والنقل إليها فعل صريح يعيد رعايتها بعد سحب سابق أو رفض طلب مقعد فيها (P1-06). والعدّ لما أخذ مقعدًا وحده (SEATED)
  const s = await settleOrgChange(a.email, moved, before, target?.id || null);
  // من في المنصة العامة يدخل دفعة جهته كما يفعل الرمز والرابط، بعد تثبيت رعايته
  if (target) for (const id of rest) { const got = await placeAfterLink(id, a.email, s.pins.get(id) ?? null); if (['moved', 'placed'].includes(got.outcome)) reach(got.cohort_id, id); }
  for (const [cohortId, people] of reached) await afterCohortMove(a, people, cohortId);
  const seated = pinned(s.pins);
  await audit('admin', a.email, 'participant.org', 'organizations', target?.id || 'none', null, { count: moved.length, typed_name: b.typed_name || null, revoked_sponsor: s.revoked, pinned: seated, closed_requests: s.closed });
  if (broke) { console.error('assign org stopped:', broke); throw partialMove(moved.length, chosen.length); }
  const result = target ? await moveResult(moved, target.id, s.pins).catch((e) => { console.error('move result:', e); return null; }) : null;
  return { success: true, moved: moved.length, revoked_sponsor: s.revoked, pinned: seated, closed_requests: s.closed, organization: target?.name || null, ...(result ? { result } : {}) };
}

// ── نظرة عامة ──
export async function overview(b: Body = {}) {
  const people = await all((f, t) => orgFilter(db.from('participants').select('id, status, organization_id, organization_name, org_via, created_at, last_login_at'), b.org).order('id').range(f, t));
  // من مستواه مبدئي لا يُعدّ «معتمدًا» ولا في توزيع المستويات والمسارات
  const provisional = await provisionalSet(b.org ? people.map((r: any) => r.id) : null);
  const data = flagRows(people as any[], provisional);
  const byStatus: Record<string, number> = {};
  for (const r of data || []) byStatus[r.status] = (byStatus[r.status] || 0) + 1;
  const ids = new Set((data || []).map((r: any) => r.id));
  // مع تصفية الجهة تُقرأ صفوف مشاركيها فقط، وبدونها الكل
  const scope = b.org ? [...ids] as string[] : null;
  // الحالة المحسوبة (programState في logic.js): «في البرنامج» إلحاق نشط في دفعة بدأت، و«أنهى البرنامج» اجتياز ختامي معتمد.
  // قراءة وحدها، والحالة المخزنة لا تُمس. تعذّر القراءة يعيد null فتعود الواجهة إلى العدّ بالحالة المخزنة
  const statesOf = () => programStates(data || [], scope).catch((e) => { console.error('overview program state:', e); return null; });
  // قاموس الأرقام (metrics.js): المصدر الواحد لـ«المسجلون» و«في البرنامج» و«بانتظار اعتماد القبول» وغيرها في كل الشاشات
  const metricsFrom = (states: Map<string, string> | null) => metricsOf(states ? (data || []).map((r: any) => ({ ...r, program_state: states.get(r.id) })) : data || [], { states: !!states });
  // only: 'metrics' (مكتب اليوم لا يقرأ من هذا الرد إلا قاموس الأرقام): المشاركون وحالتهم المحسوبة وحدهما، بلا المصفوفة
  // والمسارات والقياس والكتاب والنماذج والنقاط. الحساب نفسه (statesOf وmetricsFrom) فلا يختلف رقم بين الردين
  if (b.only === 'metrics') {
    const states = await statesOf();
    return { success: true, only: 'metrics', total: (data || []).length, by_program: states ? tallyStates(states) : null, metrics: metricsFrom(states) };
  }
  // القراءات المستقلة معًا لا واحدة بعد أخرى: كل منها رحلة إلى القاعدة. وعدّ المراجعات بفلتر الجهة نفسه الذي تُحسب به
  // بقية الأرقام، وبلا حساب العرض كقائمة المراجعة
  const [{ count: pendingReviews }, gridAll, { data: tracks }, states, more] = await Promise.all([
    scopeOrg(listed(db.from('participant_requirements')
      .select('participant_id, participants!inner(organization_id, is_demo)', { count: 'exact', head: true }).eq('status', 'submitted'), 'participants'), b.org, 'participants.organization_id'),
    allFor(scope, () => db.from('placements').select('participant_id, dimension, level').order('participant_id').order('dimension')),
    db.from('tracks').select('key, title_ar'),
    statesOf(),
    overviewMore(scope, ids),
  ]);
  // بلا تصفية الجهة تُقرأ الصفوف كلها، فتُحصر هنا في من يُعدّون (ids من orgFilter): مصفوفة المستويات والمسارات والمستوى
  // العام كانت تعدّ حساب العرض وحساب الاختبار (تصور الحساب التجريبي 2026-11-19، المرحلة 0)
  const grid = (gridAll as any[]).filter((p: any) => ids.has(p.participant_id) && !provisional.has(p.participant_id));
  const matrix: Record<string, Record<string, number>> = {};
  for (const d of DIMENSIONS) matrix[d] = Object.fromEntries(LEVELS.map((l) => [l, 0]));
  for (const p of grid) matrix[p.dimension][p.level]++;
  // أكثر المسارات مشاركين
  const lv: Record<string, Record<string, string>> = {};
  for (const p of grid) (lv[p.participant_id] ||= {})[p.dimension] = p.level;
  const byTrack: Record<string, number> = {};
  for (const x of Object.values(lv)) { const k = trackKey(x); if (k) byTrack[k] = (byTrack[k] || 0) + 1; }
  const titles = Object.fromEntries((tracks || []).map((t: any) => [t.key, t.title_ar]));
  const top_tracks = Object.entries(byTrack).sort((a, c) => c[1] - a[1]).slice(0, 6).map(([key, n]) => ({ key, n, title: titles[key] || null }));
  const rows = data || [];
  const weekAgo = Date.now() - 7 * 864e5;
  // المستوى العام الواحد لكل مشارك اكتملت أطره الثلاثة
  const overall: Record<string, number> = Object.fromEntries(LEVELS.map((l) => [l, 0]));
  for (const x of Object.values(lv)) { if (Object.keys(x).length === DIMENSIONS.length) { const o = overallLevel(x); if (o) overall[o]++; } }
  // الجهات ومصادر الانتساب
  const orgN: Record<string, { name: string; n: number }> = {};
  const via: Record<string, number> = {};
  for (const r of rows) {
    if (r.organization_id) (orgN[r.organization_id] ||= { name: r.organization_name || '', n: 0 }).n++;
    const v = r.organization_id ? (r.org_via || 'none') : 'unassigned';
    via[v] = (via[v] || 0) + 1;
  }
  const top_orgs = Object.entries(orgN).sort((a, c) => c[1].n - a[1].n).slice(0, 6).map(([id, o]) => ({ id, ...o }));
  const by_program = states ? tallyStates(states) : null;
  const metrics = metricsFrom(states);
  return {
    success: true, total: rows.length, by_status: byStatus, pending_reviews: pendingReviews ?? 0, matrix,
    funnel: funnel(rows), top_tracks, tracks_used: Object.keys(byTrack).length,
    new_week: rows.filter((r: any) => Date.parse(r.created_at) > weekAgo).length,
    active_week: rows.filter((r: any) => r.last_login_at && Date.parse(r.last_login_at) > weekAgo).length,
    overall, top_orgs, orgs_count: Object.keys(orgN).length, via, by_program, metrics,
    ...more,
  };
}

const tallyStates = (states: Map<string, string>) => {
  const out: Record<string, number> = { before: 0, approved: 0, in_program: 0, completed: 0, out: 0 };
  for (const s of states.values()) out[s] = (out[s] || 0) + 1;
  return out;
};
// الحالة المحسوبة لكل من يُعدّون في النظرة العامة: الإلحاقات والدفعات والتقييمات الختامية المعتمدة، قراءة فقط
async function programStates(rows: any[], scope: string[] | null) {
  const keep = new Set(rows.map((r: any) => r.id));
  const [enr, cohorts, finals] = await Promise.all([
    allFor(scope, () => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('participant_id').order('cohort_id')),
    db.from('cohorts').select('id, is_default, starts_on').then((r: any) => (must(r) ?? []) as any[]),
    allFor(scope, () => db.from('final_evaluations').select('participant_id, status, decision').eq('status', 'approved').order('participant_id')),
  ]);
  const enrBy = new Map<string, any[]>();
  for (const e of enr as any[]) if (keep.has(e.participant_id)) { if (!enrBy.has(e.participant_id)) enrBy.set(e.participant_id, []); enrBy.get(e.participant_id)!.push(e); }
  const finalBy = new Map<string, any>();
  for (const f of finals as any[]) if (keep.has(f.participant_id) && !finalPassed(finalBy.get(f.participant_id))) finalBy.set(f.participant_id, f);
  const today = new Date().toISOString();
  return new Map<string, string>(rows.map((p: any) => [p.id, programState(p, enrBy.get(p.id) || [], cohorts, finalBy.get(p.id) || null, today)]));
}

// القياس والكتاب والنماذج لمجموعة مشاركين
// ids = null: كل المشاركين. القراءة بصفحات، فلا تقف الأرقام عند أول 1000 صف
// keep: من يُعدّون (orgFilter). ids = null يقرأ صفوف الجميع، فتُحصر بعد القراءة فيهم، فلا يدخل القياس ولا الكتاب ولا النماذج
// ولا النقاط حساب عرض ولا حساب اختبار
async function overviewMore(ids: string[] | null, keep: Set<string>) {
  const only = (rows: any[]) => rows.filter((r) => keep.has(r.participant_id));
  const [as, p, s, ledger] = (await Promise.all([
    // counting-exempt: تُحصر الصفوف بعد القراءة في من يُعدّون (only بـkeep من orgFilter)
    allFor(ids, () => db.from('assessments').select('id, participant_id, instruments(key, kind, title_ar, active), assessment_results(dimension, composite_pct)').eq('status', 'submitted').order('id')),
    allFor(ids, () => db.from('handbook_progress').select('participant_id, quiz_score, quiz_total').order('participant_id').order('module_id')),
    allFor(ids, () => db.from('model_submissions').select('participant_id, status, rating, submitted_at, learning_models(key)').order('id')),
    allFor(ids, () => db.from('points_ledger').select('participant_id, points').order('id')),
  ])).map(only);
  // القياس: لكل أداة عدد من أنهوها ومتوسط النسبة المركبة لكل إطار
  const inst: Record<string, any> = {};
  for (const a of as) {
    const k = a.instruments?.key || '?';
    const x = (inst[k] ||= { key: k, kind: a.instruments?.kind, title: a.instruments?.title_ar, active: !!a.instruments?.active, n: 0, sum: {}, cnt: {} });
    x.n++;
    for (const r of a.assessment_results || []) if (r.composite_pct != null) { x.sum[r.dimension] = (x.sum[r.dimension] || 0) + Number(r.composite_pct); x.cnt[r.dimension] = (x.cnt[r.dimension] || 0) + 1; }
  }
  const instruments = Object.values(inst).map((x: any) => ({
    key: x.key, kind: x.kind, title: x.title, active: x.active, n: x.n,
    avg: Object.fromEntries(DIMENSIONS.map((d) => [d, x.cnt[d] ? Math.round(x.sum[d] / x.cnt[d]) : null])),
  }));
  // الكتاب والنماذج والنقاط
  const rated = s.filter((x) => x.rating);
  const pts: Record<string, number> = {};
  for (const r of ledger) pts[r.participant_id] = (pts[r.participant_id] || 0) + r.points;
  const ranks = Object.fromEntries(RANKS.map((r: any) => [r.title, 0]));
  for (const n of Object.values(pts)) ranks[rankFor(n).title]++;
  const totals = Object.values(pts);
  return {
    instruments,
    // بطاقات تنتظر المستشار أكثر من يومي عمل (staleCards، السطر نفسه في الملخص اليومي)
    stale_cards: staleCards(s),
    book: {
      readers: new Set(p.map((x) => x.participant_id)).size, chapters: p.length,
      accuracy: p.reduce((a, x) => a + x.quiz_total, 0) ? Math.round((p.reduce((a, x) => a + x.quiz_score, 0) / p.reduce((a, x) => a + x.quiz_total, 0)) * 100) : null,
      submitted: s.filter((x) => x.status !== 'draft').length, to_review: s.filter((x) => x.status === 'submitted').length,
      drafts: s.filter((x) => x.status === 'draft').length,
      rating: rated.length ? Math.round((rated.reduce((a, x) => a + x.rating, 0) / rated.length) * 10) / 10 : null,
      points_avg: totals.length ? Math.round(totals.reduce((a, n) => a + n, 0) / totals.length) : 0, ranks,
    },
  };
}

// ── المشاركون ──
// حد القوائم واحد، والرد يقول صراحةً إن بُلغ (capped) فتنبّه اللوحة أن ما بعده لا يُرى إلا ببحث على الخادم
export const LIST_LIMIT = 500;
export const capInfo = (rows: any[], limit = LIST_LIMIT) => (rows.length >= limit ? { capped: true, limit } : {});
/** حد أمان لقائمة المشاركين وحدها: فوقه تقول الشاشة إنها ناقصة */
export const PEOPLE_LIMIT = 10_000;
export async function participants(b: Body, a: Admin | null = null) {
  const make = () => {
    // counting-exempt: قائمة المشاركين تُصفّى في السطر الذي يلي الاستعلام بـlistFilter (listed وفلتر الجهة)
    let q = db.from('participants')
      .select('id, full_name, email, phone, job_title, organization_id, organization_name, years_experience, status, created_at, last_login_at, is_test, merged_into, placements(' + PLACEMENT_COLS + ')')
      .order('created_at', { ascending: false }).order('id');
    q = listFilter(q, b.org);
    if (b.status) q = q.eq('status', String(b.status));
    if (b.search) {
      // الجوال بأي صيغة يُكتب بها (phoneNeedle، المصدر نفسه لبحث المتصفح): أرقام وحدها تُطابق الرقم المحفوظ دوليًا
      const phone = phoneNeedle(b.search);
      // القارئ لا يبحث بالبريد ولا الجوال: تطابق النتيجة يكشفهما
      const contact = !a || canWrite(a);
      if (phone) q = q.or(`full_name.ilike.%${phone}%,organization_name.ilike.%${phone}%${contact ? `,email.ilike.%${phone}%,phone.ilike.%${phone}%` : ''}`);
      // كل كلمة شرط وحدها («أحمد القحطاني» يجد «أحمد محمد القحطاني»)، والهمزات والتاء المربوطة بأي شكل (likeWord)
      else for (const w of foldWords(b.search).slice(0, 6).map(likeWord).filter(Boolean)) q = q.or(`full_name.ilike.%${w}%,${contact ? `email.ilike.%${w}%,` : ''}organization_name.ilike.%${w}%`);
    }
    return q;
  };
  // likeWord أوسع من المطلوب: الحسم بالمطابق نفسه الذي تستعمله القائمة في المتصفح
  const hit = b.search && !phoneNeedle(b.search) ? searchMatcher(b.search) : null;
  const keep = (r: any) => !hit || hit([r.full_name, !a || canWrite(a) ? r.email : '', r.organization_name].filter(Boolean).join(' '));
  // الجميع لا أحدث خمسمئة (المرحلة 1ج، 2027-01-02): الأعداد والتصفية و«تحديد الكل» في اللوحة من القائمة كلها، تُقرأ صفحات من ألف
  const fetched: any[] = [];
  for (let from = 0; from < PEOPLE_LIMIT; from += 1000) {
    const page = (must(await make().range(from, from + 999)) ?? []) as any[];
    fetched.push(...page);
    if (page.length < 1000) break;
  }
  let rows = fetched.filter(keep);
  // brief: البحث السريع واختيار الأسماء يحتاجان الاسم والتواصل وحدهما، فلا يُحسب لهما تقدم ولا حكم
  if (b.brief) return { success: true, participants: contactFor(a, rows).map(({ placements: _p, ...r }: any) => r), ...capInfo(fetched, PEOPLE_LIMIT) };
  // مرحلة المبادرة لكل مشارك (initiativeStageKey عبر initiativeStatusFor، المصدر نفسه لقائمة المبادرات)، بلا بناء حي ولا بناء للاكتمال: المفتاح لا يحتاجهما.
  // b.stage يصفّي بها (تصور صفحة المبادرات، المرحلة 1أ)
  const { initiativeStatusFor } = await import('./capstone.ts');
  const init = await initiativeStatusFor(rows.map((r) => r.id), { live: false, completeness: false }).catch(() => ({} as Record<string, { stage: string }>));
  if (b.stage) rows = rows.filter((r) => init[r.id]?.stage === String(b.stage));
  // أسماء المسارات المعروضة (displayTitles، المصدر نفسه الذي تقرؤه لوحة الجهة) لتسمية المسار في القائمة بدل رمزه (المرحلة 9)؛ تعذّرها لا يُسقط القائمة
  const [progress, active, shownTitles] = await Promise.all([baselineProgress(rows.map((r) => r.id)), lastActiveFor(rows), displayTitles().catch(() => ({} as Record<string, { ar: string | null }>))]);
  // دفعة كل مشارك بالقاعدة نفسها التي تحكم رحلته (pickCohort): تسجيله الصريح، ثم دفعة جهته، ثم الافتراضية. لفلتر «الدفعات» في القائمة
  const [cohorts, enr] = await Promise.all([
    db.from('cohorts').select('id, name, status, is_default, organization_id, program_id, starts_on, ends_on, created_at').then((r) => (r.data || []) as any[]),
    allFor(rows.map((r) => r.id), () => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('participant_id').order('cohort_id')).catch(() => [] as any[]),
  ]);
  const enrBy = new Map<string, any[]>();
  for (const e of enr as any[]) { if (!enrBy.has(e.participant_id)) enrBy.set(e.participant_id, []); enrBy.get(e.participant_id)!.push(e); }
  const cohortId = (r: any) => pickCohort({ enrollments: enrBy.get(r.id) || [], cohorts, organizationId: r.organization_id || null }).cohort?.id || null;
  const ids = rows.map((r) => r.id);
  const cohortOf = new Map((cohorts || []).map((c: any) => [c.id, c]));
  const onboarding = new Map(rows.map((r) => [r.id, onboardingOf({ ...r, level_provisional: approvalOf(r.placements).provisional }, progress[r.id]?.id ? progress[r.id] : null)]));
  // عمود «بانتظار» وحكمه من دالة «أين هو الآن» (whereNowFor).
  const where = await whereNowFor(rows, { cohortFor: (r) => cohortOf.get(cohortId(r)) || null, active, onboarding });
  // effort وretake من سجل القياس نفسه (المصدر الواحد): وسم المستعجل وفلتره، وطلب الإعادة القائم
  // جهة العمل والدولة بقراءة مستقلة: قبل الترحيل 20261130300000 تغيب فتُعرض فارغة ولا تسقط القائمة
  // «قد يكون مكررًا» للإدارة وحدها (duplicates.ts): نظراء كل حساب بالاسم المطبَّع في جهته ودفعته
  const [emp, dups] = await Promise.all([employerRows(ids), suspectedDuplicates()]);
  return { success: true, participants: contactFor(a, rows).map((r) => {
    const g = progress[r.id] || null;
    return { ...r, initiative_stage: init[r.id]?.stage ?? null, employer_name: emp.get(r.id)?.employer_name ?? null, country: emp.get(r.id)?.country ?? null, last_active_at: active[r.id] ?? r.last_login_at ?? null, cohort_id: cohortId(r), org_cohort: orgCohortState(r.organization_id, cohortOf.get(cohortId(r)) || null), waiting: where.get(r.id), onboarding: onboarding.get(r.id), effort: g?.status === 'submitted' ? g.effort || null : null, retake: g?.retake || null, can_retake: canRequestRetake(r, g?.id ? g : null), maybe_duplicate_of: dups.get(r.id) || [] };
  }), cohorts: cohorts.map((c) => ({ id: c.id, name: c.name })), track_titles: Object.fromEntries(Object.entries(shownTitles).filter(([, v]) => v?.ar).map(([k, v]) => [k, v.ar])), ...capInfo(fetched, PEOPLE_LIMIT) };
}

/**
 * «أين هو الآن» لصفوف مشاركين: من ينتظر من، والحكم (now.js). مصدر واحد لقائمة المشاركين ولعدد المتوقفين في الرئيسية وصفحتهم،
 * فلا يختلف الرقمان. failed: تعذّرت قراءة ما يحكم به، فلا يُقال عن أحد «متوقف» بلا علم
 */
export async function whereNowFor(rows: any[], { cohortFor, active, onboarding, journeys = true, now = Date.now() }: { cohortFor: (r: any) => any; active: Record<string, string | null>; onboarding: Map<string, any>; journeys?: boolean; now?: number }) {
  const ids = rows.map((r) => r.id);
  let failed = false;
  const miss = () => { failed = true; return [] as any[]; };
  const [wReqs, wModels, iCards, iDocs] = await Promise.all([
    allFor(ids, () => db.from('participant_requirements').select('participant_id, status').in('status', ['submitted', 'returned']).order('participant_id').order('requirement_id')).catch(miss),
    allFor(ids, () => db.from('model_submissions').select('participant_id, status, learning_models(capstone_sort)').in('status', ['submitted', 'returned']).order('participant_id').order('id')).catch(miss),
    // المبادرة بكل حالاتها (لا المسلَّم والمُعاد وحدهما): ما لم يُسلَّم بعد يظهر «عند المشارك» لا «لا شيء معلق» (تصور 2026-12-13)
    allFor(ids, () => db.from('model_submissions').select('participant_id, status, submitted_at, updated_at, learning_models!inner(key)').eq('learning_models.key', CARD_KEY).order('participant_id').order('id')).catch(miss),
    allFor(ids, () => db.from('capstones').select('participant_id, status, readiness, updated_at').order('participant_id')).catch(miss),
  ]);
  const by = (xs: any[]) => { const m = new Map<string, any[]>(); for (const x of xs) { if (!m.has(x.participant_id)) m.set(x.participant_id, []); m.get(x.participant_id)!.push(x); } return m; };
  const [reqBy, modBy, cardBy, docBy] = [by(wReqs as any[]), by(wModels as any[]), by(iCards as any[]), by(iDocs as any[])];
  const one = (r: any, journey: any[]) => whereNow({
    journey, participant: { ...r, last_active_at: active[r.id] ?? r.last_login_at ?? null }, cohort: cohortFor(r), onboarding: onboarding.get(r.id) || null,
    waiting: waitingCounts({ status: r.status, requirements: reqBy.get(r.id) || [], models: modBy.get(r.id) || [], capstone: docBy.get(r.id)?.[0] || null }),
    initiative: initiativeOf(cardBy.get(r.id) || [], docBy.get(r.id)?.[0] || null),
  }, now);
  const sprints = journeys ? await sprintJourneys(rows, cohortFor) : new Map<string, any[]>();
  const got = new Map(rows.map((r) => [r.id, one(r, sprints.get(r.id) || [])]));
  // من بدا متوقفًا وهو في البرنامج تُقرأ رحلته: قد يكون ما يوقفه حضورًا لم تسجله الإدارة، فالكرة عندها (attendanceHold) كما في ملفه
  const check = journeys ? rows.filter((r) => got.get(r.id)?.verdict.state === 'stuck' && ['placed', 'enrolled'].includes(r.status) && !sprints.has(r.id)) : [];
  const rowOf = new Map(rows.map((r) => [r.id, r]));
  for (const [id, journey] of await readJourneys(check.map((r) => r.id))) got.set(id, one(rowOf.get(id), journey));
  const out = new Map<string, any>();
  for (const [id, w] of got) {
    const verdict = failed && w.verdict.state === 'stuck' ? { state: 'none', text: '' } : w.verdict;
    out.set(id, { ...w.waiting_on, verdict, quiet_days: w.last_activity.quiet_days });
  }
  return Object.assign(out, { failed });
}

// رحلات من هم في برنامج سبرنتات وحدهم، لحكم «متأخر» في القائمة كما في الملف (overdueSprint في now.js). بلا برنامج سبرنتات لا يُقرأ إلا
// استعلام واحد، وتعذّرها يعيد الحكم إلى ما كان عليه ولا يُسقط القائمة
async function sprintJourneys(rows: any[], cohortFor: (r: any) => any): Promise<Map<string, any[]>> {
  const out = new Map<string, any[]>();
  try {
    const programs = new Set(((must(await db.from('journey_stages').select('program_id, rules').not('rules->sprint', 'is', null)) || []) as any[]).filter(isSprint).map((s) => s.program_id));
    if (!programs.size) return out;
    const ids = rows.filter((r) => ['placed', 'enrolled'].includes(r.status)).filter((r) => { const c = cohortFor(r); return c?.starts_on && !c.is_default && programs.has(c.program_id); }).map((r) => r.id);
    if (!ids.length) return out;
    return await readJourneys(ids);
  } catch (e) { console.error('participants sprints', e); }
  return out;
}
// رحلات معرّفات من القائمة المصفاة نفسها، بقراءة مجمّعة. رحلة تعذّرت لا تُسقط حكم غيرها
async function readJourneys(ids: string[]): Promise<Map<string, any[]>> {
  const out = new Map<string, any[]>();
  if (!ids.length) return out;
  try {
    // counting-exempt: صفوف معرّفات من القائمة المصفاة نفسها (listFilter)، لا عدّ
    const full = await allFor(ids, () => db.from('participants').select('*').order('id'), 'id') as any[];
    const defs = new Map();
    await withBatchedReads(ids, () => Promise.all(Array.from({ length: 8 }, async () => {
      for (let p = full.shift(); p; p = full.shift()) {
        try { out.set(p.id, ((await journeyFor(p, { lite: true, defs })) as any).journey || []); } catch (e) { console.error('participants journey', p.id, e); }
      }
    })));
  } catch (e) { console.error('participants journeys', e); }
  return out;
}

// جهة العمل والدولة لمعرّفات (الترحيل 20261130300000). تعذّر القراءة (العمود غائب) يعيد خريطة فارغة
export async function employerRows(ids: string[]) {
  const m = new Map<string, { employer_name: string | null; country: string | null }>();
  if (!ids.length) return m;
  // counting-exempt: عمودان لمعرّفات يمررها المستدعي من قائمته المصفاة (listFilter)، لا عدّ
  const got = await allFor(ids, () => db.from('participants').select('id, employer_name, country').order('id'), 'id').catch(() => [] as any[]);
  for (const r of got as any[]) m.set(r.id, { employer_name: r.employer_name ?? null, country: r.country ?? null });
  return m;
}

// تقرير «بيانات الجهة الناقصة» (إجراء مالك، تصور المرحلة 4): الجهات الحقيقية لا تُسترجع آليًا، فتُجمع ممن تنقصه
// جهة العمل أو الدولة. محسوبون وحدهم (counted: لا حساب عرض ولا اختبار)، والجهة الراعية لكل صف ليُراسَل منسقها
export async function employerGapsReport(b: Body) {
  const rows = (must(await scopeOrg(counted(db.from('participants').select('*').order('created_at', { ascending: false }).limit(LIST_LIMIT * 4)), b.org)) ?? []) as any[];
  if (rows.length && !('country' in rows[0])) throw new Fail('التقرير يحتاج ترحيل جهة العمل والدولة (20261130300000)', 503, 'employer_unavailable');
  const out = rows.map((p) => ({ id: p.id, full_name: p.full_name, email: p.email, organization_id: p.organization_id || null, organization_name: p.organization_name || null,
    employer_name: p.employer_name || null, country: p.country || null, gaps: employerGaps(p) })).filter((r) => r.gaps.length);
  return { success: true, total: rows.length, missing: out.length,
    missing_employer: out.filter((r) => r.gaps.includes('employer')).length, missing_country: out.filter((r) => r.gaps.includes('country')).length, rows: out, ...capInfo(rows, LIST_LIMIT * 4) };
}

// آخر نشاط فعلي لكل مشارك (last-active.js): الأحدث من آخر دخول ومن آخر استعمال لجلساته (auth_sessions.last_seen_at).
// لقائمة المشاركين وملف المشارك. تعذّر قراءة الجلسات لا يُسقط القائمة: يبقى آخر دخول
export async function lastActiveFor(rows: { id: string; last_login_at?: string | null }[]) {
  const seen: Record<string, string[]> = {};
  const got = await allFor(rows.map((r) => r.id), () => db.from('auth_sessions').select('participant_id, last_seen_at').not('last_seen_at', 'is', null).order('participant_id').order('id')).catch(() => [] as any[]);
  for (const x of got as any[]) (seen[x.participant_id] ||= []).push(x.last_seen_at);
  return Object.fromEntries(rows.map((r) => [r.id, lastActive(r.last_login_at, seen[r.id] || [])])) as Record<string, string | null>;
}

// التذكير اليدوي لمن تعثر صار في المحرك الموحد (nudges.ts): المعاينة والإرسال والسجل لكل المراحل ولكل مرسل

export async function baselineProgress(ids: string[], backfill = 25) {
  const out: Record<string, any> = {};
  if (!ids.length) return out;
  // counting-exempt: تقدم قياس معرّفات يمررها المستدعي من قائمته المصفاة (listFilter)، لا عدّ
  const as = await allFor(ids, () => db.from('assessments')
    .select('id, participant_id, instrument_id, status, started_at, submitted_at, form, effort, retake_requested_at, retake_reason, instruments!inner(kind), assessment_answers(count)')
    .eq('instruments.kind', 'baseline').order('started_at', { ascending: false }).order('id'));
  const latest = new Map<string, any>();
  const all = new Map<string, any[]>();
  for (const a of as) {
    if (!all.has(a.participant_id)) all.set(a.participant_id, []);
    all.get(a.participant_id)!.push(a);
    if (a.status !== 'void' && !latest.has(a.participant_id)) latest.set(a.participant_id, a);
  }
  const instIds = [...new Set([...latest.values()].map((a) => a.instrument_id))];
  const qs = await allFor(instIds, () => db.from('questions').select('instrument_id, form').eq('active', true).order('id'), 'instrument_id');
  // ما سُلّم ولم يُحفظ مؤشره يُحسب ويُحفظ عند أول قراءة، بحد لكل طلب (backfill) حتى لا تثقل القائمة
  for (const [pid, list] of all) {
    const a = latest.get(pid) || null;
    let effort = a?.effort ?? null;
    if (a && a.status === 'submitted' && !effort && backfill > 0) { backfill -= 1; effort = await saveEffort(a).catch(() => null); }
    out[pid] = {
      ...(a ? {
        id: a.id, status: a.status, started_at: a.started_at, submitted_at: a.submitted_at,
        answered: Number(a.assessment_answers?.[0]?.count) || 0,
        total: servedTotal(qs.filter((x: any) => x.instrument_id === a.instrument_id), a.form),
      } : {}),
      effort, retake: openRetake(list),
    };
  }
  return out;
}

// دليل الفريق: الوحدة المشتركة staff-people.ts (يقرؤها مسار المبادرة كذلك)
const journeyPeople = staffPeople;

// من اعتمد كل بند ومن تدخّل في كل مرحلة وصفته ومتى (ملف الرحلة الموحد، المرحلة 2). للإدارة وحدها: يُستدعى من فرع الإدارة في
// participantFile لا من participant() الذي يبني عليه ملف الخبير أيضًا، فلا تخرج أسماء الفريق ولا أسباب التدخّل للخبير.
// الأسماء في استعلام واحد لكل جدول، والبريد لا يخرج، وتدخّلات برنامجه الحالي وحده (القاعدة نفسها في participant.ts)
export async function journeyWho(participantId: string, journey: any, programId: string | null) {
  if (!Array.isArray(journey)) return journey;
  return (await journeyFile(participantId, { journey, program: { id: programId } })).journey;
}

// سجل الرحلة (المرحلة 3) مع «من اعتمد» في قراءة واحدة: المصادر نفسها، ودليل فريق واحد لكل البُرُد، واستعلام واحد لقرارات
// كتاب القائد (submission.review بمعرّفات تسليماته). للإدارة وحدها كما journeyWho، ولا يمس ملف الخبير ولا المنسق
// scope: الجمهور وسياقه (journey-scope.js)، والناتج بنطاقه دائمًا فلا يخرج الفاعل الخام لأحد. الإدارة افتراضًا كما كانت
export async function journeyFile(participantId: string, base: any, capItems: any[] = [], scope: { audience: 'admin' | 'expert' | 'coord'; ctx?: any; ledgerOnly?: boolean; mute?: { req: (r: any) => boolean; stage: (key: any) => boolean } } = { audience: 'admin' }) {
  const journey = base?.journey;
  const programId = base?.program?.id || null;
  const safe = (q: any) => q.then((r: any) => r.data || [], () => []);
  const subIds = ((base?.models || []) as any[]).map((s) => s?.id).filter(Boolean).map(String);
  const ledgerOn = Array.isArray(base?.models);
  // تغيير الخبير وإسناد البطاقة إلى الفريق يُسجَّلان على الطلب والتسليم لا على المشارك: تُقرأ بمعرّفاتهما (المرحلة 6)
  const reqIds = ledgerOn ? ((await safe(db.from('expert_requests').select('id').eq('participant_id', participantId))) as any[]).map((x) => String(x.id)) : [];
  const ctlIds = [...subIds, ...reqIds];
  const [reqs0, ovr, reviews, history0, returned, ctlHist] = await Promise.all([
    safe(db.from('participant_requirements').select('requirement_id, status, note, reviewed_by, reviewed_at, completed_at').eq('participant_id', participantId)),
    safe(db.from('participant_stage_overrides').select('program_id, stage_key, action, note, by_email, created_at').eq('participant_id', participantId)),
    subIds.length ? safe(db.from('audit_log').select('entity_id, action, actor_type, actor, after, created_at').eq('entity', 'model_submissions').eq('action', 'submission.review').in('entity_id', subIds).limit(500)) : Promise.resolve([]),
    // معالم الراعي والتسكين باستعلام موجّه، لا من الخط الزمني العام المقصوص عند 150 صفًا (نشاط المشارك نفسه يزاحمها فيه)
    ledgerOn ? safe(db.from('audit_log').select('action, actor_type, actor, after, created_at').eq('entity_id', participantId).in('action', [...LEDGER_AUDIT_ACTIONS]).limit(200)) : Promise.resolve([]),
    // ملاحظة الإعادة الأخيرة لما هو مُعاد الآن (النموذج والبطاقة): feedback_ar يراها الفريق أصلًا في المراجعة
    subIds.length ? safe(db.from('model_submissions').select('id, feedback_ar').in('id', subIds).eq('status', 'returned')) : Promise.resolve([]),
    ledgerOn && ctlIds.length ? safe(db.from('audit_log').select('action, actor_type, actor, after, created_at').in('entity_id', ctlIds).in('action', [...LEDGER_ENTITY_ACTIONS]).limit(200)) : Promise.resolve([]),
  ]);
  // mute (جهة المشارك في برنامج السبرنتات، orgMute): ما يخص سبرنتاته لا يدخل السجل أصلًا
  const mute = scope.mute || null;
  const reqs = mute ? (reqs0 as any[]).filter((r) => !mute.req(r)) : reqs0;
  const history = [...(history0 as any[]), ...(ctlHist as any[])].filter((h) => !(mute && h?.action === 'due.extend' && mute.stage(h.after?.stage_key))
    // والجهة لا ترى تمديد مرحلة ليست في رحلته الآن (برنامج سابق): اسمها قد يكون سبرنتًا خاصًا
    && !(scope.audience === 'coord' && h?.action === 'due.extend' && h.after?.stage_key && Array.isArray(journey) && !journey.some((s: any) => s.key === h.after.stage_key)));
  const returnNotes = new Map((returned as any[]).filter((x) => x?.feedback_ar).map((x) => [String(x.id), String(x.feedback_ar)]));
  const participantEmail = base?.participant?.email || null;
  const overrides = (ovr as any[]).filter((o) => (!programId || o.program_id === programId) && !mute?.stage(o.stage_key));
  const emails = [...new Set([...whoEmails(reqs as any[], overrides), ...ledgerEmails({ capItems, reviews: reviews as any[], history: history as any[], participantEmail })])];
  const people = await journeyPeople(emails);
  // ledgerOnly (المنسق): السجل وحده، بلا «من اعتمد» على المراحل
  const annotated = scope.ledgerOnly ? null : Array.isArray(journey) ? annotateJourney(journey, { reqs: reqs as any[], overrides, people }) : journey;
  const ledger = journeyLedger({
    participantId, participantEmail, returnNotes, capItems, submissions: base?.models || [], reviews: reviews as any[], reqs: reqs as any[], overrides,
    journey: Array.isArray(journey) ? journey : [], assessments: base?.assessments || [], history: history as any[], people,
  });
  return { journey: scope.ledgerOnly ? undefined : scopeJourney(annotated, scope.audience, scope.ctx || {}), ledger: scopeLedger(ledger, scope.audience, scope.ctx || {}) };
}

async function orgCohortOf(orgId: string | null, cohortId: string | null | undefined) {
  if (!cohortId) return '';
  const { data } = await db.from('cohorts').select('organization_id, is_default').eq('id', cohortId).maybeSingle();
  return orgCohortState(orgId, data as any);
}
export async function participant(b: Body) {
  const p = must(await db.from('participants').select('*').eq('id', String(b.id)).maybeSingle());
  if (!p) throw new Fail('المشارك غير موجود', 404);
  p.last_active_at = (await lastActiveFor([p]))[p.id] ?? p.last_login_at ?? null;
  const [results, reqs, views, audits] = await Promise.all([
    db.from('assessments').select('id, status, started_at, submitted_at, instrument_id, form, instruments(key, kind), assessment_results(*)')
      .eq('participant_id', p.id).order('started_at', { ascending: false }),
    db.from('participant_requirements').select('*, stage_requirements(code, title_ar, stage_key, kind, program_id)').eq('participant_id', p.id),
    db.from('handbook_views').select('viewed_at').eq('participant_id', p.id).order('viewed_at', { ascending: false }).limit(1),
    // الخط الزمني: ما جرى عليه (entity_id) وما فعله هو (actor بمعرّفه)، لا آخر ثلاثين على كيانه وحده
    db.from('audit_log').select('*').or(`entity_id.eq.${p.id},actor.eq.${p.id}`).order('created_at', { ascending: false }).limit(150),
  ]);
  const [state, { data: model }] = await Promise.all([
    mePayload(p, 'admin'),
    db.from('placement_model').select('*').eq('id', 1).maybeSingle(),
  ]);
  // تقييم كل نتيجة بالنموذج الحالي: المؤشر المركّب، والمستوى المقترح وسببه،
  // وهل الحالة حدّية، وكم سؤالًا يفصله عن المستوى التالي. يُحسب عند العرض
  // فيصلح للنتائج القديمة أيضًا.
  // الموافقة المطلقة تحتاج الإجابات نفسها (كل عبارات الممارسة بأعلى درجة)
  const submittedIds = (results.data || []).filter((a: any) => a.status === 'submitted').map((a: any) => a.id);
  const { data: behaviorAnswers } = submittedIds.length
    ? await db.from('assessment_answers').select('assessment_id, question_id, value, questions!inner(id, dimension, tier, options)')
      .in('assessment_id', submittedIds).eq('questions.tier', 'behavior')
    : { data: [] };
  const acqOf = (id: string) => {
    const rows = (behaviorAnswers || []).filter((x: any) => x.assessment_id === id);
    return acquiescenceFor(rows.map((x: any) => x.questions), Object.fromEntries(rows.map((x: any) => [x.question_id, x.value?.k])));
  };
  // نقاط كل جانب من أسئلة أداة القياس نفسها، حتى يُحسب «كم سؤالًا يفصله» بعدد أسئلتها الفعلي
  const instrumentIds = [...new Set((results.data || []).map((a: any) => a.instrument_id).filter(Boolean))];
  const { data: flipQs } = instrumentIds.length
    ? await db.from('questions').select('instrument_id, code, dimension, tier, options, weight, form, active, anchor_code, min_level').in('instrument_id', instrumentIds).eq('active', true)
    : { data: [] };
  const assessments = (results.data || []).map((a: any) => {
    const acq: Record<string, boolean> = acqOf(a.id);
    const ownQs = (flipQs || []).filter((q: any) => q.instrument_id === a.instrument_id);
    return {
      ...a,
      assessment_results: (a.assessment_results || []).map((r: any) => {
        const pcts = { knowledge: r.knowledge_pct, skill: r.skill_pct, behavior: r.behavior_pct };
        const evaluation = evaluatePlacement(pcts, model || DEFAULT_MODEL, { acquiescence: acq[r.dimension] });
        return { ...r, evaluation: { ...evaluation, items_to_flip: itemsToFlip({ ...pcts, ...evaluation }, model || DEFAULT_MODEL, tierMaxPointsOf(ownQs, { dimension: r.dimension, form: a.form })) } };
      }),
    };
  });
  // السيرة لا تُوقَّع هنا لكل من يفتح الملف: تُفتح بطلب صريح عبر admin.evidence-url (للمدير، ويُسجَّل الفتح)
  const [pts, { data: book }, { data: subs }, { data: labTries }] = await Promise.all([
    pointsOf(p.id),
    db.from('handbook_progress').select('module_id, quiz_score, quiz_total, reflection, completed_at, handbook_modules(title_ar, dimension)').eq('participant_id', p.id),
    db.from('model_submissions').select('id, status, rating, bonus, submitted_at, updated_at, learning_models(key, title_ar, dimension, points, capstone_sort)').eq('participant_id', p.id),
    // المختبر للمستشار: بـ* لتحمل عمود التلميحات قبل ترحيل 20261111120200 وبعده
    db.from('lab_attempts').select('*, lab_items(title_ar, dimension, spec)').eq('participant_id', p.id).not('finished_at', 'is', null),
  ]);
  // سطر لكل أداة جرّبها: أفضل نتيجة، والمحاولات، والتلميحات، وأكثر خلط بين مجموعات اللوحة
  const labGroups: Record<string, any[]> = {};
  for (const a of labTries || []) (labGroups[a.item_id] ||= []).push(a);
  const labs = Object.entries(labGroups).map(([item_id, list]) => ({ item_id, title: list[0]?.lab_items?.title_ar || '', dimension: list[0]?.lab_items?.dimension || null, ...labSummary(list, list[0]?.lab_items?.spec) }));
  // مؤشر الجهد لآخر قياس مبدئي مُسلَّم: من مراجعة الإجابات نفسها (reviewAnswers)، يظهر في بطاقة المستوى قبل الاعتماد
  // أين توقف قبل الاعتماد: الملف ثم القياس (كم أجاب من كم، وآخر حفظ)، من المصدر نفسه الذي تقرؤه القائمة
  const g = (await baselineProgress([p.id]))[p.id] || null;
  const prog = g?.id ? g : null;
  const effort = prog?.status === 'submitted' ? prog.effort || null : null;
  // تسكينه كما هو: به يصح طلب الإعادة لمن فُتحت رحلته بمستوى مبدئي (canRequestRetake)
  const placements = state.profile?.provisional ? must(await db.from('placements').select(PLACEMENT_COLS).eq('participant_id', p.id)) as any[] || [] : [];
  const lastAnswer = prog && prog.status === 'in_progress' && prog.answered
    ? (await db.from('assessment_answers').select('answered_at').eq('assessment_id', prog.id).order('answered_at', { ascending: false }).limit(1)).data?.[0]?.answered_at || null
    : null;
  return {
    success: true, participant: p, effort, retake: g?.retake || null, can_retake: canRequestRetake({ ...p, placements }, prog), onboarding: { ...onboardingOf({ ...p, level_provisional: !!state.profile?.provisional }, prog), started_at: prog?.started_at || null, last_answer_at: lastAnswer }, profile: state.profile, journey: withoutAnswers(state.journey), progress: state.progress, milestones: withApprovalBlocks(state.milestones, state.journey), milestone_summary: state.milestone_summary, group: state.group, continuous: state.continuous,
    org_cohort: await orgCohortOf(p.organization_id, state.program?.cohort?.id),   // هل دفعته لجهته؟ الحكم نفسه في القائمة
    program: state.program || null,   // دفعته وبرنامجه كما يراهما الخادم (للعرض والتسجيل الصريح في دفعة)
    assessments, requirements: rowsWithoutAnswers(await readableReqTitles(reqs.data || [])), last_view: views.data?.[0]?.viewed_at || null,
    placement_model: model || DEFAULT_MODEL,   // حدود مقياس المؤشر في بطاقة المستوى (للعرض وحده)
    history: await namedHistory(audits.data || []),
    // اتفاق التعلم: «أكّده مديرك» بجانب حالته حيث تظهر (تأكيد المدير الاختياري، agreement-confirm.ts)
    points: pts, book: book || [], models: await withAgreementConfirm(p.id, subs || []), labs,
  };
}

// ── تصحيح بيانات المشارك من اللوحة (كان يتطلب تعديل القاعدة يدويًا) ──
// الحقول الخمسة الأساسية فقط، بتدقيق قبل/بعد للحقول التي تغيّرت. تغيير البريد يُسقط توثيقه فيُوثَّق عند الدخول التالي.
export async function participantSave(a: Admin, b: Body) {
  requireWrite(a);
  const id = String(b.participant_id || '');
  // '*' لا قائمة أعمدة: جهة العمل والدولة (20261130300000) تُقرآن إن وُجدتا، وقبل الترحيل لا يسقط تعديل غيرهما
  const p = must(await db.from('participants').select('*').eq('id', id).maybeSingle()) as any;
  if (!p) throw new Fail('المشارك غير موجود', 404);
  if (p.is_demo) throw new Fail('الحساب التجريبي لا يُعدَّل من هنا', 409);
  const f = b.fields && typeof b.fields === 'object' ? b.fields : {};
  const row: Record<string, unknown> = {};
  if ('full_name' in f) { const v = String(f.full_name || '').trim(); if (v.length < 3) throw new Fail('الاسم مطلوب (3 أحرف على الأقل)'); row.full_name = v.slice(0, 120); }
  if ('email' in f) { const v = normalizeEmail(f.email); if (!isEmail(v)) throw new Fail('البريد غير صحيح'); if (v !== p.email) { row.email = v; row.email_verified_at = null; } }
  if ('phone' in f) { const raw = String(f.phone || '').trim(); const v = raw ? normalizePhone(raw) : null; if (raw && !v) throw new Fail('رقم الجوال غير صحيح. اكتبه بصيغة 05XXXXXXXX.'); row.phone = v; }
  if ('job_title' in f) row.job_title = String(f.job_title || '').trim().slice(0, 120) || null;
  if ('organization_name' in f) row.organization_name = String(f.organization_name || '').trim().slice(0, 200) || null;
  // جهة العمل الفعلية والدولة: خارج مشغّل اسم الجهة الراعية، والدولة رمز ISO وحده (countries.js)
  if ('employer_name' in f) row.employer_name = String(f.employer_name || '').trim().slice(0, 200) || null;
  if ('country' in f) { row.country = f.country ? normCountry(f.country) : null; if (f.country && !row.country) throw new Fail('اختر الدولة من القائمة', 400, 'country'); }
  if (('employer_name' in row || 'country' in row) && !('country' in p) && !('employer_name' in p)) throw new Fail('حفظ جهة العمل والدولة غير متاح الآن', 503, 'employer_unavailable');
  // حساب اختبار داخلي: يُستبعد من الإحصاءات وحدها (forStats)، ويُسجَّل تغييره في السجل كبقية الحقول
  if ('is_test' in f) row.is_test = f.is_test === true;
  const changed = Object.keys(row).filter((k) => k !== 'email_verified_at' && row[k] !== p[k]);
  if (!changed.length) return { success: true, changed: [] };
  // هاتف يحجزه حساب قائم آخر: يُرد بالحساب القائم مسمًّى، فلا يصير للشخص حسابان بهاتف واحد
  if (changed.includes('phone') && row.phone) await assertPhoneFree(row.phone, 'admin', id);
  const res = await db.from('participants').update(row).eq('id', id).select('*').single();
  if (isPhoneConflict(res.error)) throw await phoneConflictFail(row.phone, 'admin', id);
  // بريد بديل لحساب آخر (participant_emails_cross_uniq، 20261128190000): رسالة تسميه ولا تكشف صاحبه للمشارك (هذا مسار الإدارة)
  if (res.error && /participant_emails_cross_uniq|email_taken/.test(`${res.error.message || ''} ${res.error.details || ''}`)) {
    throw new Fail('هذا البريد مرتبط بحساب آخر بريدًا بديلًا أو أساسيًا. اربط الحسابين من «البريد والحسابات المرتبطة» بدل تغيير البريد، أو اختر بريدًا غيره.', 409, 'email_linked');
  }
  const saved = must(res, 'تعذّر الحفظ؛ قد يكون البريد مسجلًا لمشارك آخر');
  await audit('admin', a.email, 'participant.edit', 'participants', id,
    Object.fromEntries(changed.map((k) => [k, p[k]])), Object.fromEntries(changed.map((k) => [k, row[k]])));
  return { success: true, changed, participant: saved };
}

// ── حذف مشارك بأثر (طلب محو، أو تسجيل مكرر) ──
// يُعرض أولًا ما سيُمحى وما يمنع الحذف: شهادة سارية يتحقق منها الناس برقمها، أو دفع مؤكد.
// الحذف للمدير العام، بكتابة البريد للتأكيد، ويمحو ملفاته من المخزن الخاص، ويترك في السجل
// المعرّف وبصمة البريد والأعداد دون أي بيانات شخصية.
async function countRows(t: string, id: string, extra?: (q: any) => any) {
  let q: any = db.from(t).select('*', { count: 'exact', head: true }).eq('participant_id', id);
  if (extra) q = extra(q);
  const { count } = await q;
  return count ?? 0;
}
export async function participantImpact(b: Body) {
  const id = String(b.participant_id || '');
  const p = must(await db.from('participants').select('id, full_name, email, is_demo').eq('id', id).maybeSingle()) as any;
  if (!p) throw new Fail('المشارك غير موجود', 404);
  const [assessments, submissions, capstones, certificates, valid_certificates, payments, paid_payments, held_payments, requirements, sessions] = await Promise.all([
    countRows('assessments', id), countRows('model_submissions', id), countRows('capstones', id),
    countRows('certificates', id), countRows('certificates', id, (q) => q.eq('status', 'valid')),
    countRows('payments', id), countRows('payments', id, (q) => q.eq('status', 'paid')), countRows('payments', id, (q) => q.in('status', SETTLEABLE).like('note', HELD_LIKE)),
    countRows('participant_requirements', id), countRows('auth_sessions', id),
  ]);
  const blockers: string[] = [];
  if (p.is_demo) blockers.push('الحساب التجريبي يُعاد ضبطه من «صحة المنصة» ولا يُحذف من هنا');
  if (valid_certificates) blockers.push('له شهادة سارية يتحقق منها الناس برقمها؛ ألغِها أولًا، أو أوقف الحساب بدل حذفه');
  if (paid_payments) blockers.push('له دفع مؤكد، والحذف يفصل المال عن صاحبه؛ أوقف الحساب بدل حذفه');
  if (held_payments) blockers.push(HELD_PAY_AR);
  return {
    success: true, participant: { id, full_name: p.full_name, email: p.email },
    counts: { assessments, submissions, capstones, certificates, payments, requirements, sessions }, blockers,
  };
}
// الحذف الإداري من منطقة الخطر (تسجيل مكرر مثلًا) بلا طلب قائم. من له طلب قائم يُنفَّذ طلبه من ورقة الطلب
// (admin.erasure-execute، erasure.ts) ليُغلق برقمه ويُبلَّغ، فللتنفيذ مسار واحد (التصور 4.9)
export async function participantDelete(a: Admin, b: Body) {
  requireSuper(a);
  const impact = await participantImpact(b);
  if (impact.blockers.length) throw new Fail(impact.blockers[0], 409, 'blocked');
  const { id, email } = impact.participant;
  if (String(b.confirm_email || '').trim().toLowerCase() !== email) throw new Fail('اكتب بريد المشارك كما هو للتأكيد', 400, 'confirm');
  const request = await pendingEraseId(id);
  if (request) throw new Fail('لهذا المشارك طلب حذف قائم. نفّذه من بطاقة الطلب أعلى الملف ليُغلق الطلب ويُبلَّغ', 409, 'erasure_pending');
  return removeParticipant(a, impact, null);
}
// القلب المشترك بين الحذف الإداري وتنفيذ الطلب. الترتيب (المرحلة 0 من تصور طلب الحذف): يُلتقط البريد والاسم ورقم الطلب وقائمة
// الملفات ومراجع مقيّميه وجلساته أولًا، وأي تعذّر في قراءتها يوقف التنفيذ قبل أن يُمس شيء. ثم يُحذف صف المشارك، فإن فشل أو لم يجد صفًّا
// (حذف متزامن) لا يُمس شيء آخر. في تنفيذ الطلب تُحذف شهاداته وصفه معًا في معاملة واحدة (erasure_purge، قرار المالك 1).
// ثم يُغلق الطلب برقمه، وتُحذف الملفات وما ينتظر في طابور البريد له، ثم يصله تأكيد التنفيذ.
// ملف تعذّر حذفه: الطلب يُغلق بملاحظة تسمي مجلده، والتنبيه يحمل مساراته، والتأكيد لا يُرسل (لا يُقال له «حُذفت ملفاتك»
// وهي باقية)، ويعود عنوانه إلى المدير ليرسله بنفسه بعد حذفها
export async function removeParticipant(a: Admin, impact: Awaited<ReturnType<typeof participantImpact>>, request: string | null, { purgeCertificates = false } = {}) {
  const { id, email, full_name } = impact.participant;
  const paths = await participantFiles(id);
  // مقيّموه يُحذفون معه (on delete cascade)، ودعواتهم في الطابور بمرجعهم وتحمل اسمه: تُلتقط مراجعهم قبل الحذف
  const raters = await db.from('raters').select('id').eq('participant_id', id);
  if (raters.error) throw new Fail('تعذّرت قراءة مقيّميه. لم يُحذف شيء، والطلب قائم', 503, 'busy');
  // وبريد جلساته (دعوتها وتذكيرها وإلغاؤها، له ولخبيرها باسمه) في الطابور بمرجع الجلسة، وتُحذف معه كذلك (session-mails.ts)
  // group-once-exempt: معرّفات جلساته لتنظيف الطابور، لا جمع لساعات
  const sessions = await db.from('coaching_sessions').select('id').eq('participant_id', id);
  if (sessions.error) throw new Fail('تعذّرت قراءة جلساته. لم يُحذف شيء، والطلب قائم', 503, 'busy');
  const refs = [`participant:${id}`, ...((raters.data || []) as any[]).map((r) => `rater:${r.id}`), ...((sessions.data || []) as any[]).map((s) => String(s.id))];
  const email_hash = await hash(email);
  if (purgeCertificates) {
    // في معاملة واحدة: يُحجز الطلب بشرط أنه قائم ويُغلق، ثم سجل الدفع والشهادات والصف (20261116160000). سحب المشارك أو
    // قرار مدير آخر في اللحظة نفسها يسبقه فلا يُحذف شيء
    if (!request) throw new Fail('رقم الطلب مطلوب للتنفيذ', 400);
    const del = await db.rpc('erasure_purge', { p_participant: id, p_request: request, p_by: a.email, p_email_hash: email_hash });
    if (del.error) {
      if (del.error.code === 'P0002') throw new Fail('حُذف هذا المشارك للتو في عملية أخرى', 409, 'gone');
      if (del.error.code === 'P0003') throw new Fail('قُرِّر في هذا الطلب للتو (سحبه صاحبه أو قرر فيه مدير آخر). لم يُحذف شيء. حدّث الصفحة', 409, 'decided');
      if (del.error.code === 'P0004') throw new Fail('له صفحة دفع لم تكتمل بعد. لم يُحذف شيء، فنفّذ بعد انتهائها', 409, 'blocked');
      console.error('erasure_purge:', del.error.message);
      throw new Fail('تعذّر الحذف. لم يُحذف شيء، والطلب قائم', 500, 'db_error');
    }
  } else {
    const del = await db.from('participants').delete().eq('id', id).select('id');
    if (del.error) {
      // شهادة غير سارية (ملغاة أو موقوفة أو مستبدلة) تمنع الحذف بقيدها (on delete restrict)، والمانع لا يعدّ إلا الساري
      if (del.error.code === '23503') throw new Fail('له شهادة ملغاة أو مستبدلة تمنع الحذف. لم يُحذف شيء، والطلب قائم', 409, 'certificate');
      throw new Fail('تعذّر الحذف. لم يُحذف شيء، والطلب قائم', 500, 'db_error');
    }
    if (!(del.data || []).length) throw new Fail('حُذف هذا المشارك للتو في عملية أخرى', 409, 'gone');
  }
  // ما ينتظر له في طابور البريد يُحذف: لا يخرج إلى من حُذفت بياناته، ولا يبقى عنوانه محفوظًا
  const purged = await purgeQueuedMail(email, refs);
  // ردود كتاباته المحفوظة بمفتاح منع التكرار (ش9) تُحذف معه، فلا يبقى منها شيء بعد محو بياناته
  await forgetActor('participant', id);
  let filesError: string | null = null;
  if (paths.length) {
    const remove = () => storage.from(BUCKET).remove(paths).then((r: any) => r.error, (e: unknown) => e as Error);
    const err = (await remove()) && (await remove());   // محاولة ثانية لعطل عابر
    if (err) filesError = String((err as Error).message || err).slice(0, 200);
  }
  const filesNote = filesError ? `تعذّر حذف ${paths.length} ملفًا من المخزن تحت المجلد ${id}/ (${filesError}). تُحذف يدويًّا ثم يُرسل التأكيد للمشارك` : null;
  // في التنفيذ أغلقت erasure_purge الطلب مع الحذف، فلا يبقى إلا ملاحظة الملفات إن تعذّرت
  // (تعذّر كتابة الملاحظة لا يفتحه: التنبيه بعده يحمل المجلد ومساراته)
  if (purgeCertificates && filesNote) await noteOnDone(request!, filesNote);
  const closed = purgeCertificates ? true : await closeErasure(request, a.email, filesNote, email_hash);
  if (filesError || !closed) {
    await alertOps(filesError ? 'erase_files_failed' : 'erase_close_failed', {
      request, participant: id, ...(filesError ? { files: paths.length, folder: `${id}/`, paths: paths.slice(0, 20).join(' '), error: filesError } : {}),
      ...(closed ? {} : { request_open: 'طلب الحذف لم يُغلق: يُغلق برقمه في erasure_requests' }),
    }, { key: request || id }).catch((e) => console.error('erase alert:', e));
  }
  // تأكيد التنفيذ إلى العنوان الملتقط، خارج الطابور، حين حُذف كل شيء: إن تعذّر أو بقيت ملفات يُعاد العنوان إلى المدير
  const mailed = filesError ? false : await sendMail(email, ERASE_DONE_SUBJECT, eraseDoneMail(full_name, new Date().toISOString()), [], { category: 'essential', force: true, queue: false })
    .then(() => true, (e) => { console.error('erase done mail:', e); return false; });
  if (mailed && request) await markNotified(request);
  // الحذف تم ولا رجعة فيه: تعذّر سطر السجل لا يحجب الرد (ففيه العنوان للإرسال اليدوي)، ويُبلَّغ
  const audited = await audit('admin', a.email, 'participant.delete', 'participants', id, null, { email_hash, files: paths.length, request, request_closed: closed, mailed, queue_purged: purged, ...(purgeCertificates ? { certificates_purged: impact.counts.certificates } : {}), ...(filesError ? { files_failed: true } : {}), ...impact.counts })
    .then(() => true, async (e) => {
      console.error('participant.delete audit:', e);
      await alertOps('erase_audit_failed', { participant: id, request }, { key: id }).catch(() => {});
      return false;
    });
  return { success: true, files: paths.length, request, mailed, ...(mailed ? {} : { email }), ...(filesError ? { files_failed: true, folder: `${id}/` } : {}),
    ...(closed ? {} : { request_open: true }), ...(audited ? {} : { audit_failed: true }) };
}
// ملفاته في المخزن الخاص: <id>/<الغرض>/<ملف>، بالصفحات. تعذّر القراءة يوقف الحذف قبل أن يبدأ: قائمة فارغة بالخطأ
// تعني ملفات بلا صاحب لا يُنبَّه إليها
const LIST_PAGE = 1000;
async function listAll(path: string) {
  const out: any[] = [];
  for (let offset = 0; ; offset += LIST_PAGE) {
    const { data, error } = await storage.from(BUCKET).list(path, { limit: LIST_PAGE, offset });
    if (error) throw new Fail('تعذّرت قراءة ملفاته في المخزن. لم يُحذف شيء، والطلب قائم', 503, 'storage');
    out.push(...(data || []));
    if ((data || []).length < LIST_PAGE) return out;
  }
}
async function participantFiles(id: string) {
  const paths: string[] = [];
  for (const f of await listAll(id)) {
    if (f.id) { paths.push(`${id}/${f.name}`); continue; }
    for (const x of await listAll(`${id}/${f.name}`)) if (x.id) paths.push(`${id}/${f.name}/${x.name}`);
  }
  return paths;
}
// رسائل الطابور لمشارك حُذف (المنتظرة والمرسلة، فكلها تحفظ عنوانه ومتنه): بمرجعه ومراجع مقيّميه، وبعنوانه ما لا مرجع له.
// ما يحمل عنوانه بمرجع كيان آخر (هو مقيّم لغيره، أو منسق) لا يُمس: ليس من بياناته في البرنامج. وإن كان العنوان لخبير
// أو منسق قائم فما لا مرجع له يبقى (عروض الخبراء بلا مرجع). تعذّر الحذف لا يُفشل التنفيذ ويُسجَّل
async function purgeQueuedMail(email: string, refs: string[]) {
  const count = (r: any) => { if (r.error) { console.error('mail_queue purge:', r.error.message); return 0; } return (r.data || []).length; };
  let n = await db.from('mail_queue').delete().in('ref', refs).select('id').then(count, () => 0);
  // journey-guard: يُسأل هل العنوان لخبير قائم فقط، لحفظ بريده في الطابور، لا ترشيح فيه ولا عرض
  const [xp, co] = await Promise.all([
    db.from('experts').select('id').eq('email', email).limit(1).then((r: any) => (r.error ? null : (r.data || []).length > 0), () => null),
    db.from('org_coordinators').select('id').eq('email', email).limit(1).then((r: any) => (r.error ? null : (r.data || []).length > 0), () => null),
  ]);
  if (xp === false && co === false) n += await db.from('mail_queue').delete().eq('to_email', email).is('ref', null).select('id').then(count, () => 0);
  return n;
}

// قائمة المراجعة: كل ما أرسله المشاركون وينتظر قرار المستشار
// b.org (اختياري): جهة واحدة أو 'none' كفلتر النظرة العامة، فلا تختلط قائمتها بجهات أخرى
export async function reviews(b: Body = {}) {
  // حساب العرض لا يدخل طوابير المراجعة (participants!inner يسمح بالفلترة على المشارك)
  const rows = must(await scopeOrg(listed(db.from('participant_requirements')
    .select('participant_id, requirement_id, status, evidence_path, answers, note, completed_at, participants!inner(full_name, email, is_demo, organization_id), stage_requirements(code, title_ar, stage_key, kind, program_id)')
    .eq('status', 'submitted'), 'participants'), b.org, 'participants.organization_id').limit(200)) ?? [];
  const { data: waiting } = await scopeOrg(listed(db.from('participants').select('id, full_name, email, organization_name, updated_at')
    .eq('status', 'pending_approval')), b.org).order('updated_at', { ascending: true }).limit(200);
  // seen: رمز ما قُرئ يعود مع القرار، وpast_returns: لماذا أُعيد من قبل (null تعذّرت القراءة)
  const [titled, returnsOf] = await Promise.all([readableReqTitles(rows as any[]), requirementReturns(rows as any[])]);
  const submitted = await Promise.all(titled.map(async (r: any) => ({ ...r, seen: await reqSeen(r), past_returns: returnsOf(r) })));
  return { success: true, submitted, pending_approval: waiting || [] };
}
/** رمز ما قدّمه المشارك في المتطلب: ملفه وملاحظته وإجاباته */
const reqSeen = (r: any) => seenToken([r.evidence_path, r.note, r.answers]);

// لجنة التحكيم في الصندوق: غياب جداولها قبل الترحيل قائمة فارغة لا مصدر متعذّر. بنود النتيجة الثلاثة (عالق، مؤقت دون المطلوب،
// بلا ملخص) من قراءة واحدة لصفوف الإغلاق، والتصنيف في panel-admin.js (panelInboxSrc)
const panelTolerant = (r: any) => (r?.error && (missingTable(r.error) || r.error.code === '42703' || r.error.code === 'PGRST204') ? { data: [], error: null } : r);
const panelSince = () => new Date(Date.now() - 30 * 86400000).toISOString();
async function panelInboxOf(members: any[], overdue: any[], closes: any[], name: (r: any) => string) {
  const { panelInboxSrc } = await import('./panel-admin.js');
  const pids = [...new Set(closes.map((c) => c.participant_id))];
  const eids = [...new Set([...members, ...overdue].map((r) => r.expert_id).filter(Boolean))];
  const cids = [...new Set(members.map((m) => m.cohort_id))];
  const [caps, exs, cos, pan, acc]: any[] = await Promise.all([
    pids.length ? db.from('capstones').select('participant_id, status').in('participant_id', pids) : { data: [] },
    // journey-guard: أسماء المحكّمين للعرض في صندوق الإدارة وحده، لا اختيار ولا صلاحية
    eids.length ? db.from('experts').select('id, full_name').in('id', eids) : { data: [] },
    cids.length ? db.from('cohorts').select('id, name').in('id', cids) : { data: [] },
    // المقاعد الشاغرة لدفعات المتطوعين: مقدمة قائمة الانتظار تتقدم الصندوق (الترقية عند شغور مقعد)
    cids.length ? db.from('cohort_panels').select('cohort_id, enabled, seats').in('cohort_id', cids).then(panelTolerant) : { data: [] },
    cids.length ? db.from('panel_members').select('cohort_id, status').in('cohort_id', cids).eq('status', 'accepted').then(panelTolerant) : { data: [] },
  ]);
  const { effectiveSettings } = await import('./panel.js');
  const seatsLeft: Record<string, number> = {};
  for (const p of (pan.data || []) as any[]) {
    const s = effectiveSettings(p);
    if (s.enabled) seatsLeft[p.cohort_id] = Math.max(0, s.seats - ((acc.data || []) as any[]).filter((m) => m.cohort_id === p.cohort_id).length);
  }
  const names: Record<string, string> = {};
  for (const r of [...overdue, ...closes]) names[r.participant_id] = name(r);
  return panelInboxSrc({
    members, assignments: overdue, closes, names, now: Date.now(), seatsLeft,
    capstones: Object.fromEntries(((caps.data || []) as any[]).map((c) => [c.participant_id, c.status])),
    experts: Object.fromEntries(((exs.data || []) as any[]).map((e) => [e.id, e])),
    cohorts: Object.fromEntries(((cos.data || []) as any[]).map((c) => [c.id, c.name])),
  });
}

// ── صندوق «ينتظرني»: كل ما ينتظر قرار الإدارة من جداوله، في قائمة واحدة بعمره (inbox.js) ──
// قراءات متوازية، وتعذّر مصدر واحد لا يُسقط الصندوق: يظهر الباقي ويُسمّى المتعذّر في skipped.
// بنود المراجعة بسلّم الملكية (inbox-ladder.js): ما وصل الإدارة منها في items والأعداد، وما عند المراجع أو المشرف في elsewhere.
// real: بلا حساب العرض التوضيحي، لما يخرج من اللوحة إلى رسالة (الملخص اليومي)
export async function inbox(_b: Body = {}, { max, real, attendance = true }: { max?: number; real?: boolean; attendance?: boolean } = {}) {
  const P = 'participants!inner(full_name, is_demo, organization_name)';
  // حد القراءة لكل نوع: النوع الذي يبلغه عدده «على الأقل» (capped)
  const LIMIT = { approval: 200, requirement: 200, model: 1000, model_gate: 1000, capstone: 200, final: 200, core_update: 200, card_reopen: 200, capstone_appeal: 200, capstone_second: 200, f360: 200, expert_application: 100, expert_unmatched: 100, expert_unoffered: 100, sponsor: 100, payment_held: 100, erasure: 100, level_proof: 1000, attendance_check: 200, coaching_confirm: 100, coaching_group_confirm: 100, rater_confirm: 100, panel_volunteers_pending: 100, panel_overdue: 1000, panel_stuck: 200 };
  const q = {
    approval: listed(db.from('participants').select('id, full_name, organization_name, updated_at').eq('status', 'pending_approval')).order('updated_at', { ascending: true }).limit(LIMIT.approval),
    requirement: listed(db.from('participant_requirements').select(`participant_id, requirement_id, completed_at, ${P}, stage_requirements(title_ar, program_id)`).eq('status', 'submitted'), 'participants').limit(LIMIT.requirement),
    // البطاقة بوابة تُعدّ وحدها والباقي للقراءة (isGateModel)، ولكل منهما قراءته وحدّه: القراءة لا مهلة لها فتتراكم، ولا تزاحم بطاقة.
    // والأقدم أولًا، فما بلغ الإدارة بالمدة أول ما يُقرأ
    model: listed(db.from('model_submissions').select(`id, participant_id, submitted_at, review_owner, ${P}, learning_models!inner(key, title_ar)`).eq('status', 'submitted').neq('learning_models.key', CARD_KEY), 'participants').order('submitted_at').limit(LIMIT.model),
    model_gate: listed(db.from('model_submissions').select(`id, participant_id, submitted_at, review_owner, ${P}, learning_models!inner(key, title_ar)`).eq('status', 'submitted').eq('learning_models.key', CARD_KEY), 'participants').order('submitted_at').limit(LIMIT.model_gate),
    capstone: listed(db.from('capstones').select(`participant_id, submitted_at, ${P}`).eq('status', 'submitted'), 'participants').order('submitted_at').limit(LIMIT.capstone),
    // بقية ما يشمله السلّم، بالقراءات نفسها في نظرة المشرف (supervisor.ts collect). قبل ترحيل أي منها قائمة فارغة، والأسماء من reviewOwners
    final: db.from('final_evaluations').select('participant_id, submitted_at, submitted_by, adjust').eq('status', 'pending').order('submitted_at').limit(LIMIT.final).then(panelTolerant),
    // المرسل للقرار وحده وبوقته لا بمحتواه: قبل الإرسال يحرّره المشارك فلا ينتظر أحدًا
    core_update: db.from('capstones').select('participant_id, sent_at:pending_update->>sent_at').eq('status', 'approved').not('pending_update->>sent_at', 'is', null).order('pending_update->>sent_at').limit(LIMIT.core_update).then(panelTolerant),
    card_reopen: db.from('card_reopen_requests').select('participant_id, created_at').eq('status', 'pending').order('created_at').limit(LIMIT.card_reopen).then(panelTolerant),
    // قرار الإدارة على درجة وثيقة قُيّمت: الأوقات والحال وحدها، ولا يُقرأ سبب التظلّم هنا
    capstone_appeal: listed(db.from('capstones').select(`participant_id, status, at:doc_options->review->appeal->>at, ${P}`).in('status', ['accepted', 'approved']).eq('doc_options->review->appeal->>status', 'open'), 'participants').limit(LIMIT.capstone_appeal),
    capstone_second: listed(db.from('capstones').select(`participant_id, status, at:doc_options->review->second->>at, appeal:doc_options->review->appeal->>status, ${P}`).eq('status', 'accepted').eq('doc_options->review->second->>status', 'pending'), 'participants').limit(LIMIT.capstone_second),
    f360: db.from('feedback_cycles').select('id, participant_id, submitted_at').eq('status', 'approval').order('submitted_at').limit(LIMIT.f360).then(panelTolerant),
    // journey-guard: صندوق الإدارة يعدّ طلبات الانضمام بانتظار المراجعة، لا ترشيح فيه
    expert_application: db.from('experts').select('id, full_name, title, created_at').eq('status', 'applied').limit(LIMIT.expert_application),
    expert_unmatched: db.from('expert_requests').select(`id, participant_id, role, created_at, ${P}`).eq('status', 'unmatched').limit(LIMIT.expert_unmatched),
    // مفتوح بلا عرض منذ ما يتجاوز مرور الساعة (unofferedBefore): تعذّر عرضه آليًا فيحتاج يدًا
    expert_unoffered: db.from('expert_requests').select(`id, participant_id, role, updated_at, ${P}`).eq('status', 'open').lt('updated_at', unofferedBefore()).limit(LIMIT.expert_unoffered),
    sponsor: db.from('sponsor_requests').select(`id, participant_id, kind, created_at, ${P}`).eq('status', 'pending').limit(LIMIT.sponsor),
    // المعلّقة بكل حالاتها غير المسوّاة: وصل مالها ولو انتهت صفحتها (payments-ledger.js isHeld). صاحبها قد يكون حذف حسابه، فالربط اختياري
    payment_held: db.from('payments').select('id, participant_id, item, note, currency, mode, created_at, participants(full_name, is_demo, organization_name)').in('status', SETTLEABLE).like('note', HELD_LIKE).order('created_at').limit(LIMIT.payment_held),
    erasure: db.from('erasure_requests').select(`id, participant_id, created_at, ${P}`).eq('status', 'pending').limit(LIMIT.erasure),
    level_proof: proofInboxRows(LIMIT.level_proof),
    // group-once-exempt: بنود «تنتظر التأكيد» لكل مشارك لا جمع لخبير. بـ* ليُقرأ group_id حين يوجد، فصف الجلسة الجماعية يُحذف منها (بندها واحد في coaching_group_confirm)
    coaching_confirm: db.from('coaching_sessions').select(`*, ${P}`).eq('status', 'booked').lt('ends_at', new Date().toISOString()).limit(LIMIT.coaching_confirm),
    // حضور لم يُسجَّل لمن لا يوم قادم له: بنود جاهزة بأسبابها (attendance-care.ts)
    attendance_check: attendanceInboxRows(attendance).then((data) => ({ data, error: null }), (error) => ({ data: null, error })),
    // جلسة جماعية مضى على نهايتها يومان وفيها من لم يؤكَّد حضوره (القرار 9). قبل ترحيلها قائمة فارغة
    coaching_group_confirm: groupInboxRows().then((data) => ({ data, error: null }), (error) => ({ data: null, error })),
    // مقيّم ينتظر تأكيدًا ولا مؤكِّد له، أو تجاوز مهلة مؤكِّده (adminAwaitingRaters مصدر طابوره في «قياس الأثر»)
    rater_confirm: adminAwaitingRaters(LIMIT.rater_confirm).then((data) => ({ data, error: null }), (error) => ({ data: null, error })),
    // لجنة التحكيم (التصور 2026-12-06، المرحلة الثانية). قبل ترحيلها (20261206100000) قوائم فارغة لا «متعذّرة»
    panel_volunteers_pending: db.from('panel_members').select('cohort_id, expert_id, status, created_at').eq('status', 'volunteered').limit(LIMIT.panel_volunteers_pending).then(panelTolerant),
    // إسنادات موعدها بعد ما قبل 30 يومًا بكل حالاتها (القائم منها يمنع عدّ البند عالقًا): المتأخر القائم، وما أُعيد بلا محكّم قائم والمهلة الإضافية جارية (panelInboxSrc)
    panel_overdue: listed(db.from('panel_assignments').select(`id, participant_id, version_id, expert_id, status, release_reason, settings_snapshot, due_date, ${P}`).gte('due_date', new Date(Date.now() - 30 * 864e5).toISOString()), 'participants').limit(LIMIT.panel_overdue).then(panelTolerant),
    panel_stuck: listed(db.from('capstone_assessments').select(`participant_id, version_id, decision, score, meta, created_at, ${P}`).eq('kind', 'panel').in('decision', ['panel_close', 'panel_summary']).gte('created_at', panelSince()), 'participants').limit(LIMIT.panel_stuck).then(panelTolerant),
  };
  const keys = Object.keys(q) as (keyof typeof q)[];
  const res = await Promise.all(keys.map((k) => q[k]));
  const rows: Record<string, any[]> = {}, skipped: string[] = [];
  keys.forEach((k, i) => { if (res[i].error) skipped.push(k); rows[k] = (res[i].data || []) as any[]; });
  // capped: نوع بلغ حد قراءته فعدده أقل من الحقيقة؛ يعلّم به مكتب اليوم «ينتظر قرارًا» بأنه «على الأقل»
  const capped: string[] = keys.filter((k) => rows[k].length >= LIMIT[k]);
  if (real) for (const k of keys) rows[k] = rows[k].filter((r) => !r.participants?.is_demo);
  rows.requirement = await readableReqTitles(rows.requirement).catch(() => rows.requirement);
  const name = (r: any) => r.participants?.full_name || '';
  // قوائم 360 مجمدة ما دامت ميزتها مطفأة: لا تنتظر أحدًا
  if (rows.f360.length && !(await features()).f360) rows.f360 = [];
  const { names, who } = await reviewOwners(['model', 'model_gate', 'capstone', 'final', 'core_update', 'card_reopen', 'f360', 'level_proof'].flatMap((k) => rows[k].map((r) => r.participant_id)));
  const ladder = (k: 'final' | 'core_update' | 'card_reopen' | 'f360', at: (r: any) => string | null) => {
    if (!names && rows[k].length && !skipped.includes(k)) skipped.push(k);
    return rows[k].filter((r) => names?.has(r.participant_id)).map((r) => ({ id: r.id || r.participant_id, participant_id: r.participant_id, person: r.participant_id, title: names!.get(r.participant_id) || '', sub: '', at: at(r), ...(k === 'final' ? { editors: finalEditors(r) } : {}) }));
  };
  const requests = rows.capstone_second.length ? await import('./capstone-second.ts').then((S) => S.liveRequestsOf(rows.capstone_second.map((r) => r.participant_id))).catch(() => new Map<string, any>()) : new Map<string, any>();
  const src = {
    final: ladder('final', (r) => r.submitted_at),
    core_update: ladder('core_update', (r) => r.sent_at),
    card_reopen: ladder('card_reopen', (r) => r.created_at),
    f360: ladder('f360', (r) => r.submitted_at),
    capstone_appeal: rows.capstone_appeal.map((r) => ({ id: r.participant_id, participant_id: r.participant_id, title: name(r), sub: APPEAL_WHO_AR, at: r.at })),
    // ما عند خبيره ينتظره هو، وما فيه تظلّم مفتوح يُحسم بقراره، فلا بند ثانٍ له (gradeWait)
    capstone_second: rows.capstone_second.flatMap((r) => {
      const w = gradeWait({ status: r.status, doc_options: { review: { second: { status: 'pending', at: r.at }, appeal: { status: r.appeal } } } }, requests.get(r.participant_id));
      return w?.kind === 'second' ? [{ id: r.participant_id, participant_id: r.participant_id, title: name(r), sub: SECOND_WHY_AR[w.why!], at: w.at }] : [];
    }),
    approval: rows.approval.map((r) => ({ id: r.id, participant_id: r.id, title: r.full_name, sub: r.organization_name || '', at: r.updated_at })),
    requirement: rows.requirement.map((r) => ({ id: `${r.participant_id}:${r.requirement_id}`, participant_id: r.participant_id, title: name(r), sub: r.stage_requirements?.title_ar || '', at: r.completed_at })),
    model: rows.model.map((r) => ({ id: r.id, participant_id: r.participant_id, title: name(r), sub: r.learning_models?.title_ar || '', at: r.submitted_at, person: r.participant_id, review_owner: r.review_owner })),
    model_gate: rows.model_gate.map((r) => ({ id: r.id, participant_id: r.participant_id, title: name(r), sub: r.learning_models?.title_ar || 'بطاقة المبادرة', at: r.submitted_at, person: r.participant_id, review_owner: r.review_owner })),
    // وثيقة المبادرة مفتاحها المشارك، وصفحتها في تبويب مشاريع التخرج بمعرّفه
    capstone: rows.capstone.map((r) => ({ id: r.participant_id, title: name(r), sub: 'وثيقة المبادرة', at: r.submitted_at, person: r.participant_id })),
    expert_application: rows.expert_application.map((r) => ({ id: r.id, title: r.full_name, sub: r.title || '', at: r.created_at })),
    expert_unmatched: rows.expert_unmatched.map((r) => ({ id: r.id, participant_id: r.participant_id, title: name(r), sub: expertRoleAr(r.role), at: r.created_at })),
    expert_unoffered: rows.expert_unoffered.map((r) => ({ id: r.id, participant_id: r.participant_id, title: name(r), sub: expertRoleAr(r.role), at: r.updated_at })),
    sponsor: rows.sponsor.map((r) => ({ id: r.id, participant_id: r.participant_id, title: name(r), sub: r.kind === 'contract' ? 'خارج مدة العقد' : 'المقاعد ممتلئة', at: r.created_at })),
    payment_held: rows.payment_held.filter((r) => r.mode !== 'test' || heldLive(r)).map((r) => ({ id: r.id, participant_id: r.participant_id, title: name(r) || 'حساب محذوف', sub: heldReasons(r.note, r.currency).join('، '), at: r.created_at })),
    // سطر المهلة بأيامها المتبقية بتقويم الرياض (erasure.js)، لا «مهلته 30 يومًا» الثابتة
    erasure: rows.erasure.map((r) => ({ id: r.id, participant_id: r.participant_id, title: name(r), sub: leftAr(daysLeft(r.created_at)), at: r.created_at })),
    // عند مستشاره ما دام في مهلته ولا اعتراض فيه. وتعذّر معرفة المستشار يعرضه ولا يخفيه
    level_proof: rows.level_proof.filter((r) => r.objection || !who.get(r.participant_id)?.reviewer_id || (r.at && workingDaysSince(r.at) > INBOX_KINDS.level_proof.sla))
      .map((r) => ({ id: r.id, participant_id: r.participant_id, title: r.title, sub: r.objection ? 'اعتراض على المستوى' : 'قراءة أو حديث', at: r.at })),
    attendance_check: rows.attendance_check.map(({ organization_name: org, ...r }) => (org ? { ...r, org } : r)),
    coaching_group_confirm: rows.coaching_group_confirm,
    rater_confirm: rows.rater_confirm.map((r) => ({ id: r.id, participant_id: r.participant_id, title: r.participant || '', sub: `${r.relation_ar || 'مقيّم'}: ${r.no_confirmer ? 'لا مؤكِّد له' : 'تجاوز مهلة التأكيد'}`, at: r.invited_at })),
    coaching_confirm: rows.coaching_confirm.filter((r) => !r.group_id).map((r) => ({ id: r.id, participant_id: r.participant_id, title: name(r), sub: 'حضر أم لم يحضر؟', at: r.ends_at || r.starts_at })),
    ...(await panelInboxOf(rows.panel_volunteers_pending, rows.panel_overdue, rows.panel_stuck, name)),
  };
  // جهة صاحب البند من الصفوف المقروءة نفسها بلا قراءة أخرى. ما لم يأت صفه بجهة (كالتقييم الختامي) يبقى بلا جهة
  const orgs = new Map<string, string>([...rows.approval.map((r) => [r.id, r.organization_name]), ...keys.flatMap((k) => rows[k].map((r) => [r.participant_id, r.participants?.organization_name]))].filter(([id, o]) => id && o) as [string, string][]);
  const withOrg = Object.fromEntries(Object.entries(src as Record<string, any[]>).map(([k, list]) => [k, list.map((r) => { const org = orgs.get(r.participant_id || r.person); return org ? { ...r, org } : r; })]));
  return { success: true, ...ladderInbox(withOrg, who, Date.now(), max), skipped, capped };
}

// الملفات الخاصة (السيرة والأدلة): للمدير وحده لا للمراقب، بمسار على شكل مسارات الرفع يبدأ بمعرّف
// المشارك المطلوب نفسه (guards.js)، وكل فتح يُسجَّل قبل أن يُسلَّم الرابط المؤقت (الملحق 4، R7)
export async function evidenceUrl(a: Admin, b: Body) {
  if (!writerRole(a)) throw new Fail('فتح الملفات الخاصة للمدير وحده، لا للمراقب', 403, 'forbidden');
  requireWrite(a);   // والعامل الثاني كأي كتابة: السير الذاتية والأدلة لا تُفتح بجلسة رمز بريد وحده (N10)
  const pid = String(b.participant_id || '');
  const file = privateFile(b.path, pid);
  if (!file) throw new Fail('مسار الملف لا يخص هذا المشارك', 400, 'bad_path');
  const { data } = await storage.from(BUCKET).createSignedUrl(file.path, 600);
  if (!data) throw new Fail('الملف غير موجود', 404);
  await audit('admin', a.email, 'admin.file-open', 'participants', pid, null, { path: file.path, kind: file.kind });
  return { success: true, url: data.signedUrl };
}

// ── إجابات القياس للمراجعة (تصور بطاقة المستوى وإجابات القياس، المرحلة 2، قرار المالك 2026-11-11) ──
// للقراءة وحدها: كل سؤال بخياراته ودرجاتها (المفتاح) وما اختاره المشارك، وزمن تقديري من وقت الحفظ.
// المفتاح سر من أسرار البنك، فلا يصل إلا المدير ذا الكتابة (assessmentAnswers) ومستشار الدفعة لمن
// يشرف عليهم (file.ts بـrequireAdvisorOf)، وكل اطلاع يُسجَّل في السجل كما يُسجَّل فتح السيرة.
// الزمن مؤشر مراجعة لا يدخل أي قرار آلي (answer-review.js).
export type AnswersViewer = { type: 'admin' | 'system'; email: string; action: string };
const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/i.test(String(v || ''));
export async function answersReview(participantId: string, assessmentId: unknown, viewer: AnswersViewer) {
  if (!isUuid(participantId)) throw new Fail('بيانات ناقصة');
  const list = must(await db.from('assessments')
    .select('id, status, form, started_at, submitted_at, instrument_id, instruments(kind, title_ar), assessment_results(dimension, knowledge_pct, skill_pct, behavior_pct)')
    .eq('participant_id', participantId).eq('status', 'submitted').order('submitted_at', { ascending: false })) ?? [];
  if (!list.length) throw new Fail('لم يُرسل المشارك قياسًا بعد', 404, 'no_assessment');
  // المبدئي أولًا (أساس التسكين)، ويُختار البعدي من القائمة
  const a: any = assessmentId ? list.find((x: any) => x.id === String(assessmentId)) : (list.find((x: any) => x.instruments?.kind === 'baseline') || list[0]);
  if (!a) throw new Fail('هذا القياس ليس للمشارك', 404, 'not_found');
  const [qs, rows] = await Promise.all([
    db.from('questions').select('id, code, dimension, tier, kind, text_ar, options, sort, retro, form').eq('instrument_id', a.instrument_id),
    db.from('assessment_answers').select('question_id, value, score, answered_at').eq('assessment_id', a.id),
  ]);
  // نسب الأقسام من assessment_results نفسها، فتطابق ما في بطاقة المستوى
  const stored = Object.fromEntries((a.assessment_results || []).map((r: any) => [r.dimension, { knowledge: r.knowledge_pct, skill: r.skill_pct, behavior: r.behavior_pct }]));
  // حدود الزمن من الإعدادات العامة (answer_review) يضبطها المالك من اللوحة
  const timing = (await appSettings()).answer_review;
  const review = reviewAnswers({ questions: must(qs) ?? [], rows: must(rows) ?? [], startedAt: a.started_at, submittedAt: a.submitted_at, results: Object.keys(stored).length ? stored : null, timing });
  await audit(viewer.type, viewer.email, viewer.action, 'participants', participantId, null, { assessment_id: a.id });
  return {
    success: true,
    assessment: { id: a.id, kind: a.instruments?.kind || null, title: a.instruments?.title_ar || null, form: a.form || null, started_at: a.started_at, submitted_at: a.submitted_at },
    assessments: list.map((x: any) => ({ id: x.id, kind: x.instruments?.kind || null, form: x.form || null, submitted_at: x.submitted_at })),
    ...review,
  };
}
export async function assessmentAnswers(a: Admin, b: Body) {
  if (!writerRole(a)) throw new Fail('إجابات القياس للمدير وحده، لا لدور العرض', 403, 'forbidden');
  requireWrite(a);   // والعامل الثاني: مفتاح الإجابات سر من أسرار البنك (N10)
  return answersReview(String(b.participant_id || ''), b.assessment_id, { type: 'admin', email: a.email, action: 'admin.answers-view' });
}

// اعتماد المستوى: يعتمد الثلاثة دفعة واحدة، مع إمكان تعديل أي منها
export async function approve(a: Admin, b: Body) {
  requireWrite(a);
  const id = String(b.participant_id);
  const p = must(await db.from('participants').select('*').eq('id', id).maybeSingle());
  if (!p) throw new Fail('المشارك غير موجود', 404);
  await approveOne(a, p, b.levels || {}, b.notes || {});
  return { success: true };
}

// قلب الاعتماد لمشارك واحد: يستعمله الاعتماد من الملف والاعتماد الجماعي (approveBulk)، فلا نسخة ثانية من قواعده.
// levels: ما يُعتمد لكل بُعد (الفارغ يبقى على المحفوظ) · notes: علة مخالفة المستوى القائم لكل بُعد
async function approveOne(a: Admin, p: any, levels: Record<string, string>, notes: Record<string, string>, extra: Body = {}) {
  const id = p.id;
  const before = must(await db.from('placements').select('*').eq('participant_id', id)) ?? [];
  // المبدئي لا يُعتمد من هنا: يثبته قارئ دليله من شاشة إثبات المستوى (level-proofs.ts)
  if (provisionalRow(before)) throw new Fail(PROVISIONAL_HOLD_AR, 409, 'provisional');
  const now = new Date().toISOString();
  const rows = DIMENSIONS.map((d) => {
    const old = before.find((x: any) => x.dimension === d);
    const level = levels[d] || old?.level;
    if (!LEVELS.includes(level)) throw new Fail('حدّد مستوى كل بُعد');
    const changed = old && old.level !== level;
    // مخالفة المستوى القائم (المحسوب أو المعتمد قبله) تلزمها علة مكتوبة تُحفظ في admin_note
    if (overrideNeedsReason(old?.level, level, notes?.[d])) throw new Fail(`اكتب سبب مخالفة المستوى المحسوب في ${DIM_AR[d]} (${OVERRIDE_REASON_MIN} أحرف على الأقل)`, 400, 'override_reason');
    return {
      participant_id: id, dimension: d, level, source: changed || !old ? 'admin' : old.source,
      assessment_id: old?.assessment_id || null, decided_by: changed ? a.email : old?.decided_by || null,
      // وقت الاعتماد يبقى لبُعد معتمد لم يتغير مستواه: منه أول اعتماد المشارك (approvalOf.since، required_after في fieldsFor)
      decided_at: changed ? now : old?.decided_at || now, approved_at: old?.approved_at && !changed ? old.approved_at : now, approved_by: a.email,
      admin_note: notes?.[d] ? String(notes[d]).slice(0, 500) : old?.admin_note || null,
    };
  });
  // مستوى معتمد تغيّر في أثناء الرحلة: سبرنت بدأه لا يختفي منه (keepBegun في sprints.ts)
  const keep = before.some((x: any) => x.approved_at) && rows.some((r) => before.find((x: any) => x.dimension === r.dimension)?.level !== r.level)
    ? await (await import('./sprints.ts')).keepBegun(a, p, await journeyDefinition(p), before, rows) : null;
  must(await db.from('placements').upsert(rows));
  if (keep) await audit('admin', a.email, 'sprint.keep', 'participants', id, null, { kept: await keep() });
  // سجل المسار و«جديد في مستواك» (بطاقة المسار): من المسار المعتمد قبله إن كان، إلى المعتمد الآن. لا يُسقط الاعتماد إن تعذّر
  const lvOf = (list: any[]) => Object.fromEntries(list.map((x: any) => [x.dimension, x.level]));
  const fromLv = before.length === DIMENSIONS.length && before.every((x: any) => x.approved_at) ? lvOf(before) : null;
  const toLv = lvOf(rows);
  const [prFrom, prTo] = await Promise.all([fromLv ? participantPriority(id, fromLv).catch(() => null) : null, participantPriority(id, toLv).catch(() => null)]);
  await recordTrackChange(p, fromLv, toLv, a.email, { from: prFrom, to: prTo });
  // إطار ثبت من عمله ثم عدّله المدير: صف إثباته يتبع المستوى الجديد، فلا يرى مستويين ولا يُحسم اعتراضه على القديم
  for (const r of rows.filter((x) => { const old = before.find((y: any) => y.dimension === x.dimension); return old?.approved_at && old.level !== x.level; })) {
    const { error } = await db.from('level_proofs').update({ final_level: r.level, decided_by: a.email, decided_at: now, updated_at: now }).eq('participant_id', id).eq('dimension', r.dimension).eq('status', 'confirmed');
    if (error && !missingTable(error)) console.error('level proof sync', id, error.message);
  }
  const to = statusAfterApprove(p.status);
  if (to) {
    const res = await db.from('participants').update({ status: to }).eq('id', id);
    // الحالة الجديدة قائمة فيحجز الحساب هاتفه: تعارض الفهرس يُرد باسم الحساب القائم لا خطأ خادم
    if (isPhoneConflict(res.error)) throw await phoneConflictFail(p.phone, 'admin', id);
  }
  await audit('admin', a.email, 'placement.approve', 'participants', id, before, { rows, ...extra });
  // البريد يُنتظر: نسخة الدالة قد تنتهي بعد الرد فتضيع رسالة لم تُنتظر، والاعتماد الجماعي يرسل واحدة بعد أخرى فلا تتسابق
  // قراءة العداد فتتجاوز الحصة. المحجوب بالحصة يدخل الطابور (sendMail)، والمشارك يرى اعتماده في رحلته على كل حال
  const pay = await programPaymentDue(id).catch(() => false);
  await sendMail(p.email, pay ? 'اعتُمد مسارك في برنامج القادة' : 'اعتُمد مستواك في برنامج القادة', approvedMail(p.full_name, pay), [], { category: 'journey', ref: `participant:${id}` }).catch((e) => console.error(e));
}

// إشارات الاعتماد لمجموعة: المستوى المحفوظ، وتقييم آخر قياس مسلَّم لكل بُعد بالنموذج الحالي (evaluatePlacement
// والموافقة المطلقة كما في ملف المشارك)، وجدية الإجابة وطلب الإعادة من baselineProgress. قراءة واحدة لكل مصدر
async function approvalSignals(ids: string[]) {
  // counting-exempt: إشارات اعتماد لمعرّفات اختارها المدير، وis_demo يُقرأ ليُعامل حساب العرض في مكانه
  const people = (must(await db.from('participants').select('id, full_name, email, status, is_demo, placements(dimension, level, source, approved_at)').in('id', ids)) ?? []) as any[];
  // المؤشر الناقص يُستبقى به صاحبه، فيُحسب هنا لكل المختارين لا لأول 25 منهم
  const progress = await baselineProgress(ids, BULK_APPROVE_MAX);
  const submitted = Object.values(progress).filter((g: any) => g?.id && g.status === 'submitted').map((g: any) => g.id as string);
  const [results, model, answers] = await Promise.all([
    submitted.length ? db.from('assessment_results').select('*').in('assessment_id', submitted) : Promise.resolve({ data: [] as any[] }),
    db.from('placement_model').select('*').eq('id', 1).maybeSingle(),
    submitted.length ? db.from('assessment_answers').select('assessment_id, question_id, value, questions!inner(id, dimension, tier, options)').in('assessment_id', submitted).eq('questions.tier', 'behavior')
      : Promise.resolve({ data: [] as any[] }),
  ]);
  for (const r of [results, model, answers] as any[]) if (r.error) throw r.error;
  return people.map((p: any) => {
    const g = progress[p.id] || null;
    const aid = g?.status === 'submitted' ? g.id : null;
    const rows = ((answers as any).data || []).filter((x: any) => x.assessment_id === aid);
    const acq: Record<string, boolean> = aid ? acquiescenceFor(rows.map((x: any) => x.questions), Object.fromEntries(rows.map((x: any) => [x.question_id, x.value?.k]))) : {};
    const evaluations: Record<string, any> = {};
    for (const r of ((results as any).data || []).filter((x: any) => x.assessment_id === aid)) {
      evaluations[r.dimension] = evaluatePlacement({ knowledge: r.knowledge_pct, skill: r.skill_pct, behavior: r.behavior_pct }, (model as any).data || DEFAULT_MODEL, { acquiescence: acq[r.dimension] });
    }
    return { ...p, evaluations, effort: g?.effort || null, retake: g?.retake || null };
  });
}

// الاعتماد الجماعي بالمستوى المحسوب (المرحلة 1): المتسق يُعتمد، ومن عليه إشارة يُستبقى بسببه للمراجعة الفردية.
// dry_run: المعاينة وحدها (من يُعتمد، ومن يُستبقى ولماذا، وأثر البريد). التنفيذ يعيد الحكم على الخادم ولا يثق بالمعاينة.
export async function approveBulk(a: Admin, b: Body) {
  requireWrite(a);
  const ids = [...new Set((Array.isArray(b.participant_ids) ? b.participant_ids : []).map(String).filter(isUuid))] as string[];
  if (!ids.length) throw new Fail('اختر من تعتمدهم');
  if (ids.length > BULK_APPROVE_MAX) throw new Fail(`الحد ${BULK_APPROVE_MAX} مشاركًا في المرة الواحدة`);
  const signals = await approvalSignals(ids);
  // المرحلة 2: «بمستوى محدد» للمدير العام وحده، بتعليل إلزامي يُحفظ لكل من خالف مستواه المحسوب
  if (b.mode === 'set') return approveBulkSet(a, b, signals);
  const { ready, held } = splitForApproval(signals);
  // بريد الاعتماد إشعار: يحكمه نصيب غير الرموز، والزائد ينتظر في صندوق «لم يُرسل» ويخرج آليًّا حين تتحرر الحصة
  const win = await mailWindow().catch(() => null);
  const mail = mailForecast(ready.filter((r) => !signals.find((p: any) => p.id === r.id)?.is_demo).length, win ?? {});
  if (b.dry_run) return { success: true, ready, held, mail, mail_read: !!win?.read };
  const results: any[] = [];
  for (const r of ready) {
    const p = signals.find((x: any) => x.id === r.id);
    try { await approveOne(a, p, r.levels, {}, { bulk: true }); results.push({ id: r.id, full_name: r.full_name, ok: true }); }
    catch (e) { results.push({ id: r.id, full_name: r.full_name, ok: false, error: (e as Error).message }); }
  }
  // المرحلة 3: عينة عشوائية مما اعتُمد آليًا تُراجع يدويًا، وتُحفظ في السجل الجامع فيُعرف ما رُوجع وما بقي
  const approved = results.filter((x) => x.ok);
  const sample = pickSample(approved.map((x) => x.id)).map((id) => approved.find((x) => x.id === id));
  await audit('admin', a.email, 'placement.approve-bulk', 'participants', 'bulk', null, {
    approved: approved.map((x) => x.id), failed: results.filter((x) => !x.ok).map((x) => x.id), held: held.map((x) => ({ id: x.id, holds: x.holds.map((h: any) => h.key) })),
    sample: sample.map((x: any) => x.id),
  });
  return { success: true, results, held, mail, sample };
}

// اعتماد المحددين بمستوى واحد (المرحلة 2): قرار صريح من المدير العام، فلا تُستبقى الإشارات، والتعليل يلزم إن خالف
// مستوًى مفروضٌ محسوبَ أحد. كل مخالفة تُحفظ في ملف صاحبها بالتعليل نفسه، ويمر الاعتماد بـapproveOne كغيره
async function approveBulkSet(a: Admin, b: Body, signals: any[]) {
  requireSuper(a);
  const reason = String(b.reason || '').trim().slice(0, 500);
  const plan = planUniform(signals, b.levels || {}, reason);
  if (!Object.keys(plan.levels).length) throw new Fail('اختر مستوى لبُعد واحد على الأقل');
  // بريد الاعتماد إشعار: يحكمه نصيب غير الرموز، والزائد ينتظر في صندوق «لم يُرسل» ويخرج آليًّا حين تتحرر الحصة
  const win = await mailWindow().catch(() => null);
  const mail = mailForecast(plan.ready.filter((r: any) => !signals.find((p: any) => p.id === r.id)?.is_demo).length, win ?? {});
  if (b.dry_run) return { success: true, mode: 'set', ready: plan.ready, held: plan.held, needs_reason: plan.needs_reason, mail, mail_read: !!win?.read };
  if (!plan.reason_ok) throw new Fail(`اكتب تعليل مخالفة المستوى المحسوب (${OVERRIDE_REASON_MIN} أحرف على الأقل). يُحفظ في ملف كل من خالفه`, 400, 'override_reason');
  const results: any[] = [];
  for (const r of plan.ready) {
    const p = signals.find((x: any) => x.id === r.id);
    try { await approveOne(a, p, r.levels, notesFor(r, reason), { bulk: 'set' }); results.push({ id: r.id, full_name: r.full_name, ok: true }); }
    catch (e) { results.push({ id: r.id, full_name: r.full_name, ok: false, error: (e as Error).message }); }
  }
  await audit('admin', a.email, 'placement.approve-bulk', 'participants', 'bulk', null, {
    mode: 'set', levels: plan.levels, reason: reason || null,
    approved: results.filter((x) => x.ok).map((x) => x.id), failed: results.filter((x) => !x.ok).map((x) => x.id),
    overridden: plan.ready.filter((r: any) => r.changes.length).map((r: any) => ({ id: r.id, changes: r.changes })),
  });
  return { success: true, mode: 'set', results, held: plan.held, mail };
}

// تغيير الحالة، المدخل الواحد لشخص من ملفه أو لمجموعة من القائمة (participant_ids، حتى BULK_MAX):
// القواعد نفسها لكل واحد: سبب مكتوب للإيقاف والانسحاب يُحفظ في ملفه ويُبلَّغ به، ورد المقعد لمن ينسحب قبل أول باب.
export const BULK_MAX = 50;
export function setStatus(a: Admin, b: Body) { return changeStatus(a, b); }
// notify=false لأرشفة المكرر عند الدمج (duplicates.ts): السبب في السجل وحده، فلا ملاحظة في ملف المشارك ولا بريد يذكر التكرار
export async function changeStatus(a: Admin, b: Body, { notify = true, seatReturn = true } = {}) {
  requireWrite(a);
  const allowed = ['registered', 'profiled', 'assessing', 'pending_approval', 'placed', 'enrolled', 'completed', 'withdrawn', 'suspended'];
  if (!allowed.includes(b.status)) throw new Fail('حالة غير صالحة');
  const bulk = Array.isArray(b.participant_ids);
  const ids = [...new Set((bulk ? b.participant_ids : [b.participant_id]).map(String).filter(isUuid))] as string[];
  if (!ids.length) throw new Fail('اختر من تُغيَّر حالتهم');
  if (ids.length > BULK_MAX) throw new Fail(`الحد ${BULK_MAX} مشاركًا في المرة الواحدة`);
  // الإيقاف والانسحاب بسبب مكتوب: يُحفظ في السجل، ويُكتب في ملف المشارك ويُبلَّغ به بالبريد (notice-rules.js)
  const reason = statusNeedsReason(b.status) ? cleanStatusReason(b.reason) : null;
  if (statusNeedsReason(b.status) && !reason) throw new Fail('اكتب سبب الإيقاف أو الانسحاب: يُحفظ في ملف المشارك ويُبلَّغ به', 400, 'reason');
  // من هو على الحالة المطلوبة أصلًا يُتخطى: لا سجل ولا بريد مكرر
  // counting-exempt: حالة معرّفات اختارها المدير من قائمته (listFilter) قبل تغييرها، لا عدّ
  const current = (must(await db.from('participants').select('id, status, phone, merged_into').in('id', ids)) ?? []) as any[];
  let todo = current.filter((p) => p.status !== b.status).map((p) => p.id as string);
  // إعادة موقوف أو منسحب (ومنه المكرر المؤرشف) إلى حالة قائمة تحجز هاتفه: إن كان الهاتف لحساب قائم آخر لا يُعاد، ويُسمّى القائم.
  // الفردي يُرد بـ409، والجماعي يتخطاه ويعدّه في phone_conflicts
  const phoneConflicts: any[] = [];
  const reviving = (p: any) => ['suspended', 'withdrawn'].includes(p.status) && !['suspended', 'withdrawn'].includes(b.status) && p.phone;
  for (const p of current.filter((x) => todo.includes(x.id) && reviving(x))) {
    const owner = await phoneOwner(p.phone, p.id);
    if (!owner) continue;
    if (!bulk) throw adminPhoneTaken(owner);
    phoneConflicts.push({ participant_id: p.id, existing: adminPhoneTaken(owner).extra.existing });
  }
  todo = todo.filter((id) => !phoneConflicts.some((c) => c.participant_id === id));
  const phoneOf = new Map(current.map((p) => [p.id as string, p.phone]));
  const was = new Map(current.map((p) => [p.id as string, p.status as string]));
  const mergedInto = new Map(current.map((p) => [p.id as string, p.merged_into as string | null]));
  for (const pid of todo) {
    const res = await db.from('participants').update({ status: b.status }).eq('id', pid);
    if (isPhoneConflict(res.error)) {
      if (!bulk) throw await phoneConflictFail(phoneOf.get(pid), 'admin', pid);
      phoneConflicts.push({ participant_id: pid });
      continue;
    }
    must(res);
    await audit('admin', a.email, 'participant.status', 'participants', pid, { status: was.get(pid) ?? null }, { status: b.status, ...(reason ? { reason } : {}), ...(bulk ? { bulk: ids.length } : {}) });
    // إحياء حساب مدموج (دمج خاطئ): يُرفع وسم merged_into فيعود إلى أرقام الجهة، ويُسجَّل الرفع
    if (mergedInto.get(pid) && ['suspended', 'withdrawn'].includes(was.get(pid)!) && !['suspended', 'withdrawn'].includes(b.status)) {
      must(await db.from('participants').update({ merged_into: null }).eq('id', pid));
      await audit('admin', a.email, 'participant.unmerge', 'participants', pid, { merged_into: mergedInto.get(pid) }, { merged_into: null, status: b.status });
    }
    // خرج من البرنامج (انسحاب أو إيقاف): لا يبقى له «ينتظرك» بعمل لم يعد يستطيعه
    if (!inProgram(b.status)) await closeParticipantWaiting(pid);
    if (reason && notify) await OB.record(pid, { code: 'account_status', ref: `${b.status}:${new Date().toISOString().slice(0, 10)}`, ...RULES.account_status({ status: b.status, reason }) });
    // D20: من ينسحب قبل فتح أول باب يُرد مقعده إلى عقد جهته
    // seatReturn=false: الدمج قرّر ذلك قبل نقل صفوف الكتيب (duplicates.ts)، فلا يُعاد الفحص على حساب نُقلت صفوفه
    if (b.status === 'withdrawn' && seatReturn) {
      const { count } = await db.from('handbook_progress').select('module_id', { count: 'exact', head: true }).eq('participant_id', pid);
      if (!count) {
        const { data: back } = await db.from('entitlements').update({ revoked_at: new Date().toISOString(), revoked_by: 'seat-return' })
          .eq('participant_id', pid).eq('source', 'sponsor').is('revoked_at', null).select('organization_id');
        if (back?.length) await audit('admin', a.email, 'sponsor.seat-returned', 'organizations', back[0].organization_id, null, { participant: pid });
      }
    }
    // العودة إلى البرنامج تعيد تثبيت رعاية جهته بفحص المقاعد (المقعد المردود ليس قرارًا بسحبها، P1-06)، لمن ينقصه بند
    // وحده كما في access(): الدافع والمعفى لا يأخذان مقعدًا ولا يُفتح لهما طلب مقعد
    if (!inProgram(was.get(pid)) && inProgram(b.status)) {
      const { data: live } = await db.from('entitlements').select('item').eq('participant_id', pid).is('revoked_at', null);
      if (ITEMS.some((i) => !(live || []).some((x: any) => x.item === i))) await pinSponsorFor(pid, { auto: true });
    }
  }
  // D05: الحالة لا تُصدر شهادة؛ تصدر من اعتماد التقييم الختامي بقرار اجتاز أو اجتاز بملاحظات (final.ts)
  const done = todo.length - phoneConflicts.filter((c) => todo.includes(c.participant_id)).length;
  return { success: true, certificate: null, done, skipped: ids.length - done, ...(phoneConflicts.length ? { phone_conflicts: phoneConflicts } : {}) };
}

// إعادة القياس: يُلغى القياس الحالي ويُفتح جديد، والمستوى المعتمد يبقى حتى يُعتمد غيره
// إعادة القياس، المدخل الواحد (لشخص من ملفه أو لمجموعة من القائمة): يلغي القياس القائم ويسجّل الطلب عليه (من ومتى ولماذا)،
// فيرى المشارك بطاقة في الموقع حتى يسلّم قياسًا جديدًا، ويصله بريد بالنص نفسه (retake.js). السبب من مؤشر الجهد المحفوظ.
// الطلب الجماعي لمن سلّم ولم يُعتمد مستواه وحده (canRequestRetake)، والفردي كما كان: لأي مشارك.
export async function resetAssessment(a: Admin, b: Body) {
  requireWrite(a);
  const bulk = Array.isArray(b.participant_ids);
  const ids = [...new Set((bulk ? b.participant_ids : [b.participant_id]).map(String).filter(isUuid))] as string[];
  if (!ids.length) throw new Fail('اختر من تُطلب منهم الإعادة');
  if (ids.length > BULK_MAX) throw new Fail(`الحد ${BULK_MAX} مشاركًا في المرة الواحدة`);
  // counting-exempt: طلب إعادة القياس لمعرّفات اختارها المدير، وis_demo يُقرأ ليُتخطى بريد حساب العرض
  const rows = (must(await db.from('participants').select(`id, full_name, email, status, is_demo, placements(${PLACEMENT_COLS})`).in('id', ids)) ?? []) as any[];
  const progress = await baselineProgress(ids);
  const estMinutes = await baselineMinutes();
  const now = new Date().toISOString();
  let done = 0, skipped = 0;
  for (const p of rows) {
    const g = progress[p.id] || null;
    const cur = g?.id ? g : null;
    if (bulk && !canRequestRetake(p, cur)) { skipped += 1; continue; }
    const reason = retakeReason(cur?.status === 'submitted' ? cur.effort : null);
    if (cur) {
      must(await db.from('assessments').update({ status: 'void', retake_requested_at: now, retake_requested_by: a.email, retake_reason: reason }).eq('id', cur.id));
    }
    const provisional = approvalOf(p.placements).provisional;
    // رحلته مفتوحة: يُعاد المبدئي وحده، وما سلّمه من البعدي يبقى
    const base = provisional ? (must(await db.from('assessments').select('id, instruments!inner(kind)').eq('participant_id', p.id).eq('instruments.kind', 'baseline').neq('status', 'void')) as any[] || []).map((x) => x.id) : null;
    if (!base) await db.from('assessments').update({ status: 'void' }).eq('participant_id', p.id).neq('status', 'void');
    else if (base.length) must(await db.from('assessments').update({ status: 'void' }).in('id', base));
    // المبدئي تبقى رحلته مفتوحة بمستواه وحالته حتى يسلّم قياسًا جديدًا (assessmentSubmit)، فلا يفقد ما بدأه
    if (!provisional) await db.from('placements').delete().eq('participant_id', p.id).is('approved_at', null);
    const st: any = provisional ? { error: null } : await db.from('participants').update({ status: 'profiled' }).eq('id', p.id);
    if (isPhoneConflict(st.error)) throw await phoneConflictFail((await db.from('participants').select('phone').eq('id', p.id).maybeSingle()).data?.phone, 'admin', p.id);
    await audit('admin', a.email, 'assessment.reset', 'participants', p.id, null, { reason, assessment_id: cur?.id || null });
    // البريد من حصة الرسائل الجماعية (يُصفّ عند بلوغ الحد اليومي)، وتعذّره لا يُسقط الطلب المسجَّل: البطاقة في الموقع تكفي
    if (cur && p.email && !p.is_demo) {
      await sendMail(p.email, RETAKE_MAIL_SUBJECT, retakeMail(p.full_name, retakeText(reason, estMinutes, { provisional })), [], { category: 'journey', kind: 'bulk', ref: `participant:${p.id}` }).catch((e) => console.error('retake mail:', e));
    }
    done += 1;
  }
  return { success: true, done, skipped };
}

// عناوين المتطلبات بلا رموز خام (P8): العنوان يحمل رموز إعداد النشاط ({sessions:الرمز} وأخواتها)، فيُحوَّل
// بإعدادات متطلبات برنامجه كما يراه المشارك في رحلته وفي بريد قرار المراجعة. قراءة واحدة لكل البرامج في القائمة،
// وتعذّرها يُبقي العنوان كما هو (renderJourneyText يترك ما لا يعرفه) ولا يُسقط القائمة.
export async function readableReqTitles<T extends { stage_requirements?: any }>(rows: T[]): Promise<T[]> {
  const programs = [...new Set(rows.map((r) => r.stage_requirements?.program_id).filter(Boolean))];
  const withToken = rows.some((r) => String(r.stage_requirements?.title_ar || '').includes('{'));
  if (!programs.length || !withToken) return rows;
  const { data } = await db.from('stage_requirements').select('code, config, program_id').in('program_id', programs);
  const byProgram = new Map<string, any[]>();
  for (const r of data || []) (byProgram.get(r.program_id) || byProgram.set(r.program_id, []).get(r.program_id)!).push(r);
  return rows.map((r) => {
    const sr = r.stage_requirements;
    if (!sr?.title_ar || !String(sr.title_ar).includes('{')) return r;
    return { ...r, stage_requirements: { ...sr, title_ar: renderJourneyText(sr.title_ar, { reqs: byProgram.get(sr.program_id) || [] }) } };
  });
}

// مراجعة متطلب أرسله المشارك (سجل معالم، خطة تطوير…) أو تسجيل جلسة
// بريد للمشارك بقرار المراجعة؛ فشله لا يُفشل القرار نفسه
async function notifyReview(participantId: string, requirementId: string, returned: boolean, note?: unknown) {
  const [{ data: p }, { data: r }] = await Promise.all([
    db.from('participants').select('full_name, email').eq('id', participantId).single(),
    db.from('stage_requirements').select('title_ar, program_id').eq('id', requirementId).single(),
  ]);
  if (!p?.email) return;
  // العنوان يحمل رموز إعداد النشاط ({sessions:الرمز} وأخواتها) فيُحوَّل بما يراه المشارك في رحلته، لا يُرسل خامًا
  const [row] = await readableReqTitles([{ stage_requirements: r }]);
  const title = row.stage_requirements?.title_ar || 'بند في رحلتك';
  mailLater(sendMail(p.email, returned ? 'ملاحظة من المستشار على رحلتك' : 'اعتُمد بند في رحلتك',
    reviewMail(p.full_name, title, returned, note ? String(note) : null), [], { category: 'journey', topic: returned || note ? 'review-returned' : 'review-approved' }), 'admin mail');
}

// قرار على ما قُرئ وحده: الصف ما زال بانتظار المراجعة وبالملف والملاحظة والإجابات نفسها، بتحديث مشروط لا بكتابة فوقه
async function reviewAsRead(ids: { participant_id: string; requirement_id: string }, patch: Body, seen: string) {
  const row = must(await db.from('participant_requirements').select('*').eq('participant_id', ids.participant_id).eq('requirement_id', ids.requirement_id).maybeSingle()) as any;
  if (['done', 'returned'].includes(row?.status)) throw new Fail(DECIDED_AR, 409, 'decided');
  if (row?.status !== 'submitted' || seen !== await reqSeen(row)) throw staleSeen();
  let q: any = db.from('participant_requirements').update(patch).eq('participant_id', ids.participant_id).eq('requirement_id', ids.requirement_id).eq('status', 'submitted');
  // الشرط في عنوان الطلب: الطويل من الملاحظة والإجابات يكفيه ما قورن قبله، ووقت التسليم يتغير مع كل تسليم
  const fits = (v: unknown) => encodeURIComponent(typeof v === 'string' ? v : JSON.stringify(v ?? null)).length <= 2000;
  for (const c of ['evidence_path', 'submitted_at', 'note', 'answers']) if (c in row && fits(row[c])) q = sameValue(q, c, row[c]);
  const hit = must(await q.select('participant_id')) as any[] | null;
  if (!hit?.length) throw staleSeen();
}

export async function reviewRequirement(a: Admin, b: Body) {
  requireWrite(a);
  const status = b.status === 'done' ? 'done' : b.status === 'returned' ? 'returned' : b.status === 'pending' ? 'pending' : null;
  if (!status) throw new Fail('حالة غير صالحة');
  // الاعتماد الجماعي (bulk) للذاتي الإقرار وحده (تصور المرحلة 2، 2.4): الحارس هنا لا في الواجهة وحدها، والتصنيف من الثابت الواحد
  if (b.bulk === true && status === 'done') {
    const [{ data: r }, { data: s }] = await Promise.all([
      db.from('stage_requirements').select('kind').eq('id', String(b.requirement_id)).maybeSingle(),
      db.from('participant_requirements').select('evidence_path, answers').eq('participant_id', String(b.participant_id)).eq('requirement_id', String(b.requirement_id)).maybeSingle(),
    ]);
    if (reviewClass((r as any)?.kind, (s as any) || {}) !== 'self') throw new Fail(BULK_REVIEW_REFUSED_AR, 409, 'bulk_evidence');
  }
  const now = new Date().toISOString();
  const ids = { participant_id: String(b.participant_id), requirement_id: String(b.requirement_id) };
  const patch = { status, note: b.note ? String(b.note).slice(0, 1000) : null, reviewed_by: a.email, reviewed_at: now, completed_at: status === 'done' ? now : null };
  if (seenOf(b)) await reviewAsRead(ids, patch, seenOf(b) as string);
  else must(await db.from('participant_requirements').upsert({ ...ids, ...patch }));
  await audit('admin', a.email, 'requirement.review', 'participants', String(b.participant_id), null, { requirement: b.requirement_id, status, ...(b.note ? { note: String(b.note).slice(0, 1000) } : {}), ...(b.override ? { override: true } : {}) });
  if (status !== 'pending') notifyReview(String(b.participant_id), String(b.requirement_id), status === 'returned', b.note);
  return { success: true };
}

// تدخل في مرحلة لمشارك بعينه: يفتحها، أو يعتمد اكتمالها، أو يعفيه منها؛ وstage_action فارغ يلغي التدخل.
// يخص برنامج المشارك الحالي، فلا يسري إن انتقل إلى برنامج آخر.
// الفعل في stage_action لا action: حقل action في الطلب اسم الإجراء نفسه (admin.stage-override) الذي يوزَّع عليه،
// فكان الفعل والاسم يتنازعان الحقل ولا يصل التدخل أبدًا (تدقيق الجاهزية، admin-core-1)
export async function stageOverride(a: Admin, b: Body) {
  requireWrite(a);
  // غياب الحقل لا يُفهم إلغاءً: الإلغاء يحذف التدخل، فلا يكون إلا بقيمة فارغة صريحة
  if (!('stage_action' in b)) throw new Fail('حدّد الإجراء على المرحلة');
  const p = await overrideTarget(b.participant_id);
  const def = await journeyDefinition(p);
  const stage = def.stages.find((s: any) => s.key === String(b.stage_key || ''));
  if (!stage) throw new Fail('المرحلة ليست في رحلة هذا المشارك', 404);
  const action = b.stage_action == null || b.stage_action === '' ? null : String(b.stage_action);
  if (action && !['open', 'complete', 'skip', 'include', 'exclude'].includes(action)) throw new Fail('إجراء غير معروف');
  // السبرنت (sprints.ts): include وexclude يزيدان سبرنتات هذا المشارك أو ينقصانها بسبب مكتوب، وما يمنع التدخل يُفحص هناك
  const SP = await import('./sprints.ts');
  const before = stage.rules?.sprint ? await SP.sprintsNow(p, def) : null;
  const sprinted = await SP.sprintOverride(a, p, def, stage, action, b.note);
  if (!sprinted) await writeOverride(a, p.id, def.program_id, stage.key, action, b.note);
  await audit('admin', a.email, action ? `stage.${action}` : 'stage.reset', 'participants', p.id, null, { stage: stage.key, program: def.program_id, note: b.note || null });
  if (before != null && (await SP.sprintsNow(p, def)) !== before) await SP.noticeChange(p.id, 'team');
  return { success: true };
}

// المشارك الذي يُتدخَّل في رحلته، والكتابة الواحدة في participant_stage_overrides: يقرؤهما التدخل في مرحلة والنقل
// بين المراحل معًا، فلا تختلف قاعدة الكتابة بينهما. action فارغ يحذف التدخل
async function overrideTarget(id: unknown) {
  const p = must(await db.from('participants').select('id, organization_id, full_name, email, is_demo').eq('id', String(id || '')).maybeSingle());
  if (!p) throw new Fail('المشارك غير موجود', 404);
  return p as any;
}
async function writeOverride(a: Admin, pid: string, program: string, stageKey: string, action: string | null, note: unknown) {
  const key = { participant_id: pid, program_id: program, stage_key: stageKey };
  if (action) must(await db.from('participant_stage_overrides').upsert({ ...key, action, note: note ? String(note).slice(0, 1000) : null, by_email: a.email, created_at: new Date().toISOString() }));
  else must(await db.from('participant_stage_overrides').delete().eq('participant_id', pid).eq('program_id', program).eq('stage_key', stageKey));
}

// نقل مشارك إلى مرحلة (ملف المشارك، تصور 2026-11-23): خطة واحدة من planMove (stage-move.js) التي عاينها المدير،
// تُتحقق كلها قبل أي كتابة ثم تُكتب تدخلاتها بقاعدة التدخل في مرحلة نفسها (writeOverride)، بسطر سجل واحد يحمل الخطة
// وسببها، وبريد واحد للمشارك يسمي مرحلته الجديدة بلا السبب (السبب للسجل الداخلي). الحساب التجريبي يُنقل كالتدخل في
// مرحلة، ولا يصله بريد (sendMail يتخطى بريده). يعيد الرحلة بعد النقل، فتعرضها الواجهة دون انتظار طلب آخر.
// البريد اختياري بقرار المدير (طلب المالك 2026-11-24): notify === false لا يُرسل شيئًا، والسجل يحمل notified فيُعرف أُرسل أم لا
export async function stageMove(a: Admin, b: Body) {
  requireWrite(a);
  const notify = b.notify !== false;
  const reason = String(b.reason || '').trim();
  if (reason.length < MOVE_REASON_MIN) throw new Fail('اكتب سبب النقل (يُحفظ في السجل)');
  const p = await overrideTarget(b.participant_id);
  const j: any = await journeyFor(p, { lite: true });
  const plan = planMove(j.journey, String(b.stage_key || ''), b.choices && typeof b.choices === 'object' ? b.choices : {});
  if (!plan.ok) throw new Fail(plan.error, 400, 'stage_move');
  const program = j.def.program_id;
  // سبرنت أُضيف لهذا المشارك وحده لا يُحذف تدخله فيخرج من رحلته (sprints.ts)
  if (j.journey.some((s: any) => s.sprint && plan.clears.some((c) => c.key === s.key))) {
    const out = await (await import('./sprints.ts')).droppedSprints(p, await journeyDefinition(p), plan.clears.map((c) => c.key));
    const name = j.journey.find((s: any) => out.includes(s.key))?.title_ar;
    if (name) throw new Fail(`«${name}» أُضيف لهذا المشارك وحده، ونقله يُخرجه من رحلته. ألغِ الإضافة أولًا أو دعه يكمله`, 409, 'sprint');
  }
  // الكتابة كلها في معاملة واحدة (leaders.apply_stage_move، ترحيل 20261128100000): تُحذف التدخلات وتُكتب معًا أو لا يتغير شيء،
  // فلا يبقى مشارك في منتصف نقل. الصفوف بقاعدة writeOverride نفسها (الملاحظة مقصوصة، والكاتب، والوقت). قبل الترحيل يُرد النقل
  // بـnot_migrated صراحةً بدل كتابة غير ذرية (التدخل في مرحلة الواحدة يعمل كما كان)
  const { error } = await db.rpc('apply_stage_move', {
    p_participant: p.id, p_program: program, p_clears: plan.clears.map((c) => c.key),
    p_writes: plan.writes.map((w) => ({ stage_key: w.key, action: w.action })), p_note: reason.slice(0, 1000), p_by: a.email,
  });
  if (error) {
    if (['PGRST202', '42883'].includes(String((error as any).code))) throw new Fail('نقل المشارك بين المراحل غير مفعّل بعد: يلزم تطبيق ترحيل القاعدة', 409, 'not_migrated');
    throw error;
  }
  await audit('admin', a.email, 'stage.move', 'participants', p.id, null, {
    to: plan.target.key, direction: plan.direction, program, reason,
    writes: plan.writes.map((w) => ({ stage: w.key, action: w.action })), clears: plan.clears.map((c) => ({ stage: c.key, was: c.was })),
    notified: notify && !!p.email,
  });
  if (notify && p.email) mailLater(sendMail(p.email, 'تحديث في رحلتك', stageMoveMail(p.full_name, plan.target.title_ar), [], { category: 'journey', topic: 'stage-move' }), 'admin mail');
  const fresh: any = await journeyFor(p, { lite: true });
  return { success: true, summary: plan.summary, direction: plan.direction, journey: withoutAnswers(fresh.journey), progress: fresh.progress ?? null };
}

// مرحلة جديدة في برنامج (المرحلة 22، 4.4): أربعة حقول (الاسم والمحور والنوع والمدة)، وتُدرج آخر محورها لا آخر الرحلة.
// sort مشترك بين المحاور، فيُزاح ما بعد موضعها بواحد بمنطق الترتيب نفسه، وكل ذلك يمر بحارس القواعد (withGuard) قبل أي كتابة،
// ويُسجَّل صف تدقيق واحد يذكر المفاتيح المزاحة والمرحلة التي صار مرجع «بعد السابقة» لها هو الجديدة
const PHASE_ORDER = ['admission', 'qualification', 'impact'];
export const STAGE_CREATE_MODES = ['required', 'on_demand', 'optional'];
// موضع الإدراج: بعد آخر مرحلة من المحور نفسه، وإلا بعد آخر مرحلة من محور يسبقه، وإلا أول الرحلة
export function stageInsertAt(list: any[], phase: string) {
  const sorted = [...list].sort((x, y) => (x.sort ?? 0) - (y.sort ?? 0));
  const rank = PHASE_ORDER.indexOf(phase);
  let at = 0;
  sorted.forEach((s, i) => { const r = PHASE_ORDER.indexOf(s.phase); if (s.phase === phase || (r >= 0 && r < rank)) at = i + 1; });
  const sort = at < sorted.length ? Number(sorted[at].sort ?? 0) : Number(sorted[sorted.length - 1]?.sort ?? 0) + 1;
  // ما يُزاح: كل مرحلة sort لها يساوي موضع الإدراج أو يزيد، بواحد، فلا تتكرر قيمة ولا يتغير ترتيب ما سواها
  const shifted = sorted.filter((s) => Number(s.sort ?? 0) >= sort);
  return { sort, shifted, next: sorted[at] || null };
}
export async function stageCreate(a: Admin, b: Body) {
  requireWrite(a);
  const pid = /^[0-9a-f-]{36}$/.test(String(b.program_id || '')) ? String(b.program_id) : await defaultProgramId();
  const title = String(b.title_ar || '').trim().slice(0, 120);
  if (!title) throw new Fail('اسم المرحلة مطلوب');
  const why = hardcodedFacts(title);
  if (why) throw new Fail(why, 400, 'hardcoded');
  const phase = PHASE_ORDER.includes(b.phase) ? b.phase : 'qualification';
  const mode = STAGE_CREATE_MODES.includes(b.mode) ? b.mode : 'required';
  const days = Math.max(0, Math.min(365, Math.round(Number(b.duration_days) || 0)));
  const rows = must(await db.from('journey_stages').select('*').eq('program_id', pid), 'تعذّرت قراءة المراحل') as any[];
  const { sort, shifted, next } = stageInsertAt(rows || [], phase);
  // المفتاح جديد حتمًا: الكتابة أدناه upsert، ومفتاح قائم يُكتب فوقه بدل أن يُرفض
  let key = `s-${Date.now().toString(36)}`;
  while (rows.some((s) => s.key === key)) key += 'x';
  const rules = mode === 'required' ? {} : { mode };
  const fresh = { key, title_ar: title, phase, sort, active: true, rules, duration_days: days };
  const moved = new Set(shifted.map((s: any) => s.key));
  await withGuard(pid, (list) => [...list.map((s: any) => (moved.has(s.key) ? { ...s, sort: Number(s.sort ?? 0) + 1 } : s)), fresh]);
  // الإزاحة والمرحلة الجديدة في عبارة كتابة واحدة: تُنشأ في موضعها ويُزاح ما بعدها معًا، أو لا يتغير شيء
  const saved = await writeStages(a, shifted, [...shifted.map((s: any) => ({ ...s, sort: Number(s.sort ?? 0) + 1 })), { program_id: pid, ...fresh, duration_label: '' }], 'تعذّر إنشاء المرحلة، ولم يتغير شيء');
  const row = saved.find((s: any) => s.key === key);
  await audit('admin', a.email, 'journey_stages.create', 'journey_stages', `${pid}:${key}`, null,
    { title_ar: title, phase, mode, duration_days: days, sort, shifted: shifted.map((s: any) => s.key), after_new: next?.key || null });
  return { success: true, row, shifted: shifted.map((s: any) => s.key), next: next?.key || null };
}

// ── الإعدادات القابلة للتحرير: كل ما يشكّل المنهجية ──
// قائمة بيضاء بالجداول وحقولها، فلا يكتب أحد في جدول أو عمود غير مقصود.
const ENTITIES: Record<string, { table: string; key: string[]; fields: string[]; sortable?: boolean }> = {
  grid_cells:         { table: 'grid_cells', key: ['dimension', 'level'], fields: ['description_ar', 'path_title_ar'] },
  placement_model:    { table: 'placement_model', key: ['id'],
                        fields: ['w_knowledge', 'w_skill', 'w_behavior', 'min_intermediate', 'min_advanced', 'floor_intermediate', 'floor_advanced', 'borderline',
                                 'rci_reliability', 'rci_sd', 'impact_min_n', 'rater_threshold', 'min_behavior_items', 'rci_practice'] },
  journey_stages:     { table: 'journey_stages', key: ['program_id', 'key'], sortable: true,
                        fields: ['title_ar', 'duration_label', 'duration_days', 'description_ar', 'activities_ar', 'outcome_ar', 'phase', 'active', 'sort',
                                 'mode', 'mode_note_ar', 'builds_on_ar', 'rules'] },
  stage_requirements: { table: 'stage_requirements', key: ['id'], sortable: true,
                        fields: ['program_id', 'stage_key', 'dimension', 'level', 'code', 'title_ar', 'help_ar', 'kind', 'required', 'needs_review', 'active', 'sort', 'config'] },
  questions:          { table: 'questions', key: ['id'], sortable: true,
                        fields: ['instrument_id', 'dimension', 'code', 'tier', 'text_ar', 'help_ar', 'kind', 'options', 'weight', 'active', 'sort', 'competency_ar', 'chapter_key',
                                 'anchor_code', 'retro', 'text_rater_ar', 'form'] },
  handbook_modules:   { table: 'handbook_modules', key: ['id'], sortable: true,
                        fields: ['dimension', 'chapter_key', 'title_ar', 'min_level', 'body_md', 'sort', 'reflection_ar', 'quiz_md'] },
  learning_models:    { table: 'learning_models', key: ['id'], sortable: true,
                        fields: ['dimension', 'key', 'sort', 'title_ar', 'icon', 'summary_ar', 'when_ar', 'steps_ar', 'source_ar', 'min_level', 'points', 'fields', 'active', 'capstone_sort', 'scopes'] },
  content_items:      { table: 'content_items', key: ['id'], sortable: true,
                        fields: ['kind', 'title_ar', 'description_ar', 'url', 'minutes', 'dimension', 'min_level', 'only_level', 'track_keys', 'exclude_tracks', 'required', 'min_pct', 'sort', 'active'] },
  tracks:             { table: 'tracks', key: ['key'], sortable: true,
                        fields: ['title_ar', 'title_en', 'summary_ar', 'focus_ar', 'journey_ar', 'priority_dimension'] },
  organizations:      { table: 'organizations', key: ['id'],
                        fields: ['name', 'name_en', 'logo', 'cert_cobrand', 'cert', 'short_name', 'sector', 'seats', 'color', 'invite_code', 'domains', 'contact_name', 'contact_email', 'contact_phone', 'status', 'notes', 'contract_cents', 'show_value', 'contract_starts', 'contract_ends', 'companion_allowed', 'coord_nudges'] },
  instruments:        { table: 'instruments', key: ['id'], fields: ['title_ar', 'intro_ar', 'est_minutes', 'active'] },
};

// حقول النموذج التعليمي: cleanModelFields في logic.js (نقية، يختبر حفظها لخصائص المصفوفة ذهابًا وإيابًا)
const cleanModelFields = (input: unknown) => cleanModelFieldsOf(input, (m: string) => { throw new Fail(m); });

// ── المسارات الـ27 ──
// مسار كل مشارك من مستوياته الحالية. "مفعّل" = اعتُمدت مستوياته الثلاثة.
async function placementsByParticipant() {
  const { data } = await db.from('placements').select('participant_id, dimension, level, approved_at, source');
  const byP: Record<string, { levels: Record<string, string>; approved: number; provisional: boolean }> = {};
  for (const r of data || []) {
    const x = (byP[r.participant_id] ||= { levels: {}, approved: 0, provisional: false });
    x.levels[r.dimension] = r.level;
    if (r.approved_at) x.approved++; else if (r.source === PROVISIONAL) x.provisional = true;
  }
  return byP;
}

async function trackStats() {
  // أعداد المسارات بقاعدة العد (counted) وبصفحات: كان حساب العرض المعتمد آليًا يُعدّ في مساره، والقراءة تقف عند 1000 صف
  const [byP, ps] = await Promise.all([placementsByParticipant(), all((f, t) => counted(db.from('participants').select('id, status')).order('id').range(f, t))]);
  const status = Object.fromEntries((ps || []).map((p: any) => [p.id, p.status]));
  const out: Record<string, { total: number; active: number; pending: number; completed: number; provisional?: number }> = {};
  for (const [id, x] of Object.entries(byP)) {
    const k = trackKey(x.levels);
    if (!k || !(id in status)) continue;
    const t = (out[k] ||= { total: 0, active: 0, pending: 0, completed: 0 });
    t.total++;
    if (status[id] === 'completed') t.completed++;
    else if (x.approved === 3) t.active++;
    else if (x.provisional) t.provisional = (t.provisional || 0) + 1;   // رحلته مفتوحة، ولا ينتظر اعتمادًا
    else t.pending++;
  }
  return out;
}

// تفصيل مسار: هويته، ومشاركوه، وكتابه كما يراه المشارك بابًا بابًا
export async function track(b: Body) {
  const key = String(b.key || '');
  if (!/^M[1-3]I[1-3]L[1-3]$/.test(key)) throw new Fail('رمز مسار غير صالح');
  const levels = Object.fromEntries(DIMENSIONS.map((d, i) => [d, LEVELS[Number(key[i * 2 + 1]) - 1]]));
  const [t, byP, mods, models] = await Promise.all([
    db.from('tracks').select('*').eq('key', key).maybeSingle(),
    placementsByParticipant(),
    db.from('handbook_modules').select('*'),
    db.from('learning_models').select('id, key, dimension, min_level, active, scopes, capstone_sort, title_ar').not('capstone_sort', 'is', null),
  ]);
  const ids = Object.entries(byP).filter(([, x]) => trackKey(x.levels) === key).map(([id, x]) => ({ id, approved: x.approved === 3 }));
  const { data: ps } = ids.length
    ? await listed(db.from('participants').select('id, full_name, email, organization_name, status').in('id', ids.map((x) => x.id)))
    : { data: [] };
  const approved = new Set(ids.filter((x) => x.approved).map((x) => x.id));
  const priority = (t.data as any)?.priority_dimension || null;
  return {
    success: true, track: t.data || { key }, levels,
    // ما يراه المشارك فعلًا: ملف التعريف وسطر أقوى أطره
    profile: await profileFor(levels, priority), strengths: strengthsLine(levels, priority),
    // المشروع التطبيقي مشتق من فصول الوثيقة بنطاق المشروع، ولا يُكتب يدويًا
    project: trackProject(models.data || [], levels, 'project', (t.data as any)?.priority_dimension || null),
    participants: (ps || []).map((p: any) => ({ ...p, approved: approved.has(p.id) })),
    handbook: handbookModulesFor(mods.data || [], levels).map((m: any) => ({
      id: m.id, dimension: m.dimension, title: m.title_ar, min_level: m.min_level,
      md: filterHandbookMd(m.body_md, levels[m.dimension]),
    })),
  };
}

// مراحل البرنامج ومتطلباته: البرنامج المطلوب، أو الافتراضي
const PROGRAM_SCOPED = new Set(['journey_stages', 'stage_requirements']);
// منهج مسار كما يراه صاحبه: مواد البنك التي تخصه، وأبواب الكتاب
export async function curriculum(b: Body) {
  const levels = trackLevels(b.track);
  if (!levels) throw new Fail('اختر مسارًا');
  const [items, mods] = await Promise.all([
    db.from('content_items').select('*').eq('active', true),
    db.from('handbook_modules').select('id, dimension, sort, min_level, title_ar').not('body_md', 'is', null).neq('body_md', ''),
  ]);
  return {
    success: true, track: b.track,
    items: curriculumFor(items.data || [], levels),
    chapters: handbookModulesFor((mods.data || []).map((m: any) => ({ ...m, body_md: '1' })), levels).map((m: any) => ({ id: m.id, dimension: m.dimension, title: m.title_ar })),
  };
}

export async function catalog(b: Body = {}) {
  const programId = /^[0-9a-f-]{36}$/.test(String(b.program_id || '')) ? String(b.program_id) : await defaultProgramId();
  const names = Object.keys(ENTITIES);
  // بنود الأسئلة تتراكم مع كل إصدار، فتُقرأ بصفحات كي لا تقف عند حد الألف
  const res = await Promise.all(names.map((n) => all((f, t) => {
    const e = ENTITIES[n];
    let q = db.from(e.table).select('*');
    if (PROGRAM_SCOPED.has(n)) q = q.eq('program_id', programId);
    if (e.sortable) q = q.order('sort');
    return e.key.reduce((x: any, k: string) => x.order(k), q).range(f, t);
  })));
  const out: Body = { success: true, program_id: programId };
  names.forEach((n, i) => { out[n] = res[i]; });
  // أي أداة لها إجابات مُرسلة؟ تعديل أسئلتها يتطلب إصدارًا جديدًا
  // counting-exempt: قفل تحرير الأداة لا عدّ: أي قياس مُرسل عليها يقفلها مهما كان صاحبه
  const used = await all((f, t) => db.from('assessments').select('instrument_id').eq('status', 'submitted').order('id').range(f, t));
  out.locked_instruments = [...new Set(used.map((u: any) => u.instrument_id))];
  // مختبرات كل باب: يراها المحرر ويُنبَّه بها قبل حذف الباب
  const { data: labs } = await db.from('lab_items').select('key, dimension, chapter_key, title_ar, min_level, active').order('sort');
  out.lab_links = labs || [];
  out.track_stats = await trackStats();
  out.book_stats = await bookStats();
  // D07: دفعة جارية تقفل معيار التسكين (save أدناه)؛ تُعرض قبل التعديل لا بعد الضغط على حفظ
  out.running_cohort = await runningCohort(null);
  // مدة القياس من المصدر الواحد (baselineMinutes) لتملأ {assessment_minutes} في معاينة الرحلة
  out.assessment_minutes = await baselineMinutes().catch(() => null);
  return out;
}

// ── الكتاب والنماذج: التتبع والتقييم ──
// لكل باب: كم أتمّه ومتوسط نتيجة اختباره. لكل نموذج: المسودات والمسلّم والمقيّم ومتوسط التقييم.
async function bookStats() {
  // سجلات التقدم والنقاط تتجاوز الألف بسرعة (مشارك × 27 بابًا)، فتُقرأ كلها بصفحات
  const [prog, subs, pts] = await Promise.all([
    all((f, t) => db.from('handbook_progress').select('module_id, quiz_score, quiz_total').order('participant_id').order('module_id').range(f, t)),
    all((f, t) => db.from('model_submissions').select('model_id, status, rating').order('id').range(f, t)),
    all((f, t) => db.from('points_ledger').select('participant_id, points').order('id').range(f, t)),
  ]);
  const chapters: Record<string, { done: number; score: number; total: number }> = {};
  for (const r of prog) {
    const c = (chapters[r.module_id] ||= { done: 0, score: 0, total: 0 });
    c.done++; c.score += r.quiz_score; c.total += r.quiz_total;
  }
  const models: Record<string, { draft: number; submitted: number; reviewed: number; returned: number; rated: number; rating: number }> = {};
  for (const r of subs) {
    const m = (models[r.model_id] ||= { draft: 0, submitted: 0, reviewed: 0, returned: 0, rated: 0, rating: 0 });
    m[r.status as 'draft']++;
    if (r.rating) { m.rated++; m.rating += r.rating; }
  }
  const per: Record<string, number> = {};
  for (const r of pts) per[r.participant_id] = (per[r.participant_id] || 0) + r.points;
  const totals = Object.values(per);
  return {
    chapters, models,
    readers: totals.length,
    points: { participants: totals.length, total: totals.reduce((a, n) => a + n, 0), avg: totals.length ? Math.round(totals.reduce((a, n) => a + n, 0) / totals.length) : 0 },
    // «للقراءة» وبطاقات الاعتماد بعدّ القائمة نفسها (readingCounts): المسلَّم غير المقروء بلا البطاقة وبلا الحساب التجريبي.
    // كان يعدّ كل مسلَّم فيدخله التجريبي والبطاقة، فيختلف العدّاد عن القائمة تحته
    ...(await waitingModels(subs)),
  };
}

async function waitingModels(subs: any[]) {
  const fallback = () => ({ to_review: subs.filter((r: any) => r.status === 'submitted').length, to_approve: 0 });
  const { data, error } = await listed(db.from('model_submissions').select('participant_id, status, submitted_at, learning_models(key), participants!inner(is_demo)').eq('status', 'submitted'), 'participants');
  if (error) return fallback();
  const c = readingCounts(data || []);
  return { to_review: c.read, to_approve: c.gates };
}

// الكتاب والنماذج كما يراها مشارك في مسار معين، مع الإجابات الصحيحة للإدارة
export async function bookPreview(b: Body) {
  const key = String(b.track || '');
  if (!/^M[1-3]I[1-3]L[1-3]$/.test(key)) throw new Fail('رمز مسار غير صالح');
  const levels = Object.fromEntries(DIMENSIONS.map((d, i) => [d, LEVELS[Number(key[i * 2 + 1]) - 1]]));
  // النطاق يغيّر الكتاب كالمستوى: بلا نطاق تُعرض كتل البرامج والمحافظ كلها كما يراها من لم يحدد نطاقه
  const scope = SCOPES.includes(String(b.scope)) ? String(b.scope) : null;
  const [t, mods, models, labs] = await Promise.all([
    db.from('tracks').select('*').eq('key', key).maybeSingle(),
    db.from('handbook_modules').select('*'),
    db.from('learning_models').select('*'),
    db.from('lab_items').select('key, dimension, chapter_key, title_ar, min_level, active').eq('active', true).order('sort'),
  ]);
  return {
    success: true, track: t.data || { key }, levels, scope,
    chapters: handbookModulesFor(mods.data || [], levels).map((m: any) => ({
      id: m.id, dimension: m.dimension, title: m.title_ar, min_level: m.min_level,
      md: filterHandbookMd(m.body_md, levels[m.dimension], scope), reflection: m.reflection_ar || '', quiz: quizFor(m.quiz_md, levels[m.dimension], scope),
      // مختبرات الباب التي تصل هذا المسار، كما تظهر للمشارك أسفل الباب
      labs: (labs.data || []).filter((l: any) => l.dimension === m.dimension && l.chapter_key === m.chapter_key
        && LEVELS.indexOf(levels[l.dimension]) >= LEVELS.indexOf(l.min_level)).map((l: any) => ({ key: l.key, title: l.title_ar })),
    })),
    // بلا نطاق تُعرض نماذج النطاقات كلها، كما تُعرض كتلها في الكتاب
    models: scope ? modelsFor(models.data || [], levels, scope) : modelsFor((models.data || []).map((m: any) => ({ ...m, scopes: [] })), levels),
  };
}

export async function submissions(b: Body) {
  let q = listed(db.from('model_submissions')
    .select('id, status, rating, bonus, submitted_at, reviewed_at, updated_at, model_id, participant_id, participants!inner(id, full_name, email, organization_name, organization_id, is_demo), learning_models(key, title_ar, dimension, points)')
    .neq('status', 'draft'), 'participants').order('submitted_at', { ascending: false }).limit(LIST_LIMIT);
  if (b.status) q = q.eq('status', String(b.status));
  if (b.model_id) q = q.eq('model_id', String(b.model_id));
  const rows = (must(await q) ?? []) as any[];
  return { success: true, submissions: rows, no_advisor: await noAdvisorOf(rows), ...capInfo(rows) };
}

// من ينتظر تسليمه القراءة وليس له مستشار: مراجعته عند فريق البرنامج (model-review.js). يُحسب لمن له «للقراءة» وحده،
// ومن تعذّر تحديد مستشاره لا يُعدّ بلا مستشار (لا تخمين في الصلاحية)
export async function noAdvisorOf(rows: any[]): Promise<string[]> {
  // بقراءات معدودة للجميع (advisorsOf)، لا قراءات لكل مشارك. من غاب عن الخريطة تعذّر تحديده فلا يُعدّ بلا مستشار
  const { advisorsOf } = await import('./advisor.ts');
  const waiting = new Map<string, any>();
  for (const r of rows) if (r.status === 'submitted' && r.participants && !waiting.has(r.participant_id)) waiting.set(r.participant_id, { ...r.participants, id: r.participant_id });
  if (!waiting.size) return [];
  const map = await advisorsOf([...waiting.values()]).catch(() => new Map<string, any>());
  return [...waiting.keys()].filter((pid) => map.has(pid) && map.get(pid) === null);
}

export async function submission(b: Body) {
  const s = must(await db.from('model_submissions')
    .select('*, participants(id, full_name, email, organization_name, job_title), learning_models(*)').eq('id', String(b.id)).maybeSingle());
  if (!s) throw new Fail('التسليم غير موجود', 404);
  // «من قرر»: آخر submission.review بصفة فاعله (الإدارة أو المستشار أو المشرف العام)
  const decided = ['reviewed', 'returned'].includes((s as any).status) ? (await decidersOf(['submission.review'], [(s as any).id]).catch(() => ({} as Record<string, string>)))[(s as any).id] : null;
  return { success: true, submission: { ...(s as any), decided_by: decided || null } };
}

// تقييم المستشار: يُعتمد التسليم أو يُعاد للتعديل، ومعه تقييم وملاحظات ونقاط تميّز اختيارية
export async function reviewSubmission(a: Admin, b: Body) {
  requireWrite(a);
  // إعادة بطاقة المبادرة من الإدارة بسبب مكتوب يصل المشارك (لوحة القرار 2026-11-30): بلا سبب لا يعرف ما يصلحه
  if (b.status === 'returned' && !String(b.feedback || '').trim()) {
    const { data: cur } = await db.from('model_submissions').select('learning_models(key)').eq('id', String(b.id)).maybeSingle();
    if (isGateModel((cur as any)?.learning_models?.key)) throw new Fail(CARD_RETURN_REASON_AR);
  }
  const r: any = await reviewSubmissionBy(a.email, 'admin', b);
  return withChapterSlice(r, b, String(b.id), a.email);
}

// المرحلة د من تصور صفحة المبادرة: بطلب الواجهة (slice) يُرفق بالرد الناجح لقراءة فصل أو ملاحظته شريحةُ الفصل وحده، فلا تُعاد
// الصفحة كلها. إضافة لا تغيّر رد من لا يطلبها، وتعذّرها لا يرد الإجراء المحفوظ: تعود الواجهة لإعادة الجلب الكاملة
export async function withChapterSlice(r: any, b: Body, subId: string, email: string) {
  if (!r?.success || b.slice !== true || !subId) return r;
  const slice = await import('./capstone.ts').then((X) => X.adminChapterSlice(subId, { email })).catch((e) => { console.error('chapter slice:', (e as Error)?.message || e); return null; });
  return slice ? { ...r, slice } : r;
}

// التقييم نفسه للإدارة وللمستشار الأساسي من بوابته؛ المقيّم يُسجَّل باسمه (reviewed_by)
// «بوابتان، والباقي ملاحظات» (قرار المالك 2026-11-23): في النموذج العادي reviewed «ملاحظة» (قُرئ، بتقدير ونقاط اختيارية)،
// وreturned «يحتاج تعديلًا» يفتحه للمشارك ولا يحبس رحلته (logic.js modelStatus). بطاقة المبادرة وحدها اعتماد أو إعادة كما كانت
// as: صفة من قرر (advisor | supervisor | admin) تُكتب في التدقيق، ومنها نص المشارك وعمود «من قرر» (decidersOf)
export async function reviewSubmissionBy(reviewer: string, actor: 'admin' | 'system', b: Body, as: string = actor === 'admin' ? 'admin' : 'advisor', opts: { reopen?: boolean } = {}) {
  // «الوثيقة الحية» (قرار المالك 2026-11-25): فصل وثيقة المبادرة غير البطاقة لا يُعاد وحده، ملاحظة الخبير عليه لا تقفله.
  // الإعادة تبقى للبطاقة (بوابة) وللوثيقة كاملة (capstone.ts)، وللنموذج خارج الوثيقة كما كان
  // mark_read (المرحلة 5 من صفحة المبادرة): «علّمه مقروءًا» على فصل الوثيقة يكتب وقت القراءة وحده، فلا يمسح ملاحظة قائمة ولا تقديرًا
  const wantsRead = b.mark_read === true && b.status !== 'returned';
  // note_only: ملاحظة الفصل من صفحة المبادرة تكتب الملاحظة وحدها، فلا تمسح تقدير الفصل ونقاطه المعطاة في «كتاب القائد ← التقييم»
  const noteOnly = !wantsRead && b.note_only === true && b.status !== 'returned';
  const { data: row } = await db.from('model_submissions').select('participant_id, status, updated_at, learning_models(key, capstone_sort)').eq('id', String(b.id)).maybeSingle();
  // النص الذي قُرئ نفسه: يتغيّر updated_at مع كل حفظ من صاحبه ولو لم يُسلّم من جديد. والشرط نفسه في الكتابة
  const seen = seenOf(b);
  if (seen && row && seen !== (row as any).updated_at) throw staleSeen();
  const cur = b.status === 'returned' || wantsRead || noteOnly ? row : null;
  // قرار البطاقة يُكتب بشرط حالتها، فقرار سبقه من مراجع آخر لا يُكتب فوقه: الخبير والمشرف العام لما ينتظر قرارًا وحده («مسلَّمة»)،
  // والإدارة على الحالة التي قرأتها (تعدّل ملاحظة بطاقة مقرَّرة كما كانت). إعادة الفتح بإذنها تتحقق أدناه
  const gateStatus = !opts.reopen && isGateModel((row as any)?.learning_models?.key) ? (actor === 'admin' ? (row as any).status : 'submitted') : null;
  // البطاقة المعتمدة لا تُعاد إعادة مباشرة (طلبات إعادة الفتح، المرحلة ب): تُفتح بطلب تعديل يقرّره من يحكم مبادرته (card-reopen.ts)،
  // وهو وحده يمر بإذن reopen. الإذن معامل في الخادم لا حقل في جسم الطلب، فلا يصل إليه نداء من العميل
  if (cur && !opts.reopen && (cur as any).status === 'reviewed' && isGateModel((cur as any).learning_models?.key)) {
    const { CARD_REOPEN_AR } = await import('./card-reopen.js');
    throw new Fail(CARD_REOPEN_AR.required, 409, 'card_reopen_required');
  }
  const chapterNote = !!cur && chapterNoteOnly((cur as any).learning_models);
  // البطاقة لا تُعاد وحدها والوثيقة مقفلة (تصلها مسلَّمة غير معتمدة في دفعة with_document، cardGate في capstone.js):
  // فصول الوثيقة مقفلة حينها فلا يستطيع المشارك تعديل بطاقته، والإعادة للوثيقة كاملة (capstone.ts adminReview). الاعتماد متاح كما هو.
  // القفل بقائمته الواحدة (CAPSTONE_LOCKED: عند المراجعة ومقبولة ومعتمدة)، وهي ما يرفض به modelSave تعديل المشارك
  if (cur && isGateModel((cur as any).learning_models?.key) && (cur as any).participant_id) {
    const { data: doc } = await db.from('capstones').select('status').eq('participant_id', (cur as any).participant_id).maybeSingle();
    if (CAPSTONE_LOCKED.includes((doc as any)?.status)) throw new Fail(cardReturnLockedAr((doc as any).status), 409, 'capstone_locked');
  }
  // إذن الفتح لبطاقة معتمدة فعلًا: قرار ثانٍ متزامن يجدها معادة فلا يعيدها مرة أخرى ولا يرسل بريدًا ثانيًا
  if (opts.reopen && (!cur || (cur as any).status !== 'reviewed')) {
    const { CARD_REOPEN_AR } = await import('./card-reopen.js');
    throw new Fail(CARD_REOPEN_AR.not_approved, 409, 'not_approved');
  }
  const status = b.status === 'returned' && !chapterNote ? 'returned' : 'reviewed';
  // القراءة وحدها مقصورة على فصل الوثيقة غير البطاقة (chapterNoteOnly)، وغيره يُرفض فلا تُعتمد بطاقة أو نموذج بنداء «قرأته»
  if ((wantsRead || noteOnly) && !chapterNote) throw new Fail(CHAPTER_READ_AR.onlyChapter, 400, 'mark_read_chapter_only');
  // D08: السلّم الرباعي الواحد (labels.js)
  const rating = b.rating ? Math.max(1, Math.min(RUBRIC_SCALE.levels.length, Math.round(Number(b.rating)))) : null;
  const bonus = Math.max(0, Math.min(100, Math.round(Number(b.bonus) || 0)));
  const feedback = String(b.feedback || '').slice(0, 4000) || null;
  // H9 (قرار المالك 2026-11-29): عند الإعادة يختار الخبير تعليق الاحتساب حتى يُعاد التسليم (الافتراضي) أو إبقاءه (keep_counted)
  const keep = status === 'returned' && !isGateModel((cur as any)?.learning_models?.key) ? b.keep_counted === true : null;
  const patch: Record<string, unknown> = wantsRead ? { status, reviewed_at: new Date().toISOString(), reviewed_by: reviewer }
    : noteOnly ? { status, feedback_ar: feedback, reviewed_at: new Date().toISOString(), reviewed_by: reviewer }
    : { status, rating, bonus, feedback_ar: feedback, reviewed_at: new Date().toISOString(), reviewed_by: reviewer };
  if (keep !== null) patch.return_counts = keep;
  const put = (x: Record<string, unknown>) => {
    const w = db.from('model_submissions').update(x).eq('id', String(b.id));
    const q = seen ? w.eq('updated_at', seen) : w;
    const cols = 'id, participant_id, model_id, learning_models(title_ar, key)';
    return gateStatus ? q.eq('status', gateStatus).select(cols).maybeSingle() : seen ? q.select(cols).maybeSingle() : q.select(cols).single();
  };
  let res: any = await put(patch);
  // قبل ترحيل 20261130100000 لا عمود: يُحفظ بلا الاختيار، والمعاد محتسب كما كان (returnSuspended)
  if (res.error && 'return_counts' in patch && /return_counts/.test(String(res.error.message || ''))) { const { return_counts: _drop, ...rest } = patch; res = await put(rest); }
  const s = must(res) as any;
  if (!s && seen) {
    const { data: now } = await db.from('model_submissions').select('updated_at').eq('id', String(b.id)).maybeSingle();
    if (!gateStatus || (now as any)?.updated_at !== seen) throw staleSeen();
  }
  if (gateStatus && !s) throw new Fail(XP_SUP_AR.decided, 409, 'decided');
  // القرار يُنهي إسناد الفريق (cardAction)، فيعود التسليم التالي إلى المستشار. قبل الترحيل لا عمود فيُتجاهل الخطأ
  await db.from('model_submissions').update({ review_owner: null }).eq('id', s.id).not('review_owner', 'is', null).then(() => null, () => null);
  // أي مراجعة للبطاقة، من المستشار أو من الإدارة، تُغلق «ينتظرك» في صندوق المستشار
  await resolveNotes(`model:${s.participant_id}:${s.model_id}`);
  // اعتماد البطاقة يُغلق «بطاقتك بانتظار إكمالها» في صندوق المشارك إن بقي
  if (isGateModel(s.learning_models?.key) && status === 'reviewed') await resolveNotes(cardPendingRef(s.participant_id));
  // القراءة والإعادة تغيّران فحوص الوثيقة: الجاهزية المحفوظة من نقطتها الواحدة، بعد الرد (المرحلة 1ب)
  import('./capstone.ts').then((X) => X.refreshReadinessForLater([s.participant_id])).catch(() => {});
  const gate = isGateModel(s.learning_models?.key);
  // اعتماد بطاقة المبادرة بداية التأهيل: يُجمَّد خط أساس الوثيقة مرة واحدة من نصها اليوم (الوثيقة الحية، المرحلة الأولى).
  // متسامح: تعذّره يُسجَّل ولا يرد الاعتماد، ويُعاد بناؤه عند أول تسليم
  if (gate && status === 'reviewed') await import('./capstone.ts').then((X) => X.freezeBaseline(s.participant_id, { origin: 'auto', by: reviewer })).catch((e) => console.error('capstone baseline:', e));
  if (status === 'reviewed' && bonus && !wantsRead && !noteOnly) {
    await db.from('points_ledger').upsert({ participant_id: s.participant_id, source: 'review', ref_id: s.id, points: bonus, note: `تميّز: ${s.learning_models?.title_ar || ''}` },
      { onConflict: 'participant_id,source,ref_id' });
  }
  // سلسلة ملاحظات الفصل (المرحلة 7): الملاحظة الجديدة أو المعدّلة رسالة في سلسلة الفصل (رد على المفتوحة، وإلا جذر جديد).
  // feedback_ar يبقى آخر رسالة من الفريق كما كان. متسامح قبل الترحيل. الحفظ بالنص نفسه لا يكرر الرسالة، وغير فصل الوثيقة لا سلسلة له (staffMessage)
  // وحذف الملاحظة (note_only بلا نص) يُغلق ملاحظات الفصل المفتوحة فلا تبقى ظاهرة للمشارك، و«علّمه مقروءًا» يُغلق «رد مشاركك» في الصندوق
  if (!gate && (wantsRead || noteOnly || feedback)) {
    const N = await import('./chapter-notes.ts');
    const by = doerKind(as) === 'admin' ? 'admin' : 'expert';
    if (wantsRead) await resolveNotes(N.chapterReplyRef(s.id));
    else if (feedback) await N.staffMessage(s.id, s.participant_id, reviewer, by, feedback);
    else if (noteOnly && chapterNote) await N.withdrawStaff(s.id, reviewer, by);
  }
  // has_note: هل كتب هذا القرار الملاحظة، فيُعرف كاتبها من السجل بعد «علّمه مقروءًا» (chapter-follow.js noteAuthorOf)
  await audit(actor, reviewer, 'submission.review', 'model_submissions', s.id, null, wantsRead ? { status, read_only: true, has_note: false, as: doerKind(as) }
    : noteOnly ? { status, note_only: true, has_note: !!feedback, as: doerKind(as) }
    : { status, rating, bonus, scale: RUBRIC_SCALE.version, as: doerKind(as), has_note: !!feedback });
  // اعتمدت الإدارة البطاقة نيابةً عن المستشار (تصور البطاقة والوثيقة، المرحلة 4): سطر في صندوقه بلا بريد، فلا يعرف ذلك من اختفائها وحده
  if (gate && status === 'reviewed' && doerKind(as) === 'admin') await cardOnBehalfNote(s.participant_id, s.id);
  if (keep !== null) await audit(actor, reviewer, 'submission.return-count', 'model_submissions', s.id, null, { keep_counted: keep });
  // الإعادة الثانية فما بعدها للنموذج نفسه: تُعدّ من سجل التدقيق (ملاحظة الإعادة تُكتب فوق سابقتها)، وتُكتب في الملف
  if (status === 'returned') {
    const { data: prior } = await db.from('audit_log').select('after').eq('entity_id', s.id).eq('action', 'submission.review').limit(50);
    const times = (prior || []).filter((x: any) => x.after?.status === 'returned').length;
    if (times >= MODEL_RETURN_COUNT) await OB.record(s.participant_id, { code: 'model_returned_again', ref: `${s.id}:${times}`, ...RULES.model_returned_again({ title: s.learning_models?.title_ar, times }) });
  }
  // النموذج العادي المقروء بلا ملاحظة: لا بريد (القراءة وحدها لا تحتاج إشعارًا). quiet: القراءة من شاشة المراجعة تُبقي ملاحظة
  // سابقة على النموذج كما هي، وقد وصلت المشارك حين كُتبت، فلا تُرسل مرة أخرى
  if (!gate && status === 'reviewed' && (!feedback || wantsRead || b.quiet === true)) return { success: true };
  const { data: who } = await db.from('participants').select('full_name, email').eq('id', s.participant_id).single();
  if (who?.email) {
    const title = s.learning_models?.title_ar || 'النموذج التعليمي';
    const light = gate ? undefined : { who: isAdvisorKind(doerKind(as)) ? 'مستشارك' : doerAr(as) };
    // البطاقة المعادة في دفعة تنطلق بعد التسليم (cardGateOf: كل قيمة غير approval): سطر واحد أن الرحلة مستمرة و«راجع بطاقتك»، لا بريد آخر
    const line = gate && status === 'returned' && cardGateOf((await cohortOf({ id: s.participant_id }).catch(() => ({ cohort: null })) as any).cohort) !== 'approval' ? CARD_RETURNED_MAIL_AR : null;
    // البطاقة باسمها المؤنث «بطاقة مبادرتك» (CARD_MAIL_AR)، و«نموذج» للمكتبة وحدها (المسرد، TERMS.model)
    mailLater(sendMail(who.email, status === 'returned' ? (gate ? CARD_MAIL_AR.returnedSubject : 'اقتراح تعديل على نموذجك') : (gate ? CARD_MAIL_AR.approvedSubject : 'ملاحظة على نموذجك'),
      reviewMail(who.full_name, title, status === 'returned', feedback, light, line, as, gate), [], { category: 'journey', topic: status === 'returned' || feedback ? 'model-returned' : 'model-approved',
        // البطاقة المعادة: البريد نفسه يكتب «بطاقتك بانتظار إكمالها» في صندوقه بموعد مرحلتها، يُغلقه تسليمها (participant-waiting.js)
        ...(gate && status === 'returned' ? { noteRef: cardPendingRef(s.participant_id), actionUntil: await cardDueFor(s.participant_id) } : {}) }), 'admin mail');
  }
  return { success: true };
}

// موعد مرحلة البطاقة لهذا المشارك بتمديده (effectiveDue)، من رحلته نفسها. تعذّر القراءة: مهلة الأسبوع الافتراضية
export async function cardDueFor(participantId: string) {
  try {
    const { data: p } = await db.from('participants').select('*').eq('id', participantId).maybeSingle();
    if (!p) return actionDeadline();
    const j: any = await journeyFor(p, { lite: true });
    return cardStageDue({ requirements: j?.def?.requirements || [], journey: j?.journey || [], charterKey: CHARTER_KEY, effectiveDue, fallback: actionDeadline() });
  } catch (e) { console.error('card due:', (e as Error)?.message || e); return actionDeadline(); }
}

// إشعار المستشار في صندوقه (notify بلا بريد، فئة expert_work) حين تعتمد الإدارة بطاقة مشاركه. المرجع تسليم البطاقة، فلا يتكرر
// لإعادة النداء نفسه. متسامح: تعذّر معرفة المستشار أو الكتابة لا يرد الاعتماد. لا مستشار (فريق البرنامج) ولا عرض: لا شيء
export async function cardOnBehalfNote(participantId: string, submissionId: string) {
  try {
    const { data: p } = await db.from('participants').select('id, full_name, organization_id, is_demo').eq('id', participantId).maybeSingle();
    if (!p || (p as any).is_demo) return false;
    const { advisorOf } = await import('./advisor.ts');
    const adv = await advisorOf(p as any);
    if (!adv?.id) return false;
    const [{ notify }, { esc }] = await Promise.all([import('./core.ts'), import('../_shared/mail.ts')]);
    const name = (p as any).full_name || null;
    await notify({ subject: CARD_ON_BEHALF_AR.subject(name), html: `<p>${esc(CARD_ON_BEHALF_AR.body(name))}</p>`, category: 'expert_work',
      ref: `card-on-behalf:${submissionId}`, recipient: { kind: 'expert', id: adv.id }, about: participantId, mail: false });
    return true;
  } catch (e) { console.error('card on-behalf note:', (e as Error)?.message || e); return false; }
}

// إجراء الفريق على بطاقة بانتظار المراجعة: «اعتمد نيابةً» متاح للإدارة في أي وقت (قرار المالك 2026-11-30، لا مهلة يومين)
// بسبب مكتوب يُسجَّل، و«أعد الإسناد» إلى الفريق بعد تأخرها عند المستشار يومي عمل (staleCards). كلاهما بقيد تدقيق
export const CARD_ACTIONS = ['approve', 'reassign'];
export const CARD_RETURN_REASON_AR = 'اكتب سبب إعادة البطاقة ليعرف المشارك ما يصلحه';
export const CARD_ACTION_REASON_MIN = 10;
/** هل يجوز للفريق التصرف في البطاقة الآن؟ سبب الرفض بالعربية أو null */
export function cardActionBlock(sub: any, action: string, reason: string, now = Date.now()) {
  if (!CARD_ACTIONS.includes(action)) return 'إجراء غير معروف';
  if (sub?.learning_models?.key !== 'initiative-charter') return 'الإجراء لبطاقة المبادرة وحدها';
  if (sub?.status !== 'submitted') return 'البطاقة ليست بانتظار المراجعة';
  if (action === 'reassign' && !cardTeamActionOpen(sub, now)) return 'لم تنقضِ مهلة المراجعة (يوما عمل) بعد';
  if (String(reason || '').trim().length < CARD_ACTION_REASON_MIN) return 'اكتب سبب الإجراء (عشرة أحرف على الأقل)';
  return null;
}
export async function cardAction(a: Admin, b: Body) {
  requireWrite(a);
  const sub = must(await db.from('model_submissions').select('id, participant_id, model_id, status, submitted_at, updated_at, learning_models(key)').eq('id', String(b.id)).maybeSingle()) as any;
  if (!sub) throw new Fail('التسليم غير موجود', 404);
  // الإجراء في card_action: حقل action في الطلب اسم العملية نفسها (admin.card-action) فيطغى على ما يرسله العميل.
  // action يبقى مقروءًا لمن يستدعي الدالة مباشرة
  const action = String(b.card_action || (CARD_ACTIONS.includes(String(b.action)) ? b.action : '') || ''), reason = String(b.reason || '').trim().slice(0, 500);
  const why = cardActionBlock(sub, action, reason);
  if (why) throw new Fail(why);
  if (seenOf(b) && seenOf(b) !== sub.updated_at) throw staleSeen();
  if (action === 'approve') {
    const out = await reviewSubmissionBy(a.email, 'admin', { id: sub.id, status: 'reviewed', feedback: b.feedback || null, seen: b.seen });
    await audit('admin', a.email, 'card.approve-on-behalf', 'model_submissions', sub.id, null, { reason });
    return out;
  }
  // أعد الإسناد: review_owner = team يُخرج البطاقة من قائمة المستشار وقراره (advisor.ts) ومن سطر التأخر في الملخص،
  // وتبقى في قائمة مراجعة الفريق حتى يقرر فيها أحد منه. يُفرَّغ بالقرار (reviewSubmissionBy)
  const { error } = await db.from('model_submissions').update({ review_owner: 'team' }).eq('id', sub.id).eq('status', 'submitted');
  if (error) throw ['42703', 'PGRST204'].includes((error as any).code) ? new Fail('إعادة الإسناد غير متاحة الآن، حاول بعد قليل', 503, 'busy') : new Fail('تعذّر حفظ الإسناد الآن، حاول بعد قليل', 503, 'busy');
  await resolveNotes(`model:${sub.participant_id}:${sub.model_id}`);
  await audit('admin', a.email, 'card.reassign', 'model_submissions', sub.id, null, { reason, to: 'team' });
  return { success: true, reassigned: true };
}

// «قرأتها كلها»: كل ما سلّمه مشارك واحد ولم يُقرأ يُعلَّم مقروءًا بلا ملاحظة ولا بريد. البطاقة لا تُعتمد جملةً (bulkReadIds).
// التفويض عند المستدعي (requireWrite للإدارة، ومستشار المشارك الفعلي في advisor.ts)، وسطر تدقيق واحد بالمعرّفات
// only: معرّفات ما عُرض على المراجع (بوابة الخبير، المرحلة 3)، فلا يُعلَّم إلا ما رآه؛ وبلاها كل المسلَّم للمشارك (الإدارة كما كانت).
// ما لا يخصه أو قُرئ أو كان بطاقة يُترك، ويُرجع عدد ما عُلِّم فعلًا
export async function reviewBulkBy(reviewer: string, actor: 'admin' | 'system', participantId: string, only?: string[]) {
  if (!participantId) throw new Fail('حدّد المشارك');
  const rows = must(await db.from('model_submissions').select('id, participant_id, model_id, status, learning_models(key)')
    .eq('participant_id', participantId).eq('status', 'submitted')) as any[];
  const want = only ? new Set(only) : null;
  const ids = (bulkReadIds(rows || [], participantId) as string[]).filter((id: string) => !want || want.has(id));
  if (!ids.length) return { success: true, marked: 0, ...(want ? { requested: want.size } : {}) };
  must(await db.from('model_submissions').update({ status: 'reviewed', reviewed_at: new Date().toISOString(), reviewed_by: reviewer })
    .in('id', ids).eq('status', 'submitted'));
  const byId = new Map((rows || []).map((r: any) => [r.id, r]));
  for (const id of ids) { const r: any = byId.get(id); if (r?.model_id) await resolveNotes(`model:${r.participant_id}:${r.model_id}`); }
  await audit(actor, reviewer, 'submission.review-bulk', 'model_submissions', participantId, null, { ids, status: 'reviewed', ...(want ? { scope: 'shown', requested: want.size } : {}) });
  return { success: true, marked: ids.length, ...(want ? { requested: want.size } : {}) };
}

export async function reviewBulk(a: Admin, b: Body) {
  requireWrite(a);
  return reviewBulkBy(a.email, 'admin', String(b.participant_id || ''));
}



// D07: معيار التسكين لا يُعدَّل ولا يُحذف أثناء دفعة جارية إلا للمدير العام بتعليل مكتوب (ويُثبَّت في لقطة الدفعة).
// مصدر واحد للقاعدة في الحفظ والحذف: يرمي إن مُنع، ويرجع سبب التغيير الجاري ليُسجَّل، أو null إن لا دفعة جارية
async function placementRunningLock(a: Admin, b: Body): Promise<string | null> {
  const running = await runningCohort(null);
  if (!running) return null;
  if (a.role !== 'super_admin' || String(b.reason || '').trim().length < 10) {
    throw new Fail(`دفعة «${running}» جارية. معيار التسكين مقفل أثناءها إلا للمدير العام بتعليل مكتوب`, 409, 'cohort_running');
  }
  return `${running}: ${String(b.reason).trim().slice(0, 500)}`;
}

export async function save(a: Admin, b: Body) {
  requireWrite(a);
  let orgDefault: { e: any | null } | null = null;
  const e = ENTITIES[b.entity];
  if (!e) throw new Fail('نوع غير معروف');
  const row: Body = {};
  for (const f of e.fields) if (b.row && f in b.row) row[f] = b.row[f];
  const isNew = e.key.some((k) => !b.row?.[k]) && e.key[0] === 'id';
  // المرحلة والمتطلب داخل برنامج؛ الافتراضي إن لم يُحدَّد
  if (PROGRAM_SCOPED.has(b.entity) && (isNew || b.entity === 'journey_stages') && !b.row?.program_id) {
    b.row = { ...b.row, program_id: await defaultProgramId() };
    if (isNew) row.program_id = b.row.program_id;
  }

  // الصف المخزن: لقفل المحتوى المُقاس (D01)، وللقيمة السابقة في السجل
  let current: Body | null = null;
  if (!isNew) {
    let cq = db.from(e.table).select('*');
    for (const k of e.key) cq = cq.eq(k, b.row[k]);
    current = (await cq.maybeSingle()).data || null;
  }
  const runningReason = b.entity === 'placement_model' && !isNew ? await placementRunningLock(a, b) : null;
  const lock = lockedChanges(b.entity, row, current);
  if (lock.length) throw new Fail(lock[0].msg, 409, 'content_locked', { fields: lock.map((x) => x.field) });



  // رقم جلسات أو مدة مكتوب نصًا في وصف الرحلة يتباعد عن إعداد النشاط؛ يُكتب برمز يُملأ من مصدره
  if (b.entity === 'journey_stages' || b.entity === 'stage_requirements') {
    const TEXT = ['title_ar', 'duration_label', 'description_ar', 'activities_ar', 'outcome_ar', 'mode_note_ar', 'builds_on_ar', 'help_ar'].filter((f) => f in row);
    for (const f of TEXT) {
      const why = hardcodedFacts(row[f]);
      if (why) throw new Fail(why, 400, 'hardcoded');
    }
    if (TEXT.some((f) => String(row[f] || '').includes('{'))) {
      const pid = b.row?.program_id || row.program_id
        || (!isNew && b.entity === 'stage_requirements' ? (await db.from('stage_requirements').select('program_id').eq('id', b.row.id).maybeSingle()).data?.program_id : null)
        || await defaultProgramId();
      const codes = [...((await db.from('stage_requirements').select('code').eq('program_id', pid)).data || []), ...(row.code ? [{ code: row.code }] : [])];
      const unknown = TEXT.flatMap((f) => unknownTokens(row[f], codes));
      if (unknown.length) throw new Fail(`الرمز يشير إلى نشاط غير موجود: ${[...new Set(unknown)].join('، ')}`, 400, 'token');
    }
  }

  // قواعد المرحلة: قيم معروفة فقط، ولا حلقة ولا مرجع لمرحلة مخفية في الرحلة بعد الحفظ
  if (b.entity === 'journey_stages' && 'rules' in row) {
    const pid = String(b.row.program_id);
    const { data: siblings } = await db.from('journey_stages').select('key, title_ar, sort, active, phase, rules, duration_days').eq('program_id', pid);
    const list = siblings || [];
    // المراحل نفسها لا مفاتيحها: مرجع «تبدأ مع» يُفحص بترتيبه وظهوره كما ستكون بعد الحفظ
    const shaped = list.map((s: any) => (s.key === b.row.key ? { ...s, ...('sort' in row ? { sort: row.sort } : {}), ...('active' in row ? { active: row.active } : {}) } : s));
    // إعداد السبرنت من لوحته وحدها: نموذج مرحلة (أو عميل أقدم) لا يرسله لا يمحوه
    const own = list.find((s: any) => s.key === b.row.key)?.rules?.sprint;
    if (own && row.rules && typeof row.rules === 'object' && !('sprint' in row.rules)) row.rules = { ...row.rules, sprint: own };
    try { row.rules = cleanStageRules(row.rules, shaped, String(b.row.key)); }
    catch (err) { throw new Fail((err as Error).message, 400, 'rules'); }
    // المسار المستمر (T1، ب5.1 الحراس): مرحلة فيها القياس البعدي (E-POST) لا تصير مسارًا، فعليه يُبنى التقييم والتقرير
    if (row.rules?.lane === 'track') {
      // والمخفي منه يمنعها أيضًا: إظهاره لاحقًا يعيد الحال الممنوعة
      const { data: post } = await db.from('stage_requirements').select('code').eq('program_id', pid).eq('stage_key', String(b.row.key)).eq('code', 'E-POST');
      if ((post || []).length) throw new Fail('مرحلة فيها القياس البعدي لا تصير مسارًا مستمرًا: عليها يُبنى التقييم والتقرير', 400, 'rules');
    }
    // والخدمة (T2): لمن يريد، فمرحلة فيها القياس البعدي لا تصيرها
    if (row.rules?.lane === 'service') {
      const { data: post } = await db.from('stage_requirements').select('code').eq('program_id', pid).eq('stage_key', String(b.row.key)).eq('code', 'E-POST');
      if ((post || []).length) throw new Fail('مرحلة فيها القياس البعدي لا تصير خدمة: الخدمة لمن يريد، وعليه يُبنى التقييم والتقرير', 400, 'rules');
    }
    const after = list.map((s: any) => (s.key === b.row.key ? { ...s, ...row } : s));
    const bad = stageRulesIssues(after).find((x: any) => x.level === 'error' && (x.stage === b.row.key || /حلقة/.test(x.msg)));
    if (bad) throw new Fail(bad.msg, 400, 'rules');
  }
  // إخفاء مرحلة أو نقلها لمحور آخر أو تغيير قاعدتها قد يكسر «تبدأ مع» لمرحلة غيرها، فيُرفض كما يُرفض في النشر
  // تغيير محور مرحلة (4.4): تنتقل إلى آخر محورها الجديد بمنطق الإدراج نفسه، فيُزاح ما بعد موضعها بواحد داخل الحارس
  let phaseShift: any[] = [];
  if (b.entity === 'journey_stages' && !isNew && 'phase' in row && current && row.phase !== current.phase && PHASE_ORDER.includes(row.phase)) {
    const pid = String(b.row.program_id);
    const { data: rows } = await db.from('journey_stages').select('key, sort, phase').eq('program_id', pid);
    const others = (rows || []).filter((s: any) => s.key !== b.row.key);
    const { sort, shifted } = stageInsertAt(others, row.phase);
    row.sort = sort;
    phaseShift = shifted;
  }
  if (b.entity === 'journey_stages' && !isNew && ['rules', 'active', 'sort', 'phase'].some((k) => k in row)) {
    const moved = new Set(phaseShift.map((s: any) => s.key));
    await withGuard(String(b.row.program_id), (list) => list.map((s: any) => (s.key === b.row.key ? { ...s, ...row } : moved.has(s.key) ? { ...s, sort: Number(s.sort ?? 0) + 1 } : s)));
    const stamp = { updated_at: new Date().toISOString(), updated_by: a.email };
    for (const s of [...phaseShift].sort((x: any, y: any) => Number(y.sort) - Number(x.sort))) {
      must(await db.from('journey_stages').update({ sort: Number(s.sort) + 1, ...stamp }).eq('program_id', String(b.row.program_id)).eq('key', s.key), 'تعذّر ترتيب المراحل');
    }
  }

  // كتلة لم تُغلق أو وسم غير معروف يغيّر ما يصل كل مسار، فلا يُحفظ
  if (b.entity === 'handbook_modules' && 'body_md' in row) {
    const level = row.min_level || (isNew ? 'beginner' : (await db.from('handbook_modules').select('min_level').eq('id', b.row.id).single()).data?.min_level);
    const bad = lintHandbookMd(row.body_md, level).filter((x: any) => x.level === 'error');
    if (bad.length) throw new Fail(`السطر ${bad[0].line}: ${bad[0].msg}`, 400, 'blocks');
  }

  if (b.entity === 'organizations') {
    // D20: رمز الدعوة عشرة أحرف عشوائية على الأقل، وتفريغ الحقل وحفظه يدوّر الرمز. الرمز القائم يمر بلا فحص حتى يُدوَّر
    if (isNew || ('invite_code' in row && String(row.invite_code || '').trim().toLowerCase() !== String(current?.invite_code || ''))) {
      const code = String(row.invite_code || '').trim().toLowerCase() || inviteCode();
      if (!INVITE_CODE_RE.test(code)) throw new Fail(`رمز الدعوة: ${INVITE_CODE_RULE_AR}. اتركه فارغًا ليُولَّد رمز عشوائي`);
      row.invite_code = code;
    }
    // المستشار الافتراضي للجهة (الخيار أ، 2026-12-12): ليس من حقول الحفظ العامة، يُتحقق منه قبل الكتابة ويُطبَّق بعدها
    // بالدالة نفسها التي يطبّقه بها «الفريق والمجموعات» (applyOrgDefault): دفعاتها المفتوحة بلا مستشار وحدها
    if (b.row && 'default_advisor_expert_id' in b.row) {
      const want = b.row.default_advisor_expert_id || null;
      if ((want || null) !== (current?.default_advisor_expert_id || null)) {
        const { pickableAdvisor } = await import('./team.ts');
        orgDefault = { e: want ? await pickableAdvisor(want) : null };
      }
    }
    if (isNew && !String(row.name || '').trim()) throw new Fail('اسم الجهة مطلوب');
    // الشعار صورة مضمّنة وحدها، وSVG يُعقَّم (المرحلة 21): لا رابط خارجي يجلبه قارئ الوثيقة أو مولّد PDF
    if ('logo' in row && row.logo && String(row.logo) !== String(current?.logo || '')) {
      const logo = String(row.logo).trim();
      if (!/^data:image\/(png|jpe?g|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(logo)) throw new Fail('الشعار صورة PNG أو JPG أو WEBP أو SVG مرفوعة، لا رابط خارجي');
      try { row.logo = cleanLogoData(logo); } catch (e) { throw new Fail((e as Error).message); }
    }
    if ('companion_allowed' in row) row.companion_allowed = row.companion_allowed !== false;
    if ('coord_nudges' in row) row.coord_nudges = row.coord_nudges !== false;
    // تخصيص شهادة الجهة: ما لا يُذكر يُورث من الإعداد العام
    if ('cert' in row) row.cert = cleanProfile(row.cert && typeof row.cert === 'object' ? row.cert : {}, true);
    if ('domains' in row) {
      // يقبل الروابط الكاملة أو النطاقات، مفصولة بفواصل أو أسطر؛ ويرفض اللواحق العامة ونطاقات البريد العام (domains.js)
      const raw = Array.isArray(row.domains) ? row.domains : String(row.domains || '').split(/[\s,،]+/);
      const list = [...new Set(raw.map((d: unknown) => String(d || '').trim()).filter(Boolean).map((d: string) => {
        const why = orgDomainIssue(d);
        if (why) throw new Fail(`${why}: ${d}`);
        return hostOf(d) as string;
      }))].slice(0, 20) as string[];
      if (list.length) {
        const { data: taken } = await db.from('organizations').select('id, name, domains').overlaps('domains', list);
        const clash = (taken || []).find((o: any) => o.id !== b.row.id);
        if (clash) throw new Fail(`النطاق ${list.find((d) => clash.domains.includes(d))} مرتبط بجهة ${clash.name}`);
      }
      row.domains = list;
    }
  }

  // والاتجاه الآخر (T1، ب5.1 الحراس): متطلب القياس البعدي لا يُضاف إلى مسار مستمر ولا يُنقل إليه ولا يُظهر فيه
  if (b.entity === 'stage_requirements' && ['code', 'stage_key', 'active'].some((k) => k in row)) {
    const merged = { ...(current || {}), ...row };
    if (merged.code === 'E-POST' && merged.active !== false && merged.stage_key) {
      const pid = merged.program_id || b.row?.program_id || await defaultProgramId();
      const { data: st } = await db.from('journey_stages').select('key, rules').eq('program_id', String(pid)).eq('key', String(merged.stage_key)).maybeSingle();
      if (st && isTrack(st)) throw new Fail(POST_IN_TRACK_AR, 400, 'rules');
      if (st && isService(st)) throw new Fail(POST_IN_SERVICE_AR, 400, 'rules');
    }
  }

  // إعداد النشاط الموثق: حقول مضبوطة بحسب النوع، مع حفظ توفر الاتصال الفوري
  if (b.entity === 'stage_requirements' && ('config' in row || 'kind' in row)) {
    const prev = isNew ? null : (await db.from('stage_requirements').select('kind, config').eq('id', b.row.id).maybeSingle()).data;
    const kind = row.kind || prev?.kind;
    try { row.config = cleanConfig(kind, 'config' in row ? row.config : prev?.config, prev?.config || {}); }
    catch (e) { throw new Fail((e as Error).message); }
    if (VERIFIED_KINDS.includes(kind)) row.needs_review = false;
  }

  if (b.entity === 'content_items') {
    try { Object.assign(row, cleanContentItem(row, isNew)); } catch (e) { throw new Fail((e as Error).message); }
    row.updated_at = new Date().toISOString();
  }

  if (b.entity === 'learning_models') {
    if (isNew && !row.key) row.key = `m-${Date.now().toString(36)}`;
    if ('fields' in row) row.fields = cleanModelFields(row.fields);
    // حماية المفاتيح (م4): مفتاح زال من نموذج قائم لا يُقبل إن قرأته الفحوص أو استورد منه نموذج، ولا يُحذف ما له إجابات إلا بتأكيد
    if ('fields' in row && !isNew && current) {
      // «له إجابات»: يُفحص كل مفتاح زائل وحده في القاعدة (answers ? key) بلا حد للعدد ولا تحميل الإجابات في الذاكرة
      const afterKeys = new Set(((row.fields || []) as any[]).map((f: any) => f?.key));
      const gone = [...new Set(((current.fields || []) as any[]).map((f: any) => f?.key).filter((k: any) => k && !afterKeys.has(k)))] as string[];
      const safeKey = (k: string) => /^[A-Za-z0-9_-]+$/.test(k);
      const [hits, models] = await Promise.all([
        Promise.all(gone.map((k) => !safeKey(k) ? Promise.resolve({ data: [{}], error: null }) : db.from('model_submissions').select('answers').eq('model_id', current.id).not(`answers->>${k}`, 'is', null).neq(`answers->>${k}`, '').neq(`answers->>${k}`, '[]').limit(1))),
        db.from('learning_models').select('key, title_ar, fields'),
      ]);
      const answered = new Set<string>();
      gone.forEach((k, i) => { if (((must(hits[i]) || []) as any[]).length) answered.add(k); });
      const bad = fieldKeyChange({ before: current.fields || [], after: row.fields, modelKey: current.key, models: (must(models) || []) as any[], answered, drop: Array.isArray(b.drop_keys) ? b.drop_keys.map(String) : [] });
      if (bad) throw new Fail(bad.message, 409, bad.code);
    }
    if ('capstone_sort' in row) {
      const n = row.capstone_sort === '' || row.capstone_sort == null ? null : Math.round(Number(row.capstone_sort));
      row.capstone_sort = n != null && Number.isFinite(n) && n >= 1 && n <= 999 ? n : null;
    }
    if ('scopes' in row) {
      const sc = [...new Set((Array.isArray(row.scopes) ? row.scopes : []).filter((x: string) => SCOPES.includes(x)))];
      row.scopes = sc.length === SCOPES.length ? [] : sc;
    }
    if (isNew && !String(row.title_ar || '').trim()) throw new Fail('اسم النموذج مطلوب');
    row.updated_at = new Date().toISOString();
  }

  // ختم المصدر (D01، 20261107100000_leaders_content_provenance): بريد المشرف ووقت الحفظ، إلزامي فلا يُحفظ بلا ختم
  const stamp: Body = STAMPED.has(b.entity) ? { updated_at: new Date().toISOString(), updated_by: a.email } : {};
  const write = (extra: Body) => {
    if (isNew) return db.from(e.table).insert({ ...row, ...extra }).select('*').single();
    let q = db.from(e.table).update({ ...row, ...extra });
    for (const k of e.key) q = q.eq(k, b.row[k]);
    return q.select('*').single();
  };
  // companion_allowed (ترحيل 20261115230000) لا يرسله نموذج الجهة قبل وجود العمود في صفها المقروء (OrgForm companionKnown)
  const saved = must(await write(stamp), isNew ? 'تعذّر الحفظ، تأكد من عدم تكرار الرمز' : 'تعذّر الحفظ') as Body;
  const before = current ? Object.fromEntries(Object.keys(row).filter((k) => JSON.stringify(row[k] ?? null) !== JSON.stringify(current![k] ?? null)).map((k) => [k, current![k] ?? null])) : null;
  await audit('admin', a.email, `${b.entity}.save`, b.entity, e.key.map((k) => saved[k]).join(':'), before, row);
  if (runningReason) await audit('admin', a.email, 'placement_model.running-change', 'placement_model', '1', before, { reason: runningReason });
  if (orgDefault) {
    const { applyOrgDefault } = await import('./team.ts');
    const r = await applyOrgDefault(a, { ...(current || {}), ...saved, default_advisor_expert_id: current?.default_advisor_expert_id || null }, orgDefault.e);
    return { success: true, row: { ...saved, default_advisor_expert_id: orgDefault.e?.id || null }, default_advisor: { changed: r.changed, kept: r.kept } };
  }
  return { success: true, row: saved };
}

// رمز دعوة عشوائي من 12 حرفًا بلا الأحرف الملتبسة (0 وo و1 وl)
const INVITE_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';
export const inviteCode = (n = 12) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => INVITE_ALPHABET[x % INVITE_ALPHABET.length]).join('');

// جداول المحتوى التي تحمل updated_at وupdated_by
const STAMPED = new Set(['handbook_modules', 'questions', 'instruments', 'learning_models', 'content_items', 'tracks', 'grid_cells', 'journey_stages', 'stage_requirements']);

const DELETE_SNAPSHOT_SKIP = new Set(['contact_name', 'contact_email', 'contact_phone']);

export async function remove(a: Admin, b: Body) {
  requireWrite(a);
  const e = ENTITIES[b.entity];
  if (!e || e.key[0] !== 'id') throw new Fail('لا يمكن حذف هذا النوع، عطّله بدل حذفه');
  if (removeLocked(b.entity)) throw new Fail(`لا يُحذف هذا من اللوحة: ${REPO_EDIT_AR}`, 409, 'content_locked');
  if (b.entity === 'learning_models') {
    const { count } = await db.from('model_submissions').select('id', { count: 'exact', head: true }).eq('model_id', b.id);
    if (count) throw new Fail('لهذا النموذج أعمال مشاركين؛ أوقفه بدل حذفه حتى لا تضيع أعمالهم', 409);
  }
  if (b.entity === 'handbook_modules') {
    // حذف الباب يمحو تقدم قرائه ونتائج اختبارهم (cascade)، فلا يُحذف باب له قراء
    const { count } = await db.from('handbook_progress').select('module_id', { count: 'exact', head: true }).eq('module_id', b.id);
    if (count) throw new Fail(`أتمّ هذا الباب ${peopleAr(count)}، وحذفه يمحو تقدمهم ونقاطهم. حرّر محتواه بدل حذفه`, 409, 'in_use');
  }
  if (b.entity === 'stage_requirements') {
    // الإخفاء هو الافتراضي (المرحلة 22): النشاط مرجع لتقدم المشاركين وللنسخ المحفوظة، فلا يُحذف نهائيًا إلا ما لم يدخل شيئًا منهما
    const { count } = await db.from('participant_requirements').select('requirement_id', { count: 'exact', head: true }).eq('requirement_id', b.id);
    if (count) throw new Fail(`لهذا النشاط تقدم ${peopleGenAr(count)}؛ أخفه بدل حذفه حتى يبقى تقدمهم`, 409, 'in_use');
    const { data: req } = await db.from('stage_requirements').select('program_id').eq('id', b.id).limit(1);
    const { data: vs } = req?.[0] ? await db.from('program_versions').select('data').eq('program_id', req[0].program_id) : { data: [] };
    if ((vs || []).some((v: any) => (v.data?.requirements || []).some((r: any) => String(r.id) === String(b.id)))) throw new Fail('هذا النشاط في نسخة محفوظة من البرنامج؛ أخفه بدل حذفه', 409, 'in_version');
  }
  if (b.entity === 'content_items') {
    const { count } = await db.from('content_progress').select('item_id', { count: 'exact', head: true }).eq('item_id', b.id);
    if (count) throw new Fail('لهذه المادة تقدم مشاركين؛ أوقفها بدل حذفها حتى لا يضيع', 409);
  }
  if (b.entity === 'organizations') {
    requireSuper(a);   // حذف جهة نهائي: للمدير العام وحده
    const [{ count: ps }, { count: rs }] = await Promise.all([
      // counting-exempt: حارس حذف الجهة لا عدّ: أي صف مرتبط بها يمنع الحذف
      db.from('participants').select('id', { count: 'exact', head: true }).eq('organization_id', b.id),
      db.from('reports').select('id', { count: 'exact', head: true }).eq('organization_id', b.id),
    ]);
    if (ps || rs) throw new Fail(`للجهة ${peopleAr(ps || 0)} و${countAr(rs || 0, 'تقرير واحد', 'تقريران', 'تقارير', 'تقريرًا')}؛ انقلهم أولًا أو أوقف الجهة بدل حذفها`, 409, 'org_in_use');
  }
  // قفل الحفظ نفسه (D07): حذف معيار التسكين تغيير له، فلا يمر أثناء دفعة جارية إلا بما يمر به الحفظ
  const runningReason = b.entity === 'placement_model' ? await placementRunningLock(a, b) : null;
  // الصف قبل الحذف في السجل بحقوله القابلة للتحرير وحدها كما يسجلها الحفظ، فلا يضيع ما حُذف ويمكن استعادته.
  // بيانات التواصل الشخصية (DELETE_SNAPSHOT_SKIP) لا تُنسخ: لا تبقى في السجل بعد حذف صاحبها (الحد الأدنى في البيانات)
  const prev = (await db.from(e.table).select('*').eq('id', b.id).maybeSingle()).data as Body | null;
  const before = prev ? Object.fromEntries(['id', ...e.fields].filter((k) => k in prev && !DELETE_SNAPSHOT_SKIP.has(k)).map((k) => [k, prev[k] ?? null])) : null;
  const { error } = await db.from(e.table).delete().eq('id', b.id);
  if (error) throw new Fail('لا يمكن حذفه لارتباطه ببيانات مشاركين، عطّله بدل ذلك', 409);
  await audit('admin', a.email, `${b.entity}.delete`, b.entity, String(b.id), before);
  if (runningReason) await audit('admin', a.email, 'placement_model.running-change', 'placement_model', String(b.id), before, { reason: runningReason, deleted: true });
  return { success: true };
}

// «تبدأ مع» لا تُكسر بحفظ أو ترتيب: الدفعات التي تتبع آخر تعديل تقرأ الصفوف الحية فورًا ولا تمر بالنشر،
// فخطأ «تبدأ مع» جديد في الرحلة بعد التغيير (مرجع صار بعدها، أو مخفيًا، أو مفصولًا عنها، أو في محور آخر) يُرفض.
// الأخطاء القائمة قبل التغيير لا تمنع تعديلًا لا يمسها، وتبقى ظاهرة في لوحة اتساق الرحلة
async function withGuard(pid: string, change: (list: any[]) => any[]) {
  const { data } = await db.from('journey_stages').select('key, title_ar, sort, active, phase, rules, duration_days').eq('program_id', pid);
  const list = data || [];
  // «تبدأ مع» وطبيعة المسار المستمر وما يشترطه (BLOCKING_RULES، T1): كل خطأ منها جديد بالتغيير يُرفض
  const known = new Set(stageRulesIssues(list).filter((x: any) => BLOCKING_RULES.includes(x.rule)).map((x: any) => `${x.rule}:${x.stage}`));
  const bad = stageRulesIssues(change(list)).find((x: any) => x.level === 'error' && BLOCKING_RULES.includes(x.rule) && !known.has(`${x.rule}:${x.stage}`));
  if (bad) throw new Fail(bad.msg, 409, 'rules');
}

// كتابة مراحل كاملة في عبارة واحدة (upsert)، بعد حارس التحديث المفقود نفسه الذي للأنشطة: أي حفظ آخر لصف منها منذ قراءته يُرفض
// 409 فلا يُكتب فوقه بقيم قديمة. read ما قُرئ من القائم، وrows ما يُكتب (ومعه الجديد إن وُجد)
async function writeStages(a: Admin, read: any[], rows: any[], failed: string): Promise<any[]> {
  if (read.length) {
    const now = must(await db.from('journey_stages').select('key, updated_at, sort').eq('program_id', read[0].program_id).in('key', read.map((s) => s.key)), 'تعذّرت قراءة المراحل') as any[];
    const m = new Map(now.map((s) => [s.key, s]));
    if (read.some((s) => { const n = m.get(s.key); return !n || String(n.updated_at ?? '') !== String(s.updated_at ?? '') || Number(n.sort) !== Number(s.sort); }))
      throw new Fail('عدّل مدير آخر هذه المراحل للتو، فلم يتغير شيء. حدّث الصفحة وأعد المحاولة', 409, 'conflict');
  }
  const stamp = { updated_at: new Date().toISOString(), updated_by: a.email };
  return must(await db.from('journey_stages').upsert(rows.map((s) => ({ ...s, ...stamp })), { onConflict: 'program_id,key' }).select('*'), failed) as any[];
}

export async function reorder(a: Admin, b: Body) {
  requireWrite(a);
  const e = ENTITIES[b.entity];
  if (!e?.sortable || !Array.isArray(b.ids) || !b.ids.length || b.ids.length > 500) throw new Fail('ترتيب غير صالح');
  const ids = b.ids.map((x: unknown) => String(x));
  if (new Set(ids).size !== ids.length) throw new Fail('ترتيب غير صالح: معرّف مكرر');
  const stamp = STAMPED.has(b.entity) ? { updated_at: new Date().toISOString(), updated_by: a.email } : {};
  // المراحل تتكرر مفاتيحها بين البرامج، فيُرتَّب داخل برنامج واحد، وكل مفتاح في الطلب يجب أن يكون من مراحله
  if (b.entity === 'journey_stages') {
    const programId = /^[0-9a-f-]{36}$/.test(String(b.program_id || '')) ? String(b.program_id) : await defaultProgramId();
    const rows = must(await db.from('journey_stages').select('*').eq('program_id', programId), 'تعذّرت قراءة المراحل') as any[];
    const known = new Map(rows.map((s) => [s.key, s]));
    if (ids.some((k: string) => !known.has(k))) throw new Fail('في الترتيب مرحلة ليست من هذا البرنامج', 400, 'scope');
    const order = new Map(ids.map((id: string, i: number) => [id, i + 1]));
    await withGuard(programId, (list) => list.map((s: any) => (order.has(s.key) ? { ...s, sort: order.get(s.key) } : s)));
    // في عبارة واحدة كترتيب الأنشطة أدناه: كان كل صف يُكتب وحده، فانقطاع في المنتصف يترك الرحلة بترتيب لم يختره أحد
    await writeStages(a, ids.map((k: string) => known.get(k)), ids.map((k: string, i: number) => ({ ...known.get(k), sort: i + 1 })), 'تعذّر الترتيب، ولم يتغير شيء');
    await audit('admin', a.email, `${b.entity}.reorder`, b.entity, programId, null, ids);
    return { success: true };
  }
  // أنشطة الرحلة (المرحلة 22، 4.4 البند 3): كل المعرفات من البرنامج نفسه والمرحلة نفسها، وإلا رُفض الطلب كله،
  // وتُكتب في عبارة واحدة (upsert للصفوف كاملة) فإما يُحفظ الترتيب كله أو لا شيء
  if (b.entity === 'stage_requirements') {
    const rows = must(await db.from('stage_requirements').select('*').in('id', ids), 'تعذّر قراءة الأنشطة') as any[];
    if (rows.length !== ids.length) throw new Fail('في الترتيب نشاط غير موجود', 400, 'scope');
    const pid = rows[0].program_id, stage = rows[0].stage_key;
    // الطلب مربوط بالبرنامج المعروض (أو الافتراضي) كما في requirementMove، لا بأول صف
    const want = UUID_RE.test(String(b.program_id || '')) ? String(b.program_id) : await defaultProgramId();
    if (String(want) !== String(pid)) throw new Fail('في الترتيب نشاط ليس من هذا البرنامج', 400, 'scope');
    if (rows.some((r) => r.program_id !== pid || r.stage_key !== stage)) throw new Fail('الترتيب داخل مرحلة واحدة من برنامج واحد', 400, 'scope');
    await withGuard(String(pid), (list) => list);
    const byId = new Map(rows.map((r) => [String(r.id), r]));
    // الصفوف كاملة تُكتب (upsert)، فتُفحص قبل الكتابة: أي حفظ آخر لها منذ قراءتها يُرفض 409 حتى لا يُكتب فوقه بقيم قديمة
    await assertUnchanged(rows);
    must(await db.from('stage_requirements').upsert(ids.map((id: string, i: number) => ({ ...byId.get(id), sort: i + 1, ...stamp })), { onConflict: 'id' }), 'تعذّر الترتيب، ولم يتغير شيء');
    await audit('admin', a.email, `${b.entity}.reorder`, b.entity, `${pid}:${stage}`, null, ids);
    return { success: true };
  }
  await Promise.all(ids.map((id: string, i: number) => db.from(e.table).update({ sort: i + 1, ...stamp }).eq(e.key[0], id)));
  await audit('admin', a.email, `${b.entity}.reorder`, b.entity, null, null, ids);
  return { success: true };
}

// نقل نشاط إلى مرحلة أخرى أو موضع آخر (المرحلة 22، 4.4 البند 1): إجراء واحد يغير stage_key وsort معًا، داخل حارس القواعد،
// وبعبارة كتابة واحدة (upsert للصفوف المتأثرة كاملة) فيُحفظ النقل كله أو لا شيء، مع صف تدقيق واحد.
// التزامن: الواجهة ترسل ما رأته (مرحلة النشاط وموضعه، ومعرفات المرحلة الهدف)، وأي اختلاف عما في القاعدة يُرفض 409 برسالة
// التقدم والنسخ: إن أكمله مشاركون أو دخل نسخة مجمدة يُطلب تأكيد صريح (confirm) قبل النقل
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// حارس التحديث المفقود: الصفوف المقروءة تُعاد قراءتها قبل upsert، وإن حُفظ أي منها (updated_at) أو حُذف منذ القراءة يُرفض 409
async function assertUnchanged(rows: any[]) {
  if (!rows.length) return;
  const now = must(await db.from('stage_requirements').select('id, updated_at, stage_key, sort').in('id', rows.map((r) => r.id)), 'تعذّر قراءة الأنشطة') as any[];
  const m = new Map(now.map((r) => [String(r.id), r]));
  if (rows.some((r) => { const n = m.get(String(r.id)); return !n || String(n.updated_at ?? '') !== String(r.updated_at ?? '') || n.stage_key !== r.stage_key || Number(n.sort) !== Number(r.sort); }))
    throw new Fail('عدّل مدير آخر هذه الأنشطة للتو، فلم يتغير شيء. حدّث الصفحة وأعد المحاولة', 409, 'conflict');
}
export async function requirementMove(a: Admin, b: Body) {
  requireWrite(a);
  const id = String(b.id || '');
  if (!UUID_RE.test(id)) throw new Fail('نشاط غير صالح', 400);
  const to = String(b.stage_key || '');
  if (!to || to.length > 80) throw new Fail('المرحلة المستهدفة مطلوبة', 400);
  const pid = UUID_RE.test(String(b.program_id || '')) ? String(b.program_id) : await defaultProgramId();
  const { data: found } = await db.from('stage_requirements').select('*').eq('id', id).limit(1);
  const me = found?.[0];
  if (!me) throw new Fail('النشاط غير موجود', 404, 'not_found');
  if (String(me.program_id) !== pid) throw new Fail('النشاط ليس من هذا البرنامج', 400, 'scope');
  const { data: target } = await db.from('journey_stages').select('key, title_ar').eq('program_id', pid).eq('key', to).limit(1);
  if (!target?.[0]) throw new Fail('المرحلة المستهدفة ليست من هذا البرنامج', 400, 'scope');
  const from = String(me.stage_key);
  const { data: siblings } = await db.from('stage_requirements').select('*').eq('program_id', pid).in('stage_key', [...new Set([from, to])]);
  const rows = (siblings || []) as any[];
  const bySort = (x: any, y: any) => Number(x.sort ?? 0) - Number(y.sort ?? 0) || String(x.id).localeCompare(String(y.id));
  const conflict = () => new Fail('عدّل مدير آخر هذه المرحلة للتو، فلم يُنقل شيء. حدّث الصفحة وأعد المحاولة', 409, 'conflict');
  // التزامن على الخادم لا على العميل: ما رآه المدير مطلوب، وناقصه 400
  if (b.expect_stage == null || b.expect_sort == null || !Array.isArray(b.target_ids)) throw new Fail('النقل يحتاج المرحلة والموضع كما رأيتهما ومعرفات المرحلة الهدف', 400);
  if (b.source_ids != null && !Array.isArray(b.source_ids)) throw new Fail('معرفات المرحلة المصدر غير صالحة', 400);
  if (b.expect_stage != null && (String(b.expect_stage) !== from || (b.expect_sort != null && Number(b.expect_sort) !== Number(me.sort)))) throw conflict();
  const targetNow = rows.filter((r) => r.stage_key === to && String(r.id) !== id).sort(bySort);
  if (Array.isArray(b.target_ids)) {
    const seen = b.target_ids.map(String).filter((x: string) => x !== id);
    if (seen.length !== targetNow.length || seen.some((x: string, i: number) => x !== String(targetNow[i].id))) throw conflict();
  }
  if (Array.isArray(b.source_ids) && from !== to) {
    const srcNow = rows.filter((r) => r.stage_key === from && String(r.id) !== id).sort(bySort);
    const seen = b.source_ids.map(String).filter((x: string) => x !== id);
    if (seen.length !== srcNow.length || seen.some((x: string, i: number) => x !== String(srcNow[i].id))) throw conflict();
  }
  const pos = Math.max(1, Math.min(targetNow.length + 1, Math.round(Number(b.position) || targetNow.length + 1)));
  // التقدم والنسخ المجمدة قبل أي كتابة
  const { count: done } = await db.from('participant_requirements').select('requirement_id', { count: 'exact', head: true }).eq('requirement_id', id);
  const { data: versions } = await db.from('program_versions').select('id, data').eq('program_id', pid);
  const frozen = (versions || []).filter((v: any) => (v.data?.requirements || []).some((r: any) => String(r.id) === id)).length;
  if ((done || frozen) && !b.confirm) {
    const lines = [done ? `أكمله ${peopleAr(done)} أو بدأه في مرحلته الحالية، ويبقى تقدمهم محفوظًا.` : '', frozen ? `هو في ${countAr(frozen, 'نسخة محفوظة', 'نسختين محفوظتين', 'نسخ محفوظة', 'نسخة محفوظة')}؛ الدفعات التي عليها لا يصلها النقل حتى تنشر نسخة.` : ''].filter(Boolean);
    throw new Fail(lines.join(' '), 409, 'confirm', { progress: done || 0, versions: frozen });
  }
  await withGuard(pid, (list) => list);
  const nextTarget = [...targetNow];
  nextTarget.splice(pos - 1, 0, { ...me, stage_key: to });
  const nextSource = from === to ? [] : rows.filter((r) => r.stage_key === from && String(r.id) !== id).sort(bySort);
  const stamp = { updated_at: new Date().toISOString(), updated_by: a.email };
  const before = new Map(rows.map((r) => [String(r.id), r]));
  const changed = [...nextTarget.map((r, i) => ({ ...r, stage_key: to, sort: i + 1 })), ...nextSource.map((r, i) => ({ ...r, sort: i + 1 }))]
    .filter((r) => { const o = before.get(String(r.id)); return !o || o.stage_key !== r.stage_key || Number(o.sort) !== r.sort; });
  if (changed.length) {
    await assertUnchanged(changed.map((r) => before.get(String(r.id))).filter(Boolean));
    must(await db.from('stage_requirements').upsert(changed.map((r) => ({ ...r, ...stamp })), { onConflict: 'id' }), 'تعذّر النقل، ولم يتغير شيء');
  }
  await audit('admin', a.email, 'stage_requirements.move', 'stage_requirements', id, { stage_key: from, sort: me.sort },
    { stage_key: to, position: pos, shifted: changed.map((r) => r.id).filter((x) => String(x) !== id), confirmed: !!b.confirm, progress: done || 0, versions: frozen });
  const { data: after } = await db.from('stage_requirements').select('*').eq('program_id', pid).in('stage_key', [...new Set([from, to])]);
  return { success: true, from, to, position: pos, total: nextTarget.length, stage_title: target[0].title_ar, rows: after || [] };
}

// إصدار جديد من أداة القياس: نسخة كاملة من الأسئلة تصبح هي الفعالة
// D01 وD03: الإصدار من مولّد المستودع (scripts/questions) والتفعيل بترحيل محروس. كان الإجراء ينسخ الأداة أو يفعّلها
// من اللوحة، فيتخطى حارس ما قبل التفعيل ويطفئ أداة بعدية يحتاجها من بدأ على المبدئي السابق.
export async function cloneInstrument(a: Admin, _b: Body) {
  requireWrite(a);
  throw new Fail(`إصدار أداة القياس يُبنى في المستودع: ${REPO_EDIT_AR}`, 409, 'content_locked');
}

// كما في cloneInstrument: التفعيل بترحيل محروس
export async function activateInstrument(a: Admin, _b: Body) {
  requireWrite(a);
  throw new Fail('تفعيل أداة القياس بترحيل محروس بعد توقيع لجنة القياس (D03)، لا من اللوحة', 409, 'content_locked');
}

// إضافة مشارك يدويًا (ترشيح جهة، أو تحويل طلب تواصل)
export async function createParticipant(a: Admin, b: Body) {
  requireWrite(a);
  const email = String(b.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Fail('البريد غير صحيح');
  const name = String(b.full_name || '').trim();
  if (name.length < 3) throw new Fail('الاسم مطلوب');
  const rawPhone = String(b.phone || '').trim();
  const phone = rawPhone ? normalizePhone(rawPhone) : null;
  if (rawPhone && !phone) throw new Fail('رقم الجوال غير صحيح. اكتبه بصيغة 05XXXXXXXX.');
  // الهاتف لحساب قائم: لا يُنشأ ثانٍ، ويُسمّى القائم لترسل الإدارة الدعوة إليه
  if (phone) await assertPhoneFree(phone, 'admin');
  // تحذير لا منع: اسم مطبَّع يطابق مشاركًا بلا جهة (المضاف هنا بلا جهة). dry_run يعرضه قبل الإنشاء
  const alike = (await nameLookalikes([name], null)).get(nameKey(name)) || [];
  const warnings = alike.length ? [{ code: 'maybe_duplicate', message: lookalikeNote(alike), matches: alike }] : [];
  if (b.dry_run) return { success: true, dry_run: true, warnings };
  const made = await db.from('participants').insert({
    email, full_name: name.slice(0, 120), phone, organization_name: b.organization_name || null, job_title: b.job_title || null,
    source: b.contact_request_id ? 'contact' : 'admin', contact_request_id: b.contact_request_id ? String(b.contact_request_id) : null,
  }).select('*').single();
  if (isPhoneConflict(made.error)) throw await phoneConflictFail(phone, 'admin');
  // البريد مسجل: تعارض لا خطأ خادم
  if ((made.error as any)?.code === '23505') throw new Fail('هذا البريد مسجل من قبل', 409, 'email_exists');
  const row = must(made, 'هذا البريد مسجل من قبل');
  await audit('admin', a.email, 'participant.create', 'participants', row.id, null, row);
  // لا مشارك بلا دفعة: المضاف بلا جهة يُلحق بالمنصة العامة (المصدر «الإدارة»)
  await placeQuietly(row.id, 'manual');
  return { success: true, participant: row, warnings };
}

// ── استيراد المشاركين دفعة واحدة (جهة بخمسين مشاركًا لا تُدخَل واحدًا واحدًا) ──
// dry_run: يتحقق ويعيد حال كل صف ولا يكتب. بدونه يضيف الصفوف الجاهزة وحدها، ولا يمس مسجلًا من قبل.
// لا بريد يُرسل: المضاف يدخل بريده في صفحة الدخول فيصله رمزه كأي مشارك، والمنسق يشارك رابط الجهة.
// المقاعد لا تُحجز هنا: يُثبَّت الراعي لكل مضاف بالمسار القائم (pinSponsorFor) فيأخذ مقعدًا إن بقي.
export async function participantsImport(a: Admin, b: Body) {
  requireWrite(a);
  const rows = Array.isArray(b.rows) ? b.rows : [];
  if (!rows.length) throw new Fail('لا صفوف في الجدول');
  const over = importLimitIssue(rows.length);
  if (over) throw new Fail(over);
  let org: any = null;
  if (b.organization_id) {
    org = must(await db.from('organizations').select('id, name, status').eq('id', String(b.organization_id)).maybeSingle());
    if (!org) throw new Fail('الجهة غير موجودة', 404);
  }
  const emails = [...new Set(rows.map((r: any) => normalizeEmail(r?.email)).filter(isEmail))];
  const existing = new Set<string>();
  for (let i = 0; i < emails.length; i += 100) {
    // counting-exempt: كشف تكرار البريد عند الاستيراد: أي حساب قائم بالبريد نفسه يمنع إنشاء ثانٍ
    const found = must(await db.from('participants').select('email').in('email', emails.slice(i, i + 100))) as any[];
    for (const f of found || []) existing.add(f.email);
    // والبريد البديل لحساب قائم (20261128190000) كذلك: القاعدة ترده، فيُعرض قبل الإنشاء
    const alt = must(await db.from('participant_emails').select('email').in('email', emails.slice(i, i + 100))) as any[];
    for (const f of alt || []) existing.add(f.email);
  }
  const checked = checkImport(rows, existing) as any[];
  await phoneChecks(checked, org?.id || null);
  if (b.dry_run) return { success: true, dry_run: true, rows: checked, counts: importCounts(checked), organization: org?.name || null };
  const ready = checked.filter((r) => r.status === 'ok');
  let seated = 0;
  for (const r of ready) {
    const { data, error } = await db.from('participants').insert({
      email: r.email, full_name: r.full_name, phone: r.phone, job_title: r.job_title, source: 'import',
      organization_name: org?.name || null, ...(org ? { organization_id: org.id, org_via: 'admin' } : {}),
    }).select('id').single();
    // سباق مع تسجيل بالهاتف نفسه بين الفحص والكتابة: الفهرس الفريد يرده، فيُعد مسجلًا باسم القائم
    if (isPhoneConflict(error)) {
      const owner = await phoneOwner(r.phone);
      Object.assign(r, { status: 'exists', reason: owner ? phoneTakenAdminAr(owner) : 'الجوال مسجل لحساب قائم', ...(owner ? { existing: adminPhoneTaken(owner).extra.existing } : {}) });
      continue;
    }
    // سباق مع تسجيل ذاتي بالبريد نفسه بين الفحص والكتابة: يُعد مسجلًا ولا تفشل الدفعة
    if (error || !data) { r.status = 'failed'; r.reason = 'تعذّرت إضافته؛ قد يكون سُجّل للتو'; continue; }
    r.status = 'created';
    if (org && await pinSponsorFor(data.id)) seated += 1;
    // دفعة استقبال الجهة، أو المنصة العامة بلا جهة (المصدر «الإدارة»)
    await placeQuietly(data.id, 'manual');
  }
  const counts = importCounts(checked);
  await audit('admin', a.email, 'participants.import', 'participants', org?.id || null, null, { organization: org?.name || null, counts, seated });
  return { success: true, rows: checked, counts, seated, organization: org?.name || null };
}

// الهاتف والاسم في الاستيراد (معاينة وكتابة): الصف الجاهز بهاتف لحساب قائم «مسجل من قبل» باسم القائم لترسل الإدارة الدعوة إليه،
// وبهاتف صف سابق في الجدول «مكرر في الجدول». والاسم المطبَّع المطابق لمشارك في الجهة نفسها تحذير «قد يكون مكررًا» يبقى معه الصف جاهزًا.
// تُكتب هنا لا في import.js، فالمعاينة المحلية في اللوحة لا تتغير، وحكم الخادم يصلها في reason كما يصل «مسجل من قبل»
async function phoneChecks(checked: any[], orgId: string | null) {
  const seen = new Set<string>();
  for (const r of checked) {
    if (r.status !== 'ok' || !r.phone) continue;
    const key = phoneKey(r.phone);
    if (seen.has(key)) { Object.assign(r, { status: 'duplicate', reason: 'الجوال مكرر في الجدول' }); continue; }
    seen.add(key);
    const owner = await phoneOwner(r.phone);
    if (owner) Object.assign(r, { status: 'exists', reason: phoneTakenAdminAr(owner), existing: adminPhoneTaken(owner).extra.existing });
  }
  const ready = checked.filter((r) => r.status === 'ok');
  const alike = await nameLookalikes(ready.map((r) => r.full_name), orgId);
  for (const r of ready) {
    const m = alike.get(nameKey(r.full_name));
    if (m?.length) Object.assign(r, { warning: 'maybe_duplicate', reason: lookalikeNote(m), matches: m });
  }
}

// ── تذكير أسبوعي (يُشغّله pg_cron بسرّ LEADERS_CRON_SECRET) ──
// يُذكَّر من غاب 7 أيام وأمامه عمل: بنود أعادها المستشار، أو تسجيل لم يكتمل.
// لا يُذكَّر أحد أكثر من مرة في الأسبوع، والحد 200 رسالة في التشغيلة.
export async function lateMilestoneNotices(limit = 200) {
  const { data: people } = await listed(db.from('participants').select('*').in('status', ['placed', 'enrolled'])).limit(limit);
  let n = 0;
  // يوم الحارس: R0_DATED_SINCE، أو أحدث منه من البيئة إن تأخر النشر (cutoffFrom لا يقبل أقدم منه)
  const cutoff = cutoffFrom(Deno.env.get('MILESTONE_R0_CUTOFF'));
  // وحارس الخطة (R2a): لكل معلم يوم آخر حفظ أو تراجع لخطة دفعته حرّك موعده (admin.cohort-plan في السجل، after.moved_ids).
  // تقصير مدة يجعل مواعيد في الماضي، فما صار متأخرًا بالتعديل لا يُرسل عنه، وما لم يحركه التعديل يُرسل كالمعتاد.
  // وترقية الدفعة إلى نسخة (cohort.upgrade) مثله: سطرها بلا moved_ids فيُحجب ما صار متأخرًا يومها من كل معالم الدفعة.
  // السجل يُقرأ لكل دفعة وحدها (لا سقف عام يُسقط دفعة قديمة الحفظ)، وما قبل يوم البيئة لا أثر له فلا يُقرأ.
  // تعذّر القراءة يرمي (must)، فتتوقف تشغيلة المعالم ولا يُرسل شيء بلا حارسه
  const guards = new Map<string, any>();
  const guardOf = async (cohortId: string) => {
    if (!cohortId) return null;
    if (!guards.has(cohortId)) {
      const rows = must(await db.from('audit_log').select('entity_id, created_at, after').eq('entity_id', cohortId).in('action', [...MAIL_GUARD_ACTIONS])
        .gte('created_at', cutoff).order('created_at', { ascending: false }).limit(1000)) || [];
      guards.set(cohortId, planGuard(rows as any[]));
    }
    return guards.get(cohortId);
  };
  for (const p of people || []) {
    const j: any = await journeyFor(p, { lite: true }).catch(() => null);
    const guard = await guardOf(j?.def?.cohort?.id || '');
    // حارس البريد (lateNoticeAllowed، القرار 19): ما صار مؤرخًا بنافذة مرحلته وتأخر قبل النشر لا يُرسل عنه، ويبقى ظاهرًا متأخرًا
    for (const m of (j?.milestones || []).filter((x: any) => lateNoticeAllowed(x, MILESTONE_GRACE_DAYS, planCutoffFor(cutoff, guard, x.id)))) {
      const saved = await OB.record(p.id, { code: 'milestone_late', ref: String(m.id || m.key), ...RULES.milestone_late({ title: m.title_ar || m.title, late_days: m.late_days }) });
      if (saved) n += 1;
    }
  }
  return n;
}

async function weeklySend(rules: { gap_days: number; never_max: number }) {
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  // من ذُكِّر خلال الأسبوع من أي مرسل يُستبعد من السجل الواحد (recentlyNudged)، لا من reminded_at (المرحلة 3)
  // فريقان يُقرآن منفصلين فلا يزاحم أحدهما الآخر في نافذة القراءة (600 لكل فريق):
  // من دخل ثم غاب أسبوعًا (lt، والفارغ لا يطابقه)، ومن لم يدخل قط وعمر حسابه أسبوع فأكثر: المضاف بالاستيراد قبل
  // ساعة لم يغب أسبوعًا، ولا بريد يصله عند الاستيراد، فأول ما يصله بعد أسبوع. ويُذكَّر NEVER_LOGGED_MAX مرة في جملته
  // لأن بريده لم يُتحقق منه قط: بعدها يُترك للإدارة أو المنسق، فلا يرتد بريد قديم كل أسبوع بلا نهاية.
  // حالات لا تذكير لها (WEEKLY_OUT_STATUSES) تُستبعد في الاستعلام، والترتيب ثابت بالمعرّف عند التساوي.
  // والتذكير من نوع bulk: إن بلغ نصيب غير الرموز من السقف اليومي دخل الطابور ولم يزاحم رموز الدخول (mail-budget.js)
  const out = `(${WEEKLY_OUT_STATUSES.join(',')})`;
  // حساب الاختبار الداخلي (is_test) لا يصله التذكير الآلي (قرار المالك 2026-11-22)؛ التذكير اليدوي له يبقى ممكنًا للتجربة
  const base = () => listed(db.from('participants').select('id, reminded_at').not('status', 'in', out)).not('email', 'is', null).not('is_test', 'is', true);
  const [{ data: away, error: e1 }, { data: never, error: e2 }] = await Promise.all([
    base().lt('last_login_at', weekAgo).order('last_login_at', { ascending: true }).order('id').limit(600),
    base().is('last_login_at', null).lt('created_at', weekAgo).order('created_at', { ascending: false }).order('id').limit(600),
  ]);
  if (e1 || e2) console.error('weekly reminders read:', e1 || e2);
  const recent = await recentlyNudged([...(away || []), ...(never || [])], Math.max(7, rules.gap_days));
  const neverIds = (never || []).map((p: any) => p.id).filter((id: string) => !recent.has(id));
  // بلا سجل لا يُعد كم ذُكِّر، فلا يُذكَّر من لم يدخل قط (كما كان قبل ضمه)
  const autoCounts = await autoNudgeCounts(neverIds);
  const ids = weeklyCandidates({ away: away || [], never: autoCounts ? never || [] : [], recent, autoCounts: autoCounts || new Map(), neverMax: rules.never_max });
  // من له مرشد لم يتابعه بنفسه يذكّره المساعد نيابة عنه، وغيره التذكير الآلي (weeklyNudges). الحد يُعد بعد تخطي المحرك
  const { sent } = await weeklyNudges(ids, WEEKLY_SEND_MAX);
  return sent;
}

export async function reminders(b: Record<string, any>) {
  if (!secretEquals(b.secret, CONFIG.cronSecret)) throw new Fail('غير مصرّح', 403, 'forbidden');
  // من غاب أسبوعًا ولم يُذكَّر خلاله: يمر بالمحرك الموحد (nudges.ts) فيصله ما بقي عليه بالاسم بدل «لديك خطوات»،
  // ويُكتب في السجل الواحد بحده المشترك، فلا يصله تذكير آلي بعد يوم من تذكير الإدارة أو المرشد
  // التذكير الآلي بمفتاحه وحدوده من «تنبيهات المشارك» (settings.js participant_alerts)، والمعالم المتأخرة لا يوقفها إطفاؤه
  const rules = await nudgeRules();
  const sent = rules.auto_enabled ? await weeklySend(rules) : 0;
  // المعالم المتأخرة: تُكتب في ملف صاحبها ويُبلَّغ بها مرة لكل معلم (كانت تظهر في الموقع وحده بلا بريد ولا أثر)
  const late = await lateMilestoneNotices().catch((e) => { console.error('late milestones:', e); return 0; });
  return { success: true, sent, late };
}

// ── تصفير المبادرة المؤرشف (قرار المالك 2026-11-30، الخيار ب) ──
// للمدير العام وحده (superWriter في index.ts)، وبتأكيد اسم المشارك كما هو. تُحفظ نسخة كاملة في capstone_resets قبل أي حذف،
// ثم تُحذف أجزاء المبادرة وحدها: صف الوثيقة، وتسليمات البطاقة وفصول الوثيقة، وروابط المشاركة وملاحظاتها، وتحديثات
// التنفيذ، وسجل التقييمات، ونسخ الوثيقة. النقاط المكتسبة ونماذج المكتبة غير الفصول وبقية الرحلة لا تُمس، والرحلة تُحسب من جديد بلا بطاقة
// سجل التقييمات (20261204100000) قبل النسخ لأنه يشير إليها، وقبل ترحيله يُعد فارغًا (جدول لم يُرحَّل بعد)
// طلبات التعديل (المرحلة الثانية) تُؤرشف قبل النسخ التي تشير إليها، ومتسامحة قبل ترحيلها كسجل التقييمات
// الأرشفة والحذف من مصدر واحد مع الانتقال إلى برنامج جديد (initiative-archive.ts)
export async function resetInitiative(a: Admin, b: Body) {
  if (!isUuid(b.participant_id)) throw new Fail('المشارك غير موجود', 404);
  const p = must(await db.from('participants').select('id, full_name, organization_id').eq('id', b.participant_id).maybeSingle()) as any;
  if (!p) throw new Fail('المشارك غير موجود', 404);
  if (String(b.confirm_name || '').trim() !== String(p.full_name || '').trim()) throw new Fail('اكتب اسم المشارك كما هو في ملفه للتأكيد', 400, 'confirm_name');
  // مبادرة برنامج أنهاه ولم تُؤرشف عند انتقاله تُحفظ هنا مبادرة سابقة، فلا تخرج من ملفه ولا من أثر جهته
  const { cohort } = await cohortOf(p) as any;
  const r = await archiveInitiative(p.id, a.email, await missedArchive(p.id, cohort || null));
  if (r.empty) return { success: true, empty: true, counts: r.counts };
  await audit('admin', a.email, 'capstone.reset', 'participants', p.id, { archive_id: r.archive_id, counts: r.counts }, null);
  return { success: true, archive_id: r.archive_id, counts: r.counts };
}

// تاريخ تأكيد المدير على صف اتفاق التعلم وحده. تعذّر القراءة يعيد الصفوف كما هي
async function withAgreementConfirm(pid: string, subs: any[]) {
  if (!subs.some((x: any) => x?.learning_models?.key === 'learning-agreement')) return subs;
  const at = (await import('./agreement-confirm.ts').then((A) => A.confirmedMany([pid])).catch(() => ({} as Record<string, string>)))[pid];
  return at ? subs.map((x: any) => (x?.learning_models?.key === 'learning-agreement' ? { ...x, manager_confirmed_at: at } : x)) : subs;
}
