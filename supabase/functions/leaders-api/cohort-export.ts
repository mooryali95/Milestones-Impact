// ════════════════════════════════════════════════════════════════
// admin.cohort-export وcoord.cohort-export: خطة تصدير مبادرات الدفعة (تصور 2026-11-27، المرحلة 1)
// ════════════════════════════════════════════════════════════════
// يعيد مبادرات الدفعة (المعتمدة، أو الكل بفلتر include) بحقول الملخص، بلا بيانات تواصل، والتقسيم إلى مجلدات. المدير بكل أدوار اللوحة يرى الدفعة كلها،
// ومنسق الجهة يرى مشاركي جهته وحدهم ويُحصر من الخادم. كل طلب سطر cohort_export واحد في audit_log (اطلاع مسجَّل).
import { all, allFor, audit, db, Fail } from './core.ts';
import { cohortMemberIds } from './programs.ts';
import { CHARTER_KEY } from './capstone.js';
import { requireVisible, visibilityOfOrg } from './visibility.ts';
import { coordPermissions, coordSeesAllStates } from './logic.js';
import { exportCounts, exportInclude, exportRows, skippedRows, volumesOf, withoutContact } from './cohort-export.js';
import { exportContent, exportFormat, resolveScope, splitEligible } from './export-plan.js';
import { isMerged, isOrgVisible, listed } from './counting.ts';
import type { Admin } from './admin.ts';
import { orgShared } from './org-share.js';
import { passTallyAr } from './pass.js';

// «شروط الشهادة X من Y» لكل عضو (توحيد التقدم، المرحلة 5): passChecklist نفسها التي يراها المشارك. الرحلة الخفيفة لكل عضو
// (مصدر إتمام التدريب) بثمانية عمّال كلوحة المنسق، والوثائق ومعادلات البرامج وإعداد الوثيقة مجمّعة مرة (passTallyMany)
async function passTallies(ids: string[]) {
  if (!ids.length) return {};
  const { journeyFor, passTallyMany } = await import('./participant.ts');
  // counting-exempt: معرّفات صفوف التصدير نفسها بعد العد والحصر؛ journeyFor يحتاج الصف كاملًا لا أعمدة load
  const people: any[] = await allFor(ids, () => db.from('participants').select('*').order('id'), 'id');
  const journeys: Record<string, any> = {};
  const queue = [...people];
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let p = queue.shift(); p; p = queue.shift()) journeys[p.id] = await journeyFor(p, { lite: true }).catch(() => null);
  }));
  return passTallyMany(people, journeys).catch(() => ({}));
}

type Body = Record<string, any>;
type Actor = { kind: 'admin' | 'coordinator'; actor: string | null; orgId?: string | null; scores?: boolean; allStates?: boolean };
// الحالة في التصدير بصلاحية الحساب (قرار المالك 2026-12-02، coordSeesAllStates): المنسق بلا إذن «المبادرات» يصدّر
// المعتمدة وحدها ولو طلب الكل، كما يراها في لوحته وكما يحمّلها (coord.doc-export). والمدير بطلبه
const includeFor = (who: Actor, b: Body) => (who.kind === 'coordinator' && !who.allStates ? 'approved' : exportInclude(b.include));
// والمستثنون لمن لا يرى غير المعتمدة: أسماء بلا سبب، فلا يُعرف منها من له وثيقة لم تُعتمد
const skippedFor = (who: Actor, list: any[]) => (who.kind === 'coordinator' && !who.allStates ? list.map((x: any) => ({ ...x, reason: null })) : list);
const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/i.test(String(v || ''));
// المحتوى المطلوب (بطاقة أو وثيقة أو ملاحق) يحدد مجتمع الصفوف: البطاقة لكل من له بطاقة، والوثيقة لمن له صف capstones.
// طلب بلا content (المسارات القائمة وExcel) يبقى على الوثيقة كما كان
const contentOf = (b: Body) => exportContent(b.content);
// المستثنون كاملين للمدير: أعضاء النطاق بلا صف، ثم حسابات الاختبار بسببها (test). المنسق كما كان، بلا حسابات الاختبار
function skippedAll(who: Actor, data: any, orgId: string | null, rows: any[], tests: any[] = []) {
  const list = skippedRows({ ...data, orgId }, rows).map((x: any) => (data.prior?.has(x.participant_id) ? { ...x, reason: 'prior_org' } : x));
  const t = who.kind === 'admin' ? (tests || []).filter((p: any) => !orgId || p.organization_id === orgId)
    .map((p: any) => ({ participant_id: p.id, full_name: p.full_name || null, reason: 'test' })) : [];
  return skippedFor(who, [...list, ...t]);
}

