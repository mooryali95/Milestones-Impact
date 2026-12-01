// ════════════════════════════════════════════════════════════════
// شبكة الأيام (باني الرحلة v4، المرحلة 1 «الندوة»): القراءة والمولّد و«كرّر لمجموعة» والإلغاء، والعد بالأيام للمشارك
// ════════════════════════════════════════════════════════════════
// القواعد النقية في nadwa-days.js. هنا القاعدة وحدها. الترحيل 20261201500000:
// قبله daysReady() = false: الشبكة تقول «غير مفعّلة بعد»، وتُرفض كتاباتها بـnot_migrated، ولا يُقرأ عمود جديد، والعد كما كان.
// العلَم cohorts.day_counting يكتبه المولّد و«كرّر لمجموعة» وحدهما. الأيام لا تُحذف من هنا أبدًا: تُلغى أو تُنقل، والحضور يبقى.
import { audit, db, Fail, must, randomToken } from './core.ts';
import { missingColumn } from './missing-column.ts';
import { journeyApproved } from './logic.js';
import { cleanDayEdit, cleanGenerator, copyDays, crossGroupRefusal, CROSS_GROUP_AR, dayLocked, DAYS_MAX, DAYS_NOT_READY_AR, dayOrder, generateDays, mergeDays, nextDayFrom, planSummaryAr } from './nadwa-days.js';

type Body = Record<string, any>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const DAY_COLS = 'group_id, day_key, day_goal_ar';

let ready = false;
/** هل رُحّلت أعمدة الأيام؟ «موجود» يُحفظ، و«غير موجود» يُعاد سؤاله في كل طلب */
export async function daysReady(): Promise<boolean> {
  if (ready) return true;
  const [a, b] = await Promise.all([
    // optional-exempt: سؤال هل أعمدة الأيام موجودة، لا قراءة جلسات
    db.from('workshop_sessions').select(DAY_COLS).limit(1),
    db.from('cohorts').select('day_counting').limit(1),
  ]);
  const err = a.error || b.error;
  if (err && !missingColumn(err)) console.error('nadwa days', err.message);
  ready = !err;
  return ready;
}
export function resetDaysReady() { ready = false; }
const notReady = () => new Fail(DAYS_NOT_READY_AR, 409, 'not_migrated');

/** مجموعة المشارك للعد بالأيام، أو null (لا ترحيل، أو العلَم مطفأ، أو بلا مجموعة) فيبقى العد القديم */
export async function dayGroupFor(participantId: string, cohortId: string | null): Promise<string | null> {
  if (!cohortId || !(await daysReady())) return null;
  const [c, m] = await Promise.all([
    db.from('cohorts').select('day_counting').eq('id', cohortId).maybeSingle(),
    db.from('cohort_group_members').select('group_id').eq('cohort_id', cohortId).eq('participant_id', participantId).maybeSingle(),
  ]);
  if (c.error || m.error) { console.error('day group', (c.error || m.error as any)?.message); return null; }
  return (c.data as any)?.day_counting === true ? ((m.data as any)?.group_id || null) : null;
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
  const c = must(await db.from('cohorts').select('id, program_id, name, day_counting, advisor_expert_id').eq('id', String(id || '')).maybeSingle()) as any;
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
  const base = { success: true, ready: true, cohort: { id: c.id, name: c.name, day_counting: c.day_counting === true }, requirements: reqs.map((r) => ({ id: r.id, title: r.title_ar })),
    groups: (groups.data || []) as any[], trainers: names.map((e) => ({ id: e.id, full_name: e.full_name })) };
  if (!req) return { ...base, requirement_id: null, days: [] };
  // optional-exempt: شبكة الإدارة تعرض كل يوم بوسمه، ولا تعدّ
  const rows = (must(await db.from('workshop_sessions').select(`id, title_ar, starts_at, ends_at, mode, join_url, location_ar, capacity, expert_id, active, invited_at, ${DAY_COLS}`)
    .eq('requirement_id', req.id).eq('cohort_id', c.id).not('day_key', 'is', null)) ?? []) as any[];
  // counting-exempt: عدد الحاضرين في خلية الإدارة لكل يوم، كما في حارس الحذف (أي صف حضور)
  const att = rows.length ? ((await db.from('workshop_attendance').select('session_id').in('session_id', rows.map((r) => r.id))).data || []) as any[] : [];
  const n: Record<string, number> = {};
  for (const a of att) n[a.session_id] = (n[a.session_id] || 0) + 1;
  const keys = [...new Set(rows.map((r) => r.day_key))].sort((x, y) => dayOrder(x) - dayOrder(y));
  return { ...base, requirement_id: req.id, keys, days: rows.map((r) => ({ ...r, attended: n[r.id] || 0 })) };
}

