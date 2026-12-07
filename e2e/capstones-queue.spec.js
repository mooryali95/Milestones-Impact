// المرحلة 2 من صفحة المبادرات: طابور صفحة المبادرة. سياق القائمة في الرابط (الفلاتر وحدها)، «N من M» من الطابور الكامل
// على الخادم (admin.capstones بـids:1)، وJ/K، و«اعتمد وانتقل للتالي»، وتبويب جديد يبني الطابور من الرابط، وشريط الخروج من القائمة.
// الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const ADMIN = 'http://localhost:4303/';
const IDS = Array.from({ length: 12 }, (_, i) => `p${String(i + 1).padStart(2, '0')}`);
const row = (id) => ({ participant_id: id, full_name: `قائد ${id}`, initiative: `مبادرة ${id}`, status: 'submitted', initiative_stage: 'submitted', organization: 'جهة التجربة' });
const doc = { meta: { initiative: 'مبادرة', participant: { name: 'قائد' }, org: { name: 'جهة التجربة' }, scope_title: 'مشروع', track: { title: 'مسار' } }, sections: [], tracking: null };
const detail = (status) => ({ success: true, doc, readiness: 60, checks: [], leader: null, max_revisions: 1, priority: null, qr_state: null, sections: [], return_kind: 'counted', sponsor_email: null, changes: null,
  rubric: [{ key: 'r1', title: 'وضوح المشكلة', anchors: ['ضعيف', 'مقبول', 'جيد', 'ممتاز'] }], capstone: { status, revisions: 0, score: status === 'approved' ? 80 : null },
  decision_state: { stage: status, waiting_on: status === 'submitted' ? 'reviewer' : 'none', since: '2026-11-25T08:00:00Z', line: status === 'submitted' ? 'بانتظار القرار' : 'اعتُمدت', final: status === 'approved', decided_by: null, decided_at: null, card: null } });

async function boot(page, { hash = null, live = IDS } = {}) {
  const calls = [];
  const state = { live: [...live] };
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    let reply = { success: true };
    if (b.action === 'admin.orgs') reply = { success: true, orgs: [], unassigned: {} };
    else if (b.action === 'admin.capstones') {
      const per = b.per || 50, page = b.page || 1;
      const rows = state.live.slice((page - 1) * per, page * per).map(row);
      reply = { success: true, rows, capstones: rows, total: state.live.length, page, per, pages: Math.ceil(state.live.length / per), counts: { stages: { submitted: state.live.length }, flags: {} }, facets: {}, ...(b.ids ? { ids: state.live, ids_truncated: false } : {}) };
    } else if (b.action === 'admin.capstone') reply = detail(state.live.includes(b.participant_id) ? 'submitted' : 'approved');
    else if (b.action === 'admin.capstone-review') { state.live = state.live.filter((x) => x !== b.participant_id); reply = detail('approved'); }
    await route.fulfill({ json: reply });
  });
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.evaluate((h) => { location.hash = h; }, hash || '#/leaders/capstones?view=submitted');
  return { calls, state };
}
const at = (page) => page.getByTestId('qnav-at');
// زر التأكيد بفعل القرار نفسه (مكوّن القرار الواحد، المرحلة 3): «قيّم واعتمد» لا «تأكيد» عام
const ok = (page) => page.getByRole('alertdialog').getByRole('button', { name: /^(تأكيد|نعم|متابعة|موافق|قيّم)/ });

test('من القائمة: «3 من 12» وسياقها في الرابط، وJ/K تتنقل، والطابور يُجلب مرة', async ({ page }) => {
  const { calls } = await boot(page);
  await page.locator('tr[data-row="p03"]').click();
  await expect(at(page)).toContainText('3 من 12');
  await expect.poll(() => page.url()).toContain('#/leaders/capstones/p03?ctx=');
  await expect.poll(() => decodeURIComponent(page.url())).toContain('view=submitted');
  await page.keyboard.press('j');
  await expect(at(page)).toContainText('4 من 12');
  await expect.poll(() => page.url()).toContain('/p04?ctx=');
  await page.keyboard.press('k');
  await expect(at(page)).toContainText('3 من 12');
  await expect.poll(() => calls.filter((c) => c.action === 'admin.capstones' && c.ids).length).toBe(1);
  await page.getByRole('button', { name: '→ القائمة' }).click();
  await expect(page.locator('tr[data-row="p03"]')).toBeVisible();
});

test('تبويب جديد برابط مشارك: يبني الطابور من سياق الرابط فيظهر «3 من 12»', async ({ page }) => {
  const { calls } = await boot(page, { hash: '#/leaders/capstones/p03?ctx=view%3Dsubmitted' });
  await expect(at(page)).toContainText('3 من 12');
  expect(calls.find((c) => c.action === 'admin.capstones' && c.ids)).toMatchObject({ stage: 'submitted', per: 1, ids: 1 });
});

test('اعتمد وانتقل للتالي: القرار بتأكيده ثم تُفتح التالية والطابور يُعاد جلبه', async ({ page }) => {
  const { calls } = await boot(page, { hash: '#/leaders/capstones/p03?ctx=view%3Dsubmitted' });
  await expect(at(page)).toContainText('3 من 12');
  await page.getByTestId('decision-accept').click();
  await page.getByRole('radio', { name: /جيد/ }).click();
  await page.getByTestId('accept-next').click();
  await ok(page).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.capstone-review')).toMatchObject({ participant_id: 'p03', decision: 'accept' });
  await expect(page).toHaveURL(/\/p04\?ctx=/);
  // p03 خرجت من «المقدَّمة»: p04 الآن الثالثة من 11
  await expect(at(page)).toContainText('3 من 11');
});

test('قرار أخرجها من القائمة: الشريط بالتالية والعودة', async ({ page }) => {
  await boot(page, { hash: '#/leaders/capstones/p05?ctx=view%3Dsubmitted' });
  await expect(at(page)).toContainText('5 من 12');
  await page.getByTestId('decision-accept').click();
  await page.getByRole('radio', { name: /جيد/ }).click();
  await page.getByRole('button', { name: 'قيّم واعتمد', exact: true }).click();
  await ok(page).click();
  const left = page.getByTestId('cap-left');
  await expect(left).toContainText('هذه المبادرة لم تعد ضمن القائمة التي فُتحت منها بعد القرار');
  await left.getByRole('button', { name: 'التالية في القائمة' }).click();
  await expect(page).toHaveURL(/\/p06\?ctx=/);
  await expect(at(page)).toContainText('5 من 11');
});

test('من خارج أي قائمة: رسالة واضحة لا إخفاء صامت، ولا جلب للطابور', async ({ page }) => {
  const { calls } = await boot(page, { hash: '#/leaders/capstones/p03' });
  await expect(page.getByTestId('qnav-outside')).toContainText('فُتحت المبادرة من خارج قائمة');
  expect(calls.some((c) => c.action === 'admin.capstones' && c.ids)).toBe(false);
});
