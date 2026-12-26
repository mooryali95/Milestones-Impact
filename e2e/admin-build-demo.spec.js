// «شاهد كيف تُبنى رحلة»: (1) المثال نفسه على الشاشات الحقيقية بالحاسوب والهاتف، فيُتحقق أن كل زر تسميه خطوة من العرض هو اسمه على
// الشاشة، وأن أرقامها ما تعرضه اللوحة؛ وبـ BUILD_DEMO_SHOTS=1 تُلتقط الشاشات ومواضع الأزرار إلى admin-app/src/build-demo.
// (2) العرض نفسه: يُمشى بالضغط على ما يضيء إلى آخره. الخادم المحلي: http://localhost:4303 (scripts/ops/e2e-groups.mjs)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { boardScene } from './support/board-scene.js';
import { chapterStart, DEMO_CHAPTERS, DEMO_STEPS } from '../admin-app/src/build-demo.js';

const DIR = 'admin-app/src/build-demo';
const SHOTS = !!process.env.BUILD_DEMO_SHOTS;
const SIZES = { d: { width: 1280, height: 800, scale: 1.5 }, m: { width: 390, height: 780, scale: 2 } };
const pick = (box, q, o) => box.getByRole('group', { name: q }).getByRole('radio', { name: o }).check();
test.describe.configure({ mode: 'parallel' });

