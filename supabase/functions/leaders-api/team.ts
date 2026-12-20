// ════════════════════════════════════════════════════════════════
// فريق الدفعة والجهة: نقطة واحدة للمستشار والفريق وخبراء المجموعات
// ════════════════════════════════════════════════════════════════
// تصور ربط الخبراء والمجموعات بالجهة v1، الخيار ج، باعتماد المالك 2026-11-11 (المرحلتان 1 و2، بلا ترحيل).
// الدفعة نقطة الربط الوحيدة. لا جدول جديد ولا مصدر رابع: يُقرأ ويُكتب في المصادر القائمة نفسها
//   cohorts.advisor_expert_id        المستشار الأساسي (مصدر الصلاحية: advisor.ts)
//   cohort_experts                   فريق الدفعة (يُعرض على مشاركيها أولًا). team_role (فرق الخبراء، المرحلة 1): عضو اطلاع،
//                                    أو نائب يقرّر حيث يقرّر قائد الدفعة بعد اعتماده. الاطلاع للدفعات المفعّلة وحدها (team_enabled)
//   cohort_groups.advisor_expert_id  خبير المجموعة (الأخص يغلب)
// «فريق الجهة» عرض مجمّع لفرق دفعاتها، لا تكليف على مستوى الجهة.
// الحمل تنبيه لا منع (قرار المالك): capacityOf نفسه الذي يُخرج الممتلئ من الترشيح الآلي.
// دور التكليف وتواريخه وقبول الخبير في المرحلة 3 بترحيلها؛ هنا الدور من أدوار ملفه، والمدة مدة الدفعة. ودور الفريق
// (team_role) يُكتب هنا وحده (teamAdd وteamSetRole وdeputyApprove).
import { type AssignmentMail, audit, db, Fail, must, ORG_COLS_NO_LOGO, sendMail, teamAssignedMail } from './core.ts';
import { cohortMembers } from './programs.ts';
import { adminSave as expertCreate } from './experts.ts';
import { firstName } from './hall.js';
import { assignmentScopeAr, capacityOf, effectiveAdvisorId, lastAdvisorWarning, cohortPeriodAr, coordTeamView, expertAssignments, journeyApproved, canAdvise, pickCohort, servedBy, tallyOnce, TEAM_MAX, TEAM_ROLES, TEAM_SCOPES, teamCoverage, teamRows } from './logic.js';
import { missingColumn } from './missing-column.ts';
import { groupCols } from './coaching-groups.ts';
import { EXPERT_ROLE_AR, expertRoleAr as roleAr, SUPERVISOR_ALSO_JUDGE_AR } from './labels.js';
import { isCounted } from './counting.ts';
import { cohortPolicyOf, finalConfig, MIN_EVALUATIONS_MAX, POLICY_SEPARATION, POLICY_SIGNERS } from './final.js';
import { fallbackAdvisorId } from './fallback-advisor.ts';

type Body = Record<string, any>;
type Admin = import('./admin.ts').Admin;

const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/.test(String(v || ''));
// committees مع roles: الحارس journeyApproved يقرأ الأدوار، والعرض يميّز من يخدم أيضًا في اللجان
const EXPERT_COLS = 'id, full_name, title, status, roles, dimensions, levels, weekly_hours, committees';

// حمل كل خبير: ساعاته (طلبات قائمة وجلسات قادمة، بالقاعدة نفسها في الترشيح)، وعدد الدفعات غير المغلقة التي يحمل فيها تكليفًا
async function loads() {
  const now = new Date().toISOString();
  const [reqs, upcoming, open, team, groups] = await Promise.all([
    db.from('expert_requests').select('expert_id').in('status', ['offered', 'accepted']).not('expert_id', 'is', null),
    // group-once: tallyOnce
    db.from('coaching_sessions').select(await groupCols('expert_id')).eq('status', 'booked').gte('starts_at', now).not('expert_id', 'is', null),
    db.from('cohorts').select('id, advisor_expert_id').neq('status', 'closed'),
    db.from('cohort_experts').select('cohort_id, expert_id'),
    db.from('cohort_groups').select('cohort_id, advisor_expert_id').not('advisor_expert_id', 'is', null),
  ]);
  const msg = 'تعذّر قراءة حمل الخبراء الآن، حاول بعد قليل';
  const tally = (rows: any[]) => { const m: Record<string, number> = {}; for (const x of rows || []) m[x.expert_id] = (m[x.expert_id] || 0) + 1; return m; };
  // الجلسات القادمة بالكيان: الجماعية مرة واحدة في حِمل الخبير (tallyOnce)
  const r = tally(must(reqs, msg) as any[]), u = tallyOnce(must(upcoming, msg) as any[]) as Record<string, number>;
  const live = new Set(((must(open, msg) as any[]) || []).map((c) => c.id));
  const cohortsOf: Record<string, Set<string>> = {};
  const add = (e: string | null, c: string) => { if (e && live.has(c)) (cohortsOf[e] ||= new Set()).add(c); };
  for (const c of (must(open, msg) as any[]) || []) add(c.advisor_expert_id, c.id);
  for (const t of (must(team, msg) as any[]) || []) add(t.expert_id, t.cohort_id);
  for (const g of (must(groups, msg) as any[]) || []) add(g.advisor_expert_id, g.cohort_id);
  return (e: any) => {
    const cap = capacityOf({ weekly_hours: e.weekly_hours, load: { requests: r[e.id] || 0, upcoming: u[e.id] || 0 } });
    return { ...cap, cohorts: cohortsOf[e.id]?.size || 0 };
  };
}

async function cohortById(id: unknown) {
  const c = must(await db.from('cohorts').select('*').eq('id', String(id || '')).maybeSingle(), 'تعذّر قراءة الدفعة الآن');
  if (!c) throw new Fail('الدفعة غير موجودة', 404);
  return c as any;
}

// كل ما يلزم لفريق دفعة واحدة، مقروءًا مرة: أعضاؤها بمجموعاتهم، والمجموعات، وصفوف الفريق
// أعمدة الأدوار (ترحيل 20261205130000). قبله تُقرأ الأعمدة القديمة وحدها، وكل عضو عضو اطلاع (ready:false)
const ROLE_COLS = 'expert_id, added_by, created_at, team_role, deputy_assigned_by, deputy_approved_by, deputy_approved_at, role_changed_at';
async function teamOf(cohortId: string, msg: string): Promise<{ rows: any[]; ready: boolean }> {
  const r: any = await db.from('cohort_experts').select(ROLE_COLS).eq('cohort_id', cohortId);
  if (!r.error) return { rows: r.data || [], ready: true };
  if (!missingColumn(r.error)) throw new Fail(msg, 503, 'busy');
  const old = must(await db.from('cohort_experts').select('expert_id, added_by, created_at').eq('cohort_id', cohortId), msg) as any[];
  return { rows: (old || []).map((x) => ({ ...x, team_role: 'reviewer' })), ready: false };
}
async function cohortState(c: any) {
  const msg = 'تعذّر قراءة فريق الدفعة الآن، حاول بعد قليل';
  const [members, groups, links, team] = await Promise.all([
    cohortMembers(c),
    db.from('cohort_groups').select('*').eq('cohort_id', c.id).order('sort').then((r: any) => must(r, msg) as any[]),
    db.from('cohort_group_members').select('participant_id, group_id').eq('cohort_id', c.id).then((r: any) => must(r, msg) as any[]),
    teamOf(c.id, msg),
  ]);
  const gOf = new Map((links || []).map((l: any) => [l.participant_id, l.group_id]));
  return { members: members.map((m: any) => ({ ...m, group_id: gOf.get(m.id) || null })), groups: groups || [], team: team.rows || [], rolesReady: team.ready };
}

