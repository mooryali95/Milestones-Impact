// @vitest-environment jsdom
// سجل الشهادات بعد «شهادة لكل برنامج»: «أصدرها» لمن حُجبت شهادته واسمه مؤكد، واسم البرنامج يميّز شهادتي الشخص الواحد
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let answer = ''; let reply; const calls = [], asked = [], toasts = [];
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), date: (x) => String(x || ''), L: vi.fn((action, body) => { calls.push([action, body]); return Promise.resolve(reply[action]?.(body) ?? { success: true }); }) }));
const ui = { toast: (m) => toasts.push(m), prompt: (m) => { asked.push(m); return Promise.resolve(answer); }, confirm: () => Promise.resolve(true) };
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ui }));
vi.mock('./cert.jsx', async (orig) => ({ ...(await orig()), CertPreview: () => null }));
vi.mock('./PublicProfiles.jsx', () => ({ default: () => null }));
const { default: Certificates } = await import('./screens/Certificates.jsx');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host, root, held;
const cert = (id, program_ar) => ({ id, serial: `MI-${id}`, name_ar: 'سارة', status: 'valid', participant_id: 'p1', issued_at: '2026-06-01', program_ar });
beforeEach(() => {
  answer = ''; calls.length = 0; asked.length = 0; toasts.length = 0;
  held = [{ participant_id: 'p1', full_name: 'سارة', program: 'برنامج أ', awaiting_name: false }, { participant_id: 'p2', full_name: 'خالد', program: 'برنامج أ', awaiting_name: true }];
  reply = {
    'admin.cert-settings': () => ({ success: true, settings: { enabled: true, program_ar: '', program_en: '' }, held }),
    'admin.certificates': () => ({ success: true, certificates: [cert('1', 'برنامج أ'), cert('2', 'برنامج ب')], checks: 0 }),
    'admin.certificate-issue-held': () => { held = held.slice(1); return { success: true, serial: 'MI-3', message: 'اعتُمد التقييم، والشهادة MI-3 سارية' }; },
  };
});
afterEach(() => { act(() => root.unmount()); host.remove(); window.history.replaceState(null, '', '/'); sessionStorage.clear(); localStorage.clear(); });
const mount = async (p) => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); await act(async () => root.render(<Certificates onPerson={() => {}} {...p} />)); await act(async () => {}); };
const click = (b) => act(async () => { b.click(); });
const tab = (k) => click(document.getElementById(`ce-tab-${k}`));
const issue = () => [...host.querySelectorAll('button')].filter((b) => b.textContent === 'أصدرها');

