// خريطة المبادرة: «ما المبادرة؟»، وفهرس الوثيقة بمراحله وشريطه والناقص منه، والتنقل بين الفصول،
// وتلميح المصطلح، والإحالة إلى الكتاب والعودة إلى الفصل نفسه.
// التصور: docs/content/2026-11-15-تصور-فهم-المبادرة-وإخراج-وثيقتها-v1.md
import { test, expect } from '@playwright/test';
import { openRow } from './doc-rows.js';

const APP = 'http://localhost:4304/';
const S = (id, key, title, dimension, extra = {}) => ({ id, key, title, icon: '◆', dimension, level: 'beginner', complete: false, missing: 2, status: null, ...extra });
const SECTIONS = [
  S('m1', 'initiative-charter', 'بطاقة المبادرة', 'milestone', { complete: true, missing: 0, status: 'draft' }),
  S('m2', 'options-analysis', 'المبرر والبدائل', 'impact', { status: 'draft' }),
  S('m3', 'benefits-register', 'سجل المنافع', 'impact'),
  S('m4', 'raid', 'سجل المخاطر والافتراضات والاعتماديات', 'milestone'),
];

// فحص على فصل لم يبدأ (سجل المنافع، جدوله فارغ) وفحص على فصل بدأه (المبرر والبدائل): تقرير المالك 2026-12-06
const CHECKS = [
  { key: 'benefit-owner', ok: false, title: 'لكل منفعة رقم اليوم ومستهدف', detail: 'لم تُدخل منافع في سجل المنافع بعد.' },
  { key: 'do-nothing', ok: false, title: 'البدائل تشمل خيار عدم التدخل للمقارنة', detail: 'أضف بديل «عدم التدخل» أو «الوضع الحالي»، فهو خط المقارنة لكل بديل آخر.' },
];

function server({ saveFail = false, tools = false, appendix = false, initiative = 'موعد أول أقرب', chapters = [{ id: 'hb-ch4', dimension: 'milestone', chapter_key: 'ch4', title: 'إعادة تعريف المعلم', done: null }] } = {}) {
  const calls = [];
  const model = (id) => {
    const s = SECTIONS.find((x) => x.id === id);
    return { id, key: s.key, dimension: s.dimension, title_ar: s.title, points: 20, min_level: 'beginner', level: 'beginner',
      fields: [{ key: 'items', type: 'table', label: 'البنود', required: true, columns: ['الوصف', 'الاحتمال (1 إلى 5)', 'خط الأساس'] }] };
  };
  const me = {
    success: true,
    participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled' },
    profile: { full_name: 'سارة الأحمد', approved: true, level: 'beginner', track: { title: 'مسار التنفيذ المؤثر' }, work_scope: 'project' },
    journey: [['profile', 'الملف الشخصي', 'admission', 'done'], ['assessment', 'تحديد المستوى', 'admission', 'done'], ['training', 'التدريب', 'qualification', 'active']]
      .map(([key, title_ar, phase, status]) => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 })), progress: 80, passkeys: 1, prompt_passkey: false,
    ...(tools ? { features: { tools: true } } : {}),
  };
  const reply = (b) => {
    calls.push(b);
    switch (b.action) {
      case 'me': return me;
      case 'capstone.get': return {
        success: true, initiative, scope: 'project', scope_title: 'مشروع', level: 'beginner', track: null,
        capstone: { status: 'draft', status_title: 'قيد البناء', summary: '' },
        sections: SECTIONS, checks: CHECKS, readiness: 20, ready_min: 80,
        card: { state: 'approved', sla: 'يومي عمل' }, can_submit: false, blocker: 'فصول لم تكتمل', rubric: [], examples: { doc: false },
      };
      case 'models.get': return { success: true, model: model(b.id), submission: { status: 'draft', answers: {} }, initiative, imports: {}, capstone: { status: 'draft', locked: false } };
      case 'models.save': return saveFail ? { success: false, message: 'تعذر الحفظ' } : { success: true, submission: { status: 'draft', answers: b.answers } };
      case 'handbook.toc': return { success: true, name: 'سارة الأحمد', code: 'M1I1L1', chapters, tool_pages: appendix ? [{ id: 'M-T-risks', title: 'سجل المخاطر', chapters: ['raid'] }] : [], points: { total: 0, rank: { title: 'مستكشف', next: null } }, models: { total: 4, submitted: 0 } };
      case 'handbook.chapter': return { success: true, reading: null, chapter: { id: b.id, dimension: 'milestone', title: 'إعادة تعريف المعلم', md: '## أساسيات الضبط حول المعلم\nنص.' }, quiz: [], reflection: '', done: null, watermark: 'x' };
      case 'handbook.ping': return { success: true, reading: null };
      // صفحات الأدوات (T3): الفهرس بلا متن، والأداة مرشّحة بعلامتها المائية. متن طويل فيهبط القارئ على «كيف تبنيها» لا على رأسها
      case 'tools.index': return { success: true, tools: tools ? [{ id: 'M-T-risks', title: 'سجل المخاطر', chapters: ['raid'] }] : [] };
      case 'tools.get': return { success: true, watermark: 'سارة الأحمد · sara@x.sa', tool: { id: b.tool_id, version: 1, title: 'سجل المخاطر', dimension: 'milestone', chapters: ['raid'],
        md: ['## ما هي {#what}', ...Array(30).fill('نص تجريبي يملأ الصفحة.'), '## كيف تبنيها {#how}', 'خطوة تجريبية [[sec:M-CH4-01]] برقم {=9:copied}.', '## أخطاء شائعة {#mistakes}', 'خطأ.'].join('\n') } };
      case 'certificate': return { success: true, certificate: null };
      default: return { success: true };
    }
  };
  return { calls, reply };
}