// ── الإدارة: تبويب «الفريق» في الدفعة ──
export async function cohortTeam(b: Body, a?: Admin) {
  const c = await cohortById(b.cohort_id);
  const [st, experts, loadOf, org, fb] = await Promise.all([
    cohortState(c),
    db.from('experts').select(EXPERT_COLS).order('full_name').then((r: any) => must(r, 'تعذّر قراءة الخبراء الآن') as any[]),
    loads(),
    c.organization_id ? db.from('organizations').select('name').eq('id', c.organization_id).maybeSingle().then((r: any) => r.data) : Promise.resolve(null),
    fallbackAdvisorId().catch(() => null),
  ]);
  const byId = new Map((experts || []).map((e: any) => [e.id, e]));
  const approved = (experts || []).filter(journeyApproved).map((e: any) => e.id);
  const served = servedBy(c, st.members, st.groups, approved);
  const rows = teamRows(c, st.team, st.groups).filter((r) => byId.has(r.expert_id));
  const inTeam = new Set(rows.map((r) => r.expert_id));
  // فرق الخبراء (المرحلة 1): من يقرّر لمن ومن يطّلع، أعداد لا أسماء. النائب المعتمد يقرّر حيث يقرّر قائد الدفعة،
  // والاطلاع لكل الفريق على كل مشاركي الدفعة حين تُفعَّل (وإلا يرى كل منهم من يقرّر لهم وحدهم)
  const open = !!c.team_enabled && c.status !== 'closed' && !c.is_default;
  const raw = new Map(st.team.map((t: any) => [t.expert_id, t]));
  const dep = st.team.find((t: any) => t.team_role === 'deputy') || null;
  const leadOk = !!c.advisor_expert_id && approved.includes(c.advisor_expert_id);
  const decidesFor = (r: any) => {
    // النائب يقرّر حين تُفتح الدفعة وحدها (roleFor في logic.js): قبل التفعيل أو بعد الإغلاق أو في المفتوحة لا قرار له
    if (r.display_role === 'deputy') return open && r.deputy_approved_at && leadOk && approved.includes(r.expert_id) ? served[c.advisor_expert_id] || 0 : 0;
    return served[r.expert_id] || 0;
  };
  const writer = a ? (await import('./admin.ts')).canWrite(a) : false;
  // فصل الواجبات للواجهة (المرجع deputyApprove): هل المدير الحالي هو النائب أو المُسنِد أو القائد؟ قيمة منطقية لا بريد
  let conflict = false;
  if (writer && dep && a?.email) {
    const ids = [dep.expert_id, c.advisor_expert_id].filter(Boolean);
    const ppl = ((await db.from('experts').select('id, email').in('id', ids)).data || []) as any[];
    const me = lowerTrim(a.email);
    conflict = me === lowerTrim(dep.deputy_assigned_by) || ppl.some((x) => lowerTrim(x.email) === me);
  }
  const view = (e: any) => ({ id: e.id, full_name: e.full_name, title: e.title || null, status: e.status, roles: e.roles || [], dimensions: e.dimensions || [], levels: e.levels || [], load: loadOf(e) });
  return {
    success: true, team_max: TEAM_MAX,
    cohort: { id: c.id, name: c.name, status: c.status, starts_on: c.starts_on || null, ends_on: c.ends_on || null, organization_id: c.organization_id || null, org_name: org?.name || null,
      advisor_expert_id: c.advisor_expert_id || null, is_default: !!c.is_default,
      team_enabled: !!c.team_enabled, roles_ready: st.rolesReady, deputy: dep ? { expert_id: dep.expert_id, approved: !!dep.deputy_approved_at } : null,
      approval: await approvalView(c) },
    rows: rows.map((r) => ({ ...r, expert: view(byId.get(r.expert_id)), serves_here: served[r.expert_id] || 0,
      decides_for: decidesFor(r), sees: open ? st.members.length : decidesFor(r),
      // قبل التفعيل: ما سيراه بعده، ليعرف المدير حجم التغيير
      // الدفعة المغلقة لا تعطي اطلاعًا أصلًا، فلا يُعرض لها حجم لن يقع
      ...(open || c.is_default || c.status === 'closed' ? {} : { would_see: st.members.length }),
      // من أسند الدور ومن اعتمده: بريد، للمحرر وحده
      ...(writer && raw.get(r.expert_id)?.team_role === 'deputy' ? { deputy_assigned_by: raw.get(r.expert_id).deputy_assigned_by || null, deputy_approved_by: raw.get(r.expert_id).deputy_approved_by || null, approver_conflict: conflict } : {}) })),
    groups: st.groups.map((g: any) => ({ id: g.id, name: g.name, advisor_expert_id: g.advisor_expert_id || null, count: st.members.filter((m: any) => m.group_id === g.id).length })),
    coverage: teamCoverage(c, st.members, st.groups, approved, fb),
    fallback: fallbackView(fb, byId, approved),
    // للبحث في «أضف إلى الفريق»: خبراء الرحلة المعتمدون (journeyApproved)، ومن في الفريق معلَّم
    experts: (experts || []).filter(journeyApproved).map((e: any) => ({ ...view(e), in_team: inTeam.has(e.id) })),
  };
}

// ── الإدارة: قسم «الفريق والمجموعات» في صفحة الجهة: ملخص لكل دفعة من دفعاتها ──
export async function orgTeam(b: Body) {
  if (!isUuid(b.organization_id)) throw new Fail('الجهة غير معروفة', 400);
  const msg = 'تعذّر قراءة فريق الجهة الآن، حاول بعد قليل';
  const cohorts = must(await db.from('cohorts').select('*').eq('organization_id', b.organization_id).order('created_at', { ascending: false }), msg) as any[];
  const org = (await db.from('organizations').select(ORG_COLS_NO_LOGO).eq('id', b.organization_id).maybeSingle()).data as any;
  const experts = must(await db.from('experts').select(EXPERT_COLS), msg) as any[];
  const fb = await fallbackAdvisorId().catch(() => null);
  // من يصلح مستشارًا افتراضيًا للجهة: خبراء الرحلة المعتمدون، والمشرف العام منهم (م4)، ولو لم تكن للجهة دفعة بعد (يُحفظ افتراضيًا لدفعاتها)
  const pickable = (experts || []).filter(canAdvise).map((e: any) => ({ id: e.id, full_name: e.full_name, roles: e.roles || [] }));
  const dfltOf = (e: any) => (e ? { id: e.id, full_name: e.full_name, status: e.status } : null);
  const dfltId = org?.default_advisor_expert_id || null;
  if (!cohorts?.length) return { success: true, cohorts: [], default_advisor_id: dfltId, default_advisor: dfltOf(dfltId ? (experts || []).find((e: any) => e.id === dfltId) : null), experts: pickable };
  const byId = new Map((experts || []).map((e: any) => [e.id, e]));
  const approved = (experts || []).filter(journeyApproved).map((e: any) => e.id);
  const out = [];
  for (const c of cohorts) {
    const st = await cohortState(c);
    const rows = teamRows(c, st.team, st.groups).filter((r) => byId.has(r.expert_id));
    const roles: Record<string, number> = {};
    for (const r of rows) for (const k of byId.get(r.expert_id).roles || []) roles[k] = (roles[k] || 0) + 1;
    const adv = c.advisor_expert_id ? byId.get(c.advisor_expert_id) : null;
    out.push({
      id: c.id, name: c.name, status: c.status, starts_on: c.starts_on || null, ends_on: c.ends_on || null,
      advisor: adv ? { id: adv.id, full_name: adv.full_name, status: adv.status } : null,
      team: rows.length, roles, not_approved: rows.filter((r) => !journeyApproved(byId.get(r.expert_id))).length,
      coverage: teamCoverage(c, st.members, st.groups, approved, fb),
    });
  }
  return { success: true, cohorts: out, fallback: fallbackView(fb, byId, approved),
    default_advisor_id: dfltId, default_advisor: dfltOf(dfltId ? byId.get(dfltId) : null),
    experts: pickable };
}

// المشرف الافتراضي كما تعرضه شارة التغطية: اسمه وهل هو معتمد الآن (فإن لم يكن فلا يغطي أحدًا)
function fallbackView(fb: string | null, byId: Map<string, any>, approved: string[]) {
  if (!fb) return null;
  const e = byId.get(fb);
  return { id: fb, full_name: e?.full_name || null, approved: approved.includes(fb) };
}

// المشرف العام محكّمًا صريحًا مسموح (قرار المالك 2026-11-30، م4): سطر إعلامي عند الحفظ بدل الرفض. سبب الإحالة يُشتق
// من مستوى advisorSource (referralReason) فلا يُعد من يحكّمهم صراحة محالين إليه. تعذّر القراءة لا يوقف الحفظ: السطر إعلامي وحده
async function fallbackInfo(expertId: string): Promise<string> {
  const fb = await fallbackAdvisorId().catch(() => null);
  return fb && fb === expertId ? SUPERVISOR_ALSO_JUDGE_AR : '';
}

