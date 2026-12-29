// الكتاب الأم في بوابة الخبير على قارئ كتاب القائد (OpenBook.jsx، المرحلة 4 من تصور الكتب)، بوظائف القارئ كلها كما كانت.
// القارئ، المرحلة 3 (تصور «فصل خبراء الرحلة عن لجان المحتوى» §4.4 و§6): «تابع القراءة» تستأنف الباب الأول وقسمه،
// و«Aa» للخط وحجمه ومسافاته وأوضاعه محفوظة لكل قارئ، والبحث بلا تشكيل، والعلامات، ومناطق اللمس 44 بكسل. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const PORTAL = 'http://localhost:4304/x';
const XP_TOKEN = 'x'.repeat(40);
const SHOTS = process.env.READER_SHOTS;
const PLEDGE = ['أطّلع على الكتاب الأم بصفتي عضوًا في لجنة مراجعته، وما فيه سري لا أنقله ولا أشاركه خارج اللجنة.'];
const id = (n) => `00000000-0000-4000-8000-0000000000${n}`;
const PARA = 'المعلم في هذه المنهجية **نقطة قرار** يقف عندها الفريق ليسأل: هل ما زالت القيمة التي بدأنا من أجلها قائمة، وهل نستمر أم نعدّل المسار أم نتوقف؟ ومن غير هذا السؤال يتحول المعلم إلى تاريخ يمر في الخطة.';
const LONG = ['المدخل', 'إدارة المخاطر', 'الأسئلة الأربعة', 'الخلاصة'].map((t, i) => `## ${t}\n\n${i === 1 ? 'إدارةُ المخاطرِ مسؤوليةُ الفريقِ كلِّه. ' : ''}${PARA}\n\n${PARA}\n\n${PARA}\n\n${PARA}`).join('\n\n');
const chapter = (n, dimension, title, md) => ({ id: id(n), dimension, chapter_key: `k${n}`, sort: 1, title, min_level: 'beginner', md, quiz_md: '', reflection: '', updated_at: '2026-11-10T00:00:00Z' });
// أشكال الكتاب ذات الكتل الداكنة والأرباع البيضاء، كما في leadership_3_ch2.md، لفحص التباين في الدافئ والليلي
const FIGS = ['@chain سلسلة الاستجابة', 'تلقي الأمر: استقبال التوجيه بدقة.', 'التفهم: تحليل المقصود.', 'الأولوية: موقع المهمة.', '',
  '@pyramid هرم الأثر', 'الغاية: لماذا نعمل.', 'النتائج: ما يتغير.', 'الأنشطة: ما نفعله.', '',
  '@matrix مصفوفة القرار', 'محاور: الأثر | الجهد', 'نفّذ الآن: أثر مرتفع.', 'خطط له: يحتاج جهدًا.', 'فوّض: أثر محدود.', 'أجّل: لا يستحق الآن.', '',
  '@layers طبقات المنظومة', 'القيم: ما لا يتغير.', 'العمليات: كيف نعمل.', ''].join('\n');
const CHAPTERS = [chapter('a1', 'milestone', 'تمهيد المعالم', LONG), chapter('a2', 'milestone', 'خاتمة المعالم', `## الخلاصة\n\nنص قصير.\n\n${FIGS}`), chapter('b1', 'impact', 'تمهيد الأثر', '## المدخل\n\nنص الأثر.')];
const book = (email) => ({
  success: true, version: 'v3.1', generated_at: '2026-11-16T10:00:00Z', share: null, comments_ready: true,
  viewer: { kind: 'expert', name: 'د. هند الشمري', role: 'لجنة المحتوى', email, write: true, resolve: false, watermark: `د. هند الشمري · ${email}`, seat: ['milestone'] },
  chapters: CHAPTERS, comments: [], counts: { total: 0, byModule: {}, bySection: {} },
});

