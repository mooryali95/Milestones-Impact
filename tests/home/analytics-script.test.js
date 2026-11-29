// سكربت القياس (shared/js/analytics.js) بعد قرار «العمود الأوسط» 2026-11-29: احترام DNT وGPC، والمسار القديم حين لا يُضبط
// الجامع، والجامع مع UTM وعلمي webdriver/languages ثم الرجوع إلى القديم إن رد بغير 2xx أو 429، والنسخ مطابقة للمصدر.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const root = join(__dirname, '../..');
const SRC = readFileSync(join(root, 'shared/js/analytics.js'), 'utf8');
const HEADER = '// ══ Auto-generated from shared/js — edit the source there, not this copy. ══\n';

function run({ collect = '', dnt = null, gpc = false, status = 204, search = '' } = {}) {
  const calls = [];
  window.fetch = vi.fn(async (url, init) => { calls.push({ url: String(url), body: JSON.parse(init.body), headers: init.headers }); return { ok: status < 300, status }; });
  Object.defineProperty(navigator, 'doNotTrack', { value: dnt, configurable: true });
  Object.defineProperty(navigator, 'globalPrivacyControl', { value: gpc, configurable: true });
  history.replaceState(null, '', `/pricing.html${search}`);
  const code = SRC.replace("collect: '',", `collect: '${collect}',`);
  // data-spa: لا إرسال تلقائي، والاختبار ينادي miTrackView
  document.body.innerHTML = '<script data-site="mi-home" data-spa></script>';
  new Function(code)(); // eslint-disable-line no-new-func
  return calls;
}
const flush = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => { delete window.miTrackView; sessionStorage.clear(); });

describe('analytics.js', () => {
  it('DNT وGPC: لا شيء يُرسل', async () => {
    let c = run({ dnt: '1' });
    expect(window.miTrackView).toBeUndefined();
    c = run({ gpc: true });
    expect(window.miTrackView).toBeUndefined();
    expect(c).toHaveLength(0);
  });
  it('بلا عنوان الجامع: المسار القديم بالأعمدة السبعة وحدها', async () => {
    const c = run({ search: '?utm_source=WA' });
    window.miTrackView('/pricing.html');
    await flush();
    expect(c).toHaveLength(1);
    expect(c[0].url).toMatch(/\/rest\/v1\/page_views$/);
    expect(Object.keys(c[0].body).sort()).toEqual(['device', 'lang', 'path', 'referrer', 'site', 'title', 'visit_id']);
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
  it('الجامع غير منشور (404): رجوع إلى القديم، و429 لا يرجع', async () => {
    let c = run({ collect: '/_mi/c', status: 404 });
    window.miTrackView('/a');
    await flush(); await flush();
    expect(c.map((x) => x.url)).toEqual(['/_mi/c', expect.stringMatching(/page_views$/)]);
    c = run({ collect: '/_mi/c', status: 429 });
    window.miTrackView('/b');
    await flush(); await flush();
    expect(c).toHaveLength(1);
  });
  it('النسخ الأربع مولّدة من المصدر نفسه', () => {
    for (const p of ['public/analytics.js', 'leaders-app/public/analytics.js', 'home/assets/js/analytics.js', 'home/assets/program/js/analytics.js']) {
      expect(readFileSync(join(root, p), 'utf8')).toBe(HEADER + SRC);
    }
  });
});