// ── الإدارة: «أضف إلى الفريق»: خبير معتمد بالبحث، أو شخص جديد يُدعى ويُضاف في خطوة واحدة ──
// النطاق: الفريق، أو خبير مجموعة بعينها، أو المستشار الأساسي. والعضوية في الفريق تُضمن في الحالات الثلاث
export async function teamAdd(a: Admin, b: Body) {
  const c = await cohortById(b.cohort_id);
  if (c.is_default) throw new Fail('الدفعة المفتوحة بلا فريق خاص؛ يُرشَّح لمشاركيها من الشبكة كلها');
  const role = String(b.role || '');
  if (!(EXPERT_ROLE_AR as Record<string, unknown>)[role]) throw new Fail('اختر دور الخبير في هذه الدفعة');
  const scope = TEAM_SCOPES.includes(b.scope) ? String(b.scope) : 'cohort';
  // دور الفريق (المرحلة 1) مع نطاق الفريق وحده، وغير الحقل role (التخصص من ملفه)
  const teamRole = b.team_role == null || b.team_role === '' ? null : String(b.team_role);
  if (teamRole && !TEAM_ROLES.includes(teamRole)) throw new Fail('دور غير معروف في الفريق', 400, 'bad_role');
  if (teamRole && scope !== 'cohort') throw new Fail('دور الفريق يُحدَّد عند الإضافة إلى الفريق وحدها', 400, 'bad_role');
  let group: any = null;
  if (scope === 'group') {
    if (!isUuid(b.group_id)) throw new Fail('اختر المجموعة');
    group = must(await db.from('cohort_groups').select('id, name, advisor_expert_id').eq('id', b.group_id).eq('cohort_id', c.id).maybeSingle());
    if (!group) throw new Fail('المجموعة لا تخص هذه الدفعة');
  }
  const current = (must(await db.from('cohort_experts').select('expert_id').eq('cohort_id', c.id)) as any[]) || [];
  const invite = b.invite && typeof b.invite === 'object' ? b.invite : null;
  let e: any;
  let info = '';
  if (invite) {
    // المدعو لم يُعتمد بعد، فلا يحمل صلاحية: يدخل الفريق، ويُعيَّن مستشارًا أو خبير مجموعة بعد اعتماد ملفه
    if (scope !== 'cohort') throw new Fail('المدعو الجديد يُضاف إلى الفريق أولًا، ويُعيَّن مستشارًا أو خبير مجموعة بعد اعتماد ملفه');
    if (current.length >= TEAM_MAX) throw new Fail(`فريق الدفعة ${TEAM_MAX} خبيرًا على الأكثر`);
    const extra = Array.isArray(invite.roles) ? invite.roles.map(String) : [];
    // دوره في الدفعة أول أدوار ملفه، والدعوة رسالة واحدة تجمع الدعوة والتكليف
    const r: any = await expertCreate(a, { full_name: invite.full_name, email: invite.email, title: invite.title, roles: [...new Set([role, ...extra])], send_invite: true },
      { assignment: await mailOf(c, role, { advisor: false, groups: [] }) });
    e = r.expert;
  } else {
    if (!isUuid(b.expert_id)) throw new Fail('اختر الخبير، أو ادعُ شخصًا جديدًا ببريده');
    e = must(await db.from('experts').select(EXPERT_COLS + ', email').eq('id', b.expert_id).maybeSingle());
    if (!e) throw new Fail('الخبير غير موجود', 404);
    if (!journeyApproved(e)) throw new Fail((e.roles || []).length ? `${e.full_name} لم يُعتمد بعد. اعتمد ملفه من «الخبراء» ثم أضفه` : `${e.full_name} عضو لجنة لا يخدم في الرحلة. أضف له دورًا من «الخبراء» أولًا`);
    if (!(e.roles || []).includes(role)) throw new Fail(`ليس في ملف ${e.full_name} دور «${roleAr(role)}». اختر من أدواره، أو أضف الدور إلى ملفه من «الخبراء»`);
    if (!current.some((x) => x.expert_id === e.id) && current.length >= TEAM_MAX) throw new Fail(`فريق الدفعة ${TEAM_MAX} خبيرًا على الأكثر`);
    if (scope === 'advisor' || scope === 'group') info = await fallbackInfo(e.id);
  }
  // النائب: الفحص قبل أي كتابة. قبل الترحيل migration_pending، والقائد وخبير المجموعة لا يكونان نائبًا، ونائب واحد للدفعة
  let before: any = null;
  let replaced: any = null;
  if (teamRole === 'deputy' && !invite) {
    const { row, ready } = await memberRow(c.id, e.id);
    if (!ready) throw pending();
    before = row ? { ...row } : null;
    const block = await deputyBlock(c, e.id);
    if (block) throw new Fail(BLOCK_AR[block], 409, block);
    const { row: dep } = await deputyOf(c.id);
    if (dep && dep.expert_id !== e.id) {
      // replace_current: استبدال النائب في الطلب نفسه (كما في teamSetRole)، فلا تبقى إضافة نصفية بطلبين
      if (b.replace_current !== true) throw new Fail('للدفعة نائب قائم. اجعله عضو اطلاع أولًا، أو استبدله', 409, 'deputy_exists', { current: { expert_id: dep.expert_id, approved: !!dep.deputy_approved_at } });
      replaced = dep;
    }
  } else if (teamRole === 'deputy') throw new Fail('المدعو الجديد يُضاف عضو اطلاع، ويُجعل نائبًا بعد اعتماد ملفه', 400, 'bad_role');
  else if (teamRole === 'reviewer') {
    const { row, ready } = await memberRow(c.id, e.id);
    before = ready && row ? { ...row } : null;
  }
  // الإدراج لا يمس added_by ولا created_at لصف قائم (ignoreDuplicates)، والدور بتحديث صريح لأعمدته وحدها إن تغيّر
  must(await db.from('cohort_experts').upsert({ cohort_id: c.id, expert_id: e.id, added_by: a.email }, { onConflict: 'cohort_id,expert_id', ignoreDuplicates: true }), 'تعذّر الإضافة إلى الفريق');
  const now = new Date().toISOString();
  if (teamRole === 'deputy' && before?.team_role !== 'deputy') {
    if (replaced) await writeRole(a, c, replaced, 'reviewer', 'role_changed');
    try { await writeRole(a, c, before || { expert_id: e.id, team_role: 'reviewer' }, 'deputy'); } catch (err) {
      if (replaced) await restoreDeputy(c.id, replaced);
      throw err;
    }
  }
  if (teamRole === 'reviewer' && before?.team_role === 'deputy') await writeRole(a, c, before, 'reviewer');
  // آثار تغيير القائد أو خبير المجموعة على النائب بعد نجاح الكتابة وحده، بالصف السابق c (كما في cohortSave)
  const prevCohort = { ...c };
  // إسقاط اعتماد النائب قبل كتابة القائد: إن تعذّر لا يتغير القائد (فصل الواجبات يفشل مغلقًا)
  if (scope === 'advisor' && prevCohort.advisor_expert_id !== e.id) await onLeadChange(a, prevCohort, e.id);
  if (scope === 'advisor') must(await db.from('cohorts').update({ advisor_expert_id: e.id, updated_at: now }).eq('id', c.id), 'تعذّر تعيين المستشار');
  if (scope === 'group') must(await db.from('cohort_groups').update({ advisor_expert_id: e.id }).eq('id', group.id).eq('cohort_id', c.id), 'تعذّر تعيين خبير المجموعة');
  if (scope === 'group') await onGroupAdvisorSet(a, c, e.id);
  // الوثائق المقدَّمة التي صار لها مراجع بهذا التعيين يصله عنها «بانتظار مراجعتك» مرة (renotifyOrphans). كان يُرسل من إعدادات
  // الدفعة وحدها، فالتعيين من «الفريق والمجموعات» أو من صفحة الجهة لا يُبلغ المراجع بما ينتظره (طلب المالك 2026-11-30)
  if (scope === 'advisor' || scope === 'group') await renotifyAfterAssign(c.id, e.id);
  await audit('admin', a.email, 'team.add', 'cohorts', c.id, scope === 'advisor' ? { advisor_expert_id: prevCohort.advisor_expert_id || null } : scope === 'group' ? { group: group.id, advisor_expert_id: group.advisor_expert_id || null } : null,
    { expert_id: e.id, role, scope, group: group?.id || null, invited: !!invite, ...(teamRole ? { team_role: teamRole } : {}) });
  // إعلام الخبير القائم بتكليف جديد عليه (المرحلة 2)، مرة لكل تغيير فعلي: إعادة الإضافة بالنطاق نفسه لا ترسل شيئًا.
  // تعذّر البريد لا يُسقط التكليف المحفوظ، ويُقال للمدير
  let notified: boolean | null = null;   // null: لا تكليف جديد فلا بريد
  const isNew = scope === 'cohort' ? !current.some((x) => x.expert_id === e.id) : scope === 'advisor' ? c.advisor_expert_id !== e.id : group.advisor_expert_id !== e.id;
  if (!invite && isNew) {
    const m = await mailOf(c, role, { advisor: scope === 'advisor', groups: group ? [group] : [] });
    notified = await sendMail(e.email, `كُلّفت في فريق ${c.name}`, teamAssignedMail(firstName(e.full_name), m), [], { category: 'expert_work', ref: `cohort:${c.id}`, recipient: { kind: 'expert', id: e.id } })
      .then(() => true, (err) => { console.error('team.add mail', err); return false; });
  }
  const load = invite ? null : (await loads())(e);
  return { success: true, expert_id: e.id, invited: !!invite, notified, load, over: !!load?.full, ...(info ? { info } : {}) };
}

