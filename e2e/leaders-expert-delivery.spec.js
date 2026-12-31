// طابور القرار، المرحلة ب (اعتمده المالك 2026-12-04): تفضيل الخبير في «الرسائل» من لوحته (/x?tab=messages): طريقة وصول ما
// ينتظر قراره (مجمّع، فوري لكل عنصر، مرة يوميًا) وساعات الهدوء وملخص «للاطلاع». يظهر لمن فُعّل له الطابور وحده. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { guardDesign } from './support/design-guard.js';

guardDesign(test);

const APP = 'http://localhost:4304/x?tab=messages';
const XP_TOKEN = 'x'.repeat(40);
const delivery = (over = {}) => ({
  active: true, mode: 'grouped', quiet_from: 22, quiet_to: 7, digest: 'daily',
  modes: [
    { key: 'grouped', label: 'مجمّع', hint: 'رسالة واحدة بعدد ما ينتظر' },
    { key: 'instant', label: 'فوري لكل عنصر', hint: 'رسالة لكل عنصر فور وصوله، كما كان.' },
    { key: 'daily', label: 'مرة يوميًا', hint: 'رسالة واحدة في الصباح' },
  ],
  digests: [{ key: 'daily', label: 'يومي' }, { key: 'weekly', label: 'أسبوعي' }, { key: 'off', label: 'لا يصلني' }],
  ...over,
});
const dashboard = {
  success: true,
  expert: { full_name: 'د. منى القحطاني', title: 'مستشارة', roles: ['advisor'], bio: '', weekly_hours: 4, dimensions: [], levels: [] },
  stats: { hours: 0, participants: 0, attended: 0, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [],
};

async function mount(page, d, msgs = {}) {
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'xp.dashboard') return route.fulfill({ json: dashboard });
    if (b.action === 'xp.messages') return route.fulfill({ json: { success: true, items: [], unread: 0, muted: [], categories: [], ...msgs, ...(d ? { delivery: d } : {}) } });
    if (b.action === 'xp.mail-prefs') return route.fulfill({ json: { success: true, delivery: { ...d, ...b.delivery } } });
    return route.fulfill({ json: { success: true } });
  });
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  return calls;
}

test('المفعّل له: الطرق الثلاث بشرحها بلا «مطفأ»، وتغيير الطريقة والهدوء والملخص يُحفظ كل منها وحده', async ({ page }) => {
  const calls = await mount(page, delivery());
  await page.goto(APP);
  const s = page.getByTestId('decision-delivery');
  await expect(s.getByRole('heading', { name: 'ما ينتظر قرارك' })).toBeVisible();
  await expect(s.getByRole('radio', { name: /مجمّع/ })).toBeChecked();
  await expect(s.getByRole('radio')).toHaveCount(6);
  await s.getByRole('radio', { name: /فوري لكل عنصر/ }).check();
  // النتيجة بجانب ما تغيّر، لا في رأس الصفحة
  await expect(s.locator('fieldset').first().getByText('حُفظ اختيارك')).toBeVisible();
  await expect(page.getByText('حُفظ اختيارك')).toHaveCount(1);
  await s.getByLabel('ساعات الهدوء: من').selectOption('21');
  await s.getByRole('radio', { name: 'أسبوعي' }).check();
  await expect(s.getByRole('radio', { name: 'أسبوعي' })).toBeChecked();
  const saves = calls.filter((c) => c.action === 'xp.mail-prefs').map((c) => c.delivery);
  expect(saves).toEqual([{ mode: 'instant' }, { quiet_from: 21 }, { digest: 'weekly' }]);
});

test('غير المفعّل له: لا قسم، وتفضيلات الفئات كما كانت', async ({ page }) => {
  await mount(page, delivery({ active: false }));
  await page.goto(APP);
  await expect(page.getByRole('heading', { name: /ما يصلك بالبريد|تفضيلات/ }).first()).toBeVisible();
  await expect(page.getByTestId('decision-delivery')).toHaveCount(0);
});

