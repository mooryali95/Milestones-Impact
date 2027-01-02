// القائمة والأسماء (المرحلة 6، 2026-12-26): لوحة «كل الأقسام» نافذة تُفتح وتُصفّى بالاسم القديم وتعيد التركيز، وعدد القسم رابط إلى
// قائمته مصفّاة، والشهادات بابها «الأثر والتحليل»، و«إعداد الوثيقة» من المبادرات، و«المزيد» على الهاتف. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { capstoneConfig, CAPSTONE_DEFAULTS, BLOCKABLE_CHECKS, effectiveRubric, RUBRIC_LEVEL_NAMES_AR } from '../supabase/functions/leaders-api/capstone.js';
import { goSection, openLaNav } from './support/la-nav.js';

const BASE = 'http://localhost:4303/';
const DESKTOP = { width: 1440, height: 900 }, PHONE = { width: 390, height: 844 };
const day = (n) => new Date(Date.now() - n * 864e5).toISOString();
const item = (kind, id, title, tab) => ({ kind, kind_ar: 'x', id, title, sub: '', at: day(2), days: 2, late: false, to: { tab, id } });
const INBOX = {
  success: true, total: 4, late: 0, skipped: [], capped: [], counts: { approval: 1, model: 3 },
  by_tab: { participants: { n: 1, late: 0 }, handbook: { n: 3, late: 0 } },
  items: [item('approval', 'p1', 'سارة الأحمد', 'participants'), ...['m1', 'm2', 'm3'].map((id, i) => item('model', id, `نموذج رقم ${i + 1}`, 'handbook'))],
};
const PROGRAM = { id: 'pa', name: 'برنامج القادة', is_default: true, requirements: 4, versions: [] };

