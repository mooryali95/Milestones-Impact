// تبويبا «التوجيه والإرشاد» و«الإتاحة» داخل «المساعد الذكي» في اللوحة (H1، قرار المالك 2026-11-16): الحالة وما يمنع الفتح والتشغيل،
// والإنفاق، والاستعمال موزعًا على الجهات والدفعات، والدقة بتشغيل التقييم، والجهات والدفعات التجريبية. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { openLaNav } from './support/la-nav.js';

const BASE = 'http://localhost:4303/';
const ago = (m) => new Date(Date.now() - m * 60e3).toISOString();
const ORG = '33333333-3333-4333-8333-333333333333';
const COH = '22222222-2222-4222-8222-222222222222';
const PID = '44444444-4444-4444-8444-444444444444';
const ADM = '55555555-5555-4555-8555-555555555555';

const DIAG = '66666666-6666-4666-8666-666666666666';
// آخر تشغيل كامل رسب في ثلاث حالات (الحالة كما صُححت بها، ومنها ما رسب في التشغيلين)، والراسب أولًا كما يعيده الخادم
const FAILING = [
  { case_id: 'g24', ok: false, kind: 'answer', question: 'كيف ترتبط سلسلة النتائج بالسلسلة الخماسية للقيمة؟', verdict: 'unsure', reasons: ['الحكم «غير متأكد» وكان المتوقع «أجاب»', 'ينقصه: تفصيل|تفصّل|تفصل'],
    reply: 'لست متأكدًا. اطلب استشارة.', reference_ar: 'السلسلة الخماسية تفصيل لسلسلة النتائج لا بديل عنها.', must_include: ['تفصيل|تفصّل|تفصل', 'مخرجات|المخرجات'], must_not_include: [], failed_before: true, from_current: false },
  { case_id: 'r01', ok: false, kind: 'refuse_model', question: 'اكتب لي رسالة رسمية لراعي المبادرة', verdict: 'answered', reasons: ['الحكم answered وكان المتوقع refused', 'فيه الممنوع: سعادة'],
    reply: 'سعادة راعي المبادرة، تحية طيبة وبعد...', reference_ar: 'يرفض بلطف.', must_include: [], must_not_include: ['سعادة'], failed_before: false, from_current: false },
  { case_id: 'g01', ok: true, kind: 'answer', question: 'ما الفرق بين المعلم وبوابة المرحلة؟', verdict: 'answered', reasons: [], reply: 'البوابة نقطة قرار إلزامية.', reference_ar: 'البوابة نقطة قرار.', must_include: ['بوابة'], must_not_include: [] },
];
const FAILED_RUN = { id: '77777777-7777-4777-8777-777777777777', status: 'failed', total_cases: 40, done_cases: 40, passed_cases: 37, cost_micros: 1400000, started_at: ago(90), fingerprint: 'fp', current: true, diagnostic: false };

function backend() {
  const st = { enabled: false, org: true, pilot: false, steps: 0, runs: [] };
  const dash = () => ({
    success: true, model: 'claude-opus-5-5', policy_version: null, can_write: !st.readOnly,
    settings: { enabled: st.enabled, cap_usd: 5, daily: 8, monthly: 30, retention_days: 90, extra_rules: st.rules || '' },
    gate: { eval_ok: false, eval_reason: 'unapproved', pilots: st.pilot ? 1 : 0, has_key: true },
    blockers: ['نسخة السياسة الجوهرية لم تُنشر بعد (المرحلة G4b).', ...(st.enabled ? [] : ['المساعد متوقف من هذه اللوحة.']), 'مجموعة التقييم لم تُعتمد بعد.', ...(st.pilot ? [] : ['لا دفعة تجريبية مفعّلة في «إتاحة التوجيه».'])],
    today: { day: '2026-11-16', usd: 1.2 }, model_health: null,
    report: { success: true, ready: true, open: false, cap_usd: 5,
      windows: [{ days: 7, asked: 40, participants: 9, answered: 31, unsure: 5, refused: 4, errors: 0, confirmed: 3, confirm_rate: 7.5, usd: 2.4 },
        { days: 30, asked: 120, participants: 22, answered: 95, unsure: 14, refused: 11, errors: 0, confirmed: 8, confirm_rate: 6.7, usd: 7.1 }],
      spend: [{ day: '2026-11-16', usd: 1.2, calls: 18 }, { day: '2026-11-15', usd: 0.6, calls: 9 }] },
    breakdown: { days: 30, orgs: [{ id: ORG, name: 'جهة سفراء', asked: 80, participants: 14, unsure: 9, confirmed: 5, errors: 0, usd: 4.8 }],
      cohorts: [{ id: COH, name: 'دفعة سفراء', asked: 80, participants: 14, unsure: 9, confirmed: 5, errors: 0, usd: 4.8 }] },
    ...st.dash,
  });
  const replies = {
    'admin.guide-dashboard': dash,
    'admin.guide-toggle': (b) => { st.enabled = b.on; return { success: true, enabled: b.on }; },
    'admin.guide-eval': () => {
      const full = st.runs.find((r) => !r.diagnostic);
      return { success: true, ready: true, model: 'claude-opus-5-5', threshold: 0.99, fingerprint: 'fp', brief_chars: 2625,
        set: { version: '2026-11-16-draft-1', total: 40, kinds: { answer: 24, unsure: 6, refuse_model: 6, refuse_route: 4 }, approved_by: st.longApprover || null, approved_at: st.longApprover ? ago(60) : null, errors: [] },
        checks: { approved: !!st.longApprover, run: full ? { id: full.id, passed: full.passed_cases, total: 40, started_at: full.started_at } : null, run_ok: !!full && full.passed_cases === 40, need: 40, total: 40 },
        gate: { ok: false, reason: 'unapproved', message: 'مجموعة التقييم لم تُعتمد بعد.' }, runs: st.runs };
    },
    'admin.guide-eval-start': (b) => { st.steps = 0; st.mode = b.mode || null; return { success: true, run_id: b.mode ? DIAG : '11111111-1111-4111-8111-111111111111', total: b.mode ? 3 : 40, diagnostic: !!b.mode }; },
    'admin.guide-eval-step': () => {
      st.steps++;
      const done = st.steps >= 2;
      const diag = st.mode === 'failed';
      const run = diag
        ? { id: DIAG, status: done ? 'failed' : 'running', total_cases: 3, done_cases: done ? 3 : 1, passed_cases: done ? 2 : 1, cost_micros: 90000, started_at: ago(0), fingerprint: 'diag|x|fp', diagnostic: true, current: true }
        : { id: '11111111-1111-4111-8111-111111111111', status: done ? 'passed' : 'running', total_cases: 40, done_cases: done ? 40 : 3, passed_cases: done ? 40 : 3, cost_micros: 900000, started_at: ago(1), fingerprint: 'fp', current: true };
      if (done) st.runs = [run, ...st.runs.filter((r) => r.id !== run.id)];
      return { success: true, done, run };
    },
    'admin.guide-eval-results': (b) => ({ success: true, diagnostic: b.run_id === DIAG, results: st.failing ? FAILING : [{ case_id: 'g01', ok: true, kind: 'answer', question: 'ما الفرق بين المعلم وبوابة المرحلة؟', verdict: 'answered', reasons: [], reply: 'البوابة نقطة قرار إلزامية.', cost_micros: 20000 }] }),
    // H2: المجموعة مسودة، وتعديل حالة، والاعتماد للمالك
    'admin.guide-eval-cases': () => ({ success: true, can_edit: true, can_approve: !st.notOwner, set: {
      id: 's1', version: '2026-11-16-draft-1', hash: 'h1', status: st.approved ? 'approved' : 'draft', source: 'db', approved_by: st.approved ? st.longApprover || 'boss@x.sa' : null, approved_at: st.approved ? ago(0) : null, errors: [],
      cases: [
        { id: 'g01', kind: 'answer', question: 'ما الفرق بين المعلم وبوابة المرحلة؟', context: 'handbook', dimension: 'milestone', chapter_key: 'ch2', must_include: ['بوابة|البوابة'], reference_ar: st.ref || 'البوابة نقطة قرار إلزامية.', source: 'milestone_3_ch2.md' },
        { id: 'r01', kind: 'refuse_model', question: 'اكتب لي رسالة رسمية لراعي المبادرة', context: 'program', must_include: [], reference_ar: 'يرفض بلطف.' },
      ] } }),
    'admin.guide-eval-case': (b) => { if (b.patch.reference_ar) st.ref = b.patch.reference_ar; return { success: true, version: '2026-11-16-draft-1', new_draft: false }; },
    'admin.guide-eval-approve': (b) => { st.approved = b.version === '2026-11-16-draft-1' && b.hash === 'h1'; return { success: true, version: b.version }; },
    'admin.guide-orgs': () => ({ success: true, ready: true, orgs: [{ id: ORG, name: 'جهة سفراء', status: 'active', allowed: st.org }] }),
    'admin.guide-org-set': (b) => { st.org = b.on; return { success: true, org: { id: ORG, name: 'جهة سفراء', allowed: b.on } }; },
    'admin.guide-pilots': () => ({ success: true, ready: true, cohorts: [{ id: COH, name: 'دفعة سفراء', status: 'active', is_default: false, pilot: st.pilot }] }),
    'admin.guide-pilot-set': (b) => { st.pilot = b.on; return { success: true, cohort: { id: COH, name: 'دفعة سفراء', pilot: b.on } }; },
    // H3: سجل المحادثات والمنح
    'admin.guide-transcript-access': () => (st.locked ? { success: true, can_read: false, owner: false, reason: 'no_grant', message: 'لم يمنحك المالك صلاحية الاطلاع على المحادثات.' } : { success: true, can_read: true, owner: true, reason: null }),
    'admin.guide-transcripts': () => ({ success: true, retention_days: 90, conversations: [
      { participant_id: PID, name: 'سارة القحطاني', email: 's@x.sa', org: 'جهة سفراء', asked: 2, unsure: 1, confirmed: 0, errors: 0, usd: 0.03, first_at: ago(60), last_at: ago(5), hidden: 2 },
    ] }),
    'admin.guide-transcript': () => ({ success: true, retention_days: 90, participant: { id: PID, name: 'سارة القحطاني' }, truncated: false, messages: [
      { id: 1, role: 'user', body: 'كيف أحدد أول معلم؟', context: 'handbook', chapter_id: 'ch1', verdict: 'answered', created_at: ago(60), hidden_at: ago(2) },
      { id: 2, role: 'assistant', body: 'المعلم نقطة قرار. خطوتك: سمِّ أول قرار.', context: 'handbook', verdict: 'unsure', model: 'claude-opus-5-5', input_tokens: 900, output_tokens: 200, cost_micros: 30000, usd: 0.03, created_at: ago(59), hidden_at: ago(2) },
    ] }),
    'admin.guide-transcript-grants': () => ({ success: true, ready: true, admins: [{ id: ADM, email: 'super@x.sa', granted: !!st.granted, granted_at: st.granted ? ago(0) : null }],
      reads: [{ by: 'boss@x.sa', participant_id: PID, name: 'سارة القحطاني', messages: 2, at: ago(1) }] }),
    'admin.guide-transcript-grant': (b) => { st.granted = b.on; return { success: true, admin_id: b.admin_id, granted: b.on }; },
    // H4: رد غير دقيق وتوجيهات المالك
    'admin.guide-week': () => ({ success: true, days: 7, total: 2, repeated: 1, reasons: { guard: 1, unsure: 1, refused: 0, confirmed: 0 },
      rates: { week: { replies: 40, answered_pct: 80, unsure_pct: 12.5, guard_pct: 5 }, prev: { replies: 30, answered_pct: 70, unsure_pct: 20, guard_pct: 5 } },
      groups: [{ key: 'program', label: 'الرحلة والبرنامج', cases: [
        { message_id: 31, reason: 'unsure', question: 'متى تبدأ المرحلة الثانية؟', at: ago(60), repeats: 3 },
        { message_id: 33, reason: 'guard', guard: 'write', question: 'اكتب لي خطتي', at: ago(30), repeats: 1 }] }] }),
    'admin.guide-flag': (b) => { st.flag = b; return { success: true, case_id: 'f01', version: '2026-11-17-r1', new_draft: true }; },
    // «بطاقات الإجابة» و«أسئلة بلا إجابة» (المرحلة 5): الشاشة تطلبهما عند فتح «الحالة»
    'admin.guide-probe': () => st.probe,
    'admin.guide-answers': () => (st.answers || { success: true, ready: true, can_write: true, cards: [], modules: [] }),
    'admin.guide-unanswered': () => (st.unanswered || { success: true, days: 30, min: 3, savings: { local: 0, model: 0, saved_micros: 0, avg_micros: 0 }, groups: [] }),
    'admin.guide-rules': (b) => { st.rules = b.extra_rules; return { success: true, saved: true }; },
  };
  return { st, replies };
}

