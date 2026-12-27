// تبويب «الرحلة» في ملف الدفعة (R1 في تصور محرر رحلة الدفعة): الرأس والخط الحي وبطاقات المراحل بالمحاور، والمتوازية
// ممرات تحت بعضها، والمعالم بمواعيدها ومصدرها، وأعداد الناس من خريطة الرحلة. للقراءة فقط. الخلفية مُحاكاة، واليوم 16 نوفمبر 2026.
// COHORT_JOURNEY_SHOTS: مجلد تُحفظ فيه لقطتا التبويب بعرضي 1440 و390.
import { goSection } from './support/la-nav.js';
import { test, expect } from '@playwright/test';
import { cohortPlan } from '../supabase/functions/leaders-api/stage-windows.js';
import { impactSummary, planEdit, planImpact, sameSchedule } from '../supabase/functions/leaders-api/cohort-plan.js';

const BASE = 'http://localhost:4303/';
const SHOTS = process.env.COHORT_JOURNEY_SHOTS || '';
// اللقطات بكثافة الشاشات الحديثة، والفحص العادي بالكثافة الافتراضية
test.use({ deviceScaleFactor: SHOTS || process.env.R2A_SHOTS || process.env.R2B_SHOTS || process.env.R3A_SHOTS ? 2 : 1 });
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

// خطة الدفعة على «الخادم» المحاكى (admin.cohort-plan): المنطق المشترك نفسه (planEdit وplanImpact)، وأعضاء في التدريب
const PLAN_PEOPLE = Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, at: 'training', stagesDone: ['profile', 'assessment', 'approval'], records: {} }));
function planServer(state, b) {
  const c = { ...cohorts.find((x) => x.id === b.cohort_id), schedule: state.schedule, updated_at: state.updated_at };
  const live = stages.filter((s) => s.active !== false);
  const out = (schedule) => { const p = cohortPlan(live, { ...c, schedule }); return { schedule, start: p.start, end: p.end, total_days: p.total_days, stages: p.stages, issues: p.issues }; };
  if (b.op === 'history') return { success: true, history: state.history, can_undo: state.history[0]?.action === 'cohort.plan' };
  if (b.op === 'undo') {
    const last = state.history[0];
    if (!last || last.action !== 'cohort.plan') return { success: false, message: 'لا حفظ للخطة يُتراجع عنه.' };
    state.schedule = last.before;
    state.updated_at = `u${state.history.length + 1}`;
    state.history.unshift({ id: `h${state.history.length + 1}`, action: 'cohort.plan-undo', actor: 'a@x', at: '2026-11-16T09:10:00Z', summary: null });
    return { success: true, saved: true, cohort: { id: c.id, schedule: state.schedule, updated_at: state.updated_at }, plan: out(state.schedule) };
  }
  const r = planEdit({ stages: live, schedule: c.schedule, edit: { days: b.days || {}, follow: b.follow, off: b.off || {}, with: b.with || {}, offset: b.offset || {} }, cohort: c, requirements });
  if (r.errors.length) return { success: false, message: r.errors.map((e) => e.msg).join('، ') };
  const impact = planImpact({ stages: live, before: c.schedule, after: r.schedule, cohort: c, milestones, people: PLAN_PEOPLE, today: '2026-11-16T09:00:00Z', cutoff: '2026-11-01' });
  if (b.op === 'preview') return { success: true, preview: true, locked: null, changed: !sameSchedule(c.schedule, r.schedule), plan: out(r.schedule), impact };
  const before = state.schedule;
  state.schedule = r.schedule;
  state.updated_at = `u${state.history.length + 1}`;
  state.history.unshift({ id: `h${state.history.length + 1}`, action: 'cohort.plan', actor: 'a@x', at: '2026-11-16T09:05:00Z', before,
    summary: impactSummary(impact) });
  return { success: true, saved: true, cohort: { id: c.id, schedule: state.schedule, updated_at: state.updated_at }, plan: out(state.schedule), impact,
    exempted: 0, notified: b.notify ? impact.notify.members : null };
}

// queue: ردود تُستهلك بالترتيب لإجراء بعينه قبل رده المعتاد (فشل ثم نجاح عند «أعد المحاولة»)
async function setup(page, width = 1440, queue = {}, plan = { schedule: {}, updated_at: 'u0', history: [] }) {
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
      'admin.cohort-plan': b.action === 'admin.cohort-plan' ? planServer(plan, b) : null,
      'admin.milestones': { success: true, program_id: 'pa', milestones },
      'admin.cohort-team': { success: false, message: 'لا قراءة للفريق هنا' },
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
  await goSection(page, 'البرامج والدفعات');
  return Object.assign(calls, { plan });
}
const openCohort = (page, name = 'دفعة نوفمبر') => page.locator('[data-cohort]', { hasText: name }).getByRole('button', { name, exact: true }).click();
// سطر المرحلة على المحور، وفتحه باسمه، وجملة الصدر
const rowOf = (panel, name) => panel.getByRole('list', { name: 'مراحل الرحلة' }).getByRole('listitem', { name });
const openRow = async (row) => { const b = row.locator('h3 > button'); if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click(); return row; };
const leadOf = (panel) => panel.locator('.jx-lead');
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

