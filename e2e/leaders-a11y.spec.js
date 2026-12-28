// الجاهزية (أ7): إتاحة تطبيق المشارك. axe (WCAG 2.0/2.1 A وAA) على الشاشات الخمس: الدخول، الرحلة، القياس، المقيّم، 360،
// بعرض الهاتف (390) والمكتب (1280). يفشل على كل مخالفة خطورتها serious أو critical. ووسما theme-color وcolor-scheme
// يطابقان الوضع الفاتح الفعلي. الخلفية خادم المحاكاة نفسه (shared/video/mock-server.js).
import { test, expect } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';

const AXE = require.resolve('axe-core/axe.min.js');
const APP = 'http://localhost:4304/';
const LIKERT = ['نادرًا أو أبدًا', 'في أقل من نصف المرات', 'في نحو نصف المرات', 'في أغلب المرات', 'في كل المرات تقريبًا'].map((label, k) => ({ k, label }));
const SETTINGS = { min_group: 3, min_others: 3, caps: { manager: 1, peer: 6, report: 6, stakeholder: 3 }, window_days: 14, round_gap_days: 90, scale_labels: LIKERT.map((o) => o.label) };
const GROUPS = { manager: 'المدير المباشر', peer: 'الزملاء', report: 'أعضاء الفريق', stakeholder: 'أصحاب المصلحة' };
const f360 = { success: true, enabled: true, ready: true, settings: SETTINGS, groups: GROUPS, next: { ok: false, reason: 't1_running' }, self_answers: {},
  cycles: [{ id: 'c1', wave: 't1', status: 'nominating', self_done: false, nominees: [], counts: {} }],
  self_items: [{ id: 'q1', dimension: 'milestone', text: 'أوضح للفريق ما المطلوب في المرحلة القادمة.', options: [...LIKERT, { k: 5, label: 'لا ينطبق على عملي' }] }] };
const rater = { success: true, done: false, participant: 'سارة الأحمد', relation: 'المدير المباشر', rater: null, open: [{ k: 'coach', label: 'ما الذي لو بدأه أو زاد منه لصار أكثر أثرًا؟', hint: 'اكتب ما رأيته في عمله، بلا أسماء ولا تفاصيل شخصية.' }], questions: [
  { id: 'q1', dimension: 'milestone', text: 'يختم الاجتماع بقرار موثق.', options: [...LIKERT, { k: 5, label: 'لا أستطيع الحكم' }] }] };

// المرحلة 4د: «ملفي» والرسائل وطلب الخبير أسطرًا، تُفحص وكل ما فيها مفتوح
const AT = '2026-12-01T09:00:00Z';
const letter = (id, x = {}) => ({ id, category: 'journey', title: `رسالة ${id}`, excerpt: 'نص الرسالة', emailed: false, read_at: null, created_at: AT, ref: null, resolved_at: null, ...x });
const messages = { success: true, unread: 2, muted: ['journey'], categories: [{ key: 'journey', label: 'رحلتك', hint: 'اعتماد مسارك' }, { key: 'essential', label: 'الحساب', hint: 'رموز الدخول', locked: true }],
  digest: { lines: [{ title: 'اعتُمد بند', count: 2, unread: 1 }], total: 2, fresh: true },
  items: [letter('n1', { ref: 'capstone:card', action_until: '2099-01-01T09:00:00Z' }), letter('n2'), letter('n3', { read_at: AT, excerpt: '' })] };
const experts = { success: true, role: 'coach', role_ar: 'موجّه', roles: [{ key: 'coach', title: 'موجّه', hint: 'جلسات' }], contexts: { program: 'خلال البرنامج' }, dimensions: { milestone: 'إدارة المشروعات' },
  requests: [{ id: 'r1', role: 'advisor', role_ar: 'مستشار', status: 'offered', status_ar: 'معروض على خبير', hint: 'عُرض على خبير ليقبل.' }], recent: [],
  candidates: [{ id: 'e1', full_name: 'خالد المطيري', title: 'مدرب', years: 20, sectors: [], languages: [] }, { id: 'e2', full_name: 'نورة السالم', title: null, years: null, sectors: [], languages: [] }] };
const openAll = (page, root) => page.locator(`${root} details`).evaluateAll((els) => els.forEach((d) => { /** @type {HTMLDetailsElement} */ (d).open = true; }));

async function mount(page, state, session = true) {
  const srv = createMockServer();
  Object.assign(srv.s, state);
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const extra = { 'f360.mine': f360, 'rater.get': rater, 'me.messages': messages, 'experts.suggest': experts }[b.action];
    await route.fulfill({ json: extra ?? srv.reply(b) });
  });
  await page.addInitScript((s) => {
    localStorage.setItem('mi_leaders_welcome_seen', 'true');
    if (s) localStorage.setItem('mi_leaders_session', 'tok-demo-recording-000000000000');
  }, session);
}

