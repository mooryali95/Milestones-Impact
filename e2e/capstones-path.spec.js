// المرحلة 2.5 من صفحة المبادرات: مسار المبادرة في رأس صفحتها (متى ومن وبأي صفة وكيف اعتُمدت)، والإعادة المتاحة، وتلميح الجاهزية،
// والتقييم الختامي «جزئي» بما لم يُقس، ومحجوبًا قبل التقديم حين يطفئه البرنامج. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const ADMIN = 'http://localhost:4303/';
const doc = { meta: { initiative: 'مبادرة المسار', participant: { name: 'سارة' }, org: { name: 'جهة التجربة' }, scope_title: 'مشروع', track: { title: 'مسار' } }, sections: [], tracking: null };
const PATH = [
  { key: 'card', label: 'بطاقة المبادرة', state: 'done', at: '2026-10-20T08:00:00Z', by: 'adv@mi.sa', by_role: 'المستشار' },
  { key: 'chapters', label: 'الفصول', state: 'done', at: null, by: null, by_role: 'القائد', note: 'الجاهزية 100٪' },
  { key: 'submitted', label: 'التقديم', state: 'done', at: '2026-11-02T08:00:00Z', by: 'سارة', by_role: 'القائد' },
  { key: 'accepted', label: 'القبول', state: 'done', at: '2026-11-03T08:00:00Z', by: 'boss@mi.sa', by_role: 'الإدارة', note: 'بمعيار 82 من 100' },
  { key: 'approved', label: 'الاعتماد', state: 'done', at: '2026-11-03T08:00:00Z', by: 'boss@mi.sa', by_role: 'الإدارة', method: 'bulk', method_ar: 'ضمن دفعة' },
];
const detail = (over = {}) => ({ success: true, doc, readiness: 100, ready_min: 85, checks: [], max_revisions: 2, returns_left: { used: 1, max: 2, left: 1 }, priority: null, qr_state: null, sections: [],
  return_kind: null, sponsor_email: null, changes: null, rubric: [], capstone: { status: 'approved', revisions: 1, score: 82 }, path: PATH,
  leader: { score: 64, coverage: 70, frozen: false, config_version: 1, partial: true, unmeasured: ['القياس النهائي'], partial_note: 'لم يُقس بعد: القياس النهائي. تغطية الأوزان 70٪',
    components: [{ key: 'milestones', label: 'المعالم', weight: 40, value: 80 }, { key: 'post', label: 'القياس النهائي', weight: 30, value: null }] },
  decision_state: null, ...over });

async function boot(page, reply) {
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    let out = { success: true };
    if (b.action === 'admin.orgs') out = { success: true, orgs: [], unassigned: {} };
    else if (b.action === 'admin.capstones') out = { success: true, rows: [], capstones: [], total: 0, page: 1, per: 50, pages: 1, counts: { stages: {}, flags: {} }, facets: {}, ids: [] };
    else if (b.action === 'admin.capstone') out = reply;
    await route.fulfill({ json: out });
  });
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.evaluate(() => { location.hash = '#/leaders/capstones/p01'; });
}

test('المسار في رأس المبادرة: كل خطوة بتاريخها ومن وبأي صفة، والاعتماد ضمن دفعة، والإعادة المتاحة وتلميح الجاهزية', async ({ page }) => {
  await boot(page, detail());
  const st = page.getByTestId('initiative-stepper');
  await expect(st).toBeVisible();
  await expect(st.locator('li')).toHaveCount(5);
  await expect(st.locator('[data-step="submitted"]')).toContainText('القائد');
  await expect(st.locator('[data-step="submitted"]')).toContainText('سارة');
  await expect(st.locator('[data-step="approved"]')).toContainText('اعتُمدت ضمن دفعة');
  // لا بريد في المسار أبدًا (حارس العرض فوق حل الخادم للاسم والصفة)
  await expect(st.locator('[data-step="approved"]')).toContainText('الإدارة');
  await expect(st).not.toContainText('@');
  await expect(page.getByTestId('cap-returns-left')).toHaveText('الإعادة المتاحة: 1 من 2');
  await expect(page.getByTestId('cap-ready')).toHaveAttribute('title', 'جاهزية التقديم: نصفها اكتمال الفصول المطلوبة ونصفها فحوص الاتساق. التقديم يتطلب 85٪');
  const partial = page.getByTestId('final-partial');
  await expect(partial).toHaveText('جزئي');
  // التقييم الختامي مضغوط (قرار المالك 2026-12-06): شريط بأوزان البيانات، والشرح والسطر الجزئي خلف «كيف يُحسب؟»
  await expect(page.getByTestId('final-bar')).toBeVisible();
  await page.getByTestId('final-how').locator('summary').click();
  await expect(page.getByTestId('final-partial-note')).toContainText('القياس النهائي');
});

test('البرنامج أطفأ إظهار الختامي قبل التقديم: يُحجب بسطر سببه', async ({ page }) => {
  await boot(page, detail({ capstone: { status: 'draft', revisions: 0 }, leader: null, final_hidden: true, path: PATH.map((s, i) => ({ ...s, state: i === 0 ? 'done' : i === 1 ? 'current' : 'todo', method_ar: null })) }));
  await expect(page.getByTestId('final-hidden')).toContainText('بعد تقديم الوثيقة');
  await expect(page.getByTestId('final-partial')).toHaveCount(0);
  await expect(page.getByTestId('initiative-stepper').locator('[aria-current="step"]')).toContainText('الفصول');
});
