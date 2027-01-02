// ════════════════════════════════════════════════════════════════
// منسق الجهة: الدخول، ولوحة جهته، وتحكم المدير، والملخص الأسبوعي
// ════════════════════════════════════════════════════════════════
// المنسق يرى جهته فقط: الجهة تُشتق من جلسته على الخادم ولا تُقبل من
// الطلب أبدًا، والحقول تمر عبر coordParticipant حسب صلاحياته.
import { sharedStages } from './sprint.js';
import { orgMap, orgMute, orgView } from './org-journey.js';
import { orgAsk } from './org-ask.js';
import { seatsUsed as seatsUsedOf } from './entitlements.ts';
import { withBatchedReads } from './batch-reads.ts';
import { journeyFor, passTallyMany } from './participant.ts';
import { cohortMemberIds, journeyDefinition, orgCohortSetups } from './programs.ts';
import { journeyMap, mapLanes, orgMapCohorts, rosterAgrees, stageNow } from './journey-map.js';
import { rolesOf, wrongDoor } from './doors.ts';
import {
  allFor, audit, CONFIG, consentNeeded, coordinatorInviteMail, orgJoinUrl, logConsent, mailTopicPolicy, orgAccessMail, coordinatorSignInMail, coordinatorWeeklyMail, db, Fail, hash, mailGuard, must, randomCode, randomToken, reserveCodeAttempt, mailLater, sendMail, sendOrDiscard,
  ORG_COLS_NO_LOGO,
} from './core.ts';
import { approvalOf, inProgram, orgCohort, pickCohort, coordPermissions, coordSeesAllStates, COORD_TEMPLATES, isEmail, MIN_COHORT, orgVisibility, splitSafe, templateOf, viewerActive, isoWeek, latinDigits, normalizeEmail, normalizePhone } from './logic.js';
import { openedDates, orgRowOf } from './level-view.ts';
import { contactFor, funnel, org as orgPayload, requireWrite } from './admin.ts';
// لصفوف «المتابعة» في ملف الدفعة (rosterRows): القراءتان نفساهما اللتان في قائمة المشاركين
import { baselineProgress, journeyFile, lastActiveFor } from './admin.ts';
import { itemStateKey } from './journey-who.js';
import { onboardingOf, STUCK_STEPS } from './onboarding.js';
import { adminReport as impactReport, awaitingFor, confirmRater } from './impact.ts';
import { orgRaterView } from './manager-rating.js';
import { priorOrgOf } from './prior-org.ts';
import { initiativeStatsOf, orgInitiativeStats, orgInitiativeStatuses, orgList as initiativesFor, staffJourneyItems } from './capstone.ts';
import { portfolioOutcomes } from './tracking.js';
import { orgPrevious } from './tracking.ts';
import { coordTeam } from './team.ts';
import { orgFeedback } from './feedback360.ts';
import { visibilityOfOrg } from './visibility.ts';
import { features } from './features.ts';
import { coordFeedbackShown } from './features.js';
import { listed, orgVisible } from './counting.ts';
import { missingColumn } from './missing-column.ts';
import { completionTimes } from './cohort-times.ts';
import { visitFor } from './cohort-visits.ts';
import { annotateJourney, heldTurns } from './cohort-changes.js';
import { heldElsewhere } from './review-owners.ts';
import { ORG_SHARE_CONSENT_REQUIRED, orgShared } from './org-share.js';
import { newDeviceAt, tellNewDevice } from './door-sessions.ts';
import { lifeOf } from './session-life.js';

type Ctx = { ip: string | null; ua: string | null; keep?: boolean };
type Body = Record<string, any>;
type Admin = import('./admin.ts').Admin;

const SENT = { success: true, sent: true };   // رد واحد سواء كان البريد منسقًا أم لا


async function coordinatorByEmail(email: string) {
  const { data } = await db.from('org_coordinators').select('*, organizations(id, name, status)').eq('email', email).maybeSingle();
  return data;
}
const usable = (c: any) => viewerActive(c);

// ── 1. الدخول بالبريد ──
export async function authStart(b: Body, ctx: Ctx) {
  const email = normalizeEmail(b.email);
  if (!isEmail(email)) throw new Fail('البريد الإلكتروني غير صحيح');
  // الحارس قبل البحث عن المنسق: الرد واحد لكل بريد، مسجلًا كان أو لا
  await mailGuard(b, ctx);
  const c = await coordinatorByEmail(email);
  if (!usable(c)) { await wrongDoor(email, 'org'); return SENT; }

  const hourAgo = new Date(Date.now() - 36e5).toISOString();
  const { count } = await db.from('coordinator_challenges').select('id', { count: 'exact', head: true })
    .eq('email', email).gte('created_at', hourAgo);
  if ((count ?? 0) >= 5) throw new Fail('طلبات كثيرة لهذا البريد، حاول بعد ساعة', 429, 'rate');

  const code = randomCode();
  const link = randomToken(24);
  const row = must(await db.from('coordinator_challenges').insert({
    coordinator_id: c.id, email, code_hash: await hash(code), link_token_hash: await hash(link), ip: ctx.ip,
    expires_at: new Date(Date.now() + CONFIG.codeMinutes * 6e4).toISOString(),
  }).select('id').single()) as { id: string };
  await sendOrDiscard('coordinator_challenges', row.id, email, 'رمز الدخول إلى لوحة الجهة',
    coordinatorSignInMail(c.full_name, code, `${CONFIG.appUrl}/org/verify?e=${encodeURIComponent(email)}&t=${link}`));
  return SENT;
}

export async function authVerify(b: Body, ctx: Ctx) {
  const email = normalizeEmail(b.email);
  let ch: any = null;
  if (b.link) {
    const { data } = await db.from('coordinator_challenges').select('*').eq('link_token_hash', await hash(String(b.link))).maybeSingle();
    if (data && data.email === email) ch = data;
  } else {
    const { data } = await db.from('coordinator_challenges').select('*').eq('email', email).is('consumed_at', null)
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    ch = data;
    if (ch) {
      // المحاولة تُحجز ذريًا قبل المقارنة (الملحق 1، M2)
      await reserveCodeAttempt('coordinator_challenges', ch);
      if (ch.code_hash !== await hash(latinDigits(b.code || '').trim())) throw new Fail('الرمز غير صحيح', 400, 'code');
    }
  }
  if (!ch || ch.consumed_at || new Date(ch.expires_at) < new Date()) throw new Fail('الرابط أو الرمز منتهي، اطلب رمزًا جديدًا', 400, 'expired');
  const { data: used } = await db.from('coordinator_challenges').update({ consumed_at: new Date().toISOString() })
    .eq('id', ch.id).is('consumed_at', null).select('id');
  if (!used?.length) throw new Fail('الرابط أو الرمز مستخدم من قبل', 400, 'used');

  const c = await coordinatorByEmail(email);
  // البريد قد يكون تغيّر بعد إرسال الرمز: الرمز يخص المنسق الذي صدر له
  if (!usable(c) || c.id !== ch.coordinator_id) throw new Fail('لا يوجد حساب اطلاع فعّال لهذا البريد', 403, 'denied');

  const token = await openCoordSession(c, ctx, b.link ? 'email_link' : 'email_code', 'coordinator.login');
  return { success: true, token, ...(await mePayload(c)), switch_to: (await rolesOf(c.email)).filter((d) => d !== 'org'), consent_needed: await consentNeeded('coordinator', c.id) };
}

// جلسة المنسق تُفتح من هنا وحده: الدخول بالرمز أو الرابط، والتسليم من شاشة دخول المشارك (role-handoff.ts)
export async function openCoordSession(c: any, ctx: Ctx, method: string, action: string) {
  const token = randomToken();
  const fresh = await newDeviceAt('org', c.id, ctx.ua);
  must(await db.from('coordinator_sessions').insert({
    coordinator_id: c.id, token_hash: await hash(token), method, ip: ctx.ip, user_agent: ctx.ua, ...lifeOf(CONFIG.coordinatorDays, ctx.keep),
  }));
  if (fresh) tellNewDevice('org', c, ctx.ua);
  await db.from('org_coordinators').update({ last_login_at: new Date().toISOString(), status: 'active' }).eq('id', c.id);
  await audit('coordinator', c.email, action, 'org_coordinators', c.id);
  return token;
}
export const coordinatorUsableByEmail = async (email: string) => { const c = await coordinatorByEmail(email); return usable(c) ? c : null; };

// ── 2. الجلسة ──
export async function fromToken(token: unknown) {
  if (typeof token !== 'string' || token.length < 20) throw new Fail('الجلسة منتهية، سجّل الدخول من جديد', 401, 'session');
  const { data: s } = await db.from('coordinator_sessions').select('id, coordinator_id, expires_at, revoked_at')
    .eq('token_hash', await hash(token)).maybeSingle();
  if (!s || s.revoked_at || new Date(s.expires_at) < new Date()) throw new Fail('الجلسة منتهية، سجّل الدخول من جديد', 401, 'session');
  // أعمدة الجهة بلا شعارها (ORG_COLS_NO_LOGO): هذه القراءة مع كل طلب للمنسق، والشعار لا يُقرأ منها
  const { data: c } = await db.from('org_coordinators').select(`*, organizations(${ORG_COLS_NO_LOGO})`).eq('id', s.coordinator_id).maybeSingle();
  if (!usable(c)) throw new Fail('أُوقف حساب الاطلاع، تواصل مع الإدارة', 403, 'suspended');
  db.from('coordinator_sessions').update({ last_seen_at: new Date().toISOString() }).eq('id', s.id).then(() => {});
  return { coordinator: c, sessionId: s.id as string };
}

