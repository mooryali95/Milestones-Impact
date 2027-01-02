// أفعال المشارك في البحث: عندنا فقراره، وعنده فتذكيره، ولا يُذكَّر من ينتظر قرارنا ولا على صندوق لم يُقرأ كله
import { describe, expect, it } from 'vitest';
import { actionsFor, askable, nudgeable, waitingFor } from './search-actions.js';

const H = (id) => ({ kind: 'participant', id, title: id });
const item = (x) => ({ kind: 'requirement', kind_ar: 'متطلب للمراجعة', id: 'r1', sub: 'خطة التطوير', to: { tab: 'participants', id: 'p1' }, ...x });
const box = (items, x = {}) => ({ success: true, items, capped: [], skipped: [], ...x });
const act = (h, b, steps, canWrite = true) => actionsFor(h, { waits: waitingFor(b, [h.id]), steps, canWrite });

describe('أفعال البحث', () => {
  it('ما ينتظرنا يفتح قراره في الطابور، ولا يظهر معه تذكير', () => {
    const b = box([item({ participant_id: 'p1' })]);
    expect(act(H('p1'), b, new Map([['p1', 'خطوة']]))).toMatchObject([{ title: 'راجع: متطلب للمراجعة', to: { tab: 'review', query: 'kind=requirement&item=r1' } }]);
    expect(nudgeable(b, ['p1', 'p2'])).toEqual(['p2']);
    expect(act(H('p1'), b, null, false)[0].title).toBe('اعرض: متطلب للمراجعة');
  });
  it('الوثيقة يُعرف صاحبها بمعرّف البند، والغياب بلا ورقة يفتح ملفه', () => {
    expect(act(H('p1'), box([item({ kind: 'capstone', kind_ar: 'وثيقة', id: 'p1' })]), null)).toHaveLength(1);
    expect(act(H('p1'), box([item({ kind: 'attendance_check', participant_id: 'p1' })]), null)[0].to).toMatchObject({ tab: 'participants', id: 'p1' });
  });
  it('التذكير لمن يصله وحده، ولمن يكتب وحده، وبلا صندوق مقروء كله لا يُعرض', () => {
    expect(act(H('p2'), box([]), new Map([['p2', 'ارفع الواجب']]))).toMatchObject([{ title: 'أرسل تذكيرًا', sub: 'ارفع الواجب', nudge: 'p2' }]);
    expect(act(H('p2'), box([]), new Map())).toEqual([]);
    expect(act(H('p2'), box([]), new Map([['p2', 'س']]), false)).toEqual([]);
    for (const b of [null, box([], { skipped: ['final'] }), box([], { capped: ['model'] })]) expect(nudgeable(b, ['p2'])).toEqual([]);
  });
  it('يُسأل عن أول ثلاثة مشاركين لا عن كل النتائج', () => expect(askable([{ kind: 'org', id: 'o' }, ...['a', 'b', 'c', 'd'].map(H)])).toEqual(['a', 'b', 'c']));
});
