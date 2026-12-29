// طابور القرار، المرحلة ب (اعتمده المالك 2026-12-04): تفضيل الخبير في «الرسائل» من لوحته (/x?tab=messages): طريقة وصول ما
// ينتظر قراره (مجمّع، فوري لكل عنصر، مرة يوميًا) وساعات الهدوء وملخص «للاطلاع». يظهر لمن فُعّل له الطابور وحده. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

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

async function mount(page, d) {
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'xp.dashboard') return route.fulfill({ json: dashboard });
    if (b.action === 'xp.messages') return route.fulfill({ json: { success: true, items: [], unread: 0, muted: [], categories: [], ...(d ? { delivery: d } : {}) } });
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
