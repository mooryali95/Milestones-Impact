import { describe, expect, it } from 'vitest';
import { filterNote, printTitle } from './AnswersPanel.jsx';
import { fileNameFor } from './brand/xlsx.js';

describe('طباعة إجابات القياس', () => {
  it('اسم PDF عربي بالمشارك وتاريخ الرياض', () => {
    expect(printTitle('سارة', new Date('2026-12-14T21:30:00Z'))).toBe('إجابات القياس - سارة - 2026-12-15');
  });
  it('النسخة المصفّاة تقول ذلك على الورق، والكاملة بلا سطر', () => {
    expect(filterNote('خاطئ أو جزئي', '')).toBe('نسخة مصفّاة: خاطئ أو جزئي');
    expect(filterNote('', '')).toBe('');
    expect(filterNote('', 'impact')).toContain('نسخة مصفّاة: البعد');
  });
});

describe('اسم ملف Excel بتوقيت الرياض', () => {
  it('بعد منتصف الليل في الرياض يحمل اليوم نفسه', () => {
    expect(fileNameFor({ file: 'Participants' }, new Date('2026-12-14T21:30:00Z'))).toBe('Milestone-Impact_Participants_2026-12-15.xlsx');
  });
});
