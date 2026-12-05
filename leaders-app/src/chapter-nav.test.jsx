// @vitest-environment jsdom
// «السابق والتالي» بين فصول الوثيقة، وتهذيب الحساب التجريبي على الهاتف (شكوى المالك 2026-11-30)
import { readFileSync } from 'node:fs';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import ChapterNav, { chapterNavOf } from './ChapterNav.jsx';
import { beforeOf } from '../../supabase/content/initiative-guide/v1/spine.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const S = [{ id: 'a', title: 'التوجيه القيادي' }, { id: 'b', title: 'المبرر والبدائل', optional: true }, { id: 'c', title: 'سجل المخاطر' }];
const render = (el) => { const div = document.createElement('div'); document.body.appendChild(div); const r = createRoot(div); act(() => r.render(el)); return div; };

describe('السابق والتالي بين الفصول', () => {
  it('الترتيب ترتيب الفصول كلها، لا أول فصل غير منتهٍ', () => {
    expect(beforeOf(S, 'a')).toBe(null);
    expect(beforeOf(S, 'c').id).toBe('b');
    expect(chapterNavOf(S, 'b')).toMatchObject({ index: 2, total: 3, prev: { id: 'a' }, next: { id: 'c' } });
    expect(chapterNavOf(S, 'c').next).toBe(null);
  });
  it('الفصل الأول: السابق معطل، والأخير: العودة إلى الوثيقة، والضغط ينتقل', () => {
    const onGo = vi.fn(); const onBack = vi.fn();
    let el = render(<ChapterNav sections={S} current="a" onGo={onGo} onBack={onBack} />);
    const prev = el.querySelector('[data-testid="ch-prev"]');
    expect(prev.disabled).toBe(true);
    // نص قصير لا يُقص على الجوال
    expect(prev.textContent).toContain('هذا أول فصل');
    expect(el.textContent).toContain('الفصل 1 من 3');
    act(() => el.querySelector('[data-testid="ch-next"]').click());
    expect(onGo).toHaveBeenCalledWith('b');
    el = render(<ChapterNav sections={S} current="c" onGo={onGo} onBack={onBack} />);
    expect(el.querySelector('[data-testid="ch-next"]').textContent).toContain('العودة إلى الوثيقة');
    act(() => el.querySelector('[data-testid="ch-next"]').click());
    expect(onBack).toHaveBeenCalled();
    act(() => el.querySelector('[data-testid="ch-prev"]').click());
    expect(onGo).toHaveBeenCalledWith('b');
    expect(el.textContent).not.toMatch(/[–—]/);
  });
  it('ينتظر حفظ الفصل قبل الانتقال، ويبقى في مكانه إن فشل، والأزرار مشغولة أثناء الحفظ', async () => {
    const onGo = vi.fn(); const onBack = vi.fn();
    let done;
    const onBeforeLeave = vi.fn(() => new Promise((r) => { done = r; }));
    const el = render(<ChapterNav sections={S} current="b" onGo={onGo} onBack={onBack} onBeforeLeave={onBeforeLeave} />);
    await act(async () => el.querySelector('[data-testid="ch-next"]').click());
    expect(onBeforeLeave).toHaveBeenCalled();
    expect(onGo).not.toHaveBeenCalled();
    expect(el.querySelector('[data-testid="ch-next"]').disabled).toBe(true);
    expect(el.querySelector('[data-testid="ch-prev"]').disabled).toBe(true);
    expect(el.querySelector('[data-testid="chapter-nav"]').getAttribute('aria-busy')).toBe('true');
    await act(async () => done(false));
    expect(onGo).not.toHaveBeenCalled();
    expect(el.querySelector('[data-testid="ch-next"]').disabled).toBe(false);
    expect(el.querySelector('[data-testid="chapter-leave-err"]').textContent).toContain('لم ننتقل');
    expect(el.textContent).not.toMatch(/[–—]/);
    await act(async () => el.querySelector('[data-testid="ch-next"]').click());
    await act(async () => done(true));
    expect(onGo).toHaveBeenCalledWith('c');
  });
  it('بلا تعديل غير محفوظ ينتقل فورًا', async () => {
    const onGo = vi.fn();
    const el = render(<ChapterNav sections={S} current="b" onGo={onGo} onBack={() => {}} onBeforeLeave={() => true} />);
    await act(async () => el.querySelector('[data-testid="ch-prev"]').click());
    expect(onGo).toHaveBeenCalledWith('a');
  });
  it('Capstone يمرر حفظ الفصل من ModelView إلى الشريط، وModels يكشفه بمسار الحفظ نفسه', () => {
    expect(read('./screens/Capstone.jsx')).toMatch(/onBeforeLeave=/);
    expect(read('./screens/Models.jsx')).toMatch(/leaveRef/);
  });
  it('يُرسم في فصل الوثيقة أيًا كانت حال التقديم', () => {
    expect(read('./screens/Capstone.jsx')).toMatch(/<ChapterNav sections=\{d\.sections\}/);
  });
});

describe('الحساب التجريبي على الهاتف: لا عنصر يغطي غيره', () => {
  const css = read('./styles.css');
  it('بطاقة خط الوثيقة سطر واحد تحت الترويسة وشريط التجربة', () => {
    const sp = read('./spine.css');
    expect(sp).toContain('top: calc(var(--topbar-h, 0px) + var(--demo-h, 0px) + 6px)');
    expect(sp).not.toMatch(/\.sp-bar \{[^}]*top: 8px/);
    // موضع الفصل في الشريط من المصدر الواحد (doc-summary.js positionAr)
    expect(read('./screens/InitiativeMap.jsx')).toContain('{pos ? positionAr(pos) :');
  });
  it('شريط التجربة مطوي على الهاتف وأدواته خلف زر', () => {
    expect(read('./DemoBar.jsx')).toContain('data-testid="demo-more"');
    expect(css).toMatch(/\.demo-bar:not\(\.open\) \.demo-tools/);
  });
  it('حبة الجولة فوق التبويب ولها زر إغلاق', () => {
    expect(css).toContain('--safe-bottom:');
    expect(css).toMatch(/\.tour-pill-wrap\{[^}]*bottom:calc\(var\(--safe-bottom\)/);
    expect(read('./LiveTour.jsx')).toContain('data-testid="tour-close"');
  });
  it('أهداف اللمس 44px على الأقل: زر إغلاق الجولة وزر الأدوات', () => {
    expect(css).toMatch(/\.tour-x\{[^}]*width:44px;height:44px/);
    expect(css).toMatch(/\.demo-more \{[^}]*min-height: 44px/);
  });
  it('ارتفاع شريط التجربة يُقاس فعلًا (مفتوحًا ومطويًا وعلى كل العروض)، لا رقم ثابت', () => {
    expect(read('./DemoBar.jsx')).toMatch(/setProperty\('--demo-h'/);
    expect(css).not.toMatch(/--demo-h: 44px/);
  });
});
