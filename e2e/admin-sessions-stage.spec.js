// «الحضور والجلسات» بالتصميم المعتمد 2026-12-24: الأسبوع، وما ينتظر تأكيد الحضور، والقادمة، والشهر، و«أضف جلسة»
import { expect, test } from '@playwright/test';

const ADMIN = 'http://localhost:4303/';
const at = (days, hour) => new Date(Date.parse('2026-12-24T00:00:00Z') + days * 864e5 + hour * 36e5).toISOString();
const activities = (o = {}) => ({
  success: true, capacity_ready: true, optional_ready: true, groups_ready: true, archived_programs: [],
  programs: [{ id: 'p1', name: 'برنامج القادة' }], cohorts: [{ id: 'c1', name: 'دفعة الخريف', program_id: 'p1', status: 'running' }], cohort_trainers: { c1: [{ id: 'e1', full_name: 'هدى السالم' }] },
  requirements: [
    { id: 'r1', program_id: 'p1', code: 'T-ATTEND', kind: 'workshop', title_ar: 'أيام التدريب', active: true, config: { sessions_required: 2, verify: 'qr' } },
    { id: 'r3', program_id: 'p1', code: 'O-SESS', kind: 'coaching', title_ar: 'جلسات التوجيه', active: true, config: { sessions_required: 4, minutes: 60 } },
  ],
  workshops: [
    { id: 'w1', requirement_id: 'r1', cohort_id: 'c1', title_ar: 'اليوم الأول', mode: 'in_person', location_ar: 'القاعة', starts_at: at(-4, 6), ends_at: at(-4, 9), active: true, attended: 5, expected: 7 },
    { id: 'w2', requirement_id: 'r1', cohort_id: 'c1', title_ar: 'اليوم الثاني', mode: 'online', starts_at: at(0, 16), ends_at: at(0, 18), active: true, attended: 0, expected: 7 },
  ],
  coaching: [
    { id: 's1', requirement_id: 'r3', status: 'booked', starts_at: at(-2, 13), ends_at: at(-2, 14), participants: { full_name: 'نورة القحطاني' }, experts: { full_name: 'أحمد السالم' } },
    { id: 's2', requirement_id: 'r3', status: 'booked', starts_at: at(2, 13), ends_at: at(2, 14), participants: { full_name: 'جود الخالدي' }, experts: { full_name: 'أحمد السالم' } },
  ],
  coaching_groups: [], ...o,
});

async function open(page, { width = 1440, role = 'admin', data = activities(), query = '' } = {}) {
  const calls = [];
  const state = { data };
  await page.clock.setFixedTime(new Date('2026-12-24T09:00:00Z'));
  await page.setViewportSize({ width, height: 900 });
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'admin.coaching-mark') state.data = { ...state.data, coaching: state.data.coaching.map((s) => (s.id === b.id ? { ...s, status: b.status } : s)) };
    const replies = { 'admin.orgs': { success: true, orgs: [], unassigned: {} }, 'admin.participants': { success: true, participants: [{ id: 'p9', full_name: 'سارة', email: 's@x.com' }] }, 'admin.experts': { success: true, experts: [] }, 'admin.activities': state.data };
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(ADMIN);
  await page.evaluate((r) => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: r }, ts: Date.now() })), role);
  await page.goto(`${ADMIN}#/leaders/activities${query}`);
  await page.reload();
  return calls;
}
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

for (const width of [1440, 390]) {
  test(`الرأس يقول ما ينتظر، و«حضر» من العمود يسجّله فتتغير الجملة (${width})`, async ({ page }) => {
    const calls = await open(page, { width });
    await expect(page.getByRole('heading', { name: 'جلسة تنتظر تأكيد الحضور' })).toBeVisible();
    await expect(page.locator('.ses-wk .is-today')).toContainText('اليوم الثاني');
    await expect(page.getByRole('heading', { name: 'اليوم الثاني، دفعة الخريف' })).toBeVisible();
    await expect(page.locator('.ses-held')).toContainText('5 من 7');
    await expect(page.locator('.ses-tk i.no')).toHaveCount(2);
    await page.getByRole('button', { name: 'سجّل حضورها' }).click();
    const yes = page.getByRole('button', { name: 'حضر نورة القحطاني', exact: true });
    await expect(yes).toBeFocused();
    await yes.click();
    await expect.poll(() => calls.find((c) => c.action === 'admin.coaching-mark')).toMatchObject({ id: 's1', status: 'attended' });
    await expect(page.getByRole('heading', { name: 'جلسة واحدة اليوم' })).toBeVisible();
    expect(await fits(page)).toBe(true);
  });
}

