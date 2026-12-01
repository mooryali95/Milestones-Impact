// شبكة الأيام (باني الرحلة v4، المرحلة 1 «الندوة»): في تبويب «الرحلة» بملف الدفعة. المجموعات صفوف والأيام أعمدة، والمولّد
// يعاين ثم يحفظ بـadmin.days-generate، و«كرّر لمجموعة» بـadmin.days-copy، وتحرير اليوم وإلغاؤه بـadmin.days-edit بلا حذف.
// والمشارك يرى «تدريبك» بأيام مجموعته وحدها بحالة واحدة وهدف كل يوم، من دالة الخادم نفسها (workshopStatus). الخلفية مُحاكاة
// بالقواعد النقية نفسها (nadwa-days.js)، واليوم 1 ديسمبر 2026.
import { test, expect } from '@playwright/test';
import { workshopStatus } from '../supabase/functions/leaders-api/logic.js';
import { cleanDayEdit, cleanGenerator, copyDays, generateDays, mergeDays, nextDayFrom, planSummaryAr } from '../supabase/functions/leaders-api/nadwa-days.js';

const ADMIN = process.env.E2E_ADMIN_URL || 'http://localhost:4303/';
const APP = process.env.E2E_LEADERS_URL || 'http://localhost:4304/';
test.use({ timezoneId: 'UTC' });
const NOW = '2026-12-01T09:00:00Z';
const R = 'aaaaaaaa-0000-4000-8000-000000000001';
const G1 = 'bbbbbbbb-0000-4000-8000-000000000001', G2 = 'bbbbbbbb-0000-4000-8000-000000000002';
const stages = [{ key: 'training', title_ar: 'التدريب', phase: 'qualification', sort: 1, duration_days: 30, active: true }];
const requirements = [{ id: R, code: 'T-ATTEND', stage_key: 'training', kind: 'workshop', required: true, title_ar: 'حضور الأيام التدريبية', sort: 1, active: true, config: { sessions_required: 3, verify: 'qr' } }];
const programs = [{ id: 'pa', name: 'برنامج القادة', is_default: true, requirements: 1, versions: [] }];
const cohorts = [{ id: 'c1', name: 'دفعة الندوة', program_id: 'pa', status: 'running', starts_on: '2026-12-01', ends_on: '2027-03-31', delivery: {}, members: 40, schedule: {} }];
const groups = [{ id: G1, name: 'المجموعة 1', sort: 1 }, { id: G2, name: 'المجموعة 2', sort: 2 }];

// «الخادم»: الأيام في state.days، والمولد والتكرار بالدمج نفسه (mergeDays)، ولا حذف
function server(state) {
  const plan = (b, next, gid) => mergeDays(next, state.days.filter((d) => d.group_id === gid), {}, Date.parse(NOW));
  const apply = (p, gid) => {
    for (const x of p) {
      if (x.op === 'create') state.days.push({ ...x.day, id: `d${state.days.length + 1}`, group_id: gid, requirement_id: R, cohort_id: 'c1', active: true });
      if (x.op === 'update') Object.assign(state.days.find((d) => d.id === x.id), x.day);
      if (x.op === 'cancel') state.days.find((d) => d.id === x.id).active = false;
    }
    state.flag = true;
  };
  return (b) => {
    if (b.action === 'admin.days-grid') {
      return { success: true, ready: true, cohort: { id: 'c1', name: 'دفعة الندوة', day_counting: state.flag }, requirements: [{ id: R, title: 'حضور الأيام التدريبية' }],
        requirement_id: R, groups, trainers: [{ id: 'e1', full_name: 'د. خالد' }], days: state.days.map((d) => ({ ...d, attended: 0 })) };
    }
    if (b.action === 'admin.days-generate') {
      const p = plan(b, generateDays(cleanGenerator(b)), b.group_id);
      if (b.preview) return { success: true, preview: true, summary: planSummaryAr(p) };
      apply(p, b.group_id);
      return { success: true, summary: planSummaryAr(p) };
    }
    if (b.action === 'admin.days-copy') {
      const p = plan(b, copyDays(state.days.filter((d) => d.group_id === b.from_group_id), b.shift_days), b.to_group_id);
      if (b.preview) return { success: true, preview: true, summary: planSummaryAr(p) };
      apply(p, b.to_group_id);
      return { success: true, summary: planSummaryAr(p) };
    }
    if (b.action === 'admin.days-add') {
      const day = nextDayFrom(state.days.filter((d) => d.group_id === b.group_id));
      const p = [{ op: 'create', day }];
      if (b.preview) return { success: true, preview: true, summary: planSummaryAr(p) };
      apply(p, b.group_id);
      return { success: true, summary: planSummaryAr(p) };
    }
    if (b.action === 'admin.days-edit') {
      const d = state.days.find((x) => x.id === b.id);
      const out = cleanDayEdit(b);
      if (out.error) return { success: false, message: out.error };
      Object.assign(d, out);
      return { success: true };
    }
    if (b.action === 'admin.cohort-workshops') return { success: true, capacity_ready: true, sessions: state.days.map((d) => ({ ...d, verify: 'qr', expected: 20, attended: 0 })) };
    return null;
  };
}