const mePayload = (c: any) => ({
  coordinator: { full_name: c.full_name, email: c.email, permissions: coordPermissions(c.permissions, c.template), template: c.template || 'program', expires_at: c.expires_at || null, weekly_report: c.weekly_report },
  // nudges: تذكير مشاركي الجهة من البوابة (nudges.ts)، مفعّل ما لم توقفه الإدارة لهذه الجهة
  org: { name: c.organizations.name, nudges: c.organizations.coord_nudges !== false },
});
export const me = async (c: any) => ({ success: true, ...mePayload(c), switch_to: (await rolesOf(c.email)).filter((d) => d !== 'org'),
  consent_needed: await consentNeeded('coordinator', c.id) });
// سطر الموافقة عند أول دخول (D18): المنسق يطّلع على بيانات مشاركي جهته بموجب السياسة النافذة
export async function consent(c: any) {
  await logConsent('coordinator', c.id, 'accept');
  await audit('coordinator', c.email, 'coordinator.consent', 'org_coordinators', c.id);
  return me(c);
}
// D19: المنسق يؤكد مقيّمي مشاركي جهته إن كان يرى قائمتهم
export async function raterConfirm(c: any, b: Record<string, any>) {
  if (!coordPermissions(c.permissions).list) throw new Fail('تأكيد المقيّمين لمن يرى قائمة المشاركين', 403, 'forbidden');
  return confirmRater({ kind: 'coordinator', email: c.email }, b, async (pid) => {
    const { data } = await db.from('participants').select('id').eq('id', pid).eq('organization_id', c.organization_id).maybeSingle();
    return !!data;
  });
}

export async function logout(sessionId: string) {
  await db.from('coordinator_sessions').update({ revoked_at: new Date().toISOString() }).eq('id', sessionId);
  return { success: true };
}

// ── 3. لوحة الجهة كما يراها المنسق ──
/** أرقام مجموعة مشاركين: الحساب الواحد لأرقام الجهة كلها ولأرقام كل دفعة منها (by_cohort)، فلا يُعدّ رقم بطريقتين.
 *  rows: صفوف كل المشاركين بتقدمهم ومستوياتهم المسموحة (levels فارغة بلا صلاحية المستويات، فلا يُحصى مسارهم) */
