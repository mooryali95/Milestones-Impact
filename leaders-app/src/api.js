// ════════════════════════════════════════════════════════════════
// الاتصال بدالة leaders-api
// ════════════════════════════════════════════════════════════════
// نفس منهجية تطبيق المصفوفة: المفتاح العام في الترويسة لبوابة Supabase،
// وتوكن الجلسة داخل الجسم يُتحقق منه على الخادم.
import { blindKept } from './blind-kept.js';
import { netMessage, postAction } from '../../src/lib/api.js';
import { lastJourney } from './last-journey.js';
import { afterSuccess, failureOf, report } from './telemetry.js';
import { appUpdate } from '../../shared/ui/app-update.js';
import { updateRefusal } from './update-refusal.js';
import { localPref } from './local-store.js';
import { ROLE_AR } from '../../supabase/functions/leaders-api/labels.js';

const TOKEN_KEY = 'mi_leaders_session';

// «ابقني داخلًا على هذا الجهاز» (KeepBox.jsx): معلَّم ما لم يُزله صاحبه. مزالًا يُحفظ الرمز لهذه النافذة وحدها (sessionStorage)
// فتنتهي الجلسة بإغلاقها، والخادم ينهيها بعد 12 ساعة على الأكثر (session-life.js). والاختيار يبقى على الجهاز نفسه،
// فرابط الدخول من البريد يُفتح في نافذة أخرى ويجده
export const keepHere = localPref('mi_leaders_keep');
export const kept = () => keepHere.get() !== false;
const OPENS_SESSION = new Set(['auth.verify', 'auth.google', 'auth.role-handoff', 'passkey.auth-verify', 'xp.auth-verify', 'xp.auth-google', 'coord.auth-verify']);
const tokenBox = (key) => ({
  get() { try { return sessionStorage.getItem(key) || localStorage.getItem(key); } catch { return null; } },
  set(t) { try { const [to, from] = kept() ? [localStorage, sessionStorage] : [sessionStorage, localStorage]; from.removeItem(key); to.setItem(key, t); } catch { /* وضع خاص */ } },
  clear() { try { sessionStorage.removeItem(key); localStorage.removeItem(key); } catch { /* وضع خاص */ } },
});
const mine = tokenBox(TOKEN_KEY);

// آخر ملخص رحلة معروف (last-journey.js) يعيش ما عاش رمز الجلسة نفسه: تغيّر الرمز (دخول بحساب آخر أو دخول جديد) ومسحه
// (الخروج وانتهاء الجلسة والإيقاف) يمسحانه، فلا يرى أحد على جهاز مشترك ملخص غيره
export const session = {
  get: mine.get,
  set(t) { if (mine.get() !== t) lastJourney.clear(); mine.set(t); },
  clear() { lastJourney.clear(); mine.clear(); },
};

// تفضيلات محلية صغيرة: آخر باب قُرئ، وإخفاء بطاقة الترحيب. ضياعها لا يضر.
export const lastRead = localPref('mi_leaders_last_read');
// تفضيلات القارئ وموضعه وعلاماته في كتابه (screens/Handbook.jsx)، بمفتاح لكل مشارك
export const bookShelf = (key) => localPref(key);
export const welcomeSeen = localPref('mi_leaders_welcome_seen');
// معالج البداية: بطاقة «ما بعد ذلك» بعد القياس، وبطاقات أول فتح للكتاب والقاعة والمبادرة (راحة عرض لا حالة رحلة)
export const nextSeen = localPref('mi_leaders_next_seen');
export const firstOpenSeen = (key) => localPref(`mi_leaders_first_${key}`);

// يُستدعى عند انتهاء الجلسة ليعود التطبيق لشاشة الدخول
let onExpired = () => {};
export const setExpiredHandler = (fn) => { onExpired = fn; };

// 502/503/504 من بوابة Supabase أثناء إقلاع الدالة بلا جسم مفيد؛ أما ما ترسله الدالة نفسها
// بهذه الرموز (القياس غير مفعّل، الدفع مطفأ…) فجسمه JSON برسالته ولا يُستبدل بـ«الخادم مشغول»
const BUSY = { success: false, message: 'الخادم مشغول لحظيًا، حاول بعد ثوانٍ', code: 'busy' };
export async function parse(r) {
  const body = await r.json().catch(() => null);
  // الدالة ترد دائمًا بحقل success. رد 5xx بلا هذا الحقل ليس منها بل من البوابة أو وقت التشغيل (500 عابر تحت الحمل،
  // كما كشفه اختبار حمل القاعة): يُعامل «الخادم مشغول» برسالته العربية ورمزه، لا برسالة البوابة الإنجليزية بلا رمز
  if (body && typeof body === 'object') return 'success' in body || r.status < 500 ? body : BUSY;
  if (r.status >= 500) return BUSY;
  throw new Error(`bad response ${r.status}`);
}

