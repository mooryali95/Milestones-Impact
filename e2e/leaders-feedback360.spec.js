// تقييم 360 للتطوير (تصور 2026-11-11، اعتمده المالك): المشارك يقدّر نفسه ويرشح مقيّميه بالمجموعات على الجوال
// بلوحة المفاتيح، والمقيّم يقدّر بسلم الإعدادات ووعد مجموعته، والمستشار يعتمد القائمة. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const APP = 'http://localhost:4304/';
const LIKERT = ['نادرًا أو أبدًا', 'في أقل من نصف المرات', 'في نحو نصف المرات', 'في أغلب المرات', 'في كل المرات تقريبًا'].map((label, k) => ({ k, label }));
const SETTINGS = { min_group: 3, min_others: 3, caps: { manager: 1, peer: 6, report: 6, stakeholder: 3 }, window_days: 14, round_gap_days: 90, scale_labels: LIKERT.map((o) => o.label) };
const GROUPS = { manager: 'المدير المباشر', peer: 'الزملاء', report: 'أعضاء الفريق', stakeholder: 'أصحاب المصلحة' };
const counts = (o = {}) => ({ manager: { invited: 0, submitted: 0 }, peer: { invited: 0, submitted: 0 }, report: { invited: 0, submitted: 0 }, stakeholder: { invited: 0, submitted: 0 }, ...o });
const me = {
  success: true, features: { hall: true, katon: false, f360: true },
  participant: { id: 'p1', full_name: 'سارة الأحمد', email: 's@x.sa', status: 'enrolled', phone: '0500000000', job_title: 'مديرة', organization_name: 'جهة', consent: { needed: null } },
  profile: { approved: true, level: 'intermediate', track: null, dimensions: [] },
  journey: [{ key: 'profile', title_ar: 'الملف', phase: 'admission', sort: 1, status: 'done', items: [], done: 0, total: 0 }, { key: 'assessment', title_ar: 'القياس', phase: 'admission', sort: 2, status: 'done', items: [], done: 0, total: 0 }],
  progress: 40, passkeys: 1, prompt_passkey: false,
};

const AXE = require.resolve('axe-core/axe.min.js');
const NA = { k: 5, label: 'لا ينطبق على عملي' };
const SELF_ITEMS = [
  { id: 'q1', dimension: 'milestone', text: 'أوضح للفريق ما المطلوب في المرحلة القادمة.', options: [...LIKERT, NA] },
  { id: 'q2', dimension: 'leadership', text: 'أطلب رأي الفريق قبل القرار حين يمسهم.', options: [...LIKERT, NA] },
];
const person = (id, relation, email, full_name = null) => ({ id, email, full_name, relation, verification_ar: null, flags_ar: [] });
const nominating = (o = {}) => ({ id: 'c1', wave: 't1', status: 'nominating', self_done: false, nominees: [], counts: counts(), ...o });

