// الجداول العريضة على الحاسوب (قرار المالك 2026-12-17): الجدول يتمرر داخل بطاقته فلا يفيض خارجها، وعمود المبادرة
// والعمود الأخير ثابتان في التمرير، وعمود «التقدم» يجمع المحاور، والجسم الأعرض لقوائم البيانات وحدها (WIDE_TABS). الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const ADMIN = 'http://localhost:4303/';
const SHOTS = process.env.WIDE_SHOTS;
const row = (i) => ({
  participant_id: `p${i}`, full_name: `القائد التجريبي صاحب الاسم الطويل ${i}`, organization: 'الهيئة الوطنية التجريبية للتحول والتطوير المؤسسي',
  scope: 'project', status: 'submitted', initiative_stage: 'submitted', initiative: `مبادرة تطوير منظومة الخدمات الرقمية الموحدة رقم ${i}`,
  readiness: 94, completeness: { done: 12, total: 12 }, score: 81, submitted_at: '2026-11-20T09:00:00Z',
  reviewer: { state: 'assigned', name: 'المستشار صاحب الاسم الطويل جدًا' }, waited_days: 3,
});
const STAGES = { not_started: 0, card: 0, chapters: 0, submitted: 8, returned: 0, accepted: 0, sponsor: 0, approved: 0 };
const person = (i) => ({ id: `u${i}`, full_name: `مشارك ${i}`, email: `u${i}@x.sa`, organization_id: 'o1', organization_name: 'وزارة التجربة', status: 'enrolled', placements: [], created_at: '2026-10-01' });

async function setup(page, hash) {
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = {
      'admin.orgs': { success: true, orgs: [{ id: 'o1', name: 'وزارة التجربة' }], unassigned: { total: 0, typed: [] } },
      'admin.capstones': { success: true, total: 8, page: 1, per: 50, ready_enabled: true, counts: { stages: STAGES, flags: { no_reviewer: 0, sponsor_expired: 0 } },
        facets: { orgs: [], cohorts: [], reviewers: [] }, rows: Array.from({ length: 8 }, (_, i) => row(i + 1)) },
      'admin.participants': { success: true, cohorts: [], participants: Array.from({ length: 12 }, (_, i) => person(i + 1)) },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(ADMIN);
  await page.evaluate((h) => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() }));
    window.location.hash = h;
  }, hash);
  await page.reload();
}
const box = (loc) => loc.evaluate((el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right }; });

