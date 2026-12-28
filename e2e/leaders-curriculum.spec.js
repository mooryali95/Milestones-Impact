// منهج المسار في رحلة المشارك، وبنك المحتوى ومعاينة المسار في الإدارة. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { goSection } from './support/la-nav.js';
import { openRow } from './doc-rows.js';

const APP = 'http://localhost:4304/';
const ADMIN = 'http://localhost:4303/';
const SHOTS = process.env.SHOTS_DIR;

const curriculum = {
  id: 'r9', code: 'T-CUR', kind: 'curriculum', title_ar: 'منهج مسارك', required: true, status: 'pending',
  activity: { type: 'curriculum', done: false, count: 1, total: 2, items: [
    { id: 'i1', kind: 'video', title: 'ترحيب بالبرنامج', minutes: 6, required: true, done: true, started: true, pct: 100, min_pct: 90, source: { type: 'file', url: 'https://example.com/v.mp4' } },
    { id: 'i2', kind: 'file', title: 'نموذج سجل المنافع', description: 'للمستوى المتوسط فأعلى', required: true, done: false, started: false, pct: 0, url: 'https://example.com/f.pdf' },
    { id: 'i3', kind: 'link', title: 'قراءة إضافية', required: false, done: false, started: false, pct: 0, url: 'https://example.com/l' },
  ] },
};
const me = {
  success: true,
  participant: { id: 'p1', full_name: 'سارة الأحمد', email: 's@x.com', status: 'enrolled' },
  profile: { approved: true, level: 'intermediate', track: { title: 'مسار التنفيذ' } },
  cohort: { name: 'سفراء 2026' },
  journey: [
    { key: 'profile', title_ar: 'الملف الشخصي', phase: 'admission', status: 'done', items: [], done: 0, total: 0 },
    { key: 'assessment', title_ar: 'تحديد المستوى', phase: 'admission', status: 'done', items: [], done: 0, total: 0 },
    { key: 'training', title_ar: 'التدريب', phase: 'qualification', status: 'active', items: [curriculum], done: 0, total: 1 },
  ],
  progress: 30, passkeys: 1, prompt_passkey: false,
};

test('منهج المسار: مواد مساري، وفتح الملف يُحتسب', async ({ page, context }) => {
  await page.setViewportSize({ width: 1100, height: 1400 });
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'content.open') Object.assign(curriculum.activity, { count: 2, items: curriculum.activity.items.map((i) => (i.id === b.item_id ? { ...i, done: true } : i)) });
    const r = { me, certificate: { success: true, certificate: null }, 'content.open': { success: true, url: 'https://example.com/f.pdf' } };
    await route.fulfill({ json: r[b.action] ?? { success: false, message: 'غير متوقع' } });
  });
  await context.route('https://example.com/**', (r) => r.fulfill({ body: 'ok' }));
  await page.addInitScript(() => {
    localStorage.setItem('mi_leaders_session', 'tok-123456789012345678901234');
    localStorage.setItem('mi_leaders_welcome_seen', 'true');
  });
  await page.goto(APP);
  await openRow(page, 'stages');
  await expect(page.getByText('أنجزت 1 من 2 من مواد مسارك')).toBeVisible();
  await openRow(page, 'summary');
  // على العمود الواحد (دون 1120) «مسارك» مطوي في سطر بعنوانه، ويُفتح بالضغط
  const track = page.locator('details.j-fold', { hasText: 'مسارك' }).first();
  await expect(track).not.toHaveAttribute('open', '');
  await expect(page.getByText('سفراء 2026')).toBeHidden();
  await track.locator('summary').click();
  await expect(page.getByText('سفراء 2026')).toBeVisible();
  await expect(page.getByText('نموذج سجل المنافع')).toBeVisible();
  await expect(page.getByText('· اختياري')).toBeVisible();
  await expect(page.getByRole('button', { name: 'أنجزته' })).toHaveCount(0);
  if (SHOTS) await page.locator('.stage.active').screenshot({ path: `${SHOTS}/curriculum.png` });
  const popup = context.waitForEvent('page');
  await page.getByRole('link', { name: 'افتح الملف' }).click();
  await popup;
  await expect.poll(() => calls.find((c) => c.action === 'content.open')?.item_id).toBe('i2');
  await expect(page.getByText('أنجزت 2 من 2 من مواد مسارك')).toBeVisible();
  await page.getByRole('button', { name: 'شاهد مرة أخرى' }).click();
  await expect(page.locator('.act-item-player video')).toBeVisible();
});

const items = [
  { id: 'c1', kind: 'video', title_ar: 'ترحيب بالبرنامج', url: 'https://youtu.be/abcdefghijk', dimension: null, sort: 1, active: true, required: true, track_keys: [], exclude_tracks: [] },
  { id: 'c2', kind: 'file', title_ar: 'نموذج سجل المنافع', url: 'https://example.com/f.pdf', dimension: 'impact', min_level: 'intermediate', sort: 1, active: true, required: true, track_keys: [], exclude_tracks: [] },
];

