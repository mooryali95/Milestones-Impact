// ════════════════════════════════════════════════════════════════
// admin.participants-export وcoord.participants-export وxp.participants-export: تنزيل بيانات المشاركين (تصور 2026-12-01)
// ════════════════════════════════════════════════════════════════
// مصدِّر واحد على الخادم: يحصر النطاق بالدور، ويحذف المجموعات غير المسموحة، ويكتب «غير متاح» في الخلية المحجوبة لمشارك
// بعينه، ويسجل سطر participants_export لكل تنزيل (من، والنطاق، والمجموعات، وعدد الصفوف، وهل شمل التواصل). الأعمدة والصلاحيات
// في participants-export.js (مصدر واحد مع الواجهات). حساب العرض خارج دائمًا (listed)، وحساب الاختبار خارج إلا باختيار المدير.
// لا يُخزَّن الملف على الخادم: الرد صفوف، والمتصفح يبني الملف.
import { freshScope, withBatchedReads } from './batch-reads.ts';
import { all, allFor, audit, db, Fail } from './core.ts';
import { cohortMemberIds } from './programs.ts';
import { isListed, isMerged, listed } from './counting.ts';
import { coordPermissions, pickCohort, PLACEMENT_COLS } from './logic.js';
import { hiddenIds, provisionalSet } from './level-view.ts';
import { stageNow } from './journey-map.js';
import { orgView } from './org-journey.js';
import { advisorSeesInitiatives, attendanceOf, chunkIdsOf, onlyIdsOf, deniedAll, statusOverMessage, exportColumns, exportFormatOf, exportPolicy, exportRows, needs, pickGroups, PEXPORT_STATUS_CONCURRENCY, PEXPORT_STATUS_MAX, readScope } from './participants-export.js';
import type { Admin } from './admin.ts';
import { displayTitles } from './profiles.ts';
import { hideSprintCount } from './sprint-veil.js';
import { PRIOR_ORG_AR } from './prior-org.js';

type Body = Record<string, any>;
export type Who = { kind: 'admin' | 'coordinator' | 'advisor'; actor: string | null; role?: string; perms?: any; orgId?: string | null; expertId?: string | null; initiatives?: boolean; initiativeCohorts?: Set<string> };

const COLS = 'id, full_name, job_title, email, phone, organization_id, organization_name, status, last_login_at, created_at, org_share_consented_at, is_test, is_demo, merged_into';

// المشاركون المرشحون: listed (لا حساب عرض أبدًا)، بالمعرّفات أو بالجهة أو الكل
async function people({ ids, orgId }: { ids: string[] | null; orgId: string | null }) {
  if (ids) {
    if (!ids.length) return [];
    return allFor(ids, () => listed(db.from('participants').select(COLS)).order('id'), 'id');
  }
  return all((f: number, t: number) => {
    let q = listed(db.from('participants').select(COLS));
    if (orgId) q = q.eq('organization_id', orgId);
    return q.order('id').range(f, t);
  });
}

// دفعات مستشار الدفعة من مصدرها الواحد (advisor.ts: cohorts.advisor_expert_id)
const advisorCohorts = (expertId: string) => import('./advisor.ts').then((m) => m.advisorCohorts(expertId));

