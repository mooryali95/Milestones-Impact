// أسطر «وثيقة مبادرتي» تُفتح كما يفتحها المشارك (step.jsx): السطر الذي يحمله «المزيد» يُفتح «المزيد» قبله
/** @param {import('@playwright/test').Page} page @param {string} id قيمة data-row */
export async function openRow(page, id) {
  const row = page.locator(`details[data-row="${id}"]`).first();
  await row.waitFor({ state: 'attached' });
  const inMore = await row.evaluate((el) => !!el.parentElement?.closest('details[data-row="more"]:not([open])'));
  if (inMore) await page.locator('details[data-row="more"] > summary').click();
  if (!(await row.evaluate((el) => /** @type {HTMLDetailsElement} */ (el).open))) await row.locator('> summary').click();
  return row;
}
