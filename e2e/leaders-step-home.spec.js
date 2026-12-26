// «رحلتي» بشكل «خطوة واحدة» (تصور «شكل يناسب كل صفحة»، المرحلة 2): أين أنا، وخطوتي، وزر واحد، وما سواها أسطر تُفتح.
import { test, expect } from '@playwright/test';
import { openRow } from './doc-rows.js';

const APP = 'http://localhost:4304/';
const item = (id, title_ar, status, more = {}) => ({ id, code: id, kind: 'self', title_ar, required: true, status, ...more });
const stage = (key, title_ar, phase, status, items = [], more = {}) => ({ key, title_ar, phase, status, items, done: items.filter((i) => i.status === 'done').length, total: items.length, ...more });
const day = (n, h) => { const d = new Date(Date.now() + n * 864e5); d.setUTCHours(h, 0, 0, 0); return d.toISOString(); };
const workshop = item('w1', 'يوم التدريب الثالث', 'pending', { kind: 'attendance', activity: { type: 'workshop', sessions: [{ id: 's1', title: 'يوم التدريب الثالث', starts_at: day(3, 15), ends_at: day(3, 18), location: 'القاعة الكبرى', mode: 'onsite' }] } });
const journey = [
  stage('profile', 'الملف الشخصي', 'admission', 'done'), stage('assessment', 'تحديد المستوى', 'admission', 'done'),
  stage('training', 'التأهيل', 'qualification', 'active', [item('a', 'قراءة الباب الأول', 'done'), item('risk', 'سجل المخاطر', 'pending'), workshop]),
  stage('project', 'المشروع', 'impact', 'locked', [item('b', 'تقديم الوثيقة', 'pending')]),
];
const base = {
  success: true, participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled', name_confirmed: true },
  profile: { full_name: 'سارة الأحمد', approved: true, level: 'intermediate', track: { title: 'القيادة من خلال الآخرين', summary: 'تتقن أدوات العمل.' } },
  journey, progress: 30, passkeys: 1, prompt_passkey: false, advisor: { full_name: 'أمل الحربي' }, group: { name: 'المجموعة الثانية', members: 5 },
  doc_summary: { line: 'وثيقة مبادرتك: 3 من 8 فصول أساسية · بناء الفصول', score: null, chapters: { done: 3, total: 8 }, status: 'draft' },
};
const FINAL = { decision: 'pass', decision_ar: 'اجتاز', score: 82, notes: 'عمل متقن.' };
const STATES = {
  step: base,
  returned: { ...base, journey: journey.map((s) => (s.key === 'training' ? { ...s, items: s.items.map((i) => (i.id === 'risk' ? { ...i, status: 'returned', note: 'سمِّ مالكًا لكل خطر.' } : i)) } : s)) },
  wait: { ...base, participant: { ...base.participant, status: 'pending_approval' }, profile: { ...base.profile, approved: false, track: null }, doc_summary: null, advisor: null, group: null,
    journey: [journey[0], journey[1], { ...journey[2], status: 'locked' }, journey[3]], progress: 20 },
  final: { ...base, participant: { ...base.participant, status: 'completed' }, journey: journey.map((s) => ({ ...s, status: 'done', items: s.items.map((i) => ({ ...i, status: 'done', activity: undefined })) })), progress: 100, final: FINAL,
    doc_summary: { line: 'وثيقة مبادرتك: مقبولة', score: 'درجتها 84 من 100', chapters: null, status: 'approved' } },
};

