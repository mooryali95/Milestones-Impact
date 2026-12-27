// @vitest-environment jsdom
// المسارات الـ27: جمل الأعداد ومقاس الدوائر، والخريطة والفهرس والبطاقات على الأعداد الصغيرة والكبيرة والناقصة
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_TRACKS, bodyOf, byDocument, dotOf, guideRow, hoursSpan, indexOf, mapText, noteOf, restAr, sayTracks, tabFromUrl, tipOf, totalsOf, waitAr } from './tracks-view.js';

vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn(() => Promise.resolve({ success: true })) }));
const { default: Tracks, CARDS_ROUTE } = await import('./screens/Tracks.jsx');

const x = (total, o = {}) => ({ total, active: 0, pending: 0, completed: 0, ...o });
const STATS = { M1I1L1: x(6, { active: 4, pending: 2 }), M1I1L2: x(5, { active: 4, completed: 1 }), M2I1L2: x(9, { active: 7, pending: 2 }), M3I2L3: x(1, { pending: 1 }) };

describe('منطق المسارات', () => {
  it('الجملة: المجموع والمسارات المأهولة، بلا صفر كاذب', () => {
    expect(ALL_TRACKS.length).toBe(27);
    expect(sayTracks(totalsOf(STATS), 27)).toBe('21 مشاركًا في 4 مسارات من 27');
    expect(sayTracks(totalsOf({ M1I1L1: x(2), M1I1L2: x(1) }), 27)).toBe('3 مشاركين في مسارين من 27');
    expect(sayTracks(totalsOf({ M1I1L1: x(1) }), 27)).toBe('مشارك واحد في مسار واحد من 27');
    expect(sayTracks(totalsOf({}), 27)).toBe('لا مشارك في المسارات بعد');
    expect(sayTracks(totalsOf(undefined), 27)).toBe('لم تصل أعداد المشاركين');
  });
  it('المنتظر والمعتمد والمبدئي لا يختلطون', () => {
    expect(waitAr(1)).toBe('مشارك واحد ينتظر اعتمادك');
    expect(waitAr(5)).toBe('5 ينتظرون اعتمادك');
    expect(restAr(totalsOf(STATS))).toBe('16 اكتمل اعتمادهم');
    expect(restAr(totalsOf({ M1I1L1: x(4, { active: 1, provisional: 2, pending: 1 }) }))).toBe('واحد اكتمل اعتماده، واثنان بمستوى مبدئي');
    expect(noteOf(x(1, { pending: 1 }))).toEqual({ text: 'بانتظارك', wait: true });
    expect(noteOf(x(9, { pending: 2, active: 7 }))).toEqual({ text: '2 بانتظارك', wait: true });
    expect(noteOf(x(3, { active: 1, provisional: 2 }))).toEqual({ text: '2 بمستوى مبدئي', wait: false });
    expect(noteOf(x(3, { active: 3 }))).toEqual({ text: 'اكتمل اعتمادهم', wait: false });
    expect(noteOf(undefined)).toBeNull();
    // تفصيل ناقص لا يصير «اكتمل اعتمادهم»
    expect(noteOf({ total: 3 })).toBeNull();
    expect(noteOf({ total: 3, active: 1 })).toBeNull();
  });
  it('من يطّلع لا يُقال له «اعتمادك»', () => {
    expect(waitAr(5, false)).toBe('5 ينتظرون الاعتماد');
    expect(noteOf(x(9, { pending: 2, active: 7 }), false).text).toBe('2 بانتظار الاعتماد');
    expect(tipOf('M2I1L2', 'اسم', STATS.M2I1L2, false)).toContain('بانتظار الاعتماد 2');
  });
  it('عنوان الباب المكرر في أول نصه لا يظهر مرتين، وغيره يبقى', () => {
    expect(bodyOf({ title: 'لماذا؟', md: '## لماذا؟\n\nنص' }).trim()).toBe('نص');
    expect(bodyOf({ title: 'لماذا؟', md: '## كيف؟\nنص' })).toBe('## كيف؟\nنص');
    expect(bodyOf({ title: 'لماذا؟', md: 'نص\n## لماذا؟' })).toBe('نص\n## لماذا؟');
    expect(bodyOf({ title: 'لماذا؟' })).toBeUndefined();
  });
  it('تلميح المسار', () => {
    expect(tipOf('M2I1L2', 'اسم', STATS.M2I1L2)).toBe('اسم (M2I1L2): 9 مشاركين، بانتظارك 2، معتمدون 7');
  });
  it('الدائرة تسع رقمها من واحد إلى الآلاف ولا تتجاوز خانتها', () => {
    for (const [n, max] of [[1, 1], [1, 5000], [12, 5000], [640, 640], [5000, 5000]]) {
      const { d, s } = dotOf(n, max);
      expect(d).toBeGreaterThanOrEqual([26, 38, 50, 62][String(n).length - 1]);
      expect(d).toBeLessThanOrEqual(76);
      expect(s).toBeLessThanOrEqual(38);
    }
    expect(dotOf(1, 1).d).toBeLessThan(dotOf(9, 9).d);
  });
  it('الفهرس والنص والساعات والوثائق وتوجيه الرحلة', () => {
    const cols = indexOf([{ key: 'M1I1L1', title_ar: 'مسار التأسيس' }], STATS);
    expect(cols.map((c) => c.total)).toEqual([11, 9, 1]);
    expect(cols[0].groups[0].rows[0].name).toBe('التأسيس');
    expect(cols.map((c) => c.empty)).toEqual([7, 8, 8]);
    expect(mapText(cols)).toContain('الأكثر مشاركين');
    expect(hoursSpan([{ hours: [4, 6] }, { hours: [20, 31] }])).toEqual({ lo: 4, hi: 31, top: 40 });
    expect(byDocument([{ form: { key: 'b', pages: [14, 19] } }, { form: { key: 'a', pages: [5, 9] } }, { form: { key: 'b', pages: [14, 19] } }]).map((g) => [g.key, g.rows.length])).toEqual([['a', 1], ['b', 2]]);
    expect(guideRow('المختبر: خريطة: المنافع')).toEqual({ name: 'المختبر', text: 'خريطة: المنافع' });
    expect(guideRow('سطر حر')).toEqual({ name: null, text: 'سطر حر' });
    expect(tabFromUrl('tab=people')).toBe('people');
    expect(tabFromUrl('tab=zzz')).toBe('seen');
  });
});

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root, onOpen;
const show = async (catalog, trackKey = null) => { await act(async () => root.render(<Tracks catalog={catalog} reload={() => {}} canWrite trackKey={trackKey} onOpen={onOpen} onPerson={() => {}} />)); };
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); onOpen = vi.fn(); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const tracks = ALL_TRACKS.map((key, i) => ({ key, title_ar: `مسار ${i + 1}` }));

