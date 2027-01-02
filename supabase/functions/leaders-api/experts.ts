// ════════════════════════════════════════════════════════════════
// الخبراء: طلب الانضمام، والدعوة، والاعتماد، والملف في لوحة الإدارة
// ════════════════════════════════════════════════════════════════
// ملف واحد للشخص بعدة أدوار. لا يعمل خبير قبل اعتماده (active)، وسعر الساعة
// والملاحظة الداخلية للإدارة وحدها: expertPublic يحذفهما من كل رد لغيرها.
import { bdi, mailButton, mailCode, mailNote, mailShell, mailText } from '../_shared/mail.ts';
import { GOOGLE_CLIENT_ID, SITES } from '../_shared/sites.js';
import { verifyGoogleToken } from './google.ts';
import { all, type AssignmentMail, assignmentNote, audit, CONFIG, consentNeeded, db, Fail, hash, logConsent, mailGuard, mailLater, must, randomCode, randomToken, requireHuman, reserveCodeAttempt, resolveNotes, secretEquals, sendMail, sendOrDiscard } from './core.ts';
import { ownPairs, refuseOwn } from './own-work.ts';
import { visibilityOfMany } from './visibility.ts';
import { expertLoads } from './expert-load.js';
import { requireWrite } from './admin.ts';
import { ownerNoticeLater } from './notify.ts';
import { appSettings } from './settings.ts';
import { DOOR, rolesOf, wrongDoor } from './doors.ts';
import { cleanExpert, cleanRating, expertFieldError, expertPublic, journeyApproved, linkAfterDecisionOk, LINK_CLOSED_AR, expertInviteHash, expertStats, sessionUnits, tallyOnce, googleIdentity, isEmail, latinDigits, MATCH_WEIGHTS, normalizeEmail, normalizePhone, OFFER_HOURS, rankExperts, ratingSummary, teamFirst, teamScoped, fallbackServes, consultOrphanReason, intendedExpert, openStuck, OFFER_TRAIL_ACTIONS, OPEN_REOFFER_MINUTES, PLACEMENT_COLS, participantRequestStatus, participantRequestHint, MIN_RATINGS, expertOwnRating, ratingDrop } from './logic.js';
import { PROVISIONAL } from './level-proof.js';
import { hiddenIds, isLevelHidden } from './level-view.ts';
import { cohortOf } from './programs.ts';
import { fallbackExpert } from './fallback-advisor.ts';
import { expertList as expertGroups, groupCols } from './coaching-groups.ts';
import { markState } from './coach-thread.js';
import { personScopes, scopeFlag } from './person-scope.ts';
import { CONSULT_CONTEXT, CONSULT_ROLES, DIM_AR, EXPERT_ROLE_AR, EXPERT_STATUS, expertRoleAr, LEVEL_AR, markProvisional, RATE_TO_EXPERT, RATE_TO_PARTICIPANT } from './labels.js';
import { applyTrack, approvalBlock, cleanCommittees, COMMITTEE_AR, committeeApplicationAr, committeeCoverage, contentApplyError, contentOnly, workUrl } from './committees.js';
import { bookAccess } from './master-book.js';
import { newDeviceAt, tellNewDevice } from './door-sessions.ts';
import { lifeOf } from './session-life.js';

type Body = Record<string, any>;
type Ctx = { ip: string | null };
type Admin = import('./admin.ts').Admin;

const shell = (title: string, body: string, preheader = '') => mailShell(title, body, { family: 'experts', preheader });
import { firstName } from './hall.js';
import { hoursGenAr, peopleGenAr } from './count-ar.js';