test('التبويب: المتابعة أولًا والرحلة بالأسهم، والعنوان يحفظ المختار، والقراءة بإجراءات قائمة وحدها', async ({ page }) => {
  const calls = await setup(page);
  await openCohort(page);
  const tabs = page.getByRole('tablist', { name: 'أقسام ملف الدفعة' });
  await expect(tabs.getByRole('tab', { name: 'المتابعة' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: 'المتابعة' })).toBeVisible();
  // الأسهم تنقل بين التبويبين (يسار في الاتجاه من اليمين لليسار = التالي)
  await tabs.getByRole('tab', { name: 'الفريق' }).click();
  await tabs.getByRole('tab', { name: 'الفريق' }).focus();
  await page.keyboard.press('ArrowLeft');
  const jt = tabs.getByRole('tab', { name: 'الرحلة' });
  await expect(jt).toHaveAttribute('aria-selected', 'true');
  await expect(jt).toBeFocused();
  await expect(page).toHaveURL(/#\/leaders\/programs\/c1\?view=journey$/);
  await expect(page.getByRole('tabpanel', { name: 'الرحلة' })).toBeVisible();
  await expect(page.getByRole('tabpanel', { name: 'الفريق' })).toHaveCount(0);
  // التحديث يفتح على التبويب نفسه
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click().catch(() => {});
  await expect(page.getByRole('tab', { name: 'الرحلة' })).toHaveAttribute('aria-selected', 'true');
  // لا كتابة: إجراءات القراءة الثلاثة وحدها
  const actions = [...new Set(calls.map((c) => c.action))];
  expect(actions).toEqual(expect.arrayContaining(['admin.cohort-definition', 'admin.milestones', 'admin.cohort-journey']));
  expect(actions.filter((a) => /save|upgrade|delete|plan/.test(a))).toEqual([]);
  // و«المواعيد» يحيل إلى الرحلة حيث تُضاف الأيام وتُعدّل
  await page.getByRole('tab', { name: 'المواعيد' }).click();
  await page.getByRole('button', { name: 'أضف يومًا أو عدّله من الرحلة' }).click();
  await expect(page.getByRole('tab', { name: 'الرحلة' })).toHaveAttribute('aria-selected', 'true');
});

test('الحاسوب 1440: جملة الصدر ومحور واحد بالمراحل ومحاورها وناسها، والمتوازية تقول مع من، والمعالم بمواعيدها', async ({ page }) => {
  await setup(page, 1440);
  await openCohort(page);
  await page.getByRole('tab', { name: 'الرحلة' }).click();
  const panel = page.getByRole('tabpanel', { name: 'الرحلة' });
  // الصدر: ماذا الآن وكم بقي، والأسبوع، ونهاية الرحلة من الخط نفسه، وتجاوز نهاية الدفعة بفارقه، بلا تعديل
  const lead = panel.getByRole('region', { name: 'رحلة الدفعة' });
  await expect(lead.getByRole('heading', { level: 2 })).toHaveText('تنتهي مرحلة التدريب بعد يومين');
  await expect(lead).toContainText('الأسبوع 3 من');
  await expect(lead).toContainText('ومعها الآن مرحلتان');
  await expect(lead).toContainText(/وتنتهي الرحلة \d+ \S+، بعد نهاية الدفعة بـ/);
  await expect(panel).toContainText('النسخة 1 (الإطلاق)، وكل المدد من البرنامج.');
  // المحور: المراحل الثماني بترتيبها، ومحاورها الثلاثة، واليوم عليه
  const axis = panel.getByRole('list', { name: 'مراحل الرحلة' });
  await expect(axis.locator(':scope > li')).toHaveCount(8);
  await expect(axis.locator('.jx-ph')).toHaveText(['القبول', '', '', 'التأهيل', '', '', 'الأثر', '']);
  await expect(panel.locator('.jx-now')).toContainText('اليوم');
  // المخطط: الصدر والأقسام (h2)، والمراحل تحتها (h3)
  await expect(panel.getByRole('heading', { level: 3, name: /^التدريب/ })).toBeVisible();
  await expect(panel.getByRole('heading', { level: 2, name: 'المعالم', exact: true })).toBeVisible();
  await expect(panel.getByRole('heading', { level: 2, name: 'خريطة الرحلة', exact: true })).toBeVisible();
  // سطر التدريب: النافذة والمدة والحال والناس ومتأخروهم، ومفتوح لأنه الجاري
  const training = rowOf(panel, 'التدريب');
  await expect(training.locator('.jx-len')).toHaveText('أسبوعان');
  // النهاية شاملة (القرار 18، R2a): أسبوعان من 5 نوفمبر ينتهيان 18 نوفمبر
  await expect(training.locator('h3')).toContainText('5 إلى 18 نوفمبر');
  await expect(training.locator('h3')).toContainText('جارية');
  await expect(training.getByRole('button', { name: /^المشاركون في مرحلة التدريب الآن: 7، منهم متأخران/ })).toBeVisible();
  await expect(training.locator('h3 > button')).toHaveAttribute('aria-expanded', 'true');
  await expect(training).toContainText('نشاطان، الظاهر منها 1');
  await expect(training).toContainText('موعد يُحدد لاحقًا');
  // المتوازية تقول مع من تسير، والاختيارية بنوعها، والمنتهية بحالها
  await expect(training).toContainText('«التدريب»، ومعها «التوجيه على رأس العمل» و«الاستشارة»، في الأسابيع نفسها');
  await expect(await openRow(rowOf(panel, 'التوجيه على رأس العمل'))).toContainText('تبدأ مع «التدريب»');
  await expect(rowOf(panel, 'الاستشارة').locator('h3')).toContainText('اختيارية');
  await expect(rowOf(panel, 'اعتماد المستوى').locator('h3')).toContainText('انتهت');
  // المعالم كلها في مكان واحد بمواعيدها المحسوبة وما ترتبط به
  const ms = panel.getByRole('region', { name: 'المعالم' });
  await expect(ms.locator('dl > div')).toHaveCount(3);
  await expect(ms.locator('dl > div', { hasText: 'نهاية التدريب' })).toContainText('18 نوفمبر');
  await expect(ms.locator('dl > div', { hasText: 'التقرير الختامي' })).toContainText('15 فبراير');
  await expect(ms.locator('dl > div', { hasText: 'التقرير الختامي' })).toContainText('نهاية الدفعة');
  // خريطة الرحلة (R0) في التبويب نفسه
  await panel.getByRole('button', { name: 'اعرض خريطة الرحلة' }).click();
  await expect(panel.getByRole('region', { name: 'خريطة الرحلة', exact: true }).locator('.jm')).toBeVisible();
  expect(await noOverflow(page)).toBe(true);
  if (SHOTS) {
    await page.locator('.cohort-page').evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: `${SHOTS}/cohort-journey-1440.png`, fullPage: true });
  }
});

