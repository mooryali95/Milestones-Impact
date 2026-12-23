// تقويم المشارك: ما تقرؤه القاعدة لبناء مواعيده وحده (myEvents في calendar-feed.js). النوافذ والأيام من الدوال التي تبني رحلته
// نفسها، فلا موعد هنا يخالف شاشته. كل قراءة بـmust: ملف ناقص يحذف من تقويمه مواعيد قائمة، والخطأ 503 يُبقيها.
import { db, must } from './core.ts';
import { AGREEMENT_KEY } from './learning-agreement.js';
import { DUE_EXT_TABLE, stageExtensions } from './due-extensions.js';
import { cohortOf, journeyDefinition, personalDefinition } from './programs.ts';
import { approvalOf, contentLevels, inProgram, requirementApplies, workshopStatus } from './logic.js';
import { decorateGroupRows, groupCols } from './coaching-groups.ts';
import { DAY_COLS, dayGroupFor, daysReady } from './nadwa-days.ts';
import { sessionCols } from './workshop-optional.ts';
import { sharedStages } from './sprint.js';
import { participantWindows, personalCohort, sprintOpens } from './stage-windows.js';

export const EMPTY = { stages: [], opens: {}, windows: {}, shared: new Set<string>(), ext: {}, sessions: [], coaching: [], review: null };

/** مواعيد مشارك واحد، أو null لمن لا حساب له. المنسحب والموقوف: تقويم فارغ، فتزول مواعيده من تقويمه بدل أن تبقى قديمة */
export async function myWorld(participantId: string, today: string) {
  const p = must(await db.from('participants').select('*').eq('id', participantId).maybeSingle()) as any;
  if (!p) return null;
  if (!inProgram(p.status) || p.merged_into) return { ...EMPTY, today };
  const [resolved, placements, overrides, coach, agree, ext] = await Promise.all([
    cohortOf(p, { strict: true }),
    db.from('placements').select('dimension, level, approved_at').eq('participant_id', p.id).then((r: any) => (must(r) ?? []) as any[]),
    db.from('participant_stage_overrides').select('program_id, stage_key, action').eq('participant_id', p.id).then((r: any) => (must(r) ?? []) as any[]),
    // group-once-exempt: جلسات مشارك واحد لتقويمه، لا جمع لساعات خبير
    db.from('coaching_sessions').select(await groupCols('id, requirement_id, status, starts_at, ends_at')).eq('participant_id', p.id).in('status', ['booked', 'attended']).then((r: any) => (must(r) ?? []) as any[]),
    db.from('model_submissions').select('answers, learning_models!inner(key)').eq('participant_id', p.id).eq('learning_models.key', AGREEMENT_KEY).neq('status', 'draft').limit(1).then((r: any) => (must(r) ?? []) as any[]),
    db.from(DUE_EXT_TABLE).select('program_id, stage_key, requirement_code, due_until').eq('participant_id', p.id).then((r: any) => (must(r) ?? []) as any[]),
  ]);
  const version = (resolved.cohort as any)?.program_version_id;
  const whole: any = await journeyDefinition(p, null, resolved as any);
  // journeyDefinition يعود إلى الصفوف الحية إن تعذّرت النسخة المثبتة، وهي مسودة لا مواعيده
  if (!whole.stages.length || (version && whole.program_version_id !== version)) throw new Error('calendar: definition unreadable');
  const def: any = await personalDefinition(p, whole, { placements, overrides });
  const { levels } = approvalOf(placements);
  const content = contentLevels(levels, def.cohort) as Record<string, string>;
  const reqs = def.requirements.filter((r: any) => r.active !== false && requirementApplies(r, content));
  const days = reqs.filter((r: any) => r.kind === 'workshop');
  const cohortId = def.cohort?.id || null;
  // تعذّر هذا السؤال يُقرأ «لا مجموعات» فتدخل أيام غيره: هنا يرد الملف كله
  const grouped = days.length ? await daysReady(true) : false;
  const [rows, group] = days.length ? await Promise.all([
    // optional-exempt: تقويم مواعيد يعرض كل جلسة مؤرخة، إلزامية كانت أو اختيارية، ولا يعدّ حضورًا
    db.from('workshop_sessions').select(`${await sessionCols('id, requirement_id, cohort_id, title_ar, location_ar, starts_at, ends_at, active, mode')}${grouped ? `, ${DAY_COLS}` : ''}`)
      .in('requirement_id', days.map((r: any) => r.id)).then((r: any) => (must(r) ?? []) as any[]),
    dayGroupFor(p.id, cohortId, true),
  ]) : [[], null];
  // من لم يوزَّع بعد لا يُحجز له يوم مجموعة قد لا تكون مجموعته
  const mine = rows.filter((s: any) => (!s.cohort_id || s.cohort_id === cohortId) && (group || !s.group_id));
  // أيامه هو كما تعرضها رحلته: مجموعته وحدها، بلا الملغاة وغير المؤرخة
  const sessions = days.flatMap((r: any) => (workshopStatus(r.config || {}, mine.filter((s: any) => s.requirement_id === r.id), new Set(), Date.now(), group ? { group } : null).sessions as any[])
    .filter((s) => s.starts_at).map((s) => ({ id: s.id, stage_key: r.stage_key, common: !r.dimension && !r.level, title: s.title, starts_at: s.starts_at, ends_at: s.ends_at, mode: s.mode, location: s.location })));
  const reqOf = new Map(def.requirements.map((r: any) => [r.id, r]));
  const review = String((agree[0] as any)?.answers?.review ?? '').trim();
  const cohort = personalCohort(def.cohort || {}, p.joined_at || p.created_at || null);
  return {
    today, sessions, stages: def.stages,
    opens: sprintOpens(whole.stages, def.cohort || {}) as Record<string, string>,
    windows: (cohort?.starts_on && !cohort?.is_default ? participantWindows(whole.stages, def.cohort, cohort) : {}) as Record<string, any>,
    shared: new Set<string>(sharedStages(whole.stages).map((s: any) => s.key)),
    ext: stageExtensions(ext, def.program_id || null) as Record<string, string>,
    coaching: (await decorateGroupRows(coach.filter((s) => s.starts_at))).map((s) => {
      const c: any = (reqOf.get(s.requirement_id) as any)?.config || {};
      return { id: s.id, starts_at: s.starts_at, ends_at: s.ends_at, mode: (s.group || c).mode === 'in_person' ? 'in_person' : 'online', location: s.group ? s.group.location : c.location_ar || null };
    }),
    // حقل الموعد كان نصًا حرًا في النماذج القديمة: لا يدخل التقويم إلا تاريخ صريح
    review: /^\d{4}-\d{2}-\d{2}$/.test(review) ? review : null,
  };
}
