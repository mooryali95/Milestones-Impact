// تكييف الإرشاد بالمستوى ومفتاح «الإرشاد» (تصور الإرشاد، الخيار ب): المتقدم «المرجع المنهجي» مطويًا ومساعد الحقل أيقونة،
// والمتوسط «متى تستخدمه» ظاهرًا، والتأسيسي بسبب البُعد يُفسَّر له مرة. الخلفية مُحاكاة
import { test, expect } from '@playwright/test';

const APP = 'http://localhost:4304/';
const SHOTS = process.env.GUIDANCE_SHOTS || null;
const sections = [
  { id: 'm-charter', key: 'initiative-charter', title: 'بطاقة المبادرة', dimension: 'milestone', complete: true, missing: 0, status: 'reviewed' },
  { id: 'm-opt', key: 'options-analysis', title: 'المبرر والبدائل', dimension: 'milestone', complete: false, missing: 3, status: 'draft' },
  { id: 'm-raid', key: 'raid', title: 'المخاطر', dimension: 'milestone', complete: false, missing: 1, status: 'draft' },
];
const capstone = { success: true, initiative: 'رقمنة خدمات المستفيدين', scope: 'project', scope_title: 'مشروع', track: { title: 'مسار التنفيذ المؤثر', priority: 'milestone' },
  capstone: { status: 'draft', status_title: 'قيد البناء', summary: '' }, sections,
  checks: [{ key: 'do-nothing', title: 'بديل «عدم التدخل» ضمن البدائل', ok: false, detail: null }],
  readiness: 40, ready_min: 80, card: { state: 'approved', sla: 'يومي عمل' }, can_submit: false, blocker: 'فصول لم تكتمل',
  tasks: { required: [{ key: 'section:options-analysis', title: 'أكمل فصل «المبرر والبدائل»', detail: '3 حقول', section: 'options-analysis' }, { key: 'section:raid', title: 'أكمل فصل «المخاطر»', detail: '', section: 'raid' }], improve: [], deferred: [] }, project_weight: 30, rubric: [] };
const me = { success: true, participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled' },
  profile: { full_name: 'سارة الأحمد', approved: true, level: 'intermediate', track: { title: 'مسار التنفيذ المؤثر' }, work_scope: 'project' },
  journey: [['profile', 'الملف الشخصي', 'admission', 'done'], ['assessment', 'تحديد المستوى', 'admission', 'done'], ['training', 'التدريب', 'qualification', 'active']].map(([key, title_ar, phase, status]) => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 })), progress: 80, passkeys: 1, prompt_passkey: false };
const opt = { id: 'm-opt', key: 'options-analysis', title_ar: 'المبرر والبدائل', summary_ar: 'لماذا هذه المبادرة، وما البدائل التي قارنتها.', points: 10, dimension: 'milestone', level: 'beginner', min_level: 'beginner',
  when_ar: 'بعد بطاقة المبادرة، وقبل الالتزام بخطة أو ميزانية.', steps_ar: 'اجمع الدليل\nاكتب البدائل', source_ar: 'HM Treasury Green Book',
  fields: [
    { key: 'evidence', label: 'ما الدليل على أن المشكلة حقيقية؟', hint: 'المؤشر: رقم يدل على المشكلة', type: 'table', columns: ['المؤشر', 'القيمة الحالية', 'المصدر والتاريخ'], cols_view: [0, 1, 2], col_labels: ['المؤشر', 'الرقم اليوم', 'المصدر'], min_rows: 1 },
    { key: 'options', label: 'ما الحلول الممكنة؟', hint: 'ابدأ بـ«عدم التدخل»', type: 'table', columns: ['البديل', 'مزاياه وعيوبه', 'التكلفة', 'الأثر', 'المخاطر'], cols_view: [0, 1], col_labels: ['البديل', 'مزاياه وعيوبه'], cols_req: [0, 1], min_rows: 2 },
    { key: 'recommendation', label: 'أي حل اخترت، ولماذا؟', hint: 'قل لماذا يتفوق على غيره', type: 'textarea' },
  ] };
