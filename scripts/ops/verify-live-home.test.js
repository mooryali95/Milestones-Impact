// فاحص النشر للموقع الأم: يطلب ملفات CSS/JS بالرابط الذي تطلبه به الصفحات (رقم النسخة)، ويرفض ملفًا تربطه صفحة
// بلا نسخة وهو تحت immutable. حادثة 2026-12-11: الرابط المجرد لـmain.css خدمته ذاكرة Cloudflare بنسخة سابقة والصفحات سليمة.
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { homeFiles, homeRefs, immutableRules, unversionedImmutable, withVersions, checkHome } from './verify-live.mjs';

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
  it('الفحص يطلب الملف برابط الصفحة: الرابط المجرد القديم في الذاكرة لا يُفشل، والنسخة القديمة برابط الصفحة تُفشل', async () => {
    const dir = site({ 'index.html': page('/assets/program/css/main.css?v=6c2c55d8') });
    const files = withVersions(homeFiles(dir), homeRefs(dir));
    expect(files.exact.map((f) => f.path)).toEqual(['/assets/program/css/main.css?v=6c2c55d8', '/assets/program/js/a.js']);
    const current = readFileSync(join(dir, 'assets/program/css/main.css'));
    const pageHtml = readFileSync(join(dir, 'index.html'));
    const serve = (versioned) => async (url) => {
      const u = new URL(url);
      let body = 'x()', type = 'text/javascript';
      if (u.pathname === '/assets/program/css/main.css') { body = u.search ? versioned : 'body{color:#061318}'; type = 'text/css'; }
      if (u.pathname === '/') { body = pageHtml; type = 'text/html'; }
      return new Response(body, { status: 200, headers: { 'content-type': type } });
    };
    const S = { origin: 'https://h.example', fallback: 'https://f.example' };
    expect(await checkHome(S, files, { fetchImpl: serve(current) })).toEqual([]);
    expect(await checkHome(S, files, { fetchImpl: serve('body{color:#061318}') })).toEqual(['/assets/program/css/main.css?v=6c2c55d8: محتواه غير المودع']);
  });
  it('الموقع الأم المودع اليوم: لا ملف تحت immutable تربطه صفحة بلا نسخة', () => {
    const dir = join(import.meta.dirname, '../../home');
    expect(unversionedImmutable(homeRefs(dir), immutableRules(readFileSync(join(dir, '_headers'), 'utf8')))).toEqual([]);
  });
});
