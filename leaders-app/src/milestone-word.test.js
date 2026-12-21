// «معلم» بلا حركة تُقرأ «مُعلِّم» (قرار المالك 2026-12-21): المفرد في كل نص ظاهر بفتحة واحدة «مَعلم»، والجمع
// «معالم» كما هو. الحارس يقرأ نصوص الواجهة (لا التعليقات، ولا محتوى الكتاب وبنك الأسئلة المخزَّن ولا الاختبارات)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MILESTONE_DEF_AR } from './journey-copy.js';

const ROOT = resolve(__dirname, '../..');
const DIRS = ['leaders-app/src', 'admin-app/src', 'supabase/functions/leaders-api', 'src/lib/brand'];
const SKIP = /test|spec|fixture|snapshot|cases|guide-eval|master-book-drafts|handbook-section-ids|[\\/]migrations\.js$/;
const BARE = /(?<![\u0621-\u064A\u064B-\u0652])(?:ال|وال|بال|كال|لل|ول|فال|و|ف|ب|ل|ك)?معلم(?![ةوي]ن|ون|ين|ات|ة)/;
// نص الفيديو المسجَّل (say) يطابق ملف ترجمته المنشور حرفًا، وملفات /media لا تتغير بايتاتها بالاسم نفسه (media-manifest):
// سطره الوحيد «ولكل معلمٍ موعده» يبقى حتى يُعاد نشر الترجمة باسم جديد
const RECORDED = /say: 'لدفعتك جدول، ولكل معلمٍ موعده/;
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
// سطر الشفرة بلا تعليقه الذيلي؛ وسطر التعليق كله يُتخطى
export const shownPart = (line) => { const t = line.trim(); return /^(\/\/|\*|\/\*)/.test(t) ? '' : line.replace(/\s\/\/\s.*$/, ''); };

describe('كلمة «مَعلم»', () => {
  it('لا مفرد بلا فتحة في نص ظاهر', () => {
    const bad = [];
    for (const dir of DIRS) for (const f of walk(join(ROOT, dir))) {
      if (!/\.(js|jsx|ts|mjs)$/.test(f) || SKIP.test(f)) continue;
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => { if (BARE.test(shownPart(line)) && !RECORDED.test(line)) bad.push(`${f.slice(ROOT.length + 1)}:${i + 1}`); });
    }
    expect(bad).toEqual([]);
  });
  it('الحارس يميّز: المفرد بلا فتحة يُرفض، والمشكول والجمع و«معلمون» والتعليق تمر', () => {
    for (const s of ["'معلم متأخر'", "'والمعلم'", "'معلمًا'", "'لمعلمك'"]) expect(BARE.test(shownPart(s)), s).toBe(true);
    for (const s of ["'مَعلم متأخر'", "'معالمك'", "'المعلمون'", '// معلم في تعليق', "x = 1; // معلم"]) expect(BARE.test(shownPart(s)), s).toBe(false);
  });
  it('سطر التعريف تحت «معالمك» بالكلمة مشكولة وبمقابلها', () => {
    expect(MILESTONE_DEF_AR).toContain('المَعلم');
    expect(MILESTONE_DEF_AR).toContain('Milestone');
    expect(readFileSync(join(ROOT, 'leaders-app/src/screens/Journey.jsx'), 'utf8')).toContain('data-testid="ms-def">{MILESTONE_DEF_AR}');
  });
});
