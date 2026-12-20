// ════════════════════════════════════════════════════════════════
// صف نتائج الدفعة وقائمة التعثر وطابور الخبراء في النظرة العامة (تصور لوحة الإدارة 2026-12-14، المراحل 2 و3 و4)
// ════════════════════════════════════════════════════════════════
// قراءة فقط من المصادر القائمة، والحساب في scorecard.js وexpert-counts.js: صفوف الخط من insightBase (insight.ts) نفسها التي
// ترسم «أين توقفوا»، و«في موعدهم» من اللقطة اليومية (cohort-pulse.ts)، وفرق الأثر من compareFor (impact.ts)، والطابور من
// نظرة المشرف (backlogSource في supervisor.ts). من يُذكَّر جماعيًا يختاره الخادم هنا (stuckTargets)، والإرسال بالمحرك الواحد
// في nudges.ts وحده بحده المشترك. لا ترحيل: «منذ متى» من تواريخ قائمة.
import { allFor, db, Fail, must, ORG_COLS_NO_LOGO } from './core.ts';
import { coordPermissions } from './logic.js';
import { insightBase } from './insight.ts';
import { compareFor } from './impact.ts';
import { snapshotsSince } from './cohort-pulse.ts';
import { backlogSource } from './supervisor.ts';
import { isOrgVisible } from './counting.ts';
import { backlogOf } from './expert-counts.js';
import { cohortScorecard, remindCounts, remindTargets, STUCK_REASON_KEYS, stuckRows } from './scorecard.js';

type Body = Record<string, any>;
const DAY = 864e5;
const STUCK_MAX = 300;   // صفوف قائمة التعثر في الرد؛ العدد الكامل لكل دفعة في صف نتائجها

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

/** admin.scorecard: صف لكل دفعة جارية، وقائمة التعثر (الأقدم أولًا) */
export function adminScorecard(_a: unknown, _b: Body = {}, now = Date.now()) {
  return scorecardOf(null, now);
}

/** صفوف الدفعات وقائمة التعثر بالحساب نفسه للإدارة والمنسق. scope: دفعات الجهة ومتعثروها وحدهم (كما يحصرهم stuckTargets) */
async function scorecardOf(scope: { cohorts: Set<string>; org: string } | null, now = Date.now()) {
  const all = await stuckBase(now);
  const { base, capstones } = all;
  // المنسق: صف الدفعة بأعضائها كما في لوحة الإدارة فلا يختلف رقم بين الشاشتين، وقائمة التعثر لمشاركي جهته وحدهم
  const counted = scope ? all.counted.filter((p: any) => scope.cohorts.has(String(base.cohortOfRow(p)?.id || ''))) : all.counted;
  const ids = counted.map((p: any) => p.id as string);
  const stuck = scope ? all.stuck.filter((s: any) => s.organization_id === scope.org && scope.cohorts.has(String(s.cohort_id))) : all.stuck;
  // صف الدفعة يعدّ متعثريها كلهم كما في لوحة الإدارة، والقائمة لمشاركي جهته وحدهم
  const cohortStuck = scope ? all.stuck.filter((s: any) => scope.cohorts.has(String(s.cohort_id))) : all.stuck;
  const cohortList = scope ? (base.cohorts || []).filter((c: any) => scope.cohorts.has(String(c.id))) : base.cohorts;
  // كل مصدر ثانوي يتعذّر وحده فيُرد عموده null («لم يُقس بعد» أو «لا لقطة») ولا يسقط الصف
  const [snaps, compare, sessions] = await Promise.all([
    snapshotsSince(new Date(now - 2 * DAY).toISOString().slice(0, 10)).catch((e) => { console.error('scorecard snapshots', e?.message || e); return [] as any[]; }),
    ids.length ? compareFor(ids).then((r) => r.rows).catch((e) => { console.error('scorecard impact', e?.message || e); return {}; }) : Promise.resolve({}),
    // optional-exempt: جلسات الدفعات للحضور، لا عدّ مشاركين
    db.from('workshop_sessions').select('*').not('cohort_id', 'is', null).then((r: any) => (r.error ? [] : r.data || []) as any[], () => [] as any[]),
  ]);
  const snapshots = new Map<string, any>();
  for (const s of snaps) if (!snapshots.has(s.cohort_id)) snapshots.set(s.cohort_id, s);
  const held = sessions.filter((s: any) => s.starts_at && Date.parse(s.starts_at) <= now).map((s: any) => String(s.id));
  const att = held.length
    // counting-exempt: حضور جلسات الدفعة، ويُحصر بعد القراءة في أعضائها المعدودين (attendanceOf بقائمة live)
    ? await allFor(held, () => db.from('workshop_attendance').select('session_id, participant_id').order('session_id'), 'session_id').catch(() => [] as any[]) as any[]
    : [];
  const attended = new Set<string>(att.map((x: any) => `${x.session_id}|${x.participant_id}`));
  const cohorts = cohortScorecard({ rows: counted, cohortOfRow: base.cohortOfRow, cohorts: cohortList, orgName: base.orgName, snapshots, capstones, compare, sessions, attended, stuck: cohortStuck, now });
  return { success: true, cohorts, stuck: stuck.slice(0, STUCK_MAX), remind_counts: remindCounts(stuck), stuck_total: stuck.length, at: new Date(now).toISOString() };
}

