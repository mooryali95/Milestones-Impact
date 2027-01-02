// مشروع التخرج («وثيقة المبادرة») من أوله إلى اعتماده: المشارك يبني ويسلّم،
// والمستشار يقيّم بالمعيار السداسي ويقبل، والراعي يؤيد من رابطه. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { capTab } from './support/cap-tabs.js';
import { openRow } from './doc-rows.js';

const APP = 'http://localhost:4304/';
const ADMIN = 'http://localhost:4303/';

const sections = (complete) => [
  { id: 'm-charter', key: 'initiative-charter', title: 'بطاقة المبادرة', icon: '◆', dimension: 'milestone', complete: true, missing: 0, status: 'reviewed' },
  { id: 'm-wbs', key: 'wbs', title: 'هيكل تجزئة العمل', icon: '◆', dimension: 'milestone', complete, missing: complete ? 0 : 2, status: complete ? 'submitted' : 'draft' },
  { id: 'm-benefits', key: 'benefits-register', title: 'سجل المنافع', icon: '◆', dimension: 'impact', complete: true, missing: 0, status: 'reviewed' },
];
const RUBRIC = ['الاتساق الاستراتيجي', 'واقعية التخطيط', 'القيمة والدليل', 'الحوكمة والملكية', 'المخاطر والتغيير', 'النضج القيادي'];

function participantServer() {
  const s = { ready: false, status: 'draft' };
  const calls = [];
  const capstone = () => ({
    success: true, initiative: 'رقمنة خدمات المستفيدين', scope: 'project', scope_title: 'مشروع', level: 'intermediate',
    track: { title: 'مسار التنفيذ المؤثر', priority: 'milestone' },
    capstone: { status: s.status, status_title: s.status === 'submitted' ? 'بانتظار مراجعة المستشار' : 'قيد البناء', summary: '' },
    sections: sections(s.ready),
    checks: [
      { key: 'sponsor', title: 'للمبادرة راعٍ من الجهة ببريد صحيح', ok: true, detail: null },
      { key: 'wbs-owner', title: 'لكل حزمة عمل مالك واحد', ok: s.ready, detail: s.ready ? null : 'حزم بلا مالك: WP-2' },
    ],
    readiness: s.ready ? 100 : 58, ready_min: 80,
    // بوابة البطاقة: قبل اكتمال الفصول البطاقة عند المستشار، وبعده معتمدة
    card: { state: s.ready ? 'approved' : 'waiting', sla: 'يومي عمل' },
    can_submit: s.ready && s.status === 'draft', blocker: s.ready ? null : 'فصول لم تكتمل: هيكل تجزئة العمل',
    rubric: RUBRIC.map((title, i) => ({ key: `k${i}`, title, anchors: ['1', '2', '3', 'وصف المستوى الأعلى'] })),
  });
  const me = {
    success: true,
    participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled' },
    profile: { full_name: 'سارة الأحمد', approved: true, level: 'intermediate', track: { title: 'مسار التنفيذ المؤثر' }, work_scope: 'project' },
    journey: [['profile', 'الملف الشخصي', 'admission', 'done'], ['assessment', 'تحديد المستوى', 'admission', 'done'], ['training', 'التدريب', 'qualification', 'active']]
      .map(([key, title_ar, phase, status]) => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 })), progress: 80, passkeys: 1, prompt_passkey: false,
  };
  const reply = (b) => {
    calls.push(b);
    switch (b.action) {
      case 'me': return me;
      case 'capstone.get': return capstone();
      case 'capstone.summary': return { success: true };
      case 'capstone.submit': s.status = 'submitted'; return capstone();
      case 'certificate': return { success: true, certificate: null };
      default: return { success: true };
    }
  };
  return { s, calls, reply };
}

test('المشارك: الجاهزية تمنع التسليم بسبب واضح، ثم يسلّم حين تكتمل', async ({ page }) => {
  const srv = participantServer();
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: srv.reply(JSON.parse(r.request().postData() || '{}')) }));
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-capstone-0000000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();

  await expect(page.getByRole('heading', { name: 'رقمنة خدمات المستفيدين' })).toBeVisible();
  await expect(page.locator('.cp-meter b')).toHaveText('58٪');
  await expect(page.getByRole('button', { name: 'قدّم الوثيقة إلى المستشار' })).toHaveCount(0);
  await openRow(page, 'tasks');
  await expect(page.getByText('حزم بلا مالك: WP-2')).toBeVisible();
  await expect(page.getByText('فصول لم تكتمل: هيكل تجزئة العمل')).toBeVisible();
  // بوابة البطاقة: ما ينتظره من المستشار ومدته، وأنه يكمل الفصول في الأثناء
  await expect(page.locator('[data-card-gate="waiting"]')).toContainText('بطاقة مبادرتك بانتظار الاعتماد');
  await expect(page.locator('[data-card-gate="waiting"]')).toContainText('خلال يومي عمل');

  srv.s.ready = true;
  await page.reload();
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await expect(page.locator('.cp-meter b')).toHaveText('100٪');
  // الملخص التنفيذي فصل على الخط بالحفظ التلقائي (تقرير خبراء الوثيقة، المرحلة 2): يُكتب ثم يحفظه الرجوع إلى الوثيقة
  await openRow(page, 'chapters');
  await page.locator('.sp-node[data-chapter="summary"]').click();
  await page.getByRole('textbox', { name: 'الملخص التنفيذي' }).fill('المشكلة والحل والقيمة وما نطلبه.');
  await page.getByRole('button', { name: '→ وثيقة مبادرتك' }).click();
  // إقرار الأصالة (المرحلة هـ): بلا الإقرار لا يُقدَّم، ومعه يُرسل attest
  await page.getByRole('button', { name: 'قدّم الوثيقة إلى المستشار' }).click();
  await expect(page.getByText('أكّد الإقرار أولًا')).toBeVisible();
  await expect(page.getByTestId('submit-ask')).toHaveCount(0);
  await page.getByTestId('attest').getByRole('checkbox').check();
  await page.getByRole('button', { name: 'قدّم الوثيقة إلى المستشار' }).click();
  await page.getByTestId('submit-ask').getByRole('button', { name: 'قدّم الوثيقة' }).click();
  await expect(page.getByTestId('submit-ok-top')).toContainText('قُدّمت الوثيقة للمراجعة');
  expect(srv.calls.map((c) => c.action)).toEqual(expect.arrayContaining(['capstone.summary', 'capstone.submit']));
  expect(srv.calls.find((c) => c.action === 'capstone.summary').summary).toBe('المشكلة والحل والقيمة وما نطلبه.');
  expect(srv.calls.find((c) => c.action === 'capstone.submit')).toMatchObject({ attest: true });
});