async function mount(page, who = { email: 'h@x.com' }, legacy = null) {
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'xp.dashboard') return route.fulfill({ json: { success: true, content_only: true, consent_needed: false, book_access: true, pledge_needed: false, pledge: PLEDGE, switch_to: [], expert: { full_name: 'د. هند الشمري', email: who.email, roles: [], committees: ['content'], dimensions: ['milestone'], status: 'active' } } });
    if (b.action === 'xp.book') return route.fulfill({ json: book(who.email) });
    return route.fulfill({ json: { success: false, message: `غير متوقع: ${b.action}` } });
  });
  // legacy: المفتاح القديم المشترك على الجهاز (موضع برقم ترتيب) كما تركه إصدار سابق، يُزرع قبل أول تحميل
  await page.addInitScript(([t, old]) => { localStorage.setItem('mi_leaders_expert_session', t); if (!sessionStorage.getItem('mb-fresh')) { Object.keys(localStorage).filter((k) => k.startsWith('mi-master-book')).forEach((k) => localStorage.removeItem(k)); if (old) localStorage.setItem('mi-master-book', old); sessionStorage.setItem('mb-fresh', '1'); } }, [XP_TOKEN, legacy && JSON.stringify(legacy)]);
  await page.goto(PORTAL);
  await expect(page.locator('.ob-home')).toBeVisible();
}
const title = (page) => page.locator('.ob h1');
const start = async (page) => { await page.getByRole('button', { name: 'افتح الكتاب', exact: true }).click(); await expect(title(page)).toHaveText('تمهيد المعالم'); };
const foot = (page) => page.getByRole('navigation', { name: 'التنقل بين الأبواب' });
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('mi-master-book:'))) || '{}'));
const view = async (page) => { await page.getByRole('button', { name: 'إعدادات القراءة' }).click(); return page.getByRole('dialog', { name: 'إعدادات القراءة' }); };
const choose = async (dlg, group, name) => { const g = dlg.getByRole('radiogroup', { name: group, exact: true }); await g.getByRole('radio', { name, exact: true }).check({ force: true }); };
const toSection = async (page, name) => { await page.locator('.br-now').click(); await page.getByRole('dialog').locator('.br-secs').getByRole('button', { name }).click(); };

test('«تابع القراءة» في الباب الأول: تظهر بعد فتحه وتعود إلى القسم الذي بلغه القارئ', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount(page);
  // لم يُفتح باب بعد: «افتح الكتاب» لا «تابع القراءة»
  await expect(page.getByRole('button', { name: 'تابع القراءة' })).toHaveCount(0);
  await start(page);
  await toSection(page, 'الأسئلة الأربعة');
  await expect.poll(async () => (await saved(page)).pos).toEqual({ id: id('a1'), section: 'الأسئلة الأربعة' });
  // فتح البوابة من جديد بلا رابط الباب (الرابط نفسه يعيد الباب مباشرة، leaders-reader-link.spec.js)
  await page.goto(PORTAL);
  // الباب الأول ترتيبه 0، وكانت العلة أن 0 لا يُعد موضعًا
  await expect(page.locator('.br-art')).toContainText('توقفت هنا، قسم الأسئلة الأربعة');
  await page.getByRole('button', { name: 'تابع القراءة' }).click();
  await expect(title(page)).toHaveText('تمهيد المعالم');
  await expect(page.locator('.br-now')).toHaveText('الأسئلة الأربعة');
  const top = () => page.getByRole('heading', { name: /الأسئلة الأربعة/ }).evaluate((el) => Math.round(el.getBoundingClientRect().top));
  await expect.poll(top).toBeLessThan(220);
  expect(await top()).toBeGreaterThan(0);
});

