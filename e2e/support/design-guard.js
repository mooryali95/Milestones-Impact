// حارس التصميم: بعد كل اختبار في الملف الذي يستدعيه تُقاس الشاشة التي انتهى إليها، على الهاتف والحاسوب، بقواعد المالك الثابتة:
// فعل بارز واحد في مجال النظر، ولا تمرير جانبي، ولا شريط يغطي آخر الصفحة، ولا نص أصغر من 14 على الهاتف، ولا هدف لمس أقصر من 36.
// الاستعمال: guardDesign(test) بعد الاستيراد. يُضاف إلى ملف قائم فتُفحص حالاته الحقيقية ببياناته، بلا بيانات ثانية.
// المستثنى مسمّى في ALLOW وحده وبسببه؛ لا يُوسَّع لإسكات ملاحظة جديدة.
import { expect } from '@playwright/test';

export const ALLOW = {
  // غلاف الكتاب رسم مصغّر لصفحة مطبوعة، وعقد الرسوم والخرائط تسميات محاور
  text: '.sr-only, .visually-hidden, .bk-cover, .mb-face, svg, sup, sub, kbd',
  // مقاعد خريطة القاعة مرسومة بمقياس القاعة، ولكل مشارك بديله في القائمة تحتها
  touch: 'svg',
};

/* يعمل داخل الصفحة: يعيد مخالفاتها جملًا */
export function designFaults(allow) {
  const vw = innerWidth, vh = innerHeight, sy = scrollY, out = new Set();
  const shown = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && r.right > 0 && r.left < vw && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? r : null; };
  const fixed = (e) => { for (let n = e; n && n !== document.body; n = n.parentElement) if (getComputedStyle(n).position === 'fixed') return true; return false; };
  const name = (e) => (e.innerText || e.getAttribute('aria-label') || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
  const dialog = [...document.querySelectorAll('[role=dialog],[role=alertdialog],dialog[open]')].filter(shown).pop();
  const root = dialog || (allow.within && document.querySelector(allow.within)) || document.body;
  const controls = [...root.querySelectorAll('button,a[href],[role=button],[role=tab]')].map((e) => ({ e, r: shown(e) })).filter((x) => x.r);

  // الذهبي الممتلئ هو البارز في الهوية: أحمر عالٍ وأزرق منخفض. ما يتكرر في صفوف قائمة واحد لكل صف فلا يُعد
  const gold = controls.filter(({ e, r }) => {
    if (r.height < 34 || r.width < 60 || e.disabled || e.closest('li,tr')) return false;
    const c = getComputedStyle(e).backgroundColor.match(/[\d.]+/g)?.map(Number) || [];
    return (c[3] ?? 1) > 0.5 && c[0] > 170 && c[0] < 240 && c[2] < 130 && c[0] - c[2] > 60;
  });
  gold.forEach((a, i) => gold.slice(i + 1).forEach((b) => {
    if (fixed(a.e) || fixed(b.e) || Math.abs(a.r.top - b.r.top) < vh * 0.8) out.add(`فعلان بارزان معًا: «${name(a.e)}» و«${name(b.e)}»`);
  }));

  const wide = document.documentElement.scrollWidth - vw;
  if (wide > 1) out.add(`تمرير جانبي ${wide}px`);

  if (vw < 500) {
    for (const e of root.querySelectorAll('*')) {
      if (![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim().length > 1) || e.closest(allow.text)) continue;
      const size = parseFloat(getComputedStyle(e).fontSize);
      if (size < 13.5 && shown(e)) out.add(`نص ${size}px: ${e.tagName.toLowerCase()}.${String(e.className).slice(0, 30)} «${name(e).slice(0, 20)}»`);
    }
    for (const { e, r } of controls) {
      if (r.height >= 36 || e.closest(`p, small, label, ${allow.touch}`)) continue;
      const hit = getComputedStyle(e, '::after');
      if (hit.content === 'none' || hit.position !== 'absolute') out.add(`هدف لمس ${Math.round(r.height)}px: «${name(e)}»`);
    }
    const bars = [...document.body.querySelectorAll('*')].filter((e) => getComputedStyle(e).position === 'fixed').map(shown)
      .filter((r) => r && r.bottom > vh - 4 && r.height > 30 && r.height < 200 && r.width > vw * 0.8);
    if (bars.length && !dialog) {
      const free = document.documentElement.scrollHeight - Math.max(...bars.map((r) => r.height));
      const last = controls.filter((x) => !fixed(x.e)).sort((a, b) => b.r.bottom - a.r.bottom)[0];
      if (last && last.r.bottom + sy > free + 2) out.add(`الشريط السفلي يغطي «${name(last.e)}» في آخر الصفحة`);
    }
  }
  return [...out];
}

// on: عنوان الشاشات التي يخصها الملف، حين ينتهي بعض اختباراته في شاشة غيرها.
// within: مجال الشاشة نفسها، حين يكون الإطار حولها (الشريط والقائمة) شاشة أخرى بحارسها
export function guardDesign(test, { on = /^http/, within = '' } = {}) {
  test.afterEach(async ({ page }, info) => {
    if (info.status !== info.expectedStatus || page.isClosed() || !page.url().startsWith('http') || !on.test(page.url())) return;
    const cdp = await page.context().newCDPSession(page);
    const found = [];
    for (const [width, height, mobile] of [[390, 844, true], [1440, 900, false]]) {
      await page.setViewportSize({ width, height });
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
      // المقاس الجديد يُرسم وتنتهي حركته القصيرة قبل القياس
      await page.waitForTimeout(250);
      found.push(...(await page.evaluate(designFaults, { ...ALLOW, within })).map((x) => `${mobile ? 'الهاتف' : 'الحاسوب'}: ${x}`));
    }
    expect(found, 'مخالفات تصميم في الشاشة التي انتهى إليها الاختبار').toEqual([]);
  });
}
