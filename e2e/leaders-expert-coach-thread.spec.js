// خيط الجلسات الفردية عند الخبير: موجز قبل الجلسة، وتأكيد حضور جلسته هو، وخطوة واحدة متفق عليها. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const AXE = require.resolve('axe-core/axe.min.js');
const PORTAL = 'http://localhost:4304/x';
const at = (h) => new Date(Date.now() + h * 36e5).toISOString();

async function mount(page, { width = 390, dark = false } = {}) {
  const calls = [];
  const sessions = [
    { id: 's1', participant_id: 'p1', participant: 'سارة الأحمد', status: 'booked', starts_at: at(-3), ends_at: at(-2), mark: 'confirm', step: null },
    { id: 's2', participant_id: 'p2', participant: 'ماجد العتيبي', status: 'booked', starts_at: at(30), ends_at: at(31), join_url: 'https://meet.example.sa/x' },
    { id: 's3', participant_id: 'p3', participant: 'نورة السالم', status: 'attended', starts_at: at(-50), ends_at: at(-49), mark: 'edit', step: 'تكتب فرضيتها الأولى' },
  ];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const s = sessions.find((x) => x.id === b.id);
    if (b.action === 'xp.coaching-mark') Object.assign(s, { status: b.status, mark: 'edit', step: b.step || null });
    const json = {
      'xp.dashboard': { success: true, features: {}, expert: { full_name: 'د. منى القحطاني', title: 'مستشارة', roles: ['coach'] }, stats: { hours: 2, participants: 3, attended: 1, upcoming: 1, no_show: 0 }, rating: { count: 0, min: 5 }, requests: [], sessions, criteria: {}, advisor_cohorts: [] },
      'xp.session-brief': { success: true, file: true, last: { text: 'يقابل المستفيد الأول', at: at(-200) }, now: { no: 'سبرنت 2 من 5', title: 'البناء', ask: 'كيف سنفعلها؟', left: ['خطة القياس', 'الباب السابع'], review: ['بطاقة المبادرة'] } },
      'xp.coaching-mark': { success: true, status: b.status, step: b.step || null },
    }[b.action] || { success: true, items: [] };
    await route.fulfill({ json });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  await page.setViewportSize({ width, height: 900 });
  await page.goto(PORTAL);
  await page.getByTestId('xp-point-confirm').getByRole('button', { name: 'أكّد الحضور' }).click();
  await expect(page.getByTestId('xp-confirm')).toBeVisible();
  if (dark) await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  return calls;
}
const noOverflow = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test('الإشارة في الصندوق تقود إلى التأكيد، والخطوة تُحفظ مع الحضور مرة واحدة', async ({ page }) => {
  const calls = await mount(page);
  const row = page.getByTestId('session-confirm').filter({ hasText: 'سارة الأحمد' });
  await row.getByRole('button', { name: /^حضر:/ }).click();
  await expect(row).toContainText('ولا تراها جهته');
  await row.getByLabel(/خطوة واحدة/).fill('تعرض خطة القياس على مديرها');
  await noOverflow(page);
  await row.getByRole('button', { name: 'احفظ' }).click();
  await expect(page.getByText('أكّدت حضور سارة الأحمد، والخطوة ظاهرة له الآن.')).toBeVisible();
  expect(calls.filter((c) => c.action === 'xp.coaching-mark')).toEqual([expect.objectContaining({ id: 's1', status: 'attended', step: 'تعرض خطة القياس على مديرها' })]);
});

test('لوحة المفاتيح والغياب: الإلغاء يعيد التركيز إلى زره، و«لم يحضر» يُسأل عنه قبل حفظه', async ({ page }) => {
  const calls = await mount(page);
  const row = page.getByRole('group', { name: /^سارة الأحمد/ });
  await row.getByRole('button', { name: 'حضر: سارة الأحمد', exact: true }).click();
  await row.getByRole('button', { name: 'إلغاء' }).click();
  await expect(row.getByRole('button', { name: 'حضر: سارة الأحمد', exact: true })).toBeFocused();
  const marks = () => calls.filter((c) => c.action === 'xp.coaching-mark').length;
  await row.getByRole('button', { name: 'لم يحضر: سارة الأحمد' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('يظهر له تنبيه بغيابه');
  await page.getByRole('alertdialog').getByRole('button', { name: 'تراجع' }).click();
  await expect.poll(marks).toBe(0);
  await row.getByRole('button', { name: 'لم يحضر: سارة الأحمد' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'سجّل الغياب' }).click();
  await expect.poll(marks).toBe(1);
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
});

test('قبل الجلسة: يبدأ بسؤال الخطوة السابقة، ثم سبرنته وما بقي بيده بالاسم، ولا يُطلب قبل فتحه', async ({ page }) => {
  const calls = await mount(page);
  expect(calls.some((c) => c.action === 'xp.session-brief')).toBe(false);
  const brief = page.getByTestId('session-brief');
  await brief.getByRole('button', { name: /^قبل الجلسة:/ }).click();
  await expect(brief).toContainText('ابدأ بسؤال: هل تمت؟');
  await expect(brief).toContainText('يقابل المستفيد الأول');
  await expect(brief).toContainText('سبرنت 2 من 5، البناء: كيف سنفعلها؟');
  await expect(brief).toContainText('بقي بيده: خطة القياس، الباب السابع. وينتظر المراجعة: بطاقة المبادرة.');
  await expect(brief.getByRole('button', { name: 'افتح ملفه' })).toBeVisible();
});

for (const width of [390, 1280]) for (const dark of [false, true]) {
  test(`سهولة الوصول وبلا تمرير أفقي (${width}${dark ? ' داكن' : ''})`, async ({ page }) => {
    await mount(page, { width, dark });
    await page.getByTestId('session-confirm').first().getByRole('button', { name: /^حضر:/ }).click();
    await page.getByTestId('session-brief').getByRole('button', { name: /^قبل الجلسة:/ }).click();
    await noOverflow(page);
    await page.addScriptTag({ path: AXE });
    const bad = await page.evaluate(async () => (await window.axe.run({ include: [['[data-testid="xp-confirm"]'], ['[data-testid="session-brief"]']] }, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`));
    expect(bad).toEqual([]);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/thread-${width}${dark ? '-dark' : ''}.png`, fullPage: true });
  });
}