async function open(page, srv) {
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: srv.reply(JSON.parse(r.request().postData() || '{}')) }));
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_write_view', 'full'); localStorage.setItem('mi_leaders_session', 'tok-imap-000000000000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
}

test('«ما المبادرة؟» سطر يُفتح في «المزيد» لمن لم يسمّ مبادرته، بالفرق بين المبادرة والمشروع والبرنامج والمحفظة ونطاقه معلَّم', async ({ page }) => {
  await open(page, server({ initiative: null }));
  const m = page.locator('[data-meaning]');
  await openRow(page, 'more');
  await expect(m).not.toHaveAttribute('open', '');
  await m.locator('> summary').click();
  for (const t of ['المبادرة', 'المشروع', 'البرنامج', 'المحفظة']) await expect(m.getByRole('listitem').filter({ hasText: t }).first()).toBeVisible();
  await expect(m.locator('.im-level.mine')).toContainText('نطاقك');
  await expect(m).toContainText('اختبار سريع');
});

test('من سمّى مبادرته: البطاقة مطوية، وخط الوثيقة بمراحله وحالاته، والعدّ والتالي في رأس الصفحة، وبوابة البطاقة على الخط', async ({ page }) => {
  await open(page, server());
  await expect(page.locator('[data-meaning]')).not.toHaveAttribute('open', '');
  await expect(page.getByTestId('cp-progress')).toContainText('أنجزت 0 من 4');
  await expect(page.getByRole('heading', { name: 'الفصل التالي: بطاقة المبادرة' })).toBeVisible();
  await openRow(page, 'chapters');
  const sp = page.getByRole('complementary', { name: 'خط الوثيقة' });
  await expect(sp.locator('.sp-phase')).toHaveCount(3);
  await expect(sp.locator('.sp-phase').first()).toContainText('لماذا هذه المبادرة؟');
  // الفصول الأربعة، والملخص التنفيذي فصلًا بعدها (المرحلة 2) لا يدخل عدّها
  await expect(sp.locator('.sp-node:not([data-chapter="summary"])')).toHaveCount(4);
  await expect(sp.locator('.sp-node[data-chapter="summary"]')).toHaveCount(1);
  await expect(sp.locator('[data-chapter="options-analysis"]')).toHaveAttribute('data-state', 'writing');
  await expect(sp.locator('[data-chapter="benefits-register"]')).toHaveAttribute('data-state', 'empty');
  // شارة الملاحظة حيث يُعمل بها وحدها: على الفصل الذي بدأه، لا على فصل لم يبدأ (حالته «لم يبدأ» تقول ما بقي)
  await expect(sp.locator('[data-chapter="options-analysis"] .sp-check')).toBeVisible();
  await expect(sp.locator('[data-chapter="benefits-register"] .sp-check')).toHaveCount(0);
  await expect(sp.locator('[data-state="empty"] .sp-check')).toHaveCount(0);
  await expect(sp.locator('[data-gate="card"]')).toContainText('تم');
  await expect(sp.locator('[data-gate="submit"]')).toBeVisible();
});

