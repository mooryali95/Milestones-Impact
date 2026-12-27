import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// إجابات التسليم في قسم «للقراءة» (بوابة الخبير): عمودان (السؤال ثلث والإجابة ثلثان) يضغطان السؤال الطويل
// في ثلث شاشة 360px حتى يلتف كلمة كلمة. على الهاتف يُكدَّس السؤال فوق إجابته (جولة الجوال لمسار الخبير 2026-12-01)
describe('إجابات التسليم على الهاتف', () => {
  const css = readFileSync(`${process.cwd()}/leaders-app/src/styles.css`, 'utf8');
  it('تتكدس في عمود واحد تحت 560px', () => {
    // كل كتلة بأقواسها هي: كتلة في سطر واحد قبلها لا تبتلعها
    const blocks = [...css.matchAll(/@media \(max-width:\s*(\d+)px\)\s*\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}/g)].filter((m) => +m[1] <= 560);
    const hit = blocks.some((m) => /\.adv-answers\s*\{[^}]*grid-template-columns:\s*(minmax\(0,\s*)?1fr\)?\s*;/.test(m[2]));
    expect(hit).toBe(true);
  });
});
