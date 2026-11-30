// ════════════════════════════════════════════════════════════════
// فريق الدفعة والجهة: نقطة واحدة للمستشار والفريق وخبراء المجموعات
// ════════════════════════════════════════════════════════════════
// تصور ربط الخبراء والمجموعات بالجهة v1، الخيار ج، باعتماد المالك 2026-11-11 (المرحلتان 1 و2، بلا ترحيل).
// الدفعة نقطة الربط الوحيدة. لا جدول جديد ولا مصدر رابع: يُقرأ ويُكتب في المصادر القائمة نفسها
//   cohorts.advisor_expert_id        المستشار الأساسي (مصدر الصلاحية: advisor.ts)
//   cohort_experts                   فريق الدفعة (يُعرض على مشاركيها أولًا، بلا صلاحية تقييم)
//   cohort_groups.advisor_expert_id  خبير المجموعة (الأخص يغلب)
// «فريق الجهة» عرض مجمّع لفرق دفعاتها، لا تكليف على مستوى الجهة.
// الحمل تنبيه لا منع (قرار المالك): capacityOf نفسه الذي يُخرج الممتلئ من الترشيح الآلي.
// دور التكليف وتواريخه وقبول الخبير في المرحلة 3 بترحيلها؛ هنا الدور من أدوار ملفه، والمدة مدة الدفعة.
import { type AssignmentMail, audit, db, Fail, must, sendMail, teamAssignedMail } from './core.ts';
import { cohortMembers } from './programs.ts';
import { adminSave as expertCreate } from './experts.ts';
import { firstName } from './hall.js';
import { assignmentScopeAr, capacityOf, effectiveAdvisorId, lastAdvisorWarning, cohortPeriodAr, coordTeamView, expertAssignments, journeyApproved, pickCohort, servedBy, tallyOnce, TEAM_MAX, TEAM_SCOPES, teamCoverage, teamRows } from './logic.js';
import { groupCols } from './coaching-groups.ts';
import { EXPERT_ROLE_AR, expertRoleAr as roleAr, SUPERVISOR_ALSO_JUDGE_AR } from './labels.js';
import { isCounted } from './counting.ts';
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
async function cohortState(c: any) {
  const msg = 'تعذّر قراءة فريق الدفعة الآن، حاول بعد قليل';
  const [members, groups, links, team] = await Promise.all([
    cohortMembers(c),
    db.from('cohort_groups').select('*').eq('cohort_id', c.id).order('sort').then((r: any) => must(r, msg) as any[]),
    db.from('cohort_group_members').select('participant_id, group_id').eq('cohort_id', c.id).then((r: any) => must(r, msg) as any[]),
    db.from('cohort_experts').select('expert_id, added_by, created_at').eq('cohort_id', c.id).then((r: any) => must(r, msg) as any[]),
  ]);
  const gOf = new Map((links || []).map((l: any) => [l.participant_id, l.group_id]));
  return { members: members.map((m: any) => ({ ...m, group_id: gOf.get(m.id) || null })), groups: groups || [], team: team || [] };
}

