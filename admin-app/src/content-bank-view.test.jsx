// @vitest-environment jsdom
// شاشة بنك المحتوى: كل فعل في مكانه، والنقص يُقال ولا يُسقط الصفحة، ومن يقرأ وحده لا يرى فعل تحرير
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const srv = vi.hoisted(() => ({ r: {}, sent: [] }));
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: (a, b) => { srv.sent.push([a, b]); const r = srv.r[a]; return Promise.resolve(typeof r === 'function' ? r(b) : r ?? { success: true }); } }));
const { UIProvider } = await import('./ui.jsx');
const { default: ContentBank } = await import('./screens/ContentBank.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { srv.r = {}; srv.sent = []; sessionStorage.clear(); window.scrollTo = () => {}; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const item = (id, x = {}) => ({ id, kind: 'video', title_ar: `مادة ${id}`, url: 'https://x.co/v', dimension: null, minutes: 10, active: true, required: true, sort: 1, track_keys: [], exclude_tracks: [], ...x });
const CAT = { success: true, tracks: [{ key: 'M1I2L1', title_ar: 'مسار الأثر' }, { key: 'M1I1L1', title_ar: 'مسار التأسيس' }], content_items: [item('a'), item('b', { sort: 2, required: false }), item('c', { dimension: 'impact', minutes: null, active: false, exclude_tracks: ['M1I1L1'] })] };
// الكتالوج يُعاد تحميله كما يفعل Leaders.jsx
function Host({ first = CAT, next = null, canWrite = true }) {
  const [catalog, set] = React.useState(first);
  return <ContentBank catalog={catalog} canWrite={canWrite} reload={() => { srv.sent.push(['reload']); if (next) set(next); }} />;
}
const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });
const show = async (p) => { act(() => root.render(<UIProvider><Host {...p} /></UIProvider>)); await tick(); };
const $ = (s) => [...document.querySelectorAll(s)];
const click = async (el) => { expect(el).toBeTruthy(); await act(async () => { el.click(); }); await tick(); };
const pick = async (v) => { const el = $('select[aria-label="المسار"]')[0]; await act(async () => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('change', { bubbles: true })); }); await tick(); };
const row = (id) => host.querySelector(`[data-mt-row="${id}"]`);
const menu = async (id, label) => { await click(row(id).querySelector('[aria-haspopup="menu"]')); return $('[role="menuitem"]').find((b) => b.textContent === label); };
const sent = (a) => srv.sent.filter(([x]) => x === a).map(([, b]) => b);

