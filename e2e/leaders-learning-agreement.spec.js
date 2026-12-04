// اتفاق التعلم مع مديرك، المرحلة 1: المشروع والراعي من البطاقة للقراءة، والقديم باقٍ ظاهر، والمقدمة بحسب بدء التدريب
import { test, expect } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';

const APP = 'http://localhost:4304/';
const model = { id: 'la1', key: 'learning-agreement', dimension: 'leadership', sort: 13, title_ar: 'اتفاق التعلم مع مديرك', points: 10, min_level: 'beginner', level: 'beginner',
  summary_ar: 'اتفاق قصير بينك وبين مديرك على سلوكين تطبقهما في عملك، وما يقدمه لك، وموعد تراجعان فيه ما تغير.',
  source_ar: 'Broad & Newstrom (1992)؛ Brinkerhoff؛ Kirkpatrick المستوى الثالث',
  fields: [
    { key: 'project', type: 'text', label: 'مبادرتك', required: false, bind: 'initiative', keep: true },
    { key: 'behaviors', type: 'textarea', label: 'السلوكان اللذان ستغيرهما في عملك، وكيف سيلاحظهما مديرك', required: true },
    { key: 'manager', type: 'textarea', label: 'ما يقدمه مديرك: وقت، أو صلاحية، أو فرصة تطبيق', required: true },
    { key: 'sponsor', type: 'text', label: 'راعي مبادرتك', required: false, bind: 'sponsor', keep: true },
    { key: 'review', type: 'date', future: true, label: 'موعد مراجعتك القادمة مع مديرك', required: true },
  ] };

async function open(page, extra) {
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'models.list') return route.fulfill({ json: { success: true, points: { total: 0, rank: null }, models: [{ ...model, fields_n: 5, progress: { filled: 0, total: 3 }, submission: null }] } });
    if (b.action === 'models.get') return route.fulfill({ json: { success: true, model, submission: null, initiative: 'نادي القراءة', sector: null, imports: {}, capstone: null, ...extra } });
    await route.fulfill({ json: srv.reply(b) });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_session', 'tok-demo-recording-000000000000'); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await page.goto(APP);
  await page.locator('[data-tour="nav-handbook"]').filter({ visible: true }).first().click();
  await page.getByRole('tab', { name: /النماذج التعليمية/ }).click();
  await page.getByText('اتفاق التعلم مع مديرك').first().click();
  await expect(page.getByRole('heading', { name: 'اتفاق التعلم مع مديرك' })).toBeVisible();
}

test('بعد بدء التدريب: سطر «ما تبقى من الرحلة»، والمشروع والراعي من البطاقة للقراءة، والقديم يبقى ظاهرًا', async ({ page }) => {
  await open(page, { sponsor: 'وكيل الخدمات', intro_ar: 'بدأ تدريبك، فاتفق مع مديرك الآن على ما تبقى من الرحلة.',
    submission: { status: 'draft', answers: { project: 'مشروعي القديم', sponsor: 'وكيل الخدمات' } } });
  await expect(page.getByTestId('model-intro')).toContainText('اتفق مع مديرك الآن على ما تبقى من الرحلة');
  const project = page.locator('[data-field="project"] input');
  await expect(project).toBeDisabled();
  await expect(project).toHaveValue('نادي القراءة');
  await expect(page.locator('[data-field="project"]')).toContainText('ما كتبته سابقًا: «مشروعي القديم»');
  await expect(page.locator('[data-field="sponsor"] input')).toHaveValue('وكيل الخدمات');
  await expect(page.locator('[data-field="sponsor"]')).not.toContainText('ما كتبته سابقًا');
  await expect(page.getByText('Broad & Newstrom (1992)').first()).toBeAttached();
});

// المرحلة 2: تأكيد المدير اختياري بعد التسليم، باقتراح المدير من 360، ولا يغيّر حالة البند
test('بعد التسليم: طلب تأكيد المدير اختياري، والإرسال يعرض الانتظار', async ({ page }) => {
  let sent = null;
  await open(page, { submission: { status: 'submitted', answers: {} }, intro_ar: 'بدأ تدريبك، فاتفق مع مديرك الآن على ما تبقى من الرحلة.',
    manager_confirm: { enabled: true, points: 10, status: 'none', can_send: true, can_resend: false, suggest: { name: 'خالد', email: 'boss@x.sa' } } });
  // يُسجَّل بعد open فيُقدَّم على معالجها (الأحدث أولًا في Playwright)
  await page.route(/functions\/v1\/leaders-api/, async (route, req) => {
    const b = JSON.parse(req.postData() || '{}');
    if (b.action !== 'agreement.invite') return route.fallback();
    sent = b;
    return route.fulfill({ json: { success: true, confirm: { enabled: true, points: 10, status: 'pending', name: b.name, can_send: false, can_resend: true } } });
  });
  const box = page.getByTestId('agreement-manager');
  await expect(box).toContainText('(اختياري)');
  // بعد التسليم لا يُدعى إلى الاتفاق من جديد
  await expect(page.getByTestId('model-intro')).toHaveCount(0);
  await expect(box.locator('input[type="email"]')).toHaveValue('boss@x.sa');
  await box.getByRole('button', { name: 'أرسل لمديرك' }).click();
  await expect(box).toContainText('ننتظر تأكيده');
  await expect(box.getByRole('button', { name: /أعد الإرسال/ })).toBeVisible();
  expect(sent).toMatchObject({ name: 'خالد', email: 'boss@x.sa' });
});

test('المفتاح مطفأ: لا يظهر طلب تأكيد المدير', async ({ page }) => {
  await open(page, { submission: { status: 'submitted', answers: {} }, manager_confirm: { enabled: false } });
  await expect(page.getByTestId('agreement-manager')).toHaveCount(0);
});

test('صفحة المدير: ملخص الاتفاق وزر واحد بلا دخول', async ({ page }) => {
  let confirmed = false;
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'agreement.get') return route.fulfill({ json: { success: true, done: false, leader: 'سارة', manager: 'خالد', summary: { behaviors: 'أفوض بوضوح', manager: 'لقاء شهري', review: '2027-01-10' } } });
    if (b.action === 'agreement.confirm') { confirmed = true; return route.fulfill({ json: { success: true, done: true } }); }
    return route.fulfill({ json: { success: false, message: 'x' } });
  });
  await page.goto(`${APP}agree?t=${'a'.repeat(43)}`);
  await expect(page.getByText('أفوض بوضوح')).toBeVisible();
  await expect(page.getByText('2027-01-10')).toBeVisible();
  await page.getByTestId('agree-confirm').click();
  await expect(page.getByTestId('agree-done')).toBeVisible();
  expect(confirmed).toBe(true);
});
