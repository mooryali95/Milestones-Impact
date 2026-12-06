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

function world() {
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
    audit_log: [],
  };
  installFake(tables, {});
  return tables;
}

Deno.test('التعبئة dry: تعدّ وتطبع الفرق ولا تكتب', async () => {
  const t = world();
  const lines: string[] = [];
  const r = await T.pinBenefitPlans({ dry: true, log: (s: string) => lines.push(s) });
  assertEquals(r, { candidates: 2, pinned: 0, rebuilt: 1, changed: 1, dry: true });
  assertEquals(t.capstones.map((c) => c.benefit_plan?.origin ?? null), [null, null, 'approval']);
  assertEquals(lines.length, 1);
  assertEquals(lines[0].startsWith(A), true);
});

Deno.test('التعبئة confirm: المعتمد الأول لمن له نسخة، وrebuilt لغيره، والمثبت لا يُمس، والتكرار لا يغير شيئًا', async () => {
  const t = world();
  const r = await T.pinBenefitPlans({ dry: false });
  assertEquals(r, { candidates: 2, pinned: 2, rebuilt: 1, changed: 1, dry: false });
  const [a, b, c] = t.capstones;
  assertEquals([a.benefit_plan.origin, a.benefit_plan.benefits[0].baseline], ['approval', '60']);
  assertEquals([b.benefit_plan.origin, b.benefit_plan.benefits[0].baseline], ['rebuilt', '60']);
  assertEquals(c.benefit_plan.pinned_at, 'x');
  assertEquals(t.audit_log.map((x) => x.action), ['capstone.benefits-pinned', 'capstone.benefits-pinned']);
  assertEquals(await T.pinBenefitPlans({ dry: false }), { candidates: 0, pinned: 0, rebuilt: 0, changed: 0, dry: false });
});