async function orgName(id: string | null) {
  if (!id) return null;
  return (await db.from('organizations').select('name').eq('id', id).maybeSingle()).data?.name || null;
}
// سطور التكليف في البريد: الدفعة وجهتها، والدور من أدوار ملفه، وما يحمله فيها، ومدتها
async function mailOf(c: any, role: string, scope: { advisor: boolean; groups: { name: string }[] }): Promise<AssignmentMail> {
  return { cohort: c.name, org: await orgName(c.organization_id), role: roleAr(role), scope: assignmentScopeAr(scope), period: cohortPeriodAr(c) };
}

// إزالة خبير من فريق الدفعة: ومعها ما يحمله فيها (المستشار الأساسي، خبير مجموعاتها)، فيعود المشاركون للمستوى الأعم ثم للإدارة
export async function teamRemove(a: Admin, b: Body) {
  const c = await cohortById(b.cohort_id);
  if (!isUuid(b.expert_id)) throw new Fail('اختر الخبير');
  const id = String(b.expert_id);
  const groups = (must(await db.from('cohort_groups').select('id').eq('cohort_id', c.id).eq('advisor_expert_id', id)) as any[]) || [];
  // معاينة بلا تغيير: كم يفقد محكّمه وإلى أين ينتقل، فتسأل اللوحة سؤالًا واحدًا بالعدد قبل أي حذف.
  // advisor_only: إفراغ مستشار الدفعة وحده (مجموعاته تبقى، كما في cohortSave)
  if (b.preview === true) {
    const advisorOnly = b.advisor_only === true;
    const holds = advisorOnly ? c.advisor_expert_id === id : c.advisor_expert_id === id || groups.length > 0;
    const m = holds ? await losingAdvisor(c, id, !advisorOnly) : { count: 0, fallback: false };
    return { success: true, preview: true, moving: m.count, fallback: m.fallback, warning: m.count ? lastAdvisorWarning(m.count, m.fallback) : '' };
  }
  // النائب المعتمد يقرّر: إزالته بتأكيد صريح، والتدقيق يحمل دوره واعتماده السابق
  const member = await memberRow(c.id, id).then((x) => (x.row ? { ...x.row } : null));
  if (member?.team_role === 'deputy' && member.deputy_approved_at && b.confirm !== true) {
    throw new Fail('هذا نائب قائد الفريق المعتمد، يقرّر في مبادرات الدفعة. أكّد الإزالة', 409, 'confirm_deputy');
  }
  // إزالة آخر محكّم لمشاركين: تأكيد صريح بعددهم وإلى أين ينتقلون (المشرف الافتراضي، أو لا أحد إن لم يُضبط)
  if (c.advisor_expert_id === id || groups.length) {
    const moving = await losingAdvisor(c, id);
    if (moving.count && b.confirm !== true) {
      throw new Fail(lastAdvisorWarning(moving.count, moving.fallback), 409, 'confirm_needed', { moving: moving.count, fallback: moving.fallback });
    }
  }
  if (c.advisor_expert_id === id) await onLeadChange(a, c, null);
  must(await db.from('cohort_experts').delete().eq('cohort_id', c.id).eq('expert_id', id), 'تعذّرت الإزالة من الفريق');
  if (c.advisor_expert_id === id) must(await db.from('cohorts').update({ advisor_expert_id: null, updated_at: new Date().toISOString() }).eq('id', c.id), 'تعذّرت إزالة المستشار');
  if (groups.length) must(await db.from('cohort_groups').update({ advisor_expert_id: null }).in('id', groups.map((g) => g.id)), 'تعذّرت إزالة خبير المجموعة');
  await audit('admin', a.email, 'team.remove', 'cohorts', c.id, { expert_id: id, advisor: c.advisor_expert_id === id, groups: groups.map((g) => g.id),
    ...(member ? { team_role: member.team_role || 'reviewer', ...(approvalOf(member) ? { deputy_approval: approvalOf(member) } : {}) } : {}) }, null);
  return { success: true, cleared: { advisor: c.advisor_expert_id === id, groups: groups.length } };
}

// من يفقد محكّمه الحقيقي إن أُزيل هذا الخبير من الدفعة ومجموعاتها
// إفراغ مستشار الدفعة وحده (cohortSave في programs.ts): مجموعاته تبقى
export const advisorLossFor = (c: any, id: string) => losingAdvisor(c, id, false);
async function losingAdvisor(c: any, id: string, groupsToo = true) {
  const st = await cohortState(c);
  const ids = [...new Set([c.advisor_expert_id, ...st.groups.map((g: any) => g.advisor_expert_id)].filter(Boolean))] as string[];
  const ok = ids.length ? ((must(await db.from('experts').select('id, status, roles').in('id', ids)) as any[]) || []).filter(journeyApproved).map((e) => e.id) : [];
  const gBefore = new Map(st.groups.map((g: any) => [g.id, g.advisor_expert_id || null]));
  const gAfter = new Map(st.groups.map((g: any) => [g.id, g.advisor_expert_id === id && groupsToo ? null : g.advisor_expert_id || null]));
  const cAfter = c.advisor_expert_id === id ? null : c.advisor_expert_id || null;
  const count = st.members.filter(isCounted).filter((m: any) =>
    effectiveAdvisorId({ group: gBefore.get(m.group_id) || null, cohort: c.advisor_expert_id || null }, ok)
    && !effectiveAdvisorId({ group: gAfter.get(m.group_id) || null, cohort: cAfter }, ok)).length;
  const fb = await fallbackAdvisorId().catch(() => null);
  const fbOk = fb ? ((must(await db.from('experts').select('id, status, roles').eq('id', fb)) as any[]) || []).some(journeyApproved) : false;
  return { count, fallback: fbOk };
}

// ── الإدارة: «المستشار الافتراضي للجهة» (الخيار أ باعتماد المالك 2026-12-12) ──
// قيمة أولى لدفعات الجهة لا مصدر ثانٍ: المصدر cohorts.advisor_expert_id، والسلسلة بعده كما هي (مستشار الدفعة ثم المشرف العام).
// ضبطه يُحفظ في organizations.default_advisor_expert_id، ويُكتب على دفعات الجهة غير المغلقة التي ليس لها مستشار وحدها،
// فلا يُستبدل مستشار عيّنه المدير لدفعة. تأخذه دفعاتها الجديدة عند إنشائها (cohortSave). تفريغه يمسح الافتراضي ولا يمس الدفعات.
// معاينة أولًا (preview): لكل دفعة set (تأخذه) أو keep (لها مستشارها). آمن عند التكرار، وسجل تدقيق لكل دفعة ولتغيير الافتراضي

// الخبير الذي يصلح مستشارًا افتراضيًا: القاعدة نفسها التي تبني بها orgTeam قائمة الاختيار (journeyApproved)
export async function pickableAdvisor(id: unknown) {
  if (!isUuid(id)) throw new Fail('اختر الخبير');
  const e = must(await db.from('experts').select(EXPERT_COLS + ', email').eq('id', id).maybeSingle()) as any;
  if (!e) throw new Fail('الخبير غير موجود', 404);
  if (!journeyApproved(e)) throw new Fail(`${e.full_name} لم يُعتمد في الرحلة بعد. اعتمد ملفه من «الخبراء» أولًا`);
  if (!canAdvise(e)) throw new Fail(`ليس في ملف ${e.full_name} دور «مستشار». أضف الدور إلى ملفه من «الخبراء» ثم اختره`);
  return e;
}

// خطة الضبط على دفعات الجهة غير المغلقة، بلا كتابة
// journey-guard: المعيَّن مرّ بـpickableAdvisor (journeyApproved) قبلها، والقراءة هنا أسماء المستشارين الحاليين للمعاينة وحدها
async function orgDefaultPlan(org: any, e: any | null) {
  const msg = 'تعذّر قراءة دفعات الجهة الآن، حاول بعد قليل';
  const cohorts = (must(await db.from('cohorts').select('*').eq('organization_id', org.id).neq('status', 'closed'), msg) as any[]) || [];
  const curIds = [...new Set(cohorts.map((c) => c.advisor_expert_id).filter(Boolean))] as string[];
  const names = curIds.length ? new Map(((must(await db.from('experts').select('id, full_name').in('id', curIds)) as any[]) || []).map((x) => [x.id, x.full_name])) : new Map();
  const plan = cohorts.filter((c) => !c.is_default).map((c) => ({ id: c.id, name: c.name, current: c.advisor_expert_id ? { id: c.advisor_expert_id, full_name: names.get(c.advisor_expert_id) || null } : null,
    change: e && !c.advisor_expert_id ? 'set' : 'keep' }));
  return { cohorts, plan, default_change: (org.default_advisor_expert_id || null) !== (e?.id || null) };
}