test('داخل الفصل: الخط نفسه بالفصل الحالي، و«الفصل N من M · المرحلة»، والتنقل من الخط، وتلميح المصطلح', async ({ page }) => {
  await open(page, server());
  await openRow(page, 'chapters');
  await page.getByRole('complementary', { name: 'خط الوثيقة' }).getByRole('button', { name: /المبرر والبدائل/ }).click();
  const sp = page.getByRole('complementary', { name: 'خط الوثيقة' });
  await expect(page.locator('[data-chapter-where]')).toContainText('الفصل 2 من 4 · لماذا هذه المبادرة؟');
  await expect(sp.locator('[aria-current="step"]')).toContainText('المبرر والبدائل');
  // ما تعدّه الشارة يظهر داخل الفصل بعينه: عنوانه وما يُفعل به
  const notes = page.locator('[data-chapter-checks]');
  await expect(notes).toHaveAttribute('data-chapter-checks', '1');
  await expect(notes).toContainText('ملاحظة للتحسين في هذا الفصل');
  await expect(notes).toContainText('البدائل تشمل خيار عدم التدخل للمقارنة');
  await expect(notes).toContainText('أضف بديل «عدم التدخل»');
  await sp.getByRole('button', { name: /سجل المنافع/ }).click();
  await expect(page.getByRole('heading', { name: 'سجل المنافع' })).toBeVisible();
  await expect(page.locator('[data-chapter-where]')).toContainText('الفصل 3 من 4 · ما القيمة وكيف تُقاس؟');
  // فصل لم يبدأ: لا شارة على الخط ولا ملاحظة نشطة فيه، وفحصه ظاهر داخله منتظرًا بدء الكتابة (يقفز إليه بند «ما بقي»)
  await expect(page.locator('[data-chapter-checks]')).toHaveCount(0);
  await expect(page.locator('[data-chapter-waiting]')).toHaveAttribute('data-chapter-waiting', '1');
  await expect(page.locator('[data-checks-waiting] [data-check="benefit-owner"]')).toContainText('يُحتسب حين تكتب في هذا الفصل.');
  // ترويسة الجدول نص خام بلا تعريف مسرد (formux م6): لا تنكسر ولا يتلوث اسم العمود
  await expect(page.locator('thead .term')).toHaveCount(0);
  await expect(page.locator('thead th').filter({ hasText: /^خط الأساس$/ }).first()).toBeAttached();
  await expect(page.locator('[data-finish]')).toContainText('أنهيت ثم التالي');
  await expect(page.getByText('يقرؤه')).toHaveCount(0);
});

