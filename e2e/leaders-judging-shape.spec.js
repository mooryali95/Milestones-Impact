// شكل شاشات الحكم (المرحلة 4ج): تقدير المقيّم، والقياس البعدي بتقديرين. سؤال في كل شاشة، وعنوان واحد، وزر بارز واحد
// على الأكثر، بلا بطاقات ولا تمرير أفقي عند 320، وaxe نظيف. ومعها ما يحفظ الإجابة: الطي و«غيّر»، والمسودة، والنقرة المزدوجة، وفشل الشبكة.
import { test, expect } from '@playwright/test';

const APP = 'http://localhost:4304/';
const AXE = require.resolve('axe-core/axe.min.js');
const T = 'abcdefghijklmnopqrstuvwxyz';
const DRAFT = `mi-rater-draft:${T}`;
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 320, height: 640 } });

const SCALE = ['نادرًا جدًا', 'نادرًا', 'أحيانًا', 'غالبًا', 'دائمًا'].map((label, k) => ({ k, label }));
const JUDGE = [...SCALE, { k: 5, label: 'لا أستطيع الحكم', na: true }];
const Q1 = 'يختم الاجتماع بقرار موثق.', Q2 = 'يطلب رأي الفريق قبل القرار حين يمسهم.';
const SEES = 'يرى المشارك متوسط تقديرك لكل إطار، ولا يرى إجاباتك ولا ما تكتبه. ويقرؤهما مستشاره، وقد يناقش الفكرة معه دون أن ينسبها إليك.';
const PEER_SEES = 'يرى المشارك متوسط تقديرك لكل إطار، ولا يرى إجاباتك.';
const COACH = { k: 'coach', label: 'ما الذي لو بدأه أو زاد منه لصار أكثر أثرًا؟', hint: 'اكتب ما رأيته في عمله، بلا أسماء ولا تفاصيل شخصية.' };
const PROMISE = 'يُجمع تقديرك مع غيرك فلا يُنسب إليك. والملاحظات المكتوبة تظهر حرفيًا بلا نسبة إلى أحد.';
const OPEN = ['ما الذي يفعله وتريده أن يستمر عليه؟', 'ما الذي لو بدأه أو زاد منه لصار أكثر أثرًا؟', 'ما الذي لو قلّل منه لصار أكثر أثرًا؟'];
const FORM = { success: true, done: false, phase: 'post', participant: 'سارة عبدالله الأحمد', relation: 'المدير المباشر', rater: 'أحمد', promise: SEES, open: [COACH],
  behaviors: ['أفوض المهام بوضوح وأتابع النتائج', 'أستمع حتى النهاية قبل أن أقترح حلًا'],
  questions: [{ id: 'q1', dimension: 'milestone', text: Q1, options: JUDGE }, { id: 'q2', dimension: 'leadership', text: Q2, options: JUDGE }] };

/** replies: رد كل فعل، دالة أو قيمة. null: انقطاع الاتصال */
async function mock(page, replies) {
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const r = b.action in replies ? replies[b.action] : { success: true };
    const json = typeof r === 'function' ? r(b) : r;
    await (json === null ? route.abort('connectionfailed') : route.fulfill({ json }));
  });
  return calls;
}
/** draft: مسودة محفوظة على الجهاز من زيارة سابقة، تُكتب مرة فلا تعود بعد مسحها */
async function openRater(page, { form = {}, draft = null, replies = {} } = {}) {
  const calls = await mock(page, { 'rater.get': { ...FORM, ...form }, ...replies });
  if (draft) {
    await page.addInitScript(([k, v]) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem(k, JSON.stringify({ ...JSON.parse(v), saved_at: Date.now() }));
    }, [DRAFT, JSON.stringify(draft)]);
  }
  await page.goto(`${APP}rate?t=${T}`);
  return calls;
}
const stored = (page) => page.evaluate((k) => { const { saved_at: _at, ...d } = JSON.parse(localStorage.getItem(k) || '{}'); return d; }, DRAFT);

