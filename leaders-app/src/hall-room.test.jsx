// غرفة تحكم القاعة وشاشة عرضها: السؤال في مكانه، وما يراه الحضور لا يحمل ما للخبير
// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HallRoom from './screens/HallRoom.jsx';
import HallDisplay from './screens/HallDisplay.jsx';
import { HOLD_MS, POLL_MS } from '../../shared/hall/useHall.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, host, h, sent, left;
const S = (n) => ({ id: `k${n}`, sort: n, question: 'why', text_ar: `الجملة رقم ${n}`, explain_ar: 'شرحها', key: h?.revealed ? 'false' : undefined });
const P = (id, o = {}) => ({ id, name: `مشارك ${id}`, team: 'lead', table: 1, joined: true, present: true, answered: false, stances: [], ...o });
const hall = (stage, o = {}) => ({ success: true, can_control: true, topic: { id: 't1', title_ar: 'موضوع' }, sentences: [S(1), S(2)], sentence: S(1), revealed: false, answered: 1, total: 3, distribution: { true2: 1 },
  people: [P('a', { choice: 'true', confidence: 2, answered: true }), P('b', { hand: true }), P('c')], teams: { lead: { count: 3, present: 3 } }, tables: [], ...o, session: { id: 's1', mode: 'live', stage, round: 1, version: 1, split_method: 'mixed', code: '482113', ...o.session } });
const flush = async (ms = 5) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
const btn = (t) => [...host.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(t));
const press = async (t) => { await flush(460); await act(async () => btn(t).click()); await flush(); };
let fail = null;
const call = async (key, body) => { if (key !== 'state') sent.push([key, body]); return (key === 'state' ? fail : null) || (reply && key !== 'state' ? reply : h); };
let reply = null;
const show = async (state, el) => { h = state; await act(async () => root.render(el || <HallRoom cohort={{ id: 'c1', name: 'دفعة' }} call={call} screen="/x/s/c1" backLabel="→ الجلسات والحضور" onExit={() => { left += 1; }} />)); await flush(); };
const ask = () => host.querySelector('[role="alertdialog"]');

beforeEach(() => { vi.useFakeTimers(); window.scrollTo = () => {}; sent = []; fail = null; reply = null; left = 0; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });

