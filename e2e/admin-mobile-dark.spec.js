// الوضع الداكن لطبقة الهاتف (admin-app/src/mobile-ui.css، كتلة phone-dark): يظهر حين يفضّل النظام الداكن مع العلم وعرض الهاتف معًا،
// والتلميح بتباين 4.5:1 على الأقل فوق سطحه. ولا يتغير بكسل واحد على الحاسوب ولا على الهاتف بلا العلم أيًّا كان تفضيل النظام.
// E2E_ADMIN_URL للتطوير المحلي وحده، كما في admin-desktop-visual.spec.js.
import { test, expect, devices } from '@playwright/test';

const ADMIN = process.env.E2E_ADMIN_URL || 'http://localhost:4303/';
const EMPTY = { success: true, contacts: [], orgs: [], unassigned: { total: 0, typed: [] }, participants: [], pending_approval: [], submitted: [], total: 0, late: 0, skipped: [], counts: {}, by_tab: {}, items: [], programs: [], cohorts: [], rows: [], flags: {}, passkeys: [], sessions: [], users: [] };
const OWNER = { name: 'مالك', email: 'o@x', role_id: 'admin', is_owner: true };
const FREEZE = '*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important;scroll-behavior:auto!important}';
const { defaultBrowserType, ...phone } = devices['iPhone 13'];

async function open(page, route, flag) {
  await page.clock.setFixedTime(new Date('2026-12-01T09:00:00+03:00'));
  await page.route(/^https?:\/\/(?!localhost)/, (r) => (/functions\/v1\//.test(r.request().url()) ? r.fulfill({ json: EMPTY }) : r.abort()));
  await page.goto(ADMIN);
  await page.evaluate(([u, on]) => {
    localStorage.clear();
    if (!on) localStorage.setItem(`mi_admin_mobile_ui:${u.email}`, 'off');
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: u, ts: Date.now() }));
  }, [OWNER, flag]);
  await page.goto(`${ADMIN}#/${route}`);
  await page.reload();
  await page.addStyleTag({ content: FREEZE });
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
}