test('عدد الواقفين في المرحلة يفتح «المشاركون» مفلترًا بها', async ({ page }) => {
  await setup(page, 1440);
  await openCohort(page);
  await page.getByRole('tab', { name: 'الرحلة' }).click();
  await rowOf(page.getByRole('tabpanel', { name: 'الرحلة' }), 'التدريب').getByRole('button', { name: /^المشاركون في مرحلة التدريب الآن: 7/ }).click();
  await expect(page).toHaveURL(/view=follow&stage=training/);
  await expect(page.getByRole('tab', { name: 'المشاركون' })).toHaveAttribute('aria-selected', 'true');
});

test('الهاتف 390: لا تمرير أفقي، ولكل مرحلة شريط عليه علامة اليوم، والمتوازية تحت بعضها', async ({ page }) => {
  await setup(page, 390);
  await openCohort(page);
  await page.getByRole('tab', { name: 'الرحلة' }).click();
  const panel = page.getByRole('tabpanel', { name: 'الرحلة' });
  await expect(panel.locator('.jx-now')).toBeHidden();
  const rows = panel.getByRole('list', { name: 'مراحل الرحلة' }).locator(':scope > li');
  await expect(rows).toHaveCount(8);
  // المتوازية تحت بعضها، ولكل مرحلة شريطها وعليه علامة اليوم
  const [a, b] = [await rowOf(panel, 'التدريب').boundingBox(), await rowOf(panel, 'التوجيه على رأس العمل').boundingBox()];
  expect(b.y).toBeGreaterThan(a.y + a.height - 1);
  const mark = await rowOf(panel, 'التدريب').locator('.jx-ax').evaluate((el) => { const c = getComputedStyle(el, '::after'); return [c.content, parseFloat(c.width)]; });
  expect(mark[0]).toBe('""'); expect(mark[1]).toBeGreaterThan(0);
  expect(await noOverflow(page)).toBe(true);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/cohort-journey-390.png`, fullPage: true });
});

test('الدفعة المفتوحة: بلا تواريخ مطلقة، والخريطة بطلب صريح', async ({ page }) => {
  const calls = await setup(page, 1440);
  await openCohort(page, 'الدفعة المفتوحة');
  await page.getByRole('tab', { name: 'الرحلة' }).click();
  const panel = page.getByRole('tabpanel', { name: 'الرحلة' });
  await expect(leadOf(panel)).toContainText('المدد تبدأ من يوم دخول كل مشارك');
  await expect(leadOf(panel)).toContainText('دفعة مفتوحة بلا تواريخ');
  await expect(panel.locator('.jx-now')).toHaveCount(0);
  await expect(rowOf(panel, 'التدريب').locator('h3')).toContainText(/الأسابيع \d+ إلى \d+/);
  await expect.poll(() => calls.filter((c) => c.action === 'admin.cohort-journey').length).toBe(0);
  await panel.getByRole('button', { name: 'اعرض خريطة الرحلة' }).click();
  await expect.poll(() => calls.filter((c) => c.action === 'admin.cohort-journey').length).toBe(1);
});

test('فشل القراءة يُقال صراحة: المعالم وأعداد الناس، و«أعد المحاولة» يستعيدهما', async ({ page }) => {
  const calls = await setup(page, 1440, {
    'admin.milestones': [{ success: false, message: 'تعذّرت قراءة معالم البرنامج' }],
    'admin.cohort-journey': [{ success: false, message: 'تعذّرت قراءة خريطة الرحلة' }],
  });
  await openCohort(page);
  // التبويب غير المختار لا يشير إلى لوحة غير موجودة
  await expect(page.getByRole('tab', { name: 'الرحلة' })).not.toHaveAttribute('aria-controls', /.+/);
  await expect(page.getByRole('tab', { name: 'المتابعة' })).toHaveAttribute('aria-controls', 'cohort-panel-now');
  await page.getByRole('tab', { name: 'الرحلة' }).click();
  const panel = page.getByRole('tabpanel', { name: 'الرحلة' });
  await expect(page.getByRole('tab', { name: 'المتابعة' })).not.toHaveAttribute('aria-controls', /.+/);
  const msAlert = panel.getByRole('alert').filter({ hasText: 'تعذّرت قراءة معالم البرنامج' });
  await expect(msAlert).toBeVisible();
  await expect(panel.getByText('تعذّرت قراءة أعداد المشاركين، فلا تظهر على المحور.')).toBeVisible();
  await expect(rowOf(panel, 'التدريب').locator('.jx-n')).toHaveText('');
  const mapSec = panel.getByRole('region', { name: 'خريطة الرحلة', exact: true });
  await mapSec.getByRole('button', { name: 'اعرض خريطة الرحلة' }).click();
  await expect(mapSec.getByRole('alert')).toContainText('تعذّرت قراءة خريطة الرحلة');
  // إعادة الخريطة وحدها، ثم المعالم
  await mapSec.getByRole('button', { name: 'أعد المحاولة' }).click();
  await expect(mapSec.locator('.jm')).toBeVisible();
  await expect(rowOf(panel, 'التدريب').locator('.jx-n b')).toHaveText('7');
  await msAlert.getByRole('button', { name: 'أعد المحاولة' }).click();
  await expect(panel.getByRole('region', { name: 'المعالم' }).locator('dl > div')).toHaveCount(3);
  await expect(panel.getByRole('alert')).toHaveCount(0);
  await expect.poll(() => calls.filter((c) => c.action === 'admin.milestones').length).toBe(2);
});

// ══ R2a: تعديل مدة مرحلة لهذه الدفعة، بمعاينة حية ونافذة أثر من الخادم ثم حفظ وتراجع ══
// R2A_SHOTS: مجلد تُحفظ فيه لقطتا وضع التحرير ونافذة الأثر بعرضي 1440 و390 (حدود الشاشة وحدها)
const R2A = process.env.R2A_SHOTS || '';
for (const width of [1440, 390]) {
  test(`تعديل المدة (${width}): العداد يزيح ما بعده في المعاينة، ونافذة الأثر قبل الحفظ، ثم «حُفظ. تراجع» والسجل`, async ({ page }) => {
    const calls = await setup(page, width);
    await openCohort(page);
    await page.getByRole('tab', { name: 'الرحلة' }).click();
    const panel = page.getByRole('tabpanel', { name: 'الرحلة' });
    await expect(panel.getByRole('region', { name: 'الخطة', exact: true })).toContainText('كل المدد من البرنامج');
    await panel.getByRole('button', { name: 'عدّل المدد' }).click();
    const training = rowOf(panel, 'التدريب');
    const ctl = training.getByRole('group', { name: 'مدة التدريب' });
    // الوحدة للصفحة كلها: بالأسابيع تصير المدة أسبوعين، والزيادة أسبوع تام (القرار 9)
    await expect(ctl.getByRole('textbox')).toHaveValue('14');
    await panel.getByRole('button', { name: 'اعرضها بالأسابيع' }).click();
    await expect(ctl.getByRole('textbox', { name: 'مدة التدريب بالأسابيع' })).toHaveValue('2');
    await ctl.getByRole('button', { name: 'زد مدة التدريب' }).click();
    await expect(ctl.getByRole('textbox')).toHaveValue('3');
    await expect(ctl).toHaveClass(/\bis-edited\b/);
    await expect(training).toContainText('مدة البرنامج أسبوعان');
    // المعاينة الحية قبل الحفظ: نافذة التدريب الجديدة شاملة، والدعم بعد أطول المجموعة (التوجيه 28 يومًا) كما هو
    await expect(training.locator('h3')).toContainText('5 إلى 25 نوفمبر');
    await expect(panel.getByRole('region', { name: 'حفظ الخطة' })).toContainText('تعديل واحد غير محفوظ');
    await expect.poll(() => calls.filter((c) => c.action === 'admin.cohort-plan').length).toBe(0);
    // التوجيه أطول من التدريب: نزيده أسبوعًا فيُزاح الدعم وتتأخر نهاية الرحلة
    const ojt = rowOf(panel, 'التوجيه على رأس العمل').getByRole('group', { name: 'مدة التوجيه على رأس العمل' });
    await ojt.getByRole('button', { name: 'زد مدة التوجيه على رأس العمل' }).click();
    await expect(rowOf(panel, 'الدعم والتمكين').locator('h3')).toContainText('10 ديسمبر');
    await expect(panel.getByRole('region', { name: 'حفظ الخطة' })).toContainText('تعديلان غير محفوظين');
    expect(await noOverflow(page)).toBe(true);
    if (R2A) {
      await training.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${R2A}/r2a-edit-${width}.png` });
    }
    await panel.getByRole('button', { name: 'راجع واحفظ' }).click();
    const dlg = page.getByRole('dialog', { name: 'راجع أثر التعديل قبل الحفظ' });
    await expect(dlg).toContainText('التدريب: أسبوعان إلى 3 أسابيع');
    await expect(dlg).toContainText('التوجيه على رأس العمل: 4 أسابيع إلى 5 أسابيع');
    await expect(dlg).toContainText('تتأخر نهاية الرحلة سبعة أيام');
    await expect(dlg).toContainText('في المراحل التي تتغير مواعيدها: 7 مشاركين في التدريب الآن');
    await expect(dlg).toContainText('البريد: لن يُرسل شيء الآن');
    expect(calls.filter((c) => c.action === 'admin.cohort-plan').map((c) => [c.op, c.days])).toEqual([['preview', { training: 21, ojt: 35 }]]);
    expect(await noOverflow(page)).toBe(true);
    if (R2A) await page.screenshot({ path: `${R2A}/r2a-impact-${width}.png` });
    await dlg.getByRole('button', { name: 'احفظ الخطة' }).click();
    await expect(dlg).toBeHidden();
    await expect(page.getByRole('status').getByText('حُفظت خطة الدفعة')).toBeVisible();
    expect(calls.plan.schedule).toEqual({ training: { days: 21 }, ojt: { days: 35 } });
    expect(calls.find((c) => c.op === 'save')).toMatchObject({ base_updated_at: 'u0' });
    await expect(panel.getByRole('region', { name: 'حفظ الخطة' })).toHaveCount(0);
    await expect(panel.getByRole('region', { name: 'الخطة', exact: true })).toContainText('مرحلتان بمدة خاصة بهذه الدفعة');
    await expect(training.locator('.jx-len')).toHaveText('3 أسابيع، معدّلة');
    await expect(training.locator('h3')).toContainText('5 إلى 25 نوفمبر');
    // السجل ثم التراجع: الخطة كما كانت قبل الحفظ
    await panel.getByRole('button', { name: 'سجل الخطة' }).click();
    await expect(panel.getByTestId('cj-history')).toContainText('مرحلتان تغيّرت مدتهما');
    await panel.getByRole('status').filter({ hasText: 'حُفظ' }).getByRole('button', { name: 'تراجع' }).click();
    await expect(page.getByRole('status').getByText('تراجعت الخطة')).toBeVisible();
    expect(calls.plan.schedule).toEqual({});
    await expect(training.locator('h3')).toContainText('5 إلى 18 نوفمبر');
    await expect(panel.getByRole('region', { name: 'الخطة', exact: true })).toContainText('كل المدد من البرنامج');
  });
}