async function groupDays(c: any, reqId: string, groupId: string) {
  // optional-exempt: أيام المجموعة للدمج (نقل وإلغاء)، لا عدّ
  return (must(await db.from('workshop_sessions').select(`id, starts_at, ends_at, active, ${DAY_COLS}`).eq('requirement_id', reqId).eq('cohort_id', c.id).eq('group_id', groupId)) ?? []) as any[];
}
async function attendanceOf(ids: string[]) {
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

// تنفيذ خطة الدمج: إنشاء وتحديث وإلغاء، بلا حذف. ليس معاملة واحدة: إن فشلت خطوة بقي ما سبقها، وإعادة الحفظ نفسه تكمل الباقي
// بلا تكرار (mergeDays يطابق بالمفتاح، والفهرس الفريد على الدفعة والمتطلب والمجموعة والمفتاح). العلَم يُكتب بعد نجاح كل الخطوات.
async function applyPlan(a: any, c: any, reqId: string, groupId: string, plan: any[]) {
  const now = new Date().toISOString();
  for (const p of plan) {
    if (p.op === 'create') {
      must(await db.from('workshop_sessions').insert({ ...p.day, requirement_id: reqId, cohort_id: c.id, group_id: groupId, active: true, secret: randomToken(32) }).select('id').single(), 'تعذّر حفظ اليوم');
    } else if (p.op === 'update') {
      must(await db.from('workshop_sessions').update(p.day).eq('id', p.id).select('id'), 'تعذّر تحديث اليوم');
    } else if (p.op === 'cancel') {
      must(await db.from('workshop_sessions').update({ active: false }).eq('id', p.id).select('id'), 'تعذّر إلغاء اليوم');
    }
  }
  // العلَم يكتبه المولّد وحده، فيبدأ العد بالأيام لهذه الدفعة
  if (c.day_counting !== true) must(await db.from('cohorts').update({ day_counting: true }).eq('id', c.id).select('id'), 'تعذّر تفعيل العد بالأيام');
  await audit('admin', a.email, 'workshop.days', 'cohorts', c.id, null, { requirement_id: reqId, group_id: groupId, at: now, ops: plan.map((p) => ({ op: p.op, key: p.day?.day_key, id: p.id || null })) });
}

/** المولّد لمجموعة: معاينة (preview) ثم حفظ. الأيام القائمة تُنقل أو تُلغى أو تبقى (mergeDays) */
export async function generate(a: any, b: Body) {
  if (!(await daysReady())) throw notReady();
  const c = await cohortOf(b.cohort_id);
  const { req, g } = await checkTarget(c, b);
  const gen = cleanGenerator(b);
  if ('error' in gen) throw new Fail(String(gen.error));
  await trainerOk(c, (gen as any).expert_id);
  const next = generateDays(gen as any);
  const existing = await groupDays(c, req.id, g.id);
  const plan = mergeDays(next, existing, await attendanceOf(existing.map((s) => s.id)));
  const summary = planSummaryAr(plan);
  if (b.preview === true) return { success: true, preview: true, summary, plan: plan.map((p) => ({ op: p.op, key: p.day.day_key, starts_at: p.day.starts_at, why: p.why || null })) };
  await applyPlan(a, c, req.id, g.id, plan);
  return { success: true, summary };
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
  if (b.preview === true) return { success: true, preview: true, summary, plan: plan.map((p) => ({ op: p.op, key: p.day.day_key, starts_at: p.day.starts_at, why: p.why || null })) };
  await applyPlan(a, c, req.id, to.id, plan);
  return { success: true, summary };
}

/** تحرير يوم واحد من الشبكة: موعده وهدفه وعنوانه ونمطه ومكانه أو رابطه وسعته ومدربه، أو إلغاؤه وإعادته. لا حذف.
 * يوم بدأ أو فيه حضور مقفل كما في المولّد: لا يُنقل ولا يُلغى ولا يتغير نمطه، ويُقبل فيه الهدف والعنوان والمدرب وحدها */
export async function editDay(a: any, b: Body) {
  if (!(await daysReady())) throw notReady();
  const id = String(b.id || '');
  if (!UUID.test(id)) throw new Fail('اليوم غير موجود', 404);
  // optional-exempt: اليوم نفسه للتحرير، لا عدّ
  const s = must(await db.from('workshop_sessions').select(`id, cohort_id, title_ar, starts_at, ends_at, active, mode, join_url, location_ar, capacity, expert_id, ${DAY_COLS}`).eq('id', id).maybeSingle()) as any;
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
  if (!Object.keys(out).length) return { success: true };
  const moving = ['active', 'starts_at', 'ends_at', 'mode', 'join_url', 'location_ar', 'capacity'].some((k) => k in out);
  if (moving && dayLocked(s, await attendanceOf([s.id]))) {
    throw new Fail('هذا اليوم بدأ أو فيه حضور، فلا يُنقل ولا يُلغى ولا يتغير مكانه. يُعدَّل هدفه وعنوانه ومدربه وحدها', 409, 'day_locked');
  }
  must(await db.from('workshop_sessions').update(out).eq('id', id).select('id'), 'تعذّر حفظ اليوم');
  const before: Body = {};
  for (const k of Object.keys(out)) before[k] = s[k] ?? null;
  await audit('admin', a.email, out.active === false ? 'workshop.day-cancel' : 'workshop.day-edit', 'workshop_sessions', id, before, out);
  return { success: true };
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
  if (b.preview === true) return { success: true, preview: true, summary, plan: [{ op: 'create', key: day.day_key, starts_at: day.starts_at, why: null }] };
  await applyPlan(a, c, req.id, g.id, plan);
  return { success: true, summary, key: day.day_key };
}

/** يوم بمفتاح نُشر (أُرسلت دعوته) لا يُحذف: يُلغى. يستعمله admin.workshop-delete */
export async function dayDeleteGuard(id: string) {
  if (!(await daysReady())) return;
  const { data } = await db.from('workshop_sessions').select('day_key, invited_at, starts_at').eq('id', id).maybeSingle();
  const s = data as any;
  if (s?.day_key && (s.invited_at || (s.starts_at && Date.parse(s.starts_at) <= Date.now()))) {
    throw new Fail('يوم التدريب بعد إعلانه لا يُحذف: ألغه أو انقل موعده، فيبقى ما سُجّل فيه', 409, 'day_published');
  }
}
