// ════════════════════════════════════════════════════════════════
// حضور لم يُسجَّل: من طلب المشارك إلى قرار الإدارة، ثم خبر التسجيل له
// ════════════════════════════════════════════════════════════════
// القاعدة نفسها (attendanceGap في journey-map.js) يقرؤها ما يراه المشارك وما ينتظر الإدارة، فلا يقف أحد على باب لا يراه
// أحد. لا يُسجَّل حضور من هنا: المشارك يطلب المراجعة، والتسجيل للإدارة والمدرب في ورقة الحضور.
// الطلب صف في ملاحظات المشارك (participant_observations) لا يظهر له تنبيهًا: مرجعه المتطلب وما سُجّل له وقت الطلب،
// فإن سُجّل له يوم بعده عُدّ الطلب مجابًا.
import { all, audit, db, Fail, must } from './core.ts';
import { listed } from './counting.ts';
import { absentees, attendancePeople, attendanceWorld } from './activities.ts';
import { journeyFor } from './participant.ts';
import { journeyDefinition } from './programs.ts';
import { record } from './observations.ts';
import { daysReady } from './nadwa-days.ts';
import { workshopStatus } from './logic.js';
import { renderJourneyText, stageRules } from './journey.js';
import { focusOf, focusStages } from './focus.js';
import { itemOptional } from './optional.js';
import { attendanceGap, attendanceHold } from './journey-map.js';
import { attendanceRecorded, CLAIM_KINDS, claimNote, gapReasonAr } from './notice-rules.js';
import { unitAr } from './count-ar.js';

type Body = Record<string, any>;
const CLAIM = 'attendance_claim';
const RECORDED = 'attendance_recorded';
const DAY = 864e5;
// أقدم يوم تدريب يُسأل عنه: ما قبله شأن مضى لا ينتظر قرارًا
export const LOOK_BACK_DAYS = 180;
// أكثر من هذا بلا حضور في دفعة واحدة ورقة لم تُملأ: سطر واحد للدفعة بدل سطر لكل اسم
export const FOLD_OVER = 5;
const refOf = (requirementId: string, count: number, kind: string) => `${requirementId}:${count}:${kind}`;

/** ما طلبه المشارك عن هذا المتطلب ولم يُجب بعد: { kind, at } أو null */
async function claimOf(participantId: string, requirementId: string, count: number) {
  const { data, error } = await db.from('participant_observations').select('ref, created_at').eq('participant_id', participantId).eq('code', CLAIM)
    .in('ref', CLAIM_KINDS.map((k) => refOf(requirementId, count, k))).order('created_at', { ascending: false });
  if (error) { console.error('attendance claim:', error.message); return null; }
  const r = (data || [])[0] as any;
  return r ? { kind: String(r.ref).split(':').pop() || '', at: r.created_at } : null;
}

/** لرحلة المشارك (me.attendance): متطلبه الذي ينتظر تسجيل الحضور وما طلبه عنه. null لا انتظار */
export async function attendanceState(p: { id: string }, journey: any[]) {
  const hold = attendanceHold(journey);
  return hold ? { requirement_id: hold.item.id, asked: await claimOf(p.id, hold.item.id, hold.count) } : null;
}

