// تدقيق الهاتف، الجولة 2 (2026-12-19) على عرض 390 بلمس: التلميح في المختبر يفتح صفه ويريه فوق الصينية، والرجوع داخل الأقسام
// (المرئيات، أداة المختبر، درج الاستشارة، رابط الرسائل) يعيد إلى ما قبله ولا يغادر، و«ينتظرك» يفتح شاشته، وتعذّر المرئيات بمخرج
// وإعادة محاولة، و«اسأل» ظاهر والمفاتيح مفتوحة (ارتفاع 450). الخلفية خادم المحاكاة.
import { test, expect } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';
import { boardCheck, hintFor, hintsView, publicSpec, validateLab } from '../supabase/functions/leaders-api/lab.js';
import { ITEMS } from '../scripts/lab/pm-map.mjs';
import { guardDesign } from './support/design-guard.js';
import { openRow } from './doc-rows.js';

guardDesign(test);

const APP = 'http://localhost:4304/';
const SHOTS = process.env.PHB_SHOTS;
test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };

async function open(page, { replies = () => undefined, path = '', patch = {} } = {}) {
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const own = replies(b);
    if (own) return route.fulfill({ json: own });
    const r = srv.reply(b);
    return route.fulfill({ json: b.action === 'me' ? { ...r, ...patch } : r });
  });
  await page.route(/cloudflareinsights|challenges\.cloudflare/, (r) => r.abort());
  await page.addInitScript(() => { for (const [k, v] of Object.entries({ mi_leaders_session: 'tok-phone-round2-00000000000000', mi_leaders_welcome_seen: 'true', mi_leaders_next_seen: 'true' })) localStorage.setItem(k, v); });
  await page.goto(APP + path);
  return calls;
}