test.describe('الحاسوب', () => {
  test.use({ deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'Asia/Riyadh', locale: 'ar-SA' });

  for (const w of [1440, 1920]) {
    test(`جدول المبادرات داخل بطاقته عند ${w}، وعمود «التقدم» واحد، والجسم أعرض`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 900 });
      await setup(page, '#/leaders/capstones?view=submitted');
      const table = page.locator('table.cps-table');
      await expect(table.locator('tr[data-row="p1"]')).toBeVisible();
      await expect(page.locator('.dash-body')).toHaveClass(/\bwide\b/);
      const card = table.locator('xpath=ancestor::section[contains(@class,"la-card")]');
      const wrap = table.locator('xpath=..');
      const c = await box(card); const s = await box(wrap);
      expect(s.l).toBeGreaterThanOrEqual(c.l - 0.5);
      expect(s.r).toBeLessThanOrEqual(c.r + 0.5);
      await expect(table.locator('thead th', { hasText: 'التقدم' })).toHaveCount(1);
      await expect(table.locator('thead th', { hasText: 'جاهزية التقديم' })).toHaveCount(0);
      await expect(table.locator('tr[data-row="p1"] td[data-col="progress"]')).toContainText('94٪');
      await expect(table.locator('tr[data-row="p1"] td[data-col="progress"]')).toContainText('12 من 12');
      await expect(table.locator('tr[data-row="p1"] td[data-col="progress"] .cps-prog-bar')).toHaveCount(1);
      // التاريخ في سطر واحد
      const at = table.locator('tr[data-row="p1"] td[data-col="at"]');
      expect(await at.evaluate((el) => getComputedStyle(el).whiteSpace)).toBe('nowrap');
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/wide-capstones-${w}.png`, fullPage: true });
    });
  }

  test('عمودا المبادرة والوثيقة ثابتان بعد التمرير الأفقي', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await setup(page, '#/leaders/capstones?view=submitted');
    const table = page.locator('table.cps-table');
    await expect(table.locator('tr[data-row="p1"]')).toBeVisible();
    const wrap = table.locator('xpath=..');
    const overflow = await wrap.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeGreaterThan(0);
    await wrap.evaluate((el) => { el.scrollLeft = -el.scrollWidth; });
    await wrap.evaluate((el) => { el.scrollLeft = el.scrollLeft === 0 ? el.scrollWidth : el.scrollLeft; });
    const s = await box(wrap);
    for (const col of ['name', 'doc']) {
      const b = await box(table.locator(`tr[data-row="p1"] td[data-col="${col}"]`));
      expect(b.l).toBeGreaterThanOrEqual(s.l - 1);
      expect(b.r).toBeLessThanOrEqual(s.r + 1);
    }
    await expect(table.locator('tr[data-row="p1"] td[data-col="name"]')).toBeVisible();
  });

  test('قائمة التحميل خارج حاوية التمرير، ولا تحجز مساحة فوق ما تحت الجدول، والقائد والجهة سطران على الأكثر', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setup(page, '#/leaders/capstones?view=submitted');
    const table = page.locator('table.cps-table');
    await expect(table.locator('tr[data-row="p1"]')).toBeVisible();
    for (const col of ['lead', 'org']) {
      const h = await table.locator(`tr[data-row="p1"] td[data-col="${col}"]`).evaluate((el) => {
        const r = document.createRange(); r.selectNodeContents(el);
        return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size;
      });
      expect(h).toBeLessThanOrEqual(2);
    }
    const wrap = table.locator('xpath=..');
    const before = await wrap.evaluate((el) => getComputedStyle(el).paddingBottom);
    await table.locator('tr[data-row="p8"] [data-testid="row-pdf"]').click();
    const menu = page.getByTestId('row-dl-menu');
    await expect(menu).toBeVisible();
    expect(await menu.evaluate((el) => el.closest('.la-tscroll') === null && getComputedStyle(el).position === 'fixed')).toBe(true);
    const m = await menu.evaluate((el) => { const r = el.getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right }; });
    expect(m.t).toBeGreaterThanOrEqual(0); expect(m.b).toBeLessThanOrEqual(900); expect(m.l).toBeGreaterThanOrEqual(0); expect(m.r).toBeLessThanOrEqual(1440);
    expect(await wrap.evaluate((el) => getComputedStyle(el).paddingBottom)).toBe(before);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    // Tab داخل القائمة: تُغلق ويعود التركيز إلى زرها فيمضي Tab إلى ما يليه في الصفحة، لا إلى آخرها خلف القائمة الملحقة بـbody
    await table.locator('tr[data-row="p8"] [data-testid="row-pdf"]').click();
    await expect(menu).toBeVisible();
    await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('[data-testid="row-dl-menu"]'))).toBe(true);
    await page.keyboard.press('Tab');
    await expect(menu).toHaveCount(0);
    // التالي بعد زر «تحميل» في ترتيب الصفحة، لا body ولا ما بعد القائمة الملحقة بآخرها
    await expect.poll(() => page.evaluate(() => {
      const t = document.querySelector('tr[data-row="p8"] [data-testid="row-pdf"]');
      const a = document.activeElement;
      return !!a && a !== document.body && !!(t.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING) && !!a.closest('#root');
    })).toBe(true);
  });

  test('الجسم الأعرض لقوائم البيانات وحدها، وصفحة القراءة بعرضها', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 900 });
    await setup(page, '#/leaders/participants');
    await expect(page.locator('.dash-body')).toHaveClass(/\bwide\b/);
    if (SHOTS) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await expect(page.getByText('مشارك 1', { exact: true }).first()).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/wide-participants-1440.png`, fullPage: true });
      await page.setViewportSize({ width: 1920, height: 900 });
    }
    await page.evaluate(() => { window.location.hash = '#/leaders/handbook'; });
    await expect(page.locator('.dash-body')).not.toHaveClass(/\bwide\b/);
    expect(await page.locator('.dash-body').evaluate((el) => el.getBoundingClientRect().width)).toBeLessThanOrEqual(1360);
    await page.evaluate(() => { window.location.hash = '#/leaders/capstones/p1'; });
    await expect(page.locator('.dash-body')).not.toHaveClass(/\bwide\b/);
  });
});
