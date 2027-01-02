// الطابور والشبكة بطيئة أو القرار متأخر: لا تعذّر يضيع، ولا قفز عن البند المفتوح، ولا قرار مرتين، ولا قراءة قديمة. الخلفية مُحاكاة
// الخادم المحلي: http://localhost:4303 (منه تُعرف مجموعته في scripts/ops/e2e-groups.mjs)
import { test, expect } from '@playwright/test';
import { decisionScene, final, item, ITEMS, payment } from './support/decision-scene.js';
import { guardDesign } from './support/design-guard.js';

guardDesign(test);
const who = (page) => page.locator('.rvw-who');
const bar = (page) => page.locator('.rvw-foot');
const yes = (page, name) => page.getByRole('alertdialog').getByRole('button', { name }).click();
const row = (page, name) => page.locator('.rvw-queue ol').getByRole('button', { name });
/** رد يصل حين نطلق سراحه */
const later = () => { let go; const p = new Promise((r) => { go = r; }); return { p, go }; };
const PAY2 = item('payment_held', 'دفعة معلّقة', 'pay4', 'هند راشد', 'إكمال البرنامج', 'payments', 1, { participant_id: 'p5' });
const PAY3 = item('payment_held', 'دفعة معلّقة', 'pay5', 'طارق زيد', 'إكمال البرنامج', 'payments', 1, { participant_id: 'p6' });
const held = (b) => payment({ id: b.id });

test('حسم التظلّم يحدّث التقييم الختامي لصاحبه، فلا يبقى موقوفًا بقراءة قديمة', async ({ page }) => {
  const s = await decisionScene(page, [ITEMS.appeal, { ...ITEMS.final, id: 'p2', participant_id: 'p2', title: 'عمر علي', to: { tab: 'participants', id: 'p2' } }], { hash: '#/leaders/review?kind=capstone_appeal',
    reply: { 'admin.final-eval': () => final({ doc_hold: 'تظلّم المشارك من درجة وثيقته مفتوح' }) } });
  const reads = () => s.calls.filter((c) => c.action === 'admin.final-eval').length;
  await expect.poll(reads).toBe(1);   // قُرئ التالي مسبقًا والتظلّم مفتوح
  s.reply['admin.final-eval'] = () => final();
  await page.getByTestId('appeal-note').fill('راجعنا الأدلة والدرجة تعكسها');
  await bar(page).getByTestId('appeal-decide-go').click();
  await expect(bar(page).getByRole('button', { name: 'اعتمد', exact: true })).toBeEnabled();
  await expect(page.getByTestId('final-doc-hold')).toHaveCount(0);
  expect(reads()).toBe(2);
});

test('ترك البند والقبول جارٍ: النجاح لا ينقله عما فتحه، والتعذّر يُقال باسم صاحبه', async ({ page }) => {
  let wait = later();
  const s = await decisionScene(page, [ITEMS.payment, PAY2, PAY3], { hash: '#/leaders/review?kind=payment_held', reply: { 'admin.payment': held, 'admin.payment-held': () => wait.p } });
  await bar(page).getByRole('button', { name: 'اقبلها وافتح' }).click();
  await yes(page, 'اقبلها وافتح');
  await row(page, 'طارق زيد').click();
  await expect(who(page)).toContainText('طارق زيد');
  wait.go({ success: true });
  await expect(page.getByTestId('review-done')).toContainText('نورة سالم');
  await expect(who(page)).toContainText('طارق زيد');
  wait = later();
  await bar(page).getByRole('button', { name: 'اقبلها وافتح' }).click();
  await yes(page, 'اقبلها وافتح');
  await row(page, 'هند راشد').click();
  wait.go({ success: false, message: 'تعذّر الحفظ' });
  await expect(bar(page).getByRole('alert')).toContainText('لم يُحفظ قرار طارق زيد: تعذّر الحفظ');
  await expect(who(page)).toContainText('هند راشد');
  expect(s.sent.map((x) => x.id)).toEqual(['pay3', 'pay5']);
});

