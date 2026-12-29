// تقييم الرأي الثاني والتحكيم لا يضيع بالتنقل، ولا يُخزَّن على الجهاز، ولا يُحذف بلا سؤال
// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls = [];
let reply = {};
const ask = vi.fn(async () => true);
vi.mock('./api.js', () => ({ xpCall: async (a, b) => { calls.push([a, b]); return reply[a] || { success: true }; } }));
vi.mock('./ConfirmDialog.jsx', () => ({ askConfirm: (...a) => ask(...a) }));
vi.mock('./capstone-render.js', () => ({ capstoneEmbedHtml: async () => ({ html: '' }) }));
const { blindKept } = await import('./blind-kept.js');
const { hasUnsaved } = await import('../../shared/ui/unsaved-registry.js');
const { PanelJudgeForm, SecondOpinionForm, SecondOpinionInbox } = await import('./screens/CapstoneReview.jsx');
const { effectiveRubric } = await import('../../supabase/functions/leaders-api/capstone.js');
const { BLIND_KEPT_AR } = await import('../../supabase/functions/leaders-api/labels.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const rubric = effectiveRubric();
let host, root;
const show = async (el) => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); await act(async () => { root.render(el); }); await act(async () => {}); };
const leave = async () => { await act(async () => root.unmount()); host.remove(); };
const radios = () => [...host.querySelectorAll('.dz-crits [role="radio"]')];
const on = () => radios().filter((x) => x.getAttribute('aria-checked') === 'true').length;
const press = async (el) => { await act(async () => { el.click(); }); await act(async () => {}); };
const btn = (t) => [...host.querySelectorAll('button')].find((b) => b.textContent === t);
const closing = () => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
const doc = { answers: {}, sections: [] };
const second = () => show(<SecondOpinionForm id="s1" onClose={closed} onDone={() => {}} />);
const closed = vi.fn();

beforeEach(() => {
  calls.length = 0; ask.mockClear(); ask.mockImplementation(async () => true); closed.mockClear();
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  reply = { 'xp.second-opinion': { success: true, doc, rubric }, 'xp.panel-open': { success: true, doc, rubric, mine: { scores: { [rubric[0].key]: 2, [rubric[1].key]: 2 }, note: 'سُلّم' }, state: 'submitted' } };
});
afterEach(() => { blindKept.clear(); sessionStorage.clear(); localStorage.clear(); });

describe('التقييم المستقل قبل إرساله', () => {
  it('يبقى إن غادر الخبير البند وعاد إليه، ويُقال له إنه لم يُرسل', async () => {
    await second();
    expect(closing()).toBe(false);
    await press(radios()[1]);
    expect(on()).toBe(1);
    await leave();
    expect(closing()).toBe(true);
    expect(hasUnsaved()).toBe(true);
    await second();
    expect(on()).toBe(1);
    expect(host.querySelector('[data-testid="blind-kept"]').textContent).toBe(BLIND_KEPT_AR.back);
    await leave();
  });
  it('لا يُكتب شيء منه على الجهاز', async () => {
    await second(); await press(radios()[1]); await leave();
    expect([sessionStorage.length, localStorage.length]).toEqual([0, 0]);
  });
  it('«إلغاء» يسأل قبل الحذف: التراجع يبقيه، والتأكيد يحذفه', async () => {
    await second(); await press(radios()[1]);
    ask.mockImplementationOnce(async () => false);
    await press(btn('إلغاء'));
    expect([ask.mock.calls.length, closed.mock.calls.length, blindKept.any()]).toEqual([1, 0, true]);
    await press(btn('إلغاء'));
    expect([closed.mock.calls.length, blindKept.any(), closing()]).toEqual([1, false, false]);
    await leave();
  });
  it('بلا تقييم يُغلق بلا سؤال', async () => {
    await second(); await press(btn('إلغاء'));
    expect([ask.mock.calls.length, closed.mock.calls.length]).toEqual([0, 1]);
    await leave();
  });
  it('الإرسال يزيله، وفشل الإرسال يبقيه', async () => {
    await second();
    for (let i = 0; i < rubric.length; i += 1) await press(host.querySelectorAll('.dz-crit')[i].querySelectorAll('[role="radio"]')[1]);
    reply['xp.second-opinion-submit'] = { success: false, message: 'تعذّر' };
    await press(host.querySelector('[data-testid="second-send"]'));
    expect(blindKept.any()).toBe(true);
    reply['xp.second-opinion-submit'] = { success: true };
    await press(host.querySelector('[data-testid="second-send"]'));
    expect(blindKept.any()).toBe(false);
    await leave();
  });
  it('طلب سُحب: يُحذف تقييمه بعد أن يقطع الخادم به، ولا يُحذف بقائمة خالية من تعذّر عابر', async () => {
    blindKept.keep('second:s1', { scores: { a: 1 }, note: '' });
    reply['xp.second-opinion'] = { success: false, code: 'network' };
    await show(<SecondOpinionInbox initial={{ success: true, items: [] }} />);
    expect(blindKept.any()).toBe(true);
    await leave();
    reply['xp.second-opinion'] = { success: false, code: 'not_found' };
    await show(<SecondOpinionInbox initial={{ success: true, items: [] }} />);
    expect(blindKept.any()).toBe(false);
    await leave();
  });
  it('دخول خبير آخر في الصفحة نفسها يحذف ما كتبه الأول، وعودة صاحبه تبقيه', () => {
    blindKept.forOwner('a'); blindKept.keep('second:s1', { scores: { a: 1 }, note: '' });
    blindKept.forOwner('a');
    expect(blindKept.any()).toBe(true);
    blindKept.forOwner('b');
    expect([blindKept.any(), closing()]).toEqual([false, false]);
  });
  it('التحكيم المسلَّم: ما عدّله ولم يرسله يسبق المحفوظ، ومن فتحه للقراءة لا يُسأل', async () => {
    const item = { id: 'i1', no_conflict: true };
    await show(<PanelJudgeForm item={item} onClose={closed} onDone={() => {}} />);
    expect([on(), blindKept.any()]).toEqual([2, false]);
    await press(btn('إغلاق'));
    expect(ask).not.toHaveBeenCalled();
    await press(host.querySelectorAll('.dz-crit')[2].querySelectorAll('[role="radio"]')[0]);
    await leave();
    await show(<PanelJudgeForm item={item} onClose={closed} onDone={() => {}} />);
    expect(on()).toBe(3);
    await leave();
  });
});
