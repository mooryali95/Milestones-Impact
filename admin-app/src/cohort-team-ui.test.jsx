// @vitest-environment jsdom
// تبويب «الفريق» في ملف الدفعة: أفعاله نصية وفعل ذهبي واحد، والحال كلمة بلا رمز، وحمل المستشار مرة، ولا وظيفة ناقصة
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const calls = [];
let team = {};
const groupsReply = { success: true, cohort: { stage_modes: {} }, members: [], groups: [], stages: [] };
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((a, b) => { calls.push([a, b]); return Promise.resolve(a === 'admin.cohort-team' ? team : a === 'admin.cohort-groups' ? groupsReply : { success: true, moving: 0 }); }) }));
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

const draw = async (props = {}, over = {}) => {
  team = { ...team, ...over };
  act(() => root.unmount()); root = createRoot(host);
  await act(async () => root.render(<CohortTeam inline cohort={{ id: 'c1', name: 'سفراء' }} {...props} />));
  await flush();
};
const gold = () => [...host.querySelectorAll('.stg-go')].map((b) => b.textContent);
const open = (name) => press(host.querySelector(`[aria-label="إجراءات ${name}"]`));

it('للدفعة مستشار: لا ذهبي، وبقية الأفعال نص، بلا رموز تنبيه ولا نقطة وسطى', () => {
  expect(host.querySelectorAll('.dy-gold, .btn-sm, .stg-go')).toHaveLength(0);
  expect([...host.querySelectorAll('.stg-act')].map((b) => b.textContent)).toEqual(expect.arrayContaining(['غيّر المستشار', 'أضف إلى الفريق']));
  expect(host.textContent).not.toMatch(/[⚠▲·]/);
  expect([...host.querySelectorAll('.tm-notes li > span')].map((l) => l.textContent)).toContain('11 مشاركًا بلا مجموعة');
  expect(host.textContent).toContain('بلغ سعته');
});
it('المستشار يُسمّى مع من يتولاهم، وحمله يُقال مرة في سطره من الفريق', () => {
  const lane = host.querySelector('[data-testid="ct-coverage"] li');
  expect(lane.dataset.n).toBe('24');
  expect(lane.querySelector('p').textContent).toBe('24ماجدمستشار الدفعة');
  expect(host.textContent.split('4 من 6 ساعات أسبوعيًا').length - 1).toBe(1);
});
it('الأفعال كلها باقية: الاطلاع، والمستشار، والدور، والإزالة', async () => {
  await press(host.querySelector('[data-testid="ct-team-enable"] [aria-label="تفعيل اطلاع فريق الدفعة"]'));
  expect(calls).toContainEqual(['admin.cohort-team-enable', { cohort_id: 'c1', enabled: true }]);
  await open('ماجد');
  await press(button('اترك الدفعة بلا مستشار'));
  expect(calls).toContainEqual(['admin.cohort-save', { id: 'c1', advisor_expert_id: null, confirm_clear: true }]);
  const sel = host.querySelector('select[aria-label="دور خالد في الفريق"]');
  await act(async () => { sel.value = 'deputy'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await flush();
  expect(calls).toContainEqual(['admin.team-set-role', { cohort_id: 'c1', expert_id: 'خالد', team_role: 'deputy' }]);
  await open('خالد');
  await press(host.querySelector('[aria-label="إزالة خالد من الفريق"]'));
  expect(calls).toContainEqual(['admin.team-remove', { cohort_id: 'c1', expert_id: 'خالد', confirm: true }]);
  await press(button('غيّر المستشار'));
  expect(host.querySelector('form.dy-form[role="dialog"]')).toBeTruthy();
});
it('بلا مستشار: الذهبي «عيّن مستشارًا» وحده ويفتح التعيين، ومن بقي سطر ذهبي بتوزيعه', async () => {
  await draw({}, { fallback: { full_name: 'نايف' }, rows: [row('خالد', { serves_here: 13, groups: [{ id: 'g1', name: 'المجموعة 1' }] })], coverage: { members: 24, groups: 1, groups_without_expert: 0, ungrouped: 11, without_advisor: 11, uncovered: 0, fallback_covered: 11 } });
  expect(gold()).toEqual(['عيّن مستشارًا']);
  expect(host.querySelector('.tm-lead').textContent).toContain('11 مشاركًا بلا مستشاريتابعهم الآن المشرف الافتراضي نايف');
  const lanes = [...host.querySelectorAll('[data-testid="ct-coverage"] li')];
  expect(lanes.map((l) => [l.dataset.n, l.className, l.querySelectorAll('i').length])).toEqual([['13', 'is-t0', 13], ['11', 'is-warn', 11]]);
  await press(button('وزّعهم'));
  expect(host.querySelector('#ct-tab-groups').getAttribute('aria-selected')).toBe('true');
  expect(document.activeElement.id).toBe('ct-tab-groups');
  await press(host.querySelector('#ct-tab-team'));
  await press(button('عيّن مستشارًا'));
  expect(host.querySelector('form.dy-form[role="dialog"]')).toBeTruthy();
});
it('من لا أحد له أحمر، والعدد الكبير شريط متصل بالنسبة نفسها', async () => {
  await draw({}, { rows: [row('خالد', { serves_here: 90 })], coverage: { members: 120, groups: 0, groups_without_expert: 0, ungrouped: 120, without_advisor: 30, uncovered: 30, fallback_covered: 0 } });
  expect(host.querySelector('.tm-lead h2.is-late').textContent).toBe('30 مشاركًا بلا أحد');
  const lanes = [...host.querySelectorAll('[data-testid="ct-coverage"] li')];
  expect(lanes.map((l) => [l.className, l.style.flexGrow, l.querySelectorAll('i').length])).toEqual([['is-t0', '90', 1], ['is-bad', '30', 1]]);
});
it('للقراءة وحدها: التفصيل باقٍ ولا فعل يكتب', async () => {
  await draw({ canWrite: false }, { cohort: { ...team.cohort, approval: { ready: true, pending: false, policy: null, program_method: 'expert' } } });
  expect(gold()).toEqual([]);
  expect(host.querySelectorAll('select, input')).toHaveLength(0);
  await press(host.querySelector('[aria-label="تفصيل خالد"]'));
  expect(host.querySelector('.tm-more:not([hidden])').textContent).toContain('مدة التكليف');
  expect(host.textContent).not.toMatch(/إزالة|غيّر|عيّن|أضف|فعّله/);
  expect(host.querySelector('[data-testid="ct-approval-policy"]').textContent).toContain('خبير واحدكإعداد البرنامج');
});
it('سياسة الاعتماد: القيمة ومصدرها ظاهران، والخيارات خلف «غيّره» وتُحفظ بعد تأكيد', async () => {
  await draw({}, { cohort: { ...team.cohort, approval: { ready: true, pending: false, policy: null, program_method: 'committee_majority' } } });
  const box = host.querySelector('[data-testid="ct-approval-policy"]');
  expect(box.textContent).toContain('أغلبية فريق الاعتمادكإعداد البرنامج');
  expect(box.querySelector('#ct-policy-set').hidden).toBe(true);
  await press(button('غيّره لهذه الدفعة'));
  expect(box.querySelector('#ct-policy-set').hidden).toBe(false);
  await press(box.querySelector('input[value="all"]'));
  expect(calls.find(([a]) => a === 'admin.cohort-approval-policy')[1]).toMatchObject({ cohort_id: 'c1', signers: 'all' });
});
it('النائب بانتظار الاعتماد: يُعتمد من سطره', async () => {
  await draw({}, { rows: [row('خالد', { display_role: 'deputy', in_team: true })] });
  expect(host.querySelector('[data-testid="ct-role"]').textContent).toContain('بانتظار الاعتماد');
  await press(button('اعتمد النائب'));
  expect(calls.some(([a]) => a === 'admin.team-deputy-approve')).toBe(true);
});
it('نائب يحمل مجموعة: دوره في القائمة ومجموعته ظاهرة تحته', async () => {
  await draw({}, { rows: [row('خالد', { display_role: 'deputy', in_team: true, groups: [{ id: 'g1', name: 'المجموعة 1' }] })] });
  const box = host.querySelector('[data-testid="ct-role"]');
  expect(box.querySelector('select').value).toBe('deputy');
  expect(box.textContent).toContain('خبير المجموعة 1');
});
it('الفصل والحد الأدنى للتقييمات: يُحفظان مع السياسة المختارة نفسها', async () => {
  await draw({}, { cohort: { ...team.cohort, approval: { ready: true, pending: false, policy: { signers: 'all', separation: 'warn', min_evaluations: 0 }, program_method: 'expert' } } });
  await press(button('غيّره'));
  await press(host.querySelector('[data-testid="ct-separation"] input[value="block"]'));
  const min = host.querySelector('[data-testid="ct-min-evaluations"] select');
  await act(async () => { min.value = '2'; min.dispatchEvent(new Event('change', { bubbles: true })); });
  await flush();
  expect(calls.filter(([a]) => a === 'admin.cohort-approval-policy').map(([, b]) => b)).toEqual([
    { cohort_id: 'c1', signers: 'all', separation: 'block', min_evaluations: 0 }, { cohort_id: 'c1', signers: 'all', separation: 'warn', min_evaluations: 2 }]);
});
it('تعذّر القراءة: رسالة وإعادة، والتبويبات باقية', async () => {
  await draw({}, { success: false, message: 'تعذّرت قراءة الفريق' });
  expect(host.querySelector('#ct-panel-team [role="alert"]').textContent).toContain('تعذّرت قراءة الفريق');
  expect(host.querySelectorAll('[role="tab"]')).toHaveLength(3);
});
it('النافذة: اسمها وتبويباتها وإغلاقها، والأسهم تنقل التركيز مع التبويب', async () => {
  let closed = 0;
  await draw({ inline: false, onClose: () => { closed += 1; } });
  expect(host.querySelector('[role="dialog"]').getAttribute('aria-label')).toBe('الفريق والمجموعات: سفراء');
  host.querySelector('#ct-tab-team').focus();
  await act(async () => { host.querySelector('#ct-tab-team').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); });
  await flush();
  expect(document.activeElement.id).toBe('ct-tab-groups');
  await press(host.querySelector('[aria-label="إغلاق"]'));
  expect(closed).toBe(1);
});
