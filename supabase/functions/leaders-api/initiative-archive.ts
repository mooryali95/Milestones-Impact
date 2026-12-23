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

export const NEW_PROGRAM = 'new_program';
export const CAPSTONE_RESET_PARTS = ['card_reopen_requests', 'capstone_share_notes', 'capstone_shares', 'capstone_updates', 'capstone_assessments', 'capstone_change_requests', 'capstone_versions'] as const;
const RESET_TOLERANT = new Set<string>(['capstone_assessments', 'capstone_change_requests', 'card_reopen_requests']);

// نماذج المبادرة: البطاقة وكل نموذج له موضع في الوثيقة (capstone_sort). نماذج المكتبة الأخرى (اتفاق التعلم مثلًا) تبقى
async function initiativeModels(): Promise<string[]> {
  const models = (must(await db.from('learning_models').select('id, key, capstone_sort')) ?? []) as any[];
  return models.filter((m) => m.capstone_sort != null || m.key === 'initiative-charter').map((m) => m.id);
}

export type ArchiveResult = { empty?: true; archive_id?: string; counts: Record<string, number> };
export async function archiveInitiative(pid: string, by: string, context: Record<string, unknown> | null = null): Promise<ArchiveResult> {
  const ids = await initiativeModels();
  const [cap, subs, ...parts] = await Promise.all([
    db.from('capstones').select('*').eq('participant_id', pid).maybeSingle(),
    ids.length ? db.from('model_submissions').select('*').eq('participant_id', pid).in('model_id', ids) : Promise.resolve({ data: [], error: null }),
    ...CAPSTONE_RESET_PARTS.map((t) => db.from(t).select('*').eq('participant_id', pid).then((r: any) => (RESET_TOLERANT.has(t) && missingTable(r.error) ? { data: [], error: null } : r))),
  ]);
  for (const r of [cap, subs, ...parts]) if ((r as any).error) throw new Fail('تعذّرت قراءة المبادرة الآن، حاول بعد قليل', 503);
  const archived: Record<string, any> = { ...(context ? { context } : {}), capstone: cap.data || null, submissions: subs.data || [] };
  const counts: Record<string, number> = { capstone: cap.data ? 1 : 0, submissions: (subs.data || []).length };
  CAPSTONE_RESET_PARTS.forEach((t, i) => { archived[t] = (parts[i] as any).data || []; counts[t] = archived[t].length; });
  if (!Object.values(counts).some(Boolean)) return { empty: true, counts };
  // الأرشيف أولًا: إن تعذّر حفظه لا يُحذف شيء
  const ins = await db.from('capstone_resets').insert({ participant_id: pid, archived, counts, reset_by: by }).select('id').single();
  if (ins.error) throw new Fail(['42P01', 'PGRST205'].includes((ins.error as any).code) || /capstone_resets/.test(ins.error.message || '') ? 'تصفير المبادرة غير متاح قبل ترحيل قاعدة البيانات' : 'تعذّر حفظ الأرشيف، فلم يُحذف شيء', 503);
  const archiveId = (ins.data as any).id as string;
  for (const t of CAPSTONE_RESET_PARTS) {
    const del = await db.from(t).delete().eq('participant_id', pid);
    if (!(RESET_TOLERANT.has(t) && missingTable((del as any).error))) must(del, 'تعذّر إكمال التصفير، والأرشيف محفوظ');
  }
  if (ids.length) must(await db.from('model_submissions').delete().eq('participant_id', pid).in('model_id', ids), 'تعذّر إكمال التصفير، والأرشيف محفوظ');
  must(await db.from('capstones').delete().eq('participant_id', pid), 'تعذّر إكمال التصفير، والأرشيف محفوظ');
  return { archive_id: archiveId, counts };
}

// ── الانتقال إلى برنامج جديد ──
// من بين ids من أنهى برنامج دفعته الحالية (تقييمه الختامي فيه معتمد بقرار غير التمديد) وله مبادرة، وينتقل إلى برنامج آخر.
// تُقرأ قبل النقل، فبعده لا تُعرف دفعته السابقة. من لم ينه برنامجه ليس هنا، وتبقى وثيقته معه كما كانت. تعذّر القراءة يوقف النقل
export type Finished = Map<string, Record<string, unknown>>;
export async function finishedMovers(ids: string[], target: { id: string; program_id: string | null }): Promise<Finished> {
  const out: Finished = new Map();
  const finals = (await allFor(ids, () => db.from('final_evaluations').select('participant_id, program_id, decision, score, decided_at').eq('status', 'approved').order('participant_id').order('program_id')))
    .filter((f: any) => f.program_id !== target.program_id && f.decision !== 'extend');
  if (!finals.length) return out;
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
    if (!has.has(pid)) continue;
    const { cohort } = pickCohort({ enrollments: enrollments.filter((e: any) => e.participant_id === pid), cohorts: [...cohorts, ...(open as any[])] }) as any;
    const final = cohort && cohort.id !== target.id ? finals.find((f: any) => f.participant_id === pid && f.program_id === cohort.program_id) : null;
    if (final) found.push({ pid, cohort, final });
  }
  if (!found.length) return out;
  const programs = await allFor([...new Set(found.map((x) => x.final.program_id))] as string[], () => db.from('programs').select('id, name').order('id'), 'id');
  for (const { pid, cohort, final } of found) {
    out.set(pid, {
      reason: NEW_PROGRAM, program_id: final.program_id, program_name: programs.find((x: any) => x.id === final.program_id)?.name ?? null,
      cohort_id: cohort.id, cohort_name: cohort.is_default ? null : cohort.name ?? null, to_cohort_id: target.id, to_program_id: target.program_id,
      final: { decision: final.decision, score: final.score ?? null, decided_at: final.decided_at ?? null },
    });
  }
  return out;
}

// النقل لا يمر على من أنهى برنامجه بلا اختيار صريح لمبادرته: جديدة (تُؤرشف السابقة) أو الوثيقة نفسها
export const INITIATIVE_CHOICES = ['new', 'keep'];
export const needsInitiativeChoice = (finished: Finished, choice: unknown) => finished.size > 0 && !INITIATIVE_CHOICES.includes(String(choice));

// أرشفة مبادرة من انتقل فعلًا، بعد نجاح نقله مباشرة. النقل تم فلا يُرجعه تعذّرها: يُجمع من تعذّر ويُبلَّغ به المدير والتشغيل،
// ولا يُفقد من مبادرته شيء (الأرشيف يُحفظ قبل أي حذف)
export function moveArchiver(by: string, finished: Finished, choice: unknown) {
  const failed: string[] = [];
  let archived = 0;
  return {
    async moved(pid: string) {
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
        await alertOps('internal', { at: 'initiative_archive', participant: pid, message: String((e as Error)?.message || e).slice(0, 200) }, { key: pid }).catch((x) => console.error('alert:', x));
      }
    },
    result: () => ({
      ...(archived ? { initiatives_archived: archived } : {}),
      ...(failed.length ? { initiatives_failed: failed, warning: INITIATIVE_MOVE_AR.failed(failed.length) } : {}),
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
