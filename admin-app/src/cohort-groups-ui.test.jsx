// @vitest-environment jsdom
// تبويب «المجموعات ونمط العمل»: جملة الحال، وعلامة لكل عضو بمستواه، وكل وظيفة باقية بفعلها، وذهبي واحد
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const calls = [];
let data = {};
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((a, b) => { calls.push([a, b]); return Promise.resolve(a === 'admin.cohort-groups' ? data : { success: true }); }) }));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true), prompt: () => Promise.resolve('اسم جديد') }) }));
const { GroupsPanel } = await import('./screens/Groups.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const lv = (k) => ({ milestone: k, impact: k, leadership: k });
const base = () => ({ success: true, cohort: { stage_modes: {} }, group_advisor_ready: true, experts: [{ id: 'e1', full_name: 'خالد', team: true }, { id: 'e2', full_name: 'منال' }],
  members: [{ id: 'p1', name: 'أ', group_id: 'g1', levels: lv('beginner') }, { id: 'p2', name: 'ب', group_id: 'g1', levels: lv('advanced') }, { id: 'p3', name: 'ج', group_id: null, levels: {} }],
  groups: [{ id: 'g1', name: 'المجموعة 1', advisor_expert_id: 'e1' }, { id: 'g2', name: 'المجموعة 2', advisor_expert_id: null }],
  stages: [{ key: 'ojt', title_ar: 'التوجيه', default_mode: 'groups' }, { key: 'training', title_ar: 'التدريب', default_mode: 'shared' }] });
const flush = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
const press = async (el) => { await act(async () => { el.click(); }); await flush(); };
const button = (t) => [...host.querySelectorAll('button')].find((b) => b.textContent === t);
const label = (t) => host.querySelector(`[aria-label="${t}"]`);
const choose = async (el, v) => { await act(async () => { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }); await flush(); };
const gold = () => [...host.querySelectorAll('.stg-go')].map((b) => b.textContent);
const sent = (a) => calls.filter(([x]) => x === a).map(([, b]) => b);
const show = async (over = {}, props = {}) => {
  data = { ...base(), ...over };
  await act(async () => root.render(<GroupsPanel key={JSON.stringify(over)} cohort={{ id: 'c1' }} {...props} />));
  await flush();
};
beforeEach(() => { calls.length = 0; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

it('من بلا مجموعة يُقال أولًا بفعله، ولكل عضو علامة بمستواه', async () => {
  await show();
  expect(host.querySelector('[data-testid="groups-unassigned"]').textContent).toBe('مشارك واحد بلا مجموعةوالبقية مشاركان في مجموعتين.وزّعه');
  expect(gold()).toEqual(['وزّعه']);
  const rows = [...host.querySelectorAll('.tm-group')];
  expect(rows.map((r) => [r.querySelector('.tm-n').textContent, [...r.querySelectorAll('.tm-marks i')].map((i) => i.className)])).toEqual([['2', ['is-t2', 'is-t0']], ['0', []], ['1', ['is-none']]]);
  expect(rows[0].textContent).toContain('تأسيسي 1، احترافي 1');
  expect(host.textContent).not.toMatch(/[·]|undefined/);
  await press(button('وزّعه'));
  expect(sent('admin.cohort-group-assign')).toEqual([{ cohort_id: 'c1', participant_id: 'p3', group_id: 'g2' }]);
});
it('خبير المجموعة ونقل العضو والتسمية والحذف والإضافة', async () => {
  await show();
  await choose(label('خبير المجموعة 2'), 'e2');
  await press(label('عدّل المجموعة 1'));
  await choose(label('مجموعة أ'), 'g2');
  await press(button('غيّر الاسم')); await press(button('احذف المجموعة')); await press(button('أضف مجموعة'));
  expect(sent('admin.cohort-group-assign')).toEqual([{ cohort_id: 'c1', participant_id: 'p1', group_id: 'g2' }]);
  expect(sent('admin.cohort-group-save')).toEqual([{ cohort_id: 'c1', id: 'g2', advisor_expert_id: 'e2' }, { cohort_id: 'c1', id: 'g1', name: 'اسم جديد' }, { cohort_id: 'c1', id: 'g1', delete: true }, { cohort_id: 'c1', name: 'اسم جديد' }]);
});
it('التوزيع الآلي بعدده ومعاينته ونوعيه', async () => {
  await show();
  const n = label('عدد المجموعات');
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(n, '3'); n.dispatchEvent(new Event('input', { bubbles: true })); });
  expect(host.querySelector('.tm-auto').textContent).toContain('نحو 1 في المجموعة');
  await press(button('توزيع متنوع المستويات')); await press(button('توزيع متقارب المستوى'));
  expect(sent('admin.cohort-groups-auto')).toEqual([{ cohort_id: 'c1', count: 3, by: 'mixed' }, { cohort_id: 'c1', count: 3, by: 'level' }]);
});
it('نمط العمل: نقرة تبدّل، والحفظ يصير الذهبي الوحيد، والعودة للافتراضي', async () => {
  const dirty = [];
  await show({}, { onDirty: (x) => dirty.push(x) });
  const mode = () => host.querySelector('[data-testid="mode-training"]');
  expect(button('حفظ نمط العمل').disabled).toBe(true);
  await press(mode());
  expect([mode().dataset.mode, mode().className, dirty.at(-1)]).toEqual(['groups', 'set', true]);
  expect(gold()).toEqual(['حفظ نمط العمل']);
  await press(button('إعادة للافتراضي'));
  expect([mode().dataset.mode, dirty.at(-1)]).toEqual(['shared', false]);
  await press(mode()); await press(button('حفظ نمط العمل'));
  expect(sent('admin.cohort-save')).toEqual([{ id: 'c1', stage_modes: { training: 'groups' } }]);
});
it('بلا مجموعات: التوزيع ذهبي حين تحتاجها مرحلة، ولا ذهبي حين تكون اختيارية', async () => {
  await show({ groups: [], members: base().members.map((m) => ({ ...m, group_id: null })) });
  expect(gold()).toEqual(['توزيع متنوع المستويات']);
  await show({ groups: [], members: base().members.map((m) => ({ ...m, group_id: null })), stages: [base().stages[1]] });
  expect(gold()).toEqual([]);
  expect(host.querySelector('.tm-lead').textContent).toContain('وهي اختيارية هنا');
});
it('للقراءة وحدها: الأعضاء والخبير والنمط ظاهرة، ولا فعل يكتب', async () => {
  await show({}, { canWrite: false });
  expect(host.querySelectorAll('select, input, .stg-go')).toHaveLength(0);
  expect(host.querySelector('.tm-group').textContent).toContain('خبير المجموعةخالد');
  expect(host.querySelector('[data-testid="mode-ojt"]').disabled).toBe(true);
  await press(label('أعضاء المجموعة 1'));
  expect(host.querySelector('.tm-more:not([hidden])').textContent).toBe('أتأسيسيباحترافي');
});
it('رأس الصفحة يحمل ذهبيًا (quiet): الأفعال كلها باقية ولا ذهبي ثانيًا', async () => {
  await show({}, { quiet: true });
  await press(host.querySelector('[data-testid="mode-training"]'));
  expect(gold()).toEqual([]);
  expect([!!button('وزّعه'), button('حفظ نمط العمل').disabled]).toEqual([true, false]);
});
it('نمط عمل لم يُحفظ يبقى بعد نقل عضو يعيد القراءة، ويبقى حفظه ممكنًا', async () => {
  await show();
  await press(host.querySelector('[data-testid="mode-training"]'));
  await choose(label('مجموعة أ'), 'g2');
  expect(sent('admin.cohort-groups')).toHaveLength(2);
  expect(host.querySelector('[data-testid="mode-training"]').dataset.mode).toBe('groups');
  await press(button('حفظ نمط العمل'));
  expect(sent('admin.cohort-save')).toEqual([{ id: 'c1', stage_modes: { training: 'groups' } }]);
});
it('خبير مجموعة لم يعد معتمدًا يُسمّى كذلك، ولا يُعرض كأن المستشار هو المعيَّن', async () => {
  const groups = [{ id: 'g1', name: 'المجموعة 1', advisor_expert_id: 'راحل' }];
  await show({ groups });
  const sel = label('خبير المجموعة 1');
  expect([sel.value, sel.selectedOptions[0].textContent]).toEqual(['راحل', 'خبير غير معتمد الآن']);
  await choose(sel, '');
  expect(sent('admin.cohort-group-save')).toEqual([{ cohort_id: 'c1', id: 'g1', advisor_expert_id: null }]);
});
it('بلا عدد صحيح لا توزيع: يُقال ما ينقص والزران موقوفان', async () => {
  await show();
  const n = label('عدد المجموعات');
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(n, ''); n.dispatchEvent(new Event('input', { bubbles: true })); });
  expect(host.querySelector('.tm-auto').textContent).toContain('اكتب عددًا من واحد فأكثر');
  expect([button('توزيع متنوع المستويات').disabled, button('توزيع متقارب المستوى').disabled]).toEqual([true, true]);
});
