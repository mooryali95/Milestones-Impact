// تدقيق لوحة الإدارة 2026-11-23، المرحلة 2: معمارية الشريط بخمس مجموعات، صارت في المرحلة 6 من تصور لوحة الإدارة (2026-12-14) مجموعات بأسئلة،
// وفي تصميم 2026-12-26 «العمل اليومي» ظاهرًا دائمًا والبقية في لوحة «كل الأقسام».
// القسم المفتوح من خارج العمل اليومي سطر مضاء تحتها، والروابط القديمة تفتح شاشتها، والبحث يسمي المجموعة،
// وقوائم ⋯ للأفعال الثانوية في المشاركين والجهات. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const people = [{ id: 'p1', full_name: 'سارة الأحمد', email: 's@x.com', job_title: 'مديرة', organization_id: 'o1', status: 'enrolled', placements: [], created_at: '2026-10-01' }];
const orgs = [{ id: 'o1', name: 'جهة النور', short_name: 'نور', sector: 'حكومي', status: 'active', invite_code: 'n1', stats: { total: 1, pending_approval: 0, active_week: 0 } }];

async function open(page, hash, { size = { width: 1280, height: 800 }, keep = false } = {}) {
  await page.setViewportSize(size);
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = {
      'admin.orgs': { success: true, orgs, unassigned: {} }, 'admin.participants': { success: true, participants: people },
      'admin.inbox': { success: true, total: 0, late: 0, skipped: [], counts: {}, items: [] },
      'admin.catalog': { success: false, message: 'لا كتالوج في هذا الاختبار' },
    };
    return route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate((k) => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'super_admin' }, ts: Date.now() })); if (!k) localStorage.clear(); }, keep);
  await page.goto(BASE + hash);
  await page.reload();
  return page.getByRole('navigation', { name: 'أقسام تطبيق القادة' });
}
const GROUPS = ['المتابعة', 'المحتوى', 'التشغيل', 'المنصات الأخرى', 'تجريبي'];
const moreBtn = (nav) => nav.getByRole('button', { name: /^كل الأقسام/ });
const panel = (page) => page.getByRole('dialog', { name: 'كل الأقسام' });

