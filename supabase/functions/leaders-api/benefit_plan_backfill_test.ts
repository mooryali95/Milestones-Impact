// تعبئة خط أساس المنافع (scripts/backfill-benefit-plan.ts → tracking.ts pinBenefitPlans): المعتمد الأول من نسخة الاعتماد،
// وإلا اللقطة الحالية بأصل rebuilt. dry لا يكتب، والتكرار لا يمس صفًا مثبتًا
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
import { versionSnapshot } from './capstone-versions.js';
const T = await import('./tracking.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const A = U(1), B = U(2), C = U(3);
const COLS = ['المنفعة', 'المؤشر وطريقة القياس', 'خط الأساس', 'المستهدف', 'المالك بعد التسليم', 'معلم القيمة'];
const doc = (rows: string[][]) => ({ meta: {}, sections: [{ key: 'benefits-register', fields: [{ key: 'benefits', type: 'table', columns: COLS, value: rows }] }] });
const FIRST = doc([['رضا', 'نسبة', '60', '80', 'الخدمات', '']]);
const NOW = doc([['رضا', 'نسبة', '70', '80', 'الخدمات', '']]);

function world(opts: any = {}) {
  const tables: Record<string, Row[]> = {
    capstones: [
      // A: عُدّلت منافعها بتحديث مقبول، ولها نسخة اعتماد
      { participant_id: A, status: 'approved', approved_at: '2026-10-01T00:00:00Z', snapshot: NOW, benefit_plan: null },
      // B: لا نسخة اعتماد (قبل حفظ النسخ)
      { participant_id: B, status: 'approved', approved_at: '2026-09-01T00:00:00Z', snapshot: FIRST, benefit_plan: null },
      // C: مثبتة من قبل
      { participant_id: C, status: 'approved', approved_at: '2026-09-01T00:00:00Z', snapshot: FIRST, benefit_plan: { v: 1, origin: 'approval', pinned_at: 'x', benefits: [] } },
    ],
    capstone_versions: [{ participant_id: A, version: 2, kind: 'approve', snapshot: versionSnapshot(FIRST), created_at: '2026-10-01T00:00:00Z' }],
    capstone_updates: [],
    audit_log: [],
  };
  installFake(tables, opts);
  return tables;
}

Deno.test('التعبئة dry: تعدّ وتطبع الفرق ولا تكتب', async () => {
  const t = world();
  const lines: string[] = [];
  const r = await T.pinBenefitPlans({ dry: true, log: (s: string) => lines.push(s) });
  assertEquals(r, { candidates: 2, pinned: 0, rebuilt: 1, changed: 1, failed: 0, kinds: { match: 1, values: 1, structure: 0 }, valuesConfirmed: 0, dry: true });
  assertEquals(t.capstones.map((c) => c.benefit_plan?.origin ?? null), [null, null, 'approval']);
  assertEquals(lines.length, 1);
  assertEquals(lines[0].startsWith(A), true);
});

Deno.test('التعبئة confirm: المعتمد الأول لمن له نسخة، وrebuilt لغيره، والمثبت لا يُمس، والتكرار لا يغير شيئًا', async () => {
  const t = world();
  const r = await T.pinBenefitPlans({ dry: false });
  assertEquals(r, { candidates: 2, pinned: 2, rebuilt: 1, changed: 1, failed: 0, kinds: { match: 1, values: 1, structure: 0 }, valuesConfirmed: 0, dry: false });
  const [a, b, c] = t.capstones;
  assertEquals([a.benefit_plan.origin, a.benefit_plan.benefits[0].baseline], ['approval', '60']);
  assertEquals([b.benefit_plan.origin, b.benefit_plan.benefits[0].baseline], ['rebuilt', '60']);
  assertEquals(c.benefit_plan.pinned_at, 'x');
  assertEquals(t.audit_log.map((x) => x.action), ['capstone.benefits-pinned', 'capstone.benefits-pinned']);
  assertEquals(await T.pinBenefitPlans({ dry: false }), { candidates: 0, pinned: 0, rebuilt: 0, changed: 0, failed: 0, kinds: { match: 0, values: 0, structure: 0 }, valuesConfirmed: 0, dry: false });
});

// T-29: عطل قراءة نسخة الاعتماد كان يُهمَل فتُثبَّت اللقطة الحالية بأصل rebuilt على أنها المعتمد الأول
const readFails = { fail: (table: string, op: any) => (table === 'capstone_versions' && op.kind === 'select' ? { message: 'boom' } : null) };
for (const dry of [true, false]) {
  Deno.test(`T-29 ${dry ? 'dry' : 'confirm'}: عطل قراءة نسخة الاعتماد يوقف المبادرة ويعدّها ولا يثبّت شيئًا`, async () => {
    const t = world(readFails);
    const r: any = await T.pinBenefitPlans({ dry });
    assertEquals([r.failed, r.pinned, r.rebuilt, r.kinds], [2, 0, 0, { match: 0, values: 0, structure: 0 }]);
    assertEquals(t.capstones.map((c) => c.benefit_plan?.origin ?? null), [null, null, 'approval']);
    assertEquals(t.audit_log.length, 0);
  });
}

Deno.test('تقرير التجربة: البنية تُفصل عن القيم، ومراجعة أكّدها الراعي بعد التحديث المقبول تُعدّ للقيم', async () => {
  const t = world();
  const D = U(4);
  t.capstones.push({ participant_id: D, status: 'approved', approved_at: '2026-10-01T00:00:00Z', snapshot: doc([['رضا', 'نسبة', '60', '80', 'الخدمات', ''], ['وقت', 'أيام', '9', '5', 'الخدمات', '']]), benefit_plan: null });
  t.capstone_versions.push({ participant_id: D, version: 1, kind: 'approve', snapshot: versionSnapshot(FIRST), created_at: '2026-10-01T00:00:00Z' });
  t.capstone_versions.push({ participant_id: A, version: 3, kind: 'update', outcome: null, snapshot: versionSnapshot(NOW), created_at: '2026-11-01T00:00:00Z' });
  t.capstone_updates.push({ id: 'u1', participant_id: A, verify_status: 'confirmed', verify_at: '2026-11-10T00:00:00Z' });
  t.capstone_updates.push({ id: 'u0', participant_id: A, verify_status: 'confirmed', verify_at: '2026-10-10T00:00:00Z' });
  const r: any = await T.pinBenefitPlans({ dry: true });
  assertEquals([r.kinds, r.valuesConfirmed, r.failed], [{ match: 1, values: 1, structure: 1 }, 1, 0]);
  assertEquals(t.capstones.every((c) => c.participant_id === C || c.benefit_plan === null), true);
});
