// «استشارة» م2 «توحيد المداخل» (تصور 2026-12-10): المداخل القائمة في الشاشات تفتح المدخل الواحد بسياقها بدل أسطحها المنفصلة.
// «رحلتي» سطر إحالة، و«كتابي» رابط، و«مبادرتي» زر الرأس وبطاقة التعثر والحقل، والنماذج «اسأل عن هذا»، والمتابعة سطر بما يحتاجه القائد.
// لا يُرسل شيء بالفتح، والسياق يُملأ في النص ويعدّله المشارك، ودرج واحد في الصفحة، والتركيز يعود إلى الزر الذي فتحه.
// M2_SHOTS=<مجلد>: لقطة لكل مدخل مفتوحًا بسياقه على 1280 و390 (deviceScaleFactor 2). الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { openRow } from './doc-rows.js';

const APP = 'http://localhost:4304/';
const SHOTS = process.env.M2_SHOTS;
const ago = (days) => new Date(Date.now() - days * 864e5).toISOString();
const MODEL = { id: 'm-cost', key: 'cost-plan', dimension: 'milestone', title_ar: 'الموارد والتكلفة', points: 40, min_level: 'beginner', level: 'intermediate',
  fields: [{ key: 'goal', type: 'textarea', label: 'الهدف الأعلى', required: true }, { key: 'owner', type: 'text', label: 'مالك الحزمة', required: true }] };
const SUPPORT = 'مراجعة طريقة قياس رضا المستفيد قبل مراجعة 90 يومًا';
const MD = '## من المخرجات إلى النتائج\n\nلا تُقاس المبادرة بما أُنفق عليها، بل بما تغيّر بسببها.';