async function admin(page, width, state) {
  const calls = [];
  await page.setViewportSize({ width, height: 900 });
  await page.clock.setFixedTime(new Date(NOW));
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  const own = server(state);
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: {} },
      'admin.participants': { success: true, participants: [] },
      'admin.programs': { success: true, programs, cohorts, organizations: [] },
      'admin.cohort-definition': { success: true, program_id: 'pa', version: null, stages, hidden: [], sessions: [],
        requirements: requirements.map((r) => ({ ...r, stage_title_ar: 'التدريب', stage_rules: {}, stage_active: true, hidden: false })),
        cohort_plan: { schedule: {}, starts_on: '2026-12-01', ends_on: '2027-03-31', is_default: false, status: 'running', program_version_id: null, updated_at: 'u0' } },
      'admin.milestones': { success: true, program_id: 'pa', milestones: [] },
      'admin.cohort-journey': { success: true, journey_map: { stages: [], totals: { total: 0 } } },
    };
    await route.fulfill({ json: own(b) ?? replies[b.action] ?? { success: true } });
  });
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.getByRole('navigation', { name: 'أقسام تطبيق القادة' }).getByRole('button', { name: 'البرامج والدفعات' }).click();
  await page.locator('.data-table tbody tr', { hasText: 'دفعة الندوة' }).getByRole('button', { name: 'دفعة الندوة', exact: true }).click();
  await page.getByRole('tab', { name: 'الرحلة' }).click();
  return calls;
}
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

for (const width of [1440, 390]) {
  test(`شبكة الأيام: ولّد لمجموعة، وكرّر لأخرى، وانقل يومًا وألغِه بلا حذف (${width})`, async ({ page }) => {
    const state = { days: [], flag: false };
    const calls = await admin(page, width, state);
    await page.getByTestId('dg-open').click();
    const grid = page.getByTestId('days-grid');
    await expect(grid.getByTestId('dg-row')).toHaveCount(2);
    await expect(grid).toContainText('العد بالأيام يُفعَّل لهذه الدفعة بأول توليد');

    await grid.getByTestId('dg-row').first().getByTestId('dg-gen').click();
    const form = page.getByTestId('dg-form');
    await form.getByLabel('تاريخ البداية').fill('2027-01-03');
    await form.getByLabel('عدد الأيام').fill('3');
    await form.getByLabel('الثلاثاء').check();
    await form.getByLabel('السعة (اختياري)').fill('25');
    await form.getByLabel('المدرب (اختياري)').selectOption('e1');
    await form.getByLabel('هدف كل يوم (سطر لكل يوم، اختياري)').fill('يصوغ المشكلة\nيحدد المستفيدين\nيبني خطة القياس');
    await form.getByRole('button', { name: 'عاين واحفظ' }).click();
    await expect(page.getByText('سيحدث: يُنشأ 3 أيام.')).toBeVisible();
    await page.getByRole('button', { name: 'احفظ', exact: true }).click();
    await expect(form).toBeHidden();
    const g = calls.filter((c) => c.action === 'admin.days-generate');
    expect(g.map((c) => !!c.preview)).toEqual([true, false]);
    expect(g[1]).toMatchObject({ group_id: G1, start: '2027-01-03', weekdays: [0, 2], count: 3, capacity: 25, expert_id: 'e1' });
    const row1 = grid.getByTestId('dg-row').first();
    await expect(row1).toContainText('3 أيام');
    await expect(row1).toContainText('يبني خطة القياس');
    await expect(grid).toContainText('العد بالأيام مفعّل');

    // «كرّر لمجموعة»: المفاتيح نفسها
    await row1.getByTestId('dg-copy').selectOption(G2);
    const cf = page.getByTestId('dg-copy-form');
    await expect(cf.getByLabel('إزاحة بالأيام')).toHaveValue('7');
    await cf.getByRole('button', { name: 'عاين واحفظ' }).click();
    await page.getByRole('button', { name: 'احفظ', exact: true }).click();
    await expect(grid.getByTestId('dg-row').nth(1)).toContainText('3 أيام');
    expect(calls.find((c) => c.action === 'admin.days-copy' && !c.preview)).toMatchObject({ from_group_id: G1, to_group_id: G2, shift_days: 7 });

    // «أعد التوليد» يبدأ من الأيام القائمة: حفظه بلا تعديل لا يغير موعدًا ولا هدفًا
    await row1.getByTestId('dg-gen').click();
    await expect(form.getByLabel('تاريخ البداية')).toHaveValue('2027-01-03');
    await expect(form.getByLabel('عدد الأيام')).toHaveValue('3');
    await expect(form.getByLabel('هدف كل يوم (سطر لكل يوم، اختياري)')).toHaveValue('يصوغ المشكلة\nيحدد المستفيدين\nيبني خطة القياس');
    await form.getByRole('button', { name: 'ألغِ' }).click();

    // «أضف يومًا»: اليوم التالي بإعدادات آخر يوم، والقائم لا يُمس
    await row1.getByTestId('dg-add').click();
    await expect(page.getByText('سيحدث: يُنشأ يوم واحد.')).toBeVisible();
    await page.getByRole('button', { name: 'احفظ', exact: true }).click();
    await expect(row1).toContainText('4 أيام');

    // نقل يوم وتعديل هدفه، ثم إلغاؤه: يبقى في الشبكة «ملغى»، ولا طلب حذف
    await grid.getByTestId('dg-row').nth(1).locator('.dg-cellbtn').nth(1).click();
    const cell = page.getByTestId('dg-cell-form');
    await cell.getByLabel('هدف اليوم').fill('هدف معدّل');
    await cell.getByRole('button', { name: 'احفظ' }).click();
    await expect(grid.getByTestId('dg-row').nth(1)).toContainText('هدف معدّل');
    await grid.getByTestId('dg-row').nth(1).locator('.dg-cellbtn').nth(2).click();
    await page.getByTestId('dg-cell-form').getByRole('button', { name: 'ألغِ اليوم' }).click();
    await page.getByRole('button', { name: 'ألغِ اليوم', exact: true }).last().click();
    await expect(grid.getByTestId('dg-row').nth(1)).toContainText('يومان');
    await expect(grid.getByTestId('dg-row').nth(1)).toContainText('ملغى');
    expect(state.days).toHaveLength(7);
    expect(calls.filter((c) => /delete/.test(c.action))).toEqual([]);
    expect(await noOverflow(page)).toBe(true);
  });
}