// المعيار معلن من اليوم الأول (المرحلة هـ): المعايير بمستوياتها السلوكية الأربعة في صفحة الوثيقة قبل أي تقديم، وعتبة الصيغة المركّبة
test('المشارك: يرى المعيار بمستوياته الأربعة من اليوم الأول، ودرجة وثيقته سطرًا مستقلًا مع حق التظلم', async ({ page }) => {
  const srv = participantServer();
  srv.s.pass = { formula: 2, threshold: 60, score_line: null, below: false, resubmit: { allowed: false }, appeal_rights: { allowed: false }, appeal: null };
  const base = srv.reply;
  srv.reply = (b) => {
    const r = base(b);
    if (b.action === 'capstone.get' || b.action === 'capstone.appeal') {
      if (b.action === 'capstone.appeal') srv.s.pass = { ...srv.s.pass, appeal_rights: { allowed: false }, appeal: { status: 'open', at: 'x' } };
      return { ...base({ action: 'capstone.get' }), pass: srv.s.pass, rubric_levels: ['دون المطلوب', 'مقبول', 'متقن', 'متميز'] };
    }
    return r;
  };
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: srv.reply(JSON.parse(r.request().postData() || '{}')) }));
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-capstone-0000000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  const rubric = page.getByTestId('doc-rubric');
  await openRow(page, 'more');
  await expect(rubric).toBeVisible();
  await expect(rubric.getByTestId('rubric-criterion')).toHaveCount(RUBRIC.length);
  await expect(rubric.getByTestId('rubric-criterion').first().locator('li')).toHaveCount(4);
  await expect(rubric).toContainText('متميز:');
  await expect(page.getByTestId('doc-threshold')).toContainText('تبلغ 60');

  // بعد القبول: «درجة الوثيقة: X من 100» ورابط التظلم في مهلته
  srv.s.pass = { ...srv.s.pass, score_line: 'درجة الوثيقة: 55 من 100', below: true, appeal_rights: { allowed: true, until: '2026-12-08' } };
  await page.reload();
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await expect(page.getByTestId('doc-score-line')).toHaveText('درجة الوثيقة: 55 من 100');
  await page.getByTestId('appeal').click();
  await page.getByTestId('appeal-text').fill('معيار القيمة والدليل: المؤشرات بخط أساس ومصدر في الفصل الثالث');
  await page.getByTestId('appeal-send').click();
  await expect(page.getByTestId('appeal-state')).toContainText('تظلمك عند فريق البرنامج');
  expect(srv.calls.find((c) => c.action === 'capstone.appeal').reason).toMatch(/القيمة والدليل/);
});

// الوثيقة الحية، المرحلة الأولى: «مسيرة وثيقتك» بطاقة مطوية تُجلب عند فتحها، بالتواريخ وأسماء المحطات والنمو بأسماء المستويات وحدها
test('المشارك: مسيرة وثيقته بالتواريخ وأسماء المحطات ونموه بأسماء المستويات، بلا أرقام نسخ', async ({ page }) => {
  const srv = participantServer();
  const base = srv.reply;
  srv.reply = (b) => (b.action === 'capstone.journey' ? (srv.calls.push(b), { success: true, journey: {
    items: [{ at: '2026-10-05T00:00:00Z', key: 'baseline', label: 'خط الأساس' }, { at: '2026-11-01T00:00:00Z', key: 'submit', label: 'التقديم' }, { at: '2026-11-10T00:00:00Z', key: 'approve', label: 'الاعتماد' }],
    // «تطور وثيقتك» من أول تقديم (المرحلة 5 من تقرير خبراء الوثيقة): السطر، واتجاه المستويات حين يقع حكمان، ونمو القائد للقراءة
    growth: { line_ar: 'قدّمتها أول مرة في 1 نوفمبر 2026، ولم تُعد للتحسين، واعتُمدت في 10 نوفمبر 2026.', rounds: 0,
      levels: { dims: [{ key: 'k0', title: RUBRIC[0], from: 'مقبول', to: 'متميز', trend: 'up' }], summary: { up: 1, same: 0, down: 0 }, summary_ar: 'تقدّمت في بُعد واحد.' } },
    leader: { line: 'مؤشرك العام في الأطر الثلاثة: 52 في البداية، و68 في القياس البعدي.', verdict: 'تقدّم أكبر من تذبذب القياس الطبيعي.', trend: 'up' },
  } }) : base(b));
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: srv.reply(JSON.parse(r.request().postData() || '{}')) }));
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-capstone-0000000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await openRow(page, 'more');
  const card = page.getByTestId('doc-journey');
  await expect(card).toBeVisible();
  expect(srv.calls.some((c) => c.action === 'capstone.journey')).toBe(false);
  await card.locator('summary').click();
  await expect(card.getByTestId('journey-items').locator('li')).toHaveCount(3);
  await expect(card).toContainText('خط الأساس');
  // تقرير النمو (المرحلة الرابعة): خلاصة بعدد الأبعاد، وجدول بأسماء المستويات وحدها بلا نسب ولا درجات
  const growth = card.getByTestId('journey-growth');
  await expect(growth).toContainText('تطور وثيقتك');
  await expect(growth.getByTestId('journey-evolution')).toContainText('قدّمتها أول مرة في 1 نوفمبر 2026');
  await expect(growth.getByTestId('journey-growth-summary')).toHaveText('تقدّمت في بُعد واحد.');
  await expect(growth.locator('tbody tr').first()).toContainText(RUBRIC[0]);
  await expect(growth.locator('tbody tr').first().locator('td')).toHaveText(['مقبول', 'متميز', 'تقدّم']);
  await expect(growth).not.toContainText('٪');
  await expect(growth).not.toContainText('%');
  await expect(card).not.toContainText('النسخة');
  await expect(card.getByTestId('journey-leader')).toContainText('مؤشرك العام في الأطر الثلاثة');
});

