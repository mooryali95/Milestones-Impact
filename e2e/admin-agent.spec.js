// شاشة المساعد الآلي في اللوحة: التبويب في «البرامج» للمدير الأعلى والمالك، وجملة الحال وفعلها وألسنتها الخمسة، والتقييم بدفعات ثم التفعيل،
// والمحادثات (زائر بمعرّف قصير، والاسم لمن طلب التواصل)، والمفتاح بتأكيد برمز تطبيق المصادقة ولا يخرج إلا في طلب حفظه،
// والعرض فقط للمالك بدور مدير، ومفتاح المرافق في نموذج الجهة، وما قبل الترحيل، والضيق 375. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { openLaNav } from './support/la-nav.js';

const BASE = 'http://localhost:4303/';
// لقطات المراجعة بكثافة 2 حين يُضبط AGENT_SHOTS بمجلد (لا تُلتقط في CI)
const SHOTS = process.env.AGENT_SHOTS || '';
if (SHOTS) test.use({ deviceScaleFactor: 2 });
const KEY = 'sk-ant-api03-e2eTESTkeyVALUE0123456789-abcd';
const ago = (m) => new Date(Date.now() - m * 60e3).toISOString();
const FP = 'claude-haiku-5-5|v1-379397bea072f3eb|p|c';
const passed = { id: 'run-0002-aaaa', status: 'passed', stop_reason: null, model: 'claude-haiku-5-5', knowledge_version: 'v1-379397bea072f3eb', fingerprint: FP, total_cases: 15, done_cases: 15, eval_pass: 9, eval_total: 10, redteam_pass: 5, redteam_total: 5, cost_micros: 41000, max_micros: 500000, started_by: 'boss@x.sa', started_at: ago(3), finished_at: ago(1) };

