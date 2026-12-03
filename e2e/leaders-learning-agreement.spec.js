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
    submission: { status: 'submitted', answers: { project: 'مشروعي القديم', sponsor: 'وكيل الخدمات' } } });
  await expect(page.getByTestId('model-intro')).toContainText('اتفق مع مديرك الآن على ما تبقى من الرحلة');
  const project = page.locator('[data-field="project"] input');
  await expect(project).toBeDisabled();
  await expect(project).toHaveValue('نادي القراءة');
  await expect(page.locator('[data-field="project"]')).toContainText('ما كتبته سابقًا: «مشروعي القديم»');
  await expect(page.locator('[data-field="sponsor"] input')).toHaveValue('وكيل الخدمات');
  await expect(page.locator('[data-field="sponsor"]')).not.toContainText('ما كتبته سابقًا');
  await expect(page.getByText('Broad & Newstrom (1992)').first()).toBeAttached();
});
