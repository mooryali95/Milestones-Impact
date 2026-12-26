// «ابنِ الرحلة آليًا» في تبويب «الرحلة»: المعالج بأسئلته الأربعة وثلاثة متقدمة وسطر الملخص، والأيام في المعاينة من مولد
// الأيام (admin.days-generate preview)، ولا يُكتب شيء قبل «أنشئ الرحلة»، ثم الخطة بكاتبها (admin.cohort-plan op=generate)
// والأيام بكاتبها الوحيد (admin.days-generate) لكل مجموعة. الخلفية مُحاكاة بالدوال المشتركة نفسها (generateJourney،
// generateDays وredistributeDays وmergeDays)، واليوم 16 نوفمبر 2026، والدفعة جارية من 2 نوفمبر.
import { openLaNav } from './support/la-nav.js';
import { test, expect } from '@playwright/test';
import { cohortPlan } from '../supabase/functions/leaders-api/stage-windows.js';
import { planImpact } from '../supabase/functions/leaders-api/cohort-plan.js';
import { generateJourney } from '../supabase/functions/leaders-api/journey-gen.js';
import { cleanGenerator, generateDays, mergeDays, planSummaryAr, redistributeDays } from '../supabase/functions/leaders-api/nadwa-days.js';

const BASE = process.env.E2E_ADMIN_BASE || 'http://localhost:4303/';
const stages = [
  { key: 'profile', title_ar: 'الملف الشخصي', phase: 'admission', sort: 1, duration_days: 0, duration_label: 'دقائق', active: true },
  { key: 'assessment', title_ar: 'تحديد المستوى', phase: 'admission', sort: 2, duration_days: 0, duration_label: '12 دقيقة', active: true },
  { key: 'approval', title_ar: 'اعتماد المستوى', phase: 'admission', sort: 3, duration_days: 3, active: true },
  { key: 'training', title_ar: 'التدريب', phase: 'qualification', sort: 4, duration_days: 14, active: true },
  { key: 'ojt', title_ar: 'التوجيه على رأس العمل', phase: 'qualification', sort: 5, duration_days: 28, active: true, rules: { unlock: 'with', with: 'training' } },
  { key: 'consult', title_ar: 'الاستشارة', phase: 'qualification', sort: 6, duration_days: 14, active: true, rules: { unlock: 'with', with: 'training', mode: 'optional' } },
  { key: 'support', title_ar: 'الدعم والتمكين', phase: 'impact', sort: 7, duration_days: 90, active: true },
  { key: 'final', title_ar: 'التقرير النهائي', phase: 'impact', sort: 8, duration_days: 7, active: true },
];
const requirements = [
  { id: 'r1', code: 'P-PROF', stage_key: 'profile', kind: 'form', required: true, title_ar: 'أكمل ملفك', sort: 1, active: true },
  { id: 'r2', code: 'T-ATTEND', stage_key: 'training', kind: 'workshop', required: true, title_ar: 'يوم ورشة عن بعد', sort: 1, active: true, config: { sessions_required: 1, verify: 'join' } },
  { id: 'r3', code: 'T-READ', stage_key: 'training', kind: 'reading', required: true, title_ar: 'قراءة الباب الأول من كل إطار', sort: 2, active: true, hidden: true },
  { id: 'r4', code: 'O-SESS', stage_key: 'ojt', kind: 'coaching', required: true, title_ar: 'جلسات التوجيه', sort: 1, active: true, config: { mode: 'online' } },
  { id: 'r5', code: 'C-UP', stage_key: 'consult', kind: 'upload', required: false, title_ar: 'ارفع خطتك', sort: 1, active: true },
  { id: 'r6', code: 'S-MEET', stage_key: 'support', kind: 'workshop', required: true, title_ar: 'لقاء منتصف الدعم', sort: 1, active: true },
];
const sessions = [
  { id: 's1', requirement_id: 'r2', cohort_id: 'c1', title_ar: 'يوم الورشة', starts_at: null, ends_at: null, mode: 'online', active: true },
  { id: 's2', requirement_id: 'r6', cohort_id: 'c1', title_ar: 'لقاء', starts_at: '2027-01-17T06:00:00Z', ends_at: '2027-01-17T08:00:00Z', mode: 'in_person', active: true },
];
const definition = {
  success: true, program_id: 'pa', version: { id: 'v1', number: 1, label: 'الإطلاق' }, stages, hidden: ['T-READ'], sessions,
  requirements: requirements.map((r) => ({ ...r, stage_title_ar: stages.find((s) => s.key === r.stage_key).title_ar, stage_rules: {}, stage_active: true, hidden: !!r.hidden })),
};
const milestones = [
  { id: 'm1', title_ar: 'نهاية التدريب', anchor: 'stage_end', stage_key: 'training', offset_days: 0, active: true, sort: 1 },
  { id: 'm2', title_ar: 'خطة الأثر', anchor: 'stage_start', stage_key: 'support', offset_days: 7, active: true, sort: 2 },
  { id: 'm3', title_ar: 'التقرير الختامي', anchor: 'cohort_end', offset_days: 0, active: true, sort: 3 },
];
const programs = [{ id: 'pa', name: 'برنامج القادة', is_default: true, requirements: 6, versions: [{ id: 'v1', number: 1, label: 'الإطلاق', created_at: '2026-09-01' }] }];
const cohorts = [
  { id: 'c1', name: 'دفعة نوفمبر', program_id: 'pa', program_version_id: 'v1', status: 'running', starts_on: '2026-11-02', ends_on: '2027-02-15', delivery: {}, members: 12, schedule: {} },
  { id: 'c0', name: 'الدفعة المفتوحة', is_default: true, program_id: 'pa', program_version_id: null, status: 'running', delivery: {}, members: 40, schedule: {} },
];
const journeyMap = {
  program: { name: 'برنامج القادة' }, cohort: { name: 'دفعة نوفمبر', starts_on: '2026-11-02', today_stage: 'training' },
  totals: { total: 12, finished: 0, late: 2, not_started: 0 }, bottleneck: { stage: 'training' },
  stages: stages.map((s) => ({ key: s.key, title: s.title_ar, phase: s.phase, duration_days: s.duration_days, here: { training: 7, ojt: 3, approval: 2 }[s.key] || 0,
    done: { profile: 12, assessment: 12, approval: 10, training: 0 }[s.key] || 0, late: s.key === 'training' ? 2 : 0, window: null, people: [] })),
  milestones: [{ id: 'm1', title: 'نهاية التدريب', due: '2026-11-19', done: 0, late: 0 }],
};


