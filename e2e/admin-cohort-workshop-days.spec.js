// أيام الورشة في بطاقة المرحلة (W3) وعرض غير الإلزامية (T0)، تصور الرحلة بالسحب والورش والحضور 2026-11-18 (ب5.2 وب5.4).
// «+ يوم أو ورشة» في بطاقة التدريب بنموذج «الحضور والجلسات» وadmin.workshop-save نفسيهما، فيظهر اليوم في البطاقة وعلى الخط
// وفي «الحضور والجلسات» وفي رحلة المشارك بزر «سجّل حضوري» (W1 وW2). والسعة «X من السعة» بتنبيه لا يمنع، وقبل ترحيلها تُخفى
// ويُحفظ اليوم بلاها. والقراءة فقط بلا أدوات كتابة. والخلفية مُحاكاة بحالة واحدة يقرؤها الطرفان، واليوم 16 نوفمبر 2026.
// SHOTS_DIR: مجلد لقطات البطاقة بأيامها (1440 و390) ونموذج اليوم (1440) والخط بغير الإلزامية (1440).
import { goSection } from './support/la-nav.js';
import { test, expect } from '@playwright/test';
import { workshopStatus } from '../supabase/functions/leaders-api/logic.js';
import { openAccountMenu } from './support/phone-menu.js';

const ADMIN = 'http://localhost:4303/';
const APP = 'http://localhost:4304/';
const SHOTS = process.env.SHOTS_DIR || '';
test.use({ deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'UTC' });
const NOW = '2026-11-16T09:00:00Z';

const stages = [
  { key: 'profile', title_ar: 'الملف الشخصي', phase: 'admission', sort: 1, duration_days: 0, duration_label: 'دقائق', active: true },
  { key: 'approval', title_ar: 'اعتماد المستوى', phase: 'admission', sort: 2, duration_days: 3, active: true },
  { key: 'training', title_ar: 'التدريب', phase: 'qualification', sort: 3, duration_days: 14, active: true },
  { key: 'consult', title_ar: 'الاستشارة', phase: 'qualification', sort: 4, duration_days: 14, active: true, rules: { unlock: 'with', with: 'training', mode: 'on_demand' } },
  { key: 'extra', title_ar: 'قراءات إثرائية', phase: 'qualification', sort: 5, duration_days: 7, active: true, rules: { mode: 'optional' } },
  { key: 'final', title_ar: 'التقرير النهائي', phase: 'impact', sort: 6, duration_days: 7, active: true },
];
const R = 'aaaaaaaa-0000-4000-8000-000000000001';
const requirements = [
  { id: 'r1', code: 'P-PROF', stage_key: 'profile', kind: 'form', required: true, title_ar: 'أكمل ملفك', sort: 1, active: true },
  { id: R, code: 'T-ATTEND', stage_key: 'training', kind: 'workshop', required: true, title_ar: 'حضور الأيام التدريبية', sort: 1, active: true, config: { sessions_required: 4, verify: 'qr' } },
  { id: 'r3', code: 'C-UP', stage_key: 'consult', kind: 'upload', required: false, title_ar: 'ارفع خطتك', sort: 1, active: true },
  { id: 'r4', code: 'E-READ', stage_key: 'extra', kind: 'reading', required: false, title_ar: 'قراءة إثرائية', sort: 1, active: true },
];
const programs = [{ id: 'pa', name: 'برنامج القادة', is_default: true, requirements: 4, versions: [] }];
const cohorts = [{ id: 'c1', name: 'دفعة نوفمبر', program_id: 'pa', status: 'running', starts_on: '2026-11-02', ends_on: '2027-01-31', delivery: {}, members: 22, schedule: {} }];
const definition = (state) => ({
  success: true, program_id: 'pa', version: null, stages, hidden: [], sessions: state.sessions.map(({ capacity, ...s }) => s),
  requirements: requirements.map((r) => ({ ...r, stage_title_ar: stages.find((s) => s.key === r.stage_key).title_ar, stage_rules: {}, stage_active: true, hidden: false })),
});
const firstDay = { id: 'w1', requirement_id: R, cohort_id: 'c1', title_ar: 'اليوم 1', mode: 'in_person', location_ar: 'الرياض، قاعة الأثر', join_url: null,
  starts_at: '2026-11-09T06:00:00Z', ends_at: '2026-11-09T12:00:00Z', active: true, invited_at: '2026-11-05T08:00:00Z' };

