// جدول التقدم الموحد (تصور جدول التقدم، المرحلة 1): يُفتح برابطه ومن البحث (Ctrl K)، يختار الدفعة ويعرض صفوفها من
// admin.progress-table، والعرض الجاهز يُطلب من الخادم ويُحفظ في الرابط، والتنزيل من النقطة نفسها بلا صفحات. الخلفية مُحاكاة.
// PROGRESS_SHOTS: مجلد تُحفظ فيه اللقطات بعرضي 1280 و390.
import { test, expect } from '@playwright/test';
import { openLaNav } from './support/la-nav.js';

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
const cohorts = [{ id: 'c1', name: 'دفعة نوفمبر', is_default: false, status: 'running', members: 60 }, { id: 'c0', name: 'الدفعة المفتوحة', is_default: true }];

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
      const hits = b.preset === 'late' ? ALL.filter((r) => r.state === 'late') : b.preset === 'card_ok' ? ALL.filter((r) => r.card_state === 'approved') : ALL;
      const from = b.cursor ? parseInt(b.cursor, 36) : 0;
      const rows = b.export ? hits.map((r) => ({ ...r, email: `${r.participant_id}@example.sa`, phone: null })) : hits.slice(from, from + 50);
      return route.fulfill({ json: { success: true, cohort: { id: 'c1', name: 'دفعة نوفمبر' }, rows, total: hits.length, members: 60, per: 50,
        next_cursor: !b.export && from + 50 < hits.length ? (from + 50).toString(36) : null, derived: !!b.export, counts: { card_ok: 40, doc_ok: 12, card_ok_doc_not: 28, late: 15, ready_unsent: null, complete_waiting: null, idle: 0 } } });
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
    if (!on) localStorage.setItem('mi_admin_mobile_ui:a@x.sa', 'off');
  }, phoneUi);
  return calls;
}
const shot = async (page, name) => { if (!SHOTS) return; await page.mouse.move(2, 2); await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); };
const pickCohort = (box) => box.getByTestId('pt-pick').getByRole('button', { name: /^دفعة نوفمبر/ }).click();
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
  await pickCohort(box);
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