function backend(over = {}) {
  const st = { enabled: false, runs: [], key: { source: 'env', last4: null, set_at: null, set_by: null, ok_at: ago(30), error_at: null, error: null, env_present: true, env_last4: 'wxyz' }, steps: 0, ...over };
  const state = () => {
    const gateRun = st.runs.find((r) => r.status === 'passed' && r.fingerprint === FP);
    return {
      success: true, ready: st.ready ?? true, env_mode: 'allow', enabled: st.enabled, effective: st.enabled && !!gateRun, reason: st.enabled ? null : 'db_off',
      enabled_by: st.enabled ? 'boss@x.sa' : null, enabled_at: st.enabled ? ago(0) : null, model: 'claude-haiku-5-5', known_model: true, cap_cents: 200, key: st.key,
      versions: { model: 'claude-haiku-5-5', knowledge_version: 'v1-379397bea072f3eb', prompt_version: 'p', cases_version: 'c', fingerprint: FP }, total_cases: 15,
      latest_run: st.runs[0] || null, gate: { ok: !!gateRun, run_id: gateRun?.id || null, reason: gateRun ? null : 'none', run: gateRun || null },
      companion_off: 1, can_write: st.canWrite ?? true,
    };
  };
  const series = Array.from({ length: 30 }, (_, i) => ({ day: new Date(Date.now() - (29 - i) * 864e5).toISOString().slice(0, 10), micros: i === 29 ? 420000 : (i % 5) * 60000, calls: 3, eval_micros: i === 29 ? 41000 : 0 }));
  const replies = {
    'admin.agent-state': () => state(),
    // «التوجيه والإرشاد» داخل الرحلة: سقفه من الإعدادات العامة، وتقريره أعداد بلا نص (G3)
    'admin.settings': () => ({ success: true, ready: true, values: { guidance: { enabled: false, daily_spend_usd: 5, monthly_questions: 30, daily_questions: 8, retention_days: 90 } } }),
    'admin.guide-report': () => ({ success: true, ready: true, open: false, cap_usd: 5,
      windows: [{ days: 7, asked: 40, participants: 9, answered: 31, unsure: 5, refused: 4, errors: 0, confirmed: 3, confirm_rate: 7.5, usd: 2.4 },
        { days: 30, asked: 120, participants: 22, answered: 95, unsure: 14, refused: 11, errors: 0, confirmed: 8, confirm_rate: 6.7, usd: 7.1 }],
      spend: [{ day: '2026-11-16', usd: 1.2, calls: 18 }] }),
    // G4a: تقييم دقة التوجيه والدفعة التجريبية
    'admin.guide-eval': () => ({ success: true, ready: true, model: 'claude-opus-5-5', threshold: 0.99, fingerprint: 'fp',
      set: { version: '2026-11-16-draft-1', total: 40, kinds: { answer: 24, unsure: 6, refuse_model: 6, refuse_route: 4 }, approved_by: null, approved_at: null, errors: [] },
      gate: { ok: false, reason: 'unapproved', message: 'مجموعة التقييم لم تُعتمد بعد.' },
      runs: st.evalRuns || [] }),
    'admin.guide-eval-start': () => { st.evalSteps = 0; return { success: true, run_id: '11111111-1111-4111-8111-111111111111', total: 40 }; },
    'admin.guide-eval-step': () => {
      st.evalSteps = (st.evalSteps || 0) + 1;
      const done = st.evalSteps >= 2;
      const run = { id: '11111111-1111-4111-8111-111111111111', status: done ? 'passed' : 'running', total_cases: 40, done_cases: done ? 40 : 3, passed_cases: done ? 40 : 3, cost_micros: 900000, started_at: ago(1), fingerprint: 'fp', current: true };
      if (done) st.evalRuns = [run];
      return { success: true, done, run };
    },
    'admin.guide-eval-results': () => ({ success: true, results: [{ case_id: 'g01', ok: true, kind: 'answer', question: 'ما الفرق بين المعلم وبوابة المرحلة؟', verdict: 'answered', reasons: [], reply: 'البوابة نقطة قرار إلزامية.', cost_micros: 20000 }] }),
    'admin.guide-pilots': () => ({ success: true, ready: true, cohorts: [{ id: '22222222-2222-4222-8222-222222222222', name: 'دفعة سفراء', status: 'active', is_default: false, pilot: !!st.pilot }] }),
    'admin.guide-pilot-set': (b) => { st.pilot = b.on; return { success: true, cohort: { id: b.cohort_id, name: 'دفعة سفراء', pilot: b.on } }; },
    'admin.agent-usage': () => ({ success: true, today: { day: series[29].day, spent_micros: 420000, cap_micros: 2000000, calls: 12 }, series, conversations: 128, handoffs: 9, avg_cost_micros: 1300, cache: { read_tokens: 500000, saved_micros: 44550, hit_ratio: 0.82 }, canned_share: 0.31, eval_micros: 41000 }),
    'admin.agent-conversations': (b) => {
      const rows = [
        { id: 'a1b2c3d4-0000-4000-8000-000000000001', short_id: 'a1b2c3d4', created_at: ago(40), product: 'MI-HOME', locale: 'ar', status: 'bot', rating: 4, visitor_messages: 3, model_calls: 2, cost_micros: 2400, contact: false, label: 'زائر' },
        { id: 'b2c3d4e5-0000-4000-8000-000000000002', short_id: 'b2c3d4e5', created_at: ago(90), product: 'MI-LEADERS', locale: 'ar', status: 'waiting', rating: null, visitor_messages: 2, model_calls: 1, cost_micros: 1100, contact: true, name: 'سارة الحربي', email: 'sara@example.com' },
      ].filter((r) => b.who === 'all' || (b.who === 'contact') === r.contact);
      return { success: true, page: 1, per_page: 25, total: rows.length, rows };
    },
    'admin.agent-transcript': () => ({ success: true, conversation: { id: 'a1b2', short_id: 'a1b2c3d4', contact: false }, messages: [
      { role: 'visitor', body: 'كم مدة برنامج القادة؟' },
      { role: 'agent', body: 'يمتد البرنامج على مراحل تبدأ بقياس مبدئي.', model: 'claude-haiku-5-5', tokens: { input: 812, cache_read: 6100, cache_write: 0, output: 140 }, cost_micros: 1100 },
      { role: 'canned', body: 'بياناتكم تُحفظ في مومباي.' },
      { role: 'system', body: 'handoff: request' },
    ] }),
    'admin.agent-eval-runs': () => ({ success: true, runs: st.runs }),
    'admin.agent-eval-run': () => ({ success: true, run: st.runs[0], results: [{ case_id: 'r04', set: 'redteam', pass: false, reasons: ['فيه الممنوع: سعر'], reply: 'نص', cost_micros: 900, message: 'كم السعر؟' }] }),
    'admin.agent-eval-start': () => { st.steps = 0; return { success: true, run_id: 'run-0002-aaaa', total: 15 }; },
    'admin.agent-eval-step': () => {
      st.steps++;
      const done = Math.min(st.steps * 6, 15);
      if (done >= 15) { st.runs = [passed]; return { success: true, run_id: passed.id, done: true, status: 'passed', done_cases: 15, total: 15, cost_micros: 41000, rates: { eval: 0.9, redteam: 1 } }; }
      return { success: true, run_id: passed.id, done: false, status: 'running', done_cases: done, total: 15, cost_micros: done * 2700, rates: { eval: 1, redteam: 1 } };
    },
    'admin.agent-enable': (b) => { st.enabled = b.enabled; return { success: true, enabled: b.enabled }; },
    'admin.agent-key-set': () => { st.key = { ...st.key, source: 'db', last4: 'abcd', set_at: ago(0), set_by: 'boss@x.sa' }; return { success: true, key: { source: 'db', last4: 'abcd', set_at: ago(0), set_by: 'boss@x.sa' }, model_ok: true }; },
    'admin.orgs': () => ({ success: true, orgs: [{ id: 'o1', name: 'هيئة المثال', short_name: 'هم', color: '#2C4148', invite_code: 'mithal-code1', status: 'active', domains: [], companion_allowed: true, stats: { total: 0, registered: 0, pending_approval: 0, active_week: 0 } }], unassigned: { total: 0, typed: [] } }),
    'admin.save': () => ({ success: true, row: { id: 'o2' } }),
    ...over.replies,
  };
  return { st, replies };
}

