// تصور المرحلة 1، البند 3: صندوق «ينتظرني» للمتطلبات. «أعد بملاحظة» لكل متطلب بملاحظة إلزامية تمر بـ admin.review
// بحالة returned، وتعذّر تحميل الأدلة يُقال بسطر وزر إعادة ويعطّل الاعتماد الجماعي حتى تُحمَّل، وبعد الاعتماد الجماعي
// يبقى الفاشل محددًا ويُمسح الناجح وحده. وما معه دليل يُراجع في شاشة المراجعة لا من سطره (قرار المالك 2026-12-26).
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls = [];
let reply = {};
vi.mock('./leaders.js', () => ({ L: vi.fn((action, body) => { calls.push([action, body]); const r = reply[action]; return Promise.resolve(typeof r === 'function' ? r(body) : r ?? { success: true }); }) }));
const toast = vi.fn();
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast, confirm: () => Promise.resolve(true) }) }));
const items = [
  { kind: 'requirement', id: 'p1:r1', title: 'عمر', sub: 'خطة', days: 3, to: { tab: 'participants', id: 'p1' } },
  { kind: 'requirement', id: 'p2:r2', title: 'سارة', sub: 'سجل', days: 2, to: { tab: 'participants', id: 'p2' } },
  { kind: 'requirement', id: 'p3:r3', title: 'خالد', sub: 'إقرار', days: 1, to: { tab: 'participants', id: 'p3' } },
];
const inbox = [{ success: true, items, counts: { requirement: 3 }, total: 3 }, () => {}];
vi.mock('./pending.js', () => ({ useInbox: () => inbox, refreshPending: vi.fn() }));
vi.mock('./screens/Erasure.jsx', () => ({ askOpen: () => {} }));

const { default: Inbox } = await import('./screens/Inbox.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, host;
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const mount = async () => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); await act(async () => root.render(<Inbox canWrite />)); await flush(); return host; };
const rowOf = (el, name) => [...el.querySelectorAll('.wt-list li')].find((li) => li.textContent.includes(name));
const btn = (el, text) => [...el.querySelectorAll('button')].find((b) => b.textContent.includes(text));
const setValue = (input, v) => { const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set; set.call(input, v); input.dispatchEvent(new Event('input', { bubbles: true })); };
// p1 بند رفع ملف (بدليل)، وp2 وp3 إقرار ذاتي (check) يُعتمدان جماعيًا (تصور المرحلة 2، 2.4)
const SUBMITTED = [
  { participant_id: 'p1', requirement_id: 'r1', evidence_path: 'p1/evidence/plan.pdf', stage_requirements: { kind: 'upload' } },
  { participant_id: 'p2', requirement_id: 'r2', evidence_path: null, stage_requirements: { kind: 'check' } },
  { participant_id: 'p3', requirement_id: 'r3', evidence_path: null, stage_requirements: { kind: 'check' } },
];
beforeEach(() => { calls.length = 0; toast.mockClear(); reply = { 'admin.reviews': { success: true, submitted: SUBMITTED } }; });
afterEach(() => { act(() => root?.unmount()); host?.remove(); sessionStorage.clear(); });

