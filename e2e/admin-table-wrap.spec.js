// حاوية الجدول الموحدة (admin-app/src/TableWrap.jsx): على الحاسوب صندوق تمرير أفقي (قرار المالك 2026-12-17) لا يغيّر بكسلًا
// في جدول يتسع لبطاقته، ويُبقي العريض داخلها متمررًا،
// وفي طبقة الهاتف هي التي تتمرر أفقيًا فيبقى الجدول display: table (دلالته لقارئ الشاشة) ولا تتمرر الصفحة كلها.
// E2E_ADMIN_URL للتطوير المحلي وحده، كما في admin-desktop-visual.spec.js.
import { test, expect, devices } from '@playwright/test';

const ADMIN = process.env.E2E_ADMIN_URL || 'http://localhost:4303/';
const NOW = new Date('2026-12-01T09:00:00+03:00');
const EMPTY = { success: true, contacts: [], orgs: [], unassigned: { total: 0, typed: [] }, participants: [], pending_approval: [], submitted: [], total: 0, late: 0, skipped: [], counts: {}, by_tab: {}, items: [], programs: [], cohorts: [], rows: [], flags: {} };
const PAYMENTS = {
  success: true,
  kpis: { revenue_cents: 90000, refunds_cents: 0, assessment_paid: 3, program_paid: 3, conversion: 50, pending: 1, grants: 0 },
  settings: { enabled: true }, daily: [], payments: [], entitlements: [], review: [],
  // جدول «رعاية الجهات» هو الباقي في المدفوعات بعد أن صارت القوائم و«طلبات الرعاية» أسطرًا (2026-12-26)
  sponsors: [1, 2, 3, 4, 5, 6].map((i) => ({ id: `o${i}`, name: `هيئة المثال للتنمية المستدامة رقم ${i}`, participants: i, cents: i * 15000 })),
};
const REQUESTS = {
  success: true, orgs: [{ id: 'o1', name: 'هيئة المثال للتنمية المستدامة' }],
  requests: [1, 2, 3, 4, 5, 6].map((i) => ({ id: `r${i}`, status: 'pending', kind: null, participant_id: `u${i}`, typed_name: `جهة كتبها المشارك رقم ${i}`, created_at: '2026-11-20T10:00:00Z', contact_email: `owner${i}@example.org`, participants: { full_name: `مشارك تجريبي رقم ${i} باسم طويل`, email: `person.with.a.long.address${i}@example.org` }, suggestions: [{ id: 'o1', name: 'هيئة المثال للتنمية المستدامة', score: .8 }] })),
};
const FREEZE = '*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important;scroll-behavior:auto!important}';
const USER = { name: 'مدير المنصة', email: 'a@x', role_id: 'super_admin', is_owner: true };