test('المستشار: يقيّم الأبعاد الستة ثم يقبل ويطلب تأييد الراعي', async ({ page }) => {
  const calls = [];
  const doc = { meta: { initiative: 'رقمنة خدمات المستفيدين', participant: { name: 'سارة الأحمد' }, org: { name: 'جهة التجربة' }, scope_title: 'مشروع', track: { title: 'مسار التنفيذ المؤثر' } }, sections: [] };
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: {} },
      'admin.capstones': { success: true, items: [] },
      'admin.capstone': { success: true, doc, capstone: { status: 'submitted', revisions: 0 }, readiness: 100, sections: sections(true), checks: [], leader: { score: 82, weights: { quizzes: 20, lab: 20, capstone: 40, participation: 20 }, parts: { quizzes: 80 } }, max_revisions: 1, priority: 'milestone', rubric: RUBRIC.map((title, i) => ({ key: `k${i}`, title, anchors: ['1', '2', '3', '4'] })), sponsor_email: 'khalid@jiha.sa', sponsor_endorsement: true },
      'admin.capstone-review': { success: true, doc, capstone: { status: 'accepted', revisions: 0, score: 100 }, readiness: 100, sections: sections(true), checks: [], leader: null, max_revisions: 1 },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مستشار', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.evaluate(() => { location.hash = '#/leaders/capstones/p1'; });

  await expect(page.getByRole('heading', { name: 'رقمنة خدمات المستفيدين' })).toBeVisible();
  // النموذج يبدأ بالتقييم (التصميم المعتمد 2026-12-24)، والمستويات بوصفها
  for (const title of RUBRIC) await page.getByRole('radiogroup', { name: title }).getByRole('radio').last().click();
  await page.getByRole('button', { name: 'قيّم واطلب تأييد الراعي' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: /^(قيّم|أرسل طلب التعديل)/ }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.capstone-review')).toMatchObject({ participant_id: 'p1', decision: 'accept' });
  const scores = calls.find((c) => c.action === 'admin.capstone-review').scores;
  expect(Object.values(scores)).toEqual([4, 4, 4, 4, 4, 4]);
});

// التدقيق 2026-11-11 (admin-eval-2): القبول بلا بريد راعٍ كان يحفظ القبول والدرجة ثم يرمي خطأ،
// والشاشة تبقى على «بانتظار مراجعتك» بنموذج لم يعد صالحًا
// endorse: برنامج أبقى تأييد الراعي (sponsor_endorsement). الافتراض بعد قرار المالك 2026-12-02 مطفأ
function reviewServer({ sponsorEmail, review, extend = (c) => c, endorse = true }) {
  const calls = [];
  const s = { status: 'submitted' };
  const doc = { meta: { initiative: 'رقمنة خدمات المستفيدين', participant: { name: 'سارة الأحمد' }, org: { name: 'جهة التجربة' }, scope_title: 'مشروع', track: { title: 'مسار التنفيذ المؤثر' } }, sections: [] };
  const capstone = () => ({
    success: true, doc, capstone: { status: s.status, revisions: 0, ...(s.status === 'submitted' ? {} : { score: 100 }) }, readiness: 100, sections: sections(true), checks: [], leader: null,
    max_revisions: 1, priority: 'milestone', rubric: RUBRIC.map((title, i) => ({ key: `k${i}`, title, anchors: ['1', '2', '3', '4'] })), sponsor_email: sponsorEmail, sponsor_endorsement: endorse,
  });
  const route = async (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    calls.push(b);
    const replies = { 'admin.orgs': { success: true, orgs: [], unassigned: {} }, 'admin.capstones': { success: true, capstones: [] } };
    if (b.action === 'admin.capstone') return r.fulfill({ json: extend(capstone()) });
    if (b.action === 'admin.capstone-review') return r.fulfill({ json: review(s, b, capstone) });
    return r.fulfill({ json: replies[b.action] ?? { success: true } });
  };
  return { calls, route };
}
async function openReview(page, srv) {
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, srv.route);
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مستشار', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.evaluate(() => { location.hash = '#/leaders/capstones/p1'; });
  await expect(page.getByRole('heading', { name: 'رقمنة خدمات المستفيدين' })).toBeVisible();
  // النموذج يبدأ بالتقييم (التصميم المعتمد 2026-12-24)، والمستويات بوصفها
  for (const title of RUBRIC) await page.getByRole('radiogroup', { name: title }).getByRole('radio').last().click();
}

// الوثيقة الحية، المرحلة الأولى: مسيرة الوثيقة قسم مطوي في صفحة المبادرة، تُجلب عند فتحه، ومقارنة أي نسختين، وإعادة تحديد خط الأساس بسبب
test('الإدارة: مسيرة الوثيقة تُفتح عند الطلب، تقارن نسختين، وتعيد تحديد خط الأساس بسبب مكتوب', async ({ page }) => {
  const calls = [];
  const opts = [{ id: 'v3', label: 'خط الأساس', at: '2026-10-05T00:00:00Z', version: 3, tags: ['معاد بناؤه'] }, { id: 'v1', label: 'التقديم', at: '2026-10-05T00:00:00Z', version: 1, tags: [] }, { id: 'v2', label: 'إعادة التقديم', at: '2026-11-01T00:00:00Z', version: 2, tags: [] }, { id: 'live', label: 'النص الحالي', at: null, version: null, tags: [] }];
  const journey = { items: opts.slice(0, 3).map((o) => ({ ...o, key: o.id, version_item: true })), options: opts, pair: { from: 'v3', to: 'v2' }, growth: null,
    baseline: { id: 'v3', origin: 'rebuilt', reason: 'من أقدم نسخة محفوظة', at: '2026-10-05T00:00:00Z', scores: null, assessed_at: null } };
  const diff = (from, to) => ({ from: opts.find((o) => o.id === from), to: opts.find((o) => o.id === to), rubric_mismatch: false,
    chapters: [{ key: 'problem', title: 'المشكلة', state: 'changed', fields: [{ key: 'what', label: 'ما المشكلة', before: 'قديم', after: 'جديد' }] }] });
  const srv = reviewServer({ sponsorEmail: null, review: () => ({ success: true }) });
  const route = srv.route;
  srv.route = async (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    if (b.action === 'admin.capstone-journey') { calls.push(b); return r.fulfill({ json: { success: true, journey, compare: diff(b.from || 'v3', b.to || 'v2'), rubric: RUBRIC.map((title, i) => ({ key: `k${i}`, title, anchors: ['1', '2', '3', '4'] })) } }); }
    if (b.action === 'admin.capstone-baseline-reset') { calls.push(b); return r.fulfill({ json: { success: true, journey, compare: diff('v3', 'v2') } }); }
    return route(r);
  };
  await openReview(page, srv);
  expect(calls.length).toBe(0);
  await capTab(page, 'النسخ والسجل');
  const j = page.getByTestId('doc-journey-admin');
  await expect(j.getByTestId('journey-items').locator('li')).toHaveCount(3);
  await expect(j).toContainText('معاد بناؤه');
  await expect(j.getByTestId('journey-diff')).toContainText('المشكلة');
  await j.getByTestId('journey-compare').getByLabel('من').selectOption('v1');
  await j.getByTestId('journey-compare').getByRole('button', { name: 'قارن' }).click();
  await expect.poll(() => calls.at(-1)).toMatchObject({ action: 'admin.capstone-journey', from: 'v1', to: 'v2' });
  // أدوات خط الأساس مطوية تحت «أدوات خط الأساس ▾» حين يوجد الخط (قرار المالك 2026-12-06)
  await j.getByTestId('baseline-tools').locator('summary').click();
  // تقييم خط الأساس بأسماء المستويات نفسها، منفصل عن نموذج القرار
  await expect(j.getByTestId('baseline-assess-admin').getByRole('radiogroup', { name: `خط الأساس: ${RUBRIC[0]}` })).toContainText('دون المطلوب');
  const reset = j.getByTestId('baseline-reset');
  await expect(reset.getByRole('button', { name: 'أعد تحديد خط الأساس' })).toBeDisabled();
  await reset.getByRole('textbox').fill('تغيّر نطاق المبادرة جذريًا');
  await reset.getByRole('button', { name: 'أعد تحديد خط الأساس' }).click();
  await expect.poll(() => calls.at(-1)).toMatchObject({ action: 'admin.capstone-baseline-reset', from: 'live', reason: 'تغيّر نطاق المبادرة جذريًا' });
});

