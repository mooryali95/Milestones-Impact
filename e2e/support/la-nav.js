// قائمة لوحة الإدارة (المرحلة 6، 2026-12-26): العمل اليومي في عمود الحاسوب أو شريط الهاتف السفلي، وكل ما سواه في لوحة «كل الأقسام»
// التي يفتحها زرها في العمود أو «المزيد» في الشريط. الدالتان تفعلان ما يفعله المدير، وتقبلان الصفحة أو أي محدِّد منها
const pageOf = (x) => (typeof x.page === 'function' ? x.page() : x);
const NAV = '.side-bottom:visible, .side-menu nav:visible';
// اسم القسم في الشريط السفلي أقصر
const BAR_AR = { 'البرامج والدفعات': 'الدفعات' };

/** يفتح لوحة «كل الأقسام» إن كانت مطوية، ويعيد محدِّدها */
export async function openLaNav(x) {
  const page = pageOf(x);
  // ينتظر رسم التنقل أولًا، فلا يُقرأ الزر قبل ظهوره
  await page.locator(NAV).first().waitFor({ timeout: 15_000 });
  const all = page.locator('#side-all');
  if (!(await all.isVisible())) await page.locator('.la-nav-toggle:visible, .side-more:visible').click();
  await all.waitFor();
  return all;
}

/** ينتقل إلى قسم باسمه: من العمود أو الشريط السفلي إن ظهر فيهما، وإلا من «كل الأقسام» */
export async function goSection(x, name) {
  const page = pageOf(x);
  await page.locator(NAV).first().waitFor({ timeout: 15_000 });
  const label = (t) => new RegExp(`^${t}(،|\\s|$)`);
  const bar = page.locator('.side-bottom:visible').getByRole('button', { name: label(BAR_AR[name] || name) });
  const col = page.locator('.side-menu nav:visible').getByRole('button', { name: label(name) });
  if (await bar.count()) { await bar.click(); return; }
  if (await col.count()) { await col.click(); return; }
  await (await openLaNav(page)).getByRole('button', { name: label(name) }).click();
}
