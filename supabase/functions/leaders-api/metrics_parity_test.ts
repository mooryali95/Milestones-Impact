// قاموس الأرقام (تصور لوحة الإدارة 2026-12-14، المرحلة 1): الرقم الواحد بالقيمة نفسها في النظرة العامة (admin.overview)
// والرؤية الشاملة (admin.insight) والأثر (admin.impact) لعالم ثابت واحد، وكلها من metricsOf في metrics.js.
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
import { METRIC_KEYS, metricsOf } from './metrics.js';
import { METRIC_AR } from './labels.js';

const A = await import('./admin.ts');
const IN = await import('./insight.ts');
const I = await import('./impact.ts');

const past = '2026-01-01', future = '2099-01-01';
const P = (id: string, status: string, extra: Record<string, unknown> = {}) => ({ id, status, full_name: id, created_at: past, is_demo: false, is_test: false, merged_into: null, ...extra });
export function world() {
  const participants = [
    P('p1', 'placed'),               // في دفعة بدأت
    P('p2', 'placed'),               // في دفعة لم تبدأ: بانتظار قرار إداري
    P('p3', 'placed'),               // بلا إلحاق: بانتظار قرار إداري
    P('p4', 'enrolled'),             // اجتاز الختامي: أتم، ويبقى «في البرنامج» بحالته المخزنة
    P('p5', 'suspended'),
    P('p6', 'profiled'),
    P('p7', 'pending_approval'),
    P('p8', 'pending_approval'),
    P('t1', 'enrolled', { is_test: true }),           // حساب اختبار: خارج الأرقام في كل الشاشات
    P('m1', 'pending_approval', { merged_into: 'p7' }), // مدموج في غيره: خارج الأرقام في كل الشاشات
    P('d1', 'enrolled', { is_demo: true }),
  ];
  const tables: Record<string, any[]> = {
    participants,
    cohorts: [{ id: 'c1', name: 'بدأت', starts_on: past, status: 'running' }, { id: 'c2', name: 'قادمة', starts_on: future, status: 'open' }],
    enrollments: [
      { participant_id: 'p1', cohort_id: 'c1', status: 'active', created_at: past },
      { participant_id: 'p2', cohort_id: 'c2', status: 'active', created_at: past },
      { participant_id: 'p4', cohort_id: 'c1', status: 'active', created_at: past },
      { participant_id: 'p5', cohort_id: 'c1', status: 'active', created_at: past },
    ],
    programs: [{ id: 'prog', is_default: true, name: 'البرنامج' }],
    final_evaluations: [{ participant_id: 'p4', status: 'approved', decision: 'pass' }],
  };
  return { tables, fake: installFake(tables) };
}

const EXPECTED = { registered: 8, approved: 4, started: 2, in_program: 4, awaiting_approval: 2, awaiting_admin: 4 };

Deno.test('القاموس: لكل مقياس اسم وتعريف بسطر بلا شرطة، ومفاتيحه هي مفاتيح الحساب', () => {
  assertEquals(Object.keys(METRIC_AR), METRIC_KEYS);
  for (const k of METRIC_KEYS) {
    const { name, def } = (METRIC_AR as any)[k];
    assertEquals(typeof name === 'string' && name.length > 0 && typeof def === 'string' && def.length > 10, true, k);
    assertEquals(/[–—]|\n/.test(name + def), false, k);
  }
  // الاسمان المختلفان للمجموعتين المختلفتين (قرار المالك 1)
  assertEquals(METRIC_AR.awaiting_approval.name !== METRIC_AR.awaiting_admin.name, true);
});

Deno.test('المقياس الواحد بالقيمة نفسها في النظرة العامة والرؤية الشاملة والأثر', async () => {
  const { fake } = world();
  const o: any = await A.overview({});
  const ins: any = await IN.adminInsight();
  const imp: any = await I.adminReport({});
  assertEquals(o.metrics, EXPECTED);
  assertEquals(ins.by_org.total.metrics, EXPECTED);
  assertEquals(ins.by_cohort.total.metrics, EXPECTED);
  // الأثر لا يقرأ الحالة المحسوبة: ما يحتاجها مجهول (null) لا صفر، والباقي مطابق
  for (const k of ['registered', 'approved', 'in_program', 'awaiting_approval']) assertEquals(imp.metrics[k], (EXPECTED as any)[k], k);
  assertEquals([imp.metrics.started, imp.metrics.awaiting_admin], [null, null]);
  // «المسجلون» في النظرة العامة هو total القائم نفسه
  assertEquals(o.total, EXPECTED.registered);
  // الرد الخفيف لمكتب اليوم (only: 'metrics'): القاموس والحالة المحسوبة بقيمتيهما في الرد الكامل، وبرحلات أقل إلى القاعدة
  const before = fake.stats.trips;
  const lite: any = await A.overview({ only: 'metrics' });
  const liteTrips = fake.stats.trips - before;
  await A.overview({});
  assert(liteTrips < fake.stats.trips - before - liteTrips, 'الرد الخفيف أقل رحلات من الكامل');
  assertEquals([lite.metrics, lite.by_program, lite.total], [o.metrics, o.by_program, o.total]);
  assertEquals(lite.matrix, undefined);
  assertEquals(fake.writes.length, 0, 'لا كتابة');
  fake.restore();
});

Deno.test('بالجهة: مجموع أرقام الجهات يساوي الإجمالي', async () => {
  const { tables, fake } = world();
  tables.participants[0].organization_id = 'o1';
  tables.participants[6].organization_id = 'o1';
  const ins: any = await IN.adminInsight();
  for (const k of METRIC_KEYS) assertEquals(ins.by_org.groups.reduce((a: number, g: any) => a + g.metrics[k], 0), ins.by_org.total.metrics[k], k);
  const o1: any = await A.overview({ org: 'o1' });
  const g1 = ins.by_org.groups.find((g: any) => g.key === 'o1');
  assertEquals(o1.metrics, g1.metrics);
  fake.restore();
});

Deno.test('metricsOf بلا الحالة المحسوبة: ما يحتاجها null', () => {
  const m = metricsOf([{ status: 'placed' }, { status: 'pending_approval' }], { states: false });
  assertEquals(m, { registered: 2, approved: 1, started: null, in_program: 1, awaiting_approval: 1, awaiting_admin: null });
});