// لا إعادة تحديد لخط الأساس قبل وجوده (قرار المالك 2026-12-06): لا أدوات ولا نموذج، والمسيرة الفارغة سطر واحد
test('الإدارة: بلا خط أساس لا يظهر نموذج إعادة تحديده، والمسيرة الفارغة سطر واحد', async ({ page }) => {
  const srv = reviewServer({ sponsorEmail: null, review: () => ({ success: true }) });
  const route = srv.route;
  srv.route = async (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    if (b.action === 'admin.capstone-journey') return r.fulfill({ json: { success: true, journey: { items: [], options: [], growth: null, baseline: null }, compare: null, rubric: [] } });
    return route(r);
  };
  await openReview(page, srv);
  await capTab(page, 'النسخ والسجل');
  const j = page.getByTestId('doc-journey-admin');
  await expect(j.getByTestId('journey-empty')).toContainText('لا خط أساس بعد');
  await expect(j.getByTestId('baseline-tools')).toHaveCount(0);
  await expect(j.getByTestId('baseline-reset')).toHaveCount(0);
});

// الوثيقة الحية، المرحلة الثانية: طلب التعديل قرار ثالث في لوحة القرار حين يفعّله البرنامج، بنطاق وفصول وموعد
test('الإدارة: «اطلب تعديلًا» قرار ثالث بفصول محددة وملاحظة لكل فصل وموعد، والخلاصة سببه', async ({ page }) => {
  const srv = reviewServer({ sponsorEmail: null, endorse: false, review: (s, b, capstone) => { s.status = 'returned'; return capstone(); },
    extend: (c) => ({ ...c, change_request: { enabled: true, chapters: [{ key: 'wbs', title: 'هيكل تجزئة العمل' }, { key: 'benefits-register', title: 'سجل المنافع' }], open: null } }) });
  await openReview(page, srv);
  await page.getByTestId('decision-request').click();
  const f = page.getByTestId('change-request-fields');
  await expect(f).toBeVisible();
  await expect(page.getByTestId('send-request')).toBeDisabled();
  await f.getByLabel('هيكل تجزئة العمل').check();
  await f.getByRole('textbox').first().fill('حدد مالكًا لكل حزمة عمل');
  await page.getByLabel('سبب التعديل وما المطلوب (إلزامي)').fill('الخطة تحتاج ملكية واضحة');
  await page.getByTestId('send-request').click();
  await page.getByRole('alertdialog').getByRole('button', { name: /^(قيّم|أرسل طلب التعديل)/ }).click();
  await expect.poll(() => srv.calls.find((c) => c.action === 'admin.capstone-review')).toMatchObject({
    participant_id: 'p1', decision: 'request', scope: 'chapters', chapters: ['wbs'], chapter_notes: { wbs: 'حدد مالكًا لكل حزمة عمل' }, note: 'الخطة تحتاج ملكية واضحة' });
  expect(srv.calls.find((c) => c.action === 'admin.capstone-review').due_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

test('المشارك: «مطلوب تعديله قبل» بفصوله وملاحظة خبيره، بلا معرّف ولا صاحب فعل', async ({ page }) => {
  const srv = participantServer();
  srv.s.ready = true;
  const base = srv.reply;
  srv.reply = (b) => (b.action === 'capstone.get' ? { ...base(b), capstone: { status: 'returned', status_title: 'معادة', summary: '', review: { note: 'الخطة تحتاج ملكية واضحة', notes: {}, by: 'advisor' } },
    sections: base(b).sections.map((x) => (x.key === 'benefits-register' ? { ...x, outside: true } : x)), summary_outside: true,
    change_request: { scope: 'chapters', reason: 'الخطة تحتاج ملكية واضحة', due_date: '2099-01-10', overdue: false, chapters: [{ key: 'wbs', title: 'هيكل تجزئة العمل', note: 'حدد مالكًا لكل حزمة عمل' }] } } : base(b));
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: srv.reply(JSON.parse(r.request().postData() || '{}')) }));
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-capstone-0000000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  const card = page.getByTestId('change-request');
  await expect(card).toBeVisible();
  await expect(card).toContainText('مطلوب تعديله قبل');
  await expect(card.getByRole('button', { name: 'هيكل تجزئة العمل' })).toBeVisible();
  await expect(card).toContainText('حدد مالكًا لكل حزمة عمل');
  await expect(card).not.toContainText('سجل المنافع');
  // تعليمات واحدة: كلام المستشار ثم المطلوب تحته، بلا التذييل العام
  const review = page.locator('.stp-now');
  await expect(review.locator('.cp-review')).toContainText('الخطة تحتاج ملكية واضحة');
  await expect(review.getByTestId('change-request')).toBeVisible();
  await expect(review).not.toContainText('عدّل الفصول ثم أعد التقديم');
  await expect(page.getByTestId('change-request')).toHaveCount(1);
  // الفصل خارج الطلب يُوسم مقفلًا على الخط، والملخص خارجه لا يُحرَّر (في الملحقات المطوية)
  await openRow(page, 'chapters');
  await expect(page.locator('.sp-node[data-chapter="benefits-register"]')).toContainText('مقفل');
  await expect(page.locator('.sp-node[data-chapter="summary"]')).toContainText('مقفل');
  await openRow(page, 'chapters');
  await page.locator('.sp-node[data-chapter="summary"]').click();
  await expect(page.getByTestId('summary-outside')).toBeAttached();
  await expect(page.locator('textarea[aria-labelledby="cp-summary-h"]')).toBeDisabled();
});