test('«اقرأ في الكتاب» يفتح الباب نفسه وفوقه القسم المطلوب، و«عد» يعيد إلى الفصل الذي خرج منه', async ({ page }) => {
  const srv = server();
  await open(page, srv);
  await openRow(page, 'chapters');
  await page.getByRole('complementary', { name: 'خط الوثيقة' }).getByRole('button', { name: /سجل المخاطر/ }).first().click();
  // الزر في رأس الفصل نفسه، لا في لوحة الفصول (المرحلة 1ب)
  await page.locator('[data-chapter-book]').getByRole('button', { name: /اقرأ في الكتاب: أساسيات الضبط حول المعلم/ }).click();
  const seek = page.locator('[data-seek="found"]');
  await expect(seek).toContainText('اقرأ في هذا الباب قسم «أساسيات الضبط حول المعلم»');
  // يهبط على القسم نفسه ويعلّمه، لا على رأس الباب
  await expect(page.locator('[data-seek-mark]')).toBeAttached();
  await expect.poll(() => srv.calls.some((c) => c.action === 'handbook.chapter' && c.id === 'hb-ch4')).toBe(true);
  await seek.getByRole('button', { name: /عد إلى «سجل المخاطر/ }).click();
  await expect(page.getByRole('heading', { name: 'سجل المخاطر والافتراضات والاعتماديات' })).toBeVisible();
});

test('باب ليس في كتاب المشارك: تقول الإحالة ذلك صراحة، ولا تفتح بابًا آخر بصمت', async ({ page }) => {
  await open(page, server({ chapters: [{ id: 'other', dimension: 'impact', chapter_key: 'ch1', title: 'باب آخر', done: null }] }));
  await openRow(page, 'chapters');
  await page.getByRole('complementary', { name: 'خط الوثيقة' }).getByRole('button', { name: /سجل المخاطر/ }).first().click();
  await page.locator('[data-chapter-book]').getByRole('button', { name: /اقرأ في الكتاب/ }).click();
  await expect(page.locator('[data-seek="missing"]')).toContainText('ليس في كتابك في مستواك الحالي');
});

