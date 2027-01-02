// لوحة الإدارة الجديدة: الروابط، وما ينتظر القرار، وحماية التعديل. الخلفية مُحاكاة.
import { goSection } from './support/la-nav.js';
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const people = [{ id: 'p1', full_name: 'سارة الأحمد', email: 's@x.com', status: 'pending_approval', placements: [], created_at: '2026-10-01' }];
const person = { success: true, participant: { ...people[0] }, progress: 0, history: [], profile: { dimensions: [] }, assessments: [], journey: [], points: { total: 0, rank: { title: 'مستكشف' } }, book: [], models: [] };
const ch = { id: 'h1', dimension: 'milestone', sort: 1, title_ar: 'المعلم', min_level: 'beginner', body_md: 'نص', quiz_md: '' };
const catalog = { success: true, journey_stages: [], stage_requirements: [], instruments: [], locked_instruments: [], questions: [], grid_cells: [], level_rules: [], tracks: [], track_stats: {}, handbook_modules: [ch], learning_models: [], book_stats: {} };

const INBOX = { success: true, total: 3, late: 0, skipped: [], counts: { approval: 1, model: 2 }, by_tab: { participants: { n: 1, late: 0 }, handbook: { n: 2, late: 0 } }, items: [] };
async function setup(page, hash = '', inbox = INBOX, extra = {}) {
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [{ id: 'c1', status: 'new' }, { id: 'c2', status: 'read' }, { id: 'c3', status: 'replied' }] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: {} }, 'admin.participants': { success: true, participants: people },
      'admin.participant': person, 'admin.catalog': catalog,
      'admin.overview': { success: true, total: 1, by_status: {}, pending_reviews: 0, matrix: { milestone: { beginner: 0, intermediate: 0, advanced: 0 }, impact: { beginner: 0, intermediate: 0, advanced: 0 }, leadership: { beginner: 0, intermediate: 0, advanced: 0 } } },
      'admin.reviews': { success: true, pending_approval: [{ id: 'p1', full_name: 'سارة الأحمد' }], submitted: [] },
      // «العدّ الواحد»: عدّادات التبويبات من الصندوق نفسه (by_tab)، لا من admin.reviews وadmin.submissions
      'admin.inbox': inbox,
      'admin.submissions': { success: true, submissions: [{ id: 's1' }, { id: 's2' }] },
    };
    const x = extra[b.action];
    await route.fulfill({ json: (typeof x === 'function' ? x(b) : x) ?? (typeof inbox === 'function' && b.action === 'admin.inbox' ? inbox() : replies[b.action]) ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(BASE);
  await page.evaluate(() => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })); localStorage.clear(); });
  await page.goto(BASE + hash);
  await page.reload();
  // اللوحة تكتب سياقها في العنوان بعد أول رسم؛ الانتقال قبل ذلك يسابقها فيضيع العنوان المطلوب
  await page.waitForFunction(() => window.location.hash.length > 2);
}

// عدد ما ينتظر في القسم رابط بجوار اسمه في العمود، ومن الرئيسية وهي مفتوحة يبقى مسموعًا في بندها وحده (الرقم الكبير في الصفحة)
const countOf = (page, name) => page.locator('.side-menu .side-row').filter({ has: page.getByRole('button', { name }) }).locator('.side-n');
const home = (page) => page.locator('.side-menu').getByRole('button', { name: /^الرئيسية/ });

test('لكل شاشة رابط: التحديث يبقيك فيها، وزر الرجوع يعيد السابقة', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: /تطبيق القادة/ }).click();
  await goSection(page, 'المشاركون');
  await page.getByText('سارة الأحمد').first().click();
  await expect(page).toHaveURL(/#\/leaders\/participants\/p1$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'سارة الأحمد' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/#\/leaders\/participants$/);
  await expect(page.locator('.data-table tbody tr')).toHaveCount(1);
});

test('رابط مباشر إلى تبويب يفتحه من أول تحميل', async ({ page }) => {
  await setup(page, '#/leaders/handbook');
  await expect(page.getByRole('heading', { name: 'تحرير الكتاب والاختبارات' })).toBeVisible();
});