// المصادر بقدر المجموعات المختارة: لا يُقرأ ما لن يُكتب
export async function load(ps: any[], groups: string[], admin = false, org = false, veiled: Set<string> | null = null) {
  const ids = ps.map((p) => p.id);
  const n = needs(groups);
  const out: any = { placements: [], baseline: {}, compare: {}, finals: {}, capstones: {}, journeys: {}, attendance: {}, active: {}, cohortOf: {}, initiatives: {}, trackTitles: {} };
  if (!ids.length) return out;
  const [cohorts, enr] = await Promise.all([
    db.from('cohorts').select('id, name, status, is_default, organization_id, starts_on, created_at').then((r: any) => (r.data || []) as any[]),
    allFor(ids, () => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('participant_id').order('cohort_id')).catch(() => [] as any[]),
  ]);
  const enrBy = new Map<string, any[]>();
  for (const e of enr as any[]) { if (!enrBy.has(e.participant_id)) enrBy.set(e.participant_id, []); enrBy.get(e.participant_id)!.push(e); }
  for (const p of ps) out.cohortOf[p.id] = pickCohort({ enrollments: enrBy.get(p.id) || [], cohorts, organizationId: p.organization_id || null } as any).cohort?.name || null;
  const jobs: Promise<unknown>[] = [];
  if (n.levels) jobs.push(displayTitles().then((t) => { out.trackTitles = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v?.ar || null])); }).catch(() => {}));
  if (n.levels) jobs.push(allFor(ids, () => db.from('placements').select(`participant_id, ${PLACEMENT_COLS}`).order('participant_id').order('dimension')).then((x) => { out.placements = x; }));
  // الحالة وحدها بلا مجموعة القياس: من مستواه مبدئي لا تُكتب حاله «معتمد المستوى»
  if (n.status && !n.levels) jobs.push(provisionalSet(ids).then((x) => { out.provisional = x; }));
  if (n.baseline) jobs.push((async () => {
    // counting-exempt: آخر قياس قبلي لمعرّفات مصفاة بـlisted أعلاه
    const as = await allFor(ids, () => db.from('assessments').select('id, participant_id, submitted_at, instruments!inner(kind)').eq('status', 'submitted').eq('instruments.kind', 'baseline').order('participant_id').order('submitted_at', { ascending: false }));
    const last = new Map<string, string>();
    for (const a of as as any[]) if (!last.has(a.participant_id)) last.set(a.participant_id, a.id);
    const aids = [...last.values()];
    const owner = new Map([...last].map(([pid, aid]) => [aid, pid]));
    for (let i = 0; i < aids.length; i += 200) {
      const { data } = await db.from('assessment_results').select('assessment_id, dimension, composite_pct').in('assessment_id', aids.slice(i, i + 200));
      for (const r of (data || []) as any[]) (out.baseline[owner.get(r.assessment_id)!] ||= {})[r.dimension] = r.composite_pct;
    }
  })());
  if (n.compare) jobs.push(import('./impact.ts').then((m) => m.compareFor(ids)).then((c: any) => { out.compare = c.rows || {}; }).catch((e) => { console.error('participants-export: compareFor', e); }));
  if (n.final) jobs.push(Promise.all([
    allFor(ids, () => db.from('final_evaluations').select('participant_id, score, decision, status, updated_at').order('participant_id').order('updated_at', { ascending: false })),
    allFor(ids, () => db.from('capstones').select('participant_id, score').order('participant_id')),
  ]).then(([fs, cs]) => {
    for (const f of fs as any[]) { const o = out.finals[f.participant_id]; if (!o || (o.status !== 'approved' && f.status === 'approved')) out.finals[f.participant_id] = f; }
    for (const c of cs as any[]) out.capstones[c.participant_id] = c;
  }));
  if (n.status) jobs.push((async () => {
    const [{ journeyFor, passTallyMany }, { lastActiveFor }] = await Promise.all([import('./participant.ts'), import('./admin.ts')]);
    out.active = await lastActiveFor(ps);
    // الحضور من مصدره الواحد (workshopStatus عبر journeyFor): أيام التدريب حين تُعد بالأيام، وإلا الورش الإلزامية، count من total
    const queue = [...ps];
    const js: Record<string, any> = {};
    // قراءات الرحلات مجمّعة لكل من في الملف (batch-reads.ts، كلوحة الجهة): عددها بأشكال القراءة لا بعدد الصفوف (ب3)
    await withBatchedReads(ids, () => Promise.all(Array.from({ length: PEXPORT_STATUS_CONCURRENCY }, async () => {
      for (let p = queue.shift(); p; p = queue.shift()) {
        const j: any = await journeyFor(p, { lite: true }).catch(() => freshScope(() => journeyFor(p, { lite: true }))).catch(() => null);
        if (!j) continue;
        js[p.id] = j;
        // الجهة: المرحلة والنسبة والحضور بمحطاتها (orgView)، فلا يكشف عدد أيام الحضور ولا النسبة مستوى الموظف
        const v: any = org ? orgView(j, { joined: p.is_demo ? null : p.joined_at || p.created_at || null }) : null;
        // ومن لم يُقرأ دليل مستواه: موضعه وحضوره فيما فُتح له وحده، فورش ما بعده تقول عدد سبرنتاته
        const veil = !v && veiled?.has(p.id) ? hideSprintCount(j.journey) : null;
        out.journeys[p.id] = { stage: v ? v.stage : veil ? veil.now.stage : stageNow(j.journey || []).stage, progress: (v ? v.progress : j.progress) ?? null, pass: null };
        out.attendance[p.id] = attendanceOf(v ? v.attended : veil ? veil.journey : j.journey || []);
      }
    })));
    // شروط الشهادة من passChecklist نفسها التي يراها المشارك (توحيد التقدم، المرحلة 5)، بقراءات مجمّعة لا لكل صف
    const pass = await passTallyMany(ps, js).catch(() => ({} as Record<string, string | null>));
    for (const id of Object.keys(out.journeys)) out.journeys[id].pass = pass[id] ?? null;
  })());
  // أعمدة المبادرة من مصدرها الواحد (initiativeStatusFor في capstone.ts، كقائمة الإدارة)
  if (n.initiative) jobs.push(import('./capstone.ts').then((m) => m.initiativeStatusFor(ids, { admin })).then((x) => { out.initiatives = x; }));
  await Promise.all(jobs);
  return out;
}

