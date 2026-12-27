// «ملفي» والرسائل وطلب الخبير أسطرًا (تصور «شكل يناسب كل صفحة»، المرحلة 4د). الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';
import { openRow } from './doc-rows.js';

const APP = 'http://localhost:4304/';
test.use({ viewport: { width: 390, height: 844 } });

async function open(page, replies = {}, path = '') {
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const r = replies[b.action];
    await route.fulfill({ json: (r ? await r(b) : undefined) ?? srv.reply(b) ?? { success: true } });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-rows-000000000000000000000'); });
  await page.goto(APP + path);
  return calls;
}
const HOUR = 36e5;
const msg = (id, x = {}) => ({ id, category: 'journey', title: `رسالة ${id}`, excerpt: `نص الرسالة ${id}`, emailed: true, read_at: null, created_at: new Date(Date.now() - 48 * HOUR).toISOString(), ref: null, resolved_at: null, ...x });
const inbox = (items) => {
  const at = {};
  return {
    'me.messages': () => ({ success: true, unread: items.filter((m) => !m.read_at && !at[m.id]).length, muted: [], categories: [{ key: 'journey', label: 'رحلتك', hint: '' }], items: items.map((m) => ({ ...m, read_at: m.read_at || at[m.id] || null })) }),
    'me.messages-read': (b) => { for (const m of items) if (!b.ids || b.ids.includes(m.id)) at[m.id] = new Date().toISOString(); return { success: true }; },
  };
};
const expert = (id, full_name, x = {}) => ({ id, full_name, title: 'مستشار', bio: null, years: 9, sectors: [], languages: [], ...x });
const suggest = (role, candidates) => ({
  success: true, role, role_ar: role, requests: [], recent: [], candidates,
  roles: [{ key: 'coach', title: 'موجّه', hint: 'جلسات' }, { key: 'advisor', title: 'مستشار', hint: 'رأي' }],
  contexts: { program: 'خلال البرنامج' }, dimensions: { milestone: 'إدارة المشروعات' },
});
async function toExpert(page) {
  await page.locator('[data-consult-entry="journey"]').click();
  const drawer = page.getByRole('dialog', { name: 'استشارة', exact: true });
  await drawer.locator('[data-path="expert"]').click();
  return drawer.locator('section.cx');
}

test('ملفي: كل ما فيه أسطر مطوية بقيمها، بلا بطاقات ولا تمرير أفقي، و«استشارة» سطر لا زر عائم', async ({ page }) => {
  await open(page, {}, '?tab=profile');
  await expect(page.getByRole('heading', { level: 1, name: 'ملفي' })).toBeVisible();
  for (const id of ['security', 'devices', 'my-data']) await expect(page.locator(`details[data-row="${id}"]`)).not.toHaveAttribute('open', /.*/);
  await expect(page.locator('.prof .card')).toHaveCount(0);
  await expect(page.locator('[data-consult="fab"]')).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.locator('[data-consult-entry="profile"]').click();
  await expect(page.getByRole('dialog', { name: 'استشارة', exact: true })).toBeVisible();
});

test('ملفي: ما عُدّل ولم يُحفظ يظهر في سطر «بياناتك» وهو مطوي', async ({ page }) => {
  await open(page, {}, '?tab=profile');
  const row = await openRow(page, 'data');
  await row.getByLabel(/المسمى الوظيفي/).fill('مديرة برامج');
  await row.locator('> summary').click();
  await expect(row.locator('> summary')).toContainText('تعديلات لم تُحفظ');
  await openRow(page, 'data');
  await expect(row.getByLabel(/المسمى الوظيفي/)).toHaveValue('مديرة برامج');
});

test('ملفي: تعذّر تحميل الأجهزة يُعاد من سطره، والتركيز لا يضيع', async ({ page }) => {
  let ok = false;
  await open(page, { 'sessions.list': () => (ok ? { success: true, sessions: [{ id: 's1', user_agent: 'Chrome/130', last_seen_at: new Date().toISOString(), current: true }] } : { success: false, message: 'تعذّر تحميل أجهزتك' }) }, '?tab=profile');
  const row = await openRow(page, 'devices');
  ok = true;
  await row.getByRole('button', { name: 'أعد المحاولة' }).click();
  await expect(row).toContainText('هذا الجهاز');
  await expect.poll(() => page.evaluate(() => document.activeElement !== document.body)).toBe(true);
});

