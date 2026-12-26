// تكييف الإرشاد بالمستوى ومفتاح «الإرشاد» (تصور الإرشاد، الخيار ب): المتقدم «المرجع المنهجي» مطويًا ومساعد الحقل أيقونة،
// والمتوسط «متى تستخدمه» ظاهرًا، والتأسيسي بسبب البُعد يُفسَّر له مرة. الخلفية مُحاكاة
import { test, expect } from '@playwright/test';
import { openRow } from './doc-rows.js';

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
const meAi = (m) => ({ ...m, guidance: { ready: true, signals: [], ai: true } });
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
    if (q.action === 'guide.state') return r.fulfill({ json: { success: true, gate: { ok: true, reason: null }, left: 10, retention_days: 90, messages: [] } });
    const json = q.action === 'me' ? meAi(me) : q.action === 'capstone.get' ? capstone
      : q.action === 'models.get' ? { success: true, capstone: { status: 'draft', locked: false }, initiative: 'رقمنة خدمات المستفيدين', imports: {}, sector: 'gov', model, submission: ans ? { status: 'draft', answers: ans } : null }
        : q.action === 'certificate' ? { success: true, certificate: null } : { success: true };
    return r.fulfill({ json });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-formux-0000000000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await openRow(page, 'tasks');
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
  await expect(page.getByRole('button', { name: 'تلقائي', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('guidance-why')).toHaveCount(0);
});

test('المتوسط: «متى تستخدمه» ظاهر بلا مرجع مطوي', async ({ page }) => {
  await open(page, at('intermediate'));
  await expect(page.locator('.ws-when')).toBeVisible();
  await expect(page.getByTestId('method-ref')).toHaveCount(0);
});

test('التأسيسي بسبب البُعد: سطر التفسير مرة، و«أقل» يحوّل إلى المختصر ويُحفظ', async ({ page }) => {
  await open(page, at('beginner', 'advanced'));
  const why = page.getByTestId('guidance-why');
  await expect(why).toContainText('نعرض إرشادًا أكثر هنا لأن هذا البعد جديد عليك');
  await expect(page.locator('.ws-when')).toBeVisible();
  await why.getByRole('button', { name: 'أقل' }).click();
  await expect(why).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'مختصر', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('method-ref')).toBeVisible();
  await expect.poll(async () => await page.evaluate(() => localStorage.getItem('mi_leaders_guidance'))).toBe('brief');
  await page.getByRole('button', { name: 'كامل', exact: true }).click();
  await expect(page.getByTestId('method-ref')).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await openRow(page, 'tasks');
  await page.getByTestId('task-list').getByRole('button', { name: /المبرر/ }).first().click();
  await page.waitForSelector('.mf');
  await expect(page.getByRole('button', { name: 'كامل', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('guidance-why')).toHaveCount(0);
});

// من المكتبة (خارج الفصول) حيث العمود الجانبي. مساعد الحقل لا يكون إلا في فصول الوثيقة (AssistantContext في Capstone.jsx): لقطات المستويات الثلاثة
async function openLibrary(page, model) {
  const { createMockServer } = await import('../shared/video/mock-server.js');
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'models.list') return route.fulfill({ json: { success: true, points: { total: 0, rank: null }, models: [{ ...model, capstone: true, fields_n: 3, progress: { filled: 0, total: 3 }, submission: null }] } });
    if (b.action === 'models.get') return route.fulfill({ json: { success: true, model, submission: null, initiative: 'رقمنة خدمات المستفيدين', sector: 'gov', imports: {}, capstone: { status: 'draft', locked: false } } });
    if (b.action === 'guide.state') return route.fulfill({ json: { success: true, gate: { ok: true, reason: null }, left: 10, retention_days: 90, messages: [] } });
    const json = srv.reply(b);
    if (b.action === 'me' && json?.participant) { json.participant.is_demo = false; json.guidance = { ready: true, signals: [], ...(json.guidance || {}), ai: true }; }
    await route.fulfill({ json });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_session', 'tok-demo-recording-000000000000'); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await page.goto(APP);
  await page.locator('[data-tour="nav-handbook"]').filter({ visible: true }).first().click();
  await page.getByRole('tab', { name: /النماذج التعليمية/ }).click();
  await page.getByText(model.title_ar).first().click();
  await page.waitForSelector('.mf');
}

for (const [level, top, aside] of [['advanced', 'advanced', false], ['intermediate', 'intermediate', true], ['beginner', 'advanced', true]]) {
  test(`المكتبة، ${level}: العمود الجانبي ${aside ? 'ظاهر' : 'غائب'} `, async ({ page }) => {
    await openLibrary(page, { ...opt, level, top_level: top });
    await expect(page.locator('aside')).toHaveCount(aside ? 1 : 0);
    if (level === 'beginner') await expect(page.getByTestId('guidance-why')).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/after-${level}.png`, fullPage: true });
  });
}

// المساعد مفتوح في الفصل: أيقونة «؟» للمتقدم بالاسم المقروء نفسه، ونص للمتوسط والتأسيسي
for (const [level, icon] of [['advanced', true], ['intermediate', false], ['beginner', false]]) {
  test(`الفصل، ${level}: مساعد الحقل ${icon ? 'أيقونة' : 'نص'}`, async ({ page }) => {
    await open(page, at(level));
    const ask = page.getByRole('button', { name: /اسأل المساعد عن حقل/ }).first();
    await expect(ask).toBeVisible();
    if (icon) await expect(ask).toHaveClass(/as-ask-icon/); else await expect(ask).not.toHaveClass(/as-ask-icon/);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/after-${level}-chapter.png`, fullPage: true });
  });
}