const cohortVis = (id: string) => import('./visibility.ts').then((m) => m.visibilityOfCohort(id));
const orgVis = (id: string | null) => import('./visibility.ts').then((m) => m.visibilityOfOrg(id));
const hiddenCards = (ids: string[]) => import('./capstone.ts').then((m) => m.hiddenOrgCards(ids));
// من لا يرى القارئ مستواه قبل أن يحفظ قراءة دليله (level-proofs.ts)
const DEPS = { levelHidden: hiddenIds, members: cohortMemberIds, people, advisorCohorts, cohortVis, orgVis, load, audit, hiddenCards, priorOrg: (ids: string[]) => import('./prior-org.ts').then((m) => m.priorOrgOf(ids)) };

// دفعات المستشار في النطاق المطلوب التي منحته الإدارة فيها «المبادرات» (advisorSeesInitiatives)
async function advisorInitiativeCohorts(who: Who, b: Body, deps: any): Promise<Set<string>> {
  if (who.kind !== 'advisor' || !who.expertId) return new Set();
  const s: any = readScope(b);
  const own = ((await deps.advisorCohorts(who.expertId)) || []).filter((c: any) => s.scope !== 'cohort' || c.id === s.id);
  const vis = deps.cohortVis || (async () => ({}));
  const ok = await Promise.all(own.map(async (c: any) => advisorSeesInitiatives(await vis(c.id).catch(() => ({}))) ? c.id : null));
  return new Set(ok.filter(Boolean) as string[]);
}

// النطاق بعد حصره بالدور: { ids | orgId, target } أو رفض
async function resolve(who: Who, b: Body, deps: any) {
  const s: any = readScope(b);
  if (s.error) throw new Fail(s.error, 400);
  const within = (ids: string[], allow: Set<string>) => ids.filter((id) => allow.has(id));
  if (who.kind === 'admin') {
    if (s.scope === 'organization') return { orgId: s.id, ids: null, target: ['organizations', s.id] };
    if (s.scope === 'cohort') {
      const m = await deps.members(s.id);
      if (!m) throw new Fail('الدفعة غير موجودة', 404);
      return { ids: m.ids, orgId: null, target: ['cohorts', s.id] };
    }
    if (s.ids) return { ids: s.ids, orgId: null, target: ['participants', null] };
    return { ids: null, orgId: null, target: ['participants', null] };
  }
  if (who.kind === 'coordinator') {
    if (!who.orgId) throw new Fail('حسابك غير مرتبط بجهة', 403);
    if (s.scope === 'organization' && s.id !== who.orgId) throw new Fail('هذه الجهة ليست جهتك', 403);
    // تضييق اختياري بدفعة، والحصر في الجهة يبقى بعد التضييق (orgId)
    if (s.scope === 'cohort') {
      const m = await deps.members(s.id);
      if (!m) throw new Fail('الدفعة غير موجودة', 404);
      if (m.cohort?.organization_id && m.cohort.organization_id !== who.orgId) throw new Fail('هذه الدفعة ليست من جهتك', 403);
      return { ids: m.ids, orgId: who.orgId, target: ['cohorts', s.id] };
    }
    return { ids: s.ids || null, orgId: who.orgId, target: ['organizations', who.orgId] };
  }
  if (who.kind === 'advisor') {
    if (!who.expertId) throw new Fail('غير مصرح', 403);
    const own = await deps.advisorCohorts(who.expertId);
    if (!own.length) throw new Fail('لست مستشار دفعة', 403);
    if (s.scope === 'organization') throw new Fail('نطاقك دفعاتك وحدها', 403);
    if (s.scope === 'cohort' && !own.some((c: any) => c.id === s.id)) throw new Fail('هذه الدفعة ليست من دفعاتك', 403);
    const cohortIds = s.scope === 'cohort' ? [s.id] : own.map((c: any) => c.id);
    const members = new Set<string>();
    for (const id of cohortIds) for (const pid of ((await deps.members(id))?.ids || [])) members.add(pid);
    if (s.ids && !within(s.ids, members).length) throw new Fail('المختارون ليسوا من دفعاتك', 403);
    // المبادرة لمشاركي الدفعات الممنوحة وحدها، ولو شمل النطاق دفعة غير ممنوحة
    const granted = new Set<string>();
    for (const id of cohortIds) if (who.initiativeCohorts?.has(id)) for (const pid of ((await deps.members(id))?.ids || [])) granted.add(pid);
    return { granted, ids: s.ids ? within(s.ids, members) : [...members], orgId: null, target: s.scope === 'cohort' ? ['cohorts', s.id] : ['cohorts', null] };
  }
  throw new Fail('غير مصرح', 403);
}

