// شكل شاشات البداية (المرحلة 4ب): الترحيب والملف والدفع والانتظار والقياس «خطوة واحدة» بلا بطاقات. هنا ما يخص الشكل
// وما أضافه: التحقق من الدفع قبل الدفع من جديد، وطلب الرعاية داخل سطره، والأسئلة بلا استشارة ولا شريط تنقل ولها مخرج.
import { test, expect } from '@playwright/test';
import { openRow } from './doc-rows.js';

const APP = 'http://localhost:4304/';
const AXE = require.resolve('axe-core/axe.min.js');
test.use({ serviceWorkers: 'block', timezoneId: 'Asia/Riyadh', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 320, height: 640 } });

const PRICES = { currency: 'USD', assessment: 1900, program: 9900 };
const OPTS = ['نادرًا جدًا', 'نادرًا', 'أحيانًا', 'غالبًا', 'دائمًا'].map((label, k) => ({ k, label }));
const QUESTIONS = [
  { id: 'q1', dimension: 'milestone', tier: 'behavior', kind: 'likert', text: 'أختم كل اجتماع متابعة بقرار موثق وصاحب له.', options: OPTS },
  { id: 'q2', dimension: 'impact', tier: 'knowledge', kind: 'choice', text: 'ما الذي يثبت أثر المبادرة؟', options: [{ k: 0, label: 'تقرير ختامي يصف ما أُنجز من أعمال' }, { k: 1, label: 'تغيّر سلوك المستفيدين' }] },
];
const stage = (key, title_ar, status) => ({ key, title_ar, phase: 'admission', status, items: [], done: 0, total: 0 });
/** at: الشاشة التي يقف عندها. patch: ما يخص الاختبار من me */
function account(at, patch = {}) {
  const assessed = ['wait', 'program', 'retake'].includes(at);
  return {
    success: true,
    participant: { id: 'p1', full_name: 'سارة عبدالله الأحمد', email: 'sara@x.sa', status: 'registered', organization_linked: false, consented_at: '2026-11-01T00:00:00Z' },
    profile: { approved: ['program', 'retake'].includes(at), track: assessed ? { title: 'مسار التنفيذ' } : null },
    journey: [stage('profile', 'الملف الشخصي', ['welcome', 'profile'].includes(at) ? 'active' : 'done'), stage('assessment', 'تحديد المستوى', assessed ? 'done' : 'active')],
    access: { enabled: true, assessment: at === 'fee' ? null : 'paid', program: at === 'retake' ? 'paid' : null, prices: PRICES, sponsor: null, request: null },
    baseline_submitted_at: assessed ? '2026-12-01T10:00:00Z' : null, progress: 10, passkeys: 1, prompt_passkey: false, ...patch,
  };
}
async function open(page, at, { patch = {}, replies = {}, url = '' } = {}) {
  const s = { calls: [], me: account(at, patch) };
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    s.calls.push(b);
    const own = replies[b.action]?.(b, s);
    await route.fulfill({ json: own || {
      me: s.me,
      'assessment.get': { success: true, assessment: { id: 'a1', kind: 'baseline', status: 'in_progress', est_minutes: 35 }, questions: QUESTIONS, answers: {}, before: {} },
    }[b.action] || { success: true } });
  });
  await page.addInitScript((seen) => { localStorage.setItem('mi_leaders_session', 'tok-entry-0000000000000000'); if (seen) localStorage.setItem('mi_leaders_welcome_seen', 'true'); }, at !== 'welcome');
  await page.goto(`${APP}${url}`);
  return s;
}
const heading = (page, name) => page.getByRole('heading', { level: 1, name });