test('أعداد ما ينتظر القرار على السياقات والتبويبات', async ({ page }) => {
  await setup(page);
  // ما لم يُرد عليه ينتظر، جديدًا كان أو مقروءًا، وما رُد عليه خارج العدّ
  await expect(page.getByRole('button', { name: /طلبات التواصل/ }).locator('.ctx-badge')).toHaveText('2');
  await expect(home(page)).toContainText('3 بانتظارك');
  await expect(countOf(page, /^الرئيسية/)).toHaveCount(0);
  await page.getByRole('button', { name: /تطبيق القادة/ }).click();
  const tabs = page.getByRole('navigation', { name: 'أقسام تطبيق القادة' });
  await expect(countOf(page, /^المشاركون/)).toHaveText('1');
  await expect(countOf(page, /^المشاركون/)).toHaveAttribute('href', '#/leaders/waiting?tab=participants');
  // «تحرير الكتاب والاختبارات» في «كل الأقسام»: عدّاده على زرها، وحين تُفتح ينتقل إلى القسم
  const more = tabs.getByRole('button', { name: /^كل الأقسام/ });
  await expect(more.locator('.la-badge')).toHaveText('2');
  await more.click();
  await expect(more.locator('.la-badge')).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'كل الأقسام' }).getByRole('link', { name: /«تحرير الكتاب والاختبارات»/ })).toHaveText('2');
  await tabs.getByRole('button', { name: 'الرئيسية' }).click();
  await expect(page.locator('.home-att li[data-key="contacts"]')).toBeVisible();
});

test('العدّاد يحمرّ حين يتأخر بند عن مهلته، و«99+» فوق التسعة والتسعين، والمتعذر لا يُظهر صفرًا', async ({ page }) => {
  const calls = [];
  page.on('request', (r) => { if (/leaders-api/.test(r.url())) calls.push(JSON.parse(r.postData() || '{}').action); });
  await setup(page, '#/leaders/overview', {
    success: true, total: 132, late: 2, skipped: ['erasure'], counts: { approval: 5, model: 120, sponsor: 7 },
    by_tab: { participants: { n: 5, late: 2 }, handbook: { n: 120, late: 0 }, orgs: { n: 7, late: 0 } }, items: [],
  });
  const tabs = page.getByRole('navigation', { name: 'أقسام تطبيق القادة' });
  // طلب الحذف متعذر: تبويب المشاركين بلا عدّاد بدل رقم ناقص، والمجموع معلَّم بأنه قد يزيد
  // «تحرير الكتاب والاختبارات» في «كل الأقسام»: عدّاده على زرها
  await expect(tabs.getByRole('button', { name: /^كل الأقسام/ }).locator('.la-badge')).toHaveText('99+');
  // طلبات الرعاية عدّادها على «الجهات» (badge في INBOX_KINDS)، في العمل اليومي
  await expect(countOf(page, /^الجهات/)).toHaveText('7');
  await expect(countOf(page, /^المشاركون/)).toHaveCount(0);
  await expect(home(page)).toContainText('127 أو أكثر بانتظارك');
  // طلب واحد لـ admin.inbox يرسم الصندوق والعدّادات معًا، ولا طلب لمصادر العدّ القديمة
  await expect(page.locator('.home-stage h2')).toBeVisible();
  await expect.poll(() => calls.filter((a) => a === 'admin.inbox').length).toBe(1);
  await expect.poll(() => calls.filter((a) => a === 'admin.submissions' || a === 'admin.capstones').length).toBe(0);
});

test('عدّاد أحمر بوصف مسموع لما تأخر عن مهلته', async ({ page }) => {
  await setup(page, '#/leaders/overview', {
    success: true, total: 5, late: 2, skipped: [], counts: { approval: 5 }, by_tab: { participants: { n: 5, late: 2 } }, items: [],
  });
  const b = countOf(page, /^المشاركون/);
  await expect(b).toHaveText('5');
  await expect(b).toHaveClass(/late/);
  await expect(b).toHaveAttribute('aria-label', 'اعرض ما ينتظر في «المشاركون»: 5 بانتظارك، منها 2 متأخر');
  await expect(home(page)).toContainText('5 بانتظارك، منها 2 متأخر');
});

