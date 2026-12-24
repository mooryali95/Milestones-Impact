// @vitest-environment jsdom
// فحص الهاتف 2026-11-30: قائمة «⋯» في صف الدفعة تُقص داخل إطار الجدول، وأزرار نافذة التصدير والتنبيه وزر «افتح ملف الدفعة» على الشاشة الضيقة
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MoreMenu } from './screens/PersonShell.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { host = document.createElement('div'); host.className = 'table-wrap'; document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const src = (p) => readFileSync(resolve(__dirname, p), 'utf8');

describe('قائمة «⋯» في طبقة ثابتة خارج الجدول', () => {
  it('layer يرسم القائمة في body بموضع ثابت تحت الزر، وتعمل عناصرها', () => {
    let ran = 0;
    act(() => root.render(<MoreMenu layer label="إجراءات الدفعة" items={[{ label: 'صدّر مبادراتها', run: () => { ran++; } }]} />));
    const b = host.querySelector('.pf-more-btn');
    b.getBoundingClientRect = () => ({ top: 100, bottom: 140, left: 20, right: 64, width: 44, height: 40 });
    act(() => b.click());
    expect(host.querySelector('[role="menu"]')).toBeNull();
    const m = document.body.querySelector('[role="menu"]');
    expect(m).not.toBeNull();
    expect(m.classList.contains('pf-layer')).toBe(true);
    expect(m.style.position).toBe('fixed');
    expect(m.style.top).toBe('144px');
    act(() => m.querySelector('[role="menuitem"]').click());
    expect(ran).toBe(1);
    expect(document.body.querySelector('[role="menu"]')).toBeNull();
  });
  // جولة ما بعد الإصلاح: الصف في أسفل الشاشة فتنزل القائمة الثابتة تحت حافتها ولا تُمرَّر إليها، ولمس التمرير يغلقها
  it('قرب أسفل الشاشة تنفتح القائمة فوق الزر وتبقى داخلها', () => {
    act(() => root.render(<MoreMenu layer label="إجراءات الدفعة" items={[{ label: 'تحرير', run: () => {} }, { label: 'صدّر مبادراتها', run: () => {} }]} />));
    const b = host.querySelector('.pf-more-btn');
    b.getBoundingClientRect = () => ({ top: innerHeight - 60, bottom: innerHeight - 20, left: 20, right: 64, width: 44, height: 40 });
    act(() => b.click());
    const m = document.body.querySelector('[role="menu"]');
    expect(m.style.top).toBe('auto');
    expect(m.style.bottom).toBe('64px');
    expect(m.style.maxHeight).toBe(`${innerHeight - 64 - 8}px`);
    expect(m.style.overflowY).toBe('auto');
  });
  it('تمرير القائمة نفسها لا يغلقها، وتمرير الصفحة يغلقها', () => {
    act(() => root.render(<MoreMenu layer label="إجراءات الدفعة" items={[{ label: 'صدّر مبادراتها', run: () => {} }]} />));
    const b = host.querySelector('.pf-more-btn');
    let top = 100;
    b.getBoundingClientRect = () => ({ top, bottom: top + 40, left: 20, right: 64, width: 44, height: 40 });
    act(() => b.click());
    const m = document.body.querySelector('[role="menu"]');
    act(() => { m.dispatchEvent(new Event('scroll')); });
    expect(document.body.querySelector('[role="menu"]')).not.toBeNull();
    // حدث تمرير متأخر لم يحرك الزر (تمرير انتهى قبل اللمس) لا يغلقها
    act(() => { document.dispatchEvent(new Event('scroll')); });
    expect(document.body.querySelector('[role="menu"]')).not.toBeNull();
    top = 40;
    act(() => { document.dispatchEvent(new Event('scroll')); });
    expect(document.body.querySelector('[role="menu"]')).toBeNull();
  });
  it('تركيز أول بند في الطبقة لا يمرر الصفحة فلا تنغلق القائمة فور فتحها', () => {
    const calls = [];
    const orig = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function (o) { calls.push(o); return orig.call(this, o); };
    try {
      act(() => root.render(<MoreMenu layer label="إجراءات الدفعة" items={[{ label: 'صدّر مبادراتها', run: () => {} }]} />));
      act(() => host.querySelector('.pf-more-btn').click());
    } finally { HTMLElement.prototype.focus = orig; }
    expect(calls.at(-1)).toEqual({ preventScroll: true });
  });
  it('قائمة صف الدفعة في البرامج تستعمل الطبقة', () => {
    expect(src('screens/ProgramsBoard.jsx')).toMatch(/<MoreMenu layer label=\{`إجراءات أخرى للدفعة/);
  });
});

describe('نافذة تصدير الدفعة والتنبيه وزر ملف الدفعة', () => {
  it('«ملخص الدفعة (Excel)» زر بإطار، وحقل الحالة بنمط التطبيق', () => {
    const s = src('screens/CohortExport.jsx');
    expect(s).toMatch(/className="btn-sm ghost" disabled=\{!rows\.length\} onClick=\{\(\) => setSheet\(true\)\}>ملخص الدفعة/);
    expect(s).toMatch(/<fieldset className="la-row cx-include"/);
    expect(src('leaders-admin.css')).toMatch(/\.cx-include \{[^}]*border: 1px solid var\(--line\)/);
  });
  it('التنبيه على الهاتف في أعلى الشاشة فلا يغطي أول بند', () => {
    expect(src('admin.css')).toMatch(/@media \(max-width: 720px\) \{ \.toast \{[^}]*top: calc\(env\(safe-area-inset-top\) \+ 12px\); bottom: auto;[^}]*transform: translateX\(-50%\) translateY\(-120px\)/);
  });
  it('عمود «افتح ملف الدفعة» ثابت عند حافة الجدول على الشاشة الضيقة', () => {
    expect(src('leaders-admin.css')).toMatch(/@media \(max-width: 720px\) \{ \.data-table td\.la-row-acts \{ position: sticky; inset-inline-end: 0;/);
  });
});
