// صفحة المبادرة أقسام (التصميم المعتمد 2026-12-24): القرار، الفصول، الفحوص، النسخ والسجل، بعد الاعتماد. يفتح القسم باسمه كما يفعل المدير
export const capTab = async (page, name) => {
  const t = page.getByRole('tab', { name: new RegExp(`^${name}`) });
  await t.click();
  await page.locator(`#${await t.getAttribute('aria-controls')}`).waitFor({ state: 'visible' });
};
/** على الهاتف روابط الرأس (ملف المشارك، تنزيل) خلف زره «المزيد» */
export const capLinks = async (page) => { const m = page.locator('.stg-more'); if (await m.isVisible() && (await m.getAttribute('aria-expanded')) === 'false') await m.click(); };
