// «وثيقة مبادرتي» بشكل «خطوة واحدة» (تصور «شكل يناسب كل صفحة»، المرحلة 2): جملة تقول الحال، وزر واحد، وما سواها أسطر تُفتح.
// الخلفية مُحاكاة، والحالة تُبنى بالدوال نفسها التي يستعملها الخادم (capstoneStage وsubmitTasks)
import { test, expect } from '@playwright/test';
import { capstoneStage } from '../supabase/functions/leaders-api/capstone-stage.js';

const APP = 'http://localhost:4304/';
const T = [['initiative-charter', 'بطاقة المبادرة'], ['options-analysis', 'المبررات والبدائل'], ['theory-of-change', 'نظرية التغيير'], ['raid', 'سجل المخاطر'], ['schedule', 'الجدول الزمني'], ['cost-plan', 'الموارد والتكلفة'], ['stakeholder-map', 'أصحاب المصلحة'], ['governance', 'الحوكمة']];
const secs = (done, more = {}) => T.map(([key, title], i) => ({
  id: `m-${key}`, key, title, icon: '◆', dimension: 'milestone', level: 'intermediate', minutes: 15, thread: [],
  ...(i < done ? { status: 'submitted', complete: true, missing: 0, updated_at: '2026-12-01T10:00:00Z', submitted_at: '2026-12-01T10:00:00Z' } : { status: null, complete: false, missing: 4, missing_fields: ['الخطر'] }), ...(more[key] || {}),
}));
const me = {
  success: true,
  participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled' },
  profile: { full_name: 'سارة الأحمد', approved: true, level: 'intermediate', track: { title: 'مسار التنفيذ المؤثر' }, work_scope: 'project' },
  journey: [['profile', 'الملف الشخصي', 'admission', 'done'], ['assessment', 'تحديد المستوى', 'admission', 'done'], ['training', 'التدريب', 'qualification', 'active']]
    .map(([key, title_ar, phase, status]) => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 })), progress: 60, passkeys: 1, prompt_passkey: false,
};
const FAR = '2099-03-20';
const doc = (status, { done = 8, ctx = {}, cap = {}, sections = secs(done), ...over } = {}) => ({
  success: true, initiative: 'رقمنة خدمات المستفيدين', scope: 'project', scope_title: 'مشروع', track: { title: 'مسار التنفيذ المؤثر', priority: 'milestone' },
  sponsor_endorsement: false, sections, checks: [{ key: 'risk_owner', title: 'لكل خطر مالك باسمه', ok: false, detail: 'خطران بلا مالك' }], readiness: done * 12, ready_min: 80,
  card: { state: 'approved', ok: true, sla: 'يومي عمل' }, can_submit: false, blocker: null, rubric: [{ key: 'plan', title: 'قابلية التنفيذ', dimension: 'milestone', anchors: ['أ', 'ب', 'ج', 'د'] }], rubric_levels: ['1', '2', '3', '4'],
  tasks: { required: T.slice(done).map(([key, title]) => ({ key: `section:${key}`, title: `أكمل فصل «${title}»`, section: key })), improve: [{ key: 'check:risk_owner', title: 'لكل خطر مالك باسمه', detail: 'خطران بلا مالك', check: 'risk_owner' }], deferred: [] },
  capstone: { status, status_title: 'x', summary: 'ملخص', revisions: 0, max_revisions: 1, submitted_at: '2026-12-20T09:00:00Z', review: null, stage: capstoneStage({ status, score: cap.score }, ctx), ...cap }, ...over,
});
const NOTE = 'الفكرة واضحة، والأرقام في المبرر مقنعة. ينقصها أن تقول من يتابع كل خطر، وكم تكلف الموارد فعلًا قبل أن أعتمدها.';
const review = { note: NOTE, notes: {}, by: 'advisor', reviewed_at: '2026-12-22T08:00:00Z' };
const STATES = {
  build: doc('draft', { done: 3, blocker: 'فصول لم تكتمل: سجل المخاطر، الجدول الزمني' }),
  ready: doc('draft', { can_submit: true, tasks: { required: [], improve: [{ key: 'check:a', title: 'لكل خطر مالك باسمه', check: 'risk_owner' }, { key: 'check:b', title: 'التكلفة بمصدرها', check: 'cost' }], deferred: [] } }),
  returned: doc('returned', { can_submit: true, ctx: { finalUntil: FAR }, resubmit_until: FAR, cap: { review },
    change_request: { scope: 'chapters', reason: NOTE, due_date: '2099-03-10', overdue: false, chapters: [{ key: 'raid', title: 'سجل المخاطر', note: 'سمِّ من يتابع كل خطر.' }, { key: 'cost-plan', title: 'الموارد والتكلفة', note: 'اذكر مصدر كل رقم.' }] } }),
  resubmitting: doc('returned', { can_submit: true, ctx: { resubmission: { used: true, until: FAR } }, cap: { review } }),
  submitted: doc('submitted', { ctx: { canWithdraw: true }, cap: { can_withdraw: true } }),
  approved: doc('approved', { cap: { score: 84, approved_at: '2026-12-24T08:00:00Z', review: { ...review, note: 'وثيقة تُبنى عليها قرارات.', score: 84 } } }),
};

