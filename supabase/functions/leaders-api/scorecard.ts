// ════════════════════════════════════════════════════════════════
// صف نتائج الدفعة وقائمة التعثر وطابور الخبراء في النظرة العامة (تصور لوحة الإدارة 2026-12-14، المراحل 2 و3 و4)
// ════════════════════════════════════════════════════════════════
// قراءة فقط من المصادر القائمة، والحساب في scorecard.js وexpert-counts.js: صفوف الخط من insightBase (insight.ts) نفسها التي
// ترسم «أين توقفوا»، و«في موعدهم» من اللقطة اليومية (cohort-pulse.ts)، وفرق الأثر من compareFor (impact.ts)، والطابور من
// نظرة المشرف (backlogSource في supervisor.ts). من يُذكَّر جماعيًا يختاره الخادم هنا (stuckTargets)، والإرسال بالمحرك الواحد
// في nudges.ts وحده بحده المشترك. لا ترحيل: «منذ متى» من تواريخ قائمة.
import { priorOrgOf } from './prior-org.ts';
import { allFor, db, Fail, must, ORG_COLS_NO_LOGO } from './core.ts';
import { coordPermissions, MIN_COHORT, splitSafe } from './logic.js';
import { insightBase } from './insight.ts';
import { lastActiveFor, whereNowFor } from './admin.ts';
import { compareFor } from './impact.ts';
import { snapshotsSince } from './cohort-pulse.ts';
import { backlogSource } from './supervisor.ts';
import { isOrgVisible } from './counting.ts';
import { visibilityOfOrg } from './visibility.ts';
import { backlogOf } from './expert-counts.js';
import { orgStages } from './org-journey.js';
import { cohortScorecard, deskRows, ORG_STUCK_REASON_KEYS, remindCounts, remindTargets, STUCK_REASON_KEYS, stuckCounts, stuckRows, withIdle } from './scorecard.js';

type Body = Record<string, any>;
const DAY = 864e5;
const STUCK_MAX = 1000;  // صفوف قائمة التعثر في الرد؛ العدد الكامل لكل دفعة في صف نتائجها

/** صفوف الخط المعدودة وقائمة التعثر كاملة: مصدر واحد للقائمة ولعدد المتعثرين في صف النتائج ولمن يذكّرهم التذكير الجماعي */
async function stuckBase(now = Date.now()) {
  const base = await insightBase(false);
  const counted = base.rows.filter(isOrgVisible);
  const ids = counted.map((p: any) => p.id as string);
  const caps = ids.length
    ? await allFor(ids, () => db.from('capstones').select('participant_id, status, submitted_at, updated_at').order('participant_id')) as any[]
    : [];
  const capstones = new Map<string, any>(caps.map((c: any) => [c.participant_id, c]));
  const stuck = stuckRows({ rows: counted, cohortOf: base.cohortOf, progress: base.progress, capstones, now });
  return { base, counted, ids, capstones, stuck };
}

/** قائمة الإدارة بالحكم الواحد (whereNowFor في admin.ts، المصدر نفسه لقائمة المشاركين): المتوقف من الخطوة بيده ولا نشاط له منذ أكثر من
 *  IDLE_WARN_DAYS، ومعه من ينتظر غيره أو سجّل قريبًا بلا وسم. failed: تعذّرت قراءة ما يُحكم به */
async function deskStuck(all: Awaited<ReturnType<typeof stuckBase>>, now: number) {
  const active = await lastActiveFor(all.counted);
  const where = await whereNowFor(all.counted, { cohortFor: all.base.cohortOfRow, active, onboarding: new Map(all.counted.map((p: any) => [p.id, p.onboarding])), now });
  return { rows: deskRows(all.stuck, { rows: all.counted, cohortOf: all.base.cohortOf, where }), failed: (where as any).failed === true };
}

/** admin.scorecard: صف لكل دفعة جارية، وقائمة التعثر (المتوقفون أولًا ثم الأقدم) */
export function adminScorecard(_a: unknown, _b: Body = {}, now = Date.now()) {
  return scorecardOf(null, now);
}

type OrgScope = { cohorts: Set<string>; org: string; activity: boolean; only: string | null; foreign: Set<string> };

