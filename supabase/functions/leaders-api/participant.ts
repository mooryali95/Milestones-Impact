// ════════════════════════════════════════════════════════════════
// إجراءات المشارك: الدخول بالبريد، الملف، القياس، الرحلة
// ════════════════════════════════════════════════════════════════
import { normalizeAr, searchBook } from './book-search.js';
import { bookSections } from './master-book.js';
import { withSharedReads } from './batch-reads.ts';
import { DUE_EXT_TABLE, stageExtensions } from './due-extensions.js';
import { devPlanHint, DEV_PLAN_FIELD } from './doc-loop.js';
import { isGateModel } from './model-review.js';
import { instrumentMinutes } from './assessment-time.ts';
import { all, allFor, audit, BUCKET, CONFIG, db, decidersOf, startedChapters, expiresIn, Fail, hash, humanGate, logConsent, mailGuard, must, networkGuard, resolveNotes, newDeviceMail, randomCode, randomToken, reserveCodeAttempt, mailLater, sendMail, sendOrDiscard, sha256Hex, signInMail, storage } from './core.ts';
import { cardPendingRef } from './participant-waiting.js';
import { domainCandidates, hostOf, isPublicMail } from './domains.js';
import { deviceOf } from '../_shared/login-device.js';
import { servedOrder } from './answer-review.js';
import { profileComplete } from './onboarding.js';
import { normCountry } from './countries.js';
import { uploadRefusal, UPLOAD_PURPOSES } from './upload-limits.js';
import { saveEffort } from './effort.ts';
import { markAliasVerified, participantByEmail } from './account-emails.ts';
import { assertPhoneFree, isPhoneConflict, phoneConflictFail } from './phone-guard.ts';
import { missingTable } from './missing-column.ts';
import { upsertWithPrevious, withoutPrevious } from './card-previous.ts';
import { noticesFor, record as recordObservation } from './observations.ts';
import { bannerFor } from './nudge-banner.ts';
import { QUIZ_LOW_COUNT, QUIZ_LOW_SHARE, quizLowCount, RULES } from './notice-rules.js';
import { appSettings } from './settings.ts';
import { openRetake, RETAKE_TITLE, retakeText } from './retake.js';
import { PROVISIONAL, provisionalLevel } from './level-proof.js';
import { provisionalApproval } from './journey.js';
import {
  AUTO_CHECKS, cleanSurvey, SCOPES, buildJourney, contentLevels, continuousAssessment, FINAL_DECISION_AR, milestoneStatuses, milestoneSummary, googleIdentity, chapterPoints, cleanAnswers, filterHandbookMd, firstSharedModule, commonHandbookMd, gradeQuiz, handbookModulesFor, missingFields, modelsFor, quizFor, rankFor, shuffleQuiz, isEmail, trackKey, journeyProgress, normalizeEmail, strengthsLine, latinDigits, normalizePhone, placementFromAnswers, priorityFor, reasonWithFlags, behaviorNaExcess, BEHAVIOR_NA_MESSAGE, scoreFor,
  seededShuffle, beforeAnswers, beforePercents, retroBefore, DEFAULT_MODEL, formFor, forForm, usesForms, skillSplit, commonBehavior,
  servedPost, anchorRepeat, levelGains, levelGated, postShortOn,
  VERIFIED_KINDS, workModeOf, readingVerdict, chapterCompletion, certNameOk, certNameEnOk, JOB_TITLE_MIN, fieldsFor, answeredModels, keptModel, orgVisibility, finalConfig, approvalOf, PLACEMENT_COLS, inProgram, postRatedState, raterToInvite, cardGateOf, cardWaitStages, cardReviewGrace, toolsEligible } from './logic.js';
import { guidanceAi, guidanceFor } from './guidance.ts';
import { coreEditable, pendingOf } from './capstone-core-update.js';
import { CHANGE_REQUEST_AR, chapterOpen } from './capstone-change-request.js';
import { beginnerTitle, bindAnswers, cardGate, charterBinds, CHARTER_KEY, CLOSING_AFTER, CLOSING_CHAPTERS, closingEditable, closingLock, docMinutes, importRows, isClosingChapter, rubricMinLevel, trackProject } from './capstone.js';
import { cardOnJourney, trackManifest, withBridges } from './track-manifest.js';
import { qualityBlockers, implausibleDateFields } from './submit-quality.js';
import { cardProblems } from './card-checks.js';
import { trackHistory, unseenNew } from './track-history.ts';
import { profileFor } from './profiles.ts';
import { evidenceFor, participantItem } from './activities.ts';
import { capstoneStage, stageCtxOf } from './capstone-stage.js';
import { docLineAr } from './doc-summary.js';
import { INITIATIVE_TYPE_FIELD, initiativeTypeField } from './initiative-type.js';
import { capstoneSettingsMany, capstoneSettingsOf, cohortOf, contentLevelsFor, groupOf, programEndOf, journeyDefinition, personalDefinition, releaseOf, requirementFor, sharedDefinition, type DefMemo } from './programs.ts';
import { brandOrgId } from './demo-cohort.ts';
import { focusOf, focusStages, focusView } from './focus.js';
import { continuousEvents as katonEvents } from './katon.ts';
import { ofProgram, programSinceOf } from './program-since.ts';
import { ORG_SHARE_CONSENT_REQUIRED } from './org-share.js';
import { CARD_CHECKS_AR, CONTACT_EMAIL, consentState, POLICY_VERSION, UNEXPECTED_ERROR } from './labels.js';
import { GOOGLE_CLIENT_ID } from '../_shared/sites.js';
import { verifyGoogleToken } from './google.ts';
import { rolesOf } from './doors.ts';
import { access as accessOf } from './payments.ts';
import { pinSponsorFor, sponsorDecision } from './entitlements.ts';
import { findSponsorCode, redeemAndLink, redeemSponsorCode } from './sponsor-codes.ts';
import { SPONSOR_CODE_SPENT_AR } from './sponsor-codes.js';
import { advisorOf, notifySubmission } from './advisor.ts';
import { placeQuietly } from './cohort-intake.ts';
import { placementSource } from './cohort-intake.js';
import { reviewerKind } from './model-review.js';
import { visibilityOfCohort, visibilityOfParticipant } from './visibility.ts';
import { examplesView, libraryExamples, resolveVisibility } from './visibility.js';
import { features } from './features.ts';
import { handedIn } from './journey-map.js';
import { participantWindows, stageWindows, personalCohort, sprintOpens, trackWindows } from './stage-windows.js';
import { isSprint } from './sprint.js';
import { AGREEMENT_KEY, agreementIntroAr, pastDueFields, RATER_SHARE_AR } from './learning-agreement.js';
import { FINAL_COMPONENT_AR, finalBreakdown } from './final.js';
import { cohortDays, configForFormula, passChecklist, passFloorOf, passFormulaOf, passTallyAr, trainingFacts } from './pass.js';
import { canReplaceFile, fileAnswers, REPLACE_REFUSED_AR } from './upload-file.js';
import { privateFile } from './guards.js';
import { isShort, lifeOf } from './session-life.js';
import { stampSubmitted } from './cohort-times.ts';
import { recordServiceUnlocks, serviceSignals } from './service-unlock.ts';

type Ctx = { ip: string | null; ua: string | null; keep?: boolean };
type Body = Record<string, any>;

// ── الجلسة ──
// وصف مختصر للجهاز من المتصفح، لرسالة الدخول الجديد. مصدره الواحد _shared/login-device.js (وتقرؤه بصمة دخول الإدارة)
export { deviceOf } from '../_shared/login-device.js';

// life: لحظة الدخول الأصلية ونهايتها حين تُصدر الجلسة بتبديل من بوابة أخرى (switch.ts)، فيبقى السقف المطلق محسوبًا منها
export async function issueSession(participantId: string, method: string, ctx: Ctx, life: { created_at?: string; expires_at: string } = lifeOf(CONFIG.sessionDays, ctx.keep)) {
  // جهاز جديد: لصاحب الحساب دخول سابق، وليس بينها جلسة من المتصفح نفسه
  const { data: prev } = await db.from('auth_sessions').select('user_agent').eq('participant_id', participantId).order('created_at', { ascending: false }).limit(20);
  const isNew = (prev || []).length > 0 && ctx.ua && !(prev || []).some((x: any) => x.user_agent === ctx.ua);
  const token = randomToken();
  must(await db.from('auth_sessions').insert({
    participant_id: participantId, token_hash: await hash(token), method, ip: ctx.ip, user_agent: ctx.ua, ...life,
  }));
  await db.from('participants').update({ last_login_at: new Date().toISOString() }).eq('id', participantId);
  if (isNew) {
    const { data: p } = await db.from('participants').select('full_name, email, is_demo').eq('id', participantId).maybeSingle();
    if (p?.is_demo) return token;
    const when = new Date().toLocaleString('ar-SA-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Riyadh' });
    if (p?.email) mailLater(sendMail(p.email, 'دخول جديد إلى حسابك', newDeviceMail(p.full_name, deviceOf(ctx.ua), when), [], { category: 'essential', expiresAt: expiresIn(24) }), 'new device mail');
  }
  return token;
}

/** آخر لحظة تصلح فيها الجلسة مهما تجددت: 30 يومًا من الدخول، و8 ساعات لجلسة العرض */
export const sessionHardEnd = (s: { created_at?: string; method?: string } | null) =>
  !s?.created_at ? Infinity : Date.parse(s.created_at) + (s.method === 'demo' ? CONFIG.demoSessionHours * 36e5 : CONFIG.sessionMaxDays * 864e5);

export async function participantFromToken(token: unknown) {
  if (typeof token !== 'string' || token.length < 20) throw new Fail('الجلسة منتهية، سجّل الدخول من جديد', 401, 'session');
  const { data: s } = await db.from('auth_sessions')
    .select('id, participant_id, expires_at, revoked_at, created_at, method').eq('token_hash', await hash(token)).maybeSingle();
  // السقف المطلق من لحظة الدخول (M9): التجديد بالاستعمال لا يتجاوزه
  const hardEnd = sessionHardEnd(s);
  if (!s || s.revoked_at || new Date(s.expires_at) < new Date() || hardEnd < Date.now()) throw new Fail('الجلسة منتهية، سجّل الدخول من جديد', 401, 'session');
  const p = must(await db.from('participants').select('*').eq('id', s.participant_id).single());
  if (p.status === 'suspended') throw new Fail(`الحساب موقوف. تواصل مع ${CONTACT_EMAIL}.`, 403, 'suspended');
  // الاستعمال يجدد المدة: تنتهي الجلسة بعد sessionDays من آخر نشاط لا من الدخول
  const now = Date.now();
  const touch: Record<string, string> = { last_seen_at: new Date(now).toISOString() };
  // ومن أزال «ابقني داخلًا» تنتهي جلسته بوقتها ولا يمددها الاستعمال
  if (!isShort(s) && new Date(s.expires_at).getTime() - now < (CONFIG.sessionDays - 1) * 864e5) touch.expires_at = new Date(Math.min(now + CONFIG.sessionDays * 864e5, hardEnd)).toISOString();
  db.from('auth_sessions').update(touch).eq('id', s.id).then(() => {});
  return { participant: p, sessionId: s.id as string };
}

// ── نسب المشارك لجهته ──
// ما يربط المشارك بجهة راعية شيئان فقط: رمز رابطها (يكتبه أو يأتي به)، أو نطاق بريده
// بعد توثيقه. الموقع المُحيل (ref) يرسله المتصفح ويستطيع أي أحد كتابته، فلا يربط أحدًا
// ويُحفظ للتحليل فقط (referrer_host).
const ORG_COLS = 'id, name, short_name, color, status';
const live = (o: any) => (o && o.status !== 'inactive' ? o : null);

async function orgByCode(code: unknown) {
  const c = String(code || '').trim().toLowerCase();
  if (!/^[a-z0-9-]{4,40}$/.test(c)) return null;
  const { data } = await db.from('organizations').select(ORG_COLS).ilike('invite_code', c).maybeSingle();
  return live(data);
}

async function orgByHost(host: string | null) {
  // mi.manzoma.sa تطابق mi.manzoma.sa ثم manzoma.sa، والأدق يفوز؛ اللواحق العامة (gov.sa…) لا تدخل المطابقة
  const candidates = domainCandidates(host);
  if (!candidates.length) return null;
  const { data } = await db.from('organizations').select(`${ORG_COLS}, domains`).overlaps('domains', candidates);
  for (const c of candidates) {
    const hit = (data || []).find((o: any) => live(o) && (o.domains || []).includes(c));
    if (hit) return hit;
  }
  return null;
}

const campaignOf = (c: unknown) => {
  const s = String(c || '').trim().toLowerCase();
  return /^[a-z0-9_-]{1,40}$/.test(s) ? s : null;
};

// رمز رابط الجهة (?org=): محاولاته الخاطئة محدودة لكل شبكة أو حساب (D20)، فلا تُخمَّن الرموز
const ORG_LINK_TRIES_PER_HOUR = 30;
async function resolveOrg(b: Body, key = 'anon') {
  const c = String(b.org || '').trim();
  if (!c) return null;
  const { count } = await db.from('audit_log').select('id', { count: 'exact', head: true })
    .eq('action', 'org.code-fail').eq('actor', key).gte('created_at', new Date(Date.now() - 36e5).toISOString());
  if ((count ?? 0) >= ORG_LINK_TRIES_PER_HOUR) throw new Fail('محاولات كثيرة لرابط الجهة، حاول بعد ساعة', 429, 'rate');
  const byCode = await orgByCode(c);
  if (!byCode) { await audit('system', key, 'org.code-fail', 'organizations', 'none'); return null; }
  return { org: byCode, via: 'link' as const };
}

// ── الجهة الراعية برمز يكتبه المشارك ──
// الجهة الراعية (organization_id) غير «جهة العمل» (organization_name، نص يكتبه المشارك ولا يُربط بشيء).
// لا قائمة جهات علنية: الرمز الصحيح وحده يكشف اسم جهته، والخاطئ رده واحد دائمًا، ومحاولاته محدودة.
const SPONSOR_TRIES_PER_HOUR = 10;
// ومن الشبكة الواحدة (عدة حسابات من عنوان واحد): حد أوسع لأن الشبكات المشتركة تجمع مشاركين كثيرين
const SPONSOR_TRIES_PER_IP_HOUR = 30;
const failsSince = async (key: string) => (await db.from('audit_log').select('id', { count: 'exact', head: true })
  .eq('action', 'sponsor.code-fail').eq('actor', key).gte('created_at', new Date(Date.now() - 36e5).toISOString())).count ?? 0;
// رموز الرعاية التي تولّدها الإدارة وحدها (sponsor-codes.ts)، ورمز رابط الجهة لا يُقبل مكتوبًا. رمز الرعاية لا يُستهلك هنا:
// يُعاد معه sponsor_code فيستهلكه المستدعي لحظة الربط الفعلي (redeemAndLink)، فمن يُرد قبل الربط لا يأخذ استخدامًا
async function sponsorByCode(code: unknown, key: string, ipKey: string | null = null) {
  const c = String(code || '').trim();
  if (!c) return null;
  const keys = [key, ...(ipKey && ipKey !== key ? [ipKey] : [])];
  if ((await failsSince(key)) >= SPONSOR_TRIES_PER_HOUR || (ipKey && ipKey !== key && (await failsSince(ipKey)) >= SPONSOR_TRIES_PER_IP_HOUR)) {
    throw new Fail('محاولات كثيرة لرمز الجهة، حاول بعد ساعة', 429, 'rate');
  }
  const fail = async () => { for (const k of keys) await audit('system', k, 'sponsor.code-fail', 'organizations', 'none'); };
  // قرار المالك: الرمز المكتوب رمز رعاية وحده، ورمز رابط الجهة (invite_code) لا يُقبل مكتوبًا؛ الرابط نفسه يعمل كما كان (resolveOrg)
  const sc = await findSponsorCode(c, ORG_COLS);
  if (sc && sc.state !== 'active') {
    // رمز موجود توقف أو انتهى أو اكتمل عدده: رد واضح، ويُعد محاولة خاطئة كغيره
    await fail();
    throw new Fail(SPONSOR_CODE_SPENT_AR, 400, 'sponsor_code_spent');
  }
  if (!sc) {
    await fail();
    throw new Fail('تعذّر التحقق من رمز الجهة الراعية. تأكد منه، أو تابع دونه وتربطك الإدارة لاحقًا.', 400, 'sponsor_code');
  }
  // دفعة الرمز (sponsor_codes.cohort_id، ترحيل 20261128160000) يُلحق بها مستعمله، وبلاها دفعة استقبال جهته
  return { org: sc.org, via: 'link' as const, sponsor_code: sc.row.code as string, sponsor_cohort: ((sc.row as any).cohort_id || null) as string | null };
}
// حساب جديد رُبط برمز رعاية عند إنشائه: يُستهلك الرمز الآن (بعد وجود الصف)، وإن سبقه غيره إلى آخر استخدام يُفك الربط
// ويبقى الحساب بلا جهة (تربطه الإدارة أو يدفع)، فلا يمنع التسجيل
async function consumeAtSignup(p: any, r: any) {
  if (!r?.sponsor_code || !p?.organization_id) return p;
  const got = await redeemSponsorCode(r.sponsor_code, p.id);
  if (got.ok) return p;
  await audit('participant', p.id, 'sponsor.code-spent', 'sponsor_codes', null, null, { code: r.sponsor_code, reason: got.reason, at: 'signup' });
  const { data } = await db.from('participants').update({ organization_id: null, org_via: null, source: 'self' }).eq('id', p.id).select('*').single();
  return data || { ...p, organization_id: null, org_via: null };
}
// ── الربط بنطاق البريد الوظيفي: بريد موثَّق على نطاق مسجل لجهة نشطة يربط صاحبه بها ──
// نطاقات البريد العامة لا تربط أحدًا أبدًا (القائمة في domains.js).
export async function orgByEmail(email: string) {
  const dom = String(email || '').split('@')[1]?.toLowerCase() || '';
  if (!dom || isPublicMail(dom)) return null;
  const org = await orgByHost(dom);
  return org ? { org, via: 'domain' as const } : null;
}
async function sponsorFor(b: Body, key: string, email = '') {
  return (await sponsorByCode(b.sponsor_code, key)) || (await resolveOrg(b, key)) || (await orgByEmail(email));
}

// أدوار البريد الأخرى، تُكشف لصاحبه فقط بعد إثبات ملكيته (رمز أو رابط أو Google)، فلا يُنشأ له حساب مشارك خطأً
const otherRoles = async (email: string) => (await rolesOf(email)).filter((d) => d !== 'participant');

// صاحب حساب قائم يدخل برابط جهة: يُربط بها إن لم يكن مرتبطًا بجهة، بحكم رمز الراعي في ملفه نفسه (sponsorCode).
// كان الرابط يعرض له «الرسوم مغطاة» ثم لا يربطه. المرتبط بجهة لا يتغير (التغيير من الإدارة)، وتعثّر الربط لا يمنع الدخول
async function linkOrgOnLogin(p: any, code: unknown, key: string) {
  if (!p || p.organization_id || !String(code || '').trim()) return p;
  try {
    const r = await resolveOrg({ org: code }, key);
    if (!r) return p;
    // حكم الرمز نفسه (sponsorCode): قرار سارٍ للإدارة في رعاية هذه الجهة له (سحب أو فك أو رفض طلب مقعده، P1-06) لا يرده
    // رابط يفتحه، فلا ربط به. وتعذّر القراءة يرمي إلى catch فيؤجل الربط إلى الدخول التالي ولا يمنع الدخول
    if (await sponsorDecision(p.id, r.org.id)) return p;
    const { data } = await db.from('participants').update({ organization_id: r.org.id, org_via: 'link' }).eq('id', p.id).is('organization_id', null).select('*').maybeSingle();
    if (!data) return p;
    await audit('participant', p.id, 'participant.sponsor', 'organizations', r.org.id, null, { via: 'login_link' });
    // ربط يأتي به المشارك لا يتخطى قرار الإدارة (P1-06)، كالرمز والنطاق
    await pinSponsorFor(p.id, { auto: true });
    // الإلحاق بدفعة الجهة إن لم تكن له دفعة، أو نقله إليها من المنصة العامة إن كان فيها متسع (20261212160000).
    // من في دفعة غير المنصة لا يُنقل آليًا، ومن امتلأت دفعة جهته يبقى ويظهر في قائمة انتظارها
    await placeQuietly(p.id, 'link');
    return data;
  } catch (e) {
    console.error('link org on login:', e);
    return p;
  }
}

// المشارك المسجل يضيف رمز جهته الراعية لاحقًا (مرة واحدة: الربط بعدها من الإدارة)
export async function sponsorCode(p: any, b: Body, ctx: { ip?: string | null } = {}) {
  if (p.organization_id) throw new Fail('حسابك مرتبط بجهة راعية. لتغييرها تواصل مع الإدارة.', 409);
  const r = await sponsorByCode(b.sponsor_code, `p:${p.id}`, ctx.ip ? `ip:${ctx.ip}` : null);
  if (!r) throw new Fail('اكتب رمز الجهة الراعية');
  // قرار سارٍ للإدارة في رعاية هذه الجهة له (سحب أو فك أو رفض طلب مقعده، P1-06) لا يرده رمز يكتبه: يُرد قبل الربط بسببه،
  // فيبقى له الدفع وطلب الرعاية من الإدارة. كان يُربط بلا رعاية، فيختفي نموذج الرمز ولا يعرف لماذا بقي الدفع عليه
  const stop = await sponsorDecision(p.id, r.org.id);
  if (stop) {
    throw new Fail(stop === 'rejected'
      ? `قررت الإدارة من قبل أن تتابع البرنامج بدفع فردي لا برعاية هذه الجهة، فلا يغيّر الرمز ذلك. لمراجعة القرار راسل ${CONTACT_EMAIL}`
      : `أنهت الإدارة من قبل رعاية هذه الجهة لك، فلا يعيدها الرمز. لمراجعة القرار راسل ${CONTACT_EMAIL}`, 409, 'sponsor_decided');
  }
  // رمز رعاية: يُستهلك الآن، بعد حسم القرار وقبل الربط (ذري في القاعدة؛ من سبقه إلى آخر استخدام يُرد هنا)
  // الاستهلاك والربط في معاملة واحدة (redeemAndLink)، فلا يبقى استخدام معدود إن تعذّر الربط
  const saved = r.sponsor_code ? await redeemAndLink(r.sponsor_code, p.id, r.org.id)
    : must(await db.from('participants').update({ organization_id: r.org.id, org_via: 'link' }).eq('id', p.id).is('organization_id', null).select('*').single());
  await audit('participant', p.id, 'participant.sponsor', 'organizations', r.org.id);
  // ربط يكتبه المشارك لا يتخطى سحب الإدارة لرعايته أو رفض طلب مقعده في الجهة (P1-06)
  await pinSponsorFor(p.id, { auto: true });
  // من في المنصة العامة يُنقل إلى دفعة جهته (دفعة الرمز أولًا) إن كان فيها متسع، كالمسجل الجديد
  await placeQuietly(p.id, r.sponsor_code ? 'code' : 'link', (r as any).sponsor_cohort || null);
  return { success: true, ...(await mePayload(saved)) };
}

