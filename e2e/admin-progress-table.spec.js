// جدول التقدم الموحد (تصور جدول التقدم، المرحلة 1): يُفتح برابطه ومن البحث (Ctrl K)، يختار الدفعة ويعرض صفوفها من
// admin.progress-table، والعرض الجاهز يُطلب من الخادم ويُحفظ في الرابط، والتنزيل من النقطة نفسها بلا صفحات. الخلفية مُحاكاة.
// PROGRESS_SHOTS: مجلد تُحفظ فيه اللقطات بعرضي 1280 و390.
import { test, expect } from '@playwright/test';

const BASE = process.env.E2E_ADMIN_URL || 'http://localhost:4303/';
const SHOTS = process.env.PROGRESS_SHOTS || '';
test.use({ deviceScaleFactor: SHOTS ? 2 : 1 });
const TODAY = new Date('2026-12-13T09:00:00Z');

const R = (i, more = {}) => ({
  participant_id: `p${i}`, name: `قائد ${String(i).padStart(2, '0')}`, organization: i % 2 ? 'هيئة المثال' : 'وزارة المثال', track: i % 3 ? 'القائد التنفيذي' : null,
  state: i % 4 ? 'ontime' : 'late', progress: 20 + i, late: !(i % 4), days: i % 9, card_state: i % 3 ? 'approved' : 'waiting', doc_status: i % 5 ? 'draft' : 'submitted',
  doc_state: i % 5 ? 'draft' : 'submitted', doc_label: i % 5 ? 'مسودة' : 'قيد المراجعة', derived: true, readiness: 50 + i, readiness_shown: true,
  ready: i % 5 ? 50 + i >= 80 : null, readiness_reason: i % 5 && 50 + i < 80 ? `الجاهزية ${50 + i}% وتلزم 80%.` : null,
  completeness: { done: i % 10, total: 10, pct: (i % 10) * 10 }, fully_complete: false, last_active_at: '2026-12-10T08:00:00Z', ...more,
});
const ALL = Array.from({ length: 60 }, (_, i) => R(i + 1));
const cohorts = [{ id: 'c1', name: 'دفعة نوفمبر', is_default: false, status: 'running' }, { id: 'c0', name: 'الدفعة المفتوحة', is_default: true }];

async function setup(page, { width = 1280, phoneUi = false } = {}) {
  const calls = [];
  await page.setViewportSize({ width, height: width > 500 ? 900 : 844 });
  await page.clock.setFixedTime(TODAY);
  await page.route(/^https?:\/\/(?!localhost)(?!.*functions\/v1\/)/, (r) => r.abort());
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'admin.progress-table') {
      const hits = b.preset === 'late' ? ALL.filter((r) => r.state === 'late') : ALL;
      const from = b.cursor ? parseInt(b.cursor, 36) : 0;
      const rows = b.export ? hits.map((r) => ({ ...r, email: `${r.participant_id}@example.sa`, phone: null })) : hits.slice(from, from + 50);
      return route.fulfill({ json: { success: true, cohort: { id: 'c1', name: 'دفعة نوفمبر' }, rows, total: hits.length, members: 60, per: 50,
        next_cursor: !b.export && from + 50 < hits.length ? (from + 50).toString(36) : null, derived: !!b.export, counts: { card_ok_doc_not: 40, late: 15, ready_unsent: null, complete_waiting: null, idle: 0 } } });
    }
    if (b.action === 'admin.progress-readiness') {
      return route.fulfill({ json: { success: true, participant_id: b.participant_id, status: 'draft', readiness: 51, ready_min: 80,
        required: [{ key: 'readiness', title: 'ارفع الجاهزية إلى 80% (هي الآن 51%)', detail: null }], improve: [{ key: 'check:kpi', title: 'مؤشر بلا خط أساس', detail: null }] } });
    }
    const replies = { 'admin.orgs': { success: true, orgs: [], unassigned: {} }, 'admin.programs': { success: true, programs: [], cohorts }, 'admin.settings': { success: true, values: {} } };
    return route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate((on) => {
    localStorage.clear();
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't'.repeat(40), user: { name: 'مدير', email: 'a@x.sa', role_id: 'admin', totp_enabled: true, is_owner: on }, ts: Date.now() }));
    if (on) localStorage.setItem('mi_admin_mobile_ui:a@x.sa', 'on');
  }, phoneUi);
  return calls;
}
const shot = async (page, name) => { if (!SHOTS) return; await page.mouse.move(2, 2); await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); };
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

