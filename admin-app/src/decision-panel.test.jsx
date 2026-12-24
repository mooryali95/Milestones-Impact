// @vitest-environment jsdom
// لوحة القرار في صفحة المبادرة (تدقيق نقاط القرار 2026-11-30): سطر المرحلة ومن ينتظر في كل حالة، وقرار البطاقة بسبب وتأكيد،
// والتذكير، وما لا يُتاح ولماذا. الحالة من الخادم (decision_state) والإجراءات عبر L المحاكى
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls = [];
let ok = true;
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), date: (x) => String(x || ''), L: vi.fn((action, body) => { calls.push([action, body]); return Promise.resolve({ success: true }); }) }));
const asked = [];
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: (m, o) => { asked.push([m, o]); return Promise.resolve(ok); }, prompt: () => Promise.resolve('') }) }));

const { default: DecisionPanel, decisionNotes } = await import('./screens/DecisionPanel.jsx');
const { decisionState, DECISION_STAGE_AR, DECISION_NOTES_AR } = await import('../../supabase/functions/leaders-api/capstone.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); }); };
const mount = async (el) => { await act(async () => root.render(el)); await flush(); };
const q = (id) => host.querySelector(`[data-testid="${id}"]`);
const btn = (t) => [...host.querySelectorAll('button')].find((b) => b.textContent.includes(t));
const type = async (el, v) => { await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }); };
const click = async (el) => { await act(async () => el.click()); await flush(); };

beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); calls.length = 0; asked.length = 0; ok = true; });
afterEach(() => { act(() => root.unmount()); host.remove(); });

const card = { id: 's2', status: 'submitted', submitted_at: '2026-11-20' };
const D = (capstone, extra = {}) => ({ capstone, sections: [{ id: 'm1', status: 'draft' }], decision_state: decisionState({ capstone, ...extra }) });

describe('لوحة القرار', () => {
  it('قيد البناء: سطر المرحلة، وقرار البطاقة بسبب لا يقل عن عشرة أحرف وتأكيد، ثم admin.card-action', async () => {
    const reload = vi.fn();
    await mount(<DecisionPanel d={D({ status: 'draft' }, { card })} id="p1" canWrite onReload={reload} />);
    expect(q('decision-panel').dataset.stage).toBe('draft');
    expect(q('dec-line').textContent).toBe(DECISION_STAGE_AR.draft);
    // عند من هي في رأس الصفحة وحده (cap-head.test.jsx)
    expect(q('dec-waiting')).toBe(null);
    expect(q('dec-notes').textContent).toContain(DECISION_NOTES_AR.living);
    expect(q('dec-notes').textContent).toContain(DECISION_NOTES_AR.unsent_chapter);
    expect(btn('اعتمد البطاقة').disabled).toBe(true);
    await type(host.querySelector('.dec-card textarea'), 'البطاقة واضحة ومكتملة');
    expect(btn('اعتمد البطاقة').disabled).toBe(false);
    ok = false;
    await click(btn('اعتمد البطاقة'));
    expect(calls).toEqual([]);   // التأكيد رُفض فلا قرار
    ok = true;
    await click(btn('اعتمد البطاقة'));
    expect(asked.at(-1)[1].lines[0]).toContain('البطاقة واضحة ومكتملة');
    expect(calls.at(-1)).toEqual(['admin.card-action', { id: 's2', card_action: 'approve', reason: 'البطاقة واضحة ومكتملة' }]);
    expect(reload).toHaveBeenCalled();
  });

  it('إعادة البطاقة تمر بـadmin.review-submission ومعها السبب، والتذكير بتأكيد', async () => {
    await mount(<DecisionPanel d={D({ status: 'draft' }, { card })} id="p1" canWrite onReload={() => {}} />);
    await type(host.querySelector('.dec-card textarea'), 'حدّد مؤشر الأثر بأرقام');
    await click(btn('أعد البطاقة للمشارك'));
    expect(calls.at(-1)).toEqual(['admin.review-submission', { id: 's2', status: 'returned', feedback: 'حدّد مؤشر الأثر بأرقام' }]);
    await click(btn('ذكّر المشارك'));
    expect(asked.at(-1)[0]).toContain('فريق البرنامج');
    expect(calls.at(-1)).toEqual(['admin.remind-stuck', { participant_ids: ['p1'] }]);
  });

  it('المراقب يرى الشرح بلا أزرار قرار', async () => {
    await mount(<DecisionPanel d={D({ status: 'draft' }, { card })} id="p1" canWrite={false} onReload={() => {}} />);
    expect(q('dec-card')).not.toBeNull();
    expect(btn('اعتمد البطاقة')).toBeUndefined();
    expect(btn('ذكّر المشارك')).toBeUndefined();
  });

  it('مُرسلة: نموذج المراجعة داخل اللوحة، ولا إرجاع إلى مسودة', async () => {
    await mount(<DecisionPanel d={D({ status: 'submitted', submitted_at: '2026-11-25' })} id="p1" canWrite onReload={() => {}}><div data-testid="review-slot" /></DecisionPanel>);
    expect(q('decision-panel').querySelector('[data-testid="review-slot"]')).not.toBeNull();
    expect(q('dec-notes').textContent).toContain(DECISION_NOTES_AR.no_withdraw);
    expect(btn('ذكّر المشارك')).toBeUndefined();
  });

  it('مُعادة: سبب الإعادة ومن أعادها، ومعتمدة: «اعتمدتها الإدارة» ولا تراجع', async () => {
    await mount(<DecisionPanel d={{ ...D({ status: 'returned', reviewed_at: '2026-11-26', review_note: 'أكمل سجل المخاطر' }, { capDecider: 'admin' }) }} id="p1" canWrite onReload={() => {}} />);
    expect(q('dec-by').textContent).toContain('أعادتها الإدارة');
    expect(q('dec-return-note').textContent).toContain('أكمل سجل المخاطر');
    await mount(<DecisionPanel d={D({ status: 'approved', reviewed_at: '2026-11-26', approved_at: '2026-11-28' }, { capDecider: 'admin' })} id="p1" canWrite onReload={() => {}} />);
    expect(q('dec-by').textContent).toContain('اعتمدتها الإدارة');
    expect(q('dec-notes').textContent).toContain(DECISION_NOTES_AR.final);
    expect(decisionNotes('approved')).not.toContain(DECISION_NOTES_AR.living);
  });
});