test('العداد بالأيام، و«ارجع لمدة البرنامج»، و«ألغِ» يعيد المعاينة بلا طلب للخادم', async ({ page }) => {
  const calls = await setup(page, 1440);
  await openCohort(page);
  await page.getByRole('tab', { name: 'الرحلة' }).click();
  const panel = page.getByRole('tabpanel', { name: 'الرحلة' });
  await panel.getByRole('button', { name: 'عدّل المدد' }).click();
  const ctl = panel.getByRole('group', { name: 'مدة اعتماد المستوى' });
  await openRow(rowOf(panel, 'اعتماد المستوى'));
  await ctl.getByRole('textbox', { name: 'مدة اعتماد المستوى بالأيام' }).fill('5');
  await expect(ctl.getByRole('textbox')).toHaveValue('5');
  await expect(rowOf(panel, 'التدريب').locator('h3')).toContainText('7 إلى 20 نوفمبر');
  await panel.getByRole('button', { name: 'ارجع إلى مدة البرنامج: اعتماد المستوى' }).click();
  await expect(ctl.getByRole('textbox')).toHaveValue('3');
  await expect(ctl).not.toHaveClass(/\bis-edited\b/);
  await ctl.getByRole('button', { name: 'زد مدة اعتماد المستوى' }).click();
  await panel.getByRole('region', { name: 'حفظ الخطة' }).getByRole('button', { name: 'ألغِ التعديل' }).click();
  await expect(rowOf(panel, 'التدريب').locator('h3')).toContainText('5 إلى 18 نوفمبر');
  await expect(panel.locator('.jx-step')).toHaveCount(0);
  await expect.poll(() => calls.filter((c) => c.action === 'admin.cohort-plan').length).toBe(0);
});