// يعرض اسم الجهة في شاشة التسجيل قبل إدخال البريد
export async function orgInfo(b: Body, ctx: { ip?: string | null } = {}) {
  const r = await resolveOrg(b, `ip:${ctx.ip || 'none'}`);
  if (!r) return { success: false, message: 'رابط الجهة غير صالح أو منتهٍ', code: 'org' };
  return { success: true, via: r.via, org: { name: r.org.name, short_name: r.org.short_name, color: r.org.color } };
}

// ── الموافقة على الخصوصية والشروط ──
// تُسجَّل مع نسخة السياسة لحظة التسجيل (الإشعار يسبق زر التسجيل)، ولمن سبق تسجيله عند أول دخول
// بعد نشر السياسة. تعذّر الكتابة يرمي، فلا تُعد الموافقة مسجلة وهي لم تُحفظ.
async function setConsent(participantId: string, fields: Record<string, unknown>) {
  must(await db.from('participants').update(fields).eq('id', participantId), 'تعذّر حفظ موافقتك الآن، حاول بعد قليل');
}
// سطر في السجل التاريخي لا يُكتب فوقه (D18) أولًا، ثم الموافقة في جدول المشارك (النسخة النافذة ووقتها):
// إن تعذّر السطر لم تُكتب الموافقة، فتطلبها شاشة الموافقة من جديد ولا تُعد مسجلة بلا دليلها
async function recordConsent(participantId: string, kind: 'accept' | 'renew' = 'accept') {
  await logConsent('participant', participantId, kind);
  await setConsent(participantId, { consented_at: new Date().toISOString(), consent_version: POLICY_VERSION });
}
export async function consentAccept(p: any) {
  const before = consentState(p.consent_version, p.consented_at);
  await recordConsent(p.id, before.needed === 'renew' ? 'renew' : 'accept');
  await audit('participant', p.id, 'participant.consent', 'participants', p.id, { version: p.consent_version ?? null }, { version: POLICY_VERSION });
  const fresh = must(await db.from('participants').select('*').eq('id', p.id).single());
  return { success: true, ...(await mePayload(fresh)) };
}
// موافقة المشارك على اطلاع جهته على مستوياته: بدونها لا تخرج المستويات للجهة ولو مُنح منسقها صلاحيتها
export async function orgShareConsent(p: any, b: Body) {
  const share = b.share === true;
  // الحالة أولًا فيسري السحب فورًا، ثم سطر السجل (D18)؛ تعذّر أيهما يفشل الطلب قبل أثره في السجل
  must(await db.from('participants').update({ org_share_consented_at: share ? new Date().toISOString() : null }).eq('id', p.id), 'تعذّر حفظ اختيارك الآن');
  await logConsent('participant', p.id, share ? 'org_share_on' : 'org_share_off');
  await audit('participant', p.id, share ? 'participant.org-share.on' : 'participant.org-share.off', 'participants', p.id);
  return { success: true, share };
}

// لا بريد بتحديث الوثائق (قرار المالك 2026-11-16): التفاصيل في سجل التغييرات، والموافقة تُطلب عند الدخول (Consent.jsx)

// ── 1. بدء الدخول أو التسجيل ──
// بريد واحد يحمل رابطًا ورمزًا، والرد واحد لكل بريد مسجلًا كان أو جديدًا: { success, sent }، كبوابتي الخبير والجهة.
// الاسم والجوال ورمز الجهة تُطلب بعد إثبات ملكية البريد (needs_name في authVerify)، فلا يستطيع أحد أن يعرف
// من صفحة الدخول إن كان بريد ما مسجلًا في البرنامج (التدقيق 2026-11-10). ما جاء به الزائر من رابط جهة أو حملة
// يُحفظ مع التحدي فلا يضيع إن فُتح رابط البريد على جهاز آخر.
export async function authStart(b: Body, ctx: Ctx) {
  const email = normalizeEmail(b.email);
  if (!isEmail(email)) throw new Fail('البريد الإلكتروني غير صحيح');

  const hourAgo = new Date(Date.now() - 36e5).toISOString();
  const { count: perEmail } = await db.from('email_challenges').select('id', { count: 'exact', head: true })
    .eq('email', email).gte('created_at', hourAgo);
  if ((perEmail ?? 0) >= 5) throw new Fail('طلبات كثيرة لهذا البريد، حاول بعد ساعة', 429, 'rate');
  await networkGuard(ctx);
  await humanGate(b, ctx, email);

  // البريد البديل يُعامل كالأساسي: يصله الرمز ويُدخله إلى الحساب المرتبط، والرد نفسه في الحالين
  const existing = await participantByEmail(email, 'id, full_name');
  // التسجيل الجديد: آثار الوصول وحدها الآن، والملف بعد التحقق. اسم يرسله عميل قديم (قبل هذا التغيير) يُحفظ كما كان
  // الحساب القائم: رمز رابط الجهة وحده، يُربط به عند الدخول إن لم يكن مرتبطًا بجهة (linkOrgOnLogin)
  const orgCode = String(b.org || '').trim() ? { org: String(b.org).trim().slice(0, 60) } : null;
  const pending: Body | null = existing ? orgCode : {
    campaign: campaignOf(b.campaign), referrer_host: hostOf(b.ref),
    ...(String(b.org || '').trim() ? { org: String(b.org).trim().slice(0, 60) } : {}),
    ...(String(b.full_name || '').trim().length >= 3 ? { full_name: String(b.full_name).trim().slice(0, 120) } : {}),
  };

  await mailGuard(b, ctx, existing ? 'login' : 'register', { checked: true });
  const code = randomCode();
  const link = randomToken(24);
  const row = must(await db.from('email_challenges').insert({
    email, purpose: existing ? 'login' : 'register', code_hash: await hash(code), link_token_hash: await hash(link),
    pending_profile: pending, ip: ctx.ip, expires_at: new Date(Date.now() + CONFIG.codeMinutes * 6e4).toISOString(),
  }).select('id').single()) as { id: string };
  const url = `${CONFIG.appUrl}/verify?e=${encodeURIComponent(email)}&t=${link}`;
  await sendOrDiscard('email_challenges', row.id, email, existing ? 'رمز الدخول إلى رحلتك' : 'أكمل تسجيلك في برنامج القادة',
    signInMail(existing?.full_name || pending?.full_name || '', code, url, !existing), existing ? 'دخول مشارك' : 'تسجيل مشارك');
  return { success: true, sent: true };
}

// ملف التسجيل الجديد يُتحقق منه قبل البحث عن التحدي، فلا يستهلك خطأ في الاسم أو الجوال محاولة من محاولات الرمز
function newcomerFields(b: Body) {
  if (b.full_name === undefined) return null;
  const name = String(b.full_name || '').trim();
  if (name.length < 3) throw new Fail('اكتب اسمك الكامل (3 أحرف على الأقل).', 400, 'name');
  const phone = b.phone ? normalizePhone(b.phone) : null;
  if (b.phone && !phone) throw new Fail('رقم الجوال غير صحيح. اكتبه بصيغة 05XXXXXXXX.', 400, 'phone');
  return { full_name: name.slice(0, 120), phone };
}

// ── 2. التحقق بالرمز أو الرابط ──
// رسائل الرابط تسمّي حاله بدقة (مستعمل، أو منتهٍ، أو لبريد آخر، أو غير معروف) بدل «منتهٍ» لكل شيء.
// التسجيل الجديد يمر هنا مرتين: الأولى تثبت ملكية البريد فيُطلب الاسم (needs_name) والتحدي باقٍ صالحًا،
// والثانية تحمل الاسم فيُستهلك التحدي ويُنشأ الحساب. needs_name ردّ غير ناجح عمدًا: عميل قديم لا يعرفه
// يعرض رسالته بدل أن يعدّه دخولًا بلا جلسة.
export async function authVerify(b: Body, ctx: Ctx) {
  const email = normalizeEmail(b.email);
  const fields = newcomerFields(b);
  let ch: any = null;
  if (b.link) {
    const { data } = await db.from('email_challenges').select('*').eq('link_token_hash', await hash(String(b.link))).maybeSingle();
    if (!data) throw new Fail('رابط الدخول غير صالح، أو استُبدل برابط أحدث. افتح آخر رسالة وصلتك، أو اطلب رمزًا جديدًا.', 400, 'link_unknown');
    if (data.email !== email) throw new Fail('هذا الرابط لبريد آخر. افتحه من الرسالة نفسها كما وصلت دون تعديل، أو اطلب رمزًا جديدًا.', 400, 'link_mismatch');
    if (data.consumed_at) throw new Fail('استُخدم رابط الدخول هذا من قبل، فكل رابط لمرة واحدة. اطلب رمزًا جديدًا إن احتجت الدخول.', 400, 'used');
    if (new Date(data.expires_at) < new Date()) throw new Fail(`انتهت صلاحية الرابط (${CONFIG.codeMinutes} دقيقة). اطلب رمزًا جديدًا.`, 400, 'expired');
    ch = data;
  } else {
    const { data } = await db.from('email_challenges').select('*').eq('email', email).is('consumed_at', null)
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    ch = data;
    if (ch) {
      // المحاولة تُحجز ذريًا قبل المقارنة: خمس محاولات للرمز ولو تزامنت الطلبات (الملحق 1، M2)
      await reserveCodeAttempt('email_challenges', ch);
      if (ch.code_hash !== await hash(latinDigits(b.code || '').trim())) {
        throw new Fail('الرمز غير صحيح. تأكد من آخر رمز وصلك، أو اطلب رمزًا جديدًا.', 400, 'code');
      }
    }
  }
  if (!ch || ch.consumed_at || new Date(ch.expires_at) < new Date()) {
    throw new Fail('الرمز منتهٍ أو مستخدم، اطلب رمزًا جديدًا', 400, 'expired');
  }
  let p = await participantByEmail(email);
  let profile: Body | null = null;
  if (!p) {
    if (ch.purpose !== 'register') throw new Fail('انتهت صلاحية خطوة التسجيل. ابدأ من جديد.', 400, 'restart');
    // تسجيل جديد لبريد خبير أو منسق جهة: يختار صاحبه وجهته قبل إنشاء حساب مشارك (الرمز يبقى صالحًا لإعادة الطلب)
    if (b.confirm_new !== true) {
      const roles = await otherRoles(email);
      if (roles.length) return { success: true, choose_role: true, roles };
    }
    const pend = ch.pending_profile || {};
    const named = fields || (pend.full_name ? { full_name: pend.full_name, phone: pend.phone || null } : null);
    if (!named) return { success: false, needs_name: true, code: 'needs_name', message: 'تحقّقنا من بريدك. حدّث الصفحة وأكمل اسمك لإنشاء حسابك.' };
    // الجهة الراعية: رمز يكتبه المشارك، أو رابط جهة جاء به، أو نطاق بريده الموثَّق. التسجيل القديم حمل الجهة محسومة
    const r = pend.organization_id ? { org: { id: pend.organization_id }, via: pend.org_via }
      : await sponsorFor({ sponsor_code: b.sponsor_code, org: pend.org }, ctx.ip || email, email);
    profile = {
      ...named, campaign: pend.campaign || null, referrer_host: pend.referrer_host || null,
      ...(r ? { organization_id: r.org.id, org_via: r.via, sponsor_code: (r as any).sponsor_code || null, sponsor_cohort: (r as any).sponsor_cohort || null } : {}),
    };
    // هاتف يحجزه حساب قائم: لا يُنشأ ثانٍ، ويُدل صاحبه على بريده مقنَّعًا. قبل استهلاك الرمز فلا يضيع إن صحح الهاتف
    if (profile.phone) await assertPhoneFree(profile.phone, 'participant');
  }
  // استهلاك ذري: لو سبق استخدامه في طلب موازٍ لا يُحدَّث أي صف
  const { data: used } = await db.from('email_challenges').update({ consumed_at: new Date().toISOString() })
    .eq('id', ch.id).is('consumed_at', null).select('id');
  if (!used?.length) throw new Fail(b.link ? 'استُخدم رابط الدخول هذا من قبل. اطلب رمزًا جديدًا إن احتجت الدخول.' : 'استُخدم هذا الرمز من قبل. اطلب رمزًا جديدًا.', 400, 'used');

  if (!p && profile) {
    const made = await db.from('participants').insert({
      email, full_name: profile.full_name, phone: profile.phone,
      organization_id: profile.organization_id || null,
      org_via: profile.org_via || null, campaign: profile.campaign, referrer_host: profile.referrer_host,
      email_verified_at: new Date().toISOString(), source: profile.organization_id ? 'invite' : 'self',
    }).select('*').single();
    // سباق مع تسجيل آخر بالهاتف نفسه بين الفحص والكتابة: الفهرس الفريد يرده، والرد نفسه لا خطأ خادم
    if (isPhoneConflict(made.error)) throw await phoneConflictFail(profile.phone, 'participant');
    p = must(made);
    await audit('participant', p.id, 'participant.register', 'participants', p.id);
    // أكمل التسجيل بعد إشعار الخصوصية والشروط. تعذّر تسجيلها لا يفشل الحساب المنشأ: تبقى غير مسجلة، فتطلبها شاشة الموافقة
    await recordConsent(p.id).catch((e) => console.error('register consent:', e));
    p = await consumeAtSignup(p, profile);   // رمز رعاية يُستهلك بعد إنشاء الحساب، قبل تثبيت الراعي
    if (p.organization_id) await pinSponsorFor(p.id);   // إعفاء الراعي يُثبَّت لحظة الربط
    // لا مشارك بلا دفعة: دفعة الرمز، أو استقبال جهته، أو المنصة العامة (بعد الاستهلاك: رمز تعذّر فكّ الربط فيُلحق بالمنصة)
    await placeQuietly(p.id, placementSource({ organization_id: p.organization_id, sponsor_code: profile.sponsor_code }), profile.sponsor_cohort || null);
  } else {
    if (p.email !== email) await markAliasVerified(email);
    else if (!p.email_verified_at) await db.from('participants').update({ email_verified_at: new Date().toISOString() }).eq('id', p.id);
    // الموقوف لا يُربط بجهة (كما في Google)، ورفض دخوله بعد إصدار الجلسة كما كان
    if (p.status !== 'suspended') p = await linkOrgOnLogin(p, ch.pending_profile?.org, ctx.ip || email);
  }
  const token = await issueSession(p.id, b.link ? 'email_link' : 'email_code', ctx);
  return { success: true, token, ...(await mePayload(p)) };
}

// ── 3. الدخول بحساب Google ──
// التوقيع يُتحقق منه محليًا بمفاتيح Google العامة (google.ts)، ثم العميل والمُصدر والصلاحية والبريد الموثّق.
// البريد الموجود يُفتح حسابه، والجديد يُنشأ بالاسم من Google ويُكمل ملفه كالمعتاد.
export async function authGoogle(b: Body, ctx: Ctx) {
  const credential = String(b.credential || '');
  if (credential.length < 100) throw new Fail('لم يكتمل الدخول بحساب Google، حاول مرة أخرى');
  const id: any = googleIdentity(await verifyGoogleToken(credential), GOOGLE_CLIENT_ID);
  if (id.error) throw new Fail(id.error, 401, 'google');

  let p = await participantByEmail(id.email);
  if (!p) {
    // حساب جديد: يتأكد صاحبه أنه مشارك (لا خبير ولا منسق جهة) قبل إنشائه، ويضيف رمز جهته إن وُجد
    if (b.confirm_new !== true) return { success: true, confirm_new: true, name: id.name || '', roles: await otherRoles(id.email) };
    // لا فحص هاتف هنا: حساب Google يُنشأ بالاسم والبريد وحدهما ولا هاتف فيه (phone: null)، فلا يحجز رقمًا ولا يصطدم بالفهرس.
    // الهاتف يُضاف لاحقًا من الملف (profileSave)، وهناك يُرد إن كان لحساب قائم آخر
    const r = await sponsorFor(b, ctx.ip || id.email, id.email);
    p = must(await db.from('participants').insert({
      email: id.email, full_name: id.name || id.email.split('@')[0], email_verified_at: new Date().toISOString(),
      campaign: campaignOf(b.campaign), referrer_host: hostOf(b.ref),
      ...(r ? { organization_id: r.org.id, org_via: r.via } : {}),
      source: r ? 'invite' : 'self',
    }).select('*').single());
    await audit('participant', p.id, 'participant.register', 'participants', p.id, null, { via: 'google' });
    await recordConsent(p.id).catch((e) => console.error('register consent:', e));   // كما في التسجيل بالبريد
    p = await consumeAtSignup(p, r);
    if (p.organization_id) await pinSponsorFor(p.id);
    await placeQuietly(p.id, placementSource({ organization_id: p.organization_id, sponsor_code: (r as any)?.sponsor_code }), (r as any)?.sponsor_cohort || null);   // كما في التسجيل بالبريد
  } else {
    if (p.email !== normalizeEmail(id.email)) await markAliasVerified(id.email);
    else if (!p.email_verified_at) await db.from('participants').update({ email_verified_at: new Date().toISOString() }).eq('id', p.id);
    if (p.status !== 'suspended') p = await linkOrgOnLogin(p, b.org, ctx.ip || id.email);
  }
  if (p.status === 'suspended') throw new Fail(`الحساب موقوف. تواصل مع ${CONTACT_EMAIL}.`, 403, 'suspended');
  const token = await issueSession(p.id, 'google', ctx);
  return { success: true, token, ...(await mePayload(p)) };
}

export async function logout(sessionId: string) {
  await db.from('auth_sessions').update({ revoked_at: new Date().toISOString() }).eq('id', sessionId);
  return { success: true };
}

// أجهزة المشارك: الجلسات السارية، وإنهاء غير الحالية
// حساب العرض حساب واحد يدخله المدير ومن أُعطوا روابط تجربة (demo.ts): كل منهم يرى جلسته وحدها ولا ينهي جلسة غيره
export async function sessionsList(p: any, sessionId: string) {
  let q = db.from('auth_sessions').select('id, method, user_agent, created_at, last_seen_at')
    .eq('participant_id', p.id).is('revoked_at', null).gt('expires_at', new Date().toISOString());
  if (p.is_demo) q = q.eq('id', sessionId);
  const { data } = await q.order('last_seen_at', { ascending: false, nullsFirst: false }).limit(20);
  return { success: true, sessions: (data || []).map((x) => ({ ...x, current: x.id === sessionId })) };
}

export async function sessionsRevoke(p: any, b: Body, sessionId: string) {
  if (p.is_demo) return sessionsList(p, sessionId);
  let q = db.from('auth_sessions').update({ revoked_at: new Date().toISOString() }).eq('participant_id', p.id).is('revoked_at', null).neq('id', sessionId);
  if (b.id) q = q.eq('id', String(b.id));
  must(await q);
  return sessionsList(p, sessionId);
}

// ── 3. حالة المشارك كاملة ──
async function activeInstrument(kind = 'baseline') {
  const { data } = await db.from('instruments').select('*').eq('kind', kind).eq('active', true)
    .order('version', { ascending: false }).limit(1).maybeSingle();
  return data;
}

// أداة القياس المبدئي لهذا المشارك: من بدأ أو سلّم يبقى على أداته ولو فُعّلت بعدها أحدث، فلا تضيع إجاباته ولا يُفتح له قياس ثانٍ.
// ومن لم يبدأ، أو أُلغي قياسه بطلب إعادة، يأخذ المفعّلة. تعذّر القراءة يوقف الفتح ولا ينشئ قياسًا على أداة أخرى
async function baselineInstrumentFor(participantId: string) {
  const own = must(await db.from('assessments').select('id, instruments!inner(*)').eq('participant_id', participantId).eq('instruments.kind', 'baseline')
    .neq('status', 'void').order('started_at', { ascending: false }).limit(1).maybeSingle()) as any;
  return own?.instruments || await activeInstrument('baseline');
}

// آخر قياس مبدئي أرسله المشارك، بأداته وصيغته
/** اقتراح أضعف جدارتين فوق حقل خطة التطوير (تقرير خبراء الوثيقة، المرحلة 5، doc-loop.js devPlanHint): من نتائج آخر قياس مبدئي.
 *  نصه بلا أرقام، والمشارك يكتب خطته بنفسه. تعذّر القراءة أو غياب القياس: null بلا سطر */
export async function devPlanHintFor(participantId: string) {
  try {
    const base = await lastBaseline(participantId);
    if (!base?.id) return null;
    const rows = must(await db.from('assessment_results').select('dimension, knowledge_pct, skill_pct, behavior_pct').eq('assessment_id', base.id)) as any[] ?? [];
    const num = (x: unknown) => (x == null ? null : Number(x));
    return devPlanHint(Object.fromEntries(rows.map((r) => [r.dimension, { knowledge: num(r.knowledge_pct), skill: num(r.skill_pct), behavior: num(r.behavior_pct) }])));
  } catch (e) {
    console.error('dev plan hint:', (e as Error)?.message || e);
    return null;
  }
}
export async function lastBaseline(participantId: string) {
  const { data } = await db.from('assessments').select('id, form, instrument_id, instruments!inner(key, kind)')
    .eq('participant_id', participantId).eq('status', 'submitted').eq('instruments.kind', 'baseline')
    .order('submitted_at', { ascending: false }).limit(1).maybeSingle();
  return data as any;
}

// الأداة البعدية التي تقابل قياس المشارك المبدئي (pairs_with)، فمن بدأ على
// v3 يُختم بـ post-v1 ومن بدأ على v4 بـ post-v2، وإلا أداة بعدية عامة (بلا
// pairs_with). أداة مقرونة بمبدئي آخر لا تُعطى أبدًا، فنتائجها لا تُقارن
// (حارس الإقران pairComparable)؛ وأحدث أداة لمن لا مبدئي له بعد.
export async function postInstrumentFor(participantId: string) {
  const [{ data: posts }, base] = await Promise.all([
    db.from('instruments').select('*').eq('kind', 'post').eq('active', true).order('version', { ascending: false }),
    lastBaseline(participantId),
  ]);
  const list = posts || [];
  const key = base?.instruments?.key;
  if (!key) return list[0] || null;
  return list.find((i: any) => i.pairs_with === key) || list.find((i: any) => !i.pairs_with) || null;
}

