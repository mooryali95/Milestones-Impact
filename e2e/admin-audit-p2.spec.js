// تدقيق لوحة الإدارة 2026-11-23، المرحلة 2: معمارية الشريط بخمس مجموعات، صارت في المرحلة 6 من تصور لوحة الإدارة (2026-12-14) مجموعات بأسئلة،
// وفي تصميم 2026-12-24 «العمل اليومي» ظاهرًا دائمًا والبقية تحت «كل الأقسام» مطوية.
// تُفتح «كل الأقسام» حين يكون القسم المفتوح فيها، والروابط القديمة تفتح شاشتها، وحالها محفوظة، والبحث يسمي المجموعة،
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
const REST = ['المتابعة', 'المحتوى', 'التشغيل', 'تجريبي'];
const moreBtn = (nav) => nav.getByRole('button', { name: /^كل الأقسام/ });

test('«العمل اليومي» ظاهر دائمًا، والبقية تحت «كل الأقسام» مطوية: مجموعاتها بترتيبها وبنودها، ثم «تجريبي» و«المنصات الأخرى»', async ({ page }) => {
  const nav = await open(page, '#/leaders/overview');
  const other = page.getByRole('group', { name: 'المنصات الأخرى' });
  const items = (g) => nav.getByRole('group', { name: g }).locator('button:not(.la-tab-group-label)');
  // مطوية افتراضيًا: مجموعة العمل اليومي وحدها، بلا عنوان مرئي واسمها مسموع
  await expect(moreBtn(nav)).toHaveAttribute('aria-expanded', 'false');
  await expect(nav.getByRole('group')).toHaveCount(1);
  await expect(other).toBeHidden();
  await expect(items('العمل اليومي')).toHaveText([/الرئيسية/, /المشاركون/, /المبادرات/, /البرامج والدفعات/, /الجهات/, /الحضور والجلسات/, /الخبراء/, /طلبات التواصل/, /المدفوعات/, /قياس الأثر/, /مركز البريد/]);
  for (const b of await items('العمل اليومي').all()) await expect(b).toBeVisible();
  await expect(nav.getByRole('button', { name: 'الخبراء' })).toHaveCount(1);
  // بلوحة المفاتيح: الزر يفتحها ثم يطويها، والتركيز يبقى عليه
  await moreBtn(nav).focus();
  await page.keyboard.press('Enter');
  await expect(moreBtn(nav)).toHaveAttribute('aria-expanded', 'true');
  await expect(items('المحتوى').first()).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(moreBtn(nav)).toHaveAttribute('aria-expanded', 'false');
  await expect(items('المحتوى').first()).toBeHidden();
  await expect(moreBtn(nav)).toBeFocused();
  await moreBtn(nav).click();
  // الميزات مطفأة في هذه الخلفية: مجموعة «تجريبي» أخيرة (المرحلة 7)
  await expect(nav.getByRole('group')).toHaveCount(5);
  for (const [i, g] of ['العمل اليومي', ...REST].entries()) await expect(nav.getByRole('group').nth(i)).toHaveAttribute('aria-label', g);
  for (const g of REST) await expect(nav.getByRole('group', { name: g }).locator('.la-tab-group-label')).toHaveText(g);
  await expect(items('المتابعة')).toHaveText([/الرؤية الشاملة/, /جدول التقدم/, /التحليل العام/, /الشهادات/]);
  await expect(items('المحتوى')).toHaveText([/الرحلة والمتطلبات/, /كتاب القائد/, /الكتاب الأم/, /بنك المحتوى/, /مختبر القائد/, /أسئلة القياس/, /المستويات والتسكين/, /إثبات المستوى/, /المسارات الـ27/]);
  await expect(items('التشغيل')).toHaveText([/قوالب البريد/, /صحة المنصة/, /المساعد الذكي/, /الإعدادات العامة/]);
  // الأقسام المخفية عن المستخدمين في مجموعة «تجريبي» أخيرة، بشارة باهتة ونقطة كل قسم
  await expect(nav.getByRole('group', { name: 'تجريبي' }).locator('.la-trial-chip')).toHaveText('تجريبي');
  await expect(items('تجريبي')).toHaveText([/القاعة الحية/, /تقييم 360/, /بنك كاتون/]);
  await expect(items('تجريبي').locator('.ft-hidden-dot')).toHaveCount(3);
  // السياقات خارج تطبيق القادة في مجموعة أخيرة
  await expect(other.locator('button')).toHaveText([/مصفوفة التأثير/, /المخطِّط/, /SSPDF/, /زيارات الموقع/, /المنظومة/]);
  // ترتيبها على الشاشة ترتيبها في القائمة
  const boxes = await Promise.all([...['العمل اليومي', ...REST].map((g) => nav.getByRole('group', { name: g })), other].map((g) => g.boundingBox()));
  for (let i = 1; i < boxes.length; i++) expect(boxes[i].y).toBeGreaterThan(boxes[i - 1].y);
});