test('يوم من الأسبوع يعرض جلساته، والشهر بأيامه، والأسبوع التالي ثم العودة', async ({ page }) => {
  await open(page);
  await page.locator('.ses-wk button', { hasText: 'اليوم الأول' }).click();
  await expect(page.locator('.ses-rows > li')).toHaveCount(1);
  await page.locator('.ses-rows').getByRole('button', { name: 'ورقة الحضور' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'اعرض الشهر' }).click();
  await expect(page.getByRole('heading', { name: 'ديسمبر 2026' })).toBeVisible();
  await expect(page.locator('.ses-day')).toHaveCount(4);
  await page.getByRole('button', { name: 'الأسبوع التالي' }).click();
  await expect(page.getByText('لا جلسات في هذا الأسبوع.')).toBeVisible();
  await page.getByRole('button', { name: 'هذا الأسبوع' }).click();
  await expect(page.getByRole('heading', { name: 'اليوم الثاني، دفعة الخريف' })).toBeVisible();
});

test('«أضف جلسة»: لكل نوع مكانه، والفردية تفتح نموذجها، و«افتح» ينقل إلى بندها', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'أضف جلسة' }).click();
  await expect(page.getByRole('region', { name: 'أضف جلسة' }).getByRole('link', { name: 'دفعة الخريف' })).toHaveAttribute('href', '#/leaders/programs/c1?view=journey');
  await page.getByRole('button', { name: 'جلسات التوجيه', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'جلسة يدوية: جلسات التوجيه' })).toBeVisible();
  await expect(page).toHaveURL(/\?sub=coaching$/);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'كل الجلسات' }).click();
  await page.locator('.ses-wk button', { hasText: 'جلسة فردية' }).last().click();
  await page.locator('.ses-rows').getByRole('button', { name: 'افتح' }).click();
  await expect(page.locator('#cs-s2')).toBeFocused();
});

test('من يقرأ فقط: لا تسجيل ولا إضافة ولا تعديل، ويرى من حضر', async ({ page }) => {
  await open(page, { role: 'viewer' });
  await expect(page.getByRole('heading', { name: 'جلسة تنتظر تأكيد الحضور' })).toBeVisible();
  for (const name of ['سجّل حضورها', 'أضف جلسة', 'عدّل الجلسة', 'أرسل دعوة الجلسة', 'سمِّ المدرب', /^حضر/]) await expect(page.getByRole('button', { name })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'اعرض رمز الحضور' })).toBeVisible();
});

test('لا جلسات بعد: طرق الإضافة معروضة، وتعذّر القراءة بزر إعادتها', async ({ page }) => {
  await open(page, { data: activities({ workshops: [], coaching: [] }) });
  await expect(page.getByRole('heading', { name: 'لا جلسات قادمة' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'أضف جلسة' })).toBeVisible();
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: { success: false, message: 'تعذّرت القراءة' } }));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'تعذّرت قراءة الجلسات' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'حاول مرة أخرى' })).toBeVisible();
});

test('على الهاتف تُفتح الصفحة من أولها ولو كان صف التبويبات تحت الشاشة', async ({ page }) => {
  await open(page, { width: 390 });
  await page.setViewportSize({ width: 390, height: 600 });
  await page.reload();
  await expect(page.getByRole('button', { name: 'كل الجلسات' })).toBeAttached();
  await expect(page.locator('.ses-held')).toBeAttached();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});
