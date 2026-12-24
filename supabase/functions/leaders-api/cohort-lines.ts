// خط الدفعات من القاعدة (cohort-line.js): قراءة واحدة للنسخ المثبتة. التعذّر يترك الخط فارغًا، فتعرض الشاشة حالة الدفعة وتاريخيها وحدهما
import { db, must } from './core.ts';
import { cohortLine } from './cohort-line.js';

type Row = Record<string, any>;
export async function cohortLines(cohorts: Row[], today = new Date().toISOString().slice(0, 10)): Promise<Record<string, unknown>> {
  const live = (cohorts || []).filter((c) => c.starts_on && c.program_version_id && c.status !== 'closed' && !c.is_default && !(c.ends_on && String(c.ends_on).slice(0, 10) < today));
  if (!live.length) return {};
  try {
    const versions = (must(await db.from('program_versions').select('id, data').in('id', [...new Set(live.map((c) => c.program_version_id))])) ?? []) as Row[];
    const byId = new Map(versions.map((v) => [v.id, v]));
    return Object.fromEntries(live.map((c) => [c.id, cohortLine(c, byId.get(c.program_version_id), today)]));
  } catch (e) {
    console.error('cohort lines', (e as Error)?.message || e);
    return {};
  }
}
