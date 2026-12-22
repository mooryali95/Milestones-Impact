// عدّ استعلامات القاعدة لكل طلب (المرحلة أ من تصور السرعة): كم رحلة إلى القاعدة قطعها الفعل وكم مجموع زمنها.
// عدّاد وزمن وحدهما: لا نص استعلام ولا جدول ولا بيانات. النطاق بـ AsyncLocalStorage، فلا يختلط طلبان متزامنان في النسخة نفسها.
import { AsyncLocalStorage } from 'node:async_hooks';

export type Tally = { n: number; ms: number };
const als = new AsyncLocalStorage<Tally>();

/** يشغّل الطلب في نطاق عدّاده، ويعيد نتيجته مع العدّاد. */
export async function counted<T>(fn: () => Promise<T>): Promise<[T, Tally]> {
  const t: Tally = { n: 0, ms: 0 };
  return [await als.run(t, fn), t];
}

const IS_DB = /\/rest\/v1\//;
/** fetch يُعطى لعميل القاعدة: يعدّ نداءات PostgREST في نطاق طلب، وخارجه (الإقلاع، مهمة خلفية) يمر كما هو.
 *  الزمن حتى وصول الترويسات، ومجموعه قد يفوق زمن الطلب حين تجري استعلامات معًا. */
export const countingFetch: typeof fetch = async (input: any, init?: any) => {
  const t = als.getStore();
  const url = typeof input === 'string' ? input : input?.url ?? String(input);
  if (!t || !IS_DB.test(url)) return await globalThis.fetch(input, init);
  const t0 = performance.now();
  try { return await globalThis.fetch(input, init); } finally { t.n += 1; t.ms += performance.now() - t0; }
};
