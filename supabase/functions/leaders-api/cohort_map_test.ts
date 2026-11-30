import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { cohortMatrix, lastActivityAt, rosterCsvRows } from './cohort-map.js';

Deno.test('cohort-map: آخر نشاط يجمع الطوابع ويتجاهل الفارغ', () => {
  assertEquals(lastActivityAt('2026-10-01T00:00:00Z', null, ['2026-11-02T00:00:00Z'], []), '2026-11-02T00:00:00.000Z');
});

Deno.test('cohort-map: المصفوفة تعدّ المعدودين في خلاياهم', () => {
  const m = cohortMatrix([{ stage: 'أ', country: 'SA', stuck_days: 20, progress: 1 }, { stage: 'أ', country: 'SA', stuck_days: 0, progress: 1 }], 'country');
  assertEquals((m.cells as Record<string, unknown>)['أ|SA'], { n: 2, late: 0, stuck: 1, risk: 'stuck' });
});

Deno.test('cohort-map: file.ts يرسل cohort_id وlast_activity_at', async () => {
  const src = await Deno.readTextFile(new URL('./file.ts', import.meta.url));
  for (const k of ['cohort_id: st.program?.cohort?.id', 'last_activity_at: lastActivityAt(']) assertEquals(src.includes(k), true, k);
  assertEquals(rosterCsvRows([{ name: 'ت', is_test: true }]).length, 0);
});