// خادم 360 للمشارك: حالة الدورة هنا، والردود كلها تعيد mine كما في الخادم. refuse: فعل يُرفض برسالته
async function mount360(page, { cycle = null, self = {}, settings = SETTINGS, next = null, refuse = {}, size = { width: 390, height: 844 } } = {}) {
  await page.setViewportSize(size);
  const st = { cycle, self, refuse, calls: [] };
  const view = () => ({
    success: true, enabled: true, ready: true, settings, groups: GROUPS, next: next || (st.cycle ? { ok: false, reason: 't1_running' } : { ok: true, wave: 't1' }),
    cycles: st.cycle ? [st.cycle] : [], self_answers: st.self, self_items: SELF_ITEMS,
  });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    st.calls.push(b);
    if (st.refuse[b.action]) { await route.fulfill({ json: { success: false, message: st.refuse[b.action] } }); return; }
    if (b.action === 'f360.start') st.cycle = nominating();
    if (b.action === 'f360.self') { st.self = b.answers; st.cycle.self_done = true; }
    if (b.action === 'f360.nominate') st.cycle.nominees.push(person(`n${st.cycle.nominees.length}`, b.relation, b.email, b.full_name || null));
    if (b.action === 'f360.remove') st.cycle.nominees = st.cycle.nominees.filter((n) => n.id !== b.id);
    if (b.action === 'f360.submit') st.cycle.status = 'approval';
    const r = b.action === 'me' ? me : b.action === 'sessions.list' ? { success: true, sessions: [] }
      : ['f360.mine', 'f360.start', 'f360.self', 'f360.nominate', 'f360.remove', 'f360.submit'].includes(b.action) ? view() : null;
    await route.fulfill({ json: r ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(APP);
  await page.evaluate(() => { localStorage.setItem('mi_leaders_session', 't'); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await page.reload();
  return st;
}
async function open360(page) {
  await page.locator('.tabbar').getByRole('button', { name: 'ملفي' }).click();
  await page.getByRole('region', { name: 'تقييم 360 للتطوير' }).getByRole('button', { name: /^(ابدأ|افتح) تقييم 360$/ }).click();
}
const sentOf = (st, action) => st.calls.filter((c) => c.action === action);
const group = (page, title) => page.locator('details.stp-row').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
const openGroup = async (page, title) => { const g = group(page, title); await expect(g).toBeVisible(); if ((await g.getAttribute('open')) == null) await g.locator('summary').click(); return g; };
const noOverflow = (page) => expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test('المشارك على الجوال: يبدأ 360 ويقدّر نفسه بلوحة المفاتيح ثم يرشح ويرسل القائمة', async ({ page }) => {
  const st = await mount360(page);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await open360(page);
  await expect(page.getByRole('heading', { name: 'كيف يراك من يعمل معك؟' })).toBeVisible();
  await expect(page.getByText(/لا يدخل تقييمك الختامي ولا شهادتك، ولا تراه جهتك/)).toBeVisible();
  await page.getByRole('button', { name: 'ابدأ تقييم 360' }).click();

  // التقدير الذاتي بلوحة المفاتيح، عبارة في كل شاشة، ومراسي السلم من الإعدادات
  await expect(page.getByRole('heading', { level: 1, name: SELF_ITEMS[0].text })).toBeFocused();
  await expect(page.getByTestId('quiz-pos')).toContainText('1 من 2');
  await expect(page.getByText(/العبارات نفسها التي يقدّرها مقيّموك، كما تمارسها في الأشهر الثلاثة الأخيرة/)).toBeVisible();
  const g1 = page.getByRole('radiogroup', { name: /ما المطلوب في المرحلة القادمة/ });
  await expect(page.getByRole('radiogroup')).toHaveCount(1);
  await expect(g1.getByRole('radio')).toHaveText([...SETTINGS.scale_labels, NA.label]);
  // الأسهم تنقل التركيز ولا تختار، والاختيار بـEnter
  await page.keyboard.press('Tab');
  await expect(g1.getByRole('radio').first()).toBeFocused();
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
  await expect(g1.getByRole('radio', { name: 'في أغلب المرات' })).toBeFocused();
  await expect(g1.locator('[aria-checked="true"]')).toHaveCount(0);
  // قبل الإجابة: لا «التالي» ولا حفظ ناقص
  await expect(page.getByRole('button', { name: 'التالي' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'احفظ تقديري' })).toHaveCount(0);
  await page.keyboard.press('Enter');
  const h2 = page.getByRole('heading', { level: 1, name: SELF_ITEMS[1].text });
  await expect(h2).toBeFocused();
  await expect(page.getByTestId('quiz-pos')).toContainText('2 من 2');
  await expect(page.getByRole('button', { name: 'احفظ تقديري' })).toHaveCount(0);
  // «السابق» يعرض ما اختاره، و«التالي» يعود
  await page.getByRole('button', { name: 'السابق' }).click();
  await expect(g1.getByRole('radio', { name: 'في أغلب المرات' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'التالي' }).click();
  await page.getByRole('radiogroup', { name: /أطلب رأي الفريق/ }).getByRole('radio', { name: 'في نحو نصف المرات' }).click();

  // المراجعة: تعديل إجابة يعيده إليها، والحفظ دفعة واحدة
  await expect(page.getByRole('heading', { level: 1, name: 'أجبت عن عبارتين' })).toBeFocused();
  await expect.poll(() => sentOf(st, 'f360.self').length).toBe(0);
  await openGroup(page, 'إجاباتك');
  await page.getByRole('button', { name: new RegExp(`${SELF_ITEMS[0].text}.*في أغلب المرات`) }).click();
  await g1.getByRole('radio', { name: 'في كل المرات تقريبًا' }).click();
  await openGroup(page, 'إجاباتك');
  await expect(page.getByRole('button', { name: new RegExp(`${SELF_ITEMS[0].text}.*في كل المرات تقريبًا`) })).toBeVisible();
  await page.getByRole('button', { name: new RegExp(SELF_ITEMS[0].text) }).click();
  await g1.getByRole('radio', { name: 'في أغلب المرات' }).click();
  await page.getByRole('button', { name: 'احفظ تقديري' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'من يقيّمك؟' })).toBeVisible();
  await expect.poll(() => sentOf(st, 'f360.self').map((c) => [c.cycle_id, c.answers])).toEqual([['c1', { q1: 3, q2: 2 }]]);
  // المحفوظ يُفتح للتعديل باسم «حدّث تقديري»
  await page.getByRole('button', { name: /تقديرك لنفسك.*تم/ }).click();
  await expect(page.getByRole('button', { name: 'حدّث تقديري' })).toBeVisible();
  await page.getByRole('button', { name: 'اخرج' }).click();

  // الترشيح: لا يُرسل بأقل من الحد من غير المدير، ونصوص الحماية ظاهرة بلا فتح
  const send = page.getByRole('button', { name: 'أرسل القائمة إلى مستشاري' });
  await expect(send).toBeDisabled();
  await expect(page.getByText('أضف 3 على الأقل من غير مديرك.')).toBeVisible();
  await expect(page.getByText('لا يصدر التقرير بأقل من 3 من غير مديرك، ولا تظهر مجموعة وحدها بأقل من 3.')).toBeVisible();
  await expect(page.getByText('يظهر تقديره باسم دوره، ويُعلَم بذلك.')).toBeVisible();
  for (const [email, rel] of [['boss@org.sa', 'المدير المباشر'], ['p1@org.sa', 'الزملاء'], ['p2@org.sa', 'الزملاء'], ['t1@org.sa', 'أعضاء الفريق']]) {
    await (await openGroup(page, rel)).getByRole('button', { name: rel === 'المدير المباشر' ? 'أضف مديرك المباشر' : `أضف إلى ${rel}` }).click();
    await page.getByLabel('البريد').fill(email);
    await page.getByRole('button', { name: 'أضف إلى القائمة' }).click();
    if (rel !== 'المدير المباشر') {
      await expect(page.getByRole('status').filter({ hasText: email })).toBeVisible();
      await page.getByRole('button', { name: 'عد إلى القائمة' }).click();
    }
    await expect(group(page, rel).getByText(email)).toBeVisible();
  }
  await expect(send).toBeEnabled();
  await send.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('أرسلت القائمة، وهي بانتظار اعتماد مستشارك.')).toBeVisible();
  await expect.poll(() => sentOf(st, 'f360.nominate').map((c) => [c.cycle_id, c.email, c.relation])).toEqual([
    ['c1', 'boss@org.sa', 'manager'], ['c1', 'p1@org.sa', 'peer'], ['c1', 'p2@org.sa', 'peer'], ['c1', 't1@org.sa', 'report']]);
  await expect.poll(() => sentOf(st, 'f360.submit').map((c) => c.cycle_id)).toEqual(['c1']);
  // بعد الإرسال قراءة وحدها: الأسماء باقية بلا حذف ولا إضافة
  await openGroup(page, 'من رشّحتهم');
  await expect(page.getByText('boss@org.sa')).toBeVisible();
  await expect(page.getByRole('button', { name: /حذف|^أضف/ })).toHaveCount(0);
  await noOverflow(page);
});

test('تقديره لنفسه يبقى إن غادر 360 وعاد، ويزول من الجلسة حين يُحفظ', async ({ page }) => {
  const st = await mount360(page, { cycle: nominating() });
  const stored = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('mi_draft:f360-self:c1')));
  await open360(page);
  await page.getByRole('button', { name: 'ابدأ تقديرك لنفسك' }).click();
  await page.getByRole('radio', { name: 'في أغلب المرات' }).click();
  await expect(page.getByRole('heading', { level: 1, name: SELF_ITEMS[1].text })).toBeVisible();
  await page.getByRole('button', { name: 'اخرج' }).click();
  await expect(page.getByRole('button', { name: 'تابع (1 من 2)' })).toBeVisible();
  // يغادر الشاشة كلها: لا يُرسل ناقصًا، ويعود إلى أول ما لم يُجب عنه
  await page.getByRole('button', { name: '→ ملفي' }).click();
  await expect.poll(stored).toEqual({ q1: 3 });
  await open360(page);
  await page.getByRole('button', { name: 'تابع (1 من 2)' }).click();
  await expect(page.getByRole('heading', { level: 1, name: SELF_ITEMS[1].text })).toBeFocused();
  await page.getByRole('button', { name: 'السابق' }).click();
  await expect(page.getByRole('radio', { name: 'في أغلب المرات' })).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => sentOf(st, 'f360.self').length).toBe(0);
  await page.getByRole('button', { name: 'التالي' }).click();
  await page.getByRole('radio', { name: NA.label }).click();
  await page.getByRole('button', { name: 'احفظ تقديري' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'من يقيّمك؟' })).toBeVisible();
  await expect.poll(() => sentOf(st, 'f360.self').map((c) => c.answers)).toEqual([{ q1: 3, q2: 5 }]);
  await page.getByRole('button', { name: '→ ملفي' }).click();
  await expect(page.getByRole('region', { name: 'تقييم 360 للتطوير' })).toBeVisible();
  await expect.poll(stored).toBe(null);
});

