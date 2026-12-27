// @vitest-environment jsdom
// تبويب «قياس الأثر»: كل ما في الجدولين السابقين باقٍ (بعضه عند الطلب)، وحالاته كلها مرسومة بلا قيم فارغة
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => ({ reply: {} }));
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((a) => Promise.resolve(net.reply[a] ?? { success: true })) }));
const { UIProvider } = await import('./ui.jsx');
const { default: Impact } = await import('./screens/Impact.jsx');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host, root, onPerson;
beforeEach(() => { net.reply = { 'admin.raters-awaiting': { success: true, raters: [] } }; window.history.replaceState(null, '', '/#/leaders/impact'); host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); onPerson = vi.fn(); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const flush = () => act(async () => { for (let i = 0; i < 5; i += 1) await new Promise((r) => setTimeout(r, 0)); });
const show = async (impact, raterOff) => { net.reply['admin.impact'] = impact; if (raterOff != null) net.reply['admin.settings'] = { success: true, values: { feedback360: { enabled: !raterOff } } };
  await act(async () => root.render(<UIProvider><Impact orgs={[]} catalog={{ success: true, instruments: [] }} canWrite reload={() => {}} onTab={() => {}} onPerson={onPerson} /></UIProvider>)); await flush(); };
const click = async (b) => { expect(b).toBeTruthy(); await act(async () => b.click()); };
const btn = (t) => [...host.querySelectorAll('button')].find((b) => b.textContent.trim() === t || b.getAttribute('aria-label') === t);
const row = (k) => host.querySelector(`.im-st tr[data-k="${k}"]`)?.textContent;

const dims = (change, key) => ['milestone', 'impact', 'leadership'].map((dimension) => ({ dimension, composite_pre: 40, composite_post: 40 + change, change, rci: 2.4, pre: { level: 'beginner' }, post: { level: 'intermediate' }, verdict: { key, sources: ['test', 'evidence'] } }));
const p = (i, change, key, over) => ({ id: `p${i}`, full_name: `مشارك ${i}`, baseline_at: '2026-01-01', post_at: '2026-06-01', post_form: 'short', served_count: 24, forms: ['A', 'B'], raters_done: 1, raters_invited: 2,
  level_gains: { milestone: { not_measured: true, text_ar: 'لم تُقس' } }, dimensions: dims(change, key), overall: { composite_pre: 40, composite_post: 40 + change, change, rci: 2.4, verdict: { key, sources: ['test', 'evidence'] } }, ...over });
const cohort = (n, verdicts) => ({ n, pre: 40, post: 60, diff: 20, dz: 1.2, effect: 'كبير', reliable_up: 2, reliable_down: 1, level_up: 2, verdicts, rater: { n: 1, pre: 2.1, post: 3.2 }, response_shift: 8 });
const full = (list, verdicts, over) => ({ success: true, metrics: { registered: 9 }, counts: { baseline: 5, post: list.length, paired: list.length }, config: { rci_reliability: 0.75, min_n: 50, source: { milestone: { n: 5 }, leadership: { n: 60, alpha: 0.81, from_data: true }, overall: {} } }, caution: 'نص الخادم',
  cohort: Object.fromEntries(['milestone', 'impact', 'leadership'].map((d) => [d, cohort(list.length, verdicts)])), overall: cohort(list.length, verdicts), participants: list, ...over });

describe('قياس الأثر', () => {
  it('الحكم أولًا وعمود لكل مشارك، والأعداد مكتوبة، وكل المقاييس السابقة في الأرقام الإحصائية', async () => {
    await show(full([p(1, 30, 'confirmed'), p(2, 24, 'confirmed'), p(3, -6, 'decline')], { confirmed: 2, decline: 1 }));
    expect(host.querySelector('.im-big').textContent).toBe('اثنان من 3 تغيّرهما مؤكد');
    expect([...host.querySelectorAll('.im-who > div')].map((g) => [g.dataset.v, g.querySelectorAll('i').length, g.querySelector('b').textContent])).toEqual([['confirmed', 2, '2'], ['decline', 1, '1']]);
    expect(host.querySelector('.im-pg h2').className).toBe('im-big');
    expect([...host.querySelectorAll('.im-st tbody tr')].map((x) => x.dataset.k)).toEqual(['diff', 'verdicts', 'n', 'dz', 'up', 'down', 'level', 'shift', 'rater', 'alpha']);
    expect(row('rater')).toContain('2.1 ← 3.2 (1)');
    expect(row('alpha')).toContain('0.81 من 60');
    expect(row('alpha')).toContain('افتراضي 0.75 (لدينا 5)');
    expect(host.textContent).toContain('3 أقل من 50، فالنتيجة تصف هؤلاء وحدهم ولا تُعمَّم.');
    expect(host.textContent).not.toMatch(/undefined|NaN|null/);
  });
  it('تفصيل المشارك بزره، والأدلة كلها بزر واحد، والاسم يفتح ملفه', async () => {
    await show(full([p(1, 30, 'confirmed'), p(2, 24, 'confirmed')], { confirmed: 2 }));
    await click(btn('مشارك 1'));
    expect(onPerson.mock.calls).toEqual([['p1']]);
    expect(host.querySelectorAll('.im-det')).toHaveLength(0);
    await click(btn('تفصيل مشارك 1'));
    expect(btn('تفصيل مشارك 1').getAttribute('aria-expanded')).toBe('true');
    const d = host.querySelector('.im-det').textContent;
    for (const x of ['الاختبار، دليل المشروع', 'RCI 2.4', 'تأسيسي ← ', 'بصيغته القصيرة، 24 فقرة، ومكتسبات المستوى: لم تُقس', 'A ثم B', 'أجاب 1 من 2']) expect(d).toContain(x);
    await click(btn('اعرض أدلة الحكم'));
    expect(host.querySelectorAll('.im-det')).toHaveLength(2);
    await click(btn('تفصيل مشارك 2'));
    expect(host.querySelectorAll('.im-det')).toHaveLength(1);
    await click(btn('أخفِ أدلة الحكم'));
    expect(host.querySelectorAll('.im-det')).toHaveLength(0);
  });
  it('أكثر من 12 مشاركًا: الباقون بزر بعددهم', async () => {
    await show(full(Array.from({ length: 15 }, (_, i) => p(i, 20 + i, 'confirmed')), { confirmed: 15 }));
    expect(host.querySelectorAll('.im-pp > li')).toHaveLength(12);
    await click(btn('اعرض الباقين (3)'));
    expect(host.querySelectorAll('.im-pp > li')).toHaveLength(15);
  });
  it('أعداد لا تطابق قائمة المشاركين: تُعرض أعداد الخادم بلا أعمدة ولا «من كم»', async () => {
    await show(full([p(1, 30, 'confirmed'), p(2, 24, 'confirmed'), p(3, 1, 'none')], { confirmed: 2 }));
    expect(host.querySelector('.im-big').textContent).toBe('تغيّر مؤكد عند مشاركَين');
    expect(host.querySelector('.im-who')).toBeNull();
    expect(host.querySelector('.im-tally').textContent).toContain('تغير مؤكد');
  });
  it('بلا مؤشر كلي: يُقال، وتغيّر كل إطار باقٍ', async () => {
    await show(full([p(1, 30, 'confirmed', { overall: null })], { confirmed: 1 }, { overall: { n: 0, verdicts: {} } }));
    expect(host.querySelector('.im-big').textContent).toBe('لا حكم كلي بعد');
    expect(host.querySelectorAll('.im-fr > li')).toHaveLength(3);
    expect(host.querySelector('.im-pp').textContent).toContain('لا مؤشر كلي');
  });
  it('لم يكمل أحد القياسين، وزوج لا يُقارن: لا حكم ولا أطر، والسبب مكتوب', async () => {
    const bad = p(2, 0, 'none', { overall: null, dimensions: [], comparable: false, reason: 'الأداتان غير متطابقتين', baseline_key: 'b-1', post_key: 'p-2' });
    await show(full([], {}, { counts: { baseline: 2, post: 1, paired: 0 }, caution: null, participants: [{ id: 'p1', full_name: 'مشارك 1', baseline_at: '2026-01-01' }, bad] }));
    expect(host.querySelector('.im-big')).toBeNull();
    expect(host.querySelector('.im-fr')).toBeNull();
    const list = host.querySelector('.im-pp').textContent;
    expect(list).toContain('لم يُجرِ البعدي');
    expect(list).toContain('غير قابل للمقارنةالأداتان غير متطابقتين');
    await click(btn('تفصيل مشارك 2'));
    expect(host.querySelector('.im-det').textContent).toContain('b-1 ثم p-2');
    expect(host.textContent).toContain('متى يكون التغير مؤكدًا؟');
  });
  it('تعذّر القياس لا يخفي المقيّمين المنتظرين', async () => {
    net.reply['admin.raters-awaiting'] = { success: true, raters: [{ id: 'r1', full_name: 'مقيّم 1', relation_ar: 'زميل', participant: 'مشارك 1', participant_id: 'p1' }] };
    await show({ success: false, message: 'تعذّر' });
    expect(host.textContent).toContain('مقيّم 1');
    expect(btn('أكّد')).toBeTruthy();
    expect(host.querySelector('.im-fun')).toBeNull();
  });
});
