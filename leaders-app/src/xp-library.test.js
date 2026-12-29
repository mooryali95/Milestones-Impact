// مكتبة الخبير (المرحلة 4 من تصور الكتب): ما يظهر فيها ولمن، ودليله يسمي الأزرار بأسمائها في الصفحة، ومهام المحكّم من نصها الوحيد
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { expertGuide, expertLibrary, judgeText, XP_GROUPS } from './xp-library.js';
import { PANEL_AR } from '../../supabase/functions/leaders-api/labels.js';

const ROOT = join(__dirname, '../..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const dom = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d; };
const ids = (o) => expertLibrary(o).map((t) => t.id);
const EXAMPLE = ['example-gov', 'example-health', 'example-startup'];

describe('ما يظهر في مكتبة الخبير ولمن', () => {
  it('الخبير: دليله ومهام المحكّم والمبادرات الثلاث، والكتاب الأم لعضو اللجنة وحده', () => {
    expect(ids({})).toEqual(['xguide', 'judge', ...EXAMPLE]);
    expect(ids({ book: true })).toEqual(['xguide', 'judge', 'book', ...EXAMPLE]);
  });
  it('عضو اللجنة بلا خدمة في الرحلة: الكتاب الأم أولًا، بلا دليل الخدمة ولا التحكيم', () => {
    expect(ids({ service: false, book: true })).toEqual(['book', ...EXAMPLE]);
  });
  it('كل بند في مجموعة لها عنوان، وله صورة ووصف', () => {
    for (const t of expertLibrary({ book: true })) { expect(XP_GROUPS[t.group], t.id).toBeTruthy(); expect(t.art, t.id).toBeTruthy(); expect(t.unit, t.id).toBeTruthy(); }
  });
});

describe('النصوص', () => {
  it('مهام المحكّم: كل سطر من موجزها قسم بعنوانه ونصه كاملًا', () => {
    const d = dom(judgeText().html);
    expect([...d.querySelectorAll('h3')].map((h) => h.textContent)).toEqual(PANEL_AR.brief.lines.map((l) => l.split(':')[0].trim()));
    for (const l of PANEL_AR.brief.lines) expect(d.textContent).toContain(l.slice(l.indexOf(':') + 1).trim());
  });
  it('دليل الخبير: كل اسم بين «» موجود بنصه في البوابة أو الخادم، فلا يصف زرًا تغيّر اسمه', () => {
    const files = [];
    const walk = (p) => { for (const f of readdirSync(join(ROOT, p))) { const q = `${p}/${f}`; if (statSync(join(ROOT, q)).isDirectory()) walk(q); else if (/\.(js|jsx|ts)$/.test(f) && !/test/.test(f)) files.push(q); } };
    ['leaders-app/src', 'shared', 'supabase/functions/leaders-api'].forEach(walk);
    const src = files.map(read).join('\n');
    const names = [...new Set([...read('supabase/content/library/v1/expert-guide.md').matchAll(/«([^»]+)»/g)].map((m) => m[1]))];
    expect(names.length).toBeGreaterThan(30);
    expect(names.filter((n) => !src.includes(n))).toEqual([]);
  });
  it('دليل الخبير بلغة بسيطة: بلا شرطات ولا نقاط وسطى ولا رموز داخلية، و«مَعلم» بحركته', () => {
    const md = read('supabase/content/library/v1/expert-guide.md');
    expect(md).not.toMatch(/[—–·]|undefined|[A-Z]\d{2}|\/x\b/);
    expect(md.replace(/^- |\*\*/gm, '')).not.toMatch(/ - /);
    expect(md).not.toMatch(/(^|[^\u0600-\u06ff])(ال)?معلم(?![\u0600-\u06ff])/);
    const t = expertGuide();
    expect(t.sections.filter((x) => x.key)).toHaveLength((md.match(/^### /gm) || []).length);
    expect(dom(t.html).textContent).not.toMatch(/\*\*|###/);
  });
});
