// حماية التكرار (اعتمدها المالك 2026-11-30): وسم «قد يكون مكررًا» في قائمة المشاركين، وعرضه، و«قارن» جنبًا إلى جنب،
// و«دمج» بسبب وتأكيد، و«ليس مكررًا». الخلفية مُحاكاة
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const A = '11111111-2222-3333-4444-000000000001', B = '11111111-2222-3333-4444-000000000002', C = '11111111-2222-3333-4444-000000000003';
const row = (id, full_name, email, extra = {}) => ({ id, full_name, email, phone: '+966551234567', organization_id: null, organization_name: 'سفراء', status: 'pending_approval', placements: [], created_at: '2026-11-20T08:00:00Z', ...extra });
const people = [
  row(A, 'يوسف أبو بكر شريف', 'y1@x.sa', { maybe_duplicate_of: [B] }),
  row(B, 'يوسف ابوبكر شريف', 'y2@x.sa', { maybe_duplicate_of: [A], phone: null }),
  row(C, 'منى العلي', 'm@x.sa', { maybe_duplicate_of: [] }),
];

async function open(page) {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: { total: 0, typed: [] } },
      'admin.participants': { success: true, participants: people, cohorts: [] },
      'admin.erasures': { success: true, ready: [], requests: [] },
      'admin.duplicate-merge': { success: true, keep: b.keep_id, archived: b.other_id },
      'admin.duplicate-dismiss': { success: true },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate(() => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() }));
    window.location.hash = '#/leaders/participants';
  });
  await page.reload();
  await expect(page.getByText('منى العلي')).toBeVisible();
  return calls;
}

test('الوسم والعرض والمقارنة والدمج بسبب وتأكيد', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const calls = await open(page);
  await expect(page.getByTestId('dup-badge')).toHaveCount(2);
  // عرض «قد يكون مكررًا» يقصر القائمة على الموسومين
  const views = page.getByRole('group', { name: 'عروض سريعة' });
  await views.getByRole('button', { name: /^المزيد/ }).click();
  await views.getByRole('button', { name: /قد يكون مكررًا/ }).click();
  await expect(page.locator('tbody tr[data-pid]')).toHaveCount(2);
  await page.getByTestId('dup-badge').first().click();
  const d = page.getByTestId('dup-compare');
  await expect(d).toBeVisible();
  await expect(d).toContainText('y1@x.sa');
  await expect(d).toContainText('y2@x.sa');
  // الجوال مقنَّع جزئيًا
  await expect(d).toContainText('567');
  await expect(d).not.toContainText('551234567');
  // الدمج بلا سبب لا يُرسل
  await d.getByRole('button', { name: 'دمج' }).click();
  expect(calls.some((c) => c.action === 'admin.duplicate-merge')).toBe(false);
  await d.getByRole('textbox').fill('سجّل مرتين ببريدين');
  await d.getByRole('button', { name: 'دمج' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'تأكيد' }).click();
  await expect(d).toBeHidden();
  const m = calls.find((c) => c.action === 'admin.duplicate-merge');
  expect(m).toMatchObject({ reason: 'سجّل مرتين ببريدين' });
  expect([m.keep_id, m.other_id].sort()).toEqual([A, B]);
});

test('«ليس مكررًا» يُرسل الزوج', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const calls = await open(page);
  await page.getByTestId('dup-badge').first().click();
  await page.getByTestId('dup-compare').getByRole('button', { name: 'ليس مكررًا' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'تأكيد' }).click();
  await expect(page.getByTestId('dup-compare')).toBeHidden();
  const x = calls.find((c) => c.action === 'admin.duplicate-dismiss');
  expect([x.keep_id, x.other_id].sort()).toEqual([A, B]);
});