export type ActorType = 'admin' | 'participant' | 'system' | 'coordinator';
export const auditActor = (k: Who['kind']): ActorType => (k === 'advisor' ? 'system' : k);

export async function participantsExport(who: Who, b: Body, deps: any = DEPS) {
  if (who.kind === 'advisor') {
    const ic = await advisorInitiativeCohorts(who, b, deps);
    who = { ...who, initiatives: ic.size > 0, initiativeCohorts: ic };
  }
  const policy = exportPolicy(who);
  const groups = pickGroups(b.groups, policy.groups);
  // طلب مجموعات كلها خارج الصلاحية يُرفض صراحة، لا يُستبدل بالافتراضي بصمت
  const denied = deniedAll(b.groups, policy.groups);
  if (denied) throw new Fail(denied, 403, 'forbidden');
  if (!groups.length) throw new Fail('لا بيانات مسموحة لك في هذا التنزيل', 403);
  const asked: string[] = Array.isArray(b.groups) ? b.groups.map(String) : [];
  const r = await resolve(who, b, deps);
  let ps: any[] = await deps.people({ ids: r.ids, orgId: r.orgId });
  // حساب الاختبار خارج إلا باختيار المدير الصريح، وحساب العرض خارج دائمًا (listed في القراءة، وهنا احتياطًا)
  const withTest = who.kind === 'admin' && b.with_test === true;
  // والحساب المدموج في غيره (merged_into) خارج نطاق الجهة ولغير المدير (قاعدة الجهة isOrgVisible): الشخص صف واحد في تنزيل جهته.
  // والدفعة تُحصر قبل هنا بأعضائها (cohortMemberIds) فلا مدموج فيها. وقائمة المدير الكاملة تبقيه كما في القوائم التشغيلية
  const noMerged = who.kind !== 'admin' || !!r.orgId;
  ps = ps.filter((p: any) => isListed(p) && (withTest || !p.is_test) && !(noMerged && isMerged(p)) && (!r.orgId || p.organization_id === r.orgId))
    .sort((a: any, c: any) => String(a.full_name || '').localeCompare(String(c.full_name || ''), 'ar'));
  // جزء من تنزيل على أجزاء (fetchExport): يضيّق النطاق المحصور أعلاه بمعرّفاته ولا يوسّعه، والمعاينة للنطاق كله
  // «المعروضون على الشاشة» (only_ids): يضيّق في المعاينة والتنزيل معًا، فالعدد والأجزاء للمعروضين وحدهم
  const only = onlyIdsOf(b);
  if (only) ps = ps.filter((p: any) => only.has(p.id));
  const chunk = b.preview === true ? null : chunkIdsOf(b);
  if (chunk) ps = ps.filter((p: any) => chunk.has(p.id));
  // الحالة تقرأ رحلة كل مشارك: سقف للنطاق كما في رحلة الدفعة (adminCohortJourney)
  const over = (groups.includes('status') || groups.includes('initiative')) && ps.length > PEXPORT_STATUS_MAX;
  // المعاينة: عدد الصفوف وحده بلا قراءة مصادر ولا تسجيل
  // وفوق الحد تعيد المعرّفات بترتيب الملف ليُطلب النطاق على أجزاء (fetchExport): هم من يحق له تنزيلهم أصلًا، بلا بيانات سواهم
  if (b.preview === true) return { success: true, preview: true, count: ps.length, groups, over, limit: PEXPORT_STATUS_MAX, ...(over ? { ids: ps.map((p: any) => p.id) } : {}) };
  if (over) throw new Fail(statusOverMessage(), 413, 'too_many');
  const columns = exportColumns(groups, policy);
  // المستشار قد يقرأ الدليل: مسار ومستوى من لم تُحفظ قراءته لا يصلان ملفه، ولا اسم سبرنت لم يُفتح له
  const veiled = who.kind === 'advisor' && deps.levelHidden && (groups.includes('levels') || groups.includes('status')) ? await deps.levelHidden(ps.map((p: any) => p.id)) : null;
  const data = await deps.load(ps, groups, who.kind === 'admin', who.kind === 'coordinator', veiled);
  if (who.kind === 'advisor' && data?.initiatives) {
    const g: Set<string> = (r as any).granted || new Set();
    data.initiatives = Object.fromEntries(Object.entries(data.initiatives).filter(([pid]) => g.has(pid)));
  }
  if (veiled && groups.includes('levels')) data.levelHidden = veiled;
  // اسم مبادرة من بطاقة لم تُرسل لا يصل الجهة (coord_drafts، قرار المالك 2026-12-21)، وتبقى حالتها
  if (who.kind === 'coordinator' && data?.initiatives) {
    const named = Object.entries(data.initiatives as Record<string, any>).filter(([, x]) => x?.initiative).map(([id]) => id);
    const hidden: Set<string> = named.length ? await deps.hiddenCards(named) : new Set();
    for (const id of hidden) data.initiatives[id] = { ...data.initiatives[id], initiative: null };
    // وما بدأ في جهة سابقة: «أُنجز سابقًا» لما اعتُمد فيها، ومرحلته وحدها لما يكمله هنا، بلا اسم ولا اكتمال ولا جاهزية
    const prior: Map<string, { done: boolean }> = deps.priorOrg ? await deps.priorOrg(Object.keys(data.initiatives)) : new Map();
    for (const [id, x] of prior) if (data.initiatives[id]) {
      data.initiatives[id] = { ...data.initiatives[id], initiative: null, doc_done: null, completion: null, readiness: null, completeness: null, fully_complete: false, ...(x.done ? { doc_stage: PRIOR_ORG_AR.done, card_state: null } : {}) };
    }
  }
  const rows = exportRows({ ...data, people: ps }, columns, policy);
  const contact = groups.includes('contact');
  const format = exportFormatOf(b.format);
  // actor_type مقيد في القاعدة بـadmin|participant|system|coordinator: المستشار يُسجَّل system ببريده ودوره في التفاصيل (كما experts.ts)
  await deps.audit(auditActor(who.kind), who.actor, 'participants_export', r.target[0], r.target[1], null, {
    as: who.kind, scope: readScope(b).scope, organization_id: r.orgId, groups, rows: rows.length, contact, format, ...(only ? { filtered: true } : {}), ...(withTest ? { with_test: true } : {}),
    // جزء من تنزيل على أجزاء («2/3»)، نص للعرض في السجل وحده
    ...(typeof b.part === 'string' && /^\d{1,3}\/\d{1,3}$/.test(b.part) ? { part: b.part } : {}),
    // اسم النطاق كما رآه صاحب التنزيل (الجهة أو الدفعة أو المحدد)، نص للعرض في السجل وحده لا يُبنى عليه حصر
    ...(typeof b.scope_name === 'string' && b.scope_name.trim() ? { scope_name: b.scope_name.trim().slice(0, 120) } : {}),
  });
  return { success: true, groups, withheld: asked.filter((k) => !policy.groups.includes(k)), columns, rows };
}