// ── طلب الانضمام (مفتوح) ──
// صفحة بلا حساب، فما يخرج منها من بريد محدود مهما كثرت الطلبات (server-sec-2، تدقيق 2026-11-11). كان كل طلب ببريد
// جديد يرسل رسالتين، فعشرون طلبًا آليًا تستنفد نصيب الإشعارات يومًا كاملًا (D15) وتتوقف دعوات المقيّمين والاعتماد.
// الآن: تحقق بشري قبل أي أثر، ولا رسالة إلى البريد المكتوب لأن أحدًا لم يثبت ملكيته (تصله النتيجة بعد مراجعة الإدارة)،
// وتنبيه المالك مرة على الأكثر في كل نافذة من ست ساعات، جماعيًا يدخل الطابور ولا يزاحم الرموز.
// بريد واحد لملف واحد، وحد لكل شبكة في الساعة، ولا يكشف الرد إن كان البريد مسجلًا
export const APPLY_ALERT_HOURS = 6;
// مسار خبير المحتوى (track: 'content'، تصور أجزاء الكتاب وخبير المحتوى، المرحلة 3): لا أدوار ولا حقول مطابقة، واللجنة
// المطلوبة في committees نفسه. آمن لأن الطلب «بانتظار المراجعة» لا يفتح شيئًا (bookAccess يشترط الفاعل)، والاعتماد بـ approvalBlock.
// الحد والتحقق البشري وفحص البريد والجوال كما هي للمسارين
// journey-guard: طلب الانضمام العام للمسارين، يقرأ البريد والشبكة ولا يرشّح أحدًا
export async function apply(b: Body, ctx: Ctx) {
  const track = applyTrack(b);
  if (!track) throw new Fail('مسار الطلب غير معروف');
  const content = track === 'content';
  const email = normalizeEmail(b.email);
  if (!isEmail(email)) throw new Fail('البريد الإلكتروني غير صحيح');
  const fieldError = expertFieldError(b);
  if (fieldError) throw new Fail(fieldError);
  const fields = cleanExpert(b);
  if (!fields.full_name || fields.full_name.length < 3) throw new Fail('اكتب اسمك الكامل');
  const contentError = content ? contentApplyError(b) : null;
  if (contentError) throw new Fail(contentError);
  if (!content && !fields.roles.length) throw new Fail('اختر دورًا واحدًا على الأقل');
  if (!content && !fields.dimensions.length) throw new Fail('اختر بُعدًا واحدًا على الأقل من أبعاد البرنامج');
  if (!fields.bio || fields.bio.length < 80) throw new Fail(content ? 'عرّف بخبرتك في المحتوى في 80 حرفًا على الأقل' : 'عرّف بخبرتك في 80 حرفًا على الأقل');
  const committees = content ? cleanCommittees(b.committees) : [];
  if (content) {
    Object.assign(fields, { roles: [], levels: [], sectors: [], weekly_hours: null });
    // الرابط الاختياري: رابط LinkedIn في خانته، وغيره سطر في آخر النبذة (لا خانة له في الملف، ولا ترحيل في هذه المرحلة)
    const link = workUrl(b.work_url);
    if (link && /^https:\/\/([a-z]+\.)?linkedin\.com\//i.test(link)) fields.linkedin_url = link;
    else if (link) fields.bio = `${fields.bio.slice(0, 3000 - link.length - 40)}\n\nرابط الأعمال أو السيرة: ${link}`;
  }
  const phone = b.phone ? normalizePhone(b.phone) : null;
  if (b.phone && !phone) throw new Fail('رقم الجوال غير صحيح');
  if (ctx.ip) {
    const { count } = await db.from('experts').select('id', { count: 'exact', head: true })
      .eq('applied_ip', ctx.ip).gte('created_at', new Date(Date.now() - 36e5).toISOString());
    if ((count ?? 0) >= 5) throw new Fail('طلبات كثيرة من هذه الشبكة، حاول بعد ساعة', 429, 'rate');
  }
  // بعد الحد (لا يُستهلك رمز التحقق على طلب سيُرفض) وقبل قراءة البريد: المسجل والجديد يُطلب منهما التحقق نفسه
  await requireHuman(b, ctx, 'استقبال طلبات الانضمام متوقف مؤقتًا، حاول بعد قليل');
  const { data: exists } = await db.from('experts').select('id').eq('email', email).maybeSingle();
  // حد معروف: بريد مسجل (ومنه خبير رحلة يطلب عضوية لجنة) يُرد بالاستلام نفسه ولا يُحفظ ولا ينبّه المالك، حفظًا لقاعدة
  // ألا يكشف النموذج العام هل البريد مسجل. عضوية اللجنة لخبير قائم تُضاف من ملفه في قسم الخبراء
  if (exists) return { success: true, received: true };
  const row = must(await db.from('experts').insert({ ...fields, email, phone, status: 'applied', source: 'application', applied_ip: ctx.ip }).select('id').single()) as any;
  // اللجان في تحديث مستقل كما في adminSave: قبل ترحيلها (20261113100000) يبقى الطلب محفوظًا، والإدارة تحدد لجنته عند المراجعة
  // وإن فشل حفظها يُسجَّل ذلك في السجل، ولا يذكر بريد المالك إلا ما حُفظ فعلًا، فلا يختلف التنبيه عن الصف
  let saved = committees;
  if (committees.length) {
    const { error } = await db.from('experts').update({ committees }).eq('id', row.id);
    if (error) { console.error('expert.apply committees', error); saved = []; }
  }
  await audit('system', email, 'expert.apply', 'experts', row.id, null, content ? { track, committees, dimensions: fields.dimensions, ...(saved.length ? {} : { committees_saved: false }) } : null);
  await alertApplication(row.id, { ...fields, committees: saved }).catch(() => {});
  return { success: true, received: true };
}

// كل طلب سطر في Slack (expert_application، مركز الإشعارات): نوعه ورابط الطلبات، بلا اسم ولا بريد، ويدخل الملخص اليومي.
// والبريد احتياط حين لا يصل Slack، ولأول طلب في النافذة (ست ساعات بتوقيت ثابت) وحده، وزره يفتح الطلبات كلها. الأقدم
// في النافذة هو من يحمل البريد، فطلبان متزامنان لا يرسلان رسالتين ولا يضيعانها
// journey-guard: تنبيه المالك بطلب جديد، لا ترشيح فيه
async function alertApplication(id: string, fields: { full_name: string | null; title?: string | null; committees?: string[]; dimensions?: string[] }) {
  const span = APPLY_ALERT_HOURS * 36e5;
  const since = new Date(Math.floor(Date.now() / span) * span).toISOString();
  const { data: first } = await db.from('experts').select('id').eq('source', 'application').gte('created_at', since)
    .order('created_at').order('id').limit(1).maybeSingle();
  // طلب عضوية لجنة يُسمّى باسمه في البريد، ولجنته وإطاره تحت الاسم
  const committee = (fields.committees || []).length ? committeeApplicationAr(fields) : '';
  const kind = committee ? 'طلب عضوية لجنة' : 'طلب انضمام خبير';
  const mail = first?.id === id ? {
    subject: `${kind}: ${fields.full_name}`, kind: 'bulk' as const,
    html: shell(kind,
      mailText(`${bdi(fields.full_name)}${fields.title ? ` · ${bdi(fields.title)}` : ''}`)
      + (committee ? mailText(committee) : '')
      + mailText(`تصلك رسالة واحدة على الأكثر كل ${APPLY_ALERT_HOURS} ساعات، وما يصل بعدها من طلبات تجده في القائمة نفسها.`)
      + mailButton(`${SITES.admin}/#/leaders/experts`, 'راجع الطلبات')),
  } : null;
  ownerNoticeLater('expert_application', { line: `🧑‍🏫 ${kind} جديد`, mail, ref: `expert:${id}` });
}

// جلسات الخبراء القادمة المحجوزة كلها، بصفحات مرتبة فلا يقطعها حد القراءة: حِملهم في قائمة الإدارة وفي الترشيح منها. null: تعذّرت
const upcomingRows = (): Promise<any[] | null> => {
  const now = new Date().toISOString();
  // group-once: tallyOnce
  return all(async (f, t) => db.from('coaching_sessions').select(await groupCols('id, expert_id, participant_id, status, starts_at')).eq('status', 'booked')
    .gte('starts_at', now).not('expert_id', 'is', null).order('starts_at').order('id').range(f, t)).catch((e) => { console.error('experts upcoming', e?.message || e); return null; });
};

// ── لوحة الإدارة ──
// journey-guard: لوحة الإدارة تعرض الشبكة كلها بخدمتيها
export async function adminList() {
  const [rows, { data: sessions }, live, rated, upcoming] = await Promise.all([
    db.from('experts').select('*').order('created_at', { ascending: false }).limit(500).then((r) => must(r) as any[]),
    // group-once: expertStats
    db.from('coaching_sessions').select(await groupCols('id, expert_id, participant_id, status, starts_at, ends_at')).not('expert_id', 'is', null).limit(5000),
    db.from('expert_requests').select('expert_id, participant_id, status').in('status', ['offered', 'accepted']).not('expert_id', 'is', null).limit(5000),
    db.from('expert_ratings').select('expert_id, overall').eq('direction', 'to_expert').limit(5000),
    upcomingRows(),
  ]);
  const group = (list: any[] | null) => { const m: Record<string, any[]> = {}; for (const x of list || []) (m[x.expert_id] ||= []).push(x); return m; };
  const by = group(sessions as any[]), stars = group(rated.data);
  // الحِمل الآن ومن يخدمهم (expert-load.js). تعذّر قراءة الطلبات أو الجلسات القادمة يعني حِملًا غير معروف (null)، لا صفرًا
  const loads = live.error || !upcoming ? null : expertLoads({ requests: live.data || [], sessions: upcoming });
  const full = rows.map((e) => ({
    ...e, stats: expertStats(by[e.id] || [], e.hourly_rate),
    load: loads ? loads.by[e.id] || { requests: 0, upcoming: 0, people: 0 } : null,
    rating: stars[e.id] ? ratingSummary(stars[e.id]) : null,
  }));
  // تغطية لجنتي المحتوى والقياس من السجل نفسه (committees.js): من فيهما، وما ينقص كل لجنة
  return { success: true, experts: full, serving: loads ? loads.serving : null, committees: committeeCoverage(rows),
    // تعذّر قراءة التقييمات يُقال، فلا يُقرأ «لم يُقيَّم»
    ...(rated.error ? { ratings_failed: true } : {}), ...(rows.length >= 500 ? { capped: true, limit: 500 } : {}) };
}

// آخر جلسات الخبير بالكيان: الفردية بصفها، والجماعية سطر واحد بعدد مدعويها وحالتها (sessionUnits)
const recentUnits = (rows: any[]) => sessionUnits(rows).map((u: any) => (u.group
  ? { id: u.key, group: true, status: u.status, starts_at: u.starts_at, ends_at: u.ends_at, count: u.rows.filter((x: any) => x.status !== 'cancelled').length }
  : u.rows[0]));

// journey-guard: ملف الخبير في الإدارة بخدمتيه
export async function adminGet(_a: Admin, b: Body) {
  const e = must(await db.from('experts').select('*').eq('id', String(b.id || '')).maybeSingle());
  if (!e) throw new Fail('الخبير غير موجود', 404);
  const count = (t: string) => db.from(t).select('participant_id', { count: 'exact', head: true }).eq('reviewed_by', e.email);
  const [{ data: log }, { data: sessions }, reqs, models, caps] = await Promise.all([
    db.from('audit_log').select('actor, action, created_at').eq('entity', 'experts').eq('entity_id', e.id).order('created_at', { ascending: false }).limit(30),
    // group-once: expertStats
    db.from('coaching_sessions').select(await groupCols('id, participant_id, status, starts_at, ends_at, participants(full_name)')).eq('expert_id', e.id).order('starts_at', { ascending: false }).limit(500),
    count('participant_requirements'), count('model_submissions'), count('capstones'),
  ]);
  // المراجعات تُنسب بالبريد: المستشار يراجع من حسابه في لوحة الإدارة بالبريد نفسه
  const reviews = { requirements: reqs.count ?? 0, models: models.count ?? 0, capstones: caps.count ?? 0 };
  return {
    success: true, expert: e, activity: log || [],
    // «آخر الجلسات» بالكيان: الجلسة الجماعية سطر واحد بعدد مدعويها، لا سطر لكل مدعو
    service: { ...expertStats(sessions || [], e.hourly_rate), reviews, recent: recentUnits((sessions || []) as any[]).slice(0, 12) },
    ratings: await expertRatings(e.id),
  };
}

// عضو اللجنة بلا دور: حقول المطابقة لا تخصه، فتُفرَّغ على الخادم ولو أرسلتها الواجهة (كما في portalProfileSave)
function dropMatchFields(fields: Record<string, any>, committees: string[]) {
  if ((fields.roles || []).length || !committees.length) return;
  Object.assign(fields, { levels: [], sectors: [], weekly_hours: null, hourly_rate: null });
}
// إضافة خبير من الإدارة (يُدعى) أو تعديل ملف قائم. opts.assignment من «ادعُ وأضف» في فريق الدفعة (team.ts) وحده:
// سطر التكليف في الدعوة نفسها، فلا يُرسل للمدعو بريدان. الفعل admin.expert-save يمرر ctx هنا، ولا assignment فيه
// journey-guard: حفظ الملف من الإدارة، لا ترشيح فيه
export async function adminSave(a: Admin, b: Body, opts: { assignment?: AssignmentMail } = {}) {
  requireWrite(a);
  const fieldError = expertFieldError(b, { withAdmin: true });
  if (fieldError) throw new Fail(fieldError);
  const fields = cleanExpert(b, { withAdmin: true });
  if (!fields.full_name || fields.full_name.length < 3) throw new Fail('اكتب اسم الخبير');
  const phone = b.phone ? normalizePhone(b.phone) : null;
  if (b.phone && !phone) throw new Fail('رقم الجوال غير صحيح');
  const now = new Date().toISOString();
  if (b.id) {
    const before = must(await db.from('experts').select('*').eq('id', String(b.id)).maybeSingle());
    if (!before) throw new Fail('الخبير غير موجود', 404);
    const committeesNext = 'committees' in b ? cleanCommittees(b.committees) : cleanCommittees(before.committees);
    dropMatchFields(fields, committeesNext);
    // شرط الاعتماد يبقى بعده: المعتمد لا يُحفظ بلا دور ولا لجنة، ولا عضو لجنة المحتوى بلا إطار (approvalBlock)
    const block = portalWorking(before) ? approvalBlock({ ...before, ...fields, committees: committeesNext }) : null;
    if (block) throw new Fail(`${block.replace(/ قبل الاعتماد$/, '')}، لأن الملف معتمد`);
    if (journeyApproved(before) && !journeyApproved({ ...before, ...fields })) await fallbackGuard(before.id);
    // سحب الأهلية يُسقط اعتماده نائبًا قبل الكتابة (فرق الخبراء، المرحلة 1): إن تعذّر لا يُحفظ، فلا يبقى اعتماد بلا أهلية
    if (journeyApproved(before) && !journeyApproved({ ...before, ...fields })) await (await import('./team.ts')).onEligibilityLost(a.email, before.id);
    let saved = must(await db.from('experts').update({ ...fields, phone, updated_at: now }).eq('id', before.id).select('*').single());
    // عضوية اللجان في تحديث مستقل: قبل تطبيق ترحيلها (20261113100000) يُحفظ الملف ويُقال ذلك بدل أن يفشل الحفظ كله
    let committees_ready = true;
    if ('committees' in b) {
      const next = cleanCommittees(b.committees);
      if (next.slice().sort().join() !== [...(before.committees || [])].sort().join()) {
        const up = await db.from('experts').update({ committees: next }).eq('id', before.id).select('*').single();
        if (up.error) committees_ready = false; else saved = up.data;
      }
    }
    // إذن «تحميل بلا وسم» (وثيقة المبادرة، المرحلة 4): تحديث مستقل، فلا يفشل الحفظ قبل تطبيق ترحيله
    if ('clean_download' in b && (b.clean_download === true) !== (before.clean_download === true)) {
      const up = await db.from('experts').update({ clean_download: b.clean_download === true }).eq('id', before.id).select('*').single();
      if (!up.error) saved = up.data;
    }
    await audit('admin', a.email, 'expert.update', 'experts', saved.id, before, saved);
    return { success: true, expert: saved, committees_ready };
  }
  const email = normalizeEmail(b.email);
  if (!isEmail(email)) throw new Fail('بريد الخبير غير صحيح');
  const { data: dup } = await db.from('experts').select('id, status').eq('email', email).maybeSingle();
  if (dup) throw new Fail(`لهذا البريد ملف خبير قائم (${(EXPERT_STATUS as Record<string, string>)[dup.status] || dup.status})`, 409);
  dropMatchFields(fields, cleanCommittees(b.committees));
  let saved = must(await db.from('experts').insert({ ...fields, email, phone, status: 'invited', source: 'admin', invited_at: now }).select('*').single());
  // عضوية اللجان تُحدَّد عند الإنشاء أيضًا (عضو اللجنة يُدعى من هنا، فالانضمام العام للرحلة وحدها)، في تحديث مستقل كالتعديل
  let committees_ready = true;
  const cs = cleanCommittees(b.committees);
  if (cs.length) {
    const up = await db.from('experts').update({ committees: cs }).eq('id', saved.id).select('*').single();
    if (up.error) committees_ready = false; else saved = up.data;
  }
  await audit('admin', a.email, 'expert.create', 'experts', saved.id, null, saved);
  if (b.send_invite !== false) await invite(saved, opts.assignment);
  return { success: true, expert: saved, invited: b.send_invite !== false, committees_ready };
}

// الدعوة رابط دخول إلى لوحة الخبير نفسها (لا إلى تطبيق المشارك): رمز طويل صالح سبعة أيام ولمرة واحدة،
// يمر بمسار التحقق نفسه (expert_challenges)، فيدخل المدعو ويستكمل ملفه بأسئلة الخبير ثم ينتظر الاعتماد.
const INVITE_DAYS = 7;
export const portalUrl = () => `${SITES.leaders}/x`;
// journey-guard: الدعوة تحدّث وقت الإرسال وحده
async function invite(e: any, assignment?: AssignmentMail) {
  const code = randomToken();
  must(await db.from('expert_challenges').insert({ expert_id: e.id, email: e.email, code_hash: await hash(code), ip: null, expires_at: new Date(Date.now() + INVITE_DAYS * 864e5).toISOString() }));
  const link = `${portalUrl()}${expertInviteHash(e.email, code)}`;
  // عضو اللجنة بلا دور في الرحلة: دعوة لمراجعة الكتاب الأم، بلا «أدوارك» ولا «طلبات الخدمة»
  if (contentOnly(e) && !assignment) return inviteReviewer(e, link);
  await sendMail(e.email, 'دعوة إلى شبكة خبراء برنامج القادة', shell(`أهلًا ${firstName(e.full_name)}`,
    mailText('يسعدنا أن ندعوك للانضمام إلى شبكة خبراء برنامج القادة، لتقديم خبرتك لقادة المشاريع في مراحل البرنامج.')
    + (assignment ? assignmentNote(assignment) : '')
    + (e.status === 'active'
      ? mailText('ملفك معتمد في الشبكة. ادخل إلى لوحتك لتتابع طلبات الخدمة وجلساتك وساعات خبرتك.') + mailButton(link, 'ادخل إلى لوحة الخبير')
      : mailText('ابدأ باستكمال ملفك كخبير: أدوارك، والأبعاد التي تتقنها، ونبذة عن خبرتك. نراجعه ثم نفعّل لوحتك.') + mailButton(link, 'استكمل ملفك كخبير'))
    + mailNote(`الرابط شخصي، صالح ${INVITE_DAYS} أيام ولمرة واحدة. بعدها تدخل من ${portalUrl()} ببريدك هذا.`)), [], { category: 'expert_work' });
  await db.from('experts').update({ invited_at: new Date().toISOString() }).eq('id', e.id);
}
// تعهد السرية في دعوة بوابة الكتاب وبريد اعتماد العضوية: يُعرف قبل الدخول، ويُوقَّع في أول دخول (BOOK_PLEDGE_AR)
export const BOOK_PLEDGE_MAIL_AR = 'في أول دخول تقرأ تعهد السرية وتؤكده قبل أن يُفتح لك الكتاب، وكل نسخة منه تحمل علامة مائية باسمك وبريدك.';
// لجانه بأسمائها: «لجنة المحتوى» أو «لجنتي المحتوى والقياس»
const committeesAr = (e: any) => {
  const cs = cleanCommittees(e.committees);
  return cs.length === 2 ? 'لجنتي المحتوى والقياس' : (COMMITTEE_AR as Record<string, string>)[cs[0]] || 'لجنة المحتوى';
};
// journey-guard: دعوة عضو اللجنة تحدّث وقت الإرسال وحده
async function inviteReviewer(e: any, link: string) {
  await sendMail(e.email, 'دعوة لمراجعة الكتاب الأم لبرنامج القادة', shell(`أهلًا ${firstName(e.full_name)}`,
    mailText(`يسعدنا أن ندعوك لمراجعة الكتاب الأم لبرنامج القادة عضوًا في ${bdi(committeesAr(e))}: تقرأ الأطر الثلاثة بأبوابها ومستوياتها، وتعلّق على أي قسم باسمك.`)
    + (e.status === 'active'
      ? mailText('عضويتك معتمدة، والكتاب متاح لك في بوابة الخبير.') + mailButton(link, 'افتح الكتاب الأم')
      : mailText('ابدأ بتأكيد اسمك ونبذة قصيرة عن خبرتك والإطار الذي تراجعه، ثم نعتمد عضويتك ويُفتح لك الكتاب.') + mailButton(link, 'أكّد بياناتك'))
    + mailNote(`الرابط شخصي، صالح ${INVITE_DAYS} أيام ولمرة واحدة. بعدها تدخل من ${portalUrl()} ببريدك هذا. ${BOOK_PLEDGE_MAIL_AR}`)), [], { category: 'expert_work' });
  await db.from('experts').update({ invited_at: new Date().toISOString() }).eq('id', e.id);
}

// journey-guard: إعادة الدعوة من الإدارة
export async function adminInvite(a: Admin, b: Body) {
  requireWrite(a);
  const e = must(await db.from('experts').select('*').eq('id', String(b.id || '')).maybeSingle());
  if (!e) throw new Fail('الخبير غير موجود', 404);
  if (['suspended', 'rejected'].includes(e.status)) throw new Fail('غيّر حالة الخبير أولًا ثم أعد الدعوة');
  await invite(e);
  await audit('admin', a.email, 'expert.invite', 'experts', e.id);
  return { success: true };
}

// المشرف الافتراضي لا يُوقف ولا يُسحب دوره ما دام يغطي مشاركين (الميزة 2): وإلا صاروا بلا أحد بصمت.
// يُغيَّر المشرف من الإعدادات أولًا. تعذّر عدّ من يغطيهم يمنع أيضًا: لا يُحسم بتخمين
async function fallbackGuard(expertId: string) {
  const { fallbackAdvisorId } = await import('./fallback-advisor.ts');
  if ((await fallbackAdvisorId()) !== expertId) return;
  const { fallbackCoverage } = await import('./advisor.ts');
  const n = (await fallbackCoverage()).covered.length;
  if (n) throw new Fail(`هذا الخبير هو المشرف الافتراضي ويغطي ${peopleGenAr(n)} الآن. اختر مشرفًا افتراضيًا غيره من الإعدادات أولًا`, 409, 'fallback_covering', { covering: n });
}

// الاعتماد والإيقاف والرفض: الانتقالات المسموحة فقط، ورسالة للخبير عند الاعتماد أو الرفض
const MOVES: Record<string, string[]> = {
  applied: ['active', 'rejected'], invited: ['active', 'rejected'], active: ['paused', 'suspended'],
  paused: ['active', 'suspended'], suspended: ['active'], rejected: ['active'],
};
// journey-guard: الاعتماد نفسه، وشرطه approvalBlock في committees.js
export async function adminSetStatus(a: Admin, b: Body) {
  requireWrite(a);
  const e = must(await db.from('experts').select('*').eq('id', String(b.id || '')).maybeSingle());
  if (!e) throw new Fail('الخبير غير موجود', 404);
  const to = String(b.status || '');
  if (!(MOVES[e.status] || []).includes(to)) throw new Fail('لا يمكن نقل الخبير إلى هذه الحالة من حالته الآن');
  // دور في الرحلة أو عضوية في لجنة، وعضو لجنة المحتوى بإطار (approvalBlock في committees.js)
  const block = to === 'active' ? approvalBlock(e) : null;
  if (block) throw new Fail(block);
  if (journeyApproved(e) && !journeyApproved({ ...e, status: to })) { await fallbackGuard(e.id); await (await import('./team.ts')).onEligibilityLost(a.email, e.id); }
  const now = new Date().toISOString();
  const patch: Body = { status: to, updated_at: now, ...(to === 'active' && !e.approved_at ? { approved_by: a.email, approved_at: now } : {}) };
  const saved = must(await db.from('experts').update(patch).eq('id', e.id).select('*').single());
  await audit('admin', a.email, `expert.${to}`, 'experts', e.id, { status: e.status }, { status: to, reason: b.reason || null });
  if (to === 'active' && ['applied', 'invited', 'rejected'].includes(e.status) && contentOnly(saved)) {
    mailLater(sendMail(e.email, 'صار الكتاب الأم متاحًا لك', shell(`مرحبًا بك ${firstName(e.full_name)}`,
      mailText(`اعتُمدت عضويتك في ${bdi(committeesAr(saved))}، وصار الكتاب متاحًا لك في بوابة الخبير: اقرأه وعلّق على أي قسم باسمك.`)
      + mailButton(portalUrl(), 'افتح الكتاب الأم')
      + mailNote(`ادخل ببريدك هذا. ${BOOK_PLEDGE_MAIL_AR}`)), [], { category: 'expert_work' }), 'experts mail');
  } else if (to === 'active' && ['applied', 'invited', 'rejected'].includes(e.status)) {
    mailLater(sendMail(e.email, 'اعتُمدت في شبكة خبراء برنامج القادة', shell(`مرحبًا بك ${firstName(e.full_name)}`,
      mailText('اعتُمد ملفك في شبكة خبراء برنامج القادة. ستصلك طلبات الخدمة المناسبة لأدوارك وتخصصك، وتتابعها من لوحة الخبير.')
      + mailButton(portalUrl(), 'افتح لوحة الخبير')), [], { category: 'expert_work' }), 'experts mail');
  }
  if (to === 'rejected' && e.status === 'applied') {
    mailLater(sendMail(e.email, 'بخصوص طلب انضمامك إلى شبكة الخبراء', shell(`شكرًا ${firstName(e.full_name)}`,
      mailText('نقدّر اهتمامك بالانضمام إلى شبكة خبراء برنامج القادة. لا تتوافق احتياجات الدفعة الحالية مع ملفك، وسنحتفظ به لدفعات قادمة.')), [], { category: 'expert_work' }), 'experts mail');
  }
  return { success: true, expert: saved };
}

// ════════════════════════════════════════════════════════════════
// الإسناد: طلب ← ترشيح ← عرض 24 ساعة ← قبول، أو انتقال للتالي
// ════════════════════════════════════════════════════════════════
// حالة الطلب في expert_requests وحدها. tried يحفظ كل من عُرض عليه فلا يعود إليه،
// وقيد «طلب قائم واحد لكل مشارك ودور» في القاعدة يمنع التكرار.
const LIVE = ['open', 'offered', 'accepted'];
const roleAr = expertRoleAr;

// المستوى بكلمته للخبير، ومعه «مبدئي» قبل أن يثبت. الترشيح يقرأ المستوى نفسه، والعرض وحده يُعلَّم أو يُحجب (hiddenIds)
const levelWord = (x: any): string | null => (x?.level ? markProvisional((LEVEL_AR as Record<string, string>)[x.level], x.source === PROVISIONAL && !x.approved_at) : null);

// ما يحتاجه المشارك: مستواه في البُعد المطلوب (من تسكينه) وقطاعه
async function needFor(participantId: string, role: string, dimension: string | null) {
  const p = must(await db.from('participants').select(`id, full_name, email, sector, placements(${PLACEMENT_COLS})`).eq('id', participantId).maybeSingle()) as any;
  if (!p) throw new Fail('المشارك غير موجود', 404);
  if (!(EXPERT_ROLE_AR as Record<string, unknown>)[role]) throw new Fail('دور غير معروف');
  const dim = dimension && (DIM_AR as Record<string, string>)[dimension] ? dimension : null;
  const place = dim ? (p.placements || []).find((x: any) => x.dimension === dim) || null : null;
  return { p, need: { role, dimension: dim, level: place?.level || null, sector: p.sector || null }, levelAr: levelWord(place) };
}

// الخبراء بحِملهم الحالي، وهل خدموا المشارك من قبل
async function candidates(need: any, participantId: string, tried: string[] = [], scoped = false) {
  let [{ data: experts }, { data: reqs }, upcoming, { data: past }, { data: me }] = await Promise.all([
    db.from('experts').select('*').eq('status', 'active').contains('roles', [need.role]),
    db.from('expert_requests').select('expert_id').in('status', ['offered', 'accepted']).not('expert_id', 'is', null),
    upcomingRows(),
    // group-once-exempt: جلسات مشارك واحد مع الخبراء (هل خدمه من قبل)، صف واحد له في كل جلسة
    db.from('coaching_sessions').select('expert_id').eq('participant_id', participantId).not('expert_id', 'is', null),
    db.from('participants').select('id, email, organization_id').eq('id', participantId).maybeSingle(),
  ]);
  // خدمة الرحلة وحدها (journeyApproved): الاستعلام يشترط الدور، والحارس هنا يبقيه شرطًا واحدًا مع بقية المواضع
  experts = (experts || []).filter(journeyApproved) as any;
  // الخبير لا يُرشَّح لنفسه حين يكون مشاركًا بالبريد نفسه
  const self = String((me as any)?.email || '').toLowerCase();
  if (self) experts = (experts || []).filter((e: any) => String(e.email || '').toLowerCase() !== self) as any;
  // وببريده البديل كذلك
  const isOwn = await ownPairs(experts || []);
  experts = (experts || []).filter((e: any) => !isOwn(e.id, participantId)) as any;
  const tally = (rows: any[] | null) => {
    const m: Record<string, number> = {};
    for (const x of rows || []) m[x.expert_id] = (m[x.expert_id] || 0) + 1;
    return m;
  };
  // الجلسات القادمة بالكيان: الجماعية مرة واحدة في حِمل الخبير
  const r = tally(reqs), u = tallyOnce(upcoming as any[]) as Record<string, number>, served = new Set((past || []).map((x: any) => x.expert_id));
  const ratings = await ratingsBy((experts || []).map((e: any) => e.id));
  const ranked = rankExperts((experts || []).map((e: any) => ({ ...e, load: { requests: r[e.id] || 0, upcoming: u[e.id] || 0 }, served: served.has(e.id), rating: ratings[e.id] || null })), need, tried);
  const read = await cohortTeam(me);
  // تعذر قراءة الفريق (null) لا يعني «بلا فريق»: يُعرض الترتيب العام بدل الإحالة إلى المشرف العام بسبب غير صحيح
  const team = read || [];
  if (!scoped || read === null) return teamFirst(ranked, team);
  // ما يراه المشارك ويختار منه (م1 من تصور الأدوار): فريق دفعته وحده. إن خلا الفريق للدور يُحال إلى المشرف العام
  // (fallback_advisor) بدل «لا خبير متاح»، ولا يُقال للمشارك إن دفعته بلا فريق
  const own = teamScoped(ranked, team);
  if (own.length) return own;
  const fb = await fallbackExpert().catch(() => null);
  // journey-guard: الإحالة تشترط ما يشترطه الترشيح (البند 3 من المراجعة النقدية): معتمد للرحلة (fallbackExpert) ويحمل الدور المطلوب
  if (!fb || !fallbackServes(fb, need.role) || tried.includes(fb.id) || (self && String(fb.email || '').toLowerCase() === self) || (await ownPairs([fb]))(fb.id, participantId)) return [];
  const row = (experts || []).find((e: any) => e.id === fb.id) || await fallbackCard(fb.id);
  return row ? [{ ...row, team: false, fallback: true }] : [];
}

// journey-guard: المشرف العام يمر بـjourneyApproved في fallbackExpert قبل الوصول هنا، وهذه قراءة بطاقته كاملة وحدها
async function fallbackCard(id: string) {
  return must(await db.from('experts').select('*').eq('id', id).maybeSingle()) as any;
}

// فريق دفعة المشارك: مستشارها الأساسي وخبراء cohort_experts. خطأ القراءة لا يوقف طلب الخبير: يُعرض الترتيب العام.
export async function cohortTeam(p: any): Promise<string[] | null> {
  if (!p?.id) return [];
  try {
    const { cohort } = await cohortOf(p);
    const c: any = cohort;
    if (!c?.id) return [];
    const { data, error } = await db.from('cohort_experts').select('expert_id').eq('cohort_id', c.id);
    if (error) return null;
    return [...new Set([c.advisor_expert_id, ...(data || []).map((x: any) => x.expert_id)].filter(Boolean))] as string[];
  } catch { return null; }
}

// معاينة الترشيح للإدارة قبل الإسناد، بتفصيل النقاط
export async function adminMatch(_a: Admin, b: Body) {
  const { need } = await needFor(String(b.participant_id || ''), String(b.role || ''), b.dimension || null);
  const list = await candidates(need, String(b.participant_id));
  return {
    success: true, need, weights: MATCH_WEIGHTS,
    candidates: list.slice(0, 8).map((e: any) => ({ id: e.id, full_name: e.full_name, title: e.title, roles: e.roles, dimensions: e.dimensions, levels: e.levels, weekly_hours: e.weekly_hours, load: e.load, served: e.served, match: e.match })),
  };
}

// يعرض الطلب على التالي في الترتيب (أو على خبير بعينه)، ويغلقه «لا خبير مطابق» حين تنفد القائمة
// مهلة الرد من الإعدادات (experts.offer_hours)، وOFFER_HOURS احتياط إن تعذرت القراءة
export async function offerHours(): Promise<number> {
  try { return Number((await appSettings() as any).experts?.offer_hours) || OFFER_HOURS; } catch { return OFFER_HOURS; }
}
// كل انتقال لحالة الطلب مشروط بالحالة التي قُرئ عليها (سباق العروض، تدقيق 2026-12-05): كانت الكتابة بالمعرّف وحده، فقبول
// واعتذار متزامنان، أو إلغاء الإدارة مع قبول الخبير، أو عرضان من مسارين، يكتب آخرهما فوق الأول. لا صف تغيّر = تغيّرت الحالة
// قبلنا، فيُرد تعارض 409 (gone) الذي يعالجه العميل أصلًا ولا يُكتب سجل ولا يُرسل بريد
const REQUEST_CHANGED_AR = 'تغيّرت حالة هذا الطلب الآن. حدّث الصفحة';
async function moveRequest(id: string, from: string, patch: Record<string, unknown>, msg = REQUEST_CHANGED_AR, also: Record<string, unknown> = {}) {
  let q = db.from('expert_requests').update(patch).eq('id', id).eq('status', from);
  for (const [k, v] of Object.entries(also)) q = q.eq(k, v);
  const rows = must(await q.select('id')) as any[];
  if (!rows?.length) throw new Fail(msg, 409, 'gone');
}

async function offerNext(req: any, pick?: any, cause: 'offer_expired' | 'declined' | null = null) {
  // العرض السابق انتهى بالاعتذار أو المهلة أو التحويل: يُغلق «ينتظرك» عند من عُرض عليه (المرحلة 2ج)
  await resolveNotes(`offer:${req.id}`);
  const { p, need, levelAr } = await needFor(req.participant_id, req.role, req.dimension);
  const list = pick ? [pick] : await candidates(need, req.participant_id, req.tried || [], String(req.manual_reason || '').startsWith(CHOSEN));
  const now = new Date();
  if (!list.length) {
    await moveRequest(req.id, 'open', { status: 'unmatched', expert_id: null, offer_token_hash: null, expires_at: null, updated_at: now.toISOString() });
    await audit('system', null, 'expert-request.unmatched', 'expert_requests', req.id);
    // سطر Slack بالدور وحده (لا اسم المشارك)، والبريد بالاسم احتياطًا حين لا يصل Slack (expert_no_match)
    ownerNoticeLater('expert_no_match', {
      line: `🔎 لا خبير متاح لطلب ${roleAr(req.role)}`, ref: `expert_request:${req.id}`,
      mail: { subject: `لا خبير متاح: ${roleAr(req.role)} لـ ${p.full_name}`, html: shell('طلب بلا خبير مطابق',
        mailText(`لم يقبل أحد من الخبراء المطابقين طلب ${roleAr(req.role)} للمشارك ${bdi(p.full_name)}، أو لا أحد متاح. أسنده يدويًا أو أضف خبيرًا.`)
        + mailButton(`${SITES.admin}/#/leaders/experts?view=requests`, 'افتح الطلبات')) },
    });
    return { status: 'unmatched' };
  }
  const e = list[0];
  const token = randomToken();
  const hours = await offerHours();
  const expires = new Date(now.getTime() + hours * 36e5);
  await moveRequest(req.id, 'open', {
    status: 'offered', expert_id: e.id, offer_token_hash: await hash(token), offered_at: now.toISOString(), expires_at: expires.toISOString(),
    score: e.match?.total ?? null, updated_at: now.toISOString(),
  });
  await audit('system', null, 'expert-request.offered', 'expert_requests', req.id, null, { expert_id: e.id, score: e.match?.total ?? null });
  // الإحالة إلى المشرف العام بسببها (orphan_reason، قيمة مغلقة من ORPHAN_REASON) في التدقيق وحده، فلا عمود جديد
  if (e.fallback) await audit('system', null, 'expert-request.fallback', 'expert_requests', req.id, null, { expert_id: e.id, orphan_reason: consultOrphanReason((req.tried || []).length, cause) });
  // من لم تُحفظ قراءة دليله لا يصل مستواه بريد الخبير
  const shown = levelAr && !(await isLevelHidden(p.id)) ? levelAr : null;
  const what = [roleAr(req.role), need.dimension ? (DIM_AR as Record<string, string>)[need.dimension] : null, shown ? `مستوى ${shown}` : null].filter(Boolean).join(' · ');
  // البريد يحمل الرمز الوحيد للعرض (لا يُحفظ إلا بصمته): يُنتظر حتى يُرسل أو يدخل الطابور قبل الرد، فلا يُقطع بانتهاء الطلب.
  // تعذّره لا يُفشل الإسناد: يبقى العرض في «ينتظرك» عند الخبير، وتنقله المهلة إلى التالي كما كانت
  await sendMail(e.email, `طلب خدمة: ${roleAr(req.role)}`, shell(`أهلًا ${firstName(e.full_name)}`,
    mailText(`رشّحك النظام لخدمة مشارك في برنامج القادة: <b>${bdi(what)}</b>.`)
    + (req.note ? mailNote(`<b>ما يحتاجه:</b> ${bdi(req.note)}`) : '')
    + mailText(`لديك ${hoursGenAr(hours)} لتقبل أو تعتذر، وبعدها يُعرض الطلب على الخبير التالي.`)
    + mailButton(`${SITES.leaders}/offer?t=${token}`, 'راجع الطلب')), [], { category: 'expert_work', noteRef: `offer:${req.id}`, actionUntil: expires.toISOString(), recipient: { kind: 'expert', id: e.id }, expiresAt: expires.toISOString() })
    .catch((err) => console.error('expert offer mail', req.id, (err as Error)?.message || err));
  return { status: 'offered', expert_id: e.id, expert_name: e.full_name, expires_at: expires.toISOString() };
}

// ── العرض المنقطع (المرحلة ج1): طلب حُفظ «مفتوحًا» ثم تعذّر عرضه، فلا يبقى بلا عرض ──
// من قُصد به قبل الانقطاع يُقرأ من سجل الطلب (intendedExpert)، فلا عمود جديد. المختار من الترشيح يُعرض عليه إن بقي فيه،
// ومن اختارته الإدارة بتغيير الخبير يُحترم ولو خارج الترشيح ما دام نشطًا معتمدًا للرحلة (شرط reassignBy نفسه)، وإلا فالترتيب العام
async function intendedPick(r: any) {
  const { data } = await db.from('audit_log').select('action, after, created_at').eq('entity', 'expert_requests').eq('entity_id', r.id)
    .in('action', OFFER_TRAIL_ACTIONS).order('created_at', { ascending: true }).limit(500);
  const want = intendedExpert(data || [], r.tried || []);
  if (!want) return undefined;
  const { need } = await needFor(r.participant_id, r.role, r.dimension);
  const hit = (await candidates(need, r.participant_id, r.tried || [], String(r.manual_reason || '').startsWith(CHOSEN))).find((e: any) => e.id === want.id);
  if (hit || !want.manual) return hit;
  // journey-guard: خارج الترشيح بقرار الإدارة، بشرط reassignBy نفسه
  const e = must(await db.from('experts').select('*').eq('id', want.id).maybeSingle()) as any;
  return e && e.status === 'active' && journeyApproved(e) ? { ...e, match: null } : undefined;
}
// يكمل عرض طلب مفتوح: بمساره المعتاد نفسه (offerNext)، فمن لا خبير له يُحال إلى المشرف العام أو يصير «لا خبير مطابق»
// ويراه الصندوق وتنبيه المالك كما كان. pick: اختيار حاضر (طلب المشارك من جديد)، وإلا ما قُصد قبل الانقطاع
async function resumeOffer(r: any, pick?: any) {
  return offerNext(r, pick || await intendedPick(r));
}
// تعذّر العرض لا يُسقط ما بعده: الطلب يبقى مفتوحًا فيعيده المرور الدوري التالي، والأثر في السجل للتشخيص (بلا نص الخطأ إلا رمزه)
async function offerFailed(r: any, e: any, via: 'sweep' | 'participant' | 'decline') {
  console.error('leaders-api: expert offer failed', r?.id, via, e?.message || e);
  await audit('system', null, 'expert-request.offer-failed', 'expert_requests', r.id, null, { via, code: e?.code || null }).catch(() => {});
  return null;
}

// إسناد من الإدارة: تلقائي للأنسب، أو لخبير بعينه بسبب مسجّل إن لم يكن الأول في الترتيب
export async function adminAssign(a: Admin, b: Body) {
  requireWrite(a);
  const participantId = String(b.participant_id || '');
  const role = String(b.role || '');
  const { need } = await needFor(participantId, role, b.dimension || null);
  const { data: live } = await db.from('expert_requests').select('id, status').eq('participant_id', participantId).eq('role', role).in('status', LIVE).maybeSingle();
  if (live) throw new Fail(`للمشارك طلب ${roleAr(role)} قائم (${(EXPERT_STATUS as any)[live.status] || live.status}). ألغِه أولًا`, 409);
  let pick = null;
  if (b.expert_id) {
    const list = await candidates(need, participantId);
    pick = list.find((e: any) => e.id === b.expert_id);
    if (!pick) throw new Fail('الخبير المختار غير متاح لهذا الدور (غير نشط، أو بلا هذا الدور، أو اكتملت طاقته)');
    if (list[0]?.id !== pick.id && !String(b.reason || '').trim()) throw new Fail('اكتب سبب اختيار غير الأول في الترشيح');
  }
  const req = must(await db.from('expert_requests').insert({
    participant_id: participantId, role, dimension: need.dimension, status: 'open', created_by: a.email,
    manual_reason: pick ? String(b.reason || '').trim().slice(0, 500) || null : null, note: b.note ? String(b.note).slice(0, 1000) : null,
  }).select('*').single()) as any;
  await audit('admin', a.email, 'expert-request.create', 'expert_requests', req.id, null, { participant_id: participantId, role, expert_id: pick?.id || null });
  const r = await offerNext(req, pick);
  return { success: true, request_id: req.id, ...r };
}

// b.participant_id (اختياري): طلبات مشارك واحد لملفه، لا طلبات الجميع تُصفّى في المتصفح
// (وكانت آخر 300 طلب وحدها، فقد يغيب منها طلب قديم له)
export async function adminRequests(b: Body = {}) {
  let q = db.from('expert_requests').select('*, participants(full_name, email), experts(full_name)');
  if (b.participant_id) q = q.eq('participant_id', String(b.participant_id));
  const { data } = await q.order('created_at', { ascending: false }).limit(300);
  return { success: true, requests: data || [], ...((data || []).length >= 300 ? { capped: true, limit: 300 } : {}) };
}

export async function adminCancelRequest(a: Admin, b: Body) {
  requireWrite(a);
  const r = must(await db.from('expert_requests').select('id, status').eq('id', String(b.id || '')).maybeSingle()) as any;
  if (!r) throw new Fail('الطلب غير موجود', 404);
  if (!LIVE.includes(r.status)) throw new Fail('الطلب مغلق أصلًا');
  await moveRequest(r.id, r.status, { status: 'cancelled', offer_token_hash: null, updated_at: new Date().toISOString() });
  await audit('admin', a.email, 'expert-request.cancel', 'expert_requests', r.id, { status: r.status }, { reason: b.reason || null });
  await resolveNotes(`offer:${r.id}`);
  return { success: true };
}

// إغلاق طلب مقبول بعد أداء الخدمة: يحرر سعة الخبير، ويفتح تقييمه (المرحلة 5)
export async function adminCompleteRequest(a: Admin, b: Body) {
  requireWrite(a);
  const r = must(await db.from('expert_requests').select('id, status').eq('id', String(b.id || '')).maybeSingle()) as any;
  if (!r || r.status !== 'accepted') throw new Fail('يُغلق الطلب المقبول فقط');
  await db.from('expert_requests').update({ status: 'completed', updated_at: new Date().toISOString() }).eq('id', r.id);
  await audit('admin', a.email, 'expert-request.complete', 'expert_requests', r.id);
  return { success: true };
}

// من اعتذر صراحة عن هذا الطلب (لا من انتهت مهلته): لا يُعاد العرض عليه في دورة جديدة
async function declinedOf(requestId: string): Promise<string[]> {
  const { data } = await db.from('audit_log').select('after').eq('entity', 'expert_requests').eq('entity_id', requestId).eq('action', 'expert-request.declined');
  return [...new Set((data || []).map((x: any) => x.after?.expert_id).filter(Boolean))] as string[];
}

// إعادة المحاولة لطلب «لا خبير مطابق»: دورة جديدة على الجميع بالترتيب، إلا من اعتذر صراحة.
// كانت تستثني كل من عُرض عليه إلى الأبد، فإن لم يرد الخبراء في مهلتهم لا تجد أحدًا وتعود فورًا (2026-11-22)
export async function adminRetryRequest(a: Admin, b: Body) {
  requireWrite(a);
  const r = must(await db.from('expert_requests').select('*').eq('id', String(b.id || '')).maybeSingle()) as any;
  if (!r || r.status !== 'unmatched') throw new Fail('إعادة المحاولة لطلب بلا خبير مطابق فقط');
  const tried = await declinedOf(r.id);
  must(await db.from('expert_requests').update({ status: 'open', tried, updated_at: new Date().toISOString() }).eq('id', r.id).eq('status', 'unmatched'));
  await audit('admin', a.email, 'expert-request.retry', 'expert_requests', r.id, { tried: r.tried || [] }, { tried });
  return { success: true, ...(await offerNext({ ...r, tried })) };
}

// خبراء الإسناد اليدوي لطلب: كل الخبراء المعتمدين للرحلة، المطابقون أولًا بنسبتهم، ثم من خارج الترشيح بسببه
export async function adminReassignOptions(_a: Admin, b: Body) {
  const r = must(await db.from('expert_requests').select('*').eq('id', String(b.id || '')).maybeSingle()) as any;
  if (!r) throw new Fail('الطلب غير موجود', 404);
  const { need } = await needFor(r.participant_id, r.role, r.dimension);
  const ranked = await candidates(need, r.participant_id);
  const ok = new Set(ranked.map((e: any) => e.id));
  const declined = new Set(await declinedOf(r.id));
  const { data: all } = await db.from('experts').select('id, full_name, title, roles, status, weekly_hours').in('status', ['active']);
  const outside = (all || []).filter((e: any) => !ok.has(e.id) && journeyApproved(e)).map((e: any) => ({
    id: e.id, full_name: e.full_name, title: e.title, match: null, outside: true,
    why: !(e.roles || []).includes(r.role) ? `لا يحمل دور ${roleAr(r.role)}` : 'اكتملت طاقته الأسبوعية',
    declined: declined.has(e.id), current: e.id === r.expert_id,
  }));
  return {
    success: true, role: r.role, status: r.status,
    options: [
      ...ranked.map((e: any) => ({ id: e.id, full_name: e.full_name, title: e.title, match: e.match?.total ?? null, outside: false, why: null, declined: declined.has(e.id), current: e.id === r.expert_id })),
      ...outside,
    ],
  };
}

// تغيير الخبير لطلب قائم أو بلا خبير: يُلغى العرض الحالي ويُعرض على المختار فورًا بمهلته، بسبب مكتوب ومسجّل.
// خارج الترشيح (دور آخر أو طاقة مكتملة) مسموح بقرار المالك 2026-11-22، وغير النشط لا يُختار أبدًا
export async function adminReassign(a: Admin, b: Body) {
  requireWrite(a);
  return reassignBy('admin', a.email, b);
}

// قلب إعادة الإسناد: الإدارة (adminReassign) والمشرف العام من «نظرة المشرف» (supervisor.ts)، والأثر باسم من فعل
export async function reassignBy(actorType: 'admin' | 'system', actor: string, b: Body) {
  const reason = String(b.reason || '').trim();
  if (reason.length < 3) throw new Fail('اكتب سبب تغيير الخبير');
  const r = must(await db.from('expert_requests').select('*').eq('id', String(b.id || '')).maybeSingle()) as any;
  if (!r) throw new Fail('الطلب غير موجود', 404);
  if (!['open', 'offered', 'unmatched'].includes(r.status)) throw new Fail('يتغير الخبير لطلب معروض أو مفتوح أو بلا خبير. المقبول يُلغى أولًا');
  const e = must(await db.from('experts').select('*').eq('id', String(b.expert_id || '')).maybeSingle()) as any;
  if (!e || e.status !== 'active' || !journeyApproved(e)) throw new Fail('الخبير غير نشط أو غير معتمد للرحلة');
  if (e.id === r.expert_id && r.status === 'offered') throw new Fail('الطلب معروض على هذا الخبير الآن');
  await refuseOwn(e.email, r.participant_id);
  const { need } = await needFor(r.participant_id, r.role, r.dimension);
  const ranked = await candidates(need, r.participant_id);
  const pick = ranked.find((x: any) => x.id === e.id) || { ...e, match: null };
  const tried = [...new Set([...(r.tried || []), r.expert_id].filter((x: any) => x && x !== e.id))];
  must(await db.from('expert_requests').update({ status: 'open', expert_id: null, offer_token_hash: null, expires_at: null, tried, manual_reason: keepScope(r.manual_reason, reason), updated_at: new Date().toISOString() }).eq('id', r.id).eq('status', r.status));
  await audit(actorType, actor, 'expert-request.reassign', 'expert_requests', r.id,
    { status: r.status, expert_id: r.expert_id || null }, { expert_id: e.id, reason: reason.slice(0, 300), outside: !ranked.some((x: any) => x.id === e.id) });
  return { success: true, ...(await offerNext({ ...r, tried }, pick)) };
}

// ── رد الخبير برابط العرض (مفتوح، الرمز وحده هو الإذن) ──
async function offerByToken(t: unknown) {
  if (typeof t !== 'string' || t.length < 20) throw new Fail('الرابط غير صحيح', 404);
  const r = must(await db.from('expert_requests').select('*, experts(full_name), participants(full_name, placements(' + PLACEMENT_COLS + '))').eq('offer_token_hash', await hash(t)).maybeSingle()) as any;
  if (!r) throw new Fail('انتهى هذا العرض أو لم يعد لك', 404, 'gone');
  // العرض المقبول يعرض اسم المشارك كاملًا: يُطّلع عليه 30 يومًا بعد القرار ثم يُغلق (4.5). المنتظر تحكمه مهلته
  if (r.status !== 'offered' && !linkAfterDecisionOk(r.accepted_at || r.updated_at)) throw new Fail(LINK_CLOSED_AR, 410, 'gone');
  return r;
}
export async function offerGet(b: Body) {
  const r = await offerByToken(b.t);
  const lvl = r.dimension ? (r.participants?.placements || []).find((x: any) => x.dimension === r.dimension) : null;
  const unread = !!lvl && await isLevelHidden(r.participant_id);
  return {
    success: true,
    offer: {
      status: r.status, expert: r.experts?.full_name, role: r.role, role_ar: roleAr(r.role),
      dimension_ar: r.dimension ? (DIM_AR as Record<string, string>)[r.dimension] : null, level_ar: unread ? null : levelWord(lvl), ...(unread ? { level_hidden: true } : {}),
      // قبل القبول: الاسم الأول وحده
      participant: r.status === 'accepted' ? r.participants?.full_name : firstName(r.participants?.full_name), expires_at: r.expires_at,
      note: r.note || null, context: r.manual_reason?.startsWith('اختيار المشارك') ? r.manual_reason.split(' · ')[1] || null : null,
    },
  };
}
export async function offerRespond(b: Body) {
  return respondToOffer(await offerByToken(b.t), b);
}
// الرد نفسه من الرابط أو من لوحة الخبير، على الصف كما هو: لا يُستبدل رمز الرابط، فيبقى رابط البريد يعرض ما حدث (links-expert-6)
const GONE_AR = 'لم يعد هذا العرض قائمًا';
async function respondToOffer(r: any, b: Body) {
  if (r.status !== 'offered') throw new Fail(GONE_AR, 409, 'gone');
  const now = new Date().toISOString();
  if (b.accept === true) {
    if (Date.parse(r.expires_at) < Date.now()) throw new Fail('انتهت مهلة هذا العرض', 409, 'gone');
    // عرض أُرسل قبل أن تُرفع عنه خدمة الرحلة (عضو لجنة بلا دور، أو موقوف): لا يُقبل، وتنقله المهلة إلى التالي
    const { data: ex } = await db.from('experts').select('id, status, roles').eq('id', r.expert_id).maybeSingle();
    if (!journeyApproved(ex)) throw new Fail('لم يعد هذا العرض قائمًا لك: خدمتك في الرحلة غير فعّالة الآن', 409, 'gone');
    await moveRequest(r.id, 'offered', { status: 'accepted', accepted_at: now, updated_at: now }, GONE_AR, { expert_id: r.expert_id });
    await audit('system', null, 'expert-request.accepted', 'expert_requests', r.id, null, { expert_id: r.expert_id });
    await resolveNotes(`offer:${r.id}`);
    const { data: p } = await db.from('participants').select('full_name, email').eq('id', r.participant_id).maybeSingle();
    if (p?.email) {
      mailLater(sendMail(p.email, `خبيرك في برنامج القادة: ${r.experts?.full_name}`, shell(`أهلًا ${firstName(p.full_name)}`,
        mailText(`أُسند إليك <b>${bdi(r.experts?.full_name)}</b> ${roleAr(r.role)} في رحلتك. ستجده في رحلتك، وتصلك منه مواعيد الجلسات.`)
        + mailButton(SITES.leaders, 'افتح رحلتك')), [], { category: 'experts' }), 'experts mail');
    }
    // القبول لا ينتهي عند الحالة (H11): يعيد المشارك والطلب لتفتح اللوحة خطوة «اقترح جلسة» مباشرة
    return { success: true, accepted: true, next: 'session', participant_id: r.participant_id, request_id: r.id, participant_name: p?.full_name || null };
  }
  // اعتذار: يُسجّل ويُعرض الطلب على التالي
  const tried = [...new Set([...(r.tried || []), r.expert_id].filter(Boolean))];
  await moveRequest(r.id, 'offered', { status: 'open', expert_id: null, offer_token_hash: null, tried, updated_at: now }, GONE_AR, { expert_id: r.expert_id });
  await audit('system', null, 'expert-request.declined', 'expert_requests', r.id, null, { expert_id: r.expert_id, reason: b.reason ? String(b.reason).slice(0, 300) : null });
  // اعتذاره سُجّل: تعذّر العرض على التالي لا يعود إليه خطأً، والطلب المفتوح يكمله المرور الدوري (المرحلة ج1)
  await offerNext({ ...r, tried }, undefined, 'declined').catch((e) => offerFailed(r, e, 'decline'));
  return { success: true, accepted: false };
}

// تذكير الخبير مرة في منتصف مهلته إن لم يرد. السجل (expert-request.reminded) يمنع التكرار بلا عمود جديد.
// لا رابط جديد في التذكير: رابط العرض في البريد الأول وحده، فلا يُعاد توليد رمز ولا يبطل الأول.
// وبلا مهلة (actionUntil): عنصر «ينتظرك» للعرض نفسه قائم من بريده الأول، والتذكير رسالة في السجل يغلقها مرجعه معه
async function remindHalfway() {
  const hours = await offerHours();
  const now = Date.now();
  const { data: live } = await db.from('expert_requests').select('id, role, expert_id, expires_at, experts(full_name, email)').eq('status', 'offered').limit(200);
  let n = 0;
  for (const r of live || []) {
    const left = new Date(r.expires_at).getTime() - now;
    if (!(left > 0 && left <= (hours / 2) * 36e5) || !(r as any).experts?.email) continue;
    const { count } = await db.from('audit_log').select('id', { count: 'exact', head: true }).eq('entity', 'expert_requests').eq('entity_id', r.id).eq('action', 'expert-request.reminded').contains('after', { expert_id: r.expert_id });
    if (count) continue;
    const leftH = Math.max(1, Math.round(left / 36e5));
    // العلامة (سطر التدقيق) بعد أن يُرسل التذكير أو يدخل الطابور وحده، فتعذّره تعيده الساعة التالية
    try {
      await sendMail((r as any).experts.email, `تذكير: طلب ${roleAr(r.role)} ينتظر ردك`, shell(`أهلًا ${firstName((r as any).experts.full_name)}`,
      mailText(`ما زال طلب ${roleAr(r.role)} ينتظر ردك، وبقي نحو ${hoursGenAr(leftH)} قبل أن يُعرض على خبير آخر. افتح رابط الطلب في رسالتنا السابقة لتقبل أو تعتذر.`)),
      [], { category: 'expert_work', noteRef: `offer:${r.id}`, recipient: { kind: 'expert', id: r.expert_id }, expiresAt: r.expires_at });
    } catch (e) { console.error('expert reminder', r.id, (e as Error)?.message || e); continue; }
    await audit('system', null, 'expert-request.reminded', 'expert_requests', r.id, null, { expert_id: r.expert_id });
    n += 1;
  }
  return n;
}

// ── كل ساعة: العروض المنتهية تنتقل للتالي ──
export async function sweepOffers(b: Body) {
  if (!secretEquals(b.secret, CONFIG.cronSecret)) throw new Fail('غير مصرّح', 403, 'forbidden');
  const { data: due } = await db.from('expert_requests').select('*').eq('status', 'offered').lt('expires_at', new Date().toISOString()).limit(100);
  let moved = 0;
  const fb = await fallbackExpert().catch(() => null);
  const hours = await offerHours();
  for (const r of due || []) {
    // عرض المشرف العام لا ينتهي بـ«لا خبير مطابق»: يبقى عنده بمهلة جديدة، ويُبلَّغ فريق البرنامج
    if (fb && r.expert_id === fb.id) {
      await db.from('expert_requests').update({ expires_at: new Date(Date.now() + hours * 3600_000).toISOString(), updated_at: new Date().toISOString() }).eq('id', r.id).eq('status', 'offered');
      await audit('system', null, 'expert-request.expired', 'expert_requests', r.id, null, { expert_id: r.expert_id, kept: true });
      ownerNoticeLater('expert_offer_expired', { line: `⏳ المشرف العام لم يرد على طلب ${roleAr(r.role)} في مهلته، فبقي عنده بمهلة جديدة`, ref: `expert_request_expired:${r.id}:${r.expert_id}:${r.expires_at}` });
      moved += 1;
      continue;
    }
    const tried = [...new Set([...(r.tried || []), r.expert_id].filter(Boolean))];
    await db.from('expert_requests').update({ status: 'open', expert_id: null, offer_token_hash: null, tried, updated_at: new Date().toISOString() }).eq('id', r.id).eq('status', 'offered');
    await audit('system', null, 'expert-request.expired', 'expert_requests', r.id, null, { expert_id: r.expert_id });
    // تنبيه عند أول انقضاء بلا رد، لا بعد أن تنفد القائمة كلها (قرار المالك 2026-11-22). بلا اسم المشارك في Slack
    ownerNoticeLater('expert_offer_expired', { line: `⏳ خبير لم يرد على طلب ${roleAr(r.role)} في مهلته، فانتقل للتالي`, ref: `expert_request_expired:${r.id}:${r.expert_id}` });
    // تعذّر عرضه على التالي لا يوقف بقية المنتهية: يبقى مفتوحًا ويلتقطه المرور التالي أدناه
    if (await offerNext({ ...r, tried }, undefined, 'offer_expired').catch((e) => offerFailed(r, e, 'sweep'))) moved += 1;
  }
  // المفتوح بلا عرض (المرحلة ج1): انقطع عرضه بعد حفظه أو بعد اعتذار أو انقضاء مهلة، فيُكمَل هنا بالمسار نفسه. الأقدم أولًا.
  // لا يُمس updated_at قبل المحاولة: عمره هو ما يُظهره للإدارة في «ينتظرني» إن بقي يتعذر (OPEN_UNOFFERED_HOURS)
  const { data: stuck } = await db.from('expert_requests').select('*').eq('status', 'open')
    .lt('updated_at', new Date(Date.now() - OPEN_REOFFER_MINUTES * 6e4).toISOString()).order('updated_at', { ascending: true }).limit(100);
  let resumed = 0;
  for (const r of stuck || []) if (await resumeOffer(r).catch((e) => offerFailed(r, e, 'sweep'))) resumed += 1;
  return { success: true, moved, resumed, reminded: await remindHalfway() };
}

// ════════════════════════════════════════════════════════════════
// التقييم في الاتجاهين
// ════════════════════════════════════════════════════════════════
// مصدر التقييم expert_ratings وحده: تقييم واحد لكل اتجاه لكل جلسة أو طلب (فهرس فريد).
// المجمّع يدخل الترشيح (MATCH_WEIGHTS.quality) ولا يراه المشارك، ويراه الخبير بنافذة دورية بعد MIN_RATINGS.
async function ratingsBy(ids: string[]) {
  if (!ids.length) return {};
  const { data } = await db.from('expert_ratings').select('expert_id, overall').eq('direction', 'to_expert').in('expert_id', ids);
  const by: Record<string, any[]> = {};
  for (const x of data || []) (by[x.expert_id] ||= []).push(x);
  return Object.fromEntries(Object.entries(by).map(([k, v]) => [k, ratingSummary(v)]));
}
async function expertRatings(expertId: string) {
  const { data } = await db.from('expert_ratings').select('direction, scores, overall, comment, created_at, participants(full_name)')
    .eq('expert_id', expertId).order('created_at', { ascending: false }).limit(2000);
  const to = (data || []).filter((x: any) => x.direction === 'to_expert');
  // ما يراه الخبير من ملخصه: نافذة دورية (expertOwnRating)، والإدارة ترى الحي كاملًا ومعه تنبيه الهبوط
  const avgOf = (k: string) => (to.length ? Math.round((to.reduce((a: number, x: any) => a + Number(x.scores?.[k] || 0), 0) / to.length) * 10) / 10 : null);
  return {
    summary: ratingSummary(to),
    criteria: Object.fromEntries(Object.keys(RATE_TO_EXPERT).map((k) => [k, avgOf(k)])),
    comments: to.filter((x: any) => x.comment).slice(0, 20).map((x: any) => ({ comment: x.comment, overall: x.overall, created_at: x.created_at })),
    given: (data || []).filter((x: any) => x.direction === 'to_participant').length,
    own: expertOwnRating(to, Object.keys(RATE_TO_EXPERT)),
    drop: ratingDrop(to),
  };
}

// ما ينتظر تقييم المشارك: جلساته المنعقدة مع خبير، وطلباته المكتملة، مما لم يقيّمه بعد (آخر 60 يومًا)
export async function pendingRatings(p: any) {
  const since = new Date(Date.now() - 60 * 864e5).toISOString();
  const [{ data: sessions }, { data: reqs }, { data: done }] = await Promise.all([
    db.from('coaching_sessions').select('id, starts_at, expert_id, experts(full_name, title)').eq('participant_id', p.id).eq('status', 'attended')
      .not('expert_id', 'is', null).gte('starts_at', since).order('starts_at', { ascending: false }),
    db.from('expert_requests').select('id, role, updated_at, expert_id, experts(full_name, title)').eq('participant_id', p.id).eq('status', 'completed').gte('updated_at', since),
    db.from('expert_ratings').select('session_id, request_id').eq('participant_id', p.id).eq('direction', 'to_expert'),
  ]);
  const rated = new Set((done || []).flatMap((x: any) => [x.session_id, x.request_id]).filter(Boolean));
  const items = [
    ...(sessions || []).filter((x: any) => !rated.has(x.id)).map((x: any) => ({ kind: 'session', id: x.id, when: x.starts_at, expert: x.experts?.full_name, title: x.experts?.title || null, what: 'جلسة توجيه' })),
    // «كيف كانت خدمة «موجّه» مع…» لا «كيف كانت موجّه مع…»: الدور اسم شخص لا يستقيم بعد «كانت» (p-capstone-8)
    ...(reqs || []).filter((x: any) => !rated.has(x.id)).map((x: any) => ({ kind: 'request', id: x.id, when: x.updated_at, expert: x.experts?.full_name, title: x.experts?.title || null, what: `خدمة «${roleAr(x.role)}»` })),
  ];
  return { success: true, items, criteria: RATE_TO_EXPERT };
}

export async function rateExpert(p: any, b: Body) {
  const r = cleanRating(b.scores, Object.keys(RATE_TO_EXPERT));
  if (!r) throw new Fail('قيّم كل معيار من 1 إلى 5');
  let expertId: string | null = null, session_id = null, request_id = null;
  if (b.kind === 'session') {
    const s = must(await db.from('coaching_sessions').select('id, participant_id, status, expert_id').eq('id', String(b.id || '')).maybeSingle()) as any;
    if (!s || s.participant_id !== p.id || s.status !== 'attended' || !s.expert_id) throw new Fail('لا تُقيَّم إلا جلستك المنعقدة', 403);
    expertId = s.expert_id; session_id = s.id;
  } else {
    const q = must(await db.from('expert_requests').select('id, participant_id, status, expert_id').eq('id', String(b.id || '')).maybeSingle()) as any;
    if (!q || q.participant_id !== p.id || q.status !== 'completed' || !q.expert_id) throw new Fail('لا تُقيَّم إلا خدمتك المكتملة', 403);
    expertId = q.expert_id; request_id = q.id;
  }
  const { error } = await db.from('expert_ratings').insert({
    direction: 'to_expert', expert_id: expertId, participant_id: p.id, session_id, request_id,
    scores: r.scores, overall: r.overall, comment: b.comment ? String(b.comment).trim().slice(0, 1000) || null : null,
  });
  if (error) throw new Fail(error.code === '23505' ? 'قيّمت هذه الخدمة من قبل' : 'تعذّر حفظ التقييم', error.code === '23505' ? 409 : 500);
  await audit('participant', p.email, 'expert.rated', 'experts', expertId);
  return { success: true };
}

// ════════════════════════════════════════════════════════════════
// لوحة الخبير: leaders.sunkvalue.com/x
// ════════════════════════════════════════════════════════════════
// يدخل الخبير النشط برمز البريد. يرى نفسه وطلباته وجلساته ومشاركيه المقبولين فقط،
// ولا يرى سعر ساعته ولا تكلفته ولا ملاحظة الإدارة (expertPublic)، ولا متوسط تقييمه قبل MIN_RATINGS،
// وبعده يراه بنافذة دورية (expertOwnRating) لا مع كل تقييم.
const SESSION_DAYS = 14;
// الدخول للمعتمد وللمدعو ومن قدّم طلبه؛ العمل (الطلبات والجلسات والتقييم) للمعتمد وحده
export const portalOk = (e: any) => e && ['active', 'paused', 'invited', 'applied'].includes(e.status);
// journey-guard: باب البوابة للخدمتين، وأفعال الرحلة يحرسها journeyApproved في index.ts
export const portalWorking = (e: any) => ['active', 'paused'].includes(e?.status);
const SENT = { success: true, sent: true };

// journey-guard: الدخول إلى البوابة للخدمتين
export async function portalStart(b: Body, ctx: Ctx) {
  const email = normalizeEmail(b.email);
  if (!isEmail(email)) throw new Fail('البريد الإلكتروني غير صحيح');
  await mailGuard(b, ctx);
  const { data: e } = await db.from('experts').select('id, full_name, status').eq('email', email).maybeSingle();
  if (!portalOk(e)) { await wrongDoor(email, 'expert'); return SENT; }   // الرد واحد مسجلًا كان البريد أو لا، والدلالة في بريده
  const { count } = await db.from('expert_challenges').select('id', { count: 'exact', head: true }).eq('email', email).gte('created_at', new Date(Date.now() - 36e5).toISOString());
  if ((count ?? 0) >= 5) throw new Fail('طلبات كثيرة لهذا البريد، حاول بعد ساعة', 429, 'rate');
  const code = randomCode();
  const row = must(await db.from('expert_challenges').insert({ expert_id: e!.id, email, code_hash: await hash(code), ip: ctx.ip, expires_at: new Date(Date.now() + CONFIG.codeMinutes * 6e4).toISOString() })
    .select('id').single()) as { id: string };
  await sendOrDiscard('expert_challenges', row.id, email, 'رمز الدخول إلى لوحة الخبير', shell('رمز الدخول إلى لوحة الخبير',
    mailText(`أهلًا ${bdi(firstName(e!.full_name))}، أدخل الرمز في صفحة الدخول.`) + mailCode(code, `صالح ${CONFIG.codeMinutes} دقيقة ولمرة واحدة.`)));
  return SENT;
}

// journey-guard: الدخول إلى البوابة للخدمتين
export async function portalVerify(b: Body, ctx: Ctx & { ua?: string | null }) {
  const email = normalizeEmail(b.email);
  const { data: ch } = await db.from('expert_challenges').select('*').eq('email', email).is('consumed_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (!ch || new Date(ch.expires_at) < new Date()) throw new Fail('الرمز منتهي، اطلب رمزًا جديدًا', 400, 'expired');
  // المحاولة تُحجز ذريًا قبل المقارنة (الملحق 1، M2)
  await reserveCodeAttempt('expert_challenges', ch);
  if (ch.code_hash !== await hash(latinDigits(b.code || '').trim())) throw new Fail('الرمز غير صحيح', 400, 'code');
  const { data: used } = await db.from('expert_challenges').update({ consumed_at: new Date().toISOString() }).eq('id', ch.id).is('consumed_at', null).select('id');
  if (!used?.length) throw new Fail('الرمز مستخدم من قبل', 400, 'used');
  const { data: e } = await db.from('experts').select('*').eq('id', ch.expert_id).maybeSingle();
  if (!portalOk(e) || e.email !== email) throw new Fail('لا يوجد ملف خبير لهذا البريد', 403, 'denied');
  return { success: true, token: await openSession(e, ctx, 'code'), expert: { full_name: e.full_name } };
}

// الدخول بحساب جوجل: البريد الموثّق من جوجل يجب أن يطابق بريد ملف خبير معتمد. لا إنشاء حساب من هنا
// journey-guard: الدخول إلى البوابة للخدمتين
export async function portalGoogle(b: Body, ctx: Ctx & { ua?: string | null }) {
  const credential = String(b.credential || '');
  if (credential.length < 100) throw new Fail('لم يكتمل الدخول بحساب Google، حاول مرة أخرى');
  const id: any = googleIdentity(await verifyGoogleToken(credential), GOOGLE_CLIENT_ID);
  if (id.error) throw new Fail(id.error, 401, 'google');
  const { data: e } = await db.from('experts').select('*').eq('email', id.email).maybeSingle();
  if (!portalOk(e)) {
    // الهوية موثقة من Google: يصح أن نعرض لصاحبها بوابته الصحيحة
    const doors = (await rolesOf(id.email)).filter((d) => d !== 'expert');
    throw new Fail(doors.length ? `هذا الحساب غير مسجل في شبكة الخبراء، وهو مسجل في ${doors.map((d) => DOOR[d].title).join(' و')}.` : 'لا يوجد ملف خبير لهذا الحساب. ادخل بالبريد المسجل في شبكة الخبراء', 403, doors.length ? `door:${doors.join(',')}` : 'denied');
  }
  return { success: true, token: await openSession(e, ctx, 'google'), expert: { full_name: e.full_name } };
}

// journey-guard: تسجيل الدخول
export async function openSession(e: any, ctx: Ctx & { ua?: string | null; keep?: boolean }, method: string) {
  const token = randomToken();
  const fresh = await newDeviceAt('expert', e.id, ctx.ua);
  must(await db.from('expert_sessions').insert({ expert_id: e.id, token_hash: await hash(token), ip: ctx.ip, user_agent: ctx.ua || null, ...lifeOf(SESSION_DAYS, ctx.keep) }));
  if (fresh) tellNewDevice('expert', e, ctx.ua);
  await db.from('experts').update({ last_login_at: new Date().toISOString() }).eq('id', e.id);
  await audit('system', e.email, `expert.login.${method}`, 'experts', e.id);
  return token;
}

export const SEEN_EVERY_MS = 5 * 60_000;
const seenAt = new Map<string, number>();
// journey-guard: جلسة البوابة للخدمتين
export async function expertFromToken(token: unknown) {
  if (typeof token !== 'string' || token.length < 20) throw new Fail('الجلسة منتهية، سجّل الدخول من جديد', 401, 'session');
  const { data: s } = await db.from('expert_sessions').select('id, expert_id, expires_at, revoked_at').eq('token_hash', await hash(token)).maybeSingle();
  if (!s || s.revoked_at || new Date(s.expires_at) < new Date()) throw new Fail('الجلسة منتهية، سجّل الدخول من جديد', 401, 'session');
  const { data: e } = await db.from('experts').select('*').eq('id', s.expert_id).maybeSingle();
  if (!portalOk(e)) throw new Fail('ملفك غير فعّال، تواصل مع الإدارة', 403, 'suspended');
  // «آخر ظهور» مرة كل خمس دقائق للجلسة على الأكثر، لا كتابة مع كل طلب
  const t = Date.now();
  if ((seenAt.get(s.id) || 0) < t - SEEN_EVERY_MS) {
    if (seenAt.size > 5000) seenAt.clear();
    seenAt.set(s.id, t);
    db.from('expert_sessions').update({ last_seen_at: new Date(t).toISOString() }).eq('id', s.id).then(() => {});
  }
  return { expert: e, sessionId: s.id as string };
}
export async function portalLogout(sessionId: string) {
  await db.from('expert_sessions').update({ revoked_at: new Date().toISOString() }).eq('id', sessionId);
  return { success: true };
}

// كل ما يراه الخبير في لوحته، من مصادره نفسها (expert_requests وcoaching_sessions وexpert_ratings)
// سطر الموافقة للخبير (D18): يعالج بيانات مشاركيه بموجب السياسة النافذة
export async function portalConsent(e: any) {
  await logConsent('expert', e.id, 'accept');
  await audit('system', `expert:${e.email}`, 'expert.consent', 'experts', e.id);
  return portalDashboard(e);
}

// ── تعهد السرية لمراجعي الكتاب الأم (تصور فصل خدمة الرحلة عن لجان الكتاب، المرحلة 1، اعتمده المالك 2026-11-15) ──
// الكتاب يحوي بنك الأسئلة بإجاباته الصحيحة، فيتعهد كل عضو لجنة بسريته في أول دخول قبل أن يقرأه. مستقل عن D18 لأن عضو
// اللجنة وحدها لا يرى بيانات مشاركين. يُسجَّل في سجل التدقيق (لا يُعدَّل ولا يُحذف، audit_append_only) بنسخة نصه، لأن
// consent_events مقيد بأنواع D18 ولا ترحيل في هذه المرحلة. تعذّر القراءة يرمي، فلا يُعفى أحد من التعهد بعطل
export const BOOK_PLEDGE_VERSION = '2026-11-15';
export const BOOK_PLEDGE_AR = [
  'أطّلع على الكتاب الأم بصفتي عضوًا في لجنة مراجعته، وما فيه من متن ومسودات وأسئلة وإجابات سري لا أنقله ولا أنسخه ولا أشاركه خارج اللجنة.',
  'أستعمل ما أطّلع عليه للمراجعة والتعليق وحدهما.',
  'تنتهي صلاحيتي بانتهاء عضويتي، ويبقى التزامي بالسرية بعدها.',
];
const PLEDGE_ACTION = `expert.book-pledge.${BOOK_PLEDGE_VERSION}`;
export async function pledgeNeeded(e: any) {
  if (!bookAccess(e)) return false;
  // بفهرس الفاعل (audit_log_actor_idx) لا بمسح السجل: كل فعل xp.book* يقرأ هذا السطر
  const { data, error } = await db.from('audit_log').select('id').eq('actor', `expert:${e.email}`).eq('entity', 'experts').eq('entity_id', e.id).eq('action', PLEDGE_ACTION).limit(1);
  if (error) throw new Fail('تعذّر التحقق من تعهد السرية الآن، حاول بعد قليل', 503, 'pledge_unavailable');
  return !data?.length;
}
export async function requirePledge(e: any) {
  if (await pledgeNeeded(e)) throw new Fail('أكّد تعهد السرية أولًا ثم افتح الكتاب', 403, 'pledge');
}
export async function portalPledge(e: any) {
  if (!bookAccess(e)) throw new Fail('الكتاب الأم متاح لأعضاء لجنتي المحتوى والقياس', 403, 'book_access');
  if (await pledgeNeeded(e)) await audit('system', `expert:${e.email}`, PLEDGE_ACTION, 'experts', e.id, null, { version: BOOK_PLEDGE_VERSION, text_digest: await hash(BOOK_PLEDGE_AR.join('\n')) });
  return portalDashboard(e);
}

export async function portalDashboard(e: any) {
  // قبل الاعتماد: الملف وحده (يستكمله المدعو، ويراجعه من قدّم طلبه)
  const switch_to = (await rolesOf(e.email)).filter((d) => d !== 'expert');
  const pub = expertPublic({ ...e, hourly_rate: undefined, admin_note: undefined });
  // عضو اللجنة بلا دور في الرحلة: لا يرى بيانات مشاركين فلا يُطلب منه D18، ولا تُجلب له أقسام الرحلة. بعد الاعتماد
  // تعهد السرية ثم القارئ مباشرة. ومن يُضاف له دور لاحقًا يُطلب منه D18 في دخوله التالي (consentNeeded لم يسجل له قبولًا)
  if (contentOnly(e)) {
    if (!portalWorking(e)) return { success: true, onboarding: true, content_only: true, switch_to, consent_needed: false, expert: pub };
    return { success: true, content_only: true, switch_to, consent_needed: false, book_access: bookAccess(e), pledge_needed: await pledgeNeeded(e), pledge: BOOK_PLEDGE_AR, expert: pub };
  }
  // معتمد بلا دور ولا لجنة (بيانات سابقة للقاعدة): لا شيء من الرحلة ولا الكتاب حتى تحدد الإدارة خدمته
  if (portalWorking(e) && !journeyApproved(e)) return { success: true, no_service: true, switch_to, consent_needed: false, book_access: false, expert: pub };
  // D18: سطر الموافقة عند أول دخول، قبل أي بيانات مشاركين: لا تُجلب حتى يوافق
  const consent_needed = await consentNeeded('expert', e.id);
  if (!portalWorking(e)) return { success: true, onboarding: true, switch_to, consent_needed, expert: pub };
  if (consent_needed) return { success: true, switch_to, consent_needed, expert: pub };
  const [{ data: reqs }, { data: sessions }, { data: rated }, ratings] = await Promise.all([
    db.from('expert_requests').select('id, participant_id, role, dimension, status, expires_at, accepted_at, updated_at, participants(id, organization_id, is_demo, full_name, email, phone, job_title, organization_name, placements(' + PLACEMENT_COLS + '))')
      .eq('expert_id', e.id).in('status', ['offered', 'accepted', 'completed']).order('updated_at', { ascending: false }).limit(200),
    // group-once: expertStats
    db.from('coaching_sessions').select(await groupCols('id, participant_id, status, starts_at, ends_at, join_url, commitment, confirmed_by, participants(full_name)')).eq('expert_id', e.id).order('starts_at', { ascending: false }).limit(500),
    db.from('expert_ratings').select('session_id, request_id').eq('expert_id', e.id).eq('direction', 'to_participant'),
    expertRatings(e.id),
  ]);
  const done = new Set((rated || []).flatMap((x: any) => [x.session_id, x.request_id]).filter(Boolean));
  const now = Date.now();
  // قبل القبول: الاسم الأول والبُعد والمستوى؛ بعده: التواصل لأداء الخدمة. المستوى ووسائل التواصل بمفتاحَي الرؤية
  // asg_levels وasg_contact (الإعداد العام ثم استثناء دفعة المشارك)، كما في ملف المشارك (N6)
  // لكل من في طلباته بلا سقف، ومن لم تُقرأ رؤيته (تعذّر القراءة أو صف غائب) يُعد محجوبًا لا مفتوحًا
  const people = [...new Map((reqs || []).map((x: any) => x.participants).filter((p: any) => p?.id).map((p: any) => [p.id, p])).values()];
  const visOf = await visibilityOfMany(people).catch((err) => { console.error('expert requests visibility', err); return new Map(); });
  const unread = await hiddenIds([...new Set((reqs || []).map((x: any) => x.participant_id).filter(Boolean))] as string[]);
  const req = (x: any) => {
    const vis = visOf.get(x.participant_id) || { asg_levels: false, asg_contact: false };
    const lvl = x.dimension && vis.asg_levels !== false ? (x.participants?.placements || []).find((y: any) => y.dimension === x.dimension) : null;
    const hidden = !!lvl && unread.has(x.participant_id);
    const open = x.status !== 'offered';
    return {
      id: x.id, status: x.status, role: x.role, role_ar: roleAr(x.role), dimension_ar: x.dimension ? (DIM_AR as Record<string, string>)[x.dimension] : null,
      level_ar: hidden ? null : levelWord(lvl), ...(hidden ? { level_hidden: true } : {}), expires_at: x.expires_at, accepted_at: x.accepted_at,
      participant: open ? { name: x.participants?.full_name, email: vis.asg_contact === false ? null : x.participants?.email, phone: vis.asg_contact === false ? null : x.participants?.phone, job_title: x.participants?.job_title, org: x.participants?.organization_name }
        : { name: firstName(x.participants?.full_name) },
      to_rate: x.status === 'completed' && !done.has(x.id),
      ...(open ? { participant_id: x.participant_id, ...(scopes.of.get(x.participant_id) || {}) } : { independent: true }),
    };
  };
  const stats = expertStats(sessions || [], null);
  // جهة المشارك ودفعته لما عليه عمل الآن وحده: جلسة قادمة، أو تنتظر تقديرًا، أو طلب مقبول. والعرض قبل قبوله بند مستقل لا يسمي جهة،
  // وما مضى من جلسات لا تُذكر جهة صاحبه
  const single = ((sessions || []) as any[]).filter((x) => !x.group_id);
  const liveSession = (x: any) => (x.status === 'attended' && !done.has(x.id)) || (x.status === 'booked' && Date.parse(x.ends_at) > now) || !!markState(x, e.email, now);
  const scopes = await personScopes([...single.filter(liveSession), ...(reqs || []).filter((x: any) => x.status !== 'offered')].map((x: any) => x.participant_id));
  const advisorCohorts = ((await db.from('cohorts').select('*').eq('advisor_expert_id', e.id).neq('status', 'closed')).data || []).map((c: any) => ({ id: c.id, name: c.name, supervision: c.supervision || 'peers_expert' }));
  return {
    success: true, switch_to, consent_needed,
    // من جمع الخدمتين: يفتح الكتاب من بطاقته بعد تعهد السرية
    // تعذّر قراءة التعهد لا يُسقط لوحة الرحلة: يُعرض التعهد، والقارئ يتحقق منه على الخادم (requirePledge)
    ...(bookAccess(e) ? { pledge_needed: await pledgeNeeded(e).catch(() => true), pledge: BOOK_PLEDGE_AR } : {}),
    // دفعاته بصفته مستشارها: للقاعة من بوابته (المرحلة 9)
    advisor_cohorts: advisorCohorts,
    expert: expertPublic({ ...e, hourly_rate: undefined, admin_note: undefined }),
    stats: { hours: stats.hours, participants: stats.participants, attended: stats.attended, upcoming: stats.upcoming, no_show: stats.no_show },
    rating: ratings.own,
    requests: (reqs || []).map(req),
    ...scopeFlag(scopes),
    // جلساته الفردية صفًّا صفًّا، والجماعية صف واحد لكل جلسة في groups (أسماء مدعويها في ورقتها وحدها)
    groups: await expertGroups(e).catch((err) => { console.error('expert groups', err); return []; }),
    sessions: single.map((x: any) => ({ id: x.id, status: x.status, starts_at: x.starts_at, ends_at: x.ends_at, join_url: x.status === 'booked' && Date.parse(x.ends_at) > now ? x.join_url : null,
      participant: x.participants?.full_name, to_rate: x.status === 'attended' && !done.has(x.id),
      // ما ينتظر تأكيده هو، وما يعدّله في أسبوعه (coach-thread.js)
      ...((mark) => (mark ? { mark, step: x.commitment || null } : {}))(markState(x, e.email, now)), ...(liveSession(x) ? { participant_id: x.participant_id, ...(scopes.of.get(x.participant_id) || {}) } : {}) })),
    criteria: RATE_TO_PARTICIPANT,
  };
}

// الخبير قبل اعتماده يستكمل ملفه بأسئلة الخبير نفسها في طلب الانضمام، فينتقل «مدعو» إلى «بانتظار المراجعة»
// journey-guard: الخبير يستكمل ملفه قبل الاعتماد
export async function portalProfileSave(e: any, b: Body) {
  if (portalWorking(e)) throw new Fail('ملفك معتمد؛ تعديله من الإدارة', 409);
  const fieldError = expertFieldError(b);
  if (fieldError) throw new Fail(fieldError);
  const fields: Record<string, any> = cleanExpert(b);
  // عضو اللجنة المدعو بلا دور: الاسم والنبذة والإطار وحدها، بلا حقول المطابقة (الأدوار والمستويات والقطاع والساعات)،
  // ولا تُعاد حالته إلى «بانتظار المراجعة» لغياب الأدوار. الإطار شرط للجنة المحتوى وحدها لأن مقعدها يُشتق منه
  const reviewer = contentOnly(e);
  if (reviewer) for (const k of ['roles', 'levels', 'sectors', 'weekly_hours']) delete fields[k];
  if (!fields.full_name || fields.full_name.length < 3) throw new Fail('اكتب اسمك الكامل');
  if (!reviewer && !fields.roles.length) throw new Fail('اختر دورًا واحدًا على الأقل');
  if (!reviewer && !fields.dimensions.length) throw new Fail('اختر بُعدًا واحدًا على الأقل من أبعاد البرنامج');
  if (reviewer && cleanCommittees(e.committees).includes('content') && !fields.dimensions.length) throw new Fail('اختر الإطار الذي تراجعه في لجنة المحتوى');
  if (!fields.bio || fields.bio.length < 80) throw new Fail('عرّف بخبرتك في 80 حرفًا على الأقل');
  const phone = b.phone ? normalizePhone(b.phone) : null;
  if (b.phone && !phone) throw new Fail('رقم الجوال غير صحيح');
  const first = e.status === 'invited';
  const saved = must(await db.from('experts').update({ ...fields, phone, status: 'applied', updated_at: new Date().toISOString() }).eq('id', e.id).select('*').single());
  await audit('system', e.email, 'expert.profile', 'experts', e.id, { status: e.status }, { status: 'applied' });
  // معلوماتي (expert_profile_done): يدخل الملخص اليومي، والبريد والسطر الفوري إن اختارهما المالك في المركز
  if (first) {
    ownerNoticeLater('expert_profile_done', {
      line: '✅ خبير مدعو استكمل ملفه', ref: `expert:${e.id}`,
      mail: { subject: `خبير مدعو استكمل ملفه: ${fields.full_name}`, html: shell('ملف خبير جاهز للاعتماد',
        mailText(`${bdi(fields.full_name)}${fields.title ? ` · ${bdi(fields.title)}` : ''}`) + mailButton(`${SITES.admin}/#/leaders/experts`, 'راجع الملف')) },
    });
  }
  return { success: true, expert: expertPublic({ ...saved, hourly_rate: undefined, admin_note: undefined }) };
}

// رد الخبير من لوحته على عرض قائم له (الرابط في البريد يعمل أيضًا)
export async function portalRespond(e: any, b: Body) {
  const r = must(await db.from('expert_requests').select('*, experts(full_name)').eq('id', String(b.id || '')).maybeSingle()) as any;
  if (!r || r.expert_id !== e.id || r.status !== 'offered') throw new Fail('لم يعد هذا العرض قائمًا لك', 409, 'gone');
  return respondToOffer(r, { accept: b.accept === true, reason: b.reason });
}

// الخبير يقيّم المشارك بعد جلسة منعقدة أو خدمة مكتملة له
export async function portalRate(e: any, b: Body) {
  const r = cleanRating(b.scores, Object.keys(RATE_TO_PARTICIPANT));
  if (!r) throw new Fail('قيّم كل معيار من 1 إلى 5');
  let participantId = null, session_id = null, request_id = null;
  if (b.kind === 'session') {
    const s = must(await db.from('coaching_sessions').select('id, participant_id, status, expert_id').eq('id', String(b.id || '')).maybeSingle()) as any;
    if (!s || s.expert_id !== e.id || s.status !== 'attended') throw new Fail('تُقيَّم جلستك المنعقدة فقط', 403);
    participantId = s.participant_id; session_id = s.id;
  } else {
    const q = must(await db.from('expert_requests').select('id, participant_id, status, expert_id').eq('id', String(b.id || '')).maybeSingle()) as any;
    if (!q || q.expert_id !== e.id || q.status !== 'completed') throw new Fail('تُقيَّم خدمتك المكتملة فقط', 403);
    participantId = q.participant_id; request_id = q.id;
  }
  await refuseOwn(e.email, participantId);
  const { error } = await db.from('expert_ratings').insert({ direction: 'to_participant', expert_id: e.id, participant_id: participantId, session_id, request_id,
    scores: r.scores, overall: r.overall, comment: b.comment ? String(b.comment).trim().slice(0, 1000) || null : null });
  if (error) throw new Fail(error.code === '23505' ? 'قيّمت هذا من قبل' : 'تعذّر حفظ التقييم', error.code === '23505' ? 409 : 500);
  await audit('system', e.email, 'expert.rated-participant', 'participants', participantId);
  return { success: true };
}

// ════════════════════════════════════════════════════════════════
// المشارك يختار خبيره: ثلاثة مرشحين بالاسم والتقييم، والعرض على من اختاره
// ════════════════════════════════════════════════════════════════
// الترشيح نفسه (candidates وMATCH_WEIGHTS)، والطلب نفسه (expert_requests وofferNext):
// المشارك يختار من الثلاثة الأوائل فقط، ولا يرى نجوم الخبير أبدًا: التقييم يعمل داخل الترتيب وحده
// (قرار المالك 2026-11-11 في تصور 360، المرحلة 0ب)، ولا سعر ولا حِمل.
const publicCard = (e: any) => ({
  id: e.id, full_name: e.full_name, title: e.title || null, bio: e.bio ? String(e.bio).slice(0, 280) : null,
  years: e.years_experience ?? null, sectors: (e.sectors || []).slice(0, 3), languages: e.languages || [],
  // من فريق دفعة المشارك: تقولها الواجهة بجوار اسمه
  team: !!e.team,
});

// علامة طلب اختاره المشارك بنفسه: يبقى انتقاله للتالي داخل فريق دفعته
const CHOSEN = 'اختيار المشارك';
// إعادة الإسناد تحفظ علامة اختيار المشارك (CHOSEN · السياق) فيبقى الطلب في نطاق فريق دفعته إن اعتذر الخبير الجديد
export function keepScope(old: string | null | undefined, reason: string): string {
  const o = String(old || '');
  if (!o.startsWith(CHOSEN)) return reason.slice(0, 500);
  const head = o.split(' · ').slice(0, 2).join(' · ');
  return `${head} · ${reason}`.slice(0, 500);
}
const consultRole = (r: any) => (CONSULT_ROLES.includes(r) ? r : 'coach');
const consultContext = (c: any) => ((CONSULT_CONTEXT as Record<string, string>)[c] ? c : 'program');
// ما يراه المشارك محايد صادق (قرار المالك 2026-11-30): لا يُقال له إن طلبه لم يصل أحدًا. انتقال الطلب داخل الفريق يُذكر بلا اسم من اعتذر
const liveView = (x: any) => ({ id: x.id, role: x.role, role_ar: roleAr(x.role), status: x.status,
  status_ar: participantRequestStatus(x.status), hint: participantRequestHint(x.status, (x.tried || []).length),
  dimension: x.dimension, note: x.note || null, expert: x.experts?.full_name || null, title: x.experts?.title || null, expires_at: x.expires_at });

// طلب انتهى بلا خدمة («لا خبير مطابق» أو ألغاه الفريق) يبقى أمام المشارك هذه المدة بسببه، ولا يحجز الدور.
// كان يختفي من «طلباتك» بلا كلمة بعد أن وُعد ببريد حين يقبله خبير (p-capstone-4، تدقيق 2026-11-11)
export const ENDED_VISIBLE_DAYS = 14;
const ENDED = ['unmatched', 'cancelled'];

// الاستشارة متى احتاجها المشارك: طلباته القائمة وما انتهى منها بلا خدمة مؤخرًا، وأنسب ثلاثة للدور والمحور المختارين
export async function mySuggestions(p: any, b: Body) {
  const role = consultRole(b.role);
  const cols = 'id, role, status, dimension, note, expires_at, updated_at, tried, experts(full_name, title)';
  const [{ data: live }, { data: ended }] = await Promise.all([
    db.from('expert_requests').select(cols).eq('participant_id', p.id).in('status', LIVE).order('created_at', { ascending: false }),
    db.from('expert_requests').select(cols).eq('participant_id', p.id).in('status', ENDED)
      .gte('updated_at', new Date(Date.now() - ENDED_VISIBLE_DAYS * 864e5).toISOString()).order('updated_at', { ascending: false }).limit(5),
  ]);
  const requests = (live || []).map(liveView);
  // ما طُلب بعده طلب قائم للدور نفسه لم يعد يعني شيئًا
  const recent = (ended || []).filter((x: any) => !requests.some((r) => r.role === x.role)).map(liveView);
  const busy = requests.some((x) => x.role === role);
  const roles = CONSULT_ROLES.map((r) => ({ key: r, title: roleAr(r), hint: (EXPERT_ROLE_AR as Record<string, string[]>)[r][1] }));
  // offer_hours: مهلة رد الخبير قبل الانتقال للتالي (الإعدادات العامة)، تقولها الواجهة للمشارك قبل الاختيار وبعده
  const base = { success: true, role, role_ar: roleAr(role), roles, contexts: CONSULT_CONTEXT, dimensions: DIM_AR, requests, recent, offer_hours: await offerHours() };
  if (busy) return { ...base, candidates: [] };
  const { need } = await needFor(p.id, role, b.dimension || null);
  return { ...base, candidates: (await candidates(need, p.id, [], true)).slice(0, 3).map(publicCard) };
}

export async function myChoose(p: any, b: Body) {
  const role = consultRole(b.role);
  const context = consultContext(b.context);
  const note = b.note ? String(b.note).trim().slice(0, 1000) : null;
  const { need } = await needFor(p.id, role, b.dimension || null);
  const top = (await candidates(need, p.id, [], true)).slice(0, 3);
  // «لا خبير متاح» (بند المسح 15): الطلب بلا اختيار يُحفظ ولا يضيع، فيصير «بلا خبير مطابق» في offerNext نفسه، فيظهر في
  // «ينتظرني» للإدارة (expert_unmatched) وفي نظرة المشرف العام (consultation)، ويصل المالك تنبيه expert_no_match
  const queue = !top.length && !b.expert_id;
  const pick = top.find((e: any) => e.id === b.expert_id);
  if (!pick && !queue) throw new Fail('اختر أحد الخبراء المقترحين لك', 400);
  if (queue && !note) throw new Fail('اكتب ما تحتاجه أولًا ليرتب فريق البرنامج من يخدمك', 400);
  const { data, error } = await db.from('expert_requests').insert({
    participant_id: p.id, role, dimension: need.dimension, status: 'open', created_by: p.email, note,
    manual_reason: `${CHOSEN} · ${(CONSULT_CONTEXT as Record<string, string>)[context]}`,
  }).select('*').single();
  if (error?.code === '23505') return chooseAgain(p, role, pick, note);
  if (error) throw new Fail('تعذّر حفظ اختيارك', 500);
  // الطلب حُفظ: ما يتعذر بعده (السجل أو العرض) لا يعود للمشارك خطأً يدعوه لطلب ثانٍ يُرفض. يبقى مفتوحًا «قيد الإسناد»
  // ويكمله المرور الدوري، والرد صادق: وصل الطلب إلى فريق البرنامج (المرحلة ج1)
  try {
    await audit('participant', p.email, queue ? 'expert-request.queued' : 'expert-request.chosen', 'expert_requests', data.id, null, { expert_id: pick?.id || null, context });
    const r = await offerNext(data, pick);
    return { success: true, status: r.status, expert: pick?.full_name || null };
  } catch (e) {
    await offerFailed(data, e, 'participant');
    return { success: true, status: 'open', expert: null };
  }
}

// طلب المشارك من جديد وله طلب قائم للدور نفسه (المرحلة ج1). كان يُرفض دائمًا بـ«لديك طلب قائم» ولو كان طلبه مفتوحًا بلا
// عرض لا يراه أحد. المعروض والمقبول يبقيان على الرفض نفسه (طلب واحد قائم لكل دور). والمفتوح: إن انقطع عرضه
// (openStuck) يُكمَل الآن بما اختاره المشارك في هذه المرة وبما كتبه، وإلا فهو قيد العرض. وفي الحالين لا يُقال له
// إن طلبه لم يصل أحدًا (قرار المالك 2026-11-30): الرد هو رد الطلب المحفوظ لدى فريق البرنامج
async function chooseAgain(p: any, role: string, pick: any, note: string | null) {
  const { data: live } = await db.from('expert_requests').select('*').eq('participant_id', p.id).eq('role', role).in('status', LIVE).maybeSingle();
  if (live?.status !== 'open') throw new Fail(`لديك طلب ${roleAr(role)} قائم`, 409);
  if (!openStuck(live)) return { success: true, status: 'open', expert: null };
  try {
    const tried = live.tried || [];
    const again = pick && !tried.includes(pick.id) ? pick : undefined;
    if (note && note !== live.note) { must(await db.from('expert_requests').update({ note }).eq('id', live.id).eq('status', 'open')); live.note = note; }
    // الاختيار الجديد وحده يُسجَّل؛ بلا اختيار يبقى ما قُصد قبل الانقطاع في السجل كما هو (intendedPick)
    if (again) await audit('participant', p.email, 'expert-request.chosen', 'expert_requests', live.id, null, { expert_id: again.id, again: true });
    const r = await resumeOffer(live, again);
    return { success: true, status: r.status, expert: r.status === 'offered' && again ? again.full_name : null };
  } catch (e) {
    await offerFailed(live, e, 'participant');
    return { success: true, status: 'open', expert: null };
  }
}
