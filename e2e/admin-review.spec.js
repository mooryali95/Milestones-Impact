// شاشة المراجعة: طابور نوع واحد من «ينتظرني»، وقرار واحد في الشريط يبقى عشر ثوانٍ قابلًا للتراجع. الخلفية مُحاكاة
import { test, expect } from '@playwright/test';
import { guardDesign } from './support/design-guard.js';

guardDesign(test);
const BASE = 'http://localhost:4303/';
const item = (kind, kind_ar, id, title, sub, tab, days, x = {}) => ({ kind, kind_ar, id, title, sub, at: '2026-12-10', days, late: days > 7, to: { tab, id: String(id).split(':')[0] }, ...x });
const REQ = [
  item('requirement', 'متطلب للمراجعة', 'p1:r1', 'سارة الأحمد', 'خطة التطوير', 'participants', 12),
  item('requirement', 'متطلب للمراجعة', 'p2:r1', 'عمر علي', 'خطة التطوير', 'participants', 3),
];
const row = (pid, x = {}) => ({ participant_id: pid, requirement_id: 'r1', evidence_path: null, answers: null, note: null, stage_requirements: { kind: 'check', title_ar: 'خطة التطوير' }, ...x });
const CARD = item('model_gate', 'بطاقة مبادرة', 's1', 'خالد المطيري', 'بطاقة المبادرة', 'handbook', 2);
const submission = { id: 's1', status: 'submitted', participants: { full_name: 'خالد المطيري', organization_name: 'أكاديمية الأثر' }, answers: { problem: 'لا تصل المبادرات الشبابية إلى جهات التمويل في وقتها.' },
  learning_models: { key: 'card', title_ar: 'بطاقة المبادرة', fields: [{ key: 'problem', label: 'المشكلة', type: 'textarea' }, { key: 'who', label: 'المستفيد', type: 'text' }] } };

async function setup(page, items, extra = {}, { hash = '#/leaders/review?kind=requirement', role = 'admin' } = {}) {
  const sent = [], queues = [], state = { items };
  const box = () => ({ success: true, total: state.items.length, late: 0, skipped: [], by_tab: {}, items: state.items, counts: state.items.reduce((c, i) => ({ ...c, [i.kind]: (c[i.kind] || 0) + 1 }), {}) });
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const x = extra[b.action];
    const reply = typeof x === 'function' ? x(b, state) : x;
    if (/review$|card-action|review-submission|expert-set-status/.test(b.action)) { const { token: _t, idem: _i, queue, ...body } = b; queues.push(queue && { kind: queue.kind, id: queue.id }); sent.push(body); }
    await route.fulfill({ json: reply ?? { 'admin.inbox': box(), 'admin.reviews': { success: true, submitted: [row('p1'), row('p2')] }, 'admin.review': { success: true }, 'admin.submission': { success: true, submission },
      'admin.overview': { success: true, total: 0, by_status: {}, matrix: { milestone: {}, impact: {}, leadership: {} } }, 'admin.participants': { success: true, participants: [] }, 'admin.orgs': { success: true, orgs: [] } }[b.action] ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(BASE);
  await page.evaluate((r) => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: r }, ts: Date.now() })); localStorage.clear(); }, role);
  await page.goto(BASE + hash);
  await page.reload();
  return { sent, state, queues };
}
const h2 = (page) => page.locator('.rvw-item h2').first();
const who = (page) => page.locator('.rvw-who');

test('الاعتماد ينقل إلى التالي فورًا، والتراجع يعيد البند ولا يرسل شيئًا', async ({ page }) => {
  const { sent } = await setup(page, REQ);
  await expect(who(page)).toContainText('سارة الأحمد');
  await expect(page.getByTestId('review-left')).toContainText('2');
  await page.getByRole('button', { name: 'اعتمد', exact: true }).click();
  await expect(who(page)).toContainText('عمر علي');
  await expect(page.getByTestId('review-left')).toContainText('1');
  await expect(page.getByTestId('undo-toast')).toContainText('اعتُمد المتطلب: سارة الأحمد');
  await page.getByTestId('undo-btn').click();
  await expect(who(page)).toContainText('سارة الأحمد');
  await expect(page.getByTestId('undo-toast')).toHaveCount(0);
  expect(sent).toEqual([]);
});

test('القرار الثاني يرسل الأول، ثم تنتهي القائمة', async ({ page }) => {
  const { sent } = await setup(page, REQ);
  await page.getByRole('button', { name: 'اعتمد', exact: true }).click();
  await expect(who(page)).toContainText('عمر علي');
  await page.getByRole('button', { name: 'اعتمد', exact: true }).click();
  await expect.poll(() => sent.length).toBe(1);
  await page.getByTestId('undo-now').click();
  await expect.poll(() => sent).toEqual([{ action: 'admin.review', participant_id: 'p1', requirement_id: 'r1', status: 'done' }, { action: 'admin.review', participant_id: 'p2', requirement_id: 'r1', status: 'done' }]);
  await expect(page.getByRole('heading', { name: 'انتهت القائمة' })).toBeVisible();
});

