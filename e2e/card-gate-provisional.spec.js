// إعداد الدفعة «بعد تسليم بطاقة المبادرة» (cohorts.card_gate) بقيمة provisional، كما في «دفعة سفراء»:
// المحرر يعرضه ويحفظه، والمشارك الذي سلّم بطاقته ولم تُعتمد يرى سطر الانتظار الواحد وتمضي رحلته. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { CARD_GATE_AR } from '../supabase/functions/leaders-api/logic.js';
import { CARD_WAIT_LINE_AR, APPROVAL_SLA_AR } from '../supabase/functions/leaders-api/capstone.js';

const ADMIN = 'http://localhost:4303/';
const APP = 'http://localhost:4304/';

// ── المحرر ──
const stage = (key, title_ar) => ({ key, title_ar, rules: { complete: 'required' }, active: true });
const programs = [{ id: 'pa', name: 'برنامج القادة', is_default: true, requirements: 1, versions: [] }];
const cohorts = [
  { id: 'c0', name: 'الدفعة المفتوحة', is_default: true, program_id: 'pa', status: 'running', delivery: {}, members: 40 },
  { id: 'c1', name: 'دفعة سفراء', organization_id: null, program_id: 'pa', status: 'running', delivery: {}, members: 12, schedule: {}, card_gate: 'approval' },
];
const def = { success: true, program_id: 'pa', version: null, hidden: [], stages: [stage('s1', 'التأسيس')],
  requirements: [{ id: 'r1', code: 'P-PLAN', title_ar: 'خطة المشروع', kind: 'check', required: true, stage_key: 's1', active: true, stage_title_ar: 'التأسيس', stage_rules: { complete: 'required' }, stage_active: true, hidden: false }] };

async function adminSetup(page) {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: {} },
      'admin.participants': { success: true, participants: [] },
      'admin.programs': { success: true, programs, cohorts, organizations: [] },
      'admin.program': { success: true, program: programs[0], stages: def.stages, requirements: def.requirements },
      'admin.cohort-definition': def,
      'admin.milestones': { success: true, milestones: [] },
      'admin.cohort-save': { success: true, cohort: { id: b.id, name: b.name, schedule: b.schedule || {} } },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.getByRole('button', { name: 'البرامج والدفعات' }).click();
  return calls;
}
const openEditor = async (page, name) => {
  await page.locator('.data-table tbody tr', { hasText: name }).getByRole('button', { name: /^إجراءات أخرى للدفعة/ }).click();
  await page.getByRole('menuitem', { name: 'تحرير' }).click();
  const ed = page.getByRole('dialog', { name: `دفعة: ${name}` });
  await expect(ed.locator('.ce-stage').first()).toBeVisible();
  return ed;
};

test('المحرر: «بعد تسليم بطاقة المبادرة» بخياراته الثلاثة، يُحفظ provisional، ولا يظهر للدفعة المفتوحة', async ({ page }) => {
  const calls = await adminSetup(page);
  const ed = await openEditor(page, 'دفعة سفراء');
  await expect(ed.getByRole('button', { name: 'الرحلة', exact: true })).toHaveAttribute('aria-expanded', 'true');
  const gate = ed.getByLabel('بعد تسليم بطاقة المبادرة');
  await expect(gate).toBeVisible();
  await expect(gate.locator('option')).toHaveText(Object.values(CARD_GATE_AR));
  await expect(gate).toHaveValue('approval');
  await gate.selectOption({ label: CARD_GATE_AR.provisional });
  await expect(gate).toHaveValue('provisional');
  await ed.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.cohort-save')).toMatchObject({ id: 'c1', card_gate: 'provisional' });
  await expect(ed).toBeHidden();

  const open = await openEditor(page, 'الدفعة المفتوحة');
  await expect(open.getByLabel('اسم الدفعة')).toHaveValue('الدفعة المفتوحة');
  await expect(open.getByLabel('بعد تسليم بطاقة المبادرة')).toHaveCount(0);
  await expect(open).not.toContainText(CARD_GATE_AR.provisional);
});

