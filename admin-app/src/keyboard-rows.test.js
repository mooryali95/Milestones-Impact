// الصفوف التي تُفتح بالنقر تُفتح بلوحة المفاتيح أيضًا (التدقيق 2026-11-11، admin-eval-13)، بنمط المشاركين نفسه
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (f) => readFileSync(join(__dirname, 'screens', f), 'utf8');

describe('صفوف الخبراء وأثر كل مشارك بلوحة المفاتيح', () => {
  it('سطر الخبير اسمه زر حقيقي يفتح ملفه، فيبلغه التبويب ويُفتح بـEnter', () => {
    expect(read('ExpertStage.jsx')).toMatch(/<button type="button" className="stg-open" onClick=\{\(\) => onOpen\(e\.id\)\}/);
  });
  it('سطر «أثر كل مشارك» اسمه زر حقيقي يفتح ملفه، وتفصيله زر آخر باسمه، فيبلغهما التبويب ويُفتحان بـEnter والمسافة', () => {
    const src = read('ImpactMeasure.jsx');
    expect(src).toMatch(/<button type="button" className="stg-open" onClick=\{\(\) => onPerson\(p\.id\)\}>/);
    expect(src).toMatch(/<button type="button" className="im-tog" aria-expanded=\{open\}[^>]*aria-label=\{`تفصيل \$\{p\.full_name\}`\}/);
  });
});