test('الإعادة تحتاج ملاحظة، والمتعذر يعود باسم صاحبه وما كُتب فيه', async ({ page }) => {
  const { sent } = await setup(page, REQ, { 'admin.review': { success: false, message: 'تعذّر الحفظ' } });
  await page.getByRole('button', { name: 'أعد بملاحظة' }).click();
  await page.getByRole('button', { name: 'أرسل الإعادة' }).click();
  await expect(page.locator('.rvw-err')).toBeVisible();
  await page.getByLabel(/ما الذي يصححه المشارك/).fill('أضف موعدًا لكل خطوة');
  await page.getByRole('button', { name: 'أرسل الإعادة' }).click();
  await expect(who(page)).toContainText('عمر علي');
  await page.getByTestId('undo-now').click();
  await expect(page.getByRole('alert')).toContainText('لم يُحفظ قرار سارة الأحمد: تعذّر الحفظ');
  expect(sent[0]).toEqual({ action: 'admin.review', participant_id: 'p1', requirement_id: 'r1', status: 'returned', note: 'أضف موعدًا لكل خطوة' });
  await page.getByRole('button', { name: 'ارجع إليه' }).click();
  await page.getByRole('button', { name: 'أعد بملاحظة' }).click();
  await expect(page.getByLabel(/ما الذي يصححه المشارك/)).toHaveValue('أضف موعدًا لكل خطوة');
});

