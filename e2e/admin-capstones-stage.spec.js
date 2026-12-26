// صفحة المبادرات بالتصميم المعتمد (2026-12-24): تبدأ بما ينتظر الإدارة، والتبويبات بأعدادها، والأسطر، والجدول باقٍ، وعلى الهاتف كذلك.
// الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { guardDesign } from './support/design-guard.js';

const BASE = 'http://localhost:4303/';
const row = (id, name, turn, x = {}) => ({ participant_id: id, full_name: name, organization: 'وزارة التجربة', scope: 'org', initiative: `مبادرة ${name}`, status: 'submitted', initiative_stage: 'submitted', turn, waited_days: 3, waiting: { over: false, days: 3 }, reviewer: { state: 'none' }, reviewer_state: 'none', completeness: { done: 20, total: 36 }, submitted_at: '2026-12-12T09:00:00Z', ...x });
const ROWS = [
  row('p1', 'خالد المطيري', 'mine', { waited_days: 12, waiting: { over: true, days: 12 } }),
  row('p2', 'منى الحربي', 'mine'),
  row('p3', 'سارة القحطاني', 'experts', { reviewer: { state: 'assigned', name: 'أحمد السالم' }, reviewer_state: 'assigned' }),
  row('p4', 'دانة العلي', 'approved', { status: 'approved', initiative_stage: 'approved', score: 82, waited_days: null, waiting: null }),
];
const STAGES = { not_started: 2, card: 1, chapters: 3, submitted: 3, returned: 0, accepted: 0, sponsor: 0, approved: 1 };
const TURNS = { mine: 2, experts: 1, owners: 6, rated: 0, approved: 1 };
const reply = (b) => {
  const rows = ROWS.filter((r) => (!b.turn || r.turn === b.turn) && (!b.stage || r.initiative_stage === b.stage) && (!b.q || r.full_name.includes(b.q)));
  return { success: true, rows, total: rows.length, page: 1, per: 50, sort: '-waited', counts: { stages: STAGES, flags: { no_reviewer: 2, sponsor_expired: 0, over_sla: 1, card_ready: 0 }, cards: {}, turns: TURNS },
    facets: { orgs: [{ id: 'o1', name: 'وزارة التجربة', n: 4 }], cohorts: [{ id: 'c1', name: 'الدفعة الأولى', n: 4 }], reviewers: [] }, summary: { stages: STAGES, turns: TURNS, late: 1, oldest: { id: 'p1', days: 12 } } };
};

async function setup(page, { size = { width: 1440, height: 900 }, role = 'super_admin', phone = false, hash = '#/leaders/capstones' } = {}) {
  await page.setViewportSize(size);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const r = { 'admin.capstones': reply(b), 'admin.capstone': { success: false, message: 'تعذّر' }, 'admin.capstone-approve-pending': { success: true, count: 0 }, 'admin.orgs': { success: true, orgs: [], unassigned: { total: 0, typed: [] } } };
    await route.fulfill({ json: r[b.action] ?? { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate(([r, on]) => {
    localStorage.clear();
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: r }, ts: Date.now() }));
    if (!on) localStorage.setItem('mi_admin_mobile_ui:a@x', 'off');
  }, [role, phone]);
  await page.goto(BASE + hash);
  await page.reload();
  await expect(page.getByTestId('cap-rows').or(page.locator('.cps-table'))).toBeVisible();
  return calls;
}
const lists = (calls) => calls.filter((c) => c.action === 'admin.capstones');
const tabs = (page) => page.getByRole('group', { name: 'المبادرات بحسب من عنده الآن' });
const rows = (page) => page.getByTestId('cap-rows').locator('[data-row]');

guardDesign(test);

test('تفتح على ما ينتظر الإدارة، والتبويب يصفّي الأسطر ويُكتب في الرابط ويبقى بعد التحديث', async ({ page }) => {
  const calls = await setup(page);
  expect(lists(calls)[0]).toMatchObject({ turn: 'mine' });
  await expect(page.locator('.stg-line')).toHaveText('مبادرتان تنتظران قرارك');
  await expect(rows(page)).toHaveCount(2);
  await tabs(page).getByRole('button', { name: /عند المراجعين/ }).click();
  await expect(rows(page)).toHaveCount(1);
  expect(lists(calls).at(-1)).toMatchObject({ turn: 'experts' });
  await expect.poll(() => page.evaluate(() => window.location.hash)).toContain('view=experts');
  await page.reload();
  await expect(rows(page)).toHaveCount(1);
  // الجملة والنهر للمجموعة كلها، فلا يتغيران بالتبويب
  await expect(page.locator('.stg-line')).toHaveText('مبادرتان تنتظران قرارك');
});

test('الفعل الذهبي واحد ويفتح الأقدم، والسطر يفتح مبادرته', async ({ page }) => {
  await setup(page);
  await expect(page.locator('.stg-go')).toHaveCount(1);
  await page.getByRole('button', { name: 'ابدأ بالأقدم' }).click();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toContain('/capstones/p1');
  await page.goBack();
  await rows(page).nth(1).locator('.stg-open').click();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toContain('/capstones/p2');
});

test('التحديد يُظهر شريط الأفعال، والجدول باقٍ بأعمدته ويُتذكر، والتصفية تحمل المراحل والتنبيهات', async ({ page }) => {
  const calls = await setup(page);
  await rows(page).first().getByTestId('bulk-pick').check();
  await expect(page.getByTestId('bulk-count')).toContainText('مبادرة واحدة');
  await page.getByRole('button', { name: 'إلغاء التحديد' }).click();
  await page.getByRole('button', { name: /^تصفية/ }).click();
  await page.locator('.flt-panel').getByLabel('المرحلة أو التنبيه').selectOption('approved');
  await expect(rows(page)).toHaveCount(1);
  expect(lists(calls).at(-1)).toMatchObject({ stage: 'approved' });
  await page.getByTestId('cap-as-table').click();
  await expect(page.locator('.cps-table tr[data-row="p4"]')).toBeVisible();
  await page.reload();
  await expect(page.locator('.cps-table')).toBeVisible();
});

test('عرض فقط: لا تحديد ولا أفعال جماعية', async ({ page }) => {
  await setup(page, { role: 'viewer' });
  await expect(rows(page).first()).toBeVisible();
  await expect(page.getByTestId('bulk-pick')).toHaveCount(0);
});

for (const phone of [false, true]) {
  test(`الهاتف${phone ? ' بطبقته' : ''}: بلا تمرير جانبي، والتبويبات والأسطر تعمل`, async ({ page }) => {
    await setup(page, { size: { width: 390, height: 844 }, phone });
    await expect(rows(page)).toHaveCount(2);
    await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await tabs(page).getByRole('button', { name: /^الكل/ }).click();
    await expect(rows(page)).toHaveCount(4);
  });
}