test('«العمل اليومي» ظاهر دائمًا، والبقية في لوحة «كل الأقسام»: مجموعاتها بترتيبها وبنودها، ثم «المنصات الأخرى» و«تجريبي»', async ({ page }) => {
  const nav = await open(page, '#/leaders/overview');
  const all = panel(page);
  // العمود: العمل اليومي وحده، بلا عنوان مرئي واسمه مسموع
  await expect(moreBtn(nav)).toHaveAttribute('aria-expanded', 'false');
  await expect(all).toHaveCount(0);
  const daily = nav.getByRole('group', { name: 'العمل اليومي' }).getByRole('button');
  await expect(daily).toHaveText([/الرئيسية/, /المشاركون/, /المبادرات/, /البرامج والدفعات/, /الجهات/, /الحضور والجلسات/, /الخبراء/, /طلبات التواصل/, /المدفوعات/, /الأثر والتحليل/, /البريد/]);
  for (const b of await daily.all()) await expect(b).toBeVisible();
  await expect(nav.getByRole('button', { name: 'الخبراء' })).toHaveCount(1);
  // بلوحة المفاتيح: الزر يفتحها والتركيز في بحثها، وEsc يغلقها ويعيده إلى الزر
  await moreBtn(nav).focus();
  await page.keyboard.press('Enter');
  await expect(moreBtn(nav)).toHaveAttribute('aria-expanded', 'true');
  await expect(all).toBeVisible();
  await expect(all.getByRole('searchbox')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(all).toHaveCount(0);
  await expect(moreBtn(nav)).toHaveAttribute('aria-expanded', 'false');
  await expect(moreBtn(nav)).toBeFocused();
  await moreBtn(nav).click();
  const items = (g) => all.getByRole('region', { name: g }).getByRole('button');
  await expect(all.getByRole('region')).toHaveCount(5);
  for (const [i, g] of GROUPS.entries()) { await expect(all.getByRole('region').nth(i)).toHaveAttribute('aria-label', g); await expect(all.getByRole('heading', { name: g, exact: true })).toBeVisible(); }
  await expect(items('المتابعة')).toHaveText([/مواضع التعثر/, /تقدم الدفعات/, /الشهادات/]);
  await expect(items('المحتوى')).toHaveText([/الرحلة والمتطلبات/, /تحرير الكتاب والاختبارات/, /مراجعة الكتاب وإصداره/, /المكتبة/, /بنك المحتوى/, /مختبر القائد/, /أسئلة القياس/, /المستويات والتسكين/, /إثبات المستوى/, /المسارات الـ27/]);
  await expect(items('التشغيل')).toHaveText([/قوالب البريد/, /صحة المنصة/, /المساعد الذكي/, /الإعدادات العامة/]);
  await expect(items('المنصات الأخرى')).toHaveText([/مصفوفة التأثير/, /المخطِّط/, /SSPDF/, /زيارات الموقع/, /المنظومة/]);
  // الأقسام المخفية عن المستخدمين في مجموعة «تجريبي» أخيرة (المرحلة 7)
  await expect(items('تجريبي')).toHaveText([/القاعة الحية.*مخفي عن المستخدمين/, /تقييم 360.*مخفي عن المستخدمين/, /بنك كاتون.*مخفي عن المستخدمين/]);
  // لا يتكرر في اللوحة ما في العمود
  for (const n of ['المشاركون', 'المبادرات', 'الجهات', 'البريد']) await expect(all.getByRole('button', { name: n, exact: true })).toHaveCount(0);
  // الأعمدة بترتيبها من اليمين
  const boxes = await Promise.all(GROUPS.slice(0, 4).map((g) => all.getByRole('region', { name: g }).boundingBox()));
  for (let i = 1; i < boxes.length; i++) expect(boxes[i].x).toBeLessThan(boxes[i - 1].x);
});

test('قسم أو منصة من خارج العمل اليومي: سطر مضاء تحت «كل الأقسام»، واللوحة لا تُفتح وحدها ولا بعد التحديث', async ({ page }) => {
  const nav = await open(page, '#/leaders/mail');
  const more = moreBtn(nav);
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(nav.getByRole('button', { name: 'قوالب البريد' })).toHaveAttribute('aria-current', 'page');
  await more.click();
  await expect(panel(page).getByRole('button', { name: 'قوالب البريد' })).toHaveAttribute('aria-current', 'page');
  await page.reload();
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(nav.getByRole('button', { name: 'قوالب البريد' })).toBeVisible();
  // في العمل اليومي لا يبقى السطر
  await page.goto(BASE + '#/leaders/overview');
  await expect(nav.getByRole('button', { name: 'قوالب البريد' })).toHaveCount(0);
  // منصة خارج تطبيق القادة: بندها ظاهر وهي مفتوحة
  await page.goto(BASE + '#/visits');
  await expect(nav.getByRole('button', { name: 'زيارات الموقع' })).toHaveAttribute('aria-current', 'page');
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
});

// كل رابط قديم يفتح شاشته نفسها: الأقسام بمفاتيحها، والأسماء البديلة القديمة للمساعد
const OLD = [['overview', 'الرئيسية'], ['insight', 'مواضع التعثر'], ['participants', 'المشاركون'], ['orgs', 'الجهات'], ['tracks', 'المسارات الـ27'], ['programs', 'البرامج والدفعات'],
  ['hall', 'القاعة الحية'], ['journey', 'الرحلة والمتطلبات'], ['content', 'بنك المحتوى'], ['activities', 'الحضور والجلسات'], ['assessment', 'أسئلة القياس'], ['levels', 'المستويات والتسكين'],
  ['book', 'مراجعة الكتاب وإصداره'], ['library', 'المكتبة'], ['handbook', 'تحرير الكتاب والاختبارات'], ['katon', 'بنك كاتون'], ['capstones', 'المبادرات'], ['lab', 'مختبر القائد'], ['experts', 'الخبراء'], ['mailcenter', 'البريد'],
  ['mail', 'قوالب البريد'], ['impact', 'الأثر والتحليل'], ['f360', 'تقييم 360'], ['certs', 'الشهادات'], ['payments', 'المدفوعات'], ['settings', 'الإعدادات العامة'], ['ai', 'المساعد الذكي'],
  ['agent', 'المساعد الذكي'], ['guidance', 'المساعد الذكي'], ['guidance-access', 'المساعد الذكي'], ['analytics', 'الأثر والتحليل'], ['certificates', 'الشهادات'], ['progress', 'تقدم الدفعات']];
test('الروابط القديمة: كل #/leaders/<قسم> يفتح القسم نفسه، وبنده وحده المضاء في العمود', async ({ page }) => {
  const nav = await open(page, '#/leaders/overview');
  for (const [k, label] of OLD) {
    await page.evaluate((h) => { location.hash = h; }, `#/leaders/${k}`);
    const cur = nav.locator('[aria-current]');
    await expect(cur, k).toHaveCount(1);
    await expect(cur, k).toContainText(label);
    await expect(cur, k).toBeVisible();
  }
});

// المرحلة 6: الاسم البديل القديم يُستبدل بعنوانه الجديد ويحمل فلاتر الرابط العميق، والرؤية الشاملة برابطها وسؤالها تبقى حيث هي
test('الروابط القديمة تُعاد إلى بيتها الجديد مع سؤالها (?…)', async ({ page }) => {
  await open(page, '#/leaders/guidance-access?q=abc');
  await expect(page).toHaveURL(/#\/leaders\/ai\/access\?q=abc$/);
  await page.evaluate(() => { location.hash = '#/leaders/agent'; });
  await expect(page).toHaveURL(/#\/leaders\/ai\/site$/);
  await page.evaluate(() => { location.hash = '#/leaders/insight?cohort=c1'; });
  await expect(page).toHaveURL(/#\/leaders\/insight\?cohort=c1$/);
  await expect(page.getByRole('navigation', { name: 'أقسام تطبيق القادة' }).locator('[aria-current="page"]')).toContainText('مواضع التعثر');
});

test('البحث (Ctrl K) يسمي مجموعة كل قسم، ويجد القسم باسم مجموعته', async ({ page }) => {
  await open(page, '#/leaders/overview');
  const pal = page.getByRole('dialog');
  // المفتاح قد يسبق تركيب مستمعه أثناء تحميل الشاشة: يُعاد حتى تظهر اللوحة (لا يُعاد بعد ظهورها فلا تُغلق)
  await expect(async () => { await page.keyboard.press('Control+k'); await expect(pal).toBeVisible({ timeout: 1000 }); }).toPass();
  await pal.getByRole('combobox').or(pal.getByRole('textbox')).first().fill('قوالب البريد');
  await expect(pal.getByRole('option').filter({ hasText: 'قوالب البريد' }).first()).toContainText('التشغيل');
  await pal.getByRole('combobox').or(pal.getByRole('textbox')).first().fill('الأثر');
  await expect(pal.getByRole('option').filter({ hasText: 'الأثر والتحليل' })).toHaveCount(1);
});

test('المشاركون: الإضافة والاستيراد في «أضف مشاركين»، وفاعلية التذكير في «المزيد»؛ والجهة فعل أساسي واحد والبقية في ⋯', async ({ page }) => {
  await open(page, '#/leaders/participants');
  await expect(page.getByRole('button', { name: 'فاعلية التذكير', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'المزيد من إجراءات المشاركين' }).click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['فاعلية التذكير', 'بيانات الجهة الناقصة']);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'إضافة المشاركين' }).click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['مشارك واحد', 'استيراد من قائمة']);
  await page.getByRole('menuitem', { name: 'استيراد من قائمة' }).click();
  await expect(page.getByRole('dialog', { name: 'استيراد مشاركين' })).toBeVisible();

  await page.goto(BASE + '#/leaders/orgs');
  const card = page.locator('[data-org]', { hasText: 'جهة النور' });
  await expect(card.getByRole('button', { name: 'لوحة الجهة' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'نسخ رابط التسجيل' })).toHaveCount(0);
  await card.getByRole('button', { name: 'إجراءات: جهة «جهة النور»' }).click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['نسخ رابط التسجيل', 'تحرير']);
});

test('الهاتف 390: لا تمرير أفقي للصفحة، والقسم المفتوح معلَّم في الشريط السفلي', async ({ page }) => {
  await open(page, '#/leaders/participants', { size: { width: 390, height: 844 } });
  // الشريط السفلي ظاهر، والقسم المفتوح معلَّم فيه
  const quick = page.getByRole('navigation', { name: 'التنقل السريع' }).getByRole('button', { name: 'المشاركون' });
  await expect(quick).toBeInViewport();
  await expect(quick).toHaveAttribute('aria-current', 'page');
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
  // إجراءات الصفحة خلف زر واحد في الهاتف
  await page.locator('.stg-more').click();
  await expect(page.getByRole('button', { name: 'المزيد من إجراءات المشاركين' })).toBeVisible();
});
