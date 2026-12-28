// @vitest-environment jsdom
// «تقييم 360» و«القاعة الحية» بالمشهد: فعل واحد ظاهر لكل حال وبقية الأفعال في متناول اليد، والأقدم أولًا،
// والقائمة المقتطعة تقول إنها كذلك، ورد {success:true} وحده لا يُسقط الشاشة
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UIProvider } from './ui.jsx';
import { CYCLE_LIMIT, CYCLE_TABS, cyclesIn, firstTab, groupsAr, HINT_AR, responseOf, sayOf } from './f360-view.js';

const calls = [];
let reply = {}, hallProps = null;
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn(async (action, body) => { calls.push([action, body]); const r = reply[action]; return (typeof r === 'function' ? r(body) : r) ?? { success: false, message: 'غير متوقع' }; }) }));
vi.mock('../../shared/hall/HallControl.jsx', () => ({ default: (p) => { hallProps = p; return <p>لوحة القاعة</p>; } }));
const { default: Hall } = await import('./screens/Hall.jsx');
const { default: Feedback360 } = await import('./screens/Feedback360.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); localStorage.clear(); calls.length = 0; reply = {}; hallProps = null; window.history.replaceState(null, '', '#/leaders/f360'); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const settle = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 5)); }); };
const show = async (el) => { await act(async () => root.render(<UIProvider>{el}</UIProvider>)); await settle(); };
const click = async (el) => { await act(async () => el.click()); await settle(); };
const all = (s) => [...document.querySelectorAll(s)];
const btn = (t) => all('button,[role=menuitem]').find((b) => b.textContent.trim() === t);
const named = (t) => all('button').find((b) => b.getAttribute('aria-label') === t);
const counts = (m, p) => ({ manager: { invited: m[0], submitted: m[1] }, peer: { invited: p[0], submitted: p[1] }, report: { invited: 0, submitted: 0 } });
const cyc = (id, participant, status, x = {}) => ({ id, participant_id: `p-${id}`, participant, wave: 't1', status, status_ar: '', is_test: false, closes_at: null, counts: counts([1, 0], [4, 0]), invited: 5, submitted: 0, ...x });
// كما يعيدها الخادم: الأحدث أولًا
const CYCLES = [cyc('n', 'الأحدث', 'approval'), cyc('o', 'الأقدم', 'approval'), cyc('w', 'مفتوح', 'open', { closes_at: '2026-12-30', submitted: 3, counts: counts([1, 1], [4, 2]) }), cyc('c', 'مغلق', 'closed', { closes_at: '2026-12-01', submitted: 5, counts: counts([1, 1], [4, 4]) }), cyc('r', 'مسلّم', 'released'), cyc('t', 'اختبار', 'closed', { is_test: true, closes_at: '2026-12-05' })];

describe('حساب 360', () => {
  it('ما ينتظر أولًا وبالأقدم، والمفتوح بأقرب إغلاق، والاستجابة بلا اختبار ولا من لم يُدعَ', () => {
    expect(firstTab(CYCLES)).toBe('approval');
    expect(firstTab([])).toBe('all');
    expect(cyclesIn(CYCLES, 'approval').map((c) => c.id)).toEqual(['o', 'n']);
    expect(cyclesIn(CYCLES, 'closed').map((c) => c.id)).toEqual(['c', 't']);
    expect(groupsAr(CYCLES[0])).toEqual(['المدير المباشر 1', 'الزملاء 4']);
    expect(groupsAr(CYCLES[2])).toEqual(['المدير المباشر 1 من 1', 'الزملاء 2 من 4']);
    expect(responseOf(CYCLES)).toMatchObject({ invited: 15, submitted: 8, pct: 53 });
    expect(responseOf([CYCLES[0]])).toBeNull();
  });
  it('جملة لكل تبويب وعدد، ولا تقول «اعتمادك» لمن لا يعتمد', () => {
    for (const [k] of CYCLE_TABS) for (const n of [0, 1, 2, 3, 11, 102]) expect(sayOf(k, n), `${k} ${n}`).toMatch(/^[\u0600-\u06FF0-9 ]+$/);
    expect(sayOf('approval', 2)).toBe('قائمتان تنتظران اعتمادك');
    expect(sayOf('approval', 2, false)).toBe('قائمتان تنتظران الاعتماد');
  });
});

describe('شاشة 360', () => {
  const server = (cycles) => ({ success: true, ready: true, totals: null, cycles });
  it('الفعل الظاهر بحسب الحال، وما عداه في ⋯ باسم الصف، والأقدم من المشهد بالتأكيد نفسه', async () => {
    reply = { 'admin.f360': server(CYCLES), 'admin.f360-decide': { success: true } };
    await show(<Feedback360 canWrite />);
    expect(host.textContent).toContain('للتطوير وحده، ولا تظهر هنا نتيجة فرد');
    expect(named('اعتمد القائمة: الأقدم')).toBeTruthy();
    await click(named('إجراءات أخرى: الأقدم'));
    await click(btn('أعدها بملاحظة'));
    expect(document.body.textContent).toContain('ما الذي يعدّله الأقدم في قائمة مقيّميه؟');
    await click(btn('إلغاء'));
    await click(btn('اعتمد الأقدم'));
    expect(document.body.textContent).toContain('تُعتمد قائمة الأقدم وتُرسل الدعوات لمقيّميه الآن باسم فريق البرنامج. متابعة؟');
    expect(calls.some(([a]) => a === 'admin.f360-decide')).toBe(false);
    await click(btn('اعتمد وأرسل'));
    expect(calls.find(([a]) => a === 'admin.f360-decide')[1]).toEqual({ cycle_id: 'o', decision: 'approve', note: '' });
    await click(all('[role=tab]').find((t) => t.textContent.includes('الكل')));
    for (const t of ['أغلق الآن: مفتوح', 'سلّم التقرير: مغلق', 'إجراءات أخرى: مغلق', 'تقرير مسلّم']) expect(named(t), t).toBeTruthy();
  });
  it('محو مقيّم للمدير الأعلى وحده: يُقال أثره بالأعداد قبل التنفيذ، والإلغاء لا يحذف', async () => {
    const as = (role_id) => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { role_id, email: 'a@x.sa' }, ts: Date.now() }));
    const type = async (v) => { const f = document.querySelector('.mid-in'); await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(f, v); f.dispatchEvent(new Event('input', { bubbles: true })); }); await click(btn('ابحث')); };
    reply = { 'admin.f360': server(CYCLES), 'admin.f360-rater-find': { success: true, email: 'm@x.sa', cycles: 2, reported: 1, archived: 1, manager: true, impact: 1, agreements: 1 }, 'admin.f360-rater-erase': { success: true, erased: 2 } };
    as('admin');
    await show(<Feedback360 canWrite />);
    expect(btn('احذف بيانات مقيّم')).toBeUndefined();
    act(() => root.unmount()); root = createRoot(host);
    as('super_admin');
    await show(<Feedback360 canWrite />);
    await click(btn('احذف بيانات مقيّم'));
    await type('M@x.sa');
    expect(all('.mid-lines li').map((l) => l.textContent)).toEqual(['يُحذف اسمه وبريده وتقديره وملاحظاته من دورتين.', 'ما لم يُعدّ تقريره يُحسب بدونه.', 'ما أُعدّ تقريره تبقى متوسطاته كما هي.', 'هو المدير المباشر، فيُحذف عموده من التقرير.', 'وتُحذف نسخته المحفوظة في سجل دمج الحسابات.', 'له في قياس الأثر تقدير واحد، ولا يشمل هذا الحذف قياس الأثر.', 'واسمه وبريده في اتفاق تعلم أُرسل إليه، ولا يشمله هذا الحذف.']);
    await click(btn('إلغاء'));
    expect(calls.some(([a]) => a === 'admin.f360-rater-erase')).toBe(false);
    await click(btn('احذف بيانات مقيّم'));
    await type('m@x.sa');
    await click(btn('احذف نهائيًا'));
    expect(calls.find(([a]) => a === 'admin.f360-rater-erase')[1]).toEqual({ email: 'm@x.sa' });
    sessionStorage.clear();
  });
  it('من يطّلع وحده لا يرى فعلًا ولا زرًا ذهبيًا', async () => {
    reply = { 'admin.f360': server(CYCLES) };
    await show(<Feedback360 canWrite={false} />);
    expect(all('.stg-go, .stg-act, .pf-more')).toHaveLength(0);
    expect(host.textContent).toContain('قائمتان تنتظران الاعتماد');
  });
  it('عند حد القائمة تُقال ولا يُكتب عدد ناقص، وتُقرأ الحالة وحدها', async () => {
    reply = { 'admin.f360': (b) => server(b.status ? [CYCLES[3]] : Array.from({ length: CYCLE_LIMIT }, (_, i) => cyc(`x${i}`, `م${i}`, 'released'))) };
    window.history.replaceState(null, '', '#/leaders/f360?status=closed');
    await show(<Feedback360 canWrite />);
    expect(calls.map((c) => c[1])).toEqual([{}, { status: 'closed' }]);
    expect(host.textContent).toContain(`المعروض أحدث ${CYCLE_LIMIT} دورة`);
    expect(all('[role=tab]').map((t) => t.textContent.trim())).toEqual(CYCLE_TABS.map(([, l]) => l));
    expect(all('.stg-rows > li')).toHaveLength(1);
  });
  it('التبويب الفارغ يقول متى يصل إليه شيء، وما أُلغي لا يُنتظر', async () => {
    reply = { 'admin.f360': server([CYCLES[0]]) };
    window.history.replaceState(null, '', '#/leaders/f360?status=closed');
    await show(<Feedback360 canWrite />);
    expect(host.textContent).toContain('لا تقرير ينتظر التسليم');
    expect(host.querySelector('[role=tabpanel]').textContent).toBe(HINT_AR.closed);
    await click(all('[role=tab]').find((t) => t.textContent.includes('أُلغيت')));
    expect(host.querySelector('[role=tabpanel]').textContent).toBe('');
    expect(new Set(Object.values(HINT_AR)).size).toBe(CYCLE_TABS.length - 1);
  });
  it('الإغلاق والتسليم والإعادة بتأكيدها وحمولتها، والتراجع لا يرسل شيئًا', async () => {
    reply = { 'admin.f360': server(CYCLES), 'admin.f360-close': { success: true }, 'admin.f360-release': { success: true }, 'admin.f360-decide': { success: true } };
    window.history.replaceState(null, '', '#/leaders/f360?status=all');
    await show(<Feedback360 canWrite />);
    const sent = () => calls.filter(([a]) => a !== 'admin.f360');
    await click(named('أغلق الآن: مفتوح'));
    expect(document.body.textContent).toContain('تُغلق نافذة مفتوح الآن، ويُبلَّغ مستشاره أن التقرير جاهز. متابعة؟');
    await click(btn('إلغاء'));
    expect(sent()).toEqual([]);
    await click(named('أغلق الآن: مفتوح')); await click(btn('أغلق النافذة'));
    await click(named('سلّم التقرير: مغلق'));
    expect(document.body.textContent).toContain('يُسلَّم تقرير 360 إلى مغلق الآن باسم فريق البرنامج. متابعة؟');
    await click(all('.mid-ov button').find((b) => b.textContent.trim() === 'سلّم التقرير'));
    await click(named('إجراءات أخرى: الأقدم')); await click(btn('أعدها بملاحظة'));
    const box = document.querySelector('.mid-ov input, .mid-ov textarea');
    await act(async () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), 'value').set.call(box, 'أضف زميلًا'); box.dispatchEvent(new Event('input', { bubbles: true })); });
    await click(btn('تأكيد'));
    expect(sent()).toEqual([['admin.f360-close', { cycle_id: 'w' }], ['admin.f360-release', { cycle_id: 'c' }], ['admin.f360-decide', { cycle_id: 'o', decision: 'return', note: 'أضف زميلًا' }]]);
  });
  it('رد {success:true} وحده لا يُسقط الشاشة ولا نافذة التقرير', async () => {
    reply = { 'admin.f360': { success: true } };
    await show(<Feedback360 canWrite />);
    expect(host.querySelector('[role=alert]').textContent).toContain('لم تصل الدورات');
    reply = { 'admin.f360': server([CYCLES[4]]), 'admin.f360-report': { success: true } };
    await click(btn('حاول مرة أخرى'));
    await click(named('تقرير مسلّم'));
    expect(document.querySelector('[role=dialog]').textContent).toContain('لم يصل التقرير');
  });
});

