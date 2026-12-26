// مرافق بناء المبادرة (4ج): اكتشاف المبادرة قبل البطاقة، وحجب المالك للمبادرات المحلولة كاملة
// التصور: docs/content/2026-11-14-تصور-مرافق-بناء-المبادرة-v1.md
import { test, expect } from '@playwright/test';

const APP = 'http://localhost:4304/';
const CHARTER = { id: 'm-charter', key: 'initiative-charter', title: 'بطاقة المبادرة', icon: '◆', dimension: 'milestone', complete: false, missing: 6, status: null };
// الخادم يرسل مستوى المشارك في إطار كل فصل (sections[].level)، ومنه أسئلة الاكتشاف (لا مستوى ملخص)
const charterAt = (level) => ({ ...CHARTER, level });

function server({ level = 'beginner', initiative = null, card = 'none', examples } = {}) {
  const calls = [];
  const charterModel = { id: 'm-charter', key: 'initiative-charter', dimension: 'milestone', title_ar: 'بطاقة المبادرة', points: 20, min_level: 'beginner', capstone_sort: 10, level,
    fields: [{ key: 'title', type: 'text', label: 'اسم المبادرة', required: true }, { key: 'problem', type: 'textarea', label: 'المشكلة أو الفرصة بالأرقام', required: true },
      { key: 'objective', type: 'textarea', label: 'الهدف الأعلى الذي تخدمه مبادرتك', required: true }, { key: 'first_step', type: 'textarea', label: 'خطوتك الأولى خلال 30 يومًا: ما هي، ومع من', required: false }] };
  let saved = { objective: 'هدف كتبه المشارك من قبل' };
  const capstone = () => ({
    success: true, initiative, scope: 'project', scope_title: 'مشروع', level, track: null,
    capstone: { status: 'draft', status_title: 'قيد البناء', summary: '' },
    sections: [charterAt(level)], checks: [], readiness: 0, ready_min: 80, card: { state: card, sla: 'يومي عمل' },
    can_submit: false, blocker: 'فصول لم تكتمل', rubric: [], examples,
  });
  const me = {
    success: true,
    participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled' },
    profile: { full_name: 'سارة الأحمد', approved: true, level, track: { title: 'مسار التنفيذ المؤثر' }, work_scope: 'project' },
    journey: [['profile', 'الملف الشخصي', 'admission', 'done'], ['assessment', 'تحديد المستوى', 'admission', 'done'], ['training', 'التدريب', 'qualification', 'active']]
      .map(([key, title_ar, phase, status]) => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 })), progress: 80, passkeys: 1, prompt_passkey: false,
  };
  const reply = (b) => {
    calls.push(b);
    switch (b.action) {
      case 'me': return me;
      case 'capstone.get': return capstone();
      case 'models.get': return { success: true, model: charterModel, submission: { status: 'draft', answers: saved }, initiative: null, imports: {}, capstone: { status: 'draft', locked: false } };
      case 'models.save': saved = b.answers; return { success: true, submission: { status: 'draft', answers: saved } };
      case 'certificate': return { success: true, certificate: null };
      default: return { success: true };
    }
  };
  return { calls, reply };
}

async function open(page, srv) {
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: srv.reply(JSON.parse(r.request().postData() || '{}')) }));
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-discovery-00000000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
}

const next = (disc, name = 'التالي') => disc.getByRole('button', { name, exact: true }).click();
// شاشة لكل معيار، بترتيب معايير البطاقة: واقعية، وبحجمها، ولها صاحب قرار، وتُقاس
const judge = async (disc, answers) => { for (const yes of answers) { await disc.getByText(yes ? 'نعم' : 'ليس بعد', { exact: true }).click(); await next(disc); } };

