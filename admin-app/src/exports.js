// ════════════════════════════════════════════════════════════════
// التصدير الموحد في لوحة الإدارة: منطق واحد لكل القوائم (بلا واجهة، ليُختبر وحده)
// ════════════════════════════════════════════════════════════════
// كل شاشة تعرّف أعمدتها مرة واحدة: [{ key, label, width?, get(صف) }]، والمكوّن ExportButton
// يسأل: ماذا تصدّر (المحدد، أو ما في القائمة الآن، أو الكل) وأي أعمدة، ثم يخرج ملف Excel
// بالهوية نفسها (src/lib/brand/xlsx.js). لا صيغة تصدير أخرى في اللوحة.

// ── ماذا يُصدَّر ──
export const WHICH_AR = { selected: 'المحدد', filtered: 'ما في القائمة الآن', all: 'الكل' };
/** الخيارات المتاحة بأعدادها: «المحدد» إن حُدّد شيء، و«الكل» إن كانت القائمة مفلترة */
export function whichOptions({ selected = [], filtered = [], all = [] }) {
  const out = [];
  if (selected.length) out.push({ key: 'selected', label: WHICH_AR.selected, n: selected.length });
  out.push({ key: 'filtered', label: all.length !== filtered.length ? WHICH_AR.filtered : WHICH_AR.all, n: filtered.length });
  if (all.length !== filtered.length) out.push({ key: 'all', label: WHICH_AR.all, n: all.length });
  return out;
}
export const rowsFor = (which, { selected = [], filtered = [], all = [] }) => (which === 'selected' ? selected : which === 'all' ? all : filtered);
/** السطر الذي يُكتب في ترويسة الملف: ماذا في هذا الملف من أصل كم */
export function subtitleFor(which, n, total, noun = 'سجل') {
  if (which === 'selected') return `${n} ${noun} محدد من ${total}`;
  return n === total ? `كل السجلات (${total})` : `${n} من ${total} حسب الفلاتر`;
}

// ── أي أعمدة ──
/** الأعمدة المختارة بترتيب تعريفها. بلا اختيار محفوظ أو باختيار لا يطابق شيئًا: الكل عدا الحساس.
 *  عمود { sensitive: true } (بريد، جوال، نص حر) لا يُختار افتراضيًا، ويُصدَّر إن اختاره المدير صراحة. */
export function chosenColumns(columns, keys) {
  const base = columns.some((c) => c.sensitive) ? columns.filter((c) => !c.sensitive) : columns;
  if (!Array.isArray(keys)) return base.length ? base : columns;
  const picked = columns.filter((c) => keys.includes(c.key));
  return picked.length ? picked : (base.length ? base : columns);
}
/** أعمدة التواصل ({ contact: true }: البريد والجوال) لا تُعرض ولا تُصدَّر لمن لا يملكها (الإدارة للقراءة فقط، قرار المالك
 *  2026-12-01). الحجب نفسه على الخادم في التصدير الموحد (participants-export.ts) */
export const contactFiltered = (columns, contact = true) => (contact ? columns : columns.filter((c) => !c.contact));
/** الأعمدة الحساسة بين المختارة (للتنبيه في نافذة التصدير) */
export const sensitivePicked = (columns, keys) => columns.filter((c) => c.sensitive && keys.includes(c.key));
// v2: الاختيارات المحفوظة قبل وسم البريد والجوال حساسين تُهمل، فيسري الافتراض الخاص. v3: الشيء نفسه لكشف متابعة الدفعة
// (وُسم تواصله حساسًا في تصور تنزيل المشاركين 2026-12-01)، ثم للمدفوعات والاستحقاقات وطلبات الإسناد (جاهزية الإطلاق 2026-12-04)
const V3_SCOPES = ['cohort-roster', 'payments', 'entitlements', 'expert-requests'];
const colsKey = (scope) => `mi_admin_cols_${V3_SCOPES.includes(scope) ? 'v3' : 'v2'}_${scope}`;
export function loadColumns(scope) {
  try { const v = JSON.parse(localStorage.getItem(colsKey(scope))); return Array.isArray(v) ? v : null; } catch { return null; }
}
export function saveColumns(scope, keys) {
  try { localStorage.setItem(colsKey(scope), JSON.stringify(keys)); } catch { /* التخزين محجوب: الاختيار لهذه المرة فقط */ }
}

// ── الجدول الناتج: رأس وصفوف لـ exportWorkbook ──
const cell = (v) => (v == null ? '' : typeof v === 'number' ? v : typeof v === 'boolean' ? (v ? 'نعم' : '') : Array.isArray(v) ? v.join('، ') : String(v));
export function tableOf(rows, columns) {
  return {
    head: columns.map((c) => ({ label: c.label, width: c.width || 18 })),
    body: rows.map((r) => columns.map((c) => cell(c.get(r)))),
  };
}

/** نطاق التنزيل الموحد حين تكون القائمة مفلترة بجهة أو دفعة واحدة: { scope, id, name, exact }. exact: لا فلتر غيره ولا بحث،
 *  فيُطلب النطاق نفسه من الخادم؛ وإلا تُرسل المعرّفات المعروضة ويُسمّى النطاق وحده */
export function narrowOf(state = {}, { orgs = [], cohorts = [] } = {}) {
  const uuid = (x) => /^[0-9a-f-]{36}$/i.test(String(x || ''));
  const others = Object.entries(state).filter(([k, v]) => !['org', 'cohort', 'sort', 'dir'].includes(k) && v !== '' && v != null);
  const org = uuid(state.org) ? orgs.find((o) => o.id === state.org) : null;
  const cohort = uuid(state.cohort) ? cohorts.find((c) => c.id === state.cohort) : null;
  if (org && cohort) return { scope: 'filtered', name: `${org.name} ${cohort.name}`, exact: false };
  if (org) return { scope: 'organization', id: org.id, name: org.name, exact: !others.length };
  if (cohort) return { scope: 'cohort', id: cohort.id, name: cohort.name, exact: !others.length };
  return null;
}
