// ════════════════════════════════════════════════════════════════
// أرشفة المبادرة (capstone_resets): التصفير من ملف المشارك، والانتقال إلى برنامج جديد بعد إنهاء السابق
// ════════════════════════════════════════════════════════════════
// وثيقة المبادرة صف جارٍ واحد لكل مشارك. من أنهى برنامجًا وبدأ آخر بمبادرة جديدة تُؤرشف السابقة كاملة وتبقى في ملفه وفي أثر جهته
// ونسخة بياناته والتحقق من بصمتها. ما يميزها archived.context: السبب والبرنامج والدفعة وقرار الختامي وقت الانتقال.
// الأرشيف أولًا ثم الحذف، بالترتيب والتسامح أنفسهما في الحالتين. اتفاق التعلم وبقية نماذج المكتبة والنقاط لا تُمس.
import { alertOps, allFor, audit, db, Fail, must } from './core.ts';
import { missingTable } from './missing-column.ts';
import { pickCohort } from './logic.js';
import { INITIATIVE_MOVE_AR } from './labels.js';
import { ARCHIVE_PARTS, DELETE_STEPS, NOTES_PART, TOLERANT_PARTS } from './initiative-parts.js';

export const NEW_PROGRAM = 'new_program';

// نماذج المبادرة: البطاقة وكل نموذج له موضع في الوثيقة (capstone_sort). نماذج المكتبة الأخرى (اتفاق التعلم مثلًا) تبقى
async function initiativeModels(): Promise<string[]> {
  const models = (must(await db.from('learning_models').select('id, key, capstone_sort')) ?? []) as any[];
  return models.filter((m) => m.capstone_sort != null || m.key === 'initiative-charter').map((m) => m.id);
}

const missingFn = (e: any) => ['PGRST202', '42883'].includes(String(e?.code));
export type ArchiveResult = { empty?: true; archive_id?: string; counts: Record<string, number> };
export async function archiveInitiative(pid: string, by: string, context: Record<string, unknown> | null = null): Promise<ArchiveResult> {
  const ids = await initiativeModels();
  // معاملة واحدة في القاعدة (archive_initiative، 20270102100000): تكتمل كلها أو لا يتغير شيء
  const one = await db.rpc('archive_initiative', { p_participant: pid, p_by: by, p_models: ids, p_context: context });
  if (!one.error) return one.data as ArchiveResult;
  if (!missingFn(one.error)) { console.error('archive_initiative:', one.error.message); throw new Fail('تعذّرت أرشفة المبادرة ولم يتغير منها شيء، حاول بعد قليل', 503); }
  // قبل الترحيل: الخطوات نفسها واحدة بعد الأخرى
  const [cap, subs, notes, ...parts] = await Promise.all([
    db.from('capstones').select('*').eq('participant_id', pid).maybeSingle(),
    ids.length ? db.from('model_submissions').select('*').eq('participant_id', pid).in('model_id', ids) : Promise.resolve({ data: [], error: null }),
    ...[NOTES_PART, ...ARCHIVE_PARTS].map((t) => db.from(t).select('*').eq('participant_id', pid).then((r: any) => (TOLERANT_PARTS.has(t) && missingTable(r.error) ? { data: [], error: null } : r))),
  ]);
  for (const r of [cap, subs, notes, ...parts]) if ((r as any).error) throw new Fail('تعذّرت قراءة المبادرة الآن، حاول بعد قليل', 503);
  const archived: Record<string, any> = { ...(context ? { context } : {}), capstone: cap.data || null, submissions: subs.data || [] };
  const counts: Record<string, number> = { capstone: cap.data ? 1 : 0, submissions: (subs.data || []).length };
  ARCHIVE_PARTS.forEach((t, i) => { archived[t] = (parts[i] as any).data || []; counts[t] = archived[t].length; });
  const subIds = new Set((subs.data || []).map((x: any) => x.id));
  archived[NOTES_PART] = ((notes as any).data || []).filter((n: any) => subIds.has(n.submission_id));
  counts[NOTES_PART] = archived[NOTES_PART].length;
  if (!Object.values(counts).some(Boolean)) return { empty: true, counts };
  // الأرشيف أولًا: إن تعذّر حفظه لا يُحذف شيء
  const ins = await db.from('capstone_resets').insert({ participant_id: pid, archived, counts, reset_by: by }).select('id').single();
  if (ins.error) throw new Fail(['42P01', 'PGRST205'].includes((ins.error as any).code) || /capstone_resets/.test(ins.error.message || '') ? 'تصفير المبادرة غير متاح قبل ترحيل قاعدة البيانات' : 'تعذّر حفظ الأرشيف، فلم يُحذف شيء', 503);
  const archiveId = (ins.data as any).id as string;
  for (const { table, not } of DELETE_STEPS as readonly { table: string; not?: string[] }[]) {
    const q = db.from(table).delete().eq('participant_id', pid);
    const del = await (not ? q.neq(not[0], not[1]) : q);
    if (!(TOLERANT_PARTS.has(table) && missingTable((del as any).error))) must(del, 'تعذّر إكمال التصفير، والأرشيف محفوظ');
  }
  if (ids.length) must(await db.from('model_submissions').delete().eq('participant_id', pid).in('model_id', ids), 'تعذّر إكمال التصفير، والأرشيف محفوظ');
  must(await db.from('capstones').delete().eq('participant_id', pid), 'تعذّر إكمال التصفير، والأرشيف محفوظ');
  return { archive_id: archiveId, counts };
}

