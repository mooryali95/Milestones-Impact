// م1 «الوضوح» (تصور وثيقة المبادرة الموحد): لا زر معطل بلا سبب ظاهر، وقائمة المهام بمجموعاتها الثلاث وقفزها إلى الفصل،
// وسطر وزن الوثيقة في النتيجة. الخلفية مُحاكاة
import { test, expect } from '@playwright/test';
import { openRow } from './doc-rows.js';

const APP = 'http://localhost:4304/';

const sections = [
  { id: 'm-charter', key: 'initiative-charter', title: 'بطاقة المبادرة', icon: '◆', dimension: 'milestone', complete: true, missing: 0, status: 'reviewed' },
  { id: 'm-wbs', key: 'wbs', title: 'هيكل تجزئة العمل', icon: '◆', dimension: 'milestone', complete: false, missing: 2, status: 'draft' },
  { id: 'm-impact', key: 'impact-report', title: 'تقرير الأثر', icon: '◆', dimension: 'impact', complete: false, missing: 0, status: null, optional: true, deferred: true, opens_at: '2027-02-01', deferred_ar: 'يُفتح في الأسابيع الأخيرة' },
];
const capstone = {
  success: true, initiative: 'رقمنة خدمات المستفيدين', scope: 'project', scope_title: 'مشروع',
  track: { title: 'مسار التنفيذ المؤثر', priority: 'milestone' },
  capstone: { status: 'draft', status_title: 'قيد البناء', summary: '' },
  sections,
  checks: [{ key: 'evidence', title: 'خطة الأدلة تقيس كل مؤشرات المنافع', ok: false, detail: null }],
  readiness: 40, ready_min: 80, card: { state: 'approved', sla: 'يومي عمل' },
  can_submit: false, blocker: 'فصول لم تكتمل: هيكل تجزئة العمل',
  tasks: {
    required: [{ key: 'section:wbs', title: 'أكمل فصل «هيكل تجزئة العمل»', detail: 'حقلان ناقصان', section: 'wbs' }],
    improve: [{ key: 'check:evidence', title: 'خطة الأدلة تقيس كل مؤشرات المنافع', detail: null, check: 'evidence' }],
    deferred: [{ key: 'section:impact-report', title: 'تقرير الأثر', opens_at: '2027-02-01', section: 'impact-report' }],
  },
  project_weight: 30,
  rubric: [],
};
const me = {
  success: true,
  participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled' },
  profile: { full_name: 'سارة الأحمد', approved: true, level: 'intermediate', track: { title: 'مسار التنفيذ المؤثر' }, work_scope: 'project' },
  journey: [['profile', 'الملف الشخصي', 'admission', 'done'], ['assessment', 'تحديد المستوى', 'admission', 'done'], ['training', 'التدريب', 'qualification', 'active']]
    .map(([key, title_ar, phase, status]) => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 })), progress: 80, passkeys: 1, prompt_passkey: false,
};
const model = {
  success: true, capstone: { status: 'draft', locked: false }, initiative: 'رقمنة خدمات المستفيدين', imports: {},
  model: { id: 'm-wbs', key: 'wbs', title_ar: 'هيكل تجزئة العمل', points: 10, dimension: 'milestone', fields: [
    { key: 'goal', label: 'هدف الهيكل', type: 'textarea' },
    { key: 'note', label: 'ملاحظة إضافية', type: 'textarea', required: false, group: 'تعمّق إن شئت' },
  ] },
  submission: null,
};

test('لا زر معطل بلا سبب ظاهر، وقائمة المهام تقفز إلى الفصل', async ({ page }) => {
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    calls.push(b.action);
    const json = b.action === 'me' ? me : b.action === 'capstone.get' ? capstone : b.action === 'models.get' ? model : b.action === 'certificate' ? { success: true, certificate: null } : { success: true };
    return r.fulfill({ json });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-clarity-00000000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await expect(page.getByRole('heading', { name: 'رقمنة خدمات المستفيدين' })).toBeVisible();

  // الفصل ناقص: خطوته الفصل لا التقديم، والسبب رأس «ما يلزم قبل التقديم»
  await expect(page.getByRole('button', { name: 'قدّم الوثيقة إلى المستشار' })).toHaveCount(0);
  await expect(page.getByTestId('cp-sticky-act')).toContainText('هيكل تجزئة العمل');
  await openRow(page, 'tasks');
  await expect(page.getByTestId('submit-blocker')).toHaveText('فصول لم تكتمل: هيكل تجزئة العمل');
  // كل زر معطل ظاهر في الصفحة يجاوره سبب مكتوب
  for (const b of await page.locator('button:disabled:visible').all()) {
    await expect(b.locator('xpath=ancestor::*[.//*[@role="status"]][1]').locator('[role="status"]').first()).not.toBeEmpty();
  }

  const list = page.getByTestId('task-list');
  await expect(list.locator('[data-group="required"]')).toContainText('أكمل فصل «هيكل تجزئة العمل»');
  await expect(list.locator('[data-group="required"]')).toContainText('حقلان ناقصان');
  await expect(list.locator('[data-group="improve"]')).toContainText('خطة الأدلة');
  await expect(list.locator('[data-group="deferred"]')).toContainText('تقرير الأثر');
  await openRow(page, 'about');
  await expect(page.getByTestId('project-weight')).toHaveText('وزن وثيقتك في نتيجتك 30٪');

  await list.locator('[data-group="required"]').getByRole('button', { name: 'افتح «هيكل تجزئة العمل»' }).click();
  await expect(page.getByText('هدف الهيكل').first()).toBeVisible();
  // داخل الفصل: زر الإنهاء المعطل يسمي الحقول المطلوبة الناقصة، و«تعمّق إن شئت» مطوية، والنقاط بالمعدود
  await expect(page.getByTestId('finish-blocker')).toContainText('هدف الهيكل');
  await expect(page.getByTestId('finish-blocker')).not.toContainText('ملاحظة إضافية');
  await expect(page.getByTestId('req-count')).toContainText('من 1');
  await expect(page.getByTestId('deep-fold')).not.toHaveAttribute('open', /.*/);
  await expect(page.getByText('ملاحظة إضافية')).toBeHidden();
  await expect(page.locator('button[data-finish]')).toContainText('10 نقاط');
  for (const b of await page.locator('button:disabled:visible').all()) {
    await expect(b.locator('xpath=ancestor::*[.//*[@role="status"]][1]').locator('[role="status"]').first()).not.toBeEmpty();
  }
});
