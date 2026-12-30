// عمر جلسة المشارك والخبير والجهة: «ابقني داخلًا على هذا الجهاز» معلَّم فمدتها المعتادة، ومزال فـ12 ساعة على الأكثر
// بلا تجديد، ولا تُحفظ في المتصفح بعد إغلاق النافذة (leaders-app/src/api.js). وحدة نقية بلا قاعدة ولا شبكة.
export const SHORT_MS = 12 * 36e5;

/** القصيرة تُعرف من عمرها نفسه (الانتهاء ناقص الدخول)، فلا حقل جديد لها ولا يمددها الاستعمال ولا التبديل */
export const isShort = (s) => {
  const from = Date.parse(s?.created_at), to = Date.parse(s?.expires_at);
  return Number.isFinite(from) && Number.isFinite(to) && to - from <= SHORT_MS;
};

/** حقلا الصف عند الدخول. القصيرة تكتب لحظة دخولها بنفسها ليبقى الفرق دقيقًا، والمعتادة لحظتها من القاعدة كما كانت */
export const lifeOf = (days, keep = true, now = Date.now()) => (keep === false
  ? { created_at: new Date(now).toISOString(), expires_at: new Date(now + SHORT_MS).toISOString() }
  : { expires_at: new Date(now + days * 864e5).toISOString() });

/** جلسة البوابة الأخرى عند التبديل: لحظة الدخول الأصلية، والقصيرة بنهايتها نفسها، والمعتادة لا تتجاوز السقف من الدخول */
export const switchedLife = (src, days, maxDays, now = Date.now()) => {
  const born = src?.created_at ? Date.parse(src.created_at) : now;
  const end = isShort(src) ? Date.parse(src.expires_at) : Math.min(now + days * 864e5, born + maxDays * 864e5);
  return { created_at: new Date(born).toISOString(), expires_at: new Date(end).toISOString() };
};