test('التأسيسي: سؤال في كل شاشة، من أفكاره إلى مسودة البطاقة، دون الكتابة فوق ما فيها', async ({ page }) => {
  const srv = server();
  await open(page, srv);
  const disc = page.getByRole('region', { name: 'ابدأ من فكرة' });
  await expect(disc.getByRole('heading', { name: 'ما الذي تراه حولك ويستحق أن يتغير؟' })).toBeVisible();
  await expect(disc.getByText('مثال: تجديد الترخيص')).toBeVisible();
  // شاشة الدخول وحدها يبقى معها شريط التنقل
  await disc.getByRole('textbox').fill('تجديد الترخيص يأخذ أسبوعين ويحتاج زيارة');
  await page.screenshot({ path: test.info().outputPath('disc-1.png'), animations: 'disabled' });
  await next(disc);
  await expect(disc.getByRole('button', { name: 'تكفيني واحدة' })).toBeVisible();
  await disc.getByRole('textbox').fill('تقارير الأداء الشهرية تُجمع يدويًا');
  await next(disc);
  await next(disc, 'تكفيني اثنتان');
  await expect(disc.getByText('هذه معايير المستشار نفسها')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('disc-2.png'), animations: 'disabled' });
  await judge(disc, [false, false, false, true, false, false, false, true]);
  // تعادل دون الحد: لا «أنسب»، والسطر يقول ذلك
  await expect(disc.getByRole('heading', { name: 'أي فكرة تختار؟' })).toBeVisible();
  await expect(disc).toContainText('لم تبلغ أي فكرة 3 معايير بعد');
  await expect(disc.getByRole('button', { name: 'أختارها' })).toBeDisabled();
  // «السابق» يعيد إلى المعايير بما أجاب
  for (let i = 0; i < 8; i += 1) await next(disc, 'السابق');
  await expect(disc.getByRole('radio', { name: 'ليس بعد' })).toBeChecked();
  await judge(disc, [true, true, true, true]);
  for (let i = 0; i < 4; i += 1) await next(disc);
  await expect(disc.getByRole('heading', { name: 'هذه أنسب أفكارك' })).toBeVisible();
  await expect(disc.getByRole('radio', { name: /تجديد الترخيص.*4 من 4/ })).toBeChecked();
  await page.screenshot({ path: test.info().outputPath('disc-3.png'), animations: 'disabled' });
  await next(disc, 'أختارها');
  await expect(disc.getByRole('textbox')).toHaveValue('تجديد الترخيص يأخذ أسبوعين ويحتاج زيارة');
  await disc.getByRole('textbox').fill('تجديد الترخيص في يوم واحد');
  await next(disc);
  await expect(disc.getByRole('heading', { name: /من المستفيد أو المتأثر/ })).toBeVisible();
  await disc.getByRole('textbox').fill('1,200 مستفيد شهريًا');
  await next(disc);
  await expect(disc.getByText('مثال: متوسط الإنجاز 9 أيام')).toBeVisible();
  await disc.getByRole('textbox').fill('9 أيام (نظام الطلبات)');
  await next(disc);
  await expect(disc.getByRole('heading', { name: 'هذه مسودة بطاقتك' })).toBeVisible();
  // بقية أسئلة مستواه اختيارية هنا، فلا يضيع سؤال قائم
  await disc.getByText('ما خطوتك الأولى خلال 30 يومًا، ومع من؟').click();
  await disc.getByRole('textbox', { name: /ما خطوتك الأولى/ }).fill('اجتماع مع مالك البيانات');
  await page.screenshot({ path: test.info().outputPath('disc-4.png'), animations: 'disabled' });
  await next(disc, 'افتح بطاقتي');

  await expect.poll(() => srv.calls.find((c) => c.action === 'models.save')).toBeTruthy();
  const save = srv.calls.find((c) => c.action === 'models.save');
  expect(save).toMatchObject({ id: 'm-charter', submit: false });
  expect(save.answers).toMatchObject({
    title: 'تجديد الترخيص في يوم واحد', objective: 'هدف كتبه المشارك من قبل', first_step: 'اجتماع مع مالك البيانات',
    // نثر بلا عناوين (#811): هذه البطاقة بلا حقل beneficiaries، فيبقى المستفيدون في المشكلة جملة
    problem: 'تجديد الترخيص يأخذ أسبوعين ويحتاج زيارة. ويتأثر بها 1,200 مستفيد شهريًا. ويُعرف حجمها من 9 أيام (نظام الطلبات).',
  });
  // تُفتح البطاقة نفسها ليكمل فيها
  await expect(page.getByRole('heading', { name: 'بطاقة المبادرة' })).toBeVisible();
});

test('المتقدم: أسئلة استراتيجية بلا أمثلة، والتنبيه دون ثلاثة معايير، ومن لديه مبادرة يذهب إلى بطاقتها', async ({ page }) => {
  await open(page, server({ level: 'advanced' }));
  const disc = page.getByRole('region', { name: 'ابدأ من فكرة' });
  await disc.getByRole('textbox').fill('انتظار العيادات طويل');
  await next(disc);
  await next(disc, 'تكفيني واحدة');
  await judge(disc, [true, false, false, false]);
  await expect(disc.getByText('أقل من ثلاثة معايير')).toBeVisible();
  await next(disc, 'أختارها');
  await next(disc);
  await expect(disc.getByRole('heading', { name: /ما القرار الذي تريد أن يتخذه صاحب القرار/ })).toBeVisible();
  await expect(disc.getByText(/^مثال:/)).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await disc.getByRole('button', { name: 'لدي مبادرة، أكتب بطاقتها' }).click();
  await expect(page.getByRole('heading', { name: 'بطاقة المبادرة' })).toBeVisible();
});

test('لا اكتشاف بعد تسمية المبادرة أو تسليم البطاقة', async ({ page }) => {
  await open(page, server({ initiative: 'مبادرة مسماة', card: 'waiting' }));
  await expect(page.getByRole('heading', { name: 'مبادرة مسماة' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'ابدأ من فكرة' })).toHaveCount(0);
});

test('المالك حجب المبادرات المحلولة كاملة: لا بطاقة «مبادرة محلولة كاملة»، وحجب قطاع يبقي الآخر', async ({ page }) => {
  await open(page, server({ initiative: 'مبادرة مسماة', card: 'waiting', examples: { field: true, doc: false, sectors: ['gov', 'health'] } }));
  await expect(page.getByRole('heading', { name: 'مبادرة مسماة' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'مبادرة محلولة كاملة' })).toHaveCount(0);
});

test('حجب مثال الصحة: يبقى مثال الخدمات الحكومية وحده', async ({ page }) => {
  await open(page, server({ initiative: 'مبادرة مسماة', card: 'waiting', examples: { field: true, doc: true, sectors: ['gov'] } }));
  // المثال المحلول بين ملحقات الوثيقة المطوية تحت الخط («الوثيقة الحية»)
  await page.locator('details[data-row="more"] > summary').click();
  await page.locator('.cp-fold > summary').click();
  const ex = page.getByRole('region', { name: 'مبادرة محلولة كاملة' });
  await expect(ex.getByRole('button', { name: 'مثال الخدمات الحكومية' })).toBeVisible();
  await expect(ex.getByRole('button', { name: 'مثال الصحة' })).toHaveCount(0);
});
