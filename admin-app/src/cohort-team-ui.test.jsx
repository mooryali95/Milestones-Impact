// @vitest-environment jsdom
// تبويب «الفريق» في ملف الدفعة: أفعاله نصية وفعل ذهبي واحد، والحال كلمة بلا رمز، وحمل المستشار مرة، ولا وظيفة ناقصة
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const calls = [];
let team = {};
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((a, b) => { calls.push([a, b]); return Promise.resolve(a === 'admin.cohort-team' ? team : { success: true, moving: 0 }); }) }));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useGuardedClose: (_, close) => close, useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true), prompt: () => Promise.resolve('') }) }));
const { default: CohortTeam } = await import('./screens/CohortTeam.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const load = (x = {}) => ({ hours: 6, used: 4, cohorts: 1, full: false, ...x });
const row = (id, x = {}) => ({ expert_id: id, advisor: false, in_team: true, groups: [], serves_here: 3, display_role: 'reviewer', decides_for: 0, sees: 0, ...x, expert: { id, full_name: id, title: 'مستشار تطوير', status: 'active', roles: ['mentor'], load: load(), ...x.expert } });
const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); }); };
const press = async (el) => { await act(async () => { el.click(); }); await flush(); };
const button = (t) => [...host.querySelectorAll('button')].find((b) => b.textContent === t);

beforeEach(async () => {
  calls.length = 0;
  team = { success: true, cohort: { id: 'c1', name: 'سفراء', roles_ready: true, team_enabled: false, status: 'active', starts_on: '2026-11-10', ends_on: '2027-02-20' }, groups: [], experts: [], team_max: 30,
    coverage: { members: 24, groups: 3, groups_without_expert: 1, ungrouped: 11, uncovered: 0, fallback_covered: 0 },
    rows: [row('ماجد', { advisor: true, display_role: 'lead', serves_here: 24 }), row('خالد', { expert: { load: load({ used: 6, full: true }) } })] };
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  await act(async () => root.render(<CohortTeam inline cohort={{ id: 'c1', name: 'سفراء' }} />));
  await flush();
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

it('ذهبي واحد وبقية الأفعال نص، بلا رموز تنبيه ولا نقطة وسطى', () => {
  expect([...host.querySelectorAll('.dy-gold, .btn-sm')].map((b) => b.textContent)).toEqual(['أضف إلى الفريق']);
  expect(host.textContent).not.toMatch(/[⚠▲·]/);
  expect([...host.querySelectorAll('.ct-notes li')].map((l) => l.textContent)).toContain('11 مشاركًا بلا مجموعة');
  expect(host.textContent).toContain('بلغ سعته');
});
it('حمل المستشار يُقال مرة، في سطره من الفريق', () => {
  expect(host.querySelector('.ct-adv').textContent).toBe('ماجدمستشار تطوير، يخدم هنا 24 مشاركًا');
  expect(host.textContent.split('الحمل 4/6').length - 1).toBe(1);
});
it('الأفعال كلها باقية: الاطلاع، والمستشار، والدور، والإزالة', async () => {
  await press(host.querySelector('[data-testid="ct-team-enable"] input'));
  expect(calls).toContainEqual(['admin.cohort-team-enable', { cohort_id: 'c1', enabled: true }]);
  await press(button('بلا مستشار'));
  expect(calls).toContainEqual(['admin.cohort-save', { id: 'c1', advisor_expert_id: null, confirm_clear: true }]);
  const sel = host.querySelector('select[aria-label="دور خالد في الفريق"]');
  await act(async () => { sel.value = 'deputy'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await flush();
  expect(calls).toContainEqual(['admin.team-set-role', { cohort_id: 'c1', expert_id: 'خالد', team_role: 'deputy' }]);
  await press(host.querySelector('[aria-label="إزالة خالد من الفريق"]'));
  expect(calls).toContainEqual(['admin.team-remove', { cohort_id: 'c1', expert_id: 'خالد', confirm: true }]);
  await press(button('غيّر المستشار'));
  expect(host.querySelector('form.dy-form[role="dialog"]')).toBeTruthy();
});
