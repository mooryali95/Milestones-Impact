// @vitest-environment jsdom
// سجل الشهادات بعد «شهادة لكل برنامج»: «أصدرها» لمن حُجبت شهادته واسمه مؤكد، واسم البرنامج يميّز شهادتي الشخص الواحد
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply; const calls = [], asked = [], toasts = [];
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), date: (x) => String(x || ''), L: vi.fn((action, body) => { calls.push([action, body]); return Promise.resolve(reply[action]?.(body) ?? { success: true }); }) }));
const ui = { toast: (m) => toasts.push(m), prompt: (m) => { asked.push(m); return Promise.resolve(''); }, confirm: () => Promise.resolve(true) };
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ui }));
vi.mock('./cert.jsx', async (orig) => ({ ...(await orig()), CertPreview: () => null }));
vi.mock('./PublicProfiles.jsx', () => ({ default: () => null }));
const { default: Certificates } = await import('./screens/Certificates.jsx');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host, root, held;
const cert = (id, program_ar) => ({ id, serial: `MI-${id}`, name_ar: 'سارة', status: 'valid', participant_id: 'p1', issued_at: '2026-06-01', program_ar });
beforeEach(() => {
  calls.length = 0; asked.length = 0; toasts.length = 0;
  held = [{ participant_id: 'p1', full_name: 'سارة', program: 'برنامج أ', awaiting_name: false }, { participant_id: 'p2', full_name: 'خالد', program: 'برنامج أ', awaiting_name: true }];
  reply = {
    'admin.cert-settings': () => ({ success: true, settings: { enabled: true, program_ar: '', program_en: '' }, held }),
    'admin.certificates': () => ({ success: true, certificates: [cert('1', 'برنامج أ'), cert('2', 'برنامج ب')], checks: 0 }),
    'admin.certificate-issue-held': () => { held = held.slice(1); return { success: true, serial: 'MI-3', message: 'اعتُمد التقييم، والشهادة MI-3 سارية' }; },
  };
});
afterEach(() => { act(() => root.unmount()); host.remove(); });
const mount = async (p) => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); await act(async () => root.render(<Certificates onPerson={() => {}} {...p} />)); await act(async () => {}); };
const issue = () => [...host.querySelectorAll('button')].filter((b) => b.textContent === 'أصدرها');
const click = (b) => act(async () => { b.click(); });

describe('الشهادات', () => {
  it('«أصدرها» لمن اسمه مؤكد وحده: ترسل المشارك، وتعرض النتيجة، ويخرج من القائمة ويُحدَّث السجل', async () => {
    await mount({ canWrite: true });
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
    expect(issue()).toHaveLength(0);
    act(() => root.unmount()); host.remove();
    reply['admin.cert-settings'] = () => ({ success: true, settings: { enabled: false }, held });
    await mount({ canWrite: true });
    expect(issue()[0].disabled).toBe(true);
  });
  it('البرنامج في الصف وفي سؤال الإلغاء مع الرقم', async () => {
    await mount({ canWrite: true });
    const rows = [...host.querySelectorAll('tbody tr')];
    expect(rows.map((r) => /برنامج [أب]/.exec(r.textContent)?.[0]).sort()).toEqual(['برنامج أ', 'برنامج ب']);
    const b = rows.find((r) => r.textContent.includes('برنامج ب'));
    await click([...b.querySelectorAll('button')].find((x) => x.textContent === 'إلغاء'));
    expect(asked[0]).toContain('رقم MI-2 في «برنامج ب»');
  });
});
