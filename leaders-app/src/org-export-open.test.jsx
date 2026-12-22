// @vitest-environment jsdom
// فتح بوابة الجهة لا يصدّر (عيب التدقيق 2026-12-05): «كل وثائق المبادرات في ملف واحد» تطلب عند الفتح العد المسبق وحده
// (count_only) فلا يُكتب سطر cohort_export لتصدير لم يقع، والطلب الكامل بالصفوف عند ضغط «تصدير» وحده.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const calls = [];
vi.mock('./api.js', async (orig) => ({
  ...(await orig()),
  coordCall: vi.fn(async (action, body) => {
    calls.push([action, body]);
    return body.count_only ? { success: true, count_only: true, cohort: { id: 'c1', name: 'د' }, counts: { approved: 2, preview: 1, skipped: 0 }, skipped: [] }
      : { success: false, message: 'تعذر' };
  }),
}));
const { OrgExport } = await import('./screens/OrgPortal.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root; let el;
afterEach(() => { act(() => root?.unmount()); el?.remove(); calls.length = 0; });

describe('تصدير بوابة الجهة', () => {
  it('الفتح عد مسبق وحده، والتصدير الكامل بضغط الزر', async () => {
    el = document.createElement('div'); document.body.append(el);
    root = createRoot(el);
    await act(async () => { root.render(<OrgExport cohort={{ id: 'c1', name: 'د' }} perms={{ list: true, export: true }} />); });
    expect(calls).toEqual([['coord.cohort-export', { cohort_id: 'c1', include: 'approved', count_only: true }]]);
    const btn = [...el.querySelectorAll('button')].find((b) => b.textContent.startsWith('تصدير'));
    expect(btn.textContent).toBe('تصدير (3)');
    expect(btn.disabled).toBe(false);
    await act(async () => { btn.click(); });
    expect(calls.slice(1)).toEqual([['coord.cohort-export', { cohort_id: 'c1', include: 'approved' }]]);
    expect(el.textContent).toContain('تعذر');
  });
  it('بلا دفعة مختارة: الجهة كلها بطلب واحد', async () => {
    el = document.createElement('div'); document.body.append(el);
    root = createRoot(el);
    await act(async () => { root.render(<OrgExport perms={{ list: true, export: true, initiatives: true }} />); });
    expect(calls).toEqual([['coord.cohort-export', { scope: 'organization', include: 'all', count_only: true }]]);
  });
});