// «الخادم»: admin.workshop-save يكتب في الحالة، وadmin.cohort-workshops وadmin.activities ورحلة المشارك تقرأ منها.
// capacity: false = قبل الترحيل 20261118130000 (لا عمود: يُسقط الحقل ويُقال capacity_skipped كما في activities.ts)
function server(state) {
  return (b) => {
    if (b.action === 'admin.workshop-save') {
      const row = { ...b.row };
      let skipped = false;
      if ('capacity' in row && !state.capacity) { skipped = row.capacity != null; delete row.capacity; }
      if (row.capacity != null && !(Number.isInteger(row.capacity) && row.capacity >= 1 && row.capacity <= 10000)) return { success: false, message: 'السعة عدد صحيح من 1 إلى 10000، أو اتركها فارغة' };
      if (row.id) Object.assign(state.sessions.find((s) => s.id === row.id), row);
      else state.sessions.push({ ...row, id: `w${state.sessions.length + 1}` });
      return { success: true, id: row.id || state.sessions.at(-1).id, ...(skipped ? { capacity_skipped: true } : {}) };
    }
    const rows = state.sessions.map((s) => ({ ...s, verify: 'qr', expected: 22, attended: Date.parse(s.ends_at) < Date.parse(NOW) ? 19 : 0 }));
    if (b.action === 'admin.cohort-workshops') return { success: true, capacity_ready: state.capacity, sessions: rows };
    if (b.action === 'admin.activities') {
      return { success: true, capacity_ready: state.capacity, requirements: requirements.filter((r) => r.kind === 'workshop').map((r) => ({ ...r, program_id: 'pa' })),
        workshops: rows.map((s) => ({ ...s, attended: s.attended })), coaching: [], programs, cohorts };
    }
    return null;
  };
}

