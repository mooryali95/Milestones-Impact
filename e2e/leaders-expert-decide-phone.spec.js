// قرار وثيقة المبادرة على الهاتف: الوثيقة هي الصفحة، والقرار خطوات فوقها، والمعيار يُطوى حين يُقيَّم ويُفتح التالي.
// الرأي الآلي وتقدير المشارك لا يظهران قبل اكتمال المعايير. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { guardDesign } from './support/design-guard.js';
import { effectiveRubric } from '../supabase/functions/leaders-api/capstone.js';

guardDesign(test);
test.use({ serviceWorkers: 'block', timezoneId: 'Asia/Riyadh', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 390, height: 844 }, hasTouch: true });

const AXE = require.resolve('axe-core/axe.min.js');
const RUBRIC = effectiveRubric(null);
const SRC = JSON.parse(readFileSync('e2e/initiative-doc-fixture.json', 'utf8'));
const short = SRC.sections.find((s) => s.dimension === 'impact');
const DOC = {
  ...SRC, checks: [], meta: { ...SRC.meta, status: 'submitted', participant: { name: 'مشارك 529' }, submitted_at: '2026-12-28T09:00:00Z' },
  sections: SRC.sections.map((s) => ({ ...s, gap: s.key === short.key ? { complete: false, missing: ['البدائل المقارنة'] } : { complete: true, missing: [] } })),
  review_levels: { frameworks: ['impact', 'milestone', 'leadership'].map((dimension) => ({ dimension, criteria: RUBRIC.filter((r) => r.dimension === dimension) })), chapters: SRC.sections.map((s) => ({ key: s.key, title: s.title, dimension: s.dimension })) },
};
// يوافقه في كل معيار (متقن)، ويختلف بمستويين في الثاني
const AI = { status: 'ready', criteria: Object.fromEntries(RUBRIC.map((r, i) => [r.key, { level: i === 1 ? 1 : 3, level_ar: i === 1 ? 'دون المطلوب' : 'متقن', confidence: 'high', evidence: [], gaps: [] }])) };
const SELF = Object.fromEntries(RUBRIC.map((r) => [r.key, 4]));
const caps = [['p1', 'مشارك 529'], ['p2', 'مشارك 312']].map(([participant_id, full_name], i) => ({ participant_id, submitted_at: `2026-12-2${i + 8}T09:00:00Z`, participants: { full_name } }));