async function open(page, d, { width = 390, height = 844, calls = [] } = {}) {
  await page.setViewportSize({ width, height });
  const live = { d };
  await page.route(/functions\/v1\/leaders-api/, (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    calls.push(b);
    const json = b.action === 'me' ? me : b.action === 'capstone.get' ? live.d : b.action === 'certificate' ? { success: true, certificate: null } : b.action === 'tracking.get' ? { success: false, message: 'لا متابعة بعد' }
      : b.action === 'capstone.shares' && live.shares ? live.shares
      : b.action === 'capstone.submit' ? (live.d = STATES.submitted) : { success: true };
    return r.fulfill({ json });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-stepdoc-000000000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await expect(page.locator('.stp, .calm').first()).toBeVisible();
  return live;
}
const shot = (page, name) => page.screenshot({ path: test.info().outputPath(`${name}.png`), animations: 'disabled' });
const row = (page, id) => page.locator(`details[data-row="${id}"]`);

const HEAD = { build: 'الفصل التالي: سجل المخاطر', ready: 'وثيقتك جاهزة', returned: 'كتب لك مستشارك', resubmitting: 'فتحت وثيقتك لتحسينها', submitted: 'وثيقتك عند مستشارك', approved: 'اعتُمدت وثيقتك' };
const BTN = { build: 'ابدأ: سجل المخاطر', ready: 'قدّم الوثيقة إلى المستشار', returned: 'افتح: سجل المخاطر', resubmitting: 'أعد تقديم الوثيقة', approved: 'تحميل الوثيقة المعتمدة' };
for (const [name, d] of Object.entries(STATES)) {
  for (const width of [320, 390, 1280]) {
    test(`حالة «${name}» بعرض ${width}: جملة واحدة وزر ذهبي واحد ظاهر بلا تمرير أفقي`, async ({ page }) => {
      await open(page, d, { width, height: width === 1280 ? 900 : width === 320 ? 640 : 844 });
      await expect(page.locator('.stp-title')).toHaveText(HEAD[name]);
      await expect(page.locator('.stp-title')).toBeInViewport();
      await expect(page.locator('.stp .btn.gold:visible')).toHaveCount(BTN[name] ? 1 : 0);
      if (BTN[name]) { await expect(page.locator('.stp .btn.gold:visible')).toHaveText(BTN[name]); await expect(page.locator('.stp .btn.gold:visible')).toBeInViewport({ ratio: 1 }); }
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      await shot(page, `doc-${name}-${width}`);
    });
  }
}

test('الأسطر تفتح ما كان بطاقات: الفصول، وما يلزم، والمزيد كاملًا', async ({ page }) => {
  await open(page, STATES.build);
  await row(page, 'chapters').locator('> summary').click();
  await expect(row(page, 'chapters').locator('.sp-node')).toHaveCount(9);
  await shot(page, 'rows-chapters');
  await row(page, 'chapters').locator('> summary').click();
  await row(page, 'tasks').locator('> summary').click();
  await expect(page.getByTestId('submit-blocker')).toContainText('سجل المخاطر');
  await shot(page, 'rows-tasks');
  await row(page, 'tasks').locator('> summary').click();
  const more = row(page, 'more');
  await more.locator('> summary').click();
  for (const id of ['cp-download', 'export-more', 'doc-journey', 'doc-rubric']) await expect(page.getByTestId(id)).toBeVisible();
  await expect(more.locator('[data-meaning]')).toBeVisible();
  await row(page, 'about').locator('> summary').click();
  await expect(page.getByTestId('cp-stage')).toHaveText('مسودة');
  await expect(row(page, 'about')).toContainText('مسار التنفيذ المؤثر');
  await page.screenshot({ path: test.info().outputPath('rows-more.png'), animations: 'disabled', fullPage: true });
});

test('من كتب فصولًا بلا اسم لمبادرته تبقى وثيقته أمامه، وأسئلة الاختيار في سطر. ومن لم يكتب يبدأ بالسؤال', async ({ page }) => {
  const none = { initiative: '', card: { state: 'none', ok: false, sla: 'يومي عمل' }, blocker: 'بطاقة المبادرة أولًا' };
  const wrote = secs(0).map((s, i) => (i === 3 ? { ...s, status: 'draft', updated_at: '2026-12-01T10:00:00Z' } : s));
  const live = await open(page, doc('draft', { done: 0, sections: wrote, ...none }));
  await expect(row(page, 'chapters')).toHaveCount(1);
  await expect(page.locator('#disc-q')).toHaveCount(0);
  await page.getByTestId('open-discovery').click();
  await expect(page.getByRole('heading', { level: 1, name: 'ما الذي تراه حولك ويستحق أن يتغير؟' })).toBeVisible();
  live.d = doc('draft', { done: 0, ...none });
  await page.reload();
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await expect(page.locator('#disc-q')).toBeVisible();
});

test('بعد التقديم: فتح «المزيد» لا يعيد الصفحة إلى أعلاها', async ({ page }) => {
  await open(page, STATES.ready);
  await page.getByTestId('attest').getByRole('checkbox').check();
  await page.locator('.stp .btn.gold:visible').click();
  await page.getByTestId('submit-ask').getByRole('button', { name: 'قدّم الوثيقة' }).click();
  const ok = page.getByTestId('submit-ok-top');
  await expect(ok).toBeVisible();
  const more = row(page, 'more');
  await more.locator('> summary').scrollIntoViewIfNeeded();
  await more.locator('> summary').click();
  await expect(more).toHaveAttribute('open', '');
  await expect(more.locator('> summary')).toBeInViewport();
});

test('ملاحظة قارئ لم تُقرأ تظهر على سطر «المزيد» وهو مطوي', async ({ page }) => {
  const live = await open(page, STATES.build);
  live.shares = { success: true, ready: true, enabled: true, shares: [], notes: [{ id: 'n1', read_at: null }] };
  await page.reload();
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await expect(row(page, 'more').locator('> summary')).toContainText('ملاحظة جديدة');
});