export function numbersOf(rows: any[], now = Date.now()) {
  const weekAgo = now - 7 * 864e5;
  const f = funnel(rows);
  const by_track: Record<string, number> = {}, by_via: Record<string, number> = {};
  for (const p of rows) {
    by_via[p.org_via || 'none'] = (by_via[p.org_via || 'none'] || 0) + 1;
    // D18: المسار مشتق من المستويات، فيُحصى لمن خرجت مستوياته وحدهم
    // والمسار المبدئي لا يُعدّ حتى يثبت، ويظهر في صف صاحبه بكلمة «مبدئي»
    if (p.level_provisional) continue;
    if (p.levels && p.track) by_track[p.track] = (by_track[p.track] || 0) + 1;
  }
  const since = (d: any) => !!d && Date.parse(d) > weekAgo;
  return {
    kpis: {
      total: rows.length, joined_week: rows.filter((p) => since(p.created_at)).length,
      // عدد مجمّع من الصفوف الأصلية: يظهر ولو لم تُمنح صلاحية النشاط الفردي
      active_week: rows.filter((p) => since(p.last_login_at)).length,
      approved: f.approved, completed: f.completed,
      avg_progress: rows.length ? Math.round(rows.reduce((a, p) => a + p.progress, 0) / rows.length) : 0,
    },
    funnel: f, by_track, by_via,
  };
}
// يوم انضمامه كما تقرؤه رحلته (journeyFor)، فلا يختلف موعده عند جهته عن موعده عنده
const joinedOf = (r: any) => (r.is_demo ? null : r.joined_at || r.created_at || null);
// raw: للإدارة وحدها (adminJourney)، فترى المراحل كلها وما ينقص كل شخص. وكل مسار للجهة بمحطاتها
export async function dashboardFor(c: any, { raw = false } = {}) {
  const perms = coordPermissions(c.permissions, c.template);
  const d: any = await orgPayload({ id: c.organization_id });
  const ids = d.participants.map((p: any) => p.id);

  // نسبة التقدم بالحساب نفسه الذي يراه المشارك في رحلته (journeyFor)، لا بعدّ منفصل
  const [rows, levels] = await Promise.all([
    // counting-exempt: معرّفات مشاركي الجهة من orgPayload (orgFilter)، فلا يعود منها حساب عرض ولا اختبار
    allFor(ids, () => db.from('participants').select('*').order('id'), 'id'),
    perms.scores ? allFor(ids, () => db.from('placements').select('participant_id, dimension, level').order('participant_id').order('dimension')) : Promise.resolve([]),
  ]);
  const progressBy: Record<string, number> = {};
  const stageBy: Record<string, string | null> = {};
  const nowBy: Record<string, any> = {};
  const journeys: Record<string, any> = {};
  const viewOf: Record<string, any> = {};
  const queue = [...(rows as any[])];
  const openedOn = await openedDates((rows as any[]).map((r) => r.id));
  // القراءات مجمّعة لكل أعضاء الجهة (batch-reads.ts): عدد الاستعلامات بأشكال القراءة لا بعدد المشاركين
  await withBatchedReads(ids, () => Promise.all(Array.from({ length: 8 }, async () => {
    for (let r = queue.shift(); r; r = queue.shift()) {
      // بلا المجموعة والتقييم المستمر (org-15): لا يُستعملان هنا، والرحلة والتقدم والمعالم منها بلا فرق
      const j: any = await journeyFor(r, { lite: true });
      // برنامج السبرنتات بمحطات الجهة (orgView): لا يخرج منها ما يفرّق صاحب ثلاثة سبرنتات عن صاحب خمسة، ومنه النسبة
      const v: any = raw ? null : orgView(j, { joined: joinedOf(r) });
      if (openedOn[r.id]) j.openedAt = openedOn[r.id];
      journeys[r.id] = j;
      viewOf[r.id] = v ? { ...j, journey: v.journey, milestones: (j.milestones || []).filter((m: any) => !v.hidden.has(m.stage_key)) } : j;
      progressBy[r.id] = v ? v.progress : j.progress;
      // المرحلة الجارية من الرحلة نفسها التي يراها المشارك (التدقيق 2026-11-10، البند 8.2): كانت الجهة ترى «معتمد المستوى»
      // والمشارك نفسه في «التدريب»
      // ومن يسير في مرحلتين معًا تُسميان معًا (currentStages، التوازي 2)، والمسار المستمر بجانبهما لا مكانهما
      const now = v ? v.now : stageNow(j.journey || []);
      nowBy[r.id] = now;
      stageBy[r.id] = now.stage;
    }
  })));
  // شروط الشهادة من القائمة نفسها التي يراها المشارك، بقراءات مجمّعة لا لكل صف. وفيها حكم مشتق من درجة الوثيقة،
  // فتُحسب لمن تخرج مستوياته وحده (صلاحية المستويات، D18)، وتعذّرها لا يُسقط اللوحة
  const passBy: Record<string, string | null> = perms.scores
    ? await passTallyMany((rows as any[]).filter((r: any) => orgShared(r)), journeys).catch(() => ({})) : {};
  const levelsBy: Record<string, Record<string, string>> = {};
  for (const l of levels as any[]) (levelsBy[l.participant_id] ||= {})[l.dimension] = l.level;
  // المستويات للجهة بصلاحية المنسق (scores)، وموافقة المشارك لم تعد شرطًا (org-share.js، قرار المالك 2026-12-02)
  const shared = new Set((rows as any[]).filter((r: any) => orgShared(r)).map((r: any) => r.id));

  // الأرقام المجمّعة من كل مشاركي الجهة، والصفوف الفردية تمر عبر الصلاحيات (بلا «القائمة» لا صف واحد)
  const full = d.participants.map((p: any) => ({ ...p, progress: progressBy[p.id] ?? 0, stage: stageBy[p.id] ?? null, pass_tally: passBy[p.id] ?? null,
    stages: nowBy[p.id]?.stages || [], tracks: nowBy[p.id]?.tracks || [], levels: shared.has(p.id) ? levelsBy[p.id] || null : null }));
  // D18: المسار مشتق من المستويات، فيُحصى لمن خرجت مستوياته وحدهم (صلاحية المستويات وموافقة المشارك)،
  // لا من by_track الإداري الذي يعدّ الجميع
  // وعنوان كل مسار معدود بجانبه، فلا يُبحث عنه في صفوف قد لا تصل (منسق بالمستويات بلا «القائمة»)
  const trackTitles: Record<string, string> = {};
  for (const p of full) if (p.levels && p.track && p.track_title) trackTitles[p.track] = p.track_title;
  const totals = numbersOf(full);
  // استهلاك مقاعد العقد (D20): من ثبتت رعايته، ومن ينتظر قرار الرعاية لامتلائها أو لخروجه عن مدة العقد
  // وحساب الاختبار (is_test) خارجها كما هو خارج بقية أرقام اللوحة (forStats): كانت الترويسة تقول «1 من 50 مقعدًا»
  // وخريطة الرحلة والمؤشرات صفر لأن الحساب الوحيد حساب اختبار (بلاغ المالك 2026-11-11). عدده يعود للبوابة لتذكره بصدق
  // المقاعد المشغولة بالتعريف الواحد (seatsUsed = leaders.org_seats_used، بلا حساب الاختبار فيه): الرقم نفسه في بطاقة الجهة عند الإدارة
  const [seatsUsed, { data: pending }, { data: tests }] = await Promise.all([
    seatsUsedOf(c.organization_id),
    db.from('sponsor_requests').select('participant_id').eq('organization_id', c.organization_id).eq('status', 'pending').in('kind', ['seats', 'contract']).then((r: any) => (r.error ? { data: [] } : r)),
    // counting-exempt: عدّ حسابات الاختبار نفسها لتذكرها البوابة بصدق، وحساب العرض بلا جهة أبدًا (participants_demo_no_org)
    db.from('participants').select('id').eq('organization_id', c.organization_id).eq('is_test', true),
  ]);
  const testIds = new Set((tests || []).map((t: any) => t.id));
  const counted = (list: any[] | null) => new Set((list || []).map((e: any) => e.participant_id).filter((id: string) => !testIds.has(id))).size;
  const waiting = counted(pending);
  // خريطة الرحلة (قرار المالك 2026-11-11): مراحل برنامج دفعة الجهة، ومن يقف عند كل منها من الرحلات المحسوبة أعلاه نفسها.
  // الأسماء لصلاحية «القائمة»، وما ينقص كل شخص لصلاحية «النشاط»، وإلا أسباب مجمّعة بلا أسماء
  // خريطة لكل دفعة حالية للجهة (تصور المرحلة 4، م5): الأعضاء بإلحاقهم لا بجهتهم، والأكبر عددًا أولًا (الافتراضية في المحوّل).
  // ولا دفعة حالية فيها أعضاء من الجهة: خريطة دفعة الجهة الواحدة (orgCohort) بكل أعضائها كما كانت
  const orgCohortRows = [...(must(await db.from('cohorts').select('*').eq('organization_id', c.organization_id)) as any[] || []), ...(must(await db.from('cohorts').select('*').eq('is_default', true)) as any[] || [])];
  const enrolled = await allFor((rows as any[]).map((r: any) => r.id), () => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('participant_id').order('cohort_id'));
  // دفعة كل مشارك (pickCohort، القاعدة نفسها في الإدارة والرحلة) لمبدّل الدفعة في الصفحة: دفعات الجهة والمفتوحة العامة وحدها،
  // فمن إلحاقه في دفعة تخص جهة أخرى يبقى في «كل الدفعات» بلا اسم دفعة
  const enrOf: Record<string, any[]> = {};
  for (const e of enrolled as any[]) (enrOf[e.participant_id] ||= []).push(e);
  const known = new Set(orgCohortRows.map((x: any) => x.id));
  const more = [...new Set((enrolled as any[]).map((e: any) => e.cohort_id).filter((id: any) => id && !known.has(id)))];
  const others = more.length ? (must(await db.from('cohorts').select('*').in('id', more)) as any[] || []) : [];
  const cohortOf: Record<string, any> = {};
  for (const p of full) {
    const x = pickCohort({ enrollments: enrOf[p.id] || [], cohorts: [...orgCohortRows, ...others], organizationId: c.organization_id }).cohort;
    if (x && (!x.organization_id || x.organization_id === c.organization_id)) cohortOf[p.id] = x;
  }
  const inCohorts = [...new Map(Object.values(cohortOf).map((x: any) => [x.id, x])).values()]
    .map((x: any) => ({ x, list: full.filter((p: any) => cohortOf[p.id]?.id === x.id) }));
  // بلا «القائمة» لا تُفصل الأرقام بالدفعة إن كانت فيها مجموعة دون الحد الأدنى: رقمها يصف أفرادًا بعينهم، ويُعرف بالطرح ولو حُذفت
  const split = perms.list !== false || splitSafe([...inCohorts.map((g) => g.list.length), full.filter((p: any) => !cohortOf[p.id]).length]);
  // خرائط الدفعات بعضوية المبدّل نفسها (cohortOf): من لا إلحاق له في خريطة العامة كما هو في مبدّلها، فلا دفعة تُختار بلا خريطة
  const groups: { cohort: any; ids: string[] | null }[] = orgMapCohorts({ cohorts: inCohorts.map((g) => g.x), orgId: c.organization_id, ids: full.map((p: any) => p.id),
    enrollments: Object.entries(cohortOf).map(([participant_id, x]: any) => ({ participant_id, cohort_id: x.id })) });
  if (!groups.length) groups.push({ cohort: orgCohort(orgCohortRows, c.organization_id).cohort, ids: null });
  const by_cohort = (split ? inCohorts : [])
    .sort((a, b) => b.list.length - a.list.length || String(b.x.starts_on || b.x.created_at || '').localeCompare(String(a.x.starts_on || a.x.created_at || '')))
    .map(({ x, list }) => ({ cohort_id: x.id, name: x.name || '', members: list.length, ...numbersOf(list) }));
  const participants = full.map((p: any) => { const r = orgRowOf(p, perms); return r && { ...r, cohort_id: cohortOf[p.id]?.id || null }; }).filter(Boolean);
  const journey_maps: any[] = [];
  // «المطلوب من جهتك» من تقويم كل دفعة وحده (org-ask.js)، فلا تُحجب بحد الأعداد. وتعذّرها لا يُسقط اللوحة ولا يُقرأ «لا شيء مطلوب»
  const { asks, failed: asks_failed } = await asksOf(groups.slice(0, 8).map((g) => g.cohort));
  // والخريطة لكل دفعة تفصيل كغيره: حين لا يُفصل تبقى مراحل الجهة كلها (funnel) وحدها. ودفعة واحدة تضم الجميع ليست تفصيلًا
  const mapped = split || (groups.length === 1 && (!groups[0].ids || groups[0].ids.length === full.length)) ? groups.slice(0, 8) : [];
  for (const g of mapped) {
    const def: any = await journeyDefinition({}, g.cohort);
    const program = def.program_id ? (await db.from('programs').select('name').eq('id', def.program_id).maybeSingle()).data : null;
    // المراحل بمحطات الجهة وتواريخها من البرنامج كله (orgMap)، فلا يقصّر إخفاء سبرنت موعد ما بعده
    const { stages: mapStages, planner } = raw ? { stages: ((def.stages || []) as any[]).filter((s) => s.active !== false), planner: null } : orgMap((def.stages || []) as any[], def.cohort);
    const inIt = g.ids ? new Set(g.ids) : null;
    const map: any = journeyMap({
      stages: mapStages,
      people: mapPeople((rows as any[]).filter((r: any) => !inIt || inIt.has(r.id)), viewOf),
      planner, cohort: def.cohort, program, list: perms.list !== false, activity: perms.activity === true,
      // الموقوفة في دفعة الجهة (R2b) في مكانها باهتة بلا أعداد، كما في خريطة ملف الدفعة
      off: raw ? (def.stages_off || []) as any[] : sharedStages((def.stages_off || []) as any[]),
    });
    // التوازي والمسار كما في ملف الدفعة (mapLanes)
    map.lanes = mapLanes(mapStages);
    journey_maps.push({ cohort_id: g.cohort?.id || null, name: g.cohort?.name || '', members: g.ids ? g.ids.length : (rows as any[]).length, map });
  }
  const journey_map = journey_maps[0]?.map || null;
  const out = {
    success: true,
    // رابط تسجيل الموظفين (org-6): هو نفسه الذي تحمله رسالة دعوة المنسق (sendInvite) وبشرطها، لجهة نشطة وحدها،
    // فلا يبقى بريد الدعوة مصدره الوحيد. والحالة الفارغة في اللوحة تحيل إليه
    org: { name: d.org.name, short_name: d.org.short_name, color: d.org.color, seats: d.org.seats, sector: d.org.sector,
      join_url: d.org.status === 'active' ? orgJoinUrl(d.org.invite_code) : null },
    permissions: perms,
    funnel: totals.funnel, by_track: totals.by_track, track_titles: trackTitles, by_via: totals.by_via,
    // أرقام كل دفعة بالحساب نفسه (numbersOf): مبدّل الدفعة في البوابة يبدّل الأرقام ولا يحسبها
    by_cohort,
    // دفعات الجهة نفسها ولو أُغلقت: صفر يعني أن دفعتها لم تُنشأ بعد، ومن لا دفعة له في المفتوحة العامة (بطاقة «لا دفعة» في البوابة)
    own_cohorts: orgCohortRows.filter((x: any) => x.organization_id === c.organization_id).length,
    kpis: {
      ...totals.kpis,
      seats: d.org.seats ?? null, seats_used: seatsUsed, seats_waiting: waiting, test_accounts: testIds.size,
    },
    asks, asks_failed,
    participants,
    journey_map,
    // خريطة لكل دفعة حالية (م5): المحوّل في البوابة يعرضها حين تكون أكثر من واحدة
    journey_maps: journey_maps.length > 1 ? journey_maps.map(({ cohort_id, name, members, map }) => ({ cohort_id, name, members, map })) : null,
    // تصور الوثائق 2026-11-29: دفعات الجهة الحالية لتصدير وثائقها (المعرّف والاسم وحدهما)، ولو كانت دفعة واحدة
    export_cohorts: groups.slice(0, 8).filter((g) => g.cohort?.id).map((g) => ({ cohort_id: g.cohort.id, name: g.cohort.name || '' })),
    // «فريق البرنامج» (تصور ربط الخبراء بالجهة، قرار المالك 2026-11-11): أسماء وأدوار بلا وسائل تواصل، بصلاحية «الفريق».
    // تعذّر قراءته يُقال في بطاقته ولا يُسقط اللوحة
    program_team: perms.team ? await coordTeam(c.organization_id, perms).catch((e) => { console.error('coord team', e); return { error: 'تعذّر قراءة فريق البرنامج الآن، حاول بعد قليل' }; }) : null,
  };
  // دفعة كل مشارك لما بعدها على الخادم (سجل المبادرات في dashboard): خاصية لا تُعدّ، فلا تخرج في أي رد
  Object.defineProperty(out, 'cohort_of', { value: Object.fromEntries(Object.entries(cohortOf).map(([id, x]: any) => [id, x.id])), enumerable: false });
  return out;
}
// بطاقة كل دفعة مؤرخة: البرنامج وجلساته القادمة، بلا قراءة أي مشارك
// كل دفعة وحدها: ما تعذّر منها يُسمّى في failed ولا يحجب غيره. وnull حين لا يُعرف طلب واحد، فلا تقول واجهة أقدم «لا شيء مطلوب»
async function asksOf(cohorts: any[]): Promise<{ asks: any[] | null; failed: string[] }> {
  const out: any[] = [], failed: string[] = [];
  for (const cohort of cohorts) {
    if (!cohort?.id || cohort.is_default || !cohort.starts_on) continue;
    try {
      const def: any = await journeyDefinition({}, cohort);
      const ids = (def.requirements || []).filter((r: any) => r.kind === 'workshop').map((r: any) => r.id);
      // مواعيد الأيام القادمة وحدها، لا حضور ولا عدد
      const sessions = ids.length ? (must(await db.from('workshop_sessions').select('*').in('requirement_id', ids).gte('starts_at', new Date(Date.now() - 864e5).toISOString())) as any[]) || [] : [];
      const ask = orgAsk({ stages: def.stages || [], requirements: def.requirements || [], cohort: def.cohort, sessions });
      if (ask) out.push({ cohort_id: cohort.id, cohort: cohort.name || '', ...ask });
    } catch (e) { console.error('org asks:', cohort.id, (e as Error)?.message || e); failed.push(cohort.id); }
  }
  return { asks: failed.length && !out.length ? null : out, failed };
}
// أثر الجهة: القياس المبدئي مقابل البعدي لمشاركيها. الأرقام المجمعة للجميع،
// وصفوف المشاركين بأسمائهم فقط لمن مُنح صلاحية المستويات، وبلا بريد دائمًا.
export async function impactFor(c: any) {
  const r: any = await impactReport({ organization_id: c.organization_id });
  const scores = coordPermissions(c.permissions).scores;
  // دون الحد الأدنى تكشف المتوسطات درجة الفرد: تبقى الأعداد وتُحجب المقارنة
  if ((r.counts?.paired ?? 0) < MIN_COHORT) return { counts: r.counts, cohort: null, transfer: null, caution: null, suppressed: MIN_COHORT, participants: [] };
  // الصفوف بالأسماء بصلاحية scores، وموافقة المشارك شرط فقط إن أُعيد ORG_SHARE_CONSENT_REQUIRED (org-share.js)
  const { data: ok } = await listed(ORG_SHARE_CONSENT_REQUIRED ? db.from('participants').select('id').eq('organization_id', c.organization_id).not('org_share_consented_at', 'is', null) : db.from('participants').select('id').eq('organization_id', c.organization_id));
  const shared = new Set((ok || []).map((x: any) => x.id));
  // D18: متوسط الجميع مع صفوف من وافق يكشف بالطرح نتيجة من لم يوافق إن قلّوا. فالصفوف بالأسماء لا تخرج
  // إلا إن كان غير الموافقين من المقيسين صفرًا أو بلغوا حد الإخفاء نفسه
  const paired = r.participants.filter((p: any) => p.dimensions);
  const hidden = paired.filter((p: any) => !shared.has(p.id)).length;
  const named = scores && (hidden === 0 || hidden >= MIN_COHORT);
  // تقييم المدير (تصور المرحلة 3، القرار 4): مؤشر مجمع لخمسة فأكثر لكل بُعد، ولا تقدير مدير بعينه في صفوف الأسماء
  const view = orgRaterView(r.cohort, named ? paired.filter((p: any) => shared.has(p.id)).map((p: any) => ({ full_name: p.full_name, dimensions: p.dimensions })) : [], MIN_COHORT);
  return {
    counts: r.counts, cohort: view.cohort, transfer: r.transfer, caution: r.caution,
    participants: view.participants,
    ...(scores && !named ? { rows_withheld: true } : {}),
  };
}
// D19: مقيّمون بانتظار تأكيد المنسق، لمن يرى قائمة المشاركين. مصدر واحد للوحة الجهة (dashboard) والملخص الأسبوعي (weeklyReports):
// كان الملخص يقرأ raters_pending من dashboardFor ولا تعيدها، فلا يظهر فيه منتظر أبدًا
export function ratersPendingFor(c: any, participants: any[] | null | undefined) {
  const list = coordPermissions(c.permissions).list;
  return list ? awaitingFor((participants || []).map((p: any) => p.id)) : Promise.resolve([]);
}
export async function dashboard(c: any) {
  // الأجزاء المستقلة متوازية (التدقيق 2026-11-10، البند 8.1): كانت الملخص ثم الأثر ثم المبادرات ثم المقيّمون واحدًا بعد آخر
  const list = coordPermissions(c.permissions).list;
  // مفاتيح الرؤية (visibility.js) فوق صلاحيات الحساب الفردية: قسم محجوب عن الجهة لا يُقرأ أصلًا
  const vis = await visibilityOfOrg(c.organization_id);
  const [r, impact, ini]: any[] = await Promise.all([dashboardFor(c), impactFor(c), orgInitiativesFor(c, vis)]);
  // مبادرات من بدأ برنامجًا جديدًا المعتمدة في برنامجه السابق: تبقى في سجل الجهة وأثرها. تعذّرها لا يُسقط اللوحة
  const previous: any[] = vis.coord_initiatives ? await orgPrevious(c.organization_id).catch((e) => { console.error('org previous initiatives:', (e as Error)?.message || e); return []; }) : [];
  const inits = ini.list;
  r.impact = impact;
  // محفظة مبادرات الدفعة: المعتمدة وحدها، فالمسودة عمل المشارك قبل أن يكتمل
  // والأسماء فيها لمن يرى قائمة المشاركين فقط
  // وبإذن «المبادرات» الفردي (قرار المالك 2026-12-02) كل الحالات بوسمها، ليتابع المسؤول أين وصل كل مشارك
  const allStates = coordSeesAllStates(coordPermissions(c.permissions, c.template));
  const cohortIds = new Set((r.by_cohort || []).map((x: any) => x.cohort_id));
  const cohortOf = (pid: string) => { const id = r.cohort_of?.[pid]; return cohortIds.has(id) ? id : null; };
  // وما بدأ في جهة سابقة يصل بلا محتوى (prior_org في orgList)، وما أُنجز فيها «أُنجز سابقًا» لكل من يرى السجل
  r.initiatives = inits.filter((x: any) => allStates || x.status === 'approved' || x.status === 'prior')
    .map((x: any) => ({ ...x, cohort_id: cohortOf(x.participant_id), ...(list ? {} : { participant_id: null, full_name: null }) }))
    .concat(previous.map((x: any) => ({ ...x, cohort_id: cohortIds.has(x.cohort_id) ? x.cohort_id : null, ...(list ? {} : { participant_id: null, full_name: null }) })));
  // أثر المبادرات في الجهة: من ملخص المتابعة نفسه الذي يراه القائد والمستشار، للمعتمدة وحدها
  const outcomesOf = (xs: any[]) => portfolioOutcomes(xs.filter((x: any) => x.status === 'approved').map((x: any) => ({ summary: x.tracking, cost: x.cost, title: x.initiative })));
  r.outcomes = outcomesOf(r.initiatives);
  // «المبادرات المعتمدة» في رأس الصفحة من السجل نفسه، وnull حين يحجب مفتاح الرؤية المبادرات عن الجهة. ومعها أرقام كل دفعة
  const approvedOf = (xs: any[]) => (vis.coord_initiatives ? xs.filter((x: any) => x.status === 'approved').length : null);
  r.kpis = { ...r.kpis, initiatives_approved: approvedOf(r.initiatives) };
  for (const g of r.by_cohort || []) {
    const mine = r.initiatives.filter((x: any) => x.cohort_id === g.cohort_id);
    g.kpis.initiatives_approved = approvedOf(mine);
    g.outcomes = outcomesOf(mine);
  }
  // D19: مقيّمون بانتظار تأكيد المنسق، لمن يرى قائمة المشاركين (ratersPendingFor)
  const [raters] = await Promise.all([
    ratersPendingFor(c, r.participants),
    // عرض الإدارة لخريطة الجهة (adminJourney) يمر من هنا بلا حساب منسق، ويُسجَّل باسمه هناك لا كدخول منسق
    c.id ? audit('coordinator', c.email, 'coordinator.view', 'org_coordinators', c.id) : Promise.resolve(),
  ]);
  r.raters_pending = raters;
  // إحصائيات المبادرات (قرار المالك 2026-12-09): أرقام مجمّعة بإذن initiative_stats الفردي، تحت مفتاح رؤية المبادرات نفسه، ولو بلا «القائمة»
  if (ini.stats) {
    r.initiative_stats = ini.stats;
    for (const [id, s] of Object.entries(cohortStats(ini.st || {}, r.by_cohort || [], cohortOf))) r.by_cohort.find((g: any) => g.cohort_id === id).initiative_stats = s;
  }
  // تقييم 360: أعداد ونسبة استجابة، ومتوسط كل إطار بعدد الأشخاص فوق حد الجهة (orgTotals)، لمن يرى الدرجات. لا صف فردي أبدًا
  // و360 المخفي (feedback360.enabled) لا يصل المنسق: null فتخفي البطاقة نفسها. يُضاف إلى مفتاح الرؤية ولا يحل محله،
  // والمفاتيح الثلاثة في الحمولة لتقرأها الواجهة (المرحلة P3)
  const flags = await features();
  r.features = flags;
  r.feedback360 = coordFeedbackShown(coordPermissions(c.permissions).scores, { coord_f360: vis.coord_f360 }, flags) ? await orgFeedback(c.organization_id, (r.participants || []).map((p: any) => p.id)).catch(() => null) : null;
  return r;
}

