// تجربة المشارك على الهاتف (تدقيق 2026-12-18، الخيار ب) على عرض 390 بلمس: شريط لاصق أساسي واحد لكل شاشة والاستشارة داخله،
// والأزرار الرئيسة تُضغط بلا إجبار (لا يغطيها شيء)، وشريط التنقل لا يتداخل مع «خطوتك التالية»، وشارة غير المقروء،
// ومخرجا الانتظار، وتبويبات الكتاب سطر واحد، وسطر التأخر عن إعادة التقديم. الخلفية خادم المحاكاة.
import { test, expect } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';
import { openRow } from './doc-rows.js';
import { guardDesign } from './support/design-guard.js';

guardDesign(test);

const APP = 'http://localhost:4304/';
const SHOTS = process.env.PHB_SHOTS;
test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

async function open(page, { state = {}, patch = {}, replies = () => undefined, path = '' } = {}) {
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true, ...state });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const own = replies(b);
    if (own) return route.fulfill({ json: own });
    const r = srv.reply(b);
    if (b.action !== 'me') return route.fulfill({ json: r });
    return route.fulfill({ json: { ...r, ...patch } });
  });
  await page.route(/cloudflareinsights|challenges\.cloudflare/, (r) => r.abort());
  await page.addInitScript(() => { for (const [k, v] of Object.entries({ mi_leaders_session: 'tok-phone-participant-0000000000', mi_leaders_welcome_seen: 'true', mi_leaders_next_seen: 'true' })) localStorage.setItem(k, v); });
  await page.goto(APP + path);
}
const box = (l) => l.boundingBox();
const overlap = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };

test('رحلتي: زر «خطوتك التالية» يُضغط بلا إجبار ويصل إلى بنده، والحبة مخفية، والاستشارة داخل الشريط، ولا تداخل مع شريط التنقل', async ({ page }) => {
  await open(page);
  const bar = page.getByTestId('next-bar');
  await expect(bar).toBeVisible();
  await expect(page.locator('[data-consult="fab"]')).toBeHidden();
  await expect(page.locator('.stp [data-consult-entry="journey"]')).toBeVisible();
  const tab = page.locator('nav.tabbar');
  const [b, t] = [await box(bar), await box(tab)];
  expect(b.y + b.height, 'الشريط ينتهي حيث يبدأ شريط التنقل').toBeLessThanOrEqual(t.y + 0.5);
  // ارتفاع شريط التنقل هو المتغير نفسه الذي يحسب منه كل ما فوقه
  const varH = await page.evaluate(() => { const p = document.createElement('div'); p.style.height = 'var(--tabbar-h)'; document.body.append(p); const h = p.getBoundingClientRect().height; p.remove(); return h; });
  expect(Math.abs(t.height - varH)).toBeLessThan(1);
  await shot(page, 'journey-home');
  const go = bar.getByRole('button').first();
  await go.click();
  await expect(page.locator(':focus')).toHaveAttribute('id', /^item-/);
  // كل زر أساسي ظاهر في الرئيسية يُضغط بلا إجبار (trial: يفحص أنه غير مغطى)
  await page.evaluate(() => window.scrollTo(0, 0));
  for (const l of await page.locator('main .btn:visible').all()) {
    await l.scrollIntoViewIfNeeded();
    await l.click({ trial: true, timeout: 3000 });
  }
});

test('شارة غير المقروء على زر قائمة الحساب، ووصفه يذكر العدد', async ({ page }) => {
  await open(page, { patch: { messages_unread: 3 } });
  const btn = page.locator('.pm-btn');
  await expect(btn).toHaveAttribute('aria-label', 'قائمة الحساب: 3 رسائل غير مقروءة');
  await expect(btn.getByTestId('pm-unread')).toHaveText('3');
  if (SHOTS) await page.locator('header').first().screenshot({ path: `${SHOTS}/top-bar-badge.png` });
});