// ── الانتقال إلى برنامج جديد ──
// من بين ids من أنهى برنامج دفعته الحالية (تقييمه الختامي فيه معتمد بقرار غير التمديد) وله مبادرة، وينتقل إلى برنامج آخر.
// تُقرأ قبل النقل، فبعده لا تُعرف دفعته السابقة. من لم ينه برنامجه ليس هنا، وتبقى وثيقته معه كما كانت. تعذّر القراءة يوقف النقل
// graduates: كل من أنهى برنامجه وينتقل إلى آخر، له مبادرة أو لا، فتعود حالته «في البرنامج» بعد نقله
export type Finished = Map<string, Record<string, unknown>>;
export async function finishedMovers(ids: string[], target: { id: string; program_id: string | null }): Promise<{ finished: Finished; graduates: Set<string> }> {
  const out: Finished = new Map(), graduates = new Set<string>();
  const finals = (await allFor(ids, () => db.from('final_evaluations').select('participant_id, program_id, decision, score, decided_at').eq('status', 'approved').order('participant_id').order('program_id')))
    .filter((f: any) => f.program_id !== target.program_id && f.decision !== 'extend');
  if (!finals.length) return { finished: out, graduates };
  const pids = [...new Set(finals.map((f: any) => f.participant_id))] as string[];
  const enrollments = (await allFor(pids, () => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('id'))).filter((e: any) => e.status !== 'withdrawn');
  const cohortIds = [...new Set(enrollments.map((e: any) => e.cohort_id))] as string[];
  const [cohorts, open, models, caps] = await Promise.all([
    allFor(cohortIds, () => db.from('cohorts').select('id, name, program_id, is_default').order('id'), 'id'),
    db.from('cohorts').select('id, name, program_id, is_default').eq('is_default', true).then((r: any) => must(r) ?? []),
    initiativeModels(),
    allFor(pids, () => db.from('capstones').select('participant_id').order('participant_id')),
  ]);
  const subs = models.length ? await allFor(pids, () => db.from('model_submissions').select('participant_id').in('model_id', models).order('participant_id').order('model_id')) : [];
  const has = new Set([...caps, ...subs].map((x: any) => x.participant_id));
  const found: { pid: string; cohort: any; final: any }[] = [];
  for (const pid of pids) {
    const { cohort } = pickCohort({ enrollments: enrollments.filter((e: any) => e.participant_id === pid), cohorts: [...cohorts, ...(open as any[])] }) as any;
    const final = cohort && cohort.id !== target.id ? finals.find((f: any) => f.participant_id === pid && f.program_id === cohort.program_id) : null;
    if (final) graduates.add(pid);
    if (final && has.has(pid)) found.push({ pid, cohort, final });
  }
  if (!found.length) return { finished: out, graduates };
  const programs = await allFor([...new Set(found.map((x) => x.final.program_id))] as string[], () => db.from('programs').select('id, name').order('id'), 'id');
  for (const { pid, cohort, final } of found) {
    out.set(pid, await orgAt(pid, final, contextOf(final, programs.find((x: any) => x.id === final.program_id)?.name, cohort, target)));
  }
  return { finished: out, graduates };
}
// جهته يوم اعتُمد ختاميه تُحفظ مع المبادرة، فلا تظهر لجهة انتقل إليها بعده (ofOrg في tracking.ts): جهته قبل أول قرار نقل تلا
// الاعتماد (participant.org)، وإلا فجهته الآن. تعذّر القراءة لا يوقف الأرشفة، فيبقى الحكم لجهة الدفعة
async function orgAt(pid: string, final: any, context: Record<string, unknown>) {
  try {
    const [log, p] = await Promise.all([
      db.from('audit_log').select('before, created_at').eq('entity', 'participants').eq('entity_id', pid).eq('action', 'participant.org').gt('created_at', final.decided_at).order('created_at').limit(1),
      db.from('participants').select('organization_id').eq('id', pid).maybeSingle(),
    ]);
    const first = (must(log) as any[] | null)?.[0];
    return { ...context, organization_id: first ? first.before?.org ?? null : (must(p) as any)?.organization_id ?? null };
  } catch (e) { console.error('initiative org:', (e as Error)?.message || e); return context; }
}
const contextOf = (final: any, program: string | null | undefined, cohort: any, target: { id?: string | null; program_id?: string | null } | null) => ({
  reason: NEW_PROGRAM, program_id: final.program_id, program_name: program ?? null,
  cohort_id: cohort?.id ?? null, cohort_name: cohort?.is_default ? null : cohort?.name ?? null, to_cohort_id: target?.id ?? null, to_program_id: target?.program_id ?? null,
  final: { decision: final.decision, score: final.score ?? null, decided_at: final.decided_at ?? null },
});