export function adminParticipantsExport(a: Admin, b: Body) {
  return participantsExport({ kind: 'admin', actor: a.email, role: a.role }, b);
}

// المنسق: القائمة والتصدير شرطان (كما في لوحة الجهة)، والتواصل والمستوى بصلاحيتيهما، والمستوى بموافقة المشارك.
// ومجموعة «المبادرة» بإذن الحساب وبمفتاح رؤية الجهة coord_initiatives معًا، كما تُحجب المبادرات في اللوحة والتحميل
export async function coordParticipantsExport(c: any, b: Body, deps: any = DEPS) {
  const perms = coordPermissions(c.permissions, c.template);
  if (!perms.list || !perms.export) throw new Fail('صلاحيتك لا تشمل تنزيل قائمة المشاركين', 403, 'forbidden');
  const vis = perms.initiatives ? await deps.orgVis(c.organization_id || null) : null;
  const seen = { ...perms, initiatives: perms.initiatives && vis?.coord_initiatives !== false };
  return participantsExport({ kind: 'coordinator', actor: c.email || null, orgId: c.organization_id || null, perms: seen }, b, deps);
}

// مستشار الدفعة (مسؤولها، قرار المالك 2026-12-01): دفعاته وحدها، المستوى والحالة
export function advisorParticipantsExport(e: any, b: Body) {
  return participantsExport({ kind: 'advisor', actor: e.email || null, expertId: e.id || null }, b);
}
