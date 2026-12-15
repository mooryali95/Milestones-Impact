// قارئ الفصول (المرحلة 4): متن الفصل من عارض ملف العمل الكامل نفسه، فما يقرؤه الخبير في الصفحة هو ما في الملف حرفًا
import { describe, expect, it } from 'vitest';
import { capstoneReport, chapterHtml } from './capstone.js';
import { EXAMPLES } from '../../../supabase/content/initiative-guide/v1/examples.js';

const live = (ex) => ({ ...ex, meta: { ...(ex.meta || {}), example: false, status: 'submitted' } });

describe('chapterHtml', () => {
  for (const ex of [EXAMPLES[0], live(EXAMPLES[0])]) {
    it(`كل فصل غير البطاقة جزء حرفي من ملف العمل الكامل (${ex.meta?.example ? 'مثال' : 'وثيقة حية'})`, () => {
      const body = capstoneReport(ex).body;
      const keys = ex.sections.map((s) => s.key).filter((k) => k !== 'initiative-charter');
      expect(keys.length).toBeGreaterThan(3);
      let shown = 0;
      for (const k of keys) {
        const h = chapterHtml(ex, k);
        if (h) { shown += 1; expect(body.includes(h), k).toBe(true); }
      }
      expect(shown).toBeGreaterThan(3);
    });
  }
  it('البطاقة كاملة بلا حذف حقول الميثاق، والفصل الغائب فارغ', () => {
    const card = EXAMPLES[0].sections.find((s) => s.key === 'initiative-charter');
    if (card) expect(chapterHtml(EXAMPLES[0], 'initiative-charter')).not.toContain('في ميثاق المبادرة أعلاه');
    expect(chapterHtml(EXAMPLES[0], 'لا-فصل')).toBe('');
    expect(chapterHtml(null, 'x')).toBe('');
  });
});