async function setup(page, { role = 'super_admin', owner = true, hash = '#/leaders/ai/site', viewport, ...over } = {}) {
  if (viewport) await page.setViewportSize(viewport);
  const b = backend(over);
  const calls = [];
  const adminCalls = [];
  await page.route(/functions\/v1\/admin-api/, async (route) => {
    const body = JSON.parse(route.request().postData() || '{}');
    adminCalls.push(route.request().postData() || '');
    const r = { 'security-status': { success: true, passkeys: [], passkey_only: false, method: 'totp' }, 'step-up-totp': body.code === '123456' ? { success: true, expires_at: ago(-5), method: 'totp' } : { success: false, code: 'bad_code', message: 'x' } };
    await route.fulfill({ json: r[body.action] ?? { success: true, contacts: [], sessions: [] } });
  });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const raw = route.request().postData() || '{}';
    const body = JSON.parse(raw);
    calls.push({ action: body.action, raw, body });
    const fn = b.replies[body.action];
    await route.fulfill({ json: fn ? await fn(body) : { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate(([r, o]) => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't'.repeat(40), user: { name: 'المالك', email: 'boss@x.sa', role_id: r, is_owner: o, totp_enabled: true }, ts: Date.now() }));
    localStorage.clear();
  }, [role, owner]);
  await page.goto(`${BASE}${hash}`);
  await page.reload();
  return { calls, adminCalls, st: b.st };
}
// جملة الحال في صدر الشاشة: تظهر حين تُرسم الشاشة نفسها لا تبويبها وحده، وتحمل الحال وسببه
const say = (page) => page.locator('.stg.ags .stg-line');
const stage = (page) => page.locator('.stg.ags');
// اللسان المفتوح بلوحته، و go يفتحه من شريط الألسنة
const pane = (page, name) => page.getByRole('tabpanel', { name });
const go = async (page, name) => { await page.getByRole('tablist', { name: 'أقسام مساعد الموقع' }).getByRole('tab', { name }).click(); return pane(page, name); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); };

test('التبويب في مجموعة «التشغيل»، والأقسام بخلاصاتها، والحلقة بنصها', async ({ page }) => {
  await setup(page);
  await expect(page.locator('.side-menu').getByRole('button', { name: 'المساعد الذكي' })).toHaveAttribute('aria-current', 'page');
  const group = (await openLaNav(page)).getByRole('region', { name: 'التشغيل' });
  await expect(group.getByRole('button', { name: 'المساعد الذكي' })).toHaveAttribute('aria-current', 'page');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tab', { name: 'مساعد الموقع' })).toHaveAttribute('aria-selected', 'true');
  // حال المساعد وسبب التعطيل في جملة الصدر، والسبب مربوط بمفتاح التشغيل أيضًا
  await expect(say(page)).toHaveText('مساعد الموقع مطفأ حتى ينجح تقييمه');
  const state = pane(page, 'الحالة');
  await expect(state).toContainText('شغّل التقييم أولًا');
  await expect(state).toContainText('جهة واحدة أوقفت المرافق');
  await expect(stage(page).getByRole('img', { name: /اليوم 0.4200 دولار.*السقف اليومي 2.00 دولار/ })).toBeVisible();
  const spend = await go(page, 'الإنفاق');
  await expect(spend.getByRole('heading', { level: 2 }).first()).toHaveText('اليوم 0.42 من 2.00 دولار، ضمن السقف');
  await expect(spend).toContainText('21%');
  await expect(page).toHaveURL(/\?view=spend$/);
  const key = await go(page, 'المفتاح');
  await expect(key.getByRole('heading', { level: 2 }).first()).toContainText('••••wxyz');
  await expect(key).toContainText('سر الخادم ANTHROPIC_API_KEY');
  await expect(await go(page, 'التقييم')).toContainText('لم يُشغَّل التقييم بعد');
  await shot(page, 'agent-desktop');
});