test('البند في «المتابعة» بعد «مواضع التعثر»، وخلية الجاهزية تفتح فحوص العضو وحده بلوحة المفاتيح، على الحاسوب والهاتف', async ({ page }) => {
  for (const width of [1280, 390]) {
    const calls = await setup(page, { width });
    await page.goto(`${BASE}#/leaders/overview`);
    await page.reload();
    // البند بعد «مواضع التعثر» مباشرة في المجموعة نفسها، في «كل الأقسام» على الحاسوب والهاتف
    const follow = (await openLaNav(page)).getByRole('region', { name: 'المتابعة' });
    await expect(follow.getByRole('button')).toHaveText([/^مواضع التعثر/, /^تقدم الدفعات/, /^الشهادات/]);
    await follow.getByRole('button', { name: 'تقدم الدفعات' }).click();
    await expect(page).toHaveURL(/#\/leaders\/progress/);
    const box = page.getByTestId('progress-table');
    await pickCohort(box);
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

test('تصميم الجدول: صف بسطرين، ورأس ثابت مع تمرير الصفحة، وبلا تمرير أفقي بأي عرض، والعروض تصفي', async ({ page }) => {
  const calls = await setup(page);
  await page.goto(`${BASE}#/leaders/progress?cohort=c1`);
  await page.reload();
  const box = page.getByTestId('progress-table');
  await expect(box.locator('tbody tr')).toHaveCount(50);
  // العضو الثالث بلا مسار: جهة تحت الاسم وسطران في كل خلية. المضغوط الافتراضي أقصر من المريح
  const h = async () => (await box.locator('tbody tr').nth(2).boundingBox()).height;
  const tight = await h();
  expect(tight).toBeLessThanOrEqual(74);
  await box.getByTestId('pt-density-comfy').click();
  await expect.poll(h).toBeGreaterThan(tight);
  expect(await h()).toBeLessThanOrEqual(86);
  await box.getByTestId('pt-density-compact').click();
  await expect.poll(h).toBe(tight);
  // الجدول كله داخل عرضه عند كل عرض مكتب، ولا كلمة تخرج من خليتها
  for (const width of [1440, 1280, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => noOverflow(page)).toBe(true);
    const out = () => box.evaluate((el) => {
      const sc = el.querySelector('[data-testid="pt-scroll"]').getBoundingClientRect();
      const inner = [...el.querySelectorAll('.prt-table th, .prt-table td')].filter((c) => { const b = c.getBoundingClientRect(); return b.left < sc.left - 1 || b.right > sc.right + 1 || c.scrollWidth > c.clientWidth + 1; });
      return inner.map((c) => c.textContent).slice(0, 3);
    });
    await expect.poll(out, `عند ${width}`).toEqual([]);
    // العروض الثمانية سطر واحد، فلا ينزل آخرها وحده
    await expect.poll(async () => (await box.getByTestId('pt-summary').boundingBox()).height, `عند ${width}`).toBeLessThanOrEqual(60);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  // الرأس يلتصق بأعلى الشاشة حين تُمرر الصفحة
  const th = box.locator('thead th').first();
  await box.locator('tbody tr').nth(30).scrollIntoViewIfNeeded();
  await expect.poll(async () => Math.round((await th.boundingBox()).y)).toBeLessThanOrEqual(1);
  expect((await th.boundingBox()).y).toBeGreaterThanOrEqual(-1);
  await page.evaluate(() => window.scrollTo(0, 0));
  // خلية الاسم كلها تفتح ملف صاحبها هو، وما سواها من السطر لا يفتح شيئًا
  const hit = () => box.locator('tbody tr').nth(2).evaluate((tr) => [...tr.children].map((td) => { const b = td.getBoundingClientRect(); return document.elementFromPoint(b.left + b.width / 2, b.bottom - 6)?.closest('[data-pid]')?.dataset.pid || ''; }));
  await expect.poll(hit).toEqual(['p3', '', '', '', '', '']);
  // العروض: النقر على عدد يطبق عرضه
  await box.getByTestId('pt-preset-late').click();
  await expect(page).toHaveURL(/preset=late/);
  await expect(box.locator('tbody tr')).toHaveCount(15);
  expect(calls.filter((b) => b.action === 'admin.progress-table').at(-1)).toMatchObject({ cohort_id: 'c1', preset: 'late' });
  // إخفاء حقل محفوظ بعد إعادة التحميل، وEscape يغلق القائمة ويعيد التركيز إلى زرها
  await expect(box.locator('tbody')).toContainText('وزارة المثال');
  await box.getByTestId('pt-cols').click();
  await expect(box.getByTestId('pt-col-org')).toBeFocused();
  await box.getByTestId('pt-col-org').uncheck();
  await box.getByTestId('pt-col-seen').uncheck();
  await expect(box.locator('tbody')).not.toContainText('وزارة المثال');
  await expect(box.locator('th.prt-c-seen')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(box.getByTestId('pt-cols')).toBeFocused();
  await page.reload();
  await expect(page.getByTestId('progress-table').locator('tbody tr')).toHaveCount(15);
  await expect(page.getByTestId('progress-table').locator('tbody')).not.toContainText('وزارة المثال');
  await expect(page.getByTestId('progress-table').locator('th.prt-c-seen')).toHaveCount(0);
});

test('المشهد: الأعمدة تجمع عدة أعضاء في الدفعة الكبيرة ويُقال ذلك، و«اعرض المتأخرين» يفتح عرضهم، والدفعة تُبدل من مكانها', async ({ page }) => {
  await setup(page);
  await page.goto(`${BASE}#/leaders/progress?cohort=c1`);
  await page.reload();
  const box = page.getByTestId('progress-table');
  const fig = box.getByTestId('pt-fig');
  await expect(fig.getByRole('listitem')).toHaveText([/20\s*لم تُعتمد بطاقتهم/, /28\s*اعتُمدت بطاقتهم وحدها/, /12\s*اعتُمدت وثيقتهم/]);
  await expect(fig).toContainText('كل عمود حتى 5 أعضاء');
  // أصغر عمود جزئي ما زال مرئيًا
  const thin = await fig.locator('i').evaluateAll((els) => Math.min(...els.map((e) => e.getBoundingClientRect().width)));
  expect(thin).toBeGreaterThanOrEqual(3);
  await box.getByTestId('pt-late').click();
  await expect(page).toHaveURL(/preset=late/);
  await expect(box.getByTestId('pt-preset-late')).toBeFocused();
  await expect(box.getByTestId('pt-late')).toHaveCount(0);
  await box.getByTestId('pt-cohort').selectOption('');
  await expect(box.getByTestId('pt-pick')).toBeVisible();
  await expect(page).not.toHaveURL(/cohort=/);
});

test('الهاتف بطبقة الهاتف: سطر لكل عضو بلا جدول، وبلا تمرير أفقي للصفحة', async ({ page }) => {
  await setup(page, { width: 390, phoneUi: true });
  await page.goto(`${BASE}#/leaders/progress?cohort=c1`);
  await page.reload();
  const box = page.getByTestId('progress-table');
  await expect(box.getByTestId('pt-card')).toHaveCount(50);
  await expect(box.locator('table')).toHaveCount(0);
  await expect(box.getByTestId('pt-card').first()).toContainText('البطاقة معتمدة');
  expect(await noOverflow(page)).toBe(true);
});

test('الملخص: «بطاقة معتمدة» و«وثيقة معتمدة» بعددي الخادم، والنقر يطبق العرض', async ({ page }) => {
  const calls = await setup(page);
  await page.goto(`${BASE}#/leaders/progress?cohort=c1`);
  await page.reload();
  const box = page.getByTestId('progress-table');
  await expect(box.getByTestId('pt-preset-card_ok')).toContainText('40');
  await expect(box.getByTestId('pt-preset-card_ok')).toContainText('بطاقة معتمدة');
  await expect(box.getByTestId('pt-preset-doc_ok')).toContainText('12');
  await expect(box.getByTestId('pt-preset-doc_ok')).toContainText('وثيقة معتمدة');
  await box.getByTestId('pt-preset-card_ok').click();
  await expect(page).toHaveURL(/preset=card_ok/);
  await expect(box.getByTestId('pt-preset-card_ok')).toHaveAttribute('aria-pressed', 'true');
  await expect(box.locator('tbody tr')).toHaveCount(40);
  expect(calls.filter((b) => b.action === 'admin.progress-table').at(-1)).toMatchObject({ cohort_id: 'c1', preset: 'card_ok' });
  // الشريط أسمك من خيط
  const bar = await box.locator('.prt-line').first().boundingBox();
  expect(bar.height).toBeGreaterThanOrEqual(6);
});

test('الهاتف بطبقة الهاتف: التصفية خلف زر «تصفية» بعددها، واسم العضو مقروء في الداكن', async ({ page }) => {
  await setup(page, { width: 390, phoneUi: true });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(`${BASE}#/leaders/progress?cohort=c1&late=1`);
  await page.reload();
  const box = page.getByTestId('progress-table');
  await expect(box.getByTestId('pt-card')).toHaveCount(50);
  const btn = box.getByTestId('pt-filter-toggle');
  await expect(btn).toHaveText('تصفية (1)');
  await expect(btn).toHaveAttribute('aria-expanded', 'false');
  await expect(box.getByTestId('pt-filters')).toHaveCount(0);
  await btn.click();
  await expect(btn).toHaveAttribute('aria-expanded', 'true');
  await expect(box.getByTestId('pt-filters')).toBeVisible();
  await expect(box.getByTestId('pt-f-late')).toHaveValue('1');
  expect(await noOverflow(page)).toBe(true);
  // تباين الاسم على سطح الصفحة 4.5:1 على الأقل
  const ratio = await box.getByTestId('pt-card').first().evaluate((card) => {
    const rgb = (c) => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    const lum = (c) => { const v = rgb(c).map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    let el = card, bg = 'rgba(0, 0, 0, 0)';
    while (el && /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) { bg = getComputedStyle(el).backgroundColor; el = el.parentElement; }
    const fg = getComputedStyle(card.querySelector('.stg-open, .stg-n')).color;
    const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  });
  expect(ratio).toBeGreaterThanOrEqual(4.5);
});

test('لقطات التصميم: 1280 و390، فاتح وداكن', async ({ page }) => {
  test.skip(!SHOTS, 'اللقطات عند ضبط PROGRESS_SHOTS وحده');
  for (const scheme of ['light', 'dark']) {
    for (const width of [1280, 390]) {
      await setup(page, { width, phoneUi: width < 500 });
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(`${BASE}#/leaders/progress?cohort=c1&late=1`);
      await page.reload();
      const box = page.getByTestId('progress-table');
      await expect(width < 500 ? box.getByTestId('pt-card') : box.locator('tbody tr')).toHaveCount(50);
      await shot(page, `pt3-${width}-${scheme}`);
      if (width < 500) {
        await box.getByTestId('pt-filter-toggle').click();
        await expect(box.getByTestId('pt-filters')).toBeVisible();
        await shot(page, `pt3-${width}-${scheme}-filters`);
      }
    }
  }
});