/** دفعات جهة المنسق، بصلاحية التذكير نفسها (coord.remind-stuck): من يرى قائمة المشاركين وحده */
async function coordScope(c: any) {
  const perms = coordPermissions(c.permissions, c.template);
  if (!perms.list) throw new Fail('صف الدفعات لمن يرى قائمة المشاركين', 403, 'forbidden');
  const { data: org } = await db.from('organizations').select(ORG_COLS_NO_LOGO).eq('id', c.organization_id).maybeSingle();
  if (!org) throw new Fail('الجهة غير موجودة', 404);
  const cohorts = new Set(((must(await db.from('cohorts').select('id, organization_id').eq('organization_id', org.id)) ?? []) as any[]).map((x) => String(x.id)));
  return { org, cohorts };
}

/**
 * coord.scorecard: صف النتائج وقائمة التعثر لدفعات جهة المنسق وحدها (تصور لوحة الإدارة 2026-12-14، المرحلة 5)، بالحساب نفسه
 * في لوحة الإدارة. cohort_id اختياري ويُرفض ما ليس لجهته. remind: حال التذكير الجماعي (إيقاف الإدارة وما بقي من حد اليوم)
 */
export async function coordScorecard(c: any, b: Body = {}, now = Date.now()) {
  const { org, cohorts } = await coordScope(c);
  if (b.cohort_id && !cohorts.has(String(b.cohort_id))) throw new Fail('دفعات جهتك وحدها', 403, 'forbidden');
  const scope = { org: String(org.id), cohorts: b.cohort_id ? new Set([String(b.cohort_id)]) : cohorts };
  const enabled = org.coord_nudges !== false;
  const { coordLeft } = await import('./nudges.ts');
  const left = enabled ? await coordLeft(org.id) : 0;
  if (!cohorts.size) return { success: true, cohorts: [], stuck: [], stuck_total: 0, at: new Date(now).toISOString(), remind: { enabled, left } };
  const r = await scorecardOf(scope, now);
  // المنسق لا يرى اسم الجهة لكل صف (جهته وحدها)، ولا ما لا يخصه من الأعمدة الإدارية
  return { ...r, cohorts: r.cohorts.map((x: any) => ({ ...x, org: null })), remind: { enabled, left } };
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
 * ما على المشارك وحده. org: منسق الجهة، فتُحصر الدفعات في ما تملكه جهته ويُرفض غيرها، والمشاركون في جهته
 */
export async function stuckTargets(b: Body, org: { id: string } | null = null) {
  const cohort_id = isUuid(b.cohort_id) ? String(b.cohort_id) : '';
  const reason = pickReason(b.reason);
  let allowed: Set<string> | null = null;
  if (org) {
    allowed = new Set(((must(await db.from('cohorts').select('id, organization_id').eq('organization_id', org.id)) ?? []) as any[]).map((x) => String(x.id)));
    if (b.cohort_id && !allowed.has(String(b.cohort_id))) throw new Fail('تذكّر متعثري دفعات جهتك وحدها', 403, 'forbidden');
    if (!allowed.size) throw new Fail('لا دفعات لجهتك بعد', 404);
  } else if (b.cohort_id && !cohort_id) throw new Fail('الدفعة غير صحيحة');
  else if (!cohort_id && !reason) throw new Fail('اختر الدفعة أو السبب');
  const { stuck } = await stuckBase();
  return remindTargets(org ? stuck.filter((s: any) => s.organization_id === org.id) : stuck, { cohort_id, reason, allowed });
}
