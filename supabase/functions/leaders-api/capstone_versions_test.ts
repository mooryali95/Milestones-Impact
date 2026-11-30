// نسخ وثيقة المبادرة والفرق فصلًا بفصل (تصور تعديل الوثيقة بعد التقديم، المرحلة 2، قرار المالك 2026-11-30)
// بقاعدة في الذاكرة (_fake_db.ts)
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const X = await import('./capstone.ts');
const { changesView, chapterDiff, versionSnapshot, versionFingerprint } = await import('./capstone-versions.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(940001);

const doc = (goal: string, extra: Row[] = []) => ({
  meta: { ref: 'MI-CP-X', initiative: 'مبادرة', participant: { name: 'قائد' }, org: { name: 'جهة' } },
  summary: 'خلاصة',
  sections: [
    { key: 'charter', title: 'بطاقة المبادرة', dimension: 'impact', icon: '◆', fields: [{ key: 'goal', label: 'الهدف', type: 'text', value: goal }, { key: 'scope', label: 'النطاق', type: 'text', value: 'ثابت' }] },
    { key: 'risks', title: 'المخاطر', fields: [{ key: 'list', label: 'المخاطر', type: 'table', value: [['تأخر', 'عالٍ']] }] },
    ...extra,
  ],
  review: { score: 90 },
});

Deno.test('اللقطة تحفظ ما في الإجابات وحده: لا اسم ولا جهة ولا درجة', () => {
  const s = versionSnapshot(doc('أ'));
  assertEquals(Object.keys(s).sort(), ['sections', 'summary']);
  assertEquals(s.sections[0], { key: 'charter', title: 'بطاقة المبادرة', fields: [{ key: 'goal', label: 'الهدف', value: 'أ' }, { key: 'scope', label: 'النطاق', value: 'ثابت' }] });
  assert(!JSON.stringify(s).includes('قائد') && !JSON.stringify(s).includes('جهة'));
  assertEquals(versionFingerprint(s, 'AAAA-BBBB-CCCC-DDDD'), 'AAAA-BBBB-CCCC-DDDD');
  assertEquals(versionFingerprint(s), versionFingerprint(versionSnapshot(doc('أ'))));
  assert(versionFingerprint(s) !== versionFingerprint(versionSnapshot(doc('ب'))));
});

Deno.test('الفرق فصلًا بفصل: المتغير وحده بقيمتيه، والمضاف والمحذوف', () => {
  const a = versionSnapshot(doc('أ'));
  const b = versionSnapshot(doc('ب', [{ key: 'new', title: 'جديد', fields: [{ key: 'x', label: 'س', value: 'قيمة' }] }]));
  const d = chapterDiff(a, b);
  assertEquals(d.map((c: Row) => [c.key, c.state]), [['charter', 'changed'], ['new', 'added']]);
  assertEquals(d[0].fields, [{ key: 'goal', label: 'الهدف', before: 'أ', after: 'ب' }]);
  assertEquals(chapterDiff(b, a).map((c: Row) => [c.key, c.state]), [['charter', 'changed'], ['new', 'removed']]);
  assertEquals(chapterDiff(a, a), []);
  assertEquals(chapterDiff({ ...a, summary: '' }, a)[0].key, 'summary');
});

Deno.test('الفرق يظهر حين تعود الوثيقة وحدها: آخر نسخة إرسال ولها سابقة', () => {
  const s = versionSnapshot(doc('أ'));
  assertEquals(changesView([{ version: 1, kind: 'submit', snapshot: s }]), null);
  assertEquals(changesView([{ version: 2, kind: 'approve', snapshot: s }, { version: 1, kind: 'submit', snapshot: s }]), null);
  const v: any = changesView([{ version: 2, kind: 'submit', snapshot: versionSnapshot(doc('ب')), created_at: 'b' }, { version: 1, kind: 'submit', snapshot: s, created_at: 'a' }]);
  assertEquals([v.from.version, v.to.version, v.chapters.length], [1, 2, 1]);
});

function world() {
  const tables: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'قائد', email: 'v1@example.sa', is_demo: false, is_test: false, status: 'enrolled' }],
    capstone_versions: [],
    audit_log: [],
  };
  installFake(tables);
  return tables;
}

Deno.test('كل إرسال نسخة برقم تالٍ وصاحب فعل، والفرق يُحسب عند القراءة ولا يُخزَّن', async () => {
  const t = world();
  await X.recordVersion(P, 'submit', versionSnapshot(doc('أ')), 'v1@example.sa');
  assertEquals(await X.changesFor(P), null, 'أول تقديم بلا فرق');
  await X.recordVersion(P, 'submit', versionSnapshot(doc('ب')), 'v1@example.sa');
  assertEquals(t.capstone_versions.map((r) => [r.version, r.kind, r.created_by]), [[1, 'submit', 'v1@example.sa'], [2, 'submit', 'v1@example.sa']]);
  assert(t.capstone_versions.every((r) => r.fingerprint && !('chapters' in r)));
  const c = await X.changesFor(P);
  assertEquals(c?.chapters.map((x: Row) => x.key), ['charter']);
  assertEquals(c?.chapters[0].fields[0].after, 'ب');
});

Deno.test('تعذّر جدول النسخ لا يُفشل الإرسال ولا القراءة', async () => {
  installFake({ participants: [], audit_log: [] } as any);
  await X.recordVersion(P, 'submit', versionSnapshot(doc('أ')), null);
  assertEquals(await X.changesFor(P), null);
});
