// @vitest-environment jsdom
// موضوع مبادرة مقترح يحمله العضو من منصة أخرى (eco-topic.js وEcoTopic.jsx): نص مجرد محدود، يُمسح من العنوان، ولا يُكتب بلا ضغطة.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanTopic, dropEcoTopic, ECO_TOPIC_AR, ECO_TOPIC_KEY, ECO_TOPIC_MAX, ECO_TOPIC_TTL, peekEcoTopic, stashEcoTopic, takeEcoTopic } from './eco-topic.js';
import EcoTopic from './EcoTopic.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const src = (f) => readFileSync(join(process.cwd(), f), 'utf8');
const win = (hash, store = new Map(), blocked = false) => {
  const w = { location: { hash, pathname: '/app', search: '?a=1' }, history: { state: null, replaceState: vi.fn((s, t, u) => { w.url = u; }) },
    sessionStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { if (blocked) throw new Error('x'); store.set(k, v); }, removeItem: (k) => store.delete(k) } };
  return w;
};
const enc = encodeURIComponent;

describe('تنظيف النص', () => {
  it('سطر واحد مجرد، بلا محارف تحكم ولا اتجاه خفية، وبحد الطول', () => {
    expect(cleanTopic('  خدمة\n\tالتوصيل ‮للشركات‏  ')).toBe('خدمة التوصيل للشركات');
    expect(cleanTopic('<img src=x onerror=1>')).toBe('<img src=x onerror=1>');
    expect([...cleanTopic('ا'.repeat(500))].length).toBe(ECO_TOPIC_MAX);
    for (const v of [null, undefined, 5, {}, '', ' \n​ ']) expect(cleanTopic(v)).toBe('');
  });
});

describe('الالتقاط من جزء الرابط', () => {
  it('يُفصل عن بقية الجزء ويُفك ترميزه', () => {
    expect(takeEcoTopic(`#tab=book&eco-topic=${enc('خدمة أ لشريحة ب')}`)).toEqual({ found: true, text: 'خدمة أ لشريحة ب', rest: 'tab=book' });
    expect(takeEcoTopic('#tab=book')).toEqual({ found: false, text: '', rest: 'tab=book' });
    expect(takeEcoTopic('')).toEqual({ found: false, text: '', rest: '' });
  });
  it('المكرر والفاسد الترميز والفارغ: يُمسح ولا يُستعمل', () => {
    for (const h of [`#eco-topic=${enc('أ')}&eco-topic=${enc('ب')}`, '#eco-topic=%E0%A4%A', '#eco-topic=', `#eco-topic=${enc(' \n ')}`]) expect(takeEcoTopic(h)).toMatchObject({ found: true, text: '' });
  });
  it('الإقلاع: يُمسح من العنوان ويُحفظ، والفاسد يُمسح بلا حفظ، والتخزين المحجوب بلا اقتراح', () => {
    const store = new Map(); const w = win(`#x=1&eco-topic=${enc('موضوع')}`, store);
    expect(stashEcoTopic(w, 1000)).toBe(true);
    expect(w.url).toBe('/app?a=1#x=1');
    expect(JSON.parse(store.get(ECO_TOPIC_KEY))).toEqual({ text: 'موضوع', t: 1000 });
    const bad = win('#eco-topic='); expect(stashEcoTopic(bad)).toBe(false); expect(bad.url).toBe('/app?a=1');
    const none = win('#tab=book'); expect(stashEcoTopic(none)).toBe(false); expect(none.history.replaceState).not.toHaveBeenCalled();
    expect(stashEcoTopic(win(`#eco-topic=${enc('م')}`, new Map(), true))).toBe(false);
  });
  it('القراءة: الحديث يُعاد منظَّفًا، والقديم والفاسد يُحذفان', () => {
    const store = new Map([[ECO_TOPIC_KEY, JSON.stringify({ text: ' موضوع\n', t: 1000 })]]); const w = win('', store);
    expect(peekEcoTopic(w, 1000 + ECO_TOPIC_TTL - 1)).toBe('موضوع');
    expect(peekEcoTopic(w, 1000 + ECO_TOPIC_TTL)).toBe(''); expect(store.has(ECO_TOPIC_KEY)).toBe(false);
    store.set(ECO_TOPIC_KEY, '{'); expect(peekEcoTopic(w)).toBe('');
    store.set(ECO_TOPIC_KEY, JSON.stringify({ text: 7, t: 1 })); expect(peekEcoTopic(w, 2)).toBe(''); expect(store.has(ECO_TOPIC_KEY)).toBe(false);
    store.set(ECO_TOPIC_KEY, 'x'); dropEcoTopic(w); expect(store.has(ECO_TOPIC_KEY)).toBe(false);
  });
});

