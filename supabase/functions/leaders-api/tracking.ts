// ════════════════════════════════════════════════════════════════
// متابعة تنفيذ المبادرة وأثرها: للقائد والراعي والمستشار والجهة
// ════════════════════════════════════════════════════════════════
// الخطة من لقطة الوثيقة المعتمدة، والمنطق في tracking.js (يُختبر في
// vitest)، وهنا القراءة والكتابة والبريد فقط. كل شاشة وتقرير يقرأ
// الملخص نفسه من trackingSummary، فلا يُحسب «على المسار» بطريقتين.
import { allFor, audit, CONFIG, db, Fail, hash, logConsent, mailButton, must, randomToken, mailLater, sendMail } from './core.ts';
import { bdi, mailNote, mailShell, mailText, mailTitle } from '../_shared/mail.ts';
import { award } from './participant.ts';
import { orgVisible, simulated } from './counting.ts';
import { missingColumn } from './missing-column.ts';
import { approvedArchives } from './initiative-archive.ts';
import { priorArchives, priorOrgOf } from './prior-org.ts';
import { archivedByToken, archivedCapstone, patchArchive, patchArchivedUpdate, putArchivedUpdate } from './tracking-archive.ts';
import { STATUS_TITLES } from './capstone.js';
import { capstoneStage, initiativeStageLabel, stageCtxOf } from './capstone-stage.js';
import { isEmail, linkAfterDecisionOk, LINK_CLOSED_AR, normalizeEmail } from './logic.js';
import {
  BENEFIT_PLAN_V, benefitPlanDiff, benefitsFromVersion, benefitsOf, CHECKPOINTS, cleanUpdate, HEALTH, latestState, M_STATUS, periodOf, portfolioOutcomes, saveTarget, trackingPlan, trackingSummary,
  pinBenefitPlan, UPDATE_POINTS, VERIFIED_POINTS, VERIFY, verifyOf,
} from './tracking.js';

type Body = Record<string, any>;
const VERIFY_DAYS = 21;
const UPDATE_COLS = 'id, participant_id, period, checkpoint, milestones, benefits, narrative, blockers, support, verify_name, verify_status, verify_note, verify_at, verify_expires_at, created_at, updated_at';
// سطر ممارسة خطة التطوير (الترحيل 20261205120000، المرحلة 5): يُقرأ ويُكتب متسامحًا، فقبل الترحيل تعمل المتابعة كما كانت بلاه
const PRACTICE_COL = 'practice';
async function readUpdates(q: (cols: string) => any): Promise<any[]> {
  const r: any = await q(`${UPDATE_COLS}, ${PRACTICE_COL}`);
  if (r.error && missingColumn(r.error)) return must(await q(UPDATE_COLS)) as any[] ?? [];
  return must(r) as any[] ?? [];
}

const initiativeOf = (snapshot: any) => snapshot?.meta?.initiative || 'المبادرة';

// المتابعة لمجموعة مبادرات معتمدة في استعلامين، للقوائم والمحافظ
export async function trackingFor(caps: any[]) {
  const approved = caps.filter((c) => c.status === 'approved' && c.snapshot);
  if (!approved.length) return {} as Record<string, any>;
  const rows = await readUpdates((cols) => db.from('capstone_updates').select(cols).in('participant_id', approved.map((c) => c.participant_id)));
  const by: Record<string, any[]> = {};
  for (const r of rows) (by[r.participant_id] ||= []).push(r);
  return Object.fromEntries(approved.map((c) => {
    const plan = trackingPlan(c.snapshot, c.approved_at);
    return [c.participant_id, trackingSummary(plan, by[c.participant_id] || [], c.approved_at)];
  }));
}

