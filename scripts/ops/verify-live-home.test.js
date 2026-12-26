// فاحص النشر للموقع الأم: يطلب ملفات CSS/JS بالرابط الذي تطلبه به الصفحات (رقم النسخة)، ويرفض ملفًا تربطه صفحة
// بلا نسخة وهو تحت immutable. حادثة 2026-12-11: الرابط المجرد لـmain.css خدمته ذاكرة Cloudflare بنسخة سابقة والصفحات سليمة.
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { homeFiles, homeRefs, immutableRules, unversionedImmutable, withVersions, checkHome, waitForHome } from './verify-live.mjs';

const HEADERS = `/assets/program/js/*\n  Cache-Control: public, max-age=3600, must-revalidate\n\n/assets/program/css/*\n  Cache-Control: public, max-age=31536000, immutable\n`;
function site(pages) {
  const dir = mkdtempSync(join(tmpdir(), 'home-'));
  mkdirSync(join(dir, 'assets/program/css'), { recursive: true });
  mkdirSync(join(dir, 'assets/program/js'), { recursive: true });
  writeFileSync(join(dir, 'assets/program/css/main.css'), 'body{color:#07131A}');
  writeFileSync(join(dir, 'assets/program/js/a.js'), 'x()');
  for (const [n, html] of Object.entries(pages)) writeFileSync(join(dir, n), html);
  writeFileSync(join(dir, '_headers'), HEADERS);
  return dir;
}
const page = (css, js = '/assets/program/js/a.js') => `<html><head><link rel="stylesheet" href="${css}"></head><body><script src="${js}"></script></body></html>`;

describe('الموقع الأم: رقم النسخة وimmutable', () => {
  it('ملف تحت immutable مربوط برقم نسخة: لا مشكلة، وما ليس immutable بلا نسخة لا يُرفض', () => {
    const dir = site({ 'index.html': page('/assets/program/css/main.css?v=6c2c55d8') });
    expect(unversionedImmutable(homeRefs(dir), immutableRules(readFileSync(join(dir, '_headers'), 'utf8')))).toEqual([]);
  });
  it('ملف تحت immutable تربطه صفحة بلا نسخة: يُرفض باسمه وقاعدته', () => {
    const dir = site({ 'index.html': page('/assets/program/css/main.css?v=1'), 'b.html': page('/assets/program/css/main.css') });
    expect(unversionedImmutable(homeRefs(dir), immutableRules(readFileSync(join(dir, '_headers'), 'utf8'))))
      .toEqual(['/assets/program/css/main.css: تربطه صفحة بلا رقم نسخة وهو تحت /assets/program/css/* (immutable)']);
  });
  const S = { origin: 'https://h.example', fallback: 'https://f.example' };
  const V = '/assets/program/css/main.css?v=6c2c55d8';
  const CSS = 'body{color:#07131A}', OLD = 'body{color:#061318}';
  /** حافة تحفظ كل رابط أول مرة إلى الأبد، وخلفها موقع يصله البناء بعد `after` جولة */
  function edge(dir, { live = () => true, seed = {} } = {}) {
    const kept = new Map(Object.entries(seed)), asked = [];
    const fetchImpl = async (url) => {
      const u = new URL(url), key = u.pathname + u.search;
      asked.push(key);
      if (u.pathname === '/') return new Response(readFileSync(join(dir, 'index.html')), { status: 200, headers: { 'content-type': 'text/html' } });
      if (!u.pathname.endsWith('.css')) return new Response('x()', { status: 200, headers: { 'content-type': 'text/javascript' } });
      if (!kept.has(key)) kept.set(key, live() ? CSS : OLD);
      return new Response(kept.get(key), { status: 200, headers: { 'content-type': 'text/css' } });
    };
    return { fetchImpl, asked, kept };
  }
  const make = () => { const dir = site({ 'index.html': page(V) }); return { dir, files: withVersions(homeFiles(dir), homeRefs(dir)) }; };

  it('كل ملف بروابطه كما تطلبه الصفحات، وما لا تربطه صفحة بلا روابط', () => {
    const dir = site({ 'index.html': page(V) });
    writeFileSync(join(dir, 'assets/program/css/03-layout.css'), 'a{}');
    expect(withVersions(homeFiles(dir), homeRefs(dir)).exact.map((f) => [f.path, f.urls])).toEqual([
      ['/assets/program/css/03-layout.css', []], ['/assets/program/css/main.css', [V]], ['/assets/program/js/a.js', ['/assets/program/js/a.js']]]);
  });
  it('الرابط المجرد القديم في الحافة لا يُفشل، ونسخة عالقة برابط الصفحة تُفشل وتُسمّى', async () => {
    const { dir, files } = make();
    expect(await checkHome(S, files, { fetchImpl: edge(dir, { seed: { '/assets/program/css/main.css': OLD } }).fetchImpl })).toEqual([]);
    const bad = await checkHome(S, files, { fetchImpl: edge(dir, { seed: { [V]: OLD } }).fetchImpl });
    expect(bad).toHaveLength(1);
    expect(bad[0]).toMatch(/main\.css\?v=6c2c55d8: نسخة سابقة عالقة في ذاكرة الحافة/);
  });
  // حادثة 2026-12-26: الفاحص طلب الرابط الجديد قبل وصول البناء، فحفظت الحافة النسخة السابقة تحته سنة، واحمرّ النشر وهو سليم
  it('الانتظار لا يطلب رابط الصفحة قبل وصول البناء، فلا يثبّت النسخة السابقة تحته', async () => {
    const { dir, files } = make();
    let t = 0, arrived = false;
    const e = edge(dir, { live: () => arrived });
    const w = await waitForHome(S, files, { fetchImpl: e.fetchImpl, now: () => t, waitMs: 300_000, sleep: async (ms) => { expect(e.asked).not.toContain(V); t += ms; arrived = t >= 60_000; } });
    expect(w).toMatchObject({ ok: true, problems: [] });
    expect(e.kept.get(V)).toBe(CSS);
  });
  // صفحة المنصات كانت خارج قائمة build-css.py: تعديل الأنماط يترك رابطها على النسخة السابقة وهي محفوظة سنة عند زائرها
  it('كل صفحة في الموقع الأم تطلب main.css برقم محتواه اليوم', () => {
    const dir = join(import.meta.dirname, '../../home'), refs = homeRefs(dir);
    const css = [...refs].filter(([p]) => p.endsWith('/main.css'));
    expect(css.length).toBeGreaterThan(0);
    for (const [p, qs] of css) expect([...qs], p).toEqual([`?v=${createHash('md5').update(readFileSync(join(dir, p))).digest('hex').slice(0, 8)}`]);
  });
  it('الموقع الأم المودع اليوم: لا ملف تحت immutable تربطه صفحة بلا نسخة', () => {
    const dir = join(import.meta.dirname, '../../home');
    expect(unversionedImmutable(homeRefs(dir), immutableRules(readFileSync(join(dir, '_headers'), 'utf8')))).toEqual([]);
  });
});
