// ════════════════════════════════════════════════════════════════
// حزمة وثائق المبادرات من القائمة (تصور ZIP 2026-12-06): النطاق وسطر التدقيق الواحد
// ════════════════════════════════════════════════════════════════
// admin.docs-bundle: النطاق من الخادم بالفلاتر نفسها (أو المحدد منها وحده)، بسقف BUNDLE_CAP، وصفوف بالحد الأدنى بلا تواصل.
// dry: العدد والصفوف لشاشة التأكيد بلا تدقيق؛ وبدونه سطر admin.docs-bundle واحد (الفلاتر المنقّحة والعدد والصيغة وبصمة النموذج
// وهل التحديد يدوي). كل وثيقة بعدها من admin.doc-export بسطرها كما هي. الصلاحية للصيغة من export-plan.js نفسه.
import { audit, db, Fail, must } from './core.ts';
import { bundleItems } from './initiative-list.ts';
import { BUNDLE_AR, BUNDLE_CAP, bundleAudit, cleanTemplate, docStatusOf, sameTemplate, TEMPLATE_KEY, templateHash } from './docs-bundle.js';
import { canUseFormat, EXPORT_GUARD_AR } from './export-plan.js';
import { canWrite, type Admin } from './admin.ts';

type Body = Record<string, any>;
type Row = Record<string, any>;

// النموذج المعتمد (المرحلة 5): واحد عام في app_settings، مفاتيح الإعدادات وحدها، ومن اعتمده ومتى من عمودي updated_by وupdated_at.
// القراءة لكل مدير، والاعتماد للكاتب (index.ts: A.writer)، وكل حزمة بعده بالنموذج المعتمد نفسه
export async function storedTemplate() {
  const { data, error } = await db.from('app_settings').select('value, updated_by, updated_at').eq('key', TEMPLATE_KEY).maybeSingle();
  if (error) throw new Fail('تعذّر قراءة النموذج المعتمد، حاول بعد قليل', 500);
  if (!data) return null;
  const template = cleanTemplate((data as Row).value);
  return { template, hash: templateHash(template), approved: { by: (data as Row).updated_by || null, at: (data as Row).updated_at || null } };
}

export async function adminDocsTemplate() {
  const s = await storedTemplate();
  return { success: true, template: s?.template || null, hash: s?.hash || null, approved: s?.approved || null };
}

export async function adminDocsTemplateSave(a: Admin, b: Body = {}) {
  const template = cleanTemplate(b.template);
  const at = new Date().toISOString();
  must(await db.from('app_settings').upsert({ key: TEMPLATE_KEY, value: template, updated_by: a.email, updated_at: at }, { onConflict: 'key' }));
  await audit('admin', a.email, 'admin.docs-template', 'app_settings', TEMPLATE_KEY, null, { template: templateHash(template) });
  return { success: true, template, hash: templateHash(template), approved: { by: a.email, at } };
}

export async function adminDocsBundle(a: Admin, b: Body = {}, cap = BUNDLE_CAP) {
  // بعد الاعتماد: الحزمة بالنموذج المعتمد وحده، وطلب بإعدادات أخرى يُرد فيُعتمد من جديد أولًا
  const stored = await storedTemplate();
  if (stored && b.template != null && !sameTemplate(stored.template, b.template)) throw new Fail(BUNDLE_AR.changed, 409, 'template_changed');
  // بلا نموذج معتمد: الكاتب يرسل إعداداته، وغيره بالافتراض وحده (لا نموذج من قارئ)
  const t = stored ? stored.template : cleanTemplate(canWrite(a) ? b.template : undefined);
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
  if (b.dry !== true) await audit('admin', a.email, 'admin.docs-bundle', 'capstones', null, null, bundleAudit({ filters: clean, count: rows.length, template: t, manual, truncated, retry: b.retry === true }));
  return { success: true, rows, total: pick.length, truncated, cap, template: t };
}
