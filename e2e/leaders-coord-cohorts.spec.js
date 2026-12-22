// دفعات الجهة في بوابتها (تصور لوحة الإدارة 2026-12-14، المرحلة 5، ثم مراحل O1 وO2): نتائج كل دفعة بأرقام coord.scorecard كما هي في
// «الأثر والتقارير»، ومن توقف في قائمة واحدة في «اليوم»، والتذكير الواحد بدفعة الصفحة والسبب بعد تأكيد، وسطر يشرح حين توقفه الإدارة
import { test, expect } from '@playwright/test';
import { orgMe } from './org-fixture.js';

async function open(page, { remind = { enabled: true, left: 60 }, url = '/org' } = {}) {
  const calls = [];
  const me = orgMe();
  me.preload.scorecard.remind = remind;
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const r = { 'coord.me': me, 'coord.scorecard': me.preload.scorecard, 'coord.remind-stuck': { success: true, matched: 2, sent: 1, skipped: { recent: 1 }, left: 59 } }[b.action];
    return route.fulfill({ json: r || { success: true } });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_coord_session', 'c'.repeat(40)));
  await page.goto(`http://localhost:4304${url}`);
  return calls;
}

test('مسؤول الجهة: صف لكل دفعة، ومتوقفوها من عدّ القائمة نفسها، وزرهم يفتح القائمة بدفعتهم', async ({ page }) => {
  await open(page, { url: '/org?view=impact' });
  const sec = page.getByTestId('coord-cohorts');
  await expect(sec.getByTestId('cc-cohort')).toHaveCount(2);
  await expect(sec.getByTestId('cc-stuck-n')).toHaveText(['4', '1']);
  await expect(sec.locator('[data-cohort="c1"] [data-k="completion"]')).toContainText('71٪');
  await sec.locator('[data-cohort="c1"]').getByRole('button', { name: /المتوقفون/ }).click();
  await expect(page).toHaveURL(/\/org\?cohort=c1$/);
  await expect(page.getByTestId('cc-stuck-total')).toHaveText('4');
  await expect(page.getByTestId('org-kpi-stuck')).toHaveText('4');
  await expect(page.locator('#op-stuck-h')).toBeFocused();
});

test('التذكير الواحد: بدفعة الصفحة والسبب بعد تأكيد، والنتيجة في مكانها', async ({ page }) => {
  const calls = await open(page, { url: '/org?cohort=c1' });
  const sec = page.getByTestId('org-stuck');
  await sec.getByTestId('cc-reason-pick').selectOption('profile');
  await expect(sec.getByTestId('cc-stuck-row')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'ذكّرهم' })).toHaveCount(1);
  await sec.getByTestId('cc-remind').click();
  await expect(sec.getByTestId('cc-confirm')).toContainText('دفعة الخريف · لم يكمل ملفه');
  expect(calls.some((c) => c.action === 'coord.remind-stuck')).toBe(false);
  await sec.getByTestId('cc-send').click();
  await expect(sec.getByTestId('cc-remind-done')).toContainText('أُرسل تذكير واحد باسم جهتك، وتُخطّي 1');
  await expect(sec.getByTestId('cc-remind-done')).toBeFocused();
  const sent = calls.find((c) => c.action === 'coord.remind-stuck');
  expect(sent).toMatchObject({ cohort_id: 'c1', reason: 'profile' });
  expect(sent.participant_ids).toBeUndefined();
});

test('أوقفت الإدارة التذكير فلا زر وسطر يشرح، والصفحة بلا تمرير أفقي على الجوال', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, { remind: { enabled: false, left: 0 } });
  await expect(page.getByTestId('cc-remind-off')).toBeVisible();
  await expect(page.getByTestId('cc-remind')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});
