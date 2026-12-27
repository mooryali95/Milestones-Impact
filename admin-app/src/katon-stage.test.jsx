// @vitest-environment jsdom
// بنك «كاتون» بشكل المشهد: ما يُعرض من الرد، وما يبقى حين ينقص، وأفعال الموضوع كلها من صفه
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const srv = vi.hoisted(() => ({ L: {}, sent: [] }));
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: (a, b) => { srv.sent.push([a, b]); const r = srv.L[a]; return Promise.resolve(typeof r === 'function' ? r(b) : r ?? { success: true }); } }));
const { UIProvider } = await import('./ui.jsx');
const { default: KatonBank } = await import('./screens/Katon.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { srv.L = {}; srv.sent = []; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });
const show = async (p) => { act(() => root.render(<UIProvider><KatonBank canWrite {...p} /></UIProvider>)); await tick(); };
const all = (s) => [...host.querySelectorAll(s)];
const btn = (t, scope = host) => [...scope.querySelectorAll('button')].find((b) => b.textContent.trim() === t || b.getAttribute('aria-label') === t);
const click = async (t) => { const b = typeof t === 'string' ? btn(t) : t; expect(b, String(t)).toBeTruthy(); await act(async () => { b.click(); }); await tick(); };
const sentOf = (a) => srv.sent.filter(([x]) => x === a).map(([, b]) => b);
const say = () => host.querySelector('.stg-line').textContent;
const tab = (i) => all('[role="tab"]')[i];

const s = (id, key) => ({ id, question: 'what', key, text_ar: `جملة ${id}`, answers: 0, distribution: {}, tasks: {} });
const topic = (id, status, x) => ({ id, title_ar: `موضوع ${id}`, status, dimension: null, layers: { logic: 'منطق' }, sentences: [s(`${id}1`, 'true'), s(`${id}2`, 'false'), s(`${id}3`, 'false')], issues: [], ...x });
const bank = (topics, x) => { srv.L['admin.katon'] = { success: true, program_id: 'pr1', program_name: 'برنامج', points: { right: { 1: 1, 2: 2, 3: 3 }, wrong: { 1: 0, 2: -2, 3: -6 } }, points_check: { ok: true, issues: [], thresholds: { c1_c2: 0.667, c2_c3: 0.8 } }, stances: [], topics, ...x }; };

it('{success:true} وحدها: قول صريح لا انهيار ولا أرقام', async () => {
  srv.L['admin.katon'] = { success: true };
  await show();
  expect(say()).toBe('لم تصل موضوعات البنك');
  expect(host.textContent).toContain('لم يصل جدول النقاط');
  expect(host.textContent).not.toMatch(/undefined|NaN/);
  expect(btn('موضوع جديد')).toBeUndefined();
  bank([topic('a', 'draft')]);
  await click('حاول مرة أخرى');
  expect(say()).toBe('موضوع واحد ينتظر النشر');
});
it('موضوع بلا جمل ولا طبقات ولا نقاط لا يُسقط الصفحة', async () => {
  bank([{ id: 'x', title_ar: 'خالٍ', status: 'draft' }], { points: {}, points_check: undefined, stances: undefined });
  await show();
  await click('الجمل');
  expect(host.textContent).toContain('لا جمل في هذا الموضوع بعد');
  await click('تعديل النقاط');
  expect(host.textContent).not.toMatch(/undefined|NaN/);
});

describe('التبويبات', () => {
  it('بأعدادها، والمفتوح أول ما فيه موضوع، ولوحته باسمه', async () => {
    bank([topic('a', 'published'), topic('b', 'archived'), topic('c', 'published')]);
    await show();
    expect(all('[role="tab"]').map((t) => t.textContent)).toEqual(['مسودات 0', 'منشورة 2', 'مؤرشفة 1']);
    expect(tab(1).getAttribute('aria-selected')).toBe('true');
    expect(host.querySelector('[role="tabpanel"]').getAttribute('aria-labelledby')).toBe(tab(1).id);
    expect(all('[data-topic]')).toHaveLength(2);
    await click(tab(0));
    expect(host.querySelector('[role="tabpanel"]').textContent).toContain('لا مسودات');
  });
  it('النشر يُبقي المدير في تبويبه، والتركيز على لوحته لا يضيع', async () => {
    let status = 'draft';
    srv.L['admin.katon-topic-save'] = (b) => { status = b.row.status; return { success: true }; };
    bank([]); const base = srv.L['admin.katon'];
    srv.L['admin.katon'] = () => ({ ...base, topics: [topic('a', status), topic('b', 'published')] });
    await show();
    act(() => btn('نشر').focus());
    await click('نشر');
    expect(sentOf('admin.katon-topic-save')[0].row).toEqual({ id: 'a', title_ar: 'موضوع a', dimension: null, logic: 'منطق', status: 'published' });
    expect(tab(0).getAttribute('aria-selected')).toBe('true');
    expect(tab(1).textContent).toBe('منشورة 2');
    expect(document.activeElement).toBe(host.querySelector('[role="tabpanel"]'));
  });
});

it('الصياغة المعيبة تُعدَّل ولا تُسمى نقصًا، وسببها مكتوب', async () => {
  bank([topic('a', 'draft', { issues: ['جملة خاطئة بقرينة إطلاق («فقط»)'] })]);
  await show();
  expect(host.querySelector('.kt-lack').textContent).toContain('قرينة إطلاق');
  expect(btn('أكمل الجمل')).toBeUndefined(); expect(btn('نشر')).toBeUndefined();
  await click('عدّل الجمل');
  expect(document.activeElement).toBe(host.querySelector('.kt-sents'));
});
it('الجمل بترتيبها، ولكل منها تحرير، وتُضاف جملة', async () => {
  bank([topic('a', 'draft')]);
  await show();
  await click('الجمل');
  expect(all('.kt-w').map((p) => p.textContent)).toEqual(['جملة a1', 'جملة a2', 'جملة a3']);
  await click('تحرير الجملة: جملة a2');
  expect(host.querySelector('.dy-form').textContent).toContain('تحرير جملة');
  await click(btn('إلغاء'));
  await click('أضف جملة');
  expect(host.querySelector('.dy-form').textContent).toContain('جملة جديدة في «موضوع a»');
});
it('جدول النقاط: قيمه، ومتى تربح كل درجة، وحفظه لبرنامجه', async () => {
  bank([topic('a', 'draft')]);
  await show();
  expect(all('.kt-points > li').map((r) => r.textContent)).toEqual(['أرجّح، من أصاب +1، ومن أخطأ 0', 'واثق، من أصاب +2، ومن أخطأ -2', 'متيقن، من أصاب +3، ومن أخطأ -6']);
  expect(host.querySelector('.kt-side').textContent).toContain('فوق 67%');
  await click('تعديل النقاط');
  await act(async () => { host.querySelector('form').requestSubmit(); }); await tick();
  expect(sentOf('admin.katon-points')).toEqual([{ program_id: 'pr1', points: { right: { 1: 1, 2: 2, 3: 3 }, wrong: { 1: 0, 2: -2, 3: -6 } } }]);
});
it('جدول غير سليم: تنبيهه وأسبابه، بلا نقاط تقاطع مخترعة', async () => {
  bank([topic('a', 'draft')], { points_check: { ok: false, issues: ['عقوبة الخطأ تتصاعد مع الثقة'], thresholds: { c1_c2: null, c2_c3: null } } });
  await show();
  expect(host.querySelector('.kt-side [role="alert"]').textContent).toContain('عقوبة الخطأ تتصاعد');
  expect(host.querySelector('.kt-side').textContent).not.toContain('%');
});
it('من يعرض ولا يكتب: الجمل له، ولا نشر ولا تحرير ولا نقاط ولا موضوع جديد', async () => {
  bank([topic('a', 'draft'), topic('b', 'draft', { issues: ['نقص'] })]);
  await show({ canWrite: false });
  await click('الجمل');
  expect(all('.kt-w')).toHaveLength(3);
  for (const t of ['نشر', 'أكمل الجمل', 'عدّل الجمل', 'تحرير', 'تحرير الجملة: جملة a1', 'أضف جملة', 'تعديل النقاط', 'موضوع جديد']) expect(btn(t), t).toBeUndefined();
});