/** إحصائيات مبادرات الجهة للمشرف (orgInitiativeStats): بشرط مفتاح الرؤية coord_initiatives وإذن initiative_stats معًا، وإلا null.
 *  المصدر الواحد للوحة الجهة (dashboard) ومعاينة الإدارة (adminPreview). تعذّرها لا يُسقط اللوحة */
// pre: أعمدة المبادرة المحسوبة سلفًا في الطلب نفسه (orgInitiativeStatuses في dashboard)، وإلا تُحسب هنا
export async function initiativeStatsFor(c: any, vis: Record<string, any> | null = null, pre: { total: number; st: Record<string, any> } | null = null) {
  if (!c?.organization_id || !coordPermissions(c.permissions, c.template).initiative_stats) return null;
  const v = vis || await visibilityOfOrg(c.organization_id);
  if (!v.coord_initiatives) return null;
  return await orgInitiativeStats(c.organization_id, pre).catch((e) => { console.error('initiative stats:', (e as Error)?.message || e); return null; });
}
// شرط الإحصاء نفسه (initiativeStatsFor) بلا قراءة: إذن initiative_stats ومفتاح الرؤية coord_initiatives
function statsWanted(c: any, vis: Record<string, any>) {
  return !!(c?.organization_id && coordPermissions(c.permissions, c.template).initiative_stats && vis.coord_initiatives);
}
/** سجل مبادرات الجهة (orgList) وإحصاؤها (initiativeStatsFor) للوحة معًا: أعمدة المبادرة تُحسب مرة لمشاركي الجهة ويتقاسمانها،
 *  فلا تُبنى وثيقة معتمدة مرتين في فتح اللوحة. بلا مفتاح الرؤية: سجل فارغ ولا إحصاء. تعذّر الحساب المشترك: السجل يحسب ما يحتاجه
 *  بنفسه كما كان، والإحصاء null كما كان (تعذّره لا يُسقط اللوحة) */