// من انتقل بعد إنهاء برنامج ولم تُؤرشف مبادرته معه (تعذّرت الأرشفة، أو اختيرت الوثيقة نفسها): سياقها كما كان سيُكتب عند النقل،
// فتصفيرها من ملفه يحفظها مبادرة سابقة لا نسخة استرجاع. current: دفعته الآن. null: لا برنامج منتهٍ بلا أرشيف
export async function missedArchive(pid: string, current: { id: string; program_id: string | null } | null): Promise<Record<string, unknown> | null> {
  if (!current?.program_id) return null;
  const finals = (must(await db.from('final_evaluations').select('program_id, decision, score, decided_at').eq('participant_id', pid).eq('status', 'approved').order('decided_at', { ascending: false })) ?? []) as any[];
  const done = (await movedSince(pid))?.programs || [];
  const final = finals.find((f) => f.program_id !== current.program_id && f.decision !== 'extend' && !done.includes(f.program_id));
  if (!final) return null;
  const enr = (must(await db.from('enrollments').select('cohort_id, created_at').eq('participant_id', pid).order('created_at', { ascending: false })) ?? []) as any[];
  const [cohorts, program] = await Promise.all([
    allFor([...new Set(enr.map((e) => e.cohort_id))] as string[], () => db.from('cohorts').select('id, name, program_id, is_default').order('id'), 'id'),
    db.from('programs').select('name').eq('id', final.program_id).maybeSingle(),
  ]);
  const cohort = enr.map((e) => cohorts.find((c: any) => c.id === e.cohort_id)).find((c: any) => c?.program_id === final.program_id) || null;
  return orgAt(pid, final, contextOf(final, (program.data as any)?.name, cohort, current));
}

