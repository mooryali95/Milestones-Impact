// المعيار مصدرًا واحدًا (الخيار أ، 2026-12-16): صندوق «معيار هذا الفصل لمستواه» في قارئ الفصل للإدارة بدرجته الحالية،
// ومحرر المعيار يعاين الأثر قبل الحفظ، والمعيار المقفل بعد أول تقييم يطلب سببًا مكتوبًا. سطح المكتب والهاتف 390. الخلفية مُحاكاة
import { test, expect } from '@playwright/test';
import { capstoneConfig, CAPSTONE_DEFAULTS, BLOCKABLE_CHECKS, effectiveRubric, RUBRIC_LEVEL_NAMES_AR } from '../supabase/functions/leaders-api/capstone.js';
import { RUBRIC_ONE_AR } from '../supabase/functions/leaders-api/labels.js';
import { capTab } from './support/cap-tabs.js';

const ADMIN = 'http://localhost:4303/';
const crit = (lv) => effectiveRubric(null, { milestone: lv, impact: lv, leadership: lv }).filter((r) => r.dimension === 'impact')
  .map((r) => ({ key: r.key, title: r.title, dimension: r.dimension, anchor: r.anchors[3], anchors: r.anchors }));
const secs = [{ id: 'm-b', sub_id: 's-b', key: 'benefits-register', title: 'سجل المنافع', icon: '◆', dimension: 'impact', complete: true, missing: 0, status: 'submitted', updated_at: '2026-12-05T10:00:00Z', level: 'beginner', standing: 'required', kept_fields: 0, criteria: crit('beginner') }];
const doc = { meta: { initiative: 'رقمنة خدمات المستفيدين', participant: { name: 'سارة' }, org: { name: 'جهة' }, scope_title: 'مشروع', track: { title: 'مسار' }, status: 'submitted' }, sections: [{ key: 'benefits-register', title: 'سجل المنافع', fields: [{ key: 'main', label: 'المنفعة', type: 'text', value: 'خفض زمن الانتظار' }] }] };

async function login(page, route) {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (r) => { const b = JSON.parse(r.request().postData() || '{}'); calls.push(b); return r.fulfill({ json: await route(b) }); });
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'super_admin' }, ts: Date.now() })));
  await page.reload();
  return calls;
}
const noHScroll = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