async function setup(page, hash, { size = DESKTOP, replies = {}, role = 'super_admin', store = {} } = {}) {
  await page.setViewportSize(size);
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    const base = {
      'admin.inbox': INBOX, 'admin.orgs': { success: true, orgs: [], unassigned: {} }, 'admin.participants': { success: true, participants: [] },
      'admin.reviews': { success: true, pending_approval: [], submitted: [] },
      'admin.certificates': { success: true, checks: 0, certificates: [] },
      'admin.cert-settings': { success: true, settings: { enabled: true, program_ar: 'برنامج القادة', program_en: 'Leaders Program', hours: 48, signatory: null } },
      'admin.programs': { success: true, programs: [PROGRAM], cohorts: [], organizations: [] },
      'admin.capstones': { success: true, rows: [], capstones: [], total: 0, page: 1, per: 50, pages: 1, counts: { stages: {}, flags: {} }, facets: {}, ids: [], summary: { turns: {} } },
      'admin.capstone-settings': { success: true, settings: capstoneConfig({}), custom: {}, defaults: CAPSTONE_DEFAULTS, blockable: BLOCKABLE_CHECKS,
        rubric_base: effectiveRubric(null).map((x) => ({ key: x.key, title: x.title, dimension: x.dimension, anchors: x.anchors })), rubric_limits: { min: 4, max: 6 }, rubric_levels: RUBRIC_LEVEL_NAMES_AR,
        rubric_lock: { locked: false, reason_min: 10 }, weights_preview: null, grace_days: 30, preview: [], ai_gate: null },
    };
    const x = replies[b.action];
    return r.fulfill({ json: (typeof x === 'function' ? x(b) : x) ?? base[b.action] ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(BASE);
  await page.evaluate(([roleId, extra]) => {
    localStorage.clear();
    for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, v);
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'you@example.com', role_id: roleId }, ts: Date.now() }));
  }, [role, store]);
  await page.goto(BASE + hash);
  await page.reload();
}
const WAS = [['الرؤية الشاملة', 'مواضع التعثر'], ['جدول التقدم الموحد', 'تقدم الدفعات'], ['مركز البريد', 'البريد'], ['قياس الأثر', 'الأثر والتحليل'], ['التحليل العام', 'الأثر والتحليل'], ['كتاب القائد', 'تحرير الكتاب والاختبارات'], ['الكتاب الأم', 'مراجعة الكتاب وإصداره']];
const side = (page) => page.getByRole('navigation', { name: 'أقسام تطبيق القادة' });
const more = (page) => side(page).getByRole('button', { name: /^كل الأقسام/ });
const panel = (page) => page.getByRole('dialog', { name: 'كل الأقسام' });
const noHScroll = (page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

test('اللوحة: تُصفّى بالاسم القديم، وEsc يمسح ثم يغلق ويعيد التركيز، وTab يبقى داخلها، وتُغلق بلمسة خارجها', async ({ page }) => {
  await setup(page, '#/leaders/participants', { store: { 'la.nav.more.v1': '1' } });
  await expect(more(page)).toHaveAttribute('aria-expanded', 'false');
  await more(page).click();
  const all = panel(page), find = all.getByRole('searchbox', { name: 'ابحث في الأقسام' });
  await expect(more(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(find).toBeFocused();
  // ما كان القسم يُعرف به يوصل إليه أول النتائج (وEnter يفتح أولها)، والاسم الظاهر هو الجديد
  const results = all.getByRole('list', { name: 'نتائج البحث' }).getByRole('button');
  for (const [old, now] of WAS) {
    await find.fill(old);
    await expect(results.first().locator('span').first(), old).toHaveText(now);
    await expect(all.getByRole('button', { name: old, exact: true }), old).toHaveCount(0);
  }
  await find.fill('لا وجود له');
  await expect(all.getByText('لا قسم بهذا الاسم.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(find).toHaveValue('');
  await expect(all).toBeVisible();
  // الدوران داخل اللوحة من أولها إلى آخرها والعكس
  await expect(find).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('#side-all'))).toBe(true);
  await page.keyboard.press('Tab');
  await expect(find).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(all).toHaveCount(0);
  await expect(more(page)).toBeFocused();
  // لمسة على القائمة بجوارها تغلقها
  await more(page).click();
  await expect(all).toBeVisible();
  await side(page).getByRole('button', { name: /^المبادرات/ }).click();
  await expect(all).toHaveCount(0);
  await expect(page).toHaveURL(/#\/leaders\/capstones/);
});

test('التنقل من اللوحة: يفتح القسم ويغلقها ويضيء سطره، ورجوع المتصفح يعيد ما قبله، وCtrl K يعمل', async ({ page }) => {
  await setup(page, '#/leaders/participants');
  await more(page).click();
  await panel(page).getByRole('searchbox').fill('مركز البريد');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/leaders\/mailcenter/);
  await expect(panel(page)).toHaveCount(0);
  await expect(side(page).getByRole('button', { name: 'البريد', exact: true })).toHaveAttribute('aria-current', 'page');
  await goSection(page, 'بنك المحتوى');
  await expect(page).toHaveURL(/#\/leaders\/content/);
  await expect(side(page).getByRole('button', { name: 'بنك المحتوى' })).toHaveAttribute('aria-current', 'page');
  await more(page).click();
  await expect(panel(page).getByRole('button', { name: 'بنك المحتوى' })).toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expect(page).toHaveURL(/#\/leaders\/mailcenter/);
  await expect(panel(page)).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/#\/leaders\/participants/);
  await page.keyboard.press('Control+k');
  const find = page.getByRole('dialog').getByRole('combobox');
  await expect(find).toBeFocused();
  // والاسم القديم يقدّم صاحبه هنا أيضًا
  for (const [old, now] of WAS) {
    await find.fill(old);
    await expect(page.getByRole('dialog').getByRole('option').first().locator('b'), old).toHaveText(now);
  }
  await find.fill('الكتاب الأم');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/leaders\/book/);
});

for (const width of [768, 1024]) {
  test(`صف الأقسام على ${width}: كل عدد هدف 44 في 44 لا يعلو جاره، ويفتح قائمته لا القسم`, async ({ page }) => {
    await setup(page, '#/leaders/capstones', { size: { width, height: 900 } });
    await expect(side(page).getByRole('link', { name: /«المشاركون»: 1 بانتظارك/ })).toBeVisible();
    const seen = await side(page).evaluate((nav) => [...nav.querySelectorAll('a.side-n')].map((a) => {
      const r = a.getBoundingClientRect(), b = a.parentElement.querySelector('button').getBoundingClientRect();
      return { w: r.width >= 44, h: r.height >= 43.5, over: Math.min(r.right, b.right) - Math.max(r.left, b.left) > 0.5 };
    }));
    expect(seen).toEqual([{ w: true, h: true, over: false }, { w: true, h: true, over: false }]);
    // اللمسة على حافة الهدف البعيدة عن الرقم تبقى للعدد
    const link = side(page).getByRole('link', { name: /«المشاركون»: 1 بانتظارك/ });
    await link.click({ position: { x: 3, y: 22 } });
    await expect(page).toHaveURL(/#\/leaders\/waiting\?tab=participants$/);
  });
}

for (const [tab, name] of [['book', 'مراجعة الكتاب وإصداره'], ['handbook', 'تحرير الكتاب والاختبارات']]) {
  test(`أضيق هاتف (320): عنوان «${name}» يلتف ولا يُقص ولا تتسع الصفحة`, async ({ page }) => {
    await setup(page, `#/leaders/${tab}`, { size: { width: 320, height: 700 }, replies: {
      'admin.catalog': { success: true, handbook_modules: [], learning_models: [], tracks: [] },
      'admin.handbook': { success: true, modules: [], models: [], frames: [] },
    } });
    const h1 = page.getByRole('heading', { level: 1, name });
    await expect(h1).toBeVisible();
    await noHScroll(page);
    await expect.poll(() => h1.evaluate((x) => { const r = x.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth && x.scrollWidth <= x.clientWidth + 1; })).toBe(true);
  });
}

for (const size of [{ width: 1024, height: 768 }, { width: 1280, height: 600 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
  test(`اللوحة على ${size.width}×${size.height}: كل بند يُبلغ بتمريرها، والصفحة تحتها لا تتحرك`, async ({ page }) => {
    await setup(page, '#/leaders/participants', { size });
    const all = await openLaNav(page);
    const last = all.getByRole('button').last();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 1 });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await noHScroll(page);
    // لا نص دون 14 نقطة
    const small = await all.evaluate((el) => [...el.querySelectorAll('button, a, h2, small, span')].filter((x) => x.offsetParent && !x.closest('.sr-only') && x.textContent.trim() && parseFloat(getComputedStyle(x).fontSize) < 14).map((x) => x.textContent));
    expect(small).toEqual([]);
  });
}

test('عدد القسم رابط: قائمته وحدها باسمها، ويبقى مع التحديث، و«اعرض القائمة كلها» تعيدها، والصفر بلا رقم', async ({ page }) => {
  await setup(page, '#/leaders/programs');
  // في العمود
  const people = side(page).getByRole('link', { name: 'اعرض ما ينتظر في «المشاركون»: 1 بانتظارك' });
  await expect(people).toHaveText('1');
  await expect(side(page).getByRole('link', { name: /في «الجهات»/ })).toHaveCount(0);
  await people.click();
  await expect(page).toHaveURL(/#\/leaders\/waiting\?tab=participants$/);
  await expect(page.getByText('من قسم «المشاركون» وحده.')).toBeVisible();
  await expect(page.getByText('سارة الأحمد')).toBeVisible();
  await expect(page.getByText('نموذج رقم 1')).toHaveCount(0);
  // ومن اللوحة، والقائمة نفسها مفتوحة: تتبدل التصفية وتُغلق اللوحة
  await more(page).click();
  await panel(page).getByRole('link', { name: 'اعرض ما ينتظر في «تحرير الكتاب والاختبارات»: 3 بانتظارك' }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(page).toHaveURL(/#\/leaders\/waiting\?tab=handbook$/);
  await expect(page.getByText('نموذج رقم 3')).toBeVisible();
  await expect(page.getByText('سارة الأحمد')).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('من قسم «تحرير الكتاب والاختبارات» وحده.')).toBeVisible();
  await expect(page.getByText('سارة الأحمد')).toHaveCount(0);
  await page.getByRole('button', { name: 'اعرض القائمة كلها' }).click();
  await expect(page).toHaveURL(/#\/leaders\/waiting$/);
  await expect(page.getByText('سارة الأحمد')).toBeVisible();
  await expect(page.getByText('نموذج رقم 1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'اعرض القائمة كلها' })).toHaveCount(0);
});

test('حسم آخر بنود القسم: تُسمّى القائمة الفارغة بقسمها وما بقي في غيره، والفعل يعيد القائمة كلها', async ({ page }) => {
  let box = INBOX;
  await setup(page, '#/leaders/programs', { replies: { 'admin.inbox': () => box } });
  await side(page).getByRole('link', { name: /«المشاركون»: 1 بانتظارك/ }).click();
  await expect(page.getByText('سارة الأحمد')).toBeVisible();
  box = { ...INBOX, total: 3, late: 1, counts: { model: 3 }, by_tab: { handbook: { n: 3, late: 1 } }, items: INBOX.items.slice(1).map((x, i) => ({ ...x, late: !i })) };
  await page.evaluate(() => window.dispatchEvent(new Event('mi:pending')));
  await expect(page.getByRole('heading', { name: 'لا شيء ينتظر في «المشاركون»' })).toBeVisible();
  await expect(page.getByText('في الأقسام الأخرى 3 قرارات تنتظرك، واحد منها تأخر')).toBeVisible();
  await expect(page.getByText('كل القرارات محسومة.')).toHaveCount(0);
  await page.getByRole('button', { name: 'اعرض القائمة كلها' }).click();
  await expect(page).toHaveURL(/#\/leaders\/waiting$/);
  await expect(page.getByText('نموذج رقم 1')).toBeVisible();
});

test('الشهادات: بابها من «الأثر والتحليل» والرجوع إليه، والرابطان القديم والمباشر يفتحانها', async ({ page }) => {
  await setup(page, '#/leaders/impact');
  await expect(side(page).getByRole('button', { name: 'الأثر والتحليل' })).toHaveAttribute('aria-current', 'page');
  await page.locator('.stg').getByRole('link', { name: 'الشهادات' }).click();
  await expect(page).toHaveURL(/#\/leaders\/certs/);
  const back = page.locator('.stg').getByRole('button', { name: 'الأثر والتحليل' });
  await expect(back).toBeVisible();
  await back.click();
  await expect(page).toHaveURL(/#\/leaders\/impact/);
  await page.goBack();
  await expect(page).toHaveURL(/#\/leaders\/certs/);
  await page.goto(`${BASE}#/leaders/certificates`);
  await expect(page).toHaveURL(/#\/leaders\/certs/);
  await expect(side(page).getByRole('button', { name: 'الشهادات' })).toHaveAttribute('aria-current', 'page');
});

test('«إعداد الوثيقة» من المبادرات: برنامج واحد يفتح النافذة بلا سؤال، ويعود التركيز، وبرنامجان يُسأل عنهما', async ({ page }) => {
  let programs = [PROGRAM];
  await setup(page, '#/leaders/capstones', { replies: { 'admin.programs': () => ({ success: true, programs, cohorts: [], organizations: [] }) } });
  const open = page.getByRole('button', { name: 'إعداد الوثيقة' });
  await open.click();
  const dlg = page.getByRole('dialog', { name: 'وثيقة المبادرة' });
  await expect(dlg.getByTestId('capstone-presets')).toBeVisible();
  await expect(page.getByText('إعداد وثيقة أي برنامج؟')).toHaveCount(0);
  await expect(dlg.getByRole('button', { name: 'حفظ', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
  await expect(open).toBeFocused();
  programs = [PROGRAM, { ...PROGRAM, id: 'pb', name: 'برنامج التنفيذيين', is_default: false }];
  await open.click();
  const ask = page.getByRole('dialog', { name: 'إعداد الوثيقة' });
  await expect(ask.getByRole('heading', { name: 'إعداد وثيقة أي برنامج؟' })).toBeVisible();
  await ask.getByRole('button', { name: /برنامج التنفيذيين/ }).click();
  await expect(dlg).toContainText('برنامج التنفيذيين');
  await expect(dlg.getByTestId('capstone-presets')).toBeVisible();
});

test('وقت التقديم في «وثيقة المبادرة» على هاتف داكن: التنبيه نص بلا صندوق، ولا سطح خلف الجدول', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  const row = { level: 'advanced', minutes: { project: 180, program: 240, portfolio: 300 }, target: 240, over: true };
  await setup(page, '#/leaders/capstones', { size: PHONE, replies: { 'admin.capstone-settings': { success: true, settings: capstoneConfig({}), custom: {}, defaults: CAPSTONE_DEFAULTS, blockable: BLOCKABLE_CHECKS,
    rubric_base: effectiveRubric(null), rubric_limits: { min: 4, max: 6 }, rubric_levels: RUBRIC_LEVEL_NAMES_AR, rubric_lock: { locked: false, reason_min: 10 }, weights_preview: null, grace_days: 30, preview: [row], ai_gate: null } } });
  await page.waitForFunction(() => document.documentElement.dataset.mobileUi === 'on');
  await page.locator('.stg').getByRole('button', { name: 'المزيد' }).click();
  await page.getByRole('button', { name: 'إعداد الوثيقة' }).click();
  const dlg = page.getByRole('dialog', { name: 'وثيقة المبادرة' });
  await dlg.getByText('الوقت المحسوب للتقديم الأول').click();
  const note = dlg.getByText('يتجاوز بأكثر من 20٪');
  await expect(note).toBeVisible();
  for (const x of [note, dlg.locator('.sd-table:has(.la-err)')]) {
    await expect(x).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(x).toHaveCSS('background-image', 'none');
    await expect(x).toHaveCSS('padding', '0px');
  }
});

test('الهاتف 390: «المزيد» بمحتوى اللوحة نفسه، أهداف 44 ونص 14، وإغلاق ظاهر، والصفحة في موضعها، وعدد القسم يصفّي', async ({ page }) => {
  const people = Array.from({ length: 30 }, (_, i) => ({ id: `q${i}`, full_name: `مشارك رقم ${i + 1}`, email: `you${i}@example.com`, status: 'active', placements: [], created_at: day(i) }));
  await setup(page, '#/leaders/participants', { size: PHONE, replies: { 'admin.participants': { success: true, participants: people } } });
  await page.waitForFunction(() => document.documentElement.dataset.mobileUi === 'on');
  const bar = page.getByRole('navigation', { name: 'التنقل السريع' });
  const open = bar.getByRole('button', { name: /المزيد/ });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 300)).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 200));
  await open.click();
  const all = panel(page);
  await expect(all).toBeVisible();
  await expect(open).toHaveAttribute('aria-expanded', 'true');
  for (const g of ['المتابعة', 'المحتوى', 'التشغيل', 'المنصات الأخرى']) await expect(all.getByRole('region', { name: g })).toBeVisible();
  // ما ليس في الشريط السفلي ظاهر هنا، وبنود الشريط لا تتكرر
  for (const n of ['الجهات', 'الخبراء', 'الأثر والتحليل', 'البريد', 'طلبات التواصل']) await expect(all.getByRole('button', { name: n, exact: true })).toHaveCount(1);
  await expect(all.getByRole('button', { name: 'المشاركون', exact: true })).toHaveCount(0);
  const bad = await all.evaluate((el) => [...el.querySelectorAll('button, a, input')].filter((x) => { const r = x.getBoundingClientRect(); return r.width && (r.height < 43.5 || r.width < 43.5) && !x.matches('input'); }).map((x) => x.textContent));
  expect(bad).toEqual([]);
  const small = await all.evaluate((el) => [...el.querySelectorAll('button, a, h2, small, span, input')].filter((x) => x.offsetParent && !x.closest('.sr-only') && (x.textContent.trim() || x.matches('input')) && parseFloat(getComputedStyle(x).fontSize) < 14).map((x) => x.textContent));
  expect(small).toEqual([]);
  await noHScroll(page);
  await all.getByRole('button', { name: 'إغلاق' }).click();
  await expect(all).toHaveCount(0);
  await expect(open).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(200);
  // البحث بالاسم القديم، ثم القسم
  await open.click();
  await all.getByRole('searchbox').fill('الكتاب الأم');
  await all.getByRole('button', { name: /مراجعة الكتاب وإصداره/ }).click();
  await expect(page).toHaveURL(/#\/leaders\/book/);
  await expect(all).toHaveCount(0);
  await open.click();
  await all.getByRole('link', { name: /«تحرير الكتاب والاختبارات»: 3 بانتظارك/ }).click();
  await expect(page).toHaveURL(/#\/leaders\/waiting\?tab=handbook$/);
  await expect(page.getByText('نموذج رقم 2')).toBeVisible();
  await expect(page.getByText('سارة الأحمد')).toHaveCount(0);
});
