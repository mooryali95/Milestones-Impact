// تبويب «الرعاية» في ملف الجهة: المقاعد ومدة العقد في المشهد، والقائمة الواحدة، والرموز ونافذة إنشائها، بالفأرة ولوحة المفاتيح والهاتف
import { expect, test } from '@playwright/test';

const BASE = 'http://localhost:4303/admin/';
const org = { id: 'o1', name: 'هيئة المثال', status: 'active', seats: 30, seats_used: 11, invite_code: 'mithal', contract_starts: '2026-01-01', contract_ends: '2099-12-31', domains: [] };
const person = (i, category) => ({ id: `p${i}`, full_name: `مشارك رقم ${i}`, category, exception_kind: null, created_at: '2026-10-05T09:00:00Z' });
const reg = [person(0, 'pending'), ...Array.from({ length: 11 }, (_, i) => person(i + 1, 'inside'))];
const summary = { total: 12, seat_inside: 11, seat_exception: { after: 0, before: 0, over_seats: 0, total: 0 }, derived: 0, pending_sponsorship: 1, pending_holding_seat: 0, covered_elsewhere: 0, rejected_or_revoked: 0, other: 0,
  contract: { state: 'in_term', starts: '2026-01-01', ends: '2099-12-31', seats: 30, seats_used: 11 }, pending: { approvals: 0, sponsorship: 1, members: 1, unlinked: 0 } };

async function open(page, { width = 1280, hash = '#/leaders/orgs/o1?tab=sponsor' } = {}) {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let active = true;
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (route) => route.fulfill({ json: { success: true, contacts: [], passkeys: [], sessions: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'admin.sponsor-code-update') active = b.active;
    const replies = {
      'admin.orgs': { success: true, orgs: [org], unassigned: { total: 0, typed: [] } },
      'admin.org': { success: true, org, participants: [], funnel: { registered: 12 }, by_track: {}, by_via: {}, by_campaign: {}, by_site: {}, sponsor: { summary, rows: reg } },
      'admin.org-journey': { success: true, cohort: null, setup_missing: 0, setup: [], journey_map: null },
      // من لم يصل في السجل يبقى في القائمة
      'admin.org-finance': { success: true, currency: 'USD', list_cents: 9900, org: { ...org, contract_cents: 7500, show_value: true }, kpis: { participants: 13, seats: 30, over: 0, value_cents: 90000, per_participant: 7500, certified: 0, per_certified: null, funnel: { registered: 13, assessed: 5, journey: 2, certified: 0 } },
        rows: [...reg.slice(1).map((r) => ({ id: r.id, full_name: r.full_name, email: 'a@example.org', status: 'enrolled', via: 'link', joined: r.created_at, value_cents: 7500 })), { id: 'z', full_name: 'من القيمة وحدها', status: 'enrolled', via: 'admin', joined: '2026-10-01T09:00:00Z', value_cents: 7500 }] },
      'admin.sponsor-codes': { success: true, ready: true, codes: [{ id: 'k1', code: 'abcd-1234', active, state: active ? 'active' : 'stopped', used: 1, max_uses: 20, users: [{ participant_id: 'p1', full_name: 'مشارك رقم 1', email: 'a@example.org', used_at: '2026-10-05T09:00:00Z' }] }] },
      'admin.org-intake': { success: true, ready: true, cohorts: [{ id: 'c1', name: 'دفعة المثال' }], intake: null, waiting: [] },
      'admin.sponsor-code-create': { success: false, message: 'هذا الرمز مستعمل' },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate(() => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x.com', role_id: 'super_admin' }, ts: Date.now() })); localStorage.clear(); });
  await page.goto(BASE + hash);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'سجل الرعاية' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'المشاركون برعاية الجهة' }).getByRole('listitem').first()).toBeVisible();
  return calls;
}
const people = (page) => page.locator('.os-ppl > li');

test('المشهد يقول المقاعد نصًا، والقائمة تجمع الردين، والتفصيل يفتح بلوحة المفاتيح، والباقون يصلهم التركيز', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('img', { name: 'المقاعد: 11 مثبتًا، 1 ينتظر قرارك، 18 متاحًا من 30' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'ثبّت المعلّقة' })).toBeVisible();
  await expect(people(page).first()).toContainText('رعاية معلّقة');
  const detail = page.getByRole('button', { name: 'تفاصيل رعاية مشارك رقم 1', exact: true });
  await detail.focus();
  await page.keyboard.press('Enter');
  await expect(detail).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.os-more')).toContainText('طريقة الربط');
  await page.getByRole('button', { name: 'اعرض الباقين (5)' }).click();
  await expect(people(page)).toHaveCount(13);
  await expect(people(page).filter({ hasText: 'من القيمة وحدها' })).toContainText('لم تصل حال الرعاية');
  await expect(people(page).nth(8).getByRole('button').first()).toBeFocused();
  await page.getByRole('button', { name: /^معلّقة/ }).click();
  await expect(people(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'امسح الكل' }).click();
  await page.getByRole('searchbox', { name: 'بحث' }).fill('القيمة');
  await expect(people(page)).toHaveCount(1);
});