test('رفض الخادم حفظ التقدير يُعلن والإجابات باقية، ثم يُحفظ', async ({ page }) => {
  const st = await mount360(page, { cycle: nominating(), refuse: { 'f360.self': 'تعذر الحفظ، حاول بعد قليل.' } });
  await open360(page);
  await page.getByRole('button', { name: 'ابدأ تقديرك لنفسك' }).click();
  await page.getByRole('radiogroup', { name: /ما المطلوب/ }).getByRole('radio', { name: 'في أغلب المرات' }).click();
  await page.getByRole('radiogroup', { name: /أطلب رأي الفريق/ }).getByRole('radio', { name: 'في نحو نصف المرات' }).click();
  await page.getByRole('button', { name: 'احفظ تقديري' }).click();
  await expect(page.getByRole('alert')).toHaveText('تعذر الحفظ، حاول بعد قليل.');
  st.refuse = {};
  await page.getByRole('button', { name: 'احفظ تقديري' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'من يقيّمك؟' })).toBeVisible();
  await expect.poll(() => sentOf(st, 'f360.self').map((c) => c.answers)).toEqual([{ q1: 3, q2: 2 }, { q1: 3, q2: 2 }]);
});

test('اكتمال المجموعة يعيده إلى القائمة، وقبله يبقى ليضيف التالي', async ({ page }) => {
  const st = await mount360(page, { cycle: nominating({ self_done: true }), settings: { ...SETTINGS, caps: { ...SETTINGS.caps, peer: 2 } } });
  await open360(page);
  const peers = await openGroup(page, 'الزملاء');
  await expect(peers.locator('summary')).toContainText('0 من 2');
  await peers.getByRole('button', { name: 'أضف إلى الزملاء' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'من تضيف من زملائك؟' })).toBeFocused();
  await expect(page.getByText('من يعمل معك في المستوى نفسه، ومنهم من يختلف معك.')).toBeVisible();
  await page.getByLabel('البريد').fill('p1@org.sa');
  await page.getByLabel(/الاسم/).fill('هند');
  await page.keyboard.press('Enter');
  // دون السقف: يُعلن ما أُضيف، ويفرغ الحقلان، والتركيز على البريد للتالي
  await expect(page.getByRole('status').filter({ hasText: /أُضيف .?هند.?، والعدد الآن 1 من 2/ })).toBeVisible();
  await expect(page.getByLabel('البريد')).toHaveValue('');
  await expect(page.getByLabel(/الاسم/)).toHaveValue('');
  await expect(page.getByLabel('البريد')).toBeFocused();
  await page.keyboard.type('p2@org.sa');
  await page.keyboard.press('Enter');
  // بلغ السقف: القائمة، ومجموعته مفتوحة بمن فيها، ولا زر إضافة إليها
  await expect(page.getByRole('heading', { level: 1, name: 'من يقيّمك؟' })).toBeVisible();
  await expect(peers).toHaveAttribute('open', '');
  await expect(peers.locator('summary')).toContainText('2 من 2');
  await expect(peers.getByRole('listitem')).toHaveCount(2);
  await expect(peers.getByRole('button', { name: 'أضف إلى الزملاء' })).toHaveCount(0);
  await expect.poll(() => sentOf(st, 'f360.nominate').map((c) => [c.email, c.full_name, c.relation])).toEqual([['p1@org.sa', 'هند', 'peer'], ['p2@org.sa', '', 'peer']]);
  // الحذف بمعرّف المرشح، ويعود زر الإضافة
  await peers.getByRole('button', { name: /حذف هند$/ }).click();
  await expect(peers.getByRole('listitem')).toHaveCount(1);
  await expect(peers.getByRole('button', { name: 'أضف إلى الزملاء' })).toBeVisible();
  await expect.poll(() => sentOf(st, 'f360.remove').map((c) => c.id)).toEqual(['n0']);
});