export async function orgInitiativesFor(c: any, vis: Record<string, any>): Promise<{ list: any[]; stats: any | null; st?: Record<string, any> }> {
  if (!vis.coord_initiatives) return { list: [], stats: null };
  if (!statsWanted(c, vis)) return { list: await initiativesFor(c.organization_id), stats: null };
  const shared = await orgInitiativeStatuses(c.organization_id).catch((e) => { console.error('initiative stats:', (e as Error)?.message || e); return null; });
  const list = await initiativesFor(c.organization_id, shared?.st ?? null);
  const stats = shared ? await initiativeStatsFor(c, vis, shared) : null;
  return { list, stats, ...(stats ? { st: shared!.st } : {}) };
}
/** إحصاء المبادرات لكل دفعة من الأعمدة نفسها (initiativeStatsOf). نطاقات الجاهزية ومتوسطها لا تخرج لدفعة إلا إن بلغت كل مجموعة
 *  (ومن لا دفعة ظاهرة له) الحد الأدنى أو خلت، وإلا كشف الطرح من رقم الجهة كلها ما يُكتم */
export function cohortStats(st: Record<string, any>, groups: { cohort_id: string; members: number }[], cohortOf: (pid: string) => string | null) {
  const of = (id: string | null) => Object.fromEntries(Object.entries(st).filter(([pid]) => cohortOf(pid) === id));
  const building = (x: Record<string, any>) => Object.values(x).filter((r: any) => ['card', 'chapters', 'returned'].includes(r.stage) && r.readiness != null).length;
  const parts = groups.map((g) => ({ g, st: of(g.cohort_id) }));
  const safe = splitSafe([...parts.map((p) => p.st), of(null)].map(building));
  return Object.fromEntries(parts.map(({ g, st: s }) => {
    const r: any = initiativeStatsOf(s, g.members);
    return [g.cohort_id, safe ? r : { ...r, ready_bands: null, avg_readiness: null, ...(building(s) ? { avg_suppressed: true } : {}) }];
  }));
}

// ── 4. تحكم المدير ──
// مطّلع بعينه (id) من الجهة، أو الأول فيها (جهة التواصل في بطاقة الجهة) حين لا يُحدَّد
async function coordinatorOf(orgId: string, id?: unknown) {
  let q = db.from('org_coordinators').select('*').eq('organization_id', orgId);
  q = id ? q.eq('id', String(id)) : q.order('created_at').limit(1);
  const { data } = await q;
  return (data || [])[0] || null;
}
async function viewersOf(orgId: string) {
  const { data } = await db.from('org_coordinators').select('*').eq('organization_id', orgId).order('created_at');
  return (data || []).map((c: any) => ({ ...c, permissions: coordPermissions(c.permissions, c.template), template: c.template || templateOf(c.permissions), live: viewerActive(c) }));
}

// حالة المنسق وجلساته ونشاطه الأخير
export async function adminGet(_a: Admin, b: Body) {
  const orgId = String(b.organization_id || '');
  const [c, coordinators] = await Promise.all([coordinatorOf(orgId, b.id), viewersOf(orgId)]);
  if (!c) return { success: true, coordinator: null, coordinators };
  const [{ data: sessions }, { data: log }] = await Promise.all([
    db.from('coordinator_sessions').select('id, method, ip, user_agent, created_at, last_seen_at, expires_at, revoked_at')
      .eq('coordinator_id', c.id).order('created_at', { ascending: false }).limit(10),
    db.from('audit_log').select('actor_type, actor, action, created_at').eq('entity', 'org_coordinators').eq('entity_id', c.id)
      .order('created_at', { ascending: false }).limit(30),
  ]);
  const now = Date.now();
  return {
    success: true,
    coordinator: { ...c, permissions: coordPermissions(c.permissions, c.template), template: c.template || templateOf(c.permissions) },
    coordinators,
    sessions: (sessions || []).map((s: any) => ({ ...s, active: !s.revoked_at && Date.parse(s.expires_at) > now })),
    activity: log || [],
  };
}

// إنشاء أو تحديث المنسق. تغيير البريد ينهي كل جلساته فورًا، والدعوة تُرسل عند الإنشاء أو تغيير البريد.
export async function adminSave(a: Admin, b: Body) {
  requireWrite(a);
  const orgId = String(b.organization_id || '');
  const o = must(await db.from('organizations').select('id, name').eq('id', orgId).maybeSingle());
  if (!o) throw new Fail('الجهة غير موجودة', 404);
  const email = normalizeEmail(b.email);
  if (!isEmail(email)) throw new Fail('بريد مسؤول الجهة غير صحيح');
  const phone = b.phone ? normalizePhone(b.phone) : null;
  if (b.phone && !phone) throw new Fail('جوال مسؤول الجهة غير صحيح');
  // جديد صراحة (new)، أو مطّلع بعينه (id)، أو الأول في الجهة (توافق مع بطاقة الجهة)
  const before = b.new ? null : await coordinatorOf(orgId, b.id);
  const seenBefore = orgVisibility(await viewersOf(orgId));
  if (b.id && !before) throw new Fail('مسؤول الجهة غير موجود في هذه الجهة', 404);
  // البريد لمطّلع واحد: الدخول برمز البريد يحدد صاحبه
  const { data: others } = await db.from('org_coordinators').select('id, organization_id, organizations(name)').eq('email', email);
  const other = (others || []).find((x: any) => x.id !== before?.id);
  if (other) throw new Fail(other.organization_id === orgId ? 'هذا البريد لمسؤول في هذه الجهة بالفعل' : `هذا البريد لمسؤول جهة ${(other.organizations as any)?.name || 'أخرى'}`, 409);

  const template = ['executive', 'program', 'hr'].includes(b.template) ? b.template : null;
  // القالب يحسم افتراض صلاحية لم تُحفظ بعد («فريق البرنامج»): حفظ بيانات منسق موارد بشرية قائم لا يفتح له الفريق
  const permissions = coordPermissions(b.permissions ?? (template ? (COORD_TEMPLATES as any)[template] : before?.permissions), template || before?.template);
  const expires = b.expires_at ? new Date(String(b.expires_at)) : null;
  if (expires && (Number.isNaN(+expires) || +expires < Date.now())) throw new Fail('تاريخ انتهاء الاطلاع يجب أن يكون في المستقبل');
  const row = {
    organization_id: orgId, email, full_name: String(b.full_name || '').trim().slice(0, 120) || null, phone,
    permissions, template: templateOf(permissions), expires_at: 'expires_at' in b ? (expires ? expires.toISOString() : null) : before?.expires_at ?? null,
    weekly_report: b.weekly_report !== false, updated_at: new Date().toISOString(),
  };
  const emailChanged = !before || before.email !== email;
  // الإذنان الفرديان قبل الحفظ، يُقرآن قبل الكتابة فلا يقرأ سطر التدقيق الصف بعد تحديثه
  const had = coordPermissions(before?.permissions);
  let saved;
  if (before) {
    saved = must(await db.from('org_coordinators').update({ ...row, ...(emailChanged ? { status: 'invited', last_login_at: null } : {}) })
      .eq('id', before.id).select('*').single());
    if (emailChanged) await revokeAll(before.id);
  } else {
    saved = must(await db.from('org_coordinators').insert({ ...row, created_by: a.email }).select('*').single());
  }
  // جهة التواصل في بطاقة الجهة هي أول مطّلع فيها
  const first = await coordinatorOf(orgId);
  if (first?.id === saved.id) await db.from('organizations').update({ contact_name: row.full_name, contact_email: email, contact_phone: phone }).eq('id', orgId);
  await audit('admin', a.email, before ? 'coordinator.update' : 'coordinator.create', 'org_coordinators', saved.id, before, saved);
  // منح اطلاع المبادرات أو سحبه سطر مستقل للإدارة وحدها (قرار المالك 2026-12-02)
  if (!!had.initiatives !== !!permissions.initiatives) await audit('admin', a.email, 'coordinator.initiatives', 'org_coordinators', saved.id, null, { granted: !!permissions.initiatives });
  // وكذلك منح إحصائيات المبادرات أو سحبها (قرار المالك 2026-12-09). مجمّعة بلا بيانات فردية، فلا تُبلَّغ للمشارك (notifyNewAccess)
  if (!!had.initiative_stats !== !!permissions.initiative_stats) await audit('admin', a.email, 'coordinator.initiative_stats', 'org_coordinators', saved.id, null, { granted: !!permissions.initiative_stats });
  await notifyNewAccess(orgId, o.name, seenBefore);
  let invited = false;
  if (emailChanged && saved.status !== 'suspended' && b.send_invite !== false) invited = await sendInvite(saved, o.name);
  return { success: true, coordinator: saved, invited };
}

