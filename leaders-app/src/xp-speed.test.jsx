// @vitest-environment jsdom
// حارس «سرعة القرار» في بوابة الخبير (قرار المالك 2026-12-13): الاختصارات لا تُقرأ أثناء الكتابة، وقوالب الملاحظة تُدرج ولا تُرسل،
// والقرار يُؤجَّل عشر ثوانٍ فالتراجع يلغيه قبل أي طلب، والمغادرة ترسله فورًا بـ keepalive، ولا يُرسل مرتين أبدًا
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DecisionForm from '../../shared/ui/DecisionForm.jsx';
import { createUndoSend, flushOnLeave, UNDO_MS } from '../../shared/ui/undo-send.js';
import { insertTemplate, readMine, removeMine, saveMine, TPL_KEY, TPL_MAX } from '../../shared/ui/note-templates.js';
import { cardKey } from './xp-sheet.js';
import { prevCard, nextCard } from './xp-queue.js';
import { decisionKey } from '../../supabase/functions/leaders-api/decision-form.js';
import { RETURN_TEMPLATES_AR, UNDO_AR } from '../../supabase/functions/leaders-api/labels.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const RUB = [{ key: 'a', title: 'الأثر', anchors: ['1', '2', '3', '4'] }];
const ev = (o) => ({ key: '', code: '', target: { tagName: 'BODY' }, ...o });

describe('الاختصارات', () => {
  it('الضغطة الممسوكة وتركيب الحروف لا تُقرأ قرارًا', () => {
    expect(cardKey(ev({ key: 'a', code: 'KeyA', repeat: true }))).toBe(null);
    expect(cardKey(ev({ key: 'a', code: 'KeyA', isComposing: true }))).toBe(null);
    expect(cardKey(ev({ key: 'Escape', repeat: true }))).toBe('close');
  });
  it('لوحة البطاقة: A وR وJ وK و? وEsc، وبموضع الحرف في اللوحة العربية', () => {
    expect(cardKey(ev({ key: 'a', code: 'KeyA' }))).toBe('approve');
    expect(cardKey(ev({ key: 'ش', code: 'KeyA' }))).toBe('approve');
    expect(cardKey(ev({ key: 'r', code: 'KeyR' }))).toBe('note');
    expect(cardKey(ev({ key: 'j', code: 'KeyJ' }))).toBe('next');
    expect(cardKey(ev({ key: 'k', code: 'KeyK' }))).toBe('prev');
    expect(cardKey(ev({ key: '?', code: 'Slash', shiftKey: true }))).toBe('help');
    expect(cardKey(ev({ key: 'Escape' }))).toBe('close');
  });
  it('لا تُقرأ أثناء الكتابة في حقل ولا مع Ctrl أو Meta أو Alt', () => {
    for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) expect(cardKey(ev({ key: 'a', code: 'KeyA', target: { tagName } }))).toBeNull();
    expect(cardKey(ev({ key: 'a', code: 'KeyA', target: { tagName: 'DIV', isContentEditable: true } }))).toBeNull();
    expect(cardKey(ev({ key: 'a', code: 'KeyA', ctrlKey: true }))).toBeNull();
    expect(cardKey(ev({ key: 'a', code: 'KeyA', metaKey: true }))).toBeNull();
    // Esc يُغلق ولو من حقل
    expect(cardKey(ev({ key: 'Escape', target: { tagName: 'TEXTAREA' } }))).toBe('close');
    // قرار الوثيقة كذلك
    expect(decisionKey(ev({ key: 'a', code: 'KeyA' }))).toEqual({ type: 'accept' });
    expect(decisionKey(ev({ key: 'r', code: 'KeyR' }))).toEqual({ type: 'return' });
    expect(decisionKey(ev({ key: 'a', code: 'KeyA', target: { tagName: 'TEXTAREA' } }))).toBeNull();
  });
  it('السابقة والتالية في الطابور دائريًا، والبطاقات وحدها', () => {
    const rows = [{ key: 'g1', kind: 'gate' }, { key: 'd1', kind: 'doc' }, { key: 'g2', kind: 'gate' }, { key: 'g3', kind: 'gate' }];
    expect(nextCard(rows, 'g2').key).toBe('g3');
    expect(prevCard(rows, 'g2').key).toBe('g1');
    expect(prevCard(rows, 'g1').key).toBe('g3');
  });
});