test('نقر مزدوج: التظلّم يُرسل مرة واحدة، والنموذج التالي لا يُحسم قبل قراءته', async ({ page }) => {
  const wait = later();
  const model = (id, name) => item('model', 'نموذج', id, name, 'نموذج التحليل', 'reviews', 2);
  const s = await decisionScene(page, [ITEMS.appeal, model('m1', 'أحمد فهد'), model('m2', 'سارة نايف')], { hash: '#/leaders/review?kind=capstone_appeal', reply: { 'admin.capstone-appeal': () => wait.p,
    'admin.submission': (b) => ({ success: true, submission: { id: b.id, status: 'submitted', updated_at: 'u1', submitted_at: '2026-12-10T08:00:00Z', answers: {}, learning_models: { id: 'x', key: 'swot', title_ar: 'نموذج التحليل', sections: [] }, participants: { full_name: 'أحمد' } } }) } });
  await page.getByTestId('appeal-note').fill('راجعنا الأدلة والدرجة تعكسها');
  await bar(page).getByTestId('appeal-decide-go').dblclick();
  await expect(bar(page).getByTestId('appeal-decide-go')).toBeDisabled();
  expect(s.sent).toHaveLength(1);
  wait.go({ success: true, capstone: { status: 'accepted' } });
  await expect(who(page)).toContainText('أحمد فهد');
  await expect.poll(() => s.calls.filter((c) => c.action === 'admin.submission').length).toBe(2);   // التالي مقروء
  await bar(page).getByRole('button', { name: 'علّمه مقروءًا' }).dblclick();
  await expect(who(page)).toContainText('سارة نايف');
  await expect(page.getByTestId('undo-toast')).toContainText('أحمد فهد');
  expect(s.sent).toHaveLength(1);
});

const DIMS = ['milestone', 'impact'];
const proof = (done = []) => ({ success: true, participant: { id: 'p8', full_name: 'سارة العلي' }, talk_ask: 'سؤال', dims: DIMS.map((d) => ({ id: `d-${d}`, dimension: d, ask: 'ما أصعب قرار؟', variant: 'own', answer: 'بدأت بفرع واحد.', rubric: { beginner: 'أ', intermediate: 'ب', advanced: 'ج' },
  ...(done.includes(d) ? { status: 'confirmed', read_level: 'beginner', exam_level: 'beginner', provisional_level: 'beginner', final_level: 'beginner' } : { status: 'submitted' }) })) });
test('إثبات المستوى: حفظ إطار لا يقفل بقية الإطارات، والمكتوب يعود بعد «لاحقًا» ويزول بالحفظ', async ({ page }) => {
  const P8 = item('level_proof', 'إثبات مستوى', 'p8', 'سارة العلي', 'إثبات المستوى', 'proofs', 3);
  const s = await decisionScene(page, [P8, ITEMS.payment], { hash: '#/leaders/review?kind=level_proof', reply: { 'admin.proof': proof(), 'admin.proof-read': () => { s.state.items = [{ ...P8, at: '2026-12-20T08:00:00Z' }, ITEMS.payment]; s.reply['admin.proof'] = proof(['milestone']); return proof(['milestone']); } } });
  const second = page.getByTestId('proof-card-impact').getByRole('textbox'), first = page.getByTestId('proof-card-milestone');
  const tab = (n) => page.getByRole('tablist', { name: 'الأطر' }).getByRole('tab').nth(n);
  await tab(1).click();
  await second.fill('ملاحظة على الإطار الثاني');
  await tab(0).click();
  await first.getByRole('radio').first().check();
  await page.getByTestId('proof-reading').getByRole('checkbox').check();
  await first.getByRole('button', { name: /احفظ/ }).click();
  await expect(first).toHaveAttribute('data-step', 'done');
  await expect.poll(() => s.calls.filter((c) => c.action === 'admin.inbox').length).toBeGreaterThan(1);
  await expect(page.getByText('وصلت نسخة أحدث')).toHaveCount(0);
  await bar(page).getByRole('button', { name: /^افتح/ }).click();
  await expect(second).toHaveValue('ملاحظة على الإطار الثاني');
  await bar(page).getByRole('button', { name: 'لاحقًا' }).click();
  await expect(who(page)).toContainText('نورة سالم');
  // نوع كل ما فيه مؤجَّل: اختياره يعود إليه
  await page.locator('.rvw-kinds').getByRole('button', { name: /إثبات/ }).click();
  await expect(second).toHaveValue('ملاحظة على الإطار الثاني');
});

