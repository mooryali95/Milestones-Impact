// الشريك بحسب المنتج، وشكل دخول المشارك الجديد: دخول المشارك وصفحة البرنامج شريكهما منظومة وحدها، والموقع العام شريكه
// في التذييل القيمة الغارقة وحدها. على 390 و1280: لا تمرير أفقي وaxe نظيف. وكل خطوات الدخول: عنوان واحد وفعل ذهبي واحد.
import { test, expect } from '@playwright/test';

const AXE = require.resolve('axe-core/axe.min.js');
const HOME = 'http://localhost:4301';
const APP = 'http://localhost:4304/';
const SIZES = [[390, 844], [1280, 800]];
const GOLD = 'rgb(217, 168, 90)';

async function axe(page, scope) {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async (s) => {
    const r = await window.axe.run(s ? { include: s } : document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
    if (!r.passes.length) return ['axe: لم يفحص شيئًا'];
    return r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`);
  }, scope);
}
const noSideScroll = (page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
const loaded = (img) => expect.poll(() => img.evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true);

// زر Google نفسه من Google، فمكتبته هنا بديل يرسم زرًا في المكان المخصص ويعيد رمزًا
const GSI = `window.google = { accounts: { id: { initialize(o) { this.o = o; }, renderButton(el) {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Google'; b.onclick = () => this.o.callback({ credential: 'a.e30.c' }); el.append(b); } } } };`;

async function openApp(page, { replies = {}, google = true, query = '' } = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route(/accounts\.google\.com/, (r) => (google ? r.fulfill({ contentType: 'text/javascript', body: GSI }) : r.abort()));
  await page.route(/functions\/v1\/leaders-api/, (r) => {
    const { action } = JSON.parse(r.request().postData() || '{}');
    return r.fulfill({ json: replies[action] || { success: true } });
  });
  await page.goto(APP + query);
  await expect(page.getByLabel('البريد الإلكتروني')).toBeVisible();
}
const golds = (page) => page.locator('.sgn-form').evaluate((f, gold) => [...f.querySelectorAll('.btn, .gbtn-face')]
  .filter((b) => b.getClientRects().length && getComputedStyle(b).backgroundColor === gold).map((b) => b.textContent.trim()), GOLD);
const toCode = async (page) => {
  await page.getByLabel('البريد الإلكتروني').fill('you@example.com');
  await page.getByRole('button', { name: 'إرسال رمز الدخول' }).click();
  await expect(page.getByLabel('رمز التحقق')).toBeFocused();
};

for (const [width, height] of SIZES) {
  test.describe(`بعرض ${width}`, () => {
    test.use({ viewport: { width, height } });

    test('دخول المشارك: منظومة وحدها، والعناصر كلها ظاهرة، وaxe نظيف', async ({ page }) => {
      await openApp(page);
      const partner = page.getByRole('link', { name: /بالشراكة مع/ });
      await expect(partner).toHaveCount(1);
      await expect(partner).toHaveAccessibleName('بالشراكة مع منظومة، يفتح في نافذة جديدة');
      await expect(partner).toHaveAttribute('href', 'https://manzoma.sa');
      await expect(partner).toHaveAttribute('target', '_blank');
      await expect(partner).toHaveAttribute('rel', 'noopener noreferrer');
      await loaded(partner.locator('img'));
      await expect(page.getByText('القيمة الغارقة')).toHaveCount(0);
      await expect(page.locator('a[href="https://sunkvalue.com"]')).toHaveCount(0);

      await expect(page.getByRole('heading', { level: 1 })).toHaveText('ابدأ رحلتك القيادية من التنفيذ إلى الأثر');
      await expect(page.getByRole('heading', { level: 2, name: 'تسجيل الدخول' })).toBeVisible();
      await expect(page.getByRole('img', { name: 'برنامج إدارة المشروعات للقادة' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'الدخول بمفتاح المرور' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'شاهد كيف تسير رحلتك' })).toBeVisible();
      const doors = page.getByRole('navigation', { name: 'لوحات أخرى' });
      await expect(doors.getByRole('link', { name: 'لوحة الخبير' })).toHaveAttribute('href', '/x');
      await expect(doors.getByRole('link', { name: 'لوحة الجهة' })).toHaveAttribute('href', '/org');
      await expect(page.locator('.foot').getByRole('link', { name: 'الخصوصية والشروط' })).toBeVisible();
      await noSideScroll(page);
      expect(await axe(page)).toEqual([]);
    });

    test('الذهبي لفعل واحد: Google أولًا، ثم زر البريد لمن كتب بريده، وعنوان واحد في كل خطوة', async ({ page }) => {
      await openApp(page, { replies: { 'auth.verify': { success: false, code: 'needs_name' } } });
      await expect(page.locator('.gbtn.ready')).toBeVisible();
      await expect.poll(() => golds(page)).toEqual(['المتابعة بحساب Google']);
      // زر Google بعرض النموذج كله
      const [g, f] = [await page.locator('.gbtn').boundingBox(), await page.locator('.sgn-form').boundingBox()];
      expect(Math.abs(g.width - f.width)).toBeLessThan(1);
      await page.getByLabel('البريد الإلكتروني').fill('you@example.com');
      await expect.poll(() => golds(page)).toEqual(['إرسال رمز الدخول']);
      expect(await axe(page)).toEqual([]);
      await toCode(page);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('أرسلنا لك رابطًا ورمزًا');
      await expect(page.getByRole('button', { name: 'بريد آخر' })).toBeVisible();
      await noSideScroll(page);
      expect(await axe(page)).toEqual([]);
      await page.getByLabel('رمز التحقق').fill('246810');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('أهلًا بك في البرنامج');
      await page.getByLabel('الاسم الكامل').fill('سارة الأحمد');
      await expect.poll(() => golds(page)).toEqual(['أنشئ حسابي']);
      await expect(page.getByRole('link', { name: /بالشراكة مع منظومة/ })).toBeVisible();
      await noSideScroll(page);
      expect(await axe(page)).toEqual([]);
      await page.getByRole('button', { name: 'ابدأ من جديد' }).click();
      await expect(page.getByRole('heading', { level: 2, name: 'تسجيل الدخول' })).toBeVisible();
    });

    test('حساب جديد من Google، ومن له لوحتان: كل شاشة بعنوان واحد وفعل ذهبي واحد', async ({ page }) => {
      await openApp(page, { replies: {
        'auth.google': { success: true, confirm_new: true, name: 'سارة الأحمد' },
        'auth.verify': { success: true, choose_role: true, roles: ['expert', 'org'] },
      } });
      await page.locator('.gbtn-hit button').click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('أهلًا سارة');
      await expect.poll(() => golds(page)).toEqual(['أنشئ حسابي مشاركًا']);
      expect(await axe(page)).toEqual([]);
      await page.getByRole('button', { name: 'رجوع' }).click();
      await toCode(page);
      await page.getByLabel('رمز التحقق').fill('246810');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('بريدك مسجل في دور آخر');
      await expect.poll(() => golds(page)).toHaveLength(1);
      await expect(page.getByRole('link', { name: /لوحة الجهة/ })).toBeVisible();
      await noSideScroll(page);
      expect(await axe(page)).toEqual([]);
    });

    test('بلا Google: زر البريد هو الذهبي. والجهة والخطأ يُقرآن بلا صندوق', async ({ page }) => {
      await openApp(page, { google: false, query: '?org=abc-1', replies: {
        'org.info': { success: true, org: { name: 'وزارة التجربة' } },
        'auth.start': { success: false, message: 'تعذّر الإرسال الآن. جرّب بعد دقيقة.' },
      } });
      await expect(page.locator('.gbtn')).toHaveCount(0);
      await expect(page.locator('.org-ribbon')).toContainText('وزارة التجربة');
      await page.getByLabel('البريد الإلكتروني').fill('you@example.com');
      await expect.poll(() => golds(page)).toEqual(['إرسال رمز الدخول']);
      await page.getByRole('button', { name: 'إرسال رمز الدخول' }).click();
      await expect(page.getByRole('alert')).toHaveText('تعذّر الإرسال الآن. جرّب بعد دقيقة.');
      await noSideScroll(page);
      expect(await axe(page)).toEqual([]);
    });

    for (const [name, path, mine, other] of [
      ['الرئيسية', '/', 'https://sunkvalue.com', 'https://manzoma.sa'],
      ['الخصوصية', '/privacy.html', 'https://sunkvalue.com', 'https://manzoma.sa'],
      ['المنصات', '/platforms/', 'https://sunkvalue.com', 'https://manzoma.sa'],
      ['صفحة برنامج القادة', '/leaders/', 'https://manzoma.sa', 'https://sunkvalue.com'],
    ]) {
      test(`تذييل «${name}»: شريكها وحده، وaxe نظيف`, async ({ page }) => {
        await page.route(/supabase\.co/, (r) => r.fulfill({ json: { success: true } }));
        await page.goto(HOME + path);
        const foot = page.locator('footer.footer');
        await foot.scrollIntoViewIfNeeded();
        await expect(foot.getByText('بالشراكة مع', { exact: true })).toBeVisible();
        await expect(foot.locator(`.footer__powered a[href="${mine}"]`)).toBeVisible();
        await expect(foot.locator('.footer__powered a')).toHaveCount(1);
        await expect(foot.locator(`a[href="${other}"]`)).toHaveCount(0);
        await loaded(foot.locator('.footer__powered img'));
        await expect(foot.getByText('القيمة الغارقة')).toHaveCount(mine.includes('sunkvalue') ? 1 : 0);
        await noSideScroll(page);
        expect(await axe(page, ['footer.footer'])).toEqual([]);
      });
    }

    test('«شركاؤنا» في الرئيسية: الشريكان وكل واحد بما هو شريك فيه', async ({ page }) => {
      await page.route(/supabase\.co/, (r) => r.fulfill({ json: { success: true } }));
      await page.goto(HOME);
      const s = page.locator('.ecosystem__partners');
      await s.scrollIntoViewIfNeeded();
      await expect(s.getByRole('link', { name: /شريك إدارة المشروعات للقادة منظومة/ })).toHaveAttribute('href', 'https://manzoma.sa');
      await expect(s.getByRole('link', { name: /شريك Milestone Impact القيمة الغارقة/ })).toHaveAttribute('href', 'https://sunkvalue.com');
      await expect(s).toHaveCSS('opacity', '1');
      expect(await axe(page, ['.ecosystem__partners'])).toEqual([]);
    });
  });
}

test('مساحة اللمس في الدخول 44 على الهاتف، والهاتف الضيق وبالعرض بلا تمرير أفقي', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openApp(page);
  await expect(page.locator('.gbtn.ready')).toBeVisible();
  await expect.poll(() => page.locator('.sgn').evaluate((s) => [...s.querySelectorAll('a, button, input')].filter((e) => !e.closest('.gbtn-hit'))
    // خانة «ابقني داخلًا»: مساحة لمسها سطرها كله (label)
    .map((e) => e.closest('label.keep-box') || e)
    .map((e) => [e.textContent || e.name, e.getBoundingClientRect()]).filter(([, r]) => r.height < 43.5 || r.width < 43.5).map(([t]) => t))).toEqual([]);
  await noSideScroll(page);
  await page.setViewportSize({ width: 667, height: 375 });
  await expect(page.getByRole('link', { name: /بالشراكة مع منظومة/ })).toBeInViewport();
  await noSideScroll(page);
});

// ── حالات الشاشة: كل قياس هنا كُسر مرة في المراجعة ──
const box = (page, sel) => page.locator(sel).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; });
const ORG = { 'org.info': { success: true, org: { name: 'وزارة التجربة للموارد البشرية والتنمية' } } };

for (const [width, height] of [[390, 844], [1440, 900]]) {
  test(`الدخول بحساب آخر بعرض ${width}: التنويه في أول الورقة لا فوق المشهد ولا تحت زر القائمة`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => localStorage.setItem('mi_leaders_session', 'tok-switch-00000000000000000000'));
    await page.route(/accounts\.google\.com/, (r) => r.abort());
    await page.route(/functions\/v1\/leaders-api/, (r) => (JSON.parse(r.request().postData() || '{}').action === 'me' ? r.abort('failed') : r.fulfill({ json: { success: true } })));
    await page.goto(APP);
    await expect(page.locator('.reconnect')).toBeVisible({ timeout: 45_000 });
    await page.getByRole('button', { name: 'ادخل بحساب آخر' }).click();
    const note = page.locator('.sgn-form .switch-note');
    await expect(note).toContainText('جلستك الحالية محفوظة على هذا الجهاز حتى تدخل بالحساب الآخر.');
    // المشهد أول ما في الصفحة، والتنويه تحته على الهاتف وبجانبه على الحاسوب
    await expect.poll(async () => (await box(page, '.sgn-scene')).top - (width < 600 ? 0 : (await box(page, '.topbar')).bottom)).toBeCloseTo(0, 0);
    await expect.poll(async () => { const [n, s] = [await box(page, '.switch-note'), await box(page, '.sgn-scene')]; return n.top >= s.bottom || n.right <= s.left; }).toBe(true);
    if (width > 600) await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
    expect(await axe(page)).toEqual([]);
    await note.getByRole('button', { name: 'رجوع' }).click();
    await expect(page.locator('.sgn')).toHaveCount(0);
  });
}

for (const [width, height] of [[601, 400], [800, 540], [768, 520], [860, 560], [800, 561]]) {
  test(`نافذة قصيرة ${width}×${height}: تخطيط واحد، ولا شيء تحت زر القائمة ولا تذييل بنصف العرض تحت المشهد`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openApp(page, { query: '?org=abc-1', replies: ORG });
    await expect(page.locator('.org-ribbon')).toBeVisible();
    const columns = height <= 560;
    // عمودان: ترويسة في مكانها فوق الورقة. أو عمود واحد: زر القائمة فوق المشهد والتذييل بعرض الصفحة
    await expect(page.locator('.topbar')).toHaveCSS('position', columns ? 'sticky' : 'absolute');
    await expect(page.locator('.foot')).toHaveCSS('position', columns ? 'absolute' : 'static');
    await expect.poll(async () => { const [f, s] = [await box(page, '.foot'), await box(page, '.sgn-scene')]; return columns ? f.right <= s.left + 1 : f.right - f.left; }).toBe(columns ? true : width);
    await expect.poll(async () => (await box(page, '.org-ribbon')).top >= (await box(page, '.topbar button')).bottom).toBe(true);
    await noSideScroll(page);
    await toCode(page);
    if (columns) await expect.poll(async () => Math.round((await box(page, '.sgn-scene')).bottom)).toBe(height);
    // الخانات الست داخل هامش الورقة، لا ملتصقة بحافة الشاشة
    await expect.poll(async () => (await box(page, '.sgn .code-input')).left).toBeGreaterThanOrEqual(23);
    await expect.poll(async () => (await box(page, '.sgn-form')).left).toBeGreaterThanOrEqual(23);
    await noSideScroll(page);
  });
}

test('شريط الانقطاع يأخذ من طول المشهد، فيبقى الشريك والتذييل في الشاشة الأولى', async ({ page, context }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page);
  await context.setOffline(true);
  await expect(page.locator('.offline-bar')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
  await expect(page.getByRole('link', { name: /بالشراكة مع منظومة/ })).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.foot a')).toBeInViewport({ ratio: 1 });
});

for (const [width, height] of [[601, 340], [640, 400], [844, 390]]) {
  test(`الهاتف بالعرض ${width}×${height}: معالم الطريق بعيدة عن شعار الشريك`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openApp(page);
    await expect.poll(async () => (await box(page, '.sgn-partner img')).left - (await box(page, '.sgn-road i')).right).toBeGreaterThanOrEqual(16);
  });
}

