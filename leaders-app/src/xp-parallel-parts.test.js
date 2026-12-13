// أداء لوحة الخبير: أقسام لجنة التحكيم و٣٦٠° تقرأ دفعاتها ودوراتها معًا لا واحدة بعد أخرى
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const fn = (f) => readFileSync(join(__dirname, '../../supabase/functions/leaders-api', f), 'utf8');

describe('الأقسام الثقيلة متوازية', () => {
  it('xpPanelCalls وxpPanelItems بلا حلقة متتالية على الدفعات', () => {
    const s = fn('panel-judge.ts');
    expect(s).not.toMatch(/for \(const c of cohorts\) \{/);
    expect(s).not.toMatch(/for \(const c of cohortsMine\) \{/);
    expect(s).toMatch(/await Promise\.all\(cohorts\.map\(async \(c\) =>/);
    expect(s).toMatch(/await Promise\.all\(cohortsMine\.map\(async \(c\) =>/);
  });
  it('advisorList تبني الدورات معًا وتحفظ ترتيبها', () => {
    const s = fn('feedback360.ts');
    expect(s).toMatch(/const built = await Promise\.all\(\(data \|\| \[\]\)\.map\(async \(c: any\) =>/);
    expect(s).not.toMatch(/for \(const c of data \|\| \[\]\) \{\n\s+\/\/ المستشار الفعلي/);
  });
});

describe('المراجعات وتغطية المشرف', () => {
  const s = fn('advisor.ts');
  it('fallbackCoverage تقرأ المنصة كاملة بصفحات لا بدفعات متتالية', () => {
    expect(s).toMatch(/await resolveAdvisors\(people, \{ whole: true \}\)/);
  });
  it('reviews تجمع قراءاتها المستقلة في Promise.all واحدة', () => {
    // المرحلة 3: معرّفات البطاقة ووسم الاختبار والمشرف معًا، ثم صفحات الطابور والقراءة و«آخر ما قُرئ» في Promise.all واحدة
    expect(s).toMatch(/const \[gm, flagsR, fbId\] = await Promise\.all\(\[/);
    expect(s).toMatch(/const rs = await Promise\.all\(\[/);
    expect(s).toMatch(/const supervisor = fbId === e\.id;/);
  });
});
