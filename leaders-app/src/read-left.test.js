import { describe, expect, it } from 'vitest';
import { readLeftAr } from './screens/Handbook.jsx';
import { readingVerdict } from '../../supabase/functions/leaders-api/logic.js';

describe('readLeftAr (R8, T6)', () => {
  it('says how much reading time is left, from the server verdict', () => {
    const v = readingVerdict({ words: 2000, active_seconds: 60, slices: Array(20).fill(30) });
    expect(v.state).not.toBe('read');
    expect(readLeftAr(v)).toBe('بقي نحو 4 دقائق من القراءة ليُحتسب الباب');
    expect(readLeftAr({ ...v, seconds: 290 })).toBe('بقي نحو دقيقة من القراءة ليُحتسب الباب');
  });
  it('asks to go back over the rest when the time is met but coverage is not', () => {
    const v = readingVerdict({ words: 2000, active_seconds: 400, slices: [60, 60, 60, ...Array(17).fill(0)] });
    expect(readLeftAr(v)).toBe('اكتمل الوقت، فمرّ على بقية الباب بتمهل ليُحتسب');
  });
  it('says nothing once read or without a verdict', () => {
    expect(readLeftAr(null)).toBe('');
    expect(readLeftAr(readingVerdict({ words: 400, active_seconds: 200, slices: Array(20).fill(20) }))).toBe('');
  });
});