describe('الاقتراح فوق حقل العنوان', () => {
  let root, host;
  const mount = async (props) => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); await act(async () => { root.render(<EcoTopic {...props} />); }); };
  const click = (n) => act(async () => { n.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  afterEach(async () => { if (root) await act(async () => { root.unmount(); }); root = null; host?.remove(); });
  const withTopic = (text) => { const store = new Map([[ECO_TOPIC_KEY, JSON.stringify({ text, t: Date.now() })]]); return { w: win('', store), store }; };

  it('بلا اقتراح أو باقتراح يطابق العنوان: لا يُرسم شيء', async () => {
    await mount({ win: win(''), onTake: vi.fn() }); expect(host.innerHTML).toBe('');
    await act(async () => { root.unmount(); }); root = null;
    await mount({ win: withTopic('موضوع').w, current: ' موضوع ', onTake: vi.fn() }); expect(host.innerHTML).toBe('');
  });
  it('يُعرض نصًّا لا وسمًا، والقبول يكتب ويحذف، ولا كتابة قبل الضغطة', async () => {
    const { w, store } = withTopic('<b>خدمة</b>'); const onTake = vi.fn();
    await mount({ win: w, onTake });
    expect(host.querySelector('bdi').textContent).toBe('<b>خدمة</b>');
    expect(host.querySelector('bdi b')).toBeNull();
    expect(onTake).not.toHaveBeenCalled();
    const [take] = host.querySelectorAll('button'); expect(take.textContent).toBe(ECO_TOPIC_AR.take);
    await click(take);
    expect(onTake).toHaveBeenCalledWith('<b>خدمة</b>'); expect(store.has(ECO_TOPIC_KEY)).toBe(false); expect(host.innerHTML).toBe('');
  });
  it('بعنوان قائم: الزر يقول إنه استبدال، والتجاهل يحذف بلا كتابة', async () => {
    const { w, store } = withTopic('موضوع جديد'); const onTake = vi.fn();
    await mount({ win: w, current: 'عنوان قديم', onTake });
    const [take, drop] = host.querySelectorAll('button'); expect(take.textContent).toBe(ECO_TOPIC_AR.replace);
    await click(drop);
    expect(onTake).not.toHaveBeenCalled(); expect(store.has(ECO_TOPIC_KEY)).toBe(false); expect(host.innerHTML).toBe('');
  });
});

describe('الوصل', () => {
  it('يُلتقط عند الإقلاع قبل الرسم، ويُعرض في عنوان الميثاق المفتوح وحده، ولا يصل خادمًا', () => {
    const main = src('leaders-app/src/main.jsx');
    expect(main.indexOf('stashEcoTopic(window);')).toBeGreaterThan(-1);
    expect(main.indexOf('stashEcoTopic(window);')).toBeLessThan(main.indexOf('createRoot('));
    expect(src('leaders-app/src/screens/Models.jsx')).toContain("{!locked && m.key === 'initiative-charter' && f.key === 'title' && <EcoTopic current={answers[f.key]} onTake={(v) => set(f.key, v)} />}");
    for (const f of ['leaders-app/src/eco-topic.js', 'leaders-app/src/EcoTopic.jsx']) expect(src(f).replace(/\/\/.*$/gm, '')).not.toMatch(/api\.js|fetch\(|call\(|dangerouslySetInnerHTML|innerHTML/);
  });
});