const READY = { named: true, profileDone: true, assessed: true, approved: true };
// نموذج المقيّم سؤال في كل شاشة، فيُفحص كل نوع منها: الصلة، والتقديران، والسؤال المكتوب، والختام بإشعار الخصوصية
const RATER_STEPS = [
  ['الصلة', async (page) => { await page.getByRole('button', { name: 'ابدأ' }).click(); await expect(page.getByRole('radiogroup', { name: 'كم مرة ترى عمله؟' })).toBeVisible(); }],
  ['الآن', async (page) => { await page.getByRole('radio', { name: 'أسبوعيًا' }).click(); await expect(page.getByRole('radiogroup', { name: /الآن$/ })).toBeVisible(); }],
  ['قبل البرنامج', async (page) => { await page.getByRole('radio', { name: 'في أغلب المرات' }).click(); await expect(page.getByRole('radiogroup', { name: /قبل البرنامج$/ })).toBeVisible(); }],
  ['سؤال مكتوب', async (page) => { await page.getByRole('radio', { name: 'في نحو نصف المرات' }).click(); await expect(page.getByRole('textbox')).toBeVisible(); }],
  ['الختام', async (page) => {
    await page.getByRole('button', { name: 'تخطَّ' }).click();
    await expect(page.getByRole('button', { name: 'أرسل التقدير' })).toBeVisible();
  }],
];
const SCREENS = [
  ['الدخول', async (page) => { await mount(page, {}, false); await page.goto(APP); await expect(page.locator('input[type="email"]').first()).toBeVisible(); }],
  ['الرحلة', async (page) => { await mount(page, READY); await page.goto(APP); await expect(page.locator('[data-tour^="nav-"]').filter({ visible: true }).first()).toBeVisible(); }],
  ['القياس', async (page) => { await mount(page, { named: true, profileDone: true }); await page.goto(APP);
    await page.getByRole('button', { name: 'ابدأ', exact: true }).click();
    await expect(page.getByText('أراجع المعالم مع فريقي', { exact: false }).first()).toBeVisible();
  }],
  ...RATER_STEPS.map(([step], i) => /** @type {const} */ ([`المقيّم: ${step}`, async (page) => {
    await mount(page, {}, false); await page.goto(`${APP}rate?t=abcdefghijklmnopqrstuvwxyz`);
    await expect(page.getByRole('heading', { name: /سارة الأحمد/ })).toBeVisible();
    for (const [, go] of RATER_STEPS.slice(0, i + 1)) await go(page);
  }])),
  ['360', async (page) => {
    await mount(page, READY); await page.goto(APP);
    await page.locator('[data-tour="nav-profile"]').filter({ visible: true }).first().click();
    await page.getByTestId('f360-entry').click();
    await page.getByRole('button', { name: 'ابدأ تقديرك لنفسك' }).click();
    await expect(page.getByRole('radiogroup', { name: /ما المطلوب في المرحلة القادمة/ })).toBeVisible();
  }],
  ['ملفي', async (page) => {
    await mount(page, READY); await page.goto(`${APP}?tab=profile`);
    await expect(page.locator('details[data-row="my-data"]')).toBeVisible();
    await openAll(page, '.prof');
  }],
  ['الرسائل', async (page) => {
    await mount(page, READY); await page.goto(`${APP}?tab=messages`);
    await expect(page.getByTestId('msg-wait')).toBeVisible();
    await openAll(page, '.msgs');
  }],
  ['طلب خبير', async (page) => {
    await mount(page, READY); await page.goto(APP);
    await page.locator('[data-consult-entry="journey"]').click();
    await page.locator('[data-path="expert"]').click();
    await expect(page.getByTestId('cx-to')).toBeVisible();
    await page.getByLabel(/ما الذي تحتاجه/).fill('مراجعة سجل المخاطر');
    await expect(page.getByTestId('cx-send')).toHaveCSS('opacity', '1');
    await openAll(page, '.cx');
  }],
];

async function axe(page) {
  await page.waitForLoadState('networkidle');
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
    if (!r.passes.length) return ['axe: لم يفحص شيئًا'];
    // زر الحساب: الحرف والعدد زينة مخفيتان عن قارئ الشاشة، والعدد نفسه في اسم الزر («قائمة الحساب: 3 رسائل غير مقروءة»)
    const decor = (v) => v.id === 'label-content-name-mismatch' && v.nodes.every((n) => n.target.join() === '.pm-btn');
    return r.violations.filter((v) => (v.impact === 'serious' || v.impact === 'critical') && !decor(v))
      .map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`);
  });
}

for (const width of [390, 1280]) {
  for (const [name, open] of SCREENS) {
    test(`axe على «${name}» بعرض ${width}: لا مخالفة serious أو critical`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
      await open(page);
      const found = await axe(page);
      if (process.env.A11Y_SHOTS) await page.screenshot({ path: `${process.env.A11Y_SHOTS}/r7-${info.title.includes('360') ? '360' : name}-${width}.png`, fullPage: true });
      expect(found).toEqual([]);
    });
  }
}

for (const [name, open] of SCREENS.slice(-3)) {
  test(`axe على «${name}» في الوضع الداكن: لا مخالفة serious أو critical`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    expect(await axe(page)).toEqual([]);
  });
}

test('color-scheme فاتح وtheme-color لون الهوية كما كان', async ({ page }) => {
  await mount(page, {}, false);
  await page.goto(APP);
  const r = await page.evaluate(() => ({
    theme: document.querySelector('meta[name="theme-color"]')?.content,
    scheme: document.querySelector('meta[name="color-scheme"]')?.content,
  }));
  // الفاتح «only light» لا «light» (تغيير معتمد في لوحة الخبير، SCHEME في xp-theme.js): فاتح كما كان، ويمنع المتصفح
  // (Samsung Internet وChrome Auto Dark) من تعتيم الهوية قسرًا. الداكن باختيار المستخدم وحده
  expect(r.scheme).toBe('only light');
  expect(r.theme.toUpperCase()).toBe('#0B272F');
});
