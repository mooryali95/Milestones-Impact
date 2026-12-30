// عمر جلسة الإدارة: مصدر واحد لـ admin-api (إصدار الجلسة وقراءتها) وleaders-api (adminFromToken) واللوحة (admin-app/src/api.js).
// قرار التصميم (2026-12-04، تشخيص خروج المالك المفاجئ على سفاري الهاتف):
// 1) الجلسة منزلقة: تبقى حية ما دام المدير يعمل، وتسقط بعد IDLE_MS بلا أي نداء (الرقم نفسه الذي كان عمرًا ثابتًا: 4 ساعات).
// 2) وسقف مطلق ABS_MS من لحظة الدخول (12 ساعة، يوم عمل) لا يمدده النشاط، فأطول عمر للتوكن محدود ولو حُفظ على الجهاز.
// 3) auth_at لا يتغير بالانزلاق، فالعمليات الحساسة (step_up.ts وFRESH_MS) تبقى تطلب تحققًا حديثًا.
// 4) التمديد يُكتب حين يبقى أقل من نصف مدة الخمول فقط، فلا كتابة مع كل نداء.
export const IDLE_MS = 4 * 60 * 60 * 1000;
export const ABS_MS = 12 * 60 * 60 * 1000;

// 5) جلسة الاطلاع (قرار المالك 2026-12-30): من اختار «ابقني داخلًا للاطلاع» على جهازه تبقى جلسته للقراءة وحدها REMEMBER_MS
//    من الدخول، وتسقط بعد REMEMBER_IDLE_MS بلا استعمال. والتعديل والتنزيل والتواصل فيها نافذة وحدها (write_exp وwrite_abs في
//    meta): تُفتح بالبصمة أو رمز التطبيق، بمدتَي الجلسة العادية نفسيهما (IDLE_MS وABS_MS)، ثم تعود الجلسة للاطلاع ولا تخرج.
//    طريقة الدخول (meta.method) لا تتغير بها إلا إلى مفتاح المرور إن أُكّد به، فيبقى حساب «مفتاح المرور وحده» محروسًا
//    ولا تسقط جلسة من فعّله للتو.
export const REMEMBER_MS = 30 * 24 * 60 * 60 * 1000;
export const REMEMBER_IDLE_MS = 7 * 24 * 60 * 60 * 1000;
// الخمول الطويل يُجدَّد بعد ساعة من آخر تجديد لا بعد نصف مدته: سبعة أيام بلا استعمال تعني سبعة أيام
const REMEMBER_RENEW_MS = 60 * 60 * 1000;
// طريقة جلسة الاطلاع الآن: ليست عاملًا ثانيًا (second_factor.js)، فيردها كل حارس كتابة قائم بلا قاعدة ثانية
export const READ_METHOD = 'read';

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
  const idle = meta?.remember ? REMEMBER_IDLE_MS : IDLE_MS;
  if (exp - now > (meta?.remember ? idle - REMEMBER_RENEW_MS : idle / 2)) return null;
  const end = absoluteEnd(meta);
  if (!end) return null;
  const next = Math.min(now + idle, end);
  return next > exp ? new Date(next).toISOString() : null;
}

/** ما يُكتب عند إصدار الجلسة: انتهاء الخمول الأول ونهايتها المطلقة. @param {number} [now] @param {boolean} [remember] */
export function issueTimes(now = Date.now(), remember = false) {
  return { expires_at: new Date(now + (remember ? REMEMBER_IDLE_MS : IDLE_MS)).toISOString(), abs_exp: now + (remember ? REMEMBER_MS : ABS_MS) };
}

/** نافذة التعديل في جلسة الاطلاع لحظة تأكيد الهوية. @param {string} method @param {number} [now] */
export const openWrite = (method, now = Date.now()) => ({ write_method: method, auth_at: now, write_exp: now + IDLE_MS, write_abs: now + ABS_MS });

/** ما تسمح به الجلسة الآن: طريقتها الفعلية ولحظة تحققها، وهل هي للاطلاع وحده. مصدر واحد لـadmin-api وleaders-api
 * @param {Record<string, unknown> | null | undefined} meta @param {number} [now]
 * @returns {{ method: string, authAt: number, remembered: boolean, reading: boolean }} */
export function sessionAccess(meta, now = Date.now()) {
  const method = String(meta?.method || ''), authAt = Number(meta?.auth_at || 0);
  if (!meta?.remember) return { method, authAt, remembered: false, reading: false };
  const open = Number(meta.write_exp || 0) > now && Number(meta.write_abs || 0) > now;
  return open ? { method: String(meta.write_method || ''), authAt, remembered: true, reading: false } : { method: READ_METHOD, authAt: 0, remembered: true, reading: true };
}

/** تجديد نافذة التعديل ما دام صاحبها يعمل: meta الجديدة، وإلا null (لا كتابة). النافذة المغلقة لا يفتحها عمل، بل تأكيد وحده
 * @param {Record<string, unknown> | null | undefined} meta @param {number} [now] @returns {Record<string, unknown> | null} */
export function slideWrite(meta, now = Date.now()) {
  if (!meta?.remember || sessionAccess(meta, now).reading) return null;
  const exp = Number(meta.write_exp), next = Math.min(now + IDLE_MS, Number(meta.write_abs));
  return exp - now > IDLE_MS / 2 || next <= exp ? null : { ...meta, write_exp: next };
}

/** يكتب التمديدين المستحقين. والنافذة لا تُكتب إلا فوق قيمتها التي قُرئت: تأكيد حديث في اللحظة نفسها لا يُمحى
 * quiet: تحديث دوري للأعداد لا فعل من صاحبها، فلا يمد نافذة التعديل على شاشة تُركت مفتوحة
 * @param {any} sb @param {string} tokenHash @param {{ expires_at: string, meta?: any }} row @param {number} [now] @param {boolean} [quiet] */
export async function slideSession(sb, tokenHash, row, now = Date.now(), quiet = false) {
  const mine = (/** @type {Record<string, unknown>} */ patch) => sb.from('api_sessions').update(patch).eq('token_hash', tokenHash).eq('kind', 'admin');
  const slid = slideExpiry({ expiresAt: row.expires_at, meta: row.meta, now });
  if (slid) await mine({ expires_at: slid });
  const meta = quiet ? null : slideWrite(row.meta, now);
  if (meta) await mine({ meta }).eq('meta->>write_exp', String(row.meta.write_exp));
}