test('الدفعة المفتوحة غير المثبتة: لا تحرير، والسبب مكتوب (القرار 21)', async ({ page }) => {
  await setup(page, 1440);
  await openCohort(page, 'الدفعة المفتوحة');
  await page.getByRole('tab', { name: 'الرحلة' }).click();
  const panel = page.getByRole('tabpanel', { name: 'الرحلة' });
  await expect(panel.getByRole('region', { name: 'الخطة', exact: true })).toContainText('لا تُعدَّل قبل تثبيتها على نسخة من برنامجها');
  await expect(panel.getByRole('button', { name: 'عدّل المدد' })).toHaveCount(0);
});

test('الدفعة الموزعة سابقًا: «حرّر التواريخ لتتبع المدد» يحول المثبت إلى مدد، والعداد مقفل قبله', async ({ page }) => {
  const plan = { schedule: { approval: { start: '2026-11-02', end: '2026-11-04' }, training: { start: '2026-11-05', end: '2026-11-21' } }, updated_at: 'u0', history: [] };
  const calls = await setup(page, 1440, {}, plan);
  await openCohort(page);
  await page.getByRole('tab', { name: 'الرحلة' }).click();
  const panel = page.getByRole('tabpanel', { name: 'الرحلة' });
  await expect(panel.getByTestId('cj-pinned')).toContainText('مرحلتان مثبتتان بتاريخ');
  await panel.getByRole('button', { name: 'حرّر التواريخ لتتبع المدد' }).click();
  // التدريب مثبت 17 يومًا فيصير مدة 17 يومًا خاصة بالدفعة، والاعتماد بطول البرنامج فيعود إليه، والتواريخ لا تتحرك
  const training = rowOf(panel, 'التدريب');
  await expect(training.getByRole('group', { name: 'مدة التدريب' }).getByRole('textbox')).toHaveValue('17');
  await expect(training.locator('h3')).toContainText('5 إلى 21 نوفمبر');
  await panel.getByRole('button', { name: 'راجع واحفظ' }).click();
  const dlg = page.getByRole('dialog', { name: 'راجع أثر التعديل قبل الحفظ' });
  await expect(dlg).toContainText('لا تغيير في المدد أو التواريخ');
  await dlg.getByRole('button', { name: 'احفظ الخطة' }).click();
  await expect(dlg).toBeHidden();
  expect(calls.plan.schedule).toEqual({ training: { days: 17 } });
  expect(calls.find((c) => c.op === 'save')).toMatchObject({ follow: true });
});

test('تاريخ البداية من التبويب نفسه: بعد حفظه في ملف الدفعة يُقرأ الصف الأحدث، فيصير الرأس مؤرخًا بلا إعادة فتح', async ({ page }) => {
  const c2 = { id: 'c2', name: 'دفعة بلا تاريخ', program_id: 'pa', program_version_id: 'v1', status: 'running', starts_on: null, ends_on: '2027-02-15', delivery: {}, members: 5, schedule: {}, updated_at: '2026-11-01T00:00:00Z' };
  const calls = await setup(page, 1440);
  // الصف على «الخادم»: الحفظ من محرر الدفعة يغيره، وقائمة الدفعات وتعريف الدفعة يقرآنه
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'admin.programs') return route.fulfill({ json: { success: true, programs, cohorts: [...cohorts, c2], organizations: [] } });
    if (b.action === 'admin.cohort-save' && b.id === 'c2') {
      calls.push(b);
      Object.assign(c2, { starts_on: b.starts_on || c2.starts_on, updated_at: '2026-11-16T09:01:00Z' });
      return route.fulfill({ json: { success: true, cohort: { ...c2 } } });
    }
    if (b.action === 'admin.cohort-definition' && b.cohort_id === 'c2') {
      calls.push(b);
      return route.fulfill({ json: { ...definition, cohort_plan: { schedule: {}, starts_on: c2.starts_on, ends_on: c2.ends_on, is_default: false, status: 'running', program_version_id: 'v1', updated_at: c2.updated_at } } });
    }
    return route.fallback();
  });
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await goSection(page, 'البرامج والدفعات');
  await openCohort(page, 'دفعة بلا تاريخ');
  await page.getByRole('tab', { name: 'الرحلة' }).click();
  const panel = page.getByRole('tabpanel', { name: 'الرحلة' });
  await expect(leadOf(panel)).toContainText('الدفعة بلا تاريخ بداية');
  await panel.getByRole('button', { name: 'حدّد تاريخ البداية' }).click();
  const ed = page.getByRole('dialog').filter({ has: page.getByLabel('تبدأ') });
  await ed.getByLabel('تبدأ').fill('2026-11-02');
  await ed.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.cohort-save')).toMatchObject({ id: 'c2', starts_on: '2026-11-02' });
  await expect(ed).toBeHidden();
  await page.getByRole('tab', { name: 'الرحلة' }).click();
  await expect(leadOf(page.getByRole('tabpanel', { name: 'الرحلة' }))).toContainText('تنتهي مرحلة التدريب بعد يومين');
  await expect(rowOf(page.getByRole('tabpanel', { name: 'الرحلة' }), 'التدريب').locator('h3')).toContainText('5 إلى 18 نوفمبر');
});

