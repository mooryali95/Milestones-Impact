// ════════════════════════════════════════════════════════════════
// روابط بوابة الخبير العميقة (H16/M5): كل شاشة لها عنوان يُنسخ ويُرجع إليه بزر الرجوع
// ════════════════════════════════════════════════════════════════
//   /x                       اللوحة
//   /x/p/<معرف المشارك>      ملف مشارك (ExpertFile)
//   ?read=model              «للقراءة» حسب النموذج (H12)، وغيابه «حسب المشارك»
//   ?col=waiting|idle|late   عمود لوحة الفرز معروض كله
//   ?q=<بحث>&needs=1         بحث «مشاركوك» وتصفية «بانتظارك»
// بقية معاملات العنوان (tab=messages وprefs من ذيل البريد) تبقى كما هي. المسار المجهول تحت /x يقع على اللوحة.
// العنوان مصدر الحالة عند الإقلاع والرجوع، والواجهة تكتبه بـreplaceState عند تغيّر التصفية وبـpushState عند فتح ملف.

export const XP_BASE = '/x';
export const XP_COLS = ['waiting', 'idle', 'late'];
const ID_RE = /^[A-Za-z0-9-]{1,64}$/;

/** @returns {{ file: string|null, read: 'model'|null, col: string|null, q: string, needs: boolean }} */
export function parseXpRoute(pathname = '/x', search = '') {
  const m = /^\/x\/p\/([^/]+)\/?$/.exec(pathname || '');
  let file = null;
  if (m) { try { const id = decodeURIComponent(m[1]); if (ID_RE.test(id)) file = id; } catch { /* معرف مشوه: اللوحة */ } }
  const s = new URLSearchParams(search || '');
  const col = s.get('col');
  return {
    file,
    read: s.get('read') === 'model' ? 'model' : null,
    col: XP_COLS.includes(col) ? col : null,
    q: (s.get('q') || '').slice(0, 80),
    needs: s.get('needs') === '1',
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

/** يكتب تصفية في العنوان دون مدخل تاريخ جديد، ويحفظ حالة التاريخ القائمة (موضع التمرير) */
export function replaceXpQuery(patch) {
  try {
    const url = location.pathname + mergeXpSearch(location.search, patch) + location.hash;
    history.replaceState(history.state, '', url);
  } catch { /* عنوان بلا تغيير */ }
}