describe('الشهادات', () => {
  it('«أصدرها» لمن اسمه مؤكد وحده: ترسل المشارك، وتعرض النتيجة، ويخرج من القائمة ويُحدَّث السجل', async () => {
    await mount({ canWrite: true });
    expect(host.querySelector('.stg-go').textContent).toBe('اعرض من لم تصدر شهادته');
    await click(host.querySelector('.stg-go'));
    expect(issue()).toHaveLength(1);
    await click(issue()[0]);
    expect(calls.find((c) => c[0] === 'admin.certificate-issue-held')[1]).toEqual({ participant_id: 'p1' });
    expect(toasts).toEqual(['اعتُمد التقييم، والشهادة MI-3 سارية']);
    expect(issue()).toHaveLength(0);
    expect(host.querySelector('[aria-label="لم تصدر شهاداتهم"]').textContent).not.toContain('سارة');
    expect(calls.filter((c) => c[0] === 'admin.certificates')).toHaveLength(2);
  });
  it('لا زر لمن لا يكتب، ومعطّل والإصدار متوقف', async () => {
    await mount({ canWrite: false });
    await tab('held');
    expect(issue()).toHaveLength(0);
    act(() => root.unmount()); host.remove();
    reply['admin.cert-settings'] = () => ({ success: true, settings: { enabled: false }, held });
    await mount({ canWrite: true });
    await tab('held');
    expect(issue()[0].disabled).toBe(true);
  });
  it('البرنامج في الصف وفي سؤال الإلغاء مع الرقم', async () => {
    await mount({ canWrite: true });
    const rows = [...host.querySelectorAll('[data-cert]')];
    expect(rows.map((r) => /برنامج [أب]/.exec(r.textContent)?.[0]).sort()).toEqual(['برنامج أ', 'برنامج ب']);
    const b = rows.find((r) => r.textContent.includes('برنامج ب'));
    await click([...b.querySelectorAll('button')].find((x) => x.textContent === 'ألغِها'));
    expect(asked[0]).toContain('رقم MI-2 في «برنامج ب»');
  });
  it('ما كُتب في النموذج يبقى بعد التنقل بين التبويبات قبل حفظه', async () => {
    await mount({ canWrite: true });
    await tab('model');
    const field = () => host.querySelector('.ce-grid input');
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field(), 'برنامج جديد'); field().dispatchEvent(new Event('input', { bubbles: true })); });
    await tab('valid');
    expect(field().closest('[hidden]')).not.toBeNull();
    await tab('model');
    expect(field().value).toBe('برنامج جديد');
  });
  it('عدد عمليات التحقق ظاهر ولو كان في القائمة من لم تصدر شهادته', async () => {
    reply['admin.certificates'] = () => ({ success: true, certificates: [cert('1', 'برنامج أ')], checks: 5 });
    await mount({ canWrite: true });
    expect(host.querySelector('#ce-tab-held').textContent).toContain('2');
    expect(host.querySelector('.stg-hero').textContent).toContain('5 عمليات تحقق من الشهادات');
  });
  it('«الكل» وإلغاء الحالة المختارة والعرض المحفوظ بلا حالة تبقى في «ملغاة ومستبدلة»', async () => {
    reply['admin.certificates'] = () => ({ success: true, checks: 0, certificates: [cert('1', 'برنامج أ'), { ...cert('2', 'برنامج أ'), status: 'revoked' }, { ...cert('3', 'برنامج أ'), status: 'replaced' }] });
    await mount({ canWrite: true });
    answer = 'كل الملغاة';
    const ids = () => [...host.querySelectorAll('[data-cert]')].map((r) => r.dataset.cert).sort();
    const chip = (t) => [...host.querySelectorAll('.flt-preset')].find((b) => b.textContent.startsWith(t));
    const still = () => { expect(host.querySelector('#ce-tab-off').getAttribute('aria-selected')).toBe('true'); expect(ids()).toEqual(['2', '3']); };
    await tab('off');
    await click(chip('الكل')); still();
    await click(chip('ملغاة')); expect(ids()).toEqual(['2']);
    await click(chip('الكل')); still();
    await click(chip('ملغاة'));
    await click(chip('ملغاة')); still();
    // عرض محفوظ بلا حالة: بحث وحده
    const q = host.querySelector('.search-input');
    const type = (v) => act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(q, v); q.dispatchEvent(new Event('input', { bubbles: true })); });
    await type('سارة');
    await click([...host.querySelectorAll('button')].find((b) => b.textContent === 'حفظ هذا العرض'));
    expect(asked).toContain('اسم العرض المحفوظ');   // نافذة المنصة لا نافذة المتصفح
    const views = host.querySelector('.flt-views');
    await act(async () => { views.value = 'get:كل الملغاة'; views.dispatchEvent(new Event('change', { bubbles: true })); });
    still();
    await tab('valid');
    expect(ids()).toEqual(['1']);
  });
  it('تعذّر السجل يُقال، وبقية الأقسام تعمل', async () => {
    reply['admin.certificates'] = () => ({ success: false, message: 'الخادم مشغول' });
    await mount({ canWrite: true });
    expect(host.textContent).toContain('تعذّرت قراءة الشهادات');
    await tab('held');
    expect(issue()).toHaveLength(1);
  });
});
