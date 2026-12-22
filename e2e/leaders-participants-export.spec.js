// تنزيل بيانات المشاركين لمشرف الجهة (تصور 2026-12-01، المرحلة 3): «تنزيل البيانات» في قائمة المشاركين ببوابة الجهة، ومجموعاته
// بصلاحياته (التواصل والمستوى)، بلا نتائج ولا نهائية أبدًا، وتضييق بالدفعة، ويطلب coord.participants-export. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const APP = 'http://localhost:4304/';
const SESSION = 'mi_leaders_coord_session';
const ME = { success: true, consent_needed: false, coordinator: { full_name: 'منسقة' }, org: { name: 'وزارة التجربة' } };
const C1 = '33333333-3333-3333-3333-333333333333';
const COHORTS = [{ cohort_id: C1, name: 'سفراء 2026' }, { cohort_id: '44444444-4444-4444-4444-444444444444', name: 'دفعة الربيع' }];
const dashboard = (permissions, cohorts = COHORTS) => ({
  success: true, org: { name: 'وزارة التجربة', seats: null }, permissions,
  kpis: { total: 1, joined_week: 0, active_week: 1, approved: 1, completed: 0, avg_progress: 20 }, funnel: { registered: 1, approved: 1 }, by_track: {}, by_via: {},
  participants: [{ id: 'p1', cohort_id: C1, full_name: 'سارة الأحمد', status: 'enrolled', stage: 'التدريب', progress: 40 }],
  impact: null, outcomes: null, raters_pending: [], initiatives: [],
  export_cohorts: cohorts,
  by_cohort: cohorts.map((c, i) => ({ ...c, members: i ? 0 : 1, kpis: { total: i ? 0 : 1 }, funnel: {}, by_track: {}, by_via: {} })),
});
const reply = { success: true, groups: ['identity', 'levels'], withheld: ['final'], columns: [{ key: 'name', label: 'الاسم' }, { key: 'leadership_level', label: 'تمكين القائد: المستوى' }], rows: [['سارة الأحمد', 'غير متاح']] };

async function open(page, permissions, cohorts) {
  const sent = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    sent.push(b);
    const r = { 'coord.me': ME, 'coord.dashboard': dashboard(permissions, cohorts), 'coord.participants-export': b.preview ? { success: true, preview: true, count: 1, over: false, limit: 400 } : reply }[b.action];
    await route.fulfill({ json: r ?? { success: true } });
  });
  await page.addInitScript(([k, t]) => localStorage.setItem(k, t), [SESSION, 'c'.repeat(40)]);
  await page.goto(APP + 'org?view=people');
  await expect(page.getByRole('heading', { name: 'المشاركون' })).toBeVisible();
  return sent;
}

test('مشرف الجهة: مجموعاته بصلاحياته بلا نتائج ولا نهائية، وتضييق بدفعة الصفحة، والطلب إلى coord.participants-export', async ({ page }) => {
  const sent = await open(page, { list: true, scores: true, contact: false, export: true, activity: true });
  await page.locator(`[data-testid="org-cohort"] [data-cohort="${C1}"]`).click();
  await page.getByRole('button', { name: 'تنزيل القائمة' }).click();
  const form = page.getByRole('region', { name: 'تنزيل بيانات المشاركين' });
  await expect(form.getByRole('checkbox', { name: /^القياس لكل بُعد/ })).toBeChecked();
  for (const g of [/^التواصل/, /^النتائج الكاملة/, /^النتيجة النهائية/]) await expect(form.getByRole('checkbox', { name: g })).toHaveCount(0);
  await expect(form.getByText(/لا يشملها دورك: التواصل بصلاحية التواصل/)).toBeVisible();
  await expect(form.getByTestId('pdl-preview')).toHaveText('سيُنزَّل 1 مشارك');
  await expect(form.getByRole('group', { name: 'الصيغة' })).toBeVisible();
  const dl = page.waitForEvent('download');
  await form.getByRole('radio', { name: 'CSV' }).check();
  await form.getByRole('button', { name: 'نزّل' }).click();
  expect((await dl).suggestedFilename()).toMatch(/^Organization_2026_\d{4}-\d{2}-\d{2}\.csv$/);
  const b = sent.find((x) => x.action === 'coord.participants-export' && !x.preview);
  expect(b).toMatchObject({ scope: 'cohort', cohort_id: C1, groups: ['identity', 'levels', 'status'], format: 'csv', scope_name: 'سفراء 2026' });
  await expect(form).toContainText('حُجب: النتيجة النهائية');
});

test('مشرف الجهة بلا صلاحية التصدير: لا زر تنزيل', async ({ page }) => {
  await open(page, { list: true, scores: false, contact: true, export: false, activity: false });
  await expect(page.getByRole('heading', { name: 'المشاركون' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'تنزيل القائمة' })).toHaveCount(0);
});

test('مشرف الجهة بدفعة واحدة: سطر النطاق بلا قائمة، والإغلاق يمسح الرسالة', async ({ page }) => {
  await open(page, { list: true, scores: true, contact: false, export: true, activity: true }, [{ cohort_id: C1, name: 'سفراء 2026' }]);
  const btn = page.getByRole('button', { name: 'تنزيل القائمة' });
  await btn.click();
  const form = page.getByRole('region', { name: 'تنزيل بيانات المشاركين' });
  await expect(form.getByTestId('pdl-scope')).toHaveText('النطاق: وزارة التجربة كاملة');
  await expect(form.getByRole('combobox', { name: /الدفعة/ })).toHaveCount(0);
  await expect(btn).toHaveAttribute('aria-controls', /^pdl-panel-/);
  const dl = page.waitForEvent('download');
  await form.getByRole('button', { name: 'نزّل' }).click();
  await dl;
  await expect(form).toContainText('نُزّل 1 مشارك');
  await form.getByRole('button', { name: 'إغلاق' }).click();
  await btn.click();
  await expect(page.getByRole('region', { name: 'تنزيل بيانات المشاركين' })).not.toContainText('نُزّل');
});

test('شاشة 390: لوحة التنزيل داخل العرض، وخياراتها 44px على الأقل', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await open(page, { list: true, scores: true, contact: true, export: true, activity: true });
  await page.getByRole('button', { name: 'تنزيل القائمة' }).click();
  const form = page.getByRole('region', { name: 'تنزيل بيانات المشاركين' });
  const box = await form.boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  const opt = await form.locator('.pdl-opt').first().boundingBox();
  expect(opt.height).toBeGreaterThanOrEqual(44);
  await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: 'test-results/leaders-participants-export-390.png' });
});
