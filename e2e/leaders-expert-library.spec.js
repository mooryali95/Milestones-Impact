// مكتبة الخبير (المرحلة 4 من تصور الكتب، بدأها المالك 2026-12-29): دليله ومهام المحكّم والمبادرات المحلولة بقارئ كتاب المشارك،
// والكتاب الأم لعضو اللجنة وحده، ورجوع المتصفح يمر بالطبقات بترتيبها. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const PORTAL = 'http://localhost:4304/x';
const expert = { full_name: 'د. هند الشمري', title: 'مستشارة تحول مؤسسي', email: 'h@x.com', roles: ['coach'], committees: [], dimensions: ['impact'], status: 'active', bio: 'نبذة', weekly_hours: 4, levels: ['beginner'] };
const dash = (o = {}) => ({ success: true, consent_needed: false, switch_to: [], book_access: false, pledge_needed: false, pledge: [], expert, stats: { hours: 0, participants: 0, attended: 0, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [], assignments: [], ...o });
const BOOK = {
  success: true, version: 'v3.1', share: null, comments_ready: true,
  viewer: { kind: 'expert', name: expert.full_name, role: 'لجنة المحتوى', email: expert.email, write: true, resolve: false, watermark: 'د. هند الشمري', seat: ['impact'] },
  chapters: ['من المخرج إلى الأثر', 'خط الأساس'].map((title, i) => ({ id: `00000000-0000-4000-8000-00000000000${i + 1}`, dimension: 'impact', chapter_key: `i${i + 1}`, sort: i, title, min_level: 'beginner', md: '## المدخل\n\nنص الباب.', quiz_md: '', reflection: '', updated_at: '2026-11-10T00:00:00Z' })),
  comments: [], counts: { total: 0, byModule: {}, bySection: {} },
};
async function mount(page, d, search = '') {
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b.action);
    return route.fulfill({ json: b.action === 'xp.dashboard' ? d : b.action === 'xp.book' ? BOOK : { success: true, items: [], messages: [], unread: 0 } });
  });
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), 'x'.repeat(40));
  await page.goto(PORTAL + search);
  return calls;
}
const list = (page) => page.locator('.br-lib .toc-ch');
const openLib = async (page) => {
  if (page.viewportSize().width < 760) await page.getByRole('button', { name: /قائمة الحساب/ }).click();
  await page.getByRole('button', { name: 'المكتبة', exact: true }).click();
  await expect(page.locator('.br-lib')).toBeVisible();
};
const fits = (page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);

for (const size of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`مكتبة الخبير (${size.width}): الدليل أولًا ومعه مهام المحكّم والمبادرات الثلاث، بلا الكتاب الأم، والرجوع إلى القائمة ثم إلى صفحته`, async ({ page }) => {
    await page.setViewportSize(size);
    const calls = await mount(page, dash());
    // خطوات البداية على الهاتف أسطر: الدليل يُفتح سطره
    if (size.width < 620) await page.locator('details[data-row="guide"] summary').click();
    await expect(page.getByRole('button', { name: 'افتحه في المكتبة' })).toBeVisible();
    await openLib(page);
    // قائمة الهاتف تُغلق بعد الاختيار، ولو جاء الفعل من بوابة الصفحة
    await expect(page.locator('.topbar.menu-open')).toHaveCount(0);
    await expect(page).toHaveURL(/tab=library/);
    await expect(list(page)).toHaveCount(5);
    await expect(list(page).first()).toContainText('دليل الخبير');
    await expect(list(page).nth(1)).toContainText('مهام المحكّم في العرض النهائي');
    await expect(page.locator('.br-lib')).not.toContainText('الكتاب الأم');
    await fits(page);
    await page.getByRole('button', { name: 'ابدأ القراءة' }).click();
    await expect(page.locator('.br-r')).toContainText('صندوقك');
    await fits(page);
    await page.goBack();
    await expect(list(page)).toHaveCount(5);
    await expect(page.locator('.br-art')).toContainText('دليل الخبير');
    // البحث في نصوص المكتبة
    await page.getByRole('button', { name: 'ابحث في المكتبة' }).click();
    await page.getByRole('searchbox').fill('التنحي');
    await page.locator('.br-hits button').first().click();
    await expect(page.locator('.br-r')).toContainText('التضارب');
    await page.goBack();
    // طريق العودة ظاهر على الهاتف أيضًا
    await page.getByRole('button', { name: '→ صندوقك' }).click();
    await expect(page.locator('.xg')).toBeVisible();
    await expect(page).not.toHaveURL(/tab=library/);
    // لا يُرسل من المكتبة شيء
    expect(calls.filter((a) => /library|book/.test(a))).toEqual([]);
  });
}