// الحساب التجريبي (تصور الحساب التجريبي، المرحلة 1، قرار المالك 2026-11-21): المتابعة تُفتح له بلا اعتماد مستشار، ليُرى
// شكلها في العرض. الاعتماد محسوب هنا للحساب التجريبي وحده ولا يُخزَّن: صف capstones يبقى بحالته (مسودة أو مسلَّمة)، فلا
// اسم مستشار ولا درجة ولا لقطة معتمدة، وكل قائمة أو محفظة أو تقرير يقرأ «المعتمدة» من القاعدة لا يراه معتمدًا أصلًا،
// فوق استبعاده بقاعدة العد. الخطة من وثيقته كما هي الآن (ما كتبه هو، بلا بنود مختلقة)، والبداية لحظة الفتح.
// demo: صف المشارك حين يطلبها صاحب الجلسة نفسه (mine وsave)، وكل مسار آخر (الراعي، المستشار، الجهة) بلا هذا الباب
async function demoLoad(p: any, cap: any) {
  if (!simulated(p)) return null;
  const { demoDoc } = await import('./capstone.ts');
  // قبل اعتماد مساره لا وثيقة له بعد (locked): لا متابعة. وكل تعذّر آخر يُرفع كما هو
  const snapshot = await demoDoc(p).catch((e) => { if (e instanceof Fail && e.code === 'locked') return null; throw e; });
  return snapshot ? { ...(cap || { participant_id: p.id }), status: 'approved', approved_at: new Date().toISOString(), snapshot, sponsor_name: null, sponsor_email: null, simulated: true } : null;
}

// archive: مبادرة سابقة مؤرشفة لصاحبها، تُتابع من صف أرشيفها إلى نهاية مدتها (tracking-archive.ts)
async function load(participantId: string, demo: any = null, archive: unknown = null) {
  if (archive) {
    const a = await archivedCapstone(participantId, archive);
    return a ? viewOf(a.cap, a.updates) : null;
  }
  let cap = must(await db.from('capstones').select('participant_id, status, approved_at, snapshot, sponsor_name, sponsor_email').eq('participant_id', participantId).maybeSingle()) as any;
  if ((cap?.status !== 'approved' || !cap.snapshot) && demo) cap = await demoLoad(demo, cap);
  if (cap?.status !== 'approved' || !cap.snapshot) return null;
  const updates = await readUpdates((cols) => db.from('capstone_updates').select(cols).eq('participant_id', participantId).order('period'));
  return viewOf(cap, updates);
}
function viewOf(cap: any, updates: any[]) {
  const plan = trackingPlan(cap.snapshot, cap.approved_at);
  return { cap, plan, updates, summary: trackingSummary(plan, updates, cap.approved_at)!, state: latestState(plan, updates) };
}

const updateView = (u: any) => ({
  id: u.id, period: u.period, checkpoint: u.checkpoint, checkpoint_title: CHECKPOINTS.find((c) => c.key === u.checkpoint)?.title || null,
  milestones: u.milestones || {}, benefits: u.benefits || {}, narrative: u.narrative, blockers: u.blockers, support: u.support, practice: u.practice || null,
  verify: u.checkpoint ? { status: verifyOf(u), title: (VERIFY as Record<string, string>)[verifyOf(u)!], name: u.verify_name, note: u.verify_note, at: u.verify_at } : null,
  updated_at: u.updated_at,
});

// الملخص والحالة والسجل: ما يعرضه كل طرف، والتقرير المطبوع
export function trackingView(t: any) {
  if (!t) return null;
  return {
    summary: t.summary, plan: { start: t.plan.start, end: t.plan.end }, state: t.state,
    updates: t.updates.map(updateView).reverse(),
    statuses: M_STATUS, health: HEALTH, checkpoints: CHECKPOINTS,
  };
}
export async function trackingOf(participantId: string) {
  return trackingView(await load(participantId));
}

// ── القائد ──
/** مبادراته السابقة التي ما زالت مدة متابعتها قائمة: اسمها، وهل عليها مستحق */
export async function previousTracking(pid: string) {
  return (await archivedApproved((q) => q.eq('participant_id', pid))).filter((c: any) => c.summary && (c.summary.active || c.summary.due.checkpoint)).map((c: any) => ({
    archive_id: c.archive_id, title: initiativeOf(c.snapshot), due: c.summary.due.resubmit ? 'needs' : c.summary.due.checkpoint || c.summary.due.update ? 'due' : null,
  }));
}