async function open(page, me, { width = 390, height = 844, sus = false, calls = [], dark = false } = {}) {
  await page.setViewportSize({ width, height });
  await page.route(/functions\/v1\/leaders-api/, (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    calls.push(b);
    return r.fulfill({ json: b.action === 'me' ? me : b.action === 'certificate' ? { success: true, certificate: null } : b.action === 'sus.state' ? { success: true, ready: true, due: sus }
      : b.action === 'impact.mine' || b.action === 'capstone.get' ? { success: false } : { success: true, items: [] } });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-stephome-00000000000000000'); });
  await page.goto(APP);
  await expect(page.locator('.j-home')).toBeVisible();
  if (dark) await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
}
const shot = (page, name) => page.screenshot({ path: test.info().outputPath(`${name}.png`), animations: 'disabled' });
const row = (page, id) => page.locator(`details[data-row="${id}"]`);

const HEAD = { step: 'سارة، خطوتك الآن: سجل المخاطر', returned: 'سارة، مطلوب تعديله: سجل المخاطر', wait: 'شكرًا سارة، نتيجتك قيد المراجعة', final: null };
const BTN = { step: 'ابدأ «سجل المخاطر»', returned: 'عدّل «سجل المخاطر»' };
for (const [name, me] of Object.entries(STATES)) {
  for (const width of [320, 390, 1280]) {
    test(`حالة «${name}» بعرض ${width}: جملة واحدة وزر ذهبي واحد ظاهر بلا تمرير أفقي`, async ({ page }) => {
      await open(page, me, { width, height: width === 1280 ? 900 : width === 320 ? 640 : 844 });
      const h1 = page.getByRole('heading', { level: 1 });
      await expect(h1).toHaveCount(1);
      await expect(h1).toBeInViewport();
      if (HEAD[name]) await expect(h1).toHaveText(HEAD[name]);
      const gold = page.locator('.j-home .btn.gold:visible');
      await expect(gold).toHaveCount(BTN[name] ? 1 : 0);
      if (BTN[name]) { await expect(gold).toHaveText(BTN[name]); await expect(gold).toBeInViewport({ ratio: 1 }); }
      if (name === 'returned') await expect(page.getByTestId('home-line')).toHaveText('ملاحظة مستشارك: سمِّ مالكًا لكل خطر.');
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      await shot(page, `home-${name}-${width}`);
    });
  }
}

test('الموضع والأسطر بقيمها، وكلها مطوية ما دام في رحلته', async ({ page }) => {
  await open(page, base);
  await expect(page.getByTestId('return-state')).toHaveText('المرحلة 3 من 4: التأهيل');
  await expect(row(page, 'doc').locator('> summary')).toContainText('أنجزت 3 من 8 فصول أساسية');
  await expect(row(page, 'meet').locator('> summary')).toContainText('جلستك القادمة');
  await expect(row(page, 'stages').locator('> summary')).toContainText('أنجزت 2 من 4 مراحل');
  await expect(row(page, 'summary').locator('> summary')).toContainText('30٪');
  await expect(page.locator('.j-home details[data-row][open]')).toHaveCount(0);
});

test('الزر يفتح سطر المراحل ويصل إلى البند نفسه ويأخذ التركيز', async ({ page }) => {
  await open(page, base);
  await page.getByRole('button', { name: 'ابدأ «سجل المخاطر»' }).click();
  await expect(row(page, 'stages')).toHaveAttribute('open', '');
  await expect(page.locator('#item-risk')).toBeFocused();
  await expect(page.locator('#item-risk')).toBeInViewport();
  await shot(page, 'home-goto');
});

for (const width of [390, 1280]) {
  test(`الأسطر المفتوحة بعرض ${width}: كل ما كان في الرئيسية باقٍ`, async ({ page }) => {
    await open(page, base, { width });
    for (const id of ['doc', 'meet', 'stages', 'summary', 'more']) await openRow(page, id);
    await expect(page.getByTestId('my-advisor')).toBeVisible();
    await expect(page.getByTestId('summary-card')).toBeVisible();
    await expect(page.locator('[data-fold="track"]')).toBeVisible();
    await expect(page.locator('[data-tool="book"]')).toBeVisible();
    await expect(page.locator('.j-session')).toContainText('يوم التدريب الثالث');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: test.info().outputPath(`home-rows-${width}.png`), animations: 'disabled', fullPage: true });
  });
}

test('النتيجة الختامية ظاهرة وسطر الشهادة مفتوح وحده', async ({ page }) => {
  await open(page, STATES.final);
  await expect(page.getByTestId('final-result')).toBeVisible();
  await expect(row(page, 'summary')).toHaveAttribute('open', '');
});

test('رأيك في المنصة: سؤال في كل مرة، ثم الإرسال بالإجابات العشر', async ({ page }) => {
  const calls = [];
  await open(page, base, { sus: true, calls });
  await openRow(page, 'sus');
  const sus = row(page, 'sus');
  await expect(sus.getByRole('radiogroup')).toHaveCount(1);
  await shot(page, 'home-sus');
  for (let i = 0; i < 10; i += 1) {
    await expect(sus).toContainText(`${i + 1} من 10`);
    await sus.getByRole('radio').nth(3).click();
  }
  await sus.getByRole('button', { name: 'السابق' }).click();
  await expect(sus.getByRole('radio').nth(3)).toHaveAttribute('aria-checked', 'true');
  await sus.getByRole('radio').nth(4).click();
  await sus.getByRole('button', { name: 'أرسل رأيي' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'sus.submit')?.answers).toEqual([4, 4, 4, 4, 4, 4, 4, 4, 4, 5]);
});

test('الداكن: الرأس والأسطر مقروءة', async ({ page }) => {
  await open(page, base, { dark: true });
  await openRow(page, 'stages');
  await shot(page, 'home-dark');
});
