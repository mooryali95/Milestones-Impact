// طلبات التواصل (تصميم 2026-12-24): تبويبات الحالة، والطلب مقروء بجوار القائمة، والرد من اللوحة، وتعليم مؤجل بالمقروء، ووسم المتأخر،
// وتاريخ نسبي، وتحديث في الخلفية، وتأكيد قبل «تم الرد». الخلفية مُحاكاة. SHOTS_DIR: لقطات 1440 و390.
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const SHOTS = process.env.SHOTS_DIR || '';
// ساعة ثابتة ظهرًا بتوقيت الرياض: التاريخ النسبي يتبع اليوم التقويمي، فبلا تثبيت يصير «قبل ساعتين» «أمس» بعد منتصف الليل
const NOW = Date.parse('2026-06-15T09:00:00Z');
const ago = (d, h = 0) => new Date(NOW - d * 86400000 - h * 3600000).toISOString();
const contacts = [
  { id: 'c1', name: 'ريم السالم', organization: 'شركة الأفق للاستشارات', email: 'reem@x.com', phone: '0500000001', interest: 'leaders', product: 'MI-LEADERS', status: 'new', created_at: ago(0, 2), message: 'نرغب في تسجيل عشرين من قادتنا في الدفعة القادمة، فما الخطوات؟\nhttps://example.com' },
  { id: 'c2', name: 'فهد العتيبي', organization: 'جمعية النماء', email: 'fahd@x.com', phone: '0500000002', interest: 'assessment', product: 'MI-ASSESSMENT', status: 'new', created_at: ago(5), message: 'سؤال عن مقياس الجاهزية لفريقنا.' },
  { id: 'c3', name: 'نورة القحطاني', organization: 'وزارة المثال', email: 'noura@x.com', phone: '0500000003', interest: 'partnership', product: 'MI-HOME', status: 'read', created_at: ago(12), message: 'نود مناقشة شراكة.' },
  { id: 'c4', name: 'Omar Haddad', organization: null, email: 'omar@y.com', phone: '', interest: 'general', product: 'MI-HOME', status: 'replied', created_at: ago(40), message: '' },
  { id: 'c5', name: 'سلمان', organization: 'هيئة', email: 'bad@@x', phone: '', interest: 'matrix', product: 'MI-HOME', status: 'archived', created_at: ago(400), message: 'قديم' },
];