test('رفض الخادم ترشيحًا يُعلن، وما كتبه باقٍ ليصححه', async ({ page }) => {
  const st = await mount360(page, { cycle: nominating({ self_done: true }), refuse: { 'f360.nominate': 'هذا البريد في قائمتك.' } });
  await open360(page);
  await (await openGroup(page, 'أعضاء الفريق')).getByRole('button', { name: 'أضف إلى أعضاء الفريق' }).click();
  await page.getByLabel('البريد').fill('t1@org.sa');
  await page.getByLabel(/الاسم/).fill('ماجد');
  await page.getByRole('button', { name: 'أضف إلى القائمة' }).click();
  await expect(page.getByRole('alert')).toHaveText('هذا البريد في قائمتك.');
  await expect(page.getByLabel('البريد')).toHaveValue('t1@org.sa');
  await expect(page.getByLabel(/الاسم/)).toHaveValue('ماجد');
  await expect(page.getByTestId('quiz-pos')).toContainText('0 من 6');
  // يصحح ويعيد: يزول الخطأ ويُضاف
  st.refuse = {};
  await page.getByLabel('البريد').fill('t2@org.sa');
  await page.getByRole('button', { name: 'أضف إلى القائمة' }).click();
  await expect(page.getByRole('status').filter({ hasText: /أُضيف .?ماجد.?، والعدد الآن 1 من 6/ })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect.poll(() => sentOf(st, 'f360.nominate').map((c) => [c.email, c.relation])).toEqual([['t1@org.sa', 'report'], ['t2@org.sa', 'report']]);
});

test('أُعيدت القائمة بملاحظة: الملاحظة ظاهرة، والإرسال المرفوض يُعلن والقائمة باقية', async ({ page }) => {
  const nominees = [person('a', 'peer', 'p1@org.sa', 'هند'), person('b', 'peer', 'p2@org.sa'), person('c', 'report', 't1@org.sa')];
  await mount360(page, { cycle: nominating({ self_done: true, return_note: 'أضف من يختلف معك.', nominees }), refuse: { 'f360.submit': 'لا مستشار لك بعد.' } });
  await open360(page);
  await expect(page.getByRole('status').filter({ hasText: 'أعاد مستشارك القائمة بملاحظة: أضف من يختلف معك.' })).toBeVisible();
  await page.getByRole('button', { name: 'أرسل القائمة إلى مستشاري' }).click();
  await expect(page.getByRole('alert')).toHaveText('لا مستشار لك بعد.');
  await expect((await openGroup(page, 'الزملاء')).getByRole('listitem')).toHaveCount(2);
});

// بعد الحفظ أو اكتمال المجموعة تتبدل الشاشة كلها، فيُنقل التركيز إلى عنوان القائمة ولا يضيع مستعمل اللوحة وقارئ الشاشة
test('الانتقال إلى القائمة بعد حفظ التقدير ينقل التركيز إلى عنوانها', async ({ page }) => {
  await mount360(page, { cycle: nominating(), self: { q1: 3, q2: 2 } });
  await open360(page);
  await page.getByRole('button', { name: 'تابع (2 من 2)' }).click();
  await page.getByRole('button', { name: 'احفظ تقديري' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'من يقيّمك؟' })).toBeFocused();
});

test('الانتقال إلى القائمة بعد اكتمال المجموعة ينقل التركيز إلى عنوانها', async ({ page }) => {
  await mount360(page, { cycle: nominating({ self_done: true }) });
  await open360(page);
  await group(page, 'المدير المباشر').getByRole('button', { name: 'أضف مديرك المباشر' }).click();
  await page.getByLabel('البريد').fill('boss@org.sa');
  await page.keyboard.press('Enter');
  await expect(group(page, 'المدير المباشر').getByText('boss@org.sa')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'من يقيّمك؟' })).toBeFocused();
});