async function load(ids: string[], _include = 'approved') {
  if (!ids.length) return { people: [], capstones: [], charters: [] };
  const [people, capstones, charters] = await Promise.all([
    // counting-exempt: معرّفات أعضاء الدفعة من cohortMemberIds أو orgMembers (isOrgVisible) فالعد مطبق قبلها
    allFor(ids, () => db.from('participants').select('id, full_name, organization_id, organization_name, org_share_consented_at').order('id'), 'id'),
    // كل الحالات عمدًا ولو كان include=approved: العد المسبق (counts) وقائمة skipped يحتاجان غير المعتمدة، والترشيح بالقائمة البيضاء في exportRows
    allFor(ids, () => db.from('capstones').select('participant_id, status, readiness, score, approved_at, sponsor_name').order('participant_id')),
    allFor(ids, () => db.from('model_submissions').select('participant_id, answers, learning_models!inner(key)').eq('learning_models.key', CHARTER_KEY).order('participant_id')),
  ]);
  return { people, capstones, charters } as any;
}

// التصدير الموحد (قرار المالك 2026-11-30): الجهة بكل دفعاتها. أعضاؤها كل مشاركيها الفعليين (بلا التجريبي ولا العرض) مهما كانت دفعتهم
async function orgMembers(orgId: string) {
  const { data: org } = await db.from('organizations').select('id, name').eq('id', orgId).maybeSingle();
  if (!org) return null;
  const people = await all((f: number, t: number) => listed(db.from('participants').select('id, is_test, full_name, merged_into').eq('organization_id', orgId)).order('id').range(f, t));
  // الأعضاء بقاعدة الجهة (isOrgVisible): لا اختبار ولا حساب مدموج في غيره، فلا يُعدّ الشخص مرتين ولا تظهر وثيقة مكرره ثانية
  // حسابات الاختبار تُسمّى في الاستثناء (testsSkipped) ولا تدخل، فيطابق مجتمع التصدير قائمة المبادرات التي تعرضها.
  // والمدموجة عدد بلا أسماء (merged)
  const tests = people.filter((p: any) => p.is_test && !isMerged(p)).map((p: any) => ({ id: p.id as string, full_name: p.full_name || null, organization_id: orgId }));
  return { org, ids: people.filter((p: any) => isOrgVisible(p)).map((p: any) => p.id as string), tests, merged: people.filter((p: any) => isMerged(p)).length };
}

// المنسق كالمصدّر الموحد (participants-export.js): المستوى وحده بصلاحية المستويات وموافقة المشارك، ولا درجة رقمية أبدًا. والمدير كما هو
export const coordCells = (who: Actor, consented: Set<unknown>, r: any) => (who.kind !== 'coordinator' ? r
  : { ...r, score: null, readiness: who.scores && consented.has(r.participant_id) ? r.readiness : null,
    // شروط الشهادة فيها حكم مشتق من درجة الوثيقة، فبوابتها بوابة الجاهزية نفسها
    pass_tally: who.scores && consented.has(r.participant_id) ? r.pass_tally ?? null : null });

// الشروط لمن يدخل التصدير وحده (أعضاء النطاق ممن لهم وثيقة)، فلا تُحسب رحلة من لا صف له
const tallies = (deps: any, data: any, orgId: string | null) => {
  if (!deps.passTallies) return {};
  const inScope = new Set((data.people || []).filter((p: any) => !orgId || p.organization_id === orgId).map((p: any) => p.id));
  return deps.passTallies([...new Set((data.capstones || []).map((c: any) => c.participant_id))].filter((id: any) => inScope.has(id)));
};