async function setup(page, { size = { width: 1440, height: 900 }, replies = {}, role = 'super_admin' } = {}) {
  await page.setViewportSize(size);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(NOW);
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const r = { 'list-contacts': { success: true, contacts }, 'update-contact': { success: true }, 'security-status': { success: true, passkeys: [], passkey_only: false, method: 'passkey' }, 'sessions-list': { success: true, sessions: [] }, ...replies };
    const { http = 200, ...json } = typeof r[b.action] === 'function' ? r[b.action](b) : (r[b.action] ?? { success: true, contacts: [] });
    await route.fulfill({ status: http, json });
  });
  await page.route(/functions\/v1\/leaders-api/, (route) => route.fulfill({ json: { success: true } }));
  await page.goto(BASE);
  await page.evaluate((r) => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x.com', role_id: r }, ts: Date.now() })); localStorage.clear(); }, role);
  await page.goto(`${BASE}#/contacts`);
  await page.reload();
  await expect(page.locator('.ct-open').first()).toBeVisible();
  return calls;
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/contacts-${name}-${page.viewportSize().width}.png`, fullPage: true }); } };

const tab = (page, name) => page.getByRole('group', { name: 'الطلبات بحالتها' }).getByRole('button', { name });
const rows = (page) => page.getByRole('list', { name: 'الطلبات' }).locator('.ct-open');
const row = (page, name) => page.getByRole('list', { name: 'الطلبات' }).getByRole('listitem').filter({ hasText: name });
const letter = (page, name) => page.getByRole('article', { name });
const updates = (calls) => calls.filter((c) => c.action === 'update-contact').map((c) => c.fields.status);

test('أول القائمة مقروء بجوارها دون أن يُعلَّم، والجديد بخط عريض، والتاريخ نسبي بوصفه الكامل', async ({ page }) => {
  const calls = await setup(page);
  await tab(page, /^الكل/).click();
  // المكان لا يبقى خاليًا: أول طلب معروض، وعرضه وحده لا يعلّمه مقروءًا
  await expect(letter(page, /ريم السالم/)).toBeVisible();
  await expect(page.locator('li.ct-new')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'جديد: ريم السالم' })).toHaveCSS('font-weight', '700');
  await expect(page.getByRole('button', { name: 'Omar Haddad' })).toHaveCSS('font-weight', '400');
  await expect(row(page, 'ريم السالم').locator('time')).toHaveText(/قبل ساعتين/);
  await expect(row(page, 'ريم السالم').locator('time')).toHaveAttribute('title', /\d{4}/);
  await expect(letter(page, /ريم السالم/).locator('time')).toContainText(/\d{4}/);   // الكامل نصًا في الطلب نفسه
  await expect(page.getByRole('list', { name: 'الطلبات' })).not.toContainText('@');   // لا بريد في القائمة
  // المتأخر: بأيامه بعد المهلة لما لم يُرد عليه، وما في وقته بما بقي له
  await expect(row(page, 'فهد العتيبي').locator('.msg-st.late')).toHaveText(/^تأخر (يومين|[345] أيام)$/);
  await expect(row(page, 'ريم السالم').locator('.msg-st.late')).toHaveCount(0);
  await expect(row(page, 'Omar').locator('.msg-st.late')).toHaveCount(0);
  await expect(row(page, 'Omar')).toContainText('تم الرد');
  await page.waitForTimeout(1800);
  expect(updates(calls)).toEqual([]);
  await shot(page, 'list');
});

test('التبويبات بأعدادها تكتب في مرشح الحالة، ومرشح المتأخر، والتصدير بلا بيانات شخصية افتراضيًا', async ({ page }) => {
  await setup(page);
  // يفتح على ما لم يُرد عليه، جديده ومقروءه، والأقدم أولًا
  await expect(tab(page, /بلا رد/)).toHaveAttribute('aria-pressed', 'true');
  await expect(tab(page, /بلا رد/)).toContainText('3');
  await expect(tab(page, /تم الرد/)).toContainText('1');
  await expect(tab(page, /المؤرشفة/)).toContainText('1');
  await expect(tab(page, /^الكل/)).toContainText('5');
  await expect(rows(page)).toHaveText([/نورة/, /فهد/, /ريم/]);
  await expect(page.getByRole('heading', { level: 2, name: '3 طلبات تنتظر ردك، تأخر 2 منها' })).toBeVisible();
  await tab(page, /تم الرد/).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(page).toHaveURL(/status=replied/);
  await tab(page, /^الكل/).click();
  await expect(rows(page)).toHaveCount(5);
  await page.getByRole('button', { name: /^تصفية/ }).click();
  await page.getByLabel('المتأخر').selectOption('1');
  await expect(rows(page)).toHaveCount(2);
  await page.getByLabel('المتأخر').selectOption('');
  await page.getByRole('button', { name: /تصدير Excel/ }).click();
  const dlg = page.getByRole('dialog', { name: 'تصدير Excel' });
  await expect(dlg.getByLabel('البريد')).not.toBeChecked();
  await expect(dlg.getByLabel('الاسم')).toBeChecked();
  await dlg.getByLabel('البريد').check();
  await expect(dlg.getByRole('status')).toContainText('بيانات شخصية');
});

test('الفتح لا يعلّم مقروءًا فورًا، و«غير مقروء» يعيده، والرد من بريدك يسأل قبل «تم الرد»', async ({ page }) => {
  const calls = await setup(page);
  await page.getByRole('button', { name: /ريم السالم/ }).click();
  const pane = letter(page, /ريم السالم/);
  await expect(pane.locator('.ct-msg')).toContainText('https://example.com');
  await expect(pane.locator('.ct-msg a')).toHaveCount(0);   // الرسالة نص لا روابط
  await expect.poll(() => updates(calls).length).toBe(0);
  await expect.poll(() => updates(calls)).toEqual(['read']);
  await pane.getByText('غيّر الحالة').click();
  await pane.getByRole('button', { name: 'علّمه غير مقروء' }).click();
  await expect.poll(() => updates(calls)).toEqual(['read', 'new']);
  await page.waitForTimeout(1800);
  await expect.poll(() => updates(calls).length).toBe(2);   // لا يعيده المؤقت مقروءًا
  await expect(pane.getByRole('button', { name: 'نسخ البريد' })).toBeVisible();
  await page.evaluate(() => { window.open = () => null; });
  await pane.getByRole('button', { name: 'رد من بريدك' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'إلغاء' }).click();
  await expect.poll(() => updates(calls).filter((x) => x === 'replied').length).toBe(0);
  await shot(page, 'pane');
  await pane.getByRole('button', { name: 'رد من بريدك' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: /علّمه «تم الرد»/ }).click();
  await expect.poll(() => updates(calls)).toEqual(['read', 'new', 'replied']);
});

test('الرد من اللوحة: الفارغ لا يُرسل، والفاشل يُبقي النص، والناجح يصير «تم الرد»', async ({ page }) => {
  let ok = false;
  const calls = await setup(page, { replies: { 'reply-contact': () => (ok ? { success: true } : { http: 409, success: false, message: 'تعذّر الإرسال' }) } });
  await page.getByRole('button', { name: /فهد العتيبي/ }).click();
  const pane = letter(page, /فهد العتيبي/);
  const box = pane.getByRole('textbox', { name: 'ردك على فهد العتيبي' });
  await pane.getByRole('button', { name: 'أرسل الرد' }).click();
  await expect(pane.getByRole('alert')).toHaveText('اكتب ردك أولًا.');
  await expect(box).toBeFocused();
  expect(calls.some((c) => c.action === 'reply-contact')).toBe(false);
  await box.fill('حياك الله، نرتب لك موعدًا.');
  // المسودة تبقى عند المرور بطلب آخر
  await page.getByRole('button', { name: /نورة/ }).click();
  await page.getByRole('button', { name: /فهد العتيبي/ }).click();
  await expect(box).toHaveValue('حياك الله، نرتب لك موعدًا.');
  await pane.getByRole('button', { name: 'أرسل الرد' }).click();
  await expect(pane.getByRole('alert')).toHaveText('تعذّر الإرسال');
  await expect(box).toHaveValue('حياك الله، نرتب لك موعدًا.');
  ok = true;
  await pane.getByRole('button', { name: 'أرسل الرد' }).click();
  await expect(pane).toContainText('تم الرد على هذا الطلب');
  expect(calls.filter((c) => c.action === 'reply-contact').at(-1)).toMatchObject({ id: 'c2', text: 'حياك الله، نرتب لك موعدًا.' });
  await expect(tab(page, /بلا رد/)).toContainText('2');
  await expect(tab(page, /تم الرد/)).toContainText('2');
});

test('التركيز يبقى في الطلب بعد إرسال الرد', async ({ page }) => {
  await setup(page, { replies: { 'reply-contact': { success: true } } });
  await page.getByRole('button', { name: /فهد العتيبي/ }).click();
  const pane = letter(page, /فهد العتيبي/);
  await pane.getByRole('textbox').fill('حياك الله.');
  await pane.getByRole('button', { name: 'أرسل الرد' }).press('Enter');
  await expect(pane).toContainText('تم الرد على هذا الطلب');
  // نموذج الرد يُستبدل بعد الإرسال، فلا يسقط التركيز إلى أول الصفحة
  await expect.poll(() => page.evaluate(() => !!document.activeElement.closest('.msg'))).toBe(true);
});

test('البريد غير الصالح لا يصنع رابط رد', async ({ page }) => {
  await setup(page);
  await tab(page, /المؤرشفة/).click();
  await page.getByRole('button', { name: 'سلمان' }).click();
  const pane = letter(page, /سلمان/);
  await expect(pane).toContainText('البريد غير صالح');
  await expect(pane.getByRole('button', { name: 'رد من بريدك' })).toHaveCount(0);
  await expect(pane.getByRole('button', { name: /أرسل الرد|اكتب ردًا آخر/ })).toHaveCount(0);
});

test('التحديث في الخلفية لا يمسح الصفوف ولا يغلق الطلب المفتوح، وفشله تنبيه', async ({ page }) => {
  let fail = false;
  await setup(page, { replies: { 'list-contacts': () => (fail ? { success: false, message: 'انقطع' } : { success: true, contacts }) } });
  await tab(page, /^الكل/).click();
  await page.getByRole('button', { name: /نورة/ }).click();
  fail = true;
  await page.getByRole('button', { name: 'تحديث' }).click();
  await expect(page.getByRole('alert')).toContainText('تعذّر التحديث');
  await expect(rows(page)).toHaveCount(5);
  await expect(letter(page, /نورة/)).toBeVisible();
});

test('على 390: الطلب صفحة فوق القائمة بلا تمرير أفقي، وEsc يعيد التركيز إلى صفه', async ({ page }) => {
  await setup(page, { size: { width: 390, height: 844 } });
  await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0);
  await shot(page, 'list');
  await page.getByRole('button', { name: /ريم السالم/ }).click();
  const dlg = page.getByRole('dialog', { name: 'تفاصيل طلب ريم السالم' });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByRole('button', { name: 'كل الطلبات' })).toBeFocused();
  await shot(page, 'drawer');
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
  await expect(page.getByRole('button', { name: /ريم السالم/ })).toBeFocused();
  await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0);
});

test('على 390: إغلاق طلب خرج من التبويب بعد أرشفته لا يضيّع التركيز', async ({ page }) => {
  await setup(page, { size: { width: 390, height: 844 } });
  await page.getByRole('button', { name: /ريم السالم/ }).click();
  const dlg = page.getByRole('dialog', { name: 'تفاصيل طلب ريم السالم' });
  await dlg.getByText('غيّر الحالة').click();
  await dlg.getByRole('button', { name: 'مؤرشف' }).click();
  await expect(rows(page)).toHaveCount(2);   // خرج صفه من «بلا رد» خلف الطلب المفتوح
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => !!document.activeElement.closest('.stg-body'))).toBe(true);
});

test('القارئ يقرأ الطلب بلا خانة رد، و«امسح الكل» يبقي التبويب', async ({ page }) => {
  await setup(page, { role: 'viewer' });
  const pane = page.getByRole('article').first();
  await expect(pane).toBeVisible();
  await expect(pane.getByRole('textbox')).toHaveCount(0);
  await page.getByRole('searchbox').fill('لا أحد بهذا الاسم');
  await page.getByRole('button', { name: 'امسح الكل' }).first().click();
  await expect(tab(page, /بلا رد/)).toHaveAttribute('aria-pressed', 'true');
  await expect(rows(page)).toHaveCount(3);
});

test('نافذة التنزيل من رأس الصفحة: كل زر فيها يُقرأ على ورقتها الفاتحة', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: /^تصدير Excel/ }).click();
  const box = page.getByRole('dialog', { name: 'تصدير Excel' });
  for (const name of ['كل الأعمدة', 'لا شيء', 'إلغاء']) {
    const rgb = await box.getByRole('button', { name }).evaluate((e) => getComputedStyle(e).color.match(/\d+/g).slice(0, 3).map(Number));
    expect(Math.max(...rgb), name).toBeLessThan(170);
  }
});
