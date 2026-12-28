// ما يحمله رابط البريد (سؤال الكتاب، ودعوة الخبير) يصل الشاشة ولو أُلغي رسمها الأول وأُعيد، ثم يُمسح من العنوان
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React, { act, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { useAddressOnce } from './address-once.js';
import { askedNote, dropAskedNote } from './book-notes.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const ID = '00000000-0000-4000-8000-000000000001';
const here = () => location.pathname + location.search + location.hash;
let root = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; history.replaceState(null, '', '/'); });

/** شاشة يُلغى رسمها الأول: جارتها داخل الحد نفسه لم تصل بعد */
async function mountDiscarded(Screen) {
  let ready = false, arrive;
  const wait = new Promise((ok) => { arrive = () => { ready = true; ok(); }; });
  const Late = () => { if (!ready) throw wait; return null; };
  const el = document.body.appendChild(document.createElement('div'));
  root = createRoot(el);
  await act(async () => { root.render(<Suspense fallback="ينتظر"><Screen /><Late /></Suspense>); });
  const before = { text: el.textContent, url: here() };
  await act(async () => { arrive(); await wait; });
  return { before, text: el.textContent, url: here() };
}

describe('قيمة الرابط لا تضيع بإعادة الرسم', () => {
  it('سؤال بريد الرد: يبقى في العنوان حتى يثبت الرسم، ثم يُمسح وحده', async () => {
    history.replaceState({ view: 'handbook' }, '', `/?note=${ID}&x=1#h`);
    const Screen = () => <b>{useAddressOnce(askedNote, dropAskedNote) || 'ضاع'}</b>;
    const r = await mountDiscarded(Screen);
    expect(r.before).toEqual({ text: 'ينتظر', url: `/?note=${ID}&x=1#h` });
    expect([r.text, r.url]).toEqual([ID, '/?x=1#h']);
    expect(history.state).toEqual({ view: 'handbook' });
  });
  it('رقم تالف لا يُقبل ويُمسح، وعنوان بلا سؤال لا يُمس', () => {
    history.replaceState(null, '', '/?note=%3Cx%3E');
    expect(askedNote()).toBe(null);
    dropAskedNote();
    expect(here()).toBe('/');
    history.replaceState(null, '', '/?q=a+b');
    dropAskedNote();
    expect(here()).toBe('/?q=a+b');
  });
  it('الشاشتان الكسولتان تقرآن بها: كتابي، ودعوة الخبير، بلا مسح أثناء الرسم', () => {
    const read = (f) => readFileSync(join(__dirname, 'screens', f), 'utf8');
    expect(read('Handbook.jsx')).toContain('useRef(useAddressOnce(askedNote, dropAskedNote))');
    const xp = read('ExpertPortal.jsx');
    expect(xp).toContain('const invite = useAddressOnce(invited, dropInvite);');
    expect(xp).toMatch(/const invited = \(\) => \(hasInvite\(\) \? readExpertInvite\(location\.hash\) \|\| \{ broken: true \} : null\);/);
  });
});