test('«إعدادات القراءة»: الخط والحجم والمسافات والورق تُطبَّق فورًا وتُحفظ لهذا القارئ وحده', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await mount(page);
  await start(page);
  const p = page.locator('.bt p').first();
  // القرار 9: نسخ بحجم 18 افتراضيًا
  await expect.poll(() => p.evaluate((el) => getComputedStyle(el).fontSize)).toBe('18px');
  expect(await p.evaluate((el) => getComputedStyle(el).fontFamily)).toContain('Noto Naskh Arabic');
  let dlg = await view(page);
  const line = () => p.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight) / parseFloat(getComputedStyle(el).fontSize));
  const before = await line();
  await choose(dlg, 'الحجم', 'كبير');
  await choose(dlg, 'الأسطر', 'واسعة');
  await choose(dlg, 'الورق', 'ليلي');
  await expect.poll(() => p.evaluate((el) => getComputedStyle(el).fontSize)).toBe('20px');
  expect(await line()).toBeGreaterThan(before);
  // الورق الليلي: خلفية داكنة ومتن فاتح، والعلامة المائية باقية
  await expect(page.locator('.bt[data-paper="night"]')).toHaveCount(1);
  await expect(page.locator('.mb-wm')).toHaveCount(1);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/reader-aa-night.png` });
  await choose(dlg, 'الخط', 'كوفي');
  await expect.poll(() => p.evaluate((el) => getComputedStyle(el).fontFamily)).toContain('Noto Kufi Arabic');
  await dlg.getByRole('button', { name: 'أغلق' }).click();
  await page.goto(PORTAL);
  await page.getByRole('button', { name: 'تابع القراءة' }).click();
  await expect.poll(() => p.evaluate((el) => getComputedStyle(el).fontSize)).toBe('20px');
  await expect(page.locator('.bt[data-paper="night"]')).toHaveCount(1);
  await ctx.close();
  // قارئ آخر على الجهاز نفسه: تفضيلاته وموضعه له، فيبدأ بالافتراضي ومن «افتح الكتاب»
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const other = await ctx2.newPage();
  await mount(other, { email: 'z@x.com' });
  await expect(other.getByRole('button', { name: 'افتح الكتاب', exact: true })).toBeVisible();
  await ctx2.close();
});

test('البحث بلا تشكيل ولا همزات، بمقتطف حول ما طابق', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mount(page);
  await page.getByRole('button', { name: 'ابحث في الكتاب' }).click();
  const box = page.getByRole('searchbox', { name: 'بحث في الكتاب' }), hit = page.locator('.br-hits button');
  // «اداره المخاطر» بلا همزة وبهاء، والمتن «إدارةُ المخاطرِ» بالحركات
  await box.fill('اداره المخاطر');
  await expect(hit.filter({ hasText: 'إدارة المخاطر' }).first()).toBeVisible();
  await expect(page.locator('.br-hits mark').first()).toHaveText(/إدارة(ُ)? المخاطر/);
  await box.fill('المُعْلِم');
  await hit.filter({ hasText: 'الخلاصة' }).first().click();
  await expect(title(page)).toHaveText('تمهيد المعالم');
  await expect(page.locator('.br-now')).toHaveText('الخلاصة');
});

test('العلامات: أدوات القسم تضعها وتزيلها، وتظهر في صفحة المحتويات وتنقل إليها', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mount(page);
  await start(page);
  const tools = () => page.getByRole('button', { name: 'أدوات القسم: الخلاصة' }).click();
  await tools();
  await page.getByRole('dialog').getByRole('button', { name: 'ضع علامة' }).click();
  await foot(page).getByRole('button', { name: /^التالي/ }).click();
  await expect(title(page)).toHaveText('خاتمة المعالم');
  await page.locator('.br-toc-go').click();
  await page.getByRole('button', { name: /^علاماتي/ }).click();
  const marks = page.getByRole('dialog', { name: 'علاماتي' });
  await expect(marks).toContainText('تمهيد المعالم');
  await marks.getByRole('button', { name: /^الخلاصة/ }).click();
  await expect(title(page)).toHaveText('تمهيد المعالم');
  await expect(page.locator('.br-now')).toHaveText('الخلاصة');
  await tools();
  await page.getByRole('dialog').getByRole('button', { name: 'أزل العلامة' }).click();
  await page.locator('.br-toc-go').click();
  await expect(page.getByRole('button', { name: /^علاماتي/ })).toHaveCount(0);
});

test('مناطق اللمس: كل زر ظاهر في الكتاب ولوحاته 44 بكسل على الأقل على الهاتف', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mount(page);
  // زر أدوات القسم داخل سطر عنوانه: مساحة لمسه أوسع من رسمه بـ::after، فتُقاس بها
  const small = async (scope) => scope.locator('button:visible').evaluateAll((els) => els
    .map((el) => { const r = el.getBoundingClientRect(), a = getComputedStyle(el, '::after'); const grow = a.content !== 'none' && a.position === 'absolute'; return { t: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30), h: Math.round(Math.max(r.height, grow ? parseFloat(a.height) || 0 : 0)), w: Math.round(Math.max(r.width, grow ? parseFloat(a.width) || 0 : 0)) }; })
    .filter((x) => x.h < 44 || x.w < 44));
  expect(await small(page.locator('.ob-home'))).toEqual([]);
  await start(page);
  expect(await small(page.locator('.br-r'))).toEqual([]);
  if (SHOTS) { await page.waitForTimeout(600); await page.screenshot({ path: `${SHOTS}/reader-page-mobile.png` }); }
  await page.locator('.br-now').click();
  expect(await small(page.locator('dialog[open]'))).toEqual([]);
});

test('المفتاح القديم المشترك: يُمسح ولا يُنقل، فيبدأ القارئ من «افتح الكتاب» بالمستوى والنطاق الافتراضيين', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mount(page, { email: 'h@x.com' }, { idx: 0, level: 'advanced', scope: 'part' });
  await expect(page.getByRole('button', { name: 'افتح الكتاب', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'تابع القراءة' })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('mi-master-book'))).toBeNull();
  await start(page);
  const mine = await saved(page);
  expect([mine.level, mine.scope]).toEqual(['all', 'book']);
});

test('أشكال الكتاب في الدافئ والليلي: نص الكتل والعناوين داخلها مقروء (4.5:1 على الأقل)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mount(page);
  await start(page);
  await foot(page).getByRole('button', { name: /^التالي/ }).click();
  await expect(title(page)).toHaveText('خاتمة المعالم');
  await expect(page.locator('.bt .f-chain .node').first()).toBeVisible();
  const worst = () => page.evaluate(() => {
    const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const bgOf = (el) => { for (let n = el; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length === 3 || c[3] > 0) return c.slice(0, 3); } return [255, 255, 255]; };
    const sel = '.f-chain .node, .f-chain .node b, .f-pyramid .lvl:not(:first-child), .f-pyramid .lvl:not(:first-child) b, .f-matrix .q, .f-matrix .q b, .f-layers .ly, .f-layers .ly b';
    return [...document.querySelectorAll(`.bt :is(${sel})`)].map((el) => {
      const a = lum(rgb(getComputedStyle(el).color).slice(0, 3)); const b = lum(bgOf(el));
      return { t: el.textContent.trim().slice(0, 16), r: Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 10) / 10 };
    }).sort((x, y) => x.r - y.r)[0];
  });
  for (const theme of ['دافئ', 'ليلي']) {
    const dlg = await view(page);
    await choose(dlg, 'الورق', theme);
    await dlg.getByRole('button', { name: 'أغلق' }).click();
    const w = await worst();
    expect(w.r, `${theme}: ${w.t}`).toBeGreaterThanOrEqual(4.5);
  }
  if (SHOTS) { await page.locator('.bt .f-matrix').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${SHOTS}/reader-figures-night.png` }); }
});