test('انتظار الاعتماد: مخرجا «ملفي» و«الرسائل» ظاهران ويعملان', async ({ page }) => {
  await open(page, { state: { approved: false, approveOnSubmit: false }, patch: { access: { assessment: true, program: false } } });
  const links = page.getByTestId('wait-links');
  await expect(page.getByRole('heading', { name: 'مسارك قيد الاعتماد' })).toBeVisible();
  await expect(links).toBeVisible();
  await expect(page.locator('main')).not.toContainText(/[٠-٩]/);
  await shot(page, 'awaiting-approval');
  await links.getByRole('button', { name: 'الرسائل' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'الرسائل' })).toBeVisible();
  await page.goBack();
  await page.getByTestId('wait-links').getByRole('button', { name: 'ملفي' }).click();
  await expect(page.getByTestId('wait-links')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'ملفي' })).toBeVisible();
});

test('قبل الاعتماد في الرحلة: الشريط سطر حالة، والصفحة تترك له مساحته', async ({ page }) => {
  await open(page, { state: { approved: false, approveOnSubmit: false } });
  await expect(page.getByTestId('next-status')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const legal = page.locator('footer.foot a').first();
  const [l, b] = [await box(legal), await box(page.getByTestId('next-bar'))];
  expect(overlap(l, b), 'رابط التذييل لا يقع تحت الشريط').toBe(false);
});

test('الكتاب: ألسنة الأجزاء الثلاثة والنماذج والمكتبة سطر واحد، وأهداف لمس 44', async ({ page }) => {
  await open(page);
  await page.locator('nav.tabbar').getByRole('button', { name: 'كتابي' }).click();
  const tabs = page.locator('.br-tabs [role="tab"]');
  await expect(tabs).toHaveCount(5);
  const ys = await tabs.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(ys).size).toBe(1);
  for (const h of await tabs.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(44);
  await shot(page, 'handbook');
});

test('ملفي: «بياناتي» داخل عمود الصفحة لا ملاصق لحافة الشاشة', async ({ page }) => {
  await open(page);
  await page.locator('nav.tabbar').getByRole('button', { name: 'ملفي' }).click();
  await openRow(page, 'my-data');
  const card = page.locator('.my-data');
  await expect(card).toBeVisible();
  expect((await box(card)).x).toBeGreaterThan(8);
  await shot(page, 'profile');
});

test('الوثيقة (مسودة): الإجراء الرئيس في الرأس يُضغط بلا إجبار، والحبة مخفية، ومدخل استشارة واحد', async ({ page }) => {
  await open(page);
  await page.locator('nav.tabbar').getByRole('button', { name: 'مبادرتي' }).click();
  const act = page.getByTestId('cp-sticky-act');
  await expect(act).toBeVisible();
  await expect(page.locator('[data-consult="fab"]')).toBeHidden();
  await expect(page.locator('[data-consult-entry]:visible')).toHaveCount(1);
  await shot(page, 'capstone-draft');
  // الضغط وصل بلا إجبار: يُطلب الفصل التالي من الخادم (models.get)
  const asked = page.waitForRequest((r) => /leaders-api/.test(r.url()) && JSON.parse(r.postData() || '{}').action === 'models.get');
  await act.click();
  await asked;
});

test('الوثيقة المعادة بعد انقضاء موعدها: سطر تأخر، والإجراء الرئيس طلب تمديد', async ({ page }) => {
  await open(page, { replies: (b) => (b.action === 'capstone.get' ? {
    success: true, initiative: 'رقمنة خدمات المستفيدين', scope: 'program', scope_title: 'برنامج', level: 'intermediate', track: { title: 'القيادة من خلال الآخرين' },
    capstone: { status: 'returned', status_title: 'معادة', summary: '', revisions: 1, max_revisions: 2, review: { note: 'وضّح المنافع', notes: {}, by: 'advisor' } },
    sections: [{ id: 'm-charter', key: 'initiative-charter', title: 'بطاقة المبادرة', icon: '◆', dimension: 'milestone', complete: true, missing: 0, status: 'reviewed' }],
    checks: [], readiness: 90, ready_min: 80, can_submit: true, resubmit_until: '2026-12-01', rubric: [],
  } : undefined) });
  await page.locator('nav.tabbar').getByRole('button', { name: 'مبادرتي' }).click();
  await expect(page.getByTestId('resubmit-overdue')).toContainText('انقضى موعد إعادة التقديم');
  await expect(page.getByTestId('cp-sticky-act')).toHaveAttribute('data-act', 'extend');
  await expect(page.getByTestId('cp-sticky-act')).toHaveAttribute('href', /^mailto:/);
});
