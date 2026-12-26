// رأس «وثيقة مبادرتي» وزرها الواحد (doc-step.js): لكل حال جملة وفعل، ولا قاعدة ثانية غير ما يقوله الخادم
import { describe, expect, it } from 'vitest';
import { deadlineAr, docAct, docHead, minutesAr, requestedChapters } from './doc-step.js';

const S = [
  { id: 'a', key: 'initiative-charter', title: 'بطاقة المبادرة', status: 'done', updated_at: '2026-12-01T00:00:00Z', answers: { x: 'س' } },
  { id: 'b', key: 'risk-register', title: 'سجل المخاطر', minutes: 15 },
];
describe('الفعل الواحد', () => {
  it('الموعد المنقضي أولًا، ثم المطلوب تعديله، ثم التقديم، ثم الفصل التالي', () => {
    const left = [{ id: 'b', title: 'سجل المخاطر', edited: false }];
    expect(docAct({ editable: false, canSubmit: true })).toBe(null);
    expect(docAct({ editable: true, overdue: true, requested: left })).toEqual({ kind: 'extend' });
    expect(docAct({ editable: true, canSubmit: true, requested: left, returned: true })).toMatchObject({ kind: 'open', id: 'b', verb: 'افتح' });
    expect(docAct({ editable: true, canSubmit: true, next: S[1], requested: [{ ...left[0], edited: true }] })).toEqual({ kind: 'submit' });
    expect(docAct({ editable: true, next: S[1] })).toEqual({ kind: 'open', id: 'b', title: 'سجل المخاطر' });
    // لا فصل يُفتح والتقديم ممنوع: يبقى التقديم ظاهرًا بسببه، لا صفحة بلا فعل
    expect(docAct({ editable: true })).toEqual({ kind: 'submit' });
  });
  it('«عدّلته» من وقت الإعادة وحده، وبلا وقت لا يُدّعى التعديل', () => {
    const r = { chapters: [{ key: 'initiative-charter' }, { key: 'غائب' }] };
    expect(requestedChapters(r, S, '2026-11-30T00:00:00Z').map((x) => [x.id, x.edited])).toEqual([['a', true], [null, false]]);
    expect(requestedChapters(r, S, '2026-12-02T00:00:00Z')[0].edited).toBe(false);
    expect(requestedChapters(r, S, null)[0].edited).toBe(false);
    expect(requestedChapters(null, S, null)).toEqual([]);
  });
});
describe('العنوان والسطر', () => {
  it('كل حال بجملتها', () => {
    const title = (c, more = {}) => docHead({ c, act: null, next: null, ...more }).title;
    expect(title({ status: 'approved', approved_at: '2026-12-24' })).toBe('اعتُمدت وثيقتك');
    expect(title({ status: 'accepted' })).toBe('قُيّمت وثيقتك');
    expect(title({ status: 'submitted' })).toBe('وثيقتك عند مستشارك');
    expect(title({ status: 'returned', stage: { key: 'resubmitting' } })).toBe('فتحت وثيقتك لتحسينها');
    expect(title({ status: 'returned', review: { note: 'س', reviewed_at: '2026-12-22' } })).toBe('كتب لك مستشارك');
    expect(title({ status: 'returned' })).toBe('أُعيدت وثيقتك لتحسينها');
    expect(title({ status: 'draft' }, { act: { kind: 'open' }, next: S[1] })).toBe('الفصل التالي: سجل المخاطر');
    expect(title({ status: 'draft' }, { canSubmit: true })).toBe('وثيقتك جاهزة');
    expect(title({ status: 'draft' }, { act: { kind: 'submit' } })).toBe('بقي القليل قبل التقديم');
  });
  it('الدقائق والمهلة: العاقبة بيومها كما يقوله الخادم، وبلا موعد لا سطر', () => {
    expect([minutesAr(15), minutesAr(2), minutesAr(0), minutesAr(null)]).toEqual(['نحو 15 دقيقة.', 'نحو دقيقتين.', '', '']);
    expect(deadlineAr({})).toBe('');
    expect(deadlineAr({ deadline: '2099-03-20', zeroAfter: '2099-03-20' })).toMatch(/^أعد تقديم وثيقتك قبل نهاية .*، وإلا حُسبت درجتها صفرًا\.$/);
    expect(deadlineAr({ deadline: '2099-03-10', zeroAfter: '2099-03-20' })).toMatch(/10 .*وإن لم تُقدَّم حتى نهاية 20 /);
    expect(deadlineAr({ deadline: '2099-03-20' })).not.toContain('صفر');
  });
});
