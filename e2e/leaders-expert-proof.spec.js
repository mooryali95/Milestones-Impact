// قراءة إثبات المستوى عند الخبير (/x/l/<مشارك>): على الهاتف إطار واحد في كل مرة بحال كل إطار تحت اسمه، وعلى الحاسوب الأطر كلها
// كما كانت. الخلفية مُحاكاة، ونتيجة القياس لا تصل إلا بعد قراءة الأطر كلها كما يفعل الخادم.
import { test, expect } from '@playwright/test';
import { guardDesign } from './support/design-guard.js';
import { PROOF_RUBRIC, PROOF_ASKS } from '../supabase/functions/leaders-api/level-proof.js';

guardDesign(test);
test.use({ serviceWorkers: 'block', timezoneId: 'Asia/Riyadh', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 390, height: 844 }, hasTouch: true });

const AXE = require.resolve('axe-core/axe.min.js');
const DIMS = ['milestone', 'impact', 'leadership'];
const SAID = {
  milestone: 'قسمت المشروع إلى أربع مراحل، ولكل مرحلة مخرج يوقّع عليه صاحب الخدمة. حين تأخر الربط مع النظام المالي أسبوعين قدّمت مرحلة التدريب عليه وأبلغت الراعي بالأثر على الموعد النهائي.',
  impact: 'قست زمن إغلاق الطلب قبل الإطلاق بشهر وبعده بشهرين من بيانات النظام نفسه، واستبعدت الطلبات التي أُغلقت بلا تنفيذ لأنها كانت تخفض المتوسط.',
  leadership: 'رفض مشرف الفريق النموذج الجديد في الأسبوع الأول، فطلبت منه أن يختار ثلاث حالات يراها لا تناسبه وراجعناها معًا وعدّلنا حقلين.',
};
async function open(page, patch = {}) {
  const rows = DIMS.map((dimension, i) => ({ id: `d${i + 1}`, dimension, status: 'submitted', variant: 'own', ask: PROOF_ASKS[dimension].own, answer: SAID[dimension], rubric: PROOF_RUBRIC[dimension], ...patch[dimension] }));
  const calls = [];
  const view = () => ({ success: true, participant: { id: 'p1', full_name: 'هند المطيري' }, initiative_title: 'رقمنة خدمات المستفيدين', talk_ask: 'ما أصعب قرار اتخذته في مبادرتك، ولماذا؟', dims: rows });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'xp.proof') return route.fulfill({ json: view() });
    if (b.action === 'xp.proof-read') {
      Object.assign(rows.find((r) => r.id === b.id), { status: 'saved', read_level: b.level, read_note: b.note });
      if (!rows.some((r) => r.status === 'submitted')) for (const r of rows) if (r.status === 'saved') Object.assign(r, { status: 'confirmed', exam_level: r.read_level, final_level: r.read_level });
      return route.fulfill({ json: view() });
    }
    if (b.action === 'xp.dashboard') return route.fulfill({ json: { success: true, expert: { full_name: 'د. سارة الحربي', roles: ['advisor'], dimensions: [], levels: [] }, stats: {}, rating: { count: 0, min: 5 }, criteria: {}, advisor_cohorts: [], assignments: [], requests: [], sessions: [], queue: { items: [], by_key: {}, by_type: {}, total: 0, stuck: [], idle: [], per: {}, participants_waiting: 0 } } });
    return route.fulfill({ json: { success: true, items: [] } });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  await page.goto('http://localhost:4304/x/l/p1');
  await expect(page.getByTestId('proof-card-milestone')).toBeAttached();
  return calls;
}
const card = (page, d) => page.getByTestId(`proof-card-${d}`);
const tab = (page, name) => page.getByRole('tab', { name });
/** التبويب المختار ظاهر كله تحت الترويسة لا خلفها */
const clear = (page) => page.evaluate(() => document.querySelector('[role="tab"][aria-selected="true"]').getBoundingClientRect().top >= document.querySelector('.topbar').getBoundingClientRect().bottom - 0.5);
const overflow = (page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
const axe = async (page) => {
  await page.addScriptTag({ path: AXE });
  await expect.poll(() => page.evaluate(async () => (await window.axe.run('[data-testid="xp-proof-page"]', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`))).toEqual([]);
};

test('الهاتف: إطار واحد ظاهر، والحفظ يفتح طريق التالي حتى لا يبقى ما ينتظره', async ({ page }) => {
  const calls = await open(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('هند المطيري');
  await expect(card(page, 'milestone')).toBeVisible();
  for (const d of ['impact', 'leadership']) await expect(card(page, d)).toBeHidden();
  await expect(tab(page, 'المشروعات')).toHaveAttribute('aria-selected', 'true');
  await expect(tab(page, 'الأثر')).toContainText('ينتظر قراءتك');
  await expect(page.getByText('تظهر نتيجة قياسه بعد قراءة الأطر كلها.').filter({ visible: true })).toHaveCount(1);
  await overflow(page); await axe(page);
  // ما يُضغط لا يقل عن 44
  await expect.poll(() => page.getByTestId('xp-proof-page').evaluate((el) => [...el.querySelectorAll('button, textarea, label:has(input)')].filter((x) => x.offsetParent && x.getBoundingClientRect().height < 44).map((x) => x.textContent))).toEqual([]);
  // الحفظ بلا اختيار يُقال بجانب الزر ولا يُرسل شيء
  await card(page, 'milestone').getByRole('button', { name: 'احفظ القراءة' }).click();
  await expect(card(page, 'milestone').getByRole('alert')).toBeInViewport();
  for (const [d, name, then] of [['milestone', 'المشروعات', 'افتح تحويل المشروع إلى أثر'], ['impact', 'الأثر', 'افتح تمكين القائد'], ['leadership', 'القيادة', null]]) {
    await card(page, d).locator('label', { hasText: PROOF_RUBRIC[d].intermediate }).click();
    await card(page, d).getByRole('button', { name: 'احفظ القراءة' }).click();
    await expect(tab(page, name)).not.toContainText('ينتظر');
    if (!then) break;
    // تبويبه لا يختفي تحت الترويسة بعد الحفظ، والزر التالي أمامه
    await expect.poll(() => clear(page)).toBe(true);
    await expect(page.getByTestId('proof-next')).toHaveText(then);
    await expect(page.getByTestId('proof-next')).toBeInViewport();
    await expect(tab(page, name)).toBeInViewport({ ratio: 1 });
    await page.getByTestId('proof-next').click();
    await expect(page.locator('[role="tab"][aria-selected="true"]')).toBeFocused();
    await expect.poll(() => clear(page)).toBe(true);
  }
  await expect(page.getByTestId('proof-none')).toBeVisible();
  await expect(card(page, 'leadership')).toContainText('مستوى القياس');
  expect(calls.filter((c) => c.action === 'xp.proof-read').map((c) => [c.id, c.level])).toEqual([['d1', 'intermediate'], ['d2', 'intermediate'], ['d3', 'intermediate']]);
  await axe(page);
});

test('الهاتف: مسودة إطار تبقى مع التبويب بلوحة المفاتيح ومع تدوير الجهاز، والأطر كلها ظاهرة على الحاسوب', async ({ page }) => {
  await open(page, { impact: { status: 'saved', read_level: 'beginner' }, leadership: { status: 'open', answer: null } });
  await card(page, 'milestone').locator('label', { hasText: PROOF_RUBRIC.milestone.advanced }).click();
  await card(page, 'milestone').locator('textarea').fill('خطة بمخرجات واضحة');
  await tab(page, 'المشروعات').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(tab(page, 'الأثر')).toBeFocused();
  await expect(card(page, 'impact')).toContainText('حُفظت قراءتك');
  await expect(page.getByTestId('proof-next')).toHaveText('افتح إدارة المشروعات');
  await expect(card(page, 'milestone')).toBeHidden();
  await axe(page); await overflow(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.getByRole('tab')).toHaveCount(0);
  for (const d of DIMS) await expect(card(page, d)).toBeVisible();
  await expect(card(page, 'milestone').locator('textarea')).toHaveValue('خطة بمخرجات واضحة');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(tab(page, 'الأثر')).toHaveAttribute('aria-selected', 'true');
  await tab(page, 'المشروعات').click();
  await expect(card(page, 'milestone').locator('textarea')).toHaveValue('خطة بمخرجات واضحة');
});

test('الهاتف في الوضع الداكن: التباين يكفي في القراءة وبعد الحفظ وفي الحديث وفي الخطأ', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('mi_leaders_xp_theme', 'dark'));
  const read = { read_level: 'intermediate', exam_level: 'intermediate', final_level: 'intermediate', status: 'confirmed' };
  await open(page, { milestone: { status: 'talk', talk_reason: 'below', read_level: 'beginner', exam_level: 'advanced', provisional_level: 'intermediate' }, impact: read, leadership: { ...read, objection: 'أرى أن مستواي أعلى', objected_at: '2026-12-22T10:00:00Z' } });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await card(page, 'milestone').getByRole('button', { name: 'احفظ نتيجة الحديث' }).click();
  await expect(card(page, 'milestone').getByRole('alert')).toBeVisible();
  await axe(page);
  for (const [name, d] of [['الأثر', 'impact'], ['القيادة', 'leadership']]) { await tab(page, name).click(); await expect(card(page, d)).toBeVisible(); await axe(page); }
});

test('قراءة بدأت ولم تُحفظ: زر الجهاز والرسائل والمكتبة تسأل أولًا، و«ابقَ» يبقيها كما هي', async ({ page }) => {
  await open(page);
  // من داخل اللوحة: قبل صفحة القراءة مدخل
  await page.evaluate(() => { history.replaceState(null, '', '/x'); history.pushState({ xpFromList: true }, '', '/x/l/p1'); });
  const note = card(page, 'milestone').getByRole('textbox');
  await note.fill('ذكر المراحل ومخرج كل مرحلة');
  const ask = page.getByTestId('confirm-dialog');
  for (const leave of [() => page.goBack(), () => page.locator('.xp-msgs-btn').evaluate((b) => b.click()), () => page.getByRole('button', { name: 'المكتبة', includeHidden: true }).evaluate((b) => b.click())]) {
    await leave();
    await expect(ask).toContainText('قراءة لم تُحفظ');
    await expect(page).toHaveURL(/\/x\/l\/p1/);
    await ask.getByRole('button', { name: 'ابقَ' }).click();
    await expect(ask).toHaveCount(0);
    await expect(note).toHaveValue('ذكر المراحل ومخرج كل مرحلة');
    await expect(page).toHaveURL(/\/x\/l\/p1$/);
  }
  // رجوع ثانٍ والسؤال مفتوح: يبقى
  await page.goBack(); await expect(ask).toBeVisible();
  await page.goBack(); await expect(ask).toHaveCount(0);
  await expect(note).toHaveValue('ذكر المراحل ومخرج كل مرحلة');
  await page.goBack();
  await ask.getByRole('button', { name: 'اخرج بلا حفظ' }).click();
  await expect(page).toHaveURL(/\/x$/);
  await expect(page.getByTestId('xp-proof-page')).toHaveCount(0);
});

test('تحديث تعذّر بعد «سبقك غيرك»: ما كُتب في الإطارات يبقى، والسبب بجوار زره', async ({ page }) => {
  await open(page);
  let down = false;
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const a = JSON.parse(route.request().postData() || '{}').action;
    if (a === 'xp.proof-read') return route.fulfill({ json: { success: false, code: 'stale', message: 'تغيّرت الحال منذ فتحتها.' } });
    if (a === 'xp.proof' && down) return route.fulfill({ json: { success: false, message: 'تعذّر التحميل الآن.' } });
    return route.fallback();
  });
  const at = card(page, 'milestone');
  await at.getByRole('textbox').fill('ذكر المراحل ومخرج كل مرحلة');
  await at.locator('label', { hasText: PROOF_RUBRIC.milestone.intermediate }).click();
  await at.getByRole('button', { name: 'احفظ القراءة' }).click();
  down = true;
  await at.getByRole('button', { name: 'حدّث' }).click();
  await expect(at.getByRole('alert')).toContainText('تعذّر التحميل الآن.');
  await expect(at.getByRole('textbox')).toHaveValue('ذكر المراحل ومخرج كل مرحلة');
  down = false;
  await at.getByRole('button', { name: 'حدّث' }).click();
  await expect(at.getByRole('textbox')).toHaveValue('ذكر المراحل ومخرج كل مرحلة');
});

test('التراجع عن «خروج» بعد «اخرج بلا حفظ» يعيد السؤال عن القراءة عند أي مغادرة بعده', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('mi_leaders_session', 'y'.repeat(40)));
  await open(page);
  const note = card(page, 'milestone').getByRole('textbox');
  await note.fill('ذكر المراحل ومخرج كل مرحلة');
  await page.locator('.xpp-head-btn.logout').evaluate((b) => b.click());
  await page.getByTestId('confirm-dialog').getByRole('button', { name: 'اخرج بلا حفظ' }).click();
  await page.keyboard.press('Escape');
  await expect(note).toHaveValue('ذكر المراحل ومخرج كل مرحلة');
  await page.locator('.xp-msgs-btn').evaluate((b) => b.click());
  await expect(page.getByTestId('confirm-dialog')).toContainText('قراءة لم تُحفظ');
});

test('جهاز بطيء ورجوع فور أول ضغطة: السؤال يسبق الخروج، فلا تضيع القراءة', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { history.replaceState(null, '', '/x'); history.pushState({ xpFromList: true }, '', '/x/l/p1'); });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 20 });
  await card(page, 'milestone').locator('input[type="radio"]').first().evaluate((el) => { el.click(); history.back(); });
  await expect(page.getByTestId('confirm-dialog')).toContainText('قراءة لم تُحفظ', { timeout: 20000 });
  await expect(page).toHaveURL(/\/x\/l\/p1/);
});