// ── المختبر ──
const SPEC = validateLab(ITEMS[0].spec);
const MAP = SPEC.steps.findIndex((s) => s.id === 'map');
const ITEM = { id: 'L-pm', kind: 'tool', dimension: 'milestone', title: ITEMS[0].title_ar, summary: ITEMS[0].summary_ar, minutes: 25, points: 60, min_level: 'beginner', chapter_key: 'ch1', progress: { best: null, open: null, attempts: 0, first: null, last_at: null } };
function labReplies(level, state = { hints: {}, checks: 0 }) {
  return (b) => {
    if (b.action === 'lab.list') return { success: true, items: [ITEM], points: { total: 0, rank: { title: 'مستكشف', next: null } } };
    if (b.action === 'lab.start') return { success: true, item: { ...ITEM, level }, spec: publicSpec(SPEC, (x) => x, level),
      attempt: { id: 'att1', meters: {}, path: [0], results: { 0: { score: 1 } }, answers: {}, current: MAP, done: false, draft: null, hints: hintsView(SPEC.steps[MAP], state.hints), checks_used: 0 } };
    if (b.action === 'lab.draft') return { success: true, saved: true, at: new Date().toISOString() };
    if (b.action === 'lab.hint') { state.hints[b.card] = Math.min(4, (state.hints[b.card] || 0) + 1); return { success: true, hint: hintFor(SPEC.steps[MAP], b.card, state.hints[b.card]), hint_count: 1 }; }
    if (b.action === 'lab.check') return state.failCheck ? { success: false, message: '' } : { success: true, ...boardCheck(SPEC.steps[MAP], b.answer, level, b.card || null) };
    return undefined;
  };
}
async function openLab(page, level, state) {
  await open(page, { replies: labReplies(level, state) });
  await page.locator('[data-tour="nav-lab"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: /خريطة عمليات إدارة المشاريع/ }).click();
  await expect(page.getByRole('grid', { name: 'الخريطة' })).toBeVisible();
}

test('المختبر: التلميح الثاني يفتح الصف المضاء ويريه فوق الصينية، ويُخفى سؤاله، والحبة العائمة مخفية', async ({ page }) => {
  await openLab(page, 'advanced');
  await expect(page.locator('[data-consult="fab"]')).toBeHidden();
  const card = page.getByRole('group', { name: /البطاقات المتبقية/ }).locator('[data-card="p8-3"]');
  const h = await card.boundingBox();
  expect(h.height).toBeGreaterThanOrEqual(44);
  await card.click();
  const btn = page.locator('.lb-hintbtn');
  await btn.click();
  await expect(page.locator('.lb-hintq')).toBeVisible();
  await btn.click();
  const head = page.locator('.lb-rowhead.hint');
  await expect(head).toHaveText(/إدارة جودة المشروع/);
  await expect(page.locator('.lb-row.open .lb-rowhead.hint')).toHaveCount(1);
  await expect(page.locator('.lb-hintq')).toHaveCount(0);
  const cell = page.locator('.lb-cell.hint').first();
  await expect(cell).toBeVisible();
  await page.waitForTimeout(600);
  // فوق الصينية الثابتة لا تحتها
  const [c, t] = [await cell.boundingBox(), await page.locator('.lb-trayzone').boundingBox()];
  expect(c.y + c.height).toBeLessThanOrEqual(t.y + 1);
  expect(c.y).toBeGreaterThanOrEqual(0);
  await shot(page, 'lab-hint');
});

test('المختبر: تعذّر الفحص الفوري للبطاقة يظهر رسالة', async ({ page }) => {
  await openLab(page, 'beginner', { hints: {}, checks: 0, failCheck: true });
  await page.getByRole('group', { name: /البطاقات المتبقية/ }).locator('[data-card="p8-2"]').click();
  await page.getByRole('gridcell').locator('visible=true').first().click();
  await expect(page.locator('.lb-save.err[role="alert"]')).toHaveText('تعذّر فحص البطاقة الآن، ستُفحص عند الإرسال.');
});

test('المختبر: الرجوع من الأداة يعيد إلى قائمة الأدوات، والتقدم يعيدها', async ({ page }) => {
  await openLab(page, 'advanced');
  await page.goBack();
  await expect(page.getByRole('grid', { name: 'الخريطة' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /خريطة عمليات إدارة المشاريع/ })).toBeVisible();
  await page.goForward();
  await expect(page.getByRole('grid', { name: 'الخريطة' })).toBeVisible();
  await page.goBack();
  await page.goBack();
  await expect(page.getByTestId('next-bar')).toBeVisible();
});

// ── المرئيات ──
const COLS = ['الرمز', 'النشاط أو الحزمة', 'البداية', 'النهاية', 'يعتمد على'];
const DOC = {
  meta: { ref: 'MI-CP-0042', version: 1, status: 'draft', status_title: 'قيد البناء', initiative: 'موعد أول أقرب', scope_title: 'مشروع', readiness: 60, participant: { name: 'سارة' } },
  summary: '', cost: null, checks: [], review: null, sponsor: null, rubric: [],
  sections: [{ key: 'schedule', title: 'الجدول الزمني والمسار الحرج', dimension: 'milestone', fields: [{ key: 'activities', label: 'الأنشطة', type: 'table', columns: COLS, value: [['A1', 'تحليل البيانات', '2026-02-01', '2026-02-19', ''], ['A2', 'تصميم الحل', '2026-02-20', '2026-03-20', 'A1']] }] }],
};
function capReplies(state) {
  return (b) => {
    if (b.action === 'capstone.get') return { success: true, initiative: 'موعد أول أقرب', scope: 'project', scope_title: 'مشروع', level: 'intermediate', track: null,
      capstone: { status: 'draft', status_title: 'قيد البناء', summary: '' },
      sections: [{ id: 'm-s', key: 'schedule', title: 'الجدول الزمني والمسار الحرج', icon: '◆', dimension: 'milestone', complete: true, missing: 0 }],
      checks: [], readiness: 60, ready_min: 80, card: { state: 'approved', sla: 'x' }, can_submit: false, blocker: 'x', rubric: [], examples: { doc: false } };
    if (b.action === 'capstone.doc') { state.docs = (state.docs || 0) + 1; return state.docs <= (state.fail || 0) ? { success: false, message: 'تعذّر تحميل الوثيقة الآن.' } : { success: true, doc: DOC }; }
    return undefined;
  };
}
const toCapstone = (page) => page.locator('[data-tour="nav-capstone"]').locator('visible=true').first().click();

test('المرئيات: الرجوع يعيد إلى الوثيقة لا إلى الرحلة، وإرشاد اللمس، وزر الفصل مرة وبلا تبويب وحيد', async ({ page }) => {
  await open(page, { replies: capReplies({}) });
  await toCapstone(page);
  await openRow(page, 'more');
  await page.getByRole('button', { name: 'افتح اللوحة' }).click();
  await expect(page.getByText('المس أي عنصر لتفتح فصله.')).toBeVisible();
  await expect(page.locator('.viz-page')).toBeVisible();
  await shot(page, 'visuals');
  await page.goBack();
  await expect(page.locator('.viz-page')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'افتح اللوحة' })).toBeVisible();
  await page.goForward();
  await expect(page.locator('.viz-page')).toBeVisible();
});