const inDays = (n) => new Date(Date.now() + n * 864e5).toISOString();
const note = (id, over = {}) => ({ id, category: 'panel', title: `رسالة ${id}`, excerpt: '', ref: null, action_until: null, resolved_at: null, read_at: inDays(-1), emailed: true, created_at: inDays(-2), ...over });

for (const width of [390, 360]) {
  test(`الهاتف ${width}: ما ينتظره أولًا بخمسة بنود وزر لبقيته، والإعدادان سطران يُفتحان ويُحفظ فيهما، وبند «تم» ينتقل إلى المنجز`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const items = [...Array.from({ length: 7 }, (_, k) => note(`ت${k}`, { ref: `panel:a:${k}`, action_until: inDays(k - 1) })), note('عادية'), note('منجزة', { resolved_at: inDays(-1) })];
    const calls = await mount(page, delivery(), { items, categories: [{ key: 'panel', label: 'لجنة التحكيم', hint: 'ما يُسند إليك' }] });
    await page.goto(APP);
    const wait = page.getByTestId('msg-wait');
    await expect(wait).toHaveCount(5);
    await expect(page.getByTestId('decision-delivery')).toBeHidden();
    await page.getByRole('button', { name: /بقية ما ينتظرك/ }).click();
    await expect(wait).toHaveCount(7);
    await wait.first().getByRole('button', { name: /^تم/ }).click();
    await expect(wait).toHaveCount(6);
    await expect(page.locator('[data-row="done"] > summary small')).toHaveText('2');
    await expect.poll(() => calls.find((c) => c.action === 'xp.messages-done')?.ids).toEqual(['ت0']);
    await page.locator('[data-row="delivery"] > summary').click();
    const s = page.getByTestId('decision-delivery');
    await s.getByRole('radio', { name: /مرة يوميًا/ }).check();
    await expect(s.getByText('حُفظ اختيارك')).toBeVisible();
    await expect(page.locator('[data-row="delivery"] > summary small')).toHaveText('مرة يوميًا');
    await page.locator('[data-row="prefs"] > summary').click();
    await page.getByRole('switch', { name: /لجنة التحكيم/ }).click();
    await expect.poll(() => calls.filter((c) => c.action === 'xp.mail-prefs').at(-1)?.muted).toEqual(['panel']);
  });
}

test('الهاتف: رابط ذيل البريد يفتح «ما يصلك بالبريد» مباشرة', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mount(page, delivery(), { categories: [{ key: 'panel', label: 'لجنة التحكيم', hint: 'ما يُسند إليك' }] });
  await page.goto(`${APP}&prefs=panel`);
  await expect(page.getByRole('switch', { name: /لجنة التحكيم/ })).toBeVisible();
});

test('الهاتف: رفض «تم» في بند أسفل الشاشة يعيده ويُظهر السبب تحت الشريط العلوي', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mount(page, null, { items: Array.from({ length: 5 }, (_, k) => note(`ت${k}`, { ref: `panel:a:${k}`, action_until: inDays(k + 1) })) });
  await page.route(/functions\/v1\/leaders-api/, (route) => (JSON.parse(route.request().postData() || '{}').action === 'xp.messages-done' ? route.fulfill({ json: { success: false, message: 'تعذّر الحفظ' } }) : route.fallback()));
  await page.goto(APP);
  await page.getByTestId('msg-wait').last().getByRole('button', { name: /^تم/ }).click();
  const why = page.getByRole('alert').filter({ hasText: 'تعذّر الحفظ' });
  await expect(why).toBeVisible();
  await expect(page.getByTestId('msg-wait')).toHaveCount(5);
  await expect.poll(async () => { const bar = await page.locator('.topbar').boundingBox(), b = await why.boundingBox(); return b.y >= bar.y + bar.height - 1 && b.y < 844; }).toBe(true);
});