export async function mine(p: any, b: Body = {}) {
  const t = await load(p.id, p, b.archive_id);
  if (!t) throw new Fail('تبدأ المتابعة بعد اعتماد وثيقة مبادرتك', 403, 'not_approved');
  const current = t.updates.find((u) => u.period === t.summary.current) || null;
  // simulated: المتابعة مفتوحة للعرض بلا اعتماد حقيقي، فتعرض الشاشة وسم «للعرض»
  return { success: true, tracking: trackingView(t), current: current ? updateView(current) : null, ...(t.cap.simulated ? { simulated: true } : {}) };
}

export async function save(p: any, b: Body) {
  const t = await load(p.id, p, b.archive_id);
  if (!t) throw new Fail('تبدأ المتابعة بعد اعتماد وثيقة مبادرتك', 403, 'not_approved');
  if (!t.summary.can_update) throw new Fail('انتهت مدة المتابعة لهذه المبادرة', 409, 'closed');
  // صف الشهر الجاري، أو صف المراجعة التي اعترض عليها الراعي أو انقضى رابطه ولو من شهر سابق
  const { period, existing, redo, locked, checkpoint } = saveTarget(t.summary, t.updates, !!b.checkpoint);
  if (locked) throw new Fail(locked === 'pending' ? 'مراجعة الأثر عند الراعي ليؤكدها، فلا تُعدَّل الآن' : 'أكّد الراعي هذه المراجعة، فلا تُعدَّل', 409, 'verifying');
  let clean;
  try { clean = cleanUpdate(t.plan, b, checkpoint); } catch (e) { throw new Fail((e as Error).message); }
  const now = new Date().toISOString();
  const write = (o: Record<string, unknown>) => db.from('capstone_updates').upsert({
    participant_id: p.id, period, checkpoint, ...o, updated_at: now,
    ...(existing?.verify_status === 'disputed' ? { verify_status: null, verify_note: null, verify_at: null } : {}),
  }, { onConflict: 'participant_id,period' }).select('id').single();
  const archive = t.cap.archive_id ? String(t.cap.archive_id) : null;
  // practice null يمسح سطرًا سابقًا في المراجعة نفسها حين يُعاد إرسالها بلاه
  const practice = checkpoint ? { practice: (clean as any).practice ?? null } : {};
  let res: any = archive
    ? { data: { id: await putArchivedUpdate(archive, period, { checkpoint, ...clean, ...practice, updated_at: now, ...(existing?.verify_status === 'disputed' ? { verify_status: null, verify_note: null, verify_at: null } : {}) }) }, error: null }
    : await write({ ...clean, ...practice });
  if (res.error && missingColumn(res.error)) { const { practice: _p, ...rest } = clean as any; res = await write(rest); }
  const row = must(res) as any;
  if (!existing) await award(p.id, 'tracking', row.id, UPDATE_POINTS, `تحديث متابعة ${period}: ${initiativeOf(t.cap.snapshot)}`);
  await audit('participant', p.email, checkpoint ? 'tracking.checkpoint' : 'tracking.update', 'capstone_updates', row.id, null, { period, checkpoint, resend: redo, ...(archive ? { archive_id: archive } : {}) });
  const invite = checkpoint ? await inviteVerifier(p, t.cap, row.id, checkpoint) : 'none';
  const r = await mine(p, archive ? { archive_id: archive } : {});
  return { ...r, invited: invite === 'sent', mail_failed: invite === 'failed' };
}

// ── تأكيد الراعي ──
export function verifyMail(sponsor: string | null, who: string, initiative: string, title: string, link: string) {
  return mailShell(mailTitle`تأكيد أثر مبادرة: ${initiative}`,
    mailText(`${sponsor ? `أهلًا ${bdi(sponsor)}،` : 'أهلًا،'} أرسل ${bdi(who)} «${bdi(title)}» لمبادرة «${bdi(initiative)}» التي أيدتها راعيًا لها في جهتك.`)
    + mailText('نطلب منك تأكيد الأرقام: هل تعكس قيم المؤشرات وحالة المعالم ما تراه فعلًا في الجهة؟ تقرأها من الرابط، ثم تؤكد أو تعترض بملاحظة.')
    + mailButton(link, 'راجع الأرقام وأكّدها')
    + mailNote(`الرابط خاص بك وصالح ${VERIFY_DAYS} يومًا.`),
    { family: 'capstone', preheader: `${who} يطلب تأكيد أثر مبادرة «${initiative}»`, footnote: '' });
}