describe('صفحة المسارات', () => {
  it('كل مسار يُفتح من الفهرس، ومن الخريطة بالفأرة، والرمز في التلميح وحده', async () => {
    await show({ tracks, track_stats: STATS });
    const list = [...host.querySelectorAll('[role="tabpanel"] li button')];
    expect(list.length).toBe(27);
    for (const b of list) { expect(b.tabIndex).toBe(0); b.click(); }
    expect(onOpen.mock.calls.map((c) => c[0]).sort()).toEqual([...ALL_TRACKS].sort());
    const dots = [...host.querySelectorAll('.trk-n')];
    expect(dots.length).toBe(27);
    expect(dots.filter((b) => b.textContent).map((b) => b.textContent).sort()).toEqual(['1', '5', '6', '9']);
    onOpen.mockClear(); dots[0].click(); expect(onOpen).toHaveBeenCalledWith('M1I1L1');
    expect(host.textContent).not.toMatch(/M\dI\dL\d/);
    expect(host.textContent).toContain('من لا مسار له بعد ليس في هذا العدد');
  });
  it('زر الاعتماد يفتح قائمة الاعتماد حين ينتظر أحد وحده', async () => {
    await show({ tracks, track_stats: STATS });
    expect(host.querySelector('.stg-go').getAttribute('href')).toBe('#/leaders/participants?view=approval');
    await show({ tracks, track_stats: { M1I1L1: x(3, { active: 3 }) } });
    expect(host.querySelector('.stg-go')).toBeNull();
    expect(host.querySelector('.trk-key .k2')).toBeNull();
  });
  it('من يطّلع بلا كتابة: القائمة نفسها بعبارة لا تنسب الاعتماد إليه', async () => {
    await act(async () => root.render(<Tracks catalog={{ tracks, track_stats: STATS }} canWrite={false} trackKey={null} onOpen={onOpen} onPerson={() => {}} />));
    expect(host.querySelector('.stg-go').textContent).toBe('اعرض قائمة الاعتماد');
    expect(host.textContent).toContain('5 ينتظرون الاعتماد');
    expect(host.textContent).not.toMatch(/اعتمادك|بانتظارك/);
  });
  it('طي المسارات الخالية على الهاتف يُفتح بزره، ولا طي حين تخلو كلها', async () => {
    await show({ tracks, track_stats: STATS });
    expect(host.querySelectorAll('.is-fold').length).toBe(3);
    await act(async () => host.querySelector('.trk-rest').click());
    expect(host.querySelectorAll('.is-fold').length).toBe(2);
    await show({ tracks, track_stats: {} });
    expect(host.querySelectorAll('.is-fold').length).toBe(0);
  });
  it('ما يصل كل مسار: 27 صفًا بأزرار، والمفتوح ببنوده وبابه إلى صفحته', async () => {
    await show({ tracks, track_stats: STATS }, CARDS_ROUTE);
    const rows = [...host.querySelectorAll('button.trk-row')];
    expect(rows.length).toBe(27);
    expect(rows[0].getAttribute('aria-expanded')).toBe('false');
    await act(async () => rows[0].click());
    expect(host.querySelector('button.trk-row').getAttribute('aria-expanded')).toBe('true');
    expect(host.querySelectorAll('.trk-fw-row').length).toBe(3);
    // ترتيب الأطر في كتابه كاملًا، لا أولها وحده
    expect(host.querySelector('.trk-open').textContent).toContain('يبدأ من إدارة المشروعات ثم تحويل المشروع إلى أثر ثم تمكين القائد');
    // رمز البند والمختبر في التلميح وحده، وما لم يصل اسمه يُقال
    expect(host.textContent).toContain('لم تصل أسماؤها');
    expect(host.textContent).not.toMatch(/\b[A-Z]{1,3}-[A-Z0-9]/);
    await act(async () => [...host.querySelectorAll('.trk-open button')].find((b) => b.textContent.includes('افتح صفحة المسار')).click());
    expect(onOpen).toHaveBeenCalled();
  });
  it('رد ناقص {success:true} لا يسقط الصفحة ولا يعرض أصفارًا كاذبة', async () => {
    await show({ success: true });
    expect(host.textContent).toContain('لم تصل قائمة المسارات');
    expect(host.querySelector('.trk-map')).toBeNull();
    await show({ success: true, tracks });
    expect(host.textContent).toContain('لم تصل أعداد المشاركين');
    expect(host.querySelector('.trk-big')).toBeNull();
    // البطاقات من ملفات المحتوى: تبقى كاملة بجملتها ولا يُقال إن القائمة لم تصل
    await show({ success: true }, CARDS_ROUTE);
    expect(host.textContent).not.toMatch(/undefined|NaN|لم تصل قائمة المسارات/);
    expect(host.querySelector('.stg-line').textContent).toMatch(/^من \d+ ساعات إلى \d+، بحسب المسار$/);
    expect(host.querySelectorAll('button.trk-row').length).toBe(27);
    await show({ success: true, tracks: [] });
    expect(host.textContent).toContain('لا مسارات في القاعدة بعد');
  });
});
