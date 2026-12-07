// حاوية الجدول الموحدة (admin-app/src/TableWrap.jsx): على الحاسوب لا صندوق لها، فنزعها لا يغيّر بكسلًا في شاشة حقيقية فيها جداول،
// وفي طبقة الهاتف هي التي تتمرر أفقيًا فيبقى الجدول display: table (دلالته لقارئ الشاشة) ولا تتمرر الصفحة كلها.
// E2E_ADMIN_URL للتطوير المحلي وحده، كما في admin-desktop-visual.spec.js.
import { test, expect, devices } from '@playwright/test';

const ADMIN = process.env.E2E_ADMIN_URL || 'http://localhost:4303/';
const NOW = new Date('2026-12-01T09:00:00+03:00');
const EMPTY = { success: true, contacts: [], orgs: [], unassigned: { total: 0, typed: [] }, participants: [], pending_approval: [], submitted: [], total: 0, late: 0, skipped: [], counts: {}, by_tab: {}, items: [], programs: [], cohorts: [], rows: [], flags: {} };
const pay = (i, status) => ({ id: `p${i}`, item: i % 2 ? 'program' : 'assessment', mode: 'live', status, amount_cents: 15000 + i * 100, currency: 'USD', email: `person.with.a.long.address${i}@example.org`, participant_id: `u${i}`, participants: { full_name: `مشارك تجريبي رقم ${i} باسم طويل` }, created_at: '2026-11-20T10:00:00Z', paid_at: '2026-11-20T10:05:00Z', order_id: `ord_000000000000${i}` });
const PAYMENTS = {
  success: true,
  kpis: { revenue_cents: 90000, refunds_cents: 0, assessment_paid: 3, program_paid: 3, conversion: 50, pending: 1, grants: 0 },
  settings: { enabled: true }, daily: [{ day: '2026-11-20', cents: 90000 }],
  payments: [1, 2, 3, 4, 5, 6].map((i) => pay(i, i === 6 ? 'pending' : 'paid')), entitlements: [], review: [],
};
const FREEZE = '*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important;scroll-behavior:auto!important}';
const USER = { name: 'مدير المنصة', email: 'a@x', role_id: 'super_admin', is_owner: true };

async function open(page, { phoneFlag = false } = {}) {
  await page.clock.setFixedTime(NOW);
  await page.route(/^https?:\/\/(?!localhost)/, (route) => {
    const req = route.request();
    if (!/functions\/v1\//.test(req.url())) return route.abort();
    let action = '';
    try { action = JSON.parse(req.postData() || '{}').action; } catch { /* طلب بلا جسم */ }
    return route.fulfill({ json: action === 'admin.payments' ? PAYMENTS : EMPTY });
  });
  await page.goto(ADMIN);
  await page.evaluate(({ u, on }) => {
    localStorage.clear();
    if (on) localStorage.setItem(`mi_admin_mobile_ui:${u.email}`, 'on');
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: u, ts: Date.now() }));
  }, { u: USER, on: phoneFlag });
  await page.goto(`${ADMIN}#/leaders/payments`);
  await page.reload();
  await page.addStyleTag({ content: FREEZE });
  await expect(page.locator('.la-tscroll > table.la-table')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

test.describe('الحاسوب 1440×900', () => {
  test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, timezoneId: 'Asia/Riyadh', locale: 'ar-SA', colorScheme: 'light', reducedMotion: 'reduce' });
  test('الحاوية بلا صندوق: نزعها لا يغيّر بكسلًا في شاشة المدفوعات', async ({ page }) => {
    await open(page);
    expect(await page.locator('.la-tscroll').first().evaluate((el) => getComputedStyle(el).display)).toBe('contents');
    const shot = () => page.screenshot({ fullPage: true });
    const before = await shot();
    // نزع الحاوية وإبقاء الجدول في مكانه كما كان قبلها
    await page.evaluate(() => document.querySelectorAll('.la-tscroll').forEach((w) => w.replaceWith(...w.childNodes)));
    await expect.poll(async () => await page.locator('.la-tscroll').count()).toBe(0);
    expect((await shot()).equals(before)).toBe(true);
  });
});

test.describe('الهاتف بطبقة الهاتف', () => {
  const { defaultBrowserType, ...phone } = devices['iPhone 13'];
  test.use({ ...phone, timezoneId: 'Asia/Riyadh', locale: 'ar-SA' });
  test('الحاوية تتمرر والجدول يبقى جدولًا والصفحة لا تتمرر أفقيًا', async ({ page }) => {
    await open(page, { phoneFlag: true });
    await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-mobile-ui'))).toBe('on');
    const m = await page.locator('.la-tscroll').first().evaluate((w) => {
      const t = w.querySelector('table'); const cs = getComputedStyle(w);
      return { wrap: cs.display, ox: cs.overflowX, table: getComputedStyle(t).display, scrolls: w.scrollWidth > w.clientWidth, fits: w.getBoundingClientRect().width <= document.documentElement.clientWidth + 1 };
    });
    expect(m).toEqual({ wrap: 'block', ox: 'auto', table: 'table', scrolls: true, fits: true });
    await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    // ولا جدول في اللوحة يُحوَّل إلى display: block في هذه الطبقة (سوى جداول البطاقات .la-cards بتخطيطها المقصود)
    await expect.poll(async () => await page.evaluate(() => [...document.querySelectorAll('.dash-body table:not(.la-matrix, .la-cards)')].filter((t) => getComputedStyle(t).display === 'block').length)).toBe(0);
    await expect(page.getByRole('table').first()).toBeVisible();
  });
});
