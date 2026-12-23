// المرحلة 6 من تصور الهاتف: أقسام تطبيق القادة على الهاتف قائمة مطوية خلف زر «الأقسام».
// يفتحها قبل النقر على قسم إن كانت مطوية. وعلى الحاسب يفتح مجموعات القائمة الجانبية المطوية افتراضيًا بنقر عناوينها كما يفعل
// المدير (القائمة الموحدة 2026-12-22). يقبل الصفحة أو أي محدِّد منها
export async function openLaNav(x) {
  const page = typeof x.page === 'function' ? x.page() : x;
  const t = page.locator('.la-nav-toggle');
  // ينتظر رسم التنقل أولًا (الزر على الهاتف أو القائمة على الحاسب)، فلا يُقرأ الزر قبل ظهوره
  await page.locator('.la-nav-toggle:visible, nav.la-tabs:visible').first().waitFor({ timeout: 15_000 }).catch(() => {});
  if (await t.isVisible().catch(() => false) && (await t.getAttribute('aria-expanded')) === 'false') await t.click();
  const shut = page.locator('#la-nav .la-tab-group-label[aria-expanded="false"]:visible');
  for (let n = await shut.count(); n > 0; n -= 1) await shut.first().click();
}