/** من توقف من مشاركي الجهة في كل دفعاتهم: القائمة الواحدة للعرض وللعدّ وللتذكير (stuckTargets). دفعة تخص جهة أخرى بلا اسمها ولا معرّفها */
function orgStuck(all: Awaited<ReturnType<typeof stuckBase>>, o: { org: string; activity: boolean; only: string | null; foreign: Set<string> }, now: number) {
  const mine = all.stuck.filter((s: any) => s.organization_id === o.org);
  const list = o.activity ? withIdle(mine, { rows: all.counted.filter((p: any) => p.organization_id === o.org), cohortOf: all.base.cohortOf, now }) : mine;
  return list.map((s: any) => (s.cohort_id === 'none' || o.foreign.has(String(s.cohort_id)) ? { ...s, cohort_id: null, cohort: '' } : s))
    .filter((s: any) => !o.only || s.cohort_id === o.only);
}

/** صفوف الدفعات وقائمة التعثر بالحساب نفسه للإدارة والمنسق. scope: دفعات الجهة، ومن توقف من مشاركيها وحدهم (كما يحصرهم stuckTargets) */
async function scorecardOf(scope: OrgScope | null, now = Date.now()) {
  const all = await stuckBase(now);
  const { base, capstones } = all;
  // المنسق: صف الدفعة بأعضائها كما في لوحة الإدارة فلا يختلف رقم بين الشاشتين، وقائمة التعثر لمشاركي جهته وحدهم
  const counted = scope ? all.counted.filter((p: any) => scope.cohorts.has(String(base.cohortOfRow(p)?.id || ''))) : all.counted;
  const ids = counted.map((p: any) => p.id as string);
  const desk = scope ? null : await deskStuck(all, now);
  const stuck: any[] = scope ? orgStuck(all, scope, now) : desk!.rows;
  const stopped = stuck.filter((s: any) => s.stopped);
  // «متوقفون» في صف الدفعة عند الإدارة بالحكم الواحد. والجهة عدّها من stuck_counts لمشاركيها وحدهم
  const cohortStuck = scope ? all.stuck.filter((s: any) => scope.cohorts.has(String(s.cohort_id))) : stopped;
  const cohortList = scope ? (base.cohorts || []).filter((c: any) => scope.cohorts.has(String(c.id))) : base.cohorts;
  // كل مصدر ثانوي يتعذّر وحده فيُرد عموده null («لم يُقس بعد» أو «لا لقطة») ولا يسقط الصف
  const [snaps, compare, allSessions] = await Promise.all([
    snapshotsSince(new Date(now - 2 * DAY).toISOString().slice(0, 10)).catch((e) => { console.error('scorecard snapshots', e?.message || e); return [] as any[]; }),
    ids.length ? compareFor(ids).then((r) => r.rows).catch((e) => { console.error('scorecard impact', e?.message || e); return {}; }) : Promise.resolve({}),
    // optional-exempt: جلسات الدفعات للحضور، لا عدّ مشاركين
    db.from('workshop_sessions').select('*').not('cohort_id', 'is', null).then((r: any) => (r.error ? [] : r.data || []) as any[], () => [] as any[]),
  ]);
  const snapshots = new Map<string, any>();
  for (const s of snaps) if (!snapshots.has(s.cohort_id)) snapshots.set(s.cohort_id, s);
  // برنامج السبرنتات عند الجهة: يوم السبرنت الخاص خارج الحضور، والتأخر في خريطتها بمحطاتها لا من لقطة الإدارة (org-journey.js)
  const priv = scope ? await privateOf(cohortList) : { cohorts: new Set<string>(), requirements: new Set<string>() };
  const sessions = allSessions.filter((s: any) => !priv.requirements.has(String(s.requirement_id)));
  const held = sessions.filter((s: any) => s.starts_at && Date.parse(s.starts_at) <= now).map((s: any) => String(s.id));
  const att = held.length
    // counting-exempt: حضور جلسات الدفعة، ويُحصر بعد القراءة في أعضائها المعدودين (attendanceOf بقائمة live)
    ? await allFor(held, () => db.from('workshop_attendance').select('session_id, participant_id').order('session_id'), 'session_id').catch(() => [] as any[]) as any[]
    : [];
  const attended = new Set<string>(att.map((x: any) => `${x.session_id}|${x.participant_id}`));
  // ما أُنجز في جهة سابقة لا يُعد في صف دفعة هذه الجهة (prior-org.ts)، كما في إحصاء مبادراتها
  const prior = scope ? await priorOrgOf(counted.map((p: any) => p.id).filter((id: string) => capstones.has(id))) : new Map();
  const shown = prior.size ? new Map([...capstones].filter(([id]) => !prior.get(id)?.done)) : capstones;
  const cohorts = cohortScorecard({ rows: counted, cohortOfRow: base.cohortOfRow, cohorts: cohortList, orgName: base.orgName, snapshots, capstones: shown, compare, sessions, attended, stuck: cohortStuck, now });
  for (const x of cohorts as any[]) if (priv.cohorts.has(String(x.cohort_id))) { x.completion = null; x.in_map = true; }
  return { success: true, cohorts, stuck: stuck.slice(0, STUCK_MAX), remind_counts: remindCounts(scope ? stuck : stopped), ...(scope ? { stuck_counts: stuckCounts(stuck) } : {}),
    // عند الإدارة: المتوقفون بالحكم الواحد، وnull حين تعذّرت القراءة (لا صفر يُطمئن بلا علم)، وlisted_total كل من في القائمة
    stuck_total: scope ? stuck.length : desk!.failed ? null : stopped.length, ...(scope ? {} : { listed_total: stuck.length }), at: new Date(now).toISOString() };
}