test('يفتح من البحث، ويعرض الدفعة بصفحات من 50، والعرض الجاهز في الرابط، والتنزيل من النقطة نفسها', async ({ page }) => {
  const calls = await setup(page);
  await page.goto(`${BASE}#/leaders/overview`);
  await page.reload();
  const pal = page.getByRole('dialog', { name: 'البحث الشامل' });
  await expect(async () => { await page.keyboard.press('Control+k'); await expect(pal).toBeVisible({ timeout: 1000 }); }).toPass();
  await pal.getByRole('combobox').fill('جدول التقدم');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/leaders\/progress/);
  const box = page.getByTestId('progress-table');
  await box.getByTestId('pt-cohort').selectOption('c1');
  await expect(page).toHaveURL(/cohort=c1/);
  await expect(box.locator('tbody tr')).toHaveCount(50);
  await expect(box.getByTestId('pt-count')).toHaveText('50 من 60');
  // السبب في التنزيل وحده، لا عمود له في الشاشة
  await expect(box.locator('thead')).not.toContainText('سبب عدم الجاهزية');
  await shot(page, 'progress-1280');
  await box.getByTestId('pt-more').click();
  await expect(box.locator('tbody tr')).toHaveCount(60);
  expect(calls.filter((b) => b.action === 'admin.progress-table').at(-1)).toMatchObject({ cohort_id: 'c1', cursor: '1e' });
  await box.getByTestId('pt-preset-late').click();
  await expect(page).toHaveURL(/preset=late/);
  await expect(box.locator('tbody tr')).toHaveCount(15);
  await shot(page, 'progress-1280-late');
  // الرابط يُشارك كما هو: يفتح الدفعة والعرض نفسيهما
  await page.reload();
  await expect(page.getByTestId('progress-table').locator('tbody tr')).toHaveCount(15);
  await page.getByTestId('pt-export').click();
  const dlg = page.getByRole('dialog', { name: 'تصدير Excel' });
  await expect(dlg).toContainText('البريد');
  await shot(page, 'progress-1280-export');
  const [download] = await Promise.all([page.waitForEvent('download'), dlg.locator('button[type="submit"]').click()]);
  expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
  expect(calls.filter((b) => b.action === 'admin.progress-table').at(-1)).toMatchObject({ cohort_id: 'c1', preset: 'late', export: true });
});

test('الهاتف: الجدول يتسع في عرض 390 بلا تمرير أفقي للصفحة', async ({ page }) => {
  await setup(page, { width: 390 });
  await page.goto(`${BASE}#/leaders/progress?cohort=c1`);
  await page.reload();
  await expect(page.getByTestId('progress-table').locator('tbody tr')).toHaveCount(50);
  expect(await noOverflow(page)).toBe(true);
  await shot(page, 'progress-390');
});