// التطبيق: يكتب على الدفعات التي بلا مستشار وحدها ثم يحفظ الافتراضي. يستعمله orgAssign وحفظ الجهة (admin.save)
export async function applyOrgDefault(a: Admin, org: any, e: any | null) {
  const { cohorts, plan, default_change } = await orgDefaultPlan(org, e);
  const now = new Date().toISOString();
  const changed: string[] = [];
  if (e) {
    for (const x of plan) {
      if (x.change !== 'set') continue;
      const prev = { ...cohorts.find((c) => c.id === x.id) };
      await onLeadChange(a, prev, e.id);
      // الشرط في الكتابة نفسها: دفعة عُيّن لها مستشار بين القراءة والكتابة لا يُستبدل مستشارها
      const up = must(await db.from('cohorts').update({ advisor_expert_id: e.id, updated_at: now }).eq('id', x.id).is('advisor_expert_id', null).select('id'), 'تعذّر تعيين المستشار') as any[];
      if (!up?.length) continue;
      must(await db.from('cohort_experts').upsert({ cohort_id: x.id, expert_id: e.id, added_by: a.email }, { onConflict: 'cohort_id,expert_id', ignoreDuplicates: true }), 'تعذّر الإضافة إلى الفريق');
      await audit('admin', a.email, 'team.org-advisor', 'cohorts', x.id, { advisor_expert_id: null }, { advisor_expert_id: e.id, organization_id: org.id });
      changed.push(x.id);
    }
    for (const id of changed) await renotifyAfterAssign(id, e.id);
  }
  if (default_change) {
    const was = org.default_advisor_expert_id || null;
    const { setOrgDefaultAdvisor } = await import('./fallback-advisor.ts');
    must(await setOrgDefaultAdvisor(org.id, e?.id || null), 'تعذّر حفظ المستشار الافتراضي للجهة');
    await audit('admin', a.email, 'org.default-advisor', 'organizations', org.id, { default_advisor_expert_id: was }, { default_advisor_expert_id: e?.id || null });
  }
  let notified: boolean | null = null;
  if (e && changed.length) {
    const first = cohorts.find((c) => c.id === changed[0]);
    const m = await mailOf(first, (e.roles || [])[0] || 'advisor', { advisor: true, groups: [] });
    notified = await sendMail(e.email, `كُلّفت مستشارًا لدفعات ${org.name}`, teamAssignedMail(firstName(e.full_name), m), [], { category: 'expert_work', ref: `org:${org.id}`, recipient: { kind: 'expert', id: e.id } })
      .then(() => true, (err) => { console.error('org assign mail', err); return false; });
  }
  return { changed: changed.length, kept: plan.length - changed.length, default_change, notified };
}

export async function orgAssign(a: Admin, b: Body) {
  if (!isUuid(b.organization_id)) throw new Fail('الجهة غير معروفة', 400);
  const clear = b.expert_id == null || b.expert_id === '';
  const msg = 'تعذّر قراءة دفعات الجهة الآن، حاول بعد قليل';
  const org = must(await db.from('organizations').select(ORG_COLS_NO_LOGO).eq('id', b.organization_id).maybeSingle(), msg) as any;
  if (!org) throw new Fail('الجهة غير موجودة', 404);
  const e = clear ? null : await pickableAdvisor(b.expert_id);
  const info = e ? await fallbackInfo(e.id) : '';
  if (b.preview === true) {
    const { plan, default_change } = await orgDefaultPlan(org, e);
    return { success: true, preview: true, plan, default_change, expert: e ? { id: e.id, full_name: e.full_name } : null, ...(info ? { info } : {}) };
  }
  const r = await applyOrgDefault(a, org, e);
  return { success: true, preview: false, changed: r.changed, unchanged: r.kept, cleared: clear, saved_default: true, notified: r.notified, ...(info ? { info } : {}) };
}

// ── منسق الجهة: «فريق البرنامج» لدفعات جهته غير المغلقة (قرار المالك 2026-11-11) ──
// الجهة من جلسة المنسق لا من الطلب. ما يخرج يمر بـcoordTeamView وحده: أسماء وأدوار بلا تواصل، وأسماء الأعضاء بصلاحية القائمة
export async function coordTeam(orgId: string, perms: { team?: boolean; list?: boolean }) {
  if (!perms?.team || !orgId) return null;
  const msg = 'تعذّر قراءة فريق البرنامج الآن، حاول بعد قليل';
  const cohorts = (must(await db.from('cohorts').select('*').eq('organization_id', orgId).neq('status', 'closed').order('created_at', { ascending: false }), msg) as any[]) || [];
  const states = await Promise.all(cohorts.map((c) => cohortState(c)));
  const rows = cohorts.map((c, i) => teamRows(c, states[i].team, states[i].groups));
  const ids = [...new Set(rows.flat().map((r) => r.expert_id))];
  // journey-guard: يمر بـcoordTeamView (logic.js) التي تصفي بـjourneyApproved، فلا يرى المنسق عضو اللجنة في «فريق البرنامج»
  const experts = ids.length ? (must(await db.from('experts').select('id, full_name, title, status, roles, bio').in('id', ids), msg) as any[]) : [];
  return cohorts.map((c, i) => coordTeamView({ cohort: c, rows: rows[i], experts, groups: states[i].groups, members: states[i].members }, perms));
}

// دفعة مشارك كل طلب خدمة مقبول بالقاعدة نفسها التي يمر بها المشارك (pickCohort): إلحاقه القائم وإلا المفتوحة العامة
async function requestCohorts(reqs: { participant_id: string; role: string }[], msg: string) {
  if (!reqs.length) return [] as { participant_id: string; role: string; role_ar: string; cohort_id: string | null }[];
  const pids = [...new Set(reqs.map((r) => r.participant_id))];
  const [enr, cohorts] = await Promise.all([
    db.from('enrollments').select('participant_id, cohort_id, status, created_at').in('participant_id', pids).then((r: any) => must(r, msg) as any[]),
    db.from('cohorts').select('id, is_default, status').then((r: any) => must(r, msg) as any[]),
  ]);
  return reqs.map((r) => ({ participant_id: r.participant_id, role: r.role, role_ar: roleAr(r.role),
    cohort_id: pickCohort({ enrollments: (enr || []).filter((x) => x.participant_id === r.participant_id), cohorts: cohorts || [] }).cohort?.id || null }));
}

// المشرف الافتراضي: دفعات من يغطيهم بالمستوى الثالث وعددهم فيها، من مصدر advisorsOf نفسه (fallbackCoverage)
async function fallbackCohorts(expertId: string): Promise<Map<string, number>> {
  if ((await fallbackAdvisorId().catch(() => null)) !== expertId) return new Map();
  return (await (await import('./advisor.ts')).fallbackCoverage().catch(() => null))?.byCohort || new Map();
}

