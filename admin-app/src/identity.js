// ════════════════════════════════════════════════════════════════
// تأكيد الهوية حيث يلزم: النافذة تُفتح على الفعل المرفوض نفسه، ثم يُعاد الفعل بعد التأكيد
// ════════════════════════════════════════════════════════════════
// قرار المالك 2026-12-30: الجلسة للاطلاع، والتعديل والتنزيل بالبصمة أو رمز التطبيق. الخادم هو الحكم (write_gate.ts
// وrequireWrite وrequireConfirmed)، وهنا تُترجم ردوده إلى سؤال واحد بدل رسالة «سجّل خروجك وادخل مجددًا».
//
// asker يسجّله App.jsx: (طلب) => وعد بـtrue إن أُكّدت الهوية. وبلا مسجِّل (اختبار أو شاشة الدخول) يُعاد رد الخادم كما هو
let asker = null;
let pending = null;
let state = { writing: false, locked: false };
export const setIdentityAsker = (fn) => { asker = fn; if (!fn) pending = null; };
// writing: الشاشة مفتوحة للتعديل. locked: ما يخرج من اللوحة ينتظر التأكيد (اطلاع، أو جلسة رمز البريد)
export const setIdentityState = (s) => { state = { writing: !!s.writing, locked: !!s.locked }; };

// ما يطلبه كل رد: التحقق الحديث (fresh) لعملية حساسة من جلسة تكتب أصلًا، ومفتاح المرور وحده حيث يشترطه الخادم
const ASK = { mfa_required: {}, reauth_second_factor: {}, reauth: { fresh: true }, reauth_passkey: { fresh: true, passkey: true } };

// طلبات متزامنة (شاشة تقرأ خمس قراءات) سؤال واحد وجواب واحد
export function askIdentity(want = {}) {
  if (!asker) return Promise.resolve(false);
  if (!pending) pending = Promise.resolve(asker(want)).catch(() => false).finally(() => { pending = null; });
  return pending;
}

// قراءة تلقائية (تحديث الأعداد، تحميل الشاشة) لا تفتح النافذة على من لم يضغط شيئًا
const justActed = () => globalThis.navigator?.userActivation?.isActive ?? true;

/** يرسل الطلب، وإن طلب الخادم تأكيد الهوية سأل عنه ثم أعاده مرة واحدة
 * @param {() => Promise<any>} send @param {boolean} read */
export async function withIdentity(send, read) {
  const acted = !read || justActed();
  const res = await send();
  if (!asker) return res;
  const want = res?.success === false ? ASK[res.code] : null;
  if (want) return acted && await askIdentity(want) ? send() : res;
  // انتهت مدة التعديل والشاشة مفتوحة له: هذا الرد حُجب منه البريد والجوال، فلا يصل نموذجًا يُحفظ به فراغ مكانهما
  if (res?.reading && state.writing) return await askIdentity({ lapsed: true }) ? send() : res;
  return res;
}

/** ما يُفتح الآن للقراءة وحدها: نافذة الوثيقة بلا أزرار التنزيل والطباعة */
export const viewOnly = () => !!asker && state.locked;

/** قبل تنزيل يبنيه المتصفح أو يفتح نافذة مع النقرة: true يعني قف، فقد سُئل عن الهوية والشاشة تتجدد بعدها */
export async function confirmFirst() {
  if (!asker || !state.locked) return false;
  await askIdentity({ again: true });
  return true;
}