test('السحب الأفقي: يقلب الباب على النص باتجاه الكتاب العربي، ولا يقلبه داخل شريط يتمرر أفقيًا', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mount(page);
  await start(page);
  // شريط يتمرر أفقيًا بـ overflow-x وحده (لا يطابق قائمة المحددات): فرع الفيض في inHScroll
  await page.evaluate(() => {
    const w = document.createElement('div'); w.id = 'wide'; w.style.cssText = 'overflow-x:auto;max-width:100%';
    w.innerHTML = '<div style="width:1200px;height:60px">شريط عريض</div>';
    document.querySelector('.bt p').after(w);
  });
  // الصفحة التالية في كتاب عربي تأتي من اليسار، فيُسحب النص يمينًا كما في كتاب المشارك
  const swipe = (target) => page.evaluate((sel) => {
    const el = document.querySelector(sel); const r = el.getBoundingClientRect();
    const y = r.top + Math.min(20, r.height / 2); const x0 = 40;
    const t = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [t(x0)], changedTouches: [t(x0)] }));
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], changedTouches: [t(x0 + 160)] }));
  }, target);
  await page.locator('#wide').scrollIntoViewIfNeeded();
  await swipe('#wide > div');
  await page.waitForTimeout(300);
  await expect(title(page)).toHaveText('تمهيد المعالم');
  await swipe('.bt p');
  await expect(title(page)).toHaveText('خاتمة المعالم');
});