// الشفافية: حين يتسع ما تراه الجهة عن مشاركيها (حقل لم يكن يراه أي مطّلع نافذ)، يُبلَّغ كل مشارك بما فُتح
const SENSITIVE: Record<string, string> = { list: 'اسمك وتقدّمك في الرحلة', activity: 'آخر دخول لك', contact: 'بريدك وجوالك', scores: 'مسارك ومستوياتك في الأبعاد الثلاثة' };
async function notifyNewAccess(orgId: string, orgName: string, before: Record<string, any>) {
  const after: Record<string, any> = orgVisibility(await viewersOf(orgId));
  const opened = Object.keys(SENSITIVE).filter((k) => after[k] && !before[k]).map((k) => SENSITIVE[k]);
  if (!opened.length) return;
  await audit('system', null, 'org.access-widened', 'organizations', orgId, null, { opened });
  // موقوف بسياسة البريد الواحدة (MAIL_TOPIC_POLICY): لا بريد جماعي، ويُسجَّل الحجب مرة واحدة لا لكل مشارك
  if (mailTopicPolicy('org-access') !== 'send') { await audit('system', null, 'mail.suppressed', 'organizations', orgId, null, { topic: 'org-access', opened }).catch(() => {}); return; }
  const { data: people } = await listed(db.from('participants').select('full_name, email').eq('organization_id', orgId).neq('status', 'withdrawn')).limit(500);
  for (const p of people || []) {
    if (p.email) mailLater(sendMail(p.email, `${orgName} تطّلع على رحلتك`, orgAccessMail(p.full_name, orgName, opened), [], { category: 'essential', topic: 'org-access' }), 'org access mail');
  }
}

async function sendInvite(c: any, orgName: string) {
  const { data: o } = await db.from('organizations').select('status, invite_code, seats, contract_starts, contract_ends').eq('id', c.organization_id).maybeSingle();
  // رابط التسجيل لا يُرسل لجهة موقوفة، فرابطها معطّل
  const info = o ? { ...o, invite_code: o.status === 'active' ? o.invite_code : null } : {};
  await sendMail(c.email, `لوحة ${orgName} في برنامج القادة`, coordinatorInviteMail(c.full_name, orgName, info), [], { category: 'coord_work' });
  await db.from('org_coordinators').update({ invited_at: new Date().toISOString() }).eq('id', c.id);
  return true;
}

export async function adminInvite(a: Admin, b: Body) {
  requireWrite(a);
  const c = await coordinatorOf(String(b.organization_id || ''), b.id);
  if (!c) throw new Fail('لا يوجد مسؤول بهذا التحديد في الجهة', 404);
  if (c.status === 'suspended') throw new Fail('فعّل الحساب أولًا ثم أعد إرسال الدعوة');
  const { data: o } = await db.from('organizations').select('name').eq('id', c.organization_id).single();
  await sendInvite(c, o?.name || '');
  await audit('admin', a.email, 'coordinator.invite', 'org_coordinators', c.id);
  return { success: true };
}

async function revokeAll(coordinatorId: string) {
  await db.from('coordinator_sessions').update({ revoked_at: new Date().toISOString() }).eq('coordinator_id', coordinatorId).is('revoked_at', null);
}

export async function adminSetStatus(a: Admin, b: Body) {
  requireWrite(a);
  const c = await coordinatorOf(String(b.organization_id || ''), b.id);
  if (!c) throw new Fail('لا يوجد مسؤول بهذا التحديد في الجهة', 404);
  const suspend = b.suspended === true;
  await db.from('org_coordinators').update({
    status: suspend ? 'suspended' : (c.last_login_at ? 'active' : 'invited'), updated_at: new Date().toISOString(),
  }).eq('id', c.id);
  if (suspend) await revokeAll(c.id);
  await audit('admin', a.email, suspend ? 'coordinator.suspend' : 'coordinator.resume', 'org_coordinators', c.id);
  return { success: true };
}

export async function adminRevokeSessions(a: Admin, b: Body) {
  requireWrite(a);
  const c = await coordinatorOf(String(b.organization_id || ''), b.id);
  if (!c) throw new Fail('لا يوجد مسؤول بهذا التحديد في الجهة', 404);
  await revokeAll(c.id);
  await audit('admin', a.email, 'coordinator.revoke-sessions', 'org_coordinators', c.id);
  return { success: true };
}

export async function adminRemove(a: Admin, b: Body) {
  requireWrite(a);
  const c = await coordinatorOf(String(b.organization_id || ''), b.id);
  if (!c) return { success: true };
  await audit('admin', a.email, 'coordinator.remove', 'org_coordinators', c.id, c, null);
  must(await db.from('org_coordinators').delete().eq('id', c.id));
  return { success: true };
}

// المعاينة بعين المنسق: نفس البيانات التي يراها تمامًا، بصلاحياته الحالية
export async function adminPreview(_a: Admin, b: Body) {
  const c = await coordinatorOf(String(b.organization_id || ''), b.id);
  if (!c) throw new Fail('لا يوجد مسؤول بهذا التحديد في الجهة', 404);
  // وسطر إحصائيات المبادرات حين يكون مفعّلًا، فيرى المدير ما سيراه المشرف (initiativeStatsFor نفسها)
  const [d, stats]: any[] = await Promise.all([dashboardFor(c), initiativeStatsFor(c)]);
  return stats ? { ...d, initiative_stats: stats } : d;
}

// ── خريطة رحلة الجهة للإدارة، وجاهزية دفعتها ──
// الخريطة هي نفسها التي تراها بوابة الجهة (dashboardFor ثم journeyMap)، بالأسماء وما ينقص كل شخص: مصدر واحد بلا عدّ ثانٍ.
// والجاهزية (cohortSetup) من حقول الدفعة نفسها: المستشار، والمدة، والجدول، والجلسات.
export async function adminJourney(a: Admin, b: Body) {
  const orgId = String(b.organization_id || '');
  const [d, setups] = await Promise.all([
    dashboardFor({ id: null, organization_id: orgId, permissions: { list: true, activity: true, export: false, team: false }, template: null }, { raw: true }) as Promise<any>,
    // جاهزية دفعة الجهة من المصدر الواحد نفسه الذي تقرؤه قائمة الجهات (orgCohortSetups)
    orgCohortSetups([orgId]),
  ]);
  const own = setups[orgId];
  await audit('admin', a.email, 'admin.org-journey', 'organizations', orgId);
  return {
    success: true, journey_map: d.journey_map || null,
    cohort: own?.cohort || null, setup: own?.setup || [], setup_missing: own?.setup_missing || 0, program: own?.program || null,
  };
}

// تواريخ ما قبل الرحلة ليوم دخول المرحلة (stageEntry): واحدة للخريطة وصفحة الموظف
// من فُتحت رحلته بمستوى مبدئي: يوم الفتح وحده (openedDates)، فلا ينتقل دخول مرحلته إلى يوم إثبات مستواه
const stageDates = (r: any, j: any) => [r.profile_completed_at, ...(j?.openedAt ? [j.openedAt] : [j?.baselineAt, ...((j?.pl || []) as any[]).map((x: any) => x.approved_at)])];
// صف كل مشارك في خريطة الرحلة من رحلته المحسوبة (journeyFor): واحد للوحة الجهة وملف الدفعة، فلا تختلفان في عدّ
function mapPeople(rows: any[], journeys: Record<string, any>) {
  return rows.map((r: any) => ({
    id: r.id, name: r.full_name, status: r.status, created_at: r.created_at, journey: journeys[r.id]?.journey || [], milestones: journeys[r.id]?.milestones || [],
    // نسبة التقدم كما يراها المشارك (journeyProgress): لصف العضو في «المتابعة» وحده، والخريطة لا تقرؤها
    progress: journeys[r.id]?.progress ?? null,
    dates: stageDates(r, journeys[r.id]),
  }));
}