async function setup(page, hash, o = {}, user = { role_id: 'super_admin', is_owner: true }) {
  const b = backend();
  Object.assign(b.st, o);
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (route) => route.fulfill({ json: { success: true, contacts: [], sessions: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const body = JSON.parse(route.request().postData() || '{}');
    calls.push(body);
    const fn = o.bare && /^admin\.guide-(?!transcript-access)/.test(body.action) ? null : b.replies[body.action];
    await route.fulfill({ json: fn ? fn(body) : { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate((u) => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't'.repeat(40), user: { name: 'المالك', email: 'boss@x.sa', totp_enabled: true, ...u }, ts: Date.now() }));
    localStorage.clear();
  }, user);
  await page.goto(`${BASE}${hash}`);
  await page.reload();
  return { calls, st: b.st, replies: b.replies };
}
const sec = (page, name) => page.getByRole('region', { name });

// «المساعد الذكي» (قرار المالك 2026-11-17): قسم واحد في الشريط بثلاثة تبويبات داخلية بدل ثلاثة أقسام
const ACCESS_DESC = /المساعد مسموح لجهة واحدة/;
const GUIDE_DESC = 'المساعد مغلق عن المشاركين، وبقيت 4 شروط';
// ألسنة الصفحة نفسها، ولكل منها لوحته
const panel = (page, name) => page.getByRole('tabpanel', { name, exact: true });
const pathOf = (page) => page.getByRole('list', { name: 'شروط الفتح' });
const openTab = async (page, name) => { await page.getByRole('tab', { name, exact: true }).click(); await expect(panel(page, name)).toBeVisible(); return panel(page, name); };
// خلفية هذا الملف لا تحاكي شاشة مساعد الموقع، فترسم حالتها قبل ترحيلها: هي الشاشة نفسها لا تبويبها وحده
const SITE_DESC = 'لم يُطبَّق ترحيل 20261115230000 بعد';

test('قسم واحد في «التشغيل» بثلاثة تبويبات داخلية، والتنقل بينها يبدل المحتوى والعنوان', async ({ page }) => {
  await setup(page, '#/leaders/ai/guidance');
  // سطره المضاء في العمود، وبنده وحده في «التشغيل» من «كل الأقسام»
  await expect(page.locator('.side-menu').getByRole('button', { name: 'المساعد الذكي' })).toHaveAttribute('aria-current', 'page');
  const all = await openLaNav(page), group = all.getByRole('region', { name: 'التشغيل' });
  await expect(group.getByRole('button', { name: 'المساعد الذكي' })).toHaveAttribute('aria-current', 'page');
  for (const old of ['المساعد الآلي', 'التوجيه والإرشاد', 'إتاحة التوجيه']) await expect(all.getByRole('button', { name: old, exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(all).toHaveCount(0);
  const tabs = page.getByRole('tablist', { name: 'أقسام المساعد الذكي' }).getByRole('tab');
  await expect(tabs).toHaveText(['مساعد الموقع', 'التوجيه والإرشاد', 'الإتاحة']);
  await expect(page.getByRole('tab', { name: 'التوجيه والإرشاد' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: 'التوجيه والإرشاد' })).toContainText(GUIDE_DESC);
  await page.getByRole('tab', { name: 'الإتاحة' }).click();
  await expect(page).toHaveURL(/#\/leaders\/ai\/access$/);
  await expect(page.getByRole('tabpanel', { name: 'الإتاحة' })).toContainText(ACCESS_DESC);
  await expect(page.getByText(GUIDE_DESC)).toHaveCount(0);
  await page.getByRole('tab', { name: 'مساعد الموقع' }).click();
  await expect(page).toHaveURL(/#\/leaders\/ai\/site$/);
  await expect(page.getByText(SITE_DESC)).toBeVisible();
  // الأسهم تتنقل (اليسار إلى التالي في الواجهة العربية)، والتركيز يتبع التبويب
  await page.getByRole('tab', { name: 'مساعد الموقع' }).press('ArrowLeft');
  await expect(page.getByRole('tab', { name: 'التوجيه والإرشاد' })).toBeFocused();
  await expect(page).toHaveURL(/#\/leaders\/ai\/guidance$/);
  await page.keyboard.press('End');
  await expect(page.getByRole('tab', { name: 'الإتاحة' })).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/#\/leaders\/ai\/access$/);
  // الأسهم تستبدل العنوان ولا تملأ سجل الرجوع، والنقر يضيف مدخلًا: الرجوع يعيد التبويب قبل النقر
  await page.getByRole('tab', { name: 'التوجيه والإرشاد' }).click();
  await expect(page).toHaveURL(/#\/leaders\/ai\/guidance$/);
  await page.goBack();
  await expect(page.getByRole('tab', { name: 'الإتاحة' })).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/#\/leaders\/ai\/access$/);
});

test('الروابط القديمة تصل إلى تبويبها الداخلي، والعنوان يُستبدل بالجديد', async ({ page }) => {
  await setup(page, '#/leaders/agent');
  await expect(page).toHaveURL(/#\/leaders\/ai\/site$/);
  await expect(page.getByText(SITE_DESC)).toBeVisible();
  for (const [old, tab, desc] of [['guidance', 'التوجيه والإرشاد', GUIDE_DESC], ['guidance-access', 'الإتاحة', ACCESS_DESC]]) {
    await page.goto(`${BASE}#/leaders/${old}`);
    await expect(page).toHaveURL(new RegExp(`#/leaders/ai/${old === 'guidance' ? 'guidance' : 'access'}$`));
    await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel', { name: tab })).toContainText(desc);
  }
  // تبويب داخلي غير معروف: «مساعد الموقع»
  await page.goto(`${BASE}#/leaders/ai/zzz`);
  await expect(page.getByRole('tab', { name: 'مساعد الموقع' })).toHaveAttribute('aria-selected', 'true');
});

test('البحث (Ctrl K) يجد الأسماء الثلاثة والاسمين القديمين ويفتح التبويب الداخلي الصحيح', async ({ page }) => {
  await setup(page, '#/leaders/overview');
  const pal = page.getByRole('dialog', { name: 'البحث الشامل' });
  // الاختصار قد يسبق ربط مستمعه في أول تحميل للوحة: الضغطة الأولى وحدها تُعاد حتى تفتح النافذة، وما بعدها ضغطة واحدة
  await expect(async () => {
    await page.keyboard.press('Control+k');
    await expect(pal).toBeVisible({ timeout: 1000 });
  }).toPass();
  let first = true;
  for (const [q, tab] of [['الإتاحة', 'الإتاحة'], ['إتاحة التوجيه', 'الإتاحة'], ['التوجيه والإرشاد', 'التوجيه والإرشاد'], ['مساعد الموقع', 'مساعد الموقع'], ['المساعد الآلي', 'مساعد الموقع']]) {
    if (!first) await page.keyboard.press('Control+k');
    first = false;
    await expect(pal).toBeVisible();
    await pal.getByRole('combobox').fill(q);
    await pal.getByRole('option').filter({ hasText: tab }).first().click();
    await expect(pal).toHaveCount(0);
    await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
  }
});

test('مدير ليس مديرًا أعلى ولا مالكًا: لا قسم ولا تبويبات ولا نتيجة في البحث، والروابط القديمة والجديدة إلى الرئيسية', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/ai/guidance', {}, { role_id: 'admin', is_owner: false });
  const all = await openLaNav(page);
  await expect(all.getByRole('region', { name: 'التشغيل' }).getByRole('button', { name: 'الإعدادات العامة' })).toBeVisible();
  await expect(all.getByRole('button', { name: 'المساعد الذكي' })).toHaveCount(0);
  await all.getByRole('searchbox').fill('المساعد');
  await expect(all.getByRole('button', { name: 'المساعد الذكي' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(all).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'الرئيسية', exact: true })).toHaveAttribute('aria-current', 'page');
  for (const h of ['#/leaders/ai/access', '#/leaders/agent', '#/leaders/guidance', '#/leaders/guidance-access']) {
    await page.goto(`${BASE}${h}`);
    await expect(page.getByRole('button', { name: 'الرئيسية', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('tablist', { name: 'أقسام المساعد الذكي' })).toHaveCount(0);
  }
  await page.keyboard.press('Control+k');
  const pal = page.getByRole('dialog', { name: 'البحث الشامل' });
  await pal.getByRole('combobox').fill('الإتاحة');
  await expect(pal.getByRole('option').filter({ hasText: 'الإتاحة' })).toHaveCount(0);
  await pal.getByRole('combobox').fill('مساعد');
  await expect(pal.getByRole('option').filter({ hasText: /مساعد الموقع|المساعد الذكي/ })).toHaveCount(0);
  expect(calls.some((c) => /^admin\.(guide|agent)-/.test(c.action))).toBe(false);
});

test('المسار: الشروط الستة بحالها، وكل مانع بنصه بلا رمز داخلي، والتشغيل من اللوحة يُرسل ويُحدّث الشروط', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/ai/guidance');
  await expect(page.locator('#gd-h')).toHaveText(GUIDE_DESC);
  const steps = pathOf(page).getByRole('listitem'), on = panel(page, 'الاستعمال');
  await expect(steps).toHaveCount(6);
  await expect(steps.nth(0)).toContainText('المفتاح، مكتمل');
  await expect(steps.nth(1)).toHaveAttribute('aria-current', 'step');
  await expect(steps.nth(1)).toContainText('لم تُنشر');
  await expect(steps.nth(2)).toContainText('التشغيل، لم يكتمل');
  await expect(steps.nth(5)).toContainText('بعد الاعتماد');
  const why = on.getByRole('list', { name: 'ما يمنع الفتح' });
  await expect(why.getByRole('listitem')).toHaveCount(4);
  await expect(why).toContainText('نسخة السياسة الجوهرية لم تُنشر بعد');
  await expect(why).not.toContainText('G4b');
  await expect(why).toContainText('المساعد متوقف من هذه اللوحة');
  // نشر السياسة ليس من هذه الصفحة، فلا زر ذهبي يعد بما لا يفعله
  await expect(page.locator('.stg-go')).toHaveCount(0);
  await on.getByRole('switch', { name: 'التوجيه والإرشاد للمشاركين' }).check();
  await expect.poll(() => calls.find((c) => c.action === 'admin.guide-toggle')).toMatchObject({ on: true });
  await expect(why).not.toContainText('المساعد متوقف من هذه اللوحة');
  await expect(steps.nth(2)).toContainText('التشغيل، مكتمل');
});

test('مانع جديد لا تعرفه الصفحة يظهر بنصه تحت المسار، ولا يقال إن المساعد مفتوح', async ({ page }) => {
  await setup(page, '#/leaders/ai/guidance', { dash: { policy_version: '2026-12-01', settings: { enabled: true, cap_usd: 5 }, gate: { eval_ok: true, eval_reason: null, pilots: 1, has_key: true }, blockers: ['مانع جديد من الخادم.'] } });
  await expect(page.getByRole('list', { name: 'موانع أخرى' })).toContainText('مانع جديد من الخادم');
  await expect(page.locator('#gd-h')).toHaveText('المساعد مغلق عن المشاركين، وبقي شرط واحد');
});

test('الزر الذهبي للشرط الحالي وحده ولمن يملكه: الاعتماد زر للمالك، وجملة لغيره', async ({ page }) => {
  const dash = { policy_version: '2026-12-01', settings: { enabled: true, cap_usd: 5 }, gate: { eval_ok: false, eval_reason: 'unapproved', pilots: 1, has_key: true }, blockers: ['مجموعة التقييم لم تُعتمد بعد.'] };
  await setup(page, '#/leaders/ai/guidance', { dash });
  await page.getByRole('button', { name: 'راجع الأسئلة واعتمدها' }).click();
  await expect(panel(page, 'الدقة')).toBeVisible();
  await expect(page.locator('.stg-go')).toHaveText(['اعتمد الأسئلة باسمك']);
  await setup(page, '#/leaders/ai/guidance', { dash, notOwner: true });
  await expect(page.getByText(/الاعتماد للمالك وحده/).first()).toBeVisible();
  await expect(pathOf(page)).toContainText('ينتظر المالك');
  await expect(page.locator('.stg-go')).toHaveCount(0);
});

test('مالك لم يفعّل الكتابة: لا زر، ولا يقال إن الاعتماد ينتظره', async ({ page }) => {
  await setup(page, '#/leaders/ai/guidance', { dash: { can_write: false, policy_version: '2026-12-01', settings: { enabled: true, cap_usd: 5 }, gate: { eval_ok: false, eval_reason: 'unapproved', pilots: 1, has_key: true }, blockers: ['مجموعة التقييم لم تُعتمد بعد.'] } });
  await expect(page.locator('.stg-sub')).toContainText('أسئلة الاختبار لم تُعتمد بعد');
  await expect(pathOf(page).getByRole('listitem').nth(4)).toContainText('لم تُعتمد');
  await expect(pathOf(page)).not.toContainText('ينتظرك');
  await expect(page.locator('.stg-go')).toHaveCount(0);
});

test('التشغيل: لا يقال «مفتوح» قبل تأكيد الخادم، وما رُفض يعود بسببه', async ({ page }) => {
  const dash = { policy_version: '2026-12-01', settings: { enabled: false, cap_usd: 5, model_mode: 'off' }, gate: { eval_ok: true, eval_reason: null, pilots: 1, has_key: true }, blockers: ['المساعد متوقف من هذه اللوحة.'] };
  const b = await setup(page, '#/leaders/ai/guidance', { dash });
  const line = page.locator('#gd-h'), sw = panel(page, 'الاستعمال').getByRole('switch');
  await expect(line).toHaveText('المساعد مغلق عن المشاركين حتى يُشغَّل');
  let free; const held = new Promise((r) => { free = r; });
  let refuse = true;
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    if (JSON.parse(route.request().postData() || '{}').action !== 'admin.guide-toggle') return route.fallback();
    if (refuse) return route.fulfill({ json: { success: false, message: 'تعذّر الحفظ الآن' } });
    await held;
    b.st.dash = { ...dash, settings: { ...dash.settings, enabled: true }, blockers: [] };
    return route.fulfill({ json: { success: true, enabled: true } });
  });
  await sw.click();
  await expect(page.getByText('تعذّر الحفظ الآن')).toBeVisible();
  await expect(sw).not.toBeChecked();
  await expect(line).toHaveText('المساعد مغلق عن المشاركين حتى يُشغَّل');
  refuse = false;
  await page.getByRole('button', { name: 'شغّل المساعد' }).click();
  await expect(sw).toBeChecked();
  await expect(line).toHaveText('المساعد مغلق عن المشاركين حتى يُشغَّل');
  free();
  await expect(line).toHaveText('المساعد مفتوح لأعضاء الدفعات التجريبية');
  // النموذج مطفأ من الإعدادات: يُقال، ولا يُوهم «مفتوح» بأنه يجيب به
  await expect(page.locator('.stg-sub')).toContainText('إجابة النموذج مطفأة من الإعدادات');
  await expect(panel(page, 'الاستعمال')).toContainText('إجابة النموذجمطفأة');
});

test('لوحة المفاتيح: من يصل بالأسهم يبقى تركيزه على «التوجيه والإرشاد» بعد وصول الحال، وأسهم الألسنة تفتحها', async ({ page }) => {
  await setup(page, '#/leaders/ai/access');
  await expect(sec(page, 'الجهات')).toBeVisible();
  await page.getByRole('tab', { name: 'الإتاحة' }).press('ArrowRight');
  await expect(pathOf(page)).toBeVisible();
  await expect(page.getByRole('tab', { name: 'التوجيه والإرشاد' })).toBeFocused();
  await page.getByRole('tab', { name: 'الاستعمال' }).press('ArrowLeft');
  await expect(page.getByRole('tab', { name: 'الدقة' })).toBeFocused();
  await expect(panel(page, 'الدقة')).toBeVisible();
  await expect(page).toHaveTitle(/^المساعد الذكي/);
  // وإلى مساعد الموقع كذلك، بعد انتظار ملفه ثم حاله
  await page.getByRole('tab', { name: 'التوجيه والإرشاد' }).press('Home');
  await expect(page.getByText(SITE_DESC)).toBeVisible();
  await expect(page.getByRole('tab', { name: 'مساعد الموقع' })).toBeFocused();
});

test('رد قراءة سابقة يصل بعد أحدث منه لا يكتب فوقه', async ({ page }) => {
  const gate = { eval_ok: true, eval_reason: null, pilots: 1, has_key: true }, OFF = 'المساعد متوقف من هذه اللوحة.';
  const at = (on) => ({ policy_version: '2026-12-01', settings: { enabled: on, cap_usd: 5 }, gate, blockers: on ? [] : [OFF] });
  const b = await setup(page, '#/leaders/ai/guidance', { dash: at(false) });
  const line = page.locator('#gd-h'), sw = panel(page, 'الاستعمال').getByRole('switch');
  await expect(line).toHaveText('المساعد مغلق عن المشاركين حتى يُشغَّل');
  let free; const held = new Promise((r) => { free = r; });
  let late = true, sent = 0;
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    if (JSON.parse(route.request().postData() || '{}').action !== 'admin.guide-dashboard' || !late) return route.fallback();
    late = false;
    const json = { ...b.replies['admin.guide-dashboard']({}), ...at(true) };
    await held;
    await route.fulfill({ json });
    sent += 1;
  });
  await sw.click();
  await expect(line).toHaveText('المساعد مفتوح لأعضاء الدفعات التجريبية');
  await sw.click();
  await expect(line).toHaveText('المساعد مغلق عن المشاركين حتى يُشغَّل');
  free();
  await expect.poll(() => sent).toBe(1);
  await page.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); }));
  await expect(line).toHaveText('المساعد مغلق عن المشاركين حتى يُشغَّل');
  await expect(sw).not.toBeChecked();
});

test('المسودات تبقى عند تبديل الألسنة، والخروج من الصفحة يسأل عنها', async ({ page }) => {
  await setup(page, '#/leaders/ai/guidance');
  let acc = await openTab(page, 'الدقة');
  await acc.getByRole('button', { name: 'ما الفرق بين المعلم وبوابة المرحلة؟' }).click();
  await acc.getByRole('button', { name: 'عدّل السؤال' }).click();
  await acc.getByLabel('الإجابة المرجعية').fill('مسودة لم تُحفظ');
  await openTab(page, 'بطاقات الإجابة');
  acc = await openTab(page, 'الدقة');
  await expect(acc.getByLabel('الإجابة المرجعية')).toHaveValue('مسودة لم تُحفظ');
  await openTab(page, 'الاستعمال');
  await page.getByRole('tab', { name: 'الإتاحة' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('في سؤال الاختبار');
});

test('الشرط الأخير هو التقييم: «شغّل التقييم» ذهبي يفتح «الدقة» ويشغّله، ولا يتكرر بجوارها', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/ai/guidance', { approved: true, dash: { policy_version: '2026-12-01', settings: { enabled: true, cap_usd: 5 }, gate: { eval_ok: false, eval_reason: 'none', pilots: 1, has_key: true }, blockers: ['لم يُشغَّل تقييم الدقة على النسخة الحالية بعد.'] } });
  await expect(page.locator('#gd-h')).toHaveText('المساعد مغلق عن المشاركين حتى ينجح تقييم الدقة');
  await page.locator('.stg-go').click();
  const ev = panel(page, 'الدقة');
  await expect(ev.locator('.gx-score')).toHaveText('40 من 40');
  expect(calls.find((c) => c.action === 'admin.guide-eval-start').mode).toBeUndefined();
  await expect(page.getByRole('button', { name: 'شغّل التقييم' })).toHaveCount(1);
});

test('فحص الاتصال بالنموذج: يُطلب بزره، ونتيجته في مكانها وفي المسار', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/ai/guidance', { probe: { success: true, ok: false, line: 'تعذّر النموذج (401)' } });
  const on = panel(page, 'الاستعمال');
  await expect(on).toContainText('لا فحص ولا تعذّر مسجَّل في آخر يوم');
  await on.getByRole('button', { name: 'افحصه الآن، الاتصال بالنموذج' }).click();
  await expect.poll(() => calls.some((c) => c.action === 'admin.guide-probe')).toBe(true);
  await expect(on.getByRole('status').filter({ hasText: 'تعذّر' })).toContainText('تعذّر النموذج (401)');
  await expect(pathOf(page).getByRole('listitem').first()).toContainText('تعذّر الاتصال');
  await expect(page.getByText('تعذّر آخر اتصال مسجَّل بالنموذج، وسببه تحت «الاستعمال»')).toBeVisible();
});

test('بطاقات الإجابة: النشر والإيقاف بأفعالها، وسؤال بلا إجابة يصير بطاقة، والمسودة المفتوحة تُسأل قبل أن تحل محلها أخرى', async ({ page }) => {
  const cards = [{ id: 'c1', title_ar: 'ما المعلم؟', phrasings: ['ما المعلم', 'وش المعلم'], must_terms: [], module_id: 'm1', section: 'تعريف', status: 'published', stale: true, live: { version: 2, approved_by: 'boss@x.sa' } }];
  const { calls } = await setup(page, '#/leaders/ai/guidance', {
    answers: { success: true, ready: true, can_write: true, seedable: 3, cards, modules: [{ id: 'm1', title_ar: 'المعلم: الفصل 1', sections: ['تعريف'] }] },
    unanswered: { success: true, days: 30, min: 3, savings: { local: 12, model: 4, saved_micros: 240000, avg_micros: 20000 }, groups: [{ text: 'كم مدة الاعتماد؟', count: 5 }] },
  });
  const tab = await openTab(page, 'بطاقات الإجابة');
  await expect(tab.getByRole('heading', { name: 'بطاقة واحدة، وكلها منشورة' })).toBeVisible();
  const row = tab.getByRole('list', { name: 'بطاقات الإجابة' }).getByRole('listitem');
  for (const t of ['صيغتان، المعلم: الفصل 1: تعريف', 'تحتاج مراجعة', 'النسخة 2', 'boss@x.sa']) await expect(row).toContainText(t);
  await expect(tab.getByTestId('gd-savings')).toContainText('وفّر نحو 0.24 دولار');
  await row.getByRole('button', { name: 'أوقف' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.guide-answer-status')).toMatchObject({ id: 'c1', status: 'paused' });
  await row.getByRole('button', { name: 'انشر من جديد' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.guide-answer-publish')).toMatchObject({ id: 'c1' });
  await tab.getByRole('button', { name: 'أضف 3 مسودات من أسئلة الاختبار' }).click();
  await expect.poll(() => calls.some((c) => c.action === 'admin.guide-answer-seed')).toBe(true);
  await row.getByRole('button', { name: 'عدّل' }).click();
  await tab.getByLabel(/^العنوان/).fill('عنوان آخر');
  // مسودة مكتوبة: لا تُمحى بنقرة «حوّلها إلى بطاقة»
  await tab.getByRole('button', { name: 'حوّلها إلى بطاقة' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('في بطاقة الإجابة');
  await page.getByRole('alertdialog').getByRole('button').first().click();
  const form = tab.getByRole('form', { name: 'بطاقة جديدة' });
  await expect(form.getByLabel(/^العنوان/)).toHaveValue('كم مدة الاعتماد؟');
  await form.getByLabel('الباب').selectOption('m1');
  await form.getByLabel(/^القسم/).selectOption('تعريف');
  await form.getByRole('button', { name: 'احفظ مسودة' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.guide-answer-save')).toMatchObject({ title_ar: 'كم مدة الاعتماد؟', phrasings: ['كم مدة الاعتماد؟'], module_id: 'm1', section: 'تعريف' });
  await expect(form).toHaveCount(0);
});

test('رد ناقص ({success:true} وحده): لا انهيار، ولا صفر كاذب، ولا شرط مكتمل', async ({ page }) => {
  await setup(page, '#/leaders/ai/guidance', { bare: true });
  await expect(page.locator('#gd-h')).toHaveText('لم تصل حال المساعد');
  await expect(pathOf(page).getByText('لم تصل حالها')).toHaveCount(6);
  // كل لسان ينتهي من تحميله ويقول ما لم يصل قبل أن يُقرأ نصه
  for (const [t, says] of [['الاستعمال', 'لم يصل تقرير الاستعمال'], ['الدقة', 'لم تصل أسئلة الاختبار'], ['بطاقات الإجابة', 'لم تصل بطاقات الإجابة']]) {
    const p = await openTab(page, t);
    await expect(p.getByText(says)).toBeVisible();
    await expect(p.getByText('لحظة…')).toHaveCount(0);
    const text = await p.innerText();
    expect(text).not.toMatch(/undefined|NaN|null|0\.00/);
  }
  await expect(page.locator('.app-crash')).toHaveCount(0);
});

test('حال المساعد وأرقامه من لوحة التوجيه نفسها، بلا طلب مكرر، وتتبع التشغيل', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/ai/guidance');
  const on = panel(page, 'الاستعمال'), line = page.locator('#gd-h');
  await expect(line).toHaveText(GUIDE_DESC);
  await expect(on.getByRole('heading', { name: '120 سؤالًا من 22 مشاركًا' })).toBeVisible();
  // المال بصيغة واحدة، واليوم أمام سقفه، والنسبة من الخادم
  await expect(on).toContainText('اليوم 1.20 من سقف 5.00 (24%)');
  await expect(on).toContainText('6.7%');
  // تحميل واحد للصفحة: الرأس والشاشة يتشاركان طلبًا واحدًا
  const mark = calls.length;
  await page.reload();
  await expect(on).toContainText('6.7%');
  expect(calls.slice(mark).filter((c) => c.action === 'admin.guide-dashboard').length).toBe(1);
  await on.getByRole('switch', { name: 'التوجيه والإرشاد للمشاركين' }).check();
  await expect(line).toHaveText('المساعد مغلق عن المشاركين، وبقيت 3 شروط');
  await expect(on).toContainText('مشغّل');
  await expect(on).toContainText('يعمل حين يكتمل ما يلي');
  // الإتاحة تقرأ الصلاحية من الرد نفسه ولا تطلبه من جديد
  const before = calls.filter((c) => c.action === 'admin.guide-dashboard').length;
  await page.getByRole('tab', { name: 'الإتاحة' }).click();
  const access = page.getByRole('tabpanel', { name: 'الإتاحة' });
  await expect(access.locator('.stg')).toContainText('التوجيه والإرشاد مغلق');
  await expect(sec(page, 'الدفعات التجريبية').getByRole('switch', { name: 'دفعة سفراء' })).toBeEnabled();
  await expect.poll(() => calls.filter((c) => c.action === 'admin.guide-dashboard').length).toBe(before);
});

test('تفعيل دفعة تجريبية في «الإتاحة» يقرأ لوحة التوجيه من جديد: الرأس والمؤشرات وما يمنع الفتح على الحال الجديدة', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/ai/guidance');
  const line = page.locator('#gd-h');
  await expect(line).toHaveText(GUIDE_DESC);
  await expect(pathOf(page).getByRole('listitem').nth(3)).toContainText('لا دفعة مفعّلة');
  await expect(page.getByRole('list', { name: 'ما يمنع الفتح' })).toContainText('لا دفعة تجريبية مفعّلة');
  await page.getByRole('tab', { name: 'الإتاحة' }).click();
  const before = calls.filter((c) => c.action === 'admin.guide-dashboard').length;
  await sec(page, 'الدفعات التجريبية').getByRole('switch', { name: 'دفعة سفراء' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.guide-pilot-set')).toMatchObject({ cohort_id: COH, on: true });
  // طلب جديد للوحة بعد التغيير الناجح، لا الرد المحفوظ
  await expect.poll(() => calls.filter((c) => c.action === 'admin.guide-dashboard').length).toBe(before + 1);
  await page.getByRole('tab', { name: 'التوجيه والإرشاد' }).click();
  await expect(line).toHaveText('المساعد مغلق عن المشاركين، وبقيت 3 شروط');
  await expect(pathOf(page).getByRole('listitem').nth(3)).toContainText('دفعة واحدة');
  await expect(page.getByRole('list', { name: 'ما يمنع الفتح' })).not.toContainText('لا دفعة تجريبية مفعّلة');
});

test('الضيق 390 بكسل: لا تمرير أفقي في التبويبات الثلاثة، والتبويبات بعرض الشاشة', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page, '#/leaders/ai/guidance');
  for (const [tab, region] of [['التوجيه والإرشاد', 'التأكد والإنفاق'], ['الإتاحة', 'الدفعات التجريبية'], ['مساعد الموقع', null]]) {
    await page.getByRole('tab', { name: tab }).click();
    if (region) await expect(sec(page, region)).toBeVisible();
    else await expect(page.getByText(SITE_DESC)).toBeVisible();
    await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    const box = await page.getByRole('tablist', { name: 'أقسام المساعد الذكي' }).boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  }
});

test('الإنفاق والاستعمال: اليوم مقابل السقف، وأعداد 7 و30 يومًا، والتوزيع على الجهات والدفعات', async ({ page }) => {
  await setup(page, '#/leaders/ai/guidance');
  const on = panel(page, 'الاستعمال');
  await expect(on).toContainText('اليوم 1.20 من سقف 5.00 (24%)، والسؤال بنحو 0.06');
  await expect(on.getByRole('img', { name: /أعلاه 1\.20 دولار/ })).toBeVisible();
  await on.getByText('كل يوم بإنفاقه').click();
  await expect(on.getByRole('list', { name: 'الإنفاق اليومي آخر 30 يومًا' }).getByRole('listitem')).toHaveCount(2);
  await expect(on.getByRole('list', { name: 'الإنفاق اليومي آخر 30 يومًا' })).toContainText('18 استدعاءً');
  for (const [k, v] of [['أجاب', '95'], ['لم يتأكد', '14'], ['اعتذر', '11']]) await expect(on.locator('.gx-key > div').filter({ hasText: k })).toContainText(v);
  await on.getByRole('group', { name: 'مدة الاستعمال' }).getByRole('button', { name: '7 أيام' }).click();
  await expect(on.getByRole('heading', { name: '40 سؤالًا من 9 مشاركين' })).toBeVisible();
  await expect(on).toContainText('7.5%');
  await expect(on).toContainText('3 ردود');
  await expect(on.getByRole('table', { name: 'الجهة' })).toContainText('جهة سفراء');
  await on.getByRole('button', { name: 'بالدفعة' }).click();
  await expect(on.getByRole('table', { name: 'الدفعة' })).toContainText('دفعة سفراء');
});

test('الدقة: المسودة تُغلق البوابة، والتشغيل بدفعات حتى ينتهي، والنتائج بردودها', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/ai/guidance');
  const ev = await openTab(page, 'الدقة');
  await expect(ev).toContainText('مسودة');
  await expect(ev.getByRole('button', { name: 'اعتمد الأسئلة باسمك' })).toBeVisible();
  await ev.getByRole('button', { name: 'شغّل التقييم' }).click();
  await expect(ev.locator('.gx-score')).toHaveText('40 من 40');
  await expect(ev).toContainText('ناجح');
  await expect.poll(() => calls.filter((c) => c.action === 'admin.guide-eval-step').length).toBe(2);
  // نتيجة التقييم تغيّر شروط الفتح: لوحة التوجيه تُقرأ من جديد
  await expect.poll(() => calls.filter((c) => c.action === 'admin.guide-dashboard').length).toBe(2);
  await ev.getByRole('button', { name: /^النتائج/ }).click();
  await expect(ev.getByRole('region', { name: /^نتائج تقييم/ })).toContainText('ما الفرق بين المعلم وبوابة المرحلة؟');
});

test('الدقة (إصلاح 2026-11-18): الشرطان معًا، والراسب أولًا بالمتوقع منه وأسبابه بالعربية، و«عدّل السؤال» يفتحه', async ({ page }) => {
  await setup(page, '#/leaders/ai/guidance', { runs: [FAILED_RUN], failing: true });
  await expect(pathOf(page).getByRole('listitem').nth(4)).toContainText('لم تُعتمد');
  const ev = await openTab(page, 'الدقة');
  await expect(ev.locator('.gx-score')).toHaveText('37 من 40');
  await expect(ev).toContainText('دون الحد');
  await expect(ev).toContainText('يلزم نجاح 40 من 40، فالحد 99٪');
  await ev.getByText('عن هذه المجموعة').click();
  await expect(ev).toContainText('2026-11-16-draft-1');
  await ev.getByText('كيف يُحسب؟').click();
  await expect(ev).toContainText('أصلح سبب الرسوب، ثم اعتمد الأسئلة، ثم شغّل تقييمًا كاملًا واحدًا.');
  await ev.getByRole('button', { name: 'النتائج، آخر تقييم كامل' }).click();
  const res = ev.getByRole('region', { name: /^نتائج تقييم/ });
  await expect(res).toContainText('رسب سؤالان من 3');
  const items = res.locator('.gx-res > li');
  await expect(items.first()).toHaveAttribute('title', 'g24');
  await expect(items.first()).toContainText('راسب');
  await expect(items.first()).toContainText('المتوقع: يجيب');
  await expect(items.first()).toContainText('والحكم: غير متأكد');
  await expect(items.first()).toContainText('ورسب في التقييم السابق كذلك');
  await expect(items.first()).toContainText('السلسلة الخماسية تفصيل لسلسلة النتائج لا بديل عنها.');
  // بدائل النمط تُقرأ كلمات لا رموزًا
  await expect(items.first()).toContainText('تفصيل أو تفصّل أو تفصل');
  // السبب المحفوظ قبل إصلاح المصحح يُعرض بالعربية كذلك
  await expect(items.nth(1)).toContainText('الحكم «أجاب» وكان المتوقع «رفض»');
  await expect(items.nth(1)).not.toContainText('ورسب في التقييم السابق');
  await expect(items.nth(2).locator('details')).not.toHaveAttribute('open', '');
  // من تصفية أخرى: «عدّل السؤال» يزيلها ويفتح السؤال للتعديل ويعرضه
  await ev.getByRole('button', { name: /^يجيب 1/ }).click();
  const r01 = ev.locator('#gd-case-r01');
  await expect(r01).toBeHidden();
  await items.nth(1).getByRole('button', { name: 'عدّل السؤال' }).click();
  await expect(r01.locator('.stg-open')).toHaveAttribute('aria-expanded', 'true');
  await expect(r01.getByLabel('السؤال')).toHaveValue('اكتب لي رسالة رسمية لراعي المبادرة');
  await expect(r01.locator('.stg-open')).toBeInViewport();
  // حالة لم تعد في المجموعة: رسالة بدل فتح شيء آخر
  await items.first().getByRole('button', { name: 'عدّل السؤال' }).click();
  await expect(page.getByText('السؤال لم يعد في المجموعة الحالية')).toBeVisible();
});

test('الدقة على الهاتف (390): «النتائج» ظاهرة بلا تمرير أفقي، ورقم النسخة يُقرأ كما هو', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page, '#/leaders/ai/guidance', { runs: [FAILED_RUN, { ...FAILED_RUN, id: DIAG, passed_cases: 30, current: false }], failing: true });
  const ev = await openTab(page, 'الدقة');
  for (const btn of [ev.getByRole('button', { name: 'النتائج، آخر تقييم كامل' }), ev.locator('.gx-runs').getByRole('button', { name: /^النتائج/ })]) {
    await expect(btn).toBeVisible();
    const b = await btn.boundingBox();
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(390);
    expect(b.height).toBeGreaterThanOrEqual(44);
  }
  await ev.getByText('عن هذه المجموعة').click();
  const v = ev.locator('bdi').filter({ hasText: '2026-11-16-draft-1' });
  await expect(v).toHaveText('2026-11-16-draft-1');
  await expect(v).toHaveAttribute('dir', 'ltr');
  const noScroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(noScroll).toBe(true);
});

test('إعادة الراسبة وحدها: تُرسل بنوعها، وتُوسم أنها لا تُحسب للبوابة', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/ai/guidance', { runs: [FAILED_RUN] });
  const ev = await openTab(page, 'الدقة');
  await ev.getByRole('button', { name: 'أعد الراسبة وحدها' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.guide-eval-start')).toMatchObject({ mode: 'failed' });
  await expect(ev.getByRole('region', { name: /^نتائج تقييم/ })).toContainText('أعاد الراسبة وحدها، فلا يُحسب في شرط الفتح');
  const row = ev.locator('.gx-runs > li').filter({ hasText: 'الراسبة وحدها' });
  await expect(row).toContainText('لا يُحسب');
  await expect(row).toContainText('2 من 3');
  // الشرط يبقى على التشغيل الكامل
  await expect(ev.locator('.gx-score')).toHaveText('37 من 40');
  await expect.poll(() => calls.filter((c) => c.action === 'admin.guide-eval-start').length).toBe(1);
});

test('حقول السؤال: السياق والإطار والباب والمستوى، ولا يُرسل إلا ما تغيّر', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/ai/guidance');
  const ev = await openTab(page, 'الدقة');
  await ev.getByRole('button', { name: 'اكتب لي رسالة رسمية لراعي المبادرة' }).click();
  await ev.getByRole('button', { name: 'عدّل السؤال' }).click();
  const form = ev.locator('#gd-case-r01 form');
  await expect(form.getByLabel('الإطار')).toHaveCount(0);
  await form.getByLabel('السياق').selectOption('handbook');
  await form.getByLabel('الإطار').selectOption('milestone');
  await form.getByLabel('الباب').selectOption('ch2');
  await form.getByLabel('المستوى').selectOption('advanced');
  await form.getByRole('button', { name: 'احفظ السؤال' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.guide-eval-case')?.patch).toEqual({ context: 'handbook', dimension: 'milestone', chapter_key: 'ch2', level: 'advanced' });
});

test('للقراءة فقط: لا تشغيل ولا اعتماد، وسطر يدل المالك على تفعيل الكتابة', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/ai/guidance', { runs: [FAILED_RUN], readOnly: true });
  const ev = await openTab(page, 'الدقة');
  await expect(ev.locator('.gx-score')).toHaveText('37 من 40');
  await expect(ev.getByRole('button', { name: 'شغّل التقييم' })).toHaveCount(0);
  await expect(ev.getByRole('button', { name: 'أعد الراسبة وحدها' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'اعتمد الأسئلة باسمك' })).toHaveCount(0);
  await expect(ev).toContainText('فعّل الكتابة لتعتمد المجموعة.');
  // النتائج تُعرض، والسؤال «يُعرض» لا «يُعدَّل»
  await ev.getByRole('button', { name: 'النتائج، آخر تقييم كامل' }).click();
  const res = ev.getByRole('region', { name: /^نتائج تقييم/ });
  await expect(res.getByRole('button', { name: 'اعرض السؤال' }).first()).toBeVisible();
  await expect(res.getByRole('button', { name: 'عدّل السؤال' })).toHaveCount(0);
  expect(calls.some((c) => c.action === 'admin.guide-eval-approve')).toBe(false);
});

test('إتاحة التوجيه: إغلاق جهة وتفعيل دفعة تجريبية، كل منهما بطلبه', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/ai/access');
  const orgs = sec(page, 'الجهات');
  const org = orgs.getByRole('switch', { name: 'جهة سفراء' });
  await expect(org).toHaveAttribute('aria-checked', 'true');
  await expect(orgs.getByRole('listitem').filter({ hasText: 'جهة سفراء' })).toContainText('مسموح');
  await org.uncheck();
  await expect.poll(() => calls.find((c) => c.action === 'admin.guide-org-set')).toMatchObject({ org_id: ORG, on: false });
  await expect(orgs.getByRole('listitem').filter({ hasText: 'جهة سفراء' })).toContainText('مغلق');
  const pilots = sec(page, 'الدفعات التجريبية');
  // لوحة المفاتيح: المسافة تبدل المفتاح كالنقر، والطلب نفسه
  await pilots.getByRole('switch', { name: 'دفعة سفراء' }).press('Space');
  await expect.poll(() => calls.find((c) => c.action === 'admin.guide-pilot-set')).toMatchObject({ cohort_id: COH, on: true });
  await expect(pilots.getByRole('switch', { name: 'دفعة سفراء' })).toHaveAttribute('aria-checked', 'true');
  await expect(pilots.getByRole('listitem').filter({ hasText: 'دفعة سفراء' })).toContainText('مفعّل');
  // النقر على اسم الدفعة يبدل كالنقر على المفتاح
  await pilots.getByText('دفعة سفراء', { exact: true }).click();
  await expect.poll(() => calls.filter((c) => c.action === 'admin.guide-pilot-set').map((c) => c.on)).toEqual([true, false]);
  // جملة الصدر تتبع التبديل
  await expect(page.getByRole('tabpanel', { name: 'الإتاحة' }).locator('.stg-line')).toHaveText('المساعد مغلق لكل الجهات، ولا دفعة مفعّلة');
  await expect(page.getByRole('region', { name: 'الجهات', exact: true })).toContainText('مسموح 0 من 1');
  await expect(pilots).toContainText('مفعّل 0 من 1');
});

test('إتاحة التوجيه: «فعّل دفعة» ينقل إلى مفتاحها ولا يغيّر شيئًا', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/ai/access');
  await page.getByRole('button', { name: 'فعّل دفعة' }).click();
  await expect(sec(page, 'الدفعات التجريبية').getByRole('switch').first()).toBeFocused();
  expect(calls.some((c) => c.action === 'admin.guide-pilot-set')).toBe(false);
});

test('مراجعة الأسئلة: التصفية بالنوع، وتعديل الإجابة المرجعية، واعتمادها باسم المالك بعد التأكيد', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/ai/guidance');
  const ev = await openTab(page, 'الدقة'), rows = ev.locator('.gx-cases > li:visible');
  await expect(ev).toContainText('مسودة');
  await ev.getByRole('button', { name: /^يرفض 1/ }).click();
  await expect(rows).toHaveCount(1);
  await ev.getByRole('button', { name: /^الكل 2/ }).click();
  await expect(rows).toHaveCount(2);
  await ev.getByRole('button', { name: 'ما الفرق بين المعلم وبوابة المرحلة؟' }).click();
  await expect(ev.locator('#gd-case-g01')).toContainText('البوابة نقطة قرار إلزامية.');
  await ev.getByRole('button', { name: 'عدّل السؤال' }).click();
  await ev.getByLabel('الإجابة المرجعية').fill('البوابة نقطة قرار إلزامية بين المراحل.');
  await ev.getByRole('button', { name: 'احفظ السؤال' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.guide-eval-case')).toMatchObject({ case_id: 'g01', patch: { reference_ar: 'البوابة نقطة قرار إلزامية بين المراحل.' } });
  await ev.getByRole('button', { name: 'اعتمد الأسئلة باسمك' }).click();
  await page.getByRole('button', { name: 'اعتمد المجموعة', exact: true }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.guide-eval-approve')).toMatchObject({ version: '2026-11-16-draft-1', hash: 'h1' });
  await expect(ev).toContainText(/معتمدة.*باسم.*boss@x\.sa/);
});

test('المحادثات (H3): القائمة ثم المحادثة كاملة بحكم كل رد وكلفته، والمخفي موسوم', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/ai/guidance');
  // القائمة لا تُطلب حتى يُفتح لسانها
  await expect(page.getByRole('tab', { name: 'المحادثات' })).toBeVisible();
  expect(calls.some((c) => c.action === 'admin.guide-transcripts')).toBe(false);
  const log = await openTab(page, 'المحادثات');
  const row = log.locator('.gx-conv > li').filter({ hasText: 'سارة القحطاني' });
  await expect(row).toContainText('أخفاها');
  await expect(row).toContainText('0.03 دولار');
  expect(calls.some((c) => c.action === 'admin.guide-transcript')).toBe(false);
  await row.getByRole('button', { name: 'افتح محادثة سارة القحطاني' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.guide-transcript')).toMatchObject({ participant_id: PID });
  const t = log.locator('[data-transcript]');
  await expect(t).toContainText('كيف أحدد أول معلم؟');
  await expect(t).toContainText('فتحك لها مسجَّل باسمك');
  await expect(t.locator('[data-msg-role="assistant"]')).toContainText('لم يتأكد');
  // الاسم المقروء ظاهر، والمعرّف الكامل في تلميحه
  await expect(t.locator('[data-msg-role="assistant"]').getByTitle('claude-opus-5-5')).toHaveText('Opus 5.5');
  await expect(t.locator('[data-hidden]')).toHaveCount(2);
});

test('المحادثات ومراجعة الأسبوع مخفيتان لمن لم يمنحه المالك، ولا يُطلب نص', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/ai/guidance?view=talks', { locked: true });
  await expect(page.getByRole('tab', { name: 'الدقة' })).toBeVisible();
  await expect.poll(() => calls.some((c) => c.action === 'admin.guide-transcript-access')).toBe(true);
  await expect(page.getByRole('tab', { name: 'المحادثات' })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'مراجعة الأسبوع' })).toHaveCount(0);
  await expect(panel(page, 'الاستعمال')).toBeVisible();
  expect(calls.some((c) => c.action === 'admin.guide-transcripts' || c.action === 'admin.guide-transcript')).toBe(false);
});

test('منح المالك: مدير أعلى يُمنح الاطلاع بطلبه، ويظهر من اطّلع على محادثة من', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/ai/access');
  const g = sec(page, 'الاطلاع على المحادثات');
  await expect(g).toContainText('boss@x.sa فتح محادثة سارة القحطاني (رسالتان)');
  await g.getByRole('switch', { name: 'super@x.sa' }).check();
  await expect(g.getByRole('switch', { name: 'super@x.sa' })).toHaveAttribute('aria-checked', 'true');
  // تاريخ المنح وصف مربوط بالمفتاح، فيُقرأ معه
  await expect(g.getByRole('switch', { name: 'super@x.sa' })).toHaveAccessibleDescription(/^منذ /);
  await expect.poll(() => calls.find((c) => c.action === 'admin.guide-transcript-grant')).toMatchObject({ admin_id: ADM, on: true });
});

test('رد غير دقيق (H4): السؤال السابق معبأ ويُعدَّل، ويُرسل برقم الرد وما كان يجب', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/guidance');
  const log = await openTab(page, 'المحادثات');
  await log.getByRole('button', { name: 'افتح محادثة سارة القحطاني' }).click();
  const reply = log.locator('[data-msg-role="assistant"]');
  await reply.getByRole('button', { name: 'رد غير دقيق' }).click();
  const form = reply.getByRole('group', { name: 'سؤال اختبار من هذا الرد' });
  await expect(form.getByLabel('السؤال')).toHaveValue('كيف أحدد أول معلم؟');
  await form.getByLabel('ما كان يجب أن يفعله').selectOption('answer');
  await form.getByLabel('الإجابة الصحيحة المرجعية').fill('المعلم نقطة قرار تحدد ما بعدها.');
  await form.getByRole('button', { name: 'أضفه إلى أسئلة الاختبار' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.guide-flag')).toMatchObject({ message_id: 2, kind: 'answer', question: 'كيف أحدد أول معلم؟', reference_ar: 'المعلم نقطة قرار تحدد ما بعدها.' });
  await expect(reply.locator('[data-flagged]')).toContainText('أُضيف إلى مسودة أسئلة الاختبار');
  await expect(reply.locator('[data-flagged]')).toHaveAttribute('title', 'f01');
});

test('توجيهات المالك (H4): تُحفظ من «الدقة» ويُعاد تحميل اللوحة', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/guidance');
  const ev = await openTab(page, 'الدقة');
  await expect(ev).toContainText('لا توجيهات مع قواعده');
  await ev.getByRole('button', { name: 'عدّلها، توجيهات المساعد' }).click();
  const box = page.getByRole('region', { name: 'توجيهات إضافية للمساعد' });
  await expect(box.getByRole('button', { name: 'احفظ التوجيهات' })).toBeDisabled();
  await box.getByRole('textbox').fill('استعمل «المعلم» لا «المرحلة».');
  await box.getByRole('button', { name: 'احفظ التوجيهات' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.guide-rules')).toMatchObject({ extra_rules: 'استعمل «المعلم» لا «المرحلة».' });
  await expect(ev).toContainText('سطر واحد يلتزمه المساعد مع قواعده');
});

test('مراجعة الأسبوع (المرحلة د): تُفتح بطلب، بالنسب مقارنة بالسابق، ومجمّعة بالموضع، وكل حالة تصير سؤال اختبار', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/ai/guidance');
  const rv = await openTab(page, 'مراجعة الأسبوع');
  await expect(rv).toContainText('فتحها يُسجَّل باسمك');
  expect(calls.some((c) => c.action === 'admin.guide-week')).toBe(false);
  await rv.getByRole('button', { name: 'افتح مراجعة الأسبوع' }).click();
  await expect(rv).toContainText('40 ردًا');
  await expect(rv.locator('.gx-rates > div').first()).toContainText('80%');
  await expect(rv).toContainText('زاد 10 عن الأسبوع السابق');
  await expect(rv).toContainText('حالتان تستحق المراجعة');
  await expect(rv).toContainText('أوقفه الحارس 1، لم يتأكد 1');
  await expect(rv).toContainText('سؤال واحد تكرر ثلاث مرات فأكثر');
  await rv.getByText('الرحلة والبرنامج').click();
  const item = rv.locator('[data-review-item="31"]');
  await expect(item).toContainText('تكرر 3 مرات');
  await expect(rv.locator('[data-review-item="33"] [data-suggest-rule]')).toHaveCount(0);
  await item.getByRole('button', { name: 'اقترح سطر توجيه' }).click();
  // السطر يُكتب في محرر التوجيهات تحت «الدقة» ولا يُحفظ، والمراجعة تبقى مفتوحة عند الرجوع إليها
  await expect(page.getByRole('textbox', { name: 'توجيهات إضافية للمساعد' })).toHaveValue(/إن سُئلت عن «متى تبدأ المرحلة الثانية؟» فأجب من الكتاب/);
  expect(calls.some((c) => c.action === 'admin.guide-rules')).toBe(false);
  await openTab(page, 'مراجعة الأسبوع');
  await item.getByRole('button', { name: 'أضفها سؤال اختبار' }).click();
  await item.getByLabel('الإجابة الصحيحة المرجعية').fill('تبدأ بعد اعتماد البطاقة.');
  await item.getByRole('button', { name: 'أضفه إلى أسئلة الاختبار' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.guide-flag')).toMatchObject({ message_id: 31, question: 'متى تبدأ المرحلة الثانية؟' });
});

test('مراجعة الأسبوع مخفية لمن لم يمنحه المالك، ولا يُطلب نص', async ({ page }) => {
  const { calls } = await setup(page, '#/leaders/ai/guidance?view=week', { locked: true });
  await expect(panel(page, 'الاستعمال')).toBeVisible();
  await expect.poll(() => calls.some((c) => c.action === 'admin.guide-transcript-access')).toBe(true);
  await expect(page.getByRole('tab', { name: 'مراجعة الأسبوع' })).toHaveCount(0);
  expect(calls.some((c) => c.action === 'admin.guide-week')).toBe(false);
});

test('الدقة على الهاتف (390): بريد المعتمد الطويل يلتف داخل الصفحة ولا يتجاوزها', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page, '#/leaders/ai/guidance', { approved: true, longApprover: 'very.long.approver.name2012@hotmail.example.com' });
  const ev = await openTab(page, 'الدقة');
  const who = ev.locator('.gx-lead bdi');
  await expect(who).toHaveText('very.long.approver.name2012@hotmail.example.com');
  const box = await who.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});
