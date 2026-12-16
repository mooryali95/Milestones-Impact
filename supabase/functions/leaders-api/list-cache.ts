// ذاكرة المجموعة المحسوبة لقائمة المبادرات (توحيد الفلاتر، الخطوة 6): المجموعة لكل نطاق (الإدارة، أو الخبير بمعرّفه)
// تُحسب مرة وتُقرأ منها الصفحات والعدادات LIST_CACHE_MS، فلا يُعاد بناؤها مع كل نقرة. ذاكرة الدالة وحدها (لكل نسخة)،
// وتُفرغ مع أي فعل كتابة يصل هذه النسخة (index.ts)، وبطلب fresh من الشاشة بعد كتابتها. ما يكتب أو يصدّر يحسب من القاعدة دائمًا
export const LIST_CACHE_MS = 30_000;
const store = new Map<string, { at: number; p: Promise<any> }>();

/** المحفوظ الحديث للمفتاح، أو حسابه وحفظه. الفشل لا يُحفظ @template T */
export function cachedScope<T>(key: string, run: () => Promise<T>, { fresh = false, now = Date.now() } = {}): Promise<T> {
  const hit = store.get(key);
  if (!fresh && hit && now - hit.at < LIST_CACHE_MS) return hit.p;
  const p = run();
  store.set(key, { at: now, p });
  p.catch(() => { if (store.get(key)?.p === p) store.delete(key); });
  if (store.size > 50) store.delete(store.keys().next().value!);
  return p;
}
/** أي كتابة: المجموعة تُحسب من جديد في الطلب التالي */
export function invalidateListCache() { store.clear(); }
export const listCacheSize = () => store.size;
