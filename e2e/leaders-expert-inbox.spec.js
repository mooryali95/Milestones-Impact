// الصندوق الواحد بلا تكرار في بوابة الخبير (قرار المالك 2026-12-13): كل بند مرة واحدة، والرأس و«يومك» وشريحة «الكل» عدد واحد،
// والشريحة في العنوان تبقى بعد التحديث، وبند طلب التعديل يفتح ملف المشارك، ولا تمرير أفقي على الهاتف. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const PORTAL = 'http://localhost:4304/x';
const XP_TOKEN = 'x'.repeat(40);
const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();

const offered = { id: 'r1', status: 'offered', role_ar: 'موجّه', participant: { name: 'نورة السالم' }, expires_at: new Date(Date.now() + 30 * 36e5).toISOString() };
const dashboard = {
  success: true,
  expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor'], bio: 'خبرة', weekly_hours: 4, dimensions: ['impact'], levels: ['beginner'] },
  stats: { hours: 2, participants: 3, attended: 1, upcoming: 0, no_show: 0 },
  rating: { count: 0, min: 5 }, criteria: {}, advisor_cohorts: [],
  requests: [offered],
  sessions: [{ id: 'ss1', status: 'attended', to_rate: true, participant: 'ليلى القحطاني', starts_at: ago(2), ends_at: ago(2) }],
  // صندوق الخادم يحمل البطاقة نفسها التي في «راجع» والعرض نفسه: لا يُعرضان منه مرة ثانية
  queue: {
    items: [
      { type: 'card', key: 'card', n: 1, participant_id: 'p1', name: 'خالد العتيبي', since: ago(3), is_test: false, text: 'بطاقة المبادرة بانتظار اعتمادك' },
      { type: 'card', key: 'card_reopen', n: 1, participant_id: 'p2', name: 'منى الزهراني', since: ago(4), is_test: false, text: 'طلب تعديل بطاقة معتمدة بانتظار قرارك في ملفه' },
      { type: 'offer', key: 'offer', n: 1, request_id: 'r1', participant_id: null, is_test: false, text: 'عرض خدمة' },
    ],
    by_key: { card: 1, card_reopen: 1, offer: 1 }, by_type: { card: 2, offer: 1 }, total: 3, stuck: [], idle: [], per: { p1: 1, p2: 1 }, participants_waiting: 2,
  },
};
const reviews = {
  success: true, advisor: true,
  items: [{ id: 'g1', participant_id: 'p1', status: 'submitted', submitted_at: ago(3), participants: { full_name: 'خالد العتيبي' }, learning_models: { key: 'initiative-charter', title_ar: 'بطاقة المبادرة', fields: [] } }],
  capstones: [], gates_counted: 1, capstones_counted: 0, read_counted: 0, gates_late_counted: 0, capstones_late_counted: 0,
};
const preload = {
  reviews,
  participants: { success: true, items: [], cohorts: [] },
  peers: { success: true, advisor: false, cohorts: [], items: [], pending: 0 },
  sus: { success: true, ready: true, due: false, answered: false },
  second: { success: true, items: [] },
};

async function mount(page) {
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'xp.dashboard') return route.fulfill({ json: b.lite ? dashboard : { ...dashboard, preload } });
    const alone = { 'xp.reviews': reviews, 'xp.participants': preload.participants, 'xp.peer-list': preload.peers, 'xp.sus-state': preload.sus }[b.action];
    if (alone) return route.fulfill({ json: alone });
    if (b.action === 'xp.participant') return route.fulfill({ json: { success: false, message: 'غير متاح في هذا الاختبار' } });
    return route.fulfill({ json: { success: true } });
  });
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  return calls;
}

test('كل بند مرة واحدة، والرأس و«يومك» و«الكل» عدد واحد', async ({ page }) => {
  await mount(page);
  await page.goto(PORTAL);
  const inbox = page.getByRole('region', { name: /^صندوقك/ });
  await expect(inbox).toBeVisible();
  await expect(page.getByText('مطلوب منك الآن')).toHaveCount(0);
  // بطاقة واحدة، وطلب تعديل، وعرض، وتقدير جلسة: أربعة
  await expect.poll(() => page.getByTestId('xp-inbox-total').innerText()).toBe('4');
  await expect.poll(() => page.locator('[data-tile="inbox"] b').innerText()).toBe('4');
  const kinds = page.getByRole('radiogroup', { name: 'نوع العمل' });
  await expect(kinds.getByRole('radio')).toHaveText(['الكل 4', 'بطاقات 1', 'طلبات تعديل 1', 'عروض 1', 'تقديرات 1']);
  await page.getByTestId('xp-account').locator('summary').click();
  await expect.poll(() => page.getByTestId('xp-queue-total').locator('b').innerText()).toBe('4');
  await page.keyboard.press('Escape');
  // لا بند مكرر: البطاقة في «راجع» وحده، والعرض في قسمه وحده
  await expect.poll(() => page.getByText('خالد العتيبي').count()).toBe(1);
  for (const k of ['change:card_reopen:p2', 'offer::r1', 'rate:session:ss1']) await expect.poll(() => page.locator(`[data-inbox-key="${k}"]`).count(), k).toBe(1);
  await expect(page.getByRole('button', { name: 'أقبل' })).toHaveCount(1);
});

test('الشريحة تصفّي وتُكتب في العنوان وتبقى بعد التحديث، والأسهم تنقلها بمحطة Tab واحدة', async ({ page }) => {
  await mount(page);
  await page.goto(PORTAL);
  const kinds = page.getByRole('radiogroup', { name: 'نوع العمل' });
  await kinds.getByRole('radio', { name: /طلبات تعديل/ }).click();
  await expect(page).toHaveURL(/[?&]k=change/);
  await expect(page.getByRole('heading', { name: /طلبات تعديل وبنود/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /^راجع/ })).toBeHidden();
  await expect(page.getByRole('button', { name: 'أقبل' })).toBeHidden();
  await page.reload();
  await expect(page.getByRole('radiogroup', { name: 'نوع العمل' }).getByRole('radio', { name: /طلبات تعديل/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('heading', { name: /^راجع/ })).toBeHidden();
  // محطة Tab واحدة: المختار وحده قابل للتركيز، والسهم (RTL: الأيسر التالي) ينقل الاختيار
  await expect(kinds.locator('[role="radio"][tabindex="0"]')).toHaveCount(1);
  await kinds.getByRole('radio', { name: /طلبات تعديل/ }).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(kinds.getByRole('radio', { name: /عروض/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page).toHaveURL(/[?&]k=offer/);
  await expect(page.getByRole('button', { name: 'أقبل' })).toBeVisible();
  // مربع «في صندوقك» يرفع التصفية
  await page.locator('[data-tile="inbox"]').click();
  await expect(kinds.getByRole('radio', { name: /^الكل/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page).not.toHaveURL(/[?&]k=/);
});

test('بند طلب التعديل يفتح ملف المشارك', async ({ page }) => {
  await mount(page);
  await page.goto(`${PORTAL}?k=change`);
  await page.locator('[data-inbox-key="change:card_reopen:p2"]').getByRole('button').click();
  await expect(page).toHaveURL(/\/x\/p\/p2/);
});

for (const width of [320, 390]) {
  test(`الهاتف ${width}px: الصندوق بشرائحه بلا تمرير أفقي`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await mount(page);
    await page.goto(PORTAL);
    await expect(page.getByRole('radiogroup', { name: 'نوع العمل' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}
