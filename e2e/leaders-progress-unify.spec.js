// توحيد التقدم (المرحلة 5): «ملخصك» برقم الحلقة نفسه، و«طريقك إلى الشهادة» بصيغتيها، و«قبل الإرسال» في صفحة المبادرة.
// الخلفية مُحاكاة كلها. ومع PROGRESS_SHOTS (مجلد) تُحفظ لقطات 390 و1440 بكثافة 2 للمقارنة، بلا أثر على النتيجة
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { createMockServer } from '../shared/video/mock-server.js';
import { openRow } from './doc-rows.js';

const APP = process.env.LEADERS_URL || 'http://localhost:4304/';
const SHOTS = process.env.PROGRESS_SHOTS || '';
const WIDTHS = SHOTS ? [390, 1440] : [390];

const F2 = {
  title: 'طريقك إلى الشهادة', formula: 2, basis: 'combined', note: null, done: 1, total: 3, complete: false, passed: null,
  items: [
    { key: 'training', label: 'أتممت التدريب المطلوب (6 من 6)', done: true, note: null },
    { key: 'document', label: 'درجة وثيقتك 60 فأكثر', done: false, note: 'لم تُقيَّم بعد' },
    { key: 'approval', label: 'اعتماد النتيجة', done: false, note: null },
  ],
};
const F1 = {
  title: 'طريقك إلى الشهادة', formula: 1, basis: 'legacy', note: 'يلزم 70 للاجتياز', done: 0, total: 1, complete: false, passed: null,
  items: [
    { key: 'continuous', label: 'مؤشر أدائك المستمر (40٪)', done: null, note: '72', value: 72 },
    { key: 'project', label: 'وثيقة مبادرتك (30٪)', done: null, note: 'لم يُحتسب بعد', value: null },
    { key: 'approval', label: 'اعتماد النتيجة', done: false, note: null },
  ],
};
const DOC = { line: 'وثيقة مبادرتك: 3 من 7 فصول · بناء الفصول', score: null, status: 'draft' };

async function open(page, extra) {
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  await page.addInitScript(() => {
    localStorage.setItem('mi_leaders_session', 'tok-demo-recording-00000000');
    localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_next_seen', 'true');
  });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'sus.state') return route.fulfill({ json: { success: false, code: 'unknown_action' } });
    const r = srv.reply(b);
    return route.fulfill({ json: b.action === 'me' ? { ...r, ...extra } : r });
  });
  await page.route(/cloudflareinsights|challenges\.cloudflare/, (r) => r.abort());
  await page.goto(APP);
}

const shot = async (page, name, w) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/${name}-${w}.png`, fullPage: false });
};

for (const w of WIDTHS) {
  test.describe(`عرض ${w}`, () => {
    test.use({ viewport: { width: w, height: w < 600 ? 844 : 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });

    test('ملخصك: رقم الإنجاز هو رقم الحلقة، والمراحل والخطوة التالية وسطر الوثيقة', async ({ page }) => {
      await open(page, { pass_checklist: F2, doc_summary: DOC });
      await openRow(page, 'summary');
      await openRow(page, 'doc');
      const card = page.getByTestId('summary-card');
      await expect(card).toBeVisible();
      const ring = card.locator('.ring[role="progressbar"]');
      const now = await ring.getAttribute('aria-valuenow');
      await expect(card).toContainText(`إنجاز رحلتك ${now}٪`);
      await expect(page.getByTestId('summary-doc')).toHaveText(DOC.line);
      // لا نسبة مجمّعة ولا توقع للدرجة
      await expect(card).not.toContainText('درجتك المتوقعة');
      await shot(page, 'journey-head', w);
    });

    test('طريقك إلى الشهادة، الصيغة 2: X من Y بعلامات مقروءة', async ({ page }) => {
      await open(page, { pass_checklist: F2, doc_summary: DOC });
      await openRow(page, 'summary');
      const fold = page.locator('[data-fold="pass"]');
      await expect(fold).toContainText('1 من 3');
      await fold.locator('summary').click();
      const list = page.getByTestId('pass-checklist');
      await expect(list).toContainText('أتممت التدريب المطلوب (6 من 6)');
      await expect(list).toContainText('لم تُقيَّم بعد');
      await expect(list.locator('[data-done="true"]')).toHaveCount(1);
      await expect(list.locator('[data-done="true"] .sr-only')).toHaveText('مكتمل: ');
      await list.scrollIntoViewIfNeeded();
      await shot(page, 'checklist-f2', w);
    });

    test('طريقك إلى الشهادة، الصيغة 1: المكونات بأوزانها، وما لم يُحتسب يُسمى، بلا مجموع', async ({ page }) => {
      await open(page, { pass_checklist: F1, doc_summary: DOC });
      await openRow(page, 'summary');
      const fold = page.locator('[data-fold="pass"]');
      await fold.locator('summary').click();
      const list = page.getByTestId('pass-checklist');
      await expect(list).toContainText('مؤشر أدائك المستمر (40٪)');
      await expect(list).toContainText('لم يُحتسب بعد');
      await expect(page.getByTestId('pass-checklist-note')).toHaveText('يلزم 70 للاجتياز');
      await list.scrollIntoViewIfNeeded();
      await shot(page, 'checklist-f1', w);
    });

    // المرحلة 2: «قبل التقديم» رأس «ما بقي على وثيقتك»، والجاهزية رقم ثانوي في الحلقة وحدها بسطر «لا تقيس جودة المحتوى»
    test('صفحة المبادرة: «قبل التقديم» يسمي ما بقي، والجاهزية سطر ثانوي لا يقيس الجودة', async ({ page }) => {
      await open(page, { pass_checklist: F2, doc_summary: DOC });
      await page.getByRole('button', { name: 'مبادرتي' }).first().click();
      await openRow(page, 'tasks');
      const card = page.getByTestId('task-list');
      await expect(card).toBeVisible();
      await expect(card.getByTestId('before-submit')).toBeVisible();
      await expect(page.getByTestId('cp-progress')).toContainText('فصول أساسية');
      await openRow(page, 'about');
      await expect(page.locator('.cp-meter')).toContainText('58٪');
      await expect(page.locator('.cp-meter')).toContainText('80٪');
      await expect(page.getByTestId('readiness-note')).toHaveText('لا تقيس جودة المحتوى');
      await card.scrollIntoViewIfNeeded();
      await shot(page, 'initiative', w);
    });
  });
}