test('قرره غيرك أثناء مهلة التراجع: يُرسل القرار ببند الصندوق ليرفضه الخادم، والرفض يسمّي صاحبه', async ({ page }) => {
  const { queues } = await setup(page, REQ, { 'admin.review': (b, state) => { state.items = [REQ[1]]; return { success: false, code: 'decided', message: 'قُرّر فيه من مكان آخر، فلم يُحفظ قرارك' }; } });
  await page.getByRole('button', { name: 'اعتمد', exact: true }).click();
  await page.getByTestId('undo-now').click();
  await expect(page.getByRole('alert')).toContainText('لم يُحفظ قرار سارة الأحمد: قُرّر فيه من مكان آخر');
  expect(queues).toEqual([{ kind: 'requirement', id: 'p1:r1' }]);
  // لم يعد له بند يُرجع إليه، فلا يفتح الزر شخصًا آخر
  await page.getByRole('button', { name: 'حسنًا' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(who(page)).toContainText('عمر علي');
});

test('إعادة الدخول من نافذة أخرى والقرار في مهلته: الشاشة وشريط التراجع باقيان', async ({ page }) => {
  await setup(page, REQ);
  await page.getByRole('button', { name: 'اعتمد', exact: true }).click();
  await expect(page.getByTestId('undo-toast')).toBeVisible();
  const again = page.waitForResponse((r) => /admin\.inbox/.test(r.request().postData() || ''));
  await page.evaluate(() => {
    const old = sessionStorage.getItem('mi_admin_v3') || localStorage.getItem('mi_admin_v3'), d = JSON.parse(old);
    const next = JSON.stringify({ ...d, token: 't2', ts: Date.now() });
    window.dispatchEvent(new StorageEvent('storage', { key: 'mi_admin_v3', oldValue: old, newValue: next }));
  });
  await again;
  await expect(page.getByTestId('undo-btn')).toBeVisible();
  await expect(who(page)).toContainText('عمر علي');
});

test('خرج البند المفتوح من الصندوق وأنت تقرؤه: لا يحل محله شخص آخر تحت الأزرار نفسها', async ({ page }) => {
  const { state } = await setup(page, REQ);
  await expect(who(page)).toContainText('سارة الأحمد');
  state.items = [REQ[1]];
  const fresh = page.waitForResponse((r) => /admin\.inbox/.test(r.request().postData() || ''));
  await page.evaluate(() => window.dispatchEvent(new Event('mi:pending')));
  await fresh;
  await expect(page.locator('.rvw-queue li')).toHaveCount(2);
  await expect(who(page)).toContainText('سارة الأحمد');
});

test('ما كُتب يبقى حين يُفتح الملف الكامل ثم يُرجع، وسبب قرار لا ينتقل إلى قرار آخر', async ({ page }) => {
  await setup(page, [CARD], {}, { hash: '#/leaders/review?kind=model_gate&item=s1' });
  await page.getByRole('button', { name: 'اعتمد البطاقة' }).click();
  await page.getByLabel(/سبب القرار/).fill('سبب يخص السجل');
  await page.getByRole('button', { name: 'الصفحة الكاملة' }).click();
  await expect(page).toHaveURL(/#\/leaders\/handbook/);
  await page.goBack();
  await expect(page.getByLabel(/سبب القرار/)).toHaveValue('سبب يخص السجل');
  await page.getByRole('button', { name: 'إلغاء' }).click();
  await page.getByRole('button', { name: 'أعد بملاحظة' }).click();
  await expect(page.getByLabel(/ينقص البطاقة/)).toHaveValue('');
});

test('الدليل يُفتح قبل الاعتماد، ولا يُطلب رابطه إلا بنقرة', async ({ page }) => {
  const opened = [];
  await setup(page, REQ.slice(0, 1), { 'admin.reviews': { success: true, submitted: [row('p1', { evidence_path: 'p1/plan.pdf', stage_requirements: { kind: 'file' } })] },
    'admin.evidence-url': (b) => { opened.push(b.path); return { success: true, url: 'about:blank' }; } });
  await expect(page.getByRole('button', { name: 'افتح الدليل' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'اعتمد', exact: true })).toHaveCount(0);
  expect(opened).toEqual([]);
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'افتح الدليل' }).click();
  await (await popup).close();
  await expect(page.getByRole('button', { name: 'اعتمد', exact: true })).toBeVisible();
  expect(opened).toEqual(['p1/plan.pdf']);
});

test('بطاقة المبادرة: الاعتماد يطلب سببًا بحده، وجسمه جسم الفعل القائم', async ({ page }) => {
  const { sent } = await setup(page, [CARD], { 'admin.card-action': { success: true } }, { hash: '#/leaders/review?kind=model_gate&item=s1' });
  await expect(h2(page)).toHaveText('بطاقة المبادرة');
  await expect(page.getByText('لا تصل المبادرات الشبابية')).toBeVisible();
  await page.getByRole('button', { name: 'اعتمد البطاقة' }).click();
  await page.getByLabel(/سبب القرار/).fill('قصير');
  await page.getByRole('button', { name: 'اعتمد البطاقة' }).click();
  await expect(page.locator('.rvw-err')).toContainText('10 أحرف على الأقل');
  await page.getByLabel(/سبب القرار/).fill('المشكلة محددة والمستفيد واضح');
  await page.getByRole('button', { name: 'اعتمد البطاقة' }).click();
  await page.getByTestId('undo-now').click();
  await expect.poll(() => sent).toEqual([{ action: 'admin.card-action', id: 's1', card_action: 'approve', reason: 'المشكلة محددة والمستفيد واضح' }]);
});

test('من «القائمة الكاملة» إلى البند نفسه والعودة، وما قراره في ملف صاحبه يُفتح فيه', async ({ page }) => {
  await setup(page, [...REQ, item('attendance_check', 'حضور بانتظار التحقق', 'p9:r1', 'ليلى حسن', 'فاته اليوم', 'participants', 1)], {}, { hash: '#/leaders/waiting' });
  const list = page.locator('.wt-list');
  await list.getByRole('button', { name: 'ليلى حسن' }).click();
  await expect(page).toHaveURL(/#\/leaders\/participants\/p9/);
  await page.goBack();
  await list.getByRole('button', { name: 'عمر علي' }).click();
  await expect(page).toHaveURL(/#\/leaders\/review\?kind=requirement&item=p2%3Ar1&from=waiting$/);
  await expect(who(page)).toContainText('عمر علي');
  await expect(page.locator('.dash-header')).toBeHidden();
  await page.getByRole('button', { name: 'القائمة الكاملة', exact: true }).click();
  await expect(page).toHaveURL(/#\/leaders\/waiting$/);
  await page.goBack();
  await expect(who(page)).toBeVisible();
});

test('سطر «التالي» ينقل إلى النوع التالي قبل أن تنتهي القائمة، ويمر بالأنواع كلها، والمتروك والقرار المعلّق وطريق العودة في مكانها', async ({ page }) => {
  const approval = item('approval', 'حساب بانتظار الاعتماد', 'p7', 'نورة السالم', '', 'participants', 1);
  const { sent } = await setup(page, [approval, ...REQ, CARD], {}, { hash: '#/leaders/review?kind=requirement&item=p1%3Ar1&from=waiting&list=view%3Dlate' });
  const next = page.locator('.rvw-next').first();
  await expect(next).toHaveText(/^التالي.*1$/);
  await expect(page.locator('.rvw-next')).toHaveCount(2);
  // قرار في مهلته ثم الانتقال: لا يضيع ولا يتكرر، والتراجع حاضر
  await page.getByRole('button', { name: 'اعتمد', exact: true }).click();
  await expect(who(page)).toContainText('عمر علي');
  await next.click();
  await expect(who(page)).toContainText('خالد المطيري');
  await expect(page).toHaveURL(/kind=model_gate&item=s1&from=waiting&list=view%3Dlate$/);
  await expect(page.getByTestId('undo-toast')).toContainText('سارة الأحمد');
  await next.click();
  await expect(h2(page)).toContainText('نورة السالم');
  await next.click();
  await expect(who(page)).toContainText('عمر علي');
  await page.getByTestId('undo-now').click();
  await expect.poll(() => sent.filter((x) => x.action === 'admin.review').length).toBe(1);
  await page.getByRole('button', { name: 'القائمة الكاملة', exact: true }).click();
  await expect(page).toHaveURL(/#\/leaders\/waiting\?view=late$/);
});

test('المراقب يقرأ ولا يقرر', async ({ page }) => {
  await setup(page, REQ, {}, { role: 'viewer' });
  await expect(page.getByText('عرض فقط')).toBeVisible();
  await expect(page.getByRole('button', { name: 'اعتمد', exact: true })).toHaveCount(0);
});