test('من جمع الخدمتين: الكتاب الأم بند في مكتبته، ورجوع المتصفح باب ثم محتويات ثم المكتبة ثم صفحته', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mount(page, dash({ book_access: true, expert: { ...expert, committees: ['content'] } }));
  await openLib(page);
  await expect(list(page)).toHaveCount(6);
  await list(page).filter({ hasText: 'الكتاب الأم' }).click();
  await expect(page.locator('.ob-home')).toBeVisible();
  await page.getByRole('button', { name: 'افتح الكتاب' }).click();
  await expect(page.locator('.ob h1')).toHaveText('من المخرج إلى الأثر');
  await page.goBack();
  await expect(page.locator('.ob-home')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.mb-root')).toHaveCount(0);
  await expect(page.locator('.br-lib')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.xg')).toBeVisible();
  // زر الكتاب نفسه يعيد إلى المكتبة، ولو فُتح فيه باب
  await openLib(page);
  await list(page).filter({ hasText: 'الكتاب الأم' }).click();
  await page.locator('.br-toc .toc-ch').last().click();
  await page.locator('.br-toc-go').click();
  await page.getByRole('button', { name: '→ المكتبة' }).click();
  await expect(page.locator('.mb-root')).toHaveCount(0);
  await expect(page.locator('.br-lib')).toBeVisible();
  await expect(page).not.toHaveURL(/#ch/);
  // وبعده زر المكتبة نفسه يخرج إلى صفحته، لا إلى باب فُتح قبله
  await page.getByRole('button', { name: '→ صندوقك' }).click();
  await expect(page.locator('.xg')).toBeVisible();
  await expect(page.locator('.mb-root')).toHaveCount(0);
  await expect(page).not.toHaveURL(/tab=library|#ch/);
});

test('الكتاب الأم من قائمة الحساب والرسائل مفتوحة: يحل محلها، والإغلاق يعيدها ولو فُتح فيه باب', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mount(page, dash({ book_access: true, expert: { ...expert, committees: ['content'] } }), '?tab=messages');
  for (const chapter of [false, true]) {
    await expect(page.locator('.xp-msgs')).toBeVisible();
    await page.locator('.xpp-acct-btn').click();
    await page.locator('.xpp-book-link').click();
    await expect(page.locator('.ob-home')).toBeVisible();
    await expect(page.locator('.xp-msgs')).toHaveCount(0);
    if (chapter) { await page.locator('.br-toc .toc-ch').last().click(); await page.locator('.br-toc-go').click(); }
    await page.getByRole('button', { name: '→ رجوع' }).click();
    await expect(page.locator('.mb-root')).toHaveCount(0);
    await expect(page).toHaveURL(/tab=messages/);
  }
  await expect(page.locator('.xp-msgs')).toBeVisible();
});

test('عضو لجنة بلا دور: التحديث داخل نص من المكتبة يعيده إليه لا إلى الكتاب', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mount(page, dash({ content_only: true, book_access: true, expert: { ...expert, roles: [], committees: ['content'] } }));
  await page.getByRole('button', { name: '→ المكتبة' }).click();
  await list(page).last().click();
  await expect(page.locator('.br-r')).toBeVisible();
  await page.reload();
  await expect(page.locator('.br-r')).toBeVisible();
  await expect(page.locator('.mb-root')).toHaveCount(0);
  // والرجوع إلى القائمة من أسفل النص يبدأ من أعلاها
  await page.evaluate(() => scrollTo(0, 99999));
  await page.goBack();
  await expect(page.locator('.br-lib')).toBeVisible();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});

test('الرابط والتحديث: ‎?tab=library‎ يفتح المكتبة، والتحديث داخل نص يعود إليه، والرسائل تحل محلها', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mount(page, dash(), '?tab=library');
  await list(page).nth(1).click();
  await expect(page.locator('.br-r')).toContainText('دورك');
  await page.reload();
  await expect(page.locator('.br-r')).toContainText('دورك');
  await page.goBack();
  await expect(list(page)).toHaveCount(5);
  await page.getByRole('button', { name: /^الرسائل/ }).click();
  await expect(page.locator('.br-lib')).toHaveCount(0);
  await expect(page).toHaveURL(/tab=messages/);
  // الرسائل فُتحت من المكتبة، فطريق العودة منها رجوع إليها
  await page.getByRole('button', { name: '→ رجوع' }).click();
  await expect(page.locator('.br-lib')).toBeVisible();
});