// audience 'participant' (الافتراضي): مستوى واحد ملخص دون تفصيل الأبعاد.
// audience 'admin': التفصيل الكامل لكل بُعد.
// هوية المسار: للمشارك اسمه ووصفه فقط، وللإدارة الرمز ومحور الأولوية أيضًا.
const TRACK_FIELDS = 'key, title_ar, summary_ar, focus_ar, journey_ar, priority_dimension';
// المشروع التطبيقي لا يُكتب لكل مسار: يُشتق من فصول وثيقة المبادرة نفسها
// requirements: بنود رحلته الفعلية (نسخة دفعته)، فتعد البطاقة ما فيها وحده (cardOnJourney)
async function trackFor(p: any, levels: Record<string, string>, scope: string | null = null, requirements: any[] | null = null) {
  const key = trackKey(levels);
  if (!key) return null;
  const [{ data }, models] = await Promise.all([
    db.from('tracks').select(TRACK_FIELDS).eq('key', key).maybeSingle(),
    db.from('learning_models').select('id, key, dimension, min_level, active, scopes, capstone_sort, title_ar, fields').not('capstone_sort', 'is', null),
  ]);
  const t: any = data || { key };
  const priority = await participantPriority(p.id, levels, t.priority_dimension || null);
  // زمن الوثيقة من حقولها الظاهرة (docMinutes) بمستويات المحتوى، كما يجمعه خط الوثيقة، فيقول الموضعان رقمًا واحدًا
  const st = await approvedState(p).catch(() => null);
  // وإعداد البرنامج (closing_for) يُقرأ لمن في مستوياته غير التأسيسي وحده: التأسيسي يؤجَّل له الختاميان في كل إعداد
  const cfg = [levels, st?.levels || {}].some((l) => Object.values(l).some((x) => x !== 'beginner')) ? await capstoneSettingsOf(p) : null;
  const minutes = st ? docMinutes(models.data || [], st.levels, scope, priority, st.since, await programEndOf(p, st.since), Date.now(), cfg) : null;
  const base = cardOnJourney(trackManifest(key, priority).card, requirements);
  return {
    ...t, priority_dimension: priority, profile: await profileFor(levels, priority), strengths: strengthsLine(levels, priority),
    // بطاقة المسار من مصدرها الواحد (track-manifest.js)، وزمن الوثيقة من حقولها
    card: base && minutes != null ? { ...base, support: { ...base.support, minutes } } : base,
    project: trackProject(models.data || [], levels, scope, priority, null, cfg)?.text || null,
  };
}
// من طُلبت إعادة قياسه ورحلته مفتوحة بمستوى مبدئي: قياسه ملغى، ومحور أولويته يبقى من القياس الذي فُتحت به رحلته حتى
// يسلّم الجديد، فلا تتبدل حقول نماذجه وهو يكتب فيها
async function provisionalBaseline(participantId: string): Promise<{ id: string } | null> {
  const { data } = await db.from('placements').select('assessment_id, source, approved_at').eq('participant_id', participantId);
  const list = Array.isArray(data) ? data as any[] : [];
  // ومن ثبت مستواه والإعادة قائمة كذلك: صفوف الإثبات لمن فُتحت رحلته بمستوى مبدئي وحده
  const row = list.find((x) => x.source === 'provisional' && !x.approved_at && x.assessment_id)
    || (list.some((x) => x.assessment_id) && (await levelProofs().then((m) => m.proofRows([participantId])).catch(() => ({} as Record<string, any[]>)))[participantId]?.length
      ? list.find((x) => x.assessment_id) : null);
  return row ? { id: row.assessment_id } : null;
}
// المؤشرات المركّبة من آخر قياس مبدئي مُرسل، لكسر التعادل في محور الأولوية
export async function baselineComposites(participantId: string) {
  const base = await lastBaseline(participantId) || await provisionalBaseline(participantId);
  if (!base) return null;
  const { data } = await db.from('assessment_results').select('dimension, composite_pct').eq('assessment_id', base.id);
  const out = Object.fromEntries((data || []).filter((r: any) => r.composite_pct != null).map((r: any) => [r.dimension, Number(r.composite_pct)]));
  return Object.keys(out).length ? out : null;
}
// محور الأولوية في مسار المشارك: الأضعف مستوى، والتعادل بمؤشراته الفعلية،
// وافتراض المسار (tracks.priority_dimension) حين تغيب المؤشرات.
// يفتح حقول التعمق في نماذجه ويحدد مشروع المسار ووزن المعيار.
export async function participantPriority(participantId: string, levels: Record<string, string>, fallback?: string | null) {
  const key = trackKey(levels);
  if (!key) return null;
  let def = fallback;
  if (def === undefined) {
    const { data } = await db.from('tracks').select('priority_dimension').eq('key', key).maybeSingle();
    def = (data as any)?.priority_dimension || null;
  }
  return priorityFor(levels, await baselineComposites(participantId), def);
}
// المشارك يرى ملف التعريف (العنوان والوصف والرحلة) وسطر أقوى أطره؛ والإدارة
// ترى فوقها عنوان المسار الداخلي ورمزه
const trackView = (t: any, audience: 'participant' | 'admin') => !t ? null : {
  ...(audience === 'admin' ? { key: t.key, priority_dimension: t.priority_dimension || null, track_title: t.title_ar || null, profile_key: t.profile?.key || null } : {}),
  title: t.profile?.title_ar || t.title_ar || null, summary: t.profile?.summary_ar || t.summary_ar || null,
  strengths: t.strengths || null, focus: t.focus_ar || null,
  project: t.project || null, journey: t.profile?.journey_ar || t.journey_ar || null,
  // البطاقة للمشارك بلا اسم المسار الداخلي (يرى عنوان ملف تعريفه)
  card: !t.card ? null : audience === 'admin' ? t.card : { ...t.card, identity: { ...t.card.identity, name: null } },
};

// الرحلة ونسبة التقدم من مصدر واحد: يستعملها المشارك والإدارة ومنسق الجهة، فلا يرى أحدهم رقمًا غير الآخر
// مصادر التقييم المستمر من جداولها: اختبارات الكتاب، والنماذج المقيَّمة، وتقييم الخبراء، والمعالم بمعيارها، والمختبر
// finalEval: قواعد التقييم السارية على المشارك (journeyDefinition().final_eval)، من نسخة دفعته لا من مسودة البرنامج
// since: من أنهى برنامجًا آخر لا يدخل تقييمه المستمر ما قُيّم به فيه (program-since.ts). والاختبارات التي لا تُعاد تبقى معه
async function continuousFor(participantId: string, milestones: any[], finalEval: any, since: string | null = null) {
  const [hb, subs, rt, lb, kt, pa] = await Promise.all([
    db.from('handbook_progress').select('quiz_score, quiz_total, completed_at, handbook_modules(title_ar)').eq('participant_id', participantId),
    db.from('model_submissions').select('*, learning_models(title_ar)').eq('participant_id', participantId).not('rating', 'is', null),
    db.from('expert_ratings').select('overall, comment, created_at, session_id, request_id').eq('participant_id', participantId).eq('direction', 'to_participant'),
    db.from('lab_attempts').select('item_id, pct, finished_at, lab_items(title_ar)').eq('participant_id', participantId).not('finished_at', 'is', null),
    katonEvents(participantId),
    // إسهامه في طلبات زملائه كما أكّده الخبير أو صحّحه (المرحلة 8)
    db.from('peer_answers').select('status, confirmed_at, updated_at').eq('author_id', participantId).in('status', ['confirmed', 'corrected']),
  ]);
  const fc = finalConfig(finalEval ?? null);
  return continuousAssessment({
    quizzes: (hb.data || []).map((q: any) => ({ ...q, title: q.handbook_modules?.title_ar })),
    models: (subs.data || []).filter((m: any) => ofProgram(m.reviewed_at || m.updated_at, since)).map((m: any) => ({ ...m, title: m.learning_models?.title_ar })),
    ratings: (rt.data || []).filter((r: any) => ofProgram(r.created_at, since)).map((r: any) => ({ ...r, label: r.session_id ? 'جلسة توجيه' : 'استشارة' })),
    milestones: milestones.filter((m: any) => m.done),
    lab: (lb.data || []).filter((a: any) => ofProgram(a.finished_at, since)).map((a: any) => ({ ...a, title: a.lab_items?.title_ar })),
    katon: kt,
    peer: (pa.data || []).filter((a: any) => ofProgram(a.confirmed_at || a.updated_at, since)),
    weights: fc.sources, min_events: fc.min_events, min_quiz_items: fc.min_quiz_items,
  });
}

// lite: لوحة الجهة تحسب رحلة كل مشارك عند كل فتح (org-15)، ولا تأخذ منها المجموعة ولا التقييم المستمر،
// فيُتركان (نحو عشرة استعلامات لكل مشارك) والرحلة والتقدم والمعالم كما هي بلا فرق
// cohort: رحلته على دفعته بخطة لم تُحفظ بعد (معاينة admin.cohort-plan حين تعود مرحلة موقوفة)، لا يُقرأ بها غير ذلك
// sessions: معاينة أثر تغيير وسم ورشة وحدها (countingImpact في activities.ts): الرحلة كما ستكون بجلسات معدّلة، بلا كتابة
export async function journeyFor(p: any, { lite = false, cohort = null, sessions = null, defs = null }: { lite?: boolean; cohort?: any; sessions?: ((rows: any[]) => any[]) | null; defs?: DefMemo | null } = {}) {
  const [placements, whole, progress, assessments, reports, ovr, msRecs, initiative, rated, finals, reviews, dueExt] = await Promise.all([
    db.from('placements').select(`${PLACEMENT_COLS}, admin_note`).eq('participant_id', p.id),
    // defs: تعريف مشترك لأعضاء الدفعة في طلب القائمة (sharedDefinition، N2)، وإلا التعريف لهذا المشارك كما كان
    defs && !cohort ? sharedDefinition(p, defs) : journeyDefinition(p, cohort),
    db.from('participant_requirements').select('*').eq('participant_id', p.id),
    db.from('assessments').select('id, status, submitted_at, instruments(kind)').eq('participant_id', p.id),
    db.from('reports').select('id, issued_at').eq('participant_id', p.id).not('issued_at', 'is', null),
    db.from('participant_stage_overrides').select('program_id, stage_key, action').eq('participant_id', p.id),
    db.from('participant_milestones').select('milestone_id, done_at, due_override, note, scores').eq('participant_id', p.id),
    initiativeFor(p.id),
    // E-360 يحتاج الصلة والصلاحية والمنتظر لا المقدَّم وحده (postRatedState)، وT-360 من المقدَّم القبلي كما كان
    db.from('raters').select('phase, status, relation, expires_at, invited_at').eq('participant_id', p.id).in('phase', ['pre', 'post']).neq('status', 'revoked'),
    // التقييم الختامي مصدر بندين: «استلام التقرير النهائي» في الرحلة، والنتيجة التي تظهر للمشارك بعد اعتمادها
    db.from('final_evaluations').select('program_id, score, decision, status, decided_at, adjust, snapshot').eq('participant_id', p.id),
    // مراجعة اليوم 180 في متابعة المبادرة: مصدر «قراءة الأثر بعد ستة أشهر» (R-6M)
    db.from('capstone_updates').select('checkpoint, verify_status').eq('participant_id', p.id).eq('checkpoint', 'd180'),
    // تمديد موعد مرحلة لهذا المشارك (20261215100000): غياب الجدول أو تعذّره يُقرأ «لا تمديد» فالحساب كما كان
    db.from(DUE_EXT_TABLE).select('program_id, stage_key, requirement_code, due_until').eq('participant_id', p.id),
  ]);
  const pl = placements.data || [];
  // سبرنتات المشارك نفسه: ما لا يتلقاه ينطوي محتواه فيما يتلقاه (برنامج بلا سبرنتات كما هو)
  const def = await personalDefinition(p, whole, { placements: pl, overrides: ovr.data || [] });
  const fe = (finals.data || []).find((r: any) => r.program_id === def.program_id) || null;
  // opened: فُتحت رحلته (معتمد أو مبدئي)، ومنه كل بوابة. وapproved: مستوياته مثبتة، ومنه كل ما يقول «معتمد»
  const { levels, approved, opened, provisional, since: levelSince } = approvalOf(pl);
  const submitted = (kind: string) => (assessments.data || []).some((a: any) => a.status === 'submitted' && a.instruments?.kind === kind);
  // من أنهى برنامجًا آخر: قياسه البعدي وتقدير مديره لبرنامجه الحالي وحده (program-since.ts). غيره بلا قراءة زائدة
  const since = (finals.data || []).some((r: any) => r.status === 'approved' && r.decision !== 'extend' && r.program_id !== def.program_id) ? await programSinceOf(p.id) : null;
  const raters = (rated.data || []).filter((r: any) => ofProgram(r.invited_at, since));
  const post360 = postRatedState(raters, { minOthers: (await appSettings()).feedback360.min_others, finalApproved: fe?.status === 'approved' });
  // ثبت مستواه وطلب إعادة قياسه قائم: من فُتحت رحلته بمستوى مبدئي (له صفوف إثبات) لا تقفلها الإعادة بعد التثبيت
  const kept = approved && !submitted('baseline') && ['placed', 'enrolled', 'completed'].includes(p.status)
    && !!(await levelProofs().then((m) => m.proofRows([p.id])).catch(() => ({} as Record<string, any[]>)))[p.id]?.length;
  const state = {
    profileCompleted: !!p.profile_completed_at,
    hasCv: !!p.cv_path,
    // المبدئي قاس لا محالة: إعادة قياسه تلغي القياس ولا تقفل رحلته المفتوحة
    baselineSubmitted: submitted('baseline') || provisional || kept,
    placementApproved: opened,
    postSubmitted: (assessments.data || []).some((a: any) => a.status === 'submitted' && a.instruments?.kind === 'post' && ofProgram(a.submitted_at, since)),
    // التقرير النهائي يُستلم حين يُعتمد التقييم الختامي فتظهر نتيجته المفصلة (وتعود عند إعادة فتحه)، أو بتقرير صادر في جدوله
    reportIssued: (reports.data || []).length > 0 || fe?.status === 'approved',
    initiativeNamed: !!initiative,
    preRated: raters.some((r: any) => r.phase === 'pre' && r.status === 'submitted'),
    // دعوة لم يرسلها بعد أو انقضت مهلتها بيده، وما أُرسل ينتظر صاحبه: يقرؤها التذكير (item.asks)
    asks: { 'T-360': raterToInvite(raters, 'pre'), 'E-360': raterToInvite(raters, 'post') },
    // «ذاتي فقط» لمن لا مدير له (تصور المرحلة 3، القرار 3): يكمل T-360 بلا حبس، ويوسم به تقريره
    selfOnly: p.no_manager === 'self',
    postRated: post360.done,
    postRatedFewer: post360.fewer,
    // «عرض المشروع أمام لجنة التقييم» (E-PRES): اعتماد التقييم الختامي لبرنامجه، لا مسودته ولا ما ينتظر الاعتماد
    finalApproved: fe?.status === 'approved',
    review180: (reviews.data || []).length > 0,
    review180Verified: (reviews.data || []).some((u: any) => u.verify_status === 'confirmed'),
  };
  const prog = Object.fromEntries((progress.data || []).map((r: any) => [r.requirement_id, r]));
  // المحتوى بمستوى الدفعة الموحد إن كانت متجانسة، وإلا بمستوى المشارك؛ القياس والمسار يبقيان من قياسه
  const content = contentLevels(levels, def.cohort) as Record<string, string>;
  const activity = await evidenceFor(p, def.requirements, content, opened, def.cohort?.id || null, sessions, cardGateOf(def.cohort));
  // تدخل الأدمن في مراحل برنامج المشارك الحالي فقط، وبداية دفعته لشروط الفتح الزمنية
  const overrides = Object.fromEntries((ovr.data || []).filter((o: any) => o.program_id === def.program_id).map((o: any) => [o.stage_key, o.action]));
  const modes = def.cohort?.stage_modes || {};
  // الخدمة بشرط «أي من» (الاستشارة خدمة): إشاراتها تُقرأ لبرنامج فيه هذه الخدمة وحده، فالنسخ القديمة بلا استعلام زائد
  const signals = await serviceSignals(p, def.stages);
  // محور الدفعة (focus.js): يُطبَّق قبل الحل لأن القفل يُحسب داخله، وبلا محور المراحل نفسها
  const focus = focusOf(def.cohort);
  // تاريخ فتح كل سبرنت من خطة الدفعة المشتركة (لا من يوم انضمام المشارك): الأيام الحية مواعيد للجميع
  const opens = sprintOpens(whole.stages, def.cohort);
  const own = buildJourney({ stages: focusStages(def.stages.map((s: any) => ({ ...s, work_mode: workModeOf(s, modes, def.requirements), ...(opens[s.key] ? { opens_on: opens[s.key] } : {}) })), def.requirements, focus), requirements: def.requirements, progress: prog, levels: content, state, activity, overrides, cohortStart: def.cohort?.starts_on || null, detail: true, signals: signals as any });
  const built = provisional ? provisionalApproval(own, levelSince) : own;
  // لحظة الفتح تُسجَّل مرة ومعها بريد واحد؛ المعاينة (دفعة بخطة لم تُحفظ، أو جلسات معدلة) لا تكتب
  if (signals && !cohort && !sessions) await recordServiceUnlocks(p, built, signals, def.program_id || null);
  // المسار المستمر (T1): نافذته من خطة الدفعة نفسها (trackWindows)، لشريط «يسير معك طوال الرحلة». برنامج بلا مسار لا يتغير
  // الدفعة كما يعيشها هذا المشارك (personalCohort): من انضم بعد بدايتها تبدأ نوافذه ومعالمه من يوم انضمامه، فلا يرى نفسه متأخرًا
  // في يومه الأول (تقييم سفراء C2). شروط الفتح الزمنية (cohortStart) تبقى على الدفعة لأنها مواعيد مشتركة
  // الحساب التجريبي يعيش الدفعة من بدايتها كعضو انضم في موعده، فلا تنزاح تواريخه بتاريخ إنشائه (تحقق المطابقة 2026-11-30)
  const myCohort = personalCohort(def.cohort || {}, p.is_demo ? null : (p.joined_at || p.created_at || null));
  const tw = trackWindows(whole.stages, myCohort);
  // نافذة كل مرحلة للمشارك (جولة المشارك 2026-11-19، البند 10): من خطة الدفعة نفسها (stageWindows، أي cohortPlan) التي تقرؤها
  // خريطة الإدارة والمعالم، فلا تاريخ ثانٍ. الدفعة المفتوحة أو بلا بداية بلا نوافذ فلا يُعرض شيء. المسار المستمر نافذته في track
  const sw: Record<string, any> = myCohort?.starts_on && !myCohort?.is_default ? (participantWindows(whole.stages, def.cohort, myCohort) as Record<string, any>) : {};
  const ext = stageExtensions(dueExt?.error ? [] : dueExt?.data || [], def.program_id || null) as Record<string, string>;
  const journey = built
    .map((s: any) => (tw[s.key] ? { ...s, track: tw[s.key] } : sw[s.key] && s.lane !== 'service' ? { ...s, window: sw[s.key] } : s))
    // الموعد الممدّد لهذا المشارك على بند مرحلته، فتقرؤه خريطة الرحلة (effectiveDue) ولا يُقرأ مرتين
    .map((s: any) => (ext[s.key] ? { ...s, due_ext: ext[s.key] } : s));
  // مراحل أوقفتها الإدارة لدفعته بعد أن عمل فيها (له صف محفوظ في بند منها): تُسمّى له بسطر، فلا تختفي بلا تفسير.
  // من لم يعمل فيها لا يراها أصلًا كما كان (R2b). ما أنجزه محفوظ ويعود إن أُعيد تشغيلها
  const touched = new Set((progress.data || []).map((r: any) => r.requirement_id));
  const offKeys = new Set(((def as any).requirements_off || []).filter((r: any) => touched.has(r.id)).map((r: any) => r.stage_key));
  const stagesOff = (def.stages_off || []).filter((s: any) => offKeys.has(s.key)).map((s: any) => ({ key: s.key, title_ar: s.title_ar, phase: s.phase || null }));
  // المعالم: استحقاقها من جدول الدفعة أو نافذة مرحلتها، واكتمالها من مراحل الرحلة نفسها أو باعتماد يدوي
  const charterAct: any = (Object.values(activity || {}) as any[]).find((a: any) => a?.type === 'model' && a?.model_key === CHARTER_KEY) || null;
  // هل ينتظر تقديم الوثيقة اعتماد البطاقة في هذه الدفعة؟ من القاعدة نفسها (cardGate): في with_document لا ينتظر، فلا إنصاف لمعلم الوثيقة
  const docWaits = !cardGate('submitted', cardGateOf(def.cohort)).ok;
  // معلم سبرنت لا يتلقاه المشارك لا يسري عليه، فلا يُحسب متأخرًا فيه
  const sprintsOff = new Set((whole.stages || []).filter((s: any) => isSprint(s) && !built.some((b: any) => b.key === s.key)).map((s: any) => s.key));
  const milestones = milestoneStatuses(sprintsOff.size ? (def.milestones || []).filter((m: any) => !sprintsOff.has(m.stage_key)) : def.milestones || [], {
    stagesDone: new Set(journey.filter((s: any) => s.status === 'done').map((s: any) => s.key)),
    records: Object.fromEntries((msRecs.data || []).map((r: any) => [r.milestone_id, r])),
    cohort: myCohort,
    // ما لم يُكتب له جدول يُؤرَّخ بنافذة مرحلته المحسوبة من بداية الدفعة (R0): المصدر نفسه الذي تعرضه الخريطة
    stages: whole.stages,
    // البطاقة بانتظار المراجع: معلم الوثيقة ومرحلة البطاقة لا يُحسبان متأخرين (cardWaitStages)
    // وسبرنت سلّم المشارك ما عليه فيه: معلمه بانتظار غيره لا متأخر، بالقاعدة التي يحكم بها ملفه في الإدارة (handedIn)
    handed: new Set(journey.filter((s: any) => s.sprint && s.status === 'active' && handedIn(s)).map((s: any) => s.key)),
    waiting: cardWaitStages(def.requirements, charterAct?.status || null, docWaits),
    // وبعد القرار: أيام الانتظار تُضاف إلى موعد تلك المعالم (cardReviewGrace) فلا تُحسب تأخرًا على المشارك
    grace: cardReviewGrace(def.requirements, charterAct, docWaits),
    // تمديد مراحله (participant_due_extensions): نهاية المرحلة الممددة تؤرخ معالمها، فلا يُعد متأخرًا ولا عالقًا ولا يصله بريد التأخر
    ext,
  });
  const [group, continuous] = lite ? [null, null] : await Promise.all([
    groupOf(p.id, def.cohort?.id || null), continuousFor(p.id, milestones, def.final_eval, since),
  ]);
  // التقييم الختامي يظهر للمشارك بعد اعتماده فقط، مع ملاحظات الخبير له (ما ينقصه وكيف يستكمله)
  const final = fe?.status === 'approved'
    ? { score: fe.score, decision: fe.decision, decision_ar: (FINAL_DECISION_AR as Record<string, string>)[fe.decision], decided_at: fe.decided_at, notes: fe.adjust?.notes_to_participant || null,
      // تفصيل المكوّنات من لقطة الحساب المعتمدة (finalBreakdown): درجته هو في كل مكوّن، بلا ما هو داخلي
      detail: finalBreakdown(fe.snapshot) } : null;
  // متى أنهى القياس المبدئي: منه موعد اعتماد المسار المعلن (يوما عمل، D04)
  const baselineAt = (assessments.data || []).filter((a: any) => a.status === 'submitted' && a.instruments?.kind === 'baseline').map((a: any) => a.submitted_at).filter(Boolean).sort().at(-1) || null;
  return { pl, levels, approved, opened, provisional, kept, def, plan_stages: whole.stages, journey, progress: journeyProgress(journey), milestones, milestone_summary: milestoneSummary(milestones), group, continuous, final, baselineAt, initiative: !!initiative, stagesOff, focus: focusView(journey, focus), fe };
}

