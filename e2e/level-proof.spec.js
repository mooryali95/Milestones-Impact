// إثبات المستوى للمشارك (تصور 2026-12-24، المرحلة أ2): بعد القياس تُفتح الرحلة بمستوى مبدئي بلا انتظار، ثم ثلاثة أسئلة عن
// مبادرته، ثم حالة كل إطار: قراءة أو عرض أو حديث أو مستوى مثبت واعتراض واحد. الخلفية مُحاكاة، ونصوص الأسئلة والحالات من level-proof.js.
import { expect, test } from '@playwright/test';
import { answersMissing, PROOF_ASKS, PROOF_MIN, proofForMe } from '../supabase/functions/leaders-api/level-proof.js';

const APP = 'http://localhost:4304/';
const AXE = require.resolve('axe-core/axe.min.js');
const DIMS = ['milestone', 'impact', 'leadership'];
const SCREEN = '[data-testid="level-proof"]';

test.use({ serviceWorkers: 'block', timezoneId: 'Asia/Riyadh', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 390, height: 844 } });

const stage = (key, title_ar, status, items = [], extra = {}) => ({ key, title_ar, phase: 'admission', status, items, done: 0, total: 0, ...extra });
const gate = (code) => [{ id: code, code, kind: 'auto', auto: true, status: 'done', required: true, title_ar: code }];
const open = (dimension, extra = {}) => ({ dimension, status: 'open', variant: 'own', answer: null, exam_level: 'beginner', ...extra });