/** «حضرتُ، راجعوا التسجيل» أو «فاتني يوم»: يصل فريق البرنامج مرة واحدة، ولا يسجّل حضورًا */
export async function ask(p: any, b: Body) {
  const kind = String(b.kind || '');
  if (!CLAIM_KINDS.includes(kind)) throw new Fail('بيانات ناقصة');
  const { journey } = await journeyFor(p, { lite: true });
  const hold = attendanceHold(journey);
  if (!hold) throw new Fail('لا يوم ينتظر التسجيل الآن. حدّث الصفحة لترى رحلتك كما هي', 409, 'no_hold');
  const before = await claimOf(p.id, hold.item.id, hold.count);
  if (before?.kind === kind) return { success: true, attendance: { requirement_id: hold.item.id, asked: before } };
  // اختار غير ما أرسله قبلُ: يبقى الأخير وحده أمام الإدارة
  if (before) await db.from('participant_observations').delete().eq('participant_id', p.id).eq('source', 'system').eq('code', CLAIM).eq('ref', refOf(hold.item.id, hold.count, before.kind));
  await record(p.id, { code: CLAIM, ref: refOf(hold.item.id, hold.count, kind), kind: 'note', visible: false, mail: false, ...claimNote(kind, hold) });
  const asked = await claimOf(p.id, hold.item.id, hold.count);
  if (!asked) throw new Fail('تعذّر إرسال طلبك، حاول مرة أخرى', 503, 'db_error');
  await audit('participant', p.id, 'workshop.ask', 'participants', p.id, null, { requirement_id: hold.item.id, kind });
  return { success: true, attendance: { requirement_id: hold.item.id, asked } };
}

/** سُجّل حضور يوم انقضى: خبر في رحلته بلا بريد. وتسجيل اليوم نفسه في القاعة لا خبر له. لا يُسقط ورقة الحضور إن تعذّر */
export async function tellRecorded(s: any, marked: string[], unmarked: string[]) {
  try {
    if (unmarked.length) await db.from('participant_observations').delete().in('participant_id', unmarked).eq('source', 'system').eq('code', RECORDED).eq('ref', String(s.id));
    if (!marked.length || !s.ends_at || Date.parse(s.ends_at) + 1800e3 > Date.now()) return;
    const note = attendanceRecorded(s);
    for (let i = 0; i < marked.length; i += 20) {
      const some = marked.slice(i, i + 20);
      // يومان سُجّلا معًا: يبقى أمامه الأخير وحده
      await db.from('participant_observations').update({ acknowledged_at: new Date().toISOString() }).in('participant_id', some).eq('code', RECORDED).is('acknowledged_at', null);
      await Promise.all(some.map((id) => record(id, { code: RECORDED, ref: String(s.id), ...note })));
    }
  } catch (e) { console.error('attendance recorded note:', (e as Error)?.message || e); }
}

/**
 * من ينتظر تسجيل حضوره في الدفعات القائمة، واحدًا واحدًا: من طلب المراجعة، ومن انقضت أيامه بلا حضور ولا يوم قادم له.
 * بقراءات جماعية بلا رحلة لكل مشارك، والحكم من workshopStatus وattendanceGap نفسيهما اللذين تُبنى بهما رحلته
 */