// ── موجز المشارك لقوائم الخبير («مشاركوك» وصندوقه، ملاحظة الخبير N2) ──
// القائمة تقرأ من رحلة كل مشارك المرحلة والتقدم والمعالم والمؤشر المستمر والمستويات ودفعته وحدها. كانت تبني له حمولة رئيسيته
// كاملة (mePayload: الشبكة كلها grid_cells، ومفاتيح الدخول، والجهة، والدفع والرعاية، والمعادلة، والرؤية، والمسار وسجله،
// والمفاتيح) لكل مشارك حتى ستين، فيبلغ الطلب حد المعالج أو مهلة العميل. المصدر هنا journeyFor نفسه الذي تبني منه mePayload
// هذه الحقول، فلا تختلف القيم (xp_perf_test يطابقهما)
type Journey = Awaited<ReturnType<typeof journeyFor>>;
export function rosterFields(j: Journey) {
  return {
    profile: !j.pl.length ? null : { approved: j.approved, opened: j.opened, provisional: j.provisional, dimensions: j.pl.map((x: any) => ({ dimension: x.dimension, level: x.level, approved: !!x.approved_at })) },
    program: { id: j.def.program_id, cohort: j.def.cohort },
    journey: j.journey, progress: j.progress, milestones: j.milestones, milestone_summary: j.milestone_summary, continuous: j.continuous,
  };
}
export async function rosterPayload(p: any, defs: DefMemo | null = null) { return rosterFields(await journeyFor(p, { defs })); }

// opts.checklist: قائمة «طريقك إلى الشهادة» تقرأ صف الوثيقة وإعدادها (قراءتان)؛ القوائم متعددة المشاركين تطفئها فلا يزيد استعلامها لكل مشارك
// حقائق القائمة من المصادر المحمّلة نفسها: الرحلة (trainingFacts) والتقييم الختامي (fe) والمعادلة (configForFormula)،
// وصف الوثيقة وإعدادها (capstoneSettingsOf) لدرجتها وحقوقها. المكوّن في الصيغة 1 بقيمته المحتسبة فقط: المؤشر المستمر،
// أو لقطة التقييم المعتمد، وما سواها «لم يُحتسب بعد»
// pre: ما حمّلته القوائم مجمّعًا (passTallyMany) فلا يُقرأ لكل مشارك: { cap, docCfg }
async function passChecklistOf(p: any, def: any, journey: any[], fe: any, fc: any, continuous: any, pre: { cap?: any; docCfg?: any } | null = null) {
  if (fc === undefined) fc = finalConfig(def.final_eval ?? null);
  const formula = passFormulaOf(def.cohort);
  const docEnabled = journey.some((s: any) => (s?.items || []).some((r: any) => r?.kind === 'capstone'));
  const [cap, docCfg]: [any, any] = pre ? [docEnabled ? pre.cap ?? null : null, formula === 2 && docEnabled ? pre.docCfg ?? null : null] : await Promise.all([
    docEnabled ? db.from('capstones').select('status, score, scores, reviewed_at, doc_options').eq('participant_id', p.id).maybeSingle().then((r: any) => r.data || null) : Promise.resolve(null),
    formula === 2 && docEnabled ? capstoneSettingsOf(p).catch(() => null) : Promise.resolve(null),
  ]);
  const frozen = !!fe && ['pending', 'approved'].includes(fe.status) && !!fe.snapshot;
  const snap = fe?.status === 'approved' ? finalBreakdown(fe.snapshot) : null;
  const weights = configForFormula(fc, formula).weights || {};
  const components = Object.entries(weights).map(([key, w]) => {
    const s = snap?.components?.find((c: any) => c.key === key);
    const value = s ? s.value : key === 'continuous' ? (continuous?.index ?? null) : null;
    return { key, label: (FINAL_COMPONENT_AR as Record<string, string>)[key] || key, weight: Number(w) || 0, value };
  });
  // حد المعيار (P-04): من صف الوثيقة نفسه (القرار الرسمي) بالمعيار النافذ، خلف علم الدفعة
  const floor = passFloorOf(def.cohort);
  const lv = floor ? rubricMinLevel(cap?.scores, docCfg?.rubric ?? null) : { min_level: null, floor: [] as { title: string }[] };
  if (floor && cap?.score != null && lv.min_level == null) console.error('pass floor: min_level null with score');
  return passChecklist({
    formula, days: cohortDays(def.cohort), training: trainingFacts(journey),
    document: { enabled: docEnabled, status: cap?.status || null, score: cap?.score ?? null, threshold: docCfg?.doc_threshold ?? null,
      floor, min_level: lv.min_level, floor_titles: lv.floor.map((x) => x.title) },
    final: fe, components, pass_cut: fc?.thresholds?.pass ?? null,
    cap, review: cap?.doc_options?.review, docCfg, today: new Date().toISOString().slice(0, 10), finalFrozen: frozen,
  });
}

// سطر الوثيقة في «ملخصك» (توحيد التقدم، المرحلة 4): المرحلة من capstoneStage، والفصول تُعدّ ما دامت الوثيقة تُكتب،
// والدرجة بعد التقييم وحدها. لا حساب جديد ولا تخزين
async function docSummaryOf(p: any, journey: any[]) {
  if (!journey.some((s: any) => (s?.items || []).some((r: any) => r?.kind === 'capstone'))) return null;
  const cap: any = (await db.from('capstones').select('status, score, sponsor_status, doc_options').eq('participant_id', p.id).maybeSingle()).data || null;
  const stage = capstoneStage(cap || { status: 'draft' }, stageCtxOf(cap));
  const writing = !cap || ['draft', 'returned'].includes(cap.status);
  const chapters = writing ? await import('./capstone.ts').then((X) => X.chapterTallyOf(p)).catch(() => null) : null;
  const scored = cap && ['accepted', 'approved'].includes(cap.status) && cap.score != null;
  return { ...docLineAr({ chapters, step: stage.step, score: scored ? cap.score : null }), chapters, status: cap?.status || 'draft' };
}

// القراءة المتطابقة داخل الحمولة مرة واحدة (withSharedReads): دفعة المشارك وبرنامجه كانا يُقرآن سبع مرات في فتح واحد
export const mePayload = (p: any, audience: 'participant' | 'admin' = 'participant', opts: { checklist?: boolean } = {}) => withSharedReads(() => buildMe(p, audience, opts));
async function buildMe(p: any, audience: 'participant' | 'admin', opts: { checklist?: boolean }) {
  const [{ pl, levels, approved, opened, provisional, kept, def, journey, progress, milestones, milestone_summary, group, continuous, final, baselineAt, initiative, stagesOff, focus, fe }, passkeys, cells, org, payAccess, adv] = await Promise.all([
    journeyFor(p),
    db.from('passkeys').select('id', { count: 'exact', head: true }).eq('participant_id', p.id),
    db.from('grid_cells').select('dimension, level, description_ar, path_title_ar'),
    // هوية الجهة: من جهة المشارك، ولحساب الدفعة التجريبي من جهة دفعته بلا ربطه بها (brandOrgId)
    brandOrgId(p).then((orgId) => (orgId
      ? db.from('organizations').select('name, short_name, color, status, updated_at, has_logo').eq('id', orgId).maybeSingle().then((r: any) => r.data)
      : null)),
    accessOf(p),
    // «مستشارك» (تصور ربط الخبراء بالجهة، المرحلة 2): المستشار الفعلي من advisorOf نفسه الذي يقرر من يقيّمه (خبير مجموعته
    // ثم مستشار دفعته). الاسم وحده بلا بريد، وتعذّر القراءة يخفي السطر ولا يُسقط الرحلة
    // تعذّر القراءة undefined لا null: يخفي السطر كما كان، ولا يُحسب «بلا مراجع» (reviewerState)
    audience === 'participant' ? advisorOf(p).catch(() => undefined) : Promise.resolve(undefined),
  ]);
  const own = audience === 'participant';
  const withList = opts.checklist !== false;
  // ما يراه المشارك من دفعته (visibility.js): تعذّر القراءة يعيد الافتراضي ولا يُسقط الرحلة
  const vis: Record<string, boolean> = await visibilityOfCohort(def.cohort?.id || null).catch(() => resolveVisibility(null, null));
  // «كيف تُقيَّم» (D06 وD07): معادلة برنامج المشارك كما تُطبَّق، بلا مفاتيح
  const finalEval = def.final_eval ?? null;
  const fc: any = finalConfig(finalEval);
  const cellOf = (d: string, l: string) => (cells.data || []).find((c: any) => c.dimension === d && c.level === l);
  // أجزاء لا يعتمد بعضها على بعض: تُقرأ معًا لا بالتتابع، فزمنها زمن أطولها. تعذّر كل جزء كما كان: ما له بديل يعود ببديله
  const [trackRow, history, passList, docSummary, doors, notices, nudge, coachStep, guidance, feats, levelProof, retake, opening, attendance] = await Promise.all([
    trackFor(p, levels, p.work_scope || null, def.requirements || null),
    // سجل المسار وسطر التطور (track-history.ts): يراه المشارك والمستشار، وتعذّره يعيد قائمة فارغة
    pl.length ? trackHistory(p.id).catch(() => []) : [],
    withList && (audience === 'admin' || vis.par_pass_checklist !== false)
      ? passChecklistOf(p, def, journey, fe, fc, continuous).catch((e) => { console.error('passChecklist', (e as Error)?.message); return null; }) : null,
    withList && own && opened
      ? docSummaryOf(p, journey).catch((e) => { console.error('docSummary', (e as Error)?.message); return null; }) : null,
    own && !p.is_demo ? rolesOf(p.email) : [],
    own ? noticesFor(p.id) : [],
    own ? bannerFor(p.id) : null,
    own && opened ? import('./coach-thread.ts').then((m) => m.stepFor(p.id)).catch(() => null) : null,
    own && opened ? Promise.all([guidanceFor(p.id, !!initiative), guidanceAi()]).then(([g, ai]) => g && { ...g, ai }) : null,
    features(),
    // دليل إثبات المستوى (level-proofs.ts) لمن فُتحت رحلته بلا اعتماد أو له دليل قائم. تعذّره لا يُسقط الرحلة
    own && opened ? levelProofs().then((m) => m.proofSummary(p, journey, { provisional })).catch((e) => { console.error('level proof:', (e as Error)?.message || e); return null; }) : null,
    // طلب إعادة القياس لمن رحلته مفتوحة بمستوى مبدئي: لا تعيده بوابة القياس إلى شاشته، فيُقال له هنا
    own && (provisional || kept) && !baselineAt ? retakeNotice(p.id, null, true).catch(() => null) : null,
    // من لم يسلّم قياسه بعد: أتفتح رحلته فور تسليمه؟ بها تقول شاشاته ما سيقع (opensProvisional)
    own && !p.is_demo && !pl.length && p.status !== 'pending_approval' ? levelProofs().then((m) => m.openingMode()).catch(() => null) : null,
    // لا خطوة بيده وحضوره لم يُسجَّل: ما طلبه من فريق البرنامج (attendance-care.ts). لا يُقرأ شيء لمن ليس كذلك
    own && opened && !p.is_demo ? import('./attendance-care.ts').then((m) => m.attendanceState(p, journey)).catch((e) => { console.error('attendance state:', (e as Error)?.message || e); return null; }) : null,
  ]);
  const track = trackView(trackRow, audience);

  return {
    // سطر الوثيقة في «ملخصك» (doc-summary.js): للمشارك وحده
    doc_summary: docSummary,
    // ما يحق للمشارك (الدفع أو الرعاية أو الإعفاء): مصدره payments.access وحده
    access: payAccess,
    // استحقاق الأدوات (toolsEligible في logic.js، مصدر واحد مع الإدارة): معتمد المستوى فأعلى وإلحاق نشط في دفعة بدأت.
    // دفعة الاحتياط العامة بلا إلحاق لا تُعدّ إلحاقًا
    tools_eligible: toolsEligible(p, def.via === 'enrollment' && def.cohort?.id ? [{ cohort_id: def.cohort.id, status: 'active' }] : [], def.cohort ? [def.cohort] : []),
    // حسابات البريد الأخرى (خبير، منسق جهة) لزر التبديل
    switch_to: (doors as string[]).filter((d) => d !== 'participant'),
    participant: {
      id: p.id, email: p.email, full_name: p.full_name, name_en: p.name_en || null, name_locked: !!p.name_locked_at,
      // تأكيد الاسم قبل الشهادة (7.3)؛ الترحيل 20261110210000 مطبّق على الإنتاج منذ 2026-11-11
      name_confirmed: !!p.name_confirmed_at, phone: p.phone, job_title: p.job_title,
      organization_name: p.organization_name, organization_linked: !!p.organization_id,
      // جهة العمل الفعلية والدولة (الترحيل 20261130300000): خارج مشغّل اسم الجهة الراعية
      employer_name: p.employer_name ?? null, country: p.country ?? null, sector: p.sector, years_experience: p.years_experience, work_scope: p.work_scope || null,
      bio: p.bio, linkedin_url: p.linkedin_url, has_cv: !!p.cv_path, status: p.status, is_demo: !!p.is_demo,
      // مستوى الحساب التجريبي لشارة شريطه («تأسيسي»): المعتمد وحده، ولغير التجريبي لا حقل
      ...(p.is_demo ? { demo_levels: Object.fromEntries(pl.filter((x: any) => x.approved_at).map((x: any) => [x.dimension, x.level])) } : {}),
      // null = لم يوافق بعد (يُعرض الإشعار)؛ غياب الحقل = العمود لم يُرحَّل بعد
      consented_at: 'consented_at' in p ? p.consented_at : undefined,
      // D18: لم يوافق قط، أو وافق قبل آخر نسخة جوهرية (يرى ما تغيّر)، أو صدرت نسخة غير جوهرية (شريط)
      consent: 'consented_at' in p ? consentState(p.consent_version, p.consented_at) : undefined,
      org_share: 'org_share_consented_at' in p ? !!p.org_share_consented_at : undefined,
    },
    // المستوى يظهر مبدئيًا فور القياس، ويُعلَّم معتمدًا بعد قرار المستشار.
    // opened: فُتحت رحلته. وprovisional: فُتحت بمستوى لم يثبت بعد (سقفه المتوسط)، فلا يُعرض معتمدًا
    profile: !pl.length ? null : audience === 'admin' ? {
      opened, provisional, approved, track, history,
      dimensions: pl.map((x: any) => ({
        dimension: x.dimension, level: x.level, approved: !!x.approved_at, note: x.admin_note,
        description: cellOf(x.dimension, x.level)?.description_ar || null,
        path: cellOf(x.dimension, x.level)?.path_title_ar || null,
      })),
    } : { opened, provisional, approved, track, history },
    ...(attendance ? { attendance } : {}),
    ...(own ? { level_proof: levelProof, ...(retake ? { retake } : {}), ...(opening === 'provisional' ? { level_opening: opening } : {}) } : {}),
    journey: audience === 'admin' ? journey
      // نشاط «ورش إضافية» بلا ورشة لدفعته لا يُعرض: لا شيء فيه بعد (خامد خارج العد، optional.js)
      // optional-exempt: إخفاء نشاط الورش الإضافية الفارغ من العرض، وهو خامد خارج العد بالقاعدة (each)
      : journey.map((st: any) => ({ ...st, items: st.items.filter((it: any) => !(it.activity?.each && !(it.activity.sessions || []).length))
        .map(({ dimension: _d, level: _l, ...it }: any) => participantItem(it, p, st.status !== 'locked')) })),
    progress,
    // معالم الرحلة وموقع المشارك منها (المتأخر بعدد أيامه)
    milestones: milestones.map(({ weight: _w, ...m }: any) => (audience === 'admin' ? { ...m, weight: _w } : m)),
    milestone_summary,
    // مجموعته في دفعته، ونمط المشروع
    // تفصيل النتيجة بأوزانها يتبع مفتاح الرؤية par_final_policy نفسه الذي يحجب معادلة التقييم: من حُجبت عنه المعادلة
    // لا تصله أوزانها من باب آخر، ويبقى له القرار والدرجة وملاحظة خبيره
    // اسم خبير المجموعة يتبع إظهار «مستشارك» نفسه
    group: group && audience !== 'admin' && !vis.par_advisor ? { ...group, expert: null } : group, project_mode: def.cohort?.project_mode || 'individual', final: final && audience !== 'admin' && !vis.par_final_policy ? { ...final, detail: null } : final,
    ...(audience === 'participant' && stagesOff.length ? { stages_off: stagesOff } : {}),
    // محور الدفعة ونسبتاه «الوثيقة» و«الرحلة»: في دفعة المحور وحدها، فلا يتغير مخرج غيرها
    ...(focus ? { focus } : {}),
    advisor: adv && (audience === 'admin' || vis.par_advisor) ? { full_name: (adv as any).full_name } : null,
    // التقييم المستمر: تكويني يُعرض ولا يحكم. تعليق الخبير للإدارة فقط
    continuous: audience === 'admin' ? continuous
      : continuous && { ...continuous, events: (continuous.events || []).map(({ comment: _c, ...e }: any) => e) },
    // هوية الجهة: يرى المشارك شعارها ولونها بجانب Milestone Impact
    // الشعار نفسه كبير، فيُجلب مرة بـ org.logo ويُخزَّن على الجهاز بنسخته (logo_v)
    org: org && org.status === 'active'
      ? { name: org.name, short_name: org.short_name || null, color: org.color || null, logo_v: org.has_logo ? org.updated_at : null }
      : null,
    // الدفعة: اسمها وتواريخها للمشارك، ومصدرها والبرنامج ونسخته للإدارة
    cohort: !def.cohort || def.cohort.is_default ? null : { name: def.cohort.name, starts_on: def.cohort.starts_on, ends_on: def.cohort.ends_on },
    ...(audience === 'admin' ? { program: { id: def.program_id, cohort: def.cohort, via: def.via, version: def.version } } : {}),
    baseline_submitted_at: baselineAt,
    // «طريقك إلى الشهادة» (pass.js passChecklist): مفتاح الرؤية par_pass_checklist يحجبها عن المشارك، والإدارة تراها دائمًا
    pass_checklist: passList,
    // مفتاح الرؤية par_final_policy: محجوب عن المشارك يعيد null، والإدارة تراه دائمًا
    final_policy: audience !== 'admin' && !vis.par_final_policy ? null : { weights: configForFormula(fc, passFormulaOf(def.cohort)).weights, thresholds: fc.thresholds, measure: { mode: fc.measure.mode, mastery_cut: fc.measure.mastery_cut }, version: fc.version, provisional: true },
    // تنبيهات وملاحظات مرئية لم يطّلع عليها بعد (participant_observations): بطاقة في رحلته حتى يضغط «اطّلعت»
    notices,
    // لافتة التذكير الموحد (nudge-banner.ts): آخر تذكير لم يره، بنص بريده ومرسله
    nudge,
    // «التوجيه والإرشاد» (guidance.js): هل بدأ ما يوجَّه إليه. للمعتمد وحده، فالكتاب والمبادرة يُفتحان بعد الاعتماد
    // الخطوة التي اتفق عليها مع خبيره (coach-thread.ts): له هو لا لجهته، في كل رحلة
    ...(own && opened ? { coach_step: coachStep } : {}),
    guidance,
    passkeys: passkeys.count ?? 0,
    prompt_passkey: (passkeys.count ?? 0) === 0 && !p.passkey_dismissed_at,
    // مفاتيح الميزات قيد البناء (features.js): الواجهة تخفي القاعة وكاتون و360 بها، والخادم يرفض أفعالها وحده
    features: feats,
  };
}

export async function me(p: any) {
  // المسجل قبل تسجيل نطاق جهته: يُربط بها عند دخوله التالي، مرة واحدة ويُسجَّل
  if (!p.organization_id && !p.is_demo && p.email_verified_at) {
    const r = await orgByEmail(p.email);
    // ولا ربط آلي بجهة أنهت الإدارة رعايتها له أو فكّته عنها أو رُفض طلب مقعده فيها (sponsorDecision، P1-06): يبقى بلا جهة
    // فيرى طلب الرعاية ورمزها ويعرف بالرمز سبب بقاء الدفع. وتعذّر القراءة يؤجل الربط إلى الدخول التالي
    if (r && !(await sponsorDecision(p.id, r.org.id).catch((e) => { console.error('me sponsor decision:', e); return 'error'; }))) {
      const { data } = await db.from('participants').update({ organization_id: r.org.id, org_via: 'domain' }).eq('id', p.id).is('organization_id', null).select('*').maybeSingle();
      if (data) { await audit('system', p.email, 'participant.sponsor-domain', 'organizations', r.org.id); await pinSponsorFor(data.id, { auto: true }); p = data; }
    }
  }
  return { success: true, ...(await mePayload(p)) };
}

// ماذا ترى جهتك: صلاحيات المطّلعين النافذين من جهة المشارك مجتمعة، بلا أسمائهم.
// البطاقة مخفية عن المشارك بقرار المالك 2026-12-02، فلا تُرسل تفاصيل المطّلعين؛ SHOW_ORG_VISIBILITY يعيدها
const SHOW_ORG_VISIBILITY = false;
export async function orgVisibilityFor(p: any) {
  if (!SHOW_ORG_VISIBILITY) return { success: true, org: null };
  if (!p.organization_id) return { success: true, org: null };
  const { data } = await db.from('org_coordinators').select('status, expires_at, permissions, organizations(name, status)').eq('organization_id', p.organization_id);
  const org = (data || [])[0]?.organizations as any;
  return {
    success: true, org: org?.name || p.organization_name || null, visibility: orgVisibility(data || []),
    share_consented: !!p.org_share_consented_at, consent_required: ORG_SHARE_CONSENT_REQUIRED,
  };
}

