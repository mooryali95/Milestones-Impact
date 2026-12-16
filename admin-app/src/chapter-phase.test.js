// مرحلة الفصل والعداد المقسوم (تصور صفحة المبادرة، المرحلة ب، 2026-12-16)
import { describe, expect, it } from 'vitest';
import { chapterPhase, draftHidden, isDraftPhase, phaseCounts } from '../../supabase/functions/leaders-api/chapter-phase.js';
import { phaseCountAr } from './chapter-reader.js';
import { CHAPTER_READ_AR } from '../../supabase/functions/leaders-api/labels.js';

describe('chapterPhase', () => {
  it('يشتق المرحلة مما يصل أصلًا', () => {
    expect(chapterPhase(null)).toBe('not_started');
    expect(chapterPhase({})).toBe('not_started');
    expect(chapterPhase({ status: 'draft', updated_at: '2026-12-15T10:00:00Z' })).toBe('draft');
    expect(chapterPhase({ status: 'returned' })).toBe('returned');
    expect(chapterPhase({ status: 'reviewed' })).toBe('reviewed');
    expect(chapterPhase({ status: 'submitted', submitted_at: '2026-12-15T10:00:00Z', updated_at: '2026-12-15T10:00:00Z' })).toBe('submitted');
  });
  it('عُدّل بعد الإرسال حين يتأخر آخر حفظ عن الإرسال أكثر من دقيقة', () => {
    expect(chapterPhase({ status: 'submitted', submitted_at: '2026-12-15T10:00:00Z', updated_at: '2026-12-15T10:00:30Z' })).toBe('submitted');
    expect(chapterPhase({ status: 'submitted', submitted_at: '2026-12-15T10:00:00Z', updated_at: '2026-12-15T11:00:00Z' })).toBe('edited');
    expect(chapterPhase({ status: 'submitted', submitted_at: null, updated_at: '2026-12-15T11:00:00Z' })).toBe('submitted');
  });
  it('isDraftPhase', () => {
    expect(isDraftPhase({ status: 'draft' })).toBe(true);
    expect(isDraftPhase({ status: 'submitted' })).toBe(false);
  });
});

describe('العداد المقسوم', () => {
  const secs = [{ status: 'draft' }, { status: 'draft' }, { status: 'submitted' }, { status: 'reviewed' }, { status: 'returned' }, {}];
  it('يعد المُرسلة والمسودات ولا يعد ما لم يبدأ', () => {
    expect(phaseCounts(secs)).toEqual({ submitted: 3, drafts: 2 });
    expect(phaseCounts(null)).toEqual({ submitted: 0, drafts: 0 });
  });
  it('نصه من labels.js', () => {
    expect(phaseCountAr(secs)).toBe('3 مُرسلة · 2 مسودة');
    expect(phaseCountAr([{ status: 'submitted' }])).toBe('1 مُرسلة');
    expect(CHAPTER_READ_AR.phases(0, 1)).toBe('0 مُرسلة · 1 مسودة');
  });
});

describe('draftHidden (حد الخادم)', () => {
  it('مسودة لم تُقدَّم وثيقتها وحدها', () => {
    expect(draftHidden({ status: 'draft' }, null)).toBe(true);
    expect(draftHidden({ status: 'draft' }, { submitted_at: '2026-12-01T00:00:00Z' })).toBe(false);
    expect(draftHidden({ status: 'submitted' }, null)).toBe(false);
    expect(draftHidden(null, null)).toBe(false);
  });
});
