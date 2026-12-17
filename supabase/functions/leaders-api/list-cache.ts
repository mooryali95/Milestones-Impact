// ذاكرة المجموعة المحسوبة لقائمة المبادرات (توحيد الفلاتر، الخطوة 6): المجموعة لكل نطاق (الإدارة، أو الخبير بمعرّفه)
// تُحسب مرة وتُقرأ منها الصفحات والعدادات LIST_CACHE_MS، فلا يُعاد بناؤها مع كل نقرة. ذاكرة الدالة وحدها (لكل نسخة)،
// وتُفرغ مع أي فعل كتابة يصل هذه النسخة (index.ts)، وبطلب fresh من الشاشة بعد كتابتها. ما يكتب أو يصدّر يحسب من القاعدة دائمًا
// حد معروف: الذاكرة لكل نسخة من الدالة، فكتابة تصل نسخة أخرى (مشارك يسلّم، خبير يقرر، مدير آخر) لا تفرغها هنا.
// لذلك تطلب الشاشة fresh بعد أي كتابة تعرفها (query-cache.js listWritten)، ويبقى الحد الأعلى للقِدم LIST_CACHE_MS
export const LIST_CACHE_MS = 30_000;
const store = new Map<string, { at: number; p: Promise<any> }>();
// جيل الذاكرة: يزيد مع كل إفراغ، وحساب بدأ قبل إفراغ لا يبقى محفوظًا بعده (قراءة أثناء كتابة)
let gen = 0;

/** المحفوظ الحديث للمفتاح، أو حسابه وحفظه. الفشل لا يُحفظ @template T */
export function cachedScope<T>(key: string, run: () => Promise<T>, { fresh = false, now = Date.now() } = {}): Promise<T> {
  const hit = store.get(key);
  if (!fresh && hit && now - hit.at < LIST_CACHE_MS) return hit.p;
  const p = run();
  const started = gen;
  store.set(key, { at: now, p });
  const drop = () => { if (store.get(key)?.p === p) store.delete(key); };
  p.then(() => { if (gen !== started) drop(); }, drop);
  if (store.size > 50) store.delete(store.keys().next().value!);
  return p;
}
/** أي كتابة: المجموعة تُحسب من جديد في الطلب التالي */
export function invalidateListCache() { gen += 1; store.clear(); }
export const listCacheSize = () => store.size;
