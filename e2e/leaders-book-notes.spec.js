// الكتاب التفاعلي (اعتماد المالك 2026-12-24): تمييز وملاحظة وسؤال من الفقرة نفسها، والرد بجانبها وفي «ملاحظاتي»، وصفحة الخبير «أسئلة من الكتاب». الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';

const APP = 'http://localhost:4304/';
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
const P1 = 'المعلم نقطة قرار تنقل الإدارة من متابعة الزمن إلى قيادة القيمة.', P2 = 'كل معلم يحتاج صاحب قرار واحد معروف بالاسم.';
const MD = `## القسم الأول\n${P1}\n\n${P2}\n\n## القسم الثاني\nنص القسم الثاني من هذا الباب.`;

async function book(page, { canAsk = true, ready = true, marks = [], questions = [] } = {}, query = '') {
  const srv = createMockServer(); let n = 100;
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  const calls = [], st = { marks, questions };
  const place = (b) => ({ id: U(n++), chapter: b.chapter, chapter_title: 'لماذا هذه المنهجية؟', section: b.section, hash: b.hash, quote: b.quote, prefix: b.prefix, suffix: b.suffix, at: ago(0), updated_at: ago(0) });
  const reply = (b) => {
    if (b.action === 'book.notes') return { success: true, ready, can_ask: canAsk, marks: st.marks, questions: st.questions };
    if (b.action === 'book.mark-save') { if (b.id) { const m = st.marks.find((x) => x.id === b.id); m.note = b.note; return { success: true, mark: m }; } const m = { ...place(b), note: b.note || '' }; st.marks.push(m); return { success: true, mark: m }; }
    if (b.action === 'book.mark-delete') { st.marks = st.marks.filter((x) => x.id !== b.id); return { success: true }; }
    if (b.action === 'book.ask') { const q = { ...place(b), state: 'open', since: ago(0), thread: [{ id: U(n++), at: ago(0), staff: false, by: '', text: b.text }] }; st.questions.push(q); return { success: true, question: q }; }
    if (b.action === 'book.seen') return { success: true };
    if (b.action === 'book.done') { const q = st.questions.find((x) => x.id === b.id); q.state = 'closed'; return { success: true, question: { ...q } }; }
    const x = srv.reply(b);
    return b.action === 'handbook.chapter' ? { ...x, chapter: { ...x.chapter, md: MD } } : x;
  };
  await page.route(/functions\/v1\/leaders-api/, (route) => { const b = JSON.parse(route.request().postData() || '{}'); calls.push(b); return route.fulfill({ json: reply(b) }); });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_session', 't'.repeat(40)); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await page.goto(APP + query);
  if (!query) { await page.locator('[data-tour="nav-handbook"]').locator('visible=true').first().click(); }
  return { calls, st };
}
const openChapter = async (page) => { await page.getByRole('button', { name: /^(ابدأ|تابع) القراءة/ }).click(); await expect(page.getByText(P1)).toBeVisible(); };
const answered = (over = {}) => ({ id: U(1), chapter: 'c1', chapter_title: 'لماذا هذه المنهجية؟', section: 'القسم الأول', hash: 'zz', quote: P2, prefix: '', suffix: '', state: 'new', at: ago(3), since: ago(1),
  thread: [{ id: U(1), at: ago(3), staff: false, by: '', text: 'ومن يكون في فريقي؟' }, { id: U(2), at: ago(1), staff: true, by: 'نورة السالم', text: 'من يملك الصرف لا من يتابع.' }], ...over });

