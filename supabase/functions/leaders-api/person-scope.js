// ════════════════════════════════════════════════════════════════
// من أي جهة ودفعة هذا البند؟ منطق خالص مشترك بين الخادم وبوابة الخبير (تصور صفحة الخبير، المرحلة 1)
// ════════════════════════════════════════════════════════════════
// الجهة هي الجهة المسجلة للمشارك (participants.organization_id)، والدفعة مستقلة عنها. يحمل كل بند الحقول الأربعة SCOPE_FIELDS من
// مصدر واحد في الخادم (person-scope.ts). ثلاث حالات لا تختلط:
//   org_id بقيمة          جهة مسجلة باسمها
//   org_id = null         لا جهة مسجلة: «أفراد»
//   independent = true    بند لا تُذكر له جهة عمدًا (رأي ثانٍ، وتحكيم، وعرض خدمة): «بنود مستقلة»
// وغياب الحقل كله (تعذّرت القراءة أو خادم أقدم) ليس «أفرادًا»: يُعرض ما كان يُعرض قبله ولا يُخترع له موضع، ويُعدّ وحده (unknown).
import { XP_SCOPE_AR } from './labels.js';

export const SCOPE_FIELDS = Object.freeze(['org_id', 'org_name', 'cohort_id', 'cohort_name']);

/** اسم جهة البند كما يُعرض: المسجلة، أو «أفراد»، أو '' لما لا يُعرف أو لا يُذكر @param {any} x @param {string} [was] ما كان يُعرض قبل الحقل */
export function orgLabel(x, was = '') {
  if (!x || x.independent) return '';
  if (x.org_id === undefined) return was || '';
  return x.org_id ? x.org_name || was || '' : XP_SCOPE_AR.individuals;
}

/** سطر «الجهة · الدفعة» لصف أو ترويسة، بما عُرف منهما @param {any} x @param {string} [was] @param {string} [cohortWas] */
export const scopeLine = (x, was = '', cohortWas = '') => [orgLabel(x, was), x?.cohort_name || cohortWas || ''].filter(Boolean).join(' · ');

/** حقول الموضع وحدها من بند، لصف يُبنى منه @param {any} x */
export const scopeOf = (x) => Object.fromEntries(SCOPE_FIELDS.filter((f) => x?.[f] !== undefined).map((f) => [f, x[f]]));

/** مفتاح الموضع: جهة ودفعة معًا، والمستقل وحده، وما لم تُعرف جهته وحده فلا يختلط بالأفراد @param {any} x */
export const scopeKey = (x) => (x?.independent ? 'independent' : `${x?.org_id === undefined ? '?' : x.org_id || ''}|${x?.cohort_id || ''}`);

/** هل البند في الدفعة المختارة؟ بلا اختيار: كل شيء. وما لا دفعة له (المستقل) خارج أي دفعة. و'org:<معرف>' جهة، و'org:none' من لا جهة له @param {any} x @param {string} [cohort] */
export const inCohort = (x, cohort = '') => !cohort || (cohort.startsWith('org:') ? !x?.independent && x?.org_id !== undefined && (x.org_id || 'none') === cohort.slice(4) : x?.cohort_id === cohort);

/**
 * توزيع أعداد على الجهات والدفعات من صفوفها. rows: { kind, late?, test?, n?, ...SCOPE_FIELDS }. لكل موضع عدد كل نوع بلا حساب الاختبار
 * (kind) ومتأخره (kind_late) وعدده بأصله (kind_all)، فمجموع المواضع هو العدد الكلي دائمًا
 * @param {any[]} rows @returns {Record<string, any>[]}
 */
export function scopeCounts(rows = []) {
  const by = new Map();
  for (const x of rows) {
    const k = scopeKey(x);
    if (!by.has(k)) by.set(k, x.independent ? { independent: true } : { ...Object.fromEntries(SCOPE_FIELDS.filter((f) => x.org_id !== undefined || x[f] != null).map((f) => [f, x[f] ?? null])), ...(x.org_id === undefined ? { unknown: true } : {}) });
    const t = by.get(k);
    const n = x.n ?? 1;
    const add = (f, v) => { t[f] = (t[f] || 0) + v; };
    add(`${x.kind}_all`, n);
    if (x.late) add(`${x.kind}_late_all`, n);
    add(x.kind, x.test ? 0 : n);
    if (x.late) add(`${x.kind}_late`, x.test ? 0 : n);
  }
  return [...by.values()].sort((a, b) => (a.independent ? 1 : 0) - (b.independent ? 1 : 0) || String(a.org_name || '').localeCompare(String(b.org_name || ''), 'ar') || String(a.cohort_name || '').localeCompare(String(b.cohort_name || ''), 'ar'));
}

/**
 * التوزيع بعد خروج بنود محليًا (قرار حُفظ): يُنقص من موضع كلٍّ بحقوله نفسها، فيبقى مجموع المواضع هو العدد الكلي
 * @template {any[] | null | undefined} T @param {T} scopes @param {any[]} rows كصفوف scopeCounts @returns {T}
 */
export function scopeTake(scopes, rows) {
  if (!Array.isArray(scopes) || !rows?.length) return scopes;
  const gone = new Map(scopeCounts(rows).map((g) => [scopeKey(g), g]));
  return /** @type {T} */ (scopes.map((s) => {
    const g = gone.get(scopeKey(s));
    return g ? Object.fromEntries(Object.entries(s).map(([k, v]) => [k, typeof v === 'number' && typeof g[k] === 'number' ? Math.max(0, v - g[k]) : v])) : s;
  }));
}

/** مجموع حقل من التوزيع، لدفعة أو للكل @param {any[] | null | undefined} scopes @param {string} field @param {string} [cohort] */
export const scopeSum = (scopes, field, cohort = '') => (scopes || []).filter((s) => inCohort(s, cohort)).reduce((n, s) => n + (s[field] || 0), 0);

/** المجموع لكل جهة (بدفعاتها) ثم المستقلة: [{ org_id, org_name, n }] و{ independent: true, n } @param {any[]} scopes @param {string[]} fields */
export function orgTotals(scopes, fields) {
  const by = new Map();
  for (const s of scopes || []) {
    const k = s.independent ? 'independent' : s.unknown ? 'unknown' : s.org_id || '';
    if (!by.has(k)) by.set(k, { ...(s.independent ? { independent: true, org_name: XP_SCOPE_AR.independent } : s.unknown ? { unknown: true, org_name: XP_SCOPE_AR.unknown } : { org_id: s.org_id || null, org_name: orgLabel(s) }), n: 0 });
    by.get(k).n += fields.reduce((n, f) => n + (s[f] || 0), 0);
  }
  return [...by.values()];
}

/** الدفعات الظاهرة في مجموعة بنود، بأسمائها مرتبة، لمرشح الدفعة @param {...any[]} lists */
export function cohortsIn(...lists) {
  const m = new Map();
  for (const x of lists.flat()) if (x?.cohort_id && !m.get(x.cohort_id)) m.set(x.cohort_id, x.cohort_name || '');
  return [...m].filter(([, name]) => name).map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
}