const raid = { ...opt, id: 'm-raid', key: 'raid', title_ar: 'سجل المخاطر', summary_ar: 'المخاطر والافتراضات والاعتماديات، ومن يتابع كلًا منها.', when_ar: 'عند التخطيط، ثم في كل مراجعة دورية للمبادرة.', level: 'intermediate', min_level: 'intermediate', fields: [
  { key: 'items', label: 'البنود', hint: 'كل خطر وافتراض واعتمادية', type: 'table', columns: ['الرمز', 'النوع', 'الوصف', 'الاحتمال (1 إلى 5)', 'شدة الأثر (1 إلى 5)', 'المالك', 'الاستجابة', 'تاريخ المراجعة'], min_rows: 3 },
  { key: 'note', label: 'ملاحظة', type: 'textarea' }] };
const filled = { evidence: [['مدة الانتظار', '9 أيام', 'نظام الطلبات 2025']], options: [['عدم التدخل', 'لا كلفة؛ يستمر الانتظار', '', '', ''], ['بوابة حجز', 'asdfghjkl qwerty', '', '', '']] };

async function open(page, model, ans = null, { failSave = false } = {}) {
  await page.route(/functions\/v1\/leaders-api/, (r) => {
    const q = JSON.parse(r.request().postData() || '{}');
    if (q.action === 'models.save' && failSave) return r.fulfill({ status: 500, json: { success: false, message: 'خطأ في الخادم' } });
    const json = q.action === 'me' ? me : q.action === 'capstone.get' ? capstone
      : q.action === 'models.get' ? { success: true, capstone: { status: 'draft', locked: false }, initiative: 'رقمنة خدمات المستفيدين', imports: {}, sector: 'gov', model, submission: ans ? { status: 'draft', answers: ans } : null }
        : q.action === 'certificate' ? { success: true, certificate: null } : { success: true };
    return r.fulfill({ json });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-formux-0000000000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await page.getByTestId('task-list').getByRole('button', { name: new RegExp(model.key === 'raid' ? 'المخاطر' : 'المبرر') }).first().click();
  await page.waitForSelector('.mf');
}

const at = (level, top_level = level) => ({ ...opt, level, top_level });

test.use({ viewport: { width: 1280, height: 900 } });

test('المتقدم: «المرجع المنهجي» مطوي يُفتح بنقرة، والمثال عند الطلب', async ({ page }) => {
  await open(page, at('advanced'));
  const ref = page.getByTestId('method-ref');
  await expect(ref).toBeVisible();
  await expect(page.locator('.ws-when')).toBeHidden();
  await ref.locator('summary').click();
  await expect(page.locator('.ws-when')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'تلقائي' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('guidance-why')).toHaveCount(0);
  if (SHOTS) { await ref.locator('summary').click(); await page.screenshot({ path: `${SHOTS}/after-advanced.png`, fullPage: true }); }
});

test('المتوسط: «متى تستخدمه» ظاهر بلا مرجع مطوي', async ({ page }) => {
  await open(page, at('intermediate'));
  await expect(page.locator('.ws-when')).toBeVisible();
  await expect(page.getByTestId('method-ref')).toHaveCount(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/after-intermediate.png`, fullPage: true });
});

test('التأسيسي بسبب البُعد: سطر التفسير مرة، و«أقل» يحوّل إلى المختصر ويُحفظ', async ({ page }) => {
  await open(page, at('beginner', 'advanced'));
  const why = page.getByTestId('guidance-why');
  await expect(why).toContainText('نعرض إرشادًا أكثر هنا لأن هذا البعد جديد عليك');
  await expect(page.locator('.ws-when')).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/after-beginner.png`, fullPage: true });
  await why.getByRole('button', { name: 'أقل' }).click();
  await expect(why).toHaveCount(0);
  await expect(page.getByRole('radio', { name: 'مختصر' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('method-ref')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('mi_leaders_guidance'))).toBe('brief');
  await page.getByRole('radio', { name: 'كامل' }).click();
  await expect(page.getByTestId('method-ref')).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await page.getByTestId('task-list').getByRole('button', { name: /المبرر/ }).first().click();
  await page.waitForSelector('.mf');
  await expect(page.getByRole('radio', { name: 'كامل' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('guidance-why')).toHaveCount(0);
});
