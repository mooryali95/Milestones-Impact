// «إثبات المستوى» في لوحة الإدارة (تصور 2026-12-24، المرحلة أ2): القائمة بتبويباتها، والقراءة بعد إقرار عدم الاطلاع ثم الحديث،
// ومفتاح «كيف تبدأ الرحلة»، وبطاقة المستوى المطوية لمن مستواه مبدئي. الخلفية مُحاكاة.
import { expect, test } from '@playwright/test';

const BASE = process.env.E2E_ADMIN_URL || 'http://localhost:4303/';
const DIMS = ['milestone', 'impact', 'leadership'];
const RUBRIC = { beginner: 'يصف ما حدث بلا قرار منه', intermediate: 'يذكر قرارًا اتخذه وسببه', advanced: 'يقيس أثر قراره ويعدّل بعده' };
const row = (dimension, extra = {}) => ({ id: `d-${dimension}`, dimension, status: 'submitted', ask: 'ما أصعب قرار اتخذته في مبادرتك؟', variant: 'own', answer: 'قررت أن أبدأ بفرع واحد قبل التعميم، وقست الأثر بعد شهر.', rubric: RUBRIC, ...extra });
const item = (id, full_name, dims) => ({ participant: { id, full_name }, submitted_at: '2026-12-20T08:00:00Z', waiting_since: '2026-12-20T08:00:00Z', organization_name: 'هيئة', stage: dims[0][1], dims: dims.map(([dimension, work]) => ({ id: `${id}-${dimension}`, dimension, work })) });
const person = {
  success: true, participant: { id: 'p1', full_name: 'سارة الأحمد', email: 's@x.sa', status: 'placed', level_provisional: true, placements: [], created_at: '2026-10-01' }, progress: 0, history: [], journey: [],
  points: { total: 0, rank: { title: 'مستكشف' } }, book: [], models: [], placement_model: { min_intermediate: 55, min_advanced: 80, borderline: 8, floor_intermediate: 50 }, level_proof: { hidden: true },
  profile: { approved: false, opened: true, provisional: true, track: { key: 'M2I2L2', title: 'مسار' }, dimensions: DIMS.map((dimension) => ({ dimension, level: 'intermediate', approved: false })) },
  assessments: [{ id: 'a1', status: 'submitted', submitted_at: '2026-12-10T10:00:00Z', assessment_results: DIMS.map((dimension) => ({ dimension, knowledge_pct: 90, skill_pct: 85, behavior_pct: 80, evaluation: { level: 'advanced', composite: 86, flags: [], reason: 'المؤشر 86 من 100' } })) }],
};

async function setup(page, { width = 1280, hash = '#/leaders/proofs', ready = true } = {}) {
  const s = { calls: [], mode: 'approval', dims: DIMS.map((d) => row(d)) };
  const view = () => ({ success: true, participant: { id: 'p1', full_name: 'سارة الأحمد' }, initiative_title: 'تسريع خدمة المستفيد', talk_ask: 'احكِ لي عن آخر قرار صعب', dims: s.dims });
  const set = (id, patch) => { s.dims = s.dims.map((d) => (d.id === id ? { ...d, ...patch } : d)); return view(); };
  await page.setViewportSize({ width, height: 900 });
  await page.route(/^https?:\/\/(?!localhost)(?!.*functions\/v1\/)/, (r) => r.abort());
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    s.calls.push(b);
    const replies = {
      'admin.orgs': () => ({ success: true, orgs: [], unassigned: { total: 0, typed: [] } }),
      'admin.settings': () => ({ success: true, values: {} }),
      'admin.participants': () => ({ success: true, participants: [person.participant] }),
      'admin.participant': () => person,
      'admin.proofs': () => ({ success: true, mode: s.mode, items: [item('p1', 'سارة الأحمد', DIMS.map((d) => [d, 'read'])), item('p2', 'خالد السالم', [['impact', 'talk']]), item('p3', 'منى العلي', [['milestone', 'waiting_answer']])] }),
      'admin.proof': view,
      'admin.proof-read': () => set(b.id, { status: 'talk', talk_reason: 'below', read_level: b.level, exam_level: 'advanced', provisional_level: 'intermediate' }),
      'admin.proof-talk': () => set(b.id, { status: 'confirmed', talk_level: b.level, final_level: b.level }),
      'admin.level-opening': () => ({ success: true, mode: s.mode, ready, updated_by: null, updated_at: null }),
      'admin.level-opening-save': () => { s.mode = b.mode; return { success: true, mode: b.mode, ready, updated_by: 'a@x.sa', updated_at: '2026-12-24T09:00:00Z' }; },
    };
    await route.fulfill({ json: replies[b.action]?.() ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(BASE);
  await page.evaluate((h) => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't'.repeat(40), user: { name: 'مدير', email: 'a@x.sa', role_id: 'admin', totp_enabled: true }, ts: Date.now() }));
    window.location.hash = h;
  }, hash);
  await page.reload();
  return s;
}
const sent = (s, action) => s.calls.filter((c) => c.action === action);
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

