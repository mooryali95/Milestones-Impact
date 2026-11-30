// ════════════════════════════════════════════════════════════════
// تجميع قائمة «مشاركوك» عند الخبير وتصفيتها بالدولة وجهة العمل (H4/R6، تصور المرحلة 4)
// منطق خالص بلا واجهة: القيم من xp.participants (employer وcountry، file.ts)، والاسم العربي للدولة من countries.js
// ════════════════════════════════════════════════════════════════
import { countryName } from '../../supabase/functions/leaders-api/countries.js';

import { NO_COUNTRY_AR, NO_EMPLOYER_AR } from '../../supabase/functions/leaders-api/cohort-map.js';
export const NO_COUNTRY = NO_COUNTRY_AR;
export const NO_EMPLOYER = NO_EMPLOYER_AR;
export const GROUP_BY_AR = { '': 'بلا تجميع', country: 'الدولة', employer: 'جهة العمل' };

const keyOf = (x, by) => (by === 'country' ? x.country || '' : String(x.employer || '').trim());
const labelOf = (k, by) => (by === 'country' ? (k ? countryName(k) : NO_COUNTRY) : k || NO_EMPLOYER);

/** القيم الموجودة في القائمة بعددها، مرتبة بالأكثر ثم بالاسم. فارغة إن لم يكتب أحد شيئًا (فلا تُعرض التصفية) */
export function rosterFacets(items = []) {
  const count = (by) => {
    const m = new Map();
    for (const x of items) { const k = keyOf(x, by); if (k) m.set(k, (m.get(k) || 0) + 1); }
    return [...m].map(([key, n]) => ({ key, label: labelOf(key, by), n }))
      .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, 'ar'));
  };
  return { countries: count('country'), employers: count('employer') };
}

/** تصفية بالدولة وجهة العمل؛ القيمة الفارغة لا تصفّي */
export function filterRoster(items = [], { country = '', employer = '' } = {}) {
  return items.filter((x) => (!country || x.country === country) && (!employer || keyOf(x, 'employer') === employer));
}

/** القائمة بعناوين مجموعاتها: [{head, key, label, n}, ...عناصرها]. بلا تجميع تعود كما هي.
 *  ترتيب العناصر داخل المجموعة محفوظ، والمجموعات بالأكثر ثم بالاسم، و«بلا …» آخرًا */
export function groupRoster(items = [], by = '') {
  if (!by) return items;
  const groups = new Map();
  for (const x of items) { const k = keyOf(x, by); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
  return [...groups].map(([key, xs]) => ({ key, label: labelOf(key, by), xs }))
    .sort((a, b) => (!a.key) - (!b.key) || b.xs.length - a.xs.length || a.label.localeCompare(b.label, 'ar'))
    .flatMap((g) => [{ head: true, key: g.key, label: g.label, n: g.xs.length }, ...g.xs]);
}
