// ════════════════════════════════════════════════════════════════
// حزمة وثائق المبادرات من القائمة (تصور ZIP 2026-12-06): النطاق وسطر التدقيق الواحد
// ════════════════════════════════════════════════════════════════
// admin.docs-bundle: النطاق من الخادم بالفلاتر نفسها (أو المحدد منها وحده)، بسقف BUNDLE_CAP، وصفوف بالحد الأدنى بلا تواصل.
// dry: العدد والصفوف لشاشة التأكيد بلا تدقيق؛ وبدونه سطر admin.docs-bundle واحد (الفلاتر المنقّحة والعدد والصيغة وبصمة النموذج
// وهل التحديد يدوي). كل وثيقة بعدها من admin.doc-export بسطرها كما هي. الصلاحية للصيغة من export-plan.js نفسه.
import { audit, Fail } from './core.ts';
import { bundleItems } from './initiative-list.ts';
import { BUNDLE_CAP, bundleAudit, cleanTemplate, docStatusOf } from './docs-bundle.js';
import { canUseFormat, EXPORT_GUARD_AR } from './export-plan.js';
import type { Admin } from './admin.ts';

type Body = Record<string, any>;
type Row = Record<string, any>;

export async function adminDocsBundle(a: Admin, b: Body = {}, cap = BUNDLE_CAP) {
  const t = cleanTemplate(b.template);
  if (!canUseFormat({ kind: 'admin', role: a.role, owner: a.owner === true }, t.format)) throw new Fail(EXPORT_GUARD_AR.forbidden, 403, 'export_forbidden');
  const filters = b.filters && typeof b.filters === 'object' ? b.filters : {};
  const { filters: clean, hits, titles, cohortName } = await bundleItems(filters);
  const ids = Array.isArray(b.ids) ? new Set(b.ids.map(String)) : null;
  const manual = !!ids && ids.size > 0;
  // المحدد يُحصر في نتائج الفلتر نفسها: لا معرّف من خارج ما يراه المدير
  const pick = manual ? hits.filter((r: Row) => ids!.has(String(r.participant_id))) : hits;
  const take = pick.slice(0, cap);
  const truncated = pick.length > take.length;
  const rows = take.map((r: Row) => ({
    participant_id: r.participant_id, full_name: r.full_name || null, organization: r.organization || null,
    cohort: cohortName(r.cohort_id || r.cohort?.id || null), initiative: titles.get(r.participant_id) ?? null,
    status: r.status || 'draft', doc_status: docStatusOf(r.status), approved_at: r.approved_at || null,
  }));
  if (b.dry !== true) await audit('admin', a.email, 'admin.docs-bundle', 'capstones', null, null, bundleAudit({ filters: clean, count: rows.length, template: t, manual, truncated }));
  return { success: true, rows, total: pick.length, truncated, cap };
}
