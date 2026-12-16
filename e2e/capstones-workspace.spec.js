// مساحة عمل المبادرة على الحاسوب (تصور صفحة المبادرة، المرحلة هـ): ثلاث مناطق في 1440 (القائمة المضغوطة، المبادرة، قارئ الفصل)،
// والقائمة شريط يُفتح لوحًا في 1100، وJ/K بين المبادرات، وEsc يغلق القارئ، والمبادرة والفصل في الرابط مع الرجوع والتقدم. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const ADMIN = 'http://localhost:4303/';
const IDS = Array.from({ length: 6 }, (_, i) => `p0${i + 1}`);
const row = (id) => ({ participant_id: id, full_name: `قائد ${id}`, initiative: `مبادرة ${id}`, status: 'submitted', initiative_stage: 'submitted', organization: 'جهة التجربة' });
const T0 = '2026-12-01T10:00:00Z';
const secs = [
  { id: 'm-problem', sub_id: 's-problem', key: 'problem', title: 'المشكلة', icon: '◆', dimension: 'milestone', complete: true, missing: 0, status: 'submitted', updated_at: T0, submitted_at: T0 },
  { id: 'm-wbs', sub_id: 's-wbs', key: 'wbs', title: 'هيكل تجزئة العمل', icon: '◆', dimension: 'milestone', complete: true, missing: 0, status: 'submitted', updated_at: T0, submitted_at: T0 },
];
const field = (key, label, value) => ({ key, label, type: 'text', value });
const detail = (id) => ({ success: true, readiness: 60, checks: [], leader: null, max_revisions: 1, sections: secs, changes: null, rubric: [],
  doc: { meta: { initiative: `مبادرة ${id}`, participant: { name: `قائد ${id}` }, org: { name: 'جهة التجربة' }, scope_title: 'مشروع', track: { title: 'مسار' } },
    sections: [{ key: 'problem', title: 'المشكلة', fields: [field('what', 'ما المشكلة', 'طوابير طويلة')] }, { key: 'wbs', title: 'هيكل تجزئة العمل', fields: [field('scope', 'النطاق', 'نطاق العمل')] }] },
  capstone: { status: 'submitted', revisions: 0 } });

async function boot(page, { width = 1440, hash = '#/leaders/capstones?view=submitted' } = {}) {
  await page.setViewportSize({ width, height: 900 });
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    let reply = { success: true };
    if (b.action === 'admin.orgs') reply = { success: true, orgs: [], unassigned: {} };
    else if (b.action === 'admin.capstones') {
      const rows = IDS.map(row);
      reply = { success: true, rows, capstones: rows, total: IDS.length, page: 1, per: 50, pages: 1, counts: { stages: { submitted: IDS.length }, flags: {} }, facets: {}, ...(b.ids ? { ids: IDS, ids_truncated: false } : {}) };
    } else if (b.action === 'admin.capstone') reply = detail(b.participant_id);
    await route.fulfill({ json: reply });
  });
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.evaluate((h) => { location.hash = h; }, hash);
}
const title = (page, id) => expect(page.getByRole('heading', { name: `مبادرة ${id}`, level: 2 })).toBeVisible();

test('1440: ثلاث مناطق بمعالمها، والصف المفتوح محدد، والقارئ في المنطقة الثالثة', async ({ page }) => {
  await boot(page);
  await page.locator('tr[data-row="p02"]').click();
  await title(page, 'p02');
  const ws = page.getByTestId('cap-ws');
  await expect(ws).toHaveAttribute('data-mode', 'three');
  await expect(page.getByRole('navigation', { name: 'قائمة المبادرات' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'المبادرة المفتوحة' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'قارئ الفصل' })).toContainText('اختر فصلًا');
  await expect(page.locator('[data-ws-row="p02"]')).toHaveAttribute('aria-current', 'page');
  await page.locator('.cps-secs li[data-chapter="wbs"]').getByTestId('chapter-read').click();
  await expect(page.getByTestId('ws-reader').getByTestId('chapter-reader')).toHaveAttribute('data-reading', 'wbs');
  await expect(page).toHaveURL(/ch=wbs/);
  // المناطق الثلاث متجاورة: القائمة يمينًا والقارئ يسارًا
  const [a, b, c] = await Promise.all(['ws-list', 'ws-main', 'ws-reader'].map((t) => page.getByTestId(t).boundingBox()));
  expect(a.x).toBeGreaterThan(b.x);
  expect(b.x).toBeGreaterThan(c.x);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  // الفتح من القائمة المضغوطة
  await page.locator('[data-ws-row="p04"]').click();
  await title(page, 'p04');
  await expect(page.locator('[data-ws-row="p04"]')).toHaveAttribute('aria-current', 'page');
});

