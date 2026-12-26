// صقل الهاتف في لوحة الإدارة (لقطتا المالك من آيفون 2026-12-04) على 390×844:
// 1) «وثائق المبادرات» بطاقات تحت علم طبقة الهاتف: أزرار «عرض / تحميل» داخل الشاشة ولا تمرير أفقي، والعلم مطفأ يبقي الجدول.
// 2) قائمة «الأقسام» المفتوحة طبقة فوق المحتوى لا كتلة تدفعه.
// 3) شاشة الدخول بطبقة الهاتف قبل الدخول (تلميح الجهاز): مفتاح المرور أولًا، وبلا التلميح كما كانت.
// 4) الجلسة على الجهاز: نافذة جديدة تجد الجلسة (سبب الخروج المفاجئ على سفاري)، والخروج في نافذة يُخرج الأخرى.
// الخلفية مُحاكاة. E2E_ADMIN_URL للتطوير المحلي وحده؛ POLISH_SHOTS مجلد للقطات «بعد» (التطوير وحده).
import { test, expect } from '@playwright/test';

const ADMIN = process.env.E2E_ADMIN_URL || 'http://localhost:4303/';
const SHOTS = process.env.POLISH_SHOTS || '';
const OWNER = { name: 'مالك المنصة', email: 'o@x', role_id: 'super_admin', is_owner: true };
const STAGES = { not_started: 0, card: 0, chapters: 0, submitted: 3, returned: 0, accepted: 0, sponsor: 0, approved: 0 };
const ROWS = [
  { participant_id: 'p1', full_name: 'سارة الأحمد', organization: 'جمعية سفراء الخير للتنمية المجتمعية', initiative: 'رقمنة الأرشيف الوطني للوثائق التاريخية وإتاحتها للباحثين', scope: 'project', status: 'submitted', initiative_stage: 'submitted', readiness: 92, submitted_at: '2026-11-28', waited_days: 6, reviewer: { state: 'assigned', name: 'د. خالد' } },
  { participant_id: 'p2', full_name: 'أحمد العلي', organization: 'وزارة الموارد البشرية', initiative: 'تسريع الخدمة', scope: 'program', status: 'submitted', initiative_stage: 'submitted', readiness: 70, submitted_at: '2026-11-20', waited_days: 14, reviewer: { state: 'none' } },
  { participant_id: 'p3', full_name: 'منى السالم', organization: 'هيئة', initiative: 'منصة التطوع', scope: 'project', status: 'submitted', initiative_stage: 'submitted', readiness: 55, submitted_at: '2026-11-25', waited_days: 9, reviewer: { state: 'assigned', name: 'أ. ريم' } },
];
const EMPTY = { success: true, contacts: [], orgs: [], unassigned: { total: 0, typed: [] }, participants: [], pending_approval: [], submitted: [], total: 0, late: 0, skipped: [], counts: {}, by_tab: {}, items: [], programs: [], cohorts: [], rows: [], flags: {} };