// طلب فعل من leaders-api بتوكن الدور. سياسة الإعادة ومفتاح منع التكرار في postAction (src/lib/api.js، ش9)، والرسالة عند
// تعذّر الاتصال تميز الجهاز بلا اتصال، والكتابة التي لا يُعرف مصيرها («تعذّر التأكد، تحقّق قبل الإعادة»). الرمز يبقى
// network في الحالات كلها، فما يعيد المحاولة به (القاعة والحضور) يعمل كما كان، وoffline وuncertain علامتان إضافيتان
// opts اختياري لطلب يحتاج سياسة شبكة غير سياسة نوعه (تذكرة العبور، eco-cross.js): net تُدمج في سياسة الإعادة (مهلة وميزانية)،
// وseen تُبلَّغ برمز حالة الرد، وkeepalive لطلب يكمل بعد إغلاق الصفحة (حفظ المغادرة، autosave.js). الجلسة والترويسات والرصد كما هي في كل طلب
export async function send(action, token, body = {}, opts = null) {
  // كل إخفاق شبكة أو خادم يُسجَّل حدثًا صغيرًا بنوعه واسم الفعل وعدد المحاولات (telemetry.js، المرحلة 4)، بلا رمز ولا جسم
  try {
    // اسم الفعل والجلسة آخرًا فلا يطغى عليهما حقل بالاسم نفسه في الجسم (كعميل الإدارة، admin-app/src/leaders.js)
    const { r } = await postAction('leaders-api', { ...body, ...(OPENS_SESSION.has(action) && !kept() && { keep: false }), action, token }, { ...(opts?.net || {}), ...(opts?.keepalive && { keepalive: true }) });
    opts?.seen?.(r.status);
    const res = await parse(r);
    const kind = failureOf(r.status, res);
    if (kind) report(kind, { act: action, tries: r.attempts }); else afterSuccess();
    // عميل أقدم من الخادم (المرحلة 5 البند 7): update_required يُظهر شريط «تحديث جديد متاح»، وunknown_action يُظهره إن كان على
    // الخادم إصدار أحدث فعلًا (shared/ui/app-update.js)، والتحديث عند أول تنقل بلا نموذج غير محفوظ
    if (res?.code === 'update_required' || res?.code === 'unknown_action') appUpdate()?.serverSaid(res.code);
    // ورسالة الرفض نفسها تبقى أمام المشارك بزر «حدّث» (UpdateRefusal.jsx)، لا إشعارًا عابرًا بلا فعل
    if (res?.code === 'update_required') updateRefusal.set(res.message);
    return res;
  } catch (e) {
    report(e?.offline ? 'offline' : e?.timeout ? 'timeout' : 'TypeError', { act: action, tries: e?.attempts });
    return { success: false, message: netMessage(e), code: 'network', ...(e?.offline && { offline: true }), ...(e?.uncertain && { uncertain: true }) };
  }
}

export async function call(action, body = {}, opts = null) {
  const res = await send(action, session.get(), body, opts);
  if (!res.success && res.code === 'session') { session.clear(); onExpired(res); }
  if (watchers.has(action)) for (const fn of watchers.get(action)) { try { fn(res); } catch { /* المراقب لا يعطل الطلب */ } }
  return res;
}

// مراقبة رد إجراء بعينه في الذاكرة (المدخل «استشارة»: شارته من ردود peer.list وexperts.suggest التي تجلبها الشاشات نفسها،
// فلا يعيد طلب ما جُلب للتو). لا يُخزَّن شيء ولا يغادر الصفحة. تعيد دالة إلغاء المراقبة
const watchers = new Map();
export function watchCall(action, fn) {
  if (!watchers.has(action)) watchers.set(action, new Set());
  watchers.get(action).add(fn);
  return () => { watchers.get(action)?.delete(fn); };
}