test('المرئيات: تعذّر الوثيقة يعرض رجوعًا وإعادة محاولة تعمل', async ({ page }) => {
  await open(page, { replies: capReplies({ fail: 1 }) });
  await toCapstone(page);
  await openRow(page, 'more');
  await page.getByRole('button', { name: 'افتح اللوحة' }).click();
  await expect(page.getByRole('button', { name: '→ وثيقة مبادرتك' })).toBeVisible();
  await page.getByRole('button', { name: /حاول|أعد المحاولة/ }).first().click();
  await expect(page.locator('.viz-stats')).toBeVisible();
  // الرسم يُمرَّر داخله ولا يوسّع الصفحة
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

// ── الرسائل ──
const WAIT = { id: 'n1', category: 'journey', title: 'أكمل بطاقة مبادرتك', excerpt: 'بقي حقلان', emailed: true, read_at: null, created_at: new Date().toISOString(), ref: 'capstone:card', action_until: new Date(Date.now() + 3 * 864e5).toISOString(), resolved_at: null };
const msgReplies = (b) => (b.action === 'me.messages' ? { success: true, items: [WAIT], unread: 1, muted: [], categories: [] } : undefined);

test('الرسائل: رابط البريد يبقى في السجل فالرجوع يعيد إليها، و«ينتظرك» يفتح شاشته', async ({ page }) => {
  await open(page, { replies: msgReplies, path: '?tab=messages' });
  await expect(page.getByRole('heading', { level: 1, name: 'الرسائل' })).toBeVisible();
  await shot(page, 'messages-waiting');
  await page.getByRole('button', { name: 'رجوع إلى رحلتي' }).click();
  await expect(page.getByTestId('next-bar')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'الرسائل' })).toBeVisible();
  await page.getByTestId('msg-wait').getByRole('link', { name: 'افتحه: أكمل بطاقة مبادرتك' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'الرسائل' })).toHaveCount(0);
  await expect(page.locator('[data-tour="nav-capstone"]').locator('visible=true').first()).toHaveAttribute('aria-current', 'page');
});

test('الرسائل: التعذّر فيه رجوع إلى الرحلة', async ({ page }) => {
  await open(page, { replies: (b) => (b.action === 'me.messages' ? { success: false, message: 'تعذّر تحميل الرسائل' } : undefined), path: '?tab=messages' });
  await page.getByRole('button', { name: 'رجوع إلى رحلتي' }).click();
  await expect(page.getByTestId('next-bar')).toBeVisible();
});