export async function orgLogo(p: any) {
  const orgId = await brandOrgId(p);
  if (!orgId) return { success: true, logo: null };
  const { data } = await db.from('organizations').select('logo, status, updated_at').eq('id', orgId).maybeSingle();
  return { success: true, logo: data?.status === 'active' ? data.logo || null : null, v: data?.updated_at || null };
}

// ── 4. الملف الشخصي ──
const PROFILE_FIELDS: Record<string, number> = {
  full_name: 120, name_en: 120, job_title: 120, organization_name: 200, employer_name: 200, sector: 120, bio: 2000, linkedin_url: 300,
};

// تأكيد الاسم كما سيُطبع على الشهادة (7.3). يُرفض اسم لا يصلح للشهادة، فيصحّحه صاحبه أولًا من ملفه
export async function confirmName(p: any) {
  if (p.name_locked_at) return { success: true, name_confirmed: true, ...(await mePayload(p)) };
  if (!certNameOk(p.full_name)) throw new Fail('اسمك العربي لا يصلح للشهادة بعد: اسمان على الأقل بالحروف. صحّحه في ملفك ثم أكّده.', 400, 'name');
  if (p.name_en && !certNameEnOk(p.name_en)) throw new Fail('اسمك بالإنجليزية لا يصلح للشهادة بعد: اسمان بالحروف اللاتينية. صحّحه أو احذفه ثم أكّد.', 400, 'name_en');
  const saved = must(await db.from('participants').update({ name_confirmed_at: new Date().toISOString() }).eq('id', p.id).select('*').single());
  await audit('participant', p.id, 'participant.name-confirm', 'participants', p.id, null, { full_name: p.full_name, name_en: p.name_en || null });
  return { success: true, ...(await mePayload(saved)) };
}

export async function profileSave(p: any, b: Body) {
  const f = b.fields || {};
  const patch: Body = {};
  for (const [k, max] of Object.entries(PROFILE_FIELDS)) {
    if (k in f) patch[k] = String(f[k] ?? '').trim().slice(0, max) || null;
  }
  if ('phone' in f) {
    const phone = f.phone ? normalizePhone(f.phone) : null;
    if (f.phone && !phone) throw new Fail('رقم الجوال غير صحيح. اكتبه بصيغة 05XXXXXXXX.');
    patch.phone = phone;
    // هاتف يحجزه حساب قائم آخر: لا يُحفظ، والرسالة محايدة ببريد ذلك الحساب مقنَّعًا
    if (phone && phone !== p.phone) await assertPhoneFree(phone, 'participant', p.id);
  }
  if ('work_scope' in f) {
    patch.work_scope = SCOPES.includes(f.work_scope) ? f.work_scope : null;
    // النطاق يحدد فصول وثيقة المبادرة، فلا يتغير وهي عند المراجعة أو معتمدة
    if (patch.work_scope !== (p.work_scope || null) && CAPSTONE_LOCKED.includes(await capstoneStatus(p.id))) {
      throw new Fail('نطاق عملك مثبت في وثيقة مبادرتك المسلّمة، ولا يتغير حتى تعود إليك', 409, 'scope_locked');
    }
  }
  // الدولة رمز ISO وحده (countries.js)، وما ليس رمزًا معيَّنًا يُرفض برسالة لا يُحفظ فارغًا
  if ('country' in f) {
    patch.country = f.country ? normCountry(f.country) : null;
    if (f.country && !patch.country) throw new Fail('اختر دولتك من القائمة', 400, 'country');
  }
  if ('years_experience' in f) {
    const y = Number(latinDigits(f.years_experience).trim());
    patch.years_experience = Number.isFinite(y) && y >= 0 && y <= 60 ? Math.round(y) : null;
  }
  // بعد إصدار الشهادة يُقفل الاسم؛ التصحيح بإعادة الإصدار من الإدارة
  if (p.name_locked_at) {
    if (('full_name' in patch && patch.full_name !== p.full_name) || ('name_en' in patch && patch.name_en !== (p.name_en || null))) {
      throw new Fail('اسمك مقفل بعد إصدار الشهادة. لتصحيحه تواصل مع إدارة البرنامج', 409, 'name_locked');
    }
  }
  // الاسم والمسمى يُطبعان على الشهادة ويراهما المنسق: يُفحص ما تغيّر منهما فقط، فلا يُمنع حساب قديم من حفظ غيرهما
  // (التدقيق 2026-11-10، البند 7.3: «OmarManzoma» و«O» حُفظا بلا فحص). الفحص نفسه في الواجهة (logic.js)
  if ('full_name' in patch && patch.full_name !== p.full_name && !certNameOk(patch.full_name)) {
    throw new Fail('اكتب اسمك الكامل كما تريده على الشهادة: اسمان على الأقل، بالحروف دون أرقام أو رموز.', 400, 'name');
  }
  if (patch.name_en && patch.name_en !== (p.name_en || null) && !certNameEnOk(patch.name_en)) {
    throw new Fail('الاسم بالإنجليزية بأحرف لاتينية، واسمان على الأقل', 400, 'name_en');
  }
  if ('job_title' in patch && patch.job_title !== p.job_title && patch.job_title && String(patch.job_title).trim().length < JOB_TITLE_MIN) {
    throw new Fail(`اكتب مسماك الوظيفي (${JOB_TITLE_MIN} أحرف على الأقل)`, 400, 'job_title');
  }
  // تغيير الاسم يلغي تأكيده: يُعرض على صاحبه من جديد قبل أن تصدر به شهادة
  if (('full_name' in patch && patch.full_name !== p.full_name) || ('name_en' in patch && patch.name_en !== (p.name_en || null))) {
    patch.name_confirmed_at = null;
  }
  if (patch.linkedin_url && !/^https:\/\/([a-z]+\.)?linkedin\.com\//i.test(patch.linkedin_url)) {
    throw new Fail('رابط LinkedIn غير صحيح');
  }
  const merged = { ...p, ...patch };
  const complete = profileComplete(merged);
  if (complete && !p.profile_completed_at) {
    patch.profile_completed_at = new Date().toISOString();
    if (p.status === 'registered') patch.status = 'profiled';
  }
  let res = await db.from('participants').update(patch).eq('id', p.id).select('*').single();
  // قبل الترحيل 20261130300000 لا عمودا الجهة والدولة: يُعاد الحفظ بدونهما فلا يتعطل حفظ الملف ولا التسجيل
  if (res.error && /employer_name|country/.test(String(res.error.message || ''))) {
    const { employer_name: _e, country: _c, ...rest } = patch;
    res = await db.from('participants').update(rest).eq('id', p.id).select('*').single();
  }
  if (isPhoneConflict(res.error)) throw await phoneConflictFail(patch.phone, 'participant', p.id);
  const updated = must(res);
  return { success: true, ...(await mePayload(updated)) };
}

// رفع السيرة الذاتية أو دليل متطلب: رابط رفع موقّع إلى مخزن خاص
export async function uploadUrl(p: any, b: Body) {
  const purpose = b.purpose === 'cv' ? 'cv' : 'evidence';
  const ext = String(b.ext || '').toLowerCase();
  if (!['pdf', 'docx', 'xlsx', 'pptx', 'png', 'jpg', 'jpeg'].includes(ext)) throw new Fail('نوع الملف غير مدعوم. ارفع PDF أو Word أو Excel أو PowerPoint أو صورة.');
  // حد يومي لكل مشارك (upload-limits.js): عدد الروابط الصادرة من سجل التدقيق، والحجم مما رُفع تحت مساره. تعذّر العد يرفض ولا يفتح
  // يُكتب سطر الرابط أولًا ثم يُعد، فالطلبات المتزامنة يرى كل منها سطور غيره ولا يعبر الحد إلا ثلاثون (تقرير الأمن الثالث).
  // السطر يبقى إن رُفض الطلب فيُحسب على صاحبه. وحجم كل ملف مسقوف في المخزن نفسه (file_size_limit في الترحيل)
  const dayAgo = new Date(Date.now() - 864e5).toISOString();
  await audit('participant', p.id, 'upload.url', 'participants', p.id, null, { purpose, ext });
  const issued = await db.from('audit_log').select('id', { count: 'exact', head: true })
    .eq('actor_type', 'participant').eq('actor', p.id).eq('action', 'upload.url').gte('created_at', dayAgo);
  if (issued.error) throw new Fail('تعذّر رفع الملف. حاول مرة أخرى.', 503);
  const files: any[] = [];
  for (const dir of UPLOAD_PURPOSES) {
    const { data, error } = await storage.from(BUCKET).list(`${p.id}/${dir}`, { limit: 1000, sortBy: { column: 'created_at', order: 'desc' } });
    if (error) throw new Fail('تعذّر رفع الملف. حاول مرة أخرى.', 503);
    files.push(...(data || []));
  }
  if (uploadRefusal({ issued: Math.max(0, (issued.count ?? 1) - 1), files })) throw new Fail('رفعت ملفات كثيرة اليوم، حاول غدًا', 429, 'rate');
  const path = `${p.id}/${purpose}/${crypto.randomUUID()}.${ext}`;
  const { data, error } = await storage.from(BUCKET).createSignedUploadUrl(path);
  if (error) throw new Fail('تعذّر رفع الملف. حاول مرة أخرى.', 500);
  return { success: true, path, url: data.signedUrl, token: data.token };
}

export async function cvAttach(p: any, b: Body) {
  const path = String(b.path || '');
  if (!path.startsWith(`${p.id}/cv/`)) throw new Fail(UNEXPECTED_ERROR);
  const updated = must(await db.from('participants').update({ cv_path: path }).eq('id', p.id).select('*').single());
  return { success: true, ...(await mePayload(updated)) };
}

// ── 5. القياس ──
// الأسئلة تُرسل بلا درجات، والخيارات مخلوطة بترتيب ثابت لكل مشارك،
// وكل خيار يحمل فهرسه الأصلي k الذي يُعاد عند الإجابة.
export async function assessmentGet(p: any, b: Body = {}) {
  if (!p.profile_completed_at) throw new Fail('أكمل ملفك الشخصي أولًا', 400, 'profile');
  const kind = b.kind === 'post' ? 'post' : 'baseline';
  if (kind === 'post') await requirePostOpen(p);
  const inst = kind === 'post' ? await postInstrumentFor(p.id) : await baselineInstrumentFor(p.id);
  if (!inst) throw new Fail(kind === 'post' ? 'القياس البعدي لم يُفعَّل بعد، وسيصلك إشعار حين يُتاح' : 'القياس غير متاح حاليًا', 409, 'no_instrument');

  let { data: a } = await db.from('assessments').select('*').eq('participant_id', p.id).eq('instrument_id', inst.id)
    .neq('status', 'void').order('started_at', { ascending: false }).limit(1).maybeSingle();
  // بعدي برنامج سابق أنهاه لا يُفتح مكان بعدي برنامجه الحالي: يبقى سجله ويبدأ قياسًا جديدًا بالصيغة الأخرى
  if (kind === 'post' && a?.status === 'submitted' && !ofProgram(a.submitted_at, await programSinceOf(p.id))) a = null;
  if (!a) {
    a = must(await db.from('assessments').insert({ participant_id: p.id, instrument_id: inst.id }).select('*').single());
  }
  // الصيغة القصيرة (مفتاح post_form.short، مطفأ): تُثبت على القياس عند أول فتح، وتُقرأ معها النواة. مطفأ: الاستعلام نفسه حرفيًا
  const short = kind === 'post' && await shortPost(a);
  if (short && a.post_form !== 'short') { must(await db.from('assessments').update({ post_form: 'short' }).eq('id', a.id)); a.post_form = 'short'; }
  let qs = must(await db.from('questions').select(`id, dimension, code, tier, text_ar, help_ar, kind, options, sort, retro, form, anchor_code, min_level${short ? ', core' : ''}`)
    .eq('instrument_id', inst.id).eq('active', true)) ?? [];
  if (kind === 'post') qs = short ? await postServed(p, qs, true) : await postServed(p, qs);
  // أداة بصيغتين: المبدئي صيغة ثابتة للمشارك، والبعدي الصيغة الأخرى
  if (usesForms(qs)) {
    if (!a.form) {
      const prev = kind === 'post' ? await beforePostForm(p.id) : null;
      a.form = formFor(p.id, prev);
      must(await db.from('assessments').update({ form: a.form }).eq('id', a.id));
    }
    qs = forForm(qs, a.form);
  }
  const answers = must(await db.from('assessment_answers').select('question_id, value').eq('assessment_id', a.id)) ?? [];
  // ترتيب العرض من مصدر واحد مع مراجعة الإجابات في اللوحة (servedOrder): الأبعاد بترتيبها، وفي كل
  // بُعد الممارسة ثم المواقف ثم المعرفة، وبنود انتقال التعلم في البعدي آخرًا
  qs = servedOrder(qs);

  const est = await instrumentMinutes(inst.id);
  return {
    success: true,
    assessment: { id: a.id, kind, status: a.status, est_minutes: est, intro: inst.intro_ar, title: inst.title_ar },
    // طلب إعادة قائم من الإدارة (retake.js): بطاقة فوق مقدمة القياس بنص البريد نفسه، حتى يسلّم القياس الجديد
    retake: kind === 'baseline' ? await retakeNotice(p.id, est, await stillOpen(p)) : null,
    // حدود التنبيه الوقائي أثناء الإجابة (pace.js): حدود القراءة نفسها التي يحكم بها مؤشر الجهد بعد التسليم
    pace: await paceConfig(),
    questions: qs.map((q: any) => {
      // na يميّز "لا ينطبق" في مقياس التكرار فقط، فلا يكشف إجابة صحيحة
      const opts = (q.options || []).map((o: any, k: number) => ({ k, label: o.label, ...(q.kind === 'likert' && Number(o.score) < 0 ? { na: true } : {}) }));
      return {
        id: q.id, dimension: q.dimension, tier: q.tier, text: q.text_ar, help: q.help_ar, kind: q.kind, retro: !!q.retro,
        // مقياس التكرار يبقى بترتيبه الطبيعي، والاختيارات تُخلط
        options: q.kind === 'likert' ? opts : seededShuffle(opts, p.id + q.id),
      };
    }),
    answers: Object.fromEntries(answers.map((x: any) => [x.question_id, x.value?.k])),
    before: beforeAnswers(qs, Object.fromEntries(answers.map((x: any) => [x.question_id, x.value]))),
  };
}

// صيغة ما يُقارن به هذا البعدي: بعدي برنامجه السابق إن أنهى برنامجًا، وإلا المبدئي. فيأخذ الصيغة الأخرى
async function beforePostForm(pid: string) {
  const since = await programSinceOf(pid);
  const { data } = since ? await db.from('assessments').select('form, submitted_at, instruments!inner(kind)').eq('participant_id', pid).eq('status', 'submitted').eq('instruments.kind', 'post')
    .lt('submitted_at', since).order('submitted_at', { ascending: false }).limit(1).maybeSingle() : { data: null };
  return (data as any)?.form || (await lastBaseline(pid))?.form;
}

async function paceConfig() {
  const t: any = (await appSettings().catch(() => null))?.answer_review;
  return t ? { floor_choice: t.effort_floor_choice, floor_likert: t.effort_floor_likert, streak: t.pace_streak } : null;
}

// رحلته مفتوحة وطُلبت إعادة قياسه (مبدئي، أو ثبت مستواه بعد الطلب)؟ لصياغة الطلب وحدها، فتعذّر القراءة يبقي النص المعتاد
async function stillOpen(p: any): Promise<boolean> {
  const { data } = await db.from('placements').select(PLACEMENT_COLS).eq('participant_id', p.id);
  return approvalOf(data).opened && ['placed', 'enrolled', 'completed'].includes(p.status);
}

// طلب الإعادة القائم للمشارك بعنوانه ونصه، من قياساته المبدئية نفسها (لا جدول تنبيهات)
export async function retakeNotice(participantId: string, minutes: number | null, provisional = false) {
  const { data, error } = await db.from('assessments').select('status, submitted_at, retake_requested_at, retake_reason, instruments!inner(kind)')
    .eq('participant_id', participantId).eq('instruments.kind', 'baseline');
  if (error) return null;
  const open = openRetake(data || []);
  return open ? { title: RETAKE_TITLE, text: retakeText(open.reason, minutes, { provisional }), requested_at: open.requested_at } : null;
}

// ما يُقدَّم في القياس البعدي: فقرات المستوى حتى المستوى المعتمد (أو المبدئي) في كل بُعد،
// والتوأم بدل المشترك (أو الأصل لربع المشاركين لتقدير أثر التكرار).
// العرض والإجابة والإرسال كلها تمر من هنا فتُحسب الدرجة على ما قُدِّم فقط.
export async function postServed(p: any, qs: any[], short = false) {
  const pl = must(await db.from('placements').select(PLACEMENT_COLS).eq('participant_id', p.id)) ?? [];
  const levels = Object.fromEntries(pl.filter((x: any) => x.approved_at || x.source === PROVISIONAL).map((x: any) => [x.dimension, x.level]));
  return short ? servedPost(qs, { levels, repeat: anchorRepeat(p.id), short }) : servedPost(qs, { levels, repeat: anchorRepeat(p.id) });
}

// هل يُقدَّم هذا البعدي بالصيغة القصيرة؟ ما ثُبّت على القياس أولًا، ثم المفتاح لقياس لم تُثبت صيغته. والإجابة (assessmentAnswer)
// تتحقق بالكاملة دائمًا، والقصيرة جزء منها، فتُقبل النواة والممتدة بالدالة نفسها
async function shortPost(a: any) {
  if (a?.post_form === 'short') return true;
  if (a?.post_form === 'full') return false;
  return postShortOn(await appSettings().catch(() => null));
}

// القياس البعدي يُفتح حين يصل المشارك إلى مرحلة التقييم في رحلته
export async function requirePostOpen(p: any) {
  const st = await mePayload(p);
  if (!st.profile?.opened) throw new Fail('يُفتح القياس البعدي بعد اعتماد مسارك', 403, 'locked');
  const stage = st.journey.find((s: any) => s.items.some((i: any) => i.code === 'E-POST'));
  if (stage && stage.status === 'locked') throw new Fail('يُفتح القياس البعدي حين تصل إلى مرحلة التقييم', 403, 'locked');
  // خط الأساس أول فعل: لا قياس بعدي بلا قياس مبدئي مُرسل، وإلا خرج بعديٌّ يتيم لا يُقارن بشيء (postInstrumentFor يقع على list[0])
  if (!(await lastBaseline(p.id))) throw new Fail('أكمل القياس المبدئي أولًا، فهو خط الأساس الذي يُقارن به البعدي', 403, 'no_baseline');
}

async function openAssessment(p: any, id: string) {
  const a = must(await db.from('assessments').select('*').eq('id', id).eq('participant_id', p.id).maybeSingle());
  if (!a) throw new Fail(UNEXPECTED_ERROR, 404);
  if (a.status !== 'in_progress') throw new Fail('القياس مُرسَل من قبل', 400, 'submitted');
  return a;
}

export async function assessmentAnswer(p: any, b: Body) {
  const a = await openAssessment(p, String(b.assessment_id));
  const q = must(await db.from('questions').select('*').eq('id', String(b.question_id)).eq('instrument_id', a.instrument_id).maybeSingle());
  if (!q || (q.form && a.form && q.form !== a.form)) throw new Fail(UNEXPECTED_ERROR);
  const { data: inst } = await db.from('instruments').select('kind').eq('id', a.instrument_id).maybeSingle();
  if (inst?.kind === 'post') {
    const all = must(await db.from('questions').select('id, code, dimension, anchor_code, min_level').eq('instrument_id', a.instrument_id).eq('active', true)) ?? [];
    if (!(await postServed(p, all)).some((x: any) => x.id === q.id)) throw new Fail(UNEXPECTED_ERROR);
  }
  const k = Number(b.k);
  const score = scoreFor(q, k);
  if (!Number.isInteger(k) || score == null) throw new Fail(UNEXPECTED_ERROR);
  // القياس الرجعي: تقدير "قبل البرنامج" بجانب تقدير الآن، ولا يدخل في الدرجة
  let before: number | null = null;
  if (q.retro && b.before != null) {
    before = Number(b.before);
    if (!Number.isInteger(before) || scoreFor(q, before) == null) throw new Fail(UNEXPECTED_ERROR);
    // «لا ينطبق» في إحدى الجهتين: لا يُحفظ قبلٌ لا يراه المشارك ولا يُحتسب
    before = retroBefore(q, { k, before });
  }
  must(await db.from('assessment_answers').upsert({
    assessment_id: a.id, question_id: q.id, value: q.retro ? { k, before } : { k }, score, answered_at: new Date().toISOString(),
  }));
  return { success: true };
}