// صفحات الأدوات (تصور استقبال الأدوات v2، T3): زر في دليل الحقل يفتح الأداة على «كيف تبنيها»، و«عد» إلى الفصل نفسه
async function openToolLink(page) {
  await openRow(page, 'chapters');
  await page.getByRole('complementary', { name: 'خط الوثيقة' }).getByRole('button', { name: /سجل المخاطر/ }).first().click();
  const guide = page.locator('details.mf-guide').filter({ has: page.locator('[data-tool-open]') }).first();
  await guide.locator('summary').click();
  await guide.locator('[data-tool-open="M-T-risks"]').click();
}
test('صفحة الأداة من دليل الحقل: تهبط على بندها وتعلّمه، و«عد» يعيد إلى الفصل', async ({ page }) => {
  const srv = server({ tools: true });
  await open(page, srv);
  await openToolLink(page);
  await expect(page.locator('[data-tool-reader="M-T-risks"]')).toBeVisible();
  await expect(page.locator('[data-seek="tool"]')).toContainText('أداة: سجل المخاطر');
  await expect(page.locator('[data-seek-mark]')).toBeAttached();
  expect(srv.calls.some((c) => c.action === 'tools.get' && c.tool_id === 'M-T-risks' && c.via === 'field')).toBe(true);
  // حماية الكتاب نفسها: التحديد والطباعة ممنوعان على الصفحة (useBookProtection)
  await expect(page.locator('body')).toHaveClass(/protected/);
  // نص الأداة مقروء على الصفحة (قرار المالك 2026-12-24)
  await expect(page.getByText('خطوة تجريبية')).toBeVisible();
  await page.locator('[data-seek="tool"]').getByRole('button', { name: /عد إلى «سجل المخاطر/ }).click();
  await expect(page.getByRole('heading', { name: 'سجل المخاطر والافتراضات والاعتماديات' })).toBeVisible();
});
// ملحق الأدوات في الكتاب (T4): للدفعة المفعّل لها وحدها، والأداة تُطلب من الكتاب (via: 'book')، و«عد إلى الكتاب»
test('ملحق الأدوات في فهرس الكتاب يفتح الأداة، ولا يظهر لدفعة غير مفعّلة', async ({ page }) => {
  const srv = server({ appendix: true });
  await open(page, srv);
  await openRow(page, 'chapters');
  await page.getByRole('complementary', { name: 'خط الوثيقة' }).getByRole('button', { name: /سجل المخاطر/ }).first().click();
  await page.locator('[data-chapter-book]').getByRole('button', { name: /اقرأ في الكتاب/ }).click();
  await page.getByRole('button', { name: 'الفهرس' }).click();
  await page.getByRole('tab', { name: 'ملحق الأدوات' }).click();
  const appx = page.locator('[data-tools-appendix]');
  await expect(appx).toContainText('ملحق الأدوات');
  await appx.locator('[data-tool-page="M-T-risks"]').click();
  await expect(page.locator('[data-tool-reader="M-T-risks"]')).toBeVisible();
  await expect(page.locator('[data-seek="tool"]')).toContainText('ملحق الأدوات');
  await expect.poll(() => srv.calls.some((c) => c.action === 'tools.get' && c.via === 'book')).toBe(true);
  await page.locator('[data-seek="tool"]').getByRole('button', { name: 'عد إلى الكتاب' }).click();
  await expect(page.locator('[data-tools-appendix]')).toBeVisible();
});
test('بلا تفعيل الملحق: لا قسم له في فهرس الكتاب', async ({ page }) => {
  await open(page, server());
  await openRow(page, 'chapters');
  await page.getByRole('complementary', { name: 'خط الوثيقة' }).getByRole('button', { name: /سجل المخاطر/ }).first().click();
  await page.locator('[data-chapter-book]').getByRole('button', { name: /اقرأ في الكتاب/ }).click();
  await expect(page.locator('[data-seek="found"]')).toBeVisible();
  await page.getByRole('button', { name: 'الفهرس' }).click();
  await expect(page.getByRole('tab', { name: 'ملحق الأدوات' })).toHaveCount(0);
});
test('والميزة مطفأة: لا زر أداة ولا طلب للفهرس', async ({ page }) => {
  const srv = server();
  await open(page, srv);
  await openRow(page, 'chapters');
  await page.getByRole('complementary', { name: 'خط الوثيقة' }).getByRole('button', { name: /سجل المخاطر/ }).first().click();
  await expect(page.getByRole('heading', { name: 'سجل المخاطر والافتراضات والاعتماديات' })).toBeVisible();
  await expect(page.locator('[data-tool-open]')).toHaveCount(0);
  expect(srv.calls.some((c) => c.action === 'tools.index')).toBe(false);
});

