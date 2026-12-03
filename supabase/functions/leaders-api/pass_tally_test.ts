// «شروط الشهادة X من Y» (توحيد التقدم، المرحلة 5): من passChecklist نفسها، وعمودها في التصديرين بجانب الأعمدة القديمة
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { passTallyAr } from './pass.js';
import { COHORT_EXPORT_COLUMNS, exportRows, sheetColumns } from './cohort-export.js';
import { exportColumns } from './participants-export.js';

Deno.test('passTallyAr: X من Y، ولا مجموع لصيغة بلا بنود معدودة', () => {
  assertEquals(passTallyAr({ done: 1, total: 3 }), '1 من 3');
  assertEquals(passTallyAr({ done: 0, total: 0 }), null);
  assertEquals(passTallyAr(null), null);
});

Deno.test('تصدير الدفعة: عمود شروط الشهادة بجانب الجاهزية القديمة', () => {
  const keys = COHORT_EXPORT_COLUMNS.map((c) => c.key);
  assertEquals(keys.includes('readiness'), true);
  assertEquals(keys.indexOf('pass_tally'), keys.indexOf('readiness') + 1);
  const rows = (exportRows as any)({ people: [{ id: 'a', full_name: 'أ' }], capstones: [{ participant_id: 'a', status: 'approved', readiness: 80 }], pass: { a: '2 من 3' } });
  assertEquals(rows[0].pass_tally, '2 من 3');
  assertEquals(rows[0].readiness, 80);
  assertEquals(sheetColumns(rows).find((c) => c.key === 'pass_tally')!.get(rows[0]), '2 من 3');
});

Deno.test('تصدير المشاركين: شروط الشهادة بعد الإنجاز في مجموعة الحالة', () => {
  const keys = exportColumns(['status']).map((c: any) => c.key);
  assertEquals(keys.indexOf('pass'), keys.indexOf('progress') + 1);
});