for (const [name, size] of [['حاسوب', { width: 1440, height: 900 }], ['هاتف', { width: 390, height: 844 }]]) {
  test(`الكتاب (${name}): تمييز فقرة وملاحظة على أخرى تبقيان بعد إعادة الفتح، والنص نفسه لا يتغير`, async ({ page }) => {
    await page.setViewportSize(size);
    const { calls } = await book(page);
    await openChapter(page);
    const noteText = 'أجرّبه في معلم التسليم الأول';
    await page.getByText(P1).click();
    await page.getByRole('button', { name: 'ميّز', exact: true }).click();
    await expect(page.locator('.bt-x .bn-mark').first()).toHaveText(P1);
    await page.getByText(P2).click();
    await page.getByRole('button', { name: /^(اكتب )?ملاحظة$/ }).click();
    await page.locator('.bn-tx').fill(noteText);
    await page.getByRole('button', { name: 'احفظ الملاحظة' }).click();
    await expect(page.locator('.bt-x .bn-note').first()).toHaveText(P2);
    expect(calls.find((c) => c.action === 'book.mark-save' && c.note)).toMatchObject({ section: 'القسم الأول', quote: P2, note: noteText });
    await page.reload();
    await page.locator('[data-tour="nav-handbook"]').locator('visible=true').first().click();
    await page.getByRole('button', { name: /ملاحظاتي/ }).first().click();
    await expect(page.getByText(noteText).first()).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
}

test('سؤال الخبير من الفقرة: يُرسل مع مقطعه، ويظهر بانتظار الرد', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { calls } = await book(page);
  await openChapter(page);
  await page.getByText(P2).click();
  await page.getByRole('button', { name: 'اسأل خبيرك' }).click();
  await page.locator('.bn-tx').fill('من يكون صاحب القرار في فريقي؟');
  await page.getByRole('button', { name: 'أرسل السؤال' }).click();
  await expect(page.locator('.bt-x .bn-ask').first()).toHaveText(P2);
  await expect.poll(() => calls.filter((c) => c.action === 'book.ask').map((c) => [c.quote, c.text])).toEqual([[P2, 'من يكون صاحب القرار في فريقي؟']]);
});

test('«ملاحظاتي» من أسفل بيت الكتاب تُفتح من رأسها وأزرار رأسها متباعدة، و«القسم» لا يُعصر على لوح ومعه رد جديد', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await book(page, { questions: Array.from({ length: 5 }, (_, i) => answered({ id: U(i + 1) })) });
  const tool = page.locator('.br-tools').getByRole('button', { name: /ملاحظاتي/ });
  await tool.scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await tool.click();
  await expect(tool).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect.poll(() => page.locator('.bn-hd nav').evaluate((el) => `${getComputedStyle(el).display} ${parseFloat(getComputedStyle(el).columnGap) > 8}`)).toBe('flex true');
  await page.locator('.bn-hd').getByRole('button', { name: /كتابي/ }).click();
  await page.setViewportSize({ width: 768, height: 1024 });
  await openChapter(page);
  await expect(page.locator('.br-bar').getByRole('button', { name: /رد جديد/ })).toBeVisible();
  await expect.poll(async () => (await page.locator('.br-now').boundingBox()).width).toBeGreaterThan(150);
});

test('رابط بريد الرد يفتح السؤال وجوابه، و«وصلني الجواب» يغلقه', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { calls } = await book(page, { questions: [answered()] }, `?tab=handbook&note=${U(1)}`);
  await expect(page.getByText('من يملك الصرف لا من يتابع.').first()).toBeVisible();
  await expect.poll(() => calls.some((c) => c.action === 'book.seen' && c.id === U(1))).toBe(true);
  await page.getByRole('button', { name: 'وصلني الجواب' }).first().click();
  await expect.poll(() => calls.some((c) => c.action === 'book.done')).toBe(true);
});

test('بلا خبير: يُقال ذلك ويُحفظ السؤال له وحده. وقبل تحديث القاعدة: القراءة كما هي بلا أدوات', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { st } = await book(page, { canAsk: false });
  await openChapter(page);
  await page.getByText(P1).click();
  await expect(page.getByRole('button', { name: 'اكتب ملاحظة' })).toBeVisible();
  await page.getByRole('button', { name: 'اسأل خبيرك' }).click();
  await expect(page.getByText('لم يُعيَّن خبيرك بعد')).toBeVisible();
  await expect(page.getByRole('button', { name: 'أرسل السؤال' })).toHaveCount(0);
  await page.locator('.bn-tx').fill('أسأله حين يُعيَّن');
  await page.getByRole('button', { name: 'احفظه لي فقط' }).click();
  await expect.poll(() => st.marks.map((m) => m.note)).toEqual(['أسأله حين يُعيَّن']);
  await page.unrouteAll();
  await book(page, { ready: false });
  await openChapter(page);
  await page.getByText(P1).click();
  await expect(page.getByRole('button', { name: 'ميّز', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /ملاحظاتي/ })).toHaveCount(0);
});