async function mock(page, extra = {}) {
  const calls = [];
  await page.route(/^https?:\/\/(?!localhost)/, async (route) => {
    const url = route.request().url();
    if (!/functions\/v1\//.test(url)) return route.abort();
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b.action);
    if (b.action === 'admin.capstones') {
      return route.fulfill({ json: { success: true, total: ROWS.length, page: 1, per: 50, counts: { stages: STAGES, flags: { no_reviewer: 1, sponsor_expired: 0 } }, facets: {}, rows: ROWS } });
    }
    return route.fulfill({ json: extra[b.action] ?? EMPTY });
  });
  return calls;
}
async function signIn(page, { flag }) {
  await page.goto(ADMIN);
  await page.evaluate(({ u, flag }) => {
    localStorage.clear(); sessionStorage.clear();
    localStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't'.repeat(40), user: u, ts: Date.now() }));
    if (!flag) localStorage.setItem(`mi_admin_mobile_ui:${u.email}`, 'off');
  }, { u: OWNER, flag });
  await page.goto(`${ADMIN}#/leaders/capstones`);
  await page.reload();
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/after-${name}.png`, fullPage: false }); };
const noHScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe('الهاتف 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

  test('العلم مشغّل: «وثائق المبادرات» بطاقات، والأزرار داخل الشاشة، ولا تمرير أفقي', async ({ page }) => {
    await mock(page);
    await signIn(page, { flag: true });
    await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-mobile-ui'))).toBe('on');
    const cards = page.getByTestId('cap-cards').locator('> li');
    await expect(cards).toHaveCount(3);
    await expect(page.locator('table.cps-table')).toHaveCount(0);
    for (let i = 0; i < 3; i += 1) {
      for (const id of ['row-view', 'row-pdf']) {
        const b = await cards.nth(i).getByTestId(id).boundingBox();
        expect(b.x, `${i} ${id}`).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width, `${i} ${id}`).toBeLessThanOrEqual(390);
        expect(b.height, `${i} ${id}`).toBeGreaterThanOrEqual(44);
      }
      const c = await cards.nth(i).boundingBox();
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + c.width).toBeLessThanOrEqual(390);
    }
    // الاسم الطويل لا يُقسم كلمة في سطر: البطاقة بعرض الشاشة، والاسم سطران على الأكثر
    const name = await cards.first().locator('.cps-card-name').boundingBox();
    expect(name.width).toBeGreaterThan(150);
    expect(name.height).toBeLessThanOrEqual(2 * 24 + 2);
    expect(await noHScroll(page)).toBeLessThanOrEqual(0);
    await expect(page.getByTestId('cap-cards-sort')).toBeVisible();
    await page.getByTestId('cap-cards-sort').evaluate((n) => n.scrollIntoView({ block: 'start' }));
    await shot(page, 'capstones-cards');
    // البطاقة تفتح المبادرة، و«تحميل» داخلها يفتح لوح الخيارات ولا يفتحها
    await cards.nth(1).getByTestId('row-pdf').click();
    await expect(page.getByTestId('row-dl-menu')).toBeVisible();
    await shot(page, 'capstones-download-sheet');
    await expect(page).toHaveURL(/#\/leaders\/capstones(?:\?|$)/);
  });

  test('العلم مطفأ على الهاتف: الجدول كما كان بلا بطاقات', async ({ page }) => {
    await mock(page);
    await signIn(page, { flag: false });
    await expect(page.locator('table.cps-table tr[data-row=p1]')).toBeVisible();
    await expect(page.getByTestId('cap-cards')).toHaveCount(0);
    await expect(page.getByTestId('cap-cards-sort')).toHaveCount(0);
    await expect.poll(async () => await page.evaluate(() => document.documentElement.getAttribute('data-mobile-ui'))).toBeNull();
  });

  test('قائمة «الأقسام» المفتوحة طبقة فوق المحتوى لا تدفعه', async ({ page }) => {
    await mock(page);
    await signIn(page, { flag: true });
    const cards = page.getByTestId('cap-cards');
    await expect(cards).toBeVisible();
    const before = (await cards.boundingBox()).y;
    const toggle = page.locator('.la-nav-toggle');
    await toggle.click();
    const nav = page.getByRole('dialog', { name: 'كل الأقسام' });
    await expect(nav).toBeVisible();
    const over = page.locator('.als-over');
    expect(await over.evaluate((n) => getComputedStyle(n).position)).toBe('fixed');
    expect((await cards.boundingBox()).y).toBe(before);
    const nb = await nav.boundingBox();
    expect(nb.x).toBeGreaterThanOrEqual(0);
    expect(nb.x + nb.width).toBeLessThanOrEqual(390);
    // القائمة بين الترويسة والشريط السفلي، فالاثنان ظاهران وما لا يتسع يُمرَّر داخلها
    const mb = await over.boundingBox();
    expect(mb.y).toBeGreaterThanOrEqual(0);
    expect(mb.y + mb.height).toBeLessThanOrEqual((await toggle.boundingBox()).y + 1);
    await shot(page, 'nav-open');
    // اختيار قسم يطويها كما كان
    await nav.getByRole('button', { name: 'الجهات' }).click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  test('قائمة «الأقسام» تُطوى من ترويستها أو بـ Escape أو بزرها، ولا تُفتح البطاقة تحتها', async ({ page }) => {
    await mock(page);
    await signIn(page, { flag: true });
    const cards = page.getByTestId('cap-cards');
    await expect(cards).toBeVisible();
    const toggle = page.locator('.la-nav-toggle');
    await toggle.click();
    const nav = page.getByRole('dialog', { name: 'كل الأقسام' });
    await expect(nav).toBeVisible();
    // اللوحة تملأ ما بين الترويسة والشريط، فلا بطاقة تُلمس تحتها: لمسة في فراغها لا تفتح المبادرة
    const nb = await nav.boundingBox();
    expect(nb.height).toBeGreaterThanOrEqual((await page.locator('.als-over').boundingBox()).height - 1);
    await page.mouse.click(4, nb.y + 300);
    await expect(page).toHaveURL(/#\/leaders\/capstones(?:\?|$)/);
    await nav.getByRole('button', { name: 'إغلاق' }).click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();
    await expect(nav).toHaveCount(0);
    await expect(page).toHaveURL(/#\/leaders\/capstones(?:\?|$)/);
    await toggle.click();
    await expect(nav).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();
  });

  test('شاشة الدخول: طبقة الهاتف ومفتاح المرور أولًا، ولمن عاد إلى القديمة كما كانت', async ({ page }) => {
    await mock(page);
    await page.goto(ADMIN);
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('mi_admin_mobile_ui:device', 'off'); });
    await page.reload();
    await expect(page.locator('#loginEmail')).toBeVisible();
    await expect.poll(async () => await page.evaluate(() => document.documentElement.getAttribute('data-mobile-ui'))).toBeNull();
    const pkBtn = page.getByRole('button', { name: 'ادخل بمفتاح المرور' });
    const send = page.getByRole('button', { name: 'أرسل رمز الدخول' });
    const hasPk = await pkBtn.count();
    if (hasPk) {
      const pk = (await pkBtn.boundingBox()).y;
      expect(pk).toBeGreaterThan((await page.locator('#loginEmail').boundingBox()).y);
    }
    await page.evaluate(() => localStorage.removeItem('mi_admin_mobile_ui:device'));
    await page.reload();
    await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-mobile-ui'))).toBe('on');
    await expect(page.locator('#loginEmail')).toBeVisible();
    // لا تركيز تلقائي على البريد على الهاتف، فلا تغطي لوحة المفاتيح الشاشة
    await expect.poll(async () => await page.evaluate(() => document.activeElement?.id || '')).not.toBe('loginEmail');
    if (hasPk) {
      const pk = (await pkBtn.boundingBox()).y;
      expect(pk).toBeLessThan((await page.locator('#loginEmail').boundingBox()).y);
    }
    // فعل ذهبي واحد بهدف 48 فأكثر: مفتاح المرور إن دعمه المتصفح وإلا إرسال الرمز، والفعل الثاني بهدف لمس كامل
    await expect(page.locator('.lgn-go')).toHaveCount(1);
    await expect(page.locator('.lgn-go')).toHaveText(hasPk ? 'ادخل بمفتاح المرور' : 'أرسل رمز الدخول');
    expect((await page.locator('.lgn-go').boundingBox()).height).toBeGreaterThanOrEqual(48);
    expect((await send.boundingBox()).height).toBeGreaterThanOrEqual(44);
    expect(await noHScroll(page)).toBeLessThanOrEqual(0);
    await shot(page, 'login');
  });
});

// آيفون المالك عرض اللوحة بعرض نحو 800 (تصغير الصفحة أو «طلب موقع سطح المكتب»): العرض الظاهر أكبر من 640 والشاشة شاشة هاتف،
// فتعمل الطبقة بشرط عرض الجهاز (max-device-width) في mobile-ui.css وPHONE_MQ معًا
test.describe('الهاتف بعرض صفحة حاسوب (820 على شاشة 390×844)', () => {
  test.use({ viewport: { width: 820, height: 1180 }, screen: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

  test('العلم مشغّل: «وثائق المبادرات» بطاقات، و«عرض / تحميل» داخل الشاشة', async ({ page }) => {
    await mock(page);
    await signIn(page, { flag: true });
    const dims = await page.evaluate(() => ({ w: window.innerWidth, wide: matchMedia('(max-width: 640px)').matches, dev: matchMedia('(max-device-width: 640px)').matches }));
    expect(dims.w).toBeGreaterThan(640);
    expect(dims.wide).toBe(false);
    expect(dims.dev).toBe(true);
    const cards = page.getByTestId('cap-cards').locator('> li');
    await expect(cards).toHaveCount(3);
    await expect(page.locator('table.cps-table')).toHaveCount(0);
    for (let i = 0; i < 3; i += 1) {
      for (const id of ['row-view', 'row-pdf']) {
        const b = await cards.nth(i).getByTestId(id).boundingBox();
        expect(b.x, `${i} ${id}`).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width, `${i} ${id}`).toBeLessThanOrEqual(dims.w);
        expect(b.height, `${i} ${id}`).toBeGreaterThanOrEqual(44);
      }
    }
    expect(await noHScroll(page)).toBeLessThanOrEqual(0);
  });
});

test.describe('الجلسة على الجهاز', () => {
  test('نافذة جديدة تجد الجلسة، والخروج في نافذة يُخرج الأخرى', async ({ context }) => {
    const a = await context.newPage();
    // دخول بالنموذج نفسه: رمز البريد ثم الحفظ (api.js session.save)
    await mock(a, {
      'login-send': { success: true, message: 'أُرسل الرمز' },
      'login-verify': { success: true, token: 'k'.repeat(40), user: OWNER },
    });
    await a.goto(ADMIN);
    await a.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await a.reload();
    await a.locator('#loginEmail').fill('o@x.sa');
    await a.getByRole('button', { name: 'أرسل رمز الدخول' }).click();
    await a.locator('#loginCode').fill('123456');
    await a.getByRole('button', { name: 'ادخل', exact: true }).click();
    await expect(a.getByRole('button', { name: 'خروج' })).toBeVisible();
    // نافذة جديدة (sessionStorage فارغ فيها، كما يفتح سفاري الرابط من البريد أو بعد إسقاط النافذة الخلفية)
    const b = await context.newPage();
    await mock(b);
    await b.goto(`${ADMIN}#/contacts`);
    expect(await b.evaluate(() => sessionStorage.getItem('mi_admin_v3'))).toBeNull();
    await expect(b.getByRole('button', { name: 'خروج' })).toBeVisible();
    await expect(b.locator('#loginEmail')).toHaveCount(0);
    // الخروج من الثانية يُخرج الأولى
    await b.getByRole('button', { name: 'خروج' }).click();
    await expect(b.locator('#loginEmail')).toBeVisible();
    // الأولى لا تُفك لوحتها: نافذة إعادة الدخول فوق الشاشة نفسها، فما كُتب فيها باقٍ (admin-core-8)
    await expect(a.locator('.reauth-overlay #loginEmail')).toBeVisible();
    await expect(a.locator('.reauth-overlay #loginEmail')).toHaveValue(OWNER.email);
    expect(await a.evaluate(() => [localStorage.getItem('mi_admin_v3'), sessionStorage.getItem('mi_admin_v3')])).toEqual([null, null]);
  });
});