describe('بنك المحتوى', () => {
  it('الصف يقول نوعها ومدتها ولمن هي وحالها، بلا رمز مسار ولا نقطة وسطى', async () => {
    await show({});
    expect(row('c').textContent).toContain('بلا مدة');
    expect(row('c').textContent).toContain('موقوفة، فيديو، عدا مسار «التأسيس»');
    expect(row('b').textContent).toContain('فيديو، اختيارية');
    expect(host.textContent).not.toMatch(/M\dI\dL\d|·|undefined|NaN/);
    expect(row('a').querySelector('a').getAttribute('href')).toBe('https://x.co/v');
    expect(host.querySelector('.bk-shelf').getAttribute('aria-label')).toContain('تمكين القائد: فارغ');
    // عمود لكل مادة، والمفرغ والباهت بأسمائهما في التلميح
    expect($('.bk-shelf i').map((i) => i.title)).toEqual(['مادة a، 10 دقائق', 'مادة b، 10 دقائق، اختيارية', 'مادة c، بلا مدة، موقوفة']);
  });

  it('النقل من القائمة: الفعلان المسموحان وحدهما، ثم الترتيب المحفوظ وإعلان الموضع والتركيز على الصف', async () => {
    const next = { ...CAT, content_items: [item('a', { sort: 2 }), item('b', { sort: 1, required: false }), CAT.content_items[2]] };
    await show({ next });
    await click(row('a').querySelector('[aria-haspopup="menu"]'));
    expect($('[role="menuitem"]').map((b) => b.textContent)).toEqual(['تحرير', 'نقل لأسفل']);
    await click($('[role="menuitem"]')[1]);
    expect(sent('admin.reorder')).toEqual([{ entity: 'content_items', ids: ['b', 'a'] }]);
    expect(host.querySelector('p[role="status"]').textContent).toBe('مادة a صار في الموضع 2 من 2');
    expect(row('a').contains(document.activeElement)).toBe(true);
    expect($('.bk-sec')[0].querySelectorAll('li')[0].dataset.mtRow).toBe('b');
  });

  it('Alt مع السهم ينقل الصف، والطرف لا يرسل شيئًا، والفشل يُقال ولا يُعلن موضع', async () => {
    srv.r['admin.reorder'] = { success: false, message: 'انقطع الاتصال' };
    await show({});
    const press = async (id, key) => { await act(async () => { row(id).querySelector('.stg-open').dispatchEvent(new KeyboardEvent('keydown', { key, altKey: true, bubbles: true })); }); await tick(); };
    await press('a', 'ArrowUp');
    expect(sent('admin.reorder')).toHaveLength(0);
    await press('a', 'ArrowDown');
    expect(sent('admin.reorder')).toHaveLength(1);
    expect(document.body.textContent).toContain('انقطع الاتصال');
    expect(host.querySelector('p[role="status"]').textContent).toBe('');
    expect(sent('reload')).toHaveLength(0);
  });

  it('الإضافة لكل قسم بإطاره وترتيبه، والذهبي للعامة، والحذف من نموذج التحرير', async () => {
    await show({});
    const add = $('button[aria-label^="أضف مادة: "]');
    expect(add.map((b) => b.getAttribute('aria-label'))).toEqual(['أضف مادة: للجميع', 'أضف مادة: إدارة المشروعات', 'أضف مادة: تحويل المشروع إلى أثر', 'أضف مادة: تمكين القائد']);
    await click(add[2]);
    await click($('[role="dialog"] button[type="submit"]')[0]);
    expect(sent('admin.save')[0]).toMatchObject({ entity: 'content_items', row: { dimension: 'impact', sort: 2, kind: 'video', required: true, active: true, min_pct: 90 } });
    await click($('.stg-go')[0]);
    expect(document.getElementById('f-dimension').value).toBe('');
    await click($('[role="dialog"] .btn-sm.ghost')[0]);
    await click(await menu('c', 'تحرير'));
    expect(document.getElementById('f-title_ar').value).toBe('مادة c');
    await click($('[role="dialog"] .btn-sm.danger')[0]);
    await click($('.mid-box button').find((b) => b.textContent !== 'إلغاء'));
    expect(sent('admin.delete')).toEqual([{ entity: 'content_items', id: 'c' }]);
  });

  it('بلا صلاحية تحرير: القراءة والفتح والمعاينة باقية، ولا فعل تحرير ولا نقل', async () => {
    await show({ canWrite: false });
    expect($('.stg-go, .stg-open, [aria-haspopup="menu"], button[aria-label^="أضف مادة"]')).toHaveLength(0);
    expect($('.bk-acts a')).toHaveLength(3);
    await act(async () => { row('a').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true })); });
    expect(sent('admin.reorder')).toHaveLength(0);
  });

  it('المعاينة: المواد والأبواب، ثم الرد الناقص والفشل، ورد متأخر لمسار سابق يُهمل، وتُعاد قراءتها بعد الحفظ', async () => {
    srv.r['admin.curriculum'] = { success: true, items: [item('a')], chapters: [{ id: 'h', dimension: 'impact', title: 'سلسلة القيمة' }] };
    await show({ next: { ...CAT } });
    await pick('M1I2L1');
    const side = host.querySelector('.stg-side');
    expect(side.textContent).toContain('مادة واحدة');
    expect(side.textContent).toContain('سلسلة القيمة');
    await click(await menu('a', 'نقل لأسفل'));
    expect(sent('admin.curriculum')).toHaveLength(2);
    srv.r['admin.curriculum'] = { success: true };
    await pick('M1I1L1');
    expect(side.textContent).toContain('لم تصل مواد هذا المسار');
    expect(side.textContent).toContain('لم تصل أبواب كتابه');
    srv.r['admin.curriculum'] = { success: false, message: 'انقطع' };
    await pick('M1I2L1');
    expect(side.textContent).toContain('انقطع');
    const late = [];
    srv.r['admin.curriculum'] = (b) => new Promise((ok) => late.push([b.track, ok]));
    await pick('M1I1L1'); await pick('M1I2L1');
    await act(async () => { late[1][1]({ success: true, items: [item('z', { title_ar: 'الأحدث' })], chapters: [] }); late[0][1]({ success: true, items: [item('y', { title_ar: 'القديم' })], chapters: [] }); });
    await tick();
    expect(side.textContent).toContain('الأحدث');
    expect(side.textContent).not.toContain('القديم');
  });

  it('رد {success:true} وحده لا يُسقط الصفحة ولا يدّعي فراغ البنك، ومنه إعادة المحاولة', async () => {
    await show({ first: { success: true }, next: CAT });
    expect(host.textContent).toContain('لم تصل مواد البنك');
    expect(host.textContent).not.toMatch(/لا مواد|فارغ|undefined|NaN/);
    await click($('button').find((b) => b.textContent === 'حاول مرة أخرى'));
    expect(row('a')).toBeTruthy();
  });

  it('«كيف يعمل؟» يفتح شرحه وينقل إليه، وبنك فارغ ومئة مادة لا يكسران الرف', async () => {
    await show({ first: { ...CAT, content_items: [] } });
    expect(host.querySelector('.stg-line').textContent).toBe('لا مواد في البنك بعد');
    await click($('button').find((b) => b.textContent === 'كيف يعمل؟'));
    expect(document.activeElement.id).toBe('bk-how');
    expect(host.querySelector('#bk-how').textContent).toContain('منهج المسار');
    act(() => root.unmount()); root = createRoot(host);
    await show({ first: { ...CAT, content_items: Array.from({ length: 100 }, (_, i) => item(`n${i}`, { sort: i, minutes: i })) } });
    expect($('.bk-shelf i')).toHaveLength(100);
    expect($('.bk-sec li')).toHaveLength(100);
  });
});
