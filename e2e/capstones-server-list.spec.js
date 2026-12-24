// قائمة المبادرات على الخادم (تصور صفحة المبادرات، المرحلة 1أ): الفلاتر والصفحة في الرابط تبقى بعد إعادة التحميل وتصل الخادم،
// و«تنزيل كل النتائج» يطلب admin.capstones-export بالفلاتر نفسها، وفلتر «مرحلة المبادرة» في قائمة المشاركين. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const ADMIN = 'http://localhost:4303/';
const STAGES = { not_started: 5, card: 2, chapters: 3, submitted: 4, returned: 1, accepted: 2, sponsor: 0, approved: 120 };
const listReply = (b) => ({
  success: true, total: 120, page: b.page || 1, per: b.per || 50, counts: { stages: STAGES, flags: { no_reviewer: 1, sponsor_expired: 0 } },
  facets: { orgs: [{ id: 'o1', name: 'وزارة التجربة', n: 120 }], cohorts: [], reviewers: [] },
  rows: [{ participant_id: `p${b.page || 1}`, full_name: `قائد ${b.page || 1}`, organization: 'وزارة التجربة', status: 'approved', initiative_stage: 'approved', initiative: `مبادرة الصفحة ${b.page || 1}`, approved_at: '2026-11-20' }],
});
const person = (id, name, stage) => ({ id, full_name: name, email: `${id}@x.sa`, organization_id: 'o1', organization_name: 'وزارة التجربة', status: 'enrolled', placements: [], created_at: '2026-10-01', initiative_stage: stage });

async function setup(page, hash, extra = {}) {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.orgs': { success: true, orgs: [{ id: 'o1', name: 'وزارة التجربة' }], unassigned: { total: 0, typed: [] } },
      'admin.capstones': { ...listReply(b), ...extra },
      'admin.capstones-export': { success: true, rows: [listReply({ page: 1 }).rows[0]], total: 120, truncated: false, cap: 2000 },
      'admin.participants': { success: true, cohorts: [], participants: [person('p1', 'سارة', 'submitted'), person('p2', 'خالد', 'not_started'), person('p3', 'منى', 'submitted')] },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(ADMIN);
  await page.evaluate((h) => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() }));
    window.location.hash = h;
  }, hash);
  await page.reload();
  return calls;
}
const lists = (calls) => calls.filter((c) => c.action === 'admin.capstones');

test('العرض والصفحة في الرابط يصلان الخادم ويبقيان بعد إعادة التحميل، والتالي يطلب الصفحة التالية', async ({ page }) => {
  const calls = await setup(page, '#/leaders/capstones?view=approved&page=2');
  await expect(page.locator('tr[data-row="p2"]')).toBeVisible();
  expect(lists(calls)[0]).toMatchObject({ stage: 'approved', page: 2, per: 50 });
  await expect(page.getByTestId('pager')).toContainText('صفحة 2 من 3');
  // المرحلة من «مراحل المبادرات» وحدها (توحيد الفلاتر، الخطوة 1)
  await expect(page.locator('.cps-board-step[aria-pressed="true"]')).toContainText('120');
  await page.reload();
  await expect(page.locator('tr[data-row="p2"]')).toBeVisible();
  expect(lists(calls).at(-1)).toMatchObject({ stage: 'approved', page: 2 });
  await page.getByTestId('pager').getByRole('button', { name: 'التالي' }).click();
  await expect(page.locator('tr[data-row="p3"]')).toBeVisible();
  expect(lists(calls).at(-1)).toMatchObject({ stage: 'approved', page: 3 });
  await expect.poll(() => page.evaluate(() => window.location.hash)).toContain('page=3');
});

test('«تنزيل كل النتائج» يطلب admin.capstones-export بالفلاتر نفسها بلا صفحة', async ({ page }) => {
  const calls = await setup(page, '#/leaders/capstones?view=approved');
  const btn = page.getByTestId('export-all');
  await expect(btn).toHaveText('تنزيل كل النتائج (120)');
  await btn.click();
  await expect(page.getByRole('dialog', { name: 'تصدير Excel' })).toBeVisible();
  const ex = calls.find((c) => c.action === 'admin.capstones-export');
  expect(ex).toMatchObject({ stage: 'approved' });
  expect(ex.page).toBeUndefined();
});

test('قائمة المشاركين: فلتر «مرحلة المبادرة» من مفتاح الخادم', async ({ page }) => {
  await setup(page, '#/leaders/participants?stage=submitted');
  // الحقل بعد الثلاثة الظاهرة، خلف «+ فلاتر»
  await page.locator('.flt-more').first().click();
  await expect(page.locator('.flt-near').getByLabel('مرحلة المبادرة')).toHaveValue('submitted');
  await expect(page.getByText('سارة')).toBeVisible();
  await expect(page.getByText('منى')).toBeVisible();
  await expect(page.getByText('خالد')).toHaveCount(0);
});

test('الجاهزية (المرحلة 1ب): مخفية قبل التعبئة، وبعدها فلتر وترتيب يصلان الخادم من الرابط', async ({ page }) => {
  let calls = await setup(page, '#/leaders/capstones?view=approved', { ready_enabled: false });
  await expect(page.locator('tr[data-row="p1"]')).toBeVisible();
  await page.locator('.flt-more').first().click().catch(() => {});
  await expect(page.getByLabel('الجاهزية', { exact: true })).toHaveCount(0);
  await expect(page.locator('th', { hasText: 'جاهزية التقديم' }).getByRole('button')).toHaveCount(0);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  calls = await setup(page, '#/leaders/capstones?view=approved&ready=80p&sort=-ready', { ready_enabled: true });
  await expect(page.locator('tr[data-row="p1"]')).toBeVisible();
  expect(lists(calls).at(-1)).toMatchObject({ stage: 'approved', ready: '80p', sort: '-ready' });
  await page.locator('.flt-more').first().click().catch(() => {});
  await expect(page.getByLabel('الجاهزية', { exact: true })).toHaveValue('80p');
  await page.reload();
  await expect(page.locator('tr[data-row="p1"]')).toBeVisible();
  expect(lists(calls).at(-1)).toMatchObject({ ready: '80p', sort: '-ready' });
});