function server({ approved = false, waiting = false, capStatus = null } = {}) {
  const calls = [];
  const me = {
    success: true,
    participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled', consented_at: '2026-11-01T00:00:00Z' },
    profile: { full_name: 'سارة الأحمد', approved: !waiting, level: 'intermediate', track: { title: 'مسار' }, work_scope: 'project' },
    journey: [['profile', 'الملف الشخصي', 'admission', 'done'], ['assessment', 'تحديد المستوى', 'admission', 'done'], ['training', 'التدريب', 'qualification', 'active']]
      .map(([key, title_ar, phase, status]) => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 })),
    progress: 60, passkeys: 1, prompt_passkey: false, milestones: [], notices: [], nudge: null, guidance: { ready: true, signals: ['reading'], ai: true },
  };
  const sections = [
    { id: 'm-charter', key: 'initiative-charter', title: 'بطاقة المبادرة', icon: '◆', dimension: 'milestone', complete: true, missing: 0, status: 'reviewed', updated_at: ago(30) },
    { id: 'm-cost', key: 'cost-plan', title: 'الموارد والتكلفة', icon: '◆', dimension: 'milestone', complete: true, missing: 0, status: 'draft', updated_at: ago(9) },
  ];
  const capstone = {
    success: true, initiative: 'رقمنة خدمات المستفيدين', scope: 'project', scope_title: 'مشروع', level: 'intermediate', track: { title: 'مسار' },
    capstone: approved ? { status: 'approved', status_title: 'معتمدة', summary: '' } : capStatus ? { status: capStatus, status_title: 'قيد المراجعة', summary: '' } : { status: 'draft', status_title: 'قيد البناء', summary: '' }, sections,
    checks: approved ? [] : [{ key: 'cost-envelope', title: 'التكلفة مع الاحتياطي ضمن الموازنة المتاحة', ok: false, blocking: true, detail: 'التكلفة مع الاحتياطي 410,000 تتجاوز الميزانية 300,000.' }],
    readiness: approved ? 100 : 60, ready_min: 80, card: { state: 'approved', sla: 'يومي عمل' }, can_submit: false, blocker: approved ? null : 'فحوص لازمة', rubric: [],
  };
  const now = new Date().toISOString().slice(0, 7);
  const tracking = {
    summary: { day: 40, active: true, current: now, health: 'green', health_title: 'على المسار', milestones: { total: 1, done: 0, due: 0, late: 0, at_risk: 0, on_time: null },
      benefits: { total: 1, measured: 1, realization: 75 }, updates: 0, last_at: null, due: { update: true, checkpoint: null, resubmit: false }, can_update: true, checkpoints: [] },
    plan: { start: null, end: null },
    state: { milestones: [{ key: 'm0', title: 'الإطلاق', due: '2027-01-01', status: 'on_track' }], benefits: [{ key: 'b0', title: 'رضا المستفيد', indicator: 'نسبة الرضا', baseline: '60', target: '80', numeric: true, value: '75', realization: 0.75 }] },
    updates: [], statuses: { on_track: 'في موعده' }, health: { green: 'على المسار' }, checkpoints: [],
  };
  const chapters = [{ id: 'hb-1', dimension: 'impact', chapter_key: 'c1', title: 'قراءة السياق', done: true }, { id: 'hb-2', dimension: 'impact', chapter_key: 'c2', title: 'تحليل الأثر وقياسه', done: null }];
  const reply = (b) => ({
    me,
    certificate: { success: true, certificate: null },
    'capstone.get': capstone,
    'capstone.shares': { success: true, items: [] },
    'tracking.get': approved ? { success: true, tracking, current: { support: SUPPORT } } : { success: false, message: 'غير متاح' },
    'models.get': { success: true, model: MODEL, submission: { status: 'draft', answers: {} }, initiative: 'رقمنة خدمات المستفيدين', sector: null, imports: {}, capstone: { status: 'draft', locked: false } },
    'guide.state': { success: true, gate: { ok: true, reason: null }, left: { day: 8, month: 30 }, retention_days: 90, messages: [] },
    'experts.suggest': { success: true, role: b.role || 'coach', roles: [{ key: 'coach', title: 'موجّه', hint: 'جلسات التوجيه' }, { key: 'specialist', title: 'خبير موضوعي', hint: 'تخصص' }],
      contexts: { program: 'خلال البرنامج', capstone: 'أثناء بناء المبادرة', tracking: 'أثناء التنفيذ' }, dimensions: { milestone: 'Milestone', impact: 'Impact' },
      requests: [{ id: 'r1', role: 'coach', role_ar: 'موجّه', status: 'accepted', status_ar: 'قبِله الخبير', hint: null, dimension: 'impact', note: 'جلسة لمراجعة سلسلة الأثر', expert: 'د. سارة العتيبي', title: 'خبيرة أثر' }],
      recent: [], candidates: [{ id: 'e1', full_name: 'د. ريم الشهري', title: 'خبيرة إدارة مشاريع', years: 12 }], offer_hours: 48 },
    'peer.list': { success: true, supervision: 'peers_expert', supervision_ar: 'الأقران يجيبون ويؤكّد الخبير', team: 'guide', team_ar: 'فريق التوجيه', teams: { guide: 'فريق التوجيه' }, advisor: 'سارة', mine_open: 0,
      items: [{ id: 'q2', mine: false, status: 'open', status_ar: 'بانتظار إجابة', text: 'من جرّب لوحة مؤشرات أسبوعية؟', author: 'خالد', at: ago(0.2), answers: [], can_answer: true, source_ar: 'سؤال', target_team_ar: 'الجميع' },
        { id: 'q3', mine: false, status: 'open', status_ar: 'بانتظار إجابة', text: 'هل يكفي مؤشر واحد للنتيجة؟', author: 'ريم', at: ago(0.3), answers: [], can_answer: true, source_ar: 'سؤال', target_team_ar: 'الجميع' }] },
    'handbook.toc': { success: true, name: 'سارة الأحمد', code: 'M1', chapters, points: { total: 40, rank: { title: 'مستكشف', next: { title: 'ممارس', at: 75, left: 35 } } }, models: { total: 0, submitted: 0 } },
    'handbook.chapter': { success: true, reading: null, chapter: { id: b.id || 'hb-2', dimension: 'impact', title: chapters.find((c) => c.id === b.id)?.title || 'تحليل الأثر وقياسه', md: MD }, quiz: [], reflection: '', done: null, watermark: 'سارة الأحمد' },
    'handbook.ping': { success: true, reading: null },
  }[b.action] ?? { success: true });
  return { calls, route: async (r) => { const b = JSON.parse(r.request().postData() || '{}'); calls.push(b); await r.fulfill({ json: reply(b) }); } };
}

async function open(page, s, width) {
  await page.route(/functions\/v1\/leaders-api/, s.route);
  await page.addInitScript(() => {
    localStorage.setItem('mi_leaders_welcome_seen', 'true');
    localStorage.setItem('mi_leaders_write_view', 'full'); localStorage.setItem('mi_leaders_session', 'tok-consult-m2-00000000000000000');
    localStorage.setItem('mi_consult_seen', '1');
    localStorage.setItem('mi_leaders_next_seen', 'true');
  });
  await page.goto(APP);
  // على الهاتف سطر «استشارة» في الصفحة هو المدخل، والحبة لصفحات القراءة وحدها
  await expect(page.locator(width < 760 ? '.stp [data-consult-entry="journey"]' : '[data-consult="tab"]')).toBeVisible();
}
const toCapstone = (page) => page.getByRole('button', { name: 'مبادرتي' }).filter({ visible: true }).first().click();
const DRAWER = (page) => page.getByRole('dialog', { name: 'استشارة', exact: true });