describe('قوالب الملاحظة', () => {
  beforeEach(() => localStorage.clear());
  it('القالب يُدرج في سطر جديد ولا يتكرر، وفي حد الطول', () => {
    const t = RETURN_TEMPLATES_AR[0];
    expect(insertTemplate('', t)).toBe(t);
    expect(insertTemplate('ملاحظتي  ', t)).toBe(`ملاحظتي\n${t}`);
    expect(insertTemplate(`ملاحظتي\n${t}`, t)).toBe(`ملاحظتي\n${t}`);
    expect(insertTemplate('', t, 5)).toHaveLength(5);
  });
  it('قوالب الخبير في جهازه: تُحفظ وتُحذف، بسقف، ومخزن ممنوع لا يكسر شيئًا', () => {
    expect(saveMine('قالبي').ok).toBe(true);
    expect(readMine()).toEqual(['قالبي']);
    expect(saveMine('قالبي').list).toEqual(['قالبي']);
    for (let i = 0; i < TPL_MAX; i++) saveMine(`ق${i}`);
    expect(readMine()).toHaveLength(TPL_MAX);
    expect(saveMine('زيادة').full).toBe(true);
    expect(removeMine('قالبي')).not.toContain('قالبي');
    const broken = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    expect(readMine(broken)).toEqual([]);
    expect(saveMine('س', broken).ok).toBe(false);
    localStorage.setItem(TPL_KEY, '{bad');
    expect(readMine()).toEqual([]);
  });
});

describe('القرار المؤجَّل بنافذة تراجع', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it('التراجع قبل انتهاء العدّ يلغيه ولا طلب', async () => {
    const send = vi.fn(async () => ({ success: true }));
    const ticks = [];
    const p = createUndoSend({ send, onTick: (n) => ticks.push(n) });
    p.start();
    await vi.advanceTimersByTimeAsync(4000);
    expect(p.cancel()).toBe(true);
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(send).not.toHaveBeenCalled();
    expect(ticks.slice(0, 3)).toEqual([10, 9, 8]);
  });
  it('يُرسل مرة عند انتهاء العدّ، ولا يتراجع بعده، ولا يتكرر بالإرسال الفوري أو المغادرة', async () => {
    const send = vi.fn(async () => ({ success: true }));
    const p = createUndoSend({ send });
    p.start();
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ keepalive: false });
    p.flush({ keepalive: true });
    p.flush();
    expect(p.cancel()).toBe(false);
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('مغادرة الصفحة ترسل فورًا بـ keepalive مرة واحدة ولو اجتمع pagehide وإخفاء الصفحة', async () => {
    const send = vi.fn(async () => ({ success: true }));
    const p = createUndoSend({ send });
    p.start();
    const off = flushOnLeave(window, () => p);
    window.dispatchEvent(new Event('pagehide'));
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ keepalive: true });
    off();
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  });
});