// رُسمت الوثيقة وأخذت طولها قبل الضغط: المتصفح الآلي يمرر صفحة ما زالت تطول
const drawn = (page) => page.waitForFunction(() => !!document.querySelector('iframe[data-testid="doc-frame"]')?.contentDocument?.querySelector('[data-sec]') && document.documentElement.scrollHeight > 6000);
async function open(page, { dark = false, from = 'link', doc = {}, slow = {} } = {}) {
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (slow[b.action]) return route.fulfill({ json: await slow[b.action](b) });
    const json = {
      'xp.dashboard': { success: true, expert: { full_name: 'د. سارة الحربي', roles: ['advisor'], dimensions: [], levels: [] }, stats: {}, rating: { count: 0, min: 5 }, criteria: {}, advisor_cohorts: [], requests: [], sessions: [], groups: [], queue: { items: [], by_key: {}, by_type: {}, total: 0, stuck: [], idle: [], per: {} } },
      'xp.reviews': { success: true, advisor: true, items: [], capstones: caps.filter((c) => !calls.some((x) => x.action === 'xp.capstone-review' && x.participant_id === c.participant_id)), capstones_counted: 2, gates_counted: 0, read_counted: 0, gates_late_counted: 0, capstones_late_counted: 0 },
      'xp.capstone-doc': { success: true, cohort_id: 'c1', cohort_name: 'دفعة الرياض', doc: { ...DOC, meta: { ...DOC.meta, participant: { name: b.participant_id === 'p2' ? 'مشارك 312' : 'مشارك 529' } } }, changes: null, rubric: RUBRIC, ai: AI, self_scores: SELF, round: { kind: 'counted', revisions: 0, max: 2 }, change_request: { enabled: true, chapters: SRC.sections.slice(0, 3).map((s) => ({ key: s.key, title: s.title })) }, ...doc },
      'xp.capstone-review': { success: true, status: b.decision === 'accept' ? 'approved' : 'returned' },
      'xp.capstone-journey': { success: true, rubric: [], journey: { items: [], baseline: null, options: [] }, compare: null },
    }[b.action] || { success: true, items: [], calls: [] };
    return route.fulfill({ json });
  });
  await page.addInitScript((d) => { localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)); if (d) localStorage.setItem('mi_leaders_xp_theme', 'dark'); }, dark);
  if (from === 'link') await page.goto('http://localhost:4304/x/c/p1');
  else { await page.goto('http://localhost:4304/x'); await page.getByTestId('xp-open-decide').first().click(); }
  await expect(page.getByRole('heading', { level: 1, name: 'وثيقة مشارك 529' })).toBeVisible();
  await drawn(page);
  return calls;
}
const step = (page) => page.getByTestId('decision-step');
const crit = (page, i) => page.locator('.bl-crit').nth(i);
const levels = (page) => page.locator('.bl-levels:not([hidden]) [role="radio"]');
const go = async (page, k) => { await page.getByTestId('xd-go').click(); await page.getByTestId(`decision-${k}`).click(); };
const rateAll = async (page) => { for (let i = 0; i < RUBRIC.length; i++) { await expect(crit(page, i)).toHaveAttribute('aria-expanded', 'true'); await levels(page).nth(2).click(); } await expect(step(page)).toHaveText('هذا قرارك'); };
const y = (page) => page.evaluate(() => Math.round(window.scrollY));
const sent = (calls) => calls.filter((c) => c.action === 'xp.capstone-review');
const checks = async (page, root) => {
  await page.addScriptTag({ path: AXE });
  await expect.poll(() => page.evaluate(async (at) => (await window.axe.run({ include: [at], exclude: ['iframe'] }, { iframes: false, runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`), root)).toEqual([]);
  await expect.poll(() => page.locator(root).evaluate((el) => [...el.querySelectorAll('button, textarea, summary, label:has(input[type="checkbox"])')].filter((x) => x.offsetParent && x.getBoundingClientRect().height < 44).map((x) => x.textContent))).toEqual([]);
  await expect.poll(() => page.locator(root).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
};

for (const dark of [false, true]) test(`الاعتماد: سؤال ثم معيار بعد معيار ثم القرار، والرأي الآلي بعدها وحده (${dark ? 'داكن' : 'فاتح'})`, async ({ page }) => {
  const calls = await open(page, { dark });
  await expect(page.getByTestId('xd-go')).toBeInViewport();
  await expect(page.getByRole('tablist')).toHaveCount(0);
  await checks(page, '.page.xd');
  await page.getByTestId('xd-go').click();
  await expect(step(page)).toHaveText('ما قرارك؟');
  await expect(step(page)).toBeFocused();
  await expect(page.getByTestId('decision-return')).toContainText('الجولة 1 من 2');
  await checks(page, '.xd-sheet');
  await page.getByTestId('decision-accept').click();
  await expect(step(page)).toHaveText('قيّم المعايير');
  await expect(step(page)).toBeFocused();
  await expect(page.locator('.bl-levels:not([hidden])')).toHaveCount(1);
  await expect(page.getByTestId('crit-lacks')).toContainText('البدائل المقارنة');
  await expect(page.getByTestId('ai-hint')).toBeVisible();
  for (const id of ['ai-panel', 'self-level', 'decision-send', 'review-note']) await expect(page.getByTestId(id)).toHaveCount(0);
  await checks(page, '.xd-sheet');
  // ملاحظة على المعيار الأول قبل تقييمه تبقى بعد طيّه
  await page.getByTestId('crit-note-add').click();
  await expect(page.getByTestId('crit-note')).toBeFocused();
  await page.getByTestId('crit-note').fill('اربطه بهدف الجهة');
  await rateAll(page);
  await expect(page.locator('.bl-levels:not([hidden])')).toHaveCount(0);
  await expect(crit(page, 0)).toContainText('متقن');
  await expect(step(page)).toBeInViewport();
  // اختلاف بمستويين: سطر الرأي الآلي مفتوح، والإرسال ينتظر سببه
  await expect(page.getByTestId('ai-panel')).toBeVisible();
  await expect(page.getByTestId('decision-send')).toBeDisabled();
  await expect(page.getByTestId('accept-next')).toHaveCount(0);
  await page.getByTestId('ai-reason').pressSequentially('الجدول مكتمل بمسار حرج');
  await expect(page.getByTestId('ai-panel')).toBeVisible();
  await page.locator('[data-row="self"] > summary').click();
  await expect(page.getByTestId('self-level').first()).toContainText('متميز');
  await checks(page, '.xd-sheet');
  // تعديل تقييم من قائمته
  await crit(page, 2).click();
  await levels(page).nth(3).click();
  await expect(crit(page, 2)).toContainText('متميز');
  await expect(page.getByTestId('decision-send')).toBeEnabled();
  await page.getByTestId('decision-send').click();
  await page.getByTestId('confirm-dialog').getByRole('button', { name: 'قيّم واعتمد' }).click();
  await expect(page.getByTestId('undo-toast')).toBeInViewport();
  await checks(page, '.xd-sheet');
  await page.getByTestId('undo-now').click();
  await expect.poll(() => sent(calls).length).toBe(1);
  expect(sent(calls)[0]).toMatchObject({ participant_id: 'p1', decision: 'accept', scores: { ...Object.fromEntries(RUBRIC.map((r) => [r.key, 3])), [RUBRIC[2].key]: 4 }, notes: { [RUBRIC[0].key]: 'اربطه بهدف الجهة' }, ai_reasons: { [RUBRIC[1].key]: 'الجدول مكتمل بمسار حرج' } });
  await expect(page).toHaveURL(/\/x(\?|$)/);
});

test('من «صندوقك»: الوثيقة تبقى في موضعها، وزر الجهاز يعود إليها، والقرار كما تركه، وبعد الإرسال يعود إلى القائمة', async ({ page }) => {
  const calls = await open(page, { from: 'list' });
  await page.evaluate(() => window.scrollTo(0, 3000));
  await expect.poll(() => y(page)).toBe(3000);
  const tap = async (id) => { const b = await page.getByTestId(id).boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
  await tap('xd-go');
  await page.getByTestId('decision-accept').click();
  await levels(page).nth(1).click();
  await page.goBack();
  await expect(page.locator('.xd-sheet')).toBeHidden();
  await expect(page).toHaveURL(/\/x\/c\/p1/);
  await expect.poll(() => y(page)).toBe(3000);
  await expect(page.getByTestId('xd-go')).toBeFocused();
  await expect(page.getByTestId('xd-go')).toHaveText('عد إلى القرار');
  await tap('xd-go');
  await expect(crit(page, 0)).toContainText('مقبول');
  await expect(crit(page, 1)).toHaveAttribute('aria-expanded', 'true');
  await page.getByTestId('xd-back-doc').click();
  await expect.poll(() => y(page)).toBe(3000);
  // الإعادة: زر الإرسال بعد الملاحظة، ثم رجوع واحد إلى القائمة لا إلى الوثيقة
  await tap('xd-go');
  await page.getByTestId('decision-change').click();
  await expect(step(page)).toBeFocused();
  await page.getByTestId('decision-return').click();
  await expect(page.getByTestId('decision-send')).toBeDisabled();
  await page.getByTestId('review-note').fill('أضف بدائل وقارنها بمعايير');
  await page.getByTestId('decision-send').click();
  await page.getByTestId('confirm-dialog').getByRole('button', { name: 'أعدها بملاحظتك' }).click();
  await page.getByTestId('undo-btn').click();
  await expect(page.getByTestId('undo-toast')).toHaveCount(0);
  await expect.poll(() => sent(calls).length).toBe(0);
  await page.getByTestId('decision-send').click();
  await page.getByTestId('confirm-dialog').getByRole('button', { name: 'أعدها بملاحظتك' }).click();
  await page.getByTestId('undo-now').click();
  await expect(page).toHaveURL(/\/x(\?|$)/);
  await expect(page.getByTestId('xp-open-decide')).toHaveCount(1);
  expect(sent(calls)[0]).toMatchObject({ decision: 'return', note: 'أضف بدائل وقارنها بمعايير' });
  await expect.poll(() => page.evaluate(() => [document.querySelectorAll('[inert]').length, document.body.className.includes('xp-sheet-open')])).toEqual([0, false]);
});

test('«قرر ثم التالي» يفتح الوثيقة التالية من أولها، والرجوع منها إلى القائمة', async ({ page }) => {
  await open(page, { from: 'list' });
  await go(page, 'return');
  await expect(page.getByTestId('return-next')).toHaveCount(0);
  await page.getByTestId('review-note').fill('أضف بدائل وقارنها بمعايير');
  await page.getByTestId('return-next').click();
  await page.getByTestId('confirm-dialog').getByRole('button', { name: 'أعدها بملاحظتك' }).click();
  await page.getByTestId('undo-now').click();
  await expect(page.getByRole('heading', { level: 1, name: 'وثيقة مشارك 312' })).toBeVisible();
  await expect(page.locator('.xd-sheet')).toBeHidden();
  await expect(page.getByTestId('xd-go')).toHaveText('انتقل إلى القرار');
  await page.goBack();
  await expect(page).toHaveURL(/\/x(\?|$)/);
});

test('«موضعه في الوثيقة» يقفز إلى الفصل، والعودة إلى المعيار نفسه وموضعه', async ({ page }) => {
  await open(page);
  await go(page, 'accept');
  for (let i = 0; i < 4; i++) await levels(page).nth(2).click();
  const at = () => page.locator('.xd-sheet').evaluate((el) => Math.round(el.scrollTop));
  await page.getByTestId('crit-place').scrollIntoViewIfNeeded();
  const was = await at();
  await page.getByTestId('crit-place').click();
  await expect(page.locator('.xd-sheet')).toBeHidden();
  await expect.poll(() => y(page)).toBeGreaterThan(800);
  await page.getByTestId('xd-go').click();
  await expect(crit(page, 4)).toHaveAttribute('aria-expanded', 'true');
  await expect.poll(at).toBe(was);
});

test('طلب التعديل: فصول وموعد وسبب، بلا بطاقات، ويُرسل بنطاقه', async ({ page }) => {
  const calls = await open(page);
  await go(page, 'request');
  await checks(page, '.xd-sheet');
  await page.locator('.dz-checks label').first().click();
  await page.getByTestId('review-note').fill('حدّث خط الأساس قبل الاعتماد');
  await page.locator('[data-row="crit-notes"] > summary').click();
  await page.locator(`[data-row="crit-${RUBRIC[1].key}"] > summary`).click();
  await page.locator(`[data-row="crit-${RUBRIC[1].key}"]`).getByTestId('crit-note').fill('أضف المسار الحرج');
  await checks(page, '.xd-sheet');
  await page.getByTestId('send-request').click();
  await page.getByTestId('confirm-dialog').getByRole('button', { name: 'أرسل طلب التعديل' }).click();
  await page.getByTestId('undo-now').click();
  await expect.poll(() => sent(calls).length).toBe(1);
  expect(sent(calls)[0]).toMatchObject({ decision: 'request', note: 'حدّث خط الأساس قبل الاعتماد', notes: { [RUBRIC[1].key]: 'أضف المسار الحرج' } });
});

test('تدوير الهاتف والتحديث لا يضيعان ما قُيّم، وتعذّر الحفظ يُقال في الصفحة نفسها', async ({ page }) => {
  await open(page, { slow: { 'xp.capstone-review': async () => ({ success: false, code: 'nope', message: 'تعذّر الحفظ الآن' }) } });
  await go(page, 'accept');
  await levels(page).nth(3).click();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByRole('tab', { name: 'القرار' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('review-rubric').locator('[aria-checked="true"]')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => document.querySelectorAll('[inert]').length)).toBe(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(crit(page, 0)).toContainText('متميز');
  await page.getByTestId('decision-change').click();
  await page.getByTestId('decision-return').click();
  await page.getByTestId('review-note').fill('ملاحظة قبل التحديث');
  // المسودة في هذه النافذة وحدها، كما في الحاسوب
  await expect.poll(() => page.evaluate(() => Object.values(sessionStorage).some((v) => v.includes('ملاحظة قبل التحديث')))).toBe(true);
  await page.reload();
  await drawn(page);
  await page.getByTestId('xd-go').click();
  await expect(page.getByTestId('draft-restored')).toBeVisible();
  await expect(page.getByTestId('review-note')).toHaveValue('ملاحظة قبل التحديث');
  await page.getByTestId('decision-send').click();
  await page.getByTestId('confirm-dialog').getByRole('button', { name: 'أعدها بملاحظتك' }).click();
  await page.getByTestId('undo-now').click();
  await expect(page.locator('.xd-sheet').getByRole('alert')).toBeInViewport();
  await expect(page.getByTestId('review-note')).toHaveValue('ملاحظة قبل التحديث');
});

test('«المزيد» و«ما تغيّر»: ما كان في الترويسة يُفتح منه، وما ليس بانتظاره بلا زر قرار', async ({ page }) => {
  await open(page);
  await page.locator('[data-row="more"] > summary').click();
  for (const name of ['فحص ملء الشاشة', 'تحميل PDF', 'ملف المشارك']) await expect(page.locator('[data-row="more"]').getByRole('button', { name })).toBeVisible();
  await page.getByTestId('xd-open-changes').click();
  await expect(page.getByTestId('xd-changes')).toBeVisible();
  await expect(page.getByTestId('decision-phone')).toBeHidden();
  await checks(page, '.xd-sheet');
  await page.goBack();
  await expect(page.getByTestId('xd-changes')).toBeHidden();
  await page.locator('[data-row="more"]').getByRole('button', { name: 'التالي في قائمتك' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'وثيقة مشارك 312' })).toBeVisible();
});

test('وثيقة ليست بانتظار قراره: سطر يقول ذلك ولا زر', async ({ page }) => {
  await open(page, { doc: { doc: { ...DOC, meta: { ...DOC.meta, status: 'approved' } }, rubric: null } });
  await expect(page.getByTestId('xd-not-waiting')).toBeVisible();
  await expect(page.getByTestId('xd-go')).toHaveCount(0);
});

test('تحديث والقرار مفتوح من القائمة: لا مدخل ميت في السجل، والرجوع بعد الإرسال إلى القائمة', async ({ page }) => {
  await open(page, { from: 'list' });
  await go(page, 'return');
  await page.getByTestId('review-note').fill('أضف بدائل وقارنها بمعايير');
  await expect.poll(() => page.evaluate(() => Object.values(sessionStorage).some((v) => v.includes('أضف بدائل')))).toBe(true);
  await page.reload();
  await drawn(page);
  await expect(page.getByTestId('xd-go')).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!window.history.state?.xpSheet)).toBe(false);
  await page.getByTestId('xd-go').click();
  await page.getByTestId('decision-send').click();
  await page.getByTestId('confirm-dialog').getByRole('button', { name: 'أعدها بملاحظتك' }).click();
  await page.getByTestId('undo-now').click();
  await expect(page).toHaveURL(/\/x(\?|$)/);
  await expect(page.getByTestId('xp-open-decide')).toHaveCount(1);
});

test('أُكّد وأُغلقت صفحة القرار قبل انتهاء العدّ: سطر يقول إنه لم يُرسل بعد، وفشل الحفظ يفتحها على سببه', async ({ page }) => {
  await open(page, { slow: { 'xp.capstone-review': async () => ({ success: false, code: 'nope', message: 'تعذّر الحفظ الآن' }) } });
  await go(page, 'return');
  await page.getByTestId('review-note').fill('أضف بدائل وقارنها بمعايير');
  await page.getByTestId('decision-send').click();
  await page.getByTestId('confirm-dialog').getByRole('button', { name: 'أعدها بملاحظتك' }).click();
  await expect(page.getByTestId('undo-toast')).toBeVisible();
  await page.getByTestId('xd-back-doc').click();
  await expect(page.getByTestId('xd-sending')).toBeInViewport();
  await checks(page, '.page.xd');
  await expect(page.locator('.xd-sheet').getByRole('alert')).toBeInViewport({ timeout: 15000 });
  await expect(page.getByTestId('xd-sending')).toHaveCount(0);
  await expect(page.getByTestId('review-note')).toHaveValue('أضف بدائل وقارنها بمعايير');
});

test('تدوير الهاتف بعد التأكيد وقبل الإرسال: الرجوع بعده إلى القائمة لا إلى الوثيقة التي قُرّرت', async ({ page }) => {
  await open(page, { from: 'list' });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.getByRole('tab', { name: 'القرار' }).click();
  await page.getByRole('radio', { name: 'أعدها للتحسين' }).click();
  await page.getByTestId('review-note').fill('أضف بدائل وقارنها بمعايير');
  await page.getByTestId('decision-send').click();
  await page.getByTestId('confirm-dialog').getByRole('button', { name: 'أعدها بملاحظتك' }).click();
  await expect(page.getByTestId('undo-toast')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.xd-sheet')).toBeVisible();
  await page.getByTestId('undo-now').click();
  await expect(page).toHaveURL(/\/x(\?|$)/);
  await expect.poll(() => page.evaluate(() => document.querySelectorAll('[inert]').length)).toBe(0);
});

test('لوحة المفاتيح تصل إلى السطور المطوية بعد آخر زر، ثم تدور داخل الصفحة', async ({ page }) => {
  await open(page);
  await page.getByTestId('xd-go').click();
  await page.getByTestId('decision-request').focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('[data-row="gaps"] > summary')).toBeFocused();
  await page.getByTestId('xd-back-doc').focus();
  await page.keyboard.press('Shift+Tab');
  await expect.poll(() => page.evaluate(() => document.activeElement.tagName)).toBe('SUMMARY');
});

test('زر القرار في موضعه من أول ظهوره، فلا يقفز حين تُرسم الوثيقة', async ({ page }) => {
  await page.addInitScript(() => {
    window.goTops = new Set();
    const look = () => { const b = document.querySelector('[data-testid="xd-go"]'); if (b) window.goTops.add(Math.round(b.getBoundingClientRect().top)); requestAnimationFrame(look); };
    requestAnimationFrame(look);
  });
  await open(page);
  await expect.poll(() => page.evaluate(() => window.goTops.size)).toBe(1);
});