// الوثيقة الحية، المرحلة الثالثة: الرأي الآلي المقترح في كل بعد بعد اختيار المستوى ومطويًا، والاختلاف بمستويين يلزمه سطر سبب
test('الإدارة: الرأي الآلي مجمّعًا بعد تقدير الأبعاد كلها، والاختلاف بمستويين يحجب القبول حتى يُكتب سببه', async ({ page }) => {
  const ai = { status: 'ready', id: 'ai1', criteria: Object.fromEntries(RUBRIC.map((_, i) => [`k${i}`, { level: i === 0 ? 1 : 4, level_ar: i === 0 ? 'دون المطلوب' : 'متميز', evidence: ['نخفض زمن المعاملة إلى يومين'], gaps: ['لا مصدر للأرقام'], confidence: 'medium' }])) };
  const srv = reviewServer({ sponsorEmail: null, endorse: false, review: (s, b, capstone) => { s.status = 'approved'; return capstone(); }, extend: (c) => ({ ...c, ai }) });
  await openReview(page, srv);
  // قُدّرت الأبعاد كلها (openReview): يُكشف الرأي مجمّعًا في لوحة واحدة، ولا سطر «قيّم كل الأبعاد أولًا»
  await expect(page.getByTestId('ai-hint')).toHaveCount(0);
  await expect(page.getByTestId('ai-panel')).toBeVisible();
  await expect(page.getByTestId('ai-criterion')).toHaveCount(RUBRIC.length);
  // مطوي: الشاهد لا يظهر حتى يُفتح
  const first = page.getByTestId('ai-criterion').first();
  await expect(first.getByText('نخفض زمن المعاملة إلى يومين')).toBeHidden();
  await first.locator('summary').click();
  await expect(first.getByText('نخفض زمن المعاملة إلى يومين')).toBeVisible();
  await expect(page.getByTestId('ai-reason')).toHaveCount(1);
  const accept = page.getByRole('button', { name: 'قيّم واعتمد', exact: true });
  await expect(accept).toBeDisabled();
  // الاقتراب من الرأي بعد رؤيته لا يُسقط السبب: الاختيار الأول يُثبَّت ويُرسل، والشارة تقول إنه اختلف عن اختيارك الأول
  await expect(first).toContainText('يختلف عن اختيارك');
  await page.getByRole('radiogroup', { name: RUBRIC[0] }).getByRole('radio').first().click();
  await expect(page.getByTestId('ai-reason')).toHaveCount(1);
  await expect(first).toContainText('اختلف عن اختيارك الأول');
  await expect(accept).toBeDisabled();
  await page.getByTestId('ai-reason').fill('الربط بالهدف الأعلى صريح بمصدره');
  await accept.click();
  await page.getByRole('alertdialog').getByRole('button', { name: /^(قيّم|أرسل طلب التعديل)/ }).click();
  await expect.poll(() => srv.calls.find((c) => c.action === 'admin.capstone-review')).toMatchObject({ decision: 'accept', scores: { k0: 1 }, ai_reasons: { k0: 'الربط بالهدف الأعلى صريح بمصدره' } });
  const sent = srv.calls.find((c) => c.action === 'admin.capstone-review');
  expect(sent.ai_first.k0).toBe(4);
});

// الوثيقة الحية، المرحلة الرابعة: الرأي الثاني عند الاستثناء. المحفز يُبقي الاعتماد، والإدارة تسند خبيرًا غير الأول،
// وتقارن بُعدًا ببُعد، ثم تقرر بسبب مكتوب. لا يراه المشارك
test('الإدارة: الرأي الثاني يُسند إلى خبير آخر، ويُقارن بُعدًا ببُعد، ثم تقرر الإدارة بسبب مكتوب', async ({ page }) => {
  const compare = (second) => RUBRIC.map((title, i) => ({ key: `k${i}`, title, first: 3, ai: i === 0 ? 1 : 3, second: second ? (i === 0 ? 1 : 3) : null, first_ar: 'متقن', ai_ar: i === 0 ? 'دون المطلوب' : 'متقن', second_ar: second ? (i === 0 ? 'دون المطلوب' : 'متقن') : null, wide: !!second && i === 0, ai_wide: i === 0 }));
  const panel = { enabled: true, ready: true, eligible: true, pending: true, appeal_open: false, triggers: [{ key: 'ai_gap', label: 'اختلف الخبير والرأي الآلي بمستويين أو أكثر' }, { key: 'borderline', label: 'الدرجة على حافة العتبة' }],
    request: null, last: null, first: { id: 'a1', by: 'adv@x.sa', at: '2026-12-01T00:00:00Z', score: 75 }, opinion: null, compare: compare(false), decided: null,
    can_request: true, can_decide: true, experts: [{ id: 'e2', name: 'خبير ثانٍ' }], due_default: '2099-01-10' };
  const submitted = { ...panel, can_request: false, request: { id: 'r1', status: 'submitted', expert: { id: 'e2', name: 'خبير ثانٍ' }, due_date: '2099-01-10', triggers: panel.triggers },
    opinion: { scores: Object.fromEntries(RUBRIC.map((_, i) => [`k${i}`, i === 0 ? 1 : 3])), notes: {}, note: 'الأدلة أضعف مما قُدّر', by: 'second@x.sa', at: '2026-12-03T00:00:00Z' }, compare: compare(true) };
  // الصفحة تُقرأ من جديد بعد الإسناد، فالخادم المحاكى يحفظ ما أُسند
  let now = panel;
  const srv = reviewServer({ sponsorEmail: null, endorse: false, review: () => ({ success: true }), extend: (c) => ({ ...c, capstone: { status: 'accepted', revisions: 0, score: 75, scores: Object.fromEntries(RUBRIC.map((_, i) => [`k${i}`, 3])) }, second: now }) });
  const route = srv.route;
  srv.route = async (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    if (b.action === 'admin.capstone-second-request') { srv.calls.push(b); now = submitted; return r.fulfill({ json: { success: true, second: submitted } }); }
    if (b.action === 'admin.capstone-second-decide') { srv.calls.push(b); return r.fulfill({ json: { success: true, doc: { meta: { initiative: 'رقمنة خدمات المستفيدين', participant: { name: 'سارة الأحمد' } }, sections: [] }, capstone: { status: 'approved', revisions: 0, score: 50 }, readiness: 100, sections: sections(true), checks: [], leader: null, max_revisions: 1, rubric: [], second: { ...submitted, eligible: false, pending: false, can_decide: false, request: null, last: { ...submitted.request, status: 'decided' }, decided: { outcome: 'adjust', at: '2026-12-04T00:00:00Z', note: 'أُخذ بالرأي الثاني بعد مراجعة الأدلة' } } } }); }
    return route(r);
  };
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, srv.route);
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.evaluate(() => { location.hash = '#/leaders/capstones/p1'; });
  const box = page.getByTestId('second-opinion');
  await expect(box).toBeVisible();
  await expect(box.getByTestId('second-triggers')).toContainText('الدرجة على حافة العتبة');
  // الإسناد: خبير غير المراجع الأول من قائمة الخادم
  const assign = box.getByTestId('second-assign');
  await expect(assign.getByRole('button', { name: 'أسند الرأي الثاني' })).toBeDisabled();
  await box.getByTestId('second-expert').selectOption('e2');
  await assign.getByRole('button', { name: 'أسند الرأي الثاني' }).click();
  await expect.poll(() => srv.calls.find((c) => c.action === 'admin.capstone-second-request')).toMatchObject({ participant_id: 'p1', expert_id: 'e2', due_date: '2099-01-10' });
  await expect(box.getByTestId('second-request')).toContainText('وصل الرأي الثاني');
  // المقارنة بأسماء المستويات، والاختلاف بمستويين معلَّم
  const row = box.getByTestId('second-compare').locator('tbody tr').first();
  await expect(row).toContainText('متقن');
  await expect(row).toContainText('دون المطلوب');
  await expect(row).toContainText('يختلفان بمستويين أو أكثر');
  // القرار: التعديل يبدأ من الرأي الثاني، والسبب إلزامي
  const decide = box.getByTestId('second-decide');
  await decide.getByRole('radio', { name: 'عدّل التقييم' }).check();
  await expect(decide.getByRole('radiogroup', { name: RUBRIC[0] }).getByRole('radio', { name: `${RUBRIC[0]}: دون المطلوب` })).toHaveAttribute('aria-checked', 'true');
  await expect(box.getByTestId('second-decide-go')).toBeDisabled();
  await box.getByTestId('second-note').fill('أُخذ بالرأي الثاني بعد مراجعة الأدلة');
  await box.getByTestId('second-decide-go').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'عدّل الدرجات' }).click();
  await expect.poll(() => srv.calls.find((c) => c.action === 'admin.capstone-second-decide')).toMatchObject({ decision: 'adjust', note: 'أُخذ بالرأي الثاني بعد مراجعة الأدلة', scores: { k0: 1, k1: 3 } });
  await expect(page.getByTestId('second-decided')).toContainText('عُدّل التقييم');
});

