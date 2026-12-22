// حارس التصميم نفسه: كل قاعدة تلتقط مخالفتها، والشاشة السليمة تمر. حارس لا يفشل أبدًا لا يحرس شيئًا.
import { test, expect } from '@playwright/test';
import { ALLOW, designFaults } from './support/design-guard.js';

const gold = 'background:rgb(200,164,92);height:48px;width:200px;display:block';
const CASES = [
  ['فعلان بارزان', `<button style="${gold}">اعتمد</button><button style="${gold}">أعد</button>`, /فعلان بارزان معًا: «اعتمد» و«أعد»/],
  ['تمرير جانبي', '<div style="width:600px;height:10px"></div>', /تمرير جانبي/],
  ['نص صغير', '<p style="font-size:11px">نص صغير</p>', /نص 11px/],
  ['هدف لمس صغير', '<div><button style="height:20px;font-size:14px;padding:0">افتح</button></div>', /هدف لمس 20px: «افتح»/],
  ['شريط يغطي آخر الصفحة', '<div style="height:1200px"></div><button style="height:44px">آخر زر</button><nav style="position:fixed;bottom:0;inset-inline:0;height:64px"><a href="#" style="display:block;height:44px">الرئيسية</a></nav>', /الشريط السفلي يغطي «آخر زر»/],
];

test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 390, height: 844 }); await page.goto('http://localhost:4304/'); });
const show = (page, body) => page.setContent(`<!doctype html><html dir="rtl"><meta name="viewport" content="width=device-width"><style>button{font:inherit}</style><body style="margin:0;font-size:16px">${body}</body></html>`);

for (const [name, body, fault] of CASES) {
  test(`يلتقط: ${name}`, async ({ page }) => {
    await show(page, body);
    const found = await page.evaluate(designFaults, ALLOW);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(fault);
  });
}

test('شاشة سليمة بفعل بارز واحد وصفوف متكررة تمر', async ({ page }) => {
  await show(page, `<h1>عنوان</h1><button style="${gold}">اعتمد</button><ul><li><button style="${gold}">افتح</button></li><li><button style="${gold}">افتح</button></li></ul>`);
  expect(await page.evaluate(designFaults, ALLOW)).toEqual([]);
});