for (const [kind, { width, height, scale }] of Object.entries(SIZES)) test.describe(kind === 'd' ? 'الحاسوب' : 'الهاتف', () => {
  test.use({ deviceScaleFactor: SHOTS || process.env.DEMO_LOOK ? scale : 1 });
  test('المثال على الشاشات الحقيقية هو ما يقوله العرض', async ({ page, context }) => {
    test.setTimeout(90_000);
    page.setDefaultTimeout(10_000);
    /** @type {Record<string, any>} */
    const extra = {};
    const at = {}, seen = [];
    const st = await boardScene(page, { hash: '#/leaders/programs', width, extra });
    await page.setViewportSize({ width, height });
    await expect(page.getByRole('heading', { name: 'البرامج', exact: true })).toBeVisible();
    const encoder = SHOTS ? await context.newPage() : null;
    // الهدف وسط الشاشة لا تحت الرأس المثبت ولا شريط الحفظ، ثم الخطوة: اسم زرها من العرض هو اسمه هنا
    const frame = async (key, target) => {
      const step = DEMO_STEPS[seen.length];
      expect(step.key, 'ترتيب العرض هو ترتيب المثال').toBe(key);
      seen.push(key);
      if (step.act) expect(step.title, `زر الخطوة ${key}`).toContain(`«${(await target.innerText()).replace(/^\d+\.\s*/, '').trim()}»`);
      if (!encoder) return;
      await target.scrollIntoViewIfNeeded();
      await target.evaluate((x) => { const r = x.getBoundingClientRect(); if (r.top < 70 || r.bottom > innerHeight - 90) x.scrollIntoView({ block: 'center' }); });
      await page.waitForTimeout(450);
      const b = await target.boundingBox();
      at[key] = [b.x / width, b.y / height, b.width / width, b.height / height].map((v) => Number(v.toFixed(4)));
      const png = (await page.screenshot()).toString('base64');
      const webp = await encoder.evaluate(async (data) => {
        const im = new Image(); im.src = `data:image/png;base64,${data}`; await im.decode();
        const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0);
        return c.toDataURL('image/webp', 0.8).split(',')[1];
      }, png);
      writeFileSync(`${DIR}/${kind}-${key}.webp`, Buffer.from(webp, 'base64'));
    };

    // أنشئ
    const fresh = page.getByRole('button', { name: 'برنامج جديد', exact: true });
    if (kind === 'm') await page.getByRole('button', { name: 'المزيد', exact: true }).click();
    await frame('new', fresh);
    await fresh.click();
    const dlg = page.getByTestId('new-program');
    await dlg.locator('#np-name').fill('قادة المبادرات');
    const help = dlg.getByTestId('help-choose');
    const ask3 = help.getByRole('button', { name: 'ساعدني أختار' });
    await frame('help', ask3);
    await ask3.click();
    await pick(help, 'من المشاركون؟', 'مستويات متفاوتة، أو لا أعرف بعد');
    await pick(help, 'كم أسبوعًا عندك للتأهيل؟', 'نحو 10 أسابيع');
    await pick(help, 'أي محتوى تريد؟', /المحتوى المعتمد/);
    await expect(help.locator('.hc-pick')).toContainText('5 سبرنتات في 10 أسابيع');
    const use = help.getByRole('button', { name: 'اختر هذا' });
    await frame('pick', use);
    await use.click();
    const create = dlg.getByRole('button', { name: 'أنشئ وافتح اللوحة' });
    await frame('create', create);
    await create.click();

    // اقرأ
    const state = page.getByTestId('sb-state');
    await expect(state).toHaveText('منشور، النسخة 1');
    if (SHOTS) await expect(page.getByText('أُنشئ البرنامج')).toHaveCount(0, { timeout: 15_000 });
    await frame('count', page.locator('.sb-set > *').first());
    if (kind === 'm') await page.locator('.sb-view summary').click();   // مطوي في الهاتف، ويبقى مفتوحًا بعدها
    const level = (dim, name) => page.getByRole('group', { name: `مستوى ${dim}` }).getByRole('button', { name });
    const low = level('المشروعات', 'تأسيسي');
    await frame('eye', low);
    await low.click();
    const gets = page.getByTestId('sb-result');
    await expect(gets).toContainText('لهذا المشارك 3 من 5');
    expect(DEMO_STEPS[seen.length].title).toContain('3 سبرنتات من 5');
    await frame('gets', gets);
    for (const dim of ['المشروعات', 'الأثر', 'القيادة']) await level(dim, 'احترافي').click();
    await expect(gets).toContainText('لهذا المشارك 5 من 5');
    await page.getByRole('button', { name: 'كل المحتوى' }).click();

    // عدّل
    const q = page.getByLabel('سؤال «الجدوى»');
    await q.fill('ما المشكلة التي نحلها، ولمن؟');
    await q.blur();
    await frame('ask', q);
    const card = page.locator('.sb-col').nth(1).locator('.sb-card', { hasText: 'مصفوفة المسؤوليات' });
    await card.locator('.sb-card-m').click();
    const move = card.getByRole('button', { name: 'انقل' });
    await frame('card', move);
    await move.click();
    const to = page.getByTestId('sb-move').getByRole('button', { name: /3\. الضبط/ });
    await frame('move', to);
    await to.click();
    await expect(state).toHaveText('تعديلات لم تُحفظ');
    const save = page.getByRole('button', { name: 'حفظ', exact: true });
    await frame('save', save);
    await save.click();
    await expect(state).toHaveText('محفوظ ولم يُنشر');

    // انشر
    const review = page.getByRole('button', { name: 'راجع وانشر' });
    await frame('review', review);
    await review.click();
    const pub = page.getByTestId('sb-publish');
    await expect(pub).toContainText('سبرنتات تغيّرت: الجدوى');
    const publish = pub.getByRole('button', { name: 'انشر النسخة 2' });
    await frame('publish', publish);
    await publish.click();
    await expect(pub).toContainText('النسخة 2 جاهزة للدفعات');

    // الدفعة
    const id = Object.keys(st.boards).find((k) => !['pa', 'pb'].includes(k));
    extra['admin.programs'] = {
      success: true, team_ready: true, cohorts: [],
      programs: [{ id, name: 'قادة المبادرات', is_default: true, requirements: st.boards[id].requirements.length, sprints: 5, versions: st.versions[id].map(({ data: _d, ...v }) => v) }],
      organizations: [{ id: 'o1', name: 'جهة المثال', status: 'active', seats: null, seats_used: 0, default_advisor: null, auto_cohort: null }],
    };
    const cohort = pub.getByRole('button', { name: 'أنشئ دفعة' });
    await frame('cohort', cohort);
    await cohort.click();
    const wiz = page.getByRole('dialog', { name: 'دفعة جديدة' });
    await wiz.getByRole('combobox', { name: 'الجهة' }).selectOption('o1');
    await wiz.getByRole('button', { name: 'التالي' }).click();
    await wiz.getByRole('button', { name: 'التالي' }).click();
    await wiz.getByLabel('تبدأ').fill('2027-02-07');
    await wiz.getByLabel('تنتهي').fill('2027-06-30');
    await wiz.getByRole('button', { name: 'التالي' }).click();
    await expect(wiz).toContainText('قادة المبادرات · النسخة 2');
    const left = wiz.getByTestId('wiz-left');
    await expect(left).toContainText('المستشار والفريق');
    await expect(left).toContainText('شارك رابط تسجيل الجهة');
    await page.mouse.move(2, 2);
    await frame('left', left);
    expect(seen).toEqual(DEMO_STEPS.map((s) => s.key));
    if (SHOTS) writeFileSync(`${DIR}/boxes-${kind}.json`, `${JSON.stringify({ ratio: height / width, at }, null, 1)}\n`);
  });

  test('العرض: يُمشى بالضغط على ما يضيء إلى آخره، ثم يبدأ برنامجًا', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const st = await boardScene(page, { hash: '#/leaders/programs', width });
    await page.setViewportSize({ width, height });
    const open = page.getByRole('button', { name: 'شاهد كيف تُبنى رحلة' });
    await expect(page.getByRole('heading', { name: 'البرامج', exact: true })).toBeVisible();
    if (kind === 'm') await page.getByRole('button', { name: 'المزيد', exact: true }).click();
    await open.click();
    const demo = page.getByTestId('build-demo');
    const calls = st.calls.length;
    const hot = page.getByTestId('bd-hot');
    const n = demo.locator('.bd-n');
    for (const [i, s] of DEMO_STEPS.entries()) {
      await expect(n).toHaveText(`${i + 1} من ${DEMO_STEPS.length}`);
      await expect(demo.getByRole('heading', { level: 3 })).toHaveText(s.title);
      await expect(hot).toBeVisible();
      await page.waitForTimeout(900);   // الكاميرا تستقر
      const [h, a] = [await hot.boundingBox(), await demo.locator('.bd-stage').boundingBox()];
      expect(h.x >= a.x - 6 && h.y >= a.y - 6 && h.x + h.width <= a.x + a.width + 6 && h.y + h.height <= a.y + a.height + 6, `ما يضيء في ${s.key} ظاهر كله`).toBe(true);
      expect(await demo.evaluate((x) => x.scrollWidth <= x.clientWidth && x.scrollHeight <= x.clientHeight), `لا تجاوز في ${s.key}`).toBe(true);
      if (process.env.DEMO_LOOK) await page.screenshot({ path: `${process.env.DEMO_LOOK}/${kind}-${i}.png` });
      if (i === DEMO_STEPS.length - 1) break;
      if (s.act) await page.mouse.click(h.x + h.width / 2, h.y + h.height / 2);
      else await demo.getByRole('button', { name: 'التالي' }).click();
    }
    expect(st.calls.length, 'العرض لا يطلب من الخادم شيئًا').toBe(calls);
    await demo.getByRole('button', { name: 'ابدأ برنامجك' }).click();
    await expect(demo).toHaveCount(0);
    await expect(page.getByTestId('new-program')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('العرض: الأسهم والسحب والفصول، والضغط في غير الموضع لا ينقل، وEscape يعيد إلى اللوحة', async ({ page }) => {
    await boardScene(page, { width });
    await page.setViewportSize({ width, height });
    const open = page.getByRole('button', { name: 'شاهد كيف تُبنى', exact: true });
    await open.click();
    const demo = page.getByTestId('build-demo');
    const n = demo.locator('.bd-n');
    const hot = page.getByTestId('bd-hot');
    await expect(hot).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await expect(n).toHaveText('2 من 15');
    // «السابق» إلى الأولى: التركيز باقٍ والأسهم تعمل، والموضع نفسه يتقدم بضغطتين
    await demo.getByRole('button', { name: 'السابق' }).click();
    await expect(n).toHaveText('1 من 15');
    await page.keyboard.press('ArrowLeft');
    await expect(n).toHaveText('2 من 15');
    await page.keyboard.press('ArrowRight');
    await expect(n).toHaveText('1 من 15');
    const b = await demo.getByRole('button', { name: 'التالي' }).boundingBox();
    for (const k of [2, 3]) { await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await expect(n).toHaveText(`${k} من 15`); }
    await demo.getByRole('navigation').getByRole('button', { name: DEMO_CHAPTERS[0], exact: true }).click();
    await expect(n).toHaveText('1 من 15');
    await expect(hot).toBeVisible();
    const a = await demo.locator('.bd-stage').boundingBox();
    await page.mouse.click(a.x + a.width - 8, a.y + 8);
    await expect(n).toHaveText('1 من 15');
    await page.mouse.move(a.x + 60, a.y + 60); await page.mouse.down(); await page.mouse.move(a.x + 180, a.y + 62, { steps: 4 }); await page.mouse.up();
    await expect(n).toHaveText('2 من 15');
    for (const [k, c] of DEMO_CHAPTERS.entries()) {
      await demo.getByRole('navigation').getByRole('button', { name: c, exact: true }).click();
      await expect(n).toHaveText(`${chapterStart(k) + 1} من 15`);
    }
    await demo.getByRole('button', { name: 'التالي' }).dblclick();   // ضغطة زائدة لا تغلق آخر خطوة
    await expect(demo.getByRole('button', { name: 'ارجع إلى اللوحة' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(demo).toHaveCount(0);
    await expect(open).toBeFocused();
    await expect(page.getByTestId('sprint-board')).toBeVisible();
  });
});

test('التشغيل التلقائي ينقل وحده ويتوقف بطلب', async ({ page }) => {
  await page.clock.install();
  await boardScene(page);
  await page.getByRole('button', { name: 'شاهد كيف تُبنى', exact: true }).click();
  const demo = page.getByTestId('build-demo');
  await expect(page.getByTestId('bd-hot')).toBeVisible();
  await demo.getByRole('button', { name: 'تشغيل' }).click();
  await page.clock.runFor(12_000);
  await expect(demo.locator('.bd-n')).toHaveText('2 من 15');
  await demo.getByRole('button', { name: 'أوقف' }).click();
  await page.clock.runFor(30_000);
  await expect(demo.locator('.bd-n')).toHaveText('2 من 15');
});

test('شاشة تتأخر: يُقال ذلك ولا يسبق التشغيل صورته، وشاشة تتعذر: النص والتنقل باقيان', async ({ page }) => {
  await boardScene(page);
  let release = () => {};
  const gate = new Promise((ok) => { release = () => ok(undefined); });
  await page.route(/d-ask-.*\.webp/, async (r) => { await gate; await r.continue(); });
  await page.route(/d-review-.*\.webp/, (r) => r.abort());
  await page.getByRole('button', { name: 'شاهد كيف تُبنى', exact: true }).click();
  const demo = page.getByTestId('build-demo');
  const chapter = (name) => demo.getByRole('navigation').getByRole('button', { name, exact: true }).click();
  await chapter('عدّل');
  await expect(demo.getByRole('status')).toHaveText('جارٍ تحميل الشاشة');
  await expect(page.getByTestId('bd-hot')).toBeHidden();
  release();
  await expect(page.getByTestId('bd-hot')).toBeVisible();
  await expect(demo.getByRole('status')).toHaveCount(0);
  await chapter('انشر');
  await expect(demo.getByRole('alert')).toContainText('تعذّر تحميل الشاشة');
  await demo.getByRole('button', { name: 'التالي' }).click();
  await expect(page.getByTestId('bd-hot')).toBeVisible();
});

test('المقاسات الضيقة: ما يضيء ظاهر كله ومقروء، بلا تجاوز', async ({ page }) => {
  await boardScene(page);
  await page.getByRole('button', { name: 'شاهد كيف تُبنى', exact: true }).click();
  const demo = page.getByTestId('build-demo');
  for (const [w, h] of [[844, 390], [720, 450], [667, 375], [320, 568], [1024, 640]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const c of DEMO_CHAPTERS) {
      await demo.getByRole('navigation').getByRole('button', { name: c, exact: true }).click();
      if (c === 'الدفعة') await demo.getByRole('button', { name: 'التالي' }).click();
      await expect(page.getByTestId('bd-hot')).toBeVisible();
      await expect.poll(() => demo.evaluate((x) => {
        const a = x.querySelector('.bd-hot').getBoundingClientRect(), s = x.querySelector('.bd-stage').getBoundingClientRect();
        return a.top >= s.top - 6 && a.bottom <= s.bottom + 6 && a.left >= s.left - 6 && a.right <= s.right + 6 && x.scrollWidth <= x.clientWidth && x.scrollHeight <= x.clientHeight;
      }), `${w}×${h} ${c}`).toBe(true);
    }
  }
});

test('لكل خطوة شاشتها وموضعها للحاسوب والهاتف', () => {
  for (const kind of Object.keys(SIZES)) {
    const { at } = JSON.parse(readFileSync(`${DIR}/boxes-${kind}.json`, 'utf8'));
    expect(Object.keys(at)).toEqual(DEMO_STEPS.map((s) => s.key));
    for (const s of DEMO_STEPS) expect(existsSync(`${DIR}/${kind}-${s.key}.webp`), `${kind}-${s.key}`).toBe(true);
  }
});

test('طبقة الهاتف: زر الرجوع يغلق العرض ويبقي الصفحة، والإغلاق يعيد التركيز إلى «المزيد»', async ({ page }) => {
  await boardScene(page, { hash: '#/leaders/programs', width: 390 });
  const user = { name: 'مالك', email: 'o@x', role_id: 'admin', is_owner: true };
  await page.evaluate((u) => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: u, ts: Date.now() })); localStorage.setItem(`mi_admin_mobile_ui:${u.email}`, 'on'); }, user);
  await page.reload();
  await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-mobile-ui'))).toBe('on');
  const more = page.locator('.stg-links').getByRole('button', { name: 'المزيد', exact: true });   // وفي شريط الهاتف «المزيد» آخر
  const demo = page.getByTestId('build-demo');
  const url = page.url();
  for (const close of [() => page.goBack(), () => demo.getByRole('button', { name: 'أغلق العرض' }).click()]) {
    await more.click();
    await page.getByRole('button', { name: 'شاهد كيف تُبنى رحلة' }).click();
    await demo.getByRole('button', { name: 'التالي' }).click();
    await close();
    await expect(demo).toHaveCount(0);
    await expect(page).toHaveURL(url);
    await expect(more).toBeFocused();
  }
  // نهاية العرض تفتح البرنامج الجديد، والرجوع يغلقه هو
  await more.click();
  await page.getByRole('button', { name: 'شاهد كيف تُبنى رحلة' }).click();
  await demo.getByRole('navigation').getByRole('button', { name: 'الدفعة', exact: true }).click();
  await demo.getByRole('button', { name: 'التالي' }).click();
  await expect(demo.locator('.bd-n')).toHaveText('15 من 15');
  await expect(async () => { await demo.getByRole('button', { name: 'ابدأ برنامجك' }).click({ timeout: 1000 }); await expect(demo).toHaveCount(0, { timeout: 800 }); }).toPass();
  await expect(page.getByTestId('new-program')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('new-program')).toHaveCount(0);
  await expect(page).toHaveURL(url);
});