test('بنك المحتوى: وسم المادة لمن هي ومعاينة مسار', async ({ page }) => {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: {} },
      'admin.participants': { success: true, participants: [] },
      'admin.catalog': { success: true, content_items: items, tracks: [{ key: 'M1I2L1', title_ar: 'مسار الأثر' }], journey_stages: [], stage_requirements: [], instruments: [], questions: [], handbook_modules: [], learning_models: [], locked_instruments: [] },
      'admin.curriculum': { success: true, track: 'M1I2L1', items: [items[0], items[1]], chapters: [{ id: 'h1', dimension: 'impact', title: 'سلسلة القيمة' }] },
      'admin.save': { success: true, row: { id: 'c3' } },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await goSection(page, 'بنك المحتوى');
  // الوسم في صف المادة داخل قسم إطارها، والجملة تقول الإطارين الخاليين
  const impact = page.getByRole('region', { name: 'تحويل المشروع إلى أثر', exact: true });
  await expect(impact.getByRole('listitem').filter({ hasText: 'نموذج سجل المنافع' })).toContainText('ملف، من المتوسط فأعلى');
  await expect(page.getByRole('heading', { name: 'مادتان، وإدارة المشروعات وتمكين القائد بلا مادة' })).toBeVisible();
  await expect(page.getByRole('img', { name: /تمكين القائد: فارغ/ })).toBeVisible();

  await page.getByLabel('المسار', { exact: true }).selectOption('M1I2L1');
  const side = page.getByRole('complementary', { name: 'كما يراه صاحب مسار' });
  await expect(side.getByText('مادتان')).toBeVisible();
  await expect(side.getByRole('listitem').filter({ hasText: 'ترحيب بالبرنامج' })).toBeVisible();
  await side.getByText('أبواب كتابه 1').click();
  await expect(side.getByText('سلسلة القيمة')).toBeVisible();
  expect(calls.find((c) => c.action === 'admin.curriculum').track).toBe('M1I2L1');

  await page.getByRole('button', { name: 'أضف مادة: تمكين القائد' }).click();
  const form = page.getByRole('dialog', { name: 'مادة جديدة' });
  await form.getByLabel('النوع').selectOption('link');
  await form.getByLabel('العنوان').fill('دليل القائد الميداني');
  await form.getByLabel('الرابط (https)').fill('https://example.com/guide');
  await form.getByLabel('أو لمستوى واحد فقط').selectOption('beginner');
  await form.getByRole('group', { name: 'استبعاد مسارات (اختياري)' }).getByRole('checkbox', { name: /M1I1L1/ }).check();
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.save')?.row).toMatchObject({
    kind: 'link', title_ar: 'دليل القائد الميداني', dimension: 'leadership', only_level: 'beginner', exclude_tracks: ['M1I1L1'],
  });
});

// كل حالة تحميل واحد للصفحة، والدخول من قبله
async function openBank(page, role_id, calls = []) {
  const list = [
    { ...items[0], id: 'g1', title_ar: 'الأولى', minutes: 12 }, { ...items[0], id: 'g2', title_ar: 'الثانية', minutes: null, sort: 2 },
    { ...items[0], id: 'g3', title_ar: 'الثالثة', minutes: 240, sort: 3, active: false },
  ];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'admin.reorder') b.ids.forEach((id, i) => { list.find((x) => x.id === id).sort = i; });
    await route.fulfill({ json: b.action === 'admin.catalog' ? { success: true, content_items: list, tracks: [], instruments: [], questions: [] } : { success: true } });
  });
  await page.addInitScript((role) => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: role }, ts: Date.now() })), role_id);
  await page.goto(`${ADMIN}#/leaders/content`);
}

test('بنك المحتوى: التحرير والنقل من ⋯ وبلوحة المفاتيح', async ({ page }) => {
  const calls = [];
  await openBank(page, 'admin', calls);
  const names = page.getByRole('region', { name: 'للجميع', exact: true }).getByRole('listitem').locator('.stg-open');
  await expect(names).toHaveText(['الأولى', 'الثانية', 'الثالثة']);
  await page.getByRole('button', { name: 'أفعال أخرى: الأولى' }).click();
  await page.getByRole('menuitem', { name: 'نقل لأسفل' }).click();
  await expect(names).toHaveText(['الثانية', 'الأولى', 'الثالثة']);
  await expect(page.getByText('الأولى صار في الموضع 2 من 3')).toBeAttached();
  await expect(page.getByRole('button', { name: 'أفعال أخرى: الأولى' })).toBeFocused();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(names).toHaveText(['الثانية', 'الثالثة', 'الأولى']);
  expect(calls.filter((c) => c.action === 'admin.reorder').map((c) => c.ids)).toEqual([['g2', 'g1', 'g3'], ['g2', 'g3', 'g1']]);
  // السطر كله يفتح التحرير، والرابط فوقه يفتح مادته
  await page.getByRole('listitem').filter({ hasText: 'موقوفة، فيديو' }).click();
  const form = page.getByRole('dialog', { name: 'تحرير مادة' });
  await expect(form.getByLabel('العنوان')).toHaveValue('الثالثة');
  await form.getByRole('button', { name: 'إلغاء' }).click();
  await expect(page.getByRole('link', { name: 'افتحها: الأولى' })).toHaveAttribute('href', items[0].url);
});

test('بنك المحتوى: من له العرض وحده يفتح ولا يحرر، والشرح خلف «المزيد» على الهاتف بلا تمرير أفقي', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openBank(page, 'viewer');
  await expect(page.getByRole('link', { name: /^افتحها/ })).toHaveCount(3);
  await expect(page.getByRole('button', { name: /أضف مادة|أفعال أخرى/ })).toHaveCount(0);
  await page.getByRole('main').getByRole('button', { name: 'المزيد', exact: true }).click();
  await page.getByRole('button', { name: 'كيف يعمل؟' }).click();
  await expect(page.getByText('اعرضها في الرحلة')).toBeInViewport();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
