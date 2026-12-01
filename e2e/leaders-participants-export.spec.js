// تنزيل بيانات المشاركين لمشرف الجهة (تصور 2026-12-01، المرحلة 3): «تنزيل البيانات» في قائمة المشاركين ببوابة الجهة، ومجموعاته
// بصلاحياته (التواصل والمستوى)، بلا نتائج ولا نهائية أبدًا، وتضييق بالدفعة، ويطلب coord.participants-export. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const APP = 'http://localhost:4304/';
const SESSION = 'mi_leaders_coord_session';
const ME = { success: true, consent_needed: false, coordinator: { full_name: 'منسقة' }, org: { name: 'وزارة التجربة' } };
const C1 = '33333333-3333-3333-3333-333333333333';
const dashboard = (permissions) => ({
  success: true, org: { name: 'وزارة التجربة', seats: null }, permissions,
  kpis: { total: 1, joined_week: 0, active_week: 1, approved: 1, completed: 0, avg_progress: 20 }, funnel: { registered: 1, approved: 1 }, by_track: {}, by_via: {},
  participants: [{ id: 'p1', full_name: 'سارة الأحمد', status: 'enrolled', stage: 'التدريب', progress: 40 }],
  impact: null, outcomes: null, raters_pending: [], initiatives: [],
  export_cohorts: [{ cohort_id: C1, name: 'سفراء 2026' }, { cohort_id: '44444444-4444-4444-4444-444444444444', name: 'دفعة الربيع' }],
});
const reply = { success: true, groups: ['identity', 'levels'], withheld: ['final'], columns: [{ key: 'name', label: 'الاسم' }, { key: 'leadership_level', label: 'تمكين القائد: المستوى' }], rows: [['سارة الأحمد', 'غير متاح']] };

async function open(page, permissions) {
  const sent = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    sent.push(b);
    const r = { 'coord.me': ME, 'coord.dashboard': dashboard(permissions), 'coord.participants-export': reply }[b.action];
    await route.fulfill({ json: r ?? { success: true } });
  });
  await page.addInitScript(([k, t]) => localStorage.setItem(k, t), [SESSION, 'c'.repeat(40)]);
  await page.goto(APP + 'org');
  await expect(page.getByRole('heading', { name: 'وزارة التجربة' })).toBeVisible();
  return sent;
}

test('مشرف الجهة: مجموعاته بصلاحياته بلا نتائج ولا نهائية، وتضييق بالدفعة، والطلب إلى coord.participants-export', async ({ page }) => {
  const sent = await open(page, { list: true, scores: true, contact: false, export: true, activity: true });
  await page.getByRole('button', { name: 'تنزيل البيانات' }).click();
  const form = page.getByRole('region', { name: 'تنزيل بيانات المشاركين' });
  await expect(form.getByRole('checkbox', { name: /^القياس لكل بُعد/ })).toBeChecked();
  for (const g of [/^التواصل/, /^النتائج الكاملة/, /^النتيجة النهائية/]) await expect(form.getByRole('checkbox', { name: g })).toHaveCount(0);
  await form.getByRole('combobox', { name: /الدفعة/ }).selectOption(C1);
  const dl = page.waitForEvent('download');
  await form.getByRole('radio', { name: 'CSV' }).check();
  await form.getByRole('button', { name: 'نزّل' }).click();
  expect((await dl).suggestedFilename()).toBe('Organization.csv');
  const b = sent.find((x) => x.action === 'coord.participants-export');
  expect(b).toMatchObject({ scope: 'cohort', cohort_id: C1, groups: ['identity', 'levels', 'status'], format: 'csv' });
  await expect(form).toContainText('حُجب: النتيجة النهائية');
});

test('مشرف الجهة بلا صلاحية التصدير: لا زر تنزيل', async ({ page }) => {
  await open(page, { list: true, scores: false, contact: true, export: false, activity: false });
  await expect(page.getByRole('heading', { name: 'المشاركون' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'تنزيل البيانات' })).toHaveCount(0);
});