const POST = [
  { id: 'p1', dimension: 'milestone', tier: 'behavior', kind: 'likert', retro: true, text: 'أختم الاجتماع بقرار موثق.', options: [...SCALE, { k: 5, label: 'لا ينطبق على عملي', na: true }] },
  { id: 'p2', dimension: 'milestone', tier: 'behavior', kind: 'likert', retro: true, text: 'أراجع المعالم مع فريقي كل أسبوع.', options: SCALE },
  { id: 't1', dimension: 'leadership', tier: 'transfer', kind: 'likert', retro: false, text: 'ما تعلمته يرتبط بعملي.', options: SCALE },
];
const stage = (key, phase, status) => ({ key, title_ar: key, phase, sort: 1, status, items: [], done: 0, total: 0 });
const ME = {
  success: true, participant: { id: 'p1', full_name: 'سارة الأحمد', email: 's@x.sa', status: 'enrolled' }, profile: { approved: true, level: 'intermediate', track: null },
  journey: [stage('profile', 'admission', 'done'), stage('assessment', 'admission', 'done'),
    { ...stage('evaluation', 'impact', 'active'), total: 1, items: [{ id: 'r1', code: 'E-POST', title_ar: 'إكمال القياس البعدي', kind: 'auto', auto: true, required: true, status: 'pending' }] }],
  progress: 80, passkeys: 1, prompt_passkey: false,
};
const DONE = { ...ME, journey: ME.journey.map((s) => ({ ...s, status: 'done', items: s.items.map((i) => ({ ...i, status: 'done' })) })) };
/** saved: ما حفظه الخادم من قبل */
async function openPost(page, { saved = { answers: {}, before: {} }, replies = {} } = {}) {
  const calls = await mock(page, {
    me: ME, 'assessment.get': { success: true, assessment: { id: 'a1', kind: 'post', status: 'in_progress', est_minutes: 18 }, questions: POST, ...saved },
    'impact.mine': { success: true, summary: null, raters: [], limit: 3 }, ...replies,
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_session', 'tok-post-00000000000000000'); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'ابدأ القياس البعدي' }).click();
  return calls;
}

const heading = (page, name) => page.getByRole('heading', { level: 1, name, exact: typeof name === 'string' });
const radio = (page, name) => page.getByRole('radio', { name, exact: true });
const button = (page, name) => page.getByRole('button', { name });

/** قاعدة التباين في axe تتخطى النص العربي (لا تفحص إلا ما فيه حروف لاتينية)، فيُحسب هنا: 4.5 للنص و3 للكبير.
 *  يُترك ما خلفيته صورة أو تدرج، وما عُطّل */
const faint = (page) => page.evaluate(() => {
  const cx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const [r, g, b, a] = cx.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255]; };
  const over = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3]));
  const lum = (c) => { const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const bad = [];
  let seen = 0;
  for (const el of document.querySelectorAll('main *')) {
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || !el.checkVisibility({ visibilityProperty: true }) || el.closest(':disabled')) continue;
    const up = []; for (let e = el; e; e = e.parentElement) up.push(getComputedStyle(e));
    const solid = up.findIndex((c) => rgba(c.backgroundColor)[3] === 1);
    if (up.slice(0, solid < 0 ? up.length : solid + 1).some((c) => c.backgroundImage !== 'none')) continue;
    const bg = up.slice(0, solid < 0 ? up.length : solid + 1).reverse().reduce((b, c) => over(rgba(c.backgroundColor), b), [255, 255, 255]);
    const ink = rgba(up[0].color); ink[3] *= up.reduce((o, c) => o * Number(c.opacity), 1);
    const [a, b] = [lum(over(ink, bg)), lum(bg)].sort((x, y) => y - x);
    const size = parseFloat(up[0].fontSize), big = size >= 24 || (size >= 18.66 && Number(up[0].fontWeight) >= 700);
    seen += 1;
    if ((a + 0.05) / (b + 0.05) < (big ? 3 : 4.5)) bad.push(`${el.className || el.tagName}: ${((a + 0.05) / (b + 0.05)).toFixed(2)} ${el.textContent.trim().slice(0, 30)}`);
  }
  return seen ? bad : ['لم يفحص شيئًا'];
});

