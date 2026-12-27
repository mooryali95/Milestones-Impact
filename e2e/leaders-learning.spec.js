// تعلّم المشارك (تدقيق الجاهزية 2026-11-11): القاعة الحية، والكتاب، والحضور، والمختبر. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';
import { openRow } from './doc-rows.js';

const APP = 'http://localhost:4304/';

async function signedIn(page, extra) {
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const r = await extra(b, srv);
    if (r === 'abort') return route.abort();
    return route.fulfill({ json: r ?? srv.reply(b) });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_session', 't'.repeat(40)); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  return calls;
}

// ── القاعة: إجابة يرفضها الخادم لا تبقى كأنها حُفظت، وملاحظة المشارك تعود إليه فلا تُمحى بتعديل لاحق ──
function hall(me) {
  const people = ['p5', 'p6', 'p7'].map((id, i) => ({ id, name: ['سارة', 'خالد', 'نورة'][i], team: 'guide', table: 5, persona: false, leader: false, joined: true, present: true, hand: false,
    answered: id === 'p7', choice: null, confidence: null, stances: [], points: null, ...(id === 'p7' ? me : {}) }));
  return {
    success: true, me: 'p7', inside: true, cohort: { id: 'c1', name: 'دفعة نوفمبر 2026' }, topic: { id: 't1', title_ar: 'الأثر قبل المخرجات' }, revealed: false, answered: 1, total: 3,
    session: { id: 's1', mode: 'live', stage: 'round', round: 3, version: 5, split_method: 'mixed', ends_at: null },
    sentence: { id: 'k3', sort: 3, question: 'why', text_ar: 'المشروع الذي سلّم مخرجاته في موعدها مشروع ناجح بالضرورة.', tasks: {} },
    sentences: [{ id: 'k1', sort: 1, question: 'why' }, { id: 'k2', sort: 2, question: 'why' }, { id: 'k3', sort: 3, question: 'why' }],
    people, tables: [{ no: 5, team: 'guide', count: 3 }], distribution: null,
    teams: { support: { count: 0, present: 0 }, lead: { count: 0, present: 0 }, guide: { count: 3, present: 3 }, eval: { count: 0, present: 0 } },
  };
}
async function openHall(page, me, onAnswer) {
  const calls = await signedIn(page, (b) => (b.action === 'katon.answer' ? onAnswer(b) : b.action === 'hall.state' ? hall(me) : null));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(APP);
  await page.locator('[data-tour="nav-hall"]').locator('visible=true').first().click();
  return calls;
}

test('القاعة: وسم رفضه الخادم يعود إلى ما استُلم، وتُعاد قراءة القاعة', async ({ page }) => {
  const calls = await openHall(page, { choice: 'false', confidence: 2, stances: [] },
    () => ({ success: false, code: 'not_current', message: 'أجب عن الجملة المعروضة الآن في القاعة' }));
  const ask = page.getByRole('button', { name: 'لدي سؤال' });
  await expect(ask).toHaveAttribute('aria-pressed', 'false');
  await ask.click();
  await expect(page.getByText('أجب عن الجملة المعروضة الآن في القاعة')).toBeVisible();
  await expect(ask).toHaveAttribute('aria-pressed', 'false');
  const at = calls.findIndex((c) => c.action === 'katon.answer');
  await expect.poll(() => calls.slice(at + 1).some((c) => c.action === 'hall.state' && c.since === 0)).toBe(true);
  // بلا مؤقت لا يُقال «حتى ينتهي الوقت»
  await expect(page.locator('.hall-receipt')).toContainText('تستطيع تعديلها حتى يُكشف المفتاح');
});

test('القاعة الحية: يعرف المشارك أن إجاباته تسجّل حضوره، ونسبتها من مصدرها', async ({ page }) => {
  await openHall(page, { choice: 'false', confidence: 2, stances: [] }, () => ({ success: true }));
  await expect(page.getByText('يُسجَّل حضورك في اليوم التدريبي حين تجيب عن 60% من الجولات على الأقل.')).toBeVisible();
});