// العد المسبق وحده (count_only): ما تعرضه الشاشة عند فتحها (الأعداد وأسماء المستثنين) بلا صفوف ولا شروط الشهادة، ولا يُكتب
// سطر cohort_export لأنه لا تصدير. الصفوف والسطر بطلب التصدير نفسه عند ضغط «تصدير». العد من exportRows وexportCounts نفسيهما
// ومع format (نافذة التصدير الموحدة) تُطبق أهلية الصيغة هنا (splitEligible نفسها في الواجهة)، فيُعدّ غير المعتمد مستثنى بسببه
// في الصيغة المعتمدة. ومع content يُعدّ مجتمع ذلك المحتوى
function countOnly(who: Actor, b: Body, data: any, orgId: string | null, include: string, head: Record<string, unknown>, tests: any[] = [], merged = 0) {
  const content = contentOf(b);
  const all = exportRows({ ...data, orgId, include, pass: {}, content });
  const fmt = b.format != null && exportFormat(b.format) !== 'excel' ? splitEligible(all, exportFormat(b.format)) : { ok: all, skipped: [] };
  const skipped = skippedAll(who, data, orgId, all, tests);
  const list = [...skipped, ...skippedFor(who, fmt.skipped)];
  return { success: true, ...head, include, content, count_only: true, skipped: list, counts: { ...exportCounts(fmt.ok, list), merged } };
}

// اسم المبادرة من بطاقة لم تُرسل لا يصل الجهة (coord_drafts، capstone.ts hiddenOrgCards). المدير كما هو
const withoutDraftNames = async (who: Actor, deps: any, rows: any[]) => {
  const ids = who.kind === 'coordinator' ? rows.filter((r) => r.initiative && r.doc_status !== 'approved').map((r) => r.participant_id as string) : [];
  const hidden: Set<string> = ids.length ? await deps.hiddenCards(ids) : new Set();
  return hidden.size ? rows.map((r) => (hidden.has(r.participant_id) ? { ...r, initiative: null } : r)) : rows;
};
const hiddenCards = (ids: string[]) => import('./capstone.ts').then((m) => m.hiddenOrgCards(ids));

// مبادرة بدأت في جهة سابقة لا تدخل ملفات الجهة الحالية: تُحذف بطاقتها ووثيقتها من المصدر ويُسمّى صاحبها مستثنى بسببه
const priorOrg = (ids: string[]) => import('./prior-org.ts').then((m) => m.priorOrgOf(ids));
async function withoutPrior(who: Actor, deps: any, data: any) {
  if (who.kind !== 'coordinator' || !deps.priorOrg) return data;
  const ids = [...new Set([...(data.capstones || []), ...(data.charters || [])].map((x: any) => x.participant_id))] as string[];
  const prior: Map<string, unknown> = ids.length ? await deps.priorOrg(ids) : new Map();
  if (!prior.size) return data;
  const keep = (x: any) => !prior.has(x.participant_id);
  return { ...data, capstones: (data.capstones || []).filter(keep), charters: (data.charters || []).filter(keep), prior: new Set(prior.keys()) };
}
const DEPS = { members: cohortMemberIds, orgMembers, load, audit, passTallies, hiddenCards, priorOrg };

export async function cohortExport(who: Actor, b: Body, deps: any = DEPS) {
  if (b.scope === 'organization') return orgExport(who, b, deps);
  if (!isUuid(b.cohort_id)) throw new Fail('حدد الدفعة', 400);
  if (who.kind === 'coordinator' && !who.orgId) throw new Fail('حسابك غير مرتبط بجهة', 403);
  const m = await deps.members(String(b.cohort_id));
  if (!m) throw new Fail('الدفعة غير موجودة', 404);
  const orgId = who.kind === 'coordinator' ? String(who.orgId) : null;
  const include = includeFor(who, b);
  const data = await withoutPrior(who, deps, await deps.load(m.ids, include));
  if (b.count_only === true) return countOnly(who, b, data, orgId, include, { cohort: { id: m.cohort.id, name: m.cohort.name || null } }, m.tests, m.merged || 0);
  const content = contentOf(b);
  // D18 كما في orgDoc: الجاهزية والدرجة للمنسق بصلاحية المستويات وموافقة المشارك معًا، والمدير يراها دائمًا
  const consented = new Set((data.people || []).filter((p: any) => orgShared(p)).map((p: any) => p.id));
  // منسق الجهة يصدّر كل وثائق جهته بكل حالاتها (قرار المالك 2026-11-29)، والحصر في جهته من orgId هنا
  const rows = await withoutDraftNames(who, deps, withoutContact(exportRows({ ...data, orgId, include, content, pass: await tallies(deps, data, orgId) })).map((r: any) =>
    coordCells(who, consented, r)));
  const volumes = volumesOf(rows);
  const skipped = skippedAll(who, data, orgId, rows, m.tests);
  const counts = { ...exportCounts(rows, skipped), merged: m.merged || 0 };
  await deps.audit(who.kind, who.actor, 'cohort_export', 'cohorts', m.cohort.id, null, {
    count: rows.length, scope: orgId ? 'organization' : 'cohort', organization_id: orgId, volumes: volumes.length, version: 'institutional', include,
    approved: counts.approved, preview: counts.preview, ...(b.format != null ? { format: exportFormat(b.format) } : {}), ...(b.content != null ? { content } : {}),
  });
  return { success: true, cohort: { id: m.cohort.id, name: m.cohort.name || null }, include, rows, volumes, skipped, counts };
}