// شكوى المالك 2026-11-30: «السابق والتالي» واضحان في كل فصل على الهاتف، وبطاقة خط الوثيقة سطر واحد لا يغطي عنوان الفصل
test.describe('السابق والتالي على iPhone 14', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  test('السابق والتالي بترتيب الفصول، والأول بلا سابق، والأخير يعود إلى الوثيقة، ولا تراكب', async ({ page }) => {
    await open(page, server());
    await openRow(page, 'chapters');
    await page.getByRole('complementary', { name: 'خط الوثيقة' }).getByRole('button', { name: /بطاقة المبادرة/ }).first().click();
    const nav = page.getByTestId('chapter-nav');
    await expect(nav.getByTestId('ch-prev')).toBeDisabled();
    await expect(page.locator('.sp-bar')).toContainText('الفصل 1 من 4');
    await nav.getByTestId('ch-next').click();
    await expect(page.getByRole('heading', { name: 'المبرر والبدائل' })).toBeVisible();
    await expect(page.locator('.sp-bar')).toContainText('الفصل 2 من 4');
    await nav.getByTestId('ch-prev').click();
    await expect(page.getByRole('heading', { name: 'بطاقة المبادرة' })).toBeVisible();
    const bar = await page.locator('.sp-bar').boundingBox();
    expect(bar.height).toBeLessThanOrEqual(60);
    const h = await page.getByRole('heading', { name: 'بطاقة المبادرة' }).boundingBox();
    expect(bar.y + bar.height <= h.y || h.y + h.height <= bar.y).toBe(true);
    for (let k = 0; k < 3; k++) await nav.getByTestId('ch-next').click();
    await expect(nav.getByTestId('ch-next')).toContainText('العودة إلى الوثيقة');
  });
  // المرحلة 1ب من تنضيج الكتاب: إحالة الفصل في رأسه، تُرى على الهاتف دون فتح لوحة الفصول المطوية
  test('زر الإحالة إلى الكتاب ظاهر في رأس الفصل على الهاتف، واللوحة مغلقة', async ({ page }) => {
    await open(page, server());
    await openRow(page, 'chapters');
    await openRow(page, 'chapters');
    await page.getByRole('complementary', { name: 'خط الوثيقة' }).getByRole('button', { name: /سجل المخاطر/ }).first().click();
    await expect(page.locator('#sp-panel.open')).toHaveCount(0);
    await expect(page.locator('[data-chapter-book]').getByRole('button', { name: /اقرأ في الكتاب/ })).toBeVisible();
  });
  // فجوة تحكيم المرحلة 1ب: الهبوط نفسه على الهاتف، للباب وللأداة. العلامة داخل الشاشة بعد الهبوط
  const inView = async (page) => {
    const m = page.locator('[data-seek-mark]');
    await expect(m).toBeAttached();
    await expect.poll(async () => { const b = await m.boundingBox(); return !!b && b.y >= 0 && b.y < 844; }, { timeout: 5000 }).toBe(true);
  };
  test('الهبوط على القسم المحال إليه على الهاتف: العلامة في الشاشة', async ({ page }) => {
    await open(page, server());
    await openRow(page, 'chapters');
    await openRow(page, 'chapters');
    await page.getByRole('complementary', { name: 'خط الوثيقة' }).getByRole('button', { name: /سجل المخاطر/ }).first().click();
    await page.locator('[data-chapter-book]').getByRole('button', { name: /اقرأ في الكتاب/ }).click();
    await inView(page);
  });
  test('الهبوط على بند الأداة على الهاتف: العلامة في الشاشة', async ({ page }) => {
    await open(page, server({ tools: true }));
    await openRow(page, 'chapters');
    await openToolLink(page);
    await expect(page.locator('[data-tool-reader="M-T-risks"]')).toBeVisible();
    await inView(page);
  });
  // تقرير المالك 2026-12-06: الشارة تحت حالة الفصل في اللوحة الضيقة، فلا تعصر العنوان كلمةً في كل سطر
  test('شارة الملاحظة تحت حالة الفصل في لوحة الفصول، والعنوان بعرض السطر', async ({ page }) => {
    await open(page, server());
    await openRow(page, 'chapters');
    const node = page.getByRole('complementary', { name: 'خط الوثيقة' }).locator('[data-chapter="options-analysis"]');
    const t = await node.locator('.sp-t').boundingBox();
    const st = await node.locator('.sp-st').boundingBox();
    const chip = await node.locator('.sp-check').boundingBox();
    expect(chip.y).toBeGreaterThanOrEqual(st.y + st.height - 1);
    // سطر واحد للعنوان «2. المبرر والبدائل»
    const lh = parseFloat(await node.locator('.sp-t').evaluate((e) => getComputedStyle(e).lineHeight)) || 24;
    expect(t.height).toBeLessThan(lh * 1.5);
  });
  // الانتقال ينتظر حفظًا صريحًا لما كُتب، ولا يُحمَّل الفصل التالي قبل رد الحفظ
  test('ما كُتب يُحفظ قبل الانتقال إلى الفصل التالي', async ({ page }) => {
    const srv = server();
    await open(page, srv);
    await openRow(page, 'chapters');
    await page.getByRole('complementary', { name: 'خط الوثيقة' }).getByRole('button', { name: /بطاقة المبادرة/ }).first().click();
    await page.locator('form textarea, form input[type="text"], form input:not([type])').first().fill('بند مكتوب');
    const nav = page.getByTestId('chapter-nav');
    await nav.getByTestId('ch-next').click();
    await expect(page.getByRole('heading', { name: 'المبرر والبدائل' })).toBeVisible();
    const iSave = srv.calls.findIndex((c) => c.action === 'models.save' && c.id === 'm1');
    const iLoad = srv.calls.findIndex((c) => c.action === 'models.get' && c.id === 'm2');
    expect(iSave).toBeGreaterThan(-1);
    expect(iSave).toBeLessThan(iLoad);
  });
  test('فشل الحفظ يبقي المشارك في الفصل ويقول له ذلك مع إعادة المحاولة', async ({ page }) => {
    const srv = server({ saveFail: true });
    await open(page, srv);
    await openRow(page, 'chapters');
    await page.getByRole('complementary', { name: 'خط الوثيقة' }).getByRole('button', { name: /بطاقة المبادرة/ }).first().click();
    await page.locator('form textarea, form input[type="text"], form input:not([type])').first().fill('بند مكتوب');
    await page.getByTestId('chapter-nav').getByTestId('ch-next').click();
    await expect(page.getByTestId('save-state')).toHaveAttribute('data-state', 'error');
    await expect(page.getByTestId('save-state')).toContainText('أعد المحاولة');
    await expect(page.getByTestId('chapter-leave-err')).toContainText('لم ننتقل');
    await expect(page.getByRole('heading', { name: 'بطاقة المبادرة' })).toBeVisible();
    expect(srv.calls.some((c) => c.action === 'models.get' && c.id === 'm2')).toBe(false);
  });
});

