// حالات بطاقة «مبادرتي» بعرض الهاتف 390px (تصور 2026-12-02، المرحلة 2): الشارة والشريط والسطر من المصدر الواحد
// (capstoneStage)، وثلاث مراحل بلا راعٍ، ولا تمرير أفقي. الخلفية مُحاكاة، والحالة تُبنى بالدالة نفسها التي يستعملها الخادم
import { test, expect } from '@playwright/test';
import { capstoneStage } from '../supabase/functions/leaders-api/capstone-stage.js';
import { openRow } from './doc-rows.js';

const APP = 'http://localhost:4304/';
const sections = [{ id: 'm-charter', key: 'initiative-charter', title: 'بطاقة المبادرة', icon: '◆', dimension: 'milestone', complete: true, missing: 0, status: 'reviewed' }];
const me = {
  success: true,
  participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled' },
  profile: { full_name: 'سارة الأحمد', approved: true, level: 'intermediate', track: { title: 'مسار التنفيذ المؤثر' }, work_scope: 'project' },
  journey: [['profile', 'الملف الشخصي', 'admission', 'done'], ['assessment', 'تحديد المستوى', 'admission', 'done'], ['training', 'التدريب', 'qualification', 'active']]
    .map(([key, title_ar, phase, status]) => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 })), progress: 80, passkeys: 1, prompt_passkey: false,
};
const STATES = {
  draft: [{ status: 'draft' }, {}],
  submitted: [{ status: 'submitted' }, { canWithdraw: true }],
  returned: [{ status: 'returned' }, { finalUntil: '2027-01-30' }],
  resubmitting: [{ status: 'returned' }, { resubmission: { used: true, until: '2026-12-20' }, finalUntil: '2027-01-30' }],
  rated: [{ status: 'accepted', score: 52 }, { hold: 'resubmit', resubmitUntil: '2026-12-15' }],
  approved: [{ status: 'approved' }, {}],
  appeal: [{ status: 'accepted', score: 52 }, { hold: 'appeal_open', resubmitUntil: '2026-12-15', appealOpen: true }],
};
const docFor = ([row, ctx]) => ({
  success: true, initiative: 'رقمنة خدمات المستفيدين', scope: 'project', scope_title: 'مشروع', track: { title: 'مسار التنفيذ المؤثر', priority: 'milestone' },
  sponsor_endorsement: false, sections, checks: [], readiness: 90, ready_min: 80, card: { state: 'approved', ok: true, sla: 'يومي عمل' }, can_submit: row.status === 'draft', blocker: null,
  tasks: { required: [], improve: [], deferred: [] }, rubric: [], resubmit_until: ctx.finalUntil || null,
  capstone: { status: row.status, status_title: 'x', summary: '', revisions: 0, max_revisions: 1, review: row.status === 'returned' ? { note: 'وضّح المنافع', notes: {}, by: 'advisor' } : { by: 'advisor' }, stage: capstoneStage(row, ctx) },
});

for (const [name, st] of Object.entries(STATES)) {
  test(`حالة «${name}» بعرض 390px: الشارة والمراحل الثلاث بلا تمرير أفقي`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const d = docFor(st);
    await page.route(/functions\/v1\/leaders-api/, (r) => {
      const b = JSON.parse(r.request().postData() || '{}');
      const json = b.action === 'me' ? me : b.action === 'capstone.get' ? d : b.action === 'certificate' ? { success: true, certificate: null } : b.action === 'tracking.get' ? { success: false, message: 'لا متابعة بعد' } : { success: true };
      return r.fulfill({ json });
    });
    await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-states-00000000000000000000'); });
    await page.goto(APP);
    await page.getByRole('button', { name: 'مبادرتي' }).first().click();
    await expect(page.getByRole('heading', { name: 'رقمنة خدمات المستفيدين' })).toBeVisible();
    const stage = d.capstone.stage;
    const chip = page.getByTestId('cp-stage');
    await expect(chip).toHaveText(stage.label);
    await expect(chip).toHaveAttribute('aria-label', `حالة الوثيقة: ${stage.label}`);
    await expect(page.locator('.cp-flow li')).toHaveCount(3);
    await expect(page.locator('.cp-flow')).not.toContainText('تأييد الراعي');
    if (!stage.done && !stage.reviewDone) await expect(page.locator('.cp-flow li[aria-current="step"]')).toHaveCount(1);
    // التحميل في كل الحالات بنص حاله: زر الصفحة بعد الاعتماد، وقبله أول سطر في «المزيد»
    if (!stage.done) await openRow(page, 'more');
    await expect(page.getByTestId('cp-download')).toHaveText(stage.download);
    await page.getByTestId('cp-download').scrollIntoViewIfNeeded();
    await expect(page.getByTestId('cp-download')).toBeInViewport();
    if (name === 'appeal') await expect(page.getByTestId('cp-appeal-chip')).toHaveText('تظلم قيد النظر');
    if (name === 'resubmitting') {
      await expect(page.getByRole('heading', { name: 'فتحت وثيقتك لتحسينها' })).toBeVisible();
      await expect(page.getByTestId('self-resubmit')).toContainText('ملاحظات التقييم السابق للاسترشاد');
      await expect(page.getByText('أعاد المستشار الوثيقة إليك')).toHaveCount(0);
    }
    if (name === 'rated') await expect(page.getByTestId('accepted-held')).toContainText('لك إعادة التقديم');
    if (name === 'appeal') await expect(page.getByTestId('accepted-held')).toHaveText(/ تُعتمد بعد قرار التظلّم\.$/);
    if (name === 'returned') await expect(page.getByTestId('resubmit-until')).toHaveCount(1);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await page.screenshot({ path: test.info().outputPath(`capstone-${name}-390.png`) });
  });
}

// المرحلة 5: نتيجة التحميل قرب زره في الرأس، ومنطقة إعلان واحدة، وزر التقديم قبل اكتمال الشروط لا يبدو نشطًا
test('التحميل: الخطأ ظاهر قرب الزر بعرض 390px، وإعلان واحد، وزر التقديم غير المتاح بمظهره', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const d = { ...docFor(STATES.draft), can_submit: false, blocker: 'فصول لم تكتمل' };
  await page.route(/functions\/v1\/leaders-api/, (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    const json = b.action === 'me' ? me : b.action === 'capstone.get' ? d : b.action === 'capstone.doc' ? { success: false, message: 'تعذّر تجهيز الوثيقة الآن' } : b.action === 'certificate' ? { success: true, certificate: null } : { success: true };
    return r.fulfill({ json });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-states-00000000000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await openRow(page, 'more');
  await page.getByTestId('cp-download').click();
  await expect(page.getByTestId('download-err')).toHaveText('تعذّر تجهيز الوثيقة الآن');
  await expect(page.getByTestId('download-err')).toBeInViewport();
  await expect(page.locator('button[aria-live]')).toHaveCount(0);
  await expect(page.getByTestId('cp-download-status')).toHaveCount(1);
  const submit = page.getByRole('button', { name: 'قدّم الوثيقة إلى المستشار' });
  await expect(submit).toHaveAttribute('aria-disabled', 'true');
  await expect(submit).not.toHaveClass(/gold/);
});