async function open(page, { phoneFlag = false, tab = 'sponsors' } = {}) {
  await page.clock.setFixedTime(NOW);
  await page.route(/^https?:\/\/(?!localhost)/, (route) => {
    const req = route.request();
    if (!/functions\/v1\//.test(req.url())) return route.abort();
    let action = '';
    try { action = JSON.parse(req.postData() || '{}').action; } catch { /* طلب بلا جسم */ }
    return route.fulfill({ json: { 'admin.payments': PAYMENTS, 'admin.sponsor-requests': REQUESTS }[action] || EMPTY });
  });
  await page.goto(ADMIN);
  await page.evaluate(({ u, on }) => {
    localStorage.clear();
    if (!on) localStorage.setItem(`mi_admin_mobile_ui:${u.email}`, 'off');
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: u, ts: Date.now() }));
  }, { u: USER, on: phoneFlag });
  await page.goto(`${ADMIN}#/leaders/payments?tab=${tab}`);
  await page.reload();
  await page.addStyleTag({ content: FREEZE });
  await expect(page.locator(tab === 'requests' ? '[data-req]' : '.la-tscroll > table.la-table').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

test.describe('الحاسوب 1440×900', () => {
  test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, timezoneId: 'Asia/Riyadh', locale: 'ar-SA', colorScheme: 'light', reducedMotion: 'reduce' });
  test('الحاوية صندوق تمرير لا يغيّر جدولًا يتسع لبطاقته: لا شريط ولا بكسل، والعريض يبقى داخلها ويتمرر', async ({ page }) => {
    await open(page);
    const wrap = page.locator('.la-tscroll').first();
    const m = await wrap.evaluate((w) => {
      const cs = getComputedStyle(w); const t = w.querySelector('table');
      return { wrap: cs.display, ox: cs.overflowX, table: getComputedStyle(t).display, scrolls: w.scrollWidth > w.clientWidth + 1, bar: w.offsetHeight - w.clientHeight };
    });
    // جدول رعاية الجهات يتسع لبطاقته في 1440: صندوق تمرير بلا تمرير ولا شريط
    expect(m).toEqual({ wrap: 'block', ox: 'auto', table: 'table', scrolls: false, bar: 0 });
    const shot = () => page.screenshot({ fullPage: true });
    const before = await shot();
    // إطفاء التمرير وحده: إن غيّر بكسلًا فالحاوية تقص أو تزيح ما يتسع أصلًا
    await page.addStyleTag({ content: '.la-tscroll{overflow:visible!important}' });
    expect((await shot()).equals(before)).toBe(true);
    // جدول أعرض من بطاقته: يبقى داخل حدود الحاوية ويتمرر فيها، ولا تتمرر الصفحة أفقيًا
    const wide = await wrap.evaluate(async (w) => {
      document.querySelectorAll('style').forEach((s) => { if (s.textContent.includes('overflow:visible!important')) s.remove(); });
      w.querySelector('table').style.minWidth = '3000px';
      await new Promise(requestAnimationFrame);
      const r = w.getBoundingClientRect(); const p = w.parentElement.getBoundingClientRect();
      return { scrolls: w.scrollWidth > w.clientWidth, inside: r.left >= p.left - 1 && r.right <= p.right + 1, page: document.documentElement.scrollWidth <= document.documentElement.clientWidth };
    });
    expect(wide).toEqual({ scrolls: true, inside: true, page: true });
  });
});

test.describe('الهاتف بطبقة الهاتف', () => {
  const { defaultBrowserType, ...phone } = devices['iPhone 13'];
  test.use({ ...phone, timezoneId: 'Asia/Riyadh', locale: 'ar-SA' });
  test('الحاوية تتمرر والجدول يبقى جدولًا والصفحة لا تتمرر أفقيًا', async ({ page }) => {
    await open(page, { phoneFlag: true });
    await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-mobile-ui'))).toBe('on');
    const wrap = page.locator('.la-tscroll').first();
    // أعرض من الشاشة: يبقى جدولًا ويتمرر داخل حاويته
    await wrap.locator('table').evaluate((t) => { t.style.minWidth = '900px'; });
    const m = await wrap.evaluate((w) => {
      const t = w.querySelector('table'); const cs = getComputedStyle(w);
      return { wrap: cs.display, ox: cs.overflowX, table: getComputedStyle(t).display, scrolls: w.scrollWidth > w.clientWidth, fits: w.getBoundingClientRect().width <= document.documentElement.clientWidth + 1 };
    });
    expect(m).toEqual({ wrap: 'block', ox: 'auto', table: 'table', scrolls: true, fits: true });
    await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    // ولا جدول في اللوحة يُحوَّل إلى display: block في هذه الطبقة (سوى جداول البطاقات .la-cards بتخطيطها المقصود)
    await expect.poll(async () => await page.evaluate(() => [...document.querySelectorAll('.dash-body table:not(.la-matrix, .la-cards, .pt-table)')].filter((t) => getComputedStyle(t).display === 'block').length)).toBe(0);
    await expect(page.getByRole('table').first()).toBeVisible();
  });
  test('«طلبات الرعاية» أسطر داخل الشاشة: القرار ظاهر بلا سحب', async ({ page }) => {
    await open(page, { phoneFlag: true, tab: 'requests' });
    await expect(page.locator('[data-req]')).toHaveCount(6);
    for (const b of ['اربط وأعفِ', 'ارفض']) { const r = await page.getByRole('button', { name: b }).first().boundingBox(); expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.width).toBeLessThanOrEqual(page.viewportSize().width); }
    await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });
});