export async function assessmentSubmit(p: any, b: Body) {
  const a = await openAssessment(p, String(b.assessment_id));
  const [qs, ans, model] = await Promise.all([
    db.from('questions').select('*').eq('instrument_id', a.instrument_id).eq('active', true),
    db.from('assessment_answers').select('question_id, value').eq('assessment_id', a.id),
    db.from('placement_model').select('*').eq('id', 1).maybeSingle(),
  ]);
  const { data: inst } = await db.from('instruments').select('kind').eq('id', a.instrument_id).maybeSingle();
  let questions = a.form ? forForm(qs.data || [], a.form) : (qs.data || []);
  // البعدي يُتحقق من اكتماله ويُحسب على المجموعة نفسها التي عُرضت
  const answers = Object.fromEntries((ans.data || []).map((x: any) => [x.question_id, x.value?.k]));
  // الصيغة القصيرة: النواة إلزامية، وما أجيب من الممتدة يُحسب معها. الصيغة المحفوظة full إن أجيب كل ما يُقدم في الكاملة
  let form: { post_form: string; served_count: number } | null = null;
  if (inst?.kind === 'post' && await shortPost(a)) {
    const full = await postServed(p, questions);
    const core = new Set((await postServed(p, questions, true)).map((q: any) => q.id));
    const missingCore = full.filter((q: any) => core.has(q.id) && answers[q.id] == null).length;
    if (missingCore) throw new Fail(`بقي ${missingCore} من الأسئلة دون إجابة`, 400, 'incomplete');
    questions = full.filter((q: any) => core.has(q.id) || answers[q.id] != null);
    form = { post_form: questions.length === full.length ? 'full' : 'short', served_count: questions.length };
    return postSubmit(p, a, questions, ans.data || [], model.data || null, form);
  }
  if (inst?.kind === 'post') questions = await postServed(p, questions);
  const missing = questions.filter((q: any) => answers[q.id] == null).length;
  if (missing) throw new Fail(`بقي ${missing} من الأسئلة دون إجابة`, 400, 'incomplete');
  if (inst?.kind === 'post') return postSubmit(p, a, questions, ans.data || [], model.data || null);

  // «لا ينطبق» لعبارة واحدة على الأكثر في كل قسم من الممارسة: أكثر من ذلك
  // يُسقط الممارسة من المؤشر ويعيد توزيع وزنها صامتًا (ملحق التدقيق 1، #1). الرد يسمّي العبارات الزائدة
  // فتنتقل الشاشة إلى أولها بدل أن يبحث عنها المشارك سؤالًا سؤالًا (فحص الجاهزية p-entry-2)
  const naOver = behaviorNaExcess(questions, answers);
  if (naOver.length) throw new Fail(BEHAVIOR_NA_MESSAGE, 400, 'too_many_na', { question_ids: naOver });
  // المعيار المركّب وحده، من جدوله أو من قيمه الافتراضية في logic.js
  const result = placementFromAnswers(questions, answers, [], model.data || DEFAULT_MODEL);
  const split = skillSplit(questions, answers);
  const now = new Date().toISOString();
  must(await db.from('assessment_results').upsert(result.map((r: any) => ({
    assessment_id: a.id, dimension: r.dimension, level: r.level,
    skill_anchor_pct: split[r.dimension]?.anchor ?? null, skill_form_pct: split[r.dimension]?.form ?? null,
    // الدرجة هي المؤشر المركّب نفسه حتى لا يختلف رقم التقرير عن سبب المستوى
    score: r.composite ?? Math.round(((r.knowledge ?? 0) + (r.skill ?? 0) + (r.behavior ?? 0)) / 3 * 100) / 100,
    knowledge_pct: r.knowledge, skill_pct: r.skill, behavior_pct: r.behavior,
    ...(r.composite !== undefined ? { composite_pct: r.composite, borderline: r.borderline, reason_ar: reasonWithFlags(r) } : {}),
  }))));
  // مستوى مبدئي، لا يُكتب فوق مستوى اعتمده المستشار
  const { data: current } = await db.from('placements').select(PLACEMENT_COLS).eq('participant_id', p.id);
  // الفتح بالمستوى المبدئي (level-proof.js): بالمفتاح، أو لمن فُتحت رحلته به من قبل ولو أُعيد المفتاح. حساب العرض معتمد كما كان
  const was = (current || []) as any[];
  const opening = !p.is_demo && (was.some((c) => !c.approved_at && c.source === PROVISIONAL) || await levelProofs().then((m) => m.openingMode()) === 'provisional');
  // حساب العرض: يُعتمد مستواه فورًا فتظهر رحلته في الورشة دون انتظار المستشار
  const auto = p.is_demo ? { approved_at: now, approved_by: 'عرض توضيحي' } : { approved_at: null, approved_by: null };
  const locked = new Set((current || []).filter((c: any) => c.approved_at).map((c: any) => c.dimension));
  const fresh = result.filter((r: any) => !locked.has(r.dimension));
  if (opening) {
    if (fresh.length) await openProvisional(p, a.id, was, fresh, now);
  } else if (fresh.length) {
    must(await db.from('placements').upsert(fresh.map((r: any) => ({
      participant_id: p.id, dimension: r.dimension, level: r.level, source: 'assessment',
      assessment_id: a.id, decided_at: now, ...auto,
    }))));
  }
  await db.from('assessments').update({ status: 'submitted', submitted_at: now }).eq('id', a.id);
  // مؤشر الجهد يُحفظ على القياس بعد احتساب المستوى وحفظه (effort.ts): استشاري للمراجع، لا يدخل ما سبق، وتعذّره لا يُسقط الإرسال
  await saveEffort({ id: a.id, instrument_id: a.instrument_id, started_at: a.started_at, submitted_at: now }).catch((e) => console.error('effort:', e));
  // الحالة من القياس (P1-04): كان يكتب حالة فوق أي حالة، فيعيد المنسحب إلى البرنامج بلا قرار، وينزل من «في البرنامج»
  // أو «أنهى البرنامج» إلى «معتمد المستوى» بقياس جديد. الآن: المنسحب والموقوف كما هما، ومن مساره معتمد (المستويات الثلاثة)
  // يبقى على حالته إن كان معتمدًا أو بعده وإلا «معتمد المستوى»، ومن لم يُعتمد مساره «بانتظار الاعتماد» من أي حالة داخل
  // البرنامج، فيظهر في قوائم الاعتماد (ومنه من وُضع على «في البرنامج» قبل قياسه)
  const ready = locked.size === 3 || p.is_demo || (opening && new Set([...locked, ...fresh.map((r: any) => r.dimension)]).size === 3);
  const next = !inProgram(p.status) ? p.status : !ready ? 'pending_approval' : ['placed', 'enrolled', 'completed'].includes(p.status) ? p.status : 'placed';
  const updated = next === p.status ? p : must(await db.from('participants').update({ status: next })
    .eq('id', p.id).select('*').single());
  await audit('participant', p.id, 'assessment.submit', 'assessments', a.id, null, result);
  // أدلة الإثبات بمستوى القياس الحقيقي لا بالمبدئي. التسليم محفوظ، فتعذّرها لا يرده على صاحبه
  if (opening && fresh.length) {
    await levelProofs().then((m) => m.startProofs(updated, a.id, fresh.map((r: any) => ({ dimension: r.dimension, level: r.level }))))
      .catch((e) => console.error('level proofs start', p.id, (e as Error)?.message || e));
  }
  return { success: true, ...(await mePayload(updated)) };
}

// إثبات المستوى يُحمَّل عند الحاجة: ملفه يقرأ من هذا الملف
const levelProofs = () => import('./level-proofs.ts');

// تُفتح الرحلة الآن بمستوى مبدئي لا يتجاوز المتوسط، بلا اعتماد وبلا بريد. مستوى القياس نفسه في assessment_results
// ومن كانت رحلته مفتوحة (إعادة قياس) يبقى تاريخ فتحها، وما بدأه من سبرنتات يبقى له إن تغيّر مستواه (keepBegun)
async function openProvisional(p: any, assessmentId: string, before: any[], fresh: any[], now: string) {
  const rows = fresh.map((r: any) => {
    const old = before.find((x) => x.dimension === r.dimension && x.source === PROVISIONAL);
    return {
      participant_id: p.id, dimension: r.dimension, level: provisionalLevel(r.level), source: PROVISIONAL,
      assessment_id: assessmentId, decided_at: old?.decided_at || now, approved_at: null, approved_by: null,
    };
  });
  const after = [...before.filter((x) => !rows.some((r) => r.dimension === x.dimension)), ...rows];
  const moved = approvalOf(before).opened && rows.some((r) => before.find((x) => x.dimension === r.dimension)?.level !== r.level);
  const was = moved ? await (await import('./sprints.ts')).openStages(p) : null;
  const keep = moved ? await (await import('./sprints.ts')).keepBegun({ email: 'النظام' } as any, p, await journeyDefinition(p), before, after) : null;
  // ما ثبّته قارئ أثناء التسليم لا يُكتب فوقه
  for (const { participant_id: _p, dimension, ...set } of rows) {
    if (before.some((x) => x.dimension === dimension)) must(await db.from('placements').update(set).eq('participant_id', p.id).eq('dimension', dimension).is('approved_at', null));
    else must(await db.from('placements').upsert({ participant_id: p.id, dimension, ...set }, { onConflict: 'participant_id,dimension', ignoreDuplicates: true }));
  }
  if (keep) await audit('system', null, 'sprint.keep', 'participants', p.id, null, { kept: await keep() });
  if (was) await (await import('./sprints.ts')).keepOpen({ email: 'النظام' } as any, p, was);
  await audit('system', null, 'placement.open', 'participants', p.id, null, { assessment_id: assessmentId, levels: Object.fromEntries(rows.map((r) => [r.dimension, r.level])) });
}

// القياس البعدي: النتيجة تُحفظ للمقارنة، ولا تغيّر المستوى المعتمد ولا الرحلة.
// "لا ينطبق" في الآن يُغني عن تقدير ما قبل البرنامج.
async function postSubmit(p: any, a: any, questions: any[], rows: any[], model: any, form: { post_form: string; served_count: number } | null = null) {
  const values = Object.fromEntries(rows.map((x: any) => [x.question_id, x.value || {}]));
  const answers = Object.fromEntries(rows.map((x: any) => [x.question_id, x.value?.k]));
  const noBefore = questions.filter((q: any) => q.retro && (scoreFor(q, answers[q.id]) ?? 0) >= 0 && retroBefore(q, values[q.id]) == null).length;
  if (noBefore) throw new Fail(`بقي تقدير "قبل البرنامج" في ${noBefore} من العبارات`, 400, 'incomplete');
  const served = questions.filter((q: any) => q.tier !== 'transfer');
  // فرق القبلي والبعدي على الفقرات العامة وحدها؛ فقرات المستوى تُحفظ منفصلة
  const scored = served.filter((q: any) => !levelGated(q));
  const gains: any = levelGains(served, answers);
  const m = model || DEFAULT_MODEL;
  const result = placementFromAnswers(scored, answers, [], m);
  const minBehavior = Number(m.min_behavior_items ?? DEFAULT_MODEL.min_behavior_items);
  const before: any = beforePercents(scored, values, { minBehavior });
  const split = skillSplit(scored, answers);
  // الممارسة على العبارات المجابة في القياسين معًا
  let common: Record<string, any> = {};
  const base = await lastBaseline(p.id);
  if (base) {
    const [bq, ba] = await Promise.all([
      db.from('questions').select('id, code, dimension, tier, options').eq('instrument_id', base.instrument_id).eq('tier', 'behavior'),
      db.from('assessment_answers').select('question_id, value').eq('assessment_id', base.id),
    ]);
    const preAnswers = Object.fromEntries((ba.data || []).map((x: any) => [x.question_id, x.value?.k]));
    common = commonBehavior(bq.data || [], preAnswers, scored, answers, { minBehavior });
  }
  must(await db.from('assessment_results').upsert(result.map((r: any) => ({
    assessment_id: a.id, dimension: r.dimension, level: r.level, score: r.composite ?? 0,
    knowledge_pct: r.knowledge, skill_pct: r.skill, behavior_pct: r.behavior,
    composite_pct: r.composite, borderline: r.borderline, reason_ar: r.reason,
    behavior_before_pct: before[r.dimension]?.behavior ?? null,
    skill_anchor_pct: split[r.dimension]?.anchor ?? null, skill_form_pct: split[r.dimension]?.form ?? null,
    behavior_common_pct: common[r.dimension]?.post ?? null, behavior_pre_common_pct: common[r.dimension]?.pre ?? null,
    level_gain_pct: gains[r.dimension]?.pct ?? null, level_gain_n: gains[r.dimension]?.n ?? null, level_gain_level: gains[r.dimension]?.level ?? null,
  }))));
  await db.from('assessments').update({ status: 'submitted', submitted_at: new Date().toISOString(), ...(form || {}) }).eq('id', a.id);
  await audit('participant', p.id, 'assessment.submit-post', 'assessments', a.id, null, result);
  return { success: true, ...(await mePayload(p)) };
}

// ── 6. متطلبات الرحلة ──
// المشارك يُنجز ما يخصه فقط، في مرحلته الحالية أو ما قبلها.
export async function requirementUpdate(p: any, b: Body) {
  const { r } = await requirementFor(p, b.requirement_id).catch(() => { throw new Fail(UNEXPECTED_ERROR, 404); });
  if (r.kind === 'auto' || r.kind === 'meeting' || r.code in AUTO_CHECKS) throw new Fail('هذا المتطلب يُحدَّث تلقائيًا أو من المستشار');
  if (VERIFIED_KINDS.includes(r.kind)) throw new Fail('هذا النشاط يُوثَّق بإنجازه الفعلي لا بالتأشير');
  const state = await mePayload(p);
  const stage = state.journey.find((s: any) => s.key === r.stage_key);
  if (!stage || stage.status === 'locked') throw new Fail('هذه المرحلة لم تُفتح بعد', 400, 'locked');
  if (!stage.items.some((i: any) => i.id === r.id)) throw new Fail('هذا المتطلب لا يخص مسارك');

  // الاستبانة تكتمل بإجاباتها لا بنقرة، وتُعدَّل ما دامت المرحلة مفتوحة
  if (r.kind === 'survey') {
    // الاستبانة المنتظرة للحضور لا تُرسل (7.8): الحكم من الرحلة نفسها (gateSurveys)، لا من الواجهة
    const waits = stage.items.find((i: any) => i.id === r.id)?.waits;
    if (waits) throw new Fail(waits, 409, 'survey_waits');
    const s: any = cleanSurvey(r.config, b.answers);
    if (s.error) throw new Fail(s.error);
    must(await db.from('participant_requirements').upsert({
      participant_id: p.id, requirement_id: r.id, status: 'done', answers: s.answers, completed_at: new Date().toISOString(),
    }));
    return { success: true, ...(await mePayload(p)) };
  }
  const evidence = b.evidence_path ? String(b.evidence_path) : null;
  if (evidence && !evidence.startsWith(`${p.id}/evidence/`)) throw new Fail(UNEXPECTED_ERROR);
  if (r.kind === 'upload' && !evidence) throw new Fail('ارفع الملف أولًا');
  // الملف السابق لهذا البند (بند الرفع وحده): استبداله يحذفه من المخزن بعد حفظ الجديد، فلا يبقى ملف بلا صف يشير إليه
  const prev: any = r.kind === 'upload'
    ? (await db.from('participant_requirements').select('status, evidence_path, answers').eq('participant_id', p.id).eq('requirement_id', r.id).maybeSingle()).data : null;
  const dropFile = async (path: unknown) => {
    const f = privateFile(path, p.id);
    if (!f || f.kind !== 'evidence') return;
    // تعذّر الحذف لا يُسقط الحفظ: يُسجَّل فيُحذف يدويًّا، والصف يشير إلى الملف الجديد على كل حال
    const err = await storage.from(BUCKET).remove([f.path]).then((x: any) => x.error, (e: unknown) => e);
    if (err) console.error('evidence remove:', (err as Error)?.message || err, f.path);
  };
  // ما اعتمده المستشار لا يُستبدل ملفه (canReplaceFile، الحكم نفسه الذي يخفي الزر في الواجهة). الملف الذي رُفع للتو
  // ولم يُحفظ يُحذف، فلا يبقى يتيمًا
  if (prev?.evidence_path && !canReplaceFile({ status: prev.status, needs_review: r.needs_review })) {
    if (evidence !== prev.evidence_path) await dropFile(evidence);
    throw new Fail(REPLACE_REFUSED_AR, 409, 'reviewed');
  }
  const undo = b.undo === true && !r.needs_review;
  const status = undo ? 'pending' : r.needs_review ? 'submitted' : 'done';
  const now = new Date().toISOString();
  const replaced = !!prev?.evidence_path && !!evidence && prev.evidence_path !== evidence;
  const { error: saveErr } = await db.from('participant_requirements').upsert({
    participant_id: p.id, requirement_id: r.id, status,
    evidence_path: evidence, note: b.note ? String(b.note).slice(0, 1000) : null,
    completed_at: status === 'done' ? now : null,
    // اسم الملف ووقت رفعه مع صفه (upload-file.js). الملف نفسه بلا تغيير يحتفظ بوصفه
    ...(r.kind === 'upload' ? { answers: evidence && evidence === prev?.evidence_path && prev?.answers?.file ? prev.answers : fileAnswers(b.evidence_name, now) } : {}),
  });
  if (saveErr) {
    // لم يُحفظ الصف: الملف الجديد بلا صف يشير إليه، فيُحذف
    if (r.kind === 'upload' && evidence !== prev?.evidence_path) await dropFile(evidence);
    must({ data: null, error: saveErr });
  }
  // وقت التسليم للمراجعة، لسطر «سلّموا ما ينتظر مراجعتك» في «منذ آخر زيارة»: كتابة ثانية بعد نجاح الأولى لا تُسقطها (cohort-times.ts)
  if (status === 'submitted') await stampSubmitted(p.id, r.id);
  if (replaced) {
    // الاستبدال يُسجَّل بمساريه واسميه قبل حذف القديم: السجل يبقى شاهدًا على ما كان، وفتح الإدارة له مسجَّل بمساره
    await audit('participant', p.id, 'requirement.file-replace', 'participants', p.id,
      { requirement: r.id, path: prev.evidence_path, name: prev.answers?.file?.name || null, status: prev.status },
      { requirement: r.id, path: evidence, name: fileAnswers(b.evidence_name, now).file.name, status });
    await dropFile(prev.evidence_path);
  }
  return { success: true, ...(await mePayload(p)) };
}

export async function passkeyDismiss(p: any) {
  await db.from('participants').update({ passkey_dismissed_at: new Date().toISOString() }).eq('id', p.id);
  return { success: true };
}

// ── 7. الكتاب الشخصي ──
// يُفتح بعد اعتماد المستوى. المحتوى يُرسل بابًا بابًا بعد تصفيته بمستوى
// المشارك، ويُسجَّل كل فتح في handbook_views. العرض في المتصفح رسم على
// لوحة (canvas) بعلامة مائية باسم المشارك، فلا نص قابل للنسخ في الصفحة.
const HANDBOOK_VIEWS_PER_HOUR = 120;

export async function approvedLevels(p: any) {
  return (await approvedState(p)).levels;
}
// أدلة أقدم على الاعتماد الأول من approved_at الحالي: أول قيد اعتماد أو فتح بمستوى مبدئي في سجل التدقيق، وأول تسليم نموذج.
// بقيد الفتح يبقى since كما هو بعد إثبات المستوى، فلا يصير صاحب رحلة مفتوحة «جديدًا»
// تعذّر القراءة يعيد قائمة فارغة (since من التسكينات وحدها)
export async function approvalEvidence(participantId: string): Promise<string[]> {
  const [log, sub] = await Promise.all([
    db.from('audit_log').select('created_at').eq('entity', 'participants').eq('entity_id', participantId).in('action', ['placement.approve', 'placement.open'])
      .order('created_at', { ascending: true }).limit(1).maybeSingle().then((r: any) => r.data?.created_at, () => null),
    db.from('model_submissions').select('submitted_at').eq('participant_id', participantId).not('submitted_at', 'is', null)
      .order('submitted_at', { ascending: true }).limit(1).maybeSingle().then((r: any) => r.data?.submitted_at, () => null),
  ]);
  return [log, sub].filter(Boolean) as string[];
}
// المستويات ومعها أول اعتماد للمسار (since): به تُعرف حقول صارت مطلوبة لمن بدأ بعد ترحيل (required_after في fieldsFor)
export async function approvedState(p: any) {
  const [pl, earlier] = await Promise.all([db.from('placements').select(PLACEMENT_COLS).eq('participant_id', p.id), approvalEvidence(p.id)]);
  const a = approvalOf(must(pl) ?? [], earlier);
  if (!a.opened) throw new Fail('يُفتح كتابك بعد اعتماد مسارك', 403, 'locked');
  // measured: مستوياته كما قيست. مستوى المحتوى الموحّد للدفعة يحدد كتابه، ومسار مبادرته من قياسه (capstone.ts levelsOf)
  return { levels: await contentLevelsFor(p, a.levels as Record<string, string>), measured: a.levels as Record<string, string>, since: a.since };
}

// نقاط المشارك ولقبه من سجل النقاط
export async function pointsOf(participantId: string) {
  const rows = must(await db.from('points_ledger').select('source, ref_id, points, note, created_at')
    .eq('participant_id', participantId).order('created_at', { ascending: false })) ?? [];
  const total = rows.reduce((a: number, r: any) => a + (r.points || 0), 0);
  return { total, rank: rankFor(total), ledger: rows };
}

// يمنح النقاط مرة واحدة لكل إنجاز (قيد فريد على المصدر والمرجع)
export async function award(participantId: string, source: string, refId: string, points: number, note: string) {
  if (!points) return 0;
  const { error } = await db.from('points_ledger').insert({ participant_id: participantId, source, ref_id: refId, points, note });
  if (!error) return points;
  // المنح المكرر يمنعه القيد الفريد (23505) وهذا مقصود؛ أي خطأ آخر يُسجَّل فلا تضيع النقاط بصمت
  if (error.code !== '23505') {
    console.error('award', { participantId, source, refId, error });
    await audit('system', null, 'points.award-failed', 'points_ledger', participantId, null, { source, ref_id: refId, points, code: error.code, message: error.message }).catch(() => {});
  }
  return 0;
}

/** زمن أبواب المشارك وفصوله بالدقائق على مساره: التقدير الذي تقرؤه لوحة البناء نفسه (sprint-library.ts) */
export async function sprintTime(p: any) {
  const key = trackKey(await approvedLevels(p));
  const loads = key ? await import('./sprint-library.ts').then((m) => m.liveSprintLoads()) : null;
  return { success: true, time: (key && loads?.[key]) || null };
}

