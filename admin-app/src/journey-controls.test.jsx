// @vitest-environment jsdom
// تحكم الإدارة من تبويب «الرحلة» (المرحلة 6): كل إجراء لا يُرسل بلا سبب من عشرة أحرف، ويرسل الفعل القائم بسببه، ويُعاد التحميل فورًا
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls = [];
let state;
vi.mock('./leaders.js', () => ({
  dateOnly: (x) => String(x || '').slice(0, 10),
  L: vi.fn(async (action, body) => {
    calls.push([action, body]);
    if (action === 'admin.journey-controls') return { success: true, ...state };
    if (action === 'admin.expert-reassign-options') return { success: true, options: [{ id: 'e2', full_name: 'خبير ب', match: 80, outside: false }] };
    if (action === 'admin.sprint-board') return { success: true, stages: [{ key: 'a', title_ar: 'القبول', rules: {} }, ...['الجدوى', 'البناء', 'الدفاع'].map((t, i) => ({ key: `s${i}`, title_ar: t, rules: { sprint: {} } })), { key: 's9', title_ar: 'محذوف', active: false, rules: { sprint: {} } }] };
    if (action === 'admin.panel-item') return { success: true, panel: { cohort_id: 'c1', pool: [{ id: 'j2', full_name: 'محكّم ب', advisor: false }] } };
    return { success: true };
  }),
}));
vi.mock('./ui.jsx', () => ({ useUI: () => ({ toast: () => {} }) }));
const { default: JourneyControls } = await import('./screens/JourneyControls.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const day = (n) => new Date(Date.now() + 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
beforeEach(() => {
  calls.length = 0;
  state = {
    advisors: [{ id: 'r1', role: 'specialist', status: 'offered', expert: 'خبير أ', changeable: true }, { id: 'r2', role: 'coach', status: 'accepted', expert: 'كوتش', changeable: false }],
    card: { id: 's1', submitted_at: '2026-12-01', block: 'لم تنقضِ مهلة المراجعة (يوما عمل) بعد' },
    judges: [{ id: 'a1', cohort_id: 'c1', expert: 'محكّم أ', due_date: `${day(2)}T20:59:59Z` }],
    dues: [{ kind: 'second', id: 'cr1', due_date: day(3) }],
  };
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

const setVal = (el, v) => {
  const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement : el.tagName === 'SELECT' ? window.HTMLSelectElement : window.HTMLInputElement;
  Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, v);
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
};
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const q = (s) => host.querySelector(s);
const submit = (form) => act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });

