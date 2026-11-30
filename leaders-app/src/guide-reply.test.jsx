// المساعد الذكي، المرحلة 4: سطر المصدر و«هل أجاب هذا؟» و«هل تقصد» في محادثة المشارك (guide-reply.js وGuideChat)
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bookTarget, cardParts, notEnoughAction, OPEN_BOOK, replyKind } from './guide-reply.js';
import { cardSourceLine } from '../../supabase/functions/leaders-api/guide-bank.js';

const calls = [];
let replies = [];
vi.mock('./api.js', () => ({ call: vi.fn((action, body) => {
  calls.push([action, body]);
  if (action === 'guide.state') return Promise.resolve({ success: true, gate: { ok: true }, left: { day: 5, month: 20 }, retention_days: 90, messages: [] });
  if (action === 'guide.ask') return Promise.resolve(replies.shift());
  return Promise.resolve({ success: true });
}), lastRead: { get: () => null } }));
const { GuideChat } = await import('./screens/Guidance.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const REF = { dimension: 'd1', chapter_key: 'k1', chapter: 'المعالم', section: 'المعلم والبوابة' };
const card = (model) => ({ success: true, left: { day: 5, month: 20 }, reply: { id: 11, text: `كل بوابة معلم.\n\n${cardSourceLine('المعالم', 'المعلم والبوابة')}`, verdict: 'answered', sources: ['المعالم: المعلم والبوابة'], source: 'local', card_id: 7, ref: REF, model } });
const suggest = { success: true, left: { day: 5, month: 20 }, reply: { id: null, text: 'هل تقصد «الفرق بين المعلم وبوابة المرحلة»؟', verdict: 'suggest', sources: [], source: 'local', suggest: { card_id: 7, title: 'الفرق بين المعلم وبوابة المرحلة' }, model: true } };
const modelReply = { success: true, left: { day: 4, month: 19 }, reply: { id: 12, text: 'على حالتك...', verdict: 'answered', sources: [], source: 'model' } };

let root, host;
beforeEach(() => { calls.length = 0; replies = []; });
afterEach(() => { act(() => root?.unmount()); host?.remove(); });
const flush = async () => { for (let i = 0; i < 5; i++) await act(async () => { await Promise.resolve(); }); };
const mount = async (ui) => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); act(() => root.render(ui)); await flush(); return host; };
const setNative = (el, v) => Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, v);
const askQ = async (h, q) => {
  const t = h.querySelector('textarea');
  act(() => { setNative(t, q); t.dispatchEvent(new Event('input', { bubbles: true })); });
  await act(async () => { h.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  await flush();
};
const btn = (h, label) => [...h.querySelectorAll('button')].find((b) => b.textContent === label);

describe('guide-reply.js', () => {
  it('النوع من الرد وحده', () => {
    expect(replyKind({ role: 'assistant', source: 'local', ref: REF })).toBe('card');
    expect(replyKind({ role: 'assistant', verdict: 'suggest', suggest: { card_id: 7 } })).toBe('suggest');
    expect(replyKind({ role: 'assistant', source: 'model' })).toBe('plain');
    expect(replyKind({ role: 'assistant', source: 'local' })).toBe('plain');   // حقيقة حية بلا موضع في الكتاب
    expect(replyKind({ role: 'user' })).toBe('plain');
  });
  it('سطر المصدر بنص الخادم ولا يتكرر في الجواب', () => {
    const c = cardParts({ body: card(true).reply.text, ref: REF });
    expect(c.line).toBe('من كتابك: باب «المعالم»، قسم «المعلم والبوابة».');
    expect(c.body).toBe('كل بوابة معلم.');
  });
  it('«لا، أريد تطبيقًا» للنموذج إن كان مفعّلًا وبقي من الحد، وإلا للاستشارة', () => {
    expect(notEnoughAction({ model: true }, { day: 2, month: 5 })).toBe('model');
    expect(notEnoughAction({ model: false }, { day: 2, month: 5 })).toBe('consult');
    expect(notEnoughAction({ model: true }, { day: 0, month: 5 })).toBe('consult');
  });
  it('إحالة الكتاب بلا طريق عودة إلى المبادرة', () => {
    expect(bookTarget(REF)).toEqual({ dimension: 'd1', chapter_key: 'k1', look_for: 'المعلم والبوابة', from: 'المعالم', via: 'guide' });
  });
});

describe('GuideChat', () => {
  it('جواب البطاقة: سطر المصدر يفتح الكتاب، و«نعم» تشكر', async () => {
    replies = [card(true)];
    const h = await mount(<GuideChat />);
    await askQ(h, 'ما الفرق بين المعلم والبوابة؟');
    const src = h.querySelector('[data-guide-source]');
    expect(src.textContent).toBe(cardSourceLine('المعالم', 'المعلم والبوابة'));
    expect(h.querySelector('.gd-msg.assistant p').textContent).toBe('كل بوابة معلم.');
    expect(btn(h, 'لم تقنعني، أريد التأكد')).toBeUndefined();
    const seen = [];
    const on = (e) => seen.push(e.detail);
    window.addEventListener(OPEN_BOOK, on);
    act(() => src.click());
    window.removeEventListener(OPEN_BOOK, on);
    expect(seen).toEqual([bookTarget(REF)]);
    act(() => btn(h, 'نعم').click());
    expect(h.querySelector('[data-guide-helped]').textContent).toBe('سرّنا ذلك.');
    // طريق الاستشارة يبقى بعد الجواب
    expect(btn(h, 'لم تقنعني، أريد التأكد')).toBeDefined();
  });
  it('«لا، أريد تطبيقًا على حالتي» والنموذج مفعّل: السؤال نفسه متجاوزًا البنك، بلا تكرار السؤال', async () => {
    replies = [card(true), modelReply];
    const h = await mount(<GuideChat />);
    await askQ(h, 'ما الفرق بين المعلم والبوابة؟');
    await act(async () => btn(h, 'لا، أريد تطبيقًا على حالتي').click());
    await flush();
    expect(calls.filter(([a]) => a === 'guide.ask').at(-1)[1]).toMatchObject({ text: 'ما الفرق بين المعلم والبوابة؟', skip_bank: true });
    expect(h.querySelectorAll('.gd-msg.user').length).toBe(1);
    expect(h.querySelectorAll('.gd-msg.assistant').length).toBe(2);
    expect(btn(h, 'لم تقنعني، أريد التأكد')).toBeDefined();
  });
  it('«لا، أريد تطبيقًا على حالتي» والنموذج مطفأ: الاستشارة بالسؤال، بلا طلب للنموذج', async () => {
    replies = [card(false)];
    const onConfirm = vi.fn();
    const h = await mount(<GuideChat onConfirm={onConfirm} />);
    await askQ(h, 'ما الفرق بين المعلم والبوابة؟');
    await act(async () => btn(h, 'لا، أريد تطبيقًا على حالتي').click());
    expect(onConfirm).toHaveBeenCalledWith('ما الفرق بين المعلم والبوابة؟');
    expect(calls.filter(([a]) => a === 'guide.ask').length).toBe(1);
    expect(calls.some(([a, b]) => a === 'guide.confirm' && b.message_id === 11)).toBe(true);
  });
  it('«هل تقصد»: الاختيار يرسل معرّف البطاقة ويحل الجواب محل السؤال المقترح', async () => {
    replies = [suggest, card(true)];
    const h = await mount(<GuideChat />);
    await askQ(h, 'المعلم والبوابة ايش الفرق');
    expect(h.querySelector('[data-guide-suggest]')).not.toBeNull();
    await act(async () => btn(h, 'نعم، هذا ما أقصد').click());
    await flush();
    expect(calls.filter(([a]) => a === 'guide.ask').at(-1)[1]).toMatchObject({ text: 'المعلم والبوابة ايش الفرق', card_id: 7 });
    expect(h.querySelector('[data-guide-suggest]')).toBeNull();
    expect(h.querySelector('[data-guide-source]')).not.toBeNull();
    expect(h.querySelectorAll('.gd-msg').length).toBe(2);
  });
  it('«هل تقصد»: الرفض يكمل السؤال مساره', async () => {
    replies = [suggest, modelReply];
    const h = await mount(<GuideChat />);
    await askQ(h, 'المعلم والبوابة ايش الفرق');
    await act(async () => btn(h, 'لا، سؤالي مختلف').click());
    await flush();
    expect(calls.filter(([a]) => a === 'guide.ask').at(-1)[1]).toMatchObject({ skip_bank: true });
    expect(h.querySelector('[data-guide-suggest]')).toBeNull();
  });
});
