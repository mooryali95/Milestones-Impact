// حال المعالم في جملة صحيحة لكل عدد (مراجعة المرحلة الثالثة، 2026-12-27)
import { describe, expect, it } from 'vitest';
import { trackSayAr } from './screens/Tracking.jsx';

describe('جملة المتابعة', () => {
  it.each([
    [{ total: 1, done: 0 }, 'لم يصل المَعلم الوحيد بعد.'],
    [{ total: 1, done: 1 }, 'وصل المَعلم الوحيد.'],
    [{ total: 1, done: 0, late: 1 }, 'تأخر المَعلم الوحيد.'],
    [{ total: 2, done: 1 }, 'وصل 1 من مَعلمين.'],
    [{ total: 3, done: 1, late: 1 }, 'وصل 1 من 3 معالم، وتأخر واحد.'],
    [{ total: 12, done: 1, late: 2 }, 'وصل 1 من 12 مَعلمًا، وتأخر اثنان.'],
    [{ total: 11, done: 0, late: 3 }, 'لم يصل بعد أي من 11 مَعلمًا، وتأخر 3.'],
  ])('%j', (m, say) => { expect(trackSayAr(m)).toBe(say); });
});