test('الرسائل: ما ينتظرك أولًا ولا يتكرر في البقية، وفتح السطر يعلّمه مقروءًا', async ({ page }) => {
  const calls = await open(page, inbox([
    msg('w1', { title: 'أكمل بطاقة مبادرتك', ref: 'capstone:card', action_until: new Date(Date.now() + 72 * HOUR).toISOString(), emailed: false }),
    msg('n2'), msg('n3', { read_at: new Date().toISOString() }),
  ]), '?tab=messages');
  await expect(page.locator('.msg-count')).toContainText('رسالتان غير مقروءتين');
  const wait = page.getByTestId('msg-wait');
  await expect(wait).toHaveCount(1);
  await expect(wait).toContainText('أكمل بطاقة مبادرتك');
  await expect(wait).toContainText('وصلتك');
  await expect(wait).toContainText('لا تصلك بالبريد');
  await expect(page.getByTestId('msg-item')).toHaveCount(2);
  await expect(page.getByTestId('msg-item').filter({ hasText: 'أكمل بطاقة مبادرتك' })).toHaveCount(0);
  await page.getByTestId('msg-item').filter({ hasText: 'رسالة n2' }).locator('summary').click();
  await expect(page.getByText('نص الرسالة n2')).toBeVisible();
  await expect(page.locator('.msg-count')).toContainText('رسالة واحدة غير مقروءة');
  await expect.poll(() => calls.find((c) => c.action === 'me.messages-read')?.ids).toEqual(['n2']);
  await wait.getByRole('button', { name: 'علّم مقروءًا' }).click();
  await expect(page.locator('.msg-count')).toHaveCount(0);
});

test('الرسائل: «افتحه» يغادر الصفحة قبل رد الخادم، وعدد الترويسة ينقص مع ذلك', async ({ page }) => {
  const box = inbox([msg('w1', { ref: 'capstone:card', action_until: new Date(Date.now() + 72 * HOUR).toISOString() }), msg('n2')]);
  let free;
  const held = new Promise((r) => { free = r; });
  await open(page, { ...box, 'me.messages-read': async (b) => { await held; return box['me.messages-read'](b); } }, '?tab=messages');
  await expect(page.getByTestId('pm-unread')).toHaveText('2');
  await page.getByTestId('msg-wait').getByRole('link', { name: /^افتحه/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'الرسائل' })).toHaveCount(0);
  free();
  await expect(page.getByTestId('pm-unread')).toHaveText('1');
});

test('الرسائل: أول عشر ثم «الأقدم»، والتركيز على أول ما ظهر ولو كان بلا نص', async ({ page }) => {
  const old = Array.from({ length: 13 }, (_, i) => msg(`m${i + 1}`, { created_at: new Date(Date.now() - (i + 1) * 24 * HOUR).toISOString(), read_at: new Date().toISOString(), ...(i === 10 ? { excerpt: '' } : {}) }));
  await open(page, inbox(old), '?tab=messages');
  await expect(page.getByTestId('msg-item')).toHaveCount(10);
  await page.getByRole('button', { name: 'الأقدم: 3 رسائل' }).click();
  await expect(page.getByTestId('msg-item')).toHaveCount(13);
  await expect(page.getByTestId('msg-item').nth(10)).toBeFocused();
});

test('الرسائل: رفض حفظ تفضيل البريد يُعلن بجانب المفاتيح ويعود المفتاح إلى حاله', async ({ page }) => {
  await open(page, { ...inbox([msg('n1')]), 'me.mail-prefs': () => ({ success: false, message: 'تعذّر الحفظ الآن' }) }, '?tab=messages&prefs=journey');
  const row = page.locator('details[data-row="prefs"]');
  await expect(row).toHaveAttribute('open', /.*/);
  const box = row.getByRole('switch', { name: /رحلتك/ });
  await expect(box).toBeChecked();
  await box.click();
  await expect(row.getByRole('alert')).toHaveText('تعذّر الحفظ الآن');
  await expect(box).toBeChecked();
});

