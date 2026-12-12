// تنقية نص المشارك في الملخص التنفيذي (إصلاح وثيقة المبادرة 2026-12-09): نصوص حقيقية من وثيقة أبلغ عنها المالك
import { describe, it, expect } from 'vitest';
import { tidyText, firstSentences, execSummary } from '../../../supabase/functions/leaders-api/business-case.js';

describe('tidyText', () => {
  it('مسافة بعد النقطة وبين الحرف العربي والرقم', () => {
    expect(tidyText('في السنة الأولى.30طالب علم شرعي وخريج شريعة60')).toBe('في السنة الأولى. 30 طالب علم شرعي وخريج شريعة 60');
  });
  it('لا يمس العشري ولا فواصل الآلاف ولا النسبة', () => {
    expect(tidyText('1,500.75 ريال و3.5%')).toBe('1,500.75 ريال و 3.5%');
  });
  it('لا مسافة قبل علامة الوقف، ومسافة بعدها', () => {
    expect(tidyText('كلمة ،كلمة.كلمة')).toBe('كلمة، كلمة. كلمة');
  });
  it('firstSentences ينقّي ما يقطعه', () => {
    expect(firstSentences('أ.ب')).toBe('أ. ب');
  });
  it('الخلاصة المحفوظة تُنقّى قبل صفحة صاحب القرار', () => {
    expect(execSummary({ summary: 'المستفيدون 50 طالبا.30طالب', sections: [] }).summary).toBe('المستفيدون 50 طالبا. 30 طالب');
  });
});
