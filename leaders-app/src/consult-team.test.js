// م1 من تصور الأدوار: الاستشارة التي يختارها المشارك من فريق دفعته وحده، وخلوّ الفريق يحيل إلى المشرف العام في الخادم
import { describe, expect, it } from 'vitest';
import { teamScoped } from '../../supabase/functions/leaders-api/logic.js';

describe('teamScoped', () => {
  const ranked = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  it('يبقي خبراء فريق الدفعة وحدهم بترتيبهم، معلَّمين بالفريق', () => {
    expect(teamScoped(ranked, ['c', 'a'])).toEqual([{ id: 'a', team: true }, { id: 'c', team: true }]);
  });
  it('الفريق الفارغ لا يعيد أحدًا من خارج الدفعة', () => {
    expect(teamScoped(ranked, [])).toEqual([]);
    expect(teamScoped(ranked, null)).toEqual([]);
  });
  it('فريق لا أحد منه يخدم الدور: فارغ، والمستدعي يحيل إلى المشرف العام', () => {
    expect(teamScoped(ranked, ['z'])).toEqual([]);
  });
});
