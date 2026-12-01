import { describe, expect, it } from 'vitest';
import { autoGroups, cleanGroupSettings, cleanStageModes, contentLevels } from '../../supabase/functions/leaders-api/logic.js';

const lv = (l) => ({ milestone: l, impact: l, leadership: l });
const people = [
  ...['a1', 'a2', 'a3'].map((id) => ({ id, name: id, levels: lv('advanced') })),
  ...['i1', 'i2', 'i3'].map((id) => ({ id, name: id, levels: lv('intermediate') })),
  ...['b1', 'b2', 'b3'].map((id) => ({ id, name: id, levels: lv('beginner') })),
];

describe('نمط المجموعة', () => {
  it('الدفعة المتجانسة تعطي المحتوى بمستواها الموحد، والمختلطة بمستوى المشارك', () => {
    const mine = { milestone: 'advanced', impact: 'beginner', leadership: 'intermediate' };
    expect(contentLevels(mine, { level_mode: 'uniform', content_level: 'beginner' })).toEqual(lv('beginner'));
    expect(contentLevels(mine, { level_mode: 'mixed' })).toBe(mine);
    expect(contentLevels(mine, null)).toBe(mine);
    expect(contentLevels(mine, { level_mode: 'uniform', content_level: null })).toBe(mine);
  });

  it('التوزيع المتنوع يضع كل المستويات في كل مجموعة بأحجام متوازنة', () => {
    const g = autoGroups(people, 3, 'mixed');
    expect(g.map((x) => x.length)).toEqual([3, 3, 3]);
    for (const grp of g) expect(new Set(grp.map((id) => id[0])).size).toBe(3);
    expect(autoGroups(people, 3, 'mixed')).toEqual(g);
  });

  it('التوزيع بالمستوى يجمع المتقاربين', () => {
    const g = autoGroups(people, 3, 'level');
    expect(g.map((grp) => new Set(grp.map((id) => id[0])).size)).toEqual([1, 1, 1]);
    expect(g[0][0][0]).toBe('b');
  });

  it('ينظف الإعدادات ويرفض المجهول', () => {
    expect(cleanStageModes({ a: 'groups', b: 'x', ghost: 'shared' }, ['a', 'b'])).toEqual({ a: 'groups' });
    expect(cleanGroupSettings({ level_mode: 'uniform', content_level: 'beginner', project_mode: 'group' })).toEqual({ level_mode: 'uniform', content_level: 'beginner', project_mode: 'group' });
    expect(() => cleanGroupSettings({ level_mode: 'x' })).toThrow();
    expect(cleanGroupSettings({ content_level: 'x' })).toEqual({ content_level: null });
  });
});

import { defaultWorkMode, workModeOf } from '../../supabase/functions/leaders-api/logic.js';
describe('نمط العمل الافتراضي من نوع المرحلة', () => {
  const req = (stage_key, kind) => ({ stage_key, kind });
  it('من الأنشطة: الجلسات جماعي، التوجيه مجموعات، النماذج فردي', () => {
    expect(defaultWorkMode({ key: 'x' }, [req('x', 'workshop'), req('x', 'reading')])).toBe('shared');
    expect(defaultWorkMode({ key: 'x' }, [req('x', 'coaching')])).toBe('groups');
    expect(defaultWorkMode({ key: 'x' }, [req('x', 'form'), req('x', 'capstone')])).toBe('individual');
    expect(defaultWorkMode({ key: 'x' }, [req('y', 'coaching')])).toBe('individual');
  });
  it('من المفتاح حين لا أنشطة تحسم', () => {
    expect(defaultWorkMode({ key: 'training' })).toBe('shared');
    expect(defaultWorkMode({ key: 'consulting' })).toBe('groups');
    expect(defaultWorkMode({ key: 'ojt_coaching' })).toBe('groups');
    expect(defaultWorkMode({ key: 'profile' })).toBe('individual');
    expect(defaultWorkMode({ key: 'evaluation' })).toBe('individual');
  });
  it('المحدد صراحة يغلب، والقيمة المجهولة تعود للافتراضي', () => {
    expect(workModeOf({ key: 'training' }, { training: 'groups' })).toBe('groups');
    expect(workModeOf({ key: 'training' }, { training: 'x' })).toBe('shared');
    expect(workModeOf({ key: 'profile' }, null)).toBe('individual');
  });
});
