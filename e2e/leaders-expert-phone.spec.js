// الهاتف أولًا في بوابة الخبير (قرار المالك): صف الطابور مدمج، وشرائح الصندوق بلا تمرير أفقي للصفحة، ولوحة القرار ورقة بملء
// الشاشة وأفعالها لاصقة في متناول الإبهام، وزر الرجوع يغلقها ولا يغادر اللوحة، والقرار يُرسل منها. والحاسوب كما كان. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { guardDesign } from './support/design-guard.js';

guardDesign(test);

const PORTAL = 'http://localhost:4304/x';
const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
const names = ['خالد العتيبي', 'منى الزهراني', 'عبدالرحمن بن سعيد القحطاني'];
const items = names.map((n, i) => ({ id: `g${i}`, participant_id: `p${i}`, status: 'submitted', submitted_at: ago(i + 1), participants: { full_name: n }, learning_models: { key: 'initiative-charter', title_ar: 'بطاقة المبادرة', fields: [] } }));
const dashboard = {
  success: true,
  expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor'], bio: 'خبرة', weekly_hours: 4, dimensions: ['impact'], levels: ['beginner'] },
  stats: { hours: 2, participants: 3, attended: 1, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, criteria: {}, advisor_cohorts: [],
  requests: [{ id: 'r1', status: 'offered', role_ar: 'موجّه', participant: { name: 'نورة السالم' }, expires_at: new Date(Date.now() + 30 * 36e5).toISOString() }], sessions: [],
  queue: { items: [], by_key: {}, by_type: {}, total: 0, stuck: [], idle: [], per: {}, participants_waiting: 0 },
};
const reviews = { success: true, advisor: true, items, capstones: [], gates_counted: items.length, capstones_counted: 0, read_counted: 0, gates_late_counted: 0, capstones_late_counted: 0 };
const preload = { reviews, participants: { success: true, items: [], cohorts: [] }, peers: { success: true, advisor: false, cohorts: [], items: [], pending: 0 }, sus: { success: true, ready: true, due: false, answered: false }, second: { success: true, items: [] } };

async function mount(page) {
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'xp.dashboard') return route.fulfill({ json: b.lite ? dashboard : { ...dashboard, preload } });
    const alone = { 'xp.reviews': reviews, 'xp.participants': preload.participants, 'xp.peer-list': preload.peers, 'xp.sus-state': preload.sus, 'xp.second-opinions': preload.second }[b.action];
    if (alone) return route.fulfill({ json: alone });
    return route.fulfill({ json: { success: true } });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  return calls;
}
const pageOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const width of [320, 360, 390]) {
  test(`الهاتف ${width}: صف مدمج ولا تمرير أفقي للصفحة`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await mount(page);
    await page.goto(PORTAL);
    const rows = page.locator('[data-testid="xp-queue"] .xpp-qrow');
    await expect(rows).toHaveCount(3);
    await expect.poll(() => rows.first().evaluate((el) => el.getBoundingClientRect().height)).toBeLessThanOrEqual(90);
    // الجهة والتاريخ مطويان بصريًا ويبقيان لقارئ الشاشة
    await expect.poll(() => rows.first().locator('.xpp-qsub').evaluate((el) => el.getBoundingClientRect().width)).toBeLessThanOrEqual(1);
    await expect.poll(() => pageOverflow(page)).toBeLessThanOrEqual(0);
    // شرائح الصندوق تمرر داخلها ولا تمد الصفحة
    await expect(page.getByTestId('xp-inbox-kinds')).toBeVisible();
    await expect.poll(() => page.getByTestId('xp-inbox-kinds').evaluate((el) => getComputedStyle(el).flexWrap)).toBe('nowrap');
  });
}

test('الهاتف 390: ورقة القرار، وأفعالها في الشاشة بحجم اللمس، والرجوع يغلقها ولا يغادر، والقرار يُرسل', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const calls = await mount(page);
  await page.goto(PORTAL);
  await page.getByTestId('xp-q-review').first().click();
  const sheet = page.locator('.xpp-focus');
  await expect(sheet).toBeVisible();
  await expect.poll(() => sheet.evaluate((el) => getComputedStyle(el).position)).toBe('fixed');
  await expect(sheet).toHaveAttribute('role', 'dialog');
  await expect(sheet).toHaveAttribute('aria-modal', 'true');
  const approve = sheet.getByTestId('xp-q-approve');
  await expect(approve).toBeInViewport();
  await expect.poll(() => approve.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  await expect.poll(() => approve.evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(844);
  await expect.poll(() => pageOverflow(page)).toBeLessThanOrEqual(0);
  // زر الرجوع يغلق الورقة والصفحة باقية على اللوحة
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => page.url()).toBe(PORTAL);
  await expect(page.getByTestId('xp-queue')).toBeVisible();
  // Escape يغلقها كذلك
  await page.getByTestId('xp-q-review').first().click();
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  // القرار يُرسل من الورقة
  await page.getByTestId('xp-q-review').first().click();
  await sheet.getByRole('radiogroup').getByRole('radio').nth(2).click();
  await sheet.getByTestId('xp-q-approve').click();
  await page.getByTestId('undo-now').click();
  await expect.poll(() => calls.filter((c) => c.action === 'xp.review' && c.status === 'reviewed').length).toBe(1);
  await expect.poll(() => page.url()).toBe(PORTAL);
});

test('الحاسوب 1280: لوحة القرار في مكانها لا ورقة، والصف باسمه بلا دائرة حروف', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mount(page);
  await page.goto(PORTAL);
  const row = page.locator('[data-testid="xp-queue"] .xpp-qrow').first();
  await expect(row.locator('.xpp-qname')).toBeVisible();
  await expect(row.locator('.sh-avatar')).toBeHidden();
  await expect(row.locator('.xpp-qsub')).toBeVisible();
  await expect.poll(() => page.getByTestId('xp-inbox').evaluate((el) => getComputedStyle(el).position)).toBe('static');
  await page.getByTestId('xp-q-review').first().click();
  const panel = page.locator('.xpp-focus');
  await expect(panel).toBeVisible();
  await expect.poll(() => panel.evaluate((el) => getComputedStyle(el).position)).toBe('static');
  await expect(panel).not.toHaveAttribute('role', 'dialog');
  // لا مدخل سجل للورقة في الحاسوب
  await expect.poll(() => page.evaluate(() => !!history.state?.xpSheet)).toBe(false);
});