test('المشارك: «تدريبك» بأيام مجموعته وحدها، حالة واحدة لكل يوم وهدفه، والتعويض مع مجموعة أخرى يُحتسب', async ({ browser }) => {
  const day = (id, key, group, date, extra = {}) => ({ id, requirement_id: R, cohort_id: 'c1', group_id: group, day_key: key, title_ar: `يوم التدريب ${key.slice(-1)}`, mode: 'in_person',
    location_ar: 'القاعة', starts_at: `${date}T06:00:00Z`, ends_at: `${date}T12:00:00Z`, active: true, ...extra });
  const sessions = [
    day('a1', 'يوم 1', G1, '2026-11-20', { day_goal_ar: 'يصوغ المشكلة' }), day('a2', 'يوم 2', G1, '2026-11-25'), day('a3', 'يوم 3', G1, '2026-12-08', { day_goal_ar: 'يبني خطة القياس' }),
    day('b1', 'يوم 1', G2, '2026-11-21'), day('b2', 'يوم 2', G2, '2026-11-26'), day('b3', 'يوم 3', G2, '2026-12-09'),
  ];
  // حضر يوم 1 مع مجموعته، ويوم 2 مع المجموعة الثانية تعويضًا
  const activity = workshopStatus({ verify: 'qr', sessions_required: 3 }, sessions, new Set(['a1', 'b2']), Date.parse(NOW), { group: G1 });
  expect([activity.count, activity.total]).toEqual([2, 3]);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'UTC' });
  const app = await ctx.newPage();
  await app.clock.setFixedTime(new Date(NOW));
  const journey = {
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
  await app.route(/functions\/v1\/leaders-api/, (route) => route.fulfill({ json: journey }));
  await app.addInitScript(() => { localStorage.setItem('mi_leaders_session', 'tok-123456789012345678901234'); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await app.goto(APP);
  await app.getByText('حضور الأيام التدريبية').first().click();
  const t = app.getByTestId('training-days');
  await expect(t).toBeVisible();
  const days = t.getByTestId('training-day');
  await expect(days).toHaveCount(3);
  await expect(days.nth(0)).toContainText('حضرت');
  await expect(days.nth(0)).toContainText('هدف اليوم: يصوغ المشكلة');
  await expect(days.nth(1)).toContainText('حضرت');
  await expect(days.nth(2)).toContainText('قادم');
  await expect(days.nth(2)).toContainText('هدف اليوم: يبني خطة القياس');
  await expect(app.getByText('حضرت 2 من 3')).toBeVisible();
  expect(await noOverflow(app)).toBe(true);
  await ctx.close();
});