// ── تكليفات خبير: للإدارة في ملفه، وللخبير في «تكليفاتي» ──
// withCounts: عدد مشاركي كل دفعة غير مغلقة، ومن يخدمهم هو بصفته مستشارهم الفعلي. أعداد لا أسماء:
// أسماء مشاركيه في «مشاركوك» من مصدر صلاحيتها (myParticipantIds) كما هي
export async function assignmentsOf(expertId: string, { withCounts = false } = {}) {
  const msg = 'تعذّر قراءة التكليفات الآن، حاول بعد قليل';
  const [adv, team, groups, reqs] = await Promise.all([
    db.from('cohorts').select('id').eq('advisor_expert_id', expertId).then((r: any) => must(r, msg) as any[]),
    db.from('cohort_experts').select('cohort_id, expert_id').eq('expert_id', expertId).then((r: any) => must(r, msg) as any[]),
    db.from('cohort_groups').select('id, cohort_id, name, advisor_expert_id').eq('advisor_expert_id', expertId).then((r: any) => must(r, msg) as any[]),
    // المصدر الرابع (R5): طلبات الخدمة المقبولة له، فلا يغيب الموجّه المسند فرديًا في دفعة لم يُضَف إلى فريقها
    db.from('expert_requests').select('participant_id, role').eq('expert_id', expertId).eq('status', 'accepted').then((r: any) => must(r, msg) as any[]),
  ]);
  const requests = await requestCohorts(reqs || [], msg);
  const fbCohorts = await fallbackCohorts(expertId);
  const ids = [...new Set([...fbCohorts.keys(), ...(adv || []).map((x) => x.id), ...(team || []).map((x) => x.cohort_id), ...(groups || []).map((x) => x.cohort_id), ...requests.map((x) => x.cohort_id)])].filter(Boolean);
  if (!ids.length) return [];
  const cohorts = must(await db.from('cohorts').select('*').in('id', ids), msg) as any[];
  const orgIds = [...new Set((cohorts || []).map((c) => c.organization_id).filter(Boolean))];
  const orgs = orgIds.length ? (must(await db.from('organizations').select('id, name').in('id', orgIds), msg) as any[]) : [];
  const orgOf = new Map((orgs || []).map((o) => [o.id, o.name]));
  const list = expertAssignments(expertId, cohorts, team, groups, requests, fbCohorts).map((x: any) => ({ ...x, org: orgOf.get(x.organization_id) || null }));
  if (!withCounts) return list;
  const byId = new Map((cohorts || []).map((c) => [c.id, c]));
  // R8/H15: كانت كل دفعة تُقرأ بالتتابع ومعها استعلام خبراء خاص بها (N+1). الآن حالات الدفعات المفتوحة بالتوازي،
  // والخبراء المعتمدون لكلها في استعلام واحد، فلا يزيد عدد الرحلات إلى القاعدة بعدد الدفعات تتابعًا
  const live = list.filter((x: any) => x.status !== 'closed');
  const states = new Map(await Promise.all(live.map(async (x: any) => [x.cohort_id, await cohortState(byId.get(x.cohort_id))] as const)));
  const expIds = [...new Set(live.flatMap((x: any) => {
    const c = byId.get(x.cohort_id);
    return [c.advisor_expert_id, ...states.get(x.cohort_id)!.groups.map((g: any) => g.advisor_expert_id), x.fallback ? expertId : null];
  }).filter(Boolean))];
  const approved = new Set(expIds.length ? ((must(await db.from('experts').select('id, status, roles').in('id', expIds), msg) as any[]) || []).filter(journeyApproved).map((e) => e.id) : []);
  const out = [];
  for (const x of list) {
    if (x.status === 'closed') { out.push(x); continue; }
    const c = byId.get(x.cohort_id);
    const st = states.get(x.cohort_id)!;
    const ids2 = [...new Set([c.advisor_expert_id, ...st.groups.map((g: any) => g.advisor_expert_id), x.fallback ? expertId : null].filter(Boolean))];
    const ok = ids2.filter((id) => approved.has(id));
    // C4: الأعداد لمن يُعدّ وحده (isCounted)، كعدد «مشاركوك» في بوابة الخبير، فلا يختلف الرقمان بحساب الاختبار
    const members = st.members.filter(isCounted);
    const counted = new Set(members.map((m: any) => m.id));
    const individual = x.individual.map((r: any) => ({ ...r, count: requests.filter((q) => q.cohort_id === x.cohort_id && q.role === r.role && counted.has(q.participant_id)).length }));
    out.push({ ...x, individual, participants: members.length, serves: servedBy(c, members, st.groups, ok, x.fallback ? expertId : null)[expertId] || 0,
      groups: x.groups.map((g: any) => ({ ...g, count: members.filter((m: any) => m.group_id === g.id).length })) });
  }
  return out;
}

// بعد تعيين مراجع لدفعة أو مجموعة: الوثائق المقدَّمة فيها التي صار لها مراجع يصله عنها بريد «بانتظار مراجعتك» مرة لكل وثيقة
// ومراجع (capstone.ts renotifyOrphans، يمنع التكرار بسطر تدقيق). تعذّره يُسجَّل ولا يرد التعيين المحفوظ
export async function renotifyAfterAssign(cohortId: string, expertId: string | null = null) {
  const { renotifyOrphans } = await import('./capstone.ts');
  return renotifyOrphans({ cohortId, expertId }).catch((err) => { console.error('team renotify:', (err as Error)?.message || err); return null; });
}

// ════════════════════════════════════════════════════════════════
// أدوار فريق الدفعة (فرق الخبراء، المرحلة 1، قرار المالك 2026-12-05): نقطة كتابة الأدوار الوحيدة
// ════════════════════════════════════════════════════════════════
// team_role في cohort_experts: reviewer (عضو اطلاع، الافتراضي) أو deputy (نائب قائد الفريق، واحد لكل دفعة). القائد هو
// cohorts.advisor_expert_id ولا عمود له. اعتماد النائب بشخص ثانٍ (فصل الواجبات): لا الخبير نفسه ولا من أسنده ولا قائد الدفعة.
// قبل الترحيل: أي كتابة لدور ترد 409 migration_pending، والقراءة كل عضو عضو اطلاع
export const MIGRATION_PENDING_AR = 'أدوار الفريق غير مفعّلة بعد في قاعدة البيانات';
const ROLE_REASON_MAX = 300;
const pending = () => new Fail(MIGRATION_PENDING_AR, 409, 'migration_pending');
const lowerTrim = (v: unknown) => String(v || '').trim().toLowerCase();

/** صف عضوية واحد بأعمدة الأدوار، أو ready:false قبل الترحيل */
async function memberRow(cohortId: string, expertId: string): Promise<{ row: any | null; ready: boolean }> {
  const r: any = await db.from('cohort_experts').select(ROLE_COLS).eq('cohort_id', cohortId).eq('expert_id', expertId).maybeSingle();
  if (r.error) { if (missingColumn(r.error)) return { row: null, ready: false }; throw new Fail('تعذّر قراءة فريق الدفعة الآن، حاول بعد قليل', 503, 'busy'); }
  return { row: r.data || null, ready: true };
}
async function deputyOf(cohortId: string): Promise<{ row: any | null; ready: boolean }> {
  const r: any = await db.from('cohort_experts').select(ROLE_COLS).eq('cohort_id', cohortId).eq('team_role', 'deputy');
  if (r.error) { if (missingColumn(r.error)) return { row: null, ready: false }; throw new Fail('تعذّر قراءة فريق الدفعة الآن، حاول بعد قليل', 503, 'busy'); }
  return { row: ((r.data || []) as any[])[0] || null, ready: true };
}
const approvalOf = (row: any) => (row?.deputy_approved_at ? { approved_at: row.deputy_approved_at, approved_by: row.deputy_approved_by || null } : null);
const TO_REVIEWER = (now: string) => ({ team_role: 'reviewer', role_changed_at: now, deputy_assigned_by: null, deputy_approved_by: null, deputy_approved_at: null });

/** هل الخبير قائد الدفعة أو خبير مجموعة فيها؟ رمز الرفض لجعله نائبًا */
async function deputyBlock(c: any, expertId: string): Promise<'is_lead' | 'is_group_advisor' | null> {
  if (c.advisor_expert_id === expertId) return 'is_lead';
  const g = must(await db.from('cohort_groups').select('id').eq('cohort_id', c.id).eq('advisor_expert_id', expertId), 'تعذّر قراءة مجموعات الدفعة الآن') as any[];
  return (g || []).length ? 'is_group_advisor' : null;
}
const DEPUTY_PENDING_ENABLE_AR = 'حُفظ الاعتماد، ويقرّر به النائب بعد تفعيل اطلاع الفريق في الدفعة';
const BLOCK_AR = { is_lead: 'قائد الفريق لا يكون نائبًا لنفسه', is_group_advisor: 'خبير المجموعة يقرّر لأعضاء مجموعته، فلا يكون نائبًا لقائد الدفعة' } as const;

/** تعيين دور عضو قائم، بحدثي التدقيق (team.role، وteam.deputy-revoke إن سقط اعتماد) */
async function writeRole(a: Admin, c: any, current: any, to: 'deputy' | 'reviewer', auto: string | null = null) {
  // نسخة قبل الكتابة: السطر يصف ما كان، ولو أعادت القراءة الصف نفسه
  const row = { ...current };
  const now = new Date().toISOString();
  const patch = to === 'deputy'
    ? { team_role: 'deputy', role_changed_at: now, deputy_assigned_by: a.email, deputy_approved_by: null, deputy_approved_at: null }
    : TO_REVIEWER(now);
  const up: any = await db.from('cohort_experts').update(patch).eq('cohort_id', c.id).eq('expert_id', row.expert_id);
  // سباق ترقيتين على الفهرس الفريد cohort_experts_one_deputy: الرد نفسه للنائب القائم، لا خطأ عام
  if (up.error?.code === '23505') throw new Fail('للدفعة نائب قائم. اجعله عضو اطلاع أولًا، أو استبدله', 409, 'deputy_exists');
  must(up, 'تعذّر تغيير الدور');
  await audit('admin', a.email, 'team.role', 'cohorts', c.id,
    { expert_id: row.expert_id, team_role: row.team_role || 'reviewer', deputy_approved_at: row.deputy_approved_at || null, deputy_approved_by: row.deputy_approved_by || null },
    { expert_id: row.expert_id, team_role: to });
  if (approvalOf(row)) await audit('admin', a.email, 'team.deputy-revoke', 'cohorts', c.id, approvalOf(row), { expert_id: row.expert_id, approved: false, auto: auto || 'role_changed' });
}