describe('غرفة التحكم', () => {
  it('الكشف يُسأل عنه في مكانه: «تراجع» وEscape لا يرسلان، والتركيز يعود إلى الزر', async () => {
    await show(hall('round'));
    btn('اكشف الجواب').focus();
    await press('اكشف الجواب');
    expect(ask().textContent).toContain('أجاب 1 من 3');
    expect(document.activeElement.textContent).toBe('تراجع');
    await press('تراجع');
    await press('اكشف الجواب');
    await act(async () => ask().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))); await flush(40);
    expect([ask(), sent.length]).toEqual([null, 0]);
    expect(document.activeElement).toBe(btn('اكشف الجواب'));
    await press('اكشف الجواب'); await press('اكشف الآن');
    expect(sent).toEqual([['step', { session_id: 's1', stage: 'reveal', from: 'k1' }]]);
  });
  it('نقرتان على الزر الواحد خطوة واحدة، ولو تبدّلت المرحلة وحدها', async () => {
    await show(hall('enter', { sentence: null }));
    await flush(460);
    const go = btn('ابدأ التدريب');
    h = hall('train', { sentence: null, session: { version: 2 } });
    await act(async () => go.click()); await flush();
    await act(async () => btn('قسّم الفرق').click()); await flush();
    expect(host.textContent).not.toContain('كيف تقسّم الفرق؟');
    await flush(HOLD_MS);
    await press('قسّم الفرق');
    expect(host.textContent).toContain('كيف تقسّم الفرق؟');
    expect(sent.map((x) => x[0])).toEqual(['step']);
  });
  it('نقرتان سريعتان لا تقعان على ما حلّ محل الزر: لا يُكشف ولا يُقسَّم ولا تُغلق القاعة', async () => {
    const twice = async (t) => { await flush(460); await act(async () => btn(t).click()); await flush(120); await act(async () => host.querySelector('.hr-go').click()); await flush(); };
    await show(hall('round'));
    await twice('اكشف الجواب');
    expect([!!ask(), sent.length]).toEqual([true, 0]);
    await press('تراجع');
    await show(hall('train', { sentence: null, session: { split_method: null } }), <HallRoom key="b" cohort={{ id: 'c1' }} call={call} screen="/x/s/c1" backLabel="→ الجلسات والحضور" onExit={() => {}} />);
    await twice('قسّم الفرق');
    expect([host.textContent.includes('كيف تقسّم الفرق؟'), sent.length]).toEqual([true, 0]);
    await twice('وزّع الفرق');
    expect([ask().textContent.includes('مشاركين في فرقهم'), sent.length]).toEqual([true, 0]);
    await press('أعد التوزيع');
    expect(sent.map((x) => x[0])).toEqual(['split']);
  });
  it('رد مختصر لطلب نُفّذ: تُقرأ الحالة، ولا يُقال إن القاعة أُغلقت', async () => {
    await show(hall('enter', { sentence: null }));
    reply = { success: true, replayed: true }; h = hall('train', { sentence: null, session: { version: 2 } });
    await press('ابدأ التدريب');
    expect(host.textContent).not.toContain('أُغلقت');
    expect(btn('قسّم الفرق')).toBeTruthy();
  });
  it('الرفض من الخادم يُقال بنصه لا انقطاعًا، والتقسيم متاح في المسار الذاتي', async () => {
    await show(hall('round', { session: { mode: 'self' } }));
    expect(btn('غيّر التقسيم')).toBeTruthy();
    fail = { success: false, code: 'session', message: 'انتهت جلستك' };
    await flush(POLL_MS.live * 6);
    expect(host.textContent).toContain('انتهت جلستك');
    expect(host.textContent).not.toContain('انقطع الاتصال');
  });
  it('من صفحة داخل الغرفة رجوع واحد إلى الغرفة، والتركيز يعود إلى الزر الواحد', async () => {
    await show(hall('round'));
    await press('المشاركون والفرق');
    expect(btn('→ الجلسات والحضور')).toBeUndefined();
    await press('عودة إلى القاعة'); await flush(60);
    expect(document.activeElement).toBe(btn('اكشف الجواب'));
  });
  it('الفرق السابقة أول الخيارات، وتُبقى بلا سؤال', async () => {
    await show(hall('train', { sentence: null, previous: 2, people: [P('a', { team: null, was: 'lead' })], session: { split_method: null } }));
    await press('قسّم الفرق'); await press('أبقِ الفرق');
    expect(sent).toEqual([['split', { session_id: 's1', method: 'keep' }]]);
  });
  it('أُغلقت من جهاز آخر وسؤال مفتوح: يُلغى السؤال ويُقال ما حدث، ولا نموذج فتح', async () => {
    await show(hall('round'));
    await press('اكشف الجواب');
    h = { success: true, session: null, topics: [], workshops: [] };
    await flush(POLL_MS.live); await flush();
    expect(host.textContent).toContain('أُغلقت من جهاز آخر');
    expect([ask(), btn('افتح القاعة'), sent.length]).toEqual([null, undefined, 0]);
    await press('→ الجلسات والحضور');
    expect(left).toBe(1);
  });
  it('من لا يملك الإدارة يرى الحال بلا زر ولا أعداد الخبير', async () => {
    await show(hall('round', { can_control: false }));
    expect(host.textContent).toContain('إدارة القاعة لهذه الدفعة عند إدارة البرنامج');
    expect([btn('اكشف الجواب'), btn('أغلق القاعة'), btn('+30')]).toEqual([undefined, undefined, undefined]);
    expect(host.textContent).not.toContain('لك وحدك');
  });
  it('الأفراد: نقل إلى فريق يبقي المفتوح مكانه، والفريق نفسه لا يُرسل', async () => {
    await show(hall('round'));
    await press('رفعوا أيديهم'); await press('مشارك b');
    await press('فريق القيادة');
    expect(sent).toEqual([]);
    h = hall('round', { people: [P('a'), P('b', { team: 'eval' }), P('c')], session: { version: 2 } });
    await press('فريق التقييم');
    expect(sent).toEqual([['assign', { session_id: 's1', participant_id: 'b', team: 'eval' }]]);
    expect(btn('مشارك b').getAttribute('aria-expanded')).toBe('true');
  });
});

describe('شاشة العرض', () => {
  const display = <HallDisplay cohortId="c1" call={call} />;
  it('قبل الكشف: لا حكم ولا توزيع ولا رمز ولا زر تحكم، وبعده الجواب', async () => {
    await show(hall('round'), display);
    expect(host.textContent).toContain('الجملة رقم 1');
    expect(host.innerHTML).not.toMatch(/حكمه|482113|اكشف|لك وحدك/);
    expect(host.querySelector('[role="button"]')).toBeNull();
    h = { ...hall('reveal', { session: { version: 2 } }), revealed: true, sentence: { ...S(1), key: 'false' } };
    await flush(POLL_MS.live); await flush();
    expect(host.textContent).toContain('الجواب: الجملة خاطئة');
  });
  it('قبل فتح القاعة وبعد إغلاقها جملة واحدة، والرفض يُقال ومعه باب البوابة', async () => {
    const none = { success: true, session: null, topics: [], workshops: [] };
    await show(none, display);
    expect(host.textContent).toContain('تبدأ القاعة بعد لحظات');
    h = hall('enter'); await flush(4000); await flush();
    h = none; await flush(POLL_MS.live); await flush();
    expect(host.textContent).toContain('انتهت الجلسة');
    fail = { success: false, code: 'session', message: 'انتهت جلستك' }; h = hall('round');
    await flush(POLL_MS.live * 60); await flush();
    expect(host.querySelector('[role="alert"]').textContent).toBe('انتهت جلستك');
    fail = null;
    await show({ success: false, message: 'هذه الدفعة ليست من دفعاتك' }, <HallDisplay key="x" cohortId="c2" call={call} />);
    expect(host.querySelector('[role="alert"]').textContent).toBe('هذه الدفعة ليست من دفعاتك');
    expect(host.querySelector('a').getAttribute('href')).toBe('/x?view=sessions');
  });
});