/** دفعات فيها سبرنتات خاصة، ومتطلبات تلك السبرنتات. تعذّر القراءة يُسقط الصفحة ولا يُظهر ما يُستنتج منه */
async function privateOf(list: any[]) {
  const out = { cohorts: new Set<string>(), requirements: new Set<string>() };
  const ids = (list || []).map((c: any) => String(c.id)).filter((id) => id && id !== 'none');
  if (!ids.length) return out;
  const { journeyDefinition } = await import('./programs.ts');
  for (const c of (must(await db.from('cohorts').select('*').in('id', ids)) || []) as any[]) {
    const def: any = await journeyDefinition({}, c);
    const org = orgStages(def.stages || [], def.cohort);
    if (!org?.runs.length) continue;
    out.cohorts.add(String(c.id));
    const own = new Set(org.runs.flatMap((r: any) => r.own.map((s: any) => s.key)));
    for (const r of def.requirements || []) if (own.has(r.stage_key)) out.requirements.add(String(r.id));
  }
  return out;
}

/** جهة المنسق ودفعاتها: ما تملكه، وما يخص جهة أخرى (يُرفض ولا يُسمّى). والمفتوحة العامة التي فيها مشاركوها تُقبل */
async function coordScope(c: any) {
  const perms = coordPermissions(c.permissions, c.template);
  const { data: org } = await db.from('organizations').select(ORG_COLS_NO_LOGO).eq('id', c.organization_id).maybeSingle();
  if (!org) throw new Fail('الجهة غير موجودة', 404);
  const rows = (must(await db.from('cohorts').select('id, organization_id')) ?? []) as any[];
  const own = new Set(rows.filter((x) => x.organization_id === org.id).map((x) => String(x.id)));
  const foreign = new Set(rows.filter((x) => x.organization_id && x.organization_id !== org.id).map((x) => String(x.id)));
  const known = new Set(rows.map((x) => String(x.id)));
  return { org, perms, own, foreign, allowed: (id: unknown) => known.has(String(id)) && !foreign.has(String(id)) };
}

/**
 * coord.scorecard: صف النتائج لدفعات جهة المنسق وحدها (تصور لوحة الإدارة 2026-12-14، المرحلة 5) بالحساب نفسه في لوحة الإدارة،
 * وقائمة من توقف من مشاركيها كلهم. cohort_id اختياري ويُرفض ما يخص جهة أخرى. remind: حال التذكير (إيقاف الإدارة وما بقي من حد اليوم)
 */