export async function inviteVerifier(p: any, cap: any, updateId: string, checkpoint: string): Promise<'sent' | 'failed' | 'none'> {
  const email = normalizeEmail(cap.sponsor_email || cap.snapshot?.meta?.sponsor_email || '');
  if (!isEmail(email)) return 'none';
  const token = randomToken();
  const put = async (patch: Record<string, unknown>) => { if (cap.archive_id) await patchArchivedUpdate(cap.archive_id, updateId, patch); else must(await db.from('capstone_updates').update(patch).eq('id', updateId)); };
  await put({
    verify_name: cap.sponsor_name || cap.snapshot?.meta?.sponsor || null, verify_email: email, verify_token_hash: await hash(token),
    verify_status: 'pending', verify_note: null, verify_at: null, verify_expires_at: new Date(Date.now() + VERIFY_DAYS * 864e5).toISOString(),
  });
  const title = CHECKPOINTS.find((c) => c.key === checkpoint)?.title || 'مراجعة الأثر';
  // حساب العرض: تُكتب حالة «بانتظار الراعي» ويُرد «أُرسلت» كما لغيره، ولا يخرج بريد إلى البريد الذي كتبه في بطاقته
  if (simulated(p)) return 'sent';
  try {
    await sendMail(email, `تأكيد أثر مبادرة «${initiativeOf(cap.snapshot)}»`,
      verifyMail(cap.sponsor_name || null, p.full_name || 'مشارك في برنامج القادة', initiativeOf(cap.snapshot), title, `${CONFIG.appUrl}/outcome?t=${encodeURIComponent(token)}`), [], { category: 'request' });
    return 'sent';
  } catch (e) {
    // لم يصل الرابط: يُغلق الآن فتعود المراجعة إلى القائد ليعيد إرسالها، بدل «بانتظار الراعي» حتى تنقضي مهلته
    console.error('verify mail:', e);
    try { await put({ verify_token_hash: null, verify_expires_at: new Date().toISOString() }); } catch (error) { console.error('verify close:', error); }
    return 'failed';
  }
}

async function verifyFrom(tk: unknown) {
  const token = String(tk || '');
  if (token.length < 20) throw new Fail('الرابط غير صالح', 400, 'invalid');
  // المتابعة مربوطة بالوثيقة لا بالمشارك مباشرة، فيُقرأ صاحبها في استعلام ثانٍ
  const hashed = await hash(token);
  // ورابط أُرسل لمبادرة أُرشفت بعده (أو فيها) يبقى يعمل
  const u = (must(await db.from('capstone_updates').select('*').eq('verify_token_hash', hashed).maybeSingle()) || await archivedByToken(hashed)) as any;
  if (!u) throw new Fail('الرابط غير صالح أو استُبدل بطلب أحدث', 404, 'invalid');
  u.participants = must(await db.from('participants').select('id, full_name, email').eq('id', u.participant_id).maybeSingle());
  if (u.verify_status === 'pending' && new Date(u.verify_expires_at) < new Date()) throw new Fail('انتهت صلاحية الرابط، يرسل القائد المراجعة من جديد ليصلك رابط آخر', 410, 'expired');
  // بعد القرار: اطلاع محدود المدة (4.5)
  if (u.verify_status && u.verify_status !== 'pending' && !linkAfterDecisionOk(u.verify_at)) throw new Fail(LINK_CLOSED_AR, 410, 'closed');
  return u;
}

export async function verifyGet(b: Body) {
  const u = await verifyFrom(b.t);
  const t = await load(u.participant_id, null, u.archive_id);
  if (!t) throw new Fail('المبادرة غير متاحة', 404, 'invalid');
  // ما سُجّل حتى هذه المراجعة، لا ما أضيف بعدها
  const upto = t.updates.filter((x) => x.period <= u.period);
  const meta = t.cap.snapshot.meta || {};
  return {
    success: true, done: u.verify_status !== 'pending', decision: u.verify_status, sponsor: u.verify_name,
    initiative: meta.initiative || null, leader: u.participants?.full_name || null, org: meta.org?.name || null,
    checkpoint: CHECKPOINTS.find((c) => c.key === u.checkpoint)?.title || 'مراجعة الأثر', period: u.period,
    state: latestState(t.plan, upto), narrative: u.narrative, blockers: u.blockers, support: u.support, statuses: M_STATUS,
  };
}

