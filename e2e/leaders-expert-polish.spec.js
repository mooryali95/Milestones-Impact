// صقل بوابة الخبير (تقييم تجربة الاستخدام، اعتماد المالك 2026-12-14): ورقة البطاقة على الهاتف معتمة لا يظهر خلفها تذييل الصفحة،
// والصندوق أول ما يُرى في الحاسوب، وجملة اليوم زر يفتح أول بند، وسبب تعطيل «اعتمد» مقروء. الخلفية مُحاكاة.
// SHOTS=<مجلد>: لقطات الحاسوب والهاتف والداكن بكثافة 2.
import { test, expect } from '@playwright/test';
import { guardDesign } from './support/design-guard.js';

guardDesign(test);

const SHOTS = process.env.SHOTS;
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

test.use({ deviceScaleFactor: 2 });

test('الهاتف 390: ورقة البطاقة معتمة، والصفحة خلفها خاملة، ولا يعلو التذييل نصها', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mount(page);
  await page.goto(PORTAL);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/phone-home-390.png` });
  await page.getByTestId('xp-q-review').first().click();
  const sheet = page.locator('.xpp-focus');
  await expect(sheet).toBeVisible();
  await expect.poll(() => sheet.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toMatch(/rgba\(.*, 0(\.\d+)?\)|transparent/);
  await expect.poll(() => sheet.locator('.xpp-focus-head').evaluate((el) => getComputedStyle(el).backgroundColor)).not.toMatch(/rgba\(.*, 0(\.\d+)?\)|transparent/);
  // ما خلف الورقة خامل ومخفي، والتذييل منه
  await expect.poll(() => page.evaluate(() => document.body.classList.contains('xp-sheet-open'))).toBe(true);
  await expect(page.locator('footer').first()).toBeHidden();
  // أعلى نقطة في الورقة هي الورقة نفسها لا شيء من الصفحة
  await expect.poll(() => sheet.evaluate((el) => { const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + 24); return el.contains(hit); })).toBe(true);
  // لا هالة حول شارة العمر
  await expect(sheet.locator('.xpp-age').first()).toHaveCSS('box-shadow', 'none');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/phone-sheet-390.png` });
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.body.classList.contains('xp-sheet-open'))).toBe(false);
});

test('الحاسوب 1280x900: زر البداية والعدد ظاهران بلا تمرير، وتعريف الأرقام مطوي، و«ابدأ» يفتح أول بند', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mount(page);
  await page.goto(PORTAL);
  const first = page.locator('[data-testid="xp-queue"] .xpp-qrow').first();
  await expect(first).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/desktop-home-1280.png` });
  await expect.poll(() => page.getByTestId('xp-open-first').evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(900);
  await expect(page.getByTestId('xp-defs')).not.toHaveAttribute('open', '');
  await expect(page.getByTestId('xp-inbox-def')).toHaveCount(0);
  const go = page.getByTestId('xp-open-first');
  await expect(go).toHaveRole('button');
  await go.click();
  const panel = page.locator('.xpp-focus');
  await expect(panel).toBeVisible();
  // «اعتمد» معطل حتى يُختار التقدير، وسببه مقروء
  const approve = panel.getByTestId('xp-q-approve');
  await expect(approve).toBeDisabled();
  await expect(approve).toHaveAccessibleDescription(/اختر التقدير أولًا/);
  await panel.getByRole('radiogroup').getByRole('radio').nth(2).click();
  await expect(approve).toBeEnabled();
});

test('الحاسوب 1280 الداكن: الصفحة الرئيسية', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_xp_theme', 'dark'));
  await mount(page);
  await page.goto(PORTAL);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('[data-testid="xp-queue"] .xpp-qrow').first()).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/desktop-dark-1280.png` });
});