// ── خريطة رحلة الدفعة في ملفها (تصور محرر رحلة الدفعة، R0) ──
// بمنطق admin.org-journey نفسه وصلاحيته (قراءة لكل مدير): أعضاء الدفعة الفعليون (cohortMemberIds بقاعدة pickCohort)، ورحلة
// كل منهم من journeyFor، وتعريف الدفعة نفسها (journeyDefinition بدفعتها)، ثم journeyMap بالأسماء وما ينقص كل شخص
export const COHORT_JOURNEY_MAX = 1500;
// الحساب نفسه بلا سجل ولا صلاحية: تقرؤه admin.cohort-journey، واللقطة اليومية للدفعة (cohort-pulse.ts) بحدها (max).
// null: الدفعة غير موجودة. و{ over }: أعضاؤها أكثر من الحد، فلا تُحسب رحلاتهم
export async function cohortRoster(cohortId: string, { max = COHORT_JOURNEY_MAX, now = Date.now() }: { max?: number; now?: number } = {}) {
  const m = await cohortMemberIds(cohortId);
  if (!m) return null;
  if (m.ids.length > max) return { over: m.ids.length, cohort: m.cohort } as const;
  // لحظة القراءة قبل الاستعلامات: ما يقع بعدها يظهر في القراءة التالية، ومنها يتقدم وقت آخر زيارة (cohort-visits.ts)
  const at = new Date(now).toISOString();
  const [rows, def]: any[] = await Promise.all([
    // counting-exempt: معرّفات أعضاء الدفعة من cohortMemberIds (listed)
    m.ids.length ? allFor(m.ids, () => db.from('participants').select('*').order('id'), 'id') : Promise.resolve([]),
    journeyDefinition({}, m.cohort),
  ]);
  const journeys: Record<string, any> = {};
  const queue = [...(rows as any[])];
  const openedOn = await openedDates(m.ids);
  await withBatchedReads(m.ids, () => Promise.all(Array.from({ length: 8 }, async () => {
    for (let r = queue.shift(); r; r = queue.shift()) journeys[r.id] = { ...await journeyFor(r, { lite: true }), openedAt: openedOn[r.id] || null };
  })));
  // «منذ آخر زيارة» (المرحلة 3): تواريخ الدفعة كلها من جداولها بقراءة واحدة لكل جدول (cohort-times.ts)، تُعلَّم بها بنود كل
  // رحلة في مكانها، فيحمل صف العضو لحظاته من الحلقة نفسها. تعذّرها لا يُسقط الجدول: تبقى اللحظات من صف البند وحده
  const facts = Object.fromEntries((rows as any[]).map((r) => {
    const pl = (journeys[r.id]?.pl || []) as any[];
    const approvedAt = journeys[r.id]?.approved ? pl.map((x) => x.approved_at).filter(Boolean).sort().at(-1) || null : null;
    const openedAt = journeys[r.id]?.openedAt || (journeys[r.id]?.provisional ? approvalOf(pl).since : null), base = journeys[r.id]?.baselineAt || null;
    // إعادة القياس بعد فتح الرحلة لا تنقل دخول مرحلته إلى يومها
    return [r.id, { profile_completed_at: r.profile_completed_at, baselineAt: openedAt && base && Date.parse(base) > Date.parse(openedAt) ? openedAt : base, approvedAt, openedAt }];
  }));
  const times = await completionTimes((rows as any[]).map((r) => r.id), facts, now).catch((e) => { console.error('cohort times', cohortId, e); return {} as Record<string, any>; });
  for (const r of rows as any[]) annotateJourney(journeys[r.id]?.journey || [], times[r.id] || {});
  const program = def.program_id ? (await db.from('programs').select('name').eq('id', def.program_id).maybeSingle()).data : null;
  const mapStages = (def.stages || []).filter((s: any) => s.active !== false).sort((x: any, y: any) => x.sort - y.sort);
  const journey_map: any = journeyMap({
    stages: mapStages,
    people: mapPeople(rows as any[], journeys).map((p: any) => ({ ...p, joined_at: m.joined[p.id] || p.created_at || null })),
    cohort: def.cohort, program, list: true, activity: true, today: new Date(now),
    // الموقوفة لهذه الدفعة (R2b) تظهر في مكانها باهتة بلا أعداد
    off: def.stages_off || [],
    // صف لكل عضو من الحلقة نفسها (تبويب «المتابعة»): لا حساب ثانٍ للمرحلة ولا قراءة ثانية للرحلات
    roster: true,
  });
  journey_map.lanes = mapLanes(mapStages);
  // الصفوف تخرج من الخريطة إلى حقلها، فتبقى journey_map كما يقرؤها تبويب «الرحلة»
  const { members, ...map } = journey_map;
  const drift = rosterAgrees(journey_map);
  if (drift.length) console.error('cohort roster drift', cohortId, drift.length);
  // المبدئي من تسكينات الرحلة نفسها المقروءة أعلاه، فلا تقول شارة حالته في «المتابعة» «معتمد المستوى»
  const provisional = new Set((rows as any[]).filter((r) => approvalOf(journeys[r.id]?.pl).provisional).map((r) => r.id as string));
  const roster = await rosterRows(cohortId, rows as any[], members || [], provisional);
  return { cohort: m.cohort, journey_map: map, roster, at };
}
export async function adminCohortJourney(a: Admin, b: Body) {
  const cohortId = String(b.cohort_id || '');
  if (!cohortId) throw new Fail('حدد الدفعة', 400);
  const [r, held] = await Promise.all([cohortRoster(cohortId), heldElsewhere()]);
  if (!r) throw new Fail('الدفعة غير موجودة', 404);
  // رحلة كل عضو تُحسب هنا، فلدفعة أكبر من السقف (الدفعة المفتوحة غالبًا) رسالة صريحة بدل مهلة الدالة
  if ('over' in r) throw new Fail(`الدفعة أكبر من أن تُرسم خريطتها هنا (${r.over} عضوًا، والحد ${COHORT_JOURNEY_MAX}). اعرضها من «أين توقفوا» أو من صفحة كل جهة`, 413);
  // وقت آخر زيارة هذا المدير لهذه الدفعة: يُقرأ ولا يتقدم بالقراءة (يتقدم بعد عرض الشريط، admin.cohort-visit)
  const [visit, graduates] = await Promise.all([visitFor(a, cohortId), graduatesOf(cohortId)]);
  await audit('admin', a.email, 'admin.cohort-journey', 'cohorts', cohortId);
  // البريد والجوال للكاتب وحده، ويُفرَّغان هنا لا في cohortRoster لأن نبض الدفعة يقرؤه أيضًا
  // «ينتظرونني» وفلتر الدور بما عند الإدارة فعلًا (سلّم الملكية)، كعدد الملخص الأسبوعي الذي يفتح هذا التبويب
  return { success: true, journey_map: r.journey_map, roster: contactFor(a, heldTurns(r.roster, held)), at: r.at, visit, graduates };
}

// من أنهى برنامج هذه الدفعة وانتقل إلى غيرها (خلاصة تسجيله المختومة، 20270102100000): ليسوا أعضاء جارين ولا يشغلون مقعدًا.
// null: تعذّرت القراءة أو لم يُطبَّق الترحيل، فلا يظهر السطر ولا تتعطل المتابعة
async function graduatesOf(cohortId: string) {
  const { data, error } = await listed(db.from('enrollments').select('closed_at, summary, participants!inner(id, full_name, is_demo)')
    .eq('cohort_id', cohortId).eq('status', 'withdrawn').eq('closed_reason', 'completed'), 'participants').order('closed_at', { ascending: false }).limit(500);
  if (error) { if (!missingColumn(error)) console.error('cohort graduates:', error.message); return null; }
  return (data || []).map((e: any) => ({ id: e.participants.id, name: e.participants.full_name || null, completed_at: e.closed_at, decision: e.summary?.decision || null }));
}

// صفوف «المتابعة»: ما حسبته الخريطة لكل عضو (المرحلة وسبب التوقف والدور والحضور)، ومعه ما يُعرض ويُبحث به من صفه نفسه
// المقروء أعلاه (الاسم والبريد والجوال والمسمى والجهة)، وآخر نشاط ومجموعته وأين توقف قبل الاعتماد. ثلاث قراءات للدفعة كلها
// أيًا كان عدد أعضائها، ولا قراءة لكل صف. الجوال والبريد للإدارة وحدها كما في قائمة المشاركين (التصور 2.7)، فلا يقرأ هذا
// المسار منسق ولا خبير
async function rosterRows(cohortId: string, rows: any[], members: any[], provisional: Set<string>) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  // قبل الاعتماد وحدهم: خانة «أين توقف» القائمة (onboardingOf)، بقياسهم المبدئي من القراءة نفسها التي تقرؤها قائمة المشاركين
  const before = rows.filter((r) => !['placed', 'enrolled', 'completed', 'suspended', 'withdrawn'].includes(r.status)).map((r) => r.id as string);
  const [active, groups, progress] = await Promise.all([
    lastActiveFor(rows),
    db.from('cohort_group_members').select('participant_id, cohort_groups(name)').eq('cohort_id', cohortId).then((r: any) => (r.data || []) as any[]),
    // بدفعات كقائمة المشاركين (حدها 500)، فلا يطول عنوان الاستعلام في دفعة كبيرة. تعذّرها يُسقط الخانة وحدها لا الجدول
    Promise.all(Array.from({ length: Math.ceil(before.length / 400) }, (_, i) => baselineProgress(before.slice(i * 400, (i + 1) * 400))))
      .then((parts) => Object.assign({}, ...parts) as Record<string, any>).catch(() => ({} as Record<string, any>)),
  ]);
  const groupOf = new Map(groups.map((g: any) => [g.participant_id, g.cohort_groups?.name || null]));
  return members.map((m: any) => {
    const r = byId.get(m.id) || {};
    const g = progress[m.id] || null;
    const o = before.includes(m.id) ? onboardingOf(r, g?.id ? g : null) : null;
    return {
      ...m, email: r.email || null, phone: r.phone || null, job_title: r.job_title || null, organization_name: r.organization_name || null,
      group: groupOf.get(m.id) || null, last_active_at: active[m.id] ?? r.last_login_at ?? null, last_login_at: r.last_login_at || null,
      ...(provisional.has(m.id) ? { level_provisional: true } : {}),
      onboarding: o && STUCK_STEPS.includes(o.step) ? { step: o.step, label: o.label, remaining: o.remaining } : null,
    };
  });
}