export async function verifySubmit(b: Body) {
  const u = await verifyFrom(b.t);
  if (u.verify_status !== 'pending') throw new Fail('سُجّل قرارك من قبل، شكرًا لك', 409, 'done');
  const note = String(b.note || '').trim().slice(0, 2000) || null;
  if (b.decision !== 'confirm' && b.decision !== 'dispute') throw new Fail('قرار غير صالح');
  if (b.decision === 'dispute' && !note) throw new Fail('اكتب للقائد ما الذي لا يطابق ما تراه');
  // إشعار الخصوصية في الصفحة (تصور المرحلة 2، 2.1): القبول بالإرسال يُسجَّل قبل القرار
  await logConsent('sponsor', u.id, 'accept');
  const now = new Date().toISOString();
  const status = b.decision === 'confirm' ? 'confirmed' : 'disputed';
  // بشرط الحالة نفسها (compare and set): قراران متزامنان لا يمران معًا، والثاني يُرد كمن سُجّل قراره قبله
  const decided = { verify_status: status, verify_note: note, verify_at: now };
  const hit = u.archive_id ? await patchArchivedUpdate(u.archive_id, u.id, decided, (x) => x.verify_status === 'pending' && x.verify_token_hash === u.verify_token_hash)
    : !!((must(await db.from('capstone_updates').update(decided)
      .eq('id', u.id).eq('verify_status', 'pending').eq('verify_token_hash', u.verify_token_hash).select('id')) ?? []) as any[]).length;
  if (!hit) throw new Fail('سُجّل قرارك من قبل، شكرًا لك', 409, 'done');
  const p = u.participants;
  if (status === 'confirmed') await award(p.id, 'capstone', u.id, VERIFIED_POINTS, 'تأكيد الراعي لأثر المبادرة');
  else if (p?.email) {
    mailLater(sendMail(p.email, 'ملاحظة راعي مبادرتك على مراجعة الأثر', mailShell('ملاحظة الراعي على مراجعة الأثر',
      mailText(`أهلًا ${bdi(p.full_name || '')}، راجع راعي مبادرتك أرقام «مراجعة الأثر» وكتب:`) + mailNote(bdi(note || ''))
      + mailText('صحّح التحديث من صفحة «مبادرتي» ثم أرسله من جديد، فيصل الراعي رابط آخر.')
      + mailButton(CONFIG.appUrl, 'افتح مبادرتي'), { family: 'capstone', footnote: '' }), [], { category: 'journey' }), 'tracking mail');
  }
  await audit('system', u.verify_email, `tracking.verify-${status}`, 'capstone_updates', u.id, null, {});
  return { success: true, done: true, decision: status };
}

