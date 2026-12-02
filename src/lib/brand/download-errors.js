// ════════════════════════════════════════════════════════════════
// رسائل التحميل بحسب السبب (تصور بطاقة «مبادرتي» 2026-12-02، المرحلة 5)
// ════════════════════════════════════════════════════════════════
// كانت كل الأسباب تعطي «تعذّر بناء الملف…». هنا سبب مسمًّى وما يفعله المستخدم، والنجاح يبقى ظاهرًا، والملف المرسوم
// بعد تعذّر الخادم يُنبَّه إليه لأن نصه غير قابل للبحث.

export const DOWNLOAD_AR = Object.freeze({
  network: 'انقطع الاتصال أثناء بناء الملف. تحقق من الشبكة ثم أعد المحاولة.',
  memory: 'الملف أكبر من ذاكرة هذا المتصفح. جرّب من حاسوب، أو افتح الوثيقة واختر «طباعة» ثم «حفظ PDF».',
  font: 'تعذّر تحميل خط الوثيقة. أعد المحاولة بعد لحظة، أو افتح الوثيقة واختر «طباعة» ثم «حفظ PDF».',
  generic: 'تعذّر بناء الملف في هذا المتصفح. افتح الوثيقة واختر «طباعة» ثم «حفظ PDF».',
  done: 'نزل الملف.',
  doneIos: 'فُتح الملف في نافذة جديدة. اختر زر المشاركة ثم «حفظ في الملفات».',
  image: 'نزل الملف نسخة مرسومة لتعذّر المولّد الآن، فنصه غير قابل للبحث. أعد التحميل لاحقًا لنسخة نصية.',
});

/** سبب الإخفاق من الخطأ وحال الشبكة @param {unknown} e @param {{ onLine?: boolean }} [nav] */
export function downloadErrorKind(e, nav = typeof navigator === 'undefined' ? { onLine: true } : navigator) {
  const m = String(/** @type {any} */ (e)?.message || e || '');
  if (nav && nav.onLine === false) return 'network';
  if (/font/i.test(m)) return 'font';
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) return 'network';
  if (e instanceof RangeError || /memory|allocation|Maximum call stack|canvas.*(size|area)|too large/i.test(m)) return 'memory';
  return 'generic';
}
export const downloadErrorAr = (e, nav) => DOWNLOAD_AR[downloadErrorKind(e, nav)];

/** رسالة النجاح: النسخة المرسومة بعد تعذّر الخادم تُسمّى، وفي iOS خطوة الحفظ @param {'server'|'browser'} how @param {boolean} hadServer @param {boolean} ios */
export function downloadDoneAr(how, hadServer, ios = false) {
  if (how === 'browser' && hadServer) return DOWNLOAD_AR.image;
  return ios ? DOWNLOAD_AR.doneIos : DOWNLOAD_AR.done;
}

/** iPhone وiPad (ومنه iPadOS الذي يعرّف نفسه Mac بشاشة لمس): الحفظ عبر نافذة مفتوحة مسبقًا مع النقرة (pdf.js saveBlob)، لا a.download */
export const isIOS = (nav = typeof navigator === 'undefined' ? null : navigator) => !!nav && (/iPad|iPhone|iPod/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && (nav.maxTouchPoints || 0) > 1));