test('القائمة: وعد «للتطوير وحده» يُقرأ منها، والحذف يُعلن ويبقى التركيز عند مجموعته', async ({ page }) => {
  await mount360(page, { cycle: nominating({ self_done: true, nominees: [person('a', 'peer', 'p1@org.sa', 'هند')] }) });
  await open360(page);
  await expect(await openGroup(page, 'عن هذا التقييم')).toContainText('لا يدخل تقييمك الختامي ولا شهادتك، ولا تراه جهتك');
  await (await openGroup(page, 'الزملاء')).getByRole('button', { name: 'حذف هند' }).click();
  await expect(page.getByRole('status').filter({ hasText: /حُذف .?هند/ })).toBeVisible();
  await expect(group(page, 'الزملاء').locator('summary')).toBeFocused();
});

test('عدّل تقديره المحفوظ وخرج: القائمة لا تُرسل حتى يحفظه أو يبقي المحفوظ', async ({ page }) => {
  const nominees = [person('a', 'peer', 'p1@org.sa'), person('b', 'peer', 'p2@org.sa'), person('c', 'report', 't1@org.sa')];
  const st = await mount360(page, { cycle: nominating({ self_done: true, nominees }), self: { q1: 3, q2: 2 } });
  await open360(page);
  const send = page.getByRole('button', { name: 'أرسل القائمة إلى مستشاري' });
  await expect(send).toBeEnabled();
  await page.getByRole('button', { name: /تقديرك لنفسك/ }).click();
  await (await openGroup(page, 'إجاباتك')).getByRole('button', { name: /أوضح للفريق/ }).click();
  await page.getByRole('radio', { name: LIKERT[0].label }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'أجبت عن عبارتين' })).toBeFocused();
  await page.getByRole('button', { name: 'اخرج' }).click();
  await expect(page.getByRole('button', { name: /تقديرك لنفسك/ })).toContainText('تعديل لم يُحفظ');
  await expect(send).toBeDisabled();
  await page.getByRole('button', { name: 'أبقِ المحفوظ' }).click();
  await expect(send).toBeEnabled();
  await expect(send).toBeFocused();
  await expect(page.getByRole('status').filter({ hasText: 'بقي تقديرك المحفوظ كما هو.' })).toBeVisible();
  await send.click();
  await expect(page.getByRole('heading', { level: 1, name: 'قائمتك عند مستشارك' })).toBeFocused();
  await expect.poll(() => sentOf(st, 'f360.self').length).toBe(0);
});