test('شريط العودة إلى الوثيقة على الهاتف: اسم فصل طويل لا يقع زره فوق نصه', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, server());
  await openRow(page, 'chapters');
  await page.getByRole('complementary', { name: 'خط الوثيقة' }).getByRole('button', { name: /سجل المخاطر/ }).first().click();
  await page.locator('[data-chapter-book]').getByRole('button', { name: /اقرأ في الكتاب/ }).click();
  const seek = page.locator('[data-seek="found"]');
  await expect(seek).toBeVisible();
  const [text, back, hide] = await Promise.all([seek.locator('.grow').boundingBox(), seek.locator('.br-gold').boundingBox(), seek.getByRole('button', { name: 'إخفاء' }).boundingBox()]);
  expect(text.width).toBeGreaterThan(240);
  expect(back.y).toBeGreaterThanOrEqual(text.y + text.height - 1);
  expect(hide.x + hide.width).toBeLessThanOrEqual(text.x + 1);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: test.info().outputPath('seek.png') });
});

test('«مبادرتك الآن» في «رحلتي» قبل فتح صفحة المبادرة: العنوان سطر والتقدم سطر تحته', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const srv = server();
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: srv.reply(JSON.parse(r.request().postData() || '{}')) }));
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_write_view', 'full'); localStorage.setItem('mi_leaders_session', 'tok-imap-000000000000000000000'); });
  await page.goto(APP);
  const now = page.locator('[data-initiative-now]');
  await now.scrollIntoViewIfNeeded();
  const [head, line] = [await now.locator('.ji-text > b').boundingBox(), await now.locator('.ji-text > span').boundingBox()];
  expect(line.y).toBeGreaterThanOrEqual(head.y + head.height - 1);
  await page.screenshot({ path: test.info().outputPath('home-now.png') });
});

test('صفحة الأداة على الهاتف: البند المقصود يهبط تحت الشريط الثابت لا خلفه', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await open(page, server({ tools: true }));
  await openRow(page, 'chapters');
  await openToolLink(page);
  const mark = page.locator('[data-seek-mark]'), strip = page.locator('[data-seek="tool"]');
  await expect(mark).toBeAttached();
  await expect.poll(async () => (await mark.boundingBox()).y - (await strip.boundingBox()).y - (await strip.boundingBox()).height).toBeGreaterThanOrEqual(0);
});