export async function handbookToc(p: any) {
  const { levels, measured } = await approvedState(p);
  const examples = examplesFor(p).catch(() => null);   // المبادرات المحلولة في المكتبة، بمفاتيح الرؤية نفسها التي تحكمها في «مبادرتي»
  const [mods, prog, models, subs, pts, reads] = await Promise.all([
    db.from('handbook_modules').select('id, dimension, chapter_key, sort, title_ar, min_level, body_md, quiz_md'),
    db.from('handbook_progress').select('module_id, quiz_score, quiz_total, completed_at').eq('participant_id', p.id),
    db.from('learning_models').select('id, dimension, sort, min_level, active, points, scopes'),
    db.from('model_submissions').select('model_id, status, answers').eq('participant_id', p.id),
    pointsOf(p.id),
    db.from('reading_progress').select('module_id, words, active_seconds, slices').eq('participant_id', p.id),
  ]);
  // ترتيب أطر الكتاب ومسرد كل إطار من بطاقة المسار (إطار الأولوية أولًا)
  const key = trackKey(levels);
  const track = key ? trackManifest(key, await participantPriority(p.id, levels).catch(() => null)) : null;
  const ownKey = trackKey(measured);
  const card = track?.card ?? null;
  const order = card?.handbook.order || ['milestone', 'impact', 'leadership'];
  const started = new Set([...(prog.data || []), ...(reads.data || [])].map((r: any) => String(r.module_id)));
  const chapters = handbookModulesFor(must(mods) ?? [], levels, started).sort((a: any, b: any) => order.indexOf(a.dimension) - order.indexOf(b.dimension) || a.sort - b.sort);
  const done = Object.fromEntries((prog.data || []).map((r: any) => [r.module_id, r]));
  const fresh = new Set((await unseenNew(p.id).catch(() => ({ handbook: [] as string[] }))).handbook || []);
  const read = Object.fromEntries((reads.data || []).map((r: any) => [r.module_id, r]));
  const mine = modelsFor(models.data || [], levels, p.work_scope, answeredModels(subs.data || []));
  const submitted = new Set((subs.data || []).filter((s: any) => s.status !== 'draft').map((s: any) => s.model_id));
  return {
    success: true,
    // الكتاب عام: يُعرض رمز المسار فقط
    code: trackKey(levels),
    chapters: chapters.map((m: any) => ({
      // chapter_key: إحالة فصول وثيقة المبادرة إلى الباب نفسه (anatomy.json)، فيقفز إليه المشارك من فصله
      id: m.id, dimension: m.dimension, chapter_key: m.chapter_key, title: m.title_ar, quiz: quizFor(m.quiz_md, levels[m.dimension], p.work_scope).length,
      // «جديد في مستواك»: باب أضافه مسار جديد ولم يفتحه بعد (participant_new_items)
      new: fresh.has(String(m.id)),
      done: done[m.id] ? { score: done[m.id].quiz_score, total: done[m.id].quiz_total, at: done[m.id].completed_at } : null,
      // تعريف واحد لإتمام الباب مع الرحلة (readingStatus): قراءة فعلية ثم الاختبار. الكتاب كان يعدّ الاختبار وحده
      // فيقول «أتممت 1 من 22» والرحلة «قرأت 0 من 22» (التدقيق 2026-11-10، البند 7.2)
      ...chapterCompletion(readingVerdict(read[m.id]), !!done[m.id]),
    })),
    models: { total: mine.length, submitted: mine.filter((m: any) => submitted.has(m.id)).length,
      points: mine.reduce((a: number, m: any) => a + (m.points || 0), 0) },
    points: { total: pts.total, rank: pts.rank },
    name: p.full_name,
    card: card ? { type: card.handbook.type, order: card.handbook.order, deepened: card.handbook.deepened, frameworks: card.handbook.frameworks } : null,
    // ملحق الأدوات للدفعات المفعّل لها (تصور استقبال الأدوات v2، T4): أسماؤها وأجزاؤها بلا متن، ويُفتح كل منها بـ tools.get
    tool_pages: await import('./tools.ts').then((m) => m.bookTools(p, levels, false)).catch(() => []),
    library: { examples: libraryExamples(ownKey ? trackManifest(ownKey, null).density.examples : undefined, await examples) },
  };
}

// البحث في كتابه كله: المقتطف وحده يخرج، ومن أبواب مساره بنصها المصفّى بمستواه، فلا يصل بحث إلى ما لا يفتحه الكتاب
const SEARCH_HITS = 30;
export async function handbookSearch(p: any, b: Body) {
  const q = String(b.q || '').trim().slice(0, 80);
  if (normalizeAr(q).length < 2) return { success: true, hits: [] };
  const levels = await approvedLevels(p);
  const mods = must(await db.from('handbook_modules').select('*').order('sort')) as any[] ?? [];
  const mine = handbookModulesFor(mods, levels, await startedChapters(p.id)).map((m: any) => ({ id: m.id, title: m.title_ar, md: filterHandbookMd(withBridges(m), levels[m.dimension], p.work_scope, levels) }));
  const sections = (c: any) => bookSections(c.md).map((s: any) => ({ key: s.key, title: s.title, md: s.parts.map((x: any) => x.md).join('\n') }));
  return { success: true, hits: searchBook(mine, q, sections, SEARCH_HITS).map((h: any) => ({ id: h.c.id, chapter: h.c.title, section: h.s.title ? h.s.key : '', snip: h.snip })) };
}

export async function handbookChapter(p: any, b: Body, ctx: Ctx) {
  const levels = await approvedLevels(p);
  const hourAgo = new Date(Date.now() - 36e5).toISOString();
  const { count } = await db.from('handbook_views').select('id', { count: 'exact', head: true })
    .eq('participant_id', p.id).gte('viewed_at', hourAgo);
  if ((count ?? 0) >= HANDBOOK_VIEWS_PER_HOUR) throw new Fail('فتحت صفحات كثيرة خلال ساعة، تابع بعد قليل', 429, 'rate');
  const m = must(await db.from('handbook_modules').select('*').eq('id', String(b.id)).maybeSingle());
  if (!m || !handbookModulesFor([m], levels, await startedChapters(p.id)).length) throw new Fail('هذا الباب لا يخص مسارك', 404);
  await db.from('handbook_views').insert({ participant_id: p.id, module_id: m.id, ip: ctx.ip, user_agent: ctx.ua });
  const [{ data: done }, { data: rd }] = await Promise.all([
    db.from('handbook_progress').select('*').eq('participant_id', p.id).eq('module_id', m.id).maybeSingle(),
    db.from('reading_progress').select('words, active_seconds, slices').eq('participant_id', p.id).eq('module_id', m.id).maybeSingle(),
  ]);
  return {
    success: true,
    reading: readingVerdict(rd),
    chapter: { id: m.id, dimension: m.dimension, chapter_key: m.chapter_key, title: m.title_ar, md: filterHandbookMd(withBridges(m), levels[m.dimension], p.work_scope, levels) },
    // الأسئلة بلا الإجابات الصحيحة، وخياراتها مخلوطة بترتيب ثابت لهذا المشارك؛ التصحيح على الخادم فقط
    quiz: shuffleQuiz(quizFor(m.quiz_md, levels[m.dimension], p.work_scope), p.id + m.id).map((q: any) => ({ q: q.q, options: q.options })),
    reflection: m.reflection_ar || '',
    done: done ? { score: done.quiz_score, total: done.quiz_total, reflection: done.reflection, apply: done.reflection_apply ?? '', at: done.completed_at } : null,
    watermark: `${p.full_name} · ${p.email}`,
  };
}

// قراءة الفصل الأول أثناء الانتظار (تصور المرحلة 2، 2.5): قراءة فقط، بلا اختبار ولا عرض يُسجَّل ولا تقدم. الإتمام
// (handbook.complete) والقراءة المحتسبة (handbook.ping) والكتاب نفسه في GATE_PROGRAM، فلا يُحتسب شيء قبل الاعتماد
export async function handbookPreview(_p: any) {
  const mods = must(await db.from('handbook_modules').select('id, dimension, chapter_key, sort, title_ar, min_level, body_md')) as any[] ?? [];
  const m = firstSharedModule(mods);
  if (!m) throw new Fail('لا فصل متاح للقراءة الآن', 404, 'none');
  return { success: true, preview: true, chapter: { id: m.id, dimension: m.dimension, title: m.title_ar, md: commonHandbookMd(m.body_md) } };
}

// نسخة شخصية PDF من الكتاب: أبواب المسار نفسها المصفّاة بمستوى المشارك،
// برقم إصدار يُطبع في العلامة المائية لكل صفحة. ثلاث نسخ يوميًا.
const HANDBOOK_EXPORTS_PER_DAY = 3;
export async function handbookExport(p: any, ctx: Ctx, b: Body = {}) {
  const levels = await approvedLevels(p);
  const dayAgo = new Date(Date.now() - 864e5).toISOString();
  // إعادة المحاولة والمقاس الآخر نسخة واحدة: رقم نسخة أصدرها هو خلال اليوم يُعاد به الكتاب، ولا يُحسب إصدار جديد
  // (كان الفشل بعد الإصدار يستهلك واحدة من حصة اليوم بلا ملف). كل طلب يبقى مسجلًا في سجل الأحداث برقمه
  const asked = String(b?.ref || '');
  const { data: again } = /^MI-BK-\d{8}-[A-Z0-9]{5}$/.test(asked)
    ? await db.from('handbook_exports').select('ref, created_at').eq('participant_id', p.id).eq('ref', asked).gte('created_at', dayAgo).maybeSingle()
    : { data: null };
  const { count } = again ? { count: 0 } : await db.from('handbook_exports').select('id', { count: 'exact', head: true })
    .eq('participant_id', p.id).gte('created_at', dayAgo);
  if ((count ?? 0) >= HANDBOOK_EXPORTS_PER_DAY) throw new Fail('بلغت حد النسخ اليومي (3 نسخ). تتاح نسخة جديدة بعد 24 ساعة', 429, 'rate');
  const [mods, models] = await Promise.all([
    db.from('handbook_modules').select('id, dimension, chapter_key, sort, title_ar, min_level, body_md, reflection_ar'),
    db.from('learning_models').select('*'),
  ]);
  // قاعدة «لا فقد»: أداة كتب فيها المشارك قبل أن يُرفع مستواها تبقى في نسخته
  const { data: answered } = await db.from('model_submissions').select('model_id, answers').eq('participant_id', p.id);
  const chapters = handbookModulesFor(must(mods) ?? [], levels, await startedChapters(p.id));
  if (!chapters.length) throw new Fail('لا أبواب في كتابك بعد', 404);
  const now = again ? new Date((again as any).created_at) : new Date();
  const ref = again ? String((again as any).ref) : `MI-BK-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${randomToken(8).replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 5).padEnd(5, 'X')}`;
  if (!again) must(await db.from('handbook_exports').insert({ ref, participant_id: p.id, chapters: chapters.length, ip: ctx.ip, user_agent: ctx.ua }));
  await audit('participant', p.email, 'handbook.export', 'participants', p.id, null, { ref, chapters: chapters.length, ...(again ? { again: true } : {}) });
  return {
    success: true,
    book: {
      // الكتاب عام: لا شيء من بيانات المسار إلا رمزه
      ref, issued_at: now.toISOString(), name: p.full_name, email: p.email, code: trackKey(levels),
      chapters: chapters.map((m: any) => ({ id: m.id, dimension: m.dimension, title: m.title_ar, md: filterHandbookMd(withBridges(m), levels[m.dimension], p.work_scope, levels), reflection: m.reflection_ar || '' })),
      tools: modelsFor(models.data || [], levels, p.work_scope, answeredModels(answered || [])).map((m: any) => ({ dimension: m.dimension, title: m.title_ar, summary: m.summary_ar || '', when: m.when_ar || '', steps: m.steps_ar || '', source: m.source_ar || '' })),
      // ملحق الأدوات منفصلًا عن «عدّة القائد» (قرار المالك 2026-12-12): للدفعات المفعّل لها وحدها، ومتنه مرشّح بمستواه
      tool_pages: await import('./tools.ts').then((m) => m.bookTools(p, levels, true)).catch(() => []),
    },
  };
}

// إتمام الباب: يصحح الاختبار، ويحفظ التأمل، ويمنح النقاط أول مرة فقط
export async function handbookComplete(p: any, b: Body) {
  const levels = await approvedLevels(p);
  const m = must(await db.from('handbook_modules').select('id, dimension, min_level, body_md, quiz_md, title_ar').eq('id', String(b.id)).maybeSingle());
  if (!m || !handbookModulesFor([m], levels, await startedChapters(p.id)).length) throw new Fail('هذا الباب لا يخص مسارك', 404);
  // بالترتيب نفسه الذي عُرض به، فرقم الإجابة ورقم الصحيحة في النتيجة من القائمة المعروضة
  const quiz = shuffleQuiz(quizFor(m.quiz_md, levels[m.dimension], p.work_scope), p.id + m.id);
  const g = gradeQuiz(quiz, b.answers);
  if (quiz.length && (!Array.isArray(b.answers) || b.answers.length < quiz.length || b.answers.some((x: any) => x === null || x === undefined))) {
    throw new Fail('أجب عن كل الأسئلة أولًا');
  }
  const reflection = String(b.reflection || '').trim().slice(0, 4000) || null;
  // جواب «أين ستطبقه؟» (تصور المرحلة 3 §5.3): يمنح الإضافة مع تأمل له معنى. قبل 20261129190000 يُحفظ التأمل وحده
  const apply = String(b.apply || '').trim().slice(0, 1000) || null;
  const { data: prev } = await db.from('handbook_progress').select('quiz_score, quiz_total').eq('participant_id', p.id).eq('module_id', m.id).maybeSingle();
  // أول محاولة هي التي تُحتسب؛ الإعادة للتعلم وتحديث التأمل فقط
  if (prev) {
    await db.from('handbook_progress').update({ reflection }).eq('participant_id', p.id).eq('module_id', m.id);
    // إعادة الاختبار لا تغيّر الدرجة المحتسبة، لكنها تُسجَّل: كانت تمر بلا أثر، وهي دليل تعلّم يظهر في خط الملف الزمني
    await audit('participant', p.id, 'handbook.quiz-retry', 'participants', p.id, null, { module_id: m.id, score: g.score, total: g.total });
  }
  else {
    // D02: إصدار الدفعة وبصمة الاختبار والإجابات نصًا (السؤال والخيار المختار)، لتصويب عادل لا ينقص أحدًا.
    // الختم إلزامي: null لدفعة بلا إصدار وحدها، وخطأ القراءة أو الحفظ يرمي فلا تُحفظ نتيجة بلا ختمها
    const row = { participant_id: p.id, module_id: m.id, quiz_score: g.score, quiz_total: g.total, reflection };
    const stamp = { content_release: (await releaseOf(p))?.id ?? null, quiz_fingerprint: await sha256Hex(String(m.quiz_md || '')),
      quiz_answers: quiz.map((x: any, i: number) => ({ q: x.q, a: x.options[Number(b.answers?.[i])] ?? null })) };
    must(await db.from('handbook_progress').insert({ ...row, ...stamp }));
    // ثالث باب بدرجة دون النصف: ملاحظة واحدة في ملفه تُبلَّغ له (notice-rules.js)، لا عند كل باب
    if (g.total > 0 && g.score / g.total < QUIZ_LOW_SHARE) {
      const { data: all } = await db.from('handbook_progress').select('quiz_score, quiz_total').eq('participant_id', p.id);
      const low = quizLowCount(all || []);
      if (low === QUIZ_LOW_COUNT) await recordObservation(p.id, { code: 'quiz_low', ref: String(QUIZ_LOW_COUNT), ...RULES.quiz_low({ count: low }) });
    }
  }
  // جواب «أين ستطبقه؟» كتابة مستقلة بعد الختم: الختم الإلزامي لا يتسامح، والعمود قبل ترحيله لا يُسقط الإتمام (خطؤه يُسجَّل)
  if (apply || prev) {
    const { error } = await db.from('handbook_progress').update({ reflection_apply: apply }).eq('participant_id', p.id).eq('module_id', m.id);
    if (error) console.error('reflection_apply:', error.message);
  }
  const gained = prev ? 0 : await award(p.id, 'chapter', m.id, chapterPoints(g.score, reflection, apply), m.title_ar);
  const pts = await pointsOf(p.id);
  return { success: true, ...g, first: !prev, counted: prev || { quiz_score: g.score, quiz_total: g.total }, gained, points: { total: pts.total, rank: pts.rank } };
}

// ── حقول نموذج كما سُئل عنها المشارك نفسه (myModel)، لمن يقرأ إجاباته من الخبراء (ملاحظة الخبير N3) ──
// النموذج الخام فيه حقول لم يُسأل عنها التأسيسي (min_level، hide_beginner_after، أعمدة columns_beginner)، فكانت تظهر للخبير
// «·» على كل بطاقة. المصدر هنا fieldsFor نفسه بمستوى المشارك ونطاقه وأولويته واعتماده: ما لم يُسأل عنه لا يظهر،
// وما كتبه قبل رفع مستواه يبقى ظاهرًا («لا فقد»)، والجداول بأعمدته وعناوينه. تعذّر الحساب: الحقول الخام كما كانت (قراءة لا قرار)
export async function fieldsAsAsked(pid: string, m: { dimension?: string; fields?: any[] } | null, answers: any) {
  const raw = m?.fields || [];
  if (!m || !pid) return raw;
  try {
    const p = must(await db.from('participants').select('*').eq('id', pid).maybeSingle()) as any;
    if (!p) return raw;
    const { levels, since } = await approvedState(p);
    const priority = await participantPriority(p.id, levels);
    return fieldsFor(raw, levels[m.dimension as string], p.work_scope, m.dimension === priority, answers || null, keptModel(m, levels), since);
  } catch (err) {
    if ((err as any)?.code !== 'locked') console.warn('fieldsAsAsked:', (err as Error)?.message || err);
    return raw;
  }
}

// ── 8. النماذج التعليمية ──
async function myModel(p: any, id: unknown) {
  // الثلاث معًا (ب2 من تصور السرعة): قراءات db تعيد خطأها ولا ترميه، فيبقى رفض المسار غير المعتمد أول ما يصل، ثم خطأ النموذج
  const [{ levels, since }, found, mine] = await Promise.all([
    approvedState(p),
    db.from('learning_models').select('*').eq('id', String(id || '')).maybeSingle(),
    db.from('model_submissions').select('model_id, answers').eq('participant_id', p.id).eq('model_id', String(id || '')).maybeSingle(),
  ]);
  const m = must(found);
  // قاعدة «لا فقد»: ما كتبه المشارك في فصل أو حقل رُفع مستواه بعده يبقى ظاهرًا له، غير مطلوب (fieldsFor)
  const sub = m ? mine.data : null;
  if (!m || !modelsFor([m], levels, p.work_scope, answeredModels(sub ? [sub] : [])).length) throw new Fail('هذا النموذج لا يخص مسارك', 404);
  // الحقول كما تخص المشارك: بمستواه في بُعد النموذج ونطاق عمله
  const priority = await participantPriority(p.id, levels);
  // level: مستوى المشارك في بُعد النموذج، يحدد صورة دليل الحقل في الواجهة (leaders-app/src/guide.js)
  return { ...beginnerTitle(m, levels[m.dimension]), level: levels[m.dimension] || null, top_level: topLevel(levels), fields: fieldsFor(m.fields, levels[m.dimension], p.work_scope, m.dimension === priority, (sub as any)?.answers || null, keptModel(m, levels), since),
    // نوع المبادرة (م6): خياراته بما يتيحه البرنامج (typedModel)، واختيار المشارك الحالي يبقى ظاهرًا («لا فقد»)
    current_type: m.key === CHARTER_KEY ? (sub as any)?.answers?.[INITIATIVE_TYPE_FIELD] ?? null : null };
}

// خيارات نوع المبادرة في البطاقة بما يتيحه البرنامج (capstone_settings.initiative_types)، ولا تُقرأ الإعدادات لغير البطاقة
async function typedModel(p: any, m: any) {
  const { current_type, ...rest } = m;
  if (m.key !== CHARTER_KEY || !m.fields.some((f: any) => f.key === INITIATIVE_TYPE_FIELD)) return rest;
  const allowed = (await capstoneSettingsOf(p)).initiative_types;
  return { ...rest, fields: m.fields.map((f: any) => initiativeTypeField(f, allowed, current_type)) };
}

// أعلى مستويات المشارك في الأبعاد: به تعرف الواجهة أن الصورة التأسيسية بسبب البُعد وحده فتفسّرها (guide.js guidanceView)
const LEVEL_RANK: Record<string, number> = { beginner: 0, intermediate: 1, advanced: 2 };
export const topLevel = (levels: Record<string, string>) => Object.values(levels || {}).reduce<string | null>((a, l) => (l in LEVEL_RANK && (a == null || LEVEL_RANK[l] > LEVEL_RANK[a]) ? l : a), null);

// اسم المبادرة من مصدره الوحيد: بطاقة المبادرة في مكتبة النماذج
export async function initiativeFor(participantId: string) {
  return (await charterBindsFor(participantId)).initiative;
}
// مصادر الربط من البطاقة: اسم المبادرة وهدفها الأكبر (charterBinds)، فيُقرأ الهدف في المعالم للتأسيسي ولا يُكتب مرتين (م3)
export async function charterBindsFor(participantId: string) {
  const { data } = await db.from('model_submissions').select('answers, learning_models!inner(key)')
    .eq('participant_id', participantId).eq('learning_models.key', CHARTER_KEY).maybeSingle();
  return charterBinds((data as any)?.answers);
}

// فصول الوثيقة تُقفل ما دامت الوثيقة عند المستشار أو الراعي أو معتمدة
export const CAPSTONE_LOCKED = ['submitted', 'accepted', 'approved'];
// طلب تحديث الجوهر المعلق بعد الاعتماد (المرحلة 4): يفتح فصول الوثيقة على الإجابات الحية نسخةَ عمل (coreEditable)،
// وتبقى اللقطة المعتمدة هي المنشورة. قبل الترحيل لا عمود، فيُقرأ بلا طلب. cfg: إعداد البرنامج بعد القبول أو الاعتماد وحده
// (post_approval_edits يغلق الفصل الختامي بقيمة off، المرحلة 5)، وقبلهما لا يُقرأ
export async function capstoneEdit(p: { id: string; organization_id?: string | null }, strict = false): Promise<{ status: string; pending: boolean; cfg: unknown; request: any }> {
  const { data } = await db.from('capstones').select('*').eq('participant_id', p.id).maybeSingle();
  const status = (data as any)?.status || 'draft';
  const cfg = CLOSING_AFTER.includes(status) ? await capstoneSettingsOf(p) : null;
  // طلب التعديل المفتوح على الوثيقة المعادة (الوثيقة الحية، المرحلة الثانية): ما خارج نطاقه يبقى مقفلًا (chapterOpen)
  const request = status === 'returned' ? await openChangeRequestOf(p.id, strict) : null;
  return { status, pending: coreEditable((data as any)?.status, pendingOf(data)), cfg, request };
}
// طلب التعديل المفتوح للمشارك، أو null. قبل الترحيل 20261204100200 (الجدول غائب) لا قيد، فتبقى الإعادة كما كانت.
// تعذّر القراءة لغير ذلك: القراءة للعرض تمضي بلا طلب، والحفظ (strict) يُرد حتى لا يفتح الخطأ العابر ما لم يُطلب تعديله
export async function openChangeRequestOf(participantId: string, strict = false): Promise<any | null> {
  let r: any;
  try {
    r = await db.from('capstone_change_requests').select('*').eq('participant_id', participantId).eq('status', 'open').order('created_at', { ascending: false }).limit(1);
  } catch (e) {
    r = { error: e };
  }
  if (r.error) {
    if (missingTable(r.error)) return null;
    console.error('capstone change request:', r.error?.message || r.error);
    if (strict) throw new Fail(CHANGE_REQUEST_AR.busy, 503, 'busy');
    return null;
  }
  return ((r.data || []) as any[])[0] || null;
}
/** فصل الوثيقة المعادة خارج نطاق طلب التعديل المفتوح: لا يُعدَّل حتى يُغلق الطلب @param {any} m @param {any} edit */
const outsideRequest = (m: any, edit: any) => m.capstone_sort != null && edit?.status === 'returned' && !chapterOpen(edit?.request, m.key);
export async function capstoneStatus(participantId: string) {
  const { data } = await db.from('capstones').select('status').eq('participant_id', participantId).maybeSingle();
  return (data as any)?.status || 'draft';
}