test('1100: القائمة شريط يُفتح لوحًا ويُغلق بـEsc', async ({ page }) => {
  await boot(page, { width: 1100, hash: '#/leaders/capstones/p03?ctx=view%3Dsubmitted' });
  await title(page, 'p03');
  await expect(page.getByTestId('cap-ws')).toHaveAttribute('data-mode', 'rail');
  await expect(page.locator('[data-ws-row="p03"]')).toBeHidden();
  const t = page.getByTestId('ws-list-toggle');
  await t.click();
  await expect(t).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('[data-ws-row="p03"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(t).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('[data-ws-row="p03"]')).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

test('J/K بين المبادرات، وEsc يغلق القارئ، والرابط العميق يفتح المبادرة والفصل والرجوع يعيد', async ({ page }) => {
  await boot(page, { hash: '#/leaders/capstones/p03?ctx=view%3Dsubmitted&ch=problem' });
  await title(page, 'p03');
  const reader = page.getByTestId('ws-reader').getByTestId('chapter-reader');
  await expect(reader).toHaveAttribute('data-reading', 'problem');
  await page.keyboard.press('Escape');
  await expect(reader).toHaveCount(0);
  await expect(page).not.toHaveURL(/ch=/);
  await page.goBack();
  await expect(page.getByTestId('chapter-reader')).toHaveAttribute('data-reading', 'problem');
  await page.keyboard.press('Escape');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('j');
  await title(page, 'p04');
  await expect(page.locator('[data-ws-row="p04"]')).toHaveAttribute('aria-current', 'page');
  await page.keyboard.press('k');
  await title(page, 'p03');
});

test('التنقل بين الفصول في القارئ لا يراكم التاريخ: رجوع واحد يغلق القارئ', async ({ page }) => {
  await boot(page, { hash: '#/leaders/capstones/p03?ctx=view%3Dsubmitted' });
  await title(page, 'p03');
  await page.locator('.cps-secs li[data-chapter="problem"] [data-testid="chapter-read"]').click();
  const reader = page.getByTestId('ws-reader').getByTestId('chapter-reader');
  await expect(reader).toHaveAttribute('data-reading', 'problem');
  await reader.getByTestId('reader-next').click();
  await expect(reader).toHaveAttribute('data-reading', 'wbs');
  await expect(page).toHaveURL(/ch=wbs/);
  await page.goBack();
  await expect(page.getByTestId('chapter-reader')).toHaveCount(0);
  await expect(page).not.toHaveURL(/ch=/);
  await title(page, 'p03');
});

test('الرابط العميق يركّب القارئ مرة واحدة في منطقته، لا في موضعه ثم ينقله', async ({ page }) => {
  await page.addInitScript(() => {
    window.__inline = 0;
    new MutationObserver(() => { if (document.querySelector('.xsp-body [data-testid="chapter-reader"]')) window.__inline += 1; })
      .observe(document, { subtree: true, childList: true });
  });
  await boot(page, { hash: '#/leaders/capstones/p03?ctx=view%3Dsubmitted&ch=problem' });
  await title(page, 'p03');
  await expect(page.getByTestId('ws-reader').getByTestId('chapter-reader')).toHaveAttribute('data-reading', 'problem');
  await expect.poll(() => page.evaluate(() => window.__inline)).toBe(0);
});