// ── الإدارة والجهة: الأثر على مستوى المحفظة ──
// المبادرات المعتمدة المؤرشفة ببدء برنامج جديد، بملخص متابعتها. المشارك من صف الأرشيف لا من داخله: الدمج ينقل الصف وحده
async function archivedApproved(filter: (q: any) => any, cols = 'participants!inner(full_name, organization_id, organization_name, work_scope)') {
  return (await approvedArchives(filter, cols)).filter((r) => r.capstone?.snapshot)
    .map((r) => ({ ...r.capstone, participant_id: r.participant_id, participants: r.participants, archive_id: r.id, archived_cohort: r.context?.cohort_id || null, archived_org: r.context?.organization_id || null,
      summary: trackingSummary(trackingPlan(r.capstone.snapshot, r.capstone.approved_at), r.updates || [], r.capstone.approved_at) }));
}
// ما أُنجز في جهة سابقة لا يظهر لجهته الحالية (تصور ربط الدفعة بالجهة، 2ج): جهته المحفوظة مع الأرشيف، وإلا فجهة دفعته حينها.
// ومن أتمها بلا جهة ولا دفعة جهة تبقى ظاهرة كما كانت
async function ofOrg(rows: any[], orgId: string) {
  const ids = [...new Set(rows.filter((r) => r.archive_id && !r.archived_org).map((r) => r.archived_cohort).filter(Boolean))] as string[];
  // وما بدأ في جهة ثم اعتُمد بعد نقله: جهته المحفوظة هي الثانية، فيُحكم ببدئه كما يُحكم على الجارية
  const [cohorts, prior] = await Promise.all([allFor(ids, () => db.from('cohorts').select('id, organization_id').order('id'), 'id'), priorArchives(rows.filter((r) => r.archive_id), orgId)]);
  return rows.filter((r) => {
    if (r.archive_id && prior.has(r.archive_id)) return false;
    const was = r.archived_org || cohorts.find((c: any) => c.id === r.archived_cohort)?.organization_id || null;
    return !r.archive_id || !was || was === orgId;
  });
}
// صفوفها في سجل مبادرات الجهة ببوابتها، بشكل صف orgList نفسه ومعها archive_id: للعرض وأرقام المعتمد والأثر، ولا وثيقة تُفتح منها
export async function orgPrevious(orgId: string) {
  const rows = await ofOrg(await archivedApproved((q) => orgVisible(q.eq('participants.organization_id', orgId), 'participants')), orgId);
  return rows.map((c: any) => {
    const st = capstoneStage({ status: 'approved' }, stageCtxOf(c));
    return {
      participant_id: c.participant_id, full_name: c.participants?.full_name || null, archive_id: c.archive_id, cohort_id: c.archived_cohort,
      initiative: c.snapshot?.meta?.initiative || null, objective: null, scope: c.participants?.work_scope || null, status: 'approved', status_title: STATUS_TITLES.approved,
      stage: { key: 'approved', label: initiativeStageLabel('approved', null), tone: st.tone, appeal_label: null }, fully_complete: false, readiness: null,
      approved_at: c.approved_at || null, submitted_at: c.submitted_at || null, updated_at: c.updated_at || null, waiting_since: null, waited_days: null, waiting: null,
      cost: c.snapshot?.cost?.withContingency ?? null, tracking: c.summary,
      benefits: (c.snapshot?.sections || []).find((s: any) => s.key === 'benefits-register')?.fields?.find((f: any) => f.key === 'benefits')?.value?.length ?? null,
    };
  });
}
async function outcomeRows(filter: (q: any) => any, orgId: string | null = null) {
  const caps = must(await filter(db.from('capstones').select('participant_id, status, approved_at, snapshot, participants!inner(full_name, organization_id, organization_name, work_scope)').eq('status', 'approved'))) as any[] ?? [];
  // ومن أنهى برنامجًا وبدأ آخر بمبادرة جديدة: مبادرته السابقة المعتمدة في الأرشيف بتحديثاتها، فلا تختفي من أثر جهته
  const found = await archivedApproved(filter);
  const archived = orgId ? await ofOrg(found, orgId) : found;
  // والجارية التي بدأت في جهة سابقة ليست من أثر هذه الجهة
  const prior = orgId ? await priorOrgOf(caps.map((c: any) => c.participant_id)) : new Map();
  const mine = caps.filter((c: any) => !prior.has(c.participant_id));
  const tr = await trackingFor(mine);
  return [...mine, ...archived].map((c) => ({
    participant_id: c.participant_id, archive_id: c.archive_id || null, full_name: c.participants?.full_name, organization: c.participants?.organization_name || null,
    scope: c.participants?.work_scope || null, initiative: c.snapshot?.meta?.initiative || null, approved_at: c.approved_at,
    cost: c.snapshot?.cost?.withContingency ?? null, summary: (c.archive_id ? c.summary : tr[c.participant_id]) || null, title: c.snapshot?.meta?.initiative || null,
  }));
}

export async function adminOutcomes(b: Body) {
  const rows = await outcomeRows((q) => (b.organization_id ? q.eq('participants.organization_id', String(b.organization_id)) : q), b.organization_id ? String(b.organization_id) : null);
  return { success: true, totals: portfolioOutcomes(rows), initiatives: rows, health: HEALTH };
}

