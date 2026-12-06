// التنقل بين المبادرات حين يصل الرابط بلا سياق (?ctx= فارغ): آخر طابور محفوظ للجلسة إن كانت المبادرة فيه وغير متقادم
import { describe, expect, it } from 'vitest';
import { fallbackPos } from './screens/Capstones.jsx';

describe('fallbackPos', () => {
  const q = { ids: ['a', 'b', 'c'], label: 'المرسلة' };
  it('المبادرة في آخر طابور محفوظ: موضعها وسابقها وتاليها', () => {
    expect(fallbackPos(q, 'b')).toEqual({ index: 2, total: 3, prev: 'a', next: 'c', label: 'المرسلة' });
  });
  it('ليست فيه، أو الطابور متقادم بعد قرار، أو لا طابور: لا تنقل', () => {
    expect(fallbackPos(q, 'z')).toBeNull();
    expect(fallbackPos({ ...q, stale: true }, 'b')).toBeNull();
    expect(fallbackPos(null, 'b')).toBeNull();
  });
});
