// @vitest-environment jsdom
// «موعد متابعة»: ما يظهر في الرئيسية وفي الملف ولمن، وتم وتراجع وأجّله، وما قبل الترحيل وعند التعذّر
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let rows, over, n; const calls = [];
const server = (action, b) => {
  if (over[action]) return over[action];
  if (action === 'admin.followups') return { success: true, ready: true, can_act: true, items: structuredClone(b.participant_id ? rows.filter((r) => r.participant_id === b.participant_id).map((r) => ({ mine: true, ...r })) : rows.filter((r) => r.mine !== false)) };
  if (action === 'admin.followup-done') { rows = rows.filter((r) => r.id !== b.id); return { success: true }; }
  if (b.id) { Object.assign(rows.find((r) => r.id === b.id), { due_on: b.due_on, ...(b.body && { body: b.body }) }); return { success: true, id: b.id }; }
  rows.push({ id: `n${n += 1}`, participant_id: b.participant_id, name: 'سارة', body: b.body, due_on: b.due_on });
  return { success: true, id: `n${n}` };
};
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((action, b) => { calls.push([action, b]); return Promise.resolve(server(action, b)); }) }));
const { UIProvider } = await import('./ui.jsx');
const { FileFollow, HomeFollow } = await import('./screens/FollowUp.jsx');
const { lateAr, markOf, quickDays, saveFollow, useFollows } = await import('./follow-up.js');
const { riyadhDay } = await import('./dates.js');
const { shiftDay } = await import('../../supabase/functions/leaders-api/followups.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const TODAY = riyadhDay(new Date());
const f = (id, due_on, x = {}) => ({ id, participant_id: `p-${id}`, name: `قائد ${id}`, body: `عمل ${id}`, due_on, ...x });
let host, root, stem = 0;
beforeEach(() => { rows = []; over = {}; n = 0; calls.length = 0; stem += 1; sessionStorage.clear(); host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const settle = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
const show = async (el) => { await act(async () => root.render(<UIProvider>{el}</UIProvider>)); await settle(); };
const btn = (t, at = host) => [...at.querySelectorAll('button, a')].find((b) => (t instanceof RegExp ? t.test(b.textContent) : b.textContent === t));
const click = async (el) => { await act(async () => { el.click(); }); await settle(); };
const row = (id) => host.querySelector(`[data-fu="${id}"]`);
const sent = (a) => calls.filter(([x]) => x === a).map(([, b]) => b);

function File({ pid, phone, masked, start = false }) { const x = useFollows(pid); const [open, setOpen] = React.useState(start); return <FileFollow participantId={pid} follows={x} phone={phone} masked={masked} open={open} onOpen={setOpen} />; }

describe('الأيام', () => {
  it('أقرب ثلاثة أيام عمل بأسمائها، ثم بعد أسبوع، ولا جمعة ولا سبت', () => {
    // الخميس 31 ديسمبر 2026
    expect(quickDays('2026-12-31')).toEqual([{ day: '2027-01-03', label: 'الأحد' }, { day: '2027-01-04', label: 'الاثنين' }, { day: '2027-01-05', label: 'الثلاثاء' }, { day: '2027-01-07', label: 'بعد أسبوع' }]);
    expect(quickDays('2027-01-03')[0].label).toBe('غدًا الاثنين');
    expect(quickDays('2027-01-01').at(-1).day).toBe('2027-01-10');
    expect([1, 2, 5, 12].map((x) => lateAr(shiftDay('2026-12-31', -x), '2026-12-31'))).toEqual(['منذ أمس', 'منذ يومين', 'منذ 5 أيام', 'منذ 12 يومًا']);
  });
});

describe('متابعاتك في الرئيسية', () => {
  it('ما حلّ يومه وما فات بأقدمه أولًا، وثلاثة ثم الباقي، والقادم مطوي', async () => {
    rows = [f(`a${stem}`, TODAY), f(`b${stem}`, shiftDay(TODAY, -2)), f(`c${stem}`, TODAY), f(`d${stem}`, TODAY), f(`e${stem}`, shiftDay(TODAY, 4))];
    await show(<HomeFollow />);
    expect([...host.querySelectorAll('[data-fu]')].map((x) => x.dataset.fu)).toEqual([`b${stem}`, `a${stem}`, `c${stem}`]);
    expect(row(`b${stem}`).querySelector('.stg-late').textContent).toBe('منذ يومين');
    await click(btn('اعرض الباقي (1)'));
    expect(row(`d${stem}`)).not.toBeNull();
    await click(btn(/^القادمة 1، أقربها/));
    expect(row(`e${stem}`)).not.toBeNull();
  });
  it('تم يحذفه في الخادم ويبقى سطره للتراجع، والتراجع يعيده بنصه ويومه ولو فات', async () => {
    const due = shiftDay(TODAY, -1), id = `u${stem}`;
    rows = [f(id, due)];
    await show(<HomeFollow />);
    await click(btn('تم', row(id)));
    expect(rows).toEqual([]);
    expect(row(id).textContent).toContain('تم.');
    expect(btn('أضف ملاحظة في ملفه', row(id)).getAttribute('href')).toBe(`#/leaders/participants/p-${id}?tab=log`);
    await click(btn('تراجع', row(id)));
    expect(sent('admin.followup-save')).toEqual([{ participant_id: `p-${id}`, body: `عمل ${id}`, due_on: due, undo: true }]);
    expect([row(id), host.querySelectorAll('[data-fu]').length]).toEqual([null, 1]);
  });
  it('المنجز لا يأخذ مكان القائم ولا يُعد معه، ولا يظهر في ملف صاحبه كأنه قائم', async () => {
    const ids = [1, 2, 3, 4].map((k) => `s${k}${stem}`);
    rows = [...ids.map((id, k) => f(id, shiftDay(TODAY, k - 4))), f(`z${stem}`, shiftDay(TODAY, 3))];
    await show(<HomeFollow />);
    await click(btn('تم', row(ids[0])));
    expect(ids.map((id) => !!row(id))).toEqual([true, true, true, true]);
    expect(document.activeElement).toBe(btn('أضف ملاحظة في ملفه', row(ids[0])));
    await act(async () => root.render(null)); await show(<File pid={`p-${ids[0]}`} />);
    expect(host.textContent).toBe('');
    vi.setSystemTime(Date.now() + 6 * 6e4);
    await act(async () => root.render(null)); await show(<HomeFollow />);
    vi.useRealTimers();
    expect([!!row(ids[0]), !!row(ids[3])]).toEqual([false, true]);
  });
  it('أُعيد رسم الشاشة بعد تأكيد الهوية ثم رُفض الفعل: يُقال في الشريط', async () => {
    const id = `h${stem}`;
    rows = [f(id, TODAY)];
    let answer; over['admin.followup-done'] = new Promise((r) => { answer = r; });
    await show(<HomeFollow key="r" />);
    await click(btn('تم', row(id)));
    await show(<HomeFollow key="w" />);
    await act(async () => answer({ success: false, message: 'انقطع الاتصال' })); await settle();
    expect(document.body.textContent).toContain('انقطع الاتصال');
  });
  it('أجّله ليوم سريع بضغطة، وليوم آخر بعد اختياره', async () => {
    const id = `m${stem}`;
    rows = [f(id, TODAY)];
    await show(<HomeFollow />);
    await click(btn('أجّله', row(id)));
    await click(btn('بعد أسبوع', row(id)));
    expect(sent('admin.followup-save')).toEqual([{ id, due_on: quickDays(TODAY).at(-1).day }]);
    expect(host.textContent).toContain('لا متابعة اليوم.');
    await click(btn(/^القادمة 1/));
    await click(btn('أجّله', row(id)));
    await click(btn('يوم آخر', row(id)));
    expect(btn('أجّله', row(id)).disabled).toBe(true);
  });
  it('رفض الخادم يُقال عند السطر ولا يختفي الموعد', async () => {
    const id = `x${stem}`;
    rows = [f(id, TODAY)]; over['admin.followup-done'] = { success: false, message: 'انقطع' };
    await show(<HomeFollow />);
    await click(btn('تم', row(id)));
    expect(row(id).querySelector('[role=alert]').textContent).toContain('انقطع');
    expect(btn('تم', row(id))).toBeTruthy();
  });
  it('لا قسم لمن لا متابعة له ولا قبل الترحيل ولا مع خادم أقدم، والتعذّر يُقال', async () => {
    for (const r of [{ success: true, ready: true, can_act: true, items: [] }, { success: true, ready: false, items: [] }, { success: false, code: 'unknown_action', message: 'x' }]) {
      over['admin.followups'] = r;
      await act(async () => root.render(null)); await show(<HomeFollow />);
      expect(host.querySelector('.fu-home'), JSON.stringify(r)).toBeNull();
    }
    over['admin.followups'] = { success: false, message: 'x' };
    await act(async () => root.render(null)); await show(<HomeFollow />);
    expect(host.querySelector('.fu-home').textContent).toContain('تعذّر عرضها الآن.');
    over = {}; rows = [f(`r${stem}`, TODAY)];
    await click(btn('حاول مرة أخرى'));
    expect(row(`r${stem}`)).not.toBeNull();
  });
});

describe('موعد متابعة في الملف', () => {
  it('أُنجز موعدان متتاليان في الملف: التراجع يعيد آخرهما', async () => {
    const pid = `t${stem}`;
    rows = [f('A', TODAY, { participant_id: pid })];
    await show(<File pid={pid} />);
    await click(btn('تم'));
    await act(async () => { await saveFollow({ participant_id: pid, body: 'الثاني', due_on: shiftDay(TODAY, 2) }); }); await settle();
    await click(btn('تم'));
    expect(host.querySelector('.fu-lead').textContent).toBe('الثاني');
    await click(btn('تراجع'));
    expect(rows.map((r) => r.body)).toEqual(['الثاني']);
  });
  it('موعد من لم يعد يكتب في اللوحة يُغلق من هنا', async () => {
    const pid = `o${stem}`;
    rows = [f('Q', TODAY, { participant_id: pid, mine: false, by: 'هند', orphan: true })];
    await show(<File pid={pid} />);
    await click(btn('أغلق الموعد'));
    expect([sent('admin.followup-done'), host.querySelector('section')]).toEqual([[{ id: 'Q' }], null]);
  });
  it('أكتبه فيُحفظ بأقرب يوم عمل، ثم أعدّله', async () => {
    const pid = `f${stem}`;
    await show(<File pid={pid} phone="+966 50 000 0000" start />);
    const save = () => btn('احفظ الموعد');
    expect(save().disabled).toBe(true);
    const box = host.querySelector('.fu-what input');
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(box, 'أتصل به'); box.dispatchEvent(new Event('input', { bubbles: true })); });
    await click(save());
    expect(sent('admin.followup-save')).toEqual([{ participant_id: pid, body: 'أتصل به', due_on: quickDays(TODAY)[0].day }]);
    expect(host.querySelector('.fu-lead').textContent).toBe('أتصل به');
    expect(btn(/^اتصل/).getAttribute('href')).toBe('tel:+966500000000');
    await click(btn('عدّله'));
    expect(host.querySelector('.fu-what input').value).toBe('أتصل به');
    await click(save());
    expect(sent('admin.followup-save')[1]).toEqual({ id: 'n1', body: 'أتصل به', due_on: quickDays(TODAY)[0].day });
  });
  it('موعد غيري باسمه وبلا أفعال، والرقم المحجوب يُطلب لا يُخفى', async () => {
    const pid = `g${stem}`;
    rows = [f('o', TODAY, { participant_id: pid, mine: false, by: 'هند' })];
    await show(<File pid={pid} />);
    expect(host.textContent).toContain('، من هند');
    expect(host.querySelectorAll('button').length).toBe(0);
    rows.push(f('w', TODAY, { participant_id: pid }));
    await act(async () => root.render(null)); await show(<File pid={pid} masked />);
    expect([btn('أظهر رقمه'), btn('تم')].every(Boolean)).toBe(true);
    expect(host.textContent).toContain('متابعة من غيرك');
  });
  it('من للعرض يقرأ ولا يغيّر', async () => {
    over['admin.followups'] = { success: true, ready: true, can_act: false, items: [{ id: 'z', body: 'عمل', due_on: TODAY, mine: false, by: null }] };
    await show(<File pid={`v${stem}`} start />);
    expect([host.querySelector('form'), host.querySelectorAll('button').length]).toEqual([null, 0]);
    expect(host.textContent).toContain('، من الإدارة');
  });
});

describe('من يتابعه في القوائم', () => {
  const T = '2026-12-26';
  it('متابعتي أولًا ثم الأقرب، والمتأخر يُقال، وما زاد بعدده', () => {
    expect(markOf([], T)).toBe(null); expect(markOf(undefined, T)).toBe(null);
    expect(markOf([{ mine: false, by: 'هند السالم', due_on: '2026-12-29' }], T)).toEqual({ late: false, text: 'بمتابعة هند السالم، الثلاثاء، 29 ديسمبر' });
    expect(markOf([{ mine: false, by: null, due_on: '2026-12-24' }], T)).toEqual({ late: true, text: 'بمتابعة الإدارة، فات الموعد منذ يومين' });
    expect(markOf([{ mine: false, by: 'هند', due_on: '2026-12-20' }, { mine: true, due_on: T }], T)).toEqual({ late: false, text: 'متابعتك اليوم، ومتابعة أخرى' });
    expect(markOf([{ mine: true, due_on: '2026-12-25' }], T).text).toBe('متابعتك متأخرة منذ أمس');
  });
});