// المولد على «الخادم» المحاكى: المعاينة بلا كتابة، والحفظ يكتب الخطة ويعيد الدفعة بنسختها الجديدة
function genServer(state, b) {
  const c = { ...cohorts.find((x) => x.id === b.cohort_id), schedule: state.schedule, updated_at: state.updated_at };
  const live = stages.filter((s) => s.active !== false);
  if (b.op === 'history') return { success: true, history: state.history, can_undo: false };
  if (b.op !== 'generate') return { success: false, message: 'غير متوقع' };
  const g = generateJourney(b.inputs, { stages: live, requirements, cohort: c, today: '2026-11-16' });
  if (!g.ok) return { success: false, message: g.error.msg };
  const impact = planImpact({ stages: live, before: c.schedule, after: g.schedule, cohort: c, milestones, people: [], today: '2026-11-16T09:00:00Z', cutoff: '2026-11-01' });
  const p = cohortPlan(live, { ...c, ends_on: g.end, schedule: g.schedule });
  const plan = { schedule: g.schedule, start: p.start, end: p.end, total_days: p.total_days, stages: p.stages, issues: p.issues };
  if (b.save !== true) return { success: true, preview: true, locked: null, generated: g, plan, impact };
  if (b.base_updated_at !== state.updated_at) return { success: false, message: 'تغيّرت الدفعة بعد أن فتحت التبويب.' };
  state.schedule = g.schedule;
  state.updated_at = 'u1';
  state.history.unshift({ id: 'h1', action: 'journey.generate', actor: 'a@x', at: '2026-11-16T09:05:00Z', summary: impact && { changes: [] } });
  return { success: true, saved: true, cohort: { id: c.id, schedule: g.schedule, updated_at: 'u1', ends_on: g.end }, plan, impact, generated_summary: g.summary };
}