test('الرمز: نافذة الإنشاء تقول الخطأ وتبقي ما كُتب، وEsc يعيد التركيز، والإيقاف يبقى أثره وعكسه في السطر', async ({ page }) => {
  const calls = await open(page);
  const start = page.getByRole('button', { name: /رمز جديد/ });
  await start.click();
  const dlg = page.getByRole('dialog', { name: 'رمز رعاية جديد' });
  await expect(dlg.getByLabel('الرمز')).toBeFocused();
  await dlg.getByLabel('الرمز').fill('abcd-1234');
  await dlg.getByLabel('الدفعة').selectOption('c1');
  await dlg.getByRole('button', { name: 'أنشئ الرمز' }).click();
  await expect(dlg.getByRole('alert')).toHaveText('لم يُنشأ الرمز: هذا الرمز مستعمل');
  await expect(dlg.getByLabel('الرمز')).toHaveValue('abcd-1234');
  expect(calls.find((c) => c.action === 'admin.sponsor-code-create')).toMatchObject({ org_id: 'o1', code: 'abcd-1234', cohort_id: 'c1' });
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await expect(start).toBeFocused();
  await page.getByRole('button', { name: /من استعمل الرمز ABCD-1234/ }).click();
  await expect(page.getByRole('list', { name: 'من استعمل الرمز ABCD-1234' })).toContainText('مشارك رقم 1');
  await page.getByRole('button', { name: 'أوقفه: ABCD-1234' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('أوقفته الآن، لن يقبله أحد بعد الآن')).toBeVisible();
  // الزر ينتقل إلى أول السطر ومعه التركيز
  await expect(page.getByRole('button', { name: 'أعد تفعيله: ABCD-1234' })).toBeFocused();
  await page.getByRole('button', { name: 'أعد تفعيله: ABCD-1234' }).click();
  await expect(page.getByRole('button', { name: 'أوقفه: ABCD-1234' })).toBeVisible();
});

for (const width of [390, 360]) {
  test(`الهاتف ${width}: بلا تمرير أفقي، والتفصيل والنافذة داخل الشاشة`, async ({ page }) => {
    await open(page, { width });
    const over = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await expect.poll(over).toBeLessThanOrEqual(0);
    await page.getByRole('button', { name: 'تفاصيل رعاية مشارك رقم 0' }).click();
    await expect(page.locator('.os-more')).toBeVisible();
    await expect.poll(over).toBeLessThanOrEqual(0);
    await page.getByRole('button', { name: /رمز جديد/ }).click();
    await expect(page.getByRole('dialog', { name: 'رمز رعاية جديد' }).getByRole('button', { name: 'أنشئ الرمز' })).toBeInViewport();
    await expect.poll(over).toBeLessThanOrEqual(0);
  });
}