describe('JourneyControls', () => {
  it('يعرض ما يقبل التحكم، والمقبول بلا تغيير، والبطاقة بسبب منعها', async () => {
    const onDone = vi.fn();
    act(() => root.render(<JourneyControls pid="p1" onDone={onDone} />));
    await flush();
    expect(q('[data-testid="journey-controls"]')).not.toBeNull();
    expect(host.querySelectorAll('[data-testid="jc-advisor"]').length).toBe(1);
    expect(host.textContent).toContain('يُلغى من «طلبات الخبراء» أولًا');
    act(() => q('[data-testid="jc-card"]').click());
    expect(host.textContent).toContain('لم تنقضِ مهلة المراجعة');
    act(() => setVal(q('[data-testid="jc-card-form"] textarea'), 'سبب كافٍ للإسناد هنا'));
    expect(q('[data-testid="jc-card-form"] button.primary').disabled).toBe(true);
  });

  it('تمديد الموعد: لا يُرسل بسبب قصير ولا بموعد أسبق، ثم يرسل admin.due-extend بسببه', async () => {
    const onDone = vi.fn();
    act(() => root.render(<JourneyControls pid="p1" onDone={onDone} />));
    await flush();
    act(() => q('[data-testid="jc-extend"]').click());
    const form = q('[data-testid="jc-extend-form"]');
    const btn = form.querySelector('button.primary');
    act(() => setVal(form.querySelector('input[type="date"]'), day(2)));
    act(() => setVal(form.querySelector('textarea'), 'مهلة لظرف صحي طارئ'));
    expect(btn.disabled).toBe(true);
    expect(form.textContent).toContain('لا يُرجع');
    act(() => setVal(form.querySelector('input[type="date"]'), day(10)));
    act(() => setVal(form.querySelector('textarea'), 'قصير'));
    expect(btn.disabled).toBe(true);
    act(() => setVal(form.querySelector('textarea'), 'مهلة لظرف صحي طارئ'));
    expect(btn.disabled).toBe(false);
    await submit(form);
    await flush();
    expect(calls.find((c) => c[0] === 'admin.due-extend')?.[1]).toEqual({ participant_id: 'p1', kind: 'second', id: 'cr1', due_date: day(10), reason: 'مهلة لظرف صحي طارئ' });
    expect(onDone).toHaveBeenCalled();
    expect(calls.filter((c) => c[0] === 'admin.journey-controls').length).toBe(2);
  });

  it('تغيير الخبير وإعادة المحكّم بالفعلين القائمين وبالسبب', async () => {
    act(() => root.render(<JourneyControls pid="p1" onDone={() => {}} />));
    await flush();
    act(() => q('[data-testid="jc-advisor"]').click());
    await flush();
    const f = q('[data-testid="jc-advisor-form"]');
    act(() => setVal(f.querySelector('select'), 'e2'));
    act(() => setVal(f.querySelector('textarea'), 'خبرته أقرب لمبادرته'));
    await submit(f);
    expect(calls.find((c) => c[0] === 'admin.expert-reassign')?.[1]).toEqual({ id: 'r1', expert_id: 'e2', reason: 'خبرته أقرب لمبادرته' });
    await flush();
    act(() => q('[data-testid="jc-judge-release"]').click());
    const g = q('[data-testid="jc-judge-release-form"]');
    act(() => setVal(g.querySelector('textarea'), 'تضارب مصالح ظهر لاحقًا'));
    await submit(g);
    expect(calls.find((c) => c[0] === 'admin.journey-judge')?.[1]).toEqual({ participant_id: 'p1', op: 'release', id: 'a1', reason: 'تضارب مصالح ظهر لاحقًا' });
  });

  it('بعد إعادة آخر محكّم يبقى «أسند محكّمًا»، ومرشده لا يُسند إلا باختيار صريح', async () => {
    state = { advisors: [], card: null, judges: [], dues: [], panel_cohort: 'c1' };
    const prev = (await import('./leaders.js')).L.getMockImplementation();
    (await import('./leaders.js')).L.mockImplementation(async (action, body) => {
      if (action === 'admin.sprint-board') return { success: true, stages: [{ key: 'a', title_ar: 'القبول', rules: {} }, ...['الجدوى', 'البناء', 'الدفاع'].map((t, i) => ({ key: `s${i}`, title_ar: t, rules: { sprint: {} } })), { key: 's9', title_ar: 'محذوف', active: false, rules: { sprint: {} } }] };
    if (action === 'admin.panel-item') { calls.push([action, body]); return { success: true, panel: { cohort_id: 'c1', pool: [{ id: 'j9', full_name: 'مرشده', advisor: true }] } }; }
      return prev(action, body);
    });
    act(() => root.render(<JourneyControls pid="p1" onDone={() => {}} />));
    await flush();
    act(() => q('[data-testid="jc-judge-assign"]').click());
    await flush();
    const f = q('[data-testid="jc-judge-assign-form"]');
    act(() => setVal(f.querySelector('select'), 'j9'));
    act(() => setVal(f.querySelector('textarea'), 'لا محكّم غيره متاح الآن'));
    expect(f.querySelector('button.primary').disabled).toBe(true);
    act(() => f.querySelector('[data-testid="jc-allow-advisor"]').click());
    expect(f.querySelector('button.primary').disabled).toBe(false);
    await submit(f);
    expect(calls.find((c) => c[0] === 'admin.journey-judge')?.[1]).toMatchObject({ op: 'assign', cohort_id: 'c1', expert_id: 'j9', allow_advisor: true });
    (await import('./leaders.js')).L.mockImplementation(prev);
  });

  it('تمديد موعد المرحلة وطلب التعديل: اسم المرحلة وموعدها الممدّد، ويُرسل admin.due-extend بمفتاحها', async () => {
    state = { advisors: [], card: null, judges: [], dues: [
      { kind: 'change', id: 'cr9', due_date: day(3), expert: null },
      { kind: 'stage', id: 'training', title: 'التدريب', due_date: day(4), extended: true, expert: null },
    ] };
    act(() => root.render(<JourneyControls pid="p1" onDone={() => {}} />));
    await flush();
    const rows = host.querySelectorAll('[data-testid="jc-due"]');
    expect([...rows].map((r) => r.dataset.kind)).toEqual(['change', 'stage']);
    expect(rows[0].textContent).toContain('طلب تعديل الوثيقة');
    expect(rows[1].textContent).toContain('المرحلة: التدريب');
    expect(rows[1].textContent).toContain(`ممدّد له إلى ${day(4)}`);
    const btn = rows[1].querySelector('[data-testid="jc-extend"]');
    expect(btn.textContent).toBe('مدّد موعد المرحلة');
    act(() => btn.click());
    const form = rows[1].querySelector('[data-testid="jc-extend-form"]');
    act(() => setVal(form.querySelector('input[type="date"]'), day(4)));
    act(() => setVal(form.querySelector('textarea'), 'مهلة لظرف صحي طارئ'));
    expect(form.querySelector('button.primary').disabled).toBe(true);
    act(() => setVal(form.querySelector('input[type="date"]'), day(12)));
    await submit(form);
    expect(calls.find((c) => c[0] === 'admin.due-extend')?.[1]).toEqual({ participant_id: 'p1', kind: 'stage', id: 'training', due_date: day(12), reason: 'مهلة لظرف صحي طارئ' });
  });

  it('لا شيء مفتوح: سطر يدل على أماكن الإجراءات القائمة', async () => {
    state = { advisors: [], card: null, judges: [], dues: [] };
    act(() => root.render(<JourneyControls pid="p1" onDone={() => {}} />));
    await flush();
    expect(host.textContent).toContain('نقل إلى مرحلة');
  });

  const JOURNEY = [{ key: 'a', title_ar: 'القبول' }, { key: 's0', title_ar: 'الجدوى', sprint: { n: 1, of: 2, unit: 'دورة' } }, { key: 's1', title_ar: 'البناء', sprint: { n: 2, of: 2, unit: 'دورة' } }];
  const draw = async (props) => { act(() => root.render(<JourneyControls pid="p1" onDone={() => {}} {...props} />)); await flush(); };
  it('سبرنتات المشارك: ما في رحلته وما ليس فيها، و«أضف» و«أنقص» بسبب، عبر admin.stage-override', async () => {
    await draw({ journey: JOURNEY, programId: 'pa' });
    expect(q('[data-testid="jc-sprints"] h4').textContent).toBe('الدورات في رحلته: 2 من 3');
    expect([...host.querySelectorAll('[data-testid="jc-sprint-out"]')].map((x) => x.querySelector('span').textContent)).toEqual(['الدفاع ليس في رحلته']);
    act(() => q('[data-testid="jc-sprint-on"]').click());
    const form = q('[data-testid="jc-sprint-on-form"]');
    act(() => setVal(form.querySelector('textarea'), 'قصير'));
    expect(form.querySelector('button.primary').disabled).toBe(true);
    act(() => setVal(form.querySelector('textarea'), 'يحتاج تدريبًا على الدفاع'));
    await submit(form); await flush();
    expect(calls.find(([a]) => a === 'admin.stage-override')[1]).toEqual({ participant_id: 'p1', stage_key: 's2', stage_action: 'include', note: 'يحتاج تدريبًا على الدفاع' });
    act(() => host.querySelectorAll('[data-testid="jc-sprint-off"]')[1].click());
    act(() => setVal(q('[data-testid="jc-sprint-off-form"] textarea'), 'أنجز ما يعادله سابقًا'));
    await submit(q('[data-testid="jc-sprint-off-form"]')); await flush();
    expect(calls.filter(([a]) => a === 'admin.stage-override').at(-1)[1]).toMatchObject({ stage_key: 's1', stage_action: 'exclude' });
  });
  it('الأخير لا يُنقص، والبرنامج بلا سبرنتات لا قسم له ولا طلب', async () => {
    await draw({ journey: JOURNEY.slice(0, 2), programId: 'pa' });
    expect(q('[data-testid="jc-sprint-off"]')).toBeNull();
    act(() => root.unmount()); root = createRoot(host); calls.length = 0;
    await draw({ journey: JOURNEY.slice(0, 1), programId: 'pb' });
    expect(q('[data-testid="jc-sprints"]')).toBeNull();
    expect(calls.some(([a]) => a === 'admin.sprint-board')).toBe(false);
  });
});