test('طلب خبير: رد أقدم لا يضع خبراء نوع دعم سابق، ولا يُرسل قبل وصول القائمة الجديدة', async ({ page }) => {
  let free;
  const held = new Promise((r) => { free = r; });
  const sent = [];
  await open(page, {
    'experts.suggest': async (b) => { if (b.role === 'advisor') { await held; return suggest('advisor', [expert('a1', 'نورة السالم')]); } return suggest('coach', [expert('c1', 'خالد المطيري')]); },
    'experts.choose': (b) => { sent.push(b); return { success: true, status: 'offered', expert: 'نورة السالم' }; },
  });
  const cx = await toExpert(page);
  await cx.getByLabel(/ما الذي تحتاجه/).fill('رأي في الخطة');
  const send = cx.locator('.cx-send');
  await expect(send).toHaveText('أرسل إلى خالد المطيري');
  await cx.getByText('غيّر الخبير أو الموعد').click();
  await cx.getByLabel('نوع الدعم').selectOption('advisor');
  await expect(send).toHaveAttribute('aria-disabled', 'true');
  await send.click({ force: true });
  free();
  await expect(send).toHaveText('أرسل إلى نورة السالم');
  await expect.poll(() => sent.length).toBe(0);
  await expect(cx.getByLabel(/ما الذي تحتاجه/)).toHaveValue('رأي في الخطة');
  await send.click();
  await expect(cx.getByRole('status').first()).toContainText('أرسلنا طلبك إلى نورة السالم');
  await expect.poll(() => sent).toMatchObject([{ role: 'advisor', expert_id: 'a1', note: 'رأي في الخطة' }]);
});

test('طلب خبير: تعذّر القائمة بعد الكتابة يبقي النص ويُعاد من مكانه', async ({ page }) => {
  let fail = false;
  await open(page, { 'experts.suggest': (b) => (fail ? { success: false, message: 'تعذّر تحميل الخبراء.' } : suggest(b.role, [expert('c1', 'خالد المطيري')])) });
  const cx = await toExpert(page);
  await cx.getByLabel(/ما الذي تحتاجه/).fill('سؤالي كما كتبته');
  await cx.getByText('غيّر الخبير أو الموعد').click();
  fail = true;
  await cx.getByLabel('الإطار').selectOption('milestone');
  await expect(cx.getByRole('alert')).toContainText('تعذّر تحميل الخبراء.');
  await expect(cx.getByLabel(/ما الذي تحتاجه/)).toHaveValue('سؤالي كما كتبته');
  fail = false;
  await cx.getByRole('button', { name: 'أعد المحاولة' }).click();
  await expect(cx).toBeFocused();
  await expect(cx.locator('.cx-send')).not.toHaveAttribute('aria-disabled', 'true');
});

test('درج الاستشارة: لا يعد بثلاث طرق والمساعد موقف', async ({ page }) => {
  await open(page);
  await page.locator('[data-consult-entry="journey"]').click();
  const drawer = page.getByRole('dialog', { name: 'استشارة', exact: true });
  await expect(drawer.locator('[data-path]')).toHaveCount(2);
  await expect(drawer).not.toContainText('ثلاث طرق');
});

test('طلب خبير: بلا مرشحين يُحفظ الطلب لدى الفريق، ورد الخادم بالرفض يُعلن والنص باقٍ', async ({ page }) => {
  let n = 0;
  await open(page, {
    'experts.suggest': (b) => suggest(b.role, []),
    'experts.choose': () => { n += 1; return n === 1 ? { success: false, message: 'تعذّر الإرسال، حاول بعد قليل' } : { success: true, status: 'unmatched', expert: null }; },
  });
  const cx = await toExpert(page);
  await cx.getByLabel(/ما الذي تحتاجه/).fill('أحتاج رأيًا');
  await cx.getByTestId('cx-queue').click();
  await expect(cx.getByRole('alert')).toHaveText('تعذّر الإرسال، حاول بعد قليل');
  await expect(cx.getByLabel(/ما الذي تحتاجه/)).toHaveValue('أحتاج رأيًا');
  await cx.getByTestId('cx-queue').click();
  await expect(cx.getByRole('status').first()).toContainText('وصل طلبك إلى فريق البرنامج');
});
