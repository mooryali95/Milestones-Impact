import { test, expect } from '@playwright/test';

// قياس الزيارات: ما يُرسَل، ومتى، وكم مرّة. الجامع (/_mi/c من نفس الأصل) طريق وحيد، ولا إدراج مباشر في page_views أبدًا
// (أُغلق بترحيل 20261212150000)؛ فكل طلب إلى /rest/v1/page_views يُسجَّل في legacy ويُفشل الاختبار.
const HOME = 'http://localhost:4301';
const MATRIX = 'http://localhost:4302';
const COLLECT = /\/_mi\/c(\?|$)/;
const LEGACY = /\/rest\/v1\/page_views/;

async function captureViews(page, { status = 204 } = {}) {
  // localhost خارج المضيفات المقيسة (HOSTS في analytics.js): الاختبار وحده يتجاوز الحارس صراحة
  await page.addInitScript(() => { window.__MI_ANALYTICS_TEST__ = true; });
  const sent = [];
  const legacy = [];
  await page.route(COLLECT, (r) => {
    let b = {};
    try { b = JSON.parse(r.request().postData() || '{}'); } catch { /* لا شيء */ }
    if (b.event === 'view') sent.push(b);
    r.fulfill({ status, body: '' });
  });
  await page.route(LEGACY, (r) => { legacy.push(r.request().url()); r.fulfill({ status: 201, body: '' }); });
  await page.route(/supabase\.co\/(rest|functions)\/v1\/(?!page_views)/, (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  sent.legacy = legacy;
  return sent;
}

test('الصفحة الرئيسية ترسل زيارةً واحدة بلا ما يعرّف الشخص', async ({ page }) => {
  const sent = await captureViews(page);
  await page.goto(HOME + '/');
  await expect.poll(() => sent.length).toBe(1);
  await page.waitForTimeout(800);
  expect(sent.length).toBe(1);
  const v = sent[0];
  expect(v.site).toBe('mi-home');
  expect(v.path).toBe('/');
  expect(Object.keys(v).sort()).toEqual(['event', 'lang', 'nl', 'path', 'referrer', 'site', 'title', 'visit_id', 'vw', 'wd']);
  expect(sent.legacy).toEqual([]);
});

test('فشل الجامع (503) يسقط صامتًا: لا رجوع إلى page_views', async ({ page }) => {
  const sent = await captureViews(page, { status: 503 });
  await page.goto(HOME + '/');
  await expect.poll(() => sent.length).toBe(1);
  await page.waitForTimeout(1200);
  expect(sent.legacy).toEqual([]);
});

test('صفحات البرامج تُقاس أيضاً', async ({ page }) => {
  const sent = await captureViews(page);
  await page.goto(HOME + '/projects/');
  await expect.poll(() => sent.map((v) => v.path)).toEqual(['/projects/']);
  expect(sent.legacy).toEqual([]);
});

test('Do Not Track يمنع الإرسال', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { get: () => '1' }));
  const sent = await captureViews(page);
  await page.goto(HOME + '/');
  await page.waitForTimeout(1500);
  expect(sent).toHaveLength(0);
  expect(sent.legacy).toEqual([]);
});

test('المصفوفة تعدّ الشاشة الأولى مرّة واحدة لا مرّتين', async ({ page }) => {
  const sent = await captureViews(page);
  await page.goto(MATRIX + '/');
  await expect.poll(() => sent.length).toBe(1);
  await page.waitForTimeout(1200);
  expect(sent.map((v) => [v.site, v.path])).toEqual([['mi-matrix', '/']]);
  expect(sent.legacy).toEqual([]);
});

test('بلا تجاوز الاختبار: مضيف غير مقيس لا يرسل شيئًا', async ({ page }) => {
  const sent = [];
  await page.route(COLLECT, (r) => { sent.push(1); r.fulfill({ status: 204, body: '' }); });
  await page.route(LEGACY, (r) => { sent.push(2); r.fulfill({ status: 201, body: '' }); });
  await page.goto(HOME + '/');
  await page.waitForTimeout(1500);
  expect(sent).toEqual([]);
});
