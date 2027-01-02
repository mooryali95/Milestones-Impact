// حسم الدفعة المعلّقة: نص واحد للطابور وملف الدفعة، والنسخة المقروءة وما كُتب في طلب الحسم نفسه
import { describe, expect, it } from 'vitest';
import { heldBody, heldDecision } from './held-decision.js';

const D = (note = 'held: المبلغ 5000 أقل من 9900') => ({ item_ar: 'إكمال البرنامج', held_seen: 'h1', participant: { full_name: 'نورة' }, payment: { id: 'y1', status: 'expired', note, amount_cents: 9900, currency: 'USD', order_id: 'o1' } });
describe('الدفعة المعلّقة', () => {
  it('الطلب يحمل ما قُرئ، والملاحظة حين كُتبت وحدها', () => {
    expect(heldBody(D(), 'accept', '')).toEqual({ id: 'y1', decision: 'accept', seen: 'h1' });
    expect(heldBody(D(), 'close', ' أُعيد المبلغ ')).toMatchObject({ decision: 'close', seen: 'h1' });
    expect(heldBody(D(), 'close', ' أُعيد المبلغ ').note.trim()).toBe('أُعيد المبلغ');
    expect(heldBody({ ...D(), held_seen: undefined }, 'accept', '')).toEqual({ id: 'y1', decision: 'accept' });
  });
  it('كل قرار يُسأل قبله، لأنه بلا تراجع', () => {
    const h = heldDecision(D());
    expect(JSON.stringify(h)).toContain('نورة');
    expect(JSON.stringify(h)).toContain('إكمال البرنامج');
  });
});
