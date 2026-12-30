// تحكم القاعة أمام خمسين مشاركًا: ما لا رجوع فيه يُسأل عنه، وما تغيّر من جهاز آخر لا يُنفَّذ على غير ما قُصد
// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HallControl from '../../shared/hall/HallControl.jsx';
import { HOLD_MS, POLL_MS } from '../../shared/hall/useHall.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, host, h, sent, yes, asked, toasts;
const S = (n) => ({ id: `k${n}`, sort: n, question: 'why', text_ar: `الجملة ${n}` });
const P = (id, o = {}) => ({ id, name: `مشارك ${id}`, team: 'lead', table: 1, joined: true, present: true, answered: false, stances: [], ...o });
const hall = (o = {}) => ({ success: true, topic: { id: 't1', title_ar: 'موضوع' }, sentences: [S(1), S(2), S(3)], sentence: S(1), revealed: false, answered: 1, total: 3,
  people: [P('a'), P('b'), P('c')], teams: { lead: { count: 3, present: 3 } }, tables: [], ...o, session: { id: 's1', mode: 'live', stage: 'round', round: 1, version: 1, split_method: 'mixed', code: '482113', ...o.session } });
const flush = async (ms = 0) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
const btn = (t) => [...host.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(t));
const press = async (t) => { await act(async () => { btn(t).click(); }); await flush(5); };
const set = async (el, value) => { await act(async () => { const p = el.tagName === 'SELECT' ? HTMLSelectElement : HTMLInputElement; Object.getOwnPropertyDescriptor(p.prototype, 'value').set.call(el, value); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); }); };
const change = (o) => { h = hall({ ...h, ...o, session: { ...h.session, ...o.session, version: h.session.version + 1 } }); };
const view = (cohortId = 'c1') => <HallControl cohortId={cohortId} call={call} toast={(t) => toasts.push(t)} confirm={confirm} />;
const call = async (key, body) => { if (key !== 'state') sent.push([key, body]); return h; };
const confirm = async (text) => { asked.push(text); return typeof yes === 'function' ? yes() : yes; };
const open = async (state) => { h = state; await act(async () => root.render(view())); await flush(5); };

beforeEach(() => { vi.useFakeTimers(); sent = []; asked = []; toasts = []; yes = true; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });

describe('ما لا رجوع فيه', () => {
  it('الكشف يُسأل عنه والإجابة مفتوحة، ولا يُسأل بعد انتهاء الوقت أو اكتمالها', async () => {
    yes = false;
    await open(hall());
    await press('اكشف المفتاح');
    expect([asked.length, sent.length]).toEqual([1, 0]);
    change({ session: { ends_at: new Date(Date.now() - 1000).toISOString() } });
    await flush(POLL_MS.live); await flush(5);
    await press('اكشف المفتاح');
    expect([asked.length, sent.length]).toEqual([1, 1]);
  });
  it('المسار الذاتي لا يقفل الإجابة بالوقت: يُسأل ولو انتهى المؤقت، ولا يُقال إنها أُقفلت', async () => {
    yes = false;
    await open(hall({ session: { mode: 'self', ends_at: new Date(Date.now() - 1000).toISOString() } }));
    await press('اكشف المفتاح');
    expect([asked.length, sent.length]).toEqual([1, 0]);
    expect(host.textContent).not.toContain('أُقفلت الإجابة');
  });
});

describe('جهازان على قاعة واحدة', () => {
  it('تغيّرت الجملة وسؤال الكشف مفتوح: لا يُكشف غير ما سُئل عنه', async () => {
    let answer;
    yes = () => new Promise((r) => { answer = r; });
    await open(hall());
    await press('اكشف المفتاح');
    change({ sentence: S(2) });
    await flush(POLL_MS.live); await flush(5);
    await act(async () => answer(true)); await flush(5);
    expect(sent).toEqual([]);
    expect(toasts.at(-1)).toContain('تغيّرت الجملة المعروضة');
  });
  it('كُشف المفتاح من جهاز آخر فتبدّل الزر في مكانه: نقرة تلك اللحظة لا تقفز جملة', async () => {
    await open(hall());
    change({ revealed: true, session: { stage: 'reveal' } });
    await flush(POLL_MS.live); await flush(5);
    await press('الجملة التالية');
    expect(sent).toEqual([]);
    await flush(HOLD_MS);
    await press('الجملة التالية');
    expect(sent).toEqual([['step', { session_id: 's1', next: true, from: hall().sentence.id }]]);
  });
});