// رفع ملف إلى المخزن الخاص برابط موقّع تصدره الدالة
export async function uploadFile(file, purpose) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (file.size > 10 * 1024 * 1024) return { success: false, message: 'حجم الملف أكبر من 10 ميجابايت' };
  const u = await call('upload.url', { purpose, ext });
  if (!u.success) return u;
  try {
    const r = await fetch(u.url, {
      method: 'PUT',
      headers: { 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'false' },
      body: file,
    });
    if (!r.ok) return { success: false, message: 'تعذّر رفع الملف، حاول مرة أخرى' };
  } catch {
    return { success: false, message: 'تعذّر رفع الملف، تحقّق من الشبكة' };
  }
  return { success: true, path: u.path };
}

// ── منسق الجهة: جلسة مستقلة عن المشارك تمامًا ──
export const coordSession = tokenBox('mi_leaders_coord_session');
let onCoordExpired = () => {};
export const setCoordExpired = (fn) => { onCoordExpired = fn; };

export async function coordCall(action, body = {}) {
  const res = await send(action, coordSession.get(), body);
  if (!res.success && (res.code === 'session' || res.code === 'suspended')) { coordSession.clear(); onCoordExpired(res.message); }
  return res;
}

// ── لوحة الخبير: جلسة مستقلة (expert_sessions) بالنمط نفسه ──
export const xpSession = tokenBox('mi_leaders_expert_session');
export async function xpCall(action, body = {}, opts = null) {
  const res = await send(action, xpSession.get(), body, opts);
  if (!res.success && (res.code === 'session' || res.code === 'suspended')) xpSession.clear();
  return res;
}

// تذكرة مولّد PDF على الخادم (المرحلة 3أ) بجلسة الصفحة: /x للخبير، و/org للمنسق، وغيرهما للمشارك. send لا call:
// تعذّر التذكرة يرجع إلى بناء المتصفح، ولا يُخرج أحدًا من جلسته
export async function pdfTicket(path = typeof location === 'undefined' ? '/' : location.pathname) {
  const token = /^\/x(\/|$)/.test(path) ? xpSession.get() : /^\/org(\/|$)/.test(path) ? coordSession.get() : session.get();
  if (!token) return null;
  const r = await send('pdf.ticket', token);
  return r?.success ? r.pdf || null : null;
}

// ما يأتي مجمّعًا مع الحساب عند فتح المنصة (me مع with_home، البند 7.5): كل جزء يُؤخذ مرة واحدة ثم يُحذف،
// فالقسم الذي يُعاد تركيبه بعد إجراء يطلب حاله الحالية لا نسخة الفتح الأول
let preloaded = {};
export const bootPreload = {
  set(obj) { preloaded = { ...(obj || {}) }; },
  take(key) { const v = preloaded[key]; delete preloaded[key]; return v; },
};

// ── الخروج من البوابات (التدقيق 2026-11-10، البند 8.3) ──
// المشارك والخبير والمنسق جلسات مستقلة في المتصفح نفسه، فالخروج من واحدة كان يُبقي الأخرى مفتوحة على جهاز مشترك.
// الخروج يسأل حين توجد جلسة دور آخر، ويُلغي كل جلسة على الخادم أيضًا لا من المتصفح وحده
const ROLES = [
  { key: 'participant', label: 'مشارك', store: session, send: (a) => call(a), action: 'logout' },
  { key: 'expert', label: 'خبير', store: xpSession, send: (a) => xpCall(a), action: 'xp.logout' },
  { key: 'org', label: ROLE_AR.orgAny, store: coordSession, send: (a) => coordCall(a), action: 'coord.logout' },
];
export const otherRoleSessions = (here) => ROLES.filter((r) => r.key !== here && r.store.get()).map((r) => r.label);
export const roleLabel = (key) => ROLES.find((r) => r.key === key)?.label || '';
// all: الخروج من كل الأدوار. السؤال حين توجد جلسة دور آخر نافذة من التطبيق بثلاثة أزرار صريحة (SignOutDialog.jsx):
// كان سؤال المتصفح الأصلي يجعل «إلغاء» خروجًا من البوابة وحدها، ولا طريق للتراجع (فحص الجاهزية p-entry-9)
export async function signOut(here, all = false) {
  for (const r of ROLES.filter((x) => x.key === here || (all && x.store.get()))) {
    if (r.store.get()) await r.send(r.action).catch(() => {});
    r.store.clear();
    if (r.key === 'expert') blindKept.clear();
  }
}
