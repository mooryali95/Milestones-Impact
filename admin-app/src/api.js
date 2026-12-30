// ════════════════════════════════════════════════════════════════
// الاتصال بدالة admin-api والجلسة
// ════════════════════════════════════════════════════════════════
// المفتاح العام يرضي بوابة Supabase فقط؛ ما يصرّح فعلًا بكل إجراء هو
// توكن جلسة المدير داخل الجسم، ويُتحقق منه على الخادم.
import { netMessage, postAction } from '../../src/lib/api.js';
import { dateTime } from './dates.js';
import { appUpdate } from '../../shared/ui/app-update.js';
import { ABS_MS, REMEMBER_MS } from '../../supabase/functions/_shared/admin-session.js';
import { isReadAction } from '../../supabase/functions/_shared/action-kinds.js';
import { withIdentity } from './identity.js';

export const ROLE_LABELS = { super_admin: 'المدير العام', admin: 'مدير نظام', viewer: 'مراقب' };

// مفتاح الجلسة (v3 ثابت فلا تنتهي جلسات المدراء الحالية). تُحفظ على الجهاز (localStorage) لا للنافذة وحدها:
// سفاري الهاتف يُسقط sessionStorage حين يُغلق النافذة الخلفية أو يُفتح الرابط في نافذة جديدة (من البريد أو بعد «عرض/تحميل»)،
// فكان المدير يجد شاشة الدخول وجلسته ما زالت حية على الخادم. الخادم هو الحكم: الخمول المنزلق والسقف المطلق في
// _shared/admin-session.js، وأي 401 يمسح النسختين. والنسخة في sessionStorage تبقى قراءة احتياطية (جلسات ما قبل التعديل)
// ونسخة لهذه النافذة. وسقف اللوحة هو السقف المطلق نفسه (12 ساعة، و30 يومًا لجلسة الاطلاع)، فلا يبقى على الجهاز توكن أطول عمرًا مما يقبله الخادم.
export const SESSION_KEY = 'mi_admin_v3';
const KEY = SESSION_KEY;
const stores = () => [globalThis.sessionStorage, globalThis.localStorage].filter(Boolean);
const readRaw = () => {
  for (const st of stores()) {
    try { const v = st.getItem(KEY); if (v) return v; } catch { /* التخزين محجوب */ }
  }
  return null;
};
const writeRaw = (v) => { for (const st of stores()) { try { st.setItem(KEY, v); } catch { /* وضع خاص */ } } };
export const session = {
  load() {
    try {
      const d = JSON.parse(readRaw() || 'null');
      if (!d?.token || !d.user?.email) return null;
      if (!(Date.now() - Number(d.ts || 0) <= (d.user.remembered ? REMEMBER_MS : ABS_MS))) { this.clear(); return null; }
      return d;
    } catch { return null; }
  },
  save(token, user) { writeRaw(JSON.stringify({ token, user, ts: Date.now() })); },
  // تحديث بيانات المستخدم دون تمديد عمر الجلسة
  patchUser(patch) {
    const d = this.load();
    if (!d) return;
    writeRaw(JSON.stringify({ ...d, user: { ...d.user, ...patch } }));
  },
  // نسخة النافذة من حدث storage في نافذة أخرى (App.jsx): خروج هناك خروج هنا، ودخول هناك يحل هنا
  adopt(raw) {
    try { if (raw) globalThis.sessionStorage?.setItem(KEY, raw); else globalThis.sessionStorage?.removeItem(KEY); } catch { /* */ }
    return this.load();
  },
  clear() { for (const st of stores()) { try { st.removeItem(KEY); } catch { /* */ } } },
};

let onExpired = () => {};
export const setExpiredHandler = (fn) => { onExpired = fn; };

// إقلاع الدالة يرد 502/503/504 مؤقتًا قبل أن يعمل الإجراء، فتُعاد المحاولة دون أن يراها المدير. سياسة الإعادة من نوع الفعل
// (postAction في src/lib/api.js، ش9): القراءة تُعاد بمهلة وميزانية، وكتابة leaders-api بمفتاح منع التكرار، وكتابة admin-api
// لا تُعاد بعد خطأ شبكة («تعذّر التأكد، تحقّق قبل الإعادة»)
const BUSY = [502, 503, 504];
export async function post(fn, payload, fail, extra = {}) {
  try {
    const { r } = await postAction(fn, payload, extra);
    if (BUSY.includes(r.status)) return { success: false, message: 'الخادم مشغول لحظيًا، حدّث الصفحة بعد ثوانٍ' };
    const res = await r.json();
    // لوحة أقدم من الخادم (المرحلة 5 البند 7): الشريط نفسه، وunknown_action بعد تأكيد إصدار أحدث (shared/ui/app-update.js)
    if (res?.code === 'update_required' || res?.code === 'unknown_action') appUpdate()?.serverSaid(res.code);
    return res;
  } catch (e) {
    // طلب ألغاه مستدعيه: رد معلَّم لا يُعرض ولا يُحفظ
    if (extra.signal?.aborted) return { success: false, aborted: true, message: '' };
    return { success: false, message: netMessage(e, fail) };
  }
}

// direct: طلب نافذة التأكيد نفسها، فلا يفتح ردُّه نافذة فوقها
export async function call(action, body = {}, { direct = false } = {}) {
  const token = session.load()?.token;
  const send = () => post('admin-api', { action, ...(token ? { token } : {}), ...body }, 'خطأ في الاتصال بالخادم');
  const res = direct || !token || action === 'me' ? await send() : await withIdentity(send, isReadAction('admin-api', action));
  if (!res.success && token && res.message?.includes('الجلسة')) { session.clear(); onExpired(); }
  return res;
}

export const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

// صيغة التاريخ من dates.js وحدها (كانت هنا ar-SA فتُظهر التاريخ هجريًا خلاف بقية اللوحة)
export const fmtDate = (iso) => dateTime(iso) || '—';