// ── 5. الملخص الأسبوعي (من cron.reminders) ──
// مرة في الأسبوع لكل منسق فعّال لجهة نشطة، ولا يُكرر في الأسبوع نفسه.
export async function weeklyReports() {
  const { data: list } = await db.from('org_coordinators').select('*, organizations(id, name, status)')
    .eq('weekly_report', true).neq('status', 'suspended').limit(500);
  const week = isoWeek();
  let sent = 0;
  for (const c of list || []) {
    if (!usable(c)) continue;
    if (c.last_report_at && isoWeek(new Date(c.last_report_at)) === week) continue;
    try {
      const d = await dashboardFor(c);
      // مقيّمو 360 بانتظار تأكيده: بحساب اللوحة نفسه (ratersPendingFor: awaitingFor بشرط القائمة ومفتاح 360) على مشاركي dashboardFor،
      // فما في البريد هو ما في اللوحة. وتعطّل استعلامهم يُسقط قسمهم وحده (يُسجَّل)، ولا يحجب الملخص بمؤشراته
      const raters = await ratersPendingFor(c, d.participants).catch((e) => { console.error('weekly report raters', c.id, e); return []; });
      // الوسم مطالبة بشرط قيمته المقروءة فلا ترسله تشغيلتان، ويُعاد إلى ما كان إن لم يُرسل الملخص ولم يدخل الطابور،
      // فتعيده الساعة التالية في الأسبوع نفسه
      const claim = db.from('org_coordinators').update({ last_report_at: new Date().toISOString() }).eq('id', c.id);
      const { data: mark, error: markError } = await (c.last_report_at ? claim.eq('last_report_at', c.last_report_at) : claim.is('last_report_at', null)).select('id');
      if (markError || !mark?.length) continue;
      try {
        await sendMail(c.email, `ملخص ${c.organizations.name} الأسبوعي`, coordinatorWeeklyMail(c.full_name, c.organizations.name, d.kpis, raters, d.asks), [], { category: 'coord_digest', kind: 'bulk', ref: `coordinator:${c.id}`, recipient: { kind: 'coordinator', id: c.id }, expiresAt: new Date(Date.now() + 7 * 864e5).toISOString() });
      } catch (e) {
        await db.from('org_coordinators').update({ last_report_at: c.last_report_at ?? null }).eq('id', c.id);
        throw e;
      }
      await audit('system', null, 'coordinator.weekly-report', 'org_coordinators', c.id);
      sent += 1;
    } catch (e) { console.error('weekly report', c.id, e); }
  }
  return sent;
}

// ── 6. أثر حذف الجهة: يُعرض على المدير قبل التأكيد ──
export async function orgImpact(_a: Admin, b: Body) {
  const id = String(b.id || '');
  const [{ count: participants }, { count: reports }, coord] = await Promise.all([
    // counting-exempt: أثر حذف الجهة: كل صف مرتبط بها يُذكر، وحساب العرض بلا جهة أبدًا (participants_demo_no_org)
    db.from('participants').select('id', { count: 'exact', head: true }).eq('organization_id', id),
    db.from('reports').select('id', { count: 'exact', head: true }).eq('organization_id', id),
    coordinatorOf(id),
  ]);
  return { success: true, participants: participants ?? 0, reports: reports ?? 0, coordinator: !!coord };
}

// ── صفحة المشارك التفصيلية للمشرف (المرحلة 3 من صفحة الجهة، قرار المالك 2026-12-12) ──
// بإذني «القائمة» و«النشاط» معًا، ولمشارك معدود (listed) من جهته وحدها، ويُسجَّل كل اطلاع. الرحلة من journeyFor نفسها التي يراها
// المشارك (participantJourneyView صرف): المراحل وحالة كل بند ومواعيده، بلا إجابات ولا ملاحظات ولا ملفات ولا درجات
const PID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function participantDetail(c: any, b: Body) {
  const perms = coordPermissions(c.permissions, c.template);
  if (!perms.list || !perms.activity) throw new Fail('تفاصيل المشارك يتيحها فريق البرنامج عند الحاجة', 403, 'no_activity');
  const pid = String(b.participant_id || '');
  if (!PID_RE.test(pid)) throw new Fail('مشارك غير معروف', 400);
  const { data } = await orgVisible(db.from('participants').select('*').eq('id', pid).eq('organization_id', c.organization_id));
  const p = (data || [])[0];
  if (!p) throw new Fail('هذا المشارك ليس من جهتك', 403);
  const j: any = { ...await journeyFor(p, { lite: true }), openedAt: (await openedDates([p.id]))[p.id] || null };
  // طلب السجل بزره يُسجَّل اطلاعًا مستقلًا (participant-ledger) فلا يتضاعف عدّ فتح الصفحة
  await audit('coordinator', c.email, b.ledger ? 'coordinator.participant-ledger' : 'coordinator.participant-view', 'participants', p.id);
  // سجل الرحلة بنطاق المنسق (المرحلة 5) بطلب صريح (ledger) من زر في صفحة المشارك، لا عند كل فتح. البوابات نفسها أعلاه
  const ledger = b.ledger ? await coordLedger(p, j, perms, c.organization_id).catch((err) => { console.error('coord ledger:', err?.message || err); return null; }) : undefined;
  return { success: true, participant: { ...participantJourneyView(p, j, orgView(j, { joined: joinedOf(p), created: p.created_at || null, dates: stageDates(p, j) })), ...(ledger !== undefined ? { ledger } : {}) } };
}
// قراءة نحيفة لما يلزم journeyFile (لا adminParticipant الثقيل): الرحلة من journeyFor نفسها، وتسليمات القياس، والنماذج والمبادرة
// لمن يرى كل حالات المبادرات ومفتاح رؤية الجهة يسمح وحدهم. الناتج من scopeLedger('coord') بقائمة صريحة: صفة بلا اسم ولا ملاحظة ولا رابط
async function coordLedger(p: any, j: any, perms: any, orgId: string) {
  const vis = await visibilityOfOrg(orgId);
  // ومن بدأت مبادرته في جهة سابقة: لا مسيرة وثيقة ولا نماذج منها في السجل
  const was = (await priorOrgOf([p.id])).has(p.id);
  const ini = !was && coordSeesAllStates(perms) && vis.coord_initiatives !== false;
  const safe = (q: any) => q.then((r: any) => r.data || [], () => []);
  // بلا إذن «كل الحالات»: اعتماد الوثيقة وحده وما دامت معتمدة الآن (قاعدة محفظة المبادرات)، فلا تُقرأ المسيرة إلا عندئذ
  const docApprovedNow = !was && !ini && vis.coord_initiatives !== false
    ? await db.from('capstones').select('status').eq('participant_id', p.id).maybeSingle().then((r: any) => r.data?.status === 'approved', () => false)
    : false;
  const [assessments, models, capItems] = await Promise.all([
    safe(db.from('assessments').select('status, submitted_at').eq('participant_id', p.id).eq('status', 'submitted')),
    ini ? safe(db.from('model_submissions').select('id, status, submitted_at, learning_models(key, title_ar)').eq('participant_id', p.id)) : Promise.resolve([]),
    ini || docApprovedNow ? staffJourneyItems(p.id).catch(() => []) : Promise.resolve([]),
  ]);
  // بنود السبرنتات وتدخلاتها ومواعيدها خارج سجل الجهة: عددها وأسماؤها يكشفان المستوى (org-journey.js)
  const mute = orgMute(j, orgView(j, { joined: joinedOf(p) }));
  // وتسليمات النماذج كذلك: ما يُطلب منها في السبرنت يختلف بالمستوى. والوثيقة وبطاقة المبادرة تبقيان من مسيرتهما (capItems)
  const base = { journey: j?.journey || [], program: { id: j?.def?.program_id || null }, participant: { email: p.email || null }, models: mute ? [] : models, assessments };
  return (await journeyFile(p.id, base, capItems, { audience: 'coord', ctx: { perms, vis, docApprovedNow }, ledgerOnly: true, ...(mute ? { mute } : {}) })).ledger;
}
/** ما يراه المشرف من رحلة مشارك: صرف بلا قراءة، والحقول بقائمة صريحة فلا يتسرب حقل جديد من الرحلة */
// view: رحلته بمحطات الجهة (orgView) في برنامج السبرنتات، فالسبرنت حالة واحدة وموعد، بلا بنود ولا أعداد، وبلا عدّ معالم
export function participantJourneyView(p: any, j: any, view: any = null) {
  const stages = ((view ? view.rows : j?.journey) || []).filter((s: any) => s.lane !== 'service').map((s: any) => (s.step ? {
    key: s.key, title: s.title_ar || '', status: s.status, state: s.state, lane: null, done: 0, total: 0,
    window: s.window ? { from: s.window.from ?? null, to: s.window.to ?? null } : null, items: [],
  } : {
    key: s.key, title: s.title_ar || s.title || '', status: s.status || null, lane: s.lane || null,
    done: Number(s.done) || 0, total: Number(s.total) || 0,
    window: s.window ? { from: s.window.from ?? null, to: s.window.to ?? null } : null,
    // optional-exempt: عرض وسم «اختياري» من حقل الرحلة المحسوب في buildJourney (itemOptional)، لا عدّ ولا نسبة
    items: (s.items || []).map((r: any) => ({ title: r.title_ar || r.title || '', status: r.status || null, state: itemStateKey(r), required: !!r.required, completed_at: r.completed_at || null })),
  }));
  const ms = view ? null : j?.milestone_summary || null;
  const progress = view ? view.progress : j?.progress;
  return {
    id: p.id, full_name: p.full_name, job_title: p.job_title || null, last_login_at: p.last_login_at || null,
    progress: Number.isFinite(progress) ? progress : 0, status: p.status || null,
    ...(approvalOf(j?.pl).provisional ? { level_provisional: true } : {}),
    // من خرج من البرنامج لا مرحلة له، كصف القائمة (coordParticipant): تُعرض حالته لا «المرحلة الحالية»
    stage: inProgram(p.status) ? (view ? view.stage : stageNow(j?.journey || []).stage) || null : null,
    stages, milestones: ms ? { done: ms.done ?? null, total: ms.total ?? null, late: ms.late ?? null } : null,
  };
}
