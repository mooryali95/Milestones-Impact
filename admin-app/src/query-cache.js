// ذاكرة قراءة صغيرة بنمط «اعرض المحفوظ ثم حدّث في الخلفية» (stale-while-revalidate) لقائمة المبادرات وصفحة المبادرة.
// - peek(key): المحفوظ إن وُجد (ولو قديمًا) فيُعرض فورًا بلا دوّار
// - fetch(key, fn, { force }): طلب واحد لكل مفتاح في الوقت نفسه (لا تكرار)، ويُرجع المحفوظ الحديث بلا طلب ما لم يُطلب force
// - invalidate(match): يُسقط المفاتيح المطابقة (نص بادئة أو دالة) بعد أي كتابة، فالقراءة التالية من الخادم
// لا تُحفظ إلا الردود الناجحة، فلا يُعرض خطأ قديم من الذاكرة
export function createQueryCache({ ttl = 60_000, max = 100, now = () => Date.now() } = {}) {
  const store = new Map();     // key → { data, at }
  const flying = new Map();    // key → { p, gen, stale }
  const gens = new Map();      // key → عدّاد إسقاط لكل مفتاح، فإسقاط مفتاح لا يمنع حفظ ردود المفاتيح الأخرى (ومنها الجلب المسبق)
  let epoch = 0;               // يزيد مع clear وحده (خروج أو تبديل حساب): لا يُحفظ بعده أي رد بدأ قبله
  const genOf = (key) => `${epoch}:${gens.get(key) || 0}`;
  const fresh = (e) => !!e && now() - e.at < ttl;
  const put = (key, data) => {
    store.delete(key);
    store.set(key, { data, at: now() });
    while (store.size > max) store.delete(store.keys().next().value);
  };
  const matches = (match) => (typeof match === 'function' ? match : (k) => k.startsWith(match || ''));
  return {
    peek(key) { return store.get(key)?.data; },
    isFresh(key) { return fresh(store.get(key)); },
    age(key) { const e = store.get(key); return e ? now() - e.at : Infinity; },
    set: put,
    fetch(key, fn, { force = false } = {}) {
      const e = store.get(key);
      if (!force && fresh(e)) return Promise.resolve(e.data);
      const f = flying.get(key);
      // طلب جارٍ للمفتاح نفسه يُشارك ما لم يُسقط المفتاح بعد بدئه (فرده قديم)
      if (f && !f.stale && f.gen === genOf(key)) return f.p;
      const my = genOf(key);
      const p = Promise.resolve().then(fn).then((r) => {
        if (my === genOf(key) && r?.success) put(key, r);
        return r;
      }).finally(() => { if (flying.get(key)?.p === p) flying.delete(key); });
      flying.set(key, { p, gen: my, stale: false });
      return p;
    },
    invalidate(match) {
      const m = matches(match);
      const keys = new Set([...store.keys(), ...flying.keys()].filter(m));
      for (const k of keys) { store.delete(k); gens.set(k, (gens.get(k) || 0) + 1); }
      // الطلب الجاري لا يُحذف: يُعلَّم قديمًا فلا يُشارك ولا يُحفظ، ويُنهي نفسه
      for (const [k, f] of flying) if (m(k)) f.stale = true;
    },
    // المرحلة د: يُبقي المحفوظ المطابق ظاهرًا لكنه قديم (فالقراءة التالية تعرضه ثم تُحدّثه من الخادم)، ولا يُحفظ رد طلب بدأ قبله
    markStale(match) {
      const m = matches(match);
      for (const [k, e] of store) if (m(k)) { store.set(k, { data: e.data, at: -Infinity }); gens.set(k, (gens.get(k) || 0) + 1); }
      for (const [k, f] of flying) if (m(k)) { f.stale = true; gens.set(k, (gens.get(k) || 0) + 1); }
    },
    clear() { store.clear(); flying.clear(); gens.clear(); epoch++; },
  };
}

