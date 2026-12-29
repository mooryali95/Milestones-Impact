// @vitest-environment jsdom
// مكتبة الإدارة (المرحلة 4 من تصور الكتب): كل نص يُقرأ في المنصة في قائمتها، وحاله من تاريخ مراجعته، وأدلتها تسمي الأزرار بأسمائها
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { adminLibrary, BOOK_CHAPTERS, GROUPS, programGuideMd, reviewState } from './library-items.js';
import { libraryOf } from '../../leaders-app/src/library.js';
import { expertLibrary } from '../../leaders-app/src/xp-library.js';
import { orgGuide } from '../../leaders-app/src/org-library.js';
import { FINAL_DEFAULTS } from '../../supabase/functions/leaders-api/final.js';

const ROOT = join(__dirname, '../..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const dom = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d; };
const V1 = 'supabase/content/library/v1';
const NOW = new Date('2026-12-30T00:00:00Z');
const items = adminLibrary(NOW);

describe('قائمة مكتبة الإدارة', () => {
  it('كل ما يقرؤه المشارك والخبير والمنسق فيها، بنصه نفسه', () => {
    const mine = new Map(items.map((t) => [t.id, t]));
    const theirs = [...libraryOf({ examples: { sectors: ['gov', 'health', 'startup'] }, policy: FINAL_DEFAULTS }), ...expertLibrary({ book: true }), orgGuide()];
    expect(theirs.length).toBeGreaterThan(8);
    for (const t of theirs) { expect(mine.has(t.id), t.id).toBe(true); expect(mine.get(t.id).html, t.id).toBe(t.html); }
  });
  it('كل بند مرة واحدة، في مجموعة قارئه، وله صورة ووصف أو حال', () => {
    expect(new Set(items.map((t) => t.id)).size).toBe(items.length);
    for (const t of items) { expect(GROUPS[t.group], t.id).toBeTruthy(); expect(t.art, t.id).toBeTruthy(); expect(t.state || t.unit, t.id).toBeTruthy(); }
    expect(items.filter((t) => t.group === 'admin').map((t) => t.title)).toEqual(['دليل المشغّل', 'دليل يوم الجلسة', 'دليل بناء الرحلة']);
  });
  it('عدد أبواب الكتاب من مصدره', () => {
    const chapters = new Set(JSON.parse(read('supabase/content/handbook/sections.json')).sections.map((x) => `${x.dim}/${x.chapter}`));
    expect(chapters.size).toBe(BOOK_CHAPTERS);
  });
});

describe('حال الدليل', () => {
  it('تاريخ مراجعته، و«يحتاج مراجعة» بعد نصف سنة', () => {
    expect(reviewState('2026-12-29', NOW)).toEqual({ state: 'روجع في 29 ديسمبر' });
    expect(reviewState('2026-12-29', new Date('2027-03-01T00:00:00Z'))).toEqual({ state: 'روجع في 29 ديسمبر' });
    expect(reviewState('2026-12-29', new Date('2027-07-15T00:00:00Z'))).toEqual({ state: 'يحتاج مراجعة', due: true });
  });
  it('لكل دليل في library/v1 تاريخ مراجعة، ولا تاريخ بلا نص', () => {
    const dates = JSON.parse(read(`${V1}/reviewed.json`));
    expect(Object.keys(dates).filter((k) => k !== 'program-guide').sort()).toEqual(readdirSync(join(ROOT, V1)).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)).sort());
    for (const [k, d] of Object.entries(dates)) { expect(d, k).toMatch(/^\d{4}-\d\d-\d\d$/); expect(Number.isNaN(Date.parse(d)), k).toBe(false); }
  });
});

describe('نصوص الأدلة', () => {
  const files = [];
  const walk = (p) => { for (const f of readdirSync(join(ROOT, p))) { const q = `${p}/${f}`; if (statSync(join(ROOT, q)).isDirectory()) walk(q); else if (/\.(js|jsx|ts)$/.test(f) && !/test/.test(f)) files.push(q); } };
  ['admin-app/src', 'leaders-app/src', 'shared', 'supabase/functions/leaders-api'].forEach(walk);
  // ما يظهر على الشاشة وحده: بلا تعليقات، ولا أسماء الأقسام القديمة وكلمات البحث التي تبقى في leaders-tabs.js عمدًا
  const bare = (s) => s.replace(/^export const TAB_(?:WAS|KEYWORDS) = \{[\s\S]*?\};$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{}(,])\/\/.*$/gm, '$1');
  const src = files.map((f) => bare(read(f))).join('\n');
  it('الفحص نفسه لا يرى التعليقات ولا الأسماء القديمة', () => {
    const out = bare(read('admin-app/src/leaders-tabs.js'));
    expect(out).toContain('المتوقفون');
    expect(out).not.toMatch(/جدول التقدم الموحد|قائمة التعثر/);
  });
  for (const k of ['org-guide', 'operator-guide', 'session-day-guide']) {
    it(`${k}: كل اسم بين «» موجود بنصه في الصفحات، فلا يصف زرًا تغيّر اسمه`, () => {
      const names = [...new Set([...read(`${V1}/${k}.md`).matchAll(/«([^»]+)»/g)].map((m) => m[1]))];
      expect(names.length).toBeGreaterThan(20);
      expect(names.filter((n) => !src.includes(n))).toEqual([]);
    });
    it(`${k}: لغة بسيطة بلا شرطات ولا نقاط وسطى ولا رموز داخلية، و«مَعلم» بحركته`, () => {
      const md = read(`${V1}/${k}.md`);
      expect(md).not.toMatch(/[—–·→]|undefined|[A-Z]\d{2}|#\d|[A-Z_]{4,}|\.(js|md|sql)\b/);
      expect(md.replace(/^- |\*\*/gm, '')).not.toMatch(/ - /);
      expect(md).not.toMatch(/(^|[^\u0600-\u06ff])(ال)?معلم(?![\u0600-\u06ff])/);
      expect(md).not.toMatch(/^#{1,2} |^#{4,} /m);
    });
  }
  it('دليل بناء الرحلة: عناوينه الخمسة ثم مراجعه، ونصه كله بلا وسوم ولا أرقام صفحات، ولا جدول ضاع منه شيء', () => {
    const md = programGuideMd();
    expect([...md.matchAll(/^### (.+)$/gm)].map((m) => m[1])).toEqual(['أنشئ البرنامج', 'اقرأ اللوحة', 'عدّل ما يلزم واحفظ', 'راجع وانشر', 'أنشئ الدفعة', 'كم سبرنتًا أختار؟', 'ابدأ بالموصى به، وغيّر لسبب', 'إن توقفت']);
    expect(md).not.toMatch(/<|من 4|undefined|بترتيب الأرقام/);
    const said = dom(items.find((t) => t.id === 'program').html).textContent.replace(/\s+/g, '');
    const page = new DOMParser().parseFromString(read('docs/journey/program-guide/guide.html'), 'text/html');
    page.querySelectorAll('figure, .foot, .way, .d, .n, style, h1, h2').forEach((x) => x.remove());
    for (const x of page.querySelectorAll('li p, .lead, dd, td')) expect(said, x.textContent).toContain(x.textContent.replace(/\s+/g, ''));
  });
  it('الأدلة المرجعية القديمة باقية في المستودع', () => {
    for (const f of ['دليل-المشغل-v1.md', 'دليل-يوم-الجلسة-v1.md', 'دليل-منسق-الجهة-v1.md']) expect(existsSync(join(ROOT, 'docs/ops', f))).toBe(true);
  });
});
