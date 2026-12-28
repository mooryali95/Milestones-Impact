// شكل القاعة وكاتون (المرحلة 4ج): جملة واحدة في الشاشة، والحكم ثم الثقة ثم الموقف، والمخرج في رأسها، والكشف بمفتاحه ونقاطه
// وشرحه. الخلفية مُحاكاة، وكاتون يكشف المفتاح بعد آخر جملة كما يفعل الخادم.
import { test, expect } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';

const APP = 'http://localhost:4304/';
const AXE = require.resolve('axe-core/axe.min.js');
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 320, height: 640 } });

// جدول البرنامج غير الافتراضي: القاعة تعرض ما تُحسب به النقاط لا جدولًا من عندها
const POINTS = { right: { 1: 1, 2: 3, 3: 5 }, wrong: { 1: 0, 2: -4, 3: -14 } };
const TEXT = 'المشروع الذي سلّم مخرجاته في موعدها مشروع ناجح بالضرورة.';
/** me: ما يخص المشارك نفسه في القاعة. patch: ما يخص الاختبار من حال القاعة */
function hall(stage, { me = {}, session = {}, sentence = {}, ...patch } = {}) {
  const split = stage === 'round' || stage === 'reveal';
  const people = ['سارة', 'خالد', 'نورة'].map((name, i) => ({ id: `p${i}`, name, team: split ? 'guide' : null, table: split ? 5 : null, persona: false, leader: false, joined: true, present: true, hand: false,
    answered: false, choice: null, confidence: null, stances: [], points: null, ...(i === 2 ? me : {}) }));
  return {
    success: true, me: 'p2', inside: true, points: POINTS, cohort: { id: 'c1', name: 'دفعة نوفمبر 2026' }, topic: { id: 't1', title_ar: 'الأثر قبل المخرجات' }, revealed: stage === 'reveal', answered: 1, total: 3,
    session: { id: 's1', mode: 'live', stage, round: 3, version: 5, split_method: 'mixed', ends_at: null, ...session },
    sentence: split ? { id: 'k3', sort: 3, question: 'why', text_ar: TEXT, tasks: {}, ...sentence } : null, sentences: [{ id: 'k3', sort: 3, question: 'why' }],
    people, tables: split ? [{ no: 5, team: 'guide', count: 3 }] : [], distribution: null,
    teams: { support: { count: 0, present: 0 }, lead: { count: 0, present: 0 }, guide: { count: split ? 3 : 0, present: split ? 3 : 0 }, eval: { count: 0, present: 0 } }, ...patch,
  };
}
const REVEAL = () => hall('reveal', { me: { answered: true, choice: 'false', confidence: 2, stances: ['question'], points: 2 }, sentence: { key: 'false', explain_ar: 'التسليم في الموعد لا يثبت أثرًا.' } });
const mine = (verdict, confidence, stances = [], note = null) => ({ verdict, confidence, stances, note });
/** answers: إجابات الجمل الثلاث بترتيبها. الإتمام يكشف المفتاح */
function katon(answers) {
  const done = [0, 1, 2].every((i) => answers[i]);
  const text = ['المؤشر الواحد يكفي دائمًا للحكم على النتيجة.', 'خط الأساس يُقاس قبل الإطلاق.', 'الأثر يظهر بعد التسليم بمدة.'];
  const points = [2, -6, null];
  return {
    success: true, points: { right: { 1: 1, 2: 2, 3: 3 }, wrong: { 1: 0, 2: -2, 3: -6 } }, summary: { judged: 0, wrong: 0, total: 0, stances: { families: {} }, curve: {} },
    topics: [{ id: 't1', title_ar: 'قياس الأثر', answered: answers.filter(Boolean).length, total: 3, revealed: done, layers: {},
      sentences: text.map((t, i) => ({ id: `s${i + 1}`, sort: i + 1, question: ['why', 'how', 'when'][i], text_ar: t, tasks: {}, mine: answers[i] || null,
        ...(done ? { key: ['false', 'true', 'opinion'][i], explain_ar: `شرح الجملة ${i + 1}.`, points: points[i] } : {}) })) }],
  };
}