// قرار الإدارة على درجة وثيقة (2026-12-29): بند «الرئيسية» يفتح موضع القرار، ومن أعطى الدرجة لا يحسم، والقرار بتعليل يصل المشارك
for (const same of [null, 'blocked']) test(`الإدارة: التظلّم من الدرجة ${same ? 'لا يحسمه من أعطاها' : 'يُفتح على موضع القرار ويُحسم بتعليل'}`, async ({ page }) => {
  const srv = reviewServer({ sponsorEmail: null, endorse: false, review: () => ({ success: true }), extend: (c) => ({ ...c, capstone: { status: 'accepted', revisions: 0, score: 55, scores: Object.fromEntries(RUBRIC.map((_, i) => [`k${i}`, 2])) },
    grade_wait: { kind: 'appeal', at: '2026-12-01T00:00:00Z', waited_days: 9, waiting: { over: true, limit: 3 } }, grade_same: same ? { state: same, part: 'grade' } : null,
    pass: { threshold: 60, below: true, score_line: 'درجة الوثيقة: 55 من 100', resubmit: {}, appeal: { status: 'open', reason: 'لم تُحتسب مؤشرات الفصل الثالث', at: '2026-12-01T00:00:00Z' } } }) });
  const route = srv.route;
  srv.route = async (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    if (b.action !== 'admin.capstone-appeal') return route(r);
    srv.calls.push(b);
    return r.fulfill({ json: { success: false, message: 'تعذّر الحفظ' } });
  };
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, srv.route);
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.goto(`${ADMIN}#/leaders/capstones/p1?at=grade`);
  await page.reload();
  const box = page.getByTestId('pass-panel');
  await expect(box).toBeFocused();
  await expect(box).toBeInViewport();
  await expect(box).toContainText('لم تُحتسب مؤشرات الفصل الثالث');
  await expect.poll(() => page.evaluate(() => window.location.hash)).not.toContain('at=grade');
  if (same) {
    await expect(box.getByTestId('appeal-same')).toBeVisible();
    await expect(box.getByTestId('appeal-decide')).toHaveCount(0);
    return;
  }
  await box.getByTestId('appeal-note').fill('راجعنا الأدلة والدرجة تعكسها');
  await box.getByTestId('appeal-decide-go').click();
  await expect.poll(() => srv.calls.find((c) => c.action === 'admin.capstone-appeal')).toMatchObject({ participant_id: 'p1', decision: 'uphold', note: 'راجعنا الأدلة والدرجة تعكسها' });
  // تعذّر الحفظ لا يضيع ما كُتب
  await expect(box.getByTestId('appeal-note')).toHaveValue('راجعنا الأدلة والدرجة تعكسها');
});

// المرحلة 4 من مصفوفة الوثيقة بحسب المستوى: بجانب كل فصل مستوى القائد في إطاره، وموقعه منه، ومعيار مستواه
test('المستشار: يرى مستوى الوثيقة وموقع كل فصل منه (مطلوب، اختياري، باقٍ) ومعيار مستواه', async ({ page }) => {
  const crit = [{ key: 'value', title: 'القيمة والدليل', anchor: 'منافع مميزة عن المخرجات، بمؤشرات قابلة للقياس' }];
  const lv = { 'initiative-charter': ['beginner', 'required'], wbs: ['beginner', 'kept'], 'benefits-register': ['beginner', 'optional'] };
  const srv = reviewServer({ sponsorEmail: 'khalid@jiha.sa', review: () => ({ success: true }),
    extend: (c) => ({ ...c, doc: { ...c.doc, review_levels: { level: 'beginner', chapters: [] } },
      sections: c.sections.map((x) => ({ ...x, level: lv[x.key][0], standing: lv[x.key][1], kept_fields: 0, criteria: crit })) }) });
  await openReview(page, srv);
  // مستوى الوثيقة باسمه في عمود الأرقام من «القرار» (التصميم المعتمد 2026-12-24)
  await expect(page.locator('.stg-dl > div').filter({ hasText: 'مستوى الوثيقة' })).toHaveText('مستوى الوثيقةتأسيسي');
  await page.screenshot({ path: process.env.P24_SHOTS ? `${process.env.P24_SHOTS}/p24-admin-level-meter.png` : test.info().outputPath('p24-admin-level-meter.png') });
  await capTab(page, 'الفصول');
  const row = (k) => page.locator(`.cps-secs li[data-chapter="${k}"]`);
  await expect(row('initiative-charter')).toContainText('مطلوب لمستواه');
  await expect(row('wbs')).toContainText('باقٍ مما كتبه قبل رفع مستواه');
  await expect(row('benefits-register')).toContainText('اختياري لمستواه');
  // معيار الإطار مرة واحدة في رأس الوحدة لا تحت كل فصل (قرار المالك 2026-12-06)، والتلميح على شارة المستوى باقٍ
  await page.getByTestId('chapters-order').click();
  await expect(page.getByTestId('frame-criteria').first()).toContainText('منافع مميزة عن المخرجات');
  await expect(row('benefits-register')).not.toContainText('منافع مميزة عن المخرجات');
  await expect(row('benefits-register').locator('.cps-lvl .la-chip').first()).toHaveAttribute('title', /منافع مميزة عن المخرجات/);
  await expect(row('wbs').locator('.la-chip').first()).toHaveText('تأسيسي');
});