export async function waitingAttendance(now = Date.now()) {
  const since = new Date(now - LOOK_BACK_DAYS * DAY).toISOString();
  const [ended, claimed] = await Promise.all([
    // optional-exempt: أي دفعات أُقيم لها يوم مؤخرًا، والعدّ بعدها من workshopStatus وitemOptional
    all((f, t) => db.from('workshop_sessions').select('id, requirement_id, cohort_id, ends_at').eq('active', true).gte('ends_at', since).lt('ends_at', new Date(now - 1800e3).toISOString()).order('id').range(f, t)),
    all((f, t) => listed(db.from('participant_observations').select('participant_id, ref, created_at, participants!inner(is_demo)').eq('code', CLAIM).gte('created_at', since), 'participants').order('created_at').order('participant_id').range(f, t)),
  ]);
  if (!ended.length && !claimed.length) return [];
  const [w, allCohorts, byDays] = await Promise.all([attendanceWorld(true), db.from('cohorts').select('*').then((r: any) => (must(r) || []) as any[]), daysReady()]);
  const statusOf = new Map((w.people as any[]).map((e) => [e.id, e.status]));
  const claims = new Map<string, any>(claimed.map((c: any) => [`${c.participant_id}|${c.ref}`, c]));
  const askers = new Set(claimed.map((c: any) => c.participant_id));
  const wanted = new Set<string>(ended.map((s: any) => s.cohort_id).filter(Boolean));
  const asking = new Set<string>();
  for (const e of w.people as any[]) if (askers.has(e.id)) { const c = w.cohortOf(e); if (c) { wanted.add(c); asking.add(c); } }
  // جلسة عامة لا دفعة لها: تخص كل دفعة قائمة في برنامج متطلبها
  const general = [...new Set(ended.filter((s: any) => !s.cohort_id).map((s: any) => s.requirement_id))];
  if (general.length) {
    const reqs = (must(await db.from('stage_requirements').select('id, program_id').in('id', general)) || []) as any[];
    const programs = new Set(reqs.map((r) => r.program_id));
    for (const c of allCohorts) if (programs.has(c.program_id)) wanted.add(c.id);
  }
  // دفعة أُغلقت لا تُسأل عن حضور أهلها، إلا من طلب المراجعة باسمه: طلبه وصل فيُرى
  const over = (c: any) => ['closed', 'archived'].includes(c.status);
  const cohorts = allCohorts.filter((c) => wanted.has(c.id) && (!over(c) || asking.has(c.id)));
  const one = async (cohort: any) => {
    const out: any[] = [];
    const def: any = await journeyDefinition({}, cohort);
    // المراحل الإلزامية وحدها كما تسري في الدفعة: مرحلة اختيارية أو خدمة لا يقف أحد على حضورها (attendanceHold)
    const live = new Set((focusStages(def.stages, def.requirements, focusOf(def.cohort || cohort)) || []).filter((s: any) => s.active !== false && stageRules(s).mode === 'required').map((s: any) => s.key));
    const reqs = (def.requirements || []).filter((r: any) => r.kind === 'workshop' && r.active !== false && live.has(r.stage_key));
    if (!reqs.length) return out;
    const ids = reqs.map((r: any) => r.id);
    const sessions = (await all((f, t) => db.from('workshop_sessions').select('*').in('requirement_id', ids).order('id').range(f, t))).filter((s) => !s.cohort_id || s.cohort_id === cohort.id);
    const [att, done, passed, groups] = await Promise.all([
      // counting-exempt: العدّ على أهل الدفعة في attendancePeople وحدهم (listed في attendanceWorld)
      sessions.length ? all((f, t) => db.from('workshop_attendance').select('session_id, participant_id').in('session_id', sessions.map((s) => s.id)).order('session_id').order('participant_id').range(f, t)) : [],
      all((f, t) => db.from('participant_requirements').select('participant_id, requirement_id').in('requirement_id', ids).eq('status', 'done').order('requirement_id').order('participant_id').range(f, t)),
      // مرحلة اعتمدت له الإدارة اكتمالها لا ينتظر حضورها أحد
      all((f, t) => db.from('participant_stage_overrides').select('participant_id, stage_key').eq('program_id', def.program_id).in('stage_key', [...live] as string[]).eq('action', 'complete').order('stage_key').order('participant_id').range(f, t)),
      byDays && sessions.some((s) => s.day_key) ? all((f, t) => db.from('cohort_group_members').select('participant_id, group_id').eq('cohort_id', cohort.id).order('participant_id').range(f, t)) : [],
    ]);
    const attended = new Map<string, Set<string>>();
    for (const a of att as any[]) { if (!attended.has(a.participant_id)) attended.set(a.participant_id, new Set()); attended.get(a.participant_id)!.add(a.session_id); }
    const settled = new Set((done as any[]).map((d) => `${d.participant_id}|${d.requirement_id}`));
    const stagePassed = new Set((passed as any[]).map((d) => `${d.participant_id}|${d.stage_key}`));
    const groupOf = new Map((groups as any[]).map((g) => [g.participant_id, g.group_id]));
    for (const r of reqs) {
      const mine = sessions.filter((s) => s.requirement_id === r.id && s.active !== false);
      const past = mine.filter((s) => s.ends_at && Date.parse(s.ends_at) + 1800e3 < now).sort((x, y) => String(y.ends_at).localeCompare(String(x.ends_at)));
      const inTime = past[0]?.ends_at >= since;
      const absent = await absentees(r, w, cohort.id);
      for (const e of attendancePeople(r, w, cohort.id, [], false, absent) as any[]) {
        if (settled.has(`${e.id}|${r.id}`) || stagePassed.has(`${e.id}|${r.stage_key}`) || statusOf.get(e.id) === 'completed') continue;
        const act = workshopStatus(r.config, mine, attended.get(e.id) || new Set(), now, groupOf.get(e.id) ? { group: groupOf.get(e.id) } : null);
        if (itemOptional(r, act, false)) continue;
        const gap = attendanceGap({ kind: 'workshop', status: act.done ? 'done' : 'pending', activity: act }, new Date(now));
        if (!gap) continue;
        const claim = CLAIM_KINDS.map((k) => claims.get(`${e.id}|${refOf(r.id, gap.count, k)}`)).filter(Boolean).pop() || null;
        if (!claim && (!inTime || over(cohort))) continue;
        const kind = claim ? String(claim.ref).split(':').pop() || null : null;
        // اليوم الذي تُفتح ورقته: آخر يوم انقضى بلا حضور له
        const missed = gap.kind === 'unrecorded' ? [...gap.days].sort((x: any, y: any) => String(y.ends_at).localeCompare(String(x.ends_at)))[0] : null;
        out.push({
          participant_id: e.id, name: e.full_name, org: e.organization_name || '', requirement_id: r.id, title: renderJourneyText(r.title_ar, { reqs: def.requirements }), cohort_id: cohort.id, cohort: cohort.name,
          session_id: missed?.id || null, claim: kind, reason: gapReasonAr(gap, kind), at: claim?.created_at || missed?.ends_at || past[0]?.ends_at || null,
        });
      }
    }
    return out;
  };
  const rows: any[] = [];
  // دفعات معًا، خمسًا في المرة
  for (let i = 0; i < cohorts.length; i += 5) rows.push(...(await Promise.all(cohorts.slice(i, i + 5).map(one))).flat());
  return rows;
}

