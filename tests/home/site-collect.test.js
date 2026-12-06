// المواقع المقيسة مصدرها واحد ويتطابق في كل طرف (المرحلة 2 من تصور الزيارات 2026-12-06): قائمة الجامع المغلقة، وقائمة التقرير،
// وقائمة لوحة الإدارة، وخريطة المضيفات في السكربت، ومسارات العامل وأصوله المعتمدة في wrangler.toml، ووسم data-site في كل صفحة.
// ثم سياسة زواحف الذكاء الاصطناعي: ملف واحد (shared/ai-crawlers.json) يولّد المصنف وrobots.txt، ولا يحيد أحدهما عنه.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SITES as COLLECT_SITES, AI_AGENTS, ROBOTS_POLICY, cleanPath, validate } from '../../workers/collect/classify.js';
import { VISIT_EVENTS, VISIT_SITES, VISIT_SITE_URLS } from '../../supabase/functions/leaders-api/visit-report.js';
import { SITES as ADMIN_SITES } from '../../admin-app/src/visits.js';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const sorted = (a) => [...a].sort();

/** خريطة HOSTS من السكربت: سطر JSON واحد بين القوسين */
export function scriptHosts() {
  const m = read('shared/js/analytics.js').match(/var HOSTS = (\{[^}]*\});/);
  return m ? JSON.parse(m[1]) : null;
}
/** المسارات والأصول المعتمدة من wrangler.toml */
export function wranglerHosts(toml = read('workers/collect/wrangler.toml')) {
  const routes = [...toml.matchAll(/pattern\s*=\s*"([^"/]+)\/_mi\/c\*"/g)].map((m) => m[1]);
  const origins = (toml.match(/ALLOWED_ORIGINS\s*=\s*"([^"]*)"/)?.[1] || '').split(',').map((s) => s.trim()).filter(Boolean);
  return { routes, origins };
}
const walk = (dir) => readdirSync(join(root, dir)).flatMap((n) => {
  const p = join(dir, n);
  return statSync(join(root, p)).isDirectory() ? (n === 'assets' ? [] : walk(p)) : p.endsWith('.html') ? [p] : [];
});

describe('المواقع المقيسة: مصدر واحد متطابق', () => {
  const hosts = scriptHosts();
  it('قوائم الجامع والتقرير واللوحة وخريطة المضيفات متطابقة', () => {
    expect(hosts).not.toBeNull();
    expect(sorted(COLLECT_SITES)).toEqual(sorted(VISIT_SITES));
    expect(sorted(ADMIN_SITES.map(([k]) => k).filter(Boolean))).toEqual(sorted(VISIT_SITES));
    expect(sorted(Object.values(hosts))).toEqual(sorted(VISIT_SITES));
    for (const [host, site] of Object.entries(hosts)) expect(VISIT_SITE_URLS[site]).toBe(`https://${host}`);
  });
  it('مسارات العامل وأصوله هي المضيفات المقيسة وحدها، بلا الجذر ولا www', () => {
    const { routes, origins } = wranglerHosts();
    expect(sorted(routes)).toEqual(sorted(Object.keys(hosts)));
    expect(sorted(origins)).toEqual(sorted(Object.keys(hosts).map((h) => `https://${h}`)));
  });
  it('الملف القديم (الجذر وwww بلا mi) يُرفض', () => {
    const old = 'routes = [\n{ pattern = "sunkvalue.com/_mi/c*" },\n{ pattern = "www.sunkvalue.com/_mi/c*" },\n{ pattern = "leaders.sunkvalue.com/_mi/c*" },\n{ pattern = "matrix.sunkvalue.com/_mi/c*" },\n]\nALLOWED_ORIGINS = "https://sunkvalue.com,https://www.sunkvalue.com,https://leaders.sunkvalue.com,https://matrix.sunkvalue.com"';
    expect(sorted(wranglerHosts(old).routes)).not.toEqual(sorted(Object.keys(hosts)));
  });
  it('data-site في كل صفحة مقيسة من القائمة، ويطابق مضيف موقعها', () => {
    const pages = [...walk('home'), 'index.html', 'leaders-app/index.html'];
    const want = { home: 'mi-home', 'index.html': 'mi-matrix', 'leaders-app': 'mi-leaders' };
    for (const p of pages) {
      for (const m of read(p).matchAll(/data-site="([^"]+)"/g)) {
        expect(VISIT_SITES, p).toContain(m[1]);
        expect(m[1], p).toBe(want[p.split('/')[0]]);
      }
    }
  });
});