/** تغيير قائد الدفعة (scope advisor، orgAssign، حفظ الدفعة): اعتماد النائب يسقط آليًا، والنائب الذي صار قائدًا يعود عضو اطلاع */
export async function onLeadChange(actor: { email: string }, c: any, newLead: string | null) {
  if ((c.advisor_expert_id || null) === (newLead || null)) return;
  // يُستدعى قبل كتابة القائد: أي تعذّر هنا يوقف التغيير (503)، فلا يبقى اعتماد نائب أُعطي تحت قائد سابق
  const { row, ready } = await deputyOf(c.id);
  if (!ready || !row) return;
  const a = actor as Admin;
  if (newLead && row.expert_id === newLead) { await writeRole(a, c, row, 'reviewer', 'lead_changed'); return; }
  const prior = approvalOf(row);
  if (!prior) return;
  must(await db.from('cohort_experts').update({ deputy_approved_by: null, deputy_approved_at: null }).eq('cohort_id', c.id).eq('expert_id', row.expert_id), 'تعذّر إسقاط اعتماد النائب');
  await audit('admin', a.email, 'team.deputy-revoke', 'cohorts', c.id, prior, { expert_id: row.expert_id, approved: false, auto: 'lead_changed' });
}

/** تعيين خبير لمجموعة (teamAdd scope group، وحفظ خبير المجموعة في programs.ts): خبير المجموعة لا يكون نائبًا، فالنائب
 *  الذي صار خبير مجموعة يعود عضو اطلاع آليًا ويسقط اعتماده بتدقيق (group_assigned)، كما يعود النائب الذي صار قائدًا */
export async function onGroupAdvisorSet(actor: { email: string }, c: any, expertId: string | null) {
  if (!expertId) return;
  const { row, ready } = await deputyOf(c.id);
  if (!ready || !row || row.expert_id !== expertId) return;
  await writeRole(actor as Admin, c, row, 'reviewer', 'group_assigned');
}

/** سحب أهلية الخبير للرحلة (حالة أو أدوار): اعتماده نائبًا في كل دفعة يسقط، فلا يعود صامتًا عند إعادة الأهلية */
export async function onEligibilityLost(actorEmail: string, expertId: string) {
  const r: any = await db.from('cohort_experts').select(ROLE_COLS + ', cohort_id').eq('expert_id', expertId).eq('team_role', 'deputy');
  // يُستدعى قبل كتابة الأهلية: التعذّر يوقف الحفظ (503) بدل أن يبقى الاعتماد
  if (r.error) { if (missingColumn(r.error)) return; throw new Fail('تعذّر قراءة فريق الدفعة الآن، حاول بعد قليل', 503, 'busy'); }
  for (const row of (r.data || []) as any[]) {
    const prior = approvalOf(row);
    if (!prior) continue;
    must(await db.from('cohort_experts').update({ deputy_approved_by: null, deputy_approved_at: null }).eq('cohort_id', row.cohort_id).eq('expert_id', expertId), 'تعذّر إسقاط اعتماد النائب');
    await audit('admin', actorEmail, 'team.deputy-revoke', 'cohorts', row.cohort_id, prior, { expert_id: expertId, approved: false, auto: 'eligibility' });
  }
}

// ── الإدارة: تغيير دور عضو قائم (admin.team-set-role) ──
// { cohort_id, expert_id, team_role, replace_current? }. replace_current: النائب الحالي يعود عضو اطلاع ويُعيَّن الجديد
// إعادة النائب السابق بأعمدته كما كانت إن تعذّرت الكتابة الثانية في الاستبدال، فلا تبقى الدفعة بلا نائب
async function restoreDeputy(cohortId: string, dep: any) {
  const back = await db.from('cohort_experts').update({ team_role: 'deputy', role_changed_at: dep.role_changed_at ?? null, deputy_assigned_by: dep.deputy_assigned_by ?? null, deputy_approved_by: dep.deputy_approved_by ?? null, deputy_approved_at: dep.deputy_approved_at ?? null })
    .eq('cohort_id', cohortId).eq('expert_id', dep.expert_id);
  if (back.error) console.error('team swap restore:', (back.error as any).message || back.error);
}

export async function teamSetRole(a: Admin, b: Body) {
  const c = await cohortById(b.cohort_id);
  if (!isUuid(b.expert_id)) throw new Fail('اختر الخبير');
  const to = String(b.team_role || '');
  if (!TEAM_ROLES.includes(to)) throw new Fail('دور غير معروف في الفريق', 400, 'bad_role');
  const { row, ready } = await memberRow(c.id, String(b.expert_id));
  if (!ready) throw pending();
  if (!row) throw new Fail('الخبير ليس في فريق هذه الدفعة', 404);
  const cur = row.team_role || 'reviewer';
  if (to === 'deputy') {
    const block = await deputyBlock(c, row.expert_id);
    if (block) throw new Fail(BLOCK_AR[block], 409, block);
  }
  if (cur === to) return { success: true, unchanged: true, team_role: to };
  if (to === 'deputy') {
    const { row: dep } = await deputyOf(c.id);
    if (dep && dep.expert_id !== row.expert_id) {
      if (b.replace_current !== true) throw new Fail('للدفعة نائب قائم. اجعله عضو اطلاع أولًا، أو استبدله', 409, 'deputy_exists', { current: { expert_id: dep.expert_id, approved: !!dep.deputy_approved_at } });
      await writeRole(a, c, dep, 'reviewer', 'role_changed');
      // الاستبدال كتابتان: إن تعذّرت الثانية يُعاد النائب السابق بأعمدته كما كانت، فلا تبقى الدفعة بلا نائب
      try { await writeRole(a, c, row, 'deputy'); } catch (err) { await restoreDeputy(c.id, dep); throw err; }
      return { success: true, team_role: to };
    }
  }
  await writeRole(a, c, row, to as 'deputy' | 'reviewer');
  return { success: true, team_role: to };
}

// ── الإدارة: اعتماد النائب أو سحب اعتماده (admin.team-deputy-approve) ──
// { cohort_id, expert_id, approve, reason? }. فصل الواجبات: يُرفض من الخبير نفسه، ومن أسند الدور، ومن قائد الدفعة
export async function deputyApprove(a: Admin, b: Body) {
  const c = await cohortById(b.cohort_id);
  if (!isUuid(b.expert_id)) throw new Fail('اختر الخبير');
  const reason = String(b.reason || '').trim().slice(0, ROLE_REASON_MAX) || null;
  const { row, ready } = await memberRow(c.id, String(b.expert_id));
  if (!ready) throw pending();
  if (!row || row.team_role !== 'deputy') throw new Fail('الخبير ليس نائبًا في فريق هذه الدفعة', 409, 'not_deputy');
  const prior = approvalOf(row);
  if (b.approve === false) {
    if (!prior) return { success: true, unchanged: true, approved: false };
    must(await db.from('cohort_experts').update({ deputy_approved_by: null, deputy_approved_at: null }).eq('cohort_id', c.id).eq('expert_id', row.expert_id), 'تعذّر سحب الاعتماد');
    await audit('admin', a.email, 'team.deputy-revoke', 'cohorts', c.id, prior, { expert_id: row.expert_id, approved: false, ...(reason ? { reason } : {}) });
    return { success: true, approved: false };
  }
  // خبير المجموعة لا يُعتمد نائبًا ولو أُسند إليه الدور قبل تعيينه في المجموعة
  const block = await deputyBlock(c, row.expert_id);
  if (block) throw new Fail(BLOCK_AR[block], 409, block);
  const ids = [row.expert_id, c.advisor_expert_id].filter(Boolean) as string[];
  const people = (must(await db.from('experts').select('id, email, status, roles').in('id', ids), 'تعذّر قراءة الخبراء الآن') as any[]) || [];
  const dep = people.find((x) => x.id === row.expert_id);
  const lead = c.advisor_expert_id ? people.find((x) => x.id === c.advisor_expert_id) : null;
  if (!journeyApproved(dep)) throw new Fail('النائب غير معتمد في خدمة الرحلة الآن', 409, 'not_eligible');
  if (!journeyApproved(lead)) throw new Fail('لا يُعتمد نائب في دفعة بلا قائد فريق معتمد', 409, 'no_lead');
  // بلا مُسنِد معروف لا يُفحص فصل الواجبات: يُعاد إسناد الدور أولًا
  if (!row.deputy_assigned_by) throw new Fail('لا يُعرف من أسند دور النائب. أعد إسناده من «الفريق» ثم اعتمده', 409, 'no_assigner');
  const me = lowerTrim(a.email);
  if (me === lowerTrim(dep.email) || me === lowerTrim(row.deputy_assigned_by) || me === lowerTrim(lead.email)) {
    throw new Fail('الاعتماد لشخص ثانٍ: لا يعتمده النائب نفسه، ولا من أسند إليه الدور، ولا قائد الفريق', 403, 'separation_of_duties');
  }
  if (prior) return { success: true, unchanged: true, approved: true };
  const now = new Date().toISOString();
  // الكتابة مشروطة بما فُحص: المُسنِد نفسه وبلا اعتماد سابق، فإن تغيّر الصف بين القراءة والكتابة لا يُعتمد على مُسنِد لم يُفحص
  let q: any = db.from('cohort_experts').update({ deputy_approved_by: a.email, deputy_approved_at: now }).eq('cohort_id', c.id).eq('expert_id', row.expert_id).eq('team_role', 'deputy').is('deputy_approved_at', null);
  q = q.eq('deputy_assigned_by', row.deputy_assigned_by);
  const done = (must(await q.select('expert_id'), 'تعذّر الاعتماد') as any[]) || [];
  if (done.length !== 1) throw new Fail('تغيّر دور النائب أثناء الاعتماد. أعد فتح الفريق وحاول مجددًا', 409, 'changed');
  await audit('admin', a.email, 'team.deputy-approve', 'cohorts', c.id, prior, { expert_id: row.expert_id, approved: true, ...(reason ? { reason } : {}) });
  // قبل تفعيل الفريق (أو في دفعة مغلقة أو المفتوحة) يُحفظ الاعتماد ولا يقرّر به النائب حتى تُفتح الدفعة: يُقال للمدير
  const open = !!c.team_enabled && c.status !== 'closed' && !c.is_default;
  return { success: true, approved: true, approved_at: now, ...(open ? {} : { effective: false, info: DEPUTY_PENDING_ENABLE_AR }) };
}

