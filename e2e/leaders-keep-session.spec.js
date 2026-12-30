// «ابقني داخلًا على هذا الجهاز» وأجهزة الخبير والجهة (قرار المالك 2026-12-30). الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { orgMe } from './org-fixture.js';

const BASE = 'http://localhost:4304';
const expert = { full_name: 'د. هند الشمري', title: 'مستشارة', email: 'h@x.com', roles: ['coach'], committees: [], dimensions: ['impact'], status: 'active', bio: 'x', weekly_hours: 4, levels: ['beginner'] };
const dash = { success: true, consent_needed: false, switch_to: [], book_access: false, pledge_needed: false, pledge: [], expert, stats: { hours: 0, participants: 0, attended: 0, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [], assignments: [] };
const TOKEN = 't'.repeat(40);

async function mount(page) {
  const calls = [];
  let devices = [{ id: 'a', current: true, user_agent: 'Macintosh; Intel Mac OS X Chrome/131', last_seen_at: '2026-12-30T07:20:00Z' }, { id: 'b', user_agent: 'iPhone Safari/604', last_seen_at: '2026-12-29T17:05:00Z' }];
  const me = orgMe({});
  await page.route(/functions\/v1\/leaders-api/, (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (/sessions-revoke$/.test(b.action)) devices = devices.filter((d) => d.current || (b.id && d.id !== b.id));
    const json = /auth-verify$/.test(b.action) ? { success: true, token: TOKEN } : /sessions-(list|revoke)$/.test(b.action) ? { success: true, sessions: devices }
      : { 'xp.dashboard': dash, 'coord.me': me, 'coord.scorecard': me.preload.scorecard }[b.action] || { success: true, items: [], messages: [], unread: 0 };
    return route.fulfill({ json });
  });
  return calls;
}
const stored = (page, key) => page.evaluate((k) => [localStorage.getItem(k), sessionStorage.getItem(k)], key);

for (const keep of [true, false]) {
  test(`دخول الخبير والخانة ${keep ? 'معلَّمة كما هي: يبقى الرمز على الجهاز' : 'مُزالة: الرمز لهذه النافذة وحدها ويصل الخادم اختياره'}`, async ({ page }) => {
    const calls = await mount(page);
    await page.goto(`${BASE}/x`);
    const box = page.getByRole('checkbox', { name: /ابقني داخلًا/ });
    await expect(box).toBeChecked();
    if (!keep) { await box.uncheck(); await expect(page.getByText('تنتهي جلستك بإغلاق النافذة، أو بعد 12 ساعة.')).toBeVisible(); }
    await page.getByLabel('البريد الإلكتروني').fill('h@x.com');
    await page.getByRole('button', { name: 'أرسل الرمز' }).click();
    await page.getByLabel('رمز التحقق').fill('123456');
    await page.getByRole('button', { name: 'دخول', exact: true }).click();
    await expect(page.getByText('مرحبًا بك')).toBeVisible();
    await expect.poll(() => stored(page, 'mi_leaders_expert_session')).toEqual(keep ? [TOKEN, null] : [null, TOKEN]);
    expect(calls.find((c) => c.action === 'xp.auth-verify').keep).toBe(keep ? undefined : false);
    // تحديث الصفحة في النافذة نفسها لا يُخرجه
    await page.reload();
    await expect(page.getByText('مرحبًا بك')).toBeVisible();
  });
}

for (const [door, path, key, act] of [['الخبير', '/x', 'mi_leaders_expert_session', 'xp'], ['الجهة', '/org', 'mi_leaders_coord_session', 'coord']]) {
  test(`رابط بريد «دخول جديد» يفتح أجهزة ${door}، وإنهاء جهاز يحذفه من القائمة`, async ({ page }) => {
    const calls = await mount(page);
    await page.addInitScript(([k, t]) => localStorage.setItem(k, t), [key, TOKEN]);
    await page.goto(`${BASE}${path}?devices=1`);
    const sheet = page.getByRole('dialog', { name: 'أجهزتك' });
    await expect(sheet.getByText('هذا الجهاز')).toBeVisible();
    await expect(sheet.getByRole('listitem')).toHaveCount(2);
    await expect(page).not.toHaveURL(/devices/);
    await sheet.getByRole('button', { name: 'إنهاء' }).click();
    await expect(sheet.getByRole('listitem')).toHaveCount(1);
    await expect(sheet.getByText('أُنهيت جلسة الجهاز.')).toBeVisible();
    expect(calls.find((c) => c.action === `${act}.sessions-revoke`).id).toBe('b');
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
  });
}
