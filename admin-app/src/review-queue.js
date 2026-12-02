// ════════════════════════════════════════════════════════════════
// المراجعة المتتالية لملفات المشاركين (اعتمدها المالك 2026-11-16)
// ════════════════════════════════════════════════════════════════
// فتح مشارك من القائمة المفلترة يحفظ ترتيبها كما يراه المدير، فيتنقل في ملفه بين «السابق» و«التالي»
// دون الرجوع للقائمة. لقطة في هذه الجلسة من المتصفح فقط: لا خادم ولا مصدر ثانٍ للبيانات.

import { decodeState, encodeState } from './filters.js';

const KEY = 'mi_admin_review_queue';
const MAX = 500; // حد قائمة المشاركين على الخادم
const MAX_SERVER = 5000; // طابور من الخادم (ids في admin.capstones، IDS_CAP في initiative-list.ts)

/** يحفظ ترتيب القائمة الظاهرة ووصفها عند فتح أحد صفوفها.
 * scope يفصل طابور شاشة عن أخرى (المشاركون بلا scope، والمبادرات 'capstones')، وctx سياق القائمة كما في الرابط (ctxParam)
 * فيُعرف أن الطابور المحفوظ لهذه القائمة نفسها لا لغيرها. stale: قرار اتُّخذ بعد حفظه فيُعاد جلبه قبل الاعتماد عليه */
export function saveQueue(ids, label = '', { scope = '', ctx = null, stale = false } = {}) {
  const list = [...new Set((ids || []).filter(Boolean))].slice(0, scope ? MAX_SERVER : MAX);
  const q = { ids: list, label: String(label || '') };
  if (ctx != null) q.ctx = String(ctx);
  if (stale) q.stale = true;
  try { sessionStorage.setItem(KEY + (scope ? `_${scope}` : ''), JSON.stringify(q)); } catch { /* التخزين محجوب: لا تنقل */ }
}

export function readQueue(scope = '') {
  try {
    const q = JSON.parse(sessionStorage.getItem(KEY + (scope ? `_${scope}` : '')));
    if (!q || !Array.isArray(q.ids)) return null;
    const out = { ids: q.ids.filter((x) => typeof x === 'string'), label: String(q.label || '') };
    if (typeof q.ctx === 'string') out.ctx = q.ctx;
    if (q.stale === true) out.stale = true;
    return out;
  } catch { return null; }
}

/** يعلّم الطابور المحفوظ قديمًا بعد قرار، فتعيد الصفحة التالية جلبه من الخادم */
export function staleQueue(scope = '') {
  const q = readQueue(scope);
  if (q) saveQueue(q.ids, q.label, { scope, ctx: q.ctx ?? null, stale: true });
}

// ── سياق القائمة في الرابط (المرحلة 2 من صفحة المبادرات، قرار المالك): #/leaders/capstones/<id>?ctx=<الفلاتر>
// الفلاتر وحدها: لا نص بحث (قد يكون اسمًا) ولا رقم صفحة (الطابور المجموعة المفلترة كلها لا صفحة منها)، فالرابط بلا بيانات
// شخصية، ويعمل في تبويب جديد أو رابط مشارك: تعيد الصفحة بناء الطابور من الخادم بالفلاتر نفسها
const CTX_DROP = ['q', 'page'];
export function ctxParam(state) {
  const clean = Object.fromEntries(Object.entries(state || {}).filter(([k]) => !CTX_DROP.includes(k)));
  return new URLSearchParams({ ctx: encodeState(clean) }).toString();
}
/** الفلاتر من سؤال الرابط، أو null إن لم يكن فيه سياق قائمة (فُتحت الصفحة من خارج أي قائمة) */
export function readCtx(qs, keys) {
  const p = new URLSearchParams(qs || '');
  if (!p.has('ctx')) return null;
  const st = decodeState(p.get('ctx'), keys);
  for (const k of CTX_DROP) if (k in st) st[k] = '';
  return st;
}

/** موضع المشارك في القائمة وجاراه، أو null إن فُتح من خارجها (رابط مباشر أو شاشة أخرى) */
export function position(queue, id) {
  const ids = queue?.ids || [];
  const i = ids.indexOf(id);
  if (i < 0 || ids.length < 2) return null;
  return { index: i + 1, total: ids.length, prev: ids[i - 1] || null, next: ids[i + 1] || null, label: queue.label || '' };
}

/** وصف القائمة: العرض السريع المختار، أو «قائمتك» إن كانت فلاتر حرة */
export function queueLabel(presets, view) {
  return (presets || []).find((p) => p.key === view)?.label || '';
}

/** اختصار لوحة المفاتيح للتنقل، إلا داخل حقل أو نافذة مفتوحة أو مع مفتاح تعديل */
export function navKey(e, doc = globalThis.document) {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return null;
  const t = e.target;
  const tag = t?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t?.isContentEditable) return null;
  if (doc?.querySelector?.('[aria-modal="true"], dialog[open]')) return null;
  // الأسهم داخل التبويبات أو قائمة الإجراءات تتنقل فيها هي (نمط ARIA)، لا بين الملفات
  if (t?.closest?.('[role="tablist"], [role="menu"], [role="listbox"]')) return null;
  // الصفحة من اليمين لليسار: السهم الأيسر للأمام. J وK بموضع المفتاح (code) فتعملان بلوحة عربية أيضًا
  if (e.key === 'ArrowLeft' || e.code === 'KeyJ') return 'next';
  if (e.key === 'ArrowRight' || e.code === 'KeyK') return 'prev';
  return null;
}

// موضع القائمة عند فتح ملف منها (المرحلة 3 من تدقيق اللوحة): الرجوع إليها يعيد التمرير نفسه ويضع التركيز على
// صف آخر ملف فُتح، فلا يبدأ المدير من أعلى القائمة. لقطة في الجلسة فقط، تُستهلك مرة واحدة
// scope يميز القائمة (المشاركون افتراضيًا، 'orgs' للجهات منذ المرحلة 10): لا تستهلك قائمةٌ موضعَ أخرى
const SPOT = 'mi_admin_list_spot';
export function keepSpot(y, id, scope = '') {
  try { sessionStorage.setItem(SPOT, JSON.stringify({ y: Math.max(0, Math.round(Number(y) || 0)), id: String(id || ''), scope: String(scope || '') })); } catch { /* محجوب */ }
}
export function takeSpot(scope = '') {
  try {
    const s = JSON.parse(sessionStorage.getItem(SPOT));
    if (!s || String(s.scope || '') !== String(scope || '')) return null;
    sessionStorage.removeItem(SPOT);
    return typeof s.y === 'number' ? { y: s.y, id: typeof s.id === 'string' ? s.id : '' } : null;
  } catch { return null; }
}

/** بعد قرار أخرج المبادرة من القائمة: التالية لها هي أول ما بعدها في الطابور القديم وما زال في الجديد */
export function nextAfter(oldIds, newIds, id) {
  const now = new Set(newIds || []);
  const old = oldIds || [];
  const i = old.indexOf(id);
  if (i >= 0) for (const x of old.slice(i + 1)) if (now.has(x) && x !== id) return x;
  return (newIds || []).find((x) => x !== id && !old.slice(0, Math.max(0, i)).includes(x)) || null;
}