// شبكة الأيام ومولدها على «الخادم» المحاكى: workshop_sessions في state.sessions، والكتابة بالدمج نفسه (لا حذف، والمقفل يبقى)
const GROUPS = [{ id: 'g1', name: 'المجموعة 1', sort: 1 }, { id: 'g2', name: 'المجموعة 2', sort: 2 }];
const NOW = Date.parse('2026-11-16T09:00:00Z');
function daysServer(state, b) {
  if (b.action === 'admin.days-grid') return { success: true, ready: true, cohort: { id: b.cohort_id }, requirements: [{ id: 'r2', title: 'يوم ورشة عن بعد' }], groups: GROUPS, trainers: [], by_day: state.sessions.length > 0, requirement_id: 'r2', days: state.sessions };
  const gen = cleanGenerator(b);
  if (gen.error) return { success: false, message: gen.error };
  const existing = state.sessions.filter((s) => s.group_id === b.group_id);
  const att = state.attendance;
  const next = b.redistribute === true ? redistributeDays(gen, existing, att, NOW) : generateDays(gen);
  const plan = mergeDays(next, existing, att, NOW);
  const summary = planSummaryAr(plan);
  if (b.preview === true) return { success: true, preview: true, summary, plan: plan.map((p) => ({ op: p.op, key: p.day.day_key, starts_at: p.day.starts_at, why: p.why || null })) };
  for (const p of plan) {
    if (p.op === 'create') state.sessions.push({ ...p.day, id: `s-${b.group_id}-${p.day.day_key}`, group_id: b.group_id, requirement_id: b.requirement_id, active: true });
    else if (p.op === 'update') Object.assign(state.sessions.find((s) => s.id === p.id), p.day);
    else if (p.op === 'cancel') state.sessions.find((s) => s.id === p.id).active = false;
  }
  state.writes.push(b);
  return { success: true, summary };
}

