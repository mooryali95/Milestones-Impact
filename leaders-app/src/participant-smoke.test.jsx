// @vitest-environment jsdom
// جولة الجوال للمشارك (2026-11-30): مبادرتي، التنقل بين الفصول، الجداول، التقديم، التباين
import { readFileSync } from 'node:fs';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

let capstone = null;
vi.mock('./api.js', () => ({ call: vi.fn(async () => capstone) }));
import { InitiativeNow } from './screens/InitiativeNow.jsx';
import ChapterNav from './ChapterNav.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const render = async (el) => { const div = document.createElement('div'); document.body.appendChild(div); const r = createRoot(div); await act(async () => r.render(el)); await act(async () => {}); return div; };
const S = [{ id: 'a', title: 'أ', state: 'done' }, { id: 'b', title: 'ب' }, { id: 'c', title: 'ج' }, { id: 'd', title: 'د' }];

describe('مبادرتك الآن', () => {
  it('العنوان وسطر التقدم في سطرين منفصلين', async () => {
    capstone = { success: true, sections: S, capstone: { status: 'draft' } };
    const el = await render(<InitiativeNow progress={90} onOpen={() => {}} />);
    const box = el.querySelector('[data-initiative-now]');
    expect(box.querySelector('.ji-text')).toBeTruthy();
    expect(box.querySelector('.ji-text > b').textContent).toBe('مبادرتك الآن');
    // في الملف الذي تحمّله «رحلتي» نفسها، لا في ملف صفحة المبادرة
    expect(read('./styles.css')).toMatch(/\.ji-text\s*\{[^}]*display:\s*grid/);
  });
  it('تنبيه التأخر يظهر في المسودة ويختفي بعد التقديم أو القبول', async () => {
    capstone = { success: true, sections: S, capstone: { status: 'draft' } };
    expect((await render(<InitiativeNow progress={90} onOpen={() => {}} />)).textContent).toContain('رحلتك تتقدم أسرع');
    for (const status of ['submitted', 'accepted', 'approved']) {
      capstone = { success: true, sections: S, capstone: { status } };
      expect((await render(<InitiativeNow progress={90} onOpen={() => {}} />)).textContent).not.toContain('رحلتك تتقدم أسرع');
    }
  });
});

describe('التنقل بين الفصول على الهاتف', () => {
  it('نسخة مختصرة تنتقل بالحفظ نفسه', async () => {
    const onGo = vi.fn();
    const el = await render(<ChapterNav compact sections={S} current="b" onGo={onGo} onBack={() => {}} />);
    const nav = el.querySelector('[data-testid="chapter-nav-compact"]');
    expect(nav.className).toContain('compact');
    await act(async () => nav.querySelector('[data-testid="ch-next-c"]').click());
    expect(onGo).toHaveBeenCalledWith('c');
    await act(async () => nav.querySelector('[data-testid="ch-prev-c"]').click());
    expect(onGo).toHaveBeenCalledWith('a');
    expect(nav.textContent).not.toMatch(/[–—]/);
  });
  it('الشريط المختصر داخل شريط الحفظ الثابت فوق شريط التبويب، والكامل باقٍ في النهاية', () => {
    expect(read('./screens/Models.jsx')).toMatch(/ws-bar[\s\S]{0,400}chapter\?\.compactNav/);
    const cap = read('./screens/Capstone.jsx');
    expect(cap).toContain('<ChapterNav compact');
    expect(cap).toMatch(/<ChapterNav sections=/);
    const css = read('./styles.css');
    expect(css).toMatch(/\.ch-nav\.compact\s*\{\s*display:\s*none/);
    expect(css).toMatch(/max-width:\s*759px\)[^{]*\{[^}]*\.ch-nav\.compact\s*\{\s*display:\s*flex/);
  });
  it('شريط «الفصل n من N» الثابت لا يغطي الحقل', () => {
    expect(read('./spine.css')).toMatch(/\.ch-layout[^{]*\.mf[^{]*\{[^}]*scroll-margin-top/);
  });
  it('الجداول داخل الفصول تُمرَّر في حاويتها', () => {
    const css = read('./styles.css');
    expect(css).toMatch(/\.wsheet \.mf\s*\{[^}]*min-width:\s*0/);
    expect(css).toMatch(/\.mtable-wrap, \.mf-ex-t\s*\{[^}]*max-width:\s*100%/);
  });
});

describe('تقديم الوثيقة', () => {
  const cap = read('./screens/Capstone.jsx');
  it('تأكيد داخل الصفحة بدل نافذة المتصفح', () => {
    const submit = cap.slice(cap.indexOf('const submitAskText'), cap.indexOf('const withdraw = async'));
    expect(submit).not.toContain('window.confirm');
    expect(cap).toMatch(/<AskInline[^\n]*testid="submit-ask"/);
  });
  // المرحلة 5 من تصور «مبادرتي» (2026-12-02): كانت الرسالة تظهر مرتين؛ صارت واحدة في الأعلى بدور status، والصفحة تصعد إليها
  it('نجاح التقديم رسالة واحدة في الأعلى، والصفحة تصعد إليها', () => {
    expect(cap).toContain('data-testid="submit-ok-top"');
    expect(cap).not.toContain('data-testid="submit-ok"');
    // مرجع ثابت: يصعد مرة حين تظهر الرسالة، لا مع كل رسم
    expect(cap).toMatch(/role="status" data-testid="submit-ok-top" ref=\{toCenter\}/);
    expect(cap).toMatch(/^const toCenter = \(el\) => el\?\.scrollIntoView/m);
  });
  it('خطوة البناء بلا لبس، و«التوجيه والإرشاد» مقروء على الرأس الداكن', () => {
    expect(cap).not.toContain("'ابنِ الفصول'");
    expect(cap).toContain("'بناء الفصول'");
    expect(read('./styles.css')).toMatch(/\.cp-hero \.cp-guidance\s*\{[^}]*color:\s*var\(--brand-white\)/);
  });
});