test('لجنة التحكيم: تعذّر قراءتها يُقال ويُعاد، والإعادة للمجمع تُبقي البند ليُسند إلى بديل', async ({ page }) => {
  const PN = item('panel_overdue', 'تحكيم متأخر', 'p9', 'ريم سالم', 'محكّم متأخر', 'capstones', 4);
  const panel = (judges) => ({ success: true, panel: { enabled: true, state: 'late', cohort_id: 'c1', unassigned: false, pool: [{ id: 'e9', full_name: 'هدى سالم' }], preview: null, judges } });
  const j2 = { id: 'j2', name: 'ليلى حسن', status: 'assigned', assigned_at: '2026-12-10T08:00:00Z', due_date: '2026-12-20', late: true };
  const s = await decisionScene(page, [PN, ITEMS.payment], { hash: '#/leaders/review?kind=panel_overdue', reply: { 'admin.panel-item': { success: false, message: 'تعذّر قراءة اللجنة الآن' }, 'admin.panel-release': { success: true }, 'admin.panel-assign': { success: true } } });
  await expect(page.getByText('تعذّر قراءة اللجنة الآن')).toBeVisible();
  s.reply['admin.panel-item'] = panel([j2]);
  await bar(page).getByRole('button', { name: 'أعد المحاولة' }).click();
  await page.getByLabel(/سبب الإغلاق أو الدرجة/).fill('سبب كُتب ولم يُرسل');
  await bar(page).getByRole('button', { name: 'لاحقًا' }).click();
  await expect(who(page)).toContainText('نورة سالم');
  await row(page, 'ريم سالم').or(page.locator('.rvw-kinds').getByRole('button', { name: /محكّم|تحكيم/ })).first().click();
  await expect(page.getByLabel(/سبب الإغلاق أو الدرجة/)).toHaveValue('سبب كُتب ولم يُرسل');
  s.state.items = [ITEMS.payment];
  s.reply['admin.panel-item'] = panel([{ ...j2, status: 'released' }]);
  await page.getByRole('button', { name: 'أعده للمجمع' }).click();
  await yes(page, 'أعده للمجمع');
  await expect(page.getByText('أُعيد الإسناد للمجمع')).toBeVisible();
  await expect(who(page)).toContainText('ريم سالم');
  await page.getByLabel('أسند إلى محكّم').selectOption('e9');
  await page.getByRole('button', { name: 'أسنده' }).click();
  await yes(page, 'أسنده');
  await expect(page.getByTestId('review-done')).toContainText('أُسند: ريم سالم');
  await expect(who(page)).toContainText('نورة سالم');
});

test('الهاتف: «أعدها بملاحظات» والوثيقة أمامه تفتح القرار بحقله', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await decisionScene(page, [ITEMS.capstone]);
  await page.getByRole('button', { name: 'الوثيقة', exact: true }).click();
  await expect(page.locator('.rvw-body')).toBeHidden();
  await bar(page).getByTestId('decision-return').click();
  await expect(page.locator('.rvw-body')).toBeVisible();
  await expect(page.locator('.rvw-body textarea').first()).toBeVisible();
});

test('التقييم الختامي: حفظ المسودة داخل الطابور يُقال ولا يضيع أثره', async ({ page }) => {
  const draft = () => final({ record: { status: 'draft', adjust: { components: {} } } });   // ما يقرؤه بعد السحب
  const s = await decisionScene(page, [ITEMS.final, ITEMS.f360], { hash: '#/leaders/review?kind=final', reply: { 'admin.final-eval': final({ can_withdraw: true }), 'admin.final-eval-save': () => { s.reply['admin.final-eval'] = draft(); return { success: true, status: 'draft' }; } } });
  await page.getByRole('button', { name: 'اسحب للتعديل' }).click();
  await yes(page, 'اسحبه للتعديل');
  await expect(page.getByText('سُحب التقييم وعاد مسودة')).toBeVisible();
  await expect(who(page)).toContainText('خالد المطيري');
});

test('إثبات المستوى على الهاتف: لا تتسع الصفحة عن الشاشة، وشريط الأطر يُمرَّر وحده', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const P8 = item('level_proof', 'إثبات مستوى', 'p8', 'سارة العلي', 'إثبات المستوى', 'proofs', 3);
  await decisionScene(page, [P8, ITEMS.payment], { hash: '#/leaders/review?kind=level_proof', reply: { 'admin.proof': proof() } });
  await expect(page.getByRole('tablist', { name: 'الأطر' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});