test('بند الشريط تحت «المبادرات»، وخلية الجاهزية تفتح فحوص العضو وحده بلوحة المفاتيح، على الحاسوب والهاتف', async ({ page }) => {
  for (const width of [1280, 390]) {
    const calls = await setup(page, { width });
    await page.goto(`${BASE}#/leaders/overview`);
    await page.reload();
    const nav = page.locator('nav').filter({ hasText: 'المبادرات' }).first();
    const item = nav.getByText('جدول التقدم الموحد', { exact: true });
    await expect(item).toHaveCount(1);
    if (width > 500) {
      // البند بعد «المبادرات» مباشرة في المجموعة نفسها
      const order = await nav.locator('a, button').allTextContents();
      const i = order.findIndex((t) => t.trim().startsWith('المبادرات'));
      expect(order[i + 1].trim()).toContain('جدول التقدم الموحد');
    }
    await item.click();
    await expect(page).toHaveURL(/#\/leaders\/progress/);
    const box = page.getByTestId('progress-table');
    await box.getByTestId('pt-cohort').selectOption('c1');
    await expect(box.locator('tbody tr')).toHaveCount(50);
    const toggle = box.getByTestId('pt-ready-toggle').first();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toBeFocused();
    const panel = box.getByTestId('pt-checks');
    await expect(panel).toHaveCount(1);
    await expect(panel).toContainText('ارفع الجاهزية إلى 80%');
    await expect(panel).toContainText('مؤشر بلا خط أساس');
    expect(calls.filter((b) => b.action === 'admin.progress-readiness')).toEqual([expect.objectContaining({ participant_id: 'p1' })]);
    expect(await noOverflow(page)).toBe(true);
    await shot(page, `progress-${width}-checks`);
    await page.keyboard.press('Space');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(box.getByTestId('pt-checks')).toHaveCount(0);
  }
});

test('تصميم الجدول على 1280: صف بسطر واحد، ورأس ثابت، والاسم ثابت، والتمرير داخل الحاوية، والملخص يصفي', async ({ page }) => {
  const calls = await setup(page);
  await page.goto(`${BASE}#/leaders/progress?cohort=c1`);
  await page.reload();
  const box = page.getByTestId('progress-table');
  await expect(box.locator('tbody tr')).toHaveCount(50);
  // صف بسطر واحد في المضغوط الافتراضي (حوالي 40) ولا يتجاوز 52 في المريح
  const h = async () => (await box.locator('tbody tr').nth(3).boundingBox()).height;
  expect(await h()).toBeLessThanOrEqual(44);
  await box.getByTestId('pt-density-comfy').click();
  expect(await h()).toBeLessThanOrEqual(52);
  await box.getByTestId('pt-density-compact').click();
  const css = await box.evaluate((el) => {
    const th = el.querySelector('thead th');
    const name = el.querySelector('tbody td.prg-c-name');
    const sc = el.querySelector('[data-testid="pt-scroll"]');
    return { th: getComputedStyle(th).position, name: getComputedStyle(name).position, scroll: getComputedStyle(sc).overflowX, wraps: [...el.querySelectorAll('tbody td')].some((td) => getComputedStyle(td).whiteSpace !== 'nowrap') };
  });
  expect(css).toEqual({ th: 'sticky', name: 'sticky', scroll: 'auto', wraps: false });
  // الرأس يبقى في مكانه بعد التمرير داخل الحاوية
  const sc = box.getByTestId('pt-scroll');
  const before = (await box.locator('thead th').first().boundingBox()).y;
  await sc.evaluate((el) => { el.scrollTop = 600; });
  expect(Math.abs((await box.locator('thead th').first().boundingBox()).y - before)).toBeLessThan(2);
  expect(await noOverflow(page)).toBe(true);
  // الملخص: النقر على عدد يطبق عرضه
  await box.getByTestId('pt-preset-late').click();
  await expect(page).toHaveURL(/preset=late/);
  await expect(box.locator('tbody tr')).toHaveCount(15);
  expect(calls.filter((b) => b.action === 'admin.progress-table').at(-1)).toMatchObject({ cohort_id: 'c1', preset: 'late' });
  // إخفاء عمود محفوظ بعد إعادة التحميل
  await box.getByTestId('pt-cols').click();
  await box.getByTestId('pt-col-org').uncheck();
  await expect(box.locator('th.prg-c-org')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('progress-table').locator('tbody tr')).toHaveCount(15);
  await expect(page.getByTestId('progress-table').locator('th.prg-c-org')).toHaveCount(0);
});

test('الهاتف بطبقة الهاتف: بطاقة لكل عضو بلا جدول، وبلا تمرير أفقي للصفحة', async ({ page }) => {
  await setup(page, { width: 390, phoneUi: true });
  await page.goto(`${BASE}#/leaders/progress?cohort=c1`);
  await page.reload();
  const box = page.getByTestId('progress-table');
  await expect(box.getByTestId('pt-card')).toHaveCount(50);
  await expect(box.locator('table')).toHaveCount(0);
  await expect(box.getByTestId('pt-card').first()).toContainText('حالة البطاقة');
  expect(await noOverflow(page)).toBe(true);
});