async function admin(page, width, state, { readOnly = false } = {}) {
  const calls = [];
  await page.setViewportSize({ width, height: width > 500 ? 900 : 844 });
  await page.clock.setFixedTime(new Date(NOW));
  await page.route(/functions\/v1\/admin-api/, (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    if (b.action === 'me' && readOnly) return r.fulfill({ json: { success: true, role: 'admin', method: 'email_code', can_write: false, can_elevate: true, read_only_reason: 'second_factor' } });
    return r.fulfill({ json: { success: true, contacts: [] } });
  });
  const own = server(state);
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: {} },
      'admin.participants': { success: true, participants: [] },
      'admin.programs': { success: true, programs, cohorts, organizations: [] },
      'admin.cohort-definition': { ...definition(state), cohort_plan: { schedule: {}, starts_on: '2026-11-02', ends_on: '2027-01-31', is_default: false, status: 'running', program_version_id: null, updated_at: 'u0' } },
      'admin.milestones': { success: true, program_id: 'pa', milestones: [] },
      'admin.cohort-journey': { success: true, journey_map: { stages: [], totals: { total: 0 } } },
      'admin.workshop-attendance': { success: true, session: state.sessions.find((s) => s.id === b.id) || { title_ar: 'اليوم 1' }, requirement: { id: R, title_ar: 'حضور الأيام التدريبية' }, people: [] },
    };
    await route.fulfill({ json: own(b) ?? replies[b.action] ?? { success: true } });
  });
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await goSection(page, 'البرامج والدفعات');
  await page.locator('[data-cohort]', { hasText: 'دفعة نوفمبر' }).getByRole('button', { name: 'دفعة نوفمبر', exact: true }).click();
  await page.getByRole('tab', { name: 'الرحلة' }).click();
  await expect(page.getByRole('tab', { name: 'الرحلة' })).toHaveAttribute('aria-selected', 'true');
  return calls;
}
// يوم الورشة في مرحلته على المحور. فعله المنتظر في سطره، وبقية أفعاله في قائمة «أفعال أخرى» في السطر نفسه
const daysOf = (page, stage = 'training') => page.locator(`#cj-days-in-${stage}`);
const dayAct = async (row, name) => {
  const b = row.getByRole('button', { name });
  await expect(row).toBeVisible();
  if (!(await b.count())) await row.getByRole('button', { name: /^أفعال أخرى/ }).click();
  await expect(b).toBeVisible();
  return b;
};
const shot = async (page, name, target) => {
  if (!SHOTS) return;
  await target.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize().width}.png` });
};
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

for (const width of [1440, 390]) {
  test(`«أضف يومًا» من مرحلة التدريب: بالمسار نفسه، بسعته وتنبيهها، ويظهر على الخط وفي «الحضور والجلسات» (${width})`, async ({ page }) => {
    const state = { capacity: true, sessions: [{ ...firstDay }] };
    const calls = await admin(page, width, state);
    const days = daysOf(page);
    await expect(days.getByRole('heading', { name: 'أيام التدريب' })).toBeVisible();
    await expect(days.locator('h4 > span')).toHaveText('، 1 من 4 محددة');
    const first = days.locator('[data-day]', { hasText: 'اليوم 1' });
    await expect(first).toContainText('الرياض، قاعة الأثر');
    await expect(first).toContainText('19 من 22 حضروا');
    // التوثيق برمز QR يقوله فعله: رمز الحضور لليوم نفسه
    await expect(await dayAct(first, 'اعرض رمز الحضور')).toBeVisible();
    await page.keyboard.press('Escape');

    await days.getByRole('button', { name: 'أضف يومًا أو ورشة في التدريب' }).click();
    const form = page.getByRole('dialog', { name: 'يوم أو ورشة في «التدريب»' });
    // وسم الورشة اختيار صريح بلا قيمة مسبقة (قرار المالك 2026-11-21): النموذج لا يُحفظ قبله
    await form.getByRole('radio', { name: /^إلزامية/ }).check();
    await expect(form.getByLabel('عنوان الجلسة (مثل: اليوم الأول، Milestone)')).toHaveValue('اليوم 2');
    // لا حقل للدفعة: اليوم لهذه الدفعة وحدها
    await expect(form.locator('#f-cohort_id')).toHaveCount(0);
    await form.getByLabel('المكان (القاعة والمدينة)').fill('الرياض، قاعة الملك فهد');
    await form.getByLabel('تبدأ').fill('2026-11-17T07:00');
    await form.getByLabel('تنتهي').fill('2026-11-17T13:00');
    await form.getByLabel('السعة (اختياري)').fill('20');
    if (width > 500) await shot(page, 'add-day-form', form);
    // المرحلة 4: «أرسل الدعوة عند الحفظ» معلَّمة لجلسة الدفعة المؤرخة. هنا يُحفظ اليوم بلا دعوة، فتبقى دعوته بزرها كما يفحص ما بعده
    await expect(form.getByLabel('أرسل الدعوة عند الحفظ')).toBeChecked();
    await form.getByLabel('أرسل الدعوة عند الحفظ').uncheck();
    await form.getByRole('button', { name: 'حفظ' }).click();
    await expect(form).toBeHidden();
    // admin.workshop-save نفسه، لهذه الدفعة وبند الحضور، والسعة رقمًا
    const save = calls.find((c) => c.action === 'admin.workshop-save');
    expect(save.row).toMatchObject({ requirement_id: R, cohort_id: 'c1', title_ar: 'اليوم 2', mode: 'in_person', location_ar: 'الرياض، قاعة الملك فهد', capacity: 20, active: true });
    expect(calls.filter((c) => /workshop-create|day-save/.test(c.action))).toEqual([]);

    const added = days.locator('[data-day]', { hasText: 'اليوم 2' });
    await expect(added).toContainText('الرياض، قاعة الملك فهد');
    await expect(days.locator('h4 > span')).toHaveText('، 2 من 4 محددة');
    await expect(added).toContainText('22 متوقعًا');
    await expect(added).toContainText('22 من السعة 20');
    // تنبيه لا منع: اليوم محفوظ، وأدوات الدعوة والتحرير والإلغاء متاحة
    await expect(added.getByRole('note')).toContainText('المتوقع (22) أكثر مما تسعه (20). الحضور لا يُمنع');
    await expect(await dayAct(added, 'أرسل الدعوة')).toBeVisible();
    if (width > 500) {
      // نقطة على شريط التدريب في الخط
      await expect(page.locator('#cj-stage-training .jx-ax > u')).toHaveCount(2);
    }
    expect(await noOverflow(page)).toBe(true);
    await shot(page, 'stage-days', page.locator('#cj-stage-training h3'));

    // التحرير بالنموذج نفسه، والإلغاء صف موقوف لا حذف، والإعادة بنقرة
    await (await dayAct(added, 'حرّر: اليوم 2')).click();
    const edit = page.getByRole('dialog', { name: 'تحرير «اليوم 2»' });
    await expect(edit.getByLabel('السعة (اختياري)')).toHaveValue('20');
    await edit.getByLabel('السعة (اختياري)').fill('30');
    await edit.getByRole('button', { name: 'حفظ' }).click();
    await expect(added).toContainText('22 من السعة 30');
    await expect(added.getByRole('note')).toHaveCount(0);
    await (await dayAct(added, 'ألغِ اليوم: اليوم 2')).click();
    await page.getByRole('button', { name: 'ألغِ اليوم', exact: true }).click();
    await expect(added).toContainText('ملغى لهذه الدفعة');
    expect(calls.filter((c) => c.action === 'admin.workshop-save').at(-1).row).toMatchObject({ id: 'w2', active: false, title_ar: 'اليوم 2' });
    await expect(days.locator('h4 > span')).toHaveText('، 1 من 4 محددة');
    await (await dayAct(added, 'أعده: اليوم 2')).click();
    await expect(added).not.toContainText('ملغى لهذه الدفعة');

    // «الحضور والجلسات»: اليوم نفسه بسعته، من القراءة نفسها
    await goSection(page, 'الحضور والجلسات'); await page.getByRole('button', { name: 'الجلسات الجماعية' }).click();
    const ws = page.locator(`#ws-${R}`);
    const row = ws.locator('tr', { hasText: 'اليوم 2' });
    await expect(row).toContainText('الرياض، قاعة الملك فهد');
    await expect(row).toContainText('السعة 30');
    await expect(row).toContainText('دفعة نوفمبر');
  });
}