for (const [at, name] of /** @type {const} */ ([['welcome', 'أهلًا سارة'], ['profile', /عرّفنا بك/], ['fee', 'القياس المبدئي'], ['program', 'أكمل رحلتك في البرنامج'], ['wait', 'مسارك قيد الاعتماد'], ['quiz', 'لنحدد نقطة انطلاقك']])) {
  test(`${at}: عنوان واحد وزر بارز واحد على الأكثر، بلا بطاقة ولا تمرير أفقي عند 320`, async ({ page }) => {
    await open(page, at);
    await expect(heading(page, name)).toBeVisible();
    await expect(page.locator('main h1')).toHaveCount(1);
    await expect(page.locator('main .btn.gold')).toHaveCount(at === 'wait' ? 0 : 1);
    await expect(page.locator('main .card')).toHaveCount(0);
    await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.addScriptTag({ path: AXE });
    // الفيديو وحده خارج الفحص: تحكمه بالمتصفح
    await expect.poll(async () => await page.evaluate(async () => (await /** @type {any} */ (window).axe.run({ include: ['main'], exclude: ['video'] }, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`))).toEqual([]);
  });
}

test('عاد من الدفع ولم يصل التأكيد: الزر البارز «تحقق»، والدفع من جديد رابط، والتحقق يفتح القياس حين يصل', async ({ page }) => {
  await page.clock.install();
  const s = await open(page, 'fee', { url: '?paid=assessment', replies: { 'pay.checkout': () => ({ success: false, message: 'الدفع غير متاح الآن' }) } });
  await expect(heading(page, 'نؤكد دفعتك…')).toBeVisible();
  for (let i = 0; i < 19; i += 1) await page.clock.runFor(2500);
  const check = page.getByRole('button', { name: 'تحقق من الدفع' });
  await expect(check).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('إن خُصم المبلغ فسيُفعَّل حقك خلال دقائق');
  await expect(page.locator('main .btn.gold')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'ادفع وابدأ القياس' })).toHaveCount(0);
  await check.click();
  await expect(page.getByRole('alert')).toContainText('لم يصلنا تأكيد الدفع بعد');
  expect(s.calls.some((c) => c.action === 'pay.checkout')).toBe(false);
  // من لم يُكمل الدفع يفتح صفحته من جديد
  await page.getByRole('button', { name: /لم أُكمل الدفع/ }).click();
  await expect.poll(() => s.calls.filter((c) => c.action === 'pay.checkout').length).toBe(1);
  s.me = account('quiz');
  await check.click();
  await expect(heading(page, 'لنحدد نقطة انطلاقك')).toBeVisible();
});

test('طلب إعادة القياس يبقى ظاهرًا أثناء انتظار تأكيد الدفع وبعده، والزر البارز للدفع', async ({ page }) => {
  const retake = { title: 'نحتاج منك إعادة القياس', text: 'رحلتك مفتوحة وما كتبته محفوظ.', requested_at: '2026-12-20T10:00:00Z' };
  await page.clock.install();
  await open(page, 'program', { url: '?paid=program', patch: { retake } });
  await expect(heading(page, 'نؤكد دفعتك…')).toBeVisible();
  await expect(page.getByTestId('retake-open')).toContainText(retake.text);
  for (let i = 0; i < 19; i += 1) await page.clock.runFor(2500);
  await expect(page.getByTestId('retake-open')).toContainText(retake.text);
  await expect(page.locator('main .btn.gold')).toHaveText('تحقق من الدفع');
});

test('رشّحتني جهة ولا أملك رمزًا: داخل سطره، والتركيز لا يضيع، والطلب يظهر قبل الدفع، وإلغاء متعثر يُقال', async ({ page }) => {
  let cancels = 0;
  const s = await open(page, 'fee', { replies: {
    'me.sponsor-code': () => ({ success: false, message: 'الرمز غير صحيح' }),
    'sponsor.request': (b, x) => { x.me = account('fee', { access: { ...x.me.access, request: { status: 'pending', kind: 'claim', typed_name: b.typed_name } } }); return { success: true }; },
    'sponsor.cancel': (_b, x) => { cancels += 1; if (cancels === 1) return { success: false, message: 'تعذّر الاتصال' }; x.me = account('fee'); return { success: true }; },
  } });
  const row = await openRow(page, 'sponsor');
  const code = page.getByLabel('رمز الجهة الراعية');
  await code.fill('ABCD12');
  await row.getByRole('button', { name: 'تحقق', exact: true }).click();
  await expect(row.getByRole('alert')).toHaveText('الرمز غير صحيح');
  await expect(row).toHaveAttribute('open', '');
  await row.getByRole('button', { name: 'رشّحتني جهة ولا أملك رمزًا' }).click();
  const name = page.getByLabel('اسم الجهة الراعية');
  await expect(name).toBeFocused();
  await row.getByRole('button', { name: 'إلغاء' }).click();
  await expect(code).toBeFocused();
  await row.getByRole('button', { name: 'رشّحتني جهة ولا أملك رمزًا' }).click();
  await name.fill('هيئة الاختبار');
  await row.getByRole('button', { name: 'أرسل طلب التحقق' }).click();
  const note = page.getByRole('status').filter({ hasText: 'طلب رعاية «هيئة الاختبار» قيد المراجعة' });
  await expect(note).toBeFocused();
  await expect(page.locator('details[data-row="sponsor"]')).toHaveCount(0);
  await note.getByRole('button', { name: 'ألغِ الطلب' }).click();
  await expect(note.getByRole('alert')).toHaveText('تعذّر الاتصال');
  await note.getByRole('button', { name: 'ألغِ الطلب' }).click();
  await expect(note).toHaveCount(0);
  expect(s.calls.find((c) => c.action === 'sponsor.request')).toMatchObject({ typed_name: 'هيئة الاختبار' });
});

test('شروط الدفع والضريبة والإيصال ظاهرة بلا طي بجوار زر الدفع', async ({ page }) => {
  await open(page, 'program');
  for (const t of ['بالدفع توافق على', 'ضريبة القيمة المضافة', 'ويصلك الإيصال على sara@x.sa']) await expect(page.getByText(t)).toBeVisible();
  await expect(page.locator('details .pay-fine')).toHaveCount(0);
});

test('انتظار الاعتماد بعد فوات الموعد: يُقال إنه تأخر، ولا وعد بتاريخ مضى', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:00:00Z'));
  await open(page, 'wait');
  await expect(page.getByText('كان الموعد الخميس، 3 ديسمبر، وتأخر عنه.')).toBeVisible();
  await expect(page.getByText('أي قبل نهاية')).toHaveCount(0);
  await expect(page.getByText('لا يلزمك شيء الآن.')).toBeVisible();
});

test('الأسئلة: لا استشارة ولا شريط تنقل، والمخرج في رأسها، والرعاية ورأس الخطوات فوق المقدمة وحدها', async ({ page }) => {
  await open(page, 'retake', { url: '?tab=assessment', patch: { access: { enabled: true, assessment: 'sponsor', program: 'sponsor', prices: PRICES, sponsor: { name: 'هيئة الاختبار', value_cents: 500000 }, request: null }, retake: { title: 'نحتاج منك إعادة القياس', text: 'أعد القياس بتأنٍّ.', requested_at: '2026-12-20T10:00:00Z' } } });
  const again = page.getByRole('button', { name: 'أعد القياس' });
  await expect(again.or(page.getByRole('button', { name: 'ابدأ', exact: true })).first()).toBeVisible();
  if (await again.isVisible()) await again.click();
  await expect(page.locator('.tabbar')).toBeVisible();
  await page.getByRole('button', { name: 'ابدأ', exact: true }).click();
  await expect(heading(page, QUESTIONS[0].text)).toBeFocused();
  await expect(page.locator('.tabbar')).toBeHidden();
  await expect(page.locator('.cs-fab')).toBeHidden();
  await expect(page.getByTestId('quiz-pos')).toHaveText('سؤال 1 من 2 · بقي نحو 35 دقيقة');
  await expect(page.getByRole('button', { name: 'التالي' })).toHaveCount(0);
  for (const r of await page.getByRole('radio').all()) expect((await r.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await page.getByRole('radio', { name: /غالبًا/ }).click();
  await expect(heading(page, 'أنهيت ثلث الطريق')).toBeFocused();
  await expect(page.getByRole('progressbar', { name: 'تقدمك في القياس' })).toHaveAttribute('aria-valuetext', 'أجبت 1 من 2');
  // المختار سطر كغيره بمعيّن ممتلئ، لا صندوق ملوّن
  await page.getByRole('button', { name: /واصل/ }).click();
  await page.getByRole('button', { name: 'السابق' }).click();
  await expect(page.getByRole('radio', { checked: true })).toHaveCSS('border-top-width', '0px');
  await page.mouse.move(0, 0);
  await expect(page.getByRole('radio', { checked: true })).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await page.getByRole('button', { name: 'اخرج' }).click();
  await expect(page.locator('.tabbar')).toBeVisible();
});

test('أول قياس: الرأس والرعاية في المقدمة، ثم يذهبان مع أول سؤال', async ({ page }) => {
  await open(page, 'quiz', { patch: { access: { enabled: true, assessment: 'sponsor', program: 'sponsor', prices: { ...PRICES, currency: 'SAR' }, sponsor: { name: 'هيئة الاختبار', value_cents: 500000 }, request: null } } });
  const rail = page.getByRole('navigation', { name: 'خطوات البداية' });
  await expect(rail).toBeVisible();
  await expect(page.getByRole('note')).toHaveText('برعاية هيئة الاختبار. قيمة رحلتك 5,000 SAR مغطاة بالكامل من جهتك.');
  await page.getByRole('button', { name: 'ابدأ', exact: true }).click();
  await expect(heading(page, QUESTIONS[0].text)).toBeVisible();
  await expect(rail).toHaveCount(0);
  await expect(page.getByRole('note')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'اخرج' })).toHaveCount(0);   // لا رحلة وراءه بعد
});

test('جولة العرض: ما تحت السؤال يُمرَّر فوق لوحتها الثابتة', async ({ page }) => {
  await open(page, 'quiz');
  await page.getByRole('button', { name: 'ابدأ', exact: true }).click();
  await expect(page.locator('main')).toHaveCSS('padding-bottom', '0px');
  await page.evaluate(() => { const d = document.createElement('div'); d.className = 'tour'; d.style.height = '0'; document.body.append(d); });
  await expect(page.locator('main')).toHaveCSS('padding-bottom', '260px');
});

test('رعاية بانتظار الاعتماد قبل القياس: لا تقول إن القياس أُنجز', async ({ page }) => {
  await open(page, 'fee', { patch: { access: { enabled: true, assessment: null, program: null, prices: PRICES, sponsor: null, request: { status: 'pending', kind: 'seats' } } } });
  await expect(heading(page, 'رعايتك بانتظار الاعتماد')).toBeVisible();
  await expect(page.getByText('ملفك محفوظ، ولا يُطلب منك دفع')).toBeVisible();
  await expect(page.getByRole('img', { name: /أنجزت 2 من 4/ })).toBeVisible();
});
