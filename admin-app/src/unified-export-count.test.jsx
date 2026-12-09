// @vitest-environment jsdom
// نافذة «تصدير المبادرات» (خلل «يدخل 5» والمبادرات 27، 2026-12-09): الفتح عد مسبق count_only بالمحتوى والصيغة فلا يُكتب سطر
// تصدير، ويُعاد العد بتغيير المحتوى أو الصيغة، والسطر يذكر المستثنين بأسبابهم، والصفوف تُطلب عند «تصدير» وحده
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls = [];
let reply = {};
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  L: vi.fn((action, body) => { calls.push([action, body]); return Promise.resolve(typeof reply[action] === 'function' ? reply[action](body) : reply[action] ?? { success: true }); }),
}));
const ran = [];
vi.mock('../../src/lib/brand/unified-export.js', () => ({ runExport: vi.fn(async (o) => { ran.push(o); return { files: [], failed: [], cancelled: false, saved: 'A.zip' }; }) }));
const { default: UnifiedExport } = await import('./UnifiedExport.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const flush = async () => { for (let i = 0; i < 10; i += 1) await act(async () => { await Promise.resolve(); }); };
const q = (id) => host.querySelector(`[data-testid="${id}"]`);
const skipped = [
  ...Array.from({ length: 15 }, (_, i) => ({ participant_id: `n${i}`, full_name: `ن${i}`, reason: 'no_card' })),
  { participant_id: 't', full_name: 'اختبار', reason: 'test' },
];
const counts = (b) => (b.content === 'card'
  ? { success: true, count_only: true, counts: { approved: 5, preview: 27, skipped: 16 }, skipped }
  : { success: true, count_only: true, counts: { approved: 5, preview: 0, skipped: 43 }, skipped: [...skipped, ...Array.from({ length: 27 }, (_, i) => ({ participant_id: `c${i}`, full_name: `ب${i}`, reason: 'no_doc' }))] });

beforeEach(() => {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); calls.length = 0; ran.length = 0;
  reply['admin.cohort-export'] = (b) => (b.count_only ? counts(b) : { success: true, rows: [{ participant_id: 'a', full_name: 'أ', doc_status: 'approved' }, { participant_id: 'b', full_name: 'ب', doc_status: 'preview' }] });
});
afterEach(() => { act(() => root.unmount()); host.remove(); reply = {}; });

describe('نافذة التصدير: العد المسبق بالأسباب', () => {
  it('الفتح count_only بلا صفوف، والسطر بالأسباب، والمحتوى يعيد العد، والصفوف عند «تصدير»', async () => {
    await act(async () => root.render(<UnifiedExport targets={{ organization: { id: 'o1', name: 'سفراء' } }} start="organization" canWrite onClose={() => {}} />));
    await flush();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual(['admin.cohort-export', { scope: 'organization', organization_id: 'o1', include: 'all', content: 'document', format: 'approved', count_only: true }]);
    expect(q('unified-export-count').textContent).toBe('يدخل 5 من 48 في ملف ZIP واحد بملف بيان، ويُستثنى 43: 15 بلا بطاقة بعد، و27 بطاقة بلا وثيقة بعد، و1 حساب اختبار.');
    expect(q('unified-export-skipped').textContent).toContain('ب0: بطاقة بلا وثيقة بعد');
    const card = [...host.querySelectorAll('[data-testid="unified-export-content"] input')][0];
    await act(async () => card.click());
    await flush();
    expect(calls.at(-1)[1]).toMatchObject({ content: 'card', count_only: true });
    expect(q('unified-export-count').textContent).toBe('يدخل 32 من 48 في ملف ZIP واحد بملف بيان، ويُستثنى 16: 15 بلا بطاقة بعد، و1 حساب اختبار.');
    expect(calls.every(([, b]) => b.count_only === true)).toBe(true);
    const go = [...host.querySelectorAll('button')].find((b) => b.textContent === 'تصدير');
    await act(async () => go.click());
    await flush();
    const full = calls.filter(([a, b]) => a === 'admin.cohort-export' && !b.count_only);
    expect(full).toHaveLength(1);
    expect(full[0][1]).toMatchObject({ content: 'card', format: 'approved' });
    // الصيغة المعتمدة: غير المعتمدة لا تدخل التشغيل (splitEligible)
    expect(ran[0].rows.map((r) => r.participant_id)).toEqual(['a']);
  });
});
