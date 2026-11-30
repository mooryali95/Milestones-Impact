// بوابة الجودة عند التسليم (H6/H7) وحالة المرحلة (M1): الوحدة نفسها التي يستوردها modelSave والقارئ
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const { qualityBlockers, residueOf, aiResidueIn } = await import('./submit-quality.js');
const { stageLineAr } = await import('./stage-state.js');

Deno.test('H7: الحقل الإلزامي لا يكتمل بـ«لا يوجد»، و«تعمّق إن شئت» لا يُطلب، والنسبة ليست عبثًا', () => {
  const f = [{ key: 'impact', label: 'الأثر', type: 'textarea', required: false, deepen: true }, { key: 'p', label: 'المشكلة', type: 'textarea' }];
  assertEquals(qualityBlockers(f, { p: 'لا يوجد' }), ['المشكلة: كُتب فيه ما يقوم مقام الفراغ (مثل «لا يوجد»)']);
  const t = [{ key: 'r', label: 'النسبة', type: 'text' }];
  for (const v of ['5:1', '#1', '1/2']) assertEquals(qualityBlockers(t, { r: v }), []);
});

Deno.test('H6: بقايا المحادثة تحذير يُكتشف ولا يمنع', () => {
  const f = [{ key: 'p', label: 'المشكلة', type: 'textarea' }];
  const a = { p: 'شاركني صورة الجدول وسأحلل المشكلة الأساسية لك بالتفصيل' };
  assertEquals(residueOf(f, a).map((x: any) => x.key), ['p']);
  assertEquals(qualityBlockers(f, a), []);
  assert(aiResidueIn('As an AI language model') && !aiResidueIn('خطة تشغيلية للمبادرة'));
});

Deno.test('M1: لا «مقفلة · 2/2»', () => {
  assertEquals(stageLineAr({ status: 'locked', done: 2, total: 2 }), 'مكتملة');
});
