// ════════════════════════════════════════════════════════════════
// شبكة الأيام (باني الرحلة v4، المرحلة 1 «الندوة»): القراءة والمولّد و«كرّر لمجموعة» والإلغاء، والعد بالأيام للمشارك
// ════════════════════════════════════════════════════════════════
// القواعد النقية في nadwa-days.js. هنا القاعدة وحدها. الترحيل 20261201500000:
// قبله daysReady() = false: الشبكة تقول «غير مفعّلة بعد»، وتُرفض كتاباتها بـnot_migrated، ولا يُقرأ عمود جديد، والعد كما كان.
// المصدر الواحد لمواعيد الأيام: workshop_sessions بمفتاح اليوم، ويكتبها طريق واحد (writeDays): تحقق حقول الجلسة نفسه الذي
// يستعمله حفظ الجلسة (activities.ts: sessionFields وcleanCapacity)، ثم الدالة workshop_days_apply في معاملة واحدة.
// العد بالأيام يُشتق من وجود المفاتيح في جلسات النشاط، بلا علَم مخزّن. الأيام لا تُحذف من هنا أبدًا: تُلغى أو تُنقل، والحضور يبقى.
import { audit, db, Fail, must, randomToken } from './core.ts';
import { missingColumn } from './missing-column.ts';
import { cohortDefinition, journeyApproved } from './logic.js';
import { defOf } from './programs.ts';
import { cohortPlan, planOffKeys, planSchedule } from './stage-windows.js';
import { isSprint } from './sprint.js';
import { cleanCapacity, dayMail, dayMailPreview, type DayKind, sessionFields } from './activities.ts';
import { appSettings } from './settings.ts';
import { blockedConflicts, cleanDayEdit, cleanGenerator, cleanOverride, CONFLICT_FAIL_AR, dayConflicts, dayMailOf, copyDays, crossGroupRefusal, CROSS_GROUP_AR, dayLocked, DAYS_MAX, DAYS_NOT_READY_AR, dayOrder, generateDays, mergeDays, nextDayFrom, planSummaryAr, redistributeDays, riyadhDayOf, sprintDayItems, sprintGroupPlan, sprintSummaryAr, SPRINT_WEEKDAYS } from './nadwa-days.js';

type Body = Record<string, any>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const DAY_COLS = 'group_id, day_key, day_goal_ar';

let ready = false;
/** هل رُحّلت أعمدة الأيام؟ «موجود» يُحفظ، و«غير موجود» يُعاد سؤاله في كل طلب */
export async function daysReady(strict = false): Promise<boolean> {
  if (ready) return true;
  // optional-exempt: سؤال هل أعمدة الأيام موجودة، لا قراءة جلسات
  const { error: err } = await db.from('workshop_sessions').select(DAY_COLS).limit(1);
  if (err && !missingColumn(err)) { if (strict) throw err; console.error('nadwa days', err.message); }
  ready = !err;
  return ready;
}
export function resetDaysReady() { ready = false; moved = false; }
let moved = false;
/** هل رُحّل عمود الموعد السابق لليوم المنقول (20261201600000)؟ قبله يُنقل اليوم ويُبلَّغ بلا «نُقل إلى» */
export async function movedReady(): Promise<boolean> {
  if (moved) return true;
  // optional-exempt: سؤال هل العمود موجود، لا قراءة جلسات
  const { error: err } = await db.from('workshop_sessions').select('day_moved_from').limit(1);
  if (err && !missingColumn(err)) console.error('day moved', err.message);
  moved = !err;
  return moved;
}