/** شكل الشاشة الواحدة. gold: عدد الأزرار البارزة الظاهرة */
async function shape(page, gold, where) {
  await expect(page.locator('main h1'), `${where}: عنوان واحد`).toHaveCount(1);
  await expect(page.locator('.btn.gold').filter({ visible: true }), `${where}: الزر البارز`).toHaveCount(gold);
  await expect(page.locator('main .card').filter({ visible: true }), `${where}: بلا بطاقات`).toHaveCount(0);
  await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${where}: بلا تمرير أفقي`).toBeLessThanOrEqual(0);
  // ما يُنقر داخل الصفحة 44 على الأقل، إلا رابطًا وسط جملة
  await expect.poll(async () => await page.locator('main .quiz :is(button, summary, textarea)').evaluateAll((els) => els
    .filter((e) => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().height < 43.5).map((e) => `${e.className}:${e.textContent}:${e.getBoundingClientRect().height}`)), `${where}: مقاس اللمس`).toEqual([]);
  await page.addScriptTag({ path: AXE });
  await expect.poll(async () => await page.evaluate(async () => {
    const r = await /** @type {any} */ (window).axe.run({ include: ['main'] }, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] });
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
  }), `${where}: axe`).toEqual([]);
  await expect.poll(() => faint(page), `${where}: تباين النص`).toEqual([]);
}

test('المقيّم من البداية إلى الشكر: كل شاشة عنوان واحد وزر بارز واحد على الأكثر، بلا بطاقات عند 320', async ({ page }) => {
  await openRater(page, { replies: { 'rater.submit': { success: true } } });
  await expect(heading(page, 'أهلًا أحمد، كيف تغيّرت ممارسة سارة عبدالله الأحمد؟')).toBeVisible();
  await expect(page.getByText(SEES, { exact: true })).toBeVisible();
  await shape(page, 1, 'البداية');
  await button(page, 'ابدأ').click();
  await expect(heading(page, 'كم مرة ترى عمله؟')).toBeFocused();
  await shape(page, 0, 'الصلة');
  await radio(page, 'أسبوعيًا').click();
  await expect(heading(page, Q1)).toBeFocused();
  await expect(page.getByTestId('quiz-pos')).toContainText('1 من 2');
  await expect(page.getByText('اختر «لا أستطيع الحكم» إن لم تشهد الموقف.', { exact: true })).toBeVisible();
  await shape(page, 0, 'الآن');
  await radio(page, 'غالبًا').click();
  await expect(page.getByRole('radiogroup', { name: `${Q1} قبل البرنامج`, exact: true })).toBeVisible();
  await shape(page, 0, 'قبل البرنامج');
  await radio(page, 'نادرًا').click();
  await expect(heading(page, Q2)).toBeFocused();
  await radio(page, 'لا أستطيع الحكم').click();
  // «لا أستطيع الحكم» في «الآن» تكفي وحدها: ينتقل إلى السؤال المكتوب الواحد ووعده معه
  await expect(heading(page, COACH.label)).toBeFocused();
  await expect(page.getByText(COACH.hint, { exact: true })).toBeVisible();
  await expect(page.getByText(SEES, { exact: true })).toBeVisible();
  await shape(page, 0, 'المكتوب فارغًا');
  await page.getByLabel(COACH.label).fill('يلخص المواقف');
  await expect(page.getByRole('textbox')).toHaveAttribute('maxlength', '600');
  await shape(page, 1, 'المكتوب بعد الكتابة');
  await button(page, 'التالي').click();
  await expect(heading(page, 'أجبت عن عبارتين')).toBeFocused();
  await expect(page.locator('.rater-privacy')).toBeVisible();
  await expect(page.locator('.rater-privacy')).toContainText(SEES);
  await expect(page.locator('.rater-privacy')).toContainText('لقياس أثر البرنامج وتوجيه المشارك فيه');
  await expect(page.locator('details .rater-privacy')).toHaveCount(0);
  await shape(page, 1, 'الختام');
  await button(page, 'أرسل التقدير').click();
  await expect(heading(page, 'شكرًا لك')).toBeFocused();
  await expect(page.locator('[data-next]')).toHaveText('لا مطلوب منك الآن، ويمكنك إغلاق هذه الصفحة.');
  await shape(page, 0, 'الشكر');
  await expect.poll(() => stored(page)).toEqual({});
});

test('المقيّم: «الآن» يُطوى بإجابته، و«غيّر» يفتحه والتركيز على ما اختاره، وما قبل البرنامج يبقى', async ({ page }) => {
  const calls = await openRater(page, { draft: { answers: { q2: { now: 1, before: 1 } }, contact: 'weekly', open: {} } });
  await button(page, 'تابع (2 من 3)').click();
  await radio(page, 'غالبًا').click();
  const fold = button(page, /^الآن: غالبًا/);
  await expect(fold).toBeVisible();
  await expect(page.locator('[data-pair="before"]')).toBeFocused();
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  // غيّر قبل التقدير الثاني: يعود إليه بعد الاختيار
  await fold.click();
  await expect(radio(page, 'غالبًا')).toBeFocused();
  await expect(radio(page, 'غالبًا')).toHaveAttribute('aria-checked', 'true');
  await radio(page, 'دائمًا').click();
  await expect(button(page, /^الآن: دائمًا/)).toBeVisible();
  await radio(page, 'نادرًا').click();
  await expect(heading(page, Q2)).toBeVisible();
  // وبعد اكتمالهما: تعديل «الآن» وحده، والثاني باقٍ معروض
  await button(page, 'السابق').click();
  await button(page, /^الآن: دائمًا/).click();
  await expect(radio(page, 'دائمًا')).toBeFocused();
  await expect(page.getByText('قبل البرنامج: نادرًا', { exact: true })).toBeVisible();
  await radio(page, 'أحيانًا').click();
  await expect(heading(page, Q2)).toBeFocused();
  await button(page, 'التالي').click();
  await expect(heading(page, COACH.label)).toBeVisible();
  await button(page, 'تخطَّ').click();
  await button(page, 'أرسل التقدير').click();
  await expect(heading(page, 'شكرًا لك')).toBeVisible();
  expect(calls.find((c) => c.action === 'rater.submit')).toMatchObject({ t: T, contact_freq: 'weekly', open: {}, answers: { q1: { now: 2, before: 1 }, q2: { now: 1, before: 1 } } });
});

test('المقيّم: من عاد بمسودة يرى الوعد و«تابع»، ويكمل من أول ما لم يُجب عنه', async ({ page }) => {
  await openRater(page, { draft: { answers: { q1: { now: 3, before: 1 }, q2: { now: 2 } }, contact: 'monthly', open: {} } });
  await expect(page.getByText(SEES, { exact: true })).toBeVisible();
  await button(page, 'تابع (2 من 3)').click();
  await expect(heading(page, Q2)).toBeFocused();
  await expect(button(page, /^الآن: أحيانًا/)).toBeVisible();
  await radio(page, 'نادرًا جدًا').click();
  await expect(heading(page, COACH.label)).toBeVisible();
  await page.getByLabel(COACH.label).fill('يلخص المواقف');
  await expect.poll(() => stored(page)).toEqual({ answers: { q1: { now: 3, before: 1 }, q2: { now: 2, before: 0 } }, contact: 'monthly', open: { coach: 'يلخص المواقف' } });
  // إعادة التحميل: كل ما كتبه باقٍ، ومن أكمل الأسئلة يصل إلى الختام
  await page.reload();
  await button(page, 'تابع (3 من 3)').click();
  await expect(heading(page, 'أجبت عن عبارتين')).toBeFocused();
});

test('المقيّم: النقرة المزدوجة على خيار تنقل شاشة واحدة ولا تختار في التالية', async ({ page }) => {
  await openRater(page);
  await button(page, 'ابدأ').click();
  await radio(page, 'شهريًا').dblclick();
  await expect(heading(page, Q1)).toBeFocused();
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await radio(page, 'غالبًا').dblclick();
  await expect(button(page, /^الآن: غالبًا/)).toBeVisible();
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await radio(page, 'نادرًا').dblclick();
  await expect(heading(page, Q2)).toBeFocused();
  // بعد مهلة أطول من مهلة الانتقال: الشاشة نفسها وبلا اختيار
  await page.waitForTimeout(700);
  await expect(page.getByTestId('quiz-pos')).toContainText('2 من 2');
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect.poll(() => stored(page)).toEqual({ answers: { q1: { now: 3, before: 1 } }, contact: 'monthly', open: {} });
});

for (const width of [320, 390]) {
  test(`المقيّم: النقرة المزدوجة على سؤال المدير تصل الختام ولا ترسل ولا تفتح رابطًا بعرض ${width}`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 640 });
    const calls = await openRater(page, { draft: { answers: { q1: { now: 3, before: 1 }, q2: { now: 2, before: 2 } }, contact: 'weekly', open: {} } });
    await button(page, 'تابع (3 من 3)').click();
    await expect(heading(page, COACH.label)).toBeFocused();
    await button(page, 'تخطَّ').dblclick();
    await page.waitForTimeout(700);
    await expect(heading(page, 'أجبت عن عبارتين')).toBeVisible();
    expect([calls.filter((c) => c.action === 'rater.submit').length, context.pages().length]).toEqual([0, 1]);
    // ونقرة ثانية بدأت في العبارة السابقة لا تتخطى السؤال قبل أن يراه
    await button(page, 'السابق').click();
    await expect(heading(page, COACH.label)).toBeFocused();
    await page.waitForTimeout(700);
    await button(page, 'تخطَّ').dispatchEvent('click', { detail: 2 });
    await page.waitForTimeout(200);
    await expect(heading(page, COACH.label)).toBeVisible();
    await button(page, 'تخطَّ').click();
    await expect(heading(page, 'أجبت عن عبارتين')).toBeFocused();
    await page.waitForTimeout(700);
    // وبعد المهلة يعمل الزر كما هو
    await button(page, 'أرسل التقدير').click();
    await expect(heading(page, 'شكرًا لك')).toBeVisible();
  });
  test(`المقيّم: النقرة المزدوجة على «تخطَّ» تنقل سؤالًا واحدًا بعرض ${width}، فلا يفوته سؤال ولا يعود`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const calls = await openRater(page, { form: { phase: 'f360', behaviors: undefined, promise: PROMISE, open: undefined }, draft: { answers: { q1: { now: 3 }, q2: { now: 2 } }, contact: 'weekly', open: {} } });
    await button(page, 'تابع (3 من 3)').click();
    for (const next of [OPEN[1], OPEN[2], 'أجبت عن عبارتين']) {
      await button(page, 'تخطَّ').dblclick();
      await page.waitForTimeout(500);
      await expect(heading(page, next)).toBeVisible();
    }
    await expect.poll(() => calls.filter((c) => c.action === 'rater.submit').length).toBe(0);
  });
}

test('المقيّم: تعديل إجابة من الختام يعيده إليه، والمراجعة تعرض ما اختاره', async ({ page }) => {
  await openRater(page, { form: { phase: 'pre' }, draft: { answers: { q1: { now: 3 }, q2: { now: 2 } }, contact: 'weekly', open: { coach: 'يلخص' } } });
  await button(page, 'تابع (3 من 3)').click();
  await expect(heading(page, 'أجبت عن عبارتين')).toBeFocused();
  await page.locator('details[data-row="answers"] > summary').click();
  await button(page, /^يختم الاجتماع بقرار موثق\.\s*غالبًا/).click();
  await expect(heading(page, Q1)).toBeFocused();
  // تقدير واحد قبل البرنامج: لا طي ولا سؤال ثانٍ
  await expect(page.getByRole('radiogroup', { name: `${Q1} في الأشهر الثلاثة الأخيرة`, exact: true })).toBeVisible();
  await radio(page, 'دائمًا').click();
  await expect(heading(page, 'أجبت عن عبارتين')).toBeFocused();
  await page.locator('details[data-row="answers"] > summary').click();
  await expect(button(page, /^يختم الاجتماع بقرار موثق\.\s*دائمًا/)).toBeVisible();
});

test('المقيّم: فشل الشبكة عند الإرسال يُقال وتبقى المسودة، والإعادة ترسل الإجابات نفسها', async ({ page }) => {
  let down = true;
  const draft = { answers: { q1: { now: 3, before: 1 }, q2: { now: 2, before: 2 } }, contact: 'weekly', open: { coach: 'المقاطعة' } };
  const calls = await openRater(page, { draft, replies: { 'rater.submit': () => (down ? null : { success: true }) } });
  await button(page, 'تابع (3 من 3)').click();
  await button(page, 'أرسل التقدير').click();
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 20_000 });
  await expect(button(page, 'أرسل التقدير')).toBeEnabled();
  await expect.poll(() => stored(page)).toEqual(draft);
  await shape(page, 1, 'الختام بعد الفشل');
  await page.reload();
  await button(page, 'تابع (3 من 3)').click();
  down = false;
  const sent = calls.length;
  await button(page, 'أرسل التقدير').click();
  await expect(heading(page, 'شكرًا لك')).toBeVisible();
  expect(calls.slice(sent).find((c) => c.action === 'rater.submit')).toMatchObject({ t: T, answers: draft.answers, contact_freq: 'weekly', open: draft.open });
  await expect.poll(() => stored(page)).toEqual({});
});

test('المقيّم: تعذّر فتح الصفحة لا يمسح المسودة وله «حاول مرة أخرى»، والرابط المنتهي يمسحها', async ({ page }) => {
  const draft = { answers: { q1: { now: 3, before: 1 } }, contact: 'weekly', open: {} };
  let get = /** @type {any} */ (null);
  await openRater(page, { draft, replies: { 'rater.get': () => get } });
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 25_000 });
  await expect(page.getByText('الرابط غير متاح')).toHaveCount(0);
  await expect.poll(() => stored(page)).toEqual(draft);
  get = FORM;
  await button(page, 'حاول مرة أخرى').click();
  await expect(button(page, 'تابع (2 من 3)')).toBeVisible();
  get = { success: false, code: 'expired', message: 'انتهت صلاحية الرابط، اطلب دعوة جديدة' };
  await page.reload();
  await expect(heading(page, 'الرابط غير متاح')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveText('انتهت صلاحية الرابط، اطلب دعوة جديدة');
  await shape(page, 0, 'الرابط غير متاح');
  await expect.poll(() => stored(page)).toEqual({});
});

test('المقيّم: «لا أستطيع الحكم» في «الآن» تمسح ما قبله وتكفي، والعودة عنها تسأل عنه من جديد', async ({ page }) => {
  const calls = await openRater(page, { draft: { answers: { q1: { now: 3, before: 1 } }, contact: 'weekly', open: {} } });
  await button(page, 'تابع (2 من 3)').click();
  await expect(heading(page, Q2)).toBeFocused();
  await button(page, 'السابق').click();
  await button(page, /^الآن: غالبًا/).click();
  await radio(page, 'لا أستطيع الحكم').click();
  await expect(heading(page, Q2)).toBeFocused();
  await expect.poll(() => stored(page)).toEqual({ answers: { q1: { now: 5 } }, contact: 'weekly', open: {} });
  await button(page, 'السابق').click();
  await expect(page.getByRole('radiogroup', { name: `${Q1} الآن`, exact: true })).toBeVisible();
  await expect(page.getByText(/^قبل البرنامج:/)).toHaveCount(0);
  await radio(page, 'دائمًا').click();
  await expect(page.locator('[data-pair="before"]')).toBeFocused();
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await radio(page, 'أحيانًا').click();
  await expect(heading(page, Q2)).toBeFocused();
  await radio(page, 'لا أستطيع الحكم').click();
  await expect(heading(page, COACH.label)).toBeFocused();
  await button(page, 'تخطَّ').click();
  await page.locator('details[data-row="answers"] > summary').click();
  await expect(button(page, /^يطلب رأي الفريق[^،]*لا أستطيع الحكم/)).toBeVisible();
  await button(page, 'أرسل التقدير').click();
  await expect(heading(page, 'شكرًا لك')).toBeVisible();
  expect(calls.find((c) => c.action === 'rater.submit').answers).toEqual({ q1: { now: 4, before: 2 }, q2: { now: 5 } });
});

test('المقيّم: خادم أسبق بلا علامة «لا أستطيع الحكم» يُسأل معه عن التقديرين، وبلا سؤال مكتوب ينتقل إلى الختام', async ({ page }) => {
  const plain = JUDGE.map(({ k, label }) => ({ k, label }));
  const calls = await openRater(page, { form: { promise: undefined, open: undefined, questions: FORM.questions.map((q) => ({ ...q, options: plain })) },
    draft: { answers: { q1: { now: 3, before: 1 } }, contact: 'weekly', open: { continue: 'نص من نسخة سابقة' } } });
  await expect(page.getByText(PEER_SEES, { exact: true })).toBeVisible();
  await button(page, 'تابع (2 من 3)').click();
  await radio(page, 'لا أستطيع الحكم').click();
  await expect(page.getByRole('radiogroup', { name: `${Q2} قبل البرنامج`, exact: true })).toBeVisible();
  await radio(page, 'لا أستطيع الحكم').click();
  await expect(heading(page, 'أجبت عن عبارتين')).toBeFocused();
  await expect(page.locator('.rater-privacy')).toContainText('لقياس أثر البرنامج وحده');
  await button(page, 'أرسل التقدير').click();
  await expect(heading(page, 'شكرًا لك')).toBeVisible();
  // ما كُتب لسؤال لم يُسأل هنا لا يُرسل
  expect(calls.find((c) => c.action === 'rater.submit')).toMatchObject({ open: {}, answers: { q1: { now: 3, before: 1 }, q2: { now: 5, before: 5 } } });
});

test('مقيّم 360: وعد الإخفاء في البداية وعند أول سؤال مكتوب، وإشعار الخصوصية في الختام بلا وعد لا يخصه', async ({ page }) => {
  await openRater(page, { form: { phase: 'f360', behaviors: undefined, promise: PROMISE, open: undefined }, draft: { answers: { q1: { now: 3 } }, contact: 'weekly', open: {} } });
  await expect(page.getByText(PROMISE, { exact: true })).toBeVisible();
  await expect(page.getByText(SEES)).toHaveCount(0);
  await button(page, 'تابع (2 من 3)').click();
  await radio(page, 'غالبًا').click();
  await expect(heading(page, OPEN[0])).toBeVisible();
  await expect(page.getByText(PROMISE, { exact: true })).toBeVisible();
  await shape(page, 0, 'المكتوب بوعده');
  for (const q of OPEN) { await expect(heading(page, q)).toBeVisible(); await button(page, 'تخطَّ').click(); }
  const note = page.locator('.rater-privacy');
  await expect(note).toContainText('لتقرير تطويري له يسلّمه مستشاره في جلسة توجيه، ولا يدخل أي تقييم أو شهادة');
  // ما يبقى بعد طلب الحذف يُقال قبل الإرسال (نص المالك 2026-12-28)
  await expect(note).toContainText('بعد إعداد التقرير يُحذف اسمك وتقديرك وملاحظاتك عند طلبك، وتبقى المتوسطات.');
  await expect(note).toContainText('بإرسالك التقدير توافق على ذلك وفق سياسة الخصوصية');
  await expect(note).not.toContainText(SEES);
});

test('المقيّم بلوحة المفاتيح: المجموعة محطة واحدة، والأسهم تنقل ولا تختار', async ({ page }) => {
  await openRater(page, { draft: { answers: {}, contact: 'weekly', open: {} } });
  await button(page, 'تابع (1 من 3)').click();
  await expect(heading(page, Q1)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(radio(page, 'نادرًا جدًا')).toBeFocused();
  for (const [key, to] of [['ArrowLeft', 'نادرًا'], ['ArrowDown', 'أحيانًا'], ['ArrowUp', 'نادرًا'], ['End', 'لا أستطيع الحكم'], ['ArrowDown', 'نادرًا جدًا'], ['ArrowRight', 'لا أستطيع الحكم'], ['Home', 'نادرًا جدًا']]) {
    await page.keyboard.press(key);
    await expect(radio(page, to)).toBeFocused();
  }
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  // الاختيار بـEnter ينقل إلى التقدير الثاني وتركيزه، ثم Tab إلى خياراته
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-pair="before"]')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('radiogroup', { name: `${Q1} قبل البرنامج`, exact: true }).getByRole('radio').first()).toBeFocused();
});

test('القياس البعدي: كل شاشة عنوان واحد وزر بارز واحد على الأكثر، بلا بطاقات عند 320', async ({ page }) => {
  const calls = await openPost(page);
  await expect(heading(page, 'لنرَ ما تغيّر فعلًا')).toBeVisible();
  await shape(page, 1, 'المقدمة');
  await button(page, 'ابدأ').click();
  await expect(heading(page, POST[0].text)).toBeFocused();
  await shape(page, 0, 'الآن');
  await radio(page, /غالبًا/).click();
  await expect(page.getByRole('radiogroup', { name: `${POST[0].text}: قبل البرنامج`, exact: true })).toBeVisible();
  await shape(page, 0, 'قبل البرنامج');
  await radio(page, /أحيانًا/).click();
  await expect(heading(page, POST[1].text)).toBeFocused();
  // مفاتيح الأرقام: الأول لـ«الآن»، ثم لـ«قبل البرنامج» بعد الطي
  await page.keyboard.press('5');
  await expect(button(page, /^الآن، في الأشهر الثلاثة الأخيرة: دائمًا/)).toBeVisible();
  await page.keyboard.press('2');
  await expect(heading(page, /أنهيت/)).toBeFocused();
  await shape(page, 1, 'الفاصل');
  await button(page, /واصل إلى/).click();
  await radio(page, /غالبًا/).click();
  await expect(heading(page, 'أنهيت الأسئلة كلها')).toBeFocused();
  await shape(page, 1, 'المراجعة');
  const last = (id) => calls.filter((c) => c.action === 'assessment.answer' && c.question_id === id).at(-1);
  await expect.poll(() => last('p1')).toMatchObject({ k: 3, before: 2 });
  await expect.poll(() => last('p2')).toMatchObject({ k: 4, before: 1 });
});

test('القياس البعدي: يكمل من نصف سؤال، و«غيّر» يعيد التركيز إلى المختار ويحفظ التقديرين معًا', async ({ page }) => {
  const calls = await openPost(page, { saved: { answers: { p1: 3, p2: 2 }, before: { p1: 1 } } });
  await expect(heading(page, 'نكمل من حيث توقفت')).toBeVisible();
  await button(page, 'تابع (1 من 3)').click();
  await expect(heading(page, POST[1].text)).toBeFocused();
  const fold = button(page, /^الآن، في الأشهر الثلاثة الأخيرة: أحيانًا/);
  await fold.click();
  await expect(radio(page, /أحيانًا/)).toBeFocused();
  await expect(radio(page, /أحيانًا/)).toHaveAttribute('aria-checked', 'true');
  await radio(page, /دائمًا/).click();
  await expect(button(page, /الأخيرة: دائمًا/)).toBeVisible();
  await expect(page.locator('[data-pair="before"]')).toBeFocused();
  // المكتمل من قبل: تعديل «الآن» لا يمحو ما قبل البرنامج
  await button(page, 'السابق').click();
  await button(page, /الأخيرة: غالبًا/).click();
  await expect(page.getByText('قبل بدء البرنامج، كما تراه اليوم: نادرًا', { exact: true })).toBeVisible();
  await radio(page, /أحيانًا/).click();
  await expect(heading(page, POST[1].text)).toBeFocused();
  await expect.poll(() => calls.filter((c) => c.action === 'assessment.answer').at(-1)).toMatchObject({ question_id: 'p1', k: 2, before: 1 });
});

test('القياس البعدي: النقرة المزدوجة لا تختار التقدير الثاني ولا تقفز سؤالًا', async ({ page }) => {
  await openPost(page);
  await button(page, 'ابدأ').click();
  await radio(page, /غالبًا/).dblclick();
  await expect(button(page, /الأخيرة: غالبًا/)).toBeVisible();
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await radio(page, /نادرًا$/).dblclick();
  await expect(heading(page, POST[1].text)).toBeFocused();
  await page.waitForTimeout(700);
  await expect(page.getByTestId('quiz-pos')).toContainText('سؤال 2 من 3');
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
});

test('القياس البعدي: فشل الإرسال يُقال وتبقى المراجعة وزرها، والإعادة تنجح', async ({ page }) => {
  let down = true;
  const calls = await openPost(page, { saved: { answers: { p1: 3, p2: 2, t1: 4 }, before: { p1: 1, p2: 1 } }, replies: { 'assessment.submit': () => (down ? null : DONE) } });
  await button(page, 'تابع (3 من 3)').click();
  await button(page, 'التالي').click();
  const send = button(page, 'أرسل واعرض ما تغيّر');
  await send.click();
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 20_000 });
  await expect(heading(page, 'أنهيت الأسئلة كلها')).toBeVisible();
  await shape(page, 1, 'المراجعة بعد الفشل');
  down = false;
  const sent = calls.length;
  await send.click();
  await expect(send).toHaveCount(0);
  expect(calls.slice(sent).find((c) => c.action === 'assessment.submit')).toMatchObject({ assessment_id: 'a1' });
});
