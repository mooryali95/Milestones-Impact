// سكربت القياس (shared/js/analytics.js) بعد قرار «العمود الأوسط» 2026-11-29: احترام DNT وGPC، والجامع طريق وحيد مع UTM
// وعلمي webdriver/languages، ولا طلب إلى /rest/v1/page_views أبدًا (أُغلق إدراج anon بترحيل 20261212150000): بلا جامع لا شيء،
// وفشل الجامع (400/404/429/503/شبكة) يسقط صامتًا، والنسخ مطابقة للمصدر.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const root = join(__dirname, '../..');
const SRC = readFileSync(join(root, 'shared/js/analytics.js'), 'utf8');
const HEADER = '// ══ Auto-generated from shared/js — edit the source there, not this copy. ══\n';

function run({ collect = '', fail = false, dnt = null, gpc = false, status = 204, search = '', test = true, script = '<script data-site="mi-home" data-spa></script>' } = {}) {
  // نسخ السكربت من تشغيلات سابقة تبقى مستمعاتها على window: pagehide واحد يُفرغ ما عندها فتسكت بعده (miTrackView لم يعد لها)
  window.dispatchEvent(new Event('pagehide'));
  const calls = [];
  // المضيف في jsdom localhost، وهو خارج المضيفات المقيسة: الاختبار وحده يتجاوز الحارس صراحة
  if (test) window.__MI_ANALYTICS_TEST__ = true; else delete window.__MI_ANALYTICS_TEST__;
  navigator.sendBeacon = vi.fn((url, blob) => { calls.push({ url: String(url), beacon: blob }); return true; });
  window.fetch = vi.fn(async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body), headers: init.headers });
    if (fail) throw new TypeError('Failed to fetch');
    return { ok: status < 300, status };
  });
  Object.defineProperty(navigator, 'doNotTrack', { value: dnt, configurable: true });
  Object.defineProperty(navigator, 'globalPrivacyControl', { value: gpc, configurable: true });
  history.replaceState(null, '', `/pricing.html${search}`);
  const code = SRC.replace(/collect: '[^']*',/, `collect: '${collect}',`);
  // data-spa: لا إرسال تلقائي، والاختبار ينادي miTrackView
  document.body.innerHTML = script;
  new Function(code)(); // eslint-disable-line no-new-func
  return calls;
}
const flush = () => new Promise((r) => setTimeout(r, 0));
const noRest = (c) => expect(c.filter((x) => /\/rest\/v1\/|page_views|supabase\.co/.test(x.url))).toEqual([]);