// المدخل مفتوح بسياقه: درج واحد، والسياق في الشريحة، ولا إرسال، ثم Esc يعيد التركيز إلى الزر الذي فتحه
async function opened(page, s, { from, chip, shot, width }) {
  const drawer = DRAWER(page);
  await expect(drawer).toBeVisible();
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  if (from) await expect(drawer).toHaveAttribute('data-consult-from', from);
  else await expect(drawer).not.toHaveAttribute('data-consult-from', /./);
  await expect(drawer.locator('.cs-chip')).toContainText(`عن: ${chip}`);
  if (SHOTS) { await page.waitForTimeout(450); await page.screenshot({ path: `${SHOTS}/m2-${shot}-${width}.png` }); }
  expect(s.calls.some((c) => ['guide.ask', 'experts.choose', 'peer.ask'].includes(c.action))).toBe(false);
  return drawer;
}
async function closesTo(page, btn) {
  await page.keyboard.press('Escape');
  await expect(DRAWER(page)).toBeHidden();
  await expect(btn).toBeFocused();
}

for (const width of [1280, 390]) {
  test.describe(`${width}`, () => {
    test.use({ viewport: { width, height: width < 760 ? 844 : 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });

    test('«رحلتي»: سطر «استشارة» بدل القسم، يفتح المدخل الواحد عامًا، والشارة بعدد ما ينتظر', async ({ page }) => {
      const s = server();
      await open(page, s, width);
      await expect(page.locator('[data-fold="guidance"]')).toHaveCount(0);
      const btn = page.locator('.stp [data-consult-entry="journey"]');
      await expect(btn).toContainText('استشارة');
      // العدد على الشارة: رد خبير جديد وسؤالان ينتظران (عدّاد زر «مبادرتي» القديم)
      if (width >= 760) await expect(page.locator('[data-consult="tab"] .cs-dot')).toHaveText('3');
      // والسطر يقوله نصًا، فلا يضيع مع الحبة على الهاتف
      await expect(btn).toContainText('ردّ جديد · سؤالان ينتظرانك');
      await btn.click();
      await opened(page, s, { chip: 'رحلتك كلها', shot: 'journey', width });
      await closesTo(page, btn);
    });

    test('«كتابي»: رابط «استشارة» يفتح المدخل على الباب المفتوح', async ({ page }) => {
      const s = server();
      await open(page, s, width);
      await page.getByRole('button', { name: 'كتابي' }).filter({ visible: true }).first().click();
      await expect(page.locator('.book-hero')).toBeVisible();
      await page.locator('.br-toc .toc-ch, .br-tabs button').first().waitFor();
      await page.getByRole('tab', { name: /أثر/ }).click();
      await page.locator('.toc-ch').filter({ hasText: 'تحليل الأثر وقياسه' }).click();
      await expect(page.getByRole('article', { name: 'تحليل الأثر وقياسه' })).toBeVisible();
      // على الهاتف الزر الطافي هو المدخل في صفحة الباب، وعلى الحاسوب رابط شريط الكتاب
      const link = page.locator(width < 760 ? '[data-consult="fab"]' : '[data-consult-entry="handbook"]');
      await link.click();
      const drawer = await opened(page, s, { chip: 'الباب 2 · تحليل الأثر وقياسه', shot: 'handbook', width });
      await drawer.locator('[data-path="ai"]').click();
      await expect(drawer.getByLabel('سؤالك')).toHaveValue('في باب «تحليل الأثر وقياسه»: ');
      await closesTo(page, link);
    });

    test('«مبادرتي»: سطر «استشارة»، وبطاقة التعثر بسياق الفصل والفحص ونوع الحاجة في طريق الخبير', async ({ page }) => {
      const s = server();
      await open(page, s, width);
      await toCapstone(page);
      // مدخل واحد بالاسم نفسه على العرضين: سطر في الصفحة، والعائم مخفي فلا يغطي زرها
      const head = page.locator('.stp [data-consult-entry="capstone"]');
      await expect(head).toContainText('استشارة');
      await head.click();
      await opened(page, s, { chip: 'مبادرتي', shot: 'capstone', width });
      await closesTo(page, head);

      const stuck = page.getByRole('region', { name: 'تحتاج توجيهًا؟' }).getByRole('button', { name: 'استشارة', exact: true });
      await stuck.click();
      const drawer = await opened(page, s, { from: 'stuck', chip: 'الموارد والتكلفة · التكلفة مع الاحتياطي', shot: 'stuck', width });
      await drawer.locator('[data-path="expert"]').click();
      await drawer.getByText('غيّر الخبير أو الموعد').click();
      await expect(drawer.getByRole('radiogroup', { name: 'نوع حاجتك' })).toBeVisible();
      await expect(drawer.getByRole('textbox')).toHaveValue(/^فصل «الموارد والتكلفة» في وثيقة مبادرتي \(التكلفة مع الاحتياطي/);
      if (SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/m2-stuck-expert-${width}.png` }); }
      await closesTo(page, stuck);
    });

    test('فصل في «مبادرتي»: الحقل إلى المساعد مباشرة، و«اسأل عن هذا» بسياق الفصل', async ({ page }) => {
      const s = server();
      await open(page, s, width);
      await toCapstone(page);
      await openRow(page, 'chapters');
      await page.locator('.sp-node').filter({ hasText: 'الموارد والتكلفة' }).filter({ visible: true }).first().click();
      await expect(page.getByRole('heading', { name: 'الموارد والتكلفة' }).first()).toBeVisible();

      const field = page.getByRole('button', { name: 'اسأل المساعد عن حقل الهدف الأعلى' });
      await field.click();
      const drawer = await opened(page, s, { from: 'field', chip: 'الموارد والتكلفة · الهدف الأعلى', shot: 'field', width });
      await expect(drawer.getByLabel('سؤالك')).toHaveValue('في فصل «الموارد والتكلفة»، حقل «الهدف الأعلى»: ');
      await expect(drawer).toContainText('المساعد يرشدك ولا يكتب مبادرتك عنك');
      await closesTo(page, field);

      const ask = page.locator('[data-consult-entry="model"]');
      await expect(page.getByRole('button', { name: 'لديّ سؤال عن هذا الفصل' })).toHaveCount(0);
      await ask.scrollIntoViewIfNeeded();
      await ask.click();
      await opened(page, s, { from: 'model', chip: 'الفصل · الموارد والتكلفة', shot: 'model', width });
      await closesTo(page, ask);
    });

    test('المتابعة: سطر بما يحتاجه القائد يفتح المدخل بطلب خبير أثناء التنفيذ', async ({ page }) => {
      const s = server({ approved: true });
      await open(page, s, width);
      await toCapstone(page);
      await openRow(page, 'tracking');
      const entry = page.locator('[data-consult-entry="tracking"]');
      await expect(entry).toContainText(SUPPORT);
      const btn = entry.getByRole('button', { name: 'استشارة', exact: true });
      await btn.scrollIntoViewIfNeeded();
      await btn.click();
      const drawer = await opened(page, s, { from: 'tracking', chip: 'ما تحتاجه في التنفيذ', shot: 'tracking', width });
      await drawer.locator('[data-path="expert"]').click();
      await expect(drawer.getByRole('textbox')).toHaveValue(`${SUPPORT} `);
      await closesTo(page, btn);
    });
  });
}

// الهاتف: مدخل استشارة واحد ظاهر في كل حال، ولو في حال الانتظار أو مبادرة غير قابلة للتحرير
test.describe('390: مدخل واحد في كل حال', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('«رحلتي» بانتظار الاعتماد: الاستشارة لا تُفتح قبل الاعتماد (consultShown)، فلا زر في الشريط ولا عائم', async ({ page }) => {
    const s = server({ waiting: true });
    await page.route(/functions\/v1\/leaders-api/, s.route);
    await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-consult-m2-00000000000000000'); localStorage.setItem('mi_consult_seen', '1'); localStorage.setItem('mi_leaders_next_seen', 'true'); });
    await page.goto(APP);
    await expect(page.getByTestId('next-status')).toBeVisible();
    await expect(page.locator('[data-consult-entry]')).toHaveCount(0);
    await expect(page.locator('[data-consult="fab"]')).toHaveCount(0);
  });
  test('«مبادرتي» مرسلة غير قابلة للتحرير: سطر الاستشارة باقٍ، والعائم مخفي', async ({ page }) => {
    const s = server({ capStatus: 'submitted' });
    await open(page, s, 390);
    await toCapstone(page);
    await expect(page.locator('.stp [data-consult-entry="capstone"]')).toBeVisible();
    await expect(page.locator('[data-consult="fab"]')).toBeHidden();
  });
});