// ── درج الاستشارة والمفاتيح ──
test('درج الاستشارة: الرجوع يغلقه ولا يتنقل بالصفحة التي تحته، والتقدم يعيده', async ({ page }) => {
  await open(page);
  await page.locator('.stp [data-consult-entry="journey"]').click();
  const drawer = page.locator('[data-consult="drawer"]');
  await expect(drawer).toBeVisible();
  await page.goBack();
  await expect(drawer).toBeHidden();
  await expect(page.getByTestId('next-bar')).toBeVisible();
  await page.goForward();
  await expect(drawer).toBeVisible();
  await drawer.locator('.cs-x').click();
  await expect(drawer).toBeHidden();
  await expect(page.getByTestId('next-bar')).toBeVisible();
});

test('المفاتيح مفتوحة (ارتفاع 450): «اسأل» في المساعد ظاهر عند التركيز على السؤال', async ({ page }) => {
  await open(page, {
    patch: { guidance: { ai: true } },
    replies: (b) => (b.action === 'guide.state' ? { success: true, gate: { ok: true, reason: null }, left: { day: 8, month: 30 }, limits: { day: 8, month: 30 }, retention_days: 90, messages: [] } : undefined),
  });
  await page.setViewportSize({ width: 390, height: 450 });
  await page.locator('.stp [data-consult-entry="journey"]').click();
  const drawer = page.locator('[data-consult="drawer"]');
  await drawer.locator('[data-path="ai"]').click();
  const box = drawer.locator('.gd-ask textarea');
  await box.focus();
  await page.waitForTimeout(500);
  await expect(drawer.locator('.gd-ask').getByRole('button', { name: /اسأل|يفكر/ })).toBeInViewport();
  await page.locator('.cs-x').click();
  await page.setViewportSize({ width: 390, height: 844 });
});

// ── كاتون ──
const KATON = {
  success: true,
  points: { right: { 1: 1, 2: 2, 3: 3 }, wrong: { 1: 0, 2: -2, 3: -6 } },
  summary: { judged: 4, wrong: 1, total: 5, accuracy: 75, calibration: 81, overconfidence: 3, abstention: 0,
    stances: { families: { curiosity: 50, initiative: 25, openness: 25 } }, curve: { 1: { expected: 58, n: 1, accuracy: 100 }, 2: { expected: 74, n: 2, accuracy: 50 }, 3: { expected: 90, n: 1, accuracy: 100 } } },
  topics: [{ id: 't1', title_ar: 'قياس الأثر', answered: 1, total: 2, revealed: false, layers: {},
    sentences: [{ id: 's1', question: 'why', text_ar: 'المؤشر الواحد يكفي دائمًا للحكم على النتيجة.', mine: null }, { id: 's2', question: 'how', text_ar: 'خط الأساس يُقاس قبل الإطلاق.', mine: null }] }],
};
test('كاتون: ملخص بنص واضح وعلامة نسبة واحدة، وشرائح الموقف هدف لمس 44px', async ({ page }) => {
  await open(page, { path: '?tab=katon', patch: { features: { hall: true, katon: true, f360: true } }, replies: (b) => (b.action === 'katon.mine' ? KATON : undefined) });
  await expect(page.getByRole('heading', { name: 'دقة التحليل والمعايرة' })).toBeVisible();
  const sum = page.locator('.kt-sum');
  await expect(sum).toContainText('الدقة: أصبت في 3 من 4 أحكام');
  await expect(sum).toContainText('المعايرة: تطابق ثقتك مع صوابك');
  await expect(page.locator('main')).not.toContainText('٪');
  await shot(page, 'katon');
  await page.getByRole('button', { name: /قياس الأثر/ }).click();
  // الموقف بعد الحكم (سؤال بعد سؤال)، وكل خيار فيه هدف لمس
  const chips = page.getByRole('group', { name: 'موقفك من الجملة' }).locator('.opt[aria-pressed]');
  await expect(chips).toHaveCount(0);
  await page.getByRole('radio', { name: 'خاطئة' }).tap();
  await expect(chips).toHaveCount(6);
  for (const chip of await chips.all()) {
    await expect(chip).toBeVisible();
    expect((await chip.boundingBox()).height).toBeGreaterThanOrEqual(44);
  }
});