describe('مسار شاشة تطبيق الصفحة الواحدة يبقى عبر الجامع', () => {
  const ok = (path) => validate({ site: 'mi-matrix', event: 'view', path, visit_id: 'abcdefgh-1234' }).ok?.path;
  it("'/#/tools' يبقى، و'/x#frag' يصير '/x'، والاستعلام يُقطع في الطرفين", () => {
    expect(ok('/#/tools')).toBe('/#/tools');
    expect(ok('/x#frag')).toBe('/x');
    expect(ok('/a?utm_source=x#/tab?y=1')).toBe('/a#/tab');
    expect(ok('/')).toBe('/');
  });
  it('الوسم منقّى ومحدود الطول، والعربي يبقى', () => {
    expect(cleanPath('/#/<img src=x>')).toBe('/#/imgsrc=x');
    expect(cleanPath('/#/أدوات')).toBe('/#/أدوات');
    expect(cleanPath(`/#/${'a'.repeat(400)}`).length).toBeLessThanOrEqual(1 + 1 + 200);
  });
});

describe('زواحف الذكاء الاصطناعي: ملف واحد يولّد المصنف وrobots.txt', () => {
  const data = JSON.parse(read('shared/ai-crawlers.json'));
  it('كل صف له نمط UA أو token_only، وقرار robots، ونوع معروف', () => {
    for (const r of data.rows) {
      expect(!!r.ua !== !!r.token_only, r.token).toBe(true);
      expect(['allow', 'disallow'], r.token).toContain(r.robots);
      expect(['search', 'user', 'training'], r.token).toContain(r.kind);
    }
  });
  it('ai-agents.js يطابق الملف: الأنماط والأنواع والسياسات', () => {
    const want = data.rows.filter((r) => r.ua && !r.known_bot).map((r) => [r.token, r.kind]);
    expect(AI_AGENTS.map(([, n, k]) => [n, k])).toEqual(want);
    for (const [re, n] of AI_AGENTS) expect(re.test(`Mozilla/5.0 compatible; ${n}/1.0`), n).toBe(true);
    expect(ROBOTS_POLICY).toEqual(Object.fromEntries(data.rows.map((r) => [r.token, r.robots])));
    expect(AI_AGENTS.find(([, n]) => n === 'Amazonbot')[2]).toBe('training');
    expect(AI_AGENTS.find(([, n]) => n === 'Diffbot')[2]).toBe('training');
  });
  it('robots.txt المولّدة تطابق الملف، ومعها Content-Signal، والمصفوفة بلا noindex', () => {
    for (const p of ['home/robots.txt', 'leaders-app/public/robots.txt', 'public/robots.txt']) {
      const txt = read(p);
      expect(txt, p).toContain(`Content-Signal: ${data.content_signal}`);
      const groups = Object.fromEntries([...txt.matchAll(/User-agent: (\S+)\n(Allow|Disallow): ?(\S*)/g)].map((m) => [m[1], m[2] === 'Allow' || !m[3] ? 'allow' : 'disallow']));
      for (const r of data.rows) expect(groups[r.token], `${p} ${r.token}`).toBe(r.robots);
    }
    expect(read('public/robots.txt')).not.toMatch(/noindex/i);
    expect(read('leaders-app/public/robots.txt')).toMatch(/User-agent: \*\nDisallow:\n/);
  });
});

describe('تغطية القياس وأحداث التحويل', () => {
  // صفحات لا تُقاس عمدًا (لا شيء الآن). أي صفحة جديدة بلا السكربت تُسقط الاختبار حتى تُضاف أو تُذكر هنا بسببها
  const NOT_MEASURED = [];
  it('كل صفحة في home تحمل analytics.js بـ data-site، و404 بمسار ثابت', () => {
    for (const p of walk('home')) {
      if (NOT_MEASURED.includes(p)) continue;
      expect(read(p), p).toMatch(/<script src="[^"]*analytics\.js" data-site="mi-home"[^>]*defer><\/script>/);
    }
    expect(read('home/404.html')).toContain('data-path="/404"');
  });
  it('لكل حدث في القائمة المغلقة نداء واحد على الأقل خارج السكربت نفسه', () => {
    const src = [read('home/assets/program/js/typeform.js'), read('leaders-app/src/screens/SignIn.jsx')].join('\n');
    const events = JSON.parse(read('shared/js/analytics.js').match(/var EVENTS = (\[[^\]]*\]);/)[1].replace(/'/g, '"'));
    expect(sorted(events)).toEqual(sorted(VISIT_EVENTS));
    for (const e of events) expect(src, e).toMatch(new RegExp(`(track|miTrackEvent\\?\\.)\\('${e}'\\)|trackSignupDone`));
    expect(src).toMatch(/track\('cta_click'\)/);
    expect(src).toMatch(/track\('signup_start'\)/);
    expect(src).toMatch(/track\('contact'\)/);
    expect(src).toMatch(/track\('pricing_view'\)/);
    expect(src).toMatch(/miTrackEvent\?\.\('signup_done'\)/);
  });
});

describe('لوحة الإدارة: لا سكربت تحليلات من طرف ثالث', () => {
  it('CSP اللوحة بلا cloudflareinsights (لا قياس للوحة أصلًا)', () => {
    expect(read('admin-app/public/_headers')).not.toMatch(/cloudflareinsights/);
  });
});