export async function coordScorecard(c: any, b: Body = {}, now = Date.now()) {
  const { org, perms, own, foreign, allowed } = await coordScope(c);
  if (!perms.list) throw new Fail('صف الدفعات لمن يرى قائمة المشاركين', 403, 'forbidden');
  if (b.cohort_id && !allowed(b.cohort_id)) throw new Fail('دفعات جهتك وحدها', 403, 'forbidden');
  const only = b.cohort_id ? String(b.cohort_id) : null;
  const enabled = org.coord_nudges !== false;
  const { coordLeft } = await import('./nudges.ts');
  const [left, vis, r] = await Promise.all([
    enabled ? coordLeft(org.id) : 0,
    visibilityOfOrg(String(org.id)),
    scorecardOf({ org: String(org.id), cohorts: only ? new Set([...own].filter((x) => x === only)) : own, activity: !!perms.activity, only, foreign }, now),
  ]);
  // المنسق لا يرى اسم الجهة لكل صف (جهته وحدها)، ولا ما لا يخصه من الأعمدة الإدارية
  // ولا متوسطًا دون الحد الأدنى (قاعدة أثر الجهة نفسها، impactFor): يبقى عدد من قيسوا وحده. ولا المبادرات حين يحجبها مفتاح الرؤية
  const mean = (x: any) => (x && x.n < MIN_COHORT ? { n: x.n, min: MIN_COHORT } : x);
  return { ...r, cohorts: r.cohorts.map((x: any) => ({ ...x, org: null, impact: mean(x.impact), rater: mean(x.rater), initiatives: vis.coord_initiatives ? x.initiatives : null })), remind: { enabled, left } };
}

/** ما يصل مع فتح الصفحة (coord.me): من يرى القائمة يصله الصف وقائمة من توقف، ومن له الأرقام المجمّعة وحدها يصله العدد بلا اسم ولا صف.
 *  ولا يُفصل بالدفعة إلا إن خلت كل مجموعة أو بلغت الحد الأدنى (splitSafe): صف صغير بلا اسم دفعته يبقى صفًا وحده، والباقي يكشفه */
export async function coordOverview(c: any, now = Date.now()) {
  const { org, perms, foreign } = await coordScope(c);
  if (perms.list) return coordScorecard(c, {}, now);
  const all = await stuckBase(now);
  const stuck = orgStuck(all, { org: String(org.id), activity: !!perms.activity, only: null, foreign }, now);
  const size = new Map<string, number>();
  for (const p of all.counted) if (p.organization_id === org.id) {
    const key = String(all.base.cohortOf(p).key), k = key === 'none' || foreign.has(key) ? '' : key;
    size.set(k, (size.get(k) || 0) + 1);
  }
  const counts = stuckCounts(splitSafe([...size.values()]) ? stuck : stuck.map((s: any) => ({ ...s, cohort_id: null })));
  return { success: true, aggregate: true, cohorts: [], stuck: [], stuck_total: stuck.length, stuck_counts: counts, at: new Date(now).toISOString() };
}

/** admin.expert-backlog: لكل محكّم ما ينتظر قراره وعمر أقدمه وما تجاوز مهلته */
export async function adminExpertBacklog(_a: unknown, _b: Body = {}, now = Date.now()) {
  const { items, rows } = await backlogSource();
  return { success: true, experts: backlogOf(items, rows, now) };
}

const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/i.test(String(v || ''));
const pickReason = (v: unknown) => (STUCK_REASON_KEYS.includes(String(v || '')) ? String(v) : '');

/**
 * من يُذكَّر من قائمة التعثر باختيار الدفعة والسبب (admin.remind-stuck وcoord.remind-stuck، والإرسال في nudges.ts وحده):
 * ما على المشارك وحده. who: منسق الجهة، فالقائمة قائمة صفحته نفسها (orgStuck): مشاركو جهته وحدهم، ودفعة جهة أخرى تُرفض
 */
export async function stuckTargets(b: Body, who: any = null) {
  if (!who) {
    const cohort_id = isUuid(b.cohort_id) ? String(b.cohort_id) : '';
    const reason = pickReason(b.reason);
    if (b.cohort_id && !cohort_id) throw new Fail('الدفعة غير صحيحة');
    if (!cohort_id && !reason) throw new Fail('اختر الدفعة أو السبب');
    const now = Date.now();
    return remindTargets((await deskStuck(await stuckBase(now), now)).rows.filter((s: any) => s.stopped), { cohort_id, reason });
  }
  const { org, perms, foreign, allowed } = await coordScope(who);
  if (b.cohort_id && !allowed(b.cohort_id)) throw new Fail('تذكّر متعثري دفعات جهتك وحدها', 403, 'forbidden');
  // سبب مجهول يُرفض ولا يُقرأ «كل الأسباب»
  if (b.reason && !ORG_STUCK_REASON_KEYS.includes(String(b.reason))) throw new Fail('السبب غير صحيح');
  const now = Date.now();
  const list = orgStuck(await stuckBase(now), { org: String(org.id), activity: !!perms.activity, only: b.cohort_id ? String(b.cohort_id) : null, foreign }, now);
  return remindTargets(list, { reason: String(b.reason || '') });
}