// النقل لا يمر على من أنهى برنامجه بلا اختيار صريح لمبادرته: جديدة (تُؤرشف السابقة) أو الوثيقة نفسها
export const INITIATIVE_CHOICES = ['new', 'keep'];
export const needsInitiativeChoice = (finished: Finished, choice: unknown) => finished.size > 0 && !INITIATIVE_CHOICES.includes(String(choice));

// أرشفة مبادرة من انتقل فعلًا، بعد نجاح نقله مباشرة. النقل تم فلا يُرجعه تعذّرها: يُجمع من تعذّر ويُبلَّغ به المدير والتشغيل،
// ولا يُفقد من مبادرته شيء (الأرشيف يُحفظ قبل أي حذف)
// وقبلها تعود حالة من أنهى برنامجه «في البرنامج» (restart)، وإلا بقي في برنامجه الجديد بلا خطوة تالية ولا تذكير
export function moveArchiver(by: string, finished: Finished, choice: unknown, graduates: Set<string> = new Set()) {
  const failed: string[] = [], stuck: string[] = [];
  const restart = async (pid: string) => {
    if (!graduates.has(pid)) return;
    try {
      const hit = must(await db.from('participants').update({ status: 'enrolled', updated_at: new Date().toISOString() }).eq('id', pid).eq('status', 'completed').select('id')) as any[] | null;
      if (hit?.length) await audit('admin', by, 'participant.status', 'participants', pid, { status: 'completed' }, { status: 'enrolled', reason: INITIATIVE_MOVE_AR.restarted });
    } catch (e) {
      stuck.push(pid);
      console.error('status on move:', (e as Error)?.message || e);
    }
  };
  let archived = 0;
  return {
    async moved(pid: string) {
      await restart(pid);
      const context = choice === 'new' ? finished.get(pid) : null;
      if (!context) return;
      try {
        const r = await archiveInitiative(pid, by, context);
        if (r.empty) return;
        archived += 1;
        // تعذّر سطر السجل يُنبَّه إليه في audit نفسها، والأرشفة تمت فلا تُعد متعذّرة
        await audit('admin', by, 'capstone.archive', 'participants', pid, { archive_id: r.archive_id, counts: r.counts }, { reason: NEW_PROGRAM, program_id: context.program_id })
          .catch((e) => console.error('initiative archive audit:', (e as Error)?.message || e));
      } catch (e) {
        failed.push(pid);
        console.error('initiative archive on move:', (e as Error)?.message || e);
        await alertOps('internal', { action: 'initiative_archive', participant: pid, message: String((e as Error)?.message || e).slice(0, 200) }, { key: pid }).catch((x) => console.error('alert:', x));
      }
    },
    result: () => ({
      ...(archived ? { initiatives_archived: archived } : {}),
      ...(failed.length ? { initiatives_failed: failed } : {}),
      ...(failed.length || stuck.length ? { warning: [failed.length ? INITIATIVE_MOVE_AR.failed(failed.length) : '', stuck.length ? INITIATIVE_MOVE_AR.statusFailed(stuck.length) : ''].filter(Boolean).join(' ') } : {}),
    }),
  };
}

// ── القراءة من الأرشيف: ما أُرشف بالانتقال وحده. التصفير الإداري نسخة استرجاع لا مبادرة سابقة، فلا يُقرأ هنا ──
const ARCHIVE_COLS = 'id, participant_id, created_at, context:archived->context, capstone:archived->capstone';
const moved = (q: any) => q.eq('archived->context->>reason', NEW_PROGRAM);
const rowsOf = (r: any): any[] => {
  if (missingTable(r?.error)) return [];
  return (must(r) ?? []) as any[];
};