// لون محسوب في المتصفح: rgb() أو rgba() أو color(srgb r g b / a) لما مزجه color-mix
const parse = (s) => { const n = s.match(/[\d.]+/g).map(Number); return s.startsWith('color(') ? [n[0] * 255, n[1] * 255, n[2] * 255, n[3] ?? 1] : n; };
// تباين لونين (والنص الشفاف ممزوج فوق سطحه المعتم)
const contrast = (fg, bg) => {
  const p = parse;
  const [r1, g1, b1, a = 1] = p(fg); const [r2, g2, b2] = p(bg);
  const mix = [r1, g1, b1].map((c, i) => c * a + [r2, g2, b2][i] * (1 - a));
  const L = (c) => { const v = c.map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const [x, y] = [L(mix), L([r2, g2, b2])].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

test.describe('الهاتف مع العلم وتفضيل الداكن', () => {
  test.use({ ...phone, colorScheme: 'dark' });

  test('اللوحة الداكنة على الصفحة والترويسة، والتلميح 4.5:1 فوق كل سطح يقع عليه', async ({ page }) => {
    await open(page, 'contacts', true);
    await expect.poll(async () => await page.evaluate(() => document.documentElement.getAttribute('data-mobile-ui'))).toBe('on');
    const s = await page.evaluate(() => {
      const cs = (el) => getComputedStyle(el);
      const b = cs(document.body);
      // أول سطح معتم تحت العنصر
      const alpha = (c) => c.match(/[\d.]+/g).map(Number)[3] ?? 1;
      const under = (el) => { for (let e = el; e; e = e.parentElement) { const c = cs(e).backgroundColor; if (alpha(c) === 1) return c; } return b.backgroundColor; };
      // عيّنة تلميح بلون --ink-light فوق سطح البطاقة
      const probe = document.createElement('small');
      probe.textContent = 'تلميح';
      probe.style.color = 'var(--ink-light)';
      const host = document.querySelector('.dash-body') || document.body;
      host.appendChild(probe);
      const hints = [...document.querySelectorAll('.dash-body *')].filter((e) => e.childElementCount === 0 && e.textContent.trim() && cs(e).color === cs(probe).color).slice(0, 40).map((e) => [cs(e).color, under(e)]);
      return { bodyBg: b.backgroundColor, bodyFg: b.color, scheme: b.colorScheme, header: cs(document.querySelector('.dash-header')).backgroundColor, headerFg: cs(document.querySelector('.dash-header')).color, hint: [cs(probe).color, under(probe)], hints };
    });
    expect(s.bodyBg).toBe('rgb(7, 19, 26)');
    expect(s.scheme).toBe('dark');
    // الترويسة ليل الهوية (--brand-night) كالقائمة الجانبية، أدكن من الصفحة تحتها، واسمها مقروء فوقها
    expect(s.header).toBe('rgb(6, 26, 32)');
    expect(contrast(s.headerFg, s.header)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(s.bodyFg, s.bodyBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(...s.hint)).toBeGreaterThanOrEqual(4.5);
    for (const [fg, bg] of s.hints) expect(contrast(fg, bg), `${fg} على ${bg}`).toBeGreaterThanOrEqual(4.5);
  });

  test('لا نص داكن على سطح داكن في الشاشات الرئيسة', async ({ page }) => {
    for (const r of ['contacts', 'leaders/participants', 'matrix/overview']) {
      await open(page, r, true);
      const bad = await page.evaluate((parseSrc) => {
        const cs = (el) => getComputedStyle(el);
        const p = new Function(`return ${parseSrc}`)();
        const L = (c) => { const v = c.slice(0, 3).map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
        const under = (el) => { for (let e = el; e; e = e.parentElement) { const c = p(cs(e).backgroundColor); if ((c[3] ?? 1) > 0.5) return c; } return p(cs(document.body).backgroundColor); };
        return [...document.querySelectorAll('body *')]
          .filter((e) => e.offsetParent && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && cs(e).visibility !== 'hidden' && +cs(e).opacity > 0.5)
          .map((e) => { const f = p(cs(e).color); const g = under(e); const [x, y] = [L(f), L(g)].sort((m, n) => n - m); return [(x + 0.05) / (y + 0.05), e.className, cs(e).color, `rgb(${g.slice(0, 3)})`]; })
          .filter(([c]) => c < 3).map(([c, ...rest]) => [c.toFixed(2), ...rest]);
      }, parse.toString());
      expect(bad, r).toEqual([]);
    }
  });
});

test.describe('لا أثر خارج العلم وعرض الهاتف', () => {
  const shot = async (browser, opts, route, flag) => {
    const ctx = await browser.newContext({ ...opts, timezoneId: 'Asia/Riyadh', locale: 'ar-SA', reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await open(page, route, flag);
    const png = await page.screenshot({ fullPage: true });
    await ctx.close();
    return png;
  };

  // تنعيم حواف خطوط المشهد فوق تدرجه يختلف أحيانًا بدرجة لون واحدة بين لقطتين للوضع نفسه، فيُعاد الزوج. والمساواة تامة كما هي:
  // أثر حقيقي للداكن يبقى في كل محاولة فلا يمر
  const same = (browser, opts, route, flag) => expect(async () => {
    const light = await shot(browser, { ...opts, colorScheme: 'light' }, route, flag);
    const dark = await shot(browser, { ...opts, colorScheme: 'dark' }, route, flag);
    expect(dark.equals(light), route).toBe(true);
  }).toPass({ timeout: 45e3, intervals: [0] });

  test('الحاسوب 1440×900 بالعلم: الداكن والفاتح بالبكسل نفسه', async ({ browser }) => {
    test.setTimeout(100e3);
    const desk = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
    for (const r of ['contacts', 'leaders/participants']) await same(browser, desk, r, true);
  });

  test('الهاتف بلا العلم: الداكن والفاتح بالبكسل نفسه', async ({ browser }) => {
    test.setTimeout(60e3);
    await same(browser, phone, 'contacts', false);
  });
});
