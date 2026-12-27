// روابط رأس «الرحلة والمتطلبات»: على الهاتف خلف «المزيد»، وعلى الحاسوب ظاهرة
export async function openPanel(page, name) {
  const link = page.locator('.jp-scene .stg-links-in').getByRole('button', { name });
  if (!(await link.isVisible())) await page.locator('.jp-scene').getByRole('button', { name: 'المزيد' }).click();
  await link.click();
}
export const openTimeline = async (page) => { await page.locator('.jp-scene').waitFor(); await openPanel(page, 'الأنشطة على الزمن'); };
// يوم الورشة في مرحلته على المحور. فعله المنتظر في سطره، وبقية أفعاله في قائمة «أفعال أخرى» في السطر نفسه
export const daysOf = (page, stage = 'training') => page.locator(`#cj-days-in-${stage}`);
export async function dayAct(row, name) {
  const b = row.getByRole('button', { name }), more = row.getByRole('button', { name: /^أفعال أخرى/ });
  await b.or(more).first().waitFor();
  if (!(await b.isVisible())) await more.click();
  await b.waitFor();
  return b;
}