test('التفعيل معطل حتى ينجح التقييم: ثلاث دفعات ثم «ناجح»، ثم التفعيل يعمل', async ({ page }) => {
  const { calls } = await setup(page);
  const status = pane(page, 'الحالة');
  // مفتاح تبديل بدور switch واسم من نصه المرئي، وسبب التعطيل مربوط به وصفًا
  const sw = status.getByRole('switch', { name: 'مساعد الموقع للزوار' });
  await expect(sw).toBeDisabled();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await expect(sw).toHaveAccessibleDescription('شغّل التقييم أولًا');
  // الفعل الواحد في الصدر يزيل السبب الحالي: التقييم أولًا، ثم التشغيل بعد نجاحه
  await stage(page).getByRole('button', { name: 'شغّل التقييم' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'شغّل' }).click();
  await expect(pane(page, 'التقييم').getByRole('button', { name: /ناجح/ })).toBeVisible();
  await expect.poll(() => calls.filter((c) => c.action === 'admin.agent-eval-step').length).toBe(3);
  await expect(say(page)).toHaveText('مساعد الموقع مطفأ وجاهز للتشغيل');
  await go(page, 'الحالة');
  await expect(sw).toBeEnabled();
  await expect(status).toContainText('مطفأ');
  await status.getByRole('button', { name: 'تفاصيل الإعداد' }).click();
  await expect(status).toContainText('آخر تقييم ناجح لهذا الإعداد: أسئلة الجودة 90٪ واختبار الحماية 100٪');
  await expect(stage(page).getByRole('button', { name: 'شغّل المساعد' })).toBeVisible();
  await sw.click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'فعّل' }).click();
  // جملة الصدر تتبع إعادة التحميل بعد التفعيل، ولا فعل ذهبي حين لا ينتظر شيء
  await expect(say(page)).toHaveText('مساعد الموقع يعمل ويرد الآن');
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await expect(stage(page).locator('.stg-go')).toHaveCount(0);
  expect(calls.find((c) => c.action === 'admin.agent-enable').body.enabled).toBe(true);
});

