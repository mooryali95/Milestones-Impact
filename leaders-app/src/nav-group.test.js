import { describe, expect, it } from 'vitest';
import { groupLocked } from './nav-group.js';

describe('الأقسام المقفلة في التنقل تُجمع تحت عنصر واحد بسطر سبب', () => {
  const W = 'يُفتح بعد اعتماد مسارك';
  it('قسمان مقفلان فأكثر: عنصر واحد في موضع أولها، والعاملة كما هي بترتيبها', () => {
    const out = groupLocked([{ key: 'home', label: 'رحلتي' }, { key: 'handbook', label: 'كتابي', locked: W }, { key: 'capstone', label: 'مبادرتي', locked: W },
      { key: 'lab', label: 'المختبر' }, { key: 'impact', label: 'أثري', locked: 'يُفتح مع القياس البعدي في طور الأثر' }, { key: 'profile', label: 'ملفي' }]);
    expect(out.map((x) => x.key)).toEqual(['home', 'soon', 'lab', 'profile']);
    expect(out[1]).toMatchObject({ group: true, holds: ['handbook', 'capstone', 'impact'], locked: `كتابي، مبادرتي: ${W}. أثري: يُفتح مع القياس البعدي في طور الأثر` });
  });
  it('قسم مقفل واحد يبقى باسمه، وبلا مقفل لا تغيير', () => {
    const one = [{ key: 'home', label: 'رحلتي' }, { key: 'impact', label: 'أثري', locked: 'x' }];
    expect(groupLocked(one)).toBe(one);
    const none = [{ key: 'home', label: 'رحلتي' }];
    expect(groupLocked(none)).toBe(none);
  });
});