async function open(page, tab, replies) {
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const own = await replies[b.action]?.(b);
    const r = own || srv.reply(b);
    await route.fulfill({ json: b.action === 'me' ? { ...r, features: { hall: true, katon: true, f360: true } } : r });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_session', 'tok-hall-shape-000000000000000'); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await page.goto(`${APP}?tab=${tab}`);
  return calls;
}
const sent = (calls, action) => calls.filter((c) => c.action === action);
const h1 = (page, name) => page.getByRole('heading', { level: 1, name });
const pick = (page, name) => page.getByRole('radio', { name });
const stance = (page, name) => page.getByRole('group', { name: 'موقفك من الجملة' }).getByRole('button', { name });
const openTopic = (page) => page.getByRole('button', { name: /قياس الأثر/ }).click();
/** كاتون بخادم يحفظ ويكشف بعد آخر جملة */
async function openKaton(page, answers, replies = {}) {
  const calls = await open(page, 'katon', {
    'katon.mine': () => katon(answers),
    'katon.answer': (b) => { answers[Number(b.sentence_id.slice(1)) - 1] = mine(b.verdict, b.confidence, b.stances, b.note); return katon(answers); }, ...replies,
  });
  await openTopic(page);
  return calls;
}

async function calm(page, gold) {
  await expect(page.locator('main h1')).toHaveCount(1);
  await expect(page.locator('main .btn.gold')).toHaveCount(gold);
  await expect(page.locator('main .card')).toHaveCount(0);
  await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.addScriptTag({ path: AXE });
  await expect.poll(async () => await page.evaluate(async () => (await /** @type {any} */ (window).axe.run('main', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} ${n.any.map((a) => a.message).join(' ')}`).join(' | ')}`))).toEqual([]);
}

const SCREENS = [
  ['لا قاعة', 'hall', { 'hall.state': () => ({ success: true, session: null }) }, 'القاعة', 0],
  ['باب القاعة', 'hall', { 'hall.state': () => hall('enter', { inside: false }) }, 'الأثر قبل المخرجات', 1],
  ['اختيار الفريق', 'hall', { 'hall.state': () => hall('split', { session: { split_method: 'choose' } }) }, 'اختر فريقك', 0],
  ['الجولة', 'hall', { 'hall.state': () => hall('round', { me: { answered: true, choice: 'false', confidence: 2, stances: ['question'], note: 'كيف نقيس الأثر بلا خط أساس؟' } }) }, TEXT, 0],
  ['الكشف', 'hall', { 'hall.state': REVEAL }, TEXT, 0],
  ['مواضيع كاتون', 'katon', { 'katon.mine': () => katon([]) }, 'دقة التحليل والمعايرة', 0],
  ['جملة كاتون', 'katon', { 'katon.mine': () => katon([mine('false', 2)]) }, 'خط الأساس يُقاس قبل الإطلاق.', 0],
  ['كشف كاتون', 'katon', { 'katon.mine': () => katon([mine('false', 2), mine('false', 3), mine(null, null, ['idea'])]) }, 'قياس الأثر', 1],
];
for (const [name, tab, replies, title, gold] of /** @type {any[]} */ (SCREENS)) {
  test(`${name}: عنوان واحد وزر بارز واحد على الأكثر، بلا بطاقة ولا تمرير أفقي عند 320`, async ({ page }) => {
    await open(page, tab, replies);
    if (['جملة كاتون', 'كشف كاتون'].includes(name)) await openTopic(page);
    await expect(h1(page, title)).toBeVisible();
    if (name === 'جملة كاتون') { await pick(page, 'صحيحة').click(); await expect(stance(page, 'لدي سؤال')).toBeVisible(); }
    await calm(page, gold);
  });
}

test('خادم أقدم لا يرسل جدول النقاط: الثقة بنطاقها وحده، بلا أرقام قد تخالف ما يُحسب', async ({ page }) => {
  await open(page, 'hall', { 'hall.state': () => hall('round', { points: undefined }) });
  await pick(page, 'خاطئة').click();
  const sure = page.getByRole('radiogroup', { name: 'درجة ثقتك' });
  await expect(sure).toContainText('من 67% إلى 80%');
  await expect(sure).not.toContainText('إن أصبت');
});
test('كاتون: «أرجّح لا يخسر» يُقال حين لا يخسر فعلًا في جدول البرنامج', async ({ page }) => {
  let wrong = { 1: 0, 2: -2, 3: -6 };
  await open(page, 'katon', { 'katon.mine': () => ({ ...katon([]), points: { right: { 1: 1, 2: 2, 3: 3 }, wrong } }) });
  await expect(page.getByText('«أرجّح» لا يخسر، والثقة الأعلى تكسب أكثر وتخسر أكثر')).toBeVisible();
  wrong = { 1: -1, 2: -3, 3: -7 };
  await page.goto(`${APP}?tab=katon`);
  await expect(page.getByText('بثقتك الحقيقية: الثقة الأعلى تكسب أكثر وتخسر أكثر')).toBeVisible();
  await expect(page.getByText('لا يخسر')).toHaveCount(0);
});