for (const vp of [{ name: 'سطح المكتب', size: { width: 1280, height: 900 } }, { name: 'الهاتف 390', size: { width: 390, height: 844 } }]) {
  test(`${vp.name}: قارئ الفصل يعرض معيار الفصل لمستواه والبعد والدرجة الحالية، للقراءة وحدها`, async ({ page }) => {
    await page.setViewportSize(vp.size);
    await login(page, (b) => (b.action === 'admin.capstone'
      ? { success: true, doc, capstone: { status: 'submitted', revisions: 0 }, readiness: 90, sections: secs, checks: [], leader: null, max_revisions: 1, rubric: [], review: { score: 75, scores: { value: 3 }, notes: {} } }
      : { success: true, orgs: [], unassigned: {}, capstones: [] }));
    await page.getByRole('button', { name: 'تطبيق القادة' }).click();
    await page.evaluate(() => { location.hash = '#/leaders/capstones/p1'; });
    await expect(page.getByRole('heading', { name: 'رقمنة خدمات المستفيدين' })).toBeVisible();
    await capTab(page, 'الفصول');
    await page.locator('.cps-secs li[data-chapter="benefits-register"]').getByTestId('chapter-read').click();
    const box = page.getByTestId('chapter-reader').getByTestId('chapter-criteria');
    await expect(box).toContainText(RUBRIC_ONE_AR.readerBox);
    await expect(box).toContainText('القيمة والدليل');
    await expect(box).toContainText(crit('beginner')[0].anchors[3]);
    // «يدخل في …» صار تلميحًا على عنوان المعيار بعد تخفيف الزحام، فيُتحقق منه في title
    await expect(box.locator(`[title*="${RUBRIC_ONE_AR.feedsInto('القيمة والدليل')}"]`)).toHaveCount(1);
    await expect(box).toContainText(RUBRIC_ONE_AR.current(3, 4));
    await expect(box).toContainText(RUBRIC_ONE_AR.notAssessed);
    await expect(box.locator('input, button, textarea, select')).toHaveCount(0);
    await noHScroll(page);
  });

  test(`${vp.name}: محرر المعيار يعاين الأثر قبل الحفظ، والمقفل بعد أول تقييم يطلب سببًا ويُرسله`, async ({ page }) => {
    await page.setViewportSize(vp.size);
    const settings = capstoneConfig({});
    const calls = await login(page, (b) => {
      if (b.action === 'admin.programs') return { success: true, programs: [{ id: 'pa', name: 'برنامج القادة', is_default: true, requirements: 4, versions: [] }], cohorts: [], organizations: [] };
      if (b.action === 'admin.capstone-settings') return { success: true, settings, custom: {}, defaults: CAPSTONE_DEFAULTS, blockable: BLOCKABLE_CHECKS,
        rubric_base: effectiveRubric(null).map((r) => ({ key: r.key, title: r.title, dimension: r.dimension, anchors: r.anchors })), rubric_limits: { min: 4, max: 6 }, rubric_levels: RUBRIC_LEVEL_NAMES_AR,
        rubric_lock: { locked: true, reason_min: 10 }, weights_preview: null, grace_days: 30, preview: [], ai_gate: null };
      if (b.action === 'admin.capstone-settings-save') return b.rubric_reason ? { success: true } : { success: false, code: 'rubric_locked', message: 'المعيار مقفل بعد أول تقييم' };
      return { success: true, orgs: [], unassigned: {}, participants: [], capstones: [] };
    });
    await page.getByRole('button', { name: 'تطبيق القادة' }).click();
    await page.evaluate(() => { location.hash = '#/leaders/programs'; });
    await page.getByRole('button', { name: 'إجراءات أخرى لبرنامج «برنامج القادة»' }).click();
    await page.getByRole('menuitem', { name: /وثيقة المبادرة/ }).click();
    const dlg = page.getByRole('dialog', { name: 'وثيقة المبادرة' });
    // كل قسم مطوي بقيمته، والمعيار في «الدرجة والمعيار»
    await expect(dlg.getByTestId('rubric-locked')).toBeHidden();
    await dlg.locator('summary', { hasText: 'الدرجة والمعيار' }).click();
    await expect(dlg.getByTestId('rubric-locked')).toContainText(RUBRIC_ONE_AR.locked);
    await expect(dlg.getByTestId('rubric-preview')).toHaveCount(0);
    await dlg.getByTestId('rubric-customize').click();
    await dlg.getByLabel('عنوان المعيار 1').fill('الربط الاستراتيجي');
    const pv = dlg.getByTestId('rubric-preview');
    await expect(pv).toContainText(RUBRIC_ONE_AR.previewTitle);
    await expect(pv).toContainText('الربط الاستراتيجي');
    await expect(pv.getByTestId('rubric-preview-weights')).toContainText(RUBRIC_ONE_AR.noPriority);
    expect(calls.some((c) => c.action === 'admin.capstone-settings-save')).toBe(false);
    await noHScroll(page);
    await dlg.getByRole('button', { name: 'حفظ', exact: true }).click();
    const ask = page.getByRole('dialog').filter({ hasText: 'المعيار مقفل بعد أول تقييم. اكتب سبب التغيير' });
    await ask.getByRole('textbox').fill('تصحيح عنوان المعيار بقرار اللجنة');
    await ask.getByRole('button', { name: RUBRIC_ONE_AR.askOk }).click();
    await expect.poll(() => calls.filter((c) => c.action === 'admin.capstone-settings-save').length).toBe(2);
    expect(calls.filter((c) => c.action === 'admin.capstone-settings-save')[1].rubric_reason).toBe('تصحيح عنوان المعيار بقرار اللجنة');
  });
}