test('قسم أو منصة تحت «كل الأقسام» مفتوح: تُفتح ولا تُطوى، وحالها تُحفظ بعد التحديث', async ({ page }) => {
  const nav = await open(page, '#/leaders/mail');
  const more = moreBtn(nav);
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(nav.getByRole('button', { name: 'قوالب البريد' })).toHaveAttribute('aria-current', 'page');
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(nav.getByRole('button', { name: 'قوالب البريد' })).toBeVisible();
  // في العمل اليومي: الطي ثم الفتح يُحفظ كل منهما بعد التحديث
  await page.goto(BASE + '#/leaders/overview');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await more.click();
  await page.reload();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(nav.getByRole('button', { name: 'قوالب البريد' })).toBeVisible();
  await more.click();
  await page.reload();
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  // منصة خارج تطبيق القادة: بندها ظاهر وهي مفتوحة
  await page.goto(BASE + '#/visits');
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('group', { name: 'المنصات الأخرى' }).getByRole('button', { name: 'زيارات الموقع' })).toHaveAttribute('aria-current', 'page');
});

// كل رابط قديم يفتح شاشته نفسها: الأقسام بمفاتيحها، والأسماء البديلة القديمة للمساعد
const OLD = [['overview', 'الرئيسية'], ['insight', 'الرؤية الشاملة'], ['participants', 'المشاركون'], ['orgs', 'الجهات'], ['tracks', 'المسارات الـ27'], ['programs', 'البرامج والدفعات'],
  ['hall', 'القاعة الحية'], ['journey', 'الرحلة والمتطلبات'], ['content', 'بنك المحتوى'], ['activities', 'الحضور والجلسات'], ['assessment', 'أسئلة القياس'], ['levels', 'المستويات والتسكين'],
  ['book', 'الكتاب الأم'], ['handbook', 'كتاب القائد'], ['katon', 'بنك كاتون'], ['capstones', 'المبادرات'], ['lab', 'مختبر القائد'], ['experts', 'الخبراء'], ['mailcenter', 'مركز البريد'],
  ['mail', 'قوالب البريد'], ['impact', 'قياس الأثر'], ['f360', 'تقييم 360'], ['certs', 'الشهادات'], ['payments', 'المدفوعات'], ['settings', 'الإعدادات العامة'], ['ai', 'المساعد الذكي'],
  ['agent', 'المساعد الذكي'], ['guidance', 'المساعد الذكي'], ['guidance-access', 'المساعد الذكي'], ['analytics', 'التحليل العام']];
test('الروابط القديمة: كل #/leaders/<قسم> يفتح القسم نفسه ومجموعته مفتوحة', async ({ page }) => {
  const nav = await open(page, '#/leaders/overview');
  for (const [k, label] of OLD) {
    await page.evaluate((h) => { location.hash = h; }, `#/leaders/${k}`);
    const cur = nav.locator('[aria-current="page"]');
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
  await expect(page.getByRole('navigation', { name: 'أقسام تطبيق القادة' }).locator('[aria-current="page"]')).toContainText('الرؤية الشاملة');
});

test('البحث (Ctrl K) يسمي مجموعة كل قسم، ويجد القسم باسم مجموعته', async ({ page }) => {
  await open(page, '#/leaders/overview');
  const pal = page.getByRole('dialog');
  // المفتاح قد يسبق تركيب مستمعه أثناء تحميل الشاشة: يُعاد حتى تظهر اللوحة (لا يُعاد بعد ظهورها فلا تُغلق)
  await expect(async () => { await page.keyboard.press('Control+k'); await expect(pal).toBeVisible({ timeout: 1000 }); }).toPass();
  await pal.getByRole('combobox').or(pal.getByRole('textbox')).first().fill('قوالب البريد');
  await expect(pal.getByRole('option').filter({ hasText: 'قوالب البريد' }).first()).toContainText('التشغيل');
  await pal.getByRole('combobox').or(pal.getByRole('textbox')).first().fill('الأثر');
  await expect(pal.getByRole('option').filter({ hasText: 'قياس الأثر' })).toHaveCount(1);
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
  await expect(card.getByRole('button', { name: 'نسخ رابط الدعوة' })).toHaveCount(0);
  await card.getByRole('button', { name: 'إجراءات: جهة «جهة النور»' }).click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['نسخ رابط الدعوة', 'تحرير']);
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