// كل شاشات المشارك قبل التسليم بأصغر عرض: زر ذهبي واحد على الأكثر، وبلا بطاقات، وأهداف لمس 44، وبلا تمرير أفقي، وaxe نظيف
const LONG = 'abdulrahman.alqahtani.projects@very-long-organization-name.gov.sa';
const FULL = [person('m', 'manager', LONG, 'عبدالرحمن بن عبدالعزيز القحطاني'), person('a', 'peer', LONG), person('b', 'peer', 'p2@org.sa'), person('c', 'report', 't1@org.sa')];
const COUNTED = { self_done: true, closes_at: '2026-11-26T00:00:00Z', counts: counts({ manager: { invited: 1, submitted: 0 }, peer: { invited: 4, submitted: 2 } }) };
const heading = (page, name) => expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
const VIEWS = [
  ['الدعوة', {}, 1, (page) => heading(page, 'كيف يراك من يعمل معك؟')],
  ['بداية التقدير', { cycle: nominating() }, 1, (page) => heading(page, 'كيف يراك من يعمل معك؟')],
  ['العبارة', { cycle: nominating() }, 0, async (page) => { await page.getByRole('button', { name: 'ابدأ تقديرك لنفسك' }).click(); await heading(page, SELF_ITEMS[0].text); }],
  ['مراجعة التقدير', { cycle: nominating(), self: { q1: 3, q2: 2 } }, 1, async (page) => { await page.getByRole('button', { name: 'تابع (2 من 2)' }).click(); await openGroup(page, 'إجاباتك'); }],
  ['القائمة', { cycle: nominating({ self_done: true, nominees: FULL }) }, 1, async (page) => { for (const g of Object.values(GROUPS)) await openGroup(page, g); await expect(page.getByRole('button', { name: /حذف/ })).toHaveCount(4); }],
  ['الإضافة', { cycle: nominating({ self_done: true }) }, 1, async (page) => { await (await openGroup(page, 'أصحاب المصلحة')).getByRole('button', { name: 'أضف إلى أصحاب المصلحة' }).click(); await heading(page, 'من تضيف من أصحاب المصلحة؟'); }],
  ['بانتظار الاعتماد', { cycle: nominating({ self_done: true, status: 'approval', nominees: FULL }) }, 0, async (page) => { await openGroup(page, 'من رشّحتهم'); await openGroup(page, 'عن هذا التقييم'); }],
  ['النافذة المفتوحة', { cycle: nominating({ ...COUNTED, status: 'open' }) }, 0, async (page) => { await heading(page, 'التقديرات حتى الآن'); await openGroup(page, 'عن هذا التقييم'); }],
  ['أُغلقت النافذة', { cycle: nominating({ ...COUNTED, status: 'closed' }), next: { ok: true, wave: 't2' } }, 1, async (page) => { await heading(page, 'أُغلقت النافذة'); await expect(page.getByRole('button', { name: 'ابدأ الموجة الثانية' })).toBeVisible(); }],
];
for (const [name, state, gold, reach] of VIEWS) {
  test(`شكل شاشة «${name}» بعرض 320: ذهبي ${gold}، وبلا بطاقات ولا تمرير أفقي، وaxe نظيف`, async ({ page }) => {
    // نسخة لكل اختبار: الخادم المحاكى يعدّل الدورة
    await mount360(page, { ...structuredClone(state), size: { width: 320, height: 700 } });
    await open360(page);
    await reach(page);
    await expect(page.locator('main .page.quiz')).toHaveCount(1);
    await expect(page.locator('main .btn.gold')).toHaveCount(gold);
    await expect(page.locator('main .card')).toHaveCount(0);
    await noOverflow(page);
    // أهداف اللمس: كل زر وسطر يُفتح في الصفحة 44 فأكثر
    await expect.poll(async () => await page.locator('.page.quiz :is(button, summary, input)').evaluateAll((els) => els.filter((e) => e.checkVisibility() && e.getBoundingClientRect().height < 43.5).map((e) => `${e.textContent.trim()} ${Math.round(e.getBoundingClientRect().height)}`))).toEqual([]);
    await page.waitForLoadState('networkidle');
    await page.addScriptTag({ path: AXE });
    const found = await page.evaluate(async () => {
      const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
      if (!r.passes.length) return ['axe: لم يفحص شيئًا'];
      return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`);
    });
    expect(found).toEqual([]);
  });
}

test('المشارك بعد فتح النافذة: أعداد لكل مجموعة لا أسماء', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const cycle = { id: 'c1', wave: 't1', status: 'open', self_done: true, nominees: [], closes_at: '2026-11-26T00:00:00Z', counts: counts({ manager: { invited: 1, submitted: 1 }, peer: { invited: 4, submitted: 2 } }) };
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const r = { me, 'f360.mine': { success: true, enabled: true, ready: true, settings: SETTINGS, groups: GROUPS, next: { ok: false }, cycles: [cycle], self_items: [], self_answers: {} } }[b.action];
    await route.fulfill({ json: r ?? { success: true, sessions: [] } });
  });
  await page.goto(APP);
  await page.evaluate(() => { localStorage.setItem('mi_leaders_session', 't'); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await page.reload();
  await page.locator('.tabbar').getByRole('button', { name: 'ملفي' }).click();
  await page.getByRole('region', { name: 'تقييم 360 للتطوير' }).getByRole('button', { name: 'افتح تقييم 360' }).click();
  const box = page.getByRole('region', { name: 'التقديرات حتى الآن' });
  await expect(box).toContainText('الزملاء');
  await expect(box).toContainText('2 من 4');
  await expect(box).toContainText('أرسل ✓');
  await expect(box).not.toContainText('@');
});

test('المقيّم في 360: تقدير واحد بسلم الإعدادات ووعد مجموعته، والغرض تطويري', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let sent = null;
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'rater.submit') sent = b;
    const r = {
      'rater.get': { success: true, done: false, phase: 'f360', participant: 'سارة الأحمد', relation: 'زميل', rater: 'أحمد',
        promise: 'يُجمع تقديرك مع مقيّمَين آخرين على الأقل من مجموعتك، ولا يظهر منفردًا.', questions: [
          { id: 'q1', dimension: 'leadership', text: 'يطلب رأي الفريق قبل القرار حين يمسهم.', options: [...LIKERT, { k: 5, label: 'لا أستطيع الحكم' }] },
        ] },
      'rater.submit': { success: true },
    }[b.action];
    await route.fulfill({ json: r ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(APP + 'rate?t=abcdefghijklmnopqrstuvwxyz');
  await expect(page.getByText('تقييم 360 للتطوير')).toBeVisible();
  await expect(page.getByText('يُجمع تقديرك مع مقيّمَين آخرين على الأقل من مجموعتك، ولا يظهر منفردًا.')).toBeVisible();
  await page.getByRole('button', { name: 'ابدأ' }).click();
  await page.getByRole('radio', { name: 'شهريًا' }).click();
  // تقدير واحد: لا «قبل البرنامج»
  await expect(page.getByRole('radiogroup', { name: /قبل البرنامج/ })).toHaveCount(0);
  const q = page.getByRole('radiogroup', { name: /يطلب رأي الفريق/ });
  await expect(q.getByRole('radio')).toHaveText([...SETTINGS.scale_labels, 'لا أستطيع الحكم']);
  await q.getByRole('radio', { name: 'في أغلب المرات' }).click();
  // الأسئلة المكتوبة واحدًا واحدًا، والوعد مع أولها، وكلها اختيارية
  await expect(page.getByTestId('quiz-pos')).toContainText('سؤال 1 من 3');
  await expect(page.getByText('يُجمع تقديرك مع مقيّمَين آخرين على الأقل من مجموعتك، ولا يظهر منفردًا.')).toBeVisible();
  await page.getByRole('textbox').fill('يلخص المواقف حين يحتد النقاش');
  await page.getByRole('button', { name: 'التالي' }).click();
  for (const n of [2, 3]) {
    await expect(page.getByTestId('quiz-pos')).toContainText(`سؤال ${n} من 3`);
    await expect(page.getByRole('radiogroup', { name: /قبل البرنامج/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'تخطَّ' }).click();
  }
  // الختام: الغرض تطويري لا قياس الأثر، ظاهر قبل الإرسال
  await expect(page.getByText(/لتقرير تطويري له يسلّمه مستشاره/)).toBeVisible();
  await expect(page.getByText(/لقياس أثر البرنامج/)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'سياسة الخصوصية' }).last()).toBeVisible();
  await page.getByRole('button', { name: 'أرسل التقدير' }).click();
  await expect(page.getByText(/تقرير تطويري يناقشه مع مستشاره/)).toBeVisible();
  await expect.poll(() => sent).toMatchObject({ t: 'abcdefghijklmnopqrstuvwxyz', answers: { q1: { now: 3 } }, contact_freq: 'monthly', open: { continue: 'يلخص المواقف حين يحتد النقاش' } });
});

const expertDash = { success: true, features: { hall: true, katon: false, f360: true }, consent_needed: false, expert: { full_name: 'د. منى القحطاني', title: 'مستشارة', roles: ['advisor'] }, stats: { hours: 0, participants: 1, attended: 0, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [] };

test('المستشار: يعتمد قائمة المقيّمين فتُرسل الدعوات، أو يعيدها بملاحظة', async ({ page }) => {
  const sent = [];
  const st = { approvals: [{ id: 'c1', wave: 't1', status: 'approval', participant: 'سارة الأحمد', participant_id: 'p1', self_done: true, nominees: [
    { id: 'n1', email: 'boss@gmail.com', full_name: 'خالد', relation: 'manager', relation_ar: 'المدير المباشر', flags_ar: ['بريد عام'] },
    { id: 'n2', email: 'p1@org.sa', full_name: null, relation: 'peer', relation_ar: 'زميل', flags_ar: [] },
  ] }] };
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    sent.push(b);
    if (b.action === 'xp.f360-decide') st.approvals = [];
    const r = {
      'xp.dashboard': expertDash,
      'xp.participants': { success: true, items: [], cohorts: [], raters_pending: [] },
      'xp.reviews': { success: true, advisor: true, items: [] },
      'xp.peer-list': { success: true, advisor: false, cohorts: [], items: [], pending: 0 },
      'xp.f360': { success: true, approvals: st.approvals, reports: [] },
      'xp.f360-decide': { success: true, decision: 'approve', invited: 2, mailed: 2 },
    }[b.action];
    await route.fulfill({ json: r ?? { success: true } });
  });
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), 'x'.repeat(40));
  await page.goto(APP + 'x?view=people');
  const box = page.getByRole('region', { name: 'تقييم 360 لمشاركيك' });
  await expect(box).toContainText('سارة الأحمد');
  await expect(box).toContainText('boss@gmail.com');
  await expect(box).toContainText('بريد عام');
  await box.getByRole('button', { name: 'أعدها بملاحظة' }).click();
  await expect(box.getByRole('button', { name: 'أعدها بملاحظة' })).toBeDisabled();
  await box.getByRole('button', { name: 'إلغاء' }).click();
  await box.getByRole('button', { name: 'اعتمد القائمة وأرسل الدعوات' }).click();
  await expect(page.getByText('اعتُمدت قائمة سارة الأحمد وأُرسلت 2 دعوات.')).toBeVisible();
  expect(sent.find((x) => x.action === 'xp.f360-decide')).toMatchObject({ cycle_id: 'c1', decision: 'approve' });
});

// تقرير جاهز بشكل feedbackReport: الذات مقابل المجموعات، والفجوات، والملاحظات بلا نسبة
const REPORT = {
  releasable: true, counts: counts(), response: { invited: 8, submitted: 7 }, scale: SETTINGS.scale_labels, gap_points: 0.5,
  columns: [{ key: 'manager', label_ar: 'المدير المباشر', n: 1 }, { key: 'peer', label_ar: 'الزملاء', n: 4 }, { key: 'others', label_ar: 'آخرون', n: 3, merged: ['أصحاب المصلحة'] }, { key: 'all', label_ar: 'كل المقيّمين', n: 8 }],
  dims: [
    { dimension: 'milestone', self: 4.2, cells: { manager: { avg: 3.5, n: 1 }, peer: { avg: 3.6, n: 4 }, others: { avg: 3.7, n: 3 }, all: { avg: 3.6, n: 8 } }, prev: null },
    { dimension: 'impact', self: 3.1, cells: { manager: { avg: 3.4, n: 1 }, peer: { avg: 3.8, n: 4 }, others: null, all: { avg: 3.6, n: 8 } }, prev: null },
  ],
  items: [{ id: 'i1', text: 'يشارك الفريق نتائج القياس ولو لم تكن في صالحه', dimension: 'impact', self: 2.8, cells: { manager: null, peer: { avg: 3.9, n: 4 }, others: null, all: { avg: 3.9, n: 7 } }, na: 1, spread: { range: 1, key: 'agree' } }],
  strengths: [{ id: 'i1', text: 'يشارك الفريق نتائج القياس ولو لم تكن في صالحه', self: 2.8, others: 3.9, diff: 1.1, spread: { range: 1, key: 'agree' } }],
  blind: [{ id: 'm2', text: 'يرفع المخاطر مبكرًا لا عند وقوعها', self: 4.5, others: 3.2, diff: -1.3, spread: null }],
  top: [], bottom: [],
  comments: { continue: ['يلخص المواقف حين يحتد النقاش'], start: [], stop: ['يقاطع قبل أن يكتمل العرض'] },
};

test('المشارك بعد التسليم: يقرأ تقريره على الجوال ويحفظ خطته', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const calls = [];
  const cycle = { id: 'c1', wave: 't1', status: 'released', self_done: true, nominees: [], counts: counts(), released_at: '2026-11-20T10:00:00Z' };
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const r = {
      me, 'f360.mine': { success: true, enabled: true, ready: true, settings: SETTINGS, groups: GROUPS, next: { ok: false, reason: 'gap' }, cycles: [cycle], self_items: [], self_answers: {} },
      'f360.report': { success: true, cycle: { id: 'c1', wave: 't1', status: 'released', plan: null }, participant: 'سارة الأحمد', report: REPORT },
      'f360.plan': { success: true, plan: { items: [] } },
    }[b.action];
    await route.fulfill({ json: r ?? { success: true, sessions: [] } });
  });
  await page.goto(APP);
  await page.evaluate(() => { localStorage.setItem('mi_leaders_session', 't'); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await page.reload();
  await page.locator('.tabbar').getByRole('button', { name: 'ملفي' }).click();
  await page.getByRole('region', { name: 'تقييم 360 للتطوير' }).getByRole('button', { name: 'افتح تقييم 360' }).click();
  const rep = page.getByRole('region', { name: 'تقريرك' });
  // المقارنة أسطر تُقرأ لا جدول، ومجموعة دون حد الإخفاء لا تظهر في سطرها
  await expect(rep.locator('table')).toHaveCount(0);
  const both = rep.getByRole('region', { name: 'أنت والآخرون' }).getByRole('listitem');
  await expect(both.filter({ hasText: 'إدارة المشروعات' })).toContainText('أنت 4.2مديرك 3.5زملاؤك 3.6آخرون 3.7الجميع 3.6');
  await expect(both.filter({ hasText: 'تحويل المشروع إلى أثر' }).first()).not.toContainText('آخرون');
  await rep.getByText('كيف تقرأ هذا التقرير؟').click();
  await expect(rep.getByText('ضُمّ «أصحاب المصلحة» لأنه دون حد الإخفاء', { exact: false })).toBeVisible();
  await expect(rep.getByRole('region', { name: 'قوة قد لا تراها' })).toContainText('يشارك الفريق نتائج القياس');
  await expect(rep.getByRole('region', { name: 'نقطة عمياء محتملة' })).toContainText('يرفع المخاطر مبكرًا');
  await expect(rep.getByRole('region', { name: 'ما قالوه' })).toContainText('«يلخص المواقف حين يحتد النقاش»');
  await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.getByLabel('السلوك 1').fill('أشارك نتائج القياس مع الفريق شهريًا');
  await page.getByRole('button', { name: 'احفظ خطتي' }).click();
  await expect(page.getByText('حُفظت خطتك.')).toBeVisible();
  expect(calls.find((c) => c.action === 'f360.plan').items[0]).toEqual({ behavior: 'أشارك نتائج القياس مع الفريق شهريًا', action: '' });
});

test('المستشار: يقرأ التقرير قبل الجلسة في نافذة بلوحة المفاتيح، ثم يسلّمه مربوطًا بالجلسة', async ({ page }) => {
  const sent = [];
  const st = { reports: [{ id: 'c1', wave: 't1', status: 'closed', participant: 'سارة الأحمد', participant_id: 'p1', counts: counts({ peer: { invited: 4, submitted: 4 } }), sessions: [{ id: 's1', starts_at: '2026-11-24T09:00:00Z', status: 'booked' }] }] };
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    sent.push(b);
    if (b.action === 'xp.f360-release') st.reports[0].status = 'released';
    const r = {
      'xp.dashboard': expertDash,
      'xp.participants': { success: true, items: [], cohorts: [], raters_pending: [] },
      'xp.reviews': { success: true, advisor: true, items: [] },
      'xp.peer-list': { success: true, advisor: false, cohorts: [], items: [], pending: 0 },
      'xp.f360': { success: true, approvals: [], reports: st.reports },
      'xp.f360-report': { success: true, cycle: { id: 'c1', wave: 't1', status: 'closed' }, participant: 'سارة الأحمد', report: REPORT },
      'xp.f360-release': { success: true },
    }[b.action];
    await route.fulfill({ json: r ?? { success: true } });
  });
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), 'x'.repeat(40));
  await page.goto(APP + 'x?view=people');
  const open = page.getByRole('button', { name: 'اقرأ التقرير قبل الجلسة' });
  await open.focus();
  await page.keyboard.press('Enter');
  const d = page.getByRole('dialog', { name: 'تقرير 360 · سارة الأحمد' });
  await expect(d).toBeFocused();
  await expect(d).toContainText('يرفع المخاطر مبكرًا');
  await page.keyboard.press('Escape');
  await expect(d).toHaveCount(0);
  await expect(open).toBeFocused();
  await open.click();
  await d.getByLabel(/جلسة الاستلام/).selectOption('s1');
  await d.getByRole('button', { name: 'سلّمته في الجلسة: أتحه للمشارك' }).click();
  await expect(page.getByText('سُلّم التقرير إلى سارة الأحمد.')).toBeVisible();
  expect(sent.find((x) => x.action === 'xp.f360-release')).toMatchObject({ cycle_id: 'c1', session_id: 's1' });
});
