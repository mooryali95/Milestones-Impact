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

async function boot(page, reply, role = 'admin', hash = '#/leaders/capstones/p01') {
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
  await page.evaluate((r) => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: r }, ts: Date.now() })), role);
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.evaluate((h) => { location.hash = h; }, hash);
}

test('المسار في رأس المبادرة: كل خطوة بتاريخها ومن وبأي صفة، والاعتماد ضمن دفعة، والإعادة المتاحة وتلميح الجاهزية', async ({ page }) => {
  await boot(page, detail());
  const st = page.getByTestId('initiative-stepper');
  await expect(st).toBeVisible();
  await expect(st.locator('li')).toHaveCount(6);
  // التاريخ تحت الخطوة، ومن وبأي صفة في لوحها عند فتحها
  const facts = page.locator('#ist-panel');
  await st.locator('[data-step="submitted"] button').click();
  await expect(facts).toContainText('القائد');
  await expect(facts).toContainText('سارة');
  await st.locator('[data-step="approved"] button').click();
  await expect(facts).toContainText('ضمن دفعة');
  // لا بريد في المسار أبدًا (حارس العرض فوق حل الخادم للاسم والصفة)
  await expect(facts).toContainText('الإدارة');
  await expect(facts).not.toContainText('@');
  await expect(st).not.toContainText('@');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('cap-returns-left')).toHaveText('الإعادة المتاحة1 من 2');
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

// ── المرحلة 6: الخطوات تفاعلية. لوح واحد بالتفاصيل، والإجراء نقل تركيز إلى الموضع القائم في الصفحة ──
const DRAFT_PATH = [
  { key: 'card', label: 'بطاقة المبادرة', state: 'current', at: '2026-11-20T08:00:00Z', by: 'سارة', by_role: 'القائد' },
  { key: 'chapters', label: 'الفصول', state: 'todo', at: null, by: null, by_role: null },
  { key: 'submitted', label: 'التقديم', state: 'todo' }, { key: 'accepted', label: 'القبول', state: 'todo' }, { key: 'approved', label: 'الاعتماد', state: 'todo' },
];
const SECS = [
  { key: 'charter', n: 1, title: 'بطاقة المبادرة', status: 'submitted', sub_id: 's1', updated_at: '2026-11-20T08:00:00Z', reviewed_at: '2026-11-21T09:00:00Z', answers: { a: 'نص' } },
  { key: 'problem', n: 2, title: 'المشكلة', status: 'submitted', sub_id: 's2', updated_at: '2026-11-21T08:00:00Z', reviewed_at: '2026-11-19T08:00:00Z', answers: { a: 'نص' } },
];
const draftCard = (open) => detail({ capstone: { status: 'draft', revisions: 0 }, leader: null, path: DRAFT_PATH, sections: SECS,
  decision_state: { stage: 'draft', waiting_on: 'reviewer', since: '2026-11-20T08:00:00Z', line: 'مسودة', final: false, decided_by: null, decided_at: null,
    card: { id: 's1', status: 'submitted', submitted_at: '2026-11-20T08:00:00Z', reviewed_at: null, decided_by: null, decidable: true, reassign_open: open } } });

for (const width of [1280, 390]) {
  test(`الخطوات تفاعلية (${width}px): فتح وإغلاق، البطاقة إلى لوحة القرار برسالة النافذة، الفصول تفتح القارئ، والرابط ?step=`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await boot(page, draftCard(false));
    const st = page.getByTestId('initiative-stepper');
    const btn = (k) => st.locator(`[data-step="${k}"] button`);
    await expect(btn('card')).toHaveAttribute('aria-expanded', 'false');
    for (const k of ['card', 'chapters', 'submitted', 'accepted', 'approved']) {
      await btn(k).click();
      await expect(btn(k)).toHaveAttribute('aria-expanded', 'true');
      await expect(page.locator('#ist-panel')).toHaveAttribute('data-step', k);
      await expect(page.locator('#ist-panel')).toHaveCount(1);
      await expect(page.locator('#ist-panel')).not.toContainText('@');
    }
    await page.keyboard.press('Escape');
    await expect(page.locator('#ist-panel')).toHaveCount(0);
    await expect(btn('approved')).toBeFocused();
    // البطاقة: الإسناد لم يُتح بعد (قبل يومي العمل) فالرسالة تقول ذلك، والزر في لوحة القرار غائب، والإجراء ينقل التركيز إليها
    await btn('card').click();
    await expect(page).toHaveURL(/step=card/);
    await expect(page.getByTestId('ist-message')).toContainText('بعد تأخرها يومي عمل');
    await expect(page.getByTestId('ist-waiting')).toContainText('المراجع');
    await page.getByTestId('ist-act-card').click();
    await expect(page.getByTestId('dec-card')).toBeFocused();
    await expect(page.getByTestId('dec-card').getByRole('button', { name: 'أسندها لفريق البرنامج' })).toHaveCount(0);
    // الفصول: القارئ نفسه يفتح على أول فصل تغيّر بعد القراءة
    await btn('chapters').click();
    await page.getByTestId('ist-act-chapters').click();
    await expect(page.getByTestId('chapter-reader')).toHaveAttribute('data-reading', 'problem');
    // القبول: إلى لوحة القرار
    await btn('accepted').click();
    await page.getByTestId('ist-act-decision').click();
    await expect(page.getByTestId('decision-panel')).toBeFocused();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('بعد يومي العمل: الرسالة «تأخرت عند المستشار» وزر الإسناد في لوحة القرار', async ({ page }) => {
  await boot(page, draftCard(true));
  await page.getByTestId('initiative-stepper').locator('[data-step="card"] button').click();
  await expect(page.getByTestId('ist-message')).toContainText('تأخرت عند المستشار أكثر من يومي عمل');
  await expect(page.getByTestId('dec-card').getByRole('button', { name: 'أسندها لفريق البرنامج' })).toBeVisible();
});

test('الرابط ?step= يفتح الخطوة، والعرض فقط ينتقل للبطاقة ولا يرى أزرار القرار', async ({ page }) => {
  await boot(page, draftCard(true), 'viewer', '#/leaders/capstones/p01?step=card');
  await expect(page.locator('#ist-panel')).toHaveAttribute('data-step', 'card');
  await expect(page.getByTestId('ist-viewonly')).toBeVisible();
  await page.getByTestId('ist-act-card').click();
  await expect(page.getByTestId('dec-card')).toBeFocused();
  await expect(page.getByTestId('dec-card').getByRole('button')).toHaveCount(0);
});
