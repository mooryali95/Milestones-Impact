// ذاكرة قائمة المبادرات (list-cache.ts): قراءة حُسبت أثناء كتابة لا تبقى محفوظة بعد انتهائها
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { cachedScope, invalidateListCache, listCacheSize } from './list-cache.ts';

Deno.test('قراءة أثناء الكتابة ثم إفراغ بعدها: القراءة التالية تُحسب من جديد', async () => {
  invalidateListCache();
  let n = 0;
  const run = () => Promise.resolve(++n);
  invalidateListCache(); // بداية الكتابة
  assertEquals(await cachedScope('admin', run), 1); // قراءة وصلت أثناءها
  invalidateListCache(); // نهاية الكتابة (finally في index.ts)
  assertEquals(await cachedScope('admin', run), 2);
  assertEquals(await cachedScope('admin', run), 2);
  assertEquals(await cachedScope('admin', run, { fresh: true }), 3);
});

Deno.test('حساب بدأ قبل إفراغ وانتهى بعده لا يبقى محفوظًا', async () => {
  invalidateListCache();
  let release!: (v: number) => void;
  const slow = cachedScope('k', () => new Promise<number>((r) => { release = r; }));
  invalidateListCache();
  // قراءة بعد الإفراغ لا تشترك في الحساب القديم
  let n = 10;
  const fresh = cachedScope('k', () => Promise.resolve(++n));
  release(1);
  assertEquals([await slow, await fresh], [1, 11]);
  assertEquals(await cachedScope('k', () => Promise.resolve(99)), 11);
  invalidateListCache();
  assertEquals(listCacheSize(), 0);
});