// تأخير قيمة (debounce): القيمة الأخيرة بعد سكون ms. تُصدَّر للاختبار ولأي شاشة
export function debounced(fn, ms) {
  let t = null;
  const d = (...a) => { clearTimeout(t); t = setTimeout(() => { t = null; fn(...a); }, ms); };
  d.cancel = () => { clearTimeout(t); t = null; };
  return d;
}

// ذاكرتا المبادرات: القائمة بمفتاح جسم الطلب (60 ث)، والمبادرة بمعرّفها (30 ث). كتابة على مبادرة تُسقط القائمة كلها ومبادرتها
export const capListCache = createQueryCache({ ttl: 60_000, max: 40 });
export const capDetailCache = createQueryCache({ ttl: 30_000, max: 60 });
// كُتب منذ آخر قراءة للقائمة: القراءة التالية تطلب fresh فلا يرد الخادم من ذاكرته (لكل نسخة من الدالة، 30 ث، list-cache.ts)
let listWritten = false;
export const takeListWritten = () => { const w = listWritten; listWritten = false; return w; };
// القراءة التي أخذت العلم ولم تصل برد ناجح (فشل، إلغاء، طلب أحدث سبقها): يعود العلم، فلا تأتي التالية من ذاكرة الخادم
export const restoreListWritten = () => { listWritten = true; };
export const capWritten = (id = null) => { listWritten = true; capListCache.invalidate(''); if (id) capDetailCache.invalidate((k) => k === String(id)); };
/** القائمة المحفوظة تبقى ظاهرة لكنها قديمة، والقراءة التالية من الخادم بلا ذاكرته */
export const capListStale = () => { listWritten = true; capListCache.markStale(''); };
// الخروج أو تبديل الحساب: لا يرى حساب آخر (أو دور أدنى) ما حُفظ للجلسة السابقة
export const clearCapCaches = () => { capListCache.clear(); capDetailCache.clear(); };
// أي إجراء كتابة على المبادرات (admin.capstone-*) يُسقط القائمة والمبادرة تلقائيًا، أيًا كان المكوّن الذي كتب
const CAP_READS = new Set(['admin.capstone', 'admin.capstones', 'admin.capstones-export', 'admin.capstone-chapter-since', 'admin.capstone-saved-doc', 'admin.capstone-quality']);
export const isCapWrite = (action, body) => typeof action === 'string' && action.startsWith('admin.capstone') && !CAP_READS.has(action) && !(body && body.dry === true)
  // مسار المبادرة يُقرأ بالمعرّف وحده، ويكتب إن حمل غيره
  && !(action === 'admin.capstone-journey' && Object.keys(body || {}).every((k) => k === 'participant_id'));
const QR_KEYS = new Set(['participant_id', 'qr', 'reason']);
export const keepsListRow = (action, body) => action === 'admin.capstone-options' && !!body && 'qr' in body && Object.keys(body).every((k) => QR_KEYS.has(k));
export const capAwareL = (L) => (action, body, ...rest) => {
  const p = L(action, body, ...rest);
  if (!isCapWrite(action, body)) return p;
  const id = body?.participant_id ?? null;
  // قرار رمز التحقق لا يغيّر صف القائمة: تبقى محفوظة معلَّمة قديمة (تظهر فورًا عند العودة ثم تُحدَّث)، والمبادرة تُسقط كالعادة
  const done = () => { if (keepsListRow(action, body)) { capListStale(); if (id) capDetailCache.invalidate((k) => k === String(id)); } else capWritten(id); };
  return Promise.resolve(p).then((r) => { done(); return r; }, (e) => { done(); throw e; });
};

// أي كتابة ناجحة على leaders-api من اللوحة (L في leaders.js): القراءة التالية لجدول التقدم تطلب fresh، فلا يرد الخادم
// من ذاكرة أساس الدفعة (progress-table.ts). تُؤخذ مرة، وتعود إن لم تصل القراءة التي أخذتها برد ناجح
let wroteSinceProgress = false;
export const noteWrite = () => { wroteSinceProgress = true; };
export const takeProgressWritten = () => { const w = wroteSinceProgress; wroteSinceProgress = false; return w; };
export const restoreProgressWritten = () => { wroteSinceProgress = true; };