test('المستشار: وثيقة بلا بريد راعٍ تُعتمد بقبوله مباشرة، بلا سبب يكتبه ولا طلب تأييد يفشل', async ({ page }) => {
  // المبادرة قد تكون افتراضية والراعي توضيح لا شرط (قرار المالك 2026-11-14)
  const srv = reviewServer({ sponsorEmail: null, review: (s, b, capstone) => { s.status = 'approved'; return capstone(); } });
  await openReview(page, srv);
  await expect(page.getByRole('note')).toContainText('لا راعٍ فعلي في بطاقة المبادرة');
  await expect(page.getByRole('button', { name: 'قيّم واطلب تأييد الراعي' })).toHaveCount(0);
  await expect(page.getByLabel(/اعتماد دون تأييد الراعي/)).toHaveCount(0);
  const accept = page.getByRole('button', { name: 'قيّم واعتمد دون راعٍ' });
  await expect(accept).toBeEnabled();
  await accept.click();
  await expect(page.getByRole('alertdialog')).toContainText('تُعتمد الوثيقة نهائيًا بقبولك، فلا راعٍ فعلي لها');
  await page.getByRole('alertdialog').getByRole('button', { name: /^(قيّم|أرسل طلب التعديل)/ }).click();
  await expect(page.getByText('اعتُمدت الوثيقة')).toBeVisible();
  expect(srv.calls.find((c) => c.action === 'admin.capstone-review')).toMatchObject({ decision: 'accept', waive_sponsor: '' });
  await expect(page.getByRole('button', { name: /قيّم واعتمد|قيّم واطلب/ })).toHaveCount(0);
});

