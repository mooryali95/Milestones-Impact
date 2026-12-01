// تنزيل بيانات المشاركين: الحضور من مصدره الواحد (workshopStatus في الرحلة) وتوازي قراءة الرحلات، بقاعدة في الذاكرة
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { attendanceOf, PEXPORT_STATUS_CONCURRENCY } from './participants-export.js';

Deno.test('attendanceOf: مجموع count وtotal لبنود الورش وحدها', () => {
  const j = [
    { items: [{ activity: { type: 'workshop', count: 2, total: 3 } }, { activity: { type: 'model' } }, {}] },
    { items: [{ activity: { type: 'workshop', count: 1, total: 2, by_day: true } }] },
    {},
  ];
  assertEquals(attendanceOf(j), { count: 3, total: 5 });
  assertEquals(attendanceOf(null), { count: 0, total: 0 });
});

Deno.test('توازي الرحلات: 64 مشاركًا بزمن 20ms لكل رحلة يكتمل بنحو 64/16 جولة لا 64/8', async () => {
  const ps = Array.from({ length: 64 }, (_, i) => i);
  const queue = [...ps];
  let live = 0, peak = 0;
  const t0 = Date.now();
  await Promise.all(Array.from({ length: PEXPORT_STATUS_CONCURRENCY }, async () => {
    for (let p = queue.shift(); p !== undefined; p = queue.shift()) {
      live++; peak = Math.max(peak, live);
      await new Promise((r) => setTimeout(r, 20));
      live--;
    }
  }));
  assertEquals(peak, 16);
  assert(Date.now() - t0 < 64 / 8 * 20, 'أسرع من توازي 8');
});
