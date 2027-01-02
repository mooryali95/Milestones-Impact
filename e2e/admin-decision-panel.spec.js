// لوحة القرار في صفحة المبادرة عند الإدارة (تدقيق نقاط القرار 2026-11-30): في كل حالة سطر المرحلة ومن ينتظر،
// والمتاح للإدارة بسبب ونافذة تأكيد، وما لا يُتاح ولماذا. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const ADMIN = 'http://localhost:4303/';
const doc = { meta: { initiative: 'رقمنة خدمات المستفيدين', participant: { name: 'سارة الأحمد' }, org: { name: 'جهة التجربة' }, scope_title: 'مشروع', track: { title: 'مسار التنفيذ المؤثر' } }, sections: [], tracking: null };
const base = { success: true, doc, readiness: 60, checks: [], leader: null, max_revisions: 1, priority: null, rubric: [], qr_state: null,
  sections: [{ id: 'm1', key: 'initiative-charter', title: 'بطاقة المبادرة', complete: true, missing: 0, status: 'submitted', sub_id: 's2' }, { id: 'm2', key: 'risks', title: 'المخاطر', complete: false, missing: 2, status: 'draft' }] };
const STATES = {
  draft: { ...base, capstone: { status: 'draft' }, decision_state: { stage: 'draft', waiting_on: 'reviewer', since: '2026-11-20T08:00:00Z', line: 'الوثيقة مسودة لم تُقدَّم بعد، فلا تقييم ولا إعادة لها قبل أن يقدّمها المشارك.', final: false, decided_by: null, decided_at: null,
    card: { id: 's2', status: 'submitted', submitted_at: '2026-11-20T08:00:00Z', reviewed_at: null, decided_by: null, decidable: true, reassign_open: false } } },
  submitted: { ...base, capstone: { status: 'submitted', revisions: 0, submitted_at: '2026-11-25T08:00:00Z' }, return_kind: 'counted', sponsor_email: null, changes: null,
    rubric: [{ key: 'r1', title: 'وضوح المشكلة', anchors: ['ضعيف', 'مقبول', 'جيد', 'ممتاز'] }],
    decision_state: { stage: 'submitted', waiting_on: 'reviewer', since: '2026-11-25T08:00:00Z', line: 'قدّم المشارك الوثيقة، وهي بانتظار القرار: تقييم بالمعيار أو إعادة للتحسين.', final: false, decided_by: null, decided_at: null, card: null } },
  returned: { ...base, capstone: { status: 'returned', revisions: 1, review_note: 'أكمل سجل المخاطر', reviewed_at: '2026-11-26T08:00:00Z' },
    decision_state: { stage: 'returned', waiting_on: 'participant', since: '2026-11-26T08:00:00Z', line: 'أُعيدت الوثيقة للتحسين، والفعل الآن عند المشارك حتى يعيد تقديمها.', final: false, decided_by: 'admin', decided_at: '2026-11-26T08:00:00Z', card: null } },
  approved: { ...base, capstone: { status: 'approved', score: 88, reviewed_at: '2026-11-26T08:00:00Z', approved_at: '2026-11-28T08:00:00Z' }, annexes: { items: [] }, core_update: null,
    decision_state: { stage: 'approved', waiting_on: 'none', since: '2026-11-28T08:00:00Z', line: 'اعتُمدت الوثيقة نهائيًا، ولا تراجع عن الاعتماد.', final: true, decided_by: 'admin', decided_at: '2026-11-26T08:00:00Z', card: null } },
};

async function open(page, stage) {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = { 'admin.orgs': { success: true, orgs: [], unassigned: {} }, 'admin.capstones': { success: true, capstones: [] }, 'admin.capstone': STATES[stage] };
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.evaluate(() => { location.hash = '#/leaders/capstones/p1'; });
  const panel = page.getByRole('region', { name: 'لوحة القرار' });
  await expect(panel).toHaveAttribute('data-stage', stage);
  return { calls, panel };
}
const confirmDialog = (page) => page.getByRole('alertdialog');
const okBtn = (page) => confirmDialog(page).getByRole('button', { name: /^(تأكيد|نعم|متابعة|موافق|اعتمد البطاقة|أعد البطاقة|أرسل التذكير)/ });

test('قيد البناء: الشرح، وقرار البطاقة بسبب وتأكيد، والتذكير', async ({ page }) => {
  const { calls, panel } = await open(page, 'draft');
  await expect(panel).toContainText('فلا تقييم ولا إعادة لها قبل أن يقدّمها المشارك');
  await expect(page.getByTestId('cps-next')).toContainText('بطاقتها تنتظر قرارك');
  await expect(panel).toContainText('الوثيقة الحية');
  await expect(panel).toContainText('الفصل الذي لم يسلّمه المشارك بعد');
  const approve = panel.getByRole('button', { name: 'اعتمد البطاقة' });
  await expect(approve).toBeDisabled();
  await panel.getByLabel(/سبب القرار/).fill('البطاقة واضحة ومكتملة');
  await approve.click();
  await expect(confirmDialog(page)).toContainText('فريق البرنامج');
  await expect(confirmDialog(page)).toContainText('البطاقة واضحة ومكتملة');
  await okBtn(page).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.card-action')).toMatchObject({ id: 's2', card_action: 'approve', reason: 'البطاقة واضحة ومكتملة' });
  await panel.getByRole('button', { name: 'ذكّر المشارك' }).click();
  await okBtn(page).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.remind-stuck')).toMatchObject({ participant_ids: ['p1'] });
});

test('مُرسلة: نموذج المراجعة داخل اللوحة، وتأكيد يلخص الدرجات قبل القبول', async ({ page }) => {
  const { calls, panel } = await open(page, 'submitted');
  // عند من هي في جملة الرأس وحدها، والنموذج يبدأ بالتقييم (التصميم المعتمد 2026-12-24)
  await expect(page.getByTestId('cps-next')).toContainText('تنتظر');
  await expect(panel).toContainText('لا ترجعها الإدارة إلى مسودة');
  await expect(panel.getByTestId('decision-send')).toBeDisabled();
  await panel.getByRole('radio', { name: /جيد/ }).click();
  // تأييد الراعي مطفأ افتراضيًا (قرار المالك 2026-12-02): القبول يعتمد
  await panel.getByRole('button', { name: 'قيّم واعتمد' }).click();
  await expect(confirmDialog(page)).toContainText('الدرجات: 1 من 1 أبعاد');
  await confirmDialog(page).getByRole('button', { name: 'إلغاء' }).click();
  expect(calls.some((c) => c.action === 'admin.capstone-review')).toBe(false);
});

test('مُعادة: سبب الإعادة ومن أعادها، والمتاح التذكير', async ({ page }) => {
  const { panel } = await open(page, 'returned');
  await expect(page.getByTestId('cps-next')).toContainText('عند المشارك');
  await expect(panel).toContainText('أعادتها الإدارة');
  await expect(panel).toContainText('سبب الإعادة: أكمل سجل المخاطر');
  await expect(panel.getByRole('button', { name: 'ذكّر المشارك' })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'اعتمد البطاقة' })).toHaveCount(0);
});

test('معتمدة: «اعتمدتها الإدارة» ونهائية بلا تراجع', async ({ page }) => {
  const { panel } = await open(page, 'approved');
  await expect(panel).toContainText('اعتمدتها الإدارة');
  await expect(panel).toContainText('لا تراجع عن القبول ولا عن الاعتماد');
  await expect(panel).not.toContainText('ينتظر الفعل من');
  await expect(panel.getByRole('button', { name: 'ذكّر المشارك' })).toHaveCount(0);
});