// آخر انتقال بمبادرة جديدة: وقته وبرامج ما أُرشف، فلا يُحسب توقيع على مبادرة سابقة توقيعًا على الجارية. null: لم ينتقل
export async function movedSince(pid: string): Promise<{ at: string; programs: string[] } | null> {
  const rows = rowsOf(await moved(db.from('capstone_resets').select('id, created_at, context:archived->context').eq('participant_id', pid)).order('created_at', { ascending: false }));
  return rows.length ? { at: rows[0].created_at, programs: rows.map((r: any) => r.context?.program_id).filter(Boolean) } : null;
}

// التقييم الختامي لبرنامج أُرشفت مبادرته لا يجمّد حقوق المبادرة الجارية (finalFrozenOf في capstone.ts). يعيد من صفوف الختامي ما يخص
// الجارية: كلها إلا المعتمد قبل أرشفة برنامجه. تعذّر قراءة الأرشيف يبقيها كلها، فتبقى مجمّدة عند الشك. وstrict يرمي
export async function currentFinals<T extends { participant_id: string; program_id?: string | null; status?: string; decided_at?: string | null }>(rows: T[], strict = false): Promise<T[]> {
  if (!rows.length) return rows;
  try {
    const ids = [...new Set(rows.map((r) => r.participant_id))];
    const archived: any[] = [];
    for (let i = 0; i < ids.length; i += 200) archived.push(...rowsOf(await moved(db.from('capstone_resets').select('participant_id, created_at, context:archived->context').in('participant_id', ids.slice(i, i + 200))).order('created_at', { ascending: false })));
    return rows.filter((r) => !(r.status === 'approved' && archived.some((x) => x.participant_id === r.participant_id && x.context?.program_id === r.program_id && !(Date.parse(String(r.decided_at)) > Date.parse(x.created_at)))));
  } catch (e) { if (strict) throw e; console.error('final frozen archives:', (e as Error)?.message || e); return rows; }
}

// نسخ الوثائق المؤرشفة التي فيها هذه البصمة: صفوف capstone_versions كما أُرشفت، لوثيقة حساب غير تجريبي
export async function archivedVersions(fingerprint: string): Promise<any[] | null> {
  const rows = rowsOf(await moved(db.from('capstone_resets').select('id, versions:archived->capstone_versions, participants(is_demo)')).contains('archived->capstone_versions', JSON.stringify([{ fingerprint }])).limit(5));
  return rows.find((r: any) => r.participants && !r.participants.is_demo)?.versions || null;
}

// «مبادرات سابقة» في ملف المشارك للإدارة: قراءة فقط
export async function previousInitiatives(pid: string) {
  const rows = rowsOf(await moved(db.from('capstone_resets').select(ARCHIVE_COLS).eq('participant_id', pid)).order('created_at', { ascending: false }));
  return rows.map((r: any) => ({
    id: r.id, title: r.capstone?.snapshot?.meta?.initiative || null, status: r.capstone?.status || null, approved_at: r.capstone?.approved_at || null, score: r.capstone?.score ?? null,
    program: r.context?.program_name || null, cohort: r.context?.cohort_name || null, decision: r.context?.final?.decision || null, archived_at: r.created_at,
  }));
}

// الوثائق المعتمدة المؤرشفة بالانتقال، ومعها تحديثات تنفيذها. filter يضيف نطاقه (جهة أو مشارك)، وcols ما يُضمَّن مع الصف
export async function approvedArchives(filter: (q: any) => any = (q) => q, cols = '') {
  return rowsOf(await filter(moved(db.from('capstone_resets').select(`${ARCHIVE_COLS}, updates:archived->capstone_updates${cols ? `, ${cols}` : ''}`)).eq('archived->capstone->>status', 'approved'))
    .order('created_at', { ascending: false }));
}