// ── تعارض المواعيد (المرحلة د): المدرب نفسه أو المكان نفسه في وقت متداخل، في كل الجلسات القائمة ──
// تنبيه بتفاصيله. المعاينة تعرضه، والحفظ يُرفض بـday_conflict إلا بسبب مكتوب (override_reason) يُسجَّل في السجل
const CONFLICT_SCAN = 500;
const blockedRanges = async () => (await appSettings()).blackout.ranges as any[];
export async function conflictsFor(days: any[], skip: string[] = []) {
  const dated = days.filter((d) => d && d.active !== false && d.starts_at && d.ends_at);
  if (!dated.length) return [];
  const from = dated.map((d) => d.starts_at).sort()[0];
  const to = dated.map((d) => d.ends_at).sort().pop();
  // optional-exempt: جلسات متداخلة الوقت لفحص التعارض (مدرب ومكان)، لا عدّ
  const { data, error } = await db.from('workshop_sessions').select('id, title_ar, starts_at, ends_at, expert_id, location_ar, mode, cohort_id, active')
    .eq('active', true).lt('starts_at', new Date(Date.parse(to)).toISOString()).gt('ends_at', new Date(Date.parse(from)).toISOString()).order('starts_at').limit(CONFLICT_SCAN);
  // الفحص لا يمر صامتًا: تعذّر القراءة يوقف الحفظ، وبلوغ السقف يُذكر في السجل
  if (error) { console.error('day conflicts', error.message); throw new Fail('تعذّر فحص تعارض المواعيد. لم يُحفظ شيء، حاول بعد قليل', 503, 'conflict_check'); }
  if ((data || []).length >= CONFLICT_SCAN) console.warn('day conflicts: scan cap reached', CONFLICT_SCAN);
  const others = (data || []) as any[];
  const blocked = await blockedRanges();
  const seen = new Set<string>();
  const out: any[] = [];
  for (const d of dated) {
    for (const c of [...dayConflicts(d, others, skip), ...blockedConflicts(d, blocked)]) {
      const k = `${d.day_key || d.id}|${c.id}|${c.kind}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ ...c, day_key: d.day_key || null });
    }
  }
  const cids = [...new Set(out.map((c) => c.cohort_id).filter(Boolean))];
  const names = cids.length ? Object.fromEntries((((await db.from('cohorts').select('id, name').in('id', cids)).data || []) as any[]).map((c) => [c.id, c.name])) : {};
  return out.map((c) => ({ ...c, cohort: names[c.cohort_id] || null }));
}
/** التعارض قبل الكتابة: بلا تعارض يمر، ومعه سبب يمر ويُعاد ليُسجَّل، وبلا سبب يُرفض بتفاصيله */
function conflictGate(conflicts: any[], b: Body): string | null {
  if (!conflicts.length) return null;
  const why = cleanOverride(b.override_reason);
  if (!why) throw new Fail(CONFLICT_FAIL_AR, 409, 'day_conflict', { conflicts });
  return why;
}
async function auditOverride(a: any, entity: string, id: string, why: string | null, conflicts: any[]) {
  if (!why) return;
  await audit('admin', a.email, 'workshop.day-conflict', entity, id, null, { reason: why, conflicts: conflicts.slice(0, 50).map((c) => ({ id: c.id, kind: c.kind, day_key: c.day_key, starts_at: c.starts_at })) });
}
const notReady = () => new Fail(DAYS_NOT_READY_AR, 409, 'not_migrated');

/** مجموعة المشارك للعد بالأيام، أو null (لا ترحيل، أو بلا مجموعة) فيبقى العد القديم. العد بالأيام نفسه مشتق: لا يُفعَّل
 * إلا لنشاط في جلساته مفاتيح أيام (workshopStatus في logic.js)، فلا علَم يُخزَّن ولا ينحرف عن الأيام */
// strict: تعذّر القراءة يُرمى (ملف التقويم لا يخرج بأيام غير مجموعته)
export async function dayGroupFor(participantId: string, cohortId: string | null, strict = false): Promise<string | null> {
  if (!cohortId || !(await daysReady(strict))) return null;
  const m = await db.from('cohort_group_members').select('group_id').eq('cohort_id', cohortId).eq('participant_id', participantId).maybeSingle();
  if (m.error) { if (strict) throw m.error; console.error('day group', m.error.message); return null; }
  return (m.data as any)?.group_id || null;
}

/** حارس التسجيل الذاتي: يوم مجموعة أخرى يُقبل بالمفتاح نفسه وسعة متاحة، وإلا فقرار المشرف بالتسجيل اليدوي */
export async function dayGuard(p: any, s: any) {
  if (!s?.group_id || !s.cohort_id) return;
  const group = await dayGroupFor(p.id, s.cohort_id);
  if (!group || group === s.group_id) return;
  // optional-exempt: مفاتيح أيام مجموعته للقبول لا للعد؛ العد في workshopStatus بـcountedSessions
  const mine = (must(await db.from('workshop_sessions').select('day_key').eq('requirement_id', s.requirement_id).eq('cohort_id', s.cohort_id).eq('group_id', group).eq('active', true)) ?? []) as any[];
  const keys = new Set(mine.map((r) => r.day_key).filter(Boolean));
  let n = 0;
  if (s.capacity != null) {
    // counting-exempt: امتلاء القاعة بمن حضر فعلًا أيًا كان، كحارس الحذف
    const { count } = await db.from('workshop_attendance').select('session_id', { count: 'exact', head: true }).eq('session_id', s.id);
    n = count || 0;
  }
  const why = crossGroupRefusal(s, group, keys, n);
  if (why) throw new Fail(CROSS_GROUP_AR[why], 409, `day_${why}`);
}

async function cohortOf(id: unknown) {
  const c = must(await db.from('cohorts').select('id, program_id, name, advisor_expert_id').eq('id', String(id || '')).maybeSingle()) as any;
  if (!c) throw new Fail('الدفعة غير موجودة', 404);
  return c;
}
async function workshopReqs(c: any) {
  return (must(await db.from('stage_requirements').select('id, title_ar, stage_key, active').eq('program_id', c.program_id).eq('kind', 'workshop')) ?? []) as any[];
}

/** شبكة الأيام: المجموعات صفوف والأيام أعمدة، لمتطلب حضور واحد */
export async function grid(b: Body) {
  const ok = await daysReady();
  if (!ok) return { success: true, ready: false, message: DAYS_NOT_READY_AR };
  const c = await cohortOf(b.cohort_id);
  const reqs = (await workshopReqs(c)).filter((r) => r.active !== false);
  const req = reqs.find((r) => r.id === b.requirement_id) || reqs[0] || null;
  const [groups, team] = await Promise.all([
    db.from('cohort_groups').select('id, name, sort').eq('cohort_id', c.id).order('sort'),
    db.from('cohort_experts').select('expert_id').eq('cohort_id', c.id),
  ]);
  const tids = [...new Set([c.advisor_expert_id, ...(((team.data || []) as any[]).map((t) => t.expert_id))].filter(Boolean))];
  const names = tids.length ? (((await db.from('experts').select('id, full_name, status, roles').in('id', tids)).data || []) as any[]).filter(journeyApproved) : [];
  const base = { success: true, ready: true, cohort: { id: c.id, name: c.name }, requirements: reqs.map((r) => ({ id: r.id, title: r.title_ar })),
    groups: (groups.data || []) as any[], trainers: names.map((e) => ({ id: e.id, full_name: e.full_name })) };
  if (!req) return { ...base, by_day: false, requirement_id: null, days: [] };
  // optional-exempt: شبكة الإدارة تعرض كل يوم بوسمه، ولا تعدّ
  const rows = (must(await db.from('workshop_sessions').select(`id, title_ar, starts_at, ends_at, mode, join_url, location_ar, capacity, expert_id, active, invited_at, ${DAY_COLS}`)
    .eq('requirement_id', req.id).eq('cohort_id', c.id).not('day_key', 'is', null)) ?? []) as any[];
  // counting-exempt: عدد الحاضرين في خلية الإدارة لكل يوم، كما في حارس الحذف (أي صف حضور)
  const att = rows.length ? ((await db.from('workshop_attendance').select('session_id').in('session_id', rows.map((r) => r.id))).data || []) as any[] : [];
  const n: Record<string, number> = {};
  for (const a of att) n[a.session_id] = (n[a.session_id] || 0) + 1;
  const keys = [...new Set(rows.map((r) => r.day_key))].sort((x, y) => dayOrder(x) - dayOrder(y));
  // العد بالأيام مشتق: يعمل لهذا النشاط متى كان فيه يوم بمفتاح قائم (كما في workshopStatus)
  return { ...base, by_day: rows.some((r) => r.active !== false), requirement_id: req.id, keys, days: rows.map((r) => ({ ...r, attended: n[r.id] || 0 })) };
}

async function groupDays(c: any, reqId: string, groupId: string) {
  // optional-exempt: أيام المجموعة للدمج (نقل وإلغاء)، لا عدّ
  return (must(await db.from('workshop_sessions').select(`id, starts_at, ends_at, active, ${DAY_COLS}`).eq('requirement_id', reqId).eq('cohort_id', c.id).eq('group_id', groupId)) ?? []) as any[];
}
export async function attendanceOf(ids: string[]) {
  if (!ids.length) return {};
  // counting-exempt: أي حضور يقفل اليوم عن النقل والإلغاء، كحارس الحذف
  const rows = ((await db.from('workshop_attendance').select('session_id').in('session_id', ids)).data || []) as any[];
  const n: Record<string, number> = {};
  for (const a of rows) n[a.session_id] = (n[a.session_id] || 0) + 1;
  return n;
}
async function checkTarget(c: any, b: Body, groupField = 'group_id') {
  const reqs = await workshopReqs(c);
  const req = reqs.find((r) => r.id === b.requirement_id && r.active !== false);
  if (!req) throw new Fail('اختر نشاط الحضور من برنامج الدفعة', 400, 'requirement');
  const gid = String(b[groupField] || '');
  if (!UUID.test(gid)) throw new Fail('اختر المجموعة', 400, 'group');
  const g = must(await db.from('cohort_groups').select('id, name').eq('id', gid).eq('cohort_id', c.id).maybeSingle()) as any;
  if (!g) throw new Fail('المجموعة ليست من هذه الدفعة', 400, 'group');
  return { req, g };
}
async function trainerOk(c: any, id: string | null) {
  if (!id) return null;
  const t = must(await db.from('cohort_experts').select('expert_id').eq('cohort_id', c.id).eq('expert_id', id).maybeSingle()) as any;
  if (!t && c.advisor_expert_id !== id) throw new Fail('المدرب ليس من فريق هذه الدفعة', 400, 'trainer');
  return id;
}

const DAY_FIELDS = ['title_ar', 'starts_at', 'ends_at', 'mode', 'join_url', 'location_ar', 'capacity', 'expert_id', 'day_key', 'day_goal_ar', 'active'];
/** يوم كامل بتحقق حفظ الجلسة نفسه (sessionFields وcleanCapacity)، فلا يُكتب يوم لا يقبله نموذج الجلسة */
export function checkedDay(day: Body): Body {
  const out: Body = { ...sessionFields(day), capacity: cleanCapacity(day.capacity), expert_id: day.expert_id || null, day_key: day.day_key, day_goal_ar: day.day_goal_ar ?? null };
  if ('active' in day) out.active = day.active !== false;
  return out;
}

/** الطريق الوحيد لكتابة الأيام: الخطة كلها في معاملة الدالة workshop_days_apply. إن فشلت خطوة لم يُكتب شيء */
async function writeDays(cohortId: string, reqId: string | null, groupId: string | null, plan: any[]) {
  const ops = opsOf(plan);
  if (!ops.length) return 0;
  return written(await db.rpc('workshop_days_apply', { p_cohort: cohortId, p_requirement: reqId, p_group: groupId, p_ops: ops }));
}
/** أيام أكثر من نشاط أو مجموعة معًا: الكاتب نفسه لكل منها داخل معاملة واحدة (workshop_days_apply_many، الترحيل 20261222110000)،
 * فإما كلها وإما لا شيء. قبل الترحيل يُرد not_migrated بلا كتابة، وما كان لنشاط ومجموعة واحدة يمر بالكاتب القائم */
async function writeSets(cohortId: string, sets: { requirement: string; group: string; plan: any[] }[]) {
  const live = sets.map((x) => ({ requirement: x.requirement, group: x.group, ops: opsOf(x.plan) })).filter((x) => x.ops.length);
  if (!live.length) return 0;
  if (live.length === 1) return written(await db.rpc('workshop_days_apply', { p_cohort: cohortId, p_requirement: live[0].requirement, p_group: live[0].group, p_ops: live[0].ops }));
  return written(await db.rpc('workshop_days_apply_many', { p_cohort: cohortId, p_sets: live }));
}
const opsOf = (plan: any[]) => plan.filter((p) => p.op !== 'keep').map((p) => (p.op === 'create' ? { op: 'create', day: checkedDay(p.day), secret: randomToken(32) }
  : p.op === 'update' ? { op: 'update', id: p.id, day: p.full === false ? p.day : pick(checkedDay(p.day)) } : { op: 'cancel', id: p.id }));
function written({ data, error }: { data: any; error: any }) {
  if (!error) return Number(data) || 0;
  const code = String((error as any).code || '');
  if (code === 'PGRST202' || code === '42883') throw notReady();
  if (code === '23505') throw new Fail('يوم بهذا المفتاح موجود لهذه المجموعة. لم يُحفظ شيء', 409, 'day_duplicate');
  if (code === 'P0002') throw new Fail('يوم ليس من هذه الدفعة أو المجموعة. لم يُحفظ شيء', 409, 'day_scope');
  console.error('workshop days', error.message);
  throw new Fail('تعذّر حفظ الأيام. لم يُحفظ شيء', 500);
}
const pick = (d: Body) => Object.fromEntries(Object.entries(d).filter(([k]) => DAY_FIELDS.includes(k)));

/** تعارضات ما تكتبه الخطة (الإنشاء والتحديث)، بلا مقارنة بأيام تعيد الخطة نفسها كتابتها */
async function planConflicts(plan: any[], _existing: any[] = []) {
  // الأيام القائمة التي لا تعيد الخطة كتابتها تُقارن كغيرها، والأيام الجديدة في الخطة نفسها يُقارن بعضها ببعض
  const touched = plan.filter((p) => p.op === 'create' || p.op === 'update');
  const skip = plan.map((p) => p.id).filter(Boolean);
  // uid: مميز اليوم الجديد حين تجمع الخطة أكثر من نشاط أو مجموعة، فمفتاح «يوم 1» يتكرر بينها
  const days = touched.map((p, i) => ({ ...p.day, id: p.id || `new:${p.uid || p.day?.day_key || i}` }));
  const out = await conflictsFor(days.map((d) => (String(d.id).startsWith('new:') ? { ...d, id: undefined } : d)), skip);
  const seen = new Set<string>();
  for (const d of days) {
    for (const c of dayConflicts(d, days)) {
      const k = [d.id, c.id].sort().join('|') + c.kind;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ ...c, id: String(c.id).startsWith('new:') ? null : c.id, day_key: d.day_key || null, cohort: null });
    }
  }
  return out;
}
async function applyPlan(a: any, c: any, reqId: string, groupId: string, plan: any[], b: Body = {}, conflicts: any[] = []) {
  const now = new Date().toISOString();
  const why = conflictGate(conflicts, b);
  await writeDays(c.id, reqId, groupId, plan);
  await auditOverride(a, 'cohorts', c.id, why, conflicts);
  await audit('admin', a.email, 'workshop.days', 'cohorts', c.id, null, { requirement_id: reqId, group_id: groupId, at: now, ops: plan.map((p) => ({ op: p.op, key: p.day?.day_key, id: p.id || null })) });
}

/** المولّد لمجموعة (والكاتب الوحيد لأيام مولد الرحلة): معاينة (preview) ثم حفظ. الأيام القائمة تُنقل أو تُلغى أو تبقى (mergeDays) */
export async function generate(a: any, b: Body) {
  if (!(await daysReady())) throw notReady();
  if (b.scope === 'sprints') return generateSprints(a, b);
  const c = await cohortOf(b.cohort_id);
  const { req, g } = await checkTarget(c, b);
  const gen = cleanGenerator(b);
  if ('error' in gen) throw new Fail(String(gen.error));
  await trainerOk(c, (gen as any).expert_id);
  const existing = await groupDays(c, req.id, g.id);
  const att = await attendanceOf(existing.map((s) => s.id));
  // «أعد توزيع ما لم يبدأ» (redistribute): ما بدأ أو فيه حضور يبقى، والباقي يوزَّع من الغد. الكاتب نفسه بعده
  const plan0 = { ...gen, blocked: await blockedRanges() } as any;
  const next = b.redistribute === true ? redistributeDays(plan0, existing, att) : generateDays(plan0);
  const plan = mergeDays(next, existing, att);
  const summary = planSummaryAr(plan);
  const conflicts = await planConflicts(plan, existing);
  if (b.preview === true) return { success: true, preview: true, summary, conflicts, plan: plan.map((p) => ({ op: p.op, key: p.day.day_key, starts_at: p.day.starts_at, why: p.why || null })) };
  await applyPlan(a, c, req.id, g.id, plan, b, conflicts);
  return { success: true, summary };
}

const DAY_ISO = /^\d{4}-\d{2}-\d{2}$/;
/** أيام السبرنتات كلها في طلب واحد: كل نشاط حضور في سبرنت ويوم الختام، لكل مجموعة، كل يوم داخل نافذة مرحلته من خطة الدفعة
 * المحفوظة. معاينة ثم حفظ، والحفظ كله أو لا شيء (writeSets). الأنشطة والنوافذ والأعداد من تعريف الدفعة هنا لا من الطلب.
 * الطلب: weekdays وmode وtime اختيارية، وgroup_ids لبعض المجموعات، وwindows للمعاينة وحدها (خطة لم تُحفظ بعد) */
async function generateSprints(a: any, b: Body) {
  const c = must(await db.from('cohorts').select('*').eq('id', String(b.cohort_id || '')).maybeSingle()) as any;
  if (!c) throw new Fail('الدفعة غير موجودة', 404);
  const def = cohortDefinition({ live: await defOf(c.program_version_id, c.program_id), version: null, cohort: null });
  const stages = [...(def.stages || [])].sort((x: any, y: any) => (x.sort ?? 0) - (y.sort ?? 0));
  const off = planOffKeys(planSchedule(c));
  if (!stages.some((s: any) => isSprint(s) && !off.has(s.key))) throw new Fail('برنامج هذه الدفعة بلا سبرنتات. ولّد أيامها من شبكة الأيام', 400, 'no_sprints');
  const preview = b.preview === true;
  let windows: Record<string, any> = cohortPlan(stages, c).windows;
  if (preview && b.windows && typeof b.windows === 'object') {
    windows = Object.fromEntries(Object.entries(b.windows as Record<string, any>).filter(([, w]) => DAY_ISO.test(String(w?.from || '')) && DAY_ISO.test(String(w?.to || '')) && w.from <= w.to)
      .map(([k, w]) => [k, { from: String(w.from), to: String(w.to) }]));
  }
  const weekdays = b.weekdays === undefined || b.weekdays === null ? [...SPRINT_WEEKDAYS]
    : [...new Set((Array.isArray(b.weekdays) ? b.weekdays : []).map(Number).filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6))] as number[];
  if (!weekdays.length) throw new Fail('اختر يومًا واحدًا من الأسبوع على الأقل');
  if (b.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(b.time))) throw new Fail('صيغة الوقت غير صحيحة');
  const mode = b.mode === 'online' || b.mode === 'in_person' ? b.mode : null;
  // default_mode: طريقة اليوم الجديد (نوع الرحلة في المعالج)، فلا تغيّر يومًا قائمًا ضبطه المدير. وmode صريح يسري على الكل
  const fresh = b.default_mode === 'online' || b.default_mode === 'in_person' ? b.default_mode : null;
  const items = sprintDayItems({ stages, requirements: def.requirements || [], windows, off, cohort: c }).map((x: any) => (fresh ? { ...x, mode: fresh } : x));
  // optional-exempt: هل في البرنامج يوم يُنشأ له موعد أصلًا، لا عدّ حضور
  if (!items.length) throw new Fail('لا نشاط حضور في سبرنتات هذه الدفعة ولا في ختامها', 400, 'requirement');
  const undated = items.filter((x: any) => !x.from);
  if (undated.length) throw new Fail(`بلا تاريخ: ${undated.map((x: any) => `«${x.stage_title}»`).join(' و')}. حدد تاريخ بداية الدفعة أولًا`, 400, 'undated');
  const all = (must(await db.from('cohort_groups').select('id, name, sort').eq('cohort_id', c.id).order('sort')) ?? []) as any[];
  const want = Array.isArray(b.group_ids) ? new Set(b.group_ids.map(String)) : null;
  const groups = want ? all.filter((g) => want.has(g.id)) : all;
  if (want && groups.length !== want.size) throw new Fail('المجموعة ليست من هذه الدفعة', 400, 'group');
  if (!groups.length) throw new Fail('أضف مجموعة إلى الدفعة أولًا', 400, 'group');
  // optional-exempt: أيام الأنشطة القائمة للدمج (نقل وإلغاء)، لا عدّ
  const rows = (must(await db.from('workshop_sessions').select(`id, requirement_id, title_ar, starts_at, ends_at, mode, join_url, location_ar, capacity, expert_id, active, ${DAY_COLS}`)
    .eq('cohort_id', c.id).in('requirement_id', items.map((x: any) => x.requirement_id)).not('day_key', 'is', null)) ?? []) as any[];
  const attendance = await attendanceOf(rows.map((r) => r.id));
  // ما مضى من دفعة جارية لا يُولَّد فيه يوم: من الغد بتوقيت الرياض
  const now = Date.now();
  const notBefore = riyadhDayOf(new Date(now + 864e5).toISOString());
  const blocked = await blockedRanges();
  const sets = groups.flatMap((g) => sprintGroupPlan(items, rows.filter((r) => r.group_id === g.id), { weekdays, notBefore, mode, time: b.time || null, attendance, now, blocked })
    .map((x: any) => ({ requirement: x.item.requirement_id, group: g.id, item: x.item, missing: x.missing, plan: x.plan.map((p: any) => ({ ...p, uid: `${x.item.requirement_id}:${g.id}:${p.day?.day_key}` })) })));
  const flat = sets.flatMap((x) => x.plan);
  const summary = sprintSummaryAr(flat);
  const conflicts = await planConflicts(flat.filter((p) => p.op !== 'keep'));
  const shape = {
    summary, conflicts, groups: groups.map((g) => ({ id: g.id, name: g.name })),
    // صف لكل نشاط: مرحلته ونافذتها، وما لم تتسع له نافذته
    rows: items.map((x: any) => ({ requirement_id: x.requirement_id, title: x.title, stage_key: x.stage_key, stage_title: x.stage_title, sprint: x.sprint, from: x.from, to: x.to, for: x.for,
      missing: Math.max(0, ...sets.filter((y) => y.requirement === x.requirement_id).map((y) => y.missing)) })),
    days: sets.flatMap((x) => x.plan.map((p: any) => ({ requirement_id: x.requirement, stage_key: x.item.stage_key, group_id: x.group, op: p.op, key: p.day.day_key, date: riyadhDayOf(p.day.starts_at) || null, starts_at: p.day.starts_at || null, mode: p.day.mode || null, why: p.why || null }))),
  };
  if (preview) return { success: true, preview: true, ...shape };
  const why = conflictGate(conflicts, b);
  const n = await writeSets(c.id, sets);
  if (n) {
    await auditOverride(a, 'cohorts', c.id, why, conflicts);
    await audit('admin', a.email, 'workshop.days', 'cohorts', c.id, null, { scope: 'sprints', at: new Date(now).toISOString(),
      sets: sets.filter((x) => x.plan.some((p: any) => p.op !== 'keep')).map((x) => ({ requirement_id: x.requirement, group_id: x.group, ops: x.plan.map((p: any) => ({ op: p.op, key: p.day?.day_key, id: p.id || null })) })) });
  }
  return { success: true, written: n, ...shape };
}

/** «كرّر لمجموعة»: أيام مجموعة إلى أخرى بالمفاتيح نفسها، بإزاحة أيام اختيارية */
export async function copy(a: any, b: Body) {
  if (!(await daysReady())) throw notReady();
  const c = await cohortOf(b.cohort_id);
  const { req, g: from } = await checkTarget(c, b, 'from_group_id');
  const { g: to } = await checkTarget(c, b, 'to_group_id');
  if (from.id === to.id) throw new Fail('اختر مجموعة أخرى', 400, 'same_group');
  const shift = Math.round(Number(b.shift_days) || 0);
  if (Math.abs(shift) > 365) throw new Fail('الإزاحة حتى 365 يومًا');
  const src = await groupDays(c, req.id, from.id);
  const full = (must(await db.from('workshop_sessions').select('*').in('id', src.filter((s) => s.active !== false).map((s) => s.id).concat(['00000000-0000-0000-0000-000000000000']))) ?? []) as any[];
  const next = copyDays(full, shift).sort((x: any, y: any) => dayOrder(x.day_key) - dayOrder(y.day_key));
  if (!next.length) throw new Fail('لا أيام في المجموعة المصدر بعد. ولّدها أولًا', 400, 'empty');
  const existing = await groupDays(c, req.id, to.id);
  const plan = mergeDays(next, existing, await attendanceOf(existing.map((s) => s.id)));
  const summary = planSummaryAr(plan);
  const conflicts = await planConflicts(plan, existing);
  if (b.preview === true) return { success: true, preview: true, summary, conflicts, plan: plan.map((p) => ({ op: p.op, key: p.day.day_key, starts_at: p.day.starts_at, why: p.why || null })) };
  await applyPlan(a, c, req.id, to.id, plan, b, conflicts);
  return { success: true, summary };
}

/** تحرير يوم واحد من الشبكة: موعده (نقله) وهدفه وعنوانه ونمطه ومكانه أو رابطه وسعته ومدربه، أو إلغاؤه وإعادته. لا حذف.
 * يوم بدأ أو فيه حضور مقفل كما في المولّد: لا يُنقل ولا يُلغى ولا يتغير نمطه، ويُقبل فيه الهدف والعنوان والمدرب وحدها.
 * النقل والإلغاء (المرحلة د): اليوم نفسه بمفتاحه وحضوره، والمعاينة (preview) تقول من يتأثر وما يتعارض، والبريد باختيار المدير
 * (mail: send أو silent) عبر طريق بريد الجلسة نفسه، والتعارض يُرفض إلا بسبب (override_reason) يُسجَّل */
export async function editDay(a: any, b: Body) {
  if (!(await daysReady())) throw notReady();
  const id = String(b.id || '');
  if (!UUID.test(id)) throw new Fail('اليوم غير موجود', 404);
  // اليوم نفسه كاملًا (بـ*: أختام الدعوة والتذكير لطريق البريد)، لا عدّ
  // نسخة مما قبل الحفظ: يُقارن بها البريد ما بعده، فلا تتبع صفًا يتغير بالحفظ نفسه
  const read = must(await db.from('workshop_sessions').select('*').eq('id', id).maybeSingle()) as any;
  const s = read ? { ...read } : null;
  if (!s || !s.day_key) throw new Fail('اليوم غير موجود', 404);
  if (b.cohort_id != null && String(b.cohort_id) !== s.cohort_id) throw new Fail('اليوم ليس من هذه الدفعة', 400, 'cohort');
  const c = await cohortOf(s.cohort_id);
  const out = cleanDayEdit(b) as Body;
  if ('error' in out) throw new Fail(String(out.error));
  if ('expert_id' in out) await trainerOk(c, out.expert_id);
  // ما لم يتغير لا يُكتب، فحفظ الهدف وحده ليوم مقفل يمر ولو أرسل النموذج موعده كما هو
  const same = (k: string) => (k === 'starts_at' || k === 'ends_at' ? Date.parse(out[k]) === Date.parse(s[k] || '') : JSON.stringify(out[k] ?? null) === JSON.stringify(s[k] ?? null));
  for (const k of Object.keys(out)) if (k !== 'active' && same(k)) delete out[k];
  if ('active' in out && out.active === (s.active !== false)) delete out.active;
  if (!Object.keys(out).length) return { success: true, ...(b.preview === true ? { preview: true, kind: 'edit', mail: null, conflicts: [] } : {}) };
  const moving = ['active', 'starts_at', 'ends_at', 'mode', 'join_url', 'location_ar', 'capacity'].some((k) => k in out);
  if (moving && dayLocked(s, await attendanceOf([s.id]))) {
    throw new Fail('هذا اليوم بدأ أو فيه حضور، فلا يُنقل ولا يُلغى ولا يتغير مكانه. يُعدَّل هدفه وعنوانه ومدربه وحدها', 409, 'day_locked');
  }
  // نوع التغيير لبريده: إلغاء، أو إعادة، أو نقل (موعد أو مكان أو رابط)، أو تحرير بلا بريد
  const kind: DayKind | 'edit' = out.active === false ? 'cancel' : out.active === true ? 'restore'
    : ['starts_at', 'ends_at', 'mode', 'join_url', 'location_ar'].some((k) => k in out) ? 'move' : 'edit';
  // اليوم بعد التحرير كاملًا بتحقق حفظ الجلسة نفسه، ثم يُكتب المتغير وحده بقيمه المتحقق منها
  const merged = checkedDay({ ...s, ...out });
  const recheck = kind === 'move' || kind === 'restore' || 'expert_id' in out;
  const conflicts = recheck ? await conflictsFor([{ ...merged, id, active: kind === 'cancel' ? false : merged.active }]) : [];
  if (b.preview === true) {
    const mail = kind === 'edit' ? null : await dayMailPreview(s, out, kind);
    return { success: true, preview: true, kind, mail, conflicts };
  }
  const why = conflictGate(conflicts, b);
  const changed: Body = {};
  for (const k of Object.keys(out)) changed[k] = k in merged ? merged[k] : out[k];
  // النقل يحفظ موعده السابق، فيرى المشارك «نُقل إلى …» (بعد الترحيل 20261201600000)
  if ('starts_at' in out && s.starts_at && (await movedReady())) changed.day_moved_from = s.starts_at;
  // الإلغاء والإعادة بكتابة مشروطة بالحالة التي قُرئت: طلبان معًا أو طلب معاد لا يغيّرها إلا أحدهما (claimed)، فلا بريد مرتين
  let claimed = true;
  if ('active' in changed) {
    const flip = must(await db.from('workshop_sessions').update({ active: changed.active }).eq('id', id).eq('active', !changed.active).select('id')) as any[];
    claimed = (flip || []).length > 0;
    delete changed.active;
  }
  if (Object.keys(changed).length) await writeDays(s.cohort_id, s.requirement_id, null, [{ op: 'update', id, day: changed, full: false }]);
  const before: Body = {};
  for (const k of Object.keys(out)) before[k] = s[k] ?? null;
  const send = dayMailOf(b.mail) === 'send';
  await audit('admin', a.email, kind === 'cancel' ? 'workshop.day-cancel' : kind === 'move' ? 'workshop.day-move' : 'workshop.day-edit', 'workshop_sessions', id, before, { ...out, ...(kind !== 'edit' ? { mail: send ? 'send' : 'silent' } : {}) });
  await auditOverride(a, 'workshop_sessions', id, why, conflicts);
  if (kind === 'edit') return { success: true, kind };
  // البريد بعد الحفظ: تعذّره لا يُسقط الحفظ، ويُرد بنتيجته
  const mail = await dayMail(a, s, kind, send, claimed).catch((e) => { console.error('day mail', id, (e as Error).message); return { error: true }; });
  return { success: true, kind, mail };
}

/** «أضف يومًا» لمجموعة: المفتاح التالي بإعدادات آخر يوم وبعده بأسبوع، بمعاينة ثم حفظ. لا يمس الأيام القائمة */
export async function addDay(a: any, b: Body) {
  if (!(await daysReady())) throw notReady();
  const c = await cohortOf(b.cohort_id);
  const { req, g } = await checkTarget(c, b);
  // optional-exempt: أيام المجموعة لاشتقاق اليوم التالي، لا عدّ
  const existing = (must(await db.from('workshop_sessions').select(`id, title_ar, starts_at, ends_at, active, mode, join_url, location_ar, capacity, expert_id, ${DAY_COLS}`)
    .eq('requirement_id', req.id).eq('cohort_id', c.id).eq('group_id', g.id)) ?? []) as any[];
  const day = nextDayFrom(existing);
  if (!day) throw new Fail('لا أيام لهذه المجموعة بعد. ولّدها أولًا', 400, 'empty');
  if (existing.filter((d) => d.day_key && d.active !== false).length >= DAYS_MAX) throw new Fail(`أيام المجموعة حتى ${DAYS_MAX}`);
  const plan = [{ op: 'create', day }];
  const summary = planSummaryAr(plan);
  const conflicts = await planConflicts(plan);
  if (b.preview === true) return { success: true, preview: true, summary, conflicts, plan: [{ op: 'create', key: day.day_key, starts_at: day.starts_at, why: null }] };
  await applyPlan(a, c, req.id, g.id, plan, b, conflicts);
  return { success: true, summary, key: day.day_key };
}

/** يوم بمفتاح نُشر (أُرسلت دعوته) لا يُحذف: يُلغى. يستعمله admin.workshop-delete */
/** حفظ جلسة هي يوم تدريب من «الحضور والجلسات» (workshopSave): بقواعد تحرير اليوم نفسها، فلا يُنقل عن دفعته ولا يُنقل أو يُلغى يوم مقفل */
export async function dayEditGuard(prev: any, out: Body) {
  if (!prev?.day_key) return;
  if ('cohort_id' in out && (out.cohort_id || null) !== (prev.cohort_id || null)) {
    throw new Fail('يوم التدريب لا يُنقل إلى دفعة أخرى. عدّله من أيام الدفعة', 409, 'day_cohort');
  }
  const at = (v: any) => (v ? Date.parse(v) : null);
  const same = (k: string) => (k === 'starts_at' || k === 'ends_at' ? at(out[k]) === at(prev[k]) : k === 'active' ? (out.active !== false) === (prev.active !== false) : JSON.stringify(out[k] ?? null) === JSON.stringify(prev[k] ?? null));
  const moving = ['active', 'starts_at', 'ends_at', 'mode', 'join_url', 'location_ar', 'capacity'].some((k) => k in out && !same(k));
  if (moving && dayLocked(prev, await attendanceOf([prev.id]))) {
    throw new Fail('هذا اليوم بدأ أو فيه حضور، فلا يُنقل ولا يُلغى ولا يتغير مكانه. يُعدَّل هدفه وعنوانه ومدربه وحدها', 409, 'day_locked');
  }
}

export async function dayDeleteGuard(id: string) {
  if (!(await daysReady())) return;
  const { data } = await db.from('workshop_sessions').select('day_key, invited_at, starts_at').eq('id', id).maybeSingle();
  const s = data as any;
  if (s?.day_key && (s.invited_at || (s.starts_at && Date.parse(s.starts_at) <= Date.now()))) {
    throw new Fail('يوم التدريب بعد إعلانه لا يُحذف: ألغه أو انقل موعده، فيبقى ما سُجّل فيه', 409, 'day_published');
  }
}