test('قبل ترحيل السعة: الحقل مخفي في البطاقة و«الحضور والجلسات»، ويُحفظ اليوم بلاها', async ({ page }) => {
  const state = { capacity: false, sessions: [{ ...firstDay }] };
  const calls = await admin(page, 1440, state);
  const days = daysOf(page);
  await days.getByRole('button', { name: 'أضف يومًا أو ورشة في التدريب' }).click();
  const form = page.getByRole('dialog', { name: 'يوم أو ورشة في «التدريب»' });
  // وسم الورشة اختيار صريح بلا قيمة مسبقة (قرار المالك 2026-11-21): النموذج لا يُحفظ قبله
  await form.getByRole('radio', { name: /^إلزامية/ }).check();
  await expect(form.getByLabel('السعة (اختياري)')).toHaveCount(0);
  await form.getByLabel('المكان (القاعة والمدينة)').fill('جدة');
  await form.getByLabel('تبدأ').fill('2026-11-18T07:00');
  await form.getByLabel('تنتهي').fill('2026-11-18T13:00');
  await form.getByLabel('أرسل الدعوة عند الحفظ').uncheck();
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(days.locator('[data-day]', { hasText: 'اليوم 2' })).toContainText('جدة');
  const save = calls.find((c) => c.action === 'admin.workshop-save');
  expect('capacity' in save.row).toBe(false);
  await expect(days).not.toContainText('من السعة');
  await goSection(page, 'الحضور والجلسات'); await page.getByRole('button', { name: 'الجلسات الجماعية' }).click();
  // نموذج الإنشاء مخفي افتراضيًا (القرار 3) ويُفتح بـ?form=sessions
  await page.evaluate(() => { window.location.hash = '#/leaders/activities?form=sessions'; });
  await page.locator(`#ws-${R}`).getByRole('button', { name: '+ موعد' }).click();
  await expect(page.getByRole('dialog', { name: 'موعد جديد' }).getByLabel('السعة (اختياري)')).toHaveCount(0);
});

