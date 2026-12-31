// ════════════════════════════════════════════════════════════════
// روابط بوابة الخبير العميقة (H16/M5): كل شاشة لها عنوان يُنسخ ويُرجع إليه بزر الرجوع
// ════════════════════════════════════════════════════════════════
//   /x                       اللوحة
//   /x/p/<معرف المشارك>      ملف مشارك (ExpertFile)
//   /x/c/<معرف المشارك>      صفحة قرار وثيقة المبادرة (ExpertDecision): رابط بريد «بانتظار مراجعتك»
//   /x/g/<معرف التسليم>      قرار بطاقة المبادرة (CardLink): رابط بريد البطاقة والبريد اليومي، يفتح لوحة قرارها نفسها
//   /x/l/<معرف المشارك>      قراءة إثبات مستواه (LevelProofs)
//   /x/q/<معرف السؤال>       سؤال مشارك من مقطع في الكتاب (BookQuestions): رابط بريد «سؤال من الكتاب»
//   /x/h/<معرف الدفعة>       غرفة تحكم القاعة الحية (HallRoom)
//   /x/s/<معرف الدفعة>       شاشة العرض المستقلة: ما يراه الحضور وحده، بلا رأس ولا لوحة (HallDisplay)
//   ?view=people|sessions|supervision  العرض المفتوح في /x نفسها (XP_VIEWS)، وغيابه «صندوقك». «الإشراف» للمشرف العام وحده
//   ?item=<نوع>:<معرف>       بند «الإشراف» المفتوح للقرار فيها
//   ?k=<نوع>                 شريحة «صندوقك» (INBOX_KINDS في xp-inbox.js)، وغيابه «الكل»
//   ?cohort=<معرف الدفعة>    مرشح الدفعة في «صندوقك» (xp-scope.js)، وغيابه كل الدفعات. يبقى عند فتح ملف أو قرار والرجوع منه
//   ?by_org=<معرف الجهة>    مرشح الجهة من شاشة البداية (xp-stage.js)، و'none' من لا جهة له. يحل محل ?cohort= ولا يجتمعان. (?org= محجوز لرمز الجهة في روابط الإحالة، attribution.js)
//   ?read=model              «للقراءة» حسب النموذج (H12)، وغيابه «حسب المشارك»
//   ?col=waiting|idle|late   عمود متابعة في «مشاركوك» معروض كله
//   ?q=<بحث>&needs=1         بحث «مشاركوك» وتصفية «بانتظارك»
//   ?ref=mine,hall           رابط قديم (مقاطع أسفل الصفحة الواحدة): يُقرأ إلى عرضه ويُمحى من العنوان (legacyView وxpUrl)
//   ?tab=library             المكتبة (XpLibrary.jsx) فوق ما هو مفتوح، كالرسائل
// بقية معاملات العنوان (tab=messages وprefs من ذيل البريد) تبقى كما هي. المسار المجهول تحت /x يقع على اللوحة.
// العنوان مصدر الحالة عند الإقلاع والرجوع، والواجهة تكتبه بـreplaceState عند تغيّر التصفية وبـpushState عند فتح ملف.

import { cardPath, decisionPath } from '../../supabase/functions/leaders-api/decision-form.js';
import { INBOX_KINDS } from './xp-inbox.js';

export const XP_BASE = '/x';
export const XP_COLS = ['waiting', 'idle', 'late'];
// عروض البوابة بترتيب شريطها، و'' «صندوقك»
export const XP_VIEWS = Object.freeze(['', 'people', 'sessions', 'supervision']);
const ITEM_RE = /^[a-z0-9_]{1,24}:[A-Za-z0-9-]{1,64}$/;
const ID_RE = /^[A-Za-z0-9-]{1,64}$/;

// رابط قديم بلا ?view=: مقطع القاعة أو الجلسات أو التكليفات إلى «الجلسات والحضور»، و«مشاركوك» وبحثه وتصفيته وأعمدة متابعته إلى
// «مشاركوك»، وما يخص الصندوق (?k= أو ?read=) يبقى فيه
function legacyView(s) {
  if (s.has('k') || s.has('read')) return '';
  const ref = (s.get('ref') || '').split(',');
  if (['hall', 'sessions', 'more'].some((k) => ref.includes(k))) return 'sessions';
  return ref.includes('mine') || s.has('q') || s.has('needs') || s.has('col') ? 'people' : '';
}