export async function orgOutcomes(orgId: string) {
  const rows = await outcomeRows((q) => q.eq('participants.organization_id', orgId), orgId);
  // by حال المبادرة الجارية لكل مشارك، والمجموع يشمل السابقة
  return { totals: portfolioOutcomes(rows), by: Object.fromEntries(rows.filter((r) => !r.archive_id).map((r) => [r.participant_id, r.summary])) };
}

// ── التذكير الشهري: من cron.reminders، مرة لكل شهر ──
export async function reminders() {
  const caps = must(await db.from('capstones').select('participant_id, status, approved_at, snapshot, tracking_reminded_at, participants(full_name, email, status)')
    .eq('status', 'approved').gte('approved_at', new Date(Date.now() - 215 * 864e5).toISOString()).limit(500)) as any[] ?? [];
  const tr = await trackingFor(caps);
  const period = periodOf(Date.now());
  // والمبادرة السابقة لمن بدأ برنامجًا آخر: تُذكَّر إلى نهاية مدتها. الأرشفة بعد الاعتماد، فالأقدم منها خارج المدة
  const previous = await archivedApproved((q) => q.gte('created_at', new Date(Date.now() - 215 * 864e5).toISOString()).limit(500), 'participants(full_name, email, status)')
    .catch((e) => { console.error('tracking archives:', (e as Error)?.message || e); return [] as any[]; });
  let sent = 0;
  for (const c of [...caps, ...previous.filter((x: any) => x.summary?.can_update)]) {
    const s = c.archive_id ? c.summary : tr[c.participant_id];
    const p = c.participants;
    if (!s || !p?.email || p.status === 'suspended') continue;
    if (!s.due.update && !s.due.checkpoint) continue;
    if (c.tracking_reminded_at && periodOf(c.tracking_reminded_at) === period) continue;
    const title = s.due.checkpoint ? CHECKPOINTS.find((x) => x.key === s.due.checkpoint)!.title : 'تحديث هذا الشهر';
    const at = new Date().toISOString();
    if (c.archive_id) await patchArchive(c.archive_id, (a) => ({ ...a, capstone: { ...a.capstone, tracking_reminded_at: at } }));
    else await db.from('capstones').update({ tracking_reminded_at: at }).eq('participant_id', c.participant_id);
    await sendMail(p.email, `${title}: ${initiativeOf(c.snapshot)}`, mailShell(title,
      mailText(s.due.resubmit
        ? `أهلًا ${bdi(p.full_name || '')}، لم يؤكد الراعي أرقام «${bdi(title)}» لمبادرة «${bdi(initiativeOf(c.snapshot))}»: اعترض عليها أو لم يعد رابطه صالحًا.`
        : `أهلًا ${bdi(p.full_name || '')}، حان «${bdi(title)}» لمبادرة «${bdi(initiativeOf(c.snapshot))}».`)
      + mailText(s.due.resubmit ? 'صحّح ما يلزم من صفحة «مبادرتي» ثم أرسلها من جديد، فيصل الراعي رابط آخر.'
        : s.due.checkpoint ? 'تقيس فيها كل منافع الوثيقة بأرقامها الحالية، ويؤكدها راعي المبادرة في جهتك.' : 'دقائق تحدّث فيها حالة المعالم وما تحرك من المؤشرات، فتبقى جهتك ومستشارك على اطلاع.')
      + mailButton(CONFIG.appUrl, 'حدّث متابعتي'), { family: 'capstone', footnote: '' }), [], { category: 'reminders', kind: 'bulk', ref: `participant:${c.participant_id}` }).catch((e) => console.error(e));
    sent += 1;
  }
  return { sent };
}