export function adminExport(a: Admin, b: Body) {
  return cohortExport({ kind: 'admin', actor: a.email }, b);
}

export async function coordExport(c: any, b: Body) {
  // الصلاحيات من المساعد نفسه الذي يقرؤه coord.participants-export وcoord.doc-export: الصفوف بأسماء المشاركين فالقائمة
  // والتصدير شرطان (كما في تنزيل المشاركين)، وغير المعتمدة بإذن «المبادرات» وحده، والمستويات بصلاحيتها
  const perms: any = coordPermissions(c.permissions, c.template);
  if (!perms.list || !perms.export) throw new Fail('صلاحيتك لا تشمل تصدير وثائق المبادرات', 403, 'forbidden');
  requireVisible(await visibilityOfOrg(c.organization_id), 'coord_initiatives');
  return cohortExport({ kind: 'coordinator', actor: c.email || null, orgId: c.organization_id || null, scores: !!perms.scores, allStates: coordSeesAllStates(perms) }, b);
}

// الجهة بكل دفعاتها (التصدير الموحد): المنسق جهته وحدها ويُرفض طلب جهة أخرى، والمدير أي جهة. الصفوف بالقاعدة نفسها (exportRows)،
// وسطر cohort_export واحد بنطاق organization على الجهة
async function orgExport(who: Actor, b: Body, deps: any) {
  const s: any = resolveScope({ kind: who.kind, orgId: who.orgId }, { ...b, scope: 'organization' });
  if (s.error === 'forbidden') throw new Fail(who.orgId ? 'هذه الجهة ليست جهتك' : 'حسابك غير مرتبط بجهة', 403);
  if (s.error || !isUuid(s.id)) throw new Fail('حدد الجهة', 400);
  const m = await deps.orgMembers(s.id);
  if (!m) throw new Fail('الجهة غير موجودة', 404);
  const include = includeFor(who, b);
  const data = await withoutPrior(who, deps, await deps.load(m.ids, include));
  if (b.count_only === true) return countOnly(who, b, data, s.id, include, { cohort: null, organization: { id: m.org.id, name: m.org.name || null } }, m.tests, m.merged || 0);
  const content = contentOf(b);
  const consented = new Set((data.people || []).filter((p: any) => orgShared(p)).map((p: any) => p.id));
  const rows = await withoutDraftNames(who, deps, withoutContact(exportRows({ ...data, orgId: s.id, include, content, pass: await tallies(deps, data, s.id) })).map((r: any) =>
    coordCells(who, consented, r)));
  const volumes = volumesOf(rows);
  const skipped = skippedAll(who, data, s.id, rows, m.tests);
  const counts = { ...exportCounts(rows, skipped), merged: m.merged || 0 };
  await deps.audit(who.kind, who.actor, 'cohort_export', 'organizations', s.id, null, {
    count: rows.length, scope: 'organization', organization_id: s.id, volumes: volumes.length, version: 'institutional', include,
    approved: counts.approved, preview: counts.preview, ...(b.format != null ? { format: exportFormat(b.format) } : {}), ...(b.content != null ? { content } : {}),
  });
  return { success: true, cohort: null, organization: { id: m.org.id, name: m.org.name || null }, include, rows, volumes, skipped, counts };
}