export async function modelsList(p: any) {
  const { levels, since } = await approvedState(p);
  const [models, subs, pts, priority] = await Promise.all([
    db.from('learning_models').select('id, dimension, key, sort, title_ar, icon, summary_ar, min_level, points, active, fields, scopes, capstone_sort'),
    db.from('model_submissions').select('model_id, status, rating, bonus, answers, submitted_at, updated_at').eq('participant_id', p.id),
    pointsOf(p.id),
    participantPriority(p.id, levels),
  ]);
  const by = Object.fromEntries((subs.data || []).map((s: any) => [s.model_id, s]));
  return {
    success: true,
    // تقدم كل نموذج: الحقول الإلزامية المكتملة من مجموعها، دون إرسال الإجابات نفسها
    // قاعدة «لا فقد»: الفصل الذي كتب فيه المشارك يبقى في قائمته وإن رُفع مستواه بعده، وحقوله غير مطلوبة
    models: modelsFor(must(models) ?? [], levels, p.work_scope, answeredModels(subs.data || [])).map(({ fields: all, scopes: _s, capstone_sort, ...m }: any) => {
      const sub = by[m.id];
      const fields = fieldsFor(all, levels[m.dimension], p.work_scope, m.dimension === priority, sub?.answers || null, keptModel(m, levels), since);
      // optional-exempt: حقول نموذج لا أنشطة
      const total = fields.filter((f: any) => f.required !== false).length;
      const filled = total - missingFields(fields, sub?.answers || {}).length;
      return { ...m, capstone: capstone_sort != null, fields_n: fields.length, progress: { filled, total },
        submission: sub ? { status: sub.status, rating: sub.rating, bonus: sub.bonus, submitted_at: sub.submitted_at, updated_at: sub.updated_at } : null };
    }),
    points: { total: pts.total, rank: pts.rank },
    // من يراجع نماذجه (model-review.js): نص حالة البطاقة «بانتظار اعتماد المستشار/فريق البرنامج»
    reviewer: reviewerKind(await advisorOf(p).catch(() => ({ id: '?' }))),
  };
}

// الجداول المستوردة: صفوف المصدر بأعمدة هذا الجدول، ليستوردها المشارك بنقرة
async function importsFor(p: any, fields: any[]) {
  const want = fields.filter((f: any) => f.type === 'table' && f.import?.model);
  if (!want.length) return {};
  const keys = [...new Set(want.map((f: any) => f.import.model))];
  const { data } = await db.from('model_submissions').select('answers, learning_models!inner(key, title_ar, fields)')
    .eq('participant_id', p.id).in('learning_models.key', keys);
  const src = Object.fromEntries((data || []).map((r: any) => [r.learning_models.key, r]));
  // اسم المصدر ولو لم يُكتب فيه بعد، فيقول السطر «اكتب صفوف سجل المنافع أولًا» لا «النموذج المصدر» (تقييم سفراء T3)
  const missingKeys = keys.filter((k) => !src[k]);
  const { data: named } = missingKeys.length ? await db.from('learning_models').select('key, title_ar').in('key', missingKeys) : { data: [] as any[] };
  const titleOf = Object.fromEntries((named || []).map((r: any) => [r.key, r.title_ar]));
  const out: Record<string, any> = {};
  for (const f of want) {
    const s = src[f.import.model];
    const sf = (s?.learning_models?.fields || []).find((x: any) => x.key === f.import.field);
    out[f.key] = { model: f.import.model, title: s?.learning_models?.title_ar || titleOf[f.import.model] || null,
      rows: s && sf ? importRows(f.columns, sf.columns, s.answers?.[f.import.field]) : [] };
  }
  return out;
}

// بداية نافذة التدريب للمشارك من خطة دفعته (personalCohort وstageWindows، كما تقرؤها رحلته)، أو null بلا جدول
async function trainingFromOf(p: any): Promise<string | null> {
  try {
    const def: any = await journeyDefinition(p);
    const mine = personalCohort(def.cohort || {}, p.is_demo ? null : (p.joined_at || p.created_at || null));
    if (!mine?.starts_on || mine?.is_default) return null;
    const w = stageWindows(def.stages, mine) as Record<string, any>;
    // برنامج السبرنتات: التدريب يبدأ بأول سبرنت
    const first = (def.stages || []).filter(isSprint).sort((a: any, b: any) => (a.sort ?? 0) - (b.sort ?? 0))[0];
    return (w.training || (first && w[first.key]))?.from || null;
  } catch { return null; }
}

export async function cohortStartOf(p: any): Promise<string | null> {
  try {
    const { cohort } = await cohortOf(p);
    const c: any = cohort;
    return c && !c.is_default && c.starts_on ? String(c.starts_on).slice(0, 10) : null;
  } catch { return null; }
}

// بداية دفعة مشارك بمعرّفه، لمن يقرأ بطاقته من الخبراء (N8): تاريخ الأسبوع بجانب رقمه. تعذّر القراءة: null فيبقى الرقم وحده
export async function cohortStartById(pid: string): Promise<string | null> {
  try {
    const p = must(await db.from('participants').select('*').eq('id', pid).maybeSingle());
    return p ? await cohortStartOf(p) : null;
  } catch { return null; }
}

// القراءة المتطابقة مرة واحدة في الفتح (withSharedReads)، كما في mePayload
export const modelGet = (p: any, b: Body) => withSharedReads(() => readModel(p, b));
async function readModel(p: any, b: Body) {
  const m = await typedModel(p, await myModel(p, b.id));
  // المستقل كله معًا (ب2 من تصور السرعة)
  const isCharter = m.key === CHARTER_KEY, isAgreement = m.key === AGREEMENT_KEY;
  const [{ sub, decided }, binds, edit, examples, cohortStart, reviewer, agreement, imports, devHint, cardGate] = await Promise.all([
    // decided_by: من قرر فعلًا في المقروء أو المعاد (decidersOf)، يقرؤه المشارك بالدور وحده («فريق البرنامج» للإدارة)
    (async () => {
      const { data: sub } = await db.from('model_submissions').select('*').eq('participant_id', p.id).eq('model_id', m.id).maybeSingle();
      const decided = sub && ['reviewed', 'returned'].includes((sub as any).status) ? (await decidersOf(['submission.review'], [(sub as any).id]).catch(() => ({} as Record<string, string>)))[(sub as any).id] : null;
      return { sub, decided };
    })(),
    charterBindsFor(p.id),
    m.capstone_sort != null ? capstoneEdit(p) : null,
    m.capstone_sort != null ? examplesFor(p) : null,
    // مرساة الأسابيع (م6.4): بداية دفعة المشارك إن كانت لها بداية وليست المفتوحة العامة، وإلا تبقى الأسابيع أرقامًا
    m.capstone_sort != null || isAgreement || isCharter ? cohortStartOf(p) : null,
    // من يراجع نماذجه: مستشاره، وبلاه فريق البرنامج (model-review.js). تعذّر القراءة يبقي النص الافتراضي (المستشار)
    advisorOf(p).catch(() => ({ id: '?' })).then(reviewerKind),
    // تأكيد المدير الاختياري (المرحلة 2): تعذّر قراءته لا يوقف البطاقة
    isAgreement ? Promise.all([trainingFromOf(p), import('./agreement-confirm.ts').then((A) => A.confirmFor(p)).catch(() => ({ enabled: false }))]) : null,
    importsFor(p, m.fields),
    // خطة التطوير موصولة بالقياس (المرحلة 5): أضعف جدارتين من القياس المبدئي اقتراحًا فوق حقلها، والنص للمشارك
    m.key === DEV_PLAN_FIELD.chapter ? devPlanHintFor(p.id) : null,
    // بوابة البطاقة من إعداد الدفعة (cardGateOf): تختار بها ورقة البطاقة سطرها (cardReadLineAr)، وتعذّر القراءة يعني الأصل provisional
    isCharter ? cohortOf(p).catch(() => ({ cohort: null })).then((r: any) => cardGateOf(r.cohort)) : null,
  ]);
  const status = edit?.status ?? null;
  const initiative = binds.initiative;
  // unchanged_since_return (N9): البطاقة المعادة لم يُحفظ فيها شيء بعد ملاحظة الخبير، فينبَّه المشارك قبل إرسالها كما هي
  const unchanged = m.key === CHARTER_KEY && (sub as any)?.status === 'returned' && !!(sub as any).reviewed_at
    && Date.parse((sub as any).updated_at || '') <= Date.parse((sub as any).reviewed_at) + 1000;
  const submission = sub ? { ...withoutPrevious(sub as any), answers: bindAnswers(m.fields, sub.answers, m.key === CHARTER_KEY ? null : binds), decided_by: decided || null, ...(m.key === CHARTER_KEY ? { unchanged_since_return: unchanged } : {}) } : null;
  return {
    // الهدف الأكبر من البطاقة لحقل مربوط به (bind: 'objective')، يعرضه النموذج للقراءة وحدها
    objective: m.key === CHARTER_KEY ? null : binds.objective,
    // اتفاق التعلم: الراعي من البطاقة للقراءة، وسطر المقدمة بحسب بدء التدريب (learning-agreement.js)
    // ومن يرى السلوكين: سطر واحد يعلمه أن مدير قياس الأثر يراهما وحدهما (المرحلة 3، behaviorsFor)
    ...(agreement ? { sponsor: binds.sponsor, intro_ar: agreementIntroAr(agreement[0]), rater_note_ar: RATER_SHARE_AR, manager_confirm: agreement[1] } : {}),
    // sector: قطاع المشارك من ملفه، يختار به التطبيق المثال المحلول الأقرب (leaders-app/src/guide.js)
    success: true, model: m, submission, initiative, sector: p.sector || null, examples, reviewer,
    // نطاق العمل: تعرض البطاقة اختياره في أعلاها إن كان فارغًا (متابعة التخفيف)
    work_scope: p.work_scope || null,
    imports,
    ...(m.key === DEV_PLAN_FIELD.chapter ? { dev_hint: devHint } : {}),
    cohort_start: cohortStart,
    card_gate: cardGate,
    // الختامي يُكتب بعد اعتماد الوثيقة رغم قفلها (closingEditable)؛ قفله بالتاريخ يحمله خط الوثيقة (deferred)
    // وفي المعتمدة ذات طلب التحديث المعلق تُفتح فصول الجوهر نسخةَ عمل (updating)، بلا رقم نسخة
    // outside: فصل خارج نطاق طلب التعديل المفتوح (المرحلة الثانية)، مقفل حتى يُرسل المشارك التعديل
    capstone: m.capstone_sort != null ? { status, locked: (CAPSTONE_LOCKED.includes(status as string) && !closingEditable(m.key, m.level, status, edit?.cfg) && !edit?.pending) || outsideRequest(m, edit), ...(edit?.pending ? { updating: true } : {}), ...(outsideRequest(m, edit) ? { outside: true, outside_ar: CHANGE_REQUEST_AR.outside } : {}) } : null,
  };
}

// المبادرات المحلولة كما يضبطها المالك عامةً أو لدفعة المشارك (مفاتيح الرؤية). تعذّر القراءة يعيد الافتراضي، لا خطأ
// context: أين تُنفَّذ المبادرة كما اختاره المشارك في بطاقتها، يقدّم به التطبيق المثال الأقرب لسياقه (guide.js sectorOf)
export async function examplesFor(p: any) {
  const [vis, card]: [Record<string, boolean>, any] = await Promise.all([
    visibilityOfParticipant(p.id).catch(() => resolveVisibility(null, null)),
    db.from('model_submissions').select('answers, learning_models!inner(key)').eq('participant_id', p.id).eq('learning_models.key', CHARTER_KEY).maybeSingle().then((r: any) => r.data, () => null),
  ]);
  const view = examplesView({ field: vis.par_examples_field, doc: vis.par_examples_doc, sectors: { gov: vis.par_example_gov, health: vis.par_example_health, startup: vis.par_example_startup } });
  // initiative_type: نوع المبادرة من البطاقة (م6)، يختار به التطبيق مثال النوع في الفصول الأخرى ويرجع إلى العام بلاه
  return { ...view, context: typeof card?.answers?.context === 'string' ? card.answers.context.slice(0, 80) : null,
    initiative_type: typeof card?.answers?.initiative_type === 'string' ? card.answers.initiative_type.slice(0, 40) : null };
}

// حفظ مسودة أو تسليم نهائي؛ التسليم يمنح نقاط النموذج مرة واحدة
// قراءات الفحص قبل الكتابة في نطاق واحد (withSharedReads): المتطابقة مرة. والكتابة وما بعدها خارجه، بترتيبها وقراءاتها الجديدة كما هي
async function checkSave(p: any, b: Body) {
  const m = await typedModel(p, await myModel(p, b.id));
  const [{ data: prev }, binds, edit] = await Promise.all([
    db.from('model_submissions').select('id, status, answers').eq('participant_id', p.id).eq('model_id', m.id).maybeSingle(),
    m.key === CHARTER_KEY ? null : charterBindsFor(p.id),
    m.capstone_sort != null ? capstoneEdit(p, true) : null,
  ]);
  const status = edit?.status ?? null;
  // بطاقة المبادرة وحدها تُقفل بعد اعتمادها (بوابة)؛ بقية النماذج تبقى قابلة للتعديل بعد قراءتها وملاحظتها،
  // والحفظ لا يُنزل حالتها فتبقى محتسبة في الرحلة (تصور «بوابتان، والباقي ملاحظات»)
  if (prev?.status === 'reviewed' && isGateModel(m.key)) throw new Fail('اعتُمدت بطاقة المبادرة ولا يمكن تعديلها');
  if (CAPSTONE_LOCKED.includes(status as string) && !closingEditable(m.key, m.level, status, edit?.cfg) && !edit?.pending) throw new Fail('هذا فصل في وثيقة مبادرتك، وهي عند المراجعة أو معتمدة فلا يُعدَّل الآن', 409, 'capstone_locked');
  // طلب تعديل فصول محددة: ما خارج نطاقه يبقى كما هو حتى يُرسل المشارك الوثيقة (الوثيقة الحية، المرحلة الثانية)
  if (outsideRequest(m, edit)) throw new Fail(CHANGE_REQUEST_AR.outside, 409, 'chapter_outside');
  // الفصل الختامي المقفل (للتأسيسي، أو لكل المستويات بإعداد البرنامج closing_for) حتى آخر أسبوعين من برنامجه، أو حتى اعتماد الوثيقة إن لم تُعرف نهايته:
  // القاعدة نفسها التي تعرضه بها الوثيقة (closingLock وprogramEndOf)
  if (CLOSING_CHAPTERS.includes(m.key)) {
    const cfg: any = m.level === 'beginner' ? null : edit?.cfg || await capstoneSettingsOf(p);
    const locked = isClosingChapter(m.key, m.level, cfg) ? closingLock(m.key, m.level, await programEndOf(p, (await approvedState(p)).since), Date.now(), status as string | null, cfg) : null;
    if (locked) throw new Fail(locked, 409, 'chapter_locked');
  }
  // نوع مبادرة لا يتيحه البرنامج يُرفض صراحة لا يُفرَّغ بصمت (myModel يقصر الخيارات على المتاح وعلى اختياره الحالي)
  const tf = m.fields.find((f: any) => f.key === INITIATIVE_TYPE_FIELD);
  const tv = String(b.answers?.[INITIATIVE_TYPE_FIELD] ?? '').trim();
  if (tf && tv && !(tf.options || []).includes(tv)) throw new Fail('هذا النوع غير متاح في برنامجك. اختر نوعًا من القائمة', 400, 'type_unavailable');
  // الحقل المربوط باسم المبادرة لا يُكتب هنا: يأتي من بطاقة المبادرة دائمًا
  const answers = bindAnswers(m.fields, cleanAnswers(m.fields, b.answers), binds);
  // المربوط المحفوظ (keep، اتفاق التعلم): يبقى ما كتبه المشارك قبل الربط من الصف المخزن وحده، ولا يُقبل من العميل،
  // ولا تُخزَّن قيمة البطاقة فيه (مصدرها البطاقة، يعرضها modelGet). فلا يُكتب حقل للقراءة، ولا تبقى نسخة قديمة من البطاقة
  for (const f of m.fields) {
    if (!f?.bind || !f.keep) continue;
    const kept = (prev as any)?.answers?.[f.key];
    if (String(kept ?? '').trim()) answers[f.key] = kept; else delete answers[f.key];
  }
  const submit = !!b.submit;
  if (submit) {
    const missing = missingFields(m.fields, answers);
    if (missing.length) throw new Fail(`أكمل قبل التسليم: ${missing.join('، ')}`, 400, 'incomplete');
    // بطاقة المبادرة (N5 إلى N7، card-checks.js): التناقض والناقص المطلوب للإرسال والاسم الطويل يمنع الإرسال للاعتماد وحده،
    // والمسودة تُحفظ كما هي. المشكلات بمفاتيحها ليعرضها النموذج بجانب كل حقل
    if (m.key === CHARTER_KEY) {
      const problems = cardProblems(m.fields, answers, { cohortStart: await cohortStartOf(p) });
      if (problems.length) throw new Fail(`${CARD_CHECKS_AR.summary}: ${problems.map((x) => x.text).join('؛ ')}`, 400, 'card_invalid', { problems });
    }
    // بوابة الجودة (H7، submit-quality.js): ما يقوم مقام الفراغ والعبث لا يكمل حقلًا إلزاميًا
    const weak = qualityBlockers(m.fields, answers);
    if (weak.length) throw new Fail(`راجع قبل التسليم: ${weak.join('؛ ')}`, 400, 'low_quality');
    // تاريخ لا يُعقل (سنة 0208 مثلًا) لا يُسلَّم، في حقل التاريخ أو في خلية جدول (البند 3، 2026-12-11)
    const badDates = implausibleDateFields(m.fields, answers);
    if (badDates.length) throw new Fail(`راجع التاريخ قبل التسليم: ${badDates.join('، ')}`, 400, 'bad_date');
    // موعد يُطلب قادمًا (future، موعد مراجعة اتفاق التعلم): لا يُسلَّم بموعد مضى. الأسبوع يُقرأ من بداية الدفعة إن عُرفت
    const past = m.fields.some((f: any) => f?.future === true) ? pastDueFields(m.fields, answers, Date.now(), await cohortStartOf(p)) : [];
    if (past.length) throw new Fail(`اختر موعدًا بعد اليوم: ${past.join('، ')}`, 400, 'past_date');
  }
  return { m, prev, answers, submit };
}
export async function modelSave(p: any, b: Body) {
  const { m, prev, answers, submit } = await withSharedReads(() => checkSave(p, b));
  const row: Body = { participant_id: p.id, model_id: m.id, answers, updated_at: new Date().toISOString() };
  if (submit) Object.assign(row, { status: 'submitted', submitted_at: new Date().toISOString() });
  else if (!prev) row.status = 'draft';
  // النسخة السابقة (20261214090000، قرار المالك 2026-12-14): بطاقة المبادرة المعادة حين تُرسل من جديد وحدها تحفظ إجاباتها
  // المعادة قبل الكتابة فوقها، ليرى الخبير «ما تغيّر» (cardChangesOf في advisor.ts). يمحوها الاعتماد (محفز الترحيل).
  // بلا العمود (الترحيل لم يُطبَّق بعد): الحفظ كما كان بدونها
  const keepPrev = submit && m.key === CHARTER_KEY && (prev as any)?.status === 'returned';
  const saved = must(await upsertWithPrevious(row, keepPrev ? ((prev as any)?.answers || {}) : null));
  const gained = submit ? await award(p.id, 'model', m.id, m.points, m.title_ar) : 0;
  // البريد عند الانتقال إلى «مسلّم» وحده (قرار المالك 2026-12-07، الخيار أ): «تحديث التقديم» لما سُلّم يحفظ بلا بريد ثانٍ
  // للمراجع، فالبطاقة ظاهرة له في قائمته بآخر ما كُتب. ما أُعيد للتعديل ثم سُلّم يُبلَّغ به من جديد
  if (submit && (prev as any)?.status !== 'submitted') notifySubmission(p, m, (saved as any)?.id || null).catch(() => {});
  // البطاقة المعادة سُلّمت: يُغلق «بطاقتك بانتظار إكمالها» في صندوقه (participant-waiting.js)
  if (submit && m.key === CHARTER_KEY) await resolveNotes(cardPendingRef(p.id));
  // فصل في الوثيقة أو بطاقتها: الجاهزية المحفوظة من نقطتها الواحدة، بعد الرد (المرحلة 1ب)
  if (m.capstone_sort != null || m.key === CHARTER_KEY) import('./capstone.ts').then((X) => X.refreshReadinessLater(p)).catch(() => {});
  const pts = await pointsOf(p.id);
  return { success: true, submission: withoutPrevious(saved as any), gained, points: { total: pts.total, rank: pts.rank } };
}

export async function achievements(p: any) {
  await approvedLevels(p);
  const pts = await pointsOf(p.id);
  return { success: true, ...pts };
}

// «شروط الشهادة X من Y» للتصدير ولوحة المنسق (توحيد التقدم، المرحلة 5): القائمة نفسها من رحلة محسوبة مسبقًا أو من الرحلة الخفيفة
export async function passChecklistFor(p: any, j: any = null) {
  const jj: any = j || await journeyFor(p, { lite: true });
  return passChecklistOf(p, jj.def, jj.journey || [], jj.fe || null, undefined, jj.continuous || null);
}

/** «شروط الشهادة» لعدة مشاركين بلا استعلام لكل صف: الوثائق ومعادلات البرامج وإعداد الوثيقة تُقرأ مجمّعة مرة،
 *  والقائمة نفسها (passChecklistOf) لكل مشارك من رحلته المحسوبة. journeys: { [id]: ناتج journeyFor } */
export async function passTallyMany(rows: any[], journeys: Record<string, any>): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {};
  const ps = (rows || []).filter((r: any) => r?.id && journeys[r.id]?.def);
  if (!ps.length) return out;
  const ids = ps.map((r: any) => r.id);
  const needCfg = ps.filter((r: any) => passFormulaOf(journeys[r.id].def.cohort) === 2);
  const [caps, cfgs]: [any[], Map<string, any>] = await Promise.all([
    allFor(ids, () => db.from('capstones').select('participant_id, status, score, scores, reviewed_at, doc_options').order('participant_id')),
    needCfg.length ? capstoneSettingsMany(needCfg).catch(() => new Map()) : Promise.resolve(new Map()),
  ]);
  const capBy = new Map(caps.map((c: any) => [c.participant_id, c]));
  for (const r of ps) {
    const j = journeys[r.id];
    const fc = finalConfig(j.def.final_eval ?? null);
    out[r.id] = await passChecklistOf(r, j.def, j.journey || [], j.fe || null, fc, j.continuous || null, { cap: capBy.get(r.id) || null, docCfg: cfgs.get(r.id) || null })
      .then(passTallyAr).catch(() => null);
  }
  return out;
}
