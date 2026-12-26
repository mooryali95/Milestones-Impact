// وحدة الممارسة بالعرض الهادئ على هاتف 390×844: سؤال في كل شاشة بلا تمرير في القرارات، ثم سطور المبادرة تُحفظ في الوثيقة.
// الخادم مُحاكى بمحرك المختبر الحقيقي (lab.js) وبمحتوى الوحدة نفسها (scripts/lab/practice1.mjs).
import { test, expect } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';
import { gradeStep, nextIndex, practicePct, publicSpec, validateLab } from '../supabase/functions/leaders-api/lab.js';
import { ITEMS } from '../scripts/lab/practice1.mjs';

const APP = 'http://localhost:4304/';
const SPEC = validateLab(ITEMS[0].spec);
const TITLE = ITEMS[0].title_ar;
const at = (id) => SPEC.steps.findIndex((s) => s.id === id);
const pickOf = (i, how) => SPEC.steps[i].options.reduce((a, b) => ((how === 'best' ? b.score > a.score : b.score < a.score) ? b : a));
const bare = (t) => t.replace(/^«([^«»]*)»$/, '$1');

/** net: (طلب, رد) يؤخر الرد أو يُسقطه (null) بعد أن ينفّذه الخادم. docs: { المفتاح: { answers, status, fields, locked, cap } } لفصول الوثيقة */
async function open(page, { level = 'intermediate', docs, from = [], attempts = 0, height = 844, width = 390, net = null } = {}) {
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  const chapters = docs || { 'options-analysis': { fields: ['options', 'recommendation'], answers: { options: 'ثلاثة بدائل' } }, 'theory-of-change': { fields: ['weakest', 'test'], answers: {} }, 'stakeholder-map': { fields: ['silent'], answers: {} } };
  const a = { path: [], results: {}, current: 0 };
  for (const [i, id] of from) { a.path.push(i); a.results[i] = gradeStep(SPEC.steps[i], id); a.current = nextIndex(SPEC, i, id, level); }
  const calls = [];
  const item = { id: 'L-calm', key: ITEMS[0].key, kind: 'scenario', dimension: 'impact', title: TITLE, summary: ITEMS[0].summary_ar, minutes: 15, points: 60, min_level: 'beginner', chapter_key: 'ch2', progress: { best: attempts ? 80 : null, open: null, attempts, first: null, last_at: null } };
  const reply = (b) => {
    if (b.action === 'lab.list') return { success: true, items: [item], points: { total: 0, rank: { title: 'مستكشف', next: null } } };
    if (b.action === 'lab.start') {
      if (b.fresh) Object.assign(a, { path: [], results: {}, current: 0 });
      return { success: true, item: { ...item, level }, spec: publicSpec(SPEC, (x) => x, level), attempt: { id: `att-${calls.length}`, meters: {}, answers: {}, done: false, draft: null, hints: {}, ...structuredClone(a) } };
    }
    if (b.action === 'lab.answer') {
      const result = gradeStep(SPEC.steps[b.step], b.answer);
      a.path.push(b.step); a.results[b.step] = result; a.current = nextIndex(SPEC, b.step, b.answer, level);
      return { success: true, step: b.step, result, next: a.current, meters: {}, finish: a.current < 0 ? { pct: practicePct(SPEC, a.results, a.path), first: true, gained: 0, closing_ar: SPEC.closing_ar, hints: 0 } : null };
    }
    const model = (key) => { const c = chapters[key]; return { success: true, model: { id: `M-${key}`, key, fields: c.fields.map((k) => ({ key: k, type: 'textarea', label: k })) }, submission: c.status || Object.keys(c.answers).length ? { status: c.status || 'draft', answers: { ...c.answers } } : null, capstone: { status: c.cap || null, locked: !!c.locked } }; };
    if (b.action === 'models.list') return { success: true, models: [{ id: 'M-other', key: 'wbs' }, ...Object.keys(chapters).map((key) => ({ id: `M-${key}`, key }))] };
    if (b.action === 'models.get' && String(b.id).startsWith('M-')) return model(b.id.slice(2));
    if (b.action === 'models.save') { chapters[b.id.slice(2)].answers = { ...b.answers }; return { success: true }; }
    return srv.reply(b);
  };
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const r = net ? await net(b, () => reply(b)) : reply(b);
    return r ? route.fulfill({ json: r }) : route.abort();
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_session', 't'.repeat(40)); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await page.setViewportSize({ width, height });
  await page.goto(APP);
  await page.locator('[data-tour="nav-lab"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: new RegExp(TITLE.replace('؟', '')) }).click();
  await expect(page.locator('.calm')).toBeVisible();
  return { calls, chapters, saves: () => calls.filter((c) => c.action === 'models.save') };
}
const go = (page, name) => page.locator('.calm-foot').getByRole('button', { name, exact: true }).click();
const answer = async (page, i, how) => { await page.getByRole('radio', { name: bare(pickOf(i, how).label) }).check(); await go(page, 'هذا ردي'); };
// يمشي القصة كلها بأفضل الردود أو أضعفها. each: يُنفَّذ عند كل سؤال وبعد كل رد
async function play(page, how, level = 'intermediate', each = null) {
  let i = 0; let n = 0;
  while (i >= 0) {
    await expect(page.getByRole('heading', { name: SPEC.steps[i].prompt_ar })).toBeFocused();
    await each?.('ask', i);
    await answer(page, i, how);
    await expect(page.locator('.calm-facade g.on')).toHaveCount(++n);
    await each?.('reply', i);
    await go(page, 'التالي');
    i = nextIndex(SPEC, i, pickOf(i, how).id, level);
  }
  return n;
}
const shot = (page, name) => page.screenshot({ path: test.info().outputPath(`${name}.png`), animations: 'disabled' });
const fits = (page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(1);

test('القصة كاملة: كل قرار في شاشة بلا تمرير، والنوافذ تضيء، ثم أربعة سطور تُحفظ في فصولها', async ({ page }) => {
  const s = await open(page);
  await expect(page.getByRole('heading', { name: TITLE })).toBeFocused();
  // داخل الأسئلة: لا شريط تنقل ولا زر عائم ولا تذييل
  for (const x of ['.tabbar', '.cs-fab', '.foot']) await expect(page.locator(x).locator('visible=true')).toHaveCount(0);
  await shot(page, '01-open');
  await go(page, 'ابدأ');
  await expect(page.getByRole('button', { name: 'هذا ردي' })).toBeDisabled();
  const n = await play(page, 'best', 'intermediate', async (k, i) => { await fits(page); await shot(page, `${k}-${SPEC.steps[i].id}`); });
  expect(n).toBe(9);
  await expect(page.getByRole('heading', { name: 'بلغت 100%' })).toBeFocused();
  await expect(page.getByRole('img', { name: 'اكتملت القرارات' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'راجع ما فاتك' })).toHaveCount(0);
  await shot(page, '10-end');
  await go(page, 'والآن مبادرتك');
  const box = page.locator('.calm-field');
  for (const [q, text] of [[/بم توصي/, 'نوصي بالفتح ليلًا'], [/أي ظن/, 'أظن أن الوقت هو المانع'], [/أصغر تجربة/, 'نجرب ليلتين'], [/من مثله/, 'مشرف يقلقه الجدول']]) {
    await expect(page.getByRole('heading', { name: q })).toBeFocused();
    await expect(page.getByRole('button', { name: 'احفظ في وثيقتي' })).toBeDisabled();
    if (String(q).includes('أصغر')) await expect(page.locator('.calm-said').first()).toContainText('أظن أن الوقت هو المانع');
    await shot(page, `own-${text.slice(0, 5)}`);
    await box.fill(text);
    await go(page, 'احفظ في وثيقتي');
    await expect(page.getByRole('heading', { name: 'حُفظ في وثيقتك.' })).toBeFocused();
    await go(page, 'التالي');
  }
  // بقية حقول الفصل كما هي، وكل حفظ مسودة لا تسليم
  expect(s.chapters['options-analysis'].answers).toEqual({ options: 'ثلاثة بدائل', recommendation: 'نوصي بالفتح ليلًا' });
  expect(s.chapters['theory-of-change'].answers).toEqual({ weakest: 'أظن أن الوقت هو المانع', test: 'نجرب ليلتين' });
  expect(s.saves().every((c) => c.submit === false)).toBe(true);
  await expect(page.getByRole('heading', { name: 'ما أول شيء سيتعثر؟' })).toBeFocused();
  await shot(page, '20-talk');
  await go(page, 'افتح وثيقتي');
  await expect(page.locator('.calm')).toHaveCount(0);
  await expect(page.locator('.tabbar')).toBeVisible();
});

test('دون المطلوب: يراجع ما فاته بصوابه وسببه، ثم يعيد القصة من أولها', async ({ page }) => {
  await open(page);
  await go(page, 'ابدأ');
  await play(page, 'worst', 'intermediate', async (k, i) => {
    // «الأصوب» بعد كل رد أخطأ فيه، إلا القرار الذي يحمل ما بعده جوابه
    if (k === 'reply') await expect(page.getByText('الأصوب')).toHaveCount(SPEC.steps[i].hold_best ? 0 : 1);
  });
  await expect(page.getByText('راجع ما فاتك، ثم أعد القصة.')).toBeVisible();
  await go(page, 'راجع ما فاتك');
  await expect(page.locator('.calm details')).toHaveCount(9);
  await page.locator('.calm summary').first().click();
  await expect(page.locator('.calm details[open]')).toContainText('قارن قبل أن تختار');
  await shot(page, 'review');
  await go(page, 'أعد القصة');
  await expect(page.getByRole('heading', { name: TITLE })).toBeVisible();
  await expect(page.locator('.calm-facade g.on')).toHaveCount(0);
});

test('من خرج في المنتصف يعود إلى قراره التالي ونوافذه مضاءة', async ({ page }) => {
  await open(page, { from: [[at('start'), 'compare'], [at('real'), 'evening']] });
  await expect(page.getByRole('heading', { name: SPEC.steps[at('assume')].prompt_ar })).toBeVisible();
  await expect(page.getByRole('img', { name: 'أنجزت 2 من 9' })).toBeVisible();
  await go(page, 'خروج');
  await expect(page.getByRole('heading', { name: 'مختبر القائد' })).toBeVisible();
  await expect(page.locator('.tabbar')).toBeVisible();
});

const WROTE = { 'options-analysis': { fields: ['recommendation'], answers: { recommendation: 'نوصي بالتطبيق' }, status: 'submitted' } };
test('نص سابق: يبدأ به، ولا يُكتب فوق ما تغيّر في مكان آخر إلا بعد أن يراه، وما كتبه لا يضيع', async ({ page }) => {
  const s = await open(page, { docs: structuredClone(WROTE), attempts: 1 });
  await go(page, 'أكمل إلى مبادرتك');
  const box = page.locator('.calm-field');
  await expect(box).toHaveValue('نوصي بالتطبيق');
  await expect(page.getByText('سيتغير نصه، ويبقى مسلّمًا')).toBeVisible();
  await expect(page.getByRole('button', { name: 'التالي' })).toBeVisible();   // لم يغيّر شيئًا فلا حفظ
  await box.fill('نوصي بالفتح ليلًا');
  await go(page, 'لاحقًا');
  // «لاحقًا» ثم الرجوع: ما كتبه باقٍ
  await go(page, 'خروج');
  await page.getByRole('button', { name: new RegExp(TITLE.replace('؟', '')) }).click();
  await go(page, 'أكمل إلى مبادرتك');
  await expect(box).toHaveValue('نوصي بالفتح ليلًا');
  s.chapters['options-analysis'].answers.recommendation = 'عُدّل من الحاسوب';
  await go(page, 'احفظ في وثيقتي');
  await expect(page.getByRole('alert')).toContainText('تغيّر هذا السطر');
  await expect(page.locator('.calm-foot').getByRole('alert')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.calm-said').filter({ hasText: 'في وثيقتك الآن' })).toContainText('عُدّل من الحاسوب');
  expect(s.saves()).toHaveLength(0);
  await expect(box).toHaveValue('نوصي بالفتح ليلًا');
  await go(page, 'احفظ في وثيقتي');
  await expect(page.locator('.calm-said').filter({ hasText: 'كتبت من قبل' })).toContainText('عُدّل من الحاسوب');
  await expect(page.locator('.calm-said').filter({ hasText: 'والآن' })).toContainText('نوصي بالفتح ليلًا');
  await shot(page, 'saved-over');
});

test('وثيقة مقفلة: يقرأ ما فيها ولا يُكتب شيء، ومن لا فصل له يصل إلى الحديث الأخير', async ({ page }) => {
  const s = await open(page, { docs: { 'options-analysis': { ...WROTE['options-analysis'], locked: true, cap: 'submitted' } }, attempts: 1 });
  await go(page, 'أكمل إلى مبادرتك');
  await expect(page.getByText('وثيقتك مقفلة الآن، فلا يُحفظ فيها تعديل.')).toBeVisible();
  await expect(page.locator('.calm-field')).toHaveCount(0);
  await go(page, 'التالي');
  await expect(page.getByRole('heading', { name: 'ما أول شيء سيتعثر؟' })).toBeVisible();
  await expect(page.getByText('وبقي أن تكمل فصولها')).toHaveCount(0);
  expect(s.saves()).toHaveLength(0);
});

test('التأسيسي: سؤال واحد عن مبادرته بعد القصة', async ({ page }) => {
  await open(page, { level: 'beginner', attempts: 1 });
  await go(page, 'أكمل إلى مبادرتك');
  await expect(page.getByRole('heading', { name: 'أي حل اخترت؟ وماذا استبعدت، ولماذا؟' })).toBeVisible();
  await go(page, 'لاحقًا');
  await expect(page.getByRole('heading', { name: 'ما أول شيء سيتعثر؟' })).toBeVisible();
});

for (const [w, h] of [[320, 568], [1280, 800]]) {
  test(`عرض ${w}: زر الخطوة ظاهر دائمًا، وبلا تمرير أفقي`, async ({ page }) => {
    await open(page, { width: w, height: h });
    await go(page, 'ابدأ');
    await expect(page.getByRole('button', { name: 'هذا ردي' })).toBeInViewport({ ratio: 1 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    for (const l of await page.locator('.calm-opts label').all()) expect((await l.boundingBox()).height).toBeGreaterThanOrEqual(44);
    const pic = await page.locator('.calm-pic').boundingBox();
    expect([Math.round(pic.x), Math.round(pic.width)]).toEqual([0, w]);
    await shot(page, `w${w}`);
  });
}

// ما أثبتته المراجعة: لا نص يضيع، ولا يُكتب فوق ما لم يُرَ، ولا شاشة تُتخطى بنقرة مزدوجة
const THEORY = () => ({ 'theory-of-change': { fields: ['weakest', 'test'], answers: {} } });
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const reopen = async (page) => { await page.getByRole('button', { name: new RegExp(TITLE.replace('؟', '')) }).click(); await go(page, 'أكمل إلى مبادرتك'); };

test('مسودة كُتبت على نص أقدم: يرى نص الوثيقة الجديد قبل الحفظ، والمسودة المطابقة لا تُحفظ', async ({ page }) => {
  const s = await open(page, { docs: structuredClone(WROTE), attempts: 1, width: 360, height: 640 });
  await go(page, 'أكمل إلى مبادرتك');
  const box = page.locator('.calm-field');
  // كتب حرفًا ومحاه: لا مسودة، فيعود إلى نص الوثيقة كما صار
  await box.fill('نوصي بالتطبيقا'); await box.fill('نوصي بالتطبيق');
  await go(page, 'التالي'); await go(page, 'خروج');
  s.chapters['options-analysis'].answers.recommendation = 'نص محسّن من الفصل';
  await reopen(page);
  await expect(box).toHaveValue('نص محسّن من الفصل');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await box.fill('مسودة من المختبر');
  await go(page, 'لاحقًا'); await go(page, 'خروج');
  s.chapters['options-analysis'].answers.recommendation = 'نص ثالث';
  await reopen(page);
  await expect(box).toHaveValue('مسودة من المختبر');
  await expect(page.locator('.calm-foot').getByRole('alert')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.calm-said').filter({ hasText: 'في وثيقتك الآن' })).toContainText('نص ثالث');
  expect(s.saves()).toHaveLength(0);
});

test('أثناء الحفظ: لا كتابة ولا انتقال، فلا يمحو سطرٌ سطرًا في الفصل نفسه', async ({ page }) => {
  const s = await open(page, { docs: THEORY(), attempts: 1, net: async (b, r) => { if (b.action === 'models.save') await wait(900); return r(); } });
  await go(page, 'أكمل إلى مبادرتك');
  await page.locator('.calm-field').fill('أظن أن الوقت هو المانع');
  await go(page, 'احفظ في وثيقتي');
  await expect(page.getByRole('button', { name: 'يُحفظ…' })).toBeVisible();
  await expect(page.locator('.calm-field')).not.toBeEditable();
  await expect(page.getByRole('button', { name: 'لاحقًا' })).toBeDisabled();
  await go(page, 'التالي');
  await page.locator('.calm-field').fill('نجرب ليلتين');
  await go(page, 'احفظ في وثيقتي');
  await expect(page.getByRole('heading', { name: 'حُفظ في وثيقتك.' })).toBeVisible();
  expect(s.chapters['theory-of-change'].answers).toEqual({ weakest: 'أظن أن الوقت هو المانع', test: 'نجرب ليلتين' });
});

test('حفظ وصل وضاع رده: الإعادة تؤكد الحفظ، والتركيز يبقى على الزر', async ({ page }) => {
  let drop = true;
  const s = await open(page, { docs: structuredClone(WROTE), attempts: 1, net: (b, r) => { const x = r(); if (b.action === 'models.save' && drop) { drop = false; return null; } return x; } });
  await go(page, 'أكمل إلى مبادرتك');
  await page.locator('.calm-field').fill('نوصي بالفتح ليلًا');
  const save = page.getByRole('button', { name: 'احفظ في وثيقتي' });
  await expect(save).toBeEnabled();
  await save.press('Enter');
  await expect(page.locator('.calm-foot').getByRole('alert')).toBeVisible();
  await expect(save).toBeFocused();
  await save.press('Enter');
  await expect(page.getByRole('heading', { name: 'حُفظ في وثيقتك.' })).toBeVisible();
  await expect(page.locator('.calm-said').filter({ hasText: 'كتبت من قبل' })).toContainText('نوصي بالتطبيق');
  expect(s.saves()).toHaveLength(1);
});

test('أُقفلت الوثيقة وهو يكتب: ما كتبه يبقى أمامه', async ({ page }) => {
  const s = await open(page, { docs: structuredClone(WROTE), attempts: 1 });
  await go(page, 'أكمل إلى مبادرتك');
  await page.locator('.calm-field').fill('فقرة كتبتها الآن');
  s.chapters['options-analysis'].locked = true;
  await go(page, 'احفظ في وثيقتي');
  await expect(page.getByText('وثيقتك مقفلة الآن')).toBeVisible();
  await expect(page.locator('.calm-said').filter({ hasText: 'ما كتبته ولم يُحفظ' })).toContainText('فقرة كتبتها الآن');
  expect(s.saves()).toHaveLength(0);
});

test('نقرة مزدوجة لا تقفز عن شاشة، وسطر سابق طويل لا يخفي السؤال', async ({ page }) => {
  const docs = THEORY();
  docs['theory-of-change'].answers.weakest = 'نظن أن ما يمنع الشباب هو وقت الإغلاق لا صعوبة الحجز. '.repeat(16);
  await open(page, { docs, attempts: 1, width: 360, height: 640 });
  await page.getByRole('button', { name: 'أكمل إلى مبادرتك' }).dblclick();
  await expect(page.getByRole('heading', { name: /أي ظن/ })).toBeVisible();
  await go(page, 'لاحقًا');
  await expect(page.getByRole('heading', { name: /أصغر تجربة/ })).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'لاحقًا' }).click();
  await expect(page.getByRole('heading', { name: 'ما أول شيء سيتعثر؟' })).toBeVisible();
});

test('آخر قرار: النقرة المزدوجة تقف عند النتيجة، ومن أعاد القصة يبقى له طريق مبادرته', async ({ page }) => {
  const from = []; let i = 0;
  for (let n = 0; n < 8; n += 1) { const id = pickOf(i, 'worst').id; from.push([i, id]); i = nextIndex(SPEC, i, id, 'intermediate'); }
  await open(page, { from });
  await answer(page, i, 'worst');
  await page.getByRole('button', { name: 'التالي' }).dblclick();
  await expect(page.getByRole('heading', { name: /^بلغت/ })).toBeVisible();
  await go(page, 'راجع ما فاتك');
  await go(page, 'أعد القصة');
  await expect(page.getByRole('button', { name: 'ابدأ' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'أكمل إلى مبادرتك' })).toBeVisible();
});
