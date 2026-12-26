// @vitest-environment jsdom
// تدقيق 2026-12-05: ملف CSV بترميز Windows العربي (1256) كان يُقرأ بـ f.text() فيمر رموزًا مشوهة في المعاينة بلا تنبيه
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeImportFile, IMPORT_ENCODING_NOTE, parseImport } from '../../supabase/functions/leaders-api/import.js';

vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn(() => Promise.resolve({ success: true })) }));
const { default: ImportParticipants } = await import('./screens/ImportParticipants.jsx');
const { UIProvider } = await import('./ui.jsx');

// «سارة,sara@example.sa» بترميز 1256: س=D3 ا=C7 ر=D1 ة=C9
const CP1256 = new Uint8Array([0xD3, 0xC7, 0xD1, 0xC9, 0x20, 0xC7, 0xE1, 0xC3, 0xCD, 0xE3, 0xCF, 0x2C, ...new TextEncoder().encode('sara@example.sa')]);

describe('ترميز ملف الاستيراد', () => {
  it('UTF-8 يُقرأ كما هو بلا تنبيه، والعلامة في أوله تُحذف', () => {
    const d = decodeImportFile(new Uint8Array([0xEF, 0xBB, 0xBF, ...new TextEncoder().encode('سارة الأحمد,sara@example.sa')]));
    expect(d).toEqual({ text: 'سارة الأحمد,sara@example.sa', encoding: 'utf-8' });
  });
  it('ملف Windows العربي يُقرأ صحيحًا بتنبيه، لا رموزًا مشوهة', () => {
    const d = decodeImportFile(CP1256);
    expect(d.encoding).toBe('windows-1256');
    expect(d.note).toBe(IMPORT_ENCODING_NOTE);
    expect(parseImport(d.text)[0]).toMatchObject({ full_name: 'سارة الأحمد', email: 'sara@example.sa' });
  });
});

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe('نافذة الاستيراد: اختيار ملف 1256', () => {
  it('المعاينة بالاسم الصحيح ومعها التنبيه', async () => {
    act(() => root.render(<UIProvider><ImportParticipants orgs={[]} onClose={() => {}} /></UIProvider>));
    const input = host.querySelector('input[type="file"]');
    const file = new File([CP1256], 'p.csv', { type: 'text/csv' });
    if (!file.arrayBuffer) file.arrayBuffer = () => Promise.resolve(CP1256.buffer);
    Object.defineProperty(input, 'files', { value: [file] });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 0)); });
    expect(host.querySelector('textarea').value).toBe('سارة الأحمد,sara@example.sa');
    expect(host.textContent).toContain(IMPORT_ENCODING_NOTE);
    expect(host.querySelector('tbody').textContent).toContain('سارة الأحمد');
  });
});