/** @returns {{ file: string|null, decide: string|null, card: string|null, read: 'model'|null, col: string|null, q: string, needs: boolean, k: string, cohort: string, org: string, view: string, item: string|null, proof?: string, question?: string, hall?: string, screen?: string }} */
export function parseXpRoute(pathname = '/x', search = '') {
  const m = /^\/x\/([pcglqhs])\/([^/]+)\/?$/.exec(pathname || '');
  let file = null, decide = null, card = null, proof = null, question = null, hall = null, screen = null;
  if (m) { try { const id = decodeURIComponent(m[2]); if (ID_RE.test(id)) { if (m[1] === 'p') file = id; else if (m[1] === 'g') card = id; else if (m[1] === 'l') proof = id; else if (m[1] === 'q') question = id; else if (m[1] === 'h') hall = id; else if (m[1] === 's') screen = id; else decide = id; } } catch { /* معرف مشوه: اللوحة */ } }
  const s = new URLSearchParams(search || '');
  const col = s.get('col');
  const asked = s.get('view');
  const view = asked != null ? (XP_VIEWS.includes(asked) ? asked : '') : legacyView(s);
  return {
    file,
    decide,
    card,
    read: s.get('read') === 'model' ? 'model' : null,
    col: XP_COLS.includes(col) ? col : null,
    q: (s.get('q') || '').slice(0, 80),
    needs: s.get('needs') === '1',
    k: INBOX_KINDS.includes(s.get('k')) ? s.get('k') : '',
    cohort: ID_RE.test(s.get('cohort') || '') ? s.get('cohort') : '',
    org: ID_RE.test(s.get('by_org') || '') ? s.get('by_org') : '',
    view,
    item: view === 'supervision' && ITEM_RE.test(s.get('item') || '') ? s.get('item') : null,
    ...(proof ? { proof } : {}),
    ...(question ? { question } : {}),
    ...(hall ? { hall } : {}),
    ...(screen ? { screen } : {}),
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

/** المرشح الواحد لعمل الصندوق من العنوان: الدفعة، أو الجهة 'org:<المعرف>' (inCohort)، أو '' */
export const scopeOfRoute = ({ cohort = '', org = '' }) => (org ? `org:${org}` : cohort);
/** ما يُكتب في العنوان لمرشح مختار */
export const scopePatch = (sel) => (sel.startsWith('org:') ? { by_org: sel.slice(4), cohort: null } : { cohort: sel, by_org: null });

/** مسار شاشة: ملف مشارك أو اللوحة */
export const xpPath = (file) => (file ? `${XP_BASE}/p/${encodeURIComponent(file)}` : XP_BASE);
/** مسار صفحة القرار، من المصدر نفسه الذي يكتب منه البريد رابطه (decision-form.js) */
export const xpDecidePath = (pid) => decisionPath(pid);
/** مسار قرار البطاقة، من مصدر رابط البريد نفسه (decision-form.js) */
export const xpCardPath = (sid) => cardPath(sid);

/** مسار قراءة إثبات مستوى مشارك */
export const xpProofPath = (pid) => `${XP_BASE}/l/${encodeURIComponent(pid)}`;

/** يكتب تصفية في العنوان دون مدخل تاريخ جديد، ويحفظ حالة التاريخ القائمة (موضع التمرير) */
export function replaceXpQuery(patch) {
  try {
    const url = location.pathname + mergeXpSearch(location.search, patch) + location.hash;
    history.replaceState(history.state, '', url);
  } catch { /* عنوان بلا تغيير */ }
}

/** ما يُكتب في العنوان عند فتح عرض: «صندوقك» بلا view، وبحث «مشاركوك» وأعمدته لا تبقى في غيره */
export const viewPatch = (view, item = null) => ({ view: view || null, item, ref: null, ...(view === 'people' ? {} : { q: null, needs: null, col: null }) });

/** عنوان القائمة بصيغته الحالية: الرابط القديم (?ref=، أو بحث بلا view) يُكتب بعرضه، وغيره يعود كما هو */
export function xpUrl(pathname, search) {
  const s = new URLSearchParams(search || '');
  const { view } = parseXpRoute(pathname, search);
  return pathname + (s.has('ref') || (view && !s.has('view')) ? mergeXpSearch(search, { view, ref: null }) : search || '');
}
/** مسار سؤال من الكتاب */
export const xpQuestionPath = (id) => `${XP_BASE}/q/${encodeURIComponent(id)}`;
/** غرفة تحكم قاعة الدفعة، وشاشة عرضها */
export const xpHallPath = (cohort) => `${XP_BASE}/h/${encodeURIComponent(cohort)}`;
export const xpScreenPath = (cohort) => `${XP_BASE}/s/${encodeURIComponent(cohort)}`;
