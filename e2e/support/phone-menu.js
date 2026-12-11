// قائمة الحساب على الهاتف والتابلت (TopBar.jsx، حتى 1023 بكسل): أفعال الترويسة داخلها.
// تفتحها على الهاتف والتابلت إن كانت مغلقة، ولا تفعل شيئًا على الحاسوب.
export async function openAccountMenu(page) {
  if (page.viewportSize().width > 1023) return;
  const btn = page.locator('header.topbar button.pm-btn');
  await btn.waitFor({ state: 'visible' });
  if ((await btn.getAttribute('aria-expanded')) !== 'true') await btn.click();
  await page.locator('header.topbar .topbar-end').waitFor({ state: 'visible' });
}