test('قرار في نوع من الصندوق يحدّث عدّاده فورًا', async ({ page }) => {
  // طلب رعاية ينتظر: عدّاد «الجهات» 1. بعد القرار يرد الصندوق بلا شيء، فيختفي العدّاد بلا انتظار الدقيقتين
  let decided = false;
  const inboxCalls = [];
  const req = { id: 'r1', participant_id: 'p1', kind: 'name', status: 'pending', typed_name: 'جهة', suggestions: [{ id: 'o1', name: 'جهة', score: 0.9 }], participants: { full_name: 'سارة الأحمد', email: 's@x.com' }, created_at: '2026-11-10T10:00:00Z' };
  await setup(page, '#/leaders/payments', () => {
    inboxCalls.push(decided);
    return decided ? { success: true, total: 0, late: 0, skipped: [], counts: {}, by_tab: {}, items: [] }
      : { success: true, total: 1, late: 0, skipped: [], counts: { sponsor: 1 }, by_tab: { orgs: { n: 1, late: 0 } }, items: [] };
  }, {
    'admin.payments': { success: true, settings: {}, configured: true, payments: [], entitlements: [], daily: [], sponsors: [], health: {}, kpis: {} },
    'admin.sponsor-requests': () => ({ success: true, requests: [{ ...req, status: decided ? 'approved' : 'pending' }], orgs: [{ id: 'o1', name: 'جهة' }] }),
    'admin.sponsor-decide': () => { decided = true; return { success: true }; },
  });
  const tabs = page.getByRole('navigation', { name: 'أقسام تطبيق القادة' });
  const pay = countOf(page, /^الجهات/);
  await expect(pay).toHaveText('1');
  await page.getByRole('button', { name: 'طلبات الرعاية' }).click();
  await page.getByRole('button', { name: 'اربط وأعفِ' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'اربطه وأعفه' }).click();
  await expect.poll(() => inboxCalls.includes(true)).toBe(true);
  await expect(pay).toHaveCount(0);
  await expect(countOf(page, /^الرئيسية/)).toHaveCount(0);
});

test('«كل الأقسام» المطوية: نوع متعذر فيها يجعل عددها ناقصًا («+»)، واسم زرها يحمل الوصف المسموع', async ({ page }) => {
  await setup(page, '#/leaders/payments', {
    success: true, total: 5, late: 1, skipped: ['f360'], counts: { model_gate: 3, coaching_confirm: 2 },
    by_tab: { handbook: { n: 3, late: 1 }, activities: { n: 2, late: 0 } }, items: [],
  });
  const nav = page.getByRole('navigation', { name: 'أقسام تطبيق القادة' });
  const more = nav.getByRole('button', { name: /^كل الأقسام/ });
  // العمل اليومي ظاهر بعدّاده، فلا يدخل في عددها
  await expect(more.locator('.la-badge')).toHaveText('3+');
  await expect(more.locator('.la-badge')).toHaveClass(/late/);
  await expect(more).toHaveAttribute('aria-label', 'كل الأقسام، 3 أو أكثر بانتظارك، منها 1 متأخر');
  await expect(countOf(page, /^الحضور والجلسات/)).toHaveText('2');
});