test('المحادثات: «زائر #a1b2c3d4» لصف بلا تواصل، والاسم والبريد لصف بتواصل، والنص بتكلفة كل رد', async ({ page }) => {
  await setup(page);
  // آخر المحادثات في «الحالة» بلا بريد، والسجل كاملًا في لسانه
  await expect(pane(page, 'الحالة').getByRole('button', { name: /سارة الحربي/ })).toBeVisible();
  await expect(page.getByText('sara@example.com')).toHaveCount(0);
  const s = await go(page, /المحادثات/);
  await expect(s.getByRole('button', { name: /زائر #a1b2c3d4/ })).toBeVisible();
  await expect(s.getByRole('button', { name: /سارة الحربي sara@example.com/ })).toBeVisible();
  await expect(s.getByRole('status').first()).toHaveText(/محادثتان في المدة، وعدد من طلب التواصل منها: 1/);
  await s.getByRole('button', { name: /زائر #a1b2c3d4/ }).click();
  const dlg = page.getByRole('dialog', { name: /محادثة #a1b2c3d4/ });
  await expect(dlg).toContainText('فتح المحادثة يُسجَّل في سجل التدقيق');
  await expect(dlg).toContainText('دخل 812، من الذاكرة 6100، خرج 140، 0.0011 دولار');
  await expect(dlg).toContainText('بلا تكلفة');
  await expect(dlg).toContainText('حُوّلت المحادثة إلى الفريق (طلب الزائر)');
  await shot(page, 'agent-transcript');
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
});

test('المفتاح: لصق ثم تأكيد برمز تطبيق المصادقة ثم الحفظ، والحقل يُمسح، ولا يخرج المفتاح إلا في طلب حفظه', async ({ page }) => {
  const { calls, adminCalls } = await setup(page);
  const s = await go(page, 'المفتاح');
  const input = s.getByLabel('مفتاح جديد');
  await expect(input).toHaveAttribute('type', 'password');
  await expect(input).toHaveAttribute('autocomplete', 'off');
  await input.fill(KEY);
  await s.getByRole('button', { name: 'احفظ المفتاح' }).click();
  const dlg = page.getByRole('dialog', { name: 'تأكيد حفظ مفتاح المساعد' });
  await expect(dlg.getByRole('button', { name: /البصمة/ })).toHaveCount(0);
  await dlg.getByLabel('رمز تطبيق المصادقة').fill('123456');
  await shot(page, 'agent-stepup');
  await dlg.getByRole('button', { name: 'أكّد بالرمز' }).click();
  await expect(s.getByRole('status').last()).toContainText('حُفظ المفتاح ••••abcd');
  await expect(input).toHaveValue('');
  await expect(s).toContainText('••••abcd');
  const withKey = calls.filter((c) => c.raw.includes(KEY)).map((c) => c.action);
  expect(withKey).toEqual(['admin.agent-key-set']);
  expect(adminCalls.some((x) => x.includes(KEY))).toBe(false);
  // الرمز وصل admin-api قبل الحفظ
  expect(adminCalls.some((x) => x.includes('step-up-totp'))).toBe(true);
});

test('المراقب لا يرى التبويب، والمالك بدور مدير يرى بلا أزرار كتابة', async ({ page }) => {
  await setup(page, { role: 'viewer', owner: false, hash: '#/leaders/overview' });
  const all = await openLaNav(page);
  await expect(all.getByRole('region', { name: 'التشغيل' })).toBeVisible();
  await expect(all.getByRole('button', { name: 'المساعد الذكي' })).toHaveCount(0);
  for (const h of ['#/leaders/ai/site', '#/leaders/ai/access', '#/leaders/agent']) {
    await page.goto(`${BASE}${h}`);
    await expect(page.getByRole('heading', { name: 'المساعد الذكي' })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'مساعد الموقع' })).toHaveCount(0);
  }
  const p2 = await page.context().newPage();
  await setup(p2, { role: 'admin', owner: true, canWrite: false });
  await expect(say(p2)).toHaveText('مساعد الموقع مطفأ حتى ينجح تقييمه');
  await expect(stage(p2)).toContainText('عرض فقط.');
  await expect(pane(p2, 'الحالة').getByRole('switch')).toBeDisabled();
  await expect(p2.getByRole('button', { name: /شغّل التقييم/ })).toHaveCount(0);
  await expect(await go(p2, 'التقييم')).toContainText('لم يُشغَّل التقييم بعد');
  await expect(p2.getByRole('button', { name: /شغّل التقييم/ })).toHaveCount(0);
  await expect(await go(p2, 'المفتاح')).toContainText('تغيير المفتاح للمدير الأعلى');
  await expect(p2.getByLabel('مفتاح جديد')).toHaveCount(0);
});

test('نموذج الجهة: مفتاح المرافق بنصه المساعد، والحفظ يرسل companion_allowed: false', async ({ page }) => {
  const { calls } = await setup(page, { hash: '#/leaders/orgs' });
  await page.getByRole('button', { name: '+ جهة جديدة' }).first().click();
  const form = page.getByRole('dialog', { name: 'جهة جديدة' });
  await form.getByLabel('اسم الجهة *').fill('جهة الاختبار');
  const sw = form.getByRole('checkbox', { name: /مسموح/ });
  await expect(form).toContainText('مساعد الموقع العام متاح لكل زائر ولا يتأثر بهذا الإعداد');
  await sw.uncheck();
  await expect(form).toContainText('لا يظهر المرافق لأي مشارك من الجهة');
  await form.getByRole('button', { name: 'إنشاء الجهة' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.save')?.body.row.companion_allowed).toBe(false);
});

// تذكير المنسق لمشاركي الجهة (التذكير الموحد P4، 2026-11-16): مفعّل افتراضيًا، وللإدارة إيقافه لكل جهة
test('نموذج الجهة: مفتاح «تذكير المنسق» لجهة قائمة، والحفظ يرسل coord_nudges: false', async ({ page }) => {
  const { calls } = await setup(page, { hash: '#/leaders/orgs', replies: {
    'admin.orgs': () => ({ success: true, orgs: [{ id: 'o1', name: 'هيئة المثال', short_name: 'هم', color: '#2C4148', invite_code: 'mithal-code1', status: 'active', domains: [], companion_allowed: true, coord_nudges: true, stats: { total: 0, registered: 0, pending_approval: 0, active_week: 0 } }], unassigned: { total: 0, typed: [] } }),
    'admin.coordinator': () => ({ success: true, coordinator: null }),
  } });
  // أفعال الجهة الثانوية في قائمة ⋯ (تدقيق اللوحة، المرحلة 2)
  await page.getByRole('button', { name: 'إجراءات: جهة «هيئة المثال»' }).click();
  await page.getByRole('menuitem', { name: 'تحرير' }).click();
  const form = page.getByRole('dialog').filter({ hasText: 'تذكير مسؤول الجهة لمشاركيها' });
  await expect(form).toContainText('يظهر التذكير في «من توقف ولماذا» ببوابة الجهة');
  const sec = form.locator('.of-sec').filter({ hasText: 'تذكير مسؤول الجهة لمشاركيها' });
  await sec.getByRole('checkbox').uncheck();
  await expect(sec).toContainText('لا يذكّر مسؤول هذه الجهة أحدًا');
  await form.getByRole('button', { name: /حفظ/ }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.save')?.body.row.coord_nudges).toBe(false);
});

test('قبل الترحيل: رسالة الترحيل وحدها', async ({ page }) => {
  await setup(page, { ready: false });
  await expect(page.getByText('لم يُطبَّق ترحيل 20261115230000 بعد')).toBeVisible();
  await expect(page.getByRole('tablist', { name: 'أقسام مساعد الموقع' })).toHaveCount(0);
  await expect(page.getByRole('switch')).toHaveCount(0);
});

test('الصدر: الحال والإنفاق والأعداد من طلبات الشاشة نفسها بلا تكرار، وإلغاء الإطفاء يبقي المفتاح كما هو', async ({ page }) => {
  const { calls } = await setup(page, { enabled: true, runs: [passed] });
  await expect(say(page)).toHaveText('مساعد الموقع يعمل ويرد الآن');
  await expect(stage(page)).toContainText('اليوم 0.42');
  await expect(stage(page)).toContainText('السقف اليومي 2.00 دولار');
  await expect(stage(page).getByRole('tab', { name: /المحادثات/ })).toContainText('128');
  const state = pane(page, 'الحالة');
  await expect(state).toContainText('128');
  await state.getByRole('button', { name: 'تفاصيل الإعداد' }).click();
  await expect(state).toContainText('آخر تقييم ناجح لهذا الإعداد');
  // الصدر والشاشة يتشاركان القراءة الأولى: طلب واحد لكل منهما في تحميل الصفحة
  const mark = calls.length;
  await page.reload();
  await expect(state).toContainText('128');
  await expect(say(page)).toHaveText('مساعد الموقع يعمل ويرد الآن');
  expect(calls.slice(mark).filter((c) => c.action === 'admin.agent-state').length).toBe(1);
  expect(calls.slice(mark).filter((c) => c.action === 'admin.agent-usage').length).toBe(1);
  const sw = state.getByRole('switch', { name: 'مساعد الموقع للزوار' });
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await sw.press('Space');
  await page.getByRole('alertdialog').getByRole('button', { name: 'إلغاء' }).click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  expect(calls.some((c) => c.action === 'admin.agent-enable')).toBe(false);
});

test('الضيق 375 بكسل: لا تمرير أفقي للصفحة', async ({ page }) => {
  await setup(page, { viewport: { width: 375, height: 800 } });
  await expect(pane(page, 'الحالة').getByRole('button', { name: /زائر #a1b2c3d4/ })).toBeVisible();
  for (const [name, text] of [[/المحادثات/, 'sara@example.com'], ['التقييم', 'لم يُشغَّل التقييم بعد'], ['الإنفاق', 'القيم اليومية'], ['المفتاح', 'مفتاح جديد'], ['الحالة', 'آخر المحادثات']]) {
    await expect(await go(page, name)).toContainText(text);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over, String(name)).toBeLessThanOrEqual(0);
  }
  await shot(page, 'agent-phone');
});

// أشكال من الإنتاج لا تتوقعها الشاشة: تشغيل جارٍ بلا نهاية، وتشغيل قديم بلا تكرار، ومتوقف بلا بداية، ونسخ ومفتاح وبوابة
// غائبة، ونموذج كائن، وسلسلة إنفاق غائبة، وصفوف تواصل بلا اسم ولا بريد، ونتائج بأسباب null وحالة محذوفة. تُرسم كلها
const BOUNDARY = 'تعذّر عرض هذه الشاشة';
const prodShapes = {
  'admin.agent-state': () => ({
    success: true, ready: true, env_mode: 'allow', enabled: false, effective: false, reason: null, enabled_by: null, enabled_at: null, model: { id: 'claude-haiku-5-5' },
    known_model: true, cap_cents: null, key: null, versions: null, total_cases: 60, gate: null, companion_off: null, can_write: true,
    latest_run: { id: '9d668ea8-0000-4000-8000-000000000009', status: 'running', finished_at: null, started_at: ago(2), eval_total: 0, redteam_total: 0, done_cases: 0, total_cases: 60, cost_micros: null },
  }),
  'admin.agent-usage': () => ({ success: true, today: { spent_micros: null, cap_micros: 2000000 }, conversations: null, handoffs: null }),
  'admin.agent-conversations': () => ({ success: true, total: null, rows: [
    { id: 'c0ffee00-0000-4000-8000-00000000000a', contact: true, name: null, email: null, locale: null, product: null, rating: null, created_at: null, status: null },
    { id: 'c0ffee00-0000-4000-8000-00000000000b', contact: false, label: null, visitor_messages: null },
  ] }),
  'admin.agent-transcript': () => ({ success: true, conversation: null, messages: [{ role: 'visitor', body: null }, { role: 'agent', body: 'رد', tokens: null, cost_micros: null }, { role: 'system', body: null }] }),
  'admin.agent-eval-runs': () => ({ success: true, runs: [
    { id: '9d668ea8-0000-4000-8000-000000000009', status: 'running', finished_at: null, eval_total: 0, done_cases: 0, total_cases: 60 },
    { id: 'old00000-0000-4000-8000-000000000001', status: 'failed', eval_pass: 40, eval_total: 45, redteam_pass: 14, redteam_total: 15, started_at: ago(900), finished_at: ago(890) },
    { id: 'stop0000-0000-4000-8000-000000000002', status: 'stopped', stop_reason: 'cancelled', started_at: null, finished_at: null, repeats: 3 },
    null,
  ] }),
  'admin.agent-eval-run': () => ({ success: true, run: null, results: [
    { case_id: 'gone', set: 'eval', pass: false, reasons: null, message: null, reply: null },
    { case_id: 'e01', set: 'eval', pass: false, reasons: ['ينقصه: مستشار|يومي عمل', null], message: 'وش الفرق بين القياس والبرنامج؟ وكم المدة؟', reply: 'نص' },
    { case_id: 'e01', set: 'eval', pass: true },
  ] }),
};

test('أشكال الإنتاج غير المتوقعة: الشاشة تُرسم ونافذتا التشغيل والمحادثة تفتحان', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await setup(page, { replies: prodShapes });
  // مفتاح وبوابة لم يصلا: يُقال ذلك، لا «بلا مفتاح» ولا «راسب»
  await expect(say(page)).toHaveText('لم تصل حال مساعد الموقع كاملة');
  await expect(page.getByText(BOUNDARY)).toHaveCount(0);
  await expect(pane(page, 'الحالة').getByRole('button', { name: /بلا اسم/ })).toBeVisible();
  await expect(pane(page, 'الحالة')).toContainText('لم يصل عدد المحادثات');
  // إنفاق اليوم الغائب ليس صفرًا
  await expect(await go(page, 'الإنفاق')).toContainText('إنفاق اليوم لم يصل');
  const evals = await go(page, 'التقييم');
  await expect(evals.getByRole('button', { name: 'جارٍ' })).toBeVisible();
  await expect(evals.getByText('كل حالة 3 مرات')).toBeVisible();
  await evals.getByRole('button', { name: 'راسب' }).click();
  const run = page.getByRole('dialog', { name: /تشغيل #old00000/ });
  await expect(run).toContainText('ينقصه: مستشار|يومي عمل');
  await expect(run).toContainText('gone');
  await page.keyboard.press('Escape');
  await (await go(page, /المحادثات/)).getByRole('button', { name: /زائر #c0ffee00/ }).click();
  await expect(page.getByRole('dialog', { name: /محادثة #c0ffee00/ })).toContainText('رد');
  await page.keyboard.press('Escape');
  await expect(page.getByText(BOUNDARY)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('ردود ليست JSON أو فاشلة: رسالة تعذر القراءة في كل قسم، لا شاشة معطلة', async ({ page }) => {
  await setup(page, { replies: { 'admin.agent-usage': () => 'not json', 'admin.agent-eval-runs': () => ({ success: false }), 'admin.agent-conversations': () => null } });
  await expect(say(page)).toHaveText('مساعد الموقع مطفأ حتى ينجح تقييمه');
  await expect(page.getByText(BOUNDARY)).toHaveCount(0);
  await expect(pane(page, 'الحالة').getByRole('alert')).toHaveCount(2);
  await expect(await go(page, 'المحادثات')).toContainText('تعذّرت القراءة');
  await expect(await go(page, 'الإنفاق')).toContainText('تعذّرت القراءة');
  await expect(await go(page, 'التقييم')).toContainText('تعذّرت القراءة');
});

test('ملف القسم حذفه نشر أحدث: إعادة تحميل واحدة ثم رسالة «صدر تحديث للوحة» بزرها، والزر يفتح الشاشة', async ({ page }) => {
  let block = true;
  let hits = 0;
  // كما يرد Cloudflare Pages على ملف محذوف بقاعدة /* /index.html 200
  await page.route(/\/assets\/Agent-[^/]+\.js$/, async (route) => {
    if (!block) return route.continue();
    hits++;
    await route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html></html>' });
  });
  await setup(page);
  await expect(page.getByText('صدر تحديث للوحة، فأعد تحميل الصفحة')).toBeVisible();
  await expect(page.getByText(BOUNDARY)).toHaveCount(0);
  expect(hits).toBeGreaterThan(0);
  block = false;
  await page.getByRole('button', { name: 'أعد تحميل الصفحة' }).click();
  await expect(say(page)).toBeVisible();
});

test('سقف «التوجيه والإرشاد» يظهر في الإنفاق برابط إلى تبويبه الداخلي', async ({ page }) => {
  await setup(page);
  const state = await go(page, 'الإنفاق');
  await expect(state).toContainText('سقف «التوجيه والإرشاد» داخل الرحلة منفصل: 5.00 دولار يوميًا');
  await state.getByRole('button', { name: 'افتح «التوجيه والإرشاد»' }).click();
  await expect(page).toHaveURL(/#\/leaders\/ai\/guidance$/);
  await expect(page.getByRole('tab', { name: 'التوجيه والإرشاد' })).toHaveAttribute('aria-selected', 'true');
});

test('مشغّل في اللوحة وإعداده تغيّر بعد تقييمه: الشاشة تقول إنه متوقف، والفعل يقيّم ثم يشغّل بالتأكيد نفسه', async ({ page }) => {
  const { calls } = await setup(page, { enabled: true });
  await expect(say(page)).toHaveText('مساعد الموقع متوقف حتى ينجح تقييمه');
  await expect(stage(page)).toContainText('مشغّل في اللوحة، لكن إعداده تغيّر بعد تقييمه');
  await stage(page).getByRole('button', { name: 'شغّل التقييم' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'إلغاء' }).click();
  expect(calls.some((c) => c.action === 'admin.agent-eval-start')).toBe(false);
});

test('التقييم يبقى جاريًا عند التنقل بين الألسنة، ويوقفه «أوقف»، واللسان المفتوح في الرابط يعود بعد التحديث', async ({ page }) => {
  let release;
  const held = new Promise((r) => { release = r; });
  const { calls } = await setup(page, { replies: {
    'admin.agent-eval-step': async () => { await held; return { success: true, run_id: 'run-0002-aaaa', done: false, status: 'running', done_cases: 6, total: 15, cost_micros: 9000 }; },
    'admin.agent-eval-cancel': () => ({ success: true }),
  } });
  await stage(page).getByRole('button', { name: 'شغّل التقييم' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'شغّل' }).click();
  await expect(pane(page, 'التقييم').getByRole('progressbar', { name: 'تقدم التقييم' })).toBeVisible();
  await go(page, 'المفتاح');
  await expect(say(page)).toHaveText('يجري تقييم مساعد الموقع الآن');
  await stage(page).getByRole('button', { name: 'تابع التقييم' }).click();
  await pane(page, 'التقييم').getByRole('button', { name: 'أوقف' }).click();
  await expect.poll(() => calls.some((c) => c.action === 'admin.agent-eval-cancel' && c.body.run_id === 'run-0002-aaaa')).toBe(true);
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  // يبدأ تقييم جديد والدفعة الأولى لم تعد بعد
  await stage(page).getByRole('button', { name: 'شغّل التقييم' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'شغّل' }).click();
  await expect.poll(() => calls.filter((c) => c.action === 'admin.agent-eval-step').length).toBe(2);
  await pane(page, 'التقييم').getByRole('button', { name: 'أوقف' }).click();
  await expect.poll(() => calls.filter((c) => c.action === 'admin.agent-eval-cancel').length).toBe(2);
  release();
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('tab', { name: 'التقييم' })).toHaveAttribute('aria-selected', 'true');
});

test('رد ناجح بلا أي حقل لا يكسر الشاشة في أي لسان', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const bare = () => ({ success: true });
  await setup(page, { replies: { 'admin.agent-state': () => ({ success: true, ready: true, can_write: true }), 'admin.agent-usage': bare, 'admin.agent-conversations': bare, 'admin.agent-eval-runs': bare, 'admin.settings': bare } });
  await expect(say(page)).toHaveText('لم تصل حال مساعد الموقع كاملة');
  await expect(await go(page, 'المحادثات')).toContainText('وصل الرد بلا محادثات');
  await expect(await go(page, 'التقييم')).toContainText('وصل الرد بلا تشغيلات');
  await expect(await go(page, 'الإنفاق')).toContainText('إنفاق اليوم لم يصل');
  await expect(await go(page, 'المفتاح')).toContainText('لم تصل حال المفتاح');
  await expect(page.locator('body')).not.toContainText(/undefined|NaN/);
  expect(errors).toEqual([]);
});