// ── المشارك ──
const me = {
  success: true,
  participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled' },
  profile: { full_name: 'سارة الأحمد', approved: true, level: 'intermediate', track: { title: 'مسار التنفيذ المؤثر' }, work_scope: 'project' },
  journey: [['profile', 'الملف الشخصي', 'admission', 'done'], ['assessment', 'تحديد المستوى', 'admission', 'done'], ['training', 'التدريب', 'qualification', 'active']]
    .map(([key, title_ar, phase, status]) => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 })), progress: 80, passkeys: 1, prompt_passkey: false,
};
// حمولة capstone.get كما يبنيها الخادم (capstone.ts): البطاقة مسلَّمة لم تُعتمد ← state waiting وok false في provisional وapproval
const capstone = (gate) => ({
  success: true, initiative: 'رقمنة خدمات المستفيدين', scope: 'project', scope_title: 'مشروع', level: 'intermediate',
  track: { title: 'مسار التنفيذ المؤثر', priority: 'milestone' },
  capstone: { status: 'draft', status_title: 'قيد البناء', summary: '' },
  sections: [
    { id: 'm-charter', key: 'initiative-charter', title: 'بطاقة المبادرة', icon: '◆', dimension: 'milestone', complete: true, missing: 0, status: 'submitted' },
    { id: 'm-wbs', key: 'wbs', title: 'هيكل تجزئة العمل', icon: '◆', dimension: 'milestone', complete: false, missing: 2, status: 'draft' },
  ],
  checks: [],
  readiness: 50, ready_min: 80,
  card: { state: 'waiting', ok: false, sla: APPROVAL_SLA_AR, gate, wait_line: CARD_WAIT_LINE_AR, bound: [], by: 'advisor' },
  can_submit: false, blocker: 'فصول لم تكتمل: هيكل تجزئة العمل',
  rubric: [],
});
const model = {
  success: true, capstone: { status: 'draft', locked: false }, initiative: 'رقمنة خدمات المستفيدين', imports: {},
  model: { id: 'm-wbs', key: 'wbs', title_ar: 'هيكل تجزئة العمل', points: 10, dimension: 'milestone', fields: [{ key: 'goal', label: 'هدف الهيكل', type: 'textarea' }] },
  submission: null,
};
async function participant(page, gate) {
  await page.route(/functions\/v1\/leaders-api/, (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    const json = b.action === 'me' ? me : b.action === 'capstone.get' ? capstone(gate) : b.action === 'models.get' ? model : b.action === 'certificate' ? { success: true, certificate: null } : { success: true };
    return r.fulfill({ json });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-cardgate-000000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await expect(page.getByRole('heading', { name: 'رقمنة خدمات المستفيدين' })).toBeVisible();
}

test('المشارك في دفعة provisional سلّم بطاقته: سطر الانتظار الواحد، والرحلة تمضي', async ({ page }) => {
  await participant(page, 'provisional');
  const banner = page.locator('[data-card-gate="waiting"]');
  await expect(banner).toContainText('سُلّمت بطاقتك، والمستشار يراجعها');
  await expect(banner).not.toContainText('بانتظار الاعتماد');
  await expect(banner.locator('p')).toHaveText(`${CARD_WAIT_LINE_AR}.`);
  await expect(banner).not.toContainText('الاعتماد عادةً');
  await expect(banner).not.toContainText('تُقدَّم الوثيقة بعد اعتماد البطاقة');
  // الرحلة لا تقف على البطاقة: الفصل التالي يُفتح ويُحرَّر
  await page.getByRole('button', { name: /هيكل تجزئة العمل/ }).first().click();
  await expect(page.getByText('هدف الهيكل').first()).toBeVisible();
  await expect(page.getByRole('textbox').first()).toBeEditable();
});

test('المقابل: دفعة approval تعرض «الاعتماد عادةً خلال …» لا سطر provisional', async ({ page }) => {
  await participant(page, 'approval');
  const banner = page.locator('[data-card-gate="waiting"]');
  await expect(banner.locator('p')).toHaveText(`الاعتماد عادةً خلال ${APPROVAL_SLA_AR}. تابع بقية الفصول في الأثناء، وتُقدَّم الوثيقة بعد اعتماد البطاقة.`);
  await expect(banner).not.toContainText(CARD_WAIT_LINE_AR);
  await expect(banner).toContainText('بطاقة مبادرتك بانتظار الاعتماد');
});