test('المحرر يحمي التعديل: تأكيد قبل الإغلاق، ومسودة تُستعاد', async ({ page }) => {
  await setup(page, '#/leaders/handbook');
  await page.getByRole('button', { name: /^المعلم/ }).click();
  const ed = page.getByRole('dialog', { name: 'تحرير الباب: المعلم' });
  await ed.getByLabel('محتوى الباب').fill('نص معدّل لم يُحفظ');
  await page.waitForTimeout(800);
  await ed.getByRole('button', { name: 'إغلاق' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('تعديلات لم تُحفظ');
  await page.getByRole('alertdialog').getByRole('button', { name: 'إغلاق دون حفظ' }).click();
  await expect(ed).toBeHidden();
  await page.getByRole('button', { name: /^المعلم/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'استعادة المسودة' }).click();
  await expect(page.getByLabel('محتوى الباب')).toHaveValue('نص معدّل لم يُحفظ');
});

test('البحث الشامل: Ctrl+K، والأسهم وEnter تفتح النتيجة', async ({ page }) => {
  await setup(page);
  await expect(page.getByRole('button', { name: /^ابحث/ })).toBeVisible();   // الإطار حاضر قبل الاختصار
  await page.keyboard.press('Control+k');
  const box = page.getByRole('combobox', { name: 'البحث الشامل' });
  await box.fill('ساره');
  await expect(page.getByRole('option', { name: /سارة الأحمد/ })).toBeVisible();
  await box.press('Enter');
  await expect(page).toHaveURL(/#\/leaders\/participants\/p1$/);
  await page.getByRole('button', { name: /^ابحث/ }).click();
  await page.getByRole('combobox', { name: 'البحث الشامل' }).fill('كتاب');
  await page.getByRole('combobox', { name: 'البحث الشامل' }).press('Enter');
  await expect(page).toHaveURL(/#\/leaders\/handbook$/);
});

// طابور المتطلبات المحذوف انتقل إلى «القائمة الكاملة» (تصور تبويبات الإدارة 2026-11-24): خانة لكل بند متطلب واعتماد جماعي بتأكيد
const reqItem = (pid, name) => ({ kind: 'requirement', kind_ar: 'متطلب للمراجعة', id: `${pid}:r1`, title: name, sub: 'خطة التطوير', at: '2026-10-20', days: 3, late: false, to: { tab: 'participants', id: pid } });
const REQ_INBOX = { success: true, total: 3, late: 0, skipped: [], counts: { requirement: 2, approval: 1 }, by_tab: { participants: { n: 3, late: 0 } },
  items: [reqItem('p1', 'سارة الأحمد'), reqItem('p2', 'عمر علي'), { kind: 'approval', kind_ar: 'اعتماد مسار', id: 'p3', title: 'خالد', sub: '', at: '2026-10-20', days: 1, late: false, to: { tab: 'participants', id: 'p3' } }] };

test('مراجعة المتطلبات دفعة واحدة من «القائمة الكاملة»: تحديد وتأكيد، وadmin.review لكل واحد', async ({ page }) => {
  const reviewed = [];
  // البندان إقرار ذاتي (check): الجماعي لهما وحدهما بعلم bulk (تصور المرحلة 2، 2.4)
  const self = (pid) => ({ participant_id: pid, requirement_id: 'r1', evidence_path: null, stage_requirements: { kind: 'check' } });
  await setup(page, '#/leaders/waiting', REQ_INBOX, { 'admin.review': (b) => { reviewed.push(b); return { success: true }; },
    'admin.reviews': { success: true, pending_approval: [], submitted: [self('p1'), self('p2')] } });
  // شريط المحددين لا يظهر قبل التحديد
  const box = page.getByRole('region', { name: 'اعتماد المتطلبات' });
  await expect(box).toHaveCount(0);
  // بند اعتماد المسار بلا خانة: الاعتماد الجماعي هنا للمتطلبات وحدها
  await expect(page.locator('.wt-list li input[type="checkbox"]')).toHaveCount(2);
  await page.getByLabel('تحديد خطة التطوير لـ عمر علي').check();
  await expect(box.getByRole('button', { name: 'اعتمد 1' })).toBeEnabled();
  await page.getByLabel('حدد ما لا يحتاج دليلًا (2)').check();
  await box.getByRole('button', { name: 'اعتمد 2' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'اعتمدها' }).click();
  await expect.poll(() => reviewed.length).toBe(2);
  expect(reviewed.map((x) => [x.participant_id, x.requirement_id, x.status, x.bulk])).toEqual([['p1', 'r1', 'done', true], ['p2', 'r1', 'done', true]]);
});

test('المتطلب بدليل: سطره يقول إن معه دليلًا ويفتح بنده في المراجعة، وهناك يُفتح دليله بطلب admin.evidence-url المسجَّل', async ({ page }) => {
  const opened = [];
  await setup(page, '#/leaders/waiting', REQ_INBOX, {
    'admin.reviews': { success: true, pending_approval: [], submitted: [{ participant_id: 'p1', requirement_id: 'r1', evidence_path: 'p1/plan.pdf' }, { participant_id: 'p2', requirement_id: 'r1', evidence_path: null }] },
    'admin.evidence-url': (b) => { opened.push(b); return { success: true, url: 'about:blank' }; },
  });
  const rows = page.locator('.wt-list li');
  await expect(rows.filter({ hasText: 'سارة الأحمد' })).toContainText('معه دليل');
  await expect(rows.filter({ hasText: 'عمر علي' })).not.toContainText('معه دليل');
  await expect(rows.getByRole('button', { name: 'اعتمد', exact: true })).toHaveCount(0);
  await rows.getByRole('button', { name: 'سارة الأحمد' }).click();
  await expect(page).toHaveURL(/#\/leaders\/review\?kind=requirement&item=p1%3Ar1/);
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'افتح الدليل' }).click();
  await (await popup).close();
  expect(opened).toEqual([{ action: 'admin.evidence-url', participant_id: 'p1', path: 'p1/plan.pdf' }].map(({ action, ...x }) => expect.objectContaining(x)));
});

test('اعتماد المتطلبات على المحدد الظاهر وحده: تغيير النوع يمسح التحديد، والتأكيد يسمّي، والمتعذر يُسمّى', async ({ page }) => {
  const reviewed = [];
  // البندان إقرار ذاتي (check): الجماعي لهما وحدهما (تصور المرحلة 2، 2.4)
  const self = (pid) => ({ participant_id: pid, requirement_id: 'r1', evidence_path: null, stage_requirements: { kind: 'check' } });
  await setup(page, '#/leaders/waiting', REQ_INBOX, { 'admin.review': (b) => { reviewed.push(b); return b.participant_id === 'p2' ? { success: false, message: 'x' } : { success: true }; },
    'admin.reviews': { success: true, pending_approval: [], submitted: [self('p1'), self('p2')] } });
  const box = page.getByRole('region', { name: 'اعتماد المتطلبات' });
  const kinds = page.getByRole('combobox', { name: 'نوع البند' });
  await page.getByLabel('تحديد خطة التطوير لـ سارة الأحمد').check();
  await expect(box.getByRole('button', { name: 'اعتمد 1' })).toBeEnabled();
  // تغيير النوع يمسح التحديد
  await kinds.selectOption('approval');
  await kinds.selectOption('');
  await expect(box).toHaveCount(0);
  await page.getByLabel(/حدد ما لا يحتاج دليلًا/).check();
  await box.getByRole('button', { name: 'اعتمد 2' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('سارة الأحمد (خطة التطوير)، عمر علي (خطة التطوير)');
  await dialog.getByRole('button', { name: 'اعتمدها' }).click();
  await expect.poll(() => reviewed.length).toBe(2);
  await expect(page.getByText('اعتُمد 1 من 2، ولم يُحفظ: عمر علي (خطة التطوير)')).toBeVisible();
  // الفاشل وحده يبقى محددًا لإعادة المحاولة (تصور المرحلة 2، 2.4)
  await expect(box.getByRole('button', { name: 'اعتمد 1' })).toBeEnabled();
  await expect(page.getByLabel('تحديد خطة التطوير لـ عمر علي')).toBeChecked();
  await expect(page.getByLabel('تحديد خطة التطوير لـ سارة الأحمد')).not.toBeChecked();
});

test('المراقب لا يرى خانات اعتماد المتطلبات', async ({ page }) => {
  await setup(page, '#/leaders/waiting', REQ_INBOX);
  await page.evaluate(() => { const s = JSON.parse(sessionStorage.getItem('mi_admin_v3')); s.user.role_id = 'viewer'; sessionStorage.setItem('mi_admin_v3', JSON.stringify(s)); });
  await page.reload();
  await expect(page.locator('.wt-list li')).toHaveCount(3);
  await expect(page.getByLabel(/حدد ما لا يحتاج دليلًا/)).toHaveCount(0);
  await expect(page.locator('.wt-list input[type="checkbox"]')).toHaveCount(0);
});

test('القوائم: الترتيب يُحفظ في العنوان، والفلاتر تبقى عند العودة للشاشة', async ({ page }) => {
  await setup(page);
  const contacts = ['منى', 'أحمد', 'سارة', 'خالد'].map((name, i) => ({ id: `c${i}`, name, email: `u${i}@x.sa`, status: 'new', product: 'MI-HOME', created_at: `2026-11-0${i + 1}T08:00:00Z` }));
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts } }));
  await page.goto(`${BASE}#/contacts`);
  await page.reload();
  const list = page.getByRole('list', { name: 'الطلبات' });
  const rows = list.locator('.ct-open');
  const names = async () => (await rows.allTextContents()).map((t) => t.replace('جديد: ', '').trim());
  await expect(rows).toHaveCount(4);
  const before = await names();
  // «بلا رد» تبدأ بالأقدم: مهلته أقرب
  expect(before).toEqual(['منى', 'أحمد', 'سارة', 'خالد']);
  await page.getByRole('button', { name: 'تصفية' }).click();
  const sort = page.getByLabel('الترتيب');
  await sort.selectOption({ label: 'بالاسم' });
  await expect(page).toHaveURL(/sort=name/);
  const sorted = [...before].sort(new Intl.Collator('ar', { numeric: true, sensitivity: 'base' }).compare);
  await expect.poll(names).toEqual(sorted);
  await sort.selectOption({ label: 'الأحدث أولًا' });
  await expect(page).toHaveURL(/sort=-date/);
  await expect.poll(names).toEqual([...before].reverse());
  await expect(page.getByRole('button', { name: 'امسح الكل' })).toHaveCount(0);   // الفرز ليس فلترة
  // مغادرة الشاشة ثم العودة: الفرز والبحث كما تُركا
  await page.getByRole('search').getByLabel('بحث').fill('سار');
  await expect(rows).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'امسح الكل' })).toBeVisible();
  await page.goto(`${BASE}#/visits`);
  await expect(page.getByRole('heading', { level: 1, name: 'زيارات الموقع' })).toBeVisible();   // حُمّلت الشاشة التالية فغادرت هذه فعلًا
  await expect(page).not.toHaveURL(/sort=/);
  await page.goto(`${BASE}#/contacts`);
  await expect(page.getByRole('search').getByLabel('بحث')).toHaveValue('سار');
  await page.getByRole('button', { name: 'تصفية' }).click();
  await expect(sort).toHaveValue('-date');
  await expect(page).toHaveURL(/sort=-date/);
  // «امسح الكل» يمسح البحث ويبقي الترتيب
  await page.getByRole('button', { name: 'امسح الكل' }).click();
  await expect.poll(names).toEqual([...before].reverse());
  // رابط قديم بترتيب تنازلي من رأس عمود يُقرأ كما هو، ويُسمّى في القائمة
  await page.goto(`${BASE}#/contacts?sort=-name`);
  await page.reload();
  await expect.poll(names).toEqual([...sorted].reverse());
  await page.getByRole('button', { name: 'تصفية' }).click();
  await expect(sort.locator('option:checked')).toHaveText('بالاسم، عكسي');
});