// ══ R2b: إيقاف مرحلة لهذه الدفعة، بمفتاح في البطاقة ونافذة أثر ثم حفظ وتراجع ══
// R2B_SHOTS: مجلد تُحفظ فيه لقطتا وضع التحرير بمرحلة موقوفة ونافذة الأثر بعرضي 1440 و390 (حدود الشاشة وحدها)
const R2B = process.env.R2B_SHOTS || '';
// زر الإيقاف في المرحلة المفتوحة: «أوقفها» ثم «أعدها» بعد إيقافها في المسودة
const offBtn = async (panel, name) => (await openRow(rowOf(panel, name))).getByRole('button', { name: /^(أوقفها|أعدها) لهذه الدفعة: / });
for (const width of [1440, 390]) {
  test(`إيقاف مرحلة (${width}): المفتاح ومنعه بسببه، والمعاينة تزيح ما بعدها، ونافذة الأثر و«أبلغ المشاركين»، ثم الحفظ والتراجع`, async ({ page }) => {
    const calls = await setup(page, width);
    await openCohort(page);
    await page.getByRole('tab', { name: 'الرحلة' }).click();
    const panel = page.getByRole('tabpanel', { name: 'الرحلة' });
    await panel.getByRole('button', { name: 'عدّل المدد' }).click();
    // المحمية: بوابة القبول، ومرجع «تبدأ مع»: المفتاح مقفل وسببه مكتوب ومربوط به
    const profile = await offBtn(panel, 'الملف الشخصي');
    await expect(profile).toBeDisabled();
    await expect(profile).toHaveAccessibleDescription(/من بوابات القبول/);
    const training = await offBtn(panel, 'التدريب');
    await expect(training).toBeDisabled();
    await expect(training).toHaveAccessibleDescription(/أوقف أولًا ما يسير معها أو انقله/);
    // الدعم يُوقف: البطاقة باهتة بعلامتها، ومعلمها مستبعد، والتقرير النهائي يبدأ في مكانه
    const support = rowOf(panel, 'الدعم والتمكين');
    const sw = await offBtn(panel, 'الدعم والتمكين');
    await expect(sw).toHaveAccessibleName('أوقفها لهذه الدفعة: الدعم والتمكين');
    await sw.click();
    await expect(sw).toHaveAccessibleName('أعدها لهذه الدفعة: الدعم والتمكين');
    await expect(support).toHaveClass(/\bis-off\b/);
    await expect(support).toContainText('موقوفة لهذه الدفعة');
    await expect(support.getByRole('group', { name: 'مدة الدعم والتمكين' })).toHaveCount(0);
    await expect(panel.getByRole('region', { name: 'المعالم' }).locator('.is-off')).toContainText('خطة الأثر');
    await expect(panel.getByRole('region', { name: 'المعالم' }).locator('.is-off')).toContainText('مستبعد لهذه الدفعة');
    await expect(rowOf(panel, 'التقرير النهائي').locator('h3')).toContainText('3 إلى 9 ديسمبر');
    await expect(support.locator('.jx-bar')).toHaveCount(0);
    await expect(panel.getByRole('region', { name: 'حفظ الخطة' })).toContainText('تعديل واحد غير محفوظ');
    await expect.poll(() => calls.filter((c) => c.action === 'admin.cohort-plan').length).toBe(0);
    expect(await noOverflow(page)).toBe(true);
    if (R2B) {
      await support.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${R2B}/r2b-edit-${width}.png` });
    }
    await panel.getByRole('button', { name: 'راجع واحفظ' }).click();
    const dlg = page.getByRole('dialog', { name: 'راجع أثر التعديل قبل الحفظ' });
    await expect(dlg).toContainText('الدعم والتمكين: تُوقف لهذه الدفعة، فلا تأخذ من الرحلة وقتًا ويُزاح ما بعدها');
    await expect(dlg).toContainText('تتقدم نهاية الرحلة 90 يومًا');
    await expect(dlg).toContainText('لا أحد في «الدعم والتمكين» الآن');
    await expect(dlg).toContainText('«خطة الأثر»');
    await expect(dlg).toContainText('البريد: لن يُرسل شيء الآن');
    const notify = dlg.getByRole('checkbox', { name: /أبلغ المشاركين المتأثرين بالمواعيد الجديدة/ });
    await expect(notify).not.toBeChecked();
    await notify.check();
    await expect(dlg).toContainText('يصل 7 مشاركين في الرحلة إشعار «تغيّرت مواعيد رحلتك»');
    expect(calls.filter((c) => c.action === 'admin.cohort-plan').map((c) => [c.op, c.off])).toEqual([['preview', { support: true }]]);
    expect(await noOverflow(page)).toBe(true);
    if (R2B) await page.screenshot({ path: `${R2B}/r2b-impact-${width}.png` });
    await dlg.getByRole('button', { name: 'احفظ الخطة' }).click();
    await expect(dlg).toBeHidden();
    await expect(page.getByRole('status').getByText('حُفظت خطة الدفعة')).toBeVisible();
    expect(calls.find((c) => c.op === 'save')).toMatchObject({ off: { support: true }, notify: true, base_updated_at: 'u0' });
    expect(calls.plan.schedule).toEqual({ support: { off: true } });
    // للقراءة بعد الحفظ: باهتة بعلامتها، والشريط يقولها
    await expect(support.locator('h3 small')).toHaveText('موقوفة لهذه الدفعة');
    await expect(panel.getByRole('region', { name: 'الخطة', exact: true })).toContainText('مرحلة واحدة موقوفة لهذه الدفعة');
    await panel.getByRole('button', { name: 'سجل الخطة' }).click();
    await expect(panel.getByTestId('cj-history')).toContainText('أُوقفت مرحلة');
    await panel.getByRole('status').filter({ hasText: 'حُفظ' }).getByRole('button', { name: 'تراجع' }).click();
    await expect(page.getByRole('status').getByText('تراجعت الخطة')).toBeVisible();
    expect(calls.plan.schedule).toEqual({});
    await expect(support).not.toHaveClass(/\bis-off\b/);
    await expect(rowOf(panel, 'التقرير النهائي').locator('h3')).not.toContainText('3 إلى 9 ديسمبر');
  });
}

test('إيقاف التابع يفتح مفتاح مرجعه، وإعادة الموقوفة في المسودة نفسها لا تبقى تعديلًا', async ({ page }) => {
  await setup(page, 1440);
  await openCohort(page);
  await page.getByRole('tab', { name: 'الرحلة' }).click();
  const panel = page.getByRole('tabpanel', { name: 'الرحلة' });
  await panel.getByRole('button', { name: 'عدّل المدد' }).click();
  await expect(await offBtn(panel, 'التدريب')).toBeDisabled();
  await (await offBtn(panel, 'التوجيه على رأس العمل')).click();
  await expect(await offBtn(panel, 'التدريب')).toBeDisabled();
  await (await offBtn(panel, 'الاستشارة')).click();
  await expect(await offBtn(panel, 'التدريب')).toBeEnabled();
  await expect(panel.getByRole('region', { name: 'حفظ الخطة' })).toContainText('تعديلان غير محفوظين');
  await (await offBtn(panel, 'الاستشارة')).click();
  await (await offBtn(panel, 'التوجيه على رأس العمل')).click();
  await expect(panel.getByRole('region', { name: 'حفظ الخطة' })).toContainText('لا تعديل بعد');
  await expect(panel.getByRole('button', { name: 'راجع واحفظ' })).toBeDisabled();
});

// ══ R3a: «تسير مع» بإزاحة ومدة لهذه الدفعة، بمعاينة حية وممر في الخط ونافذة أثر ثم حفظ وتراجع ══
// R3A_SHOTS: مجلد تُحفظ فيه لقطتا وضع التحرير بإزاحة والخط بممراته بعرضي 1440 و390 (حدود الشاشة وحدها)
const R3A = process.env.R3A_SHOTS || '';
for (const width of [1440, 390]) {
  test(`التوازي بإزاحة (${width}): «تسير مع» والإزاحة في البطاقة، والممر يبدأ بإزاحته، وتنبيه التجاوز، ونافذة الأثر ثم الحفظ والتراجع`, async ({ page }) => {
    const calls = await setup(page, width);
    await openCohort(page);
    await page.getByRole('tab', { name: 'الرحلة' }).click();
    const panel = page.getByRole('tabpanel', { name: 'الرحلة' });
    await panel.getByRole('button', { name: 'عدّل المدد' }).click();
    const card = rowOf(panel, 'التوجيه على رأس العمل');
    await openRow(card);
    const pick = card.getByRole('combobox', { name: 'تسير التوجيه على رأس العمل' });
    // من البرنامج: يسير مع التدريب من بدايته
    await expect(pick).toHaveValue('training');
    await expect(card.getByRole('button', { name: /^ارجع لقاعدة البرنامج/ })).toHaveCount(0);
    // بوابات القبول وما قبله لا شيء في محوره: لا قائمة
    await expect((await openRow(rowOf(panel, 'التدريب'))).getByRole('combobox')).toHaveCount(0);
    await expect((await openRow(rowOf(panel, 'اعتماد المستوى'))).getByRole('combobox')).toHaveCount(0);
    // الإزاحة أسبوع: تُفتح مع التدريب ومخطط من بعده بأسبوع
    const off = card.getByRole('textbox', { name: /إزاحة التوجيه على رأس العمل/ });
    await expect(off).toHaveValue('0');
    await off.fill('7');
    await off.blur();
    await expect(card.getByRole('button', { name: 'ارجع لقاعدة البرنامج: التوجيه على رأس العمل' })).toBeVisible();
    await expect(card).toContainText('تُفتح مع بداية «التدريب»، والمدة بعدها للتواريخ وحدها.');
    await expect(card.locator('h3')).toContainText('12 نوفمبر إلى 9 ديسمبر');
    // تنبيه التجاوز: مسموح، ويطول المحور بالأسبوع نفسه، فيُزاح الدعم
    await expect(card.getByRole('note')).toContainText('«التوجيه على رأس العمل» تنتهي بعد «التدريب» بـ21 يومًا، فيطول محور «التأهيل» 21 يومًا');
    await expect(rowOf(panel, 'الدعم والتمكين').locator('h3')).toContainText('10 ديسمبر');
    // شريطها على المحور يبدأ بعد شريط مرجعها بإزاحته
    const startOf = (r) => r.locator('.jx-bar').evaluate((el) => parseFloat(el.style.insetInlineStart));
    expect(await startOf(card)).toBeGreaterThan(await startOf(rowOf(panel, 'التدريب')));
    await expect(card).not.toContainText('تبدأ مع «التدريب» بعد');
    await expect(panel.getByRole('region', { name: 'حفظ الخطة' })).toContainText('تعديل واحد غير محفوظ');
    await expect.poll(() => calls.filter((c) => c.action === 'admin.cohort-plan').length).toBe(0);
    expect(await noOverflow(page)).toBe(true);
    if (R3A) {
      await card.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${R3A}/r3a-edit-${width}.png` });
      await panel.getByTestId('cj-axis').scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${R3A}/r3a-timeline-${width}.png` });
    }
    await panel.getByRole('button', { name: 'راجع واحفظ' }).click();
    const dlg = page.getByRole('dialog', { name: 'راجع أثر التعديل قبل الحفظ' });
    await expect(dlg).toContainText('التوجيه على رأس العمل: تسير مع «التدريب» بعد سبعة أيام من بدايتها بدل بدايتها');
    await expect(dlg).toContainText('«التوجيه على رأس العمل» تُفتح لأصحابها مع بداية «التدريب»، والإزاحة تخطيط للتواريخ وحدها');
    await expect(dlg).toContainText('تتأخر نهاية الرحلة سبعة أيام');
    expect(calls.filter((c) => c.action === 'admin.cohort-plan').map((c) => [c.op, c.offset, c.with])).toEqual([['preview', { ojt: 7 }, undefined]]);
    expect(await noOverflow(page)).toBe(true);
    await dlg.getByRole('button', { name: 'احفظ الخطة' }).click();
    await expect(dlg).toBeHidden();
    await expect(page.getByRole('status').getByText('حُفظت خطة الدفعة')).toBeVisible();
    expect(calls.plan.schedule).toEqual({ ojt: { offset: 7 } });
    await expect(await openRow(card)).toContainText('تُفتح مع «التدريب» في 5 نوفمبر، ومخطط من 12 نوفمبر');
    // سطر واحد يقول الموعدين، فلا «تبدأ مع … بعد» معه تقول فتحًا متأخرًا
    await expect(card).not.toContainText('تبدأ مع «التدريب» بعد');
    await panel.getByRole('button', { name: 'سجل الخطة' }).click();
    await expect(panel.getByTestId('cj-history')).toContainText('مرحلة واحدة تغيّر توازيها');
    await panel.getByRole('status').filter({ hasText: 'حُفظ' }).getByRole('button', { name: 'تراجع' }).click();
    await expect(page.getByRole('status').getByText('تراجعت الخطة')).toBeVisible();
    expect(calls.plan.schedule).toEqual({});
    await expect(card).not.toContainText('ومخطط من');
    await expect(card.locator('h3')).toContainText('5 نوفمبر إلى 2 ديسمبر');
  });
}

test('«بعد ما قبلها» يخرج المرحلة من مجموعتها، و«ارجع لقاعدة البرنامج» يعيدها، والإزاحة لا تتجاوز مدة المرجع', async ({ page }) => {
  const calls = await setup(page, 1440);
  await openCohort(page);
  await page.getByRole('tab', { name: 'الرحلة' }).click();
  const panel = page.getByRole('tabpanel', { name: 'الرحلة' });
  await panel.getByRole('button', { name: 'عدّل المدد' }).click();
  const card = rowOf(panel, 'الاستشارة');
  await openRow(card);
  const pick = card.getByRole('combobox', { name: 'تسير الاستشارة' });
  // القائمة: التدريب والتوجيه قبلها في محورها (التوجيه يسير مع التدريب فلا يفصل)
  await expect(pick.locator('option')).toHaveText(['بعد ما قبلها', 'مع التدريب', 'مع التوجيه على رأس العمل']);
  await pick.selectOption('');
  await expect(card.getByRole('textbox', { name: /إزاحة/ })).toHaveCount(0);
  await expect(card.locator('h3')).toContainText('3 إلى 16 ديسمبر');
  await expect(panel.getByRole('region', { name: 'حفظ الخطة' })).toContainText('تعديل واحد غير محفوظ');
  await card.getByRole('button', { name: 'ارجع لقاعدة البرنامج: الاستشارة' }).click();
  await expect(pick).toHaveValue('training');
  await expect(panel.getByRole('region', { name: 'حفظ الخطة' })).toContainText('لا تعديل بعد');
  // الإزاحة لا تتجاوز مدة المرجع (التدريب 14 يومًا)
  const off = card.getByRole('textbox', { name: /إزاحة الاستشارة/ });
  // الحد مكتوب بجانب الحقل ومربوط به، وما فوقه يُحصر ويظهر في الحقل فورًا لا بعد مغادرته
  await expect(off).toHaveAccessibleDescription('بعد بدايتها، وأقصاها أسبوعان');
  await off.fill('40');
  await expect(off).toHaveValue('14');
  await off.blur();
  await expect(off).toHaveValue('14');
  await expect(card.getByRole('button', { name: 'زد إزاحة الاستشارة' })).toBeDisabled();
  await expect.poll(() => calls.filter((c) => c.action === 'admin.cohort-plan').length).toBe(0);
});

test('جواب يصل بعد إغلاق السجل أو نافذة الأثر لا يعيد فتحهما', async ({ page }) => {
  await setup(page);
  let release; let held = 0;
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'admin.cohort-plan' && ['history', 'preview'].includes(b.op)) { held += 1; await new Promise((r) => { release = r; }); }
    await route.fallback();
  });
  await openCohort(page);
  await page.getByRole('tab', { name: 'الرحلة' }).click();
  const panel = page.getByRole('tabpanel', { name: 'الرحلة' });
  const answered = () => page.waitForResponse((r) => /admin\.cohort-plan/.test(r.request().postData() || ''));
  const log = panel.getByRole('button', { name: 'سجل الخطة' });
  await log.click();
  await expect(panel.getByTestId('cj-history')).toBeVisible();
  await log.click();
  await expect.poll(() => held).toBe(1);
  let done = answered(); release(); await done;
  await expect(log).toHaveAttribute('aria-expanded', 'false');
  await expect(panel.getByTestId('cj-history')).toHaveCount(0);
  await panel.getByRole('button', { name: 'عدّل المدد' }).click();
  await rowOf(panel, 'التدريب').getByRole('button', { name: 'زد مدة التدريب' }).click();
  await panel.getByRole('button', { name: 'راجع واحفظ' }).click();
  const dlg = page.getByRole('dialog', { name: 'راجع أثر التعديل قبل الحفظ' });
  await expect(dlg).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await expect.poll(() => held).toBe(2);
  done = answered(); release(); await done;
  await page.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); }));
  await expect(dlg).toBeHidden();
  await expect(panel.getByRole('region', { name: 'حفظ الخطة' })).toContainText('تعديل واحد غير محفوظ');
});