// ── تعبئة خط أساس المنافع للمبادرات المعتمدة قبل التثبيت (scripts/backfill-benefit-plan.ts) ──
// المصدر: صفوف سجل المنافع من نسخة الاعتماد الأولى (approve) بأعمدة اللقطة الحالية، origin = approval.
// إن تعذّرت (لا نسخة، أو جدول غائب، أو أعمدة لا تتسع) فمن اللقطة الحالية، origin = rebuilt.
// dry: يعدّ ويطبع الفرق بين المعتمد الأول واللقطة الحالية (ما سيتغير على الشاشة بعد التبديل) ولا يكتب.
// آمن التكرار: لا يمس صفًا له خطة، والكتابة مشروطة بأن العمود ما زال فارغًا
// الفئات (تقرير التجربة، قرار اللجنة 2026-12-06): match لا فرق، values خط الأساس أو المستهدف وحده،
// structure منفعة أضيفت أو حُذفت أو تغير اسمها. وللقيم: كم مبادرة أكّد راعيها مراجعة بعد أول تحديث مقبول،
// أي أكّد أرقامًا قيست على القيم الجديدة. عطل أي قراءة يوقف المبادرة ويعدّها في failed، ولا يُثبّت لها شيء.
export function benefitDiffKind(from: any[], to: any[]): 'match' | 'values' | 'structure' {
  if (!benefitPlanDiff(from, to).length) return 'match';
  return from.length === to.length && from.every((x, i) => x.title === to[i].title) ? 'values' : 'structure';
}

export async function pinBenefitPlans({ dry = true, limit = 500, log = (_: string) => {} } = {}) {
  const rows = must(await db.from('capstones').select('participant_id, approved_at, snapshot').eq('status', 'approved').not('snapshot', 'is', null).is('benefit_plan', null).limit(limit)) as any[] ?? [];
  let pinned = 0, rebuilt = 0, changed = 0, failed = 0, valuesConfirmed = 0;
  const kinds = { match: 0, values: 0, structure: 0 };
  for (const c of rows) {
    const { data: v, error } = await db.from('capstone_versions').select('snapshot, created_at').eq('participant_id', c.participant_id).eq('kind', 'approve').order('version', { ascending: true }).limit(1).maybeSingle();
    if (error) { failed += 1; log(`${c.participant_id}: تعذرت قراءة نسخة الاعتماد، لم يُثبّت شيء (${error.message})`); continue; }
    const first = v ? benefitsFromVersion(c.snapshot, (v as any).snapshot) : null;
    const plan = first
      ? { v: BENEFIT_PLAN_V, origin: 'approval', pinned_at: c.approved_at, benefits: first }
      : pinBenefitPlan(c.snapshot, c.approved_at, 'rebuilt');
    const now = benefitsOf(c.snapshot);
    const diff = benefitPlanDiff(now, plan.benefits);
    const kind = benefitDiffKind(now, plan.benefits);
    if (kind === 'values') {
      const n = await confirmedAfterUpdate(c.participant_id);
      if (n == null) { failed += 1; log(`${c.participant_id}: تعذرت قراءة التحديثات أو المراجعات، لم يُثبّت شيء`); continue; }
      if (n > 0) valuesConfirmed += 1;
    }
    kinds[kind] += 1;
    if (!first) rebuilt += 1;
    if (diff.length) { changed += 1; log(`${c.participant_id}: [${kind}] ${diff.length} منفعة تختلف بين اللقطة الحالية والمعتمد الأول ${JSON.stringify(diff)}`); }
    if (dry) continue;
    const hit = must(await db.from('capstones').update({ benefit_plan: plan }).eq('participant_id', c.participant_id).eq('status', 'approved').is('benefit_plan', null).select('participant_id')) as any[] | null;
    if (hit?.length) {
      pinned += 1;
      await audit('system', null, 'capstone.benefits-pinned', 'capstones', c.participant_id, null, { origin: plan.origin, benefits: plan.benefits.length, changed: diff.length });
    }
  }
  return { candidates: rows.length, pinned, rebuilt, changed, failed, kinds, valuesConfirmed, dry };
}

// عدد مراجعات الأثر التي أكّدها الراعي بعد أول تحديث مقبول للوثيقة (null عند عطل القراءة)
async function confirmedAfterUpdate(participantId: string): Promise<number | null> {
  const u = await db.from('capstone_versions').select('created_at').eq('participant_id', participantId).eq('kind', 'update').is('outcome', null).order('version', { ascending: true }).limit(1).maybeSingle();
  if (u.error) return null;
  if (!u.data) return 0;
  const r = await db.from('capstone_updates').select('id').eq('participant_id', participantId).eq('verify_status', 'confirmed').gt('verify_at', (u.data as any).created_at);
  return r.error ? null : (r.data || []).length;
}