test('الدخول يفتح رئيسية تطبيق القادة، وخطأ في رسم شاشة لا يُسقط اللوحة', async ({ page }) => {
  await setup(page);
  await expect(page).toHaveURL(/#\/leaders$/);
  await expect(page.getByRole('navigation', { name: 'أقسام تطبيق القادة' }).getByRole('button', { name: 'الرئيسية' })).toHaveAttribute('aria-current', 'page');
  // رد يُسقط رسم شاشة المشاركين: الحاجز يعرض رسالة، والتنقل يبقى يعمل
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action !== 'admin.participants') return route.fallback();
    await route.fulfill({ json: { success: true, participants: [null] } });
  });
  await page.goto(`${BASE}#/leaders/participants`);
  await expect(page.getByRole('alert').filter({ hasText: 'تعذّر عرض هذه الشاشة' })).toBeVisible();
  await goSection(page, 'الرئيسية');
  await expect(page.getByRole('alert').filter({ hasText: 'تعذّر عرض هذه الشاشة' })).toHaveCount(0);
});

test('مواضع التعثر: الخانة تفتح أصحابها في قائمة المشاركين، وحِمل الخبراء، وماذا تغيّر', async ({ page }) => {
  await setup(page);
  const stages = (o) => ({ profile: 0, assessment_todo: 0, assessment_doing: 0, approval: 0, placed: 0, enrolled: 0, completed: 0, out: 0, ...o });
  const g = (key, name, total, st, extra = {}) => ({ key, name, total, stages: stages(st), stuck: (st.profile || 0) + (st.assessment_doing || 0), waiting: st.approval || 0, active_week: 1, approved_pct: 50, completed_pct: 0, active_pct: 50, metrics: { registered: total, approved: 0, started: 0, in_program: 0, awaiting_approval: st.approval || 0, awaiting_admin: st.approval || 0 }, ...extra });
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'admin.insight') return route.fulfill({ json: { success: true,
      by_org: { groups: [g('o1', 'وزارة التجربة', 3, { profile: 2, approval: 1 }), g('none', 'بدون جهة', 1, { enrolled: 1 })], total: g('all', 'الإجمالي', 4, { profile: 2, approval: 1, enrolled: 1 }) },
      by_cohort: { groups: [g('c1', 'دفعة الخريف', 4, { profile: 2, approval: 1, enrolled: 1 }, { status: 'running', org: 'وزارة التجربة' })], total: g('all', 'الإجمالي', 4, { profile: 2, approval: 1, enrolled: 1 }) },
      experts: [{ id: 'e1', name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor'], hours: 4, requests: 3, upcoming: 2, people: 3, demand: 5, state: 'over', share: 125 }, { id: 'e2', name: 'خالد العتيبي', title: '', roles: ['coach'], hours: 6, requests: 0, upcoming: 0, people: 0, demand: 0, state: 'idle', share: 0 }] } });
    if (b.action === 'admin.changes') return route.fulfill({ json: { success: true, more: false, next: null, changes: [{ id: 1, at: '2026-11-13T09:00:00Z', area: 'participant', area_ar: 'المشاركون', text: 'تغيّرت حالته', known: true, actor_type: 'admin', by: 'a@x', participant_id: 'p1', who: 'سارة الأحمد', detail: 'مخالفة الميثاق' }] } });
    return route.fallback();
  });
  await page.goto(`${BASE}#/leaders/insight`);
  const table = page.locator('.ins-mx');
  await expect(table.locator('tbody tr')).toHaveCount(2);
  // الإجمالي في المجرى فوق الجدول: المسجلون، ومحطة «لم يكمل الملف» من الجهتين
  await expect(page.locator('[data-metric="registered"]')).toHaveText('4 مسجلين');
  await expect(page.locator('.ins-outs [data-k="profile"] b')).toHaveText('2');
  // خانة «لم يكمل الملف» للوزارة = 2، ورابطها يحمل فلتر الجهة والخطوة
  const cell = table.locator('tbody tr', { hasText: 'وزارة التجربة' }).locator('a.ins-cell').first();
  await expect(cell).toHaveText('2');
  await expect(cell).toHaveAttribute('href', '#/leaders/participants?org=o1&step=profile');
  await page.getByRole('tab', { name: 'بالدفعة' }).click();
  await expect(page.locator('.ins-mx tbody tr')).toContainText('دفعة الخريف');
  await expect(page.locator('.ins-mx tbody tr a.ins-cell').first()).toHaveAttribute('href', '#/leaders/participants?cohort=c1&step=profile');
  await page.getByRole('tab', { name: 'حِمل الخبراء' }).click();
  await expect(page.locator('.ins-load li').first()).toContainText('فوق طاقته');
  await page.getByLabel('الحِمل', { exact: true }).selectOption('idle');
  await expect(page.locator('.ins-load li')).toHaveCount(1);
  await page.getByRole('tab', { name: 'ماذا تغيّر' }).click();
  await expect(page.locator('.ins-day li')).toContainText('تغيّرت حالته');
  await expect.poll(() => calls.find((c) => c.action === 'admin.changes')).toMatchObject({ days: 7 });
  await page.getByLabel('المجال', { exact: true }).selectOption('cohort');
  await expect.poll(() => calls.filter((c) => c.action === 'admin.changes').at(-1)).toMatchObject({ area: 'cohort' });
  // القسم المختار يبقى عند العودة
  await page.goto(`${BASE}#/leaders/overview`);
  await page.goto(`${BASE}#/leaders/insight`);
  await expect(page.getByRole('tab', { name: 'ماذا تغيّر' })).toHaveAttribute('aria-selected', 'true');
});

test('«أين توقفوا» من ملف الدفعة: الرابط يفتح «بالدفعة» على الدفعة وحدها، و«كل الدفعات» يعيد الجميع', async ({ page }) => {
  await setup(page);
  const stages = (o) => ({ profile: 0, assessment_todo: 0, assessment_doing: 0, approval: 0, placed: 0, enrolled: 0, completed: 0, out: 0, ...o });
  const g = (key, name, total, st, extra = {}) => ({ key, name, total, stages: stages(st), stuck: (st.profile || 0) + (st.assessment_doing || 0), waiting: st.approval || 0, active_week: 1, approved_pct: 50, completed_pct: 0, active_pct: 50, metrics: { registered: total, approved: 0, started: 0, in_program: 0, awaiting_approval: st.approval || 0, awaiting_admin: st.approval || 0 }, ...extra });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'admin.insight') return route.fulfill({ json: { success: true,
      by_org: { groups: [g('o1', 'وزارة التجربة', 7, { profile: 5, approval: 2 })], total: g('all', 'الإجمالي', 7, { profile: 5, approval: 2 }) },
      by_cohort: { groups: [g('c1', 'دفعة الخريف', 4, { profile: 3, approval: 1 }, { status: 'running', org: 'وزارة التجربة' }), g('c2', 'دفعة الربيع', 3, { profile: 2, approval: 1 }, { status: 'open' })], total: g('all', 'الإجمالي', 7, { profile: 5, approval: 2 }) },
      experts: [] } });
    return route.fallback();
  });
  await page.goto(`${BASE}#/leaders/insight?cohort=c2`);
  await expect(page.getByRole('tab', { name: 'بالدفعة' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('status').filter({ hasText: 'الدفعة: دفعة الربيع' })).toBeVisible();
  const table = page.locator('.ins-mx');
  await expect(table.locator('tbody tr')).toHaveCount(1);
  await expect(table.locator('tbody tr')).toContainText('دفعة الربيع');
  await expect(table.locator('tfoot')).toHaveCount(0);
  // المجرى للدفعة المختارة، وروابطه إلى أهلها
  await expect(page.locator('[data-metric="registered"] a')).toHaveAttribute('href', '#/leaders/participants?cohort=c2');
  await expect(page.locator('[data-metric="registered"] b')).toHaveText('3');
  await page.getByRole('button', { name: 'كل الدفعات' }).click();
  await expect(table.locator('tbody tr')).toHaveCount(2);
  await expect(page.locator('[data-metric="registered"] b')).toHaveText('7');
  await expect(page).not.toHaveURL(/cohort=/);
  // دفعة من الرابط ثم دفعة أخرى ثم الرجوع إلى رابط بلا دفعة: الشاشة تتبع الرابط فتعود إلى كل الدفعات
  await page.evaluate(() => { location.hash = '#/leaders/insight?cohort=c1'; });
  await expect(table.locator('tbody tr')).toHaveCount(1);
  await expect(table.locator('tbody tr')).toContainText('دفعة الخريف');
  await page.evaluate(() => { location.hash = '#/leaders/insight?cohort=c2'; });
  await expect(table.locator('tbody tr')).toContainText('دفعة الربيع');
  await page.evaluate(() => { location.hash = '#/leaders/insight'; });
  await expect(table.locator('tbody tr')).toHaveCount(2);
  await expect(page.locator('[data-metric="registered"] b')).toHaveText('7');
  await expect(page.getByRole('status').filter({ hasText: 'الدفعة:' })).toHaveCount(0);
  // دفعة بلا مشاركين: رسالة لا جدول فارغ
  await page.goto(`${BASE}#/leaders/insight?cohort=zz`);
  await page.reload();
  await expect(page.getByRole('status').filter({ hasText: 'لا مشاركين في هذه الدفعة بعد' })).toBeVisible();
});

test('طلبات الرعاية: قرار واحد لمعلقي الجهة بسبب واحد، ومن تعذّر يبقى محددًا بسببه', async ({ page }) => {
  const names = ['سارة الأحمد', 'خالد المطيري', 'نورة القحطاني'];
  const held = (i) => ({ id: `r${i}`, participant_id: `p${i}`, kind: 'contract', status: 'pending', organization_id: 'o1', typed_name: 'هيئة التطوير', suggestions: [], exception: 'after',
    contract: { starts: '2026-01-01', ends: '2026-12-12', seats: 60, used: 53 }, participants: { full_name: names[i], email: `p${i}@x.com` }, created_at: '2026-12-14T10:00:00Z' });
  let rows = [0, 1, 2].map(held);
  const sent = [];
  await setup(page, '#/leaders/payments?tab=requests&org=o1&pick=1', INBOX, {
    'admin.payments': { success: true, settings: {}, configured: true, payments: [], entitlements: [], daily: [], sponsors: [], health: {}, kpis: {} },
    'admin.sponsor-requests': () => ({ success: true, requests: rows, orgs: [{ id: 'o1', name: 'هيئة التطوير' }] }),
    'admin.sponsor-decide': (b) => { sent.push(b); if (b.id === 'r2') return { success: false, message: 'المشارك خارج البرنامج' }; rows = rows.filter((x) => x.id !== b.id); return { success: true }; },
  });
  const bar = page.getByTestId('sponsor-bulk');
  await expect(bar).toContainText('3 مشاركين من «هيئة التطوير»');
  const go = bar.getByRole('button', { name: 'اقبل المحددين' });
  await expect(go).toBeDisabled();
  await bar.getByRole('textbox').fill('العقد قيد التمديد');
  await go.click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('سارة الأحمد، خالد المطيري، نورة القحطاني');
  await ask.getByRole('button', { name: 'اقبل المحددين' }).click();
  await expect(bar).toContainText('بقي معلقًا');
  await expect(bar).toContainText('نورة القحطاني: المشارك خارج البرنامج');
  await expect(bar).toContainText('مشارك واحد من «هيئة التطوير»');
  expect(sent.map((b) => [b.id, b.approve, b.reason])).toEqual(['r0', 'r1', 'r2'].map((id) => [id, true, 'العقد قيد التمديد']));
});
