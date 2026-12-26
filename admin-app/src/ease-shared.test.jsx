// القطع المشتركة لسهولة الاستخدام: تعذّر يبقى، وسؤال قبل مغادرة الصفحة، ومسودة تعود
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActionError, UIProvider, useUI } from './ui.jsx';
import { allowLeave, useLeaveGuard } from './leave-guard.js';
import { readSessionDraft, useSessionDraft } from './session-draft.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); sessionStorage.clear(); });
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });
const show = (el) => act(() => root.render(el));
const btn = (t) => [...document.querySelectorAll('button')].find((b) => b.textContent === t);
const click = (t) => act(async () => { btn(t).click(); });

describe('رسالة التعذّر', () => {
  function Two() { const { toast } = useUI(); return <><button onClick={() => toast('تعذّر الحفظ', 'error')}>فشل</button><button onClick={() => toast('حُفظ', false)}>نجح</button></>; }
  it('تبقى بعد مدة رسالة النجاح، وتُغلق بزرها أو بنجاح بعدها', async () => {
    vi.useFakeTimers();
    show(<UIProvider><Two /></UIProvider>);
    await click('فشل');
    act(() => vi.advanceTimersByTime(60000));
    expect(host.querySelector('[role="alert"]').textContent).toContain('تعذّر الحفظ');
    await click('إغلاق');
    expect(host.querySelector('[role="alert"]')).toBeNull();
    await click('فشل'); await click('نجح');
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(host.querySelector('.toast').textContent).toBe('حُفظ');
    act(() => vi.advanceTimersByTime(2600));
    expect(host.querySelector('.toast').textContent).toBe('');
  });
  it('السطر الثابت يقول ما لم يحدث ويعيد الفعل', async () => {
    const again = vi.fn();
    show(<ActionError message="الخادم مشغول" onRetry={again} />);
    expect(host.textContent).toContain('لم يُحفظ: الخادم مشغول');
    await click('حاول مرة أخرى');
    expect(again).toHaveBeenCalledOnce();
    show(<ActionError message="" />);
    expect(host.textContent).toBe('');
  });
});

describe('مغادرة صفحة فيها تعديل', () => {
  const seen = [];
  const reader = () => seen.push(window.location.hash);
  function Page({ dirty }) { const { confirm } = useUI(); const leave = useLeaveGuard(dirty, confirm, 'في الأسعار'); return <button onClick={async () => { seen.push(await leave()); }}>تبويب</button>; }
  const go = (to) => act(async () => {
    const oldURL = window.location.href;
    window.history.pushState(null, '', to);
    window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL, newURL: window.location.href }));
  });
  beforeEach(() => { seen.length = 0; window.history.replaceState(null, '', '#/leaders/payments'); window.addEventListener('hashchange', reader); });
  afterEach(() => window.removeEventListener('hashchange', reader));

  it('تبقى الصفحة وعنوانها حتى يجيب، ثم تنتقل إلى ما طلبه', async () => {
    show(<UIProvider><Page dirty /></UIProvider>);
    await go('#/leaders/orgs/o1');
    expect(window.location.hash).toBe('#/leaders/payments');
    expect(seen).toEqual([]);
    expect(document.querySelector('.mid-box').textContent).toContain('لديك تعديلات لم تُحفظ في الأسعار');
    await click('إلغاء');
    expect(window.location.hash).toBe('#/leaders/payments');
    await go('#/leaders/orgs/o1');
    await click('مغادرة دون حفظ');
    expect(window.location.hash).toBe('#/leaders/orgs/o1');
    expect(seen).toEqual(['#/leaders/orgs/o1']);
  });
  it('بلا تعديل، أو بفلتر في الصفحة نفسها، أو بعد حفظ ناجح: لا سؤال', async () => {
    show(<UIProvider><Page dirty={false} /></UIProvider>);
    await go('#/leaders/orgs');
    expect(seen).toEqual(['#/leaders/orgs']);
    show(<UIProvider><Page dirty /></UIProvider>);
    await go('#/leaders/orgs?q=1');
    allowLeave();
    await go('#/leaders/people');
    expect(seen).toEqual(['#/leaders/orgs', '#/leaders/orgs?q=1', '#/leaders/people']);
    expect(document.querySelector('.mid-box')).toBeNull();
  });
  it('الدالة المعادة تسأل قبل تبديل التبويب', async () => {
    show(<UIProvider><Page dirty /></UIProvider>);
    await click('تبويب'); await click('إلغاء');
    expect(seen).toEqual([false]);
  });
});

describe('مسودة الجلسة', () => {
  let api;
  function Note({ id, saved = '' }) { const [v, set, d] = useSessionDraft(`note.${id}`, saved); api = { v, set, ...d }; return <i>{JSON.stringify(v)}</i>; }
  it('تعود بعد مغادرة الشاشة، ولكل شخص مسودته، وتُمسح بعد الحفظ', () => {
    show(<Note id="a" />);
    act(() => api.set('كتبت سطرًا'));
    show(<div />);
    show(<Note id="a" />);
    expect(api.v).toBe('كتبت سطرًا'); expect(api.restored).toBe(true);
    show(<Note id="b" />);
    expect(api.v).toBe(''); expect(api.restored).toBe(false);
    show(<Note id="a" />);
    act(() => api.clear());
    expect(api.v).toBe(''); expect(readSessionDraft('note.a')).toBeNull();
  });
  it('الرجوع إلى المحفوظ يمسح المسودة، والكائنات تُحفظ كما هي', () => {
    show(<Note id="c" saved="الأصل" />);
    act(() => api.set('غيره')); expect(readSessionDraft('note.c')).toBe('غيره');
    act(() => api.set('الأصل')); expect(readSessionDraft('note.c')).toBeNull();
    act(() => api.set({ a: 1 })); expect(readSessionDraft('note.c')).toEqual({ a: 1 });
  });
});
