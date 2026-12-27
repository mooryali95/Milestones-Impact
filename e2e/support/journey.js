// روابط رأس «الرحلة والمتطلبات»: على الهاتف خلف «المزيد»، وعلى الحاسوب ظاهرة
export async function openPanel(page, name) {
  const link = page.locator('.jp-scene .stg-links-in').getByRole('button', { name });
  if (!(await link.isVisible())) await page.locator('.jp-scene').getByRole('button', { name: 'المزيد' }).click();
  await link.click();
}
export const openTimeline = async (page) => { await page.locator('.jp-scene').waitFor(); await openPanel(page, 'الأنشطة على الزمن'); };