describe('الجملة المختارة والشخصية', () => {
  it('الاختيار يبقى مع إسناد قائد، ولا يُعرض على قاعة ليس في موضوعها', async () => {
    await open(hall());
    await set(host.querySelector('[aria-label="الجملة المعروضة"]'), 'k3');
    await act(async () => host.querySelector('.hall-row').click());
    await press('اجعله القائد');
    expect(btn('اعرض الجملة المختارة')).toBeTruthy();
    h = hall({ sentences: [S(7)], sentence: S(7), session: { id: 's2' } });
    await act(async () => root.render(view('c2'))); await flush(5);
    expect(btn('اعرض الجملة المختارة')).toBeFalsy();
  });
  it('بعد إسناد الشخصية لا يقع التركيز على خطوة القاعة، ولا يعود النموذج وحده', async () => {
    await open(hall({ revealed: true, session: { stage: 'reveal' } }));
    await act(async () => host.querySelector('.hall-row').click());
    await press('الشخصية الافتراضية');
    const input = host.querySelector('.hall-person form input');
    await set(input, 'راعي المشروع'); input.focus();
    change({ people: [P('a', { persona: true }), P('b'), P('c')] });
    await act(async () => host.querySelector('.hall-person form').requestSubmit()); await flush(5);
    expect(sent.at(-1)[1]).toMatchObject({ participant_id: 'a', persona: true, persona_ar: 'راعي المشروع' });
    expect(document.activeElement).toBe(host.querySelector('.hall-person'));
    change({ people: [P('a'), P('b', { persona: true }), P('c')] });
    await flush(POLL_MS.live); await flush(5);
    expect(host.querySelector('.hall-person form')).toBeNull();
  });
});

describe('شاشة العرض', () => {
  it('لا رمز ولا اسم كامل، ونص التقسيم يقول ما هو واقع', async () => {
    await open(hall({ sentence: null, session: { stage: 'enter' } }));
    expect(host.querySelector('.hall-screen').textContent).not.toContain('482113');
    h = hall({ session: { id: 's3', stage: 'split' }, people: [P('a', { team: null, table: null })] });
    await act(async () => root.render(view('c3'))); await flush(5);
    expect(host.querySelector('.hall-screen').textContent).toContain('يُقسَّم الحضور الآن إلى فرق');
    h = hall({ session: { id: 's4', stage: 'split' } });
    await act(async () => root.render(view('c4'))); await flush(5);
    expect(host.querySelector('.hall-screen').textContent).toContain('اعرف فريقك وطاولتك من جوالك');
  });
});

describe('فرق الجلسة السابقة', () => {
  const before = (o = {}) => hall({ sentence: null, previous: 2, people: [P('a', { team: null, table: null, was: 'lead' }), P('b', { team: null, table: null, was: 'lead' }), P('c', { team: null, table: null })], ...o, session: { stage: 'train', split_method: null, ...o.session } });
  it('يراها الخبير ويبقيها بزر، ولا تُرسم على شاشة العرض', async () => {
    await open(before());
    expect(host.textContent).toContain('فرق الجلسة السابقة: فريق القيادة 2');
    expect(host.querySelector('.hall-screen').innerHTML).not.toContain('فريق القيادة، ');
    await press('أبقِ الفرق السابقة');
    expect(sent).toEqual([['split', { session_id: 's1', method: 'keep' }]]);
    expect(asked).toEqual([]);
  });
  it('التوزيع الآلي يستبدلها فيُسأل عنه، وبعد التوزيع لا زر إبقاء', async () => {
    yes = false;
    await open(before());
    await press('آلي متنوع المستويات');
    expect([asked.length, sent.length]).toEqual([1, 0]);
    expect(asked[0]).toContain('أبقِ الفرق السابقة');
    change({ session: { stage: 'split', split_method: 'mixed' } });
    await flush(POLL_MS.live); await flush(5);
    expect(btn('أبقِ الفرق السابقة')).toBeFalsy();
  });
});
