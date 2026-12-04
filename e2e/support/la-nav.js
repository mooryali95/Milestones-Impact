// المرحلة 6 من تصور الهاتف: أقسام تطبيق القادة على الهاتف قائمة مطوية خلف زر «الأقسام».
// يفتحها قبل النقر على قسم إن كانت مطوية، ولا يفعل شيئًا على الحاسب (الزر مخفي هناك). يقبل الصفحة أو أي محدِّد منها
export async function openLaNav(x) {
  const page = typeof x.page === 'function' ? x.page() : x;
  const t = page.locator('.la-nav-toggle');
  // ينتظر رسم التنقل أولًا (الزر على الهاتف أو القائمة على الحاسب)، فلا يُقرأ الزر قبل ظهوره
  await page.locator('.la-nav-toggle:visible, nav.la-tabs:visible').first().waitFor({ timeout: 15_000 }).catch(() => {});
  if (await t.isVisible().catch(() => false) && (await t.getAttribute('aria-expanded')) === 'false') await t.click();
}
