// صفوف «الجلسات والحضور» و«تصفية» في بوابة الخبير: على الهاتف ما ليس من اليوم سطر مطوي، والجهات والدفعات تحت «تصفية».
// تعمل على العرضين، فالاختبار يقول ما يريده لا كيف يُفتح

/** قسم الحضور أيًا كان عنوانه: «اليوم» أو «ورش الدفعة» على الهاتف، و«الحضور» على الحاسوب */
export const attendCard = (page) => page.locator('section[aria-labelledby="xp-attend"]');

/** صف الجلسة بأزراره، مفتوحًا */
export async function sessionRow(page, title) {
  const card = attendCard(page);
  await card.locator('.xpp-attend').first().waitFor({ state: 'attached' });
  const row = card.locator('details.xi-row', { hasText: title });
  if (!(await row.count())) return card.locator('.xpp-attend', { hasText: title });
  if (!(await row.evaluate((d) => d.open))) await row.locator('summary').click();
  return row;
}

/** يفتح «تصفية» في «صندوقك» على الهاتف، ولا يفعل شيئًا على الحاسوب */
export async function openFilter(page) {
  if (page.viewportSize().width > 620) return;
  const btn = page.getByTestId('xp-filter-open');
  await btn.waitFor();
  if ((await btn.getAttribute('aria-expanded')) !== 'true') await btn.click();
}

/** زر فتح ملف المشارك في «كل المشاركين»: اسمه على الهاتف، و«افتح الملف» على الحاسوب */
export const openFileBtn = (page, name) => {
  const list = page.getByRole('region', { name: /كل المشاركين/ });
  return page.viewportSize().width > 620 ? list.getByRole('button', { name: 'افتح الملف' }) : list.getByRole('button', { name, exact: true });
};

/** قسم مطوي في ملف المشارك أو «الإشراف» بمعرّف سطره (data-row): يفتحه على الهاتف، ولا يفعل شيئًا على الحاسوب */
export async function openRow(page, id) {
  if (page.viewportSize().width > 620) return;
  const row = page.locator(`details.xi-row[data-row="${id}"]`);
  await row.waitFor();
  if (!(await row.evaluate((d) => d.open))) await row.locator('summary').first().click();
}
