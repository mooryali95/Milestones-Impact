// عمر جلسة الإدارة: مصدر واحد لـ admin-api (إصدار الجلسة وقراءتها) وleaders-api (adminFromToken) واللوحة (admin-app/src/api.js).
// قرار التصميم (2026-12-04، تشخيص خروج المالك المفاجئ على سفاري الهاتف):
// 1) الجلسة منزلقة: تبقى حية ما دام المدير يعمل، وتسقط بعد IDLE_MS بلا أي نداء (الرقم نفسه الذي كان عمرًا ثابتًا: 4 ساعات).
// 2) وسقف مطلق ABS_MS من لحظة الدخول (12 ساعة، يوم عمل) لا يمدده النشاط، فأطول عمر للتوكن محدود ولو حُفظ على الجهاز.
// 3) auth_at لا يتغير بالانزلاق، فالعمليات الحساسة (step_up.ts وFRESH_MS) تبقى تطلب تحققًا حديثًا.
// 4) التمديد يُكتب حين يبقى أقل من نصف مدة الخمول فقط، فلا كتابة مع كل نداء.
export const IDLE_MS = 4 * 60 * 60 * 1000;
export const ABS_MS = 12 * 60 * 60 * 1000;

/** نهاية الجلسة المطلقة: من meta.abs_exp إن وُجد، وإلا من auth_at (جلسات صدرت قبل هذا التعديل)، وإلا لا انزلاق.
 * @param {Record<string, unknown> | null | undefined} meta @returns {number} */
export function absoluteEnd(meta) {
  const abs = Number(meta?.abs_exp || 0);
  if (abs > 0) return abs;
  const at = Number(meta?.auth_at || 0);
  return at > 0 ? at + ABS_MS : 0;
}

/** وقت الانتهاء الجديد إن استحقت الجلسة التمديد، وإلا null (لا كتابة).
 * @param {{ expiresAt: string | number | Date, meta?: Record<string, unknown> | null, now?: number }} s
 * @returns {string | null} */
export function slideExpiry({ expiresAt, meta, now = Date.now() }) {
  const exp = new Date(expiresAt).getTime();
  if (!Number.isFinite(exp) || exp <= now) return null;
  if (exp - now > IDLE_MS / 2) return null;
  const end = absoluteEnd(meta);
  if (!end) return null;
  const next = Math.min(now + IDLE_MS, end);
  return next > exp ? new Date(next).toISOString() : null;
}

/** ما يُكتب عند إصدار الجلسة: انتهاء الخمول الأول ونهايتها المطلقة. @param {number} [now] */
export function issueTimes(now = Date.now()) {
  return { expires_at: new Date(now + IDLE_MS).toISOString(), abs_exp: now + ABS_MS };
}