test('القاعة: ملاحظة المشارك تبقى في حقلها وتُرسل مع تعديل الثقة، فلا تُمحى على الخادم', async ({ page }) => {
  const note = 'كيف نقيس الأثر في جهة لا تجمع بيانات خط الأساس؟';
  const calls = await openHall(page, { choice: 'false', confidence: 2, stances: ['question'], note }, () => ({ success: true }));
  const field = page.getByRole('textbox', { name: /اكتب سؤالك أو فكرتك/ });
  await expect(field).toHaveValue(note);
  await page.getByRole('radio', { name: /متيقن/ }).click();
  await expect.poll(() => calls.filter((c) => c.action === 'katon.answer').length).toBe(1);
  expect(calls.find((c) => c.action === 'katon.answer')).toMatchObject({ sentence_id: 'k3', verdict: 'false', confidence: 3, stances: ['question'], note });
  await expect(field).toHaveValue(note);
  await expect(page.getByRole('button', { name: 'ارفعها طلب توجيه لفريقك' })).toBeVisible();
});

// ── الكتاب ──
const PARA = 'المعلم في هذه المنهجية **نقطة قرار** يقف عندها الفريق ليسأل: هل ما زالت القيمة التي بدأنا من أجلها قائمة، وهل نستمر أم نعدّل المسار أم نتوقف؟ ومن غير هذا السؤال يتحول المعلم إلى تاريخ يمر في الخطة دون أن يغيّر شيئًا في قرارات المشروع.';
const LONG_MD = Array.from({ length: 10 }, (_, i) => `## القسم ${i + 1}\n${PARA}\n\n${PARA}\n\n- بند أول في القسم ${i + 1}\n- بند ثانٍ في القسم ${i + 1}`).join('\n\n');
async function openHandbook(page, chapter) {
  const calls = await signedIn(page, (b, srv) => {
    if (b.action !== 'handbook.chapter') return null;
    const r = chapter(b, srv);
    if (r === undefined) { const x = srv.reply(b); return { ...x, chapter: { ...x.chapter, md: LONG_MD } }; }
    return r;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(APP);
  await page.locator('[data-tour="nav-handbook"]').locator('visible=true').first().click();
  return calls;
}

test('الكتاب على الجوال: «ابدأ القراءة» من الغلاف تنتهي عند رأس الباب لا عند اختباره', async ({ page }) => {
  await openHandbook(page, () => undefined);
  await page.getByRole('button', { name: 'ابدأ القراءة' }).click();
  const sheet = page.locator('.hb-sheet');
  await expect.poll(() => sheet.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(2500);
  // يستقر التمرير ورأس اللوحة في أعلى الشاشة
  const top = () => sheet.evaluate((el) => Math.round(el.getBoundingClientRect().top));
  await expect.poll(top, { timeout: 5000 }).toBeGreaterThan(-20);
  await page.waitForTimeout(800);
  expect(await top()).toBeGreaterThan(-20);
  expect(await top()).toBeLessThan(200);
});

test('الكتاب: فشل تحميل باب لا يُبقي نص الباب السابق واختباره، و«حاول مرة أخرى» يعيد الطلب', async ({ page }) => {
  let failC4 = true;
  const calls = await openHandbook(page, (b, srv) => {
    if (b.id === 'c4' && failC4) return { success: false, code: 'rate', message: 'فتحت صفحات كثيرة خلال ساعة' };
    return srv.reply(b);
  });
  await page.getByRole('button', { name: 'ابدأ القراءة' }).click();
  await expect(page.getByRole('article', { name: 'لماذا هذه المنهجية؟' })).toBeVisible();
  await page.getByRole('button', { name: 'المحتويات' }).click();
  await page.getByRole('tab', { name: /أثر/ }).click();
  await page.getByRole('navigation', { name: 'فهرس الكتاب' }).getByRole('button', { name: /سلسلة القيمة الخماسية/ }).click();
  const alert = page.getByRole('alert').filter({ hasText: 'فتحت صفحات كثيرة خلال ساعة' });
  await expect(alert).toBeVisible();
  await expect(page.getByRole('article', { name: 'لماذا هذه المنهجية؟' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'أتممت الباب' })).toHaveCount(0);
  failC4 = false;
  await alert.getByRole('button', { name: 'حاول مرة أخرى' }).click();
  await expect(page.getByRole('article', { name: 'سلسلة القيمة الخماسية' })).toBeVisible();
  await expect.poll(() => calls.filter((c) => c.action === 'handbook.chapter' && c.id === 'c4').length).toBe(2);
});

// قرار المالك 2026-12-24 (القرار 9): نص حقيقي على الشاشة يقرؤه قارئ الشاشة ويكبر، ولا يُحدد ولا يُنسخ
test('الكتاب: نص الباب مقروء بعناوينه، ولا يُحدد ولا يُنسخ، وعلامته باسم صاحبه', async ({ page }) => {
  await openHandbook(page, (b, srv) => srv.reply(b));
  await page.getByRole('button', { name: 'ابدأ القراءة' }).click();
  const text = page.getByRole('article', { name: 'لماذا هذه المنهجية؟' });
  await expect(text.getByRole('heading', { name: 'أبعاد المعلم الخمسة' })).toBeVisible();
  await expect(page.locator('body')).toHaveClass(/protected/);
  await expect(text).toHaveCSS('user-select', 'none');
  await expect.poll(() => page.evaluate(() => !document.dispatchEvent(new Event('copy', { bubbles: true, cancelable: true })))).toBe(true);
  await expect.poll(() => page.locator('.bt-wm').evaluate((el) => decodeURIComponent(getComputedStyle(el).backgroundImage))).toContain('sara@company.sa');
});

// المرحلة 4أ من «شكل يناسب كل صفحة»: ترتيب البيت على الهاتف، والشريط الثابت، ولوحة القسم، والختام سؤالًا سؤالًا
test('الكتاب على الجوال: الصورة ثم التبويبات ثم المحتويات ثم الأدوات، بلا تمرير أفقي', async ({ page }) => {
  await openHandbook(page, () => undefined);
  await expect(page.locator('.toc-ch').first()).toBeVisible();
  const y = async (s) => (await page.locator(s).first().boundingBox()).y;
  const order = async () => { const ys = []; for (const s of ['.br-hd h1', '.br-go', '.br-tabs', '.br-toc h2', '.br-tools', '.br-own', '.br-help']) ys.push(await y(s)); return ys.every((v, i) => !i || v > ys[i - 1]); };
  await expect.poll(order).toBe(true);
  // «تابع القراءة» في الشاشة الأولى بلا تمرير، والاستشارة زرها العائم وحده
  await expect.poll(() => y('.br-go')).toBeLessThan(700);
  await expect(page.locator('.br-tools [data-consult-entry]')).toBeHidden();
  await expect(page.locator('.br-foot')).toContainText(/أتممت \d+ من \d+/);
  // الصورة خارج صفحة البيت هنا، وعنوان الباب فوقها أبيض: تعتيمها القوي باقٍ عليها
  await expect.poll(() => page.locator('.br-art').evaluate((el) => getComputedStyle(el, '::before').backgroundImage)).toMatch(/0\.92\)/);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('أدوات بيت الكتاب أسفله تفتح شاشاتها من رأسها', async ({ page }) => {
  await openHandbook(page, () => undefined);
  const tool = page.locator('.br-tools').getByRole('button', { name: /^إنجازاتي/ });
  await tool.scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await tool.click();
  await expect(tool).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});

test('باب أتمه القارئ: ما كتبه يُقرأ بلا إعادة الاختبار، و«التالي» مفصول عن عنوان الباب', async ({ page }) => {
  await openHandbook(page, (b, srv) => { const x = srv.reply(b); return { ...x, done: { score: 1, total: 1, reflection: 'أوقفت المشروع المتعثر.', apply: 'اجتماع الأحد.' } }; });
  await page.getByRole('button', { name: 'ابدأ القراءة' }).click();
  await expect(page.locator('.rv-kept')).toContainText('أوقفت المشروع المتعثر.');
  await expect(page.locator('.rv-kept')).toContainText('اجتماع الأحد.');
  await expect.poll(() => page.locator('.br-nx').evaluate((el) => parseFloat(getComputedStyle(el).columnGap))).toBeGreaterThan(4);
});

test('هاتف بالعرض: القسم المختار هو الحالي، والعلامة تقع عليه', async ({ page }) => {
  await openHandbook(page, () => undefined);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.getByRole('button', { name: 'ابدأ القراءة' }).click();
  await page.locator('.br-now').click();
  await page.getByRole('dialog').getByRole('button', { name: 'القسم 9', exact: true }).click();
  await expect(page.locator('.br-now')).toContainText('القسم 9');
});

test('شاشة طويلة وقسم قصير: القسم المختار هو المسمى لا الذي يليه', async ({ page }) => {
  await openHandbook(page, (b, srv) => { const x = srv.reply(b); return { ...x, chapter: { ...x.chapter, md: `${LONG_MD}\n\n## قسم قصير\nسطر واحد.\n\n## القسم التالي\n${'المعلم نقطة قرار تنقل الإدارة من متابعة الزمن إلى قيادة القيمة. '.repeat(90)}` } }; });
  await page.setViewportSize({ width: 1024, height: 1366 });
  await page.getByRole('button', { name: 'ابدأ القراءة' }).click();
  await page.locator('.br-now').click();
  await page.getByRole('dialog').getByRole('button', { name: 'قسم قصير', exact: true }).click();
  await expect(page.locator('.br-now')).toContainText('قسم قصير');
  await page.waitForTimeout(900);   // حتى يهدأ التمرير السلس فيُقرأ الموضع الأخير
  await expect(page.locator('.br-now')).toContainText('قسم قصير');
  await page.mouse.wheel(0, 500);
  await expect(page.locator('.br-now')).toContainText('القسم التالي');
});

test('باب الكتاب على الجوال: القسم الحالي في الشريط، ولوحته تنقل بين الأقسام وتضع العلامة', async ({ page }) => {
  await openHandbook(page, () => undefined);
  await page.getByRole('button', { name: 'ابدأ القراءة' }).click();
  await expect(page.locator('.br-op')).toContainText('10 أقسام');
  await page.evaluate(() => scrollTo(0, document.querySelector('.bt').getBoundingClientRect().height * 0.55));
  const now = page.locator('.br-now');
  await expect(now).toContainText(/القسم [4-7]$/);
  await expect.poll(() => page.locator('.br-line').evaluate((el) => Number(el.style.getPropertyValue('--br-at')))).toBeGreaterThan(0.4);
  await now.click();
  const panel = page.getByRole('dialog');
  await expect(panel.getByRole('heading', { name: /^القسم [4-7] من 10$/ })).toBeVisible();
  await expect(panel.locator('[aria-current="true"]')).toHaveCount(1);
  await panel.getByRole('button', { name: 'ضع علامة هنا' }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator('.br-ribbon')).toBeAttached();
  await expect(now).toBeFocused();
  await now.click();
  await panel.getByRole('button', { name: 'القسم 9', exact: true }).click();
  await expect(panel).toHaveCount(0);
  await expect(now).toContainText('القسم 9');
  await now.click();
  await panel.getByRole('button', { name: 'ابحث في الكتاب' }).click();
  await expect(panel.getByRole('searchbox')).toBeFocused();
});

test('ختام الباب: سؤال بعد سؤال ثم التأمل، والرجوع يحفظ ما اختير وما كُتب', async ({ page }) => {
  const calls = await openHandbook(page, (b, srv) => ({ ...srv.reply(b), reflection: 'أي قرار ستغيّره؟', quiz: [{ q: 'السؤال الأول؟', options: ['أ1', 'ب1'] }, { q: 'السؤال الثاني؟', options: ['أ2', 'ب2'] }] }));
  await page.getByRole('button', { name: 'ابدأ القراءة' }).click();
  await page.getByRole('button', { name: 'ب1' }).click();
  await page.getByRole('button', { name: 'السؤال التالي' }).click();
  await expect(page.getByText('السؤال الأول؟')).toHaveCount(0);
  await expect(page.locator('.rv-ask')).toBeFocused();
  await page.getByRole('button', { name: 'أ2' }).click();
  await page.getByRole('button', { name: 'إلى التأمل' }).click();
  await page.getByRole('textbox', { name: /سؤال للتأمل/ }).fill('سأوقف المشروع المتعثر عند المعلم القادم.');
  await page.getByRole('button', { name: 'السابق', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'أ2' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'إلى التأمل' }).click();
  await expect(page.getByRole('textbox', { name: /سؤال للتأمل/ })).toHaveValue('سأوقف المشروع المتعثر عند المعلم القادم.');
  await page.getByRole('button', { name: 'أتممت الباب' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'handbook.complete')).toMatchObject({ answers: [1, 0], reflection: 'سأوقف المشروع المتعثر عند المعلم القادم.' });
});

// الكتاب المفتوح على الحاسوب: صفحتان تُقلبان، والموضع والعلامة وشكل النص تبقى بعد إعادة الفتح، والبحث يصل إلى القسم
test('الكتاب المفتوح: قلب الصفحات والعلامة والحجم والبحث، و«تابع القراءة» يعيد إلى القسم نفسه', async ({ page }) => {
  const LONG = Array.from({ length: 6 }, (_, i) => `## القسم ${i + 1}\n${'المعلم نقطة قرار تنقل الإدارة من متابعة الزمن إلى قيادة القيمة في كل مشروع. '.repeat(24)}`).join('\n\n');
  const calls = await signedIn(page, (b, srv) => {
    if (b.action === 'handbook.search') return { success: true, hits: [{ id: 'c1', chapter: 'لماذا هذه المنهجية؟', section: 'القسم 5', snip: { before: 'نقطة ', match: 'قرار', after: ' تنقل' } }] };
    if (b.action === 'handbook.chapter') { const x = srv.reply(b); return { ...x, chapter: { ...x.chapter, md: LONG } }; }
    return srv.reply(b);
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(APP);
  await page.locator('[data-tour="nav-handbook"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: 'ابدأ القراءة' }).click();
  const inside = (name) => page.getByRole('heading', { name, exact: true }).evaluate((h) => { const r = h.getBoundingClientRect(), b = h.closest('.bt').getBoundingClientRect(); return r.left >= b.left && r.right <= b.right; });
  await expect.poll(() => inside('القسم 1')).toBe(true);
  expect(await inside('القسم 5')).toBe(false);
  await page.getByRole('button', { name: 'الصفحة التالية' }).click();
  await expect(page.locator('.br-pg')).toContainText('2 من');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.br-pg')).toContainText('1 من');
  await page.getByRole('button', { name: 'ابحث', exact: true }).click();
  await page.getByRole('searchbox').fill('قرار');
  await page.getByRole('button', { name: /القسم 5/ }).click();
  await expect.poll(() => inside('القسم 5')).toBe(true);
  expect(calls.find((c) => c.action === 'handbook.search')).toMatchObject({ q: 'قرار' });
  await page.getByRole('button', { name: 'شكل النص' }).click();
  await page.getByRole('radio', { name: 'الحجم 4 من 4' }).check({ force: true });
  await page.getByRole('button', { name: 'أغلق' }).click();
  await expect.poll(() => page.locator('.bt-t').evaluate((el) => getComputedStyle(el).fontSize)).toBe('22px');
  const spot = await page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('mi-master-book:participant')))).pos.section);
  await page.getByRole('button', { name: 'ضع علامة' }).click();
  await page.getByRole('button', { name: 'المحتويات' }).click();
  await expect(page.locator('.br-cap')).toContainText(`قسم ${spot}`);
  await expect(page.getByRole('button', { name: 'علاماتي 1' })).toBeVisible();
  await page.getByRole('button', { name: 'تابع القراءة' }).click();
  await expect.poll(() => inside(spot)).toBe(true);
  // بعد آخر صفحة ختام الباب بأسئلته
  for (let i = 0; i < 30 && !(await page.getByRole('heading', { name: 'ختام الباب' }).count()); i++) await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('button', { name: 'إلى التأمل' })).toBeDisabled();
  // ومن الختام: القسم المختار من اللوحة هو الذي يُفتح ويُسمى، لا الصفحة الأولى
  for (const name of ['القسم 4', 'القسم 5']) {
    await page.locator('.br-now').click();
    await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
    await expect.poll(() => inside(name)).toBe(true);
    await expect(page.locator('.br-now')).toContainText(name);
    await expect(page.locator('[data-seek-mark]')).toHaveText(name);
  }
});

test('الكتاب المفتوح: ما أُرسل في الختام يبقى بعد العودة إلى الصفحات، وما عُدّل ولم يُرسل لا يُعرض محفوظًا', async ({ page }) => {
  const calls = await signedIn(page, (b, srv) => (b.action === 'handbook.chapter' ? { ...srv.reply(b), reflection: 'أي قرار ستغيّره؟', quiz: [{ q: 'السؤال الأول؟', options: ['أ1', 'ب1'] }] } : srv.reply(b)));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(APP);
  await page.locator('[data-tour="nav-handbook"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: 'ابدأ القراءة' }).click();
  await expect(page.locator('.br-pg')).toBeVisible();
  const toEnd = async () => { for (let i = 0; i < 30 && !(await page.getByRole('heading', { name: 'ختام الباب' }).count()); i++) await page.keyboard.press('ArrowLeft'); };
  await toEnd();
  await page.getByRole('button', { name: 'ب1' }).click();
  await page.getByRole('button', { name: 'إلى التأمل' }).click();
  await page.getByRole('textbox', { name: /سؤال للتأمل/ }).fill('سأوقف المشروع المتعثر.');
  await page.getByRole('button', { name: 'أتممت الباب' }).click();
  await expect(page.locator('.rv-kept')).toContainText('سأوقف المشروع المتعثر.');
  await page.getByRole('button', { name: 'عد إلى صفحات الباب' }).click();
  await toEnd();
  await expect(page.locator('.rv-kept')).toContainText('سأوقف المشروع المتعثر.');
  await page.getByRole('button', { name: 'ب1' }).click();
  await page.getByRole('button', { name: 'إلى التأمل' }).click();
  await expect(page.getByRole('textbox', { name: /سؤال للتأمل/ })).toHaveValue('سأوقف المشروع المتعثر.');
  await page.getByRole('textbox', { name: /سؤال للتأمل/ }).fill('نص لم يُرسل');
  await page.getByRole('button', { name: 'السابق', exact: true }).first().click();
  await expect(page.locator('.rv-kept')).toHaveText(/سأوقف المشروع المتعثر\./);
  await expect.poll(() => calls.filter((c) => c.action === 'handbook.complete').length).toBe(1);
});

// ── نسخته ملفًا (2026-12-24): الملف ينزل بضغطة، والتعذّر لا يستهلك نسخة ──
test('نسختك من الكتاب: تعذّر ثم إعادة بالرقم نفسه، وملف ينزل باسمه بحجمه وصفحاته', async ({ page }) => {
  let bad = true;
  await page.route('**/__pdf/pdf', (route) => (bad
    ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"code":"render"}' })
    : route.fulfill({ status: 200, contentType: 'application/pdf', body: '%PDF-1.4\n<</Type /Pages\n/Count 101 >>' })));
  const calls = await signedIn(page, (b, srv) => {
    if (b.action === 'pdf.ticket') return { success: true, pdf: { url: `${APP}__pdf`, ticket: 't' } };
    if (b.action === 'handbook.export') return { success: true, book: { ref: 'MI-BK-20261224-ABCDE', issued_at: '2026-12-24T09:00:00Z', name: 'سارة', email: 's@example.com', chapters: [{ id: 'c1', dimension: 'milestone', title: 'مدخل', md: 'نص' }], tools: [], tool_pages: [] } };
    return srv.reply(b);
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(APP);
  await page.locator('[data-tour="nav-handbook"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: 'نزّل نسختك' }).click();
  await expect(page.getByRole('heading', { name: 'نسختك من الكتاب' })).toBeFocused();
  await expect(page.getByRole('radio', { name: /للطباعة والحاسوب/ })).toBeChecked();
  await page.getByRole('button', { name: 'جهّز الملف' }).click();
  await expect(page.getByRole('alert')).toContainText('تعذّر تجهيز الملف الآن');
  await expect(page.getByRole('button', { name: 'افتح صفحة الطباعة بدلًا منه' })).toBeVisible();
  bad = false;
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'حاول مرة أخرى' }).click();
  await file;
  await expect(page.locator('.bc-state')).toContainText('نزل الملف على جهازك. 101 صفحة');
  expect(calls.filter((c) => c.action === 'handbook.export').map((c) => c.ref)).toEqual(['', 'MI-BK-20261224-ABCDE']);
  await page.getByRole('button', { name: 'الكتاب', exact: true }).click();
  await expect(page.getByRole('button', { name: 'نزّل نسختك' })).toBeVisible();
});

// ── الحضور ──
test('الحضور: الجلسة الجارية «جارية الآن» لا «قادمة»، وطريقة التسجيل الآلية مذكورة', async ({ page }) => {
  const at = (h) => new Date(Date.now() + h * 36e5).toISOString();
  await signedIn(page, (b, srv) => {
    if (b.action !== 'me') return null;
    const r = srv.reply(b);
    r.journey.find((st) => st.key === 'training').items.push({ id: 'w1', code: 'T-DAYS', kind: 'workshop', title_ar: 'الأيام التدريبية', required: true, status: 'pending',
      activity: { type: 'workshop', done: false, count: 0, total: 2, verify: 'auto', sessions: [
        { id: 's1', title: 'اليوم الأول', mode: 'in_person', location: 'قاعة التدريب', starts_at: at(-2), ends_at: at(3), attended: false, open: true, can_join: false },
        { id: 's2', title: 'اليوم الثاني', mode: 'in_person', location: 'قاعة التدريب', starts_at: at(22), ends_at: at(27), attended: false, open: false, can_join: false },
      ] } });
    return r;
  });
  await page.setViewportSize({ width: 1100, height: 1400 });
  await page.goto(APP);
  await openRow(page, 'stages');
  await expect(page.locator('.act-list li', { hasText: 'اليوم الأول' })).toContainText('جارية الآن');
  await expect(page.locator('.act-list li', { hasText: 'اليوم الثاني' })).toContainText('قادمة');
  await expect(page.getByText('يُحتسب حضورك تلقائيًا بانتهاء الجلسة.')).toBeVisible();
});

// ── المختبر ──
test('المختبر: لمس عنصر موضوع والتحديد على غيره يضع المحدد في خانته، فيجتمع عنصران في خانة', async ({ page }) => {
  const item = { id: 'L1', kind: 'tool', dimension: 'leadership', title: 'خريطة أصحاب المصلحة', summary: 'صنّف أصحاب المصلحة بالتأثير والاهتمام', minutes: 10, points: 20, min_level: 'beginner', chapter_key: 'ch9', progress: { best: null, open: false } };
  const step = { type: 'plot', title_ar: 'خريطة القوة والاهتمام', prompt_ar: 'ضع كل طرف في خانته', size: 2, x_ar: ['اهتمام منخفض', 'اهتمام مرتفع'], y_ar: ['تأثير منخفض', 'تأثير مرتفع'],
    items: [{ id: 'a', label: 'رؤساء أقسام العيادات' }, { id: 'b', label: 'مدير تقنية المعلومات' }, { id: 'c', label: 'المرضى' }] };
  await signedIn(page, (b) => (b.action === 'lab.list' ? { success: true, items: [item], points: { total: 0, rank: { title: 'مستكشف', next: null } } }
    : b.action === 'lab.start' ? { success: true, item, spec: { story_ar: 'مستشفى ينتقل إلى نظام مواعيد جديد.', steps: [step], meters: [] }, attempt: { id: 'att1', meters: null, path: [], results: {}, current: 0 } } : null));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(APP);
  await page.locator('[data-tour="nav-lab"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: /خريطة أصحاب المصلحة/ }).click();
  await page.getByRole('button', { name: 'ابدأ', exact: true }).click();
  const tray = page.locator('.lab-tray');
  const cell = page.getByRole('button', { name: 'اهتمام مرتفع، تأثير مرتفع', exact: true });
  await tray.getByRole('button', { name: 'مدير تقنية المعلومات' }).click();
  await cell.click();
  await expect(cell.locator('.lab-token')).toHaveCount(1);
  // العنصر الموضوع يغطي أغلب الخانة: لمسه والتحديد على غيره يضع المحدد معه
  await tray.getByRole('button', { name: 'رؤساء أقسام العيادات' }).click();
  await cell.getByRole('button', { name: 'مدير تقنية المعلومات' }).click();
  await expect(cell.locator('.lab-token')).toHaveCount(2);
  await expect(tray.locator('.lab-token')).toHaveCount(1);
  await expect(page.locator('.lab-hint')).toHaveCount(0);
  // وبلا تحديد: لمسه يحدده لتحريكه، ولمسه ثانية يلغي التحديد
  await cell.getByRole('button', { name: 'مدير تقنية المعلومات' }).click();
  await expect(page.locator('.lab-hint')).toContainText('مدير تقنية المعلومات');
  await cell.getByRole('button', { name: 'مدير تقنية المعلومات' }).click();
  await expect(page.locator('.lab-hint')).toHaveCount(0);
});

test('المختبر على الهاتف: الاستشارة سطر تحت الخطوة، ولا حبة عائمة تغطي «ابدأ» أو «أرسل الإجابة»', async ({ page }) => {
  const item = { id: 'L1', kind: 'tool', dimension: 'leadership', title: 'خريطة أصحاب المصلحة', summary: 'صنّف أصحاب المصلحة', minutes: 10, points: 20, min_level: 'beginner', chapter_key: 'ch9', progress: { best: null, open: false } };
  const step = { type: 'plot', title_ar: 'خريطة القوة والاهتمام', prompt_ar: 'ضع كل طرف في خانته', size: 2, x_ar: ['اهتمام منخفض', 'اهتمام مرتفع'], y_ar: ['تأثير منخفض', 'تأثير مرتفع'], items: [{ id: 'a', label: 'المرضى' }] };
  await signedIn(page, (b) => (b.action === 'lab.list' ? { success: true, items: [item], points: { total: 0, rank: { title: 'مستكشف', next: null } } }
    : b.action === 'lab.start' ? { success: true, item, spec: { story_ar: 'مستشفى ينتقل إلى نظام مواعيد جديد.', steps: [step], meters: [] }, attempt: { id: 'att1', meters: null, path: [], results: {}, current: 0 } } : null));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(APP);
  await page.locator('[data-tour="nav-lab"]').locator('visible=true').first().click();
  const fab = page.locator('.cs-fab'), line = page.locator('[data-consult-entry="lab"]');
  // قائمة الأدوات للتصفح: الحبة باقية فيها
  await expect(fab).toBeVisible();
  await page.getByRole('button', { name: /خريطة أصحاب المصلحة/ }).click();
  for (const name of ['ابدأ', 'أرسل الإجابة']) {
    const go = page.getByRole('button', { name, exact: true });
    await expect(go).toBeVisible();
    await expect(fab).toBeHidden();
    await expect(line).toBeVisible();
    expect((await line.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await page.screenshot({ path: test.info().outputPath(`lab-${name === 'ابدأ' ? 'intro' : 'step'}.png`) });
    if (name === 'ابدأ') await go.click();
  }
  await line.click();
  await expect(page.locator('[data-consult="drawer"]')).toBeVisible();
});

test('الكتاب: شرح الزيارة الأولى يُقرأ على خلفيته', async ({ page }) => {
  await openHandbook(page, () => undefined);
  const box = page.locator('.br-help > .first-open');
  await expect(box).toBeVisible();
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
  const bad = await page.evaluate(async () => (await window.axe.run('.br-help', { runOnly: ['color-contrast'] })).violations.flatMap((v) => v.nodes.map((n) => n.html.slice(0, 80))));
  expect(bad).toEqual([]);
  // axe لا يحكم على خلفية شفافة فوق صورة: لون النص نفسه فاتح والخلفية ليست فاتحة معتمة كما كانت
  const [ink, alpha] = await box.evaluate((el) => { const s = getComputedStyle(el), n = (c) => (c.match(/[\d.]+/g) || []).map(Number); return [n(s.color)[0], n(s.backgroundColor)[3] ?? 1]; });
  expect(ink).toBeGreaterThan(200);
  expect(alpha).toBeLessThan(0.3);
  await page.screenshot({ path: test.info().outputPath('book-help.png') });
  // الوضع الداكن: بلا صندوق خلف النص
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await expect(box).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
});