test('القراءة فقط: الأيام وأعدادها ورمز الحضور ظاهرة، ولا إضافة ولا تحرير ولا إلغاء ولا دعوة', async ({ page }) => {
  const state = { capacity: true, sessions: [{ ...firstDay }, { ...firstDay, id: 'w2', title_ar: 'اليوم 2', starts_at: '2026-11-17T07:00:00Z', ends_at: '2026-11-17T13:00:00Z', invited_at: null, capacity: 25 }] };
  await admin(page, 1440, state, { readOnly: true });
  await expect(page.getByRole('status').filter({ hasText: 'للقراءة فقط' })).toBeVisible();
  const days = daysOf(page);
  await expect(days.locator('[data-day]')).toHaveCount(2);
  await expect(days.locator('[data-day]', { hasText: 'اليوم 2' })).toContainText('22 من السعة 25');
  await expect(days.getByRole('button', { name: /^أضف/ })).toHaveCount(0);
  // كل يوم بقائمته مفتوحة: رمزه وقائمة حضوره، ولا فعل كتابة
  for (const day of ['اليوم 1', 'اليوم 2']) {
    const row = days.locator('[data-day]', { hasText: day });
    await expect(await dayAct(row, 'اعرض رمز الحضور')).toBeVisible();
    if (await row.getByRole('button', { name: /^أفعال أخرى/ }).getAttribute('aria-expanded') !== 'true') await row.getByRole('button', { name: /^أفعال أخرى/ }).click();
    await expect(row.getByRole('button', { name: /^قائمة الحضور/ })).toBeVisible();
    for (const name of [/^حرّر/, /^ألغِ/, /الدعوة/]) await expect(row.getByRole('button', { name })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
});

test('الجلسة العامة من بطاقة الدفعة: قائمة حضورها لأعضاء هذه الدفعة، وتحريرها يقول إنه لكل الدفعات', async ({ page }) => {
  const general = { ...firstDay, id: 'g1', cohort_id: null, title_ar: 'لقاء عام', starts_at: '2026-11-20T07:00:00Z', ends_at: '2026-11-20T09:00:00Z', invited_at: null };
  const state = { capacity: true, sessions: [{ ...firstDay }, general] };
  const calls = await admin(page, 1440, state);
  const row = daysOf(page).locator('[data-day]', { hasText: 'لقاء عام' });
  await expect(row).toContainText('لكل دفعات البرنامج');
  await (await dayAct(row, 'قائمة الحضور')).click();
  const list = page.getByRole('dialog', { name: 'الحضور' });
  await expect(list).toContainText('القائمة هنا لأعضاء هذه الدفعة وحدهم');
  expect(calls.filter((c) => c.action === 'admin.workshop-attendance').at(-1)).toMatchObject({ id: 'g1', cohort_id: 'c1' });
  await list.getByRole('button', { name: 'إغلاق' }).click();
  await (await dayAct(row, 'حرّر: لقاء عام')).click();
  const edit = page.getByRole('dialog', { name: 'تحرير «لقاء عام» (جلسة عامة لكل الدفعات)' });
  await expect(edit).toContainText('يسري على كل الدفعات');
  await shot(page, 'w3-general-edit', edit);
  await edit.getByRole('button', { name: 'إلغاء' }).click();
  // يوم الدفعة نفسها: لا وسم عام ولا تنبيه
  await (await dayAct(daysOf(page).locator('[data-day]', { hasText: 'اليوم 1' }), 'حرّر: اليوم 1')).click();
  await expect(page.getByRole('dialog', { name: 'تحرير «اليوم 1»' })).not.toContainText('يسري على كل الدفعات');
});

test('غير الإلزامية (T0): «عند الحاجة» و«اختيارية» بشريط متقطع على المحور، والإلزامية بلا وسم', async ({ page }) => {
  const state = { capacity: true, sessions: [{ ...firstDay }] };
  await admin(page, 1440, state);
  const row = (k) => page.locator(`#cj-stage-${k}`);
  await expect(row('consult').locator('h3 small').first()).toContainText('عند الحاجة');
  await expect(row('extra').locator('h3 small').first()).toContainText('اختيارية');
  await expect(row('training').locator('h3')).not.toContainText(/عند الحاجة|اختيارية/);
  const dash = (k) => row(k).locator('.jx-bar').evaluate((el) => getComputedStyle(el).borderTopStyle);
  expect(await dash('consult')).toBe('dashed');
  expect(await dash('extra')).toBe('dashed');
  expect(await dash('training')).not.toBe('dashed');
  await shot(page, 't0-timeline', page.getByTestId('cj-axis'));
  // الهاتف: الوسم بالكلمة وبالشريط المتقطع أيضًا
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(row('consult').locator('h3 small').first()).toContainText('عند الحاجة');
  expect(await dash('consult')).toBe('dashed');
  expect(await noOverflow(page)).toBe(true);
});

test('المشارك يرى اليوم المضاف من البطاقة في رحلته بزر «سجّل حضوري»، والملغى يختفي', async ({ page, browser }) => {
  const state = { capacity: true, sessions: [{ ...firstDay }] };
  await admin(page, 1440, state);
  await daysOf(page).getByRole('button', { name: 'أضف يومًا أو ورشة في التدريب' }).click();
  const form = page.getByRole('dialog', { name: 'يوم أو ورشة في «التدريب»' });
  // وسم الورشة اختيار صريح بلا قيمة مسبقة (قرار المالك 2026-11-21): النموذج لا يُحفظ قبله
  await form.getByRole('radio', { name: /^إلزامية/ }).check();
  await form.getByLabel('عنوان الجلسة (مثل: اليوم الأول، Milestone)').fill('اليوم الثالث');
  await form.getByLabel('المكان (القاعة والمدينة)').fill('الرياض، قاعة الأثر');
  // اليوم نفسه: نافذة الحضور مفتوحة (من ساعة قبل البدء)
  await form.getByLabel('تبدأ').fill('2026-11-16T08:30');
  await form.getByLabel('تنتهي').fill('2026-11-16T14:00');
  await form.getByLabel('أرسل الدعوة عند الحفظ').uncheck();
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(form).toBeHidden();

  // رحلة المشارك من الحالة نفسها بدالة الخادم (workshopStatus): جلسات دفعته العاملة
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'UTC' });
  const app = await ctx.newPage();
  await app.clock.setFixedTime(new Date(NOW));
  const journey = () => {
    const activity = workshopStatus({ verify: 'qr', sessions_required: 4 }, state.sessions.filter((s) => s.cohort_id === 'c1'), new Set(['w1']), Date.parse(NOW));
    return {
      success: true,
      participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled', consented_at: '2026-11-01T00:00:00Z' },
      profile: { approved: true, level: 'intermediate', track: { title: 'مسار التنفيذ' } },
      journey: [
        { key: 'profile', title_ar: 'الملف الشخصي', phase: 'admission', status: 'done', items: [], done: 0, total: 0 },
        { key: 'assessment', title_ar: 'تحديد المستوى', phase: 'admission', status: 'done', items: [], done: 0, total: 0 },
        { key: 'training', title_ar: 'التدريب', phase: 'qualification', status: 'active', done: 0, total: 1,
          items: [{ id: R, code: 'T-ATTEND', kind: 'workshop', title_ar: 'حضور الأيام التدريبية', required: true, status: 'pending', activity }] },
      ],
      progress: 30, passkeys: 1, prompt_passkey: false,
    };
  };
  let reads = 0;
  await app.route(/functions\/v1\/leaders-api/, (route) => { reads++; return route.fulfill({ json: journey() }); });
  await app.addInitScript(() => { localStorage.setItem('mi_leaders_session', 'tok-123456789012345678901234'); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await app.goto(APP);
  const now = app.locator('.j-session');
  await expect(now).toContainText('اليوم الثالث');
  await expect(now.getByRole('button', { name: 'سجّل حضوري' })).toBeVisible();

  // الإلغاء من البطاقة يخفيه من رحلة المشارك
  const added = daysOf(page).locator('[data-day]', { hasText: 'اليوم الثالث' });
  await (await dayAct(added, 'ألغِ اليوم: اليوم الثالث')).click();
  await page.getByRole('button', { name: 'ألغِ اليوم', exact: true }).click();
  await expect(added).toContainText('ملغى لهذه الدفعة');
  const before = reads;
  await app.reload();
  await expect.poll(() => reads).toBeGreaterThan(before);
  // على الهاتف «ملفي» داخل قائمة الحساب (TopBar.jsx): تُفتح أولًا ثم يُتحقق منه كما كان
  await openAccountMenu(app);
  await expect(app.getByRole('button', { name: 'ملفي: سارة الأحمد' })).toBeVisible();
  await expect(app.locator('.j-session')).toHaveCount(0);
  await ctx.close();
});