// قرار المالك 2026-12-02: تأييد الراعي مطفأ افتراضيًا، فالقبول يعتمد بقرار المستشار وحده ولو كتب المشارك بريد راعٍ
test('المستشار: بتأييد الراعي مطفأ يعتمد قبوله الوثيقة، بلا خانة سبب ولا لوحة راعٍ', async ({ page }) => {
  const srv = reviewServer({ sponsorEmail: 'khalid@jiha.sa', endorse: false, review: (s, b, capstone) => { s.status = 'approved'; return capstone(); } });
  await openReview(page, srv);
  await expect(page.getByRole('note')).toContainText('الاعتماد للمراجع وحده');
  await expect(page.getByLabel(/اعتماد دون تأييد الراعي/)).toHaveCount(0);
  await page.getByRole('button', { name: 'قيّم واعتمد' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('تُعتمد الوثيقة بقبولك ودرجتها');
  await page.getByRole('alertdialog').getByRole('button', { name: /^(قيّم|أرسل طلب التعديل)/ }).click();
  await expect(page.getByText('اعتُمدت الوثيقة')).toBeVisible();
  expect(srv.calls.find((c) => c.action === 'admin.capstone-review')).toMatchObject({ decision: 'accept', waive_sponsor: '' });
  await expect(page.getByRole('heading', { name: 'تأييد الراعي' })).toHaveCount(0);
});

// التدقيق 2026-11-11 (admin-eval-9): سبب من حرف واحد كان يلغي التأكيد فيُعتمد نهائيًا بنقرة، والخادم يرفضه دون عشرة أحرف
test('المستشار: الاعتماد دون تأييد راعٍ له بريد يلزمه سبب بحد الخادم وتأكيد قبل الإرسال', async ({ page }) => {
  const srv = reviewServer({ sponsorEmail: 'khalid@jiha.sa', review: (s) => { s.status = 'approved'; return { success: true }; } });
  await openReview(page, srv);
  const waive = page.getByLabel(/اعتماد دون تأييد الراعي \(اختياري/);
  await waive.fill('x');
  const accept = page.getByRole('button', { name: 'قيّم واعتمد' });
  await expect(accept).toBeDisabled();
  await waive.fill('الراعي في إجازة طويلة، والجهة أكدت الرعاية بخطاب');
  await accept.click();
  const dlg = page.getByRole('alertdialog');
  await expect(dlg).toContainText('تُعتمد الوثيقة نهائيًا دون تأييد الراعي');
  await dlg.getByRole('button', { name: 'إلغاء' }).click();
  expect(srv.calls.some((c) => c.action === 'admin.capstone-review')).toBe(false);
  await accept.click();
  await page.getByRole('alertdialog').getByRole('button', { name: /^(قيّم|أرسل طلب التعديل)/ }).click();
  await expect.poll(() => srv.calls.find((c) => c.action === 'admin.capstone-review')).toMatchObject({ decision: 'accept', waive_sponsor: 'الراعي في إجازة طويلة، والجهة أكدت الرعاية بخطاب' });
});

test('المستشار: خطأ القبول يعيد تحميل الوثيقة، فلا يبقى نموذج مراجعة لحالة تغيرت على الخادم', async ({ page }) => {
  // خادم يكتب القبول ثم يفشل (حد البريد مثلًا): بعد الخطأ تظهر الوثيقة مقبولة بلوحة تأييد الراعي
  const srv = reviewServer({ sponsorEmail: 'khalid@jiha.sa', review: (s) => { s.status = 'accepted'; return { success: false, message: 'بلغت الرسائل حدها اليومي، وتصل بعد ساعات' }; } });
  await openReview(page, srv);
  await page.getByRole('button', { name: 'قيّم واطلب تأييد الراعي' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: /^(قيّم|أرسل طلب التعديل)/ }).click();
  await expect(page.getByText('بلغت الرسائل حدها اليومي، وتصل بعد ساعات')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'تأييد الراعي' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'إعادة للتحسين' })).toHaveCount(0);
  await expect.poll(() => srv.calls.filter((c) => c.action === 'admin.capstone').length).toBe(2);
});

test('الراعي: يقرأ ملخص المبادرة من رابطه ويؤيدها، والطلب بتعديل يلزمه ملاحظة', async ({ page }) => {
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const doc = { meta: { initiative: 'رقمنة خدمات المستفيدين', participant: { name: 'سارة الأحمد' }, org: { name: 'جهة التجربة' }, scope_title: 'مشروع', start: '2026-01-01', end: '2026-06-30' }, cost: { withContingency: 440000 }, sections: [{}, {}, {}] };
    const replies = { 'sponsor.get': { success: true, sponsor: 'د. خالد', doc }, 'sponsor.submit': { success: true, decision: 'endorsed' } };
    await route.fulfill({ json: replies[b.action] ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(`${APP}sponsor?t=tok-sponsor-00000000000000000000`);
  await expect(page.getByRole('heading', { name: /هل تؤيد مبادرة «رقمنة خدمات المستفيدين»/ })).toBeVisible();
  await expect(page.getByText('440,000 ريال')).toBeVisible();
  // المرحلة 0أ: الحقل يظهر بعد «اطلب تعديلًا»، وكل قرار يسأل بملخص في نافذة من الصفحة
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await page.getByRole('button', { name: 'اطلب تعديلًا' }).click();
  await page.getByRole('button', { name: 'أرسل طلب التعديل' }).click();
  await expect(page.getByText('اكتب ما الذي يعدّله قائد المبادرة')).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await page.getByRole('textbox').fill('وضّح مؤشرات الأثر');
  await page.getByRole('button', { name: 'أرسل طلب التعديل' }).click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('وضّح مؤشرات الأثر');
  await ask.getByRole('button', { name: 'تراجع' }).click();
  expect(calls.some((c) => c.action === 'sponsor.submit')).toBe(false);
  await page.getByRole('button', { name: 'أؤيد المبادرة' }).click();
  await expect(ask).toContainText('رقمنة خدمات المستفيدين');
  await expect(ask).toContainText('440,000 ريال');
  await ask.getByRole('button', { name: 'أؤيد المبادرة' }).click();
  await expect(page.getByText('سُجّل تأييدك، واعتُمدت الوثيقة.')).toBeVisible();
  expect(calls.find((c) => c.action === 'sponsor.submit')).toMatchObject({ t: 'tok-sponsor-00000000000000000000', decision: 'endorse' });
});

// المرحلة 17: جدول المبادرات (الأعمدة الفارغة تُطوى، NO_TITLE خافتًا، Missing بسببه، والصف كله يفتح الوثيقة)
test('المبادرات: الافتراض الفارغ ينتقل إلى أول عرض فيه وثائق، والأعمدة الفارغة مطوية، والصف يفتح بـEnter', async ({ page }) => {
  const caps = [
    { participant_id: 'p1', initiative: '', full_name: 'ليلى', organization: '', status: 'draft', readiness: null },
    { participant_id: 'p2', initiative: 'تحول رقمي', full_name: 'عمر', organization: 'وزارة', status: 'draft', readiness: 40 },
  ];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  const bodies = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    bodies.push(b);
    // رد قديم بلا عدادات (المرحلة 1أ): الشاشة تبقى في الوضع القديم وتصفّي في المتصفح
    const replies = { 'admin.orgs': { success: true, orgs: [], unassigned: {} }, 'admin.capstones': { success: true, capstones: caps } };
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مستشار', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.evaluate(() => { location.hash = '#/leaders/capstones'; });
  const table = page.locator('.cps-table');
  // توحيد الفلاتر (الخطوة 5): الافتراضي «قيد المراجعة» يبقى ولو كان فارغًا، فلا تبديل آلي، والمدير يختار «مسودة»
  await expect(page.locator('.flt-preset.on')).toContainText('قيد المراجعة');
  await expect(page.locator('.flt-auto')).toHaveText('');
  await page.locator('.flt-preset', { hasText: 'مسودة' }).click();
  await expect(table.locator('tbody tr')).toHaveCount(2);
  // الطلب يحمل الصفحة والدور (التصميم المعتمد 2026-12-24): القائمة تبدأ بما ينتظر قرارك، في الصفحة الأولى
  expect(bodies.find((b) => b.action === 'admin.capstones')).toMatchObject({ turn: 'mine', page: 1, per: 50 });
  // الأعمدة الخمسة غير المطوية، وعمود «الوثيقة» بزري العرض والتحميل (قرار المالك 2026-12-02)
  await expect(table.locator('thead th')).toHaveCount(6);
  await expect(table.locator('tr[data-row="p1"] .cps-untitled')).toHaveText('لم تُسمَّ بعد (ليلى)');
  await expect(table.locator('tr[data-row="p1"] td[data-col="org"] .la-missing')).toHaveAttribute('title', 'بلا جهة');
  await expect(table).not.toContainText('·');
  for (const w of [1280, 375]) {
    await page.setViewportSize({ width: w, height: 800 });
    await page.screenshot({ path: process.env.P17_SHOTS ? `${process.env.P17_SHOTS}/p17-capstones-${w}.png` : test.info().outputPath(`p17-capstones-${w}.png`), fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await table.locator('tr[data-row="p2"]').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/leaders\/capstones\/p2/);
});

// قرار المالك 2026-12-02: «اعتماد المقبولة المعلقة» زر للإدارة يعرض العدد أولًا، ثم تأكيد، ثم التنفيذ
test('الإدارة: اعتماد المقبولة المعلقة يعرض العدد ويستثني ما دون العتبة في مهلته، ثم يعتمد بعد التأكيد', async ({ page }) => {
  const calls = [];
  let left = 3;
  let windowLeft = 2;
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'admin.capstone-approve-pending') {
      if (b.dry === false) { const n = left + (b.include_appeal_window ? windowLeft : 0); left = 0; if (b.include_appeal_window) windowLeft = 0; return route.fulfill({ json: { success: true, approved: n, held: 1 + windowLeft } }); }
      return route.fulfill({ json: { success: true, count: left, held: 1 + windowLeft, appeal_window: windowLeft } });
    }
    const replies = { 'admin.orgs': { success: true, orgs: [], unassigned: {} }, 'admin.capstones': { success: true, capstones: [] } };
    return route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.evaluate(() => { location.hash = '#/leaders/capstones'; });
  const box = page.getByTestId('approve-pending');
  await expect(box).toContainText('3');
  await expect(box).toContainText('2 في نافذة التظلّم');
  await expect(box).toContainText('1 في مهلة إعادة التقديم أو التظلّم');
  await box.getByRole('button', { name: 'اعتماد المقبولة المعلقة' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('تُعتمد 3');
  await expect(page.getByRole('alertdialog')).toContainText('تُستثنى 2 ما زالت نافذة التظلّم مفتوحة لها');
  await page.getByRole('alertdialog').getByRole('button', { name: 'إلغاء' }).click();
  expect(calls.some((c) => c.action === 'admin.capstone-approve-pending' && c.dry === false)).toBe(false);
  // قرار المالك 2026-12-03: للإدارة اعتماد ما في نافذة التظلّم بتأكيد صريح يذكر عدده
  await box.getByTestId('approve-pending-window').click();
  await expect(page.getByRole('alertdialog')).toContainText('تُعتمد 5');
  await expect(page.getByRole('alertdialog')).toContainText('منها 2 ما زالت نافذة التظلّم مفتوحة لها');
  await page.getByRole('alertdialog').getByRole('button', { name: 'اعتمد 5' }).click();
  await expect(page.getByText('اعتُمدت 5')).toBeVisible();
  expect(calls.some((c) => c.action === 'admin.capstone-approve-pending' && c.dry === false && c.include_appeal_window === true)).toBe(true);
  await expect(page.getByTestId('approve-pending')).toHaveCount(0);
});