const query = (x: any) => new URLSearchParams({ sub: 'workshops', cohort: x.cohort_id, req: x.requirement_id, ...(x.session_id ? { sheet: x.session_id } : {}) }).toString();
/** بنود «ينتظرني»: من طلب باسمه دائمًا، وما لم يُطلب باسمه إن كانوا قلة وإلا سطر واحد لدفعته */
export function attendanceItems(rows: any[]) {
  const out: any[] = [];
  const quiet = new Map<string, any[]>();
  const one = (x: any) => ({ id: `${x.participant_id}:${x.requirement_id}`, participant_id: x.participant_id, title: x.name, sub: x.reason, at: x.at, organization_name: x.org,
    // من فاته يوم فعلًا قراره في ملفه: يوم بديل أو تجاوز. ومن له يوم بلا حضور تُفتح ورقته
    ...(x.session_id && x.claim !== 'missed' ? { query: query(x) } : {}) });
  for (const x of rows) {
    if (x.claim) { out.push(one(x)); continue; }
    const k = `${x.cohort_id}:${x.requirement_id}`;
    quiet.set(k, [...(quiet.get(k) || []), x]);
  }
  for (const [k, list] of quiet) {
    if (list.length <= FOLD_OVER) { out.push(...list.map(one)); continue; }
    const x = list.find((y) => y.session_id) || list[0];
    out.push({ id: k, title: x.cohort, sub: `${list.length} ${unitAr(list.length, 'مشاركين', 'مشاركًا')} بلا حضور مسجَّل في «${x.title}»`, at: list.map((y) => y.at).filter(Boolean).sort()[0] || null, query: query(x) });
  }
  return out;
}
/** بنود الصندوق جاهزة (admin.ts inbox) */
export const inboxRows = async (on = true) => (on ? attendanceItems(await waitingAttendance()) : []);
