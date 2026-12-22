// ════════════════════════════════════════════════════════════════
// جهة المشارك ودفعته لكل بند يراه الخبير: المصدر الواحد في الخادم (تصور صفحة الخبير، المرحلة 1)
// ════════════════════════════════════════════════════════════════
// الجهة من participants.organization_id واسمها من organizations، والدفعة من pickCohort (قاعدة cohortOf نفسها).
// أربع قراءات مجمّعة أيًا كان عدد المشاركين (حساب العرض لا يصل قوائم الخبير، فلا دفعة عرض هنا). للعرض والتجميع وحدهما: لا تفتح نطاقًا ولا تعدّ شيئًا، فالمستدعي يمرّر من في
// نطاق الخبير وحدهم. وتعذّرها خريطة فارغة بعلامة error، فيغيب السطر ويبقى البند.
import { all, allFor, db } from './core.ts';
import { pickCohort } from './logic.js';

export type PersonScope = { org_id: string | null; org_name: string | null; cohort_id: string | null; cohort_name: string | null };
// program_id: برنامج دفعته، لمن يقارن به (التقييم الختامي). ليس من الحقول المرسلة
// error: تعذّرت القراءة. لا تُوزَّع الأعداد حينها ولا يُصفّى بالدفعة، ويُقال للمستعمل (scopeFlag)
export type PersonScopes = { of: Map<string, PersonScope>; program: Map<string, string | null>; error?: boolean };

export async function personScopes(pids: (string | null | undefined)[]): Promise<PersonScopes> {
  const ids = [...new Set(pids.filter(Boolean))] as string[];
  const of = new Map<string, PersonScope>(), program = new Map<string, string | null>();
  if (!ids.length) return { of, program };
  try {
    const [people, cohorts, enr] = await Promise.all([
      // counting-exempt: جهة كل مشارك في بنود الخبير للعرض، لا عدّ
      allFor(ids, () => db.from('participants').select('id, organization_id').order('id'), 'id'),
      all((f, t) => db.from('cohorts').select('id, name, is_default, program_id').order('id').range(f, t)),
      allFor(ids, () => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('participant_id')),
    ]);
    const orgIds = [...new Set((people as any[]).map((p) => p.organization_id).filter(Boolean))] as string[];
    const orgs = orgIds.length ? await allFor(orgIds, () => db.from('organizations').select('id, name').order('id'), 'id') : [];
    const orgName = new Map<string, string>((orgs as any[]).map((o) => [o.id, o.name || '']));
    const enrOf = new Map<string, any[]>();
    for (const r of enr as any[]) (enrOf.get(r.participant_id) || enrOf.set(r.participant_id, []).get(r.participant_id)!).push(r);
    for (const p of people as any[]) {
      const c = pickCohort({ enrollments: enrOf.get(p.id) || [], cohorts: cohorts as any[] } as any).cohort as any;
      of.set(p.id, { org_id: p.organization_id || null, org_name: p.organization_id ? orgName.get(p.organization_id) || null : null, cohort_id: c?.id || null, cohort_name: c?.name || null });
      program.set(p.id, c?.program_id || null);
    }
    return { of, program };
  } catch (err) {
    console.error('person scopes:', (err as Error)?.message || err);
    return { of: new Map(), program: new Map(), error: true };
  }
}

/** علامة الرد حين تعذّرت مواضع أصحابه: بوابة الخبير تقول «تعذّرت التصفية» بدل قائمة فارغة */
export const scopeFlag = (scopes: PersonScopes): { scope_error?: true } => (scopes.error ? { scope_error: true } : {});

/** ختم صفوف بمواضع أصحابها. pid: كيف يُقرأ صاحب الصف. من لم يُعرف موضعه يبقى صفه كما هو (لا «أفراد» بالخطأ) */
export function stampScope<T extends Record<string, any>>(rows: T[] | null | undefined, scopes: PersonScopes, pid: (x: T) => string | null | undefined = (x) => x.participant_id): (T & Partial<PersonScope>)[] {
  return (rows || []).map((x) => ({ ...x, ...(scopes.of.get(String(pid(x) || '')) || {}) }));
}
