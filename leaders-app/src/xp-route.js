// ════════════════════════════════════════════════════════════════
// روابط بوابة الخبير العميقة (H16/M5): كل شاشة لها عنوان يُنسخ ويُرجع إليه بزر الرجوع
// ════════════════════════════════════════════════════════════════
//   /x                       اللوحة
//   /x/p/<معرف المشارك>      ملف مشارك (ExpertFile)
//   /x/c/<معرف المشارك>      صفحة قرار وثيقة المبادرة (ExpertDecision): رابط بريد «بانتظار مراجعتك»
//   /x/g/<معرف التسليم>      قرار بطاقة المبادرة (CardLink): رابط بريد البطاقة والبريد اليومي، يفتح لوحة قرارها نفسها
//   ?read=model              «للقراءة» حسب النموذج (H12)، وغيابه «حسب المشارك»
//   ?col=waiting|idle|late   عمود لوحة الفرز معروض كله
//   ?q=<بحث>&needs=1         بحث «مشاركوك» وتصفية «بانتظارك»
//   ?k=<نوع>                 شريحة الصندوق الواحد (INBOX_KINDS في xp-inbox.js)، وغيابه «الكل»
//   ?view=supervision&item=<نوع>:<معرف>  «الإشراف» للمشرف العام وحده (SupervisorOverview)، والبند المفتوح للقرار فيها
//   ?ref=mine,hall | ?ref=-  مقاطع المرجع المفتوحة (تصور لوحة الخبير، المرحلة 2)، و«-» كلها مطوية، وغيابه الافتراضي (XP_REF_OPEN)
// بقية معاملات العنوان (tab=messages وprefs من ذيل البريد) تبقى كما هي. المسار المجهول تحت /x يقع على اللوحة.
// العنوان مصدر الحالة عند الإقلاع والرجوع، والواجهة تكتبه بـreplaceState عند تغيّر التصفية وبـpushState عند فتح ملف.

import { cardPath, decisionPath } from '../../supabase/functions/leaders-api/decision-form.js';
import { INBOX_KINDS } from './xp-inbox.js';

export const XP_BASE = '/x';
export const XP_COLS = ['waiting', 'idle', 'late'];
// مقاطع المرجع بترتيبها، وما يُفتح منها افتراضيًا: «مشاركوك» وفيه متابعة العالقين والمتأخرين، والباقي مطوي حتى يُطلب
export const XP_REFS = Object.freeze(['mine', 'sessions', 'hall', 'more']);
export const XP_REF_OPEN = Object.freeze(['mine']);
const ITEM_RE = /^[a-z0-9_]{1,24}:[A-Za-z0-9-]{1,64}$/;
const ID_RE = /^[A-Za-z0-9-]{1,64}$/;

/** @returns {{ file: string|null, decide: string|null, card: string|null, read: 'model'|null, col: string|null, q: string, needs: boolean, ref: string[]|null, k: string, sup: boolean, item: string|null }} */
export function parseXpRoute(pathname = '/x', search = '') {
  const m = /^\/x\/([pcg])\/([^/]+)\/?$/.exec(pathname || '');
  let file = null, decide = null, card = null;
  if (m) { try { const id = decodeURIComponent(m[2]); if (ID_RE.test(id)) { if (m[1] === 'p') file = id; else if (m[1] === 'g') card = id; else decide = id; } } catch { /* معرف مشوه: اللوحة */ } }
  const s = new URLSearchParams(search || '');
  const col = s.get('col');
  const sup = s.get('view') === 'supervision';
  return {
    file,
    decide,
    card,
    read: s.get('read') === 'model' ? 'model' : null,
    col: XP_COLS.includes(col) ? col : null,
    q: (s.get('q') || '').slice(0, 80),
    needs: s.get('needs') === '1',
    k: INBOX_KINDS.includes(s.get('k')) ? s.get('k') : '',
    ref: s.has('ref') ? (s.get('ref') || '').split(',').filter((k) => XP_REFS.includes(k)) : null,
    sup,
    item: sup && ITEM_RE.test(s.get('item') || '') ? s.get('item') : null,
  };
}

/** معاملات العنوان بعد دمج patch (null أو false أو '' يحذف المفتاح)، مع إبقاء ما لا تعرفه البوابة */
export function mergeXpSearch(search, patch) {
  const s = new URLSearchParams(search || '');
  for (const [k, v] of Object.entries(patch)) {
    if (v == null || v === false || v === '') s.delete(k);
    else s.set(k, v === true ? '1' : String(v));
  }
  const out = s.toString();
  return out ? `?${out}` : '';
}

/** مسار شاشة: ملف مشارك أو اللوحة */
export const xpPath = (file) => (file ? `${XP_BASE}/p/${encodeURIComponent(file)}` : XP_BASE);
/** مسار صفحة القرار، من المصدر نفسه الذي يكتب منه البريد رابطه (decision-form.js) */
export const xpDecidePath = (pid) => decisionPath(pid);
/** مسار قرار البطاقة، من مصدر رابط البريد نفسه (decision-form.js) */
export const xpCardPath = (sid) => cardPath(sid);

/** يكتب تصفية في العنوان دون مدخل تاريخ جديد، ويحفظ حالة التاريخ القائمة (موضع التمرير) */
export function replaceXpQuery(patch) {
  try {
    const url = location.pathname + mergeXpSearch(location.search, patch) + location.hash;
    history.replaceState(history.state, '', url);
  } catch { /* عنوان بلا تغيير */ }
}

/** المقاطع المفتوحة من العنوان (null: الافتراضي) */
export const refOpen = (ref) => new Set(ref ?? XP_REF_OPEN);
/** قيمة ?ref= لمجموعة مفتوحة: تُحذف إن طابقت الافتراضي، و«-» إن طُويت كلها، وإلا بترتيب المقاطع */
export function refParam(open) {
  const list = XP_REFS.filter((k) => open.has(k));
  if (list.length === XP_REF_OPEN.length && XP_REF_OPEN.every((k) => open.has(k))) return null;
  return list.length ? list.join(',') : '-';
}
