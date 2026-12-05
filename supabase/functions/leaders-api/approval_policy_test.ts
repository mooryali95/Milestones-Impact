// تصور قرار الشهادة، المرحلة 2أ: جدول المطابقة بجوار شفرة الخادم (القسم 7 من التصور).
// لكل (طريقة الاعتماد × حجم اللجنة × التعديل الكبير × الأصوات)، ومنها الإعدادات الناقصة والخاطئة،
// نتيجة canSign(resolvePolicy(...)) = نتيجة approvalState الحالية حرفيًا
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { approvalState, canSign, DECIDED_AS_VALUES, resolvePolicy, SIGNER_ROLES } from './final.js';

const votesOf = (yes: number, no: number) => [
  ...Array.from({ length: yes }, (_, i) => ({ by: `y${i}@x.sa`, vote: 'approve' })),
  ...Array.from({ length: no }, (_, i) => ({ by: `n${i}@x.sa`, vote: 'return' })),
];
const CONFIGS: unknown[] = [null, undefined, {}, 'x', 7, [], { approval: 'bogus' }, { committee_size: 0 }, { committee_size: 10 }, { committee_size: '3' }, { committee_size: NaN },
  { approval: 'committee_majority' }, { approval: 'committee_unanimous', committee_size: 'x' }];
for (const approval of ['expert', 'committee_majority', 'committee_unanimous']) for (const committee_size of [1, 2, 3, 4, 5, 7]) CONFIGS.push({ approval, committee_size });

for (const cfg of CONFIGS) for (const largeAdjust of [false, true]) {
  Deno.test(`canSign = approvalState: ${JSON.stringify(cfg) ?? 'undefined'} × large_adjust=${largeAdjust}`, () => {
    const policy = resolvePolicy({ program: { final_eval: cfg } });
    for (let yes = 0; yes <= 8; yes++) for (let no = 0; no <= 4; no++) {
      const votes = votesOf(yes, no);
      const want = approvalState(votes, cfg as any, { largeAdjust });
      for (const role of ['lead', 'admin']) assertEquals(canSign(policy, role, { votes, largeAdjust }).state, want);
    }
  });
}

Deno.test('كل دور يوقّع يُترجم إلى قيمة يقبلها قيد decided_as', () => {
  const p = resolvePolicy({});
  for (const role of SIGNER_ROLES) {
    const r = canSign(p, role, { votes: [] });
    assertEquals(r.allowed, true);
    assertEquals(DECIDED_AS_VALUES.includes(String(r.decided_as)), true, role);
  }
  assertEquals(canSign(p, 'deputy_approved').decided_as, 'deputy');
  assertEquals(canSign(p, 'lead').decided_as, 'lead');
  assertEquals(canSign(p, 'admin').decided_as, 'admin');
  const rv = canSign(p, 'reviewer', { reviewerKey: true });
  assertEquals(DECIDED_AS_VALUES.includes(String(rv.decided_as)), true);
  assertEquals(canSign(p, 'coordinator').decided_as, null);
});