test('الجولة: لا شريط تنقل، والمخرج «رحلتي» في رأسها، والثقة بعد الحكم والموقف بعد الثقة', async ({ page }) => {
  let me = {};
  const calls = await open(page, 'hall', { 'hall.state': () => hall('round', { me }), 'katon.answer': (b) => { me = { answered: true, choice: b.verdict, confidence: b.confidence, stances: b.stances }; return { success: true }; } });
  await expect(h1(page, TEXT)).toBeVisible();
  await expect(page.locator('.tabbar')).toBeHidden();
  await expect(page.getByTestId('quiz-pos')).toContainText('الجولة 3');
  const sure = page.getByRole('radiogroup', { name: 'درجة ثقتك' });
  await expect(pick(page, 'صحيحة')).toBeVisible();
  await expect(sure).toHaveCount(0);
  await expect(stance(page, 'لدي سؤال')).toHaveCount(0);
  await pick(page, 'خاطئة').click();
  await expect(pick(page, 'خاطئة')).toHaveAttribute('aria-checked', 'true');
  await expect(sure.getByRole('radio')).toHaveCount(3);
  await expect(sure).toContainText(/من 67% إلى 80%: إن أصبت .?\+3.?، وإن أخطأت .?-4/);
  await expect(sure).toContainText(/فوق 80%: إن أصبت .?\+5.?، وإن أخطأت .?-14/);
  await expect(page.getByText('تُحفظ إجابتك حين تختار ثقتك.')).toBeVisible();
  // الحكم وحده لا يُرسل ولا يُقال إنه استُلم
  await expect(page.locator('.hall-receipt')).toBeEmpty();
  await pick(page, /أرجّح/).click();
  await expect(page.locator('.hall-receipt')).toContainText('استُلمت إجابتك');
  await expect.poll(() => sent(calls, 'katon.answer').length).toBe(1);
  await expect.poll(() => sent(calls, 'katon.answer')[0]).toMatchObject({ sentence_id: 'k3', verdict: 'false', confidence: 1, stances: [], note: null });
  await expect(stance(page, 'لدي سؤال')).toBeVisible();
  for (const o of await page.locator('main .opt').all()) expect((await o.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await page.locator('.quiz-head').getByRole('button', { name: 'رحلتي' }).click();
  await expect(page.locator('.hall-page')).toHaveCount(0);
  await expect(page.locator('.tabbar')).toBeVisible();
});

test('الجولة بلوحة المفاتيح: الأسهم تنقل بلا حفظ، والمسافة تختار، والتركيز يبقى بعد الإرسال', async ({ page }) => {
  let me = {};
  const calls = await open(page, 'hall', { 'hall.state': () => hall('round', { me }), 'katon.answer': (b) => { me = { answered: true, choice: b.verdict, confidence: b.confidence, stances: b.stances }; return { success: true }; } });
  await pick(page, 'صحيحة').focus();
  await page.keyboard.press('ArrowDown');
  await expect(pick(page, 'خاطئة')).toBeFocused();
  await expect(pick(page, 'خاطئة')).toHaveAttribute('aria-checked', 'false');
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await expect(pick(page, /أرجّح/)).toBeFocused();
  await page.keyboard.press('End');
  await page.keyboard.press('Space');
  await expect(page.locator('.hall-receipt')).toContainText('استُلمت إجابتك');
  await expect(pick(page, /متيقن/)).toBeFocused();
  await expect.poll(() => sent(calls, 'katon.answer').length).toBe(1);
  await expect.poll(() => sent(calls, 'katon.answer')[0]).toMatchObject({ verdict: 'false', confidence: 3 });
});

test('الجولة: «لا أحكم، لدي موقف» يرسل الموقف بلا حكم ولا ثقة', async ({ page }) => {
  let me = {};
  const calls = await open(page, 'hall', { 'hall.state': () => hall('round', { me }), 'katon.answer': (b) => { me = { answered: true, choice: b.verdict, confidence: b.confidence, stances: b.stances, note: b.note }; return { success: true }; } });
  await page.getByRole('button', { name: 'لا أحكم، لدي موقف' }).click();
  await expect(page.getByRole('radiogroup', { name: 'درجة ثقتك' })).toHaveCount(0);
  await stance(page, 'أفترض').click();
  await expect(stance(page, 'أفترض')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.hall-receipt')).toContainText('استُلمت إجابتك');
  await expect.poll(() => sent(calls, 'katon.answer').length).toBe(1);
  await expect.poll(() => sent(calls, 'katon.answer')[0]).toMatchObject({ sentence_id: 'k3', verdict: null, confidence: null, stances: ['assume'], note: null });
});

test('الجولة: كتب ملاحظته ثم بدّل ثقته بضغطة واحدة، فتُحفظان معًا', async ({ page }) => {
  let me = { answered: true, choice: 'false', confidence: 2, stances: ['question'], note: '' };
  const calls = await open(page, 'hall', { 'hall.state': () => hall('round', { me }), 'katon.answer': (b) => { me = { answered: true, choice: b.verdict, confidence: b.confidence, stances: b.stances, note: b.note }; return { success: true }; } });
  await page.getByRole('textbox', { name: /اكتب سؤالك أو فكرتك/ }).fill('كيف نقيس الأثر بلا خط أساس؟');
  await pick(page, /متيقن/).click();
  await expect.poll(() => sent(calls, 'katon.answer').at(-1)).toMatchObject({ verdict: 'false', confidence: 3, stances: ['question'], note: 'كيف نقيس الأثر بلا خط أساس؟' });
  await expect(pick(page, /متيقن/)).toHaveAttribute('aria-checked', 'true');
});

test('الكشف في القاعة: المفتاح والنقاط والشرح وما حكم به، ولا خيارات بعده', async ({ page }) => {
  await open(page, 'hall', { 'hall.state': REVEAL });
  const main = page.locator('main');
  await expect(main).toContainText(/المفتاح: خاطئة · نقاطك .?\+2/);
  await expect(main).toContainText('التسليم في الموعد لا يثبت أثرًا.');
  await expect(main).toContainText('حكمك: خاطئة (واثق) · موقفك: لدي سؤال');
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.locator('.hall-receipt')).toBeEmpty();
});

test('قبل الكشف: لا مفتاح ولا اختيار زميل في الشاشة', async ({ page }) => {
  await open(page, 'hall', { 'hall.state': () => hall('round') });
  await expect(h1(page, TEXT)).toBeVisible();
  await expect(page.locator('main')).not.toContainText('المفتاح:');
  await expect(page.getByText('أجاب 1 من 3. اختيارات زملائك تظهر بعد الكشف.')).toBeVisible();
});

test('اختيار الفريق: خيار واحد من أربعة، والأسهم لا ترسل، والاختيار يرسل hall.pick', async ({ page }) => {
  let team = null;
  const state = () => hall('split', { me: { team }, session: { split_method: 'choose' } });
  const calls = await open(page, 'hall', { 'hall.state': state, 'hall.pick': (b) => { team = b.team; return state(); } });
  const group = page.getByRole('radiogroup', { name: 'اختر فريقك' });
  await expect(group.getByRole('radio')).toHaveCount(4);
  await group.getByRole('radio').first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(group.getByRole('radio').nth(1)).toBeFocused();
  await expect(group.getByRole('radio', { checked: true })).toHaveCount(0);
  await group.getByRole('radio', { name: /التوجيه/ }).click();
  await expect(group.getByRole('radio', { name: /التوجيه/ })).toHaveAttribute('aria-checked', 'true');
  await expect(h1(page, /التوجيه/)).toBeVisible();
  await expect.poll(() => sent(calls, 'hall.pick').map((c) => c.team)).toEqual(['guide']);
});

test('كاتون: يفتح عند أول جملة بلا إجابة، ويحذر قبل الأخيرة، والموقف مع الثقة، ثم يكشف المفتاح', async ({ page }) => {
  const calls = await openKaton(page, [mine('false', 2)]);
  await expect(h1(page, 'خط الأساس يُقاس قبل الإطلاق.')).toBeFocused();
  await expect(page.getByTestId('quiz-pos')).toContainText('2 من 3');
  await expect(page.locator('.tabbar')).toBeHidden();
  await expect(page.getByText('هذه آخر جملة')).toHaveCount(0);
  await pick(page, 'خاطئة').click();
  await pick(page, /متيقن/).click();
  await page.getByRole('button', { name: 'الجملة التالية' }).click();
  await expect(h1(page, 'الأثر يظهر بعد التسليم بمدة.')).toBeFocused();
  // الأخيرة: التحذير قبل الثقة، والموقف والملاحظة لا يُرسلان قبلها
  await expect(page.getByText('هذه آخر جملة: حفظها يكشف المفتاح ويقفل الإجابات. اختر موقفك واكتب ملاحظتك قبل ثقتك.')).toBeVisible();
  await pick(page, 'صحيحة').click();
  await expect(page.getByRole('radiogroup', { name: 'درجة ثقتك' })).toBeVisible();
  await stance(page, 'لدي سؤال').click();
  await page.getByRole('textbox', { name: /اكتب سؤالك أو فكرتك/ }).fill('بعد كم شهر نقيس الأثر؟');
  await expect(page.getByText('هذه آخر جملة')).toBeVisible();
  await expect.poll(() => sent(calls, 'katon.answer').length).toBe(1);
  await pick(page, /واثق/).click();
  await expect(h1(page, 'قياس الأثر')).toBeFocused();
  await expect.poll(() => sent(calls, 'katon.answer').at(-1)).toMatchObject({ sentence_id: 's3', verdict: 'true', confidence: 2, stances: ['question'], note: 'بعد كم شهر نقيس الأثر؟' });
  const read = page.locator('.kt-read > li');
  await expect(read).toHaveCount(3);
  await expect(read.nth(1)).toContainText(/المفتاح: صحيحة · .?-6/);
  await expect(read.nth(1)).toContainText('حكمك: خاطئة (متيقن)');
  await expect(read.nth(1)).toContainText('شرح الجملة 2.');
  await expect(read.nth(2)).toContainText('جملة رأي: لا تُسجَّل عليها نقاط');
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.locator('.tabbar')).toBeVisible();
});

test('كاتون: آخر جملة بموقف بلا حكم لا تكشف المفتاح قبل كتابة الملاحظة', async ({ page }) => {
  const calls = await openKaton(page, [mine('false', 2), mine('true', 2)]);
  await page.getByRole('button', { name: 'لا أحكم، لدي موقف' }).click();
  await stance(page, 'لدي سؤال').click();
  await page.getByRole('textbox', { name: /اكتب سؤالك أو فكرتك/ }).fill('بعد كم شهر نقيس الأثر؟', { timeout: 3000 });
  await expect(h1(page, 'الأثر يظهر بعد التسليم بمدة.')).toBeVisible();
  await expect.poll(() => sent(calls, 'katon.answer').length).toBe(0);
});

test('كاتون: من كتب ملاحظته ضغط «الجملة التالية» مرة فحُفظت وانتقل', async ({ page }) => {
  const calls = await openKaton(page, [mine('false', 2, ['question'])]);
  await page.getByRole('button', { name: 'السابق' }).click();
  await page.getByRole('textbox', { name: /اكتب سؤالك أو فكرتك/ }).fill('كيف نختار مؤشرًا ثانيًا؟');
  await page.getByRole('button', { name: 'الجملة التالية' }).click();
  await expect.poll(() => sent(calls, 'katon.answer').at(-1)?.note).toBe('كيف نختار مؤشرًا ثانيًا؟');
  await expect(h1(page, 'خط الأساس يُقاس قبل الإطلاق.')).toBeVisible();
});

test('كاتون: طلب التوجيه مفتوح و«الجملة التالية» معه، والبارز واحد', async ({ page }) => {
  await openKaton(page, [mine('false', 2, ['question'], 'كيف نختار مؤشرًا ثانيًا؟')]);
  await page.getByRole('button', { name: 'السابق' }).click();
  await page.getByRole('button', { name: 'ارفعها طلب توجيه لفريقك' }).click();
  await expect(page.getByRole('textbox', { name: /سؤالك أو الجزء/ })).toHaveValue('كيف نختار مؤشرًا ثانيًا؟');
  await expect(page.locator('main .btn.gold')).toHaveCount(1);
  await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('كاتون: التنقل بالسابق والتخطي لا يرسل شيئًا، و«كل المواضيع» يعود إلى القائمة والتركيز لا يضيع', async ({ page }) => {
  const calls = await openKaton(page, []);
  await expect(page.getByTestId('quiz-pos')).toContainText('1 من 3');
  await page.getByRole('button', { name: 'تخطَّ الآن' }).click();
  await expect(page.getByTestId('quiz-pos')).toContainText('2 من 3');
  await page.getByRole('button', { name: 'السابق' }).click();
  await expect(page.getByTestId('quiz-pos')).toContainText('1 من 3');
  await page.getByRole('button', { name: 'كل المواضيع' }).click();
  await expect(h1(page, 'دقة التحليل والمعايرة')).toBeVisible();
  await expect.poll(() => sent(calls, 'katon.answer').length).toBe(0);
  await expect.poll(async () => await page.evaluate(() => document.activeElement !== document.body)).toBe(true);
});

test('كاتون: رد بنجاح بلا مواضيع (جملة في قاعة مفتوحة) لا يسقط الشاشة، ويُقرأ المحفوظ', async ({ page }) => {
  const faults = [];
  page.on('pageerror', (e) => faults.push(e.message));
  const answers = [];
  const calls = await openKaton(page, answers, { 'katon.answer': (b) => { answers[0] = mine(b.verdict, b.confidence, b.stances); return { success: true }; } });
  await pick(page, 'خاطئة').click();
  await pick(page, /واثق/).click();
  await expect(page.getByText('أجبت عن 1 من 3.')).toBeVisible();
  await expect(pick(page, 'خاطئة')).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => sent(calls, 'katon.mine').length).toBe(2);
  await page.getByRole('button', { name: 'الجملة التالية' }).click();
  await expect(h1(page, 'خط الأساس يُقاس قبل الإطلاق.')).toBeVisible();
  expect(faults).toEqual([]);
});

for (const [tab, action, title, ok] of /** @type {any[]} */ ([['hall', 'hall.state', TEXT, () => hall('round')], ['katon', 'katon.mine', 'دقة التحليل والمعايرة', () => katon([])]])) {
  test(`${tab === 'hall' ? 'القاعة' : 'كاتون'}: تعذّر التحميل يُقال، و«حاول مرة أخرى» يفتحها`, async ({ page }) => {
    let fail = true;
    await open(page, tab, { [action]: () => (fail ? { success: false, code: 'x', message: 'تعذّر تحميل الشاشة الآن' } : ok()) });
    await expect(page.getByRole('alert')).toContainText('تعذّر تحميل الشاشة الآن');
    fail = false;
    await page.getByRole('button', { name: /حاول/ }).click();
    await expect(h1(page, title)).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
}

test('الخبير يبدّل المرحلة والمشارك يكتب طلب توجيه: ما كتبه وتركيزه باقيان، والتبدل يُعلن', async ({ page }) => {
  let now = hall('train', { me: { hand: true } });
  await open(page, 'hall', { 'hall.state': () => now });
  await page.getByRole('button', { name: 'اكتبه طلب توجيه' }).click();
  const box = page.locator('[data-tour="peer"] textarea').first();
  await box.fill('كيف أثبت الأثر قبل نهاية المشروع؟');
  now = hall('round', { me: { hand: true }, session: { version: 6 } });
  await expect(h1(page, TEXT)).toBeVisible({ timeout: 15_000 });
  await expect(box).toHaveValue('كيف أثبت الأثر قبل نهاية المشروع؟');
  await expect(box).toBeFocused();
  await expect(page.getByTestId('hall-news')).toHaveText('بدأت الجولة 3');
});

test('كُشف المفتاح والتركيز على خيار: ينتقل إلى عنوان الجملة، ويُعلن المفتاح والنقاط', async ({ page }) => {
  let now = hall('round');
  await open(page, 'hall', { 'hall.state': () => now });
  await pick(page, 'خاطئة').focus();
  now = { ...REVEAL(), session: { ...REVEAL().session, version: 6 } };
  await expect(page.getByTestId('hall-news')).toHaveText(/كُشف المفتاح: خاطئة\. نقاطك .?\+2/, { timeout: 15_000 });
  await expect(h1(page, TEXT)).toBeFocused();
});

test('كاتون: انتقل قبل أن يفشل الحفظ، فتُسمّى الجملة التي لم تُحفظ وتُعاد من مكانها', async ({ page }) => {
  const answers = [mine('false', 2, ['question']), null, null];
  let down = true;
  const calls = await openKaton(page, answers, { 'katon.answer': (b) => {
    if (down) return { success: false, message: 'تعذّر الاتصال.' };
    answers[0] = mine(b.verdict, b.confidence, b.stances, b.note); return katon(answers);
  } });
  await page.getByRole('button', { name: 'السابق' }).click();
  await page.getByRole('textbox', { name: /اكتب سؤالك أو فكرتك/ }).fill('هل يكفي مؤشر واحد أحيانًا؟');
  await page.getByRole('button', { name: 'الجملة التالية' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('لم تُحفظ إجابتك عن الجملة 1: تعذّر الاتصال.');
  await expect(h1(page, 'خط الأساس يُقاس قبل الإطلاق.')).toBeVisible();
  down = false;
  await alert.getByRole('button', { name: 'أعد المحاولة' }).click();
  await expect(alert).toHaveCount(0);
  await expect.poll(() => sent(calls, 'katon.answer').at(-1)).toMatchObject({ sentence_id: 's1', verdict: 'false', confidence: 2, note: 'هل يكفي مؤشر واحد أحيانًا؟' });
  await page.getByRole('button', { name: 'السابق' }).click();
  await expect(page.getByRole('textbox', { name: /اكتب سؤالك أو فكرتك/ })).toHaveValue('هل يكفي مؤشر واحد أحيانًا؟');
});

test('كاتون: الحفظ يُقال ويظهر زر الجملة التالية، ونقرتان على الثقة إرسال واحد', async ({ page }) => {
  const calls = await openKaton(page, [null, null, null]);
  await pick(page, 'خاطئة').click();
  await pick(page, /واثق/).dblclick();
  await expect(page.getByRole('status').filter({ hasText: 'حُفظت إجابتك.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'الجملة التالية' })).toBeInViewport();
  await expect.poll(() => sent(calls, 'katon.answer').length).toBe(1);
});

test('كاتون: موضوع بلا جمل لا يُعرض ولا يسقط الشاشة', async ({ page }) => {
  const d = katon([]);
  await open(page, 'katon', { 'katon.mine': () => ({ ...d, topics: [{ id: 't0', title_ar: 'موضوع خالٍ', answered: 0, total: 0, revealed: false, layers: {}, sentences: [] }, ...d.topics] }) });
  await expect(page.getByRole('button', { name: /قياس الأثر/ })).toBeVisible();
  await expect(page.getByText('موضوع خالٍ')).toHaveCount(0);
});

const slow = (ms, v) => new Promise((ok) => { setTimeout(() => ok(v), ms); });

test('كاتون: ما يكتبه بعد اختيار موقفه لا يمحوه رد يصل متأخرًا', async ({ page }) => {
  const answers = [null, null, null];
  const calls = await openKaton(page, answers, { 'katon.answer': (b) => {
    answers[0] = mine(b.verdict, b.confidence, b.stances, b.note); return slow(1200, katon([...answers]));
  } });
  await pick(page, 'خاطئة').click();
  await pick(page, /واثق/).click();
  await stance(page, 'لدي سؤال').click();
  const box = page.getByRole('textbox', { name: /اكتب سؤالك أو فكرتك/ });
  await box.fill('كيف نقيس خط الأساس؟');
  await expect(page.getByRole('status').filter({ hasText: 'حُفظت إجابتك.' })).toBeVisible();
  await expect(box).toHaveValue('كيف نقيس خط الأساس؟');
  await box.blur();
  await expect.poll(() => sent(calls, 'katon.answer').at(-1)).toMatchObject({ verdict: 'false', stances: ['question'], note: 'كيف نقيس خط الأساس؟' });
});

test('القاعة: ما يكتبه والجولة جارية لا يمحوه رد الإجابة السابقة', async ({ page }) => {
  let now = hall('round');
  await open(page, 'hall', { 'hall.state': () => now, 'katon.answer': (b) => {
    now = hall('round', { me: { answered: true, choice: b.verdict, confidence: b.confidence, stances: b.stances, note: b.note }, session: { version: 6 } });
    return slow(900, { success: true });
  } });
  await pick(page, 'خاطئة').click();
  await pick(page, /واثق/).click();
  await stance(page, 'لدي سؤال').click();
  const box = page.getByRole('textbox', { name: /اكتب سؤالك أو فكرتك/ });
  await box.fill('كيف نقيس الأثر هنا؟');
  await expect(page.locator('.hall-receipt')).toContainText('استُلمت إجابتك');
  await expect(box).toHaveValue('كيف نقيس الأثر هنا؟');
});

test('كاتون: فشلت إجابة ونجحت الأحدث منها: لا خطأ، والمعروض هو المحفوظ', async ({ page }) => {
  const answers = [null, null, null];
  await openKaton(page, answers, { 'katon.answer': (b) => {
    if (b.confidence === 2) return slow(700, { success: false, message: 'تعذّر الاتصال.' });
    answers[0] = mine(b.verdict, b.confidence, b.stances, b.note); return katon([...answers]);
  } });
  await pick(page, 'خاطئة').click();
  await pick(page, /^واثق/).click();
  await pick(page, /متيقن/).click();
  await expect(page.getByRole('status').filter({ hasText: 'حُفظت إجابتك.' })).toBeVisible();
  await expect(pick(page, /متيقن/)).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('كاتون: خرج إلى المواضيع قبل أن يفشل الحفظ: يُقال هناك، ويُعاد منه، ويُقال إنه حُفظ', async ({ page }) => {
  const answers = [null, null, null];
  let down = true;
  await openKaton(page, answers, { 'katon.answer': (b) => {
    if (down) return slow(500, { success: false, message: 'تعذّر الاتصال.' });
    answers[0] = mine(b.verdict, b.confidence, b.stances, b.note); return slow(500, katon([...answers]));
  } });
  await pick(page, 'خاطئة').click();
  await pick(page, /^واثق/).click();
  await page.getByRole('button', { name: 'كل المواضيع' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('لم تُحفظ إجابتك عن جملة في «قياس الأثر»: تعذّر الاتصال.');
  down = false;
  await alert.getByRole('button', { name: 'أعد المحاولة' }).click();
  await expect(alert.getByRole('button')).toHaveText('جارٍ الحفظ…');
  await expect(page.getByRole('status').filter({ hasText: 'حُفظت إجابتك عن جملة في «قياس الأثر».' })).toBeVisible();
  await expect(alert).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});

test('كاتون: فشلت جملتان: تُسمّى كل واحدة بزرها، ولا تُنسى الأولى', async ({ page }) => {
  await openKaton(page, [null, null, null], { 'katon.answer': () => ({ success: false, message: 'تعذّر الاتصال.' }) });
  for (let i = 0; i < 2; i += 1) {
    await pick(page, 'خاطئة').click();
    await pick(page, /^واثق/).click();
    await expect(page.getByRole('alert')).toHaveCount(i + 1);
    await page.getByRole('button', { name: 'تخطَّ الآن' }).click();
    await expect(pick(page, 'خاطئة')).toHaveAttribute('aria-checked', 'false');
  }
  await expect(page.getByRole('alert').nth(0)).toContainText('عن الجملة 1');
  await expect(page.getByRole('alert').nth(1)).toContainText('عن الجملة 2');
  await page.getByRole('button', { name: 'السابق' }).click();
  await expect(pick(page, 'خاطئة')).toHaveAttribute('aria-checked', 'true');
});

test('كاتون: آخر جملة: الموقف قبل الثقة، وبعد الثقة لا تعديل حتى يُكشف المفتاح', async ({ page }) => {
  const calls = await openKaton(page, [mine(), mine(), null], { 'katon.answer': () => slow(900, katon([mine(), mine(), mine()], { revealed: true })) });
  await pick(page, 'صحيحة').click();
  await expect(page.getByText('اختيار ثقتك يكشف المفتاح ويقفل الإجابات.')).toBeVisible();
  const above = await page.evaluate(() => {
    const st = document.querySelector('[aria-label="موقفك من الجملة"]'); const su = document.querySelector('[aria-label="درجة ثقتك"]');
    return !!(st.compareDocumentPosition(su) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(above).toBe(true);
  await pick(page, /^واثق/).click();
  await expect(pick(page, /متيقن/)).toHaveAttribute('aria-disabled', 'true');
  await pick(page, /متيقن/).click({ force: true });
  await expect(page.getByText('أتممت الموضوع: هذا المفتاح ونقاط كل جملة.')).toBeVisible();
  await expect.poll(() => sent(calls, 'katon.answer').length).toBe(1);
});
