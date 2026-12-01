// جولة الجوال 2026-11-30: صفحتا التحقق العام وتأييد الراعي على 360
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const call = vi.fn();
vi.mock('./api.js', () => ({ call: (...a) => call(...a) }));
vi.mock('./screens/Capstone.jsx', () => ({ openCapstoneDoc: vi.fn() }));
vi.mock('./link-token.js', () => ({ linkToken: () => 'T' }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
let host;
async function mount(el, path) {
  history.replaceState(null, '', path);
  host = document.createElement('div'); document.body.appendChild(host);
  await act(async () => { createRoot(host).render(el); });
  await flush();
  return host;
}
const click = (b) => act(async () => { b.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const btn = (t) => [...host.querySelectorAll('button')].find((b) => b.textContent.includes(t));
afterEach(() => { document.body.innerHTML = ''; call.mockReset(); });

describe('التحقق من الوثيقة', () => {
  it('بلا بصمة: نموذج بحث وحالة فارغة واضحة', async () => {
    const { DocumentVerify } = await import('./screens/Verify.jsx');
    await mount(<DocumentVerify />, '/v/doc/');
    expect(host.querySelector('form.vf-search input')).toBeTruthy();
    expect(host.querySelector('.vf-empty')).toBeTruthy();
  });
  it('بصمة خاطئة: عنوان قصير، والمثال في bdi، ويعاد البحث من الصفحة', async () => {
    call.mockResolvedValue({ success: true, found: false });
    const { DocumentVerify } = await import('./screens/Verify.jsx');
    await mount(<DocumentVerify />, '/v/doc/XXXX');
    const title = host.querySelector('.vf-state');
    expect(title.textContent.length).toBeLessThan(40);
    expect(host.querySelector('bdi')?.textContent).toMatch(/1A2B/);
    const input = host.querySelector('form.vf-search input');
    expect(input).toBeTruthy();
  });
  it('خطأ الشبكة: زر «أعد المحاولة» يعيد الطلب', async () => {
    call.mockResolvedValueOnce({ success: false, message: 'تعذر الاتصال' }).mockResolvedValueOnce({ success: true, found: false });
    const { DocumentVerify } = await import('./screens/Verify.jsx');
    await mount(<DocumentVerify />, '/v/doc/AAAA');
    await click(btn('أعد المحاولة')); await flush();
    expect(call).toHaveBeenCalledTimes(2);
  });
});

describe('التحقق من الشهادة', () => {
  it('حالة غير موجودة بعنوان قصير وخطأ الشبكة يعاد', async () => {
    call.mockResolvedValueOnce({ success: false, message: 'تعذر' }).mockResolvedValueOnce({ success: true, found: false });
    const { default: Verify } = await import('./screens/Verify.jsx');
    await mount(<Verify />, '/v/MI-1');
    await click(btn('أعد المحاولة')); await flush();
    expect(call).toHaveBeenCalledTimes(2);
    expect(host.querySelector('.vf-state').textContent.length).toBeLessThan(40);
    expect(host.querySelector('bdi')).toBeTruthy();
  });
});

const doc = { success: true, doc: { meta: { initiative: 'م', participant: { name: 'س' }, org: { name: 'ج' } }, sections: [] }, accepted_by: 'advisor' };
describe('تأييد الراعي', () => {
  it('خطأ الشبكة في التحميل له زر إعادة', async () => {
    call.mockResolvedValueOnce({ success: false, code: 'network', message: 'تعذر الاتصال' }).mockResolvedValueOnce(doc);
    const { default: Sponsor } = await import('./screens/Sponsor.jsx');
    await mount(<Sponsor />, '/sponsor?t=T');
    await click(btn('أعد المحاولة')); await flush();
    expect(call).toHaveBeenCalledTimes(2);
    expect(btn('أؤيد المبادرة')).toBeTruthy();
  });
  it('حقل الملاحظة يظهر بعد «اطلب تعديلًا»، والفارغة تركز الحقل وتعلّمه', async () => {
    call.mockResolvedValueOnce(doc);
    const { default: Sponsor } = await import('./screens/Sponsor.jsx');
    await mount(<Sponsor />, '/sponsor?t=T');
    expect(host.querySelector('textarea')).toBeNull();
    expect(btn('أطلب')).toBeUndefined();
    await click(btn('اطلب تعديلًا'));
    const ta = host.querySelector('textarea');
    expect(document.activeElement).toBe(ta);
    await click(btn('أرسل طلب التعديل'));
    expect(document.activeElement).toBe(ta);
    expect(ta.getAttribute('aria-invalid')).toBe('true');
    expect(ta.getAttribute('aria-describedby')).toBeTruthy();
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  });
  it('التأييد يسأل بملخص قبل الإرسال، والتراجع لا يرسل', async () => {
    call.mockResolvedValueOnce(doc);
    const { default: Sponsor } = await import('./screens/Sponsor.jsx');
    await mount(<Sponsor />, '/sponsor?t=T');
    await click(btn('أؤيد المبادرة'));
    const dlg = document.querySelector('[role="alertdialog"]');
    expect(dlg.textContent).toContain('«م»');
    expect(dlg.querySelector('[data-testid="confirm-lines"]')).toBeTruthy();
    await click([...dlg.querySelectorAll('button')].find((b) => b.textContent === 'تراجع'));
    expect(call).toHaveBeenCalledTimes(1);
  });
  it('شاشة الشكر فيها خطوة تالية', async () => {
    call.mockResolvedValueOnce({ ...doc, done: true, decision: 'endorsed' });
    const { default: Sponsor } = await import('./screens/Sponsor.jsx');
    await mount(<Sponsor />, '/sponsor?t=T');
    expect(host.querySelector('[data-next]')).toBeTruthy();
  });
});