async function start(page, { rows = DIMS.map((d) => open(d)), state = 'open', opened = true, me = {}, view = '' } = {}) {
  const s = { rows, state, calls: [], fail: {} };
  const summary = () => ({ state: s.state, due_at: s.rows.some((r) => r.status === 'open') && s.state === 'open' ? '2999-01-20T09:00:00Z' : null, dims: s.rows.map(proofForMe) });
  const account = () => {
    const approved = s.rows.length > 0 && s.rows.every((r) => r.status === 'confirmed');
    return {
      success: true,
      participant: { id: 'p1', full_name: 'سارة عبدالله الأحمد', email: 'sara@x.sa', status: 'placed', organization_linked: true, consented_at: '2026-11-01T00:00:00Z' },
      profile: { opened, provisional: opened && !approved, approved, dimensions: [], track: { title: 'مسار التنفيذ' } },
      journey: [stage('profile', 'الملف الشخصي', 'done', gate('P-INFO')), stage('assessment', 'تحديد المستوى', 'done', gate('A-DONE'))],
      baseline_submitted_at: '2026-12-01T10:00:00Z', progress: 20, passkeys: 1, prompt_passkey: false, milestones: [], level_proof: s.rows.length ? summary() : null, ...me,
    };
  };
  const set = (dimension, patch, next) => { s.rows = s.rows.map((r) => (r.dimension === dimension ? { ...r, ...patch } : r)); if (next) s.state = next; return { success: true, ready: true, ...summary() }; };
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    s.calls.push(b);
    const failed = s.fail[b.action];
    const reply = failed || {
      me: account,
      'proof.mine': () => ({ success: true, ready: true, ...summary() }),
      'proof.save': () => { for (const [d, x] of Object.entries(b.answers)) set(d, x); return { success: true, saved_at: new Date().toISOString() }; },
      'proof.submit': () => {
        const short = answersMissing(b.answers, Object.keys(b.answers));
        if (short.length) return { success: false, code: 'incomplete', message: 'أكمل إجابة كل إطار ثم أرسلها', dimensions: short };
        for (const [d, x] of Object.entries(b.answers)) set(d, { ...x, status: 'submitted', submitted_at: '2026-12-20T10:00:00Z' });
        s.state = 'sent';
        return { success: true, ready: true, ...summary() };
      },
      'proof.offer': () => set(b.dimension, { status: 'confirmed', final_level: b.accept ? 'intermediate' : 'beginner', decided_at: '2026-12-21T10:00:00Z' }, 'done'),
      'proof.object': () => set(b.dimension, { objected_at: '2026-12-22T10:00:00Z' }),
    }[b.action]?.() || { success: true };
    await route.fulfill({ json: reply });
  });
  await page.addInitScript(() => {
    localStorage.setItem('mi_leaders_session', 'tok-proof-00000000000000000');
    localStorage.setItem('mi_leaders_welcome_seen', 'true');
  });
  await page.goto(`${APP}${view}`);
  return s;
}
const box = (page, d) => page.locator(`textarea[data-dimension="${d}"]`);
const long = (t) => `${t} `.padEnd(PROOF_MIN + 10, 'كلمة ');
const button = (page, name) => page.locator(SCREEN).getByRole('button', { name, exact: true });
/** يمر على الأسئلة بالترتيب ويكتب ما أُعطي لكل إطار، ثم يقف عند المراجعة */
const walk = async (page, text) => {
  for (const d of DIMS) {
    await expect(box(page, d)).toBeVisible();
    if (text[d]) await box(page, d).fill(text[d]);
    await button(page, d === DIMS.at(-1) ? 'راجع ما كتبته' : 'التالي').click();
  }
  await expect(page.getByRole('heading', { name: 'راجع إجاباتك' })).toBeFocused();
};
const noOverflow = (page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
/** ما يُضغط في الشاشة وارتفاعه أقل من 44، والمفتاح يُضغط من سطره كله */
const touch = (page) => expect.poll(() => page.locator(SCREEN).evaluate((el) => [...el.querySelectorAll('button, textarea, summary, label:has(input)')].map((x) => [x.textContent, Math.round(x.getBoundingClientRect().height)]).filter(([, h]) => h < 44))).toEqual([]);
const axe = async (page, sel) => {
  await page.addScriptTag({ path: AXE });
  const bad = await page.evaluate(async (q) => (await window.axe.run(q, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`), sel);
  expect(bad).toEqual([]);
};

test('بعد القياس: رحلة مفتوحة بمستوى مبدئي بلا نص انتظار، والبطاقة وزر الشريط يفتحان الأسئلة', async ({ page }) => {
  await start(page);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('خطوتك الآن: ');
  await expect(page.locator('#main')).not.toContainText(/قيد المراجعة|بانتظار اعتماد|بعد اعتماد مسارك|ماذا يحدث الآن|ابدأ بالفصل الأول/);
  const card = page.locator('.stp-now');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('أثبت مستواك من عملك');
  await expect(card).toContainText('أسئلة عن مبادرتك أنت');
  await expect(card).toContainText('ورحلتك مستمرة');
  await noOverflow(page);
  await page.getByTestId('next-bar').getByRole('button', { name: 'أجب عن الأسئلة' }).click();
  await expect(page.locator(SCREEN).getByRole('heading', { level: 1 })).toHaveText('إثبات مستواك');
  await page.goBack();
  await expect(card).toBeVisible();
});

test('المستقل: من القياس إلى الدفع مباشرة بلا انتظار اعتماد، وبلا كلمة «معتمد»', async ({ page }) => {
  await start(page, { state: 'later', me: { access: { enabled: true, assessment: 'paid', program: null, prices: { currency: 'USD', assessment: 100, program: 9900 }, sponsor: null, request: null } } });
  await expect(page.getByRole('heading', { name: 'أكمل رحلتك في البرنامج' })).toBeVisible();
  await expect(page.locator('.pay-card')).toContainText('ظهر مستواك المبدئي');
  await expect(page.locator('.pay-card')).not.toContainText(/اعتُمد|المعتمد/);
  await expect(page.getByRole('heading', { name: 'مسارك قيد الاعتماد' })).toHaveCount(0);
});

test('الأسئلة بلوحة المفاتيح: التبديل إلى الحالة، والناقص يأخذ التركيز، والحفظ آلي، ثم الإرسال وحالة كل إطار', async ({ page }) => {
  const s = await start(page, { view: '?tab=proof' });
  for (const [i, d] of DIMS.entries()) {
    await expect(page.getByLabel(PROOF_ASKS[d].own)).toBeVisible();
    await expect(page.locator('textarea')).toHaveCount(1);
    await expect(page.getByTestId('step-at')).toContainText(`السؤال ${i + 1} من 3`);
    await axe(page, SCREEN);
    await noOverflow(page);
    // «التالي» لا يُمنع والحقل فارغ، والتركيز إلى السؤال التالي
    if (i < 2) {
      await expect(button(page, 'التالي')).toBeEnabled();
      await button(page, 'التالي').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('heading', { level: 2, name: PROOF_ASKS[DIMS[i + 1]].own })).toBeFocused();
    }
  }
  await button(page, 'السابق').click();
  // التبديل بالمسافة: السؤال يتغير وما كُتب يبقى
  await box(page, 'impact').fill('بداية إجابة');
  const swap = page.getByTestId('proof-ask-impact').getByRole('switch', { name: 'لم يمر بي هذا الموقف' });
  await swap.focus();
  await page.keyboard.press('Space');
  await expect(swap).toBeChecked();
  await expect(page.getByLabel(PROOF_ASKS.impact.case)).toHaveValue('بداية إجابة');
  await expect.poll(() => s.calls.findLast((c) => c.action === 'proof.save')?.answers.impact).toEqual({ variant: 'case', answer: 'بداية إجابة' });
  await expect(page.getByTestId('proof-save-state')).toHaveText('محفوظ');
  // ناقص: تسمّيه المراجعة، ولا إرسال، والتركيز في أول حقل ناقص
  const send = button(page, 'أرسل إجاباتك');
  await button(page, 'السابق').click();
  await walk(page, { milestone: long('بديل') });
  await expect(page.locator(SCREEN).getByText(`أكمل إجابتك إلى ${PROOF_MIN} حرفًا على الأقل.`)).toHaveCount(2);
  await axe(page, SCREEN);
  await noOverflow(page);
  await send.click();
  await expect(box(page, 'impact')).toBeFocused();
  await expect(box(page, 'impact')).toHaveAttribute('aria-invalid', 'true');
  await axe(page, SCREEN);
  expect(s.calls.some((c) => c.action === 'proof.submit')).toBe(false);
  await box(page, 'impact').fill(long('افتراض'));
  await button(page, 'التالي').click();
  await expect(box(page, 'leadership')).toBeFocused();
  await box(page, 'leadership').fill(long('مدير'));
  await button(page, 'راجع ما كتبته').click();
  await expect(page.locator(SCREEN)).toContainText('بعد الإرسال لا تُعدَّل الإجابات. يقرؤها من لم يطلع على نتيجة قياسك.');
  await expect(send).toBeEnabled();
  await send.focus();
  await page.keyboard.press('Enter');
  for (const d of DIMS) await expect(page.getByTestId(`proof-state-${d}`)).toContainText('قيد القراءة');
  await expect(page.getByRole('status').filter({ hasText: 'وصلت إجاباتك' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page.locator('textarea')).toHaveCount(0);
  expect(s.calls.find((c) => c.action === 'proof.submit').answers).toEqual({ milestone: { variant: 'own', answer: long('بديل') }, impact: { variant: 'case', answer: long('افتراض') }, leadership: { variant: 'own', answer: long('مدير') } });
  await noOverflow(page);
  await axe(page, SCREEN);
  // لا شيء ينتظره في الرحلة، والحالة تبقى في متناوله
  await page.getByRole('button', { name: '→ رحلتي' }).click();
  await expect(page.getByTestId('proof-card')).toHaveCount(0);
});

test('لم يصل الإرسال: ما كُتب باقٍ والرسالة ظاهرة، ثم ينجح', async ({ page }) => {
  const s = await start(page, { view: '?tab=proof' });
  await walk(page, Object.fromEntries(DIMS.map((d) => [d, long(d)])));
  s.fail['proof.submit'] = { success: false, code: 'busy', message: 'الخدمة مشغولة الآن، حاول بعد قليل' };
  await button(page, 'أرسل إجاباتك').click();
  await expect(page.getByRole('alert')).toContainText('الخدمة مشغولة الآن');
  for (const d of DIMS) await expect(page.locator('.wr-text').filter({ hasText: long(d).trim() })).toBeVisible();
  delete s.fail['proof.submit'];
  await button(page, 'أرسل إجاباتك').click();
  await expect(page.getByTestId('proof-state-impact')).toContainText('قيد القراءة');
});

test('الأسئلة والمراجعة على شاشة ضيقة: لا شريط تنقل ولا استشارة ولا تمرير أفقي، وكل ما يُضغط بمقاس الإصبع، والشريط يعود مع الحالات', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await start(page, { view: '?tab=proof' });
  const quiet = async () => {
    await expect(page.locator('.tabbar')).toBeHidden();
    await expect(page.locator('.cs-fab')).toBeHidden();
    await noOverflow(page);
    await touch(page);
  };
  await expect(box(page, 'milestone')).toBeVisible();
  await quiet();
  await walk(page, Object.fromEntries(DIMS.map((d) => [d, `${long(d)}${'كلمةطويلةبلافراغ'.repeat(6)}`])));
  await quiet();
  // «عدّل» يعود إلى سؤاله بنصه
  await page.getByRole('button', { name: /^عدّل: / }).nth(1).click();
  await expect(box(page, 'impact')).toHaveValue(/^impact /);
  await button(page, 'التالي').click();
  await button(page, 'راجع ما كتبته').click();
  await button(page, 'أرسل إجاباتك').click();
  await expect(page.getByTestId('proof-state-impact')).toContainText('قيد القراءة');
  await expect(page.locator('.tabbar')).toBeVisible();
  await noOverflow(page);
});

test('العرض والحديث والمستوى المثبت، ثم اعتراض واحد', async ({ page }) => {
  const answered = { answer: long('إجابتي'), submitted_at: '2026-12-20T10:00:00Z' };
  const s = await start(page, {
    state: 'offer', view: '?tab=proof',
    rows: [open('milestone', { ...answered, status: 'offer', offer_level: 'intermediate' }), open('impact', { ...answered, status: 'talk', talk_reason: 'sample' }), open('leadership', { ...answered, status: 'confirmed', final_level: 'intermediate' })],
  });
  const offer = page.getByTestId('proof-state-milestone');
  await expect(offer).toContainText('متوسط');
  await expect(page.getByTestId('proof-state-impact')).toContainText('حديث قصير مطلوب');
  await expect(page.getByTestId('proof-state-impact')).toContainText('اختيار عشوائي لواحد من كل عشرة');
  await axe(page, SCREEN);
  await noOverflow(page);
  await touch(page);
  await expect(page.locator(SCREEN).locator('.btn.gold')).toHaveCount(1);
  await expect(offer.getByRole('button', { name: 'أبقِ مستواي كما هو' })).toBeVisible();
  await offer.getByRole('button', { name: 'اقبل المستوى الأعلى' }).click();
  await expect(offer).toContainText('مستواك المثبت: متوسط');
  expect(s.calls.find((c) => c.action === 'proof.offer')).toMatchObject({ dimension: 'milestone', accept: true });
  // اعتراض واحد في الإطار، بسبب مكتوب
  const lead = page.getByTestId('proof-state-leadership');
  await lead.getByRole('button', { name: 'أعترض على هذا المستوى' }).click();
  await expect(lead.getByRole('textbox')).toBeFocused();
  await expect(lead.getByRole('button', { name: 'إلغاء' })).toBeEnabled();
  await expect(lead.getByRole('button', { name: 'أرسل الاعتراض' })).toBeDisabled();
  await axe(page, SCREEN);
  await noOverflow(page);
  await touch(page);
  // الإلغاء: التركيز إلى الزر الذي فتحه، ولا يُرسل شيء ولا يبقى ما كُتب
  await lead.getByRole('textbox').fill('نص تراجع عنه');
  await lead.getByRole('button', { name: 'إلغاء' }).click();
  await expect(lead.getByRole('button', { name: 'أعترض على هذا المستوى' })).toBeFocused();
  expect(s.calls.some((c) => c.action === 'proof.object')).toBe(false);
  await page.keyboard.press('Enter');
  await expect(lead.getByRole('textbox')).toHaveValue('');
  await lead.getByRole('textbox').fill('أقود فريقين منذ أربع سنوات');
  await lead.getByRole('button', { name: 'أرسل الاعتراض' }).click();
  await expect(lead.getByTestId('proof-objecting')).toBeVisible();
  await expect(lead.getByRole('button', { name: 'أعترض على هذا المستوى' })).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'وصل اعتراضك' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  expect(s.calls.find((c) => c.action === 'proof.object')).toMatchObject({ dimension: 'leadership', text: 'أقود فريقين منذ أربع سنوات' });
});

test('عرضان وسؤال مفتوح: زر بارز واحد في الحالات، والسؤال يُفتح منها', async ({ page }) => {
  const answered = { answer: long('إجابتي'), submitted_at: '2026-12-20T10:00:00Z', status: 'offer', offer_level: 'intermediate' };
  await start(page, { state: 'open', view: '?tab=proof', rows: [open('milestone', answered), open('impact', answered), open('leadership')] });
  const gold = page.locator(SCREEN).locator('.btn.gold');
  await expect(page.getByRole('button', { name: 'اقبل المستوى الأعلى' })).toHaveCount(2);
  await expect(gold).toHaveCount(1);
  await expect(page.getByTestId('proof-state-milestone').locator('.btn.gold')).toHaveText('اقبل المستوى الأعلى');
  await axe(page, SCREEN);
  await noOverflow(page);
  await page.locator(SCREEN).getByRole('button', { name: /أجب عن الأسئلة/ }).click();
  await expect(box(page, 'leadership')).toBeVisible();
  await expect(gold).toHaveCount(1);
});

test('طُلبت إعادة قياسه ورحلته مفتوحة: نص الخادم وزر يفتح القياس، والتنقل باقٍ', async ({ page }) => {
  await start(page, { state: 'later', me: { retake: { title: 'نحتاج منك إعادة قياس تحديد المستوى', text: 'رحلتك مفتوحة وما كتبته فيها محفوظ، فأعد القياس بتأنٍّ.', requested_at: '2026-12-20T10:00:00Z' } } });
  const note = page.getByTestId('retake-open');
  await expect(note).toHaveAttribute('role', 'alert');
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action !== 'assessment.get') return route.fallback();
    return route.fulfill({ json: { success: true, assessment: { id: 'a2', kind: 'baseline', status: 'in_progress', est_minutes: 35 }, questions: [{ id: 'm3', dimension: 'milestone', tier: 'knowledge', kind: 'choice', text: 'أي النقاط تمثل بوابة مرحلة؟', options: [{ k: 0, label: 'الاجتماع الأسبوعي' }, { k: 1, label: 'قرار الاستمرار' }] }], answers: {}, before: {}, retake: null } });
  });
  await note.getByRole('button', { name: 'أعد القياس' }).click();
  await expect(page.getByRole('button', { name: 'ابدأ' })).toBeVisible();
  await page.getByRole('button', { name: 'لاحقًا' }).click();
  await expect(note).toBeVisible();
});

test('من ينتظر الاعتماد يرى ما كان يراه: لا بطاقة إثبات، والشاشة لا تُفتح برابطها', async ({ page }) => {
  await start(page, { rows: [], opened: false, state: 'none', view: '?tab=proof' });
  await expect(page.getByText('ماذا يحدث الآن؟')).toBeVisible();
  await expect(page.locator(SCREEN)).toHaveCount(0);
  await expect(page.getByTestId('proof-card')).toHaveCount(0);
});