// ── الإدارة: تبويب «الفريق» في الدفعة ──
export async function cohortTeam(b: Body) {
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
  const view = (e: any) => ({ id: e.id, full_name: e.full_name, title: e.title || null, status: e.status, roles: e.roles || [], dimensions: e.dimensions || [], levels: e.levels || [], load: loadOf(e) });
  return {
    success: true, team_max: TEAM_MAX,
    cohort: { id: c.id, name: c.name, status: c.status, starts_on: c.starts_on || null, ends_on: c.ends_on || null, organization_id: c.organization_id || null, org_name: org?.name || null,
      advisor_expert_id: c.advisor_expert_id || null, is_default: !!c.is_default },
    rows: rows.map((r) => ({ ...r, expert: view(byId.get(r.expert_id)), serves_here: served[r.expert_id] || 0 })),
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
  const org = (await db.from('organizations').select('*').eq('id', b.organization_id).maybeSingle()).data as any;
  const experts = must(await db.from('experts').select(EXPERT_COLS), msg) as any[];
  const fb = await fallbackAdvisorId().catch(() => null);
  // من يصلح محكّمًا للجهة: خبراء الرحلة المعتمدون، والمشرف العام منهم (م4)، ولو لم تكن للجهة دفعة بعد (يُحفظ افتراضيًا لدفعاتها)
  const pickable = (experts || []).filter(journeyApproved).map((e: any) => ({ id: e.id, full_name: e.full_name, roles: e.roles || [] }));
  if (!cohorts?.length) return { success: true, cohorts: [], default_advisor_id: org?.default_advisor_expert_id || null, experts: pickable };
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
  const dflt = org?.default_advisor_expert_id ? byId.get(org.default_advisor_expert_id) : null;
  return { success: true, cohorts: out, fallback: fallbackView(fb, byId, approved),
    default_advisor: dflt ? { id: dflt.id, full_name: dflt.full_name, status: dflt.status } : null,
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
  must(await db.from('cohort_experts').upsert({ cohort_id: c.id, expert_id: e.id, added_by: a.email }, { onConflict: 'cohort_id,expert_id', ignoreDuplicates: true }), 'تعذّر الإضافة إلى الفريق');
  const now = new Date().toISOString();
  if (scope === 'advisor') must(await db.from('cohorts').update({ advisor_expert_id: e.id, updated_at: now }).eq('id', c.id), 'تعذّر تعيين المستشار');
  if (scope === 'group') must(await db.from('cohort_groups').update({ advisor_expert_id: e.id }).eq('id', group.id).eq('cohort_id', c.id), 'تعذّر تعيين خبير المجموعة');
  // الوثائق المقدَّمة التي صار لها مراجع بهذا التعيين يصله عنها «بانتظار مراجعتك» مرة (renotifyOrphans). كان يُرسل من إعدادات
  // الدفعة وحدها، فالتعيين من «الفريق والمجموعات» أو من صفحة الجهة لا يُبلغ المراجع بما ينتظره (طلب المالك 2026-11-30)
  if (scope === 'advisor' || scope === 'group') await renotifyAfterAssign(c.id, e.id);
  await audit('admin', a.email, 'team.add', 'cohorts', c.id, scope === 'advisor' ? { advisor_expert_id: c.advisor_expert_id || null } : scope === 'group' ? { group: group.id, advisor_expert_id: group.advisor_expert_id || null } : null,
    { expert_id: e.id, role, scope, group: group?.id || null, invited: !!invite });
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
  // إزالة آخر محكّم لمشاركين: تأكيد صريح بعددهم وإلى أين ينتقلون (المشرف الافتراضي، أو لا أحد إن لم يُضبط)
  if (c.advisor_expert_id === id || groups.length) {
    const moving = await losingAdvisor(c, id);
    if (moving.count && b.confirm !== true) {
      throw new Fail(lastAdvisorWarning(moving.count, moving.fallback), 409, 'confirm_needed', { moving: moving.count, fallback: moving.fallback });
    }
  }
  must(await db.from('cohort_experts').delete().eq('cohort_id', c.id).eq('expert_id', id), 'تعذّرت الإزالة من الفريق');
  if (c.advisor_expert_id === id) must(await db.from('cohorts').update({ advisor_expert_id: null, updated_at: new Date().toISOString() }).eq('id', c.id), 'تعذّرت إزالة المستشار');
  if (groups.length) must(await db.from('cohort_groups').update({ advisor_expert_id: null }).in('id', groups.map((g) => g.id)), 'تعذّرت إزالة خبير المجموعة');
  await audit('admin', a.email, 'team.remove', 'cohorts', c.id, { expert_id: id, advisor: c.advisor_expert_id === id, groups: groups.map((g) => g.id) }, null);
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

// ── الإدارة: «تعيين محكّم للجهة» (الميزة 2، المرحلة 3): يكتب المستشار على دفعات الجهة غير المغلقة، ويحفظه محكّمًا
// افتراضيًا للجهة تأخذه دفعاتها المستقبلية (ترحيل 20261130150000). معاينة أولًا (preview)، وتأكيد إن كان سيُستبدل محكّم
// قائم. آمن عند التكرار: الدفعة التي محكّمها هو نفسه لا تُكتب ولا تُسجَّل. سجل تدقيق لكل دفعة تغيّرت، وبريد تكليف واحد
// journey-guard: المعيَّن يمر بـjourneyApproved قبل أي كتابة، والقراءة الثانية أسماء المحكّمين الحاليين للمعاينة وحدها
export async function orgAssign(a: Admin, b: Body) {
  if (!isUuid(b.organization_id)) throw new Fail('الجهة غير معروفة', 400);
  if (!isUuid(b.expert_id)) throw new Fail('اختر الخبير');
  const msg = 'تعذّر قراءة دفعات الجهة الآن، حاول بعد قليل';
  const org = must(await db.from('organizations').select('*').eq('id', b.organization_id).maybeSingle(), msg) as any;
  if (!org) throw new Fail('الجهة غير موجودة', 404);
  const e = must(await db.from('experts').select(EXPERT_COLS + ', email').eq('id', b.expert_id).maybeSingle()) as any;
  if (!e) throw new Fail('الخبير غير موجود', 404);
  if (!journeyApproved(e)) throw new Fail(`${e.full_name} لم يُعتمد في الرحلة بعد. اعتمد ملفه من «الخبراء» أولًا`);
  const info = await fallbackInfo(e.id);
  const cohorts = (must(await db.from('cohorts').select('*').eq('organization_id', org.id).neq('status', 'closed'), msg) as any[]) || [];
  const curIds = [...new Set(cohorts.map((c) => c.advisor_expert_id).filter(Boolean))] as string[];
  const names = curIds.length ? new Map(((must(await db.from('experts').select('id, full_name').in('id', curIds)) as any[]) || []).map((x) => [x.id, x.full_name])) : new Map();
  const plan = cohorts.map((c) => ({ id: c.id, name: c.name, current: c.advisor_expert_id ? { id: c.advisor_expert_id, full_name: names.get(c.advisor_expert_id) || null } : null,
    change: c.advisor_expert_id === e.id ? 'same' : c.advisor_expert_id ? 'replace' : 'set' }));
  const replaces = plan.filter((x) => x.change === 'replace').length;
  const defaultChange = (org.default_advisor_expert_id || null) !== e.id;
  if (b.preview === true || (replaces && b.confirm !== true)) {
    return { success: true, preview: true, needs_confirm: replaces > 0, plan, default_change: defaultChange, expert: { id: e.id, full_name: e.full_name }, ...(info ? { info } : {}) };
  }
  const now = new Date().toISOString();
  const changed: string[] = [];
  for (const x of plan) {
    if (x.change === 'same') continue;
    must(await db.from('cohorts').update({ advisor_expert_id: e.id, updated_at: now }).eq('id', x.id), 'تعذّر تعيين المحكّم');
    must(await db.from('cohort_experts').upsert({ cohort_id: x.id, expert_id: e.id, added_by: a.email }, { onConflict: 'cohort_id,expert_id', ignoreDuplicates: true }), 'تعذّر الإضافة إلى الفريق');
    await audit('admin', a.email, 'team.org-advisor', 'cohorts', x.id, { advisor_expert_id: x.current?.id || null }, { advisor_expert_id: e.id, organization_id: org.id });
    changed.push(x.id);
  }
  for (const id of changed) await renotifyAfterAssign(id, e.id);
  let saved_default = !defaultChange;
  if (defaultChange) {
    const { setOrgDefaultAdvisor } = await import('./fallback-advisor.ts');
    const up = await setOrgDefaultAdvisor(org.id, e.id);
    if (up.error) console.error('org default advisor (قبل ترحيل 20261130150000؟)', up.error);
    else { saved_default = true; await audit('admin', a.email, 'org.default-advisor', 'organizations', org.id, { default_advisor_expert_id: org.default_advisor_expert_id || null }, { default_advisor_expert_id: e.id }); }
  }
  let notified: boolean | null = null;
  if (changed.length) {
    const first = cohorts.find((c) => c.id === changed[0]);
    const m = await mailOf(first, (e.roles || [])[0] || 'advisor', { advisor: true, groups: [] });
    notified = await sendMail(e.email, `كُلّفت محكّمًا لدفعات ${org.name}`, teamAssignedMail(firstName(e.full_name), m), [], { category: 'expert_work', ref: `org:${org.id}`, recipient: { kind: 'expert', id: e.id } })
      .then(() => true, (err) => { console.error('org assign mail', err); return false; });
  }
  return { success: true, preview: false, changed: changed.length, unchanged: plan.length - changed.length, saved_default, notified, ...(info ? { info } : {}) };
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