afterEach(() => { delete window.miTrackView; delete window.miTrackEvent; sessionStorage.clear(); localStorage.clear(); vi.useRealTimers(); });
// مستمعو نسخ السكربت من اختبارات سابقة يبقون على window، فيُعتد بأحداث زيارة هذا التشغيل وحدها
const mine = async (c) => { const all = await Promise.all(c.filter((x) => x.beacon).map(beaconBody)); const vid = sessionStorage.getItem('mi_visit'); return all.filter((e) => e.visit_id === vid); };
const beaconBody = (c) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(JSON.parse(r.result)); r.readAsText(c.beacon); });
const setVis = (v) => { Object.defineProperty(document, 'visibilityState', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };

describe('analytics.js', () => {
  it('DNT وGPC: لا شيء يُرسل', async () => {
    let c = run({ dnt: '1' });
    expect(window.miTrackView).toBeUndefined();
    c = run({ gpc: true });
    expect(window.miTrackView).toBeUndefined();
    expect(c).toHaveLength(0);
  });
  it('بلا عنوان الجامع: لا شيء يُرسل ولا دالة تُعرَّف (لا طريق قديم)', async () => {
    const c = run({ search: '?utm_source=WA' });
    expect(window.miTrackView).toBeUndefined();
    expect(window.miTrackEvent).toBeUndefined();
    await flush();
    expect(c).toHaveLength(0);
  });
  it('السكربت لا يحمل المفتاح العام ولا عنوان REST ولا اسم الجدول', () => {
    expect(SRC).not.toMatch(/\/rest\/v1|supabase\.co|apikey|eyJhbGci|page_views'|legacy/);
  });
  it('مع الجامع: UTM وعلم معرّف النقر بلا قيمته وعلما الآلية، نصًا بسيطًا بلا مفتاح', async () => {
    const c = run({ collect: '/_mi/c', search: '?utm_source=whatsapp&utm_campaign=c1&gclid=SECRET' });
    window.miTrackView('/pricing.html');
    await flush();
    expect(c[0].url).toBe('/_mi/c');
    expect(c[0].headers).toEqual({ 'Content-Type': 'text/plain' });
    expect(c[0].body).toMatchObject({ site: 'mi-home', event: 'view', utm: { source: 'whatsapp', campaign: 'c1', click: 'gclid' } });
    expect(typeof c[0].body.wd).toBe('boolean');
    expect(typeof c[0].body.nl).toBe('boolean');
    expect(JSON.stringify(c[0].body)).not.toContain('SECRET');
    expect(c[0].body).not.toHaveProperty('hardwareConcurrency');
  });
  it('فشل الجامع (400/404/429/503/خطأ شبكة): يسقط صامتًا بلا أي طلب إلى page_views، ويبقى الجامع للحدث التالي', async () => {
    for (const opt of [{ status: 400 }, { status: 404 }, { status: 429 }, { status: 503 }, { fail: true }]) {
      const c = run({ collect: '/_mi/c', ...opt });
      window.miTrackView('/a');
      await flush(); await flush();
      window.miTrackView('/b');
      window.miTrackEvent('cta_click');
      window.dispatchEvent(new Event('pagehide'));
      await flush(); await flush();
      noRest(c);
      const mineFetch = c.filter((x) => !x.beacon);
      expect(mineFetch.map((x) => x.url), JSON.stringify(opt)).toEqual(['/_mi/c', '/_mi/c', '/_mi/c']);
      expect((await mine(c)).length, JSON.stringify(opt)).toBeGreaterThan(0);
    }
  });
  it('النسخ الأربع مولّدة من المصدر نفسه', () => {
    for (const p of ['public/analytics.js', 'leaders-app/public/analytics.js', 'home/assets/js/analytics.js', 'home/assets/program/js/analytics.js']) {
      expect(readFileSync(join(root, p), 'utf8')).toBe(HEADER + SRC);
    }
  });
});

describe('analytics.js: صحة القياس (المرحلة 2)', () => {
  it('مضيف غير مقيس (لوحة الإدارة وlocalhost والمعاينات): لا شيء يُرسل ولا دالة تُعرَّف', async () => {
    const c = run({ collect: '/_mi/c', test: false });
    expect(window.miTrackView).toBeUndefined();
    expect(window.miTrackEvent).toBeUndefined();
    expect(c).toHaveLength(0);
  });
  it('?mi_ignore=1 يستثني هذا المتصفح بعلم محلي بلا كوكي، و?mi_ignore=0 يعيده', async () => {
    let c = run({ collect: '/_mi/c', search: '?mi_ignore=1' });
    expect(window.miTrackView).toBeUndefined();
    expect(localStorage.getItem('mi_ignore')).toBe('1');
    expect(document.cookie).toBe('');
    c = run({ collect: '/_mi/c' });
    expect(window.miTrackView).toBeUndefined();
    expect(c).toHaveLength(0);
    c = run({ collect: '/_mi/c', search: '?mi_ignore=0' });
    window.miTrackView('/a');
    await flush();
    expect(localStorage.getItem('mi_ignore')).toBeNull();
    expect(c).toHaveLength(1);
  });
  it('التفاعل يتكرر عبر شاشات تطبيق الصفحة الواحدة (بلا once)، ولا يُحمل من شاشة إلى التالية', async () => {
    const c = run({ collect: '/_mi/c' });
    window.miTrackView('/#/a');
    window.dispatchEvent(new Event('pointerdown'));
    window.miTrackView('/#/b'); // engage للشاشة a بتفاعل
    window.miTrackView('/#/c'); // engage للشاشة b بلا تفاعل
    window.dispatchEvent(new Event('keydown'));
    window.dispatchEvent(new Event('pagehide')); // engage للشاشة c بتفاعل ثانٍ
    await flush();
    const eng = await mine(c);
    expect(eng.map((e) => [e.path, e.ia])).toEqual([['/#/a', true], ['/#/b', false], ['/#/c', true]]);
  });
  it('تفاعل قبل أول إرسال يبقى للمشاهدة الأولى', async () => {
    const c = run({ collect: '/_mi/c' });
    window.dispatchEvent(new Event('scroll'));
    window.miTrackView('/');
    window.dispatchEvent(new Event('pagehide'));
    await flush();
    expect((await mine(c)).map((e) => e.ia)).toEqual([true]);
  });
  it('حدث engage واحد عند أول إخفاء (الجوال يُغلق التبويب في الخلفية بلا pagehide)، ولا يتكرر بالعودة ولا بـ pagehide', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000_000);
    const c = run({ collect: '/_mi/c' });
    setVis('visible');
    window.miTrackView('/pricing.html');
    vi.setSystemTime(1_004_000); setVis('hidden');   // 4 ثوانٍ ظاهرة ثم إخفاء: يُرسل الآن
    const first = await mine(c);
    expect(first).toHaveLength(1);
    expect(first[0].dwell).toBe(4_000);
    vi.setSystemTime(1_060_000); setVis('visible');
    vi.setSystemTime(1_066_000); setVis('hidden');
    window.dispatchEvent(new Event('pagehide'));
    expect(await mine(c)).toHaveLength(1);
  });
  it('الصفحة المفتوحة في الخلفية لا تعد مدتها حتى تظهر، ثم engage عند pagehide', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(2_000_000);
    const c = run({ collect: '/_mi/c' });
    setVis('hidden');
    window.miTrackView('/pricing.html');
    vi.setSystemTime(2_030_000); setVis('visible');  // نصف دقيقة في الخلفية لا تُعد
    vi.setSystemTime(2_036_000);
    window.dispatchEvent(new Event('pagehide'));
    window.dispatchEvent(new Event('pagehide'));
    const eng = await mine(c);
    expect(eng).toHaveLength(1);
    expect(eng[0].dwell).toBe(6_000);
  });
  it('data-path يثبت مسار الصفحة (404 تُعدّ /404 لا بالرابط المكسور)', async () => {
    window.requestIdleCallback = (fn) => fn();
    const c = run({ collect: '/_mi/c', script: '<script data-site="mi-home" data-path="/404"></script>' });
    await flush();
    delete window.requestIdleCallback;
    expect(c.map((x) => x.body?.path)).toEqual(['/404']);
  });
});

describe('لوحة الإدارة لا تُقاس', () => {
  it('admin-app/index.html وadmin/index.html بلا analytics.js', () => {
    for (const p of ['admin-app/index.html', 'admin/index.html']) expect(readFileSync(join(root, p), 'utf8'), p).not.toMatch(/analytics\.js/);
  });
});