describe('صندوق المتطلبات', () => {
  it('«أعد بملاحظة» يطلب ملاحظة ثم يستدعي admin.review بحالة returned وملاحظته', async () => {
    const el = await mount();
    await act(async () => btn(rowOf(el, 'سارة'), 'أعد بملاحظة').click());
    const send = btn(el, 'أرسل الإعادة');
    expect(send.disabled).toBe(true);
    await act(async () => setValue(el.querySelector('textarea'), 'أضف دليل الحضور'));
    expect(btn(el, 'أرسل الإعادة').disabled).toBe(false);
    await act(async () => btn(el, 'أرسل الإعادة').click());
    await flush();
    expect(calls.find(([a]) => a === 'admin.review')).toEqual(['admin.review', { participant_id: 'p2', requirement_id: 'r2', status: 'returned', note: 'أضف دليل الحضور' }]);
  });

  it('تعذّر تحميل الأدلة: سطر واضح وزر إعادة، ولا اعتماد جماعي ولا منفرد حتى تُحمَّل', async () => {
    reply['admin.reviews'] = { success: false, message: 'busy' };
    const el = await mount();
    expect(el.textContent).toContain('تعذّر تحميل الأدلة');
    // لا يُعرف ذاتي من بدليل قبل التحميل: لا خانة تحديد ولا زر اعتماد، والبند يُفتح للمراجعة
    expect(el.querySelectorAll('input[type="checkbox"]')).toHaveLength(0);
    expect([...el.querySelectorAll('.wt-list li button')].map((b) => b.textContent)).toEqual(['عمر', 'سارة', 'خالد']);
    reply['admin.reviews'] = { success: true, submitted: SUBMITTED };
    await act(async () => btn(el, 'أعد المحاولة').click());
    await flush();
    expect(el.textContent).not.toContain('تعذّر تحميل الأدلة');
    await act(async () => el.querySelector('.dy-bar input[type="checkbox"]').click());
    expect(btn(el, 'اعتمد 2').disabled).toBe(false);
  });

  it('التحديد الجماعي للذاتي وحده، والطلب يحمل علم bulk', async () => {
    const el = await mount();
    const rows = [...el.querySelectorAll('.wt-list li')];
    expect(rows.map((li) => !!li.querySelector('input[type="checkbox"]'))).toEqual([false, true, true]);
    expect(el.querySelector('.dy-bar').textContent).toContain('حدد ما لا يحتاج دليلًا (2)');
    expect(el.querySelector('.dy-dock')).toBe(null);
    await act(async () => el.querySelector('.dy-bar input[type="checkbox"]').click());
    await act(async () => btn(el, 'اعتمد 2').click());
    await flush();
    expect(calls.filter(([a]) => a === 'admin.review').map(([, b]) => b)).toEqual([
      { participant_id: 'p2', requirement_id: 'r2', status: 'done', bulk: true },
      { participant_id: 'p3', requirement_id: 'r3', status: 'done', bulk: true },
    ]);
  });

  it('المتطلب بدليل لا يُعتمد من سطره: يقول إن معه ملفًا ويفتح بنده في شاشة المراجعة', async () => {
    const el = await mount();
    const li = rowOf(el, 'عمر');
    expect(li.textContent).toContain('معه دليل');
    expect([...li.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['عمر']);
    await act(async () => btn(li, 'عمر').click());
    expect(window.location.hash).toBe('#/leaders/review?kind=requirement&item=p1%3Ar1&from=waiting');
    expect(calls.some(([a]) => a === 'admin.review')).toBe(false);
    window.location.hash = '';
  });

  it('ما لا يحتاج دليلًا يُعتمد من سطره منفردًا بلا علم bulk، ومن يقرأ وحده لا يعتمد ولا يعيد', async () => {
    const el = await mount();
    await act(async () => btn(rowOf(el, 'سارة'), 'اعتمد').click());
    await flush();
    expect(calls.find(([a]) => a === 'admin.review')).toEqual(['admin.review', { participant_id: 'p2', requirement_id: 'r2', status: 'done' }]);
    await act(async () => root.render(<Inbox canWrite={false} />));
    expect(el.querySelectorAll('input, .wt-two')).toHaveLength(0);
    expect(rowOf(el, 'سارة').querySelector('.dy-a').textContent).toBe('اعرض');
    expect(el.querySelector('.stg-go').textContent).toBe('اعرض الأقدم');
  });

  it('بعد الاعتماد الجماعي يبقى الفاشل محددًا ويُمسح الناجح', async () => {
    reply['admin.review'] = (b) => ({ success: b.participant_id === 'p2' });
    const el = await mount();
    await act(async () => el.querySelector('.dy-bar input[type="checkbox"]').click());
    await act(async () => btn(el, 'اعتمد 2').click());
    await flush();
    const boxes = [...el.querySelectorAll('.wt-list li input[type="checkbox"]')].map((x) => x.checked);
    expect(boxes).toEqual([false, true]);
    expect(btn(el, 'اعتمد 1')).toBeTruthy();
    await act(async () => btn(el, 'إلغاء التحديد').click());
    expect(el.querySelector('.dy-dock')).toBe(null);
  });
});
