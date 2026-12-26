// رابط تقويم المدير في «الإعدادات»: إنشاؤه، وروابط الإضافة لكل تقويم، واستبداله وإيقافه بتأكيد، وما يراه من لا يملك الكتابة.
// الخلفية مُحاكاة. ويُفحص على الهاتف والحاسوب أن البطاقة لا تتجاوز العرض.
import { test, expect } from '@playwright/test';
import { subscribeLinks } from '../supabase/functions/leaders-api/calendar-feed.js';

const BASE = 'http://localhost:4303/';
const urlOf = (n) => `https://p.supabase.co/functions/v1/leaders-hooks/calendar/11111111-1111-4111-8111-111111111111.${n}.${'k'.repeat(43)}.ics`;
const view = (n, o = {}) => ({ success: true, ready: true, active: true, can_write: true, last_read_at: null, url: urlOf(n), links: subscribeLinks(urlOf(n)), ...o });

async function open(page, first) {
  const ops = [];
  let now = first, n = 1;
  await page.route(/^https?:\/\/(?!localhost)/, async (route) => {
    if (!/functions\/v1\//.test(route.request().url())) return route.abort();
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'admin.calendar-link') return route.fulfill({ json: now });
    if (b.action === 'admin.calendar-link-set') {
      ops.push(b.op);
      if (b.op === 'rotate') n += 1;
      now = b.op === 'off' ? { success: true, ready: true, active: false, can_write: true, last_read_at: null, url: null, links: null } : view(n);
      return route.fulfill({ json: now });
    }
    return route.fulfill({ json: { success: true, contacts: [], passkeys: [], sessions: [], users: [] } });
  });
  await page.goto(BASE);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير المنصة', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'الإعدادات', exact: true }).click();
  const card = page.locator('.settings-section', { hasText: 'تقويمي' });
  await expect(card).toBeVisible();
  await card.scrollIntoViewIfNeeded();
  return { card, ops };
}
const fits = async (page) => expect(await page.locator('.settings-modal').evaluate((x) => x.scrollWidth - x.clientWidth)).toBeLessThanOrEqual(0);

for (const [name, viewport] of [['الهاتف', { width: 390, height: 844 }], ['الحاسوب', { width: 1280, height: 800 }]]) {
  test(`ينشئ الرابط ثم يستبدله ثم يوقفه: ${name}`, async ({ page }, info) => {
    await page.setViewportSize(viewport);
    const { card, ops } = await open(page, { success: true, ready: true, active: false, can_write: true, last_read_at: null, url: null, links: null });
    await fits(page);
    await info.attach('قبل', { body: await card.screenshot(), contentType: 'image/png' });
    await card.getByRole('button', { name: 'أنشئ رابط تقويمي' }).click();
    const google = card.getByRole('link', { name: 'Google' });
    await expect(google).toHaveAttribute('href', subscribeLinks(urlOf(1)).google);
    await expect(card.getByRole('link', { name: 'Apple' })).toHaveAttribute('href', /^webcal:\/\//);
    await expect(card.getByText('لم يقرأه تقويم بعد.')).toBeVisible();
    await fits(page);
    if (process.env.SHOTS) await card.screenshot({ path: `${process.env.SHOTS}/cal-${viewport.width}.png` });
    // الاستبدال بتأكيد: الإلغاء لا يرسل شيئًا
    await card.getByRole('button', { name: 'استبدل الرابط' }).click();
    await page.getByRole('button', { name: 'إلغاء', exact: true }).click();
    expect(ops).toEqual(['on']);
    await card.getByRole('button', { name: 'استبدل الرابط' }).click();
    await page.getByRole('button', { name: 'استبدله', exact: true }).click();
    await expect(google).toHaveAttribute('href', subscribeLinks(urlOf(2)).google);
    await card.getByRole('button', { name: 'أوقفه' }).click();
    await page.getByRole('button', { name: 'أوقف الرابط', exact: true }).click();
    await expect(card.getByRole('button', { name: 'أنشئ رابط تقويمي' })).toBeVisible();
    expect(ops).toEqual(['on', 'rotate', 'off']);
  });
}

test('جلسة بلا عامل ثانٍ: ترى الحالة وطريق التفعيل، بلا الرابط', async ({ page }) => {
  const { card } = await open(page, view(1, { url: null, links: null, last_read_at: '2026-12-22T08:00:00Z' }));
  await expect(card.getByText('لعرضه اضغط «فعّل الكتابة»')).toBeVisible();
  await expect(card.getByText('آخر قراءة من تقويمك')).toBeVisible();
  await expect(card.getByRole('link')).toHaveCount(0);
  await expect(card.getByRole('button')).toHaveText(['أوقفه']);
});

test('قبل ترحيل القاعدة: غير مفعّل، بلا زر', async ({ page }) => {
  const { card } = await open(page, { success: true, ready: false, active: false, can_write: true });
  await expect(card.getByText('غير مفعّل بعد في قاعدة البيانات.')).toBeVisible();
  await expect(card.getByRole('button')).toHaveCount(0);
});

test('دور العرض: لا بطاقة، ومن بقي له رابط من دور سابق يوقفه', async ({ page }) => {
  const { card, ops } = await open(page, view(1, { url: null, links: null, can_write: false }));
  await expect(card.getByText('صلاحيتك صارت للعرض فقط')).toBeVisible();
  await card.getByRole('button', { name: 'أوقفه' }).click();
  await page.getByRole('button', { name: 'أوقف الرابط', exact: true }).click();
  await expect.poll(() => ops).toEqual(['off']);
});
