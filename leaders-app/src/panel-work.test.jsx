// @vitest-environment jsdom
// «تحكيمي»: الاعتذار يعيد بنود الخبير المفتوحة إلى المجمع في الخادم، فتخرج من القائمة ومن العدد، ولا يُحمل منها شيء قديم
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { PANEL_AR } from '../../supabase/functions/leaders-api/labels.js';

const s = { member: 'accepted', open: true, fail: false, calls: [] };
vi.mock('./api.js', async (orig) => ({ ...(await orig()), xpCall: vi.fn(async (a, b) => {
  s.calls.push(a);
  if (a === 'xp.panel-volunteer') { if (s.fail) return { success: false, message: 'تعذّر' }; if (b.op === 'decline') { s.member = 'declined'; s.open = false; } return { success: true }; }
  return a === 'xp.panel-calls' ? calls() : items();
}) }));
const calls = () => ({ success: true, calls: [{ cohort_id: 'k1', cohort: 'دفعة', state: 'open', status: s.member, line: 'سطر', can: s.member === 'accepted' ? { decline: true } : {} }] });
const items = () => ({ success: true, page: 1, pages: 1, total: s.open ? 1 : 0, summaries: [], items: s.open ? [{ id: 'a1', name: 'سلمى', state: 'open', overdue: true, due_date: '2020-01-01' }] : [], progress: { total: s.open ? 1 : 0, open: s.open ? 1 : 0, late: s.open ? 1 : 0, text: '' } });

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, host;
afterEach(() => { act(() => root?.unmount()); host?.remove(); Object.assign(s, { member: 'accepted', open: true, fail: false, calls: [] }); });
const decline = async (props) => {
  const { default: PanelWork } = await import('./screens/PanelWork.jsx');
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
  await act(async () => root.render(<PanelWork initialCalls={calls()} initialItems={items()} {...props} />));
  expect(host.querySelectorAll('[data-testid="panel-item"]')).toHaveLength(1);
  await act(async () => [...host.querySelectorAll('button')].find((b) => b.textContent === PANEL_AR.ops.decline).click());
};

it('الاعتذار يُخرج البنود المعادة ومتأخرها من القائمة والعدد', async () => {
  const onCount = vi.fn(), onItems = vi.fn();
  await decline({ onCount, onItems });
  expect(s.calls).toEqual(['xp.panel-volunteer', 'xp.panel-calls', 'xp.panel-items']);
  expect(host.querySelectorAll('[data-testid="panel-item"]')).toHaveLength(0);
  expect(onCount.mock.calls.at(-1)[1]).toBe(0);
  expect(onItems).toHaveBeenLastCalledWith(expect.objectContaining({ total: 0 }), true);
});
it('اعتذار فشل لا يحدّث شيئًا', async () => {
  s.fail = true;
  await decline({});
  expect(s.calls).toEqual(['xp.panel-volunteer']);
  expect(host.querySelectorAll('[data-testid="panel-item"]')).toHaveLength(1);
});
