// سلسلة ملاحظات الفصل (صفحة المبادرة، المرحلة 7، قرار المالك 2026-12-15): المدير يكتب ملاحظة، ويرد المشارك (من الخادم المحاكى)،
// فتظهر الردود تحت الملاحظة بكاتبها، ويعلّمها المدير «تمت» ثم يعيد فتحها، ويرد عليها رسالة جديدة. سطح المكتب والهاتف 390
import { test, expect } from '@playwright/test';
import { capTab } from './support/cap-tabs.js';

const ADMIN = 'http://localhost:4303/';
const T0 = '2026-12-01T10:00:00Z';
const docSections = [{ key: 'problem', title: 'المشكلة', fields: [{ key: 'what', label: 'ما المشكلة', type: 'text', value: 'طوابير طويلة' }] }];
function server() {
  const calls = [];
  const sec = { id: 'm-problem', sub_id: 's-problem', key: 'problem', title: 'المشكلة', icon: '◆', dimension: 'milestone', complete: true, missing: 0, status: 'submitted', updated_at: T0, chapter_note: true, threads_ready: true, thread: [] };
  const doc = { meta: { initiative: 'رقمنة خدمات المستفيدين', participant: { name: 'سارة' }, org: { name: 'جهة' }, scope_title: 'مشروع', track: { title: 'مسار' }, status: 'submitted' }, sections: docSections };
  const route = async (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'admin.capstone') return r.fulfill({ json: { success: true, doc, capstone: { status: 'draft', revisions: 0 }, readiness: 60, sections: [sec], checks: [], leader: null, max_revisions: 1, rubric: [] } });
    if (b.action === 'admin.review-submission') {
      sec.note = b.feedback; sec.reviewed_at = '2026-12-10T10:00:00Z'; sec.status = 'reviewed';
      const open = sec.thread.find((t) => t.status === 'open');
      const msg = { id: `n${calls.length}`, at: sec.reviewed_at, by: { kind: 'admin', label: 'فريق البرنامج', mine: true }, body: b.feedback };
      if (open) open.replies.push(msg); else sec.thread.push({ ...msg, status: 'open', replies: [] });
      // المشارك يرد بعد الملاحظة الأولى (capstone.chapter-reply في الخادم)
      if (sec.thread.length === 1 && !open) sec.thread[0].replies.push({ id: 'r1', at: '2026-12-11T10:00:00Z', by: { kind: 'participant', label: 'المشارك' }, body: 'أضفت المتأثرين' });
      return r.fulfill({ json: { success: true } });
    }
    if (b.action === 'admin.chapter-note-state') { const t = sec.thread.find((x) => x.id === b.note_id); t.status = b.state; return r.fulfill({ json: { success: true, status: b.state } }); }
    return r.fulfill({ json: { success: true, orgs: [], unassigned: {}, capstones: [] } });
  };
  return { calls, route, sec };
}
async function open(page, srv) {
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, srv.route);
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.evaluate(() => { location.hash = '#/leaders/capstones/p1'; });
  await expect(page.getByRole('heading', { name: 'رقمنة خدمات المستفيدين' })).toBeVisible();
  await capTab(page, 'الفصول');
}

for (const vp of [{ name: 'سطح المكتب', size: { width: 1280, height: 900 } }, { name: 'الهاتف 390', size: { width: 390, height: 844 } }]) {
  test(`${vp.name}: ملاحظة ثم رد المشارك ثم «تمت» وإعادة الفتح والرد`, async ({ page }) => {
    await page.setViewportSize(vp.size);
    const srv = server();
    await open(page, srv);
    const li = page.locator('.cps-secs li[data-chapter="problem"]');
    // الملاحظة الأولى من القارئ، وما بعدها من «الملاحظات» في سطر الفصل
    await li.getByTestId('chapter-read').click();
    const reader = page.getByTestId('chapter-reader');
    await reader.getByTestId('note-edit').click();
    await reader.locator('textarea').fill('وضّح من يتأثر بالمشكلة');
    await reader.getByTestId('note-save').click();
    await expect(reader.getByTestId('chapter-thread')).toContainText('وضّح من يتأثر بالمشكلة');
    await reader.getByTestId('reader-close').click();
    await li.getByTestId('chapter-notes').click();
    const thread = li.getByTestId('chapter-thread');
    await expect(thread).toContainText('وضّح من يتأثر بالمشكلة');
    await expect(thread.getByTestId('thread-reply-item')).toContainText('المشارك');
    await expect(thread.getByTestId('thread-reply-item')).toContainText('أضفت المتأثرين');
    await expect(thread.getByTestId('thread-status')).toHaveText(/مفتوحة/);
    await thread.getByTestId('thread-resolve').click();
    await expect.poll(() => srv.calls.find((c) => c.action === 'admin.chapter-note-state')).toMatchObject({ note_id: srv.sec.thread[0].id, state: 'resolved' });
    await expect(thread.getByTestId('thread-status')).toHaveText(/تمت/);
    await thread.getByTestId('thread-reopen').click();
    await expect(thread.getByTestId('thread-status')).toHaveText(/مفتوحة/);
    await li.getByTestId('thread-reply').click();
    await li.getByTestId('thread-reply-box').locator('textarea').fill('شكرًا، واضح الآن');
    await li.getByTestId('thread-send').click();
    await expect(thread.getByTestId('thread-reply-item')).toHaveCount(2);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });
}