// ── سياسة اعتماد قرار الشهادة في الدفعة (تصور قرار الشهادة، المرحلة 2ج) ──
// ready: الترحيل 20261205170000 مطبّق. policy: اختيار الدفعة أو null (يرث من البرنامج). pending: دفعة جديدة لم يُختر لها (قرار 2).
// program_method: طريقة البرنامج الموروثة، للعرض «موروث من البرنامج»
async function approvalView(c: any) {
  const ready = 'approval_policy' in c;
  let program_method: string | null = null;
  if (c.program_id) {
    const r: any = await db.from('programs').select('final_eval').eq('id', c.program_id).maybeSingle();
    if (!r.error) program_method = finalConfig(r.data?.final_eval || null).approval;
  }
  const policy = ready ? cohortPolicyOf(c.approval_policy) : null;
  return { ready, policy, pending: ready && c.approval_policy_pending === true && !policy, program_method };
}

// عدد المخوّلين بالتوقيع من الفريق: القائد، ومعه النواب المعتمدون إلا في «المسؤول وحده». المدير خارج السياسة لا يُعدّ (قرار 8)
export async function teamSigners(c: any, signers: string) {
  const lead = c.advisor_expert_id ? 1 : 0;
  if (signers === 'lead') return lead;
  const r: any = await db.from('cohort_experts').select('expert_id, deputy_approved_at').eq('cohort_id', c.id).eq('team_role', 'deputy');
  const deps = ((r.data || []) as any[]).filter((x) => x.deputy_approved_at && x.expert_id !== c.advisor_expert_id);
  return lead + deps.length;
}

// admin.cohort-approval-policy: signers = any | lead | all، أو program (يرث صراحة). أي اختيار يُطفئ الإلزام، ويُسجَّل في التدقيق.
// التقييمات المرفوعة لا تتأثر: سياستها مثبّتة في لقطتها عند الرفع (final.ts)
export async function approvalPolicySave(a: Admin, b: Body) {
  const c = await cohortById(b.cohort_id);
  if (c.is_default) throw new Fail('الدفعة المفتوحة يحكمها إعداد البرنامج وحده', 409, 'default_cohort');
  if (!('approval_policy' in c)) throw pending();
  const want = String(b.signers || '');
  if (want !== 'program' && !POLICY_SIGNERS.includes(want)) throw new Fail('اختر من يعتمد قرار الشهادة');
  // 2د: الفصل (warn افتراضًا | block) والحد الأدنى للتقييمات (0..5، افتراض 0). غيابهما = الافتراض، فالطلب القديم بـsigners وحده كما كان
  const sep = b.separation == null || b.separation === '' ? 'warn' : String(b.separation);
  if (!POLICY_SEPARATION.includes(sep)) throw new Fail('اختر الفصل: تنبيه أو منع', 400, 'bad_separation');
  const min = b.min_evaluations == null || b.min_evaluations === '' ? 0 : Number(b.min_evaluations);
  if (!Number.isInteger(min) || min < 0 || min > MIN_EVALUATIONS_MAX) throw new Fail(`الحد الأدنى للتقييمات عدد من 0 إلى ${MIN_EVALUATIONS_MAX}`, 400, 'bad_min_evaluations');
  const next = want === 'program' ? null : cohortPolicyOf({ signers: want, separation: sep, min_evaluations: min });
  // «المنع» لا يُحفظ في دفعة ليس فيها إلا مخوّل واحد من الفريق (القسم ج): لا يبقى من يعتمد بعد من قيّم فتُحبس الشهادة
  const signersN = next?.separation === 'block' ? await teamSigners(c, want) : 0;
  // block مع حد أدنى يبلغ عدد الموقّعين: كلهم يصيرون مقيّمين فلا يبقى معتمد مستقل
  if (next?.separation === 'block' && signersN >= 2 && (next.min_evaluations || 0) >= signersN) throw new Fail(`المنع مع حد أدنى ${next.min_evaluations} تقييمات يجعل كل المخوّلين بالاعتماد (${signersN}) مقيّمين، فلا يبقى من يعتمد. اخفض الحد أو اختر التنبيه`, 409, 'separation_min_conflict');
  if (next?.separation === 'block' && signersN < 2) throw new Fail('المنع يحتاج في الدفعة مخوّلَين على الأقل بالاعتماد (القائد ونائبًا معتمدًا، وبقاعدة غير «المسؤول وحده»)، وإلا لم يبق من يعتمد غير من قيّم', 409, 'separation_single_signer');
  const prev = cohortPolicyOf(c.approval_policy);
  if (JSON.stringify(prev) === JSON.stringify(next) && c.approval_policy_pending !== true) return { success: true, unchanged: true, policy: next };
  const r: any = await db.from('cohorts').update({ approval_policy: next, approval_policy_pending: false, updated_at: new Date().toISOString() }).eq('id', c.id);
  if (r.error) { if (missingColumn(r.error)) throw pending(); throw new Fail('تعذّر حفظ السياسة', 503, 'busy'); }
  await audit('admin', a.email, 'team.approval-policy', 'cohorts', c.id, { approval_policy: prev, pending: c.approval_policy_pending === true }, { approval_policy: next });
  return { success: true, policy: next };
}

// ── الإدارة: تفعيل اطلاع فريق الدفعة على المبادرات (admin.cohort-team-enable) ──
export async function teamEnable(a: Admin, b: Body) {
  const c = await cohortById(b.cohort_id);
  const on = b.enabled === true;
  if (c.is_default && on) throw new Fail('الدفعة المفتوحة لا يطّلع فريقها على المبادرات', 409, 'default_cohort');
  if (!('team_enabled' in c)) throw pending();
  if (!!c.team_enabled === on) return { success: true, unchanged: true, team_enabled: on };
  if (on && c.status === 'closed') throw new Fail('الدفعة مغلقة، فلا يطّلع فريقها على المبادرات ولو فُعّل', 409, 'cohort_closed');
  // قرار المالك 1.1: قبل التفعيل يرى المدير كم خبيرًا يكسب الاطلاع وعلى كم مشاركًا، ولا يُفعَّل إلا بتأكيد صريح
  let scale: { gaining: number; participants: number } | null = null;
  if (on) {
    const view: any = await cohortTeam({ cohort_id: c.id });
    const participants = Number(view.rows[0]?.would_see ?? 0) || (await cohortState(c)).members.length;
    scale = { gaining: view.rows.filter((r: any) => (r.decides_for || 0) < participants).length, participants };
    if (b.preview === true || b.confirm !== true) return { success: true, preview: true, needs_confirm: true, ...scale };
  }
  const r: any = await db.from('cohorts').update({ team_enabled: on, updated_at: new Date().toISOString() }).eq('id', c.id);
  if (r.error) { if (missingColumn(r.error)) throw pending(); throw new Fail('تعذّر حفظ التفعيل', 503, 'busy'); }
  await audit('admin', a.email, 'team.enable', 'cohorts', c.id, { team_enabled: !!c.team_enabled }, { team_enabled: on, ...(scale || {}) });
  return { success: true, team_enabled: on };
}