describe('نموذج القرار بنافذة التراجع', () => {
  const click = (el) => act(() => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  const type = (el, v) => act(() => {
    const set = Object.getOwnPropertyDescriptor(el.constructor.prototype, 'value').set;
    set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const mount = (props) => {
    const div = document.createElement('div');
    document.body.appendChild(div);
    const root = createRoot(div);
    act(() => root.render(<DecisionForm role="expert" pid="p9" rubric={RUB} confirm={async () => true} undoMs={UNDO_MS} templates globalKeys {...props} />));
    return { div, root };
  };
  const returnFlow = async (div) => {
    click(div.querySelector('[data-testid="decision-return"]'));
    type(div.querySelector('[data-testid="review-note"]'), 'حسّن القسم الثاني');
    await act(async () => { div.querySelector('[data-testid="decision-send"]').click(); });
  };
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); vi.useFakeTimers(); });
  afterEach(() => vi.useRealTimers());

  it('شريط «تمت الإعادة · تراجع (10)»، والتراجع قبل العدّ لا يرسل شيئًا ويعيد النموذج للتحرير', async () => {
    const submit = vi.fn(async () => ({ success: true }));
    const onDone = vi.fn();
    const { div, root } = mount({ submit, onDone });
    await returnFlow(div);
    const toast = div.querySelector('[data-testid="undo-toast"]');
    expect(toast.textContent).toContain(UNDO_AR.return);
    expect(toast.textContent).toContain(UNDO_AR.undo(10));
    expect(div.querySelector('[data-testid="review-note"]').disabled).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    click(div.querySelector('[data-testid="undo-btn"]'));
    await act(async () => { await vi.advanceTimersByTimeAsync(UNDO_MS); });
    expect(submit).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect(div.querySelector('[data-testid="undo-toast"]')).toBeNull();
    expect(div.querySelector('[data-testid="review-note"]').disabled).toBe(false);
    act(() => root.unmount());
  });
  it('بعد العدّ يُرسل مرة بلا keepalive، و«أرسل الآن» يختصره، ومغادرة النموذج ترسل المعلّق بـ keepalive ولا تنتقل', async () => {
    const submit = vi.fn(async () => ({ success: true }));
    const onDone = vi.fn();
    let m = mount({ submit, onDone });
    await returnFlow(m.div);
    await act(async () => { await vi.advanceTimersByTimeAsync(UNDO_MS); });
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0][1].keepalive).toBeFalsy();
    expect(onDone).toHaveBeenCalledTimes(1);
    act(() => m.root.unmount());

    submit.mockClear(); onDone.mockClear();
    m = mount({ submit, onDone });
    await returnFlow(m.div);
    await act(async () => { m.div.querySelector('[data-testid="undo-now"]').click(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(UNDO_MS); });
    expect(submit).toHaveBeenCalledTimes(1);
    act(() => m.root.unmount());

    submit.mockClear(); onDone.mockClear();
    m = mount({ submit, onDone });
    await returnFlow(m.div);
    await act(async () => { m.root.unmount(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(UNDO_MS); });
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0][1].keepalive).toBe(true);
    expect(onDone).not.toHaveBeenCalled();
  });
  it('R يختار الإعادة وينقل إلى ملاحظتها، والقالب يُدرج فيها، وA لا يُقرأ أثناء الكتابة', async () => {
    const { div, root } = mount({ submit: vi.fn() });
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', code: 'KeyR', bubbles: true })); });
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    const note = div.querySelector('[data-testid="review-note"]');
    expect(document.activeElement).toBe(note);
    act(() => { note.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', bubbles: true })); });
    expect(div.querySelector('.dz-decisions [aria-checked="true"]').dataset.testid).toBe('decision-return');
    click(div.querySelector('[data-testid="note-tpl"]'));
    expect(div.querySelector('[data-testid="review-note"]').value).toBe(RETURN_TEMPLATES_AR[0]);
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', code: 'Slash', shiftKey: true, bubbles: true })); });
    expect(div.querySelector('[data-testid="decision-keys-dialog"]')).not.toBeNull();
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(div.querySelector('[data-testid="decision-keys-dialog"]')).toBeNull();
    act(() => root.unmount());
  });
  it('keys=false (الهاتف): لا اختصارات ولا زرها', () => {
    const { div, root } = mount({ submit: vi.fn(), keys: false });
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', bubbles: true })); });
    expect(div.querySelector('.dz-decisions [aria-checked="true"]')).toBeNull();
    expect(div.querySelector('.dz-keys-btn')).toBeNull();
    act(() => root.unmount());
  });
});