for (const width of [1280, 390]) {
  test(`القائمة ثم القراءة ثم الحديث (${width}): لا قراءة بلا إقرار، ولا نتيجة قبل الحفظ`, async ({ page }) => {
    const s = await setup(page, { width });
    const screen = page.getByTestId('level-proofs');
    await expect(screen.getByRole('tab')).toHaveText([/ينتظر قراءة\s*1/, /ينتظر حديثًا\s*1/, /اعتراضات/, /ينتظر رده على العرض/, /لم يجب بعد\s*1/]);
    await expect(screen.locator('.stg-line')).toHaveText('مشارك واحد تنتظر إجابته قراءتك');
    await screen.getByRole('button', { name: /سارة الأحمد/ }).click();
    await expect(page).toHaveURL(/#\/leaders\/proofs\/p1/);
    const card = page.getByTestId('proof-card-milestone');
    await expect(card).toContainText('ما أصعب قرار اتخذته في مبادرتك؟');
    await expect(page.getByTestId('proof-facts')).toHaveCount(0);
    await card.getByRole('radio', { name: /يصف ما حدث/ }).check();
    await card.getByRole('button', { name: 'احفظ القراءة' }).click();
    await expect(card.getByRole('alert')).toContainText('لم تطّلع على نتيجة قياسه');
    expect(sent(s, 'admin.proof-read')).toHaveLength(0);
    await page.getByRole('checkbox', { name: /لم أطّلع على نتيجة قياسه/ }).check();
    await card.getByRole('button', { name: 'احفظ القراءة' }).click();
    await expect(card.getByTestId('proof-facts')).toContainText('احترافي');
    expect(sent(s, 'admin.proof-read')[0]).toMatchObject({ id: 'd-milestone', level: 'beginner', blind: true });
    await expect(card.getByTestId('proof-talk')).toBeVisible();
    await expect(card).toContainText('احكِ لي عن آخر قرار صعب');
    await card.getByTestId('proof-talk').getByRole('radio', { name: /يذكر قرارًا/ }).check();
    await card.getByRole('button', { name: 'احفظ نتيجة الحديث' }).click();
    await expect(card).toHaveAttribute('data-step', 'done');
    expect(sent(s, 'admin.proof-talk')[0]).toMatchObject({ id: 'd-milestone', level: 'intermediate' });
    expect(await noOverflow(page)).toBe(true);
    // إطار واحد ظاهر، والمشهد يدل على الإطار التالي المنتظر
    await expect(page.getByTestId('proof-card-impact')).toBeHidden();
    await page.getByRole('button', { name: 'افتح تحويل المشروع إلى أثر' }).click();
    await expect(page.getByTestId('proof-card-impact').getByRole('button', { name: 'احفظ القراءة' })).toBeVisible();
    await page.locator('.stg-back').click();
    await expect(screen).toBeVisible();
  });
}

test('«كيف تبدأ الرحلة»: التأكيد يقول من يمسه التغيير، والتراجع لا يحفظ', async ({ page }) => {
  const s = await setup(page);
  const box = page.getByTestId('opening-switch');
  await box.getByRole('radio', { name: /فورًا بمستوى مبدئي/ }).click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('يسري على من يسلّم قياسه من الآن');
  await page.keyboard.press('Escape');
  await expect(ask).toBeHidden();
  await expect(box.getByRole('radio', { name: /بعد اعتماد المستوى/ })).toBeChecked();
  expect(sent(s, 'admin.level-opening-save')).toHaveLength(0);
  await box.getByRole('radio', { name: /فورًا بمستوى مبدئي/ }).click();
  await ask.getByRole('button', { name: 'غيّرها' }).click();
  await expect(box.getByRole('radio', { name: /فورًا بمستوى مبدئي/ })).toBeChecked();
  expect(sent(s, 'admin.level-opening-save')[0]).toMatchObject({ mode: 'provisional' });
});

test('قبل جاهزية القاعدة: المبدئي غير متاح وسببه مكتوب', async ({ page }) => {
  await setup(page, { ready: false });
  await expect(page.getByTestId('opening-switch').getByRole('radio', { name: /فورًا بمستوى مبدئي/ })).toBeDisabled();
  await expect(page.getByTestId('opening-switch')).toContainText('غير متاحة بعد');
});

test('ملف من مستواه مبدئي: النتيجة مطوية، ولا اعتماد، ورابط الإثبات', async ({ page }) => {
  await setup(page, { hash: '#/leaders/participants/p1' });
  // الرأس والملخص والحقائق لا تقول مسارًا ولا مستوى ولا درجة ما دامت إجابته لم تُقرأ
  await page.getByRole('tab', { name: 'الملخص' }).click();
  await expect(page.getByTestId('psn-folded')).toBeVisible();
  await expect(page.locator('.psn-line')).toContainText('مستوى مبدئي');
  await expect(page.locator('[data-now=level]')).toContainText('يثبت من عمله');
  for (const hidden of ['M2I2L2', '86']) await expect(page.locator('#root')).not.toContainText(hidden);
  await page.getByRole('tab', { name: 'القياس والأثر' }).click();
  await expect(page.locator('#root')).not.toContainText('86');
  const card = page.locator('section.lc');
  await expect(card).toContainText('مستوى مبدئي');
  await expect(card.locator('.lc-rows')).toHaveCount(0);
  await expect(card.getByRole('button', { name: /اعتماد المسار/ })).toHaveCount(0);
  await card.getByRole('button', { name: 'اعرض النتيجة' }).click();
  await expect(card.locator('.lc-rows > li')).toHaveCount(3);
  await expect(card.getByRole('combobox')).toHaveCount(0);
  await card.getByRole('link', { name: 'إثبات المستوى' }).click();
  await expect(page).toHaveURL(/#\/leaders\/proofs\/p1/);
});

test('تحديث تعذّر بعد «تغيّرت الحال»: الأطر والإقرار وما كُتب تبقى، والسبب بجوار زره', async ({ page }) => {
  await setup(page, { hash: '#/leaders/proofs/p1' });
  let down = false;
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const a = JSON.parse(route.request().postData() || '{}').action;
    if (a === 'admin.proof-read') return route.fulfill({ json: { success: false, code: 'stale', message: 'تغيّرت الحال منذ فتحتها.' } });
    if (a === 'admin.proof' && down) return route.fulfill({ json: { success: false, message: 'تعذّر التحميل الآن.' } });
    return route.fallback();
  });
  const card = page.getByTestId('proof-card-milestone');
  await card.getByRole('textbox').fill('ذكر القرار وسببه');
  await card.locator('label', { hasText: RUBRIC.intermediate }).click();
  await page.getByRole('checkbox', { name: /لم أطّلع على نتيجة قياسه/ }).check();
  await card.getByRole('button', { name: 'احفظ القراءة' }).click();
  down = true;
  await card.getByRole('button', { name: 'حدّث' }).click();
  await expect(card.getByRole('alert')).toContainText('تعذّر التحميل الآن.');
  await expect(page.getByText('تعذّرت قراءة الإثبات')).toHaveCount(0);
  await expect(page.getByRole('tab', { selected: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /لم أطّلع على نتيجة قياسه/ })).toBeVisible();
  await expect(card.getByRole('textbox')).toHaveValue('ذكر القرار وسببه');
});