// ── الخبير ──
const question = (n, name, text, d) => ({ id: U(n), chapter: 'c1', chapter_title: 'لماذا هذه المنهجية؟', section: 'القسم الأول', hash: 'zz', quote: P2, prefix: '', suffix: '', state: 'open', at: ago(d), since: ago(d),
  participant: { id: `p${n}`, name, is_test: false }, cohort_id: 'cA', cohort_name: 'دفعة الرياض', org_id: null, org_name: null, thread: [{ id: U(n), at: ago(d), staff: false, by: '', text }] });
async function expert(page, path) {
  const st = { waiting: [question(1, 'سارة الأحمد', 'من يكون في فريقي؟', 2.2), question(2, 'فهد العتيبي', 'هل يصح اثنان؟', 0)], answered: [] }, calls = [];
  const dash = { success: true, expert: { full_name: 'نورة السالم', title: 'مستشارة', roles: ['advisor'], bio: 'خبرة' }, stats: { hours: 0, participants: 2, attended: 0, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, criteria: {}, advisor_cohorts: [{ id: 'cA', name: 'دفعة الرياض' }], requests: [], sessions: [], slots: [] };
  await page.route(/functions\/v1\/leaders-api/, (route) => {
    const b = JSON.parse(route.request().postData() || '{}'); calls.push(b);
    const list = () => ({ success: true, ready: true, ...st });
    if (b.action === 'xp.question-answer') { const q = st.waiting.find((x) => x.id === b.id); st.waiting = st.waiting.filter((x) => x !== q); st.answered = [{ ...q, state: 'answered', thread: [...q.thread, { id: U(9), at: ago(0), staff: true, by: 'نورة السالم', mine: true, text: b.text }] }]; }
    return route.fulfill({ json: b.action === 'xp.dashboard' ? dash : /^xp\.(questions|question-answer)$/.test(b.action) ? list() : b.action === 'xp.question-place' ? { success: true, chapter: 'لماذا هذه المنهجية؟', section: 'القسم الأول', md: MD } : { success: true, items: [] } });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)); localStorage.setItem('mi_leaders_xp_welcome_seen', 'true'); });
  await page.goto(`${APP}${path}`);
  return { calls };
}

test('الخبير: السؤال في صندوقه، ويقرأ الموضع كاملًا والمقطع معلّم فيه، ويرد فينتقل إلى «أجبت»', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { calls } = await expert(page, 'x');
  await page.getByTestId('xp-bookq').getByRole('button', { name: /سارة الأحمد/ }).click();
  await expect(page).toHaveURL(new RegExp(`/x/q/${U(1)}`));
  await page.getByRole('button', { name: 'اقرأ الموضع كاملًا' }).click();
  await expect(page.locator('.bn-pl .bn-mark')).toHaveText(P2);
  await page.getByRole('textbox', { name: 'اكتب ردك' }).fill('من يملك الصرف لا من يتابع.');
  await page.getByRole('button', { name: 'أرسل الرد' }).click();
  await expect.poll(() => calls.filter((c) => c.action === 'xp.question-answer').length).toBe(1);
  await page.locator('.bn-back').click();
  await expect(page.getByRole('button', { name: 'بانتظار ردك 1' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'أجبت 1' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('الخبير: رابط الإشعار يفتح السؤال مباشرة، ورد لم يُرسل يُسأل عنه قبل الخروج ويبقى', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await expert(page, `x/q/${U(2)}`);
  await expect(page.getByRole('heading', { name: 'فهد العتيبي' })).toBeVisible();
  const box = page.getByRole('textbox', { name: 'اكتب ردك' });
  await box.fill('رد لم يكتمل');
  await page.getByTestId('xp-question-page').getByRole('navigation').getByRole('button').click();
  await page.getByRole('button', { name: /^ابق/ }).click();
  await expect(box).toHaveValue('رد لم يكتمل');
});