describe('القاعة الحية', () => {
  const C = [{ id: 'c1', name: 'الأولى', status: 'open', members: 12 }, { id: 'c2', name: 'الثانية', status: 'open' }, { id: 'c3', name: 'القديمة', status: 'closed' }];
  it('الدفعات صفوف بلا المغلقة ولا عدد مخترع، والاختيار يُحفظ ويفتح اللوحة نفسها ويُبدَّل', async () => {
    reply = { 'admin.programs': { success: true, cohorts: C }, 'admin.peer': { success: true, items: [{ id: 'r1', author: 'هند', target_team_ar: 'فريق الدعم', text: 'سؤال', status_ar: 'مفتوح' }] } };
    await show(<Hall canWrite />);
    const rows = all('.stg-rows > li');
    expect(rows.map((r) => r.querySelector('button').textContent)).toEqual(['الأولى', 'الثانية']);
    expect(rows[0].textContent).toContain('12 مشاركًا');
    expect(rows[1].textContent).not.toMatch(/مشارك|\d/);
    await click(btn('الثانية'));
    expect(localStorage.getItem('hall.cohort')).toBe('c2');
    expect(hallProps).toMatchObject({ cohortId: 'c2', canWrite: true });
    expect(host.querySelector('[aria-label="طلبات الأقران"]').textContent).toContain('هند إلى فريق الدعم');
    expect(host.querySelector('select').value).toBe('c2');
    await act(async () => { const s = host.querySelector('select'); s.value = 'c1'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    await settle();
    expect(hallProps.cohortId).toBe('c1');
    expect(calls.filter(([a]) => a === 'admin.peer').map((c) => c[1].cohort_id)).toEqual(['c2', 'c1']);
  });
  it('دفعة واحدة تُختار وحدها، والمحفوظة الغائبة تُنسى', async () => {
    localStorage.setItem('hall.cohort', 'gone');
    reply = { 'admin.programs': { success: true, cohorts: C } };
    await show(<Hall canWrite />);
    expect(localStorage.getItem('hall.cohort')).toBe('');
    act(() => root.unmount()); root = createRoot(host);
    reply['admin.programs'] = { success: true, cohorts: [C[0]] };
    await show(<Hall canWrite />);
    expect(hallProps.cohortId).toBe('c1');
  });
  it('رد {success:true} وحده يُقال ولا يُسقط: في الدفعات وفي طلبات الأقران، ولا تُنسى المحفوظة', async () => {
    localStorage.setItem('hall.cohort', 'c1');
    reply = { 'admin.programs': { success: true }, 'admin.peer': { success: true } };
    await show(<Hall canWrite />);
    expect(host.querySelector('[role=alert]').textContent).toContain('لم تصل الدفعات');
    expect(localStorage.getItem('hall.cohort')).toBe('c1');
    reply['admin.programs'] = { success: true, cohorts: C };
    await click(btn('حاول مرة أخرى'));
    expect(host.textContent).toContain('لوحة القاعة');
    expect(host.querySelector('[role=alert]').textContent).toContain('لم تصل الطلبات');
  });
});