test('حواف الجهاز: لا شعار ولا سطر تحت الكاميرا بالعرض، ولا رابط تحت شريط الجهاز السفلي', async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 47, right: 47, bottom: 21 } });
  await openApp(page);
  for (const sel of ['.sgn-logo', '.sgn-line', '.sgn-partner']) await expect.poll(async () => 844 - (await box(page, sel)).right, { message: sel }).toBeGreaterThanOrEqual(47);
  await expect.poll(async () => (await box(page, '.sgn-form')).left).toBeGreaterThanOrEqual(47);
  await expect.poll(async () => 390 - (await box(page, '.sgn-partner img')).bottom).toBeGreaterThanOrEqual(21);
  await page.setViewportSize({ width: 390, height: 844 });
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34 } });
  await page.locator('.foot a').scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => { window.scrollTo(0, document.documentElement.scrollHeight); return window.innerHeight - document.querySelector('.foot a').getBoundingClientRect().bottom; })).toBeGreaterThanOrEqual(34);
});

test.describe('التباين العالي', () => {
  test.use({ forcedColors: 'active' });
  test('حقل البريد وحقل الرمز لهما حد ظاهر عند التركيز، وشعار الشريك يبقى على خلفيته الداكنة', async ({ page }) => {
    await openApp(page);
    const seen = async (f) => { await f.focus(); await expect(f).toHaveCSS('outline-style', 'solid'); await expect(f).toHaveCSS('outline-width', '2px'); await expect(f).not.toHaveCSS('outline-color', 'rgba(0, 0, 0, 0)'); };
    await seen(page.getByLabel('البريد الإلكتروني'));
    await expect(page.locator('.sgn-scene')).toHaveCSS('forced-color-adjust', 'none');
    await toCode(page);
    await seen(page.getByLabel('رمز التحقق'));
    await expect(page.getByLabel('رمز التحقق')).toHaveCSS('border-bottom-width', '1px');
  });
});

test('لوحتان للبريد نفسه: وصف الزر الثاني مقروء والمؤشر فوقه', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page, { replies: { 'auth.verify': { success: true, choose_role: true, roles: ['expert', 'org'] } } });
  await toCode(page);
  await page.getByLabel('رمز التحقق').fill('246810');
  const second = page.locator('[data-door="org"]');
  await expect(second).toContainText('مشاركو جهتك وتقدّمهم');
  await expect.poll(() => golds(page)).toHaveLength(1);
  await second.hover();
  await expect(second.locator('small')).toHaveCSS('opacity', '1');
  await expect.poll(() => second.evaluate((e) => e.getAnimations({ subtree: true }).length)).toBe(0);
  expect(await axe(page)).toEqual([]);
});