// queue: ردود تُستهلك بالترتيب لإجراء بعينه قبل رده المعتاد (فشل ثم نجاح عند «أعد المحاولة»)
async function setup(page, width = 1440, queue = {}, plan = { schedule: {}, updated_at: 'u0', history: [] }, days = { sessions: [], attendance: {}, writes: [] }) {
  const calls = [];
  await page.setViewportSize({ width, height: width > 500 ? 900 : 844 });
  await page.clock.setFixedTime(new Date('2026-11-16T09:00:00Z'));
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: {} },
      'admin.participants': { success: true, participants: [] },
      'admin.programs': { success: true, programs, cohorts, organizations: [] },
      'admin.cohort-definition': { ...definition, cohort_plan: { schedule: plan.schedule, starts_on: cohorts.find((x) => x.id === b.cohort_id)?.starts_on || null, is_default: !!cohorts.find((x) => x.id === b.cohort_id)?.is_default, status: 'running', program_version_id: cohorts.find((x) => x.id === b.cohort_id)?.program_version_id || null, updated_at: plan.updated_at } },
      'admin.cohort-plan': b.action === 'admin.cohort-plan' ? genServer(plan, b) : null,
      'admin.days-grid': b.action === 'admin.days-grid' ? daysServer(days, b) : null,
      'admin.days-generate': b.action === 'admin.days-generate' ? daysServer(days, b) : null,
      'admin.milestones': { success: true, program_id: 'pa', milestones },
      'admin.cohort-journey': { success: true, journey_map: journeyMap },
      'admin.catalog': { success: true, program_id: 'pa', journey_stages: stages, stage_requirements: requirements, instruments: [], locked_instruments: [], questions: [], grid_cells: [], level_rules: [], placement_model: [{ id: 1 }], tracks: [], track_stats: {} },
    };
    const q = queue[b.action];
    await route.fulfill({ json: (q && q.length ? q.shift() : replies[b.action]) ?? { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await openLaNav(page); await page.getByRole('navigation', { name: 'أقسام تطبيق القادة' }).getByRole('button', { name: 'البرامج والدفعات' }).click();
  return Object.assign(calls, { plan, days });
}
const openCohort = (page, name = 'دفعة نوفمبر') => page.locator('[data-cohort]', { hasText: name }).getByRole('button', { name, exact: true }).click();
const openJourney = async (page) => {
  await page.locator('[data-cohort]', { hasText: 'دفعة نوفمبر' }).getByRole('button', { name: 'دفعة نوفمبر', exact: true }).click();
  await page.getByRole('tab', { name: 'الرحلة' }).click();
  return page.getByRole('tabpanel', { name: 'الرحلة' });
};

test('المعالج: الأسئلة والأيام من مولد الأيام والملخص، ولا كتابة قبل «أنشئ الرحلة»', async ({ page }) => {
  const calls = await setup(page);
  const panel = await openJourney(page);
  await panel.getByRole('button', { name: 'ابنِ الرحلة آليًا' }).click();
  const dlg = page.getByRole('dialog', { name: 'ابنِ الرحلة آليًا' });
  await expect(dlg).toBeVisible();
  // الدفعة بدأت: البداية مقفلة ويُعاد توزيع ما لم يبدأ وحده
  await expect(dlg.getByTestId('gen-start')).toBeDisabled();
  await expect(dlg.getByTestId('gen-start')).toHaveValue('2026-11-02');
  const summary = dlg.getByTestId('gen-summary');
  await expect(summary).toContainText('ستة أيام تدريب');
  const tl = dlg.getByTestId('gen-timeline').locator('li');
  await expect(tl).toHaveCount(6);
  await dlg.getByRole('button', { name: '6 أشهر' }).click();
  await expect(summary).toContainText('ثمانية أيام تدريب');
  await expect(tl).toHaveCount(8);
  // النوع ذاتي: ورش أونلاين
  await dlg.getByTestId('gen-type-self').click();
  await expect(summary).toContainText('ورش أونلاين');
  // «متقدم»: ثلاثة أسئلة وحدها
  await dlg.getByTestId('gen-type-org').click();
  await dlg.getByRole('button', { name: 'متقدم' }).click();
  const adv = dlg.getByTestId('gen-adv');
  await expect(adv.getByLabel('أيام التدريب')).toBeVisible();
  await expect(adv.getByLabel('النمط')).toBeVisible();
  await expect(adv.getByRole('group', { name: 'أيام الأسبوع' })).toBeVisible();
  await expect(adv.locator('input:not([type=checkbox]), select')).toHaveCount(2);
  await adv.getByLabel('أيام التدريب').fill('10');
  await expect(tl).toHaveCount(10);
  // التواريخ في المعاينة من مولد الأيام بالمدخلات وحدها
  const pv = calls.filter((c) => c.action === 'admin.days-generate' && c.preview === true).pop();
  expect(pv).toMatchObject({ requirement_id: 'r2', group_id: 'g1', count: 10, redistribute: true });
  expect(pv.dates).toBeUndefined();
  // أكثر من سنة يُرفض باقتراح التقسيم
  await dlg.getByTestId('gen-days').fill('400');
  await expect(dlg.getByTestId('gen-error')).toContainText('قسّمها إلى دفعتين');
  await expect(dlg.getByTestId('gen-create')).toBeDisabled();
  await dlg.getByRole('button', { name: '3 أشهر' }).click();
  await expect(dlg.getByTestId('gen-create')).toBeEnabled();
  // المعاينة وحدها: لا حفظ
  await expect.poll(() => calls.filter((c) => (c.action === 'admin.cohort-plan' && c.save === true) || (c.action === 'admin.days-generate' && c.preview !== true)).length).toBe(0);
  expect(calls.days.sessions).toHaveLength(0);
  await dlg.getByRole('button', { name: 'إلغاء' }).click();
  await expect(dlg).toBeHidden();
  expect(calls.plan.schedule).toEqual({});
});

test('أنشئ الرحلة: الخطة بكاتبها ثم أيام كل مجموعة جلسات حقيقية بكاتبها الوحيد، ويظهر التراجع والسجل', async ({ page }) => {
  const calls = await setup(page);
  const panel = await openJourney(page);
  await panel.getByRole('button', { name: 'ابنِ الرحلة آليًا' }).click();
  const dlg = page.getByRole('dialog', { name: 'ابنِ الرحلة آليًا' });
  await dlg.getByTestId('gen-participants').fill('60');
  await expect(dlg.getByTestId('gen-summary')).toContainText('3 مجموعات');
  await expect(dlg.getByTestId('gen-timeline').locator('li')).toHaveCount(6);
  await dlg.getByTestId('gen-create').click();
  await expect(dlg).toBeHidden();
  await expect(page.getByRole('status').getByText('بُنيت الرحلة وأيامها')).toBeVisible();
  const saves = calls.filter((c) => c.action === 'admin.cohort-plan' && c.save === true);
  expect(saves).toHaveLength(1);
  expect(saves[0]).toMatchObject({ op: 'generate', base_updated_at: 'u0', inputs: { type: 'org', participants: 60, days: 90 } });
  expect(saves[0].inputs.advanced.silenceDays).toBeUndefined();
  expect(Object.keys(calls.plan.schedule).length).toBeGreaterThan(0);
  // جلسات بمفاتيح أيام لكل مجموعة، كلها من الغد فصاعدًا
  expect(calls.days.writes.map((w) => w.group_id)).toEqual(['g1', 'g2']);
  for (const g of ['g1', 'g2']) {
    const mine = calls.days.sessions.filter((s) => s.group_id === g);
    expect(mine.map((s) => s.day_key)).toEqual(['يوم 1', 'يوم 2', 'يوم 3', 'يوم 4', 'يوم 5', 'يوم 6']);
    for (const s of mine) expect(Date.parse(s.starts_at)).toBeGreaterThan(NOW);
  }
  await expect(panel.locator('.cj-saved')).toContainText('تراجع');
  await panel.getByRole('button', { name: 'سجل الخطة' }).click();
  await expect(panel.locator('.cj-history')).toContainText('بُنيت الرحلة آليًا');
});

test('الدفعة الجارية: «أعد توزيع ما لم يبدأ» لا يمس يومًا مضى أو فيه حضور، ويحفظ الخطة قبل الأيام', async ({ page }) => {
  const past = { id: 'p1', group_id: 'g1', requirement_id: 'r2', day_key: 'يوم 1', title_ar: 'يوم التدريب 1', starts_at: '2026-11-08T06:00:00.000Z', ends_at: '2026-11-08T12:00:00.000Z', mode: 'in_person', active: true };
  const future = { id: 'f2', group_id: 'g1', requirement_id: 'r2', day_key: 'يوم 2', title_ar: 'يوم التدريب 2', starts_at: '2026-11-20T06:00:00.000Z', ends_at: '2026-11-20T12:00:00.000Z', mode: 'in_person', active: true };
  const calls = await setup(page, 1440, {}, undefined, { sessions: [{ ...past }, { ...future }], attendance: { p1: 9 }, writes: [] });
  const panel = await openJourney(page);
  await panel.getByRole('button', { name: 'ابنِ الرحلة آليًا' }).click();
  const dlg = page.getByRole('dialog', { name: 'ابنِ الرحلة آليًا' });
  await expect(dlg.getByTestId('gen-timeline').locator('li').first()).toContainText('يبقى');
  await dlg.getByTestId('gen-redistribute').click();
  await expect(dlg.getByTestId('gen-done')).toContainText('أُعيد توزيع ما لم يبدأ في 2 مجموعات');
  const p1 = calls.days.sessions.find((s) => s.id === 'p1');
  expect(p1).toEqual(past);
  const g1 = calls.days.sessions.filter((s) => s.group_id === 'g1' && s.active !== false);
  expect(g1).toHaveLength(6);
  for (const s of g1.filter((x) => x.id !== 'p1')) expect(Date.parse(s.starts_at)).toBeGreaterThan(NOW);
  const saveAt = calls.findIndex((c) => c.action === 'admin.cohort-plan' && c.save === true);
  await expect.poll(() => calls.filter((c) => c.action === 'admin.cohort-plan' && c.save === true).length).toBe(1);
  expect(saveAt).toBeLessThan(calls.findIndex((c) => c.action === 'admin.days-generate' && c.preview !== true));
});
